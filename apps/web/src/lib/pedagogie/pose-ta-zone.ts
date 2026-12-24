import type { Bougie, Champ } from './gravure/b-carte5-bougie';
import { coursDe, type Cours } from './gravure/jambes';
import { generateur } from './simulateur';

/**
 * « Pose ta zone » (module 5): the member lays the two edges of his zone on a market made on the spot. The rule of the
 * card decides: the top on the close of the highest origin he keeps, the bottom on the close of the lowest, never on a
 * wick ; the origin far away, where his scenario waits for nothing, stays out. A sale has its origins at the tops, a
 * purchase at the bottoms: one is the other, upside down.
 *
 * Each market holds three origins, the far one first and the two he keeps close to the present, and its answer is known by
 * construction. Pure: no clock, no chance of its own. Prices are 0 to 100.
 */
export type Sens = 'vente' | 'achat';
export interface Origine {
  readonly rang: number;
  readonly cloture: number;
  /** The end of its wick, where the zone never goes. */
  readonly meche: number;
  readonly loin: boolean;
}
export interface Bords {
  readonly haut: number;
  readonly bas: number;
}
export interface MarcheAPoser {
  readonly sens: Sens;
  readonly cours: readonly Cours[];
  readonly origines: readonly Origine[];
  readonly zone: Bords;
  /** What the chart shows of the price, and so how far each edge can go. */
  readonly vu: Bords;
}

/** How far from a close an edge is still on it: less than a third of the shortest wick, about five pixels on a phone. */
export const TOLERANCE = 1.6;
/** The candles of each leg ; the origins end the first, the third and the fifth. */
const LONGUEURS = [2, 6, 4, 3, 3, 4, 3] as const;
const FINS = LONGUEURS.map((_, i) => LONGUEURS.slice(0, i + 1).reduce((s, n) => s + n, 0) - 1);

export function marcheAPoser(graine: number): MarcheAPoser {
  const r = generateur(graine);
  const entre = (a: number, b: number) => a + (b - a) * r();
  const sens: Sens = r() < 0.5 ? 'vente' : 'achat';
  const droit = sens === 'vente' ? (p: number) => p : (p: number) => 100 - p;
  const [haute, basse] = [entre(62, 66), entre(53, 55)];
  const [a, b] = r() < 0.5 ? [haute, basse] : [basse, haute];
  const prix = [entre(90, 93), entre(36, 40), a, entre(42, 45), b, entre(30, 34), entre(43, 47)];
  const cours = coursDe(
    droit(entre(80, 84)),
    LONGUEURS.map((n, i) => ({ prix: droit(prix[i]!), n })),
    r,
  );
  const origines = [0, 2, 4].map((jambe) => {
    const rang = FINS[jambe]!;
    const meche = cours[rang]!.ferme + entre(5.2, 6.8) * (sens === 'vente' ? 1 : -1);
    // The wick of an origin is the refusal itself: long, and only on its side.
    cours[rang] = { ...cours[rang]!, [sens === 'vente' ? 'haut' : 'bas']: meche };
    return { rang, cloture: cours[rang]!.ferme, meche, loin: jambe === 0 };
  });
  const gardees = origines.filter((o) => !o.loin).map((o) => o.cloture);
  return {
    sens,
    cours,
    origines,
    zone: { haut: Math.max(...gardees), bas: Math.min(...gardees) },
    vu: {
      haut: Math.max(...cours.map((c) => c.haut)) + 3,
      bas: Math.min(...cours.map((c) => c.bas)) - 3,
    },
  };
}

/** A price as a height of the chart, in shares of it, from the top. */
export const hauteurDe = (prix: number, vu: Bords) => ((vu.haut - prix) / (vu.haut - vu.bas)) * 100;

/** The candles where the sheet draws them, and where each one stands. */
export function dessinDe(m: MarcheAPoser) {
  const pas = 100 / (m.cours.length + 1);
  const x = (rang: number) => (rang + 0.5) * pas;
  const y = (p: number) => hauteurDe(p, m.vu);
  const bougies: Bougie[] = m.cours.map((c, i) => ({
    x: x(i),
    ouvre: y(c.ouvre),
    ferme: y(c.ferme),
    haut: y(c.haut),
    bas: y(c.bas),
  }));
  const champ: Champ = { largeur: 100, hauteur: 100, demi: pas * 0.32 };
  return { bougies, champ, x };
}

/** Where the two edges wait before he touches them: round the present price, on no origin. */
export const depart = (m: MarcheAPoser): Bords => {
  const prix = m.cours.at(-1)!.ferme;
  return m.sens === 'vente'
    ? { haut: prix - 2, bas: prix - 10 }
    : { haut: prix + 10, bas: prix + 2 };
};
/** The least room between the two edges: one never crosses the other. */
export const ECART_MIN = 1;

export type Verdict = 'juste' | 'lointaine' | 'meche' | 'manque' | 'large' | 'ailleurs';

/** What his zone does, the first reason that holds: each one has its own sentence. */
export function juger({ haut, bas }: Bords, { sens, origines, zone }: MarcheAPoser): Verdict {
  const sur = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE;
  if (sur(haut, zone.haut) && sur(bas, zone.bas)) return 'juste';
  const loin = origines.find((o) => o.loin)!;
  const milieu = (loin.cloture + (sens === 'vente' ? zone.haut : zone.bas)) / 2;
  if (sens === 'vente' ? haut > milieu : bas < milieu) return 'lointaine';
  const gardees = origines.filter((o) => !o.loin);
  const dedans = gardees.filter(
    (o) => o.cloture <= haut + TOLERANCE && o.cloture >= bas - TOLERANCE,
  );
  /** Past the close of this origin, along its wick. */
  const surMeche = (bord: number, o: Origine) => {
    const t = (bord - o.cloture) * Math.sign(o.meche - o.cloture);
    return t > TOLERANCE && t <= Math.abs(o.meche - o.cloture) + TOLERANCE;
  };
  // The edge on the side of the wicks is judged on the origin it should hold.
  const [dehors, derniere] =
    sens === 'vente'
      ? [haut, gardees.find((o) => o.cloture === zone.haut)!]
      : [bas, gardees.find((o) => o.cloture === zone.bas)!];
  if (dedans.length === gardees.length) return surMeche(dehors, derniere) ? 'meche' : 'large';
  return dedans.length > 0 ? 'manque' : 'ailleurs';
}

/** Two in a row, and he has it ; past eight the session stops, whatever is left. */
const DE_SUITE = 2;
export const MAX = 8;
export const sait = (vus: readonly Verdict[]) =>
  vus.length >= DE_SUITE && vus.slice(-DE_SUITE).every((v) => v === 'juste');
export const finie = (vus: readonly Verdict[]) => sait(vus) || vus.length >= MAX;
