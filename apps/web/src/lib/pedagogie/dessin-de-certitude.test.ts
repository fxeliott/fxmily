import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { describe, expect, it } from 'vitest';

import { DessinDeCertitude } from '@/components/pedagogie/dessin-de-certitude';
import { COPY } from '@/lib/pedagogie/copy';
import {
  ANNONCE_DE_LA_CERTITUDE,
  DESSIN,
  geometrieDuDessin,
  miroirDeCertitude,
  MOT_CERTITUDE,
  nomAccessibleDuDessin,
} from '@/lib/pedagogie/dessin-de-certitude';
import type { Certitude } from '@/lib/pedagogie/etats';

// FICTIVE answers: right or wrong, with the certainty stored beside each one (or none, a row from before it).
const r = (certitude: Certitude | undefined, reussie: boolean) => ({
  reussie,
  ...(certitude ? { certitude } : {}),
});
const espaces = (t: string) => t.replace(/\s/g, ' ');

describe('the mirror of the end test, drawn: one line per certainty, falling when he was sure and wrong', () => {
  it('each certainty announces a share of right answers: a guess none, rather sure three in four, certain all', () => {
    expect(ANNONCE_DE_LA_CERTITUDE).toEqual({ devine: 0, plutot: 0.75, certain: 1 });
  });

  it('reads the stored certainty and the right or wrong of each answer, level by level, in the order of the buttons', () => {
    const m = miroirDeCertitude([
      r('certain', true),
      r('certain', false),
      r('devine', false),
      r('plutot', true),
      r('certain', false),
      r('certain', true),
    ])!;
    expect(m.niveaux).toEqual([
      { certitude: 'devine', reponses: 1, justes: 0, chute: 0 },
      { certitude: 'plutot', reponses: 1, justes: 1, chute: 0 },
      { certitude: 'certain', reponses: 4, justes: 2, chute: 0.5 },
    ]);
    expect(m.certain).toEqual({ dit: 4, juste: 2 });
  });

  it('all wrong: each line falls by what its certainty announced, the surer the lower ; a guess never falls', () => {
    const m = miroirDeCertitude([r('certain', false), r('plutot', false), r('devine', false)])!;
    expect(Object.fromEntries(m.niveaux.map((n) => [n.certitude, n.chute]))).toEqual({
      devine: 0,
      plutot: 0.75,
      certain: 1,
    });
    const y = Object.fromEntries(
      geometrieDuDessin(m.niveaux).traits.map((t) => [t.certitude, t.yFin]),
    );
    expect(y.devine).toBe(DESSIN.haut);
    expect(y.plutot).toBeGreaterThan(y.devine!);
    expect(y.certain).toBeGreaterThan(y.plutot!);
  });

  it('no certainty stored: no mirror, so neither drawing nor caption', () => {
    expect(miroirDeCertitude([r(undefined, true), r(undefined, false)])).toBeNull();
    expect(miroirDeCertitude([])).toBeNull();
  });

  it('no « Certain »: the levels he used, and no line of « Certain » above', () => {
    const m = miroirDeCertitude([r('devine', true), r('plutot', false)])!;
    expect(m.niveaux.map((n) => n.certitude)).toEqual(['devine', 'plutot']);
    expect(m.certain).toBeNull();
  });

  it('a level with no answer has no line', () => {
    const m = miroirDeCertitude([r('devine', false), r('certain', true), r(undefined, false)])!;
    expect(m.niveaux.map((n) => n.certitude)).toEqual(['devine', 'certain']);
    expect(geometrieDuDessin(m.niveaux).traits.map((t) => t.certitude)).toEqual([
      'devine',
      'certain',
    ]);
  });

  it('one question, one level: one line, and the drawing tall enough for its name', () => {
    const m = miroirDeCertitude([r('certain', false)])!;
    expect(m.niveaux).toEqual([{ certitude: 'certain', reponses: 1, justes: 0, chute: 1 }]);
    const g = geometrieDuDessin(m.niveaux);
    expect(g.traits).toHaveLength(1);
    expect(g.traits[0]!.yFin).toBe(DESSIN.haut + DESSIN.pente);
    expect(g.hauteur).toBeGreaterThan(g.traits[0]!.yNom + 5);
  });

  it('all right: no line falls, every end on the plan, their names apart, the drawing stays low', () => {
    const m = miroirDeCertitude([r('devine', true), r('plutot', true), r('certain', true)])!;
    const g = geometrieDuDessin(m.niveaux);
    expect(g.traits.every((t) => t.yFin === DESSIN.haut)).toBe(true);
    expect(g.traits.map((t) => t.yNom)).toEqual([
      DESSIN.haut,
      DESSIN.haut + DESSIN.ecart,
      DESSIN.haut + 2 * DESSIN.ecart,
    ]);
    expect(g.hauteur).toBeLessThan(DESSIN.haut + DESSIN.pente);
  });

  it('two ends that meet push their names apart', () => {
    const m = miroirDeCertitude([
      r('certain', true),
      r('certain', true),
      r('certain', true),
      r('certain', false),
      r('plutot', true),
      r('plutot', false),
    ])!;
    const [a, b] = geometrieDuDessin(m.niveaux).traits;
    expect(a!.yFin).toBe(b!.yFin);
    expect(Math.abs(a!.yNom - b!.yNom)).toBeGreaterThanOrEqual(DESSIN.ecart);
  });

  it('no line crosses a word: the plan and every line end before the names begin', () => {
    expect(DESSIN.finDuPlan).toBeLessThan(DESSIN.debutDesNoms);
    const m = miroirDeCertitude([r('certain', false), r('plutot', false), r('devine', true)])!;
    for (const t of geometrieDuDessin(m.niveaux).traits) {
      const xs = [...t.d.matchAll(/-?\d+(?:\.\d+)?/g)].map(Number).filter((_, i) => i % 2 === 0);
      expect(Math.max(...xs)).toBeLessThanOrEqual(DESSIN.finDuPlan);
    }
  });

  it('its name for a screen reader: the existing names of the buttons and the numbers, level by level', () => {
    const m = miroirDeCertitude([
      r('devine', false),
      r('certain', true),
      r('certain', false),
      r('certain', true),
    ])!;
    expect(espaces(nomAccessibleDuDessin(m.niveaux))).toBe(
      `${COPY['certitude.devine']} : 0 juste sur 1. ${COPY['certitude.certain']} : 2 justes sur 3.`,
    );
  });
  it('all right on three levels: each name pushed down keeps a fine trait back to the end of its line, none for a name in its place', () => {
    const m = miroirDeCertitude([r('devine', true), r('plutot', true), r('certain', true)])!;
    const { traits } = geometrieDuDessin(m.niveaux);
    const { haut, finDuPlan, debutDesNoms, ecart } = DESSIN;
    expect(traits.map((t) => t.yFin)).toEqual([haut, haut, haut]);
    expect(traits.map((t) => t.rappel)).toEqual([
      null,
      `M ${finDuPlan} ${haut} L ${debutDesNoms - 4} ${haut + ecart}`,
      `M ${finDuPlan} ${haut} L ${debutDesNoms - 4} ${haut + 2 * ecart}`,
    ]);
  });

  it('a line that falls alone keeps its name at its end: no trait of recall', () => {
    const m = miroirDeCertitude([r('certain', false)])!;
    expect(geometrieDuDessin(m.niveaux).traits[0]!.rappel).toBeNull();
  });

  it('drawn: one trait of recall per name pushed down, inside the drawing hidden from a reader', () => {
    const html = renderToStaticMarkup(
      createElement(DessinDeCertitude, {
        reponses: [
          r('devine', true),
          r('plutot', true),
          ...Array.from({ length: 19 }, () => r('certain', true)),
          r('certain', false),
        ],
      }),
    );
    expect(html.match(/class="fx-calibrage-rappel"/g)).toHaveLength(2);
    expect(html).toMatch(
      /<svg[^>]*aria-hidden="true"[^>]*>[\s\S]*fx-calibrage-rappel[\s\S]*<\/svg>/,
    );
  });

  it('every answer right: the count of « Certain » alone, no drawing and no word about errors', () => {
    const rendu = (reponses: ReturnType<typeof r>[]) =>
      renderToStaticMarkup(createElement(DessinDeCertitude, { reponses }));
    const juste = rendu([r('plutot', true), r('certain', true)]);
    expect(juste).toContain('fx-calibrage-dit');
    expect(juste).not.toMatch(/<svg|fx-calibrage-legende/);
    expect(rendu([r('plutot', true)])).toBe('');
    expect(rendu([r('plutot', false), r('certain', true)])).toMatch(
      /<svg[\s\S]*fx-calibrage-legende/,
    );
  });

  it('nothing right at a level reads « 0 juste », the singular of the count', () => {
    const m = miroirDeCertitude([r('plutot', false), r('plutot', false)])!;
    expect(espaces(nomAccessibleDuDessin(m.niveaux))).toBe(
      `${COPY['certitude.plutot']} : 0 juste sur 2.`,
    );
  });

  it('one table of the names of the levels: the buttons import it from here, never a copy of it', () => {
    expect(MOT_CERTITUDE).toEqual({
      devine: 'certitude.devine',
      plutot: 'certitude.plutot',
      certain: 'certitude.certain',
    });
    const boutons = readFileSync(
      path.resolve(process.cwd(), 'src/components/pedagogie/certitude.tsx'),
      'utf8',
    );
    expect(boutons).not.toMatch(/devine:\s*'certitude\.devine'/);
    expect(boutons).toMatch(
      /import \{[^}]*\bMOT_CERTITUDE\b[^}]*\} from '@\/lib\/pedagogie\/dessin-de-certitude'/,
    );
  });

  it('its caption names the plan line by its form as well as its colour (forced colours paint it in another)', () => {
    expect(espaces(COPY['test.calibrage.legende'])).toBe(
      'La ligne droite, en bleu : ce que ta certitude annonçait. Plus une ligne tombe, plus tu étais sûr à tort.',
    );
    expect(COPY['test.calibrage.legende']).toContain(`${String.fromCharCode(0xa0)}:`);
  });
});

