// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ImagePlaque } from '@/components/pedagogie/plaques';
import {
  APPROCHE,
  BANDE,
  FUTURS,
  HAUTEURS,
  MARCHE,
  MARCHE_DU_PLAN,
  PLAN_TENU,
  SCENARIO,
  TUILES_PROMESSE,
} from '@/components/pedagogie/promesse-entree';
import { formulesInterdites } from '@/lib/pedagogie/constants';
import { COPY } from '@/lib/pedagogie/copy';
import { OBJECTIFS } from '@/lib/pedagogie/objectifs';
import { chaineOuverte } from '@/lib/pedagogie/parcours';

/**
 * The entry shows its promise in drawings (three tiles), the path in real cards, and every cover
 * with its four widths and a size for its use. Fictive user and fictive versions only.
 */
const { ouMock } = vi.hoisted(() => ({ ouMock: vi.fn() }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
  formationPermise: async () => ({ userId: 'u-fictif' }),
  // The entry reads the legal texts for the link « Ce que l'app garde » ; closed here (no link), never a failure.
  lireTextesLegaux: async () => ({ ouvert: false, ouverteLe: null }),
}));
vi.mock('@/lib/pedagogie/faits', () => ({ lireOuEnEst: async () => ({}), ouEnEst: ouMock }));
// The page reads the served cards of his module ; never the real base in a test.
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: async () => [] }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ commencerFormationAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
// The page reads his two choices (no row: nothing refused, the default of traces.ts) and, while he is followed,
// where he left each video ; never the real base. « Tes choix » and « À revoir » are judged in their own tests.
vi.mock('@/lib/db', () => ({
  db: {
    formationPreference: { findUnique: async () => null },
    learningTrace: { findMany: async () => [] },
    // A member who already chose the tracking, so « Commencer » does what it did here.
    learningEvent: { findFirst: async () => ({ id: 'evt-fictif' }) },
  },
}));
vi.mock('@/components/pedagogie/tes-choix', () => ({ TesChoix: () => null }));
vi.mock('@/components/pedagogie/bloc-a-revoir', () => ({ BlocARevoir: () => null }));

import FormationPage from '@/app/(pedagogie)/formation/page';
import { TOUS } from '@/lib/pedagogie/tous-publies.test-aide';

afterEach(() => {
  cleanup();
  ouMock.mockReset();
});

async function entree() {
  ouMock.mockReturnValue({
    entreeVue: false,
    entreeLe: null,
    module: null,
    etape: null,
    carte: null,
    palier: null,
    retour: false,
    seance: false,
  });
  return render(await FormationPage());
}

const MARQUES = new RegExp(`[${String.fromCodePoint(0x300)}-${String.fromCodePoint(0x36f)}]`, 'g');
const simple = (s: string) => s.normalize('NFD').replace(MARQUES, '').toLowerCase();
const SUIT = Node.DOCUMENT_POSITION_FOLLOWING;

/** The objective each tile draws, in objectifs.ts: the line under the title names the same three. */
const SOURCE: Readonly<Record<string, string>> = {
  'promesse.lire': 'comprehension-de-marche.situer-le-contexte',
  'promesse.ecrire': 'analyse-technique-et-gestion.construire-scenario-et-invalidation',
  'promesse.decider': 'independance-education.juger-sur-le-plan',
};

// Written for five open modules, these tests read the publication of `TOUS`
// (tous-publies.test-aide.ts) through the mock of parcours ; `pub.p = null` gives back the single source.
const pub = vi.hoisted(() => ({ p: null as ReadonlySet<string> | null }));
vi.mock('@/lib/pedagogie/parcours', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/parcours')>();
  return {
    ...vrai,
    get PUBLICATION() {
      return pub.p ?? vrai.PUBLICATION;
    },
  };
});
pub.p = TOUS;

