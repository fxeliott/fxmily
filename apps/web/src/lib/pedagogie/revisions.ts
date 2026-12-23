/**
 * The member's own reviews: which questions of his module come back today, chosen by a fixed rule, the same
 * for every member, without any AI. His attempts, the servable items of the two banks, the server clock and his refusal
 * come in as arguments: nothing read from storage, no clock read. Server-only: the adaptive calendar reports its
 * failures to the error service (`calendrier-fsrs.ts`). Spaced by selection, never by sending: the list is a state the
 * formation shows when he comes, never a message, a count or a date to come (REGLES §8 quinquies ③ and §6).
 */
import type { ItemBanque, ItemCas } from './banques';
import { parEchelle, type Calendrier } from './calendrier';
import { parFsrs } from './calendrier-fsrs';
import { choisirCas } from './choix-cas';
import { acquiseLe, etatNotion, rappelDepuis, type Tentative } from './etats';
import { ORDRE } from './parcours';
import {
  CALENDRIER_ADAPTATIF,
  LARGEUR_MIN,
  MS_PAR_JOUR,
  RAPPELS_JOURS,
  RAPPELS_PAR_JOUR_MAX,
  REFROIDISSEMENT_H,
} from './seuils';

/** The series of a review attempt starts with this: set by the server, never received (the column holds 64 characters). */
export const PREFIXE_REVISION = 'revision.';

const MS_PAR_HEURE = 3_600_000;

/** One stored attempt as the reviews read it: the `Tentative` of the states, plus its notion, its series and his choice. */
export type LigneRevision = Tentative & {
  readonly notionId: string;
  readonly seriesId: string;
  /** The text of each option he chose, as the row keeps it ; null on the rows written before the choice was kept. */
  readonly choix: readonly string[] | null;
  /** The code of the trap he chose, kept with a case he missed ; absent or null everywhere else. Never shown. */
  readonly piege?: string | null;
};

/**
 * « faible »: a point he missed, or found right by guessing, and has not answered right everywhere yet ;
 * « verification »: a miss he made while certain, checked once more near the second gap, even answered right since
 * (K2C §3) ; « rappel »: a point he knows, checked again ; « lecture »: a point whose card he crossed and that
 * nothing ever asked him, checked a first time.
 */
export type GenreRevision = 'faible' | 'verification' | 'rappel' | 'lecture';

export type RevisionDue = {
  readonly notionId: string;
  readonly itemId: string;
  readonly genre: GenreRevision;
  /**
   * HIS line the « why now » sentence cites: his last miss on the point, or his last right answer for a recall. Null for
   * a « lecture » only: he never answered on that point.
   */
  readonly motif: LigneRevision | null;
  /** The day he crossed the first card of the point, for a « lecture » ; null for every other kind. */
  readonly lueLe: Date | null;
  /** The point has this one question only and it was asked before: it comes back, and the page says it is the same. */
  readonly memeQuestion: boolean;
  /** This question was asked to him before, whatever its point was then: a case asked again is not a new situation. */
  readonly dejaPosee: boolean;
};

export type EntreesRevisions = {
  readonly lignes: readonly LigneRevision[];
  /** The servable items of the two banks of the module (the items of an archived video are already out). */
  readonly questions: readonly ItemBanque[];
  /** The cases of the reserve, asked by the reviews only. Absent, none. */
  readonly reserve?: readonly ItemCas[];
  /**
   * Whether a question can be asked now (its image is there). Read at the last choice only: what the point is, its
   * questions and its cases, never depends on a missing image. Absent, every question can.
   */
  readonly posable?: (q: ItemBanque) => boolean;
  /** The notions of the served cards he crossed, each with the day he crossed the first one. Absent, none. */
  readonly lues?: ReadonlyMap<string, Date>;
  readonly maintenant: Date;
  /** He refused the reviews (`adaptationRefused`). */
  readonly refus: boolean;
  /**
   * The notions of each objective « acquis » at the end of a module and the date of that
   * test (controle.ts `rappelsDuControle`): they come back as recalls from it, whatever the state of the notion (a
   * notion whose questions all have a minute of the video can never be acquired). Absent, none.
   */
  readonly controles?: readonly { readonly notions: readonly string[]; readonly depuis: Date }[];
  /** Only the points of these notions may be asked: the question of a return, on his last card. Absent, every point. */
  readonly seulement?: ReadonlySet<string>;
};

