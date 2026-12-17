// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { ParcoursVue } from '@/components/pedagogie/parcours-vue';
import type { CouvertureServie } from '@/lib/pedagogie/illustrations';
import { ORDRE, PUBLICATION, publication, type Publication } from '@/lib/pedagogie/parcours';
import { resumeParcours, stationsDuParcours } from '@/lib/pedagogie/vue-parcours';

/**
 * Every station shows its own object: a station passed or his own, its cover at the member's step (ground and lit
 * layers) ; a closed one (later in the chain, or not published) only the ground of its cover (its object unlit), never
 * one of its layers, whatever the index holds ; a module without a cover keeps the neutral plate. Here every module of
 * `ORDRE` gets a fictive cover with one lit layer: one image per theme for the ground, one per theme for the layer.
 */
const COUVERTURES = Object.fromEntries(
  ORDRE.map((id) => [
    id,
    {
      fond: { clair: `/fictif/${id}-clair.webp`, sombre: `/fictif/${id}-sombre.webp` },
      calques: [{ clair: `/fictif/${id}-p1-clair.webp`, sombre: `/fictif/${id}-p1-sombre.webp` }],
    } as unknown as CouvertureServie,
  ]),
);
const AVANT = { entreeVue: false, module: null, etape: null };
type Ou = Parameters<typeof stationsDuParcours>[0];

/** The number of images drawn in each of the seven stations, in the order of the path. */
function imagesParStation(p: Publication, ou: Ou = AVANT): number[] {
  const { container } = render(
    <ParcoursVue
      stations={stationsDuParcours(ou, p)}
      resume={resumeParcours(ou, p)}
      couvertures={COUVERTURES}
    />,
  );
  return [...container.querySelectorAll('.fx-route > li')].map(
    (li) => li.querySelectorAll('img').length,
  );
}

