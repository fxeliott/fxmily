import 'server-only';

import type { Prisma } from '@/generated/prisma/client';
import { lireAvantAppel, type AvantAppel, type LectureVue } from '@/lib/admin/avant-appel-service';
import { db } from '@/lib/db';
import { reportWarning } from '@/lib/observability';
import { acquiseLe, etatNotion, type EtatNotion } from '@/lib/pedagogie/etats';
import { tentativeDepuisLigne } from '@/lib/pedagogie/evenements';
import { secondesVues } from '@/lib/pedagogie/lecture-traces';
import { lireRevisionsDues } from '@/lib/pedagogie/revisions-lecture';
import { MesureVideoSchema, type MesureVideo } from '@/lib/pedagogie/traces';

/**
 * J10 — RGPD data portability (article 20 GDPR).
 *
 * Builds a JSON-serialisable snapshot of every user-owned row across the
 * Fxmily schema. Designed to be the source of truth for `/api/account/data/export`
 * (interactive) and any future support tooling (e.g. emailing a user their
 * own data).
 *
 * Coverage contract (Session 21) — the export MUST cover **every** user-owned
 * relation declared on the Prisma `User` model. The two arrays
 * `EXPORTED_USER_RELATIONS` / `EXCLUDED_USER_RELATIONS` enumerate that
 * classification, and `export.test.ts` parses `prisma/schema.prisma` and fails
 * if any `User` relation is neither exported nor explicitly whitelisted-excluded.
 * This turns a silent portability gap (a behavioural/psychological table missing
 * from the download) into a hard test failure.
 *
 * Sensitive-field policy — stripped before returning :
 *   - `passwordHash` (argon2id) — never leaves the DB.
 *   - `pushSubscription.p256dhKey` / `pushSubscription.authKey` — exposing
 *     them would let anyone forge a push to the user. The endpoint URL +
 *     timestamps are kept (it's the user's own data, useful for debugging
 *     "why did push stop working").
 *   - `auditLog.ipHash` — already a hash, but its value is correlation
 *     metadata controlled by the editor; sharing it back would let a user
 *     correlate sessions across devices, which is mostly useless and may
 *     enable account-takeover side channels. We expose `action`, `userAgent`,
 *     `metadata`, `createdAt` only.
 *   - `verificationToken.token` — single-use auth secrets, irrelevant once
 *     consumed.
 *   - OAuth `Account` tokens + `Session` rows — auth plumbing, not
 *     member-generated content; excluded from portability (see
 *     `EXCLUDED_USER_RELATIONS`).
 *
 * The behavioural / psychological tables added in Session 21 (training,
 * mindset, reflections, habits, pre-trade checks, onboarding profile, calendar,
 * meetings, MT5 verification) carry **no auth secret** — they are member-owned
 * content (the very heart of the "athlete tracking"), so they are exported as
 * full rows, exactly like `trades` / `dailyCheckins`. Storage keys (e.g.
 * `Mt5AccountProof.fileKey`, `TrainingTrade.entryScreenshotKey`) are opaque
 * references to the member's own uploads, not credentials.
 *
 * Output shape is versioned via `schemaVersion` so a future J11+ schema
 * change is non-breaking for users who keep historical exports.
 *
 * Pedagogy v3 (phase 05, version 3) : the seven learning tables are exported,
 * each through a field whitelist (`CHAMPS_PEDAGOGIE` : every scalar field is
 * exported or excluded with its reason, and `export.test.ts` reads the schema
 * so a new field cannot slip through). What the app DEDUCES about the member
 * (the state of each notion, computed here from the attempts ; the notes the
 * AI writes for Eliott in a delivered packet) goes to a separate `deduit`
 * bucket : a right of access (art. 15, inferred data included), outside the
 * portability of what the member provided (art. 20, WP242).
 *
 * Version 4 : the traces of how a member read a card or watched a video take the place of the
 * unit-state table, which never had a writer and left the schema. The e-mail that announces the
 * export promises « toutes tes données » : that holds only if the traces are in the file. From
 * them `deduit` adds, per video, the seconds watched (the union of the ranges of all its traces).
 *
 * Version 5 : each attempt carries the certitude he gave with his answer (K2C), null on the rows written before it.
 *
 * Version 6 : each trace and each event carries `schemaVersion` (the form of its row, 1 today), each
 * trace its `notions` (read by the server ; null for a video), and a video trace its `contentHash` (the fingerprint
 * of the video, its id and duration).
 *
 * Version 7 : each attempt carries `piege`, the code of the wrong idea the option he chose catches, null on a
 * right answer and on the rows written before it. No screen shows it ; a file that says « toutes tes données » holds it.
 * The states list, with no attempt, a notion he only read whose review waits.
 *
 * Version 8 : `deduit` carries the points of the course to take up with him before a call and where he
 * stopped, as the owner's view computes them (`avant-appel.ts`), and from his reading only under his consent.
 */

/** Version 9: the gains of « Tes maîtrises » (`formationGains`), one row per gain, append-only. */
/**
 * Version 10: what passed between him and the owner under his written answers (`formationEchanges`): his requests, every
 * version of the owner's words, and when he read them.
 *
 * Version 11: the trades he let go and noted (`formationRefus`): the day, the pair, the gate.
 */
export const EXPORT_SCHEMA_VERSION = 11 as const;

/**
 * `User` relation fields whose data is included in the portability export.
 * Note: `tradeAnnotations` / `trainingAnnotations` / `tradeMedia` are exported
 * as derived buckets — they hang off `Trade`/`TrainingTrade`, not directly off
 * `User`, so they are NOT listed here (this array enumerates direct `User`
 * relations only). `tradeAnnotations` / `trainingAnnotations` are the
 * corrections a member RECEIVED (queried via the parent trade's `userId`); the
 * matching `User` relations `annotationsAuthored` / `trainingAnnotationsAuthored`
 * are the *admin-authored* side and live in `EXCLUDED_USER_RELATIONS`.
 * `tradeMedia` is the member's own multi-capture screenshots (`Trade.media`,
 * §31), queried the same way — the deletion path already purges these keys
 * (`account/deletion.ts`), so portability (art.20) must surface them too.
 * The Trade-transitive buckets are covered by the dedicated guard in
 * `export.test.ts` (parses `Trade` relations), not the `User`-relation guard.
 */
