// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider } from './theme-provider';
import { ThemeSegments } from './theme-toggle';

/**
 * A16 (the chosen mock-up): the appearance in three segments, Clair, Sombre, Auto. Proved by the
 * gestures, inside the real provider: what is chosen with no choice of the member (the app stays dark), what a touch
 * changes (the segment, the class of the document, what the browser keeps), and that « Auto » follows the device,
 * which it can only do because the provider lets the system in (review of the draft, TESTS-6 and TESTS-7).
 */
/** jsdom has no `matchMedia`: the appearance of the device, as next-themes asks for it. */
function appareil(sombre: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (requete: string) => ({
      matches: requete.includes('dark') ? sombre : !sombre,
      media: requete,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}
const monter = () =>
  render(
    <ThemeProvider>
      <ThemeSegments />
    </ThemeProvider>,
  );
const choisi = () =>
  (screen.getAllByRole('radio') as HTMLInputElement[]).filter((r) => r.checked).map((r) => r.value);
const classe = () => document.documentElement.classList;

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
  appareil(false);
});
afterEach(cleanup);

describe('l apparence en trois segments (A16)', () => {
  it('un groupe nomme de trois vrais boutons radio : Clair, Sombre, Auto', () => {
    monter();
    const groupe = screen.getByRole('group', { name: 'Apparence' });
    expect(groupe.getAttribute('data-slot')).toBe('app-segments');
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
      'Clair',
      'Sombre',
      'Auto',
    ]);
    // One group for the keyboard: the three share one name.
    expect(
      new Set((screen.getAllByRole('radio') as HTMLInputElement[]).map((r) => r.name)).size,
    ).toBe(1);
  });

  it('sans choix du membre l app reste sombre, meme sur un appareil clair : aucune bascule selon l appareil', () => {
    appareil(false);
    monter();
    expect(choisi()).toEqual(['dark']);
    expect(classe().contains('dark')).toBe(true);
    expect(classe().contains('light')).toBe(false);
  });

  it('un toucher choisit : le segment, la classe du document, et ce que le navigateur garde', () => {
    monter();
    fireEvent.click(screen.getByRole('radio', { name: 'Clair' }));
    expect(choisi()).toEqual(['light']);
    expect(classe().contains('light')).toBe(true);
    expect(localStorage.getItem('theme')).toBe('light');
    fireEvent.click(screen.getByRole('radio', { name: 'Sombre' }));
    expect(choisi()).toEqual(['dark']);
    expect(classe().contains('dark')).toBe(true);
    expect(classe().contains('light')).toBe(false);
  });

  it('Auto suit l appareil : sombre sur un appareil sombre, clair sur un appareil clair', () => {
    appareil(true);
    monter();
    fireEvent.click(screen.getByRole('radio', { name: 'Auto' }));
    expect(choisi()).toEqual(['system']);
    expect(localStorage.getItem('theme')).toBe('system');
    expect(classe().contains('dark')).toBe(true);
    cleanup();

    localStorage.clear();
    document.documentElement.className = '';
    appareil(false);
    monter();
    fireEvent.click(screen.getByRole('radio', { name: 'Auto' }));
    expect(choisi()).toEqual(['system']);
    expect(classe().contains('light')).toBe(true);
    expect(classe().contains('dark')).toBe(false);
  });

  it('le choix garde revient au chargement suivant', () => {
    localStorage.setItem('theme', 'light');
    monter();
    expect(choisi()).toEqual(['light']);
  });

  // Review of the lot (FEUILLE-6, TESTS-7): known and left. The document says dark or light, never « system »: before
  // the hydration the sheet can only draw the theme in use as the chosen segment, so a member in Auto sees that
  // segment chosen for an instant in the column of the computer, then Auto.
  it('le choix Auto garde revient lui aussi ; le document ne porte que l apparence en cours, jamais ce choix', () => {
    appareil(true);
    localStorage.setItem('theme', 'system');
    monter();
    expect(choisi()).toEqual(['system']);
    expect([...classe()].filter((c) => ['dark', 'light', 'system'].includes(c))).toEqual(['dark']);
  });

  it('au rendu du serveur aucun segment n est coche : le serveur ne connait pas le choix garde dans le navigateur', () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <ThemeSegments />
      </ThemeProvider>,
    );
    expect(html).toContain('<fieldset data-slot="app-segments"><legend>Apparence</legend>');
    expect(html).not.toMatch(/\bchecked\b/);
  });
});
