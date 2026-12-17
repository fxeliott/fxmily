// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { descente } from '@/lib/pedagogie/gravure/ecart-debut-fin-correction';

import { Schema, phrases } from './ecart-debut-fin-correction';

/** Fictive lines only: the last gap is not written. */
const LIGNES = [
  'Jambe fictive 1 : 50 pips. Elle en rend 20. Reste : 30 sur 50.',
  'Jambe fictive 2 : 40 pips. Elle en rend 27. Reste : a trouver.',
];
const D = descente([
  { poussee: 50, reprise: 20 },
  { poussee: 40, reprise: 27 },
])!;

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="ecart-debut-fin-correction"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={4}
        videoId={null}
      />
    </div>,
  );
  const regle = container.querySelector<HTMLInputElement>('input[type="range"]');
  return {
    container,
    regle,
    tenirA: (t: number) => fireEvent.input(regle!, { target: { value: String(t * 100) } }),
    vagues: () => [...container.querySelectorAll<HTMLElement>('.fx-ecart-vague')],
    /** The height of the gap of a wave, in the units of its numbers. */
    ecart: (k: number) =>
      (Number.parseFloat(
        container.querySelectorAll<HTMLElement>('.fx-ecart-reste')[k]!.style.height,
      ) /
        100) *
      D.champ.hauteur,
    niveaux: (k: number) =>
      ['niveau', 'fin'].map((nom) =>
        Number.parseFloat(
          container.querySelectorAll<HTMLElement>(`.fx-ecart-${nom}`)[k]!.style.top,
        ),
      ),
  };
}

afterEach(cleanup);

describe('l ecart entre le debut et la fin', () => {
  it('au repos chaque ecart est a l echelle de sa poussee', () => {
    const c = poser();
    expect(c.ecart(0)).toBeCloseTo(30, 1);
    expect(c.ecart(1)).toBeCloseTo(13, 1);
    D.vagues.forEach((v, k) => {
      const [debut, fin] = c.niveaux(k) as [number, number];
      expect(debut).toBeCloseTo((v.debut / D.champ.hauteur) * 100, 1);
      expect(fin).toBeCloseTo((v.fin / D.champ.hauteur) * 100, 1);
    });
  });

  it('sous la main une seule vague a la fois ; l ecart s ouvre, puis se referme', () => {
    const c = poser();
    c.tenirA(3 / 18);
    expect(c.vagues().map((v) => v.hasAttribute('data-absente'))).toEqual([false, true]);
    expect(c.ecart(0)).toBeCloseTo(50, 1);
    c.tenirA(0.5);
    expect(c.ecart(0)).toBeCloseTo(30, 1);
    c.tenirA(1);
    expect(c.vagues().map((v) => v.hasAttribute('data-absente'))).toEqual([false, false]);
  });

  it('ses reperes : un au premier debut, puis un a chaque fin, qui est le debut suivant', () => {
    const c = poser();
    const tops = [...c.container.querySelectorAll<HTMLElement>('.fx-main-pose')].map((p) =>
      Number.parseFloat(p.style.top),
    );
    const attendus = [D.vagues[0]!.debut, ...D.vagues.map((v) => v.fin)].map(
      (y) => (y / D.champ.hauteur) * 100,
    );
    expect(tops.length).toBe(3);
    tops.forEach((top, k) => expect(top).toBeCloseTo(attendus[k]!, 1));
  });

  it('les mots sont ceux du bloc, et le dernier ecart n est ecrit nulle part', () => {
    const c = poser();
    const lignes = [...c.container.querySelectorAll('.fx-ecart-ligne')];
    expect(lignes.map((l) => l.textContent!.replace(/\s+/g, ' ').trim())).toEqual(LIGNES);
    expect(c.container.querySelector('.fx-ecart-champ')!.textContent).toBe('');
    expect(c.container.textContent!.includes('13')).toBe(false);
    expect(
      [...c.container.querySelectorAll('[data-dit="ecart"]')].map((e) =>
        e.textContent!.replace(/\s/g, ' '),
      ),
    ).toEqual(['Reste : 30 sur 50.', 'Reste : a trouver.']);
  });

  it('la ligne de la vague tenue se dit tenue, aucune au repos', () => {
    const c = poser();
    const tenues = () =>
      [...c.container.querySelectorAll('.fx-ecart-ligne')].map((l) => l.hasAttribute('data-tenue'));
    expect(tenues()).toEqual([false, false]);
    c.tenirA(0.7);
    expect(tenues()).toEqual([false, true]);
    c.tenirA(1);
    expect(tenues()).toEqual([false, false]);
  });

  it('une ligne qui ne se lit pas : ses mots sans dessin, jamais un dessin faux', () => {
    const c = poser([LIGNES[0]!, 'Une ligne fictive sans nombre.']);
    expect([c.regle, c.container.querySelector('.fx-ecart-champ')]).toEqual([null, null]);
    expect(c.container.textContent!).toContain('Une ligne fictive sans nombre.');
    expect(c.container.querySelector('.fx-carte-schema-consigne')).toBeNull();
  });

  it('un nombre garde son unite sur sa ligne', () => {
    expect(phrases(LIGNES[0]!)[0]!.endsWith(`50${String.fromCharCode(0xa0)}pips.`)).toBe(true);
    expect(phrases(LIGNES[0]!).length).toBe(3);
  });
});
