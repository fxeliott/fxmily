import type { Bougie, Champ } from './gravure/b-carte5-bougie';
import type { Cours } from './gravure/jambes';
import { generateur } from './simulateur';

/**
 * « Compare les poussées » (module 4): three pushes of one camp, in order, on a market made on the spot, and the two
 * lines of the card: their size (smaller, equal, larger) and their shape (straight, or more and more held back). The
 * market is built from the two answers, so they are known by construction ; the size never tells the shape, nor the way
 * it goes, up or down.
 *
 * A straight push has candles of one camp only. A held one gives a single small candle back, once in the second push and
 * twice in the third ; a correction between two pushes gives back three candles, and far more: the two never look alike.
 * Pure: no clock, no chance of its own.
 */
export const TAILLES = ['moins', 'egales', 'plus'] as const;
export type Taille = (typeof TAILLES)[number];
export const SORTES = ['directes', 'structurees'] as const;
export type Sorte = (typeof SORTES)[number];
export interface Reponse {
  readonly taille: Taille;
  readonly forme: Sorte;
}
export type Camp = 'acheteurs' | 'vendeurs';

export interface Poussee {
  /** Its first and its last candle. */
  readonly de: number;
  readonly a: number;
  readonly depart: number;
  readonly fin: number;
  readonly pips: number;
  /** The candles the other camp took inside it. */
  readonly reculs: readonly number[];
}
export interface MarcheAComparer extends Reponse {
  readonly camp: Camp;
  readonly cours: readonly Cours[];
  readonly poussees: readonly Poussee[];
}

/** Each size against the largest one: a step the eye sees, or a difference it must let go. */
const PARTS: Readonly<Record<Taille, readonly [number, number, number]>> = {
  moins: [1, 0.74, 0.5],
  egales: [1, 1, 1],
  plus: [0.5, 0.74, 1],
};
/** Equal, to the eye: never more than this between two of them. */
const JEU = 0.025;
/** How many small candles the other camp takes in each push. */
const RECULS: Readonly<Record<Sorte, readonly [number, number, number]>> = {
  directes: [0, 0, 0],
  structurees: [0, 1, 2],
};
/** The candles of its camp in a push, whatever its size: the size is read on the height, never on the count. */
const PAS = 4;
const CORRECTION = 3;

export function marcheAComparer({ taille, forme }: Reponse, graine: number): MarcheAComparer {
  const r = generateur(graine);
  const entre = (a: number, b: number) => a + (b - a) * r();
  const camp: Camp = r() < 0.5 ? 'vendeurs' : 'acheteurs';
  const sens = camp === 'acheteurs' ? 1 : -1;
  // The largest push, in pips: what the market is drawn from, and what the answer says.
  const grand = entre(90, 150);
  const cours: Cours[] = [];
  let prix = 0;
  const bougie = (fin: number, meche: number) => {
    const ouvre = prix;
    prix = fin;
    cours.push({
      ouvre,
      ferme: fin,
      haut: Math.max(ouvre, fin) + meche * entre(0.3, 1),
      bas: Math.min(ouvre, fin) - meche * entre(0.3, 1),
    });
  };
  /** Goes there in n candles, none of them ever turning back. */
  const aller = (fin: number, n: number, meche: number) => {
    const de = prix;
    const poids = Array.from({ length: n }, () => entre(0.75, 1.25));
    const somme = poids.reduce((s, p) => s + p, 0);
    let fait = 0;
    for (const p of poids) bougie(de + ((fin - de) * (fait += p)) / somme, meche);
  };
  aller(-sens * grand * 0.14, 2, grand * 0.05);

  const poussees: Poussee[] = PARTS[taille].map((part, i) => {
    const pips = Math.round(grand * part * (taille === 'egales' ? 1 + entre(-JEU, JEU) : 1));
    const depart = prix;
    const fin = depart + sens * pips;
    const de = cours.length;
    const n = RECULS[forme][i]!;
    const reculs: number[] = [];
    // The steps of a held push: each one starts a little under the end of the one before.
    const rendu = pips * 0.13;
    const marche = (pips + n * rendu) / (n + 1);
    for (let k = 0; k <= n; k++) {
      const bougies = Math.max(1, Math.round(PAS / (n + 1)));
      aller(k === n ? fin : prix + sens * marche, bougies, pips * 0.04);
      if (k === n) break;
      reculs.push(cours.length);
      bougie(prix - sens * rendu, pips * 0.03);
    }
    const a = cours.length - 1;
    if (i < 2) aller(prix - sens * pips * entre(0.45, 0.52), CORRECTION, pips * 0.05);
    return { de, a, depart, fin, pips, reculs };
  });
  return { taille, forme, camp, cours, poussees };
}

