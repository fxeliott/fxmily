// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { tenter, refresh, signer, jeton, naitre, lieu } = vi.hoisted(() => ({
  tenter: vi.fn(),
  refresh: vi.fn(),
  signer: vi.fn(() => 'jeton-de-la-page'),
  jeton: vi.fn(async (_x: unknown) => 'jeton-de-l-ouverture' as string | null),
  naitre: vi.fn(),
  lieu: { vue: vi.fn(), pose: vi.fn(), choisis: vi.fn(), proche: vi.fn(), suis: vi.fn(), detruis: vi.fn() }, // prettier-ignore
}));
vi.mock('@/components/pedagogie/scene/lieu-de-la-ligne', () => ({ monterLeLieu: () => lieu }));
vi.mock('@/app/(pedagogie)/formation/jeton-question', () => ({ jetonDeRevisionAction: jeton }));
vi.mock('@/lib/pedagogie/jeton-affichage', () => ({
  CIBLES: { revision: (id: string) => id },
  jetonOuRien: signer,
}));
vi.mock('@/lib/pedagogie/deroule-mesure', async (reel) => {
  const vraie = await reel<typeof import('@/lib/pedagogie/deroule-mesure')>();
  const mesurerChoix = () => (naitre(), vraie.mesurerChoix());
  return { ...vraie, mesurerChoix };
});
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/app/(pedagogie)/formation/revoir/actions', () => ({ tenterRevisionAction: tenter }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  declarerVisionnageAction: vi.fn(),
  expliquerErreurAction: vi.fn(),
}));
vi.mock('@/lib/pedagogie/revisions-lecture', () => ({ lireRevisionsDues: vi.fn() }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { COPY } from '@/lib/pedagogie/copy';
import { A_APPROUVER as MOTS } from '@/lib/pedagogie/retour';
import type { RevisionLue } from '@/lib/pedagogie/revisions-lecture';

import { LigneEnScene } from './ligne-en-scene';
import { ReprendsIci, RevisionDuRetour, TitreDuRetour } from './retour-absence';

const DUE = {
  notionId: 'independance-education.notion-fictive',
  itemId: 'q-retour',
  genre: 'lecture',
  motif: null,
  lueLe: new Date('2026-01-02T12:00:00Z'),
  memeQuestion: false,
  dejaPosee: false,
  module: 'independance-education',
  famille: 'banque-tests',
  lieu: null,
  motifEnonce: null,
  melange: { graine: 1, essai: 0 },
  item: {
    id: 'q-retour',
    notionId: 'independance-education.notion-fictive',
    enonce: 'Enonce fictif du retour',
    options: ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'],
    reponse: 1,
    explication: null,
    ancre: null,
  },
} as unknown as RevisionLue;
const OU = { carte: 'pour-l-argent-tu-vas-perdre', etape: 'Le cours écrit' };
const ADRESSE = '/formation/independance-education/pour-l-argent-tu-vas-perdre';
/** In the order of the screen: his place, the question of his return, the gesture. */
const rendre = (due: RevisionLue | null = DUE) =>
  render(
    <section aria-labelledby="retour-titre">
      <TitreDuRetour {...OU} />
      <RevisionDuRetour due={due} />
      <ReprendsIci {...OU} href={ADRESSE} plein />
    </section>,
  );
const pleins = () =>
  [...document.querySelectorAll('.fx-btn')].filter((b) => !b.classList.contains('fx-btn-calme'));

/** jsdom opens no sheet: what `:popover-open` says, and the event the browser sends once it opened or closed. */
let feuilleOuverte = false;
const bascule = (oui: boolean) =>
  act(async () => {
    feuilleOuverte = oui;
    document.getElementById('feuille-revoir')!.dispatchEvent(new Event('toggle'));
  });
const cache = { hidden: true } as const;
const repondre = async () => {
  fireEvent.click(screen.getAllByRole('radio', cache)[1]!);
  fireEvent.click(screen.getByRole('button', { name: COPY['certitude.certain'], ...cache }));
  await waitFor(() => expect(screen.getByText(COPY['carte.test.juste'])).toBeTruthy());
};

beforeEach(() => {
  feuilleOuverte = false;
  vi.clearAllMocks();
  tenter.mockResolvedValue({
    ok: true,
    correction: { itemId: 'q-retour', reussie: true, reponse: 'Option fictive 1' },
  });
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, s: string) {
    return s === ':popover-open' ? feuilleOuverte : matches.call(this, s);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('le retour apres une absence', () => {
  it('se lit dans l ordre : sa carte, sa revision qui attend, « Reprends ici », seul geste plein', () => {
    rendre();
    const region = screen.getByRole('region', {
      name: "Tu en étais à la carte « Venir pour l'argent ».",
    });
    const texte = region.textContent!;
    const rangs = ['Tu en étais', COPY['revoir.attend'], MOTS['retour.bouton']].map((m) =>
      texte.indexOf(m),
    );
    expect(rangs.every((r) => r >= 0)).toBe(true);
    expect([...rangs].sort((a, b) => a - b)).toEqual(rangs);
    const lien = screen.getByRole('link');
    expect(lien.getAttribute('href')).toBe(ADRESSE);
    expect(lien.getAttribute('aria-label')!.startsWith(lien.textContent!)).toBe(true);
    expect(pleins()).toEqual([lien]);
  });

  it('« Revoir » ouvre la question dans sa feuille, qui se nomme et se ferme', () => {
    rendre();
    const ouvre = screen.getByRole('button', { name: COPY['revoir.bouton'] });
    const feuille = document.getElementById(ouvre.getAttribute('popovertarget')!)!;
    expect(feuille.getAttribute('popover')).toBe('auto');
    expect(feuille.getAttribute('role')).toBe('dialog');
    expect(feuille.getAttribute('aria-label')).toBe(COPY['revoir.titre']);
    expect(feuille.textContent).toContain('Enonce fictif du retour');
    const ferme = feuille.querySelector('[popovertargetaction="hide"]')!;
    expect(ferme.getAttribute('popovertarget')).toBe(feuille.id);
    expect(ferme.getAttribute('aria-label')).toBe(COPY['scene.loin.fermer']);
  });

  it('la reponse donnee : sa correction reste dans la feuille, aucune autre question, et « Reprends ici » reste le seul geste plein', async () => {
    rendre();
    await bascule(true);
    await repondre();
    expect(tenter).toHaveBeenCalledTimes(1);
    expect(document.querySelector('form')).toBeNull();
    expect(screen.queryByRole('button', { name: COPY['etape.continuer'], ...cache })).toBeNull();
    expect(pleins()).toEqual([screen.getByRole('link')]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('feuille fermee : aucune heure signee ni demandee, aucune mesure ; ouverte : les deux commencent, et partent avec la reponse', async () => {
    rendre();
    await act(async () => undefined);
    expect(signer).not.toHaveBeenCalled();
    expect(jeton).not.toHaveBeenCalled();
    expect(naitre).not.toHaveBeenCalled();
    await bascule(true);
    expect(jeton.mock.calls).toEqual([[{ itemId: 'q-retour' }]]);
    expect(naitre).toHaveBeenCalledTimes(1);
    // Closed, then opened again: the same question, its first hour kept, the time it was away counted as hidden.
    await bascule(false);
    await bascule(true);
    expect(jeton).toHaveBeenCalledTimes(1);
    expect(naitre).toHaveBeenCalledTimes(1);
    await repondre();
    expect(tenter.mock.calls[0]![0]).toMatchObject({
      affichage: 'jeton-de-l-ouverture',
      deroule: { sorties: 1 },
    });
  });

  it('ouverte avant que la page soit vivante : elle est vue ouverte, et sa mesure commence', async () => {
    feuilleOuverte = true;
    rendre();
    await act(async () => undefined);
    expect(jeton).toHaveBeenCalledTimes(1);
    expect(naitre).toHaveBeenCalledTimes(1);
  });

  it('pas de jeton a temps : la reponse part sans heure, jamais refusee', async () => {
    jeton.mockRejectedValueOnce(new Error('reseau fictif'));
    rendre();
    await bascule(true);
    await repondre();
    expect(tenter.mock.calls[0]![0]).not.toHaveProperty('affichage');
  });

  it('repondue puis fermee : la rangee ne l attend plus, « Revoir » rouvre la correction, son point s eteint sur la ligne', async () => {
    const ARRETS = (['faite', 'ici'] as const).map((etat, i) => ({
      cle: `c${i}`,
      etat,
      petit: true,
      nom: `n${i}`,
      titre: `t${i}`,
      dit: '',
      lien: null, // prettier-ignore
    }));
    render(
      <LigneEnScene vue="module" arrets={ARRETS} due={0}>
        <RevisionDuRetour due={DUE} />
      </LigneEnScene>,
    );
    const rangee = document.querySelector('.fx-revoir')!;
    const revoir = rangee.querySelector('button')!;
    expect(rangee.textContent).toBe(`${COPY['revoir.attend']}${COPY['revoir.bouton']}`);
    expect(lieu.pose).not.toHaveBeenCalled();
    await bascule(true);
    await repondre();
    await bascule(false);
    expect(document.body.textContent).not.toContain(COPY['revoir.attend']);
    expect(rangee.textContent).toBe(`C'est noté.${COPY['revoir.bouton']}`);
    // The same button, so the browser gives it the focus back ; it opens the sheet that now holds the correction.
    expect(rangee.querySelector('button')).toBe(revoir);
    expect(document.getElementById(revoir.getAttribute('popovertarget')!)!.textContent).toContain(
      COPY['carte.test.juste'],
    );
    expect(lieu.pose).toHaveBeenLastCalledWith(ARRETS, null);
  });

  it('sans question due : sa carte et son geste, rien d autre ; un geste deja sur la page n est pas plein', () => {
    const { rerender } = rendre(null);
    expect(screen.getByRole('region').textContent).toBe(
      `Tu en étais à la carte « Venir pour l'argent ».${MOTS['retour.bouton']}`,
    );
    rerender(<ReprendsIci {...OU} carte={null} href="#etape" plein={false} />);
    expect(pleins()).toEqual([]);
    expect(screen.getByRole('link').getAttribute('aria-label')).toBe(
      MOTS['retour.bouton.aria'].replace('{nom}', () => OU.etape),
    );
  });
});
