import { createHash } from 'node:crypto';

import { errorFields } from './champs-erreur';

/**
 * Erase ONE free answer of a member, on their request by e-mail (A12): the decision core of
 * `scripts/formation-effacer-reponse.ts`.
 *
 * Every outside effect is a parameter (`EffacerDeps`): the files, the member lookup, the rows, the transaction, the
 * clock. Two modes. The erasure (default) finds the answer by the member (an address read from a file, never from
 * the command line) and by `--cle`, `--moment` and/or `--extrait-fichier` (a passage the member quoted, compared here,
 * never sent to the database); it refuses 0 or more than 1. `--rejouer-journal` erases again, after a restore of the
 * database, every answer the operator's journal names. Both are a dry run without `--confirmer`, and every refusal is
 * decided before that branch, so a dry run refuses exactly what a real one does.
 *
 * With `--confirmer`, ONE transaction: the delete by (member, key, moment), which must remove exactly one row, the
 * audit line (no text), the journal line, outside the database, then the removal of the request's own files (the
 * address and the quoted passage): once the row is gone they would be the last copy of the passage on the server. A
 * failure of any of the four rolls the delete back, and the files left can serve a new run. The journal line is
 * written before the commit: if the commit then fails, the journal names an answer still present, and the next replay
 * erases it, which is what the member asked for. A refusal or a dry run never removes a file: the operator corrects
 * and runs again.
 *
 * Journal rule (the command's own output): one JSON line per event, numbers, keys, moments and dates. Never a member id or an answer id,
 * never an address, never the text or the passage, never `error.message` (a Prisma message can echo a row).
 */

export const AUDIT_ACTION = 'formation.reponse.effacee';
/** The shortest passage accepted, counted without spaces: a word or two would name the wrong answer. */
export const EXTRAIT_MIN = 12;
export const JOURNAL_VERSION = 1;

const KEY_RE = /^[a-z0-9][a-z0-9.:_-]{0,95}$/;
const MOMENT_RE = /^[a-z][a-z-]{0,15}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const HASH_RE = /^[0-9a-f]{64}$/;
const EMAIL_MAX = 254;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The columns of `formation_free_answers` this core reads. */
export interface AnswerRow {
  id: string;
  userId: string;
  questionKey: string;
  moment: string;
  answerText: string;
  createdAt: Date;
}

/** Equality on each named column; a column not named is not filtered. */
export interface AnswerWhere {
  id?: string;
  userId?: string;
  questionKey?: string;
  moment?: string;
}

export interface AuditData {
  userId: string;
  action: typeof AUDIT_ACTION;
  metadata: { cle: string; moment: string; demandeLe: string; longueur: number; rejeu: boolean };
}

/** The minimal client: these two tables, and no other, are touched. */
export interface EffacerClient {
  findAnswers(where: AnswerWhere): PromiseLike<AnswerRow[]>;
  deleteAnswers(where: AnswerWhere): PromiseLike<{ count: number }>;
  createAudit(data: AuditData): PromiseLike<unknown>;
}

export interface EffacerDeps {
  /** The file's text, or null when it does not exist. */
  readFile(path: string): Promise<string | null>;
  /** Appends one line and its newline to the operator's journal (created when absent), flushed to the disk. */
  appendLine(path: string, line: string): Promise<void>;
  /** Removes one of the request's files (address, passage); a file already gone is not an error. */
  removeFile(path: string): Promise<void>;
  /** The ids of the accounts with this address (case ignored). */
  findUserIds(email: string): Promise<string[]>;
  /** Reads outside the transaction. */
  client: EffacerClient;
  transaction<T>(fn: (tx: EffacerClient) => Promise<T>): Promise<T>;
  now(): Date;
  log(line: string): void;
}

/** One line of the operator's journal: no id in clear, no text, no address. */
export interface JournalEntry {
  v: typeof JOURNAL_VERSION;
  effaceeLe: string;
  /** sha256 of the answer row's id: a later answer to the same question has another id and is kept. */
  empreinte: string;
  cle: string;
  moment: string;
  demandeLe: string;
  longueur: number;
}

export const empreinteId = (id: string): string =>
  createHash('sha256').update(id, 'utf8').digest('hex');

