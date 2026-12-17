import { describe, expect, it } from 'vitest';

import {
  AUDIT_ACTION,
  empreinteId,
  normaliser,
  runEffacerReponse,
  type AnswerRow,
  type AnswerWhere,
  type AuditData,
  type EffacerClient,
  type EffacerDeps,
} from './effacer-reponse-core';

// Fictitious data only: every id and address carries MARK and every text carries TEXT_MARK, so an id, an address
// or a text echoed into the output, the audit or the journal is visible.
const MARK = 'ZQX7';
const TEXT_MARK = 'MARQUE-TEXTE';
const LEAK = /zqx7|@|marque-texte/i;
const CONFIRM = '--confirmer';
// Every date of this file is in the past: the core gets its clock from `now`, and a future literal would trip the
// repository's guard against date time-bombs (scripts/check-no-absolute-dates-in-tests.mjs).
const NOW = new Date('2026-10-02T10:00:00Z');

const MEMBER_FILE = '/tmp/membre.txt';
const OTHER_FILE = '/tmp/autre.txt';
const EXCERPT_FILE = '/tmp/extrait.txt';
const JOURNAL = '/tmp/journal-effacements.jsonl';

const answer = (
  id: string,
  userId: string,
  questionKey: string,
  moment: string,
  text: string,
): AnswerRow => ({
  id: `${MARK}${id}`,
  userId: `${MARK}${userId}`,
  questionKey,
  moment,
  answerText: `${text} ${TEXT_MARK}-${id}`,
  createdAt: new Date('2026-09-29T18:30:00Z'),
});

// Member a has three answers; member b answered the same question as a's first one.
const A_CARTE = answer('r1', 'a', 'm1.stop', 'carte', 'Je laisse mon stop là où je l’ai posé.');
const A_AVANT = answer(
  'r2',
  'a',
  'm1.miroir',
  'avant',
  'Je déplace mon stop quand le prix approche.',
);
const A_APRES = answer(
  'r3',
  'a',
  'm1.miroir',
  'apres',
  'Je ne touche plus mon stop une fois posé.',
);
const B_CARTE = answer('r4', 'b', 'm1.stop', 'carte', 'Je coupe vite, puis je regrette souvent.');

type State = {
  answers: AnswerRow[];
  audits: AuditData[];
  files: Map<string, string>;
  lines: string[];
};

const matches = (row: AnswerRow, where: AnswerWhere) =>
  Object.entries(where).every(([k, v]) => row[k as keyof AnswerRow] === v);

function fakeClient(state: State): EffacerClient {
  return {
    findAnswers: async (where) =>
      state.answers.filter((r) => matches(r, where)).map((r) => ({ ...r })),
    deleteAnswers: async (where) => {
      const before = state.answers.length;
      state.answers = state.answers.filter((r) => !matches(r, where));
      return { count: before - state.answers.length };
    },
    createAudit: async (data) => {
      state.audits.push(structuredClone(data));
      return {};
    },
  };
}

function harness(over: { answers?: AnswerRow[]; files?: Record<string, string> } = {}) {
  const state: State = {
    answers: over.answers ?? [A_CARTE, A_AVANT, A_APRES, B_CARTE],
    audits: [],
    files: new Map(
      Object.entries({
        [MEMBER_FILE]: `  ${MARK}-A@Example.test\n`,
        [OTHER_FILE]: `${MARK}-b@example.test`,
        ...over.files,
      }),
    ),
    lines: [],
  };
  const users = [
    { id: `${MARK}a`, email: `${MARK}-a@example.test`.toLowerCase() },
    { id: `${MARK}b`, email: `${MARK}-b@example.test`.toLowerCase() },
  ];
  const deps: EffacerDeps = {
    readFile: async (path) => state.files.get(path) ?? null,
    appendLine: async (path, line) => {
      state.files.set(path, `${state.files.get(path) ?? ''}${line}\n`);
    },
    removeFile: async (path) => {
      state.files.delete(path);
    },
    findUserIds: async (email) => users.filter((u) => u.email === email).map((u) => u.id),
    client: fakeClient(state),
    // The database rolls back on a throw; the journal and the request files are files and do not.
    transaction: async (fn) => {
      const answers = [...state.answers];
      const audits = [...state.audits];
      try {
        return await fn(fakeClient(state));
      } catch (error) {
        state.answers = answers;
        state.audits = audits;
        throw error;
      }
    },
    now: () => NOW,
    log: (line) => state.lines.push(line),
  };
  const events = () =>
    state.lines
      .filter((l) => l.startsWith('{'))
      .map((l) => JSON.parse(l) as Record<string, unknown>);
  return { state, deps, events, last: () => events().at(-1) ?? {} };
}

