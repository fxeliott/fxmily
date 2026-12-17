// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Eau } from '@/components/pedagogie/eau';

/** An image of 720 by 400, its water from the half down to 90 %. */
const NAPPE = { haut: 0.5, bas: 0.9 };
let reduit = false;
let images: FrameRequestCallback[] = [];
let maintenant = 1000;
const appels: string[] = [];
/** Where each ring was drawn, along the image. */
const places: number[] = [];
beforeEach(() => {
  places.length = 0;
  reduit = false;
  images = [];
  maintenant = 1000;
  appels.length = 0;
  vi.stubGlobal('matchMedia', (requete: string) => ({
    matches: reduit && requete.includes('reduce'),
  }));
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.spyOn(performance, 'now').mockImplementation(() => maintenant);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 720,
    height: 400,
  } as DOMRect);
  const x = new Proxy({} as Record<string, unknown>, {
    get: (o, nom: string) =>
      nom in o
        ? o[nom]
        : (...a: unknown[]) => {
            appels.push(nom);
            if (nom === 'ellipse') places.push(a[0] as number);
            return { addColorStop: () => undefined };
          },
    set: (o, nom: string, v) => {
      o[nom] = v;
      return true;
    },
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(x as never);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function monter() {
  const vue = render(
    <div data-testid="image">
      <Eau nappe={NAPPE} />
    </div>,
  );
  return { ...vue, image: vue.getByTestId('image'), toile: vue.container.querySelector('canvas')! };
}
const dans = { clientX: 300, clientY: 300 };
/** Plays every image asked for until none is, 100 ms apart ; how many were drawn. */
function finir(): number {
  let n = 0;
  while (images.length > 0 && n < 200) {
    maintenant += 100;
    images.shift()!(maintenant);
    n++;
  }
  return n;
}

describe('l eau touchee', () => {
  it('avant le toucher rien n est dessine, et la toile est cachee au lecteur d ecran', () => {
    const { toile } = monter();
    expect(images).toHaveLength(0);
    expect(appels).toEqual([]);
    expect(toile.getAttribute('aria-hidden')).toBe('true');
    expect(toile.width).toBe(300);
  });

  it('un toucher fait un rond, qui meurt seul en moins de deux secondes', () => {
    const { image } = monter();
    fireEvent.pointerUp(image, { ...dans, pointerType: 'touch' });
    const n = finir();
    expect(appels).toContain('stroke');
    expect(n).toBeGreaterThan(5);
    expect(n).toBeLessThan(20);
    expect(appels.at(-1)).toBe('clearRect');
  });

  it('un second toucher ne double pas le dessin : une seule image a la fois', () => {
    const { image } = monter();
    fireEvent.pointerUp(image, { ...dans, pointerType: 'touch' });
    fireEvent.pointerUp(image, { ...dans, clientX: 500, pointerType: 'touch' });
    expect(images).toHaveLength(1);
  });

  it('une fois le rond mort, un nouveau toucher en refait un', () => {
    const { image } = monter();
    fireEvent.pointerUp(image, { ...dans, pointerType: 'touch' });
    finir();
    appels.length = 0;
    fireEvent.pointerUp(image, { ...dans, pointerType: 'touch' });
    finir();
    expect(appels).toContain('stroke');
  });

  it('au-dessus du bord il n y a pas d eau, ni apres sa fin', () => {
    const { image } = monter();
    fireEvent.pointerDown(image, { clientX: 300, clientY: 120, pointerType: 'mouse' });
    expect(images).toHaveLength(0);
    fireEvent.pointerDown(image, { clientX: 300, clientY: 380, pointerType: 'mouse' });
    expect(images).toHaveLength(0);
  });

  it('la souris qui traverse laisse un rond de loin en loin ; un doigt qui defile n en laisse pas', () => {
    const { image } = monter();
    fireEvent.pointerDown(image, { ...dans, pointerType: 'touch' });
    fireEvent.pointerMove(image, { ...dans, clientY: 240, pointerType: 'touch' });
    fireEvent.pointerCancel(image, { ...dans, clientY: 240, pointerType: 'touch' });
    expect(images).toHaveLength(0);
    fireEvent.pointerMove(image, { ...dans, pointerType: 'mouse' });
    expect(images).toHaveLength(1);
    finir();
    fireEvent.pointerMove(image, { ...dans, clientX: 340, pointerType: 'mouse' });
    expect(images).toHaveLength(0);
    fireEvent.pointerMove(image, { ...dans, clientX: 420, pointerType: 'mouse' });
    expect(images).toHaveLength(1);
  });

  it('un rond n est jamais coupe pour un autre : au-dela de quatre, rien de plus', () => {
    const { image } = monter();
    const traits = () => appels.filter((f) => f === 'ellipse').length;
    for (let k = 0; k < 4; k++)
      fireEvent.pointerUp(image, { ...dans, clientX: 80 + 170 * k, pointerType: 'touch' });
    maintenant += 100;
    images.shift()!(maintenant);
    const quatre = traits();
    const premiers = [...new Set(places)].sort((a, b) => a - b);
    expect(premiers).toEqual([80, 250, 420, 590]);
    appels.length = 0;
    places.length = 0;
    fireEvent.pointerUp(image, { ...dans, clientX: 660, clientY: 350, pointerType: 'touch' });
    images.shift()!(maintenant);
    expect(quatre).toBeGreaterThan(0);
    expect(traits()).toBe(quatre);
    expect([...new Set(places)].sort((a, b) => a - b)).toEqual(premiers);
  });

  it('en mouvement reduit l eau ne bouge jamais', () => {
    reduit = true;
    const { image } = monter();
    fireEvent.pointerDown(image, { ...dans, pointerType: 'mouse' });
    expect(images).toHaveLength(0);
  });

  it('un mouvement refuse pendant qu un rond vit l efface aussitot', () => {
    const { image } = monter();
    fireEvent.pointerUp(image, { ...dans, pointerType: 'touch' });
    maintenant += 100;
    images.shift()!(maintenant);
    reduit = true;
    appels.length = 0;
    images.shift()!(maintenant + 16);
    expect(appels).not.toContain('stroke');
    expect(images).toHaveLength(0);
  });

  it('demontee, elle n ecoute plus et n anime plus', () => {
    const { image, rerender } = monter();
    // Once its ring is dead nothing is pending: a touch heard after it left would ask for an image again.
    fireEvent.pointerDown(image, { ...dans, pointerType: 'mouse' });
    finir();
    fireEvent.pointerDown(image, { ...dans, pointerType: 'mouse' });
    const demandee = images.length;
    expect(demandee).toBe(1);
    finir();
    rerender(<div data-testid="image" />);
    fireEvent.pointerDown(image, { ...dans, pointerType: 'mouse' });
    expect(images).toHaveLength(0);
  });

  it('demontee pendant qu un rond vit, son image est annulee', () => {
    const { image, rerender } = monter();
    fireEvent.pointerDown(image, { ...dans, pointerType: 'mouse' });
    rerender(<div data-testid="image" />);
    expect(cancelAnimationFrame).toHaveBeenCalledWith(1);
    images = [];
    fireEvent.pointerDown(image, { ...dans, pointerType: 'mouse' });
    expect(images).toHaveLength(0);
  });

  it('sans toile utilisable, la page reste', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { image } = monter();
    fireEvent.pointerUp(image, { ...dans, pointerType: 'touch' });
    expect(() => finir()).not.toThrow();
    expect(appels).toEqual([]);
  });
});
