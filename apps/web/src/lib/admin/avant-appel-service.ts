import 'server-only';

import { z } from 'zod';

import { db } from '@/lib/db';
import {
  pointsAReprendre,
  type FaitDeLecture,
  type Genre,
  type Lecture,
  type Reponse,
  type TraceDeCarte,
} from '@/lib/pedagogie/avant-appel';
import { carteDeLaNotion, type LienCarte } from '@/lib/pedagogie/carte-de-la-notion';
import { lireChoix } from '@/lib/pedagogie/changer-preference';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { empreinteItem } from '@/lib/pedagogie/empreinte';
import type { Certitude } from '@/lib/pedagogie/etats';
import {
  CLE_ENTREE,
  cleCarte,
  RAISONS_ERREUR,
  tentativeDepuisLigne,
  type RaisonErreur,
} from '@/lib/pedagogie/evenements';
import { derniereActivite, faitsDepuisJournal, lireOuEnEst, ouEnEst } from '@/lib/pedagogie/faits';
import type { TraceVideoLue } from '@/lib/pedagogie/lecture-traces';
import { cartesServies, type CarteServie } from '@/lib/pedagogie/lecons';
import {
  chainePubliee,
  numeroAffiche,
  type ModuleId,
  type TypeEtape,
} from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { questionsDesRevisions, type QuestionLue } from '@/lib/pedagogie/revisions-lecture';
import { MesureCarteSchema, MesureVideoSchema } from '@/lib/pedagogie/traces';
import { adresseCarte, lienVideo } from '@/lib/pedagogie/vue-parcours';

import { displayNameOf } from './reflections-service';

/**
 * One member before a call, for the owner: where he is, and the points of the course to take up with him
 * (`avant-appel.ts`, which holds every rule). The privacy policy says it (section 9): the owner may read what a member
 * does in the formation to support him, and how he reads and watches only under his consent.
 *
 * Same trust boundary as `formation-answers-service.ts`: the caller is an authenticated admin, checked by the route.
 * READ-ONLY, nothing is collected or stored. No text he wrote is read (the date of the last one only), so a text of
 * distress never enters here. Without his consent his traces are not even asked to the base.
 */
export type PreuveVue = {
  /** The key of the answer. */
  readonly id: string;
  /** Null: the question is no longer in the course, or it was rewritten since his answer. */
  readonly enonce: string | null;
  /** The question was rewritten since his answer: today's words and minute are not the ones he had. */
  readonly changee: boolean;
  /** The options he chose, as the row keeps them ; null on a row written before the choice was kept. */
  readonly choix: string | null;
  readonly reussie: boolean;
  readonly certitude: Certitude | null;
  readonly raison: RaisonErreur | null;
  readonly le: string; // ISO
  /** The minute of the video the question is anchored in, and its address when the course plays that video. */
  readonly video: { readonly debutMs: number; readonly href: string | null } | null;
};

/** A fact of his reading, the card by its title and address, the passage with the address of its first second. */
export type LectureVue = FaitDeLecture & {
  readonly titre: string | null;
  readonly href: string | null;
};
export type SignalVu = {
  readonly genre: Genre;
  /** The dates of the answers that prove it, the last first. ISO. */
  readonly le: readonly string[];
  readonly lectures: readonly LectureVue[];
};
export type PointVu = {
  readonly notionId: string;
  /** The card that teaches the point, crossed by him or not: the owner opens them all. */
  readonly carte: LienCarte | null;
  readonly signaux: readonly SignalVu[];
  /** The answers that prove its signs, each one once, the last first. */
  readonly preuves: readonly PreuveVue[];
};
export type ModuleVu = {
  readonly id: ModuleId;
  readonly numero: number;
  readonly nom: string;
  readonly etapes: readonly { readonly type: TypeEtape; readonly faite: boolean }[];
  readonly cartes: { readonly lues: number; readonly total: number };
  readonly points: readonly PointVu[];
};
export type AvantAppel = {
  readonly membre: { readonly id: string; readonly nom: string };
  readonly commence: boolean;
  readonly derniereActivite: string | null; // ISO
  /** He accepted the tracking. */
  readonly suivi: boolean;
  /** Where he stopped, when nothing came from him since JOURS_ABSENCE_RETOUR days and a step waits for him. */
  readonly arret: {
    readonly numero: number;
    readonly etape: TypeEtape | null;
    readonly carte: string | null;
  } | null;
  readonly modules: readonly ModuleVu[];
};

const Explication = z.object({ attemptKey: z.string(), raison: z.enum(RAISONS_ERREUR) });
/** One choice of the tracking, as its event keeps it. */
const ChoixDuSuivi = z.object({ valeur: z.boolean() });
const Textes = z.array(z.string());
const textes = (brut: unknown): readonly string[] => {
  const lu = Textes.safeParse(brut);
  return lu.success ? lu.data : [];
};