// Built from code points: a typed escape sequence can turn into an invisible character in this repository's tools.
const APOSTROPHES = new RegExp(`[${String.fromCharCode(0x2018, 0x2019, 0x02bc, 0x60)}]`, 'g');
const GUILLEMETS = new RegExp(`[${String.fromCharCode(0x201c, 0x201d, 0xab, 0xbb)}]`, 'g');

/** The form a passage and an answer are compared in: case, quotes and every space ignored. */
export function normaliser(text: string): string {
  return text
    .normalize('NFKC')
    .replace(APOSTROPHES, "'")
    .replace(GUILLEMETS, '"')
    .toLowerCase()
    .replace(/\s+/gu, '');
}

/** Characters as a reader counts them (code points), not UTF-16 units. */
const longueurDe = (text: string): number => Array.from(text).length;

interface Options {
  replay: boolean;
  confirmed: boolean;
  memberFile: string | null;
  excerptFile: string | null;
  cle: string | null;
  moment: string | null;
  demandeLe: string | null;
  journal: string | null;
}

const VALUE_OPTIONS = {
  '--membre-fichier': 'memberFile',
  '--extrait-fichier': 'excerptFile',
  '--cle': 'cle',
  '--moment': 'moment',
  '--demande-le': 'demandeLe',
  '--journal': 'journal',
} as const;

const isValueOption = (key: string): key is keyof typeof VALUE_OPTIONS =>
  Object.prototype.hasOwnProperty.call(VALUE_OPTIONS, key);

/** A real calendar day: `2026-02-30` rolls over or parses as NaN, and is refused either way (never thrown). */
function validDay(d: string): boolean {
  if (!DAY_RE.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}

/** The options, or the reason of a refusal. Option values are never echoed. */
function parseArgs(argv: string[]): Options | string {
  const o: Options = {
    replay: false,
    confirmed: false,
    memberFile: null,
    excerptFile: null,
    cle: null,
    moment: null,
    demandeLe: null,
    journal: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i] ?? '';
    if (key === '--confirmer') o.confirmed = true;
    else if (key === '--rejouer-journal') o.replay = true;
    else if (isValueOption(key)) {
      const value = argv[++i];
      if (value === undefined || value.startsWith('--') || value.trim() === '')
        return 'missing_value';
      const field = VALUE_OPTIONS[key];
      if (o[field] !== null) return 'repeated_option';
      o[field] = value;
    } else return 'unknown_option';
  }
  if (o.journal === null) return 'missing_journal';
  if (o.replay) {
    const extra = [o.memberFile, o.excerptFile, o.cle, o.moment, o.demandeLe];
    return extra.some((v) => v !== null) ? 'unexpected_option_in_replay' : o;
  }
  if (o.memberFile === null) return 'missing_member_file';
  // The request files are removed after the erasure: a journal at the same path would be removed with them.
  if (o.journal === o.memberFile || o.journal === o.excerptFile) return 'journal_is_input_file';
  if (o.demandeLe === null) return 'missing_request_date';
  if (!validDay(o.demandeLe)) return 'bad_request_date';
  if (o.cle === null && o.moment === null && o.excerptFile === null) return 'missing_target';
  if (o.cle !== null && !KEY_RE.test(o.cle)) return 'bad_key';
  if (o.moment !== null && !MOMENT_RE.test(o.moment)) return 'bad_moment';
  return o;
}

type Refusal = { reason: string; fields?: Record<string, unknown> | undefined };
/** `userId` is the member of the e-mail: the delete filters on it, never on the row's own column. */
type Found = { target: AnswerRow; userId: string } | Refusal;

/** The one address of the file: a single token with an `@`, lower-cased like the accounts. */
function parseEmail(text: string): string | null {
  const email = text.trim().toLowerCase();
  if (email.length === 0 || email.length > EMAIL_MAX || /\s/u.test(email)) return null;
  const at = email.indexOf('@');
  return at > 0 && at === email.lastIndexOf('@') && at < email.length - 1 ? email : null;
}

