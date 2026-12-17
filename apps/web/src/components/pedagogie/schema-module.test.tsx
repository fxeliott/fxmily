// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { chaineOuverte, ORDRE, type ModuleId } from '@/lib/pedagogie/parcours';

import {
  BARRE_DU_MODULE_5,
  COLONNE_LARGE,
  COLONNE_MIN,
  conditionEtVerdict,
  LARGEUR,
  SCENE,
  SCENES,
  SUITE_DU_MODULE_5,
  SchemaModule,
  TAILLE_TEXTE,
  TAILLE_TEXTE_LARGE,
  type TailleSchema,
} from './schema-module';

/**
 * One drawing per open module, computed in code (never a generated image), true to its
 * objectives (objectifs.ts): the grid of decision and result (a true schema with a price chart in each cell), the
 * alert posed on the zone, what is left before the daily loss limit, the three contexts, the cascade Daily then H4
 * with the bar entry, stop, objective without any figure (no risk that reads as a recommendation, his rule). Colours
 * of the theme (red and green only on candles (module 2 and the grid of module 1), a product decision), a title for a
 * screen reader and a legend ; still. The modules to
 * come have none: nothing invented.
 */
const OUVERTS = chaineOuverte().map((m) => m.id);
const A_VENIR = ORDRE.filter((id) => !OUVERTS.includes(id));
const TAILLES: readonly TailleSchema[] = ['grand', 'petit'];
const GRILLE: ModuleId = 'independance-education';
/** Its large drawing is three scenes with their names in HTML. */
const CONTEXTES: ModuleId = 'comprehension-de-marche';
const EN_HTML: readonly ModuleId[] = [GRILLE, CONTEXTES];
const texte = (id: ModuleId, suffixe: string) => COPY[`schema-module.${id}.${suffixe}` as CleCopy];
const CSS = readFileSync(
  path.join(import.meta.dirname, '../../app/(pedagogie)/formation.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

function dessiner(id: ModuleId, taille: TailleSchema) {
  const { container } = render(<SchemaModule id={id} taille={taille} />);
  return { container, svg: container.querySelector<SVGSVGElement>('.fx-schema-dessin')! };
}

/** The lines of a part of the drawing, joined by one space: the sentence it carries. */
const phrase = (el: Element) =>
  [...el.querySelectorAll('text')].map((t) => t.textContent).join(' ');

/** Accents removed and spaces made plain (the source stays ASCII), lower case. */
const MARQUES = new RegExp(`[${String.fromCodePoint(0x300)}-${String.fromCodePoint(0x36f)}]`, 'g');
const INSECABLES = new RegExp(
  `[${String.fromCodePoint(0xa0)}${String.fromCodePoint(0x202f)}]`,
  'g',
);
const simple = (s: string) =>
  s.normalize('NFD').replace(MARQUES, '').replace(INSECABLES, ' ').toLowerCase();

const nombres = (el: Element, attributs: readonly string[]) =>
  attributs.map((a) => Number(el.getAttribute(a)));

/** A paint of the drawing itself, named, or the alpha of a veil: no colour in it. */
const NOMME = /^(?:(?:fill|stroke): )?url\(["']?#[^)]+\);?$|^mask-type: alpha;?$/;

/** Every colour written on an element of a fragment (attribute or style): none is allowed, the CSS paints. */
function couleursEcrites(racine: Element): string[] {
  return [racine, ...racine.querySelectorAll('*')].flatMap((el) =>
    [...el.attributes]
      .filter((a) =>
        ['fill', 'stroke', 'color', 'style', 'stop-color', 'flood-color'].includes(a.name),
      )
      .filter((a) => a.value !== '' && !NOMME.test(a.value.trim()))
      .map((a) => `${el.tagName} ${a.name}="${a.value}"`),
  );
}
const LITTERALE =
  /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|\b(?:red|green|lime|crimson|tomato|seagreen)\b/i;

/** The rules of the stylesheet: prelude, body (nested blocks unwrapped). */
function regles(): { prelude: string; corps: string }[] {
  const out: { prelude: string; corps: string }[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < CSS.length; i++) {
    if (CSS[i] === '{') {
      ouvertes.push(CSS.slice(debut, i).trim());
      debut = i + 1;
    } else if (CSS[i] === '}') {
      const prelude = ouvertes.pop() ?? '';
      if (!prelude.startsWith('@')) out.push({ prelude, corps: CSS.slice(debut, i) });
      debut = i + 1;
    }
  }
  return out;
}

/** Red or green by its hue (a grey has none): what his rule keeps for the sellers and the buyers. */
function rougeOuVert(hex: string): boolean {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((k) => parseInt(n.slice(k, k + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (s < 0.15) return false;
  const h = (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  const teinte = (h + 360) % 360;
  return teinte < 25 || teinte > 335 || (teinte > 70 && teinte < 170);
}

afterEach(cleanup);

describe('un schema par module ouvert, aucun pour les modules a venir (visuel p8 etape C)', () => {
  it('cinq modules ouverts ; les deux a venir n ont ni schema ni texte de schema', () => {
    expect(OUVERTS).toHaveLength(5);
    expect(A_VENIR).toHaveLength(2);
    for (const id of A_VENIR) {
      for (const taille of TAILLES) {
        const { container } = render(<SchemaModule id={id} taille={taille} />);
        expect([id, taille, container.innerHTML]).toEqual([id, taille, '']);
        cleanup();
      }
      expect(Object.keys(COPY).filter((k) => k.startsWith(`schema-module.${id}.`))).toEqual([]);
    }
  });

  it('en grand : une figure nommee par son titre, sa legende visible d une phrase qui la decrit', () => {
    for (const id of OUVERTS) {
      const { container } = render(<SchemaModule id={id} taille="grand" />);
      const titre = texte(id, 'titre');
      const legende = texte(id, 'legende');
      expect([id, typeof titre, typeof legende]).toEqual([id, 'string', 'string']);
      const figure = container.querySelector('figure')!;
      const svg = container.querySelector('.fx-schema-dessin');
      if (id === GRILLE) {
        // The grid is HTML, a figure named by its visible title (it heads its own section), no image of axes.
        expect(within(container).getByRole('figure', { name: titre })).toBe(figure);
        expect(within(container).getByRole('heading', { level: 2, name: titre })).toBeTruthy();
        expect([figure.getAttribute('data-taille'), svg]).toEqual(['grand', null]);
      } else {
        expect(within(container).getByRole('img', { name: titre })).toBe(svg);
        expect([svg!.getAttribute('data-taille'), svg!.closest('figure')]).toEqual([
          'grand',
          figure,
        ]);
      }
      const decrite = (svg ?? figure).getAttribute('aria-describedby')!;
      expect(document.getElementById(decrite)!.textContent).toBe(legende);
      expect(figure.querySelector('figcaption')!.textContent).toBe(legende);
      expect([id, /^[^.]+\.$/.test(legende)]).toEqual([id, true]);
      // Its words: drawn in the SVG for modules 2, 3 and 5, in HTML for the grid and the three contexts.
      const mots =
        id === GRILLE
          ? container.querySelectorAll('.fx-schema-phrase')
          : container.querySelectorAll('.fx-schema-dessin :is(text, .fx-schema-contexte-nom)');
      expect([id, mots.length > 0]).toEqual([id, true]);
      cleanup();
    }
  });

  it('en petit, pour une station : le dessin seul, sans texte, nomme et decrit pour un lecteur d ecran', () => {
    for (const id of OUVERTS) {
      const { container, svg } = dessiner(id, 'petit');
      expect(within(container).getByRole('img', { name: texte(id, 'titre') })).toBe(svg);
      expect(svg.getAttribute('data-taille')).toBe('petit');
      expect(svg.closest('figure')).toBeNull();
      expect(svg.querySelectorAll('text')).toHaveLength(0);
      const desc = svg.querySelector('desc')!;
      expect(desc.textContent).toBe(texte(id, 'legende'));
      expect(svg.getAttribute('aria-describedby')).toBe(desc.id);
      cleanup();
    }
  });

  it('aucune couleur ecrite dans le dessin : chaque teinte vient des jetons ; une idee cle ; immobile', () => {
    expect(LITTERALE.test('<rect fill="#34c759"/>')).toBe(true);
    expect(LITTERALE.test('<path stroke="red"/>')).toBe(true);
    expect(
      ['fill: url("#a-zone");', 'fill: red;', 'fill: rgb(1, 2, 3);'].map((v) => NOMME.test(v)),
    ).toEqual([true, false, false]);
    for (const id of OUVERTS)
      for (const taille of TAILLES) {
        const { container } = dessiner(id, taille);
        const racine = container.firstElementChild!;
        expect([id, taille, couleursEcrites(racine)]).toEqual([id, taille, []]);
        expect([
          id,
          taille,
          LITTERALE.test(racine.outerHTML.replace(/url\((?:&quot;|")?#[^)]*\)/g, '')),
        ]).toEqual([id, taille, false]);
        // The grid is HTML (no image of axes), the three contexts are three scenes ; every other drawing is one
        // SVG of the theme.
        expect([
          id,
          taille,
          container.querySelector('svg.fx-schema-dessin')?.getAttribute('class') ?? racine.tagName,
        ]).toEqual([
          id,
          taille,
          EN_HTML.includes(id) && taille === 'grand' ? 'FIGURE' : 'fx-schema-dessin',
        ]);
        expect([id, taille, racine.querySelectorAll('[data-cle]').length > 0]).toEqual([
          id,
          taille,
          true,
        ]);
        expect(
          racine.querySelectorAll('animate, animateTransform, animateMotion, set'),
        ).toHaveLength(0);
        cleanup();
      }
  });
});

describe('la feuille des schemas et des bougies : jetons du theme, rouge et vert seulement sur une bougie de marche, immobile', () => {
  // The candles of cards 1 and 5 (`.fx-bougies-sens`) have their own drawings and their own tests.
  const NOTRES = () =>
    regles().filter(
      (r) =>
        /\.fx-schema|\.fx-bougies(?!-)|\.fx-bougies-(?:cadre|etiquette)/.test(r.prelude) &&
        !/\.fx-bougies-sens/.test(r.prelude),
    );
  const JETONS = ['--fx-t1', '--fx-t2', '--fx-trace', '--fx-bleu', '--fx-bleu-texte'];
  /** The surfaces of the light theme's cards, always read with a fallback written here. */
  const CARTES = ['--fx-carte-fond', '--fx-carte-bord', '--fx-carte-ombre'];
  /** Where a light of a held drawing stands, how strong it is, and the mask made of them: never a colour. */
  const PLACES = [
    '--fx-main-x',
    '--fx-main-tenu',
    '--fx-lue-fin',
    '--fx-lue-avant',
    '--fx-lue-apres',
    '--fx-lue-fond',
  ];
  /**
   * The colours of TradingView (product decision): only in a rule of a candle, the grid of module
   * 1 included (`.fx-bougies`).
   */
  const MARCHE = ['--fx-hausse', '--fx-baisse'];
  const deMarche = (prelude: string) => /\[data-bougie='(?:hausse|baisse)'\]/.test(prelude);
  /** Every word a colour of these rules may hold: a token, a keyword, a number, a mix or a flat gradient of them. */
  const motPermis = (prelude: string) =>
    new RegExp(
      `^(?:var\\((?:${[...JETONS, ...CARTES, ...(deMarche(prelude) ? MARCHE : [])].join('|')})|currentColor|transparent|none|solid|in|srgb|color-mix\\(|(?:repeating-)?linear-gradient\\(|-?\\d+(?:\\.\\d+)?(?:px|%|deg)?|[(),])$`,
    );
  const morceaux = (v: string) =>
    v.match(/var\(--[a-z0-9-]+|[a-z-]+\(|#?[a-zA-Z][\w-]*|-?\d+(?:\.\d+)?(?:px|%|deg)?|\S/g) ?? [];
  const declarations = (corps: string) =>
    [
      ...corps.matchAll(
        /(?:^|[;\s])(color|fill|stroke|background|background-color|background-image|border-color|outline-color|border|box-shadow):\s*([^;]+);/g,
      ),
    ].map((m) => [m[1]!, m[2]!.trim()] as const);
  const fautes = (rs: readonly { prelude: string; corps: string }[]) =>
    rs.flatMap(({ prelude, corps }) =>
      declarations(corps)
        .filter(([, v]) => !morceaux(v).every((m) => motPermis(prelude).test(m)))
        .map(([p, v]) => `${prelude} ${p}: ${v}`),
    );

  it('chaque couleur vient d un jeton permis, fond, image, bord et ombre compris (temoins : une regle rouge est vue)', () => {
    const vue = (corps: string) => fautes([{ prelude: '.fx-schema-case', corps }]).length;
    expect(fautes([{ prelude: '.fx-bougies x', corps: 'fill: #ef4444;' }])).toHaveLength(1);
    expect(vue('border: 1px solid red;')).toBe(1);
    expect(vue('background-image: linear-gradient(var(--fx-carte-fond, #ff0000) 0 0);')).toBe(1);
    expect(vue('box-shadow: 0 0 4px rgba(255, 0, 0, 1);')).toBe(1);
    expect(vue('color: var(--fx-rouge);')).toBe(1);
    // The colours of TradingView are seen everywhere but on a candle: in a cell, on a verdict.
    expect(vue('color: var(--fx-baisse);')).toBe(1);
    expect(
      fautes([{ prelude: '.fx-schema-verdict', corps: 'color: var(--fx-hausse);' }]),
    ).toHaveLength(1);
    expect(
      fautes([
        { prelude: ".fx-bougies [data-bougie='baisse']", corps: 'color: var(--fx-baisse);' },
      ]),
    ).toHaveLength(0);
    expect(
      fautes([
        { prelude: ".fx-schema-dessin [data-bougie='baisse']", corps: 'color: var(--fx-baisse);' },
      ]),
    ).toHaveLength(0);
    expect(
      vue(
        'border: 1px solid var(--fx-carte-bord, color-mix(in srgb, currentColor 12%, transparent));',
      ),
    ).toBe(0);
    expect(NOTRES().length).toBeGreaterThan(20);
    expect(fautes(NOTRES())).toEqual([]);
    // Every token they use, its fallback form included (closed by a parenthesis or followed by a comma).
    const employes = NOTRES().flatMap((r) =>
      [...r.corps.matchAll(/var\((--fx-[a-z0-9-]+)[,)]/g)].map(
        (m) => [m[1]!, deMarche(r.prelude)] as const,
      ),
    );
    expect(
      employes.filter(
        ([t, marche]) => ![...JETONS, ...CARTES, ...PLACES, ...(marche ? MARCHE : [])].includes(t),
      ),
    ).toEqual([]);
    // A card token is never read bare: its fallback is the surface of the dark theme, so the drawing stays whole
    // before the tokens of the light theme exist.
    expect(
      NOTRES().flatMap((r) =>
        [...r.corps.matchAll(/var\((--fx-carte-[a-z-]+)\)/g)].map((m) => `${r.prelude} ${m[1]}`),
      ),
    ).toEqual([]);
  });

  it('ces jetons n ont la teinte du rouge ni du vert dans aucun theme (temoins vus)', () => {
    expect(['#ff3b30', '#34c759', '#22c55e', '#ef4444'].map(rougeOuVert)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    const valeurs = JETONS.flatMap((j) =>
      [...CSS.matchAll(new RegExp(`${j}:\\s*(#[0-9a-fA-F]{6})\\b`, 'g'))].map((m) => [j, m[1]!]),
    );
    expect(valeurs.length).toBeGreaterThanOrEqual(8);
    expect(valeurs.filter(([, v]) => rougeOuVert(v!))).toEqual([]);
  });

  it('aucun mouvement dans ces regles', () => {
    expect(
      NOTRES()
        .filter((r) => /animation|transition/.test(r.corps))
        .map((r) => r.prelude),
    ).toEqual([]);
  });
});

describe('A1-10 puis ECRANS-B : les mots des grands schemas font 14 px au moins dans la colonne la plus etroite', () => {
  const lisible = (taille: number, largeur: number) => (taille * COLONNE_MIN) / largeur >= 14;

  it('taille x 288 / largeur du dessin >= 14, la taille lue dans la feuille (temoins : 11 donnait 9,9 px, 13,5 donnait 12,2)', () => {
    expect(lisible(11, 320)).toBe(false);
    expect(lisible(13.5, 320)).toBe(false);
    const regle = /\[data-formation\] \.fx-schema-dessin text \{([^}]*)\}/.exec(CSS)?.[1] ?? '';
    expect(Number(/font-size:\s*([\d.]+)px;/.exec(regle)?.[1])).toBe(TAILLE_TEXTE_LARGE);
    // The larger size only where the drawing is cut down, under the column where the base holds 14 px.
    const etroite =
      /@media \(max-width: (\d+)px\) \{\s*\[data-formation\] \.fx-schema-dessin text \{([^}]*)\}/.exec(
        CSS,
      );
    const taille = Number(/font-size:\s*([\d.]+)px;/.exec(etroite?.[2] ?? '')?.[1]);
    expect(taille).toBe(TAILLE_TEXTE);
    const marge = Number(/--fx-marge:\s*(\d+)px;/.exec(CSS)?.[1]);
    expect(Number(etroite?.[1]) + 1 - 2 * marge).toBe(COLONNE_LARGE);
    expect((TAILLE_TEXTE_LARGE * COLONNE_LARGE) / LARGEUR).toBeGreaterThanOrEqual(14);
    expect((TAILLE_TEXTE_LARGE * (COLONNE_LARGE - 1)) / LARGEUR).toBeLessThan(14);
    // The narrowest column: a phone of 320 px less its two margins (the base value of --fx-marge).
    expect(320 - 2 * Number(/--fx-marge:\s*(\d+)px;/.exec(CSS)?.[1])).toBe(COLONNE_MIN);
    for (const id of OUVERTS.filter((i) => !EN_HTML.includes(i))) {
      const largeur = Number(dessiner(id, 'grand').svg.getAttribute('viewBox')!.split(' ')[2]);
      expect([id, largeur, lisible(taille, largeur)]).toEqual([id, LARGEUR, true]);
      cleanup();
    }
  });

  it('a cette taille, chaque mot tient dans son dessin et n en chevauche aucun autre (chasse genereuse de 0,6 em)', () => {
    for (const id of OUVERTS.filter((i) => !EN_HTML.includes(i))) {
      const { svg } = dessiner(id, 'grand');
      const hauteur = Number(svg.getAttribute('viewBox')!.split(' ')[3]);
      const boites = [...svg.querySelectorAll('text')].map((t) => {
        let dx = 0;
        let dy = 0;
        for (let g: Element | null = t.parentElement; g && g !== svg; g = g.parentElement) {
          const m = /translate\(([\d.]+) ([\d.]+)\)/.exec(g.getAttribute('transform') ?? '');
          if (m) [dx, dy] = [dx + Number(m[1]), dy + Number(m[2])];
        }
        const l = (t.textContent ?? '').length * TAILLE_TEXTE * 0.6;
        const ancre = t.getAttribute('text-anchor');
        const x = Number(t.getAttribute('x')) + dx;
        const x0 = ancre === 'middle' ? x - l / 2 : ancre === 'end' ? x - l : x;
        const y = Number(t.getAttribute('y')) + dy;
        return { mot: t.textContent, x0, x1: x0 + l, y0: y - TAILLE_TEXTE, y1: y + 3 };
      });
      expect([id, boites.filter((b) => b.x0 < 0 || b.x1 > LARGEUR || b.y1 > hauteur)]).toEqual([
        id,
        [],
      ]);
      const croisent = boites.flatMap((a, i) =>
        boites
          .slice(i + 1)
          .filter((b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1)
          .map((b) => `${a.mot} / ${b.mot}`),
      );
      expect([id, croisent]).toEqual([id, []]);
      cleanup();
    }
  });
});

describe('la lumiere des schemas : ni cadre, ni pointille', () => {
  it('aucun dessin ne garde un tiret, un cadre de fenetre ni une ligne brisee', () => {
    for (const id of OUVERTS)
      for (const taille of TAILLES) {
        const { container } = dessiner(id, taille);
        expect([id, taille, container.querySelectorAll('[data-tirets], polyline').length]).toEqual([
          id,
          taille,
          0,
        ]);
        const fenetre = container.querySelector('[data-forme="fenetre"]');
        expect([id, taille, fenetre?.querySelectorAll('line, circle').length ?? 0]).toEqual([
          id,
          taille,
          0,
        ]);
        cleanup();
      }
    const corps = (prelude: string) =>
      regles()
        .filter((r) => r.prelude === prelude)
        .map((r) => r.corps)
        .join(' ');
    expect(
      corps(
        '[data-formation] .fx-schema-dessin rect:is([data-surface], [data-bande], [data-forme])',
      ),
    ).toMatch(/stroke: none;/);
  });

  it('deux dessins du meme ecran ne partagent jamais une peinture : chaque nom n est porte qu une fois', () => {
    const { container } = render(
      <>
        {OUVERTS.map((id) => (
          <SchemaModule key={id} id={id} taille="grand" />
        ))}
      </>,
    );
    const noms = [...container.querySelectorAll('defs [id], mask[id], filter[id]')].map(
      (e) => e.id,
    );
    expect(noms.length).toBeGreaterThan(20);
    expect(noms.length).toBe(new Set(noms).size);
  });
});

describe('chaque schema dit l objectif de son module', () => {
  it('module 1 : un vrai schema, ses axes en tetes, ses phrases mot pour mot et leur verdict en pastille, la case cle en son bleu', () => {
    const ORDRE_CASES = ['bonne-gain', 'mauvaise-gain', 'bonne-perte', 'mauvaise-perte'];
    const PLACE = {
      'bonne-gain': ['dans', 'gain'],
      'mauvaise-gain': ['hors', 'gain'],
      'bonne-perte': ['dans', 'perte'],
      'mauvaise-perte': ['hors', 'perte'],
    } as const;
    const { container } = render(<SchemaModule id={GRILLE} taille="grand" />);
    const figure = container.querySelector('figure')!;
    const cases = [...figure.querySelectorAll('li.fx-schema-case')];
    expect(cases.map((c) => c.getAttribute('data-cellule'))).toEqual(ORDRE_CASES);
    const phrases = cases.map((c) => c.querySelector('.fx-schema-phrase')!.textContent);
    expect(phrases).toEqual(ORDRE_CASES.map((c) => texte(GRILLE, c)));
    // His sentences, word for word.
    expect(simple(phrases[2]!)).toBe('bonne decision, mauvais resultat : refais pareil');
    expect(simple(phrases[1]!)).toBe('mauvaise decision, bon resultat : chance, ne recommence pas');
    // Condition then verdict, cut at the colon, nothing lost.
    expect(conditionEtVerdict(texte(GRILLE, 'bonne-perte')).map(simple)).toEqual([
      'bonne decision, mauvais resultat :',
      'refais pareil',
    ]);
    expect(conditionEtVerdict(texte(GRILLE, 'bonne-perte'))[0].endsWith(':')).toBe(true);
    expect(conditionEtVerdict('sans deux-points')).toEqual(['sans deux-points', '']);
    // The verdict, his words, in a pill with its sign, which follows the column (the decision), never the row: a check
    // for « refais pareil », a cross for « ne recommence pas ».
    expect(
      cases.map((c) => [
        c.querySelector('.fx-schema-condition')!.textContent!.endsWith(':'),
        c.querySelector('strong.fx-schema-verdict')!.textContent,
        c.querySelector('strong.fx-schema-verdict svg.fx-schema-signe')!.getAttribute('data-signe'),
      ]),
    ).toEqual(
      ORDRE_CASES.map((k) => [
        true,
        conditionEtVerdict(texte(GRILLE, k))[1],
        k.startsWith('bonne') ? 'coche' : 'croix',
      ]),
    );
    // The two axes and their four values in heads, once each, outside the cards ; on a phone each card names its
    // column and its row in a chip hidden from a screen reader (the heads are read, never twice).
    const axes = ['axe-decision', 'dans', 'hors', 'axe-resultat', 'gain', 'perte'].map((k) =>
      texte(GRILLE, k),
    );
    const tetes = [
      ...figure.querySelectorAll('.fx-schema-axe, .fx-schema-tete-nom, .fx-schema-rang'),
    ];
    expect(tetes.map((e) => e.textContent).sort()).toEqual([...axes].sort());
    expect(tetes.filter((e) => e.closest('li.fx-schema-case'))).toEqual([]);
    const SEP = COPY['meta.separateur'];
    for (const c of cases) {
      const puce = c.querySelector('.fx-schema-puce')!;
      const [colonne, rang] = PLACE[c.getAttribute('data-cellule') as keyof typeof PLACE];
      expect([puce.getAttribute('aria-hidden'), puce.textContent]).toEqual([
        'true',
        [texte(GRILLE, colonne), texte(GRILLE, rang)].join(SEP),
      ]);
      const reste = c.textContent!.replace(puce.textContent!, '');
      expect(axes.filter((a) => reste.includes(a))).toEqual([]);
    }
    expect(within(figure).getAllByText(texte(GRILLE, 'hors'))).toHaveLength(1);
    // The key cell in his blue: the cell and its chart, nothing else.
    expect([...figure.querySelectorAll('[data-cle]')]).toEqual([
      cases[2],
      cases[2]!.querySelector('svg.fx-bougies'),
    ]);
    // One chart per cell, hidden from a screen reader, its column and row those of the cell.
    expect(
      cases.map((c) => {
        const g = c.querySelectorAll('svg.fx-bougies');
        return [
          g.length,
          g[0]!.getAttribute('aria-hidden'),
          g[0]!.getAttribute('data-rang'),
          g[0]!.getAttribute('data-colonne'),
        ];
      }),
    ).toEqual([
      [1, 'true', 'gain', 'dans'],
      [1, 'true', 'gain', 'hors'],
      [1, 'true', 'perte', 'dans'],
      [1, 'true', 'perte', 'hors'],
    ]);
    // The detached key is gone (each level is named at the end of its line).
    expect(figure.querySelector('.fx-schema-cle')).toBeNull();
    // No word drawn in an SVG, no figure, no percentage, no ratio.
    expect(container.querySelectorAll('text')).toHaveLength(0);
    expect(figure.textContent).not.toMatch(/\d|%|\bRR\b|ratio/i);
    cleanup();
    const petit = dessiner(GRILLE, 'petit').svg;
    expect(
      [...petit.querySelectorAll('[data-cellule]')].map((c) => [
        c.getAttribute('data-cellule'),
        c.hasAttribute('data-cle'),
      ]),
    ).toEqual(ORDRE_CASES.map((c) => [c, c === 'bonne-perte']));
  });

  it('module 2 : une fenetre de graphique, une zone, la cloche d alerte posee sur son niveau ; des bougies pleines, comme sur TradingView', () => {
    const id: ModuleId = 'parametres-tradingview';
    for (const taille of TAILLES) {
      const { svg } = dessiner(id, taille);
      expect(svg.querySelector('[data-forme="fenetre"]')).not.toBeNull();
      const zone = svg.querySelector('[data-forme="zone"]')!;
      const cloche = svg.querySelector('[data-forme="cloche"]')!;
      expect(cloche.hasAttribute('data-cle')).toBe(true);
      const y = /^translate\([\d.]+ ([\d.]+)\)$/.exec(cloche.getAttribute('transform') ?? '')?.[1];
      expect(Number(y)).toBe(Number(zone.getAttribute('y')));
      // Each candle is one group, its two wicks and its body, coloured as a whole by its direction (formation.css) ;
      // every body full, as on TradingView ; the direction is the one its open and close draw (a smaller y is higher).
      const bougies = [...svg.querySelectorAll('g[data-bougie]')];
      expect(bougies).toHaveLength(8);
      expect(new Set(bougies.map((b) => b.getAttribute('data-bougie')))).toEqual(
        new Set(['hausse', 'baisse']),
      );
      for (const b of bougies) {
        const meches = b.querySelectorAll('line');
        const corps = b.querySelectorAll('rect');
        expect(meches).toHaveLength(2);
        expect(corps).toHaveLength(1);
        expect(corps[0]!.hasAttribute('data-plein')).toBe(true);
        // the body first: its halo of the card must lie under the wicks.
        expect(b.firstElementChild?.tagName.toLowerCase()).toBe('rect');
      }
      // The first candle of the window falls (open 46, close 60 in units where a larger y is lower), the second rises.
      expect(bougies.slice(0, 2).map((b) => b.getAttribute('data-bougie'))).toEqual([
        'baisse',
        'hausse',
      ]);
      cleanup();
    }
    const { svg } = dessiner(id, 'grand');
    expect(phrase(svg)).toContain(texte(id, 'zone'));
    expect(phrase(svg.querySelector('[data-forme="cloche"]')!)).toBe(texte(id, 'alerte'));
  });

  it('module 3 : la courbe de l equity, la limite de perte du jour, l ecart restant marque en son bleu', () => {
    const id: ModuleId = 'prop-firms';
    for (const taille of TAILLES) {
      const { svg } = dessiner(id, taille);
      // The curve ends where its last segment ends.
      const [xFin, yFin] = (svg.querySelector('path[data-forme="solde"]')!.getAttribute('d') ?? '')
        .match(/-?\d+(?:\.\d+)?/g)!
        .slice(-2)
        .map(Number);
      const limite = svg.querySelector('[data-forme="limite"]')!;
      const ecart = svg.querySelector('[data-forme="ecart"]')!;
      expect(ecart.hasAttribute('data-cle')).toBe(true);
      const [yLimite] = nombres(limite, ['y1']);
      expect(nombres(ecart.querySelector('line')!, ['x1', 'y1', 'x2', 'y2'])).toEqual([
        xFin,
        yFin,
        xFin,
        yLimite,
      ]);
      expect(yFin!).toBeLessThan(yLimite!);
      // A smooth line, the round mark of the equity at its end.
      expect(svg.querySelector('[data-forme="solde"]')!.getAttribute('d')).toMatch(
        /^M[^L]*C[^L]*$/,
      );
      const repere = svg.querySelector('circle.fx-trait-repere[data-point="equity"]')!;
      expect(nombres(repere, ['cx', 'cy'])).toEqual([xFin, yFin]);
      cleanup();
    }
    const { svg } = dessiner(id, 'grand');
    expect(phrase(svg.querySelector('[data-forme="ecart"]')!)).toBe(texte(id, 'reste'));
    expect(phrase(svg)).toContain(texte(id, 'limite'));
    expect(phrase(svg)).toContain(texte(id, 'solde'));
  });

  it('ce qui reste se compte sur l equity, positions ouvertes comprises, jamais sur le solde seul (temoin : le mutant rougit)', () => {
    const id: ModuleId = 'prop-firms';
    const ditLEquity = (t: string) =>
      /\bequity\b/i.test(t) && t.includes('positions ouvertes comprises') && !/\bsolde\b/i.test(t);
    const etiquette = texte(id, 'solde');
    const legende = texte(id, 'legende');
    expect([ditLEquity(etiquette), ditLEquity(legende)]).toEqual([true, true]);
    // The mutation: « equity » put back to « solde ».
    expect([etiquette, legende].map((t) => ditLEquity(t.replace(/equity/g, 'solde')))).toEqual([
      false,
      false,
    ]);
    const { svg } = dessiner(id, 'grand');
    expect(ditLEquity(phrase(svg))).toBe(true);
    expect(ditLEquity(svg.closest('figure')!.textContent!)).toBe(true);
  });

  it('module 4 : trois scenes nommees ; le seul bleu est le rond ou il reconnait le contexte, jamais la suite du marche', () => {
    const { svg } = dessiner(CONTEXTES, 'grand');
    const scenes = [...svg.querySelectorAll('[data-forme="trace"]')];
    // Each name under its own scene, in HTML.
    const noms = ['continuite', 'retournement', 'accumulation'];
    expect(scenes.map((s) => s.querySelector('.fx-schema-contexte-nom')!.textContent)).toEqual(
      noms.map((m) => texte(CONTEXTES, m)),
    );
    expect(SCENES.map((s) => s.nom)).toEqual(noms);
    scenes.forEach((scene, i) => {
      const s = SCENES[i]!;
      const ligne = scene.querySelector('path[data-trait="principal"]')!;
      expect(ligne.getAttribute('d')).toMatch(/^M[^L]*C[^L]*$/);
      // The whole curve in one ink, to its end.
      expect(scene.querySelectorAll('path[data-forme="fin"], path.fx-trait-lueur')).toHaveLength(0);
      expect(ligne.closest('[data-lumiere], [data-cle]')).toBeNull();
      // His blue: a white round ringed in blue, on the curve and on the level it tests.
      const bleus = [...scene.querySelectorAll('[data-lumiere="bleu"] circle')];
      expect(bleus.map((b) => b.getAttribute('class'))).toEqual(['fx-trait-repere']);
      expect(nombres(bleus[0]!, ['cx', 'cy'])).toEqual([...s.repere]);
      expect(s.points.some(([x, y]) => x === s.repere[0] && y === s.repere[1])).toBe(true);
      expect(s.niveaux.map(([, , y]) => y)).toContain(s.repere[1]);
      // Its ground melts on its sides, and the scene fills its box.
      expect(scene.querySelector('path[data-forme="sol"]')!.getAttribute('mask')).toMatch(/^url/);
      const xs = s.points.map(([x]) => x);
      expect((Math.max(...xs) - Math.min(...xs)) / SCENE.largeur).toBeGreaterThan(0.9);
      expect(s.points.every(([, y]) => y >= 0 && y <= SCENE.hauteur)).toBe(true);
    });
    // The market breathes on after his round: never one straight stroke to the edge.
    for (const s of SCENES) {
      const suite = s.points.slice(s.points.findIndex(([x]) => x === s.repere[0]));
      const sens = suite.slice(1).map(([, y], i) => Math.sign(y - suite[i]![1]));
      expect([s.nom, sens.some((v, i) => i > 0 && v !== sens[i - 1])]).toEqual([s.nom, true]);
    }
    const ys = (nom: string) => SCENES.find((s) => s.nom === nom)!.points.map(([, y]) => y);
    // A high passed ; the last low broken ; four unequal round trips between two edges.
    const haut = ys('continuite');
    expect(haut[5] === haut[3] && haut[6]! < haut[3]!).toBe(true);
    const bas = ys('retournement');
    expect(bas[4] === bas[2] && bas[3]! < bas[1]! && bas[5]! > bas[2]!).toBe(true);
    const pas = ys('accumulation')
      .slice(1)
      .map((y, i) => y - ys('accumulation')[i]!);
    expect(pas.filter((v, i) => i > 0 && Math.sign(v) !== Math.sign(pas[i - 1]!))).toHaveLength(7);
    expect(new Set(pas.map(Math.abs)).size).toBeGreaterThanOrEqual(6);
    cleanup();
    const petit = dessiner(CONTEXTES, 'petit').svg;
    expect(petit.querySelectorAll('[data-forme="trace"] circle.fx-trait-repere')).toHaveLength(3);
  });

  it('module 4 : un nom se lit a 15 px, trois scenes cote a cote sur un ecran large, l une sous l autre au telephone', () => {
    const corps = (p: string) =>
      regles()
        .filter((r) => r.prelude === p)
        .map((r) => r.corps);
    expect(corps('[data-formation] .fx-schema-contexte-nom').join(' ')).toMatch(/font-size: 15px;/);
    const [telephone, large] = corps('[data-formation] .fx-schema-contextes');
    expect(telephone).not.toMatch(/grid-template-columns/);
    expect(large).toMatch(/grid-template-columns: repeat[(]3, minmax[(]0, 1fr[)][)];/);
    expect(corps("[data-formation] .fx-schema[data-schema='contextes']").join(' ')).toMatch(
      /max-width: none;/,
    );
  });

  it('module 5 : la cascade Daily puis H4, une zone dans l autre ; la barre entree, stop, objectif sans aucun chiffre', () => {
    const id: ModuleId = 'analyse-technique-et-gestion';
    for (const taille of TAILLES) {
      const { container, svg } = dessiner(id, taille);
      const BOITE = ['x', 'y', 'width', 'height'];
      const [dx, dy, dl, dh] = nombres(svg.querySelector('[data-forme="zone-daily"]')!, BOITE) as [
        number,
        number,
        number,
        number,
      ];
      const [hx, hy, hl, hh] = nombres(svg.querySelector('[data-forme="zone-h4"]')!, BOITE) as [
        number,
        number,
        number,
        number,
      ];
      expect([
        hx >= dx,
        hy >= dy,
        hx + hl <= dx + dl,
        hy + hh <= dy + dh,
        hl * hh < dl * dh,
      ]).toEqual([true, true, true, true, true]);
      // A band, never a button: each zone melts at both ends ; and the stop is clear of the zone it protects.
      for (const zone of ['zone-daily', 'zone-h4']) {
        const style = svg.querySelector(`[data-forme="${zone}"]`)!.getAttribute('style') ?? '';
        const nom = /#([^)"']+)/.exec(style)![1]!;
        const fondu = [...svg.querySelectorAll('linearGradient')].find((g) => g.id === nom)!;
        const arrets = [...fondu.children].map((s) => s.getAttribute('stop-opacity'));
        expect([zone, arrets[0], arrets.at(-1)]).toEqual([zone, '0', '0']);
      }
      // Nor a rectangle: above and below too, its edge is a blur.
      for (const zone of ['zone-daily', 'zone-h4']) {
        const flou = svg.querySelector(`[data-forme="${zone}"]`)!.getAttribute('filter') ?? '';
        const nom = /#([^)]+)\)/.exec(flou)?.[1];
        const filtre = [...svg.querySelectorAll('filter')].find((e) => e.id === nom);
        const force = Number(
          filtre?.querySelector('feGaussianBlur')?.getAttribute('stdDeviation') ?? 0,
        );
        expect([zone, force >= 3]).toEqual([zone, true]);
      }
      expect(BARRE_DU_MODULE_5.stop - (dy + dh)).toBeGreaterThanOrEqual(10);
      const barre = svg.querySelector('[data-partie="barre"]')!;
      expect(barre.textContent).not.toMatch(/\d/);
      // The only figure of the drawing is the name of the unit H4 (his course says « zones Daily puis H4 »).
      expect(container.textContent!.replaceAll('H4', '')).not.toMatch(/\d|%|\bRR\b|ratio/i);
      cleanup();
    }
    const { svg } = dessiner(id, 'grand');
    expect(phrase(svg.querySelector('[data-partie="barre"]')!)).toBe(
      ['objectif', 'entree', 'stop'].map((c) => texte(id, c)).join(' '),
    );
    expect(phrase(svg)).toContain(texte(id, 'zone-daily'));
    expect(phrase(svg)).toContain(texte(id, 'zone-h4'));
    // A long: the objective above the entry, the stop below ; the drawn distances never a round ratio (no 1:2, no 1:3).
    const { objectif, entree, stop } = BARRE_DU_MODULE_5;
    const point = (nom: string) => nombres(svg.querySelector(`[data-point="${nom}"]`)!, ['cy'])[0];
    expect([point('entree'), point('objectif')]).toEqual([entree, objectif]);
    const risque = svg.querySelector('rect[data-forme="risque"]')!;
    const [yr, hr] = nombres(risque, ['y', 'height']);
    expect([yr, yr! + hr!]).toEqual([entree, stop]);
    expect(objectif < entree && entree < stop).toBe(true);
    const rapport = (entree - objectif) / (stop - entree);
    // What he aims at is worth at least twice what he risks.
    expect(rapport).toBeGreaterThanOrEqual(2);
    expect(Math.abs(rapport * 2 - Math.round(rapport * 2))).toBeGreaterThan(0.3);
  });

  it('module 5 : il tient trois niveaux, jamais le chemin ; la suite est d encre, et s efface', () => {
    const { svg } = dessiner('analyse-technique-et-gestion', 'grand');
    const { objectif, entree, stop } = BARRE_DU_MODULE_5;
    const barre = svg.querySelector('[data-partie="barre"]')!;
    const bleu = barre.querySelector('[data-lumiere="bleu"]')!;
    expect([...bleu.querySelectorAll('line')].map((l) => nombres(l, ['y1', 'y2']))).toEqual(
      [objectif, entree, stop].map((y) => [y, y]),
    );
    // Three rounds of one kind, what he has decided ; and nothing blue that moves.
    expect([...bleu.querySelectorAll('circle')].map((p) => p.getAttribute('class'))).toEqual([
      'fx-trait-point',
      'fx-trait-point',
      'fx-trait-point',
    ]);
    expect(svg.querySelectorAll('[data-lumiere="bleu"] path')).toHaveLength(0);
    expect(svg.querySelectorAll('.fx-trait-halo, .fx-trait-lueur')).toHaveLength(0);
    const suite = barre.querySelector('path[data-forme="suite"]')!;
    const nom = /#([^)"']+)/.exec(suite.getAttribute('style') ?? '')![1]!;
    const encre = [...svg.querySelectorAll('linearGradient')].find((g) => g.id === nom)!;
    expect([...encre.children].at(-1)!.getAttribute('stop-opacity')).toBe('0');
    // It reaches neither the objective nor the stop, and comes back on the way.
    const ys = SUITE_DU_MODULE_5.map(([, y]) => y);
    expect(ys[0]).toBe(entree);
    expect(Math.min(...ys)).toBeGreaterThan(objectif + (entree - objectif) / 3);
    expect(Math.max(...ys)).toBeLessThan(stop);
    const sens = ys.slice(1).map((y, k) => Math.sign(y - ys[k]!));
    expect(new Set(sens).size).toBe(2);
  });

  it('module 5 : la zone H4 garde la force que le dessin lui donne : la feuille ne l eteint pas', () => {
    const pleine = regles().filter((r) =>
      r.prelude.replace(/\s+/g, ' ').endsWith('.fx-schema-dessin [data-cle] > rect[data-surface]'),
    );
    expect(pleine.map((r) => /fill-opacity: 1;/.test(r.corps))).toEqual([true]);
  });
});
