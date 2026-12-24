import type { Bougie, Champ } from './gravure/b-carte5-bougie';
import { generateur } from './simulateur';

/**
 * « Coup d'œil » (module 4): the member names the shape of a market he has never seen. Each market is made here, from a
 * seed, by the rule of its shape, so its answer is known by construction and there is always another one. The three
 * shapes are the words of the card: a move made in one go, a move the other camp holds back by small pull-backs, a price
 * that comes and goes between two bounds. The way it goes, up or down, never tells the shape.
 *
 * Pure: no clock, no chance of its own. Prices are in a field of 100 by 100, rising when `y` falls.
 */
export const FORMES = ['directe', 'structuree', 'consolidation'] as const;
export type Forme = (typeof FORMES)[number];

export const NOMBRE = 12;
const PAS = 100 / NOMBRE;
export const CHAMP: Champ = { largeur: 100, hauteur: 100, demi: PAS * 0.32 };
/** The share of the height kept empty above and below: the marks of the answer stay inside. */
const BORD = 10;
/** How far above the candles the line of a move made in one go stands. */
const ECART = 14;

/** What the answer draws on the market: the way it went, each pull-back, or the two bounds. */
export type Marque =
  | {
      readonly sorte: 'trait';
      readonly de: readonly [number, number];
      readonly a: readonly [number, number];
    }
  | {
      readonly sorte: 'recul';
      readonly x: number;
      readonly y: number;
      readonly large: number;
      readonly haut: number;
    }
  | { readonly sorte: 'borne'; readonly y: number };

export interface Marche {
  readonly forme: Forme;
  readonly bougies: readonly Bougie[];
  readonly marques: readonly Marque[];
}

/** One body, signed, in free units, and how long its wicks are. */
type Corps = readonly [taille: number, meche: number];
type Tirage = () => number;
const entre = (r: Tirage, a: number, b: number) => a + (b - a) * r();

/** Bodies of one camp, some very large, hardly a wick, and not one candle of the other camp. */
const corpsDirecte = (r: Tirage): Corps[] =>
  Array.from({ length: NOMBRE }, () => [entre(r, 0.9, 3.6), entre(r, 0.05, 0.3)] as const);

const melange = <T>(r: Tirage, liste: readonly T[]): T[] =>
  liste
    .map((v) => [r(), v] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => v);

/** Three steps forward and the two pull-backs between them, one of them two candles long: never enough to undo a step. */
function corpsStructuree(r: Tirage): Corps[] {
  const pas = [3, 3, 3];
  const reculs = melange(r, [2, 1]);
  return pas.flatMap((n, i) => [
    ...Array.from({ length: n }, () => [entre(r, 1.1, 1.9), entre(r, 0.2, 0.6)] as const),
    ...Array.from(
      { length: reculs[i] ?? 0 },
      () => [-entre(r, 0.7, 1.2), entre(r, 0.2, 0.6)] as const,
    ),
  ]);
}

/** The same range crossed and crossed again, and the last leg ends near its middle: nothing is gained. */
function corpsConsolidation(r: Tirage): Corps[] {
  const corps: Corps[] = [];
  let prix = 0;
  for (const [rang, cible] of [3, -3, 3, 0].entries()) {
    const n = rang === 0 || rang === 3 ? 2 : 4;
    for (let i = n; i > 0; i--) {
      const part = (cible + (i === 1 ? entre(r, -0.3, 0.3) : 0) - prix) / i;
      const taille = i === 1 ? part : part * entre(r, 0.75, 1.25);
      corps.push([taille, entre(r, 0.2, 0.6)]);
      prix += taille;
    }
  }
  return corps;
}
const CORPS: Readonly<Record<Forme, (r: Tirage) => Corps[]>> = {
  directe: corpsDirecte,
  structuree: corpsStructuree,
  consolidation: corpsConsolidation,
};

/** A market of this shape, up or down by its seed, with the marks that show why. */
export function marche(forme: Forme, graine: number): Marche {
  const r = generateur(graine);
  const sens = r() < 0.5 ? 1 : -1;
  const corps = CORPS[forme](r);
  let prix = 0;
  const brutes = corps.map(([taille, meche]) => {
    const ouvre = prix;
    prix += taille * sens;
    return {
      ouvre,
      ferme: prix,
      haut: Math.max(ouvre, prix) + meche * entre(r, 0.4, 1),
      bas: Math.min(ouvre, prix) - meche * entre(r, 0.4, 1),
    };
  });
  const sommet = Math.max(...brutes.map((b) => b.haut));
  const creux = Math.min(...brutes.map((b) => b.bas));
  const y = (p: number) => BORD + ((sommet - p) / (sommet - creux)) * (100 - 2 * BORD);
  const bougies = brutes.map((b, i) => ({
    x: (i + 0.5) * PAS,
    ouvre: y(b.ouvre),
    ferme: y(b.ferme),
    haut: y(b.haut),
    bas: y(b.bas),
  }));
  return { forme, bougies, marques: marquesDe(forme, bougies, corps) };
}

