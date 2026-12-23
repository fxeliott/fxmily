// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { refresh, tenter, signer, naitre } = vi.hoisted(() => ({
  refresh: vi.fn(),
  tenter: vi.fn(),
  signer: vi.fn(async (_x: unknown): Promise<string | null> => null),
  naitre: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/jeton-question', () => ({ jetonDeRevisionAction: signer }));
vi.mock('@/lib/pedagogie/deroule-mesure', async (reel) => {
  const vraie = await reel<typeof import('@/lib/pedagogie/deroule-mesure')>();
  return { ...vraie, mesurerChoix: () => (naitre(), vraie.mesurerChoix()) };
});
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/app/(pedagogie)/formation/revoir/actions', () => ({ tenterRevisionAction: tenter }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ declarerVisionnageAction: vi.fn() }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { COPY } from '@/lib/pedagogie/copy';
import type { Melange } from '@/lib/pedagogie/melange-options';

import { Revision } from './revision';

const QUESTION = {
  id: 'q-fictive',
  enonce: 'Une question fictive.',
  options: ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'],
};
const POURQUOI = 'Le 12 janvier, une ligne fictive.';
const CORRECTION = {
  itemId: 'q-fictive',
  reussie: false,
  reponse: 'Option fictive 1',
  explication: 'Explication fictive.',
  ancre: { videoId: '123456789', debutMs: 75_000 },
};

let racine: Root | null = null;
let conteneur: HTMLDivElement;

beforeEach(() => {
  refresh.mockReset();
  tenter.mockReset();
  signer.mockReset().mockResolvedValue(null);
  naitre.mockReset();
  conteneur = document.createElement('div');
  document.body.appendChild(conteneur);
  racine = createRoot(conteneur);
  act(() => racine!.render(<Revision question={QUESTION} pourquoi={POURQUOI} />));
});
afterEach(() => {
  act(() => racine?.unmount());
  document.body.innerHTML = '';
});

const choisir = (i: number) =>
  act(() =>
    conteneur
      .querySelectorAll('input[type="radio"]')
      [i]!.dispatchEvent(new MouseEvent('click', { bubbles: true })),
  );
