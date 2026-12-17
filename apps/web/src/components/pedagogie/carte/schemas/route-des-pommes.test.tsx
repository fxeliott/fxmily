// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  BANQUE,
  BOUGIES,
  DEPARTS,
  LONGUEUR,
  MARCHAND,
  ZONE_A,
  ZONE_B,
  prix,
} from '@/lib/pedagogie/gravure/route-des-pommes';

import { Schema } from './route-des-pommes';

/** Fictive lines only: the words of the drawing are pieces of its own lines. */
const LIGNES = [
  'Sur la piste : le fictif à 4 euros, puis la caisse fictive à 9 euros.',
  "Sur un dessin : le prix va d'une zone C à une zone D, puis revient vers D.",
];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="route-des-pommes"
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

describe('la route des pommes', () => {
  it('au repos tout est la : la route des deux jours, les deux zones, le marche entier', () => {
    const c = poser();
    expect(c.regle.value).toBe('100');
    expect(c.formees()).toBe(BOUGIES.length);
    expect(c.tous('.fx-pommes-zone').map((z) => Number.parseFloat(z.style.top))).toEqual([
      100 - ZONE_A.haut,
      100 - ZONE_B.haut,
    ]);
    expect(c.tous('[data-route="toute"] path').length).toBe(2);
    expect(c.tous('[data-route="devant"] path').length).toBe(2);
    expect(c.q('.fx-pommes-dessin')!.style.getPropertyValue('--fx-main-fin')).toBe(
      `${prix(100).toFixed(2)}%`,
    );
  });

  it('le marchand est deux fois a la meme hauteur, la banque une seule : la seconde n est pas dessinee', () => {
    const points = poser()
      .tous('.fx-pommes-point')
      .map((e) => [e.dataset['lieu'], ...[e.style.left, e.style.top].map(Number.parseFloat)]);
    expect(points).toEqual([
      ['marchand', DEPARTS[0], 100 - MARCHAND],
      ['banque', DEPARTS[0] + LONGUEUR, 100 - BANQUE],
      ['marchand', DEPARTS[1], 100 - MARCHAND],
    ]);
  });

  it('chaque nom de la route est a son point', () => {
    const c = poser();
    const x = (m: string) => Number.parseFloat(c.q(`[data-mot="${m}"]`)!.style.left);
    expect([x('marchand'), x('banque')]).toEqual([DEPARTS[0], DEPARTS[0] + LONGUEUR]);
  });

  it('une ligne sans deux points garde ses lettres (la route)', () => {
    const c = poser(['Le fictif à 4 euros, puis la caisse à 9 euros.', LIGNES[1]!]);
    expect(c.tous('.fx-pommes-mot').map((m) => m.textContent)[0]).toBe('Le fictif à 4 euros');
  });

  it('ses mots sont des morceaux de ses lignes, rien d autre', () => {
    const c = poser();
    expect(c.tous('.fx-pommes-mot').map((m) => m.textContent)).toEqual([
      'le fictif à 4 euros',
      'zone C',
      'la caisse fictive à 9 euros',
      'zone D',
    ]);
    expect(c.tous('.fx-pommes-prix').map((m) => m.textContent)).toEqual(['à 4 euros', 'à 9 euros']);
  });

  it('sans ligne il ne dessine aucun mot', () => {
    expect(
      poser([])
        .tous('.fx-pommes-mot')
        .filter((m) => m.textContent).length,
    ).toBe(0);
  });

  it('la main mene le prix, et chaque zone ne s eclaire que la ou il passe', () => {
    const c = poser();
    const lu = (t: number) => {
      c.tenirA(t);
      const v = (n: string) => Number.parseFloat(c.tenue.style.getPropertyValue(n));
      return [v('--fx-main-y'), v('--fx-pommes-a'), v('--fx-pommes-b')];
    };
    expect(lu(0)).toEqual([100 - MARCHAND, 1, 0]);
    expect(lu(12 / 32)).toEqual([100 - BANQUE, 0, 1]);
    expect(c.formees()).toBe(12);
    expect(lu(24 / 32).slice(1)).toEqual([1, 0]);
    expect(lu(1)[0]).toBeCloseTo(prix(100), 1);
    expect(c.formees()).toBe(BOUGIES.length);
  });

  it('une bougie a venir est la, pas formee : le dessin n est jamais vide', () => {
    const c = poser();
    c.tenirA(0);
    expect(c.formees()).toBe(0);
    expect(c.tous('.fx-bougie').length).toBe(BOUGIES.length);
  });

  it('la poignee est decrite par les deux phrases, et le dessin ne les relit pas', () => {
    const c = poser();
    const ids = c.regle.getAttribute('aria-describedby')!.split(' ');
    expect(ids.map((i) => document.getElementById(i)!.textContent!.replace(/\s/g, ' '))).toEqual(
      LIGNES,
    );
    expect(c.q('.fx-pommes-dessin')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('la lumiere de la main est derriere les bougies, son repere devant (la route)', () => {
    const c = poser();
    const [halo, marche, bout] = ['.fx-main-halo', '.fx-m25b-marche', '.fx-main-bout'].map(
      (s) => c.q(s)!,
    );
    const suit = (a: Element, b: Element) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect([suit(halo!, marche!), suit(marche!, bout!)]).toEqual([true, true]);
  });
});
