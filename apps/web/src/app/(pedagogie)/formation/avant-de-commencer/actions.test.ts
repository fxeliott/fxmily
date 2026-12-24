import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CLE_ENTREE, EvenementSchema } from '@/lib/pedagogie/evenements';
import { versionDesMots } from '@/lib/pedagogie/mots-du-suivi';

/**
 * Article 82: the two buttons of « Avant de commencer ». His choice by the one path of every
 * choice of the tracking, then exactly what « Commencer » does, then the formation ; a member who has already chosen
 * (told by the path of the choices, which judges it under the lock) enters no second time ; no account, nothing read
 * nor written. Both writers are replaced: what they receive is judged against the contract of the events. Fictive
 * member and keys only. What the lock writes or ignores is proved in changer-preference.test.ts.
 */
const h = vi.hoisted(() => ({
  acces: vi.fn(),
  choix: vi.fn(),
  entree: vi.fn(),
  redirect: vi.fn((_adresse: string) => {
    throw new Error('NEXT_REDIRECT');
  }),
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: h.acces }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  refuserAdaptationAction: h.choix,
  commencerFormationAction: h.entree,
}));
vi.mock('next/navigation', () => ({ redirect: h.redirect }));

const { choisirSuiviAction } = await import('./actions');

const USER = 'usr_fictif_avant';
const CLE_CHOIX = '00000000-0000-4000-8000-00000000000a';
const CLE_ENTREE_FICTIVE = '00000000-0000-4000-8000-00000000000b';
const sansMots = (choix: string) => ({
  choix,
  cleChoix: CLE_CHOIX,
  cleEntree: CLE_ENTREE_FICTIVE,
});
const liaison = (choix: string) => ({ ...sansMots(choix), mots: versionDesMots(true) });
/** A screen rendered before the words changed: with their older version, or before the screen sent any. */
const ecransDAvant = (choix: string) => [
  sansMots(choix),
  { ...sansMots(choix), mots: 'avant-de-commencer.1' },
];

beforeEach(() => {
  for (const m of [h.acces, h.choix, h.entree]) m.mockReset();
  h.redirect.mockClear();
  h.acces.mockResolvedValue({ userId: USER });
  h.choix.mockResolvedValue({ ok: true, dejaChoisi: false });
  h.entree.mockResolvedValue({ ok: true });
});

/** The event each writer received, checked against the contract of the events. */
function recus() {
  const choix = (h.choix.mock.calls[0]![0] as { evenement: unknown }).evenement;
  const entree = (h.entree.mock.calls[0]![0] as { evenement: unknown }).evenement;
  expect(EvenementSchema.safeParse(choix).success).toBe(true);
  expect(EvenementSchema.safeParse(entree).success).toBe(true);
  return { choix: choix as Record<string, unknown>, entree: entree as Record<string, unknown> };
}

