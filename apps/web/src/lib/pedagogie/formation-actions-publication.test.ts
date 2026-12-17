import { createHash } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The actions played with the REAL
 * publication (module 1 alone). `formation-actions.test.ts` mocks the publication with every open module for its whole
 * file ; here nothing touches `parcours`. Module 2 is not published: its steps and its cards are refused by the server.
 * His return on his sentence, due before it, takes his line and only it, stored under the key of module 2.
 */
const USER = 'usr_fictif_1000000003';
const accesMock = vi.fn(async () => ({ userId: USER }));
const faitsMock = vi.fn();
const leconsMock = vi.fn();
const findUniqueMock = vi.fn();
const eventsMock = vi.fn(async (_a: { data: { unitKey: string }[] }) => ({ count: 1 }));
const eventsCountMock = vi.fn(async () => 0);
const attemptsMock = vi.fn(async () => ({ count: 1 }));
const attemptFindMock = vi.fn();
const freeAnswerMock = vi.fn(async () => ({}));
const freeAnswerFindMock = vi.fn();
const transactionMock = vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: accesMock }));
vi.mock('@/lib/pedagogie/faits', () => ({ faitsDuMembre: faitsMock }));
vi.mock('@/lib/pedagogie/lecons', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/lecons')>()),
  leconsDuModule: leconsMock,
  cartesServies: async (module: string) =>
    ((await leconsMock(module)) as { carte: string }[]).map((lecon) => ({
      lecon,
      hash: `hash-fictif:${lecon.carte}`,
    })),
}));
vi.mock('@/lib/db', () => ({
  db: {
    formationContenu: { findUnique: findUniqueMock },
    learningEvent: { createMany: eventsMock, count: eventsCountMock },
    learningQuizAttempt: { createMany: attemptsMock, findUnique: attemptFindMock },
    formationFreeAnswer: { create: freeAnswerMock, findUnique: freeAnswerFindMock },
    formationPreference: { upsert: vi.fn() },
    $transaction: transactionMock,
  },
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));
vi.mock('@sentry/nextjs', () => ({
  init: vi.fn(),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
// The bound of free-text sends is proved in `limite-textes.test.ts` ; here every send is under it.
vi.mock('@/lib/pedagogie/limite-textes', () => ({ envoiTexteRefuse: () => false }));

const A = await import('@/app/(pedagogie)/formation/actions');
const { COPY } = await import('@/lib/pedagogie/copy');
const { chaineOuverte, moduleParcours, PUBLICATION } = await import('@/lib/pedagogie/parcours');
const { enonceStockable } = await import('@/lib/pedagogie/question-libre');

/** The sha256 of a text, computed here, never by the code under test. */
const vu = (texte: string) => createHash('sha256').update(texte).digest('hex');
const M1 = 'independance-education';
const M2 = 'parametres-tradingview';
const FERMEE = { ok: false, error: 'step_closed' };
const INVALIDE = { ok: false, error: 'invalid_input' };
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const commun = () => ({ eventKey: uuid(), occurredAt: '2026-09-27T08:00:00Z' });
/** Module 1 done, every step of its chain submitted ; nothing of module 2. */
const FIN_M1 = {
  actes: {
    [M1]: { soumis: new Set(moduleParcours(M1).etapes.map((e) => e.type)), videoValidee: true },
  },
  comptesRendusDeposes: 0,
  entreeVue: true,
  sousUnites: new Set<string>(),
};
/** Module 2 as its structure would open it: his return stored, and the given acts of module 2. */
const deuxCommence = (soumis: string[], videoValidee: boolean) => ({
  ...FIN_M1,
  actes: { ...FIN_M1.actes, [M2]: { soumis: new Set(soumis), videoValidee, seanceRangee: true } },
});
const ecritures = () =>
  eventsMock.mock.calls.length + attemptsMock.mock.calls.length + freeAnswerMock.mock.calls.length;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('la vraie publication, sans faux de module : le module 1 seul', () => {
  it('l etat reel : le module 1 est publie, le module 2 non (sinon ce banc ne prouve rien)', () => {
    expect([PUBLICATION.has(M1), PUBLICATION.has(M2)]).toEqual([true, false]);
  });

  it('une etape du module 2 (sa video) est refusee par le serveur, rien n est ecrit', async () => {
    faitsMock.mockResolvedValue(deuxCommence([], false));
    const r = await A.declarerVisionnageAction({
      declaration: {
        kind: 'video_declaree_vue',
        ...commun(),
        unitKey: `${M2}.video.1`,
        payload: {},
      },
      completion: { kind: 'unite_completee', ...commun(), unitKey: `${M2}.video`, payload: {} },
      question: { attemptKey: uuid(), seriesId: uuid(), itemId: 'item-visionnage', choix: 1 },
    });
    expect(r).toEqual(FERMEE);
    expect(ecritures()).toBe(0);
  });

  it('une reponse a une carte du module 2 est refusee par le serveur, rien n est ecrit', async () => {
    faitsMock.mockResolvedValue(deuxCommence(['video'], true));
    const PRODUCTION = 'Production inventee de la carte a ?';
    leconsMock.mockResolvedValue([
      {
        module: M2,
        carte: 'carte-a',
        videoId: moduleParcours(M2).videos[0]!.vimeoId,
        premiereDuModule: true,
        objectif: `${M2}.objectif-fictif`,
        notions: [],
        noeuds: [
          {
            nature: 'bloc',
            bloc: { type: 'question-libre', attributs: { id: 'production-a' }, texte: PRODUCTION },
          },
        ],
      },
    ]);
    const r = await A.deposerProductionAction({
      questionKey: `${M2}.production-a`,
      enonceVu: vu(PRODUCTION),
      ...commun(),
      reponse: 'Production inventee du membre.',
    });
    expect(r).toEqual(FERMEE);
    expect(ecritures()).toBe(0);
  });
});

describe('le retour sur sa phrase avant le module 2 non publie', () => {
  const ATTENTE = enonceStockable(COPY['seance.attente.question'])!;
  const QUESTION = enonceStockable(COPY['seance.question'])!;
  const PHRASE = { answerText: 'Si je doute, alors je ne prends rien (phrase inventee).' };
  const seance = (champs: Record<string, unknown> = {}) => ({
    module: M2,
    geste: 'ligne',
    ...commun(),
    enonceVu: vu(ATTENTE),
    reponse: 'Ligne inventee de sa seance.',
    ...champs,
  });
  beforeEach(() => {
    faitsMock.mockResolvedValue(FIN_M1);
    freeAnswerFindMock.mockResolvedValue(PHRASE);
  });

  it('sa ligne est acceptee et gardee : la consigne vue, sous la cle du module 2, avec sa completion', async () => {
    expect(await A.deposerSeanceAction(seance())).toEqual({ ok: true });
    expect(freeAnswerMock).toHaveBeenCalledWith({
      data: {
        userId: USER,
        questionKey: `${M2}.seance`,
        moment: 'seance',
        questionText: ATTENTE,
        answerText: 'Ligne inventee de sa seance.',
      },
    });
    expect(eventsMock.mock.calls.flatMap((c) => c[0].data.map((e) => e.unitKey))).toEqual([
      `${M2}.seance`,
    ]);
    expect(transactionMock).toHaveBeenCalledTimes(1);
  });

  it('sa ligne garde le filtre des mots de detresse d un texte libre : le niveau revient', async () => {
    const r = await A.deposerSeanceAction(seance({ reponse: 'Je veux en finir.' }));
    // Stored AND its level: a refused line carries the level too, so the write is asked as well.
    expect(r).toEqual({ ok: true, crisisLevel: expect.any(String) });
    expect(freeAnswerMock).toHaveBeenCalledTimes(1);
  });

  it('« pas encore trade » est refuse par le serveur, rien n est ecrit', async () => {
    const pasEncore = { module: M2, geste: 'pas-encore', ...commun(), enonceVu: vu(QUESTION) };
    expect(await A.deposerSeanceAction(pasEncore)).toEqual(INVALIDE);
    expect(ecritures()).toBe(0);
  });

  it('« sans phrase » est refuse par le serveur, rien n est ecrit', async () => {
    freeAnswerFindMock.mockResolvedValue(null);
    expect(await A.deposerSeanceAction({ module: M2, geste: 'sans-phrase', ...commun() })).toEqual(
      INVALIDE,
    );
    expect(ecritures()).toBe(0);
  });

  // A line for a module that is not published is taken only for the FIRST module not
  // published of the structure (the rule of `retourAttendu`), and only once the module before is ended.
  const M3 = chaineOuverte()[2]!.id;
  const fini = (id: Parameters<typeof moduleParcours>[0]) => ({
    soumis: new Set(moduleParcours(id).etapes.map((e) => e.type)),
    videoValidee: true,
  });

  it('l etat de ces cas : le module 3 est le troisieme de la chaine, non publie', () => {
    expect([M3 === M1 || M3 === M2, PUBLICATION.has(M3)]).toEqual([false, false]);
  });

  it('B4 (a) : une ligne pour le module 2, le module 1 PAS fini : refusee (step_closed), rien n est ecrit', async () => {
    faitsMock.mockResolvedValue({
      ...FIN_M1,
      actes: { [M1]: { soumis: new Set(['video']), videoValidee: true } },
    });
    expect(await A.deposerSeanceAction(seance())).toEqual(FERMEE);
    expect(ecritures()).toBe(0);
  });

  it('I1 (b) : une ligne pour le module 3, les modules 1 et 2 finis : refusee avant toute lecture, rien n est ecrit', async () => {
    faitsMock.mockResolvedValue({
      ...FIN_M1,
      actes: { [M1]: fini(M1), [M2]: { ...fini(M2), seanceRangee: true } },
    });
    expect(await A.deposerSeanceAction(seance({ module: M3 }))).toEqual(FERMEE);
    expect(faitsMock).not.toHaveBeenCalled();
    expect(freeAnswerFindMock).not.toHaveBeenCalled();
    expect(ecritures()).toBe(0);
  });

  it('B4 (c) : une ligne pour le module 3, le module 1 seul fini : refusee (step_closed), rien n est ecrit', async () => {
    expect(await A.deposerSeanceAction(seance({ module: M3 }))).toEqual(FERMEE);
    expect(ecritures()).toBe(0);
  });
});
