// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AideGardee } from './aide-de-crise';
import { BrouillonsDuMembre } from './brouillon-onglet';
import { aideALEcran } from './filet-ecran';
import { COPY } from '@/lib/pedagogie/copy';
import { DerouleChoixSchema } from '@/lib/pedagogie/deroule';
import type { Miroir } from '@/lib/pedagogie/fin-du-module';

const { testMock, siAlorsMock, lettreMock, refreshMock } = vi.hoisted(() => ({
  testMock: vi.fn(),
  siAlorsMock: vi.fn(),
  lettreMock: vi.fn(),
  refreshMock: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  tenterTestAction: testMock,
  deposerSiAlorsAction: siAlorsMock,
  deposerLettreAction: lettreMock,
  declarerVisionnageAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import {
  ATTENTE_CORRECTIONS_MS,
  CorrectionsDuTest,
  MiroirDuModule,
  TestDeNotion,
} from './fin-du-module';

// FICTIVE items: invented texts, never an item of a real bank.
const ITEMS = [
  { id: 't-fictif-1', enonce: 'Enonce fictif un', options: ['Option A', 'Option B'] },
  { id: 't-fictif-2', enonce: 'Enonce fictif deux', options: ['Option C', 'Option D', 'Option E'] },
];
const CLE = 'independance-education.test-de-notion';

// Each answer carries its certitude: choosing an option also picks « Plutôt sûr » under its question.
const choisir = (option: string) => {
  const radio = screen.getByLabelText(option);
  fireEvent.click(radio);
  const pastille = radio.closest('fieldset')?.querySelector('input[value="plutot"]');
  if (pastille) fireEvent.click(pastille);
};
/** From a question, all his answers first: the one screen the test is sent from. */
const valider = () => {
  const toutes = document.querySelector('button.fx-scene-ou');
  if (toutes) fireEvent.click(toutes);
  fireEvent.click(screen.getByRole('button', { name: COPY['test.valider'] }));
};
const envoi = (n: number) =>
  testMock.mock.calls[n]![0] as {
    completion: { eventKey: string; unitKey: string; kind: string };
    seriesId: string;
    reponses: { attemptKey: string; itemId: string; choix: number; deroule?: unknown }[];
  };

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe('L4C-5, the notion test: every served item, nothing of an answer before the attempt', () => {
  it('renders each item and its options as radio choices, and neither an answer nor an explanation', () => {
    const { container } = render(<TestDeNotion items={ITEMS} cleEtape={CLE} />);
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(screen.getByText('Enonce fictif deux')).toBeTruthy();
    expect(container.textContent).not.toMatch(/bonne réponse|Juste|À revoir/u);
    expect(container.querySelector('#etape-test-de-notion')).not.toBeNull();
  });

  it('an empty bank: the named state, no form, no button (no dead control)', () => {
    render(<TestDeNotion items={[]} cleEtape={CLE} />);
    expect(screen.getByRole('status').textContent).toBe(COPY['test.indisponible']);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('melange : le test montre l ordre tire, envoie le rang de la banque, et une page relue ne deplace rien', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    const servis = (essai: number) => [
      { ...ITEMS[1]!, melange: { graine: 'graine-fictive', essai } },
    ];
    const montrees = () =>
      [...document.querySelectorAll('.fx-porte-option')].map((l) => l.textContent);
    const { rerender } = render(<TestDeNotion items={servis(1)} cleEtape={CLE} />);
    expect(montrees()).toEqual(['Option E', 'Option D', 'Option C']);
    expect(
      [...document.querySelectorAll<HTMLInputElement>('.fx-porte-option input')].map(
        (r) => r.value,
      ),
    ).toEqual(['2', '1', '0']);
    rerender(<TestDeNotion items={servis(3)} cleEtape={CLE} />);
    expect(montrees()).toEqual(['Option E', 'Option D', 'Option C']);
    choisir('Option E');
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(1));
    expect(envoi(0).reponses.map((r) => [r.itemId, r.choix])).toEqual([['t-fictif-2', 2]]);
  });

  it('a missing choice is said and nothing is sent', () => {
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} />);
    choisir('Option A');
    valider();
    expect(testMock).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe(COPY['test.manquant']);
  });

  it('sends the whole series once, each item with its own key, then the server renders the rest', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} />);
    choisir('Option B');
    choisir('Option E');
    valider();
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
    const e = envoi(0);
    expect(e.completion).toMatchObject({ kind: 'unite_completee', unitKey: CLE });
    expect(e.reponses.map((r) => [r.itemId, r.choix])).toEqual([
      ['t-fictif-1', 1],
      ['t-fictif-2', 2],
    ]);
    expect(new Set(e.reponses.map((r) => r.attemptKey)).size).toBe(2);
  });

  it('the series token the page signed goes back with the series, at the level of the series', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} affichage="jeton-fictif-serie" />);
    choisir('Option B');
    choisir('Option E');
    valider();
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
    expect(envoi(0)).toMatchObject({ affichage: 'jeton-fictif-serie' });
    expect(envoi(0).reponses.filter((r: Record<string, unknown>) => 'affichage' in r)).toEqual([]);
  });

  it('la serie part avec le premier jeton de sa page, jamais celui d une relecture', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    const { rerender } = render(
      <TestDeNotion items={ITEMS} cleEtape={CLE} affichage="jeton-fictif-premier" />,
    );
    rerender(<TestDeNotion items={ITEMS} cleEtape={CLE} affichage="jeton-fictif-relecture" />);
    choisir('Option B');
    choisir('Option E');
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(1));
    expect(envoi(0)).toMatchObject({ affichage: 'jeton-fictif-premier' });
  });

  it('no token from the page (its signature failed), the series goes without one', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} affichage={undefined} />);
    choisir('Option B');
    choisir('Option E');
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(1));
    expect(envoi(0)).not.toHaveProperty('affichage');
  });

  // Stored, the page has not read itself again yet (slow, or cut): a line says so, the button stays busy.
  it('CARTE S14: stored, the page not read again yet: its line, the button busy, a second press sends nothing', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} />);
    choisir('Option B');
    choisir('Option E');
    valider();
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(COPY['test.envoye']));
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: COPY['test.valider'] }).getAttribute('aria-disabled'),
    ).toBe('true');
    valider();
    expect(testMock).toHaveBeenCalledTimes(1);
  });

  it('a lost send keeps its keys ; a verdict of the server gives new ones', async () => {
    testMock.mockResolvedValueOnce({ ok: false, error: 'unknown' });
    testMock.mockResolvedValueOnce({ ok: false, error: 'invalid_input' });
    testMock.mockResolvedValueOnce({ ok: false, error: 'invalid_input' });
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} />);
    choisir('Option A');
    choisir('Option C');
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(COPY['carte.erreur.inconnue']),
    );
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(COPY['carte.erreur.invalide']),
    );
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(3));
    expect(envoi(1).seriesId).toBe(envoi(0).seriesId);
    expect(envoi(1).completion.eventKey).toBe(envoi(0).completion.eventKey);
    expect(envoi(1).reponses[0]!.attemptKey).toBe(envoi(0).reponses[0]!.attemptKey);
    expect(envoi(2).seriesId).not.toBe(envoi(1).seriesId);
    expect(envoi(2).reponses[0]!.attemptKey).not.toBe(envoi(1).reponses[0]!.attemptKey);
    expect(envoi(1).reponses[0]!.deroule).toMatchObject({ essais: 2 });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('a test opened hidden (a background tab): the item on screen counts one exit, the one shown later counts none', async () => {
    let visibilite: DocumentVisibilityState = 'hidden';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilite,
    });
    try {
      testMock.mockResolvedValue({ ok: true, resultats: [] });
      render(<TestDeNotion items={ITEMS} cleEtape={CLE} />);
      visibilite = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      choisir('Option A');
      choisir('Option C');
      valider();
      await waitFor(() => expect(testMock).toHaveBeenCalledTimes(1));
      // One question a screen: each measure is born when its question shows. Hidden at the display, visible later: one
      // exit for the first, although no event said « hidden » ; the second came once he was there.
      expect(envoi(0).reponses).toHaveLength(ITEMS.length);
      expect(envoi(0).reponses.map((r) => r.deroule)).toEqual([
        expect.objectContaining({ sorties: 1 }),
        expect.objectContaining({ sorties: 0 }),
      ]);
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  it('each item sends its own déroulé: a changed choice counted, never the option given up, accepted by the server schema', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} />);
    // The change is made on the three-option item: on a two-option one, the server keeps no déroulé
    // (formation-actions.test.ts, « une question a deux options ne range aucun deroule »).
    choisir('Option A');
    choisir('Option C');
    choisir('Option D');
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(1));
    const [un, deux] = envoi(0).reponses.map((r) => r.deroule);
    expect(un).toMatchObject({ v: 1, changements: 0, essais: 1 });
    expect(deux).toMatchObject({ v: 1, changements: 1, essais: 1 });
    expect(un).not.toHaveProperty('premierChoix');
    expect(deux).not.toHaveProperty('premierChoix');
    expect(DerouleChoixSchema.safeParse(un).success).toBe(true);
    expect(DerouleChoixSchema.safeParse(deux).success).toBe(true);
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
  });
});

