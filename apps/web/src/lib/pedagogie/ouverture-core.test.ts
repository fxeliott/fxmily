import { describe, expect, it } from 'vitest';

import {
  AUDIT_ACTION,
  MAX_TEST_ACCOUNTS,
  REGLAGE_ID,
  runFormationOuverture,
  writeSwitchOn,
  type AuditEntry,
  type OuvertureDeps,
  type Reglage,
  type SwitchClient,
  type TestCandidate,
} from './ouverture-core';

// Fictitious ids only: every id carries MARK, so an id echoed into the journal is visible.
const MARK = 'ZQX7';
const LEAK = /zqx7|@/i;
const CONFIRM = '--confirmer';

const at = (iso: string) => new Date(iso);
// The command's clock, injected: no date of the code is read, so any instant works.
const NOW = at('2026-11-02T09:30:00.000Z');

function candidate(id: string, over: Partial<TestCandidate> = {}): TestCandidate {
  return { id: `${MARK}${id}`, role: 'member', status: 'active', deletedAt: null, ...over };
}

type Harness = {
  deps: OuvertureDeps;
  lines: string[];
  writes: { next: Reglage; audit: AuditEntry }[];
  events: () => Record<string, unknown>[];
};

function harness(
  over: Partial<OuvertureDeps> & { reglage?: Reglage | null; users?: TestCandidate[] } = {},
): Harness {
  const lines: string[] = [];
  const writes: { next: Reglage; audit: AuditEntry }[] = [];
  const { reglage, users: given, ...rest } = over;
  let stored: Reglage | null = reglage === undefined ? null : reglage;
  const users = given ?? [candidate('t1'), candidate('t2')];
  const deps: OuvertureDeps = {
    readReglage: async () => stored,
    writeSwitch: async (next, audit) => {
      writes.push({ next, audit });
      stored = next;
    },
    findUsers: async (ids) => users.filter((u) => ids.includes(u.id)),
    now: () => NOW,
    relectureAnnoncee: () => true,
    log: (line) => lines.push(line),
    ...rest,
  };
  return { deps, lines, writes, events: () => lines.map((l) => JSON.parse(l)) };
}

const run = (h: Harness, ...argv: string[]) => runFormationOuverture(argv, h.deps);
const last = (h: Harness) => h.events().at(-1) ?? {};

const OPEN: Reglage = {
  etat: 'tous',
  comptesTest: [],
  comptesTestVus: [`${MARK}old`],
  ouverteLe: at('2026-10-28T10:00:00.000Z'),
};

describe('voir is the default, reads only and prints the state, nothing of the e-mails', () => {
  it('prints the state line and nothing else: no e-mail number, no date, no verdict', async () => {
    const h = harness();
    expect(await run(h)).toBe(0);
    expect(h.writes).toEqual([]);
    expect(h.events()).toEqual([
      {
        event: 'state',
        row: false,
        etat: 'fermee',
        comptesTest: 0,
        comptesTestVus: 0,
        ouverteLe: null,
      },
    ]);
  });

  it('prints a stored row, its opening date included', async () => {
    const h = harness({ reglage: OPEN });
    expect(await run(h, 'voir')).toBe(0);
    expect(last(h)).toEqual({
      event: 'state',
      row: true,
      etat: 'tous',
      comptesTest: 0,
      comptesTestVus: 1,
      ouverteLe: OPEN.ouverteLe!.toISOString(),
    });
  });

  it('never prints an id, even with test accounts stored', async () => {
    const h = harness({ reglage: { ...OPEN, etat: 'test', comptesTest: [`${MARK}t1`] } });
    await run(h, 'voir');
    expect(last(h)).toMatchObject({ row: true, etat: 'test', comptesTest: 1, comptesTestVus: 1 });
    expect(h.lines.join('\n')).not.toMatch(LEAK);
  });

  it('refuses --confirmer, an unknown mode, an unknown option', async () => {
    for (const argv of [['voir', CONFIRM], ['ouvrir'], ['fermer', '--force'], ['--comptes']]) {
      const h = harness();
      expect(await run(h, ...argv)).toBe(1);
      expect(last(h).event).toBe('refused');
      expect(h.writes).toEqual([]);
    }
  });
});

