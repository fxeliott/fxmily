import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { MARGE_LARGE } from './baisse-a-mesurer';
import { MARGE } from './m4a-marche';

/** Module 4, what the sheet alone decides: the margin of the hand, the market to come, the paper, the surfaces. */
const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
  'utf8',
);
/** The bodies of every rule with this selector among its own, in the order of the sheet. */
const corps = (selecteur: string) =>
  [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, s]) =>
      s!
        .replace(/\/\*[^]*?\*\//g, '')
        .split(/,\s*(?=\.light|\[data-formation\])/)
        .map((x) => x.trim())
        .includes(`[data-formation] ${selecteur}`),
    )
    .map(([, , r]) => r!);
const FORCEES = CSS.slice(CSS.indexOf('/* MODULES 2 A 5 debut */'));

describe('les dessins tenus du module 4, la feuille', () => {
  it('la marge du champ est celle que la main compte : le repere reste sous le doigt', () => {
    expect(corps('.fx-m4-champ')[0]!).toContain(`margin: 0 ${MARGE * 100}%;`);
    expect(corps('.fx-mesurer-champ')[0]!).toContain(
      `margin: 0 ${Math.round(MARGE_LARGE * 100)}%;`,
    );
  });

  it('le marche a venir se voit a peine, et une bougie en sort sans saut', () => {
    const [sombre] = corps('.fx-m4-champ');
    const clair = CSS.split('.light [data-formation] .fx-m4-champ {')[1]!;
    const part = (r: string) => Number(/--fx-m4-a-venir: ([0-9.]+);/.exec(r)![1]);
    expect([part(clair), part(sombre!)]).toEqual([0.1, 0.2]);
    expect(corps(".fx-m4-bougies .fx-bougie[data-la='0']")).toEqual([
      '\n  opacity: var(--fx-m4-a-venir);\n',
    ]);
    expect(corps(".fx-m4-bougies .fx-bougie[data-la='en-cours']")).toEqual([
      '\n  opacity: calc(var(--fx-m4-a-venir) + (1 - var(--fx-m4-a-venir)) * var(--fx-m4-nait, 1));\n',
    ]);
  });

  it('sur le papier les fonds s impriment : l echelle, la lumiere et les trois convictions', () => {
    for (const s of ['.fx-m4-champ', '.fx-camps-conviction'])
      expect([s, /(?:^|\s)print-color-adjust: exact;/.test(corps(s)[0]!)]).toEqual([s, true]);
    expect(CSS).toMatch(
      /@media print \{\s*\[data-formation\] \.fx-mesurer-echelle > \[data-long\] \{\s*background: var\(--fx-t2\);/,
    );
  });

  it('la lumiere de l ecart n a ni bord ni cote, et jamais plus de trois dixiemes de bleu en clair', () => {
    const [reste = ''] = corps('.fx-ecart-reste');
    expect(reste).not.toMatch(/border|radius/);
    expect(reste).toMatch(
      /--fx-ecart-fond: linear-gradient\(\s*90deg,\s*transparent [^]*transparent 100%\s*\);/,
    );
    expect(reste).toMatch(/[^-]mask-image: var\(--fx-ecart-fond\);/);
    const clair = CSS.split('.light [data-formation] .fx-ecart-reste {')[1]!;
    expect(Number(/--fx-ecart-fort: (\d+)%/.exec(clair)![1])).toBeLessThanOrEqual(30);
    expect(CSS).not.toContain('fx-ecart-poussee');
  });

  it('un niveau de l ecart ne finit pas dans le vide : il fond', () => {
    for (const s of ['.fx-ecart-niveau', '.fx-ecart-fin'])
      expect([s, /linear-gradient\(90deg,[^;]*transparent/.test(corps(s)[0]!)]).toEqual([s, true]);
  });

  it('les deux vues du meme mouvement ont une seule hauteur, et aucune nappe sous le prix', () => {
    expect(corps('.fx-escalier-champ').map((r) => /height: (\d+)px/.exec(r)![1])).toEqual([
      '236',
      '360',
    ]);
    expect(CSS).not.toMatch(/fx-escalier-(?:prix|sol)/);
  });

  it('les mots de la respiration se copient', () => {
    expect(CSS).toMatch(
      /:is\(\.fx-souffle-mots > li, \.fx-souffle-ligne\) \{[^}]*[^-]user-select: text;/,
    );
  });

  it('une seule main, un seul point pose : chacun n est dessine qu une fois, pour tous les dessins', () => {
    const fois = (texte: string) => FORCEES.split(texte).length - 1;
    expect(fois('border: 3.5px solid var(--fx-bleu);')).toBe(1);
    expect(fois('border: 2.5px solid var(--fx-sur-remplir);')).toBe(1);
    expect(FORCEES).not.toMatch(
      /fx-(?:m4-(?:fil|halo|repere|pose|tete)|m25b-(?:fil|halo|bout|tete)|pf-(?:fil|bout|tete)|alerte-(?:fil|halo|prix)|gap-(?:halo|point)|stops-halo|large-halo)\b/,
    );
  });

  it('sur le papier, ni faisceau ni lueur de la main', () => {
    expect(FORCEES).toMatch(
      /@media print \{\s*\[data-formation\] :is\(\.fx-main-fil, \.fx-main-halo\) \{\s*display: none;/,
    );
  });

  it('en couleurs forcees l echelle et la lecture restent, sans la couleur', () => {
    expect(FORCEES).toMatch(
      /@media \(forced-colors: active\) \{\s*\[data-formation\] \.fx-mesurer-echelle > span,\s*\[data-formation\] \.fx-mesurer-echelle > \[data-long\] \{\s*forced-color-adjust: none;\s*background: CanvasText;\s*\}\s*\[data-formation\] \.fx-mesurer-lecture \{\s*forced-color-adjust: none;/,
    );
  });
});
