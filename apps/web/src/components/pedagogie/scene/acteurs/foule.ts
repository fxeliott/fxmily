import type { Allure } from '../horloge';
import {
  NB_EUX,
  SEMAINE,
  JOURS,
  type DonneesFoule,
  fautesDeFoule,
  type Jeu,
} from '@/lib/pedagogie/scene-juges/foule';

import type { FaireActeur, Kit } from '../kit';

/**
 * One line of light, his, and the crowd it lives in. What the hand does is the lesson: one touch, then nothing (a
 * placement) ; a finger that may not leave (trading). A blue point is one decision, from the first moment to the last.
 *
 * Its words, its names, the points of each situation and the part each moment plays are written in the card (`DonneesFoule`).
 */

interface Groupe {
  readonly n: number;
  readonly l: readonly [number, number];
  readonly couches: readonly (readonly [number, number])[];
  readonly aura: number;
  readonly v: number;
  readonly b: readonly [number, number];
}
const FOULE: readonly Groupe[] = [
  { n: 17, l: [0.6, 0.95], couches: [[4, 0.2], [1.6, 0.75]], aura: 17, v: 0.05, b: [-1.04, -0.6] },
  { n: 46, l: [0.22, 0.42], couches: [[4, 0.1], [1.5, 0.72]], aura: 0, v: 0.1, b: [-0.6, -0.05] },
  { n: 210, l: [0.008, 0.024], couches: [[2, 0.95]], aura: 0, v: 0.6, b: [0.05, 0.56] },
  { n: 74, l: [0.09, 0.17], couches: [[1.8, 0.8]], aura: 0, v: 0.18, b: [0.58, 1.06] },
]; // prettier-ignore
/** The points of his line, whatever its shape. */
const N = 110;
/** How long each of the four has the eye to itself while he holds. */
const ARRIVEE_MS = 1250;
/** The line is seen to leave before the next moment opens. */
const DEPART_MS = 700;
/** A crowd flows at every image while he looks at it ; later the stage only breathes. */
const COULE_MS = 25_000;
const RAYON = 6.5;

type Couleur = readonly [number, number, number];
/** Numbers, because a light stands anywhere between two of them. */
const THEMES = {
  sombre: {
    foule: [188, 194, 208], force: 1, aura: 0.17, lumiere: 0.12,
    vif: [150, 194, 255], bout: [255, 255, 255], gris: [120, 124, 136], pale: [214, 220, 236],
    halo: [59, 130, 246], sol: [0, 0, 0],
    fete: [[59, 130, 246], [245, 245, 247], [150, 194, 255], [150, 152, 162]],
  },
  clair: {
    foule: [84, 90, 106], force: 0.9, aura: 0.07, lumiere: 0.07,
    vif: [37, 99, 235], bout: [37, 99, 235], gris: [138, 142, 154], pale: [60, 64, 76],
    halo: [37, 99, 235], sol: [245, 245, 247],
    fete: [[37, 99, 235], [40, 42, 50], [96, 165, 250], [150, 152, 160]],
  },
} as const satisfies Record<string, Record<string, Couleur | readonly Couleur[] | number>>; // prettier-ignore
/** The button is the filled one of the app, in both themes. */
const PLEIN: Couleur = [37, 99, 235];

const borne = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mel = (a: number, b: number, x: number) => a + (b - a) * x;
const pente = (a: number, b: number, x: number) => {
  const v = borne((x - a) / (b - a));
  return v * v * (3 - 2 * v);
};
const encre = (a: Couleur, b: Couleur = a, x = 0) =>
  `rgb(${a.map((v, i) => Math.round(mel(v, b[i]!, borne(x)))).join()})`;
/** The same chances at every visit. */
const chances = (graine: number) => {
  let g = graine;
  const suivant = () => (g = (g * 16807) % 2147483647) / 2147483647;
  return { suivant, entre: (a: number, b: number) => a + (b - a) * suivant() };
};
/** A made-up road: as long above its start as below, and just under it at the end, near and far. A placement is no promise. */
export const cours = (v: number): number =>
  0.42 * Math.sin(0.785 * v + 5.894) +
  0.24 * Math.sin(1.706 * v + 2.548) +
  0.13 * Math.sin(4.024 * v + 0.373) +
  0.05 * Math.sin(8.009 * v + 3.367) -
  0.011;
/** How much of that road is seen: at his touch, then as time goes by. */
export const [PRES, LOIN] = [6.6, 12.54];

