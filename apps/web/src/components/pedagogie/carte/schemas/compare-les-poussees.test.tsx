// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  marcheAComparer,
  MAX,
  prochaine,
  type Reponse,
  type Sorte,
  type Taille,
  type Vu,
} from '@/lib/pedagogie/compare-les-poussees';
import { COPY } from '@/lib/pedagogie/copy';

import { Schema } from './compare-les-poussees';

/** Fictitious words only: no word of a real card. */
const LIGNES = ['Hauteur : la règle du haut.', "Allure : la règle de l'allure."];
const T = (cle: string) =>
  COPY[`schema.compare-les-poussees.${cle}` as keyof typeof COPY] as string;

let maintenant = 1000;
let tirages: number[] = [];
beforeEach(() => {
  maintenant = 1000;
  tirages = [];
  vi.spyOn(performance, 'now').mockImplementation(() => maintenant);
  vi.spyOn(Math, 'random').mockImplementation(() => tirages.shift() ?? 0.3);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const element = (lignes: readonly string[]) => (
  <Schema
    id="compare-les-poussees"
    lignes={lignes}
    texte={lignes.join('\n')}
    attributs={{ id: 'compare-les-poussees' }}
    carte={1}
    videoId={null}
  />
);
/** The draw that asks this pair first: the pair, then the market. */
const hasard = (p: Reponse) => {
  for (let r = 0.01; r < 1; r += 0.01) {
    const q = prochaine([], r);
    if (q.taille === p.taille && q.forme === p.forme) return r;
  }
  throw new Error('no draw');
};
const monter = (...r: number[]) => {
  tirages = [...r];
  const { container } = render(element(LIGNES));
  const tous = (s: string) => [...container.querySelectorAll<HTMLElement>(s)];
  const bouton = (nom: string) => within(container).getByRole('button', { name: nom });
  return {
    container,
    tous,
    bouton,
    texte: (s: string) => container.querySelector(s)?.textContent ?? null,
    presser: (nom: string, ms = 1000) => {
      maintenant += ms;
      act(() => {
        fireEvent.click(bouton(nom));
      });
    },
  };
};
const MOINS: Reponse = { taille: 'moins', forme: 'structurees' };
const G = 0.4;

describe('« Compare les poussées »', () => {
  it('asks on a market: three numbers, two lines named by the block, nothing measured', () => {
    const d = monter(hasard(MOINS), G);
    expect(d.tous('.fx-compare-rang').map((x) => x.textContent)).toEqual(['1', '2', '3']);
    expect(within(d.container).getByRole('group', { name: 'Hauteur' })).not.toBeNull();
    expect(within(d.container).getByRole('group', { name: 'Allure' })).not.toBeNull();
    expect(d.tous('.fx-compare-mesure, .fx-compare-recul, [data-bonne]')).toHaveLength(0);
    expect(d.texte('.fx-oeil-verdict')).toBeNull();
    expect(d.container.querySelector('.fx-compare-champ')!.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });

  it('one line answered is not an answer: he can change it, and the second one ends the question', () => {
    const d = monter(hasard(MOINS), G);
    d.presser(T('taille.plus'));
    d.presser(T('taille.moins'));
    expect(d.bouton(T('taille.moins')).getAttribute('aria-pressed')).toBe('true');
    expect(d.bouton(T('taille.plus')).getAttribute('aria-pressed')).toBe('false');
    expect(d.tous('.fx-compare-mesure')).toHaveLength(0);
    d.presser(T('forme.structurees'));
    expect(d.texte('.fx-oeil-verdict')).toBe(T('juste'));
  });

  it('then each push is measured in pips, each candle of the other camp is ringed, and the two lines are said together', () => {
    const m = marcheAComparer(MOINS, Math.floor(G * 2 ** 31));
    const d = monter(hasard(MOINS), G);
    d.presser(T('taille.egales'));
    d.presser(T('forme.structurees'));
    expect(d.tous('.fx-compare-mesure').map((x) => x.textContent)).toEqual(
      m.poussees.map((p) => `${p.pips}\u00a0pips`),
    );
    expect(d.tous('.fx-compare-recul')).toHaveLength(3);
    // One line right, the other not: the right ones are lit, whatever he chose.
    expect(d.texte('.fx-oeil-verdict')).toBe(T('pas-encore'));
    expect(d.tous('[data-bonne]').map((x) => x.textContent)).toEqual([
      T('taille.moins'),
      T('forme.structurees'),
    ]);
    const dit = d.texte('.fx-oeil-pourquoi')!;
    expect(dit).toMatch(/^Deux indices/u);
    expect(dit).toContain(`Les ${m.camp} s'essoufflent`);
    expect(dit).not.toMatch(/[{}]/u);
  });

  it('once answered, a press on a line changes nothing', () => {
    const d = monter(hasard(MOINS), G);
    d.presser(T('taille.plus'));
    d.presser(T('forme.structurees'));
    d.presser(T('taille.moins'));
    expect(d.texte('.fx-oeil-verdict')).toBe(T('pas-encore'));
    expect(d.bouton(T('taille.plus')).getAttribute('aria-pressed')).toBe('true');
  });

  it.each(
    (['moins', 'egales', 'plus'] as const).flatMap((taille) =>
      (['directes', 'structurees'] as const).map((forme) => [taille, forme] as const),
    ),
  )(
    '%s, %s: right when both are said, and its sentence is whole',
    (taille: Taille, forme: Sorte) => {
      const d = monter(hasard({ taille, forme }), G);
      d.presser(T(`taille.${taille}`));
      d.presser(T(`forme.${forme}`));
      expect(d.container.querySelector('.fx-oeil-verdict')!.hasAttribute('data-juste')).toBe(true);
      expect(d.texte('.fx-oeil-pourquoi')).not.toMatch(/[{}]/u);
      // Two clues only when the pushes shrink and are held back: never a strong word on one clue.
      expect(/^Deux indices/u.test(d.texte('.fx-oeil-pourquoi')!)).toBe(
        taille === 'moins' && forme === 'structurees',
      );
    },
  );

  it('who cannot see the chart hears each push, its pips and its small pull-backs, never the answer', () => {
    const m = marcheAComparer(MOINS, Math.floor(G * 2 ** 31));
    const d = monter(hasard(MOINS), G);
    const mots = d.texte('.fx-oeil-question .sr-only')!;
    for (const p of m.poussees) expect(mots).toContain(`${p.pips} pips`);
    expect(mots).toMatch(/d'un trait.*petit recul.*2 petits reculs/u);
    for (const cle of ['taille.moins', 'forme.structurees']) expect(mots).not.toContain(T(cle));
  });

  it('the press that answers never takes the next market, and the focus follows his gesture only', () => {
    const d = monter(hasard(MOINS), G);
    expect(document.activeElement).toBe(document.body);
    d.presser(T('taille.moins'));
    d.presser(T('forme.structurees'));
    expect(document.activeElement).toBe(d.container.querySelector('.fx-oeil-verdict'));
    d.presser(T('suivant'), 100);
    expect(d.texte('.fx-oeil-verdict')).not.toBeNull();
    d.presser(T('suivant'));
    expect(d.texte('.fx-oeil-verdict')).toBeNull();
    expect(document.activeElement).toBe(d.container.querySelector('.fx-oeil-question'));
    expect(d.tous('[aria-pressed="true"]')).toHaveLength(0);
  });

  /** Plays the whole session: what he answers to each market. */
  const jouer = (n: number, dire: (vraie: Reponse) => Reponse) => {
    const d = monter();
    const vus: Vu[] = [];
    for (let i = 0; i < n; i++) {
      const vraie = prochaine(vus, 0.3);
      const dite = dire(vraie);
      d.presser(T(`taille.${dite.taille}`));
      d.presser(T(`forme.${dite.forme}`));
      vus.push({ juste: vraie, dite });
      d.presser(T(i < n - 1 ? 'suivant' : 'voir'));
    }
    return d;
  };

  it('three right in a row and it says so ; then he can start again', () => {
    const d = jouer(3, (v) => v);
    expect(d.texte('.fx-oeil-verdict')).toBe(T('fini'));
    d.presser(T('recommencer'));
    expect(d.texte('.fx-oeil-verdict')).toBeNull();
  });

  it('never three right: it stops, names the line he misses, and gives no mark', () => {
    const d = jouer(MAX, (v) => ({
      ...v,
      forme: v.forme === 'directes' ? 'structurees' : 'directes',
    }));
    expect(d.texte('.fx-oeil-verdict')).toBe(T('encore'));
    expect(d.texte('.fx-oeil-pourquoi')).toBe(T('faible.forme'));
    expect(d.texte('.fx-compare-reponse')).not.toMatch(/\d/u);
  });

  it('on the server: a market already measured, the two lines, no button', () => {
    const page = renderToStaticMarkup(element(LIGNES));
    expect(page).toContain('fx-compare-mesure');
    expect(page).not.toContain('<button');
    for (const l of LIGNES) expect(page).toContain(l.split(' : ')[1]!.replaceAll("'", '&#x27;'));
  });

  it.each([
    ['one line', LIGNES.slice(0, 1)],
    ['a line without its name', [LIGNES[0]!, 'Une phrase.']],
  ])('%s: the drawing stands aside', (_, lignes) => {
    const { container } = render(element(lignes));
    expect(container.querySelector('.fx-compare')).toBeNull();
  });
});
