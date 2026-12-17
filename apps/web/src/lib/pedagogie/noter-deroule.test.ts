import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cleDuDeroule, noterDeroules } from './noter-deroule';

/**
 * The one writer of how he answered: his consent read under his lock, then one row of
 * `learning_traces` of kind `reponse` per answer, its key drawn from the answer ; the cap of a day per question ; a
 * failure of the base reported and answered `panne`, never thrown. The base is a fake that keeps its rows and the
 * order of the calls ; the real base, its lock and its list constraint are proven on the server (the bench).
 */
const h = vi.hoisted(() => {
  const lignes: Record<string, unknown>[] = [];
  const etat: { preference: { suiviRefuse: boolean } | null } = {
    preference: { suiviRefuse: false },
  };
  const verrou = vi.fn(async (..._args: unknown[]) => undefined);
  const pref = vi.fn(async (..._args: unknown[]) => etat.preference);
  const count = vi.fn(
    async (a: { where: { userId: string; kind?: string; unitKey?: string } }) =>
      lignes.filter(
        (l) =>
          l['userId'] === a.where.userId &&
          (a.where.kind === undefined || l['kind'] === a.where.kind) &&
          (a.where.unitKey === undefined || l['unitKey'] === a.where.unitKey),
      ).length,
  );
  const createMany = vi.fn(async (a: { data: Record<string, unknown>[] }) => {
    let n = 0;
    for (const d of a.data) {
      if (lignes.some((l) => l['userId'] === d['userId'] && l['traceKey'] === d['traceKey']))
        continue;
      lignes.push(d);
      n += 1;
    }
    return { count: n };
  });
  const tx = {
    formationPreference: { findUnique: pref },
    learningTrace: { count, createMany },
  };
  const transaction = vi.fn(async (f: (t: typeof tx) => Promise<unknown>) => f(tx));
  return {
    lignes,
    etat,
    verrou,
    pref,
    count,
    createMany,
    transaction,
    rapporter: vi.fn(),
    plafond: vi.fn(),
    appareil: vi.fn(async (): Promise<{ appareil?: string }> => ({})),
  };
});

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({ db: { $transaction: h.transaction } }));
vi.mock('@/lib/pedagogie/noter-trace', () => ({ verrouillerSuivi: h.verrou }));
vi.mock('@/lib/pedagogie/appareil-requete', () => ({ appareilDeLaRequete: h.appareil }));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: h.rapporter }));
vi.mock('@/lib/pedagogie/unite-ouverte', () => ({
  depuisUnJour: () => new Date('2026-01-01T00:00:00.000Z'),
  LIGNES_PAR_JOUR: 2,
  signalerPlafondUneFois: h.plafond,
}));

const USER = 'usr_fictif_1000000002';
const SERIE = '00000000-0000-4000-8000-0000000000a1';
const CLE = '00000000-0000-4000-8000-000000000001';
const EMPREINTE = 'e'.repeat(64);
/** A valid deroule of a choice, fictive figures. */
const CHOIX = {
  v: 1,
  avantPremierChoixMs: 3000,
  dernierChoixMs: 9000,
  changements: 2,
  totalMs: 15000,
  cacheMs: 0,
  sorties: 0,
  essais: 1,
} as const;
const entree = (over: Record<string, unknown> = {}) => ({
  reponse: CLE,
  question: 'item-fictif-1',
  serie: SERIE,
  contentHash: EMPREINTE,
  deroule: CHOIX,
  ...over,
});

beforeEach(() => {
  h.lignes.length = 0;
  h.etat.preference = { suiviRefuse: false };
  for (const f of [h.verrou, h.pref, h.count, h.createMany, h.transaction, h.rapporter, h.plafond])
    f.mockClear();
});

