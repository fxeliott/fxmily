// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Moment } from '@/lib/pedagogie/scene';

import { fautesDeRiviere, JEUX } from '@/lib/pedagogie/scene-juges/riviere';
import { aise, creerHorloge, doux, droit, type Horloge } from '../horloge';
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
import { acteur as faire } from './riviere';

/** A night with its own words: none of them is a word of the course. */
const donnees = () => ({
  marche: Array.from({ length: 24 }, (_, i) => `${100 + i},${120 + i},${80 + i},${110 + i}`).join(' '), // prettier-ignore
  lampes: ['L1', 'L2', 'L3', 'L4', 'L5'].map((nom) => ({ nom, dit: `${nom} part.` })),
  eteint: 'Tout noir.',
  lance: { hasard: 'Au hasard.', cote: 'Pas ici.', vu: 'Vu.' },
  cartes: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
    nom: `C${i}`,
    dit: `carte ${i}`,
    ...([1, 3, 6].includes(i) ? { bonne: true } : {}),
  })),
  trois: 'Les trois.',
  lecture: { prix: ['p0', 'p1', 'p2', 'p3'], indice: ['i0', 'i1', 'i2', 'i3'], conviction: ['c0', 'c1', 'c2'] }, // prettier-ignore
  aide: { mots: 'aide mots', montre: 'aide montre', rien: 'aide rien', note: 'aide note' },
  noms: { riviere: 'nr', poisson: 'np', pecheur: 'nc', premier: 'n1', second: 'n2', marche: 'nm', regard: 'ng' }, // prettier-ignore
  gestes: { eteindre: 'Eteins', eau: 'Eau', rond: 'Rond', marche: 'Montre' },
  etats: Object.fromEntries(
    JEUX.map((j) => [
      `m-${j}`,
      j === 'part' ? { joue: j, part: ['poisson', 'riviere', 'pecheur', 'reste'] } : { joue: j },
    ]),
  ),
});
type D = Record<string, unknown>;
const option = (juste: boolean) => ({ si: null, texte: 'x', dessin: null, retour: 'y', juste });
const champ = (n: number) => ({ question: 'q', options: Array(n).fill('o'), deja: null });
/** The gestures those moments carry in a card. */
const moments = (): Moment[] =>
  JEUX.map((j) => ({
    id: `m-${j}`,
    geste:
      j === 'part'
        ? { type: 'choix', libre: false, options: [false, false, false, true].map(option) }
        : j === 'copie'
          ? { type: 'choix', libre: false, options: [false, true].map(option) }
          : j === 'lit'
            ? { type: 'fiche', champs: [4, 4, 3].map(champ), phrase: null }
            : ['eteint', 'lance', 'trois'].includes(j)
              ? { type: 'scene', mesure: false, consigne: 'c' }
              : null,
  })) as unknown as Moment[];

