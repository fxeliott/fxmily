// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

const { libreMock, autoMock, declarerMock, seanceMock, refreshMock } = vi.hoisted(() => ({
  libreMock: vi.fn<(...a: unknown[]) => Promise<unknown>>(),
  autoMock: vi.fn<(...a: unknown[]) => Promise<unknown>>(),
  declarerMock: vi.fn<(...a: unknown[]) => Promise<unknown>>(),
  seanceMock: vi.fn<(...a: unknown[]) => Promise<unknown>>(),
  refreshMock: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  deposerQuestionLibreAction: libreMock,
  deposerAutoEvaluationAction: autoMock,
  declarerVisionnageAction: declarerMock,
  deposerSeanceAction: seanceMock,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { AutoEvaluationEtape } from './auto-evaluation';
import { EcranRetenu } from './ecran-retenu';
import { useFiletDuContinuer } from './filet-ecran';
import { RetourDeSeanceRetenu } from './ouverture-module';
import { PorteVideo } from './porte-video';
import { QuestionApres } from './question-apres';

/**
 * The four « Continuer » that release their held screen and read the page again. The page's
 * update may never land ; released, the screen then stays, its « Continuer » dead. Each screen is rendered in its
 * boundary, as the page renders it: « frozen » is the page that never comes (the boundary keeps receiving the screen),
 * « gone on » is the page that came with the action (the boundary no longer receives it). Fictive texts only.
 */
/** ATTENTE_CONTINUER_MS written out: the red pass plays these tests on the code without the safety net. */
const DELAI = 8_000;
const reload = vi.fn();
const vider = () =>
  act(async () => {
    for (let i = 0; i < 50; i++) await Promise.resolve();
  });
const avancer = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const continuer = () => screen.getByRole('button', { name: COPY['etape.continuer'] });
const sansContinuer = () => screen.queryByRole('button', { name: COPY['etape.continuer'] });
const ecrire = (c: HTMLElement, texte: string) => {
  const zone = c.querySelector('textarea')!;
  fireEvent.change(zone, { target: { value: texte } });
  fireEvent.submit(zone.closest('form')!);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('location', Object.assign(new URL(window.location.href), { reload }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const m of [libreMock, autoMock, declarerMock, seanceMock, refreshMock, reload])
    m.mockReset();
  window.sessionStorage.clear();
});

const APRES = {
  questionKey: 'independance-education.question-fictive',
  enonce: 'Apres inventee ?',
  enonceVu: 'f'.repeat(64),
  cleEtape: 'independance-education.question-libre',
};
const OBJ = [
  { id: 'independance-education.objectif-fictif-a', contenu: 'Objectif invente A' },
  { id: 'independance-education.objectif-fictif-b', contenu: 'Objectif invente B' },
];
const CLES = {
  cleVideo: 'independance-education.video.1',
  cleEtape: 'independance-education.video',
};
const ITEMS = [
  {
    id: 'q-fictive-1',
    enonce: 'Question inventee ?',
    options: ['Option A inventee', 'Option B inventee'],
  },
];
const M2 = 'parametres-tradingview' as const;
const SEANCE = {
  phrase: 'Si je doute, alors je ne prends rien (phrase inventee).',
  enonce: 'Une consigne fictive du retour.',
  enonceVu: 'e'.repeat(64),
};
const validee = (etapeFaite: boolean) => ({
  ok: true,
  reussie: true,
  porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
  etapeFaite,
});

type Ecran = {
  readonly nom: string;
  /** The page as the server renders it: the screen in its boundary while served, the boundary alone after. */
  readonly page: (servi: boolean) => ReactElement;
  readonly action: Mock<(...a: unknown[]) => Promise<unknown>>;
  readonly rangee: unknown;
  readonly refus: unknown;
  /** The member's gestures, up to the send. */
  readonly envoyer: (c: HTMLElement) => void;
};
const QUESTION: Ecran = {
  nom: 'la question apres',
  page: (servi) => <EcranRetenu>{servi ? <QuestionApres {...APRES} /> : null}</EcranRetenu>,
  action: libreMock,
  rangee: { ok: true },
  refus: { ok: false, error: 'step_closed' },
  envoyer: (c) => ecrire(c, 'Texte invente'),
};
const AUTO: Ecran = {
  nom: 'l auto-evaluation',
  page: (servi) => (
    <EcranRetenu>
      {servi ? (
        <AutoEvaluationEtape objectifs={OBJ} cleEtape="independance-education.auto-evaluation" />
      ) : null}
    </EcranRetenu>
  ),
  action: autoMock,
  rangee: { ok: true },
  refus: { ok: false, error: 'step_closed' },
  envoyer: () => {
    for (const r of screen.getAllByRole('radio', { name: COPY['carte.auto-eval.pas-encore'] }))
      fireEvent.click(r);
    fireEvent.click(screen.getByRole('button', { name: COPY['auto-evaluation.ranger'] }));
  },
};
const PORTE: Ecran = {
  nom: 'la porte de la video',
  page: (servi) => (
    <EcranRetenu>{servi ? <PorteVideo {...CLES} questions={ITEMS} /> : null}</EcranRetenu>
  ),
  action: declarerMock,
  rangee: validee(true),
  refus: { ok: false, error: 'invalid_input' },
  envoyer: () => {
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    fireEvent.click(screen.getByLabelText('Option A inventee'));
    fireEvent.click(screen.getByRole('button', { name: COPY['certitude.certain'] }));
  },
};
const RETOUR: Ecran = {
  nom: 'son retour de seance',
  page: (servi) => <RetourDeSeanceRetenu module={M2} seance={servi ? SEANCE : null} />,
  action: seanceMock,
  rangee: { ok: true },
  refus: { ok: false, error: 'invalid_input' },
  envoyer: () => fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] })),
};

