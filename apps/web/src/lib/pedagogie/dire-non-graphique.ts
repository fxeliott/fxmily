import type { Bougie, Champ } from './gravure/b-carte5-bougie';
import { coursDe } from './gravure/jambes';
import { generateur } from './simulateur';

/**
 * The chart of a situation of « Dire non » (dire-non.ts), read from the block of the card and drawn from what it says: the
 * turns of the price, the zones, what to point at once he has answered. What can be read on a chart is read there, and no
 * longer in the text ; the line « Vu : » says it in words, for who cannot see it.
 *
 *   Graphique : 22 ; 44 en 5 ; 36 en 3     the price, 0 to 100, each turn and the candles it takes
 *   Zone : acheteuse 43 à 51 dès 13        an origin, from the candle where its move left ; or « tienne », « cible »
 *   Vu : Le prix revient sur ton origine.
 *   Montre : zone 1 ; Ta zone est vide.    what to point at: « zone 1 », « écart 1 », « bougies 21 à 22 », and its words
 *
 * The days stand under it, read from the trade itself (« mardi 10 h 20 »): six candles of four hours each.
 *
 * An origin that launched nothing is refused: the price must turn in it, toward its camp, at the candle it starts from.
 * Pure: no clock, no chance of its own.
 */
export const CAMPS = ['acheteuse', 'vendeuse', 'tienne', 'cible'] as const;
export type Camp = (typeof CAMPS)[number];
export interface Zone {
  readonly camp: Camp;
  readonly bas: number;
  readonly haut: number;
  /** The candle it starts from, 0 before the first one. */
  readonly des: number;
}
export type Montre = { readonly mot: string } & (
  | { readonly sorte: 'zone' | 'ecart'; readonly zone: number }
  | { readonly sorte: 'bougies'; readonly de: number; readonly a: number }
);
export interface Graphique {
  readonly depart: number;
  readonly jambes: readonly { readonly prix: number; readonly n: number }[];
  readonly zones: readonly Zone[];
  readonly vu: readonly string[];
  readonly montre: Montre | null;
}

/** Enough to read a story, few enough to be seen on a phone. */
const BOUGIES_MIN = 12;
const BOUGIES_MAX = 30;
/** What is left empty at the right: the market has not been there yet. */
const A_VENIR = 2.5;
const BORD = 6;

const dansLeChamp = (v: number) => v >= 0 && v <= 100;

function lireJambes(valeur: string): Pick<Graphique, 'depart' | 'jambes'> | null {
  const [tete, ...suite] = valeur.split(';').map((m) => m.trim());
  if (!/^\d{1,3}$/u.test(tete!) || suite.length < 2) return null;
  const jambes: { prix: number; n: number }[] = [];
  let avant = Number(tete);
  if (!dansLeChamp(avant)) return null;
  for (const morceau of suite) {
    const m = /^(\d{1,3}) en (\d{1,2})$/u.exec(morceau);
    if (!m) return null;
    const [prix, n] = [Number(m[1]), Number(m[2])];
    if (!dansLeChamp(prix) || n < 1 || prix === avant) return null;
    jambes.push({ prix, n });
    avant = prix;
  }
  const total = jambes.reduce((s, j) => s + j.n, 0);
  return total >= BOUGIES_MIN && total <= BOUGIES_MAX ? { depart: Number(tete), jambes } : null;
}

/** The turns of the price: where it stands after this many candles, and where it goes next. */
function tournants({ depart, jambes }: Pick<Graphique, 'depart' | 'jambes'>) {
  let rang = 0;
  const points = [{ rang, prix: depart }];
  for (const j of jambes) points.push({ rang: (rang += j.n), prix: j.prix });
  return points;
}

export function lireGraphique(
  lignes: readonly { readonly champ: string; readonly valeur: string }[],
): Graphique | null {
  const de = (champ: string) => lignes.filter((l) => l.champ === champ).map((l) => l.valeur);
  const [trace, vu, montres] = [de('Graphique'), de('Vu'), de('Montre')];
  if (trace.length !== 1 || vu.length === 0 || montres.length > 1) return null;
  const prix = lireJambes(trace[0]!);
  if (!prix) return null;
  const points = tournants(prix);
  const total = points.at(-1)!.rang;

  const zones: Zone[] = [];
  for (const valeur of de('Zone')) {
    const m = /^(\p{L}+) (\d{1,3}) à (\d{1,3}) dès (\d{1,2})$/u.exec(valeur);
    const camp = CAMPS.find((c) => c === m?.[1]);
    if (!m || !camp) return null;
    const z = { camp, bas: Number(m[2]), haut: Number(m[3]), des: Number(m[4]) };
    if (z.bas >= z.haut || z.haut > 100 || z.des >= total) return null;
    if (camp === 'acheteuse' || camp === 'vendeuse') {
      const i = points.findIndex((p) => p.rang === z.des);
      const [ici, apres] = [points[i], points[i + 1]];
      if (!ici || !apres || ici.prix < z.bas || ici.prix > z.haut) return null;
      if (apres.prix > ici.prix !== (camp === 'acheteuse')) return null;
    }
    zones.push(z);
  }

  let montre: Montre | null = null;
  if (montres[0] !== undefined) {
    const surZone = /^(zone|écart) (\d) ; (.+)$/u.exec(montres[0]);
    const surBougies = /^bougies (\d{1,2}) à (\d{1,2}) ; (.+)$/u.exec(montres[0]);
    if (surZone) {
      const zone = Number(surZone[2]) - 1;
      if (!zones[zone]) return null;
      montre = { sorte: surZone[1] === 'zone' ? 'zone' : 'ecart', zone, mot: surZone[3]! };
    } else if (surBougies) {
      const [a, b] = [Number(surBougies[1]), Number(surBougies[2])];
      if (a < 1 || b < a || b > total) return null;
      montre = { sorte: 'bougies', de: a - 1, a: b - 1, mot: surBougies[3]! };
    } else return null;
  }
  return { ...prix, zones, vu, montre };
}

