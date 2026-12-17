import { detectAMFViolation } from '@/lib/safety/amf-detection';

/**
 * Profile `pedagogie` of the AMF detector (suite v3, phase 05 ; REGLES §7). The detector is called as
 * it is, never modified, and five labels of bare course vocabulary are removed from its verdict: a
 * lesson may say « tendance haussière » or « RSI survendu » about a past chart without giving advice.
 * `zone_prix`, `chart_pattern` and the instrument token stay active. The verdict is recomputed on the
 * labels that remain, exactly as the detector computes its own (`suspected` = at least one label).
 *
 * Covers three paths only, named here and nowhere else: published course content, AI output rendered
 * to the member, and Eliott's correction comment (applied by phase 09 in
 * `lib/schemas/training-annotation.ts`). No permissive branch lives in `ai-output-gate.ts`.
 *
 * contrat : REGLES §7 (profil pedagogie) ; phase 05 decision, Q4 and E11.
 */
export const LABELS_NEUTRALISES = [
  'tendance_directionnelle',
  'retournement_directionnel',
  'indicateur_technique',
  'survendu_surachete',
  'retracement_pullback',
] as const;

export const CHEMINS_COUVERTS = ['cours-publie', 'sortie-ia-membre', 'correction-eliott'] as const;

export type VerdictProfil = {
  /** At least one label remains once the five are removed: the text is held back. */
  readonly retenu: boolean;
  /** The labels that remain, in the detector's order. */
  readonly labels: readonly string[];
};

const NEUTRES: ReadonlySet<string> = new Set(LABELS_NEUTRALISES);

export function detecterSousProfil(texte: string | null | undefined): VerdictProfil {
  const labels = detectAMFViolation(texte).matchedLabels.filter((l) => !NEUTRES.has(l));
  return { retenu: labels.length > 0, labels };
}
