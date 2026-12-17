/**
 * How one card is read, measured as slices of time. A pure machine: it receives dated events (the browser's
 * `performance.now()`, handed in by `suivi-lecture.ts`) and returns the traces to send ; no DOM, no clock, no network
 * here, so every rule below is played by a test without a browser.
 *
 * A slice opens when the page is visible (shown, back from another tab, back from the page cache) and ends at the
 * first of: the page hidden, the page left, five minutes without any gesture. One trace per slice, even when two
 * signals arrive. A gesture only closes or reopens a slice: none is kept, and the list of gestures listened to is
 * closed (`suivi-lecture.ts`), never a movement of the mouse.
 *
 * The rule of the five minutes, as the words shown to the member say it (« after 5 minutes without any gesture of
 * yours, the app stops counting »): the time counted runs up to the bound, five minutes after the last gesture (or
 * after the opening, without one), whatever signal brings the news later. A long block read without touching the
 * screen for four minutes is still counted.
 *
 * `blocsAtteints` is the rank of the lowest block seen (by half, or filling half the screen) since the page loaded: it
 * never goes down, from one slice to the next. `remontees` counts the returns since the last trace sent: a block at least two ranks above the
 * lowest one reached comes back into view, counted once until he goes back down near the lowest.
 */
import type { MesureCarte, Trace } from './traces';

/** Five minutes without any gesture end a slice (the words promise it). */
export const INACTIVITE_MS = 5 * 60 * 1000;
// The bounds of `MS` and `COMPTE` in deroule.ts, which the schema of a trace reads: a trace at the bound still passes
// `TraceSchema` (the test sends one), never a refusal for a tab left open a month.
const VISIBLE_MS_MAX = 2_592_000_000;
const COMPTE_MAX = 1_000_000;

export type EvenementCarte =
  | { readonly type: 'visible' | 'cachee' | 'quittee' | 'geste' | 'tic'; readonly t: number }
  /** The ranks (from 1) of the blocks that have just come into view (`suivi-lecture.ts`), in one batch of the observer. */
  | { readonly type: 'blocs'; readonly t: number; readonly rangs: readonly number[] };

export interface OrigineCarte {
  /** `<module>.carte.<carte>`, the key the server checks against the cards it serves this member. */
  readonly unitKey: string;
  /** Drawn once per page load: a slice back from the page cache keeps it. */
  readonly visite: string;
  readonly blocsTotal: number;
  /** A new `traceKey` per slice. */
  readonly cle: () => string;
  /** The browser's clock, ISO, never trusted. */
  readonly heure: () => string;
}

const borne = (x: number, max: number) => Math.min(Math.max(0, Math.round(x)), max);

export function creerMesureCarte(origine: OrigineCarte): {
  recevoir: (e: EvenementCarte) => Trace[];
} {
  const total = borne(origine.blocsTotal, COMPTE_MAX);
  let visible = false;
  /** Start of the open slice, null while none is open. */
  let debut: number | null = null;
  let dernierGeste = 0;
  let plusBas = 0;
  let enRemontee = false;
  let remontees = 0;

  const ouvrir = (t: number) => {
    debut = t;
    dernierGeste = t;
  };
  const fermer = (ouverte: number, fin: number): Trace => {
    const mesure: MesureCarte = {
      visibleMs: borne(fin - ouverte, VISIBLE_MS_MAX),
      blocsAtteints: plusBas,
      blocsTotal: total,
      remontees: Math.min(remontees, COMPTE_MAX),
    };
    debut = null;
    remontees = 0;
    return {
      traceKey: origine.cle(),
      occurredAt: origine.heure(),
      visite: origine.visite,
      kind: 'carte',
      unitKey: origine.unitKey,
      mesure,
    };
  };
  const voir = (rangs: readonly number[]) => {
    const vus = rangs.filter((r) => Number.isInteger(r) && r >= 1 && r <= total);
    if (vus.length === 0) return;
    // Judged against the lowest block BEFORE this batch: the blocks shown together at the opening are no return,
    // whatever order the observer lists them in.
    const avant = plusBas;
    if (vus.some((r) => r >= avant - 1)) enRemontee = false;
    if (!enRemontee && vus.some((r) => r <= avant - 2)) {
      remontees += 1;
      enRemontee = true;
    }
    plusBas = Math.max(avant, ...vus);
  };

  return {
    recevoir(e) {
      const traces: Trace[] = [];
      if (debut !== null && e.t - dernierGeste >= INACTIVITE_MS)
        traces.push(fermer(debut, dernierGeste + INACTIVITE_MS));
      switch (e.type) {
        case 'visible':
          visible = true;
          if (debut === null) ouvrir(e.t);
          break;
        case 'cachee':
        case 'quittee':
          visible = false;
          if (debut !== null) traces.push(fermer(debut, e.t));
          break;
        case 'geste':
          if (debut !== null) dernierGeste = e.t;
          else if (visible) ouvrir(e.t);
          break;
        case 'blocs':
          voir(e.rangs);
          break;
        case 'tic':
          break;
      }
      return traces;
    },
  };
}
