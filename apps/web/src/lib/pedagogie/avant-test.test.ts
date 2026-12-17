/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The before-test: read from its row, asked on the module screen, kept as a pre-question, compared at the end. One fake
 * base in memory, the real banks reader and projection, the real action.
 */

type Tentative = {
  userId: string;
  itemId: string;
  notionId: string;
  seriesId: string;
  answeredAt: Date;
  ordre: number;
  reussie: boolean;
  choix: unknown;
};

const etat = vi.hoisted(() => ({
  membre: 'membre-fictif',
  contenus: new Map<string, unknown>(),
  libres: [] as Array<Record<string, unknown>>,
  tentatives: [] as Tentative[],
  video: 'ouverte',
  acces: true,
  images: new Map<string, unknown>(),
}));

vi.mock('@/lib/db', () => {
  const meme = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    a.userId === b.userId && a.questionKey === b.questionKey && a.moment === b.moment;
  return {
    db: {
      formationContenu: {
        findUnique: vi.fn(async ({ where }: any) => {
          const { family, contentKey } = where.family_contentKey;
          const body = etat.contenus.get(`${family}|${contentKey}`);
          return body === undefined ? null : { body, retiredAt: null };
        }),
      },
      formationFreeAnswer: {
        findMany: vi.fn(async ({ where }: any) =>
          etat.libres.filter(
            (r) =>
              r.userId === where.userId &&
              r.moment === where.moment &&
              (where.questionKey.in
                ? where.questionKey.in.includes(r.questionKey)
                : String(r.questionKey).startsWith(where.questionKey.startsWith)),
          ),
        ),
        createMany: vi.fn(async ({ data }: any) => {
          let count = 0;
          for (const d of data) {
            if (etat.libres.some((r) => meme(r, d))) continue;
            etat.libres.push(d);
            count += 1;
          }
          return { count };
        }),
        create: vi.fn(),
        upsert: vi.fn(),
      },
      learningQuizAttempt: {
        groupBy: vi.fn(async () => []),
        // Every filter the code may send is applied, each only when sent: a filter the code drops makes a value fail,
        // never a crash of the fake.
        findFirst: vi.fn(async ({ where }: any) => {
          const notion: string | undefined = where.notionId?.startsWith;
          const sauf: string | undefined = where.NOT?.seriesId?.startsWith;
          const l = etat.tentatives
            .filter(
              (t) =>
                t.userId === where.userId &&
                where.itemId.in.includes(t.itemId) &&
                (notion === undefined || t.notionId.startsWith(notion)) &&
                (sauf === undefined || !t.seriesId.startsWith(sauf)),
            )
            .sort((a, b) => b.answeredAt.getTime() - a.answeredAt.getTime())[0];
          return l ? { seriesId: l.seriesId } : null;
        }),
        findMany: vi.fn(async ({ where }: any) =>
          etat.tentatives
            .filter((t) => t.userId === where.userId && t.seriesId === where.seriesId)
            .sort((a, b) => a.ordre - b.ordre),
        ),
        create: vi.fn(),
        createMany: vi.fn(),
        upsert: vi.fn(),
      },
      learningEvent: { create: vi.fn(), createMany: vi.fn() },
      formationGain: { create: vi.fn(), createMany: vi.fn(), upsert: vi.fn() },
    },
  };
});
vi.mock('@/lib/pedagogie/images-questions', () => ({
  imagesDesQuestions: async () => etat.images,
  posable: () => true,
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: vi.fn() }));
// Only its prefix is read here ; the scheduler behind it is not this test's.
vi.mock('@/lib/pedagogie/revisions', () => ({ PREFIXE_REVISION: 'revision-fictive:' }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: vi.fn(async () => {
    if (!etat.acces) throw new Error('NEXT_NOT_FOUND');
    return { userId: etat.membre };
  }),
}));
vi.mock('@/lib/pedagogie/faits', () => ({
  lireOuEnEst: vi.fn(async () => ({})),
  ouEnEst: vi.fn(() => ({})),
}));
vi.mock('@/lib/pedagogie/vue-parcours', () => ({
  etapesDuModule: vi.fn(() => [{ type: 'video', etat: etat.video }]),
}));

import { db } from '@/lib/db';
import { deposerAvantTestAction } from '@/app/(pedagogie)/formation/avant-test-actions';

