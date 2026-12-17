import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/** The sheet of the five drawings of modules 4 and 5 that share a market: what a component test cannot see. */
const CSS = readFileSync(join(import.meta.dirname, 'formation.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
/** The body of each rule of the sheet whose selector holds these words. */
const corpsDe = (selecteur: string) =>
  [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1]!.includes(selecteur))
    .map((m) => m[2]!);
const IMPRIME = CSS.split('@media print').slice(1);

describe('les cinq dessins qui partagent un marche', () => {
  it('une bougie a venir est la au dixieme, entiere : rien ne depasse a cote du repere', () => {
    const [c] = corpsDe('.fx-m25b-marche .fx-bougie[data-pas]');
    expect(c).toMatch(/transform:\s*none/);
    expect(c).toMatch(/opacity:\s*calc\(0\.1 \+ 0\.9 \* var\(--p\)\)/);
  });

  it('sur le papier leurs couleurs restent, le point de la phrase aussi', () => {
    const bloc = IMPRIME.find((b) => b.slice(0, 400).includes('.fx-m25b-dessin')) ?? '';
    const debut = bloc.slice(0, bloc.indexOf('}'));
    for (const s of ['.fx-m25b-dessin', '.fx-large-dessin']) expect(debut).toContain(s);
    expect(debut).toMatch(/[^-]print-color-adjust:\s*exact/);
    expect(debut).toMatch(/-webkit-print-color-adjust:\s*exact/);
  });

  it('les noms des trois W se selectionnent', () => {
    expect(corpsDe('.fx-doubles-nom').some((c) => /[^-]user-select:\s*text/.test(c))).toBe(true);
  });

  it('le nom des trois W n est la que devant la main', () => {
    const c = corpsDe('.fx-doubles-w').join(' ');
    expect(c).toMatch(
      /[^-]mask-image: linear-gradient\(\s*90deg,\s*transparent calc\(var\(--fx-main-x\)/,
    );
  });

  it('les zones du marche sont en encre, jamais en bleu', () => {
    for (const s of ['.fx-large-zone', '.fx-pommes-zone']) {
      const c = corpsDe(s).join(' ');
      expect(c).toMatch(/--fx-t1/);
      expect(c).not.toMatch(/--fx-bleu/);
    }
  });

  it('un stop plus large : le risque est en bleu, le compte et la sortie en encre', () => {
    for (const n of ['.fx-large-fois', '.fx-large-sortie', "[data-fil='chemin']"])
      for (const c of corpsDe(n)) expect(c).not.toMatch(/--fx-bleu/);
    expect(corpsDe("[data-fil='risque']").join(' ')).toMatch(/--fx-mesure: 6px/);
  });

  it('la zone reportee est une brume de bord a bord, sans bord et sans rond de lumiere', () => {
    const c = corpsDe('.fx-reporte-zone').join(' ');
    expect(c).not.toMatch(/border-radius|radial-gradient/);
    expect(c).toMatch(/right: -5%;\s*bottom: -9%;\s*left: -5%;/);
    expect(corpsDe("[data-fil='reportee']").join(' ')).toMatch(/mask-image: linear-gradient\(/);
  });

  it('les deux bouts du terrain ont la meme taille', () => {
    expect(corpsDe("[data-bout='position']")).toEqual([]);
    expect(corpsDe("[data-bout='aucune']")).toEqual([]);
  });

  it('les deux bouts du terrain sont un rond ouvert : aucun n est choisi', () => {
    const c = corpsDe('.fx-terrain-rond');
    expect(c[0]).toMatch(/border: 3px solid var\(--fx-bleu\)/);
    expect(c.join(' ')).not.toMatch(/(?:^|[\s;])background/);
  });

  it('la lumiere des deux bouts s en va avec le geste : au repos il n y en a pas', () => {
    expect(corpsDe('.fx-terrain-lumiere').join(' ').replace(/\s+/g, ' ')).toMatch(
      /opacity: calc\(var\(--fx-terrain-bout, 0\) \* clamp\(0, \(1 - var\(--fx-t\)\) \* 12, 1\)\);/,
    );
  });
});
