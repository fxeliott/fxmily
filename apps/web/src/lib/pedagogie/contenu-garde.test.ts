import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The published content kept in memory (`contenu-garde.ts`): renewed when the content changes, a failed read never
 * kept, one read for two cold requests, nothing of a member kept or served to another, nothing read for a member
 * the gate refuses. Database mocked ; fictive items, fictive members, invented texts.
 */

const versionMock = vi.fn();
const rapportMock = vi.fn();
const findUniqueMock = vi.fn();
const findManyMock = vi.fn();
const groupByMock = vi.fn();
const createManyMock = vi.fn();
const accesMock = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/db', () => ({
  db: {
    $queryRaw: versionMock,
    formationContenu: {
      findUnique: findUniqueMock,
      findMany: findManyMock,
    },
    learningQuizAttempt: { groupBy: groupByMock },
    formationFreeAnswer: { createMany: createManyMock },
  },
}));
vi.mock('@/lib/observability', () => ({ reportError: rapportMock, reportWarning: vi.fn() }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: accesMock }));
// The review engine is not on these paths ; its package is absent from the local copies.
vi.mock('./calendrier-fsrs', () => ({
  MOTEUR_FSRS: 'fsrs',
  REGLAGES_FSRS: {},
  parFsrs: vi.fn(),
  regrouper: vi.fn(),
}));

const { clesGardees, contenuGarde, viderContenuGarde } = await import('./contenu-garde');
const { idsDeLAvantTest, lireBanque, questionsDeVisionnage } = await import('./banques');
const { cartesServies } = await import('./lecons');
const { graineMelange } = await import('./empreinte');
const { deposerAvantTestAction } = await import('@/app/(pedagogie)/formation/avant-test-actions');

const M = 'independance-education';
const VIDEO = 'video-fictive-1';
const MEMBRE_A = 'membre-fictif-a';
const MEMBRE_B = 'membre-fictif-b';

const item = (id: string) => ({
  id,
  notionId: `${M}.notion-fictive`,
  claimId: null,
  forme: 'choix',
  enonce: `Énoncé inventé ${id} ?`,
  options: ['a', 'b'],
  reponse: 1,
  explication: `Explication inventée ${id}.`,
  ancre: { videoId: VIDEO, debutMs: 1000 },
  abstention: false,
});
const banque = (...ids: string[]) => ({ body: { items: ids.map(item) }, retiredAt: null });

const version = (empreinte: string) => [{ empreinte }];
const V1 = version('10 empreinte-fictive-1');

beforeEach(() => {
  vi.clearAllMocks();
  viderContenuGarde();
  versionMock.mockResolvedValue(V1);
  findUniqueMock.mockResolvedValue(banque('item-1'));
  findManyMock.mockResolvedValue([]);
  groupByMock.mockResolvedValue([]);
});

