// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import type { OuEnEst } from '@/lib/pedagogie/faits';
import { resumeParcours, stationsDuParcours } from '@/lib/pedagogie/vue-parcours';

import { FlechesDeRangee } from './fleches-de-rangee';
import { ParcoursVue } from './parcours-vue';

/**
 * The row « Ton parcours » at a desk. Measured at 1280 px in the atelier: three modules
 * and a half seen of seven, nothing said there were more ; two arrows now move it, each disabled at its end. The row's
 * geometry is set by hand on a fictive list (jsdom lays nothing out).
 */
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

const ID = 'rangee-fictive';
/** A fictive row of `contenu` px seen through `visible` px, scrolled to `gauche`. */
function rangee(contenu: number, visible: number, gauche = 0) {
  const ol = document.createElement('ol');
  ol.id = ID;
  let x = gauche;
  Object.defineProperty(ol, 'scrollWidth', { configurable: true, get: () => contenu });
  Object.defineProperty(ol, 'clientWidth', { configurable: true, get: () => visible });
  Object.defineProperty(ol, 'scrollLeft', {
    configurable: true,
    get: () => x,
    set: (v: number) => {
      x = v;
    },
  });
  const scrollBy = vi.fn();
  Object.defineProperty(ol, 'scrollBy', { configurable: true, value: scrollBy });
  document.body.append(ol);
  return {
    ol,
    scrollBy,
    aller(v: number) {
      x = v;
      act(() => {
        ol.dispatchEvent(new Event('scroll'));
      });
    },
  };
}
const precedent = () =>
  screen.getByRole('button', { name: COPY['rail.precedents'] }) as HTMLButtonElement;
const suivant = () =>
  screen.getByRole('button', { name: COPY['rail.suivants'] }) as HTMLButtonElement;
function mouvement(calme: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({
      matches: calme && q.includes('reduce'),
      media: q,
      addEventListener() {},
      removeEventListener() {},
    }),
  });
}

