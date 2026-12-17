/**
 * The points of the course to take up with one member before a call, read from what he did: the admin's view
 * `/admin/formation/membres/[id]`. A point is a notion at a moment, never a person: no score, no rank between members,
 * nothing stored, and a point goes as soon as his answers change. It holds his answers as facts (the rows), and the
 * screen adds a question to ask him, never a verdict.
 *
 * Thirteen signs. Nine need only his answers ; four read how he read and watched, so they exist only when he accepted the
 * tracking (`lecture` null: he did not, and none of them can come out). No text he wrote comes in here: only options,
 * reasons of a closed list, and measures. Every error in progress has a sign: nothing to take up means none is left.
 *
 * Pure: no base, no session, no clock. Every number is named in `seuils.ts`.
 */
import { etatNotion, signalerAEliott, vueEntiere } from './etats';
import { cleCarte, cleEtape, cleVideo, type RaisonErreur } from './evenements';
import {
  passagesRevus,
  passeeVite,
  secondesVues,
  tempsALEcran,
  type TraceCarteLue,
  type TraceVideoLue,
} from './lecture-traces';
import { moduleParcours, type ModuleId, type VideoParcours } from './parcours';
import type { LigneRevision } from './revisions';
import {
  DEVINEES_MIN,
  DOUBLON_MS,
  ECHECS_A_REVOIR,
  FENETRE_TENTATIVES,
  MEME_IDEE_MIN,
  MS_PAR_BLOC_LU,
  OUBLIS_MIN,
  PAUSE_DANS_UNE_TRANCHE_MS,
  PART_CARTE_SURVOLEE,
  PART_VIDEO_SURVOLEE,
  PASSAGE_APRES_ANCRE_SEC,
  PASSAGE_MIN_SEC,
  PASSAGE_REVU_MIN,
  REMONTEES_MIN,
  SAUTS_AVANT_MIN,
  SUR_ET_FAUX_MIN,
  TROP_VITE_MIN,
  VISITES_REMONTEES_MIN,
} from './seuils';

/** The signs, the most useful for a call first: the order of the points, never a score. */
export const GENRES = [
  'sur-et-faux',
  'meme-idee',
  'pas-compris',
  'pas-d-accord',
  'juste-en-devinant',
  'retombe',
  'trop-vite',
  'pas-encore',
  'vu-pas-compris',
  'passe-sans-lire',
  'revient',
  'remonte',
  'une-fois',
] as const;
export type Genre = (typeof GENRES)[number];

/**
 * One stored answer, as the reviews read it, with the key its reason names and the fingerprint of the question as it was
 * served (null on the rows written before it).
 */
export type Reponse = LigneRevision & {
  readonly attemptKey: string;
  readonly contentHash?: string | null;
};

/** The reason he gave to one wrong answer of his. */
export type RaisonDite = { readonly attemptKey: string; readonly raison: RaisonErreur };

/** A served card: its name, its video, what it teaches. */
export type CarteDuCours = {
  readonly carte: string;
  readonly videoId: string | null;
  readonly notions: readonly string[];
};

/** A card trace with the notions the server read in the card he had on screen (null on an old row: none). */
export type TraceDeCarte = TraceCarteLue & { readonly notions: readonly string[] };

/** How he read and watched one module, under his consent only: the traces by card key and by video key. */
export type Lecture = {
  readonly cartes: ReadonlyMap<string, readonly TraceDeCarte[]>;
  readonly videos: ReadonlyMap<string, readonly TraceVideoLue[]>;
  /**
   * The videos he declared seen, each with the server time of the first time. The gate of the video writes it with every
   * answer, so only its date says something: declared before the first slice, he saw it elsewhere.
   */
  readonly declarees: ReadonlyMap<string, Date>;
  /** The cards, the videos and the steps he completed, each with the server time of the first time. */
  readonly franchies: ReadonlyMap<string, Date>;
  /** When he entered the course, which opens the first video. */
  readonly entree: Date | null;
  /** When he accepted the tracking that runs today: before it nothing was noted, or what was is erased. */
  readonly accord: Date | null;
};