describe('le test survit a un rechargement de la page', () => {
  const MEMBRE = 'membre-fictif';
  const ecran = (p: Partial<Parameters<typeof TestDeNotion>[0]> = {}) =>
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} membre={MEMBRE} {...p} />);
  const cochees = () =>
    screen
      .getAllByRole('radio')
      .filter((r) => (r as HTMLInputElement).checked)
      .map((r) => r.closest('label')!.textContent);
  const PLUTOT = COPY['certitude.plutot'];

  it('ses choix, ses certitudes et ses cles reviennent, et l ecran le dit ; l envoi repris est le meme envoi', async () => {
    testMock.mockRejectedValueOnce(new Error('reseau fictif'));
    ecran();
    expect(screen.getByRole('status').textContent).toBe('');
    choisir('Option B');
    choisir('Option E');
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(1));
    cleanup();
    ecran();
    expect(cochees()).toEqual(['Option B', PLUTOT, 'Option E', PLUTOT]);
    expect(screen.getByRole('status').textContent).toBe(COPY['carte.question.brouillon']);
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(2));
    const cles = (n: number) => ({
      serie: envoi(n).seriesId,
      fin: envoi(n).completion,
      tentatives: envoi(n).reponses.map((r) => [r.itemId, r.choix, r.attemptKey]),
    });
    expect(cles(1)).toEqual(cles(0));
  });

  it('repris puis envoye sans rien retoucher : range, ses reponses restent cochees sous ses yeux', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    ecran();
    choisir('Option B');
    choisir('Option E');
    cleanup();
    ecran();
    valider();
    await waitFor(() => expect(refreshMock).toHaveBeenCalled());
    expect(screen.getByRole('status').textContent).toBe(COPY['test.envoye']);
    expect(cochees()).toEqual(['Option B', PLUTOT, 'Option E', PLUTOT]);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('un rechargement au milieu : ce qui manque se complete, le reste est garde', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    ecran();
    choisir('Option B');
    cleanup();
    ecran();
    choisir('Option C');
    valider();
    await waitFor(() => expect(testMock).toHaveBeenCalledTimes(1));
    expect(envoi(0).reponses.map((r) => [r.itemId, r.choix])).toEqual([
      ['t-fictif-1', 1],
      ['t-fictif-2', 0],
    ]);
  });

  it('enregistre : l onglet ne garde plus rien', async () => {
    testMock.mockResolvedValue({ ok: true, resultats: [] });
    ecran();
    choisir('Option A');
    choisir('Option D');
    expect(window.sessionStorage.length).toBe(1);
    valider();
    await waitFor(() => expect(refreshMock).toHaveBeenCalled());
    expect(window.sessionStorage.length).toBe(0);
  });

  it.each([
    ['une question remplacee', { items: [ITEMS[0]!, { ...ITEMS[1]!, id: 't-fictif-9' }] }],
    [
      'une option reecrite',
      { items: [ITEMS[0]!, { ...ITEMS[1]!, options: ['Option C', 'Option neuve', 'Option E'] }] },
    ],
  ])('%s : le brouillon d avant est oublie', (_, p) => {
    ecran();
    choisir('Option A');
    cleanup();
    ecran(p);
    expect(cochees()).toEqual([]);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('un autre membre, un autre module, un texte illisible : jamais ses choix', () => {
    ecran();
    choisir('Option A');
    for (const p of [{ membre: 'autre-membre' }, { cleEtape: 'autre-module.test-de-notion' }]) {
      cleanup();
      ecran(p);
      expect(cochees()).toEqual([]);
    }
    cleanup();
    const cle = window.sessionStorage.key(0)!;
    for (const illisible of ['{', 'null', '{"serie":"x"}']) {
      window.sessionStorage.setItem(cle, illisible);
      ecran();
      expect(cochees()).toEqual([]);
      cleanup();
    }
  });
});

