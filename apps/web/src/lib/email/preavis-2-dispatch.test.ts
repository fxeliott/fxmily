import { describe, expect, it, vi } from 'vitest';

import type { EmailSendResult, SendEmailParams } from './client';
import type { DispatchClaimResult } from './dispatch-claim-core';
import {
  FORMATION_NOTICE_CLAIM_PERIOD,
  FORMATION_NOTICE_CLAIM_TYPE,
  NOTICE_COMMON_DATE,
  formatFrenchDate,
  isTooHeavy,
  noticeDayFor,
  parisDay,
  planWave,
  renderNotice,
  runFormationNotice,
  type NoticeClaimRow,
  type NoticeDeps,
  type NoticeUser,
} from './preavis-2-dispatch';
import {
  FORMATION_NOTICE_SUBJECT,
  type FormationNoticeEmailProps,
} from './templates/preavis-2-email';

// The command itself (C3): every module it wires is faked, and the sender's factory records whether it was loaded.
// Its limit: with `send-counter`, `suppression`, `db` and `env` faked, C3 proves the command's own import list only,
// not that those real modules never load `client.ts` (true today by reading them, not by this test).
const command = vi.hoisted(() => ({ senderLoaded: false }));
// The flag of the backups sentence (lot « ajout au préavis », C): false here, as in the code since its words were
// approved; E17 forces it true to play the refusal, E18 reads the real one from the module itself.
const rule = vi.hoisted(() => ({ backupsPending: false }));
vi.mock('@/lib/email/preavis-2-rule', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/email/preavis-2-rule')>()),
  get NOTICE_BACKUPS_PENDING() {
    return rule.backupsPending;
  },
}));
vi.mock('@/lib/email/client', () => {
  command.senderLoaded = true;
  return {
    sendEmail: () => {
      throw new Error('sendEmail must not be called');
    },
  };
});
vi.mock('@/lib/db', () => ({
  db: {
    user: { findMany: async () => [] },
    emailDispatchClaim: { findMany: async () => [] },
    $disconnect: async () => undefined,
  },
}));
vi.mock('@/lib/env', () => ({ env: { RESEND_API_KEY: '' } }));
vi.mock('@/lib/email/send-counter', () => ({ getDailySendCount: async () => 0 }));
vi.mock('@/lib/email/suppression', () => ({ isEmailSuppressed: async () => false }));

// Fictitious recipients only: every address and first name carries MARK, so a leak into the journal is visible.
const MARK = 'ZQX7';
const LEAK = /@|zqx7/i;
const NOW = new Date('2026-11-11T10:00:00.000Z');
const CONFIRM = ['--confirm', 'preavis_formation_m1_v2'];
const SEND = ['--mode', 'send', ...CONFIRM];
const WITNESS = ['--mode', 'witness', ...CONFIRM];

function user(id: string, over: Partial<NoticeUser> = {}): NoticeUser {
  return {
    id,
    email: `${MARK}.${id}@example.test`,
    firstName: `${MARK}${id}`,
    role: 'member',
    status: 'active',
    deletedAt: null,
    createdAt: new Date('2026-10-01T00:00:00.000Z'),
    ...over,
  };
}

const day = (n: number) => new Date(Date.UTC(2026, 9, n));
const ADMIN = user('w', { role: 'admin' });
const WITNESS_SERVED: NoticeClaimRow = {
  userId: 'w',
  deliveredAt: new Date('2026-11-10T12:00:00.000Z'),
  createdAt: new Date('2026-11-04T00:00:00.000Z'),
};

function forbidden(name: string): () => never {
  return () => {
    throw new Error(`${name} must not be called`);
  };
}

const READ_ONLY: Partial<NoticeDeps> = {
  claim: forbidden('claim'),
  markDelivered: forbidden('markDelivered'),
  release: forbidden('release'),
  loadSender: forbidden('loadSender'),
};

interface Harness {
  deps: NoticeDeps;
  lines: string[];
  sent: SendEmailParams[];
  claimed: string[];
  marked: string[];
  released: string[];
  pauses: number[];
  files: Array<[string, string]>;
}

/** Every outside effect throws unless a test opens it. */
function harness(over: Partial<NoticeDeps> = {}): Harness {
  const h = {
    lines: [],
    sent: [],
    claimed: [],
    marked: [],
    released: [],
    pauses: [],
    files: [],
  } as Omit<Harness, 'deps'>;
  const deps: NoticeDeps = {
    listMembers: forbidden('listMembers'),
    listWitnessCandidates: forbidden('listWitnessCandidates'),
    listClaims: forbidden('listClaims'),
    isSuppressed: forbidden('isSuppressed'),
    dailyCount: forbidden('dailyCount'),
    claim: forbidden('claim'),
    markDelivered: forbidden('markDelivered'),
    release: forbidden('release'),
    loadSender: forbidden('loadSender'),
    hasSendKey: true,
    commonDate: '2027-01-31', // allow-absolute-date injected-now
    now: () => NOW,
    pause: async (ms) => {
      h.pauses.push(ms);
    },
    log: (line) => {
      h.lines.push(line);
    },
    writeFile: (path, content) => {
      h.files.push([path, content]);
    },
    ...over,
  };
  return { ...h, deps };
}

