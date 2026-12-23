import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const userFindUnique = vi.fn();
const tradeFindMany = vi.fn();
const tradeAnnotationFindMany = vi.fn();
const tradeMediaFindMany = vi.fn();
const dailyCheckinFindMany = vi.fn();
const behavioralScoreFindMany = vi.fn();
const douglasDeliveryFindMany = vi.fn();
const douglasFavoriteFindMany = vi.fn();
const weeklyReportFindMany = vi.fn();
const pushSubscriptionFindMany = vi.fn();
const notificationPreferenceFindMany = vi.fn();
const notificationQueueFindMany = vi.fn();
const auditLogFindMany = vi.fn();
// Session 21 — behavioural / psychological surface.
const weeklyReviewFindMany = vi.fn();
const reflectionEntryFindMany = vi.fn();
const habitLogFindMany = vi.fn();
const trainingTradeFindMany = vi.fn();
const trainingAnnotationFindMany = vi.fn();
const trainingDebriefFindMany = vi.fn();
const trainingSessionFindMany = vi.fn();
const monthlyDebriefFindMany = vi.fn();
const mindsetCheckFindMany = vi.fn();
const preTradeCheckFindMany = vi.fn();
const onboardingInterviewFindFirst = vi.fn();
const onboardingInterviewAnswerFindMany = vi.fn();
const memberProfileFindFirst = vi.fn();
const memberProfileMonthlySnapshotFindMany = vi.fn();
const weeklyScheduleQuestionnaireFindMany = vi.fn();
const adaptiveCalendarFindMany = vi.fn();
const meetingAttendanceFindMany = vi.fn();
const brokerAccountFindMany = vi.fn();
const mt5AccountProofFindMany = vi.fn();
const discrepancyFindMany = vi.fn();
const constancyScoreFindMany = vi.fn();
const scoreEventFindMany = vi.fn();
const alertFindMany = vi.fn();
// V2 S2 — universal tracking engine.
const trackingEntryFindMany = vi.fn();
const trackingScheduleFindMany = vi.fn();
// S5 §32-E3 — mental micro-objective loops.
const mentalMicroObjectiveFindMany = vi.fn();
// Tour 14 — member-declared off days.
const memberOffDayFindMany = vi.fn();
// Leaderboard — nightly ranking snapshots.
const leaderboardSnapshotFindMany = vi.fn();
// Pedagogy v3 (phase 05): the seven learning tables.
const learningTraceFindMany = vi.fn();
const learningEventFindMany = vi.fn();
const learningQuizAttemptFindMany = vi.fn();
const formationFreeAnswerFindMany = vi.fn();
const formationDeliveryFindMany = vi.fn();
const formationPreferenceFindUnique = vi.fn();
const formationGainFindMany = vi.fn();
const formationEchangeFindMany = vi.fn();
const formationRefusFindMany = vi.fn();
const trainingExAnteFindMany = vi.fn();
// The warning is observed, and one test can make the notion-state
// computation fail ; everywhere else the real computation runs.
const reportWarningMock = vi.fn();
const etatsEchec = { actif: false };

vi.mock('@/lib/db', () => ({
  db: {
    user: { findUnique: userFindUnique },
    trade: { findMany: tradeFindMany },
    tradeAnnotation: { findMany: tradeAnnotationFindMany },
    tradeMedia: { findMany: tradeMediaFindMany },
    dailyCheckin: { findMany: dailyCheckinFindMany },
    behavioralScore: { findMany: behavioralScoreFindMany },
    markDouglasDelivery: { findMany: douglasDeliveryFindMany },
    markDouglasFavorite: { findMany: douglasFavoriteFindMany },
    weeklyReport: { findMany: weeklyReportFindMany },
    pushSubscription: { findMany: pushSubscriptionFindMany },
    notificationPreference: { findMany: notificationPreferenceFindMany },
    notificationQueue: { findMany: notificationQueueFindMany },
    auditLog: { findMany: auditLogFindMany },
    weeklyReview: { findMany: weeklyReviewFindMany },
    reflectionEntry: { findMany: reflectionEntryFindMany },
    habitLog: { findMany: habitLogFindMany },
    trainingTrade: { findMany: trainingTradeFindMany },
    trainingAnnotation: { findMany: trainingAnnotationFindMany },
    trainingDebrief: { findMany: trainingDebriefFindMany },
    trainingSession: { findMany: trainingSessionFindMany },
    monthlyDebrief: { findMany: monthlyDebriefFindMany },
    mindsetCheck: { findMany: mindsetCheckFindMany },
    preTradeCheck: { findMany: preTradeCheckFindMany },
    onboardingInterview: { findFirst: onboardingInterviewFindFirst },
    onboardingInterviewAnswer: { findMany: onboardingInterviewAnswerFindMany },
    memberProfile: { findFirst: memberProfileFindFirst },
    memberProfileMonthlySnapshot: { findMany: memberProfileMonthlySnapshotFindMany },
    weeklyScheduleQuestionnaire: { findMany: weeklyScheduleQuestionnaireFindMany },
    adaptiveCalendar: { findMany: adaptiveCalendarFindMany },
    meetingAttendance: { findMany: meetingAttendanceFindMany },
    brokerAccount: { findMany: brokerAccountFindMany },
    mt5AccountProof: { findMany: mt5AccountProofFindMany },
    discrepancy: { findMany: discrepancyFindMany },
    constancyScore: { findMany: constancyScoreFindMany },
    scoreEvent: { findMany: scoreEventFindMany },
    alert: { findMany: alertFindMany },
    trackingEntry: { findMany: trackingEntryFindMany },
    trackingSchedule: { findMany: trackingScheduleFindMany },
    mentalMicroObjective: { findMany: mentalMicroObjectiveFindMany },
    memberOffDay: { findMany: memberOffDayFindMany },
    leaderboardSnapshot: { findMany: leaderboardSnapshotFindMany },
    learningTrace: { findMany: learningTraceFindMany },
    learningEvent: { findMany: learningEventFindMany },
    learningQuizAttempt: { findMany: learningQuizAttemptFindMany },
    formationFreeAnswer: { findMany: formationFreeAnswerFindMany },
    formationDelivery: { findMany: formationDeliveryFindMany },
    formationPreference: { findUnique: formationPreferenceFindUnique },
    trainingExAnte: { findMany: trainingExAnteFindMany },
    formationGain: { findMany: formationGainFindMany },
    formationEchange: { findMany: formationEchangeFindMany },
    formationRefus: { findMany: formationRefusFindMany },
  },
}));
vi.mock('@/lib/observability', () => ({ reportWarning: reportWarningMock }));
vi.mock('@/lib/pedagogie/etats', async (importOriginal) => {
  const reel = await importOriginal<typeof import('@/lib/pedagogie/etats')>();
  return {
    ...reel,
    etatNotion: (...a: Parameters<typeof reel.etatNotion>) => {
      if (etatsEchec.actif) throw new TypeError('echec fictif');
      return reel.etatNotion(...a);
    },
  };
});

const {
  EXPORT_SCHEMA_VERSION,
  EXPORTED_USER_RELATIONS,
  EXCLUDED_USER_RELATIONS,
  CHAMPS_PEDAGOGIE,
  PAQUET_PRINCIPAL,
  PAQUET_DEDUIT,
  PORTEE_DEDUIT,
  OMISSION_ETATS,
  OMISSION_ETATS_CALCUL,
  OMISSION_VIDEOS,
  OMISSION_POINTS,
  buildExportFilename,
  buildUserDataExport,
  summariseExport,
} = await import('./export');
const { PaquetSchema } = await import('@/lib/pedagogie/accompagnement/contract-v1');
const { secondesVues } = await import('@/lib/pedagogie/lecture-traces');