type H = ReturnType<typeof harness>;
const erase = (h: H, ...extra: string[]) =>
  runEffacerReponse(
    ['--membre-fichier', MEMBER_FILE, '--demande-le', '2026-09-30', '--journal', JOURNAL, ...extra],
    h.deps,
  );
const replay = (h: H, ...extra: string[]) =>
  runEffacerReponse(['--rejouer-journal', '--journal', JOURNAL, ...extra], h.deps);
const ids = (h: H) => h.state.answers.map((r) => r.id).sort();
const ALL_IDS = [A_CARTE, A_AVANT, A_APRES, B_CARTE].map((r) => r.id).sort();
const output = (h: H) => h.state.lines.join('\n');
/** The request files (address, passage) still on the disk. */
const inputsLeft = (h: H) => [MEMBER_FILE, EXCERPT_FILE].filter((f) => h.state.files.has(f));

describe('the dry run finds one answer and changes nothing', () => {
  it('prints the count, key, moment, date and length, never the text, the address or an id', async () => {
    const h = harness();
    expect(await erase(h, '--cle', 'm1.stop', '--moment', 'carte')).toBe(0);
    expect(h.last()).toEqual({
      event: 'plan',
      mode: 'effacement',
      confirmed: false,
      trouvees: 1,
      cle: 'm1.stop',
      moment: 'carte',
      date: '2026-09-29T18:30:00.000Z',
      longueur: Array.from(A_CARTE.answerText).length,
      demandeLe: '2026-09-30',
      joursDepuisDemande: 2,
    });
    expect(ids(h)).toEqual(ALL_IDS);
    expect(h.state.audits).toEqual([]);
    expect(h.state.files.has(JOURNAL)).toBe(false);
    expect(output(h)).not.toMatch(LEAK);
  });

  it('finds the answer by the quoted passage alone, case, quotes and spaces ignored', async () => {
    const h = harness({ files: { [EXCERPT_FILE]: "mon STOP  là où je\nl'ai posé" } });
    expect(await erase(h, '--extrait-fichier', EXCERPT_FILE)).toBe(0);
    expect(h.last()).toMatchObject({ event: 'plan', trouvees: 1, cle: 'm1.stop', moment: 'carte' });
    expect(ids(h)).toEqual(ALL_IDS);
    expect(output(h)).not.toMatch(/là où|laisse/i);
  });

  it('normaliser ignores case, typographic quotes and every space, non-breaking ones included', () => {
    const nbsp = String.fromCharCode(0xa0);
    expect(normaliser(`L’Arrêt${nbsp}: «${nbsp}oui${nbsp}»`)).toBe(`l'arrêt:"oui"`);
  });
});

const BASE = ['--journal', JOURNAL, '--membre-fichier', MEMBER_FILE, '--demande-le', '2026-09-30'];
const DRY_AND_CONFIRMED = [{ flag: [] as string[] }, { flag: [CONFIRM] }];

