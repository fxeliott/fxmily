// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { BASCULE, HAUT, sol, tracer } from '@/lib/pedagogie/gravure/base-du-lendemain';
import { courbe } from '@/lib/pedagogie/lumiere';

import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';
import { hauteurA } from './prop-firms-commun';
import { Schema } from './base-du-lendemain';

/** The base of the next day as a member meets it. Fictive lines only. */
const LIGNES = [
  'A l heure fictive : solde 200, un trade ouvert a +6, equite 206.',
  'La photo fictive : la base fictive vaut 206.',
  'Le matin fictif, le trade revient : equite 200.',
  'Sans perte, 6 de ta marge fictive sont deja partis.',
];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="base-du-lendemain"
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

const TRACE = tracer({ solde: 200, equite: 206, base: 206, matin: 200 })!;

/** Reduced motion unless a test allows it: the drawings are whole and still. */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

describe('base du lendemain', () => {
  it('au repos le dessin est entier, avec les mots et les nombres du bloc, et aucun autre', () => {
    const c = poser();
    expect(c.regle()!.value).toBe('100');
    expect(
      ['solde', 'equite', 'base', 'perdu', 'matin', 'heure', 'quand'].map((m) => c.mot(m)[0]),
    ).toEqual([
      'solde 200',
      'equite 206',
      'base fictive 206',
      '6 de ta marge deja partis',
      'equite 200',
      'heure fictive',
      'le matin fictif',
    ]);
    const dits = LIGNES.join(' ').match(/\d+/g)!;
    for (const m of c.q('.fx-pf-mot'))
      for (const n of m.textContent!.match(/\d+/g) ?? []) expect(dits).toContain(n);
  });

  it('la base et la limite du jour sont a la hauteur des nombres dits', () => {
    const c = poser();
    const haut = (n: string) =>
      Number.parseFloat(c.q<HTMLElement>(`[data-niveau="${n}"]`)[0]!.style.top) / 100;
    expect(haut('limite')).toBeCloseTo(TRACE.yLimite / HAUT, 3);
    expect(haut('base')).toBeCloseTo(TRACE.yBase / HAUT, 3);
  });

  it('rien ne remplit la gauche : la lumiere ne dit que la marge, de la photo au matin', () => {
    const c = poser();
    const aires = c.q('[data-trait="aire"]').map((e) => e.getAttribute('d')!);
    expect(aires.length).toBe(2);
    for (const d of aires) expect(d.startsWith(`M${BASCULE} `)).toBe(true);
  });

  it('a t = 0 le trade a venir est la, en pale, et les niveaux ne sont pas encore nes', () => {
    const c = poser();
    expect(c.q('[data-trait="avenir"]')[0]!.getAttribute('d')).toBe(courbe(TRACE.equite));
    const scene = c.q<HTMLElement>('.fx-pf-scene')[0]!;
    expect(scene.style.getPropertyValue('--fx-pf-bascule')).toBe(enPart(BASCULE, 1000));
    expect(Number(scene.style.getPropertyValue('--fx-pf-des-bascule'))).toBeCloseTo(
      (BASCULE - 40) / 920,
      4,
    );
    expect(c.q('[data-niveau]').map((e) => e.getAttribute('data-niveau'))).toEqual([
      'base',
      'limite',
    ]);
  });

  it('le repere suit l equite, du soir au lendemain matin', () => {
    const c = poser();
    for (const t of [0, 0.25, 0.39, 0.6, 1]) {
      c.tenirA(t);
      expect(c.v('--fx-main-y')).toBe(hauteurA(courbe(TRACE.equite), t, HAUT));
    }
    const scene = c.q<HTMLElement>('.fx-pf-scene')[0]!;
    expect(scene.style.getPropertyValue('--fx-main-fin')).toBe(enPart(TRACE.yMatin, HAUT));
  });

  it('le faisceau s arrete au solde avant la remise a zero, au bout de la marge apres', () => {
    const c = poser();
    for (const t of [0, 0.2, 0.38]) {
      c.tenirA(t);
      expect(c.v('--fx-pf-sol')).toBe(enPart(HAUT - TRACE.ySolde, HAUT));
    }
    for (const t of [0.4, 0.7, 1]) {
      c.tenirA(t);
      expect(c.v('--fx-pf-sol')).toBe(enPart(HAUT - TRACE.yLimite, HAUT));
      expect(sol(TRACE, t)).toBe(TRACE.yLimite);
    }
  });

  it('ce qui est parti n est dit qu une fois le trade revenu', () => {
    const c = poser();
    const des = (m: string) =>
      Number(c.q<HTMLElement>(`[data-mot="${m}"]`)[0]!.style.getPropertyValue('--fx-pf-des'));
    expect(des('perdu')).toBeGreaterThan(des('base'));
    expect(des('base')).toBeGreaterThan(des('equite'));
    expect(des('matin')).toBeGreaterThanOrEqual(des('perdu'));
  });

  it('base : les quatre phrases se lisent sous le dessin, dans leur ordre', () => {
    expect(poser().phrases()).toEqual(LIGNES);
  });

  it('des phrases ou des nombres qui racontent autre chose se lisent, sans dessin', () => {
    for (const lignes of [
      [LIGNES[0]!.replace('equite 206', 'equite 198'), ...LIGNES.slice(1)],
      [LIGNES[0]!, 'La photo fictive : la base fictive vaut 200.', ...LIGNES.slice(2)],
      [...LIGNES.slice(0, 3), 'Une autre fin.'],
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

  it('base : le dessin est cache au lecteur d ecran, et la poignee est decrite par les phrases', () => {
    const c = poser();
    expect(c.q('.fx-pf-scene').map((e) => e.getAttribute('aria-hidden'))).toEqual(['true']);
    const id = c.regle()!.getAttribute('aria-describedby');
    const dites = c.q('[id]').find((e) => e.id === id)!;
    expect(dites.textContent!.replace(/\s/g, ' ')).toBe(LIGNES.slice(0, 4).join(''));
  });

  it('base : le repere reste sous le doigt : la marge de la poignee est celle du dessin', () => {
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

  it('base : Rejouer n existe que la ou le mouvement est permis, et rejoue du debut a la fin', () => {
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
    jouerA(400 + 3200 / 2);
    expect(c.v('--fx-t')).toBe('0.5000');
    jouerA(400 + 3200);
    expect(c.v('--fx-t')).toBe('1.0000');
    expect(images).toEqual([]);
  });

  it('base : le rond tenu est sur tout le dessin, et sa marge est celle de la feuille', () => {
    const scene = poser().q<HTMLElement>('.fx-pf-scene')[0]!;
    expect(scene.lastElementChild!.className).toBe('fx-main-bout');
    expect(scene.style.getPropertyValue('--fx-pf-de')).toBe('4.00%');
  });

  it('base : deux planches sur la page : chaque peinture garde la sienne', () => {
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