/** The member, then their answers by key and moment, then the passage: exactly one, or a refusal. */
async function findTarget(o: Options, deps: EffacerDeps): Promise<Found> {
  const memberText = await deps.readFile(o.memberFile ?? '');
  if (memberText === null) return { reason: 'member_file_missing' };
  const email = parseEmail(memberText);
  if (email === null) return { reason: 'member_file_invalid' };

  let extrait: string | null = null;
  if (o.excerptFile !== null) {
    const excerptText = await deps.readFile(o.excerptFile);
    if (excerptText === null) return { reason: 'excerpt_file_missing' };
    extrait = normaliser(excerptText);
    if (longueurDe(extrait) < EXTRAIT_MIN) return { reason: 'excerpt_too_short' };
  }

  const ids = await deps.findUserIds(email);
  if (ids.length === 0) return { reason: 'member_unknown' };
  if (ids.length > 1) return { reason: 'member_ambiguous', fields: { comptes: ids.length } };
  const userId = ids[0] ?? '';

  const rows = await deps.client.findAnswers({
    userId,
    ...(o.cle !== null ? { questionKey: o.cle } : {}),
    ...(o.moment !== null ? { moment: o.moment } : {}),
  });
  const found = rows.filter(
    (r) =>
      (o.cle === null || r.questionKey === o.cle) &&
      (o.moment === null || r.moment === o.moment) &&
      (extrait === null || normaliser(r.answerText).includes(extrait)),
  );
  const target = found[0];
  if (target === undefined) return { reason: 'not_found', fields: { trouvees: 0 } };
  if (found.length > 1) {
    const candidats = found
      .map((r) => ({ cle: r.questionKey, moment: r.moment }))
      .sort((a, b) => `${a.cle} ${a.moment}`.localeCompare(`${b.cle} ${b.moment}`));
    return { reason: 'ambiguous', fields: { trouvees: found.length, candidats } };
  }
  return { target, userId };
}

const failure = (name: string) => Object.assign(new Error(name), { name });

/** The request's own files, each once, the passage first: the address may be needed again, the passage never. */
const inputFiles = (o: Options): string[] => [
  ...new Set([o.excerptFile, o.memberFile].filter((p): p is string => p !== null)),
];

function parseJournal(text: string): JournalEntry[] | Refusal {
  const entries: JournalEntry[] = [];
  for (const [i, raw] of text.split('\n').entries()) {
    if (raw.trim() === '') continue;
    let e: Partial<Record<keyof JournalEntry, unknown>>;
    try {
      e = JSON.parse(raw) as typeof e;
    } catch {
      return { reason: 'journal_line_invalid', fields: { ligne: i + 1 } };
    }
    const ok =
      e !== null &&
      typeof e === 'object' &&
      e.v === JOURNAL_VERSION &&
      typeof e.effaceeLe === 'string' &&
      !Number.isNaN(Date.parse(e.effaceeLe)) &&
      typeof e.empreinte === 'string' &&
      HASH_RE.test(e.empreinte) &&
      typeof e.cle === 'string' &&
      KEY_RE.test(e.cle) &&
      typeof e.moment === 'string' &&
      MOMENT_RE.test(e.moment) &&
      typeof e.demandeLe === 'string' &&
      validDay(e.demandeLe) &&
      Number.isInteger(e.longueur) &&
      (e.longueur as number) >= 0;
    if (!ok) return { reason: 'journal_line_invalid', fields: { ligne: i + 1 } };
    entries.push(e as JournalEntry);
  }
  return entries;
}

/** Each journal entry, with the row it names when that row is back (same id, so never a later answer). */
async function presentRows(entries: JournalEntry[], client: EffacerClient) {
  const seen = new Set<string>();
  const out: { entry: JournalEntry; row: AnswerRow | null }[] = [];
  for (const entry of entries) {
    if (seen.has(entry.empreinte)) continue;
    seen.add(entry.empreinte);
    const rows = await client.findAnswers({ questionKey: entry.cle, moment: entry.moment });
    out.push({ entry, row: rows.find((r) => empreinteId(r.id) === entry.empreinte) ?? null });
  }
  return out;
}

