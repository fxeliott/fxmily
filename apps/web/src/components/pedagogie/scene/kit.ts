import { typographier } from '@/lib/pedagogie/copy';
import type { Graphique } from '@/lib/pedagogie/graphique';
import type { Donnees } from '@/lib/pedagogie/scene';

import type { Allure, Horloge } from './horloge';

/**
 * What an actor receives, and what it gives back. An actor holds the stage: it draws in one svg, names what it shows,
 * answers the gestures ; it writes no sentence of the course (they come in its `donnees`, or stay in the moments) and
 * touches nothing outside the kit.
 */
export interface Cadre {
  /**
   * The edges of the image: left, right, top, foot ; the words begin under its foot, or on its right on a phone on its side.
   * In pixels of the drawing: the screen grows the whole stage after, its lines, its names and its buttons with it. The small
   * line that says what the image is stands above, `h - 26`.
   */
  readonly g: number;
  readonly d: number;
  readonly h: number;
  readonly b: number;
  /** Where the bar of the card ends: what comes down from the top of the screen is born here, never over the counter. */
  readonly barre: number;
}
type Pointe = { readonly clientX: number; readonly clientY: number };
export type Attributs = Readonly<Record<string, string | number>>;
export type Ancre = 'g' | 'm' | 'd';
export interface Etiquette {
  readonly place: (x: number, y: number, opacite?: number, ancre?: Ancre) => void;
  readonly dit: (texte: string) => void;
}
/** `stop` and `but`: a named tag, held by its right edge. `rond`: a round one, held by its middle, its name said only. */
export type GenrePoignee = 'stop' | 'but' | 'rond';
export interface Poignee {
  readonly place: (x: number, y: number, opacite?: number) => void;
  readonly petite: (oui: boolean) => void;
  /** `inactif`: it stays where it is, in sight and under the keyboard, says so, and neither a finger nor a key moves it. */
  readonly etat: (e: 'vif' | 'inactif') => void;
}
export interface ReglagePoignee {
  readonly min: number;
  readonly max: number;
  /** One press of an arrow ; a page key is worth five. */
  readonly pas: number;
  readonly lire: () => number;
  readonly ecrire: (v: number) => void;
  /** The value at a place of the stage ; on a curve, `kit.courbe(trace).proche`. */
  readonly valeurA: (x: number, y: number) => number;
  /** Which way it goes ; upright when absent. */
  readonly sens?: 'vertical' | 'horizontal' | 'courbe';
  /** What a screen reader says of a value (« 3 sur 5 ») ; the number alone when absent. */
  readonly dire?: (v: number) => string;
  /** He lets go, by the hand or after a key. */
  readonly lache?: (v: number) => void;
  /** The whole stage pulls it, not its own place only. */
  readonly partout?: boolean;
  /** Where `place` holds it ; when absent, a round one by its middle, a named one by its right edge. */
  readonly ancre?: Ancre;
}
/** `grande`: a sentence of the picture itself, seen from afar ; like any name, the bench refuses it over another one. */
export interface ReglageEtiquette {
  readonly taille?: 'grande';
}
/** `mot`: a pill with its words. `pastille`: a small round one. `lampe`: a round light. `zone`: nothing is drawn, the
    actor draws what is touched. */