export const EXPORTED_USER_RELATIONS = [
  'auditLogs',
  'trades',
  'notificationsQueued',
  'dailyCheckins',
  'behavioralScores',
  'douglasDeliveries',
  'douglasFavorites',
  'weeklyReports',
  'pushSubscriptions',
  'notificationPreferences',
  'weeklyReviews',
  'reflectionEntries',
  'habitLogs',
  'trainingTrades',
  'trainingDebriefs',
  'trainingSessions',
  'monthlyDebriefs',
  'mindsetChecks',
  'preTradeChecks',
  'onboardingInterview',
  'onboardingAnswers',
  'memberProfile',
  // J-E — ADMIN-ONLY monthly deep re-profiling snapshots. Same 4-dim data class
  // as `memberProfile` (AI-derived FROM the member's own data → art.15 access
  // right); not a member coaching surface, but the member's own profiling, so
  // exported exactly like `memberProfile` / `monthlyDebriefs`.
  'memberProfileMonthlySnapshots',
  'weeklyScheduleQuestionnaires',
  'adaptiveCalendars',
  'meetingAttendances',
  'brokerAccounts',
  'mt5AccountProofs',
  'discrepancies',
  'constancyScores',
  'scoreEvents',
  'alerts',
  // V2 S2 — universal tracking engine: member-owned captured responses +
  // per-instrument cadence rows (no auth secret, no admin-only field → exported).
  'trackingEntries',
  'trackingSchedules',
  // S5 §32-E3 — mental micro-objectives: the member's own psychological
  // engagement loops (axis + curated intention + outcome). Member-owned
  // content, no auth secret, no link to the trading edge (§21.5) → exported.
  'mentalMicroObjectives',
  // Tour 14 — member-declared off days (date + optional free-text reason).
  // The member's own planning content: no admin authorship, no secret →
  // exported (art. 20), mirroring `dailyCheckins`.
  'offDays',
  // Leaderboard — nightly engagement/discipline ranking snapshots (score, rank,
  // per-pillar breakdown). AI-free, derived FROM the member's own act surfaces
  // (art. 15 access right), member-owned, no admin authorship, no secret, no P&L
  // (§21.5) → exported as full rows, mirroring `behavioralScores`.
  'leaderboardSnapshots',
  // Pedagogy v3 (phase 05) : the seven learning tables, field by field (`CHAMPS_PEDAGOGIE`).
  'learningTraces',
  'learningEvents',
  'learningQuizAttempts',
  'formationFreeAnswers',
  'formationDeliveries',
  'formationPreference',
  'formationGains',
  'formationEchanges',
  'formationRefus',
  'trainingExAntes',
] as const;

/**
 * `User` relations deliberately NOT in the member's self-service portability
 * export, each with a documented reason. Keeping this explicit (rather than
 * implicit-by-omission) is what lets the guard test prove total coverage.
 */
export const EXCLUDED_USER_RELATIONS: Readonly<Record<string, string>> = {
  // Auth plumbing — OAuth tokens are secrets; not member-generated content.
  accounts: 'OAuth account rows hold access/refresh tokens (secrets).',
  sessions: 'Ephemeral auth sessions; not portable member content.',
  passwordResetTokens:
    'Single-use password-reset secrets (SHA-256 hashed, ≤1 row/user, ~30-min TTL). Auth secret like verificationToken; not portable member content.',
  // Admin-authored data — the member is the SUBJECT, not the author.
  invitationsSent: 'Invitations are authored by the admin, never by a member.',
  annotationsAuthored:
    'Admin-authored trade corrections. The corrections a member RECEIVED are exported as the derived `tradeAnnotations` bucket.',
  trainingAnnotationsAuthored:
    'Admin-authored training corrections. Received ones are exported as the derived `trainingAnnotations` bucket.',
  adminNotesAbout:
    'Admin private coaching notes (SPEC §7.7): controller-internal, not member self-service portability.',
  adminNotesAuthored: 'Admin-authored private notes: only the admin user owns these.',
  reviewedAccessRequests: 'Admin review actions on public access requests, not member data.',
  // F5 (overhaul) — moderation events are controller-internal admin decisions
  // (suspend / reinstate) with a subjective free-text motif + the acting admin's
  // identity, exactly like `adminNotesAbout`. Out of scope for the automated
  // art.20 self-service export (a member may still request them via a manual
  // art.15 access request to the controller).
  moderationEvents:
    'Admin moderation decisions about the member (suspend/reinstate + motif): controller-internal, not member self-service portability.',
  moderationActionsTaken:
    'Moderation actions AUTHORED by an admin: only an admin is ever the actor, never a member.',
  // J6 scope 5 — per-member "opened this replay" UI telemetry. Observed
  // interaction analytics (not content the member provided), same class as
  // `moderationEvents`: out of scope for the automated art.20 self-service
  // export; still available via a manual art.15 access request.
  replayViews:
    'Replay-open UI telemetry (observed interaction analytics, not provided content); available via a manual art.15 access request.',
  // J6 scope 6 — the member's OWN async-export job rows (status/result key).
  // Operational bookkeeping ABOUT the export mechanism, not member content — the
  // downloadable archive is the artifact, the job row is transient infra state.
  dataExportJobs:
    'Async-export job bookkeeping (status/result key of the export itself): operational infra state, not portable member content.',
  // J10 correctif n°6 — réservations d'envoi « une fois par période ». Même
  // classe que `dataExportJobs` : de la mécanique d'expédition (a-t-on déjà
  // envoyé ce débrief à ce membre ce mois-ci ?), pas du contenu que le membre a
  // produit. Le débrief lui-même est exporté via `monthlyDebriefs`, et l'envoi
  // reste tracé côté membre par `MonthlyDebrief.sentToMemberAt`.
  emailDispatchClaims:
    'Réservations anti-doublon des envois (membre × type × période) : mécanique d’expédition, pas du contenu produit par le membre. Le document envoyé est exporté via `monthlyDebriefs`.',
} as const;

// ---------------------------------------------------------------------------------------------
// Pedagogy v3 (phase 05) : field whitelist of the seven learning tables.

const RAISON_CLE_MEMBRE = 'The member key itself : the export is already the member (user.id).';

/**
 * Every scalar field of the seven learning models, exported or excluded with its reason. The select of
 * each reader is derived from `exportes` ; `export.test.ts` parses the schema and fails on a field that
 * is in neither list, in both, or absent from the model.
 */
