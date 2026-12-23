import {
  cote,
  coupeDe,
  creerArche,
  entreCoupes,
  FINESSES,
  G,
  MAX_PIERRES,
  ordreDePose,
  pan,
  type Arche,
  type Camera,
  type Coupe,
  type Groupe,
  type UneArche,
} from './acteurs/arche';
import { aise, creerHorloge, doux, type Allure, type Horloge } from './horloge';
import { creerSvg } from './kit';

/**
 * The stage of the end of a module: one image from end to end, an arch he builds. Its stones are what he can do ; its two
 * halves are his before and his after, then his « si » and his « alors » ; through it, the next module.
 *
 * The page says which view it is in (`va`) and what he does comes back by `ecoute`. The words, the answers and the sends
 * belong to the page: this file only holds numbers, and one clock.
 */
export type EtatPierre = 'je-sais-le-faire' | 'pas-encore' | 'je-ne-sais-pas' | 'acquis';
type Etats = readonly (EtatPierre | null)[];
export type VueArche =
  /** Where he stands on objective `rang`, among `etats.length`: he pushes its stone. */
  | { readonly quoi: 'objectif'; readonly rang: number; readonly etats: Etats }
  | { readonly quoi: 'range' | 'rangee'; readonly etats: Etats }
  /** The outline is what he said, the stone what his answers say. */
  | { readonly quoi: 'controle'; readonly toi: Etats; readonly reponses: Etats }
  | { readonly quoi: 'gain' }
  | {
      readonly quoi: 'avant';
      readonly lignes: readonly { readonly avant: boolean; readonly apres: boolean }[];
    }
  | { readonly quoi: 'miroir' | 'phrase' | 'tient' | 'aide' | 'envoyee' | 'fait' }
  | { readonly quoi: 'si' | 'alors'; readonly pose: boolean }
  | { readonly quoi: 'lettre'; readonly ecrite: boolean }
  /** Through the arch: the next module, one empty place for each of its objectives. */
  | { readonly quoi: 'suivant'; readonly places: number };

export interface EcouteArche {
  /** He touches the stone of this rank. */
  readonly pierre?: ((rang: number) => void) | undefined;
  /** He lets go of the stone he was pushing. */
  readonly pousse?: ((etat: EtatPierre) => void) | undefined;
}
export interface SceneArche {
  readonly horloge: Horloge;
  /** What the page hears from the hand ; nothing, it hears no more. */
  readonly ecouter: (e: EcouteArche | null) => void;
  readonly va: (vue: VueArche, noms?: readonly string[]) => void;
  readonly choisis: (rang: number | null) => void;
  /** « Avant la vidéo » is 0, « Au test » is 1. */
  readonly temps: (t: number) => void;
  /** The words changed: the image takes what they leave. */
  readonly mesure: () => void;
  readonly fini: () => void;
}

/** Out of its place: far (nothing said), half way (not yet). */
const LOIN = 0.5;
const MI = 0.2;
export const poseDe = (
  e: EtatPierre | null | undefined,
): { readonly e: number; readonly l: number; readonly o: number } =>
  e === 'je-sais-le-faire' || e === 'acquis'
    ? { e: 0, l: 1, o: 1 }
    : e === 'pas-encore'
      ? { e: MI, l: 0, o: 1 }
      : { e: LOIN, l: 0, o: 0 };
/** What the hand said, by how far it pushed the stone. */
export const etatPousse = (e: number): EtatPierre =>
  e < MI * 0.55 ? 'je-sais-le-faire' : e < (MI + LOIN) / 2 ? 'pas-encore' : 'je-ne-sais-pas';

/** Where the light of the rail stands for a stone out by `e`: 0 under « Je sais le faire », 2 under « Je ne sais pas ». */
export const placeDuMot = (e: number): number =>
  e > MI ? 1 + serre((e - MI) / (LOIN - MI), 0, 1) : e / MI;

const DEPART = {
  yaw: -0.3,
  haut: 1.5,
  dist: 7.6,
  tz: 0,
  zl: 0,
  tx: 0,
  larg: 3.9,
  jour: 0,
  coupe: 1,
  gal: 0,
  filet: 0,
  joint: 0,
  ondeP: 0,
  ondeV: 0,
  gA: 0,
  gx: 0,
  gO: 0,
  dx: 0,
  dO: 0,
  lz: 2.4,
  ly: 0.5,
  lo: 0,
  p2: 0,
  vs: 0,
  si: 0,
  al: 0,
  demi: 0,
  bas: 0,
};
type Cle = keyof typeof DEPART;
/** What each stone carries: its distance, light and presence ; its empty place, his outline and its distance, the choice. */
const PAR_PIERRE = ['e', 'l', 'o', 'v', 'c', 'f', 's'] as const;
type ClePierre = (typeof PAR_PIERRE)[number];
type Lieu = readonly [number, number, number];

/** The slowest image of twenty over which the drawing gets lighter, once and for good. */
const LENT_MS = 34;
const TRES_LENT_MS = 60;
const IMAGES_MESUREES = 20;
const OUVERTURE_MS = 900;

const PI = Math.PI;
const serre = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lisse = (x: number) => x * x * (3 - 2 * x);
const suite = (n: number) => Array.from({ length: n }, (_, i) => i);

