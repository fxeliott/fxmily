import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The token of the question after a video, signed by a small server action
 * when the gate shows the question, and a signature that fails gives no token, never an error. Fictive member keys,
 * fictive hours and a fictive secret only.
 */

const { accesMock, rapporterMock, cle } = vi.hoisted(() => ({
  accesMock: vi.fn(async () => ({ userId: 'usr_fictif_jeton_1' })),
  rapporterMock: vi.fn(),
  cle: { panne: false },
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: accesMock }));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: rapporterMock }));
vi.mock('@/lib/env', () => ({
  env: {
    get AUTH_SECRET(): string {
      if (cle.panne) throw new Error('signature fictive en panne');
      return 'secret-fictif-du-banc-jeton-question-32c';
    },
  },
}));

import { CIBLES, heureAffichage, jetonOuRien } from '@/lib/pedagogie/jeton-affichage';

import { jetonDeQuestionAction, jetonDeRevisionAction } from './jeton-question';

const MEMBRE = 'usr_fictif_jeton_1';
const AUTRE = 'usr_fictif_jeton_2';
const ITEM = 'item-fictif-porte-1';
/** The page rendered when the module opens, the question opened after the video, the answer a minute later. */
const RENDU = new Date('2026-11-28T20:00:00.000Z');
const OUVERTE = new Date('2026-11-28T20:25:00.000Z');
const REPONSE = new Date('2026-11-28T20:26:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(RENDU);
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  cle.panne = false;
});

describe('jeton de la question apres la video, signe a son affichage', () => {
  it('l heure du jeton est celle de l ouverture de la question, jamais celle du rendu de la page', async () => {
    vi.setSystemTime(OUVERTE);
    const jeton = await jetonDeQuestionAction({ itemId: ITEM });
    vi.setSystemTime(REPONSE);
    const le = heureAffichage(jeton, MEMBRE, CIBLES.visionnage(ITEM));
    expect(le).toEqual(OUVERTE);
    expect(le!.getTime()).toBeGreaterThan(RENDU.getTime());
    expect(le!.getTime()).toBeLessThan(REPONSE.getTime());
  });

  it('le jeton est lie au membre de la session et a cet item : un autre membre ou une autre question n en lit aucune heure', async () => {
    const jeton = await jetonDeQuestionAction({ itemId: ITEM });
    expect(accesMock).toHaveBeenCalledTimes(1);
    expect(heureAffichage(jeton, MEMBRE, CIBLES.visionnage(ITEM))).toEqual(RENDU);
    expect(heureAffichage(jeton, AUTRE, CIBLES.visionnage(ITEM))).toBeNull();
    expect(heureAffichage(jeton, MEMBRE, CIBLES.visionnage('item-fictif-porte-2'))).toBeNull();
    expect(heureAffichage(jeton, MEMBRE, CIBLES.revision(ITEM))).toBeNull();
  });

  it('une entree illisible ne rend aucun jeton, sans erreur ; un item de 128 caracteres recoit le sien', async () => {
    for (const entree of [
      undefined,
      null,
      {},
      { itemId: '' },
      { itemId: 7 },
      { itemId: 'x'.repeat(129) },
      { itemId: ITEM, autre: 'champ inconnu' },
    ])
      expect(await jetonDeQuestionAction(entree)).toBeNull();
    const long = 'x'.repeat(128);
    const jeton = await jetonDeQuestionAction({ itemId: long });
    expect(heureAffichage(jeton, MEMBRE, CIBLES.visionnage(long))).toEqual(RENDU);
    expect(rapporterMock).not.toHaveBeenCalled();
  });

  it('la question de son retour, ouverte par « Revoir » : son heure est celle de l ouverture, et ne date qu une revision', async () => {
    vi.setSystemTime(OUVERTE);
    const jeton = await jetonDeRevisionAction({ itemId: ITEM });
    vi.setSystemTime(REPONSE);
    expect(accesMock).toHaveBeenCalledTimes(1);
    expect(heureAffichage(jeton, MEMBRE, CIBLES.revision(ITEM))).toEqual(OUVERTE);
    expect(heureAffichage(jeton, MEMBRE, CIBLES.visionnage(ITEM))).toBeNull();
    expect(heureAffichage(jeton, AUTRE, CIBLES.revision(ITEM))).toBeNull();
    expect(await jetonDeRevisionAction({ itemId: '' })).toBeNull();
  });

  it('jetonDeQuestionAction : une signature en panne rend null, la reponse partira sans heure', async () => {
    cle.panne = true;
    expect(await jetonDeQuestionAction({ itemId: ITEM })).toBeNull();
    expect(rapporterMock).toHaveBeenCalledTimes(1);
  });
});

describe('une signature qui echoue ne ferme jamais une page ni une porte', () => {
  it('jetonOuRien : une signature en panne rend pas de jeton et la rapporte par son nom, sans lever', () => {
    cle.panne = true;
    expect(jetonOuRien(MEMBRE, CIBLES.revision(ITEM))).toBeUndefined();
    expect(rapporterMock).toHaveBeenCalledWith('formation.affichage', expect.any(Error));
    expect(rapporterMock.mock.calls[0]).toHaveLength(2);
  });

  it('jetonOuRien : sans panne, le jeton se relit pour ce membre et cette cible, rien n est rapporte', () => {
    const cible = CIBLES.test('module-fictif.test-de-notion');
    const jeton = jetonOuRien(MEMBRE, cible, RENDU);
    expect(heureAffichage(jeton, MEMBRE, cible)).toEqual(RENDU);
    expect(rapporterMock).not.toHaveBeenCalled();
  });
});
