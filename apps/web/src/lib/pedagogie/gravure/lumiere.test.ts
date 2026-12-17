import { describe, expect, it } from 'vitest';

import {
  creerToilesLumiere,
  dessinerLumiere,
  dimensionnerLumiere,
  fouleLumiere,
  LOIN_LUMIERE,
  niveauLumiere,
  NIVEAUX_LUMIERE,
  perleDesEtapes,
  planLumiere,
  rangsLumiere,
  REGLAGES_LUMIERE,
  type ModeLumiere,
  type ReglagesLumiere,
} from './lumiere';

describe('perleDesEtapes : la perle du dessin a l etape atteinte du module', () => {
  it('part pres du bord, avance d une part egale a chaque etape faite, s arrete avant le bord', () => {
    expect(perleDesEtapes({ faites: 0, total: 5 })).toBeCloseTo(0.14);
    expect(perleDesEtapes({ faites: 2, total: 5 })).toBeCloseTo(0.14 + 0.72 * 0.4);
    expect(perleDesEtapes({ faites: 5, total: 5 })).toBeCloseTo(0.86);
  });
  it('un compte vide ou plus grand que le total ne sort jamais du dessin', () => {
    expect(perleDesEtapes({ faites: 0, total: 0 })).toBeCloseTo(0.14);
    expect(perleDesEtapes({ faites: 9, total: 5 })).toBeCloseTo(0.86);
    expect(perleDesEtapes({ faites: -1, total: 5 })).toBeCloseTo(0.14);
  });
});

type Appel = {
  readonly toile: string;
  readonly f: string;
  readonly args: readonly unknown[];
  readonly mode: unknown;
  readonly largeur: number;
  readonly alpha: number;
};

/** A fake canvas whose context keeps every call with the state it was made under. */
function fausseToile(nom: string, appels: Appel[], reglages: string[]) {
  const toile = { width: 0, height: 0, getContext: () => x } as unknown as HTMLCanvasElement;
  const etat: Record<string, unknown> = { globalAlpha: 1, lineWidth: 1, canvas: toile };
  const x = new Proxy(etat, {
    get: (o, cle: string) =>
      cle in o
        ? o[cle]
        : (...args: unknown[]) => {
            appels.push({
              toile: nom,
              f: cle,
              args,
              mode: o.globalCompositeOperation,
              largeur: Number(o.lineWidth),
              alpha: Number(o.globalAlpha),
            });
            return cle.startsWith('create') ? { addColorStop: () => undefined } : undefined;
          },
    set: (o, cle: string, v) => {
      reglages.push(`${nom}.${cle}`);
      o[cle] = v;
      return true;
    },
  });
  return toile;
}

function dessiner(
  mode: ModeLumiere,
  l: number,
  h: number,
  densite: number,
  r: ReglagesLumiere = REGLAGES_LUMIERE,
) {
  const appels: Appel[] = [];
  const reglages: string[] = [];
  let n = 0;
  const toiles = creerToilesLumiere(() => fausseToile(`t${n++}`, appels, reglages));
  const ecran = fausseToile('ecran', appels, reglages);
  ecran.width = Math.round(l * densite);
  ecran.height = Math.round(h * densite);
  dimensionnerLumiere(toiles, l, h, densite);
  dessinerLumiere(ecran.getContext('2d')!, toiles, l, h, densite, mode, r, 3);
  return { appels, reglages, toiles };
}

