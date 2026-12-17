import { describe, expect, it } from 'vitest';

import {
  permisParLaRegle,
  runFormationChiffres,
  type ChiffresDeps,
  type ChiffresEvent,
  type ChiffresUser,
} from './chiffres-core';
import { CLE_ENTREE, cleEtape } from './evenements';
import { PARCOURS, chaineOuverte } from './parcours';
import { STATUTS_ADMIS, type ReglageOuverture } from './regle-ouverture';

// Fictitious ids only: every id carries MARK, so an id echoed into the journal is visible.
const MARK = 'ZQX7';
const LEAK = /zqx7|@/i;

// The keys are read from the path, as the core reads them.
const M1 = chaineOuverte()[0]!;
const FIRST = cleEtape(M1.id, M1.etapes[0]!.type);
const MIDDLE = cleEtape(M1.id, M1.etapes[1]!.type);
const LAST = cleEtape(M1.id, M1.etapes.at(-1)!.type);
const OTHER = PARCOURS.find((m) => m.id !== M1.id)!;
const OTHER_FIRST = cleEtape(OTHER.id, OTHER.etapes[0]!.type);

const u = (id: string, role = 'member', status = 'active'): ChiffresUser => ({
  id: `${MARK}${id}`,
  role,
  status,
  deletedAt: null,
});
const opened = (id: string): ChiffresEvent => ({
  userId: `${MARK}${id}`,
  kind: 'unite_deverrouillee',
  unitKey: CLE_ENTREE,
});
const done = (id: string, unitKey: string): ChiffresEvent => ({
  userId: `${MARK}${id}`,
  kind: 'unite_completee',
  unitKey,
});

const USERS = [u('m1'), u('m2'), u('m3'), u('m4'), u('admin', 'admin'), u('test'), u('oldtest')];
const EVENTS: ChiffresEvent[] = [
  // Commencer touched twice, first step, a middle step, last step.
  opened('m1'),
  opened('m1'),
  done('m1', FIRST),
  done('m1', MIDDLE),
  done('m1', LAST),
  // Commencer and the first step.
  opened('m2'),
  done('m2', FIRST),
  // Commencer only, then a middle step.
  opened('m3'),
  done('m3', MIDDLE),
  // Commencer, then a step of another module only.
  opened('m4'),
  done('m4', OTHER_FIRST),
  // Never counted: an admin, a current test account, a former one, an account not in the list.
  ...['admin', 'test', 'oldtest', 'gone'].flatMap((id) => [
    opened(id),
    done(id, FIRST),
    done(id, LAST),
  ]),
];

function harness(over: Partial<ChiffresDeps> = {}) {
  const lines: string[] = [];
  const deps: ChiffresDeps = {
    listUsers: async () => USERS,
    listEvents: async () => EVENTS,
    readTestAccounts: async () => ({
      comptesTest: [`${MARK}test`],
      comptesTestVus: [`${MARK}test`, `${MARK}oldtest`],
    }),
    log: (line) => lines.push(line),
    ...over,
  };
  return { deps, lines, last: () => JSON.parse(lines.at(-1) ?? '{}') as Record<string, unknown> };
}