export const CHAMPS_PEDAGOGIE = {
  learningTrace: {
    exportes: [
      'id',
      'traceKey',
      'kind',
      'unitKey',
      'visite',
      'payload',
      'contentHash',
      'occurredAt',
      'recordedAt',
      'schemaVersion',
      'notions',
      'appareil',
    ],
    exclus: { userId: RAISON_CLE_MEMBRE },
  },
  learningEvent: {
    exportes: [
      'id',
      'eventKey',
      'kind',
      'unitKey',
      'objectifId',
      'payload',
      'contentHash',
      'occurredAt',
      'recordedAt',
      'schemaVersion', // the form of each row of the journal
    ],
    exclus: { userId: RAISON_CLE_MEMBRE },
  },
  learningQuizAttempt: {
    exportes: [
      'id',
      'attemptKey',
      'notionId',
      'itemId',
      'reussie',
      'binaire',
      'contexteNeuf',
      'seriesId',
      'ordre',
      'presentedAt',
      'answeredAt',
      'contentHash',
      'choix',
      'deroule',
      'certitude',
      'piege', // never on a screen, but a deduction about him: his copy of his data holds it (art. 15)
    ],
    exclus: { userId: RAISON_CLE_MEMBRE },
  },
  formationFreeAnswer: {
    exportes: [
      'id',
      'questionKey',
      'moment',
      'questionText',
      'answerText',
      'aiResponse',
      'aiRespondedAt',
      'deroule',
      'presentedAt',
      'createdAt',
      'updatedAt',
    ],
    exclus: { userId: RAISON_CLE_MEMBRE },
  },
  formationDelivery: {
    exportes: [
      'id',
      'packetId',
      'event',
      'source',
      'packet',
      'renderedText',
      'deliveredAt',
      'seenAt',
      'helpful',
    ],
    exclus: { userId: RAISON_CLE_MEMBRE },
  },
  formationGain: {
    exportes: ['id', 'genre', 'cle', 'gagneLe', 'preuve', 'versionRegle', 'createdAt'],
    exclus: { userId: RAISON_CLE_MEMBRE },
  },
  formationEchange: {
    exportes: ['id', 'freeAnswerId', 'genre', 'cle', 'texte', 'createdAt'],
    exclus: {
      userId: RAISON_CLE_MEMBRE,
      auteurId:
        'The account key of whoever wrote the row : `genre` already says it (`reponse`, the owner ; else the member).',
    },
  },
  formationRefus: {
    exportes: ['jour', 'paire', 'porte'],
    exclus: { userId: RAISON_CLE_MEMBRE },
  },
  formationPreference: {
    exportes: [
      'id',
      'register',
      'adaptationRefused',
      'showAll',
      'notMeAnymoreAt',
      'suiviRefuse',
      'createdAt',
      'updatedAt',
    ],
    exclus: { userId: RAISON_CLE_MEMBRE },
  },
  trainingExAnte: {
    exportes: ['id', 'exAnteKey', 'exerciseRef', 'instrumentVersion', 'rubrics', 'sealedAt'],
    exclus: { userId: RAISON_CLE_MEMBRE },
  },
} as const;

/**
 * Keys of an accompaniment packet (`PaquetSchema`, lib/pedagogie/accompagnement/contract-v1.ts) : what
 * was delivered to the member stays in the packet ; the notes the AI writes FOR Eliott are a deduction
 * about the member and go to `deduit`. `export.test.ts` fails on a packet key in neither list.
 */
export const PAQUET_PRINCIPAL = [
  'version',
  'source',
  'evenement',
  'redigePar',
  'questions',
  'relances',
  'exemples',
  'resume',
  'reponses',
] as const;
export const PAQUET_DEDUIT = ['notesEliott'] as const;

/** Scope of the `deduit` bucket, written in the export itself. */
export const PORTEE_DEDUIT = 'acces-art15-hors-portabilite-art20' as const;

type Choix<K extends string> = { [P in K]: true };
const choix = <K extends string>(champs: readonly K[]): Choix<K> =>
  Object.fromEntries(champs.map((c) => [c, true])) as Choix<K>;

const SELECTION = {
  learningTrace: choix(CHAMPS_PEDAGOGIE.learningTrace.exportes),
  learningEvent: choix(CHAMPS_PEDAGOGIE.learningEvent.exportes),
  learningQuizAttempt: choix(CHAMPS_PEDAGOGIE.learningQuizAttempt.exportes),
  formationFreeAnswer: choix(CHAMPS_PEDAGOGIE.formationFreeAnswer.exportes),
  formationDelivery: choix(CHAMPS_PEDAGOGIE.formationDelivery.exportes),
  formationPreference: choix(CHAMPS_PEDAGOGIE.formationPreference.exportes),
  formationGain: choix(CHAMPS_PEDAGOGIE.formationGain.exportes),
  formationEchange: choix(CHAMPS_PEDAGOGIE.formationEchange.exportes),
  formationRefus: choix(CHAMPS_PEDAGOGIE.formationRefus.exportes),
  trainingExAnte: choix(CHAMPS_PEDAGOGIE.trainingExAnte.exportes),
};

export interface UserDataExport {
  schemaVersion: typeof EXPORT_SCHEMA_VERSION;
  exportedAt: string;
  notes: {
    source: string;
    contact: string;
    schemaDocumentation: string;
  };
  user: SafeUser | null;
  trades: SafeTrade[];
  tradeAnnotations: SafeTradeAnnotation[];
  // §31 — multi-capture screenshots attached to a member's own trades. Derived
  // bucket via `Trade.media` (hangs off Trade, not User). The deletion path
  // already treats these `fileKey`s as member PII; portability must match.
  tradeMedia: SafeTradeMedia[];
  dailyCheckins: SafeDailyCheckin[];
  behavioralScores: SafeBehavioralScore[];
  douglasDeliveries: SafeDouglasDelivery[];
  douglasFavorites: SafeDouglasFavorite[];
  weeklyReports: SafeWeeklyReport[];
  pushSubscriptions: SafePushSubscription[];
  notificationPreferences: SafeNotificationPreference[];
  notificationQueue: SafeNotificationQueueRow[];
  auditLogs: SafeAuditLog[];
  // Session 21 — behavioural / psychological tracking surface (previously
  // absent from the export despite the UI promising "100% of your data").
  weeklyReviews: SafeWeeklyReview[];
  reflectionEntries: SafeReflectionEntry[];
  habitLogs: SafeHabitLog[];
  trainingTrades: SafeTrainingTrade[];
  trainingAnnotations: SafeTrainingAnnotation[];
  trainingDebriefs: SafeTrainingDebrief[];
  trainingSessions: SafeTrainingSession[];
  monthlyDebriefs: SafeMonthlyDebrief[];
  mindsetChecks: SafeMindsetCheck[];
  preTradeChecks: SafePreTradeCheck[];
  onboardingInterview: SafeOnboardingInterview | null;
  onboardingAnswers: SafeOnboardingAnswer[];
  memberProfile: SafeMemberProfile | null;
  memberProfileMonthlySnapshots: SafeMemberProfileMonthlySnapshot[];
  weeklyScheduleQuestionnaires: SafeWeeklyScheduleQuestionnaire[];
  adaptiveCalendars: SafeAdaptiveCalendar[];
  meetingAttendances: SafeMeetingAttendance[];
  brokerAccounts: SafeBrokerAccount[];
  mt5AccountProofs: SafeMt5AccountProof[];
  discrepancies: SafeDiscrepancy[];
  constancyScores: SafeConstancyScore[];
  scoreEvents: SafeScoreEvent[];
  alerts: SafeAlert[];
  // V2 S2 — universal tracking engine captures + per-instrument cadence rows.
  trackingEntries: SafeTrackingEntry[];
  trackingSchedules: SafeTrackingSchedule[];
  // S5 §32-E3 — member's mental micro-objective engagement loops.
  mentalMicroObjectives: SafeMentalMicroObjective[];
  offDays: SafeMemberOffDay[];
  // Leaderboard — nightly engagement/discipline ranking snapshots.
  leaderboardSnapshots: SafeLeaderboardSnapshot[];
  // Pedagogy v3 (phase 05) : what the member provided and what the app observed, field by field.
  learningTraces: SafeLearningTrace[];
  learningEvents: SafeLearningEvent[];
  learningQuizAttempts: SafeLearningQuizAttempt[];
  formationFreeAnswers: SafeFormationFreeAnswer[];
  formationDeliveries: SafeFormationDeliveryLivree[];
  formationPreference: SafeFormationPreference | null;
  formationGains: SafeFormationGain[];
  formationEchanges: SafeFormationEchange[];
  formationRefus: SafeFormationRefus[];
  trainingExAntes: SafeTrainingExAnte[];
  /** What the app deduced : access right (art. 15), outside portability (art. 20). */
  deduit: DeduitPedagogie;
}