describe('le miroir du test en dessin : sous le compte, depuis la certitude enregistree de chaque reponse', () => {
  afterEach(cleanup);
  // FICTIVE answers, each with the certainty stored beside it (or none).
  const rep = (n: number, reussie: boolean, certitude?: 'devine' | 'plutot' | 'certain') => ({
    itemId: `t-dessin-${n}`,
    enonce: `Enonce fictif ${n}`,
    reussie,
    reponse: 'Option A',
    explication: 'Explication fictive.',
    ancre: { videoId: 'v-fictif', debutMs: 75_000 },
    ...(certitude ? { certitude } : {}),
  });
  const TROIS = [rep(1, false, 'certain'), rep(2, true, 'certain'), rep(3, true, 'devine')];
  const espaces = (t: string | null | undefined) => (t ?? '').replace(/\s/g, ' ');

  it('sous le compte : sa ligne de « Certain » avec les nombres du test, le dessin, puis une seule legende', () => {
    const { container } = render(<CorrectionsDuTest corrections={TROIS} />);
    const figure = container.querySelector('.fx-test-corrections > figure.fx-calibrage')!;
    expect(container.querySelector('.fx-test-compte')!.nextElementSibling).toBe(figure);
    expect([...figure.children].map((e) => e.getAttribute('class'))).toEqual([
      'fx-calibrage-dit',
      'fx-calibrage-dessin',
      'fx-calibrage-legende',
    ]);
    expect(figure.querySelector('.fx-calibrage-dit')!.textContent).toBe(
      COPY['controle.certitude'].replace('{n}', '2').replace('{m}', '1'),
    );
    expect(espaces(figure.querySelector('figcaption')!.textContent)).toBe(
      'La ligne droite, en bleu : ce que ta certitude annonçait. Plus une ligne tombe, plus tu étais sûr à tort.',
    );
  });

  it('au bout des lignes, les noms des boutons ; une ligne par niveau employe, aucune pour un niveau sans reponse', () => {
    const { container } = render(<CorrectionsDuTest corrections={TROIS} />);
    expect([...container.querySelectorAll('.fx-calibrage-nom')].map((t) => t.textContent)).toEqual([
      COPY['certitude.devine'],
      COPY['certitude.certain'],
    ]);
    expect(container.querySelectorAll('.fx-calibrage-trait')).toHaveLength(2);
    expect(container.querySelectorAll('.fx-calibrage-plan')).toHaveLength(1);
  });

  it('nomme niveau par niveau pour un lecteur d ecran, ses traits caches ; fixe, sans animation', () => {
    const { container } = render(<CorrectionsDuTest corrections={TROIS} />);
    const figure = container.querySelector('figure.fx-calibrage')!;
    expect(espaces(figure.getAttribute('aria-label'))).toBe(
      `${COPY['certitude.devine']} : 1 juste sur 1. ${COPY['certitude.certain']} : 1 juste sur 2.`,
    );
    expect(figure.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(figure.querySelector('animate, animateTransform, animateMotion, set')).toBeNull();
  });

  it('aucune certitude enregistree : ni dessin ni legende, le compte reste', () => {
    const { container } = render(<CorrectionsDuTest corrections={[rep(1, false), rep(2, true)]} />);
    expect(container.querySelector('.fx-calibrage')).toBeNull();
    expect(container.querySelector('figcaption')).toBeNull();
    expect(container.querySelector('.fx-test-compte')).not.toBeNull();
  });

  it('sans « Certain » : le dessin et sa legende, sans la ligne de « Certain »', () => {
    const { container } = render(<CorrectionsDuTest corrections={[rep(1, false, 'plutot')]} />);
    expect(container.querySelector('.fx-calibrage-dessin')).not.toBeNull();
    expect(container.querySelector('.fx-calibrage-legende')).not.toBeNull();
    expect(container.querySelector('.fx-calibrage-dit')).toBeNull();
  });
});

describe('L4C-5, the corrections: after the attempt only, from what the server kept', () => {
  it('says each verdict, the right option by its text, its explanation and its minute', () => {
    render(
      <CorrectionsDuTest
        corrections={[
          {
            itemId: 't-fictif-1',
            enonce: 'Enonce fictif un',
            reussie: false,
            reponse: 'Option B',
            explication: 'Explication fictive.',
            ancre: { videoId: 'v-fictif', debutMs: 75_000 },
          },
        ]}
      />,
    );
    expect(screen.getByText(COPY['carte.test.a-revoir'])).toBeTruthy();
    expect(
      screen.getByText(
        (_, n) =>
          n?.tagName === 'P' &&
          // The answer alone, its label alone right above it.
          n.textContent === 'Option B' &&
          n.previousElementSibling?.textContent === COPY['carte.test.bonne-reponse'],
      ),
    ).toBeTruthy();
    expect(screen.getByText('Explication fictive.')).toBeTruthy();
    expect(screen.getByText(COPY['carte.test.revoir-a'].replace('{temps}', '1:15'))).toBeTruthy();
  });
  const UNE = [
    {
      itemId: 't-fictif-1',
      enonce: 'Enonce fictif un',
      reussie: true,
      reponse: 'Option A',
      explication: 'Explication fictive.',
      ancre: { videoId: 'v-fictif', debutMs: 75_000 },
    },
  ];
  function ApresLEnvoi({ fait, autre }: { fait: boolean; autre?: boolean }) {
    return (
      <>
        {autre ? <input aria-label="Champ fictif" /> : null}
        {fait ? (
          <CorrectionsDuTest corrections={UNE} />
        ) : (
          <button type="button">Envoi fictif</button>
        )}
      </>
    );
  }
  it('arriving after the send, its button gone, the corrections take the focus', async () => {
    const { rerender } = render(<ApresLEnvoi fait={false} />);
    screen.getByRole('button', { name: 'Envoi fictif' }).focus();
    rerender(<ApresLEnvoi fait />);
    const titre = screen.getByRole('heading', { name: COPY['test.corrections'] });
    await waitFor(() => expect(document.activeElement).toBe(titre));
  });
  it('a focus held elsewhere stays where it is', async () => {
    const { rerender } = render(<ApresLEnvoi fait={false} autre />);
    const champ = screen.getByRole('textbox', { name: 'Champ fictif' });
    champ.focus();
    rerender(<ApresLEnvoi fait autre />);
    screen.getByRole('heading', { name: COPY['test.corrections'] });
    await new Promise((r) => setTimeout(r, 0));
    expect(document.activeElement).toBe(champ);
  });
  it('nothing tried: no section at all', () => {
    const { container } = render(<CorrectionsDuTest corrections={[]} />);
    expect(container.innerHTML).toBe('');
  });
  // The explained why on a mistake teaches most (Van der Kleij 2015: 0.49, against 0.32 for the
  // right answer alone and 0.05 for right or wrong alone) ; a folded block may never be opened.
  const A_REVOIR = {
    ...UNE[0]!,
    itemId: 't-fictif-2',
    enonce: 'Enonce fictif deux',
    reussie: false,
    reponse: 'Option C',
    explication: 'Pourquoi fictif a revoir.',
  };
  const numero = (n: number) => COPY['test.corrections.numero'].replace('{numero}', String(n));
  it('« À revoir »: its number, verdict, statement, right answer, its whole why and the minute in sight ; only his five reasons in a closed fold', () => {
    const { container } = render(
      <CorrectionsDuTest
        corrections={[
          UNE[0]!,
          {
            ...A_REVOIR,
            explication: 'Pourquoi fictif. La suite fictive. Sa fin.',
            attemptKey: 't-1',
          },
        ]}
      />,
    );
    const li = container.querySelector("li[data-reussie='non']")!;
    const ligne = li.querySelector(':scope > .fx-test-ligne')!;
    expect(ligne.querySelector('.fx-test-numero')!.textContent).toBe(numero(2));
    expect(ligne.querySelector('.fx-test-verdict')!.textContent).toBe(COPY['carte.test.a-revoir']);
    expect(ligne.querySelector('.fx-question-libelle')!.textContent).toBe('Enonce fictif deux');
    // The answer alone, its label alone right above it.
    const laBonne = li.querySelector(':scope > .fx-test-bonne')!;
    expect(laBonne.textContent).toBe('Option C');
    expect(laBonne.previousElementSibling!.textContent).toBe(COPY['carte.test.bonne-reponse']);
    expect(li.querySelector(':scope > .fx-test-explication')!.textContent).toBe(
      'Pourquoi fictif. La suite fictive. Sa fin.',
    );
    expect(li.querySelector(':scope > .fx-chiffre')!.textContent).toBe(
      COPY['carte.test.revoir-a'].replace('{temps}', '1:15'),
    );
    // One native fold, closed: his reason, opened by its own question.
    expect(li.querySelectorAll('details')).toHaveLength(1);
    const repli = li.querySelector<HTMLDetailsElement>(':scope > details')!;
    expect(repli.open).toBe(false);
    expect(repli.querySelector('summary')!.textContent).toBe(COPY['raison.question']);
    expect(repli.querySelector('.fx-test-explication, .fx-chiffre')).toBeNull();
    expect(repli.querySelector('.fx-raison')).not.toBeNull();
    expect(li.querySelector(':scope > .fx-raison')).toBeNull();
  });
  it('une seule phrase et rien d autre a montrer : aucun repli vide', () => {
    const { container } = render(
      <CorrectionsDuTest corrections={[{ ...A_REVOIR, ancre: null }]} />,
    );
    expect(container.querySelector('details')).toBeNull();
    expect(container.querySelector('.fx-test-explication')!.textContent).toBe(
      'Pourquoi fictif a revoir.',
    );
  });
  it('sur papier et sans script, ce que le repli cache est ecrit', () => {
    const css = readFileSync(
      path.join(import.meta.dirname, '../../app/(pedagogie)/formation/fin/fin.css'),
      'utf8',
    );
    for (const media of ['@media print', '@media (scripting: none)']) {
      // Its own block alone, up to the next one: the rule of the other would pass for it.
      const bloc = `@media${css.slice(css.indexOf(media)).split('@media')[1]}`;
      expect(bloc).toContain(media);
      expect(bloc).toMatch(
        /\.fx-test-repli::details-content \{\s*display: block;\s*block-size: auto;\s*content-visibility: visible;/,
      );
      expect(bloc).toMatch(/\.fx-test-repli > summary \{\s*display: none;/);
    }
  });
  // Every right one is folded ; the old test, « a right one with neither why
  // nor minute: no empty fold », forbade the very fold it now requires: replaced by one that demands it, never empty.
  it('« Juste »: its line alone, the right answer and its whole why in a closed fold, never an empty fold', () => {
    const { container } = render(
      <CorrectionsDuTest
        corrections={[
          { ...UNE[0]!, explication: 'Pourquoi fictif juste. La suite fictive.' },
          {
            ...UNE[0]!,
            itemId: 't-fictif-3',
            enonce: 'Enonce fictif trois',
            explication: null,
            ancre: null,
          },
        ]}
      />,
    );
    const [avec, sans] = [...container.querySelectorAll("li[data-reussie='oui']")];
    const cas = [
      [avec!, 1, 'Enonce fictif un'],
      [sans!, 2, 'Enonce fictif trois'],
    ] as const;
    for (const [li, n, enonce] of cas) {
      expect([...li.children].map((e) => e.tagName)).toEqual(['DIV', 'DETAILS']);
      const ligne = li.querySelector(':scope > .fx-test-ligne')!;
      expect(ligne.querySelector('.fx-test-numero')!.textContent).toBe(numero(n));
      expect(ligne.querySelector('.fx-test-verdict')!.textContent).toBe(COPY['carte.test.juste']);
      expect(ligne.querySelector('.fx-question-libelle')!.textContent).toBe(enonce);
      const repli = li.querySelector<HTMLDetailsElement>(':scope > details')!;
      expect(repli.open).toBe(false);
      // The answer alone, its label alone right above it.
      const laBonne = repli.querySelector('.fx-test-bonne')!;
      expect(laBonne.textContent).toBe('Option A');
      expect(laBonne.previousElementSibling!.textContent).toBe(COPY['carte.test.bonne-reponse']);
    }
    const repli = avec!.querySelector('details')!;
    expect(repli.querySelector('summary')!.textContent).toBe(COPY['carte.repli.ouvrir']);
    expect(repli.querySelector('.fx-test-explication')!.textContent).toBe(
      'Pourquoi fictif juste. La suite fictive.',
    );
    expect(repli.textContent).toContain(COPY['carte.test.revoir-a'].replace('{temps}', '1:15'));
    // Without a why, its fold holds the right answer and never promises an explanation.
    const nu = sans!.querySelector('details')!;
    expect(nu.querySelector('summary')!.textContent).toBe(COPY['test.repli.reponse']);
    expect(nu.querySelector('.fx-test-explication, .fx-chiffre')).toBeNull();
  });
  it('la minute est le lien vers sa video, ses mots inchanges, juste ou fausse ; sans adresse, aucun lien', () => {
    const ADRESSE = '/formation/video/independance-education?v=fictive&a=75';
    const phrase = COPY['carte.test.revoir-a'].replace('{temps}', '1:15');
    const { container } = render(
      <CorrectionsDuTest
        corrections={[
          { ...UNE[0]!, video: ADRESSE },
          { ...A_REVOIR, video: ADRESSE },
          { ...A_REVOIR, itemId: 't-fictif-4', enonce: 'Enonce fictif quatre', video: null },
        ]}
      />,
    );
    const [fausse, sansLien] = [...container.querySelectorAll("li[data-reussie='non']")];
    const lien = fausse!.querySelector(':scope > .fx-chiffre a')!;
    expect(lien.getAttribute('href')).toBe(ADRESSE);
    expect(lien.textContent).toBe(phrase);
    expect(fausse!.querySelector(':scope > .fx-chiffre')!.textContent).toBe(phrase);
    const juste = container.querySelector("li[data-reussie='oui'] details .fx-chiffre a");
    expect(juste!.getAttribute('href')).toBe(ADRESSE);
    expect(sansLien!.querySelector(':scope > .fx-chiffre')!.textContent).toBe(phrase);
    expect(sansLien!.querySelector('.fx-chiffre a')).toBeNull();
  });
  it('A6 (m2), a sign never starts a line: in the right answer and its why, the space before « : ; ? ! » never breaks', () => {
    // Written by their code, never typed: the no-break space and the narrow one of the course's French spacing.
    const NBSP = String.fromCharCode(0xa0);
    const FINE = String.fromCharCode(0x202f);
    const reponse = 'Plan fictif : une perte ; oui ? non !';
    const explication = 'Pourquoi fictif : parce que ; et alors ? enfin !';
    const { container } = render(
      <CorrectionsDuTest
        corrections={[
          { ...A_REVOIR, reponse, explication },
          { ...UNE[0]!, reponse, explication },
        ]}
      />,
    );
    const textes = [...container.querySelectorAll('.fx-test-bonne, .fx-test-explication')].map(
      (p) => p.textContent ?? '',
    );
    expect(textes).toHaveLength(4);
    const blancs = (t: string) => t.split(NBSP).join(' ').split(FINE).join(' ');
    // The answer is its own element now, its label above it (tested below).
    const attendus = [reponse, explication].map(blancs);
    for (const t of textes) {
      // Its words unchanged ; before each sign, a space that never breaks.
      expect(attendus).toContain(blancs(t));
      expect(t).not.toMatch(/ [:;?!]/);
    }
  });
  it('fiche 2, point 9 : aucun texte des corrections ne porte deux deux-points separes par la reponse', () => {
    const reponse = 'Plan fictif respecte : une perte prevue';
    const { container } = render(
      <CorrectionsDuTest
        corrections={[
          { ...A_REVOIR, reponse },
          { ...UNE[0]!, reponse },
        ]}
      />,
    );
    const blancs = (t: string) => t.split(String.fromCharCode(0xa0)).join(' ');
    const bonnes = [...container.querySelectorAll('.fx-test-bonne')];
    expect(bonnes).toHaveLength(2);
    for (const b of bonnes) {
      expect(b.previousElementSibling!.textContent).toBe(COPY['carte.test.bonne-reponse']);
      expect(blancs(b.textContent ?? '')).toBe(reponse);
    }
    for (const n of container.querySelectorAll('*')) {
      expect(blancs(n.textContent ?? '')).not.toMatch(/:\s*Plan fictif respecte/);
    }
  });
  it('A4 ter, the statement too: a sign, a closing « », a « % » or « 3 à 5 » never starts a line', () => {
    const NBSP = String.fromCharCode(0xa0);
    const FINE = String.fromCharCode(0x202f);
    const enonce = 'Enonce fictif : « Trade fictif » ; perd 1 % ? de 3 à 5 !';
    const { container } = render(
      <CorrectionsDuTest
        corrections={[
          { ...A_REVOIR, enonce },
          { ...UNE[0]!, enonce },
        ]}
      />,
    );
    // What it asked stands on its line, what it told first opens its return: whole, the two together.
    const demandes = [...container.querySelectorAll('.fx-question-libelle')];
    expect(demandes.map((p) => p.textContent)).toEqual([
      `de 3${NBSP}à${NBSP}5${FINE}!`,
      `de 3${NBSP}à${NBSP}5${FINE}!`,
    ]);
    const textes = demandes.map(
      (p) => `${p.closest('li')!.querySelector('.fx-test-recit')!.textContent}${p.textContent}`,
    );
    expect(textes).toHaveLength(2);
    for (const t of textes) {
      // Its words unchanged ; each of these spaces never breaks.
      expect(t.split(NBSP).join(' ').split(FINE).join(' ')).toBe(enonce);
      expect(t).not.toMatch(/ [:;?!»%]|« |\d à \d/);
    }
  });
  const une = (n: number, reussie: boolean) => ({
    ...UNE[0]!,
    itemId: `t-fictif-${n}`,
    enonce: `Enonce fictif ${n}`,
    reussie,
  });
  it('the order: « À revoir » first, then « Juste », each group in the order of the test, each number its question', () => {
    const { container } = render(
      <CorrectionsDuTest
        corrections={[une(1, true), une(2, false), une(3, true), une(4, false), une(5, false)]}
      />,
    );
    const lignes = [...container.querySelectorAll('ol > li')].map((li) => [
      li.querySelector('.fx-test-numero')!.textContent,
      li.querySelector('.fx-question-libelle')!.textContent,
      li.getAttribute('data-reussie'),
    ]);
    expect(lignes).toEqual([
      [numero(2), 'Enonce fictif 2', 'non'],
      [numero(4), 'Enonce fictif 4', 'non'],
      [numero(5), 'Enonce fictif 5', 'non'],
      [numero(1), 'Enonce fictif 1', 'oui'],
      [numero(3), 'Enonce fictif 3', 'oui'],
    ]);
  });
  it('the count line above the list, in the reading order: mixed, all right, all to see again', () => {
    const compte = (reussies: boolean[]) => {
      const { container, unmount } = render(
        <CorrectionsDuTest corrections={reussies.map((r, i) => une(i + 1, r))} />,
      );
      const p = container.querySelector('.fx-test-compte');
      // Right before the list, never hidden from a screen reader.
      expect(p?.nextElementSibling?.tagName).toBe('OL');
      expect(p?.closest('[aria-hidden], [hidden]')).toBeNull();
      const texte = p?.textContent;
      unmount();
      return texte;
    };
    // A series of twelve, its right ones last.
    const serie = (justes: number) => Array.from({ length: 12 }, (_, i) => i >= 12 - justes);
    expect(compte([false, true, false, true, true])).toBe('2 à revoir, 3 justes');
    expect(compte(serie(4))).toBe('8 à revoir, 4 justes');
    expect(compte(serie(1))).toBe('11 à revoir, 1 juste');
    // A mistake is information, not a fault to underline ; the line never says « aucune juste ».
    expect(compte(serie(0))).toBe('12 à revoir');
    expect(compte(serie(12))).toBe('Rien à revoir, tout est juste');
    expect(Object.keys(COPY)).not.toContain('test.compte.aucune-juste');
    // His voice: no exclamation mark.
    const cles = [
      'test.compte',
      'test.compte.justes',
      'test.compte.une-juste',
      'test.compte.a-revoir',
      'test.compte.rien',
    ] as const;
    for (const cle of cles) expect(COPY[cle]).not.toMatch(/!/);
  });
  it('A6 (m6), the section is described by its count line: a screen reader hears it when the focus lands on the title', () => {
    const { container } = render(<CorrectionsDuTest corrections={[une(1, false), une(2, true)]} />);
    const p = container.querySelector('.fx-test-compte')!;
    expect(p.id).toBeTruthy();
    expect(container.querySelector('section')!.getAttribute('aria-describedby')).toBe(p.id);
  });
});

const MIROIR: Miroir = {
  avant: { question: 'Question fictive ?', reponse: 'Reponse fictive avant' },
  apres: { question: 'Question fictive ?', reponse: 'Reponse fictive apres' },
  evaluations: [
    { id: 'independance-education.un', objectif: 'Objectif fictif un', etat: 'pas-encore' },
    { id: 'independance-education.deux', objectif: 'Objectif fictif deux', etat: null },
  ],
  siAlors: null,
  rappel: null,
  lettre: null,
  lettreRendue: null,
  palier: null,
  seul: false,
  niveau: null,
};
const SI_ALORS = { enonce: 'Consigne fictive', enonceVu: 'e'.repeat(64) };
const LETTRE = { enonce: 'Consigne fictive de la lettre', enonceVu: 'f'.repeat(64) };

describe('one full button at each state of the mirror, both exercises always reachable', () => {
  // The calm of `.fx-btn-calme`, read in the sheet: every rule with its very declarations calms a button, the rules of
  // context of the mirror included. jsdom applies no sheet: a selector a button matches is the rule that applies to it.
  const FEUILLE = readFileSync(
    path.join(import.meta.dirname, '..', '..', 'app', '(pedagogie)', 'formation.css'),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '');
  const regles = [...FEUILLE.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    prelude: m[1]!.trim(),
    corps: m[2]!.replace(/\s+/g, ' ').trim(),
  }));
  const calme = regles.find((r) => r.prelude === '[data-formation] .fx-btn.fx-btn-calme')!;
  const CALMES = regles
    .filter((r) => r.corps === calme.corps)
    .flatMap((r) => r.prelude.split(/,(?![^(]*\))/).map((s) => s.trim()));
  const SI = 'Si phrase fictive, alors fictive.';
  const voir = (miroir: Miroir) => {
    const { container, unmount } = render(
      <div data-formation="">
        <MiroirDuModule
          module="independance-education"
          miroir={miroir}
          siAlors={SI_ALORS}
          lettre={LETTRE}
          suite="/formation"
        />
      </div>,
    );
    const boutons = [...container.querySelectorAll('.fx-miroir .fx-btn')];
    const pleins = boutons
      .filter((b) => !CALMES.some((s) => b.matches(s)))
      .map((b) => b.closest('[data-ordre]')!.getAttribute('data-ordre'));
    const champs = container.querySelectorAll('[data-ordre] textarea').length;
    const suite = container.querySelector('a.fx-btn') !== null;
    unmount();
    return { pleins, champs, suite };
  };
  it('the first exercise still to do holds the full button ; the next one and « La suite » calm, full once nothing waits', () => {
    // Nothing stored: his sentence first ; his letter and « La suite » calm, both fields there.
    expect(voir({ ...MIROIR, lettre: 'a-ecrire' })).toEqual({
      pleins: ['2'],
      champs: 2,
      suite: true,
    });
    // His sentence stored: his letter.
    expect(voir({ ...MIROIR, siAlors: SI, lettre: 'a-ecrire' })).toEqual({
      pleins: ['3'],
      champs: 1,
      suite: true,
    });
    // His letter kept, his sentence not: his sentence.
    expect(voir({ ...MIROIR, lettre: 'gardee' })).toEqual({
      pleins: ['2'],
      champs: 1,
      suite: true,
    });
    // Everything stored: « La suite ».
    expect(voir({ ...MIROIR, siAlors: SI, lettre: 'gardee' })).toEqual({
      pleins: ['4'],
      champs: 0,
      suite: true,
    });
    // No letter asked: his sentence, then « La suite » (third).
    expect(voir(MIROIR)).toEqual({ pleins: ['2'], champs: 1, suite: true });
    expect(voir({ ...MIROIR, siAlors: SI })).toEqual({ pleins: ['3'], champs: 0, suite: true });
    // The calm is read in the sheet: `.fx-btn-calme` itself and at least one rule of the mirror's context.
    expect(CALMES).toContain('[data-formation] .fx-btn.fx-btn-calme');
    expect(CALMES.some((s) => s.includes('.fx-miroir[data-attend'))).toBe(true);
    // A button calmed by another body would count as full above. Every rule of the sheet on a button
    // inside the mirror has the very body of `.fx-btn-calme`, nothing else.
    // A rule on a button inside a block of the mirror (its sentence, its letter)
    // escaped this guard and counted as full above: every class of the mirror read now, its blocks with it.
    const duMiroir = regles.filter((r) =>
      r.prelude.split(/,(?![^(]*\))/).some((s) => /\.fx-miroir[^,]*\.fx-btn(?![\w-])/.test(s)),
    );
    expect(duMiroir.length).toBeGreaterThan(0);
    expect(duMiroir.filter((r) => r.corps !== calme.corps).map((r) => r.prelude)).toEqual([]);
  });
  // Sent WITHOUT a reload, the action revalidates the layout (`revalider`, in
  // `rangerPhraseDuMiroir`) and the server's new mirror comes back with its result. Its state moves on ; the screens
  // `EcranRetenu` holds keep their field, read-only, and no button.
  it('A6.1b : sa phrase et sa lettre partent chacune avec le jeton que la page a signe pour elle ; sans jeton, sans', async () => {
    siAlorsMock.mockResolvedValue({ ok: true });
    lettreMock.mockResolvedValue({ ok: true });
    type Champ = {
      readonly enonce: string;
      readonly enonceVu: string;
      readonly affichage?: string;
    };
    const envoyerLes = async (siAlors: Champ, lettre: Champ) => {
      const { container, unmount } = render(
        <div data-formation="">
          <MiroirDuModule
            module="independance-education"
            miroir={{ ...MIROIR, lettre: 'a-ecrire' }}
            siAlors={siAlors}
            lettre={lettre}
            suite="/formation"
          />
        </div>,
      );
      for (const zone of ['.fx-miroir-si-alors', '.fx-miroir-lettre']) {
        const champ = container.querySelector<HTMLTextAreaElement>(`${zone} textarea`)!;
        fireEvent.change(champ, { target: { value: SI } });
        fireEvent.submit(champ.closest('form')!);
        await waitFor(() =>
          expect(container.querySelector(`${zone} .fx-question-franchi`)).not.toBeNull(),
        );
      }
      unmount();
    };
    await envoyerLes(
      { ...SI_ALORS, affichage: 'jeton-fictif-si-alors' },
      { ...LETTRE, affichage: 'jeton-fictif-lettre' },
    );
    expect(siAlorsMock.mock.calls[0]![0]).toMatchObject({ affichage: 'jeton-fictif-si-alors' });
    expect(lettreMock.mock.calls[0]![0]).toMatchObject({ affichage: 'jeton-fictif-lettre' });
    await envoyerLes(SI_ALORS, LETTRE);
    expect(siAlorsMock.mock.calls[1]![0]).not.toHaveProperty('affichage');
    expect(lettreMock.mock.calls[1]![0]).not.toHaveProperty('affichage');
  });

  it('sa lettre part avec le premier jeton de sa page, jamais celui signe a l envoi de sa phrase', async () => {
    siAlorsMock.mockResolvedValue({ ok: true });
    lettreMock.mockResolvedValue({ ok: true });
    const page = (n: string, miroir: Miroir) => (
      <div data-formation="">
        <MiroirDuModule
          module="independance-education"
          miroir={miroir}
          siAlors={{ ...SI_ALORS, affichage: `jeton-fictif-si-alors-${n}` }}
          lettre={{ ...LETTRE, affichage: `jeton-fictif-lettre-${n}` }}
          suite="/formation"
        />
      </div>
    );
    const { container, rerender } = render(page('premier', { ...MIROIR, lettre: 'a-ecrire' }));
    const envoyer = async (zone: string) => {
      const champ = container.querySelector<HTMLTextAreaElement>(`${zone} textarea`)!;
      fireEvent.change(champ, { target: { value: SI } });
      fireEvent.submit(champ.closest('form')!);
      await waitFor(() =>
        expect(container.querySelector(`${zone} .fx-question-franchi`)).not.toBeNull(),
      );
    };
    await envoyer('.fx-miroir-si-alors');
    // What the action hands back: the page read again, both fields signed again by the server.
    rerender(page('relecture', { ...MIROIR, siAlors: SI, lettre: 'a-ecrire' }));
    await envoyer('.fx-miroir-lettre');
    expect(siAlorsMock.mock.calls[0]![0]).toMatchObject({
      affichage: 'jeton-fictif-si-alors-premier',
    });
    expect(lettreMock.mock.calls[0]![0]).toMatchObject({
      affichage: 'jeton-fictif-lettre-premier',
    });
  });

  it('sent without a reload: the full button moves to his letter, then to « La suite » ; the held fields change nothing', async () => {
    siAlorsMock.mockResolvedValue({ ok: true });
    lettreMock.mockResolvedValue({ ok: true });
    const page = (miroir: Miroir) => (
      <div data-formation="">
        <MiroirDuModule
          module="independance-education"
          miroir={miroir}
          siAlors={SI_ALORS}
          lettre={LETTRE}
          suite="/formation"
        />
      </div>
    );
    const { container, rerender } = render(page({ ...MIROIR, lettre: 'a-ecrire' }));
    const etat = () => ({
      attend: container.querySelector('.fx-miroir')!.getAttribute('data-attend'),
      pleins: [...container.querySelectorAll('.fx-miroir .fx-btn')]
        .filter((b) => !CALMES.some((s) => b.matches(s)))
        .map((b) => b.closest('[data-ordre]')!.getAttribute('data-ordre')),
      champs: container.querySelectorAll('[data-ordre] textarea').length,
    });
    const envoyer = async (zone: string, texte: string) => {
      const champ = container.querySelector<HTMLTextAreaElement>(`${zone} textarea`)!;
      fireEvent.change(champ, { target: { value: texte } });
      fireEvent.submit(champ.closest('form')!);
      await waitFor(() =>
        expect(container.querySelector(`${zone} .fx-question-franchi`)).not.toBeNull(),
      );
    };
    expect(etat()).toEqual({ attend: 'si-alors', pleins: ['2'], champs: 2 });
    await envoyer('.fx-miroir-si-alors', SI);
    // What the server sends back with the action: his sentence stored, the page never reloaded.
    rerender(page({ ...MIROIR, siAlors: SI, lettre: 'a-ecrire' }));
    // His sentence's screen is held: its field there, read-only, its button gone ; the one full button is his letter's.
    expect(etat()).toEqual({ attend: 'lettre', pleins: ['3'], champs: 2 });
    expect(
      container.querySelector<HTMLTextAreaElement>('.fx-miroir-si-alors textarea')!.readOnly,
    ).toBe(true);
    // « its button gone » was said and never required (`pleins` ignores a calm
    // button left in a zone): no button at all in a held zone now, and his letter read-only too once sent.
    const boutons = (zone: string) =>
      container.querySelectorAll(`${zone} button, ${zone} .fx-btn`).length;
    expect(boutons('.fx-miroir-si-alors')).toBe(0);
    await envoyer('.fx-miroir-lettre', 'Lettre fictive.');
    rerender(page({ ...MIROIR, siAlors: SI, lettre: 'gardee' }));
    expect(etat()).toEqual({ attend: 'rien', pleins: ['4'], champs: 2 });
    expect(
      container.querySelector<HTMLTextAreaElement>('.fx-miroir-lettre textarea')!.readOnly,
    ).toBe(true);
    expect(boutons('.fx-miroir-lettre')).toBe(0);
  });
  // The rules of the sheet read without their comments, their selector on one line.
  const regleF1 = (selecteur: string) =>
    regles.filter(
      (r) =>
        r.prelude
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\s+/g, ' ')
          .trim() === selecteur,
    );
  it('A4 ter: a right one, folded, holds its statement to two lines ; open, whole', () => {
    const repliee = regles.filter((r) => {
      const s = r.prelude
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return (
        s.includes("li[data-reussie='oui']:not(:has(details[open]))") &&
        s.endsWith('.fx-question-libelle')
      );
    });
    expect(repliee).toHaveLength(1);
    for (const propriete of [
      'display: -webkit-box;',
      '-webkit-box-orient: vertical;',
      '-webkit-line-clamp: 2;',
      'overflow: hidden;',
    ])
      expect(repliee[0]!.corps).toContain(propriete);
  });
  it('A4 ter: his answer already written reads in the colour of the text ; an empty field’s example stays grey', () => {
    const couleur = (s: string) =>
      regleF1(s).map((r) => /(?:^|;)\s*color:\s*([^;]+);/.exec(r.corps)?.[1]?.trim());
    expect(couleur('[data-formation] .fx-question-zone[readonly]')).toEqual(['var(--fx-t1)']);
    expect(couleur('[data-formation] .fx-question-lien-champ[readonly]')).toEqual(['var(--fx-t1)']);
    expect(couleur('[data-formation] .fx-question-zone::placeholder')).toEqual(['var(--fx-t2)']);
  });
  it('A4 ter: from 1024 px the corrections and the mirror share one centred column of 52rem ; nothing below', () => {
    const blocs: string[] = [];
    for (const m of FEUILLE.matchAll(/@media \(min-width: 1024px\) \{/g)) {
      const debut = m.index ?? 0;
      let i = debut + m[0].length;
      for (let n = 1; n > 0; i += 1) n += FEUILLE[i] === '{' ? 1 : FEUILLE[i] === '}' ? -1 : 0;
      blocs.push(FEUILLE.slice(debut, i));
    }
    const colonne =
      /:is\(\.fx-test-corrections, \.fx-miroir\)\s*\{[^}]*max-width: 52rem;[^}]*margin-inline: auto;/;
    expect(blocs.filter((b) => colonne.test(b))).toHaveLength(1);
    expect(colonne.test(blocs.reduce((reste, b) => reste.replace(b, ''), FEUILLE))).toBe(false);
  });
  it('A4 ter: a drawing’s title balances its lines', () => {
    expect(
      regleF1('[data-formation] .fx-carte-schema-titre').some((r) =>
        r.corps.includes('text-wrap: balance;'),
      ),
    ).toBe(true);
  });
  it('A4 ter: « Franchi » keeps its word and its check, never the shape of a button', () => {
    const franchi = regleF1('[data-formation] .fx-question-franchi');
    expect(franchi).toHaveLength(1);
    expect(franchi[0]!.corps).not.toMatch(/border|min-height|padding|justify-content/);
    expect(regleF1('[data-formation] .fx-question-franchi svg')[0]!.corps).toContain(
      'color: var(--fx-bleu);',
    );
  });
});

