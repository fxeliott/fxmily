import { promises as fs, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { unzipSync } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  generateAnnotationKey,
  generateAvatarKey,
  generateProofKey,
  generateTradeKey,
  generateTrainingAnnotationKey,
  generateTrainingKey,
} from '@/lib/storage/keys';

/**
 * J6 (admin-scale, scope 6) — the "Done quand" proof for the asynchronous RGPD
 * export: an archive **generated OUT of the HTTP request** that **includes the
 * member's media**, streamed to disk (no whole-buffer in RAM), then re-openable
 * by the download route.
 *
 * This exercises the STANDALONE `runDataExportJob(jobId)` entry point directly
 * (exactly what `after()` calls in production) with the persistence layer mocked
 * — no Postgres — while keeping the storage/filesystem/zip path REAL. The zip is
 * then re-read via the production `openExportReadStream` (the download route's
 * core) and unzipped with `fflate` to assert both `data.json` and the seeded
 * photo are present with byte-exact content.
 */

const { JOB_ID, USER_ID } = vi.hoisted(() => ({
  JOB_ID: 'testjob0001',
  USER_ID: 'testuser01',
}));

// Capture the persistence side effects without a DB.
const dbUpdateCalls: Array<{ where: unknown; data: Record<string, unknown> }> = [];
const enqueueCalls: Array<{ userId: string; payload: Record<string, unknown> }> = [];

vi.mock('@/lib/db', () => ({
  db: {
    dataExportJob: {
      findUnique: vi.fn(async () => ({ id: JOB_ID, userId: USER_ID, status: 'pending' })),
      update: vi.fn(async (args: { where: unknown; data: Record<string, unknown> }) => {
        dbUpdateCalls.push(args);
        return { id: JOB_ID };
      }),
      // Retention prune (older ready jobs) + zombie reaper. Default to a no-op
      // shape; individual tests override via `mockResolvedValueOnce`.
      findMany: vi.fn(async () => []),
      deleteMany: vi.fn(async () => ({ count: 0 })),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
  },
}));

// The snapshot builder is exercised by its own suite; here we inject a tiny,
// deterministic snapshot that carries exactly one valid media key.
vi.mock('@/lib/account/export', () => ({
  buildUserDataExport: vi.fn(),
  summariseExport: vi.fn(() => ({ sections: 1 })),
}));

vi.mock('@/lib/notifications/enqueue', () => ({
  enqueueDataExportReadyNotification: vi.fn(
    async (userId: string, payload: Record<string, unknown>) => {
      enqueueCalls.push({ userId, payload });
      return 'notif-id';
    },
  ),
}));

vi.mock('@/lib/auth/audit', () => ({ logAudit: vi.fn(async () => undefined) }));
vi.mock('@/lib/observability', () => ({
  reportError: vi.fn(),
  reportWarning: vi.fn(),
}));

// Imported AFTER the mocks are registered (vi.mock is hoisted above imports).
import { buildUserDataExport } from '@/lib/account/export';
import { logAudit } from '@/lib/auth/audit';
import { db } from '@/lib/db';
import { reportWarning } from '@/lib/observability';
import {
  collectMediaKeys,
  exportResultKey,
  MEDIA_KEY_FIELDS,
  NOT_MEDIA_KEY_FIELDS,
  openExportReadStream,
  reapStaleExportJobs,
  removeExportZip,
  runDataExportJob,
  STALE_EXPORT_JOB_MS,
} from '@/lib/account/export-archive';
import { localUploadPathFor } from '@/lib/storage';
import type { UserDataExport } from '@/lib/account/export';

const MEDIA_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88,
]);

let tmpUploads: string;
let avatarKey: string;
let snapshot: UserDataExport;

async function drainZip(jobId: string = JOB_ID): Promise<Record<string, Uint8Array>> {
  const { stream } = await openExportReadStream(jobId);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return unzipSync(new Uint8Array(Buffer.concat(chunks)));
}

