import { describe, expect, it } from 'vitest';

import { lireCarte } from './lecon/schema';
import { carteDEssai } from './scene.test-aide';
import {
  enMots,
  estFait,
  gestesDe,
  lire,
  lireScene,
  motsDuMoment,
  ouvrirFiche,
  pasVoisin,
  relireEtat,
  tient,
  trierReponses,
  valeurDe,
  vueDe,
  vuesDe,
  VU,
  type Geste,
} from './scene';

// What a moment can hold beyond one gesture: steps, a true number, a trace that comes filled, names kept by the actor.
// Fictitious card and words, a gardener: no word of a real card.
const SCENE = `::: scene acteur=essai\nCinq lampes, une par rang.\n@gardes {"cru": [0, 5], "mot": null}\n:::`;
const m = (id: string, ...l: string[]) => `::: moment id=${id}\n${l.join('\n')}\n:::`;
const QUESTION = '::: question-libre id=ta-regle\nQuelle règle gardes-tu ?\n:::';
const SERIE = [
  '@sur Une question à la fois',
  '@enchaine',
  '@pas sait',
  '# Combien arroses-tu ?',
  '@touche Je sais',
  '@touche Je bloque',
  '@pas litres [sait 1]',
  '# Combien de litres ?',
  '@touche Un',
  '@touche Deux',
  '@pas jour',
  '# Quel jour ?',
  'Tu avais dit {sait}.',
  '@option Demain | **Non.** Il pleut.',
  '@juste Ce soir | **Oui.**',
];
const NOMBRE = [
  '# Combien de jours secs ?',
  '@nombre min=0 max=20 depart=3 jours | Ton estimation',
  '@vrai 9 | **Neuf.** Et puis il pleut.',
];
const FICHE = [
  '# Ta dernière récolte',
  '@champ Ton plan | Écrit | Pas écrit',
  '@champ {sait} Ton arrosage | Je savais | Je bloquais',
  '@source Avant. | Après.',
];
const carte = (
  change: {
    serie?: string[];
    nombre?: string[];
    fiche?: string[];
    fin?: string[];
    scene?: string;
  } = {},
) =>
  [
    change.scene ?? SCENE,
    m('debut', '# Le jardin'),
    m('serie', ...(change.serie ?? SERIE)),
    'Le cours des trois questions.',
    m('secs', ...(change.nombre ?? NOMBRE)),
    m('fiche', ...(change.fiche ?? FICHE)),
    m('ecrit', '# Écris-la.'),
    QUESTION,
    m(
      'fin',
      ...(change.fin ?? [
        '# À toi.',
        '@garde Plan {fiche.1}. {fiche.2}.',
        '@garde [fiche.1 2] À écrire.',
      ]),
    ),
  ].join('\n\n');
const lue = (...a: Parameters<typeof carte>) => lireScene(lireCarte(carteDEssai(carte(...a))));
const fautes = (...a: Parameters<typeof carte>) => lue(...a).fautes.join(' ; ');
const scene = lue().scene!;
const { moments, gardes } = scene;
const serie = moments[1]!;
const geste = <T extends Geste['type']>(n: number, type: T) => {
  const g = moments[n]!.geste;
  if (g?.type !== type) throw new Error(type);
  return g as Extract<Geste, { type: T }>;
};

