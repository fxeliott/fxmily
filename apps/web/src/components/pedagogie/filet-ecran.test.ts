// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { armerFilet } from './filet-ecran';

/**
 * The safety net shared by « Commencer » and the notion test: one reload after the wait while the
 * screen is still there ; none once it is gone ; offline, the reload waits for the network.
 */
describe('le filet d un ecran qui attend le suivant', () => {
  /** The wait written out, as the screens' own tests do. */
  const DELAI = 8_000;
  const reload = vi.fn();
  let la = true;
  beforeEach(() => {
    la = true;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('location', Object.assign(new URL(window.location.href), { reload }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    reload.mockReset();
  });
  const hors = () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const enLigne = () => window.dispatchEvent(new Event('online'));

  it('toujours la au bout du delai, en ligne : un seul rechargement, et pas avant', () => {
    armerFilet(() => la, DELAI);
    vi.advanceTimersByTime(DELAI - 1);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DELAI * 5);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('hors ligne au bout du delai, l ecran deja parti : aucun ecouteur pose, rien ne reste', () => {
    const ecoute = vi.spyOn(window, 'addEventListener');
    armerFilet(() => la, DELAI);
    hors();
    la = false;
    vi.advanceTimersByTime(DELAI);
    expect(ecoute.mock.calls.filter(([type]) => type === 'online')).toHaveLength(0);
    expect(reload).not.toHaveBeenCalled();
  });

  it('parti avant le delai (l ecran suivant est venu, ou le membre a quitte la page) : aucun rechargement', () => {
    armerFilet(() => la, DELAI);
    la = false;
    vi.advanceTimersByTime(DELAI * 5);
    expect(reload).not.toHaveBeenCalled();
  });

  it('annule par l ecran qui part : aucun rechargement', () => {
    const annuler = armerFilet(() => la, DELAI);
    annuler();
    vi.advanceTimersByTime(DELAI * 5);
    expect(reload).not.toHaveBeenCalled();
  });

  it('hors ligne au bout du delai : rien, puis un seul rechargement au retour du reseau', () => {
    const ecoute = vi.spyOn(window, 'addEventListener');
    armerFilet(() => la, DELAI);
    hors();
    vi.advanceTimersByTime(DELAI);
    // The positive witness of the spy the test « deja parti » counts on: it does see this listener.
    expect(ecoute.mock.calls.filter(([type]) => type === 'online')).toHaveLength(1);
    expect(reload).not.toHaveBeenCalled();
    enLigne();
    expect(reload).toHaveBeenCalledTimes(1);
    enLigne();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('hors ligne, puis parti avant le retour du reseau : aucun rechargement', () => {
    armerFilet(() => la, DELAI);
    hors();
    vi.advanceTimersByTime(DELAI);
    la = false;
    enLigne();
    expect(reload).not.toHaveBeenCalled();
  });

  it('hors ligne, puis annule par l ecran qui part : le retour du reseau ne recharge rien', () => {
    const annuler = armerFilet(() => la, DELAI);
    hors();
    vi.advanceTimersByTime(DELAI);
    annuler();
    enLigne();
    expect(reload).not.toHaveBeenCalled();
  });
});
