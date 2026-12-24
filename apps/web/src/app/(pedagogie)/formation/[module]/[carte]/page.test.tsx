// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { nomDesBrouillons } from '@/lib/pedagogie/empreinte';
import { cleCarte } from '@/lib/pedagogie/evenements';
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
const { accesMock, cartesMock, deposerMock, rapporterErreur, CARTE, servie } = vi.hoisted(() => ({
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
  /** What follows the production, the cards he has done, and whether he reached the cards of the module. */
  servie: { tete: '', suite: '', faites: new Set<string>(), atteinte: true },
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: accesMock }));
vi.mock('@/lib/pedagogie/changer-preference', () => ({ suiviDuMembre: async () => 0 }));
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: cartesMock }));
vi.mock('@/lib/pedagogie/faits', () => ({
  faitsDuMembre: async () => ({
    entreeVue: true,
    actes: servie.atteinte
      ? { 'independance-education': { soumis: new Set(['video']), videoValidee: true } }
      : {},
    sousUnites: servie.faites,
  }),
}));
// The real module, `assembler` driven: what a member reads of the card is its one production block.
vi.mock('@/lib/pedagogie/lecon/schema', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/lecon/schema')>();
  return { ...vrai, assembler: () => vrai.lireCarte(servie.tete + CARTE + servie.suite) };
});
vi.mock('@/lib/pedagogie/illustrations', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/illustrations')>()),
  lireIllustrations: async () => ({ entrees: [], versions: {} }),
  momentDeLaCarte: () => null,
  MOMENT_DE_CARTE: {},
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur }));
/** The journal of the member, read by a card in scene alone. */
const journalMock = vi.hoisted(() => vi.fn(async (_: unknown): Promise<unknown[]> => []));
/** The sentence he may have added to a card crossed by the hand. */
const phraseMock = vi.hoisted(() => vi.fn(async (_: unknown): Promise<unknown> => null));
vi.mock('@/lib/db', () => ({
  db: {
    learningEvent: { findMany: journalMock },
    formationFreeAnswer: { findUnique: phraseMock },
  },
}));
/** The owner's answer under his: nothing drawn, as the setting off, until a test hands one. */
const eliottMock = vi.hoisted(() => vi.fn(async (_: unknown): Promise<ReactNode> => null));
vi.mock('@/components/pedagogie/reponse-eliott', () => ({ ReponseEliottCarte: eliottMock }));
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

describe('un module dont les cartes ne sont pas encore ouvertes', () => {
  afterEach(() => {
    servie.atteinte = true;
    cleanup();
  });

  it('sa premiere carte, ouverte par son adresse, renvoie le membre a la formation', async () => {
    servie.atteinte = false;
    await expect(ouvrir()).rejects.toThrow(/^NEXT_REDIRECT \/formation$/);
  });

  it('le proprietaire la lit', async () => {
    servie.atteinte = false;
    accesMock.mockImplementationOnce(async () => ({ userId: 'admin-fictif', admin: true }));
    const { container } = render(await ouvrir());
    expect(container.querySelector('textarea')).not.toBeNull();
  });
});

describe('la réponse d’Eliott', () => {
  afterEach(() => {
    servie.faites = new Set();
    cleanup();
  });

  it('lue pour CE membre et CETTE question, elle est sous la sienne et avant la carte suivante', async () => {
    servie.faites = new Set([cleCarte(MODULE, 'carte-fictive')]);
    eliottMock.mockResolvedValueOnce(<p id="mot-fictif">Mot fictif</p>);
    const { container } = render(await ouvrir());
    expect(eliottMock).toHaveBeenLastCalledWith({ userId: USER, questionKey: CLE });
    const mot = container.querySelector('#mot-fictif')!;
    const suit = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(suit(container.querySelector('textarea')!, mot)).toBe(true);
    expect(suit(mot, container.querySelector('.fx-carte-pied')!)).toBe(true);
    // Out of the body whose reading is measured.
    expect(mot.closest('.fx-carte-corps')).toBeNull();
  });
});

