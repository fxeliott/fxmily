'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { db } from '@/lib/db';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { lireBanque, servable, type FamilleServie, type ItemBanque } from '@/lib/pedagogie/banques';
import {
  DerouleChoixSchema,
  DerouleEcritSchema,
  lireDeroule,
  type DerouleChoix,
  type DerouleEcrit,
} from '@/lib/pedagogie/deroule';
import { bienFormer, niveauAlerte } from '@/lib/pedagogie/detection';
import {
  cleDerivee,
  empreinteEnonce,
  empreinteItem,
  nomDesBrouillons,
} from '@/lib/pedagogie/empreinte';
import { CERTITUDES, seanceOuverte, type Certitude } from '@/lib/pedagogie/etats';
import {
  cleCarte,
  cleEtape,
  cleSeance,
  cleVideo,
  EvenementSchema,
  type Evenement,
  videoDeCle,
} from '@/lib/pedagogie/evenements';
import { faitsDuMembre, type FaitsMembre } from '@/lib/pedagogie/faits';
import { gesteAGarder, resteDeLaCarte } from '@/lib/pedagogie/fiches-serveur';
import { lireExercice } from '@/lib/pedagogie/pratique/lecture';
import { CLE_PRATIQUE, pratiqueOuverte, rejuger } from '@/lib/pedagogie/pratique/pratique';
import {
  cleLettre,
  cleSiAlors,
  corriger,
  derniereEtape,
  lettreDemandee,
  MOMENT_LETTRE,
  MOMENT_SEANCE,
  MOMENT_SI_ALORS,
  phraseARelire,
  type Correction,
} from '@/lib/pedagogie/fin-du-module';
import { changerPreference } from '@/lib/pedagogie/changer-preference';
import { piegeChoisi } from '@/lib/pedagogie/choix-cas';
import { COPY } from '@/lib/pedagogie/copy';
import { CIBLES, heureAffichage } from '@/lib/pedagogie/jeton-affichage';
import { assembler, CHOIX_NEUTRE } from '@/lib/pedagogie/lecon/schema';
import type { CarteServie } from '@/lib/pedagogie/lecons';
import { envoiTexteRefuse } from '@/lib/pedagogie/limite-textes';
import { rangerGains } from '@/lib/pedagogie/maitrises-ecriture';
import { versionDesMots } from '@/lib/pedagogie/mots-du-suivi';
import { noterDeroules, type DerouleDeReponse } from '@/lib/pedagogie/noter-deroule';
import { OBJECTIFS } from '@/lib/pedagogie/objectifs';
import { objectifsPortes } from '@/lib/pedagogie/ouverture';
import {
  chaineOuverte,
  PUBLICATION,
  MODULES,
  moduleParcours,
  type ModuleId,
  type TypeEtape,
} from '@/lib/pedagogie/parcours';
import { lireDireNon } from '@/lib/pedagogie/dire-non';
import { lireEtatDeLEpreuve, sceller } from '@/lib/pedagogie/epreuve/questions';
import { serieDuPassage } from '@/lib/pedagogie/epreuve/suivi';
import { lireMatrice } from '@/lib/pedagogie/quatre-cases';
import { lireScene, type Scene } from '@/lib/pedagogie/scene';
import {
  enonceServi,
  enonceStockable,
  lienDemande,
  lienSansBords,
  MOMENT_LIEN,
  MOMENTS_QUESTION,
  QUESTION_KEY_MAX,
  RE_QUESTION_KEY,
} from '@/lib/pedagogie/question-libre';
import { rapporterErreur, signalerInjection } from '@/lib/pedagogie/rapport-erreur';
import { tientSansImage } from '@/lib/pedagogie/tient-sans-image';
import {
  depuisUnJour,
  etapeFermeeDans,
  lireCarte,
  LIGNES_PAR_JOUR,
  moduleDe,
  servies,
  signalerPlafondUneFois,
} from '@/lib/pedagogie/unite-ouverte';
import { TRADINGVIEW_URL_MAX, tradingViewUrlRequiredSchema } from '@/lib/schemas/tradingview-url';
import { safeFreeText } from '@/lib/text/safe';

/**
 * Server actions of the formation: one per write of the member (suite v3, phase 06, E10 and E11).
 *
 * contrat : phase 06 decision, Q6, Q7, E10 (each action starts with `accesFormation()`), E11 (each
 * event payload through `EvenementSchema` ; the free answer through `safeFreeText`, then the app's
 * crisis detector on its copies, `detection.ts`, before any write ; the injection one only while an AI
 * reads the answers, `signalerInjection`, and it never blocks), E14 (the writer
 * of the adaptation refusal) ; phase 04
 * `evenements.ts` and the models of `schema-ajouts.mjs` (LearningEvent, LearningQuizAttempt with its
 * unique index `(userId, attemptKey)`, FormationFreeAnswer, FormationPreference, FormationContenu) ;
 * REGLES §12 (the light proof), §8 quinquies ③ (each judged item of the notion test gets its
 * correction, explanation and timed pointer right after the attempt) ; `lib/pedagogie/banques.ts`
 * (the one reader of the banks) ; `lib/pedagogie/question-libre.ts` (the one derivation of a free
 * question key) ; an act on a closed step is refused (`step_closed`), the moment « avant » of a free
 * question never completes its step, a failed write answered `unknown` and reported, never thrown at the page.
 *
 * Every write targets the user of the session: the inputs are strict objects, a `userId` sent by
 * the client is refused, never read. Events are append-only: `createMany` with `skipDuplicates`, so
 * a resent `eventKey` is a no-op (unique per member), never an UPDATE the database triggers refuse.
 * A step's proof is recorded as `unite_completee` on its key ; the unlock is computed at read time
 * (`preuvesDuModule`, `etapeOuverte`), never written. Items are judged here, on the stored banks: the
 * client never says whether an answer is right. An attempt is written first, then its STORED row
 * decides, never the choice received (C2), even when two sends of one key race (L1a review, 4). The
 * viewing question is a gate: its answer says pass or fail and
 * the minute to watch again, never the right option nor the explanation (C1). The statement of a free
 * question is our content: it is re-read in the served card, never taken from the client.
 */

/**
 * The answer of the viewing question: a GATE, not an evaluation (C1, C14). Pass or fail, and the
 * minute of the video to watch again ; never the right option, never the explanation: the member
 * reviews the passage, and the form may ask the same item again with nothing to copy.
 */
export type PorteVisionnage = {
  readonly itemId: string;
  readonly reussie: boolean;
  readonly ancre: { readonly videoId: string; readonly debutMs: number } | null;
};

type NiveauCrise = 'high' | 'medium';

export type ResultatFormation =
  | {
      readonly ok: true;
      readonly reussie?: boolean;
      readonly resultats?: readonly Correction[];
      readonly porte?: PorteVisionnage;
      /** X1 n.8: the viewing declaration says whether the video step of its module is now done. */
      readonly etapeFaite?: boolean;
      readonly crisisLevel?: NiveauCrise;
      /**
       * A gesture of a card crossed by the hand: whether the server, reading again everything it has kept of the card, says it
       * done ; else the moments whose answer is missing, by their name.
       */
      readonly carte?: { readonly faite: boolean; readonly manque: readonly string[] };
      /** « Avant de commencer » (`premierChoix`): whether he had already chosen the tracking, read under its lock. */
      readonly dejaChoisi?: boolean;
    }
  | {
      readonly ok: false;
      readonly error:
        | 'invalid_input'
        | 'unknown_item'
        | 'already_answered'
        | 'step_closed'
        | 'content_changed'
        | 'invalid_link'
        /** B2, P10: over the bound of free-text sends (`limite-textes.ts`), refused before any read, nothing written. */
        | 'rate_limited'
        | 'unknown';
      /** C3: a crisis level travels whatever became of the write. */
      readonly crisisLevel?: NiveauCrise;
    };

const INVALIDE = { ok: false, error: 'invalid_input' } as const;
const INCONNU = { ok: false, error: 'unknown_item' } as const;
const FERMEE = { ok: false, error: 'step_closed' } as const;
const PANNE = { ok: false, error: 'unknown' } as const;
/** L1b, step 6 (L1B-DECISION Q5): the statement shown is not the one served now, nothing written. */
const RECHARGE = { ok: false, error: 'content_changed' } as const;
/** The link beside card 8 is not an https address of tradingview.com, nothing written. */
const LIEN_INVALIDE = { ok: false, error: 'invalid_link' } as const;
/** B2, P10: the send goes over the bound of `limite-textes.ts` ; the screen says when to send again, his text kept. */
const LIMITE = { ok: false, error: 'rate_limited' } as const;
/** Same bound as `NonFiableSchema` (adaptation/input.ts): what the accompaniment will read. */
const REPONSE_MAX = 4000;

/**
 * C12: the whole `/formation` subtree (the route, every module page, every card page), never the
 * one path: a card answer must not leave the module page in the client router cache.
 */
const revalider = () => revalidatePath('/formation', 'layout');

type De<K extends Evenement['kind']> = Extract<Evenement, { kind: K }>;

/** Every event passes the phase 04 contract, strictly, and must be of the kind the action writes. */
function evenement<K extends Evenement['kind']>(brut: unknown, kind: K): De<K> | null {
  const r = EvenementSchema.safeParse(brut);
  return r.success && r.data.kind === kind ? (r.data as De<K>) : null;
}

/** The completion of one step kind, and its module, read from the step key `<module>.<type>`. */
function completion(
  brut: unknown,
  type: TypeEtape,
): { readonly e: De<'unite_completee'>; readonly module: ModuleId } | null {
  const e = evenement(brut, 'unite_completee');
  const suffixe = `.${type}`;
  if (!e || !e.unitKey.endsWith(suffixe)) return null;
  const slug = e.unitKey.slice(0, -suffixe.length);
  return (MODULES as readonly string[]).includes(slug) ? { e, module: slug as ModuleId } : null;
}

