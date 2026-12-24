// @vitest-environment jsdom
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { cleanup, render } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The illustrations of Claude in the tab and on the formation pages: the cover of module 1 drawn from its ground and
 * its layers 1 to k at the member's step k, each in the two themes ; on the module's page the poster is that cover and
 * the thumbnail of the video sits, small, in the line of its step ; a module without its whole cover is a calm tile,
 * never a plate, and a cover its index names but cannot draw whole goes to the
 * formation's error barrier. A fictive index and fictive bytes in temporary roots (the real images live in the private
 * content repository) ; the number of steps and the id of the video are read in parcours.ts. Fictive user only.
 */
const { ouMock, reportErrorMock } = vi.hoisted(() => ({
  ouMock: vi.fn(),
  reportErrorMock: vi.fn(),
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
  formationPermise: async () => ({ userId: 'u-fictif' }),
  // The module's opening reads the legal texts for the first field's link ; closed here (no link), never a failure.
  lireTextesLegaux: async () => ({ ouvert: false, ouverteLe: null }),
}));
// The page reads the journal of his facts for the video gate, and the bank of its questions.
vi.mock('@/lib/pedagogie/faits', () => ({
  lireOuEnEst: async () => ({ journal: [] }),
  ouEnEst: ouMock,
  faitsDepuisJournal: () => ({ sousUnites: new Set<string>(), actes: {} }),
}));
// The module's page also reads the before-test while the video step is open (avant-test.ts, judged in its own tests) ;
// none here. Without these two fakes the read reached this mock, which had neither, and `formation.avant-test` was
// reported at 0 steps done.
vi.mock('@/lib/pedagogie/banques', () => ({
  questionsDeVisionnage: async () => [],
  idsDeLAvantTest: async () => [],
  itemsDeLAvantTest: async () => [],
}));
// The page reads the served cards of his module ; never the real base in a test.
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: async () => [] }));
// The module's page reads the line of its estimated length (controle-lecture.ts, judged in its own
// tests) ; none here. Without this fake the read reached the bank mock above, which has no `lireBanque`, and the
// failure was reported (`formation.page.duree`) on every module page.
vi.mock('@/lib/pedagogie/controle-lecture', () => ({
  lireLigneDuree: vi.fn(async () => null),
  lireControleDuModule: vi.fn(async () => []),
  lireRappelsDuControle: vi.fn(async () => []),
}));
// The exam that comes back the day after (epreuve/questions.ts, judged in its own tests) ; none waits here.
vi.mock('@/lib/pedagogie/epreuve/questions', () => ({ epreuveQuiRevient: async () => null }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ commencerFormationAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/observability', () => ({ reportError: reportErrorMock }));
// The page reads his two choices (no row: nothing refused, the default of traces.ts) and, while he is followed,
// where he left each video ; never the real base. « Tes choix » and « À revoir » are judged in their own tests.
vi.mock('@/lib/db', () => ({
  db: {
    formationPreference: { findUnique: async () => null },
    learningTrace: { findMany: async () => [] },
    // A member who already chose the tracking, so « Commencer » does what it did here.
    learningEvent: { findFirst: async () => ({ id: 'evt-fictif' }) },
    // No gain yet: the block « Ton niveau » says « Pas encore de niveau » (its own tests judge it).
    formationGain: { findMany: async () => [] },
  },
}));
vi.mock('@/components/pedagogie/tes-choix', () => ({ TesChoix: () => null }));
vi.mock('@/components/pedagogie/bloc-a-revoir', () => ({ BlocARevoir: () => null }));
// The plates' versions: none (the other modules keep their plate) ; the versions of the illustrations stay real.
// Each living light's settings, kept as it renders ; the real light still renders (the bead of Revoir's plate).
const { lumieres } = vi.hoisted(() => ({
  lumieres: [] as { className?: string; reglages?: { perle?: number } }[],
}));
vi.mock('@/components/pedagogie/lumiere-vivante', async (orig) => {
  const vrai = await orig<typeof import('@/components/pedagogie/lumiere-vivante')>();
  return {
    LumiereVivante: (p: Parameters<typeof vrai.LumiereVivante>[0]) => {
      lumieres.push(p);
      return vrai.LumiereVivante(p);
    },
  };
});

import FormationPage from '@/app/(pedagogie)/formation/page';
import { FormationReprise } from '@/components/pedagogie/formation-nav';
import { COPY } from '@/lib/pedagogie/copy';
import type { OuEnEst } from '@/lib/pedagogie/faits';
import { ModuleSuivantVue } from '@/components/pedagogie/module-suivant';
import { lireCouvertures, miniaturesDu } from '@/lib/pedagogie/illustrations';
import { moduleParcours } from '@/lib/pedagogie/parcours';
import { moduleSuivant, stationsDuParcours, videosPrincipales } from '@/lib/pedagogie/vue-parcours';

const SLUG = 'independance-education';
const N = moduleParcours(SLUG).etapes.length;
const VIDEO = videosPrincipales(SLUG)[0]!.vimeoId;
const SUIVANT = moduleSuivant(SLUG)!;
const PROV = 'illustration de Claude';

const etat = (o: Partial<OuEnEst>): OuEnEst => ({
  entreeVue: true,
  entreeLe: null,
  module: null,
  etape: null,
  carte: null,
  palier: null,
  retour: false,
  seance: false,
  ...o,
});
/** Where the member stands with k steps of module 1 done: the step of rank k is his. */
const aLEtape = (k: number) =>
  etat({ entreeVue: k > 0, module: SLUG, etape: moduleParcours(SLUG).etapes[k]!.type });
/** On the module's own page (after « Commencer »), k steps of module 1 done. */
const auModule = (k: number) =>
  etat({ entreeVue: true, module: SLUG, etape: moduleParcours(SLUG).etapes[k]!.type });
const MODULE_2 = etat({ module: 'parametres-tradingview', etape: 'video' });

type Entree = Record<string, unknown>;
/** The index of the illustrations for module 1 and its first video: ground, parts 1 to N, thumbnail, in each theme. */
function indexComplet(): Entree[] {
  const entrees: Entree[] = [];
  for (const theme of ['clair', 'sombre']) {
    entrees.push({ slug: SLUG, theme, fichier: `${SLUG}-${theme}.webp`, provenance: PROV });
    for (let p = 1; p <= N; p += 1) {
      entrees.push({
        slug: SLUG,
        theme,
        fichier: `${SLUG}-p${p}-${theme}.webp`,
        provenance: PROV,
        partie: p,
      });
    }
    entrees.push({ id: VIDEO, theme, fichier: `${VIDEO}-${theme}.webp`, provenance: PROV });
  }
  return entrees;
}

/** The same index, and the whole cover of the next module: a cover is drawn only when all its layers are there. */
function indexAvecLeSuivant(): Entree[] {
  const parties = moduleParcours(SUIVANT).etapes.length;
  return [
    ...indexComplet(),
    ...['clair', 'sombre'].flatMap((theme) => [
      { slug: SUIVANT, theme, fichier: `${SUIVANT}-${theme}.webp`, provenance: PROV },
      ...Array.from({ length: parties }, (_, i) => ({
        slug: SUIVANT,
        theme,
        fichier: `${SUIVANT}-p${i + 1}-${theme}.webp`,
        provenance: PROV,
        partie: i + 1,
      })),
    ]),
  ];
}

let parent = '';
let complete = '';
/** A content root under the temporary parent: its index, and on disk the files of `surLeDisque` (the index's). */
function racine(nom: string, entrees: Entree[], surLeDisque: Entree[] = entrees): string {
  const r = path.join(parent, nom);
  const dossier = path.join(r, 'illustrations');
  fs.mkdirSync(dossier, { recursive: true });
  for (const e of surLeDisque)
    fs.writeFileSync(path.join(dossier, String(e.fichier)), `fictif ${String(e.fichier)}`);
  fs.writeFileSync(
    path.join(dossier, 'illustrations.json'),
    JSON.stringify({ illustrations: entrees }),
  );
  return r;
}
beforeAll(() => {
  parent = fs.mkdtempSync(path.join(os.tmpdir(), 'plaques-illustrees-'));
  complete = racine('complete', indexComplet());
});
beforeEach(() => {
  process.env.PEDAGOGIE_MEDIA_RACINE = complete;
  reportErrorMock.mockClear();
});
afterAll(() => {
  delete process.env.PEDAGOGIE_MEDIA_RACINE;
  fs.rmSync(parent, { recursive: true, force: true });
});
afterEach(cleanup);

/** The files an element asks the images route for, without their version: what is served there, and nothing else. */
const fichiers = (el: ParentNode) =>
  [...el.querySelectorAll('img')]
    .map((i) =>
      (i.getAttribute('src') ?? '').replace(/\?.*$/, '').replace('/api/media-pedagogie/', ''),
    )
    .sort();
/** The cover of module 1 at step k: its ground and its layers 1 to k, each in the two themes. */
const couverture = (k: number) =>
  [
    `illustrations/${SLUG}-clair.webp`,
    `illustrations/${SLUG}-sombre.webp`,
    ...Array.from({ length: k }, (_, i) => [
      `illustrations/${SLUG}-p${i + 1}-clair.webp`,
      `illustrations/${SLUG}-p${i + 1}-sombre.webp`,
    ]).flat(),
  ].sort();

describe("l'onglet de la formation", () => {
  it.each([0, 1, 2, N - 1])(
    "a l'etape %i du module 1 : sa couverture, le fond et ses k parties, et seulement elles",
    async (k) => {
      ouMock.mockReturnValue(aLEtape(k));
      const { container } = render(await FormationReprise({ userId: 'u-fictif' }));
      const cadre = container.querySelector('[data-slot="formation-bloc-image"]')!;
      expect(fichiers(cadre)).toEqual(couverture(k));
      expect(cadre.getAttribute('style')).toBeNull();
    },
  );

  it("module 1 franchi, l'onglet montre le module en cours : sans couverture D26, une tuile calme, aucune image ni plaque", async () => {
    ouMock.mockReturnValue(MODULE_2);
    const { container } = render(await FormationReprise({ userId: 'u-fictif' }));
    expect(fichiers(container)).toEqual([]);
    const cadre = container.querySelector('[data-slot="formation-bloc-image"]')!;
    expect(cadre.querySelectorAll('.fx-tuile')).toHaveLength(1);
    expect(cadre.querySelector('.fx-tuile')!.childElementCount).toBe(0);
  });
});

/** The next module under its cover, as the end of a module shows it: its ground alone, in the two themes. */
async function suivant() {
  process.env.PEDAGOGIE_MEDIA_RACINE = racine('module-suivant', indexAvecLeSuivant());
  const ou = auModule(2);
  const { modules } = await lireCouvertures(ou);
  const station = stationsDuParcours(ou).find((s) => s.id === SUIVANT)!;
  return <ModuleSuivantVue station={station} couverture={modules[SUIVANT]} />;
}

describe("l'accueil de la formation et les images de l'index", () => {
  // One line of light for every state of the home: the covers and the thumbnails are neither read nor fetched there.
  it.each<[string, OuEnEst]>([
    ['avant Commencer', aLEtape(0)],
    ['module, etape 0', auModule(0)],
    ['module, etape 3', auModule(3)],
    ['module 2', MODULE_2],
    ['tout est fait', etat({})],
  ])('%s : aucune image, aucune tuile, une seule toile, rien a rapporter', async (_nom, ou) => {
    ouMock.mockReturnValue(ou);
    const { container } = render(await FormationPage());
    expect(fichiers(container)).toEqual([]);
    expect(container.querySelectorAll('.fx-tuile, .fx-pile')).toHaveLength(0);
    expect(container.querySelectorAll('canvas')).toHaveLength(1);
    expect(reportErrorMock).not.toHaveBeenCalled();
  });

  it('le bouton dit Regarder avant la video, Revoir une fois son etape faite', async () => {
    const texte = async (k: number) => {
      ouMock.mockReturnValue(auModule(k));
      const { container } = render(await FormationPage());
      const vue = container.querySelector('.fx-ligne-vue')!;
      const t = [...vue.querySelectorAll('.fx-ligne-corps .fx-btn')].map((b) => b.textContent);
      cleanup();
      return t;
    };
    expect(await texte(0)).toContain(COPY['lecteur.regarder']);
    for (const k of [1, N - 1]) {
      expect(await texte(k)).toContain(COPY['lecteur.revoir']);
      expect(await texte(k)).not.toContain(COPY['lecteur.regarder']);
    }
  });
});

describe("une image de l'index, la ou un ecran montre encore une couverture", () => {
  it('le module suivant recoit sa propre couverture : son fond dans les deux themes, rien du module en cours', async () => {
    const { container } = render(await suivant());
    expect(fichiers(container)).toEqual([
      `illustrations/${SUIVANT}-clair.webp`,
      `illustrations/${SUIVANT}-sombre.webp`,
    ]);
    expect(reportErrorMock).not.toHaveBeenCalled();
  });

  it('chaque image : texte alternatif vide (decor abstrait, le texte voisin dit tout), un theme par classe, chargee seulement si elle se voit, servie entiere, sans donnee du membre', async () => {
    const { container } = render(await suivant());
    const imgs = [...container.querySelectorAll('img[src*="/illustrations/"]')];
    expect(imgs.length).toBe(2);
    for (const img of imgs) {
      const theme = /^fx-illu-(clair|sombre)$/.exec(img.className)?.[1];
      expect(theme, img.outerHTML).toBeDefined();
      expect(img.getAttribute('src')).toContain(`-${theme}.webp`);
      expect(img.getAttribute('alt')).toBe('');
      // The theme shown (dark by default: no class on <html>) loads at once ; the other one only if it shows.
      expect(img.getAttribute('loading')).toBe(theme === 'sombre' ? 'eager' : 'lazy');
      expect(img.hasAttribute('srcset')).toBe(false);
      expect(img.parentElement!.classList.contains('fx-illu')).toBe(true);
      expect(img.getAttribute('src')).not.toContain('u-fictif');
    }
  });

  it('en clair, l image claire charge sans attendre, la sombre seulement si elle se voit (V5-FIX-2b)', async () => {
    document.documentElement.classList.add('light');
    try {
      const { container } = render(await suivant());
      const imgs = [...container.querySelectorAll('img[src*="/illustrations/"]')];
      expect(imgs.length).toBe(2);
      for (const img of imgs)
        expect(img.getAttribute('loading'), img.outerHTML).toBe(
          img.classList.contains('fx-illu-clair') ? 'eager' : 'lazy',
        );
    } finally {
      document.documentElement.classList.remove('light');
    }
  });

  it('rendue par le serveur, chaque image reste paresseuse : il ne connait pas le theme (V5-FIX-2b)', async () => {
    const { renderToString } = await import('react-dom/server');
    const html = renderToString(await suivant());
    const imgs = html.match(/<img[^>]*\/illustrations\/[^>]*>/g) ?? [];
    expect(imgs.length).toBe(2);
    for (const img of imgs) expect(img, img).toContain('loading="lazy"');
  });

  it('a l hydratation, l image du theme vu passe de paresseuse a immediate, l autre reste paresseuse (m2, V5-FIX-2c)', async () => {
    const { renderToString } = await import('react-dom/server');
    const { hydrateRoot } = await import('react-dom/client');
    const { act } = await import('react');
    const arbre = await suivant();
    const hote = document.createElement('div');
    hote.innerHTML = renderToString(arbre);
    document.body.append(hote);
    const images = () => [...hote.querySelectorAll('img[src*="/illustrations/"]')];
    try {
      expect(images().length).toBe(2);
      for (const img of images()) expect(img.getAttribute('loading'), img.outerHTML).toBe('lazy');
      let racine: { unmount: () => void } | undefined;
      await act(async () => {
        racine = hydrateRoot(hote, arbre);
      });
      for (const img of images())
        expect(img.getAttribute('loading'), img.outerHTML).toBe(
          img.classList.contains('fx-illu-sombre') ? 'eager' : 'lazy',
        );
      act(() => racine?.unmount());
    } finally {
      hote.remove();
    }
  });
});

describe("une couverture ou une miniature que l'index nomme mais ne peut pas dessiner entiere (PORT-b)", () => {
  it.each<[string, () => string]>([
    [
      "une partie absente de l'index",
      () =>
        racine(
          'sans-partie',
          indexComplet().filter((e) => !(e.partie === 3 && e.theme === 'sombre')),
        ),
    ],
    [
      'un fichier nomme absent du disque',
      () =>
        racine(
          'sans-fichier',
          indexComplet(),
          indexComplet().filter((e) => e.fichier !== `${SLUG}-p2-clair.webp`),
        ),
    ],
  ])(
    '%s : la barriere d erreur de la formation, son nom seul ; jamais en silence, jamais une plaque',
    async (_nom, faire) => {
      process.env.PEDAGOGIE_MEDIA_RACINE = faire();
      ouMock.mockReturnValue(aLEtape(2));
      const { container } = render(await FormationReprise({ userId: 'u-fictif' }));
      expect(fichiers(container)).toEqual([]);
      expect(container.querySelectorAll('.fx-tuile')).toHaveLength(1);
      expect(reportErrorMock).toHaveBeenCalledWith(
        'formation.illustrations',
        expect.objectContaining({
          name: 'CouvertureIncompleteError',
          message: 'CouvertureIncompleteError',
        }),
      );
    },
  );

  it('une miniature a qui manque un theme : rapportee de meme, et aucune n est rendue', async () => {
    process.env.PEDAGOGIE_MEDIA_RACINE = racine(
      'sans-miniature-sombre',
      indexComplet().filter((e) => !(e.id === VIDEO && e.theme === 'sombre')),
    );
    expect(miniaturesDu(await lireCouvertures(auModule(2)), SLUG)).toEqual([]);
    expect(reportErrorMock).toHaveBeenCalledWith(
      'formation.illustrations',
      expect.objectContaining({ name: 'MiniatureIncompleteError' }),
    );
  });
});

describe('la feuille des illustrations', () => {
  const css = fs.readFileSync(
    path.join(import.meta.dirname, '..', '..', 'app', 'globals.css'),
    'utf8',
  );
  it('le theme passe par la classe que pose next-themes, jamais par un second mecanisme ; aucun mouvement', () => {
    expect(css).toMatch(
      /:root:not\(\.light\) \.fx-illu > \.fx-illu-clair,\s*:root\.light \.fx-illu > \.fx-illu-sombre \{\s*display: none;\s*\}/,
    );
    const regles = [...css.matchAll(/([^{}]*fx-illu[^{}]*)\{([^}]*)\}/g)];
    expect(regles.length).toBeGreaterThanOrEqual(3);
    for (const [, selecteur, corps] of regles) {
      expect(selecteur).not.toMatch(/prefers-color-scheme/);
      expect(corps).not.toMatch(/animation|transition/);
    }
  });
});
