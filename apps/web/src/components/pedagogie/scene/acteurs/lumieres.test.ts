// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import type { Donnees } from '@/lib/pedagogie/scene';

import { aise, creerHorloge, doux, droit, type Horloge } from '../horloge';
import { COULEURS, creerEtiquette, creerSvg, type Acteur, type Kit } from '../kit';
import { acteur } from './lumieres';

/** Three hives of a fictitious card, on a stage whose shape the trial chooses. */
const donnees = {
  noms: ['ruche une', 'ruche deux', 'ruche trois'],
  etats: {
    debut: { forme: 'carre', vient: true },
    ruches: { forme: 'trois', suit: 'ruches' },
    seule: { forme: 'carre', seul: true },
  },
} as unknown as Donnees;

let horloge: Horloge;
let [t, large] = [0, false];
let cadre = { g: 22, d: 298, h: 62, b: 172, barre: 52 };
let reponses: Record<string, unknown>;
let sur: HTMLElement;
let a: Acteur;
function monter() {
  document.body.innerHTML = '<svg></svg><div></div>';
  sur = document.querySelector('div')!;
  [t, reponses] = [0, {}];
  horloge = creerHorloge(() => false);
  a = acteur({
    svg: document.querySelector('svg')!,
    el: creerSvg,
    vit: horloge.vit,
    temps: horloge.temps,
    doux,
    aise,
    droit,
    large: () => large,
    clair: () => false,
    calme: () => true,
    cadre: () => cadre,
    reponses,
    donnees,
    couleurs: COULEURS,
    etiquette: (x, g) => creerEtiquette(sur, x, g),
  } as Partial<Kit> as Kit);
}
const passe = (ms: number) => {
  for (const fin = t + ms; t < fin; ) {
    horloge.avance((t += 40));
    a.peins(t);
  }
};
/** The middle of each group, and how far its lights go ; the last light of the hundred is of no group. */
const groupes = () => {
  const points = [...document.querySelectorAll('svg > g:last-of-type circle')].slice(0, 99);
  return [0, 1, 2].map((g) => {
    const la = points
      .filter((_, i) => i % 3 === g)
      .map((e) => [Number(e.getAttribute('cx')), Number(e.getAttribute('cy'))] as const);
    const [x, y] = [0, 1].map((k) => la.reduce((s, p) => s + p[k as 0 | 1], 0) / la.length) as [number, number]; // prettier-ignore
    return { x, y, r: Math.max(...la.map((p) => Math.hypot(p[0] - x, p[1] - y))), haut: Math.min(...la.map((p) => p[1])), bas: Math.max(...la.map((p) => p[1])) }; // prettier-ignore
  });
};
const nom = (texte: string) => {
  const e = [...sur.querySelectorAll<HTMLElement>('span')].find((x) => x.textContent === texte)!;
  const [x, y, part] = e.style.transform.match(/-?[\d.]+/g)!.map(Number) as number[];
  return { o: Number(e.style.opacity), x: x!, y: y!, part: part! };
};
const debout = { g: 22, d: 368, h: 92, b: 372, barre: 60 };

describe('cent lumieres, trois groupes', () => {
  beforeEach(() => {
    [large, cadre] = [false, { g: 22, d: 298, h: 62, b: 172, barre: 52 }];
  });

  it('en triangle quand la scene est haute, sur une ligne quand elle est large et basse', () => {
    cadre = debout;
    monter();
    a.etat('ruches', { entree: true, avant: 'debut' });
    passe(2600);
    const haute = groupes();
    expect(haute[2]!.y).toBeGreaterThan(haute[0]!.y + 100);
    cadre = { ...debout, b: 202 };
    passe(400);
    const basse = groupes();
    expect(Math.abs(basse[2]!.y - basse[0]!.y)).toBeLessThan(6);
    expect(basse.map((g) => Math.round((g.x - 22) / 34.6))).toEqual([2, 5, 8]);
    // Larger than its triangle would leave it, and whole in the image.
    expect(basse[0]!.r).toBeGreaterThan(38);
    for (const g of basse) expect([g.haut >= 92, g.bas <= 202]).toEqual([true, true]);
    cadre = debout;
    passe(400);
    expect(groupes()[2]!.y).toBeGreaterThan(haute[0]!.y + 100);
  });

  it('ne hesite pas entre les deux au bord du seuil', () => {
    cadre = { ...debout, b: 92 + 346 / 2.32 };
    monter();
    a.etat('ruches', { entree: true, avant: 'debut' });
    passe(2600);
    const la = groupes()[2]!.y;
    cadre = { ...debout, b: 92 + 346 / 2.2 };
    passe(400);
    expect(Math.abs(groupes()[2]!.y - la)).toBeLessThan(8);
  });

  it('sur une ligne etroite, seul le groupe choisi porte son nom, dans l image', () => {
    monter();
    a.etat('ruches', { entree: true, avant: 'debut' });
    passe(2600);
    expect(['ruche une', 'ruche deux', 'ruche trois'].map((x) => nom(x).o)).toEqual([0, 0, 0]);
    reponses['ruches'] = 2;
    a.etat('ruches', { choix: 2 });
    passe(600);
    expect(['ruche une', 'ruche deux', 'ruche trois'].map((x) => nom(x).o)).toEqual([0, 0, 1]);
    expect([nom('ruche trois').x, nom('ruche trois').part]).toEqual([298, -100]);
    expect(nom('ruche trois').y).toBeGreaterThan(groupes()[2]!.bas);
    expect(nom('ruche trois').y).toBeLessThan(172 + 4);
  });

  it('sur un grand ecran, chaque nom est sous son groupe', () => {
    [large, cadre] = [true, { g: 72, d: 1368, h: 120, b: 520, barre: 60 }];
    monter();
    a.etat('ruches', { entree: true, avant: 'debut' });
    passe(2600);
    const g = groupes();
    ['ruche une', 'ruche deux', 'ruche trois'].forEach((x, i) => {
      expect(nom(x).o).toBe(1);
      expect(nom(x).x).toBeCloseTo(72 + (1296 * (i + 0.5)) / 3, 0);
      // Under its last light, the light itself counted, half a line of letters away.
      const point = Number(
        document.querySelector('svg > g:last-of-type circle')!.getAttribute('r'),
      );
      expect(nom(x).y - 8).toBeGreaterThan(g[i]!.bas + point);
      expect(nom(x).y).toBeLessThan(520);
    });
  });
});
