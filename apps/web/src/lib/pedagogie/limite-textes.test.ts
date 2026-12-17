import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ENVOIS_EN_RAFALE, RENDU_MS, envoiTexteRefuse } from './limite-textes';

vi.mock('server-only', () => ({}));

/**
 * The bound of the free-text sends of a member, the real limiter on a simulated
 * clock. The bucket lives in the module for the whole file, so each test takes a fictive member id of its own: no test
 * starts from what another one spent. Mutants killed: `consume` removed (the 21st passes), one bucket for every member
 * (the second member is refused), a slower or faster refill (the sends 29 s and 30 s later).
 */
let n = 0;
const membre = () => `usr_fictif_limite_${String(++n).padStart(4, '0')}`;
const T0 = Date.UTC(2026, 9, 1, 10, 0, 0);
const a = (ms: number) => vi.setSystemTime(new Date(T0 + ms));
const rafale = (id: string, fois: number) =>
  Array.from({ length: fois }, () => envoiTexteRefuse(id));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  a(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('limite des envois de textes libres', () => {
  it('les bornes sont celles de la conception : 20 en rafale, un envoi rendu toutes les 30 s', () => {
    expect(ENVOIS_EN_RAFALE).toBe(20);
    expect(RENDU_MS).toBe(30_000);
  });

  it('20 envois en rafale passent, le 21e est refuse', () => {
    const id = membre();
    expect(rafale(id, 20)).toEqual(Array.from({ length: 20 }, () => false));
    expect(envoiTexteRefuse(id)).toBe(true);
    expect(envoiTexteRefuse(id)).toBe(true);
  });

  it('30 s apres la rafale, un seul envoi de plus passe', () => {
    const id = membre();
    rafale(id, 21);
    a(RENDU_MS);
    expect(envoiTexteRefuse(id)).toBe(false);
    expect(envoiTexteRefuse(id)).toBe(true);
  });

  it('29 s apres la rafale, rien ne passe encore', () => {
    const id = membre();
    rafale(id, 21);
    a(29_000);
    expect(envoiTexteRefuse(id)).toBe(true);
  });

  it('un membre ne consomme pas les envois d un autre', () => {
    const premier = membre();
    const second = membre();
    expect(rafale(premier, 21)[20]).toBe(true);
    expect(rafale(second, 20)).toEqual(Array.from({ length: 20 }, () => false));
    expect(envoiTexteRefuse(second)).toBe(true);
  });
});
