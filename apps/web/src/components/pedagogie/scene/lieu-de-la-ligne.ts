import {
  creerToilesLumiere,
  DENSITE_MAX_LUMIERE,
  dimensionnerLumiere,
} from '@/lib/pedagogie/gravure/lumiere';
import { arretDuMembre, placesDesArrets, type Arret } from '@/lib/pedagogie/ligne-du-parcours';

import {
  anneau,
  borne,
  faisceau,
  lieuDe,
  lisse,
  lueur,
  mele,
  peindreLaLumiere,
  perle,
  planDe,
  point,
  pointsDeLaTrace,
  rallume,
  surLaLigne,
  traceDeLecture,
  type EtatDeLigne,
} from './acteurs/ligne';
import { aise, creerHorloge, doux, droit, type Allure } from './horloge';

/**
 * The stage of the line of light (acteurs/ligne.ts): it reads where the sheet put the words, stands the line in the room
 * they leave, and lives only while something moves. It writes no word and holds no state of the course: the page says
 * which view is open and which stop is held, this file draws it.
 *
 * What it finds in the page, by its marks:
 *   [data-ligne-toile]            the canvas, its height the first screen
 *   [data-ligne-vue]              the views ; the one laid out is the one open
 *   [data-ligne-fil], [data-ligne-mots]   in a view, its thread and its words: the image lives between the two
 *   [data-ligne-station]          the seven names, in the order of the path ; the upright line passes beside them
 *   [data-ligne-mot], [data-ligne-arret]  the names laid on the image
 *   .fx-ligne-voile, .fx-ligne-doigt      the floor under the words, the finger: the two it hands a number to
 */
export type VueDeLigne = 'entree' | 'module' | 'fini' | 'voit' | 'trace' | 'parcours';
export type EtatDeStation = 'fait' | 'courant' | 'plus-tard' | 'a-venir';

export interface Lieu {
  /** Another view is open: the same line goes there. */
  readonly vue: (nom: VueDeLigne) => void;
  /** The stops the server says now, and which one comes back to him (null: none). */
  readonly pose: (arrets: readonly Arret[], due: number | null) => void;
  /** The stop held ; by his hand or by the page. */
  readonly choisis: (i: number, main: boolean) => void;
  /** The stop nearest to a place of the screen. */
  readonly proche: (clientX: number) => number;
  /** Something of the page moved (a module unfolds): the line follows it. */
  readonly suis: (ms: number) => void;
  readonly detruis: () => void;
}

/** It lives this long after a gesture, then rests: under the 5 s past which a movement needs a pause (WCAG 2.2.2). */
export const VIE_MS = 4000;
const PLEIN_MS = 2600;
/** The pace of its breath, `x` ms after a gesture: living, then settling, then nothing. */
export const elan = (x: number) =>
  x < PLEIN_MS ? x : x < VIE_MS ? x - (x - PLEIN_MS) ** 2 / (2 * (VIE_MS - PLEIN_MS)) : 3300;
/** 30 images a second are enough for a breath ; a gesture has them all. */
const ECART_MS = 32;

/**
 * The brake of a slow phone. Level 1: fewer lines, one point per pixel ; level 2: fewer still, no glow around them, 30
 * images a second at most and no more breath, the line only goes where it is asked. It never takes a word, a point nor a
 * gesture, and never comes back up: a light that thickens and thins again would show.
 */
const FENETRE = 8;
/** The line turning costs a good phone two or three images of its screen: that is a turn, not a slow phone. */
const LOURD_MS = 55;
/** Two images in a row past this: no need to wait for the others. One alone is a tab that comes back. */
const BLOQUE_MS = 150;
export function creerFrein(): {
  readonly niveau: () => 0 | 1 | 2;
  readonly note: (ms: number) => boolean;
} {
  let niveau: 0 | 1 | 2 = 0;
  let notes: number[] = [];
  return {
    niveau: () => niveau,
    note(ms) {
      if (niveau === 2) return false;
      const bloque = ms > BLOQUE_MS && (notes.at(-1) ?? 0) > BLOQUE_MS;
      notes.push(ms);
      if (notes.length < FENETRE && !bloque) return false;
      const milieu = [...notes].sort((a, b) => a - b)[FENETRE >> 1] ?? 0;
      notes = [];
      if (milieu <= LOURD_MS && !bloque) return false;
      niveau = niveau === 0 ? 1 : 2;
      return true;
    },
  };
}

