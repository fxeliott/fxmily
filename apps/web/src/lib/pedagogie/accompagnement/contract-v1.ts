/**
 * Contract v1 of the pedagogy accompaniment (suite v3, phase 03, U5).
 *
 * contrat : REGLES §13 (an asynchronous pass, never a chat ; four prohibitions ; pointers, never
 * corpus text ; eight guards in order ; five moments of intervention), §6 (what is read of a
 * member), §7 (the app teaches, it never advises), §12 ("the app knows me" is proven, never
 * declared), AI Act art. 50 (the member is told he reads an AI), D8, D9, D19.
 *
 * This file DESCRIBES the pass ; it never executes anything: no model call, no process, no
 * network. `composerEntree` is the pure step that turns dated facts into what the model may read:
 * dates, counts of absence and outcomes never cross it. Phase 12's `buildPack(source, memberRef,
 * budget)` (REGLES §13) loads the facts and calls it. The pack a pass returns has no field that
 * writes a state, a tier or an unlock: only `etats.ts` decides those.
 */
import { z } from 'zod';

import {
  AdaptationInputSchema,
  BORNES_ADAPTATION,
  projeterProfil,
  type AdaptationInput,
  type ProfilBrut,
} from '../adaptation/input';
import { formulesInterdites, type FormuleInterdite } from '../constants';
import { COPY } from '../copy';
import { etatNotion, rappelDu, type Tentative } from '../etats';
import { MODULES } from '../parcours';
import { QUESTION_KEY_MAX, RE_QUESTION_KEY } from '../question-libre';

/** The four prohibitions of REGLES §13, named once. */
export const INTERDITS = [
  'pas-de-chat',
  'pas-d-ia-au-runtime',
  'aucun-delai-promis',
  'aucun-fil',
] as const;

/** The five moments a pass may intervene, derived from data, never from a timer (REGLES §13). */
export const EVENEMENTS = [
  'apres-video-declaree-vue',
  'entree-module',
  'apres-reponse-libre',
  'apres-correction',
  'retour-apres-absence',
] as const;

/** The eight guards of REGLES §13, in the order phase 12 applies them before persisting. */
export const GARDES = [
  'zod-strict',
  'evidence-verbatim',
  'pointeurs',
  'crise-amf',
  'clinique',
  'ponctuation',
  'longueur',
  'prenom',
] as const;

/** Sources a pack may be built from: one implementation now, reserved tags later (REGLES §13). */
export const SOURCES = ['pedagogie'] as const;
export const SOURCES_RESERVEES = ['ichor', 'app'] as const;

/** Copy key of the AI disclosure shown from the first interaction (AI Act art. 50). */
export const CLE_DIVULGATION = 'ia.divulgation' as const satisfies keyof typeof COPY;

/** A pointer into the knowledge base, resolved at render time in an attributed block (REGLES §13). */
export const PointeurSchema = z
  .object({
    videoId: z.string().regex(/^[0-9]{6,12}$/),
    versionCorpus: z.string().regex(/^[0-9a-f]{7,64}$/),
    tDebut: z.number().int().nonnegative(),
    tFin: z.number().int().positive(),
    notionId: z.string().regex(/^[a-z0-9-]+\.[a-z0-9-]+$/),
  })
  .strict()
  .refine((p) => p.tFin > p.tDebut, { message: 'tFin apres tDebut', path: ['tFin'] });

const texte = z.string().min(1).max(600);

/**
 * A question names its consumer: no field is collected without a named consumer (REGLES §6). The
 * registry of consumers belongs to phase 12 ; this contract only fixes the form of the name.
 */
export const QuestionSchema = z
  .object({
    cle: z.string().regex(/^[a-z0-9-]+$/),
    texte,
    consommateur: z.string().regex(/^[a-z][a-z0-9.-]+$/),
  })
  .strict();

/**
 * The key of a served free question, `<module>.<id>`: the one grammar of `question-libre.ts`, the one
 * the card and the action derive (L1b, step 1 ; audit K4 n°6: a bare `[a-z0-9-]+` refused every key).
 */
const QuestionKeySchema = z.string().max(QUESTION_KEY_MAX).regex(RE_QUESTION_KEY);

/** An answer to a free answer carries the three parts of an informative feedback (Hattie and Timperley 2007). */
export const ReponseSchema = z
  .object({
    questionKey: QuestionKeySchema,
    objectifVise: texte,
    ecartConstate: texte,
    prochaineAction: texte,
    exemples: z.array(PointeurSchema).max(3),
  })
  .strict();

/** A summary of what the member wrote, each sentence backed by his own verbatim words (REGLES §12, §13). */
export const ResumeSchema = z
  .object({ texte, evidence: z.array(z.string().min(1).max(250)).min(1).max(5) })
  .strict();

/** The typed pack one pass returns for one member (REGLES §13, Sorties). No state field, ever. */
const CHAMPS_PAQUET = {
  version: z.literal('v1'),
  source: z.enum(SOURCES),
  evenement: z.enum(EVENEMENTS),
  redigePar: z.literal('accompagnement-fxmily'),
  questions: z.array(QuestionSchema).max(3),
  relances: z.array(QuestionSchema).max(2),
  exemples: z.array(PointeurSchema).max(3),
  resume: ResumeSchema.nullable(),
  reponses: z.array(ReponseSchema).max(50),
  notesEliott: z.array(z.string().min(1).max(600)).max(5),
};
export const PaquetSchema = z.object(CHAMPS_PAQUET).strict();
export type Paquet = z.infer<typeof PaquetSchema>;

