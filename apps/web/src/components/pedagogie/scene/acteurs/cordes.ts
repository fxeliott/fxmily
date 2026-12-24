import { aise, doux, type Allure, type Horloge } from '../horloge';
import { creerSvg } from '../kit';

/**
 * The image of a question, from end to end: strings. An answer rests on its string ; how sure he is, he holds it so far: what
 * is held is straight and blue, the rest trembles ; right, it lights ; wrong, it lets go ; the twelve of a test gather by
 * certainty and fall by what each one had promised for nothing.
 *
 * It draws and nothing else: where a string stands is read in the page at each image (`Ancre`), so a turn of the phone, a
 * letter grown or a scroll needs no word from anyone. Its colours are classes: a change of theme needs no new drawing. An
 * svg, never a canvas nor the graphics card: leaving the page gives everything back.
 */
export interface Ancre {
  readonly x0: number;
  readonly x1: number;
  readonly y: number;
}
export type Lieu = () => Ancre | null;

export interface EtatDeCorde {
  /** How wide it trembles past what is held, in pixels. */
  amp: number;
  /** How low it hangs, let go. */
  sag: number;
  /** How far its end falls (the mirror). */
  chute: number;
  /** The part of it that is held, from its start: 0 to 1. */
  tenu: number;
  bleu: number;
  o: number;
  ep: number;
  /** How much of it is drawn, from its start. */
  long: number;
}
const REPOS: EtatDeCorde = { amp: 0, sag: 0, chute: 0, tenu: 1, bleu: 0, o: 0, ep: 1.4, long: 1 };

export interface Corde {
  readonly etat: EtatDeCorde;
  /** Another place, at once ; or in `ms`, from where it is. */
  readonly suit: (lieu: Lieu | null, ms?: number, retard?: number) => void;
  readonly mene: (vers: Partial<EtatDeCorde>, ms?: number, retard?: number, ease?: Allure) => void;
  readonly pose: (etat: Partial<EtatDeCorde>) => void;
  /** Where it stands now ; null out of the page. */
  readonly ou: () => Ancre | null;
}
/** The light he slides along his string. */
export interface Perle {
  x: number;
  cible: number;
  tenue: boolean;
  y: () => number;
  readonly montre: (o: number, ms?: number, retard?: number) => void;
  readonly grossit: (r: number) => void;
}
export interface Cordes {
  readonly corde: (nom: string) => Corde;
  /** Every string whose name is not kept goes out. */
  readonly eteins: (gardees?: readonly string[], ms?: number) => void;
  readonly perle: Perle;
  /** Lights over the strings: the ends of the mirror. */
  readonly bout: (nom: string, lieu: () => readonly [number, number, number] | null) => void;
  readonly sansBouts: () => void;
  readonly peins: (t: number, dt: number) => void;
  /** Something trembles though nothing plays. */
  readonly vivant: () => boolean;
}

/** How fine it is drawn: whole, then lighter, then still, by what the device can do (`allegement`). */
export type Finesse = 0 | 1 | 2;
const POINTS = [44, 28, 18] as const;
const EVENTAIL = [-1, -0.72, -0.4, 0, 0.4, 0.72, 1] as const;
/** The glow is a few wide strokes, never a filter: a blur costs a phone its whole image. */
const LUEURS = [
  [30, 0.035],
  [21, 0.05],
  [14, 0.075],
  [8.5, 0.13],
  [5, 0.26],
] as const;