describe('choisirSuiviAction', () => {
  it('accepter : refusSuivi faux par le chemin des choix, puis l entree comme Commencer, puis la formation', async () => {
    await expect(choisirSuiviAction(liaison('accepter'))).rejects.toThrow('NEXT_REDIRECT');
    expect(h.choix.mock.calls[0]![0]).toMatchObject({ premierChoix: true });
    const { choix, entree } = recus();
    expect(choix).toMatchObject({
      kind: 'preference_modifiee',
      eventKey: CLE_CHOIX,
      payload: { champ: 'refusSuivi', valeur: false },
    });
    expect(entree).toMatchObject({
      kind: 'unite_deverrouillee',
      eventKey: CLE_ENTREE_FICTIVE,
      unitKey: CLE_ENTREE,
      payload: { source: 'premiere-visite' },
    });
    expect(h.choix.mock.invocationCallOrder[0]!).toBeLessThan(
      h.entree.mock.invocationCallOrder[0]!,
    );
    expect(h.redirect).toHaveBeenCalledWith('/formation');
  });

  it('refuser : refusSuivi vrai, puis la meme entree et la meme arrivee qu accepter', async () => {
    await expect(choisirSuiviAction(liaison('refuser'))).rejects.toThrow('NEXT_REDIRECT');
    const { choix, entree } = recus();
    expect(choix).toMatchObject({ payload: { champ: 'refusSuivi', valeur: true } });
    expect(entree).toMatchObject({ kind: 'unite_deverrouillee', unitKey: CLE_ENTREE });
    expect(h.redirect).toHaveBeenCalledWith('/formation');
  });

  it('deja decide + refuser : le refus passe par le chemin des choix, valeur vraie, l entree n est pas rejouee', async () => {
    h.choix.mockResolvedValue({ ok: true, dejaChoisi: true });
    await expect(choisirSuiviAction(liaison('refuser'))).rejects.toThrow('NEXT_REDIRECT');
    expect(h.choix).toHaveBeenCalledTimes(1);
    expect(h.choix.mock.calls[0]![0]).toMatchObject({
      evenement: { kind: 'preference_modifiee', payload: { champ: 'refusSuivi', valeur: true } },
      premierChoix: true,
    });
    expect(h.entree).not.toHaveBeenCalled();
    expect(h.redirect).toHaveBeenCalledWith('/formation');
  });

  it('deja decide + accepter : l entree n est pas rejouee ; sous le verrou, l accord perime n ecrit rien', async () => {
    h.choix.mockResolvedValue({ ok: true, dejaChoisi: true });
    await expect(choisirSuiviAction(liaison('accepter'))).rejects.toThrow('NEXT_REDIRECT');
    expect(h.choix.mock.calls[0]![0]).toMatchObject({
      evenement: { payload: { champ: 'refusSuivi', valeur: false } },
      premierChoix: true,
    });
    expect(h.entree).not.toHaveBeenCalled();
    expect(h.redirect).toHaveBeenCalledWith('/formation');
  });

  it('accepter sur un ecran ouvert avant les mots neufs : rien d ecrit, il relit l ecran et choisit', async () => {
    for (const ancienne of ecransDAvant('accepter')) {
      h.redirect.mockClear();
      await expect(choisirSuiviAction(ancienne)).rejects.toThrow('NEXT_REDIRECT');
      expect(h.redirect.mock.calls).toEqual([['/formation/avant-de-commencer']]);
    }
    expect(h.choix).not.toHaveBeenCalled();
    expect(h.entree).not.toHaveBeenCalled();
  });

  it('refuser sur ce meme ecran : le refus passe et il entre, un refus ne se redemande jamais', async () => {
    for (const ancienne of ecransDAvant('refuser')) {
      h.redirect.mockClear();
      await expect(choisirSuiviAction(ancienne)).rejects.toThrow('NEXT_REDIRECT');
      expect(h.redirect.mock.calls).toEqual([['/formation']]);
    }
    expect(h.choix).toHaveBeenCalledTimes(2);
    expect(h.entree).toHaveBeenCalledTimes(2);
  });

  it('sans compte : la garde arrete tout, rien n est lu ni ecrit', async () => {
    h.acces.mockRejectedValue(new Error('NEXT_REDIRECT'));
    await expect(choisirSuiviAction(liaison('accepter'))).rejects.toThrow('NEXT_REDIRECT');
    expect(h.choix).not.toHaveBeenCalled();
    expect(h.entree).not.toHaveBeenCalled();
  });

  it('une liaison hors de la liste fermee : refusee, rien d ecrit', async () => {
    await expect(choisirSuiviAction(liaison('peut-etre'))).rejects.toThrow(
      'formation.avant-de-commencer',
    );
    await expect(
      choisirSuiviAction({ ...liaison('accepter'), cleChoix: 'pas-une-cle' }),
    ).rejects.toThrow('formation.avant-de-commencer');
    expect(h.choix).not.toHaveBeenCalled();
    expect(h.entree).not.toHaveBeenCalled();
  });

  it('un choix qui echoue : il n entre pas, l entree n est pas ecrite', async () => {
    h.choix.mockResolvedValue({ ok: false, error: 'unknown' });
    await expect(choisirSuiviAction(liaison('accepter'))).rejects.toThrow(
      'formation.avant-de-commencer',
    );
    expect(h.entree).not.toHaveBeenCalled();
    expect(h.redirect).not.toHaveBeenCalled();
  });

  it('une entree qui echoue : pas de renvoi vers la formation, l echec se dit par son nom', async () => {
    h.entree.mockResolvedValue({ ok: false, error: 'unknown' });
    await expect(choisirSuiviAction(liaison('refuser'))).rejects.toThrow(
      'formation.avant-de-commencer',
    );
    expect(h.redirect).not.toHaveBeenCalled();
  });
});