describe('refusals, the same dry and confirmed, nothing changed', () => {
  it.each(DRY_AND_CONFIRMED)(
    'the wrong member has no answer there: 0, refused ($flag)',
    async ({ flag }) => {
      const h = harness();
      const argv = [
        '--membre-fichier',
        OTHER_FILE,
        '--demande-le',
        '2026-09-30',
        '--journal',
        JOURNAL,
      ];
      const code = await runEffacerReponse(
        [...argv, '--cle', 'm1.miroir', '--moment', 'avant', ...flag],
        h.deps,
      );
      expect(code).toBe(1);
      expect(h.last()).toEqual({ event: 'refused', reason: 'not_found', trouvees: 0 });
      expect(ids(h)).toEqual(ALL_IDS);
      expect(h.state.audits).toEqual([]);
      expect(h.state.files.has(JOURNAL)).toBe(false);
    },
  );

  it.each(DRY_AND_CONFIRMED)(
    'two answers of the member match: refused with their keys ($flag)',
    async ({ flag }) => {
      const h = harness();
      expect(await erase(h, '--cle', 'm1.miroir', ...flag)).toBe(1);
      expect(h.last()).toEqual({
        event: 'refused',
        reason: 'ambiguous',
        trouvees: 2,
        candidats: [
          { cle: 'm1.miroir', moment: 'apres' },
          { cle: 'm1.miroir', moment: 'avant' },
        ],
      });
      expect(ids(h)).toEqual(ALL_IDS);
      expect(h.state.audits).toEqual([]);
    },
  );

  it('a passage found in two answers is refused, then the moment makes it one', async () => {
    const h = harness({ files: { [EXCERPT_FILE]: 'mon stop quand le prix' } });
    h.state.answers.push(
      answer('r5', 'a', 'm1.lettre', 'lettre', 'Je déplace mon stop quand le prix'),
    );
    expect(await erase(h, '--extrait-fichier', EXCERPT_FILE, CONFIRM)).toBe(1);
    expect(h.last()).toMatchObject({ reason: 'ambiguous', trouvees: 2 });
    expect(h.state.answers).toHaveLength(5);
    expect(await erase(h, '--extrait-fichier', EXCERPT_FILE, '--moment', 'avant')).toBe(0);
    expect(h.last()).toMatchObject({ event: 'plan', cle: 'm1.miroir', moment: 'avant' });
  });

  it.each([
    { argv: ['--cle', 'm1.stop'], reason: 'missing_journal' },
    { argv: ['--journal', JOURNAL, '--cle', '--moment'], reason: 'missing_value' },
    { argv: ['--journal', JOURNAL, '--journal', JOURNAL], reason: 'repeated_option' },
    { argv: ['--journal', JOURNAL, '--membre', `${MARK}@example.test`], reason: 'unknown_option' },
    {
      argv: ['--journal', JOURNAL, '--demande-le', '2026-09-30', '--cle', 'm1.stop'],
      reason: 'missing_member_file',
    },
    {
      argv: ['--journal', JOURNAL, '--membre-fichier', MEMBER_FILE, '--cle', 'm1.stop'],
      reason: 'missing_request_date',
    },
    { argv: BASE, reason: 'missing_target' },
    {
      argv: [...BASE.slice(0, 4), '--demande-le', '2026-02-30', '--cle', 'm1.stop'],
      reason: 'bad_request_date',
    },
    {
      argv: [...BASE.slice(0, 4), '--demande-le', '2026-13-01', '--cle', 'm1.stop'],
      reason: 'bad_request_date',
    },
    { argv: [...BASE, '--cle', `${MARK}@example.test`], reason: 'bad_key' },
    { argv: [...BASE, '--moment', 'Carte!'], reason: 'bad_moment' },
    {
      argv: ['--rejouer-journal', '--journal', JOURNAL, '--membre-fichier', MEMBER_FILE],
      reason: 'unexpected_option_in_replay',
    },
    // The request files are removed after the erasure: a journal at the same path would be removed with them.
    {
      argv: [
        '--journal',
        MEMBER_FILE,
        '--membre-fichier',
        MEMBER_FILE,
        '--demande-le',
        '2026-09-30',
        '--cle',
        'm1.stop',
      ],
      reason: 'journal_is_input_file',
    },
    { argv: [...BASE, '--extrait-fichier', JOURNAL], reason: 'journal_is_input_file' },
  ])('$argv is refused as $reason, and no value is echoed', async ({ argv, reason }) => {
    const h = harness();
    expect(await runEffacerReponse([...argv, CONFIRM], h.deps)).toBe(1);
    expect(h.last()).toEqual({ event: 'refused', reason });
    expect(ids(h)).toEqual(ALL_IDS);
    expect(h.state.files.get(MEMBER_FILE)).toBe(`  ${MARK}-A@Example.test\n`);
    expect(output(h)).not.toMatch(LEAK);
  });

  it.each([
    { files: { [MEMBER_FILE]: `${MARK}-z@example.test` }, extra: [], reason: 'member_unknown' },
    {
      files: { [MEMBER_FILE]: `${MARK}-a@example.test\n${MARK}-b@example.test` },
      extra: [],
      reason: 'member_file_invalid',
    },
    { files: { [MEMBER_FILE]: 'pas une adresse' }, extra: [], reason: 'member_file_invalid' },
    {
      files: { [EXCERPT_FILE]: 'mon  stop' },
      extra: ['--extrait-fichier', EXCERPT_FILE],
      reason: 'excerpt_too_short',
    },
    { files: {}, extra: ['--extrait-fichier', '/tmp/absent.txt'], reason: 'excerpt_file_missing' },
  ])('a member or passage file refused as $reason', async ({ files, extra, reason }) => {
    const h = harness({ files });
    expect(await erase(h, '--cle', 'm1.stop', ...extra, CONFIRM)).toBe(1);
    expect(h.last()).toEqual({ event: 'refused', reason });
    expect(ids(h)).toEqual(ALL_IDS);
    expect(output(h)).not.toMatch(LEAK);
  });

  it('a member file that does not exist is refused', async () => {
    const h = harness();
    h.state.files.delete(MEMBER_FILE);
    expect(await erase(h, '--cle', 'm1.stop', CONFIRM)).toBe(1);
    expect(h.last()).toEqual({ event: 'refused', reason: 'member_file_missing' });
  });

  it('a request dated after tomorrow is refused', async () => {
    const h = harness();
    const argv = [...BASE.slice(0, 4), '--demande-le', '2026-10-04', '--cle', 'm1.stop'];
    expect(await runEffacerReponse(argv, h.deps)).toBe(1);
    expect(h.last()).toEqual({ event: 'refused', reason: 'request_date_in_future' });
  });
});