const FEUILLE = readFileSync(
  path.resolve(process.cwd(), 'src/app/(pedagogie)/formation.css'),
  'utf8',
).replace(/\r\n/g, '\n');
function regle(selecteur: string): string {
  const i = FEUILLE.indexOf(`${selecteur} {`);
  expect(i, selecteur).toBeGreaterThanOrEqual(0);
  return FEUILLE.slice(i, FEUILLE.indexOf('}', i));
}
function jetons(nom: string): string[] {
  return [...FEUILLE.matchAll(new RegExp(`${nom}:\\s*(#[0-9a-fA-F]{6});`, 'g'))].map((m) => m[1]!);
}
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contraste(a: string, b: string): number {
  const [haut, bas] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (haut! + 0.05) / (bas! + 0.05);
}

describe('the sheet of the drawing', () => {
  it('the plan line is the blue of the style ; the lines and names stay in the colours of the text', () => {
    expect(regle('[data-formation] .fx-calibrage-plan')).toMatch(/stroke:\s*var\(--fx-bleu\);/);
    expect(regle('[data-formation] .fx-calibrage-trait')).toMatch(/stroke:\s*var\(--fx-t2\);/);
    expect(regle('[data-formation] .fx-calibrage-nom')).toMatch(/fill:\s*var\(--fx-t1\);/);
  });

  it('on a 320 px phone the drawing is 288 px wide: a name stays at 14 px or more', () => {
    const taille = Number(
      /font-size:\s*([\d.]+)px;/.exec(regle('[data-formation] .fx-calibrage-nom'))?.[1],
    );
    expect((taille * 288) / DESSIN.largeur).toBeGreaterThanOrEqual(14);
    expect(taille).toBeLessThan(DESSIN.ecart);
  });

  it('each trait reaches 3:1 against the ground, dark and light, computed from the tokens of the sheet', () => {
    const fonds = jetons('--fx-matiere');
    expect(fonds.length).toBeGreaterThanOrEqual(2);
    for (const theme of [0, 1]) {
      for (const trait of ['--fx-bleu', '--fx-t2', '--fx-t1']) {
        expect(
          contraste(jetons(trait)[theme]!, fonds[theme]!),
          `${trait} ${theme}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('forced colours keep every trait in a system colour', () => {
    expect(FEUILLE).toMatch(
      /@media \(forced-colors: active\) \{\s*\[data-formation\] \.fx-calibrage-plan \{\s*stroke: Highlight;\s*\}\s*\[data-formation\] \.fx-calibrage-trait \{\s*stroke: CanvasText;\s*\}/,
    );
  });

  it('the trait of recall is fine, in the colour of the lines, and a system colour in forced colours', () => {
    expect(regle('[data-formation] .fx-calibrage-rappel')).toMatch(
      /fill:\s*none;\s*stroke:\s*var\(--fx-t2\);\s*stroke-width:\s*1;/,
    );
    expect(FEUILLE).toMatch(
      /@media \(forced-colors: active\) \{[^@]*\[data-formation\] \.fx-calibrage-rappel \{\s*stroke: CanvasText;\s*\}/,
    );
  });

  it('fixed: no rule of the drawing animates or transitions', () => {
    expect(FEUILLE).toContain('.fx-calibrage-plan {');
    expect(FEUILLE.match(/\.fx-calibrage[\w-]*[^{}]*\{[^}]*(?:animation|transition)/)).toBeNull();
  });
});