/** One fact of his reading, as measured. */
export type FaitDeLecture =
  | { readonly type: 'tout-vu'; readonly video: boolean }
  | {
      readonly type: 'carte-survolee';
      readonly carte: string;
      readonly atteints: number;
      readonly total: number;
    }
  | {
      readonly type: 'carte-vite';
      readonly carte: string;
      readonly atteints: number;
      readonly total: number;
      readonly visibleMs: number;
    }
  | { readonly type: 'video-survolee'; readonly part: number; readonly sautsAvant: number }
  | {
      readonly type: 'passage';
      readonly videoId: string;
      readonly debutSec: number;
      readonly finSec: number;
      readonly fois: number;
    }
  | {
      readonly type: 'remontees';
      readonly carte: string;
      readonly remontees: number;
      readonly visites: number;
    };

/** One sign with its proof: the answers (the last first) and, under his consent, the facts of his reading. */
export type Signal = {
  readonly genre: Genre;
  readonly reponses: readonly Reponse[];
  readonly lectures: readonly FaitDeLecture[];
};
export type Point = {
  readonly notionId: string;
  /** He misses it every time: these points come first, whatever their signs. */
  readonly toutRate: boolean;
  readonly signaux: readonly Signal[];
};

export type Entrees = {
  readonly module: ModuleId;
  /** His answers on this module, in any order. */
  readonly reponses: readonly Reponse[];
  readonly raisons: readonly RaisonDite[];
  readonly cartes: readonly CarteDuCours[];
  /** The minute of the video each question is anchored in, by its id. */
  readonly ancres: ReadonlyMap<string, { readonly videoId: string; readonly debutMs: number }>;
  /** Null: he did not accept the tracking. */
  readonly lecture: Lecture | null;
};

/** What the rules read of one notion. */
type Notion = {
  /** His answers by date, the same answer sent by two tabs counted once. */
  readonly t: readonly Reponse[];
  /** The ones that count: an answer to a question of two options never does. */
  readonly comptees: readonly Reponse[];
  /** The last one that counts, when it is not solid: he does not hold the point today. */
  readonly aReprendre: Reponse | undefined;
  /** The wrong answers he gave this reason to. */
  readonly dites: (raison: RaisonErreur) => readonly Reponse[];
};
type Notions = ReadonlyMap<string, Notion>;
type Passages = ReadonlyMap<string, ReturnType<typeof passagesRevus>>;

const parDate = (t: readonly Reponse[]) =>
  [...t].sort((a, b) => a.le.getTime() - b.le.getTime() || a.ordre - b.ordre);

/** Right, and not by guessing. */
const solide = (r: Reponse) => r.reussie && r.certitude !== 'devine';

/**
 * The same answer (the question, the choice, right or wrong) sent again within DOUBLON_MS is one answer, sent by two
 * tabs: the first one stays. Another choice, or a right answer after a wrong one, is another answer.
 */
function sansDoublons(t: readonly Reponse[]): readonly Reponse[] {
  const vue = new Map<string, number>();
  return t.filter((r) => {
    const cle = JSON.stringify([r.itemId, r.choix, r.reussie]);
    const avant = vue.get(cle);
    if (avant !== undefined && r.le.getTime() - avant <= DOUBLON_MS) return false;
    vue.set(cle, r.le.getTime());
    return true;
  });
}

/** Nothing solid since on its notion. A yes/no answer clears only a yes/no answer: one time out of two is chance. */
const tient = (r: Reponse, notion: readonly Reponse[]) =>
  !notion.some((x) => x.le.getTime() > r.le.getTime() && solide(x) && (!x.binaire || r.binaire));

