// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DESCRIPTION, HEURE_X, LEGENDE, Schema, yDe } from './ref-bns-2015';

const ID = 'ref-bns-2015';
const C = 'fx-ref-bns-2015';

function poser() {
  return render(<Schema id={ID} lignes={[]} texte="" attributs={{}} carte={1} videoId={null} />)
    .container;
}
function mouvement(permis: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: !permis && q.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  if (permis)
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
}
const points = (c: Element, part: string) =>
  c
    .querySelector(`.${C}-${part}`)!
    .getAttribute('points')!
    .split(' ')
    .map((p) => p.split(',').map(Number));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => mouvement(false));

describe('reference : la BNS, 15 janvier 2015', () => {
  it('les quatre reperes verifies sont dessines, et le plancher s arrete a l annonce', () => {
    const c = poser();
    expect([...c.querySelectorAll('svg text')].map((t) => t.textContent)).toEqual([
      'plancher 1,20',
      '10 h 30',
      '0,85',
      '1,04',
    ]);
    const plancher = c.querySelector(`.${C}-plancher`)!;
    expect(Number(plancher.getAttribute('x2'))).toBe(HEURE_X);
    expect(Number(plancher.getAttribute('y1'))).toBe(yDe(1.2));
  });

  it('le bas est en bas ; la matinee colle au plancher, la chute est presque verticale, la fin vers 1,04', () => {
    expect(yDe(0.85)).toBeGreaterThan(yDe(1.04));
    expect(yDe(1.04)).toBeGreaterThan(yDe(1.2));
    const c = poser();
    for (const [, y] of points(c, 'avant')) expect(Math.abs(y! - yDe(1.2))).toBeLessThanOrEqual(4);
    const [haut, bas] = points(c, 'chute');
    expect(haut![0]).toBe(HEURE_X);
    expect(Math.abs(bas![0]! - haut![0]!)).toBeLessThanOrEqual(4);
    expect(bas![1]).toBe(yDe(0.85));
    expect(points(c, 'reprise').at(-1)).toEqual([284, yDe(1.04)]);
  });

  it('son texte alternatif dit ce qu il montre ; la legende porte la date, l heure et les trois niveaux', () => {
    const c = poser();
    const svg = c.querySelector(`svg.${C}-dessin`)!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe(DESCRIPTION);
    expect(c.querySelector(`p.${C}-legende`)!.textContent).toBe(LEGENDE);
    for (const f of [
      '15 janvier 2015',
      '10 h 30',
      '1,20',
      '0,85',
      '1,04',
      'Banque nationale suisse',
    ])
      expect(LEGENDE).toContain(f);
    expect(c.querySelector('svg')!.querySelectorAll('image, img, [fill], [stroke]').length).toBe(0);
  });

  it('mouvement reduit : le dessin est final, sans Rejouer ; permis : Rejouer le joue', () => {
    let c = poser();
    expect(c.querySelector(`.${C}-jeu`)!.hasAttribute('data-joue')).toBe(false);
    expect(c.querySelectorAll('[data-rejouer] button').length).toBe(0);
    cleanup();
    mouvement(true);
    c = poser();
    fireEvent.click(c.querySelector('[data-rejouer] button')!);
    expect(c.querySelector(`.${C}-jeu`)!.getAttribute('data-joue')).toBe('');
  });
});
