import { errorFields } from './champs-erreur';

/**
 * The opening switch of the formation (B3): the decision core of `scripts/formation-ouverture.ts`.
 *
 * Every outside effect is a parameter (`OuvertureDeps`): the setting's read and write, the account lookup of
 * `tester`, the clock. Modes: `voir` (default, reads only), `fermer`, `tester --comptes a,b`, `ouvrir-a-tous`; a
 * switch is a dry run without `--confirmer`, and every refusal is decided before that branch, so a dry run refuses
 * exactly what a real one does. The opening to all waits for no date and no proof of an e-mail: the owner tells his
 * members himself, and each reads what the formation keeps before starting. What still guards it from a mistake: the
 * exact confirmation word, the dry run, the read-back of the written row, and the privacy page: the members read it from
 * that day, so it must say all the distress filter reads again (`privacy_text_behind`).
 *
 * Journal rule: one JSON line per event, numbers, states and dates. Never a member id (a refused test account is
 * named by its position in the list), never an address, never `error.message` (a Prisma message can echo a row).
 */

export const REGLAGE_ID = 'ouverture';
export const AUDIT_ACTION = 'formation.ouverture';
export const MAX_TEST_ACCOUNTS = 10;

const MODES = ['voir', 'fermer', 'tester', 'ouvrir-a-tous'] as const;
type Mode = (typeof MODES)[number];
export type EtatOuverture = 'fermee' | 'test' | 'tous';

/** The one row of `formation_reglage` (the contract's names), without its id and `majLe`. */
export interface Reglage {
  etat: EtatOuverture;
  comptesTest: string[];
  /** Every account ever given as a test account: only grows, so a former tester is never counted as a member. */
  comptesTestVus: string[];
  ouverteLe: Date | null;
}

export interface TestCandidate {
  id: string;
  role: string;
  status: string;
  deletedAt: Date | null;
}

export interface AuditEntry {
  action: typeof AUDIT_ACTION;
  metadata: { de: EtatOuverture; vers: EtatOuverture; comptesTest: number };
}

export interface OuvertureDeps {
  /** The row, or null when absent (absent = closed). */
  readReglage(): Promise<Reglage | null>;
  /** One transaction: the row and the audit line (`writeSwitchOn`). */
  writeSwitch(next: Reglage, audit: AuditEntry): Promise<void>;
  findUsers(ids: string[]): Promise<TestCandidate[]>;
  now(): Date;
  /** `relectureAnnoncee` (`lib/legal/preavis-formation.ts`), read on the page this build serves. */
  relectureAnnoncee(): boolean;
  log(line: string): void;
}

/** The minimal client of the transaction: these two models, and no other, are written by a switch. */
export interface SwitchClient {
  formationReglage: {
    upsert(args: {
      where: { id: string };
      create: Reglage & { id: string };
      update: Reglage;
    }): PromiseLike<unknown>;
  };
  auditLog: { create(args: { data: AuditEntry }): PromiseLike<unknown> };
}

export async function writeSwitchOn(
  tx: SwitchClient,
  next: Reglage,
  audit: AuditEntry,
): Promise<void> {
  await tx.formationReglage.upsert({
    where: { id: REGLAGE_ID },
    create: { id: REGLAGE_ID, ...next },
    update: next,
  });
  await tx.auditLog.create({ data: audit });
}

/** An error's name and code, only when they cannot carry an address or a sentence (`champs-erreur.ts`). */
export { errorFields };

interface Options {
  mode: Mode;
  accounts: string[] | null;
  confirmed: boolean;
}

