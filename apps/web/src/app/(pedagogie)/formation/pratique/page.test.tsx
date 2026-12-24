import { readFileSync } from 'node:fs';
import path from 'node:path';

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { moduleParcours } from '@/lib/pedagogie/parcours';
import {
  bougiesSynthetiques,
  exerciceSynthetique,
} from '@/lib/pedagogie/pratique/exercice-synthetique';
import { MODULE_PRATIQUE } from '@/lib/pedagogie/pratique/pratique';

/** « La pratique » and one of its exercises, server markup only. SYNTHETIC fixtures: the repository is public. */
const m = vi.hoisted(() => ({
  acces: vi.fn(async () => ({ userId: 'usr_fictif_1' })),
  faits: vi.fn(),
  exercices: vi.fn(),
  joues: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: m.acces }));
vi.mock('@/lib/pedagogie/faits', () => ({ faitsDuMembre: m.faits }));
vi.mock('@/lib/pedagogie/pratique/lecture', () => ({
  lireExercices: m.exercices,
  idsJoues: m.joues,
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: vi.fn() }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ jouerPratiqueAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND');
  }),
  redirect: vi.fn((vers: string) => {
    throw new Error(`REDIRECT ${vers}`);
  }),
}));

const { default: PagePratique } = await import('./page');
const { default: PageExercice } = await import('./[exercice]/page');

const servi = (id: string, difficulte: number, instrument = 'EURUSD') => {
  const exercice = exerciceSynthetique();
  return {
    id,
    exercice: {
      ...exercice,
      id,
      difficulte,
      notions: ['4.3'],
      marche: { ...exercice.marche, instrument },
    },
    bougies: { ...bougiesSynthetiques(), instrument },
    hash: 'h',
  };
};
const ouvert = {
  actes: {
    [MODULE_PRATIQUE]: {
      soumis: new Set(moduleParcours(MODULE_PRATIQUE).etapes.map((e) => e.type)),
      videoValidee: true,
    },
  },
};
const pleins = (html: string) => (html.match(/class="fx-btn"/g) ?? []).length;
const titres = (html: string) => (html.match(/<h1[\s>]/g) ?? []).length;

beforeEach(() => {
  m.faits.mockResolvedValue(ouvert);
  m.exercices.mockResolvedValue([servi('b-exigeant', 3, 'GBPAUD'), servi('a-simple', 1)]);
  m.joues.mockResolvedValue(new Set(['a-simple']));
});
afterEach(() => vi.clearAllMocks());

describe('/formation/pratique', () => {
  it('fermee : une phrase dit quand elle s ouvre, aucun lien vers un exercice', async () => {
    m.faits.mockResolvedValue({ actes: {} });
    const html = renderToStaticMarkup(await PagePratique());
    expect(html).toContain('La pratique s&#x27;ouvre quand tu as fini le module 5.');
    expect(html).not.toContain('/formation/pratique/');
    expect(m.exercices).not.toHaveBeenCalled();
    expect(titres(html)).toBe(1);
  });

  it('ouverte : dans l ordre de difficulte, paire, notions, fait ou non, jamais une note', async () => {
    const html = renderToStaticMarkup(await PagePratique());
    const liste = html.slice(html.indexOf('<ol'));
    expect(liste.indexOf('/formation/pratique/a-simple')).toBeLessThan(
      liste.indexOf('/formation/pratique/b-exigeant'),
    );
    expect(html).toContain('GBPAUD');
    expect(html).toContain('Notions');
    expect(html).toContain('Fait');
    expect(html).toContain('À faire');
    expect(html).not.toMatch(/\d+ sur \d+|%|rang|classement/i);
    expect(titres(html)).toBe(1);
    expect(pleins(html)).toBe(1);
    expect(html).toMatch(/class="fx-btn" href="\/formation\/pratique\/b-exigeant"/);
  });

  it('tout fait : aucun bouton plein ; rien a servir : une phrase', async () => {
    m.joues.mockResolvedValue(new Set(['a-simple', 'b-exigeant']));
    expect(pleins(renderToStaticMarkup(await PagePratique()))).toBe(0);
    m.exercices.mockResolvedValue([]);
    expect(renderToStaticMarkup(await PagePratique())).toContain('Aucun exercice');
  });
});

describe('/formation/pratique/[exercice]', () => {
  const page = (exercice: string) => PageExercice({ params: Promise.resolve({ exercice }) });

  it('un exercice servi : un seul h1, le composant, et les memes gardes d acces', async () => {
    const html = renderToStaticMarkup(await page('a-simple'));
    expect(titres(html)).toBe(1);
    expect(html).toContain('Pratique sur EURUSD');
    expect(m.acces).toHaveBeenCalled();
  });

  it('inconnu ou retire (absent des exercices servis) : introuvable', async () => {
    await expect(page('inconnu')).rejects.toThrow('NOT_FOUND');
  });

  it('pas ouverte : renvoie a la liste, qui dit quand elle s ouvre', async () => {
    m.faits.mockResolvedValue({ actes: {} });
    await expect(page('a-simple')).rejects.toThrow('REDIRECT /formation/pratique');
  });
});

describe('les styles des deux pages', () => {
  const css = readFileSync(path.join(import.meta.dirname, '..', '..', 'formation.css'), 'utf8');
  const classes = [
    'fx-page',
    'fx-etape-ecran',
    'fx-h2',
    'fx-pratique-discret',
    'fx-pratique-carte',
    'fx-pratique-paire',
    'fx-pratique-etiquette',
    'fx-pratique-pied',
    'fx-btn',
    'fx-btn-calme',
  ];
  it('aucun style invente : chaque classe existe dans la feuille de la formation', () => {
    for (const c of classes) expect(css, c).toMatch(new RegExp(`\\.${c}(?![\\w-])`));
  });
  it('320 px de large : aucune de leurs regles ne pose une largeur au-dela', () => {
    for (const bloc of css.split('}')) {
      const [selecteur = '', corps = ''] = bloc.split('{').slice(-2);
      if (!classes.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(selecteur))) continue;
      for (const [, px] of corps.matchAll(/(?:^|[;\s])(?:min-)?width:\s*(\d+)px/g))
        expect(Number(px), selecteur.trim()).toBeLessThanOrEqual(320);
    }
  });
});
