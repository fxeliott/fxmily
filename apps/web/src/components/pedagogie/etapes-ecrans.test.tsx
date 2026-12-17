// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

const { autoMock, libreMock, refreshMock } = vi.hoisted(() => ({
  autoMock: vi.fn(),
  libreMock: vi.fn(),
  refreshMock: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  deposerAutoEvaluationAction: autoMock,
  deposerQuestionLibreAction: libreMock,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { AutoEvaluationEtape } from './auto-evaluation';
import { QuestionApres } from './question-apres';

/**
 * The self-assessment of step 3 and the question « après » of step 4. Fictive objectives and texts only:
 * the action is a mock (the server judges in the real app) ; here each screen is proved on what it sends and shows.
 */
const OBJ = [
  { id: 'independance-education.objectif-fictif-a', contenu: 'Objectif invente A' },
  { id: 'independance-education.objectif-fictif-b', contenu: 'Objectif invente B' },
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type EnvoiAuto = {
  evaluations: { eventKey: string; payload: { objectifId: string; reponse: string } }[];
  completion: { eventKey: string; unitKey: string };
};
const envoiAuto = (n = 0) => autoMock.mock.calls[n]![0] as EnvoiAuto;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function evaluer() {
  render(<AutoEvaluationEtape objectifs={OBJ} cleEtape="independance-education.auto-evaluation" />);
}
const choisir = (objectif: number, etat: 'je-sais-le-faire' | 'pas-encore' | 'je-ne-sais-pas') =>
  fireEvent.click(
    screen.getAllByRole('radio', { name: COPY[`carte.auto-eval.${etat}`] })[objectif]!,
  );
const ranger = () =>
  fireEvent.click(screen.getByRole('button', { name: COPY['auto-evaluation.ranger'] }));

describe('auto-evaluation de l etape 3', () => {
  it('un groupe de trois etats par objectif porte, sa legende le texte de l objectif, aucun choix fait', () => {
    evaluer();
    const groupes = screen.getAllByRole('group');
    expect(groupes.map((g) => g.querySelector('legend')?.textContent)).toEqual([
      'Objectif invente A',
      'Objectif invente B',
    ]);
    for (const g of groupes) expect(g.querySelectorAll('input[type="radio"]')).toHaveLength(3);
    expect(screen.getAllByRole('radio').some((r) => (r as HTMLInputElement).checked)).toBe(false);
  });

  it('un objectif sans reponse : le manque est dit, rien n est envoye', () => {
    evaluer();
    choisir(0, 'pas-encore');
    ranger();
    expect(screen.getByText(COPY['auto-evaluation.manquant'])).toBeTruthy();
    expect(autoMock).not.toHaveBeenCalled();
  });

  it('tous choisis : une evaluation par objectif, chacune son etat et sa cle, la completion de l etape', async () => {
    autoMock.mockResolvedValue({ ok: true });
    evaluer();
    choisir(0, 'je-sais-le-faire');
    choisir(1, 'je-ne-sais-pas');
    ranger();
    await waitFor(() => expect(screen.getByText(COPY['auto-evaluation.rangee'])).toBeTruthy());
    const e = envoiAuto();
    expect(e.evaluations.map((v) => [v.payload.objectifId, v.payload.reponse])).toEqual([
      [OBJ[0]!.id, 'je-sais-le-faire'],
      [OBJ[1]!.id, 'je-ne-sais-pas'],
    ]);
    expect(e.completion.unitKey).toBe('independance-education.auto-evaluation');
    const cles = [e.completion.eventKey, ...e.evaluations.map((v) => v.eventKey)];
    expect(cles.every((k) => UUID.test(k))).toBe(true);
    expect(new Set(cles).size).toBe(3);
    // Stored: the line takes the focus, the screen stays until « Continuer ».
    // The focus is set by an effect, after the line shows ; read once it ran (red under load).
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe(COPY['auto-evaluation.rangee']),
    );
    expect(refreshMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it('un envoi perdu renvoie les memes cles ; un refus, puis un choix change, en font de neuves', async () => {
    autoMock.mockRejectedValueOnce(new Error('reseau'));
    autoMock.mockResolvedValueOnce({ ok: false, error: 'step_closed' });
    autoMock.mockResolvedValue({ ok: true });
    evaluer();
    choisir(0, 'pas-encore');
    choisir(1, 'pas-encore');
    ranger();
    await waitFor(() => expect(screen.getByText(COPY['carte.erreur.inconnue'])).toBeTruthy());
    ranger();
    await waitFor(() => expect(screen.getByText(COPY['carte.erreur.invalide'])).toBeTruthy());
    expect(envoiAuto(1).completion.eventKey).toBe(envoiAuto(0).completion.eventKey);
    ranger();
    await waitFor(() => expect(autoMock).toHaveBeenCalledTimes(3));
    expect(envoiAuto(2).completion.eventKey).not.toBe(envoiAuto(1).completion.eventKey);
  });
});

const APRES = {
  questionKey: 'independance-education.question-fictive',
  enonce: 'Apres inventee ?',
  enonceVu: 'f'.repeat(64),
  cleEtape: 'independance-education.question-libre',
};
const repondre = (texte: string) => {
  const zone = screen.getByRole('textbox');
  fireEvent.change(zone, { target: { value: texte } });
  fireEvent.submit(zone.closest('form')!);
};

describe('question apres de l etape 4', () => {
  it('envoyee au moment apres, avec sa cle, son empreinte et la completion de l etape 4', async () => {
    libreMock.mockResolvedValue({ ok: true });
    render(<QuestionApres {...APRES} />);
    expect(screen.getByText('Apres inventee ?')).toBeTruthy();
    repondre('Texte invente');
    await waitFor(() => expect(libreMock).toHaveBeenCalledTimes(1));
    const e = libreMock.mock.calls[0]![0] as Record<string, unknown> & {
      completion: { unitKey: string };
    };
    expect([e.moment, e.questionKey, e.enonceVu, e.reponse]).toEqual([
      'apres',
      APRES.questionKey,
      APRES.enonceVu,
      'Texte invente',
    ]);
    expect(e.completion.unitKey).toBe(APRES.cleEtape);
    // Stored: nothing moves by itself, « Continuer » shows the next step.
    await waitFor(() => screen.getByRole('button', { name: COPY['etape.continuer'] }));
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('A6.1b : le jeton que la page a signe part avec la reponse apres ; sans jeton, la reponse part sans', async () => {
    libreMock.mockResolvedValue({ ok: true });
    const { unmount } = render(<QuestionApres {...APRES} affichage="jeton-fictif-apres" />);
    repondre('Texte invente');
    await waitFor(() => expect(libreMock).toHaveBeenCalledTimes(1));
    expect(libreMock.mock.calls[0]![0]).toMatchObject({
      moment: 'apres',
      affichage: 'jeton-fictif-apres',
    });
    unmount();
    render(<QuestionApres {...APRES} />);
    repondre('Texte invente');
    await waitFor(() => expect(libreMock).toHaveBeenCalledTimes(2));
    expect(libreMock.mock.calls[1]![0]).not.toHaveProperty('affichage');
  });

  it('la reponse apres part avec le premier jeton de sa page, jamais celui d une relecture', async () => {
    libreMock.mockResolvedValue({ ok: true });
    const { rerender } = render(<QuestionApres {...APRES} affichage="jeton-fictif-premier" />);
    rerender(<QuestionApres {...APRES} affichage="jeton-fictif-relecture" />);
    repondre('Texte invente');
    await waitFor(() => expect(libreMock).toHaveBeenCalledTimes(1));
    expect(libreMock.mock.calls[0]![0]).toMatchObject({ affichage: 'jeton-fictif-premier' });
  });

  it.each([
    ['rangee', { ok: true, crisisLevel: 'high' }],
    ['refusee', { ok: false, error: 'step_closed', crisisLevel: 'high' }],
    ['en panne', { ok: false, error: 'unknown', crisisLevel: 'medium' }],
  ])('un niveau de crise rendu par le serveur montre l aide, reponse %s', async (_issue, r) => {
    libreMock.mockResolvedValue(r);
    const { container } = render(<QuestionApres {...APRES} />);
    repondre('Texte invente');
    await waitFor(() => expect(container.querySelector('.fx-aide')).not.toBeNull());
    expect(refreshMock).not.toHaveBeenCalled();
  });
});
