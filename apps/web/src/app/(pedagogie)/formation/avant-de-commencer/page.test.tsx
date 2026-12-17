// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { reglesDe } from '@/test/feuille';

/**
 * Article 82: the screen « Avant de commencer », seen once by a member who has never chosen
 * the tracking of his reading. Its order and its words (imported from `copy.ts`), the attributes the test of the real
 * browser reads, its two buttons of one class and one weight, its gate and the way out of a member who has already
 * chosen. Then the plate that travels, on top, its one boundary, the living light of style A it carries, and its bounds
 * in the sheet. The base, the gate, the action are replaced ; where he stands and the index of the covers stay mocked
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
// Not in the tests' React (plaques.tsx falls back without it): a stand-in that shows its props, so the boundary is seen.
vi.mock('react', async (reel) => {
  const r = await reel<typeof import('react')>();
  const ViewTransition = (p: {
    name?: string;
    share?: string;
    default?: string;
    children?: import('react').ReactNode;
  }) =>
    r.createElement(
      'div',
      { 'data-voyage': p.name, 'data-share': p.share, 'data-default': p.default },
      p.children,
    );
  return { ...r, ViewTransition };
});
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: h.acces,
  lireTextesLegaux: h.textes,
}));
vi.mock('@/lib/pedagogie/changer-preference', () => ({
  lireChoix: h.choix,
  suiviDejaChoisi: h.deja,
}));
// The canvas as the real one renders it, its settings written out so a test reads what the plate asked for ; like the
// real one, it keeps the settings of its first render.
vi.mock('@/components/pedagogie/lumiere-vivante', async () => {
  const { createElement, useState } = await import('react');
  return {
    LumiereVivante: ({
      reglages,
      className,
      voyage,
    }: {
      reglages?: object;
      className?: string;
      voyage?: string;
    }) => {
      const [premiers] = useState(() => reglages ?? {});
      return createElement('canvas', {
        className: className ? `fx-lumiere ${className}` : 'fx-lumiere',
        'aria-hidden': 'true',
        'data-reglages': JSON.stringify(premiers),
        'data-recoit': voyage,
      });
    },
  };
});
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

/** The sources of the images of the plate, in their order. */
const imagesDeLaPlaque = (c: HTMLElement) =>
  [...c.querySelectorAll('section.fx-avant .fx-plaque img')].map((i) => i.getAttribute('src'));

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
  it('dans l ordre : surtitre, titre, qui lit, carte du suivi et ses deux boutons, carte des revisions, changer d avis, le lien', async () => {
    const { container } = await rendre();
    const suite = [
      screen.getByText(COPY['avant-de-commencer.surtitre']),
      screen.getByRole('heading', { level: 1, name: COPY['avant-de-commencer.titre'] }),
      screen.getByText(COPY['qui-lit.phrase']),
      screen.getByRole('heading', { level: 2, name: COPY['avant-de-commencer.suivi.titre'] }),
      // Read by their text node: these two carry a no-break space, which the matcher of getByText would not equal.
      container.querySelector('section[aria-labelledby="avant-suivi"] > p')!,
      container.querySelector('button[data-choix-suivi="accepter"]')!,
      container.querySelector('button[data-choix-suivi="refuser"]')!,
      screen.getByRole('heading', { level: 2, name: COPY['avant-de-commencer.revisions.titre'] }),
      container.querySelector('.fx-avant-carte .fx-choix-ligne p')!,
      screen.getByText(COPY['avant-de-commencer.changer']),
      screen.getByRole('link', { name: COPY['ouverture.avant.garde-lien'] }),
    ];
    for (let i = 1; i < suite.length; i++) expect(avant(suite[i - 1]!, suite[i]!)).toBe(true);
    expect(suite[8]!.textContent).toBe(COPY['choix.revisions.actives']);
    expect(suite[4]!.textContent).toBe(COPY['avant-de-commencer.suivi.texte']);
    expect(suite.at(-1)!.getAttribute('href')).toBe('/legal/privacy#formation');
  });

  it('chaque mot de l ecran, revisions actives ou arretees, est sous la version des mots de l accord, dans l ordre de l ecran', async () => {
    for (const revisionsArretees of [false, true]) {
      h.choix.mockResolvedValueOnce({ revisionsArretees, suiviRefuse: true });
      const { container } = await rendre();
      const { lus, hors } = motsSousLaVersion(
        container.querySelector('section.fx-avant')!,
        MOTS_DU_SUIVI['avant-de-commencer'].cles,
      );
      expect(hors, `revisions arretees : ${revisionsArretees}`).toEqual([]);
      expect(lus).toEqual(expect.arrayContaining(['qui-lit.phrase', 'ouverture.avant.garde-lien']));
      const revisions = revisionsArretees ? 'choix.revisions.arretees' : 'choix.revisions.actives';
      expect(lus).toContain(revisions);
      cleanup();
    }
  });

  it('avant toute reponse : la phrase qui lit est au-dessus des deux boutons, la ligne des revisions et le lien sont la', async () => {
    const { container } = await rendre();
    const accepter = container.querySelector('button[data-choix-suivi="accepter"]')!;
    expect(h.choisir).not.toHaveBeenCalled();
    expect(container.querySelectorAll('p.fx-qui-lit')).toHaveLength(1);
    expect(avant(container.querySelector('p.fx-qui-lit')!, accepter)).toBe(true);
    expect(screen.getByRole('button', { name: COPY['choix.revisions.arreter'] })).toBeTruthy();
  });

  it('le contrat de page : section.fx-avant dans [data-formation], son h1, les deux boutons dans le meme choix-suivi', async () => {
    const { container } = await rendre();
    const section = container.querySelector('[data-formation] section.fx-avant')!;
    expect(section.querySelector('h1')!.textContent).toBe('Ton suivi, tes choix');
    const accepter = section.querySelector('button[data-choix-suivi="accepter"]')!;
    const refuser = section.querySelector('button[data-choix-suivi="refuser"]')!;
    expect(accepter.textContent).toBe('Accepter et commencer');
    expect(refuser.textContent).toBe('Refuser et commencer');
    const slot = accepter.closest('[data-slot="choix-suivi"]');
    expect(slot).not.toBeNull();
    expect(refuser.closest('[data-slot="choix-suivi"]')).toBe(slot);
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
    // jsdom applies no sheet: the weight is read in the sheet. Style A calms BOTH by one rule on their slot, the very
    // declarations of `.fx-btn-calme`, and no rule may name one choice alone (a refuse left filled or calmed alone).
    const feuille = readFileSync(
      path.join(import.meta.dirname, '..', '..', 'formation.css'),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(feuille).toMatch(
      /\[data-formation\] \.fx-avant \[data-slot='choix-suivi'\] \.fx-btn \{\s*background: transparent;\s*color: inherit;\s*box-shadow: inset 0 0 0 1px currentColor;\s*\}/,
    );
    expect(feuille).not.toMatch(/data-choix-suivi/);
  });

  it('en couleurs forcees, la plaque vivante disparait entiere, jamais une boite vide au-dessus du surtitre', () => {
    const feuille = readFileSync(
      path.join(import.meta.dirname, '..', '..', 'formation.css'),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//g, '');
    const forcees = [...feuille.matchAll(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g)]
      .map((m) => m[1]!)
      .join('\n');
    expect(forcees).toMatch(
      /\[data-formation\] \.fx-avant > \.fx-plaque\.fx-plaque-vivante \{\s*display: none;\s*\}/,
    );
  });

  it('chaque bouton envoie son choix, avec deux cles neuves du serveur', async () => {
    const { container } = await rendre();
    fireEvent.click(container.querySelector('button[data-choix-suivi="accepter"]')!);
    await waitFor(() => expect(h.choisir).toHaveBeenCalledTimes(1));
    fireEvent.click(container.querySelector('button[data-choix-suivi="refuser"]')!);
    await waitFor(() => expect(h.choisir).toHaveBeenCalledTimes(2));
    const [a, r] = h.choisir.mock.calls.map(
      (c) => c[0] as { choix: string; cleChoix: string; cleEntree: string },
    );
    expect(a!.choix).toBe('accepter');
    expect(r!.choix).toBe('refuser');
    for (const l of [a!, r!]) {
      expect(l.cleChoix).toMatch(UUID);
      expect(l.cleEntree).toMatch(UUID);
      expect(l.cleChoix).not.toBe(l.cleEntree);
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

describe('Avant de commencer : la plaque qui voyage', () => {
  it('la plaque qui voyage est la : un seul .fx-plaque, enfant direct de la frontiere name=plaque share=morph default=none, avant le surtitre, sans texte', async () => {
    const { container } = await rendre();
    const section = container.querySelector('section.fx-avant')!;
    const plaques = section.querySelectorAll('.fx-plaque');
    expect(plaques).toHaveLength(1);
    const frontiere = plaques[0]!.parentElement!;
    expect([frontiere.dataset.voyage, frontiere.dataset.share, frontiere.dataset.default]).toEqual([
      'plaque',
      'morph',
      'none',
    ]);
    expect(frontiere.children).toHaveLength(1);
    expect(section.firstElementChild).toBe(frontiere);
    expect(avant(plaques[0]!, screen.getByText(COPY['avant-de-commencer.surtitre']))).toBe(true);
    expect(plaques[0]!.textContent).toBe('');
    expect(container.querySelectorAll('[data-voyage]')).toHaveLength(1);
  });

  it('style A (la couverture dessinee en direct) : la plaque porte la lumiere vivante, aucune image, aucune couverture ni progression lue', async () => {
    const { container } = await rendre();
    const plaque = container.querySelector('section.fx-avant .fx-plaque')!;
    expect(plaque.classList.contains('fx-plaque-vivante')).toBe(true);
    expect(plaque.querySelectorAll('canvas.fx-lumiere')).toHaveLength(1);
    expect(plaque.querySelector('canvas')!.getAttribute('aria-hidden')).toBe('true');
    expect(imagesDeLaPlaque(container)).toEqual([]);
    expect(plaque.querySelector('span.fx-tuile')).toBeNull();
    expect(h.couvertures).not.toHaveBeenCalled();
    expect(h.lire).not.toHaveBeenCalled();
    expect(h.reporter).not.toHaveBeenCalled();
  });

  // Same settings, same class ; no clock is shared. The light rides the boundary's name (`voyage`): in a voyage, the
  // light that leaves under that name hands its arrival to the light of the same name that lands in the same commit
  // (lumiere-vivante.test.tsx proves the hand-over). Here only the names are compared, never the moment of a voyage.
  it('la lumiere de la plaque porte le nom de sa frontiere', async () => {
    const { container } = await rendre();
    const toile = container.querySelector('section.fx-avant .fx-plaque canvas')!;
    const frontiere = container.querySelector('[data-voyage]')!;
    expect(frontiere.contains(toile)).toBe(true);
    expect(toile.getAttribute('data-recoit')).toBe(frontiere.getAttribute('data-voyage'));
  });

  it('les reglages de la plaque sont ceux de l affiche du module avant toute etape : le voyage va de lumiere a lumiere', async () => {
    const { LUMIERE_PLAQUE } = await import('@/components/pedagogie/plaques');
    const { perleDesEtapes } = await import('@/lib/pedagogie/gravure/lumiere');
    const { container } = await rendre();
    const toile = container.querySelector('section.fx-avant .fx-plaque canvas')!;
    // The poster of module 1 with nothing done draws { ...LUMIERE_PLAQUE, perle: perleDesEtapes(0 of its steps) }.
    expect(JSON.parse(toile.getAttribute('data-reglages')!)).toEqual({
      ...LUMIERE_PLAQUE,
      perle: perleDesEtapes({ faites: 0, total: 5 }),
    });
  });

  it('une seule frontiere : la PlaqueQuiVoyage de plaques.tsx, importee ici et par la page formation pour ses ecrans hors entree, aucune page ne pose son propre Voyage ; l entree au style A ne pose plus aucune plaque', () => {
    const lire = (...p: string[]) => readFileSync(path.join(import.meta.dirname, ...p), 'utf8');
    const plaques = lire('..', '..', '..', '..', 'components', 'pedagogie', 'plaques.tsx');
    expect(plaques.match(/<Voyage name="plaque" share="morph" default="none">/g)).toHaveLength(1);
    expect(plaques).toMatch(/export function PlaqueQuiVoyage\(/);
    for (const [nom, texte] of [
      ['avant-de-commencer', lire('page.tsx')],
      ['formation', lire('..', 'page.tsx')],
    ] as const) {
      expect([
        nom,
        /import \{[^}]*\bPlaqueQuiVoyage\b[^}]*\} from '@\/components\/pedagogie\/plaques';/.test(
          texte,
        ),
        /<Voyage\b|\bViewTransition\b|function PlaqueQuiVoyage|const PlaqueQuiVoyage/.test(texte),
      ]).toEqual([nom, true, false]);
    }
    // Style A: the entry poses no plate any more, so Commencer finds no image to decode there
    // (decoderLaPlaque, entree-commencer.tsx) ; the formation page imports the plate for its module and review screens.
    expect(lire('..', 'page.tsx')).not.toMatch(/\b(PileDesPlaques|PlaqueDevant)\b|fx-pile-devant/);
  });
});

describe('Avant de commencer : la plaque dans la feuille (mesures G2 de l atelier)', () => {
  const PLAQUE = '[data-formation] .fx-avant > .fx-plaque';
  const SIENNES = reglesDe(
    readFileSync(path.join(import.meta.dirname, '..', '..', 'formation.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    ),
  ).filter((r) => r.prelude === PLAQUE);
  /** Whether an at-rule of max-width and max-height holds on a screen ('' always does). */
  const tient = (contexte: string, l: number, haut: number) =>
    contexte === '' ||
    contexte
      .replace(/^@media /, '')
      .split(' and ')
      .every((c) => {
        const m = /^\(max-(width|height): (\d+)px\)$/.exec(c);
        return m !== null && (m[1] === 'width' ? l : haut) <= Number(m[2]);
      });
  /**
   * The value the cascade gives a declaration on a screen: the last rule of the plate that holds and declares it, and
   * inside a rule its LAST declaration (a 100vh fallback comes before the 100svh line, which wins).
   */
  const pose = (l: number, haut: number, motif: RegExp) =>
    SIENNES.filter((r) => tient(r.contexte, l, haut))
      .map((r) => [...r.corps.matchAll(new RegExp(motif.source, 'g'))].at(-1)?.[1])
      .filter((v) => v !== undefined)
      .at(-1);
  /** The plate's height on a screen: 9 / 16 of its width, the column (16 px each side) or the bound of the height. */
  const hauteur = (l: number, haut: number) => {
    const reste = Number(
      /^(\d+)px$/.exec(pose(l, haut, /--fx-avant-reste:\s*([^;]+);/) ?? '')?.[1],
    );
    return (Math.min(l - 32, ((haut - reste) * 16) / 9) * 9) / 16;
  };
  const cachee = (l: number, haut: number) => pose(l, haut, /display:\s*(none);/) === 'none';

  it('sur telephone, la plaque laisse les deux boutons au premier ecran avec 12 px d air, et disparait a 320 x 568', () => {
    expect(SIENNES.length).toBeGreaterThan(3);
    expect(pose(390, 844, /(?:^|[;\s])width:\s*([^;]+);/)).toBe(
      'min(100%, (100svh - var(--fx-avant-reste)) * 16 / 9)',
    );
    // A browser without svh (Safari before 15.4) keeps the 100vh line written just before.
    const base = SIENNES.find((r) => r.contexte === '')!.corps;
    const vh = base.indexOf('width: min(100%, (100vh - var(--fx-avant-reste)) * 16 / 9);');
    expect([vh >= 0, vh < base.indexOf('(100svh')]).toEqual([true, true]);
    // The end of the two buttons without the plate, measured against the text of the tracking card in Chromium and
    // WebKit (the larger of the two), the bar 57 px above the bottom of the screen.
    for (const [l, haut, fin] of [
      [390, 844, 433],
      [375, 667, 429],
      [390, 664, 429],
    ] as const) {
      const p = hauteur(l, haut);
      expect([l, haut, cachee(l, haut), p >= 90, fin + 16 + p + 12 <= haut - 57]).toEqual([
        l,
        haut,
        false,
        true,
        true,
      ]);
    }
    // From 374 px down, the longer text leaves no room for a plate of 90 px: none at 360 x 640 (471 + 16 + 90 + 12 is
    // over 583) nor at 320 x 568 ; the buttons alone keep their 12 px of air there (471 and 492, under 571 and 499).
    expect([cachee(360, 640), cachee(320, 568)]).toEqual([true, true]);
    expect([471 + 12 <= 640 - 57, 492 + 12 <= 568 - 57]).toEqual([true, true]);
  });

  it('la plaque disparait exactement quand elle ferait moins de 90 px de haut, a chaque largeur de telephone', () => {
    const ecarts: string[] = [];
    for (const l of [320, 340, 359, 360, 374, 375, 390, 430, 639])
      for (let haut = 540; haut <= 900; haut += 1)
        if (cachee(l, haut) !== hauteur(l, haut) < 90) ecarts.push(`${l} x ${haut}`);
    expect(ecarts).toEqual([]);
  });
});