import {
  avantTestAPoser,
  cleAvantTest,
  empreinteDAvant,
  lireAvantApres,
  lireAvantTest,
} from './avant-test';
import { MODULES, PUBLIES, type ModuleId } from './parcours';

const M: ModuleId = 'independance-education';
const MEMBRE = etat.membre;
const OU = {} as never;

const item = (n: number, reponse: number | string = 0, module: string = M) => ({
  id: `t-${n}`,
  notionId: `${module}.notion-${n}`,
  enonce: `Enonce fictif ${n}`,
  options: [`Option ${n}a`, `Option ${n}b`, `Option ${n}c`],
  reponse,
  explication: `Explication fictive ${n}`,
  ancre: null,
});
const banque = (items: readonly unknown[], module: string = M) =>
  etat.contenus.set(`banque-tests|${module}`, { items });
const ligneAvantTest = (items: unknown, module: string = M) =>
  etat.contenus.set(`avant-test|${module}`, { items });

beforeEach(() => {
  etat.contenus.clear();
  etat.libres.length = 0;
  etat.tentatives.length = 0;
  etat.video = 'ouverte';
  etat.acces = true;
  etat.images.clear();
  vi.clearAllMocks();
  banque([1, 2, 3, 4, 5].map((n) => item(n)));
  ligneAvantTest(['t-1', 't-2', 't-3', 't-4']);
});

/** What the page hands the browser, then the send the browser makes with it. */
async function repondre(itemId: string, choix: number) {
  const a = await avantTestAPoser(MEMBRE, M, OU);
  const q = a?.questions.find((x) => x.item.id === itemId);
  return deposerAvantTestAction({
    module: M,
    itemId,
    enonceVu: q?.enonceVu ?? 'f'.repeat(64),
    choix,
  });
}

function tenter(
  seriesId: string,
  jour: number,
  lignes: readonly [string, string, boolean][],
  module: string = M,
) {
  lignes.forEach(([itemId, texte, reussie], ordre) =>
    etat.tentatives.push({
      userId: MEMBRE,
      itemId,
      notionId: `${module}.notion-${itemId.slice(2)}`,
      seriesId,
      answeredAt: new Date(Date.UTC(2026, 11, jour, 10, ordre)),
      ordre,
      reussie,
      choix: [texte],
    }),
  );
}

