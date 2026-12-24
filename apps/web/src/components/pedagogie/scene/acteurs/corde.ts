import { type DonneesCorde, fautesDeCorde, type Jeu } from '@/lib/pedagogie/scene-juges/corde';

import type { Attributs, FaireActeur, Kit } from '../kit';

/**
 * One thread of light: his week. A target pulls it up, trades he invents weigh on it, it snaps ; let go, it holds. Then it
 * becomes a cord of five strings, and one of them is his.
 *
 * It is a real rope (points, lengths, weights) stepped at one pace on the clock of the scene: the same week on any screen,
 * whatever its frame rate. Its words, its names and the part each moment plays are written in the card (`DonneesCorde`).
 */

const N = 72;
/** One step of the rope, whatever the screen shows ; at most this many are caught up at once. */
const PAS_MS = 1000 / 120;
const PAS_MAX = 60;
/** From any shape to its rest. */
const REPOS = 420;
const SERRE = 40;
const TOURS = 3;
const TOUR = Math.PI * 2;
/** Where each day stands on the thread ; and the hand, between two days, never on one. */
const DU = [0.09, 0.295, 0.5, 0.705, 0.91] as const;
const OBJECTIF = 0.605;
/** Three months, five years ; and where the first boss breaks: soon after the three months he held, as his sentence says. */
const AN = [0.3, 0.92] as const;
const RUPTURE = 0.44;
const MOIS = 12;
/** The invented trades: how large, how heavy. */
const TRADES = [
  { r: 9, m: 1 },
  { r: 14, m: 1.7 },
  { r: 21, m: 2.6 },
] as const;
const DEPART = 45;
/** On a phone, the size everything is drawn for: the length of the thread. */
const LONG = 346;
/** Let go, how low the thread hangs, in parts of its length ; and the air kept between it and the days under it. */
const CREUX = 0.115;
const AIR = 16;
/** A string and its name need a finger. */
const DOIGT = 44;

type Couleur = readonly [number, number, number];
/** Numbers, because the thread stands anywhere between two of them: at rest, at its limit, dead ; then the five strings. */
const THEMES = {
  sombre: {
    repos: [205, 222, 255],
    tendu: [255, 255, 255],
    mort: [92, 96, 110],
    gris: [74, 79, 96],
    creux: [30, 46, 92],
    lueur: [59, 130, 246],
    astre: [255, 255, 255],
    anneau: [220, 232, 255],
  },
  clair: {
    repos: [70, 122, 236],
    tendu: [23, 64, 190],
    mort: [158, 162, 174],
    gris: [176, 180, 194],
    creux: [196, 212, 246],
    lueur: [37, 99, 235],
    astre: [29, 78, 216],
    anneau: [42, 95, 220],
  },
} as const satisfies Record<string, Record<string, Couleur>>;
/** The glow of the thread: wide and faint to narrow and bright. */
const HALOS = [
  [46, 0.025],
  [35, 0.03],
  [26, 0.04],
  [19, 0.055],
  [13.5, 0.08],
  [9, 0.13],
  [5.6, 0.26],
] as const;
const HALOS_BRIN = [26, 18, 12.5, 8.5, 5] as const;