const envoyer = () =>
  act(async () => {
    conteneur
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
const etat = () => conteneur.querySelector('[role="status"]')!.textContent;
/** A new question on screen: the page mounts a new review (its `key` is the item), with its own token. */
const remonter = (question: typeof QUESTION & { melange?: Melange }) => {
  act(() => racine!.unmount());
  racine = createRoot(conteneur);
  act(() => racine!.render(<Revision question={question} pourquoi={POURQUOI} />));
};

describe('Revision : une question a la fois, comme la porte de la video', () => {
  it('montre sa ligne « pourquoi », la question et ses options, jamais la reponse avant son envoi', () => {
    expect(conteneur.textContent).toContain(POURQUOI);
    expect(conteneur.textContent).toContain('Une question fictive.');
    expect(conteneur.querySelectorAll('input[type="radio"]')).toHaveLength(3);
    expect(conteneur.textContent).not.toContain(COPY['carte.test.bonne-reponse']);
  });

  it('melange : la revision montre l ordre tire, envoie le rang de la banque, et une page relue ne deplace rien', async () => {
    tenter.mockResolvedValue({ ok: true, correction: CORRECTION });
    const tiree = (essai: number) => ({
      ...QUESTION,
      melange: { graine: 'graine-fictive', essai },
    });
    const montrees = () =>
      [...conteneur.querySelectorAll('.fx-porte-option')].map((l) => l.textContent);
    remonter(tiree(1));
    const ordre = ['Option fictive 2', 'Option fictive 1', 'Option fictive 0'];
    expect(montrees()).toEqual(ordre);
    expect(
      [...conteneur.querySelectorAll<HTMLInputElement>('.fx-porte-option input')].map(
        (r) => r.value,
      ),
    ).toEqual(['2', '1', '0']);
    act(() => racine!.render(<Revision question={tiree(3)} pourquoi={POURQUOI} />));
    expect(montrees()).toEqual(ordre);
    // The first option shown is the last one of the bank.
    await choisir(0);
    await envoyer();
    expect(tenter.mock.calls[0]![0]).toMatchObject({ itemId: 'q-fictive', choix: 2 });
  });

  it('sans choix : le dit, rien n est envoye', async () => {
    await envoyer();
    expect(tenter).not.toHaveBeenCalled();
    expect(etat()).toBe(COPY['carte.erreur.choix-vide']);
  });

  it('apres la reponse : la correction, l explication et la minute, puis « Continuer » relit la page', async () => {
    tenter.mockResolvedValue({ ok: true, correction: CORRECTION });
    await choisir(2);
    await envoyer();
    const envoi = tenter.mock.calls[0]![0];
    expect(envoi).toMatchObject({ itemId: 'q-fictive', choix: 2 });
    expect(envoi.attemptKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(envoi).not.toHaveProperty('seriesId');
    expect(conteneur.querySelector('form')).toBeNull();
    expect(conteneur.textContent).toContain('Option fictive 1');
    expect(conteneur.textContent).toContain('Explication fictive.');
    expect(conteneur.textContent).toContain('1:15');
    const continuer = [...conteneur.querySelectorAll('button')].find(
      (b) => b.textContent === COPY['etape.continuer'],
    )!;
    act(() => continuer.click());
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('envoi perdu : le dit, et le renvoi garde la meme cle ; refuse : une cle neuve', async () => {
    tenter.mockRejectedValueOnce(new Error('reseau fictif'));
    await choisir(1);
    await envoyer();
    expect(etat()).toBe(COPY['carte.erreur.inconnue']);
    tenter.mockResolvedValueOnce({ ok: false, error: 'unknown_item' });
    await envoyer();
    expect(tenter.mock.calls[1]![0].attemptKey).toBe(tenter.mock.calls[0]![0].attemptKey);
    expect(etat()).toBe(COPY['carte.erreur.item-inconnu']);
    tenter.mockResolvedValueOnce({ ok: false, error: 'invalid_input' });
    await envoyer();
    expect(tenter.mock.calls[2]![0].attemptKey).not.toBe(tenter.mock.calls[1]![0].attemptKey);
  });

  /** Why it comes back is read first ; his touch shows the question. */
  const montrer = () =>
    act(async () => conteneur.querySelector<HTMLButtonElement>('.fx-q-rappelle button')!.click());

  it('tant qu il lit pourquoi elle revient, ni heure ni mesure ; sa touche la montre, les deux commencent, et partent avec sa reponse', async () => {
    signer.mockResolvedValue('jeton-de-la-touche');
    tenter.mockRejectedValue(new Error('reseau fictif'));
    await act(async () => undefined);
    expect(signer).not.toHaveBeenCalled();
    expect(naitre).not.toHaveBeenCalled();
    await montrer();
    expect(signer.mock.calls).toEqual([[{ itemId: 'q-fictive' }]]);
    expect(naitre).toHaveBeenCalledTimes(1);
    await choisir(1);
    await envoyer();
    expect(tenter.mock.calls[0]![0]).toMatchObject({
      affichage: 'jeton-de-la-touche',
      deroule: { essais: 1 },
    });
  });

  it('une page relue garde sa premiere heure ; la question suivante a la sienne', async () => {
    signer.mockResolvedValueOnce('jeton-premier').mockResolvedValueOnce('jeton-second');
    tenter.mockRejectedValue(new Error('reseau fictif'));
    await montrer();
    act(() => racine!.render(<Revision question={{ ...QUESTION }} pourquoi={POURQUOI} />));
    await choisir(1);
    await envoyer();
    expect(signer).toHaveBeenCalledTimes(1);
    expect(tenter.mock.calls[0]![0]).toMatchObject({ affichage: 'jeton-premier' });
    remonter({ ...QUESTION, id: 'q-suivante' });
    await montrer();
    await choisir(1);
    await envoyer();
    expect(signer.mock.calls[1]).toEqual([{ itemId: 'q-suivante' }]);
    expect(tenter.mock.calls[1]![0]).toMatchObject({ affichage: 'jeton-second' });
  });

  it('pas de jeton a temps : la reponse part sans heure, jamais refusee', async () => {
    signer.mockRejectedValue(new Error('reseau fictif'));
    tenter.mockResolvedValue({ ok: true, correction: CORRECTION });
    await montrer();
    await choisir(1);
    await envoyer();
    expect(tenter.mock.calls[0]![0]).not.toHaveProperty('affichage');
    expect(conteneur.querySelector('form')).toBeNull();
  });

  it('avec l adresse de sa video, la minute est le lien, ses mots inchanges', async () => {
    const adresse = '/formation/video/independance-education?v=fictive&a=75';
    tenter.mockResolvedValue({ ok: true, correction: { ...CORRECTION, video: adresse } });
    await choisir(2);
    await envoyer();
    // The address is compared as read, never inside a selector: jsdom's selector engine misreads « ? » and « & ».
    const liens = [...conteneur.querySelectorAll('a')].filter(
      (a) => a.getAttribute('href') === adresse,
    );
    expect(liens).toHaveLength(1);
    const lien = liens[0];
    expect(lien!.textContent).toBe(COPY['carte.test.revoir-a'].replace('{temps}', '1:15'));
    expect(lien!.parentElement!.tagName).toBe('P');
    // Drawn as a link (its own class), never as the plain sentence it was.
    expect(lien!.classList.contains('fx-lien-minute')).toBe(true);
  });

  it('sans adresse de video, la minute reste du texte, aucun lien', async () => {
    tenter.mockResolvedValue({ ok: true, correction: { ...CORRECTION, video: null } });
    await choisir(2);
    await envoyer();
    expect(conteneur.textContent).toContain(COPY['carte.test.revoir-a'].replace('{temps}', '1:15'));
    // The cross of the room is the one way out ; the minute is no link.
    expect(conteneur.querySelector('a:not(.fx-scene-sortir)')).toBeNull();
  });
});
