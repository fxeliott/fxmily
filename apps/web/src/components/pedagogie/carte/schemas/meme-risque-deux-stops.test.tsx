// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  COURT,
  LARGE,
  RISQUE,
  positionA,
  yStop,
} from '@/lib/pedagogie/gravure/meme-risque-deux-stops';

import { Schema } from './meme-risque-deux-stops';

/** Module 2, the position tool, as a member meets it. Fictive lines only. */
const LIGNES = ['Une phrase fictive.', 'Un premier : sa suite.', 'Un second : une autre suite.'];
const nu = (s: string | null) => (s ?? '').split(String.fromCharCode(0xa0)).join(' ');
const y = (e: Element) => Number.parseFloat((e as HTMLElement).style.top);

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <Schema
      id="meme-risque-deux-stops"
      lignes={lignes}
      texte=""
      attributs={{}}
      carte={8}
      videoId={null}
    />,
  );
  return {
    container,
    champ: container.querySelector<HTMLElement>('.fx-stops-champ')!,
    tenue: container.querySelector<HTMLElement>('.fx-tenue')!,
    regle: container.querySelector<HTMLInputElement>('input[type="range"]')!,
    texte: container.querySelector<HTMLElement>('.fx-stops-lignes')!,
  };
}

/** How many pearls stand side by side in the first row of a side. */
const large = (champ: HTMLElement, s: string) => {
  const p = [...champ.querySelectorAll(`.fx-stops-cote[data-stop="${s}"] .fx-stops-perle`)];
  const haut = Math.min(...p.map(y));
  return p.filter((e) => Math.abs(y(e) - haut) < 0.1).length;
};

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

describe('le meme risque, deux stops', () => {
  it('au repos les deux sont cote a cote : le court tel quel, le large a sa place finale', () => {
    const { champ } = poser();
    const bout = (s: string) => y(champ.querySelector(`[data-stop="${s}"] > :last-child`)!);
    expect(bout('court')).toBeCloseTo(yStop(COURT), 1);
    expect(bout('large')).toBeCloseTo(yStop(LARGE.a), 1);
    expect([large(champ, 'court'), large(champ, 'large')]).toEqual([6, 2]);
  });

  it('tenir la poignee eloigne le stop, et il y a moins de perles de front : le court ne bouge pas', () => {
    const c = poser();
    const court = c.champ.querySelector('[data-stop="court"]')!.innerHTML;
    const largeurs = [0, 0.334, 1].map((t) => {
      fireEvent.input(c.regle, { target: { value: String(t * 100) } });
      const { rangs } = positionA(t);
      for (const e of c.champ.querySelectorAll('.fx-stops-cote[data-stop="large"] > [data-bout]'))
        expect(y(e)).toBeCloseTo(yStop(rangs), 1);
      const fil = c.champ.querySelector<HTMLElement>('[data-fil="large"]')!;
      expect(y(fil) + Number.parseFloat(fil.style.height)).toBeCloseTo(yStop(rangs), 1);
      return large(c.champ, 'large');
    });
    expect(largeurs).toEqual([4, 3, 2]);
    expect(c.champ.querySelector('[data-stop="court"]')!.innerHTML).toBe(court);
  });

  it('le meme risque : les memes perles des deux cotes, a chaque instant, aucune sous son stop', () => {
    const c = poser();
    for (const t of [0, 0.2, 0.5, 0.8, 1]) {
      fireEvent.input(c.regle, { target: { value: String(t * 100) } });
      for (const s of ['court', 'large']) {
        const p = [...c.champ.querySelectorAll(`.fx-stops-cote[data-stop="${s}"] .fx-stops-perle`)];
        expect(p.length).toBe(RISQUE);
        const stop = s === 'court' ? yStop(COURT) : yStop(positionA(t).rangs);
        expect(Math.max(...p.map(y))).toBeLessThan(stop);
      }
    }
  });

  it('ce que sont les perles se lit au dessus des deux tas, dans les mots du titre', () => {
    const { champ } = poser(['Une zone fictive, un risque fictif.', ...LIGNES.slice(1)]);
    const dits = [
      ...champ.querySelectorAll('.fx-stops-scene[aria-hidden="true"] .fx-stops-risque'),
    ];
    expect(dits.map((e) => e.textContent)).toEqual(['un risque fictif']);
    cleanup();
    expect(poser().champ.querySelector('.fx-stops-risque')).toBe(null);
  });

  it('ce qu il a decide et ce qu il tient ne se confondent pas : deux entrees, un stop pose, un stop tenu', () => {
    const { champ } = poser();
    expect(champ.querySelectorAll('.fx-stops-entree').length).toBe(2);
    const fin = (s: string) => champ.querySelector(`[data-stop="${s}"] > :last-child`)!.className;
    expect([fin('court'), fin('large')]).toEqual(['fx-main-pose', 'fx-main-bout']);
    expect(champ.querySelectorAll('[data-fil]').length).toBe(2);
  });

  it('un seul prix pour les deux, et rien apres l entree ; la lumiere est derriere les bougies', () => {
    const { champ } = poser();
    expect(champ.querySelectorAll('.fx-m25b-marche').length).toBe(1);
    expect(champ.querySelectorAll('.fx-stops-scene path').length).toBe(0);
    const [halo, marche] = ['.fx-main-halo', '.fx-m25b-marche'].map((s) => champ.querySelector(s)!);
    expect((halo!.compareDocumentPosition(marche!) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0).toBe(
      true,
    );
  });

  it('deux stops : Rejouer n existe que la ou le mouvement est permis, et rejoue', () => {
    expect(poser().container.querySelectorAll('[data-rejouer] button').length).toBe(0);
    cleanup();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const c = poser();
    const joues = () =>
      [...c.container.querySelectorAll('.fx-tenue')].map((e) => e.getAttribute('data-joue'));
    expect(new Set(joues())).toEqual(new Set(['0']));
    fireEvent.click(c.container.querySelector('[data-rejouer] button')!);
    expect(new Set(joues())).toEqual(new Set(['1']));
  });

  it('la premiere ligne est le titre, les autres decrivent la poignee et se lisent ; la scene est muette et sans mot', () => {
    const c = poser();
    expect(nu(c.container.querySelector('figcaption')!.textContent)).toBe(LIGNES[0]);
    expect([...c.texte.querySelectorAll('p')].map((p) => nu(p.textContent))).toEqual(
      LIGNES.slice(1),
    );
    expect(c.regle.getAttribute('aria-describedby')).toBe(c.texte.id);
    expect(c.texte.closest('[aria-hidden]')).toBeNull();
    const scene = c.champ.querySelector('.fx-stops-scene')!;
    expect([scene.getAttribute('aria-hidden'), scene.textContent]).toEqual(['true', '']);
  });
});
