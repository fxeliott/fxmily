import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/** Card 6, what its sheet alone decides: before any gesture the board is ink, and stands for no number. */
const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');
const REGLES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
  ([, selecteur, corps]) => [selecteur!.trim(), corps!] as const,
);
const qui = (motif: RegExp) => REGLES.filter(([s]) => motif.test(s));

describe('carte 6, avant tout geste', () => {
  it('le milieu de la planche est d encre : aucun point bleu tant qu il n a rien decide', () => {
    const repos = qui(/fx-esma-r[012]$/);
    expect(repos).toHaveLength(3);
    for (const [s, r] of repos) {
      expect([s, /stop-color: .*var\(--fx-t[12]\)/.test(r)]).toEqual([s, true]);
      expect([s, /bleu/.test(r)]).toEqual([s, false]);
    }
  });

  it('la lumiere bleue est eteinte, et ne vient que sous une souris qui survole, pendant la question', () => {
    const eteint = qui(/:is\(\.fx-esma-repos, \.fx-esma-pres\)$/);
    expect(eteint.length).toBe(1);
    expect(eteint[0]![1]).toMatch(/opacity: 0;/);
    const allume = qui(/fx-esma-pres$/).filter(([, r]) => /opacity: 1;/.test(r));
    expect(allume).toHaveLength(1);
    expect(allume[0]![0]).toMatch(
      /\[data-etat='question'\] \.fx-esma-grille:hover \.fx-esma-pres$/,
    );
    const avant = CSS.slice(0, CSS.indexOf('.fx-esma-grille:hover .fx-esma-pres'));
    expect(avant.slice(avant.lastIndexOf('@media'))).toMatch(/^@media \(hover: hover\)/);
  });
});
