// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { BOUGIES, CHAMP, NOMBRE, prixA } from '@/lib/pedagogie/gravure/droite-puis-escalier';

import { Schema } from './droite-puis-escalier';

/** Fictive lines only. */
const LIGNES = ['Grande unite : une suite fictive.', 'Petite unite : la meme suite.'];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="droite-puis-escalier"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={4}
        videoId={null}
      />
    </div>,
  );
  const regle = container.querySelector<HTMLInputElement>('input[type="range"]')!;
  const enCours = container.querySelector<SVGSVGElement>('[data-en-cours]')!;
  const vue = (nom: string) => container.querySelector(`[data-vue="${nom}"]`)!;
  return {
    container,
    enCours,
    vue,
    tenirA: (t: number) => fireEvent.input(regle, { target: { value: String(t * 100) } }),
    aVenir: (nom: string) => vue(nom).querySelectorAll('.fx-bougie[data-la="0"]').length,
    /** How many small candles this layer draws: a body is one closed stroke. */
    petites: (part: string) =>
      [...vue('h1').querySelectorAll(`[data-part="${part}"] [data-part="corps"]`)]
        .map((p) => p.getAttribute('d')!.split('Z').length - 1)
        .reduce((a, b) => a + b, 0),
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Reduced motion unless a test allows it: the drawings are whole and still. */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

describe('droite, puis escalier', () => {
  it('au repos les deux vues sont faites, aucune semaine n est en cours', () => {
    const c = poser();
    expect(c.vue('weekly').querySelectorAll('svg:not([data-en-cours]) > .fx-bougie').length).toBe(
      NOMBRE,
    );
    expect(c.petites('lue')).toBe(BOUGIES.length);
    expect(c.aVenir('weekly')).toBe(0);
    expect(c.enCours.hasAttribute('data-absente')).toBe(true);
    c.tenirA(0.5);
    c.tenirA(1);
    expect([c.aVenir('weekly'), c.enCours.hasAttribute('data-absente')]).toEqual([0, true]);
  });

  it('sous la main les semaines passees sont faites, celle de la main est en cours, les autres a venir', () => {
    const c = poser();
    c.tenirA(0.55);
    expect(c.aVenir('weekly')).toBe(4);
    expect(c.enCours.hasAttribute('data-absente')).toBe(false);
    c.tenirA(0);
    expect([c.aVenir('weekly'), c.enCours.hasAttribute('data-absente')]).toEqual([8, true]);
  });

  it('au debut rien n est vide : le marche a venir est entier, dans les deux vues', () => {
    const c = poser();
    c.tenirA(0);
    expect([c.aVenir('weekly'), c.petites('a-venir')]).toEqual([NOMBRE, BOUGIES.length]);
  });

  it('un pas de la main ne touche que quelques traits du H1 : jamais une bougie a la fois', () => {
    const c = poser();
    expect(c.vue('h1').querySelectorAll('.fx-bougie').length).toBe(0);
    expect(c.vue('h1').querySelectorAll('.fx-tenue *').length).toBeLessThan(60);
  });

  it('la bougie qui se fait est une bougie comme les autres pour le controle des couleurs', () => {
    const svg = poser().enCours;
    expect([...svg.querySelectorAll(':scope > .fx-bougie > :is(rect, line)')].length).toBe(2);
    expect(svg.querySelectorAll(':scope > :is(rect, line), [data-la]').length).toBe(0);
  });

  it('pendant une correction la bougie de la semaine change de camp, puis reprend tout', () => {
    const c = poser();
    c.tenirA(15 / 48);
    expect(c.enCours.dataset['bougie']).toBe('baisse');
    c.tenirA(17.9 / 48);
    expect(c.enCours.dataset['bougie']).toBe('hausse');
    expect(c.enCours.querySelector('rect')!.getAttribute('height')).toMatch(/%$/);
  });

  it('la semaine de la main garde un corps, meme quand elle hesite', () => {
    const c = poser();
    const hauts = Array.from({ length: 60 }, (_, i) => {
      c.tenirA((15 + i * 0.05) / 48);
      return Number.parseFloat(c.enCours.querySelector('rect')!.getAttribute('height')!);
    });
    expect((Math.min(...hauts) / 100) * 236).toBeGreaterThan(3.9);
  });

  it('une semaine qui commence vient en fondu : jamais un moignon', () => {
    const c = poser();
    for (const t of [0.5, 0.5005, 0.505]) {
      c.tenirA(t);
      expect(Number(c.enCours.style.opacity)).toBeLessThan(0.1);
    }
    c.tenirA(0.56);
    expect(Number(c.enCours.style.opacity)).toBe(1);
  });

  it('le repere reste sur le prix, a chaque pas', () => {
    const c = poser();
    const h1 = c.vue('h1').querySelector<HTMLElement>('.fx-m4-champ')!;
    for (const t of [1, 0.2, 0.54, 0.9]) {
      c.tenirA(t);
      expect(Number.parseFloat(h1.style.getPropertyValue('--fx-main-y'))).toBeCloseTo(
        (prixA(t) / CHAMP.hauteur) * 100,
        1,
      );
    }
  });

  it('les mots sont les deux lignes, leur tete en gras, et rien ne compte a sa place', () => {
    const c = poser();
    const lignes = [...c.container.querySelectorAll('.fx-escalier-ligne')];
    expect(lignes.map((l) => l.textContent!.replace(/\s/g, ' '))).toEqual(LIGNES);
    expect(lignes.map((l) => l.querySelector('strong')!.textContent!.slice(0, 6))).toEqual([
      'Grande',
      'Petite',
    ]);
    for (const champ of c.container.querySelectorAll('.fx-m4-champ'))
      expect([champ.getAttribute('aria-hidden'), champ.textContent]).toEqual(['true', '']);
  });

  it('les mots sont hors de ce qui se tient, donc se copient ; ils decrivent la poignee', () => {
    const c = poser();
    for (const l of c.container.querySelectorAll('.fx-escalier-ligne'))
      expect(l.closest('.fx-tenue')).toBeNull();
    const ids = c.container.querySelector('input')!.getAttribute('aria-describedby')!.split(' ');
    expect(ids.map((id) => document.getElementById(id)!.textContent!.replace(/\s/g, ' '))).toEqual(
      LIGNES,
    );
  });

  it('Rejouer rejoue la ou le mouvement est permis, et n existe pas ailleurs', () => {
    expect(poser().container.querySelector('button')).toBeNull();
    cleanup();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const images: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const c = poser();
    expect(images.length).toBe(0);
    const bouton = c.container.querySelector('button')!;
    expect(bouton.textContent).toBe(COPY['carte.schema.rejouer']);
    fireEvent.click(bouton);
    images[0]!(performance.now() + 400 + 3200);
    expect(c.aVenir('weekly')).toBe(4);
  });
});