describe('confirmed, one transaction erases the row and writes the audit and the journal', () => {
  it('the row is gone, the other member keeps theirs, the audit and the journal carry no text', async () => {
    const h = harness();
    expect(await erase(h, '--cle', 'm1.stop', '--moment', 'carte', CONFIRM)).toBe(0);
    // Mutant killed here: the member filter removed (lookup or delete) takes or refuses on B_CARTE.
    expect(ids(h)).toEqual([A_AVANT.id, A_APRES.id, B_CARTE.id].sort());
    const longueur = Array.from(A_CARTE.answerText).length;
    expect(h.state.audits).toEqual([
      {
        userId: A_CARTE.userId,
        action: AUDIT_ACTION,
        metadata: {
          cle: 'm1.stop',
          moment: 'carte',
          demandeLe: '2026-09-30',
          longueur,
          rejeu: false,
        },
      },
    ]);
    expect(JSON.stringify(h.state.audits[0]?.metadata)).not.toMatch(LEAK);
    expect(JSON.stringify(h.state.audits)).not.toContain('Je laisse');
    const journal = h.state.files.get(JOURNAL) ?? '';
    expect(
      journal
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l)),
    ).toEqual([
      {
        v: 1,
        effaceeLe: NOW.toISOString(),
        empreinte: empreinteId(A_CARTE.id),
        cle: 'm1.stop',
        moment: 'carte',
        demandeLe: '2026-09-30',
        longueur,
      },
    ]);
    expect(journal).not.toMatch(LEAK);
    expect(h.state.lines.at(-1)).toBe('EFFACEE=1');
    expect(h.events().at(-1)).toEqual({
      event: 'erased',
      mode: 'effacement',
      effacee: 1,
      cle: 'm1.stop',
      moment: 'carte',
      longueur,
    });
    expect(output(h)).not.toMatch(LEAK);
  });

  it('a journal that cannot be written rolls the delete and the audit back', async () => {
    const h = harness();
    h.deps.appendLine = async () => {
      throw Object.assign(new Error(`EACCES ${MARK}@example.test`), {
        name: 'Error',
        code: 'EACCES',
      });
    };
    expect(await erase(h, '--cle', 'm1.stop', '--moment', 'carte', CONFIRM)).toBe(2);
    expect(h.last()).toEqual({
      event: 'crashed',
      mode: 'effacement',
      errorName: 'Error',
      errorCode: 'EACCES',
    });
    expect(ids(h)).toEqual(ALL_IDS);
    expect(h.state.audits).toEqual([]);
    expect(inputsLeft(h)).toEqual([MEMBER_FILE]);
    expect(output(h)).not.toMatch(LEAK);
  });

  it('a delete that would remove more than one row is rolled back (the filter by member, lost in the query)', async () => {
    const h = harness();
    const real = h.deps.transaction;
    h.deps.transaction = (fn) =>
      real((tx) =>
        fn({
          ...tx,
          deleteAnswers: (where) => {
            const withoutMember = { ...where };
            delete withoutMember.userId;
            return tx.deleteAnswers(withoutMember);
          },
        }),
      );
    expect(await erase(h, '--cle', 'm1.stop', '--moment', 'carte', CONFIRM)).toBe(2);
    expect(h.last()).toMatchObject({ event: 'crashed', errorName: 'DeleteCountMismatch' });
    expect(ids(h)).toEqual(ALL_IDS);
    expect(h.state.audits).toEqual([]);
    expect(h.state.files.has(JOURNAL)).toBe(false);
    // Mutant killed here: the request files removed before the delete is checked.
    expect(inputsLeft(h)).toEqual([MEMBER_FILE]);
  });
});

