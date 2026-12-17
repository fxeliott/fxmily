/**
 * One move seen twice: its small candles, and the weekly candles made of them. A weekly candle is read on the small ones,
 * never drawn beside them, so what it hides is what the price did. Pure and deterministic, y going down.
 */
import type { Bougie } from './b-carte5-bougie';
import { bougieA, faite, marche, prixA as prixDe, serre, traitsEtires } from './m4a-marche';

const PAR_SEMAINE = 6;
const HAUTEUR = 168;
/** What the price has gained at each close: four pushes, and between them three pull-backs made of small moves both ways. */
const JAMBES: readonly (readonly number[])[] = [
  [4, 3, 8, 14, 19, 25, 32, 39, 46],
  [41, 43, 37, 33, 36, 28],
  [37, 47, 56, 64, 72, 79],
  [74, 77, 69, 71, 60],
  [69, 78, 86, 93, 101, 109, 116],
  [111, 114, 107, 102, 105, 96],
  [107, 118, 127, 133, 138, 142, 146, 149, 152],
];
const prix = (gagne: number) => HAUTEUR - 8 - gagne;
const PAS = 10;
export const BOUGIES = marche(
  prix(0),
  JAMBES.map((j) => j.map(prix)),
  { pas: PAS, meche: 3 },
);
export const CHAMP = { largeur: PAS * BOUGIES.length, hauteur: HAUTEUR, demi: 3.5 } as const;
/** The small candles in a few strokes: too thin, under the mark, to be seen being made one by one. */
export const TRAITS = traitsEtires(BOUGIES, { demi: CHAMP.demi, rx: 2.4, ry: 1.2 });
export const NOMBRE = BOUGIES.length / PAR_SEMAINE;
/** The weekly view: the same prices, its candles side by side. */
export const CHAMP_WEEKLY = { largeur: PAS * NOMBRE, hauteur: HAUTEUR, demi: 3.6 } as const;
export const prixA = (t: number) => prixDe(BOUGIES, t);

/** The weekly candle of this rank, as it stands when this share of the time has gone by. */
export function semaineA(rang: number, t = 1): Bougie {
  const debut = rang * PAR_SEMAINE;
  const ouvre = BOUGIES[debut]!.ouvre;
  const faites = BOUGIES.slice(debut, debut + PAR_SEMAINE).flatMap((b, i) => {
    const part = faite(BOUGIES, debut + i, t);
    return part > 0 ? [bougieA(b, part)] : [];
  });
  return {
    x: PAS * (rang + 0.5),
    ouvre,
    ferme: faites[faites.length - 1]?.ferme ?? ouvre,
    haut: Math.min(ouvre, ...faites.map((b) => b.haut)),
    bas: Math.max(ouvre, ...faites.map((b) => b.bas)),
  };
}
/** A week that has hardly moved is still a candle: its body stays seven pixels tall on the smaller of the two fields. */
const MINCE = (7 / 236) * HAUTEUR;
export function epaisse(b: Bougie): Bougie {
  if (Math.abs(b.ferme - b.ouvre) >= MINCE) return b;
  const milieu = (b.ouvre + b.ferme) / 2;
  const vers = b.ferme < b.ouvre ? -MINCE / 2 : MINCE / 2;
  return {
    ...b,
    ouvre: milieu - vers,
    ferme: milieu + vers,
    haut: Math.min(b.haut, milieu - MINCE / 2),
    bas: Math.max(b.bas, milieu + MINCE / 2),
  };
}
export const SEMAINES = Array.from({ length: NOMBRE }, (_, rang) => semaineA(rang));
/** The week the hand is in, and how much of it has gone by. */
export const semaineDe = (t: number) => Math.min(NOMBRE - 1, Math.floor(serre(t) * NOMBRE));
export const partDeSemaine = (t: number) => serre(serre(t) * NOMBRE - semaineDe(t));
