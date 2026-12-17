// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { BOUGIES, MARGE, PAS, TAILLE } from '@/lib/pedagogie/gravure/poussee-reportee';

import { Schema } from './poussee-reportee';

/** Fictive lines only: the words of the drawing are pieces of its own lines. */
const LIGNES = [
  'Une fictive, puis une autre.',
  'Le meme fictif, reporte depuis ailleurs.',
  'Au bout, un fictif large, pas un point.',
  'Le fictif peut aller plus loin.',
];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="poussee-reportee"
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
    formees: (s = '') =>
      [...container.querySelectorAll<SVGGElement>(`${s} .fx-bougie`)].filter(
        (e) => Number(e.style.getPropertyValue('--p')) === 1,
      ).length,
  };
}

afterEach(cleanup);

describe('la poussee reportee', () => {
  it('au repos tout est la : les deux fils de meme taille, la zone, le marche', () => {
    const c = poser();
    expect(c.formees()).toBe(BOUGIES.length);
    const fils = c.tous('[data-fil]');
    expect(fils.map((f) => f.dataset['fil'])).toEqual(['prise', 'reportee']);
    for (const f of fils) expect(Number.parseFloat(f.style.height)).toBeCloseTo(TAILLE, 1);
    expect(c.tous('.fx-reporte-zone').length).toBe(1);
  });

  it('un rond a chaque bout de la mesure ; la reportee n en a pas en bas : ce n est pas un prix', () => {
    const c = poser();
    const en = (nom: string) => {
      const f = c.q(`[data-fil="${nom}"]`)!.style;
      return Number.parseFloat(f.top) + Number.parseFloat(f.height);
    };
    const ronds = c.tous('.fx-main-pose').map((e) => Number.parseFloat(e.style.top));
    expect(ronds.length).toBe(3);
    expect(ronds.some((v) => Math.abs(v - en('prise')) < 0.02)).toBe(true);
    expect(ronds.some((v) => Math.abs(v - en('reportee')) < 6)).toBe(false);
  });

  it('apres la zone, rien n est trace : aucun chemin, et la main n a pas de faisceau', () => {
    const c = poser();
    expect(c.tous('.fx-reporte-dessin path, .fx-reporte-dessin .fx-main-fil').length).toBe(0);
  });

  it('la mesure grandit avec le prix, et part pale avant d etre posee', () => {
    const c = poser();
    const fin = () => {
      const f = c.q('[data-fil="prise"]')!.style;
      return Number.parseFloat(f.top) + Number.parseFloat(f.height);
    };
    const prix = () => Number.parseFloat(c.tenue.style.getPropertyValue('--fx-main-y'));
    for (const t of [0, 0.08, 0.16]) {
      c.tenirA(t);
      expect(fin()).toBeCloseTo(prix(), 1);
      expect(Number.parseFloat(c.q('.fx-reporte-bas')!.style.top)).toBeCloseTo(fin(), 1);
    }
    const part = (t: number) => {
      c.tenirA(t);
      return Number(c.tenue.style.getPropertyValue('--fx-reporte-part'));
    };
    expect(part(0.3)).toBeCloseTo(0.35, 2);
    expect(part(1)).toBe(1);
    expect(Number.parseFloat(c.q('[data-fil="reportee"]')!.style.height)).toBeCloseTo(TAILLE, 1);
  });

  it('la bougie sous la main n est pas encore la : rien ne depasse derriere son rond', () => {
    const c = poser();
    const p = (k: number) =>
      Number(
        c
          .tous('.fx-bougie')
          .find((e) => e.style.getPropertyValue('--rang') === String(k))!
          .style.getPropertyValue('--p'),
      );
    for (const k of [3, 9, 16]) {
      c.tenirA((BOUGIES[k]!.x - MARGE) / (100 - 2 * MARGE));
      expect([p(k), p(k - 1)].map((v) => Number(v.toFixed(2)))).toEqual([0, 1]);
      c.tenirA((BOUGIES[k]!.x + PAS - MARGE) / (100 - 2 * MARGE));
      expect(p(k)).toBeCloseTo(1, 2);
    }
  });

  it('la lumiere s ouvre plus bas une fois le marche fini, jamais avant', () => {
    const c = poser();
    const loin = [0.6, 0.72, 1].map((t) => {
      c.tenirA(t);
      return Number(c.tenue.style.getPropertyValue('--fx-reporte-loin'));
    });
    expect([loin[0], loin[2]]).toEqual([0, 1]);
    expect(loin[1]!).toBeLessThan(0.2);
  });

  it('ses deux mots sont des morceaux de ses lignes', () => {
    expect(
      poser()
        .tous('.fx-reporte-mot')
        .map((m) => m.textContent),
    ).toEqual(['Le meme fictif', 'un fictif large']);
  });

  it('la mesure part seulement quand la poussee est finie, et la zone vient apres', () => {
    const c = poser();
    const lire = (t: number) => {
      c.tenirA(t);
      return ['--fx-reporte-part', '--fx-reporte-zone'].map((n) =>
        Number(c.tenue.style.getPropertyValue(n)),
      );
    };
    expect(lire(0.1)).toEqual([0, 0]);
    expect(lire(0.22)).toEqual([0, 0]);
    expect(lire(0.3)).toEqual([0.35, 0]);
    expect(lire(0.7)).toEqual([1, 1]);
  });

  it('le repere s efface la ou le prix n est plus dessine', () => {
    const c = poser();
    const la = (t: number) => {
      c.tenirA(t);
      return Number(c.tenue.style.getPropertyValue('--fx-main-la'));
    };
    expect(la(0.5)).toBe(1);
    expect(la(1)).toBe(0);
  });

  it('les phrases s allument dans leur ordre, toutes a la fin', () => {
    const c = poser();
    const dites = (t: number) => {
      c.tenirA(t);
      return c.tous('.fx-reporte-dit').map((e) => e.dataset['dit']);
    };
    expect(dites(0)).toEqual(['1', '0', '0', '0']);
    expect(dites(0.3)).toEqual(['1', '1', '0', '0']);
    expect(dites(0.52)).toEqual(['1', '1', '1', '0']);
    expect(dites(1)).toEqual(['1', '1', '1', '1']);
  });

  it('avant tout geste les phrases sont pleines', () => {
    expect(poser().tous('[data-dit="0"]').length).toBe(0);
  });

  it('la lumiere de la main est derriere les bougies, son repere devant (la poussee reportee)', () => {
    const c = poser();
    const [halo, marche, bout] = ['.fx-main-halo', '.fx-m25b-marche', '.fx-main-bout'].map(
      (s) => c.q(s)!,
    );
    const suit = (a: Element, b: Element) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect([suit(halo!, marche!), suit(marche!, bout!)]).toEqual([true, true]);
  });
});
