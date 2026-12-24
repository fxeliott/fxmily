/**
 * What HIS number does to an account of 100 after losses in a row (module 5, the card « ton risque avant d'entrer »). The
 * member types his risk per trade, never a proposed one ; each loss takes that share of what is left, so after n losses
 * the account is 100 x (1 - r)^n. Ten pearls, one per loss ; the fifth and the tenth are named with their number and with
 * what must be gained back to return to 100. With a daily loss limit (a challenge), its line is at 100 minus the limit:
 * a pearl on it or under it has touched it.
 */
export const PERTES = 10;
/** The pearls named with their number, under the drawing and in the sentences. */
export const NOMMEES: readonly number[] = [5, 10];

/** The share of the width left empty on each side of the drawing, in % ; the hand of the ruler uses it too. */
export const DE = 5;
/** Where 100 and 0 sit, in % of the height of the drawing: room above the start, room under the lowest pearl for its word. */
export const HAUT = 8;
export const BAS = 76;

/** An account of 100 after n losses in a row at `risque` % each. */
export const compteApres = (risque: number, n: number): number => 100 * (1 - risque / 100) ** n;

/** The account at the start, then after each of the ten losses. */
export const perles = (risque: number): number[] =>
  Array.from({ length: PERTES + 1 }, (_, n) => compteApres(risque, n));

/** What must be gained, in % of what is left, to come back to 100. */
export const aRegagner = (compte: number): number => (100 / compte - 1) * 100;

/** The line of the daily loss limit: 100 minus the limit. */
export const ligneDuJour = (limite: number): number => 100 - limite;

/** Floating point leaves 95 at 94.99999999999999 or 95.00000000000001: touching the line is judged a hair wide. */
const CHEVEU = 1e-9;

/** A pearl on the line or under it has touched the daily limit. */
export const sousLaLigne = (compte: number, limite: number): boolean =>
  compte <= ligneDuJour(limite) + CHEVEU;

/** How many losses of the same day he can take before touching the line: 0 when ONE loss already touches it. */
export function pertesAvantLimite(risque: number, limite: number): number {
  if (!(risque > 0) || !(limite > 0) || limite >= 100) return 0;
  let n = 0;
  // Bounded: a risk of 0,1 % and a limit of 25 % stop at 287 ; nothing reasonable reaches the bound.
  while (n < 100_000 && !sousLaLigne(compteApres(risque, n + 1), limite)) n += 1;
  return n;
}

/** The loss the drawing is on, at this share of the ruler: it goes from loss to loss, never between two. */
export const pas = (t: number): number => Math.round(Math.max(0, Math.min(1, t)) * PERTES);

/** Where a pearl sits, in % of the width and of the height of the drawing. */
export function place(n: number, compte: number): [number, number] {
  const x = DE + ((100 - 2 * DE) * n) / PERTES;
  const y = HAUT + ((BAS - HAUT) * (100 - Math.max(0, Math.min(100, compte)))) / 100;
  return [Number(x.toFixed(3)), Number(y.toFixed(3))];
}

const INSECABLE = String.fromCharCode(0xa0);

/** A number as a French reader reads it: a comma, a no-break space between thousands, `decimales` digits after the comma. */
export function enNombre(v: number, decimales = 1): string {
  const [entier, reste] = v.toFixed(decimales).split('.');
  const groupe = (entier ?? '').replace(/\B(?=(\d{3})+(?!\d))/g, INSECABLE);
  return reste ? `${groupe},${reste}` : groupe;
}

/** A number he typed, or a line computed from it, without the zeros it does not need: 95, 95,5, 97,75. */
export const tel = (v: number): string => String(Number(v.toFixed(2))).replace('.', ',');