describe('runDataExportJob (async RGPD export, J6 scope 6)', () => {
  beforeAll(async () => {
    tmpUploads = await fs.mkdtemp(path.join(os.tmpdir(), 'fxmily-export-'));
    process.env.UPLOADS_DIR = tmpUploads;

    // Seed a real media file on the (temp) uploads volume under a valid key.
    avatarKey = generateAvatarKey(USER_ID, 'image/png');
    const mediaPath = localUploadPathFor(avatarKey);
    await fs.mkdir(path.dirname(mediaPath), { recursive: true });
    await fs.writeFile(mediaPath, MEDIA_BYTES);

    // A minimal snapshot whose ONLY media field is the avatar, in the real
    // snapshot shape (`user.avatarKey`; the former fixture used an `account`
    // section the snapshot never had, which only the deep walk could read). A
    // free-text field is included: prose is never read as a file.
    snapshot = {
      user: { id: USER_ID, avatarKey },
      reflectionEntries: [{ triggerEvent: 'Just some prose, not a key: avatars are cool.' }],
    } as unknown as UserDataExport;
    vi.mocked(buildUserDataExport).mockResolvedValue(snapshot);
  });

  afterAll(async () => {
    if (tmpUploads) await fs.rm(tmpUploads, { recursive: true, force: true });
    delete process.env.UPLOADS_DIR;
  });

  it('builds a zip off-request with data.json + the member media, and marks the job ready', async () => {
    const result = await runDataExportJob(JOB_ID);

    // 1. The standalone run succeeded and appended exactly the one media.
    expect(result.ok).toBe(true);
    expect(result.mediaAppended).toBe(1);
    expect(result.mediaSkipped).toBe(0);
    expect(result.byteSize).toBeGreaterThan(0);

    // 2. The job was flipped processing → ready with a result key (never HTTP).
    const statuses = dbUpdateCalls.map((c) => c.data.status);
    expect(statuses).toEqual(['processing', 'ready']);
    const readyCall = dbUpdateCalls.at(-1);
    expect(readyCall?.data.resultKey).toBe(exportResultKey(JOB_ID));
    expect(readyCall?.data.completedAt).toBeInstanceOf(Date);

    // 3. The member is notified with the true media count + byte size.
    expect(enqueueCalls).toHaveLength(1);
    expect(enqueueCalls[0]?.userId).toBe(USER_ID);
    expect(enqueueCalls[0]?.payload).toMatchObject({
      jobId: JOB_ID,
      byteSize: result.byteSize,
      mediaCount: 1,
    });

    // 4. Re-open via the download route's core + unzip: BOTH entries present.
    const files = await drainZip();
    expect(Object.keys(files)).toContain('data.json');
    expect(Object.keys(files)).toContain(`media/${avatarKey}`);

    // 5. data.json round-trips to the exact snapshot.
    const parsed = JSON.parse(new TextDecoder().decode(files['data.json']));
    expect(parsed).toEqual(snapshot);

    // 6. The media bytes are byte-identical (real photo, not a placeholder).
    expect(Array.from(files[`media/${avatarKey}`] ?? [])).toEqual(Array.from(MEDIA_BYTES));
  });

  it('is idempotent on an already-ready job (no duplicate archive work)', async () => {
    const { db } = await import('@/lib/db');
    vi.mocked(db.dataExportJob.findUnique).mockResolvedValueOnce({
      id: JOB_ID,
      userId: USER_ID,
      status: 'ready',
    } as never);

    const before = dbUpdateCalls.length;
    const result = await runDataExportJob(JOB_ID);
    expect(result).toEqual({ ok: true, reason: 'already_ready' });
    // No further status writes on a ready job.
    expect(dbUpdateCalls.length).toBe(before);
  });
});

/**
 * J6 scope 6 hardening (adversarial-review fixes): zombie reaper + per-member
 * retention prune + the RGPD-erasure-shared `removeExportZip` primitive. These
 * keep the filesystem + volume side of the export lifecycle honest at scale.
 */
