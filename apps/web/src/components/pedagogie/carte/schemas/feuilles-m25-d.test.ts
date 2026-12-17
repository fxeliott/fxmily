import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/** What the sheet alone decides in these drawings (modules 2 and 3): each rule is here because its absence was seen. */
const CSS = readFileSync(
  path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of every rule with this very selector, in the order of the sheet. */
function regles(selecteur: string): string[] {
  const serre = (s: string) => s.replace(/\s+/g, ' ').trim();
  return [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, s]) => serre(s!) === `[data-formation] ${selecteur}`)
    .map(([, , corps]) => serre(corps!));
}
const premiere = (selecteur: string) => regles(selecteur)[0] ?? '';

describe('ce que la feuille decide, modules 2 et 3', () => {
  it('sur le papier, la scene des prop firms et les dessins tenus gardent leurs fonds', () => {
    for (const scene of ['.fx-pf-scene', '.fx-stops-champ', '.fx-alerte-champ', '.fx-gap-champ'])
      expect(premiere(scene)).toContain('; print-color-adjust: exact;');
  });

  it('sur le papier, aucun de ces dessins ne se coupe entre deux pages', () => {
    const entiers = [
      '.fx-pf-scene',
      '.fx-stops-champ',
      '.fx-alerte-champ',
      '.fx-gap-panneau',
      '.fx-regles-modele',
      '.fx-face-table',
    ];
    for (const s of entiers) expect(regles(s)).toContain('break-inside: avoid;');
  });

  it('la lumiere de la main est derriere le rond et tout le dessin', () => {
    expect(premiere('.fx-pf-scene .fx-main-halo')).toContain('z-index: -1;');
    for (const scene of ['.fx-pf-scene', '.fx-stops-champ', '.fx-alerte-champ', '.fx-gap-champ'])
      expect(premiere(scene)).toContain('isolation: isolate;');
  });

  it('une bougie nait sous le rond qui porte le prix : rien d elle avant qu il ait passe son axe', () => {
    expect(premiere('.fx-alerte-marche .fx-bougie[data-pas]')).toContain(
      'opacity: clamp(0, (var(--p) - 0.62) * 3.5, 1);',
    );
  });

  it('avant le geste le marche a venir est la, a peine', () => {
    expect(premiere('.fx-alerte-avenir')).toContain('opacity: 0.1;');
  });

  it('la marge du dessin est celle de la main : elle ne s ecrit qu une fois', () => {
    expect(premiere('.fx-alerte-champ')).toContain('margin: 0 var(--fx-alerte-marge);');
  });

  it('ce que le corps a quitte s eteint avant la fin : au repos, il ne reste qu une meche', () => {
    const laisse = premiere('.fx-bougies-sens.fx-gap-laisse');
    const [, de, fois] =
      /--fx-gap-reste: clamp\(0, \(([\d.]+) - var\(--fx-t\)\) \* (\d+), 1\);/.exec(laisse) ?? [
        '',
        '9',
        '9',
      ];
    expect((Number(de) - 1) * Number(fois)).toBeLessThanOrEqual(0);
    expect(laisse).toContain('opacity: calc(0.32 * var(--fx-gap-reste));');
  });

  it('le nom d un modele se touche : 44 pixels des deux cotes', () => {
    expect(premiere('.fx-regles-qui > button')).toContain('min-width: 44px; min-height: 44px;');
  });

  it('l adresse de The5ers ne regle que son tableau, et chaque tableau compte ses colonnes', () => {
    expect(regles('.fx-regles-adresse').length).toBe(1);
    expect(regles('.fx-regles-table').join(' ')).toContain('repeat(var(--fx-regles-n),');
  });

  it('en couleurs forcees la zone du marche et la mesure restent, dans l encre du systeme', () => {
    expect(regles('.fx-main-mesure').at(-1)).toContain('background: Highlight;');
    expect(regles('.fx-stops-zone').at(-1)).toContain('CanvasText');
    expect(regles('.fx-main-pose').at(-1)).toContain('background: Highlight;');
  });
});
