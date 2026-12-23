/**
 * Contract of a trace: how one card was read or one video watched during one slice of time, as the browser sends it
 * to `POST /formation/geste` inside `{ "trace": ... }` (the body stays bounded at 2048 characters ; a video trace of
 * `PLAGES_MAX` ranges fits, the test measures it). The measure is a closed list of numbers and booleans: no text, no
 * mouse position, no click can be kept by mistake. A field more is refused, and so is a `contentHash`: the
 * server sets it from the card it served, never the browser.
 *
 * `traceKey` is drawn by the browser once per slice (a resend writes nothing), `visite` once per page load or video
 * frame started ; `occurredAt` is the browser clock, untrusted, as in `evenements.ts`. A card key is
 * `<module>.carte.<carte>`, a video key `<module>.video.<cle>` (the number written on the video in the path, never its
 * rank): never a Vimeo id. Neither its notions nor a fingerprint are received: the server reads them.
 *
 * Two forms live side by side (`schema_version`). Form 2 adds to a card why its slice ended and when his last gesture
 * was, to a video its longest pause, and the kind `ecran` (the test of a module, a review: opened, then left or sent).
 * Form 1 is still accepted: a tab opened before the update sends it. The writer keeps form 2 only for a member who
 * accepted words that announce it (`mots-du-suivi.ts`, `formeAnnoncee`).
 *
 * Pure: no database, no clock, no I/O. The one writer is `noter-trace.ts` ; nothing reads a trace to open a step.
 */
import { z } from 'zod';

import { COMPTE, MS } from './deroule';
import { cleEtape, cleRevision, RE_CLE_CARTE, UNIT_KEY_MAX, VideoKeySchema } from './evenements';
import { MODULES } from './parcours';

/**
 * The kinds of `learning_traces` (its list constraint in the migrations says the same). `reponse` is
 * written by the server alone (`noter-deroule.ts`: how he answered, under his consent): `TraceSchema` below does not
 * know it, so a browser can never send one.
 */
export const TRACE_KINDS = ['carte', 'video', 'reponse', 'ecran'] as const;
export type TraceKind = (typeof TRACE_KINDS)[number];
/**
 * The one place that says whether a member is followed before he chooses: true = not followed until he accepts. The
 * product decision: a fine measure of how he reads and watches needs his consent first (article 82 of the French
 * data protection law). The column default of `formation_preferences.suivi_refuse` says the same (a test pins both).
 */
export const SUIVI_REFUSE_PAR_DEFAUT = true;
export const PLAGES_MAX = 40;

// Durations and counts are bounded by the rules of the déroulé of an answer (`MS`, `COMPTE` of `deroule.ts`), read
// there, never copied. A second of a video, under the same 30 days.
const SECONDE = z.number().int().min(0).max(2_592_000);

/** One range watched, `[debut, fin]` in whole seconds: a range that ends before it starts is refused. */
const Plage = z.tuple([SECONDE, SECONDE]).refine(([debut, fin]) => debut <= fin);

/**
 * A card key the server could have built (`cleCarte` of `evenements.ts`, checked by its own pattern) ; a video key
 * is one of the path (`VideoKeySchema`, the declared-watched video of `evenements.ts`), so a rank beyond the videos
 * of a module is refused.
 */
const CleCarte = z.string().max(UNIT_KEY_MAX).regex(RE_CLE_CARTE);

/** The step screens followed like a card: the test of a module, and one review of a question of that module. */
const CleEcran = z.enum(MODULES.flatMap((m) => [cleEtape(m, 'test-de-notion'), cleRevision(m)]));

/**
 * Why a slice ended: the page left, the page hidden, five minutes without a gesture ; `envoyee`, for a step screen
 * only: he sent his answers. Never « distracted »: the app does not know it.
 */
export const CAUSES_DE_FIN = ['quittee', 'cachee', 'inactif', 'envoyee'] as const;
export type CauseDeFin = (typeof CAUSES_DE_FIN)[number];

/**
 * `blocsAtteints` is the rank of the lowest block seen by half: never more than the blocks of the card. Form 2, both or
 * none: `cause`, and `dernierGeste`, the browser's hour of his last gesture (of the opening of the slice, without one).
 */
export const MesureCarteSchema = z
  .strictObject({
    visibleMs: MS,
    blocsAtteints: COMPTE,
    blocsTotal: COMPTE,
    remontees: COMPTE,
    cause: z.enum(CAUSES_DE_FIN).optional(),
    dernierGeste: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((m) => m.blocsAtteints <= m.blocsTotal)
  .refine((m) => (m.cause === undefined) === (m.dernierGeste === undefined));

/**
 * `fin`: the player said "ended" ; `pageVisible`: the page was on screen during this slice. Form 2: `pauseMaxMs`, his
 * longest pause, counted from its start even when that was in the slice before.
 */
export const MesureVideoSchema = z.strictObject({
  plages: z.array(Plage).max(PLAGES_MAX),
  positionSec: SECONDE,
  dureeSec: SECONDE,
  lectureMs: MS,
  pauses: COMPTE,
  sautsAvant: COMPTE,
  sautsArriere: COMPTE,
  fin: z.boolean(),
  pageVisible: z.boolean(),
  pauseMaxMs: MS.optional(),
});
export type MesureCarte = z.infer<typeof MesureCarteSchema>;
export type MesureVideo = z.infer<typeof MesureVideoSchema>;

const Commun = {
  traceKey: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  visite: z.uuid(),
};

/** One trace as the browser sends it. Strict: a field more is refused, so is a `contentHash`. */
export const TraceSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...Commun,
    kind: z.literal('carte'),
    unitKey: CleCarte,
    mesure: MesureCarteSchema,
  }),
  z.strictObject({
    ...Commun,
    kind: z.literal('video'),
    unitKey: VideoKeySchema,
    mesure: MesureVideoSchema,
  }),
  // Born with form 2: the measure of a card, its cause always said.
  z.strictObject({
    ...Commun,
    kind: z.literal('ecran'),
    unitKey: CleEcran,
    mesure: MesureCarteSchema.refine((m) => m.cause !== undefined),
  }),
]);
export type Trace = z.infer<typeof TraceSchema>;

/** The fields form 2 added to the measures: without them a card or a video is written as form 1. */
const CHAMPS_FORME_2: readonly string[] = ['cause', 'dernierGeste', 'pauseMaxMs'];
/** The form a trace is sent in: the number its row carries when it is written as it is. */
export const formeDe = (trace: Trace): 1 | 2 =>
  trace.kind === 'ecran' || CHAMPS_FORME_2.some((c) => c in trace.mesure) ? 2 : 1;
/** What a screen may send of how he reads and watches: 0, nothing ; else the form his accepted words announce. */
export type Suivi = 0 | 1 | 2;
/** A measure without the fields of form 2 ; what is left is a whole measure of form 1. */
export const enForme1 = <T extends object>(mesure: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(mesure).filter(([c]) => !CHAMPS_FORME_2.includes(c)),
  ) as Partial<T>;
