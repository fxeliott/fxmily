import { describe, expect, it, vi } from 'vitest';

/**
 * The opening command itself (`scripts/formation-ouverture.ts`), run on a fake database that has only what the
 * command may touch: the setting's row, the account lookup of `tester` and the switch's transaction. There is no
 * e-mail table in the fake, so a command that still read a proof of delivery or listed the members would crash
 * instead of printing its line. Product rule: the admin tells the members himself, the command waits for no e-mail.
 * Fictitious rows only.
 */

const fixture = vi.hoisted(() => ({
  stored: null as null | {
    etat: string;
    comptesTest: string[];
    comptesTestVus: string[];
    ouverteLe: Date | null;
  },
  touched: [] as string[],
  /** The privacy page as if its sentence on the distress filter were up to date ; null, the page as it is. */
  annoncee: true as true | null,
}));

type Legal = typeof import('@/lib/legal/preavis-formation');
vi.mock('@/lib/legal/preavis-formation', async (original) => {
  const vrai = await original<Legal>();
  return { ...vrai, relectureAnnoncee: () => fixture.annoncee ?? vrai.relectureAnnoncee() };
});

vi.mock('@/lib/db', () => {
  const tx = {
    formationReglage: {
      upsert: async ({ update }: { update: NonNullable<typeof fixture.stored> }) => {
        fixture.touched.push('formationReglage.upsert');
        fixture.stored = update;
      },
    },
    auditLog: {
      create: async () => {
        fixture.touched.push('auditLog.create');
      },
    },
  };
  return {
    db: {
      formationReglage: { findUnique: async () => fixture.stored },
      user: {
        findMany: async () => {
          throw new Error('only tester looks accounts up');
        },
      },
      $transaction: async (body: (client: typeof tx) => Promise<void>) => body(tx),
      $disconnect: async () => undefined,
    },
  };
});

/** The command run on a fresh module graph (its top level runs at import), its lines and its exit code. */
async function commande(
  ...args: string[]
): Promise<{ lines: Record<string, unknown>[]; code: typeof process.exitCode }> {
  const argv = process.argv;
  const exitCode = process.exitCode;
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  try {
    process.argv = ['node', 'formation-ouverture.ts', ...args];
    vi.resetModules();
    await import('../../../scripts/formation-ouverture');
    return {
      lines: log.mock.calls.map((c) => JSON.parse(String(c[0])) as Record<string, unknown>),
      code: process.exitCode,
    };
  } finally {
    log.mockRestore();
    process.argv = argv;
    process.exitCode = exitCode;
  }
}

describe('scripts/formation-ouverture.ts, without the 14-day lock', () => {
  it('voir prints the state line and nothing of the e-mails, byte for byte', async () => {
    fixture.stored = null;
    fixture.touched = [];
    const { lines, code } = await commande('voir');
    expect(code).toBe(0);
    expect(JSON.stringify(lines)).toBe(
      JSON.stringify([
        {
          event: 'state',
          row: false,
          etat: 'fermee',
          comptesTest: 0,
          comptesTestVus: 0,
          ouverteLe: null,
        },
      ]),
    );
    expect(fixture.touched).toEqual([]);
    // The command is imported inside the test: under load that import alone passed the default 5 s (seen red,
    // for the wrong reason). The expectations do not change.
  }, 60_000);

  it('ouvrir-a-tous --confirmer opens from fermee with no e-mail in the base, in one transaction', async () => {
    fixture.stored = { etat: 'fermee', comptesTest: [], comptesTestVus: [], ouverteLe: null };
    fixture.touched = [];
    const { lines, code } = await commande('ouvrir-a-tous', '--confirmer');
    expect(code).toBe(0);
    expect(fixture.touched).toEqual(['formationReglage.upsert', 'auditLog.create']);
    expect(fixture.stored).toMatchObject({ etat: 'tous', comptesTest: [] });
    expect(fixture.stored?.ouverteLe).toBeInstanceOf(Date);
    expect(lines.at(-1)).toMatchObject({ event: 'written', mode: 'ouvrir-a-tous', etat: 'tous' });
  }, 60_000);

  it('ouvrir-a-tous reads the page this build serves: refused as long as it says less than the filter reads', async () => {
    const vrai = await vi.importActual<Legal>('@/lib/legal/preavis-formation');
    fixture.stored = null;
    fixture.touched = [];
    fixture.annoncee = null;
    const { lines, code } = await commande('ouvrir-a-tous', '--confirmer').finally(() => {
      fixture.annoncee = true;
    });
    if (vrai.relectureAnnoncee()) expect(code).toBe(0);
    else {
      expect([code, lines]).toEqual([1, [{ event: 'refused', reason: 'privacy_text_behind' }]]);
      expect(fixture.touched).toEqual([]);
    }
  }, 60_000);

  it('ouvrir-a-tous without --confirmer is a dry run: nothing is written', async () => {
    fixture.stored = {
      etat: 'test',
      comptesTest: ['ZQX7t1'],
      comptesTestVus: ['ZQX7t1'],
      ouverteLe: null,
    };
    fixture.touched = [];
    const { lines, code } = await commande('ouvrir-a-tous');
    expect(code).toBe(0);
    expect(fixture.touched).toEqual([]);
    expect(fixture.stored).toMatchObject({ etat: 'test', ouverteLe: null });
    expect(lines.at(-1)).toMatchObject({
      event: 'plan',
      confirmed: false,
      de: 'test',
      vers: 'tous',
    });
    expect(JSON.stringify(lines)).not.toMatch(/zqx7/i);
  }, 60_000);
});
