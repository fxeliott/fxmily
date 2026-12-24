import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The refusals a member notes, played on a small base in memory that applies the `where` of each call (never a list of
 * expected calls): a filter forgotten shows, or erases, another member's row here. Fictive members only.
 */
type Ligne = Record<string, unknown>;
type Lecture = { where: Ligne; orderBy?: Record<string, 'asc' | 'desc'>[]; take: number };
type Ecriture = { data: Ligne[]; skipDuplicates?: boolean };
const { base, reglage } = vi.hoisted(() => ({
  base: {
    refus: [] as Record<string, unknown>[],
    journal: [] as Record<string, unknown>[],
    lus: 0,
  },
  reglage: { allume: true },
}));
vi.mock('./refus-reglage', () => ({ refusAllumes: () => reglage.allume }));
vi.mock('@/lib/db', () => {
  const dit = (v: unknown) => (v instanceof Date ? v.getTime() : v);
  const va = (l: Ligne, where: Ligne): boolean =>
    Object.entries(where).every(([cle, attendu]) =>
      attendu !== null && typeof attendu === 'object' && 'gte' in attendu
        ? (dit(l[cle]) as number) >= (dit(attendu.gte) as number)
        : dit(l[cle]) === dit(attendu),
    );
  const memeCle = (a: Ligne, b: Ligne) =>
    ['userId', 'jour', 'paire', 'porte'].every((k) => dit(a[k]) === dit(b[k]));
  const chercher = (lignes: Ligne[], where: Ligne) => {
    base.lus += 1;
    return lignes.filter((l) => va(l, where));
  };
  return {
    db: {
      learningEvent: {
        findFirst: async ({ where }: { where: Ligne }) => chercher(base.journal, where)[0] ?? null,
      },
      formationRefus: {
        count: async ({ where }: { where: Ligne }) => chercher(base.refus, where).length,
        findMany: async ({ where, orderBy, take }: Lecture) =>
          // The order the reader asks for ; none asked, the rows as they were written.
          chercher(base.refus, where)
            .sort((a, b) => {
              for (const [cle, sens] of (orderBy ?? []).flatMap((o) => Object.entries(o))) {
                const [x, y] = [dit(a[cle]) as number, dit(b[cle]) as number];
                if (x !== y) return x < y === (sens === 'asc') ? -1 : 1;
              }
              return 0;
            })
            .slice(0, take),
        createMany: async ({ data, skipDuplicates }: Ecriture) => {
          const neuves = data.filter((d) => !base.refus.some((l) => memeCle(l, d)));
          // A key already there is passed over only when the writer asks ; else the base refuses the write.
          if (neuves.length < data.length && !skipDuplicates) throw new Error('P2002');
          base.refus.push(...neuves);
          return { count: neuves.length };
        },
        deleteMany: async ({ where }: { where: Ligne }) => {
          const partent = chercher(base.refus, where);
          base.refus = base.refus.filter((l) => !partent.includes(l));
          return { count: partent.length };
        },
      },
    },
  };
});

import { annulerRefus, noterRefus, refusDuMembre } from './refus';

const CARTE = 'analyse-technique-et-gestion.carte.dire-non';
const fini = (userId: string, o: Ligne = {}) => ({
  id: `f-${userId}`,
  userId,
  kind: 'unite_completee',
  unitKey: CARTE,
  ...o,
});
const EUR = { paire: 'EURUSD', porte: 'biais' } as const;
const le = (jour: string) => vi.setSystemTime(new Date(jour));