type SafeLearningTrace = Prisma.LearningTraceGetPayload<{
  select: typeof SELECTION.learningTrace;
}>;
type SafeLearningEvent = Prisma.LearningEventGetPayload<{ select: typeof SELECTION.learningEvent }>;
type SafeLearningQuizAttempt = Prisma.LearningQuizAttemptGetPayload<{
  select: typeof SELECTION.learningQuizAttempt;
}>;
type SafeFormationFreeAnswer = Prisma.FormationFreeAnswerGetPayload<{
  select: typeof SELECTION.formationFreeAnswer;
}>;
type SafeFormationDelivery = Prisma.FormationDeliveryGetPayload<{
  select: typeof SELECTION.formationDelivery;
}>;
/** A delivery as exported : its packet keeps only what was delivered (`PAQUET_PRINCIPAL`). */
type SafeFormationDeliveryLivree = Omit<SafeFormationDelivery, 'packet'> & {
  packet: Record<string, unknown>;
};
type SafeFormationPreference = Prisma.FormationPreferenceGetPayload<{
  select: typeof SELECTION.formationPreference;
}>;
type SafeFormationGain = Prisma.FormationGainGetPayload<{ select: typeof SELECTION.formationGain }>;
type SafeFormationEchange = Prisma.FormationEchangeGetPayload<{
  select: typeof SELECTION.formationEchange;
}>;
type SafeFormationRefus = Prisma.FormationRefusGetPayload<{
  select: typeof SELECTION.formationRefus;
}>;
type SafeTrainingExAnte = Prisma.TrainingExAnteGetPayload<{
  select: typeof SELECTION.trainingExAnte;
}>;

export interface DeduitPedagogie {
  portee: typeof PORTEE_DEDUIT;
  /**
   * Notes the accompaniment AI wrote FOR Eliott in each delivered packet ; `horsContrat` carries the keys
   * of a packet stored under another contract version (present only when there are some).
   */
  notesPourEliott: {
    packetId: string;
    deliveredAt: Date;
    notes: unknown;
    horsContrat?: Record<string, unknown>;
  }[];
  /**
   * State of each notion the member was tested on, computed by etats.ts from the attempts. No flag to
   * the admin: nothing reads one, and it can be computed again from the attempts kept.
   */
  etatsNotions: {
    notionId: string;
    etat: EtatNotion;
    acquiseLe: Date | null;
    /** A review waits for the notion at the time of the export (`revisionsDues`) ; absent when they could not be read. */
    revisionDue?: boolean;
  }[];
  /** Set only when the notion states could not be computed : the rest of the export is still delivered. */
  omissionEtats?: string;
  /** Seconds watched of each video the member has a trace of : the union of the ranges of all of them. */
  videos: { unitKey: string; secondesVues: number }[];
  /** Set only when a video trace could not be read : the rest of the export is still delivered. */
  omissionVideos?: string;
  /** The points to take up with him before a call, at the time of the export : each sign, its dates, its facts. */
  pointsAReprendre: {
    module: string;
    notionId: string;
    signes: { signe: string; le: readonly string[]; lectures: readonly LectureVue[] }[];
  }[];
  /** Where he stopped, when nothing came from him for a while and a step waits for him. */
  arret: AvantAppel['arret'];
  /** Set only when the points could not be read : the rest of the export is still delivered. */
  omissionPoints?: string;
}

/** The reason written when the points could not be read : reported, never a false « nothing to take up ». */
export const OMISSION_POINTS =
  'points à reprendre non calculés : la lecture a échoué et a été signalée ; disponibles sur demande (article 15 du RGPD)';

/** The points the owner's view shows of this member, from the one reader of that view : no rule is copied here. */
async function pointsDuMembre(
  userId: string,
): Promise<Pick<DeduitPedagogie, 'pointsAReprendre' | 'arret' | 'omissionPoints'>> {
  try {
    const vue = await lireAvantAppel(userId);
    return {
      pointsAReprendre: (vue?.modules ?? []).flatMap((m) =>
        m.points.map((p) => ({
          module: m.id,
          notionId: p.notionId,
          signes: p.signaux.map((s) => ({ signe: s.genre, le: s.le, lectures: s.lectures })),
        })),
      ),
      arret: vue?.arret ?? null,
    };
  } catch (erreur) {
    // Only the error type is reported : no member content ever enters a log (REGLES §6).
    reportWarning('account.export.points', 'points_non_calcules', {
      type: erreur instanceof Error ? erreur.name : typeof erreur,
    });
    return { pointsAReprendre: [], arret: null, omissionPoints: OMISSION_POINTS };
  }
}

/** The reason written in the export when an unreadable video trace prevents the seconds watched. */
export const OMISSION_VIDEOS =
  'secondes vues non calculées : une trace de vidéo est illisible ; disponibles sur demande (article 15 du RGPD)';

/**
 * Seconds watched per video, from the measures of its traces. A payload the video schema no longer
 * reads is named in the export, never counted as zero seconds : the raw traces are still delivered.
 */
