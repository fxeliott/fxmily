import { describe, expect, it } from 'vitest';

import {
  blocs,
  IMMERSIFS,
  INTERACTIFS,
} from '../../../../../../scripts/pedagogie/couverture-cours.mjs';

import { assembler, LeconSchema, lireCarte, TYPES_BLOC } from './schema';

// The `simulateur` block of cards 5 and 7. Fictitious card, no word of a real one.
const carte = (ouverture: string) =>
  `---\nmodule: comprehension-de-marche\n---\nUn paragraphe fictif.\n\n${ouverture}\nUne consigne fictive.\n:::\n`;

const lire = (ouverture: string) =>
  LeconSchema.safeParse({
    module: 'comprehension-de-marche',
    carte: 'carte-fictive',
    videoId: '100000001',
    premiereDuModule: true,
    objectif: 'comprehension-de-marche.situer-le-contexte',
    notions: ['comprehension-de-marche.notion-fictive'],
    noeuds: lireCarte(carte(ouverture)),
  });

const messages = (ouverture: string) => {
  const r = lire(ouverture);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('bloc simulateur', () => {
  it('est un type de bloc, hors des planchers interactif et immersif du mesureur', () => {
    expect(TYPES_BLOC as readonly string[]).toContain('simulateur');
    expect(INTERACTIFS).not.toContain('simulateur');
    expect(IMMERSIFS).not.toContain('simulateur');
  });

  it('les deux lecteurs lisent le meme bloc, avec ses attributs', () => {
    const texte = carte('::: simulateur id=simulateur-risque reglage=serie');
    const noeuds = lireCarte(texte);
    expect(noeuds[1]).toEqual({
      nature: 'bloc',
      bloc: {
        type: 'simulateur',
        attributs: { id: 'simulateur-risque', reglage: 'serie' },
        texte: 'Une consigne fictive.',
      },
    });
    expect(blocs(texte)).toEqual({ simulateur: 1 });
  });

  it('accepte les deux reglages, serie et double, et reste dans le corps', () => {
    for (const reglage of ['serie', 'double']) {
      const r = lire(`::: simulateur id=simulateur-risque reglage=${reglage}`);
      expect(r.success).toBe(true);
      if (r.success)
        expect(
          assembler(r.data, { ouverture: 'b', blocsPourquoi: false, omission: true }).some(
            (n) => n.nature === 'bloc' && n.bloc.type === 'simulateur',
          ),
        ).toBe(true);
    }
  });

  it.each([
    ['::: simulateur id=simulateur-risque reglage=doubler', 'reglage serie ou double'],
    ['::: simulateur id=simulateur-risque', 'reglage serie ou double'],
    ['::: simulateur reglage=serie', 'simulateur inconnu'],
    ['::: simulateur id=simulateur-autre reglage=serie', 'simulateur inconnu'],
    [
      '::: simulateur id=simulateur-risque reglage=serie risque=2',
      'attribut de simulateur inconnu',
    ],
  ])('refuse %s', (ouverture, attendu) => {
    expect(messages(ouverture)).toEqual([attendu]);
  });
});

// An analogy names its drawing by `id` ; another key was ignored, and the drawing with it.
describe('bloc analogie : une cle que l ecran ne lit pas est refusee', () => {
  it('accepte une analogie sans dessin, avec son dessin, et dans une fente de l adaptation', () => {
    for (const ouverture of [
      '::: analogie',
      '::: analogie id=analogie-fictive',
      '::: analogie id=analogie-fictive fente=blocs-pourquoi',
    ])
      expect(messages(ouverture), ouverture).toEqual([]);
  });

  it.each([
    '::: analogie dessin=analogie-fictive',
    '::: analogie id=analogie-fictive schema=autre',
  ])('refuse %s', (ouverture) => {
    expect(messages(ouverture)).toEqual(['attribut d analogie inconnu']);
  });
});