beforeEach(() => {
  vi.useFakeTimers();
  le('2026-03-18T10:00:00.000Z');
  base.refus = [];
  base.journal = [fini('membre-a'), fini('membre-b')];
  base.lus = 0;
  reglage.allume = true;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('noter un refus', () => {
  it('garde le membre, le jour, la paire et la porte, et rien d’autre', async () => {
    expect(await noterRefus('membre-a', EUR)).toEqual({ jour: '2026-03-18', neuf: true });
    expect(base.refus).toEqual([
      { userId: 'membre-a', jour: new Date('2026-03-18T00:00:00.000Z'), ...EUR },
    ]);
  });

  it('la même porte sur la même paire le même jour ne compte qu’une fois', async () => {
    await noterRefus('membre-a', EUR);
    le('2026-03-18T18:30:00.000Z');
    expect(await noterRefus('membre-a', EUR)).toEqual({ jour: '2026-03-18', neuf: false });
    expect(base.refus).toHaveLength(1);
    // Another gate, another pair, another day or another member: a row of its own.
    await noterRefus('membre-a', { ...EUR, porte: 'marge' });
    await noterRefus('membre-a', { ...EUR, paire: 'GBPNZD' });
    await noterRefus('membre-b', EUR);
    le('2026-03-19T10:00:00.000Z');
    expect(await noterRefus('membre-a', EUR)).toEqual({ jour: '2026-03-19', neuf: true });
    expect(base.refus).toHaveLength(5);
  });

  it('le jour est celui de Paris : 23 h 30 UTC l’été, c’est déjà demain', async () => {
    le('2026-07-01T23:30:00.000Z');
    expect(await noterRefus('membre-a', EUR)).toMatchObject({ jour: '2026-07-02' });
  });
});

describe('annuler', () => {
  it('retire ce refus, et lui seul', async () => {
    await noterRefus('membre-a', EUR);
    await noterRefus('membre-a', { ...EUR, porte: 'marge' });
    await noterRefus('membre-a', { ...EUR, paire: 'GBPNZD' });
    expect(await annulerRefus('membre-a', { ...EUR, jour: '2026-03-18' })).toBe(true);
    expect(base.refus.map((l) => `${l.paire} ${l.porte}`)).toEqual([
      'EURUSD marge',
      'GBPNZD biais',
    ]);
  });

  it('le même refus noté un autre jour reste', async () => {
    await noterRefus('membre-a', EUR);
    le('2026-03-19T10:00:00.000Z');
    await noterRefus('membre-a', EUR);
    await annulerRefus('membre-a', { ...EUR, jour: '2026-03-19' });
    expect(base.refus.map((l) => l.jour)).toEqual([new Date('2026-03-18T00:00:00.000Z')]);
  });

  it('n’atteint jamais le refus d’un autre membre', async () => {
    await noterRefus('membre-b', EUR);
    await annulerRefus('membre-a', { ...EUR, jour: '2026-03-18' });
    expect(base.refus).toHaveLength(1);
  });
});

describe('ce que le membre en voit', () => {
  it('compte ses sept derniers jours, aujourd’hui compris, et les siens seulement', async () => {
    for (const jour of ['2026-03-11', '2026-03-12', '2026-03-15']) {
      le(`${jour}T10:00:00.000Z`);
      await noterRefus('membre-a', EUR);
      await noterRefus('membre-b', EUR);
    }
    le('2026-03-18T10:00:00.000Z');
    await noterRefus('membre-a', EUR);
    // The 11th is the eighth day.
    expect(await refusDuMembre('membre-a')).toMatchObject({ sept: 3 });
    expect(await refusDuMembre('membre-b')).toMatchObject({ sept: 2 });
  });

  it('rend ses paires, la dernière d’abord, chacune une fois', async () => {
    await noterRefus('membre-a', { ...EUR, paire: 'AUDUSD' });
    le('2026-03-19T10:00:00.000Z');
    await noterRefus('membre-a', { ...EUR, paire: 'USDCAD' });
    await noterRefus('membre-b', { ...EUR, paire: 'USDJPY' });
    le('2026-03-20T10:00:00.000Z');
    await noterRefus('membre-a', { ...EUR, paire: 'USDCAD', porte: 'marge' });
    expect(await refusDuMembre('membre-a')).toEqual({ paires: ['USDCAD', 'AUDUSD'], sept: 3 });
  });

  it('rien de noté : aucune paire, zéro', async () => {
    expect(await refusDuMembre('membre-a')).toEqual({ paires: [], sept: 0 });
  });
});

describe('qui y a droit', () => {
  it.each([
    ['aucune carte finie', []],
    ['une autre carte finie', [fini('membre-a', { unitKey: `${CARTE}-bis` })]],
    [
      'un exercice joué dans la carte, pas la carte finie',
      [fini('membre-a', { kind: 'exercice_joue' })],
    ],
    ['la carte finie par un autre', [fini('membre-b')]],
  ])('%s : rien à voir, rien d’écrit', async (_, journal) => {
    base.journal = journal;
    expect(await refusDuMembre('membre-a')).toBeNull();
    expect(await noterRefus('membre-a', EUR)).toBeNull();
    expect(base.refus).toEqual([]);
  });

  it('le réglage éteint : rien n’est lu, écrit ni effacé', async () => {
    await noterRefus('membre-a', EUR);
    base.lus = 0;
    reglage.allume = false;
    expect(await refusDuMembre('membre-a')).toBeNull();
    expect(await noterRefus('membre-a', { ...EUR, porte: 'marge' })).toBeNull();
    expect(await annulerRefus('membre-a', { ...EUR, jour: '2026-03-18' })).toBe(false);
    expect(base.refus).toHaveLength(1);
    expect(base.lus).toBe(0);
  });
});
