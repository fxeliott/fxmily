// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { refresh, tenterTest, tenterRevision } = vi.hoisted(() => ({
  refresh: vi.fn(),
  tenterTest: vi.fn(),
  tenterRevision: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  deposerLettreAction: vi.fn(),
  deposerSiAlorsAction: vi.fn(),
  tenterTestAction: tenterTest,
  declarerVisionnageAction: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/revoir/actions', () => ({
  tenterRevisionAction: tenterRevision,
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { COPY } from '@/lib/pedagogie/copy';
import { TraceSchema, type Trace } from '@/lib/pedagogie/traces';
import { ADRESSE_GESTE } from '@/lib/pedagogie/vue-parcours';

import { TestDeNotion } from './fin-du-module';
import { Revision } from './revision';

// The test of a module and a review, opened then left or sent, in their true screens. FICTIVE questions only.
const CLE_TEST = 'independance-education.test-de-notion';
const CLE_REVISION = 'independance-education.revision';
const ITEMS = [
  { id: 't-fictif-1', enonce: 'Enonce fictif un', options: ['Option A', 'Option B'] },
  { id: 't-fictif-2', enonce: 'Enonce fictif deux', options: ['Option C', 'Option D', 'Option E'] },
];
const QUESTION = {
  id: 'q-fictive',
  enonce: 'Une question fictive.',
  options: ['Un', 'Deux', 'Trois'],
};
const CORRECTION = {
  itemId: 'q-fictive',
  reussie: true,
  reponse: 'Un',
  explication: 'Explication fictive.',
  ancre: null,
};

const page = { etat: 'visible' as DocumentVisibilityState };
const envois = vi.fn((..._args: unknown[]) => Promise.resolve({ ok: true, status: 204 }));
/** The traces sent, each one judged by the contract of the server. */
const traces = (): Trace[] =>
  envois.mock.calls.map(([adresse, init]) => {
    expect(adresse).toBe(ADRESSE_GESTE);
    return TraceSchema.parse(
      (JSON.parse((init as { body: string }).body) as { trace: unknown }).trace,
    );
  });
const fins = () =>
  traces().map((t) => (t.kind === 'ecran' ? [t.unitKey, t.mesure.cause] : [t.kind]));

const choisir = (option: string) => {
  const radio = screen.getByLabelText(option);
  fireEvent.click(radio);
  const pastille = radio.closest('fieldset')?.querySelector('input[value="plutot"]');
  if (pastille) fireEvent.click(pastille);
};
const repondreAuTest = () => {
  choisir('Option A');
  choisir('Option C');
  // All his answers first: the one screen the test is sent from.
  fireEvent.click(document.querySelector('button.fx-scene-ou')!);
  fireEvent.click(screen.getByRole('button', { name: COPY['test.valider'] }));
};