describe('ses gestes d un autre jour', () => {
  /** A card in scene, invented: one number, then the moment where he writes. */
  const SCENE =
    '::: scene acteur=lumieres\nCent graines.\n@donnees {"etats":{"combien":{},"ecrit":{}}}\n:::\n\n::: moment id=combien\n# Combien ?\n@nombre min=0 max=100 depart=10 sur 100 | Ton estimation\n:::\n\n::: moment id=ecrit\n# Écris-la.\n:::\n\n';
  const props = async () =>
    ((await ouvrir()) as unknown as { props: { children: { props: Record<string, unknown> } } })
      .props.children.props;
  afterEach(() => {
    servie.tete = '';
    journalMock.mockReset().mockResolvedValue([]);
    rapporterErreur.mockReset();
    vi.unstubAllGlobals();
    cleanup();
    window.localStorage.clear();
  });

  it('une carte qui n est pas une scene ne lit rien de plus', async () => {
    expect(await props()).not.toHaveProperty('gestes');
    expect(journalMock).not.toHaveBeenCalled();
  });

  it('une carte en scene les retrouve, les siens et ceux de cette carte', async () => {
    servie.tete = SCENE;
    journalMock.mockImplementation(async (q) =>
      (q as { where: { unitKey?: string } }).where.unitKey
        ? [
            {
              payload: {
                exercice: 'scene',
                moment: 'combien',
                valeurs: { combien: 70 },
                version: 1,
              },
              contentHash: undefined,
            },
          ]
        : [],
    );
    expect(await props()).toMatchObject({ gestes: { combien: 70 } });
    for (const [q] of journalMock.mock.calls)
      expect((q as { where: { userId: string } }).where.userId).toBe(USER);
    const { container } = render(await ouvrir());
    // It opens where he was: past his number, which stands where he left it one step back.
    const titre = () =>
      container.querySelector('.fx-scene-moment[data-la] [data-titre]')!.textContent;
    await waitFor(() => expect(titre()).toBe('Écris-la.'));
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await waitFor(() =>
      expect(container.querySelector<HTMLInputElement>('input[type="range"]')!.value).toBe('70'),
    );
  });

  it('sa phrase d un autre jour est dans son champ, telle qu il l a ecrite ; sans elle, le champ est a lui', async () => {
    servie.tete =
      '::: scene acteur=lumieres\nCent graines.\n@donnees {"etats":{"choix":{},"fin":{}}}\n:::\n\n::: moment id=choix\n# Où ?\n@touche Ici\n@touche Là\n:::\n\n';
    servie.suite = '\n::: moment id=fin\n# À toi.\n:::\n';
    phraseMock.mockResolvedValueOnce({ answerText: 'Ma phrase fictive.' });
    const champ = async () => {
      const { container } = render(await ouvrir());
      const { value, readOnly } = container.querySelector('textarea')!;
      return [value, readOnly];
    };
    expect(await champ()).toEqual(['Ma phrase fictive.', true]);
    expect(phraseMock.mock.calls[0]![0]).toMatchObject({
      where: { userId_questionKey_moment: { userId: USER, questionKey: CLE, moment: 'carte' } },
    });
    cleanup();
    expect(await champ()).toEqual(['', false]);
    servie.suite = '';
  });

  it('une lecture qui casse se rapporte, et la carte s ouvre quand meme', async () => {
    servie.tete = SCENE;
    journalMock.mockRejectedValue(new Error('base coupee'));
    expect(await props()).not.toHaveProperty('gestes');
    expect(rapporterErreur).toHaveBeenCalledWith('formation.read', expect.any(Error));
  });

  it('ce qui attendait dans ce navigateur part a l ouverture de sa page, jamais ce qu un autre y a laisse', async () => {
    const envois: string[] = [];
    vi.stubGlobal('fetch', async (_: string, init: { body: string }) => {
      envois.push((JSON.parse(init.body) as { nom: string }).nom);
      return Response.json({ ok: true });
    });
    const laisse = (qui: string) => {
      const nom = nomDesBrouillons(qui);
      window.localStorage.setItem(
        `fx-geste:${nom}:carte.m`,
        JSON.stringify({ nom, evenement: { occurredAt: new Date().toISOString() } }),
      );
    };
    laisse(USER);
    laisse('u-autre');
    render(await ouvrir());
    await waitFor(() => expect(window.localStorage.length).toBe(1));
    expect(envois).toEqual([nomDesBrouillons(USER)]);
    expect(window.localStorage.key(0)).toContain(nomDesBrouillons('u-autre'));
  });
});

describe('un onglet partage', () => {
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
  });

  it('la reponse commencee par un membre ne se montre jamais a un autre, et l attend encore quand il revient', async () => {
    const champ = (c: HTMLElement) => c.querySelector('textarea')!;
    const premier = render(await ouvrir());
    fireEvent.change(champ(premier.container), { target: { value: 'Texte du premier.' } });
    cleanup();
    accesMock.mockImplementationOnce(async () => ({ userId: 'u-autre' }));
    const second = render(await ouvrir());
    expect(champ(second.container).value).toBe('');
    // The recovery of the layout, which runs before React, reads the same key: his own too.
    expect(champ(second.container).getAttribute('data-fx-brouillon')).toBeTruthy();
    expect(
      window.sessionStorage.getItem(champ(second.container).getAttribute('data-fx-brouillon')!),
    ).toBeNull();
    cleanup();
    const retour = render(await ouvrir());
    expect(champ(retour.container).value).toBe('Texte du premier.');
    // The name of the key says nothing of him.
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain(USER);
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

describe('le corrige de la carte', () => {
  const REPONSE = 'Une reponse fictive qui tient.';
  const lue = async () => {
    const { container } = render(await ouvrir());
    return container.textContent ?? '';
  };
  afterEach(() => {
    servie.suite = '';
    servie.faites = new Set();
  });

  it('une reponse de detresse enregistree : l aide reste quand la page revient avec le corrige', async () => {
    servie.suite = `\n::: corrige id=production-fictive\n${REPONSE}\n:::\n`;
    deposerMock.mockResolvedValue({ ok: true, crisisLevel: 'high' });
    const { container, rerender } = render(await ouvrir());
    ecrireEtEnvoyer(container, 'Un texte fictif.');
    await waitFor(() => expect(container.querySelector('.fx-aide')).not.toBeNull());
    servie.faites = new Set([`${MODULE}.carte.carte-fictive`]);
    rerender(await ouvrir());
    expect(container.textContent).toContain(REPONSE);
    expect(container.querySelector('.fx-aide a[href="tel:15"]')).not.toBeNull();
  });

  it('avant sa reponse, la page ne le porte nulle part ; apres, il est sous sa question', async () => {
    servie.suite = `\n::: corrige id=production-fictive\n${REPONSE}\n- Un.\n- Deux.\n- Trois.\n:::\n`;
    expect(JSON.stringify(await ouvrir())).not.toContain(REPONSE);
    expect(await lue()).not.toContain(REPONSE);
    cleanup();
    servie.faites = new Set([cleCarte(MODULE, 'carte-fictive')]);
    expect(await lue()).toContain(REPONSE);
  });
});
