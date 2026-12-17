import { describe, expect, it } from 'vitest';

import { coteACote, nombreDAbord, tableauDe } from './regles-prop';

/** Two fictive firms, written as the blocks of the cards are. */
const A = [
  'Formule Une :',
  'objectifs 9 % puis 7 % ; limite du jour 2 % ou 4 %.',
  'Plancher fixe à 11 % ; 2 jours tradés au moins, aucun avec la limite à 2 %.',
  'Formule Nue :',
  'aucune épreuve ; limite du jour 1 %.',
  'Plancher suiveur à 6 %, figé au compte de départ quand un seuil fictif est atteint.',
  'Perte fictive : jamais plus de 3 % du compte.',
  'Formule Seule :',
  'objectif 5 % ; limite du jour 4 %.',
  'Commissions : une sorte 8 $ par lot, Formule Nue 9 $ par lot.',
];
const B = [
  'Essor, exemple.test/essor/ :',
  'une épreuve, objectif 9 % ; limite du jour 2 %.',
  'Plancher (Mot Fictif) à 7 % ; 4 jours profitables ; levier 1:20.',
  'Camp, exemple.test/camp/ :',
  'trois épreuves, objectif 8 % et plancher à 6 % chacune ; levier 1:20.',
  'Au stade Deux : objectif 4 %, pause du jour à 2 %.',
  'Monnaies, exemple.test/fiches/ : commission de 3 $ par lot.',
];
const mots = (t: string) => t.split(/[\s.,;:()]+/u).filter((m) => /[\p{L}\d]/u.test(m));
const tous = (o: unknown): string =>
  typeof o === 'string'
    ? o
    : o && typeof o === 'object'
      ? Object.entries(o)
          .filter(([k]) => k !== 'familles')
          .map(([, v]) => tous(v))
          .join(' ')
      : '';

