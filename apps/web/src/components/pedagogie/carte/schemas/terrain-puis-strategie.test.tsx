// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { BOUGIES, CONFIRMATIONS } from '@/lib/pedagogie/gravure/terrain-puis-strategie';

import { Schema } from './terrain-puis-strategie';

/** Fictive lines only: the words of the drawing are pieces of its own lines. */
const LIGNES = ['Avant : lire.', 'Apres : agir.', 'Au bout : un fictif, ou rien.'];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="terrain-puis-strategie"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={4}
        videoId={null}
      />
    </div>,
  );
  const q = (s: string) => container.querySelector<HTMLElement>(s);
  const regle = q('input[type="range"]') as HTMLInputElement;
  return {
    container,
    q,
    tous: (s: string) => [...container.querySelectorAll<HTMLElement>(s)],
    regle,
    tenue: q('.fx-tenue')!,
    tenirA: (t: number) => fireEvent.input(regle, { target: { value: String(t * 100) } }),
    formees: (s = '') =>
      [...container.querySelectorAll<SVGGElement>(`${s} .fx-bougie`)].filter(
        (e) => Number(e.style.getPropertyValue('--p')) === 1,
      ).length,
  };
}

afterEach(cleanup);

describe('le terrain puis la strategie', () => {
  it('au repos tout est la : le marche lu, ses confirmations, les deux bouts', () => {
    const c = poser();
    expect(c.tous('.fx-terrain-net .fx-bougie').length).toBe(BOUGIES.length);
    expect(c.tous('.fx-terrain-flou .fx-bougie').length).toBe(0);
    expect(c.tous('.fx-terrain-point').length).toBe(CONFIRMATIONS.length);
    expect(c.tous('.fx-terrain-bout').map((e) => e.dataset['bout'])).toEqual([
      'position',
      'aucune',
    ]);
  });

  it('les deux bouts sont a egalite : rien ne les distingue que leur place et leur rond, une seule lumiere sur les deux', () => {
    const c = poser();
    const [a, b] = c.tous('.fx-terrain-bout');
    expect([a!.style.length, b!.style.length]).toEqual([1, 1]);
    expect(c.tous('.fx-terrain-rond').length).toBe(2);
    const [ya, yb] = [a!, b!].map((e) => Number.parseFloat(e.style.top));
    const lumieres = c.tous('.fx-terrain-lumiere').map((e) => Number.parseFloat(e.style.top));
    expect(lumieres).toEqual([(ya! + yb!) / 2]);
    expect(c.tous('.fx-terrain-dessin path').length).toBe(1);
  });

  it('une ligne sans deux points garde ses lettres (le terrain)', () => {
    const c = poser(['Avant.', 'Apres.', 'Un fictif, ou rien.']);
    expect(c.tous('.fx-terrain-mot').map((m) => m.textContent)).toEqual(['Un fictif', 'rien']);
  });

  it('ses deux mots sont les deux bouts de sa derniere ligne', () => {
    expect(
      poser()
        .tous('.fx-terrain-mot')
        .map((m) => m.textContent),
    ).toEqual(['un fictif', 'rien']);
  });

  it('les confirmations viennent une a une, aucune sur ce qui n est pas lu', () => {
    const c = poser();
    const la = (t: number) => {
      c.tenirA(t);
      return c
        .tous('.fx-terrain-point')
        .filter((e) => Number(e.style.getPropertyValue('--fx-terrain-la')) > 0.5).length;
    };
    expect([0, 0.4, 0.5, 0.74, 0.8].map(la)).toEqual([0, 0, 1, 2, 3]);
  });

  it('les deux mots viennent ensemble, au bout', () => {
    const c = poser();
    const bout = (t: number) => {
      c.tenirA(t);
      return Number(c.tenue.style.getPropertyValue('--fx-terrain-bout'));
    };
    expect([bout(0.8), bout(1)]).toEqual([0, 1]);
  });

  it('le rond tenu ne s efface qu a la fin, et son faisceau quitte la glissiere avant les mots', () => {
    const c = poser();
    const v = (t: number, nom: string) => {
      c.tenirA(t);
      return Number(c.tenue.style.getPropertyValue(nom));
    };
    expect([0.3, 0.7, 0.9].map((t) => v(t, '--fx-main-la'))).toEqual([1, 1, 1]);
    expect(v(1, '--fx-main-la')).toBe(0);
    expect([0.3, 0.64, 0.9].map((t) => v(t, '--fx-terrain-monte'))).toEqual([0, 1, 1]);
  });

  it('le marche a lire est un fil d encre, pas une trace', () => {
    const c = poser();
    expect(c.tous('.fx-terrain-flou path').length).toBe(1);
    expect(c.tous('.fx-m25b-trace')).toEqual([]);
  });

  it('les phrases s allument dans leur ordre', () => {
    const c = poser();
    const dites = (t: number) => {
      c.tenirA(t);
      return c.tous('.fx-terrain-dit').map((e) => e.dataset['dit']);
    };
    expect(dites(0.1)).toEqual(['1', '0', '0']);
    expect(dites(0.5)).toEqual(['1', '1', '0']);
    expect(dites(1)).toEqual(['1', '1', '1']);
  });

  it('la lumiere de la main est derriere les bougies, son repere devant (le terrain)', () => {
    const c = poser();
    const [halo, marche, bout] = ['.fx-main-halo', '.fx-m25b-marche', '.fx-main-bout'].map(
      (s) => c.q(s)!,
    );
    const suit = (a: Element, b: Element) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect([suit(halo!, marche!), suit(marche!, bout!)]).toEqual([true, true]);
  });
});
