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

/**
 * A CSS color written in hex, in its long lowercase form: `#000` and `#000000` are one black, and a minified build
 * writes the short one. Null for any other text, so a color never read equals none.
 */
export function couleurHexLongue(texte: string): string | null {
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(texte.trim());
  if (!m) return null;
  const h = m[1]!.toLowerCase();
  return `#${h.length > 4 ? h : [...h].map((c) => c + c).join('')}`;
}

/** The screens that need a served card: those of the member at the notion test and of the one who refused. */
export const ECRANS_AVEC_CARTE: readonly string[] = [
  'module',
  'carte',
  'fin',
  'module-refus',
  'carte-refus',
];

/** Why their two tests are skipped on a base without the course (the course is private: GitHub's base has none). */
export const SANS_COURS =
  'aucune carte servie du module 1 dans cette base : le cours est prive, la base de GitHub n en a aucune';

/**
 * Whether the base serves the course, from its count of served cards of module 1. None: the two tests that need a
 * card are skipped. The real browser (BP_JR set) plays on a base that holds the course: there, none is an error.
 */
export function coursServi(
  cartesServies: number,
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  if (cartesServies > 0) return true;
  if (env.BP_JR?.trim()) throw new Error(`${SANS_COURS} ; le vrai navigateur exige le cours`);
  return false;
}

/** The scans the last test expects, `<screen> <theme>` sorted: those that need a card only when the course is served. */
export function scansAttendus(
  ecrans: readonly string[],
  themes: readonly string[],
  cours: boolean,
): string[] {
  return ecrans
    .filter((e) => cours || !ECRANS_AVEC_CARTE.includes(e))
    .flatMap((e) => themes.map((t) => `${e} ${t}`))
    .sort();
}
