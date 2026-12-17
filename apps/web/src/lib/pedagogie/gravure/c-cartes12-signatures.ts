/**
 * The signatures of card 2: what each of the five profiles does, as a small piece of market, in a box of 120 by 48, one
 * unit for one pixel. Smooth curves with their light under them, and full candles. Worked out when first shown ; pure and
 * deterministic: the same drawing on the server and in the browser.
 */
import { aire, courbe, type Point } from '../lumiere';

/**
 * `aire` is the light under a curve ; `courbe` is a line, `sourde` the same one, quiet ; `efface` goes out along its way, and
 * `nuee` is the light under it ; `point` is a round end ; `meche` and `corps` are a candle, which takes the colour of its sense.
 */
export type SorteDeTrait =
  | 'aire'
  | 'courbe'
  | 'sourde'
  | 'efface'
  | 'nuee'
  | 'point'
  | 'meche'
  | 'corps';
export interface Trait {
  readonly sorte: SorteDeTrait;
  readonly d: string;
  readonly sens?: 'hausse' | 'baisse';
  /** How present it is, from 0 to 1 ; whole without one. */
  readonly force?: number;
}
export type Signature = readonly Trait[];

export const BOITE = { largeur: 120, hauteur: 48 } as const;
const SOL = 46;

const n = (v: number) => String(Math.round(v * 100) / 100);
/** A round end: a line of no length, its cap does the dot. */
const point = ([x, y]: Point): Trait => ({ sorte: 'point', d: `M${n(x)} ${n(y)}h0` });

/** Half the body of a candle, and its soft corners. */
const DEMI = 6.5;
const R = 4;
/** A full candle: its wick through it, then its body. */
function bougie(x: number, ouvre: number, ferme: number, haut: number, bas: number): Signature {
  const sens = ferme < ouvre ? 'hausse' : 'baisse';
  const [de, a] = [Math.min(ouvre, ferme), Math.max(ouvre, ferme)];
  const large = n(2 * (DEMI - R));
  return [
    { sorte: 'meche', sens, d: `M${n(x)} ${n(haut)}V${n(bas)}` },
    {
      sorte: 'corps',
      sens,
      d:
        `M${n(x - DEMI + R)} ${n(de)}h${large}a${R} ${R} 0 0 1 ${R} ${R}V${n(a - R)}a${R} ${R} 0 0 1 -${R} ${R}` +
        `h-${large}a${R} ${R} 0 0 1 -${R} -${R}V${n(de + R)}a${R} ${R} 0 0 1 ${R} -${R}Z`,
    },
  ];
}

/** The points of a curve, from one abscissa to another. */
const suivre = (de: number, a: number, pas: number, y: (x: number) => number): readonly Point[] =>
  Array.from({ length: pas + 1 }, (_, i): Point => {
    const x = de + ((a - de) * i) / pas;
    return [x, y(x)];
  });
const doux = (v: number) => {
  const s = Math.max(0, Math.min(1, v));
  return s * s * (3 - 2 * s);
};

/**
 * Three entries ready made, and the market between them, which he does not look at: it comes to the open of each one, and
 * goes on from its close, so each starts where the one before left the price.
 */
const COUPS = [
  [26, 33, 13],
  [62, 13, 34],
  [98, 34, 16],
] as const;
function chasseur(): Signature {
  const ligne: Point[] = [[4, 36]];
  for (const [x, ouvre, ferme] of COUPS)
    ligne.push(
      [x - 15, ouvre + 1.5],
      [x - DEMI + 1, ouvre],
      [x + DEMI - 1, ferme],
      [x + 15, ferme - 1.5],
    );
  ligne.push([117, 18]);
  return [
    { sorte: 'aire', d: aire(ligne, SOL) },
    { sorte: 'sourde', d: courbe(ligne) },
    ...COUPS.flatMap(([x, ouvre, ferme]) =>
      bougie(x, ouvre, ferme, Math.min(ouvre, ferme) - 6, Math.max(ouvre, ferme) + 7),
    ),
  ];
}

/** He comes, he looks, he leaves: back where he started, and the market goes on without him. */
function touriste(): Signature {
  const marche = (x: number) =>
    41 - 33 * Math.exp(-(((x - 36) / 13.5) ** 2)) - 29 * doux((x - 72) / 54);
  const passage = suivre(4, 72, 24, marche);
  return [
    { sorte: 'aire', d: aire(passage, SOL) },
    { sorte: 'sourde', d: courbe(suivre(72, 117, 12, marche)) },
    { sorte: 'courbe', d: courbe(passage) },
    point(passage[passage.length - 1]!),
  ];
}

/** A slope too steep, and it breaks. */
function presse(): Signature {
  const pente = suivre(4, 117, 56, (x) =>
    x < 72 ? 43 - 38 * ((x - 4) / 68) ** 2.8 : 5 + 38.5 * (1 - Math.exp(-(((x - 72) / 9) ** 2))),
  );
  return [
    { sorte: 'aire', d: aire(pente, SOL) },
    { sorte: 'courbe', d: courbe(pente) },
  ];
}

/** Four lines piled one on the other, each quieter than the one above it, and nothing on any of them. */
const collectionneur = (): Signature =>
  [0, 1, 2, 3].flatMap((k): Signature => {
    const ligne = suivre(
      4,
      117,
      24,
      (x) => 10 + k * 10.4 - 4.6 * Math.sin((x - 4) / 17 + k * 0.85),
    );
    const force = [1, 0.62, 0.38, 0.22][k]!;
    return [
      { sorte: 'aire', d: aire(ligne, Math.min(SOL, 26 + k * 10.4)), force },
      { sorte: 'courbe', d: courbe(ligne), force },
    ];
  });

/** A line that goes out with its light, until nothing is left of it. */
function fantome(): Signature {
  const ligne = suivre(
    4,
    117,
    48,
    (x) => 27 - 18 * (1 - (x - 4) / 124) * Math.sin((x - 4) / 8.8 - 1.45),
  );
  return [
    { sorte: 'nuee', d: aire(ligne, SOL) },
    { sorte: 'efface', d: courbe(ligne) },
  ];
}

/** The first word of a profile's name, as the course writes it: its accents and its capital aside. */
const cleDe = (nom: string) =>
  nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(' ')[0]!;
const DESSINS: ReadonlyMap<string, () => Signature> = new Map([
  ['chasseur', chasseur],
  ['touriste', touriste],
  ['presse', presse],
  ['collectionneur', collectionneur],
  ['fantome', fantome],
]);
const faites = new Map<string, Signature>();

/** The signature of this profile, whatever its place in the list ; none for a name that has no drawing. */
export function signatureDe(nom: string): Signature | null {
  const cle = cleDe(nom);
  const dessiner = DESSINS.get(cle);
  if (!dessiner) return null;
  const deja = faites.get(cle) ?? dessiner();
  faites.set(cle, deja);
  return deja;
}
