import { inspect } from 'node:util';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The one new rule of the shared helpers: a cap is reported once per scope, member, unit and day. The
 * scope is in the mark, so a cap of the gestures of a card never silences a cap of the traces of the same card.
 * The rest of the module is moved as it was and judged by the suites of its two callers. Fictive member and keys.
 */
const { rapporterMock } = vi.hoisted(() => ({ rapporterMock: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: rapporterMock }));

const { signalerPlafondUneFois } = await import('./unite-ouverte');

const USER = 'usr_fictif_1000000001';
const CLE = 'independance-education.carte.carte-fictive';

beforeEach(() => rapporterMock.mockReset());

describe('le signalement d un plafond, une fois par portee, membre, unite et jour', () => {
  it('deux depassements de la meme portee sur la meme unite : un seul signalement, sans le membre', () => {
    const erreur = new Error('plafond fictif');
    signalerPlafondUneFois('formation.essai-a', USER, CLE, erreur);
    signalerPlafondUneFois('formation.essai-a', USER, CLE, new Error('plafond fictif'));
    expect(rapporterMock).toHaveBeenCalledTimes(1);
    expect(rapporterMock).toHaveBeenCalledWith('formation.essai-a', erreur);
    expect(inspect(rapporterMock.mock.calls)).not.toContain(USER);
  });

  it('une autre portee sur la meme unite est signalee a son tour', () => {
    signalerPlafondUneFois('formation.essai-b', USER, CLE, new Error('plafond fictif'));
    signalerPlafondUneFois('formation.essai-c', USER, CLE, new Error('plafond fictif'));
    expect(rapporterMock.mock.calls.map(([portee]) => portee)).toEqual([
      'formation.essai-b',
      'formation.essai-c',
    ]);
  });

  it('une autre unite ou un autre membre est signale a son tour', () => {
    signalerPlafondUneFois('formation.essai-d', USER, CLE, new Error('plafond fictif'));
    signalerPlafondUneFois('formation.essai-d', USER, `${CLE}-2`, new Error('plafond fictif'));
    signalerPlafondUneFois('formation.essai-d', 'usr_fictif_1000000002', CLE, new Error('x'));
    expect(rapporterMock).toHaveBeenCalledTimes(3);
  });
});
