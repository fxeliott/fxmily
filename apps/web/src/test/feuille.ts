import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Reading a style sheet in a test: its innermost rules with the at-rules around them, the declarations of a body, and
 * what a colour gives against a ground (WCAG contrast). One copy for the tests of the app shell
 * (components/nav/barre-du-bas.test.ts, components/nav/menu.test.ts): two copies would drift apart.
 */
export type Regle = { readonly prelude: string; readonly corps: string; readonly contexte: string };

/** globals.css, comments removed. */
export function lireGlobals(): string {
  return readFileSync(path.resolve(import.meta.dirname, '../app/globals.css'), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
}

/** Every innermost rule of a sheet: its prelude, its body, the at-rules around it. */
export function reglesDe(texte: string): Regle[] {
  const out: Regle[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < texte.length; i += 1) {
    const ch = texte[i];
    if (ch === '{') {
      ouvertes.push(texte.slice(debut, i).trim().replace(/\s+/g, ' '));
      debut = i + 1;
    } else if (ch === '}') {
      const prelude = ouvertes.pop() ?? '';
      if (!prelude.startsWith('@'))
        out.push({
          prelude,
          corps: texte.slice(debut, i).replace(/\s+/g, ' ').trim(),
          contexte: ouvertes.join(' | '),
        });
      debut = i + 1;
    }
  }
  return out;
}

/** The declarations of a body, by property (a custom property keeps its two dashes). */
export const declarations = (c: string): Record<string, string> =>
  Object.fromEntries(
    c
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]),
  );

export type Couleur = { r: number; g: number; b: number; a: number };

/** `#rrggbb` or `rgba(r, g, b, a)`, as the sheet writes them ; anything else throws. */
export function couleur(texte: string): Couleur {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(texte.trim());
  if (hex)
    return { r: parseInt(hex[1]!, 16), g: parseInt(hex[2]!, 16), b: parseInt(hex[3]!, 16), a: 1 };
  const rgba = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(texte.trim());
  if (rgba)
    return { r: Number(rgba[1]), g: Number(rgba[2]), b: Number(rgba[3]), a: Number(rgba[4]) };
  throw new Error(`couleur illisible : ${texte}`);
}

/** A translucent colour laid over a plain ground, as the eye meets it with no blur at all. */
export const pose = (dessus: Couleur, sol: Couleur): Couleur => ({
  r: dessus.a * dessus.r + (1 - dessus.a) * sol.r,
  g: dessus.a * dessus.g + (1 - dessus.a) * sol.g,
  b: dessus.a * dessus.b + (1 - dessus.a) * sol.b,
  a: 1,
});

export function luminance({ r, g, b }: Couleur): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contraste(a: Couleur, b: Couleur): number {
  const [haut, bas] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (haut + 0.05) / (bas + 0.05);
}