/** The path of a string: straight, hanging, trembling or fallen. Pure. */
export function tracer(
  { x0, x1, y }: Ancre,
  e: Pick<EtatDeCorde, 'amp' | 'sag' | 'chute' | 'tenu'>,
  part: number,
  t: number,
  phase: number,
  points: number,
  jusque = 1,
): string {
  let d = '';
  for (let i = 0; i <= points; i++) {
    const brut = i / points;
    const u = Math.min(brut, jusque);
    let [x, v] = [x0 + (x1 - x0) * u, y];
    if (e.chute) {
      // The curve of the drawing of the mirror (dessin-de-certitude.ts), to the scale of the screen.
      const m = 1 - u;
      x = x0 + (x1 - x0) * (3 * m * m * u * 0.375 + 3 * m * u * u * 0.635 + u ** 3);
      v = y + e.chute * (3 * m * u * u + u ** 3);
    }
    if (e.sag) v += e.sag * 4 * u * (1 - u);
    if (part && u > e.tenu) {
      const w = (u - e.tenu) / (1 - e.tenu || 1);
      v += part * e.amp * (Math.sin(Math.PI * w) + 0.3 * Math.sin(2 * Math.PI * w) * Math.sin(t / 620 + phase)); // prettier-ignore
    }
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${v.toFixed(1)}`;
    if (brut >= jusque) break;
  }
  return d;
}

/** Past these gaps between two images while something moves, the drawing gives way: never the words, never the gestures. */
export function allegement(ecarts: readonly number[]): Finesse {
  if (ecarts.length < 12) return 0;
  const milieu = [...ecarts].sort((a, b) => a - b)[ecarts.length >> 1]!;
  return milieu > 80 ? 2 : milieu > 36 ? 1 : 0;
}

let rang = 0;
export function creerCordes(
  svg: SVGSVGElement,
  horloge: Horloge,
  calme: () => boolean,
  finesse: () => Finesse,
): Cordes {
  const plan = creerSvg('g', { class: 'fx-cordes' }, svg);
  const dessus = creerSvg('g', {}, svg);
  type Interne = Corde & { readonly peins: (t: number) => void; readonly tremble: () => boolean };
  const toutes = new Map<string, Interne>();

  const creer = (nom: string): Interne => {
    const g = creerSvg('g', { opacity: 0 }, plan);
    const phase = toutes.size * 1.7;
    const lueurs = LUEURS.map(([l]) => creerSvg('path', { class: 'fx-corde-lueur', 'stroke-width': l }, g)); // prettier-ignore
    const eventail = EVENTAIL.map(() => creerSvg('path', { class: 'fx-corde-fil', 'stroke-width': 1 }, g)); // prettier-ignore
    // Two strokes of one place: the white one goes out as the blue one comes, so no colour is ever computed.
    const fil = creerSvg('path', { class: 'fx-corde-fil' }, g);
    const bleu = creerSvg('path', { class: 'fx-corde-bleu' }, g);
    const etat: EtatDeCorde = { ...REPOS };
    let lieu: Lieu | null = null;
    let de: Ancre | null = null;
    let k = 1;
    const ou = () => {
      const la = lieu?.() ?? null;
      if (!la || !de || k >= 1) return la;
      const entre = (c: keyof Ancre) => de![c] + (la[c] - de![c]) * k;
      return { x0: entre('x0'), x1: entre('x1'), y: entre('y') };
    };
    const doute = () => etat.amp > 0.35 && etat.tenu < 0.995 && etat.o > 0.01;
    return {
      etat,
      ou,
      tremble: () => lieu !== null && doute(),
      suit(vers, ms = 0, retard = 0) {
        de = ms > 0 ? ou() : null;
        lieu = vers;
        k = de ? 0 : 1;
        if (de) horloge.vit(ms, (x) => (k = x), { ease: aise, retard, cle: `${nom} k` });
        else horloge.oublie(`${nom} k`);
      },
      mene(vers, ms = 600, retard = 0, ease = doux) {
        for (const [c, v] of Object.entries(vers) as [keyof EtatDeCorde, number][]) {
          let depart: number | null = null;
          horloge.vit(
            ms,
            (x) => {
              depart ??= etat[c];
              etat[c] = depart + (v - depart) * x;
            },
            { ease, retard, cle: `${nom} ${c}` },
          );
        }
      },
      pose(e) {
        for (const c of Object.keys(e)) horloge.oublie(`${nom} ${c}`);
        Object.assign(etat, e);
      },
      peins(t) {
        const la = etat.o > 0.01 ? ou() : null;
        g.setAttribute('opacity', la ? etat.o.toFixed(3) : '0');
        if (!la) return;
        const f = finesse();
        const a = etat.long < 1 ? { ...la, x1: la.x0 + (la.x1 - la.x0) * etat.long } : la;
        const n = POINTS[f];
        const w = calme() || f === 2 ? 0 : t;
        const tremble = doute();
        eventail.forEach((e, i) => {
          const vu = tremble && (f === 0 || i % 3 === 0);
          const part = EVENTAIL[i]! * (0.86 + 0.14 * Math.sin((w / 1000) * 1.7 + i + phase));
          e.setAttribute('d', vu ? tracer(a, etat, part, w, phase, n) : '');
          e.setAttribute('opacity', i === 0 || i === 6 ? '0.62' : '0.3');
        });
        const d = tracer(a, etat, 0, w, phase, n, tremble ? etat.tenu : 1);
        const epais = (etat.ep + etat.bleu * 1.1).toFixed(2);
        for (const [e, o] of [
          [fil, 1 - etat.bleu],
          [bleu, etat.bleu],
        ] as const) {
          e.setAttribute('d', o > 0.01 ? d : '');
          e.setAttribute('opacity', o.toFixed(3));
          e.setAttribute('stroke-width', epais);
        }
        const l = etat.bleu * etat.bleu;
        lueurs.forEach((e, i) => {
          const vue = l > 0.02 && (f === 0 || i >= 3);
          e.setAttribute('d', vue ? d : '');
          e.setAttribute('opacity', (LUEURS[i]![1] * l).toFixed(3));
        });
      },
    };
  };
  const corde = (nom: string): Interne => {
    const la = toutes.get(nom) ?? creer(nom);
    toutes.set(nom, la);
    return la;
  };

  // The light: a white head on a glow that a gradient makes, and that no blur computes. One of its own for each stage.
  const lumiere = creerSvg('g', { opacity: 0 }, dessus);
  const id = `fx-perle-${(rang += 1)}`;
  const degrade = creerSvg('radialGradient', { id }, creerSvg('defs', {}, dessus));
  for (const [offset, o] of [
    [0, 0.95],
    [0.28, 0.6],
    [0.55, 0.2],
    [1, 0],
  ] as const)
    creerSvg('stop', { offset, class: 'fx-perle-lueur', 'stop-opacity': o }, degrade);
  creerSvg('circle', { r: 46, fill: `url(#${id})` }, lumiere);
  creerSvg('circle', { r: 11, class: 'fx-perle' }, lumiere);
  const vu = { o: 0, r: 1 };
  const glisse = (c: 'o' | 'r', v: number, ms: number, retard = 0) => {
    let depart: number | null = null;
    horloge.vit(ms, (x) => (vu[c] = (depart ??= vu[c]) + (v - depart) * x), { retard, cle: `perle ${c}` }); // prettier-ignore
  };
  const perle: Perle = {
    x: 0,
    cible: 0,
    tenue: false,
    y: () => 0,
    montre: (o, ms = 300, retard = 0) => glisse('o', o, ms, retard),
    grossit: (r) => glisse('r', r, 220),
  };

  const bouts = new Map<string, { e: SVGCircleElement; lieu: () => readonly [number, number, number] | null }>(); // prettier-ignore
  return {
    corde,
    perle,
    eteins(gardees = [], ms = 320) {
      for (const [nom, c] of toutes) if (!gardees.includes(nom)) c.mene({ o: 0 }, ms);
    },
    bout(nom, lieu) {
      if (!bouts.has(nom))
        bouts.set(nom, { e: creerSvg('circle', { r: 5, class: 'fx-perle' }, dessus), lieu });
    },
    sansBouts() {
      for (const { e } of bouts.values()) e.remove();
      bouts.clear();
    },
    peins(t, dt) {
      // It has weight: it follows the hand, never glued under the finger.
      perle.x += (perle.cible - perle.x) * (calme() ? 1 : 1 - Math.exp(-dt / (perle.tenue ? 60 : 110))); // prettier-ignore
      for (const c of toutes.values()) c.peins(t);
      lumiere.setAttribute('opacity', vu.o.toFixed(3));
      if (vu.o > 0.01)
        lumiere.setAttribute('transform', `translate(${perle.x.toFixed(1)} ${perle.y().toFixed(1)}) scale(${vu.r.toFixed(3)})`); // prettier-ignore
      for (const { e, lieu } of bouts.values()) {
        const la = lieu();
        e.setAttribute('opacity', la ? la[2].toFixed(3) : '0');
        if (!la) continue;
        e.setAttribute('cx', la[0].toFixed(1));
        e.setAttribute('cy', la[1].toFixed(1));
      }
    },
    vivant: () =>
      finesse() < 2 &&
      !calme() &&
      (Math.abs(perle.cible - perle.x) > 0.4 || [...toutes.values()].some((c) => c.tremble())),
  };
}