describe('noterDeroules : la facon de repondre, sous son accord, apres la reponse', () => {
  it('avec accord une ligne de genre reponse, cle tiree de la reponse, deroule tel quel', async () => {
    expect(await noterDeroules(USER, [entree()])).toBe('ecrit');
    expect(h.lignes).toEqual([
      {
        userId: USER,
        traceKey: cleDuDeroule(CLE),
        kind: 'reponse',
        unitKey: 'item-fictif-1',
        visite: SERIE,
        payload: CHOIX,
        contentHash: EMPREINTE,
        occurredAt: expect.any(Date),
      },
    ]);
  });

  it('la trace d une reponse porte la notion de sa question, jamais son identifiant', async () => {
    expect(await noterDeroules(USER, [entree({ notion: 'notion-fictive-q' })])).toBe('ecrit');
    expect(h.lignes).toHaveLength(1);
    expect(h.lignes[0]).toMatchObject({ unitKey: 'item-fictif-1', notions: ['notion-fictive-q'] });
  });

  it('sans notion, ou une notion plus large que sa colonne : la trace est ecrite sans notion', async () => {
    const entrees = [
      entree({ reponse: 'r-large', notion: 'n'.repeat(129) }),
      entree({ reponse: 'r-sans' }),
    ];
    expect(await noterDeroules(USER, entrees)).toBe('ecrit');
    expect(h.lignes).toHaveLength(2);
    for (const l of h.lignes) expect(l).not.toHaveProperty('notions');
  });

  it('sans accord rien : un membre qui a refuse le suivi n a aucune ligne', async () => {
    h.etat.preference = { suiviRefuse: true };
    expect(await noterDeroules(USER, [entree()])).toBe('suivi-refuse');
    expect(h.createMany).not.toHaveBeenCalled();
    expect(h.lignes).toEqual([]);
  });

  it('sans aucun choix de suivi, rien n est ecrit : le suivi est refuse par defaut', async () => {
    h.etat.preference = null;
    expect(await noterDeroules(USER, [entree()])).toBe('suivi-refuse');
    expect(h.createMany).not.toHaveBeenCalled();
  });

  it('le verrou du membre est pris en premier, avant la lecture de l accord', async () => {
    expect(await noterDeroules(USER, [entree()])).toBe('ecrit');
    expect(h.verrou).toHaveBeenCalledTimes(1);
    expect(h.verrou.mock.calls[0]?.[1]).toBe(USER);
    expect(h.verrou.mock.invocationCallOrder[0]).toBeLessThan(h.pref.mock.invocationCallOrder[0]!);
  });

  it('accord retire dans un autre onglet pendant l envoi : la lecture sous le verrou voit le retrait, rien n est ecrit', async () => {
    // The other tab's withdrawal commits while this send waits for the lock: read after it, it is seen.
    h.verrou.mockImplementationOnce(async () => {
      h.etat.preference = { suiviRefuse: true };
      return undefined;
    });
    expect(await noterDeroules(USER, [entree()])).toBe('suivi-refuse');
    expect(h.lignes).toEqual([]);
  });

  it('la trace d une reponse porte la classe de l appareil, lue une fois pour toute la serie', async () => {
    h.appareil.mockClear();
    h.appareil.mockResolvedValueOnce({ appareil: 'telephone' });
    expect(await noterDeroules(USER, [entree(), { ...entree(), reponse: `${CLE}-2` }])).toBe(
      'ecrit',
    );
    expect(h.lignes.map((l) => l['appareil'])).toEqual(['telephone', 'telephone']);
    expect(h.appareil).toHaveBeenCalledTimes(1);
  });

  it('renvoi : une seule ligne, la meme cle', async () => {
    expect(await noterDeroules(USER, [entree()])).toBe('ecrit');
    expect(await noterDeroules(USER, [entree({ deroule: { ...CHOIX, changements: 0 } })])).toBe(
      'deja-ecrit',
    );
    expect(h.lignes).toHaveLength(1);
    expect(h.lignes[0]?.['payload']).toEqual(CHOIX);
  });

  it('le plafond se compte par question : une question pleine n empeche pas une autre', async () => {
    for (const n of [1, 2])
      h.lignes.push({ userId: USER, traceKey: `k${n}`, kind: 'reponse', unitKey: 'q-pleine' });
    const r = await noterDeroules(USER, [
      entree({ reponse: 'a|carte', question: 'q-pleine' }),
      entree({ reponse: 'b|carte', question: 'q-libre' }),
    ]);
    expect(r).toBe('ecrit');
    expect(h.lignes.filter((l) => l['unitKey'] === 'q-libre')).toHaveLength(1);
    expect(h.lignes.filter((l) => l['unitKey'] === 'q-pleine')).toHaveLength(2);
    expect(h.plafond).toHaveBeenCalledTimes(1);
    expect(h.plafond.mock.calls[0]?.slice(0, 3)).toEqual(['formation.deroule', USER, 'q-pleine']);
    expect((h.plafond.mock.calls[0]?.[3] as Error).name).toBe('PlafondDeDerouleError');
  });

  it('les lignes d une carte ou d une video ne comptent pas dans le plafond d une question', async () => {
    for (const n of [1, 2])
      h.lignes.push({ userId: USER, traceKey: `c${n}`, kind: 'carte', unitKey: 'item-fictif-1' });
    expect(await noterDeroules(USER, [entree()])).toBe('ecrit');
    expect(h.plafond).not.toHaveBeenCalled();
  });

  it('une panne de la base ne leve jamais : le suivi rend panne et la rapporte par son nom', async () => {
    const panne = new Error('base injoignable (fictive)');
    h.transaction.mockRejectedValueOnce(panne);
    await expect(noterDeroules(USER, [entree()])).resolves.toBe('panne');
    expect(h.rapporter).toHaveBeenCalledWith('formation.deroule', panne);
    expect(JSON.stringify(h.rapporter.mock.calls)).not.toContain(USER);
  });

  it('une question ou une serie plus large que la colonne n est pas ecrite, sans erreur', async () => {
    const r = await noterDeroules(USER, [
      entree({ question: 'q'.repeat(65) }),
      entree({ reponse: 'autre', serie: 's'.repeat(65) }),
    ]);
    expect(r).toBe('aucun');
    expect(h.createMany).not.toHaveBeenCalled();
    expect(h.rapporter).not.toHaveBeenCalled();
  });

  it('une reponse ecrite, sans serie : sa visite est sa propre cle, sans empreinte', async () => {
    const ecrite = { reponse: 'm1.carte.c1.production|carte', question: 'm1.carte.c1.production' };
    expect(await noterDeroules(USER, [{ ...ecrite, deroule: CHOIX }])).toBe('ecrit');
    expect(h.lignes[0]).toMatchObject({
      traceKey: cleDuDeroule(ecrite.reponse),
      visite: cleDuDeroule(ecrite.reponse),
      contentHash: null,
    });
  });

  it('cleDuDeroule : deux reponses, deux cles, chacune dans la largeur de la colonne', () => {
    const a = cleDuDeroule(CLE);
    const b = cleDuDeroule('m1.question|apres');
    expect(a).not.toBe(b);
    expect(a).toBe(cleDuDeroule(CLE));
    for (const k of [a, b]) {
      expect(k.startsWith('reponse:')).toBe(true);
      expect(k.length).toBeLessThanOrEqual(64);
    }
  });
});
