/**
 * The living light of style A (« A, la lumière » for the dark theme, « L'encre » for the
 * light one): one plan line that holds, and a crowd of lines that leaves it and falls away, drawn again at each image.
 *
 * Two modes: 'lumiere' adds light on a dark floor ; 'encre' lays a blue ink on a light floor, the bead keeps the light.
 * The glows are never a blur of the whole surface (the first prototype blurred it four times at each image): the lines
 * are halved down to small images (each a 2 by 2 average of the previous, so a thin line never falls between two
 * samples) and those are stretched back. No canvas filter is needed, so a Safari without `ctx.filter` draws the same.
 * The far lines are only ever seen blurred: they are drawn on an image half as wide, each keeping one whole pixel
 * (thinner, they streaked in WebKit) with its light scaled down to match.
 * Measured on the prototype (processor only, phone at 3 points per pixel): 311 ms an image before, 87 after.
 */

export type ModeLumiere = 'lumiere' | 'encre';

export type ReglagesLumiere = {
  /** How many lines in the crowd. */
  readonly lignes: number;
  /** Height of the plan line, a share of the height. */
  readonly horizon: number;
  /** How far the crowd falls at the right edge, a share of the height. */
  readonly chute: number;
  /** Where the bead sits on the plan line, a share of the width. */
  readonly perle: number;
  /** Strength of the light behind the sheaf, 0 for none. */
  readonly halo: number;
};

export const REGLAGES_LUMIERE: ReglagesLumiere = {
  lignes: 96,
  horizon: 0.34,
  chute: 0.5,
  perle: 0.26,
  halo: 1,
};

/** The bead of a plate before any step: near the left edge, inside the opaque part of its mask. */
export const PERLE_DEPART = 0.14;

/**
 * Where the bead sits on the poster of a module: at the step he reached, one equal share per step done, from near the
 * left edge (nothing done) to near the right one (all done) ; a count out of range never leaves the drawing.
 */
export function perleDesEtapes({ faites, total }: { faites: number; total: number }): number {
  const part = total > 0 ? Math.min(Math.max(faites, 0), total) / total : 0;
  return PERLE_DEPART + 0.72 * part;
}

type Rvb = readonly [number, number, number];
type Palette = { readonly ame: Rvb; readonly teinte: Rvb; readonly fond: Rvb; readonly coeur: Rvb };

export const PALETTES_LUMIERE: Readonly<Record<ModeLumiere, Palette>> = {
  lumiere: {
    ame: [226, 238, 255],
    teinte: [72, 140, 255],
    fond: [30, 52, 160],
    coeur: [255, 255, 255],
  },
  encre: { ame: [34, 62, 142], teinte: [37, 99, 235], fond: [150, 176, 232], coeur: [22, 64, 190] },
};

/** Halvings kept: a half ... a 128th of the size. */
export const NIVEAUX_LUMIERE = 7;
/** The far image is this many times narrower than the canvas. */
export const LOIN_LUMIERE = 2;
/** Above two points per pixel the eye gains nothing on these lines, and a phone paints a lot more. */
export const DENSITE_MAX_LUMIERE = 2;

/** The images the drawing works on, made once by the caller (a canvas each). */
export type ToilesLumiere = {
  readonly net: HTMLCanvasElement;
  readonly loin: HTMLCanvasElement;
  readonly chaineNet: readonly HTMLCanvasElement[];
  readonly chaineLoin: readonly HTMLCanvasElement[];
};

export function creerToilesLumiere(creer: () => HTMLCanvasElement): ToilesLumiere {
  const chaine = () => Array.from({ length: NIVEAUX_LUMIERE }, creer);
  return { net: creer(), loin: creer(), chaineNet: chaine(), chaineLoin: chaine() };
}

/** Sizes every image for a canvas of `l` by `h` points at `densite` pixels per point. */
export function dimensionnerLumiere(
  toiles: ToilesLumiere,
  l: number,
  h: number,
  densite: number,
): void {
  const poser = (c: HTMLCanvasElement, f: number) => {
    const w = Math.max(1, Math.ceil((l * densite) / f));
    const hh = Math.max(1, Math.ceil((h * densite) / f));
    if (c.width !== w) c.width = w;
    if (c.height !== hh) c.height = hh;
  };
  poser(toiles.net, 1);
  poser(toiles.loin, LOIN_LUMIERE);
  toiles.chaineNet.forEach((c, i) => poser(c, Math.pow(2, i + 1)));
  toiles.chaineLoin.forEach((c, i) => poser(c, LOIN_LUMIERE * Math.pow(2, i + 1)));
}

/** The halving whose step matches a blur radius given in points (a halving chain spreads about its own step). */
export function niveauLumiere(rayon: number, densite: number): number {
  const n = Math.round(Math.log2(Math.max(1, rayon * densite))) - 1;
  return Math.max(0, Math.min(NIVEAUX_LUMIERE - 1, n));
}