/** The least height left empty over and under the market: the marks of the answer stay inside. */
const BORD = 9;
/** The room of one candle is kept on each side, for the measure of the first push and of the last. */
const COTE = 1.4;

/** The market as the sheet draws it, in shares of its box. */
export function dessinDe(m: MarcheAComparer) {
  const sommet = Math.max(...m.cours.map((c) => c.haut));
  const creux = Math.min(...m.cours.map((c) => c.bas));
  const pas = 100 / (m.cours.length + 2 * COTE);
  const x = (rang: number) => (rang + 0.5 + COTE) * pas;
  const y = (p: number) => BORD + ((sommet - p) / (sommet - creux)) * (100 - 2 * BORD);
  const bougies: Bougie[] = m.cours.map((c, i) => ({
    x: x(i),
    ouvre: y(c.ouvre),
    ferme: y(c.ferme),
    haut: y(c.haut),
    bas: y(c.bas),
  }));
  const champ: Champ = { largeur: 100, hauteur: 100, demi: pas * 0.32 };
  return {
    bougies,
    champ,
    pas,
    /** Each push: where its number stands, then its measure, from its start to its end. */
    poussees: m.poussees.map((p) => ({
      x: (x(p.de) + x(p.a)) / 2,
      gauche: x(p.de) - pas * 1.1,
      haut: Math.min(y(p.depart), y(p.fin)),
      bas: Math.max(y(p.depart), y(p.fin)),
      reculs: p.reculs.map((rang) => ({
        x: x(rang),
        y: (bougies[rang]!.ouvre + bougies[rang]!.ferme) / 2,
      })),
    })),
  };
}

export interface Vu {
  readonly juste: Reponse;
  readonly dite: Reponse;
}
const taillesJustes = (v: Vu) => v.juste.taille === v.dite.taille;
const formesJustes = (v: Vu) => v.juste.forme === v.dite.forme;
export const juste = (v: Vu) => taillesJustes(v) && formesJustes(v);

/** Three in a row, both lines right, and he has it ; past this many the session stops, whatever is left. */
const DE_SUITE = 3;
export const MAX = 12;
export const sait = (vus: readonly Vu[]) =>
  vus.length >= DE_SUITE && vus.slice(-DE_SUITE).every(juste);
export const finie = (vus: readonly Vu[]) => sait(vus) || vus.length >= MAX;

/** The line he misses most, the size first when both do as much ; null when he missed none. */
export function ligneFaible(vus: readonly Vu[]): 'taille' | 'forme' | null {
  const ratees = (f: (v: Vu) => boolean) => vus.filter((v) => !f(v)).length;
  const [t, f] = [ratees(taillesJustes), ratees(formesJustes)];
  return t === 0 && f === 0 ? null : t >= f ? 'taille' : 'forme';
}

/**
 * The next pair to ask, from a draw: any of the six but the one just asked, and twice as often one with the line he
 * misses, so the practice goes where he needs it.
 */
export function prochaine(vus: readonly Vu[], hasard: number): Reponse {
  const toutes = TAILLES.flatMap((taille) => SORTES.map((forme) => ({ taille, forme })));
  const derniere = vus.at(-1)?.juste;
  const permises = toutes.filter(
    (p) => p.taille !== derniere?.taille || p.forme !== derniere.forme,
  );
  const rates = vus.filter((v) => !juste(v)).map((v) => v.juste);
  const poids = permises.map((p) =>
    rates.some((q) => q.taille === p.taille || q.forme === p.forme) ? 2 : 1,
  );
  let reste = Math.max(0, Math.min(0.999999, hasard)) * poids.reduce((s, p) => s + p, 0);
  return permises.find((_, i) => (reste -= poids[i]!) < 0) ?? permises.at(-1)!;
}
