import 'server-only';

import { createReadStream, createWriteStream, promises as fs, type ReadStream } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';

import { ZipArchive, type Archiver } from 'archiver';

import { buildUserDataExport, summariseExport, type UserDataExport } from '@/lib/account/export';
import { logAudit } from '@/lib/auth/audit';
import { db } from '@/lib/db';
import { enqueueDataExportReadyNotification } from '@/lib/notifications/enqueue';
import { reportError, reportWarning } from '@/lib/observability';
import {
  isR2Configured,
  localUploadPathFor,
  openR2ReadStream,
  parseStorageKey,
} from '@/lib/storage';

/**
 * J6 (admin-scale, scope 6) — asynchronous RGPD export WITH media.
 *
 * The interactive `POST /api/account/data/export` route (J10) streams a JSON
 * snapshot synchronously but carries NO media (only opaque storage keys). At
 * 100+ members with photos, building a full archive inside the HTTP request is
 * the wrong shape: it blocks the request, buffers megabytes, and times out the
 * reverse proxy. This module runs the heavy work OUT of the request via a
 * `DataExportJob` row + `after()` (see `app/account/data/actions.ts`).
 *
 * Streaming contract (« pas de buffer RAM », J6 spec §6): the ZIP is piped
 * `archiver → createWriteStream` straight to the uploads volume — the archive
 * bytes never sit whole in memory. Media are appended file-by-file
 * (`archive.file()` for the local hot path — one FD at a time; R2 stream for a
 * local miss), so a member with hundreds of screenshots never opens hundreds of
 * descriptors nor loads them all in RAM. Only the JSON snapshot is a single
 * transient string (bounded per member, unavoidable for art.20 portability).
 *
 * The resulting zip lives under `<UPLOADS_DIR>/data-exports/<jobId>.zip` — the
 * SAME persistent volume as member uploads (no new infra), served back by the
 * auth-gated `GET /api/account/data/export/[jobId]` streamer.
 */

const EXPORT_KEY_PREFIX = 'data-exports';
/** A Prisma cuid is lowercase alnum — reject anything else before it touches a path. */
const JOB_ID_RE = /^[a-z0-9]+$/i;

/**
 * A `pending`/`processing` job older than this survived a process restart:
 * `after()` runs in-process and does NOT resume across a redeploy (Fxmily
 * auto-deploys on every `main` push), so its build died mid-flight and the row
 * is a zombie. Reaped lazily on the member's next request / page load so a stale
 * job can never permanently lock a member out of a fresh export. A real archive
 * build finishes in seconds to a couple of minutes even for a heavy member, so
 * 15 min is comfortably above any legitimate in-flight job.
 */
export const STALE_EXPORT_JOB_MS = 15 * 60 * 1000;

function exportsRoot(): string {
  const fromEnv = process.env.UPLOADS_DIR;
  const uploadsRoot =
    fromEnv && fromEnv.trim().length > 0
      ? path.resolve(fromEnv)
      : // Mirror `lib/storage/local.ts`: keep the tracer off `process.cwd()`.
        path.resolve(/* turbopackIgnore: true */ process.cwd(), '.uploads');
  return path.join(uploadsRoot, EXPORT_KEY_PREFIX);
}

function exportZipPath(jobId: string): string {
  if (!JOB_ID_RE.test(jobId)) {
    throw new Error('invalid export job id');
  }
  return path.join(exportsRoot(), `${jobId}.zip`);
}

/** Logical result key persisted on the job row (never trusted for path resolution). */
export function exportResultKey(jobId: string): string {
  if (!JOB_ID_RE.test(jobId)) {
    throw new Error('invalid export job id');
  }
  return `${EXPORT_KEY_PREFIX}/${jobId}.zip`;
}

/** Download filename — never leaks the full jobId (last 6 chars only). */
export function buildExportZipFilename(jobId: string): string {
  return `fxmily-export-${jobId.slice(-6)}.zip`;
}

/**
 * S2-1 / K10-1 — the member's media come ONLY from the media columns named here,
 * never from a string found elsewhere in the snapshot. The former deep walk took
 * every well-formed storage key as the member's file, and nothing compared the
 * file's owner to the member: a free-text answer (or a note) equal to ANOTHER
 * member's key pulled that member's file into this archive. `field` is the
 * `Model.field` of `schema.prisma`; `export-archive.test.ts` fails when a `*Key`
 * column of the schema is in neither this list nor `NOT_MEDIA_KEY_FIELDS`, so a
 * new media column cannot be forgotten silently.
 */