describe('une serie de questions dans un seul moment', () => {
  it('se lit : ses pas, leur part commune, un seul cours', () => {
    expect(lue().fautes).toEqual([]);
    expect(serie.pas.map((p) => [p.id, p.sur, p.titre, p.geste?.type, p.enchaine])).toEqual([
      ['sait', 'Une question à la fois', 'Combien arroses-tu ?', 'choix', true],
      ['litres', 'Une question à la fois', 'Combien de litres ?', 'choix', true],
      ['jour', 'Une question à la fois', 'Quel jour ?', 'choix', true],
    ]);
    expect(serie.geste).toBeNull();
    expect(serie.cours).toHaveLength(1);
    expect(vuesDe(moments)).toHaveLength(8);
    expect(vueDe(serie, 2).id).toBe('jour');
    expect(vueDe(moments[0]!, 0).id).toBe('debut');
  });

  it('un pas dont la condition ne tient pas est saute, dans les deux sens', () => {
    expect(pasVoisin(serie, 0, 1, { sait: 0 })).toBe(1);
    expect(pasVoisin(serie, 0, 1, { sait: 1 })).toBe(2);
    expect(pasVoisin(serie, 2, -1, { sait: 1 })).toBe(0);
    expect(pasVoisin(serie, 2, 1, { sait: 1 })).toBeNull();
    expect(pasVoisin(serie, 0, -1, {})).toBeNull();
  });

  it('le moment est fait quand chacun de ses pas qui tient l est', () => {
    expect(estFait(serie, { sait: 1 }, false)).toBe(false);
    expect(estFait(serie, { sait: 1, jour: 0 }, false)).toBe(false);
    expect(estFait(serie, { sait: 1, jour: 1 }, false)).toBe(true);
    expect(estFait(serie, { sait: 0, jour: 1 }, false)).toBe(false);
    expect(estFait(serie, { sait: 0, litres: 1, jour: 1 }, false)).toBe(true);
  });

  it('un rechargement rend le pas atteint, jamais plus loin que le premier qui attend', () => {
    const lis = (a: string, p: string, r: object) =>
      relireEtat(moments, JSON.stringify({ a, p, r }), false, gardes);
    expect(lis('serie', 'jour', { sait: 1 })).toMatchObject({ n: 1, k: 2 });
    expect(lis('serie', 'jour', { sait: 0 })).toMatchObject({ n: 1, k: 1 });
    expect(lis('serie', 'parti', { sait: 1 }).k).toBeUndefined();
    expect(lis('fin', '', { sait: 1 })).toMatchObject({ n: 1 });
  });

  it.each([
    ['un seul pas', ['# Quoi ?', '@pas un', '@touche A', '@touche B'], 'pas : 2 a 10'],
    ['un geste avant le premier pas', ['@touche A', '@touche B', ...SERIE], 'vont dans un pas'],
    [
      'un premier pas sous condition',
      ['@pas un [debut 1]', '# A', '@pas deux', '# B'],
      'le premier vaut pour tous',
    ],
    [
      'un pas sans nom',
      ['# Quoi ?', '@pas', '@touche A', '@touche B', '@pas b'],
      'id en minuscules',
    ],
    ['deux pas du meme nom', ['# Quoi ?', '@pas a', '@pas a'], 'moment a : deux fois'],
    ['un pas du nom d un moment', ['# Quoi ?', '@pas a', '@pas secs'], 'secs : deux fois'],
    ['un pas du nom d une garde', ['# Quoi ?', '@pas a', '@pas cru'], 'cru : un nom de l acteur'],
    [
      'enchaine sans choix',
      ['# Quoi ?', '@enchaine', '@pas a', '@nombre min=0 max=9 depart=1 l | Nom', '@pas b'],
      'apres un choix seulement',
    ],
    [
      'une condition sur un pas qui vient apres',
      ['# Quoi ?', '@pas a', '@pas b [c 1]', '@pas c', '@touche A', '@touche B'],
      'condition hors de la reponse',
    ],
  ] as [string, string[], string][])('refuse %s', (_, l, dit) => {
    expect(fautes({ serie: l })).toContain(dit);
  });
});

describe('le nombre vrai prend la place du sien, les deux restent', () => {
  it('se lit, et le moment attend qu il soit montre', () => {
    expect(geste(2, 'nombre').vrai).toEqual({ valeur: 9, retour: '**Neuf.** Et puis il pleut.' });
    expect(estFait(moments[2]!, { secs: 4 }, false)).toBe(false);
    expect(estFait(moments[2]!, { secs: 4, [VU('secs')]: 1 }, false)).toBe(true);
  });

  it('sans nombre vrai, rien n a change', () => {
    const s = lue({ nombre: NOMBRE.slice(0, 2) }).scene!;
    expect(estFait(s.moments[2]!, {}, false)).toBe(true);
  });

  it.each([
    ['hors des bornes', [...NOMBRE.slice(0, 2), '@vrai 21 | Oui.'], 'entre les bornes'],
    ['sans son pourquoi', [...NOMBRE.slice(0, 2), '@vrai 9'], 'le nombre, puis pourquoi'],
    ['sans nombre a corriger', ['# Quoi ?', '@vrai 9 | Oui.'], 'entre les bornes'],
  ] as [string, string[], string][])('refuse un nombre vrai %s', (_, l, dit) => {
    expect(fautes({ nombre: l })).toContain(dit);
  });
});