function videosVues(
  traces: SafeLearningTrace[],
): Pick<DeduitPedagogie, 'videos' | 'omissionVideos'> {
  const parVideo = new Map<string, MesureVideo[]>();
  for (const t of traces) {
    if (t.kind !== 'video') continue;
    const mesure = MesureVideoSchema.safeParse(t.payload);
    if (!mesure.success) return { videos: [], omissionVideos: OMISSION_VIDEOS };
    parVideo.set(t.unitKey, [...(parVideo.get(t.unitKey) ?? []), mesure.data]);
  }
  const videos = [...parVideo.keys()]
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((unitKey) => ({ unitKey, secondesVues: secondesVues(parVideo.get(unitKey)!) }));
  return { videos };
}

/** The reason written in the export when an unreadable attempt prevents the notion states. */
export const OMISSION_ETATS =
  'états des notions non calculés : une tentative est illisible ; disponibles sur demande (article 15 du RGPD)';

/** The reason written when the computation itself failed : a different cause, reported, never silent. */
export const OMISSION_ETATS_CALCUL =
  'états des notions non calculés : le calcul a échoué et a été signalé ; disponibles sur demande (article 15 du RGPD)';

/**
 * Splits a delivered packet : the keys of `PAQUET_PRINCIPAL` stay with the delivery ; the notes written
 * for Eliott go to `deduit`. A key in neither list (a packet stored under another contract version) is
 * never lost : it goes to `deduit` too, outside portability.
 */
function separerPaquet(packet: unknown): {
  livre: Record<string, unknown>;
  notes: unknown;
  horsContrat: Record<string, unknown>;
} {
  // A packet that is not a plain object (a string, an array) is kept whole outside the contract.
  if (!packet || typeof packet !== 'object' || Array.isArray(packet))
    return { livre: {}, notes: [], horsContrat: packet == null ? {} : { paquetBrut: packet } };
  const p = packet as Record<string, unknown>;
  const principales: ReadonlySet<string> = new Set(PAQUET_PRINCIPAL);
  const livre = Object.fromEntries(
    PAQUET_PRINCIPAL.filter((k) => k in p).map((k) => [k, p[k]]),
  ) as Record<string, unknown>;
  const horsContrat = Object.fromEntries(
    Object.keys(p)
      .filter((k) => !principales.has(k) && k !== 'notesEliott')
      .map((k) => [k, p[k]]),
  );
  return { livre, notes: p.notesEliott ?? [], horsContrat };
}

/**
 * The notions a review waits for at the time of the export, computed by `revisionsDues` (a deduction, outside
 * portability) ; null when they cannot be read: `revisionDue` is then left out, the rest of the export still delivered.
 */
async function notionsARevoir(userId: string): Promise<ReadonlySet<string> | null> {
  try {
    return new Set((await lireRevisionsDues(userId, new Date())).map((d) => d.notionId));
  } catch (erreur) {
    // Only the error type is reported : no member content ever enters a log (REGLES §6).
    reportWarning('account.export.revisions', 'revisions_non_calculees', {
      type: erreur instanceof Error ? erreur.name : typeof erreur,
    });
    return null;
  }
}

/**
 * The state of each notion, from its attempts in answer order (the `Tentative` contract of 03). An
 * unreadable attempt never breaks the whole export : the states are omitted with their reason. A
 * notion he only read, whose review waits, has no attempt yet : it is listed too, « non travaillée ».
 */
function etatsDesNotions(
  tentatives: SafeLearningQuizAttempt[],
  aRevoir: ReadonlySet<string> | null,
): Pick<DeduitPedagogie, 'etatsNotions' | 'omissionEtats'> {
  // An attempt without a readable answer date cannot be ordered: the states are omitted on purpose,
  // never by an accidental error inside etats.ts.
  if (
    tentatives.some((t) => !(t.answeredAt instanceof Date) || Number.isNaN(t.answeredAt.getTime()))
  )
    return { etatsNotions: [], omissionEtats: OMISSION_ETATS };
  const parNotion = new Map<string, SafeLearningQuizAttempt[]>();
  for (const t of tentatives) parNotion.set(t.notionId, [...(parNotion.get(t.notionId) ?? []), t]);
  try {
    const etatsNotions = [...new Set([...parNotion.keys(), ...(aRevoir ?? [])])]
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
      .map((notionId) => {
        const lues = (parNotion.get(notionId) ?? []).map(tentativeDepuisLigne);
        return {
          notionId,
          etat: etatNotion(lues),
          acquiseLe: acquiseLe(lues),
          ...(aRevoir ? { revisionDue: aRevoir.has(notionId) } : {}),
        };
      });
    return { etatsNotions };
  } catch (erreur) {
    // Only the error type is reported : no member content ever enters a log (REGLES §6).
    reportWarning('account.export.etats', 'etats_non_calcules', {
      type: erreur instanceof Error ? erreur.name : typeof erreur,
    });
    return { etatsNotions: [], omissionEtats: OMISSION_ETATS_CALCUL };
  }
}

// Whitelist DTOs : explicit `Pick<>` (or shaped literal) per row so a future
// schema addition does not silently leak through this endpoint. If a new
// sensitive field is added to a model, the type-check forces the developer
// to update this file.

