import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { REGISTRE } from '.';
import { Schema, TRACES } from './deux-traces';

// The register holds every drawing, and one of them calls a server action, out of reach of a test.
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));

const LIGNES = ['Un.', 'Deux.', 'Regarde les deux.'];
const html = renderToStaticMarkup(
  <Schema id="deux-traces" lignes={LIGNES} texte="" attributs={{}} carte={1} videoId={null} />,
);
const [gauche, droite] = TRACES;
const haut = (t: (typeof TRACES)[number], k: number) => -t[k]![1];

describe('deux traces : ses deux formes, point pour point', () => {
  it('le registre le connait, chaque nom et la legende viennent du bloc', () => {
    expect(REGISTRE['deux-traces']).toBe(Schema);
    for (const l of LIGNES) expect(html).toContain(l);
    expect(html.match(/<polyline/g)).toHaveLength(2);
    expect(html).not.toContain('data-stub');
  });

  it('a la meme echelle : autant de hauteur montree pour les deux, la largeur suit le trace', () => {
    const vues = [...html.matchAll(/viewBox="([^"]+)"/g)].map((m) => m[1]!.split(' ').map(Number));
    expect(vues).toHaveLength(2);
    expect(vues[0]![3]).toBe(vues[1]![3]);
    expect(vues[0]![1]).toBe(vues[1]![1]);
    const large = (t: (typeof TRACES)[number]) => t.at(-1)![0] - t[0]![0];
    expect(vues[0]![2]! - vues[1]![2]!).toBe(large(gauche) - large(droite));
  });

  /** The rank of the lowest point between two others. */
  const creuxEntre = (t: (typeof TRACES)[number], de: number, a: number) => {
    const y = t.slice(de, a + 1).map(([, v]) => v);
    return de + y.indexOf(Math.max(...y));
  };

  it('le premier : deux poussees d un seul trait, deux corrections par petites marches', () => {
    const [sommet, second] = [1, 13];
    expect(haut(gauche, second)).toBe(Math.max(...gauche.map(([, y]) => -y)));
    expect(haut(gauche, sommet)).toBe(Math.max(...gauche.slice(0, second).map(([, y]) => -y)));
    const creux = creuxEntre(gauche, sommet, second);
    expect(second - creux).toBe(1);
    expect(creux - sommet).toBeGreaterThan(8);
    expect(gauche.length - 1 - second).toBeGreaterThan(8);
  });

  it('le second : une correction d un trait, une poussee par marches qui reste sous le sommet', () => {
    const [sommet, second, fin] = [3, droite.length - 2, droite.length - 1];
    expect(haut(droite, sommet)).toBe(Math.max(...droite.map(([, y]) => -y)));
    const creux = creuxEntre(droite, sommet, second);
    expect(creux - sommet).toBe(1);
    expect(second - creux).toBeGreaterThan(10);
    expect(haut(droite, second)).toBe(Math.max(...droite.slice(creux).map(([, y]) => -y)));
    expect(haut(droite, second)).toBeLessThan(haut(droite, sommet));
    expect(fin - second).toBe(1);
  });
});
