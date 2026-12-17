import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: h.lire }));

import { appareilDeLaRequete } from './appareil-requete';

/**
 * The device a trace was made on, read by the server in the request that carries it: a phone or a computer, as the words
 * he accepted say, never the make of the phone, nothing else of the header, and never a refusal (no request, no header: no class, the trace is written all the same).
 */
describe('appareil de la requete', () => {
  // Braces: a function returned here would be called as a teardown.
  beforeEach(() => {
    h.lire.mockReset();
  });

  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) Safari/604.1', 'telephone'],
    ['Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/143 Mobile', 'telephone'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143', 'ordinateur'],
  ])('%s -> %s, en colonne, jamais l en-tete', async (ua, classe) => {
    h.lire.mockResolvedValue(new Headers({ 'user-agent': ua }));
    expect(await appareilDeLaRequete()).toEqual({ appareil: classe });
  });

  it('sans en-tete, ou hors d une requete : aucune classe, jamais une erreur', async () => {
    h.lire.mockResolvedValue(new Headers());
    expect(await appareilDeLaRequete()).toEqual({});
    // Outside a request, Next throws at the call itself, before any promise.
    h.lire.mockImplementation(() => {
      throw new Error('outside a request scope');
    });
    expect(await appareilDeLaRequete()).toEqual({});
  });
});
