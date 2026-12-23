import {
  borne,
  bougiesDe,
  type Cas,
  type DonneesRemonter,
  fautesDeRemonter,
  instant,
  type Jeu,
  type Mot,
  prixA,
  rencontre,
  vu,
  type Vue,
} from '@/lib/pedagogie/scene-juges/remonter';

import type { Attributs, FaireActeur, Kit } from '../kit';

/**
 * One real market, and ONE light. The light stands on « now »: it leaves for whoever he accuses, finds nothing there and
 * comes back ; then his own hand carries it back in time, to the only place where he could still decide: before the entry.
 * The candles, the prices, the cameras and every word come from the card ; `etats` names what each moment plays.
 */

/** Under this width three names no longer stand on one line. */
const ETROIT = 360;
/** A name of the stage, its row, and what a letter takes: the engine gives a button its size, not its words. */
const NOM = 44;
const RANG = 52;
/** Under this much height, a market says one thing at a time: its names lose their second line, the accused stands on it. */
const SERRE = 170;
/** What a drawn state is made of ; one tween at most for each. */
const S0 = { now: 0, feu: 0, x0: 0, x1: 1, y0: 0, y1: 1, ph: 0, pb: 0, plein: 1, fais: 0, k: 0, lE: 0, lS: 0, lX: 0, lG: 0, ld: 0, stop: 0, e: 0, s: 0, perte: 0, plus: 0, fan: 0, main: 0, noms: 0, plaque: 0, sorti: 0, eM: 0, raison: 0, rien: 0, oX: 1, choc: 1, nu: 0, haut: 0 }; // prettier-ignore
type Etat = typeof S0;

