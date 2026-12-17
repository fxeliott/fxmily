// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CIBLES, heureAffichage } from '@/lib/pedagogie/jeton-affichage';
import { lireCarte } from '@/lib/pedagogie/lecon/schema';
import { MODULES, type ModuleId } from '@/lib/pedagogie/parcours';
import { productionDeLaCarte } from '@/lib/pedagogie/question-libre';

/**
 * The page of a card signs, at render, the hour it serves the one field of the card (its
 * production), and the screen sends that first token with his answer, never the one of a later render of the page
 * (every action revalidates it). The page and its real screen are rendered together; the token is a real one, signed
 * under the fictive secret of the tests (vitest.config.ts), and read back the way the action reads it. Everything
 * around is fictive: the gate, one served card, his facts, the action. No word of a real card.
 */
const { accesMock, cartesMock, deposerMock, rapporterErreur, CARTE } = vi.hoisted(() => ({
  accesMock: vi.fn<() => Promise<{ userId: string; admin?: true }>>(async () => ({
    userId: 'u-fictif',
  })),
  cartesMock: vi.fn<() => Promise<unknown[]>>(async () => [
    { lecon: { carte: 'carte-fictive', videoId: '900000001' } },
  ]),
  deposerMock: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  rapporterErreur: vi.fn(),
  /** The one block of the fictive card: its production, read by the real grammar. */
  CARTE: '::: question-libre id=production-fictive\nUne consigne fictive de production.\n:::\n',
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: accesMock }));
vi.mock('@/lib/pedagogie/changer-preference', () => ({ suiviDuMembre: async () => false }));
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: cartesMock }));
vi.mock('@/lib/pedagogie/faits', () => ({
  faitsDuMembre: async () => ({ sousUnites: new Set<string>() }),
}));
// The real module, `assembler` driven: what a member reads of the card is its one production block.
vi.mock('@/lib/pedagogie/lecon/schema', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/lecon/schema')>();
  return { ...vrai, assembler: () => vrai.lireCarte(CARTE) };
});
vi.mock('@/lib/pedagogie/illustrations', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/illustrations')>()),
  lireIllustrations: async () => ({ entrees: [], versions: {} }),
  momentDeLaCarte: () => null,
  MOMENT_DE_CARTE: {},
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur }));
// The action of the card, as the screen tests replace it (carte-ecran-dom.test.tsx).
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  deposerProductionAction: deposerMock,
  jouerExerciceAction: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (adresse: string) => {
    throw new Error(`NEXT_REDIRECT ${adresse}`);
  },
}));

import CartePage from './page';

/** The member the fake gate returns: the token is signed for him, and read for him. */
const USER = 'u-fictif';
const MODULE = MODULES[0] as ModuleId;
/** The key the action reads the answer under, derived by the same grammar as the page's. */
const CLE = productionDeLaCarte(MODULE, lireCarte(CARTE))!.questionKey;
/** The page is served at T1, then rendered again at T2, before his answer leaves. */
const T1 = new Date('2026-03-02T10:00:00.000Z');
const T2 = new Date('2026-03-02T10:04:00.000Z');

const ouvrir = (carte = 'carte-fictive') =>
  CartePage({ params: Promise.resolve({ module: MODULE, carte }) });
const ecrireEtEnvoyer = (c: HTMLElement, texte: string) => {
  fireEvent.change(c.querySelector('textarea')!, { target: { value: texte } });
  fireEvent.submit(c.querySelector('form')!);
};
/** What the screen handed to the action, its first call. */
const envoye = () =>
  deposerMock.mock.calls[0]![0] as { questionKey?: unknown; affichage?: unknown };
/** The hour a token carries for this member and this target, read as the action reads it, or null. */
const heure = (jeton: unknown, cible: string) =>
  heureAffichage(jeton, USER, cible)?.toISOString() ?? null;
/** The tree the page returns, read where it hands the token to the screen. */
type Servie = { props: { children: { props: { question: { affichage?: unknown } } } } };

describe('l ordre des cartes', () => {
  const DEUX = ['carte-fictive', 'carte-seconde'].map((carte) => ({
    lecon: { carte, videoId: '900000001' },
  }));
  afterEach(() => {
    cleanup();
  });

  it('une carte au-dela de la premiere non franchie renvoie le membre a celle-ci', async () => {
    cartesMock.mockImplementationOnce(async () => DEUX);
    await expect(ouvrir('carte-seconde')).rejects.toThrow(
      `NEXT_REDIRECT /formation/${MODULE}/carte-fictive`,
    );
  });

  it('le proprietaire ouvre la carte qu un membre a ratee, meme s il n a pas franchi celles d avant', async () => {
    cartesMock.mockImplementationOnce(async () => DEUX);
    accesMock.mockImplementationOnce(async () => ({ userId: 'admin-fictif', admin: true }));
    const servie = (await ouvrir('carte-seconde')) as unknown as {
      props: { children: { props: { numero: number; cle: string } } };
    };
    expect(servie.props.children.props).toMatchObject({ numero: 2, cle: 'carte-seconde' });
  });
});

describe('la page d une carte date sa production a l heure ou elle la sert', () => {
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    deposerMock.mockReset();
    rapporterErreur.mockReset();
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it('production de la carte : la page signe l heure ou elle sert le champ, sous la cle de la production et le moment carte, et le membre l envoie avec sa reponse', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T1);
    deposerMock.mockResolvedValue({ ok: true });
    const { container } = render(await ouvrir());
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(envoye()).toMatchObject({ questionKey: CLE });
    expect(heure(envoye().affichage, CIBLES.ecrit(CLE, 'carte'))).toBe(T1.toISOString());
    // Another moment of the same key, or another key of the same moment: no hour (a page that signs the wrong target).
    expect(heure(envoye().affichage, CIBLES.ecrit(CLE, 'apres'))).toBeNull();
    expect(heure(envoye().affichage, CIBLES.ecrit(`${MODULE}.autre-fictive`, 'carte'))).toBeNull();
    expect(rapporterErreur).not.toHaveBeenCalled();
  });

  it('production de la carte : la page rendue de nouveau plus tard avant l envoi, la reponse part toujours avec l heure de la premiere page, jamais celle de la relecture', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T1);
    deposerMock.mockResolvedValue({ ok: true });
    const { container, rerender } = render(await ouvrir());
    vi.setSystemTime(T2);
    const relue = await ouvrir();
    // The new render does carry a fresh token, of T2: the screen has one to ignore.
    const servi = (relue as unknown as Servie).props.children.props.question.affichage;
    expect(heure(servi, CIBLES.ecrit(CLE, 'carte'))).toBe(T2.toISOString());
    rerender(relue);
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(heure(envoye().affichage, CIBLES.ecrit(CLE, 'carte'))).toBe(T1.toISOString());
    expect(heure(envoye().affichage, CIBLES.ecrit(CLE, 'carte'))).not.toBe(T2.toISOString());
  });
});