interface MediaKeySource {
  readonly field: string;
  readonly read: (snapshot: UserDataExport) => ReadonlyArray<string | null | undefined>;
}

/** A section missing from a partial snapshot reads as empty: the collection stays total. */
function rows<T>(section: readonly T[] | null | undefined): readonly T[] {
  return section ?? [];
}

const MEDIA_KEY_SOURCES: readonly MediaKeySource[] = [
  { field: 'User.avatarKey', read: (s) => [s.user?.avatarKey] },
  {
    field: 'Trade.screenshotEntryKey',
    read: (s) => rows(s.trades).map((t) => t.screenshotEntryKey),
  },
  { field: 'Trade.screenshotExitKey', read: (s) => rows(s.trades).map((t) => t.screenshotExitKey) },
  { field: 'TradeMedia.fileKey', read: (s) => rows(s.tradeMedia).map((m) => m.fileKey) },
  {
    field: 'TradeAnnotation.mediaKey',
    read: (s) => rows(s.tradeAnnotations).map((a) => a.mediaKey),
  },
  {
    field: 'TrainingTrade.entryScreenshotKey',
    read: (s) => rows(s.trainingTrades).map((t) => t.entryScreenshotKey),
  },
  {
    field: 'TrainingAnnotation.mediaKey',
    read: (s) => rows(s.trainingAnnotations).map((a) => a.mediaKey),
  },
  {
    field: 'Mt5AccountProof.fileKey',
    read: (s) => rows(s.mt5AccountProofs).map((p) => p.fileKey),
  },
];

/** The `Model.field` of every media column the archive reads. */
export const MEDIA_KEY_FIELDS: readonly string[] = MEDIA_KEY_SOURCES.map((source) => source.field);

/**
 * Every other `*Key` column of the schema, by field name: how many columns carry
 * that name, and why none of them is a member file. Keyed by name rather than by
 * `Model.field`, so this module never names a model it does not read (a learning
 * table is swept by name by its own isolation test). A new `*Key` column still
 * fails `export-archive.test.ts`: an unknown name is unclassified, a known name
 * changes its column count.
 */
export const NOT_MEDIA_KEY_FIELDS: Readonly<Record<string, { columns: number; reason: string }>> = {
  p256dhKey: { columns: 1, reason: 'Web Push encryption key of a browser.' },
  authKey: { columns: 1, reason: 'Web Push authentication secret of a browser.' },
  questionKey: { columns: 2, reason: 'Slug of an interview question or of a course question.' },
  instrumentKey: { columns: 2, reason: 'Slug of a tracking instrument.' },
  occurrenceKey: { columns: 1, reason: 'Canonical slot of a tracking occurrence.' },
  resultKey: {
    columns: 1,
    reason: 'The export archive itself (`data-exports/`), never re-archived.',
  },
  unitKey: { columns: 2, reason: 'Slug of a learning unit.' },
  eventKey: { columns: 1, reason: 'UUID of a learning event.' },
  traceKey: { columns: 1, reason: 'Identifier of a learning trace, unique per member.' },
  attemptKey: { columns: 1, reason: 'Identifier of a quiz attempt, unique per member.' },
  exAnteKey: { columns: 1, reason: 'Identifier of an ex-ante record, unique per member.' },
  contentKey: { columns: 1, reason: 'Key of a course content entry within its family.' },
};

/**
 * True iff `key` is a well-formed storage key of the exported member: its path
 * segment is the member's id (`avatars/`, `trades/`, `training/`, `proofs/`) or
 * one of the member's trades (`annotations/`, `training_annotations/`: the
 * corrections the member received).
 */
function belongsToMember(
  key: string,
  userId: string,
  owned: { tradeIds: ReadonlySet<string>; trainingTradeIds: ReadonlySet<string> },
): boolean {
  let parsed: ReturnType<typeof parseStorageKey>;
  try {
    parsed = parseStorageKey(key);
  } catch {
    return false;
  }
  if (parsed.kind === 'annotation') return owned.tradeIds.has(parsed.tradeId);
  if (parsed.kind === 'training_annotation') {
    return owned.trainingTradeIds.has(parsed.trainingTradeId);
  }
  return parsed.userId === userId;
}

