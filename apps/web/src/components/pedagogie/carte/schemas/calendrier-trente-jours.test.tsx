// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import {
  DERNIER,
  JOURS,
  JOURNEES,
  compteurs,
  fil,
  plafond,
  tenu,
} from '@/lib/pedagogie/gravure/calendrier-trente-jours';
import { souple } from '@/lib/pedagogie/gravure/souple';

import { Schema } from './calendrier-trente-jours';

/** The four counters as a member meets them. Fictive lines only. */
const LIGNES = [
  'Premier fictif : au moins 4 jours fictifs.',
  'Second fictif : fini a plus 1 fictif.',
  'Tiers fictif : 40 % du fictif.',
  'Quart fictif : 20 jours sans rien.',
];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="calendrier-trente-jours"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={1}
        videoId={null}
      />
    </div>,
  );
  const q = <E extends Element>(s: string) => [...container.querySelectorAll<E>(s)];
  const regle = () => container.querySelector<HTMLInputElement>('input[type="range"]');
  const tenue = () => container.querySelector<HTMLElement>('.fx-tenue')!;
  return {
    container,
    q,
    regle,
    tenue,
    mot: (nom: string) => q<HTMLElement>(`[data-mot="${nom}"]`).map((e) => e.textContent),
    tenirA: (t: number) => fireEvent.input(regle()!, { target: { value: String(t * 100) } }),
    v: (nom: string) => tenue().style.getPropertyValue(nom),
    phrases: () => q('.fx-pf-phrases > li').map((e) => e.textContent!.replace(/\s/g, ' ')),
  };
}

/** Motion allowed, and nothing that plays by itself. */
function permettre(images: FrameRequestCallback[] = []) {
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
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {});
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

