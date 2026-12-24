/**
 * The one clock of a scene: everything that moves goes through it, so a test can hold any instant still, and reduced motion
 * brings every duration to an end at once. No library, no global: one clock for each card on the screen.
 */
export type Allure = (x: number) => number;
/** What arrives settles ; what travels leaves slowly and lands slowly ; what counts goes at one pace. */
export const doux: Allure = (x) => 1 - (1 - x) ** 4;
export const aise: Allure = (x) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);
export const droit: Allure = (x) => x;

export interface Reglage {
  readonly ease?: Allure;
  readonly retard?: number;
  /** A second life under the same key takes the place of the first. */
  readonly cle?: string;
  readonly fin?: () => void;
}
export interface Horloge {
  readonly temps: () => number;
  /** Plays `fn` from 0 to 1 over `ms`. */
  readonly vit: (ms: number, fn: (x: number) => void, reglage?: Reglage) => void;
  /** Time to read, never time to look at: reduced motion does not shorten it. */
  readonly attends: (ms: number, fin: () => void, cle: string) => void;
  /** What plays or waits under this key stops where it is, its end never said. */
  readonly oublie: (cle: string) => void;
  readonly avance: (instant: number) => void;
  /** Nothing plays any more. */
  readonly repos: () => boolean;
}

interface Vie {
  readonly depart: number;
  readonly ms: number;
  readonly fn: (x: number) => void;
  readonly ease: Allure;
  readonly cle: string | undefined;
  readonly fin: (() => void) | undefined;
}

export function creerHorloge(calme: () => boolean): Horloge {
  let t = 0;
  const vies = new Set<Vie>();
  const oublie = (cle: string) => {
    for (const x of vies) if (x.cle === cle) vies.delete(x);
  };
  const naitre = (v: Vie) => {
    if (v.cle !== undefined) oublie(v.cle);
    vies.add(v);
  };
  return {
    temps: () => t,
    oublie,
    vit(ms, fn, { ease = doux, retard = 0, cle, fin } = {}) {
      const c = calme();
      naitre({ depart: t + (c ? 0 : retard), ms: c ? 1 : ms, fn, ease, cle, fin });
    },
    attends: (ms, fin, cle) =>
      naitre({ depart: t, ms, fn: () => undefined, ease: droit, cle, fin }),
    avance(instant) {
      t = instant;
      for (const v of [...vies]) {
        // Taken out by a life played just before it, in this very instant.
        if (!vies.has(v)) continue;
        const x = (t - v.depart) / v.ms;
        if (x < 0) continue;
        if (x < 1) {
          v.fn(v.ease(x));
          continue;
        }
        vies.delete(v);
        v.fn(1);
        v.fin?.();
      }
    },
    repos: () => vies.size === 0,
  };
}

/** How long a sentence stays before the next thing takes its place: read slowly, by someone who discovers the word. */
export const tempsDeLire = (texte: string): number =>
  Math.max(1000, Math.min(7000, 600 + texte.split(/\s+/).filter(Boolean).length * 280));
