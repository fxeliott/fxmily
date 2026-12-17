import { describe, expect, it } from 'vitest';

import { melangeable, ordreMontre } from './melange-options';

/**
 * The order in which the options of a question are drawn. Pure, so every draw below is a fixed value.
 * Invented options only.
 */
const TROIS = ['Option inventee a', 'Option inventee b', 'Option inventee c'];
const QUATRE = [...TROIS, 'Option inventee d'];
const G = 'graine-fictive';
const tire = (graine: string, essai: number, options: readonly string[] = TROIS) =>
  ordreMontre(options, { graine, essai });

describe('ordreMontre : les rangs de la banque, dans l ordre ou les montrer', () => {
  it('sans graine, l ordre de la banque', () => {
    expect(ordreMontre(TROIS, undefined)).toEqual([0, 1, 2]);
  });

  it('un tirage est fixe a jamais : ces valeurs ne changent qu avec une version neuve, dite au contrat', () => {
    expect([0, 1, 2, 3].map((e) => tire(G, e))).toEqual([
      [0, 2, 1],
      [2, 1, 0],
      [2, 1, 0],
      [1, 0, 2],
    ]);
    expect([0, 1, 2, 3].map((e) => tire(G, e, QUATRE))).toEqual([
      [0, 2, 1, 3],
      [2, 1, 3, 0],
      [3, 2, 1, 0],
      [3, 1, 0, 2],
    ]);
  });

  it('chaque option est montree une fois, quel que soit leur nombre', () => {
    for (const n of [0, 1, 2, 3, 4, 5, 7]) {
      const options = Array.from({ length: n }, (_, i) => `Option inventee ${i}`);
      const rangs = options.map((_, i) => i);
      for (let e = 0; e < 20; e += 1)
        expect([...tire(G, e, options)].sort((a, b) => a - b)).toEqual(rangs);
    }
  });

  it('l ordre change d un membre a l autre et d une reponse a la suivante', () => {
    expect(tire(G, 1)).not.toEqual(tire('autre-graine', 1));
    expect(tire(G, 0)).not.toEqual(tire(G, 1));
  });

  it('chaque ordre sort aussi souvent que les autres, et chaque option passe par chaque place', () => {
    const ordres = new Map<string, number>();
    for (let k = 0; k < 6000; k += 1) {
      const o = tire(`graine-${k}`, k % 4).join('');
      ordres.set(o, (ordres.get(o) ?? 0) + 1);
    }
    expect([...ordres.keys()].sort()).toEqual(['012', '021', '102', '120', '201', '210']);
    // 1,000 expected of each ; five standard deviations are about 145.
    for (const [o, n] of ordres) expect(Math.abs(n - 1000), o).toBeLessThan(145);
  });

  it('la place d avant ne dit rien de la suivante : elle se repete une fois sur trois', () => {
    let memes = 0;
    for (let k = 0; k < 6000; k += 1)
      if (tire(`graine-${k}`, 0).indexOf(1) === tire(`graine-${k}`, 1).indexOf(1)) memes += 1;
    expect(Math.abs(memes - 2000)).toBeLessThan(185);
  });

  it('une question qui ne se melange pas garde l ordre de la banque a chaque essai', () => {
    for (let e = 0; e < 20; e += 1)
      expect(tire(G, e, ['Oui', 'Non', 'Parfois'])).toEqual([0, 1, 2]);
  });
});

describe('melangeable : ce qui garde sa place', () => {
  it('jamais une option qui n est que oui, non, vrai ou faux', () => {
    for (const o of ['Oui', 'non.', ' Vrai ', 'FAUX !'])
      expect(melangeable([o, 'Option inventee', 'Autre inventee']), o).toBe(false);
  });

  it('jamais deux options qui commencent par oui et non, meme suivies d une raison', () => {
    expect(melangeable(['Oui : raison inventee.', 'Non : autre raison.'])).toBe(false);
    expect(melangeable(['Vrai, raison inventee.', 'Faux, autre raison.'])).toBe(false);
  });

  it('trois raisons dont deux commencent par oui ou non se melangent', () => {
    expect(melangeable(['Non : raison a.', 'Oui : raison b.', 'Oui : raison c.'])).toBe(true);
  });

  it('un mot qui commence comme oui ou non ne compte pas', () => {
    expect(melangeable(['Nonante inventes', 'Ouistiti invente'])).toBe(true);
  });

  it('jamais une option qui n est que tout le groupe, ou aucun de lui', () => {
    for (const o of [
      'Toutes',
      'Aucune.',
      'Les deux',
      'Les trois',
      'Aucune des deux',
      "Ni l'une ni l'autre",
      'Ni l’un ni l’autre.',
      'Les deux premières',
    ])
      expect(melangeable(['Option inventee', 'Autre inventee', o]), o).toBe(false);
  });

  it('jamais une option qui parle de la liste ou d une place', () => {
    for (const o of [
      'Aucune des autres ne convient ici.',
      'Toutes les réponses se valent ici.',
      'Les deux premières, dans cet ordre.',
      'Celle qui est ci-dessus.',
      "L'option B, la plus courte.",
      'La réponse 2 et rien d’autre.',
      'La réponse précédente, en plus court.',
      'Les deux réponses se valent ici.',
      'Toutes ces réponses.',
      'Ces trois options ensemble.',
      'Les trois à la fois.',
      'Tout cela à la fois.',
      'La première option, sans rien changer.',
      'La dernière réponse, en plus court.',
      'La réponse du haut.',
    ])
      expect(melangeable(['Option inventee', 'Autre inventee', o]), o).toBe(false);
  });

  it('un groupe nomme par la question et explique se melange : son sens ne tient pas a sa place', () => {
    for (const o of [
      'Aucune : raison inventee.',
      'Les deux : raison inventee.',
      "Ni l'un ni l'autre : raison inventee.",
      'La première : raison inventee.',
      'Tous les outils inventes.',
      "Attendre la réponse d'un seul.",
      'Les trois, raison inventee comprise.',
    ])
      expect(melangeable(['Option inventee', 'Autre inventee', o]), o).toBe(true);
  });
});
