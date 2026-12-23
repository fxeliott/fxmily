// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { depart, marcheAPoser, MAX, type Bords } from '@/lib/pedagogie/pose-ta-zone';

import { Schema } from './pose-ta-zone';

/** Fictitious words only: no word of a real card. */
const LIGNES = ['Sommet : la règle du haut.', 'Pied : la règle du bas.', 'Reste : ce qui sort.'];
const T = (cle: string) => COPY[`schema.pose-ta-zone.${cle}` as keyof typeof COPY] as string;

let maintenant = 1000;
let tirages: number[] = [];
/** The markets are drawn by chance: the chance is fixed, so each market is known. */
const graineDe = (r: number) => Math.floor(r * 2 ** 31);
const VENTE = [0.11, 0.21, 0.31, 0.41, 0.51, 0.61, 0.71, 0.81].filter(
  (r) => marcheAPoser(graineDe(r)).sens === 'vente',
);
const ACHAT = [0.11, 0.21, 0.31, 0.41, 0.51, 0.61, 0.71, 0.81].filter(
  (r) => marcheAPoser(graineDe(r)).sens === 'achat',
);

beforeEach(() => {
  maintenant = 1000;
  tirages = [];
  vi.spyOn(performance, 'now').mockImplementation(() => maintenant);
  vi.spyOn(Math, 'random').mockImplementation(() => tirages.shift() ?? VENTE[0]!);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const element = (lignes: readonly string[]) => (
  <Schema
    id="pose-ta-zone"
    lignes={lignes}
    texte={lignes.join('\n')}
    attributs={{ id: 'pose-ta-zone' }}
    carte={1}
    videoId={null}
  />
);
const monter = (...r: number[]) => {
  tirages = [...r];
  const { container } = render(element(LIGNES));
  const un = (s: string) => container.querySelector<HTMLElement>(s);
  const regles = () => [...container.querySelectorAll<HTMLInputElement>('input[type="range"]')];
  return {
    container,
    un,
    regles,
    dit: () => un('.fx-pose-verdict')?.textContent ?? null,
    poser: ({ haut, bas }: Bords) => {
      // From the far side first: one edge never crosses the other.
      const [h, b] = regles();
      const ordre = haut >= Number(b!.value) ? [h!, b!] : [b!, h!];
      for (const e of ordre)
        fireEvent.change(e, { target: { value: String(e === h ? haut : bas) } });
    },
    presser: (nom: string, ms = 1000) => {
      maintenant += ms;
      act(() => {
        fireEvent.click(within(container).getByRole('button', { name: nom }));
      });
    },
  };
};

describe('« Pose ta zone »', () => {
  it('asks on a market: its side, three arrows, two rulers named by the block, nothing of the answer', () => {
    const d = monter(VENTE[0]!);
    expect(d.un('.fx-pose-question')!.textContent).toContain(T('vente'));
    expect(d.container.querySelectorAll('.fx-pose-fleche')).toHaveLength(3);
    expect(d.un('.fx-pose-champ')!.getAttribute('aria-hidden')).toBe('true');
    expect(within(d.container).getByRole('slider', { name: 'Sommet' })).toBe(d.regles()[0]);
    expect(within(d.container).getByRole('slider', { name: 'Pied' })).toBe(d.regles()[1]);
    expect(d.un('.fx-pose-juste')).toBeNull();
    expect(d.un('.fx-pose-cloture')).toBeNull();
    expect(d.un('[data-nom="juste"]')!.hasAttribute('data-la')).toBe(false);
    expect(d.dit()).toBeNull();
  });

  it('a purchase says so, and its origins are named from the other side', () => {
    const d = monter(ACHAT[0]!);
    expect(d.un('.fx-pose-question')!.textContent).toContain(T('achat'));
    expect(d.un('[data-nom="origine"]')!.textContent).toBe(T('origine.achat'));
  });

  it('who cannot see the chart hears every close and every wick, enough to lay the zone', () => {
    const d = monter(VENTE[0]!);
    const m = marcheAPoser(graineDe(VENTE[0]!));
    const mots = d.un('.sr-only')!.textContent!;
    for (const o of m.origines) {
      expect(mots).toContain(`clôture à ${Math.round(o.cloture)}`);
      expect(mots).toContain(`mèche jusqu'à ${Math.round(o.meche)}`);
    }
    // The rounded prices he hears are on the closes for the judge too.
    d.poser({ haut: Math.round(m.zone.haut), bas: Math.round(m.zone.bas) });
    d.presser(T('verifier'));
    expect(d.dit()).toBe(T('dit.juste'));
  });

  it.each([...VENTE.slice(0, 2), ...ACHAT.slice(0, 2)])(
    'draw %d: the edges on the closes are right, on a wick they are not, and the answer is drawn',
    (r) => {
      const m = marcheAPoser(graineDe(r));
      const d = monter(r);
      d.poser(m.zone);
      d.presser(T('verifier'));
      expect(d.dit()).toBe(T('dit.juste'));
      expect(d.un('.fx-pose-verdict')!.hasAttribute('data-juste')).toBe(true);
      expect(d.container.querySelectorAll('.fx-pose-cloture')).toHaveLength(2);
      expect(d.un('.fx-pose-juste')!.getAttribute('style')).toBe(
        d.un('.fx-pose-zone')!.getAttribute('style'),
      );
      expect(d.regles().every((e) => e.disabled)).toBe(true);
      cleanup();
      const bout = m.origines.find(
        (o) => o.cloture === (m.sens === 'vente' ? m.zone.haut : m.zone.bas),
      )!;
      const e = monter(r);
      e.poser(
        m.sens === 'vente'
          ? { haut: bout.meche, bas: m.zone.bas }
          : { haut: m.zone.haut, bas: bout.meche },
      );
      e.presser(T('verifier'));
      expect(e.dit()).toBe(T('dit.meche'));
      expect(e.un('.fx-pose-verdict')!.hasAttribute('data-juste')).toBe(false);
    },
  );

  it('an edge never crosses the other, and the keyboard moves it by half a price', () => {
    const d = monter(VENTE[0]!);
    const m = marcheAPoser(graineDe(VENTE[0]!));
    const [h, b] = d.regles();
    expect(Number(h!.value)).toBeCloseTo(depart(m).haut, 6);
    fireEvent.change(h!, { target: { value: '0' } });
    expect(Number(h!.value)).toBeGreaterThan(Number(b!.value));
    const avant = Number(h!.value);
    fireEvent.keyDown(h!, { key: 'ArrowUp' });
    expect(Number(h!.value)).toBeCloseTo(avant + 0.5, 6);
    fireEvent.keyDown(h!, { key: 'PageUp' });
    expect(Number(h!.value)).toBeCloseTo(avant + 5.5, 6);
  });

  it('a second press in the same instant never skips the answer, and the focus follows his gesture only', () => {
    const d = monter(VENTE[0]!, ACHAT[0]!);
    expect(document.activeElement).toBe(document.body);
    d.presser(T('verifier'));
    expect(document.activeElement).toBe(d.un('.fx-pose-verdict'));
    d.presser(T('suivant'), 100);
    expect(d.dit()).not.toBeNull();
    d.presser(T('suivant'));
    expect(d.dit()).toBeNull();
    expect(document.activeElement).toBe(d.un('.fx-pose-question'));
    expect(d.un('.fx-pose-question')!.textContent).toContain(T('achat'));
  });

  it('two right in a row and it says so ; then he can start again', () => {
    const [r1, r2] = [VENTE[0]!, ACHAT[0]!];
    const d = monter(r1, r2);
    d.poser(marcheAPoser(graineDe(r1)).zone);
    d.presser(T('verifier'));
    d.presser(T('suivant'));
    d.poser(marcheAPoser(graineDe(r2)).zone);
    d.presser(T('verifier'));
    d.presser(T('voir'));
    expect(d.dit()).toBe(T('fini'));
    d.presser(T('recommencer'));
    expect(d.dit()).toBeNull();
    expect(within(d.container).getByRole('button', { name: T('verifier') })).not.toBeNull();
  });

  it('never two right: it stops all the same, without a mark', () => {
    const d = monter();
    for (let i = 0; i < MAX; i++) {
      d.presser(T('verifier'));
      d.presser(i < MAX - 1 ? T('suivant') : T('voir'));
    }
    expect(d.dit()).toBe(T('encore'));
    expect(d.dit()).not.toMatch(/\d/u);
  });

  it('on the server: a market with its zone laid, the three lines, no ruler to hold', () => {
    const page = renderToStaticMarkup(element(LIGNES));
    expect(page).toContain('fx-pose-juste');
    expect(page).not.toContain('type="range"');
    for (const l of LIGNES) expect(page).toContain(l.split(' : ')[1]);
  });

  it.each([
    ['two lines', LIGNES.slice(0, 2)],
    ['a line without its name', [...LIGNES.slice(0, 2), 'Une phrase.']],
  ])('%s: the drawing stands aside', (_, lignes) => {
    const { container } = render(element(lignes));
    expect(container.querySelector('.fx-pose')).toBeNull();
  });
});
