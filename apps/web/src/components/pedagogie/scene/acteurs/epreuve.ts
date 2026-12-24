import type { Certitude } from '@/lib/pedagogie/etats';
import type { Ohlc, PriseVue, VueDeLInstant } from '@/lib/pedagogie/epreuve/vue';

/**
 * The image of the exam: one stretch of water at night. Its lamps go out, each answer lays a string on it, the strings become
 * one horizon, a real morning rises over it candle by candle, and the badge comes up where the sun would.
 *
 * Pure drawing: it knows neither the clock nor the page. `S`, every value of the image ; the rest, what he has the right to
 * see. Everything is drawn above the horizon first (`net`), then the water gives it back, slice by slice.
 */
export interface Place {
  readonly l: number;
  readonly h: number;
  readonly gauche: number;
  readonly droite: number;
  readonly haut: number;
  /** Where the words begin. */
  readonly bas: number;
  /** One pixel of the drawing, grown with the screen. */
  readonly e: number;
  /** What stays free at the right, where the names stand: no candle ever comes there. */
  readonly marge: number;
}
export const ETAT_NEUF = {
  hor: 0.66, eau: 1, nappe: 0, aube: 0, lampes: 0, fils: 0, unis: 0, marche: 0, avis: 0, doute: 1, pente: 0, ligne: 0, stop: 0, heure: 0, prix: 0,
  tenue: 0, badge: 0, leve: 0, mue: 0, autre: 0, lumiere: 0, x0: -1, x1: 34, y0: 0, y1: 1000, vLigne: 0, vStop: 0, vHeure: 16, ouvert: 0,
}; // prettier-ignore
export type Etat = typeof ETAT_NEUF;
export interface BougieVue {
  o: number;
  h: number;
  l: number;
  c: number;
  /** From 0 to 1, how much of it is drawn. */
  e: number;
}
export interface Donnees {
  bougies: BougieVue[];
  prises: readonly PriseVue[];
  instant: VueDeLInstant | null;
  certitudes: readonly (Certitude | null)[];
  rayons: readonly Ohlc[];
  acquis: readonly boolean[];
  gagne: boolean;
}
type Rvb = readonly [number, number, number];
interface Teintes {
  readonly clair: boolean;
  readonly trait: Rvb;
  readonly bleu: Rvb;
  readonly vif: Rvb;
  readonly eau: Rvb;
}
const NUIT: Teintes = { clair: false, trait: [245, 245, 247], bleu: [150, 192, 255], vif: [59, 130, 246], eau: [150, 185, 255] }; // prettier-ignore
const JOUR: Teintes = { clair: true, trait: [29, 29, 31], bleu: [37, 99, 235], vif: [37, 99, 235], eau: [37, 99, 235] }; // prettier-ignore