describe.each([QUESTION, AUTO, PORTE, RETOUR])('le filet du « Continuer » de $nom', (e) => {
  it('la page ne vient pas : son « Continuer » reste, un seul rechargement au bout du delai, et pas avant', async () => {
    e.action.mockResolvedValue(e.rangee);
    const { container } = render(e.page(true));
    e.envoyer(container);
    await vider();
    expect(e.action).toHaveBeenCalledTimes(1);
    fireEvent.click(continuer());
    expect(refreshMock).toHaveBeenCalledTimes(1);
    // The frozen screen: released, still served, its « Continuer » still offered.
    expect(continuer()).toBeTruthy();
    await avancer(DELAI - 1);
    expect(reload).not.toHaveBeenCalled();
    await avancer(1);
    expect(reload).toHaveBeenCalledTimes(1);
    await avancer(DELAI * 5);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('la page est venue avec l action : « Continuer » rend la suite, aucun rechargement', async () => {
    const r = render(e.page(true));
    e.action.mockImplementationOnce(async () => {
      r.rerender(e.page(false));
      return e.rangee;
    });
    e.envoyer(r.container);
    await vider();
    fireEvent.click(continuer());
    expect(sansContinuer()).toBeNull();
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('la page arrive apres « Continuer », avant le delai : aucun rechargement', async () => {
    e.action.mockResolvedValue(e.rangee);
    const r = render(e.page(true));
    e.envoyer(r.container);
    await vider();
    fireEvent.click(continuer());
    await avancer(DELAI - 1);
    r.rerender(e.page(false));
    expect(sansContinuer()).toBeNull();
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('un refus : aucun « Continuer », aucun rechargement', async () => {
    e.action.mockResolvedValue(e.refus);
    const { container } = render(e.page(true));
    e.envoyer(container);
    await vider();
    expect(e.action).toHaveBeenCalledTimes(1);
    expect(sansContinuer()).toBeNull();
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('le membre a quitte la page avant le delai : aucun rechargement de la page ou il est alle', async () => {
    e.action.mockResolvedValue(e.rangee);
    const { container, unmount } = render(e.page(true));
    e.envoyer(container);
    await vider();
    fireEvent.click(continuer());
    unmount();
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('jamais par-dessus l aide en cas de detresse : elle ne vit que dans l etat de la page', () => {
  it.each([
    ['la question apres', QUESTION, libreMock],
    ['son retour de seance, une ligne', RETOUR, seanceMock],
  ])(
    '%s rangee avec un niveau de crise : l aide reste, aucun rechargement',
    async (_, ecran, action) => {
      action.mockResolvedValue({ ok: true, crisisLevel: 'high' });
      const { container } = render(ecran.page(true));
      ecrire(container, 'Texte fictif.');
      await vider();
      expect(container.querySelector('.fx-aide')).not.toBeNull();
      fireEvent.click(continuer());
      await avancer(DELAI * 2);
      expect(reload).not.toHaveBeenCalled();
      expect(container.querySelector('.fx-aide')).not.toBeNull();
    },
  );
});

// The next part sets a timer of its own: the count of timers proves nothing here (it was red on it).
it('la porte, une partie de deux : son « Continuer » ne relit aucune page et ne recharge jamais', async () => {
  declarerMock.mockResolvedValue(validee(false));
  const { container } = render(PORTE.page(true));
  PORTE.envoyer(container);
  await vider();
  fireEvent.click(continuer());
  expect(refreshMock).not.toHaveBeenCalled();
  await avancer(DELAI * 2);
  expect(reload).not.toHaveBeenCalled();
});

/** The shared function alone: its screen stays mounted while what it shows changes. */
function Banc({
  offert,
  aide = false,
  cle = 'premier',
}: {
  offert: boolean;
  aide?: boolean;
  cle?: string;
}) {
  const filet = useFiletDuContinuer();
  return (
    <>
      {offert ? (
        <button key={cle} type="button" onClick={(ev) => filet(ev.currentTarget)}>
          Continuer
        </button>
      ) : (
        <p>La suite</p>
      )}
      {aide ? <div className="fx-aide" /> : null}
    </>
  );
}
const presser = () => fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));

describe('useFiletDuContinuer, le bouton presse pour predicat', () => {
  it('temoin : le bouton toujours la au bout du delai, un rechargement', async () => {
    render(<Banc offert />);
    presser();
    await avancer(DELAI);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('le bouton parti, l ecran toujours monte : aucun rechargement (jamais « encore monte »)', async () => {
    const { rerender } = render(<Banc offert />);
    presser();
    rerender(<Banc offert={false} />);
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('l aide de detresse apparue pendant l attente : aucun rechargement', async () => {
    const { rerender } = render(<Banc offert />);
    presser();
    rerender(<Banc offert aide />);
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('le meme bouton presse encore : un seul filet, compte depuis la premiere pression', async () => {
    render(<Banc offert />);
    const avant = vi.getTimerCount();
    presser();
    await avancer(DELAI / 2);
    presser();
    expect(vi.getTimerCount()).toBe(avant + 1);
    await avancer(DELAI / 2 - 1);
    expect(reload).not.toHaveBeenCalled();
    await avancer(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('un autre bouton presse : le filet d avant est annule, le neuf compte depuis sa pression', async () => {
    const { rerender } = render(<Banc offert />);
    const avant = vi.getTimerCount();
    presser();
    await avancer(DELAI / 2);
    rerender(<Banc offert cle="suivant" />);
    presser();
    expect(vi.getTimerCount()).toBe(avant + 1);
    await avancer(DELAI - 1);
    expect(reload).not.toHaveBeenCalled();
    await avancer(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('l ecran demonte : son minuteur est annule, rien ne reste', () => {
    const { unmount } = render(<Banc offert />);
    const avant = vi.getTimerCount();
    presser();
    expect(vi.getTimerCount()).toBe(avant + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(avant);
  });
});