/**
 * One `LearningEvent` row, for the user of the session only. `contentHash` comes from the server, the
 * hash of the content it served (`FormationContenu.hash`), never from the client (L1b, step 2).
 */
function ligne(userId: string, e: Evenement, contentHash: string | null = null) {
  return {
    userId,
    eventKey: e.eventKey,
    kind: e.kind,
    unitKey: 'unitKey' in e ? e.unitKey : null,
    objectifId: e.kind === 'auto_evaluation' || e.kind === 'rappel' ? e.payload.objectifId : null,
    payload: e.payload,
    contentHash,
    occurredAt: new Date(e.occurredAt),
  };
}

/** `etapeFermeeDans` fed by one read of the facts, for an action that needs nothing else of them. */
async function etapeFermee(
  userId: string,
  module: ModuleId,
  type: TypeEtape | 'debut-du-module',
): Promise<boolean> {
  return etapeFermeeDans(await faitsDuMembre(userId), module, type);
}

/**
 * A completion the SERVER builds (L1b, step 6), a sub-unit or a step: its key comes from the served
 * content, never from the client ; its event key is derived from the key received (`cleDerivee`), so
 * a resent request writes the same row, kept once by `skipDuplicates`.
 */
function completionServeur(eventKey: string, occurredAt: string, unitKey: string): Evenement {
  return {
    kind: 'unite_completee',
    eventKey: cleDerivee(eventKey, unitKey),
    occurredAt,
    unitKey,
    payload: {},
  };
}

/**
 * The rows that close a card: its own completion, and the step `carte` of its module when it was the last one to do. Nothing
 * for a card already done: a sentence added later, or a gesture made again, closes nothing twice.
 */
function lignesDeFin(
  userId: string,
  idModule: ModuleId,
  lu: { readonly faits: FaitsMembre; readonly cartes: readonly CarteServie[] },
  rang: number,
  eventKey: string,
  occurredAt: string,
) {
  const cles = lu.cartes.map((c) => cleCarte(idModule, c.lecon.carte));
  const faite = (k: string) => lu.faits.sousUnites.has(k);
  const cle = cles[rang]!;
  const lignes = [
    ligne(userId, completionServeur(eventKey, occurredAt, cle), lu.cartes[rang]!.hash),
  ];
  if (cles.every((k) => k === cle || faite(k)))
    lignes.push(
      ligne(userId, completionServeur(eventKey, occurredAt, cleEtape(idModule, 'carte'))),
    );
  return lignes;
}
/** The card is open to him: its step, and every card before it done. */
const carteOuverte = (
  idModule: ModuleId,
  lu: { readonly faits: FaitsMembre; readonly cartes: readonly CarteServie[] },
  rang: number,
): boolean =>
  !etapeFermeeDans(lu.faits, idModule, 'carte') &&
  lu.cartes.slice(0, rang).every((c) => lu.faits.sousUnites.has(cleCarte(idModule, c.lecon.carte)));

/**
 * One write of an action. A failure of the database is reported and answered `unknown`, never
 * thrown at the page (the free answer keeps its own handling, for P2002): the member is told the
 * sending failed, which is true, and nothing (no correction, no gate) leaves without its write.
 * Every report of this file carries its scope and the error only, never the member (audit K4-1:
 * `beforeSend` pseudonymizes `event.user.id`, never `extra`, and a failure sent with the member
 * next to a crisis signal of the same request would tie the signal to him).
 */
async function ecrire(ecriture: () => Promise<unknown>): Promise<boolean> {
  try {
    await ecriture();
    return true;
  } catch (err) {
    rapporterErreur('formation.write', err);
    return false;
  }
}

/**
 * The gains his data now proves (maitrises-ecriture.ts), once his row is kept: never a failure of his action. A failure
 * is reported and he goes on ; the next action stores what was missed.
 */
async function rangerSesGains(userId: string): Promise<void> {
  try {
    await rangerGains(userId);
  } catch (err) {
    rapporterErreur('formation.gains', err);
  }
}

// ---------------------------------------------------------------------------------------------
// Banks (read by `lib/pedagogie/banques.ts`, items of this module only)

const Valeur = z.union([z.string().max(200), z.number().int()]);
const Choix = z.union([Valeur, z.array(Valeur).max(20)]);
type ValeurChoix = string | number | readonly (string | number)[];

async function banque(
  famille: FamilleServie,
  module: ModuleId,
): Promise<ReadonlyMap<string, ItemBanque>> {
  return new Map((await lireBanque(famille, module)).map((i) => [i.id, i] as const));
}

const normaliser = (v: ValeurChoix) => (Array.isArray(v) ? [...v] : [v]).map(String).sort();

/**
 * The verdict on one answer, and the two facts `etats.ts` reads: a two-option item is a yes/no item
 * (found by chance one time out of two) ; an item with no anchor in the video is a new context.
 */
function juger(item: ItemBanque, choix: ValeurChoix) {
  const a = normaliser(choix);
  const b = normaliser(item.reponse);
  return {
    reussie: a.length === b.length && a.every((x, i) => x === b[i]),
    binaire: item.options.length === 2,
    contexteNeuf: item.ancre === null,
  };
}

type Stockee = { readonly itemId: string; readonly reussie: boolean };

/**
 * The attempt already stored under this key for this member (unique index `userId_attemptKey`), or
 * null. Read BEFORE the write: `createMany({ skipDuplicates })` keeps the stored row, so a resent
 * key with another choice must never be judged again (C2).
 */
function tentativeStockee(userId: string, attemptKey: string): Promise<Stockee | null> {
  return db.learningQuizAttempt.findUnique({
    where: { userId_attemptKey: { userId, attemptKey } },
    select: { itemId: true, reussie: true },
  });
}

/**
 * What he answered, as the base keeps it (not `reussie` alone): the text of each option he chose, read in the item
 * the server judged, never a text of the client. A value
 * names an option by its rank (what the pages send) or by the option's own text ; an answer is one option at least,
 * each named once. Any other answer names nothing and is null: the action refuses it before any write (a free text of
 * 200 characters, or a rank written « 7 », would stay in a table nothing ever corrects nor erases, outside the crisis
 * reading ; an empty answer and an option named twice are refused too).
 */
function choixEcrit(item: ItemBanque, choix: ValeurChoix): string[] | null {
  const valeurs = Array.isArray(choix) ? [...choix] : [choix];
  const textes = valeurs.flatMap((v) => {
    const texte =
      typeof v === 'number' ? item.options[v] : item.options.includes(v) ? v : undefined;
    return texte === undefined ? [] : [texte];
  });
  const nommees = textes.length > 0 && textes.length === valeurs.length;
  return nommees && new Set(textes).size === textes.length ? textes : null;
}

/**
 * The verdict of one answer: the stored attempt of its key decides, the choice received never (C2). Judged on the
 * options named, one reading for his answer and for the item's: a rank and the text of its option are the same
 * answer, so a row never says « the right option, wrong » (comparing the raw values judged wrong the text of the right
 * option of an item answered by rank, beside its own `choix`). Null when the
 * choice names no option of the item and no row is stored under this key: nothing is judged, nothing is written.
 * With a stored row, a choice that names no option any more (the bank changed between two sends of one key) is
 * answered by that row, as stored, and `skipDuplicates` drops what is sent.
 */
function verdictDe(item: ItemBanque, choix: ValeurChoix, stockee: Stockee | null) {
  const ecrit = choixEcrit(item, choix);
  if (!ecrit && !stockee) return null;
  const nomme = ecrit ?? [];
  const bonne = choixEcrit(item, item.reponse) ?? [];
  const v = { ...juger({ ...item, reponse: bonne }, nomme), choix: nomme };
  return stockee ? { ...v, reussie: stockee.reussie } : v;
}

/**
 * How he answered (times, pauses, erasures, changes of choice ; never a word) is never kept in
 * the row of the answer any more (its column stays SQL NULL on new rows). The entry of one answer for the follow-up,
 * or null when the browser sent none or a malformed one: then nothing goes, and the answer is written as before.
 */
function derouleDe(
  deroule: DerouleEcrit | DerouleChoix | null,
  reponse: Omit<DerouleDeReponse, 'deroule'>,
): DerouleDeReponse | null {
  return deroule ? { ...reponse, deroule } : null;
}

/**
 * Called once the rows of the answers are kept, never before: the deroules go to `noterDeroules`, which reads his
 * consent under his lock, in a transaction of its own. It never throws, and its word changes nothing here: a failed
 * or refused follow-up never refuses an answer already kept.
 */
async function suivreDeroules(
  userId: string,
  entrees: readonly (DerouleDeReponse | null)[],
): Promise<void> {
  const gardees = entrees.filter((e): e is DerouleDeReponse => e !== null);
  if (gardees.length > 0) await noterDeroules(userId, gardees);
}

/**
 * An answer may carry the token the page that served its question signed (`jeton-affichage.ts`).
 * Read apart, like the deroule: any value passes the input, so a page loaded before the lot, or a token gone bad,
 * never refuses an answer.
 */
const Affichage = z.unknown().optional();

/**
 * The server's hour of display a created row keeps, read from that token for this member and this question. Missing,
 * forged, of another member or question, from the future or older than 30 days: no key, the column stays SQL NULL and
 * the row is written as before. Never the browser's clock. Written once with the row, never changed.
 */
function avecAffichage(
  brut: unknown,
  userId: string,
  cible: string,
): { readonly presentedAt?: Date } {
  const le = heureAffichage(brut, userId, cible);
  return le ? { presentedAt: le } : {};
}

