import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { empreinteItem, graineMelange } from './empreinte';

/**
 * L1b, step 8 (idea A6): the fingerprint of a bank item AS SERVED, written on each attempt. Computed
 * here by hand (sha256 of the canonical text), never by the code under test. Fictive items only.
 */
const vu = (texte: string) => createHash('sha256').update(texte, 'utf8').digest('hex');
const ITEM = {
  id: 'item-fictif',
  notionId: 'independance-education.notion-fictive',
  enonce: 'Question inventee ?',
  options: ['Option inventee a', 'Option inventee b', 'Option inventee c'],
  reponse: 1,
  explication: 'Explication inventee.',
  ancre: null,
};

describe('graineMelange', () => {
  it('seize caracteres hexadecimaux, du membre et de la question, sans l identifiant du membre', () => {
    const g = graineMelange('membre-fictif', 'item-fictif');
    expect(g).toBe(vu('["melange","membre-fictif","item-fictif"]').slice(0, 16));
    expect(g).toMatch(/^[0-9a-f]{16}$/);
  });

  it('un autre membre ou une autre question donne une autre graine', () => {
    const g = graineMelange('membre-fictif', 'item-fictif');
    expect(graineMelange('membre-autre', 'item-fictif')).not.toBe(g);
    expect(graineMelange('membre-fictif', 'item-autre')).not.toBe(g);
    expect(graineMelange('membre', 'fictif-item-fictif')).not.toBe(g);
  });
});

describe('empreinteItem', () => {
  it('sha256 hexadecimal du texte canonique : enonce, options, reponse, cles triees', () => {
    expect(empreinteItem(ITEM)).toBe(
      vu(
        '{"enonce":"Question inventee ?","options":["Option inventee a","Option inventee b","Option inventee c"],"reponse":1}',
      ),
    );
    expect(empreinteItem(ITEM)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('deux items qui ne different que par une option ont deux empreintes', () => {
    const autre = {
      ...ITEM,
      options: ['Option inventee a', 'Option inventee B', 'Option inventee c'],
    };
    expect(empreinteItem(autre)).not.toBe(empreinteItem(ITEM));
  });

  it('deux options echangees ou une reponse changee changent l empreinte', () => {
    const echange = { ...ITEM, options: [ITEM.options[1]!, ITEM.options[0]!, ITEM.options[2]!] };
    expect(empreinteItem(echange)).not.toBe(empreinteItem(ITEM));
    expect(empreinteItem({ ...ITEM, reponse: 2 })).not.toBe(empreinteItem(ITEM));
    expect(empreinteItem({ ...ITEM, reponse: '1' })).not.toBe(empreinteItem(ITEM));
    expect(empreinteItem({ ...ITEM, enonce: 'Question inventee !' })).not.toBe(empreinteItem(ITEM));
  });

  it('meme item, meme empreinte, quel que soit l ordre de ses cles', () => {
    const { reponse, options, enonce, ...reste } = ITEM;
    expect(empreinteItem({ reponse, ...reste, options, enonce })).toBe(empreinteItem(ITEM));
    expect(empreinteItem({ ...ITEM, reponse: [0, 2] })).toBe(
      vu(
        '{"enonce":"Question inventee ?","options":["Option inventee a","Option inventee b","Option inventee c"],"reponse":[0,2]}',
      ),
    );
  });

  it('l explication et l ancre ne changent pas l empreinte : elles viennent apres la tentative', () => {
    const apres = {
      ...ITEM,
      explication: 'Autre explication inventee.',
      ancre: { videoId: 'video-fictive', debutMs: 1000 },
    };
    expect(empreinteItem(apres)).toBe(empreinteItem(ITEM));
  });
});