/** Everything that moves, and where it stands when a moment does not ask for it. */
const REPOS = {
  /** The crowd: marks (1) or confetti (0), the age of the throw, the way it opens round his line, on the whole width or not. */
  etire: 1, tau: 9, couloir: 0, partout: 0,
  /** His line: seen, blue, its point, its width, filled like a button ; carried off by the others. */
  ligne: 0, bleu: 1, tete: 0, larg: 2.8, plein: 0, part: 0, fatigue: 0,
  /** The placement: drawn so far, how far one sees, its light, its start. */
  trace: 0, loin: PRES, aire: 0, depart: 0,
  /** The button, and the hand on it ; the ring, and the hand on it. */
  achat: 0, serre: 0, rond: 0, appui: 0,
  /** The situations: there, spread out, two of them only. */
  rangs: 0, ecarte: 0, deux: 0,
  /** The night over the crowd, how far the day has gone. */
  nuit: 0, jour: 0,
  /** The days: there, which one is under his hand, seen from afar. */
  perles: 0, rang: 0, recul: 0,
  mToi: 0, mDecision: 0, mPoint: 0, mPleins: 0, mSoir: 0,
}; // prettier-ignore
type Etat = typeof REPOS;
type Forme = 'calme' | 'seule' | 'bouton' | 'tenue' | 'soir';
/** Where each moment ends up, whatever stood before it ; how its line is shaped ; how strong each of the four is. */
const TABLEAUX: Readonly<Record<Jeu, { forme: Forme; foule: number; vers: Partial<Etat> }>> = {
  passe: { forme: 'calme', foule: 0.22, vers: { ligne: 1 } },
  // Before his touch: the point, and the level it will start from, over the whole of the time to come.
  place: { forme: 'seule', foule: 0, vers: { ligne: 1, tete: 1, rond: 1, depart: 0.9 } },
  achete: { forme: 'bouton', foule: 0, vers: { ligne: 1, larg: 66, plein: 1, etire: 0, achat: 1 } },
  tient: { forme: 'tenue', foule: 0.34, vers: { ligne: 1, tete: 1, couloir: 0.6, rond: 1, mToi: 1 } }, // prettier-ignore
  trie: { forme: 'tenue', foule: 0, vers: { rangs: 1, ecarte: 1, mPoint: 1 } },
  ecrit: { forme: 'tenue', foule: 0, vers: { rangs: 1, ecarte: 1, deux: 1 } },
  soir: { forme: 'soir', foule: 0.9, vers: { ligne: 1, tete: 1, nuit: 1, jour: 1, fatigue: 1, mPleins: 1, mSoir: 1 } }, // prettier-ignore
  heures: { forme: 'calme', foule: 0.42, vers: { couloir: 0.9, partout: 1, perles: 1, rond: 1 } },
};

