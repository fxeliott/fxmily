/**
 * Contract of the learning log: keys of the learning units, payload of each
 * kind of `LearningEvent`, and the reading of a `LearningQuizAttempt` row as a `Tentative`.
 *
 * contrat : REGLES §12 (the light proof opens the next step ; self-assessment and its cold recall
 * are facts of the member, never a score), §8 ter (Contenu servi, Progression), R l.479 (unitKey
 * forms, 64 characters at most, a Vimeo id is never a key).
 *
 * Pure: no database, no clock, no I/O. A writer parses the payload here, strictly, before
 * a row is written ; an unknown kind or an unknown key is refused, never stored. The Prisma enums
 * `LearningUnitKind`, `UnlockSource` and `LearningEventKind` spell with `_` what the code spells
 * with `-` ; `evenements.test.ts` checks both sides stay equal, value for value.
 */
import { z } from 'zod';

import { AUTO_EVALUATION, REGISTRES } from './adaptation/input';
import { SITUATIONS_MAX } from './dire-non';
import { ActeSchema, ScelleSchema } from './epreuve/regles';
import { CERTITUDES, type Tentative } from './etats';
import { REGLAGES_SIMULATEUR } from './lecon/schema';
import { CLE_PRATIQUE } from './pratique/pratique';
import { OBJECTIFS } from './objectifs';
import {
  chaineOuverte,
  MODULES,
  PARCOURS,
  PREUVES,
  TYPES_ETAPE,
  type ModuleId,
  type TypeEtape,
} from './parcours';
import { RISQUE_MAX, RISQUE_MIN, SYSTEME_IMAGINAIRE } from './simulateur';

/** Width of the `unit_key` column (R l.479): no key the path produces is longer (the test checks). */
export const UNIT_KEY_MAX = 64;
/** Width of the `objectif_id` column: no objective id is longer (the test checks). */
export const OBJECTIF_ID_MAX = 96;

/** Prisma spelling of a code value: enum identifiers carry `_` where the code carries `-`. */
export const versEnum = (valeur: string): string => valeur.replaceAll('-', '_');

/** Values of the three enums, derived from the code lists (single source). */
export const UNIT_KINDS = TYPES_ETAPE.map(versEnum);
export const UNLOCK_SOURCES = PREUVES.map(versEnum);
export const EVENT_KINDS = [
  'unite_deverrouillee',
  'unite_completee',
  'video_declaree_vue',
  'auto_evaluation',
  'rappel',
  'preference_modifiee',
  'exercice_joue',
  'accord_testeur',
  // The reason a member gives to one wrong answer of his, one per attempt.
  'erreur_expliquee',
] as const;

/**
 * The one key of the consent of a test account: every consent is written under it, so the base's unique
 * (member, key) keeps one row, the first, whatever the clicks. A meaning kept forever, like every stored key.
 */
export const CLE_ACCORD = '5c0e6a1d-2f4b-4c8e-9a3d-7b1f0e2c4d6a';
export type EventKind = (typeof EVENT_KINDS)[number];

// ---------------------------------------------------------------------------------------------
// Unit keys

/** Key of a step: `<module>.<type>`, the id `parcours.ts` already gives each step. */
export function cleEtape(module: ModuleId, type: TypeEtape): string {
  return `${module}.${type}`;
}

/**
 * Key of one video of a module: `<module>.video.<cle>`, `cle` being the number written by hand on the video in
 * `parcours.ts`, never its rank: a video remade at the same place takes the next number, so the
 * traces of the old one never name the new one. A number is never reused: the table of the test keeps every key ever
 * written with its video. The first numbers given are the ranks they replaced (CONTRAT-DONNEES.md), so the
 * rows written before read unchanged.
 */
export function cleVideo(module: ModuleId, video: { readonly cle: number }): string {
  return `${module}.video.${video.cle}`;
}

/** The video of a module under a key: by the number written on it, never by its place in the list. */
export function videoDeCle<V extends { readonly cle: number }>(
  module: ModuleId,
  videos: readonly V[],
  unitKey: string,
): V | undefined {
  return videos.find((v) => cleVideo(module, v) === unitKey);
}

/** Every key the path can produce today: one per step, one per video. */
export function clesDuParcours(): readonly string[] {
  return PARCOURS.flatMap((m) => [
    ...m.etapes.map((e) => cleEtape(m.id, e.type)),
    ...m.videos.map((v) => cleVideo(m.id, v)),
  ]);
}

/**
 * Key of the written production of one card, `<module>.carte.<carte>`: built by the SERVER
 * from the served card that carries the block, never received from the client (that whole class of error
 * closed). The card name is checked at load (29 characters at most, the longest module making 64).
 */