describe('the three numbers, distinct members, keys read in the path', () => {
  it('the path gives module 1 a first, a middle and a last step, and its first step is the entry key', () => {
    expect(M1.etapes.length).toBeGreaterThan(2);
    expect(FIRST).toBe(CLE_ENTREE);
  });

  it('counts each number once per member, admins and test accounts (current and former) excluded', async () => {
    const h = harness();
    expect(await runFormationChiffres(h.deps)).toBe(0);
    expect(h.last()).toEqual({
      event: 'chiffres',
      ouvrent: 4,
      premiereEtape: 2,
      module1Fini: 1,
      erreursParJour: null,
      denominateur: null,
      comptesTestExclus: 2,
    });
  });

  it('a completed step is not an opening, and an opening is not a completed step', async () => {
    const h = harness({ listEvents: async () => [done('m1', FIRST), opened('m2')] });
    await runFormationChiffres(h.deps);
    expect(h.last()).toMatchObject({ ouvrent: 1, premiereEtape: 1, module1Fini: 0 });
  });

  it('without a setting row, nobody is a test account', async () => {
    const h = harness({ readTestAccounts: async () => null });
    await runFormationChiffres(h.deps);
    expect(h.last()).toMatchObject({ ouvrent: 6, module1Fini: 3, comptesTestExclus: 0 });
  });

  it('the denominator asks the rule for ordinary members only', async () => {
    const asked: string[] = [];
    const h = harness({
      isPermitted: async (id) => {
        asked.push(id);
        return id !== `${MARK}m4`;
      },
    });
    await runFormationChiffres(h.deps);
    expect(h.last()).toMatchObject({ denominateur: 3 });
    expect(asked.sort()).toEqual([`${MARK}m1`, `${MARK}m2`, `${MARK}m3`, `${MARK}m4`]);
  });

  // No number counts an account the denominator never counts (the rule's list of
  // statuses, `STATUTS_ADMIS`). Not a bound on every run: in a pause the denominator is 0 and the numerators keep the
  // journal's whole history (the test « a pause » below). This test fixed the opposite before (`ouvrent: 5`, the
  // suspended's opening counted).
  it('the denominator counts the admitted statuses of the rule only: a suspended, a deleted or an unknown status is never asked, nor counted in a numerator', async () => {
    const asked: string[] = [];
    const h = harness({
      listUsers: async () => [
        ...USERS,
        u('susp', 'member', 'suspended'),
        u('del', 'member', 'deleted'),
        u('futur', 'member', 'un-statut-a-venir'),
      ],
      listEvents: async () => [...EVENTS, opened('susp')],
      isPermitted: async (id) => {
        asked.push(id);
        return true;
      },
    });
    await runFormationChiffres(h.deps);
    expect(h.last()).toMatchObject({ ouvrent: 4, denominateur: 4 });
    expect(asked.sort()).toEqual([`${MARK}m1`, `${MARK}m2`, `${MARK}m3`, `${MARK}m4`]);
  });

  it('a suspended, a deleted or an unknown status who opened, did the first step and finished module 1 is counted nowhere: no number counts an account the denominator never counts', async () => {
    const autres = ['susp', 'del', 'futur'];
    const h = harness({
      listUsers: async () => [
        ...USERS,
        u('susp', 'member', 'suspended'),
        u('del', 'member', 'deleted'),
        u('futur', 'member', 'un-statut-a-venir'),
      ],
      listEvents: async () => [
        ...EVENTS,
        ...autres.flatMap((id) => [opened(id), done(id, FIRST), done(id, LAST)]),
      ],
      isPermitted: async () => true,
    });
    await runFormationChiffres(h.deps);
    const n = h.last();
    expect(n).toMatchObject({ ouvrent: 4, premiereEtape: 2, module1Fini: 1, denominateur: 4 });
    for (const k of ['ouvrent', 'premiereEtape', 'module1Fini'])
      expect(n[k] as number).toBeLessThanOrEqual(n.denominateur as number);
  });

  // The rule of the counted accounts (`actifs` in chiffres-core.ts: a member, an admitted status, no
  // deletion scheduled). An account whose deletion is scheduled keeps `active` for a day: it is leaving, no number
  // counts it.
  it('an active account whose deletion is scheduled, who opened and finished module 1, is never asked nor counted: no deletion may be scheduled', async () => {
    const asked: string[] = [];
    const h = harness({
      listUsers: async () => [
        ...USERS,
        { ...u('part'), deletedAt: new Date('2026-11-14T08:00:00.000Z') },
      ],
      listEvents: async () => [...EVENTS, opened('part'), done('part', FIRST), done('part', LAST)],
      isPermitted: async (id) => {
        asked.push(id);
        return true;
      },
    });
    await runFormationChiffres(h.deps);
    expect(h.last()).toMatchObject({
      ouvrent: 4,
      premiereEtape: 2,
      module1Fini: 1,
      denominateur: 4,
    });
    expect(asked).not.toContain(`${MARK}part`);
  });

  // The bound is not a promise of every run. In a pause the rule permits nobody: the denominator is 0
  // and the numerators keep what the journal holds.
  it('a pause: the rule permits nobody, the denominator is 0 and the numerators keep the journal history', async () => {
    const h = harness({ isPermitted: async () => false });
    await runFormationChiffres(h.deps);
    expect(h.last()).toMatchObject({
      ouvrent: 4,
      premiereEtape: 2,
      module1Fini: 1,
      denominateur: 0,
    });
  });

  // Restes 3 (CHIFFRES-4), rewritten without the notice: the rule is asked for every member of an admitted status
  // (`STATUTS_ADMIS`) with no deletion scheduled, each once, nobody else. Written out here, never computed by the
  // command's own filter, so a drift of that filter shows.
  it('the accounts the denominator asks about are the admitted members: an admitted status, no deletion scheduled', async () => {
    const comptes = [
      ...USERS,
      u('susp', 'member', 'suspended'),
      u('del', 'member', 'deleted'),
      u('futur', 'member', 'un-statut-a-venir'),
      { ...u('part'), deletedAt: new Date('2026-11-14T08:00:00.000Z') },
    ];
    const asked: string[] = [];
    const h = harness({
      listUsers: async () => comptes,
      readTestAccounts: async () => null,
      isPermitted: async (id) => {
        asked.push(id);
        return true;
      },
    });
    await runFormationChiffres(h.deps);
    expect(STATUTS_ADMIS).toEqual(['active']);
    const destinataires = ['m1', 'm2', 'm3', 'm4', 'test', 'oldtest'].map((id) => `${MARK}${id}`);
    expect(asked.sort()).toEqual([...destinataires].sort());
    expect(h.last()).toMatchObject({ denominateur: destinataires.length });
  });

  it('prints numbers only, and a failure as a crash line without its message', async () => {
    const ok = harness();
    await runFormationChiffres(ok.deps);
    expect(ok.lines.join('\n')).not.toMatch(LEAK);

    const h = harness({
      listEvents: async () => {
        throw Object.assign(new Error(`row of ${MARK}m1@example.test`), {
          name: 'PrismaClientKnownRequestError',
          code: 'P2021',
        });
      },
    });
    expect(await runFormationChiffres(h.deps)).toBe(2);
    expect(h.last()).toEqual({
      event: 'crashed',
      errorName: 'PrismaClientKnownRequestError',
      errorCode: 'P2021',
    });
    expect(h.lines.join('\n')).not.toMatch(LEAK);
  });
});

