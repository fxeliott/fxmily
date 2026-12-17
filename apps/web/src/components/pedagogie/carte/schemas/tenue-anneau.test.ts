import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * The ruler of every held drawing, under the keyboard: its focus ring must stay inside the ruler, above the box of any word
 * that stands under the rail. A ring of 2px drawn 2px outside the 44px box crossed the top of « Le temps » (card 4) and touched
 * « Trois mois » and « Cinq ans » (card 3); the robot measures at rest and never saw it.
 */
const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
  'utf8',
).replace(/\r\n/g, '\n');

/** The body of the one rule written at the start of a line (outside any media query) with exactly this selector. */
const corpsDeBase = (selecteur: string) => {
  const debut = `\n[data-formation] ${selecteur} {`;
  const i = CSS.indexOf(debut);
  expect([selecteur, i >= 0]).toEqual([selecteur, true]);
  const reste = CSS.slice(i + debut.length);
  return reste.slice(0, reste.indexOf('}'));
};
const px = (corps: string, propriete: string) => {
  const m = new RegExp(`(?:^|\\n)\\s*${propriete}:\\s*(-?\\d+)px`).exec(corps);
  expect([propriete, m !== null]).toEqual([propriete, true]);
  return Number(m![1]);
};
const epaisseur = (corps: string) => {
  const m = /(?:^|\n)\s*outline:\s*(\d+)px\b/.exec(corps);
  expect(['outline', m !== null]).toEqual(['outline', true]);
  return Number(m![1]);
};

/** Every word placed under its drawing by `top: calc(100% + Npx)` in a rule outside any media query. */
const motsSousLeRail = () =>
  [...CSS.matchAll(/\n(\[data-formation\] [^{\n]+)\{([^}]*)\}/g)]
    .map(
      ([, selecteur, corps]) =>
        [selecteur!.trim(), /top:\s*calc\(100% \+ (\d+)px\)/.exec(corps!)] as const,
    )
    .filter(([, m]) => m !== null)
    .map(([selecteur, m]) => [selecteur, Number(m![1])] as const);

describe("la regle tenue, l'anneau du clavier", () => {
  it('la regle a sa boite de prise de 44 px, et trois mots se tiennent sous un rail', () => {
    expect(px(corpsDeBase('.fx-tenue-regle'), 'height')).toBe(44);
    const mots = motsSousLeRail().map(([s]) => s);
    expect(mots).toEqual(
      expect.arrayContaining([
        "[data-formation] .fx-arene-mot[data-mot='temps']",
        "[data-formation] .fx-reunions-mot:is([data-mot='trois-mois'], [data-mot='cinq-ans'])",
        '[data-formation] .fx-pf-mot[data-sous]',
      ]),
    );
  });

  it("l'anneau de focus reste dans la regle, au-dessus de la boite de chaque mot sous un rail", () => {
    const hauteur = px(corpsDeBase('.fx-tenue-regle'), 'height');
    const focus = corpsDeBase('.fx-tenue-regle:focus-visible');
    // The ring is painted from (height + offset) to (height + offset + width) below the top of the ruler.
    const portee = hauteur + px(focus, 'outline-offset') + epaisseur(focus);
    expect(portee).toBeLessThanOrEqual(hauteur);
    for (const [selecteur, haut] of motsSousLeRail())
      expect([selecteur, portee <= haut]).toEqual([selecteur, true]);
  });
});