function lireNotion(siennes: readonly Reponse[], raisons: readonly RaisonDite[]): Notion {
  const t = sansDoublons(siennes);
  const comptees = t.filter((r) => !r.binaire);
  const derniere = comptees.at(-1);
  return {
    t,
    comptees,
    aReprendre: derniere && !solide(derniere) ? derniere : undefined,
    dites: (raison) =>
      sansDoublons(
        siennes.filter(
          (r) =>
            !r.reussie && raisons.some((x) => x.attemptKey === r.attemptKey && x.raison === raison),
        ),
      ),
  };
}

/** His last FENETRE_TENTATIVES answers that count, or all of them when he has fewer, are wrong. */
function toutRate({ comptees }: Notion): boolean {
  const dernieres = comptees.slice(-FENETRE_TENTATIVES);
  return dernieres.length >= ECHECS_A_REVOIR && dernieres.every((r) => !r.reussie);
}

/**
 * The wrong idea behind a wrong answer: the trap of a case, whatever the case, or the same wrong option of the same
 * question as it was served (a rewritten question is another one) ; null when the row kept neither. `servie`: the
 * fingerprint the question was last served under, which stands for a row written before the fingerprint was kept.
 */
function ideeDe(r: Reponse, servie: string | undefined): string | null {
  if (r.reussie || r.binaire) return null;
  if (r.piege) return `piege:${r.piege}`;
  return r.choix && r.choix.length > 0
    ? `${r.itemId}:${r.contentHash ?? servie ?? ''}:${JSON.stringify(r.choix)}`
    : null;
}

/** The answers that fell MEME_IDEE_MIN times at least in one wrong idea, under the notion of the last of them. */
function memesIdees(notions: Notions): ReadonlyMap<string, readonly Reponse[]> {
  const parIdee = new Map<string, Reponse[]>();
  const toutes = parDate([...notions.values()].flatMap((n) => n.t));
  const servies = new Map(
    toutes.flatMap((r) => (r.contentHash ? [[r.itemId, r.contentHash] as const] : [])),
  );
  for (const r of toutes) {
    const idee = ideeDe(r, servies.get(r.itemId));
    if (idee) parIdee.set(idee, [...(parIdee.get(idee) ?? []), r]);
  }
  const trouvees = new Map<string, readonly Reponse[]>();
  for (const t of parIdee.values()) {
    const derniere = t.at(-1)!;
    const notion = derniere.notionId;
    if (t.length < MEME_IDEE_MIN || !tient(derniere, notions.get(notion)?.t ?? [])) continue;
    trouvees.set(notion, [...(trouvees.get(notion) ?? []), ...t]);
  }
  return trouvees;
}

/** The signs of one notion that need his answers only. */
function signesDesReponses({ t, comptees, aReprendre, dites }: Notion): readonly Signal[] {
  const signaux: Signal[] = [];
  const poser = (genre: Genre, reponses: readonly Reponse[]) =>
    signaux.push({ genre, reponses, lectures: [] });

  const surs = comptees
    .slice(-FENETRE_TENTATIVES)
    .filter((r) => !r.reussie && r.certitude === 'certain');
  if (aReprendre && surs.length >= SUR_ET_FAUX_MIN) poser('sur-et-faux', surs);

  for (const raison of ['pas-compris', 'pas-d-accord'] as const) {
    const siennes = dites(raison).filter((r) => tient(r, t));
    if (siennes.length > 0) poser(raison, siennes);
  }

  // The last answer to each question, and nothing solid on the point since: a point he knows now is no longer guessed.
  const devinees = [...new Map(comptees.map((r) => [r.itemId, r] as const)).values()].filter(
    (r) => r.reussie && r.certitude === 'devine' && tient(r, t),
  );
  if (devinees.length >= DEVINEES_MIN) poser('juste-en-devinant', devinees);

  const oublis = dites('oublie');
  if (oublis.length >= OUBLIS_MIN && tient(oublis.at(-1)!, t)) poser('retombe', oublis);
  // A point he holds again leaves the view, even when the signal of the states stays true.
  else if (aReprendre && signalerAEliott(t))
    poser('retombe', comptees.filter((r) => !r.reussie).slice(-FENETRE_TENTATIVES));

  const vites = dites('trop-vite');
  if (vites.length >= TROP_VITE_MIN && tient(vites.at(-1)!, t)) poser('trop-vite', vites);
  return signaux;
}