/** A yes/no item is found by chance one time out of two: it never counts (etats.ts), so it is never served. */
const binaire = (q: ItemBanque) => q.options.length === 2;
const derniere = <T>(t: readonly T[]): T | undefined => t[t.length - 1];
const comparer = (a: readonly number[], b: readonly number[]) =>
  a.reduce((r, x, k) => r || x - (b[k] ?? 0), 0);

/**
 * Right without « Je devine » (K2C §3): for the reviews only, a right answer found by guessing is a point not yet sure.
 * A row written before the certitude has none, so it reads as before.
 */
const estSolide = (l: Tentative | undefined) =>
  l !== undefined && l.reussie && l.certitude !== 'devine';
/**
 * Whose turn comes first among the kinds his last reviews did not ask: the weak points, then the checks of a miss made
 * while certain, then the points he knows or only read.
 */
const RANG_GENRE: Readonly<Record<GenreRevision, number>> = {
  faible: 0,
  verification: 1,
  rappel: 2,
  lecture: 2,
};
/**
 * The points that keep his account alive: his risk, his stop, saying no to a trade, what closes an account. Among the
 * points of one kind they go first, until a review asked them once and again when he misses one ; known, they wait
 * their turn like the others (always first, they took more than half of his reviews). Missed, they never go first twice
 * in a row: a member who often misses them never saw his other misses again (revisions-simulation.test.ts). A name the
 * course no longer uses changes nothing: its point waits like the others.
 */
export const PROTEGE_TON_COMPTE: ReadonlySet<string> = new Set([
  'independance-education.cramer-par-besoin',
  'parametres-tradingview.pips-de-sl',
  'prop-firms.limite-du-jour',
  'prop-firms.base-du-lendemain',
  'prop-firms.plancher-fixe-ou-suiveur',
  'prop-firms.pratiques-et-sanctions',
  'analyse-technique-et-gestion.strategie-suite-de-confirmation',
  'analyse-technique-et-gestion.ton-risque-avant-d-entrer',
  'analyse-technique-et-gestion.placement-du-sl',
  'analyse-technique-et-gestion.sl-selon-heure-entree',
]);
/** The rank of the module of a point in the path. */
const rangModule = (notionId: string) => ORDRE.findIndex((m) => notionId.startsWith(`${m}.`));
/** Four kinds: his last three reviews say which one was asked the longest ago. */
const TOUR = 3;
/** The second gap of the recalls (7 days): when a miss made while certain is checked once more. */
const DELAI_VERIFICATION_MS = RAPPELS_JOURS[1] * MS_PAR_JOUR;
/** The same gap after a card: a point he read and was never asked is checked from that day on. */
const DELAI_LECTURE_MS = RAPPELS_JOURS[1] * MS_PAR_JOUR;

const estRevision = (l: LigneRevision) => l.seriesId.startsWith(PREFIXE_REVISION);

/** The calendar of the reviews: the adaptive one while the switch holds, else the scale. */
export const calendrierDesRevisions = (adaptatif: boolean): Calendrier =>
  adaptatif ? parFsrs : parEchelle;
const CALENDRIER = calendrierDesRevisions(CALENDRIER_ADAPTATIF);

/**
 * The one calendar of a point: it starts the first day he proved it, acquired, « acquis » at the end of a module, or
 * answered right since his last miss ; for a point he read and the course never asked, the day of its card. A point
 * answered right always has one, so it never leaves the reviews for good, whatever its state or its objective.
 */