const mel = (a: number, b: number, x: number) => a + (b - a) * x;
const borne = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const pente = (a: number, b: number, x: number) => {
  const t = borne((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const teinte = (a: Couleur, b: Couleur = a, x = 0) =>
  `rgb(${a.map((v, i) => Math.round(mel(v, b[i]!, x))).join()})`;

type P2 = readonly [number, number];
/** A smooth line through its points. */
function chemin(pts: readonly P2[]): string {
  if (pts.length < 2) return '';
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [[x, y], [u, v]] = [pts[i]!, pts[i + 1]!];
    d += `Q${f(x)} ${f(y)} ${f((x + u) / 2)} ${f((y + v) / 2)}`;
  }
  const [x, y] = pts.at(-1)!;
  return `${d}L${f(x)} ${f(y)}`;
}
/** Half the room a name takes on the stage: close enough to keep it inside. */
const demi = (texte: string, large: boolean) => (texte.length * (large ? 8.6 : 7.6)) / 2;

interface Point {
  x: number;
  y: number;
  /** Where it was one step ago: its speed. */
  px: number;
  py: number;
}
interface Perle extends Point {
  readonly i: number;
  readonly r: number;
  m: number;
  o: number;
  libre: boolean;
  readonly e: SVGCircleElement;
}
interface Brin {
  readonly k: number;
  /** How lit it is. */
  a: number;
  choc: number;
  readonly halo: readonly SVGPathElement[];
  readonly niv: readonly SVGPathElement[];
}
const VALEURS = {
  /** The hand: its height, its place along the thread ; and where the thread hangs on the stage. */
  h: 0, hx: OBJECTIF, by: 0.34,
  /** It hangs by its own weight over names: the wider the stage, the lower it goes, so the higher it is hung. */
  pend: 0,
  /** How much of the thread is drawn, how alive it is, how pulled ; the flash of a break. */
  trace: 1, vie: 1, eclair: 0,
  /** The light that walks on it, and whether it shows ; the part of the year already lit. */
  u: 0, uo: 0, pas: 0,
  /** The ground: days, years, months ; and what links each of them to its place on the thread. */
  jo: 0, an: 0, mo: 0, tiges: 0,
  /** What is laid on the stage: the handle, the bare name of a target he cannot move, the trade to take, its name. */
  main: 0, cible: 0, prendre: 0, nom: 0,
  /** The cord, how far it has gone, its strings apart, his own alone. */
  corde: 0, front: 0, ev: 0, seul: 0,
  /** What is left of a thread that broke: where it held, and where it gave way. */
  reste: 0,
}; // prettier-ignore
type Valeurs = typeof VALEURS;

export const acteur: FaireActeur = (kit: Kit) => {
  const { svg, el, vit, doux, aise, droit, large, cadre, couleurs, reponses } = kit;
  const fautes = fautesDeCorde(kit.donnees);
  if (fautes.length > 0) throw new Error(`corde : ${fautes.join(' ; ')}`);
  const D = kit.donnees as unknown as DonneesCorde;
  const theme = () => THEMES[kit.clair() ? 'clair' : 'sombre'];

  // ---- What is drawn, from the ground up
  const mets = (e: Element, a: Attributs) => {
    for (const [k, v] of Object.entries(a)) {
      const s = typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : v;
      if (e.getAttribute(k) !== s) e.setAttribute(k, s);
    }
  };
  const defs = el('defs', {}, svg);
  const lueur = el('radialGradient', { id: 'fx-corde-lueur' }, defs);
  for (const [ou, a] of [
    [0, 0.6],
    [0.35, 0.24],
    [1, 0],
  ] as const)
    el('stop', { offset: ou, class: 'fx-scene-lueur', 'stop-opacity': a }, lueur);
  /** Along the thread, its two ends faded. */
  const longue = (id: string, plus: Attributs) => {
    const g = el('linearGradient', { id, gradientUnits: 'userSpaceOnUse', y1: 0, y2: 0 }, defs);
    const s = [0, 0.1, 0.9, 1].map((ou, i) =>
      el('stop', { offset: ou, 'stop-opacity': i % 3 ? 1 : 0.12, ...plus }, g),
    );
    return { g, s };
  };
  const gHalo = longue('fx-corde-halo', { class: 'fx-scene-lueur' });
  const gCoeur = longue('fx-corde-coeur', {});
  const [sol, halo, dessous, dessus, anneaux, astres] = [0, 1, 2, 3, 4, 5].map(() =>
    el('g', {}, svg),
  ) as [SVGGElement, SVGGElement, SVGGElement, SVGGElement, SVGGElement, SVGGElement];
  const trait = (g: Element, stroke = '') =>
    el('path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...(stroke ? { stroke } : {}) }, g); // prettier-ignore
  const halos = HALOS.map(([l, o]) => ({ l, o, e: trait(halo, 'url(#fx-corde-halo)') }));
  const fantomes = ([-1, 1] as const).map((v) => ({
    v,
    e: trait(dessous, 'url(#fx-corde-coeur)'),
  }));
  const coeur = trait(dessus, 'url(#fx-corde-coeur)');
  const pasHalo = HALOS_BRIN.map((l) => ({ l, e: trait(dessus) }));
  const pasVif = trait(dessus);
  const brins: readonly Brin[] = D.cordes.map((_, k) => ({
    k,
    a: 0.5,
    choc: 0,
    halo: HALOS_BRIN.map(() => trait(halo)),
    niv: Array.from({ length: 6 }, (_n, n) => trait(n < 3 ? dessous : dessus)),
  }));
  const gTige = el('linearGradient', { id: 'fx-corde-tige', gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0 }, defs); // prettier-ignore
  for (const [ou, a] of [[0, 0.75], [1, 0.16]] as const) el('stop', { offset: ou, class: 'fx-scene-lueur', 'stop-opacity': a }, gTige); // prettier-ignore
  const tiges = Array.from({ length: MOIS + 1 }, () => trait(sol, 'url(#fx-corde-tige)'));
  const reperes = Array.from({ length: MOIS + 1 }, () =>
    el('line', { stroke: couleurs.faible, 'stroke-width': 1.5, 'stroke-linecap': 'round' }, sol),
  );
  const clous = [0, 1].map(() => el('circle', { r: 3.2, fill: couleurs.faible }, dessus));
  /** Dotted, like what was and is no more: the thread before it broke, on each side of the break ; and the fall to its day. */
  const trace = trait(dessous, couleurs.faible);
  const chute = trait(dessous, couleurs.faible);
  const etincelles = [0, 1].map(() => el('circle', { fill: 'url(#fx-corde-lueur)' }, astres));
  const lum = el('circle', { fill: 'url(#fx-corde-lueur)' }, astres);
  const astre = el('circle', {}, astres);

  // ---- What changes
  const S: Valeurs = { ...VALEURS };
  let jeu: Jeu | null = null;
  /** A hand holds it ; the link that has given way, -1 while it holds ; it is being tied again. */
  let tenu = false;
  let casse = -1;
  let renoue = false;
  let tend = 0;
  let tendCible = 0;
  let jour = 0;
  let fini = false;
  /** The target is gone: he comes back to a thread at rest. */
  let quitte = false;
  let perles: Perle[] = [];
  let nommee = 0;
  let niveau: number | null = null;
  let ouvert = false;
  const va = (
    vers: Partial<Valeurs>,
    ms = 1200,
    { retard = 0, ease = aise }: { retard?: number; ease?: typeof aise } = {},
  ) => {
    for (const [cle, a] of Object.entries(vers) as [keyof Valeurs, number][]) {
      let de: number | null = null;
      vit(
        ms,
        (x) => {
          de ??= S[cle];
          S[cle] = mel(de, a, x);
        },
        { cle: `corde-${cle}`, retard, ease },
      );
    }
  };
  /** Later, once ; the same name again takes its place, and `personne` leaves it empty. */
  const puis = (ms: number, cle: string, fin: () => void) =>
    vit(1, () => undefined, { retard: ms, cle: `corde-puis-${cle}`, fin });
  const personne = () => undefined;
  const SUITES = ['marche', 'rompre', 'nom', 'tenir', 'tend', 'cordage', 'eteint'] as const;
  const taire = () => SUITES.forEach((s) => puis(0, s, personne));

  const pts: Point[] = Array.from({ length: N + 1 }, () => ({ x: 0, y: 0, px: 0, py: 0 }));
  const lieu = () => {
    const c = cadre();
    const [A, B, H] = [c.g + 4, c.d - 4, c.b - c.h];
    const bas = c.b - 16;
    const terre = bas - 20;
    const z = borne((B - A) / LONG, 0.8, 1.5);
    // Five strings stand in the middle of the stage ; the thread hangs where its moment needs it.
    const la = c.h + (H - 40) * S.by;
    const libre = Math.max(c.h + 20, Math.min(la, terre - AIR * z - CREUX * (B - A)));
    const y0 = mel(mel(la, libre, S.pend), c.h + H / 2 + 10, S.ev);
    return {
      c, A, B, H, y0, bas, z, terre,
      L: B - A,
      k: (B - A) / LONG,
      haut: Math.max(40, y0 - c.h - 54),
      ecart: borne(H / 5.2, DOIGT, large() ? 88 : 72),
    }; // prettier-ignore
  };
  type Lieu = ReturnType<typeof lieu>;
  const main = (l: Lieu) => ({ x: mel(l.A, l.B, S.hx), y: l.y0 - S.h * l.haut });
  const iMain = () => Math.round(S.hx * N);

  // ---- The rope
  let R: P2 = [1, 1];
  function longueurs(l: Lieu) {
    if (casse >= 0) return;
    if (!tenu) {
      R = [(l.L * 1.01) / N, (l.L * 1.01) / N];
      return;
    }
    const lache = 0.003 + 0.013 * perles.reduce((s, p) => s + p.m, 0);
    const [m, i] = [main(l), iMain()];
    R = [
      (Math.hypot(m.x - l.A, m.y - l.y0) * (1 + lache)) / i,
      (Math.hypot(l.B - m.x, m.y - l.y0) * (1 + lache * 0.4)) / (N - i),
    ];
  }
  /**
   * Another screen, or the phone turned: what stood on the stage stands at the same place of the new one. A whole thread finds its
   * rest again by itself, but what has fallen would stay where the old screen had its days.
   */
  let scene: Pick<Lieu, 'A' | 'L' | 'y0' | 'haut' | 'terre'> | null = null;
  function replacer({ A, L, y0, haut, terre }: Lieu) {
    const v = scene;
    scene = { A, L, y0, haut, terre };
    if (!v || renoue) return;
    if (v.L === L && v.A === A && (casse < 0 || (v.y0 === y0 && v.terre === terre))) return;
    const X = (x: number) => A + ((x - v.A) * L) / v.L;
    const Y = (y: number) =>
      y0 + (y - v.y0) * (y < v.y0 ? haut / v.haut : (terre - y0) / Math.max(1, v.terre - v.y0));
    for (const p of [...pts, ...perles.filter((q) => q.libre)])
      Object.assign(p, { x: X(p.x), y: Y(p.y), px: X(p.px), py: Y(p.py) });
    R = [(R[0] * L) / v.L, (R[1] * L) / v.L];
  }
  /** The thread as it stood when it gave way, in parts of the stage. */
  let tenait: readonly P2[] = [];
  /** One step: its weight, then its links ; true while something in it still moves. */
  function pas(l: Lieu): boolean {
    const libre = casse >= 0;
    const g = (libre ? 0.1 : tenu ? 0.034 : 0.05) * l.k;
    const frein = libre ? 0.986 : tenu ? 0.955 : 0.982;
    const im = iMain();
    const m = main(l);
    const poids = new Map<number, number>();
    if (!libre)
      for (const p of perles) for (const d of [-1, 0, 1]) poids.set(p.i + d, 0.16 * l.k * p.m);
    let vite = 0;
    for (let i = 1; i < N; i++) {
      const p = pts[i]!;
      const [vx, vy] = [(p.x - p.px) * frein, (p.y - p.py) * frein];
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + g + (poids.get(i) ?? 0);
      if (!libre) continue;
      if (p.x < l.A || p.x > l.B) p.x = p.px = borne(p.x, l.A, l.B);
      if (p.y > l.terre - 3) {
        p.y = p.py = l.terre - 3;
        p.px = mel(p.px, p.x, 0.3);
      }
    }
    const [bout, fin] = [pts[0]!, pts[N]!];
    const cloue = () => {
      [bout.x, bout.y, fin.x, fin.y] = [l.A, l.y0, l.B, l.y0];
    };
    for (let t = 0; t < SERRE; t++) {
      cloue();
      if (tenu && !libre) [pts[im]!.x, pts[im]!.y] = [m.x, m.y];
      for (let q = 0; q < N; q++) {
        const i = t % 2 ? N - 1 - q : q;
        if (i === casse) continue;
        const [a, b] = [pts[i]!, pts[i + 1]!];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const long = Math.hypot(dx, dy) || 1;
        const e = (long - R[i < (tenu ? im : N / 2) ? 0 : 1]) / long / 2;
        a.x += dx * e;
        a.y += dy * e;
        b.x -= dx * e;
        b.y -= dy * e;
      }
    }
    cloue();
    for (let i = 1; i < N; i++) {
      const p = pts[i]!;
      vite = Math.max(vite, Math.abs(p.x - p.px) + Math.abs(p.y - p.py));
    }
    for (const p of perles)
      if (p.libre) {
        const [r, vx, vy] = [p.r * l.z, p.x - p.px, p.y - p.py + 0.14 * l.k];
        [p.px, p.py] = [p.x, p.y];
        p.x += vx;
        p.y += vy;
        if (p.y > l.terre - r - 3) {
          p.y = l.terre - r - 3;
          p.py = p.y + vy * 0.32;
          p.px = p.x - vx * 0.8;
        }
        vite = Math.max(vite, Math.abs(p.y - p.py));
      }
    tend += (tendCible - tend) * 0.03;
    return vite > 0.004 || Math.abs(tendCible - tend) > 0.004;
  }
  const poser = (l: Lieu) => {
    longueurs(l);
    for (let i = 0; i < REPOS; i++) pas(l);
  };
  const signature = (l: Lieu) =>
    [l.A, l.B, l.y0, l.haut, l.terre, S.h, S.hx, tendCible, casse, perles.reduce((s, p) => s + p.m, 0)]
      .map((v) => v.toFixed(2))
      .join() + tenu; // prettier-ignore

  /** His hand takes the thread where it hangs: nothing jumps. */
  function saisir(hx: number) {
    const l = lieu();
    S.hx = hx;
    if (casse < 0 && ouvert) S.h = (l.y0 - pts[iMain()]!.y) / l.haut;
    tenu = true;
  }
  /** The two ends come back to each other: the same thread, before. */
  function renouer(ms: number) {
    if (casse < 0) return;
    const de = pts.map(({ x, y }) => [x, y] as const);
    renoue = true;
    va({ reste: 0 }, 300);
    vit(
      ms,
      (x) => {
        const l = lieu();
        const [m, im] = [main(l), iMain()];
        pts.forEach((p, i) => {
          const avant = i <= im;
          const t = avant ? i / im : (i - im) / (N - im);
          const vx = !tenu ? mel(l.A, l.B, i / N) : avant ? mel(l.A, m.x, t) : mel(m.x, l.B, t);
          const vy = !tenu
            ? l.y0 + Math.sin((Math.PI * i) / N) * l.L * 0.05
            : avant
              ? mel(l.y0, m.y, t)
              : mel(m.y, l.y0, t);
          p.x = p.px = mel(de[i]![0], vx, x);
          p.y = p.py = mel(de[i]![1], vy, x);
        });
      },
      {
        ease: aise,
        cle: 'corde-renouer',
        fin: () => {
          renoue = false;
          casse = -1;
        },
      },
    );
    va({ vie: 1 }, ms);
  }
  function rompre(i: number) {
    const l = lieu();
    casse = i;
    tenait = pts.map(({ x, y }): P2 => [(x - l.A) / l.L, (l.y0 - y) / l.haut]);
    va({ reste: 1 }, 900, { retard: 450 });
    tendCible = 0;
    S.eclair = 1;
    va({ eclair: 0 }, 1100, { ease: doux });
    va({ vie: 0.55 }, 1500, { retard: 250 });
    // It was stretched: it whips back.
    R = [R[0] * 0.985, R[1] * 0.985];
    pts.forEach((p, q) => {
      const pres = Math.exp(-Math.abs(q - i) / 7) * l.k;
      p.px += (q <= i ? 1.1 : -1.1) * pres;
      p.py += 0.7 * pres;
    });
    perles.forEach((p, q) => {
      const { x, y } = pts[p.i]!;
      Object.assign(p, { libre: true, x, y, px: x - (q - 1) * 0.22, py: y + 1.6 * l.k });
    });
  }
  /** What he had invented leaves the ground. */
  function balayer() {
    const vieilles = perles;
    perles = [];
    for (const [q, p] of vieilles.entries())
      vit(500, (x) => p.e.setAttribute('opacity', String(p.o * (1 - x))), {
        cle: `corde-balayer${q}`,
        fin: () => p.e.remove(),
      });
  }

  // ---- His hand
  const palier = (v: number) => D.paliers.find((p) => v <= p.a) ?? D.paliers.at(-1)!;
  const petit = () => (niveau ?? DEPART) <= D.paliers[1]!.a;
  const prise = kit.poignee(D.objectif, 'but', {
    min: 0,
    max: 100,
    pas: 4,
    lire: () => S.h * 100,
    valeurA: (_x, y) => {
      const l = lieu();
      return ((l.y0 - (y + 30)) / l.haut) * 100;
    },
    // Its own words, never a number: a screen reader would make an amount of it.
    dire: (v) => palier(v).dit.split('**')[1] ?? palier(v).dit,
    ecrire: (v) => {
      if (jeu === 'objectif') {
        va({ h: v / 100 }, 1);
        S.h = v / 100;
        niveau = Math.round(v);
        tendCible = v / 125;
        kit.dit(palier(v).dit);
        kit.pret(v > D.paliers[0]!.a);
      } else if (jeu === 'lacher' && tenu) {
        // This time it only goes down.
        const h = Math.min(S.h, v / 100);
        va({ h }, 1);
        S.h = h;
        tendCible = h / 1.25;
        if (h <= 0.04) liberer();
      }
    },
    lache: (v) => {
      if (jeu === 'objectif' && v > D.paliers[0]!.a) kit.garde('niveau', Math.round(v));
    },
  });
  // The engine lays a named handle by its right edge, this one is held by its middle: its own width is read, once it shows.
  const etiquettePrise = svg.parentElement?.querySelector<HTMLElement>('[role="slider"]');
  let largePrise = 0;
  const achat = kit.bouton(D.prendre, { touche: prendre });
  const zones = D.cordes.map((n, k) => kit.bouton('', { genre: 'zone', nom: n, touche: () => choisir(k) })); // prettier-ignore

  const jours = D.jours.map((t) => ({ vif: kit.etiquette(t), gris: kit.etiquette(t, 'gris') }));
  const durees = D.durees.map((t) => kit.etiquette(t, 'gris'));
  const mois = [kit.etiquette(D.mois[0]!), kit.etiquette(D.mois[1]!, 'gris')] as const;
  const nomPerle = kit.etiquette('');
  const nomCible = kit.etiquette(D.objectif, 'bleu');
  const noms = D.cordes.map((t) => kit.etiquette(t));

  function liberer() {
    quitte = true;
    tenu = false;
    tendCible = 0;
    va({ h: 0, main: 0 }, 500, { ease: doux });
    va({ vie: 1, pend: 1 }, 900);
    va({ u: DU[0] }, 1);
    va({ uo: 1 }, 500, { retard: 700 });
    puis(1000, 'marche', () => va({ u: DU[4] }, 4200, { ease: droit }));
    kit.dit(D.libre);
    kit.garde('libere', 1);
    kit.pret(true);
  }
  const charger = () => {
    tendCible = borne((niveau ?? DEPART) / 160 + jour * 0.07 + perles.length * 0.2);
  };
  function finir() {
    fini = true;
    va({ prendre: 0 }, 250);
    // The button gives back the words of the card: he goes on.
    kit.suite(null);
  }
  /** The next day: nothing happened, or something he made up. */
  function demain(attend: boolean) {
    if (jour === DU.length - 1) {
      finir();
      if (attend) kit.dit(D.tenu[perles.length > 0 ? 0 : 1]!);
      return;
    }
    jour++;
    const retard = attend ? 0 : 650;
    va({ u: DU[jour]! }, 900, { retard });
    // Behind, the target is further away every day.
    va({ h: S.h + (1 - S.h) * 0.2 }, 1000, { retard });
    charger();
    if (attend) kit.dit(D.attente[jour]!);
  }
  function prendre() {
    if (fini || jeu !== 'semaine') return;
    const q = perles.length;
    const { r, m } = TRADES[q as 0 | 1 | 2];
    const i = Math.round(DU[jour]! * N);
    const { x, y } = pts[i]!;
    const e = el('circle', { fill: couleurs.fond }, anneaux);
    const p: Perle = { i, r, m: 0, o: 1, libre: false, x, y, px: x, py: y, e };
    perles.push(p);
    vit(700, (v) => (p.m = m * v), { ease: doux, cle: `corde-perle${q}` });
    nommee = q;
    nomPerle.dit(D.inventes[q]!);
    S.nom = 0;
    va({ nom: 1 }, 450, { retard: 120 });
    kit.dit(q === 2 && petit() ? D.petit : D.pris[q]!);
    kit.garde('inventes', perles.length);
    if (q < 2) return demain(false);
    finir();
    tendCible = 1;
    puis(950, 'rompre', () => {
      rompre(i + 1);
      va({ uo: 0 }, 400);
    });
    puis(1150, 'nom', () => va({ nom: 0 }, 500));
  }

  // ---- Five strings, one of them his
  const allumer = (k: number | null, ms = 600) => {
    for (const b of brins) {
      const de = b.a;
      const a = k === null ? 0.4 : b.k === k ? 1 : 0.14;
      vit(ms, (x) => (b.a = mel(de, a, x)), { cle: `corde-brin${b.k}` });
    }
  };
  function choisir(k: number) {
    if (jeu !== 'cordes') return;
    const b = brins[k]!;
    allumer(k);
    vit(1500, (x) => (b.choc = 1 - x), { cle: `corde-choc${k}`, ease: doux });
    zones.forEach((z, i) => z.etat(i === k ? 'allume' : 'eteint'));
    kit.garde('theme', k);
    kit.dit(D.questions[k]!);
    kit.pret(true);
  }
  const sien = () => (typeof reponses['theme'] === 'number' ? reponses['theme'] : null);

  // ---- One image
  let dernier = 0;
  let vue = '';
  /** Nothing moves in the rope any more: it is not stepped again before something pulls on it. */
  let dort = false;
  let foyer: P2 = [0, 0];
  const arc = (i: number, im: number) =>
    Math.abs(Math.sin(Math.PI * (i < im ? i / im : (i - im) / Math.max(1, N - im))));
  function avancer(l: Lieu, t: number) {
    if (!ouvert) {
      ouvert = true;
      pts.forEach((p, i) => {
        p.x = p.px = mel(l.A, l.B, i / N);
        p.y = p.py = l.y0;
      });
      poser(l);
      dernier = t;
    }
    replacer(l);
    if (renoue) {
      dernier = t;
      return;
    }
    const s = signature(l);
    if (kit.calme()) {
      if (s !== vue) poser(l);
      vue = s;
      dernier = t;
      return;
    }
    if (s !== vue) dort = false;
    vue = s;
    dernier = Math.max(dernier, t - PAS_MAX * PAS_MS);
    longueurs(l);
    let bouge = !dort;
    for (; t - dernier >= PAS_MS; dernier += PAS_MS) if (!dort) bouge = pas(l);
    dort = !bouge;
  }

  /** The thread becomes a cord of five, then five strings. */
  function toron(l: Lieu, fil: readonly P2[], t: number, c: (typeof THEMES)['sombre' | 'clair']) {
    const la = S.corde > 0.01 || S.ev > 0.01;
    for (const b of brins)
      for (const e of [...b.niv, ...b.halo]) e.style.display = la ? '' : 'none';
    if (!la) return;
    const calme = kit.calme();
    const fin = S.ev > 0.95 ? 48 : large() ? 190 : 132;
    const base = Array.from({ length: fin + 1 }, (_, j) => {
      const x = (j / fin) * N;
      const i = Math.min(N - 1, Math.floor(x));
      const [a, b] = [fil[i]!, fil[i + 1]!];
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [
        mel(a[0], b[0], x - i),
        mel(a[1], b[1], x - i),
        (a[1] - b[1]) / n,
        (b[0] - a[0]) / n,
      ] as const;
    });
    const choisie = sien();
    for (const b of brins) {
      const niv: P2[][][] = b.niv.map(() => []);
      const tout: P2[] = [];
      let cour: P2[] = [];
      let cote = -1;
      for (let j = 0; j <= fin; j++) {
        const u = j / fin;
        const [x, y, nx, ny] = base[j]!;
        const ph = TOUR * (TOURS * u * mel(0.55, 1, borne(l.k - 0.6)) + b.k / D.cordes.length);
        const env = pente(0, 0.1, S.front - u) * pente(0, 0.12, u) * pente(1, 0.88, u);
        const tors = S.corde * env * 8.4 * l.z * Math.sin(ph) * (1 - S.ev);
        const ventre = Math.sin(Math.PI * u);
        const souffle = calme ? 0 : 2 * l.z * ventre * Math.sin(t / 900 + b.k * 1.3 + u * 3);
        const eventail = S.ev * ((b.k - 2) * l.ecart * (1 - S.seul) + l.y0 - y + souffle);
        const choc = calme ? 0 : b.choc * 7 * l.z * ventre * Math.sin(t * 0.068);
        const p = [x + nx * tors, y + ny * tors + eventail + choc] as const;
        // Six depths, so that a string passes over then under the others.
        const devant = Math.max(borne(S.ev * 2), 1 - pente(0, 0.4, env));
        const n = Math.min(5, Math.floor(mel((Math.cos(ph) + 1) * 3, 5.5, devant)));
        tout.push(p);
        if (n === cote) cour.push(p);
        else {
          if (cote >= 0) cour.push(p);
          cour = [p];
          niv[n]!.push(cour);
          cote = n;
        }
      }
      const part = S.front > 0.5 ? 1 : pente(0, 0.05, S.front);
      const reste = b.k === choisie ? 1 : 1 - S.seul;
      const vu = borne(Math.max(S.corde * 1.4 * part, S.ev)) * reste;
      const haut = c.gris.map((v, i) => mel(v, (b.a > 0.5 ? c.tendu : c.repos)[i]!, borne(b.a)));
      b.niv.forEach((e, n) =>
        mets(e, {
          d: niv[n]!.map(chemin).join(''),
          stroke: teinte(c.creux, haut as unknown as Couleur, n / 5),
          'stroke-width': mel(1.5, mel(1.7, 2.7, pente(0.5, 1, b.a)), n / 5) * l.z,
          opacity: vu,
        }),
      );
      const fort = vu * mel(0.12, 1.5, pente(0.45, 1, b.a)) * (kit.clair() ? 0.55 : 1);
      const d = fort > 0.3 || S.ev < 0.95 ? chemin(tout) : '';
      const leger = kit.leger();
      b.halo.forEach((e, i) => {
        const w = HALOS_BRIN[i]!;
        mets(e, {
          d: leger === 0 || i === 4 || (leger === 1 && i === 2) ? d : '',
          stroke: teinte(c.lueur),
          'stroke-width': w * l.z,
          opacity: borne(fort / w),
        });
      });
    }
  }

  /** The ground under the thread: his days, the years of a boss, or his twelve months. */
  function peindreSol(l: Lieu, hauteurA: (u: number) => number) {
    const quoi = S.mo > 0.02 ? 'mo' : S.an > 0.02 ? 'an' : 'jo';
    const us =
      quoi === 'mo' ? reperes.map((_, i) => i / MOIS) : quoi === 'an' ? [0, ...AN] : [...DU];
    reperes.forEach((e, i) => {
      const u = us[i];
      const x = mel(l.A, l.B, u ?? 0);
      const y1 = l.terre - (quoi === 'mo' && i === 1 ? 5 : 0);
      mets(e, { x1: x, x2: x, y1, y2: l.terre + 5, opacity: u === undefined ? 0 : S[quoi] * 0.55 });
      // The two ends of a year are only the nails of the thread: nothing to link there but the days, the months, the years named.
      const force =
        u === undefined || (u === 0 && i === 0) || S.tiges < 0.01 ? 0 : S.tiges * S[quoi];
      const de = force > 0 ? hauteurA(u!) + 16 * l.z : 0;
      // The one he comes to is lit ; the thread has not reached the others yet.
      const vive = quoi === 'mo' && i > 1 ? 0.45 : 1;
      mets(tiges[i]!, { d: force > 0 && de < l.terre - 14 ? `M${x.toFixed(1)} ${de.toFixed(1)}V${(l.terre - 6).toFixed(1)}` : '', 'stroke-width': 1.4 * l.z, opacity: force * vive }); // prettier-ignore
    });
    // Broken, the day it gave way stays lit: its place on the ground is under the break.
    const vif =
      S.uo > 0.3 ? Math.round((S.u - DU[0]) / 0.205) : casse >= 0 && S.reste > 0.4 ? jour : -1;
    jours.forEach((n, i) => {
      const x = mel(l.A, l.B, DU[i]!);
      n.vif.place(x, l.bas, i === vif ? S.jo : 0);
      n.gris.place(x, l.bas, i === vif ? 0 : S.jo);
    });
    durees.forEach((n, i) => n.place(mel(l.A, l.B, AN[i]!), l.bas, S.an));
    mois[0].place(mel(l.A, l.B, 1 / MOIS), l.bas, S.mo);
    mois[1].place(l.B + 4, l.bas, S.mo, 'd');
  }

  function peins(t: number) {
    const l = lieu();
    const c = theme();
    const [clair, calme] = [kit.clair(), kit.calme()];
    avancer(l, t);
    const entier = casse < 0;
    const im = tenu ? iMain() : N;
    const vib = calme || !entier ? 0 : pente(0.42, 1, tend) * 3.4 * l.z;
    const souffle = calme || !entier ? 0 : (1 - pente(0.05, 0.3, tend)) * 2.6 * l.z;
    const fil = pts.map(({ x, y }, i): P2 => {
      const u = i / N;
      const onde = Math.sin(t * 0.074 + (i < im ? 0 : 1.7)) * (1 + 0.3 * Math.sin(t * 0.0023));
      const lent =
        Math.sin(Math.PI * u) * Math.sin(t / 1050) +
        0.5 * Math.sin(TOUR * u) * Math.sin(t / 760 + 1);
      return [x, y + arc(i, im) * vib * onde + souffle * lent];
    });
    const d = entier
      ? chemin(S.trace < 1 ? fil.slice(0, Math.max(2, Math.ceil(S.trace * N) + 1)) : fil)
      : chemin(fil.slice(0, casse + 1)) + chemin(fil.slice(casse + 1));
    const un = borne(1 - borne(S.corde * 1.4) * (S.front > 0.5 ? 1 : 0) - S.ev);
    for (const { g } of [gHalo, gCoeur]) mets(g, { x1: l.A, x2: l.B });
    const vivante =
      S.vie < 0.99
        ? teinte(c.mort, c.repos, borne((S.vie - 0.3) / 0.7))
        : teinte(c.repos, c.tendu, tend);
    gCoeur.s.forEach((s, i) =>
      mets(s, { 'stop-color': vivante, 'stop-opacity': i % 3 === 0 && entier ? 0.12 : 1 }),
    );
    mets(coeur, { d, 'stroke-width': mel(3.1, 1.5, tend) * l.z, opacity: un });
    // A slow device: the glow in fewer layers, each one stronger, then in a single one.
    const reste = [1, 2, 4][kit.leger()]!;
    for (const [i, h] of halos.entries())
      mets(h.e, {
        d: i % reste === reste - 1 || reste === 1 ? d : '',
        'stroke-width': h.l * l.z * mel(0.8, 1.25, tend),
        opacity:
          un * h.o * reste * pente(0.28, 1, S.vie) * mel(0.75, 1.5, tend) * (clair ? 0.62 : 1),
      });
    const flou = entier ? pente(0.36, 1, tend) : 0;
    for (const f of fantomes)
      mets(f.e, {
        d: flou > 0.02 ? chemin(pts.map((p, i): P2 => [p.x, p.y + f.v * flou * 7.5 * l.z * arc(i, im)])) : '',
        'stroke-width': 1.1 * l.z,
        opacity: flou * 0.42 * un,
      }); // prettier-ignore
    const fait = S.pas > 0.01 ? chemin(fil.slice(0, Math.max(2, Math.round(S.pas * N) + 1))) : '';
    mets(pasVif, { d: fait, stroke: teinte(c.astre), 'stroke-width': 3.6 * l.z });
    for (const h of pasHalo)
      mets(h.e, {
        d: fait,
        stroke: teinte(c.lueur),
        'stroke-width': h.l * l.z,
        opacity: (1.6 / h.l) * (clair ? 0.55 : 1),
      });
    toron(l, fil, t, c);
    clous.forEach((e, i) =>
      mets(e, {
        cx: i ? l.B : l.A,
        cy: l.y0,
        opacity: (i ? pente(0.97, 1, S.trace) : 1) * (1 - S.ev),
      }),
    );
    etincelles.forEach((e, i) => {
      const [x, y] = fil[Math.min(N, Math.max(0, casse) + i)]!;
      mets(e, { cx: x, cy: y, r: (30 + 40 * S.eclair) * l.z, opacity: entier ? 0 : S.eclair });
    });

    // Where the thread held, and the day it gave way: the break is read on the whole of it, not on two ends hanging at the edges.
    const force = casse >= 0 ? S.reste : 0;
    const avant =
      force > 0.01 ? tenait.map(([u, v]): P2 => [mel(l.A, l.B, u), l.y0 - v * l.haut]) : [];
    const [cx, cy] = avant[casse] ?? [0, 0];
    const points = {
      'stroke-width': 1.8 * l.z,
      'stroke-dasharray': `0.1 ${(6.5 * l.z).toFixed(1)}`,
    };
    mets(trace, { ...points, d: chemin(avant.slice(0, Math.max(0, casse - 1))) + chemin(avant.slice(casse + 3)), opacity: force }); // prettier-ignore
    mets(chute, { ...points, d: force > 0.01 ? `M${cx.toFixed(1)} ${(cy + 14 * l.z).toFixed(1)}V${(l.terre - 4).toFixed(1)}` : '', opacity: force * 0.8 }); // prettier-ignore

    // The trades he has invented, and the name of the last one: under its ring, never on the thread, never off the stage.
    for (const p of perles) {
      if (!p.libre) [p.x, p.y] = fil[p.i]!;
      mets(p.e, {
        cx: p.x,
        cy: p.y,
        r: p.r * l.z * (0.4 + 0.6 * borne(p.m)),
        stroke: p.libre ? couleurs.faible : teinte(c.anneau),
        'stroke-width': 2.2 * l.z,
        opacity: p.o,
      });
    }
    const q = perles[nommee];
    const achatY = Math.min(l.terre - 38, l.y0 + 84 * l.z);
    const surFil = (u: number): P2 => {
      const x = borne(u) * N;
      const i = Math.min(N - 1, Math.floor(x));
      const [a, b] = [fil[i]!, fil[i + 1]!];
      return [mel(a[0], b[0], x - i), mel(a[1], b[1], x - i)];
    };
    if (q) {
      const w = demi(D.inventes[nommee]!, large());
      const x = borne(q.x + (nommee === 2 ? 16 : 0), l.c.g + w, l.c.d - w);
      const sous = Math.max(q.y + q.r * l.z + 15, surFil((q.x - w - l.A) / l.L)[1] + 16);
      // On a low stage nothing is left between the ring and what stands under it: its name goes over it.
      const plein = S.prendre > 0.1 ? achatY - DOIGT / 2 - 10 : l.terre - 8;
      nomPerle.place(x, sous > plein ? q.y - q.r * l.z - 14 : sous, S.nom);
    } else nomPerle.place(0, 0, 0);

    const [ux, uy] = surFil(S.u);
    mets(astre, { cx: ux, cy: uy, r: 5.6 * l.z, fill: teinte(c.astre), opacity: S.uo });
    mets(lum, { cx: ux, cy: uy, r: 30 * l.z, opacity: S.uo * (clair ? 0.7 : 1) });
    mets(gTige, { y1: l.y0 - 20, y2: l.terre });
    peindreSol(l, (u) => avant[Math.round(u * N)]?.[1] ?? surFil(u)[1]);

    const m = main(l);
    prise.place(m.x + largePrise / 2, m.y - 30, S.main);
    if (S.main > 0.02 && etiquettePrise && etiquettePrise.offsetWidth !== largePrise) {
      largePrise = etiquettePrise.offsetWidth;
      prise.place(m.x + largePrise / 2, m.y - 30, S.main);
    }
    nomCible.place(m.x, m.y - (large() ? 22 : 18), S.cible);
    const w = demi(D.prendre, true) + 20;
    achat.taille(w * 2, DOIGT);
    achat.place(borne(mel(l.A, l.B, S.u), l.c.g + w, l.c.d - w), achatY, S.prendre);
    const choisie = sien();
    const la = pente(0.6, 1, S.ev);
    noms.forEach((n, k) => {
      const y = l.y0 + (k - 2) * l.ecart * (1 - S.seul);
      const eteint = choisie !== null && choisie !== k;
      n.place(l.A, y - (large() ? 17 : 14), la * (eteint ? 0.5 * (1 - S.seul) : 1), 'g');
      zones[k]!.taille(l.L + 8, l.ecart);
      zones[k]!.place((l.A + l.B) / 2, y - 8, jeu === 'cordes' ? la : 0);
    });
    foyer = !entier
      ? [(l.A + l.B) / 2, l.y0]
      : tenu
        ? [m.x, mel(m.y, l.y0, 0.4)]
        : S.uo > 0.3
          ? [ux, uy]
          : [(l.A + l.B) / 2, l.y0];

    // At rest the stage is painted a few times a second ; what falls, trembles or rings needs every image.
    const vif = !dort || vib > 0.05 || brins.some((b) => b.choc > 0.02);
    if (!calme && vif) vit(120, personne, { cle: 'corde-eveil' });
  }

  // ---- What each moment plays
  const entrees: Record<Jeu, (juste: boolean) => void> = {
    vient() {
      Object.assign(S, { trace: 0, u: 0, uo: 0 });
      tenu = false;
      tendCible = 0;
      renouer(900);
      va({ uo: 1 }, 300, { retard: 200 });
      va({ trace: 1, u: 1 }, 2300, { retard: 300 });
      puis(2500, 'eteint', () => va({ uo: 0 }, 700));
      va({ main: 0 }, 300);
      va({ by: 0.34, pend: 1 }, 1100);
      va({ jo: 1, tiges: 1 }, 900, { retard: 1500 });
    },
    objectif() {
      balayer();
      if (casse >= 0) S.h = 0;
      saisir(OBJECTIF);
      renouer(900);
      va({ by: 0.86, jo: 1, uo: 0, vie: 1 }, 1100);
      va({ main: 1 }, 600, { retard: 700 });
      va({ h: 0.08 }, 1100, { retard: 500, ease: doux });
      tendCible = 0;
      niveau = null;
      kit.reserve(D.paliers.map((p) => p.dit));
      kit.pret(false);
    },
    semaine() {
      const gardee = reponses['niveau'];
      niveau ??= typeof gardee === 'number' ? gardee : DEPART;
      balayer();
      if (!tenu) saisir(OBJECTIF);
      renouer(900);
      jour = 0;
      fini = quitte = false;
      // This week the target is set: a name in the air, nothing to hold. Only what answers looks like a button.
      va({ main: 0 }, 250);
      va({ cible: 1 }, 500, { retard: 250 });
      va({ h: niveau / 100, by: 0.62, jo: 1, vie: 1 }, 900);
      va({ u: DU[0] }, 1);
      va({ uo: 1 }, 500, { retard: 500 });
      va({ prendre: 1 }, 500, { retard: 900 });
      charger();
      kit.reserve([...D.attente, ...D.pris, ...D.tenu, ...(petit() ? [D.petit] : [])]);
      kit.garde('inventes', 0);
      kit.suite(D.attendre);
      kit.dit(D.attente[0]!);
    },
    lacher() {
      balayer();
      kit.reserve([D.libre]);
      if (quitte) {
        va({ jo: 1, by: 0.8, an: 0 }, 900);
        return liberer();
      }
      if (casse >= 0) S.h = Math.max(S.h, 0.3);
      if (!tenu) saisir(OBJECTIF);
      va({ h: Math.max(S.h, 0.3) }, 900);
      tenu = true;
      renouer(1300);
      va({ main: 1, jo: 1, by: 0.8, vie: 1 }, 900);
      va({ uo: 0, an: 0 }, 300);
      tendCible = Math.max(S.h, 0.3) / 1.25;
      kit.pret(false);
    },
    patrons(juste) {
      balayer();
      tenu = false;
      tendCible = 0;
      renouer(900);
      va({ main: 0, jo: 0, ev: 0, seul: 0 }, 500);
      va({ by: 0.5, vie: 1, pend: 1 }, 1200);
      va({ an: 1, tiges: 1 }, 700, { retard: 600 });
      for (const b of brins) b.a = 0.72;
      if (juste) {
        // He had already found it: the cord is there.
        va({ corde: 1, front: 1.05, uo: 0 }, 300);
        return;
      }
      va({ corde: 0, front: 0, uo: 0 }, 300);
      va({ u: 0.02 }, 1, { retard: 620 });
      puis(750, 'marche', () => va({ uo: 1 }, 500));
    },
    cordes() {
      const k = sien();
      tenu = false;
      tendCible = 0;
      renouer(600);
      va({ an: 0, uo: 0, jo: 0, main: 0, mo: 0, pas: 0 }, 400);
      va({ corde: 1, front: 1.05, vie: 1 }, 1);
      va({ by: 0.56, seul: 0 }, 1200);
      va({ ev: 1 }, 1700, { retard: 200 });
      allumer(k, 1200);
      zones.forEach((z, i) => z.etat(i === k ? 'allume' : 'eteint'));
      kit.reserve(D.questions);
      if (k !== null) kit.dit(D.questions[k]!);
      kit.pret(k !== null);
    },
    ecrit() {
      tenu = false;
      tendCible = 0;
      renouer(600);
      va({ an: 0, uo: 0, jo: 0, main: 0, mo: 0, pas: 0 }, 400);
      va({ corde: 1, front: 1.05, vie: 1 }, 1);
      va({ ev: 1, seul: 1 }, 1200, { retard: 100 });
      allumer(sien(), 900);
    },
    demain() {
      tenu = false;
      tendCible = 0;
      renouer(600);
      va({ an: 0, jo: 0, main: 0 }, 300);
      va({ ev: 0, by: 0.38, pend: 1 }, 1300);
      va({ corde: 0, front: 0 }, 700, { retard: 1000 });
      va({ vie: 0.45 }, 1400, { retard: 700 });
      va({ mo: 1, tiges: 1 }, 800, { retard: 1400 });
      va({ u: 0, pas: 0 }, 1);
      va({ uo: 1 }, 600, { retard: 1900 });
      puis(2200, 'marche', () => va({ u: 1 / MOIS, pas: 1 / MOIS }, 1300));
      allumer(sien(), 400);
    },
  };
  /** The two bosses ; what its image needs before the answer is said. */
  function repondre(juste: boolean): number {
    const d = casse >= 0 ? 900 : 0;
    va({ corde: 0, front: 0, h: 0 }, 1);
    va({ u: 0.02 }, 1);
    // The one who pulls has the thread where his hand works ; the one who waits lets it hang.
    va({ uo: 1, vie: 1, pend: juste ? 1 : 0 }, 300);
    tenu = false;
    tendCible = 0;
    renouer(900);
    if (juste) {
      for (const b of brins) b.a = 0.72;
      puis(d + 300, 'cordage', () => {
        S.corde = 1;
        va({ u: 0.98, front: 1.05 }, 2600, { ease: droit });
      });
      puis(d + 2900, 'eteint', () => va({ uo: 0 }, 600));
      return d + 2900;
    }
    puis(d, 'tenir', () => {
      saisir(AN[0]);
      va({ u: AN[0], h: 0.85 }, 1000);
    });
    puis(d + 500, 'tend', () => (tendCible = 0.95));
    puis(d + 1100, 'marche', () => va({ u: RUPTURE }, 1400, { ease: droit }));
    puis(d + 2500, 'rompre', () => {
      rompre(Math.round(RUPTURE * N));
      tenu = false;
      S.hx = OBJECTIF;
      va({ h: 0 }, 1);
      va({ uo: 0 }, 300);
    });
    return d + 2700;
  }

  return {
    vivant: true,
    peins,
    foyer: () => foyer,
    avantSuite() {
      if (jeu !== 'semaine' || fini) return false;
      demain(true);
      return true;
    },
    etat(moment, { entree, juste }) {
      const e = D.etats[moment];
      if (!e) return undefined;
      taire();
      if (!entree) return e.joue === 'patrons' ? repondre(juste === true) : undefined;
      jeu = e.joue;
      if (jeu !== 'semaine') va({ prendre: 0, nom: 0, cible: 0 }, 300);
      if (jeu !== 'demain') va({ mo: 0, pas: 0 }, 300);
      va({ tiges: 0 }, 300);
      va({ pend: 0 }, 900);
      entrees[jeu](juste === true);
      return undefined;
    },
  };
};
