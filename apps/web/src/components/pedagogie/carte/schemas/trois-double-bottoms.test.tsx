// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';
import { TOUT, xDe } from '@/lib/pedagogie/gravure/m25b-marche';
import { MARCHES, MARGE, prix } from '@/lib/pedagogie/gravure/trois-double-bottoms';

import { Schema } from './trois-double-bottoms';

/** Fictive lines only: the words of the drawing are pieces of its own lines. */
const LIGNES = ['Un fictif.', 'Deux fictif.', 'Trois fictif.'];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="trois-double-bottoms"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={4}
        videoId={null}
      />
    </div>,
  );
  const q = (s: string) => container.querySelector<HTMLElement>(s);
  const regle = q('input[type="range"]') as HTMLInputElement;
  return {
    container,
    q,
    tous: (s: string) => [...container.querySelectorAll<HTMLElement>(s)],
    regle,
    tenue: q('.fx-tenue')!,
    tenirA: (t: number) => fireEvent.input(regle, { target: { value: String(t * 100) } }),
    /** How many bodies each field draws, in this layer of it: a body is one closed stroke. */
    corps: (part: string) =>
      [...container.querySelectorAll('.fx-doubles-champ')].map((e) =>
        [...e.querySelectorAll(`[data-part="${part}"] [data-part="corps"]`)]
          .map((p) => p.getAttribute('d')!.split('Z').length - 1)
          .reduce((a, b) => a + b, 0),
      ),
  };
}

afterEach(cleanup);

describe('trois double bottoms', () => {
  it('au repos les trois marches sont entiers, chacun sous son nom sans le point', () => {
    const c = poser();
    expect(c.tous('.fx-doubles-nom').map((n) => n.textContent)).toEqual([
      'Un fictif',
      'Deux fictif',
      'Trois fictif',
    ]);
    expect(c.corps('lue')).toEqual(MARCHES.map((m) => m.length));
    expect(c.corps('a-venir')).toEqual(MARCHES.map((m) => m.length));
  });

  it('le W derriere est le meme dans les trois', () => {
    const w = new Set(
      poser()
        .tous('.fx-doubles-w path')
        .map((p) => p.getAttribute('d')),
    );
    expect(w.size).toBe(1);
  });

  it('la main lit les trois a la fois, au meme instant', () => {
    const c = poser();
    for (const t of [0.5, 0.12, 0.8]) {
      c.tenirA(t);
      expect(
        c.tous('.fx-doubles-champ').map((e) => e.style.getPropertyValue('--fx-main-y')),
      ).toEqual(MARCHES.map((_, k) => enPart(prix(k, xDe(t, MARGE)), TOUT)));
    }
  });

  it('un pas de la main ne touche que quelques traits : jamais une bougie a la fois', () => {
    const c = poser();
    expect(c.tous('.fx-bougie').length).toBe(0);
    expect(c.container.querySelectorAll('.fx-tenue *').length).toBeLessThan(130);
  });

  it('un doigt sur un nom tient le dessin, comme sur tout le reste', () => {
    const c = poser();
    const dessin = c.q('.fx-tenue-dessin')!;
    dessin.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
    const vus: string[] = [];
    const noter = (e: PointerEvent) => vus.push(e.pointerType);
    document.addEventListener('pointerdown', noter);
    for (const pointerType of ['touch', 'mouse'])
      fireEvent.pointerDown(c.q('.fx-doubles-nom')!, {
        button: 0,
        isPrimary: true,
        pointerType,
        clientX: 30,
        pointerId: 1,
      });
    document.removeEventListener('pointerdown', noter);
    expect(vus).toEqual(['touch']);
  });

  it('la poignee est decrite par les trois noms, et les dessins ne les relisent pas', () => {
    const c = poser();
    const ids = c.regle.getAttribute('aria-describedby')!.split(' ');
    expect(ids.map((i) => document.getElementById(i)!.textContent)).toEqual([
      'Un fictif',
      'Deux fictif',
      'Trois fictif',
    ]);
    expect(c.tous('.fx-doubles-champ').map((e) => e.getAttribute('aria-hidden'))).toEqual([
      'true',
      'true',
      'true',
    ]);
    expect(c.tous('[role="img"]').length).toBe(0);
  });

  it('un appui sur un nom ne prend pas le dessin : il se selectionne', () => {
    const c = poser();
    const dessin = c.q('.fx-tenue-dessin')!;
    dessin.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
    fireEvent.pointerDown(c.q('.fx-doubles-nom')!, {
      button: 0,
      isPrimary: true,
      pointerType: 'mouse',
      clientX: 30,
      pointerId: 1,
    });
    expect(c.tenue.style.getPropertyValue('--fx-t')).toBe('1');
    fireEvent.pointerDown(c.q('.fx-doubles-champ')!, {
      button: 0,
      isPrimary: true,
      pointerType: 'mouse',
      clientX: 30,
      pointerId: 1,
    });
    expect(Number(c.tenue.style.getPropertyValue('--fx-t'))).toBeLessThan(0.5);
  });

  it('une seule lumiere pour la main, derriere les trois', () => {
    const c = poser();
    expect(c.tous('.fx-main-halo').length).toBe(1);
    expect(c.tous('.fx-main-bout').length).toBe(3);
  });

  it('une ligne de trop ne dessine pas un quatrieme W, et ne se perd pas', () => {
    const c = poser([...LIGNES, 'Quatre fictif.']);
    expect(c.tous('.fx-doubles-champ').length).toBe(3);
    expect(c.tous('p').map((p) => p.textContent)).toContain('Quatre fictif.');
  });

  it('la lumiere de la main est derriere les bougies, son repere devant (trois W)', () => {
    const c = poser();
    const [halo, marche, bout] = ['.fx-main-halo', '.fx-lue', '.fx-main-bout'].map((s) => c.q(s)!);
    const suit = (a: Element, b: Element) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect([suit(halo!, marche!), suit(marche!, bout!)]).toEqual([true, true]);
  });
});