type Nombres = EtatDeLigne & {
  /** The stop held: where, and how strongly its ring shows. */
  sel: number;
  selF: number;
  /** The trace of a reading: how far, how strongly. */
  tr: number;
  trF: number;
  voit: number;
  /** The points of his module ; the name above the line ; the point that comes back. */
  pas: number;
  nom: number;
  due: number;
  /** A gleam that goes once along the points: they can be touched. */
  rond: number;
  /** Where the words begin, and how dense the floor under them is. */
  bas: number;
  vf: number;
};
const DEPART: Nombres = {
  ox: 0,
  oy: 300,
  L: 390,
  th: 0,
  chute: 200,
  z: 0,
  jour: 0,
  foule: 1,
  perle: 0.14,
  pres: 0,
  sel: 0,
  selF: 0,
  tr: 0,
  trF: 0,
  voit: 0,
  pas: 0,
  nom: 0,
  due: 0,
  rond: 0,
  bas: 400,
  vf: 1,
};

/** What a page of the formation hands to the next one: the line goes on from where it stood, it is not born again. */
let legs: { readonly S: Nombres; readonly quand: number } | null = null;
const LEGS_MS = 6000;

/** Its first images are not judged: the page is waking up around them, on any phone. */
const REVEIL_MS = 500;
/** The canvas never holds more points than this: a large screen is drawn a little less dense, a phone never. */
const POINTS_MAX = 2_800_000;