describe('P15 (C): the fourth number, the browser errors of the formation per day and device class', () => {
  // A SQL date as Prisma returns it: UTC midnight of the Paris day. Past days only (the CI date guard).
  const jour = (j: string) => new Date(`${j}T00:00:00.000Z`);
  const erreurs = (lignes: { jour: Date; classe: string; compte: number }[]) =>
    harness({ listErreursAppareil: async () => lignes });

  it('one entry per day, the oldest first, a class without a row at 0, the three others unchanged', async () => {
    const h = erreurs([
      { jour: jour('2026-10-02'), classe: 'iphone', compte: 3 },
      { jour: jour('2026-10-01'), classe: 'iphone', compte: 2 },
      { jour: jour('2026-10-02'), classe: 'ordinateur', compte: 1 },
    ]);
    expect(await runFormationChiffres(h.deps)).toBe(0);
    expect(h.last().erreursParJour).toEqual([
      { jour: '2026-10-01', iphone: 2, android: 0, ordinateur: 0 },
      { jour: '2026-10-02', iphone: 3, android: 0, ordinateur: 1 },
    ]);
    expect(h.last()).toMatchObject({ ouvrent: 4, premiereEtape: 2, module1Fini: 1 });
  });

  it('never one sum: a day of the closed phase stays its own, apart from the days of the opening', async () => {
    const h = erreurs([
      { jour: jour('2026-09-30'), classe: 'android', compte: 7 },
      { jour: jour('2026-10-01'), classe: 'android', compte: 1 },
    ]);
    await runFormationChiffres(h.deps);
    expect(h.last().erreursParJour).toEqual([
      { jour: '2026-09-30', iphone: 0, android: 7, ordinateur: 0 },
      { jour: '2026-10-01', iphone: 0, android: 1, ordinateur: 0 },
    ]);
  });

  it('an empty table prints no day; no reader prints null, never a guess', async () => {
    const vide = erreurs([]);
    await runFormationChiffres(vide.deps);
    expect(vide.last().erreursParJour).toEqual([]);
    const sans = harness();
    await runFormationChiffres(sans.deps);
    expect(sans.last().erreursParJour).toBeNull();
  });

  it('a row of a class outside the three is counted in no class, and alone makes no day', async () => {
    const h = erreurs([
      { jour: jour('2026-10-01'), classe: 'tablette', compte: 9 },
      { jour: jour('2026-10-02'), classe: 'tablette', compte: 4 },
      { jour: jour('2026-10-02'), classe: 'android', compte: 1 },
    ]);
    await runFormationChiffres(h.deps);
    expect(h.last().erreursParJour).toEqual([
      { jour: '2026-10-02', iphone: 0, android: 1, ordinateur: 0 },
    ]);
  });

  it('a failure of its reader is a crash line without its message, as for the three others', async () => {
    const h = harness({
      listErreursAppareil: async () => {
        throw Object.assign(new Error(`relation of ${MARK}m1 absent`), {
          name: 'PrismaClientKnownRequestError',
          code: 'P2021',
        });
      },
    });
    expect(await runFormationChiffres(h.deps)).toBe(2);
    expect(h.last()).toEqual({
      event: 'crashed',
      errorName: 'PrismaClientKnownRequestError',
      errorCode: 'P2021',
    });
    expect(h.lines.join('\n')).not.toMatch(LEAK);
  });
});