describe('la lumiere vivante', () => {
  it('en sombre elle ajoute la lumiere ; en clair elle pose une encre, jamais une lumiere ajoutee', () => {
    const sombre = dessiner('lumiere', 390, 470, 2).appels;
    expect(sombre.some((a) => a.f === 'stroke' && a.mode === 'lighter')).toBe(true);
    expect(
      sombre.some((a) => a.toile === 'ecran' && a.f === 'drawImage' && a.mode === 'lighter'),
    ).toBe(true);
    const clair = dessiner('encre', 390, 470, 2).appels;
    expect(clair.some((a) => a.mode === 'lighter')).toBe(false);
    expect(clair.some((a) => a.f === 'stroke' && a.mode === 'multiply')).toBe(true);
  });

  it('aucun filtre de toile : Safari sans ctx.filter dessine la meme chose', () => {
    for (const mode of ['lumiere', 'encre'] as const) {
      expect(dessiner(mode, 1180, 640, 2).reglages.filter((r) => r.endsWith('.filter'))).toEqual(
        [],
      );
    }
  });

  it('les lignes restent dans la hauteur du dessin, sur telephone comme sur ordinateur', () => {
    const accueil = { ...REGLAGES_LUMIERE, horizon: 0.3, chute: 0.52, perle: 0.27 };
    const carte = {
      ...REGLAGES_LUMIERE,
      horizon: 0.34,
      chute: 0.46,
      perle: 0.2,
      lignes: 64,
      halo: 0.8,
    };
    for (const [l, h, r] of [
      [390, 470, accueil],
      [1192, 640, accueil],
      [344, 190, carte],
    ] as const) {
      for (const a of dessiner('lumiere', l, h, 2, r).appels.filter(
        (v) => v.f === 'moveTo' || v.f === 'lineTo',
      )) {
        const [px, py] = a.args as [number, number];
        expect(px).toBeGreaterThanOrEqual(-0.03 * l);
        expect(px).toBeLessThanOrEqual(1.03 * l);
        expect(py).toBeGreaterThanOrEqual(0);
        expect(py).toBeLessThanOrEqual(h);
      }
    }
  });

  it('une ligne lointaine garde un pixel entier, sa lumiere baissee d autant', () => {
    const densite = 2;
    const { appels } = dessiner('lumiere', 390, 470, densite);
    // The far image is the second one made (net, loin, then the chains).
    const lointaines = appels.filter((a) => a.toile === 't1' && a.f === 'stroke');
    expect(lointaines.length).toBeGreaterThan(30);
    for (const a of lointaines) {
      expect(a.largeur).toBeGreaterThanOrEqual(LOIN_LUMIERE / densite);
      expect(a.alpha).toBeLessThanOrEqual(1);
    }
    expect(lointaines.some((a) => a.alpha < 1)).toBe(true);
  });

  it('les images de travail : la lointaine deux fois plus etroite, chaque niveau moitie du precedent', () => {
    const { toiles } = dessiner('lumiere', 390, 470, 2);
    expect([toiles.net.width, toiles.net.height]).toEqual([780, 940]);
    expect([toiles.loin.width, toiles.loin.height]).toEqual([390, 470]);
    expect(toiles.chaineNet.map((c) => c.width)).toEqual([390, 195, 98, 49, 25, 13, 7]);
    expect(toiles.chaineLoin.map((c) => c.width)).toEqual([195, 98, 49, 25, 13, 7, 4]);
    expect(toiles.chaineNet).toHaveLength(NIVEAUX_LUMIERE);
  });

  it('le flou se prend au niveau de son rayon, jamais hors de la chaine', () => {
    expect(niveauLumiere(30, 2)).toBe(5);
    expect(niveauLumiere(34, 1)).toBe(4);
    expect(niveauLumiere(7, 2)).toBe(3);
    expect(niveauLumiere(0.1, 1)).toBe(0);
    expect(niveauLumiere(10000, 2)).toBe(NIVEAUX_LUMIERE - 1);
  });

  it('les lignes de la foule sont inegalement espacees (des lignes egales dessinent une moire)', () => {
    const u = rangsLumiere(96);
    expect(u).toHaveLength(96);
    for (const v of u) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }
    const ecarts = new Set(u.slice(1).map((v, i) => (v - u[i]!).toFixed(4)));
    expect(ecarts.size).toBeGreaterThan(48);
  });

  it('la foule part du plan et tombe vers la droite', () => {
    const r = REGLAGES_LUMIERE;
    expect(Math.abs(fouleLumiere(r, 0.05, 0.9, 3) - planLumiere(r, 0.05, 3))).toBeLessThan(0.08);
    expect(fouleLumiere(r, 0.95, 0.9, 3) - planLumiere(r, 0.95, 3)).toBeGreaterThan(0.3);
  });
});
