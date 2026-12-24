import { RISQUE_MIN } from '@/lib/pedagogie/simulateur';

import type { Allure, Reglage } from '../horloge';
import {
  BONNE,
  MAUVAISE,
  GAGNE,
  PERDU,
  avenirsDe,
  type Colonne,
  type Compte,
  comptesDe,
  type DonneesAvenirs,
  fautesDAvenirs,
  type Jeu,
  NB_AVENIRS,
  NB_TRADES,
  nombre,
  ordreDe,
  pourCent,
  risqueA,
  survivantDe,
  videsA,
} from '@/lib/pedagogie/scene-juges/avenirs';

import type { Cadre, FaireActeur, Kit } from '../kit';

/**
 * ONE decision, a point of light, and every end it can have: a pass thrown once and ending two ways, a plan played twenty
 * times, a hundred accounts of two hundred trades, then the four cases where the light is put away. The result gives the row,
 * his hand gives the column. Every word comes from the card ; `etats` names what each moment plays.
 *
 * The hundred accounts hang under their own highest: a line can only fall, or come back. A fan that opens upwards would have
 * promised a gain.
 */

const borne = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const entre = (a: number, b: number, x: number) => a + (b - a) * x;
type Point = readonly [number, number];
type Espace = readonly [number, number, number];
const tracer = (points: readonly Point[]) =>
  points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');

/** The field, in yards: goal line at 0, the end zone beyond, the players of the line, the receiver and the one who cuts. */
interface LigneDeTerrain {
  readonly a: Point;
  readonly b: Point;
  readonly but: boolean;
  readonly grande: boolean;
}
const LIGNES = Array.from({ length: 21 }, (_, i) => i - 10).flatMap((x): LigneDeTerrain[] => {
  if (x % 5 === 0) return [{ a: [x, -15], b: [x, 15], but: x === 0, grande: true }];
  const traits = x < 0 ? [-3.08, 3.08] : [];
  return traits.map((y) => ({ a: [x, y - 0.5], b: [x, y + 0.5], but: false, grande: false }));
});
const LARGEURS = [-3.6, -1.8, 0, 1.8];
const JOUEURS: readonly { readonly sien: boolean; readonly de: Point; readonly a?: Point }[] = [
  ...LARGEURS.map((y) => ({ sien: true, de: [-1.55, y] as const })),
  ...LARGEURS.map((y) => ({ sien: false, de: [-0.45, y] as const })),
  { sien: true, de: [-1.4, -5.7], a: [1.15, -4.7] },
  { sien: false, de: [2.4, -6.1], a: [0.72, -4.15] },
];
/** The ball, from the hand (0) to the one who waits for it (1) ; it is cut on its way. */
const COUPE = 0.86;
const vol = (s: number): Espace => [
  entre(-5, 1.25, s),
  entre(0, -4.75, s),
  entre(1.9, 1.3, s) + 11 * s * (1 - s),
];

/** The colours the theme does not name, given to the drawing as they are here, so nothing is drawn again when it changes. */
const TEINTES = {
  sombre: { vif: '#8ab8ff', coeur: '#ffffff', doux: '#a9bfe8', trait: '#7e8291', foule: '#5b96ff', mort: '#5d6170', pluie: '#bcd6ff' }, // prettier-ignore
  clair: { vif: '#2563eb', coeur: '#1d4ed8', doux: '#6b7fae', trait: '#8b8e99', foule: '#2563eb', mort: '#9a9ca6', pluie: '#2563eb' }, // prettier-ignore
} as const;
const [VIF, COEUR, DOUX, TRAIT] = ['vif', 'coeur', 'doux', 'trait'].map((x) => `var(--av-${x})`) as [string, string, string, string]; // prettier-ignore

/** Under this height the four cases do not fit with their words: the row of the result stays alone. */
const UNE_LIGNE = 230;
/** A stage of a very small phone ; a case too narrow for a light beside its words. */
const [ETROIT, CASE_ETROITE] = [300, 150];
/** How far over its line the name of the upper one stands. */
const NOM_DESSUS = 15;
/** Under a small grid, the line of its name. */
const NOM_DE_GRILLE = 30;
const [CHUTE_MS, RETOUR_MS, REGARD_MS] = [4200, 1100, 1500];

/**
 * What is shown, from 0 to 1. `cam`: seen from behind, then from the side. `mue`: the hand of the passer becomes his entry.
 * `plafond`: the plan becomes the account. `u`: how far the two hundred trades have run. `vol`: the light of the one who won
 * goes to the cases. `px`: his hand, from the left (-1) to the right (1) ; `pose`: let go, it takes its place in
 * the case. `une`: the row of the result alone. `fin`: his cases become the first of four.
 */
const REPOS = { terrain: 0, recule: 0, cam: 1, balle: 1, autre: 0, mue: 1, niveaux: 0, noms: 0, plafond: 1, ev: 0, cent: 0, seul: 0, vol: 1, grille: 0, puce: 0, vif: 0, fin: 0, rond: 0, mPasse: 0, mAutre: 0, mEnbut: 0, mYard: 0, mEntree: 0 }; // prettier-ignore
const S0 = { ...REPOS, u: 1, px: 0, pose: 0, une: 0, fond: 0 };
type Etat = typeof S0;
const TABLEAUX: Readonly<Record<Jeu, Partial<Etat>>> = {
  terrain: { terrain: 1, cam: 0, balle: 0, mue: 0, plafond: 0, mEnbut: 1, mYard: 1 },
  passe: { terrain: 1, cam: 0, mue: 0, plafond: 0, mPasse: 1 },
  avenirs: { niveaux: 1, noms: 1, plafond: 0, ev: 1, rond: 1, mEntree: 1 },
  doubler: { niveaux: 1, noms: 1, cent: 1 },
  cases: { grille: 1 },
  gagnant: { grille: 1 },
  perdant: { grille: 1 },
  ecrit: { grille: 1 },
  retours: { grille: 1, fin: 1 },
};

