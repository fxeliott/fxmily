import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  db: { formationFreeAnswer: { findMany: vi.fn() } },
}));

import { db } from '@/lib/db';

import { listFormationAnswersForAdmin } from './formation-answers-service';

/**
 * The owner's reading of what members write in the formation (A9, product decision: the owner reads them, an AI
 * only later). Read-only, across members, newest first. Fictive members only.
 */
function row(
  o: Partial<{
    id: string;
    userId: string;
    questionKey: string;
    moment: string;
    questionText: string;
    answerText: string;
    createdAt: Date;
    user: { firstName: string | null; lastName: string | null; email: string };
  }> = {},
) {
  return {
    id: 'reponse-1',
    userId: 'membre-1',
    questionKey: 'independance-education.question-libre',
    moment: 'apres',
    questionText: 'Qu’est-ce que tu retiens ?',
    answerText: 'Je juge mon trade sur mon plan.',
    createdAt: new Date('2026-11-30T09:15:00Z'), // allow-absolute-date display-only
    user: { firstName: 'Membre', lastName: 'Fictif', email: 'fictif@example.test' },
    ...o,
  };
}

const appel = () => {
  const call = vi.mocked(db.formationFreeAnswer.findMany).mock.calls[0];
  if (!call) throw new Error('findMany attendu');
  return call[0] as {
    where: unknown;
    orderBy: unknown;
    take: number;
    cursor?: unknown;
    skip?: number;
    select: Record<string, unknown>;
  };
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('listFormationAnswersForAdmin', () => {
  it('reads every member, newest first, with a total order and one row more than the page', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([row()] as never);
    await listFormationAnswersForAdmin();
    const a = appel();
    expect(a.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(a.take).toBe(51);
    expect(a.cursor).toBeUndefined();
    expect(a.skip).toBeUndefined();
  });

  it('leaves out the one-touch pre-question: the text of an option, not his words', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([] as never);
    await listFormationAnswersForAdmin();
    expect((appel().where as { moment: { notIn: string[] } }).moment.notIn).toContain('pre');
  });

  // Product decision, asked whether he would read these sentences: « Non, ça reste à lui ».
  it('leaves out his sentence « si... alors »: it stays his, the owner does not read it here', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([] as never);
    await listFormationAnswersForAdmin();
    expect((appel().where as { moment: { notIn: string[] } }).moment.notIn).toContain('si-alors');
  });

  // Review of the lot: a deleted account keeps its rows until the purge, thirty days later. Every other admin view
  // leaves it out ; reading « pour t'accompagner » has no object for a member who left.
  it('leaves out the answers of a deleted account, as the other admin views do', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([] as never);
    await listFormationAnswersForAdmin();
    expect((appel().where as { user: unknown }).user).toEqual({ status: { not: 'deleted' } });
  });

  // Product decision: nothing is sorted by what a text says. No other filter may slip in.
  it('filters on nothing else, never on what a text says', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([] as never);
    await listFormationAnswersForAdmin();
    expect(appel().where).toEqual({
      moment: { notIn: ['pre', 'si-alors'] },
      user: { status: { not: 'deleted' } },
    });
  });

  it('selects his words, the question, the moment and his name ; never the answer of an AI: none exists', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([] as never);
    await listFormationAnswersForAdmin();
    expect(appel().select).toEqual({
      id: true,
      userId: true,
      questionKey: true,
      moment: true,
      questionText: true,
      answerText: true,
      createdAt: true,
      user: { select: { firstName: true, lastName: true, email: true } },
    });
  });

  it('gives his words as written, the question he saw, and who he is', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([
      row({ answerText: '  Deux lignes.\nLa seconde <b>telle quelle</b>.  ' }),
    ] as never);
    const page = await listFormationAnswersForAdmin();
    expect(page.items).toEqual([
      {
        id: 'reponse-1',
        memberId: 'membre-1',
        memberDisplayName: 'Membre Fictif',
        questionKey: 'independance-education.question-libre',
        moment: 'apres',
        questionText: 'Qu’est-ce que tu retiens ?',
        answerText: '  Deux lignes.\nLa seconde <b>telle quelle</b>.  ',
        createdAt: '2026-11-30T09:15:00.000Z', // allow-absolute-date display-only
      },
    ]);
    expect(page.nextCursor).toBeNull();
  });

  it('names a member without a name by his e-mail, as the other admin views do', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([
      row({ user: { firstName: null, lastName: '', email: 'sans-nom@example.test' } }),
    ] as never);
    const page = await listFormationAnswersForAdmin();
    expect(page.items[0]?.memberDisplayName).toBe('sans-nom@example.test');
  });

  it('cuts the page at the limit and hands the last id shown as the next cursor', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([
      row({ id: 'r-3' }),
      row({ id: 'r-2' }),
      row({ id: 'r-1' }),
    ] as never);
    const page = await listFormationAnswersForAdmin({ limit: 2 });
    expect(appel().take).toBe(3);
    expect(page.items.map((i) => i.id)).toEqual(['r-3', 'r-2']);
    expect(page.nextCursor).toBe('r-2');
  });

  it('resumes after the cursor, never on it', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([] as never);
    const page = await listFormationAnswersForAdmin({ cursor: 'r-2' });
    const a = appel();
    expect(a.cursor).toEqual({ id: 'r-2' });
    expect(a.skip).toBe(1);
    expect(page).toEqual({ items: [], nextCursor: null });
  });

  it('bounds the page: never more than 50, never less than 1', async () => {
    vi.mocked(db.formationFreeAnswer.findMany).mockResolvedValue([] as never);
    await listFormationAnswersForAdmin({ limit: 5000 });
    expect(appel().take).toBe(51);
    vi.mocked(db.formationFreeAnswer.findMany).mockClear();
    await listFormationAnswersForAdmin({ limit: 0 });
    expect(appel().take).toBe(2);
  });
});