describe('la fiche : deja remplie, corrigeable, relue par ses mots', () => {
  const g = geste(3, 'fiche');

  it('s ouvre avec ce qu il a deja dit ailleurs, dans cette carte ou une autre', () => {
    expect(ouvrirFiche(g, { sait: 1 })).toEqual([null, 1]);
    expect(ouvrirFiche(g, {})).toEqual([null, null]);
    expect(ouvrirFiche(g, { sait: 7 })).toEqual([null, null]);
    const autre = lue({
      fiche: ['# Quoi ?', '@champ {autre-carte/trace.2} Ton plan | Oui | Non'],
      fin: ['# À toi.'],
    });
    expect(autre.fautes).toEqual([]);
    const h = autre.scene!.moments[3]!.geste;
    expect(h?.type === 'fiche' && ouvrirFiche(h, { 'autre-carte/trace': [0, 1] })).toEqual([1]);
  });

  it('une question se nomme par son rang : sa valeur, sa condition, ses mots', () => {
    const r = { sait: 1, fiche: [1, 0] };
    expect(valeurDe(r, 'fiche.1')).toBe(1);
    expect(tient({ id: 'fiche.1', de: 1, a: 1 }, r)).toBe(true);
    const fin = moments[5]!;
    expect(lire(fin.garde, r, enMots(moments, r))).toBe('Plan Pas écrit. Je savais. À écrire.');
    // A line that quotes an answer he has not given steps back whole, never « undefined ».
    const s = { fiche: [0, null] };
    expect(lire(fin.garde, s, enMots(moments, s))).toBe('');
    expect(lire(vueDe(serie, 2).dit, { sait: 1 }, enMots(moments, { sait: 1 }))).toBe(
      'Tu avais dit Je bloque.',
    );
  });

  it.each([
    [
      'un champ rempli par une reponse jamais donnee',
      ['# Quoi ?', '@champ {pluie} Ton plan | Oui | Non'],
      'reponse inconnue : {pluie}',
    ],
    [
      'un champ rempli par un choix qui compte autrement',
      ['# Quoi ?', '@champ {sait} Ton plan | Un | Deux | Trois'],
      'autant de choix que {sait}',
    ],
    [
      'une phrase demandee dans la fiche',
      ['# Quoi ?', '@champ Ton plan | Oui | Non', '@phrase Pourquoi ? | parce que'],
      'ligne inconnue : @phrase',
    ],
    [
      'plus de cinq questions',
      ['# Quoi ?', ...'abcdef'.split('').map((x) => `@champ ${x} | Oui | Non`)],
      'champ : 5 au plus',
    ],
    ['une source que rien ne change', ['# Quoi ?', '@source Avant. | Après.'], 'rien ne la change'],
  ] as [string, string[], string][])('refuse %s', (_, l, dit) => {
    expect(fautes({ fiche: l })).toContain(dit);
  });
});

describe('ce que l onglet rend, et ce qui part', () => {
  it('une valeur que la carte ne peut plus donner est laissee', () => {
    const r = {
      sait: 1,
      litres: 5,
      secs: 99,
      fiche: [1, 9],
      cru: 4,
      mot: 'un',
      pirate: 3,
      [VU('secs')]: 1,
      [VU('debut')]: 2,
    };
    expect(trierReponses(moments, r, gardes)).toEqual({
      sait: 1,
      cru: 4,
      mot: 'un',
      [VU('secs')]: 1,
    });
    expect(trierReponses(moments, { fiche: [1, 0, 'une phrase'] }, gardes)).toEqual({});
    expect(trierReponses(moments, null, gardes)).toEqual({});
  });

  it('ses gestes partent sous leur nom ; ni un pas saute, ni une marque de l ecran', () => {
    const r = {
      sait: 1,
      litres: 1,
      jour: 1,
      secs: 4,
      [VU('secs')]: 1,
      fiche: [1, 0],
      cru: 3,
    };
    expect(gestesDe(serie, r)).toEqual({ sait: 1, jour: 1 });
    expect(gestesDe(moments[2]!, r)).toEqual({ secs: 4 });
    expect(gestesDe(moments[3]!, r, ['cru'])).toEqual({ fiche: [1, 0], cru: 3 });
  });
});

