import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Lot avant-test (B2): the query « his last series of the notion test » lives once, shared by the corrections of the
 * end page (`correctionsDuDernierTest`) and the before / after block (`lireAvantApres`). A copy would drift: one side
 * could forget the review filter or the module while the other keeps it. Fictive ids only.
 */

const findFirst = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({ db: { learningQuizAttempt: { findFirst } } }));
vi.mock('@/lib/pedagogie/revisions', () => ({ PREFIXE_REVISION: 'revision-fictive:' }));

/** The series of an exam under way, none unless a test says so. */
const retenue = vi.fn(async (): Promise<string | null> => null);
vi.mock('./epreuve/suivi', () => ({ serieRetenue: retenue }));

const { derniereSerieDuTest } = await import('./dernier-test');

const M1 = 'independance-education';

beforeEach(() => {
  findFirst.mockReset();
});

describe('derniereSerieDuTest', () => {
  it('reads the most recent attempt on an item of the bank, of this module, never a review', async () => {
    findFirst.mockResolvedValueOnce({ seriesId: 's-fictive-2' });
    expect(await derniereSerieDuTest('u-fictif', M1, ['t-1', 't-2'])).toBe('s-fictive-2');
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        userId: 'u-fictif',
        itemId: { in: ['t-1', 't-2'] },
        notionId: { startsWith: `${M1}.` },
        NOT: { seriesId: { startsWith: 'revision-fictive:' } },
      },
      orderBy: { answeredAt: 'desc' },
      select: { seriesId: true },
    });
  });

  it('leaves out the series of an exam under way: its verdicts come after its last act', async () => {
    retenue.mockResolvedValueOnce('epreuve.1.s-fictive');
    findFirst.mockResolvedValueOnce(null);
    expect(await derniereSerieDuTest('u-fictif', M1, ['t-1'])).toBeNull();
    expect(findFirst.mock.calls[0]![0].where.seriesId).toEqual({ not: 'epreuve.1.s-fictive' });
  });

  it('is null when he never tried', async () => {
    findFirst.mockResolvedValueOnce(null);
    expect(await derniereSerieDuTest('u-fictif', M1, ['t-1'])).toBeNull();
  });

  it('the two readers share it, neither keeps its own copy of the query', () => {
    for (const fichier of ['./fin-du-module.ts', './avant-test.ts']) {
      const source = readFileSync(fileURLToPath(new URL(fichier, import.meta.url)), 'utf8');
      expect(source, fichier).not.toContain('learningQuizAttempt.findFirst');
      expect(source, fichier).toContain('derniereSerieDuTest(');
    }
  });
});