describe('la nuit au bord de l eau, jugee avant d etre jouee', () => {
  it('accepte une nuit entiere, et les gestes qui vont avec', () => {
    expect(fautesDeRiviere(donnees())).toEqual([]);
    expect(fautesDeRiviere(donnees(), moments())).toEqual([]);
  });

  /** One fault set in it at a time, and the name it must be refused by. */
  const refus: readonly (readonly [string, (d: D) => void, string])[] = [
    ['trop peu de bougies', (d) => (d['marche'] = '1,2,0,1 1,2,0,1'), 'marche :'],
    ['une bougie dont le corps sort', (d) => (d['marche'] = `${d['marche'] as string} 10,11,9,14`), 'marche :'], // prettier-ignore
    ['une bougie illisible', (d) => (d['marche'] = `${d['marche'] as string} 10,11,9`), 'marche :'],
    ['une lampe de moins', (d) => (d['lampes'] as D[]).pop(), 'lampes : 5'],
    ['une lampe muette', (d) => ((d['lampes'] as D[])[2]!['dit'] = ''), 'lampes : 5'],
    ['un nom trop long', (d) => ((d['cartes'] as D[])[0]!['nom'] = 'x'.repeat(25)), 'cartes : 8'],
    ['une balise', (d) => ((d['cartes'] as D[])[0]!['dit'] = 'a <b>b</b>'), 'cartes : 8'],
    ['quatre bonnes cartes', (d) => ((d['cartes'] as D[])[0]!['bonne'] = true), 'cartes : 3 bonnes'], // prettier-ignore
    ['une phrase de 26 mots', (d) => (d['trois'] = Array(26).fill('mot').join(' ')), 'trois :'],
    ['un lancer sans mots', (d) => delete (d['lance'] as D)['cote'], 'lance cote'],
    ['une aide absente', (d) => delete (d['aide'] as D)['mots'], 'aide mots'],
    ['un mot de lecture en moins', (d) => ((d['lecture'] as D)['indice'] = ['a', 'b']), 'lecture indice : 4'], // prettier-ignore
    ['un nom absent', (d) => delete (d['noms'] as D)['regard'], 'nom regard'],
    ['un geste sans nom', (d) => ((d['gestes'] as D)['rond'] = ' '), 'geste rond'],
    ['aucun etat', (d) => delete d['etats'], 'etats : joue'],
    ['un jeu inconnu', (d) => ((d['etats'] as D)['m-copie'] = { joue: 'danse' }), 'etats : joue'],
    ['deux fois le meme jeu', (d) => ((d['etats'] as D)['m-lance'] = { joue: 'eteint' }), 'etats : chaque jeu une fois'], // prettier-ignore
    ['deux reponses qui restent', (d) => ((d['etats'] as D)['m-part'] = { joue: 'part', part: ['reste', 'riviere', 'pecheur', 'reste'] }), 'etat m-part : part'], // prettier-ignore
    ['une part inconnue', (d) => ((d['etats'] as D)['m-part'] = { joue: 'part', part: ['lac', 'riviere', 'pecheur', 'reste'] }), 'etat m-part : part'], // prettier-ignore
  ];
  it.each(refus)('refuse %s', (_quoi, casser, faute) => {
    const d = donnees();
    casser(d);
    const fautes = fautesDeRiviere(d);
    expect(fautes).toHaveLength(1);
    expect(fautes[0]).toContain(faute);
  });

  it('refuse une image qui ne suivrait plus les reponses de la carte', () => {
    const change = (jeu: string, geste: unknown) => {
      const m = moments();
      m[JEUX.findIndex((j) => j === jeu)] = { id: `m-${jeu}`, geste } as unknown as Moment;
      return fautesDeRiviere(donnees(), m);
    };
    const choix = (...justes: boolean[]) => ({ type: 'choix', libre: false, options: justes.map(option) }); // prettier-ignore
    expect(change('part', choix(true, false, false, false))).toEqual([expect.stringContaining('m-part : une part')]); // prettier-ignore
    expect(change('part', choix(false, true))).toHaveLength(1);
    expect(change('copie', choix(true, false))).toEqual([expect.stringContaining('la seconde')]);
    expect(change('lit', { type: 'fiche', champs: [4, 3, 4].map(champ), phrase: null })).toHaveLength(1); // prettier-ignore
    expect(change('trois', null)).toEqual([expect.stringContaining('un geste sur la scene')]);
  });
});

// ---------------------------------------------------------------------------------------------
// The stage itself, with the real clock and the real buttons of the engine, on a screen of 390 by 844.

