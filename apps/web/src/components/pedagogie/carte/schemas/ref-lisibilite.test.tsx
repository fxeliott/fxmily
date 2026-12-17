// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Schema as Bns2015 } from './ref-bns-2015';
import { Schema as Boeing299 } from './ref-boeing-299';
import { Schema as Krach1987 } from './ref-krach-1987';
import { Schema as MadoffCourbe } from './ref-madoff-courbe';
import { Schema as PluieCircuit } from './ref-pluie-circuit';
import { Schema as Reminiscences } from './ref-reminiscences';
import { Schema as ResultingSuperBowl } from './ref-resulting-super-bowl';
import { Schema as RobinhoodConfettis } from './ref-robinhood-confettis';

/**
 * The reading rule of the formation, no word under 14 px, kept for the eight reference drawings. A word of an SVG
 * drawing is written in units of its viewBox and shrinks with the drawing: on a 320 px phone the drawing of a card
 * renders 256 px wide (the real browser read 13.7 px for a word of 16 units in a 300-unit viewBox, on cards 4,
 * 7, 9 and the card read again, Chromium and WebKit ; 16 x 256 / 300 = 13.65). So a word of a drawing W units wide
 * is at least ceil(14 x W / 256) units. The sheet writes the sizes ; a file that writes or shrinks one is refused.
 */
const LARGEUR_A_320 = 256;
const PLANCHER = 14;
const minimum = (largeurVb: number) => Math.ceil((PLANCHER * largeurVb) / LARGEUR_A_320);

const DESSINS = {
  'ref-bns-2015': Bns2015,
  'ref-boeing-299': Boeing299,
  'ref-krach-1987': Krach1987,
  'ref-madoff-courbe': MadoffCourbe,
  'ref-pluie-circuit': PluieCircuit,
  'ref-reminiscences': Reminiscences,
  'ref-resulting-super-bowl': ResultingSuperBowl,
  'ref-robinhood-confettis': RobinhoodConfettis,
} as const;

/** The sheet without its comments. */
const FEUILLE = readFileSync(
  path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

type Dessin = { id: string; largeur: number; textes: string[]; fautes: string[] };

const largeurDe = (svg: Element) =>
  Number((svg.getAttribute('viewBox') ?? '').trim().split(/\s+/)[2]);
const pxDe = (v: string | null | undefined) => {
  const m = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/.exec(v ?? '');
  return m ? Number(m[1]) : Number.NaN;
};

/** A drawing as its file draws it: each word, and whatever between it and the drawing writes a size or a scale. */
function fautesDuDessin(id: string, svg: Element) {
  const min = minimum(largeurDe(svg));
  const fautes: string[] = [];
  for (const t of svg.querySelectorAll('text'))
    for (let e: Element | null = t; e && e !== svg; e = e.parentElement) {
      const mot = `${id} « ${t.textContent} »`;
      if (e.hasAttribute('font-size') && !(pxDe(e.getAttribute('font-size')) >= min))
        fautes.push(`${mot} : font-size ${e.getAttribute('font-size')}, sous ${min} unites`);
      const style = /font-size:\s*([^;]+)/.exec(e.getAttribute('style') ?? '')?.[1];
      if (style !== undefined && !(pxDe(style) >= min))
        fautes.push(`${mot} : style ${style}, sous ${min} unites`);
      if (/scale|matrix/.test(e.getAttribute('transform') ?? ''))
        fautes.push(`${mot} : une echelle le retrecit`);
      if (e.tagName.toLowerCase() === 'svg' && pxDe(e.getAttribute('width')) !== largeurDe(e))
        fautes.push(`${mot} : un dessin dans le dessin, a une autre echelle`);
    }
  return fautes;
}

function lireDessins(): Dessin[] {
  return Object.entries(DESSINS).map(([id, S]) => {
    const c = render(
      <S id={id} lignes={[]} texte="" attributs={{}} carte={1} videoId={null} />,
    ).container;
    const svg = c.querySelector(`svg.fx-${id}-dessin`)!;
    const d = {
      id,
      largeur: largeurDe(svg),
      textes: [...svg.querySelectorAll('text')].map((t) => t.textContent ?? ''),
      fautes: fautesDuDessin(id, svg),
    };
    cleanup();
    return d;
  });
}

/** Every rule of the sheet that names a reference piece and writes a size: its selector, the size, in px if it is. */
function regles(css: string) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ selecteur: m[1]!.replace(/\s+/g, ' ').trim(), corps: m[2]! }))
    .filter((r) => r.selecteur.includes('fx-ref-'))
    .flatMap(({ selecteur, corps }) => {
      const ecrit = (
        /(?:^|[;\s])font-size:\s*([^;]+);/.exec(corps)?.[1] ??
        /(?:^|[;\s])font:\s*([^;]+);/.exec(corps)?.[1]
      )?.trim();
      if (ecrit === undefined) return [];
      const px = /(?:^|\s)(\d+(?:\.\d+)?)px(?:\/|\s|$)/.exec(ecrit)?.[1];
      return [{ selecteur, ecrit, px: px === undefined ? Number.NaN : Number(px) }];
    });
}

