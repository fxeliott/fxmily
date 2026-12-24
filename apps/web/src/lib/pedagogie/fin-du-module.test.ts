import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { COPY } from './copy';
import { niveauAlerte } from './detection';
import { empreinteEnonce } from './empreinte';
import type { ActesModule } from './etats';
import { moduleOuvert } from './etats';
import { ORDRE, type ModuleId, type TypeEtape } from './parcours';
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
  exAnte: vi.fn(),
  faits: vi.fn(),
  revalidate: vi.fn(),
  miroir: vi.fn(),
  portes: vi.fn(),
  /** A chain of its own for the day a sixth module opens ; null, the real one. */
  chaine: { ids: null as null | readonly string[] },
  /** Whether the privacy page says the distress filter reads his texts again. */
  annoncee: { oui: false },
}));
vi.mock('@/lib/legal/preavis-formation', async (original) => ({
  ...(await original<typeof import('@/lib/legal/preavis-formation')>()),
  relectureAnnoncee: () => m.annoncee.oui,
}));
vi.mock('server-only', () => ({}));
vi.mock('./parcours', async (original) => {
  const vrai = await original<typeof import('./parcours')>();
  return {
    ...vrai,
    chaineOuverte: () =>
      m.chaine.ids
        ? vrai.PARCOURS.filter((x) => m.chaine.ids!.includes(x.id))
        : vrai.chaineOuverte(),
  };
});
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
    trainingExAnte: { findUnique: m.exAnte },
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

import {
  correctionsDuDernierTest,
  manquesDuMiroir,
  miroirDuModule,
  RAPPEL_DU_MIROIR,
} from './fin-du-module';
import { TOUS } from './tous-publies.test-aide';

