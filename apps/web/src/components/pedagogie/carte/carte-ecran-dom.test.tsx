// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render as rendreNu, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { DerouleEcritSchema } from '@/lib/pedagogie/deroule';
import { empreinteEnonce } from '@/lib/pedagogie/empreinte';
import { cleCarte } from '@/lib/pedagogie/evenements';
import { lireCarte } from '@/lib/pedagogie/lecon/schema';
import type { ModuleId } from '@/lib/pedagogie/parcours';
import { productionDeLaCarte } from '@/lib/pedagogie/question-libre';
import { ADRESSE_GESTE } from '@/lib/pedagogie/vue-parcours';
import { getCrisisResources } from '@/lib/safety/crisis-detection';

/**
 * The screen of a card in a DOM. Fictitious statements and a
 * fictitious video id of nine digits only, no word of a real card.
 */
const { deposerMock, jouerMock } = vi.hoisted(() => ({
  deposerMock: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  jouerMock: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  deposerProductionAction: deposerMock,
  jouerExerciceAction: jouerMock,
}));
// The registry of the card's drawings carries « Un passé, vingt avenirs », whose reads pass the formation's gate:
// replaced here like the card's own action (no card of this file names it).
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));

import { BrouillonsDuMembre } from '../brouillon-onglet';
import { BlocQuestionLibre, type EnvoyerReponse } from './bloc-question-libre';
import { CarteEcran } from './carte-ecran';
import { CarteLecon } from './carte-lecon';
import { ReponseNonEnregistree } from './envoi';
import { Schema as QuatreCases } from './schemas/quatre-cases';

const MODULE: ModuleId = 'independance-education';
const CLE = `${MODULE}.production-fictive`;
const BROUILLON = `fx-carte-brouillon:nom-fictif:${CLE}`;
/** Every screen here stands on a page, which names its member (his drafts carry that name). */
const render = (ecran: ReactElement) =>
  rendreNu(ecran, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <BrouillonsDuMembre nom="nom-fictif">{children}</BrouillonsDuMembre>
    ),
  });
const VIDEO = '900000001';
const bloc = (attributs: string, texte: string) =>
  `::: question-libre ${attributs}\n${texte}\n:::\n`;

afterEach(() => {
  cleanup();
  deposerMock.mockReset();
  jouerMock.mockReset();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

const zone = (c: HTMLElement) => c.querySelector('textarea')!;
const etat = (c: HTMLElement) => c.querySelector('section.fx-question')!.getAttribute('data-etat');
const ecrireEtEnvoyer = (c: HTMLElement, texte: string) => {
  fireEvent.change(zone(c), { target: { value: texte } });
  fireEvent.submit(c.querySelector('form')!);
};
const question = (
  envoyer: (t: string) => Promise<{ niveau: 'none' | 'medium' | 'high' }>,
  extra = {},
) => (
  <BlocQuestionLibre
    id={CLE}
    consigne="Une consigne fictive."
    videoId={null}
    envoyer={envoyer}
    {...extra}
  />
);

/** A pointer event that says what made it: a mouse or a finger. */
const pointeur = (type: 'pointerdown' | 'pointerup', quoi: 'mouse' | 'touch') => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'pointerType', { value: quoi });
  return e;
};

describe('le champ de sa reponse au clavier (WCAG 2.4.11)', () => {
  // jsdom has no scrollIntoView: a fake one, taken away after each test.
  const defiler = vi.fn();
  afterEach(() => {
    defiler.mockReset();
    Reflect.deleteProperty(HTMLTextAreaElement.prototype, 'scrollIntoView');
  });

  it('focalise, il vient en entier dans l ecran, sans animation : le navigateur n y amene que le curseur', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    expect(defiler).not.toHaveBeenCalled();
    zone(container).focus();
    expect(document.activeElement).toBe(zone(container));
    expect(defiler.mock.calls).toEqual([[{ block: 'nearest', behavior: 'instant' }]]);
    expect(defiler.mock.contexts).toEqual([zone(container)]);
  });

  it('touche ou clique, il ne fait pas bouger la page ; revenu au clavier, il vient en entier', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    fireEvent.pointerDown(zone(container));
    zone(container).focus();
    expect(document.activeElement).toBe(zone(container));
    expect(defiler).not.toHaveBeenCalled();
    // A press on the field already focused brings no focus: it must not swallow the next one from the keyboard.
    fireEvent.pointerDown(zone(container));
    zone(container).blur();
    zone(container).focus();
    expect(defiler.mock.calls).toEqual([[{ block: 'nearest', behavior: 'instant' }]]);
  });

  it('un appui qui devient un glissement de la page ne retient rien : le Tab suivant amene le champ', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    fireEvent.pointerDown(zone(container));
    fireEvent.pointerCancel(zone(container));
    zone(container).focus();
    expect(defiler).toHaveBeenCalledTimes(1);
  });

  it('un appui ne vaut que pour le focus qu il donne : le focus suivant, sans appui, amene le champ', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    fireEvent.pointerDown(zone(container));
    zone(container).focus();
    expect(defiler).not.toHaveBeenCalled();
    zone(container).blur();
    zone(container).focus();
    expect(defiler).toHaveBeenCalledTimes(1);
  });

  it('une souris relachee sans donner le focus (bouton du milieu) ne retient rien : le Tab suivant amene le champ', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    fireEvent(zone(container), pointeur('pointerdown', 'mouse'));
    fireEvent(zone(container), pointeur('pointerup', 'mouse'));
    zone(container).focus();
    expect(defiler).toHaveBeenCalledTimes(1);
  });

  it('une souris relachee hors du champ ne retient rien non plus', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    fireEvent(zone(container), pointeur('pointerdown', 'mouse'));
    fireEvent(document.body, pointeur('pointerup', 'mouse'));
    zone(container).focus();
    expect(defiler).toHaveBeenCalledTimes(1);
  });

  it('au doigt, le focus vient apres le relachement : la page ne bouge pas', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    fireEvent(zone(container), pointeur('pointerdown', 'touch'));
    fireEvent(zone(container), pointeur('pointerup', 'touch'));
    zone(container).focus();
    expect(document.activeElement).toBe(zone(container));
    expect(defiler).not.toHaveBeenCalled();
  });

  it('le focus rendu au retour dans la fenetre ne fait pas bouger la page ; celui d apres amene le champ', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    zone(container).focus();
    expect(defiler).toHaveBeenCalledTimes(1);
    // The window goes away, then returns by a press on the field: it stayed the active element all along.
    fireEvent.blur(zone(container));
    expect(document.activeElement).toBe(zone(container));
    fireEvent.focus(zone(container));
    fireEvent.pointerDown(zone(container));
    expect(defiler).toHaveBeenCalledTimes(1);
    zone(container).blur();
    zone(container).focus();
    expect(defiler).toHaveBeenCalledTimes(2);
  });

  it('la place se compte sous la marge du haut et au-dessus de celle du bas de la page', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    const mesureBoite = vi.spyOn(zone(container), 'getBoundingClientRect');
    const boite = (hauteur: number) => ({ height: hauteur }) as DOMRect;
    const marges = { scrollPaddingTop: '40px', scrollPaddingBottom: '100px' };
    vi.stubGlobal('getComputedStyle', () => marges);
    try {
      mesureBoite.mockReturnValue(boite(window.innerHeight - 139));
      zone(container).focus();
      expect(defiler).not.toHaveBeenCalled();
      zone(container).blur();
      mesureBoite.mockReturnValue(boite(window.innerHeight - 140));
      zone(container).focus();
      expect(defiler).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('plus haut que l ecran, il reste ou il est, meme atteint au clavier ; aussi haut que l ecran, il vient en entier', () => {
    HTMLTextAreaElement.prototype.scrollIntoView = defiler;
    const { container } = render(question(async () => ({ niveau: 'none' })));
    // Only its height is read.
    const boite = (hauteur: number) => ({ height: hauteur }) as DOMRect;
    const mesureBoite = vi.spyOn(zone(container), 'getBoundingClientRect');
    mesureBoite.mockReturnValue(boite(window.innerHeight + 1));
    zone(container).focus();
    expect(defiler).not.toHaveBeenCalled();
    // The bound itself: a field exactly as tall as the screen still comes whole.
    zone(container).blur();
    mesureBoite.mockReturnValue(boite(window.innerHeight));
    zone(container).focus();
    expect(defiler).toHaveBeenCalledTimes(1);
  });

  it('un navigateur sans scrollIntoView garde le champ utilisable', () => {
    // React reports what a handler throws as an error of the window: the focus itself would look fine.
    const erreurs = vi.fn((e: Event) => e.preventDefault());
    window.addEventListener('error', erreurs);
    try {
      const { container } = render(question(async () => ({ niveau: 'none' })));
      Reflect.defineProperty(zone(container), 'scrollIntoView', { value: undefined });
      zone(container).focus();
      expect(document.activeElement).toBe(zone(container));
    } finally {
      window.removeEventListener('error', erreurs);
    }
    expect(erreurs).not.toHaveBeenCalled();
  });
});

