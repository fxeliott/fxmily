/**
 * V4-A7: the pure parts of the axe spec of the formation (pedagogie-a11y.spec.ts), apart so the bench judges them
 * (formation-a11y-spec.test.ts) before the real browser runs: the rows of a member in the order the app writes them,
 * the lines of the summary, and the folders it is written in.
 */
import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { CLE_ENTREE, EvenementSchema, cleEtape, type Evenement } from '@/lib/pedagogie/evenements';

export const MODULE_A11Y = 'independance-education';
export const DOSSIER_A11Y = path.join('test-results', 'a11y');

/**
 * A member whose module 1 stands at its notion test, as the app writes him: first his choice of the tracking (the
 * screen « Avant de commencer », `changerPreference`: its event `preference_modifiee` of field `refusSuivi`), for the
 * app writes the entry only once he has chosen (`EntreeCommencer`, formation/page.tsx) ; then the entry ; then the four
 * steps. One minute apart, in that order ; each event checked by EvenementSchema.
 */
export function evenementsJusquAuTest(suiviRefuse: boolean, debut: number): Evenement[] {
  return [
    { kind: 'preference_modifiee', payload: { champ: 'refusSuivi', valeur: suiviRefuse } },
    { kind: 'unite_deverrouillee', unitKey: CLE_ENTREE, payload: { source: 'premiere-visite' } },
    ...(['video', 'carte', 'auto-evaluation', 'question-libre'] as const).map((type) => ({
      kind: 'unite_completee',
      unitKey: cleEtape(MODULE_A11Y, type),
      payload: {},
    })),
  ].map((e, i) =>
    EvenementSchema.parse({
      ...e,
      eventKey: randomUUID(),
      occurredAt: new Date(debut + i * 60 * 1000).toISOString(),
    }),
  );
}

export interface Violation {
  id: string;
  impact: string;
  help: string;
  nodes: number;
  dansFormation: number;
  sampleTarget: string;
}

/**
 * The contrasts axe could not settle (its « incomplete » of color-contrast: a ground in a gradient, a color-mix or a
 * translucent layer), by their first target: a « 0 violation » never hides a contrast never judged.
 */
export const contrastesNonTranches = (
  incomplets: ReadonlyArray<{
    id: string;
    nodes: ReadonlyArray<{ target?: ReadonlyArray<unknown> }>;
  }>,
): string[] =>
  incomplets
    .filter((r) => r.id === 'color-contrast')
    .flatMap((r) => r.nodes.map((n) => String(n.target?.[0] ?? '')));

/** The lines of one screen in one theme: its count, each violation named, then each contrast left unsettled. */
export function lignesDuResume(
  ecran: string,
  theme: string,
  adresse: string,
  violations: readonly Violation[],
  nonTranches: readonly string[],
): string[] {
  return [
    `${ecran} (${theme}) ${adresse} : ${violations.length} violation(s) ; ${nonTranches.length} contraste(s) non tranche(s) par axe`,
    ...violations.map(
      (v) =>
        `  - ${v.impact} ${v.id} : ${v.nodes} noeud(s), dont ${v.dansFormation} dans la formation ; ${v.help} ; ex. ${v.sampleTarget}`,
    ),
    ...nonTranches.map((cible) => `  ? color-contrast non tranche : ${cible}`),
  ];
}

/** Where the summary is written: test-results/a11y always, and the folder BP_JR names when the real browser sets it. */
export function dossiersDuResume(env: Readonly<Record<string, string | undefined>>): string[] {
  const jr = env.BP_JR?.trim();
  return jr ? [DOSSIER_A11Y, jr] : [DOSSIER_A11Y];
}