export function creerSceneArche(
  racine: HTMLElement,
  {
    toile,
    traits,
    main,
    pose,
    voile,
    mots,
  }: {
    readonly toile: HTMLCanvasElement;
    readonly traits: SVGSVGElement;
    /** Where the hand works on the image. */
    readonly main: HTMLElement;
    readonly pose: HTMLElement;
    readonly voile: HTMLElement;
    readonly mots: { readonly si: string; readonly alors: string; readonly pousser: string };
  },
  calme: () => boolean,
): SceneArche {
  const horloge = creerHorloge(calme);
  let ecoute: EcouteArche = {};
  let gl: Arche | null = null;
  try {
    gl = creerArche(toile);
  } catch {
    gl = null;
  }
  const P: Record<Cle, number> = { ...DEPART };
  const S = Object.fromEntries(
    PAR_PIERRE.map((k) => [k, suite(MAX_PIERRES).map(() => (k === 'e' || k === 'f' ? LOIN : 0))]),
  ) as Record<ClePierre, number[]>;
  let vue: VueArche | null = null;
  let [de, vers]: [Coupe, Coupe] = [coupeDe(4), coupeDe(4)];
  let n = 4;
  let ordre = ordreDePose(4);
  /** The two halves have met. */
  let joints = false;
  let sale = true;
  let finesse = 0;
  let tenue: { x: number; y: number; de: number; u: readonly [number, number] } | null = null;
  let choisie: number | null = null;

  const mene = (
    cible: Partial<Record<Cle, number>>,
    ms = 900,
    { retard = 0, ease = aise }: { retard?: number; ease?: Allure } = {},
  ) => {
    for (const [k, v] of Object.entries(cible) as [Cle, number][]) {
      let part: number | null = null;
      horloge.vit(ms, (x) => (P[k] = (part ??= P[k]) + (v - part) * x), {
        ease,
        retard,
        cle: `p-${k}`,
      });
    }
  };
  const pierre = (
    i: number,
    cible: Partial<Record<ClePierre, number>>,
    ms = 900,
    { retard = 0, ease = aise }: { retard?: number; ease?: Allure } = {},
  ) => {
    for (const [k, v] of Object.entries(cible) as [ClePierre, number][]) {
      let part: number | null = null;
      horloge.vit(ms, (x) => (S[k][i] = (part ??= S[k][i]!) + (v - part) * x), {
        ease,
        retard,
        cle: `s-${k}${i}`,
      });
    }
  };
  const toutes = (
    fn: (i: number, rang: number) => Partial<Record<ClePierre, number>>,
    ms = 900,
    pas = 0,
    retard = 0,
  ) => {
    for (const i of suite(n)) pierre(i, fn(i, ordre.indexOf(i)), ms, { retard: retard + i * pas });
  };
  const nues = { v: 0, c: 0, s: 0 };
  const debout = {
    gA: 0,
    gx: 0,
    dx: 0,
    gO: 1,
    dO: 1,
    demi: 0,
    si: 0,
    al: 0,
    joint: 0,
    tx: 0,
    tz: 0,
    zl: 0,
    p2: 0,
    vs: 0,
    larg: 3.55,
    filet: 0,
    gal: 0,
    lo: 0,
    haut: 1.5,
    dist: 7.6,
  };

  /** The ring is cut in `k` stones ; the ones there move, they are never drawn again. */
  const taille = (k: number) => {
    const voulu = serre(k, 1, MAX_PIERRES);
    if (voulu === n && vue) return;
    de = coupe();
    vers = coupeDe(voulu);
    n = voulu;
    ordre = ordreDePose(voulu);
    P.coupe = vue ? 0 : 1;
    mene({ coupe: 1 }, 1100);
  };
  const coupe = () => (P.coupe >= 1 ? vers : entreCoupes(de, vers, P.coupe));

  // ---- the same camera for the card and for the lines -------------------------------------------
  let C: Camera = { eye: [], R: [], U: [], F: [], f: 1, W: 1, H: 1, cx: 0, cy: 0 };
  /** Where the words stand: under the image, or on its right (a phone on its side). */
  let place = { bas: 0, gauche: 0, cote: false };
  let [W, H] = [1, 1];
  const camera = () => {
    const c = place.cote
      ? { g: 14, d: place.gauche - 14, h: 52, b: H - 8 }
      : {
          g: 14,
          d: W - 14,
          h: H < 700 ? 44 : W > 899 ? 74 : 70,
          b: Math.max(P.bas - 6, 120),
        };
    const but = [P.tx, 1.44, P.tz] as const;
    const eye = [P.tx + P.dist * Math.sin(P.yaw), P.haut, P.tz + P.dist * Math.cos(P.yaw)] as const;
    const F0 = [but[0] - eye[0], but[1] - eye[1], but[2] - eye[2]] as const;
    const l = Math.hypot(...F0);
    const F = [F0[0] / l, F0[1] / l, F0[2] / l] as const;
    const m = Math.hypot(F[2], F[0]);
    const R = [-F[2] / m, 0, F[0] / m] as const;
    const U = [
      R[1] * F[2] - R[2] * F[1],
      R[2] * F[0] - R[0] * F[2],
      R[0] * F[1] - R[1] * F[0],
    ] as const;
    const f = P.dist * Math.min((c.d - c.g) / P.larg, (c.b - c.h) / 3.12);
    C = { eye, R, U, F, f, W, H, cx: (c.g + c.d) / 2, cy: (c.h + c.b) / 2 };
  };
  const proj = (x: number, y: number, z: number): Lieu | null => {
    const d = [x - C.eye[0]!, y - C.eye[1]!, z - C.eye[2]!] as const;
    const o = (v: readonly number[]) => v[0]! * d[0] + v[1]! * d[1] + v[2]! * d[2];
    const zc = o(C.F);
    return zc < 0.25 ? null : [C.cx + (C.f * o(C.R)) / zc, C.cy - (C.f * o(C.U)) / zc, zc];
  };
  const groupe = (q: 'g' | 'd'): Groupe =>
    q === 'g' ? { a: -P.gA, px: -1.23, dx: P.gx, o: P.gO } : { a: 0, px: 1.23, dx: P.dx, o: P.dO };
  const DROIT: Groupe = { a: 0, px: 0, dx: 0, o: 1 };
  const pt = (x: number, y: number, z: number, q: Groupe = DROIT): Lieu | null => {
    const [s, k] = [Math.sin(q.a), Math.cos(q.a)];
    const u = x - q.px;
    return proj(k * u - s * y + q.px + q.dx, s * u + k * y, z);
  };
  const trace = (pts: readonly (Lieu | null)[], ferme = true) =>
    pts.some((p) => !p)
      ? ''
      : `M${pts.map((p) => `${p![0].toFixed(1)} ${p![1].toFixed(1)}`).join('L')}${ferme ? 'Z' : ''}`;
  /** The outline of a stone on its front face, `e` from its place ; `m` widens it. */
  const contour = (c: Coupe, i: number, e: number, m = 0, z = 0, q?: Groupe) => {
    const [a0, a1] = pan(c, i);
    if (a1 - a0 < 0.12) return '';
    const [r0, r1, j] = [G.r0 + e - m + 0.01, G.r1 + e + m - 0.01, 0.017 - m];
    const pas = Math.max(8, Math.round((a1 - a0) * 16));
    const arc = (r: number, k: number) => {
      const a = a0 + j / r + ((a1 - a0 - (2 * j) / r) * k) / pas;
      return pt(r * Math.cos(a), G.hp + r * Math.sin(a), z + G.hd, q);
    };
    return trace([
      ...suite(pas + 1).map((k) => arc(r1, k)),
      ...suite(pas + 1).map((k) => arc(r0, pas - k)),
    ]);
  };
  const pilier = (x: number, z: number, q?: Groupe) =>
    trace(
      (
        [
          [x * G.r0, 0],
          [x * G.r0, G.hp - 0.02],
          [x * G.r1, G.hp - 0.02],
          [x * G.r1, 0],
        ] as const
      ).map(([u, v]) => pt(u, v, z + G.hd, q)),
    );
  const demiTour = (r: number, a: number, b: number, z: number) =>
    suite(29).map((k) => {
      const t = a + ((b - a) * k) / 28;
      return proj(r * Math.cos(t), G.hp + r * Math.sin(t), z + G.hd);
    });
  const entiere = (z: number) =>
    trace([
      proj(-G.r1, 0, z + G.hd),
      ...demiTour(G.r1, PI, 0, z),
      proj(G.r1, 0, z + G.hd),
      proj(G.r0, 0, z + G.hd),
      ...demiTour(G.r0, 0, PI, z),
      proj(-G.r0, 0, z + G.hd),
    ]);
  const milieu = (i: number, e = 0) => {
    const c = coupe();
    const [a0, a1] = pan(c, i);
    const [a, r] = [(a0 + a1) / 2, 1.23 + e];
    return pt(r * Math.cos(a), G.hp + r * Math.sin(a), G.hd, groupe(cote(c, i)));
  };

  // ---- the lines over the stones, the hands ------------------------------------------------------
  const trait = (genre: string, parent: Element = traits) =>
    creerSvg('path', { class: 'fx-arche-trait', 'data-trait': genre }, parent);
  const degrade = creerSvg(
    'radialGradient',
    { id: 'fx-arche-lueur' },
    creerSvg('defs', {}, traits),
  );
  for (const [offset, o] of [
    [0, 0.95],
    [0.16, 0.5],
    [1, 0],
  ] as const)
    creerSvg('stop', { offset, 'stop-opacity': o, class: 'fx-scene-lueur' }, degrade);
  const L = {
    loin: suite(6).map(() => trait('loin')),
    sols: suite(2).map(() => trait('loin')),
    apres: suite(MAX_PIERRES).map(() => trait('apres')),
    plein: suite(MAX_PIERRES + 2).map(() => trait('plein')),
    places: suite(MAX_PIERRES).map(() => trait('place')),
    demi: suite(2).map(() => trait('place')),
    toi: suite(MAX_PIERRES).map(() => trait('toi')),
    choix: suite(MAX_PIERRES).map(() => trait('choix')),
    filet: trait('filet'),
  };
  L.filet.setAttribute('pathLength', '1');
  const lettre = [
    creerSvg('circle', { fill: 'url(#fx-arche-lueur)' }, traits),
    creerSvg('circle', { class: 'fx-arche-point' }, traits),
  ];
  const nom = (t: string) => {
    const e = document.createElement('span');
    e.className = 'fx-scene-etiquette';
    e.textContent = t;
    e.setAttribute('aria-hidden', 'true');
    pose.append(e);
    return e;
  };
  const [eSi, eAlors] = [nom(mots.si), nom(mots.alors)];
  const touches = suite(MAX_PIERRES).map((i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fx-arche-pierre';
    b.hidden = true;
    b.addEventListener('click', () => {
      const rang = ordre.indexOf(i);
      if (rang >= 0) ecoute.pierre?.(rang);
    });
    pose.append(b);
    return b;
  });
  const prise = document.createElement('button');
  prise.type = 'button';
  prise.className = 'fx-arche-prise';
  prise.hidden = true;
  prise.setAttribute('role', 'slider');
  prise.setAttribute('aria-label', mots.pousser);
  prise.setAttribute('aria-valuemin', '0');
  prise.setAttribute('aria-valuemax', '100');
  pose.append(prise);

  const etiqueter = (e: HTMLElement, p: Lieu | null, o: number, part: string) => {
    e.style.opacity = p ? String(o) : '0';
    if (p)
      e.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translate(${part}, -50%)`;
  };
  /** Which stones answer a finger in this view. */
  const repond = (rang: number) =>
    vue?.quoi === 'objectif'
      ? rang !== vue.rang && vue.etats[rang] != null
      : vue?.quoi === 'range' || vue?.quoi === 'controle' || vue?.quoi === 'avant';

  const clair = () => racine.closest('.light') !== null;
  function peins() {
    if (W < 2 || H < 2) return;
    camera();
    if (vue?.quoi === 'phrase' && !joints && P.dO > 0.98 && P.dx <= 1)
      P.gA = Math.min(0.145, P.dx / 2.35);
    const c = coupe();
    const [g, d] = [groupe('g'), groupe('d')];
    const pierres = suite(MAX_PIERRES).map((i) => {
      const [a0, a1] = pan(c, i);
      return { a0, a1, e: S.e[i]!, l: S.l[i]!, o: S.o[i]!, cote: cote(c, i) };
    });
    const arches: UneArche[] = [];
    const devant = P.zl >= -4;
    if (P.p2 > 0.01) {
      const q = { ...DROIT, o: P.p2 };
      arches.push({ z: -G.pas, g: q, d: q, pierres: [], lumiere: !devant });
    }
    const loin = C.eye[2]!;
    if (loin > -0.4)
      arches.push({ z: 0, g, d, pierres, joint: P.joint, onde: [P.ondeP, P.ondeV], lumiere: devant }); // prettier-ignore
    const ici = loin > 0.8 ? 1 : 0;
    if (gl) gl.dessine(P, C, arches, FINESSES[finesse]!, clair());
    // Without the graphics card, the same stones in flat colour.
    L.plein.forEach((e, i) => {
      const s = pierres[i];
      const q = s ? groupe(s.cote) : i === MAX_PIERRES ? g : d;
      const o = gl ? 0 : ici * (s ? s.o * q.o : q.o);
      e.style.opacity = String(o);
      e.style.setProperty('--l', String(s?.l ?? 0));
      if (o > 0.01)
        e.setAttribute('d', s ? contour(c, i, s.e, 0, 0, q) : pilier(i === MAX_PIERRES ? -1 : 1, 0, q)); // prettier-ignore
    });
    const dire = (e: SVGPathElement, o: number, fais: () => string) => {
      e.style.opacity = o < 0.012 ? '0' : o.toFixed(3);
      if (o >= 0.012) e.setAttribute('d', fais());
    };
    pierres.forEach((s, i) => {
      const go = groupe(s.cote).o;
      dire(L.places[i]!, S.v[i]! * ici, () => contour(c, i, 0));
      dire(L.toi[i]!, S.c[i]! * ici * go, () => contour(c, i, S.f[i]!, 0.028, 0, groupe(s.cote)));
      dire(L.choix[i]!, S.s[i]! * ici * go, () => contour(c, i, s.e, 0.032, 0, groupe(s.cote)));
    });
    dire(L.demi[0]!, P.demi * ici, () => pilier(1, 0));
    dire(L.demi[1]!, P.demi * ici, () =>
      trace([...demiTour(G.r1, 0, PI / 2, 0), ...demiTour(G.r0, PI / 2, 0, 0)]),
    );
    L.loin.forEach((e, k) => {
      const z = -G.pas * (k + 1);
      const o = k === 0 && P.vs > 0.5 ? 0 : P.gal * serre(1.15 - (loin - z) / 62, 0.16, 0.8);
      dire(e, o, () => entiere(z));
    });
    L.sols.forEach((e, k) =>
      dire(e, P.gal * 0.34, () => {
        const x = k ? 1 : -1;
        return trace([proj(x, 0, Math.min(0, loin - 3.2) + G.hd), proj(x, 0, -G.pas * 6)], false);
      }),
    );
    const suivante = vue?.quoi === 'suivant' ? coupeDe(vue.places) : c;
    L.apres.forEach((e, i) => dire(e, P.vs * 0.75, () => contour(suivante, i, 0, 0, -G.pas)));
    dire(L.filet, P.filet > 0.001 ? ici * 0.95 : 0, () => {
      const r = G.r1 + 0.1;
      return trace([proj(-r, 0, G.hd), ...demiTour(r, PI, 0, 0), proj(r, 0, G.hd)], false);
    });
    L.filet.setAttribute('stroke-dashoffset', String(1 - P.filet));
    const point = P.lo > 0.01 ? proj(P.tx, P.ly, P.lz) : null;
    lettre.forEach((e, k) => {
      e.style.opacity = point ? String(P.lo) : '0';
      if (!point) return;
      e.setAttribute('cx', String(point[0]));
      e.setAttribute('cy', String(point[1]));
      e.setAttribute('r', String(Math.max(2, (C.f * 0.035) / point[2]) * (k ? 1 : 9)));
    });
    etiqueter(eSi, pt(-1.06, 2.6, G.hd, g), P.si, '-100%');
    etiqueter(eAlors, P.demi > 0.3 ? proj(1.06, 2.6, G.hd) : pt(1.06, 2.6, G.hd, d), P.al, '0px');
    touches.forEach((b, i) => {
      const rang = ordre.indexOf(i);
      const p = rang >= 0 && repond(rang) ? milieu(i, S.e[i]! * 0.5) : null;
      if (b.hidden !== !p) b.hidden = !p;
      if (!p) return;
      const t = Math.max(44, (C.f * Math.min(0.5, 2.4 / n)) / p[2]);
      b.style.width = b.style.height = `${t.toFixed(0)}px`;
      b.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translate(-50%, -50%)`;
    });
    const q = vue?.quoi === 'phrase' && !joints ? pt(1.23, 1.35, G.hd, d) : null;
    if (prise.hidden !== !q) prise.hidden = !q;
    if (q) {
      prise.style.width = `${((C.f * 1.7) / q[2]).toFixed(0)}px`;
      prise.style.height = `${((C.f * 2.6) / q[2]).toFixed(0)}px`;
      prise.style.transform = `translate(${(q[0] - (C.f * 0.2) / q[2]).toFixed(1)}px, ${q[1].toFixed(1)}px) translate(-50%, -50%)`;
      prise.setAttribute('aria-valuenow', String(Math.round(100 - P.dx * 100)));
    }
    voile.style.top = place.cote ? '0px' : `${(P.bas + 4).toFixed(1)}px`;
    voile.style.left = place.cote ? `${place.gauche - 20}px` : '0px';
    main.style.height = place.cote ? '100%' : `${P.bas.toFixed(1)}px`;
    main.style.width = place.cote ? `${place.gauche}px` : '100%';
    suivreLeMot();
  }

  /** The light under the word follows the stone: three words on one rail, one of them is his. */
  function suivreLeMot() {
    if (vue?.quoi !== 'objectif') return;
    const rail = racine.querySelector<HTMLElement>('[data-ecran][data-la] [data-rail]');
    const i = ordre[vue.rang];
    if (!rail || i === undefined) return;
    const e = S.e[i]!;
    // The words stand in the order of the contract: « Je sais le faire » first, so the light goes there as it enters.
    const x = placeDuMot(e);
    const vu = tenue !== null || vue.etats[vue.rang] != null;
    rail.style.setProperty('--px', x.toFixed(3));
    rail.style.setProperty('--po', vu ? '1' : '0');
    rail.toggleAttribute('data-tenu', tenue !== null);
    if (tenue) rail.dataset['sous'] = String(Math.round(x));
    else delete rail.dataset['sous'];
  }

  // ---- from one view to the next -----------------------------------------------------------------
  const choisis = (rang: number | null) => {
    choisie = rang;
    toutes((i) => ({ s: rang !== null && ordre[rang] === i ? 1 : 0 }), 320);
    touches.forEach((b, i) =>
      b.setAttribute('aria-pressed', String(rang !== null && ordre[rang] === i)),
    );
    sale = true;
  };
  const alAvant = (rang: number, t: number) => {
    const l = vue?.quoi === 'avant' ? vue.lignes[rang] : undefined;
    const [a, b] = [l?.avant ? 1 : 0, l?.apres ? 1 : 0];
    const x = a + (b - a) * lisse(serre(t * 1.75 - rang * 0.25, 0, 1));
    return { e: MI * (1 - x), l: x, o: 1 };
  };
  /** He goes back in time: the stones move under his finger, without a delay of their own. */
  const temps = (t: number) => {
    if (vue?.quoi !== 'avant') return;
    for (const i of suite(n)) {
      const v = alAvant(ordre.indexOf(i), t);
      for (const k of ['e', 'l', 'o'] as const) {
        horloge.oublie(`s-${k}${i}`);
        S[k][i] = v[k];
      }
    }
    horloge.oublie('p-yaw');
    P.yaw = -0.26 + 0.5 * t;
    sale = true;
  };
  const eteintes = { e: 0, l: 0, o: 1, ...nues };
  /** The halves meet: the light climbs from both feet to the top, and stays there. */
  const joindre = () => {
    if (joints) return;
    joints = true;
    if (P.dO < 0.9) mene({ dO: 1, demi: 0 }, 300);
    const heurt = P.dx > 0.02 ? 420 : 1;
    let [dx, gA] = [P.dx, P.gA];
    horloge.oublie('p-gA');
    horloge.vit(heurt, (x) => ([P.dx, P.gA] = [dx * (1 - x), gA * (1 - x)]), {
      ease: (x) => x * x,
      cle: 'p-dx',
      fin: () => {
        [dx, gA] = [0, 0];
        P.ondeP = -0.1;
        mene({ tx: 0, larg: 3.9, yaw: 0 }, 1700);
        mene({ si: 0, al: 0 }, 700, { retard: 300 });
        mene({ ondeV: 1 }, 160);
        mene({ ondeP: 1.05 }, 950);
        mene({ joint: 0.85, jour: 0.95 }, 900, { retard: 800 });
        horloge.vit(500, (x) => (P.ondeV = 1 - x), { retard: 950, cle: 'onde' });
      },
    });
  };
  const va = (v: VueArche, noms: readonly string[] = []) => {
    const avant = vue;
    const premiere = avant === null;
    // The same objective, answered: its stone alone moves.
    if (v.quoi === 'objectif' && avant?.quoi === 'objectif' && avant.rang === v.rang) {
      vue = v;
      const i = ordre[v.rang] ?? 0;
      const e = v.etats[v.rang];
      if (e == null) return;
      const { e: ou, l, o } = poseDe(e);
      pierre(i, { e: ou, l }, tenue ? 1 : 420, { ease: doux });
      pierre(i, { o, s: 0 }, 500, { retard: 260 });
      pierre(i, { v: o ? 0 : 0.85 }, 400);
      sale = true;
      return;
    }
    if (v.quoi === avant?.quoi && (v.quoi === 'si' || v.quoi === 'alors')) {
      vue = v;
      if (v.quoi === 'si') pencher(v.pose);
      else approcher(v.pose);
      return;
    }
    if (v.quoi === 'lettre' && avant?.quoi === 'lettre') {
      vue = v;
      mene({ lo: v.ecrite ? 1 : 0 }, 700);
      return;
    }
    tenue = null;
    for (const k of ['appel', 'appel2']) horloge.oublie(k);
    const nombre =
      v.quoi === 'objectif' || v.quoi === 'range' || v.quoi === 'rangee'
        ? v.etats.length
        : v.quoi === 'controle'
          ? v.reponses.length
          : v.quoi === 'avant'
            ? v.lignes.length
            : v.quoi === 'gain'
              ? n
              : 4;
    taille(nombre);
    vue = v;
    main.toggleAttribute('data-tire', v.quoi === 'objectif');
    touches.forEach((b, i) => {
      const dit = noms[ordre.indexOf(i)] ?? '';
      b.setAttribute('aria-label', dit);
      b.removeAttribute('aria-pressed');
    });
    choisie = null;
    if (!/^(phrase|tient|si|alors)$/.test(v.quoi)) joints = v.quoi !== 'miroir' && joints;
    switch (v.quoi) {
      case 'objectif': {
        const i = ordre[v.rang] ?? 0;
        const penche = [-0.34, 0.3, -0.24, 0.2, -0.12, 0.16, -0.2, 0.24, -0.1][v.rang] ?? 0;
        mene({ ...debout, larg: 4, haut: 1.55, yaw: penche, jour: 0.42 + v.rang * 0.05 }, 1300);
        toutes((j, q) => {
          const e = v.etats[q];
          if (j === i) return { ...nues, v: 0.85 };
          const dite = e != null;
          return {
            ...nues,
            ...(dite ? poseDe(e) : { e: LOIN, l: 0, o: 0 }),
            v: !dite || e === 'je-ne-sais-pas' ? 0.3 : 0,
          };
        }, 700);
        const sienne = v.etats[v.rang];
        horloge.oublie(`s-e${i}`);
        S.e[i] = LOIN + 0.5;
        S.o[i] = 0;
        S.l[i] = 0;
        pierre(i, { e: sienne ? poseDe(sienne).e : LOIN, l: sienne ? poseDe(sienne).l : 0, o: 1 }, 900, { retard: 260, ease: doux }); // prettier-ignore
        pierre(i, { s: 0.9 }, 500, { retard: 500 });
        break;
      }
      case 'range':
      case 'rangee':
        mene({ ...debout, larg: 4, yaw: v.quoi === 'range' ? 0.16 : 0, jour: v.quoi === 'range' ? 0.62 : 0.8 }, 1400); // prettier-ignore
        toutes((_, q) => {
          const p = poseDe(v.etats[q]);
          return { ...nues, ...p, v: p.o ? 0 : 0.7 };
        }, 600);
        break;
      case 'controle': {
        mene({ ...debout, yaw: 0.2, jour: 0.55 }, 1300);
        // First what he said, in outline ; then his answers put each stone where it goes.
        toutes((_, q) => {
          const t = poseDe(v.toi[q]);
          return { e: t.e, l: t.l * 0.25, o: t.o, c: t.o * 0.8, f: t.e, v: t.o ? 0 : 0.7, s: 0 };
        }, premiere ? 1 : 700); // prettier-ignore
        const pas = 110;
        for (const i of suite(n))
          pierre(i, poseDe(v.reponses[ordre.indexOf(i)]), 900, { retard: 1000 + i * pas });
        break;
      }
      case 'gain':
        mene({ ...debout, yaw: 0, jour: 0.5 }, 1200);
        mene({ filet: 1 }, 1700, { retard: 700 });
        toutes(() => ({ ...nues, e: 0, o: 1, l: 0.55 }), 900);
        break;
      case 'avant':
        mene({ ...debout, jour: 0.5, yaw: -0.26 }, 1200);
        toutes((_, q) => ({ ...nues, ...alAvant(q, 0) }), 1200);
        break;
      case 'miroir':
        mene({ ...debout, yaw: 0, jour: 0.7, gx: -0.17, dx: 0.17, larg: 4 }, 1300);
        toutes(() => eteintes, 700);
        break;
      case 'si':
        joints = false;
        mene({ ...debout, yaw: 0.2, jour: 0.45, dO: 0, demi: 0.55, si: 1, al: 0.4, larg: 4.5 }, 1200); // prettier-ignore
        toutes(() => eteintes, 600);
        pencher(v.pose);
        break;
      case 'alors':
        joints = false;
        mene({ ...debout, gA: 0.145, yaw: -0.16, jour: 0.45, si: 1, al: 1, tx: 0.42, larg: 5, dx: 1.25, dO: 0, demi: 0.55 }, 1200); // prettier-ignore
        toutes(() => eteintes, 600);
        if (v.pose) approcher(true);
        break;
      case 'phrase':
        joints = false;
        mene({ ...debout, gA: 0.145, yaw: -0.1, jour: 0.5, si: 1, al: 1, tx: 0.42, larg: 5, dx: 1, dO: 1 }, 1100); // prettier-ignore
        toutes(() => eteintes, 600);
        // The half comes nearer by itself, once, and goes back: it can be pushed.
        if (!calme())
          horloge.attends(1500, () => {
            if (tenue || joints || vue?.quoi !== 'phrase') return;
            mene({ dx: 0.86 }, 520);
            horloge.attends(540, () => !tenue && !joints && mene({ dx: 1 }, 620), 'appel2');
          }, 'appel'); // prettier-ignore
        break;
      case 'tient': {
        const vient = avant?.quoi === 'phrase' || avant?.quoi === 'alors';
        toutes(() => eteintes, 600);
        if (vient && !joints) joindre();
        else if (!vient) {
          joints = true;
          mene({ ...debout, larg: 3.9, joint: 0.85, yaw: 0, jour: 0.95 }, premiere ? 1 : 1200);
        }
        break;
      }
      case 'aide':
        mene({ gO: 0, dO: 0, jour: 0.3, joint: 0, yaw: 0, gal: 0, si: 0, al: 0, demi: 0, lo: 0 }, 1200); // prettier-ignore
        toutes(() => ({ ...nues }), 400);
        break;
      case 'lettre':
        mene({ ...debout, larg: 3.9, gal: 1, haut: 1.62, jour: 0.55, yaw: 0, lo: v.ecrite ? 1 : 0 }, 1600); // prettier-ignore
        mene({ lz: 2.6, ly: 0.55 }, 1);
        toutes(() => eteintes, 700);
        break;
      case 'envoyee':
        // His sentence goes to the seventh arch, and waits there.
        mene({ ...debout, larg: 3.9, gal: 1, haut: 1.62, jour: 0.55, yaw: 0, lo: 1 }, 200);
        mene({ lz: -G.pas * 6 + 0.4 }, 3400, { ease: lisse });
        mene({ ly: 1.5 }, 1900);
        toutes(() => eteintes, 700);
        break;
      case 'fait':
        mene({ ...debout, gal: 1, dist: 6.6, haut: 1.55, jour: 0.95, joint: 0.85, yaw: 0, larg: 3.5, lo: P.lo, lz: P.lz, ly: P.ly }, 1700); // prettier-ignore
        toutes(() => eteintes, 700);
        break;
      case 'suivant':
        mene({ ...debout, tz: -G.pas, larg: 3.9, yaw: 0, gal: 1, jour: 0.6, joint: 0.85, lo: P.lo, lz: P.lz, ly: P.ly, zl: P.zl, p2: P.p2, vs: P.vs }, 3000); // prettier-ignore
        mene({ zl: -G.pas }, 1400, { retard: 1200 });
        mene({ p2: 1 }, 1600, { retard: 600 });
        mene({ vs: 1 }, 1200, { retard: 1300 });
        break;
    }
    if (premiere) mene({ gO: v.quoi === 'aide' ? 0 : 1 }, 700);
    sale = true;
  };
  const pencher = (oui: boolean) =>
    mene({ gA: oui ? 0.145 : 0 }, 1100, {
      ease: (x) => 1 - Math.exp(-5 * x) * Math.cos(9 * x) * (1 - x),
    });
  const approcher = (oui: boolean) =>
    mene(oui ? { dO: 1, dx: 1, demi: 0 } : { dO: 0, dx: 1.25, demi: 0.55 }, 900);

  // ---- the hand on the image ---------------------------------------------------------------------
  const lieu = (e: PointerEvent): readonly [number, number] => {
    const b = racine.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  const prend = (e: PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary || tenue) return;
    const [x, y] = lieu(e);
    if (vue?.quoi === 'objectif') {
      const i = ordre[vue.rang]!;
      const [a, b] = [milieu(i, 0), milieu(i, 1)];
      if (!a || !b) return;
      for (const k of ['e', 'l', 'o', 's']) horloge.oublie(`s-${k}${i}`);
      S.o[i] = 1;
      S.s[i] = 1;
      tenue = { x, y, de: S.e[i]!, u: [b[0] - a[0], b[1] - a[1]] };
    } else if (vue?.quoi === 'phrase' && !joints) {
      const [a, b] = [pt(1.23, 1.4, G.hd), pt(1.23, 1.4, G.hd, { ...DROIT, dx: 1 })];
      if (!a || !b) return;
      for (const k of ['appel', 'appel2', 'p-dx', 'p-gA']) horloge.oublie(k);
      tenue = { x, y, de: P.dx, u: [b[0] - a[0], 0] };
    } else return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    sale = true;
  };
  const tire = (e: PointerEvent) => {
    if (!tenue) return;
    const [x, y] = lieu(e);
    const [ux, uy] = tenue.u;
    const k = ((x - tenue.x) * ux + (y - tenue.y) * uy) / (ux * ux + uy * uy || 1);
    if (vue?.quoi === 'objectif') {
      const i = ordre[vue.rang]!;
      const ou = serre(tenue.de + k, 0, LOIN);
      if (etatPousse(ou) !== etatPousse(S.e[i]!)) navigator.vibrate?.(8);
      S.e[i] = ou;
      S.l[i] = serre(1 - ou / (MI * 0.7), 0, 1);
    } else {
      P.dx = serre(tenue.de + k, 0, 1);
      if (P.dx < 0.015) {
        tenue = null;
        navigator.vibrate?.(14);
        joindre();
      }
    }
    sale = true;
  };
  const lache = (e: PointerEvent) => {
    if (!tenue) return;
    const [x] = lieu(e);
    const { de: parti, x: x0 } = tenue;
    tenue = null;
    sale = true;
    if (vue?.quoi === 'objectif') {
      const e2 = S.e[ordre[vue.rang]!]!;
      // A touch that moved nothing says nothing.
      if (Math.abs(e2 - parti) > 0.02) ecoute.pousse?.(etatPousse(e2));
      return;
    }
    if (P.dx < 0.45 || Math.abs(x - x0) < 4) joindre();
    else mene({ dx: 1 }, 700, { ease: doux });
  };
  const auClavier = (e: KeyboardEvent) => {
    if (!/^(Enter| |ArrowLeft|ArrowUp)$/.test(e.key)) return;
    e.preventDefault();
    joindre();
    racine.querySelector<HTMLElement>('[data-ecran][data-la] .fx-btn')?.focus();
  };
  const cibles = [main, prise];
  const gestes = [
    ['pointerdown', prend],
    ['pointermove', tire],
    ['pointerup', lache],
    ['pointercancel', lache],
  ] as const;
  for (const c of cibles)
    for (const [k, f] of gestes) c.addEventListener(k, f as (e: Event) => void);
  prise.addEventListener('keydown', auClavier);

  // ---- one clock ---------------------------------------------------------------------------------
  const mesure = () => {
    [W, H] = [racine.clientWidth, racine.clientHeight];
    const la = racine.querySelector<HTMLElement>('[data-ecran][data-la]');
    if (la) {
      const [b, r] = [la.getBoundingClientRect(), racine.getBoundingClientRect()];
      const gauche = b.left - r.left;
      place = {
        bas: Math.max(H * 0.2, Math.min(H, b.top - r.top)),
        gauche,
        cote: gauche > W * 0.3,
      };
    }
    if (P.bas === 0 || calme()) {
      horloge.oublie('p-bas');
      P.bas = place.bas;
    } else if (Math.abs(place.bas - P.bas) > 1) mene({ bas: place.bas }, 800);
    sale = true;
  };
  const perdue = (e: Event) => {
    e.preventDefault();
    gl = null;
    toile.style.visibility = 'hidden';
    sale = true;
  };
  toile.addEventListener('webglcontextlost', perdue);
  const partir = () => gl?.rends();
  window.addEventListener('pagehide', partir);
  const theme = new MutationObserver(() => (sale = true));
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  let [image, zero, avantImage] = [0, NaN, 0];
  const ecarts: number[] = [];
  const boucle = (maintenant: number) => {
    if (Number.isNaN(zero)) zero = maintenant;
    const t = maintenant - zero;
    const bouge = !horloge.repos() || sale;
    sale = false;
    horloge.avance(t);
    if (bouge) {
      peins();
      // Two images in a row while something moves: what this device needs for one. Lighter, it stays so.
      if (t > OUVERTURE_MS && t - avantImage < 400) {
        ecarts.push(t - avantImage);
        if (ecarts.length === IMAGES_MESUREES) {
          const milieuDe = ecarts.sort((a, b) => a - b)[IMAGES_MESUREES / 2]!;
          ecarts.length = 0;
          const voulue = milieuDe > TRES_LENT_MS ? 2 : milieuDe > LENT_MS ? finesse + 1 : finesse;
          finesse = Math.min(FINESSES.length - 1, Math.max(finesse, voulue));
          racine.dataset['finesse'] = String(finesse);
        }
      }
    }
    avantImage = t;
    image = requestAnimationFrame(boucle);
  };
  image = requestAnimationFrame(boucle);
  mesure();
  return {
    horloge,
    ecouter: (e) => {
      ecoute = e ?? {};
    },
    va,
    choisis: (r) => {
      if (r !== choisie) choisis(r);
    },
    temps,
    mesure,
    fini() {
      cancelAnimationFrame(image);
      theme.disconnect();
      window.removeEventListener('pagehide', partir);
      toile.removeEventListener('webglcontextlost', perdue);
      for (const c of cibles)
        for (const [k, f] of gestes) c.removeEventListener(k, f as (e: Event) => void);
      partir();
      traits.replaceChildren();
      pose.replaceChildren();
    },
  };
}