describe('la carte ne rend que sa production', () => {
  it('pre, carte et apres : un seul champ, envoye sous la cle et l empreinte du bloc carte', async () => {
    const noeuds = lireCarte(
      bloc('id=prediction-fictive moment=pre', 'Une prediction fictive ?\nOui\nNon') +
        bloc('id=production-fictive', 'Une consigne fictive de production.') +
        bloc('id=miroir-fictif moment=apres', 'Un miroir fictif.'),
    );
    const p = productionDeLaCarte(MODULE, noeuds)!;
    deposerMock.mockResolvedValue({ ok: true });
    const { container } = render(
      <CarteEcran
        membre="nom-fictif"
        numero={1}
        total={2}
        cle="carte-fictive"
        videoId={VIDEO}
        noeuds={noeuds}
        faites={[]}
        suivante={{ cle: null, href: '/formation' }}
        question={{
          questionKey: p.questionKey,
          enonceVu: empreinteEnonce(p.enonce),
          indice: p.indice,
        }}
      />,
    );
    expect(container.querySelectorAll('textarea, input')).toHaveLength(1);
    expect(container.textContent).toContain('Une consigne fictive de production.');
    expect(container.textContent).not.toContain('Un miroir fictif.');
    expect(container.textContent).not.toContain('Une prediction fictive');
    // The next card is offered once this one is crossed, never before ; before, no foot at all (no empty band).
    expect(container.querySelector('.fx-carte-suivante')).toBeNull();
    expect(container.querySelector('.fx-carte-pied')).toBeNull();
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(deposerMock.mock.calls[0]![0]).toMatchObject({
      questionKey: CLE,
      enonceVu: empreinteEnonce('Une consigne fictive de production.'),
      reponse: 'Une reponse fictive.',
      deroule: expect.objectContaining({ v: 1, frappes: 1, essais: 1 }),
    });
    await waitFor(() => expect(etat(container)).toBe('envoyee'));
    expect(container.querySelector('.fx-carte-pied > .fx-carte-suivante')).not.toBeNull();
    // crossed: its own segment is lit and keeps the bead
    const segments = [...container.querySelector('.fx-carte-tete > .fx-carte-segments')!.children];
    const ici = segments.filter((s) => s.hasAttribute('data-ici'));
    expect(ici).toHaveLength(1);
    expect(ici[0]!.getAttribute('data-etat')).toBe('franchie');
  });

  it('A6.1b : le jeton que la page a signe part avec sa production ; sans jeton, elle part sans', async () => {
    const noeuds = lireCarte(bloc('id=production-fictive', 'Une consigne fictive de production.'));
    const p = productionDeLaCarte(MODULE, noeuds)!;
    deposerMock.mockResolvedValue({ ok: true });
    const carte = (affichage?: string) => (
      <CarteEcran
        membre="nom-fictif"
        numero={1}
        total={2}
        cle="carte-fictive"
        videoId={VIDEO}
        noeuds={noeuds}
        faites={[]}
        suivante={{ cle: null, href: '/formation' }}
        question={{
          questionKey: p.questionKey,
          enonceVu: empreinteEnonce(p.enonce),
          indice: p.indice,
          ...(affichage ? { affichage } : {}),
        }}
      />
    );
    const avec = render(carte('jeton-fictif-carte'));
    ecrireEtEnvoyer(avec.container, 'Une reponse fictive.');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(deposerMock.mock.calls[0]![0]).toMatchObject({
      questionKey: CLE,
      affichage: 'jeton-fictif-carte',
    });
    avec.unmount();
    const { container } = render(carte());
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(2));
    expect(deposerMock.mock.calls[1]![0]).not.toHaveProperty('affichage');
  });

  it('sa production part avec le premier jeton de sa page, jamais celui d une relecture', async () => {
    const noeuds = lireCarte(bloc('id=production-fictive', 'Une consigne fictive de production.'));
    const p = productionDeLaCarte(MODULE, noeuds)!;
    deposerMock.mockResolvedValue({ ok: true });
    const carte = (affichage: string) => (
      <CarteEcran
        membre="nom-fictif"
        numero={1}
        total={2}
        cle="carte-fictive"
        videoId={VIDEO}
        noeuds={noeuds}
        faites={[]}
        suivante={{ cle: null, href: '/formation' }}
        question={{
          questionKey: p.questionKey,
          enonceVu: empreinteEnonce(p.enonce),
          indice: p.indice,
          affichage,
        }}
      />
    );
    const { container, rerender } = render(carte('jeton-fictif-premier'));
    rerender(carte('jeton-fictif-relecture'));
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(deposerMock.mock.calls[0]![0]).toMatchObject({ affichage: 'jeton-fictif-premier' });
  });

  it('une carte dont la seule question est apres : la page la refuse, et aucun champ mort', () => {
    const noeuds = lireCarte(bloc('id=miroir-fictif moment=apres', 'Un miroir fictif.'));
    expect(productionDeLaCarte(MODULE, noeuds)).toBeNull();
    const { container } = render(
      <CarteLecon
        numero={1}
        total={1}
        titre="Carte fictive"
        videoId={null}
        noeuds={noeuds}
        faites={[]}
        production={{ indice: noeuds.length, cle: CLE }}
        envoyer={async () => ({ niveau: 'none' })}
      />,
    );
    expect(container.querySelectorAll('textarea, input, button')).toHaveLength(0);
  });
});

