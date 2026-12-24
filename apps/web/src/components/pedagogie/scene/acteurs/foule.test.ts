// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Moment } from '@/lib/pedagogie/scene';

import { fautesDeFoule, JEUX } from '@/lib/pedagogie/scene-juges/foule';
import { creerHorloge, doux, aise, droit, type Horloge } from '../horloge';
import {
  COULEURS,
  creerBouton,
  creerCourbe,
  creerEtiquette,
  creerPhoto,
  creerPoignee,
  creerSvg,
  type Acteur,
  type Kit,
} from '../kit';
import { acteur as faire, cours, LOIN, PRES } from './foule';

vi.setConfig({ testTimeout: 30_000 });

/** A crowd with its own words: none of them is a word of the course. */
const donnees = () => ({
  eux: ['A', 'B', 'C', 'D'].map((n) => ({ nom: n, qui: `qui ${n}` })),
  noms: {
    toi: 'lui',
    decision: 'son choix',
    point: 'le point',
    pleins: 'les autres',
    soir: 'sa soiree',
    placement: 'une fois',
    trading: 'tout du long',
  },
  gestes: { toucher: 'Toucher', acheter: 'Prendre', tenir: 'Tenir', poser: 'Poser' },
  points: [[0.03], [0.03, 0.4, 0.8], [0.05, 0.5]],
  dit: {
    fait: 'fait',
    rien: 'rien',
    fete: 'fete',
    tient: 'tient',
    petit: 'petit',
    encore: 'encore',
    lache: 'lache',
    parti: 'parti',
    tri: 'range',
  },
  vu: 'Vu',
  jours: ['j1', 'j2', 'j3', 'j4', 'j5', 'j6', 'j7'],
  etats: Object.fromEntries(JEUX.map((j) => [`m-${j}`, { joue: j }])),
});
type D = Record<string, unknown>;
const moment = (id: string, geste: unknown) => ({ id, geste }) as unknown as Moment;
const item = (bonne: number) => ({ texte: 'x', bonne, retours: ['r'] });
const moments = () => [
  moment('m-passe', null),
  ...['m-place', 'm-achete', 'm-tient', 'm-heures'].map((id) => moment(id, { type: 'scene' })),
  moment('m-trie', { type: 'ranger', cases: ['un', 'deux'], items: [item(0), item(1), item(1)] }),
];

describe('la foule, jugee avant d etre jouee', () => {
  it('accepte une foule entiere, et les gestes de sa carte', () => {
    expect(fautesDeFoule(donnees())).toEqual([]);
    expect(fautesDeFoule(donnees(), moments())).toEqual([]);
  });

  /** One fault set in it at a time, and the name it must be refused by. */
  const refus: readonly (readonly [string, (d: D) => void, string])[] = [
    ['un de moins en face', (d) => (d['eux'] as D[]).pop(), 'eux : 4'],
    ['un en face sans dire qui', (d) => delete (d['eux'] as D[])[2]!['qui'], 'eux : 4'],
    ['un nom absent', (d) => delete (d['noms'] as D)['pleins'], 'nom pleins'],
    ['un nom trop long', (d) => ((d['noms'] as D)['toi'] = 'x'.repeat(25)), 'nom toi'],
    ['un geste sans nom', (d) => ((d['gestes'] as D)['tenir'] = ' '), 'geste tenir'],
    ['une phrase absente', (d) => delete (d['dit'] as D)['lache'], 'dit lache'],
    [
      'une phrase de 26 mots',
      (d) => ((d['dit'] as D)['petit'] = Array(26).fill('mot').join(' ')),
      'dit petit',
    ],
    ['une balise', (d) => ((d['dit'] as D)['fait'] = 'a <b>b</b>'), 'dit fait'],
    ['un bouton trop long', (d) => (d['vu'] = 'x'.repeat(29)), 'vu : le bouton'],
    ['six jours', (d) => (d['jours'] as string[]).pop(), 'jours : 7'],
    [
      'des points en desordre',
      (d) => ((d['points'] as number[][])[1] = [0.03, 0.8, 0.4]),
      'points : de 0 a 1',
    ],
    ['un point hors de la ligne', (d) => ((d['points'] as number[][])[1] = [0.03, 1.2]), 'points : de 0 a 1'],
    ['un placement decide en route', (d) => ((d['points'] as number[][])[0] = [0.5]), 'points : de 0 a 1'],
    ['une ligne sans point', (d) => ((d['points'] as number[][])[2] = []), 'points : de 0 a 1'],
    ['aucun placement', (d) => ((d['points'] as number[][])[0] = [0.03, 0.5]), 'points : un placement'],
    ['aucun etat', (d) => delete d['etats'], 'etats : joue'],
    ['un jeu inconnu', (d) => ((d['etats'] as D)['m-passe'] = { joue: 'danse' }), 'etats : joue'],
    ['deux fois le meme jeu', (d) => ((d['etats'] as D)['m-place'] = { joue: 'passe' }), 'etats : chaque jeu une fois'],
  ]; // prettier-ignore
  it.each(refus)('refuse %s', (_quoi, casser, faute) => {
    const d = donnees();
    casser(d);
    const fautes = fautesDeFoule(d);
    expect(fautes).toHaveLength(1);
    expect(fautes[0]).toContain(faute);
  });

  it('refuse des points qui diraient le contraire de la bonne case', () => {
    const m = moments();
    const inverse = moment('m-trie', {
      type: 'ranger',
      cases: ['un', 'deux'],
      items: [item(0), item(0), item(1)],
    });
    expect(fautesDeFoule(donnees(), [...m.slice(0, -1), inverse])[0]).toContain('un seul point');
    const court = moment('m-trie', { type: 'ranger', cases: ['un', 'deux'], items: [item(0), item(1)] }); // prettier-ignore
    expect(fautesDeFoule(donnees(), [...m.slice(0, -1), court])[0]).toContain('une ligne par chose'); // prettier-ignore
  });
  it('refuse un geste de la main la ou la carte n en demande pas', () => {
    const m = moments().map((x) => (x.id === 'm-tient' ? moment('m-tient', null) : x));
    expect(fautesDeFoule(donnees(), m)).toEqual(['etat m-tient : un geste sur la scene']);
  });
});

