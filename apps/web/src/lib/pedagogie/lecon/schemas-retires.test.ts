import { describe, expect, it, vi } from 'vitest';

import { CarteRefusee, lireLecon } from '../lecons';
import {
  assembler,
  CHOIX_NEUTRE,
  ID_SCHEMA,
  LeconSchema,
  lireCarte,
  type ChoixFentes,
  type Lecon,
  type Noeud,
} from './schema';

/**
 * L1b, step 10 (L1B-DECISION Q7): a withdrawn schema is removed for every member at assembly, never
 * at loading. The list of phase 06 is empty, so it is proven by injection only (objection kept in
 * Q7): this file replaces it with `['x']`, which every caller that passes no list then reads.
 * Fictive cards only: invented text, fictive ids, never a sentence of the corpus.
 */
vi.mock('./schemas-retires', () => ({ SCHEMAS_RETIRES: ['x'] }));
vi.mock('@/lib/db', () => ({ db: {} }));

const M = 'comprehension-de-marche';
const BASE = {
  module: M,
  carte: 'carte-fictive',
  videoId: '1000000001',
  premiereDuModule: false,
  objectif: `${M}.situer-le-contexte`,
  notions: [`${M}.notion-fictive`],
};

const CORPS = [
  'Le jardinier compte ses rangs avant d arroser.',
  '',
  '::: schema id=x',
  'Un arrosoir et trois rangs.',
  ':::',
  '',
  '::: schema id=y',
  'Deux rangs et un tuyau.',
  ':::',
  '',
  '::: question-libre id=q-fictive moment=apres',
  'Quel rang arroses-tu en premier ?',
  ':::',
].join('\n');

const lecon = (corps = CORPS): Lecon => LeconSchema.parse({ ...BASE, noeuds: lireCarte(corps) });

/** What a member reads, one word per node: `texte`, or the block type and its id. */
const lus = (noeuds: readonly Noeud[]) =>
  noeuds.map((n) =>
    n.nature === 'texte' ? 'texte' : `${n.bloc.type}:${n.bloc.attributs['id'] ?? ''}`,
  );

const CHOIX: ChoixFentes[] = [
  CHOIX_NEUTRE,
  { ouverture: 'b', blocsPourquoi: false, omission: true },
];

/** A stored card row whose body is `corps`, read by `lireLecon` as the module reads it. */
const ligne = (corps: string) => ({
  contentKey: `${M}/carte-fictive`,
  moduleId: M,
  body: {
    texte: [
      '---',
      `module: ${M}`,
      'carte: carte-fictive',
      'videoId: 1000000001',
      'premiereDuModule: false',
      `objectif: ${M}.situer-le-contexte`,
      `notions: [${M}.notion-fictive]`,
      'chapitre: 1',
      '---',
      corps,
    ].join('\n'),
  },
});

const refusDe = (f: () => unknown): unknown => {
  try {
    f();
  } catch (e) {
    return e;
  }
  return null;
};

describe('schemas retires pour tous les membres (L1b, 10, Q7)', () => {
  it('x retire par la liste par defaut : y, le texte et la question restent, pour chaque choix', () => {
    for (const choix of CHOIX)
      expect(lus(assembler(lecon(), choix))).toEqual([
        'texte',
        'schema:y',
        'question-libre:q-fictive',
      ]);
  });

  it('une liste passee en parametre remplace la liste par defaut', () => {
    expect(lus(assembler(lecon(), CHOIX_NEUTRE, ['y']))).toEqual([
      'texte',
      'schema:x',
      'question-libre:q-fictive',
    ]);
    expect(lus(assembler(lecon(), CHOIX_NEUTRE, []))).toEqual([
      'texte',
      'schema:x',
      'schema:y',
      'question-libre:q-fictive',
    ]);
  });

  it('temoin : le chargement ne retire rien, la carte lue garde x', () => {
    expect(lus(lecon().noeuds)).toEqual([
      'texte',
      'schema:x',
      'schema:y',
      'question-libre:q-fictive',
    ]);
    expect(lus(lireLecon(ligne(CORPS)).lecon.noeuds)).toContain('schema:x');
  });

  it('plancher hors retires : une carte dont tous les noeuds sont retires est refusee au chargement', () => {
    const e = refusDe(() => lireLecon(ligne('::: schema id=x\nUn arrosoir.\n:::')));
    expect(e).toBeInstanceOf(CarteRefusee);
    expect((e as InstanceType<typeof CarteRefusee>).raison).toBe('schema');
    expect((e as InstanceType<typeof CarteRefusee>).detail).toBe('noeuds-hors-retires');
  });

  it('temoin du plancher : la meme carte avec un schema garde est servie', () => {
    const { lecon: l } = lireLecon(ligne('::: schema id=y\nUn arrosoir.\n:::'));
    expect(lus(assembler(l, CHOIX_NEUTRE))).toEqual(['schema:y']);
  });

  it('un bloc schema sans id est refuse, un id hors grammaire aussi', () => {
    for (const ouverture of ['::: schema', '::: schema id=Palier_1']) {
      const r = LeconSchema.safeParse({
        ...BASE,
        noeuds: lireCarte(`${ouverture}\nUn arrosoir.\n:::`),
      });
      expect(r.success, ouverture).toBe(false);
      expect(r.error?.issues.map((i) => i.path.join('.'))).toContain('noeuds.0.bloc.attributs.id');
    }
  });

  it('temoin : un schema avec son id passe, et les autres blocs n exigent pas d id', () => {
    const texte = '::: schema id=palier-1\nUn arrosoir.\n:::\n\n::: definition\nUn mot.\n:::';
    expect(LeconSchema.safeParse({ ...BASE, noeuds: lireCarte(texte) }).success).toBe(true);
  });

  it('une ouverture dont la variante choisie est un schema retire se replie sur la variante gardee', () => {
    const texte = [
      '::: schema id=x fente=ouverture variante=a',
      'Un arrosoir.',
      ':::',
      '::: definition fente=ouverture variante=b',
      'Un mot.',
      ':::',
      '::: question-libre id=q-fictive moment=apres',
      'Quel rang arroses-tu en premier ?',
      ':::',
    ].join('\n');
    const l = LeconSchema.parse({ ...BASE, premiereDuModule: true, noeuds: lireCarte(texte) });
    expect(lus(assembler(l, CHOIX_NEUTRE))).toEqual(['definition:', 'question-libre:q-fictive']);
  });

  it('seul un bloc schema est retire : un autre bloc qui porte le meme id reste', () => {
    const texte = '::: question-libre id=x moment=apres\nQuel rang arroses-tu en premier ?\n:::';
    expect(lus(assembler(lecon(texte), CHOIX_NEUTRE))).toEqual(['question-libre:x']);
  });

  it('chaque id de la liste reelle suit la grammaire d un id de schema, sans doublon', async () => {
    const reel = await vi.importActual<typeof import('./schemas-retires')>('./schemas-retires');
    for (const id of reel.SCHEMAS_RETIRES) expect(id).toMatch(ID_SCHEMA);
    expect(new Set(reel.SCHEMAS_RETIRES).size).toBe(reel.SCHEMAS_RETIRES.length);
  });
});