export const acteur: FaireActeur = (kit: Kit) => {
  const fautes = fautesDeRemonter(kit.donnees);
  if (fautes.length > 0) throw new Error(`remonter : ${fautes.join(' ; ')}`);
  const d = kit.donnees as unknown as DonneesRemonter;
  const { svg, el, vit, doux, aise, droit, large, calme, clair, cadre, couleurs } = kit;
  const { debut } = d.marche;
  const B = bougiesDe(d.marche.bougies);
  const { entree: ENTREE, stop: STOP, loin: LOIN, sortie: SORTIE } = d.cas;
  /** Before the entry, the entry itself, and the two instants the market meets a stop: read on the candles. */
  const [T_AVANT, T_ENTREE] = [d.cas.bougie, d.cas.bougie + 1];
  const touche = (prix: number) =>
    instant(B, debut, rencontre(B, d.cas.bougie - debut, prix) + debut, prix);
  const [T_STOP, T_LOIN] = [touche(STOP), touche(LOIN)];
  const tot = B[d.tot.bougie - debut]!;

  const S: Etat = { ...S0, now: debut + 5, feu: debut + 5, ld: T_ENTREE, stop: STOP, e: ENTREE, s: SORTIE }; // prettier-ignore
  const REPOS: Partial<Etat> = { ph: 0, pb: 0, plein: 0, fais: 1, k: 0, lE: 0, lS: 0, lX: 0, lG: 0, ld: T_ENTREE, stop: STOP, e: ENTREE, s: SORTIE, perte: 0, plus: 0, fan: 0, main: 0, noms: 0, plaque: 0, sorti: 0, eM: 1, raison: 0, rien: 0, oX: 1, nu: 0, haut: 0 }; // prettier-ignore
  let joue: Jeu = 'monte';
  /** On the way back in time the trade closes under his hand ; elsewhere it is simply there. */
  let libre = false;
  let part: { x: number; y: number } | null = null;
  let cible = 0;
  let premiere = true;
  let prise = false;
  /** The rest of the hand, the last time it let go: which way it comes from. */
  let depuis = T_STOP;
  const orbe = { x: 0, y: 0 };

  type Suite = { retard?: number; ease?: (x: number) => number; fin?: () => void };
  const va = (c: Partial<Etat>, ms = 1000, { retard = 0, ease = aise, fin }: Suite = {}) =>
    (Object.keys(c) as (keyof Etat)[]).forEach((k, n) => {
      let de: number | null = null;
      vit(
        ms,
        (x) => {
          de ??= S[k];
          S[k] = de + (c[k]! - de) * x;
        },
        { cle: `s-${k}`, retard, ease, ...(fin && n === 0 ? { fin } : {}) },
      );
    });
  const vue = (v: Vue): Partial<Etat> => {
    const [x0, x1, y0, y1] = d.vues[v] as readonly [number, number, number, number];
    return { x0, x1, y0, y1 };
  };
  const vers = (v: Vue, c: Partial<Etat>, ms = 1000) => va({ ...REPOS, ...vue(v), ...c }, ms);
  const temps = (a: number, ms: number, o: Suite = {}) =>
    va({ now: a, feu: a }, ms, { ease: droit, ...o });
  const apres = (ms: number, fin: () => void) =>
    vit(1, () => undefined, { retard: ms, cle: 'apres', fin });
  const choc = () => vit(900, (x) => (S.choc = x), { cle: 'choc' });

  /* ---- what is drawn ---- */
  const defs = el('defs', {}, svg);
  type Arret = readonly [number, string, number?];
  const degrade = (nom: 'linearGradient' | 'radialGradient', id: string, arrets: readonly Arret[], a: Attributs = {}) => {
    const g = el(nom, { id: `fx-remonter-${id}`, ...a }, defs);
    return { g, stops: arrets.map(([offset, c, o = 1]) => el('stop', { offset, 'stop-color': c, 'stop-opacity': o }, g)) };
  }; // prettier-ignore
  const encre = (id: string) => `url(#fx-remonter-${id})`;
  for (const sens of ['hausse', 'baisse'] as const) {
    const g = el('linearGradient', { id: `fx-remonter-${sens}`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, class: `fx-scene-${sens}-haut` }, g);
    el('stop', { offset: 1, class: `fx-scene-${sens}-bas` }, g);
  }
  /** The same ink for a candle that reaches the foot of the chart: it fades there. No mask, Safari would pay it at each image. */
  const pieds = (['hausse', 'baisse'] as const).map((sens) => {
    const g = el('linearGradient', { id: `fx-remonter-${sens}-pied`, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0 }, defs); // prettier-ignore
    el('stop', { offset: 0, class: `fx-scene-${sens}-haut` }, g);
    el('stop', { offset: 0.8, class: `fx-scene-${sens}-bas` }, g);
    el('stop', { offset: 1, class: `fx-scene-${sens}-bas`, 'stop-opacity': 0 }, g);
    return g;
  });
  const bleu = couleurs.bleuClair;
  const nappe = degrade('radialGradient', 'nappe', [[0, bleu], [0.45, bleu], [1, bleu, 0]]); // prettier-ignore
  degrade('radialGradient', 'aura', [[0, bleu, 0.95], [0.3, bleu, 0.5], [1, bleu, 0]]); // prettier-ignore
  const fil = degrade('linearGradient', 'fil', [[0, bleu, 0], [0.18, bleu], [0.82, bleu], [1, bleu, 0]], { gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0 }); // prettier-ignore
  const lueur = el('ellipse', { fill: encre('nappe') }, svg);
  const aire = el('rect', { fill: couleurs.texte }, svg);
  const aireDePlus = el('rect', { fill: couleurs.texte }, svg);
  const groupe = el('g', {}, svg);
  const corps = B.map((b, n) => {
    return { b, i: debut + n, meche: el('path', { 'stroke-linecap': 'round' }, groupe), r: el('rect', {}, groupe) }; // prettier-ignore
  });
  const trait = (w: number, dash?: string) =>
    el('path', { fill: 'none', stroke: couleurs.texte, 'stroke-width': w, 'stroke-linecap': 'round', ...(dash ? { 'stroke-dasharray': dash } : {}) }, svg); // prettier-ignore
  const [lE, lS, lX, lG] = [trait(1.6), trait(1.6, '7 6'), trait(1.6), trait(1.4, '1 6')];
  const [accolade, accoladeDePlus] = [trait(2), trait(2)];
  const pointE = el('circle', { r: 5.5, fill: couleurs.fond, stroke: couleurs.texte, 'stroke-width': 2.4 }, svg); // prettier-ignore
  const pointS = el('circle', { r: 5.5, fill: couleurs.texte }, svg);
  const halo = el('ellipse', { fill: encre('aura') }, svg);
  const plaque = el('rect', { height: NOM, rx: NOM / 2, fill: couleurs.bleu, stroke: bleu, 'stroke-width': 1.5 }, svg); // prettier-ignore
  const onde = el('circle', { fill: 'none', stroke: bleu, 'stroke-width': 2 }, svg);
  const coeur = el('path', { stroke: encre('fil'), 'stroke-width': 2.4, 'stroke-linecap': 'round' }, svg); // prettier-ignore
  /** Which way to pull, until his hand has understood. */
  const fleches = [0, 1, 2].map(() => trait(2.2));
  const anneau = el('circle', { r: 38, fill: bleu }, svg);
  const aura = el('circle', { fill: encre('aura') }, svg);
  const oeil = el('circle', { r: 4.6, fill: '#fff' }, svg);

  /* ---- the names on the stage: one line, or two ---- */
  const nom = (m: Mot) => {
    const [haut, bas] = [kit.etiquette(d.mots[m][0] ?? ''), kit.etiquette(d.mots[m][1] ?? '', 'gris')]; // prettier-ignore
    let deux = d.mots[m].length > 1;
    return {
      dit(autre: Mot) {
        haut.dit(d.mots[autre][0] ?? '');
        bas.dit(d.mots[autre][1] ?? '');
        deux = d.mots[autre].length > 1;
      },
      /** `y`: the middle of the first line ; the second one steps back where the words of the moment begin. */
      place(x: number, y: number, o: number, ancre: 'g' | 'm' | 'd') {
        const sous = y + (large() ? 21 : 18);
        haut.place(x, y, o, ancre);
        bas.place(x, sous, deux && (large() || sous < cadre().b + 6) ? o : 0, ancre);
      },
    };
  };
  const E = { entree: nom('achat'), stop: nom('stop'), sortie: nom('quand'), perte: nom('perdu'), plus: nom('plus'), sorti: nom('sorti'), suite: nom('suite'), rien: nom('rien'), haut: nom('remonte') }; // prettier-ignore
  const source = kit.etiquette(d.source[0], 'gris');
  const raison = kit.etiquette(d.raisons[0]!, 'bleu');
  const accusee = kit.etiquette(d.noms[0]![0]);

  /* ---- the ones he accuses: they live outside the chart ---- */
  const P = d.noms.map(([texte], n) => ({
    x: 0,
    y: 0,
    l: 0,
    signes: texte.length,
    feu: 0,
    bouton: kit.bouton(texte, { touche: () => accuse(n) }),
  }));
  const luire = (n: number, a: number, ms = 500, retard = 0) => {
    let de: number | null = null;
    vit(ms, (x) => { de ??= P[n]!.feu; P[n]!.feu = de + (a - de) * x; }, { cle: `nom-${n}`, retard }); // prettier-ignore
  };
  /** Accused, a name goes out for good: nothing to learn on that side. His own stays. */
  const eteindre = (n: number) => {
    P[n]!.bouton.etat(n === d.lui ? 'eteint' : 'inactif');
    luire(n, 0, 700);
  };
  const vole = (n: number) => {
    part = S.k > 0.02 ? { ...orbe } : null;
    S.k = 0;
    cible = n;
    va({ k: 1 }, 760);
  };
  const revient = () => {
    part = null;
    va({ k: 0 }, 800);
  };
  const accuses = new Set<number>();
  function accuse(n: number) {
    if (joue === 'fiche') {
      kit.garde('accuse', n);
      P.forEach((p, i) => {
        p.bouton.etat(i === n ? 'allume' : 'eteint');
        luire(i, i === n ? 1 : 0);
      });
      return;
    }
    if (joue !== 'accuse') return;
    // The first name that comes to him, each time he passes here: that is the one he accused.
    if (premiere) kit.garde('accuse', n);
    premiere = false;
    for (const i of accuses) if (i !== n) eteindre(i);
    accuses.add(n);
    vole(n);
    vit(1, () => undefined, { cle: 'allume', retard: 320, fin: () => P[n]!.bouton.etat('allume') });
    luire(n, 1, 380, 320);
    kit.dit(d.noms[n]![1]);
    kit.pret(true);
    if (calme()) return;
    apres(1750, () => {
      if (n !== d.lui) eteindre(n);
      revient();
    });
  }

  /* ---- his hand on time ---- */
  const cote = (t: number) =>
    t >= T_STOP - 0.3 ? d.temps.apres : t >= T_ENTREE ? d.temps.pendant : d.temps.avant;
  const remonte = (t: number) => {
    S.now = S.feu = t;
    prise = true;
    kit.dit(cote(t)[0]);
    if (t >= T_ENTREE) return;
    kit.garde('remonte', 1);
    kit.pret(true);
  };
  const poignee = kit.poignee(d.temps.nom, 'rond', {
    min: T_AVANT - 4,
    max: T_STOP,
    pas: 1,
    sens: 'horizontal',
    partout: true,
    lire: () => S.now,
    valeurA: (x) => T(x),
    dire: (t) => cote(t)[1],
    ecrire(t) {
      if (S.main < 0.5) return;
      for (const k of ['now', 'feu']) vit(1, () => undefined, { cle: `s-${k}` });
      remonte(t);
    },
    lache(t) {
      // Close to the last instant before the entry, coming from after it: the light settles there by itself.
      const la = t < T_ENTREE + 0.6 && (t < T_ENTREE || depuis > t);
      depuis = la ? T_AVANT : t;
      if (la)
        va({ now: T_AVANT, feu: T_AVANT }, 520, { ease: doux, fin: () => { remonte(T_AVANT); choc(); } }); // prettier-ignore
    },
  });

  /* ---- the camera ---- */
  const etroit = () => kit.largeur() < ETROIT;
  /** The rows of names, above the chart ; the last one stands under it. */
  const rangs = () => (etroit() ? [[0, 1], [2, 3], [4, 5]] : [[0, 1, 2], [3, 4, 5]]); // prettier-ignore
  const tete = () => {
    const c = cadre();
    return large() ? c.h : Math.max(c.h, c.barre + 28);
  };
  /** What the words of the moment leave to the market and its names, read at each image: he may turn his phone, split his screen. */
  const haute = () => cadre().b - tete();
  const serre = () => !large() && haute() < SERRE;
  /** The highest price of the candles in sight: read again only when the camera moves. */
  let sommet = { de: '', prix: 0 };
  const plusHaut = () => {
    const de = `${S.x0.toFixed(1)} ${S.x1.toFixed(1)}`;
    if (de !== sommet.de) {
      const vues = B.filter((_, n) => debut + n > S.x0 - 1 && debut + n < S.x1 + 1);
      sommet = { de, prix: Math.max(...vues.map((v) => v.h)) };
    }
    return sommet.prix;
  };
  const R = () => {
    const c = cadre();
    const b = c.b - S.pb;
    const bas = serre();
    const lignes = joue === 'accuse' || joue === 'fiche' ? rangs().length - 1 : 1;
    const nomSeul = joue === 'nomme' && bas;
    let h = tete() + (nomSeul ? 0 : S.ph * (lignes * RANG + (large() ? 10 : 6)));
    // Little height for three lines: the camera comes closer to them, their names stand apart.
    const pres = bas ? borne(S.lX) : 0;
    const y0 = S.y0 + (Math.max(S.y0, Math.min(S.e, S.stop) - 8) - S.y0) * pres;
    const y1 = S.y1 + (Math.min(S.y1, S.s + 24) - S.y1) * pres;
    // A wick never climbs into the names above the chart.
    h = b - (b - h) / Math.max(1, ((plusHaut() - y0) / (y1 - y0)) * ((b - h) / (b - h + 8)));
    // The highest name of the chart stays clear of the line that says where this market comes from.
    if (!large())
      for (const [prix, k] of [[S.s, S.lX], [S.e, S.lE]] as const) {
        const part = (prix - y0) / (y1 - y0);
        const libreDe = part > 0.3 ? b - (b - c.barre - 46) / part : 0;
        h += Math.max(0, libreDe - h) * borne(k * 2);
      } // prettier-ignore
    // Alone on a low market, the accused stands over its past: more of it is seen, his entry stays clear of the name.
    return { g: c.g, d: c.d, h, b, y0, y1, x0: S.x0 - (nomSeul ? 7 * S.plaque : 0) };
  };
  const X = (t: number) => {
    const c = R();
    return c.g + ((t - c.x0) / (S.x1 - c.x0)) * (c.d - c.g);
  };
  const T = (x: number) => {
    const c = R();
    return c.x0 + ((x - c.g) / (c.d - c.g)) * (S.x1 - c.x0);
  };
  const Y = (p: number) => {
    const c = R();
    return c.b - ((p - c.y0) / (c.y1 - c.y0)) * (c.b - c.h);
  };
  /** Room at the foot of the chart: for a row of names, for the handle. */
  const [PIED_NOMS, PIED_MAIN] = [58, 78];

  /** The three lines, one after the other. */
  const ecrit = (retard: number) =>
    (['lE', 'lS', 'lX'] as const).forEach((k, i) => va({ [k]: 1 }, 800, { retard: retard + i * 650 })); // prettier-ignore
  const lignes = (e: Mot, s: Mot, x: Mot, p: Mot = 'perdu') => {
    E.entree.dit(e);
    E.stop.dit(s);
    E.sortie.dit(x);
    E.perte.dit(p);
  };
  /** His own trade, as he tells it: its reason before the entry, its three lines or none. */
  const sienne = (r: unknown, ms = 600) => {
    const [plan, qui] = (Array.isArray(r) ? r : []) as (number | null | undefined)[];
    const la = plan === 0 ? 1 : 0;
    va({ lE: la, lS: la, lX: la, ld: T_AVANT, rien: plan === 1 ? 1 : 0 }, ms);
    if (typeof qui !== 'number') return;
    raison.dit(d.raisons[qui] ?? '');
    va({ fais: 1, raison: 1 }, ms);
  };
  const nommer = (n: number) => accusee.dit(d.noms[n]![0]);
  const accuseDe = () => {
    const v = kit.reponses['accuse'];
    return typeof v === 'number' && P[v] ? v : null;
  };

  /** The six names and his market where both have room ; else the one he accused, alone. */
  const tousLesNoms = () =>
    joue === 'fiche' && (large() || haute() >= rangs().length * RANG + 2 * PIED_NOMS);
  let avecNoms = false;
  const saFiche = (ms: number) => {
    const n = accuseDe();
    avecNoms = tousLesNoms();
    const noms = avecNoms ? 1 : 0;
    const seule = !avecNoms && n !== null && (joue === 'fiche' || serre()) ? 1 : 0;
    if (n !== null) nommer(n);
    vers('fiche', { ph: noms, pb: noms * PIED_NOMS, nu: seule, plaque: seule, perte: 1 - seule, fais: 0, noms, plein: 0.3, eM: Math.max(noms, seule) }, ms); // prettier-ignore
    va({ now: T_STOP, feu: T_AVANT }, Math.min(ms, 900));
    const fiche = Object.keys(d.etats).find((k) => d.etats[k]!.joue === 'fiche');
    if (!seule) sienne(kit.reponses[fiche ?? '']);
  };

  /** What the stage plays when he arrives on a moment. */
  function entrer(
    e: DonneesRemonter['etats'][string],
    avant: string | null,
    pas = '',
    juste = false,
  ) {
    joue = e.joue;
    part = null;
    libre = joue === 'remonte';
    vit(1, () => undefined, { cle: 'apres' });
    vit(1, () => undefined, { cle: 'allume' });
    if (avant === null && joue !== 'monte') S.now = S.feu = T_ENTREE;
    if (joue === 'monte') {
      vers('ouvre', { plein: 1 }, 1);
      lignes('achat', 'stop', 'quand');
      temps(T_ENTREE, 3000, { retard: 250, ease: (x) => x * (2 - x) });
      va({ lE: 1 }, 700, { retard: 3000 });
    }
    if (joue === 'accuse') {
      kit.reserve(d.noms.map((n) => n[1]));
      kit.pret(accuseDe() !== null);
      premiere = true;
      accuses.clear();
      P.forEach((p, i) => { p.bouton.etat('eteint'); luire(i, 0, 1); }); // prettier-ignore
      lignes('achat', 'stop', 'quand');
      vers('trade', { ph: 1, pb: PIED_NOMS, lE: 1 }, 1100);
      va({ lS: 1 }, 600, { retard: 500 });
      temps(T_STOP, 2700, { retard: 500, fin: choc });
      va({ perte: 1 }, 600, { retard: 3250 });
      va({ noms: 1 }, 700, { retard: 3500 });
    }
    if (joue === 'remonte') {
      kit.reserve([d.temps.avant[0], d.temps.pendant[0], d.temps.apres[0]]);
      kit.pret(kit.reponses['remonte'] !== undefined);
      prise = false;
      depuis = T_STOP;
      // On a narrow stage the second line would stand under the light itself ; it has just been read.
      lignes('achat', etroit() ? 'arret' : 'stop', 'quand');
      vers('recule', { pb: PIED_MAIN, lE: 1, lS: 1, fan: 1, perte: 1, main: 1 }, 1100);
      if (avant === null) S.now = S.feu = T_STOP;
      temps(T_STOP, 300);
    }
    if (joue === 'ecrit' || joue === 'revient') {
      lignes('ou', 'risque', 'quand');
      vers('plan', { ld: T_AVANT }, 1100);
      temps(T_AVANT, joue === 'ecrit' ? 700 : 1300, { ease: aise });
      ecrit(joue === 'ecrit' ? 700 : 1300);
    }
    if (joue === 'tient') {
      if (juste) {
        lignes('entree', 'arret', 'sortie', 'prevue');
        vers('tenir', { ld: T_AVANT, lE: 1, lS: 1, lX: 1, oX: 0.5, perte: 1 }, 700);
        va({ now: T_STOP, feu: T_AVANT }, 900);
        return;
      }
      pose();
      if (avant === null) S.now = S.feu = T_AVANT;
      temps(d.cas.presque, 2600, { retard: 500 });
    }
    if (joue === 'nomme') nomme(e.pas?.[pas] ?? 'suivi', e.accuse ?? 0, juste);
    if (joue === 'fiche' || joue === 'raconte') {
      const n = accuseDe();
      lignes('ou', 'risque', 'quand');
      P.forEach((p, i) => { p.bouton.etat(i === n ? 'allume' : 'eteint'); luire(i, i === n ? 1 : 0, 500, 500); }); // prettier-ignore
      saFiche(1000);
    }
  }
  /** The stop is about to be met: the same image each time he tries again. */
  const pose = () => {
    lignes('entree', 'arret', 'sortie');
    vers('tenir', { ld: T_AVANT, lE: 1, lS: 1, lX: 1, oX: 0.5 }, 700);
  };
  /** He leaves his stop, or moves it. Returns what the image needs before its result is said. */
  const tenir = (juste: boolean): number => {
    const repart = S.now > d.cas.presque + 0.1 || S.stop !== STOP ? 700 : 0;
    if (repart) {
      pose();
      temps(d.cas.presque, repart, { ease: aise });
    }
    apres(repart, () => {
      if (juste) {
        E.perte.dit('prevue');
        temps(T_STOP, 700, {
          fin() {
            choc();
            va({ perte: 1 }, 500);
            va({ feu: T_AVANT }, 1300, { retard: 900 });
          },
        });
        return;
      }
      E.stop.dit('eloigne');
      E.perte.dit('prevu');
      va({ ...vue('long'), stop: LOIN, lG: 1, oX: 0 }, 1000);
      va({ haut: 1 }, 500, { retard: 1700 });
      temps(d.cas.rebond, 1700, {
        retard: 900,
        fin() {
          va({ haut: 0 }, 400, { retard: 900 });
          temps(T_LOIN, 2500, { retard: 900, fin: () => { choc(); va({ perte: 1, plus: 1 }, 600); } }); // prettier-ignore
        },
      });
    });
    return repart + (juste ? 700 : 900 + 1700 + 900 + 2500);
  };
  /** One of the four trades he names, laid on the same market. */
  const nomme = (cas: Cas, n: number, juste: boolean) => {
    if (cas === 'dehors') {
      cible = n;
      nommer(n);
      lignes('entree', 'arret', 'quand');
      vers('trade', { ph: 1, lE: 1, lS: 1, perte: 1, plaque: 1, k: S.k }, 900);
      temps(T_STOP, 700, { ease: aise, fin: () => (juste ? undefined : vole(n)) });
    }
    if (cas === 'tot') {
      lignes('entree', 'arret', 'ecrite');
      vers('tot', { e: tot.o, s: d.tot.sortie, ld: d.tot.bougie, lE: 1, lX: 1, sorti: 1 });
      va({ now: T_ENTREE, feu: d.tot.bougie + 1 }, 1000);
    }
    if (cas === 'suivi') {
      lignes('ou', 'risque', 'quand', 'prevue');
      vers('plan', { ld: T_AVANT, lE: 1, lS: 1, lX: 1, perte: 1 });
      va({ now: T_STOP, feu: T_AVANT }, 1000);
    }
    if (cas === 'eloigne') {
      lignes('entree', 'eloigne', 'quand', 'prevu');
      vers('long', { stop: LOIN, lE: 1, lS: 1, lG: 1, perte: 1, plus: 1 });
      temps(T_LOIN, 1200, { ease: aise });
    }
  };

  /* ---- one image ---- */
  /**
   * Writes what has changed, nothing else. `opacity` goes into the ink itself (`fond`: how much of it the fill takes), never on
   * the shape: a shape with an opacity is painted apart, then laid down ; and what is not seen leaves the page. Without these
   * two, Safari takes several times longer for each image.
   */
  const att = (e: SVGElement, { opacity, ...a }: Attributs, fond = 1) => {
    const o = opacity === undefined ? null : Number(opacity);
    if (o !== null && (e.style.display === 'none') !== o < 0.01)
      e.style.display = o < 0.01 ? 'none' : '';
    if (o !== null && o < 0.01) return;
    const tout = o === null ? a : { ...a, 'fill-opacity': o * fond, 'stroke-opacity': o };
    for (const [k, v] of Object.entries(tout)) {
      const s = typeof v === 'number' ? v.toFixed(3) : v;
      if (e.getAttribute(k) !== s) e.setAttribute(k, s);
    }
  };
  function placerNoms(c: ReturnType<typeof R>) {
    const lot = rangs();
    const lettre = large() ? 9.6 : 8;
    const jeu = 8;
    const large1 = Math.min(c.d - c.g, 520);
    const gauche = (c.g + c.d - large1) / 2;
    const pied = cadre().b;
    lot.forEach((rang, r) => {
      const signes = rang.reduce((a, i) => a + P[i]!.signes, 0);
      const marge = Math.min(
        30,
        (large1 - jeu * (rang.length - 1) - signes * lettre) / rang.length,
      );
      const tailles = rang.map((i) => P[i]!.signes * lettre + marge);
      // A short name is still a whole target.
      const l = tailles.map((v) => Math.max(NOM + 8, v));
      const vide = (large1 - l.reduce((a, v) => a + v, 0)) / (rang.length - 1);
      const y = r === lot.length - 1 ? pied - 12 : tete() + (large() ? 10 : 0) + NOM / 2 + r * RANG;
      let x = gauche;
      rang.forEach((i, q) => {
        Object.assign(P[i]!, { x: x + l[q]! / 2, y, l: l[q]! });
        x += l[q]! + vide;
      });
    });
    P.forEach((p) => {
      p.bouton.taille(p.l, NOM);
      p.bouton.place(p.x, p.y + (1 - S.noms) * 12, S.noms);
    });
    const p = P.reduce((a, b) => (b.feu > a.feu ? b : a));
    att(halo, { cx: p.x, cy: p.y, rx: p.l / 2 + 44, ry: 62, opacity: 0.6 * p.feu * S.noms });
  }
  function peins(t: number) {
    // The screen has changed under his sheet: the names come back, or make room.
    if ((joue === 'fiche' || joue === 'raconte') && tousLesNoms() !== avecNoms) saFiche(500);
    const c = R();
    const [L, grand] = [kit.largeur(), large()];
    const jour = clair();
    att(nappe.stops[0]!, { 'stop-opacity': jour ? 0.26 : 0.42 });
    att(nappe.stops[1]!, { 'stop-opacity': jour ? 0.09 : 0.15 });
    const pas = Math.max(2.4, (X(1) - X(0)) * 0.62);
    const ouvert = libre ? borne((S.now - (T_ENTREE - 0.5)) / 0.5) : 1;
    const xf = X(S.feu);
    for (const g of pieds) att(g, { y1: c.b - 132, y2: c.b + 12 });
    // Too little height for a row of its own: smaller, the accused stands over the past of this market, which steps back.
    const surLui = joue === 'nomme' && serre();
    const plaqueL = accuseeSignes() * (grand ? 9.6 : 8) + 30;
    const recule = surLui ? c.g + plaqueL + 8 : -Infinity;
    for (const k of corps) {
      const f = borne(S.now - k.i);
      const b = f > 0 ? vu(k.b, f) : k.b;
      const x = X(k.i + 0.5);
      // Away from the light the market dims ; what he did not know yet is only a trace.
      const pres = Math.exp(-(((k.i + 0.5 - S.feu) / 5.5) ** 2));
      const vif = f > 0 ? Math.max(S.plein, 0.3 + 0.7 * pres) : 0.13 * S.fan * borne((S.now - T_AVANT) / 1.5); // prettier-ignore
      const o =
        vif *
        (1 - S.nu) *
        (x < recule ? 1 - 0.8 * S.plaque : 1) *
        borne((x - c.g + 26) / 40) *
        (x > L + 20 ? 0 : 1);
      const sens = b.c >= b.o ? 'hausse' : 'baisse';
      const [haut, bas] = [Y(Math.max(b.o, b.c)), Y(Math.min(b.o, b.c))];
      const [h, l] = [Y(b.h), Y(b.l)];
      const pied = encre(`${sens}-pied`);
      // The wick stops at the body: seen through it, it would draw a line.
      att(k.meche, { d: `M${x.toFixed(1)} ${h.toFixed(1)}V${haut.toFixed(1)}M${x.toFixed(1)} ${bas.toFixed(1)}V${l.toFixed(1)}`, stroke: l > c.b - 24 ? pied : couleurs[sens], 'stroke-width': Math.max(1.3, pas / 9), opacity: o }); // prettier-ignore
      att(k.r, { x: x - pas / 2, width: pas, y: haut, height: Math.max(1.8, bas - haut), rx: Math.min(3, pas / 5), fill: bas > c.b - 24 ? pied : encre(sens), opacity: o }); // prettier-ignore
    }

    /* the light: on now, or gone to the one he accuses */
    placerNoms(c);
    const plaqueH = surLui ? 30 : NOM;
    // Alone on his sheet, it stands in the middle of what the words leave.
    const air = S.nu > 0.01 ? Math.max(0, haute() / 2 + 8 - plaqueH / 2) * S.nu : grand ? 10 : 0;
    const pl = { x: surLui ? c.g + plaqueL / 2 : (c.g + c.d) / 2, y: tete() + air + plaqueH / 2 };
    att(
      plaque,
      { x: pl.x - plaqueL / 2, y: pl.y - plaqueH / 2, width: plaqueL, height: plaqueH, opacity: S.plaque },
      0.2,
    ); // prettier-ignore
    accusee.place(pl.x, pl.y, S.plaque);
    const la = joue === 'nomme' ? pl : P[cible]!;
    const depart = part ?? { x: xf, y: Y(prixA(B, debut, S.feu)) };
    orbe.x = depart.x + (la.x - depart.x) * S.k;
    orbe.y = depart.y + (la.y - depart.y) * S.k - Math.sin(S.k * Math.PI) * 34;
    const o = S.fais * (1 - 0.88 * (part ? 1 : S.k)) * (1 - S.nu);
    const [y0, y1] = [c.h - (grand ? 8 : 4), c.b + (S.main > 0.1 ? 22 : 26)];
    att(lueur, { cx: xf, cy: (y0 + y1) / 2, rx: grand ? 150 : 84, ry: Math.max(20, c.b - c.h) * 0.72, opacity: o }); // prettier-ignore
    att(fil.g, { y1: y0, y2: y1 });
    att(coeur, { d: `M${xf.toFixed(1)} ${y0.toFixed(1)}V${y1.toFixed(1)}`, opacity: o });
    att(onde, { cx: orbe.x, cy: orbe.y, r: 6 + 40 * S.choc, opacity: 0.75 * (1 - S.choc) });
    const vie = calme() ? 1 : 1 + 0.06 * Math.sin(t / 700);
    const dedans = S.fais * borne(1 - Math.max(0, S.k - 0.72) / 0.2) * (1 - S.nu);
    att(aura, { cx: orbe.x, cy: orbe.y, r: 26 * vie, opacity: dedans });
    att(oeil, { cx: orbe.x, cy: orbe.y, opacity: dedans });

    /* the written lines, and the loss */
    const bout = grand ? c.d : L;
    const xd = X(S.ld);
    const ligne = (e: SVGElement, p: number, k: number, a = 1) =>
      att(e, { d: `M${xd.toFixed(1)} ${Y(p).toFixed(1)}H${(xd + (bout - xd) * k).toFixed(1)}`, opacity: borne(k * 3) * a }); // prettier-ignore
    ligne(lE, S.e, S.lE, 0.9 * ouvert);
    ligne(lS, S.stop, S.lS, 0.9 * ouvert);
    ligne(lX, S.s, S.lX, 0.9 * S.oX);
    ligne(lG, STOP, S.lG, 0.55);
    const eloigne = S.plus > 0 || S.stop < STOP - 1;
    const xt = X(eloigne ? T_LOIN : T_STOP);
    const [ye, ys, yl, xe] = [Y(S.e), Y(STOP), Y(S.stop), X(T_ENTREE)];
    const perte = S.perte * ouvert * (1 - S.nu) * (libre ? borne((S.now - T_STOP + 1.2) / 1.1) : 1);
    const duree = Math.max(0, xt - xe);
    att(aire, { x: xe, y: ye, width: duree, height: Math.max(0, ys - ye), opacity: 0.085 * perte });
    att(aireDePlus, { x: xe, y: ys, width: duree, height: Math.max(0, yl - ys), opacity: 0.16 * S.plus }); // prettier-ignore
    const xb = xt + 13;
    const crochet = (a: number, b: number) =>
      `M${(xb - 5).toFixed(1)} ${(a + 3).toFixed(1)}h5V${(b - 3).toFixed(1)}h-5`;
    att(accolade, { d: crochet(ye, ys), opacity: perte });
    att(accoladeDePlus, { d: crochet(ys, yl), opacity: S.plus });
    const auBout = S.sorti > 0.02;
    const entree = (S.now >= T_ENTREE - 0.02 || auBout ? 1 : 0) * borne(S.lE * 3) * ouvert;
    att(pointE, { cx: auBout ? X(d.tot.bougie) : xe, cy: ye, opacity: entree });
    att(pointS, { cx: X(d.tot.bougie + 1), cy: Y(tot.c), opacity: S.sorti });

    /* names on the chart, always where there is no candle */
    const dite = (k: number) => borne(k * 2 - 1);
    if (auBout) E.entree.place(X(d.tot.bougie - 1) - 6, ye - 10, dite(S.lE), 'd');
    else E.entree.place(c.d, ye - 14, dite(S.lE) * ouvert, 'd');
    E.stop.place(c.d, yl + 16, dite(S.lS) * ouvert, 'd');
    E.sortie.place(c.d, Y(S.s) - 14, dite(S.lX) * S.oX, 'd');
    E.perte.place(xb + 10, (ye + ys) / 2, perte, 'g');
    E.plus.place(xb + 10, (ys + yl) / 2, S.plus, 'g');
    // Above the entry, whose name keeps its own line.
    E.sorti.place(X(d.tot.bougie) - 8, Math.min(Y(tot.c) - 8, ye - 31), S.sorti, 'd');
    // Low, it shares its line with the name of the entry, at the right edge: it stops before it.
    const xh = Math.min(xf + 20, serre() ? c.d - 172 : Infinity);
    const yh = Math.max(c.h + 10, Y(ENTREE) - (grand ? 92 : 74));
    // Held under the bar on a stage not so low, its second line comes down on that same name: one line there too.
    const surLEntree = yh + 50 > ye && xh + 160 > c.d - 84;
    if (S.haut > 0) E.haut.dit(serre() || surLEntree ? 'remonteCourt' : 'remonte');
    E.haut.place(xh, yh, S.haut, 'g');
    E.suite.place((X(T_AVANT) + c.d) / 2, (c.h + c.b) / 2 - 17, libre ? 1 - ouvert : 0, 'm');
    E.rien.place(xf + 12, c.h + 12, S.rien * (1 - S.nu), 'g');
    raison.place(xf - 12, c.h + 12, S.raison * (1 - S.nu), 'd');
    // No market on the stage any more: the same place says what the name left there is.
    source.dit(S.nu > 0.5 ? d.mots.accuse[0]! : d.source[etroit() ? 1 : 0]);
    if (S.nu > 0.5) source.place(L / 2, pl.y - plaqueH / 2 - 16, S.eM);
    else if (grand) source.place(c.d, cadre().h - 26, S.eM, 'd');
    else source.place(L / 2, cadre().barre + 10, joue === 'monte' ? 0 : S.eM);

    /* his hand */
    const invite = prise || calme() ? 0 : -7 * Math.max(0, Math.sin(t / 420));
    const main = { x: xf + invite, y: c.b + 38 };
    fleches.forEach((e, i) => {
      const [x, onde] = [xf - 54 - i * 13, calme() ? 1 : 0.55 + 0.45 * Math.sin(t / 260 - i)];
      att(e, { d: `M${x.toFixed(1)} ${(main.y - 6).toFixed(1)}l-6 6 6 6`, stroke: bleu, opacity: prise ? 0 : S.main * onde * (0.9 - i * 0.25) }); // prettier-ignore
    });
    att(anneau, { cx: main.x, cy: main.y, opacity: S.main }, 0.2);
    poignee.place(main.x, main.y, S.main);
  }
  const accuseeSignes = () => {
    const n = joue === 'nomme' ? cible : (accuseDe() ?? 0);
    return P[n]!.signes;
  };

  return {
    vivant: true,
    foyer: () => [orbe.x, orbe.y],
    peins,
    etat(moment, { entree, avant, pas, choix, juste, champ }) {
      const e = d.etats[moment];
      if (!e) return undefined;
      if (entree) entrer(e, avant ?? null, pas, juste);
      else if (e.joue === 'tient' && choix !== undefined) return tenir(juste === true);
      // Its culprit is outside, he has said it: the light comes home.
      else if (e.joue === 'nomme' && juste && e.pas?.[pas ?? ''] === 'dehors') revient();
      else if (e.joue === 'fiche' && champ !== undefined && S.nu < 0.5)
        sienne(kit.reponses[moment]);
      return undefined;
    },
  };
};