describe('the row of the before-test', () => {
  it('serves the named items of the test, in the order of the row, without answer nor explanation', async () => {
    ligneAvantTest(['t-3', 't-1', 't-2', 't-4']);
    const a = await avantTestAPoser(MEMBRE, M, OU);
    expect(a?.total).toBe(4);
    expect(a?.questions.map((q) => q.item.id)).toEqual(['t-3', 't-1', 't-2', 't-4']);
    for (const q of a!.questions) {
      expect(Object.keys(q.item).sort()).toEqual(['enonce', 'id', 'melange', 'options']);
      expect(q.enonceVu).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(JSON.stringify(a)).not.toMatch(/Explication|reponse/);
  });

  it('no row: no before-test, the page stays as it was', async () => {
    etat.contenus.delete(`avant-test|${M}`);
    expect(await lireAvantTest(M)).toEqual([]);
    expect(await avantTestAPoser(MEMBRE, M, OU)).toBeNull();
  });

  it.each([
    ['empty', []],
    ['seven ids', ['t-1', 't-2', 't-3', 't-4', 't-5', 't-1b', 't-2b']],
    ['an id twice', ['t-1', 't-1']],
    ['not an id', [42]],
  ])('a malformed row (%s): no before-test', async (_, ids) => {
    ligneAvantTest(ids);
    expect(await lireAvantTest(M)).toEqual([]);
  });

  it('one id the test does not serve: no before-test at all', async () => {
    ligneAvantTest(['t-1', 't-9']);
    expect(await lireAvantTest(M)).toEqual([]);
    banque([item(1), { ...item(6), options: ['Seule option'] }]);
    ligneAvantTest(['t-1', 't-6']);
    expect(await lireAvantTest(M)).toEqual([]);
    expect(await avantTestAPoser(MEMBRE, M, OU)).toBeNull();
  });

  it.each([
    ['two ranks', [0, 1]],
    ['a rank and a text', [0, 'Option 2b']],
  ])(
    'a question with several right answers (%s) can never be right before: no before-test at all',
    async (_, reponse) => {
      banque([item(1), item(2, reponse as never), item(3)]);
      ligneAvantTest(['t-1', 't-2', 't-3']);
      expect(await lireAvantTest(M)).toEqual([]);
      expect(await avantTestAPoser(MEMBRE, M, OU)).toBeNull();
    },
  );

  it('a question whose answer is one value in a list: kept', async () => {
    banque([item(1), item(2, [1] as never)]);
    ligneAvantTest(['t-1', 't-2']);
    expect((await lireAvantTest(M)).map((i) => i.id)).toEqual(['t-1', 't-2']);
  });

  it('an id whose key the contract cannot hold: no before-test', async () => {
    banque([item(1), { ...item(2), id: 'T 2' }]);
    ligneAvantTest(['t-1', 'T 2']);
    expect(await lireAvantTest(M)).toEqual([]);
  });

  it('a module not published: no before-test, nothing read', async () => {
    const autre = MODULES.find((m) => !PUBLIES.includes(m))!;
    banque(
      [1, 2].map((n) => item(n, 0, autre)),
      autre,
    );
    ligneAvantTest(['t-1', 't-2'], autre);
    expect(await lireAvantTest(autre)).toEqual([]);
    expect(db.formationContenu.findUnique).not.toHaveBeenCalled();
  });
});

describe('the module screen (avantTestAPoser)', () => {
  it('asks from the first question, each numbered among all', async () => {
    const a = await avantTestAPoser(MEMBRE, M, OU);
    expect(a?.questions.map((q) => [q.item.id, q.n])).toEqual([
      ['t-1', 1],
      ['t-2', 2],
      ['t-3', 3],
      ['t-4', 4],
    ]);
  });

  it('one choice of four given: he resumes at the first question without a choice', async () => {
    expect(await repondre('t-1', 1)).toEqual({ ok: true });
    const a = await avantTestAPoser(MEMBRE, M, OU);
    expect(a?.total).toBe(4);
    expect(a?.questions.map((q) => [q.item.id, q.n])).toEqual([
      ['t-2', 2],
      ['t-3', 3],
      ['t-4', 4],
    ]);
  });

  it('four choices given: no block any more', async () => {
    for (const id of ['t-1', 't-2', 't-3', 't-4'])
      expect(await repondre(id, 0)).toEqual({ ok: true });
    expect(await avantTestAPoser(MEMBRE, M, OU)).toBeNull();
  });

  it.each(['faite', 'fermee'])('the video step %s: no block', async (video) => {
    etat.video = video;
    expect(await avantTestAPoser(MEMBRE, M, OU)).toBeNull();
  });
});

describe('deposerAvantTestAction', () => {
  it('keeps the text of the option touched and the statement seen, moment pre, under its key, and nothing else', async () => {
    expect(await repondre('t-1', 2)).toEqual({ ok: true });
    expect(cleAvantTest(M, 't-1')).toBe(`${M}.avant-test-t-1`);
    expect(etat.libres).toEqual([
      {
        userId: MEMBRE,
        questionKey: `${M}.avant-test-t-1`,
        moment: 'pre',
        questionText: 'Enonce fictif 1',
        answerText: 'Option 1c',
      },
    ]);
  });

  it('never writes an attempt, an event nor a gain, right or wrong', async () => {
    expect(await repondre('t-1', 0)).toEqual({ ok: true });
    expect(await repondre('t-2', 1)).toEqual({ ok: true });
    for (const ecrit of [
      db.learningQuizAttempt.create,
      db.learningQuizAttempt.createMany,
      db.learningQuizAttempt.upsert,
      db.learningEvent.create,
      db.learningEvent.createMany,
      (db as any).formationGain.create,
      (db as any).formationGain.createMany,
      (db as any).formationGain.upsert,
    ])
      expect(ecrit).not.toHaveBeenCalled();
  });

  it('a second choice on the same question is refused, the first holds', async () => {
    const a = await avantTestAPoser(MEMBRE, M, OU);
    const q = a!.questions[0]!;
    const envoi = { module: M, itemId: q.item.id, enonceVu: q.enonceVu };
    expect(await deposerAvantTestAction({ ...envoi, choix: 0 })).toEqual({ ok: true });
    expect(await deposerAvantTestAction({ ...envoi, choix: 1 })).toEqual({
      ok: false,
      error: 'already_answered',
    });
    expect(etat.libres.map((r) => r.answerText)).toEqual(['Option 1a']);
  });

  it.each([3, -1, 1.5, 'Option 1a'])(
    'a choice that is not an option (%s): refused, nothing written',
    async (choix) => {
      const a = await avantTestAPoser(MEMBRE, M, OU);
      const q = a!.questions[0]!;
      expect(
        await deposerAvantTestAction({ module: M, itemId: 't-1', enonceVu: q.enonceVu, choix }),
      ).toEqual({ ok: false, error: 'invalid_input' });
      expect(etat.libres).toEqual([]);
    },
  );

  it('a before-test the page would not show (one image it cannot do without): refused, nothing written', async () => {
    etat.images.set('capture-fictive', { fictive: true });
    banque([{ ...item(1), image: 'capture-fictive' }, ...[2, 3, 4, 5].map((n) => item(n))]);
    // The witness: the module screen asks no before-test for this row.
    expect(await avantTestAPoser(MEMBRE, M, OU)).toBeNull();
    const envoi = {
      module: M,
      itemId: 't-2',
      enonceVu: empreinteDAvant('Enonce fictif 2'),
      choix: 0,
    };
    expect(envoi.enonceVu).toMatch(/^[0-9a-f]{64}$/);
    expect(await deposerAvantTestAction(envoi)).toEqual({ ok: false, error: 'unknown_item' });
    expect(etat.libres).toEqual([]);
  });

  it('an item of the test outside the before-test: unknown_item', async () => {
    expect(await repondre('t-5', 0)).toEqual({ ok: false, error: 'unknown_item' });
    expect(etat.libres).toEqual([]);
  });

  it('a statement that changed since its display: content_changed', async () => {
    expect(
      await deposerAvantTestAction({
        module: M,
        itemId: 't-1',
        enonceVu: '0'.repeat(64),
        choix: 0,
      }),
    ).toEqual({ ok: false, error: 'content_changed' });
    expect(etat.libres).toEqual([]);
  });

  it.each(['faite', 'fermee'])('the video step %s: step_closed, nothing written', async (video) => {
    const a = await avantTestAPoser(MEMBRE, M, OU);
    etat.video = video;
    const q = a!.questions[0]!;
    expect(
      await deposerAvantTestAction({ module: M, itemId: 't-1', enonceVu: q.enonceVu, choix: 0 }),
    ).toEqual({ ok: false, error: 'step_closed' });
    expect(etat.libres).toEqual([]);
  });

  it('a member without access: the gate first, nothing read, nothing written', async () => {
    etat.acces = false;
    await expect(
      deposerAvantTestAction({ module: M, itemId: 't-1', enonceVu: 'a'.repeat(64), choix: 0 }),
    ).rejects.toThrow();
    expect(db.formationContenu.findUnique).not.toHaveBeenCalled();
    expect(db.formationFreeAnswer.createMany).not.toHaveBeenCalled();
  });

  it('a userId sent by the browser: refused', async () => {
    expect(
      await deposerAvantTestAction({
        module: M,
        itemId: 't-1',
        enonceVu: 'a'.repeat(64),
        choix: 0,
        userId: 'autre',
      }),
    ).toEqual({ ok: false, error: 'invalid_input' });
  });
});

describe('the end of the module (lireAvantApres)', () => {
  const COMPLET: [string, string, boolean][] = [
    ['t-1', 'Option 1b', false],
    ['t-2', 'Option 2a', true],
    ['t-3', 'Option 3a', true],
    ['t-4', 'Option 4c', false],
    ['t-5', 'Option 5a', true],
  ];

  it('no choice before: no block', async () => {
    tenter('serie-1', 10, COMPLET);
    expect(await lireAvantApres(MEMBRE, M)).toEqual([]);
  });

  it('choices before but no test tried: no block', async () => {
    await repondre('t-1', 0);
    expect(await lireAvantApres(MEMBRE, M)).toEqual([]);
  });

  it('two choices before of four: two lines, before judged on the bank served, after as the test kept it', async () => {
    await repondre('t-1', 0);
    await repondre('t-3', 1);
    tenter('serie-1', 10, COMPLET);
    expect(await lireAvantApres(MEMBRE, M)).toEqual([
      {
        itemId: 't-1',
        enonce: 'Enonce fictif 1',
        avant: 'Option 1a',
        avantJuste: true,
        apres: 'Option 1b',
        apresJuste: false,
      },
      {
        itemId: 't-3',
        enonce: 'Enonce fictif 3',
        avant: 'Option 3b',
        avantJuste: false,
        apres: 'Option 3a',
        apresJuste: true,
      },
    ]);
  });

  it('his last series of the test decides the after', async () => {
    await repondre('t-2', 2);
    tenter('serie-1', 10, COMPLET);
    tenter('serie-2', 12, [['t-2', 'Option 2c', false]]);
    expect((await lireAvantApres(MEMBRE, M)).map((l) => [l.apres, l.apresJuste])).toEqual([
      ['Option 2c', false],
    ]);
  });

  it('a review series more recent than the test never counts as the after', async () => {
    await repondre('t-2', 2);
    tenter('serie-1', 10, COMPLET);
    tenter('revision-fictive:1', 12, [['t-2', 'Option 2c', false]]);
    expect((await lireAvantApres(MEMBRE, M)).map((l) => [l.itemId, l.apres, l.apresJuste])).toEqual(
      [['t-2', 'Option 2a', true]],
    );
  });

  it('a series of another module on the same item id never counts as the after', async () => {
    await repondre('t-2', 2);
    tenter('serie-1', 10, COMPLET);
    tenter('serie-autre', 12, [['t-2', 'Option 2c', false]], 'autre-module-fictif');
    expect((await lireAvantApres(MEMBRE, M)).map((l) => [l.itemId, l.apres, l.apresJuste])).toEqual(
      [['t-2', 'Option 2a', true]],
    );
  });

  it('a question withdrawn from the bank between the before and the after: no line for it', async () => {
    await repondre('t-1', 0);
    await repondre('t-2', 0);
    tenter('serie-1', 10, COMPLET);
    banque([1, 3, 4, 5].map((n) => item(n)));
    expect((await lireAvantApres(MEMBRE, M)).map((l) => l.itemId)).toEqual(['t-1']);
  });

  it('his choice kept cleaned (a trailing space, a decomposed accent) is judged against the options cleaned the same way', async () => {
    const accent = 'Re' + String.fromCharCode(0x301) + 'ponse fictive';
    banque([
      { ...item(1), options: ['Option 1a ', 'Option 1b', 'Option 1c'] },
      { ...item(2), options: [accent, 'Option 2b', 'Option 2c'] },
      ...[3, 4, 5].map((n) => item(n)),
    ]);
    expect(await repondre('t-1', 0)).toEqual({ ok: true });
    expect(await repondre('t-2', 0)).toEqual({ ok: true });
    // The witness: what is kept is the cleaned text, never the raw option.
    expect(etat.libres.map((r) => r.answerText)).toEqual(['Option 1a', accent.normalize('NFC')]);
    tenter('serie-1', 10, [
      ['t-1', 'Option 1a', true],
      ['t-2', accent, true],
    ]);
    expect((await lireAvantApres(MEMBRE, M)).map((l) => [l.itemId, l.avantJuste])).toEqual([
      ['t-1', true],
      ['t-2', true],
    ]);
  });

  it('right or not is read in the bank served at display, never kept', async () => {
    await repondre('t-1', 0);
    tenter('serie-1', 10, COMPLET);
    expect((await lireAvantApres(MEMBRE, M))[0]?.avantJuste).toBe(true);
    banque([item(1, 1), ...[2, 3, 4, 5].map((n) => item(n))]);
    expect((await lireAvantApres(MEMBRE, M))[0]?.avantJuste).toBe(false);
    banque([item(1, 'Option 1a'), ...[2, 3, 4, 5].map((n) => item(n))]);
    expect((await lireAvantApres(MEMBRE, M))[0]?.avantJuste).toBe(true);
    expect(Object.keys(etat.libres[0]!).sort()).toEqual([
      'answerText',
      'moment',
      'questionKey',
      'questionText',
      'userId',
    ]);
  });
});