/**
 * The deroule of a question with options, as it is kept: none on a two-option question, where one change names the
 * option given up (his approved line, privacy section 9: « jamais [...] le choix que tu abandonnes ») ; elsewhere the
 * browser's, read by `lireDeroule`.
 */
function derouleDuChoix(binaire: boolean, brut: unknown): DerouleChoix | null {
  return binaire ? null : lireDeroule(DerouleChoixSchema, brut);
}

/**
 * The rows of these keys once written: the unique index kept one row per key, the first written,
 * so two sends of one key that raced both read the same row (L1a review, 4). Null when the read
 * fails (reported) or a row is missing: the action then answers `unknown`.
 */
async function rangeesApres(
  userId: string,
  attemptKeys: readonly string[],
): Promise<readonly Stockee[] | null> {
  try {
    const lignes = await Promise.all(attemptKeys.map((k) => tentativeStockee(userId, k)));
    return lignes.every((l) => l !== null) ? (lignes as Stockee[]) : null;
  } catch (err) {
    rapporterErreur('formation.write', err);
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Actions

/**
 * His certitude, sent with the answer (K2C): one of the closed list, or absent (a page loaded before it: an answer is
 * never lost for want of it). Any other value refuses the whole answer, as an unknown field does, before any write.
 */
const CertitudeInput = z.enum(CERTITUDES).optional();
/** The certitude as the row keeps it: absent, the column stays SQL NULL. Written with the row, never after. */
const avecCertitude = (c: Certitude | undefined): { readonly certitude?: Certitude } =>
  c ? { certitude: c } : {};

const VisionnageInput = z.strictObject({
  declaration: z.unknown(),
  completion: z.unknown(),
  question: z.strictObject({
    attemptKey: z.uuid(),
    seriesId: z.uuid(),
    itemId: z.string().min(1).max(128),
    choix: Choix,
    certitude: CertitudeInput,
    /** Read apart by `lireDeroule`: a malformed one never refuses the answer. */
    deroule: z.unknown().optional(),
    /** The token of its display (`avecAffichage`): read apart, never a refusal. */
    affichage: Affichage,
  }),
});

/**
 * "I have already seen this video", with its notion question (REGLES §12): the declaration and the
 * attempt are recorded ; the video step is completed only on a right answer. A wrong answer closes
 * nothing: the member may try again, with new keys. The answer is a gate (`PorteVisionnage`): no
 * right option, no explanation, so a bank of one item asked again gives nothing away (C1, C14).
 */
export async function declarerVisionnageAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  const p = VisionnageInput.safeParse(input);
  if (!p.success) return INVALIDE;
  const declaration = evenement(p.data.declaration, 'video_declaree_vue');
  const fin = completion(p.data.completion, 'video');
  if (!declaration || !fin || !declaration.unitKey.startsWith(`${fin.module}.video.`))
    return INVALIDE;
  const faits = await faitsDuMembre(userId);
  if (etapeFermeeDans(faits, fin.module, 'video')) return FERMEE;
  const q = p.data.question;
  const item = (await banque('banque-questions', fin.module)).get(q.itemId);
  // The question must be a served item (`servable`, the one rule the page reads) anchored in the
  // declared video (`<module>.video.<cle>`, found by the number written on it, never by its rank),
  // and only a principal video completes the step: a
  // satellite (a replay joined to the module) or an archived video never does.
  const video = videoDeCle(fin.module, moduleParcours(fin.module).videos, declaration.unitKey);
  if (
    !item ||
    !servable(item) ||
    video?.role !== 'principale' ||
    item.ancre?.videoId !== video.vimeoId
  )
    return INCONNU;
  const stockee = await tentativeStockee(userId, q.attemptKey);
  if (stockee && stockee.itemId !== item.id) return INVALIDE;
  const verdict = verdictDe(item, q.choix, stockee);
  if (!verdict) return INVALIDE;
  const tentative = {
    userId,
    attemptKey: q.attemptKey,
    notionId: item.notionId,
    itemId: item.id,
    seriesId: q.seriesId,
    ordre: 0,
    contentHash: empreinteItem(item),
    ...verdict,
    ...avecCertitude(q.certitude),
    ...avecAffichage(q.affichage, userId, CIBLES.visionnage(item.id)),
  };
  const ecrit = await ecrire(() =>
    db.learningQuizAttempt.createMany({ data: [tentative], skipDuplicates: true }),
  );
  const rangee = ecrit ? (await rangeesApres(userId, [q.attemptKey]))?.[0] : undefined;
  if (!rangee) return PANNE;
  if (rangee.itemId !== item.id) return INVALIDE;
  // The row is kept ; how he answered goes to the follow-up, never in the row.
  await suivreDeroules(userId, [
    derouleDe(derouleDuChoix(verdict.binaire, q.deroule), {
      reponse: q.attemptKey,
      question: item.id,
      notion: item.notionId,
      serie: q.seriesId,
      contentHash: tentative.contentHash,
    }),
  ]);
  // L1b, step 6: a right answer completes the sub-unit, the declared video `<module>.video.<cle>`.
  const { eventKey, occurredAt, unitKey } = declaration;
  const evenements: Evenement[] = [declaration];
  if (rangee.reussie) evenements.push(completionServeur(eventKey, occurredAt, unitKey));
  const declare = await ecrire(() =>
    db.learningEvent.createMany({
      data: evenements.map((e) => ligne(userId, e)),
      skipDuplicates: true,
    }),
  );
  if (!declare) return PANNE;
  // L1b, step 8 (X2 n.2): the step only once every principal video of the module is done (module 5
  // serves two). Two right answers sent together (two tabs) both read the facts before writing, so
  // the sub-units are read again AFTER this write (one read): the last one to validate sees both.
  // The step is written under a key derived from the key received (`completionServeur`), never the
  // client's key as it came: a resent request writes the same row, kept once by `skipDuplicates`.
  const relus = rangee.reussie ? await lireDuMembre(userId, faitsDuMembre) : faits;
  if (!relus) return PANNE;
  const principales = moduleParcours(fin.module).videos.flatMap((v) =>
    v.role === 'principale' ? [cleVideo(fin.module, v)] : [],
  );
  const complete =
    rangee.reussie && principales.every((k) => k === unitKey || relus.sousUnites.has(k));
  if (complete) {
    const etape = completionServeur(fin.e.eventKey, fin.e.occurredAt, fin.e.unitKey);
    const ecrite = await ecrire(() =>
      db.learningEvent.createMany({ data: [ligne(userId, etape)], skipDuplicates: true }),
    );
    if (!ecrite) return PANNE;
  }
  revalider();
  return {
    ok: true,
    reussie: rangee.reussie,
    porte: { itemId: item.id, reussie: rangee.reussie, ancre: item.ancre },
    // X1 n.8: the page says "the next step is open" only when the video step is done.
    etapeFaite: complete || (relus.actes[fin.module]?.soumis.has('video') ?? false),
  };
}

const AutoEvaluationInput = z.strictObject({
  evaluations: z.array(z.unknown()).min(1).max(OBJECTIFS.length),
  completion: z.unknown(),
});

/**
 * The self-assessment of the module (step 3): a fact of the member, never a score (REGLES §12). D3 (L4C-2): one
 * evaluation per objective his served cards carry (`objectifsPortes`), never one no card carries, and the step is
 * complete when ALL are stored: they come together, each objective once, each hot (the cold one is the delayed
 * reminder, `rappel`), each with its own event key, and are written with the completion in ONE write. An envelope that
 * misses one, repeats one or names one no card carries is refused whole, nothing written (a key repeated would let
 * `skipDuplicates` drop an evaluation while the step completes).
 */
export async function deposerAutoEvaluationAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  const p = AutoEvaluationInput.safeParse(input);
  if (!p.success) return INVALIDE;
  const fin = completion(p.data.completion, 'auto-evaluation');
  const lues = p.data.evaluations.map((e) => evenement(e, 'auto_evaluation'));
  const evaluations = lues.filter(
    (e): e is De<'auto_evaluation'> => e !== null && e.payload.contexte === 'chaud',
  );
  if (!fin || evaluations.length !== lues.length) return INVALIDE;
  const ids = evaluations.map((e) => e.payload.objectifId);
  const cles = [fin.e.eventKey, ...evaluations.map((e) => e.eventKey)];
  if (
    ids.some((id) => !id.startsWith(`${fin.module}.`)) ||
    new Set(ids).size !== ids.length ||
    new Set(cles).size !== cles.length
  )
    return INVALIDE;
  const lu = await lireServi(userId, fin.module);
  if (!lu) return PANNE;
  if (etapeFermeeDans(lu.faits, fin.module, 'auto-evaluation')) return FERMEE;
  const portes = objectifsPortes(
    fin.module,
    lu.cartes.map((c) => c.lecon),
  ).map((o) => o.id);
  if (portes.length === 0 || ids.some((id) => !portes.includes(id))) return INCONNU;
  const rangees = new Set<string>(ids);
  if (portes.some((id) => !rangees.has(id))) return INVALIDE;
  const ecrit = await ecrire(() =>
    db.learningEvent.createMany({
      data: [...evaluations.map((e) => ligne(userId, e)), ligne(userId, fin.e)],
      skipDuplicates: true,
    }),
  );
  if (!ecrit) return PANNE;
  revalider();
  return { ok: true };
}

const TestInput = z.strictObject({
  completion: z.unknown(),
  seriesId: z.uuid(),
  /** The token of the display of the whole series (`avecAffichage`): read apart, never a refusal. */
  affichage: Affichage,
  reponses: z
    .array(
      z.strictObject({
        attemptKey: z.uuid(),
        itemId: z.string().min(1).max(128),
        choix: Choix,
        certitude: CertitudeInput,
        /** Read apart by `lireDeroule`: a malformed one never refuses the series. */
        deroule: z.unknown().optional(),
      }),
    )
    .min(1)
    .max(50),
});