describe('ouvrir-a-tous: no date and no proof to wait for, the other guards kept', () => {
  it.each([
    ['fermee, never opened', null],
    [
      'test, never opened',
      { etat: 'test', comptesTest: [`${MARK}t1`], comptesTestVus: [`${MARK}t1`], ouverteLe: null },
    ],
  ] as [string, Reglage | null][])(
    'opens from %s at once, with no e-mail read, and sets ouverte_le to now',
    async (_, reglage) => {
      const h = harness({ reglage });
      expect(await run(h, 'ouvrir-a-tous', CONFIRM)).toBe(0);
      expect(h.writes).toEqual([
        {
          next: {
            etat: 'tous',
            comptesTest: [],
            comptesTestVus: reglage?.comptesTestVus ?? [],
            ouverteLe: NOW,
          },
          audit: {
            action: AUDIT_ACTION,
            metadata: { de: reglage?.etat ?? 'fermee', vers: 'tous', comptesTest: 0 },
          },
        },
      ]);
      expect(last(h)).toMatchObject({
        event: 'written',
        etat: 'tous',
        ouverteLe: NOW.toISOString(),
      });
    },
  );

  it.each(['fermee', 'test', 'tous'] as const)(
    'a second opening never moves ouverte_le (from %s, after a first opening)',
    async (etat) => {
      const h = harness({ reglage: { ...OPEN, etat } });
      expect(await run(h, 'ouvrir-a-tous', CONFIRM)).toBe(0);
      expect(h.writes).toHaveLength(1);
      expect(h.writes[0]!.next.ouverteLe).toEqual(OPEN.ouverteLe);
      expect(last(h)).toMatchObject({ ouverteLe: OPEN.ouverteLe!.toISOString() });
    },
  );

  it.each([['--confirm'], ['--Confirmer'], ['--confirmer=oui'], ['confirmer'], ['-confirmer']])(
    'refuses without its exact confirmation: %s writes nothing',
    async (word) => {
      const h = harness();
      expect(await run(h, 'ouvrir-a-tous', word)).toBe(1);
      expect(last(h)).toMatchObject({ event: 'refused' });
      expect(h.writes).toEqual([]);
    },
  );

  it('the dry run writes nothing and prints the plan', async () => {
    let written = 0;
    const h = harness({
      reglage: { ...OPEN, etat: 'fermee', ouverteLe: null },
      writeSwitch: async () => {
        written++;
      },
    });
    expect(await run(h, 'ouvrir-a-tous')).toBe(0);
    expect(written).toBe(0);
    expect(last(h)).toMatchObject({
      event: 'plan',
      mode: 'ouvrir-a-tous',
      confirmed: false,
      de: 'fermee',
      vers: 'tous',
      ouverteLe: NOW.toISOString(),
    });
    expect(await h.deps.readReglage()).toMatchObject({ etat: 'fermee', ouverteLe: null });
  });

  it.each([
    ['dry', []],
    ['confirmed', [CONFIRM]],
  ] as [string, string[]][])(
    'refuses, %s, while the privacy page says less than the distress filter reads ; closing and testing stay possible',
    async (_, word) => {
      const h = harness({ relectureAnnoncee: () => false });
      expect(await run(h, 'ouvrir-a-tous', ...word)).toBe(1);
      expect(last(h)).toEqual({ event: 'refused', reason: 'privacy_text_behind' });
      expect(h.writes).toEqual([]);
      expect(await run(h, 'fermer', CONFIRM)).toBe(0);
      expect(await run(h, 'tester', '--comptes', `${MARK}t1`, CONFIRM)).toBe(0);
    },
  );

  it('a read-back that disagrees with the opening is a crash, not a success', async () => {
    const h = harness();
    h.deps.writeSwitch = async () => undefined;
    expect(await run(h, 'ouvrir-a-tous', CONFIRM)).toBe(2);
    expect(last(h)).toMatchObject({ event: 'crashed', errorName: 'ReadBackMismatch' });
  });
});