describe('export lifecycle helpers (reaper + retention + zip removal)', () => {
  let tmp2: string;
  let exportsDir: string;
  const JOB_ID2 = 'testjob0002';

  beforeAll(async () => {
    tmp2 = await fs.mkdtemp(path.join(os.tmpdir(), 'fxmily-export-life-'));
    process.env.UPLOADS_DIR = tmp2;
    exportsDir = path.join(tmp2, 'data-exports');
    await fs.mkdir(exportsDir, { recursive: true });
    // No media keys — these tests only care about the job lifecycle, not media.
    vi.mocked(buildUserDataExport).mockResolvedValue({
      account: { id: USER_ID },
    } as unknown as UserDataExport);
  });

  afterAll(async () => {
    if (tmp2) await fs.rm(tmp2, { recursive: true, force: true });
    delete process.env.UPLOADS_DIR;
  });

  beforeEach(() => {
    vi.mocked(db.dataExportJob.findMany)
      .mockReset()
      .mockResolvedValue([] as never);
    vi.mocked(db.dataExportJob.deleteMany)
      .mockReset()
      .mockResolvedValue({ count: 0 } as never);
    vi.mocked(db.dataExportJob.updateMany)
      .mockReset()
      .mockResolvedValue({ count: 0 } as never);
    vi.mocked(db.dataExportJob.findUnique)
      .mockReset()
      .mockResolvedValue({ id: JOB_ID2, userId: USER_ID, status: 'pending' } as never);
  });

  it('removeExportZip deletes an existing zip, no-ops a missing file, refuses a bad id', async () => {
    const f = path.join(exportsDir, 'abc123.zip');
    await fs.writeFile(f, new Uint8Array([1, 2, 3]));

    expect(await removeExportZip('abc123')).toBe(true);
    await expect(fs.access(f)).rejects.toThrow(); // actually gone

    // A malformed id can never be turned into a path (traversal-safe).
    expect(await removeExportZip('../etc/passwd')).toBe(false);
    // A missing file is a benign no-op (force rm resolves).
    expect(await removeExportZip('missing999')).toBe(true);
  });

  it('reapStaleExportJobs flips old pending/processing jobs to failed AND reclaims their stranded zips', async () => {
    const now = new Date('2026-07-19T12:00:00.000Z');
    // Two zombies, each with a half-written zip a dead build left on the volume.
    const z1 = path.join(exportsDir, 'zombie001.zip');
    const z2 = path.join(exportsDir, 'zombie002.zip');
    await fs.writeFile(z1, new Uint8Array([1]));
    await fs.writeFile(z2, new Uint8Array([2]));
    vi.mocked(db.dataExportJob.findMany).mockResolvedValueOnce([
      { id: 'zombie001' },
      { id: 'zombie002' },
    ] as never);
    // Each guarded flip matches (the job is still pending/processing).
    vi.mocked(db.dataExportJob.updateMany).mockResolvedValue({ count: 1 } as never);

    const reaped = await reapStaleExportJobs(USER_ID, now);
    expect(reaped).toBe(2);

    // The stale-window query is scoped to this user + status + exactly `now - STALE`.
    const findArgs = vi.mocked(db.dataExportJob.findMany).mock.calls.at(-1)?.[0] as {
      where: { userId: string; status: { in: string[] }; createdAt: { lt: Date } };
    };
    expect(findArgs.where.userId).toBe(USER_ID);
    expect(findArgs.where.status).toEqual({ in: ['pending', 'processing'] });
    expect(findArgs.where.createdAt.lt.getTime()).toBe(now.getTime() - STALE_EXPORT_JOB_MS);

    // Each per-id flip is status-guarded so it can never clobber a job that just
    // became `ready` in the read→flip window.
    const flip = vi.mocked(db.dataExportJob.updateMany).mock.calls.at(-1)?.[0] as {
      where: { id: string; status: { in: string[] } };
      data: { status: string };
    };
    expect(flip.where.status).toEqual({ in: ['pending', 'processing'] });
    expect(flip.data.status).toBe('failed');

    // Both stranded full-PII zips are physically reclaimed.
    await expect(fs.access(z1)).rejects.toThrow();
    await expect(fs.access(z2)).rejects.toThrow();
  });

  it('reapStaleExportJobs does NOT delete the zip of a job that became ready mid-reap (race-safe)', async () => {
    const now = new Date('2026-07-19T12:00:00.000Z');
    // A row that looked stale on read but actually completed before the flip: its
    // zip is a VALID ready archive and must survive.
    const readyZip = path.join(exportsDir, 'racejob005.zip');
    await fs.writeFile(readyZip, new Uint8Array([5, 5, 5]));
    vi.mocked(db.dataExportJob.findMany).mockResolvedValueOnce([{ id: 'racejob005' }] as never);
    // The status-guarded flip matches 0 rows (no longer pending/processing).
    vi.mocked(db.dataExportJob.updateMany).mockResolvedValueOnce({ count: 0 } as never);

    const reaped = await reapStaleExportJobs(USER_ID, now);
    expect(reaped).toBe(0);
    // The ready job's zip is UNTOUCHED (deleting it would break the download).
    await expect(fs.access(readyZip)).resolves.toBeUndefined();
  });

  it('reapStaleExportJobs never throws (returns 0 on a DB error)', async () => {
    vi.mocked(db.dataExportJob.findMany).mockRejectedValueOnce(new Error('db down'));
    await expect(reapStaleExportJobs(USER_ID)).resolves.toBe(0);
  });

  it('prunes an older ready export (zip file + row) when a fresh one completes', async () => {
    // Seed a stale ready zip belonging to a superseded job.
    const oldZip = path.join(exportsDir, 'oldjob0003.zip');
    await fs.writeFile(oldZip, new Uint8Array([9, 9, 9]));
    // The prune query returns that one superseded job.
    vi.mocked(db.dataExportJob.findMany).mockResolvedValueOnce([{ id: 'oldjob0003' }] as never);

    const result = await runDataExportJob(JOB_ID2);
    expect(result.ok).toBe(true);

    // The superseded row is deleted...
    const del = vi.mocked(db.dataExportJob.deleteMany).mock.calls.at(-1)?.[0] as {
      where: { id: { in: string[] } };
    };
    expect(del.where.id.in).toEqual(['oldjob0003']);
    // ...and its zip is physically gone from the volume.
    await expect(fs.access(oldZip)).rejects.toThrow();
    // The NEW job's archive was written and is still present.
    await expect(fs.access(path.join(exportsDir, `${JOB_ID2}.zip`))).resolves.toBeUndefined();
  });

  it('a prune failure never fails the export the member just completed', async () => {
    vi.mocked(db.dataExportJob.findMany).mockRejectedValueOnce(new Error('prune query down'));
    const result = await runDataExportJob(JOB_ID2);
    // The export itself still succeeds (prune is best-effort housekeeping).
    expect(result.ok).toBe(true);
  });

  it('keeps the superseded row when its zip removal fails (art.17 sweep can still reap it)', async () => {
    // Seed a superseded ready zip, then make the physical delete of it fail with
    // a real I/O error. The DB row MUST survive: the account-erasure sweep
    // (`deletion.ts`) only iterates existing `DataExportJob` rows, so dropping
    // the row while the full-PII zip lingers would strand it past an art.17
    // erasure. `fs.rm` is the only rm in the module, and on the success path it
    // is reached solely via the prune's `removeExportZip`.
    const stuckZip = path.join(exportsDir, 'stuckjob04.zip');
    await fs.writeFile(stuckZip, new Uint8Array([7, 7, 7]));
    vi.mocked(db.dataExportJob.findMany).mockResolvedValueOnce([{ id: 'stuckjob04' }] as never);
    const rmSpy = vi.spyOn(fs, 'rm').mockRejectedValueOnce(new Error('EIO: volume down'));

    const result = await runDataExportJob(JOB_ID2);
    expect(result.ok).toBe(true); // prune is best-effort — the export still succeeds

    // No deleteMany call carried the stuck id → its pointer row is preserved...
    const deletedStuck = vi.mocked(db.dataExportJob.deleteMany).mock.calls.some((c) => {
      const w = c[0] as { where?: { id?: { in?: string[] } } } | undefined;
      return w?.where?.id?.in?.includes('stuckjob04') ?? false;
    });
    expect(deletedStuck).toBe(false);
    // ...and the orphan zip is still on the volume, reapable by a later erase.
    await expect(fs.access(stuckZip)).resolves.toBeUndefined();

    rmSpy.mockRestore();
  });

  it('removes the flushed zip when the build fails AFTER writing it (no orphan full-PII archive)', async () => {
    // The zip is written to disk (full-PII snapshot) BEFORE the `ready` flip. If
    // that flip throws (transient pool error), the catch must reclaim the file —
    // otherwise a complete PII archive strands with a `failed` row no path scans.
    const failJob = 'failjob006';
    vi.mocked(db.dataExportJob.findUnique).mockResolvedValueOnce({
      id: failJob,
      userId: USER_ID,
      status: 'pending',
    } as never);
    // 1st update = processing (ok); 2nd = ready flip (throws). The 3rd (the
    // catch's `failed` write) falls through to the base mock — consumed onces
    // auto-restore, so no other test is affected.
    vi.mocked(db.dataExportJob.update)
      .mockResolvedValueOnce({ id: failJob } as never)
      .mockRejectedValueOnce(new Error('pool timeout on ready flip'));

    const result = await runDataExportJob(failJob);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('export_failed');

    // The zip the build flushed before the failing flip is GONE — no orphan PII.
    await expect(fs.access(path.join(exportsDir, `${failJob}.zip`))).rejects.toThrow();
  });
});