describe('calendrier de trente jours', () => {
  it('au repos le dessin est entier : les jours trades, la cloture, quatre noms', () => {
    const c = poser();
    expect(c.regle()!.value).toBe('100');
    expect(c.q('.fx-pf-cloture').length).toBe(1);
    const scene = c.q<HTMLElement>('.fx-pf-scene')[0]!;
    expect([
      scene.style.getPropertyValue('--fx-pf-jours'),
      scene.style.getPropertyValue('--fx-pf-dernier'),
    ]).toEqual([String(JOURS), String(DERNIER)]);
    expect(['trades', 'profitable', 'constance', 'inactivite'].map((m) => c.mot(m)[0])).toEqual([
      'Premier fictif',
      'Second fictif',
      'Tiers fictif',
      'Quart fictif',
    ]);
  });

  it('un point par jour trade, a la hauteur de son resultat : la perte descend, sous le seuil il n est pas profitable', () => {
    const c = poser();
    const points = c.q<HTMLElement>('.fx-pf-jour');
    const lus = (nom: string) => points.map((e) => Number(e.style.getPropertyValue(nom)));
    expect(lus('--fx-pf-j')).toEqual(JOURNEES.map((j) => j.jour));
    expect(lus('--fx-pf-r')).toEqual(JOURNEES.map((j) => j.resultat));
    expect(points.map((b) => b.hasAttribute('data-profitable'))).toEqual(
      JOURNEES.map((j) => j.resultat >= 1),
    );
  });

  it('trente perles, une par jour et une seule, sans tige', () => {
    const c = poser();
    const calmes = c.q('[data-trait="calmes"]')[0]!.getAttribute('d')!.split('M').length - 1;
    expect(calmes + c.q('.fx-pf-jour').length + c.q('.fx-pf-cloture').length).toBe(JOURS);
    expect(c.q('.fx-pf-jour > *')).toEqual([]);
  });

  it('deux fils d encre, un fil de perles, et rien d autre : ni barre, ni nappe, ni tige', () => {
    const c = poser();
    expect(c.q('.fx-pf-niveau').map((e) => e.getAttribute('data-niveau'))).toEqual([
      'plafond',
      'seuil',
    ]);
    expect(c.q('path').map((e) => e.getAttribute('data-trait'))).toEqual(['fil', 'calmes']);
    expect(c.q('linearGradient, .fx-pf-barre, .fx-pf-masse')).toEqual([]);
  });

  it('le fil se souleve avec la main, et le rond reste dessus', () => {
    const c = poser();
    const trait = () => c.q('[data-trait="fil"]')[0]!.getAttribute('d');
    expect(trait()).toBe(souple(fil(1).slice(1)));
    for (const t of [0, 0.08, 0.2, 0.31, 0.7, 1]) {
      c.tenirA(t);
      expect(trait()).toBe(souple(fil(t).slice(1)));
      expect(c.v('--fx-pf-tenu')).toBe(tenu(t).toFixed(4));
    }
  });

  it('le plafond et les quatre compteurs suivent la main', () => {
    const c = poser();
    for (const t of [0, 0.05, 0.14, 0.2, 0.36, 1]) {
      c.tenirA(t);
      expect(c.v('--fx-pf-plafond')).toBe(plafond(t).toFixed(4));
      expect([0, 1, 2, 3].map((i) => c.v(`--fx-pf-c${i}`))).toEqual(
        compteurs(t).map((v) => v.toFixed(3)),
      );
    }
  });

  it('sans script le plafond est celui du dessin entier', () => {
    const c = poser();
    expect(c.v('--fx-pf-plafond')).toBe('');
    const boite = c.tenue().parentElement!;
    expect(Number(boite.style.getPropertyValue('--fx-pf-plafond-entier'))).toBeCloseTo(
      plafond(1),
      6,
    );
  });

  it('aucun chiffre n est ecrit dans le dessin', () => {
    expect(/\d/.test(poser().q('.fx-pf-scene')[0]!.textContent!)).toBe(false);
  });

  it('calendrier : les quatre phrases se lisent sous le dessin, dans leur ordre', () => {
    expect(poser().phrases()).toEqual(LIGNES);
  });

  it('une phrase qui dit un autre nombre se lit, sans dessin', () => {
    const autres = LIGNES.map((_, i) =>
      LIGNES.map((m, k) => (k === i ? m.replace(/\d+/, '7') : m)),
    );
    for (const lignes of [...autres, LIGNES.slice(1), []]) {
      const c = poser(lignes);
      expect(c.q('.fx-pf-scene, input')).toEqual([]);
      const lu = c.container.textContent!.replace(/\s/g, ' ');
      for (const l of lignes) expect(lu).toContain(l);
      cleanup();
    }
  });

  it('calendrier : le dessin est cache au lecteur d ecran, et la poignee est decrite par les phrases', () => {
    const c = poser();
    expect(c.q('.fx-pf-scene').map((e) => e.getAttribute('aria-hidden'))).toEqual(['true']);
    const id = c.regle()!.getAttribute('aria-describedby');
    const dites = c.q('[id]').find((e) => e.id === id)!;
    expect(dites.textContent!.replace(/\s/g, ' ')).toBe(LIGNES.slice(0, 4).join(''));
  });

  it('calendrier : le repere reste sous le doigt : la marge de la poignee est celle du dessin', () => {
    const c = poser();
    const dessin = c.q<HTMLElement>('.fx-tenue-dessin')[0]!;
    dessin.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
    for (const x of [30, 500, 1000 - 30]) {
      act(() => {
        const e = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: x });
        Object.defineProperties(e, {
          pointerId: { value: 1 },
          isPrimary: { value: true },
          pointerType: { value: 'mouse' },
        });
        dessin.dispatchEvent(e);
      });
      expect(Number(c.regle()!.value)).toBeCloseTo(((x - 30) / (1000 - 2 * 30)) * 100, 1);
    }
  });

  it('calendrier : Rejouer n existe que la ou le mouvement est permis, et rejoue du debut a la fin', () => {
    expect(poser().q('[data-rejouer] button')).toEqual([]);
    cleanup();
    const images: FrameRequestCallback[] = [];
    permettre(images);
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const c = poser();
    expect(c.tenue().getAttribute('data-joue')).toBe('0');
    const bouton = c.q<HTMLButtonElement>('[data-rejouer] button')[0]!;
    expect(bouton.textContent).toBe(COPY['carte.schema.rejouer']);
    fireEvent.click(bouton);
    expect(c.tenue().getAttribute('data-joue')).toBe('1');
    const jouerA = (ms: number) => act(() => images.pop()!(ms));
    jouerA(400);
    expect(c.v('--fx-t')).toBe('0.0000');
    jouerA(400 + 4200 / 2);
    expect(c.v('--fx-t')).toBe('0.5000');
    jouerA(400 + 4200);
    expect(c.v('--fx-t')).toBe('1.0000');
    expect(images).toEqual([]);
  });

  it('calendrier : le rond tenu est sur tout le dessin, et sa marge est celle de la feuille', () => {
    const scene = poser().q<HTMLElement>('.fx-pf-scene')[0]!;
    expect(scene.lastElementChild!.className).toBe('fx-main-bout');
    expect(scene.style.getPropertyValue('--fx-pf-de')).toBe('3.00%');
  });

  it('calendrier : deux planches sur la page : chaque peinture garde la sienne', () => {
    const { container } = render(
      <>
        <Schema id="a" lignes={LIGNES} texte="" attributs={{}} carte={1} videoId={null} />
        <Schema id="b" lignes={LIGNES} texte="" attributs={{}} carte={1} videoId={null} />
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