it('le placement ne promet rien : il finit sous son depart, de pres comme de loin', () => {
  expect(Math.abs(cours(0))).toBeLessThan(0.05);
  for (const bout of [PRES, LOIN]) {
    expect(cours(bout)).toBeLessThan(cours(0));
    const vus = Array.from({ length: 400 }, (_, i) => cours((bout * i) / 399));
    const dessus = vus.filter((v) => v > 0).length / vus.length;
    expect(dessus).toBeGreaterThan(0.35);
    expect(dessus).toBeLessThan(0.6);
  }
});

// ---------------------------------------------------------------------------------------------
// The stage itself, with the real clock and the real buttons of the engine, on a screen of 390 by 844.

let calme = false;
let bureau = false;
let horloge: Horloge;
let t = 0;
let a: Acteur;
let sur: HTMLElement;
const dit = vi.fn<(x: string) => void>();
const pret = vi.fn<(x: boolean) => void>();
const suite = vi.fn<(x: string | null) => void>();
let reponses: Record<string, unknown>;
function monter(d: D = donnees(), deja: Record<string, unknown> = {}) {
  document.body.innerHTML =
    '<main><svg></svg><div id="sur"></div><section class="fx-scene-moment" data-la><div class="fx-scene-cases"><button></button></div></section></main>';
  const svg = document.querySelector('svg')!;
  sur = document.querySelector('#sur')!;
  t = 0;
  reponses = { ...deja };
  horloge = creerHorloge(() => calme);
  const non = () => undefined;
  const kit: Kit = {
    svg, el: creerSvg, vit: horloge.vit, temps: horloge.temps, doux, aise, droit,
    lieu: (v) => [v.clientX, v.clientY],
    large: () => bureau, clair: () => false, calme: () => calme,
    leger: () => 0, lis: () => 1000, attends: horloge.attends, oublie: horloge.oublie,
    cadre: () => (bureau ? { g: 72, d: 1368, h: 92, b: 620, barre: 60 } : { g: 22, d: 368, h: 92, b: 560, barre: 60 }),
    largeur: () => (bureau ? 1440 : 390), hauteur: () => (bureau ? 900 : 844), reponses, donnees: d, graphique: () => null,
    etiquette: (x, g) => creerEtiquette(sur, x, g),
    poignee: (x, g, r) => creerPoignee(sur, svg, x, g, r, non),
    bouton: (x, r) => creerBouton(sur, x, r, non),
    courbe: creerCourbe, toile: () => () => null, couleurs: COULEURS, teinte: () => '#000',
    photo: (n, p) => creerPhoto(n, p, 390),
    dit, reserve: non, source: non, mesure: non, compte: non, chiffre: non, pret,
    garde: (k, v) => void (reponses[k] = v), suite,
  }; // prettier-ignore
  a = faire(kit);
}
const passe = (ms: number, pas = 1000 / 30) => {
  for (const fin = t + ms; t < fin; ) {
    t += pas;
    horloge.avance(t);
    a.peins(t);
  }
};
const entre = (jeu: string, ms = 2500) => {
  a.etat(`m-${jeu}`, { entree: true, avant: null });
  passe(ms);
};
const bouton = (nom: string) =>
  sur.querySelector<HTMLButtonElement>(`button[aria-label="${nom}"]`)!;
