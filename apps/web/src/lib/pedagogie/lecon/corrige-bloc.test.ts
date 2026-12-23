import { describe, expect, it } from 'vitest';

import {
  mesurerCours,
  mesurerHorsVideo,
  sansCorriges as sansCorrigesDuTexte,
} from '../../../../../../scripts/pedagogie/couverture-cours.mjs';

import { LeconSchema, lireCarte, sansCorriges } from './schema';

/** The corrected answer of a card: its form, and what reads a card without it. Fictive card, no word of a real one. */
const QUESTION = '::: question-libre id=une-question\nUne question fictive ?\n:::';
const CORRIGE =
  '::: corrige id=une-question\nUne reponse fictive qui tient.\n- Un point.\n- Deux points.\n- Trois points.\n:::';
const carte = (...blocs: string[]) =>
  `---\nmodule: comprehension-de-marche\n---\nUn paragraphe fictif.\n\n${blocs.join('\n\n')}\n`;
const messages = (...blocs: string[]) => {
  const r = LeconSchema.safeParse({
    module: 'comprehension-de-marche',
    carte: 'carte-fictive',
    videoId: '100000001',
    premiereDuModule: true,
    objectif: 'comprehension-de-marche.situer-le-contexte',
    notions: ['comprehension-de-marche.notion-fictive'],
    noeuds: lireCarte(carte(...blocs)),
  });
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('bloc corrige', () => {
  it('une reponse puis trois points, juste sous sa question', () => {
    expect(messages(QUESTION, CORRIGE)).toEqual([]);
  });

  it.each([
    ['sans question au-dessus', [CORRIGE]],
    ['loin de sa question', [QUESTION, 'Un paragraphe entre les deux.', CORRIGE]],
    ['sous une autre question', [QUESTION.replace('une-question', 'autre'), CORRIGE]],
    [
      'sous la question d un autre moment',
      [QUESTION.replace('une-question', 'une-question moment=apres'), CORRIGE],
    ],
    ['sans nom', [QUESTION, CORRIGE.replace(' id=une-question', '')]],
    [
      'avec un attribut de trop',
      [QUESTION, CORRIGE.replace('une-question', 'une-question note=1')],
    ],
  ])('%s : la carte est refusee', (_nom, blocs) => {
    expect(messages(...blocs)).toContain('corrige sans sa question');
  });

  it.each([
    ['deux points', CORRIGE.replace('- Trois points.\n', '')],
    ['quatre points', CORRIGE.replace('- Trois points.\n', '- Trois points.\n- Quatre.\n')],
    ['aucune reponse', CORRIGE.replace('Une reponse fictive qui tient.\n', '')],
    [
      'les points avant la reponse',
      '::: corrige id=une-question\n- Un.\n- Deux.\n- Trois.\nLa reponse.\n:::',
    ],
  ])('%s : la carte est refusee', (_nom, corrige) => {
    expect(messages(QUESTION, corrige)).toContain('corrige : une reponse, puis trois points');
  });

  it('retire avant sa reponse : rien d autre ne bouge', () => {
    const avec = lireCarte(carte(QUESTION, CORRIGE, 'La suite fictive.'));
    expect(sansCorriges(avec)).toEqual(lireCarte(carte(QUESTION, 'La suite fictive.')));
  });

  it('n entre dans aucune mesure de la carte : avec ou sans lui, les memes nombres', () => {
    const transcript = Array.from({ length: 80 }, (_, i) => `parole${i}`).join(' ');
    const sans = carte(QUESTION);
    const avec = carte(QUESTION, CORRIGE);
    expect(mesurerHorsVideo({ cours: avec, transcript })).toEqual(
      mesurerHorsVideo({ cours: sans, transcript }),
    );
    const mots = (de: number, n: number) =>
      Array.from({ length: n }, (_, i) => `parole${de + i}`).join(' ');
    const video = (cours: string) =>
      mesurerCours({
        cours: cours.replace('Un paragraphe fictif.', `${mots(200, 40)} [100000001 00:00]`),
        minutes: `[00:00] ${mots(0, 60)}\n`,
        transcript: mots(0, 60),
        id: '100000001',
      });
    expect(video(avec)).toEqual(video(sans));
    expect(sansCorrigesDuTexte(avec)).not.toMatch(/corrige|reponse fictive/);
    expect(sansCorrigesDuTexte(sans)).toBe(sans);
  });
});
