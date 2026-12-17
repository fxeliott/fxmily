import { describe, expect, it } from 'vitest';

import { etapeOuverte, preuvesDuModule, type ActesModule } from './etats';
import { moduleParcours, PREUVES, type ModuleId, type Preuve, type TypeEtape } from './parcours';
import { TOUS } from './tous-publies.test-aide';

/**
 * Phase 06, E12: a step opens by its `ouvrePar` proof and by nothing else. The table is written by
 * hand from REGLES §12 (never derived from `ouvrePar` itself, or the test would agree with any bug).
 */
const M1: ModuleId = 'independance-education';
const CAS: readonly (readonly [TypeEtape, Preuve])[] = [
  ['video', 'premiere-visite'],
  ['carte', 'video-lue-ou-declaree'],
  ['auto-evaluation', 'interaction-de-carte-soumise'],
  ['question-libre', 'auto-evaluation-deposee'],
  ['test-de-notion', 'question-libre-deposee'],
];

const etape = (type: TypeEtape) => {
  const e = moduleParcours(M1).etapes.find((x) => x.type === type);
  if (!e) throw new Error(`etape absente du module 1 : ${type}`);
  return e;
};

const actes = (soumis: readonly TypeEtape[]): ActesModule => ({
  soumis: new Set(soumis),
  videoValidee: false,
});

describe('etapeOuverte, module 1', () => {
  it('le module 1 chaîne exactement les cinq étapes de la table, dans cet ordre', () => {
    expect(moduleParcours(M1).etapes.map((e) => e.type)).toEqual(CAS.map(([t]) => t));
  });

  it.each(CAS)('%s : ouverte par sa preuve %s', (type, preuve) => {
    expect(etapeOuverte(etape(type), new Set([preuve]))).toBe(true);
  });

  it.each(CAS)('%s : fermée sans aucune preuve', (type) => {
    expect(etapeOuverte(etape(type), new Set())).toBe(false);
  });

  it.each(CAS)('%s : fermée par toutes les autres preuves que %s', (type, preuve) => {
    const autres = new Set(PREUVES.filter((p) => p !== preuve));
    expect(etapeOuverte(etape(type), autres)).toBe(false);
  });
});

describe('preuvesDuModule', () => {
  it('première visite : la vidéo du module 1 est ouverte sans aucun acte', () => {
    const p = preuvesDuModule(M1, {}, TOUS);
    expect(etapeOuverte(etape('video'), p)).toBe(true);
    expect(etapeOuverte(etape('carte'), p)).toBe(false);
  });

  it('chaque étape soumise ouvre la suivante, un test échoué compris', () => {
    const p = preuvesDuModule(M1, { [M1]: actes(['video', 'carte', 'auto-evaluation']) }, TOUS);
    expect(etapeOuverte(etape('question-libre'), p)).toBe(true);
    expect(etapeOuverte(etape('test-de-notion'), p)).toBe(false);
  });

  it('un acte hors ordre n ouvre rien au-delà de la première étape fermée', () => {
    const p = preuvesDuModule(M1, { [M1]: actes(['question-libre']) }, TOUS);
    expect(etapeOuverte(etape('test-de-notion'), p)).toBe(false);
    expect(etapeOuverte(etape('carte'), p)).toBe(false);
  });

  it('module 2 : fermé tant que la dernière étape du module 1 n est pas soumise', () => {
    const m2: ModuleId = 'parametres-tradingview';
    const premiere = moduleParcours(m2).etapes[0]!;
    expect(premiere.ouvrePar).toBe('module-precedent-franchi');
    const avant = preuvesDuModule(m2, { [M1]: actes(['video', 'carte']) }, TOUS);
    expect(etapeOuverte(premiere, avant)).toBe(false);
    const fini = actes(['video', 'carte', 'auto-evaluation', 'question-libre', 'test-de-notion']);
    // Product decision: module 1 ended, module 2 waits for his return on his sentence first.
    expect(etapeOuverte(premiere, preuvesDuModule(m2, { [M1]: fini }, TOUS))).toBe(false);
    const apres = preuvesDuModule(
      m2,
      { [M1]: fini, [m2]: { ...actes([]), seanceRangee: true } },
      TOUS,
    );
    expect(etapeOuverte(premiere, apres)).toBe(true);
  });

  it('un module à venir n a aucune preuve', () => {
    expect(preuvesDuModule('gestion-du-risque', {}, TOUS).size).toBe(0);
  });
});
