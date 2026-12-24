import {
  LOIN_LUMIERE,
  PALETTES_LUMIERE,
  rangsLumiere,
  type ToilesLumiere,
} from '@/lib/pedagogie/gravure/lumiere';

/**
 * The line of light of the formation home, and what shines on it: one plan line that holds, a crowd that leaves it, a bead
 * where he is. Near, it carries the steps of his module ; from far it stands up and carries the seven modules: the same
 * line, turned (`th`), never a second drawing. The palette, the places of the crowd and the halved images are those of the
 * living light (gravure/lumiere.ts) ; what is new here is that the line may stand anywhere and point anywhere.
 */
export interface EtatDeLigne {
  /** Its origin, its length, its angle. */
  ox: number;
  oy: number;
  L: number;
  th: number;
  /** How far the crowd falls from it. */
  chute: number;
  /** 0 near (his module), 1 far (the seven). */
  z: number;
  /** How much of it is lit, from his bead outwards: 0 at night, 1 whole. */
  jour: number;
  /** The strength of the crowd. */
  foule: number;
  /** Where he is, a share of the length. */
  perle: number;
  /** How close it is looked at: thicker, brighter. */
  pres: number;
}

type Rvb = readonly [number, number, number];
const TOUR = Math.PI * 2;
export const mele = (a: number, b: number, x: number) => a + (b - a) * x;
export const borne = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lisse = (a: number, b: number, v: number) => {
  const t = borne((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: Rvb, b: Rvb, t: number): Rvb => [
  mele(a[0], b[0], t),
  mele(a[1], b[1], t),
  mele(a[2], b[2], t),
];
const encre = (c: Rvb, a: number) =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a < 0.002 ? 0 : a.toFixed(3)})`;
/** A number drawn once for each grain: the same sky at every visit. */
const hasard = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const palette = (clair: boolean) => PALETTES_LUMIERE[clair ? 'encre' : 'lumiere'];
const solDe = (clair: boolean) => (clair ? '#f5f5f7' : '#000');
const pleinDe = (clair: boolean) => (clair ? '#2563eb' : '#fff');
const videDe = (clair: boolean) => (clair ? 'rgba(90,104,140,.75)' : 'rgba(176,190,222,.72)');

/** The unit of its breath: a wide screen breathes wider. */
const unite = (S: EtatDeLigne, large: boolean) => (large ? 520 : 380) * (1 + 0.45 * S.pres);
/** The plan line at `a`, across its own direction, at time `t` in seconds. */
export const planDe = (S: EtatDeLigne, large: boolean, a: number, t: number) =>
  unite(S, large) *
  (0.011 * Math.sin(a * 5.2 + t * 0.35) + 0.007 * Math.sin(a * 11 - t * 0.22)) *
  (1 - S.z * 0.55);
/** The line `u` of the crowd, 0 the nearest, 1 the farthest. */
const fouleDe = (S: EtatDeLigne, large: boolean, a: number, u: number, t: number) => {
  const d = lisse(0, 0.9, a);
  return (
    planDe(S, large, a, t) +
    S.chute * d ** 1.7 * (0.12 + 0.88 * u ** 0.9) +
    unite(S, large) *
      ((0.02 * Math.sin(a * (5.5 + 5 * u) + t * (0.22 + 0.3 * u) + u * 9) +
        0.011 * Math.sin(a * 16 - t * 0.38 + u * 23) * d) *
        d +
        (u - 0.3) * 0.085 * (1 - d) ** 2)
  );
};
/** A place of the stage: `a` along the line, `v` across it. */
export const lieuDe = (S: EtatDeLigne, a: number, v: number): readonly [number, number] => {
  const c = Math.cos(S.th);
  const s = Math.sin(S.th);
  return [S.ox + c * a * S.L - s * v, S.oy + s * a * S.L + c * v];
};
export const surLaLigne = (S: EtatDeLigne, large: boolean, a: number, t: number) =>
  lieuDe(S, a, planDe(S, large, a, t));
/** What is lit at `a`: the light comes from his bead and spreads. */
export const eveilDe = (S: EtatDeLigne, a: number) =>
  lisse(0, 0.4, S.jour * 1.75 - Math.abs(a - S.perle));

/** How many lines leave the plan: all of them, then what a slow phone keeps, then what the slowest does. */
export const LIGNES = [92, 44, 22] as const;
const RANGS = LIGNES.map((n) => rangsLumiere(n));
/** Fewer lines, each a little brighter: the sheaf keeps its light. */
const PART = [1, 1.5, 2.1] as const;
const POINTS = 64;

export interface Page {
  readonly l: number;
  readonly h: number;
  readonly densite: number;
  readonly clair: boolean;
  readonly large: boolean;
  /** The brake: 1, fewer lines ; 2, fewer still and no glow around them, the points and the bead keep theirs. */
  readonly cran: 0 | 1 | 2;
}

/** The light itself, on `x`: the heavy part, drawn again only when the line moves or breathes. */
export function peindreLaLumiere(
  x: CanvasRenderingContext2D,
  toiles: ToilesLumiere,
  S: EtatDeLigne,
  t: number,
  { l, h, densite, clair, large, cran }: Page,
): void {
  const nx = toiles.net.getContext('2d');
  const lx = toiles.loin.getContext('2d');
  if (!nx || !lx) return;
  const pal = palette(clair);
  for (const [c, e] of [
    [nx, densite],
    [lx, densite / LOIN_LUMIERE],
  ] as const) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(e, 0, 0, e, 0, 0);
    c.globalCompositeOperation = clair ? 'multiply' : 'lighter';
    c.lineCap = c.lineJoin = 'round';
  }
  const [x0, y0] = lieuDe(S, 0, 0);
  const [x1, y1] = lieuDe(S, 1, 0);
  const trace = (
    c: CanvasRenderingContext2D,
    f: (a: number) => number,
    largeur: number,
    couleur: Rvb,
    force: (a: number) => number,
    min = 0,
  ) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (let k = 0; k <= 14; k++) {
      const a = k / 14;
      g.addColorStop(a, encre(couleur, force(a) * eveilDe(S, a)));
    }
    c.beginPath();
    for (let i = 0; i <= POINTS; i++) {
      const a = -0.02 + (1.04 * i) / POINTS;
      const [px, py] = lieuDe(S, a, f(a));
      if (i) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.strokeStyle = g;
    c.lineWidth = Math.max(largeur, min);
    c.globalAlpha = largeur < min ? largeur / min : 1;
    c.stroke();
    c.globalAlpha = 1;
  };
  const nu = cran === 2;
  const part = PART[cran];
  for (const u of RANGS[cran]!) {
    const pres = u < 0.4;
    const couleur =
      u < 0.3 ? mix(pal.ame, pal.teinte, u / 0.3) : mix(pal.teinte, pal.fond, (u - 0.3) / 0.7);
    const force = (pres ? 0.3 - 0.22 * u : 0.46 - 0.3 * u) * (clair ? 1.55 : 1) * S.foule * part;
    const fin = 0.98 - 0.5 * u;
    const m = Math.max(0.2, fin * 0.55);
    trace(
      pres || nu ? nx : lx,
      (a) => fouleDe(S, large, a, u, t),
      (1.15 - 0.55 * u) * (1 + 0.7 * S.pres * (1 - u)),
      couleur,
      (a) =>
        force *
        (a < 0.1
          ? a * 3
          : a < m
            ? mele(0.3, 1, (a - 0.1) / (m - 0.1))
            : borne((fin - a) / (fin - m))),
      pres || nu ? 0 : LOIN_LUMIERE / densite,
    );
  }
  const tenu = (a: number) => lisse(-0.01, 0.07, a) * (1 - lisse(0.84, 1, a) * (1 - S.z * 0.8));
  const plan = (a: number) => planDe(S, large, a, t);
  trace(nx, plan, 2.6 + 1.2 * S.pres, pal.teinte, (a) => 0.8 * tenu(a));
  trace(nx, plan, (clair ? 0.9 : 1.15) + 0.5 * S.pres, pal.coeur, (a) => 0.92 * tenu(a));

  if (!nu) {
    reduire(toiles.net, toiles.chaineNet);
    reduire(toiles.loin, toiles.chaineLoin);
  }
  x.setTransform(densite, 0, 0, densite, 0, 0);
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 1;
  x.clearRect(0, 0, l, h);
  const [cx, cy] = lieuDe(S, 0.34, 26);
  const halo = x.createRadialGradient(cx, cy, 0, cx, cy, Math.max(l, h) * 0.72);
  if (clair) {
    halo.addColorStop(0, `rgba(255,255,255,${(0.95 * S.jour).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    halo.addColorStop(0, encre(pal.teinte, 0.19 * S.jour));
    halo.addColorStop(0.45, encre(pal.fond, 0.1 * S.jour));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
  }
  x.fillStyle = halo;
  x.fillRect(0, 0, l, h);
  x.globalCompositeOperation = clair ? 'source-over' : 'lighter';
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'medium';
  const etire = (c: HTMLCanvasElement | undefined, a: number) => {
    if (!c) return;
    x.globalAlpha = a;
    x.drawImage(c, 0, 0, l, h);
  };
  if (!nu) {
    etire(toiles.chaineLoin[1], clair ? 0.2 : 0.95);
    etire(toiles.loin, clair ? 0.75 : 0.9);
    etire(toiles.chaineNet[4], clair ? 0.16 : 0.85);
    etire(toiles.chaineNet[2], clair ? 0.3 : 0.7);
  }
  etire(toiles.net, 1);
  x.globalAlpha = 1;
  // Grains of light, slow, on the lines that leave.
  for (let i = 0; i < 34; i++) {
    const u = 0.04 + 0.8 * hasard(i * 7);
    const a = (hasard(i * 3 + 1) + t * (0.006 + 0.012 * hasard(i))) % 1;
    const [px, py] = lieuDe(S, a, fouleDe(S, large, a, u, t));
    const v =
      Math.sin(Math.PI * a) ** 1.4 * eveilDe(S, a) * S.foule * (0.35 + 0.65 * hasard(i * 11));
    x.fillStyle = encre(
      clair ? pal.teinte : mix([235, 243, 255], pal.teinte, u),
      v * (clair ? 0.5 : 0.85),
    );
    x.beginPath();
    x.arc(px, py, (0.7 + 1.1 * hasard(i * 5)) * (1 + 0.5 * S.pres), 0, TOUR);
    x.fill();
  }
  x.globalCompositeOperation = 'source-over';
}

