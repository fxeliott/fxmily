// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { COPY, type CleCopy } from '@/lib/pedagogie/copy';

import {
  AVENIRS,
  BOITE,
  BougiesCase,
  CORPS,
  DEBUT_NIVEAUX,
  FIN_NIVEAUX,
  MISES_EN_PLACE,
  NIVEAUX,
  OBJECTIF,
  scenario,
  xMeche,
  yDessin,
  ZONE,
  type Bougie,
  type Colonne,
  type Niveau,
  type Rang,
} from './bougies-grille';

/**
 * The four price charts of the grid play
 * their cell. The grid is the product of its axes: the same set-up in a column, the same future in a row ; the level
 * of the row is touched by the seventh candle only, the other never ; in the plan the entry is inside the zone, out of
 * the plan far above it. Full in both directions, red or green by the direction ; soft corners ; no figure, no colour written, no motion, no dash ; 448 x 184
 * at most, 1 unit = 1 px at a desk ; each level named at the end of its line by the sheet, at the height of the line.
 */
const COLONNES: readonly Colonne[] = ['dans', 'hors'];
const RANGS: readonly Rang[] = ['gain', 'perte'];
const CASES = COLONNES.flatMap((c) => RANGS.map((r) => [c, r] as const));
const CSS = readFileSync(
  path.join(import.meta.dirname, '../../app/(pedagogie)/formation.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of the rule written exactly with this prelude, empty without one. */
function corpsDe(prelude: string): string {
  const i = CSS.indexOf(`${prelude} {`);
  return i < 0 ? '' : CSS.slice(i + prelude.length + 2, CSS.indexOf('}', i));
}
/** A share of the drawing as the sheet writes it: a percentage with three decimals. */
const pour = (part: number) => `${(part * 100).toFixed(3)}%`;
/** The height of a level in a column, in units of the scenario. */
const niveauDe = (c: Colonne, n: Niveau) => (n === 'objectif' ? OBJECTIF : MISES_EN_PLACE[c][n]);

/** The names of the paints of one drawing change with it, never what they paint. */
const sansNoms = (html: string) => html.replace(/url\((?:&quot;|")?#[^)]*\)/g, 'url()');

/** The wick of a candle covers the level y (a level drawn on the half pixel). */
const touche = (b: Bougie, y: number) => b[2] <= y && y <= b[3];

function dessiner(colonne: Colonne, rang: Rang, cle = false) {
  const { container } = render(<BougiesCase colonne={colonne} rang={rang} cle={cle} />);
  return container.querySelector('svg')!;
}

afterEach(cleanup);

describe('les quatre graphiques de la grille jouent leur case', () => {
  it('dans une colonne, la meme mise en place (les quatre premieres bougies, dessinees a l identique)', () => {
    for (const c of COLONNES) {
      const [gain, perte] = RANGS.map((r) => {
        const svg = dessiner(c, r);
        const html = [...svg.querySelectorAll('g[data-bougie]')]
          .slice(0, 4)
          .map((g) => sansNoms(g.outerHTML));
        cleanup();
        return html;
      });
      expect([c, gain]).toEqual([c, perte]);
      expect(gain).toHaveLength(4);
    }
  });

  it('chaque ouverture est la cloture precedente ; sept bougies', () => {
    for (const [c, r] of CASES) {
      const { bougies } = scenario(c, r);
      expect([c, r, bougies.length]).toEqual([c, r, 7]);
      expect([c, r, bougies.filter((b, i) => i > 0 && b[0] !== bougies[i - 1]![1]).length]).toEqual(
        [c, r, 0],
      );
    }
  });

  it('le niveau de la ligne est touche par la septieme bougie seule, l autre niveau jamais (temoin vu)', () => {
    expect(touche([25, 15, 12, 26], OBJECTIF)).toBe(true);
    expect(touche([22, 25, 21, 27], OBJECTIF)).toBe(false);
    for (const [c, r] of CASES) {
      const s = scenario(c, r);
      const vise = r === 'gain' ? s.objectif : s.stop;
      const autre = r === 'gain' ? s.stop : s.objectif;
      const avenir = s.bougies.slice(4);
      expect([c, r, avenir.map((b) => touche(b, vise))]).toEqual([c, r, [false, false, true]]);
      expect([c, r, avenir.map((b) => touche(b, autre))]).toEqual([c, r, [false, false, false]]);
      expect(s.touche).toBe(r === 'gain' ? 'objectif' : 'stop');
    }
  });

  it('dans ton plan, l entree est dans ta zone ; hors de ton plan, loin au-dessus ; a la cloture de la quatrieme', () => {
    const { dans, hors } = MISES_EN_PLACE;
    expect(dans.entree > ZONE.haut && dans.entree < ZONE.bas).toBe(true);
    expect(hors.entree < ZONE.haut - 10).toBe(true);
    for (const m of [dans, hors]) {
      expect(Math.abs(m.entree - m.bougies[3]![1])).toBe(0.5);
      // A long: the objective above the entry, the stop below it.
      expect(OBJECTIF < m.entree && m.entree < m.stop).toBe(true);
      // The drawn distances never a round ratio (no 1 for 2, no 1 for 3): no advice of risk.
      const rapport = (m.entree - OBJECTIF) / (m.stop - m.entree);
      expect(Math.abs(rapport * 2 - Math.round(rapport * 2))).toBeGreaterThan(0.3);
    }
    // The future of a row has the same shape in both columns: up for a gain, down for a loss.
    for (const r of RANGS) {
      const sens = (c: Colonne) => AVENIRS[c][r].map((b) => Math.sign(b[0] - b[1]));
      expect([r, sens('dans')]).toEqual([r, sens('hors')]);
    }
  });

  it('pleines dans les deux sens, chacune nommee par son vrai sens, assez grandes pour se lire ; une meche ne traverse jamais un corps', () => {
    // Written from their meaning: in the plan, the pull-back falls into the zone (42 to 55), then
    // the gain leaves it upward (55 to 44).
    expect(
      [...dessiner('dans', 'gain').querySelectorAll('g[data-bougie]')]
        .slice(3, 5)
        .map((g) => g.getAttribute('data-bougie')),
    ).toEqual(['baisse', 'hausse']);
    cleanup();
    for (const [c, r] of CASES) {
      const svg = dessiner(c, r);
      // The direction is read from the data of the candle (a rising one closes above its open, y downward), so a swapped
      // pair would paint a fall in green.
      expect([
        c,
        r,
        [...svg.querySelectorAll('g[data-bougie]')].map((g) => g.getAttribute('data-bougie')),
      ]).toEqual([c, r, scenario(c, r).bougies.map((b) => (b[1] < b[0] ? 'hausse' : 'baisse'))]);
      for (const g of svg.querySelectorAll('g[data-bougie]')) {
        const corps = g.querySelector('rect')!;
        expect([c, r, corps.getAttribute('data-corps')]).toEqual([c, r, 'plein']);
        // the body first: its halo of the card must lie under the wicks.
        expect([c, r, g.firstElementChild?.tagName.toLowerCase()]).toEqual([c, r, 'rect']);
        const haut = Number(corps.getAttribute('y'));
        const bas = haut + Number(corps.getAttribute('height'));
        // A rising body keeps 8 px: in forced colours it turns hollow, and a stroke of 1.5 px must leave a hole.
        const hausse = g.getAttribute('data-bougie') === 'hausse';
        expect([c, r, bas - haut >= (hausse ? 8 : 4)]).toEqual([c, r, true]);
        for (const m of g.querySelectorAll('line')) {
          const [y1, y2] = [Number(m.getAttribute('y1')), Number(m.getAttribute('y2'))];
          expect([c, r, Math.max(y1, y2) <= haut || Math.min(y1, y2) >= bas]).toEqual([c, r, true]);
        }
      }
      cleanup();
    }
  });

  it('des bougies a coins doux, la meche au milieu du corps, chaque niveau une ligne pleine a sa hauteur, tout dans la boite', () => {
    for (const [c, r] of CASES) {
      const svg = dessiner(c, r);
      svg.querySelectorAll('g[data-bougie]').forEach((g, i) => {
        const corps = g.querySelector('rect')!;
        const gauche = Number(corps.getAttribute('x'));
        expect([c, r, i, gauche + CORPS / 2]).toEqual([c, r, i, xMeche(i)]);
        // Soft, never a pill: a corner of a third of the body at most.
        const coin = Number(corps.getAttribute('rx'));
        expect([c, r, i, coin > 0 && coin <= CORPS / 3]).toEqual([c, r, i, true]);
        expect([...g.querySelectorAll('[data-meche]')].map((l) => l.getAttribute('x1'))).toEqual(
          [...g.querySelectorAll('[data-meche]')].map(() => String(xMeche(i))),
        );
      });
      for (const n of NIVEAUX) {
        const ligne = svg.querySelector(`line[data-marque="${n}"]`)!;
        expect([
          c,
          r,
          n,
          ...['x1', 'x2', 'y1', 'y2'].map((a) => Number(ligne.getAttribute(a))),
        ]).toEqual([
          c,
          r,
          n,
          DEBUT_NIVEAUX,
          FIN_NIVEAUX,
          yDessin(niveauDe(c, n)),
          yDessin(niveauDe(c, n)),
        ]);
      }
      const peints = [...svg.querySelectorAll('rect, line, circle')].filter(
        (e) => !e.closest('defs, mask'),
      );
      const bornes = (attributs: readonly string[], plus: string, taille: string) =>
        peints.flatMap((e) =>
          attributs
            .filter((a) => e.hasAttribute(a))
            .flatMap((a) => {
              const v = Number(e.getAttribute(a));
              return a === plus ? [v, v + Number(e.getAttribute(taille) ?? 0)] : [v];
            }),
        );
      const xs = bornes(['x', 'x1', 'x2', 'cx'], 'x', 'width');
      const ys = bornes(['y', 'y1', 'y2', 'cy'], 'y', 'height');
      expect([Math.min(...xs) >= 0, Math.max(...xs) <= BOITE.largeur]).toEqual([true, true]);
      expect([Math.min(...ys) >= 0, Math.max(...ys) <= BOITE.hauteur]).toEqual([true, true]);
      cleanup();
    }
  });

  it('ce que le prix a parcouru : la lumiere va de l entree au niveau touche, en bleu dans la seule case cle ; aucune ombre grise ailleurs', () => {
    for (const [c, r] of CASES) {
      const cle = c === 'dans' && r === 'perte';
      const svg = dessiner(c, r, cle);
      const s = scenario(c, r);
      const sols = [...svg.querySelectorAll('rect[data-marque="sol"]')];
      // The other three cells: nothing behind the level the price touches.
      expect([c, r, sols.length]).toEqual([c, r, cle ? 1 : 0]);
      expect([c, r, svg.querySelectorAll('.fx-trait-halo').length]).toEqual([c, r, cle ? 1 : 0]);
      if (cle) {
        const haut = Number(sols[0]!.getAttribute('y'));
        expect([haut, haut + Number(sols[0]!.getAttribute('height'))]).toEqual(
          [yDessin(s.entree), yDessin(s.stop)].sort((a, b) => a - b),
        );
        const peinture = [...svg.querySelectorAll('linearGradient')].find((g) =>
          g.id.endsWith('-sol'),
        )!;
        expect(peinture.getAttribute('data-lumiere')).toBe('bleu');
      }
      cleanup();
    }
  });

  it('ce qu il decide est un point bleu plein sur son entree ; ce que le prix touche, un anneau', () => {
    for (const [c, r] of CASES) {
      const svg = dessiner(c, r);
      const s = scenario(c, r);
      const entree = svg.querySelector('circle.fx-trait-point[data-point="point-entree"]')!;
      expect([Number(entree.getAttribute('cx')), Number(entree.getAttribute('cy'))]).toEqual([
        DEBUT_NIVEAUX,
        yDessin(s.entree),
      ]);
      const contact = svg.querySelector('circle[data-marque="contact"]')!;
      expect([Number(contact.getAttribute('cx')), Number(contact.getAttribute('cy'))]).toEqual([
        xMeche(6),
        yDessin(r === 'gain' ? s.objectif : s.stop),
      ]);
      cleanup();
    }
    expect(corpsDe('[data-formation] circle.fx-trait-point')).toMatch(/fill: var\(--fx-bleu\);/);
  });

  it('aucun pointille dans le dessin : un niveau est une ligne pleine qui se fond', () => {
    expect(corpsDe('[data-formation] .fx-bougies-cadre .fx-bougies line[data-marque]')).toMatch(
      /stroke-dasharray: none;/,
    );
  });

  it('jamais plus large que 1 pour 1 : la boite en attributs, la feuille qui la borne, des traits de 1,5 et 1,75 px a toute echelle', () => {
    const svg = dessiner('dans', 'perte');
    expect([
      svg.getAttribute('width'),
      svg.getAttribute('height'),
      svg.getAttribute('viewBox'),
    ]).toEqual([
      String(BOITE.largeur),
      String(BOITE.hauteur),
      `0 0 ${BOITE.largeur} ${BOITE.hauteur}`,
    ]);
    expect(corpsDe('[data-formation] .fx-bougies-cadre')).toMatch(
      new RegExp(`(?:^|[;\\s])max-width: ${BOITE.largeur}px;`),
    );
    expect(corpsDe('[data-formation] .fx-bougies')).toMatch(/(?:^|[;\s])width: 100%;/);
    const traits = corpsDe('[data-formation] .fx-bougies :is(line, rect, circle)');
    expect(traits).toMatch(/(?:^|[;\s])stroke-width: 1\.5px;/);
    expect(traits).toMatch(/(?:^|[;\s])vector-effect: non-scaling-stroke;/);
    expect(
      corpsDe('[data-formation] .fx-bougies-cadre .fx-bougies :is([data-meche], [data-touche])'),
    ).toMatch(/(?:^|[;\s])stroke-width: 1\.75px;/);
  });

  it('la zone et l objectif identiques dans les quatre cases ; le bleu dans la seule case cle', () => {
    const zones = CASES.map(([c, r]) => {
      const svg = dessiner(c, r);
      const z = [...svg.querySelectorAll('[data-marque^="zone"]')]
        .map((e) => sansNoms(e.outerHTML))
        .join('');
      cleanup();
      return z;
    });
    expect(new Set(zones).size).toBe(1);
    expect(dessiner('dans', 'perte', true).hasAttribute('data-cle')).toBe(true);
    cleanup();
    expect(
      CASES.map(([c, r]) => {
        const a = dessiner(c, r).hasAttribute('data-cle');
        cleanup();
        return a;
      }),
    ).toEqual([false, false, false, false]);
    // The ring on the level touched, which is the principal one.
    const svg = dessiner('dans', 'perte', true);
    const anneau = svg.querySelector('[data-marque="contact"]')!;
    expect(Number(anneau.getAttribute('cy'))).toBe(yDessin(MISES_EN_PLACE.dans.stop));
    expect(svg.querySelector('[data-marque="stop"]')!.hasAttribute('data-touche')).toBe(true);
    expect(svg.querySelector('[data-marque="objectif"]')!.hasAttribute('data-touche')).toBe(false);
  });

  it('cache a un lecteur d ecran, sans aucun chiffre ni couleur ecrite, immobile ; ses seuls mots, les noms des trois niveaux', () => {
    for (const [c, r] of CASES) {
      const { container } = render(<BougiesCase colonne={c} rang={r} />);
      const cadre = container.firstElementChild!;
      const svg = cadre.querySelector('svg')!;
      expect([cadre.getAttribute('aria-hidden'), svg.getAttribute('aria-hidden')]).toEqual([
        'true',
        'true',
      ]);
      expect(svg.textContent).toBe('');
      // A paint of the drawing is named, never written: its colour comes from the sheet.
      expect(sansNoms(cadre.outerHTML)).not.toMatch(
        /(?:fill|stroke|color)(?:="|: )(?!url\(\))|#[0-9a-f]{3,8}\b|rgb|hsl/i,
      );
      expect(cadre.textContent).not.toMatch(/\d|%/);
      expect(
        cadre.querySelectorAll('animate, animateTransform, animateMotion, set, text'),
      ).toHaveLength(0);
      const noms = [...cadre.querySelectorAll('.fx-bougies-etiquette')];
      expect(noms.map((e) => [e.getAttribute('data-etiquette'), e.textContent])).toEqual(
        NIVEAUX.map((n) => [n, COPY[`schema-module.independance-education.cle-${n}` as CleCopy]]),
      );
      // The name of the level touched is the principal one, like its line.
      expect(
        noms
          .filter((e) => e.hasAttribute('data-touche'))
          .map((e) => e.getAttribute('data-etiquette')),
      ).toEqual([r === 'gain' ? 'objectif' : 'stop']);
      cleanup();
    }
  });
});

describe('chaque niveau nomme au bout de sa ligne (W2-A, la cle detachee retiree)', () => {
  it('la feuille pose chaque nom a la hauteur de sa ligne, colonne par colonne, et apres sa fin (temoin calcule)', () => {
    expect(pour(yDessin(55.5) / BOITE.hauteur)).toBe('71.060%');
    // The sheet drops a last zero: a share is compared as a number.
    const part = (v: string | undefined) => (v === undefined ? NaN : Number.parseFloat(v));
    const topDe = (c: Colonne, n: Niveau) => {
      const propre = corpsDe(
        `[data-formation] .fx-bougies-cadre[data-colonne='${c}'] > [data-etiquette='${n}']`,
      );
      const commun = corpsDe(
        `[data-formation] .fx-bougies-cadre > .fx-bougies-etiquette[data-etiquette='${n}']`,
      );
      return /(?:^|[;\s])top: ([\d.]+%);/.exec(propre || commun)?.[1];
    };
    for (const c of COLONNES)
      for (const n of NIVEAUX)
        expect([c, n, part(topDe(c, n))]).toEqual([
          c,
          n,
          part(pour(yDessin(niveauDe(c, n)) / BOITE.hauteur)),
        ]);
    expect(corpsDe('[data-formation] .fx-bougies-cadre > .fx-bougies-etiquette')).toContain(
      `left: calc(${pour(FIN_NIVEAUX / BOITE.largeur)} + 8px);`,
    );
  });

  it('deux noms d une meme colonne ne se touchent jamais, meme sur la carte du plus petit telephone (250 px)', () => {
    // 14 px each, on a line box of 14 px: two centres at least 14 px apart never overlap.
    expect(corpsDe('[data-formation] .fx-bougies-etiquette')).toMatch(
      /(?:^|[;\s])font-size: 14px;[\s\S]*(?:^|[;\s])line-height: 14px;/,
    );
    const echelle = 250 / BOITE.largeur;
    for (const c of COLONNES) {
      const ys = NIVEAUX.map((n) => yDessin(niveauDe(c, n)) * echelle).sort((a, b) => a - b);
      const ecarts = ys.slice(1).map((y, i) => y - ys[i]!);
      expect([c, ecarts.every((e) => e >= 14)]).toEqual([c, true]);
    }
  });
});
