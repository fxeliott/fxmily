// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { placeDe } from '@/lib/pedagogie/gravure/b-carte5-bougie';
import { CHAMP, apresA, ouvertureA, pente } from '@/lib/pedagogie/gravure/ecart-devient-meche';

import { Schema } from './ecart-devient-meche';

/** Module 2, the no gaps candle, as a member meets it. Fictive lines only. */
const LIGNES = [
  'Debut : une phrase fictive avec un gap dedans.',
  'Fin : une autre, avec sa mèche.',
  'Sinon le gap fictif serait du corps.',
];
const nu = (s: string | null) => (s ?? '').split(String.fromCharCode(0xa0)).join(' ');

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <Schema
      id="ecart-devient-meche"
      lignes={lignes}
      texte=""
      attributs={{}}
      carte={3}
      videoId={null}
    />,
  );
  const champs = [...container.querySelectorAll<HTMLElement>('.fx-gap-champ')];
  const regles = [...container.querySelectorAll<HTMLInputElement>('input[type="range"]')];
  return {
    container,
    champs,
    regles,
    groupes: [...container.querySelectorAll<HTMLElement>('.fx-gap-lignes')],
    tenir: (k: number, t: number) =>
      fireEvent.input(regles[k]!, { target: { value: String(t * 100) } }),
    corps: (k: number) => {
      const r = champs[k]!.querySelector('[data-apres] rect')!;
      return [r.getAttribute('y'), r.getAttribute('height')];
    },
    attendu: (cas: 'meche' | 'corps', t: number) => {
      const { corps } = placeDe(apresA(cas, t), CHAMP);
      return [corps.y, corps.height];
    },
    mots: (k: number) => [...champs[k]!.querySelectorAll('.fx-gap-mot')].map((m) => m.textContent),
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

describe('un ecart devient une meche', () => {
  it('au repos les deux bougies ouvrent a la cloture d avant, la ligne a plat', () => {
    const c = poser();
    expect(c.regles.map((r) => r.value)).toEqual(['100', '100']);
    expect(c.corps(0)).toEqual(c.attendu('meche', 1));
    expect(c.corps(1)).toEqual(c.attendu('corps', 1));
    for (const champ of c.champs)
      expect(champ.querySelector('[data-trait="pente"]')!.getAttribute('d')).toBe(
        pente(ouvertureA(1)),
      );
  });

  it('tenir une poignee rend a sa bougie son ouverture d origine, sans toucher l autre', () => {
    const c = poser();
    c.tenir(0, 0);
    expect(c.corps(0)).toEqual(c.attendu('meche', 0));
    expect(c.corps(1)).toEqual(c.attendu('corps', 1));
    c.tenir(1, 0.5);
    expect(c.corps(1)).toEqual(c.attendu('corps', 0.5));
    expect(c.champs[1]!.querySelector('[data-trait="pente"]')!.getAttribute('d')).toBe(
      pente(ouvertureA(0.5)),
    );
    expect(
      c.champs[0]!.closest<HTMLElement>('.fx-tenue')!.style.getPropertyValue('--fx-main-y'),
    ).toBe(`${ouvertureA(0).toFixed(2)}%`);
  });

  it('ce que le corps a quitte reste autour de la meche, et la ou l ecart devient corps, rien', () => {
    const c = poser();
    expect(c.champs.map((champ) => champ.querySelectorAll('.fx-gap-laisse').length)).toEqual([
      1, 0,
    ]);
  });

  it('ecart : Rejouer n existe que la ou le mouvement est permis, et rejoue', () => {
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

  it('aucune consigne de temps : la main deplace une ouverture', () => {
    expect(poser().container.querySelectorAll('figcaption').length).toBe(0);
  });

  it('un mot du dessin n y est que si ses lignes le disent', () => {
    expect([0, 1].map(poser().mots)).toEqual([
      ['gap', 'mèche'],
      ['gap', 'corps'],
    ]);
    cleanup();
    const sans = poser(['Debut : rien.', 'Fin : rien non plus.', 'Encore rien.']);
    expect([sans.mots(0), sans.mots(1)]).toEqual([[], []]);
  });

  it('la scene est muette, les lignes se lisent mot pour mot et decrivent chacune leur poignee', () => {
    const c = poser();
    expect(c.champs.map((champ) => champ.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
    expect(
      c.groupes.map((g) => [...g.querySelectorAll('p')].map((p) => nu(p.textContent))),
    ).toEqual([LIGNES.slice(0, 2), LIGNES.slice(2)]);
    expect(c.regles.map((r) => r.getAttribute('aria-describedby'))).toEqual(
      c.groupes.map((g) => g.id),
    );
  });

  it('chaque bougie a son groupe : rien de vert ou de rouge hors d une bougie', () => {
    const { container } = poser();
    const formes = [...container.querySelectorAll('svg[data-bougie] :is(rect, line)')];
    expect(formes.length).toBeGreaterThan(4);
    for (const f of formes)
      expect(f.closest('svg')!.querySelectorAll(':scope > :is(rect, line)').length).toBe(0);
    expect(container.querySelectorAll('[data-apres] > .fx-bougie > rect').length).toBe(2);
    expect(container.querySelectorAll('.fx-gap-laisse > .fx-bougie > rect').length).toBe(1);
  });
});