/**
 * Forbidden formulas found in the member-facing texts of a pack (notes for Eliott excluded). Phase 12
 * applies it inside the `crise-amf` guard, next to the AMF screen: one formula rejects the whole pack.
 */
export function formulesDuPaquet(p: Paquet): FormuleInterdite[] {
  const textes = [
    ...p.questions.map((q) => q.texte),
    ...p.relances.map((q) => q.texte),
    ...(p.resume ? [p.resume.texte] : []),
    ...p.reponses.flatMap((r) => [r.objectifVise, r.ecartConstate, r.prochaineAction]),
  ];
  return [...new Set(textes.flatMap(formulesInterdites))];
}

/** Replay reports one pass reads at most, the most recent ones. */
export const COMPTES_RENDUS_MAX = 20;

/** What a pass is about: the module, the card and the notions in play, and the free answer it answers. */
export const SujetSchema = z
  .object({
    module: z.enum(MODULES),
    carte: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .nullable(),
    notionIds: z.array(z.string().regex(/^[a-z0-9-]+\.[a-z0-9-]+$/)).max(20),
    questionKey: QuestionKeySchema.nullable(),
  })
  .strict();
export type Sujet = z.infer<typeof SujetSchema>;

/** Dated facts about one member, as phase 12 loads them, every list oldest first. Nothing crosses as is. */
export type FaitsMembre = {
  readonly profil: ProfilBrut;
  readonly entretien: AdaptationInput['entretien'];
  readonly autoEvaluations: AdaptationInput['autoEvaluations'];
  readonly routine: AdaptationInput['routine'];
  readonly corrections: AdaptationInput['corrections'];
  readonly reponsesLibres: readonly string[];
  /**
   * A replay report. Only its sealed ex-ante part (the process) crosses ; its ex-post part and its
   * outcome in R never do, so no answer can react to the outcome (REGLES §8 quinquies ①).
   */
  readonly comptesRendus: readonly {
    readonly exAnte: string;
    readonly exPost?: string;
    readonly resultatR?: number | null;
  }[];
  readonly tentatives: Readonly<Record<string, readonly Tentative[]>>;
  readonly refusAdaptation: boolean;
};

export const EntreeSchema = z
  .object({
    evenement: z.enum(EVENEMENTS),
    sujet: SujetSchema,
    adaptation: AdaptationInputSchema,
    comptesRendus: z
      .array(
        z
          .object({
            nonFiable: z.literal(true),
            provenance: z.literal('compte-rendu'),
            texte: z.string().min(1).max(4000),
          })
          .strict(),
      )
      .max(COMPTES_RENDUS_MAX),
    gardes: z
      .array(z.enum(GARDES))
      .refine((g) => g.length === GARDES.length && g.every((x, i) => x === GARDES[i]), {
        message: 'les huit gardes, dans leur ordre',
      }),
    divulgation: z.literal(CLE_DIVULGATION),
  })
  .strict();
export type Entree = z.infer<typeof EntreeSchema>;

/** The most recent `n` items of a list passed oldest first. */
const recents = <T>(l: readonly T[], n: number): T[] => l.slice(Math.max(0, l.length - n));

/**
 * What the model may read for one pass. Pure and deterministic at a fixed `maintenant`: attempts
 * become a state and a recall boolean per notion ; free texts are wrapped as untrusted ; every list
 * keeps its most recent items within its bound, so a long practice never makes the pass fail ; the
 * ex-post part and the outcome of a replay, and every date, stay behind. Parsed strictly before it leaves.
 */
export function composerEntree(
  evenement: (typeof EVENEMENTS)[number],
  sujet: Sujet,
  faits: FaitsMembre,
  maintenant: Date,
): Entree {
  const demontre = Object.keys(faits.tentatives)
    .sort()
    .map((notionId) => {
      const t = faits.tentatives[notionId] ?? [];
      return { notionId, etat: etatNotion(t), rappelDu: rappelDu(t, maintenant) };
    });
  return EntreeSchema.parse({
    evenement,
    sujet,
    adaptation: {
      ...projeterProfil(faits.profil),
      entretien: faits.entretien,
      autoEvaluations: recents(faits.autoEvaluations, BORNES_ADAPTATION.autoEvaluations),
      routine: faits.routine,
      corrections: recents(faits.corrections, BORNES_ADAPTATION.corrections),
      reponsesLibres: recents(faits.reponsesLibres, BORNES_ADAPTATION.reponsesLibres).map((t) => ({
        nonFiable: true,
        provenance: 'reponse-libre',
        texte: t,
      })),
      demontre: recents(demontre, BORNES_ADAPTATION.demontre),
      refusAdaptation: faits.refusAdaptation,
    },
    comptesRendus: recents(faits.comptesRendus, COMPTES_RENDUS_MAX).map((c) => ({
      nonFiable: true,
      provenance: 'compte-rendu',
      texte: c.exAnte,
    })),
    gardes: [...GARDES],
    divulgation: CLE_DIVULGATION,
  });
}
