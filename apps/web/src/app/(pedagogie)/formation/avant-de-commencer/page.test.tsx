// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Article 82: the screen « Avant de commencer », seen once by a member who has never chosen
 * the tracking of his reading. Its order and its words (imported from `copy.ts`), the attributes the test of the real
 * browser reads, its two buttons of one class and one weight, its gate and the way out of a member who has already
 * chosen. The base, the gate, the action are replaced ; where he stands and the index of the covers stay mocked
 * as spies only, so a page that read them again (the cover of before style A) would turn a test red.
 */
const h = vi.hoisted(() => {
  const couverture = (nom: string) => ({
    fond: { clair: `/fictif/${nom}-clair.webp`, sombre: `/fictif/${nom}-sombre.webp` },
    calques: [],
  });
  return {
    acces: vi.fn(async () => ({ userId: 'usr_fictif_avant' })),
    textes: vi.fn(async () => ({ ouvert: true, ouverteLe: null as Date | null })),
    choix: vi.fn(async (_userId: string) => ({ revisionsArretees: false, suiviRefuse: true })),
    deja: vi.fn(async (_userId: string) => false),
    choisir: vi.fn(async (_liaison: unknown) => {}),
    redirect: vi.fn((_adresse: string) => {
      throw new Error('NEXT_REDIRECT');
    }),
    lire: vi.fn(async (_userId: string) => ({ journal: [] as unknown[] })),
    ou: vi.fn((_lu: unknown, _maintenant: Date) => ({ module: null as string | null })),
    couvertures: vi.fn(async (_ou: unknown) => ({
      modules: {
        'independance-education': couverture('m1'),
        'parametres-tradingview': couverture('m2'),
      } as Record<string, unknown>,
      videos: {},
    })),
    reporter: vi.fn(),
  };
});
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: h.acces,
  lireTextesLegaux: h.textes,
}));
vi.mock('@/lib/pedagogie/changer-preference', () => ({
  lireChoix: h.choix,
  suiviDejaChoisi: h.deja,
}));
vi.mock('@/lib/pedagogie/faits', () => ({ lireOuEnEst: h.lire, ouEnEst: h.ou }));
vi.mock('@/lib/pedagogie/illustrations', () => ({ lireCouvertures: h.couvertures }));
vi.mock('next/navigation', () => ({ redirect: h.redirect }));
vi.mock('@/app/(pedagogie)/formation/avant-de-commencer/actions', () => ({
  choisirSuiviAction: h.choisir,
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ refuserAdaptationAction: vi.fn() }));
vi.mock('@/lib/observability', () => ({ reportError: h.reporter }));

import { COPY } from '@/lib/pedagogie/copy';
import { MOTS_DU_SUIVI } from '@/lib/pedagogie/mots-du-suivi';

import PageAvantDeCommencer from './page';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function rendre() {
  return render(<div data-formation="">{await PageAvantDeCommencer()}</div>);
}

/** True when `a` comes before `b` in the document. */
const avant = (a: Node, b: Node) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

/** The two views: who reads and his reviews, then the tracking, opened by its address. */
const vues = (c: ParentNode) => {
  const [une, deux] = c.querySelectorAll<HTMLElement>('.fx-ligne-vue');
  return [une!, deux!] as const;
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

/**
 * The words rendered under `racine`, text node by text node in the order of the document,
 * walked against the keys of a version of the words, in their order: the keys each word matched, and the words no key
 * further down the list holds (a word on the screen that its version does not name, or names out of order).
 */
function motsSousLaVersion(racine: Element, cles: readonly string[]) {
  const copie = COPY as Readonly<Record<string, string>>;
  const lus: string[] = [];
  const hors: string[] = [];
  const marche = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  let i = 0;
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const mot = n.textContent ?? '';
    if (!mot.trim()) continue;
    const j = cles.findIndex((c, k) => k >= i && copie[c] === mot);
    if (j < 0) hors.push(mot);
    else {
      lus.push(cles[j]!);
      i = j + 1;
    }
  }
  return { lus, hors };
}

