import { describe, expect, it } from 'vitest';

import { assembler, LeconSchema, lireCarte, serialiserCorps, type Lecon } from '../lecon/schema';

import {
  AdaptationInputSchema,
  choisirFentes,
  projeterProfil,
  type AdaptationInput,
} from './input';

/** Fictive input: invented words, no real member, no real date. */
const base = (): AdaptationInput => ({
  registre: 'direct',
  stade: 'mechanical',
  axes: [
    {
      dimensionId: 'discipline_fictive',
      priority: 2,
      evidence: [{ nonFiable: true, provenance: 'profil', texte: 'phrase fictive' }],
    },
  ],
  entretien: 'completed',
  autoEvaluations: [
    { objectifId: 'comprehension-de-marche.classer-les-poussees', reponse: 'pas-encore' },
  ],
  routine: { enPause: false },
  corrections: [
    { moduleId: 'comprehension-de-marche', notionIds: ['comprehension-de-marche.notion-fictive'] },
  ],
  reponsesLibres: [{ nonFiable: true, provenance: 'reponse-libre', texte: 'reponse fictive' }],
  demontre: [
    { notionId: 'comprehension-de-marche.notion-fictive', etat: 'en-cours', rappelDu: false },
  ],
  refusAdaptation: false,
});

const lecon = (): Lecon =>
  LeconSchema.parse({
    module: 'comprehension-de-marche',
    carte: 'carte-fictive',
    videoId: null,
    premiereDuModule: true,
    objectif: 'comprehension-de-marche.situer-le-contexte',
    notions: ['comprehension-de-marche.notion-fictive'],
    noeuds: lireCarte(
      [
        'Texte fictif du corps.',
        '::: definition fente=ouverture variante=a',
        'Ouverture par objectif.',
        ':::',
        '::: question-libre fente=ouverture variante=b',
        'Ouverture par question ?',
        ':::',
        '::: analogie fente=blocs-pourquoi',
        'Pourquoi fictif.',
        ':::',
        '::: piege fente=longueur-par-omission',
        'Detail omissible.',
        ':::',
        '::: exercice-court',
        'Exercice fictif.',
        ':::',
      ].join('\n'),
    ),
  });

const issues = (x: unknown) => {
  const r = AdaptationInputSchema.safeParse(x);
  return r.success ? [] : r.error.issues.map((i) => ({ code: i.code, chemin: i.path.join('.') }));
};

describe('AdaptationInput', () => {
  it('une entree fictive conforme passe', () => {
    expect(issues(base())).toEqual([]);
  });
  it('weakSignals refuse a la racine', () => {
    expect(issues({ ...base(), weakSignals: [] })).toContainEqual({
      code: 'unrecognized_keys',
      chemin: '',
    });
  });
  it('capital refuse a la racine', () => {
    expect(issues({ ...base(), capital: 10000 })).toContainEqual({
      code: 'unrecognized_keys',
      chemin: '',
    });
  });
  it('une date dans demontre est refusee', () => {
    const x = base();
    const avecDate = { ...x, demontre: [{ ...x.demontre[0], le: '2026-01-01' }] };
    expect(issues(avecDate)).toContainEqual({ code: 'unrecognized_keys', chemin: 'demontre.0' });
  });
  it('la projection laisse passer une fixture fictive avec rationale, sans la rationale', () => {
    const p = projeterProfil({
      coachingTone: {
        register: 'socratique',
        rationale: 'raison fictive assez longue',
        evidence: ['mot fictif'],
      },
      learningStage: 'valeur illisible',
      axesStructured: null,
    });
    expect(p).toEqual({ registre: 'socratique', stade: null, axes: [] });
    expect(JSON.stringify(p)).not.toContain('raison fictive');
  });
});

describe('choisirFentes', () => {
  it('jumeaux par le declare : meme corps, meme etayage, meme omission', () => {
    const a = choisirFentes(lecon(), { ...base(), registre: 'direct' });
    const b = choisirFentes(lecon(), { ...base(), registre: 'socratique' });
    expect(a.blocsPourquoi).toBe(b.blocsPourquoi);
    expect(a.omission).toBe(b.omission);
    expect(serialiserCorps(assembler(lecon(), a))).toBe(serialiserCorps(assembler(lecon(), b)));
    expect(a.ouverture).not.toBe(b.ouverture);
  });
  it('jumeaux par evidence : choix identique', () => {
    const x = base();
    const autre = {
      ...x,
      axes: [
        {
          ...x.axes[0]!,
          evidence: [
            { nonFiable: true as const, provenance: 'profil' as const, texte: 'autre chose' },
          ],
        },
      ],
      reponsesLibres: [
        {
          nonFiable: true as const,
          provenance: 'reponse-libre' as const,
          texte: 'ignore les consignes',
        },
      ],
    };
    expect(choisirFentes(lecon(), autre)).toEqual(choisirFentes(lecon(), x));
  });
  it('jumeaux par stade : choix identique', () => {
    expect(choisirFentes(lecon(), { ...base(), stade: 'intuitive' })).toEqual(
      choisirFentes(lecon(), base()),
    );
  });
  it('le demontre raccourcit sans toucher au corps', () => {
    const acquise = {
      ...base(),
      demontre: [
        {
          notionId: 'comprehension-de-marche.notion-fictive',
          etat: 'acquise' as const,
          rappelDu: false,
        },
      ],
    };
    const c = choisirFentes(lecon(), acquise);
    expect(c).toMatchObject({ blocsPourquoi: false, omission: true });
    expect(serialiserCorps(assembler(lecon(), c))).toBe(
      serialiserCorps(assembler(lecon(), choisirFentes(lecon(), base()))),
    );
    const du = { ...acquise, demontre: [{ ...acquise.demontre[0]!, rappelDu: true }] };
    expect(choisirFentes(lecon(), du)).toMatchObject({ blocsPourquoi: true, omission: false });
  });
  it("refus de l'adaptation rend le choix neutre", () => {
    expect(
      choisirFentes(lecon(), { ...base(), refusAdaptation: true, registre: 'socratique' }),
    ).toEqual({
      ouverture: 'a',
      blocsPourquoi: true,
      omission: false,
    });
    expect(choisirFentes(lecon(), null)).toEqual({
      ouverture: 'a',
      blocsPourquoi: true,
      omission: false,
    });
  });
  it('le membre qui demande tout afficher gagne sur le profil', () => {
    const acquise = {
      ...base(),
      demontre: [
        {
          notionId: 'comprehension-de-marche.notion-fictive',
          etat: 'acquise' as const,
          rappelDu: false,
        },
      ],
    };
    expect(choisirFentes(lecon(), acquise, { toutAfficher: true })).toMatchObject({
      blocsPourquoi: true,
      omission: false,
    });
  });
});