const lisse = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const melange = (a: Rvb, b: Rvb, t: number): Rvb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const rgba = (c: Rvb, a: number) =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a.toFixed(3)})`;

/** The plan line, a share of the height at `x` (a share of the width) and time `t` in seconds. */
export function planLumiere(r: ReglagesLumiere, x: number, t: number): number {
  return r.horizon + 0.011 * Math.sin(x * 5.2 + t * 0.35) + 0.007 * Math.sin(x * 11 - t * 0.22);
}

/** Line `u` of the crowd (0 nearest the plan, 1 the farthest), a share of the height. */
export function fouleLumiere(r: ReglagesLumiere, x: number, u: number, t: number): number {
  const d = lisse(0, 0.9, x);
  const chute = r.chute * Math.pow(d, 1.7) * (0.12 + 0.88 * Math.pow(u, 0.9));
  const onde =
    0.02 * Math.sin(x * (5.5 + 5 * u) + t * (0.22 + 0.3 * u) + u * 9) * d +
    0.011 * Math.sin(x * 16 - t * 0.38 + u * 23) * d * d;
  const gerbe = (u - 0.3) * 0.085 * (1 - d) * (1 - d);
  return planLumiere(r, x, t) + chute + onde + gerbe;
}

/** The places of the lines in the crowd: unevenly spaced, since evenly spaced lines draw a moire. */
export function rangsLumiere(n: number): readonly number[] {
  const rangs: number[] = [];
  let graine = 7;
  for (let i = 0; i < n; i++) {
    graine = (graine * 16807) % 2147483647;
    const u = Math.pow((i + 0.5 + (graine / 2147483647 - 0.5) * 0.7) / n, 1.12);
    rangs.push(Math.min(0.999, Math.max(0.001, u)));
  }
  return rangs;
}

const POINTS = 120;

/**
 * Draws one image of the light on `x`, a canvas of `l` by `h` points at `densite` pixels per point (the images of
 * `toiles` sized for it by `dimensionnerLumiere`), at time `t` in seconds.
 */
export function dessinerLumiere(
  x: CanvasRenderingContext2D,
  toiles: ToilesLumiere,
  l: number,
  h: number,
  densite: number,
  mode: ModeLumiere,
  r: ReglagesLumiere,
  t: number,
): void {
  const encre = mode === 'encre';
  const pal = PALETTES_LUMIERE[mode];
  const nx = toiles.net.getContext('2d');
  const lx = toiles.loin.getContext('2d');
  if (!nx || !lx) return;
  const echelleLoin = densite / LOIN_LUMIERE;
  for (const [c, s] of [
    [nx, densite],
    [lx, echelleLoin],
  ] as const) {
    c.setTransform(s, 0, 0, s, 0, 0);
    c.clearRect(0, 0, l, h);
    c.globalCompositeOperation = encre ? 'multiply' : 'lighter';
    c.globalAlpha = 1;
    c.lineCap = 'round';
    c.lineJoin = 'round';
  }
  // on the far image a line keeps one whole pixel ; its light is scaled down to match
  const minLoin = LOIN_LUMIERE / densite;
  const tracer = (
    c: CanvasRenderingContext2D,
    fy: (v: number) => number,
    largeur: number,
    style: CanvasGradient,
    min: number,
  ) => {
    c.beginPath();
    for (let i = 0; i <= POINTS; i++) {
      const v = -0.02 + 1.04 * (i / POINTS);
      const px = v * l;
      const py = fy(v) * h;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.lineWidth = Math.max(largeur, min);
    c.strokeStyle = style;
    c.globalAlpha = largeur < min ? largeur / min : 1;
    c.stroke();
    c.globalAlpha = 1;
  };

  for (const u of rangsLumiere(r.lignes)) {
    const pres = u < 0.4;
    const cible = pres ? nx : lx;
    const coul =
      u < 0.3
        ? melange(pal.ame, pal.teinte, u / 0.3)
        : melange(pal.teinte, pal.fond, (u - 0.3) / 0.7);
    const force = (pres ? 0.3 - 0.22 * u : 0.46 - 0.3 * u) * (encre ? 1.55 : 1);
    const fin = 0.98 - 0.5 * u;
    const g = cible.createLinearGradient(0, 0, l, 0);
    g.addColorStop(0, rgba(coul, 0));
    g.addColorStop(0.1, rgba(coul, force * 0.3));
    g.addColorStop(Math.max(0.2, fin * 0.55), rgba(coul, force));
    g.addColorStop(Math.min(0.99, fin), rgba(coul, 0));
    g.addColorStop(1, rgba(coul, 0));
    tracer(cible, (v) => fouleLumiere(r, v, u, t), 1.15 - 0.55 * u, g, pres ? 0 : minLoin);
  }
  // the plan line, twice: a blue body and a core (white on the dark floor, deep blue on the light one)
  const corps = nx.createLinearGradient(0, 0, l, 0);
  corps.addColorStop(0, rgba(pal.teinte, 0));
  corps.addColorStop(0.05, rgba(pal.teinte, 0.85));
  corps.addColorStop(0.9, rgba(pal.teinte, 0.7));
  corps.addColorStop(1, rgba(pal.teinte, 0));
  tracer(nx, (v) => planLumiere(r, v, t), 2.6, corps, 0);
  const coeur = nx.createLinearGradient(0, 0, l, 0);
  coeur.addColorStop(0, rgba(pal.coeur, 0));
  coeur.addColorStop(0.06, rgba(pal.coeur, 0.95));
  coeur.addColorStop(0.86, rgba(pal.coeur, 0.8));
  coeur.addColorStop(1, rgba(pal.coeur, 0));
  tracer(nx, (v) => planLumiere(r, v, t), encre ? 0.9 : 1.1, coeur, 0);

  reduire(toiles.net, toiles.chaineNet);
  reduire(toiles.loin, toiles.chaineLoin);

  x.setTransform(densite, 0, 0, densite, 0, 0);
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 1;
  x.clearRect(0, 0, l, h);
  const px = r.perle * l;
  const py = planLumiere(r, r.perle, t) * h;
  // the light behind the sheaf ; on the light floor the light is whiter than the page
  if (r.halo > 0) {
    const cx = l * 0.3;
    const cy = h * (r.horizon + 0.06);
    const a = x.createRadialGradient(cx, cy, 0, cx, cy, Math.max(l, h) * 0.75);
    if (encre) {
      a.addColorStop(0, `rgba(255,255,255,${(0.95 * r.halo).toFixed(3)})`);
      a.addColorStop(0.5, `rgba(255,255,255,${(0.35 * r.halo).toFixed(3)})`);
      a.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
      a.addColorStop(0, rgba(pal.teinte, 0.2 * r.halo));
      a.addColorStop(0.45, rgba(pal.fond, 0.08 * r.halo));
      a.addColorStop(1, 'rgba(0,0,0,0)');
    }
    x.fillStyle = a;
    x.fillRect(0, 0, l, h);
  }
  x.globalCompositeOperation = encre ? 'source-over' : 'lighter';
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'low';
  const etirer = (c: HTMLCanvasElement | undefined, alpha: number) => {
    if (!c) return;
    x.globalAlpha = alpha;
    x.drawImage(c, 0, 0, x.canvas.width, x.canvas.height);
  };
  // far lines: out of focus (a wide glow from a small image, a soft copy from the far image itself) ; the far chain
  // starts one halving lower, and its wide glow is taken one step finer than the near one: what the boards he saw used
  etirer(toiles.chaineLoin[Math.max(0, niveauLumiere(30, densite) - 2)], encre ? 0.2 : 0.95);
  etirer(toiles.loin, encre ? 0.75 : 0.9);
  // near lines: two glow radii, then sharp
  etirer(toiles.chaineNet[niveauLumiere(34, densite)], encre ? 0.16 : 0.85);
  etirer(toiles.chaineNet[niveauLumiere(7, densite)], encre ? 0.3 : 0.7);
  etirer(toiles.net, 1);
  x.globalAlpha = 1;
  x.setTransform(densite, 0, 0, densite, 0, 0);
  // the bead: where you are, with a thin streak of light
  const trait: Rvb = encre ? [37, 99, 235] : [200, 225, 255];
  const st = x.createLinearGradient(px - 150, 0, px + 150, 0);
  st.addColorStop(0, rgba(trait, 0));
  st.addColorStop(0.5, rgba(trait, 0.5));
  st.addColorStop(1, rgba(trait, 0));
  x.fillStyle = st;
  x.fillRect(px - 150, py - 0.6, 300, 1.2);
  const halo = x.createRadialGradient(px, py, 0, px, py, 46);
  if (encre) {
    halo.addColorStop(0, 'rgba(255,255,255,0.95)');
    halo.addColorStop(0.3, rgba(pal.teinte, 0.16));
    halo.addColorStop(1, 'rgba(37,99,235,0)');
  } else {
    halo.addColorStop(0, 'rgba(190,218,255,0.75)');
    halo.addColorStop(0.25, rgba(pal.teinte, 0.34));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
  }
  x.fillStyle = halo;
  x.beginPath();
  x.arc(px, py, 46, 0, Math.PI * 2);
  x.fill();
  x.globalCompositeOperation = 'source-over';
  x.fillStyle = '#fff';
  x.beginPath();
  x.arc(px, py, 3.4, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = encre ? 'rgba(37,99,235,0.9)' : 'rgba(255,255,255,0.55)';
  x.lineWidth = encre ? 1.6 : 1;
  x.beginPath();
  x.arc(px, py, encre ? 5.2 : 8.5, 0, Math.PI * 2);
  x.stroke();
}

/** Each level is the previous one halved (a 2 by 2 average: 'medium', since Safari skips pixels at 'low'). */
function reduire(source: HTMLCanvasElement, niveaux: readonly HTMLCanvasElement[]): void {
  let avant = source;
  for (const c of niveaux) {
    const x = c.getContext('2d');
    if (!x) return;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'copy';
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'medium';
    x.drawImage(avant, 0, 0, c.width, c.height);
    avant = c;
  }
}
