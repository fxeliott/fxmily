// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Moment } from '@/lib/pedagogie/scene';
import {
  avenirsDe,
  comptesDe,
  fautesDAvenirs,
  JEUX,
  risqueA,
  survivantDe,
} from '@/lib/pedagogie/scene-juges/avenirs';
import { SYSTEME_IMAGINAIRE, simuler } from '@/lib/pedagogie/simulateur';

import { aise, creerHorloge, doux, droit, type Horloge } from '../horloge';
import { COULEURS, creerBouton, creerCourbe, creerEtiquette, creerPhoto, creerPoignee, creerSvg, type Acteur, type Kit } from '../kit'; // prettier-ignore
import { acteur as faire } from './avenirs'; // prettier-ignore

vi.mock('server-only', () => ({}));
vi.setConfig({ testTimeout: 30_000 });

const PLAN = { entree: 1.0864, stop: 1.0803, objectif: 1.0948 };
const TIRAGE = 128001;
/** Its own words: none of them is a word of the course. */
const donnees = () => ({
  plan: { ...PLAN },
  tirage: TIRAGE,
  noms: Object.fromEntries(['enbut', 'yard', 'interceptee', 'attrapee', 'entree', 'objectif', 'stop', 'haut', 'vide', 'duree', 'risque'].map((k) => [k, `nom ${k}`])),
  gestes: { jouer: 'Jouer', lumiere: 'Lumiere', attend: 'rien encore' },
  avenirs: { stop: 'au stop', objectif: 'a l objectif', vingt: 'les vingt' },
  doubler: {
    parTrade: 'chacun', vides: 'vides', aucun: 'Aucun vide.', un: 'un vide', plusieurs: '{n} vides', bouton: 'Doubler',
    regarde: 'regarde', regle: 'la regle', encore: '{r} encore', plancher: '{r} plancher', baisses: ['zero baisse', 'une baisse', '{n} baisses'],
  },
  decisions: ['Bien', 'Mal'],
  resultats: ['gagne', 'perdu'],
  cases: [['a', 'b'], ['c', 'd']],
  ligne: 'l autre ligne',
  cas: [
    { gagne: true, bonne: false, plan: true, oui: 'oui 1', non: 'non 1' },
    { gagne: false, bonne: true, plan: true, oui: 'oui 2', non: 'non 2' },
    { gagne: true, bonne: false, plan: false, oui: 'oui 3', non: 'non 3' },
  ],
  sien: {
    debut: 'debut', creuse: 'creuse', pleine: 'pleine', derniere: 'derniere', venues: 'venues', case: 'et la case', tenu: 'tenu',
    sansPlan: ['sans plan, gagne', 'sans plan, perdu'], autre: 'un autre', change: 'change',
    coherent: [['gagne bien', 'gagne mal'], ['perdu bien', 'perdu mal']],
  },
  retours: ['la', 'un', 'deux', 'trois'],
  etats: Object.fromEntries(JEUX.map((j) => [`m-${j}`, { joue: j }])),
}); // prettier-ignore
type D = Record<string, unknown>;
const moment = (id: string, geste: unknown, pas: unknown[] = []) =>
  ({ id, geste, pas }) as unknown as Moment;
const fiche = (...n: number[]) => ({ type: 'fiche', champs: n.map((k) => ({ options: Array(k).fill('x') })) }); // prettier-ignore
const main = { type: 'scene' };
const moments = () => [
  moment('m-terrain', null),
  moment('m-passe', { type: 'choix', libre: true, options: [] }),
  moment('m-avenirs', main),
  moment('m-doubler', main),
  moment('m-cases', null, [{ geste: main }, { geste: main }, { geste: main }]),
  moment('m-gagnant', fiche(2, 4, 4)),
  moment('m-perdant', fiche(2, 4, 4)),
  moment('m-ecrit', { type: 'ecrire' }),
  moment('m-retours', null),
];