describe('les regles d une prop firm, lues dans le bloc', () => {
  it('une rangee par modele, une colonne par famille, le nom de la famille en tete de colonne', () => {
    const t = tableauDe(A);
    expect(t.entetes).toEqual({
      objectif: 'objectifs',
      limite: 'limite du jour',
      plancher: 'Plancher',
      jours: 'jours',
    });
    expect(t.modeles.map((m) => [m.nom, m.adresse])).toEqual([
      ['Formule Une', ''],
      ['Formule Nue', ''],
      ['Formule Seule', ''],
    ]);
    expect(t.modeles[0]!.cellules).toEqual([
      { familles: ['objectif'], nom: '', mots: '9 % puis 7 %' },
      { familles: ['limite'], nom: '', mots: '2 % ou 4 %' },
      { familles: ['plancher'], nom: '', mots: 'fixe à 11 %' },
      { familles: ['jours'], nom: '', mots: '2 jours tradés au moins, aucun avec la limite à 2 %' },
    ]);
    expect(t.modeles[1]!.cellules.map((c) => c.mots)).toEqual([
      'aucune épreuve',
      '1 %',
      'suiveur à 6 %, figé au compte de départ quand un seuil fictif est atteint',
    ]);
  });

  it('un mot qui n est pas celui de la tete reste le nom de sa case', () => {
    expect(tableauDe(A).modeles[2]!.cellules[0]).toEqual({
      familles: ['objectif'],
      nom: 'objectif',
      mots: '5 %',
    });
  });

  it('le nombre d abord : ce que la tete dit deja ne reste pas en tete de case', () => {
    expect(nombreDAbord('à 7 %')).toBe('7 %');
    expect(nombreDAbord('(Mot Fictif) à 7,5 % chacun')).toBe('7,5 % chacun (Mot Fictif)');
    expect(nombreDAbord('fixe à 7 %')).toBe('fixe à 7 %');
    expect(nombreDAbord('à midi')).toBe('à midi');
  });

  it('la page d un programme est lue a part de son nom', () => {
    expect(tableauDe(B).modeles.map((m) => [m.nom, m.adresse])).toEqual([
      ['Essor', 'exemple.test/essor/'],
      ['Camp', 'exemple.test/camp/'],
    ]);
    expect(tableauDe(B).modeles[0]!.cellules.map((c) => c.mots)).toEqual([
      'une épreuve, 9 %',
      '2 %',
      '7 % (Mot Fictif)',
      '4 jours profitables',
      '1:20',
    ]);
  });

  it('une phrase qui dit deux familles d un souffle reste entiere, sur deux colonnes', () => {
    expect(tableauDe(B).modeles[1]!.cellules[0]).toEqual({
      familles: ['objectif', 'plancher'],
      nom: '',
      mots: 'trois épreuves, objectif 8 % et plancher à 6 % chacune',
    });
  });

  it('une phrase a elle seule reste une note de son modele ; les commissions valent pour tous', () => {
    const [a, b] = [tableauDe(A), tableauDe(B)];
    expect(a.modeles.map((m) => m.notes)).toEqual([[], [A[6]], []]);
    expect(a.pied).toEqual([A[9]]);
    expect(b.modeles.map((m) => m.notes)).toEqual([[], [B[5]]]);
    expect(b.pied).toEqual([B[6]]);
  });

  it('une clause inconnue, ou une seconde de la meme famille, devient une note : rien n est remplace', () => {
    const t = tableauDe([
      'Essai :',
      'limite du jour 2 % ; une chose inconnue ; limite du jour 9 %.',
    ]);
    expect(t.modeles[0]!.cellules).toEqual([{ familles: ['limite'], nom: '', mots: '2 %' }]);
    expect(t.modeles[0]!.notes).toEqual(['une chose inconnue', 'limite du jour 9 %']);
    expect(tableauDe(['Une ligne sans modele.']).pied).toEqual(['Une ligne sans modele.']);
  });

  it('aucun mot du bloc ne se perd, aucun ne s ajoute', () => {
    for (const bloc of [A, B]) {
      const lus = new Set(mots(tous(tableauDe(bloc))));
      const ecrits = new Set(mots(bloc.join(' ')));
      expect([...ecrits].filter((m) => !lus.has(m))).toEqual([]);
      expect([...lus].filter((m) => !ecrits.has(m))).toEqual([]);
      // A figure is never shared by a head: each one is read as many times as it is written.
      const nombres = (t: string) =>
        mots(t)
          .filter((m) => /\d/u.test(m))
          .sort();
      expect(nombres(tous(tableauDe(bloc)))).toEqual(nombres(bloc.join(' ')));
    }
  });

  it('cote a cote : la regle qui ouvre une ligne est la tete de la rangee des deux, chaque phrase a part', () => {
    const bloc = [
      'Maison Une, Formule A :',
      'base du jour, la plus haute de deux choses.',
      'Plancher fixe ; en Nue, il suit.',
      'Maison Deux, Formule B :',
      'limite du jour 3 % ; sa base, la page ne l écrit pas.',
      'Plancher à 8 % ; la page ne le dit pas.',
    ];
    expect(coteACote(bloc)).toEqual({
      societes: [
        { nom: 'Maison Une', precision: 'Formule A' },
        { nom: 'Maison Deux', precision: 'Formule B' },
      ],
      avant: [],
      rangees: [
        {
          entete: 'base du jour',
          cellules: [
            ['la plus haute de deux choses'],
            ['limite du jour 3 %', 'sa base, la page ne l écrit pas'],
          ],
        },
        {
          entete: 'Plancher',
          cellules: [
            ['fixe', 'en Nue, il suit'],
            ['8 %', 'la page ne le dit pas'],
          ],
        },
      ],
    });
    expect(coteACote([])).toEqual({ societes: [], avant: [], rangees: [] });
  });

  it('cote a cote : une ligne qui ouvre sur une autre regle la garde, une ligne sans societe aussi', () => {
    const t = coteACote([
      'Une phrase seule.',
      'Maison Une :',
      'base du jour, une chose.',
      'Maison Deux :',
      'Plancher à 3 %.',
    ]);
    expect(t.avant).toEqual(['Une phrase seule.']);
    expect(t.rangees).toEqual([
      { entete: 'base du jour', cellules: [['une chose'], ['Plancher à 3 %']] },
    ]);
  });
});