describe('la seance avant le module 2, seul s il le veut', () => {
  const avec = (seul: boolean) =>
    render(
      <MiroirDuModule
        module="independance-education"
        miroir={{ ...MIROIR, siAlors: 'Si phrase fictive, alors fictive.', seul }}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
      />,
    ).container.querySelector('.fx-miroir-si-alors > .fx-miroir-seul');

  it('sous sa phrase « si... alors », l invitation, jamais un ordre ; le module 2 demande ce qui a manque', () => {
    const invitation = avec(true);
    expect(invitation?.textContent).toBe(COPY['miroir.si-alors.seul']);
    expect(COPY['miroir.si-alors.seul']).toMatch(/^Si tu veux/);
    // The place changed (his return is given on the waiting screen, and module 2
    // has no date) ; the invitation and « seul » are still required, to the byte.
    expect(COPY['miroir.si-alors.seul']).toContain('fais cette séance seul, sans suivre');
    expect(COPY['miroir.si-alors.seul']).toMatch(
      /en démo si tu débutes\u00a0: après, tu pourras dire dans la formation ce qui t'a manqué\.$/,
    );
    expect(COPY['seance.question']).toContain("si tu l'as faite seul, ce qui t'a manqué");
  });

  it('le serveur ne l invite pas (autre module, aucune phrase, phrase de detresse) : aucune invitation, meme sous sa phrase', () => {
    expect(avec(false)).toBeNull();
  });

  const ecrire = (texte: string) => {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: texte } });
    fireEvent.submit(screen.getByRole('textbox').closest('form')!);
  };

  it('sa phrase revient avec un niveau de crise : aucune invitation, meme si le serveur relit le texte range comme calme', async () => {
    siAlorsMock.mockResolvedValue({ ok: true, crisisLevel: 'high' });
    const props = {
      module: 'independance-education',
      siAlors: SI_ALORS,
      lettre: LETTRE,
      suite: '/formation',
    };
    const { container, rerender } = render(<MiroirDuModule {...props} miroir={MIROIR} />);
    ecrire('Si phrase fictive, alors fictive.');
    await waitFor(() => expect(siAlorsMock).toHaveBeenCalledTimes(1));
    rerender(
      <MiroirDuModule
        {...props}
        miroir={{ ...MIROIR, siAlors: 'Si phrase fictive, alors fictive.', seul: true }}
      />,
    );
    await waitFor(() => expect(container.querySelector('.fx-miroir-seul')).toBeNull());
  });

  it('temoin : sa phrase calme revient sans crise, l invitation du serveur reste', async () => {
    siAlorsMock.mockResolvedValue({ ok: true });
    const props = {
      module: 'independance-education',
      siAlors: SI_ALORS,
      lettre: LETTRE,
      suite: '/formation',
    };
    const { container, rerender } = render(<MiroirDuModule {...props} miroir={MIROIR} />);
    ecrire('Si phrase fictive, alors fictive.');
    // The send is over (its line says so) before the server's new tree: the check below is direct, no wait that a
    // late invitation could satisfy.
    await screen.findByText(COPY['carte.question.envoyee']);
    expect(siAlorsMock).toHaveBeenCalledTimes(1);
    rerender(
      <MiroirDuModule
        {...props}
        miroir={{ ...MIROIR, siAlors: 'Si phrase fictive, alors fictive.', seul: true }}
      />,
    );
    expect(container.querySelector('.fx-miroir-seul')).not.toBeNull();
  });

  it('sa lettre revient avec un niveau de crise : l invitation au-dessus disparait', async () => {
    lettreMock.mockResolvedValue({ ok: true, crisisLevel: 'medium' });
    const { container } = render(
      <MiroirDuModule
        module="independance-education"
        miroir={{
          ...MIROIR,
          siAlors: 'Si phrase fictive, alors fictive.',
          seul: true,
          lettre: 'a-ecrire',
        }}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
      />,
    );
    expect(container.querySelector('.fx-miroir-seul')).not.toBeNull();
    ecrire('Lettre fictive.');
    await waitFor(() => expect(lettreMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(container.querySelector('.fx-miroir-seul')).toBeNull());
  });

  it('une aide de crise sur la page, qui que ce soit qui la dessine : la feuille cache l invitation', async () => {
    const css = readFileSync(
      path.join(import.meta.dirname, '../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const regle = /(\[data-formation\]:has\([^{]*\.fx-miroir-seul) \{\s*display: none;/.exec(
      css,
    )![1]!;
    const miroir = (
      <MiroirDuModule
        module="independance-education"
        miroir={{
          ...MIROIR,
          siAlors: 'Si phrase fictive, alors fictive.',
          seul: true,
          lettre: 'a-ecrire',
        }}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
      />
    );
    const page = (avant: ReactNode = null) =>
      render(
        <div data-formation="">
          <BrouillonsDuMembre nom="nom-fictif">
            {avant}
            {miroir}
          </BrouillonsDuMembre>
        </div>,
      ).container.querySelector('.fx-miroir-seul')!;
    const cachee = (invitation: Element) => invitation.matches(regle);
    // The witness: no help, the invitation is on the page and stays.
    expect(cachee(page())).toBe(false);
    cleanup();
    // The help the tab kept through the reload, at the top of the page.
    expect(cachee(page(<AideGardee />))).toBe(true);
    cleanup();
    // His letter refused, then back by a link: its draft brings the numbers in its field, `alerte` is false again.
    lettreMock.mockResolvedValue({ ok: false, error: 'unknown', crisisLevel: 'high' });
    page();
    ecrire('Lettre fictive.');
    await waitFor(() => expect(document.querySelector('.fx-question .fx-aide')).not.toBeNull());
    expect(document.querySelector('.fx-miroir-seul')).toBeNull();
    cleanup();
    expect(cachee(page())).toBe(true);
  });

  it('temoin : sa lettre calme revient sans crise, l invitation reste', async () => {
    lettreMock.mockResolvedValue({ ok: true });
    const { container } = render(
      <MiroirDuModule
        module="independance-education"
        miroir={{
          ...MIROIR,
          siAlors: 'Si phrase fictive, alors fictive.',
          seul: true,
          lettre: 'a-ecrire',
        }}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
      />,
    );
    ecrire('Lettre fictive.');
    await screen.findByText(COPY['carte.question.envoyee']);
    expect(lettreMock).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.fx-miroir-seul')).not.toBeNull();
  });
});

