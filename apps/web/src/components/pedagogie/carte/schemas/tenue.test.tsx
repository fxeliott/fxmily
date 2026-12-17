// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

import { Tenue, type Avance } from './tenue';

/** A drawing 200 px wide, its left edge at 100: 150 is a quarter of it, 250 three quarters. */
let reduit = false;
let images: FrameRequestCallback[] = [];
const ecoutes = new Set<() => void>();
beforeEach(() => {
  reduit = false;
  images = [];
  ecoutes.clear();
  vi.stubGlobal('matchMedia', (requete: string) => ({
    matches: reduit && requete.includes('reduce'),
    media: requete,
    addEventListener: (_: string, f: () => void) => ecoutes.add(f),
    removeEventListener: (_: string, f: () => void) => ecoutes.delete(f),
  }));
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
  vi.stubGlobal(
    'cancelAnimationFrame',
    vi.fn((n: number) => {
      images[n - 1] = () => undefined;
    }),
  );
  vi.spyOn(performance, 'now').mockReturnValue(5000);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 100,
    width: 200,
  } as DOMRect);
  let tenu: number | null = null;
  Object.assign(Element.prototype, {
    setPointerCapture: (n: number) => {
      tenu = n;
    },
    hasPointerCapture: (n: number) => tenu === n,
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const nom of ['setPointerCapture', 'hasPointerCapture'])
    Reflect.deleteProperty(Element.prototype, nom);
});

type Reglages = {
  rejeu?: number;
  duree?: number;
  marge?: number;
  decritPar?: string;
  onAvance?: Avance;
};
function monter(props: Reglages = {}) {
  const contenu = (p: Reglages) => (
    <Tenue {...p}>
      <p>un dessin</p>
      <button type="button">un bouton du dessin</button>
    </Tenue>
  );
  const vue = render(contenu(props));
  const racine = vue.container.querySelector<HTMLElement>('.fx-tenue')!;
  return {
    racine,
    dessin: racine.querySelector<HTMLElement>('.fx-tenue-dessin')!,
    regle: screen.getByRole<HTMLInputElement>('slider', { name: COPY['schema.tenue.regle'] }),
    t: () => Number(racine.style.getPropertyValue('--fx-t')),
    changer: (p: Reglages) => vue.rerender(contenu(p)),
  };
}
const souris = { pointerId: 7, pointerType: 'mouse', button: 0, isPrimary: true };
const doigt = { pointerId: 9, pointerType: 'touch', button: 0, isPrimary: true };