/** The title of a card as the course writes it ; null for a card without one, never a raw key on screen. */
function titreCarte(carte: string): string | null {
  const cle = `carte.titre.${carte}`;
  return cle in COPY ? COPY[cle as CleCopy] : null;
}

function ajouter<T>(m: Map<string, T[]>, cle: string, x: T): void {
  const liste = m.get(cle);
  if (liste) liste.push(x);
  else m.set(cle, [x]);
}

/** His traces of cards and videos, under his consent ; a row that no longer passes its schema is skipped. */
async function lireLecture(
  userId: string,
  journal: Pick<Lecture, 'declarees' | 'franchies' | 'entree'>,
): Promise<Lecture> {
  const [lignes, choixDuSuivi] = await Promise.all([
    db.learningTrace.findMany({
      where: { userId, kind: { in: ['carte', 'video'] } },
      select: {
        kind: true,
        unitKey: true,
        visite: true,
        payload: true,
        notions: true,
        recordedAt: true,
      },
    }),
    db.learningEvent.findMany({
      where: {
        userId,
        kind: 'preference_modifiee',
        payload: { path: ['champ'], equals: 'refusSuivi' },
      },
      orderBy: { recordedAt: 'asc' },
      select: { payload: true, recordedAt: true },
    }),
  ]);
  // The first acceptance since his last refusal, which erased what was noted before. Compared with dates of the course,
  // never shown ; unknown, no speed is said of him.
  let accord: Date | null = null;
  for (const { payload, recordedAt } of choixDuSuivi) {
    const refuse = ChoixDuSuivi.safeParse(payload).data?.valeur;
    if (refuse === true) accord = null;
    else if (refuse === false) accord ??= recordedAt;
  }
  const cartes = new Map<string, TraceDeCarte[]>();
  const videos = new Map<string, TraceVideoLue[]>();
  for (const { kind, unitKey, visite, payload, notions, recordedAt } of lignes) {
    if (kind === 'carte') {
      const lue = MesureCarteSchema.safeParse(payload);
      if (lue.success)
        ajouter(cartes, unitKey, {
          visite,
          recordedAt,
          mesure: lue.data,
          notions: textes(notions),
        });
    } else {
      const lue = MesureVideoSchema.safeParse(payload);
      if (lue.success) ajouter(videos, unitKey, { visite, recordedAt, mesure: lue.data });
    }
  }
  return { cartes, videos, ...journal, accord };
}

/** The served cards of a module ; a refused card is reported and the view goes on without the cards of the module. */
async function cartesDe(module: ModuleId): Promise<readonly CarteServie[]> {
  try {
    return await cartesServies(module);
  } catch (err) {
    rapporterErreur('formation.avant-appel.cartes', err);
    return [];
  }
}