export const acteur: FaireActeur = (kit: Kit) => {
  const fautes = fautesDAvenirs(kit.donnees);
  if (fautes.length > 0) throw new Error(`avenirs : ${fautes.join(' ; ')}`);
  const D = kit.donnees as unknown as DonneesAvenirs;
  const { svg, el, temps, doux, aise, droit, large, clair, calme, cadre, couleurs, reponses } = kit; // prettier-ignore
  const FUTURS = avenirsDe(D.plan);
  const ORDRE = ordreDe(FUTURS, D.plan)!;
  const LONG = Math.max(...FUTURS.map((f) => f.length)) - 1;

  const S: Etat = { ...S0, ...TABLEAUX.terrain, terrain: 0, recule: 1, mEnbut: 0, mYard: 0 };
  let jeu: Jeu = 'terrain';
  /** The clock is shared with the words of the card: what plays here has names of its own. */
  const vit = (ms: number, fn: (x: number) => void, reglage: Reglage & { readonly cle: string }) =>
    kit.vit(ms, fn, { ...reglage, cle: `avenirs-${reglage.cle}` });
  /** What is still to come of a moment dies with it. */
  const rien = () => undefined;
  const SUITES = ['dit', 'retour', 'pose', 'envol'] as const;

  /* ---- what moves ---- */
  const mene = <K extends string>(
    o: Record<K, number>,
    k: K,
    v: number,
    ms: number,
    cle: string,
    retard = 0,
    ease: Allure = doux,
  ) => {
    let de: number | null = null;
    vit(
      ms,
      (x) => {
        de ??= o[k];
        o[k] = de + (v - de) * x;
      },
      { ease, retard, cle },
    );
  };
  const va = (
    but: Partial<Etat>,
    ms = 900,
    { ease = aise, retard = 0 }: { ease?: Allure; retard?: number } = {},
  ) => {
    for (const [k, v] of Object.entries(but) as [keyof Etat, number][])
      mene(S, k, v, ms, `S${k}`, retard, ease);
  };
  /** Once an image is over: reduced motion does not wait for it. */
  const apres = (ms: number, cle: (typeof SUITES)[number], fin: () => void) =>
    vit(ms, rien, { cle, fin });
  /** Time to look or to read: reduced motion never shortens it. */
  const puis = (ms: number, cle: (typeof SUITES)[number], fin: () => void) => {
    const but = temps() + ms;
    const tour = () =>
      temps() >= but - 1 ? fin() : vit(but - temps(), rien, { ease: droit, cle, fin: tour });
    vit(1, rien, { cle, fin: tour });
  };

  /* ---- what is drawn, from the back to the front ---- */
  const page = kit.toile();
  const defs = el('defs', {}, svg);
  const degrade = (
    nom: 'radialGradient' | 'linearGradient',
    id: string,
    ou: Record<string, number>,
    pas: readonly Point[],
  ) => {
    const g = el(nom, { id, ...ou }, defs);
    for (const [offset, a] of pas)
      el('stop', { offset, 'stop-color': couleurs.bleu, 'stop-opacity': a }, g);
    return `url(#${id})`;
  };
  const LUEUR = degrade('radialGradient', 'av-lueur', {}, [[0, 0.6], [0.3, 0.24], [1, 0]]); // prettier-ignore
  const ENBUT = degrade('linearGradient', 'av-enbut', { x1: 0, x2: 0, y1: 1, y2: 0 }, [[0, 0.5], [0.5, 0.16], [1, 0]]); // prettier-ignore
  const CASE = degrade('linearGradient', 'av-case', { x1: 0, x2: 0.6, y1: 0, y2: 1 }, [[0, 0.42], [1, 0.12]]); // prettier-ignore
  const plan = () =>
    el('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
  const [G_TERRAIN, G_NIVEAUX, G_SEUL, G_FUTURS, G_GRILLE, G_POINTS] = [plan(), plan(), plan(), plan(), plan(), plan()]; // prettier-ignore

  const montre = (e: SVGElement, o: number) => {
    e.style.display = o > 0.01 ? '' : 'none';
    if (o > 0.01) e.setAttribute('opacity', o.toFixed(3));
    return o > 0.01;
  };
  const pose = (e: Element, a: Readonly<Record<string, number>>) => {
    for (const [k, v] of Object.entries(a)) e.setAttribute(k, v.toFixed(1));
  };
  const fil = (g: Element, l: number, c: string, halo = true) => {
    const h = halo ? el('path', { stroke: couleurs.bleu, 'stroke-width': l * 4.5 }, g) : null;
    const t = el('path', { stroke: c, 'stroke-width': l }, g);
    return (d: string, o: number) => {
      if (h && montre(h, o * (clair() ? 0.12 : 0.24))) h.setAttribute('d', d);
      if (montre(t, o)) t.setAttribute('d', d);
    };
  };
  /** The light: full, or hollow when nothing was written before. */
  const point = (g: Element) => {
    const l = el('circle', { fill: LUEUR }, g);
    const c = el('circle', { stroke: COEUR, 'stroke-width': 2.4 }, g);
    return (x: number, y: number, r: number, o: number, aura = 1, creux = false) => {
      if (montre(l, o * aura * (clair() ? 0.55 : 1))) pose(l, { cx: x, cy: y, r: r * 4.4 });
      if (!montre(c, o)) return;
      pose(c, { cx: x, cy: y, r });
      c.setAttribute('fill', creux ? couleurs.fond : COEUR);
      c.setAttribute('stroke-opacity', creux ? '1' : '0');
    };
  };
  /** Around what his finger may touch: it breathes, and steps back while he waits. */
  const anneau = (r: number, chevrons: boolean) => {
    const g = el('g', { stroke: couleurs.bleu, 'stroke-width': 1.5 }, G_POINTS);
    el('circle', { r, fill: couleurs.bleu, 'fill-opacity': 0.13 }, g);
    if (chevrons)
      el('path', { d: 'M-18 -6l-6 6 6 6M18 -6l6 6-6 6', stroke: couleurs.bleuClair, 'stroke-width': 2.2 }, g); // prettier-ignore
    return (x: number, y: number, o: number) => {
      if (!montre(g, o)) return;
      const k = 1 + (calme() || o < 0.9 ? 0 : 0.045 * Math.sin(temps() / 470));
      g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(3)})`); // prettier-ignore
    };
  };

  const enbut = el('path', { fill: ENBUT, stroke: 'none' }, G_TERRAIN);
  const lignes = LIGNES.map((l) =>
    el('path', { stroke: l.but ? VIF : TRAIT, 'stroke-width': l.but ? 2.6 : 1.3 }, G_TERRAIN),
  );
  const melee = el('path', { stroke: TRAIT, 'stroke-width': 1.3, 'stroke-dasharray': '2 6' }, G_TERRAIN); // prettier-ignore
  const joueurs = JOUEURS.map(
    (j) =>
    el('circle', { fill: j.sien ? TRAIT : couleurs.fond, stroke: TRAIT, 'stroke-width': 1.6 }, G_TERRAIN), // prettier-ignore
  );
  const passe = fil(G_TERRAIN, 2.4, VIF);
  const reste = el('path', { stroke: DOUX, 'stroke-width': 2, 'stroke-dasharray': '1 7' }, G_TERRAIN); // prettier-ignore
  const ombre = el('ellipse', { fill: TRAIT, stroke: 'none' }, G_TERRAIN);

  const [haut, bas] = [fil(G_NIVEAUX, 1.5, VIF, false), fil(G_NIVEAUX, 1.5, TRAIT, false)];
  const futurs = FUTURS.map(() => ({
    u: 0,
    vif: 0,
    trait: fil(G_FUTURS, 1.7, VIF),
    bout: point(G_FUTURS),
  }));
  const seul = fil(G_SEUL, 2.2, VIF);

  const caseDe = (r: number, k: number) => r * 2 + k;
  const cases = D.cases.flatMap((l, r) =>
    l.map((texte, k) => ({
      r,
      k,
      texte,
      lum: 0,
      mot: 0,
      fond: el('rect', { style: 'fill: var(--fx-scene-champ)', stroke: 'none' }, G_GRILLE),
      feu: el('rect', { fill: CASE, stroke: couleurs.bleu, 'stroke-width': 1.5 }, G_GRILLE),
    })),
  );
  const aVenir = [1, 2, 3].flatMap((m) =>
    [0, 1, 2, 3].map((i) => ({
      m,
      r: i >> 1,
      k: i & 1,
      e: el('rect', { stroke: TRAIT, 'stroke-width': 1.2, 'stroke-dasharray': '3 5' }, G_GRILLE),
    })),
  );
  const [rond, prise] = [anneau(38, false), anneau(32, true)];
  const [balle, entree, puce] = [point(G_POINTS), point(G_POINTS), point(G_POINTS)];
  /** The lights put away: the three trades of the course, then his two. `x`: its place beside the others of its case. */
  const rangees = Array.from({ length: 5 }, () => ({ r: 0, k: 0, o: 0, x: 0, la: false, creux: false, trace: point(G_POINTS) })); // prettier-ignore

  /* ---- the names ---- */
  const nom = kit.etiquette;
  const N = {
    enbut: nom(D.noms.enbut, 'bleu'), yard: nom(D.noms.yard), interceptee: nom(D.noms.interceptee), attrapee: nom(D.noms.attrapee, 'gris'),
    haut: nom(D.noms.objectif, 'bleu'), bas: nom(D.noms.stop, 'gris'), entree: nom(D.noms.entree), duree: nom(D.noms.duree, 'gris'),
  }; // prettier-ignore
  const nomsCol = D.decisions.map((t) => nom(t));
  const nomsRang = cases.map((c) => nom(D.resultats[c.r as Colonne], 'gris'));
  const surface = <T extends HTMLElement>(s: string) => [...(svg.parentElement?.querySelectorAll<T>(s) ?? [])]; // prettier-ignore
  const avantMots = surface('.fx-scene-etiquette').length;
  const nomsMot = cases.map((c) => nom(c.texte));
  // Two short lines, one over the other: a case is narrower than what it says.
  for (const e of surface('.fx-scene-etiquette').slice(avantMots)) {
    e.style.whiteSpace = 'pre-line';
    e.style.textAlign = 'center';
  }
  const nomsRetour = D.retours.map((t, i) => nom(t, i ? 'gris' : 'blanc'));

  /* ---- the plan, played twenty times ---- */
  let joues = 0;
  let enJeu = false;
  const duree = (k: number) => 500 + FUTURS[ORDRE[k]!]!.length * 13;
  const futur = (k: number) => futurs[ORDRE[k]!]!;
  function lancer(k: number, retard = 0, apresLui = 1) {
    const f = futur(k);
    Object.assign(f, { u: 0, vif: 0 });
    vit(duree(k), (x) => (f.u = x), { ease: droit, retard, cle: `fu${k}` });
    const eclat = (x: number) =>
      (f.vif = x < 0.1 ? x * 10 : x < 0.75 ? 1 : entre(1, apresLui, (x - 0.75) * 4));
    vit(duree(k) + 400, eclat, { ease: droit, retard, cle: `fv${k}` });
  }
  const voiler = (k: number, v: number, ms = 500) => mene(futur(k), 'vif', v, ms, `fv${k}`);
  function jouer() {
    if (jeu !== 'avenirs' || enJeu || joues > 2) return;
    const k = joues++;
    enJeu = true;
    if (k < 2) {
      // He knows where to touch by now, and this price crosses its name.
      if (k) va({ mEntree: 0 }, 300);
      if (k) voiler(0, 0.14);
      lancer(k);
      va({ rond: 0.34 }, 250);
      apres(duree(k), 'dit', () => {
        enJeu = false;
        va({ rond: 1 }, 400);
        kit.dit(k ? D.avenirs.objectif : D.avenirs.stop);
      });
      return;
    }
    va({ rond: 0, mEntree: 0 }, 400);
    for (const i of [0, 1]) voiler(i, 0.45, 300);
    for (let i = 2; i < NB_AVENIRS; i++) lancer(i, (i - 2) * 110, 0.45);
    apres(3000, 'dit', () => {
      kit.garde('vingt', 1);
      kit.dit(D.avenirs.vingt);
      kit.pret(true);
    });
  }
  const bEntree = kit.bouton('', { genre: 'zone', nom: D.gestes.jouer, touche: jouer });

  /* ---- a hundred accounts, two hundred trades ---- */
  let risque: number | null = null;
  let double = false;
  let foule: readonly Compte[] | null = null;
  let egale: readonly Compte[] | null = null;
  let elu: Compte | undefined;
  /** Where his handle stands, 0 at the top. The value of the slider goes the other way: an arrow down pulls it down. */
  let cran = 0;
  const vides = () => (foule ? videsA(foule, S.u * NB_TRADES) : 0);
  const direVides = () => kit.mesure(String(vides()), D.doubler.vides);
  const direRisque = (r: number) => `${pourCent(r)} ${D.doubler.parTrade}`;
  const bilan = (): string => {
    const [n, m] = [(foule ?? []).filter((c) => c.pire >= 0.2).length, vides()];
    if (m > 0) return m === 1 ? D.doubler.un : D.doubler.plusieurs.replace('{n}', String(m));
    return `${D.doubler.aucun} ${D.doubler.baisses[Math.min(n, 2)]!.replace('{n}', String(n))}`;
  };
  const enDoublant = (r: number) =>
    (r <= RISQUE_MIN ? D.doubler.plancher : D.doubler.encore).replace('{r}', pourCent(r));
  function regler(v: number) {
    if (jeu !== 'doubler') return;
    cran = v;
    const r = risqueA(v);
    if (r === risque && foule) return;
    risque = r;
    foule = comptesDe(D.tirage, r, double);
    egale = double ? comptesDe(D.tirage, r, false) : null;
    for (const e of tags()) e.textContent = pourCent(r).replace(' ', String.fromCharCode(160));
    kit.garde('risque', r);
    if (!double) {
      kit.mesure(pourCent(r), D.doubler.parTrade);
      kit.dit(bilan());
      kit.suite(D.doubler.bouton);
    } else {
      // Pulled again before the end of the rain: the two hundred trades are done at once.
      vit(1, () => (S.u = 1), { cle: 'Su' });
      kit.mesure(String(videsA(foule, NB_TRADES)), D.doubler.vides);
      kit.dit(enDoublant(r));
    }
    kit.pret(true);
  }
  const bornes = () => {
    const c = cadre();
    // On a narrow screen the tag would cover the name of the line it leaves.
    return [c.h + (c.d - c.g < ETROIT ? 46 : 34), c.b - 56] as const;
  };
  const tireur = kit.poignee(D.noms.risque, 'but', {
    min: 0,
    max: 100,
    pas: 2,
    lire: () => 100 - cran,
    ecrire: (v) => regler(100 - v),
    valeurA: (_x, y) => {
      const [h, b] = bornes();
      return 100 - borne((y - h) / (b - h)) * 100;
    },
    dire: () => (risque === null ? D.gestes.attend : direRisque(risque)),
  });
  const tags = () => surface('.fx-scene-poignee[data-genre="but"] span');
  const etiquetteTireur = surface('.fx-scene-poignee[data-genre="but"]')[0];
  function doubler() {
    if (risque === null) return;
    double = true;
    egale = foule;
    foule = comptesDe(D.tirage, risque, true);
    kit.garde('double', 1);
    kit.pret(false);
    kit.suite(null);
    kit.dit(D.doubler.regarde);
    S.u = 0;
    S.fond = 1;
    let dits = -1;
    const tomber = (x: number) => {
      S.u = x;
      const n = vides();
      if (n !== dits) direVides();
      dits = n;
    };
    const fin = () => {
      if (jeu !== 'doubler') return;
      kit.dit(D.doubler.regle);
      kit.pret(true);
    };
    vit(CHUTE_MS, tomber, { ease: droit, cle: 'Su', fin });
  }

  /* ---- the four cases ---- */
  /** The row on the stage now, given by the result ; the trade of the course in his hand. */
  let rang: Colonne = GAGNE;
  let item = 0;
  let actif = false;
  /** Beside the other lights of its case, where the one he lets go will stand. */
  let ecart = 0;
  const eclaire = (i: number, k: 'lum' | 'mot', v: number, ms = 450, retard = 0) =>
    mene(cases[i]!, k, v, ms, `${k}${i}`, retard);
  const activer = (oui: boolean) => {
    actif = oui;
    va({ vif: oui ? 1 : 0.3 }, 350);
  };
  /** Which light, its row, its column, and whether it is hollow. */
  type Rangee = readonly [i: number, r: number, k: number, creux: boolean];
  const siens = () => jeu === 'gagnant' || jeu === 'perdant';
  const cle = () => `case-${jeu}`;
  const rangee = (j: string): Colonne | null => {
    const v = reponses[`case-${j}`];
    return v === BONNE || v === MAUVAISE ? v : null;
  };
  const fiche = (j: string): readonly unknown[] => {
    const v = reponses[idDe(j)];
    return Array.isArray(v) ? (v as unknown[]) : [];
  };
  const idDe = (j: string) => Object.keys(D.etats).find((id) => D.etats[id]!.joue === j) ?? '';
  const creuse = () => (jeu === 'cases' ? !D.cas[item as 0 | 1 | 2].plan : fiche(jeu)[0] === 1);
  /** Lights stand side by side in their case, whatever their number: how far from its middle this one is. */
  const ecartDe = (la: readonly Rangee[], ici: Rangee) => {
    const voisins = la.filter((q) => q[1] === ici[1] && q[2] === ici[2]);
    return (voisins.indexOf(ici) - (voisins.length - 1) / 2) * 30;
  };
  function ranger(la: readonly Rangee[], ms = 400) {
    rangees.forEach((p, i) => {
      const ici = la.find((q) => q[0] === i);
      if (ici) {
        const [, r, k, creux] = ici;
        const x = ecartDe(la, ici);
        if (!p.la) p.x = x;
        Object.assign(p, { r, k, creux });
        mene(p, 'x', x, ms, `rx${i}`);
      }
      if (p.la !== Boolean(ici)) mene(p, 'o', ici ? 1 : 0, ms / 2, `ro${i}`);
      p.la = Boolean(ici);
    });
  }
  const duCours = (n: number): readonly Rangee[] =>
    D.cas.slice(0, n).map((t, i) => [i, t.gagne ? GAGNE : PERDU, t.bonne ? BONNE : MAUVAISE, !t.plan]); // prettier-ignore
  const aLui = (...js: readonly ('gagnant' | 'perdant')[]): readonly Rangee[] =>
    js.flatMap((j): Rangee[] => {
      const k = rangee(j);
      return k === null ? [] : [[j === 'gagnant' ? 3 : 4, j === 'gagnant' ? GAGNE : PERDU, k, fiche(j)[0] === 1]]; // prettier-ignore
    });
  const faits = () => {
    const n = reponses['ranges'];
    return nombre(n) ? n : 0;
  };

  /** Do his three answers and his case hold together ? The rule of the course: nothing is a good decision without a plan
      written before. It checks that they agree, never that they are true. */
  function jugerSien(j: 'gagnant' | 'perdant', r: readonly unknown[], k: Colonne) {
    const tenu = r[0] === 0 && r[1] === 0 && r[2] === 0;
    const l = j === 'gagnant' ? GAGNE : PERDU;
    if (k === MAUVAISE && tenu) return { bon: false, dit: D.sien.tenu };
    if (k === BONNE && r[0] !== 0) return { bon: false, dit: D.sien.sansPlan[l] };
    if (k === BONNE && r[1] !== 0) return { bon: false, dit: D.sien.autre };
    if (k === BONNE && r[2] !== 0) return { bon: false, dit: D.sien.change };
    return { bon: true, dit: D.sien.coherent[l][k] };
  }
  const juger = (k: Colonne) => {
    if (jeu === 'gagnant' || jeu === 'perdant') return jugerSien(jeu, fiche(jeu), k);
    const t = D.cas[item as 0 | 1 | 2];
    const bon = t.bonne === (k === BONNE);
    return { bon, dit: bon ? t.oui : t.non };
  };
  function deposer(k: Colonne) {
    if (!actif) return;
    activer(false);
    const i = caseDe(rang, k);
    const j = juger(k);
    // What he thought first, before any correction.
    if (jeu === 'cases' && !nombre(reponses[`tri-${item + 1}`])) kit.garde(`tri-${item + 1}`, k);
    eclaire(caseDe(rang, 1 - k), 'lum', 0, 250);
    eclaire(i, 'lum', j.bon ? 1 : 0.28, 300);
    va({ px: k === MAUVAISE ? 1 : -1 }, 420, { ease: doux });
    kit.dit(j.dit);
    if (!j.bon) {
      puis(RETOUR_MS, 'retour', () => {
        eclaire(i, 'lum', 0, 500);
        va({ px: 0 }, 700);
        activer(true);
      });
      return;
    }
    eclaire(i, 'mot', 1, 600, 350);
    if (siens()) kit.garde(cle(), k);
    else kit.garde('ranges', Math.max(faits(), item + 1));
    const la = !siens() ? duCours(item + 1) : jeu === 'gagnant' ? aLui(jeu) : aLui('gagnant', 'perdant'); // prettier-ignore
    ecart = ecartDe(la, la.at(-1)!);
    va({ pose: 1 }, 420, { ease: doux });
    apres(430, 'pose', () => {
      ranger(la);
      va({ puce: 0, vif: 0 }, 200);
      // The last one put away: the four cases say what they are worth.
      if (jeu === 'cases' && item === 2) cases.forEach((_, q) => eclaire(q, 'mot', 1, 700, 500));
    });
    kit.pret(true);
  }
  const bCases = cases.map((c) =>
    kit.bouton('', {
      genre: 'zone',
      nom: `${D.decisions[c.k as Colonne]}, ${D.resultats[c.r as Colonne]}`,
      touche: () => {
        if (!actif) return;
        if (c.r === rang) deposer(c.k as Colonne);
        else kit.dit(D.ligne);
      },
    }),
  );
  const lumiere = kit.poignee(D.gestes.lumiere, 'rond', {
    min: -1,
    max: 1,
    pas: 1,
    sens: 'horizontal',
    lire: () => S.px,
    ecrire(v) {
      if (!actif) return;
      S.px = v;
      for (const k of [BONNE, MAUVAISE]) {
        vit(1, rien, { cle: `lum${caseDe(rang, k)}` });
        cases[caseDe(rang, k)]!.lum = borne(k ? v : -v) * 0.8;
      }
    },
    valeurA: (x) => {
      const g = grille(cadre());
      return (x - g.milieu) / ((g.l + g.jeu) / 2);
    },
    dire: (v) => (Math.abs(v) < 0.4 ? D.gestes.attend : D.decisions[v > 0 ? 1 : 0]),
    lache(v) {
      if (!actif) return;
      if (Math.abs(v) > 0.4) return deposer(v > 0 ? MAUVAISE : BONNE);
      va({ px: 0 }, 400);
      for (const k of [BONNE, MAUVAISE]) eclaire(caseDe(rang, k), 'lum', 0);
    },
  });
  // Drawn by the stage, light and ring together: the handle is only what the finger and the keyboard hold.
  for (const e of surface('.fx-scene-poignee[data-genre="rond"]')) {
    Object.assign(e.style, {
      background: 'none',
      boxShadow: 'none',
      width: '64px',
      height: '64px',
    });
    e.querySelector('svg')?.remove();
  }

  /** A trade of the course comes to his hand. */
  function tenir(ms: number) {
    Object.assign(S, { px: 0, pose: 0 });
    va({ puce: 1 }, ms);
    activer(true);
  }
  function entrerCases(n: number, avant: string | null) {
    const t = D.cas[n as 0 | 1 | 2];
    item = n;
    rang = t.gagne ? GAGNE : PERDU;
    kit.reserve([...D.cas.flatMap((x) => [x.oui, x.non]), D.ligne]);
    const fait = faits() > n;
    const la = duCours(fait ? n + 1 : n);
    ranger(la);
    const mienne = caseDe(rang, t.bonne ? BONNE : MAUVAISE);
    cases.forEach((c, i) => {
      eclaire(i, 'lum', fait && i === mienne ? 1 : 0);
      eclaire(i, 'mot', (fait && n === 2) || la.some((q) => caseDe(q[1], q[2]) === caseDe(c.r, c.k)) ? 1 : 0); // prettier-ignore
    });
    actif = false;
    va({ puce: 0, vif: 0 }, 200);
    if (fait) {
      kit.dit(t.oui);
      return;
    }
    kit.pret(false);
    if (n > 0 || idDe('doubler') !== avant) {
      apres(260, 'envol', () => tenir(400));
      return;
    }
    // Among those who doubled, the one who still wins: his light leaves the account for the cases.
    const parmiEux = double && foule ? survivantDe(foule) : undefined;
    elu = parmiEux ?? survivantDe(comptesDe(D.tirage, 1, true));
    Object.assign(S, { vol: 0, grille: 0, puce: 0 });
    va({ niveaux: 1, noms: 1, vol: 0, grille: 0, seul: 1 }, 450);
    va({ cent: 0, fond: 0 }, 900, { retard: 200 });
    puis(REGARD_MS, 'envol', () => {
      va({ niveaux: 0, noms: 0 }, 400);
      va({ vol: 1 }, 1000);
      va({ seul: 0 }, 700);
      va({ grille: 1 }, 900, { retard: 250 });
      apres(1050, 'envol', () => {
        S.puce = 1;
        tenir(1);
      });
    });
  }
  let touchee = false;
  let dernieres = '';
  function entrerSien(j: 'gagnant' | 'perdant', avant: string | null) {
    rang = j === 'gagnant' ? GAGNE : PERDU;
    const { coherent, sansPlan, ...mots } = D.sien;
    kit.reserve([...Object.values(mots), ...sansPlan, ...coherent.flat()]);
    const k = rangee(j);
    ranger(j === 'gagnant' ? aLui('gagnant') : aLui('gagnant', 'perdant'));
    cases.forEach((c, i) => {
      const la = k !== null && c.r === rang && c.k === k;
      eclaire(i, 'lum', la ? 1 : 0);
      eclaire(i, 'mot', la ? 1 : 0);
    });
    Object.assign(S, { px: 0, pose: 0 });
    touchee = false;
    dernieres = JSON.stringify(fiche(j).slice(0, 3));
    suivreFiche(avant !== null);
  }
  /** His light waits for his three answers ; whole, it goes to his hand. */
  function suivreFiche(neuve: boolean) {
    const r = fiche(jeu);
    const manque = 3 - r.slice(0, 3).filter(nombre).length;
    if (rangee(jeu) !== null) {
      actif = false;
      va({ puce: 0, vif: 0 }, 200);
      return;
    }
    if (manque === 0) return tenir(400);
    actif = false;
    va({ puce: 1, px: 0 }, 500);
    va({ vif: 0 }, 250);
    const { debut, creuse: sans, pleine, derniere, venues } = D.sien;
    const venu = neuve && !touchee && jeu === 'perdant' && manque === 1 && !nombre(r[2]);
    const mots = venu ? venues : manque === 3 ? debut : manque === 1 ? derniere : r[0] === 1 ? sans : pleine; // prettier-ignore
    // Said one image after the frame has looked at the trace, which speaks only once it is whole.
    vit(1, rien, { cle: 'dit', fin: () => apres(60, 'dit', () => kit.dit(mots)) });
  }
  /** One of his answers has changed: the case he had chosen for the others does not stand any more. */
  function changer() {
    touchee = true;
    if (rangee(jeu) !== null) {
      kit.garde(cle(), -1);
      ranger(jeu === 'perdant' ? aLui('gagnant') : []);
      Object.assign(S, { px: 0, pose: 0 });
      cases.forEach((_, i) => {
        eclaire(i, 'lum', 0);
        eclaire(i, 'mot', 0);
      });
    }
    suivreFiche(false);
  }

  /* ---- where things stand ---- */
  function grille(c: Cadre) {
    const [L, H] = [c.d - c.g, c.b - c.h];
    const [cx, cy] = [(c.g + c.d) / 2, (c.h + c.b) / 2];
    const [l, h] = [Math.min(L, 680), Math.min(H, 500)];
    const [titre, jeuDe, f] = [large() ? 36 : 28, 8, S.fin];
    // Four grids, each one smaller: today, then the three times it comes back.
    const TAILLES = [1, 0.85, 0.72, 0.62] as const;
    const [serre, joint, sous] = [large() ? 26 : 14, 5, NOM_DE_GRILLE];
    // In a row on a wide stage, as high as it allows ; on a stage held upright, today's stands alone, the three others under it.
    const range = L > H * 1.35 || L < 200;
    const l0 = range ? Math.min((L - 3 * serre) / 3.19, large() ? 330 : 200, Math.max(60, (H - 2 * sous) / 1.12)) : Math.min(L * 0.62, (H - 2 * sous - serre) / (1.12 * 1.6), 300); // prettier-ignore
    // Small grids stand further apart: their names are wider than they are.
    const ecart = range ? Math.min(Math.max(serre, 68 - 0.62 * l0), (L - 3.19 * l0) / 3) : serre;
    const bande = l0 * 3.19 + 3 * ecart;
    const p3 = Math.min(0.6 * l0, (L - 2 * serre) / 3);
    const saut = Math.min(30, (L - 3 * p3) / 2);
    const pile = 1.12 * (l0 + p3) + 2 * sous + ecart;
    const mini = (m: number) => {
      const t = range || m === 0 ? (range ? TAILLES[m]! : 1) : p3 / l0;
      const [cote, jeu] = [((l0 - joint) * t) / 2, joint * t];
      const forme = { l: cote, h: cote * 1.12, jeu, tout: l0 * t };
      if (range) {
        const x = cx - bande / 2 + TAILLES.slice(0, m).reduce((s, v) => s + v * l0 + ecart, 0);
        return { ...forme, x, y: cy - cote * 1.12 - jeu / 2 };
      }
      const y = cy - pile / 2;
      if (m === 0) return { ...forme, x: cx - l0 / 2, y };
      return { ...forme, x: cx + (m - 2) * (p3 + saut) - p3 / 2, y: y + 1.12 * l0 + sous + ecart };
    };
    const m0 = mini(0);
    const plein = {
      x: cx - l / 2,
      y: cy - h / 2 + titre,
      l: (l - jeuDe) / 2,
      h: (h - titre - jeuDe) / 2,
    };
    const [x, cote2] = [entre(plein.x, m0.x, f), entre(plein.l, m0.l, f)];
    return {
      x,
      milieu: x + cote2 + entre(jeuDe, m0.jeu, f) / 2,
      y: entre(plein.y, m0.y, f),
      l: cote2,
      h: entre(plein.h, m0.h, f),
      jeu: entre(jeuDe, m0.jeu, f),
      /** How much of the stage the row of the result has taken, and the height it goes to. */
      une: S.une * (1 - f),
      seule: h - titre,
      mini,
    };
  }
  type Grille = ReturnType<typeof grille>;
  /** One row on a small screen: it takes the place of the two. */
  const caseA = (g: Grille, r: number, k: number) => {
    const y = g.y + r * (g.h + g.jeu);
    return {
      x: g.x + k * (g.l + g.jeu),
      y: entre(y, r > rang ? g.y + g.seule : g.y, g.une),
      h: entre(g.h, r === rang ? g.seule : 0, g.une),
      vue: r === rang ? 1 : 1 - g.une,
    };
  };
  /** Four ways to fill a case, by its height: with its name ; the light over its words ; beside them ; the light alone. */
  const forme = (h: number) =>
    h >= 128 ? 'haute' : h >= 88 ? 'haute-sans-nom' : h >= 34 ? 'basse' : 'nue';
  /** Where a light stands in its case, `e` beside its middle. */
  const place = (g: Grille, r: number, k: number, e: number): Point => {
    const { x, y, h } = caseA(g, r, k);
    const f = forme(h);
    const haut = f === 'haute' ? 0.4 : f === 'haute-sans-nom' ? 0.32 : 0.5;
    const la = f === 'basse' && g.l >= CASE_ETROITE ? 22 + (e + 15) * 0.7 : g.l / 2 + e;
    return [entre(x + la, x + g.l / 2, S.fin), entre(y + h * haut, y + h / 2, S.fin)];
  };

  /** The camera of the pass: from behind the passer, high ; then from the side, low and far. */
  function camera(c: Cadre) {
    const v = S.cam;
    const [t, ph, D0] = [(v * Math.PI) / 2, entre(0.66, 0.1, v), entre(15, 30, v)];
    const [px, py, pz] = [entre(0.9, -1.7, v), entre(-1.6, -2.4, v), entre(0.4, 1.5, v)];
    const [L, H] = [c.d - c.g, c.b - c.h];
    const k = entre(Math.min(L / 10.4, H / 9.4), Math.min(L / 7.6, H / 7), v);
    const [ox, oy] = [(c.g + c.d) / 2, (c.h + c.b) / 2 + entre(4, 0, v)];
    return (p: Espace): readonly [number, number, number] => {
      const [x, y, z] = [p[0] - px, p[1] - py, p[2] - pz];
      const f = x * Math.cos(t) + y * Math.sin(t);
      const b = x * Math.sin(t) - y * Math.cos(t);
      const s = (k * D0) / Math.max(2, D0 + f * Math.cos(ph) - z * Math.sin(ph));
      return [ox + b * s, oy - (z * Math.cos(ph) + f * Math.sin(ph)) * s, s / k];
    };
  }
  /** On a desk the name of the upper line stands on the one line of small words over the image (`cadre().h - 26`), as the note does. */
  const niveaux = (c: Cadre) => ({
    x: c.g + 40,
    h: large() ? c.h - 26 + NOM_DESSUS : entre(c.h + 40, c.h + 26, S.plafond),
    b: entre(c.b - 40, c.b - 30, S.plafond),
  });
  type Niveaux = ReturnType<typeof niveaux>;
  const yPrix = (l: Niveaux, p: number) =>
    l.b - ((p - D.plan.stop) / (D.plan.objectif - D.plan.stop)) * (l.b - l.h);
  let foyer: Point = [0, 0];

  /* ---- one image ---- */
  function peindreTerrain(c: Cadre, P: ReturnType<typeof camera>) {
    const vu = S.terrain > 0.01;
    G_TERRAIN.style.display = vu ? '' : 'none';
    const o = S.terrain;
    if (!vu) {
      for (const n of [N.enbut, N.yard, N.interceptee, N.attrapee]) n.place(0, 0, 0);
      balle(0, 0, 0, 0);
      return;
    }
    /** On the ground ; far to the sides, the lines shorten when the camera goes round. */
    const sol = ([x, y]: Point): Point => {
      const loin = Math.abs(y) > 10 ? S.cam : 0;
      const [a, b] = P([x - S.recule * 3, entre(y, y * 0.2 - 3, loin), 0]);
      return [a, b];
    };
    LIGNES.forEach((l, i) => {
      const loin = borne(1.25 - (l.a[0] + 10) / 26) * entre(1, l.grande ? 0.5 : 0.15, S.cam);
      if (montre(lignes[i]!, o * loin * (l.but ? 1 : l.grande ? 0.55 : 0.7)))
        lignes[i]!.setAttribute('d', tracer([sol(l.a), sol(l.b)]));
    });
    enbut.setAttribute('d', `${tracer(([[0, -15], [0, 15], [10, 15], [10, -15]] as const).map(sol))}Z`); // prettier-ignore
    montre(enbut, o * entre(1, 0.25, S.cam) * (clair() ? 0.7 : 1));
    // Under the goal line ; on a low stage the line of the men comes up to it, and begins after its last letter.
    const yYard = Math.max(sol([-0.5, 5.2])[1], sol([0, 5.2])[1] + 12);
    if (montre(melee, o * 0.8 * (1 - S.cam))) {
      const [droite, [mx, my]] = [sol([-1, -6]), sol([-1, 6])];
      melee.setAttribute('d', tracer([droite, [Math.abs(my - yYard) < 10 ? Math.max(mx, c.g + 50) : mx, my]])); // prettier-ignore
    }
    JOUEURS.forEach((j, i) => {
      const s = borne(S.balle * 1.02) ** (j.sien ? 1 : 1.6);
      const la: Point = j.a ? [entre(j.de[0], j.a[0], s), entre(j.de[1], j.a[1], s)] : j.de;
      const [cx, cy] = sol(la);
      const [, , k] = P([la[0] - S.recule * 3, la[1], 0]);
      if (montre(joueurs[i]!, o * entre(j.a ? 1 : 0.8, j.a ? 0.9 : 0.12, S.cam)))
        pose(joueurs[i]!, { cx, cy, r: borne(5.2 * k, 2, 9) });
    });
    const s = S.balle * COUPE;
    const arc = (de: number, a: number, n: number) =>
      tracer(Array.from({ length: n + 1 }, (_, i): Point => { const [x, y] = P(vol(entre(de, a, i / n))); return [x, y]; })); // prettier-ignore
    const [bx, by, k] = P(vol(s));
    const [sx, sy] = P([vol(s)[0], vol(s)[1], 0]);
    passe(arc(0, s, 44), S.balle > 0.004 ? o : 0);
    if (montre(reste, o * S.autre)) reste.setAttribute('d', arc(COUPE, 1, 11));
    if (montre(ombre, o * 0.35)) pose(ombre, { cx: sx, cy: sy, rx: 6 * k, ry: 2.2 * k });
    balle(bx, by, 7, o * (1 - S.mue));
    const [fx, fy] = P(vol(1));
    // Beside the ball from behind ; under its curve from the side, where nothing passes.
    const mots = entre(borne(bx + 16, c.g, c.d - 82), bx - (large() ? 114 : 96), S.cam);
    N.interceptee.place(mots, entre(by - 16, by + 12, S.cam), S.mPasse * o, 'g');
    // A low stage brings the ground up to the words: a name keeps clear of the men.
    const pieds = sol([1.15, -4.7])[1];
    N.attrapee.place(
      borne(fx + 6, c.g, c.d - 34),
      pieds - fy - 24 < 20 ? pieds + 18 : fy + 24,
      S.mAutre * o,
    );
    const [gx, gy] = sol([2.4, -6.1]);
    const yEnbut = sol([2.6, 0])[1];
    const milieu = (c.g + c.d) / 2 - (c.d - c.g < ETROIT ? 38 : 0);
    N.enbut.place(Math.abs(gy - yEnbut) < 16 ? Math.max(c.g + 90, Math.min(milieu, gx - 102)) : milieu, yEnbut, S.mEnbut * o); // prettier-ignore
    N.yard.place(c.g, yYard, S.mYard * o, 'g');
    foyer = [bx, by];
  }

  function peindrePlan(c: Cadre, P: ReturnType<typeof camera>, l: Niveaux) {
    // The hand of the passer, then his entry: the same point.
    const [mx, my] = P(vol(0));
    const yE = yPrix(l, D.plan.entree);
    const oE = (S.terrain * S.cam + S.mue * (1 - S.terrain)) * (1 - S.plafond);
    entree(entre(mx, l.x, S.mue), entre(my, yE, S.mue), 7, oE);
    rond(l.x, yE, S.rond);
    bEntree.taille(92, 92);
    bEntree.place(l.x, yE, S.rond > 0.02 ? 1 : 0);
    N.entree.place(c.g, yE + 56, S.mEntree, 'g');
    if (jeu === 'avenirs') foyer = [entre(l.x, (c.g + c.d) / 2, 0.4), yE];
    // The two levels: objective and stop, then the highest and the floor ; the ground of the field becomes the lower one.
    const g0 = entre(l.x, c.g, S.plafond);
    const yB = entre(P([-9, -2.4, 0])[1], l.b, S.mue);
    haut(`M${g0} ${l.h}L${c.d} ${l.h}`, S.niveaux * entre(0.85, 0.7, S.plafond));
    bas(`M${g0} ${yB}L${c.d} ${yB}`, Math.max(S.niveaux, S.mue * (1 - S.niveaux) * S.terrain) * 0.8); // prettier-ignore
    N.haut.place(c.d, l.h - NOM_DESSUS, S.noms, 'd');
    N.bas.place(c.d, l.b + 16, S.noms, 'd');
    N.duree.place(c.g, l.b + 16, S.noms * S.plafond, 'g');
    const pas = (c.d - l.x - 6) / LONG;
    futurs.forEach((f, i) => {
      const prix = FUTURS[i]!;
      const [n, o] = [f.u * (prix.length - 1), S.ev * f.vif];
      if (o < 0.01 || n === 0) {
        f.trait('', 0);
        f.bout(0, 0, 0, 0);
        return;
      }
      const k = Math.floor(n);
      const la: Point[] = prix.slice(0, k + 1).map((p, j) => [l.x + j * pas, yPrix(l, p)]);
      if (k < prix.length - 1)
        la.push([l.x + n * pas, yPrix(l, entre(prix[k]!, prix[k + 1]!, n - k))]);
      const [x, y] = la.at(-1)!;
      f.trait(tracer(la), o);
      f.bout(x, y, 4, Math.min(1, o * 1.6), f.vif);
    });
  }

  /** The two hundred trades of each one, on the canvas: painted again only when something of it has moved. */
  let peinte = '';
  function peindreComptes(c: Cadre, l: Niveaux) {
    const o = S.cent;
    const signe = [o.toFixed(3), S.u, S.fond, S.plafond, c.b, c.d, risque, double, clair(), kit.hauteur()].join(); // prettier-ignore
    if (peinte === signe || (o < 0.01 && peinte === '')) return;
    peinte = o < 0.01 ? '' : signe;
    const g = page();
    if (!g || o < 0.01) return;
    const T = TEINTES[clair() ? 'clair' : 'sombre'];
    const bleu = kit.teinte('bleu');
    const L = c.d - c.g;
    // A slow device: fewer points on each line, and none of the wide strokes that only glow.
    const leger = kit.leger();
    const saut = (L < 500 ? 2 : 1) * (1 + leger);
    const X = (j: number) => c.g + (j / NB_TRADES) * L;
    const Y = (b: number) => l.h + b * (l.b - l.h);
    const fin = Math.floor(S.u * NB_TRADES);
    const chemin = (p: Path2D, y: readonly number[], de: number, a: number, pas: number) => {
      p.moveTo(X(de), Y(y[de] ?? 0));
      for (let j = de + pas; j < a; j += pas) p.lineTo(X(j), Y(y[j] ?? 0));
      p.lineTo(X(a), Y(y[a] ?? 0));
    };
    const [vivants, morts, pluie, chutes, fond] = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()]; // prettier-ignore
    for (const x of foule ?? []) {
      if (x.mort > fin) {
        chemin(vivants, x.y, 0, fin, saut);
        continue;
      }
      chemin(morts, x.y, 0, x.mort, saut);
      // Its last run of losses, lit from its first one to the floor.
      chemin(pluie, x.y, x.chute, x.mort, 1);
      chutes.moveTo(X(x.mort), Y(1));
      chutes.lineTo(X(x.mort) + 0.01, Y(1));
    }
    if (double && S.u < 1) for (const x of egale ?? []) chemin(fond, x.y, 0, Math.min(NB_TRADES, x.mort), saut); // prettier-ignore
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const trait = (p: Path2D, teinte: string, large: number, a: number) => {
      Object.assign(g, { strokeStyle: teinte, lineWidth: large, globalAlpha: a * o });
      g.stroke(p);
    };
    const jour = clair();
    trait(fond, T.doux, 1, 0.3 * S.fond);
    trait(vivants, T.foule, 1.15, double ? 0.3 : jour ? 0.4 : 0.62);
    trait(morts, T.mort, 1, 0.42);
    if (leger === 0) trait(pluie, bleu, 7, jour ? 0.1 : 0.22);
    trait(pluie, T.pluie, 1.7, 1);
    if (leger === 0) trait(chutes, bleu, 15, jour ? 0.13 : 0.26);
    trait(chutes, T.coeur, 4.6, 1);
  }

  let seule = false;
  function peindreCases(c: Cadre, l: Niveaux) {
    const g = grille(c);
    const net = 1 - borne(S.fin * 3);
    // On a stage too low for two rows, the result keeps its own.
    const serre = (jeu === 'cases' || siens()) && c.b - c.h < UNE_LIGNE;
    if (serre !== seule) {
      seule = serre;
      va({ une: serre ? 1 : 0 }, 350);
    }
    // The one who doubled and still wins ; then its light, on its way to be judged.
    const [L, dep] = [c.d - c.g, elu?.y ?? []];
    const saut = L < 500 ? 2 : 1;
    const sur = dep.flatMap((b, j): Point[] =>
      j % saut ? [] : [[c.g + (j / NB_TRADES) * L, l.h + b * (l.b - l.h)]],
    );
    seul(tracer(sur), sur.length > 0 ? S.seul : 0);
    const [ax, ay] = sur.at(-1) ?? [c.d, l.h];
    // Held, it follows his hand between the two cases ; let go, it goes to its place.
    const [ix, iy] = place(g, rang, S.px > 0 ? 1 : 0, ecart);
    const { y: ry, h: rh } = caseA(g, rang, 0);
    const yTenue = forme(rh) === 'haute' ? iy : ry + rh / 2;
    const tenueX = entre(g.milieu + (S.px * (g.l + g.jeu)) / 2, ix, S.pose);
    const [px, py] = [entre(ax - 2, tenueX, S.vol), entre(ay, entre(yTenue, iy, S.pose), S.vol)];
    const oP = jeu === 'cases' && S.vol < 1 ? S.seul + S.vol : S.puce;
    puce(px, py, entre(6, 8, S.vol), borne(oP), 1, creuse());
    const tenue = S.vol > 0.99 && S.grille > 0.5 ? S.puce : 0;
    prise(px, py, S.vif * tenue);
    lumiere.place(px, py, S.vif > 0.05 ? tenue : 0);
    if (jeu === 'cases' || siens()) foyer = [px, py];

    const og = S.grille;
    G_GRILLE.style.display = og > 0.01 ? '' : 'none';
    // While the light is on its way, no case answers under it.
    const libre = og > 0.5 && actif && Math.abs(S.px) < 0.05;
    cases.forEach((e, i) => {
      const { x, y, h, vue } = caseA(g, e.r, e.k);
      const f = forme(h);
      const rx = Math.min(entre(22, 8, S.fin), h / 3);
      for (const q of [e.fond, e.feu]) pose(q, { x, y, width: g.l, height: h, rx });
      montre(e.fond, og * vue);
      montre(e.feu, og * vue * borne(e.lum));
      // The name of the row leaves its place to what stands in the case ; from the middle, the two columns mirror each other.
      const pleine = e.mot > 0.3 || rangees.some((q) => q.o > 0.3 && q.r === e.r && q.k === e.k);
      // Held over it, the light would hide it too, unless the case is tall.
      const dessus = e.r === rang && h < 160 ? borne((e.k ? S.px : -S.px) * 2) : 0;
      const marge = large() ? 20 : 14;
      const yNom = f === 'basse' ? y + h / 2 : y + (large() ? 25 : 20);
      const libreNom = 1 - dessus * S.puce * (1 - S.pose);
      const oNom = f === 'nue' || (f !== 'haute' && pleine) ? 0 : og * net * vue * libreNom;
      nomsRang[i]!.place(e.k ? x + g.l - marge : x + marge, yNom, oNom, e.k ? 'd' : 'g');
      const bas = f === 'haute' ? (large() ? 42 : 30) : 25;
      const [mx, my] = f === 'basse' ? [x + (g.l + 36) / 2, y + h / 2] : [x + g.l / 2, y + h - bas];
      const muette = f === 'nue' || (f === 'basse' && g.l < CASE_ETROITE);
      nomsMot[i]!.place(mx, my, muette ? 0 : og * net * vue * e.mot * entre(0.62, 1, e.lum));
      // On the row of the result, a finger near the middle takes the light, not a case.
      bCases[i]!.taille(g.l - (e.r === rang ? 36 : 0), h);
      bCases[i]!.place(e.k ? x + g.l : x, y + h / 2, libre && vue > 0.5 ? 1 : 0, e.k ? 'd' : 'g');
    });
    nomsCol.forEach((m, k) =>
      m.place(g.x + k * (g.l + g.jeu) + g.l / 2, g.y - (large() ? 20 : 16), og * net),
    );
    rangees.forEach((p) => {
      const [x, y] = place(g, p.r, p.k, p.x);
      p.trace(x, y, entre(8, 7, S.fin), p.o * og * caseA(g, p.r, p.k).vue, 1, p.creux);
    });
    for (const q of aVenir) {
      const a = g.mini(q.m);
      if (!montre(q.e, borne(S.fin * 4 - 2.4 - q.m * 0.4) * 0.8 * og)) continue;
      pose(q.e, { x: a.x + q.k * (a.l + a.jeu), y: a.y + q.r * (a.h + a.jeu), width: a.l, height: a.h, rx: Math.min(8, a.l / 4) }); // prettier-ignore
    }
    nomsRetour.forEach((m, i) => {
      const a = g.mini(i);
      m.place(a.x + a.tout / 2, a.y + a.h * 2 + a.jeu + 20, borne(S.fin * 4 - 3) * og);
    });
    if (jeu === 'retours') {
      const a = g.mini(0);
      foyer = [a.x + a.tout / 2, a.y + a.h];
    }
  }

  function entrer(
    joue: Jeu,
    { avant, rang: n, vu }: { avant: string | null; rang: number; vu: boolean },
  ) {
    jeu = joue;
    for (const s of SUITES) vit(1, rien, { cle: s });
    vit(1, rien, { cle: 'Su' });
    enJeu = false;
    actif = false;
    const { mEnbut = 0, mYard = 0, ...but } = { ...REPOS, ...TABLEAUX[joue] };
    va(but, 900);
    va({ mEnbut, mYard }, mEnbut ? 700 : 300, { retard: mEnbut ? 1100 : 0 });
    if (joue === 'avenirs' || joue === 'doubler') {
      N.haut.dit(joue === 'avenirs' ? D.noms.objectif : D.noms.haut);
      N.bas.dit(joue === 'avenirs' ? D.noms.stop : D.noms.vide);
    }
    if (!siens() && joue !== 'cases') rangerTout(joue);
    if (joue === 'terrain') va({ recule: 0 }, 2600, { ease: doux });
    if (joue === 'passe') {
      va({ terrain: 1 }, 300);
      if (vu) return autreFin(0);
      S.balle = 0;
      va({ balle: 1 }, 1500, { ease: droit, retard: 200 });
      va({ mPasse: 1 }, 400, { retard: 1700 });
    }
    if (joue === 'avenirs') {
      kit.reserve(Object.values(D.avenirs));
      const revenu = reponses['vingt'] === 1;
      // What he has already played is still there: his last one lit, the one before it dim.
      joues = revenu ? 3 : Math.min(joues, 2);
      ORDRE.forEach((i, k) => {
        vit(1, rien, { cle: `fu${k}` });
        vit(1, rien, { cle: `fv${k}` });
        const vif = revenu ? 0.45 : k === joues - 1 ? 1 : 0.14;
        Object.assign(futurs[i]!, k < joues || revenu ? { u: 1, vif } : { u: 0, vif: 0 });
      });
      va({ rond: revenu ? 0 : 1, mEntree: joues > 1 ? 0 : 1 }, 600, { retard: revenu ? 0 : 1100 });
      if (revenu) kit.dit(D.avenirs.vingt);
      else {
        kit.pret(false);
        if (joues > 0) kit.dit(joues > 1 ? D.avenirs.objectif : D.avenirs.stop);
      }
    }
    if (joue === 'doubler') {
      const { baisses, aucun, bouton: _b, parTrade: _p, vides: _v, ...mots } = D.doubler;
      kit.reserve([...Object.values(mots), ...baisses.map((x) => `${aucun} ${x}`)]);
      Object.assign(S, { u: 1, fond: 0 });
      const la = reponses['risque'];
      const garde = nombre(la) ? la : null;
      double = garde !== null && reponses['double'] === 1;
      kit.mesure('?', D.doubler.parTrade);
      if (garde === null) return kit.pret(false);
      let v = 0;
      while (v < 100 && risqueA(v) < garde) v += 1;
      foule = null;
      regler(v);
    }
    if (joue === 'cases') entrerCases(n, avant);
    if (joue === 'gagnant' || joue === 'perdant') entrerSien(joue, avant);
  }
  /** Nothing in his hand: his two lights in their cases, or none before they are asked for. */
  function rangerTout(joue: Jeu) {
    const la = joue === 'ecrit' || joue === 'retours' ? aLui('gagnant', 'perdant') : [];
    ranger(la);
    cases.forEach((c, i) => {
      const ici = joue === 'ecrit' && la.some((q) => caseDe(q[1], q[2]) === caseDe(c.r, c.k));
      eclaire(i, 'lum', ici ? 0.75 : 0);
      eclaire(i, 'mot', ici ? 1 : 0);
    });
  }
  /** The same pass, seen from the side, and the end it did not have. */
  function autreFin(retard: number) {
    va({ balle: 1, mPasse: 1 }, 300);
    va({ cam: 1 }, 1500);
    va({ autre: 1 }, 900, { retard });
    va({ mAutre: 1 }, 500, { retard: retard ? retard + 600 : 0 });
  }

  let theme: boolean | null = null;
  return {
    get vivant() {
      return S.rond > 0.9 || S.vif * S.puce > 0.9;
    },
    foyer: () => foyer,
    etat(moment, { entree: arrive, avant = null, rang: n = 0, choix, champ, tout }) {
      const joue = D.etats[moment]?.joue;
      if (!joue) return undefined;
      if (arrive) entrer(joue, { avant, rang: n, vu: nombre(reponses[moment]) });
      else if (joue === 'passe' && choix !== undefined) {
        const deja = S.autre > 0.5;
        autreFin(1000);
        return deja ? 0 : 1700;
      } else if (champ !== undefined) {
        const dites = JSON.stringify(tout);
        if (dites !== dernieres || rangee(joue) === null) changer();
        dernieres = dites;
      }
      return undefined;
    },
    juge(moment, r) {
      const j = D.etats[moment]?.joue;
      if (j !== 'gagnant' && j !== 'perdant') return null;
      const k = rangee(j);
      return k === null ? { bon: false, dit: D.sien.case } : jugerSien(j, r, k);
    },
    avantSuite(moment) {
      if (D.etats[moment]?.joue !== 'doubler' || double) return false;
      doubler();
      return true;
    },
    peins() {
      if (theme !== clair()) {
        theme = clair();
        for (const [k, v] of Object.entries(TEINTES[theme ? 'clair' : 'sombre']))
          svg.style.setProperty(`--av-${k}`, v);
      }
      const c = cadre();
      foyer = [(c.g + c.d) / 2, (c.h + c.b) / 2];
      const [P, l] = [camera(c), niveaux(c)];
      peindreTerrain(c, P);
      peindrePlan(c, P, l);
      peindreComptes(c, l);
      const [h, b] = bornes();
      // Held by its right edge, it stands on the left one: its width is known once it shows, even if this image is the last.
      const poser = () => tireur.place(c.g + (etiquetteTireur?.offsetWidth ?? 0), entre(h, b, cran / 100), jeu === 'doubler' ? S.cent : 0); // prettier-ignore
      poser();
      if (jeu === 'doubler') poser();
      if (jeu === 'doubler') foyer = [(c.g + c.d) / 2, double ? l.b - 20 : l.h + 40];
      peindreCases(c, l);
    },
  };
};
