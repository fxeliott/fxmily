import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * A control a member presses or fills always carries a class a sheet of the formation knows. Why: twice a screen was
 * written with the name of a button that no sheet had, every test passed, and the browser drew its own grey button.
 * Only the controls: many other classes are marks for a script or a test, and need no rule.
 */
const RACINE = join(__dirname, '..', '..');
const DOSSIERS = ['components/pedagogie', 'app/(pedagogie)'];
const fichiers = DOSSIERS.flatMap((d) =>
  (readdirSync(join(RACINE, d), { recursive: true }) as string[]).map((f) => join(RACINE, d, f)),
);
const sansCommentaires = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const REGLES = new Set(
  fichiers
    .filter((f) => f.endsWith('.css'))
    .flatMap((f) => [...sansCommentaires(readFileSync(f, 'utf8')).matchAll(/\.(fx-[a-z0-9-]+)/g)])
    .map((m) => m[1]!),
);

/** The controls whose written classes are all unknown to the sheets ; one with a computed class alone is not read. */
function sansRegle(source: string, regles: ReadonlySet<string>): string[] {
  const controles = /<(?:button|a|input|select|textarea|Link)\b[^>]*?\bclassName="([^"]*)"/g;
  return [...sansCommentaires(source).matchAll(controles)]
    .map((m) => m[1]!)
    .filter((classes) => !classes.split(/\s+/).some((c) => regles.has(c)));
}

describe('a control always has its style', () => {
  it('sees the fault it is made for, and lets a control with one known class be', () => {
    const regles = new Set(['fx-btn']);
    expect(sansRegle('<button type="submit" className="fx-bouton fx-plein">', regles)).toEqual([
      'fx-bouton fx-plein',
    ]);
    expect(sansRegle('<Link className="fx-btn fx-suite" href="/x">', regles)).toEqual([]);
  });

  it('every screen of the formation', () => {
    const ecrans = fichiers.filter((f) => f.endsWith('.tsx') && !f.includes('.test.'));
    expect(ecrans.length).toBeGreaterThan(60);
    expect(REGLES.size).toBeGreaterThan(300);
    const fautes = ecrans.flatMap((f) =>
      sansRegle(readFileSync(f, 'utf8'), REGLES).map((c) => `${f.slice(RACINE.length + 1)} : ${c}`),
    );
    expect(fautes).toEqual([]);
  });
});
