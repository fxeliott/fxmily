import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { parseLocalDate, shiftLocalDate } from '@/lib/checkin/timezone';
import type { EmailSendResult, SendEmailParams } from '@/lib/email/client';
import type { DispatchClaimResult } from '@/lib/email/dispatch-claim-core';
import {
  FORMATION_NOTICE_CLAIM_PERIOD,
  FORMATION_NOTICE_CLAIM_TYPE,
  NOTICE_BACKUPS_PENDING,
  NOTICE_LEAD_DAYS,
  noticeDayFor,
  parisDay,
  recipients,
  survey,
  type NoticeClaimRow,
  type NoticeUser,
} from '@/lib/email/preavis-2-rule';
import {
  FORMATION_NOTICE_SUBJECT,
  FormationNoticeEmail,
  formationNoticeText,
  type FormationNoticeEmailProps,
} from '@/lib/email/templates/preavis-2-email';

/**
 * The second 14-day notice of the formation, sent once per member with a proof of delivery per member: the
 * tool of the first notice, restored under new names and a new claim type.
 *
 * This is the decision core of `scripts/send-preavis-2.ts`. It never touches the database or the mail
 * service itself: every outside effect is a parameter (`NoticeDeps`), so the tests run the real decisions with fakes.
 * No `server-only` here, and `client.ts` is only imported as a type: the command loads the real sender through
 * `deps.loadSender`, which this module calls in `witness` and `send` only, after every refusal has been decided.
 *
 * Journal rule: one JSON line per event, carrying ids, outcomes and an error's name and code. Never an address,
 * never a first name, never `error.message` (a Prisma or Resend message can echo the recipient).
 */

// The rule's values live in `preavis-2-rule.ts`, the one source (B3-16), re-exported here unchanged.
export {
  FORMATION_NOTICE_CLAIM_PERIOD,
  FORMATION_NOTICE_CLAIM_TYPE,
  NOTICE_COMMON_DATE,
  NOTICE_LEAD_DAYS,
  NOTICE_RECIPIENT_STATUSES,
  noticeDayFor,
  parisDay,
  type NoticeClaimRow,
  type NoticeUser,
} from '@/lib/email/preavis-2-rule';
/** The pass stops when the day's app-wide send counter reaches this (the app's own cap is 100). */
export const NOTICE_DAILY_STOP = 60;
export const NOTICE_FAILURE_STREAK = 3;
/** Gmail clips a message around 102 KB. */
export const NOTICE_WEIGHT_WARN_BYTES = 100_000;

const MODES = ['dry-run', 'witness', 'send', 'report'] as const;
type Mode = (typeof MODES)[number];
/** `--envoi`: one e-mail only, this notice. */
const ENVOIS = ['preavis'] as const;
type Envoi = (typeof ENVOIS)[number];

export type NoticeSender = (p: SendEmailParams) => Promise<EmailSendResult>;

/** What a `--envoi` sends: its subject, its template, its text version. */
interface NoticeMail {
  subject: string;
  Email: (p: FormationNoticeEmailProps) => ReactElement;
  text: (p: FormationNoticeEmailProps) => string;
}
const MAILS: Record<Envoi, NoticeMail> = {
  preavis: {
    subject: FORMATION_NOTICE_SUBJECT,
    Email: FormationNoticeEmail,
    text: formationNoticeText,
  },
};

export interface NoticeDeps {
  /**
   * Members, `deletedAt` empty, any status (filtered and ordered again here; the second message's dry run counts the
   * suspended ones it leaves out).
   */
  listMembers(): Promise<NoticeUser[]>;
  /** Admins, not deleted, active. */
  listWitnessCandidates(): Promise<NoticeUser[]>;
  /** The claims of this type and `period`. */
  listClaims(period: string): Promise<NoticeClaimRow[]>;
  isSuppressed(email: string): Promise<boolean>;
  /** Today's (Paris) app-wide send counter. */
  dailyCount(): Promise<number>;
  claim(userId: string, period: string): Promise<DispatchClaimResult>;
  markDelivered(claimId: string): Promise<void>;
  release(claimId: string): Promise<void>;
  loadSender(): Promise<NoticeSender>;
  hasSendKey: boolean;
  commonDate: string | null;
  now(): Date;
  pause(ms: number): Promise<void>;
  log(line: string): void;
  writeFile(path: string, content: string): void;
}

