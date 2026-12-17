// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { ComponentType } from 'react';

import type { SchemaProps } from './commun';
import { Schema as Baisse } from './baisse-a-mesurer';
import { Schema as Poussee } from './poussee-reportee';
import { Schema as Respiration } from './respiration-du-marche';
import { Schema as Pommes } from './route-des-pommes';
import { Schema as Terrain } from './terrain-puis-strategie';

/**
 * A step of the hand styles again what it moves, never the hundred pieces of a market: what the hand does not move is
 * given every number of it as a constant by the sheet, above it. Read here: what a step really writes, and what the sheet
 * gives back.
 */
const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
  'utf8',
).replace(/\/\*[^]*?\*\//g, '');
/** The rules that give numbers back: their selectors, the numbers they name. */
const RENDUS = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(([, s = '', corps = '']) => ({
    selecteurs: s.split(/,\s*(?=\[data-formation\])/).map((x) => x.trim()),
    noms: [...corps.matchAll(/(--fx-[a-z0-9-]+):/g)].map((m) => m[1]!),
  }))
  .filter(({ selecteurs }) => selecteurs.some((s) => s.includes('.fx-sans-main')));
/** What the sheet makes of the time itself, above the drawing: every piece under it reads it too. */
const DU_TEMPS = ['--fx-t', '--fx-main-x', '--fx-main-tenu'];

const DESSINS: Record<
  string,
  {
    Schema: ComponentType<SchemaProps>;
    lignes: string[];
    /** Its pieces that do not move, each with the numbers it does read: they change seldom. */
    immobiles: Record<string, string[]>;
    aussi?: string[];
  }
> = {
  'route-des-pommes': {
    Schema: Pommes,
    lignes: ['Un : lieu a 3 euros, puis autre lieu a 10 euros.', 'Deux : zone A puis zone B.'],
    immobiles: {
      '.fx-bougies-sens': [],
      '.fx-pommes-point': [],
      '.fx-pommes-mot': [],
      '.fx-pommes-route path': [],
    },
  },
  'terrain-puis-strategie': {
    Schema: Terrain,
    lignes: ['Un : a.', 'Deux : b.', 'Trois : c, ou d.'],
    immobiles: {
      '.fx-bougies-sens': [],
      '.fx-terrain-flou path': [],
      '.fx-terrain-point': [],
      '.fx-terrain-bout': ['--fx-terrain-bout'],
    },
  },
  'baisse-a-mesurer': {
    Schema: Baisse,
    lignes: ['Une suite fictive.', 'Regle : un pas.'],
    immobiles: { '.fx-bougies-sens': [], '.fx-mesurer-echelle > span': [] },
  },
  'poussee-reportee': {
    Schema: Poussee,
    lignes: ['Un.', 'Deux, trois.', 'Quatre, cinq.', 'Six.'],
    immobiles: {
      '.fx-bougies-sens': [],
      '.fx-reporte-bas': [],
      '.fx-reporte-zone': ['--fx-reporte-zone', '--fx-reporte-loin'],
    },
  },
  'respiration-du-marche': {
    Schema: Respiration,
    lignes: ['Un, deux, trois.', 'Quatre, cinq, six.'],
    immobiles: {
      '.fx-bougies-sens': [],
      '.fx-souffle-air path': [],
      '.fx-souffle-air stop': [],
      '.fx-souffle-mots > li': ['--fx-souffle-mot-1', '--fx-souffle-mot-2'],
    },
    aussi: ['--fx-souffle-fond'],
  },
};

function poser(id: string) {
  const { Schema, lignes } = DESSINS[id]!;
  const { container } = render(
    <div data-formation="">
      <Schema id={id} lignes={lignes} texte="" attributs={{}} carte={4} videoId={null} />
    </div>,
  );
  const regle = container.querySelector<HTMLInputElement>('input[type="range"]')!;
  return {
    container,
    tenirA: (t: number) => fireEvent.input(regle, { target: { value: String(t * 100) } }),
  };
}
/** Everything above a piece, up to the page. */
const dessus = (e: Element) => {
  const l: Element[] = [];
  for (let p = e.parentElement; p; p = p.parentElement) l.push(p);
  return l;
};
const nombres = (e: Element) =>
  Object.fromEntries(
    [...(e as HTMLElement).style]
      .filter((n) => n.startsWith('--fx-'))
      .map((n) => [n, (e as HTMLElement).style.getPropertyValue(n)]),
  );

afterEach(cleanup);

describe('ce que la main ne bouge pas', () => {
  it('aucun nombre de la main ne va jusqu a lui, dans aucun des cinq dessins', () => {
    for (const [id, { immobiles, aussi = [] }] of Object.entries(DESSINS)) {
      const c = poser(id);
      for (const [selecteur, lus] of Object.entries(immobiles)) {
        const pieces = [...c.container.querySelectorAll(selecteur)];
        expect([selecteur, pieces.length > 0]).toEqual([selecteur, true]);
        for (const piece of pieces) {
          // Every number a step of the hand changes above this piece, wherever it is written.
          const ecrits = new Set([...DU_TEMPS, ...aussi]);
          let avant: Record<string, string>[] | null = null;
          for (const t of [0, 0.2, 0.4, 0.6, 0.8, 0.9, 1]) {
            c.tenirA(t);
            const la = dessus(piece).map(nombres);
            la.forEach((n, k) => {
              for (const [nom, v] of Object.entries(n))
                if (avant && avant[k]?.[nom] !== v) ecrits.add(nom);
            });
            avant = la;
          }
          const rendus = new Set(
            RENDUS.filter(({ selecteurs }) =>
              dessus(piece).some((e) => selecteurs.some((s) => e.matches(s))),
            ).flatMap(({ noms }) => noms),
          );
          const passent = [...ecrits].filter((n) => !rendus.has(n) && !lus.includes(n));
          expect([selecteur, passent]).toEqual([selecteur, []]);
          // What a piece does read is not taken from it.
          expect([selecteur, lus.filter((n) => rendus.has(n))]).toEqual([selecteur, []]);
        }
      }
    }
  });

  it('un groupe de pieces n a pas de boite : il ne change pas leur place', () => {
    expect(CSS).toMatch(
      /\[data-formation\] \.fx-sans-main\[data-groupe\] \{\s*display: contents;\s*\}/,
    );
    const groupes = Object.keys(DESSINS).map((id) => {
      const c = poser(id);
      return [...c.container.querySelectorAll('[data-groupe]')].map((e) =>
        e.classList.contains('fx-sans-main'),
      );
    });
    expect(groupes.map((g) => g.length)).toEqual([2, 2, 0, 2, 0]);
    expect(groupes.flat()).toEqual([true, true, true, true, true, true]);
  });

  it('la main garde les siens : son halo, son rond, sa ligne ne sont pas dans un groupe', () => {
    for (const id of Object.keys(DESSINS)) {
      const c = poser(id);
      const main = [...c.container.querySelectorAll('.fx-main-halo, .fx-main-fil, .fx-main-bout')];
      expect([id, main.length > 1]).toEqual([id, true]);
      expect([id, main.filter((e) => e.closest('.fx-sans-main')).length]).toEqual([id, 0]);
    }
  });

  it('ce que la main fait bouger n est dans aucun groupe immobile', () => {
    const BOUGENT = [
      '.fx-pommes-route',
      '.fx-terrain-flou',
      '.fx-terrain-net',
      '.fx-mesurer-lue',
      ".fx-souffle-air[data-part='corps']",
      ".fx-souffle-air[data-part='fil']",
    ];
    const vus = new Set<string>();
    for (const id of Object.keys(DESSINS)) {
      const c = poser(id);
      for (const p of BOUGENT)
        for (const e of c.container.querySelectorAll(p)) {
          vus.add(p);
          expect([p, e.closest('.fx-sans-main')]).toEqual([p, null]);
        }
    }
    // Each of them is drawn by one of these drawings: a piece renamed would leave its check without an object.
    expect([...vus].sort()).toEqual([...BOUGENT].sort());
  });

  it('les mots de la respiration viennent chacun a son heure, et sans script tous sont la', () => {
    const c = poser('respiration-du-marche');
    const mots = [...c.container.querySelectorAll<HTMLElement>('.fx-souffle-mots')];
    const a = (t: number) => {
      c.tenirA(t);
      return mots.map((m) =>
        [1, 2].map((k) => Number(m.style.getPropertyValue(`--fx-souffle-mot-${k}`))),
      );
    };
    expect(a(0.36)).toEqual([
      [0, 0],
      [0, 0],
    ]);
    expect(a(0.41)[0]![0]).toBeCloseTo(0.5, 2);
    expect(a(0.6)).toEqual([
      [1, 0],
      [1, 0],
    ]);
    expect(a(0.66)[1]![1]).toBeCloseTo(0.5, 2);
    expect(a(1)).toEqual([
      [1, 1],
      [1, 1],
    ]);
    for (const k of [1, 2])
      expect(CSS).toMatch(
        new RegExp(
          `\\.fx-souffle-mots > \\[data-phase='${k}'\\] \\{\\s*opacity: var\\(--fx-souffle-mot-${k}, 1\\);`,
        ),
      );
  });
});