export type GenreBouton = 'mot' | 'pastille' | 'lampe' | 'zone';
export type EtatBouton = 'allume' | 'eteint' | 'inactif';
export interface ReglageBouton {
  readonly genre?: GenreBouton;
  /** What a screen reader says in place of its words ; a `lampe` or a `zone` needs one. */
  readonly nom?: string;
  /** Touched: where, on the stage ; its middle when it is the keyboard. */
  readonly touche?: (x: number, y: number) => void;
  /** Held, then let go: by the finger, by a key, or by one press after the other for who cannot hold. */
  readonly tient?: (oui: boolean) => void;
}
export interface Bouton {
  /** Its middle, or its left or right edge ; at each image, like a name. */
  readonly place: (x: number, y: number, opacite?: number, ancre?: Ancre) => void;
  /** Lit, off, or out of play: off for good, still under the keyboard, it says so and answers nothing. */
  readonly etat: (e: EtatBouton) => void;
  readonly dit: (texte: string) => void;
  readonly taille: (l: number, h: number) => void;
}
/** A line one can walk on, from 0 to 1. */
export interface Courbe {
  readonly point: (u: number) => readonly [number, number];
  readonly proche: (x: number, y: number) => number;
}
/** The colours of the stage, for `fill`, `stroke` or `stop-color`: they follow the theme by themselves. */
export const COULEURS = {
  texte: 'var(--fx-t1)',
  doux: 'var(--fx-t2)',
  faible: 'var(--fx-scene-t3)',
  bleu: 'var(--fx-bleu)',
  bleuClair: 'var(--fx-bleu-texte)',
  hausse: 'var(--fx-hausse)',
  baisse: 'var(--fx-baisse)',
  filet: 'var(--fx-filet)',
  fond: 'var(--fx-sol)',
  nuit: 'var(--fx-scene-nuit)',
} as const;
export interface Kit {
  readonly svg: SVGSVGElement;
  readonly el: <N extends keyof SVGElementTagNameMap>(
    nom: N,
    attributs: Attributs,
    parent: Element,
  ) => SVGElementTagNameMap[N];
  readonly vit: Horloge['vit'];
  readonly temps: Horloge['temps'];
  readonly doux: Allure;
  readonly aise: Allure;
  readonly droit: Allure;
  /** A desk: the image over the whole width, its names a little larger ; else a phone, held up or on its side, or a tablet. */
  readonly large: () => boolean;
  /** Read at each image: the theme may change while the card is open. */
  readonly clair: () => boolean;
  readonly calme: () => boolean;
  /**
   * What the scene has measured of this device (`mesurerLaVitesse`, scene-lecon.tsx): 0, draw everything ; 1, fewer points, less
   * blur ; 2, the least that still says it, the stage is still when nothing plays. Words and gestures never change with it.
   */
  readonly leger: () => 0 | 1 | 2;
  /** How long this text takes to read ; and a wait that reduced motion never shortens, taken back by its name. */
  readonly lis: (texte: string) => number;
  readonly attends: Horloge['attends'];
  readonly oublie: Horloge['oublie'];
  readonly cadre: () => Cadre;
  readonly largeur: () => number;
  readonly hauteur: () => number;
  /** Where a pointer is on the stage, in pixels of the drawing: never `clientX` less an edge read from the page. */
  readonly lieu: (v: Pointe) => readonly [number, number];
  /** His answers, by moment, always up to date ; and what the actor kept (`garde`), a reload included. */
  readonly reponses: Readonly<Record<string, unknown>>;
  readonly donnees: Donnees;
  /** A chart of the card, by its id. */
  readonly graphique: (id: string) => Graphique | null;
  /** A name laid on the stage ; `gris`, `bleu` or `blanc`. Never a sentence. */
  readonly etiquette: (
    texte: string,
    genre?: 'blanc' | 'bleu' | 'gris',
    reglage?: ReglageEtiquette,
  ) => Etiquette;
  /** A handle he drags: up and down, along, or on a curve ; by hand or by the arrows of the keyboard. */
  readonly poignee: (texte: string, genre: GenrePoignee, reglage: ReglagePoignee) => Poignee;
  /** A button on the stage ; the keyboard meets them in the order they were made. */
  readonly bouton: (texte: string, reglage: ReglageBouton) => Bouton;
  readonly courbe: (trace: SVGPathElement) => Courbe;
  /** A canvas under the drawing: call what it returns at each image, it gives a clean page, in CSS pixels. */
  readonly toile: () => () => CanvasRenderingContext2D | null;
  readonly couleurs: typeof COULEURS;
  /** The same colour as a canvas reads it ; to be read again when the theme changes, so at each image. */
  readonly teinte: (nom: keyof typeof COULEURS) => string;
  /** A photo of the app (`ref-photos.ts`), by its name, in an `image` the actor places ; its credit is the `@source`. */
  readonly photo: (nom: string, parent: Element) => SVGImageElement;
  /** The verdict of the hand, in the words of the course ; said once by a screen reader. */
  readonly dit: (texte: string) => void;
  /** All it may say in this moment: the words keep the room of the longest at once, so nothing moves when it speaks. */
  readonly reserve: (textes: readonly string[]) => void;
  /** Where a number comes from, said otherwise ; null gives the line back to the card. */
  readonly source: (texte: string | null) => void;
  /** What the hand is worth, large. */
  readonly mesure: (valeur: string, unite: string) => void;
  /** Counts the number of the moment up from zero to its own value. */
  readonly compte: (ms: number, retard: number) => void;
  /** The number of the moment while an image plays ; its own value comes back at the end. */
  readonly chiffre: (valeur: number) => void;
  readonly pret: (oui: boolean) => void;
  /** Keeps a value, or a list of numbers, under a name declared in the card (`@gardes`). */
  readonly garde: (cle: string, valeur: number | string | readonly number[]) => void;
  /** The button says something else (« Rejouer la nuit ») ; null gives it back to the words. */
  readonly suite: (texte: string | null) => void;
}

