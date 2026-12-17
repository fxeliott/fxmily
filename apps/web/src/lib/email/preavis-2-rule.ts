import { localDateOf, localInstantToUtc, shiftLocalDate } from '@/lib/checkin/timezone';

/**
 * The one source of the second formation notice's rule (restored from B3-16): its claim type and period, the common date, the lead days,
 * the day a notice announces, and the survey of who is served. Pure: no `react-dom/server`, no `server-only`, no
 * database, so the sender (`preavis-2-dispatch.ts`) and its tests read the SAME values.
 */

export const FORMATION_NOTICE_CLAIM_TYPE = 'preavis_formation_m1_v2';
/** The day this version of the notice was frozen: the claim period, so each member is served once. */
export const FORMATION_NOTICE_CLAIM_PERIOD = '2026-12-05';
/**
 * Earliest opening day written in every notice (`YYYY-MM-DD`). Set here, in code, on the day of the send, so that
 * every pass writes the same date. `null`: `witness` and `send` refuse.
 * Never move it earlier once a notice is delivered: the rule recomputes each entry from it (A7).
 * Its value: the `minCommonDate` of the dry run of the day of the wave (last planned day + 15 days, Paris).
 */
export const NOTICE_COMMON_DATE: string | null = '2026-12-22';
/**
 * The backups sentence of the privacy policy (`PRIVACY_BACKUPS`, section 4): its words were approved word for word,
 * once the facts behind them were read on the server and the storage's expiry rule was set;
 * `NOTICE_DETAIL` quotes it. `false`: `backups_sentence_pending` no longer refuses, and every other lock of a send
 * stays: `NOTICE_COMMON_DATE`, the exact `--confirm`, the send key, dry-run by default (E18). Set it back to `true`
 * if a sentence must wait again: `witness` and `send` then refuse before any read (E17 plays it).
 */
export const NOTICE_BACKUPS_PENDING: boolean = false;
/**
 * `UserStatus` values that receive the notice: `active` only. Product decision: a suspended account is a former
 * member and receives nothing; made active again, it is served at the next pass, like an arrival, with its own date.
 */
export const NOTICE_RECIPIENT_STATUSES = ['active'] as const;
/** Days between a notice's Paris send day and the earliest opening it may announce. */
export const NOTICE_LEAD_DAYS = 15;

/**
 * The suppression list's normalization of an address (`normalizeEmail` of `suppression.ts`, which imports `server-only`),
 * here so that the formation's gate and the numbers command look an address up the way the list stored it, from a
 * module a script can load. Pinned equal to the list's own by `preavis-2-rule.test.ts` (T7).
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export interface NoticeUser {
  id: string;
  email: string;
  firstName: string | null;
  role: string;
  status: string;
  deletedAt: Date | null;
  createdAt: Date;
}

/** A claim of this type and period. */
export interface NoticeClaimRow {
  userId: string;
  deliveredAt: Date | null;
  createdAt: Date;
}

export interface NoticeSurvey {
  recipients: number;
  served: number;
  reservedNoProof: number;
  unreachable: number;
  servedThenSuppressed: number;
  remaining: number;
}

export function parisDay(now: Date): string {
  return localDateOf(now, 'Europe/Paris');
}

/**
 * 0 h in Paris of a `YYYY-MM-DD` day, as an instant. Here so that the formation's rule and the opening command never
 * import the frozen check-in surface themselves (`learning-isolation.test.ts`).
 */
export function parisMidnight(day: string): Date {
  return localInstantToUtc(day, 0, 0, 0, 0, 'Europe/Paris');
}

/** The later of the common date and the Paris send day plus `NOTICE_LEAD_DAYS`. */
export function noticeDayFor(commonDate: string, sentAt: Date): string {
  const own = shiftLocalDate(parisDay(sentAt), NOTICE_LEAD_DAYS);
  return own > commonDate ? own : commonDate;
}

/** The members who receive the notice, oldest account first. */
export function recipients(users: NoticeUser[]): NoticeUser[] {
  const statuses: readonly string[] = NOTICE_RECIPIENT_STATUSES;
  return users
    .filter((u) => u.role === 'member' && u.deletedAt === null && statuses.includes(u.status))
    .sort(
      (a, b) =>
        a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
}

export async function survey(
  members: NoticeUser[],
  claims: NoticeClaimRow[],
  isSuppressed: (email: string) => Promise<boolean>,
): Promise<NoticeSurvey> {
  const byUser = new Map(claims.map((c) => [c.userId, c]));
  const s: NoticeSurvey = {
    recipients: members.length,
    served: 0,
    reservedNoProof: 0,
    unreachable: 0,
    servedThenSuppressed: 0,
    remaining: 0,
  };
  for (const u of members) {
    const claim = byUser.get(u.id);
    const suppressed = await isSuppressed(u.email);
    if (claim?.deliveredAt) {
      s.served++;
      if (suppressed) s.servedThenSuppressed++;
    } else if (claim) s.reservedNoProof++;
    else if (suppressed) s.unreachable++;
    else s.remaining++;
  }
  return s;
}
