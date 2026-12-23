'use server';

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { db } from '@/lib/db';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import type { ItemBanque } from '@/lib/pedagogie/banques';
import { carteDeLaNotion, type LienCarte } from '@/lib/pedagogie/carte-de-la-notion';
import { piegeChoisi } from '@/lib/pedagogie/choix-cas';
import { DerouleChoixSchema, lireDeroule } from '@/lib/pedagogie/deroule';
import { empreinteItem } from '@/lib/pedagogie/empreinte';
import { CERTITUDES } from '@/lib/pedagogie/etats';
import { faitsDuMembre } from '@/lib/pedagogie/faits';
import { corriger, type Correction } from '@/lib/pedagogie/fin-du-module';
import { imagesDesQuestions, posable } from '@/lib/pedagogie/images-questions';
import { CIBLES, heureAffichage } from '@/lib/pedagogie/jeton-affichage';
import { cartesServies } from '@/lib/pedagogie/lecons';
import { rangerGains } from '@/lib/pedagogie/maitrises-ecriture';
import { noterDeroules } from '@/lib/pedagogie/noter-deroule';
import type { ModuleId } from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { revisionDuRetour } from '@/lib/pedagogie/retour';
import { PREFIXE_REVISION } from '@/lib/pedagogie/revisions';
import { lireRevisionsDues, questionsDesRevisions } from '@/lib/pedagogie/revisions-lecture';
import { lienVideo } from '@/lib/pedagogie/vue-parcours';

/** The gains his data now proves (maitrises-ecriture.ts), once his answer is kept: never a failure of his review. */
async function rangerSesGains(userId: string): Promise<void> {
  try {
    await rangerGains(userId);
  } catch (err) {
    rapporterErreur('formation.gains', err);
  }
}

/** The answer to a review: its correction (the right option, the explanation, the minute to watch again), or a refusal. */
export type ResultatRevision =
  | { readonly ok: true; readonly correction: Correction }
  | { readonly ok: false; readonly error: 'invalid_input' | 'unknown_item' | 'unknown' };

const INVALIDE = { ok: false, error: 'invalid_input' } as const;
const INCONNU = { ok: false, error: 'unknown_item' } as const;
const PANNE = { ok: false, error: 'unknown' } as const;

const Valeur = z.union([z.string().max(200), z.number().int()]);
const RevisionInput = z.strictObject({
  attemptKey: z.uuid(),
  itemId: z.string().min(1).max(128),
  choix: z.union([Valeur, z.array(Valeur).max(20)]),
  /** His certitude (K2C), as at the test: another value refuses the answer, nothing written ; absent, none kept. */
  certitude: z.enum(CERTITUDES).optional(),
  /** Read apart by `lireDeroule`: a malformed one never refuses the answer. */
  deroule: z.unknown().optional(),
  /** The token of its display (`jeton-affichage.ts`), read apart, never a refusal. */
  affichage: z.unknown().optional(),
  /** Accepted and never read: the series of a review is set here, with its prefix, never taken from a client. */
  seriesId: z.unknown().optional(),
});

/** The texts of the options a value names (a rank, or the option itself), each once ; null when it names none. */
function nommees(item: ItemBanque, choix: unknown): string[] | null {
  const valeurs: unknown[] = Array.isArray(choix) ? [...choix] : [choix];
  const textes = valeurs.flatMap((v) => {
    const t =
      typeof v === 'number'
        ? item.options[v]
        : typeof v === 'string' && item.options.includes(v)
          ? v
          : undefined;
    return t === undefined ? [] : [t];
  });
  return textes.length > 0 &&
    textes.length === valeurs.length &&
    new Set(textes).size === textes.length
    ? textes
    : null;
}

const pareilles = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);

/** The row stored under this key for this member: a resent key is answered by it, never judged again. */
function stockee(userId: string, attemptKey: string) {
  return db.learningQuizAttempt.findUnique({
    where: { userId_attemptKey: { userId, attemptKey } },
    select: { itemId: true, reussie: true, seriesId: true },
  });
}

/**
 * Whether only its image, lost since its page was served, keeps this question from being asked: it still exists, so it is
 * not said gone. Nothing is written: answered without its image, it would be judged blind.
 */
async function imagePerdue(itemId: string): Promise<boolean> {
  const q = (await questionsDesRevisions()).find((x) => x.item.id === itemId);
  return q !== undefined && !posable(q.item, await imagesDesQuestions(q.module, [q.item]));
}

/** A review's own row: its series set here, with the prefix ; a row of his test under the same key is never one. */
const deRevision = (r: { seriesId: string }) => r.seriesId.startsWith(PREFIXE_REVISION);

/**
 * The card that teaches the notion of a wrong answer, read after the answer only, among the cards he crossed
 * (a review can come back before he read them all). A failed read of the cards or of his
 * steps hides the link and is reported, never the correction: thrown here, the catch below would answer PANNE to
 * every resend of a row already written.
 */