function rappelDuPoint(
  e: EntreesRevisions,
  notionId: string,
  t: readonly LigneRevision[],
  lue: Date | null,
  maintenant: Date,
): boolean {
  const comptees = t.filter((l) => !l.binaire);
  const rates = comptees.findLastIndex((l) => !estSolide(l));
  const premiere = comptees[0];
  const parLecture = rates < 0 && premiere !== undefined && estRevision(premiere);
  const debuts = [
    acquiseLe(t),
    comptees[rates + 1]?.le,
    parLecture ? lue : null,
    ...(e.controles ?? []).filter((c) => c.notions.includes(notionId)).map((c) => c.depuis),
  ].flatMap((d) => (d ? [d.getTime()] : []));
  // A point he read and never missed keeps the scale from its card: the card is its first step, which the adaptive
  // calendar cannot see (it starts at his first answer: 3 days after it, where the scale says 14 from the card). Those
  // early returns took the places of the points read and never asked (revisions-simulation.test.ts).
  const cal = parLecture ? parEchelle : CALENDRIER;
  return debuts.length > 0 && rappelDepuis(t, new Date(Math.min(...debuts)), maintenant, cal);
}

/** What the rules read of one point at one moment: `lignes` are his lines up to then, oldest first. */
function pointLe(
  e: EntreesRevisions,
  notionId: string,
  lignes: readonly LigneRevision[],
  maintenant: Date,
) {
  const t = lignes.filter((l) => l.notionId === notionId);
  const comptees = t.filter((l) => !l.binaire);
  const carte = e.lues?.get(notionId);
  // A card dated after the server clock is not read yet, like a line.
  const lue = carte && carte.getTime() <= maintenant.getTime() ? carte : null;
  const cours = e.questions.filter((q) => q.notionId === notionId && !binaire(q));
  const cases = (e.reserve ?? []).filter((c) => c.notionId === notionId && !binaire(c));
  // While the reviews alone ever asked a point, or once the course no longer asks a point he read, its cases are its
  // questions. So no question of the test is given away by a review before the course asks the point. A point the reviews
  // alone ever asked was read: it needs no card, which may have another name since, or lost the point.
  const parRevisions = comptees.every(estRevision);
  const parCas = cases.length > 0 && (parRevisions || (lue !== null && !cours.length));
  const qs: readonly ItemBanque[] = parCas ? cases : cours;
  const juste = (q: ItemBanque) => estSolide(derniere(comptees.filter((l) => l.itemId === q.id)));
  // « Exhausted », the bank too small: each question has its last answer right, and so has the point. The loop
  // stops on right answers even where « acquired » cannot be reached ; the state itself does not change.
  const epuisee = qs.length > 0 && qs.every(juste) && estSolide(derniere(comptees));
  const etat = etatNotion(t);
  const dernier = derniere(comptees);
  // His last answer right but guessed: the point comes back as a missed one, whatever its state ; it leaves the
  // queue at his first right answer without « Je devine ».
  const devinee = dernier !== undefined && dernier.reussie && !estSolide(dernier);
  const faible =
    !epuisee &&
    (((etat === 'a-revoir' || etat === 'en-cours') && comptees.some((l) => !l.reussie)) || devinee);
  // His last miss made while certain: once more near 7 days after it, if nothing was asked since that slot.
  const certaine = derniere(comptees.filter((l) => !l.reussie && l.certitude === 'certain'));
  const verification =
    certaine !== undefined &&
    estSolide(dernier) &&
    maintenant.getTime() - certaine.le.getTime() >= DELAI_VERIFICATION_MS &&
    !comptees.some((l) => l.le.getTime() - certaine.le.getTime() >= DELAI_VERIFICATION_MS);
  // Never asked: only a point he read, and only by a case.
  const lecture =
    dernier === undefined &&
    lue !== null &&
    parCas &&
    maintenant.getTime() - lue.getTime() >= DELAI_LECTURE_MS;
  const genre: GenreRevision | null = faible
    ? 'faible'
    : verification
      ? 'verification'
      : lecture
        ? 'lecture'
        : rappelDuPoint(e, notionId, t, lue, maintenant)
          ? 'rappel'
          : null;
  return { t, comptees, lue, qs, cours, juste, certaine, genre };
}

