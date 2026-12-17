import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * What keeps seven held drawings light on a modest phone, where the sheet decides it. A step of the hand writes one inherited
 * number: all that hears it is restyled. What never moves is kept out of it, by a few stops, each over many pieces (a stop has
 * its own cost). And reduced motion, which gives every element a fade, gives none to what is held.
 */
const CSS = readFileSync(
  path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');
const serre = (s: string) => s.replace(/\s+/g, ' ').trim();
const REGLES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, prelude, corps]) => ({
  selecteurs: prelude!.split(',').map((s) => serre(s).replace('[data-formation] ', '')),
  corps: serre(corps!),
}));
const corpsDe = (selecteur: string) =>
  REGLES.filter((r) => r.selecteurs.includes(selecteur))
    .map((r) => r.corps)
    .join(' ');

/** What does not move, drawing by drawing. */
const ARRETS: Readonly<Record<string, readonly string[]>> = {
  gap: ['.fx-gap-calque', '.fx-gap-marche > .fx-bougies-sens:not(.fx-gap-laisse)'],
  stops: [
    ".fx-stops-cote[data-stop='court']",
    '.fx-stops-scene > .fx-m25b-marche',
    '.fx-stops-lignes',
  ],
  alerte: ['.fx-alerte-avenir', '.fx-alerte-marche'],
  large: [
    ".fx-large-cote[data-cote='meches']",
    '.fx-large-scene > .fx-m25b-marche',
    '.fx-large-noms',
  ],
  doubles: [
    ".fx-doubles-champ > .fx-lue[data-part='a-venir']",
    '.fx-doubles-champ > .fx-lue > .fx-bougies-sens',
  ],
};
/** Each number of the hand, and what it is once the drawing is whole. */
const MAIN = ['--fx-t: 1;', '--fx-main-x: 100%;', '--fx-main-tenu: 0;', '--fx-main-y: initial;'];

describe('des dessins fluides : ce qui ne bouge pas n entend pas la main', () => {
  it('modules 2 a 5 : chaque piece immobile garde les nombres de la main au repos', () => {
    for (const selecteur of Object.values(ARRETS).flat())
      for (const dit of MAIN) expect([selecteur, corpsDe(selecteur)].join(' ')).toContain(dit);
  });

  it('ce que le champ deduit de la main est arrete avec elle', () => {
    for (const s of ARRETS['alerte']!) expect(corpsDe(s)).toContain('--fx-alerte-la: 1;');
    for (const s of ARRETS['doubles']!) expect(corpsDe(s)).toContain('--fx-lue-fond: initial;');
    for (const s of ARRETS['doubles']!) expect(corpsDe(s)).toContain('--fx-lue-fin: initial;');
  });

  it('carte 5 : ce qui est fixe n entend ni le temps, ni le prix, ni la chaleur, ni la coupure', () => {
    const fixe = corpsDe('.fx-recul-fixe');
    for (const n of ['--fx-t', '--fx-recul-faits', '--fx-recul-chaleur'])
      expect(fixe).toContain(`${n}: 1;`);
    for (const n of ['--fx-recul-y', '--fx-recul-y-copie'])
      expect(fixe).toContain(`${n}: initial;`);
    expect(fixe).toContain('--fx-recul-eteint: 0;');
    // It holds pieces placed in shares of their field, and takes the colour of the market it stands in.
    expect(fixe).toContain('position: absolute; inset: 0;');
    expect(fixe).not.toContain('color:');
  });

  it('carte 8 : les degrades fixes de la scene n entendent pas la main', () => {
    expect(corpsDe('.fx-partir-scene > [data-fixe]')).toBe('--fx-t: 1;');
  });

  it('mouvement reduit : aucun fondu ne repart a chaque pas de la main', () => {
    for (const scene of [
      '.fx-tenue-dessin *',
      '.fx-large-noms > p',
      '.fx-partir-tenue *',
      '.fx-partir-plaque',
      '.fx-partir-plaque > span',
      '.fx-partir-plaque::before',
    ])
      expect([scene, corpsDe(scene)].join(' ')).toContain('transition-property: none !important;');
  });

  it('rien d autre n est arrete : une piece que la main fait bouger ne peut pas l etre en silence', () => {
    const arretes = REGLES.filter((r) => /--fx-t: 1;|--fx-recul-x: 1;/.test(r.corps))
      .flatMap((r) => r.selecteurs)
      .sort();
    expect(arretes).toEqual([
      '.fx-alerte-avenir',
      '.fx-alerte-marche',
      '.fx-doubles-champ > .fx-lue > .fx-bougies-sens',
      ".fx-doubles-champ > .fx-lue[data-part='a-venir']",
      '.fx-gap-calque',
      '.fx-gap-marche > .fx-bougies-sens:not(.fx-gap-laisse)',
      '.fx-juger > .fx-tenue-dessin',
      ".fx-large-cote[data-cote='meches']",
      '.fx-large-noms',
      '.fx-large-scene > .fx-m25b-marche',
      '.fx-mesurer-champ > .fx-m4-bougies',
      '.fx-partir-scene > [data-fixe]',
      '.fx-recul-fixe',
      '.fx-sans-main',
      ".fx-stops-cote[data-stop='court']",
      '.fx-stops-lignes',
      '.fx-stops-scene > .fx-m25b-marche',
      '.fx-tenue',
    ]);
  });

  it('sur papier, ce qu un pas a ecrit dans une piece ne la laisse pas a moitie', () => {
    expect(corpsDe('.fx-alerte-marche .fx-bougie[data-pas]')).toContain('--p: 1 !important;');
    expect(corpsDe('.fx-souffle-mots > [data-phase]')).toContain('opacity: 1 !important;');
  });
});