async function carteDe(
  userId: string,
  module: ModuleId,
  item: ItemBanque,
): Promise<LienCarte | null> {
  try {
    const [servies, faits] = await Promise.all([cartesServies(module), faitsDuMembre(userId)]);
    return carteDeLaNotion(module, servies, item.notionId, item.ancre, faits.sousUnites);
  } catch (err) {
    rapporterErreur('formation.revoir.carte', err);
    return null;
  }
}

/** The correction of a review, with the card of its notion when the answer is wrong (a right one reads nothing more). */
async function corrigee(
  userId: string,
  module: ModuleId,
  item: ItemBanque,
  reussie: boolean,
): Promise<Correction> {
  // Right or wrong, its minute leads to the video at that minute (computed, nothing read).
  const c = { ...corriger(item, reussie), video: lienVideo(module, item.ancre) };
  return reussie ? c : { ...c, carte: await carteDe(userId, module, item) };
}

/**
 * One review question answered. The list of the questions due is computed again here: a question out of it is
 * refused, whatever the page sent. Judged on the stored bank, as the notion test ; the attempt is written with a
 * series `revision.<uuid>` set here, its déroulé then sent to the follow-up under his consent ; NO completion is written (a review opens nothing and closes
 * nothing). The correction, its explanation and its minute come back right after the answer.
 */
export async function tenterRevisionAction(input: unknown): Promise<ResultatRevision> {
  const { userId } = await accesFormation();
  const p = RevisionInput.safeParse(input);
  if (!p.success) return INVALIDE;
  const { attemptKey, itemId, choix } = p.data;
  try {
    const deja = await stockee(userId, attemptKey);
    if (deja) {
      // A resend after a lost answer: the question already left the list ; its row answers.
      // Only for a review: the key of a row of his test would hand out its right answer by another door.
      if (deja.itemId !== itemId || !deRevision(deja)) return INVALIDE;
      const q = (await questionsDesRevisions()).find((x) => x.item.id === itemId);
      return q
        ? { ok: true, correction: await corrigee(userId, q.module, q.item, deja.reussie) }
        : INCONNU;
    }
    const maintenant = new Date();
    // The question of a return may wait behind the two of the list: due by the same rule, within the same two a day.
    const due =
      (await lireRevisionsDues(userId, maintenant)).find((d) => d.itemId === itemId) ??
      [await revisionDuRetour(userId, maintenant)].find((d) => d?.itemId === itemId);
    if (!due) return (await imagePerdue(itemId)) ? INVALIDE : INCONNU;
    const item = due.item;
    const ecrit = nommees(item, choix);
    if (!ecrit) return INVALIDE;
    const binaire = item.options.length === 2;
    const deroule = binaire ? null : lireDeroule(DerouleChoixSchema, p.data.deroule);
    const reussie = pareilles(ecrit, nommees(item, item.reponse) ?? []);
    // The trap he fell into, read in the case the server judged ; kept with a WRONG answer only (the privacy page says
    // « quand tu te trompes »), whatever the bank wrote on the right option ; never sent back.
    const piege = reussie ? null : piegeChoisi(item, ecrit);
    // The server's hour this question was served, from its signed token ; none (null) is never a refusal.
    const presentee = heureAffichage(p.data.affichage, userId, CIBLES.revision(item.id));
    await db.learningQuizAttempt.createMany({
      data: [
        {
          userId,
          attemptKey,
          notionId: item.notionId,
          itemId: item.id,
          seriesId: `${PREFIXE_REVISION}${randomUUID()}`,
          ordre: 0,
          contentHash: empreinteItem(item),
          reussie,
          binaire,
          // A case is a situation he has not seen, even when its idea has a minute of the video ; asked again, it is not.
          contexteNeuf: due.famille === 'banque-cas' ? !due.dejaPosee : item.ancre === null,
          choix: ecrit,
          ...(piege ? { piege } : {}),
          ...(p.data.certitude ? { certitude: p.data.certitude } : {}),
          ...(presentee ? { presentedAt: presentee } : {}),
        },
      ],
      skipDuplicates: true,
    });
    // Two sends of one key that raced both read the row the unique index kept.
    const rangee = await stockee(userId, attemptKey);
    if (!rangee) return PANNE;
    if (rangee.itemId !== item.id || !deRevision(rangee)) return INVALIDE;
    await rangerSesGains(userId);
    // The row is kept ; how he answered goes to the follow-up, never in the row.
    if (deroule)
      await noterDeroules(userId, [
        {
          reponse: attemptKey,
          question: item.id,
          notion: item.notionId,
          serie: rangee.seriesId,
          contentHash: empreinteItem(item),
          // The measure itself, or the follow-up row holds nothing (and the type check fails).
          deroule,
        },
      ]);
    return { ok: true, correction: await corrigee(userId, due.module, item, rangee.reussie) };
  } catch (err) {
    rapporterErreur('formation.write', err);
    return PANNE;
  }
}