const ALL_FIND_MANY = [
  tradeFindMany,
  tradeAnnotationFindMany,
  tradeMediaFindMany,
  dailyCheckinFindMany,
  behavioralScoreFindMany,
  douglasDeliveryFindMany,
  douglasFavoriteFindMany,
  weeklyReportFindMany,
  pushSubscriptionFindMany,
  notificationPreferenceFindMany,
  notificationQueueFindMany,
  auditLogFindMany,
  weeklyReviewFindMany,
  reflectionEntryFindMany,
  habitLogFindMany,
  trainingTradeFindMany,
  trainingAnnotationFindMany,
  trainingDebriefFindMany,
  trainingSessionFindMany,
  monthlyDebriefFindMany,
  mindsetCheckFindMany,
  preTradeCheckFindMany,
  onboardingInterviewAnswerFindMany,
  memberProfileMonthlySnapshotFindMany,
  weeklyScheduleQuestionnaireFindMany,
  adaptiveCalendarFindMany,
  meetingAttendanceFindMany,
  brokerAccountFindMany,
  mt5AccountProofFindMany,
  discrepancyFindMany,
  constancyScoreFindMany,
  scoreEventFindMany,
  alertFindMany,
  trackingEntryFindMany,
  trackingScheduleFindMany,
  mentalMicroObjectiveFindMany,
  memberOffDayFindMany,
  leaderboardSnapshotFindMany,
  learningTraceFindMany,
  learningEventFindMany,
  learningQuizAttemptFindMany,
  formationFreeAnswerFindMany,
  formationDeliveryFindMany,
  trainingExAnteFindMany,
];

beforeEach(() => {
  userFindUnique.mockReset();
  onboardingInterviewFindFirst.mockReset();
  memberProfileFindFirst.mockReset();
  formationPreferenceFindUnique.mockReset();
  formationGainFindMany.mockReset();
  formationEchangeFindMany.mockReset();
  formationRefusFindMany.mockReset();
  for (const fn of ALL_FIND_MANY) fn.mockReset();

  // Default empty results for all readers — tests override what they need.
  userFindUnique.mockResolvedValue(null);
  onboardingInterviewFindFirst.mockResolvedValue(null);
  memberProfileFindFirst.mockResolvedValue(null);
  formationPreferenceFindUnique.mockResolvedValue(null);
  formationGainFindMany.mockResolvedValue([]);
  formationEchangeFindMany.mockResolvedValue([]);
  formationRefusFindMany.mockResolvedValue([]);
  for (const fn of ALL_FIND_MANY) fn.mockResolvedValue([]);
});

const SAFE_USER = {
  id: 'u1',
  email: 'eliot@example.com',
  emailVerified: null,
  firstName: 'Eliot',
  lastName: 'Pena',
  image: null,
  avatarKey: null,
  leaderboardOptOut: false,
  role: 'member',
  status: 'active',
  timezone: 'Europe/Paris',
  weekendsOff: true,
  consentRgpdAt: null,
  joinedAt: new Date('2026-05-05T08:00:00Z'),
  lastSeenAt: null,
  createdAt: new Date('2026-05-05T08:00:00Z'),
  updatedAt: new Date('2026-05-05T08:00:00Z'),
  deletedAt: null,
};

// Complete empty snapshot — every required field present so fixtures stay
// type-safe as the export shape grows.
const EMPTY_SNAPSHOT = {
  schemaVersion: EXPORT_SCHEMA_VERSION,
  exportedAt: '2026-05-08T10:00:00.000Z',
  notes: { source: 's', contact: 'c', schemaDocumentation: 'd' },
  user: null,
  trades: [],
  tradeAnnotations: [],
  tradeMedia: [],
  dailyCheckins: [],
  behavioralScores: [],
  douglasDeliveries: [],
  douglasFavorites: [],
  weeklyReports: [],
  pushSubscriptions: [],
  notificationPreferences: [],
  notificationQueue: [],
  auditLogs: [],
  weeklyReviews: [],
  reflectionEntries: [],
  habitLogs: [],
  trainingTrades: [],
  trainingAnnotations: [],
  trainingDebriefs: [],
  trainingSessions: [],
  monthlyDebriefs: [],
  mindsetChecks: [],
  preTradeChecks: [],
  onboardingInterview: null,
  onboardingAnswers: [],
  memberProfile: null,
  memberProfileMonthlySnapshots: [],
  weeklyScheduleQuestionnaires: [],
  adaptiveCalendars: [],
  meetingAttendances: [],
  brokerAccounts: [],
  mt5AccountProofs: [],
  discrepancies: [],
  constancyScores: [],
  scoreEvents: [],
  alerts: [],
  trackingEntries: [],
  trackingSchedules: [],
  mentalMicroObjectives: [],
  offDays: [],
  leaderboardSnapshots: [],
  learningTraces: [],
  learningEvents: [],
  learningQuizAttempts: [],
  formationFreeAnswers: [],
  formationDeliveries: [],
  formationPreference: null,
  formationGains: [],
  formationEchanges: [],
  formationRefus: [],
  trainingExAntes: [],
  deduit: {
    portee: PORTEE_DEDUIT,
    notesPourEliott: [],
    etatsNotions: [],
    videos: [],
    pointsAReprendre: [],
    arret: null,
  },
} satisfies Parameters<typeof summariseExport>[0];