interface World {
  members: NoticeUser[];
  admins?: NoticeUser[];
  claims?: NoticeClaimRow[];
  suppressed?: string[];
  count?: () => number;
  claim?: (userId: string) => DispatchClaimResult;
  send?: (p: SendEmailParams) => Promise<EmailSendResult>;
}

/** A working outside world; `over` closes or replaces parts of it. */
function world(w: World, over: Partial<NoticeDeps> = {}): Harness {
  const h = harness();
  const live: Partial<NoticeDeps> = {
    listMembers: async () => w.members,
    listWitnessCandidates: async () => w.admins ?? [ADMIN],
    listClaims: async () => w.claims ?? [WITNESS_SERVED],
    isSuppressed: async (email) => (w.suppressed ?? []).includes(email),
    dailyCount: async () => (w.count ? w.count() : 0),
    claim: async (userId) => {
      h.claimed.push(userId);
      return w.claim ? w.claim(userId) : { ok: true, claimId: `c-${userId}` };
    },
    markDelivered: async (claimId) => {
      h.marked.push(claimId);
    },
    release: async (claimId) => {
      h.released.push(claimId);
    },
    loadSender: async () => async (p) => {
      h.sent.push(p);
      return w.send ? w.send(p) : { id: `e-${h.sent.length}`, delivered: true };
    },
  };
  Object.assign(h.deps, live, over);
  return h;
}

const run = (argv: string[], h: Harness) => runFormationNotice(argv, h.deps);
const last = (h: Harness) => JSON.parse(h.lines.at(-1) ?? '{}') as Record<string, unknown>;
const props = (p: SendEmailParams) => p.react.props as FormationNoticeEmailProps;
const idOf = (members: NoticeUser[], p: SendEmailParams) =>
  members.find((m) => m.email === p.to)?.id;
/** The shape `client.ts` builds: Resend's reason, whose message may echo the address, sits in `providerError`. */
const deliveryError = (message: string, maybeDelivered: boolean, providerName?: string) =>
  Object.assign(new Error(message), {
    name: 'EmailDeliveryError',
    maybeDelivered,
    providerError: providerName ? { name: providerName, message } : null,
  });