describe('les avenirs, juges avant d etre joues', () => {
  it('accepte une carte entiere, et ses gestes', () => {
    expect(fautesDAvenirs(donnees())).toEqual([]);
    expect(fautesDAvenirs(donnees(), moments())).toEqual([]);
  });

  /** One fault at a time, and the name it must be refused by. */
  const la = (d: D, k: string) => d[k] as D;
  const refus: readonly (readonly [string, (d: D) => void, string])[] = [
    ['un stop au-dessus de l entree', (d) => (la(d, 'plan')['stop'] = 1.09), 'plan : le stop'],
    ['un plan sans aucun gain', (d) => (la(d, 'plan')['objectif'] = 3), 'plan : un avenir'],
    ['un tirage a virgule', (d) => (d['tirage'] = 1.5), 'tirage'],
    ['un nom absent', (d) => delete la(d, 'noms')['yard'], 'nom yard'],
    ['un geste sans nom', (d) => (la(d, 'gestes')['jouer'] = ' '), 'geste jouer'],
    ['une phrase trop longue', (d) => (la(d, 'avenirs')['vingt'] = Array(26).fill('m').join(' ')), 'avenirs vingt'],
    ['une balise', (d) => (la(d, 'doubler')['regle'] = 'a <b>b</b>'), 'doubler regle'],
    ['un bouton trop long', (d) => (la(d, 'doubler')['bouton'] = 'x'.repeat(29)), 'doubler bouton'],
    ['deux baisses', (d) => (la(d, 'doubler')['baisses'] = ['a', 'b']), 'doubler baisses'],
    ['un nombre sans sa place', (d) => (la(d, 'doubler')['plusieurs'] = 'des vides'), 'la place de {n}'],
    ['un risque sans sa place', (d) => (la(d, 'doubler')['plancher'] = 'plancher'), 'la place de {r}'],
    ['une seule decision', (d) => (d['decisions'] = ['Bien']), 'decisions : deux noms'],
    ['trois cases', (d) => (d['cases'] = [['a', 'b'], ['c']]), 'cases : deux lignes'],
    ['l autre ligne muette', (d) => (d['ligne'] = ''), 'ligne : une phrase'],
    ['deux trades', (d) => (d['cas'] as unknown[]).pop(), 'cas : trois'],
    ['un trade sans son plan', (d) => delete (d['cas'] as D[])[1]!['plan'], 'cas : trois'],
    ['un premier trade perdu', (d) => ((d['cas'] as D[])[0]!['gagne'] = false), 'cas : le premier'],
    ['un premier trade bien decide', (d) => ((d['cas'] as D[])[0]!['bonne'] = true), 'cas : le premier'],
    ['un refus muet', (d) => delete la(d, 'sien')['tenu'], 'sien tenu'],
    ['un seul sans plan', (d) => (la(d, 'sien')['sansPlan'] = ['a']), 'sien sansPlan'],
    ['un coherent de moins', (d) => (la(d, 'sien')['coherent'] = [['a', 'b'], ['c']]), 'sien coherent'],
    ['trois retours', (d) => (d['retours'] as unknown[]).pop(), 'retours : quatre'],
    ['un jeu de moins', (d) => delete la(d, 'etats')['m-retours'], 'etats : chaque jeu'],
    ['un jeu inconnu', (d) => (la(d, 'etats')['m-ecrit'] = { joue: 'danse' }), 'etats : chaque jeu'],
  ]; // prettier-ignore
  it.each(refus)('refuse %s', (_quoi, casser, faute) => {
    const d = donnees() as D;
    casser(d);
    const fautes = fautesDAvenirs(d);
    expect(fautes).toHaveLength(1);
    expect(fautes[0]).toContain(faute);
  });

  const gestes: readonly (readonly [string, Moment, string])[] = [
    ['une scene sans la main', moment('m-doubler', null), 'm-doubler : un geste'],
    ['deux pas pour trois trades', moment('m-cases', null, [{ geste: main }, { geste: main }]), 'm-cases : un pas par trade'],
    ['une passe jugee', moment('m-passe', { type: 'choix', libre: false, options: [] }), 'm-passe : un choix libre'],
    ['une fiche a deux questions', moment('m-gagnant', fiche(2, 4)), 'm-gagnant : le plan'],
    ['une reponse de moins', moment('m-perdant', fiche(2, 3, 4)), 'm-perdant : le plan'],
  ]; // prettier-ignore
  it.each(gestes)('refuse %s', (_quoi, m, faute) => {
    const fautes = fautesDAvenirs(
      donnees(),
      moments().map((x) => (x.id === m.id ? m : x)),
    );
    expect(fautes).toHaveLength(1);
    expect(fautes[0]).toContain(faute);
  });
});

