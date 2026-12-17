// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { yDe } from '@/lib/pedagogie/gravure/m25b-marche';
import { DISTANCE, ENTREE, SORTIE, risque } from '@/lib/pedagogie/gravure/un-stop-plus-large';

import { Schema } from './un-stop-plus-large';

/** Fictive lines only: the words of the drawing are pieces of its own lines. */
const LIGNES = ['Meme fictif, meme autre fictif.', 'Fictif court.', 'Fictif long.'];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="un-stop-plus-large"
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

type Pose = ReturnType<typeof poser>;
const y = (e: HTMLElement) => Number.parseFloat(e.style.top);
const h = (e: HTMLElement) => Number.parseFloat(e.style.height);
const fil = (c: Pose, cote: string, nom: string) =>
  c.q(`[data-cote="${cote}"] [data-fil="${nom}"]`)!;
const hauts = (c: Pose, cote: string) => c.tous(`[data-cote="${cote}"] [data-place]`).map(y);
/** The pearls that fit: on the way to the exit, its near side included. */
const fois = (c: Pose, cote: string) =>
  c.tous(`[data-cote="${cote}"] .fx-large-fois`).filter((e) => y(e) <= yDe(SORTIE.haut) + 0.02)
    .length;
const reste = (c: Pose) =>
  Number(c.q('[data-cote="zone"]')!.style.getPropertyValue('--fx-large-reste'));

describe('un stop plus large', () => {
  it('au repos les deux stops se comparent : trois fois pour l un, deux fois pour l autre', () => {
    const c = poser();
    expect([fois(c, 'meches'), fois(c, 'zone')]).toEqual([3, 2]);
    expect(reste(c)).toBe(0);
  });

  it('un seul prix, une seule entree, une seule zone de sortie, et aucun arc : deux fils droits', () => {
    const c = poser();
    for (const s of ['.fx-m25b-marche', '.fx-large-niveau', '.fx-large-sortie', '.fx-large-zone'])
      expect(c.tous(s).length).toBe(1);
    expect(c.tous('.fx-large-cote path').length).toBe(0);
    expect(c.tous('[data-fil]').length).toBe(4);
  });

  it('le chemin va de l entree a la zone de sortie sans trou, quel que soit le stop', () => {
    const c = poser();
    for (const t of [0, 0.33, 1]) {
      c.tenirA(t);
      for (const cote of ['meches', 'zone']) {
        expect(y(fil(c, cote, 'chemin'))).toBeCloseTo(yDe(ENTREE), 1);
        expect(h(fil(c, cote, 'chemin'))).toBeCloseTo(DISTANCE, 1);
      }
    }
  });

  it('le risque est le fil du stop a l entree, et chaque perle est a un risque de la precedente', () => {
    const c = poser();
    for (const t of [0, 0.5, 1]) {
      c.tenirA(t);
      const gros = fil(c, 'zone', 'risque');
      expect(y(gros) + h(gros)).toBeCloseTo(yDe(ENTREE), 1);
      expect(h(gros)).toBeCloseTo(risque(t), 1);
      const perles = c.tous('[data-cote="zone"] .fx-large-fois').map(y);
      [yDe(ENTREE), ...perles.slice(0, -1)].forEach((de, k) =>
        expect(perles[k]! - de).toBeCloseTo(risque(t), 1),
      );
    }
  });

  it('la main elargit le stop de droite seul ; celui de gauche ne bouge pas', () => {
    const c = poser();
    const gauche = () => [hauts(c, 'meches'), y(fil(c, 'meches', 'risque'))];
    const avant = gauche();
    c.tenirA(0.5);
    expect(y(fil(c, 'zone', 'risque'))).toBeCloseTo(yDe(ENTREE + risque(0.5)), 1);
    expect(y(c.q('.fx-large-tenu')!)).toBeCloseTo(yDe(ENTREE + risque(0.5)), 1);
    expect(gauche()).toEqual(avant);
    c.tenirA(0);
    expect(y(fil(c, 'zone', 'risque'))).toBe(y(fil(c, 'meches', 'risque')));
    expect(fois(c, 'zone')).toBe(3);
  });

  it('la troisieme fois s efface pendant que le stop monte', () => {
    const c = poser();
    const r = [0, 0.03, 0.1].map((t) => {
      c.tenirA(t);
      return reste(c);
    });
    expect([r[0], r[2]]).toEqual([1, 0]);
    expect(r[1]!).toBeGreaterThan(0);
    expect(r[1]!).toBeLessThan(1);
  });

  it('la phrase du stop large ne vient que quand elle est vraie ; avant tout geste elle est la', () => {
    const c = poser();
    const dit = () => c.q('[data-nom="zone"]')!.style.getPropertyValue('--fx-large-dit');
    expect(dit()).toBe('');
    c.tenirA(0.4);
    expect(Number(dit())).toBe(0);
    c.tenirA(1);
    expect(Number(dit())).toBe(1);
  });

  it('le premier stop est decide, le second est tenu', () => {
    const c = poser();
    expect(c.tous('[data-cote="meches"] .fx-large-decide').length).toBe(1);
    expect(c.tous('[data-cote="meches"] .fx-large-tenu').length).toBe(0);
    expect(c.tous('[data-cote="zone"] .fx-large-tenu').length).toBe(1);
  });

  it('ses mots sont ses lignes, dans leur ordre, et un morceau de la premiere dans le dessin', () => {
    const c = poser();
    expect(c.tous('p').map((p) => p.textContent)).toEqual([
      'Meme fictif, meme autre fictif.',
      'Fictif court',
      'Fictif long',
    ]);
    expect(c.q('.fx-large-mot')!.textContent).toBe('meme autre fictif');
  });

  it('les deux noms se lisent, la scene seule est muette, sans un chiffre', () => {
    const c = poser();
    for (const p of c.tous('.fx-large-noms > p')) expect(p.closest('[aria-hidden]')).toBeNull();
    expect(c.q('.fx-large-scene')!.getAttribute('aria-hidden')).toBe('true');
    expect(/\d/.test(c.q('.fx-large-dessin')!.textContent!)).toBe(false);
  });

  it('la poignee est decrite par les trois lignes', () => {
    const c = poser();
    const ids = c.regle.getAttribute('aria-describedby')!.split(' ');
    expect(ids.map((i) => document.getElementById(i)!.textContent)).toEqual([
      'Meme fictif, meme autre fictif.',
      'Fictif court',
      'Fictif long',
    ]);
  });

  it('la lumiere de la main est derriere les bougies et derriere son rond (un stop plus large)', () => {
    const c = poser();
    const [halo, marche, bout] = ['.fx-main-halo', '.fx-m25b-marche', '.fx-large-tenu'].map(
      (s) => c.q(s)!,
    );
    const suit = (a: Element, b: Element) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect([suit(halo!, marche!), suit(halo!, bout!)]).toEqual([true, true]);
  });
});