export interface MediaCollection {
  /** De-duplicated storage keys, each one proven to belong to the member. */
  keys: string[];
  /** Non-empty media-field values refused: not a storage key, or another owner's. */
  rejected: number;
}

export function collectMediaKeys(snapshot: UserDataExport, userId: string): MediaCollection {
  const owned = {
    tradeIds: new Set(rows(snapshot.trades).map((trade) => trade.id)),
    trainingTradeIds: new Set(rows(snapshot.trainingTrades).map((trade) => trade.id)),
  };
  const keys = new Set<string>();
  let rejected = 0;
  for (const source of MEDIA_KEY_SOURCES) {
    for (const value of source.read(snapshot)) {
      if (!value) continue; // No file in this field (e.g. a trade logged with a link only).
      if (belongsToMember(value, userId, owned)) keys.add(value);
      else rejected += 1;
    }
  }
  return { keys: [...keys], rejected };
}

/**
 * Append one media key to the archive. Local-first (lazy `archive.file`), R2
 * fallback (streamed). A media missing from BOTH stores is SKIPPED, never
 * fatal — a stale key must not abort a member's whole portability export.
 * Returns true iff the entry was queued.
 */
async function appendOneMedia(archive: Archiver, key: string): Promise<boolean> {
  let localPath: string;
  try {
    localPath = localUploadPathFor(key);
  } catch {
    return false;
  }
  try {
    await fs.access(localPath);
    archive.file(localPath, { name: `media/${key}` });
    return true;
  } catch {
    // Local miss — fall through to the offsite R2 mirror when configured.
  }
  if (isR2Configured()) {
    try {
      const { stream } = await openR2ReadStream(key);
      archive.append(Readable.fromWeb(stream as unknown as NodeWebReadableStream<Uint8Array>), {
        name: `media/${key}`,
      });
      return true;
    } catch {
      // Missing offsite too — skip this media, never fail the whole export.
    }
  }
  return false;
}

/**
 * Pipe the JSON snapshot + every resolvable media into a ZIP on the uploads
 * volume. Resolves once the write stream is fully flushed (`output` 'close').
 */
async function writeExportZip(
  target: string,
  snapshot: UserDataExport,
  mediaKeys: string[],
): Promise<{ appended: number; skipped: number }> {
  await fs.mkdir(path.dirname(target), { recursive: true });
  return await new Promise<{ appended: number; skipped: number }>((resolve, reject) => {
    const output = createWriteStream(target);
    // archiver@8 dropped the callable `archiver('zip')` factory — the format
    // archives are now classes (`new ZipArchive(...)`). Runtime-verified: the
    // package's root export is `{ Archiver, ZipArchive, TarArchive, JsonArchive }`,
    // no longer a function.
    const archive = new ZipArchive({ zlib: { level: 9 } });
    let appended = 0;
    let skipped = 0;
    let settled = false;
    const fail = (err: unknown): void => {
      if (settled) return;
      settled = true;
      reject(err instanceof Error ? err : new Error(String(err)));
    };
    output.on('close', () => {
      if (settled) return;
      settled = true;
      resolve({ appended, skipped });
    });
    output.on('error', fail);
    archive.on('error', fail);
    archive.on('warning', (err: Error & { code?: string }) => {
      // ENOENT = a file vanished between our `fs.access` and archiver reading it
      // (race with a concurrent deletion). Log + continue; anything else is fatal.
      if (err.code === 'ENOENT') {
        reportWarning('account.data.export_job', 'archive_entry_missing', {});
      } else {
        fail(err);
      }
    });
    archive.pipe(output);
    // The full JSON snapshot as one entry. The ZIP bytes stream to disk; only
    // this source string is transient in RAM (bounded per member).
    archive.append(JSON.stringify(snapshot, null, 2), { name: 'data.json' });
    void (async () => {
      try {
        for (const key of mediaKeys) {
          const ok = await appendOneMedia(archive, key);
          if (ok) appended += 1;
          else skipped += 1;
        }
        await archive.finalize();
      } catch (err) {
        fail(err);
      }
    })();
  });
}