describe('les deux exercices de l app, sur cette scene', () => {
  it('les vingt avenirs sont ceux de l exercice, prix par prix', async () => {
    const exercice = await import('@/lib/pedagogie/vingt-avenirs');
    const { entree, stop, objectif } = exercice.PLAN;
    expect({ entree, stop, objectif }).toEqual(PLAN);
    const siens = exercice.vingtAvenirs().map((a) => a.points.map((p) => p.value));
    const miens = avenirsDe(PLAN);
    expect(miens).toHaveLength(siens.length);
    // The exercise starts at its first step or at the entry: compared from the end, where both stop.
    siens.forEach((s, i) => expect(miens[i]!.slice(-s.length)).toEqual(s));
    for (const f of miens) expect([PLAN.stop, PLAN.objectif]).toContain(f.at(-1));
  });
  it('les cent comptes sont ceux du simulateur, sous leur propre plus haut', () => {
    for (const [risquePct, double] of [
      [1, false],
      [1, true],
      [25, false],
    ] as const) {
      // prettier-ignore
      const foule = comptesDe(TIRAGE, risquePct, double);
      expect(foule).toHaveLength(100);
      const dimensionnement = double ? 'double-apres-perte' : 'fixe';
      foule.forEach((c, i) => {
        const t = simuler({ ...SYSTEME_IMAGINAIRE, risquePct, dimensionnement, graine: TIRAGE + i }); // prettier-ignore
        expect(c.mort < Infinity).toBe(t.ruine);
        expect(Math.min(...c.y)).toBe(0);
        if (!t.ruine) return;
        expect(c.y.at(-1)).toBe(1);
        // Its last run: only losses, and a win just before.
        expect(t.issues.slice(c.chute)).not.toContain(true);
        expect(c.chute === 0 || t.issues[c.chute - 1]).toBe(true);
      });
    }
  });
  it('doubler vide des comptes jusqu au risque le plus bas, la meme taille aucun', () => {
    const vides = (r: number, d: boolean) =>
      comptesDe(TIRAGE, r, d).filter((c) => c.mort < Infinity).length;
    expect([0.1, 1, 5].map((r) => vides(r, true))).toEqual([6, 32, 81]);
    expect([0.1, 1].map((r) => vides(r, false))).toEqual([0, 0]);
  });
  it('le survivant a double, gagne a la fin, et a frole le fond', () => {
    const foule = comptesDe(TIRAGE, 1, true);
    const c = survivantDe(foule)!;
    expect(c.mort).toBe(Infinity);
    expect(c.fin).toBeGreaterThan(100);
    expect(c.pire).toBeGreaterThan(0.7);
    const autres = foule.filter((x) => x.mort === Infinity && x.fin > 100 && x.y.at(-1)! < 0.2);
    expect(Math.max(...autres.map((x) => x.pire))).toBe(c.pire);
  });
  it('le risque monte pas a pas, entre les bornes du simulateur', () => {
    const tous = Array.from({ length: 101 }, (_, i) => risqueA(i));
    expect([tous[0], tous[100]]).toEqual([0.1, 25]);
    expect(tous.every((r, i) => i === 0 || r >= tous[i - 1]!)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// The stage itself, with the real clock, the real buttons and the real handles, on a screen of 390 by 844.

let [calme, jour, bas, grand] = [false, false, 560, false];
let horloge: Horloge;
let t = 0;
let a: Acteur;
let sur: HTMLElement;
let cles: (string | undefined)[];
let reponses: Record<string, unknown>;
const [dit, pret, suite, mesure] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
function monter(deja: Record<string, unknown> = {}, d: D = donnees()) {
  document.body.innerHTML = '<main><svg></svg><div id="sur"></div></main>';
  const svg = document.querySelector('svg')!;
  sur = document.querySelector('#sur')!;
  [t, cles, reponses] = [0, [], { ...deja }];
  horloge = creerHorloge(() => calme);
  const non = () => undefined;
  const kit: Kit = {
    svg, el: creerSvg, temps: horloge.temps, doux, aise, droit,
    vit: (ms, fn, r) => (cles.push(r?.cle), horloge.vit(ms, fn, r)),
    lieu: (v) => [v.clientX, v.clientY],
    large: () => grand, clair: () => jour, calme: () => calme,
    leger: () => 0, lis: () => 1000, attends: horloge.attends, oublie: horloge.oublie,
    cadre: () => ({ g: 22, d: 368, h: 92, b: bas, barre: 60 }),
    largeur: () => 390, hauteur: () => 844, reponses, donnees: d, graphique: () => null,
    etiquette: (x, g) => creerEtiquette(sur, x, g),
    poignee: (x, g, r) => creerPoignee(sur, svg, x, g, r, non),
    bouton: (x, r) => creerBouton(sur, x, r, non),
    courbe: creerCourbe, toile: () => () => null, couleurs: COULEURS, teinte: () => '#000',
    photo: (n, p) => creerPhoto(n, p, 390),
    dit, reserve: non, source: non, mesure, compte: non, chiffre: non, pret,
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
const entre = (jeu: string, ms = 2600, plus: { avant?: string | null; rang?: number } = {}) => {
  a.etat(`m-${jeu}`, { entree: true, avant: null, ...plus });
  passe(ms);
};
const bouton = (nom: string) =>
  sur.querySelector<HTMLButtonElement>(`button[aria-label="${nom}"]:not([hidden])`);
const cle = (nom: string, key: string, fois = 1) => {
  for (let i = 0; i < fois; i++)
    bouton(nom)?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
};
const vu = (texte: string) =>
  Math.max(
    ...[...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')]
      .filter((e) => e.textContent === texte)
      .map((e) => Number(e.style.opacity)),
  );
/** Lights seen on the stage, full or hollow, of the size of a light put away. */
const lumieres = () =>
  [...document.querySelectorAll('circle[stroke-width="2.4"]')]
    .filter(
      (c) => (c as SVGElement).style.display !== 'none' && Number(c.getAttribute('opacity')) > 0.5,
    ) // prettier-ignore
    .filter((c) => Number(c.getAttribute('r')) >= 7)
    .map((c) => (c.getAttribute('stroke-opacity') === '1' ? 'creuse' : 'pleine'));
const dernier = () => dit.mock.calls.at(-1)?.[0];
const ouvert = () => pret.mock.calls.at(-1)?.[0];
const traces = () =>
  [...document.querySelectorAll('path[stroke-width="1.7"]')].filter((p) => (p as SVGElement).style.display !== 'none').length; // prettier-ignore

beforeEach(() => {
  [calme, jour, bas, grand] = [false, false, 560, false];
  for (const f of [dit, pret, suite, mesure]) f.mockClear();
  monter();
});

describe('sur la scene', () => {
  it('ne part pas sur des donnees fausses', () => {
    expect(() => monter({}, { ...donnees(), ligne: '' })).toThrow('ligne : une phrase');
  });
  it('ne prend jamais un nom de l horloge aux mots de la carte', () => {
    for (const j of JEUX) entre(j);
    expect(cles.length).toBeGreaterThan(50);
    expect(cles.filter((k) => !k?.startsWith('avenirs-'))).toEqual([]);
  });
  it('suit le theme sans rien redessiner', () => {
    entre('terrain');
    const coeur = () => document.querySelector('svg')!.style.getPropertyValue('--av-coeur');
    const nuit = coeur();
    jour = true;
    passe(40);
    expect(coeur()).not.toBe(nuit);
  });

  it('la passe : l autre fin ne se montre qu apres sa reponse, et sa phrase apres l image', () => {
    entre('passe');
    expect([vu('nom interceptee'), vu('nom attrapee')]).toEqual([1, 0]);
    expect(a.etat('m-passe', { choix: 1 })).toBeGreaterThan(1000);
    passe(2600);
    expect(vu('nom attrapee')).toBe(1);
    expect(a.etat('m-passe', { choix: 0 })).toBe(0);
  });
  it('la passe retrouvee montre deja ses deux fins', () => {
    monter({ 'm-passe': 0 });
    entre('passe');
    expect(vu('nom attrapee')).toBe(1);
  });

  it.each([[220], [245], [280], [500]])(
    'sur une scene basse, aucun joueur ne tient dans les lettres d un nom : pied a %s',
    (b) => {
      bas = b;
      monter();
      const ronds = () =>
        [...document.querySelectorAll<SVGCircleElement>('svg circle')]
          .filter(
            (e) => Number(e.getAttribute('opacity') ?? 1) > 0.05 && e.style.display !== 'none',
          )
          .map((e) => [Number(e.getAttribute('cx')), Number(e.getAttribute('cy'))] as const);
      /** The men inside this name, `demi` px on each side of its middle. */
      const dedans = (nom: string, demi: number) => {
        const e = [...sur.querySelectorAll<HTMLElement>('span')].find((x) => x.textContent === `nom ${nom}`)!; // prettier-ignore
        const [, x, y] = /translate\(([\d.-]+)px, ([\d.-]+)px/.exec(e.style.transform)!;
        return ronds().filter(
          ([u, v]) => Math.abs(u - Number(x)) < demi && Math.abs(v - Number(y)) < 9,
        );
      };
      entre('terrain', 6000);
      expect(vu('nom enbut')).toBe(1);
      expect(dedans('enbut', 88)).toEqual([]);
      entre('passe', 5000);
      a.etat('m-passe', { choix: 1 });
      passe(4000);
      expect(vu('nom attrapee')).toBe(1);
      expect(dedans('attrapee', 28)).toEqual([]);
    },
  );

  it('le plan se joue trois fois, un appui a la fois', () => {
    entre('avenirs');
    expect(ouvert()).toBe(false);
    bouton('Jouer')!.click();
    passe(200);
    // Touched again while the price runs: nothing more starts.
    bouton('Jouer')!.click();
    passe(3500);
    expect(dit.mock.calls.map((c) => c[0])).toEqual(['au stop']);
    expect([traces(), vu('nom entree')]).toEqual([1, 1]);
    bouton('Jouer')!.click();
    passe(3500);
    // The second price would cross its name.
    expect(vu('nom entree')).toBe(0);
    expect(dernier()).toBe('a l objectif');
    expect(ouvert()).toBe(false);
    bouton('Jouer')!.click();
    passe(5200);
    expect(dernier()).toBe('les vingt');
    expect([ouvert(), traces(), reponses['vingt']]).toEqual([true, 20, 1]);
    expect(bouton('Jouer')).toBeNull();
  });
  it('les vingt avenirs l attendent quand il revient', () => {
    monter({ vingt: 1 });
    entre('avenirs');
    expect([dernier(), traces(), bouton('Jouer')]).toEqual(['les vingt', 20, null]);
    expect(pret).not.toHaveBeenCalledWith(false);
  });
  it('ce qu il a deja joue est encore la quand il revient en arriere', () => {
    entre('avenirs');
    bouton('Jouer')!.click();
    passe(600);
    // He leaves while the price still runs.
    entre('passe');
    dit.mockClear();
    entre('avenirs');
    expect([dernier(), traces(), ouvert()]).toEqual(['au stop', 1, false]);
    bouton('Jouer')!.click();
    passe(3500);
    expect(dernier()).toBe('a l objectif');
  });
  it('ne respire que la ou son doigt est attendu', () => {
    entre('terrain');
    expect(a.vivant).toBe(false);
    entre('avenirs');
    expect(a.vivant).toBe(true);
    entre('ecrit');
    expect(a.vivant).toBe(false);
  });

  it('tirer vers le bas monte le risque ; le bouton double', () => {
    entre('doubler');
    expect(ouvert()).toBe(false);
    expect(mesure).toHaveBeenLastCalledWith('?', 'chacun');
    // Nothing chosen yet: there is nothing to double.
    expect(a.avantSuite?.('m-doubler')).toBe(true);
    expect(suite).not.toHaveBeenCalled();
    entre('doubler');
    cle('nom risque', 'ArrowDown', 21);
    expect(reponses['risque']).toBe(1);
    passe(40);
    expect(bouton('nom risque')!.getAttribute('aria-valuetext')).toMatch(/^1\s% chacun$/);
    expect(dernier()).toBe('Aucun vide. 8 baisses');
    expect([ouvert(), suite.mock.calls.at(-1)?.[0]]).toEqual([true, 'Doubler']);
    expect(a.avantSuite?.('m-doubler')).toBe(true);
    expect([ouvert(), dernier(), reponses['double']]).toEqual([false, 'regarde', 1]);
    passe(2000);
    const enRoute = Number(mesure.mock.calls.at(-1)?.[0]);
    expect(enRoute).toBeGreaterThan(0);
    expect(enRoute).toBeLessThan(32);
    passe(3000);
    expect(mesure).toHaveBeenLastCalledWith('32', 'vides');
    expect([ouvert(), dernier(), suite.mock.calls.at(-1)?.[0]]).toEqual([true, 'la regle', null]);
    expect(a.avantSuite?.('m-doubler')).toBe(false);
    cle('nom risque', 'End');
    expect(mesure).toHaveBeenLastCalledWith('6', 'vides');
    expect(dernier()).toBe('0,1 % plancher');
  });
  it('tirer pendant la pluie la finit, sans fermer la suite', () => {
    entre('doubler');
    cle('nom risque', 'ArrowDown', 21);
    a.avantSuite?.('m-doubler');
    passe(1000);
    cle('nom risque', 'ArrowDown', 6);
    const n = mesure.mock.calls.at(-1)?.[0];
    passe(4500);
    expect(mesure.mock.calls.at(-1)?.[0]).toBe(n);
    expect([ouvert(), dernier()]).toEqual([true, `${String(reponses['risque']).replace('.', ',')} % encore`]); // prettier-ignore
  });
  it('un gros risque vide des comptes meme sans doubler', () => {
    entre('doubler');
    cle('nom risque', 'Home');
    expect(reponses['risque']).toBe(25);
    expect(dernier()).toMatch(/^\d+ vides$/);
  });
  it('son risque et sa regle l attendent quand il revient', () => {
    monter({ risque: 2, double: 1 });
    entre('doubler');
    expect(mesure).toHaveBeenLastCalledWith('54', 'vides');
    expect(a.avantSuite?.('m-doubler')).toBe(false);
    monter({ risque: 2 });
    entre('doubler');
    expect(mesure).toHaveBeenLastCalledWith('2 %', 'chacun');
    expect(a.avantSuite?.('m-doubler')).toBe(true);
  });

  it('un trade : la mauvaise colonne revient, la bonne reste ; sa premiere idee est gardee', () => {
    entre('cases');
    expect(ouvert()).toBe(false);
    bouton('Mal, perdu')!.click();
    expect(dernier()).toBe('l autre ligne');
    expect(reponses['tri-1']).toBeUndefined();
    cle('Lumiere', 'ArrowLeft');
    expect([dernier(), reponses['tri-1'], ouvert()]).toEqual(['non 1', 0, false]);
    // While it comes back, nothing answers.
    cle('Lumiere', 'ArrowRight');
    expect(dernier()).toBe('non 1');
    passe(2000);
    cle('Lumiere', 'ArrowRight');
    expect([dernier(), reponses['tri-1'], reponses['ranges'], ouvert()]).toEqual(['oui 1', 0, 1, true]); // prettier-ignore
    passe(1500);
    expect(lumieres()).toEqual(['pleine']);
    expect(vu('b')).toBe(1);
    expect(bouton('Lumiere')).toBeNull();
  });
  it('le doigt touche une case autant qu il glisse ; le troisieme trade est creux', () => {
    monter({ ranges: 2 });
    entre('cases', 1200, { rang: 2, avant: 'm-cases' });
    expect(lumieres()).toEqual(['creuse', 'pleine', 'pleine']);
    bouton('Mal, gagne')!.click();
    passe(2400);
    expect(lumieres().sort()).toEqual(['creuse', 'pleine', 'pleine']);
    expect(['a', 'b', 'c', 'd'].map((x) => vu(x) > 0.5)).toEqual([true, true, true, true]);
    expect(reponses['ranges']).toBe(3);
  });
  it('celui qui a double et gagne vient a sa main, meme en mouvement reduit', () => {
    calme = true;
    monter({ risque: 1, double: 1 });
    entre('doubler', 200);
    a.etat('m-cases', { entree: true, avant: 'm-doubler', rang: 0 });
    passe(600);
    // Still to be looked at.
    expect(bouton('Lumiere')).toBeNull();
    expect(vu('nom haut')).toBe(1);
    passe(1500);
    expect(bouton('Lumiere')).not.toBeNull();
    cle('Lumiere', 'ArrowLeft');
    passe(500);
    cle('Lumiere', 'ArrowRight');
    expect(dernier()).toBe('non 1');
    passe(1000);
    cle('Lumiere', 'ArrowRight');
    expect(dernier()).toBe('oui 1');
  });
  it('un trade deja range l est encore quand il revient', () => {
    monter({ ranges: 1 });
    entre('cases', 1200, { rang: 0, avant: 'm-gagnant' });
    expect([dernier(), lumieres(), bouton('Lumiere')]).toEqual(['oui 1', ['pleine'], null]);
    expect(pret).not.toHaveBeenCalledWith(false);
  });
});

describe('ses deux trades', () => {
  const repondre = (jeu: string, r: (number | null)[]) => {
    reponses[`m-${jeu}`] = r;
    const champ = r.findLastIndex((x) => x !== null);
    a.etat(`m-${jeu}`, { champ, valeur: r[champ]!, tout: r });
    passe(700);
  };
  const juge = (jeu: string) => a.juge?.(`m-${jeu}`, reponses[`m-${jeu}`] as number[]);

  it('trois reponses, puis sa case', () => {
    entre('gagnant', 1200);
    expect([dernier(), lumieres(), bouton('Lumiere')]).toEqual(['debut', ['pleine'], null]);
    repondre('gagnant', [1, null, null]);
    expect([dernier(), lumieres()]).toEqual(['creuse', ['creuse']]);
    repondre('gagnant', [0, null, null]);
    expect([dernier(), lumieres()]).toEqual(['pleine', ['pleine']]);
    repondre('gagnant', [0, 0, null]);
    expect([dernier(), bouton('Lumiere')]).toEqual(['derniere', null]);
    repondre('gagnant', [0, 0, 0]);
    expect(juge('gagnant')).toEqual({ bon: false, dit: 'et la case' });
    expect(bouton('Lumiere')).not.toBeNull();
    expect(a.juge?.('m-cases', [])).toBeNull();
  });

  const cas: readonly (readonly [string, number[], string, string])[] = [
    ['gagnant', [0, 0, 0], 'Mal, gagne', 'tenu'],
    ['gagnant', [0, 0, 0], 'Bien, gagne', 'gagne bien'],
    ['gagnant', [1, 0, 0], 'Bien, gagne', 'sans plan, gagne'],
    ['gagnant', [1, 0, 0], 'Mal, gagne', 'gagne mal'],
    ['perdant', [1, 0, 0], 'Bien, perdu', 'sans plan, perdu'],
    ['perdant', [0, 1, 0], 'Bien, perdu', 'un autre'],
    ['perdant', [0, 0, 1], 'Bien, perdu', 'change'],
    ['perdant', [0, 0, 1], 'Mal, perdu', 'perdu mal'],
    ['perdant', [0, 0, 0], 'Bien, perdu', 'perdu bien'],
  ];
  it.each(cas)('%s %j, %s : %s', (jeu, r, ou, attendu) => {
    entre(jeu, 1000);
    repondre(jeu, r);
    pret.mockClear();
    bouton(ou)!.click();
    expect(dernier()).toBe(attendu);
    const bon = /gagne (bien|mal)|perdu (bien|mal)/.test(attendu);
    expect(ouvert()).toBe(bon ? true : undefined);
    expect(juge(jeu)).toEqual(
      bon ? { bon: true, dit: attendu } : { bon: false, dit: 'et la case' },
    );
    passe(2200);
    expect(bouton('Lumiere') === null).toBe(bon);
  });

  it('changer une reponse retire la case ; redire la meme la laisse', () => {
    monter({ 'm-gagnant': [1, 2, 0], 'case-gagnant': 1 });
    entre('gagnant', 1000);
    expect([juge('gagnant'), lumieres()]).toEqual([{ bon: true, dit: 'gagne mal' }, ['creuse']]);
    a.etat('m-gagnant', { champ: 0, valeur: 1, tout: [1, 2, 0] });
    expect(juge('gagnant')?.bon).toBe(true);
    repondre('gagnant', [0, 2, 0]);
    expect([juge('gagnant'), bouton('Lumiere') !== null]).toEqual([{ bon: false, dit: 'et la case' }, true]); // prettier-ignore
  });
  it('dit que deux reponses viennent d ailleurs, seulement quand c est vrai', () => {
    monter({ 'm-perdant': [0, 0, null] });
    entre('perdant', 1000, { avant: 'm-gagnant' });
    expect(dernier()).toBe('venues');
    monter({ 'm-perdant': [0, 0, null] });
    entre('perdant', 1000);
    expect(dernier()).toBe('derniere');
    monter();
    entre('perdant', 1000, { avant: 'm-gagnant' });
    repondre('perdant', [0, 0, null]);
    expect(dernier()).toBe('derniere');
  });
  it('ses deux lumieres restent jusqu au bout, avec ce que vaut leur case', () => {
    monter({ 'm-gagnant': [1, 2, 0], 'case-gagnant': 1, 'm-perdant': [0, 0, 0], 'case-perdant': 0 }); // prettier-ignore
    entre('ecrit');
    expect(lumieres().sort()).toEqual(['creuse', 'pleine']);
    expect(['a', 'b', 'c', 'd'].map((x) => vu(x) > 0.5)).toEqual([false, true, true, false]);
    entre('retours');
    expect(lumieres().sort()).toEqual(['creuse', 'pleine']);
    expect([vu('la'), vu('trois'), vu('b')]).toEqual([1, 1, 0]);
  });
  it('a la fin, sur une scene debout, aujourd hui est au-dessus des trois retours ; sur une scene basse, a cote', () => {
    const nomA = (texte: string) =>
      [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')]
        .find((e) => e.textContent === texte)!
        .style.transform.match(/-?[\d.]+/g)!
        .map(Number);
    entre('retours');
    const [la, un, deux, trois] = ['la', 'un', 'deux', 'trois'].map(nomA) as number[][];
    expect(la![0]).toBeCloseTo(195, 0);
    expect([un![1], deux![1], trois![1]].every((y) => y! > la![1]! + 60)).toBe(true);
    expect([un![0]! < deux![0]!, deux![0]! < trois![0]!, trois![0]! < 368]).toEqual([true, true, true]); // prettier-ignore
    /** The three grids to come, four cases each: none lies on its neighbour, none leaves the image. */
    const aVenir = () => {
      const cases = [...document.querySelectorAll('rect[stroke-dasharray]')].map((e) => ['x', 'y', 'width', 'height'].map((k) => Number(e.getAttribute(k)))); // prettier-ignore
      return [0, 4, 8].map((k) => {
        const la = cases.slice(k, k + 4) as [number, number, number, number][];
        return [Math.min(...la.map((c) => c[0])), Math.max(...la.map((c) => c[0] + c[2])), Math.max(...la.map((c) => c[1] + c[3]))] as const; // prettier-ignore
      });
    };
    const separees = () => {
      const g = aVenir();
      expect(g[0]![0]).toBeGreaterThanOrEqual(21.5);
      expect(g[2]![1]).toBeLessThanOrEqual(368.5);
      expect([g[1]![0] - g[0]![1] >= 10, g[2]![0] - g[1]![1] >= 10]).toEqual([true, true]);
      expect(Math.max(...g.map((x) => x[2]))).toBeLessThan(bas);
    };
    separees();
    // Letters twice as large leave this much: the names, wider than their grids, keep apart.
    bas = 224;
    passe(100);
    separees();
    const serres = ['la', 'un', 'deux', 'trois'].map(nomA) as number[][];
    for (const i of [1, 2, 3]) expect(serres[i]![0]! - serres[i - 1]![0]!).toBeGreaterThan(62);
    bas = 300;
    passe(100);
    const rang = ['la', 'un', 'deux', 'trois'].map(nomA) as number[][];
    expect(rang[0]![0]).toBeLessThan(120);
    expect(rang[3]![1]).toBeLessThan(300);
  });
  it('sur un ordinateur, le nom de la ligne haute est sur la ligne de la note, et sa ligne juste dessous', () => {
    const nomA = (texte: string) =>
      Number(
        [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')]
          .find((e) => e.textContent === texte && Number(e.style.opacity) > 0.5)!
          .style.transform.match(/-?[\d.]+/g)![1],
      );
    const lignes = () =>
      [...document.querySelectorAll('path')]
        .map((p) => /^M[\d.]+ (-?[\d.]+)L368 \1$/.exec(p.getAttribute('d') ?? '')?.[1])
        .filter((y) => y !== undefined)
        .map(Number);
    for (const [jeu, nom] of [['avenirs', 'nom objectif'], ['doubler', 'nom haut']] as const) {
      grand = true;
      monter({ vingt: 1, risque: 1 });
      entre(jeu, 3000);
      // The sheet lays the note there: 26 over the head of the image.
      expect(nomA(nom)).toBeCloseTo(92 - 26, 0);
      expect(Math.min(...lignes()) - nomA(nom)).toBeCloseTo(15, 0);
      grand = false;
      passe(100);
      expect(nomA(nom)).toBeGreaterThan(92);
    }
  }); // prettier-ignore
  it('une lumiere en route ne laisse aucune case repondre sous elle', () => {
    monter({ 'm-gagnant': [1, 2, 0] });
    entre('gagnant', 1500);
    const cases = () => [...sur.querySelectorAll<HTMLElement>('button[data-genre="zone"]:not([hidden])')].length; // prettier-ignore
    expect(cases()).toBeGreaterThan(0);
    // Put in the wrong case, it comes back by itself: until it stands in the middle, nothing else answers.
    const la = [...sur.querySelectorAll<HTMLButtonElement>('button[data-genre="zone"]:not([hidden])')][0]!; // prettier-ignore
    la.click();
    const suivies: [boolean, number][] = [];
    for (let i = 0; i < 90; i++) {
      passe(40);
      const poignee = [...sur.querySelectorAll<HTMLElement>('[role=slider]')].find((e) => e.dataset['genre'] === 'rond'); // prettier-ignore
      suivies.push([cases() > 0, Math.abs(Number(poignee?.getAttribute('aria-valuenow') ?? 0))]);
    }
    expect(suivies.some(([libre]) => !libre)).toBe(true);
    expect(suivies.at(-1)![0]).toBe(true);
    expect(suivies.some(([libre, x]) => libre && x > 0.4)).toBe(false);
  });
  it('sur une scene basse, la ligne du resultat reste seule', () => {
    bas = 230;
    entre('perdant', 1200);
    expect([vu('perdu') > 0.5, vu('gagne') < 0.1]).toEqual([true, true]);
    bas = 560;
    passe(800);
    expect([vu('perdu') > 0.5, vu('gagne') > 0.5]).toEqual([true, true]);
  });
});
