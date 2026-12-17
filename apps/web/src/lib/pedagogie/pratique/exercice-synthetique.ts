import type { BougiesExercice, Exercice, PrixBougie } from './exercice';

/**
 * A SYNTHETIC exercise and its prices, for the tests only: the repository of the app is public, so no phrase of his, no
 * real price and no real instrument ever enters it. Every call returns a fresh copy, free to change.
 */
const instant = (jour: number, heure: number) =>
  new Date(Date.UTC(2019, 0, jour, heure)).toISOString().replace('.000Z', 'Z');

const bougie = (t: string, o: number, c: number, meche = 0.002): PrixBougie => ({
  t,
  o,
  h: Math.max(o, c) + meche,
  l: Math.min(o, c) - meche,
  c,
});

export function bougiesSynthetiques(): BougiesExercice {
  return {
    instrument: 'TESTXY',
    coupe: '2019-01-11T05:59:00Z',
    contexte: {
      unite: 'D1',
      bougies: Array.from({ length: 10 }, (_, i) =>
        bougie(instant(1 + i, 22), 1.2 + i * 0.002, 1.202 + i * 0.002),
      ),
    },
    detail: {
      unite: 'H1',
      bougies: Array.from({ length: 8 }, (_, i) =>
        bougie(instant(10, 22 + i), 1.22 - i * 0.001, 1.219 - i * 0.001),
      ),
    },
    film: {
      unite: 'H1',
      bougies: Array.from({ length: 6 }, (_, i) =>
        bougie(instant(13, 22 + i), 1.21 - i * 0.002, 1.208 - i * 0.002),
      ),
    },
  };
}

export function exerciceSynthetique(): Exercice {
  return {
    id: 'testxy-2019-01-13-temoin',
    version: 1,
    famille: 'replay',
    notions: [],
    categorie: 'temoin',
    difficulte: 2,
    source: {
      enregistrement: '000',
      date: '2019-01-13',
      nature: 'temoin',
      groupe: true,
      position_eliott: false,
    },
    marche: {
      instrument: 'TESTXY',
      prix: 'temoin',
      coupe: '2019-01-11T05:59:00Z',
      contexte: { unite: 'D1', depuis: '2019-01-01T00:00:00Z' },
      detail: { unite: 'H1', depuis: '2019-01-10T22:00:00Z' },
      film: { unite: 'H1', depuis: '2019-01-13T22:00:00Z', jusqua: '2019-01-14T03:59:00Z' },
    },
    contexte: { phrase: 'Phrase de contexte temoin.', biais: null },
    etapes: [
      {
        id: 'e1',
        unite: 'D1',
        question: 'Question un',
        type: 'choix',
        options: ['Option un-a', 'Option un-b', 'Option un-c'],
        attendu: 1,
        pieges: ['piege-un-a', null, 'piege-un-c'],
        eliott: [{ minute: '00:01:05', citation: 'Citation temoin un.' }],
      },
      {
        id: 'e2',
        unite: 'D1',
        question: 'Question deux',
        type: 'zone-a-choisir',
        zones: [
          { nom: 'A', haut: 1.218, bas: 1.214, dit: 'Zone temoin haute' },
          { nom: 'B', haut: 1.21, bas: 1.207, dit: 'Zone temoin du milieu' },
          { nom: 'C', haut: 1.203, bas: 1.2, dit: 'Zone temoin basse' },
        ],
        attendu: 0,
        pieges: [null, 'piege-deux-b', 'piege-deux-c'],
        eliott: [{ minute: '00:02:10', citation: 'Citation temoin deux.' }],
      },
      {
        id: 'e3',
        unite: 'H1',
        question: 'Question trois',
        type: 'choix',
        options: ['Option trois-a', 'Option trois-b', 'Option trois-c', 'Option trois-d'],
        attendu: 1,
        pieges: ['piege-trois-a', null, 'piege-trois-c', 'piege-trois-d'],
        eliott: [
          { minute: '00:03:00', citation: 'Citation temoin trois, premiere.' },
          { minute: '01:03:20', citation: 'Citation temoin trois, seconde.' },
        ],
      },
      {
        id: 'e4',
        unite: 'H1',
        question: 'Question quatre',
        type: 'choix',
        options: ['Option quatre-a', 'Option quatre-b', 'Option quatre-c'],
        attendu: 0,
        pieges: [null, 'piege-quatre-b', 'piege-quatre-c'],
        eliott: [{ minute: '00:04:00', citation: 'Citation temoin quatre.' }],
      },
    ],
    note_processus: { regles: ['Regle temoin un', 'Regle temoin deux'] },
    issue: { dit_par_eliott: false, faits: 'Faits temoins.', sens: 'baisse' },
    suite_meme_pari: {
      question: 'Question de la suite',
      eliott: [{ minute: '00:05:00', citation: 'Citation temoin de la suite.' }],
    },
    estompage: ['e4', 'e3', 'e2', 'e1'],
    relecture: { auteur: 'temoin', relecteur: null, citations_verifiees: false },
  };
}