describe('les couvertures des stations : chaque module montre son objet, eteint tant qu il n est pas ouvert', () => {
  afterEach(cleanup);

  it('le module 1 seul (l etat reel) : sa station porte sa couverture et son calque, les six autres leur seul fond', () => {
    const images = imagesParStation(PUBLICATION);
    expect(images).toHaveLength(7);
    expect(images[0]).toBe(4);
    expect(images.slice(1)).toEqual([2, 2, 2, 2, 2, 2]);
  });

  it('modules 1 et 2 publies, le module 1 en cours : sa station seule porte son calque, le module 2 ferme son seul fond', () => {
    const images = imagesParStation(publication(ORDRE.slice(0, 2)));
    expect(images.slice(0, 2)).toEqual([4, 2]);
    expect(images.slice(2)).toEqual([2, 2, 2, 2, 2]);
  });

  it('le module 1 franchi, le module 2 en cours : leurs deux stations portent leur calque', () => {
    const p = publication(ORDRE.slice(0, 2));
    const ou: Ou = { entreeVue: true, module: ORDRE[1]!, etape: 'video' };
    expect(stationsDuParcours(ou, p).map((s) => s.etat)).toEqual([
      'fait',
      'courant',
      ...Array.from({ length: 5 }, () => 'a-venir'),
    ]);
    expect(imagesParStation(p, ou)).toEqual([4, 4, 2, 2, 2, 2, 2]);
  });

  it('un module non publie ne montre jamais un calque de sa couverture, seulement son fond', () => {
    const { container } = render(
      <ParcoursVue
        stations={stationsDuParcours(AVANT, PUBLICATION)}
        resume={resumeParcours(AVANT, PUBLICATION)}
        couvertures={COUVERTURES}
      />,
    );
    const stations = [...container.querySelectorAll('.fx-route > li')];
    const sources = (li: Element) =>
      [...li.querySelectorAll('img')].map((i) => i.getAttribute('src') ?? '');
    expect(sources(stations[0]!).some((s) => s.includes('-p1-'))).toBe(true);
    for (const li of stations.slice(1)) {
      expect(sources(li).some((s) => s.includes('-p1-'))).toBe(false);
      expect(sources(li)).toHaveLength(2);
    }
  });

  it('un module sans couverture garde la tuile neutre, sans aucune image', () => {
    const { container } = render(
      <ParcoursVue
        stations={stationsDuParcours(AVANT, PUBLICATION)}
        resume={resumeParcours(AVANT, PUBLICATION)}
        couvertures={{}}
      />,
    );
    expect(container.querySelectorAll('.fx-route img')).toHaveLength(0);
    expect(container.querySelectorAll('.fx-route .fx-tuile')).toHaveLength(7);
  });
  it('style A, sur l entree : la station en cours porte le dessin vivant a la place de sa vignette ; un module a venir, cache la, ne rend aucune image', () => {
    const { container } = render(
      <ParcoursVue
        stations={stationsDuParcours(AVANT, PUBLICATION)}
        resume={resumeParcours(AVANT, PUBLICATION)}
        couvertures={COUVERTURES}
        lumiere={{ horizon: 0.34, chute: 0.46, perle: 0.2, lignes: 64, halo: 0.8 }}
      />,
    );
    expect(container.querySelector('section.fx-parcours')?.hasAttribute('data-vivant')).toBe(true);
    const stations = [...container.querySelectorAll('.fx-route > li')];
    const courant = stations.filter((li) => li.getAttribute('data-etat') === 'courant');
    expect(courant).toHaveLength(1);
    const vignette = courant[0]!.querySelector('.fx-station-vignette');
    expect(vignette?.getAttribute('aria-hidden')).toBe('true');
    expect(vignette?.querySelectorAll('canvas.fx-lumiere.fx-station-lumiere')).toHaveLength(1);
    expect(courant[0]!.querySelectorAll('img')).toHaveLength(0);
    // One living drawing on the path, never one per station. The six others are to come (module 1 alone is
    // published): their vignette is hidden under data-vivant, so they render no image and no tile, nothing fetched.
    expect(container.querySelectorAll('canvas')).toHaveLength(1);
    const autres = stations.filter((l) => l !== courant[0]);
    expect(autres.map((li) => li.getAttribute('data-etat'))).toEqual(Array(6).fill('a-venir'));
    for (const li of autres) {
      expect(
        li.querySelectorAll('.fx-station-vignette img, .fx-station-vignette .fx-tuile'),
      ).toHaveLength(0);
    }
  });

  it('style A, un module plus loin dans la chaine (publie, pas encore ouvert) garde son fond ; seul un module a venir ne charge rien', () => {
    const p = publication(ORDRE.slice(0, 2));
    const { container } = render(
      <ParcoursVue
        stations={stationsDuParcours(AVANT, p)}
        resume={resumeParcours(AVANT, p)}
        couvertures={COUVERTURES}
        lumiere={{ horizon: 0.34, chute: 0.46, perle: 0.2, lignes: 64, halo: 0.8 }}
      />,
    );
    const stations = [...container.querySelectorAll('.fx-route > li')];
    expect(stations.map((li) => li.getAttribute('data-etat'))).toEqual([
      'courant',
      'plus-tard',
      ...Array(5).fill('a-venir'),
    ]);
    expect(stations.map((li) => li.querySelectorAll('img').length)).toEqual([0, 2, 0, 0, 0, 0, 0]);
  });

  it('sans reglage de lumiere (les autres ecrans), le parcours ne change pas : aucun dessin vivant, aucune marque', () => {
    const { container } = render(
      <ParcoursVue
        stations={stationsDuParcours(AVANT, PUBLICATION)}
        resume={resumeParcours(AVANT, PUBLICATION)}
        couvertures={COUVERTURES}
      />,
    );
    expect(container.querySelector('section.fx-parcours')?.hasAttribute('data-vivant')).toBe(false);
    expect(container.querySelectorAll('canvas')).toHaveLength(0);
  });

  it('les regles d un module ferme atteignent aussi l image de son illustration', () => {
    const feuille = readFileSync(
      path.join(import.meta.dirname, '..', '..', 'app', '(pedagogie)', 'formation.css'),
      'utf8',
    );
    // An illustration is span.fx-illu > img: a rule written for the image as a direct child of the vignette misses it.
    const regles = [
      ...feuille.matchAll(/([^{}]*\[data-etat='a-venir'\][^{}]*\.fx-station-vignette[^{}]*)\{/g),
    ]
      .map((m) => m[1]!.replace(/\s+/g, ' ').trim())
      .filter((sel) => /\bimg\b/.test(sel));
    expect(regles.length).toBeGreaterThan(0);
    for (const sel of regles) expect(sel, sel).not.toMatch(/>\s*img\b/);
  });
});
