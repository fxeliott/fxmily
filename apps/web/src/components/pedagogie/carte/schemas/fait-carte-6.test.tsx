// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

import { Schema } from './fait-carte-6';

/**
 * Card 6, the hundred accounts. Measured in the atelier on the real page, the board
 * was 140 px wide at 360 px (rings of 9 px under the finger, 5.5 px at 320) and a tap between two points answered
 * nothing. A tap now counts in tenths of the board, its gaps included ; under 480 px the board takes the plane's width,
 * the margin of its numbers aside.
 */
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const COTE = 200;
function plateau() {
  const { container } = render(
    <Schema id="fait-carte-6" lignes={[]} texte="" attributs={{}} carte={6} videoId={null} />,
  );
  const grille = container.querySelector<HTMLDivElement>('.fx-esma-grille')!;
  vi.spyOn(grille, 'getBoundingClientRect').mockReturnValue({
    left: 10,
    top: 20,
    right: 10 + COTE,
    bottom: 20 + COTE,
    width: COTE,
    height: COTE,
    x: 10,
    y: 20,
    toJSON: () => ({}),
  } as DOMRect);
  const champ = screen.getByLabelText(COPY['schema.fait-carte-6.champ']) as HTMLInputElement;
  return { grille, champ, container };
}
/** A tap at (x, y) from the top left corner of the board, on the board itself (a gap, never a point). */
const toucher = (grille: HTMLElement, x: number, y: number) =>
  fireEvent.click(grille, { clientX: 10 + x, clientY: 20 + y });