/**
 * The questions due now, at most RAPPELS_PAR_JOUR_MAX, one per point, never twice within 24 hours for the same point. A
 * weak point: to review or in progress, one miss at least on a counted question, not exhausted ; it comes back two days
 * after its last attempt at the earliest. A recall: a point he knows, when its one calendar says so (`rappelDuPoint`). A
 * point he read and was never asked: from the 7th day after its card, by a case. A question is never asked again before
 * REFROIDISSEMENT_H hours. A case of the reserve he never answered is asked first (`choisirCas`), else the
 * question the two banks give. The kinds take turns: the one asked the longest ago first ; inside a kind, what
 * protects his account (PROTEGE_TON_COMPTE), then, for the points nothing asked yet, the modules in turn, the highest
 * first, then the point waiting the longest.
 */
export function revisionsDues(e: EntreesRevisions): readonly RevisionDue[] {
  if (e.refus) return [];
  const maintenant = e.maintenant.getTime();
  const posable = e.posable ?? (() => true);
  // A line dated after the server clock (a clock set back) is never read: no date to come is ever cited.
  const lignes = e.lignes
    .filter((l) => l.le.getTime() <= maintenant)
    .sort((a, b) => a.le.getTime() - b.le.getTime() || a.ordre - b.ordre);
  // The reviews are counted by their series over the last 24 hours, weak points and recalls together.
  const recente = (l: LigneRevision) => maintenant - l.le.getTime() < 24 * MS_PAR_HEURE;
  const faites = new Set(lignes.filter((l) => estRevision(l) && recente(l)).map((l) => l.seriesId))
    .size;
  const reste = RAPPELS_PAR_JOUR_MAX - faites;
  if (reste <= 0) return [];
  const candidates: { readonly due: RevisionDue; readonly depuis: number }[] = [];
  // Read on all his lines: a case answered is never new again, whatever its notion or the clock was then.
  const vus = new Set(e.lignes.map((l) => l.itemId));
  for (const notionId of new Set([...lignes.map((l) => l.notionId), ...(e.lues?.keys() ?? [])])) {
    if (e.seulement && !e.seulement.has(notionId)) continue;
    const p = pointLe(e, notionId, lignes, e.maintenant);
    const { comptees, qs, juste, genre } = p;
    if (!genre) continue;
    const siennes = (q: ItemBanque) => comptees.filter((l) => l.itemId === q.id);
    // A « lecture » may have no line at all: it waits since its card. Neither (an objective « acquis » and a card dated
    // after the server clock): nothing to ask yet.
    const debut = derniere(p.t)?.le ?? p.lue;
    if (!debut) continue;
    const depuis = debut.getTime();
    // The same point never twice within a day, whatever brings it back.
    if (maintenant - depuis < 24 * MS_PAR_HEURE) continue;
    // The first gap of the recalls, reused: a weak point never comes back before two days.
    if (genre === 'faible' && maintenant - depuis < RAPPELS_JOURS[0] * MS_PAR_JOUR) continue;
    // Out of the video first while the point has none right: without it, « acquired » cannot be reached.
    const horsVideoAbord = !qs.some((q) => q.ancre === null && juste(q));
    const cle = (q: ItemBanque, i: number): readonly number[] => {
      const d = derniere(siennes(q));
      // Never asked, then the oldest miss, then the oldest answer ; the bank order breaks a tie.
      return [
        horsVideoAbord && q.ancre !== null ? 1 : 0,
        !d ? 0 : d.reussie ? 2 : 1,
        d?.le.getTime() ?? 0,
        i,
      ];
    };
    // A point whose questions all left the two banks is no longer taught: its reserve is not asked either.
    const choisie =
      (qs.length > 0 ? choisirCas(e.reserve ?? [], notionId, comptees, vus, posable) : undefined) ??
      qs
        .map((q, i) => ({ q, cle: cle(q, i) }))
        .filter(({ q }) => {
          if (!posable(q)) return false;
          const d = derniere(siennes(q));
          return !d || maintenant - d.le.getTime() >= REFROIDISSEMENT_H * MS_PAR_HEURE;
        })
        .sort((a, b) => comparer(a.cle, b.cle))[0]?.q;
    if (!choisie) continue;
    // HIS line the sentence cites: the miss made while certain for a check, else his last unsure or last sure line.
    const motif =
      genre === 'lecture'
        ? null
        : genre === 'verification'
          ? p.certaine
          : derniere(comptees.filter((l) => estSolide(l) === (genre === 'rappel')));
    // A recall of the check on a point without one sure line of his: nothing to cite, never asked.
    if (motif === undefined) continue;
    candidates.push({
      depuis,
      due: {
        notionId,
        itemId: choisie.id,
        genre,
        motif,
        lueLe: genre === 'lecture' ? p.lue : null,
        // The questions of the course count too: one kept for the test is another one.
        memeQuestion:
          new Set([...qs, ...p.cours].map((q) => q.id)).size === 1 &&
          siennes(choisie).length > 0 &&
          // Said of the question the sentence cites, never of another one of the point (a case of the reserve).
          motif?.itemId === choisie.id,
        dejaPosee: vus.has(choisie.id),
      },
    });
  }
  // The kinds take turns, from one review to the next: the one asked the longest ago goes first, so none ever waits
  // behind another for good, however many points of it wait and however many he answers a day.
  const tour = lignes
    .flatMap((l, i) => (estRevision(l) ? [i] : []))
    .slice(-TOUR)
    .map((i) => pointLe(e, lignes[i]!.notionId, lignes.slice(0, i), lignes[i]!.le).genre);
  // For the points nothing asked yet, the modules take turns too, from one first question to the next: the highest first
  // alone would leave the first ones behind for good, the longest wait first alone kept the last ones for months later
  // (revisions-simulation.test.ts).
  const revus = new Set<string>();
  const demandes = new Set<string>();
  const tourModules = new Map<number, number>();
  lignes.forEach((l, i) => {
    if (estRevision(l)) {
      revus.add(l.notionId);
      if (!demandes.has(l.notionId)) tourModules.set(rangModule(l.notionId), i);
    }
    demandes.add(l.notionId);
  });
  // Whether the last weak point a review asked was one of the list: then the longest wait decides among the weak ones.
  let listeAvant = PROTEGE_TON_COMPTE.has(
    lignes.findLast(
      (l, i) =>
        estRevision(l) && pointLe(e, l.notionId, lignes.slice(0, i), l.le).genre === 'faible',
    )?.notionId ?? '',
  );
  const protege = (d: RevisionDue) =>
    PROTEGE_TON_COMPTE.has(d.notionId) &&
    (d.genre === 'faible' ? !listeAvant : d.genre !== 'rappel' || !revus.has(d.notionId));
  const choisies: RevisionDue[] = [];
  while (choisies.length < reste && candidates.length > 0) {
    const rang = ({ due, depuis }: (typeof candidates)[number]): readonly number[] => [
      tour.lastIndexOf(due.genre),
      RANG_GENRE[due.genre],
      protege(due) ? 0 : 1,
      // Never for a point he answered: the few points of a small module came back at each of its turns, up to thirty-three
      // times a year for one of them. There the longest wait decides alone.
      ...(due.genre === 'lecture'
        ? [tourModules.get(rangModule(due.notionId)) ?? -1, -rangModule(due.notionId)]
        : [-1, 0]),
      depuis,
    ];
    candidates.sort((a, b) => comparer(rang(a), rang(b)));
    const { due } = candidates.shift()!;
    choisies.push(due);
    tour.push(due.genre);
    if (due.genre === 'faible') listeAvant = PROTEGE_TON_COMPTE.has(due.notionId);
    if (due.genre === 'lecture')
      tourModules.set(rangModule(due.notionId), lignes.length + choisies.length);
  }
  return choisies;
}

/**
 * The points of a bank where « acquired » can never be reached: fewer than LARGEUR_MIN counted questions (yes/no ones
 * never count), or none out of the video. Their reviews end at « exhausted ». Writing questions is course work, apart.
 */
export function notionsSansAcquisition(questions: readonly ItemBanque[]): readonly string[] {
  const notions = [...new Set(questions.map((q) => q.notionId))].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  return notions.filter((n) => {
    const qs = questions.filter((q) => q.notionId === n && !binaire(q));
    return qs.length < LARGEUR_MIN || !qs.some((q) => q.ancre === null);
  });
}