describe('le contenu publié gardé en mémoire', () => {
  it('une seconde lecture sous la même version ne relit pas la base', async () => {
    await lireBanque('banque-tests', M);
    const deux = await lireBanque('banque-tests', M);
    expect(deux.map((i) => i.id)).toEqual(['item-1']);
    expect(findUniqueMock).toHaveBeenCalledTimes(1);
    await cartesServies(M);
    await cartesServies(M);
    expect(findManyMock).toHaveBeenCalledTimes(1);
  });

  it('le contenu dont l empreinte change est relu', async () => {
    expect((await lireBanque('banque-tests', M)).map((i) => i.id)).toEqual(['item-1']);
    versionMock.mockResolvedValue(version('10 empreinte-fictive-2'));
    findUniqueMock.mockResolvedValue(banque('item-2'));
    expect((await lireBanque('banque-tests', M)).map((i) => i.id)).toEqual(['item-2']);
    expect(findUniqueMock).toHaveBeenCalledTimes(2);
  });

  it('l empreinte lit le contenu et le retrait, jamais une heure de chargement', async () => {
    // The loader writes the hour its transaction began: two loads that overlap would hide a correction behind an hour.
    await lireBanque('banque-tests', M);
    const sql = (versionMock.mock.calls[0]![0] as readonly string[]).join('?');
    for (const colonne of ['family', 'content_key', 'hash', 'retired_at'])
      expect(sql).toContain(colonne);
    expect(sql).not.toMatch(/loaded_at|now\(\)/);
    expect(sql).toMatch(/ORDER BY family, content_key/);
  });

  it('une erreur de lecture n est jamais gardée', async () => {
    findUniqueMock.mockRejectedValueOnce(new Error('base indisponible'));
    await expect(idsDeLAvantTest(M)).rejects.toThrow('base indisponible');
    findUniqueMock.mockResolvedValueOnce({ body: { items: ['item-1'] }, retiredAt: null });
    expect(await idsDeLAvantTest(M)).toEqual(['item-1']);
    expect(findUniqueMock).toHaveBeenCalledTimes(2);
  });

  it('deux requêtes simultanées à froid ne lisent qu une fois', async () => {
    let rendre: (v: unknown) => void = () => {};
    findUniqueMock.mockReturnValueOnce(new Promise((r) => (rendre = r)));
    const deux = Promise.all([lireBanque('banque-tests', M), lireBanque('banque-tests', M)]);
    await vi.waitFor(() => expect(findUniqueMock).toHaveBeenCalledTimes(1));
    rendre(banque('item-1'));
    const [a, b] = await deux;
    expect(a).toBe(b);
    expect(findUniqueMock).toHaveBeenCalledTimes(1);
  });

  it('une version illisible lit le contenu sans rien garder', async () => {
    versionMock.mockRejectedValue(new Error('version illisible'));
    await lireBanque('banque-tests', M);
    await lireBanque('banque-tests', M);
    // Reported, once for the two: a memory that is off in silence would never be found.
    expect(rapportMock).toHaveBeenCalledTimes(1);
    expect(rapportMock.mock.calls[0]![0]).toBe('formation.contenu.version');
    expect(findUniqueMock).toHaveBeenCalledTimes(2);
    expect(clesGardees()).toEqual([]);
  });

  it('la mémoire est bornée, la clé la plus ancienne part la première', async () => {
    for (let i = 0; i < 70; i += 1) await contenuGarde(`cle-${i}`, async () => i);
    const cles = clesGardees();
    expect(cles).toHaveLength(64);
    expect(cles[0]).toBe('cle-6');
    // A key read again is the youngest: the next one that leaves is its neighbour.
    await contenuGarde('cle-6', async () => -1);
    await contenuGarde('cle-neuve', async () => 0);
    expect(clesGardees()).toContain('cle-6');
    expect(clesGardees()).not.toContain('cle-7');
  });

  it('une lecture bloquée ne retient pas celles qui viennent après', async () => {
    vi.useFakeTimers();
    try {
      void contenuGarde('cle', () => new Promise<string>(() => {}));
      await vi.advanceTimersByTimeAsync(4_999);
      const jointe = vi.fn(async () => 'relue');
      void contenuGarde('cle', jointe);
      await vi.advanceTimersByTimeAsync(0);
      expect(jointe).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(5_000);
      await expect(contenuGarde('cle', jointe)).resolves.toBe('relue');
      // Once read, its age no longer counts.
      await vi.advanceTimersByTimeAsync(60_000);
      await expect(contenuGarde('cle', jointe)).resolves.toBe('relue');
      expect(jointe).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('une lecture ancienne qui échoue n emporte pas celle qui l a remplacée', async () => {
    let echouer: (e: Error) => void = () => {};
    const ancienne = contenuGarde('cle', () => new Promise<string>((_, j) => (echouer = j)));
    const vue = expect(ancienne).rejects.toThrow('tard');
    await vi.waitFor(() => expect(clesGardees()).toEqual(['cle']));
    versionMock.mockResolvedValue(version('11 empreinte-fictive-3'));
    await contenuGarde('cle', async () => 'neuve');
    echouer(new Error('tard'));
    await vue;
    expect(clesGardees()).toEqual(['cle']);
  });

  it('une valeur partagée ne se change pas : le premier qui essaie rougit', async () => {
    const [premier] = await lireBanque('banque-tests', M);
    expect(() => (premier!.options as string[]).reverse()).toThrow(TypeError);
  });
});

describe('rien d un membre dans la mémoire', () => {
  it('chaque membre reçoit son propre ordre, la banque seule est gardée', async () => {
    const a = await questionsDeVisionnage(M, VIDEO, MEMBRE_A);
    groupByMock.mockResolvedValueOnce([{ itemId: 'item-1', _count: { _all: 3 } }]);
    const b = await questionsDeVisionnage(M, VIDEO, MEMBRE_B);
    expect(a[0]?.melange).toEqual({ graine: graineMelange(MEMBRE_A, 'item-1'), essai: 0 });
    expect(b[0]?.melange).toEqual({ graine: graineMelange(MEMBRE_B, 'item-1'), essai: 3 });
    expect(findUniqueMock).toHaveBeenCalledTimes(1);
    expect(groupByMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ where: expect.objectContaining({ userId: MEMBRE_B }) }),
    );
    expect(clesGardees().join(' ')).not.toMatch(/membre/);
  });

  it('un membre que la porte refuse ne déclenche aucune lecture de contenu', async () => {
    accesMock.mockRejectedValueOnce(new Error('NEXT_HTTP_ERROR_FALLBACK;404'));
    await expect(
      deposerAvantTestAction({ module: M, itemId: 'item-1', enonceVu: 'a'.repeat(64), choix: 0 }),
    ).rejects.toThrow('404');
    expect(versionMock).not.toHaveBeenCalled();
    expect(findUniqueMock).not.toHaveBeenCalled();
    expect(findManyMock).not.toHaveBeenCalled();
    expect(createManyMock).not.toHaveBeenCalled();
  });
});
