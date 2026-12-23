import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The two gestures on a refusal: who gets in, what reaches the library, never an id received as « who ». */
const { acces, lib, revalider, rapporter } = vi.hoisted(() => ({
  acces: vi.fn(),
  lib: { noterRefus: vi.fn(), annulerRefus: vi.fn() },
  revalider: vi.fn(),
  rapporter: vi.fn(),
}));
vi.mock('./acces-formation', () => ({ accesFormation: acces }));
vi.mock('./refus', () => lib);
vi.mock('./rapport-erreur', () => ({ rapporterErreur: rapporter }));
vi.mock('next/cache', () => ({ revalidatePath: revalider }));

import { annulerRefusAction, noterRefusAction } from '@/app/(pedagogie)/formation/refus-actions';

const REFUS = { paire: 'EURUSD', porte: 'biais' };
const NOTE = { ...REFUS, jour: '2026-03-18' };
beforeEach(() => {
  vi.resetAllMocks();
  acces.mockResolvedValue({ userId: 'membre-a' });
  lib.noterRefus.mockResolvedValue({ jour: '2026-03-18', neuf: true });
  lib.annulerRefus.mockResolvedValue(true);
});

it('la formation fermée pour lui : rien ne passe', async () => {
  acces.mockRejectedValue(new Error('NEXT_HTTP_ERROR_FALLBACK;404'));
  await expect(noterRefusAction(REFUS)).rejects.toThrow('404');
  await expect(annulerRefusAction(NOTE)).rejects.toThrow('404');
  expect(lib.noterRefus).not.toHaveBeenCalled();
  expect(lib.annulerRefus).not.toHaveBeenCalled();
});

it('le membre est celui de la session, et la page relit son compte', async () => {
  expect(await noterRefusAction(REFUS)).toEqual({ ok: true, jour: '2026-03-18', neuf: true });
  expect(lib.noterRefus).toHaveBeenCalledExactlyOnceWith('membre-a', REFUS);
  expect(await annulerRefusAction(NOTE)).toEqual({ ok: true });
  expect(lib.annulerRefus).toHaveBeenCalledExactlyOnceWith('membre-a', NOTE);
  expect(revalider).toHaveBeenCalledTimes(2);
});

describe('ce qui n’est pas un refus n’atteint pas la base', () => {
  it.each([
    ['un autre membre nommé', { ...REFUS, userId: 'membre-b' }],
    ['une note écrite', { ...REFUS, note: 'texte' }],
    ['une paire inconnue', { ...REFUS, paire: 'ABCDEF' }],
    ['une porte inconnue', { ...REFUS, porte: 'aucune' }],
    ['le mot de la porte, pas sa clé', { ...REFUS, porte: 'Biais' }],
    ['rien', null],
  ])('%s', async (_, envoi) => {
    expect(await noterRefusAction(envoi)).toEqual({ ok: false });
    expect(lib.noterRefus).not.toHaveBeenCalled();
  });

  it.each(['2026-02-30', '18/03/2026', '', undefined])('annuler un jour « %s »', async (jour) => {
    expect(await annulerRefusAction({ ...REFUS, jour })).toEqual({ ok: false });
    expect(lib.annulerRefus).not.toHaveBeenCalled();
  });
});

it('éteint, ou une panne : « rien n’est parti », la panne rapportée sans ce qu’il a noté', async () => {
  lib.noterRefus.mockResolvedValueOnce(null);
  lib.annulerRefus.mockResolvedValueOnce(false);
  expect(await noterRefusAction(REFUS)).toEqual({ ok: false });
  expect(await annulerRefusAction(NOTE)).toEqual({ ok: false });
  expect(rapporter).not.toHaveBeenCalled();
  lib.noterRefus.mockRejectedValueOnce(new Error('base'));
  lib.annulerRefus.mockRejectedValueOnce(new Error('base'));
  expect(await noterRefusAction(REFUS)).toEqual({ ok: false });
  expect(await annulerRefusAction(NOTE)).toEqual({ ok: false });
  expect(rapporter).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(rapporter.mock.calls)).not.toMatch(/EURUSD|biais/);
  expect(revalider).not.toHaveBeenCalled();
});
