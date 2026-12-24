import { aise, creerHorloge, doux, type Allure, type Horloge } from '../horloge';

/**
 * « Tes maîtrises »: one matter for the whole screen, 128 threads of light, sixteen for each of the eight families. A thread
 * holds when its tier is won and falls when it is not. The same threads make every view: eight strands that reach him,
 * one strand seen from near, the rope of the seven levels, three medals.
 *
 * Everything drawn comes from his stored gains and their day (`DonneesFils`). A medal says that it is won or not, never a
 * count: the page does not know his.
 */
export interface DonneesFils {
  /** For each family, when its first and its second tier were won, from 0 (before his first gain) to 1 (now) ; null, not yet. */
  readonly gains: readonly (readonly [number | null, number | null])[];
  /** The tier his next level asks of each family ; 0, none. */
  readonly vises: readonly (0 | 1 | 2)[];
  /** A family only his captures can win, for now. */
  readonly captures: readonly boolean[];
  /** The level he has, by its rank from 0 ; -1, none. */
  readonly niveau: number;
  /** When each level he has was won. */
  readonly niveaux: readonly number[];
  readonly badges: readonly boolean[];
}
export type VueFils =
  | { readonly quoi: 'niveau' | 'etape' | 'route' }
  | { readonly quoi: 'famille'; readonly i: number; readonly palier: number }
  | { readonly quoi: 'badges'; readonly i: number };
export interface SceneFils {
  readonly horloge: Horloge;
  readonly va: (vue: VueFils) => void;
  /** He goes back in time ; `ms`, how long the threads take to follow. */
  readonly temps: (t: number, ms?: number) => void;
  /** Said at each image the time moves. */
  readonly surTemps: { fn: ((t: number) => void) | null };
  readonly mesure: () => void;
  readonly fini: () => void;
}