describe('the address and the passage files leave with the answer, and only then', () => {
  // 13 characters without spaces, found in A_CARTE only.
  const PASSAGE = { [EXCERPT_FILE]: 'mon stop là où je' };

  it('a confirmed erasure removes both request files, and no other file', async () => {
    const h = harness({ files: PASSAGE });
    expect(await erase(h, '--extrait-fichier', EXCERPT_FILE, CONFIRM)).toBe(0);
    expect(ids(h)).toEqual([A_AVANT.id, A_APRES.id, B_CARTE.id].sort());
    expect(inputsLeft(h)).toEqual([]);
    expect(h.state.files.has(OTHER_FILE)).toBe(true);
    expect(h.state.files.has(JOURNAL)).toBe(true);
    expect(h.state.lines.at(-1)).toBe('EFFACEE=1');
  });

  it('a dry run keeps both files, so the confirmed run can follow', async () => {
    const h = harness({ files: PASSAGE });
    expect(await erase(h, '--extrait-fichier', EXCERPT_FILE)).toBe(0);
    expect(h.last()).toMatchObject({ event: 'plan', cle: 'm1.stop', moment: 'carte' });
    expect(inputsLeft(h)).toEqual([MEMBER_FILE, EXCERPT_FILE]);
  });

  it('a refusal keeps both files, so the operator can correct them and run again', async () => {
    const h = harness({ files: { [EXCERPT_FILE]: 'mon stop quand le prix' } });
    h.state.answers.push(
      answer('r5', 'a', 'm1.lettre', 'lettre', 'Je déplace mon stop quand le prix'),
    );
    expect(await erase(h, '--extrait-fichier', EXCERPT_FILE, CONFIRM)).toBe(1);
    expect(h.last()).toMatchObject({ event: 'refused', reason: 'ambiguous' });
    expect(inputsLeft(h)).toEqual([MEMBER_FILE, EXCERPT_FILE]);
  });

  it('a removal that fails rolls the erasure back, and the files stay for a new run', async () => {
    const h = harness({ files: PASSAGE });
    h.deps.removeFile = async () => {
      throw Object.assign(new Error(`EROFS ${MARK}@example.test`), {
        name: 'Error',
        code: 'EROFS',
      });
    };
    expect(await erase(h, '--extrait-fichier', EXCERPT_FILE, CONFIRM)).toBe(2);
    expect(h.last()).toEqual({
      event: 'crashed',
      mode: 'effacement',
      errorName: 'Error',
      errorCode: 'EROFS',
    });
    expect(ids(h)).toEqual(ALL_IDS);
    expect(h.state.audits).toEqual([]);
    expect(inputsLeft(h)).toEqual([MEMBER_FILE, EXCERPT_FILE]);
    // Kept and written: the working copy of the journal holds ONE complete line for an answer
    // that is NOT erased (the line is written before the removal). The procedure (CONTRAT-DONNEES.md)
    // never brings such a copy back as it is.
    expect((h.state.files.get(JOURNAL) ?? '').split('\n').filter(Boolean)).toHaveLength(1);
    expect(output(h)).not.toMatch(LEAK);
  });
});

