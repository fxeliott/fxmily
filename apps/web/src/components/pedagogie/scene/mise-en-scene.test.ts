import { describe, expect, it } from 'vitest';

import { allegement, tracer } from './acteurs/cordes';
import { ecarter, placerNiveaux } from './mise-en-scene';

const REPOS = { amp: 0, sag: 0, chute: 0, tenu: 1 };
const points = (d: string) =>
  d
    .slice(1)
    .split('L')
    .map((p) => p.split(' ').map(Number) as [number, number]);

describe('la corde', () => {
  const la = { x0: 10, x1: 210, y: 100 };
  it('tenue, elle est droite d un bord a l autre', () => {
    const p = points(tracer(la, REPOS, 0, 0, 0, 20));
    expect(p[0]).toEqual([10, 100]);
    expect(p.at(-1)).toEqual([210, 100]);
    expect(p.every(([, y]) => y === 100)).toBe(true);
  });
  it('elle ne tremble qu apres ce qu il tient, et ses deux bouts ne bougent pas', () => {
    const p = points(tracer(la, { ...REPOS, amp: 30, tenu: 0.5 }, 1, 400, 0.7, 40));
    expect(p.filter(([x]) => x <= 110).every(([, y]) => y === 100)).toBe(true);
    expect(Math.max(...p.map(([, y]) => Math.abs(y - 100)))).toBeGreaterThan(15);
    expect(Math.abs(p.at(-1)![1] - 100)).toBeLessThan(0.2);
  });
  it('lachee, elle pend en son milieu ; tombee, seul son bout descend de toute sa chute', () => {
    const pend = points(tracer(la, { ...REPOS, sag: 12 }, 0, 0, 0, 20));
    expect(pend[10]![1]).toBeCloseTo(112, 1);
    const tombe = points(tracer(la, { ...REPOS, chute: 60 }, 0, 0, 0, 20));
    expect(tombe[0]).toEqual([10, 100]);
    expect(tombe.at(-1)).toEqual([210, 160]);
  });
  it('dessinee en partie, elle s arrete la', () => {
    expect(points(tracer(la, REPOS, 0, 0, 0, 20, 0.5)).at(-1)).toEqual([110, 100]);
  });
});

describe('le frein sur un appareil lent', () => {
  it('juge au milieu des images, jamais sur une seule qui a tarde ; pas assez d images, rien', () => {
    expect(allegement(Array(11).fill(200))).toBe(0);
    expect(allegement([...Array(20).fill(16), 900, 900])).toBe(0);
    expect(allegement(Array(12).fill(50))).toBe(1);
    expect(allegement(Array(12).fill(120))).toBe(2);
  });
});

describe('les noms poses sur l image', () => {
  it('deux lieux trop proches s ecartent, les autres ne bougent pas, chacun garde son rang', () => {
    const y = ecarter([100, 110, 300], 44);
    expect(y[1]! - y[0]!).toBeGreaterThanOrEqual(43.9);
    expect(y[2]).toBe(300);
    expect(ecarter([300, 100], 44)).toEqual([300, 100]);
  });
  it('les niveaux du miroir : du plus haut au plus bas, le plus haut garde sa place', () => {
    expect(placerNiveaux([100, 100, 100], 40)).toEqual([100, 140, 180]);
    expect(placerNiveaux([200, 100, 110], 40)).toEqual([200, 100, 140]);
  });
});