describe('un appui compte la ou il tombe sur la planche', () => {
  it('le coin haut gauche est le premier compte, le coin bas droit le centieme', () => {
    const { grille, champ } = plateau();
    toucher(grille, 1, 1);
    expect(champ.value).toBe('1');
    toucher(grille, COTE - 0.5, COTE - 0.5);
    expect(champ.value).toBe('100');
  });

  it('entre deux points (un espace de la grille), le compte de sa colonne et de son rang', () => {
    const { grille, champ } = plateau();
    // Column 5 (from 100 to 120 px), row 3 (from 60 to 80 px): the 36th account.
    toucher(grille, 100.5, 79.5);
    expect(champ.value).toBe('36');
  });

  it('sur le bord exact de la planche, jamais un compte au-dela de 100', () => {
    const { grille, champ } = plateau();
    toucher(grille, COTE, COTE);
    expect(champ.value).toBe('100');
  });

  it('une fois la reponse vue, un appui ne change plus son estimation', () => {
    const { grille, champ, container } = plateau();
    toucher(grille, 1, 140);
    expect(champ.value).toBe('71');
    fireEvent.click(screen.getByRole('button', { name: COPY['schema.fait-carte-6.voir'] }));
    toucher(grille, 1, 1);
    expect(container.textContent).toContain(
      COPY['schema.fait-carte-6.estimation'].replace('{n}', '71'),
    );
  });

  it('une planche sans taille (pas encore mise en page) ne pose rien', () => {
    const { grille, champ } = plateau();
    vi.spyOn(grille, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 0,
      bottom: 0,
      width: 0,
      height: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    toucher(grille, 1, 1);
    expect(champ.value).toBe('');
  });
});

const souris = { pointerId: 7, pointerType: 'mouse', button: 0, isPrimary: true };
const doigt = { pointerId: 9, pointerType: 'touch', button: 0, isPrimary: true };
/** A point of the board, from its top left corner, in the page. */
const en = (x: number, y: number) => ({ clientX: 10 + x, clientY: 20 + y });
const comptes = (racine: Element) => racine.querySelectorAll('.fx-esma-point[data-estime]').length;

describe('carte 6 : son estimation se glisse sur la planche', () => {
  it('cent comptes, un point chacun : 74 surs, 15 de la fourchette, 11 sans rien', () => {
    const { container } = plateau();
    const nombre = (s: string) => container.querySelectorAll(`.fx-esma-point${s}`).length;
    expect(nombre('')).toBe(100);
    expect(nombre("[data-perd='sur']")).toBe(74);
    expect(nombre("[data-perd='fourchette']")).toBe(15);
    expect(nombre(':not([data-perd])')).toBe(11);
  });

  it('rien n est propose : ni compte, ni coupe, ni nombre avant son geste', () => {
    const { container, champ } = plateau();
    expect(champ.value).toBe('');
    expect(comptes(container)).toBe(0);
    expect(container.querySelector('.fx-esma-coupe')).toBeNull();
    expect(container.querySelector('.fx-esma-main')).toBeNull();
    expect(container.querySelector('.fx-esma-repere')).toBeNull();
  });

  it('deux doigts qui zooment n ecrivent aucune estimation', () => {
    const { grille, champ, container } = plateau();
    const second = { ...doigt, pointerId: 10, isPrimary: false };
    fireEvent.pointerDown(grille, { ...doigt, ...en(20, 20) });
    fireEvent.pointerDown(grille, { ...second, ...en(160, 160) });
    fireEvent.pointerMove(grille, { ...second, ...en(190, 190) });
    fireEvent.pointerMove(grille, { ...doigt, ...en(60, 20) });
    expect(champ.value).toBe('');
    expect(comptes(container)).toBe(0);
    // Nor does a finger already holding the board write once a second one has come.
    fireEvent.pointerDown(grille, { ...doigt, ...en(20, 20) });
    fireEvent.pointerMove(grille, { ...doigt, ...en(40, 20) });
    const tenue = champ.value;
    expect(tenue).not.toBe('');
    // Its move alone (its press was never seen here) writes nothing either.
    fireEvent.pointerMove(grille, { ...second, ...en(190, 190) });
    expect(champ.value).toBe(tenue);
    fireEvent.pointerDown(grille, { ...second, ...en(160, 160) });
    fireEvent.pointerMove(grille, { ...doigt, ...en(190, 190) });
    expect(champ.value).toBe(tenue);
  });

  it('un second doigt pose hors de la planche ne la fait rien ecrire, meme deja tenue', () => {
    const { grille, champ } = plateau();
    const dehors = () => {
      const e = new Event('pointerdown', { bubbles: true });
      Object.defineProperty(e, 'isPrimary', { value: false });
      document.body.dispatchEvent(e);
    };
    fireEvent.pointerDown(grille, { ...doigt, ...en(20, 20) });
    dehors();
    fireEvent.pointerMove(grille, { ...doigt, ...en(190, 190) });
    expect(champ.value).toBe('');
    fireEvent.pointerDown(grille, { ...doigt, ...en(20, 20) });
    fireEvent.pointerMove(grille, { ...doigt, ...en(40, 20) });
    const tenue = champ.value;
    dehors();
    fireEvent.pointerMove(grille, { ...doigt, ...en(190, 190) });
    expect(champ.value).toBe(tenue);
  });

  it('la main que le navigateur reprend est lachee', () => {
    const { grille, champ } = plateau();
    fireEvent.pointerDown(grille, { ...souris, ...en(1, 1) });
    fireEvent.lostPointerCapture(grille, souris);
    fireEvent.pointerMove(grille, { ...souris, ...en(190, 70) });
    expect(champ.value).toBe('1');
  });

  it('la souris tenue : chaque compte se remplit sous elle, et se vide si elle revient', () => {
    const { grille, champ, container } = plateau();
    fireEvent.pointerDown(grille, { ...souris, ...en(1, 1) });
    expect(champ.value).toBe('1');
    fireEvent.pointerMove(grille, { ...souris, ...en(190, 70) });
    expect(champ.value).toBe('40');
    expect(comptes(container)).toBe(40);
    fireEvent.pointerMove(grille, { ...souris, ...en(90, 25) });
    expect(champ.value).toBe('15');
    expect(comptes(container)).toBe(15);
    fireEvent.pointerUp(grille, { ...souris, ...en(90, 25) });
    fireEvent.pointerMove(grille, { ...souris, ...en(190, 190) });
    expect(champ.value).toBe('15');
  });

  it('avant son geste, les cent points sont egaux : aucune place ne compte plus', () => {
    const { container } = plateau();
    const trace = [...container.querySelectorAll('path')]
      .map((c) => c.getAttribute('d') ?? '')
      .filter((d) => (d.match(/a[\d.]+ /g) ?? []).length === 200)[0]!;
    expect(new Set([...trace.matchAll(/a([\d.]+) /g)].map((m) => m[1])).size).toBe(1);
  });

  it('un doigt qui fait defiler la page ne compte rien ; parti de cote, il tient la planche et la suit', () => {
    const { grille, champ } = plateau();
    fireEvent.pointerDown(grille, { ...doigt, ...en(100, 100) });
    fireEvent.pointerMove(grille, { ...doigt, ...en(103, 160) });
    expect(champ.value).toBe('');
    // A thumb leans: twenty degrees from the vertical is still a page that scrolls.
    fireEvent.pointerMove(grille, { ...doigt, ...en(122, 160) });
    expect(champ.value).toBe('');
    fireEvent.pointerCancel(grille, { ...doigt, ...en(103, 160) });
    fireEvent.pointerMove(grille, { ...doigt, ...en(180, 180) });
    expect(champ.value).toBe('');
    fireEvent.pointerDown(grille, { ...doigt, ...en(100, 100) });
    fireEvent.pointerMove(grille, { ...doigt, ...en(110, 101) });
    expect(champ.value).toBe('56');
    fireEvent.pointerMove(grille, { ...doigt, ...en(110, 170) });
    expect(champ.value).toBe('86');
  });

  it('tire hors de la planche, il reste a son bord', () => {
    const { grille, champ } = plateau();
    fireEvent.pointerDown(grille, { ...souris, ...en(50, 50) });
    fireEvent.pointerMove(grille, { ...souris, ...en(900, 900) });
    expect(champ.value).toBe('100');
    fireEvent.pointerMove(grille, { ...souris, ...en(-900, -900) });
    expect(champ.value).toBe('1');
  });

  it('un autre bouton de la souris ne prend rien', () => {
    const { grille, champ } = plateau();
    fireEvent.pointerDown(grille, { ...souris, button: 2, ...en(50, 50) });
    fireEvent.pointerMove(grille, { ...souris, ...en(90, 90) });
    expect(champ.value).toBe('');
  });

  it('tenue, la planche suit la main sans trainer ; un appui seul, lui, glisse vers son compte', () => {
    const { grille } = plateau();
    fireEvent.pointerDown(grille, { ...souris, ...en(1, 1) });
    expect(grille.hasAttribute('data-tenu')).toBe(false);
    fireEvent.pointerMove(grille, { ...souris, ...en(190, 70) });
    expect(grille.hasAttribute('data-tenu')).toBe(true);
    fireEvent.pointerUp(grille, { ...souris, ...en(190, 70) });
    expect(grille.hasAttribute('data-tenu')).toBe(false);
  });

  it('la lumiere vient sous la souris avant tout appui : elle ne compte rien, et un doigt ne l appelle pas', () => {
    const { grille, champ, container } = plateau();
    const pres = container.querySelector('radialGradient[id$="-pres"]')!;
    const ou = () => [pres.getAttribute('cx'), pres.getAttribute('cy')];
    expect(ou()).toEqual(['100', '100']);
    fireEvent.pointerMove(grille, { ...doigt, ...en(30, 40) });
    expect(ou()).toEqual(['100', '100']);
    fireEvent.pointerMove(grille, { ...souris, ...en(30, 40) });
    expect(ou()).toEqual(['30.0', '40.0']);
    expect(champ.value).toBe('');
    expect(comptes(container)).toBe(0);
    expect(grille.hasAttribute('data-compte')).toBe(false);
  });

  it('son nombre est la ou sa ligne commence, a gauche ; ceux de la reponse sont a droite', () => {
    const { container, champ } = plateau();
    for (const [n, part] of [
      ['0', 0],
      ['40', 0.4],
      ['63', 0.7],
      ['100', 1],
    ] as const) {
      fireEvent.change(champ, { target: { value: n } });
      const rang = Number(
        container
          .querySelector<HTMLElement>(".fx-esma-repere[data-role='estime']")!
          .style.getPropertyValue('--rang'),
      );
      // The sheet puts a number at (rank - 0.5) tenths ; the line leaves the left side at its first height.
      const depart = Number(
        /^M0 ([\d.]+)/.exec(container.querySelector('.fx-esma-coupe')!.getAttribute('d')!)![1],
      );
      expect((rang - 0.5) / 10).toBeCloseTo(part, 9);
      expect(depart / 200).toBeCloseTo(part, 9);
    }
  });

  it('son bleu est le plus fort la ou il s arrete : le voile finit a sa ligne', () => {
    const { container, champ } = plateau();
    const fin = () => container.querySelector('linearGradient[id$="-voile"]')!.getAttribute('y2');
    for (const [n, y] of [
      ['7', '20'],
      ['40', '80'],
      ['63', '140'],
      ['0', '20'],
    ] as const) {
      fireEvent.change(champ, { target: { value: n } });
      expect(fin()).toBe(y);
    }
  });

  it('au clavier, le nombre ecrit remplit les memes comptes ; efface, la planche est nue', () => {
    const { champ, container } = plateau();
    fireEvent.change(champ, { target: { value: '62' } });
    expect(comptes(container)).toBe(62);
    expect(container.querySelector('.fx-esma-coupe')?.getAttribute('data-n')).toBe('62');
    fireEvent.change(champ, { target: { value: '' } });
    expect(comptes(container)).toBe(0);
    expect(container.querySelector('.fx-esma-coupe')).toBeNull();
  });

  it('la reponse vue, sa coupe reste ou il l a faite, et la planche ne se prend plus', () => {
    const { grille, champ, container } = plateau();
    fireEvent.change(champ, { target: { value: '35' } });
    const avant = container.querySelector('.fx-esma-coupe')?.getAttribute('d');
    expect(avant).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: COPY['schema.fait-carte-6.voir'] }));
    fireEvent.pointerDown(grille, { ...souris, ...en(190, 190) });
    fireEvent.pointerMove(grille, { ...souris, ...en(10, 10) });
    expect(container.querySelector('.fx-esma-coupe')?.getAttribute('d')).toBe(avant);
    const reperes = [...container.querySelectorAll('.fx-esma-repere')].map((r) => r.textContent);
    expect(reperes).toEqual(['74', '89', '35']);
  });

  it('la reponse passe en une vague : jamais un compte apres un autre plus bas dans sa colonne, ni plus a droite sur son rang', () => {
    const { container } = plateau();
    const vague = (n: number) =>
      Number(
        container
          .querySelector<HTMLElement>(`.fx-esma-point[data-i='${n}']`)!
          .style.getPropertyValue('--vague'),
      );
    for (let n = 1; n <= 100; n++) {
      if (n % 10 !== 0) expect(vague(n)).toBeLessThan(vague(n + 1));
      if (n <= 90) expect(vague(n)).toBeLessThan(vague(n + 10));
    }
    // 20 ms a step: the last one starts before the bound the sheet writes, so no two are cut to the same instant.
    expect(vague(100) * 20).toBeLessThanOrEqual(800);
  });

  it('la reponse dit ce que veut dire chaque point, dans sa phrase : encre pour 74, gris pour 89', () => {
    const { container } = plateau();
    expect(container.querySelector('.fx-esma-cle')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: COPY['schema.fait-carte-6.voir'] }));
    const fait = container.querySelector('.fx-esma-fait')!;
    // Not a word more, not a space: a screen reader reads the sentence of the card.
    expect(fait.textContent).toBe(COPY['schema.fait-carte-6.fait']);
    const cles = [...fait.querySelectorAll('.fx-esma-cle')];
    expect(cles.map((e) => [e.textContent, e.getAttribute('data-perd')])).toEqual([
      ['74', 'sur'],
      ['89', 'fourchette'],
    ]);
    for (const e of cles) {
      expect(e.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      expect(e.querySelectorAll('svg > circle')).toHaveLength(1);
    }
  });

  it('la lumiere de sa main est la ou il s arrete, et nulle part sans estimation', () => {
    const { container, champ } = plateau();
    const ou = () => {
      const e = container.querySelector<SVGElement>('.fx-esma-main');
      return e ? [e.style.getPropertyValue('--x'), e.style.getPropertyValue('--y')] : null;
    };
    expect(ou()).toBeNull();
    fireEvent.change(champ, { target: { value: '36' } });
    expect(ou()).toEqual(['110', '70']);
    fireEvent.change(champ, { target: { value: '0' } });
    expect(ou()).toBeNull();
    expect(container.querySelector('.fx-esma-coupe')?.getAttribute('data-n')).toBe('0');
  });

  it('la planche est faite de points ronds : ni losange, ni hachure, ni croix', () => {
    const { container } = plateau();
    const planche = container.querySelector('.fx-esma-grille > svg')!;
    expect(planche.querySelectorAll('.fx-esma-point > circle.fx-esma-rond')).toHaveLength(100);
    expect(planche.querySelectorAll('.fx-esma-point path, use, pattern, line')).toHaveLength(0);
  });

  it('deux planches sur une page : chacune sa lumiere, et chaque appel trouve la sienne', () => {
    const planche = (
      <Schema id="fait-carte-6" lignes={[]} texte="" attributs={{}} carte={6} videoId={null} />
    );
    const { container } = render(
      <>
        {planche}
        {planche}
      </>,
    );
    const ids = [...container.querySelectorAll('defs [id]')].map((e) => e.id);
    expect(ids.length).toBe(12);
    expect(new Set(ids).size).toBe(12);
    const appels = [...container.innerHTML.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]!);
    expect(appels.length).toBe(206);
    expect(appels.filter((h) => !ids.includes(h))).toEqual([]);
  });
});

