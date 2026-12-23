import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The three server actions of the exchange: who gets in, what reaches the library, never an id received as « who ». */
const { auth, acces, lib, revalider, rapporter } = vi.hoisted(() => ({
  auth: vi.fn(),
  acces: vi.fn(),
  lib: { repondre: vi.fn(), demanderAEliott: vi.fn(), marquerLue: vi.fn(), REPONSE_MAX: 4000 },
  revalider: vi.fn(),
  rapporter: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth }));
vi.mock('./acces-formation', () => ({ accesFormation: acces }));
vi.mock('./reponse-eliott', () => lib);
vi.mock('./rapport-erreur', () => ({ rapporterErreur: rapporter }));
vi.mock('next/cache', () => ({ revalidatePath: revalider }));

import { repondreAction } from '@/app/admin/formation/reponses/actions';
import {
  demanderAEliottAction,
  marquerLueAction,
} from '@/app/(pedagogie)/formation/reponse-eliott-actions';

const ID = 'cmg1a2b3c4d5e6f7g8h9i0j1k';
const CLE = '3f2b8c1e-5a4d-4e6f-8a7b-9c0d1e2f3a4b';
const ADMIN = { user: { id: 'eliott', role: 'admin', status: 'active' } };
const envoi = (o: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ id: ID, cle: CLE, texte: 'Mot fictif.', ...o }))
    f.set(k, v);
  return f;
};
beforeEach(() => {
  vi.resetAllMocks();
  auth.mockResolvedValue(ADMIN);
  acces.mockResolvedValue({ userId: 'membre-a' });
  lib.repondre.mockResolvedValue('gardee');
  lib.demanderAEliott.mockResolvedValue('faite');
});

describe('Eliott répond', () => {
  it.each([
    ['personne', null],
    ['un membre', { user: { id: 'membre-a', role: 'member', status: 'active' } }],
    ['un administrateur suspendu', { user: { id: 'eliott', role: 'admin', status: 'suspended' } }],
  ])('%s ne répond pas', async (_, session) => {
    auth.mockResolvedValue(session);
    expect(await repondreAction(null, envoi())).toEqual({ ok: false, error: 'refuse' });
    expect(lib.repondre).not.toHaveBeenCalled();
  });

  it('ses mots partent signés de sa session, retours à la ligne gardés', async () => {
    expect(
      await repondreAction(null, envoi({ texte: '  Un.\r\nDeux.  ', auteurId: 'autre' })),
    ).toEqual({ ok: true });
    expect(lib.repondre).toHaveBeenCalledExactlyOnceWith({
      auteurId: 'eliott',
      freeAnswerId: ID,
      cle: CLE,
      texte: 'Un.\nDeux.',
    });
    expect(revalider).toHaveBeenCalledWith('/admin/formation/reponses');
  });

  it.each([
    ['vide', { texte: '  \n ' }],
    ['trop-long', { texte: 'a'.repeat(4001) }],
    ['inconnue', { cle: 'pas-une-cle' }],
    ['inconnue', { id: "x' OR 1=1" }],
  ])('refusé : %s', async (error, o) => {
    expect(await repondreAction(null, envoi(o))).toEqual({ ok: false, error });
    expect(lib.repondre).not.toHaveBeenCalled();
  });

  it('effacée entre-temps, ou base en panne : jamais un faux « envoyé »', async () => {
    lib.repondre.mockResolvedValueOnce('absente');
    expect(await repondreAction(null, envoi())).toEqual({ ok: false, error: 'absente' });
    lib.repondre.mockRejectedValueOnce(new Error('base'));
    expect(await repondreAction(null, envoi())).toEqual({ ok: false, error: 'inconnue' });
    expect(revalider).not.toHaveBeenCalled();
  });
});

describe('le membre', () => {
  it('demande pour lui-même : un « userId » reçu est refusé', async () => {
    expect(await demanderAEliottAction({ questionKey: 'm.q' })).toEqual({ ok: true });
    expect(lib.demanderAEliott).toHaveBeenCalledExactlyOnceWith('membre-a', 'm.q');
    expect(await demanderAEliottAction({ questionKey: 'm.q', userId: 'membre-b' })).toEqual({
      ok: false,
    });
    expect(lib.demanderAEliott).toHaveBeenCalledOnce();
  });

  it('formation fermée : la porte passe avant tout', async () => {
    acces.mockRejectedValue(new Error('NEXT_NOT_FOUND'));
    await expect(demanderAEliottAction({ questionKey: 'm.q' })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(marquerLueAction({ reponseId: ID, rafraichir: true })).rejects.toThrow();
    expect(lib.demanderAEliott).not.toHaveBeenCalled();
    expect(lib.marquerLue).not.toHaveBeenCalled();
  });

  it('rien de gardé, ou base en panne : l’écran le sait', async () => {
    lib.demanderAEliott.mockResolvedValueOnce('absente');
    expect(await demanderAEliottAction({ questionKey: 'm.q' })).toEqual({ ok: false });
    lib.demanderAEliott.mockRejectedValueOnce(new Error('base'));
    expect(await demanderAEliottAction({ questionKey: 'm.q' })).toEqual({ ok: false });
    expect(rapporter).toHaveBeenCalledOnce();
  });

  it('lue : les pages se relisent depuis la carte, jamais pendant qu’il lit sur l’accueil', async () => {
    await marquerLueAction({ reponseId: ID, rafraichir: false });
    expect(lib.marquerLue).toHaveBeenCalledWith('membre-a', ID);
    expect(revalider).not.toHaveBeenCalled();
    await marquerLueAction({ reponseId: ID, rafraichir: true });
    expect(revalider).toHaveBeenCalledWith('/formation', 'layout');
  });
});
