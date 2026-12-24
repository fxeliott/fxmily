import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The list of the practice, kept in memory for the version of the content (`contenu-garde.ts`). Fictive rows. */
const m = vi.hoisted(() => ({ version: 'v1', findMany: vi.fn(), rapport: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  db: {
    $queryRaw: vi.fn(async () => [{ empreinte: m.version }]),
    formationContenu: { findMany: m.findMany },
  },
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: m.rapport }));
vi.mock('./pratique', () => ({
  CLE_PRATIQUE: 'pratique',
  lireLigne: (l: { contentKey: string; hash: string }) =>
    l.contentKey === 'illisible' ? null : { id: l.contentKey, hash: l.hash },
}));

import { viderContenuGarde } from '@/lib/pedagogie/contenu-garde';

import { lireExercices } from './lecture';

const ligne = (contentKey: string) => ({ contentKey, body: {}, hash: `h-${contentKey}` });
beforeEach(() => {
  viderContenuGarde();
  m.version = 'v1';
  m.rapport.mockReset();
  m.findMany.mockReset().mockResolvedValue([ligne('a'), ligne('illisible'), ligne('b')]);
});

describe('la liste de la pratique', () => {
  it('lue une fois pour une meme version du cours, relue quand il change', async () => {
    const premiere = await lireExercices();
    expect(premiere.map((x) => x.id)).toEqual(['a', 'b']);
    expect(await lireExercices()).toEqual(premiere);
    expect(m.findMany).toHaveBeenCalledTimes(1);
    m.version = 'v2';
    m.findMany.mockResolvedValue([ligne('c')]);
    expect((await lireExercices()).map((x) => x.id)).toEqual(['c']);
    expect(m.findMany).toHaveBeenCalledTimes(2);
  });

  it('une ligne illisible est laissee et signalee par son nom', async () => {
    await lireExercices();
    expect(m.rapport).toHaveBeenCalledTimes(1);
    expect(String(m.rapport.mock.calls[0]![1])).toContain('illisible');
  });
});
