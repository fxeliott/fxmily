import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import {
  BOUGIES,
  HAUT,
  LARGE,
  NIVEAU,
  ORIGINE,
  enPc,
  sens,
  xDe,
  yDe,
  type Vue,
} from '@/lib/pedagogie/gravure/rayon-ou-ligne';

import { Corps, Schema, lignesJustes } from './rayon-ou-ligne';

/*
 * In the node environment, as the test of rsi-divergence: the page as the server writes it, the page once its script
 * runs (`Corps` with `pret`), the wiring read on the elements. Test lines with the structure of the block, never the words of the course.
 */
const LIGNES = [
  'Ligne horizontale : elle va de bord à bord.',
  'Rayon horizontal : il part de son point.',
];

const serveur = (lignes: readonly string[] = LIGNES) =>
  renderToStaticMarkup(
    <Schema
      id="rayon-ou-ligne"
      lignes={lignes}
      texte={lignes.join('\n')}
      attributs={{}}
      carte={1}
      videoId={null}
    />,
  );
const vivant = (vue: Vue, onChoix = vi.fn()) =>
  renderToStaticMarkup(
    <Corps lignes={LIGNES} videoId={null} cle="k" pret vue={vue} onChoix={onChoix} />,
  );
const compte = (html: string, motif: RegExp) => (html.match(motif) ?? []).length;
/** The two pieces of the level, as the page writes them. */
const traits = (html: string) =>
  [
    ...html.matchAll(/class="fx-rayon-trait" data-part="(\w+)"( data-vide="")? style="([^"]*)"/g),
  ].map((m) => ({ part: m[1], vide: Boolean(m[2]), style: m[3] }));

describe('rayon-ou-ligne : le même graphique, le même niveau, deux outils', () => {
  it('sans script (le serveur), les deux dessins sont là l un sous l autre, nommés, sans bouton', () => {
    const html = serveur();
    expect(compte(html, /class="fx-rayon-dessin"/g)).toBe(2);
    expect(html).toMatch(/data-vue="ligne"[\s\S]*data-vue="rayon"/);
    expect(html).not.toContain('fx-vues');
    expect(compte(html, /class="fx-rayon-nom"/g)).toBe(2);
  });

  it('le script prêt : un seul dessin, et le bouton de l outil choisi le dit', () => {
    for (const vue of ['ligne', 'rayon'] as const) {
      const html = vivant(vue);
      expect(compte(html, /class="fx-rayon-dessin"/g)).toBe(1);
      expect(html).toContain(`data-vue="${vue}"`);
      const presses = [...html.matchAll(/data-vue-bouton="(\w+)" aria-pressed="true"/g)];
      expect(presses.map((m) => m[1])).toEqual([vue]);
      expect(html).toContain(`>${COPY['schema.rayon-ou-ligne.vue.ligne']}<`);
      expect(html).toContain(`>${COPY['schema.rayon-ou-ligne.vue.rayon']}<`);
    }
  });

  it('la surface donne la main au choix', () => {
    const onChoix = vi.fn();
    const corps = Corps({
      lignes: LIGNES,
      videoId: null,
      cle: 'k',
      pret: true,
      vue: 'ligne',
      onChoix,
    }) as ReactElement<{ children: ReactElement<{ onChoix?: unknown }>[] }>;
    expect(corps.props.children[0]!.props.onChoix).toBe(onChoix);
  });

  it('les mêmes bougies dans les deux vues, chacune la couleur de son sens', () => {
    const ligne = vivant('ligne');
    const rayon = vivant('rayon');
    const bougies = (html: string) => /<svg class="fx-bougies"[\s\S]*?<\/svg>/.exec(html)![0];
    expect(bougies(ligne)).toBe(bougies(rayon));
    const sensLus = [...ligne.matchAll(/data-bougie="(\w+)" data-rang="(\d+)"/g)];
    expect(sensLus).toHaveLength(BOUGIES.length);
    expect(sensLus.every((m) => m[1] === sens(BOUGIES[Number(m[2])]!))).toBe(true);
    expect(ligne).toContain(`viewBox="0 0 ${LARGE} ${HAUT}"`);
  });
});