const doigt = (nom: string, quoi: 'pointerdown' | 'pointerup') =>
  bouton(nom).dispatchEvent(new Event(quoi, { bubbles: true }));
/** How much of a name is seen. */
const vu = (texte: string) => {
  const e = [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')].find((x) =>
    x.textContent?.startsWith(texte),
  )!;
  return Number(e.style.opacity);
};
const ligne = () => document.querySelector('[data-role="ligne"]')!;
const rangs = () => [...document.querySelectorAll('[data-role="rang"]')];
/** Lit points: white, and seen. */
const allumes = () =>
  [...document.querySelectorAll('circle')].filter(
    (c) =>
      c.getAttribute('fill') === 'rgb(255,255,255)' &&
      Number(c.getAttribute('opacity')) > 0.5 &&
      Number(c.getAttribute('r')) > 3,
  ).length;
const dernier = () => dit.mock.calls.at(-1)?.[0];

beforeEach(() => {
  calme = false;
  for (const f of [dit, pret, suite]) f.mockClear();
  monter();
});

describe('la foule sur sa scene', () => {
  it('ne part pas sur des donnees fausses', () => {
    const d = donnees() as D;
    delete d['vu'];
    expect(() => monter(d)).toThrow('vu : le bouton');
  });

  it('le placement se touche une fois ; ensuite, rien de plus a faire', () => {
    entre('place');
    expect(pret).toHaveBeenLastCalledWith(false);
    expect(vu('son choix')).toBe(0);
    bouton('Toucher').click();
    expect(dernier()).toBe('fait');
    expect(pret).toHaveBeenLastCalledWith(true);
    passe(6000);
    expect(vu('son choix')).toBe(1);
    const x = () =>
      Number(
        ligne()
          .getAttribute('d')!
          .match(/L([\d.]+) [\d.]+$/)![1],
      );
    expect(x()).toBeGreaterThan(340);
    expect(reponses).toEqual({ place: 1 });
    bouton('Toucher').click();
    expect(dernier()).toBe('rien');
    expect(reponses).toEqual({ place: 1 });
  });

  it('au retour, le placement est deja fait', () => {
    monter(donnees(), { place: 1 });
    entre('place', 3000);
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(dernier()).toBe('fait');
    expect(vu('son choix')).toBe(1);
  });

  it('la ligne devient un bouton plein, et le clic seul ouvre la suite', () => {
    entre('achete');
    expect(Number(ligne().getAttribute('stroke-width'))).toBeCloseTo(66, 0);
    expect(pret).toHaveBeenLastCalledWith(false);
    bouton('Prendre').click();
    expect(dernier()).toBe('fete');
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(reponses).toEqual({ achete: 1 });
  });

  it('tenir fait venir les quatre un a un ; lacher trop tot emporte la ligne et ferme la suite', () => {
    entre('tient');
    doigt('Tenir', 'pointerdown');
    expect(dernier()).toBe('tient');
    passe(1500);
    expect([vu('A'), vu('D')]).toEqual([1, 0]);
    doigt('Tenir', 'pointerup');
    expect(dernier()).toBe('lache');
    passe(6000);
    expect(vu('D')).toBe(0);
    expect(vu('lui')).toBe(0);
    expect(ligne().getAttribute('stroke-dasharray')).not.toBe('none');
    expect(pret).toHaveBeenLastCalledWith(false);
    expect(reponses).toEqual({});
    expect(suite).not.toHaveBeenCalled();
  });

  it('tenu jusqu au bout, il doit lacher pour passer, et voit sa ligne partir', () => {
    entre('tient');
    doigt('Tenir', 'pointerdown');
    passe(5600);
    expect(['A', 'B', 'C', 'D'].map(vu)).toEqual([1, 1, 1, 1]);
    expect(dernier()).toBe('petit');
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(reponses).toEqual({ tient: 1 });
    expect(a.avantSuite!('m-tient')).toBe(false);
    doigt('Tenir', 'pointerup');
    expect(dernier()).toBe('parti');
    expect(suite).toHaveBeenLastCalledWith('Vu');
    expect(a.avantSuite!('m-tient')).toBe(true);
    passe(900);
    expect(a.avantSuite!('m-tient')).toBe(false);
    doigt('Tenir', 'pointerdown');
    expect(dernier()).toBe('encore');
    passe(1000);
    expect(ligne().getAttribute('stroke-dasharray')).toBe('none');
  });

  it('une situation montre ses points gris quand il se trompe, allumes quand il a juste', () => {
    entre('trie');
    expect(dernier()).toBe('range');
    a.etat('m-trie', { item: 1, range: 0, juste: false });
    passe(1200);
    expect(allumes()).toBe(0);
    reponses['m-trie'] = [0, 1];
    a.etat('m-trie', { item: 1, range: 1, juste: true });
    passe(1600);
    expect(allumes()).toBe(3);
  });

  it('la ligne d une chose rangee reste la plus claire tant que sa raison se lit', () => {
    const eclat = () => rangs().map((r) => Number(Number(r.getAttribute('opacity')).toFixed(2)));
    const cas = document.querySelector('.fx-scene-cases button')!;
    entre('trie');
    expect(eclat()[0]).toBe(1);
    reponses['m-trie'] = [0];
    a.etat('m-trie', { item: 0, range: 0, juste: true });
    cas.setAttribute('aria-disabled', 'true');
    passe(3000);
    expect(eclat()[0]).toBe(1);
    cas.removeAttribute('aria-disabled');
    passe(1200);
    expect(eclat()[1]).toBe(1);
    expect(eclat()[0]).toBeLessThan(0.8);
  });

  it('un rechargement au milieu du tri rend ce qui etait range', () => {
    monter(donnees(), { 'm-trie': [0, 1] });
    entre('trie');
    expect(allumes()).toBe(4);
    expect(dit).not.toHaveBeenCalled();
  });

  it('pendant qu il ecrit, une ligne de chaque sorte reste, sous son nom', () => {
    entre('ecrit', 3000);
    expect([vu('une fois'), vu('tout du long')]).toEqual([1, 1]);
    expect(rangs().map((r) => Number(r.getAttribute('opacity')) > 0.5)).toEqual([
      true,
      true,
      false,
    ]);
    expect(allumes()).toBe(4);
    expect(a.vivant).toBe(false);
  });

  it('sa soiree vient apres la journee des autres', () => {
    entre('soir', 2000);
    expect([vu('les autres'), vu('sa soiree')]).toEqual([1, 0]);
    passe(2500);
    expect(vu('sa soiree')).toBe(1);
  });

  it('sept jours se posent a la main, le huitieme ne se pose pas ; aucun ne s allume seul', () => {
    entre('heures');
    passe(4000);
    expect(allumes()).toBe(0);
    for (let k = 1; k <= 7; k++) {
      bouton('Poser').click();
      expect(dernier()).toBe(`j${k}`);
      expect(reponses).toEqual(k < 7 ? {} : { heures: 1 });
      passe(700);
    }
    dit.mockClear();
    bouton('Poser').click();
    expect(dit).not.toHaveBeenCalled();
    passe(3000);
    expect(allumes()).toBe(7);
  });

  it('revenir en arriere remet chaque chose a sa place', () => {
    entre('achete');
    bouton('Prendre').click();
    passe(1000);
    entre('place', 3000);
    expect(Number(ligne().getAttribute('stroke-width'))).toBeCloseTo(2.8, 1);
    expect(bouton('Prendre').hidden).toBe(true);
    expect(bouton('Toucher').hidden).toBe(false);
  });

  it('en mouvement reduit, tout est la des que la main tient, et rien ne tremble', () => {
    calme = true;
    monter();
    entre('tient', 200);
    doigt('Tenir', 'pointerdown');
    passe(200);
    expect(['A', 'B', 'C', 'D'].map(vu)).toEqual([1, 1, 1, 1]);
    const d = ligne().getAttribute('d');
    passe(500);
    expect(ligne().getAttribute('d')).toBe(d);
  });
});

it('sur un ordinateur, l image prend toute la largeur : sa ligne et ses jours partent du bord gauche', () => {
  bureau = true;
  monter();
  const debuts = (d: string) => Number(/^M(-?[\d.]+)/.exec(d)![1]);
  const ligne = () => document.querySelector('[data-role="ligne"]')!.getAttribute('d')!;
  for (const jeu of ['passe', 'tient']) {
    entre(jeu);
    expect([jeu, debuts(ligne()) <= 0]).toEqual([jeu, true]);
  }
  entre('heures');
  const fil = [...document.querySelectorAll('svg path')].find((e) => /^M-?[\d.]+ [\d.]+L1450 /.test(e.getAttribute('d') ?? ''))!; // prettier-ignore
  expect(debuts(fil.getAttribute('d')!)).toBeLessThanOrEqual(0);
  bureau = false;
});

it('avant son geste, le niveau de depart se voit deja, sur tout le temps a venir', () => {
  monter();
  entre('place');
  const niveau = document.querySelector('svg path[stroke-dasharray="1 7"]')!;
  expect(Number(niveau.getAttribute('opacity'))).toBeGreaterThan(0.2);
  expect(niveau.getAttribute('d')).toContain('L368 ');
});