describe('le lien de son graphique a la carte 8', () => {
  const noeuds = lireCarte(bloc('id=production-fictive', 'Une consigne fictive de production.'));
  const p = productionDeLaCarte(MODULE, noeuds)!;
  const carte8 = () =>
    render(
      <CarteEcran
        membre="nom-fictif"
        numero={8}
        total={9}
        cle="carte-fictive"
        videoId={VIDEO}
        noeuds={noeuds}
        faites={Array<boolean>(7).fill(true)}
        suivante={{ cle: null, href: '/formation' }}
        question={{
          questionKey: p.questionKey,
          enonceVu: empreinteEnonce(p.enonce),
          indice: p.indice,
          lien: true,
        }}
      />,
    );
  const champLien = (c: HTMLElement) =>
    c.querySelector<HTMLInputElement>('.fx-question-lien-champ')!;
  const LIEN = 'https://www.tradingview.com/x/AbCdEf12/';

  it('la carte 8 offre une ligne facultative sous sa reponse, avec son libelle et son aide', () => {
    const { container, getByLabelText } = carte8();
    expect(container.querySelectorAll('textarea, input')).toHaveLength(2);
    expect(getByLabelText(COPY['carte.lien.libelle'])).toBe(champLien(container));
    expect(champLien(container).type).toBe('text');
    expect(container.textContent).toContain(COPY['carte.lien.aide']);
  });

  it('un lien TradingView rempli part avec sa reponse, sans ses espaces', async () => {
    deposerMock.mockResolvedValue({ ok: true });
    const { container } = carte8();
    fireEvent.change(champLien(container), { target: { value: `  ${LIEN} ` } });
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(deposerMock.mock.calls[0]![0]).toMatchObject({
      questionKey: CLE,
      reponse: 'Une reponse fictive.',
      lien: LIEN,
    });
    await waitFor(() => expect(etat(container)).toBe('envoyee'));
    expect(champLien(container).readOnly).toBe(true);
  });

  // Enter in the link field never sends his answer, written once and for good.
  it('Entree dans le champ du lien n envoie rien ; sa reponse et son lien restent', async () => {
    const { container } = carte8();
    fireEvent.change(zone(container), { target: { value: 'Une reponse a moitie' } });
    await userEvent.setup().type(champLien(container), `${LIEN}{Enter}`);
    expect(deposerMock).not.toHaveBeenCalled();
    expect(champLien(container).value).toBe(LIEN);
    expect(zone(container).value).toBe('Une reponse a moitie');
    expect(champLien(container).getAttribute('enterkeyhint')).toBe('done');
  });

  // During the send, the link no longer changes (stored, the screen shows what was kept).
  it('pendant l envoi, le lien est en lecture seule', async () => {
    let finir: (v: unknown) => void = () => undefined;
    deposerMock.mockImplementation(() => new Promise((r) => (finir = r)));
    const { container } = carte8();
    fireEvent.change(champLien(container), { target: { value: LIEN } });
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(etat(container)).toBe('envoi'));
    expect(champLien(container).readOnly).toBe(true);
    await act(async () => finir({ ok: true }));
  });

  it('vide : sa reponse seule part, aucun champ lien dans l envoi', async () => {
    deposerMock.mockResolvedValue({ ok: true });
    const { container } = carte8();
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(deposerMock).toHaveBeenCalledTimes(1));
    expect(deposerMock.mock.calls[0]![0]).not.toHaveProperty('lien');
    await waitFor(() => expect(etat(container)).toBe('envoyee'));
    expect(container.querySelector('.fx-question-lien')).toBeNull();
  });

  // An answer stored first in another tab: his link was not added, never shown read-only as kept.
  it('m1 : une reponse deja rangee ailleurs ; la ligne le dit, le lien tape n est plus rendu', async () => {
    deposerMock.mockResolvedValue({ ok: false, error: 'already_answered' });
    const { container } = carte8();
    fireEvent.change(champLien(container), { target: { value: LIEN } });
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(etat(container)).toBe('envoyee'));
    expect(container.textContent).toContain(COPY['carte.question.deja']);
    expect(container.textContent).not.toContain(COPY['carte.question.envoyee']);
    expect(container.querySelector('.fx-question-lien')).toBeNull();
  });

  // His own send again after a lost answer is stored (the server says so): the screen says « Réponse
  // enregistrée. » and keeps his link shown, never the line of an answer stored before.
  it('un renvoi apres une reponse perdue ; « Reponse enregistree. », le lien reste affiche', async () => {
    deposerMock
      .mockResolvedValueOnce({ ok: false, error: 'unknown' })
      .mockResolvedValueOnce({ ok: true });
    const { container } = carte8();
    fireEvent.change(champLien(container), { target: { value: LIEN } });
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(etat(container)).toBe('erreur'));
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(etat(container)).toBe('envoyee'));
    expect(deposerMock).toHaveBeenCalledTimes(2);
    expect(deposerMock.mock.calls[1]![0]).toMatchObject({ lien: LIEN });
    expect(container.textContent).toContain(COPY['carte.question.envoyee']);
    expect(container.textContent).not.toContain(COPY['carte.question.deja']);
    expect(champLien(container).value).toBe(LIEN);
  });

  // A card served as answered never shows an old draft of its link, read-only as if it were kept.
  it('m3 : une carte servie repondue ne relit jamais le lien garde dans l onglet', () => {
    window.sessionStorage.setItem(`${BROUILLON}:lien`, LIEN);
    const { container } = render(
      question(async () => ({ niveau: 'none' }), { lien: true, etatInitial: 'envoyee' }),
    );
    expect(container.querySelector('.fx-question-lien')).toBeNull();
  });

  // « Recharger la page » brings back his link with his text, from this tab only.
  it('m3 : le lien tape revient au remontage, comme le texte', () => {
    const premier = carte8();
    fireEvent.change(champLien(premier.container), { target: { value: LIEN } });
    fireEvent.change(zone(premier.container), { target: { value: 'Une reponse a moitie' } });
    premier.unmount();
    const { container } = carte8();
    expect(champLien(container).value).toBe(LIEN);
    expect(zone(container).value).toBe('Une reponse a moitie');
  });

  it('m3 : une reponse rangee efface le lien garde ; le remontage ne le rend plus', async () => {
    deposerMock.mockResolvedValue({ ok: true });
    const premier = carte8();
    fireEvent.change(champLien(premier.container), { target: { value: LIEN } });
    ecrireEtEnvoyer(premier.container, 'Une reponse fictive.');
    await waitFor(() => expect(etat(premier.container)).toBe('envoyee'));
    expect(champLien(premier.container).value).toBe(LIEN);
    premier.unmount();
    const { container } = carte8();
    expect(champLien(container).value).toBe('');
  });

  it.each([
    'https://www.exemple.com/x/AbCdEf12/',
    'http://www.tradingview.com/x/AbC/',
    'tradingview',
  ])(
    'un lien qui n est pas TradingView (%s) : jugé par le serveur, sa phrase le dit, son texte reste',
    async (mauvais) => {
      // The screen never refuses on its own, the server judges the link and measures his answer.
      deposerMock.mockResolvedValue({ ok: false, error: 'invalid_link' });
      const { container } = carte8();
      fireEvent.change(champLien(container), { target: { value: mauvais } });
      ecrireEtEnvoyer(container, 'Une reponse fictive.');
      await waitFor(() => expect(container.textContent).toContain(COPY['carte.lien.invalide']));
      expect(deposerMock).toHaveBeenCalledTimes(1);
      expect(deposerMock.mock.calls[0]![0]).toMatchObject({ lien: mauvais });
      expect(champLien(container).getAttribute('aria-invalid')).toBe('true');
      expect(zone(container).value).toBe('Une reponse fictive.');
      expect(etat(container)).toBe('en-cours');
      // No « kept in this tab » under a link that has no draft.
      expect(container.textContent).not.toContain(COPY['carte.question.brouillon']);
      fireEvent.change(champLien(container), { target: { value: LIEN } });
      expect(container.textContent).not.toContain(COPY['carte.lien.invalide']);
    },
  );

  it('un mauvais lien avec une reponse de detresse : les lignes d ecoute ET la phrase du lien', async () => {
    deposerMock.mockResolvedValue({ ok: false, error: 'invalid_link', crisisLevel: 'high' });
    const { container } = carte8();
    fireEvent.change(champLien(container), { target: { value: 'https://www.exemple.com/' } });
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(container.textContent).toContain(COPY['carte.lien.invalide']));
    expect(container.textContent).toContain(COPY['carte.aide.titre']);
    expect(container.querySelector('.fx-aide-appel')).not.toBeNull();
    expect(etat(container)).toBe('en-cours');
  });

  it('le champ du lien : pas de majuscule ni de correction au telephone, borne a la longueur du serveur', () => {
    const { container } = carte8();
    const champ = champLien(container);
    expect(champ.getAttribute('autocapitalize')).toBe('none');
    expect(champ.getAttribute('autocorrect')).toBe('off');
    expect(champ.maxLength).toBe(2048);
  });

  it('le serveur refuse le lien (invalid_link) : sa phrase, jamais l erreur generale, la carte non franchie', async () => {
    deposerMock.mockResolvedValue({ ok: false, error: 'invalid_link' });
    const { container } = carte8();
    fireEvent.change(champLien(container), { target: { value: LIEN } });
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(container.textContent).toContain(COPY['carte.lien.invalide']));
    expect(etat(container)).toBe('en-cours');
    expect(container.textContent).not.toContain(COPY['carte.question.erreur']);
    expect(container.querySelector('.fx-carte-suivante')).toBeNull();
  });
});

describe("l'aide de crise du composant", () => {
  it('un envoi enregistre avec un niveau de crise : etat aide, les lignes d ecoute, la carte franchie', async () => {
    expect(getCrisisResources('high').length).toBeGreaterThan(0);
    const onFranchie = vi.fn();
    const { container } = render(question(async () => ({ niveau: 'high' }), { onFranchie }));
    ecrireEtEnvoyer(container, 'Un texte fictif.');
    await waitFor(() => expect(etat(container)).toBe('aide'));
    expect(container.textContent).toContain(COPY['carte.aide.titre']);
    expect(container.textContent).toContain(COPY['carte.question.franchie']);
    expect(onFranchie).toHaveBeenCalledTimes(1);
  });

  it('un refus qui porte un niveau : l aide a cote de l erreur, le texte garde, la carte non franchie', async () => {
    const onFranchie = vi.fn();
    const { container } = render(
      question(
        async () => {
          throw new ReponseNonEnregistree('high', 'unknown');
        },
        { onFranchie },
      ),
    );
    ecrireEtEnvoyer(container, 'Un texte fictif.');
    await waitFor(() => expect(etat(container)).toBe('erreur'));
    expect(container.textContent).toContain(COPY['carte.aide.titre']);
    expect(container.textContent).toContain(COPY['carte.question.erreur']);
    expect(container.textContent).toContain(COPY['carte.question.reessayer']);
    expect(container.textContent).not.toContain(COPY['carte.question.franchie']);
    expect(zone(container).value).toBe('Un texte fictif.');
    expect(onFranchie).not.toHaveBeenCalled();
  });
});

describe('le focus apres un envoi range', () => {
  it('« J ai repondu » cede la place a « Franchi » : le focus va sur « Reponse enregistree. », jamais sur le corps', async () => {
    const { container } = render(question(async () => ({ niveau: 'none' })));
    fireEvent.change(zone(container), { target: { value: 'Une reponse fictive.' } });
    // The member's own gesture: the button he pressed holds the focus, then leaves the document.
    container.querySelector<HTMLButtonElement>('button[type="submit"]')!.focus();
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(etat(container)).toBe('envoyee'));
    await waitFor(() =>
      expect(document.activeElement).toBe(container.querySelector('.fx-question-etat')),
    );
    expect(document.activeElement?.textContent).toBe(COPY['carte.question.envoyee']);
  });
  it('un focus tenu ailleurs pendant l envoi y reste (temoin)', async () => {
    let finir: (v: { niveau: 'none' }) => void = () => {};
    const autre = document.createElement('input');
    document.body.appendChild(autre);
    try {
      const { container } = render(
        question(() => new Promise<{ niveau: 'none' }>((r) => (finir = r))),
      );
      fireEvent.change(zone(container), { target: { value: 'Une reponse fictive.' } });
      container.querySelector<HTMLButtonElement>('button[type="submit"]')!.focus();
      fireEvent.submit(container.querySelector('form')!);
      autre.focus();
      await act(async () => finir({ niveau: 'none' }));
      await waitFor(() => expect(etat(container)).toBe('envoyee'));
      expect(document.activeElement).toBe(autre);
    } finally {
      autre.remove();
    }
  });
});

describe('le brouillon vit dans l onglet', () => {
  it('sessionStorage sous la cle de la question, jamais localStorage, retire apres un envoi enregistre', async () => {
    expect(BROUILLON).toContain(MODULE);
    const premier = render(question(async () => ({ niveau: 'none' })));
    fireEvent.change(zone(premier.container), { target: { value: 'Un brouillon fictif.' } });
    expect(window.sessionStorage.getItem(BROUILLON)).toBe('Un brouillon fictif.');
    expect(window.localStorage.length).toBe(0);
    premier.unmount();
    const second = render(question(async () => ({ niveau: 'none' })));
    await waitFor(() => expect(zone(second.container).value).toBe('Un brouillon fictif.'));
    fireEvent.submit(second.container.querySelector('form')!);
    await waitFor(() => expect(etat(second.container)).toBe('envoyee'));
    expect(window.sessionStorage.getItem(BROUILLON)).toBeNull();
  });

  it('un brouillon repris puis envoye : le champ garde le texte envoye, le brouillon part', async () => {
    window.sessionStorage.setItem(BROUILLON, 'Un brouillon fictif.');
    const { container } = render(question(async () => ({ niveau: 'none' })));
    expect(etat(container)).toBe('en-cours');
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(etat(container)).toBe('envoyee'));
    expect(window.sessionStorage.getItem(BROUILLON)).toBeNull();
    expect(zone(container).value).toBe('Un brouillon fictif.');
  });

  it('une carte servie comme faite : son vieux brouillon ne la rouvre pas', () => {
    window.sessionStorage.setItem(BROUILLON, 'Un brouillon fictif.');
    const { container } = render(
      question(async () => ({ niveau: 'none' }), { etatInitial: 'envoyee' }),
    );
    expect(etat(container)).toBe('envoyee');
    expect(zone(container).value).toBe('');
    expect(container.querySelector('button[type="submit"]')).toBeNull();
    expect(container.textContent).toContain(COPY['carte.question.franchie']);
  });
});

