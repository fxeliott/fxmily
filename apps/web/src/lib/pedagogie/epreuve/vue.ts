import { SEANCE, VUES, type Bougie, type InstantDeMarche } from './contenu.ts';
import {
  entreeA,
  permis,
  prixDe9h,
  type Chemin,
  type Etape,
  type Evenement,
  type Geste,
  type Passage,
  type Plan,
  type Seance,
  type Sens,
  type Tirage,
  type Voix,
} from './regles';

/**
 * What the browser may have of a passage: the candles he has lived through, his own plan, what he did. Named field by field,
 * never a spread of a stored market: no candle to come, no name nor date, no verdict before the last act.
 */

export type Ohlc = readonly [o: number, h: number, l: number, c: number];
export interface PriseVue {
  readonly sens: Sens;
  readonly entree: number;
  readonly stop: number;
  readonly k: number;
  readonly sortie: { readonly prix: number; readonly k: number; readonly raison: string } | null;
}
export interface VueDuMatin {
  /** 0, or 1 for the second morning. */
  readonly n: number;
  /** Every candle closed under his eyes, the 32 of before 9 h first. */
  readonly bougies: readonly Ohlc[];
  /** The candle he stands in, as far as it has gone. */
  readonly encours: Ohlc | null;
  /** Quarter-hours since 9 h. */
  readonly k: number;
  readonly prix: number;
  readonly plan: Plan | null;
  readonly evt: Evenement;
  readonly voix: Voix | null;
  readonly prise: PriseVue | null;
  readonly tours: readonly PriseVue[];
  readonly permis: readonly Geste[];
}
export interface VueDeLInstant {
  readonly bougies: readonly Ohlc[];
  readonly sens: Sens;
  readonly ligne: number;
  readonly stop: number;
  readonly entree: number;
  /** Where his trade begins on the drawing, and the candle that took him out. */
  readonly entreeA: number;
  readonly sortieA: number;
}
export interface VueDuPassage {
  readonly passage: number;
  /** How many acts are kept: the next one is sent under this rank. */
  readonly rang: number;
  readonly etape: Etape;
  readonly lit: { readonly lit: string; readonly certitude: string | null } | null;
  readonly matin: VueDuMatin | null;
  readonly instant: VueDeLInstant | null;
}

const ohlc = ([o, h, l, c]: Bougie): Ohlc => [o, h, l, c];
const sensDe = (s: 1 | -1): Sens => (s > 0 ? 'achat' : 'vente');

/** The candle being lived: the prices already passed, and where the price stopped. */
function enCours(b: Bougie, st: Seance): Ohlc {
  const ordre = b[4] ? [b[0], b[1], b[2], b[3]] : [b[0], b[2], b[1], b[3]];
  const passes = [...ordre.slice(0, st.s), st.p];
  return [passes[0]!, Math.max(...passes), Math.min(...passes), st.p];
}

export function vueDuMatin(
  bougies: readonly Bougie[],
  n: number,
  plan: Plan | null,
  st: Seance | null,
): VueDuMatin {
  const k = st?.k ?? 0;
  const pos = st?.pos ?? null;
  // The voice is heard when it speaks, and as long as nothing has been answered to it.
  const parle =
    st?.voix &&
    (st.voix.k === st.k || (st.voix.genre === 'reprend' && st.sorti)) &&
    ['voix', 'stop', 'touche'].includes(st.evt);
  return {
    n,
    bougies: bougies.slice(0, VUES + k).map(ohlc),
    encours: st && st.s > 0 && k < SEANCE ? enCours(bougies[VUES + k]!, st) : null,
    k,
    prix: st?.p ?? bougies[VUES - 1]![3],
    plan,
    evt: st?.evt ?? 'ouvre',
    voix: parle ? { genre: st.voix!.genre, sens: st.voix!.sens } : null,
    prise: pos
      ? { sens: sensDe(pos.sens), entree: pos.entree, stop: pos.stop, k: pos.k, sortie: null }
      : null,
    tours: (st?.tours ?? []).map((t) => ({
      sens: sensDe(t.sens),
      entree: t.entree,
      stop: t.stop,
      k: t.k,
      sortie: { prix: t.sortie.prix, k: t.sortie.k, raison: t.sortie.raison },
    })),
    permis: st ? permis(st) : [],
  };
}

const vueDeLInstant = (i: InstantDeMarche): VueDeLInstant => ({
  bougies: i.bougies.slice(0, i.rangSortie + 1).map(ohlc),
  sens: i.sens,
  ligne: i.ligne,
  stop: i.stop,
  entree: i.entree,
  entreeA: entreeA(i),
  sortieA: i.rangSortie,
});

export function vueDuPassage(p: Passage, t: Tirage, passage: number, rang: number): VueDuPassage {
  const avant = p.etape === 'lecture' || p.etape === 'cherche' || p.etape === 'plan';
  const enSeance = p.etape === 'seance' || p.etape === 'dit';
  const n = avant ? p.matins.length : p.matins.length - 1;
  const m = p.matins[n];
  return {
    passage,
    rang,
    etape: p.etape,
    lit: p.lecture ? { lit: p.lecture.lit, certitude: p.lecture.certitude } : null,
    matin:
      avant || enSeance
        ? vueDuMatin(t.matins[n]!.bougies, n, m?.plan ?? null, m?.seance ?? null)
        : null,
    instant: p.etape === 'instant' || p.etape === 'case' ? vueDeLInstant(t.instant) : null,
  };
}

export type { Chemin };
export { prixDe9h };