/** Exit code: 0 done (or dry run), 1 refused, 2 crashed. */
export async function runEffacerReponse(argv: string[], deps: EffacerDeps): Promise<number> {
  const emit = (event: string, fields: Record<string, unknown>) =>
    deps.log(JSON.stringify({ event, ...fields }));
  const refuse = (r: Refusal) => {
    emit('refused', { reason: r.reason, ...r.fields });
    return 1;
  };

  const opts = parseArgs(argv);
  if (typeof opts === 'string') return refuse({ reason: opts });
  const mode = opts.replay ? 'rejeu' : 'effacement';
  const journal = opts.journal ?? '';

  try {
    const now = deps.now();

    if (opts.replay) {
      const text = await deps.readFile(journal);
      if (text === null) return refuse({ reason: 'journal_missing' });
      const entries = parseJournal(text);
      if (!Array.isArray(entries)) return refuse(entries);
      const rows = await presentRows(entries, deps.client);
      const toErase = rows.filter((r) => r.row !== null);
      const counts = {
        lignes: entries.length,
        aEffacer: toErase.length,
        dejaAbsentes: rows.length - toErase.length,
      };
      if (!opts.confirmed) {
        emit('plan', { mode, confirmed: false, ...counts });
        return 0;
      }
      let effacees = 0;
      for (const { entry, row } of toErase) {
        if (row === null) continue;
        await deps.transaction(async (tx) => {
          const { count } = await tx.deleteAnswers({
            id: row.id,
            userId: row.userId,
            questionKey: row.questionKey,
            moment: row.moment,
          });
          if (count !== 1) throw failure('DeleteCountMismatch');
          await tx.createAudit({
            userId: row.userId,
            action: AUDIT_ACTION,
            metadata: {
              cle: entry.cle,
              moment: entry.moment,
              demandeLe: entry.demandeLe,
              longueur: entry.longueur,
              rejeu: true,
            },
          });
        });
        effacees++;
      }
      const left = (await presentRows(entries, deps.client)).filter((r) => r.row !== null);
      if (left.length > 0) {
        emit('crashed', { mode, errorName: 'ReadBackMismatch', effacees });
        return 2;
      }
      emit('replayed', { mode, ...counts, effacees });
      deps.log(`EFFACEES=${effacees}`);
      return 0;
    }

    const demandeLe = opts.demandeLe ?? '';
    const tomorrow = new Date(now.getTime() + DAY_MS).toISOString().slice(0, 10);
    if (demandeLe > tomorrow) return refuse({ reason: 'request_date_in_future' });

    const found = await findTarget(opts, deps);
    if (!('target' in found)) return refuse(found);
    const { target, userId } = found;
    const longueur = longueurDe(target.answerText);
    const plan = {
      trouvees: 1,
      cle: target.questionKey,
      moment: target.moment,
      date: target.createdAt.toISOString(),
      longueur,
      demandeLe,
      joursDepuisDemande: Math.floor(
        (now.getTime() - Date.parse(`${demandeLe}T00:00:00Z`)) / DAY_MS,
      ),
    };
    if (!opts.confirmed) {
      emit('plan', { mode, confirmed: false, ...plan });
      return 0;
    }

    const slot = { userId, questionKey: target.questionKey, moment: target.moment };
    const entry: JournalEntry = {
      v: JOURNAL_VERSION,
      effaceeLe: now.toISOString(),
      empreinte: empreinteId(target.id),
      cle: target.questionKey,
      moment: target.moment,
      demandeLe,
      longueur,
    };
    await deps.transaction(async (tx) => {
      const { count } = await tx.deleteAnswers(slot);
      if (count !== 1) throw failure('DeleteCountMismatch');
      await tx.createAudit({
        userId,
        action: AUDIT_ACTION,
        metadata: { cle: entry.cle, moment: entry.moment, demandeLe, longueur, rejeu: false },
      });
      await deps.appendLine(journal, JSON.stringify(entry));
      for (const path of inputFiles(opts)) await deps.removeFile(path);
    });
    if ((await deps.client.findAnswers(slot)).length > 0) {
      emit('crashed', { mode, errorName: 'ReadBackMismatch' });
      return 2;
    }
    emit('erased', { mode, effacee: 1, cle: entry.cle, moment: entry.moment, longueur });
    deps.log('EFFACEE=1');
    return 0;
  } catch (error) {
    emit('crashed', { mode, ...errorFields(error) });
    return 2;
  }
}
