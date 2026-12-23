import { describe, expect, it } from 'vitest';

import { aRevoir, lireTri } from './trier';

/** Fictitious words only: no word of a real card. */
const CASES = 'Cases : Rond ; Carré ; La page ne le dit pas';
const ELEMENTS = [
  'Une bille. | Rond | Une bille roule.',
  'Un dé. | Carré | Un dé a six faces plates.',
  'Une étoile. | La page ne le dit pas | La page ne parle pas des étoiles.',
];
const BLOC = [CASES, ...ELEMENTS];

describe('lireTri : la forme du bloc', () => {
  it('lit les cases, puis chaque élément avec sa case et son pourquoi, dans l ordre', () => {
    const t = lireTri(BLOC);
    expect(t).toEqual({
      regle: null,
      cases: ['Rond', 'Carré', 'La page ne le dit pas'],
      elements: [
        { texte: 'Une bille.', case: 0, pourquoi: 'Une bille roule.' },
        { texte: 'Un dé.', case: 1, pourquoi: 'Un dé a six faces plates.' },
        { texte: 'Une étoile.', case: 2, pourquoi: 'La page ne parle pas des étoiles.' },
      ],
    });
  });

  it('une première ligne « Règle : » donne la page à lire, sans compter comme un élément', () => {
    const t = lireTri(['Règle : Page fictive. Tout ce qui roule est rond.', ...BLOC]);
    expect(t?.regle).toBe('Page fictive. Tout ce qui roule est rond.');
    expect(t?.elements).toHaveLength(3);
  });

  it('deux à cinq cases, trois à huit éléments', () => {
    expect(
      lireTri(['Cases : Rond ; Carré', ...ELEMENTS.slice(0, 2), 'Un œuf. | Rond | Il roule.']),
    ).not.toBeNull();
    expect(
      lireTri(['Cases : Rond ; Carré ; La page ne le dit pas ; A ; B', ...ELEMENTS]),
    ).not.toBeNull();
    const huit = Array.from({ length: 8 }, (_, i) => `Objet ${i}. | Rond | Il roule.`);
    expect(lireTri([CASES, ...huit])).not.toBeNull();
  });

  it.each([
    ['sans ligne de cases', ELEMENTS],
    ['une seule case', ['Cases : Rond', ...ELEMENTS]],
    ['six cases', ['Cases : Rond ; Carré ; La page ne le dit pas ; A ; B ; C', ...ELEMENTS]],
    ['une case vide', ['Cases : Rond ; ; Carré ; La page ne le dit pas', ...ELEMENTS]],
    [
      'une case nommée deux fois',
      ['Cases : Rond ; Carré ; Rond ; La page ne le dit pas', ...ELEMENTS],
    ],
    ['deux éléments', [CASES, ...ELEMENTS.slice(0, 2)]],
    [
      'neuf éléments',
      [CASES, ...Array.from({ length: 9 }, (_, i) => `Objet ${i}. | Rond | Il roule.`)],
    ],
    ['un élément sans pourquoi', [CASES, ...ELEMENTS.slice(0, 2), 'Un œuf. | Rond']],
    [
      'un élément à quatre parts',
      [CASES, ...ELEMENTS.slice(0, 2), 'Un œuf. | Rond | Il roule. | Encore'],
    ],
    ['un pourquoi vide', [CASES, ...ELEMENTS.slice(0, 2), 'Un œuf. | Rond | ']],
    [
      'une case qui n est pas au bloc',
      [CASES, ...ELEMENTS.slice(0, 2), 'Un œuf. | Ovale | Il roule.'],
    ],
    ['une case écrite autrement', [CASES, ...ELEMENTS.slice(0, 2), 'Un œuf. | rond | Il roule.']],
    ['le même élément deux fois', [CASES, ...ELEMENTS, ELEMENTS[0]!]],
    ['une règle après les cases', [CASES, 'Règle : trop tard.', ...ELEMENTS]],
    ['une règle vide', ['Règle :', ...BLOC]],
    ['une ligne libre', [CASES, ...ELEMENTS, 'Une phrase sans barre.']],
  ])('refuse le bloc : %s', (_, lignes) => {
    expect(lireTri(lignes)).toBeNull();
  });
});

describe('aRevoir : ce qui est à revoir', () => {
  it('les éléments rangés ailleurs que dans leur case, dans l ordre du bloc ; un élément pas encore rangé ne compte pas', () => {
    const t = lireTri(BLOC)!;
    expect(aRevoir(t, new Map())).toEqual([]);
    expect(
      aRevoir(
        t,
        new Map([
          [0, 0],
          [1, 1],
          [2, 2],
        ]),
      ),
    ).toEqual([]);
    expect(
      aRevoir(
        t,
        new Map([
          [2, 0],
          [0, 1],
        ]),
      ),
    ).toEqual([0, 2]);
  });
});