/**
 * "Vérifie ce que tu sais faire": judged without any AI ; tried, even failed, opens the next step.
 * Tried means the whole served series: exactly the items the page serves (`itemsDuTest`, the
 * `servable` rule, `tientSansImage`), each one once (C13). A resent key is judged by its stored row (C2).
 */
export async function tenterTestAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  const p = TestInput.safeParse(input);
  const fin = p.success ? completion(p.data.completion, 'test-de-notion') : null;
  if (!p.success || !fin) return INVALIDE;
  if (await etapeFermee(userId, fin.module, 'test-de-notion')) return FERMEE;
  // A module with an exam: its questions are the ones the server drew for this passage, and they are sent once.
  const epreuve = await lireDuMembre(userId, async (membre) => ({
    etat: await lireEtatDeLEpreuve(membre, fin.module),
  }));
  if (!epreuve) return PANNE;
  const passage = epreuve.etat;
  // Already sealed, by this very send, another tab or a page read before: nothing is written, the screen reads what is kept.
  if (passage && passage.statut !== 'questions') {
    revalider();
    return { ok: true };
  }
  const stockes = passage?.questions ?? (await lireBanque('banque-tests', fin.module));
  const items = new Map(stockes.map((i) => [i.id, i] as const));
  const { reponses } = p.data;
  if (reponses.some((r) => !items.has(r.itemId))) return INCONNU;
  const recus = new Set(reponses.map((r) => r.itemId));
  // A question whose image cannot be drawn is withheld from the page, and the image may come or go between the page and
  // this send: such a question is judged when it was answered, and never makes the series refused when it was not.
  const servables = stockes.filter(servable);
  const servis = servables.filter(tientSansImage).map((i) => i.id);
  // A key repeated in one series would write its first row, then the series would be refused after
  // the write: an orphan attempt (L1a-bis review, 4). Refused before any write.
  const cles = new Set(reponses.map((r) => r.attemptKey));
  if (
    cles.size !== reponses.length ||
    recus.size !== reponses.length ||
    [...recus].some((id) => !servables.some((i) => i.id === id)) ||
    servis.some((id) => !recus.has(id))
  )
    return INVALIDE;
  const stockees = await Promise.all(reponses.map((r) => tentativeStockee(userId, r.attemptKey)));
  const tentatives: (NonNullable<ReturnType<typeof verdictDe>> & {
    readonly userId: string;
    readonly attemptKey: string;
    readonly notionId: string;
    readonly itemId: string;
    readonly seriesId: string;
    readonly ordre: number;
    readonly contentHash: string;
    readonly certitude?: Certitude;
    readonly presentedAt?: Date;
    readonly piege?: string;
  })[] = [];
  const seriesId = serieDuPassage(passage?.n ?? 0, p.data.seriesId);
  // One display for the whole series: every attempt of it keeps the hour its page was served.
  const presentee = avecAffichage(p.data.affichage, userId, CIBLES.test(fin.e.unitKey));
  const jugees: ItemBanque[] = [];
  const deroules: (DerouleDeReponse | null)[] = [];
  for (const [ordre, r] of reponses.entries()) {
    const item = items.get(r.itemId);
    if (!item) return INCONNU;
    const stockee = stockees[ordre] ?? null;
    if (stockee && stockee.itemId !== item.id) return INVALIDE;
    const verdict = verdictDe(item, r.choix, stockee);
    if (!verdict) return INVALIDE;
    jugees.push(item);
    const piege = verdict.reussie ? null : piegeChoisi(item, verdict.choix);
    deroules.push(
      derouleDe(derouleDuChoix(verdict.binaire, r.deroule), {
        reponse: r.attemptKey,
        question: item.id,
        notion: item.notionId,
        serie: p.data.seriesId,
        contentHash: empreinteItem(item),
      }),
    );
    tentatives.push({
      userId,
      attemptKey: r.attemptKey,
      notionId: item.notionId,
      itemId: item.id,
      seriesId,
      ordre,
      contentHash: empreinteItem(item),
      ...verdict,
      ...(piege ? { piege } : {}),
      ...avecCertitude(r.certitude),
      ...presentee,
    });
  }
  if (passage) {
    // Its step is done with its last act (`etapeFaite`), not here.
    const scelle = await sceller(passage, userId, fin.module, p.data.seriesId, tentatives);
    if (scelle === 'panne') return PANNE;
    if (scelle === 'ecrit') await suivreDeroules(userId, deroules);
    await rangerSesGains(userId);
    revalider();
    // No correction before the last act of the exam: none leaves the server here.
    return { ok: true };
  }
  // The attempts first ; the corrections come from the rows the index kept (C2, L1a review 4).
  const ecrit = await ecrire(() =>
    db.learningQuizAttempt.createMany({ data: tentatives, skipDuplicates: true }),
  );
  const rangees = ecrit
    ? await rangeesApres(
        userId,
        reponses.map((r) => r.attemptKey),
      )
    : null;
  if (!rangees) return PANNE;
  if (rangees.some((l, i) => l.itemId !== jugees[i]!.id)) return INVALIDE;
  // The rows are kept ; how he answered goes to the follow-up, never in them.
  await suivreDeroules(userId, deroules);
  const complete = await ecrire(() =>
    db.learningEvent.createMany({ data: [ligne(userId, fin.e)], skipDuplicates: true }),
  );
  if (!complete) return PANNE;
  await rangerSesGains(userId);
  revalider();
  return { ok: true, resultats: jugees.map((item, i) => corriger(item, rangees[i]!.reussie)) };
}

/**
 * The mirror of a module, his words before and after it: the only moments this action takes. A card's production
 * (`carte`) and the before-test (`pre`) have
 * their own actions: taken here, they would complete the step `question-libre` in the middle of the cards.
 */
const MOMENTS_DU_MIROIR = [
  'avant',
  'apres',
] as const satisfies readonly (typeof MOMENTS_QUESTION)[number][];

/** The fingerprint of the statement the page showed (`empreinteEnonce`): sha256, lower-case hex. */
const RE_EMPREINTE = /^[0-9a-f]{64}$/;

const QuestionLibreInput = z.strictObject({
  completion: z.unknown(),
  questionKey: z.string().max(QUESTION_KEY_MAX).regex(RE_QUESTION_KEY),
  moment: z.enum(MOMENTS_DU_MIROIR),
  enonceVu: z.string().regex(RE_EMPREINTE),
  reponse: z.string().min(1).max(REPONSE_MAX),
  /** Read apart by `lireDeroule`: a malformed one never refuses the answer. */
  deroule: z.unknown().optional(),
  /** The token of its display (`avecAffichage`): read apart, never a refusal. */
  affichage: Affichage,
});

/**
 * One read of an action for the member of the session (the free answers, the re-read
 * of the sub-units). A failure is reported, scope and error only,
 * and answered null: the caller answers `unknown`, the sending failed.
 */
async function lireDuMembre<T>(
  userId: string,
  lecture: (membre: string) => Promise<T>,
): Promise<T | null> {
  try {
    return await lecture(userId);
  } catch (err) {
    rapporterErreur('formation.read', err);
    return null;
  }
}

/**
 * The one read of a free answer, after the detection (L1b, step 6: an action that needs the facts
 * reads them once): the member's facts and the served cards. A failure is reported, scope and error
 * only, and the caller answers `unknown` with the crisis level (L1a review, 5), the sending failed.
 */
function lireServi(
  userId: string,
  module: ModuleId,
): Promise<{ readonly faits: FaitsMembre; readonly cartes: readonly CarteServie[] } | null> {
  return lireDuMembre(userId, async (membre) => {
    const [faits, cartes] = await Promise.all([faitsDuMembre(membre), servies(module)]);
    return { faits, cartes };
  });
}

/** A free answer a send writes, as the base keeps it ; `answerText` null: a row it does not write (a link left empty). */
type Ecrite = {
  readonly questionKey: string;
  readonly moment: string;
  readonly answerText: string | null;
};

/**
 * Once the base holds an answer for these keys, whether it holds exactly what this send writes. That
 * is his own send again after an answer lost on its way (the screen offers « Réessayer » with the same text): stored,
 * never refused. Another text stays `already_answered`. A failed read is reported and answers no: the stored answer stays.
 */
async function dejaRangee(userId: string, ecrites: readonly Ecrite[]): Promise<boolean> {
  try {
    const lues = await Promise.all(
      ecrites.map((e) =>
        db.formationFreeAnswer.findUnique({
          where: {
            userId_questionKey_moment: { userId, questionKey: e.questionKey, moment: e.moment },
          },
          select: { answerText: true },
        }),
      ),
    );
    return ecrites.every((e, i) => (lues[i]?.answerText ?? null) === e.answerText);
  } catch (err) {
    rapporterErreur('formation.read', err);
    return false;
  }
}

/** The free answer of his return (`cleSeance`, moment `seance`), as the base keeps it. */
const ecriteSeance = (module: ModuleId, answerText: string): Ecrite => ({
  questionKey: cleSeance(module),
  moment: MOMENT_SEANCE,
  answerText,
});

/**
 * The write of a free answer with its completions, in one transaction: P2002 (the unique index
 * `[userId, questionKey, moment]`) cancels it whole and answers `already_answered`, unless the base
 * holds exactly what this send writes (`dejaRangee`: his own send again, then null) ; any other
 * failure is reported, scope and error only (audit K4-1), and answered `unknown`. Null: written.
 */
