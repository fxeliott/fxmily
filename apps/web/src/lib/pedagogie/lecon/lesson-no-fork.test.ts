import { describe, expect, it } from 'vitest';

import {
  blocs,
  IMMERSIFS,
  INTERACTIFS,
} from '../../../../../../scripts/pedagogie/couverture-cours.mjs';

import {
  assembler,
  croisementsManquants,
  FENTES,
  LeconSchema,
  lireCarte,
  serialiserCorps,
  TYPES_BLOC,
  type ChoixFentes,
  type Lecon,
} from './schema';

/** A fictive card: invented text, fictive id, every slot present. Never a sentence of the corpus. */
const CARTE = [
  '---',
  'videoId: 1000000001',
  '---',
  'Le jardinier arrose les tomates avant que le soleil ne monte.',
  '',
  '::: definition fente=ouverture variante=a',
  "Entree par l'objectif : ce que tu sauras faire.",
  ':::',
  '::: question-libre fente=ouverture variante=b',
  "Entree par une question : qu'arrose-t-on en premier ?",
  ':::',
  '::: analogie fente=blocs-pourquoi',
  "Pourquoi le matin : l'eau ne s'evapore pas tout de suite.",
  ':::',
  '<!-- ::: capture ce commentaire ne compte pas -->',
  '::: schema id=arrosoir',
  'Un arrosoir et trois rangs.',
  ':::',
  '::: exercice etayage=exemple-travaille processus=bon issue=perte',
  'Pourquoi ici ? Ecris ta raison avant de lire la suite.',
  ':::',
  '::: exercice-court',
  'Combien de rangs ?',
  ':::',
  '::: piege fente=longueur-par-omission',
  'Le piege : arroser a midi.',
  ':::',
].join('\n');

const lecon = (): Lecon =>
  LeconSchema.parse({
    module: 'comprehension-de-marche',
    carte: 'carte-fictive',
    videoId: '1000000001',
    premiereDuModule: true,
    objectif: 'comprehension-de-marche.situer-le-contexte',
    notions: ['comprehension-de-marche.notion-fictive'],
    noeuds: lireCarte(CARTE),
  });