describe('un enonce change depuis l ouverture', () => {
  it('content_changed : recharger la page, jamais Reessayer', async () => {
    const recharger = vi.fn();
    const envoyer = vi.fn(async () => {
      throw new ReponseNonEnregistree('none', 'content_changed');
    });
    const { container, getByRole } = render(question(envoyer, { recharger }));
    ecrireEtEnvoyer(container, 'Un texte fictif.');
    await waitFor(() => expect(container.textContent).toContain(COPY['carte.question.perimee']));
    expect(container.textContent).not.toContain(COPY['carte.question.reessayer']);
    fireEvent.click(getByRole('button', { name: COPY['carte.question.recharger'] }));
    expect(recharger).toHaveBeenCalledTimes(1);
    fireEvent.submit(container.querySelector('form')!);
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem(BROUILLON)).toBe('Un texte fictif.');
  });
});

describe('trop d envois d un coup', () => {
  it('rate_limited : la phrase de limite, ni l erreur generale ni la carte perimee ; son texte reste', async () => {
    const envoyer = vi.fn(async () => {
      throw new ReponseNonEnregistree('none', 'rate_limited');
    });
    const { container } = render(question(envoyer));
    ecrireEtEnvoyer(container, 'Un texte fictif.');
    await waitFor(() => expect(container.textContent).toContain(COPY['carte.question.limite']));
    expect(container.textContent).not.toContain(COPY['carte.question.erreur']);
    expect(container.textContent).not.toContain(COPY['carte.question.perimee']);
    expect((zone(container) as HTMLTextAreaElement).value).toBe('Un texte fictif.');
    expect(window.sessionStorage.getItem(BROUILLON)).toBe('Un texte fictif.');
  });
});

describe('aucun controle mort', () => {
  const noeuds = lireCarte(
    `Un paragraphe fictif [${VIDEO} 01:05].\n\n${bloc('id=production-fictive', 'Une consigne.')}`,
  );
  const carte = (onRevoir?: (v: string, s: number) => void) =>
    render(
      <CarteLecon
        numero={1}
        total={1}
        titre="Carte fictive"
        videoId={VIDEO}
        noeuds={noeuds}
        faites={[]}
        production={{ indice: noeuds.length - 1, cle: CLE }}
        onRevoir={onRevoir}
        envoyer={async () => ({ niveau: 'none' })}
      />,
    );

  it('Revoir ce passage : rendu seulement avec son action, et le clic l appelle', () => {
    expect(carte().container.querySelector('.fx-carte-revoir')).toBeNull();
    cleanup();
    const onRevoir = vi.fn();
    const avec = carte(onRevoir).container.querySelector<HTMLButtonElement>('.fx-carte-revoir');
    expect(avec).not.toBeNull();
    fireEvent.click(avec!);
    expect(onRevoir).toHaveBeenCalledWith(VIDEO, 65);
  });

  it('les puces de temps : aucune rendue comme bouton sans action', () => {
    // Hand-off to the step GARDES: the chip is drawn by PuceTemps (bloc-texte.tsx, outside the step LOGIQUE), which
    // renders a button whatever its action ; its fix is one line there (no action, no chip).
    expect(carte().container.querySelectorAll('button.fx-temps')).toHaveLength(0);
  });
});