/**
 * S2-1 / K10-1 — the archive reads a file ONLY from a known media field, and only
 * when that file belongs to the exported member. The former deep walk took every
 * well-formed key anywhere in the snapshot as the member's file: a free-text answer
 * of the course (phase 06) equal to another member's proof key pulled that
 * member's broker capture into this archive.
 */
describe('export media provenance (S2-1): known media fields only, owned by the member', () => {
  const OTHER_ID = 'otheruser99';
  const MEMBER_TRADE = 'ownertrade01';
  const MEMBER_TRAINING = 'ownertraining01';
  const FOREIGN_TRADE = 'foreigntrade01';
  const QUESTION = { questionKey: 'm1.reponse', moment: 'apres', questionText: 'Ta réponse ?' };
  let tmp3: string;

  async function seed(key: string): Promise<string> {
    const target = localUploadPathFor(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, MEDIA_BYTES);
    return key;
  }

  function useSnapshot(partial: Record<string, unknown>): void {
    vi.mocked(buildUserDataExport).mockResolvedValue(partial as unknown as UserDataExport);
  }

  async function mediaEntries(jobId: string): Promise<string[]> {
    return Object.keys(await drainZip(jobId))
      .filter((name) => name.startsWith('media/'))
      .sort();
  }

  beforeAll(async () => {
    tmp3 = await fs.mkdtemp(path.join(os.tmpdir(), 'fxmily-export-surete-'));
    process.env.UPLOADS_DIR = tmp3;
  });

  afterAll(async () => {
    if (tmp3) await fs.rm(tmp3, { recursive: true, force: true });
    delete process.env.UPLOADS_DIR;
  });

  beforeEach(() => {
    vi.mocked(db.dataExportJob.findUnique)
      .mockReset()
      .mockImplementation((async (args: { where: { id: string } }) => ({
        id: args.where.id,
        userId: USER_ID,
        status: 'pending',
      })) as never);
    vi.mocked(db.dataExportJob.findMany)
      .mockReset()
      .mockResolvedValue([] as never);
    vi.mocked(reportWarning).mockClear();
  });

  it('a free-text answer or note equal to ANOTHER member file key adds nothing to the zip', async () => {
    const otherProof = await seed(generateProofKey(OTHER_ID, 'image/png'));
    const otherTrade = await seed(generateTradeKey(OTHER_ID, 'image/png'));
    const ownAvatar = await seed(generateAvatarKey(USER_ID, 'image/png'));
    useSnapshot({
      user: { id: USER_ID, avatarKey: ownAvatar },
      trades: [
        {
          id: MEMBER_TRADE,
          userId: USER_ID,
          screenshotEntryKey: null,
          screenshotExitKey: null,
          notes: otherTrade,
        },
      ],
      formationFreeAnswers: [{ ...QUESTION, answerText: otherProof }],
    });

    const result = await runDataExportJob('surete0001');

    expect(result.ok).toBe(true);
    expect(await mediaEntries('surete0001')).toEqual([`media/${ownAvatar}`]);
    expect(result.mediaAppended).toBe(1);
  });

  it('a member OWN key typed in a free text is not read as a file', async () => {
    const ownInProse = await seed(generateTradeKey(USER_ID, 'image/png'));
    useSnapshot({
      user: { id: USER_ID, avatarKey: null },
      formationFreeAnswers: [{ ...QUESTION, answerText: ownInProse }],
      reflectionEntries: [{ triggerEvent: ownInProse }],
    });

    const result = await runDataExportJob('surete0002');

    expect(result.ok).toBe(true);
    expect(await mediaEntries('surete0002')).toEqual([]);
    expect(result.mediaAppended).toBe(0);
  });

  it('the member own keys in known media fields are exported, byte-exact', async () => {
    const ownEntry = await seed(generateTradeKey(USER_ID, 'image/png'));
    const ownProof = await seed(generateProofKey(USER_ID, 'image/png'));
    const received = await seed(generateAnnotationKey(MEMBER_TRADE, 'image/png'));
    useSnapshot({
      user: { id: USER_ID, avatarKey: null },
      trades: [
        {
          id: MEMBER_TRADE,
          userId: USER_ID,
          screenshotEntryKey: ownEntry,
          screenshotExitKey: null,
          notes: null,
        },
      ],
      tradeAnnotations: [{ id: 'annot0001', tradeId: MEMBER_TRADE, mediaKey: received }],
      mt5AccountProofs: [{ id: 'proof0001', memberId: USER_ID, fileKey: ownProof }],
    });

    const result = await runDataExportJob('surete0003');

    expect(result.ok).toBe(true);
    expect(result.mediaAppended).toBe(3);
    const files = await drainZip('surete0003');
    for (const key of [ownEntry, ownProof, received]) {
      expect(Array.from(files[`media/${key}`] ?? [])).toEqual(Array.from(MEDIA_BYTES));
    }
  });

  it('a known media field holding a key of another owner is refused, counted and reported', async () => {
    const otherTrade = await seed(generateTradeKey(OTHER_ID, 'image/png'));
    const foreignAnnotation = await seed(generateAnnotationKey(FOREIGN_TRADE, 'image/png'));
    const ownExit = await seed(generateTradeKey(USER_ID, 'image/png'));
    useSnapshot({
      user: { id: USER_ID, avatarKey: null },
      trades: [
        {
          id: MEMBER_TRADE,
          userId: USER_ID,
          screenshotEntryKey: otherTrade,
          screenshotExitKey: ownExit,
          notes: null,
        },
      ],
      // The row hangs off the member's trade, but its key points at another trade.
      tradeAnnotations: [{ id: 'annot0002', tradeId: MEMBER_TRADE, mediaKey: foreignAnnotation }],
    });

    const result = await runDataExportJob('surete0004');

    expect(result).toMatchObject({ ok: true, mediaAppended: 1, mediaRejected: 2 });
    expect(await mediaEntries('surete0004')).toEqual([`media/${ownExit}`]);
    expect(vi.mocked(logAudit)).toHaveBeenLastCalledWith(
      expect.objectContaining({ metadata: expect.objectContaining({ mediaRejected: 2 }) }),
    );
    expect(vi.mocked(reportWarning)).toHaveBeenCalledWith(
      'account.data.export_job',
      'media_key_rejected',
      { jobId: 'surete0004', count: 2 },
    );
  });

  it('collectMediaKeys reads every known media field, one own key each', () => {
    const own = {
      avatar: generateAvatarKey(USER_ID, 'image/webp'),
      entry: generateTradeKey(USER_ID, 'image/png'),
      exit: generateTradeKey(USER_ID, 'image/png'),
      media: generateTradeKey(USER_ID, 'image/jpeg'),
      annotation: generateAnnotationKey(MEMBER_TRADE, 'image/png'),
      training: generateTrainingKey(USER_ID, 'image/png'),
      trainingAnnotation: generateTrainingAnnotationKey(MEMBER_TRAINING, 'image/png'),
      proof: generateProofKey(USER_ID, 'image/png'),
    };
    const snap = {
      user: { id: USER_ID, avatarKey: own.avatar },
      trades: [
        {
          id: MEMBER_TRADE,
          userId: USER_ID,
          screenshotEntryKey: own.entry,
          screenshotExitKey: own.exit,
        },
      ],
      tradeMedia: [{ id: 'media0001', tradeId: MEMBER_TRADE, fileKey: own.media }],
      tradeAnnotations: [{ id: 'annot0003', tradeId: MEMBER_TRADE, mediaKey: own.annotation }],
      trainingTrades: [{ id: MEMBER_TRAINING, userId: USER_ID, entryScreenshotKey: own.training }],
      trainingAnnotations: [
        { id: 'tannot0001', trainingTradeId: MEMBER_TRAINING, mediaKey: own.trainingAnnotation },
      ],
      mt5AccountProofs: [{ id: 'proof0002', memberId: USER_ID, fileKey: own.proof }],
    } as unknown as UserDataExport;

    const { keys, rejected } = collectMediaKeys(snap, USER_ID);

    expect([...keys].sort()).toEqual(Object.values(own).sort());
    // One key per known field: a field the collector forgets to read fails here.
    expect(keys).toHaveLength(MEDIA_KEY_FIELDS.length);
    expect(rejected).toBe(0);
  });

  it('collectMediaKeys skips empty fields, counts a malformed or foreign value, never throws', () => {
    const snap = {
      user: { id: USER_ID, avatarKey: null },
      trades: [
        {
          id: MEMBER_TRADE,
          userId: USER_ID,
          screenshotEntryKey: null,
          screenshotExitKey: '../../etc/passwd',
        },
      ],
      trainingTrades: [
        {
          id: MEMBER_TRAINING,
          userId: USER_ID,
          entryScreenshotKey: generateTrainingKey(OTHER_ID, 'image/png'),
        },
      ],
      trainingAnnotations: [
        {
          id: 'tannot0002',
          trainingTradeId: MEMBER_TRAINING,
          mediaKey: generateTrainingAnnotationKey('foreigntraining1', 'image/png'),
        },
      ],
      mt5AccountProofs: [
        { id: 'proof0003', memberId: USER_ID, fileKey: generateProofKey(OTHER_ID, 'image/png') },
      ],
    } as unknown as UserDataExport;

    expect(collectMediaKeys(snap, USER_ID)).toEqual({ keys: [], rejected: 4 });
    // A partial snapshot (a section missing) yields no media instead of throwing.
    expect(collectMediaKeys({} as UserDataExport, USER_ID)).toEqual({ keys: [], rejected: 0 });
  });
});

