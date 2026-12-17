import { describe, expect, it } from 'vitest';

import type { ItemBanque, ItemCas } from './banques';
import { choisirCas, piegeChoisi } from './choix-cas';
import type { Certitude } from './etats';
import type { LigneRevision } from './revisions';

/** Which case a review asks. Fictive cases and answers only. */
const NOTION = 'independance-education.notion-fictive';

const cas = (id: string, difficulte: 1 | 2 | 3, codes: [string, string] = ['x', 'y']): ItemCas => ({
  id,
  notionId: NOTION,
  enonce: `Enonce fictif ${id}`,
  options: ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'],
  reponse: 0,
  explication: null,
  ancre: null,
  difficulte,
  pieges: [null, ...codes],
});

let rang = 0;
const ligne = (
  itemId: string,
  reussie: boolean,
  o: { certitude?: Certitude; piege?: string } = {},
): LigneRevision => ({
  itemId,
  notionId: NOTION,
  seriesId: 'revision.fictive',
  reussie,
  binaire: false,
  contexteNeuf: true,
  le: new Date(Date.UTC(2026, 0, 10, 9, rang)),
  ordre: rang++,
  choix: null,
  ...o,
});

const F1 = cas('facile', 1);
const F2 = cas('moyen', 2);
const F3 = cas('difficile', 3);
const TROIS = [F3, F1, F2];
/** The cases he answered are the ones of his lines, as the reviews build it. */
const choisi = (reserve: readonly ItemCas[], lignes: readonly LigneRevision[]) =>
  choisirCas(reserve, NOTION, lignes, new Set(lignes.map((l) => l.itemId)))?.id;

describe('choisirCas : le cran suit ses reponses', () => {
  it('apres une question du cours juste et sure, un cran plus haut que le cours', () => {
    expect(choisi(TROIS, [ligne('question-du-cours', true, { certitude: 'certain' })])).toBe(
      'moyen',
    );
  });

  it('apres une question du cours ratee, le cas le plus simple', () => {
    expect(choisi(TROIS, [ligne('question-du-cours', false)])).toBe('facile');
  });

  it('apres un cas juste et sur, un cran plus difficile', () => {
    const deux = cas('moyen-2', 2);
    const lignes = [ligne('moyen', true, { certitude: 'certain' })];
    expect(choisi([F2, F1, deux, F3], lignes)).toBe('difficile');
  });

  it('apres un cas juste en hesitant, le meme cran', () => {
    const deux = cas('moyen-2', 2);
    const lignes = [ligne('moyen', true, { certitude: 'plutot' })];
    expect(choisi([F2, F1, F3, deux], lignes)).toBe('moyen-2');
  });

  it('apres un cas rate, le meme cran, jamais plus difficile', () => {
    const deux = cas('moyen-2', 2);
    expect(choisi([F2, F3, F1, deux], [ligne('moyen', false)])).toBe('moyen-2');
    expect(choisi([F2, F3, F1], [ligne('moyen', false)])).toBe('facile');
  });

  it('juste en devinant se lit comme un rate : pas de cran de plus', () => {
    const lignes = [ligne('moyen', true, { certitude: 'devine' })];
    expect(choisi([F2, F3, F1], lignes)).toBe('facile');
  });

  it('une ligne sans certitude, juste, se lit sure', () => {
    expect(choisi([F2, F1, F3], [ligne('moyen', true)])).toBe('difficile');
  });

  it('au cran le plus haut, il n y a pas de cran de plus : le plus difficile qui reste', () => {
    const trois = cas('difficile-2', 3);
    expect(choisi([F1, F3, trois], [ligne('difficile', true)])).toBe('difficile-2');
    expect(choisi([F1, F3, F2], [ligne('difficile', true)])).toBe('moyen');
  });

  it('un cran absent : le plus proche en dessous, avant un plus difficile', () => {
    expect(choisi([F3, F1], [ligne('question-du-cours', true)])).toBe('facile');
  });

  it('il ne reste que plus difficile : le moins difficile de ceux-la, jamais rien', () => {
    expect(choisi([F1, F3, F2], [ligne('facile', false)])).toBe('moyen');
    expect(choisi([F3], [ligne('question-du-cours', false)])).toBe('difficile');
  });

  it('le cran part du dernier cas repondu, meme si une question du cours est venue depuis', () => {
    const trois = cas('difficile-2', 3);
    const lignes = [
      ligne('facile', true),
      ligne('difficile', false),
      ligne('question-du-cours', false),
    ];
    expect(choisi([F1, F2, F3, trois], lignes)).toBe('difficile-2');
  });

  it('a egalite, l ordre de la banque', () => {
    const b = cas('moyen-b', 2);
    const a = cas('moyen-a', 2);
    expect(choisi([b, a], [ligne('question-du-cours', true)])).toBe('moyen-b');
  });
});