describe('lecon', () => {
  it('les types de bloc contiennent INTERACTIFS et IMMERSIFS de couverture-cours', () => {
    for (const t of [...INTERACTIFS, ...IMMERSIFS])
      expect(TYPES_BLOC as readonly string[]).toContain(t);
  });
  it('une carte fictive lue par les deux lecteurs rend les memes blocs', () => {
    const parType: Record<string, number> = {};
    for (const n of lireCarte(CARTE))
      if (n.nature === 'bloc') parType[n.bloc.type] = (parType[n.bloc.type] ?? 0) + 1;
    expect(parType).toEqual(blocs(CARTE));
  });
  it('le corps est identique pour tous les choix de fentes', () => {
    const l = lecon();
    const choix: ChoixFentes[] = [];
    for (const ouverture of ['a', 'b'] as const)
      for (const blocsPourquoi of [true, false])
        for (const omission of [true, false]) choix.push({ ouverture, blocsPourquoi, omission });
    const reference = serialiserCorps(assembler(l, choix[0]!));
    for (const c of choix) expect(serialiserCorps(assembler(l, c))).toBe(reference);
    expect(reference.length).toBeGreaterThan(0);
  });
  it("aucune fente d'ordre des exercices", () => {
    expect(FENTES as readonly string[]).not.toContain('ordre-des-exercices');
    const l = lecon();
    const exercices = (c: ChoixFentes) =>
      assembler(l, c).flatMap((n) =>
        n.nature === 'bloc' && n.bloc.type.startsWith('exercice') ? [n.bloc.texte] : [],
      );
    expect(exercices({ ouverture: 'b', blocsPourquoi: false, omission: true })).toEqual(
      exercices({ ouverture: 'a', blocsPourquoi: true, omission: false }),
    );
  });
  it('deux variantes hors premiere lecon refusees', () => {
    const r = LeconSchema.safeParse({ ...lecon(), premiereDuModule: false });
    expect(r.success).toBe(false);
    expect(
      r.error?.issues.some((i) => i.code === 'custom' && i.path.join('.') === 'premiereDuModule'),
    ).toBe(true);
  });
  it('un type de bloc hors liste est refuse', () => {
    expect(() => lireCarte('::: schema-libre\nx\n:::')).toThrow();
  });
  it('une carte mal fermee est refusee, jamais devinee', () => {
    expect(() => lireCarte('::: schema\nx')).toThrow(/non ferme/);
    expect(() => lireCarte('::: schema\n::: capture\n:::\n:::')).toThrow(/imbrique/);
  });
  it('une ouverture seulement en variante b reste visible pour tous', () => {
    const seuleB = LeconSchema.parse({
      ...lecon(),
      noeuds: lireCarte(
        'Corps fictif.\n::: question-libre fente=ouverture variante=b\nQuestion fictive ?\n:::',
      ),
    });
    for (const ouverture of ['a', 'b'] as const) {
      const vus = assembler(seuleB, { ouverture, blocsPourquoi: true, omission: false });
      expect(
        vus.some((n) => n.nature === 'bloc' && n.bloc.attributs['fente'] === 'ouverture'),
      ).toBe(true);
    }
  });
  it('un exemple travaille sans question au membre est refuse', () => {
    const sansQuestion = {
      ...lecon(),
      noeuds: lireCarte(
        '::: exercice etayage=exemple-travaille processus=mauvais issue=gain\nLe replay continue.\n:::',
      ),
    };
    const r = LeconSchema.safeParse(sansQuestion);
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path.join('.') === 'noeuds.0.bloc.texte')).toBe(true);
  });
  it('un module hors liste et une notion hors du module sont refuses', () => {
    expect(LeconSchema.safeParse({ ...lecon(), module: 'module-invente' }).success).toBe(false);
    const r = LeconSchema.safeParse({ ...lecon(), notions: ['prop-firms.notion-fictive'] });
    expect(r.error?.issues.some((i) => i.path.join('.') === 'notions.0')).toBe(true);
  });
  /** L3c B3-05: the slots a member reads under a choice, in file order, as `fente:variante`. */
  const fentesLues = (c: ChoixFentes) =>
    assembler(lecon(), c).flatMap((n) =>
      n.nature === 'bloc' && n.bloc.attributs['fente']
        ? [`${n.bloc.attributs['fente']}:${n.bloc.attributs['variante'] ?? ''}`]
        : [],
    );
  it('assembler montre la seule ouverture choisie, a ou b', () => {
    expect(fentesLues({ ouverture: 'a', blocsPourquoi: false, omission: true })).toEqual([
      'ouverture:a',
    ]);
    expect(fentesLues({ ouverture: 'b', blocsPourquoi: false, omission: true })).toEqual([
      'ouverture:b',
    ]);
  });
  it('assembler cache les blocs pourquoi quand le choix les retire', () => {
    expect(fentesLues({ ouverture: 'a', blocsPourquoi: false, omission: false })).toEqual([
      'ouverture:a',
      'longueur-par-omission:',
    ]);
    expect(fentesLues({ ouverture: 'a', blocsPourquoi: true, omission: false })).toEqual([
      'ouverture:a',
      'blocs-pourquoi:',
      'longueur-par-omission:',
    ]);
  });
  it('assembler omet le piege quand le choix demande l omission', () => {
    expect(fentesLues({ ouverture: 'a', blocsPourquoi: true, omission: true })).toEqual([
      'ouverture:a',
      'blocs-pourquoi:',
    ]);
  });
  it('croisements manquants detectes', () => {
    expect(croisementsManquants([lecon()])).toEqual(['mauvais-processus/gain']);
  });
});