/**
 * Best-effort removal of a job's zip artifact from the uploads volume. Never
 * throws (a missing file or a malformed id resolves to `false`). Shared by the
 * RGPD erasure sweep (`purgeMaterialisedDeletions`) and the per-member retention
 * prune below: the zip is a plain file on the LOCAL volume (never an R2 object,
 * never a `parseStorageKey` prefix), so `fs.rm` is the correct primitive rather
 * than `selectStorage().delete`.
 */
export async function removeExportZip(jobId: string): Promise<boolean> {
  let target: string;
  try {
    target = exportZipPath(jobId);
  } catch {
    return false; // malformed id — nothing to remove
  }
  try {
    await fs.rm(target, { force: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Reap a member's ZOMBIE export jobs: any `pending`/`processing` row older than
 * `STALE_EXPORT_JOB_MS` whose `after()` build died with the process. Marks them
 * `failed` so the dedup in `requestDataExportAction` can't reuse a zombie for
 * ever and lock the member out of a new export. Atomic (`updateMany`),
 * idempotent, best-effort (a reap failure never blocks the caller). Returns the
 * number of jobs reaped.
 */
export async function reapStaleExportJobs(userId: string, now: Date = new Date()): Promise<number> {
  const threshold = new Date(now.getTime() - STALE_EXPORT_JOB_MS);
  try {
    // Identify the zombies first so we can also reclaim the partial zip each dead
    // build may have left on the shared uploads volume.
    const stale = await db.dataExportJob.findMany({
      where: { userId, status: { in: ['pending', 'processing'] }, createdAt: { lt: threshold } },
      select: { id: true },
    });
    if (stale.length === 0) return 0;

    let reaped = 0;
    for (const job of stale) {
      // Re-check the status INSIDE the flip: if the build actually completed in
      // the tiny window since the read, the job is now `ready` with a VALID zip —
      // count 0, so we must NOT delete its file. Only reclaim zips of jobs we
      // genuinely reaped.
      const res = await db.dataExportJob.updateMany({
        where: { id: job.id, status: { in: ['pending', 'processing'] } },
        data: {
          status: 'failed',
          error: 'stale: reaped after a server restart interrupted the build',
        },
      });
      if (res.count === 1) {
        reaped += 1;
        await removeExportZip(job.id);
      }
    }
    return reaped;
  } catch {
    return 0;
  }
}

/**
 * Retention (J6 scale) — keep only the LATEST ready export per member. Older
 * ready zips on the shared uploads volume (which also stores member media) are
 * pruned so a member can't accumulate full-PII archives by regenerating, growing
 * the volume without bound. The audit trail lives in the immutable audit log,
 * not these transient rows. Best-effort: a prune failure must never fail the
 * export the member just completed.
 */
async function pruneSupersededExports(userId: string, keepJobId: string): Promise<void> {
  try {
    const superseded = await db.dataExportJob.findMany({
      where: { userId, status: 'ready', id: { not: keepJobId } },
      select: { id: true },
    });
    if (superseded.length === 0) return;
    // Only drop a row once its zip is CONFIRMED gone. `removeExportZip` returns
    // false on a real fs error — if we deleted the row anyway, the account-
    // erasure sweep (`deletion.ts`) iterates existing `DataExportJob` rows and
    // would never find the leftover full-PII archive, stranding it on the volume
    // past an art.17 erasure. Keeping the row preserves the pointer so a later
    // regenerate/erase can still reap the file.
    const removedIds: string[] = [];
    for (const job of superseded) {
      if (await removeExportZip(job.id)) {
        removedIds.push(job.id);
      }
    }
    if (removedIds.length > 0) {
      await db.dataExportJob.deleteMany({ where: { id: { in: removedIds } } });
    }
  } catch {
    reportWarning('account.data.export_job', 'retention_prune_failed', {});
  }
}

export interface RunDataExportResult {
  ok: boolean;
  reason?: string;
  byteSize?: number;
  mediaAppended?: number;
  mediaSkipped?: number;
  /** Media-field values refused by `collectMediaKeys` (never read). */
  mediaRejected?: number;
}

/**
 * Run a queued `DataExportJob` to completion. STANDALONE (no HTTP): called from
 * `after()` in production and DIRECTLY in tests — the J6 "Done quand" proof
 * ("généré hors requête HTTP") exercises exactly this entry point. Idempotent
 * on a job already `ready`. Never throws: a failure flips the job to `failed`
 * with a truncated reason and reports to Sentry.
 */
export async function runDataExportJob(jobId: string): Promise<RunDataExportResult> {
  // Tracked outside the try so the `failed` audit can still name the member even
  // if a later step throws. Stays null only when the very first read fails (or
  // the job is missing), in which case there is nothing meaningful to audit.
  let userId: string | null = null;
  try {
    // Inside the try (contract: this function NEVER throws). A transient DB error
    // on the initial read or the `processing` write used to escape as an
    // unhandled rejection inside `after()`, leaving the row stuck in `pending`
    // for ever — the exact zombie the reaper then has to clean up.
    const job = await db.dataExportJob.findUnique({
      where: { id: jobId },
      select: { id: true, userId: true, status: true },
    });
    if (!job) return { ok: false, reason: 'job_not_found' };
    if (job.status === 'ready') return { ok: true, reason: 'already_ready' };
    userId = job.userId;

    await db.dataExportJob.update({ where: { id: jobId }, data: { status: 'processing' } });

    const snapshot = await buildUserDataExport(job.userId);
    const { keys: mediaKeys, rejected: mediaRejected } = collectMediaKeys(snapshot, job.userId);
    if (mediaRejected > 0) {
      // A media field held a key this member does not own (forged or corrupt
      // row): never read, counted in the audit below, surfaced here.
      reportWarning('account.data.export_job', 'media_key_rejected', {
        jobId,
        count: mediaRejected,
      });
    }
    const target = exportZipPath(jobId);
    const { appended, skipped } = await writeExportZip(target, snapshot, mediaKeys);
    const stat = await fs.stat(target);

    await db.dataExportJob.update({
      where: { id: jobId },
      data: { status: 'ready', resultKey: exportResultKey(jobId), completedAt: new Date() },
    });
    await enqueueDataExportReadyNotification(job.userId, {
      jobId,
      byteSize: stat.size,
      mediaCount: appended,
    });
    await logAudit({
      action: 'account.data.export_job.completed',
      userId: job.userId,
      metadata: {
        jobId,
        byteSize: stat.size,
        mediaAppended: appended,
        mediaSkipped: skipped,
        mediaRejected,
        ...summariseExport(snapshot),
      },
    });
    // Retention — this fresh archive supersedes any older ready one (bounded disk).
    await pruneSupersededExports(job.userId, jobId);
    return {
      ok: true,
      byteSize: stat.size,
      mediaAppended: appended,
      mediaSkipped: skipped,
      mediaRejected,
    };
  } catch (err) {
    // Reclaim any zip the failed build already flushed BEFORE marking the job
    // `failed`. `writeExportZip` opens the file (and streams the full-PII
    // snapshot) before the `ready` flip, so a throw after that point — or a
    // partial write — strands a full/partial PII archive that no later path
    // reclaims (`pruneSupersededExports` only scans `ready`, the download route
    // 409s a non-ready job). Best-effort + `force:true`, so a never-created file
    // is a no-op. This is the in-process twin of the reaper's zip sweep.
    await removeExportZip(jobId);
    await db.dataExportJob
      .update({
        where: { id: jobId },
        data: {
          status: 'failed',
          error: (err instanceof Error ? err.message : String(err)).slice(0, 500),
        },
      })
      .catch(() => {
        // Best-effort — never mask the original failure with a status-write error
        // (and the row may not exist if the initial read is what threw).
      });
    reportError('account.data.export_job', err instanceof Error ? err : new Error(String(err)), {
      jobId,
    });
    if (userId) {
      await logAudit({
        action: 'account.data.export_job.failed',
        userId,
        metadata: { jobId },
      }).catch(() => {
        // Audit is best-effort in the failure path — never re-throw from here.
      });
    }
    return { ok: false, reason: 'export_failed' };
  }
}

/**
 * Open a read stream on a ready export's zip. Used by the download route
 * handler. Throws `Error('export_not_found')` when the file is missing (job
 * pruned or never completed).
 */
export async function openExportReadStream(
  jobId: string,
): Promise<{ stream: ReadStream; size: number }> {
  const target = exportZipPath(jobId);
  const stat = await fs.stat(target).catch((err: NodeJS.ErrnoException) => {
    if (err.code === 'ENOENT') throw new Error('export_not_found');
    throw err;
  });
  return { stream: createReadStream(target), size: stat.size };
}