async function ranger(
  renvoi: { readonly userId: string; readonly ecrites: readonly Ecrite[] } | null,
  ecriture: () => Promise<unknown>,
): Promise<ResultatFormation | null> {
  try {
    await ecriture();
    return null;
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === 'P2002') {
      if (renvoi && (await dejaRangee(renvoi.userId, renvoi.ecrites))) return null;
      return { ok: false, error: 'already_answered' };
    }
    rapporterErreur('formation.free_answer', err);
    return PANNE;
  }
}

/**
 * The crisis level of a free answer, for the page alone, which shows the member the help.
 * The formation no longer sends a crisis signal
 * to the error service. A health signal is sensitive data ; without an identity it lets nobody help
 * (the headers that carry the request's address, `x-forwarded-for` among them, are filtered by
 * `beforeSend`, in `sentry.server.config.ts`). The help goes through
 * the member's screen, and the text stays where every answer is kept (a product decision: the
 * numbers only) ; the « avant » of a report is on no screen of the coach, its member alone reads it again. The technical ERROR reports stay. Every text given is
 * read, the raw input and the cleaned one. No audit row: the closed list of audit actions
 * lives in lib/auth/audit.ts, which the pedagogy never touches.
 */
function signalerCrise(...textes: readonly string[]): NiveauCrise | null {
  return niveauAlerte(...textes);
}

/**
 * A refused envelope can be as long as the body of a server action (one
 * megabyte by default in Next.js), far beyond REPONSE_MAX. Its crisis is read on its head only,
 * four times the longest answer: the detectors never run over a megabyte for a request that
 * writes nothing, and a phrase at the head of a long text is still seen.
 */
const LECTURE_REFUSEE_MAX = 4 * REPONSE_MAX;

/**
 * A refused envelope (an answer too long, a field missing): when its answer is a string, its head
 * (LECTURE_REFUSEE_MAX characters) is still read for a crisis, so the page can show the help
 * (X1 n.5, T20) ; nothing of it is kept. B2, P10: a send over the bound of free texts is refused the same way
 * (`LIMITE`), its head read for a crisis too: the help never depends on the bound (C3).
 */
function refusee(input: unknown, refus: ResultatFormation = INVALIDE): ResultatFormation {
  const champ = (input as { reponse?: unknown } | null)?.reponse;
  const brut = typeof champ === 'string' ? champ.slice(0, LECTURE_REFUSEE_MAX) : null;
  const niveau = brut === null ? null : signalerCrise(brut, safeFreeText(bienFormer(brut)));
  return niveau ? { ...refus, crisisLevel: niveau } : refus;
}

/**
 * The free answer (never graded). The statement is re-read in the served card (`enonceServi`, the
 * block whose key and moment are the ones received): no served block, `unknown_item`. Guards before
 * any write, in this order: `safeFreeText`, then the crisis detector on its copies
 * and on the raw input (`criseDe`: a phone's curly apostrophe, an invisible character
 * or a text without its accents no longer hides a crisis, L1a review M2, X1 n.3 and n.4). The crisis
 * level goes back to the page on EVERY outcome, a refused envelope (X1 n.5), refusal, failed read and
 * failed write included (C3): the page shows the crisis resources whatever became of the text, and
 * the level never leaves the server (X4 n.1). The text is persisted anyway, as cleaned, never as a
 * copy ; once it is, the second filter reads it for an injection only while an AI reads the
 * answers (`signalerInjection`, H2), and never blocks.
 */
export async function deposerQuestionLibreAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  // B2, P10: the bound of free-text sends, before any read.
  if (envoiTexteRefuse(userId)) return refusee(input, LIMITE);
  const p = QuestionLibreInput.safeParse(input);
  const fin = p.success ? completion(p.data.completion, 'question-libre') : null;
  if (!p.success || !fin || !p.data.questionKey.startsWith(`${fin.module}.`)) return refusee(input);
  const { questionKey, moment } = p.data;
  // Well formed first: lone surrogates become U+FFFD, so the one-pass strip of `safeFreeText` never
  // glues two halves into a hidden tag character that the AI would later read (research W1).
  const reponse = safeFreeText(bienFormer(p.data.reponse));
  if (!reponse) return INVALIDE;
  const niveau = signalerCrise(p.data.reponse, reponse);
  const avecNiveau = (r: ResultatFormation): ResultatFormation =>
    niveau ? { ...r, crisisLevel: niveau } : r;
  // M3: the moment « avant » (the mirror at the start of a module) asks only an
  // open module and never completes the step ; the completion received names the module and the
  // step: read here, written for the other moments only.
  const avant = moment === 'avant';
  const lu = await lireServi(userId, fin.module);
  if (!lu) return avecNiveau(PANNE);
  if (etapeFermeeDans(lu.faits, fin.module, avant ? 'debut-du-module' : 'question-libre'))
    return avecNiveau(FERMEE);
  const lecons = lu.cartes.map((c) => c.lecon);
  const enonce = enonceServi(lecons, fin.module, questionKey, moment);
  if (enonce === null) return avecNiveau(INCONNU);
  // The question is our content: one the action would not store (empty once cleaned, or carrying an
  // injection structure) is refused, never stored ; the card is refused at load for it too (M3).
  const question = enonceStockable(enonce);
  if (!question) return avecNiveau(INVALIDE);
  // L1b, step 6 (L1B-DECISION Q5): the statement read, by its fingerprint ; a card reloaded between
  // reading and sending would store a question the member never read.
  if (empreinteEnonce(question) !== p.data.enonceVu) return avecNiveau(RECHARGE);
  const data = {
    userId,
    questionKey,
    moment,
    questionText: question,
    answerText: reponse,
    ...avecAffichage(p.data.affichage, userId, CIBLES.ecrit(questionKey, moment)),
  };
  const renvoi = { userId, ecrites: [{ questionKey, moment, answerText: reponse }] };
  const refus = await ranger(renvoi, () =>
    avant
      ? db.formationFreeAnswer.create({ data })
      : db.$transaction([
          db.formationFreeAnswer.create({ data }),
          db.learningEvent.createMany({ data: [ligne(userId, fin.e)], skipDuplicates: true }),
        ]),
  );
  if (refus) return avecNiveau(refus);
  await suivreDeroules(userId, [
    derouleDe(lireDeroule(DerouleEcritSchema, p.data.deroule), {
      reponse: `${questionKey}|${moment}`,
      question: questionKey,
    }),
  ]);
  signalerInjection([p.data.reponse, reponse]);
  await rangerSesGains(userId);
  revalider();
  return avecNiveau({ ok: true });
}

const SiAlorsInput = z.strictObject({
  module: z.enum(MODULES),
  enonceVu: z.string().regex(RE_EMPREINTE),
  reponse: z.string().min(1).max(REPONSE_MAX),
  /** Read apart by `lireDeroule`: a malformed one never refuses the sentence. */
  deroule: z.unknown().optional(),
  /** The token of its display (`avecAffichage`): read apart, never a refusal. */
  affichage: Affichage,
});

/**
 * His sentence « si... alors » for his next session, at the mirror of the module (rendered once the last
 * step of its chain, the notion test for module 1, was submitted). A free answer, never graded, stored as one
 * (`formationFreeAnswer`, key `<module>.si-alors`, moment `si-alors`), through the guards of `deposerQuestionLibreAction`
 * in their order, the crisis level on EVERY outcome. The statement is ours (`miroir.si-alors.question`), checked
 * by its fingerprint. It completes no step ; like every action it revalidates `/formation` and its layout, and the
 * field that shows the crisis help stays mounted on the mirror by `EcranRetenu`.
 */
export async function deposerSiAlorsAction(input: unknown): Promise<ResultatFormation> {
  return rangerPhraseDuMiroir(input, {
    demandee: () => true,
    cle: cleSiAlors,
    moment: MOMENT_SI_ALORS,
    question: COPY['miroir.si-alors.question'],
  });
}

/**
 * His letter (product decision): the optional line « ce que tu veux te dire dans quelques mois »
 * at the mirror of module 1 only, after « si... alors ». Stored like it (key `<module>.lettre`, moment `lettre`), through
 * the same guards and the crisis level on every outcome ; refused for any other module. The mirror never reads its text.
 */
export async function deposerLettreAction(input: unknown): Promise<ResultatFormation> {
  return rangerPhraseDuMiroir(input, {
    demandee: lettreDemandee,
    cle: cleLettre,
    moment: MOMENT_LETTRE,
    question: COPY['miroir.lettre.question'],
  });
}

const SeanceBase = {
  module: z.enum(MODULES),
  eventKey: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  /** The token of its display (`avecAffichage`): read apart, never a refusal. */
  affichage: Affichage,
};
/** The three gestures of his return: a line ; « pas encore tradé » (no text of his) ; « Continuer » when no sentence was stored. */
const SeanceInput = z.discriminatedUnion('geste', [
  z.strictObject({
    ...SeanceBase,
    geste: z.literal('ligne'),
    enonceVu: z.string().regex(RE_EMPREINTE),
    reponse: z.string().min(1).max(REPONSE_MAX),
    /** Read apart by `lireDeroule`: a malformed one never refuses his line. */
    deroule: z.unknown().optional(),
  }),
  z.strictObject({
    ...SeanceBase,
    geste: z.literal('pas-encore'),
    enonceVu: z.string().regex(RE_EMPREINTE),
  }),
  z.strictObject({ ...SeanceBase, geste: z.literal('sans-phrase') }),
]);