export interface Passage {
  /** He arrives on the moment ; `avant`: from which one, null on the first image. */
  readonly entree?: boolean;
  readonly avant?: string | null;
  /** In a moment that has steps: the name of this one, and its rank from 0. */
  readonly pas?: string;
  readonly rang?: number;
  /** The answer he gave, from 0, and whether it is the right one. */
  readonly choix?: number;
  readonly juste?: boolean;
  /** One thing at a time: which one is held, and the case he put it in. */
  readonly item?: number;
  readonly range?: number;
  /** A trace: the line he filled, its value, and the whole of it. */
  readonly champ?: number;
  readonly valeur?: number;
  readonly tout?: readonly (number | null)[];
  /** His number has met the true one: `valeur` is his. */
  readonly vrai?: number;
}
export interface Acteur {
  /**
   * A moment opens, or he answers. After an answer it may return a number of milliseconds: what its image needs before the
   * result is said. Until then no mark, no word, no way on ; reduced motion says it at once, like the image.
   */
  readonly etat: (moment: string, passage: Passage) => number | void;
  /** A number he slides, at each value. */
  readonly valeur?: (moment: string, v: number, pas?: string) => void;
  /** Something plays before he goes on: true holds him here. */
  readonly avantSuite?: (moment: string, pas?: string) => boolean;
  /** A trace is whole: do its answers hold together ? What to say of it, and whether he may go on. */
  readonly juge?: (
    moment: string,
    reponses: readonly (number | null)[],
  ) => { readonly bon: boolean; readonly dit: string } | null;
  /** One thing at a time: the next one, by its rank, has just taken the place of the one he put away. */
  readonly arrive?: (moment: string, item: number, pas?: string) => void;
  /** One image. */
  readonly peins: (t: number) => void;
  /** Something breathes on the stage even when nothing plays. */
  readonly vivant?: boolean;
  /** Where the halo stands. */
  readonly foyer?: () => readonly [number, number];
}
export type FaireActeur = (kit: Kit) => Acteur;

const SVG = 'http://www.w3.org/2000/svg';
export const creerSvg: Kit['el'] = (nom, attributs, parent) => {
  const e = document.createElementNS(SVG, nom);
  for (const [k, v] of Object.entries(attributs)) e.setAttribute(k, String(v));
  parent.append(e);
  return e;
};

/** Words into an element, `**` in strong: the DOM alone, never a tag read from a text. */
export function ecrireMots(e: Element, texte: string): void {
  e.replaceChildren(
    ...typographier(texte)
      .split('**')
      .map((m, i) => {
        if (i % 2 === 0) return document.createTextNode(m);
        const fort = document.createElement('strong');
        fort.textContent = m;
        return fort;
      }),
  );
}

