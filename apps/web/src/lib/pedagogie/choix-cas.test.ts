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

describe('choisirCas : la premiere question d une notion est un jumeau', () => {
  /** Two scenes, the same options in another order, another right answer. */
  const paire = (nom: string, difficulte: 1 | 2 | 3): readonly ItemCas[] => [
    cas(`${nom}-a`, difficulte),
    {
      ...cas(`${nom}-b`, difficulte),
      options: ['Option fictive 2', 'Option fictive 1', 'Option fictive 0'],
    },
  ];
  const seul = (id: string, difficulte: 1 | 2 | 3): ItemCas => ({
    ...cas(id, difficulte),
    options: ['Autre fictive 0', 'Autre fictive 1', 'Autre fictive 2'],
  });
  const lu: readonly LigneRevision[] = [];

  it('jamais aucun cas repondu : un jumeau, meme derriere un cas plus simple', () => {
    const reserve = [seul('ancien', 1), ...paire('moyen', 2)];
    expect(choisi(reserve, lu)).toBe('moyen-a');
    expect(choisi(reserve, [ligne('question-du-cours', false)])).toBe('moyen-a');
    // Only harder twins: still one of them, the simplest.
    const durs = [seul('ancien', 2), ...paire('dur', 3)];
    expect(choisi(durs, lu)).toBe('dur-a');
    expect(choisi([...paire('dur', 3), ...paire('moyen', 2)], lu)).toBe('moyen-a');
  });

  it('temoins : deux cas a la meme bonne reponse, ou sans la meme liste, ne sont pas des jumeaux', () => {
    const memes = [seul('ancien', 1), cas('m-1', 2), cas('m-2', 2)];
    expect(choisi(memes, lu)).toBe('ancien');
    expect(choisi([seul('ancien', 1), cas('m-1', 2)], lu)).toBe('ancien');
  });

  it('deux jumeaux vivent dans la meme notion, et la bonne reponse se lit au texte', () => {
    const [a, b] = paire('moyen', 2) as [ItemCas, ItemCas];
    const ailleurs = { ...b, notionId: 'independance-education.autre' };
    expect(choisi([seul('ancien', 1), a, ailleurs], lu)).toBe('ancien');
    // The same right option, at another rank: one scene told twice, never twins.
    expect(choisi([seul('ancien', 1), a, { ...b, reponse: 2 }], lu)).toBe('ancien');
    expect(choisi([seul('ancien', 1), a, { ...b, reponse: 'Option fictive 1' }], lu)).toBe(
      'moyen-a',
    );
  });

  it('un cas deja repondu : le cran seul decide, comme avant', () => {
    const reserve = [seul('ancien', 1), ...paire('moyen', 2), seul('ancien-2', 1)];
    expect(choisi(reserve, [ligne('ancien', false)])).toBe('ancien-2');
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

describe('choisirCas : ce qui se lit sur un graphique vient tot', () => {
  const chart = { graphique: {} } as Pick<ItemCas, 'graphique'>;
  const vu = [ligne('moyen', true, { certitude: 'plutot' })];

  it('un cas a graphique passe devant un cas de texte, meme plus simple que le cran vise', () => {
    const texte = cas('texte', 2);
    expect(choisi([F2, texte, { ...cas('dessine', 1), ...chart }], vu)).toBe('dessine');
    expect(choisi([F2, texte, cas('sans', 1)], vu)).toBe('texte');
  });

  it('un graphique deux crans trop simple attend : il ferait redescendre le niveau', () => {
    const haut = [ligne('moyen', true, { certitude: 'certain' })];
    const reserve = [F2, { ...cas('dessine', 1), ...chart }, cas('texte', 3)];
    expect(choisi(reserve, haut)).toBe('texte');
  });

  it('jamais plus difficile que vise, et jamais avant le piege ou il vient de tomber', () => {
    const dur = { ...cas('dur', 3), ...chart };
    expect(choisi([F2, dur, cas('texte', 2)], vu)).toBe('texte');
    const tombe = [ligne('moyen', false, { piege: 'mon-piege' })];
    const reserve = [F2, { ...cas('dessine', 2), ...chart }, cas('piege', 2, ['mon-piege', 'y'])];
    expect(choisi(reserve, tombe)).toBe('piege');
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