describe('un schema lit son etat pendant le rendu, jamais dans un effet', () => {
  const lignes = [
    'Decision fictive A, resultat fictif X : verdict fictif un.',
    'Decision fictive B, resultat fictif X : verdict fictif deux.',
    'Decision fictive A, resultat fictif Y : verdict fictif trois.',
    'Decision fictive B, resultat fictif Y : verdict fictif quatre.',
  ];
  const schema = () =>
    render(
      <QuatreCases
        id="schema-fictif"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={7}
        videoId={null}
      />,
    );
  const phase = (c: HTMLElement) => c.querySelector('[data-phase]')!.getAttribute('data-phase');

  it('sans observateur : etat final immobile, et le rangement garde sur l appareil est relu', () => {
    // The test setup provides an observer: it is taken away here, the still path is the one judged.
    vi.stubGlobal('IntersectionObserver', undefined);
    window.sessionStorage.setItem(
      'fx-carte-rangement:nom-fictif:7.schema-fictif',
      JSON.stringify([1, null]),
    );
    try {
      const { container } = schema();
      expect(phase(container)).toBe('fin');
      expect(container.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('le rangement vit dans l onglet, sous la cle de la carte et du bloc, jamais sur l appareil', () => {
    const { container } = schema();
    act(() => {
      container.querySelector<HTMLButtonElement>('button.fx-cases-case')!.click();
    });
    expect(window.sessionStorage.getItem('fx-carte-rangement:nom-fictif:7.schema-fictif')).toBe(
      JSON.stringify([0, null]),
    );
    expect(window.localStorage.length).toBe(0);
  });

  it('avec observateur et mouvement permis : final au repos et hors ecran, joue a son entree par le bas', () => {
    let enVue: ((entrees: object[]) => void) | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        constructor(rappel: typeof enVue) {
          enVue = rappel;
        }
      },
    );
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      const { container } = schema();
      expect(phase(container)).toBe('fin');
      const ecran = { rootBounds: { top: 0 } };
      act(() =>
        enVue!([
          {
            ...ecran,
            isIntersecting: false,
            intersectionRatio: 0,
            boundingClientRect: { top: 2400 },
          },
        ]),
      );
      expect(phase(container)).toBe('fin');
      act(() =>
        enVue!([
          {
            ...ecran,
            isIntersecting: true,
            intersectionRatio: 0.04,
            boundingClientRect: { top: 820 },
          },
        ]),
      );
      expect(phase(container)).toBe('joue');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('le dessin d une analogie est nomme par son bloc, jamais par le rang de la carte', () => {
  function Dessin() {
    return <svg data-dessin-fictif="" />;
  }
  const rendre = (attributs: string, numero: number, registre: Record<string, typeof Dessin>) => {
    const noeuds = lireCarte(`::: analogie${attributs}\nUne analogie fictive.\n:::\n`);
    return render(
      <CarteLecon
        numero={numero}
        total={9}
        titre="Carte fictive"
        videoId={null}
        noeuds={noeuds}
        faites={[]}
        registre={registre}
        production={{ indice: noeuds.length, cle: CLE }}
        envoyer={async () => ({ niveau: 'none' })}
      />,
    ).container;
  };

  it('le bloc qui porte son id recoit son dessin, quel que soit le rang de la carte', () => {
    const c = rendre(' id=analogie-fictive', 5, { 'analogie-fictive': Dessin });
    expect(c.querySelector('[data-dessin-fictif]')).not.toBeNull();
  });

  it('sans id, aucun dessin, meme au rang que portait l ancien nom (temoin)', () => {
    const c = rendre('', 3, { 'analogie-carte-3': Dessin });
    expect(c.querySelector('[data-dessin-fictif]')).toBeNull();
    expect(c.textContent).toContain('Une analogie fictive.');
  });
});

describe('le moment fort de la carte 8', () => {
  const image = (n: string) => ({ clair: `/a/${n}-clair.webp`, sombre: `/a/${n}-sombre.webp` });
  const MOMENT = {
    nom: 'carte-8' as const,
    illustration: { fond: image('fond'), calques: [1, 2, 3, 4, 5].map((k) => image(`p${k}`)) },
  };
  const ecran = (moment: typeof MOMENT | null) => {
    const noeuds = lireCarte(bloc('id=production-fictive', 'Une consigne fictive de production.'));
    const p = productionDeLaCarte(MODULE, noeuds)!;
    return render(
      <CarteEcran
        membre="nom-fictif"
        numero={8}
        total={9}
        cle="carte-fictive"
        videoId={VIDEO}
        noeuds={noeuds}
        faites={Array<boolean>(7).fill(true)}
        suivante={{ cle: null, href: '/formation' }}
        question={{
          questionKey: p.questionKey,
          enonceVu: empreinteEnonce(p.enonce),
          indice: p.indice,
        }}
        moment={moment}
      />,
    );
  };

  it('la carte 8 dessine son moment entier en tete, au-dessus du numero et du titre : une image qui dit son idee, son fond et ses cinq calques dans les deux themes', () => {
    const { container, getByRole } = ecran(MOMENT);
    const m = getByRole('img', { name: COPY['moment.carte-8'] });
    expect(m.getAttribute('data-moment')).toBe('carte-8');
    expect(container.querySelector('.fx-carte-tete > .fx-moment')).toBe(m);
    // The plate's class is gone from the code, so its absence could not fail any more ; the order of the
    // head says it instead: the plan line, the moment, then the number and the title.
    const tete = container.querySelector('.fx-carte-tete')!;
    expect(tete.firstElementChild!.className).toBe('fx-carte-segments');
    expect(tete.children[1]).toBe(m);
    expect(
      [...tete.children].slice(2, 4).map((e) => `${e.tagName.toLowerCase()}.${e.className}`),
    ).toEqual(['p.fx-carte-numero', 'h1.fx-carte-titre']);
    // No plate anywhere.
    expect(container.querySelector('.fx-carte-plaque')).toBeNull();
    const imgs = [...m.querySelectorAll('img')];
    expect(imgs.map((i) => i.getAttribute('data-partie'))).toEqual([
      null,
      null,
      '1',
      '1',
      '2',
      '2',
      '3',
      '3',
      '4',
      '4',
      '5',
      '5',
    ]);
    expect(imgs.map((i) => i.getAttribute('src'))).toContain('/a/p5-sombre.webp');
    expect(imgs.every((i) => i.getAttribute('alt') === '')).toBe(true);
    // At the head of its card: fetched first.
    expect(imgs.every((i) => i.getAttribute('fetchpriority') === 'high')).toBe(true);
  });

  // Style A, « le filet de plan » (R1-SYNTHESE §2 B): the rail leaves the foot, where a long card hid it under the fold,
  // and opens the card as a thin plan line, the bead on the card's own segment. The number under it says the same in
  // words, so the line is hidden from a reader (said once, never twice in a row).
  it('le filet ouvre la carte : un segment par carte, franchies, courante, a venir, la perle sur la sienne ; muet pour un lecteur', () => {
    const { container } = ecran(null);
    expect(container.querySelector('.fx-carte-pied > .fx-carte-segments')).toBeNull();
    const tete = container.querySelector('.fx-carte-tete')!;
    const filet = tete.firstElementChild!;
    expect(filet.className).toBe('fx-carte-segments');
    expect(filet.getAttribute('aria-hidden')).toBe('true');
    expect(filet.hasAttribute('role')).toBe(false);
    expect([...filet.children].map((s) => s.getAttribute('data-etat'))).toEqual([
      ...Array<string>(7).fill('franchie'),
      'courante',
      'a-venir',
    ]);
    // the bead: on this card's segment only (card 8), whatever its state
    expect([...filet.children].map((s) => s.hasAttribute('data-ici'))).toEqual([
      ...Array<boolean>(7).fill(false),
      true,
      false,
    ]);
  });

  // One way to say which cards are done: `faites`, given by every caller (the page, the tests, the capture judge) ; the
  // count by rank (`franchies`) that stood in for it when absent is gone.
  it('une seule facon de dire les cartes faites : faites, obligatoire, aucun ecran ni appelant ne passe plus un compte par rang', () => {
    const lire = (...p: string[]) => readFileSync(path.join(import.meta.dirname, ...p), 'utf8');
    for (const texte of [
      lire('carte-lecon.tsx'),
      lire('carte-ecran.tsx'),
      lire('juger-captures.ts'),
      lire('..', '..', '..', 'app', '(pedagogie)', 'formation', '[module]', '[carte]', 'page.tsx'),
    ]) {
      expect(texte).not.toMatch(/\bfranchies\b/);
    }
    expect(lire('carte-lecon.tsx')).toMatch(/^\s+faites: readonly boolean\[\];$/m);
    expect(lire('carte-ecran.tsx')).toMatch(/^\s+readonly faites: readonly boolean\[\];$/m);
  });

  // The line says what he has done, not where he stands: read by rank, a member who had done the nine cards and opened
  // card 4 again saw cards 5 to 9 « to come » (measured in the real app). Each segment follows its own card ; the
  // bead marks the open one ; on a first pass nothing changes (the cards before are done, the others are not).
  it('relue apres les neuf cartes, la carte 4 montre ses neuf segments faits, la perle sur la sienne ; au premier passage rien ne change', () => {
    const noeuds = lireCarte(bloc('id=production-fictive', 'Une consigne fictive de production.'));
    const p = productionDeLaCarte(MODULE, noeuds)!;
    const filet = (faites: readonly boolean[], envoyee: boolean) => {
      const { container, unmount } = render(
        <CarteEcran
          membre="nom-fictif"
          numero={4}
          total={9}
          cle="carte-fictive"
          videoId={VIDEO}
          noeuds={noeuds}
          faites={faites}
          suivante={{ cle: null, href: '/formation' }}
          question={{
            questionKey: p.questionKey,
            enonceVu: empreinteEnonce(p.enonce),
            indice: p.indice,
          }}
          {...(envoyee ? { etatQuestion: 'envoyee' as const } : {})}
          moment={null}
        />,
      );
      const s = [...container.querySelector('.fx-carte-tete > .fx-carte-segments')!.children];
      const lu = {
        etats: s.map((x) => x.getAttribute('data-etat')),
        ici: s.map((x) => x.hasAttribute('data-ici')),
      };
      unmount();
      return lu;
    };
    const fini = filet(Array<boolean>(9).fill(true), true);
    expect(fini.etats).toEqual(Array<string>(9).fill('franchie'));
    expect(fini.ici).toEqual([false, false, false, true, false, false, false, false, false]);
    const premier = filet([true, true, true, ...Array<boolean>(6).fill(false)], false);
    expect(premier.etats).toEqual([
      'franchie',
      'franchie',
      'franchie',
      'courante',
      ...Array<string>(5).fill('a-venir'),
    ]);
    expect(premier.ici).toEqual(fini.ici);
  });

  // The neutral plate was an empty grey box over 8 cards of 9, about 160 px of the
  // first phone screen. Nothing replaces it: the number and the title open the card.
  it('sans moment (les autres cartes, ou un moment que l index ne tient pas entier) : aucune plaque ; sous le filet, le numero et le titre', () => {
    const { container } = ecran(null);
    expect(container.querySelector('.fx-moment')).toBeNull();
    const tete = container.querySelector('.fx-carte-tete')!;
    expect(
      [...tete.children].slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${e.className}`),
    ).toEqual(['div.fx-carte-segments', 'p.fx-carte-numero', 'h1.fx-carte-titre']);
    expect(tete.children[1]!.textContent).toBe(
      COPY['carte.numero'].replace('{n}', '8').replace('{total}', '9'),
    );
    expect(container.querySelector('.fx-carte-plaque')).toBeNull();
  });
});

// Nothing a member does is lost. Before, the simulator and the twenty futures kept nothing, and the
// four cases lived in the tab only. Each gesture is handed to the screen, which sends it to the journal of the member.
describe('un geste dans un exercice part vers le journal du membre', () => {
  const CASES = [
    'Decision fictive A, resultat fictif X : verdict fictif un.',
    'Decision fictive B, resultat fictif X : verdict fictif deux.',
    'Decision fictive A, resultat fictif Y : verdict fictif trois.',
    'Decision fictive B, resultat fictif Y : verdict fictif quatre.',
  ];
  const QUATRE = `::: schema id=quatre-cases\n${CASES.join('\n')}\n:::\n`;
  const SIMULATEUR = '::: simulateur id=simulateur-risque reglage=serie\n:::\n';
  const noeudsAvec = (blocs: string) =>
    lireCarte(`${blocs}\n${bloc('id=production-fictive', 'Une consigne.')}`);
  const lecon = (blocs: string, onGeste?: (geste: unknown) => void) => {
    const noeuds = noeudsAvec(blocs);
    return render(
      <CarteLecon
        numero={7}
        total={9}
        titre="Carte fictive"
        videoId={null}
        noeuds={noeuds}
        faites={[]}
        production={{ indice: noeuds.length - 1, cle: CLE }}
        onGeste={onGeste}
        envoyer={async () => ({ niveau: 'none' })}
      />,
    );
  };
  const cases = (c: HTMLElement) => c.querySelectorAll<HTMLButtonElement>('button.fx-cases-case');

  it('quatre cases : chaque rangement dit ou sont ses deux trades, avec les mots de la carte', () => {
    const onGeste = vi.fn();
    const { container } = lecon(QUATRE, onGeste);
    // The first row is the winning trade, the second the losing one ; the columns are the decisions of the block.
    act(() => cases(container)[0]!.click());
    expect(onGeste).toHaveBeenLastCalledWith({
      exercice: 'quatre-cases',
      gagnant: 'Decision fictive A',
      perdant: null,
      version: 1,
    });
    act(() => cases(container)[3]!.click());
    expect(onGeste).toHaveBeenLastCalledWith({
      exercice: 'quatre-cases',
      gagnant: 'Decision fictive A',
      perdant: 'Decision fictive B',
      version: 1,
    });
    // Taking a trade back is a gesture too.
    act(() => cases(container)[0]!.click());
    expect(onGeste).toHaveBeenLastCalledWith({
      exercice: 'quatre-cases',
      gagnant: null,
      perdant: 'Decision fictive B',
      version: 1,
    });
    expect(onGeste).toHaveBeenCalledTimes(3);
  });

  it('simulateur : « Jouer » dit son risque, sa prediction, le reglage de la carte et de quoi rejouer les memes trades', () => {
    const onGeste = vi.fn();
    const { container } = lecon(SIMULATEUR, onGeste);
    const formulaire = container.querySelector<HTMLFormElement>('form.fx-sim-reglages')!;
    // A risk the screen refuses sends nothing.
    fireEvent.submit(formulaire);
    expect(onGeste).not.toHaveBeenCalled();
    fireEvent.change(container.querySelector<HTMLInputElement>('input.fx-sim-champ')!, {
      target: { value: '2,5' },
    });
    fireEvent.submit(formulaire);
    expect(onGeste).toHaveBeenCalledTimes(1);
    const geste = onGeste.mock.calls[0]![0] as Record<string, unknown>;
    expect(geste).toEqual({
      exercice: 'simulateur-risque',
      reglage: 'serie',
      dimensionnement: 'fixe',
      risque: 2.5,
      graine: expect.any(Number),
      prediction: null,
      version: 1,
    });
    expect(Number.isInteger(geste['graine'])).toBe(true);
  });

  // The test above plays the setting that is also the screen's fallback, with no prediction, so a
  // screen that sent `serie` or `null` whatever the card says passed. Reduced motion: the run is whole at once, so
  // « Rejouer » is there.
  it('simulateur au reglage « double » : sa prediction, le changement de mise, « Rejouer » et un nouveau risque partent chacun une fois, avec leurs valeurs', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      const onGeste = vi.fn();
      const { container } = lecon(
        '::: simulateur id=simulateur-risque reglage=double\n:::\n',
        onGeste,
      );
      const formulaire = container.querySelector<HTMLFormElement>('form.fx-sim-reglages')!;
      const [risque, prediction] =
        container.querySelectorAll<HTMLInputElement>('input.fx-sim-champ');
      const dernier = () => onGeste.mock.lastCall![0] as Record<string, unknown>;
      fireEvent.change(risque!, { target: { value: '1' } });
      fireEvent.change(prediction!, { target: { value: '8' } });
      fireEvent.submit(formulaire);
      expect(onGeste).toHaveBeenCalledTimes(1);
      const premier = dernier();
      expect(premier).toEqual({
        exercice: 'simulateur-risque',
        reglage: 'double',
        dimensionnement: 'fixe',
        risque: 1,
        graine: expect.any(Number),
        prediction: 8,
        version: 1,
      });
      // The same run started again says nothing new (a held Enter repeats the send of the form): handed once.
      fireEvent.submit(formulaire);
      fireEvent.submit(formulaire);
      expect(onGeste).toHaveBeenCalledTimes(1);
      // The two cases where that rule could eat a gesture that says something new.
      // Another prediction on the very same run is a new gesture.
      fireEvent.change(prediction!, { target: { value: '9' } });
      fireEvent.submit(formulaire);
      expect(onGeste).toHaveBeenCalledTimes(2);
      const neuf = { ...premier, prediction: 9 };
      expect(dernier()).toEqual(neuf);
      // « Je double » on the same trades: the sizing changes, nothing else.
      const modes = container.querySelectorAll<HTMLInputElement>(
        '.fx-sim-modes input[type="radio"]',
      );
      fireEvent.click(modes[1]!);
      expect(onGeste).toHaveBeenCalledTimes(3);
      expect(dernier()).toEqual({ ...neuf, dimensionnement: 'double-apres-perte' });
      // Back to a run already handed, but not the last one handed: a gesture all the same.
      fireEvent.click(modes[0]!);
      expect(onGeste).toHaveBeenCalledTimes(4);
      expect(dernier()).toEqual(neuf);
      fireEvent.click(modes[1]!);
      expect(onGeste).toHaveBeenCalledTimes(5);
      // « Rejouer » draws other trades: a new seed, the rest as he left it.
      fireEvent.click(container.querySelector<HTMLButtonElement>('[data-rejouer] button')!);
      expect(onGeste).toHaveBeenCalledTimes(6);
      const rejoue = dernier();
      expect(rejoue).toEqual({
        ...neuf,
        dimensionnement: 'double-apres-perte',
        graine: expect.any(Number),
      });
      expect(rejoue['graine']).not.toBe(premier['graine']);
      // Another risk on these trades is a new run.
      fireEvent.change(risque!, { target: { value: '2' } });
      fireEvent.submit(formulaire);
      expect(dernier()).toEqual({ ...rejoue, risque: 2 });
      expect(onGeste).toHaveBeenCalledTimes(7);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // A held key was one run per repeat (« Rejouer » under reduced motion draws a new seed
  // each time ; a held arrow walks the two sizings), and the day's cap of the card is shared by its other exercises.
  it('simulateur : une touche tenue ne rejoue rien (Entree sur un bouton, fleche sur une mise) ; les fleches d un champ restent libres', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      const { container } = lecon(SIMULATEUR, vi.fn());
      const champ = container.querySelector<HTMLInputElement>('input.fx-sim-champ')!;
      fireEvent.change(champ, { target: { value: '1' } });
      fireEvent.submit(container.querySelector<HTMLFormElement>('form.fx-sim-reglages')!);
      const rejouer = container.querySelector<HTMLButtonElement>('[data-rejouer] button')!;
      const mise = container.querySelector<HTMLInputElement>('.fx-sim-modes input[type="radio"]')!;
      // `fireEvent` answers false when the default of the key was prevented.
      expect(fireEvent.keyDown(rejouer, { key: 'Enter', repeat: true })).toBe(false);
      expect(fireEvent.keyDown(mise, { key: 'ArrowRight', repeat: true })).toBe(false);
      expect(fireEvent.keyDown(mise, { key: 'ArrowDown', repeat: true })).toBe(false);
      expect(fireEvent.keyDown(mise, { key: 'ArrowLeft', repeat: true })).toBe(false);
      expect(fireEvent.keyDown(mise, { key: 'ArrowUp', repeat: true })).toBe(false);
      // A single press plays ; a held arrow still moves the caret of a field ; a held Space is left alone.
      expect(fireEvent.keyDown(rejouer, { key: 'Enter' })).toBe(true);
      expect(fireEvent.keyDown(mise, { key: 'ArrowRight' })).toBe(true);
      expect(fireEvent.keyDown(champ, { key: 'ArrowLeft', repeat: true })).toBe(true);
      expect(fireEvent.keyDown(rejouer, { key: ' ', repeat: true })).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // The guard was on the simulator alone ; a held Enter on a case filed and took back its
  // trade at each repeat, a row each, and the day's cap of the card. It sits on the surface every drawing shares.
  it('quatre cases : Entree tenue sur une case est annulee, elle ne range ni ne reprend rien de plus ; une pression simple passe', () => {
    const { container } = lecon(QUATRE, vi.fn());
    const premiere = cases(container)[0]!;
    expect(fireEvent.keyDown(premiere, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(premiere, { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(premiere, { key: ' ', repeat: true })).toBe(true);
  });

  it('sans rien pour l ecouter, un exercice se joue comme avant (le garde des dessins le rend ainsi)', () => {
    const { container } = lecon(QUATRE);
    // An error raised in a click handler never comes back to the caller of the click
    // (the window hears it), so `not.toThrow()` could not fail. The window is listened to instead.
    const erreurs: unknown[] = [];
    const ecouter = (e: ErrorEvent) => {
      erreurs.push(e.error ?? e.message);
      e.preventDefault();
    };
    window.addEventListener('error', ecouter);
    try {
      act(() => cases(container)[0]!.click());
    } finally {
      window.removeEventListener('error', ecouter);
    }
    expect(erreurs).toEqual([]);
    expect(container.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(1);
  });

  // The screen posts each gesture to its own door (sent as a server action, a gesture
  // made the next action of the page wait for its write, and died with the page).
  const ecranAvecCases = () => {
    const noeuds = noeudsAvec(QUATRE);
    const p = productionDeLaCarte(MODULE, noeuds)!;
    return render(
      <CarteEcran
        membre="nom-fictif"
        numero={7}
        total={9}
        cle="carte-fictive"
        videoId={null}
        noeuds={noeuds}
        faites={[]}
        suivante={{ cle: null, href: '/formation' }}
        question={{
          questionKey: p.questionKey,
          enonceVu: empreinteEnonce(p.enonce),
          indice: p.indice,
        }}
      />,
    );
  };
  const jsonServi = (corps: unknown, status = 200) =>
    new Response(JSON.stringify(corps), { status });
  /** The door as the screen calls it: every call, and the event each one carries. */
  const porte = (repondre: () => Promise<Response>) => {
    const appels = vi.fn<(adresse: string, init: RequestInit) => Promise<Response>>(repondre);
    vi.stubGlobal('fetch', appels);
    const evenement = (k: number) =>
      (
        JSON.parse(appels.mock.calls[k]![1].body as string) as {
          evenement: Record<string, unknown>;
        }
      ).evenement;
    return { appels, evenement };
  };
  afterEach(() => vi.unstubAllGlobals());

  it('l ecran poste le geste a sa porte, sous la cle de la carte, avec une cle d evenement neuve a chaque geste', async () => {
    const { appels, evenement } = porte(async () => jsonServi({ ok: true }));
    const { container } = ecranAvecCases();
    // The clock of the gesture is his journal's (only its form was judged): two gestures
    // at two instants, each kept at its own. Only `Date` is replaced, the timers of the wait stay real.
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-09-27T08:00:00.000Z'));
      act(() => cases(container)[0]!.click());
      vi.setSystemTime(new Date('2026-09-27T08:00:07.000Z'));
      act(() => cases(container)[3]!.click());
    } finally {
      vi.useRealTimers();
    }
    await waitFor(() => expect(appels).toHaveBeenCalledTimes(2));
    // The address is the route's own (one constant ; `lib/pedagogie/geste-route.test.ts` finds the route's file from
    // it) ; `keepalive` lets the request finish once he has left the page.
    expect(appels.mock.calls[0]![0]).toBe(ADRESSE_GESTE);
    expect(appels.mock.calls[0]![1]).toEqual({
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: expect.any(String),
    });
    expect(evenement(0)).toEqual({
      kind: 'exercice_joue',
      eventKey: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u,
      ),
      occurredAt: '2026-09-27T08:00:00.000Z',
      // The key the server looks the card up by (`cleCarte`), never a form written again here.
      unitKey: cleCarte(MODULE, 'carte-fictive'),
      payload: {
        exercice: 'quatre-cases',
        gagnant: 'Decision fictive A',
        perdant: null,
        version: 1,
      },
    });
    expect(evenement(1)['eventKey']).not.toBe(evenement(0)['eventKey']);
    expect(evenement(1)['occurredAt']).toBe('2026-09-27T08:00:07.000Z');
    // A gesture is never a server action of the page, and the answer of the card is not sent by an exercise.
    expect(jouerMock).not.toHaveBeenCalled();
    expect(deposerMock).not.toHaveBeenCalled();
  });

  // The exercise never waits for its send. Fake clock: the second try comes two seconds after the first.
  it.each([
    ['une requete qui n arrive pas', async () => Promise.reject(new Error('reseau fictif'))],
    ['un serveur en panne', async () => jsonServi({}, 503)],
    ['une base qui repond « unknown »', async () => jsonServi({ ok: false, error: 'unknown' })],
    ['une reponse illisible', async () => new Response('<html>', { status: 200 })],
  ])(
    '%s : le geste est retente une fois, deux secondes apres, sous la meme cle, et l exercice ne casse pas',
    async (_nom, repondre) => {
      vi.useFakeTimers();
      try {
        const { appels, evenement } = porte(repondre);
        const { container } = ecranAvecCases();
        act(() => cases(container)[0]!.click());
        // Two seconds, bounded on both sides (ten seconds passed): the window in which
        // leaving the page loses the second try is the one the screen's comment states.
        await act(() => vi.advanceTimersByTimeAsync(1_900));
        expect(appels).toHaveBeenCalledTimes(1);
        await act(() => vi.advanceTimersByTimeAsync(150));
        expect(appels).toHaveBeenCalledTimes(2);
        await act(() => vi.advanceTimersByTimeAsync(10_000));
        expect(appels).toHaveBeenCalledTimes(2);
        expect(evenement(1)).toEqual(evenement(0));
        expect(container.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(1);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it.each([
    ['le serveur l a garde', async () => jsonServi({ ok: true })],
    [
      'le serveur dit que la carte n est pas la sienne',
      async () => jsonServi({ ok: false, error: 'unknown_item' }),
    ],
    [
      'le serveur dit que l etape est fermee',
      async () => jsonServi({ ok: false, error: 'step_closed' }),
    ],
    ['la porte le refuse (autre origine)', async () => jsonServi({}, 403)],
    ['la formation est fermee pour lui', async () => jsonServi({}, 404)],
  ])('%s : le geste n est pas retente', async (_nom, repondre) => {
    vi.useFakeTimers();
    try {
      const { appels } = porte(repondre);
      const { container } = ecranAvecCases();
      act(() => cases(container)[0]!.click());
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(appels).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('le deroule d une reponse ecrite : des nombres, jamais un mot', () => {
  const champ = (envoyer: EnvoyerReponse) => (
    <BlocQuestionLibre id={CLE} consigne="Une consigne fictive." videoId={null} envoyer={envoyer} />
  );
  const nombresSeulement = (d: object | undefined) =>
    Object.values(d ?? {}).every(
      (x) => x === null || typeof x === 'number' || typeof x === 'boolean',
    );

  it('envoyer recoit le texte, aucun lien, et un deroule que le schema du serveur accepte', async () => {
    const envoyer = vi.fn<EnvoyerReponse>(async () => ({ niveau: 'none' }));
    const { container } = render(champ(envoyer));
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
    const [texte, lien, deroule] = envoyer.mock.calls[0]!;
    expect(texte).toBe('Une reponse fictive.');
    expect(lien).toBeUndefined();
    expect(DerouleEcritSchema.safeParse(deroule).success).toBe(true);
    expect(deroule).toMatchObject({
      v: 1,
      frappes: 1,
      effacements: 0,
      essais: 1,
      brouillonRepris: false,
    });
    expect(nombresSeulement(deroule)).toBe(true);
  });

  it('une saisie qui raccourcit compte un effacement et ses caracteres, jamais les mots retires', async () => {
    const envoyer = vi.fn<EnvoyerReponse>(async () => ({ niveau: 'none' }));
    const { container } = render(champ(envoyer));
    fireEvent.change(zone(container), { target: { value: 'Une reponse fictive.' } });
    ecrireEtEnvoyer(container, 'Une reponse');
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
    const deroule = envoyer.mock.calls[0]![2];
    expect(deroule).toMatchObject({ frappes: 2, effacements: 1, caracteresEffaces: 9 });
    expect(JSON.stringify(deroule)).not.toContain('fictive');
  });

  it('un brouillon repris et envoye sans frappe : le deroule le dit, sans temps d ecriture', async () => {
    window.sessionStorage.setItem(BROUILLON, 'Un brouillon fictif.');
    const envoyer = vi.fn<EnvoyerReponse>(async () => ({ niveau: 'none' }));
    const { container } = render(champ(envoyer));
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
    expect(envoyer.mock.calls[0]![0]).toBe('Un brouillon fictif.');
    expect(envoyer.mock.calls[0]![2]).toMatchObject({
      brouillonRepris: true,
      frappes: 0,
      avantPremiereFrappeMs: null,
      ecritureMs: null,
    });
  });

  it('un refus puis un nouvel essai : le second envoi porte deux essais', async () => {
    const envoyer = vi
      .fn<EnvoyerReponse>()
      .mockRejectedValueOnce(new ReponseNonEnregistree('none', 'unknown'))
      .mockResolvedValueOnce({ niveau: 'none' });
    const { container } = render(champ(envoyer));
    ecrireEtEnvoyer(container, 'Une reponse fictive.');
    await waitFor(() => expect(etat(container)).toBe('erreur'));
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(2));
    expect(envoyer.mock.calls[0]![2]).toMatchObject({ essais: 1 });
    expect(envoyer.mock.calls[1]![2]).toMatchObject({ essais: 2, frappes: 1 });
  });

  it('la page cachee compte une sortie, et l ecoute de visibilitychange est retiree au demontage', async () => {
    const ajoute = vi.spyOn(document, 'addEventListener');
    const retire = vi.spyOn(document, 'removeEventListener');
    let visibilite: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilite,
    });
    try {
      const envoyer = vi.fn<EnvoyerReponse>(async () => ({ niveau: 'none' }));
      const { container, unmount } = render(champ(envoyer));
      visibilite = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
      visibilite = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      ecrireEtEnvoyer(container, 'Une reponse fictive.');
      await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
      expect(envoyer.mock.calls[0]![2]).toMatchObject({ sorties: 1 });
      const ecoutes = ajoute.mock.calls
        .filter(([type]) => type === 'visibilitychange')
        .map(([, f]) => f);
      expect(ecoutes.length).toBeGreaterThan(0);
      unmount();
      for (const f of ecoutes) expect(retire).toHaveBeenCalledWith('visibilitychange', f);
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
      ajoute.mockRestore();
      retire.mockRestore();
    }
  });

  it('une page ouverte cachee (onglet en arriere-plan) : son temps cache compte des l affichage', async () => {
    let visibilite: DocumentVisibilityState = 'hidden';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilite,
    });
    try {
      const envoyer = vi.fn<EnvoyerReponse>(async () => ({ niveau: 'none' }));
      const { container } = render(champ(envoyer));
      visibilite = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      ecrireEtEnvoyer(container, 'Une reponse fictive.');
      await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
      // Hidden at the display, visible later: one exit, counted although no event said « hidden ».
      expect(envoyer.mock.calls[0]![2]).toMatchObject({ sorties: 1 });
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });
});

describe('la mesure de la lecture : chaque bloc rendu porte son rang', () => {
  afterEach(() => vi.unstubAllGlobals());
  const noeuds = () =>
    lireCarte(
      'Un premier texte fictif.\n\n' +
        bloc('id=prediction-fictive moment=pre', 'Une prediction fictive ?\nOui\nNon') +
        'Un second texte fictif.\n\n' +
        bloc('id=production-fictive', 'Une consigne fictive.') +
        bloc('id=miroir-fictif moment=apres', 'Un miroir fictif.'),
    );
  const ecran = (suivi?: 0 | 1 | 2) => {
    const n = noeuds();
    const p = productionDeLaCarte(MODULE, n)!;
    const vus: Element[] = [];
    const construits = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor() {
          construits();
        }
        observe(el: Element) {
          vus.push(el);
        }
        disconnect() {}
      },
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, status: 204 })),
    );
    const { container } = render(
      <CarteEcran
        membre="nom-fictif"
        numero={1}
        total={2}
        cle="carte-fictive"
        videoId={null}
        noeuds={n}
        faites={[]}
        suivante={{ cle: null, href: '/formation' }}
        question={{
          questionKey: p.questionKey,
          enonceVu: empreinteEnonce(p.enonce),
          indice: p.indice,
        }}
        {...(suivi === undefined ? {} : { suivi })}
      />,
    );
    return { corps: container.querySelector('.fx-carte-corps')!, n, vus, construits };
  };

  it('les blocs rendus, et eux seuls, portent leur rang dans l ordre ; le suivi les observe tous', () => {
    const { corps, n, vus, construits } = ecran(1);
    const blocs = [...corps.children];
    expect(blocs.length).toBeGreaterThan(1);
    // The moments not rendered on this screen (pre, apres) take no rank.
    expect(blocs.length).toBeLessThan(n.length);
    expect(blocs.map((b) => b.getAttribute('data-bloc'))).toEqual(
      blocs.map((_, i) => String(i + 1)),
    );
    expect(construits).toHaveBeenCalledTimes(1);
    expect(vus).toEqual(blocs);
  });

  it('sans suivi passe par la page : les blocs portent leur rang, mais aucun observateur', () => {
    const { corps, construits } = ecran();
    expect(corps.querySelectorAll(':scope > [data-bloc]').length).toBe(corps.children.length);
    expect(construits).not.toHaveBeenCalled();
  });
});

// Card 7 said what to do without a trade, and the app added another way right under it: two instructions, one question.
describe('sans trade, une seule consigne', () => {
  const EXEMPLE =
    '::: exercice etayage=exemple-travaille processus=bon issue=perte\nSituation fictive, quelle case ?\n:::\n\nRéponse : verdict fictif.\n';
  const ligne = (consigne: string) => {
    const noeuds = lireCarte(`${EXEMPLE}\n${bloc('id=production-fictive', consigne)}`);
    const { container } = render(
      <CarteLecon
        numero={7}
        total={9}
        titre="Carte fictive"
        videoId={null}
        noeuds={noeuds}
        faites={[]}
        production={{ indice: noeuds.length - 1, cle: CLE }}
        envoyer={async () => ({ niveau: 'none' })}
      />,
    );
    return container.querySelector('.fx-question-sans-trade')?.textContent ?? null;
  };

  it('la carte ne dit rien : la ligne de l app renvoie a l exemple', () => {
    expect(ligne('Ton dernier trade fictif : range-le.')).toBe(COPY['carte.question.sans-trade']);
  });

  it('la carte dit deja quoi faire : la ligne de l app se tait', () => {
    expect(ligne('Ton dernier trade. Pas encore de trade réel ? Prends une décision.')).toBeNull();
  });
});

// The first worked example of a card shows its answer, the next ones are his to answer: theirs waits for his gesture.
describe('la reponse du second exemple travaille attend un geste', () => {
  const exemple = (n: string) =>
    `::: exercice etayage=exemple-travaille processus=bon issue=perte\nSituation fictive ${n}, quelle case ?\n:::\n`;
  const carte = (corps: string) => {
    const noeuds = lireCarte(`${corps}\n${bloc('id=production-fictive', 'Une consigne.')}`);
    return (
      <CarteLecon
        numero={7}
        total={9}
        titre="Carte fictive"
        videoId={null}
        noeuds={noeuds}
        faites={[]}
        production={{ indice: noeuds.length - 1, cle: CLE }}
        envoyer={async () => ({ niveau: 'none' })}
      />
    );
  };
  const DEUX = `${exemple('un')}\nRéponse : verdict fictif un.\n\n${exemple('deux')}\nRéponse : verdict fictif deux.\n\nSuite fictive.\n`;
  const replis = (c: ParentNode) => [...c.querySelectorAll('.fx-carte-corps > details')];

  it('la premiere reponse est a l ecran, la seconde seule est repliee, sa situation et la suite restent', () => {
    const { container } = render(carte(DEUX));
    const [repli, ...autres] = replis(container) as HTMLDetailsElement[];
    expect(autres).toEqual([]);
    expect(repli!.open).toBe(false);
    expect(repli!.querySelector('summary')!.textContent).toBe(COPY['test.repli.reponse']);
    expect(repli!.querySelector('.fx-carte-texte')!.textContent).toContain('verdict fictif deux');
    const dehors = [...container.querySelectorAll('.fx-carte-corps > :not(details)')]
      .map((e) => e.textContent)
      .join(' ');
    for (const mot of ['fictive un', 'verdict fictif un', 'fictive deux', 'Suite fictive'])
      expect([mot, dehors.includes(mot)]).toEqual([mot, true]);
    expect(dehors).not.toContain('verdict fictif deux');
  });

  it('ouverte, son bouton le dit ; le geste n envoie rien', () => {
    const { container } = render(carte(DEUX));
    const repli = replis(container)[0] as HTMLDetailsElement;
    act(() => {
      repli.open = true;
      repli.dispatchEvent(new Event('toggle'));
    });
    expect(repli.querySelector('summary')!.textContent).toBe(COPY['test.repli.reponse-fermer']);
    expect(deposerMock).not.toHaveBeenCalled();
    expect(jouerMock).not.toHaveBeenCalled();
  });

  it('sans JavaScript : la reponse est dans la page servie, sous un repli natif ferme', async () => {
    const { renderToString } = await import('react-dom/server');
    const doc = new DOMParser().parseFromString(renderToString(carte(DEUX)), 'text/html');
    const [repli, ...autres] = replis(doc);
    expect(autres).toEqual([]);
    expect(repli!.hasAttribute('open')).toBe(false);
    expect(repli!.firstElementChild!.tagName).toBe('SUMMARY');
    expect(repli!.textContent).toContain('verdict fictif deux');
  });

  it('ce qui va plus loin est dans la page, ferme pour tous, sous un repli natif ; le tronc reste a l ecran', async () => {
    const corps = `Un tronc fictif.\n\n${bloc('', 'Une etude fictive.').replace('question-libre', 'approfondir')}\nLa suite fictive.\n`;
    const { container } = render(carte(corps));
    const [repli, ...autres] = replis(container) as HTMLDetailsElement[];
    expect(autres).toEqual([]);
    expect(repli!.open).toBe(false);
    expect(repli!.querySelector('summary')!.textContent).toBe(COPY['carte.repli.ouvrir']);
    expect(repli!.textContent).toContain('Une etude fictive.');
    const dehors = [...container.querySelectorAll('.fx-carte-corps > :not(details)')]
      .map((e) => e.textContent)
      .join(' ');
    expect(dehors).toContain('Un tronc fictif.');
    expect(dehors).toContain('La suite fictive.');
    expect(dehors).not.toContain('Une etude fictive.');
    const { renderToString } = await import('react-dom/server');
    const doc = new DOMParser().parseFromString(renderToString(carte(corps)), 'text/html');
    expect(replis(doc)[0]!.hasAttribute('open')).toBe(false);
    expect(replis(doc)[0]!.textContent).toContain('Une etude fictive.');
  });

  it('un repli qui cite des pages par leur adresse se nomme ainsi, jamais « Lire l explication »', () => {
    const nom = (texte: string) =>
      replis(
        render(carte(`Un tronc fictif.\n\n::: approfondir\n${texte}\n:::\n`)).container,
      )[0]!.querySelector('summary')!.textContent;
    expect(nom('Une societe fictive, aide.fictive-exemple.com/regles : une phrase lue.')).toBe(
      COPY['carte.repli.pages'],
    );
    expect(nom('Une etude fictive, sans adresse. Du repos (fr.) aussi.')).toBe(
      COPY['carte.repli.ouvrir'],
    );
    // Its source on the first line, the address right under it: a list of sources, whatever the ending of the address.
    const source = 'Une etude fictive, 2000, « Titre fictif ».\nAdresse : doi.fictif.org/10.1/x';
    expect(nom(`${source}\nElle ne dit rien du reste.`)).toBe(COPY['carte.repli.pages']);
    // An explanation first, its study after: still an explanation.
    expect(nom(`Une explication fictive.\n${source}`)).toBe(COPY['carte.repli.ouvrir']);
    expect(nom(`Une explication fictive.\n\n${source}`)).toBe(COPY['carte.repli.ouvrir']);
  });

  it('un pli entre le second exemple et sa reponse ne la laisse pas a l ecran', () => {
    const pli = '::: approfondir\nUne etude fictive.\n:::\n';
    const { container } = render(
      carte(
        `${exemple('un')}\nRéponse : verdict fictif un.\n\n${exemple('deux')}\n${pli}\nRéponse : verdict fictif deux.\n`,
      ),
    );
    const dehors = [...container.querySelectorAll('.fx-carte-corps > :not(details)')]
      .map((e) => e.textContent)
      .join(' ');
    expect(dehors).toContain('verdict fictif un');
    expect(dehors).not.toContain('verdict fictif deux');
    expect(replis(container).map((r) => r.textContent!.includes('verdict fictif deux'))).toEqual([
      false,
      true,
    ]);
  });

  it('une minute citee dans un pli seulement n est jamais le debut du chapitre', () => {
    const V = '900000001';
    const noeuds = lireCarte(
      `Un tronc fictif [${V} 05:00].\n\n::: approfondir\nUne etude fictive [${V} 01:00].\n:::\n\n${bloc('id=production-fictive', 'Une consigne.')}`,
    );
    const onRevoir = vi.fn();
    const { container } = render(
      <CarteLecon
        numero={7}
        total={9}
        titre="Carte fictive"
        videoId={V}
        noeuds={noeuds}
        faites={[]}
        production={{ indice: noeuds.length - 1, cle: CLE }}
        envoyer={async () => ({ niveau: 'none' })}
        onRevoir={onRevoir}
      />,
    );
    fireEvent.click(container.querySelector('.fx-carte-revoir')!);
    expect(onRevoir).toHaveBeenCalledWith(V, 300);
  });

  it('un seul exemple : sa reponse reste a l ecran', () => {
    const { container } = render(carte(`${exemple('un')}\nRéponse : verdict fictif un.\n`));
    expect(replis(container)).toEqual([]);
    expect(container.textContent).toContain('verdict fictif un');
  });

  it('sous le second exemple, un texte qui n est pas sa reponse reste a l ecran', () => {
    const { container } = render(
      carte(
        `${exemple('un')}\nRéponse : verdict fictif un.\n\n${exemple('deux')}\nTexte fictif.\n`,
      ),
    );
    expect(replis(container)).toEqual([]);
  });

  it('un paragraphe Reponse loin de tout exemple reste a l ecran', () => {
    const { container } = render(
      carte(
        `${exemple('un')}\nRéponse : verdict fictif un.\n\nTexte fictif.\n\nRéponse : un paragraphe fictif.\n`,
      ),
    );
    expect(replis(container)).toEqual([]);
  });
});