describe('rayon-ou-ligne : la gauche se vide', () => {
  const haut = `top:${enPc(yDe(NIVEAU), HAUT)}%`;
  const point = `${enPc(xDe(ORIGINE), LARGE)}%`;

  it('« Ligne horizontale » : les deux morceaux sont pleins, du bord gauche au bord droit, au niveau', () => {
    const t = traits(vivant('ligne'));
    expect(t.map((x) => [x.part, x.vide])).toEqual([
      ['gauche', false],
      ['droite', false],
    ]);
    expect(t[0]!.style).toBe(`${haut};left:0;width:${point}`);
    expect(t[1]!.style).toBe(`${haut};left:${point};right:0`);
    expect(vivant('ligne')).not.toContain('fx-rayon-point');
  });

  it('« Rayon horizontal » : le morceau de gauche est vide, le rayon part du sommet qui le justifie, marqué d un rond', () => {
    const html = vivant('rayon');
    const t = traits(html);
    expect(t.map((x) => [x.part, x.vide])).toEqual([
      ['gauche', true],
      ['droite', false],
    ]);
    expect(html).toContain(`class="fx-rayon-point" style="${haut};left:${point}"`);
    expect(html).toContain(COPY['schema.rayon-ou-ligne.legende.point']);
  });

  it('les deux vues gardent les mêmes morceaux, pour que le geste les fasse glisser', () => {
    const forme = (html: string) => traits(html).map((x) => `${x.part}|${x.style}`);
    expect(forme(vivant('ligne'))).toEqual(forme(vivant('rayon')));
  });

  it('le dessin est caché au lecteur d écran, qui lit les deux phrases', () => {
    for (const html of [serveur(), vivant('rayon')]) {
      expect(compte(html, /class="fx-rayon-dessin" data-vue="\w+" aria-hidden="true"/g)).toBe(
        compte(html, /class="fx-rayon-dessin"/g),
      );
      expect(html).toContain('de bord à bord');
      expect(html).toContain('part de son point');
    }
  });
});

describe('rayon-ou-ligne : le bloc nomme les deux outils', () => {
  it.each([
    ['un outil mal nommé', [LIGNES[0]!.replace('Ligne', 'Droite'), LIGNES[1]!]],
    ['les lignes dans l autre ordre', [LIGNES[1]!, LIGNES[0]!]],
    ['une ligne de moins', [LIGNES[0]!]],
    ['un nombre que le dessin ne dessine pas', [LIGNES[0]!, `${LIGNES[1]!} À 110.`]],
    ['une ligne sans rien après son nom', [LIGNES[0]!, 'Rayon horizontal : ']],
  ])('%s : le dessin se met de côté', (_, lignes) => {
    expect(lignesJustes(lignes)).toBe(false);
    const html = serveur(lignes);
    expect(html).toContain('data-stub');
    expect(html).not.toContain('fx-rayon-dessin');
  });

  it('les lignes justes passent', () => {
    expect(lignesJustes(LIGNES)).toBe(true);
  });
});

describe('rayon-ou-ligne : ses mots et sa feuille', () => {
  it('aucun argent, aucun nom de paire', () => {
    const textes = Object.entries(COPY)
      .filter(([cle]) => cle.startsWith('schema.rayon-ou-ligne.'))
      .map(([, v]) => v);
    expect(textes.length).toBeGreaterThanOrEqual(5);
    expect(textes.join(' ')).not.toMatch(/€|\$|dollar|euro|garanti|EURUSD|XAU|signal/iu);
  });

  it('la feuille : ni masque, ni couleur mêlée, ni pointillé, rien sous 14 px, glissement coupé en mouvement réduit', () => {
    const css = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const debut = css.indexOf('/* RAYON OU LIGNE debut');
    const fin = css.indexOf('/* RAYON OU LIGNE fin */');
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeLessThan(css.indexOf('/* MODULES 2 A 5 fin */'));
    const feuille = css.slice(debut, fin).replace(/\/\*[\s\S]*?\*\//gu, '');
    expect(feuille).not.toMatch(/mask|color-mix|calc\(|dashed|dotted|--fx-(?:hausse|baisse)/u);
    const tailles = [...feuille.matchAll(/font-size:\s*(\d+)px/gu)].map((m) => Number(m[1]));
    expect(tailles.length).toBeGreaterThanOrEqual(2);
    expect(tailles.filter((t) => t < 14)).toEqual([]);
    // The slide lives only where motion is allowed.
    const hors = feuille.replace(
      /@media \(prefers-reduced-motion: no-preference\) \{[^}]*\}\s*\}/u,
      '',
    );
    expect(hors).not.toMatch(/transition|animation/u);
    expect(feuille).toMatch(/prefers-reduced-motion: no-preference[^}]*transition: transform/u);
    expect(feuille).toMatch(/\[data-vide\] \{\s*transform: scaleX\(0\);/u);
    expect(feuille).toContain('@media (forced-colors: active)');
    expect(feuille).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|red\b/iu);
  });
});