/** The options, or the reason of a refusal. Option values are never echoed. */
function parseArgs(argv: string[]): Options | string {
  let mode = 'voir';
  let i = 0;
  if (argv[0] !== undefined && !argv[0].startsWith('--')) {
    mode = argv[0];
    i = 1;
  }
  let accounts: string[] | null = null;
  let confirmed = false;
  for (; i < argv.length; i++) {
    const key = argv[i];
    if (key === '--confirmer') confirmed = true;
    else if (key === '--comptes') {
      const value = argv[++i];
      if (value === undefined) return 'missing_value';
      if (accounts !== null) return 'repeated_option';
      accounts = [
        ...new Set(
          value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      ];
    } else return 'unknown_option';
  }
  const known = MODES.find((m) => m === mode);
  if (!known) return 'bad_mode';
  if (known === 'voir' && confirmed) return 'nothing_to_confirm';
  if (known !== 'tester' && accounts !== null) return 'unexpected_accounts';
  return { mode: known, accounts, confirmed };
}

type Refusal = { reason: string; fields?: Record<string, unknown> | undefined };

/** Unknown, not active, admin, or more than the maximum: each refused, by position. */
async function checkTestAccounts(
  ids: string[] | null,
  deps: OuvertureDeps,
): Promise<Refusal | null> {
  if (ids === null || ids.length === 0) return { reason: 'missing_accounts' };
  if (ids.length > MAX_TEST_ACCOUNTS)
    return { reason: 'too_many_accounts', fields: { count: ids.length } };
  const found = new Map((await deps.findUsers(ids)).map((u) => [u.id, u]));
  for (const [i, id] of ids.entries()) {
    const u = found.get(id);
    const position = i + 1;
    if (!u) return { reason: 'account_unknown', fields: { position } };
    if (u.role === 'admin') return { reason: 'account_admin', fields: { position } };
    if (u.role !== 'member' || u.status !== 'active' || u.deletedAt !== null) {
      return { reason: 'account_not_active', fields: { position } };
    }
  }
  return null;
}

function stateFields(r: Reglage | null) {
  return {
    row: r !== null,
    etat: r?.etat ?? 'fermee',
    comptesTest: r?.comptesTest.length ?? 0,
    comptesTestVus: r?.comptesTestVus.length ?? 0,
    ouverteLe: r?.ouverteLe?.toISOString() ?? null,
  };
}

/** Exit code: 0 done (or dry run), 1 refused, 2 crashed. */
export async function runFormationOuverture(argv: string[], deps: OuvertureDeps): Promise<number> {
  const emit = (event: string, fields: Record<string, unknown>) =>
    deps.log(JSON.stringify({ event, ...fields }));
  const refuse = (r: Refusal) => {
    emit('refused', { reason: r.reason, ...r.fields });
    return 1;
  };

  const opts = parseArgs(argv);
  if (typeof opts === 'string') return refuse({ reason: opts });
  const { mode } = opts;

  try {
    const current = await deps.readReglage();
    const now = deps.now();

    if (mode === 'voir') {
      emit('state', stateFields(current));
      return 0;
    }

    const kept = {
      comptesTestVus: current?.comptesTestVus ?? [],
      ouverteLe: current?.ouverteLe ?? null,
    };
    let next: Reglage;
    if (mode === 'fermer') {
      next = { etat: 'fermee', comptesTest: [], ...kept };
    } else if (mode === 'tester') {
      const refusal = await checkTestAccounts(opts.accounts, deps);
      if (refusal) return refuse(refusal);
      const ids = opts.accounts ?? [];
      next = {
        etat: 'test',
        comptesTest: ids,
        comptesTestVus: [...new Set([...kept.comptesTestVus, ...ids])],
        ouverteLe: kept.ouverteLe,
      };
    } else {
      if (!deps.relectureAnnoncee()) return refuse({ reason: 'privacy_text_behind' });
      // Written once, at the first opening to all, and never moved: the legal pages and the pause read it.
      next = {
        etat: 'tous',
        comptesTest: [],
        comptesTestVus: kept.comptesTestVus,
        ouverteLe: kept.ouverteLe ?? now,
      };
    }

    const de = current?.etat ?? 'fermee';
    const audit: AuditEntry = {
      action: AUDIT_ACTION,
      metadata: { de, vers: next.etat, comptesTest: next.comptesTest.length },
    };
    if (!opts.confirmed) {
      emit('plan', { mode, confirmed: false, de, vers: next.etat, ...stateFields(next) });
      return 0;
    }
    await deps.writeSwitch(next, audit);
    const after = await deps.readReglage();
    if (after?.etat !== next.etat || after.ouverteLe?.getTime() !== next.ouverteLe?.getTime()) {
      emit('crashed', { mode, errorName: 'ReadBackMismatch' });
      return 2;
    }
    emit('written', { mode, de, ...stateFields(after) });
    return 0;
  } catch (error) {
    emit('crashed', { mode, ...errorFields(error) });
    return 2;
  }
}