/** Null: no such account, or a deleted one (its rows wait for the purge, it has left). */
export async function lireAvantAppel(
  memberId: string,
  maintenant: Date = new Date(),
): Promise<AvantAppel | null> {
  const user = await db.user.findFirst({
    where: { id: memberId, status: { not: 'deleted' } },
    select: { firstName: true, lastName: true, email: true },
  });
  if (!user) return null;

  const modules = chainePubliee();
  const [choix, toutLu, questions, lignes, explications, servies] = await Promise.all([
    lireChoix(memberId),
    lireOuEnEst(memberId),
    questionsDesRevisions(),
    db.learningQuizAttempt.findMany({
      where: {
        userId: memberId,
        OR: modules.map((m) => ({ notionId: { startsWith: `${m.id}.` } })),
      },
      select: {
        attemptKey: true,
        itemId: true,
        notionId: true,
        seriesId: true,
        reussie: true,
        binaire: true,
        contexteNeuf: true,
        ordre: true,
        answeredAt: true,
        choix: true,
        certitude: true,
        piege: true,
        contentHash: true,
      },
    }),
    db.learningEvent.findMany({
      where: { userId: memberId, kind: 'erreur_expliquee' },
      select: { payload: true },
    }),
    Promise.all(modules.map(async (m) => [m.id, await cartesDe(m.id)] as const)),
  ]);
  // A choice of « Tes choix » is no act of the course: its hour stays out of the view, the hour of a refusal first of all.
  const lu = {
    ...toutLu,
    journal: toutLu.journal.filter((l) => l.kind !== 'preference_modifiee'),
  };
  const suivi = !choix.suiviRefuse;
  const dates = (kind: string) =>
    new Map(
      lu.journal.flatMap((l) =>
        l.kind === kind && l.unitKey ? [[l.unitKey, l.premier] as const] : [],
      ),
    );
  const lecture = suivi
    ? await lireLecture(memberId, {
        declarees: dates('video_declaree_vue'),
        franchies: dates('unite_completee'),
        entree: dates('unite_deverrouillee').get(CLE_ENTREE) ?? null,
      })
    : null;

  const parId = new Map(questions.map((q) => [q.item.id, q] as const));
  const raisons = explications.flatMap((e) => {
    const p = Explication.safeParse(e.payload);
    return p.success ? [p.data] : [];
  });
  const reponses = lignes.map(
    (l): Reponse => ({
      ...tentativeDepuisLigne(l),
      attemptKey: l.attemptKey,
      notionId: l.notionId,
      seriesId: l.seriesId,
      choix: textes(l.choix),
      piege: l.piege,
      contentHash: l.contentHash,
    }),
  );
  const faits = faitsDepuisJournal(lu.journal);
  const cartesPar = new Map(servies);
  const ici = ouEnEst(lu, maintenant).module;
  const noms = ici ? (cartesPar.get(ici) ?? []).map((c) => c.lecon.carte) : [];
  const ou = ouEnEst(lu, maintenant, ici ? { module: ici, noms } : undefined);

  return {
    membre: { id: memberId, nom: displayNameOf(user) },
    commence: ou.entreeVue,
    derniereActivite: derniereActivite(lu)?.toISOString() ?? null,
    suivi,
    arret:
      ou.entreeVue && ou.retour && ou.module
        ? {
            numero: numeroAffiche(ou.module),
            etape: ou.etape,
            carte: ou.carte ? titreCarte(ou.carte) : null,
          }
        : null,
    modules: modules.map(({ id, etapes }): ModuleVu => {
      const cartes = cartesPar.get(id) ?? [];
      const ouvertes = new Set(cartes.map((c) => cleCarte(id, c.lecon.carte)));
      // A notion that no card teaches and no question asks any more has left the course, and its point with it ; a module
      // whose cards could not be read says nothing of that.
      const duCours = new Set([
        ...cartes.flatMap((c) => c.lecon.notions),
        ...questions.map((q) => q.item.notionId),
      ]);
      return {
        id,
        numero: numeroAffiche(id),
        nom: COPY[`module.${id}.nom` as CleCopy],
        etapes: etapes.map((e) => ({
          type: e.type,
          faite: faits.actes[id]?.soumis.has(e.type) ?? false,
        })),
        cartes: {
          lues: cartes.filter((c) => faits.sousUnites.has(cleCarte(id, c.lecon.carte))).length,
          total: cartes.length,
        },
        points: pointsAReprendre({
          module: id,
          reponses: reponses.filter(
            (r) =>
              r.notionId.startsWith(`${id}.`) && (cartes.length === 0 || duCours.has(r.notionId)),
          ),
          raisons,
          cartes: cartes.map((c) => c.lecon),
          ancres: new Map(
            questions.flatMap((q) => (q.item.ancre ? [[q.item.id, q.item.ancre] as const] : [])),
          ),
          lecture,
        }).map((p): PointVu => {
          const derniere = parId.get(p.signaux[0]?.reponses[0]?.itemId ?? '');
          // One answer proves several signs: once each.
          const siennes = new Map(
            p.signaux.flatMap((s) => s.reponses.map((r) => [r.attemptKey, r] as const)),
          );
          return {
            notionId: p.notionId,
            carte: carteDeLaNotion(id, cartes, p.notionId, derniere?.item.ancre ?? null, ouvertes),
            signaux: p.signaux.map((s) => ({
              genre: s.genre,
              le: s.reponses.map((r) => r.le.toISOString()),
              lectures: s.lectures.map((f) => lectureVue(id, f)),
            })),
            preuves: [...siennes.values()]
              .sort((a, b) => b.le.getTime() - a.le.getTime() || b.ordre - a.ordre)
              .map((r) => preuveVue(id, r, parId.get(r.itemId), raisons)),
          };
        }),
      };
    }),
  };
}

function preuveVue(
  module: ModuleId,
  r: Reponse,
  question: QuestionLue | undefined,
  raisons: readonly z.infer<typeof Explication>[],
): PreuveVue {
  // Told by the fingerprint the row kept ; a row written before it is read under today's question.
  const changee =
    question !== undefined && !!r.contentHash && r.contentHash !== empreinteItem(question.item);
  const item = changee ? undefined : question?.item;
  const ancre = item?.ancre ?? null;
  return {
    id: r.attemptKey,
    enonce: item?.enonce ?? null,
    changee,
    choix: r.choix && r.choix.length > 0 ? r.choix.join(' ; ') : null,
    reussie: r.reussie,
    certitude: r.certitude ?? null,
    raison: raisons.find((x) => x.attemptKey === r.attemptKey)?.raison ?? null,
    le: r.le.toISOString(),
    video: ancre ? { debutMs: ancre.debutMs, href: lienVideo(module, ancre) } : null,
  };
}

function lectureVue(module: ModuleId, f: FaitDeLecture): LectureVue {
  if (f.type === 'carte-survolee' || f.type === 'carte-vite' || f.type === 'remontees')
    return { ...f, titre: titreCarte(f.carte), href: adresseCarte(module, f.carte) };
  if (f.type === 'passage')
    return {
      ...f,
      titre: null,
      href: lienVideo(module, { videoId: f.videoId, debutMs: f.debutSec * 1000 }),
    };
  return { ...f, titre: null, href: null };
}
