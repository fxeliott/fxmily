// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { DerouleChoixSchema } from '@/lib/pedagogie/deroule';

const { declarerMock, deposerMock, jetonMock, refreshMock } = vi.hoisted(() => ({
  declarerMock: vi.fn(),
  deposerMock: vi.fn(),
  jetonMock: vi.fn(),
  refreshMock: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  declarerVisionnageAction: declarerMock,
  deposerQuestionLibreAction: deposerMock,
}));
vi.mock('@/app/(pedagogie)/formation/jeton-question', () => ({
  jetonDeQuestionAction: jetonMock,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { EcranRetenu } from './ecran-retenu';
import { QuestionAvant } from './ouverture-module';
import { minutage, PorteVideo } from './porte-video';

/**
 * The gate of the video step and the question « avant » of the opening. Fictive items and texts only:
 * the action is a mock, the server judges in the real app ; here the screen is proved on what it sends and shows.
 */
const ITEMS = [
  {
    id: 'q-fictive-1',
    enonce: 'Premiere question inventee ?',
    options: ['Option A inventee', 'Option B inventee'],
  },
  {
    id: 'q-fictive-2',
    enonce: 'Seconde question inventee ?',
    options: ['Option C inventee', 'Option D inventee', 'Option E inventee'],
  },
];
const CLES = {
  cleVideo: 'independance-education.video.1',
  cleEtape: 'independance-education.video',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const brut = { normalizer: (s: string) => s };
/** A fictive Vimeo id, built here: no ten-digit literal outside `parcours.ts` (`formation-module.test.ts`). */
const VIDEO_FICTIVE = String(10 ** 9 + 1);

const ratee = (debutMs: number | null) => ({
  ok: true,
  reussie: false,
  porte: {
    itemId: 'x',
    reussie: false,
    ancre: debutMs === null ? null : { videoId: VIDEO_FICTIVE, debutMs },
  },
  etapeFaite: false,
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function ouvrir(questions = ITEMS) {
  const r = render(<PorteVideo {...CLES} questions={questions} />);
  fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
  return r;
}
const choisir = (texte: string) => fireEvent.click(screen.getByLabelText(texte));
const valider = () =>
  fireEvent.click(screen.getByRole('button', { name: COPY['certitude.certain'] }));
const envoi = (n: number) => declarerMock.mock.calls[n]![0];

/** One question of three options, drawn from this many answers already kept (melange-options.test.ts holds the draws). */
const melangee = (essai: number) => [
  { ...ITEMS[1]!, melange: { graine: 'graine-fictive', essai } },
];
/** The options as shown, by their letter. */
const lettres = () =>
  [...document.querySelectorAll('.fx-porte-option')]
    .map((l) => l.textContent!.split(' ')[1])
    .join('');

describe('l ordre des options de la porte', () => {
  it('melange : la porte montre l ordre tire et envoie le rang de la banque', async () => {
    declarerMock.mockResolvedValue(ratee(null));
    render(<PorteVideo {...CLES} questions={melangee(1)} />);
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    expect(lettres()).toBe('EDC');
    expect(
      [...document.querySelectorAll<HTMLInputElement>('.fx-porte-option input')].map(
        (r) => r.value,
      ),
    ).toEqual(['2', '1', '0']);
    choisir('Option E inventee');
    valider();
    await waitFor(() => expect(declarerMock).toHaveBeenCalledTimes(1));
    expect(envoi(0).question).toMatchObject({ itemId: 'q-fictive-2', choix: 2 });
  });

  it('melange : une page relue ne deplace pas les options de la porte ouverte', () => {
    const { rerender } = render(<PorteVideo {...CLES} questions={melangee(0)} />);
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    expect(lettres()).toBe('CED');
    rerender(<PorteVideo {...CLES} questions={melangee(1)} />);
    expect(lettres()).toBe('CED');
  });

  it('melange : une question manquee puis reposee est tiree a nouveau, une seule fois', async () => {
    declarerMock.mockResolvedValue(ratee(null));
    const { rerender } = render(<PorteVideo {...CLES} questions={melangee(2)} />);
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    expect(lettres()).toBe('EDC');
    choisir('Option D inventee');
    valider();
    await waitFor(() => expect(lettres()).toBe('DCE'));
    // The page read again after its answer counts it too: it is not counted twice.
    rerender(<PorteVideo {...CLES} questions={melangee(3)} />);
    expect(lettres()).toBe('DCE');
  });

  it('melange : une question arrivee dans la porte ouverte garde le compte de ses reponses', async () => {
    declarerMock.mockResolvedValue(ratee(null));
    const { rerender } = render(<PorteVideo {...CLES} questions={[ITEMS[0]!]} />);
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    rerender(<PorteVideo {...CLES} questions={melangee(2)} />);
    expect(lettres()).toBe('EDC');
    choisir('Option D inventee');
    valider();
    // Two answers kept, then this one: the fourth draw, never the second.
    await waitFor(() => expect(lettres()).toBe('DCE'));
  });

  it('melange : un envoi perdu garde l ordre a l ecran et l option choisie', async () => {
    declarerMock.mockRejectedValue(new Error('reseau fictif'));
    render(<PorteVideo {...CLES} questions={melangee(2)} />);
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    choisir('Option D inventee');
    valider();
    await waitFor(() => expect(screen.getByText(COPY['carte.erreur.inconnue'], brut)).toBeTruthy());
    expect(lettres()).toBe('EDC');
    expect((screen.getByLabelText('Option D inventee') as HTMLInputElement).checked).toBe(true);
  });
});

describe('porte de l etape video', () => {
  it('banque vide : l etat nomme, aucun bouton ni formulaire', () => {
    const { container } = render(<PorteVideo {...CLES} questions={[]} />);
    expect(screen.getByText(COPY['visionnage.indisponible'])).toBeTruthy();
    expect(container.querySelector('button, form, input')).toBeNull();
  });

  it('avant la declaration : un seul bouton, aucune question ; apres, la question prend le focus', () => {
    render(<PorteVideo {...CLES} questions={ITEMS} />);
    expect(screen.queryByText('Premiere question inventee ?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    expect(document.activeElement?.textContent).toBe('Premiere question inventee ?');
    expect(screen.getAllByRole('radio')).toHaveLength(2);
  });

  it('sans choix : le message dit de choisir, rien n est envoye', () => {
    ouvrir();
    valider();
    expect(screen.getByText(COPY['carte.erreur.choix-vide'])).toBeTruthy();
    expect(declarerMock).not.toHaveBeenCalled();
  });

  it('bonne reponse, etape faite : les cles du serveur, l index choisi, des cles neuves ; validee, rafraichie a Continuer', async () => {
    declarerMock.mockResolvedValue({
      ok: true,
      reussie: true,
      porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
      etapeFaite: true,
    });
    ouvrir();
    choisir('Option B inventee');
    valider();
    await waitFor(() => expect(screen.getByText(COPY['visionnage.reussie'], brut)).toBeTruthy());
    const e = envoi(0);
    expect(Object.keys(e).sort()).toEqual(['completion', 'declaration', 'question']);
    expect(e.declaration).toMatchObject({
      kind: 'video_declaree_vue',
      unitKey: CLES.cleVideo,
      payload: {},
    });
    expect(e.completion).toMatchObject({
      kind: 'unite_completee',
      unitKey: CLES.cleEtape,
      payload: {},
    });
    expect(e.question).toMatchObject({ itemId: 'q-fictive-1', choix: 1 });
    for (const k of [
      e.declaration.eventKey,
      e.completion.eventKey,
      e.question.attemptKey,
      e.question.seriesId,
    ])
      expect(k).toMatch(UUID);
    expect(screen.queryByRole('radio')).toBeNull();
    // The screen never moves by itself ; « Continuer » rends the page the server serves.
    expect(refreshMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it('module a deux videos ; apres la premiere partie, Continuer montre la porte de la seconde', async () => {
    const SECONDE = [
      {
        id: 'q-fictive-b',
        enonce: 'Question inventee de la seconde video ?',
        options: ['Option F inventee', 'Option G inventee'],
      },
    ];
    const etape = 'module-fictif.video';
    const { rerender } = render(
      <PorteVideo cleVideo="module-fictif.video.1" cleEtape={etape} questions={ITEMS} />,
    );
    // The revalidated page comes back with the action: it serves the gate of the SECOND video at the same place.
    declarerMock.mockImplementationOnce(async () => {
      rerender(
        <PorteVideo cleVideo="module-fictif.video.2" cleEtape={etape} questions={SECONDE} />,
      );
      return {
        ok: true,
        reussie: true,
        porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
        etapeFaite: false,
      };
    });
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    choisir('Option A inventee');
    valider();
    const ligne = await screen.findByText(COPY['visionnage.partie-validee']);
    await waitFor(() => expect(document.activeElement).toBe(ligne));
    expect(refreshMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    const declarer = screen.getByRole('button', { name: COPY['visionnage.declarer'] });
    await waitFor(() => expect(document.activeElement).toBe(declarer));
    fireEvent.click(declarer);
    expect(screen.getByText('Question inventee de la seconde video ?')).toBeTruthy();
    declarerMock.mockResolvedValueOnce({
      ok: true,
      reussie: true,
      porte: { itemId: 'q-fictive-b', reussie: true, ancre: null },
      etapeFaite: true,
    });
    choisir('Option G inventee');
    valider();
    await waitFor(() => expect(screen.getByText(COPY['visionnage.reussie'], brut)).toBeTruthy());
    expect(envoi(1).declaration.unitKey).toBe('module-fictif.video.2');
    expect(envoi(1).question).toMatchObject({ itemId: 'q-fictive-b', choix: 1 });
  });

  it('une partie validee relache la boite ; si la page cesse de servir la porte, elle disparait', async () => {
    let servir: ((v: boolean) => void) | null = null;
    function Hote() {
      const [servie, setServie] = useState(true);
      servir = setServie;
      return (
        <EcranRetenu>{servie ? <PorteVideo {...CLES} questions={ITEMS} /> : null}</EcranRetenu>
      );
    }
    declarerMock.mockResolvedValueOnce({
      ok: true,
      reussie: true,
      porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
      etapeFaite: false,
    });
    render(<Hote />);
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    choisir('Option A inventee');
    valider();
    await screen.findByText(COPY['visionnage.partie-validee']);
    act(() => servir?.(false));
    expect(screen.queryByText(COPY['visionnage.partie-validee'])).toBeNull();
  });

  it('bonne reponse d une partie seulement : jamais l etape suivante annoncee', async () => {
    declarerMock.mockResolvedValue({
      ok: true,
      reussie: true,
      porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
      etapeFaite: false,
    });
    ouvrir();
    choisir('Option A inventee');
    valider();
    await waitFor(() => expect(screen.getByText(COPY['visionnage.partie-validee'])).toBeTruthy());
    expect(screen.queryByText(COPY['visionnage.reussie'], brut)).toBeNull();
  });

  it('mauvaise reponse : a revoir avec la minute, jamais la bonne option ; la question suivante, choix vide', async () => {
    declarerMock.mockResolvedValue(ratee(192_000));
    const { container } = ouvrir();
    choisir('Option A inventee');
    valider();
    await waitFor(() => expect(screen.getByText('Seconde question inventee ?')).toBeTruthy());
    const statut = screen.getByRole('status');
    expect(statut.textContent).toContain(COPY['visionnage.a-revoir']);
    expect(statut.textContent).toContain('3:12');
    expect(container.textContent).not.toContain(COPY['carte.test.bonne-reponse'].split('{')[0]!);
    expect(container.textContent).not.toContain(COPY['visionnage.reussie']);
    expect(screen.queryByText('Premiere question inventee ?')).toBeNull();
    expect(container.querySelectorAll('input:checked')).toHaveLength(0);
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('une banque d un item, ratee puis le meme choix : une nouvelle tentative, avec des cles neuves', async () => {
    declarerMock.mockResolvedValue(ratee(null));
    ouvrir([ITEMS[0]!]);
    choisir('Option A inventee');
    valider();
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(COPY['visionnage.a-revoir']),
    );
    choisir('Option A inventee');
    valider();
    await waitFor(() => expect(declarerMock).toHaveBeenCalledTimes(2));
    expect(envoi(1).question.attemptKey).not.toBe(envoi(0).question.attemptKey);
    expect(envoi(1).declaration.eventKey).not.toBe(envoi(0).declaration.eventKey);
  });

  it('envoi perdu puis reessai : les memes cles, le message d erreur, rien de valide', async () => {
    declarerMock
      .mockRejectedValueOnce(new Error('reseau'))
      .mockResolvedValueOnce({ ok: false, error: 'unknown_item' });
    ouvrir();
    choisir('Option A inventee');
    valider();
    await waitFor(() => expect(screen.getByText(COPY['carte.erreur.inconnue'])).toBeTruthy());
    valider();
    await waitFor(() => expect(screen.getByText(COPY['carte.erreur.item-inconnu'])).toBeTruthy());
    // The same keys ; only the déroulé of the question moves (its second try).
    const sansDeroule = (e: { question: object }) => ({
      ...e,
      question: { ...e.question, deroule: undefined },
    });
    expect(sansDeroule(envoi(1))).toEqual(sansDeroule(envoi(0)));
    expect(envoi(0).question.deroule).toMatchObject({ essais: 1 });
    expect(envoi(1).question.deroule).toMatchObject({ essais: 2 });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('la question suivante d une reponse ratee, montree page cachee, compte une sortie des son affichage', async () => {
    let visibilite: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilite,
    });
    try {
      let rendre: (v: unknown) => void = () => {};
      declarerMock
        .mockImplementationOnce(
          () =>
            new Promise((ok) => {
              rendre = ok;
            }),
        )
        .mockResolvedValueOnce(ratee(null));
      ouvrir();
      choisir('Option A inventee');
      valider();
      await waitFor(() => expect(declarerMock).toHaveBeenCalledTimes(1));
      // He leaves the page while his answer is sent ; the next question shows while he is away.
      visibilite = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
      await act(async () => rendre(ratee(null)));
      await waitFor(() => expect(screen.getByLabelText('Option C inventee')).toBeTruthy());
      visibilite = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      choisir('Option C inventee');
      valider();
      await waitFor(() => expect(declarerMock).toHaveBeenCalledTimes(2));
      // Born hidden, visible later: one exit, although no event said « hidden » while it was shown.
      expect(envoi(1).question.deroule).toMatchObject({ sorties: 1 });
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  it('un changement de choix compte dans le deroule de la question, jamais l option abandonnee', async () => {
    declarerMock.mockResolvedValue(ratee(null));
    // The three-option question alone: on a two-option one, the server keeps no déroulé
    // (formation-actions.test.ts, « question de la video a deux options »).
    ouvrir([ITEMS[1]!]);
    choisir('Option C inventee');
    choisir('Option D inventee');
    valider();
    await waitFor(() => expect(declarerMock).toHaveBeenCalledTimes(1));
    const d = envoi(0).question.deroule;
    expect(d).toMatchObject({ v: 1, changements: 1, essais: 1 });
    expect(d).not.toHaveProperty('premierChoix');
    expect(DerouleChoixSchema.safeParse(d).success).toBe(true);
    expect(envoi(0).question).toMatchObject({ choix: 1 });
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(COPY['visionnage.a-revoir']),
    );
  });

  it('la minute d une ancre, comme les cartes l ecrivent', () => {
    expect(minutage(0)).toBe('0:00');
    expect(minutage(59_999)).toBe('0:59');
    expect(minutage(192_000)).toBe('3:12');
    expect(minutage(3_723_000)).toBe('1:02:03');
  });
});

describe('A6.1b : l heure de la question apres la video, signee quand elle s affiche', () => {
  afterEach(() => jetonMock.mockReset());
  const laisserRevenir = () => act(async () => {});

  it('le jeton est demande a l ouverture de la question, jamais au rendu de la page, et part avec la reponse', async () => {
    jetonMock.mockResolvedValue('jeton-fictif-q1');
    declarerMock.mockResolvedValue(ratee(null));
    render(<PorteVideo {...CLES} questions={ITEMS} />);
    await laisserRevenir();
    expect(jetonMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    await waitFor(() => expect(jetonMock).toHaveBeenCalledTimes(1));
    expect(jetonMock).toHaveBeenCalledWith({ itemId: 'q-fictive-1' });
    await laisserRevenir();
    choisir('Option A inventee');
    valider();
    await waitFor(() => expect(declarerMock).toHaveBeenCalledTimes(1));
    expect(envoi(0).question).toMatchObject({
      itemId: 'q-fictive-1',
      affichage: 'jeton-fictif-q1',
    });
  });

  it('la question suivante d une reponse ratee demande son propre jeton ; tant qu il n est pas revenu, celui de la premiere ne la date jamais', async () => {
    // No request left over from the test before: its missed answer showed the next question as it ended.
    expect(jetonMock).not.toHaveBeenCalled();
    jetonMock.mockResolvedValueOnce('jeton-fictif-q1').mockReturnValueOnce(new Promise(() => {}));
    declarerMock.mockResolvedValue(ratee(null));
    ouvrir();
    await waitFor(() => expect(jetonMock).toHaveBeenCalledTimes(1));
    expect(jetonMock).toHaveBeenLastCalledWith({ itemId: 'q-fictive-1' });
    await laisserRevenir();
    choisir('Option A inventee');
    valider();
    await waitFor(() => expect(jetonMock).toHaveBeenCalledTimes(2));
    expect(jetonMock).toHaveBeenLastCalledWith({ itemId: 'q-fictive-2' });
    choisir('Option C inventee');
    valider();
    await waitFor(() => expect(declarerMock).toHaveBeenCalledTimes(2));
    expect(envoi(0).question).toMatchObject({
      itemId: 'q-fictive-1',
      affichage: 'jeton-fictif-q1',
    });
    expect(envoi(1).question).toMatchObject({ itemId: 'q-fictive-2' });
    expect(envoi(1).question).not.toHaveProperty('affichage');
  });

  it('une question partie avant que sa demande parte ne demande aucun jeton', async () => {
    jetonMock.mockResolvedValue('jeton-fictif-q1');
    const r = ouvrir();
    r.unmount();
    await laisserRevenir();
    expect(jetonMock).not.toHaveBeenCalled();
  });

  it('jeton en panne : la reponse part sans heure, jamais refusee, et jamais avec un jeton venu de la page', async () => {
    jetonMock.mockRejectedValue(new Error('panne fictive'));
    declarerMock.mockResolvedValue(ratee(null));
    ouvrir(ITEMS.map((q) => ({ ...q, affichage: 'jeton-fictif-de-la-page' })));
    await waitFor(() => expect(jetonMock).toHaveBeenCalledTimes(1));
    await laisserRevenir();
    choisir('Option A inventee');
    valider();
    await waitFor(() => expect(declarerMock).toHaveBeenCalledTimes(1));
    expect(envoi(0).question).toMatchObject({ itemId: 'q-fictive-1' });
    expect(envoi(0).question).not.toHaveProperty('affichage');
  });
});

describe('question avant de l ouverture', () => {
  const PROPS = {
    questionKey: 'independance-education.question-fictive',
    enonce: 'Avant inventee ?',
    enonceVu: 'e'.repeat(64),
    cleEtape: 'independance-education.question-libre',
    lienTextes: true,
  };
  const repondre = (texte: string) => {
    const zone = screen.getByRole('textbox');
    fireEvent.change(zone, { target: { value: texte } });
    fireEvent.submit(zone.closest('form')!);
  };

  it('envoyee au moment avant : sa cle, son empreinte, une completion qui nomme l etape ; Passer disparait', async () => {
    deposerMock.mockResolvedValue({ ok: true });
    render(<QuestionAvant {...PROPS} />);
    repondre('Reponse inventee');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(deposerMock.mock.calls[0]![0]).toMatchObject({
      moment: 'avant',
      questionKey: PROPS.questionKey,
      enonceVu: PROPS.enonceVu,
      reponse: 'Reponse inventee',
      deroule: expect.objectContaining({ v: 1, frappes: 1, essais: 1 }),
      completion: { kind: 'unite_completee', unitKey: PROPS.cleEtape, payload: {} },
    });
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: COPY['ouverture.avant.passer'] })).toBeNull(),
    );
  });

  it('A6.1b : le jeton que la page a signe part avec la reponse avant ; sans jeton, la reponse part sans', async () => {
    deposerMock.mockResolvedValue({ ok: true });
    const { unmount } = render(<QuestionAvant {...PROPS} affichage="jeton-fictif-avant" />);
    repondre('Reponse inventee');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(deposerMock.mock.calls[0]![0]).toMatchObject({
      moment: 'avant',
      affichage: 'jeton-fictif-avant',
    });
    unmount();
    render(<QuestionAvant {...PROPS} />);
    repondre('Reponse inventee');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(2));
    expect(deposerMock.mock.calls[1]![0]).not.toHaveProperty('affichage');
  });

  it('la reponse avant part avec le premier jeton de sa page, jamais celui d une relecture', async () => {
    deposerMock.mockResolvedValue({ ok: true });
    const { rerender } = render(<QuestionAvant {...PROPS} affichage="jeton-fictif-premier" />);
    rerender(<QuestionAvant {...PROPS} affichage="jeton-fictif-relecture" />);
    repondre('Reponse inventee');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(deposerMock.mock.calls[0]![0]).toMatchObject({ affichage: 'jeton-fictif-premier' });
  });

  it('Passer : rien n est envoye, la ligne qui le remplace prend le focus', () => {
    render(<QuestionAvant {...PROPS} />);
    fireEvent.click(screen.getByRole('button', { name: COPY['ouverture.avant.passer'] }));
    const ligne = screen.getByText(COPY['ouverture.avant.passee']);
    expect(document.activeElement).toBe(ligne);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(deposerMock).not.toHaveBeenCalled();
  });

  it('un niveau de crise rendu par le serveur montre l aide, meme sur un envoi refuse', async () => {
    deposerMock.mockResolvedValue({ ok: false, error: 'step_closed', crisisLevel: 'high' });
    const { container } = render(<QuestionAvant {...PROPS} />);
    repondre('Texte invente');
    await waitFor(() => expect(container.querySelector('.fx-aide')).not.toBeNull());
  });

  // Product decision, short and frank: the first free field of the module says, once, how
  // long what he sends is kept, how to erase it, and to write about his trading, not his health ; then one quiet link to
  // the formation section of the privacy page. Who reads is said by the entry (`qui-lit.phrase`), not repeated here.
  it('juste sous la zone, nommee par elle, ce que l app garde, et un seul lien vers la section formation', () => {
    const { container } = render(<QuestionAvant {...PROPS} />);
    const notes = container.querySelectorAll('.fx-garde');
    expect(notes).toHaveLength(1);
    const note = notes[0]!;
    expect(note.textContent).toBe(
      `${COPY['ouverture.avant.garde']} ${COPY['ouverture.avant.garde-lien']}`,
    );
    const liens = note.querySelectorAll('a');
    expect(liens).toHaveLength(1);
    expect(liens[0]!.getAttribute('href')).toBe('/legal/privacy#formation');
    expect(liens[0]!.textContent).toBe(COPY['ouverture.avant.garde-lien']);
    // Right under the zone, before the state line and the sending button ; the zone names it for a screen reader.
    const zone = screen.getByRole('textbox');
    expect(zone.nextElementSibling).toBe(note);
    expect(zone.getAttribute('aria-describedby')).toBe(note.id);
    const envoyer = screen.getByRole('button', { name: COPY['carte.question.repondre'] });
    expect(note.compareDocumentPosition(envoyer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('textes legaux encore fermes (un testeur avant l ouverture) : la phrase reste, le lien non', () => {
    const { container } = render(<QuestionAvant {...PROPS} lienTextes={false} />);
    const note = container.querySelector('.fx-garde')!;
    expect(note.textContent).toBe(COPY['ouverture.avant.garde']);
    expect(note.querySelector('a')).toBeNull();
  });

  // A member who wrote that he is not well reads the crisis numbers, never « pas de ta santé »
  // under them ; on a refused write with a crisis level as on an accepted one.
  it.each([
    ['refuse', { ok: false, error: 'step_closed', crisisLevel: 'high' }],
    ['accepte', { ok: true, crisisLevel: 'high' }],
  ] as const)(
    'A9 : envoi %s avec un niveau de crise : l aide, et plus la note',
    async (_, resultat) => {
      deposerMock.mockResolvedValue(resultat);
      const { container } = render(<QuestionAvant {...PROPS} />);
      expect(container.querySelector('.fx-garde')).not.toBeNull();
      repondre('Texte invente');
      await waitFor(() => expect(container.querySelector('.fx-aide')).not.toBeNull());
      expect(container.querySelector('.fx-garde')).toBeNull();
      expect(screen.getByRole('textbox').getAttribute('aria-describedby')).toBeNull();
    },
  );

  it('Passer retire la note avec la question ; une reponse envoyee la laisse sous les yeux', async () => {
    const { container, unmount } = render(<QuestionAvant {...PROPS} />);
    fireEvent.click(screen.getByRole('button', { name: COPY['ouverture.avant.passer'] }));
    expect(container.querySelector('.fx-garde')).toBeNull();
    unmount();
    deposerMock.mockResolvedValue({ ok: true });
    const second = render(<QuestionAvant {...PROPS} />);
    repondre('Reponse inventee');
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: COPY['ouverture.avant.passer'] })).toBeNull(),
    );
    expect(second.container.querySelectorAll('.fx-garde')).toHaveLength(1);
  });
});