describe('choisirCas : le piege qu il vient de choisir', () => {
  const vise = cas('vise', 1, ['autre', 'idee-fausse']);
  const voisin = cas('voisin', 1, ['autre', 'encore-une']);

  it('apres un rate, de preference le cas dont un piege vise la meme idee', () => {
    expect(choisi([F1, voisin, vise], [ligne('facile', false, { piege: 'idee-fausse' })])).toBe(
      'vise',
    );
  });

  it('la meme idee a un cran plus simple passe avant une autre idee au meme cran', () => {
    const memeCran = cas('meme-cran', 2);
    const lignes = [ligne('moyen', false, { piege: 'idee-fausse' })];
    expect(choisi([F2, memeCran, vise], lignes)).toBe('vise');
  });

  it('jamais plus difficile pour viser une idee, tant qu un cas aussi simple reste', () => {
    const viseDur = cas('vise-dur', 3, ['autre', 'idee-fausse']);
    expect(choisi([F1, viseDur, voisin], [ligne('facile', false, { piege: 'idee-fausse' })])).toBe(
      'voisin',
    );
  });

  it('le piege de sa derniere reponse seulement : une idee deja corrigee ne revient pas', () => {
    const lignes = [
      ligne('facile', false, { piege: 'idee-fausse' }),
      ligne('question-du-cours', false),
    ];
    expect(choisi([F1, voisin, vise], lignes)).toBe('voisin');
  });

  it('aucun code garde (une question du cours, une ligne ancienne) : le cran seul decide', () => {
    expect(choisi([voisin, vise], [ligne('question-du-cours', false)])).toBe('voisin');
  });
});

describe('choisirCas : ce qui ne se pose pas', () => {
  it('un cas deja repondu ne revient jamais ; tous repondus : rien', () => {
    expect(choisi([F1, F2], [ligne('facile', false)])).toBe('moyen');
    expect(choisi([F1], [ligne('facile', false)])).toBeUndefined();
    expect(choisi([], [ligne('question-du-cours', false)])).toBeUndefined();
  });

  it('un cas d une autre notion n est jamais choisi', () => {
    const ailleurs = { ...F1, notionId: 'independance-education.autre' };
    expect(choisi([ailleurs], [ligne('question-du-cours', false)])).toBeUndefined();
  });

  it('un cas qui ne peut pas se poser n est jamais choisi, et garde le cran de sa reponse', () => {
    const sans = (id: string, lignes: readonly LigneRevision[]) =>
      choisirCas(TROIS, NOTION, lignes, new Set(lignes.map((l) => l.itemId)), (c) => c.id !== id)
        ?.id;
    expect(sans('difficile', [ligne('moyen', true, { certitude: 'certain' })])).toBe('facile');
    expect(sans('difficile', [ligne('difficile', false)])).toBe('moyen');
  });

  it('un cas a deux choix n est jamais choisi', () => {
    const deux = { ...F1, options: ['Oui fictif', 'Non fictif'], pieges: [null, 'x'] };
    expect(choisi([deux], [ligne('question-du-cours', false)])).toBeUndefined();
  });

  it('la reserve recue ne change pas, et la meme entree donne le meme cas', () => {
    const reserve = [F3, F1, F2];
    const lignes = [ligne('question-du-cours', true)];
    expect(choisi(reserve, lignes)).toBe(choisi(reserve, lignes));
    expect(reserve.map((c) => c.id)).toEqual(['difficile', 'facile', 'moyen']);
  });
});

describe('piegeChoisi : le code garde avec la reponse', () => {
  const C = cas('c', 1, ['premier-piege', 'second-piege']);

  it('le code de l option choisie, a son rang', () => {
    expect(piegeChoisi(C, ['Option fictive 1'])).toBe('premier-piege');
    expect(piegeChoisi(C, ['Option fictive 2'])).toBe('second-piege');
  });

  it('la bonne reponse n a pas de code', () => {
    expect(piegeChoisi(C, ['Option fictive 0'])).toBeNull();
  });

  it('plusieurs options nommees, aucune, ou une inconnue : pas de code', () => {
    expect(piegeChoisi(C, ['Option fictive 1', 'Option fictive 2'])).toBeNull();
    expect(piegeChoisi(C, [])).toBeNull();
    expect(piegeChoisi(C, ['Texte fictif'])).toBeNull();
  });

  it('une question des deux banques n a pas de pieges', () => {
    const { difficulte: _d, pieges: _p, ...q } = C;
    const question: ItemBanque = q;
    expect(piegeChoisi(question, ['Option fictive 1'])).toBeNull();
  });
});
