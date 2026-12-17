// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import {
  A,
  COURBE,
  DE,
  HAUT,
  LARGE,
  LIGNE,
  place,
  TOI,
} from '@/lib/pedagogie/gravure/carte4-place';
import { hauteurDe } from '@/lib/pedagogie/lumiere';

import { Schema } from './placement-ou-trading';

/** Card 4 as a member meets it: two drawings whole at rest, each held by its own rail. Fictive lines only. */
const K = 'schema.placement-ou-trading';
const LIGNES = ['Premier fictif : une suite fictive.', 'Second fictif : une autre suite.'];
const ACTEURS = ['banques', 'fonds', 'algorithmes', 'pros'] as const;

function poser(lignes: readonly string[] = LIGNES) {
  const { container, unmount } = render(
    <div data-formation="">
      <Schema
        id="placement-ou-trading"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={4}
        videoId={null}
      />
    </div>,
  );
  const tenues = [...container.querySelectorAll<HTMLElement>('.fx-tenue')];
  const regles = [...container.querySelectorAll<HTMLInputElement>('input[type="range"]')];
  const arene = container.querySelector<HTMLElement>('[data-dessin="arene"]')!;
  const noms = [...container.querySelectorAll<HTMLElement>('.fx-arene-nom')];
  return {
    container,
    unmount,
    tenues,
    regles,
    arene,
    noms,
    tenirA: (dessin: number, t: number) =>
      fireEvent.input(regles[dessin]!, { target: { value: String(t * 100) } }),
    bandes: () =>
      [...container.querySelectorAll('.fx-arene-bandes [data-acteur]')].map((p) =>
        p.getAttribute('d'),
      ),
    fronts: () =>
      [...container.querySelectorAll('.fx-arene-bandes [data-front]')].map((p) =>
        p.getAttribute('d'),
      ),
    rond: () => arene.querySelector('radialGradient')!.getAttribute('gradientTransform'),
    trait: (nom: string) => arene.querySelector(`[data-trait="${nom}"]`)!.getAttribute('d'),
    /** Where the mark of a drawing stands, in share of its field, from the top. */
    repere: (dessin: number) =>
      Number.parseFloat(tenues[dessin]!.style.getPropertyValue('--fx-arene-y')) / 100,
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Reduced motion unless a test allows it: the drawings are whole and still. */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (requete: string) => ({
    matches: requete.includes('reduce'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

describe('carte 4, placement ou trading', () => {
  it('au repos les deux dessins sont entiers : les quatre bandes, leurs noms, sa ligne et sa lumiere', () => {
    const c = poser();
    const fin = place(1);
    expect(c.regles.map((r) => r.value)).toEqual(['100', '100']);
    expect(c.bandes()).toEqual(fin.bandes.map((b) => b.d));
    expect([c.fronts(), c.rond()]).toEqual([fin.bandes.map((b) => b.front), fin.rond]);
    // A mass has no edge: it is soft ; its front is sharp.
    const masses = c.container.querySelector('.fx-arene-masses')!;
    const doux = [...c.container.querySelectorAll('filter')].find(
      (f) => `url(#${f.id})` === masses.getAttribute('filter'),
    )!;
    const force = Number(doux.querySelector('feGaussianBlur')!.getAttribute('stdDeviation'));
    expect([force >= 4, masses.querySelectorAll('[data-acteur]').length]).toEqual([true, 4]);
    expect(masses.querySelectorAll('[data-front]')).toHaveLength(0);
    expect([c.trait('courbe'), c.trait('aire')]).toEqual([LIGNE, fin.lumiere]);
    expect(
      c.container
        .querySelector('[data-dessin="placement"] [data-trait="courbe"]')!
        .getAttribute('d'),
    ).toBe(COURBE);
  });

  it('chaque dessin est une seule image nommee, et ses seuls mots sont les siens, dans leur ordre', () => {
    const c = poser();
    const images = [...c.container.querySelectorAll('[role="img"]')];
    expect(images.map((i) => i.getAttribute('aria-label'))).toEqual([
      COPY[`${K}.dessin-placement`],
      COPY[`${K}.dessin-trading`],
    ]);
    expect(images.map((i) => i.textContent)).toEqual([
      COPY[`${K}.ton-capital`] + COPY[`${K}.le-temps`],
      ACTEURS.map((a) => COPY[`${K}.${a}`]).join('') + COPY[`${K}.toi`],
    ]);
    for (const svg of c.container.querySelectorAll('[role="img"] svg'))
      expect(svg.getAttribute('aria-hidden')).toBe('true');
  });

  it('tenir la poignee du trading : ils sont la des le depart, ils appuient, et sa ligne ne bouge pas', () => {
    const c = poser();
    const hauteur = () => c.arene.style.getPropertyValue('--fx-arene-y');
    expect(Number.parseFloat(hauteur()) / 100).toBeCloseTo(TOI / HAUT, 3);
    for (const t of [0, 0.3, 0.55, 0.75, 1]) {
      c.tenirA(1, t);
      const p = place(t);
      expect(c.bandes()).toEqual(p.bandes.map((b) => b.d));
      expect([c.fronts(), c.rond()]).toEqual([p.bandes.map((b) => b.front), p.rond]);
      expect([c.trait('courbe'), c.trait('aire')]).toEqual([LIGNE, p.lumiere]);
      // Nobody is hidden, at any moment ; nothing moves his mark up or down.
      expect(c.noms.map((n) => n.style.opacity)).toEqual(['', '', '', '']);
      expect(Number.parseFloat(hauteur()) / 100).toBeCloseTo(TOI / HAUT, 3);
      expect(c.tenues[1]!.style.getPropertyValue('--fx-arene-y')).toBe('');
    }
    expect(place(0).lumiere).not.toBe(place(1).lumiere);
  });

  it('le halo passe sous la ligne et sous le rond : le coeur du rond reste blanc', () => {
    const c = poser();
    for (const dessin of c.container.querySelectorAll('.fx-arene-dessin')) {
      const ordre = [...dessin.children].map((e) => e.className);
      expect(ordre.filter((n) => n === 'fx-arene-halo')).toHaveLength(1);
      expect(ordre.indexOf('fx-arene-halo')).toBeLessThan(ordre.indexOf('fx-arene-bout'));
    }
  });

  it('chaque nom suit sa bande : a sa hauteur, a chaque pas', () => {
    const c = poser();
    for (const t of [0.5, 0.8, 1]) {
      c.tenirA(1, t);
      c.noms.forEach((n, k) =>
        expect(Number.parseFloat(n.style.top) / 100).toBeCloseTo(place(t).bandes[k]!.y, 3),
      );
    }
    expect(
      [...c.container.querySelectorAll('.fx-arene-bandes path')].map(
        (p) => p.getAttribute('data-acteur') ?? `front ${p.getAttribute('data-front')}`,
      ),
    ).toEqual([...ACTEURS, ...ACTEURS.map((a) => `front ${a}`)]);
  });

  it('le repere du placement reste sur sa courbe, a chaque pas', () => {
    const c = poser();
    for (const t of [0, 0.2, 0.5, 0.77, 1]) {
      c.tenirA(0, t);
      expect(c.repere(0)).toBeCloseTo(hauteurDe(COURBE, t) / HAUT, 3);
    }
  });

  it('un dessin tenu ne bouge pas l autre', () => {
    const c = poser();
    c.tenirA(0, 0.2);
    expect([c.regles[1]!.value, c.tenues[1]!.style.getPropertyValue('--fx-t')]).toEqual([
      '100',
      '1',
    ]);
    c.tenirA(1, 0.6);
    expect(c.regles[0]!.value).toBe('20');
  });

  it('le repere reste sous le doigt : la marge de la poignee est celle du dessin', () => {
    const c = poser();
    c.tenues.forEach((tenue, k) => {
      const dessin = tenue.querySelector<HTMLElement>('.fx-tenue-dessin')!;
      dessin.getBoundingClientRect = () => ({ left: 0, width: LARGE }) as DOMRect;
      for (const x of [DE, 160, A]) {
        act(() => {
          const e = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: x });
          Object.defineProperties(e, {
            pointerId: { value: 1 },
            isPrimary: { value: true },
            pointerType: { value: 'mouse' },
          });
          dessin.dispatchEvent(e);
        });
        expect(Number(c.regles[k]!.value)).toBeCloseTo(((x - DE) / (A - DE)) * 100, 1);
      }
    });
  });

  it('chaque poignee est decrite par la phrase de son dessin', () => {
    const c = poser();
    const dites = c.regles.map((r) => {
      const id = r.getAttribute('aria-describedby')!;
      return [...c.container.querySelectorAll('[id]')].find((e) => e.id === id)!.textContent;
    });
    expect(dites.map((d) => d!.replace(/\s/g, ' '))).toEqual(LIGNES);
  });

  it('la tete de chaque phrase est en gras, sans un mot de plus ni de moins', () => {
    const c = poser();
    expect([...c.container.querySelectorAll('strong')].map((s) => s.textContent)).toEqual([
      'Premier fictif',
      'Second fictif',
    ]);
    const phrases = [...c.container.querySelectorAll('.fx-arene-texte')].map((p) =>
      p.textContent!.replace(/\s/g, ' '),
    );
    expect(phrases).toEqual(LIGNES);
  });

  it('une phrase de trop se lit sans dessin ; sans phrase, aucun dessin', () => {
    const c = poser([...LIGNES, 'Une phrase sans tete']);
    expect(c.container.querySelectorAll('.fx-arene-panneau').length).toBe(3);
    expect(c.regles.length).toBe(2);
    expect(c.container.textContent).toContain('Une phrase sans tete');
    cleanup();
    expect(poser([]).container.querySelector('input, [role="img"]')).toBeNull();
  });

  it('chaque lumiere prend son propre degrade, deux planches sur la page comprises', () => {
    const { container } = render(
      <>
        <Schema id="a" lignes={LIGNES} texte="" attributs={{}} carte={4} videoId={null} />
        <Schema id="b" lignes={LIGNES} texte="" attributs={{}} carte={4} videoId={null} />
      </>,
    );
    const ids = [...container.querySelectorAll('linearGradient, radialGradient')].map((g) => g.id);
    expect([ids.length, new Set(ids).size]).toEqual([6, 6]);
    const pris = [...container.querySelectorAll('[fill]')].flatMap(
      (p) => /^url\(["']?#([^"')]+)/.exec(p.getAttribute('fill')!)?.[1] ?? [],
    );
    expect(new Set(pris)).toEqual(new Set(ids));
    expect(ids.every((id) => /^[a-zA-Z0-9_-]+$/.test(id))).toBe(true);
  });

  it('Rejouer rejoue les deux la ou le mouvement est permis, et n existe pas ailleurs', () => {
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
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const c = poser();
    expect(c.tenues.map((t) => t.getAttribute('data-joue'))).toEqual(['0', '0']);
    const bouton = c.container.querySelector('button')!;
    expect(bouton.textContent).toBe(COPY['carte.schema.rejouer']);
    fireEvent.click(bouton);
    expect(c.tenues.map((t) => t.getAttribute('data-joue'))).toEqual(['1', '1']);
  });
});
