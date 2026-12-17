import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The series of the notion test when a question names an image. The page withholds a question whose image
 * cannot be drawn ; the image may come or go between the page and the send, so the action never reads it: the series is
 * judged on what the page could show. Fictive items.
 */
const { findUnique, createMany, images } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  createMany: vi.fn(),
  /** The drawable images at the moment of the send. */
  images: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'membre-fictif' }),
}));
vi.mock('@/lib/pedagogie/faits', () => ({ faitsDuMembre: async () => ({}) }));
vi.mock('@/lib/pedagogie/unite-ouverte', () => ({ etapeFermeeDans: () => false }));
vi.mock('@/lib/pedagogie/images-questions', () => ({
  imagesDesQuestions: images,
  posable: (i: { image?: string }, m: Map<string, unknown>) => !i.image || m.has(i.image),
}));
vi.mock('@/lib/db', () => ({
  db: {
    formationContenu: { findUnique },
    learningQuizAttempt: {
      createMany,
      // Before the write, no row ; after it, the row the index kept.
      findUnique: async (a: { where: { userId_attemptKey: { attemptKey: string } } }) =>
        createMany.mock.calls
          .flatMap((c) => c[0].data as { attemptKey: string; itemId: string; reussie: boolean }[])
          .find((l) => l.attemptKey === a.where.userId_attemptKey.attemptKey) ?? null,
    },
    learningEvent: { createMany: async () => ({ count: 1 }) },
  },
}));

import { tenterTestAction } from './actions';

const M = 'independance-education';
const item = (id: string, plus: Record<string, unknown> = {}) => ({
  id,
  notionId: `${M}.notion-fictive`,
  enonce: `Enonce fictif ${id}`,
  options: ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'],
  reponse: 0,
  explication: null,
  ancre: null,
  ...plus,
});
const ID = '1000000001_591';
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const envoyer = (...ids: string[]) =>
  tenterTestAction({
    completion: {
      kind: 'unite_completee',
      eventKey: uuid(),
      occurredAt: '2026-01-20T12:00:00.000Z',
      unitKey: `${M}.test-de-notion`,
      payload: {},
    },
    seriesId: uuid(),
    reponses: ids.map((itemId) => ({
      attemptKey: uuid(),
      itemId,
      choix: 0,
      certitude: 'certain',
    })),
  });
const REFUSEE = { ok: false, error: 'invalid_input' };

beforeEach(() => {
  createMany.mockReset();
  createMany.mockResolvedValue({ count: 1 });
  images.mockReset();
  findUnique.mockResolvedValue({
    body: { items: [item('t-1'), item('t-2', { image: ID }), item('t-3', { options: ['seule'] })] },
    retiredAt: null,
  });
});

describe('tenterTestAction et l image d une question', () => {
  it('son image est la : la serie entiere est jugee ; une question sans image qui manque la refuse', async () => {
    images.mockResolvedValue(new Map([[ID, {}]]));
    expect((await envoyer('t-1', 't-2')).ok).toBe(true);
    expect(await envoyer('t-2')).toEqual(REFUSEE);
  });

  it('son image manquait a la page puis revient : la serie servie sans elle est jugee, jamais refusee', async () => {
    images.mockResolvedValue(new Map([[ID, {}]]));
    expect((await envoyer('t-1')).ok).toBe(true);
    expect(createMany.mock.calls[0]![0].data).toHaveLength(1);
  });

  it('son enonce tient sans image : elle est toujours posee, donc toujours attendue', async () => {
    images.mockResolvedValue(new Map());
    findUnique.mockResolvedValue({
      body: { items: [item('t-1'), item('t-2', { image: ID, imageFacultative: true })] },
      retiredAt: null,
    });
    expect(await envoyer('t-1')).toEqual(REFUSEE);
    expect((await envoyer('t-1', 't-2')).ok).toBe(true);
  });

  it('son image manque : la serie que la page a servie, sans elle, est jugee', async () => {
    images.mockResolvedValue(new Map());
    const r = await envoyer('t-1');
    expect(r.ok).toBe(true);
    expect(createMany.mock.calls[0]![0].data).toHaveLength(1);
  });

  it('son image se perd entre la page et l envoi : sa reponse est jugee, jamais refusee', async () => {
    images.mockResolvedValue(new Map());
    expect((await envoyer('t-1', 't-2')).ok).toBe(true);
  });

  it('une question jamais servie, ou la meme deux fois, refuse toujours la serie', async () => {
    images.mockResolvedValue(new Map([[ID, {}]]));
    expect(await envoyer('t-1', 't-2', 't-3')).toEqual(REFUSEE);
    expect(await envoyer('t-1', 't-2', 't-2')).toEqual(REFUSEE);
    expect(createMany).not.toHaveBeenCalled();
  });
});