describe('the denominator is the opening rule itself, asked for one member', () => {
  const OPENED = new Date('2026-01-02T09:00:00.000Z');
  const TOUS: ReglageOuverture = { etat: 'tous', comptesTest: [], ouverteLe: OPENED };
  const ID = `${MARK}m1`;

  it('no setting row, a closed switch never opened, or closed after an opening: nobody', async () => {
    expect(await permisParLaRegle(null)(ID)).toBe(false);
    const closed: ReglageOuverture = { etat: 'fermee', comptesTest: [], ouverteLe: null };
    expect(await permisParLaRegle(closed)(ID)).toBe(false);
    expect(await permisParLaRegle({ ...closed, ouverteLe: OPENED })(ID)).toBe(false);
  });

  it('in test, an ordinary member stays closed, before and after an opening', async () => {
    const test: ReglageOuverture = { etat: 'test', comptesTest: [`${MARK}test`], ouverteLe: null };
    expect(await permisParLaRegle(test)(ID)).toBe(false);
    expect(await permisParLaRegle({ ...test, ouverteLe: OPENED })(ID)).toBe(false);
  });

  it('in tous, absent facts: permitted, as at the gate (tous is decided before the absent facts)', async () => {
    expect(await permisParLaRegle(TOUS)(ID)).toBe(true);
    expect(await permisParLaRegle({ ...TOUS, ouverteLe: null })(ID)).toBe(true);
  });

  it('wired into the run, it counts the members the rule permits: every admitted member in tous, none when closed', async () => {
    const h = harness({ isPermitted: permisParLaRegle(TOUS) });
    await runFormationChiffres(h.deps);
    expect(h.last()).toMatchObject({ denominateur: 4 });
    const ferme = harness({
      isPermitted: permisParLaRegle({ ...TOUS, etat: 'fermee' }),
    });
    await runFormationChiffres(ferme.deps);
    expect(ferme.last()).toMatchObject({ denominateur: 0 });
  });
});