describe('L4C-6, the mirror: his order, his own words, never a score', () => {
  // A product decision: the last thing of the module opens on the logo.
  it('the mirror opens on his signature, revealed, before its title, under one name', () => {
    const { container } = render(
      <MiroirDuModule
        module="independance-education"
        miroir={MIROIR}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
      />,
    );
    const premier = container.querySelector('.fx-miroir')!.firstElementChild!;
    expect(premier.classList.contains('fx-signature')).toBe(true);
    expect(premier.hasAttribute('data-fx-revelable')).toBe(true);
    expect(premier.nextElementSibling!.textContent).toBe(COPY['miroir.titre']);
    expect(screen.getByRole('img', { name: COPY['marque.nom'] })).toBe(premier);
  });

  // The mirror listed his self-assessment a second time ; it is read beside the check, once
  // (controle-du-module.test.tsx), and the mirror carries neither his states nor a verdict.
  it('avant and après first, then « si... alors », then « la suite » ; never his self-assessment nor a verdict', () => {
    const { container } = render(
      <MiroirDuModule
        module="independance-education"
        miroir={MIROIR}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
      />,
    );
    const ordre = [...container.querySelectorAll('[data-ordre]')].map((n) =>
      n.getAttribute('data-ordre'),
    );
    expect(ordre).toEqual(['1', '2', '3']);
    const texte = container.textContent ?? '';
    const i = (s: string) => texte.indexOf(s);
    expect(i('Reponse fictive avant')).toBeGreaterThanOrEqual(0);
    expect(i('Reponse fictive avant')).toBeLessThan(i('Reponse fictive apres'));
    expect(i('Reponse fictive apres')).toBeLessThan(i(COPY['miroir.si-alors.titre']));
    expect(i(COPY['miroir.si-alors.titre'])).toBeLessThan(i(COPY['miroir.suite']));
    for (const mot of [
      'Objectif fictif un',
      'Objectif fictif deux',
      COPY['miroir.auto-evaluation'],
      COPY['carte.auto-eval.pas-encore'],
      COPY['carte.auto-eval.je-sais-le-faire'],
      COPY['carte.auto-eval.je-ne-sais-pas'],
      COPY['controle.acquis'],
    ])
      expect([mot, i(mot)]).toEqual([mot, -1]);
    expect(screen.getByRole('link', { name: COPY['miroir.suite'] }).getAttribute('href')).toBe(
      '/formation',
    );
  });

  it('never « 100 % », « terminé », a badge nor a countdown', () => {
    const { container } = render(
      <MiroirDuModule
        module="independance-education"
        miroir={MIROIR}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
      />,
    );
    expect(container.textContent).not.toMatch(/100\s*%|termin|badge|restant|jours?\b|\d+\s*%/iu);
    expect(container.querySelector('progress, [role="progressbar"], time')).toBeNull();
  });

  it('a datum he never stored is said absent, never invented', () => {
    render(
      <MiroirDuModule
        module="independance-education"
        miroir={{
          avant: null,
          apres: { question: 'Q fictive', reponse: null },
          evaluations: [],
          siAlors: null,
          rappel: null,
          lettre: null,
          lettreRendue: null,
          palier: null,
          seul: false,
          niveau: null,
        }}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite={null}
      />,
    );
    expect(screen.getAllByText(COPY['miroir.absent']).length).toBe(2);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('his sentence « si... alors » stored: shown, the field gone ; not stored: the field, sent by its own action', async () => {
    const { unmount } = render(
      <MiroirDuModule
        module="independance-education"
        miroir={{ ...MIROIR, siAlors: 'Phrase fictive rangee' }}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
      />,
    );
    expect(screen.getByText('Phrase fictive rangee')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    unmount();
    siAlorsMock.mockResolvedValue({ ok: true });
    render(
      <MiroirDuModule
        module="independance-education"
        miroir={MIROIR}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
      />,
    );
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Si fictif, alors fictif.' },
    });
    fireEvent.submit(screen.getByRole('textbox').closest('form')!);
    await waitFor(() => expect(siAlorsMock).toHaveBeenCalledTimes(1));
    expect(siAlorsMock.mock.calls[0]![0]).toEqual({
      module: 'independance-education',
      enonceVu: SI_ALORS.enonceVu,
      reponse: 'Si fictif, alors fictif.',
      deroule: expect.objectContaining({ v: 1, essais: 1 }),
    });
    expect(refreshMock).not.toHaveBeenCalled();
  });
});

describe('the mirror of module 1: card 8 recalled, his letter', () => {
  const rendreMiroir = (miroir: Miroir) =>
    render(
      <MiroirDuModule
        module="independance-education"
        miroir={miroir}
        siAlors={{ ...SI_ALORS }}
        lettre={LETTRE}
        suite="/formation"
      />,
    );

  it('card 8 recalled beside his before and after, before « si... alors » ; his letter after it', () => {
    const { container } = rendreMiroir({
      ...MIROIR,
      siAlors: 'Phrase fictive rangee',
      rappel: 'Rappel fictif de la carte 8',
      lettre: 'a-ecrire',
    });
    const ordre = [...container.querySelectorAll('[data-ordre]')].map((n) =>
      n.getAttribute('data-ordre'),
    );
    expect(ordre).toEqual(['1', '2', '3', '4']);
    const texte = container.textContent ?? '';
    const i = (s: string) => texte.indexOf(s);
    expect(i('Reponse fictive apres')).toBeLessThan(i('Rappel fictif de la carte 8'));
    expect(i('Rappel fictif de la carte 8')).toBeLessThan(i(COPY['miroir.si-alors.titre']));
    expect(i(COPY['miroir.si-alors.titre'])).toBeLessThan(i(COPY['miroir.lettre.titre']));
    expect(i(COPY['miroir.lettre.titre'])).toBeLessThan(i(COPY['miroir.suite']));
    expect(screen.getByText(COPY['miroir.lettre.aide'])).toBeTruthy();
    expect(screen.getByText(COPY['miroir.rappel.titre'])).toBeTruthy();
  });

  it('his letter kept: the screen only says so, never a field nor a text of his', () => {
    const { container } = rendreMiroir({
      ...MIROIR,
      siAlors: 'Phrase fictive rangee',
      lettre: 'gardee',
    });
    expect(screen.getByText(COPY['miroir.lettre.gardee'])).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(container.querySelector('.fx-miroir-lettre .fx-question-zone')).toBeNull();
  });

  it.each(['a-ecrire', 'gardee'] as const)(
    'his letter (%s): the screen tells him Eliott can read it and no other member, never « cachée » alone',
    (lettre) => {
      const { container } = rendreMiroir({ ...MIROIR, siAlors: 'Phrase fictive rangee', lettre });
      const bloc = container.querySelector('.fx-miroir-lettre')?.textContent ?? '';
      expect(bloc).toContain('Eliott peut la lire, aucun autre membre ne la voit.');
      // The entry no longer announces an AI ; a line that says « l'IA non » would be the only one to name it.
      expect(bloc).not.toMatch(/\bIA\b/);
      expect(bloc).not.toMatch(/cach/i);
    },
  );

  it('a stored text that reads as a crisis, shown again: the help stands over it, and never holds the reload of the net', () => {
    const { container } = rendreMiroir({ ...MIROIR, niveau: 'high' });
    const aide = container.querySelector('.fx-miroir > .fx-aide')!;
    expect([...aide.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(
      expect.arrayContaining(['tel:15', 'tel:112', 'sms:114']),
    );
    expect(
      aide.compareDocumentPosition(container.querySelector('.fx-miroir-paire')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // The server draws it again at each visit: a reload loses nothing, so the net of a stuck screen stays armed.
    expect(aideALEcran()).toBe(false);
  });

  it('no stored text reads as a crisis: no help', () => {
    const { container } = rendreMiroir({ ...MIROIR, niveau: null });
    expect(container.querySelector('.fx-aide')).toBeNull();
  });

  it('his letter sent by its own action, with the fingerprint of its statement', async () => {
    lettreMock.mockResolvedValue({ ok: true });
    rendreMiroir({ ...MIROIR, siAlors: 'Phrase fictive rangee', lettre: 'a-ecrire' });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Phrase fictive.' } });
    fireEvent.submit(screen.getByRole('textbox').closest('form')!);
    await waitFor(() => expect(lettreMock).toHaveBeenCalledTimes(1));
    expect(lettreMock.mock.calls[0]![0]).toEqual({
      module: 'independance-education',
      enonceVu: LETTRE.enonceVu,
      reponse: 'Phrase fictive.',
      deroule: expect.objectContaining({ v: 1, essais: 1 }),
    });
    expect(siAlorsMock).not.toHaveBeenCalled();
  });

  it('a module whose mirror asks no letter and recalls no card: neither block, « la suite » is third', () => {
    const { container } = rendreMiroir(MIROIR);
    const ordre = [...container.querySelectorAll('[data-ordre]')].map((n) =>
      n.getAttribute('data-ordre'),
    );
    expect(ordre).toEqual(['1', '2', '3']);
    expect(screen.queryByText(COPY['miroir.lettre.titre'])).toBeNull();
    expect(screen.queryByText(COPY['miroir.rappel.titre'])).toBeNull();
  });
});

describe('what module 1 promised to give back, before anything else of the mirror', () => {
  const PALIER = {
    alors: {
      quand: 'Module 1, un jour fictif',
      question: 'Question fictive de la carte 8 ?',
      consigne: true,
      reponse: 'Mots fictifs du module 1',
    },
    lien: 'https://www.tradingview.com/x/fictif/',
    entre: [],
    duJour: {
      quand: 'Module 5, un jour fictif',
      question: 'Question fictive du jour ?',
      consigne: false,
      reponse: 'Mots fictifs du jour',
    },
  };
  const ENTRE = [2, 4].map((n) => ({
    quand: `Module ${n}, un jour fictif`,
    question: `Question fictive du module ${n} ?`,
    consigne: n === 2,
    reponse: `Mots fictifs du module ${n}`,
  }));
  const LETTRE_RENDUE = { texte: 'Lettre fictive rendue', quand: 'Module 1, un autre jour fictif' };
  const ecran = (miroir: Partial<Miroir>) => (
    <MiroirDuModule
      module="analyse-technique-et-gestion"
      miroir={{ ...MIROIR, siAlors: 'Phrase fictive rangee', ...miroir }}
      siAlors={SI_ALORS}
      lettre={LETTRE}
      suite="/formation"
    />
  );
  const rendre = (miroir: Partial<Miroir>) => render(ecran(miroir)).container;

  it('his letter first, dated, then card 8 of then beside his words of the day, then the pair of the module', () => {
    const texte = rendre({ lettreRendue: LETTRE_RENDUE, palier: PALIER }).textContent ?? '';
    const ordre = [
      COPY['miroir.lettre.titre'],
      LETTRE_RENDUE.quand,
      LETTRE_RENDUE.texte,
      COPY['miroir.rappel.titre'],
      PALIER.alors.quand,
      PALIER.alors.reponse,
      PALIER.duJour.quand,
      PALIER.duJour.reponse,
      'Reponse fictive avant',
    ].map((mots) => texte.indexOf(mots));
    expect(ordre).not.toContain(-1);
    expect(ordre).toEqual([...ordre].sort((x, y) => x - y));
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('each side says the question it answers ; the link of his chart is on the side of then, in a new tab', () => {
    const cotes = [
      ...rendre({ palier: PALIER }).querySelectorAll('[data-ordre="palier"] > .fx-miroir-cote'),
    ];
    expect(cotes.map((c) => c.getAttribute('data-cote'))).toEqual(['avant', 'apres']);
    const espaces = (e: Element) => (e.textContent ?? '').replace(/\s/g, ' ');
    expect(espaces(cotes[0]!)).toContain('Question fictive de la carte 8 ?');
    expect(espaces(cotes[1]!)).toContain('Question fictive du jour ?');
    const lien = screen.getByRole('link', { name: new RegExp(COPY['carte.lien.question']) });
    expect(cotes[0]!.contains(lien)).toBe(true);
    expect(lien.getAttribute('href')).toBe(PALIER.lien);
    expect(lien.getAttribute('target')).toBe('_blank');
    expect(lien.getAttribute('rel')).toBe('noopener noreferrer');
    expect(lien.textContent).toContain(COPY['graphique.credit.onglet']);
  });

  it('the title of the test names his words of card 8 alone ; the other sides carry their date', () => {
    const titres = [
      ...rendre({ palier: { ...PALIER, entre: ENTRE } }).querySelectorAll(
        '[data-ordre="palier"] h3',
      ),
    ].map((h) => h.textContent);
    expect(titres).toEqual([
      COPY['miroir.rappel.titre'],
      'Module 2, un jour fictif',
      'Module 4, un jour fictif',
      'Module 5, un jour fictif',
    ]);
  });

  it.each([
    ['all', PALIER.duJour, ENTRE, ['avant', 'entre', 'entre', 'apres'], []],
    ['one level without words', PALIER.duJour, [ENTRE[0]!], ['avant', 'entre', 'apres'], [2]],
    ['nothing of the day', null, [ENTRE[0]!], ['avant', 'entre'], []],
  ] as const)(
    'his words of every level side by side (%s) ; a last side alone on its row takes the plate',
    (_cas, duJour, entre, attendus, larges) => {
      const cotes = [
        ...rendre({ palier: { ...PALIER, duJour, entre } }).querySelectorAll(
          '[data-ordre="palier"] > .fx-miroir-cote',
        ),
      ];
      expect(cotes.map((c) => c.getAttribute('data-cote'))).toEqual(attendus);
      expect(
        cotes.flatMap((c, i) => (c.classList.contains('fx-miroir-rappel') ? [i] : [])),
      ).toEqual(larges);
    },
  );

  it('the instruction of a card waits folded under his words ; a question of the report stays above them', () => {
    const [alors, jour] = rendre({ palier: PALIER }).querySelectorAll(
      '[data-ordre="palier"] > .fx-miroir-cote',
    );
    const repli = alors!.querySelector('details')!;
    expect(repli.open).toBe(false);
    expect(repli.textContent).toContain('Question fictive de la carte 8');
    expect(repli.querySelector('summary')!.textContent).toBe(COPY['etape.type.question-libre']);
    expect(repli.previousElementSibling!.classList.contains('fx-miroir-lien')).toBe(true);
    const horsDuRepli = alors!.cloneNode(true) as Element;
    horsDuRepli.querySelector('details')!.remove();
    expect(horsDuRepli.textContent).not.toContain('Question fictive de la carte 8');
    expect(jour!.querySelector('details')).toBeNull();
    const mots = jour!.textContent ?? '';
    expect(mots.indexOf('Question fictive du jour')).toBeLessThan(
      mots.indexOf('Mots fictifs du jour'),
    );
  });

  it('a stored text that reads as a crisis: the help stands over his letter and over every level', () => {
    const c = rendre({ lettreRendue: LETTRE_RENDUE, palier: PALIER, niveau: 'high' });
    const aide = c.querySelector('.fx-miroir > .fx-aide')!;
    for (const bloc of ['lettre', 'palier', '1'])
      expect([
        bloc,
        aide.compareDocumentPosition(c.querySelector(`[data-ordre="${bloc}"]`)!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ]).toEqual([bloc, Node.DOCUMENT_POSITION_FOLLOWING]);
  });

  it.each([
    ['a letter of distress stored before', 'high', 2],
    ['nothing stored before', null, 1],
  ] as const)(
    'a sentence of distress sent below, %s: the help of the top keeps its place, and only then',
    async (_cas, niveau, aides) => {
      siAlorsMock.mockResolvedValue({ ok: true, crisisLevel: 'high' });
      const servi = { siAlors: null, lettreRendue: LETTRE_RENDUE };
      const { container: c, rerender } = render(ecran({ ...servi, niveau }));
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Phrase fictive.' } });
      fireEvent.submit(screen.getByRole('textbox').closest('form')!);
      await waitFor(() => expect(c.querySelector('[data-ordre="2"] .fx-aide')).not.toBeNull());
      // The action revalidates the page: the server now reads his stored sentence as a crisis too.
      rerender(ecran({ ...servi, niveau: 'high' }));
      expect(c.querySelectorAll('.fx-aide')).toHaveLength(aides);
      expect(c.querySelector('.fx-miroir > .fx-aide') !== null).toBe(niveau !== null);
    },
  );

  it('no link, nothing of the day: his words of then alone, across the plate, and no empty side', () => {
    const c = rendre({ palier: { ...PALIER, lien: null, duJour: null } });
    const cotes = c.querySelectorAll('[data-ordre="palier"] > .fx-miroir-cote');
    expect(cotes).toHaveLength(1);
    expect(cotes[0]!.classList.contains('fx-miroir-rappel')).toBe(true);
    expect(c.querySelector('.fx-miroir-lien')).toBeNull();
    expect(c.querySelector('[data-ordre="palier"]')!.textContent).not.toContain(
      COPY['miroir.absent'],
    );
  });

  it('nothing to give back: neither block, never an empty place', () => {
    const c = rendre({});
    expect(c.querySelector('[data-ordre="palier"], [data-ordre="lettre"]')).toBeNull();
    expect(c.textContent).not.toContain(COPY['miroir.rappel.titre']);
    expect(c.textContent).not.toContain(COPY['miroir.lettre.titre']);
  });
});

/**
 * The safety net of the mirror (chromium 1440x900: his letter stored, « Franchi », and 30 s later
 * the mirror still waited for it, no full button ; a soft navigation or a reload got out of it). Reading the code found
 * nothing in the app that holds that update: the cause is below the app, or in the test setup. Still waiting for the
 * same exercise after the wait: one reload, and the server renders what it stored.
 */
describe('le filet du miroir : le serveur a rangé, le miroir ne le relit pas', () => {
  /** ATTENTE_CORRECTIONS_MS written out: the red pass plays these tests on the code without the safety net. */
  const DELAI = 8_000;
  const ENONCES = { enonce: 'Enonce fictif ?', enonceVu: 'e'.repeat(64) };
  const PHRASE = 'Si je doute, alors je relis mon plan.';
  const SA_LETTRE: Miroir = { ...MIROIR, siAlors: PHRASE, lettre: 'a-ecrire' };
  const reload = vi.fn();
  const vider = () =>
    act(async () => {
      for (let i = 0; i < 20; i++) await Promise.resolve();
    });
  const avancer = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('location', Object.assign(new URL(window.location.href), { reload }));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    reload.mockReset();
  });
  const page = (miroir: Miroir) => (
    <div data-formation="">
      <MiroirDuModule
        module="independance-education"
        miroir={miroir}
        siAlors={ENONCES}
        lettre={ENONCES}
        suite="/formation"
      />
    </div>
  );
  const envoyer = async (container: HTMLElement, zone: string, texte: string) => {
    const champ = container.querySelector<HTMLTextAreaElement>(`${zone} textarea`)!;
    fireEvent.change(champ, { target: { value: texte } });
    fireEvent.submit(champ.closest('form')!);
    await vider();
  };

  it('sa lettre rangée, le miroir attend toujours sa lettre : un seul rechargement, au bout du délai et pas avant', async () => {
    lettreMock.mockResolvedValue({ ok: true });
    const { container } = render(page(SA_LETTRE));
    await envoyer(container, '.fx-miroir-lettre', 'Lettre fictive.');
    expect(lettreMock).toHaveBeenCalledTimes(1);
    await avancer(DELAI - 1);
    expect(reload).not.toHaveBeenCalled();
    await avancer(1);
    expect(reload).toHaveBeenCalledTimes(1);
    await avancer(DELAI * 5);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('le miroir du serveur est revenu avant le délai : aucun rechargement, même si son champ reste à l’écran', async () => {
    lettreMock.mockResolvedValue({ ok: true });
    const { container, rerender } = render(page(SA_LETTRE));
    await envoyer(container, '.fx-miroir-lettre', 'Lettre fictive.');
    rerender(page({ ...MIROIR, siAlors: PHRASE, lettre: 'gardee' }));
    // The held screen keeps his field mounted, read-only: « still mounted » would reload at every letter.
    expect(container.querySelector('.fx-miroir-lettre textarea')).not.toBeNull();
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('une réponse revenue avec un niveau de crise : jamais de rechargement, l’aide ne vit que sur cette page', async () => {
    lettreMock.mockResolvedValue({ ok: true, crisisLevel: 'high' });
    const { container } = render(page(SA_LETTRE));
    await envoyer(container, '.fx-miroir-lettre', 'Texte fictif.');
    expect(lettreMock).toHaveBeenCalledTimes(1);
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('un premier essai a montré l’aide, le second est rangé sans elle : l’aide reste, jamais de rechargement', async () => {
    lettreMock
      .mockResolvedValueOnce({ ok: false, error: 'unknown', crisisLevel: 'high' })
      .mockResolvedValue({ ok: true });
    const { container } = render(page(SA_LETTRE));
    await envoyer(container, '.fx-miroir-lettre', 'Texte fictif.');
    await envoyer(container, '.fx-miroir-lettre', 'Autre texte fictif.');
    expect(lettreMock).toHaveBeenCalledTimes(2);
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
    expect(container.querySelector('.fx-aide')).not.toBeNull();
  });

  it.each([
    ['refusée', () => lettreMock.mockResolvedValue({ ok: false, error: 'invalid' })],
    ['perdue en route', () => lettreMock.mockRejectedValue(new Error('reseau'))],
  ])('une écriture %s : aucun rechargement', async (_, poser) => {
    poser();
    const { container } = render(page(SA_LETTRE));
    await envoyer(container, '.fx-miroir-lettre', 'Lettre fictive.');
    expect(lettreMock).toHaveBeenCalledTimes(1);
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('le membre a quitté le miroir avant le délai : aucun rechargement de la page où il est allé', async () => {
    lettreMock.mockResolvedValue({ ok: true });
    const { container, unmount } = render(page(SA_LETTRE));
    await envoyer(container, '.fx-miroir-lettre', 'Lettre fictive.');
    unmount();
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('sa phrase « si... alors » : le même filet, levé dès que le miroir attend la suite', async () => {
    siAlorsMock.mockResolvedValue({ ok: true });
    const fige = render(page({ ...MIROIR, lettre: 'a-ecrire' }));
    await envoyer(fige.container, '.fx-miroir-si-alors', PHRASE);
    expect(siAlorsMock).toHaveBeenCalledTimes(1);
    await avancer(DELAI);
    expect(reload).toHaveBeenCalledTimes(1);
    fige.unmount();
    reload.mockReset();
    const relu = render(page({ ...MIROIR, lettre: 'a-ecrire' }));
    await envoyer(relu.container, '.fx-miroir-si-alors', PHRASE);
    relu.rerender(page(SA_LETTRE));
    await avancer(DELAI * 2);
    expect(reload).not.toHaveBeenCalled();
  });
});

/**
 * The safety net of the test: stored, the refresh left the test on
 * screen, « Réponses enregistrées », its corrections never came in 90 s. Still here after the wait: one reload ; the
 * server, which kept the series, renders the corrections. The same remedy as « Commencer » (entree-commencer.test.tsx).
 */
describe('le filet du test : les corrections qui ne viennent pas apres un envoi garde', () => {
  /** ATTENTE_CORRECTIONS_MS written out: the red pass plays these tests on the code without the safety net. */
  const DELAI = 8_000;
  const reload = vi.fn();
  const vider = () =>
    act(async () => {
      for (let i = 0; i < 20; i++) await Promise.resolve();
    });
  const avancer = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('location', Object.assign(new URL(window.location.href), { reload }));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    reload.mockReset();
  });
  async function envoyer(reponse: unknown) {
    testMock.mockResolvedValue(reponse);
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} />);
    choisir('Option B');
    choisir('Option E');
    valider();
    await vider();
    expect(testMock).toHaveBeenCalledTimes(1);
  }

  it('les corrections ne viennent pas : un seul rechargement, au bout du delai et pas avant', async () => {
    await envoyer({ ok: true, resultats: [] });
    await avancer(DELAI - 1);
    expect(reload).not.toHaveBeenCalled();
    await avancer(1);
    expect(reload).toHaveBeenCalledTimes(1);
    await avancer(DELAI * 5);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(ATTENTE_CORRECTIONS_MS).toBe(DELAI);
  });

  it('les corrections viennent, le test quitte la page : aucun rechargement', async () => {
    await envoyer({ ok: true, resultats: [] });
    cleanup();
    await avancer(DELAI * 5);
    expect(reload).not.toHaveBeenCalled();
  });

  it('un refus du serveur ne recharge rien, meme longtemps apres : son message reste', async () => {
    await envoyer({ ok: false, error: 'invalid_input' });
    await avancer(DELAI * 5);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe(COPY['carte.erreur.invalide']);
  });

  it('le membre quitte le test pendant l envoi : la page atteinte ne se recharge pas', async () => {
    let repondre: (r: unknown) => void = () => {};
    testMock.mockReturnValue(
      new Promise((ok) => {
        repondre = ok;
      }),
    );
    render(<TestDeNotion items={ITEMS} cleEtape={CLE} />);
    choisir('Option B');
    choisir('Option E');
    valider();
    await vider();
    cleanup();
    repondre({ ok: true, resultats: [] });
    await vider();
    await avancer(DELAI * 5);
    expect(reload).not.toHaveBeenCalled();
  });

  it('hors ligne au bout du delai, puis le reseau revient : un seul rechargement', async () => {
    await envoyer({ ok: true, resultats: [] });
    const enLigne = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await avancer(DELAI);
    expect(reload).not.toHaveBeenCalled();
    enLigne.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('hors ligne au bout du delai : pas de rechargement tant que le reseau manque, la ligne dit deja de recharger', async () => {
    await envoyer({ ok: true, resultats: [] });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await avancer(DELAI * 5);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe(COPY['test.envoye']);
  });
});

describe('le moment fort du miroir', () => {
  const image = (n: string) => ({ clair: `/a/${n}-clair.webp`, sombre: `/a/${n}-sombre.webp` });
  const ILLUSTRATION = { fond: image('fond'), calques: [image('p1'), image('p2')] };
  const miroirAvec = (illustration: typeof ILLUSTRATION | null) =>
    render(
      <MiroirDuModule
        module="independance-education"
        miroir={MIROIR}
        siAlors={SI_ALORS}
        lettre={LETTRE}
        suite="/formation"
        illustration={illustration}
      />,
    ).container;

  it('sous le titre du miroir et avant sa paire : une image qui dit son idee, son fond et ses deux calques', () => {
    const c = miroirAvec(ILLUSTRATION);
    const m = screen.getByRole('img', { name: COPY['moment.miroir'] });
    expect(m.getAttribute('data-moment')).toBe('miroir');
    expect(m.previousElementSibling?.textContent).toBe(COPY['miroir.titre']);
    expect(m.nextElementSibling).toBe(c.querySelector('.fx-miroir-paire'));
    // Below the corrections: never fetched ahead of them.
    expect(
      [...m.querySelectorAll('img')].every((i) => i.getAttribute('fetchpriority') === 'low'),
    ).toBe(true);
    expect([...m.querySelectorAll('img')].map((i) => i.getAttribute('data-partie'))).toEqual([
      null,
      null,
      '1',
      '1',
      '2',
      '2',
    ]);
  });

  it('sans illustration : aucune image, le miroir reste tel quel', () => {
    const c = miroirAvec(null);
    expect(c.querySelector('.fx-moment')).toBeNull();
    expect(c.querySelector('.fx-miroir-paire')).not.toBeNull();
  });
});