const borne = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mel = (a: number, b: number, x: number) => a + (b - a) * x;
const rgba = (c: Rvb, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a < 0.002 ? 0 : a.toFixed(3)})`;
const hasard = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Nine o'clock stands after the 32 candles he has seen. */
export const NEUF = 32;
const EVENTAIL = [-1, -0.72, -0.4, 0, 0.4, 0.72, 1];
const LAMPES = [
  [0.13, 0.62, 0.8],
  [0.31, 0.33, 0.86],
  [0.5, 0.12, 1],
  [0.7, 0.42, 0.86],
  [0.87, 0.68, 0.8],
] as const;
const TREMBLE: Record<Certitude, number> = { devine: 6, plutot: 2.6, certain: 0 };
const BLEU: Record<Certitude, number> = { devine: 0.25, plutot: 0.55, certain: 0.85 };

export interface Repere {
  readonly horizon: () => number;
  readonly x: (i: number) => number;
  readonly y: (p: number) => number;
  readonly prixA: (y: number) => number;
  readonly rangA: (x: number) => number;
  readonly haut: () => number;
  readonly pied: () => number;
}
/** Where a price and a quarter of an hour stand, by the state of the image and the place it has. */
export function repere(S: Etat, p: () => Place): Repere {
  const horizon = () => p().haut + (p().bas - p().haut) * S.hor;
  const pied = () => Math.min(horizon() - 10 * p().e, p().bas - 14 * p().e);
  // The hour stands over the drawing, never on the line that says where it comes from.
  const haut = () => p().haut + 24 * p().e;
  const large = () => p().droite - p().marge - p().gauche;
  return {
    horizon,
    pied,
    haut,
    x: (i) => p().gauche + ((i - S.x0) / (S.x1 - S.x0)) * large(),
    y: (v) => pied() - ((v - S.y0) / (S.y1 - S.y0)) * (pied() - haut()),
    prixA: (y) => S.y0 + ((pied() - y) / (pied() - haut())) * (S.y1 - S.y0),
    rangA: (x) => S.x0 + ((x - p().gauche) / large()) * (S.x1 - S.x0),
  };
}

type Ctx = CanvasRenderingContext2D;
function trait(g: Ctx, x0: number, y0: number, x1: number, y1: number, c: string, l: number, points: number[] = []) {
  g.beginPath();
  g.setLineDash(points);
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.strokeStyle = c;
  g.lineWidth = l;
  g.stroke();
  g.setLineDash([]);
} // prettier-ignore
function rond(g: Ctx, x: number, y: number, r: number, plein: string | null, bord?: string, l = 2) {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  if (plein) {
    g.fillStyle = plein;
    g.fill();
  }
  if (!bord) return;
  g.strokeStyle = bord;
  g.lineWidth = l;
  g.stroke();
}
function lueur(g: Ctx, T: Teintes, x: number, y: number, r: number, a: number) {
  if (a < 0.01) return;
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  const crans = T.clair ? [[0, 0.36], [0.35, 0.12], [1, 0]] : [[0, 0.85], [0.2, 0.42], [0.55, 0.12], [1, 0]]; // prettier-ignore
  crans.forEach(([o, v], i) =>
    q.addColorStop(o!, rgba(i || T.clair ? T.vif : [190, 215, 255], v! * a)),
  );
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
/** A line that holds: its light under it. */
function tenu(g: Ctx, T: Teintes, x0: number, y: number, x1: number, a: number) {
  for (const [l, o] of [[18, 0.05], [10, 0.1], [4.5, 0.24]] as const) trait(g, x0, y, x1, y, rgba(T.vif, o * a), l); // prettier-ignore
  trait(g, x0, y, x1, y, rgba(T.bleu, a), 2);
}

/** One image, whole. `t`: the time in seconds, still when nothing should move ; `finesse`: 0 to 2, what a slow device leaves out. */
export function peindre(
  ctx: Ctx,
  net: Ctx,
  o: { S: Etat; p: Place; d: Donnees; t: number; clair: boolean; dpr: number; finesse: number },
): void {
  const { S, p, d, t, dpr, finesse } = o;
  const T = o.clair ? JOUR : NUIT;
  const r = repere(S, () => p);
  const yH = r.horizon();
  for (const g of [ctx, net]) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, p.l, p.h);
  }
  // The light behind the horizon: it comes up with the hours.
  if (S.eau > 0.01) {
    const rayon = Math.max(p.l * 0.62, 300);
    const a = (0.12 + 0.88 * S.aube) * S.eau;
    net.save();
    net.beginPath();
    net.rect(0, 0, p.l, yH);
    net.clip();
    net.translate((p.gauche + p.droite) / 2, yH);
    net.scale(1, 0.42 + 0.2 * S.aube);
    const q = net.createRadialGradient(0, 0, 0, 0, 0, rayon);
    q.addColorStop(0, rgba(T.vif, (T.clair ? 0.22 : 0.5) * a));
    q.addColorStop(0.35, rgba(T.vif, (T.clair ? 0.1 : 0.19) * a));
    q.addColorStop(1, rgba(T.vif, 0));
    net.fillStyle = q;
    net.fillRect(-rayon, -rayon, rayon * 2, rayon);
    net.restore();
  }
  if (S.lampes > 0.01) lampes(net, T, S, p, yH);
  if (S.marche > 0.01) {
    marche(net, T, S, p, d, r, t);
    if (S.autre > 0.01) saPrise(net, T, S, p, d, r);
  }
  if (S.badge > 0.01) badge(net, T, S, p, d, yH, t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(net.canvas, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  eau(ctx, net, T, S, p, yH, t, dpr, finesse);
  nappe(ctx, T, S, p, yH, t, finesse);
  if (S.eau > 0.01) {
    const q = ctx.createLinearGradient(0, 0, p.l, 0);
    const a = (0.16 + 0.5 * S.aube) * S.eau;
    q.addColorStop(0, rgba(T.bleu, a * 0.25));
    q.addColorStop(0.5, rgba(T.bleu, a));
    q.addColorStop(1, rgba(T.bleu, a * 0.25));
    ctx.fillStyle = q;
    ctx.fillRect(0, yH - 0.6, p.l, 1.2);
  }
  if (S.fils > 0.01) fils(ctx, T, S, p, d, yH, t);
}

function lampes(g: Ctx, T: Teintes, S: Etat, p: Place, yH: number) {
  LAMPES.forEach(([x, y, r], i) => {
    // They go out one after the other, the middle one last.
    const o = borne(S.lampes * 1.6 - [0.1, 0.35, 0.6, 0.45, 0.2][i]!);
    if (o < 0.01) return;
    const px = mel(p.gauche, p.droite, x);
    const py = mel(p.haut, yH - 40 * p.e, y);
    trait(g, px, py + 8, px, yH, rgba(T.trait, 0.1 + 0.16 * o), 1);
    lueur(g, T, px, py, 60 * p.e * r, o);
    rond(g, px, py, 4.6 * p.e * r, T.clair ? '#2563eb' : '#fff');
  });
}

function eau(
  ctx: Ctx,
  net: Ctx,
  T: Teintes,
  S: Etat,
  p: Place,
  yH: number,
  t: number,
  dpr: number,
  finesse: number,
) {
  const a = S.eau;
  // The water goes on under the words, down to the foot of the screen, and dies there.
  const H = Math.max(0, mel(p.bas + 22 * p.e, p.h, S.fils > 0.01 ? 1 : 0.35) - yH);
  if (a < 0.01 || H < 14) return;
  const n = finesse ? 12 : 26;
  for (let k = 0; k < n; k++) {
    const y0 = H * (k / n) ** 1.25;
    const y1 = H * ((k + 1) / n) ** 1.25;
    const s0 = yH - y1 * 1.55;
    if (s0 < 0) break;
    const dx = Math.sin(t * 1.1 + k * 1.3) * (1 + k * 0.22) + Math.sin(t * 0.7 + k * 0.5) * 1.4;
    ctx.globalAlpha = a * (T.clair ? 0.34 : 0.62) * (1 - k / n) ** 1.2;
    ctx.save();
    ctx.translate(dx, yH + y1);
    ctx.scale(1, -1);
    ctx.drawImage(net.canvas, 0, s0 * dpr, net.canvas.width, Math.max(1, (y1 - y0) * 1.55 * dpr), 0, 0, p.l, y1 - y0 - 0.4); // prettier-ignore
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  const reflets = finesse ? 80 : Math.round(170 * Math.min(2, Math.max(1, p.l / 900)));
  for (let k = 0; k < reflets; k++) {
    const u = hasard(k);
    const y = yH + 2 + (H - 4) * u ** 1.6;
    const x = ((hasard(k + 500) * 1.2 + t * 0.004 * (hasard(k + 80) - 0.5)) % 1.2) * p.l - p.l * 0.1; // prettier-ignore
    const l = (5 + 26 * hasard(k + 900)) * (0.35 + u) * p.e;
    const q = 0.1 + 0.07 * Math.sin(t * 0.8 + k) + S.aube * 0.3 * Math.exp(-(((x + l / 2 - (p.gauche + p.droite) / 2) / (p.l * 0.22)) ** 2)); // prettier-ignore
    trait(ctx, x, y, x + l, y, rgba(T.eau, a * q * (1 - u * 0.75)), 1.1 + u * 0.7);
  }
}

/** What the drawing has between the horizon and the first word ; and whether that is room enough to show anything in it. */
const place = (p: Place, yH: number) => ({
  fond: Math.max(24 * p.e, p.bas - yH - 6 * p.e),
  // No room over the words (a phone, a long question): the light and the strings wait, they never cross what he reads.
  la: borne((p.bas - p.haut) / (60 * p.e) - 1.2),
});

/** The light laid on the water, from the first question: it widens as it comes to him, and every glint of it lives. */
function nappe(g: Ctx, T: Teintes, S: Etat, p: Place, yH: number, t: number, finesse: number) {
  const { fond, la } = place(p, yH);
  const a = S.nappe * S.eau * la;
  if (a < 0.01) return;
  const cx = (p.gauche + p.droite) / 2;
  const rayon = Math.max(p.l * 0.56, 260);
  g.save();
  g.beginPath();
  g.rect(0, yH, p.l, fond);
  g.clip();
  g.translate(cx, yH);
  g.scale(1, fond / rayon);
  const q = g.createRadialGradient(0, 0, 0, 0, 0, rayon);
  q.addColorStop(0, rgba(T.vif, (T.clair ? 0.2 : 0.46) * a));
  q.addColorStop(0.45, rgba(T.vif, (T.clair ? 0.08 : 0.17) * a));
  q.addColorStop(1, rgba(T.vif, 0));
  g.fillStyle = q;
  g.fillRect(-rayon * 2, 0, rayon * 4, rayon);
  g.restore();
  const n = finesse ? 150 : Math.round(330 * borne(p.l / 900, 0.6, 1.5));
  for (let k = 0; k < n; k++) {
    // Many far away, few near him, and none cut by the first word: they go out before it.
    const loin = hasard(k + 1300) ** 1.55;
    // Two glints out of three on the road of the light, the third anywhere: the sides of the lake are water too.
    const route = k % 3 > 0;
    const v = hasard(k + 1700) + hasard(k + 2100) + hasard(k + 2500) - 1.5;
    const large = route ? p.l * (0.035 + 0.2 * loin) : p.l * 0.62;
    const x = cx + v * large + Math.sin(t * 0.5 + k) * 3 * loin;
    const l = (3 + 26 * loin) * (0.35 + hasard(k + 2900)) * p.e;
    const vit = 0.5 + 0.5 * Math.sin(t * (0.7 + hasard(k + 3300)) + k * 2.1);
    const o = a * (route ? 0.2 + 0.62 * vit : 0.08 + 0.2 * vit) * (1 - 0.5 * loin) * borne((1 - loin) * 5) * (T.clair ? 0.6 : 1); // prettier-ignore
    const y = yH + 1.5 + (fond - 4) * loin;
    trait(g, x - l / 2, y, x + l / 2, y, rgba(route && vit > 0.7 && !T.clair ? [214, 229, 255] : T.eau, o), (0.8 + 1.5 * loin) * p.e); // prettier-ignore
  }
}

/**
 * His answers lie on the water. Each string leaves from the light of the horizon and comes to him, wider apart as they come:
 * one perspective, never the lines of a page. Straight when he is sure, trembling when he doubts, barely there while it
 * waits ; then all of them are one horizon (`unis`).
 */
function fils(g: Ctx, T: Teintes, S: Etat, p: Place, d: Donnees, yH: number, t: number) {
  const n = d.certitudes.length;
  const lieu = place(p, yH);
  const la = Math.max(S.unis, lieu.la);
  const [cx, bas] = [(p.gauche + p.droite) / 2, yH + lieu.fond];
  d.certitudes.forEach((c, i) => {
    const x1 = cx + (i - (n - 1) / 2) * p.l * 0.2;
    const [vx, vy] = [x1 - cx, bas - yH];
    const long = Math.hypot(vx, vy);
    const o = S.fils * la * (c ? mel(0.95, i ? 0.25 : 0.9, S.unis) : 0.34 * (1 - S.unis));
    if (o < 0.01) return;
    const amp = c ? TREMBLE[c] * 2.4 * (1 - S.unis) * p.e : 0;
    // A string that still waits hangs loose, and the swell carries it.
    const mou = c ? 0 : 7 * p.e;
    /** The point of the string at `u`, `f` aside. */
    const en = (u: number, f: number): readonly [number, number] => {
      const e = f + mou * u * Math.sin(u * 5 + i * 1.9 + t * 0.35);
      return [
        mel(cx + vx * u - (vy / long) * e, u * p.l, S.unis),
        mel(yH + vy * u + (vx / long) * e, yH + f, S.unis),
      ];
    };
    const b = c ? mel(BLEU[c], 1, S.unis) : 0;
    const col: Rvb = [0, 1, 2].map((k) => Math.round(mel(T.trait[k]!, T.bleu[k]!, b))) as never;
    // It is born in the light, and dies before the first word.
    const encre = (v: number, teinte: Rvb = col) => {
      const q = g.createLinearGradient(...en(0, 0), ...en(1, 0));
      for (const [ou, x] of [[0, 0], [0.12, 0.5], [0.4, 1], [0.8, 1], [1, 0]] as const) q.addColorStop(ou, rgba(teinte, v * mel(x, 1, S.unis))); // prettier-ignore
      return q;
    };
    if (b > 0.5)
      for (const [l, v] of [[12, 0.09], [5, 0.22]] as const) {
        g.beginPath();
        g.moveTo(...en(0, 0));
        g.lineTo(...en(1, 0));
        g.strokeStyle = encre(v * b * b * o, T.vif);
        g.lineWidth = l * p.e;
        g.stroke();
      } // prettier-ignore
    if (amp > 0.3)
      for (let e = 0; e < 7; e++) {
        if (e === 3) continue;
        const f = EVENTAIL[e]! * (0.86 + 0.14 * Math.sin(t * 1.7 + e + i)) * amp;
        g.beginPath();
        for (let k = 0; k <= 40; k++)
          g.lineTo(...en(k / 40, f * Math.sin(Math.PI * (k / 40) ** 1.3)));
        g.strokeStyle = encre(o * 0.42);
        g.lineWidth = 0.9 * p.e;
        g.stroke();
      }
    // The string itself, thin where it is born, wider where he stands.
    const epais = (u: number) => mel(mel(0.25, c ? 1.25 : 0.7, u), 0.65, S.unis) * p.e;
    g.beginPath();
    for (let k = 0; k <= 40; k++) g.lineTo(...en(k / 40, epais(k / 40)));
    for (let k = 40; k >= 0; k--) g.lineTo(...en(k / 40, -epais(k / 40)));
    g.fillStyle = encre(o);
    g.fill();
  });
}

function bougies(g: Ctx, T: Teintes, S: Etat, d: Donnees, r: Repere, a: number, p: Place) {
  const w = Math.max(2, (r.x(1) - r.x(0)) * 0.64);
  const plein = (haut: string, bas: string) => {
    const q = g.createLinearGradient(0, r.haut(), 0, r.pied());
    q.addColorStop(0, haut);
    q.addColorStop(1, bas);
    return q;
  };
  const [hausse, baisse] = [plein('#1fcfaf', '#0a8a75'), plein('#ff5f6b', '#d0283a')];
  d.bougies.forEach((b, i) => {
    const x = r.x(i);
    if (b.e < 0.01 || x < p.gauche - w * 2 || x > p.l + 10) return;
    const monte = b.c >= b.o;
    const m = (b.o + b.c) / 2;
    const y = (v: number) => r.y(m + (v - m) * b.e);
    // Past the light he holds, the candles are only a memory.
    const passe = S.autre > 0.5 && i + 0.5 > S.lumiere ? 0.13 : 1;
    g.globalAlpha = a * b.e * passe * (S.x0 > 0 ? borne((x - p.gauche + 14) / 46) : 1);
    trait(g, x, y(b.h), x, y(b.l), monte ? '#12ab91' : '#ee4152', Math.max(1.2, w * 0.13));
    const h = y(Math.max(b.o, b.c));
    g.beginPath();
    g.roundRect(x - w / 2, h, w, Math.max(1.6, y(Math.min(b.o, b.c)) - h), Math.min(2.4, w / 5));
    g.fillStyle = monte ? hausse : baisse;
    g.fill();
  });
  g.globalAlpha = 1;
  void T;
}

function marche(g: Ctx, T: Teintes, S: Etat, p: Place, d: Donnees, r: Repere, t: number) {
  const o = S.marche;
  const finX = p.droite - p.marge + 6 * p.e;
  const L = r.y(S.vLigne);
  if (S.autre < 0.5 && S.ligne > 0.01) {
    // The window: from now to his hour, at his line. That is where his plan lets him act.
    const a = S.ligne * o;
    const x0 = r.x(NEUF - 0.5);
    const xH = r.x(NEUF - 0.5 + S.vHeure);
    const ici = r.x(Math.max(NEUF, d.bougies.length) - 0.5);
    const xb = S.heure > 0.5 ? Math.min(xH, finX) : finX;
    const h = 46 * p.e;
    if (S.heure > 0.01 && xH > ici && S.ouvert > 0.01) {
      const q = g.createLinearGradient(0, L - h, 0, L + h);
      q.addColorStop(0, rgba(T.vif, 0));
      q.addColorStop(0.5, rgba(T.vif, (T.clair ? 0.2 : 0.34) * a * S.heure * S.ouvert));
      q.addColorStop(1, rgba(T.vif, 0));
      g.fillStyle = q;
      g.fillRect(ici, L - h, xH - ici, h * 2);
    }
    trait(g, x0, r.haut() - 2, x0, r.pied(), rgba(T.trait, 0.16 * a), 1);
    trait(g, x0, L, xb, L, rgba(T.bleu, a * 0.9), 2);
    if (S.tenue > 0.01) tenu(g, T, mel(x0, 0, S.tenue), L, mel(xb, finX, S.tenue), S.tenue);
    if (S.stop > 0.01) trait(g, x0, r.y(S.vStop), xb, r.y(S.vStop), rgba(T.trait, 0.62 * S.stop * o), 1.4, [6, 5]); // prettier-ignore
    if (S.heure > 0.01) trait(g, xH, r.haut() - 2, xH, r.pied(), rgba(T.trait, 0.34 * S.heure * o), 1.2, [2, 6]); // prettier-ignore
  }
  bougies(g, T, S, d, r, o * (1 - 0.55 * S.tenue), p);
  if (S.autre < 0.5)
    for (const x of d.prises) {
      const xe = r.x(NEUF + x.k);
      const [ye, yStop] = [r.y(x.entree), r.y(x.stop)];
      const xs = x.sortie ? r.x(NEUF + x.sortie.k - (x.sortie.raison === 'stop' ? 0 : 1)) : r.x(d.bougies.length - 1); // prettier-ignore
      const ys = x.sortie ? r.y(x.sortie.prix) : r.y(d.bougies.at(-1)?.c ?? x.entree);
      g.fillStyle = rgba(T.trait, 0.07 * o);
      g.fillRect(xe, Math.min(ye, yStop), Math.max(0, xs - xe), Math.abs(ye - yStop));
      trait(g, xe, ye, xs, ye, rgba(T.trait, 0.9 * o), 1.6);
      if (!x.sortie && Math.abs(x.stop - S.vStop) > 1) trait(g, xe, yStop, finX, yStop, rgba(T.trait, 0.62 * o), 1.4, [6, 5]); // prettier-ignore
      rond(g, xe, ye, 5 * p.e, T.clair ? '#fff' : '#000', rgba(T.trait, o), 2.2);
      if (x.sortie) rond(g, xs, ys, 4.5 * p.e, rgba(T.trait, o));
    }
  const b = d.bougies.at(-1);
  if (b && S.prix > 0.01) {
    const [x, y] = [r.x(d.bougies.length - 1), r.y(b.c)];
    const a = S.prix * o * b.e;
    lueur(g, T, x, y, (30 + 3 * Math.sin(t * 1.1)) * p.e, a * 0.9);
    rond(g, x, y, 4.2 * p.e, T.clair ? '#2563eb' : '#fff');
  }
  if (S.avis > 0.01) avis(g, T, S, p, d, r, t);
}

/** What he says of the market, laid on it: straight if he is sure, trembling if he is not. */
function avis(g: Ctx, T: Teintes, S: Etat, p: Place, d: Donnees, r: Repere, t: number) {
  const vues = d.bougies.slice(0, NEUF);
  // Laid on the bodies: one long wick would throw the line far from the candles he speaks of.
  const h = Math.max(...vues.map((b) => Math.max(b.o, b.c)));
  const l = Math.min(...vues.map((b) => Math.min(b.o, b.c)));
  const pas = (h - l) * 0.36 * S.pente;
  for (let e = 0; e < 7; e++) {
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const u = (i / 60) * S.avis;
      const vague = (1 - Math.abs(S.pente)) * Math.sin(u * Math.PI * 4) * (h - l) * 0.16;
      const f = EVENTAIL[e]! * S.doute ** 1.4 * 26 * p.e * Math.sin(Math.PI * u);
      g.lineTo(
        r.x(u * (NEUF - 1)),
        r.y((h + l) / 2 + pas * (2 * u - 1) + vague) + f * (0.86 + 0.14 * Math.sin(t * 1.7 + e)),
      );
    }
    const seul = S.doute < 0.02;
    g.strokeStyle = rgba(T.bleu, S.avis * S.marche * (e === 3 ? 1 : seul ? 0 : 0.42));
    g.lineWidth = (e === 3 ? 2.4 : 1.1) * p.e;
    g.stroke();
  }
}

/** The trade of another one, already over: his plan of 9 h, his entry, the stop that took him out, and the light to go back. */
function saPrise(g: Ctx, T: Teintes, S: Etat, p: Place, d: Donnees, r: Repere) {
  const i = d.instant;
  if (!i) return;
  const a = S.autre * S.marche;
  const finX = p.droite - p.marge + 6 * p.e;
  const [xe, xs] = [r.x(i.entreeA - 0.5), r.x(i.sortieA)];
  const [ye, ys] = [r.y(i.entree), r.y(i.stop)];
  const voit = S.lumiere >= i.sortieA + 0.5 ? 1 : 0.35;
  trait(g, p.gauche, r.y(i.ligne), finX, r.y(i.ligne), rgba(T.bleu, 0.9 * a), 2);
  g.fillStyle = rgba(T.trait, 0.09 * a * voit);
  g.fillRect(xe, Math.min(ye, ys), xs - xe, Math.abs(ys - ye));
  trait(g, xe, ye, finX, ye, rgba(T.trait, 0.5 * a), 1.4);
  trait(g, xe, ys, finX, ys, rgba(T.trait, 0.62 * a), 1.4, [6, 5]);
  rond(g, xe, ye, 5.5 * p.e, T.clair ? '#fff' : '#000', rgba(T.trait, a), 2.4);
  if (S.ouvert < 0.01) return;
  const x = r.x(S.lumiere - 0.5);
  const q = g.createLinearGradient(x - 60 * p.e, 0, x + 60 * p.e, 0);
  q.addColorStop(0, rgba(T.vif, 0));
  q.addColorStop(0.5, rgba(T.vif, (T.clair ? 0.2 : 0.36) * a * S.ouvert));
  q.addColorStop(1, rgba(T.vif, 0));
  g.fillStyle = q;
  g.fillRect(x - 60 * p.e, r.haut(), 120 * p.e, r.pied() - r.haut());
  trait(g, x, r.haut(), x, r.pied() + 6, rgba(T.bleu, a * S.ouvert), 2);
  const b = d.bougies[borne(Math.floor(S.lumiere) - 1, 0, d.bougies.length - 1)];
  if (!b) return;
  lueur(g, T, x, r.y(b.c), 34 * p.e, a * S.ouvert);
  rond(g, x, r.y(b.c), 5 * p.e, T.clair ? '#2563eb' : '#fff');
}

/**
 * The badge: a ring ; sixteen rays, the sixteen candles of HIS morning ; one strand per objective, which meet in one point,
 * him, and leave as one line. Not won yet, the ring stands half risen, the strands he has already alight.
 */
function badge(g: Ctx, T: Teintes, S: Etat, p: Place, d: Donnees, yH: number, t: number) {
  const a = S.badge;
  const m = S.mue;
  const R = Math.min((p.droite - p.gauche) * 0.27, (yH - p.haut) * 0.36);
  const cx = (p.gauche + p.droite) / 2;
  const cy = mel(yH + R * 1.3, yH - R * 1.42, S.leve);
  const n = Math.max(1, d.acquis.length);
  const part = d.acquis.filter(Boolean).length / n;
  g.save();
  g.beginPath();
  g.rect(0, 0, p.l, yH);
  g.clip();
  lueur(g, T, cx, cy, R * 2.5, a * (0.18 + 0.3 * S.leve * part));
  const hi = Math.max(1, ...d.rayons.map((b) => b[1]));
  const lo = Math.min(0, ...d.rayons.map((b) => b[2]));
  d.rayons.forEach((b, k) => {
    const u = borne(m * 1.7 - (k / 16) * 0.7);
    if (u < 0.01) return;
    const th = -Math.PI / 2 + ((k + 0.5) / 16) * Math.PI * 2;
    const loin = (v: number) => mel(R * 1.09, R * (1.12 + (0.3 * (v - lo)) / (hi - lo)), u);
    const vers = (q: number) => [cx + Math.cos(th) * q, cy + Math.sin(th) * q] as const;
    const [x0, y0] = vers(R * 1.09);
    const [x1, y1] = vers(loin(b[3]));
    const [x2, y2] = vers(loin(b[1]));
    g.lineCap = 'round';
    trait(g, x0, y0, x2, y2, rgba(T.bleu, a * u * 0.4), 1);
    trait(g, x0, y0, x1, y1, rgba(T.vif, a * u * 0.3), Math.max(6, R * 0.1));
    trait(g, x0, y0, x1, y1, rgba(T.clair ? T.vif : [214, 229, 255], a * u), Math.max(1.8, R * 0.026)); // prettier-ignore
    g.lineCap = 'butt';
  });
  for (const [l, o] of [[12, 0.06], [6, 0.14], [1.8, 0.95]] as const) {
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.strokeStyle = rgba(l < 3 ? T.bleu : T.vif, a * o * (l < 3 || d.gagne ? 1 : 0.4));
    g.lineWidth = l;
    g.stroke();
  } // prettier-ignore
  if (!T.clair) g.globalCompositeOperation = 'lighter';
  d.acquis.forEach((ok, i) => {
    const u = borne(m * 1.9 - i * 0.16);
    if (u < 0.01) return;
    for (let f = 0; f < 16; f++) {
      const v = (f - 7.5) / 7.5;
      const th = Math.PI + (i - (n - 1) / 2) * (2.8 / n) + v * 0.19;
      const [x0, y0] = [Math.cos(th) * R, Math.sin(th) * R];
      const bout = (ok ? 1 : 0.42 + 0.1 * hasard(i * 20 + f)) * u;
      g.beginPath();
      for (let k = 0; k <= 34; k++) {
        const s = (k / 34) * bout;
        const q = 1 - s;
        const x = q ** 3 * x0 + 3 * q * q * s * x0 * 0.42 + 3 * q * s * s * -R * 0.34;
        const y = q ** 3 * y0 + 3 * q * q * s * y0 * 0.98 + 3 * q * s * s * v * R * 0.012;
        const tremble = (ok ? 0.6 : 3.2) * Math.sin(t * 1.1 + f * 0.6 + i) * Math.sin(Math.PI * s);
        g.lineTo(cx + x, cy + y + tremble);
      }
      g.strokeStyle = rgba(ok ? T.bleu : T.vif, a * (ok ? 0.5 : 0.26));
      g.lineWidth = 1;
      g.stroke();
    }
  });
  g.globalCompositeOperation = 'source-over';
  const z = d.gagne ? borne((m - 0.62) / 0.38) : 0;
  if (z > 0.01) tenu(g, T, cx, cy, cx + R * z, a);
  lueur(g, T, cx, cy, R * 0.5, a * z);
  if (z > 0.3) rond(g, cx, cy, Math.max(4.5, R * 0.05), T.clair ? '#2563eb' : '#fff');
  else rond(g, cx, cy, Math.max(4.5, R * 0.05), T.clair ? '#f5f5f7' : '#000', rgba(T.bleu, a), 1.8);
  g.restore();
}
