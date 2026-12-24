// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The owner's field, driven in his real page: once sent, the request leaves the queue with its field, and the page
 * says it left. Fictive people and texts only.
 */
const { actionMock, listMock, eliott } = vi.hoisted(() => ({
  actionMock: vi.fn(),
  listMock: vi.fn(),
  eliott: { file: vi.fn(), dernieres: vi.fn(), echanges: vi.fn() },
}));
vi.mock('@/auth', () => ({
  auth: async () => ({ user: { id: 'admin-fictif', role: 'admin', status: 'active' } }),
}));
vi.mock('@/lib/admin/formation-answers-service', () => ({
  listFormationAnswersForAdmin: listMock,
}));
vi.mock('@/lib/auth/audit', () => ({ logAudit: async () => undefined }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/pedagogie/reponse-eliott-reglage', () => ({ reponsesAllumees: () => true }));
vi.mock('@/lib/pedagogie/reponse-eliott', () => ({
  REPONSE_MAX: 4000,
  fileDEliott: eliott.file,
  dernieresReponses: eliott.dernieres,
  echangesPourEliott: eliott.echanges,
}));
vi.mock('./actions', () => ({ repondreAction: actionMock }));
vi.mock('@/lib/admin/reflections-service', () => ({
  displayNameOf: (u: { firstName: string | null }) => u.firstName ?? '',
}));
vi.mock('@/components/dashboard/dashboard-ambient', () => ({ DashboardAmbient: () => null }));

import AdminFormationAnswersPage from './page';

const LE = new Date('2026-12-01T09:15:00.000Z'); // allow-absolute-date display-only
const SIENNE = {
  id: 'reponse-1',
  userId: 'membre-1',
  moment: 'carte',
  questionText: 'Question fictive',
  answerText: 'Texte fictif du membre',
  createdAt: LE,
  user: { firstName: 'Membre Fictif', lastName: null, email: 'membre@example.test' },
};
const page = () => AdminFormationAnswersPage({ searchParams: Promise.resolve({}) });
const champ = () => screen.getByRole<HTMLTextAreaElement>('textbox');
const envoyer = (texte: string) => {
  fireEvent.change(champ(), { target: { value: texte } });
  return act(async () => {
    fireEvent.submit(champ().closest('form')!);
  });
};
const parti = () => screen.queryByText('Envoyé à Membre Fictif.');

beforeEach(() => {
  vi.resetAllMocks();
  listMock.mockResolvedValue({ items: [], nextCursor: null });
  eliott.file.mockResolvedValue({ demandes: [{ le: LE, reponse: SIENNE }], suite: false });
  eliott.dernieres.mockResolvedValue([]);
  eliott.echanges.mockResolvedValue(new Map());
});
afterEach(cleanup);

/** What the server draws again after his send: the request has left, his answer stands under the queue. */
const repondue = (...textes: string[]) => {
  eliott.file.mockResolvedValue({ demandes: [], suite: false });
  eliott.dernieres.mockResolvedValue([SIENNE]);
  const mots = textes.map((texte, i) => ({ id: `m${i}`, texte, le: LE }));
  eliott.echanges.mockResolvedValue(new Map([['reponse-1', { demandeLe: LE, mots }]]));
};

describe('sa réponse part', () => {
  // Next may draw the page again before the send is answered, or after: the field is gone in both, the words are not.
  it.each([
    ['la page se redessine avant la fin de l’envoi', true],
    ['la page se redessine après', false],
  ])('%s : elle dit que c’est envoyé, et le mot à corriger est là', async (_, avant) => {
    let finir!: (etat: { ok: true }) => void;
    actionMock.mockReturnValue(new Promise((fin) => (finir = fin)));
    const { rerender } = render(await page());
    const region = document.querySelector('main > [role="status"]')!;
    expect(region.textContent).toBe('');
    await envoyer('Mon mot');
    expect(Object.fromEntries(actionMock.mock.calls[0]![1] as FormData)).toMatchObject({
      id: 'reponse-1',
      cle: expect.stringMatching(/^[0-9a-f-]{36}$/),
      texte: 'Mon mot',
    });
    expect(parti()).toBeNull();
    repondue('Mon mot');
    const redessiner = async () => rerender(await page());
    const repondu = () => act(async () => finir({ ok: true }));
    if (avant) await redessiner();
    await repondu();
    if (!avant) await redessiner();
    expect(screen.queryByText('Ils te demandent une réponse')).toBeNull();
    // The live region that was there before it spoke: a screen reader says it.
    expect(region.isConnected && region.contains(parti())).toBe(true);
    expect(champ().value).toBe('Mon mot');
  });

  it('corrigé, le champ repart du dernier mot, dans chaque liste où il est', async () => {
    repondue('Premier mot');
    listMock.mockResolvedValue({
      items: [
        {
          ...SIENNE,
          memberId: 'membre-1',
          memberDisplayName: 'Membre Fictif',
          createdAt: LE.toISOString(),
        },
      ],
      nextCursor: null,
    });
    const { rerender } = render(await page());
    const champs = () => screen.getAllByRole<HTMLTextAreaElement>('textbox').map((c) => c.value);
    expect(champs()).toEqual(['Premier mot', 'Premier mot']);
    repondue('Premier mot', 'Mot corrigé');
    rerender(await page());
    expect(champs()).toEqual(['Mot corrigé', 'Mot corrigé']);
  });
});

describe('rien n’est parti', () => {
  it.each([
    ['refuse', /Ta session a expiré/],
    ['vide', /Écris ta réponse/],
    ['trop-long', /trop longue/],
    ['absente', /n’existe plus/],
    ['inconnue', /Rien n’est parti/],
  ])(
    '« %s » : il le lit, son texte reste, et la page ne dit pas « envoyé »',
    async (error, dit) => {
      actionMock.mockResolvedValue({ ok: false, error });
      render(await page());
      await envoyer('Mon mot');
      expect(screen.getByText(dit)).not.toBeNull();
      expect(champ().value).toBe('Mon mot');
      expect(parti()).toBeNull();
    },
  );

  it('un champ vide ne s’envoie pas', async () => {
    render(await page());
    const bouton = screen.getByRole<HTMLButtonElement>('button', { name: 'Envoyer' });
    expect(bouton.disabled).toBe(true);
    fireEvent.change(champ(), { target: { value: 'Mon mot' } });
    expect(bouton.disabled).toBe(false);
  });
});