beforeEach(() => {
  vi.clearAllMocks();
  page.etat = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => page.etat });
  vi.stubGlobal('fetch', envois);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('le test d un module et une revision, suivis comme une carte', () => {
  it('le test ouvert puis quitte : une ligne, sa cause, ses questions pour blocs', () => {
    const { container, unmount } = render(
      <TestDeNotion items={ITEMS} cleEtape={CLE_TEST} suivi={CLE_TEST} />,
    );
    const questions = [...container.querySelectorAll('fieldset')];
    expect(questions.map((q) => q.getAttribute('data-bloc'))).toEqual(['1', '2']);
    expect(container.querySelectorAll('[data-bloc]')).toHaveLength(2);
    expect(envois).not.toHaveBeenCalled();
    unmount();
    expect(fins()).toEqual([[CLE_TEST, 'quittee']]);
    expect(traces()[0]).toMatchObject({ mesure: { blocsTotal: 2 } });
  });

  it('le test envoye : la ligne dit envoyee, jamais un abandon ; un envoi refuse puis quitte reste un abandon', async () => {
    tenterTest.mockResolvedValue({ ok: true, resultats: [] });
    const sent = render(<TestDeNotion items={ITEMS} cleEtape={CLE_TEST} suivi={CLE_TEST} />);
    repondreAuTest();
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    sent.unmount();
    expect(fins()).toEqual([[CLE_TEST, 'envoyee']]);
    envois.mockClear();
    tenterTest.mockResolvedValue({ ok: false, error: 'invalid_input' });
    const refuse = render(<TestDeNotion items={ITEMS} cleEtape={CLE_TEST} suivi={CLE_TEST} />);
    repondreAuTest();
    await waitFor(() => expect(tenterTest).toHaveBeenCalledTimes(2));
    await act(async () => {});
    refuse.unmount();
    expect(fins()).toEqual([[CLE_TEST, 'quittee']]);
  });

  it('envoye, puis la page rechargee ou cachee avant ses corrections : jamais un abandon', async () => {
    tenterTest.mockResolvedValue({ ok: true, resultats: [] });
    // The reload of the safety net (`armerFilet`) is a `pagehide` while the form is still there.
    for (const rechargee of [true, false]) {
      envois.mockClear();
      refresh.mockClear();
      const { unmount } = render(
        <TestDeNotion items={ITEMS} cleEtape={CLE_TEST} suivi={CLE_TEST} />,
      );
      repondreAuTest();
      await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
      if (rechargee) window.dispatchEvent(new Event('pagehide'));
      else {
        page.etat = 'hidden';
        document.dispatchEvent(new Event('visibilitychange'));
      }
      unmount();
      expect(fins()).toEqual([[CLE_TEST, 'envoyee']]);
    }
  });

  it('cachee pendant un envoi qui se perd, revenu, puis parti : sa derniere ligne est un depart', async () => {
    let perdre: (r: unknown) => void = () => {};
    tenterTest.mockReturnValue(
      new Promise((r) => {
        perdre = r;
      }),
    );
    const { unmount } = render(<TestDeNotion items={ITEMS} cleEtape={CLE_TEST} suivi={CLE_TEST} />);
    repondreAuTest();
    await waitFor(() => expect(tenterTest).toHaveBeenCalledTimes(1));
    page.etat = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => perdre({ ok: false, error: 'unknown' }));
    page.etat = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    unmount();
    expect(fins()).toEqual([
      [CLE_TEST, 'envoyee'],
      [CLE_TEST, 'quittee'],
    ]);
  });

  it('une revision envoyee : une ligne, et sa correction lue n est jamais mesuree', async () => {
    tenterRevision.mockResolvedValue({ ok: true, correction: CORRECTION });
    const { container, unmount } = render(
      <Revision question={QUESTION} pourquoi="Une ligne fictive." suivi={CLE_REVISION} />,
    );
    fireEvent.click(screen.getByLabelText('Un'));
    await act(async () => {
      fireEvent.submit(container.querySelector('form')!);
    });
    await screen.findByText(COPY['carte.test.juste']);
    expect(fins()).toEqual([[CLE_REVISION, 'envoyee']]);
    window.dispatchEvent(new Event('pagehide'));
    unmount();
    expect(envois).toHaveBeenCalledTimes(1);
  });

  it('une revision, page cachee puis quittee : la cause est la page cachee', () => {
    const { unmount } = render(
      <Revision question={QUESTION} pourquoi="Une ligne fictive." suivi={CLE_REVISION} />,
    );
    page.etat = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    unmount();
    expect(fins()).toEqual([[CLE_REVISION, 'cachee']]);
  });

  it('sans accord : aucun ecouteur de plus, aucun repere dans la page, rien d envoye', () => {
    const ecoute = vi.spyOn(window, 'addEventListener');
    const { container, unmount } = render(<TestDeNotion items={ITEMS} cleEtape={CLE_TEST} />);
    expect(ecoute.mock.calls.map((c) => c[0])).not.toContain('pagehide');
    expect(container.querySelector('[data-bloc], span[hidden]')).toBeNull();
    window.dispatchEvent(new Event('pagehide'));
    unmount();
    expect(envois).not.toHaveBeenCalled();
    ecoute.mockRestore();
  });

  it('un envoi de mesure qui echoue ne change rien a sa reponse', async () => {
    envois.mockImplementationOnce(() => Promise.reject(new Error('hors ligne')));
    tenterRevision.mockResolvedValue({ ok: true, correction: CORRECTION });
    const { container } = render(
      <Revision question={QUESTION} pourquoi="Une ligne fictive." suivi={CLE_REVISION} />,
    );
    fireEvent.click(screen.getByLabelText('Un'));
    await act(async () => {
      fireEvent.submit(container.querySelector('form')!);
    });
    expect(await screen.findByText(COPY['carte.test.juste'])).toBeTruthy();
    expect(envois).toHaveBeenCalledTimes(1);
  });
});
