// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import {
  BRINS,
  COMPTE,
  CYCLE,
  HAUT,
  LARGE,
  MILIEU,
  MINIMUM,
  PLAFOND,
  TRAIT,
  Y_JOUR,
  Y_PLANCHER,
  hauteurDuFlot,
} from '@/lib/pedagogie/gravure/chemin-d-un-retrait';
import { courbe } from '@/lib/pedagogie/lumiere';

import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';
import { hauteurA } from './prop-firms-commun';
import { Schema } from './chemin-d-un-retrait';

/** A withdrawal as a member meets it. Fictive lines only. */
const LIGNES = [
  'Date fictive : un jour.',
  'Bornes fictives : un montant.',
  'Part fictive : une part.',
  'Apres fictif : plus pres du sol.',
];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="chemin-d-un-retrait"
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

describe('chemin d un retrait', () => {
  it('au repos le dessin est entier : les quatre portes et le plancher, dans les mots du bloc', () => {
    const c = poser();
    expect(c.regle()!.value).toBe('100');
    expect(['cycle', 'porte', 'part', 'compte', 'plancher'].map((m) => c.mot(m)[0])).toEqual([
      'Date fictive',
      'Bornes fictives',
      'Part fictive',
      'Apres fictif',
      'sol',
    ]);
    expect(c.q('.fx-pf-ruban [data-trait="aire"]').length).toBe(0);
    expect(c.q('.fx-pf-ruban [data-trait="brin"]').length).toBe(BRINS + 1);
    expect(c.q('.fx-pf-ruban [data-garde]').length).toBe(1);
    expect(/\d/.test(c.q('.fx-pf-scene')[0]!.textContent!)).toBe(false);
  });

  it('le repere suit le compte, avant et apres le jour du cycle', () => {
    const c = poser();
    for (const t of [0, 0.3, 0.39, 0.5, 1]) {
      c.tenirA(t);
      expect(c.v('--fx-main-y')).toBe(hauteurA(TRAIT, t, HAUT));
    }
    const scene = c.q<HTMLElement>('.fx-pf-scene')[0]!;
    expect(scene.style.getPropertyValue('--fx-pf-sol-fin')).toBe(enPart(HAUT - Y_PLANCHER, HAUT));
    const fin = COMPTE[COMPTE.length - 1]![1];
    expect(scene.style.getPropertyValue('--fx-main-fin')).toBe(enPart(fin, HAUT));
  });

  it('la porte est deux fils de la societe, le plafond et le minimum : ni epingle, ni trait debout', () => {
    const c = poser();
    expect(c.q('.fx-pf-battants [data-trait="battant"]').map((e) => e.getAttribute('d'))).toEqual([
      courbe(PLAFOND),
      courbe(MINIMUM),
    ]);
    const arrets = c.q('.fx-pf-battants stop').map((e) => e.getAttribute('data-arret'));
    expect(arrets).toEqual(['garde-parti', 'battant', 'battant', 'garde-parti']);
    expect(c.q('.fx-pf-porte, .fx-pf-bascule')).toEqual([]);
  });

  it('le nom du cycle est sous son rond, celui du plancher au bout de son fil', () => {
    const c = poser();
    const lieu = (s: string) => {
      const { left, top } = c.q<HTMLElement>(s)[0]!.style;
      return [left, top].map((v) => Number.parseFloat(v));
    };
    expect(lieu('[data-mot="cycle"]')).toEqual(lieu('.fx-pf-decide'));
    expect(lieu('.fx-pf-decide')).toEqual([
      (CYCLE / LARGE) * 100,
      Number.parseFloat(enPart(Y_JOUR, HAUT)),
    ]);
    expect(lieu('[data-mot="plancher"]')).toEqual([
      96,
      Number.parseFloat(enPart(Y_PLANCHER, HAUT)),
    ]);
  });

  it('le nom de la part est au bout de ses brins, a leur hauteur', () => {
    const { left, top } = poser().q<HTMLElement>('[data-mot="part"]')[0]!.style;
    expect([left, top]).toEqual(['96%', enPart(hauteurDuFlot(960, MILIEU), HAUT)]);
  });

  it('une seule lumiere, celle de la marge : ce qui est parti n a pas la sienne', () => {
    const c = poser();
    expect(c.q('.fx-pf-lumiere').map((e) => e.getAttribute('data-lumiere'))).toEqual(['marge']);
  });

  it('chaque mot vient dans l ordre du chemin', () => {
    const c = poser();
    const des = (m: string) =>
      Number(c.q<HTMLElement>(`[data-mot="${m}"]`)[0]!.style.getPropertyValue('--fx-pf-des'));
    const ordre = ['cycle', 'porte', 'part', 'compte'].map(des);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    expect(new Set(ordre).size).toBe(4);
  });

  it('aucun mot ne vient pendant que le faisceau le traverse', () => {
    const c = poser();
    const des = (m: string) =>
      Number(c.q<HTMLElement>(`[data-mot="${m}"]`)[0]!.style.getPropertyValue('--fx-pf-des'));
    expect(des('cycle')).toBeGreaterThan((CYCLE - 40) / 920 + 1 / 12);
    expect(des('compte')).toBe(1);
  });

  it('chemin : les quatre phrases se lisent sous le dessin, dans leur ordre', () => {
    expect(poser().phrases()).toEqual(LIGNES);
  });

  it('des phrases sans tete ou sans plancher se lisent, sans dessin', () => {
    for (const lignes of [
      ['Une phrase sans tete.', ...LIGNES.slice(1)],
      [...LIGNES.slice(0, 3), 'Apres fictif : plus pres.'],
      LIGNES.slice(0, 3),
      [],
    ]) {
      const c = poser(lignes);
      expect(c.q('.fx-pf-scene, input')).toEqual([]);
      const lu = c.container.textContent!.replace(/\s/g, ' ');
      for (const l of lignes) expect(lu).toContain(l);
      cleanup();
    }
  });

  it('chemin : le dessin est cache au lecteur d ecran, et la poignee est decrite par les phrases', () => {
    const c = poser();
    expect(c.q('.fx-pf-scene').map((e) => e.getAttribute('aria-hidden'))).toEqual(['true']);
    const id = c.regle()!.getAttribute('aria-describedby');
    const dites = c.q('[id]').find((e) => e.id === id)!;
    expect(dites.textContent!.replace(/\s/g, ' ')).toBe(LIGNES.slice(0, 4).join(''));
  });

  it('chemin : le repere reste sous le doigt : la marge de la poignee est celle du dessin', () => {
    const c = poser();
    const dessin = c.q<HTMLElement>('.fx-tenue-dessin')[0]!;
    dessin.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
    for (const x of [40, 500, 1000 - 40]) {
      act(() => {
        const e = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: x });
        Object.defineProperties(e, {
          pointerId: { value: 1 },
          isPrimary: { value: true },
          pointerType: { value: 'mouse' },
        });
        dessin.dispatchEvent(e);
      });
      expect(Number(c.regle()!.value)).toBeCloseTo(((x - 40) / (1000 - 2 * 40)) * 100, 1);
    }
  });

  it('chemin : Rejouer n existe que la ou le mouvement est permis, et rejoue du debut a la fin', () => {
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
    jouerA(400 + 3400 / 2);
    expect(c.v('--fx-t')).toBe('0.5000');
    jouerA(400 + 3400);
    expect(c.v('--fx-t')).toBe('1.0000');
    expect(images).toEqual([]);
  });

  it('chemin : le rond tenu est sur tout le dessin, et sa marge est celle de la feuille', () => {
    const scene = poser().q<HTMLElement>('.fx-pf-scene')[0]!;
    expect(scene.lastElementChild!.className).toBe('fx-main-bout');
    expect(scene.style.getPropertyValue('--fx-pf-de')).toBe('4.00%');
  });

  it('chemin : deux planches sur la page : chaque peinture garde la sienne', () => {
    const { container } = render(
      <>
        <Schema id="a" lignes={LIGNES} texte="" attributs={{}} carte={1} videoId={null} />
        <Schema id="b" lignes={LIGNES} texte="" attributs={{}} carte={1} videoId={null} />
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const prises = [...container.innerHTML.matchAll(/url\(#([^)"&]+)\)/g)].map((m) => m[1]!);
    expect(prises.length).toBeGreaterThan(1);
    expect(prises.every((p) => ids.includes(p) && /^[a-zA-Z0-9_-]+$/.test(p))).toBe(true);
  });
});