/**
 * Product decision: a module after the first opens by his return,
 * in one line, on how his sentence « si... alors » of the module before went in a real session ; « pas encore tradé »
 * opens it too (the server stores its own words, never a text of the client), and a module whose sentence he never wrote
 * opens by « Continuer », without a free answer. A light proof, never a judgement (D15): no line is refused for what it
 * says ; an empty one is not a line. Guards, in this order: the text cleaned, then the crisis detector
 * (the level on EVERY outcome, T20, C3) ; the facts read once ; « Commencer » touched ; a return already stored is
 * `already_answered` (before `step_closed`) ; the return not due (the first module, the module
 * before not ended, a module already begun) is `step_closed` ; the gesture against the sentence stored ; the statement
 * by its fingerprint. ONE transaction: the answer (`cleSeance`, moment `seance`) and its completion, whose event key the
 * server derives (`completionServeur`), so a resent request is kept once.
 */
export async function deposerSeanceAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  // B2, P10: the bound of free-text sends, before any read.
  if (envoiTexteRefuse(userId)) return refusee(input, LIMITE);
  const p = SeanceInput.safeParse(input);
  if (!p.success) return refusee(input);
  const d = p.data;
  // Before a module that is not published, his line is the one
  // gesture ; « pas encore » and « sans phrase » only exist in front of a module that opens: refused here, not
  // only hidden. His line is stored under the key of that module, with the statement he saw.
  const publie = PUBLICATION.has(d.module);
  if (!publie && d.geste !== 'ligne') return INVALIDE;
  const brut = d.geste === 'ligne' ? d.reponse : null;
  const reponse = brut === null ? null : safeFreeText(bienFormer(brut));
  if (brut !== null && !reponse) return INVALIDE;
  const niveau = brut !== null && reponse ? signalerCrise(brut, reponse) : null;
  const avecNiveau = (r: ResultatFormation): ResultatFormation =>
    niveau ? { ...r, crisisLevel: niveau } : r;
  // A module not published takes a line only when it is the FIRST one not published of the
  // structure (the rule of `retourAttendu`) ; refused before any read, its crisis level kept (T20).
  if (!publie && d.module !== chaineOuverte()[PUBLICATION.size]?.id) return avecNiveau(FERMEE);
  const faits = await lireDuMembre(userId, faitsDuMembre);
  if (!faits) return avecNiveau(PANNE);
  if (!faits.entreeVue) return avecNiveau(FERMEE);
  if (faits.actes[d.module]?.seanceRangee) {
    // His own line sent again after an answer lost on its way is stored, never refused.
    const meme = reponse !== null && (await dejaRangee(userId, [ecriteSeance(d.module, reponse)]));
    return avecNiveau(meme ? { ok: true } : { ok: false, error: 'already_answered' });
  }
  if (!seanceOuverte(d.module, faits.actes)) return avecNiveau(FERMEE);
  // No sentence stored (null) and a failed read (reported, `unknown`) stay two outcomes.
  let phrase: string | null;
  try {
    phrase = await phraseARelire(userId, d.module);
  } catch (err) {
    rapporterErreur('formation.read', err);
    return avecNiveau(PANNE);
  }
  if ((d.geste === 'sans-phrase') !== (phrase === null)) return avecNiveau(INVALIDE);
  const fait = ligne(userId, completionServeur(d.eventKey, d.occurredAt, cleSeance(d.module)));
  if (d.geste === 'sans-phrase') {
    if (!(await ecrire(() => db.learningEvent.createMany({ data: [fait], skipDuplicates: true }))))
      return avecNiveau(PANNE);
    revalider();
    return avecNiveau({ ok: true });
  }
  const question = enonceStockable(COPY[publie ? 'seance.question' : 'seance.attente.question']);
  if (!question) return avecNiveau(PANNE);
  if (empreinteEnonce(question) !== d.enonceVu) return avecNiveau(RECHARGE);
  const texte = reponse ?? enonceStockable(COPY['seance.pas-encore.reponse']);
  if (!texte) return avecNiveau(PANNE);
  const renvoi = { userId, ecrites: [ecriteSeance(d.module, texte)] };
  const refus = await ranger(renvoi, () =>
    db.$transaction([
      db.formationFreeAnswer.create({
        data: {
          userId,
          questionKey: cleSeance(d.module),
          moment: MOMENT_SEANCE,
          questionText: question,
          answerText: texte,
          ...avecAffichage(d.affichage, userId, CIBLES.ecrit(cleSeance(d.module), MOMENT_SEANCE)),
        },
      }),
      db.learningEvent.createMany({ data: [fait], skipDuplicates: true }),
    ]),
  );
  if (refus) return avecNiveau(refus);
  // The app's own sentence (not traded yet) is not his: no deroule for it.
  await suivreDeroules(userId, [
    derouleDe(d.geste === 'ligne' ? lireDeroule(DerouleEcritSchema, d.deroule) : null, {
      reponse: `${cleSeance(d.module)}|${MOMENT_SEANCE}`,
      question: cleSeance(d.module),
    }),
  ]);
  if (brut !== null && reponse) signalerInjection([brut, reponse]);
  revalider();
  return avecNiveau({ ok: true });
}

/** One sentence of the mirror (« si... alors », his letter): the guards of `deposerQuestionLibreAction`, in their order. */
async function rangerPhraseDuMiroir(
  input: unknown,
  phrase: {
    readonly demandee: (module: ModuleId) => boolean;
    readonly cle: (module: ModuleId) => string;
    readonly moment: string;
    readonly question: string;
  },
): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  // B2, P10: the bound of free-text sends, before any read ; here for « si... alors » and his letter both.
  if (envoiTexteRefuse(userId)) return refusee(input, LIMITE);
  const p = SiAlorsInput.safeParse(input);
  if (!p.success) return refusee(input);
  const reponse = safeFreeText(bienFormer(p.data.reponse));
  if (!reponse) return INVALIDE;
  const niveau = signalerCrise(p.data.reponse, reponse);
  const avecNiveau = (r: ResultatFormation): ResultatFormation =>
    niveau ? { ...r, crisisLevel: niveau } : r;
  const { module } = p.data;
  if (!phrase.demandee(module)) return avecNiveau(INVALIDE);
  const faits = await lireDuMembre(userId, faitsDuMembre);
  if (!faits) return avecNiveau(PANNE);
  const derniere = derniereEtape(module);
  if (!faits.entreeVue || !derniere || !(faits.actes[module]?.soumis.has(derniere) ?? false))
    return avecNiveau(FERMEE);
  const question = enonceStockable(phrase.question);
  if (!question) return avecNiveau(PANNE);
  if (empreinteEnonce(question) !== p.data.enonceVu) return avecNiveau(RECHARGE);
  const renvoi = {
    userId,
    ecrites: [{ questionKey: phrase.cle(module), moment: phrase.moment, answerText: reponse }],
  };
  const refus = await ranger(renvoi, () =>
    db.formationFreeAnswer.create({
      data: {
        userId,
        questionKey: phrase.cle(module),
        moment: phrase.moment,
        questionText: question,
        answerText: reponse,
        ...avecAffichage(p.data.affichage, userId, CIBLES.ecrit(phrase.cle(module), phrase.moment)),
      },
    }),
  );
  if (refus) return avecNiveau(refus);
  await suivreDeroules(userId, [
    derouleDe(lireDeroule(DerouleEcritSchema, p.data.deroule), {
      reponse: `${phrase.cle(module)}|${phrase.moment}`,
      question: phrase.cle(module),
    }),
  ]);
  signalerInjection([p.data.reponse, reponse]);
  revalider();
  return avecNiveau({ ok: true });
}

const ProductionInput = z.strictObject({
  questionKey: z.string().max(QUESTION_KEY_MAX).regex(RE_QUESTION_KEY),
  enonceVu: z.string().regex(RE_EMPREINTE),
  eventKey: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  reponse: z.string().min(1).max(REPONSE_MAX),
  /** Sent only when the member filled it, and only the question that asks it (`lienDemande`) takes one. */
  lien: z.string().max(TRADINGVIEW_URL_MAX).optional(),
  /** The deroule of his answer, read apart by `lireDeroule`: a malformed one never refuses it ; never on the link. */
  deroule: z.unknown().optional(),
  /** The token of its display (`avecAffichage`): read apart, never a refusal. */
  affichage: Affichage,
});

/**
 * The written production of a card, its proof. The client sends the
 * question key, the fingerprint of the statement it showed, an event key, its clock and the text ;
 * never a card key: the card is the served one that carries the block `carte` of this key, and the
 * keys written are built here (`cleCarte`, `cleEtape`). Same text guards as the mirror, in the same
 * order. The card opens when the step `carte` is open and every served card before it is done (the
 * order of `cartesServies`): checked here, so no race between two cards. ONE transaction: the
 * answer, the completion of the card (`contentHash`: the hash of the card served), and the step
 * `carte` when every served card is then done ; P2002 cancels it whole (`already_answered`).
 *
 * Product decision (the TradingView link only): beside his answer to
 * card 8, an optional link to his chart, kept with it under the same frozen key (moment `lien`), in the same
 * transaction. It follows the journal's rule (`tradingViewUrlRequiredSchema`: https, tradingview.com or a sub-domain ;
 * the field is sent only when filled, so an empty one is refused) ; any other link is `invalid_link`, and a link on
 * another question `invalid_input`, both before any write, the crisis level of his text on every outcome (C3). The app
 * keeps it as a text: nothing is sent to TradingView, nothing is fetched from it.
 */