describe('the journal replays the erasures after a restore', () => {
  async function erasedThenRestored() {
    const h = harness();
    expect(await erase(h, '--cle', 'm1.stop', '--moment', 'carte', CONFIRM)).toBe(0);
    // A restore from a copy made before the erasure: the row is back, the audit line is gone.
    h.state.answers = [A_CARTE, A_AVANT, A_APRES, B_CARTE].map((r) => ({ ...r }));
    h.state.audits = [];
    h.state.lines = [];
    return h;
  }

  it('the dry run counts, then the confirmed replay erases again, audits, and is idempotent', async () => {
    const h = await erasedThenRestored();
    const journal = h.state.files.get(JOURNAL);
    expect(await replay(h)).toBe(0);
    expect(h.last()).toEqual({
      event: 'plan',
      mode: 'rejeu',
      confirmed: false,
      lignes: 1,
      aEffacer: 1,
      dejaAbsentes: 0,
    });
    expect(ids(h)).toEqual(ALL_IDS);

    expect(await replay(h, CONFIRM)).toBe(0);
    expect(ids(h)).toEqual([A_AVANT.id, A_APRES.id, B_CARTE.id].sort());
    expect(h.state.audits).toEqual([
      expect.objectContaining({
        userId: A_CARTE.userId,
        action: AUDIT_ACTION,
        metadata: expect.objectContaining({ cle: 'm1.stop', moment: 'carte', rejeu: true }),
      }),
    ]);
    expect(h.state.lines.at(-1)).toBe('EFFACEES=1');
    expect(h.state.files.get(JOURNAL)).toBe(journal);

    expect(await replay(h, CONFIRM)).toBe(0);
    expect(h.last()).toMatchObject({
      event: 'replayed',
      aEffacer: 0,
      dejaAbsentes: 1,
      effacees: 0,
    });
    expect(h.state.audits).toHaveLength(1);
    expect(output(h)).not.toMatch(LEAK);
  });

  it('keeps an answer the member wrote again to the same question after the erasure', async () => {
    const h = harness();
    expect(await erase(h, '--cle', 'm1.stop', '--moment', 'carte', CONFIRM)).toBe(0);
    const again = answer('r9', 'a', 'm1.stop', 'carte', 'Une nouvelle réponse, écrite après.');
    h.state.answers.push(again);
    expect(await replay(h, CONFIRM)).toBe(0);
    expect(h.state.answers.map((r) => r.id)).toContain(again.id);
    expect(h.last()).toMatchObject({ event: 'replayed', aEffacer: 0, effacees: 0 });
  });

  it('a missing journal or an unreadable line is refused, and nothing is erased', async () => {
    const h = harness();
    expect(await replay(h, CONFIRM)).toBe(1);
    expect(h.last()).toEqual({ event: 'refused', reason: 'journal_missing' });
    const good = JSON.stringify({
      v: 1,
      effaceeLe: NOW.toISOString(),
      empreinte: empreinteId(A_CARTE.id),
      cle: 'm1.stop',
      moment: 'carte',
      demandeLe: '2026-09-30',
      longueur: 3,
    });
    h.state.files.set(JOURNAL, `${good}\n\n{"v":1,"cle":"m1.stop"}\n`);
    expect(await replay(h, CONFIRM)).toBe(1);
    expect(h.last()).toEqual({ event: 'refused', reason: 'journal_line_invalid', ligne: 3 });
    expect(ids(h)).toEqual(ALL_IDS);
  });
});