describe('buildUserDataExport', () => {
  it('returns the schema-versioned snapshot with empty arrays on a fresh user', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);

    const snap = await buildUserDataExport('u1');

    expect(snap.schemaVersion).toBe(EXPORT_SCHEMA_VERSION);
    expect(snap.user?.email).toBe('eliot@example.com');
    expect(snap.trades).toEqual([]);
    expect(snap.notes.contact).toBe('fxeliott@fxmily.fr');
    expect(typeof snap.exportedAt).toBe('string');
    expect(new Date(snap.exportedAt).toString()).not.toBe('Invalid Date');
  });

  it('does not select passwordHash from the user (sensitive)', async () => {
    await buildUserDataExport('u1');
    expect(userFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u1' },
        select: expect.not.objectContaining({ passwordHash: true }),
      }),
    );
  });

  it('selects the member-declared weekendsOff scoring setting (Tour 15 export)', async () => {
    // The scalar `weekendsOff` drives the whole off-aware constancy rhythm, so
    // art.20 portability must surface it. A scalar can't be caught by the
    // `model User` relation-coverage guard (it only classifies relations), so we
    // pin the select explicitly here.
    await buildUserDataExport('u1');
    expect(userFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({ weekendsOff: true }),
      }),
    );
  });

  it('surfaces weekendsOff on the exported user snapshot', async () => {
    userFindUnique.mockResolvedValueOnce({ ...SAFE_USER, weekendsOff: false });
    const snap = await buildUserDataExport('u1');
    expect(snap.user?.weekendsOff).toBe(false);
  });

  it('selects the leaderboard scalar fields (avatarKey + board visibility)', async () => {
    // Two member-owned scalars a relation guard can't catch: the avatar storage
    // key (opaque ref to the member's own upload) + the board opt-out choice.
    // art.20 portability must surface both, like `weekendsOff`.
    await buildUserDataExport('u1');
    expect(userFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({ avatarKey: true, leaderboardOptOut: true }),
      }),
    );
  });

  it('selects safe push subscription fields only (no p256dhKey/authKey)', async () => {
    await buildUserDataExport('u1');
    const call = pushSubscriptionFindMany.mock.calls[0]?.[0];
    expect(call?.select).toEqual({
      id: true,
      endpoint: true,
      userAgent: true,
      createdAt: true,
      updatedAt: true,
      lastSeenAt: true,
    });
  });

  it('selects safe audit log fields only (no ipHash)', async () => {
    await buildUserDataExport('u1');
    const call = auditLogFindMany.mock.calls[0]?.[0];
    expect(call?.select).toEqual({
      action: true,
      userAgent: true,
      metadata: true,
      createdAt: true,
    });
  });

  it('queries every domain with the correct ownership filter (defense in depth)', async () => {
    await buildUserDataExport('u1');
    // `userId`-keyed modules.
    expect(tradeFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(tradeAnnotationFindMany.mock.calls[0]?.[0]?.where).toEqual({ trade: { userId: 'u1' } });
    // §31 — derived bucket via the parent trade's owner (mirror tradeAnnotation).
    expect(tradeMediaFindMany.mock.calls[0]?.[0]?.where).toEqual({ trade: { userId: 'u1' } });
    expect(dailyCheckinFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(behavioralScoreFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(douglasDeliveryFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(douglasFavoriteFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(weeklyReportFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(pushSubscriptionFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(notificationPreferenceFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(notificationQueueFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(auditLogFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(weeklyReviewFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(reflectionEntryFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(habitLogFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(trainingTradeFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(trainingAnnotationFindMany.mock.calls[0]?.[0]?.where).toEqual({
      trainingTrade: { is: { userId: 'u1' } },
    });
    expect(trainingDebriefFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(monthlyDebriefFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(mindsetCheckFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(preTradeCheckFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(onboardingInterviewFindFirst.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(onboardingInterviewAnswerFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(memberProfileFindFirst.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(weeklyScheduleQuestionnaireFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(adaptiveCalendarFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(meetingAttendanceFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    // `memberId`-keyed modules (S3 verification + training-session containers).
    expect(trainingSessionFindMany.mock.calls[0]?.[0]?.where).toEqual({ memberId: 'u1' });
    expect(brokerAccountFindMany.mock.calls[0]?.[0]?.where).toEqual({ memberId: 'u1' });
    expect(mt5AccountProofFindMany.mock.calls[0]?.[0]?.where).toEqual({ memberId: 'u1' });
    expect(discrepancyFindMany.mock.calls[0]?.[0]?.where).toEqual({ memberId: 'u1' });
    expect(constancyScoreFindMany.mock.calls[0]?.[0]?.where).toEqual({ memberId: 'u1' });
    expect(scoreEventFindMany.mock.calls[0]?.[0]?.where).toEqual({ memberId: 'u1' });
    expect(alertFindMany.mock.calls[0]?.[0]?.where).toEqual({ memberId: 'u1' });
    // V2 S2 — universal tracking engine (member-owned, `userId`-keyed).
    expect(trackingEntryFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    expect(trackingScheduleFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    // S5 §32-E3 — mental micro-objectives (member-owned, `memberId`-keyed).
    expect(mentalMicroObjectiveFindMany.mock.calls[0]?.[0]?.where).toEqual({ memberId: 'u1' });
    // Tour 14 — member-declared off days (member-owned, `userId`-keyed).
    expect(memberOffDayFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
    // Leaderboard — nightly ranking snapshots (member-owned, `userId`-keyed).
    expect(leaderboardSnapshotFindMany.mock.calls[0]?.[0]?.where).toEqual({ userId: 'u1' });
  });

  it('exports the behavioural / psychological surface added in Session 21', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    mindsetCheckFindMany.mockResolvedValueOnce([{ id: 'm1' }, { id: 'm2' }]);
    reflectionEntryFindMany.mockResolvedValueOnce([{ id: 'r1' }]);
    onboardingInterviewFindFirst.mockResolvedValueOnce({ id: 'oi1' });
    memberProfileFindFirst.mockResolvedValueOnce({ id: 'mp1' });
    alertFindMany.mockResolvedValueOnce([{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }]);

    const snap = await buildUserDataExport('u1');

    expect(snap.mindsetChecks).toHaveLength(2);
    expect(snap.reflectionEntries).toHaveLength(1);
    expect(snap.onboardingInterview).toEqual({ id: 'oi1' });
    expect(snap.memberProfile).toEqual({ id: 'mp1' });
    expect(snap.alerts).toHaveLength(3);

    const summary = summariseExport(snap);
    expect(summary.mindsetCheckCount).toBe(2);
    expect(summary.onboardingInterviewCount).toBe(1);
    expect(summary.memberProfileCount).toBe(1);
    expect(summary.alertCount).toBe(3);
  });

  it('exports the J-E monthly deep re-profiling snapshots (RGPD art.15, member-scoped)', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    memberProfileMonthlySnapshotFindMany.mockResolvedValueOnce([
      { id: 's1', monthStart: new Date('2026-06-01') },
      { id: 's2', monthStart: new Date('2026-07-01') },
    ]);

    const snap = await buildUserDataExport('u1');

    expect(snap.memberProfileMonthlySnapshots).toHaveLength(2);
    expect(summariseExport(snap).memberProfileMonthlySnapshotCount).toBe(2);
    // Member-scoped read (never a cross-member leak) + chronological order.
    const call = memberProfileMonthlySnapshotFindMany.mock.calls[0]?.[0];
    expect(call?.where).toEqual({ userId: 'u1' });
    expect(call?.orderBy).toEqual({ monthStart: 'asc' });
  });
});

// =============================================================================
// Pedagogy v3 (phase 05): the seven learning tables and the deduced bucket
// =============================================================================

const MODELES_PEDAGOGIE = {
  learningTrace: 'LearningTrace',
  learningEvent: 'LearningEvent',
  learningQuizAttempt: 'LearningQuizAttempt',
  formationFreeAnswer: 'FormationFreeAnswer',
  formationDelivery: 'FormationDelivery',
  formationPreference: 'FormationPreference',
  formationGain: 'FormationGain',
  formationEchange: 'FormationEchange',
  formationRefus: 'FormationRefus',
  trainingExAnte: 'TrainingExAnte',
} as const;
const LECTEURS = {
  learningTrace: learningTraceFindMany,
  learningEvent: learningEventFindMany,
  learningQuizAttempt: learningQuizAttemptFindMany,
  formationFreeAnswer: formationFreeAnswerFindMany,
  formationDelivery: formationDeliveryFindMany,
  formationPreference: formationPreferenceFindUnique,
  formationGain: formationGainFindMany,
  formationEchange: formationEchangeFindMany,
  formationRefus: formationRefusFindMany,
  trainingExAnte: trainingExAnteFindMany,
} as const;

/** Scalar fields of one model of the schema : every field whose type is not another model. */
function champsScalaires(modele: string): string[] {
  const schema = readFileSync(
    fileURLToPath(new URL('../../../prisma/schema.prisma', import.meta.url)),
    'utf8',
  ).replace(/\r\n/g, '\n');
  const modeles = new Set([...schema.matchAll(/^model (\w+) \{/gm)].map((m) => m[1]));
  const bloc = new RegExp(`^model ${modele} \\{\\n([\\s\\S]*?)^\\}`, 'm').exec(schema)?.[1];
  if (!bloc) throw new Error(`model ${modele} absent de schema.prisma`);
  const champs: string[] = [];
  for (const ligne of bloc.split('\n')) {
    const m = /^\s+([a-zA-Z]\w*)\s+([A-Za-z]\w*)(\[\]|\?)?/.exec(ligne);
    if (m && !modeles.has(m[2]!)) champs.push(m[1]!);
  }
  return champs;
}

const PAQUET_FICTIF = {
  version: 'v1',
  source: 'pedagogie',
  evenement: 'fin-de-module',
  redigePar: 'accompagnement-fxmily',
  questions: [],
  relances: [],
  exemples: [],
  resume: null,
  reponses: [],
  notesEliott: ['NOTE-FICTIVE-05'],
};
const semerPedagogie = () => {
  formationDeliveryFindMany.mockResolvedValue([
    {
      id: 'fd-1',
      packetId: 'p-1',
      event: 'fin-de-module',
      source: 'pedagogie',
      packet: PAQUET_FICTIF,
      renderedText: 'texte fictif',
      deliveredAt: new Date('2026-01-05T09:00:00Z'),
      seenAt: null,
      helpful: null,
    },
  ]);
  learningQuizAttemptFindMany.mockResolvedValue(
    [0, 1, 2].map((i) => ({
      id: `lqa-${i}`,
      attemptKey: `a-${i}`,
      notionId: 'prop-firms.notion-fictive',
      itemId: `item-${i}`,
      reussie: i > 0,
      binaire: false,
      contexteNeuf: i === 2,
      seriesId: 's-1',
      ordre: i,
      presentedAt: null,
      answeredAt: new Date(Date.UTC(2026, 0, 5 + i, 9)),
      contentHash: null,
    })),
  );
};

// Traces of reading and watching (version 4), as their reader returns them : no `userId`.
const VIDEO_FICTIVE = 'module-fictif.video.1';
const AUTRE_VIDEO_FICTIVE = 'module-fictif.video.2';
const MESURE_CARTE = { visibleMs: 4000, blocsAtteints: 2, blocsTotal: 3, remontees: 0 };
const mesureVideo = (plages: [number, number][]) => ({
  plages,
  positionSec: 0,
  dureeSec: 600,
  lectureMs: 1000,
  pauses: 0,
  sautsAvant: 0,
  sautsArriere: 0,
  fin: false,
  pageVisible: true,
});
const trace = (
  i: number,
  kind: 'carte' | 'video' | 'ecran',
  unitKey: string,
  payload: unknown,
) => ({
  id: `lt-${i}`,
  traceKey: `tk-${i}`,
  kind,
  unitKey,
  visite: `vi-${i}`,
  payload,
  contentHash: null,
  occurredAt: new Date(Date.UTC(2026, 0, 5, 9, i)),
  recordedAt: new Date(Date.UTC(2026, 0, 5, 9, i)),
});

describe('pedagogie v3 : export des sept tables d apprentissage', () => {
  it('la version est 8 et les sept relations sont exportees, learningTraces a la place de learningUnitStates', () => {
    expect(EXPORT_SCHEMA_VERSION).toBe(11);
    // The unit-state table never had a writer and leaves the schema with this version : the traces of
    // reading and watching take its place, so the count of learning relations stays seven.
    expect(EXPORTED_USER_RELATIONS as readonly string[]).not.toContain('learningUnitStates');
    const relations = [
      'learningTraces',
      'learningEvents',
      'learningQuizAttempts',
      'formationFreeAnswers',
      'formationDeliveries',
      'formationPreference',
      'trainingExAntes',
      'formationGains',
      'formationEchanges',
      'formationRefus',
    ];
    for (const r of relations) {
      expect(EXPORTED_USER_RELATIONS as readonly string[]).toContain(r);
      expect(Object.keys(EXCLUDED_USER_RELATIONS)).not.toContain(r);
    }
    // No exclusion may defer a relation to a phase: any phase number counts.
    for (const motif of Object.values(EXCLUDED_USER_RELATIONS))
      expect(motif).not.toMatch(/\bphases?[\s_-]*\d+/i);
  });

  it('chaque champ scalaire des sept modeles est exporte ou exclu avec sa raison', () => {
    for (const [cle, modele] of Object.entries(MODELES_PEDAGOGIE)) {
      const c = CHAMPS_PEDAGOGIE[cle as keyof typeof CHAMPS_PEDAGOGIE];
      const exportes: readonly string[] = c.exportes;
      const exclus = Object.keys(c.exclus);
      for (const e of exclus) expect(exportes, `${modele}.${e}`).not.toContain(e);
      for (const raison of Object.values(c.exclus))
        expect(String(raison).length).toBeGreaterThan(20);
      expect([...exportes, ...exclus].sort(), modele).toEqual(champsScalaires(modele).sort());
    }
  });

  it('chaque lecteur filtre sur le membre et passe par sa liste blanche', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    await buildUserDataExport('u1');
    for (const [cle, lecteur] of Object.entries(LECTEURS)) {
      const appel = lecteur.mock.calls[0]?.[0] as
        | { where: unknown; select: Record<string, boolean> }
        | undefined;
      expect(appel?.where, cle).toEqual({ userId: 'u1' });
      const attendus = CHAMPS_PEDAGOGIE[cle as keyof typeof CHAMPS_PEDAGOGIE].exportes;
      expect(Object.keys(appel?.select ?? {}).sort(), cle).toEqual([...attendus].sort());
    }
  });

  it('le deroule de ses reponses ecrites et de ses tentatives sort dans l export', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    await buildUserDataExport('u1');
    for (const lecteur of [learningQuizAttemptFindMany, formationFreeAnswerFindMany]) {
      const appel = lecteur.mock.calls[0]?.[0] as { select: Record<string, boolean> } | undefined;
      expect(appel?.select['deroule']).toBe(true);
    }
    expect(CHAMPS_PEDAGOGIE.learningQuizAttempt.exportes).toContain('deroule');
    expect(CHAMPS_PEDAGOGIE.formationFreeAnswer.exportes).toContain('deroule');
  });

  it('lot avant-test : ses choix d avant la video (moment pre) sortent dans l export, sans filtre ni la cle du membre', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    // The row the before-test action writes (avant-test.ts): key <module>.avant-test-<item id>, moment pre, the
    // statement and the chosen option as served ; no certainty, no display time.
    const choix = {
      id: 'fa-avant-1',
      questionKey: 'independance-education.avant-test-t-fictif-1',
      moment: 'pre',
      questionText: 'Enonce fictif du test.',
      answerText: 'Option fictive b',
      aiResponse: null,
      aiRespondedAt: null,
      deroule: null,
      presentedAt: null,
      createdAt: new Date('2026-12-14T09:00:00.000Z'),
      updatedAt: new Date('2026-12-14T09:00:00.000Z'),
    };
    formationFreeAnswerFindMany.mockResolvedValueOnce([choix]);
    const snap = await buildUserDataExport('u1');
    expect(snap.formationFreeAnswers).toEqual([choix]);
    const appel = formationFreeAnswerFindMany.mock.calls[0]?.[0] as
      | { where: unknown; select: Record<string, boolean> }
      | undefined;
    // No filter on the moment nor on the key: a pre row of the before-test is his data like any answer.
    expect(appel?.where).toEqual({ userId: 'u1' });
    for (const champ of ['questionKey', 'moment', 'questionText', 'answerText', 'createdAt'])
      expect(appel?.select[champ], champ).toBe(true);
    expect(appel?.select['userId']).toBeUndefined();
  });

  it('les gains de la formation sortent dans l export, tries, sans la cle du membre', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    const gain = {
      id: 'g1',
      genre: 'palier',
      cle: 'palier:le-cadre:1',
      gagneLe: new Date('2026-01-10T10:00:00.000Z'),
      preuve: { tentatives: ['k1'] },
      versionRegle: 1,
      createdAt: new Date('2026-01-10T10:00:01.000Z'),
    };
    formationGainFindMany.mockResolvedValueOnce([gain]);
    const snap = await buildUserDataExport('u1');
    expect(snap.formationGains).toEqual([gain]);
    expect(formationGainFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'u1' },
        orderBy: [{ gagneLe: 'asc' }, { cle: 'asc' }],
      }),
    );
    expect(CHAMPS_PEDAGOGIE.formationGain.exportes).not.toContain('userId');
    expect(Object.keys(CHAMPS_PEDAGOGIE.formationGain.exclus)).toEqual(['userId']);
  });

  it('ses demandes a Eliott, et tous les mots d Eliott, corriges compris, sortent dans son export', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    const mots = ['Premier mot.', 'Mot corrige.'].map((texte, i) => ({
      id: `m${i}`,
      freeAnswerId: 'a1',
      genre: 'reponse',
      cle: `cle-${i}`,
      texte,
      createdAt: new Date('2026-01-10T10:00:00.000Z'),
    }));
    formationEchangeFindMany.mockResolvedValueOnce(mots);
    const snap = await buildUserDataExport('u1');
    expect(snap.formationEchanges).toEqual(mots);
    expect(summariseExport(snap).formationEchangeCount).toBe(2);
    expect(formationEchangeFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1' } }),
    );
    // The account of the owner never leaves in a member's file ; the genre says who wrote.
    expect(Object.keys(CHAMPS_PEDAGOGIE.formationEchange.exclus)).toEqual(['userId', 'auteurId']);
  });

  it('les trades qu il a refuses et notes sortent dans son export : le jour, la paire, la porte', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    const refus = [
      { jour: new Date('2026-03-18T00:00:00.000Z'), paire: 'EURUSD', porte: 'biais' },
      { jour: new Date('2026-03-19T00:00:00.000Z'), paire: 'GBPNZD', porte: 'marge' },
    ];
    formationRefusFindMany.mockResolvedValueOnce(refus);
    const snap = await buildUserDataExport('u1');
    expect(snap.formationRefus).toEqual(refus);
    expect(summariseExport(snap).formationRefusCount).toBe(2);
    expect(formationRefusFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'u1' },
        orderBy: [{ jour: 'asc' }, { paire: 'asc' }, { porte: 'asc' }],
      }),
    );
  });

  it('les cles du paquet sont classees et les notes pour Eliott ne sortent que dans le deduit', async () => {
    const cles = Object.keys(PaquetSchema.shape).sort();
    expect([...PAQUET_PRINCIPAL, ...PAQUET_DEDUIT].sort()).toEqual(cles);
    for (const d of PAQUET_DEDUIT) expect(PAQUET_PRINCIPAL as readonly string[]).not.toContain(d);

    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    semerPedagogie();
    const snap = await buildUserDataExport('u1');
    expect(JSON.stringify(snap).split('NOTE-FICTIVE-05').length - 1).toBe(1);
    expect(snap.formationDeliveries[0]!.packet).not.toHaveProperty('notesEliott');
    expect(snap.formationDeliveries[0]!.packet).toHaveProperty('questions');
    expect(snap.deduit.notesPourEliott).toEqual([
      {
        packetId: 'p-1',
        deliveredAt: new Date('2026-01-05T09:00:00Z'),
        notes: ['NOTE-FICTIVE-05'],
      },
    ]);
  });

  it('revisionDue vaut vrai pour une notion qu une revision attend, faux sinon', async () => {
    userFindUnique.mockResolvedValue(SAFE_USER);
    semerPedagogie();
    revisionsLues.prochaines = [[{ notionId: 'prop-firms.notion-fictive' }], []];
    const a = await buildUserDataExport('u1');
    const b = await buildUserDataExport('u1');
    expect(a.deduit.etatsNotions[0]!.revisionDue).toBe(true);
    expect(b.deduit.etatsNotions[0]!.revisionDue).toBe(false);
  });

  it('un point lu dont la revision attend est dans l export, sans tentative ni date', async () => {
    userFindUnique.mockResolvedValue(SAFE_USER);
    semerPedagogie();
    revisionsLues.prochaines = [[{ notionId: 'prop-firms.point-lu' }]];
    const a = await buildUserDataExport('u1');
    expect(a.deduit.etatsNotions).toHaveLength(2);
    expect(a.deduit.etatsNotions[0]).toMatchObject({
      notionId: 'prop-firms.notion-fictive',
      revisionDue: false,
    });
    expect(a.deduit.etatsNotions[1]).toEqual({
      notionId: 'prop-firms.point-lu',
      etat: 'non-travaillee',
      acquiseLe: null,
      revisionDue: true,
    });
  });

  it('une lecture des revisions qui echoue omet revisionDue et se rapporte, le reste part', async () => {
    userFindUnique.mockResolvedValue(SAFE_USER);
    semerPedagogie();
    revisionsLues.echec = true;
    try {
      const a = await buildUserDataExport('u1');
      expect(a.deduit.etatsNotions).toHaveLength(1);
      expect(a.deduit.etatsNotions[0]).not.toHaveProperty('revisionDue');
      expect(reportWarningMock).toHaveBeenCalledWith(
        'account.export.revisions',
        'revisions_non_calculees',
        { type: 'TypeError' },
      );
    } finally {
      revisionsLues.echec = false;
    }
  });

  it('lot v9-vue : les points a reprendre et l arret sortent dans le deduit, tels que l ecran les calcule', async () => {
    userFindUnique.mockResolvedValue(SAFE_USER);
    const arret = { numero: 1, etape: 'carte', carte: null };
    const lectures = [{ type: 'tout-vu', video: false, titre: null, href: null }];
    pointsLus.vue = {
      arret,
      modules: [
        {
          id: 'prop-firms',
          points: [
            {
              notionId: 'prop-firms.notion-fictive',
              signaux: [{ genre: 'vu-pas-compris', le: ['2026-01-19T09:15:00.000Z'], lectures }],
            },
          ],
        },
      ],
    };
    try {
      const a = await buildUserDataExport('u1');
      expect(pointsLus.demandes.at(-1)).toBe('u1');
      expect(a.deduit.arret).toEqual(arret);
      expect(a.deduit.pointsAReprendre).toEqual([
        {
          module: 'prop-firms',
          notionId: 'prop-firms.notion-fictive',
          signes: [{ signe: 'vu-pas-compris', le: ['2026-01-19T09:15:00.000Z'], lectures }],
        },
      ]);
      expect(a.deduit).not.toHaveProperty('omissionPoints');
    } finally {
      pointsLus.vue = null;
    }
  });

  it('lot v9-vue : des points illisibles se nomment et se rapportent, le reste part', async () => {
    userFindUnique.mockResolvedValue(SAFE_USER);
    semerPedagogie();
    pointsLus.echec = true;
    try {
      const a = await buildUserDataExport('u1');
      expect(a.deduit.pointsAReprendre).toEqual([]);
      expect(a.deduit.omissionPoints).toBe(OMISSION_POINTS);
      expect(a.deduit.etatsNotions).toHaveLength(1);
      expect(reportWarningMock).toHaveBeenCalledWith(
        'account.export.points',
        'points_non_calcules',
        { type: 'TypeError' },
      );
    } finally {
      pointsLus.echec = false;
    }
  });

  it('le deduit porte sa portee, les etats des notions, et deux exports sont identiques', async () => {
    userFindUnique.mockResolvedValue(SAFE_USER);
    semerPedagogie();
    const a = await buildUserDataExport('u1');
    const b = await buildUserDataExport('u1');
    expect(a.deduit.portee).toBe(PORTEE_DEDUIT);
    expect(a.deduit.etatsNotions).toHaveLength(1);
    expect(a.deduit.etatsNotions[0]!.notionId).toBe('prop-firms.notion-fictive');
    // A member with attempts reads no « flagged to Eliott » in his export ; nothing
    // flags anything, and the value can be computed again from the attempts kept.
    expect(summariseExport(a).learningQuizAttemptCount, 'temoin : il a des tentatives').toBe(3);
    for (const e of a.deduit.etatsNotions) expect(e).not.toHaveProperty('signaleeAEliott');
    expect(JSON.stringify(a)).not.toContain('signaleeAEliott');
    expect({ ...a, exportedAt: '' }).toEqual({ ...b, exportedAt: '' });
    expect(summariseExport(a).formationDeliveryCount).toBe(1);
    expect(summariseExport(a).learningQuizAttemptCount).toBe(3);
    expect(a.deduit).not.toHaveProperty('omissionEtats');
  });

  it('une tentative illisible laisse l export entier et nomme l omission', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    semerPedagogie();
    const lignes = (await learningQuizAttemptFindMany()) as { answeredAt: Date | null }[];
    learningQuizAttemptFindMany.mockResolvedValue(
      lignes.map((l, i) => (i === 1 ? { ...l, answeredAt: null } : l)),
    );
    const snap = await buildUserDataExport('u1');
    expect(snap.deduit.etatsNotions).toEqual([]);
    expect(snap.deduit.omissionEtats).toBe(OMISSION_ETATS);
    expect(snap.learningQuizAttempts).toHaveLength(3);
    expect(snap.formationDeliveries).toHaveLength(1);
  });

  it('une cle de paquet hors contrat reste dans le deduit, jamais perdue', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    semerPedagogie();
    const [livraison] = (await formationDeliveryFindMany()) as { packet: object }[];
    formationDeliveryFindMany.mockResolvedValue([
      { ...livraison, packet: { ...livraison!.packet, cleFuture: 'VALEUR-FICTIVE-05' } },
    ]);
    const snap = await buildUserDataExport('u1');
    expect(snap.formationDeliveries[0]!.packet).not.toHaveProperty('cleFuture');
    expect(snap.deduit.notesPourEliott[0]!.horsContrat).toEqual({ cleFuture: 'VALEUR-FICTIVE-05' });
  });

  it('un paquet qui n est pas un objet reste entier dans le deduit, jamais perdu', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    semerPedagogie();
    const [livraison] = (await formationDeliveryFindMany()) as { packet: object }[];
    const brut = JSON.stringify(livraison!.packet);
    formationDeliveryFindMany.mockResolvedValue([{ ...livraison, packet: brut }]);
    const snap = await buildUserDataExport('u1');
    expect(snap.formationDeliveries[0]!.packet).toEqual({});
    expect(snap.deduit.notesPourEliott[0]!.horsContrat).toEqual({ paquetBrut: brut });
  });

  it('un echec du calcul des etats est signale et porte sa propre cause', async () => {
    userFindUnique.mockResolvedValueOnce(SAFE_USER);
    semerPedagogie();
    reportWarningMock.mockClear();
    etatsEchec.actif = true;
    try {
      const snap = await buildUserDataExport('u1');
      expect(snap.deduit.etatsNotions).toEqual([]);
      expect(snap.deduit.omissionEtats).toBe(OMISSION_ETATS_CALCUL);
      expect(OMISSION_ETATS_CALCUL).not.toBe(OMISSION_ETATS);
      expect(reportWarningMock).toHaveBeenCalledWith('account.export.etats', 'etats_non_calcules', {
        type: 'TypeError',
      });
      expect(snap.learningQuizAttempts).toHaveLength(3);
    } finally {
      etatsEchec.actif = false;
    }
  });

  it('suiviRefuse sort avec la preference de formation', async () => {
    formationPreferenceFindUnique.mockResolvedValue({ id: 'fp-1', suiviRefuse: true });
    const snap = await buildUserDataExport('u1');
    const appel = formationPreferenceFindUnique.mock.calls[0]?.[0] as
      | { select: Record<string, boolean> }
      | undefined;
    expect(appel?.select['suiviRefuse']).toBe(true);
    expect(snap.formationPreference).toHaveProperty('suiviRefuse', true);
  });

  it('deux traces de la meme video qui se recouvrent : le deduit porte l union, pas la somme', async () => {
    const a = mesureVideo([[0, 30]]);
    const b = mesureVideo([[20, 50]]);
    const c = mesureVideo([[0, 10]]);
    learningTraceFindMany.mockResolvedValue([
      trace(1, 'video', VIDEO_FICTIVE, a),
      trace(2, 'video', AUTRE_VIDEO_FICTIVE, c),
      trace(3, 'video', VIDEO_FICTIVE, b),
    ]);
    const snap = await buildUserDataExport('u1');
    const union = secondesVues([a, b]);
    expect(union, 'temoin : les plages se recouvrent').toBeLessThan(
      secondesVues([a]) + secondesVues([b]),
    );
    expect(snap.deduit.videos).toEqual([
      { unitKey: VIDEO_FICTIVE, secondesVues: union },
      { unitKey: AUTRE_VIDEO_FICTIVE, secondesVues: secondesVues([c]) },
    ]);
    expect(snap.learningTraces).toHaveLength(3);
    expect(snap.deduit).not.toHaveProperty('omissionVideos');
  });

  it('la forme 2 sort entiere : la cause, le dernier geste, la plus longue pause, l ecran quitte et son numero', async () => {
    const fin = { cause: 'quittee', dernierGeste: '2026-01-01T08:00:00.000Z' };
    const traces = [
      trace(1, 'carte', 'module-fictif.carte.lecture', { ...MESURE_CARTE, ...fin }),
      trace(2, 'video', VIDEO_FICTIVE, { ...mesureVideo([[0, 30]]), pauseMaxMs: 9000 }),
      trace(3, 'ecran', 'module-fictif.revision', { ...MESURE_CARTE, ...fin }),
    ].map((t) => ({ ...t, schemaVersion: 2 }));
    learningTraceFindMany.mockResolvedValue(traces);
    const snap = await buildUserDataExport('u1');
    const lu = (t: { kind: unknown; payload: unknown; schemaVersion: unknown }) => [
      t.kind,
      t.payload,
      t.schemaVersion,
    ];
    expect(snap.learningTraces.map(lu)).toEqual(traces.map(lu));
    expect(snap.deduit.videos).toEqual([{ unitKey: VIDEO_FICTIVE, secondesVues: 30 }]);
  });

  it('un compte sans trace de video n a aucune video dans le deduit, sans erreur', async () => {
    const vide = await buildUserDataExport('u1');
    expect(vide.deduit.videos).toEqual([]);
    expect(vide.deduit).not.toHaveProperty('omissionVideos');
    learningTraceFindMany.mockResolvedValue([
      trace(1, 'carte', 'module-fictif.carte.lecture', MESURE_CARTE),
    ]);
    const carte = await buildUserDataExport('u1');
    expect(carte.learningTraces, 'temoin : la trace de carte est exportee').toHaveLength(1);
    expect(carte.deduit.videos).toEqual([]);
    expect(carte.deduit).not.toHaveProperty('omissionVideos');
  });

  it('une trace de video illisible laisse l export entier et nomme l omission', async () => {
    learningTraceFindMany.mockResolvedValue([
      trace(1, 'video', VIDEO_FICTIVE, mesureVideo([[0, 30]])),
      trace(2, 'video', VIDEO_FICTIVE, { plages: 'illisible' }),
    ]);
    const snap = await buildUserDataExport('u1');
    expect(snap.deduit.videos).toEqual([]);
    expect(snap.deduit.omissionVideos).toBe(OMISSION_VIDEOS);
    expect(OMISSION_VIDEOS).not.toBe(OMISSION_ETATS);
    expect(snap.learningTraces).toHaveLength(2);
  });

  it('l export d un autre membre ne contient aucune trace de celui-ci', async () => {
    const parMembre: Record<string, unknown[]> = {
      u1: [trace(1, 'video', VIDEO_FICTIVE, mesureVideo([[0, 30]]))],
    };
    learningTraceFindMany.mockImplementation(
      async (args: { where?: { userId?: string } }) => parMembre[args?.where?.userId ?? ''] ?? [],
    );
    const autre = await buildUserDataExport('u2');
    expect(autre.learningTraces).toEqual([]);
    expect(autre.deduit.videos).toEqual([]);
    const sien = await buildUserDataExport('u1');
    expect(sien.learningTraces, 'temoin : le membre lit ses propres traces').toHaveLength(1);
    expect(sien.deduit.videos).toHaveLength(1);
  });
});

// =============================================================================
// Session 21 — RGPD portability COVERAGE CONTRACT
// =============================================================================

describe('export coverage contract — every User relation is classified', () => {
  // Why this guard matters : the previous export silently covered only 12 of
  // the ~39 `User` relations while the UI promised "100% of your data" — a
  // GDPR art.20 misrepresentation. This test parses the live Prisma schema and
  // fails if ANY `User` relation is neither exported nor explicitly
  // whitelisted-excluded, turning a silent drift into a hard failure.
  //
  // NOTE: if a future change adds a new *enum*-typed field to `User`, add it to
  // `USER_ENUM_TYPES` below (the parser can't tell a custom enum from a model
  // relation by syntax alone). A failure here means "classify the new relation".
  const SCALAR_TYPES = new Set([
    'String',
    'Int',
    'BigInt',
    'Float',
    'Decimal',
    'Boolean',
    'DateTime',
    'Json',
    'Bytes',
  ]);
  const USER_ENUM_TYPES = new Set(['UserRole', 'UserStatus']);

  function parseUserRelationFields(): string[] {
    const schemaPath = fileURLToPath(new URL('../../../prisma/schema.prisma', import.meta.url));
    const schema = readFileSync(schemaPath, 'utf8');
    const block = schema.match(/^model User \{([\s\S]*?)^\}/m)?.[1];
    if (!block) throw new Error('Could not locate `model User` block in schema.prisma');

    const fields: string[] = [];
    for (const rawLine of block.split('\n')) {
      const m = rawLine.match(/^\s+([a-zA-Z][a-zA-Z0-9_]*)\s+([A-Za-z][A-Za-z0-9_]*)(\[\]|\?)?/);
      if (!m) continue; // comments (//, ///), @@attributes, blank lines
      const field = m[1]!;
      const type = m[2]!;
      if (SCALAR_TYPES.has(type) || USER_ENUM_TYPES.has(type)) continue;
      fields.push(field);
    }
    return fields;
  }

  it('parses a plausible number of User relations from the schema', () => {
    const relations = parseUserRelationFields();
    // Sanity floor — if the parser silently matches nothing, the coverage
    // assertions below would pass vacuously.
    expect(relations.length).toBeGreaterThan(20);
  });

  it('classifies every User relation as exported XOR excluded (no silent gap)', () => {
    const relations = parseUserRelationFields();
    const exported = new Set<string>(EXPORTED_USER_RELATIONS);
    const excluded = new Set<string>(Object.keys(EXCLUDED_USER_RELATIONS));

    const unclassified = relations.filter((r) => !exported.has(r) && !excluded.has(r));
    expect(unclassified, `Unclassified User relations: ${unclassified.join(', ')}`).toEqual([]);
  });

  it('has no stale entries in the exported/excluded lists (must exist in schema)', () => {
    const relations = new Set(parseUserRelationFields());
    const stale = [...EXPORTED_USER_RELATIONS, ...Object.keys(EXCLUDED_USER_RELATIONS)].filter(
      (r) => !relations.has(r),
    );
    expect(stale, `Listed relations absent from schema: ${stale.join(', ')}`).toEqual([]);
  });

  it('keeps exported and excluded sets disjoint', () => {
    const excluded = new Set(Object.keys(EXCLUDED_USER_RELATIONS));
    const overlap = EXPORTED_USER_RELATIONS.filter((r) => excluded.has(r));
    expect(overlap, `Relations both exported and excluded: ${overlap.join(', ')}`).toEqual([]);
  });
});

// =============================================================================
// RC#4 — Trade-transitive PII coverage contract
// =============================================================================

describe('export coverage contract — Trade child relations (transitive PII)', () => {
  // Why this guard matters : `TradeMedia` silently leaked OUT of the export for
  // weeks. The `model User` guard above can't catch it — TradeMedia hangs off
  // `Trade`, not `User`, so it never appears as a User relation. The deletion
  // path (`account/deletion.ts`) DID purge `media.fileKey` as member PII, but
  // the art.20 export never read it. This guard parses `model Trade` and fails
  // if any 1-N child table (member PII queried via the parent trade's owner) is
  // not classified — turning the next "table under Trade" into a hard failure.
  const SCALAR_TYPES = new Set([
    'String',
    'Int',
    'BigInt',
    'Float',
    'Decimal',
    'Boolean',
    'DateTime',
    'Json',
    'Bytes',
  ]);

  // How each 1-N child relation of `Trade` is covered by the export.
  const TRADE_CHILD_COVERAGE: Readonly<Record<string, string>> = {
    annotations: 'Exported as the derived `tradeAnnotations` bucket (corrections received).',
    media: 'Exported as the derived `tradeMedia` bucket (§31 multi-capture screenshots).',
    discrepancies: 'Exported via the member-scoped `discrepancies` reader (memberId-keyed).',
  };

  function parseTradeListRelations(): string[] {
    const schemaPath = fileURLToPath(new URL('../../../prisma/schema.prisma', import.meta.url));
    const schema = readFileSync(schemaPath, 'utf8');
    const block = schema.match(/^model Trade \{([\s\S]*?)^\}/m)?.[1];
    if (!block) throw new Error('Could not locate `model Trade` block in schema.prisma');

    const fields: string[] = [];
    for (const rawLine of block.split('\n')) {
      // Only list relations (`Type[]`). Scalar arrays (e.g. `tags String[]`)
      // are member content already inside the exported Trade row, not a
      // separate table — excluded by the SCALAR_TYPES check.
      const m = rawLine.match(/^\s+([a-zA-Z][a-zA-Z0-9_]*)\s+([A-Za-z][A-Za-z0-9_]*)\[\]/);
      if (!m) continue;
      const field = m[1]!;
      const type = m[2]!;
      if (SCALAR_TYPES.has(type)) continue;
      fields.push(field);
    }
    return fields;
  }

  it('parses the expected Trade child relations from the schema', () => {
    const children = parseTradeListRelations();
    expect(children).toContain('media');
    expect(children).toContain('annotations');
  });

  it('classifies every Trade child relation (no silent transitive PII gap)', () => {
    const children = parseTradeListRelations();
    const classified = new Set(Object.keys(TRADE_CHILD_COVERAGE));
    const unclassified = children.filter((c) => !classified.has(c));
    expect(
      unclassified,
      `Unclassified Trade child relations (member PII not covered by export): ${unclassified.join(', ')}`,
    ).toEqual([]);
  });

  it('has no stale Trade-child classifications (must exist in schema)', () => {
    const children = new Set(parseTradeListRelations());
    const stale = Object.keys(TRADE_CHILD_COVERAGE).filter((c) => !children.has(c));
    expect(stale, `Listed Trade children absent from schema: ${stale.join(', ')}`).toEqual([]);
  });
});

describe('summariseExport', () => {
  it('counts every section', () => {
    const summary = summariseExport({
      ...EMPTY_SNAPSHOT,
      trades: [{}, {}, {}] as never,
      tradeAnnotations: [{}] as never,
      tradeMedia: [{}, {}] as never,
      dailyCheckins: [{}, {}] as never,
      douglasDeliveries: [{}] as never,
      weeklyReports: [{}] as never,
      pushSubscriptions: [{}, {}] as never,
      notificationPreferences: [{}] as never,
      auditLogs: [{}, {}, {}, {}] as never,
      habitLogs: [{}, {}, {}] as never,
      mindsetChecks: [{}, {}] as never,
      onboardingInterview: { id: 'oi' } as never,
      memberProfile: { id: 'mp' } as never,
      alerts: [{}, {}] as never,
    });
    expect(summary).toMatchObject({
      schemaVersion: EXPORT_SCHEMA_VERSION,
      tradeCount: 3,
      tradeAnnotationCount: 1,
      tradeMediaCount: 2,
      dailyCheckinCount: 2,
      behavioralScoreCount: 0,
      douglasDeliveryCount: 1,
      douglasFavoriteCount: 0,
      weeklyReportCount: 1,
      pushSubscriptionCount: 2,
      notificationPreferenceCount: 1,
      notificationQueueCount: 0,
      auditLogCount: 4,
      habitLogCount: 3,
      mindsetCheckCount: 2,
      onboardingInterviewCount: 1,
      memberProfileCount: 1,
      alertCount: 2,
    });
  });
});

describe('buildExportFilename', () => {
  it('uses the last 6 characters of the userId + the local-day date', () => {
    const filename = buildExportFilename(
      { ...EMPTY_SNAPSHOT, exportedAt: '2026-05-08T10:24:00.000Z' },
      'cuid_abcdefghij',
    );
    // userId is 15 chars, slice(-6) takes the last 6 → "efghij".
    expect(filename).toBe('fxmily-data-efghij-2026-05-08.json');
  });
});

// =============================================================================
// J10 Phase A — extended edge cases (added 2026-05-09)
// =============================================================================

describe('buildUserDataExport — fresh-user / empty-state', () => {
  // Why this edge case matters : a user that just signed up but never
  // submitted any trade or check-in must still get a valid, schema-versioned
  // export (article 20 GDPR — even an empty dataset must be portable). The
  // snapshot must NOT throw because every section is empty.
  it('returns valid empty-array sections for a brand-new user with zero data anywhere', async () => {
    userFindUnique.mockResolvedValueOnce({
      ...SAFE_USER,
      id: 'u_fresh',
      email: 'fresh@example.com',
      firstName: null,
      lastName: null,
    });

    const snap = await buildUserDataExport('u_fresh');

    // Every collection is an empty array (not null, not undefined).
    expect(snap.trades).toEqual([]);
    expect(snap.tradeAnnotations).toEqual([]);
    expect(snap.dailyCheckins).toEqual([]);
    expect(snap.behavioralScores).toEqual([]);
    expect(snap.douglasDeliveries).toEqual([]);
    expect(snap.douglasFavorites).toEqual([]);
    expect(snap.weeklyReports).toEqual([]);
    expect(snap.pushSubscriptions).toEqual([]);
    expect(snap.notificationPreferences).toEqual([]);
    expect(snap.notificationQueue).toEqual([]);
    expect(snap.auditLogs).toEqual([]);
    expect(snap.habitLogs).toEqual([]);
    expect(snap.trainingTrades).toEqual([]);
    expect(snap.constancyScores).toEqual([]);
    // Singular relations are null, not throwing.
    expect(snap.onboardingInterview).toBeNull();
    expect(snap.memberProfile).toBeNull();
    // User itself is hydrated.
    expect(snap.user?.email).toBe('fresh@example.com');
    // Summary on a fresh snapshot must be all zeros.
    const summary = summariseExport(snap);
    expect(summary.tradeCount).toBe(0);
    expect(summary.auditLogCount).toBe(0);
    expect(summary.onboardingInterviewCount).toBe(0);
  });

  // Why this edge case matters : a heavy-trader with thousands of trades
  // could push the JSON payload to a size that breaks downloads (browser
  // memory / R2 egress / Cloudflare 100 MB limit). We sanity-check that the
  // serialised payload for 5000 minimal trades stays well under 50 MB so the
  // current architecture (single in-memory JSON.stringify) is safe at the V1
  // member cap of ~1000.
  it('keeps JSON payload < 50 MB even for a power-user with 5000 trades (sanity check)', async () => {
    const largeTrades = Array.from({ length: 5000 }, (_, i) => ({
      id: `trade_${i}`,
      userId: 'u_power',
      pair: 'EURUSD',
      direction: 'long',
      entryPrice: 1.085 + i * 0.0001,
      exitPrice: 1.087,
      size: 0.1,
      pnl: 200,
      openedAt: new Date('2026-05-08T08:00:00Z'),
      closedAt: new Date('2026-05-08T09:00:00Z'),
      createdAt: new Date('2026-05-08T09:00:00Z'),
      updatedAt: new Date('2026-05-08T09:00:00Z'),
      session: 'london',
      notes: null,
      screenshots: [],
    }));
    tradeFindMany.mockResolvedValueOnce(largeTrades);
    userFindUnique.mockResolvedValueOnce({
      ...SAFE_USER,
      id: 'u_power',
      email: 'power@example.com',
      firstName: null,
      lastName: null,
    });

    const snap = await buildUserDataExport('u_power');
    const serialised = JSON.stringify(snap);
    const sizeBytes = Buffer.byteLength(serialised, 'utf8');
    const sizeMb = sizeBytes / (1024 * 1024);

    expect(snap.trades.length).toBe(5000);
    // Sanity ceiling : 5000 trades should stay well below 50 MB. If this
    // assertion ever trips, the route handler needs streaming JSON.
    expect(sizeMb).toBeLessThan(50);
  });
});

describe('summariseExport — defensive shape handling', () => {
  // Why this edge case matters : `summariseExport` is also called from the
  // POST route to build the audit metadata. If a future schema change adds
  // an unexpected extra field on the snapshot (e.g. a V2 `subscriptions`
  // section), the summariser must not crash on the existing keys. We pin
  // that the function only reads the well-known keys it knows about.
  it('ignores foreign / unknown fields on the snapshot (forward-compat)', () => {
    const snap = {
      ...EMPTY_SNAPSHOT,
      trades: [{}, {}] as never,
      // Foreign field that doesn't exist in the type — added by a hypothetical
      // future schema. The summariser must remain a pure projection.
      mysteryFutureSection: [{}, {}, {}],
      anotherUnknownKey: 'value',
    } as unknown as Parameters<typeof summariseExport>[0];

    const summary = summariseExport(snap);

    expect(summary.tradeCount).toBe(2);
    // No unknown counter snuck into the output.
    expect(Object.keys(summary)).toEqual([
      'schemaVersion',
      'tradeCount',
      'tradeAnnotationCount',
      'tradeMediaCount',
      'dailyCheckinCount',
      'behavioralScoreCount',
      'douglasDeliveryCount',
      'douglasFavoriteCount',
      'weeklyReportCount',
      'pushSubscriptionCount',
      'notificationPreferenceCount',
      'notificationQueueCount',
      'auditLogCount',
      'weeklyReviewCount',
      'reflectionEntryCount',
      'habitLogCount',
      'trainingTradeCount',
      'trainingAnnotationCount',
      'trainingDebriefCount',
      'trainingSessionCount',
      'monthlyDebriefCount',
      'mindsetCheckCount',
      'preTradeCheckCount',
      'onboardingInterviewCount',
      'onboardingAnswerCount',
      'memberProfileCount',
      'memberProfileMonthlySnapshotCount',
      'weeklyScheduleQuestionnaireCount',
      'adaptiveCalendarCount',
      'meetingAttendanceCount',
      'brokerAccountCount',
      'mt5AccountProofCount',
      'discrepancyCount',
      'constancyScoreCount',
      'scoreEventCount',
      'alertCount',
      'trackingEntryCount',
      'trackingScheduleCount',
      'mentalMicroObjectiveCount',
      'offDayCount',
      'leaderboardSnapshotCount',
      'learningTraceCount',
      'learningEventCount',
      'learningQuizAttemptCount',
      'formationFreeAnswerCount',
      'formationDeliveryCount',
      'formationPreferenceCount',
      'formationGainCount',
      'formationEchangeCount',
      'formationRefusCount',
      'trainingExAnteCount',
    ]);
  });
});

describe('buildExportFilename — userId edge cases', () => {
  // Why this edge case matters : while real cuids are 25 chars, defensive
  // handling of a shorter userId (test data, support tooling, future ID
  // format change) must not crash or produce a malformed filename. With a
  // 5-char userId, slice(-6) returns the entire string (5 chars).
  it('handles a userId shorter than 6 chars by using the whole string', () => {
    const filename = buildExportFilename(
      { ...EMPTY_SNAPSHOT, exportedAt: '2026-05-08T10:00:00.000Z' },
      'u1234',
    );
    expect(filename).toBe('fxmily-data-u1234-2026-05-08.json');
  });

  // Why this edge case matters : a 1-char userId still produces a valid,
  // non-empty filename. We pin this so any future "minimum length" bug
  // (e.g. forgetting the slice fallback) is caught.
  it('still produces a valid filename for a 1-char userId', () => {
    const filename = buildExportFilename(
      { ...EMPTY_SNAPSHOT, exportedAt: '2026-05-08T10:00:00.000Z' },
      'a',
    );
    expect(filename).toBe('fxmily-data-a-2026-05-08.json');
    expect(filename).toMatch(/^fxmily-data-.+-\d{4}-\d{2}-\d{2}\.json$/);
  });
});

// The reviews are read apart (`lireRevisionsDues`, its own tests) ; here, only what the export does with them.
const revisionsLues = vi.hoisted(() => ({
  prochaines: [] as { notionId: string }[][],
  echec: false,
}));
vi.mock('@/lib/pedagogie/revisions-lecture', () => ({
  lireRevisionsDues: async () => {
    if (revisionsLues.echec) throw new TypeError('echec fictif');
    return revisionsLues.prochaines.shift() ?? [];
  },
}));

// The points are read apart (`lireAvantAppel`, its own tests) ; here, only what the export does with them.
const pointsLus = vi.hoisted(() => ({
  vue: null as unknown,
  echec: false,
  demandes: [] as string[],
}));
vi.mock('@/lib/admin/avant-appel-service', () => ({
  lireAvantAppel: async (userId: string) => {
    pointsLus.demandes.push(userId);
    if (pointsLus.echec) throw new TypeError('echec fictif');
    return pointsLus.vue;
  },
}));