/**
 * A rule inside a drawing (its selector names `fx-ref-<id>-dessin`) is in units: at least the minimum of each drawing
 * it names. A rule outside (legend, keys, list) is in px: at least 14. A size the rule does not write in px (em, rem,
 * a variable, calc) is refused. Every drawing that has words needs a rule of the sheet that sizes them.
 */
function fautesDeLaFeuille(css: string, dessins: Dessin[]) {
  const R = regles(css);
  const fautes: string[] = [];
  for (const r of R) {
    const noms = [...r.selecteur.matchAll(/fx-(ref-[a-z0-9-]+?)-dessin\b/g)].map((m) => m[1]!);
    if (noms.length === 0 && !(r.px >= PLANCHER))
      fautes.push(`${r.selecteur} : ${r.ecrit}, sous ${PLANCHER} px`);
    for (const nom of noms) {
      const d = dessins.find((x) => x.id === nom);
      const min = d ? minimum(d.largeur) : Number.NaN;
      if (!(r.px >= min)) fautes.push(`${nom} : ${r.ecrit}, sous ${min} unites`);
    }
  }
  for (const d of dessins.filter((x) => x.textes.length > 0))
    if (!R.some((r) => r.selecteur.includes(`fx-${d.id}-dessin`) && /\btext$/.test(r.selecteur)))
      fautes.push(`${d.id} : aucune regle de la feuille ne donne leur taille a ses mots`);
  return fautes;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
// Reduced motion: every drawing is final, as on the server.
beforeEach(() =>
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })),
);

describe('references dessinees : aucun mot sous 14 px sur un telephone de 320 px', () => {
  it('la base : 16 unites d un dessin de 300 font 13,65 px a 320 px (le 13,7 mesure) ; le minimum est 17', () => {
    expect((16 * LARGEUR_A_320) / 300).toBeCloseTo(13.65, 2);
    expect((17 * LARGEUR_A_320) / 300).toBeGreaterThanOrEqual(PLANCHER);
    expect(minimum(300)).toBe(17);
  });

  it('les huit dessins et la feuille : chaque mot au minimum de son dessin, aucun retreci par son fichier', () => {
    const dessins = lireDessins();
    expect(dessins.map((d) => d.id)).toEqual(Object.keys(DESSINS));
    for (const d of dessins) expect(d.largeur).toBeGreaterThan(0);
    // Six drawings carry words (Boeing and Madoff keep theirs in HTML lists, sized by the second clause).
    expect(dessins.filter((d) => d.textes.length > 0)).toHaveLength(6);
    expect(dessins.flatMap((d) => d.fautes)).toEqual([]);
    expect(fautesDeLaFeuille(FEUILLE, dessins)).toEqual([]);
  });

  it('temoins vus : une taille remise a 15, une taille en em, un mot de legende a 13, un mot sans regle', () => {
    const dessins = lireDessins();
    const a15 = FEUILLE.replace(
      /(\.fx-ref-resulting-super-bowl-dessin\s*\)\s*text\s*\{[^}]*?font: 600 )\d+px/,
      '$115px',
    );
    expect(a15).not.toBe(FEUILLE);
    expect(fautesDeLaFeuille(a15, dessins)).toEqual(
      [
        'ref-robinhood-confettis',
        'ref-bns-2015',
        'ref-madoff-courbe',
        'ref-resulting-super-bowl',
      ].map((id) => `${id} : 600 15px/1 var(--fx-police), sous 17 unites`),
    );
    expect(
      fautesDeLaFeuille(
        `${FEUILLE}\n[data-formation] .fx-ref-krach-1987-dessin .fx-ref-krach-1987-fin { font-size: 1.1em; }`,
        dessins,
      ),
    ).toEqual(['ref-krach-1987 : 1.1em, sous 17 unites']);
    expect(
      fautesDeLaFeuille(
        `${FEUILLE}\n[data-formation] .fx-ref-boeing-299-ligne b { font-size: 13px; }`,
        dessins,
      ),
    ).toEqual(['[data-formation] .fx-ref-boeing-299-ligne b : 13px, sous 14 px']);
    const sansRegle = FEUILLE.replace(
      /\.fx-ref-pluie-circuit-dessin(\s*\)\s*text)/,
      '.fx-ref-pluie-circuit-autre$1',
    );
    expect(fautesDeLaFeuille(sansRegle, dessins)).toEqual([
      'ref-pluie-circuit : aucune regle de la feuille ne donne leur taille a ses mots',
    ]);
  });

  it('temoins vus : un fichier qui ecrit une taille, retrecit un mot ou change d echelle est refuse', () => {
    const c = render(
      <svg className="fx-ref-x-dessin" viewBox="0 0 300 100">
        <text fontSize="15">a</text>
        <text fontSize="18">b</text>
        <text style={{ fontSize: '1em' }}>c</text>
        <g transform="scale(0.9)">
          <text>d</text>
        </g>
        <svg width="150" viewBox="0 0 300 50">
          <text>e</text>
        </svg>
      </svg>,
    ).container;
    expect(fautesDuDessin('ref-x', c.querySelector('svg')!)).toEqual([
      'ref-x « a » : font-size 15, sous 17 unites',
      'ref-x « c » : style 1em, sous 17 unites',
      'ref-x « d » : une echelle le retrecit',
      'ref-x « e » : un dessin dans le dessin, a une autre echelle',
    ]);
  });
});
