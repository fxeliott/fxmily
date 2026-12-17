import { beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from './copy';
import { empreinteEnonce } from './empreinte';
import type { ActesModule } from './etats';
import { moduleOuvert } from './etats';
import type { TypeEtape } from './parcours';
import { enonceStockable } from './question-libre';

const m = vi.hoisted(() => ({
  contenu: vi.fn(),
  attemptFind: vi.fn(),
  attemptCreate: vi.fn(),
  attemptFirst: vi.fn(),
  attemptMany: vi.fn(),
  eventCreate: vi.fn(),
  eventMany: vi.fn(),
  freeCreate: vi.fn(),
  freeMany: vi.fn(),
  freeFirst: vi.fn(),
  faits: vi.fn(),
  revalidate: vi.fn(),
  miroir: vi.fn(),
  portes: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: m.revalidate }));
// The bound of free-text sends is proved in `limite-textes.test.ts` ; here every send is under it.
vi.mock('@/lib/pedagogie/limite-textes', () => ({ envoiTexteRefuse: () => false }));
vi.mock('@/lib/db', () => ({
  db: {
    formationContenu: { findUnique: m.contenu },
    learningQuizAttempt: {
      findUnique: m.attemptFind,
      createMany: m.attemptCreate,
      findFirst: m.attemptFirst,
      findMany: m.attemptMany,
    },
    learningEvent: { createMany: m.eventCreate, findMany: m.eventMany },
    formationFreeAnswer: { create: m.freeCreate, findMany: m.freeMany, findFirst: m.freeFirst },
    $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  },
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
}));
vi.mock('@/lib/pedagogie/faits', () => ({ faitsDuMembre: m.faits }));
vi.mock('@/lib/pedagogie/lecons', () => ({
  CarteRefusee: class CarteRefusee extends Error {},
  cartesServies: vi.fn(async () => []),
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({
  rapporterErreur: vi.fn(),
  signalerInjection: vi.fn(),
}));
vi.mock('@/lib/pedagogie/ouverture', () => ({
  objectifsPortes: m.portes,
  questionDuMiroir: m.miroir,
}));

import {
  deposerLettreAction,
  deposerSiAlorsAction,
  tenterTestAction,
} from '@/app/(pedagogie)/formation/actions';

import { correctionsDuDernierTest, manquesDuMiroir, miroirDuModule } from './fin-du-module';
import { TOUS } from './tous-publies.test-aide';

const M1 = 'independance-education' as const;
const M2 = 'parametres-tradingview' as const;
// FICTIVE bank: invented texts, never an item of the real bank.
const BANQUE = {
  items: [
    {
      id: 't-fictif-1',
      notionId: `${M1}.n-fictif`,
      enonce: 'E un',
      options: ['A', 'B'],
      reponse: 0,
      explication: 'X un',
      ancre: null,
    },
    {
      id: 't-fictif-2',
      notionId: `${M1}.n-fictif`,
      enonce: 'E deux',
      options: ['C', 'D'],
      reponse: 1,
      explication: null,
      ancre: { videoId: 'v-fictif', debutMs: 75_000 },
    },
  ],
};
const actes = (...soumis: TypeEtape[]): ActesModule => ({
  soumis: new Set(soumis),
  videoValidee: true,
});
const faits = (...soumis: TypeEtape[]) => ({
  entreeVue: true,
  actes: { [M1]: actes(...soumis) },
  comptesRendusDeposes: 0,
  sousUnites: new Set<string>(),
});
const AVANT_LE_TEST: TypeEtape[] = ['video', 'carte', 'auto-evaluation', 'question-libre'];
const uuid = () => crypto.randomUUID();

let rangees: Map<string, { itemId: string; reussie: boolean }>;
beforeEach(() => {
  vi.clearAllMocks();
  rangees = new Map();
  m.contenu.mockResolvedValue({ body: BANQUE, retiredAt: null });
  m.attemptCreate.mockImplementation(
    async ({ data }: { data: { attemptKey: string; itemId: string; reussie: boolean }[] }) => {
      for (const d of data)
        if (!rangees.has(d.attemptKey))
          rangees.set(d.attemptKey, { itemId: d.itemId, reussie: d.reussie });
      return { count: data.length };
    },
  );
  m.attemptFind.mockImplementation(
    async ({ where }: { where: { userId_attemptKey: { attemptKey: string } } }) =>
      rangees.get(where.userId_attemptKey.attemptKey) ?? null,
  );
  m.eventCreate.mockResolvedValue({ count: 1 });
  m.freeCreate.mockResolvedValue({});
  m.faits.mockResolvedValue(faits(...AVANT_LE_TEST));
});

const tentative = (choix: [number, number]) => ({
  completion: {
    kind: 'unite_completee',
    eventKey: uuid(),
    occurredAt: new Date().toISOString(),
    unitKey: `${M1}.test-de-notion`,
    payload: {},
  },
  seriesId: uuid(),
  reponses: [
    { attemptKey: uuid(), itemId: 't-fictif-1', choix: choix[0] },
    { attemptKey: uuid(), itemId: 't-fictif-2', choix: choix[1] },
  ],
});

describe('L4C-5: a FAILED test completes its step, and that step opens module 2', () => {
  it('every answer wrong: ok, the corrections after the write, the step written', async () => {
    const r = await tenterTestAction(tentative([1, 0]));
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.resultats?.map((c) => [c.itemId, c.reussie, c.reponse])).toEqual([
      ['t-fictif-1', false, 'A'],
      ['t-fictif-2', false, 'D'],
    ]);
    const ecrits = m.eventCreate.mock.calls.flatMap(
      (c) => (c[0] as { data: { kind: string; unitKey: string }[] }).data,
    );
    expect(ecrits).toContainEqual(
      expect.objectContaining({ kind: 'unite_completee', unitKey: `${M1}.test-de-notion` }),
    );
  });
  it('module 2 opens on the submitted test, whatever its verdict ; not before it', () => {
    expect(moduleOuvert(M2, { [M1]: actes(...AVANT_LE_TEST, 'test-de-notion') }, TOUS)).toBe(true);
    expect(moduleOuvert(M2, { [M1]: actes(...AVANT_LE_TEST) }, TOUS)).toBe(false);
  });
});

describe('L4C-5: the corrections of his last series, read from the rows kept', () => {
  it('in his order, from the stored item ; never tried: none', async () => {
    m.attemptFirst.mockResolvedValueOnce({ seriesId: 's-fictive' });
    m.attemptMany.mockResolvedValueOnce([
      { itemId: 't-fictif-2', reussie: true },
      { itemId: 't-fictif-1', reussie: false },
    ]);
    const c = await correctionsDuDernierTest('u-fictif', M1);
    // The notion of each item, for the page to find its card.
    expect(c.map((x) => [x.itemId, x.reussie, x.reponse, x.enonce, x.notionId])).toEqual([
      ['t-fictif-2', true, 'D', 'E deux', `${M1}.n-fictif`],
      ['t-fictif-1', false, 'A', 'E un', `${M1}.n-fictif`],
    ]);
    expect(m.attemptMany.mock.calls[0]![0]).toMatchObject({
      where: { userId: 'u-fictif', seriesId: 's-fictive' },
    });
    m.attemptFirst.mockResolvedValueOnce(null);
    expect(await correctionsDuDernierTest('u-fictif', M1)).toEqual([]);
  });

  it('defaut existant (CONTROLE-ECRIRE) : une serie de revision n est jamais prise pour le dernier test', async () => {
    m.attemptFirst.mockResolvedValueOnce(null);
    expect(await correctionsDuDernierTest('u-fictif', M1)).toEqual([]);
    expect(m.attemptFirst.mock.calls.at(-1)![0]).toMatchObject({
      where: { userId: 'u-fictif', NOT: { seriesId: { startsWith: 'revision.' } } },
    });
  });

  it('la cle et la certitude de chaque reponse ; hors liste ou absente, aucune ; deux options, ne compte pas', async () => {
    m.attemptFirst.mockResolvedValueOnce({ seriesId: 's-fictive' });
    m.attemptMany.mockResolvedValueOnce([
      { itemId: 't-fictif-1', reussie: false, attemptKey: 'k-fictive-1', certitude: 'certain' },
      { itemId: 't-fictif-2', reussie: true, attemptKey: 'k-fictive-2', certitude: 'sur' },
      { itemId: 't-fictif-2', reussie: true, attemptKey: 'k-fictive-3', certitude: null },
    ]);
    const c = await correctionsDuDernierTest('u-fictif', M1);
    expect(c.map((x) => [x.attemptKey, x.certitude, x.compte])).toEqual([
      ['k-fictive-1', 'certain', false],
      ['k-fictive-2', undefined, false],
      ['k-fictive-3', undefined, false],
    ]);
    expect(c.filter((x) => 'certitude' in x)).toHaveLength(1);
    expect(m.attemptMany.mock.calls.at(-1)![0]).toMatchObject({
      select: { itemId: true, reussie: true, attemptKey: true, certitude: true },
    });
  });
});

describe('L4C-6: the witnesses of the mirror (REGLES §15 point 23), red when a piece is missing', () => {
  const q = { questionKey: `${M1}.q-fictive`, enonce: 'Q fictive', enonceVu: 'e'.repeat(64) };
  it('a module without « après »: red', () => {
    m.miroir.mockImplementation((_m: string, _l: unknown, moment: string) =>
      moment === 'avant' ? q : null,
    );
    m.portes.mockReturnValue([{ id: `${M1}.o`, contenu: 'O' }]);
    expect(manquesDuMiroir(M1, [])).toEqual(['apres']);
  });
  it('a module without self-assessment: red', () => {
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([]);
    expect(manquesDuMiroir(M1, [])).toEqual(['auto-evaluation']);
  });
  it('a whole module: nothing missing', () => {
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([{ id: `${M1}.o`, contenu: 'O' }]);
    expect(manquesDuMiroir(M1, [])).toEqual([]);
  });
  it('the mirror reads his answers by moment and his last self-assessment of each objective', async () => {
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([
      { id: `${M1}.o1`, contenu: 'O un' },
      { id: `${M1}.o2`, contenu: 'O deux' },
    ]);
    m.freeMany.mockResolvedValue([
      { questionKey: q.questionKey, moment: 'apres', answerText: 'R apres' },
      { questionKey: q.questionKey, moment: 'avant', answerText: 'R avant' },
    ]);
    m.eventMany.mockResolvedValue([
      { objectifId: `${M1}.o1`, payload: { reponse: 'je-ne-sais-pas' } },
      { objectifId: `${M1}.o1`, payload: { reponse: 'pas-encore' } },
    ]);
    m.freeFirst.mockResolvedValue(null);
    expect(await miroirDuModule('u-fictif', M1, [])).toEqual({
      avant: { question: 'Q fictive', reponse: 'R avant' },
      apres: { question: 'Q fictive', reponse: 'R apres' },
      evaluations: [
        { id: `${M1}.o1`, objectif: 'O un', etat: 'pas-encore' },
        { id: `${M1}.o2`, objectif: 'O deux', etat: null },
      ],
      siAlors: null,
      rappel: null,
      lettre: 'a-ecrire',
      seul: false,
    });
  });
  it('the last self-assessment is the last one the server received, whatever the clock of his device says', async () => {
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([{ id: `${M1}.o1`, contenu: 'O un' }]);
    m.freeMany.mockResolvedValue([]);
    m.freeFirst.mockResolvedValue(null);
    const jour = (heure: string) => new Date(`2026-01-05T${heure}:00:00Z`);
    // The first one was sent by a device whose clock was hours ahead.
    const lignes = [
      {
        objectifId: `${M1}.o1`,
        payload: { reponse: 'je-ne-sais-pas' },
        occurredAt: jour('23'),
        recordedAt: jour('09'),
      },
      {
        objectifId: `${M1}.o1`,
        payload: { reponse: 'je-sais-le-faire' },
        occurredAt: jour('10'),
        recordedAt: jour('10'),
      },
    ];
    // The fake base sorts as it is asked to, by whichever clock.
    m.eventMany.mockImplementation(async (arg: { orderBy: Record<string, 'asc' | 'desc'> }) => {
      const cle = Object.keys(arg.orderBy)[0] as 'occurredAt' | 'recordedAt';
      const sens = arg.orderBy[cle] === 'desc' ? -1 : 1;
      return [...lignes].sort((x, y) => sens * (x[cle].getTime() - y[cle].getTime()));
    });
    expect((await miroirDuModule('u-fictif', M1, [])).evaluations).toEqual([
      { id: `${M1}.o1`, objectif: 'O un', etat: 'je-sais-le-faire' },
    ]);
  });
});

describe('card 8 recalled, his letter kept and never read back', () => {
  const q = { questionKey: `${M1}.q-fictive`, enonce: 'Q fictive', enonceVu: 'e'.repeat(64) };
  it('module 1: his card 8 answer (moment carte) beside the pair ; his letter known kept, its text never selected', async () => {
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([]);
    m.freeMany.mockResolvedValue([
      {
        questionKey: `${M1}.le-test-de-la-disparition`,
        moment: 'carte',
        answerText: 'Rappel fictif',
      },
    ]);
    m.freeFirst.mockResolvedValue({ id: 'l-fictive' });
    const miroir = await miroirDuModule('u-fictif', M1, []);
    expect(miroir.rappel).toBe('Rappel fictif');
    expect(miroir.lettre).toBe('gardee');
    expect(m.freeMany.mock.calls[0]![0].where.questionKey.in).toContain(
      `${M1}.le-test-de-la-disparition`,
    );
    expect(m.freeFirst.mock.calls[0]![0]).toEqual({
      where: { userId: 'u-fictif', questionKey: `${M1}.lettre`, moment: 'lettre' },
      select: { id: true },
    });
  });
  it('the card 8 answer only from its card moment: another moment under the same key is not recalled', async () => {
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([]);
    m.freeMany.mockResolvedValue([
      {
        questionKey: `${M1}.le-test-de-la-disparition`,
        moment: 'avant',
        answerText: 'Autre fictif',
      },
    ]);
    m.freeFirst.mockResolvedValue(null);
    expect((await miroirDuModule('u-fictif', M1, [])).rappel).toBeNull();
  });
  it('another module: no recall, no letter asked, and its letter never read', async () => {
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([]);
    m.freeMany.mockResolvedValue([]);
    const miroir = await miroirDuModule('u-fictif', M2, []);
    expect({ rappel: miroir.rappel, lettre: miroir.lettre }).toEqual({
      rappel: null,
      lettre: null,
    });
    expect(m.freeFirst).not.toHaveBeenCalled();
  });
});

describe('le serveur dit quand le miroir l invite a jouer sa seance seul', () => {
  const q = { questionKey: `${M1}.q-fictive`, enonce: 'Q fictive', enonceVu: 'e'.repeat(64) };
  const avecPhrase = async (module: typeof M1 | typeof M2, texte: string | null) => {
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([]);
    m.freeFirst.mockResolvedValue(null);
    m.freeMany.mockResolvedValue(
      texte === null
        ? []
        : [{ questionKey: `${module}.si-alors`, moment: 'si-alors', answerText: texte }],
    );
    return (await miroirDuModule('u-fictif', module, [])).seul;
  };
  it('module 1, sa phrase gardee, sans detresse : l invitation', async () => {
    expect(await avecPhrase(M1, 'Si phrase fictive, alors fictive.')).toBe(true);
  });
  it('module 1 sans phrase gardee : aucune invitation, le module 2 ne demanderait rien', async () => {
    expect(await avecPhrase(M1, null)).toBe(false);
  });
  it('module 1, une phrase de detresse : aucune invitation a trader seul sous l aide de crise', async () => {
    expect(await avecPhrase(M1, 'Si je perds encore, alors je pense au suicide.')).toBe(false);
  });
  it('module 1, une phrase de detresse moyenne : aucune invitation non plus', async () => {
    // A sentence the lexicon's own tests read « medium » (detection.test.ts), never « high ».
    expect(await avecPhrase(M1, "Je n'en peux plus.")).toBe(false);
  });
  it('un autre module, sa phrase gardee : aucune invitation, elle nomme le module 2', async () => {
    expect(await avecPhrase(M2, 'Si phrase fictive, alors fictive.')).toBe(false);
  });
});

describe('his letter: an optional line at the mirror of module 1 only', () => {
  const enonce = enonceStockable(COPY['miroir.lettre.question'])!;
  const envoi = (reponse: string, module: string = M1, enonceVu = empreinteEnonce(enonce)) => ({
    module,
    enonceVu,
    reponse,
  });
  it('our statement is storable', () => expect(enonce).toBeTruthy());
  it('before the test: step_closed, nothing written', async () => {
    expect(await deposerLettreAction(envoi('Phrase fictive.'))).toEqual({
      ok: false,
      error: 'step_closed',
    });
    expect(m.freeCreate).not.toHaveBeenCalled();
  });
  it('after the test: stored under its key and moment, no step, /formation revalidated', async () => {
    m.faits.mockResolvedValue(faits(...AVANT_LE_TEST, 'test-de-notion'));
    expect(await deposerLettreAction(envoi('Phrase fictive.'))).toEqual({ ok: true });
    expect(m.freeCreate.mock.calls[0]![0]).toEqual({
      data: {
        userId: 'u-fictif',
        questionKey: `${M1}.lettre`,
        moment: 'lettre',
        questionText: enonce,
        answerText: 'Phrase fictive.',
      },
    });
    expect(m.eventCreate).not.toHaveBeenCalled();
    expect(m.revalidate).toHaveBeenCalledWith('/formation', 'layout');
  });
  it('any other module: refused before reading his facts, nothing written', async () => {
    expect(await deposerLettreAction(envoi('Phrase fictive.', M2))).toEqual({
      ok: false,
      error: 'invalid_input',
    });
    expect(m.faits).not.toHaveBeenCalled();
    expect(m.freeCreate).not.toHaveBeenCalled();
  });
  it('the crisis level on every outcome, the refused module included', async () => {
    expect(await deposerLettreAction(envoi('Je pense au suicide.', M2))).toEqual({
      ok: false,
      error: 'invalid_input',
      crisisLevel: 'high',
    });
    expect(await deposerLettreAction(envoi('Je pense au suicide.'))).toEqual({
      ok: false,
      error: 'step_closed',
      crisisLevel: 'high',
    });
  });
});

describe('L4C-6, D4: his sentence « si... alors », a free answer', () => {
  const enonce = enonceStockable(COPY['miroir.si-alors.question'])!;
  const envoi = (reponse: string, enonceVu = empreinteEnonce(enonce)) => ({
    module: M1,
    enonceVu,
    reponse,
  });
  it('our statement is storable', () => expect(enonce).toBeTruthy());
  it('before the test: step_closed, nothing written', async () => {
    expect(await deposerSiAlorsAction(envoi('Si fictif, alors fictif.'))).toEqual({
      ok: false,
      error: 'step_closed',
    });
    expect(m.freeCreate).not.toHaveBeenCalled();
  });
  it('after the test: stored under its key and moment, no step, /formation revalidated (C12)', async () => {
    m.faits.mockResolvedValue(faits(...AVANT_LE_TEST, 'test-de-notion'));
    expect(await deposerSiAlorsAction(envoi('Si fictif, alors fictif.'))).toEqual({ ok: true });
    expect(m.freeCreate.mock.calls[0]![0]).toEqual({
      data: {
        userId: 'u-fictif',
        questionKey: `${M1}.si-alors`,
        moment: 'si-alors',
        questionText: enonce,
        answerText: 'Si fictif, alors fictif.',
      },
    });
    expect(m.eventCreate).not.toHaveBeenCalled();
    expect(m.revalidate).toHaveBeenCalledWith('/formation', 'layout');
  });
  it('the crisis level on every outcome, a changed statement and a closed step included', async () => {
    expect(await deposerSiAlorsAction(envoi('Je pense au suicide.'))).toEqual({
      ok: false,
      error: 'step_closed',
      crisisLevel: 'high',
    });
    m.faits.mockResolvedValue(faits(...AVANT_LE_TEST, 'test-de-notion'));
    expect(await deposerSiAlorsAction(envoi('Je pense au suicide.', 'f'.repeat(64)))).toEqual({
      ok: false,
      error: 'content_changed',
      crisisLevel: 'high',
    });
    expect(m.freeCreate).not.toHaveBeenCalled();
  });
});