/** Each image is half the one before (« medium »: Safari skips pixels at « low »). */
function reduire(source: HTMLCanvasElement, niveaux: readonly HTMLCanvasElement[]): void {
  let avant = source;
  for (const c of niveaux.slice(0, 5)) {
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

/* ---- What stands on the line, light to draw: his bead, the points, their glow ---- */

export function lueur(
  x: CanvasRenderingContext2D,
  clair: boolean,
  px: number,
  py: number,
  r: number,
  a: number,
): void {
  if (a < 0.01) return;
  const { teinte } = palette(clair);
  const g = x.createRadialGradient(px, py, 0, px, py, r);
  if (clair) {
    g.addColorStop(0, `rgba(255,255,255,${(0.95 * a).toFixed(3)})`);
    g.addColorStop(0.3, encre(teinte, 0.16 * a));
    g.addColorStop(1, encre(teinte, 0));
  } else {
    g.addColorStop(0, encre([190, 218, 255], 0.75 * a));
    g.addColorStop(0.25, encre(teinte, 0.34 * a));
    g.addColorStop(1, 'rgba(0,0,60,0)');
  }
  x.globalCompositeOperation = clair ? 'source-over' : 'lighter';
  x.fillStyle = g;
  x.beginPath();
  x.arc(px, py, r, 0, TOUR);
  x.fill();
  x.globalCompositeOperation = 'source-over';
}

export function rond(
  x: CanvasRenderingContext2D,
  px: number,
  py: number,
  r: number,
  { plein, trait, epais = 1.5 }: { plein?: string; trait?: string; epais?: number },
  a: number,
): void {
  if (a < 0.01) return;
  x.globalAlpha = Math.min(1, a);
  x.beginPath();
  x.arc(px, py, r, 0, TOUR);
  if (plein) {
    x.fillStyle = plein;
    x.fill();
  }
  if (trait) {
    x.strokeStyle = trait;
    x.lineWidth = epais;
    x.stroke();
  }
  x.globalAlpha = 1;
}

/** Passed: full and lit. Not reached: hollow, never dimmed to nothing, never a lock. */
export function point(
  x: CanvasRenderingContext2D,
  clair: boolean,
  px: number,
  py: number,
  { fait, petit = false }: { fait: boolean; petit?: boolean },
  a: number,
): void {
  if (fait) {
    lueur(x, clair, px, py, petit ? 15 : 24, a * 0.8);
    rond(x, px, py, petit ? 2.6 : 4, { plein: pleinDe(clair) }, a);
  } else
    rond(
      x,
      px,
      py,
      petit ? 2.7 : 5.2,
      { plein: solDe(clair), trait: videDe(clair), epais: petit ? 1.2 : 1.5 },
      a,
    );
}

/** The ring around what his finger holds. */
export const anneau = (
  x: CanvasRenderingContext2D,
  clair: boolean,
  px: number,
  py: number,
  a: number,
) => rond(x, px, py, 17, { trait: clair ? 'rgba(37,99,235,.7)' : 'rgba(138,184,255,.85)' }, a);

/** What comes back to him: a point already passed, lit again. `b` breathes from 0 to 1. */
export function rallume(
  x: CanvasRenderingContext2D,
  clair: boolean,
  px: number,
  py: number,
  b: number,
  a: number,
): void {
  lueur(x, clair, px, py, 34 + 8 * b, a);
  rond(x, px, py, 7 + 2 * b, { trait: clair ? '#2563eb' : '#8ab8ff', epais: 1.4 }, a * 0.9);
}

/** Where he is. */
export function perle(
  x: CanvasRenderingContext2D,
  S: EtatDeLigne,
  { clair, large }: Pick<Page, 'clair' | 'large'>,
  px: number,
  py: number,
  a: number,
  souffle: number,
): void {
  if (a < 0.01) return;
  const { teinte } = palette(clair);
  lueur(x, clair, px, py, (large ? 74 : 56) * (1 + 0.07 * souffle) * (1 + 0.5 * S.pres), a);
  const e = 130 - 96 * S.z;
  const c = Math.cos(S.th) * e;
  const s = Math.sin(S.th) * e;
  const g = x.createLinearGradient(px - c, py - s, px + c, py + s);
  g.addColorStop(0, encre(teinte, 0));
  g.addColorStop(0.5, encre(clair ? teinte : [200, 225, 255], 0.55 * a));
  g.addColorStop(1, encre(teinte, 0));
  x.strokeStyle = g;
  x.lineWidth = 1.2;
  x.beginPath();
  x.moveTo(px - c, py - s);
  x.lineTo(px + c, py + s);
  x.stroke();
  rond(
    x,
    px,
    py,
    clair ? 6 : 4.6,
    { plein: '#fff', ...(clair ? { trait: 'rgba(37,99,235,.95)' } : {}), epais: 2 },
    a,
  );
  rond(
    x,
    px,
    py,
    10.5,
    { trait: clair ? 'rgba(37,99,235,.4)' : 'rgba(255,255,255,.5)', epais: 1 },
    a,
  );
}

/* ---- « Avant de commencer »: who reads, then what the app would note ---- */

/** One light above, on him alone: the lines of the others stay outside it. */
export function faisceau(
  x: CanvasRenderingContext2D,
  clair: boolean,
  [ex, ey]: readonly [number, number],
  [px, py]: readonly [number, number],
  a: number,
): void {
  if (a < 0.01) return;
  const { teinte } = palette(clair);
  const g = x.createLinearGradient(ex, ey, px, py);
  g.addColorStop(0, encre(teinte, 0.5 * a));
  g.addColorStop(1, encre(teinte, 0.06 * a));
  const d = Math.hypot(px - ex, py - ey) || 1;
  const nx = -(py - ey) / d;
  const ny = (px - ex) / d;
  x.globalCompositeOperation = clair ? 'source-over' : 'lighter';
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(ex, ey);
  x.lineTo(px + nx * 22, py + ny * 22);
  x.arc(px, py, 22, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
  x.closePath();
  x.fill();
  x.globalCompositeOperation = 'source-over';
  lueur(x, clair, ex, ey, 34, a);
  rond(x, ex, ey, 4, { plein: pleinDe(clair) }, a);
}

/**
 * The trace of a reading: the same time between two dots, so what he does is seen. Fast, they spread ; he comes back, they
 * cross ; he is stuck, they pile up. `[along the line, across it, beside it]`.
 */
export const TRACE: readonly (readonly [number, number, number])[] = (() => {
  const p: [number, number, number][] = [];
  const va = (a: number, b: number, n: number) => {
    for (let i = 0; i < n; i++) p.push([mele(a, b, i / n), 0, 0]);
  };
  va(0.06, 0.34, 6);
  va(0.34, 0.5, 7);
  for (let i = 0; i < 10; i++)
    p.push([mele(0.5, 0.37, i / 10), -58 * Math.sin((Math.PI * i) / 10), 0]);
  va(0.37, 0.72, 11);
  for (let i = 0; i < 20; i++) {
    const r = 3 + 12 * Math.sqrt(hasard(i * 3));
    p.push([0.74, r * Math.sin(i * 2.4), r * Math.cos(i * 2.4)]);
  }
  va(0.76, 0.92, 6);
  return p;
})();
export function traceDeLecture(q: number): readonly [number, number, number] {
  const i = borne(q) * (TRACE.length - 1);
  const k = Math.floor(i);
  const A = TRACE[k]!;
  const B = TRACE[Math.min(TRACE.length - 1, k + 1)]!;
  return [mele(A[0], B[0], i - k), mele(A[1], B[1], i - k), mele(A[2], B[2], i - k)];
}

export function pointsDeLaTrace(
  x: CanvasRenderingContext2D,
  clair: boolean,
  lieu: (a: number, v: number) => readonly [number, number],
  avancee: number,
  a: number,
): void {
  if (a < 0.01) return;
  const n = TRACE.length;
  TRACE.forEach(([le, au, cote], k) => {
    if (k / n > avancee) return;
    const [px, py] = lieu(le, au);
    const f = a * lisse(0, 0.02, avancee - k / n + 0.004);
    rond(x, px + cote, py, 2.3, { plein: clair ? '#2563eb' : '#dbe8ff' }, f * 0.95);
    if (k % 2 === 0) lueur(x, clair, px + cote, py, 9, f * 0.4);
  });
}