/** The rules of formation.css, nested at-rules kept as their context (the parser of formation-module.test.ts). */
function reglesDe(texte: string): { prelude: string; corps: string; contexte: string }[] {
  const out: { prelude: string; corps: string; contexte: string }[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < texte.length; i++) {
    if (texte[i] === '{') {
      ouvertes.push(texte.slice(debut, i).trim());
      debut = i + 1;
    } else if (texte[i] === '}') {
      const prelude = ouvertes.pop() ?? '';
      if (!prelude.startsWith('@'))
        out.push({ prelude, corps: texte.slice(debut, i), contexte: ouvertes.join(' | ') });
      debut = i + 1;
    }
  }
  return out;
}

describe('sous 480 px, la planche prend la largeur de son plan', () => {
  const CSS = readFileSync(
    path.resolve(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '');
  const sous480 = (prelude: string) =>
    reglesDe(CSS).find((r) => r.prelude === prelude && r.contexte === '@media (max-width: 479px)');

  it('ses marges de cote tombent a 16 px, et ses nombres restent a cote d elle (74, 89, le sien)', () => {
    expect(sous480('[data-formation] .fx-esma-plateau')?.corps).toMatch(/padding:\s*16px;/);
    // The sheet that hid them under 480 px comes first ; the one that shows them again, everywhere, has the last word.
    const regles = reglesDe(CSS);
    const cachees = regles.findIndex(
      (r) => r.prelude === '[data-formation] .fx-esma-repere' && /display:\s*none;/.test(r.corps),
    );
    const montrees = regles.findIndex(
      (r) =>
        r.prelude === '[data-formation] .fx-esma-repere' &&
        r.contexte === '@container fx-surface (max-width: 639px)' &&
        /display:\s*block;/.test(r.corps),
    );
    expect(montrees).toBeGreaterThan(cachees);
    expect(
      regles
        .slice(montrees)
        .filter((r) => r.prelude.includes('esma-repere') && /display:\s*none/.test(r.corps)),
    ).toEqual([]);
    expect(COPY['schema.fait-carte-6.fait']).toMatch(/74 à 89/);
    expect(COPY['schema.fait-carte-6.estimation']).toContain('{n}');
  });

  it('au-dessus, la planche garde ses marges de 56 px pour 74, 89 et son estimation (temoin)', () => {
    const large = reglesDe(CSS).find(
      (r) => r.prelude === '[data-formation] .fx-esma-plateau' && r.contexte === '',
    );
    expect(large?.corps).toMatch(/padding:\s*18px 56px;/);
  });
});

describe('carte 6 : l encre, et son bleu', () => {
  const CSS = readFileSync(
    path.resolve(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '');
  const regles = reglesDe(CSS).filter((r) => r.prelude.includes('.fx-esma'));

  it('ni rouge, ni vert, ni couleur d une perte', () => {
    expect(regles.length).toBeGreaterThan(20);
    expect(
      regles.filter((r) => /--fx-(hausse|baisse)/.test(r.corps)).map((r) => r.prelude),
    ).toEqual([]);
  });

  it('le bleu des comptes ne tient que pendant la question : la reponse les rend a l encre', () => {
    const bleues = regles
      .filter((r) => /fill:[^;]*var\(--fx-bleu\)/.test(r.corps) && r.contexte === '')
      .map((r) => r.prelude.replace(/\s+/g, ' '));
    expect(bleues).toEqual([
      "[data-formation] .fx-esma[data-etat='question'] .fx-esma-point[data-estime] > .fx-esma-rond",
    ]);
    // The rest of his blue: his line, his hand, and the light under his mouse.
    const lumieres = regles
      .filter((r) => /(stop-color|stroke):\s*var\(--fx-bleu\)/.test(r.corps) && r.contexte === '')
      .flatMap((r) => r.prelude.match(/fx-esma-[a-z]\d/g) ?? [r.prelude]);
    expect([...new Set(lumieres)].sort()).toEqual([
      'fx-esma-m0',
      'fx-esma-m1',
      'fx-esma-p0',
      'fx-esma-p1',
      'fx-esma-t0',
      'fx-esma-t1',
    ]);
  });

  it('la lumiere de sa main ne vient que pendant la question, quand il tient la planche', () => {
    const main = regles.filter(
      (r) => r.prelude.includes('.fx-esma-main') && /opacity:/.test(r.corps),
    );
    expect(main.map((r) => [r.prelude, /opacity:\s*([\d.]+);/.exec(r.corps)?.[1]])).toEqual([
      ['[data-formation] .fx-esma-main', '0'],
      [
        "[data-formation] .fx-esma[data-etat='question'] .fx-esma-grille[data-tenu] .fx-esma-main",
        '1',
      ],
    ]);
  });

  it('la premiere lumiere ne dure que tant qu il n a rien compte, et jamais avec la reponse', () => {
    const montrees = regles
      .filter((r) => /opacity:\s*1;/.test(r.corps) && /esma-(repos|pres|voile)/.test(r.prelude))
      .map((r) => r.prelude.replace(/\s+/g, ' '));
    expect(new Set(montrees)).toEqual(
      new Set([
        "[data-formation] .fx-esma[data-etat='question'] .fx-esma-grille:not([data-compte]) .fx-esma-repos",
        "[data-formation] .fx-esma[data-etat='question'] .fx-esma-grille[data-compte] .fx-esma-voile",
        "[data-formation] .fx-esma[data-etat='question'] .fx-esma-grille:hover .fx-esma-pres",
      ]),
    );
    // It is ink, never his blue.
    const encre = regles.filter((r) => /esma-r[012]/.test(r.prelude));
    expect(encre).toHaveLength(3);
    for (const r of encre) expect(r.corps).not.toMatch(/--fx-(bleu|hausse|baisse)/);
    expect(
      regles.some(
        (r) =>
          r.contexte.startsWith('@media (forced-colors: active)') &&
          /esma-repos/.test(r.prelude) &&
          /display:\s*none;/.test(r.corps),
      ),
    ).toBe(true);
  });

  it('tant que la main tient, aucun des cent points ne s attarde derriere elle', () => {
    const tenue = regles.filter((r) => r.prelude.includes('[data-tenu] :is('));
    expect(tenue).toHaveLength(1);
    expect(tenue[0]!.prelude).toContain('.fx-esma-rond');
    expect(tenue[0]!.corps).toMatch(/transition:\s*none;/);
  });

  it('la planche se fait glisser de cote et laisse la page defiler et se grossir', () => {
    const grille = regles.filter(
      (r) => r.prelude === '[data-formation] .fx-esma-grille' && r.contexte === '',
    );
    expect(grille[grille.length - 1]?.corps).toMatch(/touch-action:\s*pinch-zoom pan-y;/);
  });

  it('la planche est au milieu de son plan, et ses nombres tiennent dans ses marges, a chaque largeur', () => {
    const corps = (prelude: string, contexte: string) =>
      regles
        .filter((r) => r.prelude === prelude && r.contexte === contexte)
        .map((r) => r.corps)
        .join('');
    const etroit = '@container fx-surface (max-width: 639px)';
    const plan = '[data-formation] .fx-carte-plan.fx-esma-plateau';
    const sien = "[data-formation] .fx-esma-repere[data-role='estime']";
    // One value for both sides: the board is centred.
    const large = Number(/padding:\s*(\d+)px;/.exec(corps(plan, ''))?.[1]);
    const serre = Number(/padding:\s*\d+px (\d+)px;/.exec(corps(plan, etroit))?.[1]);
    expect(corps('[data-formation] .fx-esma-grille', etroit)).not.toMatch(/width|margin/);
    // A digit is 9.4 px wide at 15 px: up to three on his side, two on the answer's.
    const gauche = (c: string) =>
      Number(/right:\s*calc\(100% \+ (\d+)px\);/.exec(corps(sien, c))?.[1]);
    expect(large - gauche('')).toBeGreaterThanOrEqual(3 * 9.4);
    expect(serre - gauche(etroit)).toBeGreaterThanOrEqual(3 * 9.4 + 4);
    const droite = Number(
      /left:\s*calc\(100% \+ (\d+)px\);/.exec(
        corps('[data-formation] .fx-esma-repere', etroit),
      )?.[1],
    );
    expect(serre - droite).toBeGreaterThanOrEqual(2 * 9.4);
    // His number never goes back to the side of the answer.
    expect(corps(sien, etroit)).toMatch(/left:\s*auto;/);
  });

  it('au repos un compte n a pas l air choisi : il est petit, et seul un compte compte ou perdu prend sa taille', () => {
    const taille = (r: { corps: string }) => /transform:\s*([^;]+);/.exec(r.corps)?.[1];
    const ronds = regles.filter(
      (r) => r.prelude.replace(/\s+/g, ' ').endsWith('.fx-esma-rond') && taille(r) !== undefined,
    );
    expect(ronds.filter((r) => r.contexte === '').map(taille)).toEqual([
      'scale(0.44)',
      'none',
      'none',
    ]);
    // Read without any colour: full, two thirds, under a half.
    expect(ronds.filter((r) => r.contexte !== '').map((r) => [r.contexte, taille(r)])).toEqual([
      ['@media (forced-colors: active)', 'scale(0.66)'],
    ]);
  });

  it('chaque point se voit : 3 pour 1 au moins sur le sol dans les deux themes, petit comme gris', () => {
    const jetons = (nom: string) =>
      [...CSS.matchAll(new RegExp(String.raw`--fx-${nom}: #([0-9a-f]{6});`, 'g'))]
        .slice(0, 2)
        .map((m) => [0, 2, 4].map((k) => parseInt(m[1]!.slice(k, k + 2), 16)));
    const lum = (c: number[]) => {
      const [x, y, z] = c.map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
    };
    const part = (prelude: string, jeton: string) =>
      Number(
        new RegExp(String.raw`fill: color-mix\(in srgb, var\(--fx-${jeton}\) (\d+)%`).exec(
          regles.find((r) => r.prelude.replace(/\s+/g, ' ') === prelude)?.corps ?? '',
        )?.[1],
      ) / 100;
    const sols = jetons('sol');
    expect(sols).toHaveLength(2);
    for (const [prelude, jeton] of [
      ['[data-formation] .fx-esma-rond', 't2'],
      [
        "[data-formation] .fx-esma[data-etat='revele'] .fx-esma-point[data-perd='fourchette'] > .fx-esma-rond",
        't1',
      ],
    ] as const) {
      const p = part(prelude, jeton);
      expect(p).toBeGreaterThan(0);
      jetons(jeton).forEach((encre, i) => {
        const fond = sols[i]!;
        const point = fond.map((v, k) => v + (encre[k]! - v) * p);
        const [bas, haut] = [lum(fond), lum(point)].sort((x, y) => x - y);
        expect((haut! + 0.05) / (bas! + 0.05)).toBeGreaterThanOrEqual(3);
      });
    }
    // The palest of his blue, under its veil, too.
    const voile = Number(
      /stop-opacity: ([\d.]+);/.exec(
        regles.find((r) => r.prelude === '[data-formation] .fx-esma-v0')?.corps ?? '',
      )?.[1],
    );
    expect(voile).toBeGreaterThan(0.15);
    const bleus = jetons('bleu');
    expect(bleus).toHaveLength(2);
    bleus.forEach((bleu, i) => {
      const fond = sols[i]!;
      const [bas, haut] = [lum(fond), lum(bleu.map((v, k) => v + (fond[k]! - v) * voile))].sort(
        (x, y) => x - y,
      );
      expect((haut! + 0.05) / (bas! + 0.05)).toBeGreaterThanOrEqual(3);
    });
  });
});