const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** `2026-12-01` → « 1er décembre 2026 », no weekday. */
export function formatFrenchDate(day: string): string {
  const d = parseLocalDate(day);
  const n = d.getUTCDate();
  return `${n === 1 ? '1er' : n} ${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCFullYear()}`;
}

/**
 * The mail service counts its quota by UTC day, the app counter by Paris day: they agree only while both days are
 * the same (outside 00:00 to 01:00 Paris, 02:00 in summer).
 */
function dayDiffersFromUtc(t: Date): boolean {
  return parisDay(t) !== t.toISOString().slice(0, 10);
}

export function isTooHeavy(bytes: number): boolean {
  return bytes >= NOTICE_WEIGHT_WARN_BYTES;
}

/** Today takes what is left under the stop, every following day `NOTICE_DAILY_STOP`. */
export function planWave(remaining: number, sentToday: number, today: string) {
  const possibleToday = Math.min(remaining, Math.max(0, NOTICE_DAILY_STOP - sentToday));
  const extraDays = Math.ceil((remaining - possibleToday) / NOTICE_DAILY_STOP);
  const lastDay = shiftLocalDate(today, extraDays);
  return {
    possibleToday,
    daysNeeded: (possibleToday > 0 ? 1 : 0) + extraDays,
    lastDay,
    minCommonDate: shiftLocalDate(lastDay, NOTICE_LEAD_DAYS),
  };
}

export function renderNotice(props: FormationNoticeEmailProps, mail: NoticeMail = MAILS.preavis) {
  const html = renderToStaticMarkup(createElement(mail.Email, props));
  const text = mail.text(props);
  return {
    html,
    text,
    htmlBytes: Buffer.byteLength(html, 'utf8'),
    textBytes: Buffer.byteLength(text, 'utf8'),
  };
}

/** A wave starts with the oldest claim of a MEMBER (the witness's own claim does not count). */
function waveStartOf(members: NoticeUser[], claims: NoticeClaimRow[]): number | null {
  const memberIds = new Set(recipients(members).map((u) => u.id));
  let waveStart: number | null = null;
  for (const c of claims) {
    if (!memberIds.has(c.userId)) continue;
    const t = c.createdAt.getTime();
    if (waveStart === null || t < waveStart) waveStart = t;
  }
  return waveStart;
}

interface NoticeOptions {
  mode: Mode;
  envoi: Envoi;
  witnessId: string | null;
  pauseMs: number;
  renderTo: string | null;
}

/** The options, or the reason of a refusal. Option values are never echoed. */
function parseArgs(argv: string[]): NoticeOptions | string {
  let mode = 'dry-run';
  let envoi = 'preavis';
  let confirm: string | null = null;
  const opts: NoticeOptions = {
    mode: 'dry-run',
    envoi: 'preavis',
    witnessId: null,
    pauseMs: 1000,
    renderTo: null,
  };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    const value = argv[i + 1];
    if (value === undefined) return 'missing_value';
    if (key === '--mode') mode = value;
    else if (key === '--envoi') envoi = value;
    else if (key === '--confirm') confirm = value;
    else if (key === '--witness-id') opts.witnessId = value;
    else if (key === '--render-to') opts.renderTo = value;
    else if (key === '--pause-ms') {
      opts.pauseMs = Number(value);
      if (!Number.isInteger(opts.pauseMs) || opts.pauseMs < 0) return 'bad_pause';
    } else return 'unknown_option';
  }
  const known = MODES.find((m) => m === mode);
  if (!known) return 'bad_mode';
  const kind = ENVOIS.find((e) => e === envoi);
  if (!kind) return 'bad_envoi';
  const expected = FORMATION_NOTICE_CLAIM_TYPE;
  if ((known === 'witness' || known === 'send') && confirm !== expected) {
    return 'missing_confirm';
  }
  return { ...opts, mode: known, envoi: kind };
}

const SAFE_TOKEN = /^[\w.:-]{1,64}$/;

/** An id, a name or a code, only when it cannot carry an address or a sentence. */
function token(v: unknown): string | undefined {
  return (typeof v === 'string' || typeof v === 'number') && SAFE_TOKEN.test(String(v))
    ? String(v)
    : undefined;
}

function errorFields(error: unknown) {
  const e = (error ?? {}) as { name?: unknown; code?: unknown; providerError?: unknown };
  // `client.ts` keeps Resend's reason in `providerError`, its code as `name` (`validation_error`...).
  const p = e.providerError as { name?: unknown } | null | undefined;
  return { errorName: token(e.name) ?? 'unknown', errorCode: token(e.code) ?? token(p?.name) };
}