export function monterLeLieu(
  racine: HTMLElement,
  {
    vue: premiereVue,
    arrets: premiers,
    due: premierDu,
    lent,
    calme,
    clair,
  }: {
    readonly vue: VueDeLigne;
    readonly arrets: readonly Arret[];
    readonly due: number | null;
    /** He comes back after an absence: the light takes its time. */
    readonly lent: boolean;
    readonly calme: () => boolean;
    readonly clair: () => boolean;
  },
): Lieu | null {
  const toile = racine.querySelector<HTMLCanvasElement>('[data-ligne-toile]');
  const x = toile?.getContext('2d');
  if (!toile || !x) return null;
  const neuve = () => document.createElement('canvas');
  const toiles = creerToilesLumiere(neuve);
  const fond = neuve();
  const fx = fond.getContext('2d');
  if (!fx) return null;

  const horloge = creerHorloge(calme);
  const { vit, temps } = horloge;
  const frein = creerFrein();
  const S: Nombres = { ...DEPART };
  let vue = premiereVue;
  let arrets = premiers;
  let due = premierDu;
  let choisi = arretDuMembre(arrets);
  /** Where each stop stands now, on its way to its place. */
  let places: number[] = [];
  let l = 1;
  let h = 1;
  let densite = 1;
  let image = 0;
  let debut = -1;
  let derniere = -Infinity;
  let nee = -1;
  let peinte = '';
  let eveil = 0;
  let socle = 0;
  let mort = false;
  /** The size of each name, read once for its words: a page is never measured again between two writes of an image. */
  let tailles = new WeakMap<HTMLElement, { mots: string; l: number; h: number }>();

  const large = () => l >= 880;
  const court = () => h < 560;
  const vivant = () => (calme() ? 3 : (socle + elan(temps() - eveil)) / 1000);
  const eveille = () => !calme() && frein.niveau() < 2 && temps() - eveil < VIE_MS;
  const bouge = () => {
    socle += elan(temps() - eveil);
    eveil = temps();
    lance();
  };
  const va = (
    cibles: Partial<Nombres>,
    ms: number,
    { retard = 0, ease = aise }: { retard?: number; ease?: Allure } = {},
  ) => {
    for (const k of Object.keys(cibles) as (keyof Nombres)[]) {
      const a = cibles[k]!;
      let de: number | null = null;
      vit(
        ms,
        (p) => {
          de ??= S[k];
          S[k] = mele(de, a, p);
        },
        { ease, retard, cle: k },
      );
    }
    lance();
  };

  /* ---- Where the page is ---- */
  const cadre = () => racine.getBoundingClientRect();
  const ouverte = () =>
    [...racine.querySelectorAll<HTMLElement>('[data-ligne-vue]')].find(
      (v) => v.getClientRects().length > 0,
    );
  const stations = () => [...racine.querySelectorAll<HTMLElement>('[data-ligne-station]')];
  const milieux = () => {
    const haut = cadre().top;
    return stations().map((s) => {
      const r = s.getBoundingClientRect();
      return r.top + r.height / 2 - haut;
    });
  };
  const etats = () => stations().map((s) => s.dataset['ligneStation'] as EtatDeStation);

  /** The size of the first screen ; the path, longer than it on a small phone, takes its line down to its last module. */
  const mesure = () => {
    toile.style.height = '';
    let haut = toile.clientHeight;
    if (vue === 'parcours') haut = Math.max(haut, Math.min(1600, (milieux().at(-1) ?? 0) + 60));
    toile.style.height = `${haut}px`;
    l = Math.max(1, toile.clientWidth);
    h = Math.max(1, haut);
    const voulue =
      frein.niveau() > 0 ? 1 : Math.min(DENSITE_MAX_LUMIERE, window.devicePixelRatio || 1);
    densite = Math.min(voulue, Math.sqrt(POINTS_MAX / (l * h)));
    const [pl, ph] = [Math.ceil(l * densite), Math.ceil(h * densite)];
    for (const c of [toile, fond]) {
      if (c.width !== pl) c.width = pl;
      if (c.height !== ph) c.height = ph;
    }
    dimensionnerLumiere(toiles, l, h, densite);
    peinte = '';
    tailles = new WeakMap();
  };

  /* ---- The views: one line, seen from near, or from far and standing ---- */
  const cible = (): Partial<Nombres> => {
    const v = ouverte();
    const R = cadre();
    const g = large();
    const mots = v?.querySelector('[data-ligne-mots]')?.getBoundingClientRect();
    const haut =
      (v?.querySelector('[data-ligne-fil]')?.getBoundingClientRect().bottom ?? R.top + 56) - R.top;
    const b = mots && mots.height > 0 ? mots.top - R.top : h * 0.55;
    const base = { ox: 0, L: l, th: 0, pres: 0, z: 0, bas: b, foule: 1, vf: 1 };
    const entre = (p: number) => mele(haut, Math.min(b, h * 0.74), p);
    // On a phone on its side the words stand beside the image: the line takes the room they leave, and the middle of it.
    const cote = mots && !g ? mots.left - R.left : 0;
    if (cote > l * 0.3 && vue !== 'parcours') {
      const foule = vue === 'trace' ? 0.34 : vue === 'voit' ? 0.5 : 1;
      return { ...base, L: cote, oy: h * (vue === 'trace' ? 0.66 : 0.52), chute: h * 0.4, foule };
    }
    switch (vue) {
      case 'entree':
        return {
          ...base,
          oy: entre(g ? 0.6 : 0.46),
          chute: h * (g ? 0.6 : 0.64),
          foule: 1.12,
          vf: 0.6,
          pres: 1,
        };
      case 'module':
      case 'fini':
        return {
          ...base,
          oy: entre(g ? 0.62 : 0.56),
          chute: g ? h * 0.5 : Math.max(120, h * 0.46),
          vf: 0.85,
        };
      case 'voit':
        return { ...base, oy: entre(0.76), chute: h * (g ? 0.4 : 0.26), foule: 0.5 };
      case 'trace':
        return { ...base, oy: entre(0.7), chute: h * (g ? 0.4 : 0.26), foule: 0.34 };
      case 'parcours': {
        const axe = stations()[0]?.getBoundingClientRect().left ?? R.left + 100;
        const ox = axe - R.left - (g ? 36 : 25);
        // Words beside the seven, on the side the crowd falls to: it falls less, and crosses no letter.
        const chute = l * (g ? 0.3 : b < h * 0.4 ? 0.14 : 0.62);
        return { ...base, ox, oy: haut, L: h - haut, th: Math.PI / 2, chute, foule: 0.85, z: 1 };
      }
    }
  };
  /** Where his bead stands in this view, a share of the line. */
  const saPlace = () => {
    const vises = placesDesArrets(arrets, large());
    if (vue === 'voit' || vue === 'trace') return 0.24;
    if (vue === 'entree') return large() ? 0.16 : 0.2;
    if (arrets.length === 0) return 0.14;
    const i = arretDuMembre(arrets);
    if (arrets[i]!.etat === 'ici') return vises[i]!;
    // Nothing open yet: he waits before the first point ; all done, he stands on the last one passed.
    return i > 0 ? vises[i - (arrets[i]!.etat === 'faite' ? 0 : 1)]! : (vises[0] ?? 0.14) * 0.4;
  };
  const poseLesPoints = (ms: number) => {
    const vises = placesDesArrets(arrets, large());
    const de = vises.map((v, i) => places[i] ?? v);
    places = [...de];
    vit(ms, (p) => (places = vises.map((v, i) => mele(de[i]!, v, p))), {
      ease: aise,
      cle: 'places',
    });
  };
  const joue = (ms: number, naissance: boolean) => {
    mesure();
    const c = cible();
    const pas = vue === 'module' || vue === 'fini' ? 1 : 0;
    if (naissance) Object.assign(S, c, { perle: saPlace() });
    else {
      const { bas = S.bas, ...reste } = c;
      va({ ...reste, perle: saPlace() }, ms);
      va({ bas }, ms * 0.7);
    }
    poseLesPoints(naissance ? 1 : ms * 0.8);
    va({ pas, nom: pas }, 700, { retard: pas && !calme() ? (lent ? 2300 : 600) : 0 });
    va({ due: pas && due !== null ? 1 : 0 }, 900, { retard: lent ? 3000 : 1400 });
    va({ voit: vue === 'voit' ? 1 : 0 }, 900, { retard: vue === 'voit' ? 700 : 0 });
    va({ trF: vue === 'trace' ? 1 : 0 }, 500);
    if (vue === 'trace') {
      S.tr = 0;
      vit(3900, (p) => (S.tr = p), { ease: droit, retard: 700, cle: 'tr' });
    }
    bouge();
  };

  /* ---- One image ---- */
  const mot = (nom: string) => racine.querySelector<HTMLElement>(`[data-ligne-mot="${nom}"]`);
  const MOTS = Object.fromEntries(['chip', 'due'].map((n) => [n, mot(n)]));
  const taille = (e: HTMLElement) => {
    const mots = e.textContent ?? '';
    const lue = tailles.get(e);
    if (lue?.mots === mots) return lue;
    const neuve = { mots, l: e.offsetWidth, h: e.offsetHeight };
    tailles.set(e, neuve);
    return neuve;
  };
  /** A number of the image given to one element, only when it moved: the rest of the page is not styled again for it. */
  const dites = new Map<string, string>();
  const dis = (e: HTMLElement | null, nom: string, v: number, precision: number) => {
    const s = `${v.toFixed(precision)}${precision === 1 ? 'px' : ''}`;
    if (!e || dites.get(nom) === s) return;
    dites.set(nom, s);
    e.style.setProperty(nom, s);
  };
  const voile = racine.querySelector<HTMLElement>('.fx-ligne-voile');
  const nomme = (
    e: HTMLElement | null | undefined,
    px: number,
    py: number,
    a: number,
    ancre: 'g' | 'm' | 'd' = 'm',
  ) => {
    if (!e) return;
    const o = a < 0.01 ? '0' : a.toFixed(3);
    if (e.style.opacity !== o) e.style.opacity = o;
    if (o === '0') return;
    const { l: longueur, h: hauteur } = taille(e);
    const demi = longueur / 2;
    const centre = ancre === 'm' ? px : ancre === 'g' ? px + demi : px - demi;
    // A name never leaves the image: it stops at its edge.
    const bord = S.th < 0.1 ? Math.min(l, S.L) : l;
    const cx = borne(centre, demi + 16, Math.max(demi + 16, bord - demi - 16));
    e.style.transform = `translate(${(cx - demi).toFixed(1)}px, ${(py - hauteur / 2).toFixed(1)}px)`;
  };
  const peins = () => {
    const t = vivant();
    const c = clair();
    const g = large();
    const z = S.z;
    // Read first, written after: the seven names may be moving under the sheet.
    const ys = z > 0.01 || S.pas < 0.99 ? milieux() : [];
    const es = etats();
    const page = { l, h, densite, clair: c, large: g, cran: frein.niveau() };
    const cle = [
      t,
      l,
      h,
      densite,
      c,
      page.cran,
      S.ox,
      S.oy,
      S.L,
      S.th,
      S.chute,
      z,
      S.jour,
      S.foule,
      S.perle,
      S.pres,
    ].join();
    if (cle !== peinte) {
      peinte = cle;
      peindreLaLumiere(fx, toiles, S, t, page);
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'copy';
    x.drawImage(fond, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.setTransform(densite, 0, 0, densite, 0, 0);
    const sur = (a: number) => surLaLigne(S, g, a, t);
    const pli = court() ? 0.72 : 1;

    const [sx, sy] = sur(S.perle);
    const [ex, ey] = [S.L * (g ? 0.62 : 0.56), mele(court() ? 40 : 56, S.oy, 0.2)];
    faisceau(x, c, [ex, ey], [sx, sy], S.voit);

    const lieu = (a: number, v: number) => lieuDe(S, a, planDe(S, g, a, t) + v * pli);
    pointsDeLaTrace(x, c, lieu, S.tr, S.trF);

    // The seven, where the sheet put their names ; his own module gathers its steps when he looks from far.
    const enLigne = (y: number) => (y - S.oy) / Math.max(1, S.L);
    const sien = es.indexOf('courant');
    const loin = (a: number) =>
      sien >= 0 && ys[sien] !== undefined ? mele(a, enLigne(ys[sien]!), z) : a;
    if (z > 0.02)
      ys.forEach((y, i) => {
        if (es[i] === 'courant') return;
        const a = mele(S.perle + (i - Math.max(0, sien)) * 1.4, enLigne(y), lisse(0, 1, z));
        const [px, py] = sur(a);
        point(x, c, px, py, { fait: es[i] === 'fait' }, z);
      });
    const pres = S.pas * (1 - z);
    if (pres > 0.01) {
      const souffle = 0.5 + 0.5 * Math.sin(t * 2.1);
      arrets.forEach((s, i) => {
        if (s.etat === 'ici' || places[i] === undefined) return;
        const a = loin(places[i]!);
        const [px, py] = sur(a);
        point(
          x,
          c,
          px,
          py,
          { fait: s.etat === 'faite', petit: s.petit },
          pres * lisse(0, 0.3, S.jour),
        );
        if (i === due) rallume(x, c, px, py, souffle, S.due * (1 - z));
      });
      const [px, py] = sur(S.sel);
      anneau(x, c, px, py, S.selF * pres);
      if (S.rond > 0 && S.rond < 1 && places.length > 1) {
        const [rx, ry] = sur(mele(places[0]!, places.at(-1)!, S.rond));
        lueur(x, c, rx, ry, 26, Math.sin(Math.PI * S.rond) * 0.8 * pres);
      }
    }
    if (z < 0.02 || sien >= 0) {
      const [le, au, cote] = S.trF > 0.5 ? traceDeLecture(S.tr) : [S.perle, 0, 0];
      const a = loin(le);
      const [px, py] = lieuDe(S, a, planDe(S, g, a, t) + au * pli);
      perle(x, S, page, px + cote, py, lisse(0, 0.25, S.jour), calme() ? 0 : Math.sin(t * 1.7));
    }

    // The name of what he holds ; on a wide screen every step keeps its own, and only a card needs the chip.
    const tenu = arrets[choisi];
    const dessus = g ? 46 : 36;
    const nom = S.nom * (1 - z);
    const [nx, ny] = sur(S.sel);
    const parPuce = tenu && (!g || tenu.petit);
    const pleine = due !== null && S.due > 0.01 && choisi === arretDuMembre(arrets);
    // « À revoir » stands before it, over the point that comes back.
    const demi = MOTS['chip'] ? taille(MOTS['chip']).l / 2 : 0;
    const cx = pleine ? nx + demi - 12 : nx;
    nomme(MOTS['chip'], cx, ny - dessus, parPuce ? nom : 0);
    nomme(MOTS['due'], cx - demi - 8, ny - dessus, pleine ? S.due * (1 - z) : 0, 'd');
    for (const e of racine.querySelectorAll<HTMLElement>('[data-ligne-arret]')) {
      const i = Number(e.dataset['ligneArret']);
      const [px, py] = sur(places[i] ?? 0);
      nomme(e, px, py - 22 - taille(e).h / 2, g ? nom * (i === choisi ? 1 : 0.62) : 0);
    }
    dis(racine.querySelector('.fx-ligne-doigt'), '--fx-ligne-y', sur(0.5)[1], 1);
    dis(voile, '--fx-ligne-b', S.bas, 1);
    dis(voile, '--fx-ligne-sol', S.vf, 3);
  };

  /* ---- It lives only while something moves ---- */
  /** A room stands over the page: the line goes to its rest unseen, one drawing lives at a time. */
  const couverte = () => getComputedStyle(racine).visibility === 'hidden';
  const boucle = (maintenant: number) => {
    image = 0;
    if (mort) return;
    if (debut < 0) debut = maintenant - temps();
    const vif = !horloge.repos();
    const ecoule = maintenant - derniere;
    if (ecoule < (vif && frein.niveau() < 2 ? 0 : ECART_MS)) return lance();
    derniere = maintenant;
    if (nee < 0) nee = maintenant;
    if (couverte()) {
      horloge.avance(temps() + 1e6);
      debut = -1;
    } else horloge.avance(maintenant - debut);
    const avant = performance.now();
    peins();
    const cout = Math.max(performance.now() - avant, vif && ecoule < 400 ? ecoule - 8 : 0);
    if (maintenant - nee > REVEIL_MS && frein.note(cout)) mesure();
    if (!horloge.repos() || eveille()) lance();
    else debut = -1;
  };
  function lance(): void {
    if (image === 0 && !mort) image = requestAnimationFrame(boucle);
  }

  /* ---- What the page tells it ---- */
  const guetteur =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
          const [al, ah] = [l, h];
          mesure();
          if (Math.abs(al - l) > 1 || Math.abs(ah - h) > 1) {
            Object.assign(S, cible());
            places = [...placesDesArrets(arrets, large())];
            Object.assign(S, { perle: saPlace(), sel: places[choisi] ?? S.sel });
          } else va({ bas: cible().bas ?? S.bas, oy: cible().oy ?? S.oy }, 420);
          lance();
        })
      : null;
  guetteur?.observe(racine);
  for (const m of racine.querySelectorAll('[data-ligne-mots]')) guetteur?.observe(m);
  const theme = new MutationObserver(lance);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  toile.addEventListener('contextrestored', lance);

  const recu = legs && !calme() && performance.now() - legs.quand < LEGS_MS ? legs.S : null;
  legs = null;
  if (recu) {
    Object.assign(S, recu, { rond: 0, selF: 0 });
    joue(1300, false);
    va({ jour: 1 }, 900);
  } else {
    joue(1, true);
    va({ jour: 1 }, lent ? 3600 : 2600, { ease: lent ? aise : doux, retard: lent ? 300 : 80 });
  }
  S.sel = placesDesArrets(arrets, large())[choisi] ?? S.perle;
  if (vue === 'module')
    vit(1900, (p) => (S.rond = p), { ease: aise, retard: lent ? 4200 : 2300, cle: 'rond' });

  return {
    vue(nom) {
      if (nom === vue) return;
      vue = nom;
      joue(1300, false);
    },
    pose(suivants, du) {
      arrets = suivants;
      due = du;
      choisi = arretDuMembre(arrets);
      places = places.slice(0, arrets.length);
      joue(1000, false);
      va({ sel: placesDesArrets(arrets, large())[choisi] ?? S.sel }, 900);
    },
    choisis(i, main) {
      if (!arrets[i]) return;
      choisi = i;
      va({ sel: placesDesArrets(arrets, large())[i]! }, main ? 260 : 900, { ease: doux });
      va({ selF: main && arrets[i]!.etat !== 'ici' ? 1 : 0 }, 320);
      bouge();
    },
    proche(clientX) {
      const a = (clientX - cadre().left - S.ox) / Math.max(1, S.L);
      let mieux = 0;
      places.forEach((p, i) => {
        if (Math.abs(p - a) < Math.abs(places[mieux]! - a)) mieux = i;
      });
      return mieux;
    },
    suis(ms) {
      mesure();
      va(cible(), ms);
      // The names move by the sheet meanwhile: an image for each of their steps.
      vit(ms, () => undefined, { cle: 'suis' });
      bouge();
    },
    detruis() {
      mort = true;
      cancelAnimationFrame(image);
      guetteur?.disconnect();
      theme.disconnect();
      toile.removeEventListener('contextrestored', lance);
      legs = { S: { ...S }, quand: performance.now() };
      // Given back at once: Safari keeps the memory of a canvas long after the page is left.
      for (const c of [
        toile,
        fond,
        toiles.net,
        toiles.loin,
        ...toiles.chaineNet,
        ...toiles.chaineLoin,
      ])
        c.width = c.height = 0;
    },
  };
}
