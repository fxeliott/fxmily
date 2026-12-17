import { describe, expect, it, vi } from 'vitest';

/**
 * L3-bis (review of L2 and L3, MINEUR 8): on /formation, the page and the block of the shell both read
 * `lireOuEnEst` in one page load; React `cache` memoizes it per request, so the base is read once.
 * Outside a server render React keeps no request scope, so this test stands in for it with a
 * memoizing `cache` (one memo per argument list, as React keeps for one request): it proves that
 * `faits.ts` passes its reader through React's `cache`, not React's own scope. The base is a stand-in.
 */
const { requetes } = vi.hoisted(() => ({ requetes: [] as string[] }));

vi.mock('react', async (importOriginal) => {
  const reel = await importOriginal<typeof import('react')>();
  const cache = <A extends unknown[], R>(fn: (...args: A) => R) => {
    const memo = new Map<string, R>();
    return (...args: A): R => {
      const cle = JSON.stringify(args);
      if (!memo.has(cle)) memo.set(cle, fn(...args));
      return memo.get(cle)!;
    };
  };
  return { ...reel, default: reel, cache };
});

vi.mock('@/lib/db', () => ({
  db: {
    learningEvent: {
      groupBy: async () => {
        requetes.push('learningEvent.groupBy');
        return [];
      },
    },
    formationFreeAnswer: {
      aggregate: async () => {
        requetes.push('formationFreeAnswer.aggregate');
        return { _max: { createdAt: null } };
      },
    },
    learningQuizAttempt: {
      aggregate: async () => {
        requetes.push('learningQuizAttempt.aggregate');
        return { _max: { answeredAt: null } };
      },
    },
  },
}));

import { lireOuEnEst } from './faits';

describe('lireOuEnEst, une lecture de la base par requete', () => {
  it('deux appels dans un meme rendu n interrogent la base qu une fois', async () => {
    await lireOuEnEst('u-temoin');
    const uneLecture = requetes.length;
    expect(uneLecture).toBeGreaterThan(0);
    requetes.length = 0;
    await Promise.all([lireOuEnEst('u-fictif'), lireOuEnEst('u-fictif')]);
    expect(requetes.length).toBe(uneLecture);
  });
});
