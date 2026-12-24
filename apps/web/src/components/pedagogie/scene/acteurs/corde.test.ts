// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fautesDeCorde, JEUX } from '@/lib/pedagogie/scene-juges/corde';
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
import { acteur as faire } from './corde';

// Whole weeks of a real rope are played here: on a loaded machine, a few seconds each.
vi.setConfig({ testTimeout: 30_000 });

/** A week with its own words: none of them is a word of the course. */
const donnees = () => ({
  objectif: 'La main',
  prendre: 'Agir',
  attendre: 'Attendre',
  jours: ['J1', 'J2', 'J3', 'J4', 'J5'],
  durees: ['tot', 'tard'],
  mois: ['un', 'douze'],
  inventes: ['premier', 'second', 'dernier'],
  cordes: ['A', 'B', 'C', 'D', 'E'],
  paliers: [
    { a: 10, dit: 'Pas encore.' },
    { a: 40, dit: '**Petit.** Un peu.' },
    { a: 70, dit: '**Moyen.**' },
    { a: 100, dit: '**Grand.**' },
  ],
  attente: ['jour 1', 'jour 2', 'jour 3', 'jour 4', 'jour 5'],
  pris: ['pris 1', 'pris 2', 'pris 3'],
  petit: 'petit et casse',
  tenu: ['tenu avec', 'tenu sans'],
  libre: 'libre',
  questions: ['qa', 'qb', 'qc', 'qd', 'qe'],
  etats: Object.fromEntries(JEUX.map((j) => [`m-${j}`, { joue: j }])),
});
type D = Record<string, unknown>;

describe('la semaine de la corde, jugee avant d etre jouee', () => {
  it('accepte une semaine entiere', () => {
    expect(fautesDeCorde(donnees())).toEqual([]);
  });

  /** One fault set in it at a time, and the name it must be refused by. */
  const refus: readonly (readonly [string, (d: D) => void, string])[] = [
    ['un jour de moins', (d) => (d['jours'] as string[]).pop(), 'jours : 5'],
    ['un nom trop long', (d) => ((d['cordes'] as string[])[2] = 'x'.repeat(25)), 'cordes : 5'],
    ['un nom vide', (d) => ((d['inventes'] as string[])[0] = ' '), 'inventes : 3'],
    ['un geste sans nom', (d) => delete d['prendre'], 'prendre : un nom'],
    [
      'une phrase de 26 mots',
      (d) => ((d['attente'] as string[])[1] = Array(26).fill('mot').join(' ')),
      'attente : 5',
    ],
    ['une balise', (d) => ((d['pris'] as string[])[1] = 'a <b>b</b>'), 'pris : 3'],
    ['aucun mot quand elle tient', (d) => delete d['libre'], 'libre : un texte'],
    [
      'des paliers qui redescendent',
      (d) => ((d['paliers'] as { a: number }[])[1]!.a = 5),
      'paliers : 4',
    ],
    ['un palier qui manque en haut', (d) => ((d['paliers'] as { a: number }[])[3]!.a = 90), 'paliers : 4'], // prettier-ignore
    ['un palier sans texte', (d) => ((d['paliers'] as D[])[2] = { a: 70 }), 'paliers : 4'],
    ['aucun etat', (d) => delete d['etats'], 'etats : ce que joue'],
    ['un jeu inconnu', (d) => ((d['etats'] as D)['m-vient'] = { joue: 'danse' }), 'etats : joue'],
    [
      'deux fois le meme jeu',
      (d) => ((d['etats'] as D)['m-objectif'] = { joue: 'vient' }),
      'etats : chaque jeu une fois',
    ],
  ];
  it.each(refus)('refuse %s', (_quoi, casser, faute) => {
    const d = donnees();
    casser(d);
    const fautes = fautesDeCorde(d);
    expect(fautes).toHaveLength(1);
    expect(fautes[0]).toContain(faute);
  });
});

// ---------------------------------------------------------------------------------------------
// The stage itself, with the real clock and the real handles of the engine, on a screen of 390 by 844.