describe('la tete de la scene', () => {
  it('les noms gardes par l acteur se declarent dans la carte et servent aux mots', () => {
    expect(gardes).toEqual({ cru: [0, 5], mot: null });
    expect(fautes({ fin: ['# À toi.', '@garde Tu crois {cru}.', '@garde [cru 0-5] Oui.'] })).toBe(
      '',
    );
    expect(fautes({ fin: ['# À toi.', '@garde [cru 6] Oui.'] })).toContain('condition hors');
  });

  const LISTE = SCENE.replace('"mot": null', '"mot": null, "cartes": [0, 7, 3]');
  it('une liste se declare par un troisieme nombre, combien elle en tient au plus', () => {
    expect(fautes({ scene: LISTE })).toBe('');
    const g = { cartes: [0, 7, 3] } as const;
    const relue = (cartes: unknown) => trierReponses(moments, { cartes }, g);
    expect(relue([6, 1, 3])).toEqual({ cartes: [6, 1, 3] });
    for (const faux of [[8], [-1], [1, 1], [0, 1, 2, 3], [], [1.5], ['un'], 3, 'un'])
      expect(relue(faux), JSON.stringify(faux)).toEqual({});
    expect(gestesDe(moments[2]!, { secs: 4, cartes: [6, 1] }, ['cartes'])).toEqual({
      secs: 4,
      cartes: [6, 1],
    });
  });

  it('aucun mot ne regarde une liste, et aucun moment ne prend son nom', () => {
    expect(fautes({ scene: LISTE, fin: ['# À toi.', '@garde [cartes 1] Oui.'] })).toContain(
      'condition hors',
    );
    expect(fautes({ scene: LISTE, fin: ['# À toi.', '@garde Tu as {cartes}.'] })).toContain(
      'reponse inconnue',
    );
  });

  it.each([
    ['une liste vide', SCENE.replace('[0, 5]', '[0, 5, 0]'), 'gardes illisibles'],
    ['une liste a moitie', SCENE.replace('[0, 5]', '[0, 5, 1.5]'), 'gardes illisibles'],
    ['un nombre de trop', SCENE.replace('[0, 5]', '[0, 5, 3, 1]'), 'gardes illisibles'],
    ['des gardes illisibles', SCENE.replace('[0, 5]', '[5, 0]'), 'gardes illisibles'],
    [
      'une image portee par la carte',
      SCENE.replace(':::\n', ':::\n').replace(
        /\n:::$/,
        '\n@donnees {"photo": "data:image/webp;base64,UklG"}\n:::',
      ),
      'une image se nomme',
    ],
    [
      'un etat qui ne mene nulle part',
      SCENE.replace(/\n:::$/, '\n@donnees {"etats": {"parti": {}}}\n:::'),
      'etat sans moment : parti',
    ],
  ])('refuse %s', (_, s, dit) => {
    expect(fautes({ scene: s })).toContain(dit);
  });

  it('les noms de ses lignes ne comptent pas comme des mots lus', () => {
    const lus = (t: string) => motsDuMoment(t).split(/\s+/).filter(Boolean);
    expect(lus('@pas litres [sait 1]\n# Combien ?')).toEqual(['Combien', '?']);
    expect(lus('@champ {sait} Ton arrosage | Oui')).toEqual(['Ton', 'arrosage', 'Oui']);
    expect(lus('@garde [fiche.1 2] Oui')).toEqual(['Oui']);
  });
});