/** Where the five tiers stand along a family, and where the course ends. */
export const PLACES = [0.14, 0.34, 0.58, 0.74, 0.9] as const;
export const FIN_DU_COURS = 0.46;
const TAU = Math.PI * 2;
const NF = 128;
/** The threads of the fourth medal: lit with the medals, nowhere else. */
const NM = 40;
const NT = NF + NM;
/** The first thread of each medal, in the order of the badges: so many badges have a figure here. */
export const MEDAILLES: readonly number[] = [0, 43, 85, NF];
const NP = 72;
const mel = (a: number, b: number, x: number) => a + (b - a) * x;
const borne = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lisse = (a: number, b: number, v: number) => {
  if (b - a < 1e-6) return v >= b ? 1 : 0;
  const t = borne((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const has = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const onde = (s: number, t: number, k: number) =>
  Math.sin(s * 5.2 + t * 0.6 + k) + 0.6 * Math.sin(s * 11 - t * 0.4 + k * 1.7);
/** How far a tier is won when the time stands at `tau`: it takes a little of the line to hold. */
export const tenu = (quand: number | null | undefined, tau: number): number =>
  quand === null || quand === undefined ? 0 : lisse(quand, Math.min(1, quand + 0.06), tau);

type Couleur = readonly [number, number, number];
const PALETTES = {
  clair: {
    ame: [30, 66, 170],
    teinte: [37, 99, 235],
    fond: [150, 172, 222],
    sol: '#f5f5f7',
    plein: '#2563eb',
    vide: '#5d6b8c',
    loin: '#8b92a6',
    anneau: '#2563eb',
  },
  sombre: {
    ame: [232, 241, 255],
    teinte: [72, 140, 255],
    fond: [44, 72, 170],
    sol: '#000000',
    plein: '#ffffff',
    vide: '#aab6d6',
    loin: '#6d748a',
    anneau: '#8ab8ff',
  },
} as const;
const mix = (a: Couleur, b: Couleur, t: number): Couleur => [
  mel(a[0], b[0], t),
  mel(a[1], b[1], t),
  mel(a[2], b[2], t),
];
const rgba = (c: Couleur, a: number) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a < 0.002 ? 0 : a.toFixed(3)})`;

interface Brins {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly a: Float32Array;
  readonly l: Float32Array;
  readonly c: Float32Array;
}
const brins = (): Brins => ({
  x: new Float32Array(NT * NP),
  y: new Float32Array(NT * NP),
  a: new Float32Array(NT * NP),
  l: new Float32Array(NT),
  c: new Float32Array(NT),
});

/** Between two of the small medals. */
export const ecartDesMedailles = (l: number): number => Math.min(l * 0.33, 190);
/**
 * PURE: where medal `b` of `n` stands when he looks at medal `f`: that one large, the others in one row under it, none on
 * another, `pied` left under each for its name.
 */
export function placeDeMedaille(
  b: number,
  f: number,
  n: number,
  c: { readonly g: number; readonly d: number; readonly h: number; readonly b: number },
  pied: number,
): readonly [x: number, y: number, r: number] {
  const [h, l, cx] = [c.b - c.h, c.d - c.g, (c.g + c.d) / 2];
  const r = Math.min(l * 0.13, h * 0.115);
  if (b === f) {
    // One small medal stands right under it: it never comes down to that one.
    const R = Math.min(l * 0.36, h * 0.335, (h * 0.98 - 2 * r - pied - 14) / 2);
    return [cx, c.h + R + h * 0.02, R];
  }
  const rang = (b > f ? b - 1 : b) - (n - 2) / 2;
  return [cx + rang * ecartDesMedailles(l), c.b - r - pied, r];
}

/** The light lives four seconds after each gesture, then it rests. */
const VIE_MS = 4000;
const elan = (x: number) => (x < 2600 ? x : x < VIE_MS ? x - (x - 2600) ** 2 / 2800 : 3300);

export function creerSceneFils(
  racine: HTMLElement,
  toile: HTMLCanvasElement,
  donnees: DonneesFils,
  calme: () => boolean,
): SceneFils | null {
  const ctx = toile.getContext('2d');
  const neuve = () => document.createElement('canvas');
  const net = neuve();
  const nx = net.getContext('2d');
  if (!ctx || !nx) return null;
  const flous = Array.from({ length: 5 }, neuve);
  const horloge = creerHorloge(calme);
  const surTemps: SceneFils['surTemps'] = { fn: null };
  const S = {
    tau: 1,
    bas: 0,
    w: 1,
    etape: 0,
    foyer: 1,
    jour: 0,
    choix: PLACES[0] as number,
    eclat: 0,
  };
  type Cle = keyof typeof S;
  const mene = (
    o: Partial<Record<Cle, number>>,
    ms = 1100,
    { retard = 0, ease = aise }: { retard?: number; ease?: Allure } = {},
  ) => {
    for (const [k, v] of Object.entries(o) as [Cle, number][]) {
      let de: number | null = null;
      horloge.vit(ms, (x) => (S[k] = mel((de ??= S[k]), v, x)), { ease, retard, cle: `m-${k}` });
    }
  };
  let vue: VueFils | null = null;
  let avant: VueFils['quoi'] | null = null;
  let [foyerDe, foyerA] = [0, 0];
  let [W, H, cote] = [1, 1, false];
  let [eveil, socle] = [0, 0];
  let sale = true;
  let densite = 2;
  const vivant = () => (calme() ? 3000 : socle + elan(horloge.temps() - eveil)) / 1000;
  const bouge = () => {
    socle = calme() ? 0 : socle + elan(horloge.temps() - eveil);
    eveil = horloge.temps();
  };
  const court = () => H < 640 && !cote;
  const famille = () => (vue?.quoi === 'famille' ? vue.i : 0);
  const rangs = () => donnees.gains.map(([a, b]) => tenu(a, S.tau) + tenu(b, S.tau));

  // ---- where things stand, for the threads and for the words -------------------------------------
  const cadre = () =>
    cote
      ? { g: W * 0.47, d: W - 48, h: H * 0.12, b: H * 0.9 }
      : { g: court() ? 18 : 22, d: W - (court() ? 18 : 22), h: court() ? 54 : 68, b: S.bas };
  const coude = () => (court() ? 0.67 : 0.57);
  const rangees = () => {
    const c = cadre();
    const pas = (c.b - c.h) / 8;
    return {
      ...c,
      pas,
      x0: cote ? c.g : 0,
      xn: cote ? W - 130 : W * 0.885,
      yn: c.h + pas * 4 + (court() ? 5 : 8),
      y: (i: number) => c.h + pas * (i + 0.5) + Math.min(16, pas * 0.24),
    };
  };
  const ligne = () => {
    const c = cadre();
    return c.h + (c.b - c.h) * (court() ? 0.46 : 0.42);
  };
  /** From the line of a family up to « Dans la formation »: the names of the tiers stand between. */
  const montant = () =>
    court() && W < 600 ? 74 : 104 * (cote ? Math.max(1, Math.min(1.9, W / 1180, H / 800)) : 1);
  const echelle = () => {
    const c = cadre();
    const plus = court() ? 0.75 : cote ? 0 : 0.3;
    const pas = (c.b - c.h) / (7 + plus);
    return {
      ...c,
      pas,
      x: cote ? c.g + 180 : court() ? 40 : 74,
      y: (n: number) => c.b - pas * (n + 0.5 + (n > 1 ? plus : 0)),
    };
  };
  /** The level that first asks this family: two at the first, four at the second, all of them at the third. */
  const niveauDe = (i: number) => (i < 2 ? 0 : i < 4 ? 1 : 2);
  const arrivee = (i: number) => {
    const L = echelle();
    const [m, n] = i < 4 ? [i % 2, 2] : [i - 4, 4];
    const x0 = cote ? L.g - 40 : -8;
    const y1 = L.y(niveauDe(i));
    const y0 = y1 + L.pas * (n === 2 ? 0.3 + 0.34 * m : 0.12 + 0.2 * m);
    return (s: number): readonly [number, number] => [mel(x0, L.x, s), mel(y0, y1, lisse(0, 1, s))];
  };
  /** Under a small medal, its name: one line, or two where three of them stand on a narrow phone (maitrises-scene.css). */
  const pied = () => (W < 420 ? 42 : court() ? 24 : 34);
  const medaille = (b: number) => {
    const c = cadre();
    const de = (f: number) => placeDeMedaille(b, f, donnees.badges.length, c, pied());
    const [A, B] = [de(foyerDe), de(foyerA)];
    return {
      x: mel(A[0], B[0], S.foyer),
      y: mel(A[1], B[1], S.foyer),
      r: mel(A[2], B[2], S.foyer),
      f: mel(b === foyerDe ? 1 : 0, b === foyerA ? 1 : 0, S.foyer),
    };
  };

  // ---- the threads -------------------------------------------------------------------------------
  const [vu, gele] = [brins(), brins()];
  const O = {
    x: new Float32Array(NP),
    y: new Float32Array(NP),
    a: new Float32Array(NP),
    l: 1,
    c: 0,
  };
  const FORMES: Record<VueFils['quoi'], (k: number, t: number, R: readonly number[]) => void> = {
    /* What is won holds and reaches him, what is not falls on the way. */
    niveau(k, t, R) {
      const L = rangees();
      const [i, u] = [k >> 4, ((k & 15) + 0.5) / 16];
      const r = R[i]!;
      const tient =
        u < 0.6
          ? lisse(u * 0.8, u * 0.8 + 0.5, r)
          : lisse(1 + (u - 0.6) * 1.2, 1.5 + (u - 0.6) * 1.2, r);
      const x1 = W + 12;
      const sn = (L.xn - L.x0) / (x1 - L.x0);
      const [y0, v] = [L.y(i), u - 0.5];
      const veut = donnees.vises[i] ? 1 : 0;
      const force = mel(1, veut ? 1.15 : donnees.captures[i] ? 0.8 : 0.1, S.etape);
      for (let n = 0; n < NP; n++) {
        const s = n / (NP - 1);
        const q = s / sn;
        const [b, f, bout] = [lisse(coude(), 1, q), lisse(0.04, 0.95, q), lisse(0, 0.05, s)];
        const rive = 1 - lisse(sn + (1 - sn) * 0.5, 1, s);
        const droit = mel(
          y0 + v * mel(8, 2.4, borne(r - 1)) + onde(s, t, i) * 0.7,
          L.yn + (i - 3.5) * mel(1.9, 1.15, r / 2) + v * 1.1,
          b,
        );
        const tombe =
          y0 + v * 4 + L.pas * (0.1 + 1.05 * has(k + 3)) * f ** 1.5 + onde(s, t, u * 6) * 1.6 * f;
        const at = (r < 1 ? 0.3 : mel(0.3, 0.72, r - 1)) * mel(1, 0.8, b * (1 - r / 2));
        const af = 0.23 * (1 - lisse(0.1 + 0.3 * has(k), 0.5 + 0.34 * has(k + 40), q));
        O.x[n] = mel(L.x0, x1, s);
        O.y[n] = mel(tombe, droit, tient);
        O.a[n] = mel(af, at * (cote ? rive : 1), tient) * (cote ? bout : 1) * force;
      }
      O.l = mel(0.8, 1.15, tient);
      O.c = mel(
        mel(0.8, mel(0.45, 0.12, borne(r - 1)) + u * 0.3, tient),
        0.8,
        S.etape * (1 - veut),
      );
    },
    etape: (k, t, R) => FORMES.niveau(k, t, R),
    /* From near: half of its threads climb to the line at the first tier, the others at the second. */
    famille(k, t, R) {
      const c = cadre();
      const x0 = cote ? c.g - 12 : 0;
      const [u, q, r] = [(((k * 37) % NF) + 0.5) / NF, has(k * 9), R[famille()]!];
      const yl = ligne();
      const fond = c.b - yl - (court() ? 8 : 20);
      const un = u < 0.5;
      const tient = un ? borne(r) : borne(r - 1);
      const d = PLACES[un ? 0 : 1] - 0.015 * q;
      const de = fond * mel(0.16, 1, un ? q : 0.25 + 0.75 * q);
      for (let n = 0; n < NP; n++) {
        const s = n / (NP - 1);
        const monte = 1 - lisse(un ? -0.16 : -0.04, d, s);
        const lache = lisse(r > 1.5 ? FIN_DU_COURS : PLACES[0] + 0.02, 1.05, s);
        const v = onde(s, t, u * 9);
        const oui =
          yl +
          (q - 0.5) * 2.6 +
          de * monte ** 1.25 +
          v * 2.4 * monte +
          fond * (r > 1.5 ? 0.3 : 0.8) * u * 2 * (un ? 1 : 0.55) * lache ** 1.5;
        const non =
          yl +
          12 +
          de * (1 - 0.62 * Math.sin(Math.PI * lisse(-0.1, un ? 0.62 : 0.84, s)) * (1 - q * 0.4)) +
          v * 3 +
          fond * 0.25 * lisse(0.3, 1, s) ** 2;
        const fin = 1 - lisse(0.5 + 0.3 * q, 0.78 + 0.22 * q, s);
        O.x[n] = mel(x0, W, s);
        O.y[n] = mel(non, oui, tient);
        O.a[n] =
          lisse(-0.02, 0.12, s) *
          mel(
            0.13 * fin,
            mel(mel(0.16, 0.3, 1 - monte), 0.1, lache) * mel(1, fin, lisse(0.05, 0.35, lache)),
            tient,
          );
      }
      O.l = mel(0.8, 1, tient);
      O.c = mel(0.78, 0.1 + 0.42 * q, tient);
    },
    /* The rope: each level takes in more families. */
    route(k, _t, R) {
      const L = echelle();
      const [i, u] = [k >> 4, ((k & 15) + 0.5) / 16];
      const tient = R[i]! > 0.5 && niveauDe(i) <= donnees.niveau;
      const A = arrivee(i);
      const haut = L.y(Math.max(0, donnees.niveau));
      for (let n = 0; n < NP; n++) {
        const s = n / (NP - 1);
        const [m, mont] = [borne(s / 0.55), borne((s - 0.55) / 0.45)];
        const [x, y] = A(tient ? m : m * 0.42);
        O.x[n] = tient
          ? x + (mont > 0 ? (i - 1.5) * 1.1 * lisse(0, 0.15, mont) : 0) + (u - 0.5) * mel(0.5, 1, m)
          : x;
        O.y[n] = tient ? mel(y + (u - 0.5) * mel(4.5, 1, m), haut, mont) : y + (u - 0.5) * 2.4;
        O.a[n] = tient
          ? mel(0.2, 0.34, m) * lisse(0, 0.16, s)
          : 0.1 * lisse(0, 0.1, s) * (1 - lisse(0.45, 0.55, s));
      }
      O.l = 1;
      O.c = tient ? 0.14 + u * 0.4 : 0.85;
    },
    /* Four medals: a rosace, three loops, blades in three groups, strands that meet in him and leave as one line. Won, the
       figure closes ; not yet, it stays open. */
    badges(k, t) {
      const b = MEDAILLES.findLastIndex((x) => k >= x);
      const m = k - MEDAILLES[b]!;
      const M = medaille(b);
      const g = donnees.badges[b] === true;
      const R = M.r;
      const T = calme() ? 0 : t * 0.012;
      for (let n = 0; n < NP; n++) {
        const s = n / (NP - 1);
        const p = s * TAU;
        let a: number;
        let q: number;
        let al = 1;
        if (b === 0 && m < 40) {
          const z = m % 20;
          const d = m < 20 ? 1 : 0.55;
          const h = g ? 1 : 0.34 + 0.42 * has(z * 7);
          const v = 1 - Math.abs(2 * s - 1);
          const lg = Math.sin(Math.PI * Math.min(1, v * 1.04) ** 0.9) * (1 - 0.3 * v);
          q = R * mel(0.2, h, v);
          a = ((z + 0.5 + (g ? 0 : (has(z) - 0.5) * 0.9)) / 20) * TAU - TAU / 4 + (s < 0.5 ? 1 : -1) * d * lg * 0.17 + T; // prettier-ignore
        } else if (b === 1 && m < 36) {
          const z = m / 35;
          const ph = (z - 0.5) * (g ? 0.62 : 1.5);
          const th = p * (g ? 1 : 0.8) + ph;
          q = R * (0.56 + 0.4 * Math.cos(3 * th)) * mel(0.4, 1, z ** 0.7);
          a = th - TAU / 4 - ph + T;
          al = g ? mel(0.55, 0.9, z) : 1 - lisse(0.7, 1, s) * 0.9;
        } else if (b === 2 && m < 30) {
          const z = m % 15;
          const bout = g ? 1 : 0.34 + 0.3 * has(z * 3);
          a = ((z + Math.floor(z / 5) * 0.9) / 17.7) * TAU - TAU / 4 + (m < 15 ? 0 : 0.06) + 1.75 * (s * bout) ** 1.1 + T; // prettier-ignore
          q = R * mel(1, 0.3, (s * bout) ** 0.85);
          al = g ? 1 : 1 - s;
        } else if (b === 2 && m < 36) {
          q = R * (0.29 + 0.01 * (m - 30));
          a = p * (g ? 1 : 0.93);
          al = 0.7;
        } else if (b === 3 && m < 35) {
          // The badge of the exam as he won it (scene/acteurs/epreuve.ts): one strand of threads for each objective.
          const v = ((m % 7) - 3) / 3;
          const th = Math.PI + (Math.floor(m / 7) - 2) * 0.56 + v * 0.19;
          const u = Math.min(1, s / 0.64) * (g ? 1 : 0.42 + 0.26 * has(m * 3));
          const w = 1 - u;
          const loin = g && m % 7 === 3 ? Math.max(0, (s - 0.64) / 0.36) : 0;
          const x = w ** 3 * Math.cos(th) + 3 * w * w * u * Math.cos(th) * 0.42 - 3 * w * u * u * 0.34 + loin * 1.3; // prettier-ignore
          const y = w ** 3 * Math.sin(th) + 3 * w * w * u * Math.sin(th) * 0.98 + 0.03 * v * u;
          q = R * Math.hypot(x, y);
          a = Math.atan2(y, x);
          al = g ? (s <= 0.64 || loin > 0 ? 1 - 0.55 * loin : 0) : 1 - s;
        } else {
          const z = m - (b === 0 ? 40 : b === 3 ? 35 : 36);
          q = R * (1 + 0.022 * (z % 3)) + (z > 2 ? 0.5 : 0);
          a = p * (g ? 1 : 0.9) - TAU / 4;
          al = g ? 0.8 : 0.9;
        }
        O.x[n] = M.x + q * Math.cos(a);
        O.y[n] = M.y + q * Math.sin(a);
        O.a[n] = (g ? 0.6 : 0.26) * al * mel(0.42, 1, M.f);
      }
      O.l = mel(0.6, 1.05, M.f);
      O.c = g ? 0.06 + 0.42 * has(k * 3) : 0.85;
    },
  };

  // ---- one image ---------------------------------------------------------------------------------
  function taille() {
    const d = Math.min(window.devicePixelRatio || 1, densite);
    const [w, h] = [Math.ceil(W * d), Math.ceil(H * d)];
    if (toile.width !== w || toile.height !== h) {
      toile.width = net.width = w;
      toile.height = net.height = h;
      flous.forEach((c, i) => {
        c.width = Math.max(1, Math.ceil(w / 2 ** (i + 1)));
        c.height = Math.max(1, Math.ceil(h / 2 ** (i + 1)));
      });
    }
    return d;
  }
  function peins() {
    if (!ctx || !nx || !vue || W < 2 || H < 2) return;
    const clair = racine.closest('.light') !== null;
    const C = PALETTES[clair ? 'clair' : 'sombre'];
    const teint = (c: number) =>
      c < 0.3 ? mix(C.ame, C.teinte, c / 0.3) : mix(C.teinte, C.fond, (c - 0.3) / 0.7);
    const d = taille();
    const [t, R, forme] = [vivant(), rangs(), FORMES[vue.quoi]];
    for (let k = 0; k < NT; k++) {
      if (k >= NF && vue.quoi !== 'badges') {
        // The fourth medal is left behind: its threads fade where they stood.
        for (let i = k * NP; i < (k + 1) * NP; i++) vu.a[i] = gele.a[i]! * (1 - S.w);
        continue;
      }
      forme(k, t, R);
      const mw = lisse(0.22 * has(k * 5), 0.78 + 0.22 * has(k * 5), S.w);
      for (let n = 0; n < NP; n++) {
        const i = k * NP + n;
        vu.x[i] = mel(gele.x[i]!, O.x[n]!, mw);
        vu.y[i] = mel(gele.y[i]!, O.y[n]!, mw);
        vu.a[i] = mel(gele.a[i]!, O.a[n]!, mw);
      }
      vu.l[k] = mel(gele.l[k]!, O.l, mw);
      vu.c[k] = mel(gele.c[k]!, O.c, mw);
    }
    nx.setTransform(1, 0, 0, 1, 0, 0);
    nx.clearRect(0, 0, net.width, net.height);
    nx.setTransform(d, 0, 0, d, 0, 0);
    nx.globalCompositeOperation = clair ? 'source-over' : 'lighter';
    nx.lineJoin = 'round';
    const [fort, PAS] = [(clair ? 1.15 : 1) * S.jour, 4];
    for (let k = 0; k < NT; k++) {
      const b = k * NP;
      const c = teint(vu.c[k]!);
      nx.lineWidth = vu.l[k]!;
      for (let n = 0, m = 0; n < NP - 1; n = m) {
        m = Math.min(NP - 1, n ? n + PAS : 1 + ((k * 7) % PAS));
        const a = (vu.a[b + n]! + vu.a[b + m]!) * 0.5 * fort;
        if (a < 0.006) continue;
        nx.strokeStyle = rgba(c, Math.min(1, a));
        nx.beginPath();
        nx.moveTo(vu.x[b + n]!, vu.y[b + n]!);
        for (let q = n + 1; q <= m; q++) nx.lineTo(vu.x[b + q]!, vu.y[b + q]!);
        nx.stroke();
      }
    }
    let source = net;
    for (const c of flous) {
      const q = c.getContext('2d');
      if (q) {
        q.globalCompositeOperation = 'copy';
        q.imageSmoothingQuality = 'medium';
        q.drawImage(source, 0, 0, c.width, c.height);
      }
      source = c;
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = clair ? 'source-over' : 'lighter';
    ctx.imageSmoothingQuality = 'medium';
    const etire = (c: HTMLCanvasElement, a: number) => {
      ctx.globalAlpha = a;
      ctx.drawImage(c, 0, 0, W, H);
    };
    etire(flous[4]!, clair ? 0.16 : 0.75);
    etire(flous[2]!, clair ? 0.26 : 0.7);
    etire(net, 1);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    marques(C, clair);
    placer(R);
  }

  function marques(C: (typeof PALETTES)['clair' | 'sombre'], clair: boolean) {
    if (!ctx || !vue) return;
    const g = ctx;
    const present = (v: VueFils['quoi']) =>
      (vue?.quoi === v ? S.w : avant === v ? 1 - S.w : 0) * S.jour;
    const rond = (
      x: number,
      y: number,
      r: number,
      plein: string | null,
      bord: string | null,
      a: number,
      e = 1.6,
    ) => {
      // prettier-ignore
      if (a < 0.01) return;
      g.globalAlpha = a;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      if (plein) {
        g.fillStyle = plein;
        g.fill();
      }
      if (bord) {
        g.strokeStyle = bord;
        g.lineWidth = e;
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    const trait = (
      pts: readonly (readonly [number, number])[],
      a: number,
      points: number[] = [],
      e = 1.3,
      c: string = C.vide,
    ) => {
      // prettier-ignore
      if (a < 0.01) return;
      g.globalAlpha = a;
      g.strokeStyle = c;
      g.lineWidth = e;
      g.lineCap = points.length ? 'round' : 'butt';
      g.setLineDash(points);
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      g.setLineDash([]);
      g.lineCap = 'butt';
      g.globalAlpha = 1;
    };
    /** The bead: him. A hollow ring: not yet. A small dot: after the course. */
    const lui = (x: number, y: number, a: number, r = 1) => {
      const R = (cote ? 84 : 58) * r;
      if (a > 0.01) {
        const q = g.createRadialGradient(x, y, 0, x, y, R);
        for (const [p, v] of [
          [0, clair ? 0.34 : 0.8],
          [0.25, clair ? 0.14 : 0.42],
          [1, 0],
        ] as const)
          q.addColorStop(p, rgba(p === 0 && !clair ? [196, 220, 255] : C.teinte, v * a));
        g.fillStyle = q;
        g.fillRect(x - R, y - R, 2 * R, 2 * R);
      }
      rond(x, y, 6 * r, C.plein, null, a);
    };
    const vide = (x: number, y: number, a: number, r = 1) => rond(x, y, 6 * r, C.sol, C.vide, a);
    const perdu = (x: number, y: number, a: number) => rond(x, y, 2.4, C.loin, null, a);

    const oN = Math.max(present('niveau'), present('etape'));
    if (oN > 0.01) {
      const L = rangees();
      const la = donnees.niveaux.some((x) => x <= S.tau) ? 1 : 0;
      if (S.etape > 0.01)
        donnees.vises.forEach((r, i) => {
          if (!r) return;
          const q = court() ? 0.74 : 0.665;
          const [y, au] = [L.y(i), L.yn + (i - 3.5) * 1.5];
          const X = (v: number) => mel(L.x0, L.xn, v);
          if (r === 1)
            trait(
              Array.from({ length: 25 }, (_, m) => {
                const v = mel(q + 0.02, 0.975, m / 24);
                return [X(v), mel(y, au, lisse(q, 1, v))] as const;
              }),
              oN * S.etape * 0.8,
              [1.5, 5],
            );
          vide(X(q), r === 1 ? y : mel(y, au, lisse(coude(), 1, q)), oN * S.etape, 0.82);
        });
      const pl = la * (1 - S.etape);
      vide(L.xn, L.yn, oN * (1 - pl), 1.3);
      if (pl > 0.01) {
        lui(L.xn, L.yn, oN * pl, 1.2);
        if (S.eclat > 0)
          rond(L.xn, L.yn, (6 + 34 * S.eclat) * 1.2, null, C.anneau, oN * (1 - S.eclat) * 0.8);
      }
    }
    const oF = present('famille');
    if (oF > 0.01) {
      const c = cadre();
      const x0 = cote ? c.g - 12 : 0;
      const [yl, r] = [ligne(), Math.round(rangs()[famille()]!)];
      const X = (p: number) => mel(x0, W, p);
      const h = montant();
      trait([[X(r > 1 ? FIN_DU_COURS + 0.02 : r ? PLACES[0] + 0.06 : 0.02), yl], [X(0.985), yl]], oF * 0.6, [1.5, 6], 1.4, C.loin); // prettier-ignore
      trait([[X(FIN_DU_COURS), yl - h], [X(FIN_DU_COURS), yl + 26]], oF * 0.4, [], 1, C.loin); // prettier-ignore
      rond(X(S.choix), yl, cote ? 17 : 14, null, C.anneau, oF * 0.9, 1.5);
      PLACES.forEach((p, n) => {
        if (n > 1) perdu(X(p), yl, oF);
        else if (n < r) lui(X(p), yl, oF * (n + 1 === r ? 1 : 0.8), n + 1 === r ? 0.95 : 0.7);
        else vide(X(p), yl, oF, 0.95);
      });
    }
    const oR = present('route');
    if (oR > 0.01) {
      const L = echelle();
      const sien = Math.max(0, donnees.niveau);
      trait([[L.x, L.y(6)], [L.x, L.y(2)]], oR * 0.7, [1.5, 6], 1.4, C.loin); // prettier-ignore
      trait([[L.x, L.y(2)], [L.x, L.y(sien)]], oR * 0.6, [], 1.4, C.loin); // prettier-ignore
      for (let i = 0; i < 8; i++) {
        if (niveauDe(i) <= donnees.niveau) continue;
        const A = arrivee(i);
        trait(Array.from({ length: 17 }, (_, m) => A(mel(0.42, 0.93, m / 16))), oR * 0.75, [1.5, 5]); // prettier-ignore
      }
      for (let i = 0; i < 7; i++) {
        if (i > 2) perdu(L.x, L.y(i), oR);
        else if (i > donnees.niveau) vide(L.x, L.y(i), oR, 0.9);
        else lui(L.x, L.y(i), oR * (i === donnees.niveau ? 1 : 0.8), i === donnees.niveau ? 1.1 : 0.7); // prettier-ignore
      }
    }
    const oB = present('badges');
    if (oB > 0.01)
      for (const [b, gagne] of donnees.badges.entries()) {
        const M = medaille(b);
        const z = mel(0.5, 1, M.f);
        if (gagne) lui(M.x, M.y, oB * mel(0.7, 1, M.f), z * 0.95);
        else vide(M.x, M.y, oB, z * 0.9);
      }
  }

  // ---- the words the page wrote, at their place on the image --------------------------------------
  const tous = <T extends HTMLElement>(q: string) => [...racine.querySelectorAll<T>(q)];
  const poser = (e: HTMLElement, x: number, y: number, o: number, l?: number, h?: number) => {
    e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    e.style.opacity = o.toFixed(3);
    e.style.visibility = o < 0.02 ? 'hidden' : 'visible';
    if (l !== undefined) e.style.width = `${l.toFixed(0)}px`;
    if (h !== undefined) e.style.height = `${h.toFixed(0)}px`;
  };
  function placer(R: readonly number[]) {
    if (!vue) return;
    const c = cadre();
    const la = (v: VueFils['quoi']) => (vue?.quoi === v ? lisse(0.45, 1, S.w) * S.jour : 0);
    const oN = la('niveau') || la('etape');
    const oF = la('famille');
    const L = rangees();
    const haut = Math.max(24, L.pas);
    const lettre = cote ? 24 : court() ? 17 : 20;
    tous('[data-fam]').forEach((b, i) => {
      if (vue?.quoi === 'famille') {
        const j = i - vue.i;
        const y = j < 0 ? c.h : c.b - (court() ? 44 : 48);
        b.style.padding = '0 8px';
        b.style.width = 'auto';
        const place = ligne() - montant() > c.h + 44;
        const o = Math.abs(j) === 1 && (j > 0 || place) ? oF * 0.95 : 0;
        poser(b, j < 0 ? c.g - 8 : c.d + 8 - b.offsetWidth, y, o, undefined, 44);
        return;
      }
      const y0 = L.y(i);
      const top = y0 - haut * 0.5 - Math.min(16, haut * 0.24);
      b.style.padding = `${Math.max(0, y0 - (court() ? 5 : 8) - lettre - top).toFixed(1)}px 0 0 ${cote ? 0 : c.g}px`;
      const eteint = vue?.quoi === 'etape' && !donnees.vises[i] && !donnees.captures[i];
      b.toggleAttribute('data-gagne', R[i]! > 0.5);
      b.dataset['rang'] = String(R[i]! > 1.5 ? 2 : R[i]! > 0.5 ? 1 : 0);
      poser(b, cote ? c.g : 0, top, oN * (eteint ? 0.5 : 1), cote ? L.xn - c.g + 40 : W, haut);
    });
    const x0 = cote ? c.g - 12 : 0;
    const yl = ligne();
    tous('[data-pal]').forEach((b, i) => poser(b, mel(x0, W, PLACES[i]!), yl, oF));
    const yEtiq = yl - montant();
    tous('[data-zone]').forEach((e, i) =>
      poser(e, i ? mel(x0, W, FIN_DU_COURS) + 12 : c.g, yEtiq, oF),
    );
    tous('[data-med]').forEach((b, i) => {
      const M = medaille(i);
      const r = Math.max(M.r + (court() ? 4 : 8), 60);
      // Three small ones side by side: never one on the next.
      const l = mel(Math.min(r, ecartDesMedailles(c.d - c.g) / 2 - 2), r, M.f);
      poser(b, M.x - l, M.y - M.r - 8, la('badges'), l * 2, mel(M.r * 2 + 8 + pied(), 2 * M.r + 16, M.f)); // prettier-ignore
      b.toggleAttribute('data-foyer', M.f > 0.4);
    });
    const E = echelle();
    tous('[data-niv]').forEach((e, i) =>
      poser(
        e,
        E.x + (cote ? 38 : court() ? 24 : 34),
        E.y(i) - (cote ? 15 : court() ? 9 : 12),
        la('route'),
        Math.min(cote ? 380 : 420, c.d - E.x - (court() ? 20 : 34)),
      ),
    );
  }

  // ---- from one view to the next -----------------------------------------------------------------
  const va = (v: VueFils) => {
    const premiere = vue === null;
    bouge();
    sale = true;
    if (v.quoi === 'famille') mene({ choix: PLACES[v.palier - 1] ?? PLACES[0] }, vue?.quoi === 'famille' && vue.i === v.i ? 700 : 1); // prettier-ignore
    if (vue?.quoi === 'famille' && v.quoi === 'famille' && vue.i === v.i) {
      vue = v;
      return;
    }
    if (v.quoi === 'badges') {
      if (vue?.quoi === 'badges') {
        if (v.i === foyerA) return;
        [foyerDe, foyerA] = [foyerA, v.i];
        S.foyer = 0;
        mene({ foyer: 1 });
        vue = v;
        return;
      }
      foyerDe = foyerA = v.i;
      S.foyer = 1;
    }
    if (!premiere) {
      for (const k of ['x', 'y', 'a', 'l', 'c'] as const) gele[k].set(vu[k]);
      if (vue?.quoi !== 'badges' && S.w >= 1) {
        // The threads of the fourth medal were nowhere: they come out of the first ones.
        for (const k of ['x', 'y'] as const) gele[k].copyWithin(NF * NP, 0, NM * NP);
        for (const k of ['l', 'c'] as const) gele[k].copyWithin(NF, 0, NM);
        gele.a.fill(0, NF * NP);
      }
      avant = vue?.quoi === v.quoi ? null : (vue?.quoi ?? null);
      S.w = 0;
      mene({ w: 1 }, 1300);
      if (v.quoi !== 'niveau') temps(1, 1);
    }
    vue = v;
    mene({ etape: v.quoi === 'etape' ? 1 : 0 }, premiere ? 1 : 900);
    if (premiere) mene({ jour: 1 }, 1100, { ease: doux });
  };
  const temps = (t: number, ms = 240) => {
    bouge();
    const avantLui = donnees.niveaux.filter((x) => x <= S.tau).length;
    let de: number | null = null;
    horloge.vit(ms, (x) => {
      S.tau = mel((de ??= S.tau), t, x);
      surTemps.fn?.(S.tau);
      const n = donnees.niveaux.filter((v) => v <= S.tau).length;
      // A level reached on the way: one ring leaves the bead.
      if (n > avantLui && S.eclat === 0 && !calme()) {
        S.eclat = 0.01;
        horloge.vit(1100, (y) => (S.eclat = y < 1 ? 0.01 + y : 0), { cle: 'eclat' });
      }
    }, { ease: ms > 1000 ? (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2) : doux, cle: 'm-tau' }); // prettier-ignore
    sale = true;
  };

  // ---- one clock ---------------------------------------------------------------------------------
  const mesure = () => {
    [W, H] = [racine.clientWidth, racine.clientHeight];
    const m = racine.querySelector<HTMLElement>('[data-mots]');
    if (m) {
      const [b, r] = [m.getBoundingClientRect(), racine.getBoundingClientRect()];
      cote = b.width < W * 0.7;
      const bas = cote ? H : Math.max(H * 0.28, b.top - r.top - 8);
      if (S.bas === 0 || calme()) S.bas = bas;
      else if (Math.abs(bas - S.bas) > 1) mene({ bas }, 800);
    }
    sale = true;
  };
  const theme = new MutationObserver(() => (sale = true));
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  let [image, zero, dernier] = [0, NaN, 0];
  const ecarts: number[] = [];
  const boucle = (maintenant: number) => {
    if (Number.isNaN(zero)) zero = maintenant;
    const t = maintenant - zero;
    const vit = !horloge.repos() || sale || (!calme() && t - eveil < VIE_MS);
    sale = false;
    horloge.avance(t);
    if (vit) {
      peins();
      if (t > 900 && t - dernier < 400) {
        ecarts.push(t - dernier);
        if (ecarts.length === 20) {
          const m = ecarts.sort((a, b) => a - b)[10]!;
          ecarts.length = 0;
          // A slow device paints fewer dots, never fewer threads.
          if (m > 34) densite = Math.max(0.8, densite * 0.7);
        }
      }
    }
    dernier = t;
    image = requestAnimationFrame(boucle);
  };
  mesure();
  image = requestAnimationFrame(boucle);
  return {
    horloge,
    va,
    temps,
    surTemps,
    mesure,
    fini() {
      cancelAnimationFrame(image);
      theme.disconnect();
      for (const c of [toile, net, ...flous]) c.width = c.height = 0;
    },
  };
}