export function cleCarte(module: ModuleId, carte: string): string {
  return `${module}.carte.${carte}`;
}
export const RE_CLE_CARTE = new RegExp(`^(?:${MODULES.join('|')})\\.carte\\.[a-z0-9-]+$`);

/** Key of the exam of a module, `epreuve.<module>` (lib/pedagogie/epreuve): no step carries it, only its acts. */
export const cleEpreuve = (module: ModuleId): string => `epreuve.${module}`;
export const moduleDeLEpreuve = (cle: string | null): ModuleId | null =>
  MODULES.find((m) => cle === cleEpreuve(m)) ?? null;

/**
 * Product decision: the completion of his return on the sentence
 * « si... alors » of the module before, `<module>.seance`, under the key of the module it OPENS. Never a step kind:
 * the kinds feed a Prisma enum (`UNIT_KINDS`), and the return is a gate on `module-precedent-franchi` (etats.ts,
 * `seancePassee`). A meaning kept forever, like every stored key.
 */
export function cleSeance(module: ModuleId): string {
  return `${module}.seance`;
}

/**
 * Key of the screen of one review, `<module>.revision` (the module of its question), for its reading trace only
 * (`traces.ts`): no event of the journal carries it. A meaning kept forever, like every stored key.
 */
export function cleRevision(module: ModuleId): string {
  return `${module}.revision`;
}

/** The keys of the returns: one per open module after the first of the chain (the first has no sentence before it). */
export function clesDesSeances(): readonly string[] {
  return chaineOuverte()
    .slice(1)
    .map((m) => cleSeance(m.id));
}

/**
 * A unit key is one the path produces, the key of one return on his sentence, or the key of one card the server built:
 * a pattern let `prop-firms.video.2` through while prop-firms has a single video, so the path
 * keys stay a closed list ; a card key is bounded by the column (`UNIT_KEY_MAX`). The widths are the test's: every
 * produced key fits `UNIT_KEY_MAX`, every objective id fits `OBJECTIF_ID_MAX`.
 */
export const UnitKeySchema = z.union([
  z.enum([...clesDuParcours(), ...clesDesSeances()]),
  z.string().max(UNIT_KEY_MAX).regex(RE_CLE_CARTE),
]);

/**
 * The one unlock the journal stores: the entry seen, on the first step of the chain, written by the
 * server at the gesture « Commencer ». Every other unlock is computed at read
 * time from the proofs (`preuvesDuModule`), never written.
 */
export const CLE_ENTREE = cleEtape(chaineOuverte()[0]!.id, chaineOuverte()[0]!.etapes[0]!.type);
/** An objective id is one of `OBJECTIFS`, nothing else. */
export const ObjectifIdSchema = z.enum(OBJECTIFS.map((o) => o.id));

// ---------------------------------------------------------------------------------------------
// Events: one strict payload per kind

const Vide = z.strictObject({});
const AutoEvaluation = z.strictObject({
  objectifId: ObjectifIdSchema,
  reponse: z.enum(AUTO_EVALUATION),
  contexte: z.enum(['chaud', 'froid']),
  version: z.literal(1),
});
const Rappel = AutoEvaluation.extend({ contexte: z.literal('froid') });
const Preference = z.discriminatedUnion('champ', [
  z.strictObject({ champ: z.literal('registre'), valeur: z.enum(REGISTRES).nullable() }),
  z.strictObject({ champ: z.literal('refusAdaptation'), valeur: z.boolean() }),
  // « Tes choix »: his refusal of the tracking of his reading, beside the one of his reviews.
  z.strictObject({ champ: z.literal('refusSuivi'), valeur: z.boolean() }),
  z.strictObject({ champ: z.literal('toutAfficher'), valeur: z.boolean() }),
  z.strictObject({ champ: z.literal('plusMoi'), valeur: z.boolean() }),
]);

/**
 * A gesture of an exercise of a card (product decision: nothing a member does is lost). Until then the
 * simulator, the twenty futures and the four cases kept nothing, or only in the tab. One row per gesture, never a
 * state: what he set and what he predicted BEFORE seeing, enough to replay what he saw (the seed and the sizing of
 * the simulator draw the same trades again). Never a verdict, never a score. The words of the four cases are the
 * decisions of the served card, which the writer checks ; `version` lets a later form live beside this one.
 */
export const EXERCICES = [
  'simulateur-risque',
  'vingt-avenirs',
  'quatre-cases',
  'dire-non',
  'pratique',
  'scene',
  'fiche',
  'epreuve',
] as const;
const Etiquette = z.string().min(1).max(120);
/**
 * A play of the practice on a real market: the exercise, his choice at each step by rank and the certitude he locked
 * it with. Never a verdict nor a note: the writer judges the choices again against the stored exercise.
 */