/** `EmailDeliveryError` with `maybeDelivered` (a timeout): the mail may have left. */
function isMaybeDelivered(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.name === 'EmailDeliveryError' &&
    (error as { maybeDelivered?: unknown }).maybeDelivered === true
  );
}

function isWitness(u: NoticeUser): boolean {
  return u.role === 'admin' && u.deletedAt === null && u.status === 'active';
}

/** Exit code: 0 pass finished or stopped by a cap, 1 refused, 2 stopped on failures. */
export async function runFormationNotice(argv: string[], deps: NoticeDeps): Promise<number> {
  const emit = (event: string, fields: Record<string, unknown>) =>
    deps.log(JSON.stringify({ event, ...fields }));
  const refuse = (reason: string, fields: Record<string, unknown> = {}) => {
    emit('refused', { reason, ...fields });
    return 1;
  };

  const opts = parseArgs(argv);
  if (typeof opts === 'string') return refuse(opts);
  const { mode } = opts;
  const period = FORMATION_NOTICE_CLAIM_PERIOD;
  const mail = MAILS[opts.envoi];
  // The member whose turn is running, named by a crash line (an id only).
  let turn: string | undefined;

  try {
    if (mode === 'dry-run' || mode === 'report') {
      const members = await deps.listMembers();
      const claims = await deps.listClaims(period);
      const s = await survey(recipients(members), claims, deps.isSuppressed);
      if (mode === 'report') {
        emit('summary', { mode, ...s, exitCode: 0 });
        return 0;
      }
      const dailyCount = await deps.dailyCount();
      const now = deps.now();
      const plan = planWave(s.remaining, dailyCount, parisDay(now));
      // A fictional member, dated as a pass started now would date him.
      const sample = renderNotice(
        {
          firstName: 'Prénom',
          dateAuPlusTot: formatFrenchDate(noticeDayFor(deps.commonDate ?? plan.minCommonDate, now)),
        },
        mail,
      );
      emit('summary', {
        mode,
        ...s,
        dailyCount,
        ...plan,
        // True: a pass started now stops before its first member (`utc_day_differs`).
        utcDayDiffers: dayDiffersFromUtc(now),
        htmlBytes: sample.htmlBytes,
        textBytes: sample.textBytes,
        weightWarning: isTooHeavy(sample.htmlBytes),
        exitCode: 0,
      });
      // After the summary: a file already there costs the render and a crash line, never the numbers.
      if (opts.renderTo) deps.writeFile(opts.renderTo, sample.html);
      return 0;
    }

    const commonDate = deps.commonDate;
    if (commonDate === null) return refuse('common_date_unset');
    // While the backups sentence waits for the approval of its words: no real send, witness included.
    if (NOTICE_BACKUPS_PENDING) {
      return refuse('backups_sentence_pending', {
        todo: 'approved backups sentence in NOTICE_DETAIL, then NOTICE_BACKUPS_PENDING false',
      });
    }
    // Decided before the sender is loaded: without a key, `client.ts` would print every address.
    if (!deps.hasSendKey) return refuse('missing_send_key');

    const candidates = (await deps.listWitnessCandidates()).filter(isWitness);
    const witness =
      opts.witnessId === null
        ? candidates.length === 1
          ? candidates[0]
          : undefined
        : candidates.find((u) => u.id === opts.witnessId);
    if (!witness) {
      return refuse(opts.witnessId === null ? 'witness_not_unique' : 'witness_not_found', {
        candidates: candidates.length,
      });
    }

    let list = [witness];
    let waveStart: number | null = null;
    // A member claim with no proof when the pass starts (a timeout, a lost proof, a killed pass): the mail may have
    // left. The claim core answers `in_flight` for 30 minutes, then hands the row back, and the notice goes again:
    // a duplicate is better than an unproven notice. Its line and the summary say so (`resentUnproven`).
    let unproven = new Set<string>();
    if (mode === 'send') {
      const claims = await deps.listClaims(period);
      if (!claims.some((c) => c.userId === witness.id && c.deliveredAt !== null)) {
        return refuse('witness_not_served');
      }
      unproven = new Set(claims.filter((c) => c.deliveredAt === null).map((c) => c.userId));
      const members = await deps.listMembers();
      waveStart = waveStartOf(members, claims);
      list = recipients(members);
      const s = await survey(list, claims, deps.isSuppressed);
      if (s.served === 0) {
        const plan = planWave(s.remaining, await deps.dailyCount(), parisDay(deps.now()));
        if (commonDate < plan.minCommonDate) {
          return refuse('common_date_too_early', {
            commonDate,
            minCommonDate: plan.minCommonDate,
          });
        }
      }
    }

    const send = await deps.loadSender();
    const n = {
      delivered: 0,
      alreadyServed: 0,
      inFlight: 0,
      resentUnproven: 0,
      unreachable: 0,
      uncertain: 0,
      failed: 0,
      arrivalPending: 0,
    };
    let stoppedBy: string | null = null;
    let streak = 0;
    let pauseDue = false;

    for (const u of list) {
      turn = u.id;
      if (pauseDue) {
        await deps.pause(opts.pauseMs);
        pauseDue = false;
      }
      // Also stops a pass that crosses midnight.
      if (dayDiffersFromUtc(deps.now())) {
        stoppedBy = 'utc_day_differs';
        break;
      }
      if ((await deps.dailyCount()) >= NOTICE_DAILY_STOP) {
        stoppedBy = 'daily_cap';
        break;
      }
      if (await deps.isSuppressed(u.email)) {
        n.unreachable++;
        emit('recipient', { userId: u.id, outcome: 'suppressed' });
        continue;
      }
      // Built before the claim: a malformed common date crashes here, with no claim held.
      const props: FormationNoticeEmailProps = {
        firstName: u.firstName?.trim() || null,
        dateAuPlusTot: formatFrenchDate(noticeDayFor(commonDate, deps.now())),
        arriveApres: waveStart !== null && u.createdAt.getTime() > waveStart,
      };
      // An account created after the wave started: its variant has no approved words yet, so it waits, unclaimed.
      if (props.arriveApres) {
        n.arrivalPending++;
        emit('recipient', { userId: u.id, outcome: 'arrival_variant_pending' });
        continue;
      }
      const claim = await deps.claim(u.id, period);
      if (!claim.ok) {
        if (claim.reason === 'already_delivered') n.alreadyServed++;
        else n.inFlight++;
        emit('recipient', { userId: u.id, outcome: claim.reason });
        continue;
      }
      const again = unproven.has(u.id);
      if (again) n.resentUnproven++;
      const ids = {
        userId: u.id,
        claimId: claim.claimId,
        ...(again ? { resentUnproven: true } : {}),
      };

      pauseDue = true;
      let result: EmailSendResult;
      try {
        result = await send({
          to: u.email,
          subject: mail.subject,
          react: createElement(mail.Email, props),
          text: mail.text(props),
        });
      } catch (error) {
        const fields = { ...ids, ...errorFields(error) };
        if (isMaybeDelivered(error)) {
          // Left without `delivered_at`: releasing it could send the same mail twice.
          n.uncertain++;
          emit('recipient', { ...fields, outcome: 'uncertain' });
          // A service that times out on every member would otherwise hold up to the whole day's list.
          if (++streak >= NOTICE_FAILURE_STREAK) {
            stoppedBy = 'failures';
            break;
          }
          continue;
        }
        await deps.release(claim.claimId);
        n.failed++;
        emit('recipient', { ...fields, outcome: 'failed' });
        if (++streak >= NOTICE_FAILURE_STREAK) {
          stoppedBy = 'failures';
          break;
        }
        continue;
      }

      const base = { ...ids, emailId: token(result.id) };
      if (result.delivered) {
        try {
          await deps.markDelivered(claim.claimId);
        } catch (error) {
          // Sent, but no proof: the claim stays open, and further sends would have none either.
          n.uncertain++;
          emit('recipient', { ...base, outcome: 'delivered_unproven', ...errorFields(error) });
          stoppedBy = 'proof_failed';
          break;
        }
        n.delivered++;
        streak = 0;
        emit('recipient', { ...base, outcome: 'delivered' });
        continue;
      }
      await deps.release(claim.claimId);
      if (result.permanent) {
        n.unreachable++;
        emit('recipient', { ...base, outcome: 'permanent' });
        continue;
      }
      emit('recipient', { ...base, outcome: 'app_cap' });
      stoppedBy = 'app_cap';
      break;
    }
    turn = undefined;

    const exitCode = stoppedBy === 'failures' || stoppedBy === 'proof_failed' ? 2 : 0;
    emit('summary', { mode, recipients: list.length, ...n, stoppedBy, exitCode });
    return exitCode;
  } catch (error) {
    emit('crashed', { mode, userId: turn, ...errorFields(error) });
    return 2;
  }
}
