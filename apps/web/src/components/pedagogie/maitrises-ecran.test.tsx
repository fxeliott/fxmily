import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { vueMaitrises, vueNiveau } from '@/lib/pedagogie/maitrises-vue';

import { NiveauEntree, TesMaitrises } from './maitrises-ecran';

/** The relief form of « Tes maîtrises » and of its block on the entry. Fictive gains only. */
const g = (cle: string, iso: string) => ({ cle, gagneLe: new Date(iso) });
const MAINTENANT = new Date('2026-03-01T12:00:00Z');
const INSTALLE = [
  g('palier:le-cadre:1', '2026-01-10T09:00:00Z'),
  g('palier:la-preparation:1', '2026-01-12T09:00:00Z'),
  g('niveau:installe', '2026-01-12T09:00:00Z'),
];
const LECTEUR = [
  ...INSTALLE,
  g('palier:le-cadre:2', '2026-02-02T09:00:00Z'),
  g('palier:la-preparation:2', '2026-02-03T09:00:00Z'),
  g('palier:le-risque-et-le-compte:1', '2026-02-05T09:00:00Z'),
  g('palier:la-lecture-du-marche:1', '2026-02-06T09:00:00Z'),
  g('niveau:lecteur-de-marche', '2026-02-06T09:00:00Z'),
];
const vue = (gains: typeof INSTALLE) =>
  vueMaitrises(gains, { maintenant: MAINTENANT, travailles: new Set(), revisionsArretees: false });
const etats = (gains: typeof INSTALLE, famille: string) =>
  vue(gains)
    .familles.find((f) => f.id === famille)!
    .paliers.map((p) => p.etat);

describe('le palier demande pour la prochaine etape', () => {
  it('sans gain : le palier I du cadre et de la preparation, rien d autre', () => {
    expect(etats([], 'le-cadre')).toEqual(['vise', 'pas-encore', 'apres', 'apres', 'apres']);
    expect(etats([], 'le-biais')).toEqual(['pas-encore', 'pas-encore', 'apres', 'apres', 'apres']);
  });

  it('Lecteur de marche : la famille qui attend ses captures n est jamais marquee demandee', () => {
    expect(etats(LECTEUR, 'le-biais')[0]).toBe('vise');
    expect(etats(LECTEUR, 'les-zones-et-l-entree')).toEqual([
      'pas-encore',
      'pas-encore',
      'apres',
      'apres',
      'apres',
    ]);
    expect(etats(LECTEUR, 'le-risque-et-le-compte').slice(0, 2)).toEqual(['gagne', 'vise']);
  });

  it('les paliers gagnes de chaque famille, dans l ordre des familles, pour le relief', () => {
    expect(vueNiveau(LECTEUR, MAINTENANT).reliefs).toEqual([
      [1, 2],
      [1, 2],
      [1],
      [1],
      [],
      [],
      [],
      [],
    ]);
    expect(vueNiveau([], MAINTENANT).reliefs).toEqual([[], [], [], [], [], [], [], []]);
  });
});

describe('le bloc Ton niveau de l entree', () => {
  it('son nom, la prochaine etape, le lien, et un petit relief de huit lignes, une crete par famille gagnee', () => {
    const html = renderToStaticMarkup(<NiveauEntree vue={vueNiveau(INSTALLE, MAINTENANT)} />);
    expect(html).toContain(COPY['maitrises.niveau.installe']);
    expect(html).toContain(COPY['maitrises.entree.lien']);
    expect(html.split('class="fx-mt-mini-ligne"').length - 1).toBe(8);
    expect(html.split('class="fx-mt-mini-crete"').length - 1).toBe(2);
    expect(html).not.toMatch(/<script|<canvas/);
  });
});

describe('la page en forme de relief', () => {
  it('le palier demande se dit dans la famille ouverte, une fois par palier marque', () => {
    const html = renderToStaticMarkup(<TesMaitrises vue={vue(INSTALLE)} />);
    expect(html.split(COPY['maitrises.palier.vise']).length - 1).toBe(4);
    expect(html.split('role="list"').length - 1).toBeGreaterThanOrEqual(8);
  });
});