const PratiqueJouee = z
  .strictObject({
    exercice: z.literal('pratique'),
    id: z
      .string()
      .max(96)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    choix: z.array(z.number().int().min(0).max(99)).min(1).max(40),
    certitudes: z.array(z.enum(CERTITUDES)).min(1).max(40),
    version: z.literal(1),
  })
  .refine((p) => p.choix.length === p.certitudes.length, {
    message: 'une certitude par choix',
    path: ['certitudes'],
  });
/** A name the app gives, never a text of his: a moment, a field, an answer. */
const Nom = z
  .string()
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const plein = (v: object) => Object.keys(v).length > 0;
/**
 * A moment of a card in scene, as the browser sends it: his answers by name, a rank, a number or a key, never a text.
 * The writer judges each one on the card served (`gesteDeScene`, fiches.ts) and keeps this form, ranks alone, or the
 * next one when the moment fills a sheet.
 */
const MomentDeScene = z.strictObject({
  exercice: z.literal('scene'),
  moment: Nom,
  valeurs: z
    .record(Nom, z.union([z.number(), Nom, z.array(z.union([z.number(), Nom])).max(40)]))
    .refine(plein),
  version: z.literal(1),
});
/**
 * A sheet, or a part of it (fiches.ts): his answers by their keys, whatever the card says later. `moment` is the one of
 * the card that asked, null at the other places.
 */
const FicheRemplie = z.strictObject({
  exercice: z.literal('fiche'),
  fiche: Nom,
  sujet: Nom,
  moment: Nom.nullable(),
  valeurs: z.record(Nom, z.union([z.number(), Nom, z.array(Nom).max(40)])).refine(plein),
  version: z.literal(1),
});
/**
 * One act of an exam, written by the server alone (epreuve/suivi.ts): the passage, the rank of the act in it, the markets drawn
 * for him, by names that say nothing of them, and what he did. Never a verdict: it is worked out again from the acts.
 */
export const EpreuveJoueeSchema = z.strictObject({
  exercice: z.literal('epreuve'),
  passage: z.number().int().min(0).max(999),
  rang: z.number().int().min(0).max(999),
  matins: z.tuple([Nom, Nom]),
  instant: Nom,
  acte: z.union([ActeSchema, ScelleSchema]),
  version: z.literal(1),
});
/** Where a sheet comes back outside a card: an opening, an end, a report of a module, or a visit. */
const RE_CLE_FICHE = new RegExp(
  `^fiche\\.(?:visite|(?:ouverture|fin|compte-rendu)\\.(?:${MODULES.join('|')}))$`,
);
const Exercice = z.discriminatedUnion('exercice', [
  z.strictObject({
    exercice: z.literal('simulateur-risque'),
    reglage: z.enum(REGLAGES_SIMULATEUR),
    dimensionnement: z.enum(['fixe', 'double-apres-perte']),
    risque: z.number().min(RISQUE_MIN).max(RISQUE_MAX),
    graine: z
      .number()
      .int()
      .min(0)
      .max(2 ** 31),
    prediction: z.number().int().min(0).max(SYSTEME_IMAGINAIRE.nombreTrades).nullable(),
    version: z.literal(1),
  }),
  z.strictObject({
    exercice: z.literal('vingt-avenirs'),
    prediction: z.enum(['objectif', 'stop']),
    version: z.literal(1),
  }),
  z.strictObject({
    exercice: z.literal('quatre-cases'),
    gagnant: Etiquette.nullable(),
    perdant: Etiquette.nullable(),
    version: z.literal(1),
  }),
  z.strictObject({
    exercice: z.literal('dire-non'),
    situation: z.number().int().min(1).max(SITUATIONS_MAX),
    choix: z.enum(['passe', 'prends']),
    version: z.literal(1),
  }),
  MomentDeScene,
  FicheRemplie,
]);

/** What an exercise hands to the screen at a gesture: the payload of its row, nothing else. */
export type GesteExercice = z.infer<typeof Exercice>;

/**
 * The reasons a member can give to one of his wrong answers, after its correction:
 * the buttons of the approved words, in their order (four, then « Pas compris » added at the end).
 * The one list: the payload of `erreur_expliquee`, its writer and
 * the screen read it here, so a reason added later touches this line and its test only. A stored
 * key keeps its meaning forever: a reason is added at the end.
 */
export const RAISONS_ERREUR = [
  'oublie',
  'pas-repere',
  'trop-vite',
  'pas-d-accord',
  'pas-compris',
] as const;
export type RaisonErreur = (typeof RAISONS_ERREUR)[number];

/** A declared-watched video is a video key, never a card or a test. */
export const VideoKeySchema = z.enum(clesDuParcours().filter((c) => c.includes('.video.')));