describe('formation notice dispatch', () => {
  it('E1 witness and send refuse without the exact --confirm, and read or write nothing', async () => {
    for (const argv of [
      ['--mode', 'send'],
      ['--mode', 'witness'],
      ['--mode', 'send', '--confirm', 'yes'],
      ['--mode', 'nope'],
      ['--bogus'],
    ]) {
      const h = harness();
      expect(await run(argv, h)).toBe(1);
      expect(last(h)).toMatchObject({ event: 'refused' });
    }
  });

  it('E1 dry-run is the default mode', async () => {
    const h = world({ members: [user('a')] }, READ_ONLY);
    expect(await run([], h)).toBe(0);
    expect(last(h)).toMatchObject({ event: 'summary', mode: 'dry-run' });
  });

  it('E2 dry-run never claims, never sends and never loads the sender, key or not', async () => {
    for (const hasSendKey of [true, false]) {
      const h = world(
        { members: [user('a'), user('b')], claims: [] },
        { ...READ_ONLY, hasSendKey },
      );
      expect(await run(['--mode', 'dry-run'], h)).toBe(0);
      expect(h.sent).toEqual([]);
      expect(last(h)).toMatchObject({ mode: 'dry-run', remaining: 2 });
    }
  });

  it('E3 dry-run reports the counts, the room of the day, the wave plan and the weight of a fictitious render', async () => {
    const dead = user('d');
    const h = world(
      {
        members: [user('s'), user('h'), dead, user('r1'), user('r2')],
        claims: [
          { userId: 's', deliveredAt: NOW, createdAt: NOW },
          { userId: 'h', deliveredAt: null, createdAt: NOW },
        ],
        suppressed: [dead.email],
        count: () => 58,
      },
      // The first dry-run comes before the common date is set: the render carries the wave minimum.
      { ...READ_ONLY, commonDate: null },
    );
    expect(await run(['--render-to', 'out.html'], h)).toBe(0);
    const s = last(h);
    expect(s).toMatchObject({
      recipients: 5,
      served: 1,
      reservedNoProof: 1,
      unreachable: 1,
      remaining: 2,
      dailyCount: 58,
      possibleToday: 2,
      daysNeeded: 1,
      lastDay: '2026-11-11',
      minCommonDate: '2026-11-26', // allow-absolute-date injected-now
      weightWarning: false,
    });
    expect(s.textBytes).toBeGreaterThan(500);
    expect(h.files).toHaveLength(1);
    const [path, html] = h.files[0] ?? ['', ''];
    expect(path).toBe('out.html');
    expect(html).toContain('Prénom');
    expect(html).toContain('26 novembre 2026');
    expect(s.htmlBytes).toBe(Buffer.byteLength(html, 'utf8'));
  });

  it('E3 once the common date is set, the dry-run render carries the date a member sent now would get', async () => {
    const h = world({ members: [user('a')], claims: [] }, READ_ONLY); // harness date 2027-01-31
    expect(await run(['--render-to', 'out.html'], h)).toBe(0);
    const html = h.files[0]?.[1] ?? '';
    expect(html).toContain('31 janvier 2027');
    expect(html).not.toContain('26 novembre 2026');
  });

  it('E1 an unknown or misspelt option is refused before any read, even next to a valid send', async () => {
    const confirm = ['--confirm', 'preavis_formation_m1_v2'];
    for (const argv of [
      ['--mode', 'send', ...confirm, '--dry-run', 'yes'],
      ['--mode', 'send', ...confirm, '--witnes-id', 'u1'],
      ['--mode=send', 'x'],
      ['send', ...confirm],
      ['--render-to', 'out.html', '--force', 'secret-value'],
    ]) {
      const h = world({ members: [user('a')], claims: [] }, { commonDate: '2026-12-31' }); // allow-absolute-date injected-now
      for (const k of [
        'listMembers',
        'listWitnessCandidates',
        'listClaims',
        'dailyCount',
      ] as const) {
        h.deps[k] = forbidden(k);
      }
      expect(await run(argv, h)).toBe(1);
      expect(h.lines).toHaveLength(1);
      expect(last(h)).toEqual({ event: 'refused', reason: 'unknown_option' });
      expect([h.claimed, h.sent, h.files]).toEqual([[], [], []]);
    }
  });

  it('E3 the plan spreads the rest at 60 a day and adds 15 Paris days', () => {
    expect(planWave(130, 10, '2026-11-11')).toEqual({
      possibleToday: 50,
      daysNeeded: 3,
      lastDay: '2026-11-13',
      minCommonDate: '2026-11-28', // allow-absolute-date injected-now
    });
    expect(planWave(60, 60, '2026-11-11')).toEqual({
      possibleToday: 0,
      daysNeeded: 1,
      lastDay: '2026-11-12',
      minCommonDate: '2026-11-27', // allow-absolute-date injected-now
    });
    expect(planWave(0, 70, '2026-11-11')).toEqual({
      possibleToday: 0,
      daysNeeded: 0,
      lastDay: '2026-11-11',
      minCommonDate: '2026-11-26', // allow-absolute-date injected-now
    });
  });

  it('E3 a render of 100 000 bytes or more is flagged', () => {
    expect(isTooHeavy(99_999)).toBe(false);
    expect(isTooHeavy(100_000)).toBe(true);
  });

  // Product rule: a suspended account is a former member and receives nothing (the rule turned from « active or
  // suspended » to « active only »); the listing may still return one, the core filters again.
  it('E4 send serves active members only, never suspended nor deleted, oldest first then by id', async () => {
    expect([FORMATION_NOTICE_CLAIM_TYPE, FORMATION_NOTICE_CLAIM_PERIOD]).toEqual([
      'preavis_formation_m1_v2',
      '2026-12-05',
    ]);
    const h = world({
      members: [
        user('a', { createdAt: day(2) }),
        user('c', { createdAt: day(1) }),
        user('b', { createdAt: day(1) }),
        user('adm', { role: 'admin' }),
        user('del', { status: 'deleted' }),
        user('gone', { deletedAt: day(5) }),
        user('sus', { status: 'suspended', createdAt: day(3) }),
      ],
    });
    expect(await run(SEND, h)).toBe(0);
    expect(h.claimed).toEqual(['b', 'c', 'a']);
    expect(h.sent.map((p) => p.to)).toEqual(['b', 'c', 'a'].map((id) => user(id).email));
  });

  it('E19 a suspended account is never claimed, sent nor counted, in witness, send, dry-run and report', async () => {
    const ms = [
      user('a'),
      user('sus', { status: 'suspended', createdAt: day(2) }),
      user('sus2', { status: 'suspended', createdAt: day(3) }),
    ];
    const suppressed = [user('sus2').email];
    for (const mode of ['dry-run', 'report']) {
      const h = world({ members: ms, claims: [], suppressed }, READ_ONLY);
      expect(await run(['--mode', mode], h)).toBe(0);
      expect(last(h)).toMatchObject({ mode, recipients: 1, remaining: 1, unreachable: 0 });
    }
    const send = world({ members: ms, suppressed });
    expect(await run(SEND, send)).toBe(0);
    expect(send.claimed).toEqual(['a']);
    expect(send.sent.map((p) => p.to)).toEqual([user('a').email]);
    expect(last(send)).toMatchObject({ recipients: 1, delivered: 1, unreachable: 0 });
    const witness = world({ members: ms, suppressed }, { listMembers: forbidden('listMembers') });
    expect(await run(WITNESS, witness)).toBe(0);
    expect(witness.claimed).toEqual(['w']);
    expect(witness.sent.map((p) => p.to)).toEqual([ADMIN.email]);
  });

  it('E20 a suspended account made active after the first wave is served at the next pass, standard text, later date', async () => {
    const first = world(
      { members: [user('x'), user('s', { status: 'suspended', createdAt: day(2) })] },
      { commonDate: '2026-11-27' }, // allow-absolute-date injected-now
    );
    expect(await run(SEND, first)).toBe(0);
    expect(first.claimed).toEqual(['x']);

    // Made active again; the next pass runs on 20/11, 11:00 Paris: 20/11 + 15 = 5/12, later than the common date.
    const ms = [user('x'), user('s', { createdAt: day(2) })];
    const next = world(
      {
        members: ms,
        claims: [WITNESS_SERVED, { userId: 'x', deliveredAt: NOW, createdAt: NOW }],
        claim: (id) =>
          id === 'x'
            ? { ok: false, reason: 'already_delivered' }
            : { ok: true, claimId: `c-${id}` },
      },
      { commonDate: '2026-11-27', now: () => new Date('2026-11-20T10:00:00.000Z') }, // allow-absolute-date injected-now
    );
    expect(await run(SEND, next)).toBe(0);
    // Its account is older than the wave's first claim: the standard text, never the late-arrival variant.
    expect(
      next.sent.map((p) => [idOf(ms, p), props(p).dateAuPlusTot, props(p).arriveApres]),
    ).toEqual([['s', '5 décembre 2026', false]]);
    expect(next.sent[0]?.text).toContain(
      'Comme promis, je te préviens 14 jours avant ce qui change.',
    );
  });

  it('E5 witness mode sends the same e-mail to the single active admin only, under its own claim', async () => {
    const h = world({ members: [] }, { listMembers: forbidden('listMembers') });
    expect(await run(WITNESS, h)).toBe(0);
    expect(h.claimed).toEqual(['w']);
    expect(h.marked).toEqual(['c-w']);
    expect(h.sent.map((p) => [p.to, p.subject])).toEqual([[ADMIN.email, FORMATION_NOTICE_SUBJECT]]);
  });

  it('E5 zero or several admins are refused with their count only, and --witness-id picks one', async () => {
    const several = [
      ADMIN,
      user('w2', { role: 'admin' }),
      user('w3', { role: 'admin', status: 'suspended' }),
    ];
    for (const [admins, candidates] of [
      [[], 0],
      [several, 2],
    ] as const) {
      const h = world({ members: [], admins: [...admins] });
      expect(await run(WITNESS, h)).toBe(1);
      expect(last(h)).toMatchObject({ event: 'refused', reason: 'witness_not_unique', candidates });
      expect(h.lines.join('\n')).not.toMatch(LEAK);
      expect(h.sent).toEqual([]);
    }
    const h = world({ members: [], admins: several });
    expect(await run([...WITNESS, '--witness-id', 'w2'], h)).toBe(0);
    expect(h.claimed).toEqual(['w2']);
  });

  it('E5 send is refused while the witness claim has no delivered_at', async () => {
    for (const claims of [
      [],
      [{ ...WITNESS_SERVED, deliveredAt: null }],
      [
        { ...WITNESS_SERVED, deliveredAt: null },
        { userId: 'a', deliveredAt: NOW, createdAt: NOW },
      ],
    ]) {
      const h = world({ members: [user('a')], claims });
      expect(await run(SEND, h)).toBe(1);
      expect(last(h)).toMatchObject({ event: 'refused', reason: 'witness_not_served' });
      expect(h.claimed).toEqual([]);
    }
  });

  it('E6 each turn: suppressed, claim refusals, send outcomes, and what becomes of the claim', async () => {
    const ms = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'].map((id, i) =>
      user(id, { createdAt: day(1 + i) }),
    );
    const h = world({
      members: ms,
      suppressed: [ms[0]?.email ?? ''],
      claim: (id) =>
        id === 'm2'
          ? { ok: false, reason: 'already_delivered' }
          : id === 'm3'
            ? { ok: false, reason: 'in_flight' }
            : { ok: true, claimId: `c-${id}` },
      send: async (p) => {
        const id = idOf(ms, p);
        if (id === 'm4') return { id: 'e-4', delivered: true };
        if (id === 'm5') return { id: null, delivered: false, permanent: true };
        if (id === 'm6') throw deliveryError(`timeout ${p.to}`, true);
        if (id === 'm7') throw new Error(`boom ${p.to}`);
        return { id: null, delivered: false };
      },
    });
    expect(await run(SEND, h)).toBe(0);
    expect(h.claimed).toEqual(['m2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8']);
    expect(h.marked).toEqual(['c-m4']);
    expect(h.released).toEqual(['c-m5', 'c-m7', 'c-m8']);
    expect(last(h)).toMatchObject({
      delivered: 1,
      alreadyServed: 1,
      inFlight: 1,
      unreachable: 2,
      uncertain: 1,
      failed: 1,
      stoppedBy: 'app_cap',
    });
    // Every line of every path, the claim refusals of m2 and m3 included (m6 and m7 carry the address in their error).
    for (const l of h.lines) expect(l).not.toMatch(LEAK);
  });

  it('E6 the day counter is read before each member and 60 stops the pass before any claim', async () => {
    const full = world({ members: [user('a')], count: () => 60 });
    expect(await run(SEND, full)).toBe(0);
    expect(full.claimed).toEqual([]);
    expect(last(full)).toMatchObject({ stoppedBy: 'daily_cap' });

    const h: Harness = world({
      members: [user('a'), user('b', { createdAt: day(2) })],
      count: () => 59 + h.sent.length,
    });
    expect(await run(SEND, h)).toBe(0);
    expect(h.claimed).toEqual(['a']);
    expect(last(h)).toMatchObject({ delivered: 1, stoppedBy: 'daily_cap' });
  });

  it('E6 a delivered e-mail whose proof cannot be written keeps its claim and stops the pass', async () => {
    const h = world(
      { members: [user('a'), user('b', { createdAt: day(2) })] },
      {
        markDelivered: async () => {
          throw new Error(`db down ${user('a').email}`);
        },
      },
    );
    expect(await run(SEND, h)).toBe(2);
    expect(h.sent).toHaveLength(1);
    expect(h.released).toEqual([]);
    expect(last(h)).toMatchObject({ uncertain: 1, stoppedBy: 'proof_failed' });
    for (const l of h.lines) expect(l).not.toMatch(LEAK);
  });

  it('E7 three certain failures in a row stop the pass with exit 2', async () => {
    const ms = ['f1', 'f2', 'f3', 'f4'].map((id, i) => user(id, { createdAt: day(1 + i) }));
    const h = world({
      members: ms,
      send: async (p) => {
        throw deliveryError(`refused ${p.to}`, false);
      },
    });
    expect(await run(SEND, h)).toBe(2);
    expect(h.claimed).toEqual(['f1', 'f2', 'f3']);
    expect(h.released).toEqual(['c-f1', 'c-f2', 'c-f3']);
    expect(last(h)).toMatchObject({ failed: 3, stoppedBy: 'failures' });
  });

  it('E7 a delivery between failures resets the streak', async () => {
    const ms = ['x1', 'x2', 'ok', 'x3', 'x4'].map((id, i) => user(id, { createdAt: day(1 + i) }));
    const h = world({
      members: ms,
      send: async (p) => {
        if (idOf(ms, p) === 'ok') return { id: 'e-ok', delivered: true };
        throw new Error(`boom ${p.to}`);
      },
    });
    expect(await run(SEND, h)).toBe(0);
    expect(last(h)).toMatchObject({ failed: 4, delivered: 1, stoppedBy: null });
  });

  it('E8 a pause between two sends, 1000 ms by default, --pause-ms otherwise', async () => {
    const ms = ['a', 'b', 'c'].map((id, i) => user(id, { createdAt: day(1 + i) }));
    const byDefault = world({ members: ms });
    await run(SEND, byDefault);
    expect(byDefault.pauses).toEqual([1000, 1000]);
    const short = world({ members: ms });
    await run([...SEND, '--pause-ms', '250'], short);
    expect(short.pauses).toEqual([250, 250]);
  });

  it('E9 witness and send are refused while NOTICE_COMMON_DATE is null', async () => {
    // TEST-CORRIGE: the common date was set on the day the notice left (the witness, then the wave). The
    // real constant is that date now ; the refusal it guarded stays in the code for the next notice and is
    // still played here, the date forced back to null.
    // allow-absolute-date the common date of the notices sent, frozen in the source
    expect(NOTICE_COMMON_DATE).toBe('2026-12-22');
    for (const argv of [SEND, WITNESS]) {
      const h = harness({ commonDate: null });
      expect(await run(argv, h)).toBe(1);
      expect(last(h)).toMatchObject({ event: 'refused', reason: 'common_date_unset' });
    }
  });

  it('E17 witness and send are refused while the backups sentence waits for approval, before any read', async () => {
    const real = await vi.importActual<typeof import('@/lib/email/preavis-2-rule')>(
      '@/lib/email/preavis-2-rule',
    );
    // TEST-CORRIGE: the backups sentence was approved, so the real flag is false; the refusal it guards
    // stays in the code for the next sentence that must wait, and is played here with the flag forced true.
    expect(real.NOTICE_BACKUPS_PENDING).toBe(false);
    rule.backupsPending = true;
    try {
      for (const argv of [SEND, WITNESS]) {
        const h = harness();
        expect(await run(argv, h)).toBe(1);
        expect(h.lines).toHaveLength(1);
        expect(last(h)).toMatchObject({
          event: 'refused',
          reason: 'backups_sentence_pending',
          todo: expect.stringContaining('NOTICE_BACKUPS_PENDING'),
        });
        expect([h.claimed, h.sent, h.marked, h.released]).toEqual([[], [], [], []]);
      }
    } finally {
      rule.backupsPending = false;
    }
  });

  it('E18 with the real backups flag, nothing leaves without the other locks: date, confirm, key, dry-run', async () => {
    const real = await vi.importActual<typeof import('@/lib/email/preavis-2-rule')>(
      '@/lib/email/preavis-2-rule',
    );
    rule.backupsPending = real.NOTICE_BACKUPS_PENDING;
    try {
      const nothingLeft = (h: Harness) =>
        expect([h.claimed, h.sent, h.marked, h.released]).toEqual([[], [], [], []]);
      for (const argv of [SEND, WITNESS]) {
        const noDate = world({ members: [user('a')] }, { commonDate: null });
        expect(await run(argv, noDate)).toBe(1);
        expect(last(noDate)).toMatchObject({ event: 'refused', reason: 'common_date_unset' });
        nothingLeft(noDate);
        const noKey = world({ members: [user('a')] }, { hasSendKey: false });
        expect(await run(argv, noKey)).toBe(1);
        expect(last(noKey)).toMatchObject({ event: 'refused', reason: 'missing_send_key' });
        nothingLeft(noKey);
        const noConfirm = world({ members: [user('a')] });
        expect(await run(argv.slice(0, 2), noConfirm)).toBe(1);
        expect(last(noConfirm)).toMatchObject({ event: 'refused', reason: 'missing_confirm' });
        nothingLeft(noConfirm);
      }
      const byDefault = world({ members: [user('a')] });
      expect(await run([], byDefault)).toBe(0);
      expect(last(byDefault)).toMatchObject({ event: 'summary', mode: 'dry-run' });
      nothingLeft(byDefault);
    } finally {
      rule.backupsPending = false;
    }
  });

  it('E9 while no member is served, send refuses a common date before the wave minimum', async () => {
    const ms = ['a', 'b', 'c'].map((id, i) => user(id, { createdAt: day(1 + i) }));
    const early = world({ members: ms, count: () => 59 }, { commonDate: '2026-11-26' }); // allow-absolute-date injected-now
    expect(await run(SEND, early)).toBe(1);
    expect(last(early)).toMatchObject({
      reason: 'common_date_too_early',
      minCommonDate: '2026-11-27', // allow-absolute-date injected-now
    });
    expect(early.claimed).toEqual([]);

    const onTime = world({ members: ms, count: () => 59 }, { commonDate: '2026-11-27' }); // allow-absolute-date injected-now
    expect(await run(SEND, onTime)).toBe(0);
    expect(onTime.sent).toHaveLength(3);

    const started = world(
      {
        members: ms,
        count: () => 59,
        claims: [WITNESS_SERVED, { userId: 'a', deliveredAt: NOW, createdAt: NOW }],
      },
      { commonDate: '2026-11-12' },
    );
    expect(await run(SEND, started)).toBe(0);
  });

  it('E9 each e-mail carries the later of the common date and its own Paris send day plus 15', async () => {
    const witness = world({ members: [] }, { commonDate: '2026-11-20' }); // allow-absolute-date injected-now
    await run(WITNESS, witness);
    expect(witness.sent.map((p) => props(p).dateAuPlusTot)).toEqual(['26 novembre 2026']);

    const member = world({ members: [user('a')] }, { commonDate: '2026-12-01' }); // allow-absolute-date injected-now
    await run(SEND, member);
    expect(member.sent.map((p) => props(p).dateAuPlusTot)).toEqual(['1er décembre 2026']);

    // 23:30 UTC is already the 26th in Paris: no notice leaves while the Paris and UTC days differ (C2), so the
    // Paris send day is proven on `noticeDayFor` itself (E10).
    const lateUtc = world(
      { members: [] },
      { commonDate: '2026-11-01', now: () => new Date('2026-11-25T23:30:00.000Z') }, // allow-absolute-date injected-now
    );
    expect(await run(WITNESS, lateUtc)).toBe(0);
    expect(lateUtc.sent).toEqual([]);
    expect(last(lateUtc)).toMatchObject({ stoppedBy: 'utc_day_differs' });
  });

  it('E10 the date is written in French without a weekday, 1er on the first of the month', () => {
    expect(formatFrenchDate('2026-11-26')).toBe('26 novembre 2026'); // allow-absolute-date display-only
    expect(formatFrenchDate('2026-12-01')).toBe('1er décembre 2026'); // allow-absolute-date display-only
    expect(formatFrenchDate('2027-08-15')).toBe('15 août 2027'); // allow-absolute-date display-only
  });

  it('E10 the send day is the Paris day', () => {
    const lateUtc = new Date('2026-11-25T23:30:00.000Z'); // allow-absolute-date injected-now
    expect(parisDay(lateUtc)).toBe('2026-11-26'); // allow-absolute-date injected-now
    expect(noticeDayFor('2026-11-01', lateUtc)).toBe('2026-12-11'); // allow-absolute-date injected-now
    expect(noticeDayFor('2027-01-05', lateUtc)).toBe('2027-01-05'); // allow-absolute-date injected-now
  });

  it('E11 an account created after the first member claim waits unclaimed, its variant not yet approved', async () => {
    const first = new Date('2026-11-05T09:00:00.000Z');
    const ms = [
      user('x'),
      user('y', { createdAt: new Date('2026-11-04T12:00:00.000Z') }),
      user('z', { createdAt: new Date('2026-11-08T00:00:00.000Z') }),
    ];
    const h = world({
      members: ms,
      claims: [WITNESS_SERVED, { userId: 'x', deliveredAt: first, createdAt: first }],
      claim: (id) =>
        id === 'x' ? { ok: false, reason: 'already_delivered' } : { ok: true, claimId: `c-${id}` },
    });
    expect(await run(SEND, h)).toBe(0);
    expect(h.sent.map((p) => [idOf(ms, p), props(p).arriveApres])).toEqual([['y', false]]);
  });

  it('E11 with no member claim yet, nobody gets the late-arrival variant', async () => {
    const h = world({ members: [user('a', { createdAt: new Date('2026-11-11T09:00:00.000Z') })] });
    expect(await run(SEND, h)).toBe(0);
    expect(h.sent.map((p) => props(p).arriveApres)).toEqual([false]);
  });

  it('E12 the first name goes to the template, an empty one as null', async () => {
    const h = world({
      members: [
        user('a'),
        user('b', { firstName: '  ', createdAt: day(2) }),
        user('c', { firstName: null, createdAt: day(3) }),
      ],
    });
    expect(await run(SEND, h)).toBe(0);
    expect(h.sent.map((p) => props(p).firstName)).toEqual([`${MARK}a`, null, null]);
  });

  it('E13 every journal line is JSON with no address, no first name and no error message', async () => {
    const ms = ['ok', 'dead', 'perm', 'fail', 'unsure', 'cap'].map((id, i) =>
      user(id, { createdAt: day(1 + i) }),
    );
    const h = world({
      members: ms,
      suppressed: [ms[1]?.email ?? ''],
      send: async (p) => {
        const id = idOf(ms, p);
        if (id === 'ok') return { id: 're_123', delivered: true };
        if (id === 'perm') return { id: null, delivered: false, permanent: true };
        if (id === 'fail')
          throw deliveryError(`rejected ${p.to} ${MARK}`, false, 'validation_error');
        if (id === 'unsure') throw deliveryError(`timed out for ${p.to}`, true);
        return { id: null, delivered: false };
      },
    });
    expect(await run(SEND, h)).toBe(0);
    expect(h.lines.length).toBeGreaterThan(6);
    for (const line of h.lines) {
      expect(() => JSON.parse(line)).not.toThrow();
      expect(line).not.toMatch(LEAK);
    }
    expect(h.lines.some((l) => l.includes('validation_error') && l.includes('c-fail'))).toBe(true);
    expect(h.lines.some((l) => l.includes('re_123') && l.includes('"ok"'))).toBe(true);
    expect(last(h)).toMatchObject({ event: 'summary', stoppedBy: 'app_cap' });

    const crash = world(
      { members: ms },
      {
        listMembers: async () => {
          throw new Error(`select failed for ${ms[0]?.email}`);
        },
      },
    );
    expect(await run(SEND, crash)).toBe(2);
    expect(crash.lines.length).toBeGreaterThan(0);
    for (const line of crash.lines) expect(line).not.toMatch(LEAK);
  });

  it('E14 witness and send are refused without a send key, before the sender is loaded', async () => {
    for (const argv of [SEND, WITNESS]) {
      const h = world(
        { members: [user('a')] },
        { hasSendKey: false, loadSender: forbidden('loadSender') },
      );
      expect(await run(argv, h)).toBe(1);
      expect(last(h)).toMatchObject({ event: 'refused', reason: 'missing_send_key' });
    }
  });

  it('E15 report counts served, held, unreachable, bounced after delivery and remaining, read-only', async () => {
    const ms = ['s1', 's2', 'h', 'd', 'r'].map((id, i) => user(id, { createdAt: day(1 + i) }));
    const h = world(
      {
        members: ms,
        claims: [
          WITNESS_SERVED,
          { userId: 's1', deliveredAt: NOW, createdAt: NOW },
          { userId: 's2', deliveredAt: NOW, createdAt: NOW },
          { userId: 'h', deliveredAt: null, createdAt: NOW },
        ],
        suppressed: [ms[1]?.email ?? '', ms[3]?.email ?? ''],
      },
      READ_ONLY,
    );
    expect(await run(['--mode', 'report'], h)).toBe(0);
    expect(last(h)).toMatchObject({
      mode: 'report',
      recipients: 5,
      served: 2,
      reservedNoProof: 1,
      unreachable: 1,
      servedThenSuppressed: 1,
      remaining: 1,
    });
  });

  it('E16 the real e-mail stays under 100 000 bytes with the longest dates', () => {
    for (const dateAuPlusTot of ['30 septembre 2026', '31 décembre 2026']) {
      const r = renderNotice({ firstName: 'Prénom', dateAuPlusTot });
      expect(r.html).toContain(dateAuPlusTot);
      expect(r.htmlBytes).toBe(Buffer.byteLength(r.html, 'utf8'));
      expect(r.htmlBytes).toBeLessThan(100_000);
    }
  });

  it('J1 send claims again a member whose claim had no proof, and its line and the summary say the possible duplicate', async () => {
    // A duplicate is better than an unproven notice. The claim core hands an unproven row back after 30 minutes
    // (here a) and answers `in_flight` before (here c): only a is sent again.
    const h = world({
      members: [user('a'), user('b', { createdAt: day(2) }), user('c', { createdAt: day(3) })],
      claims: [
        WITNESS_SERVED,
        { userId: 'a', deliveredAt: null, createdAt: day(20) },
        { userId: 'c', deliveredAt: null, createdAt: NOW },
      ],
      claim: (id) =>
        id === 'c' ? { ok: false, reason: 'in_flight' } : { ok: true, claimId: `c-${id}` },
    });
    expect(await run(SEND, h)).toBe(0);
    expect(h.claimed).toEqual(['a', 'b', 'c']);
    expect(h.sent.map((p) => p.to)).toEqual([user('a').email, user('b').email]);
    const turns = h.lines
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .filter((l) => l.event === 'recipient');
    expect(turns).toEqual([
      {
        event: 'recipient',
        userId: 'a',
        claimId: 'c-a',
        resentUnproven: true,
        emailId: 'e-1',
        outcome: 'delivered',
      },
      { event: 'recipient', userId: 'b', claimId: 'c-b', emailId: 'e-2', outcome: 'delivered' },
      { event: 'recipient', userId: 'c', outcome: 'in_flight' },
    ]);
    expect(last(h)).toMatchObject({ delivered: 2, inFlight: 1, resentUnproven: 1 });
    expect(last(h)).not.toHaveProperty('held');
  });

  it('J2 three uncertain sends in a row stop the pass with exit 2 and keep their claims', async () => {
    const ms = ['f1', 'f2', 'f3', 'f4'].map((id, i) => user(id, { createdAt: day(1 + i) }));
    const h = world({
      members: ms,
      send: async (p) => {
        throw deliveryError(`timeout ${p.to}`, true);
      },
    });
    expect(await run(SEND, h)).toBe(2);
    expect(h.claimed).toEqual(['f1', 'f2', 'f3']);
    expect(h.released).toEqual([]);
    expect(last(h)).toMatchObject({ uncertain: 3, stoppedBy: 'failures' });
  });

  it('C2 no notice leaves while the Paris day and the UTC day of the mail service differ', async () => {
    const h = world({ members: [user('a')] }, { now: () => new Date('2026-11-11T23:30:00.000Z') });
    expect(await run(SEND, h)).toBe(0);
    expect(h.claimed).toEqual([]);
    expect(last(h)).toMatchObject({ stoppedBy: 'utc_day_differs' });

    // A pass that crosses midnight in Paris stops at the first member after it.
    const crossing: Harness = world(
      { members: [user('a'), user('b', { createdAt: day(2) })] },
      {
        now: () =>
          new Date(
            crossing.sent.length === 0 ? '2026-11-11T22:59:00.000Z' : '2026-11-11T23:00:00.000Z',
          ),
      },
    );
    expect(await run(SEND, crossing)).toBe(0);
    expect(crossing.claimed).toEqual(['a']);
    expect(last(crossing)).toMatchObject({ delivered: 1, stoppedBy: 'utc_day_differs' });
  });

  it('C3 the command in dry-run never loads the sender module', async () => {
    const argv = process.argv;
    const exitCode = process.exitCode;
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      process.argv = ['node', 'send-preavis-2.ts', '--mode', 'dry-run'];
      await import('../../../scripts/send-preavis-2');
      expect(command.senderLoaded).toBe(false);
      const lines = log.mock.calls.map((c) => String(c[0]));
      expect(JSON.parse(lines.at(-1) ?? '{}')).toMatchObject({ event: 'summary', mode: 'dry-run' });
    } finally {
      log.mockRestore();
      process.argv = argv;
      process.exitCode = exitCode;
    }
  });

  it('D3 dry-run gives its numbers before writing --render-to, so a file already there loses none', async () => {
    const h = world(
      { members: [user('a')], claims: [] },
      {
        ...READ_ONLY,
        writeFile: () => {
          throw Object.assign(new Error('EEXIST: file already exists'), { code: 'EEXIST' });
        },
      },
    );
    expect(await run(['--render-to', 'out.html'], h)).toBe(2);
    expect(h.lines.map((l) => JSON.parse(l) as Record<string, unknown>)).toMatchObject([
      { event: 'summary', mode: 'dry-run', recipients: 1, remaining: 1, possibleToday: 1 },
      { event: 'crashed', mode: 'dry-run', errorCode: 'EEXIST' },
    ]);
  });

  it('D5 the dry-run says when the Paris day and the UTC day differ (a pass would stop at once)', async () => {
    for (const [at, utcDayDiffers] of [
      ['2026-11-11T22:59:00.000Z', false],
      ['2026-11-11T23:30:00.000Z', true],
    ] as const) {
      const h = world(
        { members: [user('a')], claims: [] },
        { ...READ_ONLY, now: () => new Date(at) },
      );
      expect(await run([], h)).toBe(0);
      expect(last(h)).toMatchObject({ event: 'summary', mode: 'dry-run', utcDayDiffers });
    }
  });

  it('D6 a crash during a member turn names that member, never its address nor the message', async () => {
    const h = world({
      members: [user('a'), user('b', { createdAt: day(2) })],
      claim: (id) => {
        if (id === 'b') throw new Error(`insert failed for ${user('b').email}`);
        return { ok: true, claimId: `c-${id}` };
      },
    });
    expect(await run(SEND, h)).toBe(2);
    for (const l of h.lines) expect(l).not.toMatch(LEAK);
    expect(last(h)).toEqual({ event: 'crashed', mode: 'send', userId: 'b', errorName: 'Error' });

    // Before any member turn, no member is named.
    const before = world(
      { members: [user('a')] },
      {
        listMembers: async () => {
          throw new Error('db down');
        },
      },
    );
    expect(await run(SEND, before)).toBe(2);
    expect(last(before)).toEqual({ event: 'crashed', mode: 'send', errorName: 'Error' });
  });
});