const M1 = 'independance-education' as const;
const M2 = 'parametres-tradingview' as const;
const M3 = 'prop-firms' as const;
const M4 = 'comprehension-de-marche' as const;
const M5 = 'analyse-technique-et-gestion' as const;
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

  it('ses options et le rang de sa reponse, lu par son texte ; reformulee, plusieurs, ou d avant la colonne : aucun rang', async () => {
    m.attemptFirst.mockResolvedValueOnce({ seriesId: 's-fictive' });
    m.attemptMany.mockResolvedValueOnce([
      { itemId: 't-fictif-1', reussie: false, choix: ['B'] },
      { itemId: 't-fictif-1', reussie: false, choix: ['Une option retiree'] },
      { itemId: 't-fictif-1', reussie: false, choix: ['A', 'B'] },
      { itemId: 't-fictif-1', reussie: false, choix: null },
    ]);
    const c = await correctionsDuDernierTest('u-fictif', M1);
    expect(c.map((x) => x.choix)).toEqual([1, undefined, undefined, undefined]);
    expect(c.every((x) => x.options?.join() === 'A,B')).toBe(true);
    expect(m.attemptMany.mock.calls.at(-1)![0]).toMatchObject({ select: { choix: true } });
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
      lettreRendue: null,
      palier: null,
      seul: false,
      niveau: null,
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

describe('card 8 recalled, his letter kept and never shown', () => {
  const q = { questionKey: `${M1}.q-fictive`, enonce: 'Q fictive', enonceVu: 'e'.repeat(64) };
  it('module 1: his card 8 answer (moment carte) beside the pair ; his letter known kept, its text not selected before the page says it', async () => {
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
      select: { id: true, answerText: false },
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

describe('what module 1 promised to give back: his letter where the formation ends, card 8 at each level', () => {
  const CARTE_8 = `${M1}.le-test-de-la-disparition`;
  const LIEN = 'https://www.tradingview.com/x/fictif/';
  /** 23:30 UTC is already the next day in Paris. */
  const LE = new Date('2026-12-22T23:30:00Z');
  const du = (n: number) => `Module ${n}${COPY['meta.separateur']}23 décembre 2026`;
  const rang = (questionKey: string, moment: string, answerText: string) => ({
    questionKey,
    moment,
    questionText: `Question de ${moment} fictive ?`,
    answerText,
    createdAt: LE,
  });
  const CARTE = rang(CARTE_8, 'carte', 'Mots fictifs du module 1.');
  const REPLAY = rang(`${M2}.mon-premier-replay`, 'carte', 'Attente fictive du replay.');
  const LETTRE = rang(`${M1}.lettre`, 'lettre', 'Lettre fictive\nen deux lignes.');
  /** The fake base answers only the keys it is asked, as the real one does. */
  const base = (...lignes: ReturnType<typeof rang>[]) =>
    m.freeMany.mockImplementation(
      async ({ where }: { where: { questionKey: string | { in: string[] } } }) => {
        const k = where.questionKey;
        return lignes.filter((l) =>
          typeof k === 'string' ? l.questionKey === k : k.in.includes(l.questionKey),
        );
      },
    );
  /** His sealed reports, by module ; a module left out has none. */
  const scelle = (lectures: Partial<Record<ModuleId, string>>) =>
    m.exAnte.mockImplementation(
      async ({ where }: { where: { userId_exAnteKey: { exAnteKey: string } } }) => {
        const de = where.userId_exAnteKey.exAnteKey.replace('.compte-rendu', '') as ModuleId;
        const daily = lectures[de];
        return daily ? { rubrics: { 'lecture-daily': daily }, sealedAt: LE } : null;
      },
    );
  const miroirDe = (module: ModuleId) => miroirDuModule('u-fictif', module, []);
  beforeEach(() => {
    m.chaine.ids = null;
    m.miroir.mockReturnValue(null);
    m.portes.mockReturnValue([]);
    m.freeFirst.mockResolvedValue({ id: 'l-fictive' });
    m.exAnte.mockResolvedValue(null);
  });

  it('module 5 closes the formation: his letter whole, dated on the clock of Paris', async () => {
    base(LETTRE);
    expect((await miroirDe(M5)).lettreRendue).toEqual({
      texte: 'Lettre fictive\nen deux lignes.',
      quand: du(1),
    });
  });
  it.each([M1, M2, M3, M4])(
    '%s does not close it: his letter is neither read nor shown',
    async (module) => {
      base(LETTRE);
      expect((await miroirDe(module)).lettreRendue).toBeNull();
      expect(m.freeMany.mock.calls[0]![0].where.questionKey.in).not.toContain(`${M1}.lettre`);
    },
  );
  it('no letter written: nothing at the end, never an empty place', async () => {
    base(CARTE);
    expect((await miroirDe(M5)).lettreRendue).toBeNull();
  });

  it('module 2: his words and his chart of module 1, dated, beside the expectation of his first replay', async () => {
    base(CARTE, rang(CARTE_8, 'lien', LIEN), REPLAY);
    expect((await miroirDe(M2)).palier).toEqual({
      alors: {
        quand: du(1),
        question: 'Question de carte fictive ?',
        consigne: true,
        reponse: 'Mots fictifs du module 1.',
      },
      lien: LIEN,
      entre: [],
      duJour: {
        quand: du(2),
        question: 'Question de carte fictive ?',
        consigne: true,
        reponse: 'Attente fictive du replay.',
      },
    });
    expect(m.exAnte).not.toHaveBeenCalled();
  });
  const LU = (n: number) => ({
    quand: du(n),
    question: COPY['compte-rendu.avant.lecture-daily'],
    consigne: false,
    reponse: `Lecture fictive du module ${n}.`,
  });
  const ATTENTE = {
    quand: du(2),
    question: 'Question de carte fictive ?',
    consigne: true,
    reponse: 'Attente fictive du replay.',
  };
  it.each([
    [M4, LU(4), [ATTENTE]],
    [M5, LU(5), [ATTENTE, LU(4)]],
  ] as const)(
    '%s: the daily reading of its sealed report, and his words of every level before it, oldest first',
    async (module, duJour, entre) => {
      base(CARTE, rang(CARTE_8, 'lien', LIEN), REPLAY);
      scelle({ [M4]: LU(4).reponse, [M5]: LU(5).reponse });
      const { palier } = await miroirDe(module);
      expect(palier?.lien).toBe(LIEN);
      expect(palier?.duJour).toEqual(duJour);
      expect(palier?.entre).toEqual(entre);
      expect(m.exAnte.mock.calls.at(-1)![0].where).toEqual({
        userId_exAnteKey: { userId: 'u-fictif', exAnteKey: `${module}.compte-rendu` },
      });
    },
  );
  it('a level where he kept nothing is left out, never an empty side', async () => {
    base(CARTE);
    scelle({ [M5]: LU(5).reponse });
    expect((await miroirDe(M5)).palier).toMatchObject({ entre: [], duJour: LU(5) });
  });
  it('a sixth module open one day: his letter and the last level move to it by themselves', async () => {
    const [m6] = ORDRE.slice(5, 6);
    m.chaine.ids = ORDRE.slice(0, 6);
    base(LETTRE, CARTE, REPLAY);
    scelle({ [M4]: LU(4).reponse, [M5]: LU(5).reponse });
    expect(await miroirDe(M5)).toMatchObject({ lettreRendue: null, palier: null });
    const dernier = await miroirDe(m6!);
    expect(dernier.lettreRendue?.texte).toBe('Lettre fictive\nen deux lignes.');
    expect(dernier.palier?.entre).toEqual([ATTENTE, LU(4)]);
  });
  it.each([M1, M3])('%s is no level: card 8 does not come back there', async (module) => {
    base(CARTE, rang(CARTE_8, 'lien', LIEN));
    expect((await miroirDe(module)).palier).toBeNull();
    expect(m.exAnte).not.toHaveBeenCalled();
  });
  it('nothing written at card 8: nothing comes back, whatever he wrote since', async () => {
    base(REPLAY);
    scelle({ [M4]: LU(4).reponse });
    expect((await miroirDe(M2)).palier).toBeNull();
    expect((await miroirDe(M4)).palier).toBeNull();
  });
  it('no link given, nothing of the day: said absent, never invented', async () => {
    base(CARTE);
    expect((await miroirDe(M4)).palier).toMatchObject({ lien: null, entre: [], duJour: null });
  });

  it('every text given back is read again, once the page says it: his stored distress brings its level, the address of his chart never', async () => {
    onTestFinished(() => void (m.annoncee.oui = false));
    m.annoncee.oui = true;
    const FORT = 'Si je perds encore, alors je pense au suicide.';
    base({ ...LETTRE, answerText: FORT });
    expect((await miroirDe(M5)).niveau).toBe('high');
    base({ ...CARTE, answerText: FORT });
    expect((await miroirDe(M2)).niveau).toBe('high');
    base(CARTE, { ...REPLAY, answerText: FORT });
    expect((await miroirDe(M2)).niveau).toBe('high');
    expect((await miroirDe(M4)).niveau).toBe('high');
    base(CARTE);
    scelle({ [M4]: FORT });
    expect((await miroirDe(M4)).niveau).toBe('high');
    expect((await miroirDe(M5)).niveau).toBe('high');
    scelle({ [M4]: 'Lecture fictive calme.' });
    expect((await miroirDe(M4)).niveau).toBeNull();
    const ADRESSE = 'https://www.tradingview.com/x/suicide/';
    // The witness: read like his words, this address alone would bring the help.
    expect(niveauAlerte(ADRESSE)).toBe('high');
    base(CARTE, rang(CARTE_8, 'lien', ADRESSE));
    const { palier, niveau } = await miroirDe(M4);
    expect({ lien: palier?.lien, niveau }).toEqual({ lien: ADRESSE, niveau: null });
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
  it('chaque texte que le miroir remontre est relu, des que la page le dit ; avant, sa phrase « si... alors » seule', async () => {
    onTestFinished(() => void (m.annoncee.oui = false));
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([]);
    m.freeFirst.mockResolvedValue(null);
    const niveau = async (questionKey: string, moment: string, answerText: string) => {
      m.freeMany.mockResolvedValue([{ questionKey, moment, answerText }]);
      return (await miroirDuModule('u-fictif', M1, [])).niveau;
    };
    const FORT = 'Si je perds encore, alors je pense au suicide.';
    // What the page names today, and nothing more than it names.
    expect(await niveau(`${M1}.si-alors`, 'si-alors', "Je n'en peux plus.")).toBe('medium');
    expect(await niveau(q.questionKey, 'avant', FORT)).toBeNull();
    expect(await niveau(q.questionKey, 'apres', FORT)).toBeNull();
    expect(await niveau(RAPPEL_DU_MIROIR[M1]!, 'carte', FORT)).toBeNull();
    m.annoncee.oui = true;
    expect(await niveau(q.questionKey, 'avant', FORT)).toBe('high');
    expect(await niveau(q.questionKey, 'apres', FORT)).toBe('high');
    expect(await niveau(`${M1}.si-alors`, 'si-alors', "Je n'en peux plus.")).toBe('medium');
    expect(await niveau(RAPPEL_DU_MIROIR[M1]!, 'carte', FORT)).toBe('high');
    expect(await niveau(q.questionKey, 'avant', 'Reponse fictive calme.')).toBeNull();
  });
  it('module 1, une phrase calme mais une detresse dans un autre texte remontre : aucune invitation, des que la page le dit', async () => {
    onTestFinished(() => void (m.annoncee.oui = false));
    m.annoncee.oui = true;
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([]);
    m.freeFirst.mockResolvedValue(null);
    const phrase = {
      questionKey: `${M1}.si-alors`,
      moment: 'si-alors',
      answerText: 'Si phrase fictive, alors fictive.',
    };
    for (const [questionKey, moment] of [
      [RAPPEL_DU_MIROIR[M1]!, 'carte'],
      [q.questionKey, 'avant'],
      [q.questionKey, 'apres'],
    ]) {
      m.freeMany.mockResolvedValue([
        phrase,
        { questionKey, moment, answerText: "Je n'en peux plus." },
      ]);
      const { seul, niveau } = await miroirDuModule('u-fictif', M1, []);
      expect([moment, seul, niveau]).toEqual([moment, false, 'medium']);
    }
  });
  it('sa lettre gardee parle de detresse : aucune invitation, des que la page dit que ses textes sont relus', async () => {
    m.miroir.mockReturnValue(q);
    m.portes.mockReturnValue([]);
    m.freeMany.mockResolvedValue([
      {
        questionKey: `${M1}.si-alors`,
        moment: 'si-alors',
        answerText: 'Si phrase fictive, alors fictive.',
      },
    ]);
    // As the base answers: the text only when it is selected.
    const lettre = (texte: string) =>
      m.freeFirst.mockImplementation(async (a: { select: { answerText: boolean } }) => ({
        id: 'l-fictive',
        ...(a.select.answerText ? { answerText: texte } : {}),
      }));
    m.annoncee.oui = true;
    try {
      lettre("Je n'en peux plus.");
      const miroir = await miroirDuModule('u-fictif', M1, []);
      // Only said kept: no word of it is shown, so no help stands over the mirror.
      expect([miroir.seul, miroir.niveau, miroir.lettre]).toEqual([false, null, 'gardee']);
      expect(JSON.stringify(miroir)).not.toContain('en peux plus');
      lettre('Lettre fictive calme.');
      expect((await miroirDuModule('u-fictif', M1, [])).seul).toBe(true);
    } finally {
      m.annoncee.oui = false;
    }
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
