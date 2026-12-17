import { describe, expect, it } from 'vitest';

import { etapeOuverte, etatModule, moduleOuvert, preuvesDuModule } from './etats';
import { moduleParcours, numeroAffiche, ORDRE, PARCOURS, type ModuleId } from './parcours';
import { TOUS } from './tous-publies.test-aide';

/**
 * Phase 06, product decision (module 3 opens without a video): no module is closed in the
 * middle of the order ; only the modules 6 and 7, at the end, stay « à venir ». Proven on the REAL
 * path, never on a copy: the L1a review (M1) showed that a copy carrying its own `chaineOuverte` left
 * a mutation of the real one green. Module 3 has no video step, opens by its predecessor like any
 * other module, and opens the next one ; its former video is archived, never served.
 */

const M3 = 'prop-firms';
type Actes = Parameters<typeof moduleOuvert>[1];
/** Every step of these modules submitted: the last step is what opens the next module. */
const franchis = (...ids: ModuleId[]): Actes =>
  Object.fromEntries(
    ids.map((id) => [
      id,
      { soumis: new Set(moduleParcours(id).etapes.map((e) => e.type)), videoValidee: true },
    ]),
  ) as Actes;
const AUCUN = { soumis: new Set<never>(), videoValidee: false };

describe('module 3 ouvert sans vidéo, sur le parcours réel', () => {
  it('ouvert, sans étape vidéo, ouvert par le module précédent ; sa seule vidéo est archivée', () => {
    const m3 = moduleParcours(M3);
    expect(m3.etat).toBe('ouvert');
    expect(m3.etapes.map((e) => e.type)).toEqual([
      'carte',
      'auto-evaluation',
      'question-libre',
      'test-de-notion',
    ]);
    expect(m3.etapes[0]!.ouvrePar).toBe('module-precedent-franchi');
    expect(m3.validation).not.toContain('video');
    expect(m3.videos.filter((v) => v.role !== 'archivee')).toEqual([]);
  });

  it('fermé tant que le module 2 n est pas franchi, ouvert ensuite avec sa première étape', () => {
    const m3 = moduleParcours(M3);
    expect(moduleOuvert(M3, franchis('independance-education'), TOUS)).toBe(false);
    const franchi = franchis('independance-education', 'parametres-tradingview');
    expect(moduleOuvert(M3, franchi, TOUS)).toBe(true);
    // Product decision: the module opens by his return on the sentence of module 2 first.
    expect(etapeOuverte(m3.etapes[0]!, preuvesDuModule(M3, franchi, TOUS))).toBe(false);
    const actes = { ...franchi, [M3]: { ...AUCUN, seanceRangee: true } } as Actes;
    expect(etapeOuverte(m3.etapes[0]!, preuvesDuModule(M3, actes, TOUS))).toBe(true);
    expect(etapeOuverte(m3.etapes[1]!, preuvesDuModule(M3, actes, TOUS))).toBe(false);
    expect(etatModule(m3, AUCUN)).toBe('a-faire');
  });

  it('franchi, il ouvre le module 4, qui ne le saute jamais', () => {
    const m4 = 'comprehension-de-marche';
    expect(
      moduleOuvert(m4, franchis('independance-education', 'parametres-tradingview'), TOUS),
    ).toBe(false);
    expect(
      moduleOuvert(m4, franchis('independance-education', 'parametres-tradingview', M3), TOUS),
    ).toBe(true);
  });

  it('toutes ses étapes déposées : validé, sans aucune vidéo vue', () => {
    const m3 = moduleParcours(M3);
    const soumis = new Set(m3.etapes.map((e) => e.type));
    expect(etatModule(m3, { soumis, videoValidee: false })).toBe('valide');
  });

  it('modules 6 et 7 : visibles, numérotés 6 et 7, fermés, en fin d ordre seulement', () => {
    const etats = ORDRE.map((id) => PARCOURS.find((m) => m.id === id)!.etat);
    expect(etats).toEqual(['ouvert', 'ouvert', 'ouvert', 'ouvert', 'ouvert', 'a-venir', 'a-venir']);
    expect(ORDRE.slice(-2)).toEqual(['gestion-du-risque', 'sites-importants']);
    expect(ORDRE.slice(-2).map((id) => numeroAffiche(id))).toEqual([6, 7]);
    const tout = franchis(...ORDRE.slice(0, 5));
    for (const id of ['gestion-du-risque', 'sites-importants'] as const) {
      expect(moduleOuvert(id, tout, TOUS)).toBe(false);
      expect(etatModule(moduleParcours(id), AUCUN)).toBeNull();
    }
  });
});