function marquesDe(
  forme: Forme,
  bougies: readonly Bougie[],
  corps: readonly Corps[],
): readonly Marque[] {
  const [premiere, derniere] = [bougies[0]!, bougies[bougies.length - 1]!];
  if (forme === 'directe')
    return [
      {
        sorte: 'trait',
        // Beside the candles, never over them.
        de: [premiere.x, premiere.ouvre - ECART],
        a: [derniere.x, derniere.ferme - ECART],
      },
    ];
  if (forme === 'consolidation')
    return [
      { sorte: 'borne', y: Math.min(...bougies.map((b) => b.haut)) },
      { sorte: 'borne', y: Math.max(...bougies.map((b) => b.bas)) },
    ];
  const reculs: Marque[] = [];
  for (let i = 0; i < bougies.length; i++) {
    if (corps[i]![0] > 0) continue;
    let j = i;
    while (j + 1 < bougies.length && corps[j + 1]![0] < 0) j++;
    const siennes = bougies.slice(i, j + 1);
    const haut = Math.min(...siennes.map((b) => b.haut));
    const bas = Math.max(...siennes.map((b) => b.bas));
    reculs.push({
      sorte: 'recul',
      x: (siennes[0]!.x + siennes[siennes.length - 1]!.x) / 2,
      y: (haut + bas) / 2,
      large: PAS * siennes.length,
      haut: bas - haut,
    });
    i = j;
  }
  return reculs;
}

/** The same market in words, for who cannot see it: its candles in order, gathered as long as they go the same way. */
export function suite(
  bougies: readonly Bougie[],
): { readonly monte: boolean; readonly n: number }[] {
  const out: { monte: boolean; n: number }[] = [];
  for (const b of bougies) {
    const monte = b.ferme < b.ouvre;
    const derniere = out[out.length - 1];
    if (derniere?.monte === monte) derniere.n++;
    else out.push({ monte, n: 1 });
  }
  return out;
}

/** One market already named: its shape, and the one he saw. */
export interface Vu {
  readonly forme: Forme;
  readonly choix: Forme;
}
/** Two in a row on a shape, and he has it. */
const DE_SUITE = 2;
/** Past this many the session stops, whatever is left: the eye learns from coming back, not from insisting. */
export const MAX = 15;

export function reconnue(forme: Forme, vus: readonly Vu[]): boolean {
  const siens = vus.filter((v) => v.forme === forme).slice(-DE_SUITE);
  return siens.length === DE_SUITE && siens.every((v) => v.choix === forme);
}
export const finie = (vus: readonly Vu[]): boolean =>
  vus.length >= MAX || FORMES.every((f) => reconnue(f, vus));

/**
 * The next shape: more often one he does not have yet, sometimes one he has, so what is left never tells the answer ;
 * never the same three times in a row.
 */
export function prochaine(vus: readonly Vu[], hasard: number): Forme {
  const [a, b] = [vus[vus.length - 1]?.forme, vus[vus.length - 2]?.forme];
  const permises = FORMES.filter((f) => !(f === a && f === b));
  const poids = permises.map((f) => (reconnue(f, vus) ? 1 : 2));
  let reste = Math.max(0, Math.min(0.999999, hasard)) * poids.reduce((s, p) => s + p, 0);
  return permises.find((_, i) => (reste -= poids[i]!) < 0) ?? permises[permises.length - 1]!;
}

/** What he mixed up most: the shape that was there, and the one he saw ; null when nothing. */
export function confusion(vus: readonly Vu[]): { forme: Forme; choix: Forme } | null {
  const comptes = new Map<string, { forme: Forme; choix: Forme; n: number }>();
  for (const { forme, choix } of vus) {
    if (forme === choix) continue;
    const cle = `${forme} ${choix}`;
    const c = comptes.get(cle) ?? { forme, choix, n: 0 };
    comptes.set(cle, { ...c, n: c.n + 1 });
  }
  const pire = [...comptes.values()].sort((x, y) => y.n - x.n)[0];
  return pire ? { forme: pire.forme, choix: pire.choix } : null;
}
