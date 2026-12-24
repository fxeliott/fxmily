import { typographier } from '@/lib/pedagogie/copy';

import {
  type Bougie,
  bougiesDe,
  type DonneesCercle,
  type EtatCercle,
  fautesDeCercle,
  type Jeu,
  type Mot,
  type NomSource,
  type NomTrade,
  pourCent,
  serieDe,
} from '@/lib/pedagogie/scene-juges/cercle';

import type { Attributs, FaireActeur, Kit } from '../kit';

/**
 * ONE circle of light on the dark, and one camera that only ever steps back. Who copies sees a trade through the circle: his
 * entry, and a fall. His own hand widens it: the fall is a small step back inside a rise, with a reason and a stop. Then the
 * trade itself is one stroke among two hundred, and what he knew of his own last one gives the circle its size.
 * The candles, the prices, the runs and every word come from the card ; `etats` names what each moment plays.
 */

const borne = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const entre = (a: number, b: number, x: number) => a + (b - a) * x;
/** From 0 at `a` to 1 at `b`, without a corner. */
const passage = (x: number, a: number, b: number) => {
  const k = borne((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** What the market shows of a candle a fraction `f` after it opened: one end, then the other, then its close. */
function vu(b: Bougie, f: number): Bougie {
  if (f >= 1) return b;
  const p = b.c >= b.o ? [b.o, b.l, b.h, b.c] : [b.o, b.h, b.l, b.c];
  const pas = [1, 2, 3].map((k) => Math.abs(p[k]! - p[k - 1]!));
  let reste = f * pas.reduce((a, v) => a + v, 0);
  let [h, l, c] = [b.o, b.o, b.o];
  for (let k = 0; k < 3 && reste > 0; k++) {
    c = p[k]! + (p[k + 1]! - p[k]!) * (pas[k] ? borne(reste / pas[k]!) : 1);
    [h, l] = [Math.max(h, c), Math.min(l, c)];
    reste -= pas[k]!;
  }
  return { o: b.o, h, l, c };
}

/** What the camera looks at: the instant and the price in the middle, and how many pixels each one is worth. */
interface Vue {
  readonly tx: number;
  readonly py: number;
  readonly px: number;
  readonly qy: number;
}
/** A true step back: the scales go by ratios and the middle follows them, so one point of the image never moves. */
function mele(p: Vue, q: Vue, w: number): Vue {
  const px = p.px * (q.px / p.px) ** w;
  const qy = p.qy * (q.qy / p.qy) ** w;
  const part = (a: number, b: number, x: number) =>
    Math.abs(1 / b - 1 / a) < 1e-5 ? w : (1 / x - 1 / a) / (1 / b - 1 / a);
  return {
    px,
    qy,
    tx: entre(p.tx, q.tx, part(p.px, q.px, px)),
    py: entre(p.py, q.py, part(p.qy, q.qy, qy)),
  };
}

const COURT = 700;
/** One loss of the run, as it is lived ; the time the run stays full before the step back ; the step back. */
const [COUP, PLEIN, RECULE] = [380, 700, 2600];
/** Where the handle stands on the circle: low on its right, so its arrows and the way to pull are nearly the same. */
const ANGLE = 0.42;
/** What is shown, from 0 to 1. */
const CACHE = { marche: 0, prix: 0, entree: 0, perte: 0, signal: 0, raison: 0, stop: 0, poignee: 0, sorti: 0, traits: 0, sien: 0, mains: 0, toi: 0, questions: 0, cote: 0, histoire: 0 }; // prettier-ignore
/**
 * `T`: the instant the market has reached. `seuil`: the candles before it are the past he does not look at. `ouv`: the size of
 * the circle, 0 closed, 1 as wide as the stage, 2 gone. `serre`: closed tighter. `tp`, `tc`: the scale and the middle of the
 * two hundred strokes. `cote`: how far the circle has stepped aside for its questions. `n`: his number. `vus`: the losses already lived. `note`: where the image comes from.
 */
const S0 = { ...CACHE, note: 0, T: 0, seuil: 0, ouv: 0, serre: 0, tp: 1, tc: 0, n: 0, vus: 0 };
type Etat = typeof S0;

export const acteur: FaireActeur = (kit: Kit) => {
  const fautes = fautesDeCercle(kit.donnees);
  if (fautes.length > 0) throw new Error(`cercle : ${fautes.join(' ; ')}`);
  const d = kit.donnees as unknown as DonneesCercle;
  const { svg, el, vit, aise, doux, droit, large, calme, clair, cadre, couleurs } = kit;
  const B = bougiesDe(d.marche);
  const SYSTEME = [...d.systeme].map((x) => x === 'g');
  const { n: SERIE, de: DEBUT_SERIE } = serieDe(d.systeme);
  const [MILIEU, CENTRE] = [(SYSTEME.length - 1) / 2, DEBUT_SERIE + (SERIE - 1) / 2];
  const { premier: PREMIER, second: SECOND } = d.cas;

  const S: Etat = { ...S0, T: PREMIER.debut - 2, seuil: PREMIER.debut - 2, tc: CENTRE };
  let joue: Jeu = 'signal';
  let trade: NomTrade = 'premier';
  let source: NomSource = 'marche';
  /** Where he closed it, null while he holds it ; and whether he has answered: from then on, the image starts at the question. */
  let sorti: number | null = null;
  let repondu = false;
  /** How far his hand has opened the circle, 0 to 1 ; and that it is done. */
  let main = 0;
  let fini = false;

  /* ---- where things stand ---- */
  const court = () => !large() && kit.hauteur() < COURT;
  const lieu = () => {
    const c = cadre();
    const h = large() ? c.h : Math.max(c.h, c.barre + 34);
    const [L, H] = [c.d - c.g, Math.max(40, c.b - h)];
    const Ra = Math.min(L * 0.4, H * (court() ? 0.48 : 0.45), 250);
    const R1 = Math.max(Ra * 1.1, Math.min(L / 2, H / 2, 330));
    const R0 = entre(Ra, Math.min(Ra, R1 * 0.6), S.serre);
    const cx = (c.g + c.d) / 2 - S.cote * questionsDe(rayon({ R0, R1 })).recul;
    return { c, h, L, H, cx, cy: (h + c.b) / 2, R0, R1 };
  };
  type Lieu = ReturnType<typeof lieu>;
  const rayon = (l: { readonly R0: number; readonly R1: number }) =>
    S.ouv <= 1
      ? entre(l.R0, l.R1, S.ouv)
      : l.R1 + (S.ouv - 1) * Math.hypot(kit.largeur(), kit.hauteur());

  /** The size of a word laid in the drawing: on a desk, on a phone, on a short one. */
  const taille = (grand: number, tel: number, bas: number) =>
    large() ? grand : court() ? bas : tel;
  /** The three questions, one under the other in the circle ; wider than it, they stand on its right and it makes room. */
  const questionsDe = (r: number) => {
    const corps = taille(23, 18, 15);
    const long = Math.max(...d.questions.map((q) => q.length)) * corps * 0.46;
    const tient = Math.sqrt(Math.max(0, r * r - (long / 2 + 12) ** 2)) - corps / 2;
    return tient < corps * 1.4
      ? { corps, pas: corps * 1.5, recul: (long + 16) / 2 }
      : { corps, pas: Math.min(r * 0.44, tient), recul: 0 };
  };

  const prixA = (t: number) => {
    const i = borne(Math.ceil(t) - 1, 0, B.length - 1);
    return vu(B[i]!, borne(t - i)).c;
  };
  /** The camera follows the closes, never the shakes. */
  const lisse = (t: number) => {
    const i = borne(Math.floor(t), 1, B.length - 1);
    return entre(B[i - 1]!.c, B[i]!.c, borne(t - i));
  };
  const plan = (de: number, a: number, bas: number, haut: number) => (l: Lieu): Vue => ({
    tx: (de + a) / 2,
    py: (bas + haut) / 2,
    px: l.L / (a - de),
    qy: (l.H * 0.8) / (haut - bas),
  }); // prettier-ignore
  /** From one candle to another, as high as they go ; `bas`: lower than all of them, for a stop that stands under. */
  const autour = (de: number, a: number, bas?: number) => {
    const la = B.slice(Math.max(0, Math.floor(de)), Math.ceil(a));
    const pied = bas ?? Math.min(...la.map((b) => b.l)) + 0.05 * d.perte;
    return plan(de, a, pied - 0.25 * d.perte, Math.max(...la.map((b) => b.h)) + 0.1 * d.perte);
  };
  const VUES = {
    /** Held close: nothing but his entry and the last candles. */
    pres: (l: Lieu): Vue => {
      const { entree, debut } = d.cas[trade];
      const p = lisse(S.T);
      return {
        tx: S.T - 0.25,
        py: S.T <= debut ? p : entre(p, (entree + p) / 2, borne((S.T - debut) * 1.5)),
        px: (2 * l.R0) / 9,
        qy: l.R0 / d.perte,
      };
    },
    /** What came next, as wide as it needs and no wider. */
    suite: (l: Lieu): Vue => ({
      tx: S.T - 4.6,
      py: (d.cas[trade].entree + lisse(S.T)) / 2,
      px: (2 * l.R0) / 15,
      qy: (l.R0 * 0.54) / d.perte,
    }),
    loin: autour(-0.8, PREMIER.dit + 4),
    premier: autour(PREMIER.zone[2] - 0.3, PREMIER.dit + 12, PREMIER.stop),
    second: autour(SECOND.zone[2] - 4.2, SECOND.dit + 10, SECOND.stop),
    fiche: (l: Lieu): Vue => ({
      tx: PREMIER.dit - 4.5,
      py: PREMIER.stop + 0.57 * d.perte,
      px: (2 * l.R1) / 25,
      qy: (2 * l.R1 * 0.26) / d.perte,
    }),
    /** The whole market is one point. */
    point: (l: Lieu): Vue => ({ tx: S.T - 1, py: lisse(S.T), px: l.R0 / 90, qy: l.R0 / 6000 }),
  };
  type NomVue = keyof typeof VUES;
  let vue: { de: (l: Lieu) => Vue; vers: NomVue; w: number } = {
    de: VUES.pres,
    vers: 'pres',
    w: 1,
  };
  const camera = (l: Lieu): Vue => {
    const a = VUES[vue.vers](l);
    if (vue.w >= 1) return a;
    return vue.w <= 0 ? vue.de(l) : mele(vue.de(l), a, vue.w);
  };
  const poser = (nom: NomVue) => {
    vue = { de: VUES[nom], vers: nom, w: 1 };
  };

  /* ---- what moves ---- */
  type Suite = { retard?: number; ease?: (x: number) => number };
  const va = (c: Partial<Etat>, ms = 500, { retard = 0, ease = doux }: Suite = {}) =>
    (Object.keys(c) as (keyof Etat)[]).forEach((k) => {
      let de: number | null = null;
      vit(
        ms,
        (x) => {
          de ??= S[k];
          S[k] = entre(de, c[k]!, x);
        },
        { cle: `s-${k}`, retard, ease },
      );
    });
  const apres = (ms: number, cle: string, fin: () => void) =>
    vit(1, () => undefined, { retard: ms, cle, fin });
  const annule = (...cles: string[]) => cles.forEach((cle) => vit(1, () => undefined, { cle }));
  /** Time to read, that reduced motion does not take away: the clock of the scene is asked at each image. */
  const lu = (ms: number, fin: () => void) => {
    const la = kit.temps() + ms;
    const veille = () =>
      vit(1, () => undefined, { cle: 'lu', fin: () => (kit.temps() < la ? veille() : fin()) });
    veille();
  };
  const recule = (nom: NomVue, ms: number) => {
    const l0 = lieu();
    const c = camera(l0);
    vue = {
      de: (l) => ({ ...c, px: (c.px * l.R0) / l0.R0, qy: (c.qy * l.R0) / l0.R0 }),
      vers: nom,
      w: 0,
    };
    vit(ms, (x) => (vue.w = x), { ease: aise, cle: 'camera' });
  };
  /** Another market, or another place on it: the stage goes dark first, so nothing jumps. */
  const change = (neuf: () => void) => {
    va(CACHE, 300);
    apres(340, 'scene', () => {
      sorti = null;
      neuf();
    });
  };

  /* ---- what is drawn, from the back to the front ---- */
  const defs = el('defs', {}, svg);
  type Arret = readonly [number, string, number?];
  const encre = (id: string) => `url(#fx-cercle-${id})`;
  const degrade = (nom: 'linearGradient' | 'radialGradient', id: string, arrets: readonly Arret[], a: Attributs = {}) => {
    const g = el(nom, { id: `fx-cercle-${id}`, ...a }, defs);
    return { g, stops: arrets.map(([offset, c, o = 1]) => el('stop', { offset, 'stop-color': c, 'stop-opacity': o }, g)) };
  }; // prettier-ignore
  for (const sens of ['hausse', 'baisse'] as const) {
    const g = el('linearGradient', { id: `fx-cercle-${sens}`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, class: `fx-scene-${sens}-haut` }, g);
    el('stop', { offset: 1, class: `fx-scene-${sens}-bas` }, g);
  }
  const { texte: T1, bleu: BLEU, bleuClair: LUMIERE, fond: NOIR } = couleurs;
  const nappe = degrade('linearGradient', 'zone', [[0, BLEU, 0.44], [1, BLEU, 0.1]], { x1: 0, y1: 0, x2: 0, y2: 1 }); // prettier-ignore
  const sol = degrade('linearGradient', 'sol', [[0, T1, 0.03], [1, T1, 0.16]], { x1: 0, y1: 0, x2: 0, y2: 1 }); // prettier-ignore
  degrade('radialGradient', 'lueur', [
    [0, LUMIERE, 0.85],
    [0.3, BLEU, 0.4],
    [1, BLEU, 0],
  ]);
  degrade('linearGradient', 'bord', [[0, LUMIERE, 0.8], [0.5, BLEU, 0.4], [1, LUMIERE, 0.6]], { x1: 0.1, y1: 0, x2: 0.9, y2: 1 }); // prettier-ignore
  const nuit = degrade('radialGradient', 'nuit', [[0.72, NOIR, 0], [0.9, NOIR, 0.55], [1, NOIR]], { gradientUnits: 'userSpaceOnUse' }); // prettier-ignore
  const halo = degrade('radialGradient', 'halo', [[0.8, BLEU, 0], [0.806, BLEU, 0.3], [0.87, BLEU, 0.1], [1, BLEU, 0]], { gradientUnits: 'userSpaceOnUse' }); // prettier-ignore

  const trait = (stroke: string, w: number, a: Attributs = {}) =>
    el('path', { fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', opacity: 0, ...a }, svg); // prettier-ignore
  const zone = el('rect', { fill: encre('zone'), rx: 3, opacity: 0 }, svg);
  const hautDeZone = trait(BLEU, 1.6);
  const aire = el('rect', { fill: encre('sol'), opacity: 0 }, svg);
  const corps = B.map((b, i) => {
    const g = el('g', {}, svg);
    return { b, i, g, meche: el('path', { 'stroke-width': 1.4, 'stroke-linecap': 'round' }, g), r: el('rect', {}, g) }; // prettier-ignore
  });
  const ligneE = trait(T1, 1.6);
  const ligneS = trait(T1, 1.8, { 'stroke-dasharray': '7 6', 'stroke-linecap': 'butt' });
  const mesure = trait(T1, 1.6);
  const lueur = el('circle', { fill: encre('lueur'), opacity: 0 }, svg);
  const point = el('circle', { opacity: 0 }, svg);
  const sortie = el('circle', { r: 6, fill: NOIR, stroke: T1, 'stroke-width': 2, opacity: 0 }, svg);
  const axe = trait(couleurs.faible, 1);
  const gagnes = trait(couleurs.doux, 2, { 'stroke-linecap': 'butt' });
  const perdus = trait(couleurs.faible, 2, { 'stroke-linecap': 'butt' });
  const lesSiens = trait(LUMIERE, 3);
  const mains = trait(T1, 3);
  const voile = el('rect', { x: 0, y: 0, fill: encre('nuit') }, svg);
  const aura = el('circle', { fill: encre('halo') }, svg);
  const bord = el('circle', { fill: 'none', stroke: encre('bord'), 'stroke-width': 1.6 }, svg);
  const petit = el('circle', { fill: 'none', 'stroke-width': 1.8, opacity: 0 }, svg);

  /* ---- larger words, laid in the drawing: a name of the stage has one size only ---- */
  const ecrit = (dit: string, fill: string, graisse: number) => {
    const e = el('text', { fill, 'font-weight': graisse, 'letter-spacing': '-0.018em', opacity: 0 }, svg); // prettier-ignore
    e.textContent = typographier(dit);
    return e;
  };
  const placer = (e: Element, x: number, y: number, o: number, taille: number, ancre = 'middle') =>
    att(e, { x, y: y + taille * 0.35, 'font-size': taille, 'text-anchor': ancre, opacity: o });
  const plaque = el('rect', { fill: 'var(--fx-scene-loin)', stroke: couleurs.filet, 'stroke-width': 1, opacity: 0 }, svg); // prettier-ignore
  const signal = [ecrit(d.signal[0], couleurs.faible, 540), ecrit(d.signal[1], T1, 640)] as const;
  const perdu = ecrit(d.mots.moins, T1, 680);
  const questions = d.questions.map((q) => ecrit(q, couleurs.doux, 600));

  const nom = (m: Mot, genre?: 'bleu' | 'gris') => kit.etiquette(d.mots[m], genre);
  const N = { entree: nom('entree'), zone: nom('zone', 'bleu'), stop: nom('stopDit'), sorti: nom('sorti'), histoire: nom('histoire'), toi: nom('toi'), lui: nom('lui'), gagnes: nom('gagnes', 'gris'), perdus: nom('perdus', 'gris') }; // prettier-ignore
  const origine = kit.etiquette(d.source.marche[0], 'gris');

  /* ---- his hand on the edge of the circle ---- */
  const tirable = () => joue === 'elargit' && !fini && S.poignee > 0.4;
  const ouvre = (u: number) => {
    if (!tirable()) return;
    main = borne(u);
    S.ouv = main;
    vue = { de: VUES.pres, vers: 'loin', w: main };
    S.raison = passage(main, 0.42, 0.6);
    S.stop = passage(main, 0.72, 0.88);
    const la = d.decouvre.filter(([seuil]) => main >= seuil).at(-1);
    if (la) kit.dit(la[1]);
    if (main >= 0.985) finit();
  };
  const finit = () => {
    fini = true;
    main = 1;
    vue.w = 1;
    va({ raison: 1, stop: 1, poignee: 0, perte: 0 }, 300);
    va({ ouv: 2 }, 1300, { retard: 250, ease: aise });
    lu(2600, () => {
      kit.dit(d.ouvert);
      kit.garde('elargi', 1);
      kit.pret(true);
    });
  };
  /** Nearly there, the circle ends its way by itself. */
  const lache = () => {
    const de = main;
    if (de > 0.86 && !fini) vit(350, (x) => ouvre(entre(de, 1, x)), { cle: 'main' });
  };
  const distance = (x: number, y: number) => {
    const l = lieu();
    return Math.hypot(x - l.cx, y - l.cy);
  };
  const course = () => {
    const l = lieu();
    return l.R1 - l.R0;
  };
  const poignee = kit.poignee(d.poignee, 'rond', {
    min: 0,
    max: 1,
    pas: 0.08,
    sens: 'horizontal',
    lire: () => main,
    ecrire: ouvre,
    valeurA: (x, y) => (distance(x, y) - lieu().R0) / course(),
    dire: (v) => `${Math.round(v * 100)} %`,
    lache,
  });
  // Its edge is pulled from anywhere, always outwards: a finger does not have to find the handle.
  let tient: { readonly loin: number; readonly u: number } | null = null;
  const loinDe = (v: PointerEvent) => distance(...kit.lieu(v));
  svg.addEventListener('pointerdown', (v) => {
    if (!tirable()) return;
    svg.setPointerCapture?.(v.pointerId);
    tient = { loin: loinDe(v), u: main };
  });
  svg.addEventListener('pointermove', (v) => {
    if (tient) ouvre(tient.u + (loinDe(v) - tient.loin) / course());
  });
  for (const fin of ['pointerup', 'pointercancel'] as const)
    svg.addEventListener(fin, () => {
      if (tient) lache();
      tient = null;
    });

  /* ---- what each moment plays ---- */
  const montrer = (nom: NomTrade, t: number) => {
    trade = nom;
    S.T = t;
    S.seuil = d.cas[nom].debut;
  };
  /** The fall he has to live, as slow as a real one feels ; `retard`: once his entry is on the stage. */
  const tombe = (retard: number) => {
    const { debut, dit } = d.cas[trade];
    va({ entree: 1 }, 400, { retard: retard - 200 });
    va({ perte: 1 }, 400, { retard: retard + 300 });
    va({ T: dit }, 2600 + (dit - debut) * 430, { retard, ease: droit });
  };
  const recul = (e: EtatCercle, moment: string, suivi: boolean) => {
    const nom = e.trade!;
    const t = d.cas[nom];
    const choix = kit.reponses[moment];
    if (typeof choix === 'number') {
      change(() => {
        montrer(nom, t.fin);
        S.ouv = S.serre = 0;
        poser('suite');
        repondu = true;
        sorti = choix === e.coupe ? t.dit : null;
        va({ marche: 1, prix: 1, entree: 1, sorti: sorti === null ? 0 : 1 }, 500);
      });
      return;
    }
    repondu = false;
    // The signal he has just accepted: the very same image goes on.
    if (suivi && nom === trade) {
      va({ ...CACHE, marche: 1, prix: 1 }, 400);
      va({ seuil: t.debut }, 900);
      S.T = t.debut;
      tombe(600);
      return;
    }
    change(() => {
      montrer(nom, t.debut - 2);
      S.ouv = S.serre = 0;
      poser('pres');
      va({ marche: 1, prix: 1 }, 500);
      va({ signal: 1 }, 500, { retard: 300 });
      apres(2300, 'signal', () => va({ signal: 0 }, 400));
      va({ T: t.debut }, 1100, { ease: droit });
      apres(1100, 'temps', () => tombe(600));
    });
  };
  /** He keeps it, or closes it ; then the market says the rest. Returns what the image needs before its result is said. */
  const repond = (coupe: boolean): number => {
    const t = d.cas[trade];
    const de = repondu ? t.dit : Math.max(S.T, t.debut + 0.3);
    annule('scene', 'signal', 'temps');
    repondu = true;
    sorti = coupe ? de : null;
    S.T = de;
    va({ marche: 1, prix: 1, entree: 1, signal: 0, sorti: coupe ? 1 : 0, perte: coupe ? 0 : 1 }, 280); // prettier-ignore
    recule('suite', 900);
    const ms = Math.min(3600, (t.fin - de) * 430);
    va({ T: t.fin }, ms, { retard: 450, ease: droit });
    return 450 + ms;
  };
  const elargit = () => {
    fini = kit.reponses['elargi'] !== undefined;
    main = fini ? 1 : 0;
    kit.reserve([...d.decouvre.map((p) => p[1]), d.ouvert]);
    kit.pret(fini);
    if (fini) kit.dit(d.ouvert);
    const k = fini ? 1 : 0;
    va({ serre: 1 }, 900, { ease: aise });
    change(() => {
      montrer('premier', PREMIER.dit);
      S.ouv = 2 * k;
      vue = { de: VUES.pres, vers: 'loin', w: k };
      va({ marche: 1, prix: 1, entree: 1, perte: 1 - k, raison: k, stop: k }, 600);
      va({ poignee: 1 - k }, 500, { retard: 500 });
    });
  };
  /** The instant the price meets the stop of the one who analysed. */
  const touche = (nom: NomTrade): number => {
    const t = d.cas[nom];
    let i = t.debut;
    while (i < t.dit && prixA(i) > t.stop) i += 0.02;
    return i;
  };
  /** He has it right, and the image says why: the price comes back a little, or his way out is marked on the stop. */
  const donneRaison = () => {
    if (trade === 'premier') return va({ T: PREMIER.dit + 2 }, 1600, { ease: droit });
    sorti = touche(trade);
    va({ sorti: 1 }, 500);
  };
  /** The same fall, with the plan of the one who analysed. */
  const avecPlan = (nom: NomTrade, juste: boolean) => {
    const t = d.cas[nom];
    const la = { marche: 1, prix: 1, entree: 1, raison: 1, stop: 1 };
    // It comes back a little once he has it right: the image says why.
    const bout = t.dit + (juste && nom === 'premier' ? 2 : 0);
    if (trade === nom && S.ouv > 1.5 && S.marche > 0.5) {
      sorti = null;
      va({ ...CACHE, ...la, ouv: 2, serre: 0, T: bout }, 700);
      recule(nom, 1500);
      return;
    }
    change(() => {
      montrer(nom, juste ? bout : t.debut);
      S.ouv = 2;
      S.serre = 0;
      poser(nom);
      va(la, 600);
      if (juste) donneRaison();
      else va({ T: bout }, 1800, { retard: 400, ease: droit });
    });
  };
  /** `revele`: he comes back to a run he has already lived ; if not, the engine says his number just after. */
  const serie = (revele: boolean) => {
    va(CACHE, 450);
    if (S.ouv > 1) recule('point', 1100);
    if (revele) {
      S.vus = SERIE;
      va({ tp: 0, tc: MILIEU, ouv: 2, serre: 0 }, 900, { ease: aise });
      va({ traits: 1, sien: 1, toi: 1 }, 600, { retard: 700 });
      return;
    }
    S.vus = 0;
    va({ ouv: 0, serre: 0 }, 1100, { ease: aise });
    va({ mains: 1 }, 500, { retard: 900 });
  };
  /** The run is lived one loss at a time, past his own number ; then the same step back: seven strokes among two hundred. */
  const vivre = (): number => {
    const vecue = 350 + SERIE * COUP + PLEIN;
    [S.tp, S.tc, S.vus] = [1, CENTRE, 0];
    va({ mains: 0 }, 300);
    va({ sien: 1 }, 200, { retard: 200 });
    vit(
      SERIE * COUP,
      (x) => {
        S.vus = x * SERIE;
        kit.chiffre(Math.max(1, Math.ceil(S.vus)));
      },
      { ease: droit, retard: 350, cle: 's-vus' },
    );
    va({ traits: 1 }, 900, { retard: vecue + 300 });
    va({ tp: 0, tc: MILIEU, ouv: 2 }, RECULE, { retard: vecue, ease: aise });
    va({ toi: 1 }, 600, { retard: vecue + RECULE });
    return vecue + RECULE + 300;
  };
  const cleFiche = Object.keys(d.etats).find((k) => d.etats[k]!.joue === 'fiche') ?? '';
  const trace = () => (Array.isArray(kit.reponses[cleFiche]) ? (kit.reponses[cleFiche] as unknown[]) : []); // prettier-ignore
  /** What he knew comes on the stage, one thing after the other, and the circle grows with each. */
  const savoir = (ms = 600) => {
    const [raison, stop, histoire] = [0, 1, 2].map((k) => (trace()[k] === 0 ? 1 : 0)) as [number, number, number]; // prettier-ignore
    va({ raison, stop, histoire }, ms);
    va({ ouv: [0, 0.4, 0.72, 1][raison + stop + histoire]! }, ms * 1.5, { ease: aise });
  };
  const sien = (reste: boolean) => {
    if (reste) return savoir();
    va({ serre: court() ? 0.15 : large() ? 0.35 : 1 }, 700, { ease: aise });
    change(() => {
      montrer('premier', PREMIER.dit);
      poser('fiche');
      if (S.ouv > 1) S.ouv = 1;
      va({ marche: 0.6, prix: 1, entree: 0.8 }, 700);
      savoir(700);
    });
  };
  /** The signal comes, then no signal comes any more ; the three questions stay, his own in blue. */
  const seul = () => {
    va(CACHE, 400);
    va({ ouv: 0.55, serre: 0 }, 1100, { ease: aise });
    va({ signal: 1 }, 500, { retard: 500 });
    apres(2300, 'signal', () => va({ signal: 0 }, 900));
    va({ cote: 1 }, 900, { retard: 2400, ease: aise });
    va({ questions: 1 }, 1400, { retard: 2600 });
  };
  function entrer(
    e: EtatCercle,
    moment: string,
    avant: string | null,
    pas: string,
    juste: boolean,
    revele: boolean,
  ) {
    const deSignal = joue === 'signal' && avant !== null;
    annule('scene', 'signal', 'temps', 'lu', 'main');
    const reste = joue === 'fiche' || joue === 'raconte';
    joue = e.joue;
    tient = null;
    source = joue === 'serie' ? 'systeme' : joue === 'fiche' || joue === 'raconte' ? 'exemple' : 'marche'; // prettier-ignore
    if (joue === 'signal') {
      const neuf = () => {
        const { debut } = PREMIER;
        montrer('premier', debut - 2);
        S.seuil = debut - 2;
        S.ouv = S.serre = 0;
        poser('pres');
        va({ marche: 1 }, 1200);
        va({ note: 1 }, 700, { retard: 900 });
        va({ prix: 1 }, 900, { retard: 300 });
        va({ T: debut }, 2100, { ease: droit });
        va({ signal: 1 }, 650, { retard: 1900 });
      };
      if (avant === null) neuf();
      else change(neuf);
    }
    if (joue !== 'signal') va({ note: joue === 'seul' ? 0 : 1 }, 500);
    if (joue === 'recul') recul(e, moment, deSignal);
    if (joue === 'elargit') elargit();
    if (joue === 'plan') avecPlan(e.pas![pas] ?? 'premier', juste);
    if (joue === 'serie') serie(revele);
    if (joue === 'fiche' || joue === 'raconte') sien(reste);
    if (joue === 'seul') seul();
  }

  /* ---- one image ---- */
  function att(e: Element, a: Attributs) {
    for (const [k, v] of Object.entries(a))
      e.setAttribute(k, typeof v === 'number' ? v.toFixed(3) : v);
  }
  /** What a word of this size takes, near enough to stand on a plate. */
  const largeurDe = (t: string, taille: number) => t.length * taille * 0.512;

  function peindreMarche(l: Lieu, m: Vue, r: number, t: number) {
    const { cx, cy, c } = l;
    const X = (i: number) => cx + (i - m.tx) * m.px;
    const Y = (p: number) => cy - (p - m.py) * m.qy;
    const A = d.cas[trade];
    const grand = large();
    const exemple = joue === 'fiche' || joue === 'raconte';
    const ouvert = S.ouv > 1.4;
    const droite = S.ouv > 1.5 ? kit.largeur() : cx + r;
    const pas = Math.max(1.6, m.px * 0.62);
    /** Who copies does not look at what came before: he sees it only once the circle opens. */
    const aveugle =
      borne(2 - S.ouv * 2) *
      (joue === 'elargit' ? 1 - passage(main, 0.05, 0.35) : joue === 'plan' || exemple ? 0 : 1);
    for (const k of corps) {
      const x = X(k.i + 0.5);
      const f = S.T - k.i;
      const dehors = f <= 0 || x < cx - r - m.px || x > droite + m.px;
      const bordGauche = grand && S.ouv > 1 ? passage(x, c.g - 14, c.g + 46) : 1;
      const o = dehors ? 0 : S.marche * bordGauche * entre(1, 0.24, aveugle * borne(S.seuil - k.i));
      k.g.style.display = o < 0.01 ? 'none' : '';
      if (o < 0.01) continue;
      const b = vu(k.b, f);
      const sens = b.c >= b.o ? 'hausse' : 'baisse';
      const [haut, bas] = [Y(Math.max(b.o, b.c)), Y(Math.min(b.o, b.c))];
      att(k.g, { opacity: o });
      att(k.meche, { d: `M${x.toFixed(1)} ${Y(b.h).toFixed(1)}V${Y(b.l).toFixed(1)}`, stroke: couleurs[sens] }); // prettier-ignore
      att(k.r, { x: x - pas / 2, y: haut, width: pas, height: Math.max(1.6, bas - haut), rx: Math.min(4, pas / 6), fill: encre(sens) }); // prettier-ignore
    }

    /* the plan of the one who analysed: where the move began, where his idea is wrong */
    const [zb, zh, zi] = A.zone;
    const zx = Math.max(X(zi), grand ? c.g : -20);
    const zl = Math.max(0, (droite - zx) * passage(S.raison, 0, 1));
    att(zone, {
      x: zx,
      y: Y(zh),
      width: zl,
      height: Math.max(0, Y(zb) - Y(zh)),
      opacity: S.raison,
    });
    att(hautDeZone, { d: `M${zx.toFixed(1)} ${Y(zh).toFixed(1)}h${zl.toFixed(1)}`, opacity: S.raison }); // prettier-ignore
    const ys = Y(A.stop) + 3;
    att(ligneS, { d: `M${zx.toFixed(1)} ${ys.toFixed(1)}H${entre(zx, droite, S.stop).toFixed(1)}`, opacity: S.stop }); // prettier-ignore
    const nommes = ouvert || joue === 'elargit' || (exemple && r > 88) ? 1 : 0;
    const xn = exemple ? cx - r * 0.6 : trade === 'premier' ? Math.max(X(zi + 4), ouvert ? 0 : cx - r * 0.6) : X(A.dit) + 26; // prettier-ignore
    N.zone.dit(d.mots[exemple ? 'raison' : 'zone']);
    N.zone.place(xn, Y((zb + zh) / 2), nommes * passage(S.raison, 0.6, 1), 'g');
    N.stop.dit(d.mots[exemple ? 'sortie' : trade === 'second' ? 'stop' : 'stopDit']);
    N.stop.place(exemple ? cx - r * 0.5 : xn, ys + 15, nommes * passage(S.stop, 0.6, 1), 'g');

    /* his position: the entry, and the ground lost since */
    const p = prixA(S.T);
    const [xT, x0, yE, yP] = [X(S.T), X(A.debut), Y(A.entree), Y(p)];
    att(ligneE, {
      d: `M${x0.toFixed(1)} ${yE.toFixed(1)}H${droite.toFixed(1)}`,
      opacity: S.entree,
    });
    const [xs, ps] = sorti === null ? [xT, p] : [X(sorti), prixA(sorti)];
    att(aire, { x: x0, y: yE, width: Math.max(0, xs - x0), height: Math.max(0, Y(ps) - yE), opacity: ps < A.entree ? S.entree * (joue === 'plan' || exemple ? 0.5 : 1) : 0 }); // prettier-ignore
    const suite = vue.vers === 'suite';
    const remonte = suite && trade === 'premier';
    const xm = xT + Math.max(12, m.px * 0.55);
    const perte = yP - yE > 16 && !remonte ? S.perte : 0;
    att(mesure, { d: `M${(xm - 5).toFixed(1)} ${yE.toFixed(1)}h10M${xm.toFixed(1)} ${yE.toFixed(1)}V${yP.toFixed(1)}M${(xm - 5).toFixed(1)} ${yP.toFixed(1)}h10`, opacity: perte * 0.75 }); // prettier-ignore
    const moins = (q: number) => typographier(d.mots.moins.replace('{n}', String(pourCent(A.entree - q, d.perte)).replace('.', ','))); // prettier-ignore
    const dit = moins(p);
    if (perdu.textContent !== dit) perdu.textContent = dit;
    const corpsDit = taille(26, 19, 15);
    // Beside the measure while the circle has the room ; under the price when it does not ; inside once the camera is back.
    const corde = (y: number) => Math.sqrt(Math.max(0, r * r - (y - cy) ** 2));
    /** As far from the middle as the circle still holds a line of these words, centred there. */
    const tient = (y: number) => Math.min(corde(y - corpsDit / 2), corde(y + corpsDit / 2)) - 3;
    // Its place is chosen once, for the end of the fall and for the longest loss said on the way (« 0,6 » is longer than « 1 »): the
    // words neither jump nor cross the edge while the number grows.
    const fond = S.T > A.dit ? p : prixA(A.dit);
    const chute = (A.entree - fond) * m.qy;
    // Held close, the camera goes down with the price, and ends with the middle of the fall in its own ; a wick may go lower for an
    // instant, the words do not follow it.
    const yFond = S.T < A.dit && vue.vers === 'pres' ? cy + chute / 2 : Y(fond);
    const signes = Math.max(...[0.3, 0.6, 1].map((u) => moins(entre(A.entree, fond, u)).length));
    const long = signes * (corpsDit * 0.48 + 0.65);
    const sous = !suite && !ouvert && xm + 14 + long > cx + tient(yFond - chute / 2);
    const bas = tient(yFond + corpsDit * 1.25);
    const quitte = joue === 'elargit' ? 1 - passage(main, 0.02, 0.2) : 1;
    /** A circle too narrow for a name on its line: the line goes on outside, to its name. */
    const etroit = !ouvert && corde(yE - 24) < 52;
    if (suite && !etroit) placer(perdu, xm - 12, yE + corpsDit, perte, corpsDit, 'end');
    else if (sous && !etroit && 2 * bas >= long)
      placer(perdu, borne(xm + 8, cx - bas + long, cx + bas), Math.min(yP, yFond) + corpsDit * 1.25, perte * quitte, corpsDit, 'end'); // prettier-ignore
    // A circle narrower than the words: they stand beside it, never across its edge ; under it where his hand pulls the side.
    else if (sous && joue === 'elargit')
      placer(perdu, cx, cy + r + corpsDit, perte * quitte, corpsDit); // prettier-ignore
    else if (sous || suite)
      placer(perdu, Math.min(cx + r + 10, kit.largeur() - 6 - dit.length * corpsDit * 0.5), Math.max(yE + 20, (yE + yP) / 2), perte * quitte, corpsDit, 'start'); // prettier-ignore
    else placer(perdu, xm + 14, (yE + yP) / 2, perte * quitte, corpsDit, 'start');
    const bout = corde(yE) * 0.86;
    const cede = joue === 'elargit' ? 1 - passage(main, 0.1, 0.3) + passage(S.ouv, 1.4, 2) : 1;
    N.entree.dit(d.mots[joue === 'plan' ? 'entreeDite' : 'entree']);
    // Come back, the price stands on his line: its name leaves, then lies at the other end, once the fall has made room.
    const part = remonte ? passage(S.T, A.dit + 1, A.dit + 1.8) : 0;
    const revient = remonte && r > 120 ? passage(S.T, A.fin - 0.8, A.fin) : 0;
    const nomme = exemple ? 0 : S.entree * cede;
    // On the narrowest phone the line is hardly longer than its name: closer to the edge, or a wick stands in its first letter.
    const bord = grand ? 40 : kit.largeur() < 340 ? 8 : 18;
    if (etroit) N.entree.place(cx + corde(yE) + 8, yE, nomme * (remonte ? 1 - passage(S.T, A.dit, A.dit + 0.6) : 1), 'g'); // prettier-ignore
    else if (revient > 0) N.entree.place(cx - bout / 0.86 + 3, yE - 15, nomme * revient, 'g');
    else N.entree.place(ouvert ? kit.largeur() - bord : cx + bout - 2, yE + (remonte ? entre(-15, 16, passage(S.T, A.dit + 1, A.dit + 2)) : -15), nomme * (1 - part), 'd'); // prettier-ignore
    att(sortie, { cx: xs, cy: Y(ps), opacity: S.sorti });
    const depuis = sorti === null ? 0 : S.T - sorti;
    // Inside the circle, as near its point as the edge lets it ; under it when the circle is too narrow for these words.
    const [ySorti, demi] = [Y(ps) + 18, d.mots.sorti.length * (grand ? 4 : 3.5) + 4];
    const libre = corde(Math.max(Math.abs(ySorti - 9 - cy), Math.abs(ySorti + 9 - cy)) + cy) - demi;
    const milieu = libre > 0 ? borne(xs + 14 + demi, cx - libre, cx + libre) : cx;
    N.sorti.place(milieu, libre > 0 ? ySorti : cy + r + 11, sorti === null || !suite ? 0 : S.sorti * passage(depuis, 0.2, 1.4) * (1 - passage(depuis, 4.6, 6))); // prettier-ignore

    const vie = calme() ? 1 : 1 + 0.07 * Math.sin(t / 520);
    const vif = S.prix * (sorti === null ? 1 : 0.45);
    const rp = S.ouv > 0.6 ? 4 : 5.5;
    const jour = clair();
    att(point, { cx: xT, cy: yP, r: rp, fill: jour ? BLEU : '#fff', opacity: vif });
    att(lueur, { cx: xT, cy: yP, r: rp * 5.4 * vie, opacity: vif * (jour ? 0.55 : 0.9) });
  }

  /** Two hundred trades: up, won ; down, lost ; all of the same height, so the image never promises a gain. */
  function peindreSerie(l: Lieu, r: number) {
    const { cx, cy, c } = l;
    const [loin, pres] = [l.L / (SYSTEME.length + 3), (2 * l.R0 * 0.78) / SERIE];
    const ecart = loin * (pres / loin) ** S.tp;
    const k = S.tp <= 0 ? 0 : (1 / ecart - 1 / loin) / (1 / pres - 1 / loin);
    const milieu = entre(MILIEU, CENTRE, k);
    const haut = entre(Math.min(large() ? 92 : 42, l.H * 0.14), l.R0 * 0.42, S.tp);
    const x = (i: number) => cx + (i - milieu) * ecart;
    const larg = borne(ecart * 0.5, 1, 7);
    let [g, p, s] = ['', '', ''];
    if (S.traits > 0.01 || S.sien > 0.01)
      SYSTEME.forEach((gagne, i) => {
        const la = `M${x(i).toFixed(1)} ${cy.toFixed(1)}v`;
        if (i >= DEBUT_SERIE && i < DEBUT_SERIE + SERIE) {
          const vecu = borne(S.vus - (i - DEBUT_SERIE));
          if (vecu > 0) s += `${la}${(haut * vecu).toFixed(1)}`;
        } else if (gagne) g += `${la}${(-haut).toFixed(1)}`;
        else p += `${la}${haut.toFixed(1)}`;
      });
    // What he knows of the one he copies: the same strokes, very small, at the foot of his circle.
    const sue = S.histoire;
    if (sue > 0.01) {
      const [yb, pb, hb] = [cy + r * 0.82, (r * 1.02) / 60, r * 0.08];
      for (let i = -30; i <= 30; i++) {
        const gagne = SYSTEME[Math.round(CENTRE) + i];
        const la = `M${(cx + i * pb).toFixed(1)} ${yb.toFixed(1)}v${(gagne ? -hb : hb).toFixed(1)}`;
        if (gagne) g += la;
        else p += la;
      }
    }
    const fin = sue > 0.01 ? 1.1 : larg;
    att(gagnes, { d: g || 'M0 0', 'stroke-width': fin, opacity: Math.max(S.traits, sue) * 0.85 });
    att(perdus, { d: p || 'M0 0', 'stroke-width': fin, opacity: Math.max(S.traits * 0.55, sue * 0.85) }); // prettier-ignore
    att(lesSiens, { d: s || 'M0 0', 'stroke-width': Math.max(1.4, larg), 'stroke-linecap': S.tp > 0.5 ? 'round' : 'butt', opacity: S.sien }); // prettier-ignore
    att(axe, { d: `M${Math.max(c.g, cx - r).toFixed(1)} ${cy.toFixed(1)}H${Math.min(c.d, cx + r).toFixed(1)}`, opacity: Math.max(S.mains, S.sien) * 0.5 }); // prettier-ignore
    const [n, pm] = [Math.round(S.n), Math.min(l.R0 * 0.3, (2 * l.R0 * 0.74) / Math.max(1, S.n))];
    const siens = Array.from({ length: n }, (_, i) => `M${(cx + (i - (n - 1) / 2) * pm).toFixed(1)} ${cy.toFixed(1)}v${(l.R0 * 0.42).toFixed(1)}`); // prettier-ignore
    att(mains, { d: siens.join('') || 'M0 0', 'stroke-width': borne(pm * 0.4, 2, 7), opacity: S.mains * 0.85 }); // prettier-ignore
    const xs = x(CENTRE);
    att(petit, { cx: xs, cy: cy + haut * 0.5, r: Math.max(13, SERIE * ecart * 0.5 + 9, haut * 0.5 + 7), stroke: clair() ? BLEU : '#fff', opacity: S.toi }); // prettier-ignore
    // Between the small line above and the title under it, a short stage has no air to give: the two names come closer.
    const serres = court() ? 5 : 0;
    N.toi.place(xs, cy + haut + 32 - serres, S.toi);
    N.lui.place(cx, cy - haut - 26 + serres, S.toi);
    N.gagnes.place(c.g, cy - haut - 14, S.toi, 'g');
    N.perdus.place(c.g, cy + haut + 14, S.toi, 'g');
    // On the edge of its strokes, and of « Sa sortie » right over it: two names of one list, never two lines laid askew.
    N.histoire.place(cx - r * 0.5, cy + r * 0.74 - 13, r > 120 ? passage(sue, 0.6, 1) : 0, 'g');
  }

  function peins(t: number) {
    const l = lieu();
    const { cx, cy } = l;
    const [L, H, jour] = [kit.largeur(), kit.hauteur(), clair()];
    const souffle = tirable() && main < 0.02 && !calme() ? 1 + 0.02 * Math.sin(t / 420) : 1;
    const r = Math.max(8, rayon(l) * souffle);
    nappe.stops[0]!.setAttribute('stop-opacity', jour ? '0.3' : '0.44');
    sol.stops[1]!.setAttribute('stop-opacity', jour ? '0.1' : '0.16');
    halo.stops[1]!.setAttribute('stop-opacity', jour ? '0.16' : '0.3');
    halo.stops[2]!.setAttribute('stop-opacity', jour ? '0.05' : '0.1');
    peindreMarche(l, camera(l), r, t);
    peindreSerie(l, r);

    /* the circle: the light he is given */
    const o = borne(2 - S.ouv);
    att(nuit.g, { cx, cy, r });
    att(voile, { width: L, height: H, opacity: o });
    att(halo.g, { cx, cy, r: r * 1.24 });
    att(aura, { cx, cy, r: r * 1.24, opacity: o });
    att(bord, { cx, cy, r, opacity: o });
    svg.toggleAttribute('data-tire', tirable());
    poignee.place(cx + r * Math.cos(ANGLE), cy + r * Math.sin(ANGLE), S.poignee);

    /* what he receives, on the edge of his circle */
    const [grande, petite] = [taille(22, 18, 15), taille(16, 14, 14)];
    const [pl, ph] = [Math.max(largeurDe(d.signal[1], grande), largeurDe(d.signal[0], petite)) + grande * 2.2, grande + petite + 24]; // prettier-ignore
    const ps = Math.max(l.h + ph / 2 - 8, cy - r + 4);
    att(plaque, { x: cx - pl / 2, y: ps - ph / 2, width: pl, height: ph, rx: ph * 0.36, opacity: S.signal }); // prettier-ignore
    placer(signal[0], cx, ps - ph / 2 + 10 + petite / 2, S.signal, petite);
    placer(signal[1], cx, ps + ph / 2 - 11 - grande / 2, S.signal, grande);
    const manque = trace()[3];
    const { corps: corpsQ, pas, recul: aCote } = questionsDe(r);
    questions.forEach((q, i) => {
      q.setAttribute('fill', manque === i || manque === 3 ? LUMIERE : couleurs.doux);
      const [x, y, vu] = [aCote ? cx + r + 16 : cx, cy + (i - 1) * pas, borne(S.questions * 3 - i * 0.7)]; // prettier-ignore
      placer(q, x, y, vu, corpsQ, aCote ? 'start' : 'middle');
    });

    /* where the image comes from */
    const [entiere, courte] = d.source[source];
    origine.dit(large() || largeurDe(entiere, 14) < L - 24 ? entiere : courte);
    if (large()) origine.place(l.c.d, l.c.h - 26, S.note, 'd');
    else origine.place(L / 2, l.c.barre + 13, S.note);
  }

  return {
    vivant: true,
    foyer: () => {
      const l = lieu();
      return [l.cx, l.cy];
    },
    peins,
    valeur(moment, v) {
      if (d.etats[moment]?.joue === 'serie') S.n = v;
    },
    etat(moment, { entree, avant, pas, choix, juste, champ, vrai }) {
      const e = d.etats[moment];
      if (!e) return undefined;
      if (entree) entrer(e, moment, avant ?? null, pas ?? '', juste === true, vrai !== undefined);
      else if (e.joue === 'recul' && choix !== undefined) return repond(choix === e.coupe);
      else if (e.joue === 'plan' && juste) donneRaison();
      else if (e.joue === 'serie' && vrai !== undefined) return vivre();
      else if (e.joue === 'fiche' && champ !== undefined) savoir();
      return undefined;
    },
  };
};
