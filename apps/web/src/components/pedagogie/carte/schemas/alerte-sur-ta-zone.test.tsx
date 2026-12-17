// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BOUGIES, prixA } from '@/lib/pedagogie/gravure/alerte-sur-ta-zone';

import { Schema } from './alerte-sur-ta-zone';

/** Module 2, an alert on your zone, as a member meets it. Fictive lines only. */
const LIGNES = ['Une bande : quelque part.', 'Un signal : sur un bord.', 'Une suite fictive.'];
const nu = (s: string | null) => (s ?? '').split(String.fromCharCode(0xa0)).join(' ');

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <Schema
      id="alerte-sur-ta-zone"
      lignes={lignes}
      texte=""
      attributs={{}}
      carte={6}
      videoId={null}
    />,
  );
  return {
    container,
    champ: container.querySelector<HTMLElement>('.fx-alerte-champ')!,
    tenue: container.querySelector<HTMLElement>('.fx-tenue')!,
    regle: container.querySelector<HTMLInputElement>('input[type="range"]')!,
    texte: container.querySelector<HTMLElement>('.fx-alerte-lignes')!,
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

describe('une alerte sur ta zone', () => {
  it('au repos tout est la : les bougies, chacune son rang, la zone, l alerte posee et le prix sur elle', () => {
    const c = poser();
    const rangs = [...c.champ.querySelectorAll<HTMLElement>('.fx-bougie[data-pas]')].map((b) =>
      Number(b.style.getPropertyValue('--k')),
    );
    expect(rangs.sort((a, b) => a - b)).toEqual(BOUGIES.map((_, k) => k));
    expect(c.tenue.style.getPropertyValue('--fx-t')).toBe('1');
    expect(c.champ.style.getPropertyValue('--fx-alerte-n')).toBe(String(BOUGIES.length));
    expect(c.champ.style.getPropertyValue('--fx-alerte-bord')).toBe('64.00%');
    for (const part of ['alerte-zone', 'alerte-niveau', 'alerte-sonne', 'alerte-pose', 'main-bout'])
      expect(c.champ.querySelectorAll(`.fx-${part}`).length).toBe(1);
  });

  it('avant le geste, la descente est deja la, sans couleur de marche ; la marge de la main est celle du dessin', () => {
    const { champ } = poser();
    const avenir = champ.querySelector<HTMLElement>('.fx-alerte-avenir')!;
    expect(avenir.querySelectorAll('.fx-bougie').length).toBe(BOUGIES.length);
    expect(avenir.querySelectorAll('[data-bougie], [data-pas]').length).toBe(0);
    expect(champ.style.getPropertyValue('--fx-alerte-marge')).toBe('6.00%');
  });

  it('alerte : Rejouer n existe que la ou le mouvement est permis, et rejoue', () => {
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

  it('tenir la poignee place le prix ou il en est', () => {
    const c = poser();
    for (const t of [0, 0.4, 1]) {
      fireEvent.input(c.regle, { target: { value: String(t * 100) } });
      expect(c.tenue.style.getPropertyValue('--fx-main-y')).toBe(`${prixA(t).toFixed(2)}%`);
    }
  });

  it('un pas de la main n ecrit que les bougies qui changent, et chacune a sa part', () => {
    const c = poser();
    const bougies = [...c.champ.querySelectorAll<SVGGElement>('.fx-alerte-marche .fx-bougie')];
    const rang = (e: SVGGElement) => Number(e.style.getPropertyValue('--k'));
    const parts = () => bougies.map((e) => e.style.getPropertyValue('--p'));
    fireEvent.input(c.regle, { target: { value: '43' } });
    expect(parts()).toEqual(
      bougies.map((e) => String(Math.max(0, Math.min(1, Number((4.3 - rang(e)).toFixed(3)))))),
    );
    const ecrit = bougies.map((e) => vi.spyOn(e.style, 'setProperty'));
    fireEvent.input(c.regle, { target: { value: '47' } });
    expect(bougies.filter((_, k) => ecrit[k]!.mock.calls.length > 0).map(rang)).toEqual([4]);
    fireEvent.input(c.regle, { target: { value: '100' } });
    expect(new Set(parts())).toEqual(new Set(['1']));
  });

  it('les deux mots du dessin sont les tetes des deux premieres lignes, rien d autre', () => {
    expect(poser().champ.textContent).toBe('Une bandeUn signal');
    cleanup();
    expect(poser(['Sans tete.', 'Sans tete non plus.']).champ.textContent).toBe('');
  });

  it('la scene est muette ; les lignes se lisent d abord, mot pour mot, et decrivent la poignee', () => {
    const c = poser();
    expect(c.champ.getAttribute('aria-hidden')).toBe('true');
    expect([...c.texte.querySelectorAll('p')].map((p) => nu(p.textContent))).toEqual(LIGNES);
    expect(c.regle.getAttribute('aria-describedby')).toBe(c.texte.id);
    expect(
      c.texte.compareDocumentPosition(c.regle) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeGreaterThan(0);
  });

  it('l alerte n est pas une entree : ni achat, ni suite du prix apres elle', () => {
    const c = poser();
    expect(c.champ.querySelectorAll('button').length).toBe(0);
    expect(c.champ.querySelectorAll('path').length).toBe(0);
  });
});