export const acteur: FaireActeur = (kit: Kit) => {
  const fautes = fautesDeFoule(kit.donnees);
  if (fautes.length > 0) throw new Error(`foule : ${fautes.join(' ; ')}`);
  const D = kit.donnees as unknown as DonneesFoule;
  const { svg, el, vit, temps, doux, aise, droit, large, cadre, reponses, couleurs } = kit;

  // ---- What moves
  const S: Etat = { ...REPOS };
  /** Each of the four: how strong it is, its name. Each situation: how bright its line, how far its points have come. */
  const forces = FOULE.map(() => ({ p: 0, n: 0 }));
  const vies = D.points.map(() => ({ vif: 0, su: 0 }));
  const jours = Array.from({ length: JOURS }, () => ({ a: 0 }));
  let jeu: Jeu = 'passe';
  /** The moment he sorts in: its answers say how many are done. */
  let tri = '';
  let touche = false;
  let tient = false;
  let vus = 0;
  let lacheA = -Infinity;
  let poses = 0;
  /** A gesture made is kept under the name of its game (`@laisse`): back on its moment, he may go on at once. */
  const marquer = () => {
    kit.garde(jeu, 1);
    kit.pret(true);
  };

  interface Regle {
    readonly retard?: number;
    readonly ease?: Allure;
    readonly fin?: () => void;
  }
  const mener = <T extends Record<string, number>>(
    o: T,
    cle: string,
    vers: Partial<T>,
    ms: number,
    { retard = 0, ease = aise, fin }: Regle = {},
  ) =>
    (Object.keys(vers) as (keyof T & string)[]).forEach((k, i) => {
      const a = vers[k] as number;
      let de: number | null = null;
      vit(
        ms,
        (x) => {
          de ??= o[k]!;
          o[k] = mel(de, a, x) as T[typeof k];
        },
        { cle: `foule-${cle}-${k}`, retard, ease, ...(fin && i === 0 ? { fin } : {}) },
      );
    });
  const va = (vers: Partial<Etat>, ms = 1100, regle?: Regle) => mener(S, 's', vers, ms, regle);
  const vaEux = (g: number, vers: { p?: number; n?: number }, ms: number, regle?: Regle) =>
    mener(forces[g]!, `e${g}`, vers, ms, regle);
  const tous = (p: number, ms: number, regle?: Regle) =>
    forces.forEach((_, g) => vaEux(g, { p }, ms, regle));
  const vaLigne = (i: number, vers: { vif?: number; su?: number }, ms: number, regle?: Regle) =>
    mener(vies[i]!, `l${i}`, vers, ms, regle);
  const couler = () => vit(COULE_MS, () => undefined, { cle: 'foule-coule' });
  /** What was still to come of a hold does not come. */
  const cesser = () => vit(1, () => undefined, { cle: 'foule-tient' });

  // ---- Where things are
  const court = () => !large() && kit.hauteur() < 700;
  const lieu = () => {
    const c = cadre();
    return {
      ...c,
      l: kit.largeur(),
      L: c.d - c.g,
      yc: (c.h + c.b) / 2 + (large() ? 0 : 6),
      dy: Math.max(30, (c.b - c.h) / 2),
    }; // prettier-ignore
  };
  type Lieu = ReturnType<typeof lieu>;
  type Lieux = readonly [number, number];
  /** Where a placement starts: far enough from the edge for the whole of its ring. */
  const depuis = (c: Lieu) => Math.max(c.L * 0.07, 26);
  const ROND: Partial<Record<Jeu, (c: Lieu) => Lieux>> = {
    place: (c) => [c.g + depuis(c), c.yc],
    tient: (c) => [c.g + c.L * (court() ? 0.76 : 0.66), c.yc],
    heures: (c) => [c.g + c.L * 0.62, c.yc],
  };
  const main = (c: Lieu) => ROND.tient!(c);
  let onde = 0;
  let course = 0;
  /** From one edge of the screen to the other, on a desk too: the words stand under the image, nothing is kept for them. */
  const DEBUT = -12;
  const FORMES: Record<Forme, (u: number, c: Lieu) => Lieux> = {
    calme: (u, c) => [
      mel(DEBUT, c.l + 14, u),
      c.yc -
        Math.min(42, c.dy * 0.2) *
          (Math.sin(u * 6.1 + 1.2 + onde * 0.55) + 0.36 * Math.sin(u * 11.3 - onde * 0.4)),
    ],
    seule: (u, c) => [
      mel(c.g + depuis(c), c.g + c.L * 0.95, u * S.trace),
      c.yc - Math.min(c.dy * 0.95, 170) * cours(u * S.trace * S.loin),
    ],
    bouton: (u, c) => [c.g + c.L / 2 + (u - 0.5) * 124 * (1 - S.serre * 0.08), c.yc],
    tenue: (u, c) => {
      const x = mel(DEBUT, mel(main(c)[0], c.l + 60, S.part), u);
      const k = pente(0.1, 1, u);
      const vie = kit.calme() ? 0 : S.appui * k ** 6 * Math.sin(temps() / 34) * 1.3;
      const vague = (0.4 + 0.6 * k) * Math.min(38, c.dy * 0.18) * Math.sin(x * 0.021 - onde * 1.6);
      return [x, c.yc + vie + S.part * (c.dy * 0.3 * k * k + vague)];
    },
    soir: (u, c) => [c.g + c.L * (0.8 + 0.13 * u), c.yc],
  };
  let forme: Forme = 'calme';
  let passage = 1;
  let points: Lieux[] = [];
  let avant: readonly Lieux[] = [];
  const prendre = (f: Forme, ms: number) => {
    if (f === forme) return;
    avant = points;
    forme = f;
    passage = 0;
    vit(ms, (x) => (passage = x), { ease: aise, cle: 'foule-forme' });
  };

  // ---- What is touched, in the order it is met
  const bToucher = kit.bouton('', { genre: 'zone', nom: D.gestes.toucher, touche: toucher });
  const bAcheter = kit.bouton('', { genre: 'zone', nom: D.gestes.acheter, touche: acheter });
  const bTenir = kit.bouton('', { genre: 'zone', nom: D.gestes.tenir, tient: tenir });
  const bPoser = kit.bouton('', { genre: 'zone', nom: D.gestes.poser, touche: poser });

  function toucher() {
    if (jeu !== 'place') return;
    if (touche) return kit.dit(D.dit.rien);
    touche = true;
    // It goes by itself, then time goes on: the same road, seen from further and further.
    va({ trace: 1 }, 5200, {
      ease: (x) => 1 - (1 - x) ** 1.7,
      fin: () => va({ loin: LOIN }, 9000),
    });
    va({ aire: 1, depart: 1, mDecision: 1 }, 1200, { retard: 300 });
    va({ rond: 0 }, 500);
    kit.dit(D.dit.fait);
    marquer();
  }
  function acheter() {
    if (jeu !== 'achete') return;
    couler();
    S.tau = 0;
    vit(3400, (x) => (S.tau = 3.4 * x), { ease: droit, cle: 'foule-s-tau' });
    S.serre = 1;
    va({ serre: 0 }, 500, { ease: doux });
    for (const f of forces) f.p = 1;
    kit.dit(D.dit.fete);
    marquer();
  }
  function tenir(oui: boolean) {
    if (jeu !== 'tient' || oui === tient) return;
    tient = oui;
    couler();
    cesser();
    if (!oui) {
      lacheA = temps();
      va({ part: 1, couloir: 0 }, 1700);
      va({ bleu: 0 }, 900, { retard: 450 });
      va({ appui: 0 }, 260, { ease: doux });
      if (vus < NB_EUX) return kit.dit(D.dit.lache);
      kit.dit(D.dit.parti);
      return kit.suite(D.vu);
    }
    va({ part: 0, bleu: 1 }, 460, { ease: doux });
    va({ couloir: 1 - 0.09 * vus, appui: 1, tete: 1 }, 420, { ease: doux });
    if (vus >= NB_EUX) return kit.dit(D.dit.encore);
    kit.dit(D.dit.tient);
    // One after the other, and only while he holds ; those he has seen stay.
    const de = vus;
    vit(
      (NB_EUX - de) * ARRIVEE_MS,
      (x) => {
        const la = Math.min(NB_EUX, Math.floor(de + (NB_EUX - de) * x + 0.7));
        for (; vus < la; vus++) {
          vaEux(vus, { p: 1, n: 1 }, 520);
          va({ couloir: 1 - 0.09 * (vus + 1) }, 520);
        }
      },
      {
        ease: droit,
        cle: 'foule-tient',
        fin: () => {
          kit.dit(D.dit.petit);
          marquer();
        },
      },
    );
  }
  function poser() {
    if (jeu !== 'heures' || poses >= SEMAINE) return;
    couler();
    mener(jours[poses]!, `j${poses}`, { a: 1 }, 420, { ease: doux });
    poses++;
    va({ rang: poses }, 520, { retard: 90 });
    kit.dit(D.jours[poses - 1]!);
    if (poses < SEMAINE) return;
    va({ rond: 0 }, 500);
    va({ recul: 1 }, 1900, { retard: 420 });
    marquer();
  }

  // ---- The situations
  const ranges = () => (Array.isArray(reponses[tri]) ? (reponses[tri] as unknown[]).length : 0);
  /** Before the one he holds, those he has put away ; after it, those to come. All done, they are compared. */
  const eclairer = () => {
    const k = ranges();
    const fini = k >= vies.length;
    vies.forEach((_, i) => vaLigne(i, { vif: fini ? 0.8 : i === k ? 1 : i < k ? 0.55 : 0.2 }, 500));
  };
  /** Put in its case, a thing stays until its reason is read: its line stays the bright one as long as the cases wait. */
  const LUE = '.fx-scene-moment[data-la] .fx-scene-cases [aria-disabled="true"]';
  const guetter = () =>
    vit(150, () => undefined, {
      cle: 'foule-guet',
      fin: () =>
        ranges() < vies.length && svg.parentElement?.querySelector(LUE) ? guetter() : eclairer(),
    });
  function ranger(item: number, juste: boolean) {
    const su = juste ? 1 : 0.45;
    if (su > (vies[item]?.su ?? 1)) vaLigne(item, { su }, juste ? 1100 : 700, { ease: doux });
    if (juste) guetter();
  }

  // ---- What is drawn, once
  const page = kit.toile();
  const defs = el('defs', {}, svg);
  const arret = (dans: Element, offset: number, opacite: number, couleur?: string) =>
    el('stop', { offset, 'stop-opacity': opacite, ...(couleur ? { 'stop-color': couleur } : { class: 'fx-scene-lueur' }) }, dans); // prettier-ignore
  const lueur = el('radialGradient', { id: 'foule-lueur' }, defs);
  for (const [o, a] of [[0, 0.6], [0.35, 0.22], [1, 0]] as const) arret(lueur, o, a); // prettier-ignore
  const bord = el('radialGradient', { id: 'foule-anneau' }, defs);
  for (const [o, a] of [[0.58, 0], [1, 1]] as const) arret(bord, o, a); // prettier-ignore
  const sous = el('linearGradient', { id: 'foule-sous', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  for (const [o, a] of [[0, 0.3], [1, 0]] as const) arret(sous, o, a); // prettier-ignore
  const nuit = el('linearGradient', { id: 'foule-nuit' }, defs);
  const aube = [0, 0.94].map((a) => arret(nuit, 0, a, couleurs.fond));
  const cotes = el('linearGradient', { id: 'foule-cotes' }, defs);
  for (const [o, a] of [[0, 0], [0.22, 1], [0.78, 1], [1, 0]] as const) arret(cotes, o, a, '#fff'); // prettier-ignore
  const PLEINE = { x: 0, y: 0, width: '100%', height: '100%' } as const;
  const cache = el('rect', { ...PLEINE, fill: 'url(#foule-cotes)' }, el('mask', { id: 'foule-cache', maskUnits: 'userSpaceOnUse', ...PLEINE }, defs)); // prettier-ignore
  const TRAIT = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
  const point = () => ({
    l: el('circle', { fill: 'url(#foule-lueur)' }, svg),
    c: el('circle', {}, svg),
  });
  const pointille = el('path', { ...TRAIT, 'stroke-width': 1.5, 'stroke-dasharray': '1 7' }, svg);
  const voile = el('rect', { ...PLEINE, fill: 'url(#foule-nuit)' }, svg);
  const aire = el('path', { fill: 'url(#foule-sous)', mask: 'url(#foule-cache)' }, svg);
  const ligne = el('path', { ...TRAIT, 'data-role': 'ligne' }, svg);
  const rangs = D.points.map((p) => ({
    t: el('path', { ...TRAIT, 'stroke-width': 2, 'data-role': 'rang' }, svg),
    p: p.map(point),
  }));
  const fil = el('path', { ...TRAIT, 'stroke-width': 1.5 }, svg);
  const perles = jours.map(point);
  const [origine, tete] = [point(), point()];
  const anneau = el('circle', { r: 44, fill: 'url(#foule-anneau)', stroke: couleurs.bleuClair, 'stroke-width': 1.5 }, svg); // prettier-ignore
  const achat = el('text', { fill: '#fff', 'font-size': 21, 'font-weight': 640, 'letter-spacing': '-0.02em', 'text-anchor': 'middle' }, svg); // prettier-ignore
  achat.textContent = D.gestes.acheter;
  /** Every one of the crowd is a piece of confetti first: the same pieces, stretched. */
  const { suivant, entre } = chances(11);
  const eux = FOULE.map((g) =>
    Array.from({ length: g.n }, () => {
      const fuite = suivant() < 0.06;
      return {
        x: suivant(), y: fuite ? entre(-1, 1) : entre(...g.b), l: entre(...g.l), v: g.v * entre(0.75, 1.3),
        a: entre(-2.9, -0.24), r: entre(0.35, 1), t: entre(-3, 3), s: entre(-7, 7), c: entre(5, 11),
        o: entre(0.35, 1), k: Math.floor(suivant() * 4),
      }; // prettier-ignore
    }),
  );
  const mEux = D.eux.map((e) => kit.etiquette(`**${e.nom}**\n${e.qui}`, 'gris'));
  const M = {
    toi: kit.etiquette(D.noms.toi, 'bleu'),
    decision: kit.etiquette(D.noms.decision, 'bleu'),
    point: kit.etiquette(D.noms.point, 'gris'),
    pleins: kit.etiquette(D.noms.pleins),
    soir: kit.etiquette(D.noms.soir, 'bleu'),
    placement: kit.etiquette(D.noms.placement),
    trading: kit.etiquette(D.noms.trading),
  };
  // A name laid over a crowd keeps a little of the ground round its letters ; those of the four stand on two lines.
  const etiquettes = [...(svg.parentElement?.querySelectorAll<HTMLElement>('.fx-scene-etiquette') ?? [])]; // prettier-ignore
  etiquettes.forEach((e, i) => {
    e.style.textShadow = [14, 8, 4, 3, 2].map((r) => `0 0 ${r}px ${couleurs.fond}`).join();
    if (i < NB_EUX) {
      Object.assign(e.style, { whiteSpace: 'pre-line', lineHeight: '1.3', color: couleurs.doux });
      e.querySelector('strong')?.style.setProperty('font-weight', '640');
    }
    // His decision, a word a line: narrow enough to stand over its point, clear of the road that climbs beside it.
    if (i === NB_EUX + 1) Object.assign(e.style, { whiteSpace: 'normal', width: 'min-content' });
  });

  // ---- One image
  type Point = ReturnType<typeof point>;
  let C: (typeof THEMES)[keyof typeof THEMES] = THEMES.sombre;
  const poserPoint = (p: Point, x: number, y: number, r: number, a: number, o = 1, eteint = encre(C.gris)) => {
    for (const e of [p.c, p.l]) {
      e.style.display = o > 0.01 && r > 0 ? '' : 'none';
      e.setAttribute('cx', x.toFixed(1));
      e.setAttribute('cy', y.toFixed(1));
    }
    p.c.setAttribute('r', r.toFixed(2));
    p.c.setAttribute('fill', a > 0.5 ? encre(C.bout) : eteint);
    p.c.setAttribute('opacity', String(o));
    p.l.setAttribute('r', (r * 4.6).toFixed(1));
    p.l.setAttribute('opacity', String(o * a));
  }; // prettier-ignore

  /** A halo is a small picture of light, stamped along a line: a stroke wider than 6 px stops Safari for a third of a second. */
  const tampons = new Map<Couleur, HTMLCanvasElement>();
  const tampon = (c: Couleur) => {
    const deja = tampons.get(c);
    if (deja) return deja;
    const t = document.createElement('canvas');
    t.width = t.height = 64;
    const q = t.getContext('2d');
    if (q) {
      const d = q.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [o, a] of [[0, 1], [0.25, 0.62], [0.55, 0.2], [1, 0]] as const)
        d.addColorStop(o, `rgba(${c.join()},${a})`); // prettier-ignore
      q.fillStyle = d;
      q.fillRect(0, 0, 64, 64);
    }
    tampons.set(c, t);
    return t;
  };
  type Toile = CanvasRenderingContext2D;
  const halo = (g: Toile, c: Couleur, x: number, y: number, r: number, a: number) => {
    g.globalAlpha = borne(a);
    g.drawImage(tampon(c), x - r, y - r, 2 * r, 2 * r);
  };

  /** Under a name the crowd steps back a little: a soft piece of the ground, before the letters. */
  const degager = (g: Toile, x: number, y: number, signes: number, h: number, a: number) => {
    if (a <= 0.01) return;
    const l = signes * (large() ? 9 : 7.6) + 26;
    g.globalAlpha = borne(a);
    g.drawImage(tampon(C.sol), x - l * 0.72, y - h, l * 1.44, h * 2);
  };
  const bande = (c: Lieu, g: number) => c.yc + ((FOULE[g]!.b[0] + FOULE[g]!.b[1]) / 2) * (c.dy + 8);
  const duSoir = (c: Lieu): Lieux => [c.g + c.L * 0.93 + 7, c.yc + 28];

  function peindreFoule(g: Toile, c: Lieu) {
    g.lineCap = g.lineJoin = 'round';
    const tx = main(c)[0];
    const trou = Math.min(30, c.dy * 0.2) * S.couloir;
    const e = S.etire;
    const [plein, rien] = [encre(C.foule), `rgba(${C.foule.join()},0)`];
    /** A lane keeps its side of his line ; held, the line opens a way through them, and they close again past his finger. */
    const place = (px: number, py: number) => {
      const u = px / c.l;
      const cote = py < 0 ? -1 : 1;
      const y =
        c.yc +
        py * (c.dy + 14) +
        Math.min(13, c.dy * 0.08) *
          (Math.sin(u * 5.2 + py * 1.4 + onde) + 0.5 * Math.sin(u * 9.4 - py * 2.2 - onde * 1.3));
      const w = trou * Math.max(S.partout, pente(tx + 92, tx + 20, px));
      const loin = (y - c.yc) * cote;
      return w > 0.5 && loin < w * 3.6 ? c.yc + cote * (w + Math.max(0, loin) * (1 - 1 / 3.6)) : y;
    };
    const bas = (y: number) => (large() ? 1 - pente(c.b - 20, c.b + 40, y) : 1);
    const fondu = (y: number) => pente(c.h - 34, c.h + 30, y) * bas(y);
    // Thrown from the button, then falling into its lane.
    const [bx, k] = [c.g + c.L / 2, Math.min(c.L, c.dy * 2)];
    const jet = 1 - Math.exp(-2.6 * S.tau);
    const chute = pente(0.75, 3, S.tau);
    // A slow device: the lines without their glow, then one line out of two, each a little stronger.
    const leger = kit.leger();
    FOULE.forEach((f, rang) => {
      const o = forces[rang]!.p * C.force * (leger === 2 ? 1.25 : 1);
      if (o <= 0.01) return;
      for (const [i, m] of eux[rang]!.entries()) {
        if (leger === 2 && i % 2) continue;
        const demi = mel(m.c, m.l * c.l, e) / 2;
        const X = c.l * (((m.x + course * m.v) % 1) * 2 - 0.5);
        const x0 = e < 1 ? mel((m.x * 0.96 + 0.02) * c.l, X, e) : X;
        if (e > 0.97) {
          if (x0 - demi > c.l || x0 + demi < 0) continue;
          const n = demi > 60 ? 14 : demi > 14 ? 6 : 1;
          g.beginPath();
          for (let i = 0; i <= n; i++) {
            const x = x0 - demi + (2 * demi * i) / n;
            g[i ? 'lineTo' : 'moveTo'](x, place(x, m.y));
          }
          if (n > 1) {
            const q = g.createLinearGradient(x0 - demi, 0, x0 + demi, 0);
            q.addColorStop(0, rien);
            q.addColorStop(0.82, plein);
            q.addColorStop(1, plein);
            g.strokeStyle = q;
          } else g.strokeStyle = plein;
          const a = o * m.o * fondu(place(x0, m.y));
          for (const [w, v] of leger ? f.couches.slice(-1) : f.couches) {
            g.lineWidth = w;
            g.globalAlpha = a * v;
            g.stroke();
          }
          // Close enough to melt into one glow: further apart, each stamp shows like a bead.
          const pas = f.aura * 0.5;
          if (f.aura && a > 0.04 && leger === 0)
            for (let x = Math.max(0, x0 - demi); x <= Math.min(c.l, x0 + demi); x += pas)
              halo(g, C.foule, x, place(x, m.y), f.aura, (a * C.aura * (x - x0 + demi)) / (2 * demi)); // prettier-ignore
          continue;
        }
        const x = mel(bx + Math.cos(m.a) * m.r * k * 0.66 * jet, x0, chute);
        const haut = c.yc + Math.sin(m.a) * m.r * k * 0.62 * jet;
        const y = mel(haut + 90 * Math.max(0, S.tau - 0.3) ** 2 * (1 - chute), place(x0, m.y), chute); // prettier-ignore
        const t = (m.t + m.s * Math.min(S.tau, 3.2)) * (1 - e);
        const [dx, dy] = [Math.cos(t) * demi, Math.sin(t) * demi];
        g.beginPath();
        g.moveTo(x - dx, y - dy);
        g.lineTo(x + dx, y + dy);
        g.strokeStyle = encre(C.fete[m.k] ?? C.foule, C.foule, e);
        g.lineWidth = mel(4.8, 1.8, e);
        g.globalAlpha = o * bas(y) * mel(mel(1, 0.6, chute), m.o * 0.8, e);
        g.stroke();
      }
    });
    D.eux.forEach((x, i) => {
      const signes = Math.max(x.nom.length, x.qui.length);
      degager(g, c.g + signes * 3.6, bande(c, i), signes, 34, forces[i]!.n * 0.85);
    });
    const [sx, sy] = duSoir(c);
    const demi = D.noms.soir.length * (large() ? 4.4 : 3.8);
    degager(g, sx - demi, sy, D.noms.soir.length, 24, S.mSoir);
    degager(g, c.g + D.noms.pleins.length * 3.6, c.h + 14, D.noms.pleins.length, 24, S.mPleins * 0.85); // prettier-ignore
  }

  function peindreLigne(g: Toile | null, c: Lieu, t: number) {
    const f = FORMES[forme];
    points = Array.from({ length: N + 1 }, (_, i) => {
      const p = f(i / N, c);
      const a = passage < 1 ? avant[i] : undefined;
      return a ? [mel(a[0], p[0], passage), mel(a[1], p[1], passage)] : p;
    });
    const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
    const [x0, [hx, hy]] = [points[0]![0], points[N]!];
    const souffle = kit.calme() ? 0.2 : 0.25 + 0.2 * Math.sin(t / 420);
    const o = S.ligne * (1 - S.fatigue * souffle);
    const emportee = forme === 'tenue' && S.part > 0.02;
    for (const [k, v] of Object.entries({
      d,
      stroke: S.plein > 0.01 ? encre(C.vif, PLEIN, S.plein) : encre(C.gris, C.vif, S.bleu),
      'stroke-width': S.larg * (1 - S.serre * 0.06),
      'stroke-dasharray': emportee ? `${mel(90, 20, S.part).toFixed(1)} ${(15 * S.part).toFixed(1)}` : 'none', // prettier-ignore
      'stroke-dashoffset': (-onde * 46).toFixed(1),
      opacity: o * mel(0.6, 1, S.bleu),
    }))
      ligne.setAttribute(k, String(v));
    const clarte = o * S.bleu * C.lumiere;
    if (g && clarte > 0.001) {
      const r = 20 + (S.larg - 2.8) * 0.72;
      let [px, py] = points[0]!;
      for (const [x, y] of points) {
        if (Math.hypot(x - px, y - py) < 5) continue;
        halo(g, C.halo, x, y, r, clarte);
        [px, py] = [x, y];
      }
    }
    poserPoint(tete, hx, hy, RAYON, S.bleu > 0.5 ? 1 : 0, S.tete * o);
    // The placement: where he decided, the level it started from, the light under it.
    const [dx, dy] = ROND.place!(c);
    poserPoint(origine, dx, dy, RAYON, 1, S.mDecision);
    M.decision.place(c.g - (large() ? 0 : 6), dy - 40, S.mDecision, 'g');
    pointille.setAttribute('d', `M${dx} ${dy}L${c.d} ${dy}`);
    pointille.setAttribute('stroke', encre(C.gris));
    pointille.setAttribute('opacity', String(S.depart * 0.8));
    const pied = Math.min(c.b, c.yc + c.dy * 0.95);
    aire.setAttribute('d', `${d}L${hx} ${pied}L${x0} ${pied}Z`);
    aire.setAttribute('opacity', String(S.aire * S.ligne));
    cache.setAttribute('x', x0.toFixed(1));
    cache.setAttribute('width', Math.max(1, hx - x0).toFixed(1));
  }

  const [SEUL, PLUSIEURS] = [
    D.points.findIndex((p) => p.length === 1),
    D.points.findIndex((p) => p.length > 1),
  ];
  function peindreRangs(c: Lieu) {
    const h0 = c.h + (large() ? 34 : 30);
    const pas = (c.b - 16 - h0) / Math.max(1, rangs.length - 1);
    // Two of them left, each under its name.
    const ecart = borne(c.b - 14 - h0, 40, 150);
    const haut = Math.max(h0 - 4, c.yc - ecart / 2);
    M.point.place(c.g, h0 - 26, S.mPoint, 'g');
    rangs.forEach((r, i) => {
      const reste = i === SEUL || i === PLUSIEURS;
      const { vif, su } = vies[i]!;
      const o = S.rangs * (reste ? 1 : 1 - S.deux);
      r.t.style.display = o > 0.01 ? '' : 'none';
      const place = mel(c.yc, h0 + pas * i, S.ecarte);
      const y = mel(place, reste ? haut + (i === SEUL ? 0 : ecart) : place, S.deux);
      const ample = Math.min(6, pas * 0.16);
      const sur = (u: number) =>
        y + ample * Math.sin(u * 9 + i * 1.9 + (vif > 0.9 && jeu === 'trie' ? onde : 0));
      let d = '';
      for (let k = 0; k <= 40; k++) d += `${k ? 'L' : 'M'}${(c.g + (c.L * k) / 40).toFixed(1)} ${sur(k / 40).toFixed(1)}`; // prettier-ignore
      r.t.setAttribute('d', d);
      r.t.setAttribute('stroke', encre(C.gris, C.pale, vif));
      r.t.setAttribute('opacity', String(o * mel(0.3, 1, vif)));
      r.p.forEach((p, k) => {
        const u = D.points[i]![k]!;
        const a = borne(su * 2.2 - u * 1.2);
        poserPoint(p, c.g + c.L * u, sur(u), 5.5 * a, su > 0.5 ? a : 0, o, encre(C.pale));
      });
    });
    const nomA = (dy: number) => haut + dy - (large() ? 24 : 18);
    M.placement.place(c.g, nomA(0), S.deux * S.rangs, 'g');
    M.trading.place(c.g, nomA(ecart), S.deux * S.rangs, 'g');
  }

  function peindreJours(c: Lieu) {
    const [px, py] = ROND.heures!(c);
    const bout = (c.L - 12) / (JOURS - 1);
    fil.setAttribute('d', `M${DEBUT} ${py}L${c.l + 10} ${py}`);
    fil.setAttribute('stroke', encre(C.gris));
    fil.setAttribute('opacity', String(S.perles * 0.5));
    perles.forEach((p, k) => {
      const { a } = jours[k]!;
      const x = mel(px + (k - S.rang) * 54, c.g + 6 + k * bout, S.recul);
      const r = mel(mel(7, 8, a), Math.min(5, bout * 0.36), S.recul);
      poserPoint(p, x, py, r, a, S.perles, couleurs.fond);
      p.c.setAttribute('stroke', encre(C.gris));
      p.c.setAttribute('stroke-width', a > 0.5 ? '0' : '1.4');
    });
  }

  function peindreMain(c: Lieu, t: number) {
    const [x, y] = ROND[jeu]?.(c) ?? [c.g + c.L / 2, c.yc];
    const b = kit.calme() ? 0 : Math.sin(t / 520) * 0.5 + 0.5;
    anneau.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${1 + (1 - S.appui) * b * 0.05 - S.appui * 0.06})`); // prettier-ignore
    anneau.setAttribute('opacity', String(S.rond));
    anneau.setAttribute('fill-opacity', String(0.1 + Math.max(S.appui, b * 0.28) * 0.34));
    anneau.setAttribute('stroke-opacity', String(0.5 + Math.max(S.appui, b * 0.28) * 0.5));
    // Near the edge of a phone, the target of the ring is no wider than the ring.
    const zone = court() || (jeu === 'place' && !large()) ? 88 : 104;
    // Touched once, the whole stage answers that there is nothing more to do.
    const partout = jeu === 'place' && touche;
    bToucher.taille(partout ? c.L + 24 : zone, partout ? c.dy * 1.8 : zone);
    bToucher.place(partout ? c.g + c.L / 2 : x, y, jeu !== 'place' ? 0 : partout ? 1 : S.rond);
    for (const [k, e] of [['tient', bTenir], ['heures', bPoser]] as const) {
      e.taille(zone, zone);
      e.place(x, y, jeu === k ? S.rond : 0);
    } // prettier-ignore
    bAcheter.taille(190, 66);
    bAcheter.place(c.g + c.L / 2, c.yc, S.achat);
    const s = 1 - S.serre * 0.06;
    achat.setAttribute('transform', `translate(${(c.g + c.L / 2).toFixed(1)} ${(c.yc + 7.5).toFixed(1)}) scale(${s})`); // prettier-ignore
    achat.setAttribute('opacity', String(S.achat));
  }

  function peindreNoms(c: Lieu) {
    mEux.forEach((e, g) => e.place(c.g, bande(c, g), forces[g]!.n, 'g'));
    const [x, y] = main(c);
    M.toi.place(x, y - (court() ? 54 : 66), S.mToi * (1 - S.part));
    M.pleins.place(c.g, c.h + 14, S.mPleins, 'g');
    M.soir.place(...duSoir(c), S.mSoir, 'd');
    voile.style.display = S.nuit > 0.01 && S.jour < 0.999 ? '' : 'none';
    voile.setAttribute('opacity', String(S.nuit));
    const j = S.jour * 1.25;
    aube.forEach((e, i) => e.setAttribute('offset', borne(j - (i ? 0 : 0.22)).toFixed(3)));
  }

  // ---- One moment after the other
  function entrer(j: Jeu, id: string) {
    const { forme: f, foule, vers } = TABLEAUX[j];
    const retour = reponses[j] === 1;
    jeu = j;
    tient = false;
    couler();
    cesser();
    vit(1, () => undefined, { cle: 'foule-guet' });
    // Everything goes to its place in this moment, wherever it stood: he may come from before, from after, from a reload.
    va({ ...REPOS, ...vers }, 1100);
    for (const k of ['mToi', 'mDecision', 'mPoint', 'mPleins', 'mSoir', 'rond', 'achat', 'appui'] as const) va({ [k]: 0 }, 320); // prettier-ignore
    forces.forEach((_, g) => vaEux(g, { p: foule, n: 0 }, 1300));
    prendre(f, j === 'soir' ? 900 : 1300);
    const paraitre = (k: 'rond' | 'mToi' | 'mPoint' | 'mPleins' | 'mSoir' | 'achat', retard: number) => va({ [k]: 1 }, 600, { retard }); // prettier-ignore
    const attendre = (...textes: string[]) => {
      kit.reserve(textes);
      kit.pret(retour);
    };
    if (j === 'passe') {
      for (const e of forces) e.p = 1;
      tous(foule, 2100, { retard: 1100 });
      va({ ligne: 1 }, 1500);
    }
    if (j === 'place') {
      attendre(D.dit.fait, D.dit.rien);
      touche = retour;
      if (!retour) paraitre('rond', 700);
      else {
        va({ rond: 0, trace: 1, loin: LOIN, aire: 1, depart: 1, mDecision: 1 }, 1600);
        kit.dit(D.dit.fait);
      }
    }
    if (j === 'achete') {
      attendre(D.dit.fete);
      paraitre('achat', 900);
    }
    if (j === 'tient') {
      vus = 0;
      attendre(D.dit.tient, D.dit.petit, D.dit.encore, D.dit.lache, D.dit.parti);
      paraitre('rond', 1000);
      paraitre('mToi', 900);
    }
    if (j === 'trie') {
      tri = id;
      kit.reserve([D.dit.tri]);
      vies.forEach((l, i) => (l.su = i < ranges() ? 1 : 0));
      eclairer();
      paraitre('mPoint', 1200);
      if (ranges() === 0) kit.dit(D.dit.tri);
    }
    if (j === 'ecrit') vies.forEach((_, i) => vaLigne(i, { su: 1, vif: 0.8 }, 900));
    if (j === 'soir') {
      S.jour = 0.12;
      S.nuit = 1;
      va({ nuit: 1 }, 1);
      va({ jour: 1 }, 3000, { retard: 300 });
      paraitre('mPleins', 700);
      // His evening, once the day has gone by.
      Object.assign(S, { ligne: 0, tete: 0 });
      va({ ligne: 1, tete: 1, fatigue: 1 }, 800, { retard: 3000 });
      paraitre('mSoir', 3000);
    }
    if (j === 'heures') {
      poses = 0;
      for (const p of jours) p.a = 0;
      Object.assign(S, { rang: 0, recul: 0 });
      attendre(...D.jours);
      paraitre('rond', 900);
    }
  }

  let dernier = 0;
  return {
    get vivant() {
      return jeu !== 'achete' && jeu !== 'ecrit';
    },
    avantSuite: () => jeu === 'tient' && temps() - lacheA < DEPART_MS,
    etat(id, { entree, item, range, juste }) {
      const j = D.etats[id]?.joue;
      if (!j) return;
      if (entree) entrer(j, id);
      else if (j === 'trie' && item !== undefined && range !== undefined) ranger(item, juste === true); // prettier-ignore
    },
    peins(t) {
      const dt = kit.calme() ? 0 : borne(t - dernier, 0, 100) / 1000;
      dernier = t;
      course += dt * S.etire;
      onde += dt * 0.7;
      C = THEMES[kit.clair() ? 'clair' : 'sombre'];
      const c = lieu();
      const g = page();
      if (g) peindreFoule(g, c);
      peindreLigne(g, c, t);
      if (g) g.globalAlpha = 1;
      peindreRangs(c);
      peindreJours(c);
      peindreNoms(c);
      peindreMain(c, t);
    },
    foyer() {
      const c = lieu();
      const [x, y] = ROND[jeu]?.(c) ?? [c.g + c.L * (jeu === 'soir' ? 0.86 : 0.5), c.yc];
      return jeu === 'place' ? [c.g + c.L / 2, y] : [x, y];
    },
  };
};