describe('un dessin tenu', () => {
  it('au repos il est entier, et sa regle est au bout', () => {
    const { t, regle } = monter();
    expect(t()).toBe(1);
    expect(regle.value).toBe('100');
    expect(regle.getAttribute('aria-valuetext')).toBe('100 %');
    expect(images).toHaveLength(0);
  });

  it('la regle tenue le fait avancer, et le dit en pour cent', () => {
    const { t, regle } = monter();
    fireEvent.input(regle, { target: { value: '37.5' } });
    expect(t()).toBe(0.375);
    expect(regle.getAttribute('aria-valuetext')).toBe('38 %');
    fireEvent.input(regle, { target: { value: '0' } });
    expect(t()).toBe(0);
  });

  it('la souris posee sur le dessin l y mene, et il la suit tant qu elle tient', () => {
    const { t, dessin, regle } = monter();
    fireEvent.pointerMove(dessin, { ...souris, clientX: 120 });
    expect(t()).toBe(1);
    fireEvent.pointerDown(dessin, { ...souris, clientX: 150 });
    expect(t()).toBe(0.25);
    fireEvent.pointerMove(dessin, { ...souris, clientX: 250 });
    expect(t()).toBe(0.75);
    expect(regle.value).toBe('75');
  });

  it('sur le papier il est entier, ses reperes aussi, et il le reste', () => {
    const vus: number[] = [];
    const poses = vi.spyOn(window, 'addEventListener');
    const retires = vi.spyOn(window, 'removeEventListener');
    const { t, regle } = monter({ onAvance: (v) => vus.push(v) });
    const papier = poses.mock.calls.filter(([nom]) => nom === 'beforeprint').map(([, f]) => f);
    expect(papier).toHaveLength(1);
    fireEvent.input(regle, { target: { value: '33' } });
    expect(t()).toBe(0.33);
    fireEvent(window, new Event('beforeprint'));
    expect(t()).toBe(1);
    expect(vus.at(-1)).toBe(1);
    cleanup();
    const n = vus.length;
    fireEvent(window, new Event('beforeprint'));
    expect(vus).toHaveLength(n);
    expect(retires).toHaveBeenCalledWith('beforeprint', papier[0]);
  });

  it('une main sortie du dessin le laisse a son bord', () => {
    const { t, dessin } = monter();
    fireEvent.pointerDown(dessin, { ...souris, clientX: 20 });
    expect(t()).toBe(0);
    fireEvent.pointerMove(dessin, { ...souris, clientX: 900 });
    expect(t()).toBe(1);
  });

  it('un doigt qui fait defiler la page ne bouge pas le dessin', () => {
    const { t, dessin } = monter();
    fireEvent.pointerDown(dessin, { ...doigt, clientX: 150 });
    fireEvent.pointerMove(dessin, { ...doigt, clientX: 153 });
    fireEvent.pointerCancel(dessin, doigt);
    fireEvent.pointerUp(dessin, { ...doigt, clientX: 153 });
    expect(t()).toBe(1);
  });

  it('un pouce penche qui fait defiler ne bouge ni le dessin ni sa regle', () => {
    const { t, dessin, regle } = monter();
    fireEvent.pointerDown(dessin, { ...doigt, clientX: 150, clientY: 300 });
    fireEvent.pointerMove(dessin, { ...doigt, clientX: 165, clientY: 270 });
    expect(t()).toBe(1);
    fireEvent.pointerCancel(dessin, doigt);
    fireEvent.pointerDown(regle, { ...doigt, clientX: 150, clientY: 300 });
    fireEvent.input(regle, { target: { value: '40' } });
    fireEvent.pointerMove(regle, { ...doigt, clientX: 165, clientY: 270 });
    expect(t()).toBe(1);
    fireEvent.pointerCancel(regle, doigt);
    expect(t()).toBe(1);
  });

  it('deux doigts dont le premier est sur la regle zooment : le dessin reste, et la regle reprend apres', () => {
    const { t, regle } = monter();
    fireEvent.input(regle, { target: { value: '60' } });
    const zoomer = () => {
      const e = new Event('pointerdown', { bubbles: true });
      Object.defineProperty(e, 'isPrimary', { value: false });
      act(() => void document.body.dispatchEvent(e));
    };
    fireEvent.pointerDown(regle, { ...doigt, clientX: 150 });
    fireEvent.input(regle, { target: { value: '20' } });
    zoomer();
    fireEvent.input(regle, { target: { value: '4' } });
    fireEvent.pointerMove(regle, { ...doigt, clientX: 250 });
    expect(t()).toBe(0.6);
    expect(regle.value).toBe('60');
    fireEvent.pointerUp(regle, doigt);
    fireEvent.pointerDown(regle, { ...doigt, clientX: 150 });
    fireEvent.input(regle, { target: { value: '30' } });
    fireEvent.pointerMove(regle, { ...doigt, clientX: 170 });
    expect(t()).toBe(0.3);
    zoomer();
    fireEvent.input(regle, { target: { value: '70' } });
    expect(t()).toBe(0.3);
    fireEvent.keyDown(regle, { key: 'ArrowRight' });
    fireEvent.input(regle, { target: { value: '31' } });
    expect(t()).toBe(0.31);
  });

  it('un stylet lache hors de la regle ne la bloque pas', () => {
    const { t, regle } = monter();
    fireEvent.pointerDown(regle, { ...doigt, pointerType: 'pen', clientX: 150 });
    fireEvent.input(regle, { target: { value: '50' } });
    expect(t()).toBe(0.5);
    fireEvent.input(regle, { target: { value: '52' } });
    expect(t()).toBe(0.52);
  });

  it('un doigt parti de cote tient le dessin', () => {
    const { t, dessin } = monter();
    fireEvent.pointerDown(dessin, { ...doigt, clientX: 150 });
    expect(t()).toBe(1);
    fireEvent.pointerMove(dessin, { ...doigt, clientX: 160 });
    expect(t()).toBe(0.3);
    fireEvent.pointerMove(dessin, { ...doigt, clientX: 161 });
    expect(t()).toBe(0.305);
  });

  it('un doigt pose puis leve au meme endroit y mene le dessin', () => {
    const { t, dessin } = monter();
    fireEvent.pointerDown(dessin, { ...doigt, clientX: 250 });
    fireEvent.pointerUp(dessin, { ...doigt, clientX: 250 });
    expect(t()).toBe(0.75);
  });

  it('un bouton du dessin garde son appui, et l autre bouton de la souris ne tient rien', () => {
    const { t, dessin } = monter();
    fireEvent.pointerDown(screen.getByRole('button'), { ...souris, clientX: 150 });
    fireEvent.pointerDown(dessin, { ...souris, button: 2, clientX: 150 });
    expect(t()).toBe(1);
  });

  it('rejoue, sa regle revient au debut sous les yeux, puis il va a entier en deux secondes, et plus rien ne tourne', () => {
    const { t, changer } = monter();
    changer({ rejeu: 1 });
    expect(images).toHaveLength(1);
    const suite = [5000, 5200, 5400, 6400, 7400].map((quand, i) => {
      act(() => images[i]!(quand));
      return t();
    });
    expect(suite).toEqual([1, 0.5, 0, 0.5, 1]);
    expect(images).toHaveLength(5);
  });

  it('ou il y a des mots a lire il dure plus longtemps', () => {
    const { t, changer } = monter({ duree: 4000 });
    changer({ rejeu: 1, duree: 4000 });
    act(() => images[0]!(5400));
    act(() => images[1]!(7400));
    expect(t()).toBe(0.5);
  });

  it('un mouvement rendu apres coup ne le rejoue pas', () => {
    reduit = true;
    const { t, changer } = monter();
    changer({ rejeu: 1 });
    reduit = false;
    act(() => ecoutes.forEach((f) => f()));
    changer({ rejeu: 1 });
    expect(images).toHaveLength(0);
    expect(t()).toBe(1);
  });

  it('un mouvement refuse pendant qu il joue le montre entier', () => {
    const { t, changer } = monter();
    changer({ rejeu: 1 });
    act(() => images[0]!(5600));
    expect(t()).toBeLessThan(0.2);
    reduit = true;
    act(() => ecoutes.forEach((f) => f()));
    expect(t()).toBe(1);
  });

  it('en mouvement reduit il reste entier quand on le rejoue, mais la main le tient toujours', () => {
    reduit = true;
    const { t, regle, changer } = monter();
    changer({ rejeu: 1 });
    expect(images).toHaveLength(0);
    expect(t()).toBe(1);
    fireEvent.input(regle, { target: { value: '20' } });
    expect(t()).toBe(0.2);
  });

  it('une main posee pendant qu il joue l arrete la', () => {
    const { t, dessin, changer } = monter();
    changer({ rejeu: 1 });
    act(() => images[0]!(5200));
    fireEvent.pointerDown(dessin, { ...souris, clientX: 250 });
    expect(cancelAnimationFrame).toHaveBeenLastCalledWith(2);
    act(() => images[1]!(5400));
    expect(t()).toBe(0.75);
  });

  it('une main posee sur la regle pendant qu il joue l arrete aussi', () => {
    const { t, regle, changer } = monter();
    changer({ rejeu: 1 });
    act(() => images[0]!(5600));
    const ou = t();
    fireEvent.pointerDown(regle, { ...souris });
    act(() => images[1]!(6400));
    expect(t()).toBe(ou);
  });

  it('deux doigts qui zooment ne le bougent pas', () => {
    const { t, dessin } = monter();
    fireEvent.pointerDown(dessin, { ...doigt, isPrimary: true, clientX: 150 });
    fireEvent.pointerDown(dessin, { ...doigt, pointerId: 10, isPrimary: false, clientX: 250 });
    fireEvent.pointerMove(dessin, { ...doigt, isPrimary: true, clientX: 120 });
    fireEvent.pointerMove(dessin, { ...doigt, pointerId: 10, isPrimary: false, clientX: 290 });
    fireEvent.pointerUp(dessin, { ...doigt, pointerId: 10, isPrimary: false, clientX: 290 });
    expect(t()).toBe(1);
  });

  it('un second doigt pose hors du dessin le laisse ou il est, meme deja tenu', () => {
    const { t, dessin } = monter();
    const second = () => {
      const e = new Event('pointerdown', { bubbles: true });
      Object.defineProperty(e, 'isPrimary', { value: false });
      document.body.dispatchEvent(e);
    };
    fireEvent.pointerDown(dessin, { ...doigt, clientX: 150 });
    second();
    fireEvent.pointerMove(dessin, { ...doigt, clientX: 190 });
    fireEvent.pointerUp(dessin, { ...doigt, clientX: 190 });
    expect(t()).toBe(1);
    fireEvent.pointerDown(dessin, { ...doigt, clientX: 150 });
    fireEvent.pointerMove(dessin, { ...doigt, clientX: 160 });
    expect(t()).toBe(0.3);
    second();
    fireEvent.pointerMove(dessin, { ...doigt, clientX: 290 });
    expect(t()).toBe(0.3);
  });

  it('la page qui defile sous un pouce pose sur la regle rend le dessin a sa place', () => {
    const { t, regle } = monter();
    fireEvent.input(regle, { target: { value: '60' } });
    fireEvent.pointerDown(regle, doigt);
    fireEvent.input(regle, { target: { value: '34' } });
    // Nothing flashes: the drawing and its handle stay where they were until the thumb holds.
    expect(t()).toBe(0.6);
    expect(regle.value).toBe('60');
    fireEvent.pointerCancel(regle, doigt);
    expect(t()).toBe(0.6);
    fireEvent.input(regle, { target: { value: '61' } });
    expect(t()).toBe(0.61);
    // A thumb lifted has chosen: nothing comes back.
    fireEvent.pointerDown(regle, doigt);
    fireEvent.input(regle, { target: { value: '20' } });
    fireEvent.pointerUp(regle, doigt);
    fireEvent.pointerCancel(regle, doigt);
    expect(t()).toBe(0.2);
  });

  it('un pouce qui part de cote sur la regle la tient, un pouce pose la mene ou il est leve, une souris tout de suite', () => {
    const { t, regle } = monter();
    fireEvent.pointerDown(regle, { ...doigt, clientX: 150 });
    fireEvent.input(regle, { target: { value: '34' } });
    fireEvent.pointerMove(regle, { ...doigt, clientX: 154 });
    expect(t()).toBe(1);
    fireEvent.pointerMove(regle, { ...doigt, clientX: 160 });
    expect(t()).toBe(0.34);
    fireEvent.input(regle, { target: { value: '45' } });
    expect(t()).toBe(0.45);
    fireEvent.pointerUp(regle, doigt);
    fireEvent.pointerDown(regle, { ...doigt, clientX: 150 });
    fireEvent.input(regle, { target: { value: '80' } });
    expect(t()).toBe(0.45);
    fireEvent.pointerUp(regle, doigt);
    expect(t()).toBe(0.8);
    fireEvent.pointerDown(regle, souris);
    fireEvent.input(regle, { target: { value: '10' } });
    expect(t()).toBe(0.1);
  });

  it('un defilement pris sur la regle pendant qu il joue le laisse entier, jamais en route', () => {
    const { t, regle, changer } = monter();
    changer({ rejeu: 1 });
    act(() => images[0]!(5600));
    expect(t()).toBeLessThan(0.2);
    fireEvent.pointerDown(regle, doigt);
    fireEvent.pointerCancel(regle, doigt);
    expect(t()).toBe(1);
  });

  it('deux doigts qui zooment depuis la regle pendant qu il joue le laissent entier, jamais en route', () => {
    const { t, regle, changer } = monter();
    changer({ rejeu: 1 });
    act(() => images[0]!(5600));
    expect(t()).toBeLessThan(0.2);
    fireEvent.pointerDown(regle, { ...doigt, clientX: 150 });
    const e = new Event('pointerdown', { bubbles: true });
    Object.defineProperty(e, 'isPrimary', { value: false });
    act(() => void document.body.dispatchEvent(e));
    expect(t()).toBe(1);
  });

  it('un mouvement refuse ne touche pas au dessin qu il tient', () => {
    const { t, regle } = monter();
    fireEvent.input(regle, { target: { value: '28' } });
    reduit = true;
    act(() => ecoutes.forEach((f) => f()));
    expect(t()).toBe(0.28);
  });

  it('un stylet fait defiler comme un doigt, et tient de cote', () => {
    const { t, dessin } = monter();
    const stylet = { ...doigt, pointerType: 'pen' };
    fireEvent.pointerDown(dessin, { ...stylet, clientX: 150 });
    expect(t()).toBe(1);
    fireEvent.pointerMove(dessin, { ...stylet, clientX: 160 });
    expect(t()).toBe(0.3);
  });

  it('une marge garde le repere sous le doigt', () => {
    const { t, dessin } = monter({ marge: 0.1 });
    fireEvent.pointerDown(dessin, { ...souris, clientX: 120 });
    expect(t()).toBe(0);
    fireEvent.pointerMove(dessin, { ...souris, clientX: 200 });
    expect(t()).toBe(0.5);
    fireEvent.pointerMove(dessin, { ...souris, clientX: 280 });
    expect(t()).toBe(1);
  });

  it('la regle dit quels mots son dessin montre, et ne garde rien d un retour arriere', () => {
    const { regle } = monter({ decritPar: 'mots-fictifs' });
    expect(regle.getAttribute('aria-describedby')).toBe('mots-fictifs');
    expect(regle.getAttribute('autocomplete')).toBe('off');
  });

  it('ce que la feuille ne sait pas calculer recoit chaque avancement et la racine du dessin', () => {
    const onAvance = vi.fn();
    const { racine, regle } = monter({ onAvance });
    fireEvent.input(regle, { target: { value: '60' } });
    expect(onAvance).toHaveBeenLastCalledWith(0.6, racine);
  });
});
