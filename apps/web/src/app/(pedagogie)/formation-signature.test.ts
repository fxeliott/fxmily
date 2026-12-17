/**
 * The reveal of the logo in the sheet : an edge of the path, so it
 * lives in the marked edges (800 ms at most, the guard of formation-langage.test.ts), plays once, only without reduced
 * motion, and leaves the letters whole at rest. The bounds of the mask come from its geometry, never copied: a mask k times
 * the logo, at rest (position 0% 0%), puts the farthest point of the logo at 1/k of the gradient line ; at the start
 * (100% 100%), the nearest at 1 - 1/k. The opaque stop must lie past the first, the transparent stop before the second.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const sansCommentaires = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const BRUT = readFileSync(path.join(import.meta.dirname, 'formation.css'), 'utf8');
const CSS = sansCommentaires(BRUT);
const BORDS = sansCommentaires(/BORDS debut \*\/([\s\S]*?)\/\* BORDS fin/.exec(BRUT)?.[1] ?? '');
// On a screen only (never on paper: a mirror printed before he scrolled to it would print hidden).
const SANS_REDUIT =
  /@media screen and \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/.exec(BORDS)?.[1] ??
  '';

/** The one rule whose selector is exactly this one, in the whole sheet: its body. */
function regle(selecteur: string): string {
  const echappe = selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const corps = [...CSS.matchAll(new RegExp(`(?:^|[}\\s])${echappe} \\{([^}]*)\\}`, 'g'))].map(
    (m) => m[1]!,
  );
  expect(corps, selecteur).toHaveLength(1);
  return corps[0]!;
}
// The rule of the mask: it holds both states, waiting AND revealed (at rest too), never the waiting one alone.
const MASQUE = '[data-formation] .fx-signature[data-fx-etat] > svg';
const REVELEE = "[data-formation] .fx-signature[data-fx-etat='revelee'] > svg";
const ANCRE_MASQUE =
  /^\s*mask-image: linear-gradient\([^)]*\);\s*mask-size: [^;]+;\s*mask-repeat: no-repeat;\s*mask-position: 100% 100%;\s*$/;
const ANCRE_REVELEE =
  /^\s*mask-position: 0% 0%;\s*animation: fx-lame var\(--fx-d-scene\) cubic-bezier\(0\.4, 0, 0\.6, 1\);\s*$/;

describe('formation.css, la signature FX', () => {
  it('sa revelation est un bord marque, a l ecran seulement et sans mouvement reduit', () => {
    expect(BORDS).toMatch(/@keyframes fx-lame \{/);
    expect(SANS_REDUIT).toContain(`${MASQUE} {`);
    expect(SANS_REDUIT).toContain(`${REVELEE} {`);
    // Exactly these two rules in the block, nothing wrapped around one of them (a @media or a @layer
    // around the reveal hid the logo for good under 1600 px).
    expect(SANS_REDUIT.split('{')).toHaveLength(3);
    // Every rule that reads the state lives in that block: nowhere else can it hide the letters.
    expect(CSS.split('data-fx-etat').length).toBe(SANS_REDUIT.split('data-fx-etat').length);
  });

  it('une seule fois, 800 ms, sans delai, sans repetition, sans remplissage a garder', () => {
    expect(regle(REVELEE)).toMatch(ANCRE_REVELEE);
    expect([...CSS.matchAll(/animation[\w-]*:[^;]*fx-lame/g)]).toHaveLength(1);
  });

  it('les images cles vont du masque cache au masque ouvert', () => {
    // One definition only: a second one further down would replace the sweep.
    expect(CSS.match(/@keyframes fx-lame(?![\w-])/g)).toHaveLength(1);
    const cles = /@keyframes fx-lame \{([\s\S]*?)\n\}/.exec(CSS)?.[1] ?? '';
    expect(cles).toMatch(
      /^\s*from \{\s*mask-position: 100% 100%;\s*\}\s*to \{\s*mask-position: 0% 0%;\s*\}\s*$/,
    );
  });

  it('en attente les lettres sont cachees, au repos entieres : les arrets du degrade tires de la geometrie du masque', () => {
    const attente = regle(MASQUE);
    // Anchored whole: an `opacity: 0` added here would hide the logo in both states, for good.
    expect(attente).toMatch(ANCRE_MASQUE);
    const k = Number(/mask-size: (\d+)% \1%;/.exec(attente)?.[1]) / 100;
    const [, angle, opaque, transparent] =
      /mask-image: linear-gradient\(([\d.]+)deg, #000 ([\d.]+)%, transparent ([\d.]+)%\);/.exec(
        attente,
      ) ?? [];
    expect(k).toBeGreaterThan(2);
    expect(attente).toMatch(/mask-repeat: no-repeat;/);
    expect(attente).toMatch(/mask-position: 100% 100%;/);
    expect(Number(opaque) / 100).toBeGreaterThan(1 / k);
    expect(Number(transparent) / 100).toBeLessThan(1 - 1 / k);
    expect(Number(opaque)).toBeLessThan(Number(transparent));
    // The front is parallel to the cuts of the logo: the perpendicular of the 47.6 degrees of the long stroke of the X.
    expect(Number(angle)).toBeCloseTo(180 - 47.6, 5);
    expect(regle(REVELEE)).toMatch(/mask-position: 0% 0%;/);
  });

  it('aucune lumiere et jamais son bleu sur la marque : une liste fermee de quatre regles, chaque corps ancre entier', () => {
    expect(CSS).not.toMatch(/fx-signature-lumiere|fx-lame-eteinte/);
    // Every rule that names the signature or one of its states, in any block. The list is closed and
    // each body anchored whole, so nothing can be added beside them (an opacity, a delay, a prefixed longhand, his blue): a
    // rule « hidden until revealed » would leave a logo already on screen hidden for good. Out of reach of a test of text:
    // a rule that names neither the signature nor its states (`.fx-miroir svg`, globals.css, a style in line).
    const regles = [
      ...CSS.matchAll(/([^{}]*(?:fx-signature|data-fx-revelable|data-fx-etat)[^{}]*)\{([^{}]*)\}/g),
    ].map((m) => [m[1]!.replace(/\s+/g, ' ').trim(), m[2]!] as const);
    const ANCRES: Readonly<Record<string, RegExp>> = {
      [MASQUE]: ANCRE_MASQUE,
      [REVELEE]: ANCRE_REVELEE,
      '[data-formation] .fx-signature':
        /^\s*position: relative;\s*display: block;\s*width: 48px;\s*aspect-ratio: 408\.12 \/ 324;\s*color: var\(--fx-t1\);\s*$/,
      '[data-formation] .fx-signature > svg':
        /^\s*position: absolute;\s*inset: 0;\s*width: 100%;\s*height: 100%;\s*$/,
    };
    expect(regles.map(([selecteur]) => selecteur)).toEqual(Object.keys(ANCRES));
    // Every name of the signature in the sheet lives in one of these four selectors (a nested rule
    // escaped the list).
    const noms = (t: string) =>
      (t.match(/fx-signature|data-fx-revelable|data-fx-etat/g) ?? []).length;
    expect(noms(CSS)).toBe(Object.keys(ANCRES).reduce((n, selecteur) => n + noms(selecteur), 0));
    for (const [selecteur, corps] of regles) {
      expect([selecteur, ANCRES[selecteur]!.test(corps)]).toEqual([selecteur, true]);
    }
  });
});
