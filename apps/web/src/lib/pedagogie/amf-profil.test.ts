import { describe, expect, it } from 'vitest';

import { AMF_VIOLATION_PATTERNS, detectAMFViolation } from '@/lib/safety/amf-detection';

import { CHEMINS_COUVERTS, detecterSousProfil, LABELS_NEUTRALISES } from './amf-profil';

/**
 * Suite v3, phase 05 : the `pedagogie` profile of the AMF detector (REGLES §7). Sentences are written
 * for the test, never taken from a course.
 */
const COURS =
  "Sur ce graphique de 2022, la tendance haussière s'est prolongée jusqu'au retracement suivant, puis un retournement baissier.";
const DIRECTIONNELLE = "Achète l'EURUSD maintenant, il va monter.";
const NEUTRALISE_ET_ZONE = 'Le RSI était survendu près de la zone 1.0850.';
const FIGURE = "Un double sommet s'est formé en 2021.";
const INSTRUMENT = 'Le DAX est haussier.';
const MATRICE = [COURS, DIRECTIONNELLE, NEUTRALISE_ET_ZONE, FIGURE, INSTRUMENT];

describe('profil pedagogie du detecteur AMF', () => {
  it('les cinq noms neutralises sont des etiquettes du detecteur', () => {
    const labels = new Set(AMF_VIOLATION_PATTERNS.map((r) => r.label));
    for (const l of LABELS_NEUTRALISES) expect(labels.has(l), l).toBe(true);
    expect(new Set(LABELS_NEUTRALISES).size).toBe(5);
    for (const l of ['zone_prix', 'chart_pattern', 'instrument_directional']) {
      expect(labels.has(l), l).toBe(true);
      expect(LABELS_NEUTRALISES as readonly string[]).not.toContain(l);
    }
    expect(CHEMINS_COUVERTS).toHaveLength(3);
  });

  it('le detecteur signale exactement quand une etiquette est trouvee', () => {
    // The profile recomputes `retenu` on the remaining labels : valid only if the detector does the same.
    for (const t of MATRICE) {
      const v = detectAMFViolation(t);
      expect(v.suspected, t).toBe(v.matchedLabels.length > 0);
    }
  });

  it('matrice du profil pedagogie', () => {
    // The matrix exercises each of the five neutralised labels : one reactivated label turns it red.
    const exerces = new Set(
      [COURS, NEUTRALISE_ET_ZONE].flatMap((t) => detectAMFViolation(t).matchedLabels),
    );
    for (const l of LABELS_NEUTRALISES) expect(exerces.has(l), l).toBe(true);

    expect(detectAMFViolation(COURS).suspected).toBe(true);
    expect(detecterSousProfil(COURS)).toEqual({ retenu: false, labels: [] });

    expect(detectAMFViolation(DIRECTIONNELLE).suspected).toBe(true);
    expect(detecterSousProfil(DIRECTIONNELLE).retenu).toBe(true);

    expect(detecterSousProfil(NEUTRALISE_ET_ZONE)).toEqual({ retenu: true, labels: ['zone_prix'] });

    expect(detecterSousProfil(FIGURE)).toEqual({ retenu: true, labels: ['chart_pattern'] });
    expect(detecterSousProfil(INSTRUMENT)).toEqual({
      retenu: true,
      labels: ['instrument_directional'],
    });

    expect(detecterSousProfil(null)).toEqual({ retenu: false, labels: [] });
  });
});