let calme = false;
/** The foot of the image ; and what the canvas has been asked, when a trial looks at it. */
let bas = 592;
let page: CanvasRenderingContext2D | null = null;
let horloge: Horloge;
let t = 0;
let a: Acteur;
let sur: HTMLElement;
let reponses: Record<string, unknown>;
const [dit, pret, source] = [vi.fn<(x: string) => void>(), vi.fn<(x: boolean) => void>(), vi.fn<(x: string | null) => void>()]; // prettier-ignore
function monter(d: D = donnees(), deja: Record<string, unknown> = {}) {
  document.body.innerHTML = '<main><svg></svg><div id="sur"></div></main>';
  const svg = document.querySelector('svg')!;
  sur = document.querySelector('#sur')!;
  t = 0;
  reponses = { ...deja };
  horloge = creerHorloge(() => calme);
  const non = () => undefined;
  const kit: Kit = {
    svg, el: creerSvg, vit: horloge.vit, temps: horloge.temps, doux, aise, droit,
    large: () => false, clair: () => false, calme: () => calme,
    leger: () => 0, lis: () => 1000, attends: horloge.attends, oublie: horloge.oublie,
    cadre: () => ({ g: 22, d: 368, h: 92, b: bas, barre: 60 }),
    largeur: () => 390, hauteur: () => 844, lieu: (v) => [v.clientX, v.clientY], reponses, donnees: d, graphique: () => null,
    etiquette: (x, g) => creerEtiquette(sur, x, g),
    poignee: (x, g, r) => creerPoignee(sur, svg, x, g, r, non),
    bouton: (x, r) => creerBouton(sur, x, r, non),
    courbe: creerCourbe, toile: () => () => page, couleurs: COULEURS, teinte: () => '#000',
    photo: (n, p) => creerPhoto(n, p, 390),
    dit, reserve: non, source, mesure: non, compte: non, chiffre: non, pret,
    garde: (k, v) => void (reponses[k] = v), suite: non,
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
const entre = (jeu: string, juste = false, ms = 1500) => {
  a.etat(`m-${jeu}`, { entree: true, avant: null, juste });
  passe(ms);
};
const bouton = (nom: string) =>
  [...sur.querySelectorAll<HTMLButtonElement>('button:not([hidden])')].find((e) =>
    (e.getAttribute('aria-label') ?? e.textContent ?? '').includes(nom),
  );
/** Laid somewhere on the stage, the finger touches it there. */
const touche = (nom: string, x?: number, y?: number) => {
  const e = bouton(nom);
  if (!e) throw new Error(`rien ne s appelle ${nom}`);
  e.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: x === undefined ? 0 : 1, clientX: x ?? 0, clientY: y ?? 0 })); // prettier-ignore
};
const etiquette = (texte: string) =>
  [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')].find((e) => e.textContent === texte); // prettier-ignore
const vue = (texte: string) => Number(etiquette(texte)?.style.opacity ?? 0);
const dernierDit = () => dit.mock.lastCall?.[0];

beforeEach(() => {
  [calme, bas, page] = [false, 592, null];
  for (const f of [dit, pret, source]) f.mockClear();
  monter();
});

describe('les cinq lampes', () => {
  it('ne donne rien a toucher a l ouverture', () => {
    entre('allume', false, 4000);
    expect(sur.querySelectorAll('button:not([hidden])')).toHaveLength(0);
  });
  it('s eteignent une a une, disent ce qui part, et la suite attend la derniere', () => {
    entre('eteint');
    expect(pret).toHaveBeenLastCalledWith(false);
    for (const nom of ['L1', 'L2', 'L4', 'L5']) {
      touche(nom);
      expect(dernierDit()).toBe(`${nom} part.`);
      expect(bouton(nom)?.getAttribute('aria-disabled')).toBe('true');
      passe(2000);
    }
    expect(pret).toHaveBeenCalledTimes(1);
    expect(reponses['noir']).toBeUndefined();
    touche('L3');
    expect(pret).toHaveBeenLastCalledWith(true);
    passe(2300);
    expect(dernierDit()).toBe('L3 part.');
    passe(500);
    expect(dernierDit()).toBe('Tout noir.');
    expect(reponses['noir']).toBe(1);
  });
  it('en mouvement reduit, ce que dit la derniere se lit quand meme', () => {
    calme = true;
    monter();
    entre('eteint', false, 100);
    for (const nom of ['L1', 'L2', 'L3', 'L4', 'L5']) touche(nom);
    passe(2000);
    expect(dernierDit()).toBe('L5 part.');
    passe(800);
    expect(dernierDit()).toBe('Tout noir.');
  });
  it('restent eteintes quand il revient', () => {
    monter(donnees(), { noir: 1 });
    entre('eteint');
    expect(bouton('L1')?.getAttribute('aria-disabled')).toBe('true');
    expect(dernierDit()).toBe('Tout noir.');
    expect(pret).not.toHaveBeenCalled();
  });
});

describe('la ligne qu il lance', () => {
  /** On this screen: the water from 292 to 592, the ring in the middle of it, at 126. */
  const ROND = [126, 440] as const;
  it('au hasard d abord, a cote ensuite, la ou l eau bouge enfin', () => {
    entre('lance');
    expect(bouton('Rond')).toBeUndefined();
    touche('Eau', 300, 500);
    passe(800);
    expect(dernierDit()).toBe('Au hasard.');
    passe(2400);
    expect(bouton('Rond')).toBeDefined();
    touche('Eau', 320, 400);
    passe(800);
    expect(dernierDit()).toBe('Pas ici.');
    expect(reponses['hasard']).toBeUndefined();
    touche('Eau', ROND[0] + 20, ROND[1] + 10);
    passe(1000);
    expect(dernierDit()).toBe('Vu.');
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(reponses['hasard']).toBe(2);
  });
  it('au meme endroit, avant que l eau bouge, c est encore au hasard', () => {
    entre('lance');
    touche('Eau', ...ROND);
    passe(800);
    expect(dernierDit()).toBe('Au hasard.');
    expect(pret).toHaveBeenLastCalledWith(false);
  });
  it('juste au-dessus de ce qui bouge, c est encore a cote', () => {
    entre('lance', false, 5000);
    touche('Eau', ROND[0], 340);
    passe(800);
    expect(dernierDit()).toBe('Pas ici.');
  });
  it('qui attend et regarde n a aucun lancer perdu', () => {
    entre('lance', false, 5000);
    touche('Rond');
    passe(1000);
    expect(reponses['hasard']).toBe(0);
  });
  it('reste dans l eau : le lancer d avant ne la reprend pas', () => {
    entre('lance', false, 5000);
    touche('Eau', 320, 400);
    passe(1500);
    touche('Rond');
    passe(3000);
    const [x, y] = a.foyer!();
    expect(x).toBeCloseTo(22 + 346 * 0.3, 0);
    expect(y).toBeCloseTo(102 + 490 * 0.7, 0);
  });
  it('en mouvement reduit, l eau bouge tout de suite', () => {
    calme = true;
    monter();
    entre('lance', false, 100);
    expect(bouton('Rond')).toBeDefined();
  });
});

describe('ce qui part, ce qui reste', () => {
  it.each([
    [0, 'np', 'nr'],
    [1, 'nr', 'nc'],
    [2, 'nc', 'nr'],
  ])('la reponse %i emporte %s et laisse %s', (choix, part, reste) => {
    entre('part', false, 2500);
    expect([vue(part), vue(reste)]).toEqual([1, 1]);
    expect(a.etat('m-part', { choix, juste: false })).toBeGreaterThan(500);
    passe(1500);
    expect(vue(part)).toBe(0);
    expect(vue(reste)).toBe(1);
  });
  it('la juste emporte tout ce qui se prend, et le retour le montre', () => {
    entre('part', false, 2500);
    a.etat('m-part', { choix: 3, juste: true });
    passe(1500);
    expect(['np', 'nr', 'nc'].map(vue)).toEqual([0, 0, 0]);
    entre('part', true, 2500);
    expect(['np', 'nr', 'nc'].map(vue)).toEqual([0, 0, 0]);
  });
  it('la lampe eteinte, le premier s efface et pas le second', () => {
    entre('copie', false, 2500);
    expect([vue('L3'), vue('n1'), vue('n2')]).toEqual([1, 1, 1]);
    a.etat('m-copie', { choix: 0, juste: false });
    passe(2000);
    expect(vue('L3')).toBeCloseTo(0.34);
    expect(vue('n1')).toBeCloseTo(0.35);
    expect(vue('n2')).toBe(1);
  });
});

describe('les huit cartes', () => {
  it('trois bonnes ouvrent la suite ; ses trois premieres sont gardees, erreurs comprises', () => {
    entre('trois');
    touche('C0');
    expect(dernierDit()).toBe('carte 0');
    expect(bouton('C0')?.getAttribute('aria-disabled')).toBe('true');
    touche('C1');
    expect(bouton('C1')?.getAttribute('aria-pressed')).toBe('true');
    touche('C1');
    touche('C6');
    passe(3000);
    expect(pret).toHaveBeenLastCalledWith(false);
    touche('C3');
    passe(3200);
    expect(dernierDit()).toBe('Les trois.');
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(reponses).toEqual({ cartes: [0, 1, 6], essais: 4 });
    expect(['C1', 'C3', 'C6'].every((c) => bouton(c))).toBe(true);
    expect(['C0', 'C2', 'C4', 'C5', 'C7'].some((c) => bouton(c))).toBe(false);
  });
  it('ses trois cartes sont la quand il revient', () => {
    monter(donnees(), { essais: 5 });
    entre('trois', false, 2500);
    expect(['C1', 'C3', 'C6'].map((c) => bouton(c)?.getAttribute('aria-pressed'))).toEqual(Array(3).fill('true')); // prettier-ignore
    expect(bouton('C0')).toBeUndefined();
    expect(pret).not.toHaveBeenCalled();
  });
});

describe('le marche qu il lit seul', () => {
  const repond = (n: number, tout: (number | null)[]) => {
    reponses['m-lit'] = tout;
    a.etat('m-lit', { champ: n, valeur: tout[n]!, tout });
    passe(600);
  };
  it('ses mots s ecrivent sur l eau, chaque mot inconnu est dit avant d etre demande', () => {
    entre('lit', false, 3500);
    expect(source).not.toHaveBeenCalled();
    repond(0, [2, null, null]);
    expect(source).toHaveBeenLastCalledWith('aide mots');
    expect(vue('p2')).toBe(1);
    repond(1, [2, 1, null]);
    repond(2, [2, 1, 0]);
    expect(vue('i1, c0')).toBe(1);
  });
  it('un fait se montre sur le graphique, jamais « rien de precis »', () => {
    entre('lit', false, 3500);
    expect(bouton('Montre')).toBeUndefined();
    repond(1, [2, 0, null]);
    expect(source).toHaveBeenLastCalledWith('aide montre');
    // The market goes from 29 to 340 ; its first candle, then beyond its last one.
    touche('Montre', 30, 300);
    expect(reponses['ou']).toBe(0);
    touche('Montre', 367, 300);
    expect(reponses['ou']).toBe(23);
    expect(source).toHaveBeenLastCalledWith('aide note');
    repond(1, [2, 3, null]);
    expect(source).toHaveBeenLastCalledWith('aide rien');
    expect(bouton('Montre')).toBeUndefined();
    expect(reponses['ou']).toBe(-1);
  });
  it('un regard revient a la fin, et rien ne se touche plus', () => {
    monter(donnees(), { ou: 0, 'm-lit': [2, 0, 0] });
    entre('regard', false, 4000);
    expect(vue('ng')).toBe(1);
    expect(sur.querySelectorAll('button:not([hidden])')).toHaveLength(0);
  });
});

it('se tait sur un moment qui n est pas a lui', () => {
  expect(a.etat('ailleurs', { entree: true })).toBeUndefined();
  expect(sur.querySelectorAll('button:not([hidden])')).toHaveLength(0);
});
it('ne part pas sur des donnees refusees', () => {
  const d = donnees() as D;
  delete d['eteint'];
  expect(() => monter(d)).toThrow('riviere : eteint');
});

it.each([236, 300, 420])(
  'sur une scene basse (%s), les cinq lampes se touchent sans se couvrir',
  (pied) => {
    bas = pied;
    // As wide as real names: short ones never meet.
    const d = donnees();
    const longs = ['Les abeilles', 'Le rucher', 'Maurice', 'Les essaims', 'Les saisons'];
    (d['lampes'] as { nom: string }[]).forEach((x, k) => (x.nom = longs[k]!));
    monter(d);
    entre('eteint');
    const boites = [...sur.querySelectorAll<HTMLElement>('button[data-genre="zone"]:not([hidden])')].map((e) => {
    const [x, y] = e.style.transform.match(/-?[\d.]+/g)!.map(Number) as [number, number];
    const [l, h] = [parseFloat(e.style.width), parseFloat(e.style.height)];
    return { g: x - l / 2, d: x + l / 2, h: y - h / 2, b: y + h / 2 };
  }); // prettier-ignore
    expect(boites).toHaveLength(5);
    boites.forEach((p, i) => {
      expect(p.b - p.h).toBeGreaterThanOrEqual(44);
      for (const q of boites.slice(i + 1))
      expect(p.g < q.d - 2.5 && q.g < p.d - 2.5 && p.h < q.b - 2.5 && q.h < p.b - 2.5).toBe(false); // prettier-ignore
    });
  },
);
it('ce que personne ne peut prendre vient au milieu, et y reste pour qui revient', () => {
  const points: number[] = [];
  const rien = { addColorStop: () => undefined };
  page = new Proxy({} as CanvasRenderingContext2D, {
    get: (_, k) => (...v: unknown[]) => {
      if (k === 'arc' && Number(v[2]) === 5.2) points.push(Number(v[0]));
      return String(k).startsWith('create') ? rien : undefined;
    },
    set: () => true,
  }); // prettier-ignore
  monter();
  entre('part');
  expect(points.at(-1)).toBeCloseTo(22 + 346 * 0.3, 0);
  a.etat('m-part', { choix: 3, juste: true });
  passe(1600);
  expect(points.at(-1)).toBeCloseTo(195, 0);
  entre('copie');
  entre('part', true);
  expect(points.at(-1)).toBeCloseTo(195, 0);
});