describe('test accounts, given again at each switch, refused the same way dry and confirmed', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `${MARK}t${i}`);
  const refusals: [string, string[], TestCandidate[], string][] = [
    ['no list', [], [], 'missing_accounts'],
    ['an empty list', ['--comptes', ','], [], 'missing_accounts'],
    [
      `more than ${MAX_TEST_ACCOUNTS}`,
      ['--comptes', ids(MAX_TEST_ACCOUNTS + 1).join(',')],
      ids(MAX_TEST_ACCOUNTS + 1).map((id) => ({ ...candidate(''), id })),
      'too_many_accounts',
    ],
    [
      'an unknown account',
      ['--comptes', `${MARK}t1,${MARK}nobody`],
      [candidate('t1')],
      'account_unknown',
    ],
    [
      'an admin',
      ['--comptes', `${MARK}t1,${MARK}t2`],
      [candidate('t1'), candidate('t2', { role: 'admin' })],
      'account_admin',
    ],
    [
      'a suspended account',
      ['--comptes', `${MARK}t1,${MARK}t2`],
      [candidate('t1'), candidate('t2', { status: 'suspended' })],
      'account_not_active',
    ],
    [
      'a deleted account',
      ['--comptes', `${MARK}t1,${MARK}t2`],
      [candidate('t1'), candidate('t2', { deletedAt: at('2026-11-01T00:00:00Z') })],
      'account_not_active',
    ],
  ];
  for (const [name, args, users, reason] of refusals) {
    for (const confirmed of [false, true]) {
      it(`${name}: ${reason}, ${confirmed ? 'confirmed' : 'dry'}`, async () => {
        const h = harness({ users });
        const argv = ['tester', ...args, ...(confirmed ? [CONFIRM] : [])];
        expect(await run(h, ...argv)).toBe(1);
        expect(last(h)).toMatchObject({ event: 'refused', reason });
        expect(h.writes).toEqual([]);
        expect(h.lines.join('\n')).not.toMatch(LEAK);
      });
    }
  }

  it('names a refused account by its position, never by its id', async () => {
    const h = harness({ users: [candidate('t1')] });
    await run(h, 'tester', '--comptes', `${MARK}t1,${MARK}nobody`);
    expect(last(h)).toMatchObject({ reason: 'account_unknown', position: 2 });
  });

  it('exactly the maximum passes', async () => {
    const list = ids(MAX_TEST_ACCOUNTS);
    const h = harness({ users: list.map((id) => ({ ...candidate(''), id })) });
    expect(await run(h, 'tester', '--comptes', list.join(','), CONFIRM)).toBe(0);
    expect(h.writes[0]!.next.comptesTest).toEqual(list);
  });

  it('replaces the stored list, never inherits it; the seen list only grows', async () => {
    const h = harness({
      reglage: {
        etat: 'test',
        comptesTest: [`${MARK}old`],
        comptesTestVus: [`${MARK}old`],
        ouverteLe: null,
      },
    });
    expect(await run(h, 'tester', '--comptes', `${MARK}t1,${MARK}t1`, CONFIRM)).toBe(0);
    expect(h.writes[0]!.next).toEqual({
      etat: 'test',
      comptesTest: [`${MARK}t1`],
      comptesTestVus: [`${MARK}old`, `${MARK}t1`],
      ouverteLe: null,
    });
    expect(last(h)).toMatchObject({
      event: 'written',
      etat: 'test',
      comptesTest: 1,
      comptesTestVus: 2,
    });
    expect(h.lines.join('\n')).not.toMatch(LEAK);
  });

  it('--comptes is refused outside tester, and given twice', async () => {
    for (const argv of [
      ['fermer', '--comptes', `${MARK}t1`],
      ['ouvrir-a-tous', '--comptes', `${MARK}t1`],
      ['tester', '--comptes', `${MARK}t1`, '--comptes', `${MARK}t2`],
    ]) {
      const h = harness();
      expect(await run(h, ...argv)).toBe(1);
      expect(h.writes).toEqual([]);
    }
  });
});

describe('closing loses nothing, two writes only', () => {
  it('fermer keeps ouverte_le and the seen list, empties the test list', async () => {
    const h = harness({ reglage: { ...OPEN, comptesTest: [`${MARK}t1`] } });
    expect(await run(h, 'fermer', CONFIRM)).toBe(0);
    expect(h.writes).toEqual([
      {
        next: {
          etat: 'fermee',
          comptesTest: [],
          comptesTestVus: OPEN.comptesTestVus,
          ouverteLe: OPEN.ouverteLe,
        },
        audit: { action: AUDIT_ACTION, metadata: { de: 'tous', vers: 'fermee', comptesTest: 0 } },
      },
    ]);
    expect(last(h)).toMatchObject({ event: 'written', etat: 'fermee' });
  });

  it('a read-back that disagrees with the write is a crash, not a success', async () => {
    const h = harness();
    h.deps.writeSwitch = async () => undefined;
    expect(await run(h, 'fermer', CONFIRM)).toBe(2);
    expect(last(h)).toMatchObject({ event: 'crashed', errorName: 'ReadBackMismatch' });
  });

  it('the transaction body touches formation_reglage and audit_logs, nothing else', async () => {
    const touched: string[] = [];
    const calls: unknown[] = [];
    const client = new Proxy(
      {},
      {
        get: (_, model) =>
          new Proxy(
            {},
            {
              get: (__, op) => async (args: unknown) => {
                touched.push(`${String(model)}.${String(op)}`);
                calls.push(args);
                return {};
              },
            },
          ),
      },
    ) as SwitchClient;
    const next: Reglage = {
      etat: 'test',
      comptesTest: [`${MARK}t1`],
      comptesTestVus: [`${MARK}t1`],
      ouverteLe: null,
    };
    const audit: AuditEntry = {
      action: AUDIT_ACTION,
      metadata: { de: 'fermee', vers: 'test', comptesTest: 1 },
    };
    await writeSwitchOn(client, next, audit);
    expect(touched).toEqual(['formationReglage.upsert', 'auditLog.create']);
    expect(calls[0]).toEqual({
      where: { id: REGLAGE_ID },
      create: { id: REGLAGE_ID, ...next },
      update: next,
    });
    expect(JSON.stringify(calls[1])).not.toMatch(LEAK);
  });

  it('a failing read is a crash line with the error name and code, never its message', async () => {
    const h = harness();
    h.deps.readReglage = async () => {
      throw Object.assign(new Error(`relation missing for ${MARK}@example.test`), {
        name: 'PrismaClientKnownRequestError',
        code: 'P2021',
      });
    };
    expect(await run(h, 'voir')).toBe(2);
    expect(last(h)).toMatchObject({
      event: 'crashed',
      errorName: 'PrismaClientKnownRequestError',
      errorCode: 'P2021',
    });
    expect(h.lines.join('\n')).not.toMatch(LEAK);
  });
});
