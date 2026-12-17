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
 * Pure: no database, no clock, no I/O. The one writer is `noter-trace.ts` ; nothing reads a trace to open a step.
 */
import { z } from 'zod';

import { COMPTE, MS } from './deroule';
import { RE_CLE_CARTE, UNIT_KEY_MAX, VideoKeySchema } from './evenements';

/**
 * The kinds of `learning_traces` (its list constraint in the migrations says the same). `reponse` is
 * written by the server alone (`noter-deroule.ts`: how he answered, under his consent): `TraceSchema` below knows
 * only the first two, so a browser can never send one.
 */
export const TRACE_KINDS = ['carte', 'video', 'reponse'] as const;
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

/** `blocsAtteints` is the rank of the lowest block seen by half: never more than the blocks of the card. */
export const MesureCarteSchema = z
  .strictObject({
    visibleMs: MS,
    blocsAtteints: COMPTE,
    blocsTotal: COMPTE,
    remontees: COMPTE,
  })
  .refine((m) => m.blocsAtteints <= m.blocsTotal);

/** `fin`: the player said "ended" ; `pageVisible`: the page was on screen during this slice. */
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
]);
export type Trace = z.infer<typeof TraceSchema>;