export async function deposerProductionAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  // B2, P10: the bound of free-text sends, before any read.
  if (envoiTexteRefuse(userId)) return refusee(input, LIMITE);
  const p = ProductionInput.safeParse(input);
  const idModule = p.success ? moduleDe(p.data.questionKey) : null;
  if (!p.success || !idModule) return refusee(input);
  const { questionKey, enonceVu, eventKey, occurredAt } = p.data;
  const reponse = safeFreeText(bienFormer(p.data.reponse));
  if (!reponse) return INVALIDE;
  const niveau = signalerCrise(p.data.reponse, reponse);
  const avecNiveau = (r: ResultatFormation): ResultatFormation =>
    niveau ? { ...r, crisisLevel: niveau } : r;
  let lien: { readonly question: string; readonly adresse: string } | null = null;
  if (p.data.lien !== undefined) {
    if (!lienDemande(questionKey)) return avecNiveau(INVALIDE);
    const adresse = tradingViewUrlRequiredSchema.safeParse(lienSansBords(p.data.lien));
    if (!adresse.success) return avecNiveau(LIEN_INVALIDE);
    // Kept as the URL parser writes it, so a control character never reaches the base, and the text
    // shown one day to the coach is the real target ; once encoded it stays within the guard's width.
    const href = new URL(adresse.data).href;
    if (href.length > TRADINGVIEW_URL_MAX) return avecNiveau(LIEN_INVALIDE);
    const question = enonceStockable(COPY['carte.lien.question']);
    if (!question) return avecNiveau(PANNE);
    lien = { question, adresse: href };
  }
  const lu = await lireServi(userId, idModule);
  if (!lu) return avecNiveau(PANNE);
  const enonces = lu.cartes.map((c) => enonceServi([c.lecon], idModule, questionKey, 'carte'));
  const rang = enonces.findIndex((e) => e !== null);
  const servie = lu.cartes[rang];
  const enonce = enonces[rang];
  if (!servie || !enonce) return avecNiveau(INCONNU);
  const question = enonceStockable(enonce);
  if (!question) return avecNiveau(INVALIDE);
  if (empreinteEnonce(question) !== enonceVu) return avecNiveau(RECHARGE);
  if (!carteOuverte(idModule, lu, rang)) return avecNiveau(FERMEE);
  // Crossed by the hand, the card is done by its gestures alone (`franchirParLaMain`): his sentence is kept beside them.
  const parLaMain = lireScene(assembler(servie.lecon, CHOIX_NEUTRE)).scene?.parLaMain === true;
  const lignes = parLaMain ? [] : lignesDeFin(userId, idModule, lu, rang, eventKey, occurredAt);
  // His link counts too: the same text with another link, or none, was not this send.
  const renvoi = {
    userId,
    ecrites: [
      { questionKey, moment: 'carte', answerText: reponse },
      { questionKey, moment: MOMENT_LIEN, answerText: lien?.adresse ?? null },
    ],
  };
  const refus = await ranger(renvoi, () =>
    db.$transaction([
      db.formationFreeAnswer.create({
        data: {
          userId,
          questionKey,
          moment: 'carte',
          questionText: question,
          answerText: reponse,
          ...avecAffichage(p.data.affichage, userId, CIBLES.ecrit(questionKey, 'carte')),
        },
      }),
      ...(lien
        ? [
            db.formationFreeAnswer.create({
              data: {
                userId,
                questionKey,
                moment: MOMENT_LIEN,
                questionText: lien.question,
                answerText: lien.adresse,
              },
            }),
          ]
        : []),
      ...(lignes.length > 0
        ? [db.learningEvent.createMany({ data: lignes, skipDuplicates: true })]
        : []),
    ]),
  );
  if (refus) return avecNiveau(refus);
  await suivreDeroules(userId, [
    derouleDe(lireDeroule(DerouleEcritSchema, p.data.deroule), {
      reponse: `${questionKey}|carte`,
      question: questionKey,
    }),
  ]);
  signalerInjection([p.data.reponse, reponse]);
  await rangerSesGains(userId);
  revalider();
  return avecNiveau({ ok: true });
}

const EntreeInput = z.strictObject({ evenement: z.unknown() });

/**
 * « Commencer », on the entry screen of the formation (L1b, L1B-DECISION Q4): the gesture records the
 * entry seen, after the risk statement said once. Written at the gesture, never at render ; the one
 * writer of `unite_deverrouillee` (its key and source are literals of the contract). Until it exists,
 * every step is closed (`etapeFermee`). A second touch writes a second row, read as one (`lireJournal`).
 */
export async function commencerFormationAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  const p = EntreeInput.safeParse(input);
  const e = p.success ? evenement(p.data.evenement, 'unite_deverrouillee') : null;
  if (!e) return INVALIDE;
  const ecrit = await ecrire(() =>
    db.learningEvent.createMany({ data: [ligne(userId, e)], skipDuplicates: true }),
  );
  if (!ecrit) return PANNE;
  revalider();
  return { ok: true };
}

const ExerciceInput = z.strictObject({
  evenement: z.unknown(),
  /** The opaque name of the member whose page sends (`nomDesBrouillons`), with a gesture that may have waited. */
  nom: z.string().max(64).optional(),
});
/** The cap bit: reported by this name alone (`rapporterErreur`), never the member nor his card. */
class PlafondDeGestesError extends Error {
  override name = 'PlafondDeGestesError';
}

/**
 * A gesture of an exercise of a card (nothing a member does is lost): what he set in
 * the simulator, what he predicted before the twenty futures, where he filed his two trades. Until then nothing was
 * kept, or only in the tab. One row of the journal per gesture, kind `exercice_joue`, on the key of the card ; never a
 * state, never a verdict, and no step moves (the readers of the journal count `unite_completee` only).
 *
 * The client names the card and sends his values ; the server keeps them only for what the page of that card shows
 * him: the card is served, every served card before it is done (the page sends him back to the first one that is not,
 * `[module]/[carte]/page.tsx`), and the card as he reads it (`assembler`, neutral choice, as the page) carries this
 * very exercise. Never less than the page: the entry seen (« Commencer », as every act) and his module
 * open. The setting of the simulator is read as the screen reads it, and the words of the four cases are decisions
 * read in the served block (`lireMatrice`), never a text of the client. The row carries the hash of the card served.
 * Not the step `carte` (unlike the page and the guard of `deposerProductionAction`): a gesture made on a page he was
 * shown is his. A moment of a card in scene and a sheet are judged apart (`gesteAGarder`, fiches-serveur.ts).
 *
 * Two doors, one function: the route `formation/geste` calls it for the screen (a request that outlives the page and
 * never waits behind the other sends of the card), and it stays a server action. Nothing shown changes, so nothing is
 * revalidated: a refresh under his hands would take his exercise away.
 */
export async function jouerExerciceAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  const p = ExerciceInput.safeParse(input);
  const e = p.success ? evenement(p.data.evenement, 'exercice_joue') : null;
  // An act of an exam is written by its own action, under the rank the server gives it: never by this door.
  if (e?.payload.exercice === 'epreuve') return INVALIDE;
  if (e?.payload.exercice === 'scene' || e?.payload.exercice === 'fiche') {
    // It may have waited in a shared browser: another member's name is not his answer. Nothing is lost, it waits on.
    if (p.data?.nom !== nomDesBrouillons(userId)) return PANNE;
    const lu = await lireDuMembre(userId, (membre) => gesteAGarder(membre, e));
    if (!lu) return PANNE;
    if ('refus' in lu) return { ok: false, error: lu.refus };
    const { gestes, hash, scene } = lu;
    if (gestes.length > 0) {
      // One send, one row or several (a moment may fill two sheets): the others derive their key from its own.
      const lignes = gestes.map(({ geste }, i) => ({
        ...e,
        payload: geste,
        eventKey: i === 0 ? e.eventKey : cleDerivee(e.eventKey, `geste-${i}`),
      }));
      const garde = await rangerGestes(
        userId,
        lignes,
        hash,
        gestes.some((g) => g.premier),
      );
      if (!garde.ok) return garde;
    }
    return scene?.parLaMain && hash !== null
      ? franchirParLaMain(userId, e, scene, hash)
      : { ok: true };
  }
  const idModule = e ? moduleDe(e.unitKey) : null;
  if (!e || !idModule) return INVALIDE;
  const lu = await lireDuMembre(userId, (membre) => lireCarte(membre, idModule, e.unitKey));
  if (!lu) return PANNE;
  const { carte } = lu;
  const geste = e.payload;
  // The exercise as the screen finds it: `carte-lecon.tsx` draws the id of a schema, of a
  // simulator and of an analogy block (an exercise named by an analogy was not found, and its gestures were lost).
  // The rule is `idDuDessin`'s (schemas/index.ts, the client registry this file cannot import), whole: its fallback
  // for a simulator block without an id is kept for parity only, the grammar refuses such a block at loading today
  // (`lecon/schema.ts`, « simulateur inconnu »).
  const DESSINES: readonly string[] = ['schema', 'simulateur', 'analogie'];
  const blocs = (carte ? assembler(carte.lecon, CHOIX_NEUTRE) : []).flatMap((n) =>
    n.nature === 'bloc' &&
    DESSINES.includes(n.bloc.type) &&
    (n.bloc.attributs['id'] ?? (n.bloc.type === 'simulateur' ? 'simulateur-risque' : '')) ===
      geste.exercice
      ? [n.bloc]
      : [],
  );
  if (!carte || blocs.length === 0) return INCONNU;
  // The setting as the screen reads it (`simulateur-risque.tsx`): « double » when the block says so, else « serie ».
  // A strict equality lost every gesture of a block drawn without its setting.
  const reglageDe = (b: (typeof blocs)[number]) =>
    b.attributs['reglage'] === 'double' ? 'double' : 'serie';
  if (geste.exercice === 'simulateur-risque' && !blocs.some((b) => reglageDe(b) === geste.reglage))
    return INVALIDE;
  const lignesDe = (b: (typeof blocs)[number]) =>
    b.texte
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
  if (geste.exercice === 'quatre-cases') {
    const decisions = blocs.flatMap((b) => lireMatrice(lignesDe(b)).decisions);
    if (![geste.gagnant, geste.perdant].every((d) => d === null || decisions.includes(d)))
      return INVALIDE;
  }
  // A situation of the served block, never one it does not have.
  if (
    geste.exercice === 'dire-non' &&
    !blocs.some((b) => geste.situation <= (lireDireNon(lignesDe(b))?.situations.length ?? 0))
  )
    return INVALIDE;
  if (!lu.ouverte) return FERMEE;
  return rangerGestes(userId, [e], carte.hash);
}