/** A box on the chart, in shares of it. */
export interface Boite {
  readonly x: number;
  readonly y: number;
  readonly large: number;
  readonly haut: number;
}
export interface Dessin {
  readonly champ: Champ;
  /** The room of one candle, in shares of the width. */
  readonly pas: number;
  readonly bougies: readonly Bougie[];
  readonly zones: readonly (Boite & { readonly camp: Camp })[];
  /** Where he would go in: the close of the last candle. */
  readonly entree: { readonly x: number; readonly y: number };
  readonly montre: (Boite & { readonly sorte: Montre['sorte'] }) | null;
}

/** The market of this chart: every turn where the block puts it, what is between two turns made by the seed. */
export function dessiner(g: Graphique, graine: number): Dessin {
  const brutes = coursDe(g.depart, g.jambes, generateur(graine));
  const sommet = Math.max(...brutes.map((b) => b.haut), ...g.zones.map((z) => z.haut));
  const creux = Math.min(...brutes.map((b) => b.bas), ...g.zones.map((z) => z.bas));
  const y = (p: number) => BORD + ((sommet - p) / (sommet - creux)) * (100 - 2 * BORD);
  const pas = 100 / (brutes.length + A_VENIR);
  const x = (rang: number) => (rang + 0.5) * pas;
  const bougies = brutes.map((b, i) => ({
    x: x(i),
    ouvre: y(b.ouvre),
    ferme: y(b.ferme),
    haut: y(b.haut),
    bas: y(b.bas),
  }));
  const zones = g.zones.map((z) => {
    const gauche = Math.max(0, z.des - 1) * pas;
    return {
      camp: z.camp,
      x: gauche,
      y: y(z.haut),
      large: 100 - gauche,
      haut: y(z.bas) - y(z.haut),
    };
  });
  const derniere = bougies.at(-1)!;
  const entree = { x: derniere.x, y: derniere.ferme };
  return {
    champ: { largeur: 100, hauteur: 100, demi: pas * 0.32 },
    pas,
    bougies,
    zones,
    entree,
    montre: boiteDe(g.montre, { bougies, zones, entree, pas }),
  };
}

const SEMAINE = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'] as const;
export interface Jour {
  /** The candle the day opens on. */
  readonly rang: number;
  readonly jour: (typeof SEMAINE)[number];
}
/**
 * The days of the candles, oldest first, from the hour of the trade: a candle of four hours is there once it has closed, and
 * Monday follows Friday. No hour in the trade, no day.
 */
export function joursDe(trade: string, total: number): readonly Jour[] {
  const m = /(lundi|mardi|mercredi|jeudi|vendredi) (\d{1,2}) h/u.exec(trade);
  if (!m) return [];
  let jour = SEMAINE.findIndex((j) => j === m[1]);
  const jours: Jour[] = [];
  for (let rang = total - Math.floor(Number(m[2]) / 4); ; rang -= 6) {
    if (rang < total) jours.unshift({ rang: Math.max(0, rang), jour: SEMAINE[jour]! });
    if (rang <= 0) return jours;
    jour = (jour + SEMAINE.length - 1) % SEMAINE.length;
  }
}

function boiteDe(
  m: Montre | null,
  { bougies, zones, entree, pas }: Pick<Dessin, 'bougies' | 'zones' | 'entree'> & { pas: number },
): Dessin['montre'] {
  if (!m) return null;
  if (m.sorte === 'bougies') {
    const siennes = bougies.slice(m.de, m.a + 1);
    const [haut, bas] = [
      Math.min(...siennes.map((b) => b.haut)),
      Math.max(...siennes.map((b) => b.bas)),
    ];
    return {
      sorte: m.sorte,
      x: m.de * pas,
      y: haut,
      large: siennes.length * pas,
      haut: bas - haut,
    };
  }
  const z = zones[m.zone]!;
  if (m.sorte === 'zone') return { sorte: m.sorte, x: z.x, y: z.y, large: z.large, haut: z.haut };
  // The way left between his entry and the near edge of the zone.
  const bord = z.y > entree.y ? z.y : z.y + z.haut;
  return {
    sorte: m.sorte,
    x: entree.x + pas * 1.4,
    y: Math.min(entree.y, bord),
    large: 0,
    haut: Math.abs(bord - entree.y),
  };
}