/**
 * The media list cannot forget a column silently: every `*Key` / `*Keys` field of
 * the schema is classified as a member file (`MEDIA_KEY_FIELDS`, read by the
 * archive) or not (`NOT_MEDIA_KEY_FIELDS`, with its reason). Model: the User
 * relations contract of `export.test.ts`.
 */
describe('media key coverage contract: every *Key field of the schema is classified', () => {
  const schema = readFileSync(
    fileURLToPath(new URL('../../../prisma/schema.prisma', import.meta.url)),
    'utf8',
  );

  function keyFields(text: string): string[] {
    const fields: string[] = [];
    let model: string | null = null;
    for (const line of text.split(/\r?\n/)) {
      const open = /^model\s+([A-Za-z][A-Za-z0-9_]*)\s*\{/.exec(line);
      if (open) {
        model = open[1] ?? null;
        continue;
      }
      if (line.startsWith('}')) {
        model = null;
        continue;
      }
      if (!model) continue;
      const name = /^\s+([a-zA-Z][a-zA-Z0-9_]*Keys?)\s+[A-Za-z]/.exec(line)?.[1];
      if (name) fields.push(`${model}.${name}`);
    }
    return fields;
  }

  const nameOf = (field: string): string => field.slice(field.indexOf('.') + 1);

  /** Columns that are neither a listed media column nor counted under their name. */
  function unclassified(text: string): string[] {
    const media = new Set(MEDIA_KEY_FIELDS);
    const others = keyFields(text).filter((field) => !media.has(field));
    const columns = new Map<string, number>();
    for (const field of others) columns.set(nameOf(field), (columns.get(nameOf(field)) ?? 0) + 1);
    return others.filter(
      (field) => columns.get(nameOf(field)) !== NOT_MEDIA_KEY_FIELDS[nameOf(field)]?.columns,
    );
  }

  it('parses a plausible number of *Key fields from the schema', () => {
    // Floor: if the parser matched nothing, the check below would pass vacuously.
    expect(keyFields(schema).length).toBeGreaterThanOrEqual(20);
  });

  it('classifies every *Key field as media or not media (no silent gap)', () => {
    const missing = unclassified(schema);
    expect(missing, `Unclassified *Key fields: ${missing.join(', ')}`).toEqual([]);
  });

  it('has no stale entry, and no non-media name shared with a media column', () => {
    const fields = keyFields(schema);
    const names = new Set(fields.map(nameOf));
    expect(MEDIA_KEY_FIELDS.filter((field) => !fields.includes(field))).toEqual([]);
    expect(Object.keys(NOT_MEDIA_KEY_FIELDS).filter((name) => !names.has(name))).toEqual([]);
    expect(MEDIA_KEY_FIELDS.filter((field) => nameOf(field) in NOT_MEDIA_KEY_FIELDS)).toEqual([]);
  });

  it('turns red on a new *Key column, unknown name or known one (counter-proof of the guard)', () => {
    const probe = `${schema}\nmodel Sonde {\n  id String @id\n  captureKey String?\n  pieceKeys String[]\n  resultKey String?\n}\n`;
    expect(unclassified(probe)).toEqual([
      'DataExportJob.resultKey',
      'Sonde.captureKey',
      'Sonde.pieceKeys',
      'Sonde.resultKey',
    ]);
  });
});