describe('Avant de commencer : ce que l ecran porte', () => {
  it('dans l ordre : qui lit et ses revisions, puis le suivi, ses deux boutons, changer d avis, le lien', async () => {
    const { container } = await rendre();
    const [une, deux] = vues(container);
    const suite = [
      within(une).getByText(COPY['avant-de-commencer.surtitre']),
      within(une).getByRole('heading', { level: 1, name: COPY['avant-de-commencer.titre'] }),
      within(une).getByText(COPY['qui-lit.phrase']),
      within(une).getByRole('heading', {
        level: 2,
        name: COPY['avant-de-commencer.revisions.titre'],
      }),
      une.querySelector('.fx-choix-ligne p')!,
      within(une).getByRole('link', { name: COPY['etape.continuer'] }),
      within(deux).getByRole('heading', { level: 2, name: COPY['avant-de-commencer.suivi.titre'] }),
      // Read by its place: it carries a no-break space, which the matcher of getByText would not equal.
      deux.querySelector('.fx-ligne-dit')!,
      deux.querySelector('button[data-choix-suivi="accepter"]')!,
      deux.querySelector('button[data-choix-suivi="refuser"]')!,
      deux.querySelector('.fx-avant-note')!,
      within(deux).getByRole('link', { name: COPY['ouverture.avant.garde-lien'] }),
    ];
    for (let i = 1; i < suite.length - 1; i++) expect(avant(suite[i - 1]!, suite[i]!)).toBe(true);
    expect(suite[4]!.textContent).toBe(COPY['choix.revisions.actives']);
    expect(suite[7]!.textContent).toBe(COPY['avant-de-commencer.suivi.texte']);
    expect(suite[10]!.textContent).toContain(COPY['avant-de-commencer.changer']);
    expect(suite.at(-1)!.getAttribute('href')).toBe('/legal/privacy#formation');
  });

  it('les deux boutons ne sont que dans la seconde vue : il a croise chaque mot avant de choisir', async () => {
    const { container } = await rendre();
    const [une, deux] = vues(container);
    expect(une.querySelector('[data-choix-suivi]')).toBeNull();
    expect(deux.querySelectorAll('[data-choix-suivi]')).toHaveLength(2);
    // The way there is a link of the page, so it needs no script ; the way back leads to the first title.
    const vers = within(une).getByRole('link', { name: COPY['etape.continuer'] });
    expect(vers.getAttribute('href')).toBe(`#${deux.id}`);
    expect(deux.getAttribute('tabindex')).toBe('-1');
    const retour = within(deux).getByRole('link', { name: COPY['avant-de-commencer.titre'] });
    expect(une.querySelector(retour.getAttribute('href')!)!.tagName).toBe('H1');
  });

  it('chaque mot de l ecran, image comprise, est sous la version des mots de l accord et dans l ordre de chaque vue, hors le chemin et le risque', async () => {
    // What only moves within the screen, and the risk statement of every screen: neither is a word he agrees to.
    const HORS = [COPY['entree.surtitre'], COPY['etape.continuer']];
    for (const revisionsArretees of [false, true]) {
      h.choix.mockResolvedValueOnce({ revisionsArretees, suiviRefuse: true });
      const { container } = await rendre();
      for (const e of container.querySelectorAll('.fx-ligne-risque')) e.remove();
      const cles = MOTS_DU_SUIVI['avant-de-commencer'].cles;
      const [une, deux] = vues(container);
      // Beside the two views the line holds no word at all: a name laid on the image would be one more he reads there.
      const ligne = container.querySelector('.fx-ligne')!;
      const aCote = [...ligne.children].filter((e) => e !== une && e !== deux);
      expect(aCote.length).toBeGreaterThan(0);
      for (const e of aCote) expect(e.textContent).toBe('');
      const premiere = motsSousLaVersion(une, cles);
      expect(premiere.hors, `revisions arretees : ${revisionsArretees}`).toEqual(HORS);
      // The version ranges his reviews after the tracking, the screen shows them before it, so that every word is met before
      // the buttons: the order is held inside each view, whole, never a word more nor one moved.
      expect(premiere.lus).toEqual([
        'avant-de-commencer.surtitre',
        'avant-de-commencer.titre',
        'qui-lit.phrase',
        'avant-de-commencer.revisions.titre',
        ...(revisionsArretees
          ? ['choix.revisions.arretees', 'choix.revisions.reprendre']
          : [
              'choix.revisions.actives',
              'choix.revisions.arreter',
              'choix.revisions.confirmer',
              'choix.revisions.oui',
              'choix.revisions.non',
            ]),
      ]);
      // The second view, from its title on: the words he chooses under, in the order of the version.
      const seconde = motsSousLaVersion(deux.querySelector('.fx-ligne-mots')!, cles);
      expect(seconde.hors).toEqual([]);
      expect(seconde.lus).toEqual([
        'avant-de-commencer.surtitre',
        'avant-de-commencer.suivi.titre',
        'avant-de-commencer.suivi.texte',
        'avant-de-commencer.accepter',
        'avant-de-commencer.refuser',
        'avant-de-commencer.changer',
        'ouverture.avant.garde-lien',
      ]);
      cleanup();
    }
  });

  it('avant toute reponse : la phrase qui lit est au-dessus des deux boutons, la ligne des revisions est la, rien n est parti', async () => {
    const { container } = await rendre();
    const accepter = container.querySelector('button[data-choix-suivi="accepter"]')!;
    expect(h.choisir).not.toHaveBeenCalled();
    expect(container.querySelectorAll('[data-qui-lit]')).toHaveLength(1);
    expect(avant(container.querySelector('[data-qui-lit]')!, accepter)).toBe(true);
    expect(screen.getByRole('button', { name: COPY['choix.revisions.arreter'] })).toBeTruthy();
  });

  it('le contrat de page : son h1, les deux boutons dans le meme choix-suivi, le risque dans les deux vues', async () => {
    const { container } = await rendre();
    expect(container.querySelector('[data-formation] h1')!.textContent).toBe(
      'Ton suivi, tes choix',
    );
    const accepter = container.querySelector('button[data-choix-suivi="accepter"]')!;
    const refuser = container.querySelector('button[data-choix-suivi="refuser"]')!;
    expect(accepter.textContent).toBe('Accepter et commencer');
    expect(refuser.textContent).toBe('Refuser et commencer');
    const slot = accepter.closest('[data-slot="choix-suivi"]');
    expect(slot).not.toBeNull();
    expect(refuser.closest('[data-slot="choix-suivi"]')).toBe(slot);
    for (const v of vues(container)) {
      const risque = v.querySelector('.fx-ligne-risque')!;
      const feuille = document.getElementById(risque.getAttribute('popovertarget')!)!;
      expect(feuille.textContent).toContain(COPY['entree.risque.texte']);
      expect(feuille.textContent).toContain(COPY['entree.risque.date']);
    }
  });

  it('les deux boutons : la meme classe et le meme poids, aucun mis en avant (un consentement : refuser aussi simple qu accepter)', async () => {
    const { container } = await rendre();
    const [accepter, refuser] = [
      container.querySelector('button[data-choix-suivi="accepter"]')!,
      container.querySelector('button[data-choix-suivi="refuser"]')!,
    ];
    expect(accepter.className).toBe('fx-btn');
    expect(refuser.className).toBe(accepter.className);
    expect(container.querySelectorAll('[data-slot="choix-suivi"] .fx-btn-calme')).toHaveLength(0);
    // jsdom applies no sheet: the weight is read in the sheet. One rule dresses the slot, so both ; no rule may name one
    // choice alone (a refuse left filled, or calmed alone).
    const feuille = readFileSync(
      path.join(import.meta.dirname, '..', '..', 'formation-ligne.css'),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//g, '');
    const leurs = feuille.match(/[^{}]*\[data-slot='choix-suivi'\][^{}]*\{/g)!;
    expect(leurs.length).toBeGreaterThan(2);
    for (const r of leurs) expect(r).not.toMatch(/nth|first|last|:only/);
    expect(feuille).toMatch(/grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    expect(feuille).not.toMatch(/data-choix-suivi/);
  });

  it('chaque bouton envoie son choix, avec deux cles neuves du serveur et la version des mots affiches', async () => {
    const { container } = await rendre();
    fireEvent.click(container.querySelector('button[data-choix-suivi="accepter"]')!);
    await waitFor(() => expect(h.choisir).toHaveBeenCalledTimes(1));
    fireEvent.click(container.querySelector('button[data-choix-suivi="refuser"]')!);
    await waitFor(() => expect(h.choisir).toHaveBeenCalledTimes(2));
    const [a, r] = h.choisir.mock.calls.map(
      (c) => c[0] as { choix: string; cleChoix: string; cleEntree: string; mots: string },
    );
    expect(a!.choix).toBe('accepter');
    expect(r!.choix).toBe('refuser');
    for (const l of [a!, r!]) {
      expect(l.cleChoix).toMatch(UUID);
      expect(l.cleEntree).toMatch(UUID);
      expect(l.cleChoix).not.toBe(l.cleEntree);
      expect(l.mots).toBe(MOTS_DU_SUIVI['avant-de-commencer'].version);
    }
    expect(a!.cleChoix).not.toBe(r!.cleChoix);
  });

  it('textes legaux fermes ou illisibles : l ecran reste, sans le lien', async () => {
    h.textes.mockRejectedValueOnce(new Error('base fictive'));
    await rendre();
    expect(screen.queryByRole('link', { name: COPY['ouverture.avant.garde-lien'] })).toBeNull();
    expect(screen.getByText(COPY['avant-de-commencer.changer'])).toBeTruthy();
  });
});

describe('Avant de commencer : qui le voit', () => {
  it('la garde d acces : sans compte, rien n est lu', async () => {
    h.acces.mockRejectedValueOnce(new Error('NEXT_REDIRECT'));
    await expect(PageAvantDeCommencer()).rejects.toThrow('NEXT_REDIRECT');
    expect(h.choix).not.toHaveBeenCalled();
    expect(h.deja).not.toHaveBeenCalled();
    expect(h.lire).not.toHaveBeenCalled();
    expect(h.couvertures).not.toHaveBeenCalled();
  });

  it('un membre qui a deja choisi le suivi est renvoye vers /formation', async () => {
    h.deja.mockResolvedValueOnce(true);
    await expect(PageAvantDeCommencer()).rejects.toThrow('NEXT_REDIRECT');
    expect(h.redirect).toHaveBeenCalledWith('/formation');
    expect(h.deja).toHaveBeenCalledWith('usr_fictif_avant');
  });

  it('un membre qui n a jamais choisi voit l ecran, sans renvoi', async () => {
    await rendre();
    expect(h.redirect).not.toHaveBeenCalled();
    expect(h.deja).toHaveBeenCalledWith('usr_fictif_avant');
  });
});

describe('Avant de commencer : la ligne', () => {
  it('une seule toile, cachee aux lecteurs d ecran, aucun nom pose dessus ; ni image, ni couverture ni progression lue', async () => {
    const { container } = await rendre();
    expect(container.querySelectorAll('canvas')).toHaveLength(1);
    expect(container.querySelector('canvas')!.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.fx-ligne-noms')).toBeNull();
    expect(container.querySelectorAll('img, .fx-plaque')).toHaveLength(0);
    expect(h.couvertures).not.toHaveBeenCalled();
    expect(h.lire).not.toHaveBeenCalled();
    expect(h.reporter).not.toHaveBeenCalled();
  });
});