/**
 * Fields every event carries: `eventKey` is a UUID emitted by the client when the question or the
 * unit is shown, so a double submission is one row (unique per member) and a new display is a new
 * row ; `occurredAt` is the client clock, untrusted, validated here and never used as the server
 * time (`recordedAt` is set by the base). The `contentHash` column is never received from the
 * client: the server sets it from the content it served (`FormationContenu.hash`)
 * or leaves it null ; a client that sends it is refused, the object being strict.
 */
const Commun = {
  eventKey: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
};

/**
 * One event as a writer hands it over ; `unitKey` or `objectifId` also fill their own column, for
 * reading by index.
 */
export const EvenementSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('unite_deverrouillee'),
    ...Commun,
    unitKey: z.literal(CLE_ENTREE),
    payload: z.strictObject({ source: z.literal('premiere-visite') }),
  }),
  z.strictObject({
    kind: z.literal('unite_completee'),
    ...Commun,
    unitKey: UnitKeySchema,
    payload: Vide,
  }),
  z.strictObject({
    kind: z.literal('video_declaree_vue'),
    ...Commun,
    unitKey: VideoKeySchema,
    payload: Vide,
  }),
  z.strictObject({
    kind: z.literal('auto_evaluation'),
    ...Commun,
    payload: AutoEvaluation,
  }),
  z.strictObject({ kind: z.literal('rappel'), ...Commun, payload: Rappel }),
  z.strictObject({
    kind: z.literal('preference_modifiee'),
    ...Commun,
    payload: Preference,
  }),
  z
    .strictObject({
      kind: z.literal('exercice_joue'),
      ...Commun,
      // The card that carries the exercise: the writer checks it is served to him, and carries this drawing. A play of
      // the practice on a real market has one key, `pratique`, and names its exercise in its payload.
      unitKey: z.union([
        z.string().max(UNIT_KEY_MAX).regex(RE_CLE_CARTE),
        z.literal(CLE_PRATIQUE),
        z.string().max(UNIT_KEY_MAX).regex(RE_CLE_FICHE),
        z.enum(MODULES.map(cleEpreuve)),
      ]),
      payload: z.union([Exercice, PratiqueJouee, EpreuveJoueeSchema]),
    })
    .refine((e) => (moduleDeLEpreuve(e.unitKey) !== null) === (e.payload.exercice === 'epreuve'), {
      message: 'un acte de l epreuve porte la cle de l epreuve, et lui seul',
      path: ['unitKey'],
    })
    .refine((e) => (e.unitKey === CLE_PRATIQUE) === (e.payload.exercice === 'pratique'), {
      message: 'une partie de la pratique porte la cle pratique, et elle seule',
      path: ['unitKey'],
    })
    .refine((e) => !RE_CLE_FICHE.test(e.unitKey) || e.payload.exercice === 'fiche', {
      message: 'hors d une carte, une fiche et elle seule',
      path: ['unitKey'],
    }),
  // The consent of a test account: its one key, no unit, nothing but its version.
  z.strictObject({
    kind: z.literal('accord_testeur'),
    ...Commun,
    eventKey: z.literal(CLE_ACCORD),
    payload: z.strictObject({ version: z.literal(1) }),
  }),
  // The reason of one wrong answer: no unit, the attempt it explains, one reason of
  // the closed list. The writer reads the attempt among his own and derives the row's event key from it.
  z.strictObject({
    kind: z.literal('erreur_expliquee'),
    ...Commun,
    payload: z.strictObject({
      attemptKey: z.uuid(),
      raison: z.enum(RAISONS_ERREUR),
      version: z.literal(1),
    }),
  }),
]);
export type Evenement = z.infer<typeof EvenementSchema>;

// ---------------------------------------------------------------------------------------------
// Attempts

/** The columns of a `LearningQuizAttempt` row that `etats.ts` reads. */
export type LigneTentative = {
  readonly itemId: string;
  readonly reussie: boolean;
  readonly binaire: boolean;
  readonly contexteNeuf: boolean;
  readonly ordre: number;
  /** Server clock of the answer: the `le` of a `Tentative`, never the client's presentation time. */
  readonly answeredAt: Date;
  /** The certitude column, when the reader selects it ; null on the rows written before it. */
  readonly certitude?: string | null;
};

/** Reads one stored attempt as the `Tentative` of the learning contract: no score, no date other than `le`. */
export function tentativeDepuisLigne(ligne: LigneTentative): Tentative {
  // A value out of the closed list reads as none (the base refuses it anyway, by its CHECK).
  const certitude = CERTITUDES.find((c) => c === ligne.certitude);
  return {
    itemId: ligne.itemId,
    reussie: ligne.reussie,
    binaire: ligne.binaire,
    contexteNeuf: ligne.contexteNeuf,
    le: ligne.answeredAt,
    ordre: ligne.ordre,
    ...(certitude ? { certitude } : {}),
  };
}
