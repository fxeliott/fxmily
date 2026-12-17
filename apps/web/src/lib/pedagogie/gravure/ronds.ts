/**
 * A touch on the water of a strong moment: a ring of light leaves from under the finger, a weaker one behind it, flat as
 * the water is seen from above the bank, smaller far away, and they die as they slow. Every call goes through the given context (no DOM
 * here). The still image stays below: this draws only the light, and nothing once it has died.
 */
export type Rond = { readonly x: number; readonly y: number; readonly age: number };
/** A ring lives this long, in seconds. */
export const VIE = 1.6;
/** A ring is this much flatter than wide. */
export const PLAT = 2.8;
/** How far the first ring goes, a share of the width of the image. */
const PORTEE = 0.28;
/** The first ring and the one that follows: how far behind (a share of the width), how strong. */
const SUITE = [
  [0, 1],
  [0.05, 0.35],
] as const;
/** At the bank a ring is this much smaller than at the bottom of the image. */
const LOIN = 0.45;
/** A ring of light has no edge: wide and pale, then narrower and brighter, each laid on the one before. */
const LUEURS = [
  [18, 0.045],
  [12, 0.06],
  [8, 0.09],
  [5, 0.14],
  [3, 0.24],
  [1.5, 0.4],
] as const;
/** From the bank, and before the end of the water, the light comes up over this share of the height: no ring is cut. */
const FONDU = 0.14;

/** Where the water of an image begins and ends, in shares of its height. */
export type Nappe = { readonly haut: number; readonly bas: number };

/** The rings of a touch of this age: how wide (a share of the width of the image), how strong. */
export function anneaux(age: number): readonly { rayon: number; force: number }[] {
  if (age <= 0 || age >= VIE) return [];
  const reste = 1 - age / VIE;
  return SUITE.map(([retard, force]) => ({
    rayon: 0.008 + PORTEE * (1 - reste ** 1.8) - retard,
    force: force * reste ** 1.3,
  })).filter((a) => a.rayon > 0);
}

/** Draws the rings at their ages, on the water alone. */
export function dessinerRonds(
  x: CanvasRenderingContext2D,
  largeur: number,
  hauteur: number,
  encre: string,
  nappe: Nappe,
  ronds: readonly Rond[],
): void {
  x.clearRect(0, 0, largeur, hauteur);
  const vivants = ronds.flatMap((r) => anneaux(r.age).map((a) => ({ ...r, ...a })));
  if (vivants.length === 0) return;
  x.strokeStyle = encre;
  for (const { x: cx, y: cy, rayon, force } of vivants) {
    const pres = Math.max(0, Math.min(1, (cy / hauteur - nappe.haut) / (1 - nappe.haut)));
    const rx = rayon * largeur * (LOIN + (1 - LOIN) * pres);
    for (const [trait, lueur] of LUEURS) {
      x.lineWidth = trait;
      x.globalAlpha = lueur * force;
      x.beginPath();
      x.ellipse(cx, cy, rx, rx / PLAT, 0, 0, 2 * Math.PI);
      x.stroke();
    }
  }
  // The light is kept on the water only, and comes up away from its bank.
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'destination-in';
  const eau = x.createLinearGradient(0, nappe.haut * hauteur, 0, nappe.bas * hauteur);
  const part = FONDU / (nappe.bas - nappe.haut);
  eau.addColorStop(0, 'rgb(0 0 0 / 0)');
  eau.addColorStop(part, 'rgb(0 0 0 / 1)');
  eau.addColorStop(1 - part, 'rgb(0 0 0 / 1)');
  // The bottom of the image is no bank: the water goes on under it.
  eau.addColorStop(1, nappe.bas < 1 ? 'rgb(0 0 0 / 0)' : 'rgb(0 0 0 / 1)');
  x.fillStyle = eau;
  x.fillRect(0, 0, largeur, hauteur);
  x.globalCompositeOperation = 'source-over';
}