export function creerEtiquette(
  sur: HTMLElement,
  texte: string,
  genre: 'blanc' | 'bleu' | 'gris' = 'blanc',
  { taille }: ReglageEtiquette = {},
): Etiquette {
  const e = document.createElement('span');
  e.className = 'fx-scene-etiquette';
  e.dataset['genre'] = genre;
  if (taille) e.dataset['taille'] = taille;
  let dit = '';
  const dire = (t: string) => {
    if (t !== dit) ecrireMots(e, (dit = t));
  };
  dire(texte);
  sur.append(e);
  return {
    dit: dire,
    place(x, y, o = 1, ancre = 'm') {
      e.style.opacity = String(o);
      poser(e, x, y, ancre);
    },
  };
}

/** A place of the screen, on a stage that the screen has grown. */
export function lieuSur(sur: HTMLElement, { clientX, clientY }: Pointe): readonly [number, number] {
  const s = sur.getBoundingClientRect();
  const z = sur.offsetWidth ? s.width / sur.offsetWidth : 1;
  return [(clientX - s.left) / z, (clientY - s.top) / z];
}

/** What a key does to a handle, in steps ; Home and End go to its ends. */
const PAS: Readonly<Record<string, number>> = {
  ArrowUp: 1,
  ArrowRight: 1,
  ArrowDown: -1,
  ArrowLeft: -1,
  PageUp: 5,
  PageDown: -5,
};
/** Hidden, it leaves the keyboard ; if it held the focus, `perdu` gives it a place. */
function montrer(e: HTMLElement, o: number, perdu: () => void): void {
  const cache = o <= 0.02;
  if (cache !== e.hidden) {
    const tenait = cache && document.activeElement === e;
    e.hidden = cache;
    if (tenait) perdu();
  }
  e.style.opacity = String(o);
}
const PARTS: Readonly<Record<Ancre, string>> = { g: '0px', m: '-50%', d: '-100%' };
const poser = (e: HTMLElement, x: number, y: number, ancre: Ancre) => {
  e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${PARTS[ancre]}, -50%)`;
};

const FLECHES = {
  vertical: 'M3 6l4-4 4 4M3 12l4 4 4-4',
  horizontal: 'M5 5L1 9l4 4M9 5l4 4-4 4',
  courbe: 'M5 5L1 9l4 4M9 5l4 4-4 4',
} as const;
export function creerPoignee(
  sur: HTMLElement,
  scene: SVGSVGElement,
  texte: string,
  genre: GenrePoignee,
  reglage: ReglagePoignee,
  perdu: () => void,
): Poignee {
  const { min, max, pas, lire, valeurA, ecrire, sens = 'vertical', dire, lache, partout } = reglage;
  const ancre = reglage.ancre ?? (genre === 'rond' ? 'm' : 'd');
  const inactif = () => e.getAttribute('aria-disabled') === 'true';
  /** What is said of a value: whole, unless its steps are finer than that. */
  const rond = (v: number) => (pas < 1 ? Number(v.toFixed(2)) : Math.round(v));
  const e = document.createElement('button');
  e.type = 'button';
  e.className = 'fx-scene-poignee';
  e.dataset['genre'] = genre;
  e.hidden = true;
  for (const [k, v] of Object.entries({
    role: 'slider',
    'aria-label': texte,
    'aria-valuemin': rond(min),
    'aria-valuemax': rond(max),
    ...(sens === 'courbe' ? {} : { 'aria-orientation': sens }),
  }))
    e.setAttribute(k, String(v));
  const dessin = creerSvg('svg', { viewBox: '0 0 14 18', 'aria-hidden': 'true' }, e);
  creerSvg('path', { d: FLECHES[sens] }, dessin);
  if (genre !== 'rond') {
    const mot = document.createElement('span');
    mot.textContent = texte;
    e.append(mot);
  }
  sur.append(e);
  const borner = (v: number) => Math.max(min, Math.min(max, v));
  // Held where the finger landed: the handle never jumps under it.
  let tient: readonly [number, number] | null = null;
  const prendre = (v: PointerEvent) => {
    if (e.hidden || inactif()) return;
    (v.currentTarget as Element).setPointerCapture?.(v.pointerId);
    const boite = e.getBoundingClientRect();
    tient = [
      v.clientX - (boite.left + boite.width / 2),
      v.clientY - (boite.top + boite.height / 2),
    ];
  };
  const tirer = (v: PointerEvent) => {
    if (!tient) return;
    const lieu = lieuSur(sur, { clientX: v.clientX - tient[0], clientY: v.clientY - tient[1] });
    ecrire(borner(valeurA(...lieu)));
  };
  const lacher = () => {
    if (tient) lache?.(lire());
    tient = null;
  };
  for (const cible of partout ? [e, scene] : [e]) {
    cible.addEventListener('pointerdown', prendre as EventListener);
    cible.addEventListener('pointermove', tirer as EventListener);
    cible.addEventListener('pointerup', lacher);
    cible.addEventListener('pointercancel', lacher);
  }
  e.addEventListener('keydown', (v) => {
    const bout = v.key === 'Home' ? min : v.key === 'End' ? max : null;
    const n = PAS[v.key];
    if (bout === null && n === undefined) return;
    v.preventDefault();
    if (inactif()) return;
    ecrire(borner(bout ?? lire() + (n ?? 0) * pas));
    lache?.(lire());
  });
  return {
    place(x, y, o = 1) {
      montrer(e, o, perdu);
      // The page does not scroll under a stage that is pulled ; it stays free the rest of the time.
      if (partout) scene.toggleAttribute('data-tire', !e.hidden);
      poser(e, x, y, ancre);
      const v = lire();
      e.setAttribute('aria-valuenow', String(rond(v)));
      if (dire) e.setAttribute('aria-valuetext', typographier(dire(v)));
    },
    petite: (oui) => e.toggleAttribute('data-petite', oui),
    etat(v) {
      if (v === 'inactif') {
        tient = null;
        e.setAttribute('aria-disabled', 'true');
      } else e.removeAttribute('aria-disabled');
    },
  };
}

export function creerBouton(
  sur: HTMLElement,
  texte: string,
  { genre = 'mot', nom, touche, tient }: ReglageBouton,
  perdu: () => void,
): Bouton {
  const e = document.createElement('button');
  e.type = 'button';
  e.className = 'fx-scene-bouton';
  e.dataset['genre'] = genre;
  e.hidden = true;
  if (nom) e.setAttribute('aria-label', typographier(nom));
  let dit = '';
  const dire = (t: string) => {
    if (t !== dit) ecrireMots(e, (dit = t));
  };
  dire(texte);
  sur.append(e);
  const inactif = () => e.getAttribute('aria-disabled') === 'true';
  let tenu = false;
  const tenir = (oui: boolean) => {
    if (oui === tenu || (oui && inactif())) return;
    tenu = oui;
    e.toggleAttribute('data-tenu', oui);
    tient?.(oui);
  };
  if (tient) {
    e.addEventListener('pointerdown', (v) => {
      e.setPointerCapture?.(v.pointerId);
      tenir(true);
    });
    for (const fin of ['pointerup', 'pointercancel', 'blur'])
      e.addEventListener(fin, () => tenir(false));
    e.addEventListener('contextmenu', (v) => v.preventDefault());
    e.addEventListener('keydown', (v) => {
      if (v.key !== ' ' && v.key !== 'Enter') return;
      v.preventDefault();
      if (!v.repeat) tenir(true);
    });
    e.addEventListener('keyup', (v) => {
      if (v.key !== ' ' && v.key !== 'Enter') return;
      v.preventDefault();
      tenir(false);
    });
  }
  e.addEventListener('click', (v) => {
    if (inactif()) return;
    // Neither a finger nor a key: a voice that only clicks holds, then lets go.
    if (tient && v.detail === 0) tenir(!tenu);
    const b = e.getBoundingClientRect();
    // A click made by a key has no place.
    const milieu = { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 };
    touche?.(...lieuSur(sur, v.detail > 0 ? v : milieu));
  });
  return {
    dit: dire,
    place(x, y, o = 1, ancre = 'm') {
      montrer(e, o, perdu);
      poser(e, x, y, ancre);
    },
    etat(v) {
      if (v === 'inactif') {
        tenir(false);
        e.setAttribute('aria-disabled', 'true');
        e.removeAttribute('aria-pressed');
        return;
      }
      e.removeAttribute('aria-disabled');
      e.setAttribute('aria-pressed', String(v === 'allume'));
    },
    taille(l, h) {
      e.style.width = `${Math.max(44, l).toFixed(0)}px`;
      e.style.height = `${Math.max(44, h).toFixed(0)}px`;
    },
  };
}

/** Points taken along a line, once for each of its shapes ; enough for a finger. */
const POINTS = 160;
export function creerCourbe(trace: SVGPathElement): Courbe {
  let forme = '';
  let long = 0;
  let pris: (readonly [number, number])[] = [];
  const relire = () => {
    const d = trace.getAttribute('d') ?? '';
    if (d === forme) return;
    forme = d;
    long = trace.getTotalLength();
    pris = Array.from({ length: POINTS + 1 }, (_, i) => {
      const p = trace.getPointAtLength((long * i) / POINTS);
      return [p.x, p.y] as const;
    });
  };
  return {
    point(u) {
      relire();
      const p = trace.getPointAtLength(long * Math.max(0, Math.min(1, u)));
      return [p.x, p.y];
    },
    proche(x, y) {
      relire();
      let [u, pres] = [0, Infinity];
      // On the closest piece, the place where the finger falls: it slides, it does not step.
      for (let i = 0; i < POINTS; i++) {
        const [a, b] = [pris[i]!, pris[i + 1]!];
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); // prettier-ignore
        const loin = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
        if (loin < pres) [u, pres] = [(i + t) / POINTS, loin];
      }
      return u;
    },
  };
}

/** Beyond this many points a phone spends its image filling the page: the density steps down first. */
const POINTS_TOILE = 4_000_000;
/** A canvas under the drawing, sharp on any screen: `page()` gives it clean, at the size of the stage, in CSS pixels. */
export function creerToile(
  fond: HTMLElement,
  taille: () => readonly [number, number, number?],
): () => CanvasRenderingContext2D | null {
  const e = document.createElement('canvas');
  fond.append(e);
  const c = e.getContext('2d');
  return () => {
    if (!c) return null;
    const [l, h, z = 1] = taille();
    const d = Math.min((window.devicePixelRatio || 1) * z, Math.sqrt(POINTS_TOILE / Math.max(1, l * h))); // prettier-ignore
    const [vl, vh] = [Math.round(l * d), Math.round(h * d)];
    if (e.width !== vl || e.height !== vh) [e.width, e.height] = [vl, vh];
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, l, h);
    return c;
  };
}

/** A photo of the app: its file is chosen for the width of the screen, its table read only by a card that shows one. */
export function creerPhoto(nom: string, parent: Element, largeur: number): SVGImageElement {
  const e = creerSvg('image', { preserveAspectRatio: 'xMidYMid slice' }, parent);
  import('../carte/schemas/ref-photos').then(
    ({ DOSSIER_PHOTOS, PHOTOS }) => {
      const p = Object.hasOwn(PHOTOS, nom) ? PHOTOS[nom as keyof typeof PHOTOS] : null;
      if (!p) return;
      const l = p.largeurs.find((x) => x >= largeur) ?? p.largeurs.at(-1);
      e.setAttribute('href', `${DOSSIER_PHOTOS}/${p.nom}-${l}.webp`);
    },
    () => undefined,
  );
  return e;
}
