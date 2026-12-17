/**
 * Adaptation input of the pedagogy module (suite v3, phase 03, U4).
 *
 * contrat : REGLES §6 (closed `AdaptationInput`: what the app and the AI read of a member ; never
 * a field its firewall closes, named there and searched by the phase 03 gate ; a refusal leads to
 * a neutral path), §8 ter (Adaptation: slots only, member choice > profile > default), §12 (the
 * learning stage is never a router), D19.
 *
 * Two steps, never one: `projeterProfil` reads the raw Prisma JSON with the house `safeParse`
 * pattern (lib/calendar/service.ts) and lets only the closed enum literals cross ; then
 * `AdaptationInputSchema` parses the projected object strictly at the boundary. Member free text
 * (profile evidence, free answers) crosses only wrapped as untrusted, and no pure function reads it.
 * What was demonstrated enters as a state and a boolean per notion, never as a date or a count.
 */
import { z } from 'zod';

import {
  axesStructuredSchema,
  coachingToneSchema,
  learningStageSchema,
} from '@/lib/schemas/onboarding-interview';

import { ETATS_NOTION } from '../etats';
import { CHOIX_NEUTRE, type ChoixFentes, type Lecon, type Variante } from '../lecon/schema';
import { MODULES } from '../parcours';

export const REGISTRES = ['direct', 'pedagogique', 'socratique'] as const;
export const STADES = ['mechanical', 'subjective', 'intuitive'] as const;
export const STATUTS_ENTRETIEN = ['started', 'in_progress', 'completed', 'abandoned'] as const;
export const AUTO_EVALUATION = ['je-sais-le-faire', 'pas-encore', 'je-ne-sais-pas'] as const;

const NOTION_ID = /^[a-z0-9-]+\.[a-z0-9-]+$/;
const OBJECTIF_ID = /^[a-z0-9-]+\.[a-z0-9-]+$/;

/** Member text, always wrapped: its provenance travels with it and nothing obeys it. */
export const NonFiableSchema = z
  .object({
    nonFiable: z.literal(true),
    provenance: z.enum(['profil', 'reponse-libre', 'compte-rendu']),
    texte: z.string().min(1).max(4000),
  })
  .strict();

/**
 * Bounds of what one adaptation input carries. The facts are passed oldest first and only the most
 * recent cross (composerEntree slices) : practice never ends (D16), a bound must never make a pass fail.
 */
export const BORNES_ADAPTATION = {
  autoEvaluations: 200,
  corrections: 200,
  reponsesLibres: 50,
  demontre: 500,
} as const;

const CHAMPS_ADAPTATION = {
  registre: z.enum(REGISTRES).nullable(),
  stade: z.enum(STADES).nullable(),
  axes: z
    .array(
      z
        .object({
          dimensionId: z.string().regex(/^[a-z][a-z0-9_-]{2,63}$/),
          priority: z.number().int().min(1).max(5),
          evidence: z.array(NonFiableSchema).max(5),
        })
        .strict(),
    )
    .max(5),
  entretien: z.enum(STATUTS_ENTRETIEN).nullable(),
  /** The three-state self-assessments of the `formation` axis (REGLES §12, end of module). */
  autoEvaluations: z
    .array(
      z
        .object({ objectifId: z.string().regex(OBJECTIF_ID), reponse: z.enum(AUTO_EVALUATION) })
        .strict(),
    )
    .max(BORNES_ADAPTATION.autoEvaluations),
  /** The routine of the practice way: only whether the member paused it (REGLES §12). */
  routine: z.object({ enPause: z.boolean() }).strict().nullable(),
  /** Eliott's correction labels, closed form without any result (REGLES §6). */
  corrections: z
    .array(
      z
        .object({
          moduleId: z.enum(MODULES),
          notionIds: z.array(z.string().regex(NOTION_ID)).max(20),
        })
        .strict(),
    )
    .max(BORNES_ADAPTATION.corrections),
  reponsesLibres: z.array(NonFiableSchema).max(BORNES_ADAPTATION.reponsesLibres),
  /** What the member demonstrated at "Vérifie ce que tu sais faire", per notion: never a date. */
  demontre: z
    .array(
      z
        .object({
          notionId: z.string().regex(NOTION_ID),
          etat: z.enum(ETATS_NOTION),
          rappelDu: z.boolean(),
        })
        .strict(),
    )
    .max(BORNES_ADAPTATION.demontre),
  /** The member refused the adaptation: the path is neutral (REGLES §6). */
  refusAdaptation: z.boolean(),
};
export const AdaptationInputSchema = z.object(CHAMPS_ADAPTATION).strict();
export type AdaptationInput = z.infer<typeof AdaptationInputSchema>;

/** Raw profile columns as Prisma returns them (Json? columns, null on legacy rows). */
export type ProfilBrut = {
  readonly coachingTone: unknown;
  readonly learningStage: unknown;
  readonly axesStructured: unknown;
};

/**
 * Projection of the raw profile: each dimension through its own schema by safeParse, only the
 * closed literal crosses ; rationale never crosses ; evidence crosses wrapped as untrusted.
 * Garbage or a legacy row degrades to null, never throws.
 */
export function projeterProfil(
  brut: ProfilBrut,
): Pick<AdaptationInput, 'registre' | 'stade' | 'axes'> {
  const ton = coachingToneSchema.safeParse(brut.coachingTone);
  const stade = learningStageSchema.safeParse(brut.learningStage);
  const axes = axesStructuredSchema.safeParse(brut.axesStructured);
  return {
    registre: ton.success ? ton.data.register : null,
    stade: stade.success ? stade.data.stage : null,
    axes: axes.success
      ? axes.data.map((a) => ({
          dimensionId: a.dimensionId,
          priority: a.priority,
          evidence: a.evidence.map((texte) => ({
            nonFiable: true as const,
            provenance: 'profil' as const,
            texte,
          })),
        }))
      : [],
  };
}

/** Opening variant per declared register: the objective first, or a question first. */
const VARIANTE_PAR_REGISTRE: Readonly<Record<(typeof REGISTRES)[number], Variante>> = {
  direct: 'a',
  pedagogique: 'a',
  socratique: 'b',
};

/** The member's own override, from the "show everything" button of a lesson. */
export type ChoixMembre = { readonly toutAfficher: boolean };

/**
 * Slots of one lesson for one member. What is declared (the register) only picks the opening.
 * What is demonstrated shortens: why-blocks and omissible blocks are hidden only when every notion
 * of the card is acquired with no recall due. The learning stage, the axes and every free text are
 * never read here. The member's choice wins over the profile, the profile over the default.
 */
export function choisirFentes(
  lecon: Lecon,
  entree: AdaptationInput | null,
  choix?: ChoixMembre,
): ChoixFentes {
  if (!entree || entree.refusAdaptation) return CHOIX_NEUTRE;
  const parNotion = new Map(entree.demontre.map((d) => [d.notionId, d]));
  const acquises = lecon.notions.every((n) => {
    const d = parNotion.get(n);
    return d !== undefined && d.etat === 'acquise' && !d.rappelDu;
  });
  const raccourcir = acquises && !choix?.toutAfficher;
  return {
    ouverture: entree.registre ? VARIANTE_PAR_REGISTRE[entree.registre] : CHOIX_NEUTRE.ouverture,
    blocsPourquoi: !raccourcir,
    omission: raccourcir,
  };
}
