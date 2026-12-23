// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

const { seanceMock, refreshMock } = vi.hoisted(() => ({
  seanceMock: vi.fn<(...a: unknown[]) => Promise<unknown>>(),
  refreshMock: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  deposerSeanceAction: seanceMock,
  deposerQuestionLibreAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { RetourDeSeanceRetenu } from './ouverture-module';

/**
 * Product decision: the first screen of module 2, his return on
 * his sentence « si... alors ». Fictive sentence and texts only: the action is a mock, the server judges in the real
 * app ; here the screen is proved on what it sends and shows, in its boundary as the page renders it.
 */
const M2 = 'parametres-tradingview' as const;
const PHRASE = 'Si je doute, alors je ne prends rien (phrase inventee).';
const ENONCE = 'Une consigne fictive du retour.';
const VU = 'f'.repeat(64);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

afterEach(() => {
  cleanup();
  seanceMock.mockReset();
  refreshMock.mockReset();
  window.sessionStorage.clear();
});

// The very component the page mounts, its boundary included.
const rendre = (phrase: string | null = PHRASE) =>
  render(<RetourDeSeanceRetenu module={M2} seance={{ phrase, enonce: ENONCE, enonceVu: VU }} />);
const sansRetour = <RetourDeSeanceRetenu module={M2} seance={null} />;
const envoi = (i = 0) => seanceMock.mock.calls[i]![0] as Record<string, unknown>;
const ecrire = (c: HTMLElement, texte: string) => {
  const zone = c.querySelector('textarea')!;
  fireEvent.change(zone, { target: { value: texte } });
  fireEvent.submit(zone.closest('form')!);
};

describe('le retour sur sa phrase, premier ecran du module 2', () => {
  it('sa phrase relue au-dessus, son champ, « Pas encore trade » ; aucune date, aucune duree', () => {
    const { container } = rendre();
    expect(screen.getByText(COPY['seance.titre'])).toBeTruthy();
    expect(screen.getByText(COPY['seance.rappel'])).toBeTruthy();
    expect(screen.getByText(PHRASE)).toBeTruthy();
    expect(container.querySelector('textarea')).not.toBeNull();
    expect(screen.getByRole('button', { name: COPY['seance.pas-encore'] })).toBeTruthy();
    expect(container.textContent).not.toMatch(/\d/);
  });

  it('ses deux reponses sont dans la meme rangee, sous le champ : « J ai repondu », puis « Pas encore trade »', () => {
    const { container } = rendre();
    const rangee = container.querySelector('form > .fx-question-pied')!;
    expect([...rangee.querySelectorAll('button')].map((b) => [b.type, b.textContent])).toEqual([
      ['submit', COPY['carte.question.repondre']],
      ['button', COPY['seance.pas-encore']],
    ]);
  });

  it('une ligne : envoyee sous son geste et l empreinte lue, puis « Continuer » montre la suite', async () => {
    seanceMock.mockResolvedValue({ ok: true });
    const { container } = rendre();
    ecrire(container, 'Ligne inventee de sa seance.');
    await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(1));
    expect(envoi()).toMatchObject({
      module: M2,
      geste: 'ligne',
      enonceVu: VU,
      reponse: 'Ligne inventee de sa seance.',
      // How he wrote it travels with his line (numbers only, never a word).
      deroule: expect.objectContaining({ v: 1, frappes: 1, essais: 1 }),
    });
    expect(envoi().eventKey).toMatch(UUID);
    await waitFor(() => expect(screen.getByText(COPY['seance.rangee'])).toBeTruthy());
    expect(screen.queryByRole('button', { name: COPY['seance.pas-encore'] })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it('A6.1b : le jeton que la page a signe part avec sa ligne ; sans jeton, sa ligne part sans', async () => {
    seanceMock.mockResolvedValue({ ok: true });
    const avec = render(
      <RetourDeSeanceRetenu
        module={M2}
        seance={{ phrase: PHRASE, enonce: ENONCE, enonceVu: VU, affichage: 'jeton-fictif-seance' }}
      />,
    );
    ecrire(avec.container, 'Ligne inventee de sa seance.');
    await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(1));
    expect(envoi()).toMatchObject({ geste: 'ligne', affichage: 'jeton-fictif-seance' });
    avec.unmount();
    const { container } = rendre();
    ecrire(container, 'Ligne inventee de sa seance.');
    await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(2));
    expect(envoi(1)).not.toHaveProperty('affichage');
  });

  it('sa ligne part avec le premier jeton de sa page, jamais celui d une relecture', async () => {
    seanceMock.mockResolvedValue({ ok: true });
    const seance = (affichage: string) => ({
      phrase: PHRASE,
      enonce: ENONCE,
      enonceVu: VU,
      affichage,
    });
    const { container, rerender } = render(
      <RetourDeSeanceRetenu module={M2} seance={seance('jeton-fictif-premier')} />,
    );
    rerender(<RetourDeSeanceRetenu module={M2} seance={seance('jeton-fictif-relecture')} />);
    ecrire(container, 'Ligne inventee de sa seance.');
    await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(1));
    expect(envoi()).toMatchObject({ geste: 'ligne', affichage: 'jeton-fictif-premier' });
  });

  it('« Pas encore trade » : son geste, sans aucun texte, puis la ligne rangee qui prend le focus', async () => {
    seanceMock.mockResolvedValue({ ok: true });
    const { container } = rendre();
    fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] }));
    await waitFor(() => expect(screen.getByText(COPY['seance.rangee'])).toBeTruthy());
    expect(envoi()).toMatchObject({ module: M2, geste: 'pas-encore', enonceVu: VU });
    expect(envoi()).not.toHaveProperty('reponse');
    // The focus is set by an effect once the line shows: read it once that effect ran.
    await waitFor(() => expect(document.activeElement?.textContent).toBe(COPY['seance.rangee']));
    expect(container.querySelector('textarea')).toBeNull();
  });

  it('un texte de detresse : l aide reste a l ecran apres l envoi, a cote de « C est note »', async () => {
    seanceMock.mockResolvedValue({ ok: true, crisisLevel: 'high' });
    const { container } = rendre();
    ecrire(container, 'Une ligne fictive.');
    await waitFor(() => expect(screen.getByText(COPY['carte.aide.titre'])).toBeTruthy());
    expect(screen.getByText(COPY['seance.rangee'])).toBeTruthy();
  });

  // The revalidated page comes back with the action and no longer renders the return (it is stored) ;
  // the boundary keeps the screen, its crisis help and « C'est noté », until « Continuer ».
  it('une ligne, la page revalidee sans retour ; l aide et « C est note » restent jusqu a « Continuer »', async () => {
    const { container, rerender } = rendre();
    seanceMock.mockImplementationOnce(async () => {
      rerender(sansRetour);
      return { ok: true, crisisLevel: 'high' };
    });
    ecrire(container, 'Une ligne fictive.');
    await waitFor(() => expect(screen.getByText(COPY['carte.aide.titre'])).toBeTruthy());
    expect(screen.getByText(COPY['seance.rangee'])).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(COPY['seance.rangee'])).toBeNull();
  });

  it('« Pas encore trade », la page revalidee sans retour ; « C est note » reste jusqu a « Continuer »', async () => {
    const { rerender } = rendre();
    seanceMock.mockImplementationOnce(async () => {
      rerender(sansRetour);
      return { ok: true };
    });
    fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] }));
    await waitFor(() => expect(screen.getByText(COPY['seance.rangee'])).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    expect(screen.queryByText(COPY['seance.rangee'])).toBeNull();
  });

  // A refused gesture means the screen was built on a state the server no longer holds (his
  // sentence written in another tab, a changed statement): the page reads it again, the screen never stays stuck.
  it('m4 : un geste refuse (invalid_input) relit la page ; un envoi perdu ne la relit pas', async () => {
    seanceMock
      .mockResolvedValueOnce({ ok: false, error: 'unknown' })
      .mockResolvedValueOnce({ ok: false, error: 'invalid_input' });
    rendre(null);
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    await waitFor(() => expect(screen.getByText(COPY['seance.erreur'])).toBeTruthy());
    expect(screen.queryByText(COPY['carte.question.erreur'])).toBeNull();
    expect(refreshMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
  });

  // A line refused for a state the server no longer holds reads the page again, as a gesture does.
  it.each(['step_closed', 'invalid_input'])(
    'm4 : une ligne refusee (%s) relit la page une fois ; son texte reste',
    async (raison) => {
      seanceMock.mockResolvedValue({ ok: false, error: raison });
      const { container } = rendre();
      ecrire(container, 'Une ligne fictive.');
      await waitFor(() => expect(screen.getByText(COPY['carte.question.erreur'])).toBeTruthy());
      expect(refreshMock).toHaveBeenCalledTimes(1);
      expect(container.querySelector('textarea')!.value).toBe('Une ligne fictive.');
      expect(screen.queryByText(COPY['seance.rangee'])).toBeNull();
      // A refusal is a verdict, so the next try goes under a new key.
      fireEvent.submit(container.querySelector('form')!);
      await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(2));
      expect(envoi(1).eventKey).toMatch(UUID);
      expect(envoi(1).eventKey).not.toBe(envoi(0).eventKey);
    },
  );

  it('m4 : une ligne perdue (rejet du reseau, puis unknown) ne relit pas la page ; la meme cle repart', async () => {
    seanceMock
      .mockRejectedValueOnce(new Error('reseau coupe'))
      .mockResolvedValueOnce({ ok: false, error: 'unknown' });
    const { container } = rendre();
    ecrire(container, 'Une ligne fictive.');
    await waitFor(() => expect(screen.getByText(COPY['carte.question.erreur'])).toBeTruthy());
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText(COPY['carte.question.erreur'])).toBeTruthy());
    expect(refreshMock).not.toHaveBeenCalled();
    expect(envoi(1).eventKey).toBe(envoi(0).eventKey);
  });

  // His line came after one stored in another tab: never « C'est noté » for a text that was not kept.
  it('m1 : une ligne deja rangee depuis un autre onglet ; la ligne le dit, jamais « C est note »', async () => {
    seanceMock.mockResolvedValue({ ok: false, error: 'already_answered' });
    const { container } = rendre();
    ecrire(container, 'Une ligne fictive.');
    await waitFor(() => expect(screen.getByText(COPY['carte.question.deja'])).toBeTruthy());
    await waitFor(() => expect(screen.getByText(COPY['seance.ouvert'])).toBeTruthy());
    expect(screen.queryByText(COPY['seance.rangee'])).toBeNull();
    expect(screen.queryByText(COPY['carte.question.envoyee'])).toBeNull();
  });

  // A line on its way holds « Pas encore trade » (one key, one stored answer).
  it('m2 : pendant l envoi d une ligne, « Pas encore trade » n envoie rien', async () => {
    let finir: (v: unknown) => void = () => undefined;
    seanceMock.mockImplementationOnce(() => new Promise((r) => (finir = r)));
    const { container } = rendre();
    ecrire(container, 'Une ligne fictive.');
    await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] }));
    expect(seanceMock).toHaveBeenCalledTimes(1);
    await act(async () => finir({ ok: true }));
    await waitFor(() => expect(screen.getByText(COPY['seance.rangee'])).toBeTruthy());
  });

  // Once stored, its « Continuer » is calm: the module opened under it keeps the one filled button.
  it('range, le « Continuer » du retour est discret', async () => {
    seanceMock.mockResolvedValue({ ok: true });
    rendre();
    fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] }));
    const continuer = await screen.findByRole('button', { name: COPY['etape.continuer'] });
    expect(continuer.classList.contains('fx-btn-calme')).toBe(true);
  });

  it('sans phrase : l ecran le dit, aucun champ, « Continuer » envoie son geste sans enonce', async () => {
    seanceMock.mockResolvedValue({ ok: true });
    const { container } = rendre(null);
    expect(screen.getByText(COPY['seance.sans-phrase'])).toBeTruthy();
    expect(container.querySelector('textarea')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(1));
    expect(envoi()).toMatchObject({ module: M2, geste: 'sans-phrase' });
    expect(envoi()).not.toHaveProperty('enonceVu');
    expect(screen.queryByText(COPY['seance.rangee'])).toBeNull();
  });

  it.each([{ ok: true }, { ok: false, error: 'already_answered' }])(
    'sans phrase, un seul « Continuer » : rien a lire ici, la page montre le module tout de suite (%o)',
    async (reponse) => {
      seanceMock.mockResolvedValue(reponse);
      const { container, rerender } = rendre(null);
      fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
      await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
      // Never a second « Continuer », and a touch on its way sends nothing more.
      expect(screen.getAllByRole('button')).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
      expect(seanceMock).toHaveBeenCalledTimes(1);
      // The page without the return takes the screen away: nothing holds it.
      rerender(sansRetour);
      expect(container.querySelector('section')).toBeNull();
    },
  );

  it('sans phrase, un geste refuse par la limite reste a l ecran et se retouche', async () => {
    seanceMock
      .mockResolvedValueOnce({ ok: false, error: 'rate_limited' })
      .mockResolvedValueOnce({ ok: true });
    rendre(null);
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    await waitFor(() => expect(screen.getByText(COPY['seance.limite'])).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(2));
    expect(envoi(1).eventKey).toBe(envoi(0).eventKey);
  });

  // A line lost on its way frees « Pas encore tradé » again (the `finally` of `envoyer`).
  it('m2 : une ligne perdue, puis « Pas encore trade » part une fois', async () => {
    seanceMock
      .mockResolvedValueOnce({ ok: false, error: 'unknown' })
      .mockResolvedValueOnce({ ok: true });
    const { container } = rendre();
    ecrire(container, 'Une ligne fictive.');
    await waitFor(() => expect(screen.getByText(COPY['carte.question.erreur'])).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] }));
    await waitFor(() => expect(seanceMock).toHaveBeenCalledTimes(2));
    expect(envoi(1)).toMatchObject({ geste: 'pas-encore' });
    await waitFor(() => expect(screen.getByText(COPY['seance.rangee'])).toBeTruthy());
  });

  // A gesture over the bound of sends is refused before any read, the screen still matches
  // the server: it says when to try again, keeps its key and never reads the page again.
  it('un geste au-dessus de la limite (rate_limited) dit d attendre, garde sa cle, ne relit pas la page', async () => {
    seanceMock
      .mockResolvedValueOnce({ ok: false, error: 'rate_limited' })
      .mockResolvedValueOnce({ ok: true });
    rendre();
    fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] }));
    await waitFor(() => expect(screen.getByText(COPY['seance.limite'])).toBeTruthy());
    expect(screen.queryByText(COPY['seance.erreur'])).toBeNull();
    expect(refreshMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] }));
    await waitFor(() => expect(screen.getByText(COPY['seance.rangee'])).toBeTruthy());
    expect(envoi(1).eventKey).toBe(envoi(0).eventKey);
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('une ligne au-dessus de la limite dit d attendre, garde son texte, ne relit pas la page', async () => {
    seanceMock.mockResolvedValue({ ok: false, error: 'rate_limited' });
    const { container } = rendre();
    ecrire(container, 'Une ligne fictive.');
    await waitFor(() => expect(screen.getByText(COPY['carte.question.limite'])).toBeTruthy());
    expect(refreshMock).not.toHaveBeenCalled();
    expect(container.querySelector('textarea')!.value).toBe('Une ligne fictive.');
  });

  it('un envoi perdu : le message, rien de range ; un nouvel essai garde la meme cle', async () => {
    seanceMock
      .mockResolvedValueOnce({ ok: false, error: 'unknown' })
      .mockResolvedValueOnce({ ok: true });
    rendre();
    fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] }));
    await waitFor(() => expect(screen.getByText(COPY['seance.erreur'])).toBeTruthy());
    expect(screen.queryByText(COPY['seance.rangee'])).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: COPY['seance.pas-encore'] }));
    await waitFor(() => expect(screen.getByText(COPY['seance.rangee'])).toBeTruthy());
    expect(envoi(1).eventKey).toBe(envoi(0).eventKey);
  });
});
