import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/** The floor that follows: what its sheet alone decides. Each rule is read in its context, comments aside. */
const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
  'utf8',
).replace(/\/\*[^]*?\*\//g, '');

function regles(): { selecteur: string; corps: string; contexte: string }[] {
  const out: { selecteur: string; corps: string; contexte: string }[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < CSS.length; i++) {
    if (CSS[i] !== '{' && CSS[i] !== '}') continue;
    const texte = CSS.slice(debut, i).trim().replace(/\s+/g, ' ');
    if (CSS[i] === '{') ouvertes.push(texte);
    else {
      const selecteur = ouvertes.pop() ?? '';
      if (!selecteur.startsWith('@'))
        out.push({ selecteur, corps: texte, contexte: ouvertes.join(' ') });
    }
    debut = i + 1;
  }
  return out;
}
const TOUTES = regles();
/** What the rules whose selector holds these words say, in this context ('' : outside of any). */
const dit = (mots: string, contexte = '') =>
  TOUTES.filter(
    (r) =>
      r.selecteur.includes(mots) &&
      (contexte === '' ? r.contexte === '' : r.contexte.includes(contexte)),
  )
    .map((r) => r.corps)
    .join(' ');
const FORCEES = 'forced-colors: active';

describe('le plancher qui suit, sa feuille', () => {
  it('le plancher est en encre, le plus haut et le compte sont en bleu', () => {
    const sol = dit("[data-niveau='plancher']");
    expect(sol).toMatch(/stroke: var\(--fx-t1\)/);
    expect(sol).not.toMatch(/fx-bleu/);
    expect(dit("[data-trait='plus-haut']")).toMatch(/stroke: color-mix\(in srgb, var\(--fx-bleu\)/);
    expect(dit(".fx-cliquet .fx-pf-mot:is([data-mot='monte'], [data-mot='baisse'])")).toMatch(
      /color: var\(--fx-bleu-texte\)/,
    );
    expect(dit('.fx-cliquet-point')).toMatch(/background: var\(--fx-t1\)/);
  });

  it('chaque niveau du moment est a sa hauteur, part de la main, et a disparu au repos', () => {
    expect(dit(".fx-cliquet [data-niveau='plus-haut']")).toMatch(
      /transform: translateY\(var\(--fx-cliquet-haut, 0%\)\)/,
    );
    expect(dit(".fx-cliquet [data-niveau='plancher']")).toMatch(
      /transform: translateY\(var\(--fx-cliquet-y\)\)/,
    );
    const avant = dit('.fx-cliquet-avant');
    expect(avant).toMatch(/transparent var\(--fx-main-x\), var\(--fx-t1\) var\(--fx-main-x\)/);
    expect(avant).toMatch(/opacity: var\(--fx-main-tenu\)/);
  });

  it('le plancher se raffermit quand le compte s en approche', () => {
    expect(dit(".fx-cliquet [data-niveau='plancher']")).toMatch(
      /stroke-opacity: calc\(0\.34 \+ 0\.9 \* var\(--fx-cliquet-bas, 0\)\)/,
    );
  });

  it('la lumiere de la marge s eteint sous la main, et va jusqu au bout au repos', () => {
    expect(dit("[data-scene='cliquet'] .fx-pf-lumiere")).toMatch(
      /- 12px - 64px \* var\(--fx-main-tenu\)\)/,
    );
  });

  it('sans script le point du plancher est a sa place de fin', () => {
    expect(dit("[data-scene='cliquet']")).toMatch(
      /--fx-cliquet-y: var\(--fx-cliquet-sol, var\(--fx-cliquet-sol-fin\)\)/,
    );
  });

  it('un mot ne sort jamais du champ, et se coupe au plus etroit', () => {
    expect(dit("[data-mot='monte']")).toMatch(/translateX\(max\(-100%, -37cqi\)\)/);
    expect(dit(".fx-cliquet .fx-pf-mot[data-mot='baisse']")).toMatch(/min\(0px, 41cqi - 100%\)/);
    expect(dit(".fx-cliquet .fx-pf-mot[data-mot='bloque']")).toMatch(/min\(0px, 52cqi - 100%\)/);
    const etroit = dit(
      ".fx-cliquet .fx-pf-mot:is([data-mot='baisse'], [data-mot='bloque'])",
      'max-width: 299px',
    );
    expect(etroit).toMatch(/white-space: normal; text-wrap: balance/);
    expect(etroit).toMatch(/right: var\(--fx-pf-de\)/);
  });

  it('sur le papier la lumiere n a qu un masque', () => {
    expect(dit("[data-scene='cliquet'] .fx-pf-lumiere", '@media print')).toMatch(
      /--fx-pf-fond: var\(--fx-pf-bords\)/,
    );
  });

  it('en couleurs forcees le plancher, le plus haut et le point restent', () => {
    expect(dit("[data-niveau='plancher']", FORCEES)).toMatch(
      /stroke: CanvasText; stroke-opacity: 1/,
    );
    expect(dit("[data-niveau='plus-haut']", FORCEES)).toMatch(/stroke: Highlight/);
    expect(dit('.fx-cliquet-point', FORCEES)).toMatch(
      /forced-color-adjust: none; background: CanvasText/,
    );
  });
});