/**
 * No sign of its own, and still missed: the one who fails the most must never be the one nothing is said of. Missed once
 * since he last held it, a yes or no question included: said apart, after everything else.
 */
function signeDeSecours({ t, aReprendre }: Notion): readonly Signal[] {
  const enCours = t.filter((r) => !r.reussie && tient(r, t));
  if ((aReprendre && etatNotion(t) === 'a-revoir') || enCours.length >= ECHECS_A_REVOIR) {
    const reponses = t.filter((r) => !r.reussie).slice(-FENETRE_TENTATIVES);
    return [{ genre: 'pas-encore', reponses, lectures: [] }];
  }
  return enCours.length > 0 ? [{ genre: 'une-fois', reponses: enCours, lectures: [] }] : [];
}

/** The notion of a card he missed last and does not hold: a fact of the whole card is said there, once. */
function notionDuFait(c: CarteDuCours, notions: Notions): string | undefined {
  const ratees = c.notions.flatMap((id) => notions.get(id)?.aReprendre ?? []);
  return parDate(ratees).at(-1)?.notionId;
}

/** The signs of one notion that read how he read and watched, under his consent. */
function signesDeLaLecture(
  e: Entrees,
  lecture: Lecture,
  notionId: string,
  notions: Notions,
  passages: Passages,
): readonly Signal[] {
  const signaux: Signal[] = [];
  const { t, comptees, aReprendre, dites } = notions.get(notionId)!;
  const derniereRatee = aReprendre && !aReprendre.reussie ? aReprendre : undefined;
  const cartes = e.cartes.filter((c) => c.notions.includes(notionId));
  const tracesDe = (c: CarteDuCours) =>
    (lecture.cartes.get(cleCarte(e.module, c.carte)) ?? []).filter((x) =>
      x.notions.includes(notionId),
    );
  const videoDe = (id: string | null): VideoParcours | undefined =>
    moduleParcours(e.module).videos.find((v) => v.vimeoId === id && v.role !== 'archivee');
  const vuesDe = (v: VideoParcours) => lecture.videos.get(cleVideo(e.module, v)) ?? [];
  const avant = (le: Date) => (x: { readonly recordedAt: Date }) =>
    x.recordedAt.getTime() <= le.getTime();
  const auBout = ({ mesure: m }: TraceDeCarte) =>
    m.blocsTotal > 0 && m.blocsAtteints === m.blocsTotal;

  // Seen, then missed: every card of the point read down to its last block, in the time its blocks take, its video seen
  // in full with the page shown.
  const ratee =
    dites('pas-compris')
      .filter((r) => tient(r, t))
      .at(-1) ?? (etatNotion(t) === 'a-revoir' ? derniereRatee : undefined);
  if (ratee && cartes.length > 0) {
    const vueAvant = avant(ratee.le);
    const lue = (c: CarteDuCours) => {
      const traces = tracesDe(c).filter(vueAvant);
      const finie = traces.find(auBout);
      return (
        finie !== undefined &&
        tempsALEcran(traces).visibleMs >= MS_PAR_BLOC_LU * finie.mesure.blocsTotal
      );
    };
    const regardee = (id: string | null) => {
      if (id === null) return true;
      const v = videoDe(id);
      if (!v) return false;
      const a = vuesDe(v).filter((x) => vueAvant(x) && x.mesure.pageVisible);
      return vueEntiere(secondesVues(a.map((x) => x.mesure)), v.dureeSec);
    };
    if (cartes.every((c) => lue(c) && regardee(c.videoId)))
      signaux.push({
        genre: 'vu-pas-compris',
        reponses: [ratee],
        lectures: [{ type: 'tout-vu', video: cartes.some((c) => c.videoId !== null) }],
      });
  }

  // « Passed quickly » is said of what was noted from its first second, never of what he may have read unseen.
  // A slice reaches the server when it ends, often after an answer or a completion: it is dated from its start.
  const ouverteAvant = (debuts: readonly number[], le: Date | undefined) =>
    le === undefined || debuts.some((d) => d <= le.getTime());
  // He had accepted before he could open it: what opens it is what he completed just before it, or the entry.
  const accepteAvant = (siennes: readonly string[]) => {
    const fin = Math.min(...siennes.map((k) => lecture.franchies.get(k)?.getTime() ?? Infinity));
    const ouverte = Math.max(
      lecture.entree?.getTime() ?? -Infinity,
      ...[...lecture.franchies].flatMap(([k, le]) =>
        siennes.includes(k) || le.getTime() >= fin ? [] : [le.getTime()],
      ),
    );
    return lecture.accord !== null && lecture.accord.getTime() <= ouverte;
  };
  // Passed quickly, then missed ; read since, the fact goes: the whole of what he read is counted, up to now.
  if (derniereRatee) {
    const survols: FaitDeLecture[] = [];
    for (const c of cartes) {
      const cle = cleCarte(e.module, c.carte);
      const finie = lecture.franchies.get(cle);
      // Not crossed yet: he is reading it.
      if (!finie || !accepteAvant([cle])) continue;
      const traces = tracesDe(c).filter((x) => x.mesure.blocsTotal > 0);
      const debuts = traces.map((x) => x.recordedAt.getTime() - x.mesure.visibleMs);
      // Opened here before the error, and before he crossed it.
      if (![derniereRatee.le, finie].every((le) => ouverteAvant(debuts, le))) continue;
      const part = (x: TraceDeCarte) => x.mesure.blocsAtteints / x.mesure.blocsTotal;
      const loin = traces.reduce((a, b) => (part(b) > part(a) ? b : a));
      const { blocsAtteints: atteints, blocsTotal: total } = loin.mesure;
      const { visibleMs } = tempsALEcran(traces);
      if (atteints < PART_CARTE_SURVOLEE * total)
        survols.push({ type: 'carte-survolee', carte: c.carte, atteints, total });
      else if (visibleMs < MS_PAR_BLOC_LU * atteints)
        survols.push({ type: 'carte-vite', carte: c.carte, atteints, total, visibleMs });
    }
    const etape = cleEtape(e.module, 'video');
    const etapeVideo = [
      etape,
      ...moduleParcours(e.module).videos.map((x) => cleVideo(e.module, x)),
    ];
    for (const id of new Set(cartes.map((c) => c.videoId))) {
      const v = videoDe(id);
      if (!v) continue;
      const cle = cleVideo(e.module, v);
      if (!accepteAvant(etapeVideo)) continue;
      const traces = vuesDe(v);
      // A slice stays open while the player waits on a pause, the answer at the gate most of all: it may have begun
      // earlier.
      const debuts = traces.map(
        ({ recordedAt, mesure: m }) =>
          recordedAt.getTime() - m.lectureMs - (m.pauses > 0 ? PAUSE_DANS_UNE_TRANCHE_MS : 0),
      );
      // Opened here before the error, and before he declared it or finished it (its own key, or the one of the step):
      // what he declared or finished first, he saw elsewhere.
      const apres = [
        derniereRatee.le,
        lecture.declarees.get(cle),
        lecture.franchies.get(cle),
        lecture.franchies.get(etape),
      ];
      if (!apres.every((le) => ouverteAvant(debuts, le))) continue;
      const vite = passeeVite(traces);
      const part = vite.secondesVues / v.dureeSec;
      if (part < PART_VIDEO_SURVOLEE && vite.sautsAvant >= SAUTS_AVANT_MIN)
        survols.push({ type: 'video-survolee', part, sautsAvant: vite.sautsAvant });
    }
    if (survols.length > 0)
      signaux.push({ genre: 'passe-sans-lire', reponses: [derniereRatee], lectures: survols });
  }

  // Back at the same place, with an error or a guess: without one, to see again is a good habit.
  if (aReprendre) {
    const retours = new Map<string, FaitDeLecture>();
    for (const r of comptees.filter((x) => !solide(x))) {
      const ancre = e.ancres.get(r.itemId);
      const v = ancre ? videoDe(ancre.videoId) : undefined;
      if (!ancre || !v) continue;
      const debut = Math.floor(ancre.debutMs / 1000);
      for (const p of passages.get(v.vimeoId) ?? [])
        if (
          p.finSec - p.debutSec >= PASSAGE_MIN_SEC &&
          p.debutSec <= debut + PASSAGE_APRES_ANCRE_SEC &&
          p.finSec > debut
        )
          retours.set(`${v.vimeoId}:${p.debutSec}`, { type: 'passage', videoId: v.vimeoId, ...p });
    }
    if (retours.size > 0)
      signaux.push({ genre: 'revient', reponses: [aReprendre], lectures: [...retours.values()] });

    // The returns up are counted for the whole card: no place of it is known, and one notion says them.
    const remontes = cartes.flatMap((c): FaitDeLecture[] => {
      if (notionDuFait(c, notions) !== notionId) return [];
      const traces = tracesDe(c).filter((x) => x.mesure.remontees > 0);
      const remontees = traces.reduce((s, x) => s + x.mesure.remontees, 0);
      const { visites } = tempsALEcran(traces);
      return remontees >= REMONTEES_MIN && visites >= VISITES_REMONTEES_MIN
        ? [{ type: 'remontees', carte: c.carte, remontees, visites }]
        : [];
    });
    if (remontes.length > 0)
      signaux.push({ genre: 'remonte', reponses: [aReprendre], lectures: remontes });
  }
  return signaux;
}

