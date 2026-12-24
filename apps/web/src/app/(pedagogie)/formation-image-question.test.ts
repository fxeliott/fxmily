import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/** The sheet of the image of a question: what a component test cannot see. */
const lire = (nom: string) => readFileSync(join(import.meta.dirname, nom), 'utf8');
const CSS = lire('formation.css').replace(/\/\*[\s\S]*?\*\//g, '');
/** The body of each rule whose selector ends with these words. */
const corpsDe = (fin: string) =>
  [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1]!.trim().endsWith(fin))
    .map((m) => m[2]!);

describe('l image d une question, sa feuille', () => {
  it('elle se voit entiere dans la largeur de l ecran, sans glisser', () => {
    const regles = corpsDe(
      ':is(.fx-porte-question, .fx-test-corrections li) .fx-capture-cadre > img',
    );
    expect(regles).toHaveLength(1);
    expect(regles[0]).toMatch(/(?:^|[^-])max-width:\s*100%/);
    expect(regles[0]).not.toMatch(/min-width/);
  });

  it('le graphique d une question tient sur la matiere de sa question, dans toute sa largeur', () => {
    const regles = corpsDe(':is(.fx-porte-question, .fx-test-corrections li) .fx-graphique');
    expect(regles).toHaveLength(1);
    // Its own frame would take 40 px of a phone, and its words were placed for 240 px at least.
    for (const r of [
      /padding:\s*0;/,
      /border:\s*0;/,
      /background:\s*transparent;/,
      /box-shadow:\s*none;/,
    ])
      expect(regles[0]).toMatch(r);
    expect(corpsDe('.fx-porte-question:has(> :is(.fx-capture, .fx-graphique))')).toHaveLength(1);
  });

  it('il part du bord gauche de son enonce, et la page des revisions, sans jetons, garde un pas entre ses lignes', () => {
    const [colonne] = corpsDe(':is(.fx-porte-question, .fx-test-corrections li) .fx-graphique > *');
    expect(colonne).toMatch(/margin-left:\s*0;/);
    expect(corpsDe('[data-formation] .fx-porte')[0]).toMatch(
      /gap:\s*var\(--fx-surface-pas, 12px\)/,
    );
  });

  it('rien n empeche de la regarder de pres a deux doigts', () => {
    for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      if (m[1]!.includes('.fx-capture')) expect(m[2]).not.toMatch(/touch-action/);
    for (const page of ['../layout.tsx', 'layout.tsx'])
      expect(lire(page)).not.toMatch(/maximumScale|userScalable|maximum-scale|user-scalable/);
  });
});
