// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { BOUGIES, CHAMP, TRAITS } from '@/lib/pedagogie/gravure/baisse-a-mesurer';
import { prixA } from '@/lib/pedagogie/gravure/m4a-marche';

import { Schema } from './baisse-a-mesurer';

/** Fictive lines only. */
const LIGNES = ['Une suite fictive, sans rien dessus.', 'Regle : un pas tous les pas.'];

function poser() {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="baisse-a-mesurer"
        lignes={LIGNES}
        texte=""
        attributs={{}}
        carte={4}
        videoId={null}
      />
    </div>,
  );
  const regle = container.querySelector<HTMLInputElement>('input[type="range"]')!;
  return {
    container,
    champ: container.querySelector<HTMLElement>('.fx-mesurer-champ')!,
    tenirA: (t: number) => fireEvent.input(regle, { target: { value: String(t * 100) } }),
    pales: () => container.querySelectorAll('.fx-bougie[data-la="0"]').length,
  };
}

afterEach(cleanup);

describe('la baisse a mesurer', () => {
  it('au repos toutes les bougies, toute l echelle, aucun nombre et aucune mesure', () => {
    const c = poser();
    expect(c.container.querySelectorAll('.fx-bougie').length).toBe(BOUGIES.length);
    expect(c.pales()).toBe(0);
    expect(c.container.querySelectorAll('[data-echelle="encre"] > span').length).toBe(
      TRAITS.length,
    );
    expect([c.champ.textContent, c.champ.getAttribute('aria-hidden')]).toEqual(['', 'true']);
  });

  it('sous la main la lecture est au prix, a chaque pas', () => {
    const c = poser();
    for (const t of [0.1, 6 / 29, 0.6, 1]) {
      c.tenirA(t);
      expect(Number.parseFloat(c.champ.style.getPropertyValue('--fx-main-y'))).toBeCloseTo(
        (prixA(BOUGIES, t) / CHAMP.hauteur) * 100,
        1,
      );
    }
  });

  it('seule la ligne vers l echelle aide a lire : pas de faisceau debout', () => {
    const c = poser();
    expect(c.champ.querySelectorAll('.fx-main-fil').length).toBe(0);
    expect(c.champ.querySelectorAll('.fx-mesurer-lecture').length).toBe(1);
  });

  it('l echelle lue est l echelle meme, trait pour trait', () => {
    const c = poser();
    const traits = (sorte: string) =>
      [...c.container.querySelectorAll<HTMLElement>(`[data-echelle="${sorte}"] > span`)].map(
        (e) => e.style.top + String(e.dataset['long'] ?? '-'),
      );
    expect(traits('lue')).toEqual(traits('encre'));
    expect(traits('lue').length).toBe(TRAITS.length);
  });

  it('ce que la main n a pas atteint reste dans le dessin, entier, pour comparer', () => {
    const c = poser();
    c.tenirA(0.5);
    expect(c.pales()).toBe(14);
    const pale = c.container.querySelector('.fx-bougie[data-la="0"] rect')!;
    expect(Number.parseFloat(pale.getAttribute('height')!)).toBeGreaterThan(1);
  });

  it('la bougie qui se fait vient en fondu : jamais un moignon a cote du rond', () => {
    const c = poser();
    const nait = [14.05, 14.5, 14.95, 15.5].map((n) => {
      c.tenirA(n / BOUGIES.length);
      return Number(
        c.container
          .querySelector<SVGGElement>('.fx-bougie[data-la="en-cours"]')!
          .style.getPropertyValue('--fx-m4-nait'),
      );
    });
    expect(nait[0]!).toBeLessThan(0.02);
    expect(nait[0]!).toBeGreaterThan(0);
    expect(nait[1]!).toBeCloseTo(0.5, 2);
    expect(nait[2]!).toBeGreaterThan(0.98);
    c.tenirA(1);
    expect(
      [...c.container.querySelectorAll<SVGGElement>('.fx-bougie')].map((b) =>
        b.style.getPropertyValue('--fx-m4-nait'),
      ),
    ).toEqual(BOUGIES.map(() => ''));
  });

  it('la lumiere de la main est derriere les bougies, son rond devant', () => {
    const c = poser();
    const rangs = ['.fx-main-halo', '.fx-m4-bougies', '.fx-main-bout'].map((s) =>
      [...c.champ.children].indexOf(c.champ.querySelector(`:scope > ${s}`)!),
    );
    expect(rangs).toEqual([...rangs].sort((x, y) => x - y));
    expect(rangs.includes(-1)).toBe(false);
  });

  it('les mots du bloc, dans leur ordre, decrivent la poignee', () => {
    const c = poser();
    expect(
      [...c.container.querySelectorAll('.fx-mesurer-ligne')].map((l) =>
        l.textContent!.replace(/\s/g, ' '),
      ),
    ).toEqual(LIGNES);
    const id = c.container.querySelector('input')!.getAttribute('aria-describedby')!;
    expect(document.getElementById(id)!.textContent).toContain('Une suite fictive');
  });
});