const rang = (s: Signal) => GENRES.indexOf(s.genre);
const plusRecente = (p: Point) =>
  Math.max(...p.signaux.flatMap((s) => s.reponses.map((r) => r.le.getTime())));

/**
 * The points of one module to take up with him, the most useful first: the ones he misses every time, then by their
 * best sign (GENRES), then by their last proof. Empty when nothing calls for it.
 */
export function pointsAReprendre(e: Entrees): readonly Point[] {
  const siennes = new Map<string, Reponse[]>();
  for (const r of parDate(e.reponses))
    siennes.set(r.notionId, [...(siennes.get(r.notionId) ?? []), r]);
  const notions: Notions = new Map(
    [...siennes].map(([id, t]) => [id, lireNotion(t, e.raisons)] as const),
  );
  const idees = memesIdees(notions);
  const { lecture } = e;
  // Once per video, never once per answer: a member can hold thousands of slices of one video.
  const passages: Passages = new Map(
    lecture
      ? moduleParcours(e.module).videos.map((v) => {
          const traces = lecture.videos.get(cleVideo(e.module, v)) ?? [];
          return [v.vimeoId, passagesRevus(traces, PASSAGE_REVU_MIN)] as const;
        })
      : [],
  );
  const points = [...notions].flatMap(([notionId, n]): Point[] => {
    const idee = idees.get(notionId);
    const trouves: readonly Signal[] = [
      ...signesDesReponses(n),
      ...(idee ? [{ genre: 'meme-idee' as const, reponses: idee, lectures: [] }] : []),
      ...(lecture ? signesDeLaLecture(e, lecture, notionId, notions, passages) : []),
    ];
    const signaux = trouves.length > 0 ? trouves : signeDeSecours(n);
    if (signaux.length === 0) return [];
    return [
      {
        notionId,
        toutRate: toutRate(n),
        signaux: signaux
          .map((s) => ({ ...s, reponses: [...parDate(s.reponses)].reverse() }))
          .sort((a, b) => rang(a) - rang(b)),
      },
    ];
  });
  return points.sort(
    (a, b) =>
      Number(b.toutRate) - Number(a.toutRate) ||
      rang(a.signaux[0]!) - rang(b.signaux[0]!) ||
      plusRecente(b) - plusRecente(a) ||
      a.notionId.localeCompare(b.notionId),
  );
}
