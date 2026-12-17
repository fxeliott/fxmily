/**
 * Pure readings of the reading and video traces: what the kept measure fields (`MesureCarte`,
 * `MesureVideo`) can say of one member, as facts.
 *
 * Why: the owner wants to know, for each member, whether he watches the whole video, skims it, watches
 * it several times, and how steady and present he is. No "seriousness" score is computed here: these functions only
 * prove that the kept fields answer. Five serve: `secondesVues` (the account export, the owner's view),
 * `dernierePosition` (resume a video where the member left it), `passeeVite`, `passagesRevus` and `tempsALEcran` (the
 * owner's view before a call, `avant-appel.ts`).
 *
 * Pure: no base, no session, no clock of its own, no time zone ; from the formation, types only.
 */
import type { MesureCarte, MesureVideo } from './traces';

/** A video trace as read back: its visit, the server time it was recorded at, its measure. */
export type TraceVideoLue = {
  readonly visite: string;
  readonly recordedAt: Date;
  readonly mesure: MesureVideo;
};

/** A card trace as read back. */
export type TraceCarteLue = {
  readonly visite: string;
  readonly recordedAt: Date;
  readonly mesure: MesureCarte;
};

/**
 * Seconds the union may miss and still read as the whole video: the ranges hold whole seconds while
 * the player announces its duration to the half second and sends its last time a fraction of a second
 * before the end, so about one second can be lost at each end of a video watched in full.
 */
export const TOLERANCE_VUE_SEC = 2;

/** A resume only makes sense between the two: this close to the start or the end, it starts over. */
export const REPRISE_MARGE_SEC = 30;

type Plage = readonly [number, number];

/**
 * Seconds covered by the ranges, each second counted once: a passage watched again, or held by two
 * slices, never counts twice. Ranges may overlap, touch, repeat and come unsorted.
 */
export function unionDesPlages(plages: readonly Plage[]): number {
  let total = 0;
  let bord = -Infinity;
  for (const [d, f] of [...plages].sort((x, y) => x[0] - y[0])) {
    const depart = Math.max(d, bord);
    if (f > depart) {
      total += f - depart;
      bord = f;
    }
  }
  return total;
}

function sommeDesPlages(plages: readonly Plage[]): number {
  return plages.reduce((s, [d, f]) => s + (f - d), 0);
}

/** Seconds of video covered by all the measures, each second once (read by the account export). */
export function secondesVues(mesures: readonly MesureVideo[]): number {
  return unionDesPlages(mesures.flatMap((m) => m.plages));
}

/**
 * True when the union covers the duration, to `toleranceSec` near. A zero duration, or no second
 * seen, is never a whole video: a very short clip with no trace would otherwise pass on the
 * tolerance alone.
 */
export function vueEnEntier(
  traces: readonly TraceVideoLue[],
  dureeSec: number,
  toleranceSec = TOLERANCE_VUE_SEC,
): boolean {
  const vues = secondesVues(traces.map((t) => t.mesure));
  return dureeSec > 0 && vues > 0 && dureeSec - vues <= toleranceSec;
}

/**
 * What the data say of a skimmed video, as facts and never as a verdict: the forward jumps summed,
 * the seconds of video covered, and the lived reading time. No threshold is chosen here, because
 * none was measured: the reader compares the seconds covered with the duration and the time lived.
 */
export function passeeVite(traces: readonly TraceVideoLue[]): {
  readonly sautsAvant: number;
  readonly secondesVues: number;
  readonly lectureMs: number;
} {
  const mesures = traces.map((t) => t.mesure);
  return {
    sautsAvant: mesures.reduce((s, m) => s + m.sautsAvant, 0),
    secondesVues: secondesVues(mesures),
    lectureMs: mesures.reduce((s, m) => s + m.lectureMs, 0),
  };
}

/** Distinct visits: one visit is one page load or one video frame started, whatever its slices. */
function nombreDeVisites(traces: readonly { readonly visite: string }[]): number {
  return new Set(traces.map((t) => t.visite)).size;
}

/**
 * How many times the video was watched: the distinct visits, and the seconds watched again (all the
 * ranges summed, minus their union).
 */
export function visionnages(traces: readonly TraceVideoLue[]): {
  readonly visites: number;
  readonly secondesRevues: number;
} {
  const plages = traces.flatMap((t) => t.mesure.plages);
  return {
    visites: nombreDeVisites(traces),
    secondesRevues: sommeDesPlages(plages) - unionDesPlages(plages),
  };
}

/**
 * The passages watched `fois` times at least, in order, each with the fewest times any of its seconds was watched.
 * Ranges may overlap, touch, repeat and come unsorted, whatever their visit.
 */
export function passagesRevus(
  traces: readonly TraceVideoLue[],
  fois: number,
): readonly { readonly debutSec: number; readonly finSec: number; readonly fois: number }[] {
  // At each second where a range starts or ends, how many more ranges run from there: one pass, whatever their number.
  const pas = new Map<number, number>();
  for (const [d, f] of traces.flatMap((t) => t.mesure.plages)) {
    pas.set(d, (pas.get(d) ?? 0) + 1);
    pas.set(f, (pas.get(f) ?? 0) - 1);
  }
  const bornes = [...pas.keys()].sort((x, y) => x - y);
  const passages: { debutSec: number; finSec: number; fois: number }[] = [];
  let n = 0;
  bornes.slice(1).forEach((fin, i) => {
    const debut = bornes[i]!;
    n += pas.get(debut)!;
    if (n < fois) return;
    const dernier = passages.at(-1);
    if (dernier?.finSec === debut) {
      dernier.finSec = fin;
      dernier.fois = Math.min(dernier.fois, n);
    } else passages.push({ debutSec: debut, finSec: fin, fois: n });
  });
  return passages;
}

/**
 * The distinct days a trace was recorded on, sorted: his presence and, by the gaps, his steadiness.
 * The day is the caller's: this file picks no time zone, since a slice at 23:30 in one zone is the
 * next day in another.
 */
export function joursDePresence(
  traces: readonly { readonly recordedAt: Date }[],
  jourDe: (d: Date) => string,
): readonly string[] {
  return [...new Set(traces.map((t) => jourDe(t.recordedAt)))].sort();
}

/**
 * Where to resume the video: the position of the most recent trace, or null when there is none, when
 * the player said it ended, or when the position is within REPRISE_MARGE_SEC of the start or the end.
 * Most recent by the server time, never by the order of the list: no reader promises a sort.
 */
export function dernierePosition(
  traces: readonly TraceVideoLue[],
  dureeSec: number,
): number | null {
  const derniere = traces.reduce<TraceVideoLue | undefined>(
    (r, t) => (!r || t.recordedAt.getTime() > r.recordedAt.getTime() ? t : r),
    undefined,
  );
  if (!derniere || derniere.mesure.fin) return null;
  const pos = derniere.mesure.positionSec;
  if (pos < REPRISE_MARGE_SEC || pos > dureeSec - REPRISE_MARGE_SEC) return null;
  return pos;
}

/** Time on screen of the card traces: the `visibleMs` summed, and the distinct visits. */
export function tempsALEcran(traces: readonly TraceCarteLue[]): {
  readonly visibleMs: number;
  readonly visites: number;
} {
  return {
    visibleMs: traces.reduce((s, t) => s + t.mesure.visibleMs, 0),
    visites: nombreDeVisites(traces),
  };
}
