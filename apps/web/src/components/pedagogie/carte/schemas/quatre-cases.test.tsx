// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

import { Schema } from './quatre-cases';

const LIGNES = [
  'Decision fictive A, resultat fictif X : verdict fictif un.',
  'Decision fictive B, resultat fictif X : verdict fictif deux.',
  'Decision fictive A, resultat fictif Y : verdict fictif trois.',
  'Decision fictive B, resultat fictif Y : verdict fictif quatre.',
];
const GAGNANT = COPY['schema.quatre-cases.gagnant'];
const PERDANT = COPY['schema.quatre-cases.perdant'];

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  try {
    window.sessionStorage.clear();
  } catch {
    /* storage refused */
  }
});

const monter = (id: string) => {
  const { container } = render(
    <Schema id={id} lignes={LIGNES} texte="" attributs={{ id }} carte={7} videoId={null} />,
  );
  return [...container.querySelectorAll<HTMLButtonElement>('button.fx-cases-case')];
};
const jeton = (b: Element) => b.querySelector('.fx-cases-jeton');

describe('les quatre cases, le trade sous la main', () => {
  it('chaque place sait le trade de sa rangee, sans un mot de plus dans la case tant que rien n y est range', () => {
    const cases = monter('cases-un');
    expect(
      cases.map((b) => b.querySelector('.fx-cases-place')!.getAttribute('data-jeton')),
    ).toEqual([GAGNANT, GAGNANT, PERDANT, PERDANT]);
    for (const b of cases) expect(b.textContent).not.toContain('Dernier');
  });

  it('avant tout geste, aucune case ne semble choisie : rien ne les distingue, la lumiere vient avec le trade', () => {
    const cases = monter('cases-zero');
    const traits = (b: Element) =>
      b
        .getAttributeNames()
        .filter((n) => !['aria-label', 'style', 'data-decision'].includes(n))
        .map((n) => `${n}=${b.getAttribute(n)}`)
        .join(' ');
    expect(new Set(cases.map(traits)).size).toBe(1);
    fireEvent.click(cases[2]!);
    expect(cases.map((b) => b.hasAttribute('data-ici'))).toEqual([false, false, true, false]);
    const feuille = readFileSync(
      path.resolve(
        import.meta.dirname,
        '..',
        '..',
        '..',
        '..',
        'app',
        '(pedagogie)',
        'formation.css',
      ),
      'utf8',
    );
    const lueur = (etat: string) =>
      new RegExp(
        `\\n\\[data-formation\\] \\.fx-carte-plan\\.fx-cases-case${etat}::after \\{[^}]*?opacity: (\\d)`,
      ).exec(feuille)?.[1];
    expect([lueur(''), lueur('\\[data-ici\\]')]).toEqual(['0', '1']);
  });

  it('un trade range se voit et se dit ; une seconde pression le reprend', () => {
    const cases = monter('cases-deux');
    fireEvent.click(cases[2]!);
    expect(jeton(cases[2]!)!.textContent).toBe(PERDANT);
    expect(cases[2]!.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(cases[2]!);
    expect(jeton(cases[2]!)).toBeNull();
    expect(cases[2]!.getAttribute('aria-pressed')).toBe('false');
  });

  it('un trade deplace traverse sa rangee depuis la case d ou il vient ; un trade neuf ne vient de nulle part', () => {
    const cases = monter('cases-trois');
    fireEvent.click(cases[0]!);
    expect(jeton(cases[0]!)!.getAttribute('data-depuis')).toBe('rien');
    fireEvent.click(cases[1]!);
    expect(jeton(cases[0]!)).toBeNull();
    expect(jeton(cases[1]!)!.getAttribute('data-depuis')).toBe('gauche');
    fireEvent.click(cases[0]!);
    expect(jeton(cases[0]!)!.getAttribute('data-depuis')).toBe('droite');
  });
});
