import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The reads of « Un passé, vingt avenirs ». Each one passes the gate of the formation first ; the first read
 * carries nothing after the point of decision ; the shown future comes one candle at a time, its last one said ; nothing off it.
 */
const { acces } = vi.hoisted(() => ({ acces: vi.fn(async () => ({ userId: 'membre-fictif' })) }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: acces }));

const a = await import('./vingt-avenirs-actions');
const va = await import('@/lib/pedagogie/vingt-avenirs');

beforeEach(() => acces.mockClear());

describe('les lectures de « Un passe, vingt avenirs »', () => {
  it('la premiere lecture ne porte que le passe et le plan : aucune bougie apres le point de decision', async () => {
    const r = await a.passeAction();
    expect(acces).toHaveBeenCalledTimes(1);
    expect(Object.keys(r).sort()).toEqual(['passe', 'plan']);
    // The read returns exactly the generated past (the line before checked the past against itself).
    expect(r.passe).toEqual(va.passe());
    const futurs = new Set(va.avenirMontre().map((b) => b.time));
    expect(r.passe.some((b) => futurs.has(b.time))).toBe(false);
  });

  it('une bougie a la fois, la derniere dite ; hors de l avenir, rien', async () => {
    const futur = va.avenirMontre();
    const premiere = await a.bougieSuivanteAction(0);
    expect(premiere).toEqual({ bougie: futur[0], derniere: false });
    expect(await a.bougieSuivanteAction(futur.length - 1)).toEqual({
      bougie: futur.at(-1),
      derniere: true,
    });
    for (const hors of [futur.length, -1, 1.5, '0', null, undefined])
      expect(await a.bougieSuivanteAction(hors)).toBeNull();
    expect(acces).toHaveBeenCalledTimes(8);
  });

  it('les vingt avenirs passent aussi par la porte de la formation', async () => {
    expect(await a.vingtAvenirsAction()).toEqual(va.vingtAvenirs());
    expect(acces).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['passeAction', () => a.passeAction()],
    ['bougieSuivanteAction', () => a.bougieSuivanteAction(0)],
    ['vingtAvenirsAction', () => a.vingtAvenirsAction()],
  ])('sans acces a la formation, %s ne repond pas', async (_, lire) => {
    acces.mockRejectedValueOnce(new Error('NEXT_NOT_FOUND'));
    await expect(lire()).rejects.toThrow('NEXT_NOT_FOUND');
  });
});
