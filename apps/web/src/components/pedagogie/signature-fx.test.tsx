// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

import { CADRE_FX, CHEMINS_FX, SignatureFx } from './signature-fx';

/**
 * The logo, the FX of the app, as the signature of the formation: one name for a screen
 * reader, the letters drawn from the trace of public/logo.png, revealed once when it comes into view, never in front of
 * him, never with reduced motion, never without the means to see it come.
 */
class FauxObservateur {
  static tous: FauxObservateur[] = [];
  observes: Element[] = [];
  deconnecte = false;
  rappel: (entrees: { isIntersecting: boolean; target: Element }[]) => void;
  options: IntersectionObserverInit | undefined;
  constructor(
    rappel: (entrees: { isIntersecting: boolean; target: Element }[]) => void,
    options?: IntersectionObserverInit,
  ) {
    this.rappel = rappel;
    this.options = options;
    FauxObservateur.tous.push(this);
  }
  observe(e: Element) {
    this.observes.push(e);
  }
  disconnect() {
    this.deconnecte = true;
  }
  unobserve() {}
  takeRecords() {
    return [];
  }
  entrer(visible: boolean) {
    this.rappel(this.observes.map((target) => ({ isIntersecting: visible, target })));
  }
}

/** Where the logo sits when the page comes alive, and what the member's screen asks for. */
function poser({
  haut,
  reduit = false,
  observateur = true,
}: {
  haut: number;
  reduit?: boolean;
  observateur?: boolean;
}) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    top: haut,
    bottom: haut + 38,
  } as DOMRect);
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (q: string) => ({ matches: reduit && q.includes('reduce') }) as MediaQueryList,
  });
  vi.stubGlobal('IntersectionObserver', observateur ? FauxObservateur : undefined);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'matchMedia');
  FauxObservateur.tous = [];
});

/** The vertices of a path of the trace, in order (M, L and the end point of an arc). */
const sommets = (d: string) =>
  [...d.matchAll(/[ML]([\d.]+) ([\d.]+)|A[\d.]+ [\d.]+ \d \d \d ([\d.]+) ([\d.]+)/g)].map((m) =>
    m[1] ? [Number(m[1]), Number(m[2])] : [Number(m[3]), Number(m[4])],
  );

describe('la signature FX', () => {
  it('un seul nom pour le lecteur d ecran, la marque ; les lettres sont un seul dessin cache, le trace du logo', () => {
    poser({ haut: 2000 });
    const { container } = render(<SignatureFx />);
    const signature = screen.getByRole('img', { name: COPY['marque.nom'] });
    expect(signature.getAttribute('aria-label')).toBe('Fxmily');
    const dessins = container.querySelectorAll('svg');
    expect(dessins).toHaveLength(1);
    expect(dessins[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(dessins[0]!.getAttribute('viewBox')).toBe(CADRE_FX);
    // The colour of the text, never his blue (the same defect could come back through the component).
    expect(dessins[0]!.getAttribute('fill')).toBe('currentColor');
    expect([...dessins[0]!.querySelectorAll('path')].map((p) => p.getAttribute('d'))).toEqual([
      ...CHEMINS_FX,
    ]);
    // Without `revelation` nothing waits and nothing watches, even off screen.
    expect(signature.hasAttribute('data-fx-revelable')).toBe(false);
    expect(signature.hasAttribute('data-fx-etat')).toBe(false);
    expect(FauxObservateur.tous).toHaveLength(0);
  });

  it('hors de l ecran quand la page s anime : elle attend cachee, puis se revele une fois, a son entree seulement', () => {
    poser({ haut: 2000 });
    render(<SignatureFx revelation />);
    const signature = screen.getByRole('img', { name: COPY['marque.nom'] });
    expect(signature.hasAttribute('data-fx-revelable')).toBe(true);
    expect(signature.getAttribute('data-fx-etat')).toBe('attente');
    const [o] = FauxObservateur.tous;
    expect(o!.observes).toEqual([signature]);
    // It enters when it is 15 % of the screen above the bottom edge, never while still under it.
    expect(o!.options?.rootMargin).toBe('0px 0px -15% 0px');
    o!.entrer(false);
    expect(signature.getAttribute('data-fx-etat')).toBe('attente');
    expect(o!.deconnecte).toBe(false);
    o!.entrer(true);
    expect(signature.getAttribute('data-fx-etat')).toBe('revelee');
    expect(o!.deconnecte).toBe(true);
  });

  it('deja a l ecran quand la page s anime, meme coupee par un bord : elle reste entiere, aucune lettre ne disparait devant lui', () => {
    // Inside, cut by the top edge, cut by the bottom edge (the screen of jsdom is 768 high, the logo 38): all on screen.
    for (const haut of [300, -10, 750]) {
      poser({ haut });
      render(<SignatureFx revelation />);
      expect(
        screen.getByRole('img', { name: COPY['marque.nom'] }).hasAttribute('data-fx-etat'),
        `haut ${haut}`,
      ).toBe(false);
      expect(FauxObservateur.tous).toHaveLength(0);
      cleanup();
    }
  });

  it('au-dessus de l ecran (il revient vers le haut) : elle attend, comme sous l ecran', () => {
    poser({ haut: -100 });
    render(<SignatureFx revelation />);
    expect(screen.getByRole('img', { name: COPY['marque.nom'] }).getAttribute('data-fx-etat')).toBe(
      'attente',
    );
  });

  it('si l effet se defait avant son entree, elle ne reste jamais cachee : l attente est levee, l observateur coupe', () => {
    poser({ haut: 2000 });
    const { rerender } = render(<SignatureFx revelation />);
    const signature = screen.getByRole('img', { name: COPY['marque.nom'] });
    expect(signature.getAttribute('data-fx-etat')).toBe('attente');
    rerender(<SignatureFx revelation={false} />);
    expect(signature.hasAttribute('data-fx-etat')).toBe(false);
    expect(FauxObservateur.tous[0]!.deconnecte).toBe(true);
  });

  it('en mouvement reduit, ou sans moyen de la voir venir : elle est simplement la, entiere', () => {
    poser({ haut: 2000, reduit: true });
    render(<SignatureFx revelation />);
    expect(screen.getByRole('img', { name: COPY['marque.nom'] }).hasAttribute('data-fx-etat')).toBe(
      false,
    );
    cleanup();
    vi.unstubAllGlobals();
    poser({ haut: 2000, observateur: false });
    render(<SignatureFx revelation />);
    expect(screen.getByRole('img', { name: COPY['marque.nom'] }).hasAttribute('data-fx-etat')).toBe(
      false,
    );
    expect(FauxObservateur.tous).toHaveLength(0);
  });

  it('le trace garde la construction du logo : la grande barre du X monte a 47,6 degres, la coupe du F la suit', () => {
    const pente = ([x1, y1]: number[], [x2, y2]: number[]) =>
      (Math.atan2(Math.abs(y2! - y1!), Math.abs(x2! - x1!)) * 180) / Math.PI;
    const x = sommets(CHEMINS_FX[2]);
    expect(pente(x[0]!, x[1]!)).toBeCloseTo(47.6, 1);
    const f = sommets(CHEMINS_FX[0]);
    // The top bar of the F: its right end cut from (236.94, 0) to (189.56, 52).
    expect(Math.abs(pente(f[2]!, f[3]!) - pente(x[0]!, x[1]!))).toBeLessThan(0.5);
  });
});