let calme = false;
const TELEPHONE = { g: 22, d: 368, h: 92, b: 560, barre: 60 };
let cadre = TELEPHONE;
let horloge: Horloge;
let t = 0;
let a: Acteur;
let svg: SVGSVGElement;
let sur: HTMLElement;
const dit = vi.fn<(x: string) => void>();
const pret = vi.fn<(x: boolean) => void>();
const suite = vi.fn<(x: string | null) => void>();
let reponses: Record<string, unknown>;
function monter(d: D = donnees()) {
  document.body.innerHTML = '<main><svg></svg><div id="sur"></div></main>';
  svg = document.querySelector('svg')!;
  sur = document.querySelector('#sur')!;
  t = 0;
  reponses = {};
  horloge = creerHorloge(() => calme);
  const non = () => undefined;
  const kit: Kit = {
    svg, el: creerSvg, vit: horloge.vit, temps: horloge.temps, doux, aise, droit,
    large: () => false, clair: () => false, calme: () => calme,
    leger: () => 0, lis: () => 1000, attends: horloge.attends, oublie: horloge.oublie,
    cadre: () => cadre,
    largeur: () => cadre.d + cadre.g, hauteur: () => 844, lieu: (v) => [v.clientX, v.clientY], reponses, donnees: d, graphique: () => null,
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
const entre = (jeu: string, juste = false) => {
  a.etat(`m-${jeu}`, { entree: true, avant: null, juste });
  passe(2600);
};
const bouton = (nom: string) =>
  [...sur.querySelectorAll<HTMLButtonElement>('button:not([hidden])')].find(
    (e) => (e.getAttribute('aria-label') ?? e.textContent) === nom,
  );
const touche = (e: HTMLElement, key: string) =>
  e.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
/** The bright line of the thread: how many pieces, and its points. */
const fil = () =>
  [...svg.querySelectorAll('path[stroke="url(#fx-corde-coeur)"]')].at(-1)!.getAttribute('d')!;
const morceaux = () => fil().split('M').length - 1;
const dernierDit = () => dit.mock.lastCall?.[0];

beforeEach(() => {
  calme = false;
  cadre = TELEPHONE;
  for (const f of [dit, pret, suite]) f.mockClear();
  monter();
});

it('ne part pas sur une semaine qu elle ne saurait pas dire', () => {
  const d: D = donnees();
  delete d['libre'];
  expect(() => monter(d)).toThrow('libre : un texte');
});

describe('son objectif, tire a la main', () => {
  it('attend un vrai geste, dit ou il en est, et ne garde sa hauteur qu une fois lachee', () => {
    entre('objectif');
    expect(pret).toHaveBeenLastCalledWith(false);
    const e = bouton('La main')!;
    touche(e, 'ArrowDown');
    expect([dernierDit(), pret.mock.lastCall?.[0]]).toEqual(['Pas encore.', false]);
    // Too low to count, it is not an answer yet.
    expect(reponses['niveau']).toBeUndefined();
    for (let i = 0; i < 6; i++) touche(e, 'ArrowUp');
    passe(100);
    expect([dernierDit(), pret.mock.lastCall?.[0]]).toEqual(['**Petit.** Un peu.', true]);
    // Never a number: it would be heard as an amount.
    expect(e.getAttribute('aria-valuetext')).toBe('Petit.');
    expect(reponses['niveau']).toBeGreaterThan(10);
    expect(reponses['niveau']).toBeLessThanOrEqual(40);
  });
});

/** His week, after a target of this height. */
const semaine = (niveau: number) => {
  reponses['niveau'] = niveau;
  entre('semaine');
};
const agir = () => {
  bouton('Agir')!.click();
  passe(1800);
};

describe('la semaine vide', () => {
  it('trois trades inventes, et le fil casse ; un petit objectif est nomme petit', () => {
    semaine(30);
    expect([dernierDit(), suite.mock.lastCall?.[0], reponses['inventes']]).toEqual(['jour 1', 'Attendre', 0]); // prettier-ignore
    agir();
    expect([dernierDit(), reponses['inventes'], morceaux()]).toEqual(['pris 1', 1, 1]);
    agir();
    expect([dernierDit(), reponses['inventes'], morceaux()]).toEqual(['pris 2', 2, 1]);
    expect(a.avantSuite!('m-semaine')).toBe(true);
    agir();
    expect([dernierDit(), reponses['inventes'], morceaux()]).toEqual(['petit et casse', 3, 2]);
    // Nothing left to take, and he goes on.
    expect(bouton('Agir')).toBeUndefined();
    expect(suite).toHaveBeenLastCalledWith(null);
    expect(a.avantSuite!('m-semaine')).toBe(false);
  });

  it('un gros objectif casse sans etre dit petit', () => {
    semaine(80);
    for (let i = 0; i < 3; i++) agir();
    expect([dernierDit(), morceaux()]).toEqual(['pris 3', 2]);
  });

  it('cinq jours d attente : rien ne casse, et ce n est pas dit pareil avec un trade invente', () => {
    semaine(80);
    for (const jour of ['jour 2', 'jour 3', 'jour 4', 'jour 5', 'tenu sans']) {
      expect(a.avantSuite!('m-semaine')).toBe(true);
      passe(1000);
      expect(dernierDit()).toBe(jour);
    }
    expect([a.avantSuite!('m-semaine'), morceaux()]).toEqual([false, 1]);
    semaine(80);
    agir();
    for (let i = 0; i < 4; i++) a.avantSuite!('m-semaine');
    expect(dernierDit()).toBe('tenu avec');
  });

  it('son objectif n y est plus qu un nom : rien a tenir', () => {
    entre('objectif');
    expect(bouton('La main')).toBeDefined();
    semaine(30);
    expect(bouton('La main')).toBeUndefined();
    expect(sur.textContent).toContain('La main');
  });
});

describe('ce qui reste d un fil casse', () => {
  /** Dotted: where it held, in as many pieces as it has ; then the fall to the ground, from the break. */
  const pointille = () =>
    [...svg.querySelectorAll('path[stroke-dasharray]')].map((e) => e.getAttribute('d') ?? '');
  const jourAllume = () =>
    [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette[data-genre="blanc"]')]
      .filter((e) => /^J[1-5]$/.test(e.textContent!) && Number(e.style.opacity) > 0.5)
      .map((e) => e.textContent);
  const anneaux = () =>
    [...svg.querySelectorAll('circle')]
      .filter((e) => e.getAttribute('fill') === COULEURS.fond)
      .map((e) => [Number(e.getAttribute('cx')), Number(e.getAttribute('cy'))] as const);

  it('la ou il tenait se voit encore, ouvert la ou il a cede, et son jour reste allume', () => {
    semaine(30);
    agir();
    expect(pointille().join('')).toBe('');
    agir();
    agir();
    passe(1500);
    const [tenait, tombe] = pointille();
    expect(tenait!.split('M')).toHaveLength(3);
    // The day of the third one: he took one on Monday, one on Tuesday.
    expect(jourAllume()).toEqual(['J3']);
    const x = Number(/^M([\d.]+)/.exec(tombe!)![1]);
    // The pull leans the thread a little: a third of a day at most.
    expect(Math.abs(x - (26 + 338 * 0.5))).toBeLessThan(23);
    // Tied again, it leaves before the two ends have met: never two threads at once.
    a.etat('m-lacher', { entree: true, avant: null });
    passe(450);
    const trace = svg.querySelector('path[stroke-dasharray]')!;
    expect(Number(trace.getAttribute('opacity'))).toBeLessThan(0.05);
    passe(2000);
    expect(pointille().join('')).toBe('');
  });

  it('l ecran change apres la casse : ce qui est tombe reste sous ses jours', () => {
    semaine(30);
    for (let i = 0; i < 3; i++) agir();
    passe(3000);
    const part = ([x]: readonly [number, number]) => (x - cadre.g) / (cadre.d - cadre.g);
    const avant = anneaux().map(part);
    // Wider, then only further from the edge: the same width, on a screen twice as wide.
    for (const c of [{ ...TELEPHONE, d: 1300, b: 620 }, { ...TELEPHONE, g: 522, d: 1800, b: 620 }]) {
      cadre = c;
      passe(3000);
      anneaux().forEach((p, i) => {
        expect(Math.abs(part(p) - avant[i]!)).toBeLessThan(0.04);
        expect(p[1]).toBeGreaterThan(500);
      });
    } // prettier-ignore
  });

  it('sur une scene basse, le nom du trade passe au-dessus de son anneau, jamais sur les jours', () => {
    cadre = { ...TELEPHONE, b: 225 };
    semaine(30);
    for (let i = 0; i < 2; i++) agir();
    bouton('Agir')!.click();
    passe(700);
    const nom = [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')].find((e) => e.textContent === 'dernier')!; // prettier-ignore
    const y = Number(/translate\([^,]+, ([\d.-]+)px/.exec(nom.style.transform)![1]);
    expect(Number(nom.style.opacity)).toBeGreaterThan(0.5);
    expect(y).toBeLessThan(anneaux().at(-1)![1] - 10);
  });
});

it('chaque jour, puis chaque mois, est relie a sa place sur le fil ; rien quand sa main le tient', () => {
  const tiges = () =>
    [...svg.querySelectorAll('path[stroke="url(#fx-corde-tige)"]')].filter((e) => e.getAttribute('d') && Number(e.getAttribute('opacity')) > 0.1).length; // prettier-ignore
  entre('vient');
  expect(tiges()).toBe(5);
  entre('objectif');
  expect(tiges()).toBe(0);
  entre('patrons');
  expect(tiges()).toBe(2);
  entre('demain');
  expect(tiges()).toBe(12);
});

describe('la meme semaine, sans objectif', () => {
  it('le fil casse se renoue, la poignee ne sait que descendre, et tout tient', () => {
    semaine(30);
    for (let i = 0; i < 3; i++) agir();
    entre('lacher');
    expect(morceaux()).toBe(1);
    expect(pret).toHaveBeenLastCalledWith(false);
    const e = bouton('La main')!;
    const depart = Number(e.getAttribute('aria-valuenow'));
    touche(e, 'PageUp');
    passe(100);
    expect(Number(e.getAttribute('aria-valuenow'))).toBe(depart);
    touche(e, 'Home');
    passe(1500);
    expect([dernierDit(), pret.mock.lastCall?.[0], morceaux()]).toEqual(['libre', true, 1]);
    expect(bouton('La main')).toBeUndefined();
    // Back on it, it is still let go.
    entre('patrons');
    entre('lacher');
    expect([dernierDit(), pret.mock.lastCall?.[0]]).toEqual(['libre', true]);
  });
});

it.each([
  ['un telephone', TELEPHONE],
  ['un petit telephone couche', { g: 22, d: 400, h: 62, b: 360, barre: 40 }],
  ['un ecran carre', { g: 60, d: 940, h: 84, b: 400, barre: 40 }],
  ['un ordinateur', { g: 72, d: 1368, h: 92, b: 640, barre: 40 }],
])('lache, le fil pend au-dessus des jours, jamais dans leurs noms : %s', (_, place) => {
  cadre = place;
  monter();
  entre('lacher');
  touche(bouton('La main')!, 'Home');
  passe(7000);
  const nom = [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')].find((e) => e.textContent === 'J3')!; // prettier-ignore
  const milieu = Number(/translate\([^,]+, ([\d.-]+)px/.exec(nom.style.transform)![1]);
  const creux = Math.max(...[...fil().matchAll(/[\d.-]+ ([\d.-]+)/g)].map((m) => Number(m[1])));
  // The tick of a day stands 20 px over the middle of its name: the thread stays over the tick.
  expect(creux).toBeLessThan(milieu - 26);
  // Loose for real: it hangs, it is not pulled straight.
  expect(creux).toBeGreaterThan(Number(/^M\S+ ([\d.]+)/.exec(fil())![1]) + 0.06 * (place.d - place.g)); // prettier-ignore
});

it('chez les patrons, le fil puis la corde pendent au-dessus des annees, sur une scene basse et large', () => {
  cadre = { g: 60, d: 1180, h: 84, b: 330, barre: 40 };
  monter();
  const place = () => {
    const nom = [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')].find((e) => e.textContent === 'tot')!; // prettier-ignore
    const milieu = Number(/translate\([^,]+, ([\d.-]+)px/.exec(nom.style.transform)![1]);
    const creux = Math.max(...[...fil().matchAll(/[\d.-]+ ([\d.-]+)/g)].map((m) => Number(m[1])));
    return milieu - creux;
  };
  entre('patrons');
  passe(3000);
  // A letter stands 9 px over the middle of its name ; the strands of the cord turn 9 px on each side of the thread.
  expect(place()).toBeGreaterThan(12);
  a.etat('m-patrons', { choix: 1, juste: true });
  passe(6000);
  expect(place()).toBeGreaterThan(12 + 9);
});

describe('deux patrons', () => {
  const cordage = () =>
    [...svg.querySelectorAll('path')].filter(
      (e) => e.style.display !== 'none' && /^rgb/.test(e.getAttribute('stroke') ?? '') && Number(e.getAttribute('opacity')) > 0.5 && e.getAttribute('d'), // prettier-ignore
    ).length;
  it('le premier casse, le second devient une corde ; le mot attend l image', () => {
    entre('patrons');
    const casse = a.etat('m-patrons', { choix: 0, juste: false }) as number;
    passe(casse - 400);
    expect(morceaux()).toBe(1);
    passe(400);
    expect(morceaux()).toBe(2);
    // « Trois mois, puis ça casse »: the mark left where it gave way stands past the three months, far from the five years.
    passe(1500);
    const tombe = [...svg.querySelectorAll('path[stroke-dasharray]')].map((e) => e.getAttribute('d')).filter(Boolean).at(-1)!; // prettier-ignore
    const part = (Number(/^M([\d.]+)/.exec(tombe)![1]) - 26) / 338;
    expect(part).toBeGreaterThan(0.3);
    expect(part).toBeLessThan(0.55);
    const tient = a.etat('m-patrons', { choix: 1, juste: true }) as number;
    passe(tient + 700);
    expect(morceaux()).toBe(1);
    expect(cordage()).toBeGreaterThan(5);
  });

  it('retrouve sa corde quand il revient', () => {
    entre('patrons', true);
    expect(cordage()).toBeGreaterThan(5);
    entre('patrons');
    expect(cordage()).toBe(0);
  });
});

describe('cinq cordes, une a lui', () => {
  it('chacune se touche par son nom, une seule reste prise, sa question est dite', () => {
    entre('cordes');
    expect(pret).toHaveBeenLastCalledWith(false);
    for (const n of ['A', 'E', 'C']) bouton(n)!.click();
    passe(900);
    expect([reponses['theme'], dernierDit(), pret.mock.lastCall?.[0]]).toEqual([2, 'qc', true]);
    const prises = [...sur.querySelectorAll('[aria-pressed="true"]')];
    expect(prises.map((e) => e.getAttribute('aria-label'))).toEqual(['C']);
    // Nothing of them is left to touch once he goes on ; back on them, his own is still his.
    entre('ecrit');
    expect(bouton('C')).toBeUndefined();
    entre('cordes');
    expect([dernierDit(), pret.mock.lastCall?.[0]]).toEqual(['qc', true]);
  });
});

it('au repos, elle dort : l ecran n est plus repeint que quelques fois par seconde', () => {
  for (const jeu of ['vient', 'cordes', 'demain']) {
    entre(jeu);
    passe(9000, 1000 / 15);
    expect([jeu, horloge.repos()]).toEqual([jeu, true]);
  }
});

it('en mouvement reduit, chaque image est tout de suite la derniere', () => {
  calme = true;
  monter();
  const vite = () => passe(100, 25);
  const vers = (jeu: string) => {
    a.etat(`m-${jeu}`, { entree: true, avant: null });
    vite();
  };
  reponses['niveau'] = 30;
  vers('semaine');
  for (let i = 0; i < 3; i++) {
    bouton('Agir')!.click();
    vite();
  }
  expect(morceaux()).toBe(2);
  vers('lacher');
  expect(morceaux()).toBe(1);
  touche(bouton('La main')!, 'Home');
  vite();
  expect(dernierDit()).toBe('libre');
  expect([pret.mock.lastCall?.[0], reponses['libere']]).toEqual([true, 1]);
  vers('patrons');
  a.etat('m-patrons', { choix: 0, juste: false });
  vite();
  expect(morceaux()).toBe(2);
  a.etat('m-patrons', { choix: 1, juste: true });
  vite();
  expect(morceaux()).toBe(1);
  expect(horloge.repos()).toBe(true);
});