describe('la promesse en dessins (visuel p9, W2-B)', () => {
  it('trois tuiles entre le bloc d ouverture et la methode, aucune ne dit ou', async () => {
    await entree();
    const section = screen
      .getByRole('heading', { name: COPY['promesse.titre'] })
      .closest('section')!;
    const tuiles = within(section).getAllByRole('listitem');
    expect(tuiles.map((t) => t.querySelector('h3')!.textContent)).toEqual([
      COPY['promesse.lire'],
      COPY['promesse.ecrire'],
      COPY['promesse.decider'],
    ]);
    // The tiles say what the formation
    // teaches, never where ; no « Module 4 · ... » under a module to come, nor a number under any tile.
    expect(tuiles.map((t) => t.querySelector('.fx-promesse-module'))).toEqual([null, null, null]);
    for (const t of tuiles) expect(t.textContent).not.toMatch(/Module\s*\d/);
    const bouton = screen.getByRole('button', { name: COPY['entree.commencer'] });
    const methode = screen
      .getByRole('heading', { name: COPY['methode.titre'] })
      .closest('section')!;
    expect(bouton.compareDocumentPosition(section) & SUIT).toBeTruthy();
    expect(section.compareDocumentPosition(methode) & SUIT).toBeTruthy();
    // A drawing, never a control, never a figure: hidden from a reader, its title says it.
    for (const t of tuiles) {
      const dessin = t.querySelector('.fx-promesse-dessin')!;
      expect(dessin.getAttribute('aria-hidden')).toBe('true');
      expect(dessin.textContent).not.toMatch(/\d/);
    }
    expect(section.querySelectorAll('a, button, [tabindex]')).toHaveLength(0);
  });

  it('chaque tuile vient d un objectif reel d un module ouvert, et la ligne sous le titre la nomme', () => {
    const ouverts = new Set<string>(chaineOuverte().map((m) => m.id));
    const ligne = simple(COPY['entree.promesse']);
    for (const t of TUILES_PROMESSE) {
      const objectif = OBJECTIFS.find((o) => o.id === SOURCE[t.cle]);
      expect([t.cle, objectif?.module === t.module, ouverts.has(t.module)]).toEqual([
        t.cle,
        true,
        true,
      ]);
      expect([t.cle, ligne.includes(simple(COPY[t.cle]))]).toEqual([t.cle, true]);
    }
    for (const cle of [
      'promesse.titre',
      'promesse.lire',
      'promesse.ecrire',
      'promesse.decider',
      'promesse.invalidation',
    ] as const) {
      expect([cle, formulesInterdites(COPY[cle])]).toEqual([cle, []]);
      expect([
        cle,
        /gagn|gain|rentab|profit|argent|revenu|euro|\d/i.test(simple(COPY[cle])),
      ]).toEqual([cle, false]);
    }
  });

  it('la fiche du scenario nomme entree, stop, objectif et invalidation, chaque mot a la hauteur de ce qu il nomme', async () => {
    const { container } = await entree();
    const fiche = container.querySelector('[data-dessin="scenario"] .fx-promesse-fiche')!;
    expect([...fiche.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      COPY['schema-module.analyse-technique-et-gestion.entree'],
      COPY['schema-module.analyse-technique-et-gestion.stop'],
      COPY['schema-module.analyse-technique-et-gestion.objectif'],
      COPY['promesse.invalidation'],
    ]);
    // A long: the objective above the entry, then the invalidation, the stop last.
    const h = HAUTEURS;
    expect(h.objectif < h.entree && h.entree < h.invalidation && h.invalidation < h.stop).toBe(
      true,
    );
    const tops = [...fiche.querySelectorAll<HTMLElement>('li')].map((li) =>
      Number.parseFloat(li.style.top),
    );
    const attendus = [h.entree, h.stop, h.objectif, h.invalidation].map((y) => (y / 176) * 100);
    expect(tops.every((v, i) => Math.abs(v - attendus[i]!) < 0.01)).toBe(true);
    // Two words never touch in the narrowest tile (240 px, words of 18 px).
    const ecarts = [h.objectif, h.entree, h.invalidation, h.stop].map((y) => (y * 240) / 320);
    expect(ecarts.slice(1).every((y, i) => y - ecarts[i]! >= 18)).toBe(true);
  });

  it('le scenario part de l entree et finit sur l objectif ; le risque est la lumiere entre l entree et le stop', async () => {
    const { container } = await entree();
    const dessin = container.querySelector('[data-dessin="scenario"]')!;
    const point = (nom: string) => {
      const c = dessin.querySelector(`[data-point="${nom}"]`)!;
      return [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))];
    };
    expect([point('entree'), point('objectif')]).toEqual([SCENARIO[0], SCENARIO.at(-1)]);
    expect([point('entree')[1], point('objectif')[1]]).toEqual([
      HAUTEURS.entree,
      HAUTEURS.objectif,
    ]);
    const risque = dessin.querySelector('[data-risque]')!;
    const haut = Number(risque.getAttribute('y'));
    expect([haut, haut + Number(risque.getAttribute('height'))]).toEqual([
      HAUTEURS.entree,
      HAUTEURS.stop,
    ]);
    // What he writes, line by line, full lines: no dash, no frame.
    expect(
      [...dessin.querySelectorAll('[data-ligne]')].map((l) => [
        l.getAttribute('data-ligne'),
        Number(l.getAttribute('y1')),
      ]),
    ).toEqual([
      ['entree', HAUTEURS.entree],
      ['invalidation', HAUTEURS.invalidation],
      ['stop', HAUTEURS.stop],
    ]);
    // The distances never a round ratio.
    const rapport = (HAUTEURS.entree - HAUTEURS.objectif) / (HAUTEURS.stop - HAUTEURS.entree);
    expect(Math.abs(rapport * 2 - Math.round(rapport * 2))).toBeGreaterThan(0.1);
  });

  it('decider : le plan est une bande tenue du stop a l objectif, il ne choisit aucun futur ; tous gris, autant d un bord que de l autre, aucun ne dit oui ni non', async () => {
    const { container } = await entree();
    const plan = container.querySelector('[data-dessin="plan"]')!;
    // What he holds, the only blue area: one band between two edges, the stop and the objective.
    const cles = [...plan.querySelectorAll('[data-cle]')];
    expect(cles.map((c) => c.getAttribute('data-plan'))).toEqual(['tenu']);
    const bande = cles[0]!.querySelector('rect')!;
    const haut = Number(bande.getAttribute('y'));
    expect([haut, haut + Number(bande.getAttribute('height'))]).toEqual([
      PLAN_TENU.objectif,
      PLAN_TENU.stop,
    ]);
    expect(
      [...cles[0]!.querySelectorAll('[data-ligne]')].map((l) => Number(l.getAttribute('y1'))),
    ).toEqual([PLAN_TENU.objectif, PLAN_TENU.stop]);
    // No future is chosen: no check, no cross, none of them in his light ; each from the same decision.
    expect(plan.querySelectorAll('[data-signe], [data-disque], [data-forme]')).toHaveLength(0);
    const futurs = [...plan.querySelectorAll('[data-chemin]')];
    expect(futurs.map((f) => f.getAttribute('data-chemin'))).toEqual(FUTURS.map(() => 'futur'));
    expect(
      plan.querySelectorAll('[data-chemin][data-cle], [data-chemin] [data-lumiere]'),
    ).toHaveLength(0);
    const peintures = futurs.map((f) => f.querySelector('path')!.getAttribute('style'));
    expect(new Set(peintures).size).toBe(1);
    const decision = plan.querySelector('[data-point="decision"]')!;
    const depart = [Number(decision.getAttribute('cx')), Number(decision.getAttribute('cy'))];
    expect(FUTURS.map((f) => f[0])).toEqual(FUTURS.map(() => depart));
    // Each goes out on an edge, on a point he had decided ; as many up as down: no promise, no threat.
    const fins = FUTURS.map((f) => f.at(-1)!);
    expect(
      futurs.map((f) => {
        const c = f.querySelector('circle.fx-trait-point')!;
        return [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))];
      }),
    ).toEqual(fins.map((f) => [...f]));
    const a = (bord: number) => fins.filter(([, y]) => y === bord).length;
    expect([a(PLAN_TENU.objectif), a(PLAN_TENU.stop)]).toEqual([
      FUTURS.length / 2,
      FUTURS.length / 2,
    ]);
    // Until its edge, a future stays inside the plan ; the distances never a round ratio.
    for (const f of FUTURS)
      expect(f.slice(0, -1).every(([, y]) => y > PLAN_TENU.objectif && y < PLAN_TENU.stop)).toBe(
        true,
      );
    const rapport = (depart[1]! - PLAN_TENU.objectif) / (PLAN_TENU.stop - depart[1]!);
    expect(Math.abs(rapport * 2 - Math.round(rapport * 2))).toBeGreaterThan(0.1);
    expect(plan.querySelectorAll('[data-case], [data-surface]')).toHaveLength(0);
  });

  it('le dessin prend la largeur de sa tuile, jamais la hauteur de sa rangee (WebKit l elargissait)', () => {
    const css = readFileSync(
      path.join(import.meta.dirname, '../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const debut = css.indexOf('[data-formation] .fx-promesse-tuile .fx-promesse-dessin {');
    expect(debut).toBeGreaterThan(0);
    const regle = css.slice(debut, css.indexOf('}', debut));
    for (const d of ['align-self: start;', 'width: 100%;', 'aspect-ratio: 320 / 176;'])
      expect(regle).toContain(d);
  });

  it('lire : le marche tombe dans la bande, s y appuie, en repart ; il ne la traverse jamais', () => {
    const bas = BANDE.y + BANDE.hauteur;
    // [x, open, close, high, low], y downward.
    const dedans = MARCHE.map((b) => b[4] > BANDE.y);
    const premier = dedans.indexOf(true);
    const dernier = dedans.lastIndexOf(true);
    expect(dernier - premier).toBeGreaterThanOrEqual(3);
    expect(premier > 3 && dernier < MARCHE.length - 1).toBe(true);
    expect(MARCHE.every((b) => b[4] < bas)).toBe(true);
    expect(MARCHE.at(-1)![2] < BANDE.y && MARCHE[0]![1] < BANDE.y).toBe(true);
    for (const suite of [MARCHE, APPROCHE, MARCHE_DU_PLAN])
      for (const [i, [, o, f, h, b]] of suite.entries()) {
        if (i > 0) expect(o).toBe(suite[i - 1]![2]);
        expect([h < Math.min(o, f), b > Math.max(o, f)]).toEqual([true, true]);
      }
  });

  it('les trois tuiles ont des bougies pleines qui disent leur sens, la tuile du plan comprise', async () => {
    // Product decision: full candles on all three tiles, chosen over an option that spared the grid of judgment.
    const { container } = await entree();
    for (const dessin of ['marche', 'scenario', 'plan']) {
      const bougies = [...container.querySelectorAll(`[data-dessin="${dessin}"] g[data-bougie]`)];
      expect([dessin, bougies.length > 3]).toEqual([dessin, true]);
      expect(new Set(bougies.map((b) => b.getAttribute('data-bougie')))).toEqual(
        new Set(['hausse', 'baisse']),
      );
      expect(bougies.filter((b) => !b.hasAttribute('data-plein'))).toEqual([]);
      // the body first: its halo of the card must lie under the wicks ; a rising body of 4 units at least keeps a
      // hole when forced colours make it hollow.
      expect(bougies.filter((b) => b.firstElementChild?.tagName.toLowerCase() !== 'rect')).toEqual(
        [],
      );
      expect(
        bougies.filter(
          (b) =>
            b.getAttribute('data-bougie') === 'hausse' &&
            Number(b.querySelector('rect')!.getAttribute('height')) < 4,
        ),
      ).toEqual([]);
    }
  });

  it('chaque bougie porte son vrai sens : y vers le bas, une cloture plus basse que l ouverture est une baisse', async () => {
    const { container } = await entree();
    const sens = (choix: string) =>
      [...container.querySelectorAll(`${choix} g[data-bougie]`)].map((g) =>
        g.getAttribute('data-bougie'),
      );
    // The market falls into the zone first (open 24, close 34), then reacts ; the approach of the sheet the same.
    expect(sens('[data-dessin="marche"]').slice(0, 2)).toEqual(['baisse', 'hausse']);
    expect(sens('[data-dessin="scenario"]').slice(0, 2)).toEqual(['baisse', 'hausse']);
    expect(sens('[data-dessin="plan"]').slice(0, 2)).toEqual(['baisse', 'hausse']);
    // Each direction has its own light, from its own colour.
    for (const dessin of ['marche', 'scenario', 'plan'])
      expect(
        [
          ...container.querySelectorAll(`[data-dessin="${dessin}"] linearGradient[data-bougie]`),
        ].map((g) => [
          g.getAttribute('data-bougie'),
          g.id.endsWith(`-${g.getAttribute('data-bougie')}`),
        ]),
      ).toEqual([
        ['hausse', true],
        ['baisse', true],
      ]);
  });
});

describe('les couvertures : une tuile calme sans couverture D26 (visuel p9, W2-B, puis PORT-b)', () => {
  it('pile, carte du module en cours, vignettes, affiche et coque : sans couverture D26, chacune une tuile calme, aucune plaque', async () => {
    const { container } = await entree();
    // No cover here (no content root): no image anywhere. Style A: no pile on the entry ; the station of the
    // member carries the living drawing in place of its tile ; the two modules to come draw nothing (hidden there) ;
    // the four later in the chain keep a calm tile each.
    expect(container.querySelectorAll('.fx-pile, .fx-station-vignette img')).toHaveLength(0);
    expect(
      container.querySelectorAll(
        ".fx-station[data-etat='courant'] .fx-station-vignette canvas.fx-station-lumiere",
      ),
    ).toHaveLength(1);
    expect(
      container.querySelectorAll(
        ".fx-station[data-etat='plus-tard'] .fx-station-vignette .fx-tuile",
      ),
    ).toHaveLength(4);
    expect(container.querySelectorAll('.fx-station-vignette .fx-tuile')).toHaveLength(4);
    cleanup();
    const seule = render(createElement(ImagePlaque, {})).container;
    expect(seule.querySelector('img')).toBeNull();
    expect(seule.querySelectorAll('.fx-tuile')).toHaveLength(1);
    expect(seule.querySelector('.fx-tuile')!.getAttribute('style')).toBeNull();
  });
});

describe('le parcours en vraies cartes (visuel p9, W2-B)', () => {
  it('le module en cours dit Tu es ici dans sa tete ; chaque module ferme a son cadenas pose sur son image', async () => {
    await entree();
    const parcours = screen.getByRole('heading', { name: COPY['rail.titre'] }).closest('section')!;
    const stations = within(parcours).getAllByRole('listitem');
    expect(stations[0]!.querySelector('.fx-station-numero .fx-ici')!.textContent).toBe(
      COPY['rail.ici'],
    );
    expect(
      stations.map((s) => {
        const verrou = s.querySelector('.fx-station-repere');
        return verrou === null
          ? 'aucun'
          : verrou.closest('.fx-station-vignette')
            ? 'sur-l-image'
            : 'a-cote';
      }),
    ).toEqual(['aucun', ...Array<string>(6).fill('sur-l-image')]);
  });
});
