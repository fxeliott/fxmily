import { PALETTES_LUMIERE, type ModeLumiere } from './lumiere';

/**
 * The light of « Dire non »: the plan line of style A runs from gate to gate and stops on the first that is shut. One
 * image per call, no state: the component owns the clock. Two modes, as the light of the screens (lumiere.ts):
 * 'lumiere' adds light on the dark floor, 'encre' lays a blue ink on the light one.
 */

/** Where gate `i` of `n` stands, a share of the width: the same number places its name in the page. */
export const placePorte = (i: number, n: number): number => 0.11 + (0.8 * i) / Math.max(1, n - 1);
/** Where the light waits before he chooses: on screen, before the first gate. */
const ATTENTE = 0.05;
/** The plan line, a share of the height. */
const AXE = 0.5;
const FOULE = 56;

export type CoursePortes = {
  readonly portes: number;
  /** The gate that is shut ; null when the light crosses them all. */
  readonly arret: number | null;
  /** 0 where the light waits, 1 at the end of its run. */
  readonly avance: number;
};

const lisse = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function dessinerPortes(
  x: CanvasRenderingContext2D,
  l: number,
  h: number,
  densite: number,
  mode: ModeLumiere,
  { portes, arret, avance }: CoursePortes,
): void {
  const encre = mode === 'encre';
  const { ame, teinte, coeur } = PALETTES_LUMIERE[mode];
  const rgba = (c: readonly [number, number, number], a: number) =>
    `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
  x.setTransform(densite, 0, 0, densite, 0, 0);
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 1;
  x.clearRect(0, 0, l, h);
  x.lineCap = 'round';

  const fin = arret === null ? 1.06 : placePorte(arret, portes);
  const tete = (ATTENTE + (fin - ATTENTE) * avance) * l;
  const y = (px: number) =>
    h * (AXE + 0.011 * Math.sin((px / l) * 8.2) + 0.007 * Math.sin((px / l) * 19));
  const chemin = (fy: (px: number) => number) => {
    x.beginPath();
    for (let px = -6; px < tete; px += 5) x.lineTo(px, fy(px));
    x.lineTo(tete, fy(tete));
  };
  const trait = (largeur: number, force: number, c: readonly [number, number, number]) => {
    chemin(y);
    const g = x.createLinearGradient(0, 0, Math.max(1, tete), 0);
    g.addColorStop(0, rgba(c, force * 0.3));
    g.addColorStop(1, rgba(c, force));
    x.strokeStyle = g;
    x.lineWidth = largeur;
    x.stroke();
  };

  if (!encre) x.globalCompositeOperation = 'lighter';
  // the crowd that leaves the plan behind the head
  for (let k = 0; k < FOULE; k += 1) {
    const u = (k + 0.5) / FOULE;
    chemin((px) => {
      const d = lisse(0, 1, (tete - px) / (0.55 * l));
      return (
        y(px) +
        h * (0.07 + 0.3 * Math.pow(u, 1.15)) * Math.pow(d, 1.5) +
        2.4 * Math.sin((px / l) * 17 + u * 9) * d
      );
    });
    const g = x.createLinearGradient(Math.max(0, tete - 0.85 * l), 0, Math.max(1, tete), 0);
    g.addColorStop(0, rgba(teinte, 0));
    g.addColorStop(0.55, rgba(teinte, 0.3 * (1 - 0.66 * u)));
    g.addColorStop(1, rgba(ame, 0.32 * (1 - 0.9 * u)));
    x.strokeStyle = g;
    x.lineWidth = 0.7;
    x.stroke();
  }
  trait(20, encre ? 0.04 : 0.05, teinte);
  trait(8, encre ? 0.08 : 0.12, teinte);
  trait(3, 0.45, teinte);
  trait(1.4, 1, coeur);

  // the bead, and the light that gathers where it is stopped
  const heurt = arret === null ? 0 : lisse(0.93, 1, avance);
  const ty = y(tete);
  const rayon = 50 + 34 * heurt;
  const halo = x.createRadialGradient(tete, ty, 0, tete, ty, rayon);
  halo.addColorStop(0, rgba(encre ? teinte : ame, encre ? 0.26 + 0.1 * heurt : 0.5 + 0.2 * heurt));
  halo.addColorStop(0.35, rgba(teinte, encre ? 0.1 : 0.22 + 0.08 * heurt));
  halo.addColorStop(1, rgba(teinte, 0));
  x.fillStyle = halo;
  x.fillRect(tete - rayon, ty - rayon, 2 * rayon, 2 * rayon);
  x.globalCompositeOperation = 'source-over';
  x.fillStyle = '#fff';
  x.beginPath();
  x.arc(tete, ty, 3.6, 0, Math.PI * 2);
  x.fill();
  if (encre) {
    x.strokeStyle = rgba(teinte, 0.9);
    x.lineWidth = 1.6;
    x.stroke();
  }

  // the gates: two strokes and the way between them ; the one that says no closes as the light reaches it
  const neutre = encre ? ([60, 60, 67] as const) : ([255, 255, 255] as const);
  for (let i = 0; i < portes; i += 1) {
    const gx = placePorte(i, portes) * l;
    const ici = i === arret;
    const ferme = ici ? lisse(0.8, 0.95, avance) : 0;
    const passee = !ici && tete > gx + 2;
    const gy = y(gx);
    const ecart = 0.11 * h * (1 - ferme);
    const couleur = ferme > 0 ? coeur : passee ? teinte : neutre;
    const force = ici ? 0.34 + 0.66 * ferme : passee ? 0.7 : 0.34;
    for (const [a, b] of [
      [gy - 0.3 * h, gy - ecart],
      [gy + ecart, gy + 0.3 * h],
    ] as const) {
      const g = x.createLinearGradient(0, gy - 0.3 * h, 0, gy + 0.3 * h);
      g.addColorStop(0, rgba(couleur, 0));
      g.addColorStop(0.3, rgba(couleur, force));
      g.addColorStop(0.7, rgba(couleur, force));
      g.addColorStop(1, rgba(couleur, 0));
      x.strokeStyle = g;
      x.lineWidth = 1.2 + 1.4 * ferme;
      x.beginPath();
      x.moveTo(gx, a);
      x.lineTo(gx, b);
      x.stroke();
    }
  }
}