/**
 * A card crossed by the hand, after one of its gestures: done when the base holds an answer for each moment that asks one
 * (`resteDeLaCarte` reads it again), and the card is open to him. The browser decides nothing: whatever it sends, sends twice,
 * or sends from two tabs, the card is done once, under a key that belongs to the card and not to the send. A failure answers
 * `unknown`: the gesture is kept, and the same send, tried again, only finishes what was left.
 */
async function franchirParLaMain(
  userId: string,
  e: De<'exercice_joue'>,
  scene: Scene,
  hash: string,
): Promise<ResultatFormation> {
  const idModule = moduleDe(e.unitKey);
  if (!idModule) return INVALIDE;
  const manque = await lireDuMembre(userId, (membre) =>
    resteDeLaCarte(membre, e.unitKey, scene, hash),
  );
  const lu = await lireServi(userId, idModule);
  if (!manque || !lu) return PANNE;
  if (lu.faits.sousUnites.has(e.unitKey)) return { ok: true, carte: { faite: true, manque: [] } };
  if (manque.length > 0) return { ok: true, carte: { faite: false, manque } };
  const rang = lu.cartes.findIndex((c) => cleCarte(idModule, c.lecon.carte) === e.unitKey);
  if (rang < 0) return INCONNU;
  if (!carteOuverte(idModule, lu, rang)) return FERMEE;
  const lignes = lignesDeFin(userId, idModule, lu, rang, 'par-la-main', e.occurredAt);
  const ecrit = await ecrire(() =>
    db.learningEvent.createMany({ data: lignes, skipDuplicates: true }),
  );
  if (!ecrit) return PANNE;
  await rangerSesGains(userId);
  revalider();
  return { ok: true, carte: { faite: true, manque: [] } };
}

/**
 * The rows of one send of an exercise, already judged, in one write, under the cap of its card and of the day. `premier`: the
 * first answer of a moment of a scene, which the cap never drops (as many as the card has moments, no more).
 */
async function rangerGestes(
  userId: string,
  lignes: readonly De<'exercice_joue'>[],
  hash: string | null,
  premier = false,
): Promise<ResultatFormation> {
  const { unitKey } = lignes[0]!;
  const deja = await lireDuMembre(userId, (membre) =>
    db.learningEvent.count({
      where: {
        userId: membre,
        kind: 'exercice_joue',
        unitKey,
        recordedAt: { gte: depuisUnJour() },
      },
    }),
  );
  if (deja === null) return PANNE;
  // ponytail: one flat cap per card and per day, on the server's clock ; past it the gesture is dropped and the
  // screen is told nothing (it could do nothing), but the cap never bites in silence: it is reported, once per card
  // and per day by this process (a restart reports again). Counted then written without a lock: requests sent
  // together can pass it by a few rows, which loses nothing.
  if (deja >= LIGNES_PAR_JOUR && !premier) {
    signalerPlafondUneFois('formation.gestes', userId, unitKey, new PlafondDeGestesError());
    return { ok: true };
  }
  const ecrit = await ecrire(() =>
    db.learningEvent.createMany({
      data: lignes.map((e) => ligne(userId, e, hash)),
      skipDuplicates: true,
    }),
  );
  return ecrit ? { ok: true } : PANNE;
}

/**
 * The end of a play of the practice on a real market: his choice at each step and its certitude, kept as one row of the
 * journal, kind `exercice_joue`, key `pratique`, the exercise named in the payload. The server reads the exercise
 * again (served, not retired) and judges the choices itself (one per step, each an option of its step) ; it never
 * keeps a verdict, a note or anything the browser judged. The practice must be open (module 5 done), as the page
 * asks. A send replayed carries the same event key and is kept once (`skipDuplicates`) ; the cap of the gestures of a
 * card applies to each exercise, with its report. Nothing shown changes: nothing is revalidated.
 */
export async function jouerPratiqueAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  const p = ExerciceInput.safeParse(input);
  const e = p.success ? evenement(p.data.evenement, 'exercice_joue') : null;
  if (!e || e.unitKey !== CLE_PRATIQUE || e.payload.exercice !== 'pratique') return INVALIDE;
  const geste = e.payload;
  const lu = await lireDuMembre(userId, async () => ({ servi: await lireExercice(geste.id) }));
  if (!lu) return PANNE;
  if (!lu.servi) return INCONNU;
  const { servi } = lu;
  if (!rejuger(servi.exercice, geste.choix)) return INVALIDE;
  const faits = await lireDuMembre(userId, (membre) => faitsDuMembre(membre));
  if (!faits) return PANNE;
  if (!pratiqueOuverte(faits.actes)) return FERMEE;
  const deja = await lireDuMembre(userId, (membre) =>
    db.learningEvent.count({
      where: {
        userId: membre,
        kind: 'exercice_joue',
        unitKey: CLE_PRATIQUE,
        payload: { path: ['id'], equals: geste.id },
        recordedAt: { gte: depuisUnJour() },
      },
    }),
  );
  if (deja === null) return PANNE;
  if (deja >= LIGNES_PAR_JOUR) {
    signalerPlafondUneFois(
      'formation.gestes',
      userId,
      `${CLE_PRATIQUE}.${geste.id}`,
      new PlafondDeGestesError(),
    );
    return { ok: true };
  }
  const ecrit = await ecrire(() =>
    db.learningEvent.createMany({ data: [ligne(userId, e, servi.hash)], skipDuplicates: true }),
  );
  return ecrit ? { ok: true } : PANNE;
}

const PreferenceInput = z.strictObject({
  evenement: z.unknown(),
  premierChoix: z.literal(true).optional(),
});

/**
 * « Tes choix »: one of his two refusals, a closed list, his reviews (`refusAdaptation`: the path becomes
 * neutral, REGLES §6) or the tracking of his reading (`refusSuivi`) ; any other field of the event is refused here. Its
 * forms send it with no script, the event minted by the server at render. The state, its event and, on a refused
 * tracking, the erasure of his traces are ONE transaction (`changerPreference`, which takes the lock of his tracking).
 * Named for its first refusal and kept so for both: the witness of the events is append-only and names the writer of
 * each stored form (`contrat-evenements.json`), so a new name would change a frozen line. `premierChoix` (the screen
 * « Avant de commencer » only): whether he had already chosen the tracking is judged by `changerPreference` under its
 * lock and returned as `dejaChoisi` ; a refusal always passes there, a stale acceptance does not.
 */
export async function refuserAdaptationAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  const p = PreferenceInput.safeParse(input);
  const ev = p.success ? evenement(p.data.evenement, 'preference_modifiee') : null;
  if (!ev) return INVALIDE;
  const premierChoix = p.success && p.data.premierChoix === true;
  const pref = ev.payload;
  if (pref.champ !== 'refusAdaptation' && pref.champ !== 'refusSuivi') return INVALIDE;
  const champ = pref.champ === 'refusSuivi' ? 'suivi' : 'revisions';
  // His choice of the tracking keeps the version of the words of the screen he chose on, set here (`premierChoix`:
  // « Avant de commencer », else « Tes choix »), never received: a `mots` sent by a page is refused (strict payload).
  const ecrite =
    pref.champ === 'refusSuivi'
      ? { ...ligne(userId, ev), payload: { ...pref, mots: versionDesMots(premierChoix) } }
      : ligne(userId, ev);
  let dejaChoisi = false;
  const ecrit = await ecrire(async () => {
    dejaChoisi = await changerPreference(userId, champ, pref.valeur, ecrite, premierChoix);
  });
  if (!ecrit) return PANNE;
  revalider();
  return premierChoix ? { ok: true, dejaChoisi } : { ok: true };
}

const ExplicationInput = z.strictObject({ evenement: z.unknown() });

/**
 * The reason he gives to one wrong answer, after its correction, one of
 * `RAISONS_ERREUR`: a fact of his, never a score, read by nothing that computes a state or a review.
 * Kept only on an attempt of his the server judged wrong: the attempt is read under his own key
 * (`userId_attemptKey`), so the key of another member's attempt reads as absent, and a right answer
 * has nothing to explain. One reason per attempt: the row's event key is derived from the attempt
 * key, so a second touch, even on another reason, keeps the first row (`skipDuplicates`, unique per
 * member), as the screen shows it (a choice touched never changes). Nothing a page shows changes, so
 * nothing is revalidated: a refresh would take the correction away from under his eyes.
 */
export async function expliquerErreurAction(input: unknown): Promise<ResultatFormation> {
  const { userId } = await accesFormation();
  const p = ExplicationInput.safeParse(input);
  const e = p.success ? evenement(p.data.evenement, 'erreur_expliquee') : null;
  if (!e) return INVALIDE;
  const lu = await lireDuMembre(userId, async (membre) => ({
    tentative: await tentativeStockee(membre, e.payload.attemptKey),
  }));
  if (!lu) return PANNE;
  if (!lu.tentative) return INCONNU;
  if (lu.tentative.reussie) return INVALIDE;
  const eventKey = cleDerivee(e.payload.attemptKey, e.kind);
  const ecrit = await ecrire(() =>
    db.learningEvent.createMany({
      data: [ligne(userId, { ...e, eventKey })],
      skipDuplicates: true,
    }),
  );
  if (!ecrit) return PANNE;
  await rangerSesGains(userId);
  return { ok: true };
}