type SafeUser = {
  id: string;
  email: string;
  emailVerified: Date | null;
  firstName: string | null;
  lastName: string | null;
  image: string | null;
  // Leaderboard — the member's own profile-photo storage key (opaque reference
  // to THEIR upload, like `Mt5AccountProof.fileKey`, not a credential) + their
  // public-board visibility choice. Member-owned settings/content → art.20.
  avatarKey: string | null;
  leaderboardOptOut: boolean;
  role: string;
  status: string;
  timezone: string;
  // Tour 14 — the member's weekend rhythm preference (drives the off-day pont
  // over the streak/constancy). A member-owned setting, no secret → exported so
  // the download reflects the actual scoring rhythm the member declared. The
  // per-date `MemberOffDay` overrides ship as the `offDays` relation.
  weekendsOff: boolean;
  consentRgpdAt: Date | null;
  joinedAt: Date;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

type SafeTrade = Awaited<ReturnType<typeof db.trade.findMany>>[number];
type SafeTradeAnnotation = Awaited<ReturnType<typeof db.tradeAnnotation.findMany>>[number];
type SafeTradeMedia = Awaited<ReturnType<typeof db.tradeMedia.findMany>>[number];
type SafeDailyCheckin = Awaited<ReturnType<typeof db.dailyCheckin.findMany>>[number];
type SafeBehavioralScore = Awaited<ReturnType<typeof db.behavioralScore.findMany>>[number];
type SafeDouglasDelivery = Awaited<ReturnType<typeof db.markDouglasDelivery.findMany>>[number];
type SafeDouglasFavorite = Awaited<ReturnType<typeof db.markDouglasFavorite.findMany>>[number];
type SafeWeeklyReport = Awaited<ReturnType<typeof db.weeklyReport.findMany>>[number];
type SafeNotificationPreference = Awaited<
  ReturnType<typeof db.notificationPreference.findMany>
>[number];
type SafeNotificationQueueRow = Awaited<ReturnType<typeof db.notificationQueue.findMany>>[number];

// Session 21 — member-owned content tables (no auth secret → full row).
type SafeWeeklyReview = Awaited<ReturnType<typeof db.weeklyReview.findMany>>[number];
type SafeReflectionEntry = Awaited<ReturnType<typeof db.reflectionEntry.findMany>>[number];
type SafeHabitLog = Awaited<ReturnType<typeof db.habitLog.findMany>>[number];
type SafeTrainingTrade = Awaited<ReturnType<typeof db.trainingTrade.findMany>>[number];
type SafeTrainingAnnotation = Awaited<ReturnType<typeof db.trainingAnnotation.findMany>>[number];
type SafeTrainingDebrief = Awaited<ReturnType<typeof db.trainingDebrief.findMany>>[number];
type SafeTrainingSession = Awaited<ReturnType<typeof db.trainingSession.findMany>>[number];
type SafeMonthlyDebrief = Awaited<ReturnType<typeof db.monthlyDebrief.findMany>>[number];
type SafeMindsetCheck = Awaited<ReturnType<typeof db.mindsetCheck.findMany>>[number];
type SafePreTradeCheck = Awaited<ReturnType<typeof db.preTradeCheck.findMany>>[number];
type SafeOnboardingInterview = NonNullable<
  Awaited<ReturnType<typeof db.onboardingInterview.findFirst>>
>;
type SafeOnboardingAnswer = Awaited<
  ReturnType<typeof db.onboardingInterviewAnswer.findMany>
>[number];
type SafeMemberProfile = NonNullable<Awaited<ReturnType<typeof db.memberProfile.findFirst>>>;
type SafeMemberProfileMonthlySnapshot = Awaited<
  ReturnType<typeof db.memberProfileMonthlySnapshot.findMany>
>[number];
type SafeWeeklyScheduleQuestionnaire = Awaited<
  ReturnType<typeof db.weeklyScheduleQuestionnaire.findMany>
>[number];
type SafeAdaptiveCalendar = Awaited<ReturnType<typeof db.adaptiveCalendar.findMany>>[number];
type SafeMeetingAttendance = Awaited<ReturnType<typeof db.meetingAttendance.findMany>>[number];
type SafeBrokerAccount = Awaited<ReturnType<typeof db.brokerAccount.findMany>>[number];
type SafeMt5AccountProof = Awaited<ReturnType<typeof db.mt5AccountProof.findMany>>[number];
type SafeDiscrepancy = Awaited<ReturnType<typeof db.discrepancy.findMany>>[number];
type SafeConstancyScore = Awaited<ReturnType<typeof db.constancyScore.findMany>>[number];
type SafeScoreEvent = Awaited<ReturnType<typeof db.scoreEvent.findMany>>[number];
type SafeAlert = Awaited<ReturnType<typeof db.alert.findMany>>[number];
type SafeTrackingEntry = Awaited<ReturnType<typeof db.trackingEntry.findMany>>[number];
type SafeTrackingSchedule = Awaited<ReturnType<typeof db.trackingSchedule.findMany>>[number];
// S5 §32-E3 — mental micro-objective loops (member-owned, no auth secret).
type SafeMentalMicroObjective = Awaited<
  ReturnType<typeof db.mentalMicroObjective.findMany>
>[number];
// Tour 14 — member-declared off days (date + optional reason, member-owned).
type SafeMemberOffDay = Awaited<ReturnType<typeof db.memberOffDay.findMany>>[number];
// Leaderboard — nightly ranking snapshots (member-owned, no auth secret, no P&L).
type SafeLeaderboardSnapshot = Awaited<ReturnType<typeof db.leaderboardSnapshot.findMany>>[number];

type SafePushSubscription = {
  id: string;
  endpoint: string;
  userAgent: string | null;
  createdAt: Date;
  updatedAt: Date;
  lastSeenAt: Date | null;
};

type SafeAuditLog = {
  action: string;
  userAgent: string | null;
  metadata: unknown;
  createdAt: Date;
};

export interface ExportSummary {
  schemaVersion: typeof EXPORT_SCHEMA_VERSION;
  tradeCount: number;
  tradeAnnotationCount: number;
  tradeMediaCount: number;
  dailyCheckinCount: number;
  behavioralScoreCount: number;
  douglasDeliveryCount: number;
  douglasFavoriteCount: number;
  weeklyReportCount: number;
  pushSubscriptionCount: number;
  notificationPreferenceCount: number;
  notificationQueueCount: number;
  auditLogCount: number;
  weeklyReviewCount: number;
  reflectionEntryCount: number;
  habitLogCount: number;
  trainingTradeCount: number;
  trainingAnnotationCount: number;
  trainingDebriefCount: number;
  trainingSessionCount: number;
  monthlyDebriefCount: number;
  mindsetCheckCount: number;
  preTradeCheckCount: number;
  onboardingInterviewCount: number;
  onboardingAnswerCount: number;
  memberProfileCount: number;
  memberProfileMonthlySnapshotCount: number;
  weeklyScheduleQuestionnaireCount: number;
  adaptiveCalendarCount: number;
  meetingAttendanceCount: number;
  brokerAccountCount: number;
  mt5AccountProofCount: number;
  discrepancyCount: number;
  constancyScoreCount: number;
  scoreEventCount: number;
  alertCount: number;
  trackingEntryCount: number;
  trackingScheduleCount: number;
  mentalMicroObjectiveCount: number;
  offDayCount: number;
  leaderboardSnapshotCount: number;
  learningTraceCount: number;
  learningEventCount: number;
  learningQuizAttemptCount: number;
  formationFreeAnswerCount: number;
  formationDeliveryCount: number;
  formationPreferenceCount: number;
  formationGainCount: number;
  formationEchangeCount: number;
  formationRefusCount: number;
  trainingExAnteCount: number;
}

export async function buildUserDataExport(userId: string): Promise<UserDataExport> {
  // All user-scoped reads are run in parallel — they hit different tables
  // and Postgres handles the fan-out fine. At 30 → 1000 members per user
  // dataset this stays sub-second. Split into two batches purely for
  // readability; both fan out concurrently.
  const [
    user,
    trades,
    annotations,
    tradeMedia,
    checkins,
    scores,
    deliveries,
    favorites,
    reports,
    pushSubsRaw,
    preferences,
    queue,
    auditLogs,
  ] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        firstName: true,
        lastName: true,
        image: true,
        // Leaderboard — member's own avatar key + board-visibility preference.
        avatarKey: true,
        leaderboardOptOut: true,
        role: true,
        status: true,
        timezone: true,
        weekendsOff: true,
        consentRgpdAt: true,
        joinedAt: true,
        lastSeenAt: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
      },
    }),
    db.trade.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.tradeAnnotation.findMany({
      where: { trade: { userId } },
      orderBy: { createdAt: 'asc' },
    }),
    // §31 — member's own multi-capture screenshots. Derived via the parent
    // trade's `userId` (mirror `tradeAnnotation` above).
    db.tradeMedia.findMany({
      where: { trade: { userId } },
      orderBy: { createdAt: 'asc' },
    }),
    db.dailyCheckin.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.behavioralScore.findMany({ where: { userId }, orderBy: { date: 'asc' } }),
    db.markDouglasDelivery.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.markDouglasFavorite.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.weeklyReport.findMany({ where: { userId }, orderBy: { weekStart: 'asc' } }),
    db.pushSubscription.findMany({
      where: { userId },
      select: {
        id: true,
        endpoint: true,
        userAgent: true,
        createdAt: true,
        updatedAt: true,
        lastSeenAt: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    db.notificationPreference.findMany({ where: { userId } }),
    db.notificationQueue.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.auditLog.findMany({
      where: { userId },
      select: {
        action: true,
        userAgent: true,
        metadata: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  // Session 21 — behavioural / psychological surface. Filter key matches the
  // schema FK: `userId` for the member-facing modules, `memberId` for the S3
  // verification + training-session containers. `trainingAnnotations` mirrors
  // `tradeAnnotations`: the corrections RECEIVED, queried via the parent
  // training trade's `userId` (admin-authored relation excluded by policy).
  const [
    weeklyReviews,
    reflectionEntries,
    habitLogs,
    trainingTrades,
    trainingAnnotations,
    trainingDebriefs,
    trainingSessions,
    monthlyDebriefs,
    mindsetChecks,
    preTradeChecks,
    onboardingInterview,
    onboardingAnswers,
    memberProfile,
    memberProfileMonthlySnapshots,
    weeklyScheduleQuestionnaires,
    adaptiveCalendars,
    meetingAttendances,
    brokerAccounts,
    mt5AccountProofs,
    discrepancies,
    constancyScores,
    scoreEvents,
    alerts,
    trackingEntries,
    trackingSchedules,
    mentalMicroObjectives,
    offDays,
    leaderboardSnapshots,
  ] = await Promise.all([
    db.weeklyReview.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.reflectionEntry.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.habitLog.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.trainingTrade.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.trainingAnnotation.findMany({
      where: { trainingTrade: { is: { userId } } },
      orderBy: { createdAt: 'asc' },
    }),
    db.trainingDebrief.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.trainingSession.findMany({ where: { memberId: userId }, orderBy: { createdAt: 'asc' } }),
    db.monthlyDebrief.findMany({ where: { userId }, orderBy: { monthStart: 'asc' } }),
    db.mindsetCheck.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.preTradeCheck.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.onboardingInterview.findFirst({ where: { userId } }),
    db.onboardingInterviewAnswer.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.memberProfile.findFirst({ where: { userId } }),
    db.memberProfileMonthlySnapshot.findMany({ where: { userId }, orderBy: { monthStart: 'asc' } }),
    db.weeklyScheduleQuestionnaire.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.adaptiveCalendar.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.meetingAttendance.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    db.brokerAccount.findMany({ where: { memberId: userId }, orderBy: { createdAt: 'asc' } }),
    db.mt5AccountProof.findMany({ where: { memberId: userId }, orderBy: { createdAt: 'asc' } }),
    db.discrepancy.findMany({ where: { memberId: userId }, orderBy: { createdAt: 'asc' } }),
    db.constancyScore.findMany({ where: { memberId: userId }, orderBy: { createdAt: 'asc' } }),
    db.scoreEvent.findMany({ where: { memberId: userId }, orderBy: { createdAt: 'asc' } }),
    db.alert.findMany({ where: { memberId: userId }, orderBy: { createdAt: 'asc' } }),
    db.trackingEntry.findMany({ where: { userId }, orderBy: { submittedAt: 'asc' } }),
    db.trackingSchedule.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    // S5 §32-E3 — `memberId`-keyed, like the S3 verification surface.
    db.mentalMicroObjective.findMany({
      where: { memberId: userId },
      orderBy: { createdAt: 'asc' },
    }),
    // Tour 14 — member-declared off days, calendar order.
    db.memberOffDay.findMany({ where: { userId }, orderBy: { date: 'asc' } }),
    // Leaderboard — nightly ranking snapshots, chronological order.
    db.leaderboardSnapshot.findMany({ where: { userId }, orderBy: { date: 'asc' } }),
  ]);

  // Pedagogy v3 (phase 05) : one reader per learning table, each through its field whitelist.
  const [
    learningTraces,
    learningEvents,
    learningQuizAttempts,
    formationFreeAnswers,
    livraisons,
    formationPreference,
    trainingExAntes,
    formationGains,
    formationEchanges,
    formationRefus,
  ] = await Promise.all([
    db.learningTrace.findMany({
      where: { userId },
      select: SELECTION.learningTrace,
      orderBy: { recordedAt: 'asc' },
    }),
    db.learningEvent.findMany({
      where: { userId },
      select: SELECTION.learningEvent,
      orderBy: { recordedAt: 'asc' },
    }),
    db.learningQuizAttempt.findMany({
      where: { userId },
      select: SELECTION.learningQuizAttempt,
      orderBy: [{ answeredAt: 'asc' }, { ordre: 'asc' }],
    }),
    db.formationFreeAnswer.findMany({
      where: { userId },
      select: SELECTION.formationFreeAnswer,
      orderBy: { createdAt: 'asc' },
    }),
    db.formationDelivery.findMany({
      where: { userId },
      select: SELECTION.formationDelivery,
      orderBy: { deliveredAt: 'asc' },
    }),
    db.formationPreference.findUnique({
      where: { userId },
      select: SELECTION.formationPreference,
    }),
    db.trainingExAnte.findMany({
      where: { userId },
      select: SELECTION.trainingExAnte,
      orderBy: { sealedAt: 'asc' },
    }),
    db.formationGain.findMany({
      where: { userId },
      select: SELECTION.formationGain,
      orderBy: [{ gagneLe: 'asc' }, { cle: 'asc' }],
    }),
    db.formationEchange.findMany({
      where: { userId },
      select: SELECTION.formationEchange,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
    db.formationRefus.findMany({
      where: { userId },
      select: SELECTION.formationRefus,
      orderBy: [{ jour: 'asc' }, { paire: 'asc' }, { porte: 'asc' }],
    }),
  ]);
  const formationDeliveries = livraisons.map((d) => ({
    ...d,
    packet: separerPaquet(d.packet).livre,
  }));
  const deduit: DeduitPedagogie = {
    portee: PORTEE_DEDUIT,
    notesPourEliott: livraisons.map((d) => {
      const { notes, horsContrat } = separerPaquet(d.packet);
      return {
        packetId: d.packetId,
        deliveredAt: d.deliveredAt,
        notes,
        ...(Object.keys(horsContrat).length ? { horsContrat } : {}),
      };
    }),
    ...etatsDesNotions(learningQuizAttempts, await notionsARevoir(userId)),
    ...videosVues(learningTraces),
    ...(await pointsDuMembre(userId)),
  };

  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    notes: {
      source: 'Fxmily · /account/data',
      contact: 'fxeliott@fxmily.fr',
      schemaDocumentation:
        'Politique de confidentialité Fxmily, voir https://app.fxmilyapp.com/legal/privacy',
    },
    user: user as SafeUser | null,
    trades,
    tradeAnnotations: annotations,
    tradeMedia,
    dailyCheckins: checkins,
    behavioralScores: scores,
    douglasDeliveries: deliveries,
    douglasFavorites: favorites,
    weeklyReports: reports,
    pushSubscriptions: pushSubsRaw as SafePushSubscription[],
    notificationPreferences: preferences,
    notificationQueue: queue,
    auditLogs: auditLogs as SafeAuditLog[],
    weeklyReviews,
    reflectionEntries,
    habitLogs,
    trainingTrades,
    trainingAnnotations,
    trainingDebriefs,
    trainingSessions,
    monthlyDebriefs,
    mindsetChecks,
    preTradeChecks,
    onboardingInterview: onboardingInterview as SafeOnboardingInterview | null,
    onboardingAnswers,
    memberProfile: memberProfile as SafeMemberProfile | null,
    memberProfileMonthlySnapshots,
    weeklyScheduleQuestionnaires,
    adaptiveCalendars,
    meetingAttendances,
    brokerAccounts,
    mt5AccountProofs,
    discrepancies,
    constancyScores,
    scoreEvents,
    alerts,
    trackingEntries,
    trackingSchedules,
    mentalMicroObjectives,
    offDays,
    leaderboardSnapshots,
    learningTraces,
    learningEvents,
    learningQuizAttempts,
    formationFreeAnswers,
    formationDeliveries,
    formationPreference,
    trainingExAntes,
    formationGains,
    formationEchanges,
    formationRefus,
    deduit,
  };
}

export function summariseExport(snapshot: UserDataExport): ExportSummary {
  return {
    schemaVersion: snapshot.schemaVersion,
    tradeCount: snapshot.trades.length,
    tradeAnnotationCount: snapshot.tradeAnnotations.length,
    tradeMediaCount: snapshot.tradeMedia.length,
    dailyCheckinCount: snapshot.dailyCheckins.length,
    behavioralScoreCount: snapshot.behavioralScores.length,
    douglasDeliveryCount: snapshot.douglasDeliveries.length,
    douglasFavoriteCount: snapshot.douglasFavorites.length,
    weeklyReportCount: snapshot.weeklyReports.length,
    pushSubscriptionCount: snapshot.pushSubscriptions.length,
    notificationPreferenceCount: snapshot.notificationPreferences.length,
    notificationQueueCount: snapshot.notificationQueue.length,
    auditLogCount: snapshot.auditLogs.length,
    weeklyReviewCount: snapshot.weeklyReviews.length,
    reflectionEntryCount: snapshot.reflectionEntries.length,
    habitLogCount: snapshot.habitLogs.length,
    trainingTradeCount: snapshot.trainingTrades.length,
    trainingAnnotationCount: snapshot.trainingAnnotations.length,
    trainingDebriefCount: snapshot.trainingDebriefs.length,
    trainingSessionCount: snapshot.trainingSessions.length,
    monthlyDebriefCount: snapshot.monthlyDebriefs.length,
    mindsetCheckCount: snapshot.mindsetChecks.length,
    preTradeCheckCount: snapshot.preTradeChecks.length,
    onboardingInterviewCount: snapshot.onboardingInterview ? 1 : 0,
    onboardingAnswerCount: snapshot.onboardingAnswers.length,
    memberProfileCount: snapshot.memberProfile ? 1 : 0,
    memberProfileMonthlySnapshotCount: snapshot.memberProfileMonthlySnapshots.length,
    weeklyScheduleQuestionnaireCount: snapshot.weeklyScheduleQuestionnaires.length,
    adaptiveCalendarCount: snapshot.adaptiveCalendars.length,
    meetingAttendanceCount: snapshot.meetingAttendances.length,
    brokerAccountCount: snapshot.brokerAccounts.length,
    mt5AccountProofCount: snapshot.mt5AccountProofs.length,
    discrepancyCount: snapshot.discrepancies.length,
    constancyScoreCount: snapshot.constancyScores.length,
    scoreEventCount: snapshot.scoreEvents.length,
    alertCount: snapshot.alerts.length,
    trackingEntryCount: snapshot.trackingEntries.length,
    trackingScheduleCount: snapshot.trackingSchedules.length,
    mentalMicroObjectiveCount: snapshot.mentalMicroObjectives.length,
    offDayCount: snapshot.offDays.length,
    leaderboardSnapshotCount: snapshot.leaderboardSnapshots.length,
    learningTraceCount: snapshot.learningTraces.length,
    learningEventCount: snapshot.learningEvents.length,
    learningQuizAttemptCount: snapshot.learningQuizAttempts.length,
    formationFreeAnswerCount: snapshot.formationFreeAnswers.length,
    formationDeliveryCount: snapshot.formationDeliveries.length,
    formationPreferenceCount: snapshot.formationPreference ? 1 : 0,
    formationGainCount: snapshot.formationGains.length,
    formationEchangeCount: snapshot.formationEchanges.length,
    formationRefusCount: snapshot.formationRefus.length,
    trainingExAnteCount: snapshot.trainingExAntes.length,
  };
}

/**
 * Build a download-friendly filename. Avoids leaking the full `userId` in
 * the filename (which could end up in the OS download history shared with
 * cloud sync); we keep the last 6 cuid chars + the local date.
 */
export function buildExportFilename(snapshot: UserDataExport, userId: string): string {
  const idTail = userId.slice(-6);
  const isoDay = snapshot.exportedAt.slice(0, 10);
  return `fxmily-data-${idTail}-${isoDay}.json`;
}