describe('les fleches de la rangee « Ton parcours »', () => {
  it('rendues par le serveur, inactives (elles ont besoin du script), nommees, et qui visent la rangee', () => {
    const d = document.createElement('div');
    d.innerHTML = renderToStaticMarkup(<FlechesDeRangee cible={ID} />);
    const boutons = [...d.querySelectorAll('button')];
    expect(boutons).toHaveLength(2);
    for (const b of boutons) {
      expect(b.hasAttribute('disabled')).toBe(true);
      expect(b.getAttribute('aria-controls')).toBe(ID);
      expect(b.getAttribute('type')).toBe('button');
    }
    expect(boutons.map((b) => b.getAttribute('aria-label'))).toEqual([
      COPY['rail.precedents'],
      COPY['rail.suivants'],
    ]);
    expect(d.querySelector('.fx-route-fleches')!.hasAttribute('hidden')).toBe(false);
  });

  it('au debut d une rangee qui deborde : precedent inactif, suivant actif ; un clic avance de sa largeur vue', () => {
    mouvement(false);
    const r = rangee(2000, 1000);
    render(<FlechesDeRangee cible={ID} />);
    expect(precedent().disabled).toBe(true);
    expect(suivant().disabled).toBe(false);
    fireEvent.click(suivant());
    expect(r.scrollBy).toHaveBeenCalledWith({ left: 936, behavior: 'smooth' });
  });

  it('au bout : suivant inactif, precedent actif et qui recule', () => {
    mouvement(false);
    const r = rangee(2000, 1000);
    render(<FlechesDeRangee cible={ID} />);
    r.aller(1000);
    expect(suivant().disabled).toBe(true);
    expect(precedent().disabled).toBe(false);
    fireEvent.click(precedent());
    expect(r.scrollBy).toHaveBeenCalledWith({ left: -936, behavior: 'smooth' });
  });

  it('mouvement reduit : la rangee saute, sans glisser', () => {
    mouvement(true);
    const r = rangee(2000, 1000);
    render(<FlechesDeRangee cible={ID} />);
    fireEvent.click(suivant());
    expect(r.scrollBy).toHaveBeenCalledWith({ left: 936, behavior: 'auto' });
  });

  it('au clavier, la fleche pressee arrive au bout et devient inactive : le focus passe a l autre fleche', () => {
    mouvement(false);
    const r = rangee(2000, 1000);
    render(<FlechesDeRangee cible={ID} />);
    suivant().focus();
    fireEvent.click(suivant());
    r.aller(1000);
    expect(suivant().disabled).toBe(true);
    expect(document.activeElement).toBe(precedent());
  });

  it('le navigateur a pose le focus sur la page quand la fleche est devenue inactive : il passe a l autre fleche', () => {
    mouvement(false);
    const r = rangee(2000, 1000);
    render(<FlechesDeRangee cible={ID} />);
    suivant().focus();
    fireEvent.click(suivant());
    // The browser's focus fixup at the end: the focused arrow turns disabled and the page reads the body, no blur event
    // (jsdom keeps the focus on a disabled button: the body is set by hand, during the scroll to the end only).
    const actif = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(document.body);
    r.aller(1000);
    actif.mockRestore();
    expect(suivant().disabled).toBe(true);
    expect(document.activeElement).toBe(precedent());
  });

  it('un clic de souris sans focus (Safari) : au bout, le focus ne bouge pas', () => {
    mouvement(false);
    const r = rangee(2000, 1000);
    render(<FlechesDeRangee cible={ID} />);
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(suivant());
    r.aller(1000);
    expect(suivant().disabled).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  it('pressee au clavier, puis quittee par un clic ailleurs, puis la molette jusqu au bout : le focus ne revient pas', () => {
    mouvement(false);
    const r = rangee(2000, 1000);
    render(<FlechesDeRangee cible={ID} />);
    suivant().focus();
    fireEvent.click(suivant());
    r.aller(500);
    // A click elsewhere: the focus leaves the arrow, still active (React reads the blur through focusout).
    suivant().blur();
    fireEvent.blur(suivant());
    expect(suivant().disabled).toBe(false);
    r.aller(1000);
    expect(suivant().disabled).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  it('une fleche pressee qui reste active garde le focus (temoin)', () => {
    mouvement(false);
    const r = rangee(3000, 1000);
    render(<FlechesDeRangee cible={ID} />);
    suivant().focus();
    fireEvent.click(suivant());
    r.aller(936);
    expect(suivant().disabled).toBe(false);
    expect(document.activeElement).toBe(suivant());
  });

  it('une rangee qui tient entiere : les fleches se cachent (temoin)', () => {
    mouvement(false);
    rangee(1000, 1000);
    const { container } = render(<FlechesDeRangee cible={ID} />);
    expect(container.querySelector('.fx-route-fleches')!.hasAttribute('hidden')).toBe(true);
  });
});

describe('la rangee du parcours porte ses fleches', () => {
  it('« Ton parcours » : la liste a son id, les deux fleches la visent', () => {
    const ou: OuEnEst = {
      entreeVue: true,
      entreeLe: null,
      module: null,
      etape: null,
      carte: null,
      palier: null,
      retour: false,
      seance: false,
    };
    const { container } = render(
      <ParcoursVue stations={stationsDuParcours(ou)} resume={resumeParcours(ou)} />,
    );
    const ol = container.querySelector('ol.fx-route')!;
    expect(ol.id).toBe('parcours-route');
    const boutons = [...container.querySelectorAll('.fx-bloc-tete .fx-route-fleche')];
    expect(boutons).toHaveLength(2);
    for (const b of boutons) expect(b.getAttribute('aria-controls')).toBe('parcours-route');
  });
});

/** The rules of formation.css, nested at-rules kept as their context (the parser of formation-module.test.ts). */
function reglesDe(texte: string): { prelude: string; corps: string; contexte: string }[] {
  const out: { prelude: string; corps: string; contexte: string }[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < texte.length; i++) {
    if (texte[i] === '{') {
      ouvertes.push(texte.slice(debut, i).trim());
      debut = i + 1;
    } else if (texte[i] === '}') {
      const prelude = ouvertes.pop() ?? '';
      if (!prelude.startsWith('@'))
        out.push({ prelude, corps: texte.slice(debut, i), contexte: ouvertes.join(' | ') });
      debut = i + 1;
    }
  }
  return out;
}

describe('les fleches se montrent au bureau seulement', () => {
  const CSS = readFileSync(
    path.resolve(import.meta.dirname, '../../app/(pedagogie)/formation.css'),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '');
  it('cachees par defaut (le parcours est une colonne au telephone), en ligne des que la rangee tient a 900 px', () => {
    const regles = reglesDe(CSS);
    expect(
      regles.find((r) => r.prelude === '[data-formation] .fx-route-fleches' && r.contexte === '')
        ?.corps,
    ).toMatch(/display:\s*none;/);
    expect(
      regles.find(
        (r) =>
          r.prelude === '[data-formation] .fx-route-fleches:not([hidden])' &&
          r.contexte === '@container (min-width: 900px)',
      )?.corps,
    ).toMatch(/display:\s*flex;/);
  });

  it('chaque fleche fait 44 px de cote, le plancher des cibles de la formation', () => {
    const corps = reglesDe(CSS).find(
      (r) => r.prelude === '[data-formation] .fx-route-fleche' && r.contexte === '',
    )?.corps;
    expect(corps).toMatch(/width:\s*44px;/);
    expect(corps).toMatch(/height:\s*44px;/);
  });
});
