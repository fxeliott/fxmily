// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { BADGES } from '@/lib/pedagogie/maitrises';
import { sceneDesMaitrises } from '@/lib/pedagogie/maitrises-scene';
import { vueMaitrises } from '@/lib/pedagogie/maitrises-vue';

vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));

import { couper } from './maitrises-en-scene';
import { TesMaitrises } from './maitrises-ecran';
import { ecartDesMedailles, MEDAILLES, placeDeMedaille, tenu } from './scene/acteurs/fils';

const g = (cle: string, jour: string) => ({ cle, gagneLe: new Date(`${jour}T12:00:00Z`) });
const MAINTENANT = new Date('2026-03-01T12:00:00Z');
const GAINS = [
  g('palier:le-cadre:1', '2026-01-09'),
  g('palier:la-preparation:1', '2026-01-19'),
  g('niveau:installe', '2026-01-19'),
  g('badge:certitude-juste', '2026-01-19'),
];
const poser = (gains = GAINS) => {
  const vue = vueMaitrises(gains, { maintenant: MAINTENANT, travailles: new Set(), revisionsArretees: false }); // prettier-ignore
  render(<TesMaitrises vue={vue} scene={sceneDesMaitrises(gains, MAINTENANT)} />);
  return within(document.querySelector<HTMLElement>('.fx-mt-scene')!);
};
const titre = () => document.querySelector('.fx-mt-s-mots h1')!.textContent;
afterEach(cleanup);

describe('Tes maîtrises, in scene', () => {
  it('his level, its proof, and eight families that each say their tiers', () => {
    const s = poser();
    expect(titre()).toBe(COPY['maitrises.niveau.installe']);
    expect(document.querySelectorAll('[data-fam]')).toHaveLength(8);
    expect(document.querySelector('[data-fam]')!.getAttribute('aria-label')).toContain('I gagné');
    expect(s.getByText(/Gagné le 19 janv\./)).toBeTruthy();
  });

  it('a family, its tiers one touch each, its objectives in a sheet that Escape closes before the view', () => {
    const s = poser();
    fireEvent.click(document.querySelectorAll('[data-fam]')[0]!);
    expect(titre()).toBe(COPY['maitrises.famille.le-cadre']);
    fireEvent.click(document.querySelectorAll('[data-pal]')[3]!);
    expect(document.querySelector('.fx-mt-s-dit')!.textContent).toContain(
      COPY['maitrises.palier.4'],
    );
    fireEvent.click(s.getByRole('button', { name: COPY['maitrises.famille.objectifs'] }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(titre()).toBe(COPY['maitrises.famille.le-cadre']);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(titre()).toBe(COPY['maitrises.niveau.installe']);
  });

  it('a badge says how it is won or what it asks, never a count of his own', () => {
    const s = poser();
    fireEvent.click(s.getByRole('button', { name: COPY['maitrises.badges'] }));
    expect(document.querySelector('.fx-mt-s-dit strong')!.textContent).toMatch(
      /^Gagné le 19 janv\.,$/,
    );
    fireEvent.click(document.querySelectorAll('[data-med]')[2]!);
    expect(document.querySelector('.fx-mt-s-dit strong')!.textContent).toBe('Pas encore.');
  });

  it('no gain: no time to go back to, and the next step is one touch away', () => {
    const s = poser([]);
    expect(screen.queryByRole('slider')).toBeNull();
    expect(titre()).toBe(COPY['maitrises.niveau.aucun']);
    fireEvent.click(s.getByRole('button', { name: COPY['maitrises.scene.prochaine'] }));
    expect(titre()).toBe(COPY['maitrises.niveau.installe']);
    expect(s.getByRole('link', { name: COPY['miroir.retour-formation'] })).toBeTruthy();
  });

  it('every badge has its figure, on the scene and on the page', () => {
    poser();
    expect(MEDAILLES).toHaveLength(BADGES.length);
    const plats = [...document.querySelectorAll('.fx-mt-page .fx-mt-em-trait')];
    expect(new Set(plats.map((x) => x.closest('svg'))).size).toBe(BADGES.length);
  });

  it('whichever he looks at, no medal stands on another, from a small phone to a wide desk', () => {
    // The room of the figures, as the stage measures it: a small phone, a phone, a phone held sideways, a tablet, a desk.
    const cadres = [
      [18, 302, 54, 330, 42],
      [22, 368, 68, 520, 42],
      [18, 826, 54, 390, 24],
      [22, 746, 68, 760, 34],
      [677, 1392, 94, 702, 34],
    ] as const;
    for (const [g, d, h, b, pied] of cadres)
      BADGES.forEach((_, f) => {
        const la = BADGES.map((_, i) => placeDeMedaille(i, f, BADGES.length, { g, d, h, b }, pied));
        la.forEach(([x, y, r], i) => {
          expect(x - r).toBeGreaterThanOrEqual(g);
          expect(x + r).toBeLessThanOrEqual(d);
          expect(y + r + (i === f ? 0 : pied)).toBeLessThanOrEqual(b + 0.001);
          for (const [x2, y2, r2] of la.slice(i + 1))
            expect(Math.hypot(x2 - x, y2 - y)).toBeGreaterThan(r + r2 + 4);
        });
        expect(ecartDesMedailles(d - g)).toBeGreaterThan(80);
      });
  });

  it('a thread holds from the day of its tier, never before, and always today', () => {
    expect(tenu(null, 1)).toBe(0);
    expect(tenu(0.4, 0.39)).toBe(0);
    expect(tenu(0.4, 0.5)).toBe(1);
    expect(tenu(0.97, 1)).toBe(1);
    expect(tenu(1, 1)).toBe(1);
  });

  it('the head of a badge stops at its own sign', () => {
    expect(couper('Pas encore. Dire « Certain ».', '.')).toEqual([
      'Pas encore.',
      ' Dire « Certain ».',
    ]);
    expect(couper('Sans signe', ',')).toEqual(['', 'Sans signe']);
  });
});
