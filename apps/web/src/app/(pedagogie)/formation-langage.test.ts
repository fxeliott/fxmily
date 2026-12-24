/**
 * Guards of the formation's visual language (rebuilt from zero),
 * measured on the file:
 * - Contrast (WCAG 2.2, 1.4.3 text 4.5:1 and 1.4.11 non-text 3:1) of every declared pair, in dark, light and both
 *   increased-contrast variants.
 * - Colour tokens are declared in the marked blocks only, the same set in both themes.
 * - Reduced transparency makes the light layers solid ; the content has no glass at all (glass belongs to the
 *   navigation of the app shell: HIG Materials, "Don't use Liquid Glass in the content layer").
 * - One light, top right: every shadow falls to the bottom left, every edge highlight sits on the top and right.
 * - Motion: content moves at most 400 ms and never overshoots ; only the marked edges of the path (first visit, the
 *   travelling plate) may take Apple's edge spring, at most 800 ms and 5 % of overshoot ; no infinite loop. A time
 *   written in a math function is read by what it can play, `min(..., <time>)`, or refused.
 * - Scope: every rule lives under [data-formation], or is one of the view-transition rules named by their text.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { MOMENTS_ILLUSTRATION } from '@/lib/pedagogie/media-cles';

const CSS = readFileSync(path.join(import.meta.dirname, 'formation.css'), 'utf8');
const SANS_COMMENTAIRES = CSS.replace(/\/\*[\s\S]*?\*\//g, '');

type Jetons = Record<string, string>;
type Rgba = readonly [number, number, number, number];

const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The text between the markers of a block, comments removed. */
function contenu(nom: string): string {
  const m = CSS.match(new RegExp(`/\\* ${nom} debut \\*/([\\s\\S]*?)/\\* ${nom} fin \\*/`));
  if (!m) throw new Error(`bloc ${nom} absent de formation.css`);
  return m[1]!.replace(/\/\*[\s\S]*?\*\//g, '');
}

function bloc(nom: string): Jetons {
  const jetons: Jetons = {};
  for (const [, cle, valeur] of contenu(nom).matchAll(/(--fx-[a-z0-9-]+)\s*:\s*([^;]+);/g))
    jetons[cle!] = valeur!.trim().replace(/\s+/g, ' ');
  return jetons;
}

/** Every marked block of tokens: the only places where a colour token may be declared. */
const BLOCS = [
  'JETONS-SOMBRE',
  'JETONS-CLAIR',
  'JETONS-SOMBRE-PLUS',
  'JETONS-CLAIR-PLUS',
  'JETONS-SOMBRE-OPAQUE',
  'JETONS-CLAIR-OPAQUE',
  'JETONS-SOMBRE-PLUS-OPAQUE',
  'JETONS-CLAIR-PLUS-OPAQUE',
  'JETONS-PAPIER',
];

function couleur(v: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const n = Number.parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/.exec(v);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), Number(rgba[4])];
  throw new Error(`couleur illisible : ${v}`);
}

function lire(j: Jetons, nom: string): Rgba {
  const v = j[`--fx-${nom}`];
  if (v === undefined) throw new Error(`jeton --fx-${nom} absent`);
  const c = couleur(v);
  if (c[3] !== 1) throw new Error(`--fx-${nom} translucide : une paire jugee doit etre opaque`);
  return c;
}

function luminance([r, g, b]: Rgba): number {
  const lin = (x: number) => {
    const s = x / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contraste(a: Rgba, b: Rgba): number {
  const [haut, bas] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (haut! + 0.05) / (bas! + 0.05);
}

/**
 * [front, back, minimum], as the screens draw them. Text 4.5: titles and body on the floor and on both matters ;
 * the blue as text ("Tu es ici", "Ouverte", "Faite") on the floor and the matter only (never on the raised matter) ;
 * the label of the filled control. Non-text 3: markers, bars, icons (t3), lines and markers in blue, the focus ring.
 */
const PAIRES: ReadonlyArray<readonly [string, string, number]> = [
  ...['sol', 'matiere', 'matiere-2'].map((f) => ['t1', f, 4.5] as const),
  ...['sol', 'matiere', 'matiere-2'].map((f) => ['t2', f, 4.5] as const),
  ...['sol', 'matiere'].map((f) => ['bleu', f, 4.5] as const),
  ['sur-remplir', 'remplir', 4.5],
  ['sur-remplir', 'remplir-presse', 4.5],
  // V4-A7: t3 marks an icon on every surface, the raised matter and a card included (2.75:1 there in the dark before).
  ...['sol', 'matiere', 'matiere-2', 'carte-fond'].map((f) => ['t3', f, 3] as const),
  // The route and the lines of the steps, drawn in the trace (visuel p8 §5, S2-7), and the edge of a field (V4-A7,
  // 1.4.11), which sits between the raised matter of the field and its card: non-text, 3:1.
  ...['sol', 'matiere', 'matiere-2', 'carte-fond'].map((f) => ['trace', f, 3] as const),
  ...['sol', 'matiere'].map((f) => ['anneau', f, 3] as const),
  ['remplir', 'sol', 3],
  // The cards of the drawn light: text and his blue on the ground of a card, 4.5:1.
  ...['t1', 't2', 'bleu', 'bleu-texte'].map((t) => [t, 'carte-fond', 4.5] as const),
  // The candles of the market in the colours of TradingView (product decision): non-text, 3:1, on every surface
  // a drawing can sit on. Never as text: in the light theme neither reaches 4.5:1.
  ...['hausse', 'baisse'].flatMap((t) =>
    ['sol', 'matiere', 'matiere-2', 'carte-fond'].map((f) => [t, f, 3] as const),
  ),
];

const SOMBRE = bloc('JETONS-SOMBRE');
const CLAIR = bloc('JETONS-CLAIR');
const THEMES: Record<string, Jetons> = {
  sombre: SOMBRE,
  clair: CLAIR,
  'sombre, contraste accru': { ...SOMBRE, ...bloc('JETONS-SOMBRE-PLUS') },
  'clair, contraste accru': { ...CLAIR, ...bloc('JETONS-CLAIR-PLUS') },
};

describe('formation.css, contraste', () => {
  for (const [theme, jetons] of Object.entries(THEMES)) {
    it(`chaque paire declaree tient son seuil (${theme})`, () => {
      const sous = PAIRES.flatMap(([avant, fond, min]) => {
        const r = contraste(lire(jetons, avant), lire(jetons, fond));
        return r >= min ? [] : [`${avant} sur ${fond} : ${r.toFixed(2)} < ${min}`];
      });
      expect(sous).toEqual([]);
    });
  }

  it('les deux themes declarent les memes jetons de couleur', () => {
    expect(Object.keys(CLAIR).sort()).toEqual(Object.keys(SOMBRE).sort());
  });

  it('aucun jeton de couleur declare hors des blocs marques', () => {
    const dansLesBlocs = BLOCS.map(contenu).join('\n');
    const compte = (texte: string, jeton: string) =>
      texte.split(new RegExp(`(?<![\\w-])${echapper(jeton)}\\s*:`)).length - 1;
    const hors = Object.keys(SOMBRE).flatMap((jeton) => {
      const total = compte(SANS_COMMENTAIRES, jeton);
      const dedans = compte(dansLesBlocs, jeton);
      return total === dedans ? [] : [`${jeton} : ${total} declarations, ${dedans} dans les blocs`];
    });
    expect(Object.keys(SOMBRE).length).toBeGreaterThan(15);
    expect(hors).toEqual([]);
  });
});

describe('formation.css, matieres', () => {
  it('aucun verre dans le contenu de la formation', () => {
    expect(SANS_COMMENTAIRES).not.toMatch(/backdrop-filter/);
  });

  it('transparence reduite : filets et traces deviennent pleins dans les deux themes', () => {
    for (const nom of ['JETONS-SOMBRE-OPAQUE', 'JETONS-CLAIR-OPAQUE']) {
      const j = bloc(nom);
      for (const t of ['--fx-filet', '--fx-trace'])
        expect([nom, t, couleur(j[t]!)[3]]).toEqual([nom, t, 1]);
    }
    expect(SANS_COMMENTAIRES).toMatch(
      /@media \(prefers-reduced-transparency: reduce\)[\s\S]*?\.fx-plaque::after \{\s*display: none;/,
    );
  });
});

/** Commas at depth 0 only: `rgba(0, 0, 0, 0.5)` stays in one piece. */
function auPremierNiveau(texte: string): string[] {
  const out: string[] = [];
  let profondeur = 0;
  let courant = '';
  for (const ch of texte) {
    if (ch === '(') profondeur++;
    if (ch === ')') profondeur--;
    if (ch === ',' && profondeur === 0) {
      out.push(courant.trim());
      courant = '';
    } else courant += ch;
  }
  out.push(courant.trim());
  return out.filter(Boolean);
}

describe('formation.css, une seule lumiere en haut a droite', () => {
  it('chaque ombre tombe en bas a gauche, chaque arete brille en haut et a droite', () => {
    const valeurs = [
      ...[...SANS_COMMENTAIRES.matchAll(/box-shadow:\s*([^;]+);/g)].map((m) => m[1]!),
      ...BLOCS.flatMap((b) =>
        Object.entries(bloc(b))
          .filter(([k]) => /^--fx-(elev-|carte-ombre$|vignette-anneau$)/.test(k))
          .map(([, v]) => v),
      ),
    ];
    const ombres = valeurs
      .flatMap(auPremierNiveau)
      .filter((o) => !/^var\(/.test(o) && o !== 'none');
    expect(ombres.length).toBeGreaterThan(10);
    const fautives = ombres.filter((o) => {
      const [x, y] = o
        .replace(/^inset\s+/, '')
        .split(/\s+/)
        .slice(0, 2)
        .map((v) => Number.parseFloat(v));
      return !(x! <= 0 && y! >= 0);
    });
    expect(fautives).toEqual([]);
    // An edge that catches the light is light: an inset line with an offset is white or an --fx-arete token, never a
    // dark hairline (review RV-7: `inset -1px 1px 0 var(--fx-filet)` drew a DARK top-right edge in the light theme).
    const aretesSombres = ombres.filter((o) => {
      if (!o.startsWith('inset')) return false;
      const [x, y] = o
        .replace(/^inset\s+/, '')
        .split(/\s+/)
        .slice(0, 2)
        .map((v) => Number.parseFloat(v));
      if (x === 0 && y === 0) return false;
      return !/var\(--fx-arete(-faible)?\)|rgba\(255, 255, 255, [\d.]+\)/.test(o);
    });
    expect(aretesSombres).toEqual([]);
    // And a token named for the lit edge is light in every block, so the name cannot carry a dark value.
    for (const nom of BLOCS)
      for (const [k, v] of Object.entries(bloc(nom)).filter(([k]) => k.startsWith('--fx-arete')))
        expect([nom, k, /^rgba\(255, 255, 255, [\d.]+\)$/.test(v)]).toEqual([nom, k, true]);
  });
});

/** The text of the marked edges of the path (first visit, travelling plate), and the rest. */
const BORDS = /\/\* [^*]*BORDS debut \*\/([\s\S]*?)\/\* BORDS fin \*\//.exec(CSS)?.[1] ?? '';
const HORS_BORDS = CSS.replace(BORDS, '').replace(/\/\*[\s\S]*?\*\//g, '');
/**
 * The one math function of time the edges hold: the cascade of the pile, which formation-entree.test.ts evaluates at
 * the largest number of cards, delay and duration together (800 ms at most). Read here by its exact text ; any
 * other function of time, in the edges as elsewhere, is read by its bound or refused.
 */
const CASCADE_DE_LA_PILE = 'calc(40ms + (var(--fx-rangs, 3) - var(--fx-rang)) * 70ms)';

/**
 * The marked sequences of a schema (D7, motion that explains): their delays order the steps, 2000 ms at most, and
 * each step still lasts 400 ms at most. Outside them, every time value stays at 400 ms.
 */
const SEQUENCES = [
  ...CSS.matchAll(/\/\* SEQUENCES debut \*\/([\s\S]*?)\/\* SEQUENCES fin \*\//g),
].map((m) => m[1]!);
const HORS_BORDS_ET_SEQUENCES = SEQUENCES.reduce(
  (t, s) => t.replace(s, ''),
  CSS.replace(BORDS, ''),
).replace(/\/\*[\s\S]*?\*\//g, '');

type TempsLu = { brut: string; ms: number };

/**
 * The math functions of a text that hold a time (calc, min, max, clamp), each replaced by a mark in its place, so a
 * shorthand keeps its order, duration then delay (`calc(400ms + var(--i, 0) * 70ms)` was read
 * 400 and 70, never the 610 a schema played).
 */
function fonctionsDeTemps(texte: string): { marque: string; fonctions: string[] } {
  const fonctions: string[] = [];
  const debut = /(?<![\w-])(?:calc|min|max|clamp)\(/g;
  let marque = '';
  let i = 0;
  for (let m = debut.exec(texte); m; m = debut.exec(texte)) {
    let j = m.index + m[0].length;
    for (let profondeur = 1; j < texte.length && profondeur > 0; j++) {
      if (texte[j] === '(') profondeur++;
      else if (texte[j] === ')') profondeur--;
    }
    const brut = texte.slice(m.index, j);
    if (/\d(?:ms|s)\b/.test(brut)) {
      marque += `${texte.slice(i, m.index)}@temps${fonctions.length}@`;
      fonctions.push(brut);
    } else marque += texte.slice(i, j);
    i = j;
    debut.lastIndex = j;
  }
  return { marque: marque + texte.slice(i), fonctions };
}

/**
 * What a math function of time can play at most: `min(..., <literal time>)` never plays more than that literal,
 * whatever the page sets in its variables. Any other form (a calc, a max, a clamp, an unbounded var) is unreadable:
 * Infinity, so every bound refuses it, its text in the message.
 */
function borneDe(fonction: string): number {
  const corps = /^min\(([\s\S]*)\)$/.exec(fonction)?.[1];
  if (corps === undefined) return Number.POSITIVE_INFINITY;
  const args = auPremierNiveau(corps);
  const t = /^(\d*\.?\d+)(ms|s)$/.exec(args[args.length - 1] ?? '');
  return t ? Number(t[1]) * (t[2] === 's' ? 1000 : 1) : Number.POSITIVE_INFINITY;
}

/**
 * The motion tokens of the first [data-formation] block (durations and the stagger), each read as its value: a
 * declaration that reads a token is judged on what it plays ; the declarations of the tokens are not motion.
 */
const JETONS_DE_TEMPS: Readonly<Record<string, string>> = Object.fromEntries(
  [
    ...(/\[data-formation\] \{([^}]*)\}/.exec(SANS_COMMENTAIRES)?.[1] ?? '').matchAll(
      /(--fx-(?:d-[a-z]+|echelon))\s*:\s*([^;]+);/g,
    ),
  ].map(([, k, v]) => [k!, v!.trim()]),
);
const resoudreTemps = (texte: string) =>
  texte
    .replace(/--fx-(?:d-[a-z]+|echelon)\s*:[^;]*;/g, '')
    .replace(
      /var\((--fx-(?:d-[a-z]+|echelon))\)/g,
      (brut, k: string) => JETONS_DE_TEMPS[k] ?? brut,
    );

/** Each time value of a text, in its order: a literal, or a math function read by its bound. */
const durees = (texte: string): TempsLu[] => {
  const { marque, fonctions } = fonctionsDeTemps(
    resoudreTemps(texte.replace(/\/\*[\s\S]*?\*\//g, '')),
  );
  return [...marque.matchAll(/@temps(\d+)@|(?<![\w.-])(\d*\.?\d+)(ms|s)\b/g)].map(
    ([brut, k, n, unite]) => {
      if (k === undefined) return { brut, ms: Number(n) * (unite === 's' ? 1000 : 1) };
      const fonction = fonctions[Number(k)]!;
      return { brut: fonction, ms: borneDe(fonction) };
    },
  );
};

/** Custom properties declared in this sheet: their values are swept by the reading above. */
const DECLAREES = new Set([...SANS_COMMENTAIRES.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));
/**
 * The custom properties a motion declaration reads outside a math function of time, never declared in this sheet: a
 * time set by the page as a whole value (`animation-delay: var(--d)`) that no reading here can see.
 */
const variablesInconnues = (texte: string) =>
  [
    ...texte
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .matchAll(/(?:^|[;{\s])(?:animation|transition)(?:-delay|-duration)?\s*:([^;{}]*)/g),
  ].flatMap(([, valeur]) =>
    [...fonctionsDeTemps(valeur!).marque.matchAll(/var\((--[\w-]+)/g)]
      .map((m) => m[1]!)
      .filter((v) => !DECLAREES.has(v)),
  );
const courbesLineaires = (texte: string) =>
  [...texte.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/linear\(([^)]+)\)/g)].map(([, a]) =>
    a!.split(',').map((v) => Number(v.trim())),
  );

/**
 * Each time value of a text, read as a duration or a delay: a longhand says which, a shorthand layer gives its
 * duration, then its delay.
 */
const tempsDe = (texte: string) => {
  const lus: { durees: TempsLu[]; delais: TempsLu[] } = { durees: [], delais: [] };
  for (const [, corps] of texte.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\{([^{}]*)\}/g))
    for (const declaration of corps!.split(';')) {
      const d = /^\s*([a-z-]+)\s*:\s*([\s\S]*?)\s*$/.exec(declaration);
      if (!d) continue;
      const propriete = d[1]!;
      const valeur = d[2]!;
      if (/^(animation|transition)-delay$/.test(propriete)) lus.delais.push(...durees(valeur));
      else if (/^(animation|transition)-duration$/.test(propriete))
        lus.durees.push(...durees(valeur));
      else if (/^(animation|transition)$/.test(propriete))
        for (const couche of auPremierNiveau(valeur)) {
          const [duree, delai] = durees(couche);
          if (duree) lus.durees.push(duree);
          if (delai) lus.delais.push(delai);
        }
    }
  return lus;
};

describe('formation.css, mouvement', () => {
  it('le contenu bouge en 400 ms au plus ; les bords marques, en 800 ms au plus', () => {
    expect(BORDS).not.toBe('');
    const contenuD = durees(HORS_BORDS_ET_SEQUENCES);
    expect(contenuD.length).toBeGreaterThan(3);
    expect(contenuD.filter((d) => d.ms > 400).map((d) => d.brut)).toEqual([]);
    const bordsD = durees(BORDS).filter((d) => d.brut !== CASCADE_DE_LA_PILE);
    expect(bordsD.length).toBeGreaterThan(0);
    expect(bordsD.filter((d) => d.ms > 800).map((d) => d.brut)).toEqual([]);
  });

  it('les sequences marquees d un schema : chaque pas en 400 ms au plus, chaque delai en 2000 ms au plus, l etat final en mouvement reduit', () => {
    expect(SEQUENCES.length).toBeGreaterThan(0);
    const texte = SEQUENCES.join('\n');
    const lus = tempsDe(texte);
    expect(lus.durees.length).toBeGreaterThan(0);
    expect(lus.delais.length).toBeGreaterThan(0);
    // Every time value of a sequence is read as a duration or a delay: none escapes both bounds.
    expect(lus.durees.length + lus.delais.length).toBe(durees(texte).length);
    expect(lus.durees.filter((d) => d.ms > 400).map((d) => d.brut)).toEqual([]);
    expect(lus.delais.filter((d) => d.ms > 2000).map((d) => d.brut)).toEqual([]);
    // No infinite loop anywhere (the test below reads the whole sheet) ; under reduced motion every animation is
    // removed and every transition delay is zero, so a sequence shows its final state at once.
    const reduit =
      /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(SANS_COMMENTAIRES)?.[1] ??
      '';
    expect(corpsRegle(reduit, '[data-formation] *')).toMatch(
      /animation: none !important;[\s\S]*transition-delay: 0s !important;/,
    );
    // Witnesses of the reading: a shorthand gives its duration then its delay, a longhand says which it is.
    expect(tempsDe('a { animation: x 500ms linear 700ms backwards; }')).toEqual({
      durees: [{ brut: '500ms', ms: 500 }],
      delais: [{ brut: '700ms', ms: 700 }],
    });
    expect(tempsDe('a { animation-duration: 300ms; transition-delay: 1.2s; }')).toEqual({
      durees: [{ brut: '300ms', ms: 300 }],
      delais: [{ brut: '1.2s', ms: 1200 }],
    });
  });

  it('une valeur de temps calculee se lit par ce qu elle peut jouer : bornee par min(), sinon refusee', () => {
    // A schema played 610 ms through `calc(400ms + var(--i) * 70ms)` while the reading saw 400 and 70. A math function
    // that holds a time is read whole: only `min(..., <literal time>)` bounds it (the browser never plays more, whatever
    // the page sets) ; any other form reads as Infinity and every bound above refuses it, in the content, in a
    // sequence and in the edges alike.
    expect(durees('a { animation-delay: calc(400ms + var(--i, 0) * 70ms); }')).toEqual([
      { brut: 'calc(400ms + var(--i, 0) * 70ms)', ms: Number.POSITIVE_INFINITY },
    ]);
    expect(durees('a { transition: opacity calc(100ms * 9) linear; }').map((d) => d.ms)).toEqual([
      Number.POSITIVE_INFINITY,
    ]);
    expect(durees('a { animation-delay: max(var(--t), 100ms); }').map((d) => d.ms)).toEqual([
      Number.POSITIVE_INFINITY,
    ]);
    expect(
      durees('a { animation: x 300ms ease min(calc(400ms + var(--i, 0) * 70ms), 610ms); }').map(
        (d) => d.ms,
      ),
    ).toEqual([300, 610]);
    expect(tempsDe('a { transition: opacity 300ms ease min(calc(var(--t) * 1ms), 2s); }')).toEqual({
      durees: [{ brut: '300ms', ms: 300 }],
      delais: [{ brut: 'min(calc(var(--t) * 1ms), 2s)', ms: 2000 }],
    });
    // The edges keep one function of time, the cascade of the pile, judged by its exact text in formation-entree.test.ts
    // at the largest number of cards (K8-53) ; any other one there is unreadable here and refused.
    expect(
      durees(BORDS)
        .filter((d) => d.ms === Number.POSITIVE_INFINITY)
        .map((d) => d.brut),
    ).toEqual([CASCADE_DE_LA_PILE]);
    // A time can also come from the page as a whole value: every custom property a motion declaration reads, outside
    // a math function of time, is declared in this sheet, where the reading above sweeps its value.
    expect(variablesInconnues('a { animation-delay: var(--d-inconnu); }')).toEqual(['--d-inconnu']);
    expect(
      variablesInconnues(
        'a { transition: opacity 300ms var(--fx-reponse) min(calc(var(--t) * 1ms), 2s); }',
      ),
    ).toEqual([]);
    expect(variablesInconnues(SANS_COMMENTAIRES)).toEqual([]);
    // A token is read by its value: the voyage plays 625 ms, so the content bound refuses it outside the edges.
    expect(Object.keys(JETONS_DE_TEMPS).length).toBeGreaterThan(5);
    expect(durees('a { transition: opacity var(--fx-d-voyage) ease; }')).toEqual([
      { brut: '625ms', ms: 625 },
    ]);
  });

  it('les ressorts du contenu ne rebondissent jamais ; ceux des bords, de 5 % au plus', () => {
    const contenuC = courbesLineaires(HORS_BORDS);
    const bordsC = courbesLineaires(BORDS);
    expect(contenuC.length).toBeGreaterThan(0);
    expect(bordsC.length).toBeGreaterThan(0);
    for (const c of [...contenuC, ...bordsC]) {
      expect(c[0]).toBe(0);
      expect(c[c.length - 1]).toBe(1);
      expect(c.every(Number.isFinite)).toBe(true);
    }
    expect(contenuC.filter((c) => Math.max(...c) > 1)).toEqual([]);
    expect(bordsC.filter((c) => Math.max(...c) > 1.05)).toEqual([]);
  });

  it('aucune boucle infinie, aucune courbe de Bezier qui deborde', () => {
    expect(SANS_COMMENTAIRES).not.toMatch(/\binfinite\b/);
    const courbes = [...SANS_COMMENTAIRES.matchAll(/cubic-bezier\(([^)]+)\)/g)].map(([, a]) =>
      a!.split(',').map(Number),
    );
    expect(
      courbes.filter((c) =>
        c.some((v, i) => Number.isNaN(v) || ((i === 1 || i === 3) && (v < 0 || v > 1))),
      ),
    ).toEqual([]);
  });
});

/** The body of the first rule whose selector list contains `sel`, inside the text given. */
const corpsRegle = (texte: string, sel: string) =>
  new RegExp(`${echapper(sel)}[^{]*\\{([^}]*)\\}`).exec(texte)?.[1] ?? '';

describe('formation.css, surfaces et cibles', () => {
  const SURFACES = ['.fx-plaque', '.fx-btn', '.fx-station-vignette', '.fx-etape', '.fx-risque'];
  it('couleurs forcees et contraste accru : chaque surface garde un contour', () => {
    const force =
      /@media \(forced-colors: active\) \{([\s\S]*?)\n\}/.exec(SANS_COMMENTAIRES)?.[1] ?? '';
    const accru =
      /@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/.exec(SANS_COMMENTAIRES)?.[1] ?? '';
    for (const [nom, bloc, propriete] of [
      ['couleurs forcees', force, /border:\s*1px solid CanvasText/],
      ['contraste accru', accru, /outline:\s*1px solid var\(--fx-filet\)/],
    ] as const) {
      const regle = /\[data-formation\] :is\(([^)]*)\) \{([^}]*)\}/.exec(bloc);
      expect([nom, regle !== null]).toEqual([nom, true]);
      expect([nom, SURFACES.filter((s) => !regle![1]!.includes(s))]).toEqual([nom, []]);
      expect([nom, propriete.test(regle![2]!)]).toEqual([nom, true]);
    }
  });

  it('le bouton principal fait 44 px de haut au moins (52 ecrits)', () => {
    const h = Number(
      /min-height:\s*(\d+)px/.exec(corpsRegle(SANS_COMMENTAIRES, '[data-formation] .fx-btn'))?.[1],
    );
    expect(h).toBeGreaterThanOrEqual(44);
  });
});

describe('formation.css, preferences de l appareil', () => {
  it('mouvement reduit : aucune animation, seules opacite et couleur, 150 ms au plus', () => {
    const m = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(SANS_COMMENTAIRES);
    expect(m).not.toBeNull();
    const corps = m![1]!;
    expect(corps).toMatch(/\[data-formation\] \*,[\s\S]*?animation: none !important;/);
    expect(corps).toMatch(
      /transition-property: opacity, color, background-color, border-color, outline-color !important;/,
    );
    expect(corps).toMatch(/transition-duration: var\(--fx-d-sortie\) !important;/);
    expect(JETONS_DE_TEMPS['--fx-d-sortie']).toBe('150ms');
    // The group never moves ; old and new keep a fade, short (S3-5, W4: `animation: none` on them removed the fade
    // too, and an `animation: none` group resets the duration they inherit, so theirs is written).
    expect(corpsRegle(corps, '::view-transition-group(*)')).toMatch(/animation: none !important;/);
    const fondu = corpsRegle(corps, '::view-transition-old(*)');
    expect(corpsRegle(corps, '::view-transition-new(*)')).toBe(fondu);
    expect(fondu).not.toMatch(/animation(-name)?:\s*none/);
    expect(fondu).toMatch(/animation-duration: var\(--fx-d-sortie\) !important;/);
  });
});

/**
 * The pile of the entry (visuel p8 §3.1, research W4 §1): the back cards recede toward the one light, top right,
 * by a fixed step per rank, darkened by a layer, never blurred (blur stays on the glass of the navigation), and
 * only the front card throws a shadow.
 */
describe('formation.css, la pile de l entree', () => {
  it('chaque carte arriere recule vers la lumiere : origine en haut a droite, un pas vers le haut et la droite par rang, plus petite, un calque de 7 % par rang, ni arete ni ombre', () => {
    const arriere = corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-pile-plaque');
    expect(arriere).toMatch(/transform-origin: 100% 0;/);
    expect(arriere).toMatch(
      /transform: translate\(calc\(var\(--fx-rang\) \* var\(--fx-pile-droite\)\), calc\(var\(--fx-rang\) \* -1 \* var\(--fx-pile-haut\)\)\) scale\(calc\(1 - var\(--fx-rang\) \* var\(--fx-pile-echelle\)\)\);/,
    );
    expect(arriere).not.toMatch(/box-shadow|filter/);
    expect(corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-pile-plaque::after')).toMatch(
      /opacity: calc\(var\(--fx-rang\) \* 0\.07\);/,
    );
    // A cover has no frame, so it has no lit edge either.
    expect(corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-pile-plaque::before')).toBe('');
    expect(SANS_COMMENTAIRES).not.toMatch(/blur\(/);
  });

  it('la pile se lit d un coup d oeil : aucun vide mort au-dessus, des cartes qui depassent nettement, aucun halo derriere une image sans cadre', () => {
    const pile = corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-pile');
    // Its height is its content: the front plate and the rise of the ranks behind it, their number set by the server
    // (visuel p9, A1-9 ; the cap of three is guarded in formation-entree.test.ts).
    expect(pile).not.toMatch(/(^|[;\s])height:/);
    expect(pile).toMatch(/padding: calc\(var\(--fx-rangs, 3\) \* var\(--fx-pile-haut\)\) 0 0;/);
    // A rank rises 24 px at least on the phone (the farthest card stands 96 px above the front one at least), and
    // steps right without passing the 16 px margin ; from 640 px, without passing the page's 24 px margin.
    const haut = /--fx-pile-haut: clamp\((\d+)px, [\d.]+vw, (\d+)px\);/.exec(pile);
    expect(Number(haut?.[1])).toBeGreaterThanOrEqual(24);
    const droite = (corps: string) => Number(/--fx-pile-droite: (\d+)px;/.exec(corps)?.[1]);
    expect(droite(pile)).toBeGreaterThan(0);
    expect(4 * droite(pile)).toBeLessThanOrEqual(16);
    const large = corpsExact(
      SANS_COMMENTAIRES,
      '[data-formation] .fx-pile',
      '@media (min-width: 640px)',
    );
    expect(4 * droite(large)).toBeLessThanOrEqual(24);
    expect(large).not.toMatch(/(^|[;\s])height:/);
    // Behind a cover without a frame, the white halo showed as a grey corner.
    expect(corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-pile::before')).toBe('');
  });

  it('l element qui voyage, plaque de devant ou affiche, ne porte ni transformation ni animation (W1 §1)', () => {
    const regles = [...SANS_COMMENTAIRES.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, p]) =>
      /\.fx-(plaque|pile-devant|affiche)(?![\w-])/.test(p!),
    );
    expect(regles.length).toBeGreaterThan(4);
    const bougent = regles.filter(([, , corps]) =>
      /(^|[;\s])(transform|translate|scale|rotate|animation)\s*:/.test(corps!),
    );
    expect(bougent.map(([, p]) => p!.trim())).toEqual([]);
  });
});

/**
 * The block of the app shell lives in globals.css (loaded on every page, this sheet is not): a second place for
 * colours. One source all the same: every hex colour of its section is a colour of this system (the tokens of both
 * themes), or the stage behind a plate while it loads.
 * A16 (product decision: the classic bar): the formation's tab is one of five entries of one
 * make, dressed by the bar's own section of globals.css (components/nav/barre-du-bas.test.ts). The blue round and its
 * colours are gone ; the section this test reads starts at the block's first rule and holds the block alone.
 */
describe('formation.css, une seule source de couleurs', () => {
  it('le bloc de la coque n emploie que les couleurs du systeme', () => {
    const globals = readFileSync(
      path.join(import.meta.dirname, '..', 'globals.css'),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//g, '');
    const debut = globals.indexOf("[data-slot='formation-bloc'] {");
    expect(debut).toBeGreaterThan(-1);
    const section = globals.slice(debut);
    expect(section.length).toBeGreaterThan(500);
    const permises = new Set(
      [...Object.values(SOMBRE), ...Object.values(CLAIR), '#05070b'].map((v) => v.toLowerCase()),
    );
    const couleurs = [...section.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase());
    expect(couleurs.length).toBeGreaterThan(3);
    expect([...new Set(couleurs)].filter((c) => !permises.has(c))).toEqual([]);
    // Role by role, not only membership (review RV-8).
    // A16 b and c (the chosen mock-up). The block has no filet of 3 px and no tint at rest any more:
    // « you are here » is the tint of a current line of the Menu (`--m-ici`). What is held now: that tint is the app's
    // filled blue at 12 % in the light theme and the Menu's own accent at 24 % in the dark one, and the Menu's accent
    // is the bar's in each theme (one blue through the shell) ; a blue changed in one place makes this red.
    const bloc = /\[data-slot='formation-bloc'\] \{([^}]*)\}/.exec(section)?.[1] ?? '';
    expect(bloc).not.toBe('');
    expect(bloc).not.toMatch(/border-left|background/);
    expect(section).toMatch(
      /\[data-slot='formation-bloc'\]\[aria-current='page'\] \{\s*background: var\(--m-ici\);\s*\}/,
    );
    const rvb = (h: string) =>
      [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)).join(', ');
    const jetonsDe = (regle: RegExp) => {
      const corps = regle.exec(globals)?.[1] ?? '';
      return (nom: string) => new RegExp(`${nom}: ([^;]+);`).exec(corps)?.[1] ?? 'absent';
    };
    const menu = {
      sombre: jetonsDe(
        /(?<!\.light )\[data-slot='app-menu'\],\s*\[data-slot='app-sidebar'\] \{([^}]*)\}/,
      ),
      clair: jetonsDe(
        /\.light \[data-slot='app-menu'\],\s*\.light \[data-slot='app-sidebar'\] \{([^}]*)\}/,
      ),
    };
    const barre = {
      sombre: jetonsDe(/(?<!\.light )\[data-slot='app-bottom-nav'\] \{([^}]*)\}/),
      clair: jetonsDe(/\.light \[data-slot='app-bottom-nav'\] \{([^}]*)\}/),
    };
    expect(menu.clair('--m-ici')).toBe(`rgba(${rvb(CLAIR['--fx-remplir']!)}, 0.12)`);
    expect(menu.sombre('--m-ici')).toBe(`rgba(${rvb(menu.sombre('--m-accent'))}, 0.24)`);
    for (const theme of ['sombre', 'clair'] as const) {
      expect([theme, menu[theme]('--m-accent')]).toEqual([theme, barre[theme]('--nav-actif')]);
      expect(menu[theme]('--m-accent')).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

/** Commas at depth 0 only: `:is(h1, h2)` is one selector. */
const selecteurs = auPremierNiveau;

/** The view-transition rules formation.css may declare, by their exact text: the travelling plate, the reduced-motion trio, card to card, the bar a page keeps while one plays. */
const VUES_PERMISES: readonly string[] = [
  'html:active-view-transition',
  '::view-transition',
  '::view-transition-group(plaque)',
  '::view-transition-group(*)',
  '::view-transition-old(*)',
  '::view-transition-new(*)',
  '::view-transition-group(.fx-carte)',
  '::view-transition-group(root)',
  '::view-transition-old(root)',
  '::view-transition-new(root)',
  '::view-transition-old(.fx-carte)',
  '::view-transition-new(.fx-carte)',
  '::view-transition-old(.fx-carte):only-child',
  '::view-transition-new(.fx-carte):only-child',
  'html:active-view-transition-type(retour)::view-transition-old(.fx-carte):only-child',
  'html:active-view-transition-type(retour)::view-transition-new(.fx-carte):only-child',
];

describe('formation.css, portee', () => {
  it('chaque regle vit sous [data-formation] ou est une des transitions de vue permises', () => {
    const horsPortee: string[] = [];
    for (const [, prelude] of SANS_COMMENTAIRES.matchAll(/([^{}]+)\{/g)) {
      const p = prelude!.trim();
      if (p.startsWith('@') || p === 'from' || p === 'to' || /^\d+%$/.test(p)) continue;
      for (const sel of selecteurs(p)) {
        if (!/^(\.light )?\[data-formation\]/.test(sel) && !VUES_PERMISES.includes(sel))
          horsPortee.push(sel);
      }
    }
    expect(horsPortee).toEqual([]);
  });
});

/**
 * Visuel p8, step B (§5 of its spec, and what the pass of the pages showed on p8a): one light only, a frame that keeps
 * quiet, finishes without fault. Each guard below was seen red on the sheets of step A before they changed.
 */

/** Every innermost rule of a sheet: its prelude, its body, and the at-rules around it. */
function reglesDe(texte: string): { prelude: string; corps: string; contexte: string }[] {
  const out: { prelude: string; corps: string; contexte: string }[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < texte.length; i++) {
    const ch = texte[i];
    if (ch === '{') {
      ouvertes.push(texte.slice(debut, i).trim());
      debut = i + 1;
    } else if (ch === '}') {
      const prelude = ouvertes.pop() ?? '';
      if (!prelude.startsWith('@'))
        out.push({ prelude, corps: texte.slice(debut, i), contexte: ouvertes.join(' | ') });
      debut = i + 1;
    }
  }
  return out;
}

/** The body of the rule whose prelude is exactly this selector (top level, or in the given at-rule), its spaces
 *  folded: a formatter may wrap a long value. */
const corpsExact = (texte: string, sel: string, contexte = '') =>
  (reglesDe(texte).find((r) => r.prelude === sel && r.contexte === contexte)?.corps ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')');

const GLOBALS_P8 = readFileSync(
  path.join(import.meta.dirname, '..', 'globals.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');
/** The section of the app shell that dresses the formation's block (it runs to the end of globals.css) ; empty if its
 *  first rule is gone, which the test of the block below then refuses. */
const DEBUT_COQUE = GLOBALS_P8.indexOf("[data-slot='formation-bloc'] {");
const COQUE_CSS = DEBUT_COQUE < 0 ? '' : GLOBALS_P8.slice(DEBUT_COQUE);
const COQUE_TSX = readFileSync(
  path.join(import.meta.dirname, '..', '..', 'components', 'nav', 'app-shell.tsx'),
  'utf8',
);

/** The layers of a box-shadow that glow: outside the box, blurred, in his blue (a token or a literal). */
function lueursDe(valeur: string): string[] {
  return auPremierNiveau(valeur).filter((c) => {
    if (/^inset\b/.test(c)) return false;
    const longueurs = [...c.matchAll(/(-?\d+(?:\.\d+)?)px\b|(?<![\w.-])0(?![\w.%])/g)].map((m) =>
      Number(m[1] ?? 0),
    );
    return (
      longueurs.length >= 3 &&
      longueurs[2]! > 0 &&
      /var\(--fx-(lueur|bleu|anneau|remplir|remplir-presse|nav-halo)\)|rgba\((59|37|29), |#(3b82f6|2563eb|1d4ed8)/i.test(
        c,
      )
    );
  });
}

const ombresDuTexte = (texte: string) =>
  reglesDe(texte).flatMap((r) =>
    [
      ...r.corps.matchAll(
        /(?:^|[;\s])(?:box-shadow|--fx-elev-\d|--fx-carte-ombre|--fx-vignette-anneau)\s*:\s*([^;]+)/g,
      ),
    ].map((m) => ({
      prelude: r.prelude,
      valeur: m[1]!.replace(/\s+/g, ' ').trim(),
    })),
  );

/** The first control point of a cubic-bezier: an ease-out leaves fast (y1 above x1), an ease-in starts slow. */
function premierPointDe(courbe: string): { x1: number; y1: number } {
  const m = /cubic-bezier\(\s*([\d.]+)\s*,\s*([\d.]+)/.exec(courbe);
  if (!m) throw new Error(`courbe illisible : ${courbe}`);
  return { x1: Number(m[1]), y1: Number(m[2]) };
}

describe('formation.css, visuel p8 etape B : une seule lumiere, un cadre qui se tait', () => {
  // The tab's round was the one glow kept in the shell ; it is gone with the round, so the shell glows nowhere. The
  // witness that the sweep reads the shell is the block's cover, whose shadow it finds and rightly does not take for a
  // glow (it is not blue).
  // The drawings: what the member's hand holds gives light: the handle of a drawing, and the mark of card 4 it moves.
  // Nothing else glows, and the list is exact.
  it('aucun halo dans la formation hors de ce que la main tient, ni dans la coque', () => {
    expect(SANS_COMMENTAIRES).not.toMatch(/--fx-lueur/);
    const formation = ombresDuTexte(SANS_COMMENTAIRES);
    expect(formation.length).toBeGreaterThan(5);
    expect(formation.filter((o) => lueursDe(o.valeur).length > 0).map((o) => o.prelude)).toEqual([
      '[data-formation] .fx-tenue-regle::-webkit-slider-thumb',
      '[data-formation] .fx-tenue-regle::-moz-range-thumb',
      '[data-formation] .fx-arene-bout',
      '[data-formation] .fx-m25b-dessin .fx-main-bout',
      '[data-formation] .fx-pf-scene .fx-main-bout',
    ]);
    const coque = ombresDuTexte(COQUE_CSS);
    expect(coque.some((o) => o.prelude.includes('formation-bloc-image'))).toBe(true);
    expect(coque.filter((o) => lueursDe(o.valeur).length > 0).map((o) => o.prelude)).toEqual([]);
    // Witnesses of the sieve itself: a blurred blue layer is seen, a ring of spread only is not.
    expect(
      lueursDe('inset -1px 1px 0 rgba(255, 255, 255, 0.28), -4px 10px 24px var(--fx-lueur)'),
    ).toHaveLength(1);
    expect(lueursDe('0 0 0 4px var(--fx-matiere), 0 0 0 6px var(--fx-bleu)')).toEqual([]);
  });

  // A16 b and c (the chosen mock-up): the block is a line of the Menu like the others,
  // only fuller (an image, two lines). Its filet of 3 px and its tint at rest are gone with the old column ; no ring
  // and no halo, as before. « You are here » is held role by role in the test of the colours above.
  it('le bloc Formation de la coque : ni anneau, ni halo, ni filet, ni teinte au repos', () => {
    expect(
      reglesDe(COQUE_CSS)
        .filter((r) => r.prelude.includes('formation-bloc') && /::(after|before)/.test(r.prelude))
        .map((r) => r.prelude),
    ).toEqual([]);
    const bloc = corpsExact(COQUE_CSS, "[data-slot='formation-bloc']");
    expect(bloc).not.toBe('');
    expect(bloc).not.toMatch(/border|background|box-shadow/);
    // The two screens that hold the block each give it its box, read here so that no rule of the block escapes this
    // test (review of the draft, TESTS-5): in the column no ground at rest, in the Menu the card's ground alone.
    const colonne = corpsExact(COQUE_CSS, "[data-slot='app-sidebar'] [data-slot='formation-bloc']");
    expect(colonne).not.toBe('');
    expect(colonne).not.toMatch(/border-left|background|box-shadow/);
    const menu = corpsExact(COQUE_CSS, "[data-slot='app-menu'] [data-slot='formation-bloc']");
    expect(menu).toMatch(/background-color: var\(--m-carte\);/);
    expect(menu).not.toMatch(/border-left|box-shadow/);
  });

  // The one hover of the shell's section was the round's ; the block has none. The
  // section may now hold no hover at all: any it gains still lives under the media query. The bar's own hover is held
  // the same way by its own test (components/nav/barre-du-bas.test.ts).
  it('chaque survol vit sous @media (hover: hover), dans la formation comme dans la coque', () => {
    const survolsDe = (texte: string) =>
      reglesDe(texte).filter((r) => r.prelude.includes(':hover'));
    expect(survolsDe(SANS_COMMENTAIRES).length).toBeGreaterThan(0);
    expect(COQUE_CSS.length).toBeGreaterThan(500);
    for (const [nom, texte] of [
      ['formation.css', SANS_COMMENTAIRES],
      ['globals.css', COQUE_CSS],
    ] as const) {
      expect(
        survolsDe(texte)
          .filter((r) => !r.contexte.includes('@media (hover: hover)'))
          .map((r) => [nom, r.prelude]),
      ).toEqual([]);
    }
    // Witness: a hover written bare is seen.
    expect(survolsDe('.a:hover { color: red; }').map((r) => r.contexte)).toEqual(['']);
  });

  it('aucune ombre animee ; aucun etat du bouton ne perd d opacite', () => {
    for (const texte of [SANS_COMMENTAIRES, COQUE_CSS]) {
      const animees = reglesDe(texte).filter((r) =>
        /(?:^|[;\s])transition(?:-property)?\s*:[^;]*\b(box-shadow|all)\b/.test(r.corps),
      );
      expect(animees.map((r) => r.prelude)).toEqual([]);
    }
    expect(
      reglesDe(SANS_COMMENTAIRES)
        .filter((r) => r.prelude.includes('.fx-btn') && /(?:^|[;\s])opacity\s*:/.test(r.corps))
        .map((r) => r.prelude),
    ).toEqual([]);
  });

  it('un etat qui change repond par une courbe qui part vite, jamais par une courbe d entree', () => {
    const btn = corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-btn');
    const couleurBtn = /background-color \S+ (var\(--fx-[a-z-]+\)|cubic-bezier\([^)]+\))/.exec(btn);
    expect(couleurBtn).not.toBeNull();
    const jeton = /^var\((--fx-[a-z-]+)\)$/.exec(couleurBtn![1]!)?.[1];
    const courbe = jeton
      ? (new RegExp(`${echapper(jeton)}:\\s*(cubic-bezier\\([^)]+\\))`).exec(
          SANS_COMMENTAIRES,
        )?.[1] ?? '')
      : couleurBtn![1]!;
    const p = premierPointDe(courbe);
    expect(p.y1).toBeGreaterThan(p.x1);
    // The second curve read here was the round's ; the bar that replaces it answers
    // a press with no transition at all (barre-du-bas.test.ts). In the shell, the block's release is what still moves.
    const bloc = corpsExact(COQUE_CSS, "[data-slot='formation-bloc']");
    const retour = /transition: transform \S+ (cubic-bezier\([^)]+\))/.exec(bloc);
    expect(retour).not.toBeNull();
    const q = premierPointDe(retour![1]!);
    expect(q.y1).toBeGreaterThan(q.x1);
  });

  it('interlettrage 0 pour tout texte de 14 px ou moins, -0,02 em au plus ailleurs (J2 : Tu es ici colle)', () => {
    const taille = (corps: string) =>
      Number(
        (/(?:^|[;\s])font-size:\s*(\d+(?:\.\d+)?)px;/.exec(corps) ??
          /(?:^|[;\s])font:[^;]*?\b(\d+(?:\.\d+)?)px\//.exec(corps))?.[1] ?? Number.NaN,
      );
    const petites = reglesDe(SANS_COMMENTAIRES).filter((r) => taille(r.corps) <= 14);
    expect(petites.length).toBeGreaterThan(5);
    expect(
      petites.filter((r) => !/(?:^|[;\s])letter-spacing:\s*0;/.test(r.corps)).map((r) => r.prelude),
    ).toEqual([]);
    const serrees = [...SANS_COMMENTAIRES.matchAll(/letter-spacing:\s*(-?[\d.]+)em/g)]
      .map((m) => Number(m[1]))
      .filter((v) => v < -0.02);
    expect(serrees).toEqual([]);
  });

  it('les paragraphes coupent leurs lignes avec soin', () => {
    expect(corpsExact(SANS_COMMENTAIRES, '[data-formation] p')).toMatch(/text-wrap: pretty;/);
  });

  it('texte secondaire du sombre releve : 7:1 au moins sur le sol et sur la matiere', () => {
    for (const fond of ['sol', 'matiere']) {
      const c = contraste(lire(SOMBRE, 't2'), lire(SOMBRE, fond));
      expect([fond, c >= 7]).toEqual([fond, true]);
    }
  });

  it('la carte courante tient dans la marge du telephone ; une seule grille pour les deux lignes de temps', () => {
    expect(
      corpsExact(SANS_COMMENTAIRES, "[data-formation] .fx-station[data-etat='courant']"),
    ).toMatch(/margin-inline: 0;/);
    const x = (sel: string) =>
      /(?:^|[;\s])left: (\d+)px;/.exec(corpsExact(SANS_COMMENTAIRES, sel))?.[1] ?? 'absent';
    expect(x('[data-formation] .fx-station:not(:last-child)::after')).toBe(
      x('[data-formation] .fx-etape:not(:last-child)::after'),
    );
    expect(x('[data-formation] .fx-station:not(:first-child)::before')).toBe(
      x('[data-formation] .fx-etape:not(:first-child)::before'),
    );
    expect(
      reglesDe(SANS_COMMENTAIRES)
        .filter(
          (r) =>
            r.prelude.startsWith("[data-formation] .fx-station[data-etat='courant']::") &&
            r.contexte === '',
        )
        .map((r) => r.prelude),
    ).toEqual([]);
  });
});

describe('la coque autour de la formation (visuel p8 §5)', () => {
  // A16 (the classic bar). The test that held the Formation label on the line of its
  // neighbours, under the round, left with the round: the five entries of the bar are now one component, proved on the
  // rendered shell (components/nav/app-shell-formation.test.tsx). The bar's glass moved from a class of the shell to the
  // sheet: the column is read in the shell as before, the bar on its two tokens.
  // A16 c (the chosen mock-up). The column's glass moved from a class of the shell to
  // the sheet, as the bar's did: no class of the shell blurs any more, and each glass of the shell (the bar, the
  // column, the compact title of the Menu page) is read on its token, in both themes.
  it('les barres en verre restent lisibles sans flou : un fond opaque a 80 % au moins (W1 §6)', () => {
    expect([...COQUE_TSX.matchAll(/backdrop-blur/g)]).toHaveLength(0);
    const alphasDe = (texte: string, jeton: string) =>
      [...texte.matchAll(new RegExp(`${jeton}: rgba\\(\\d+, \\d+, \\d+, ([\\d.]+)\\);`, 'g'))].map(
        (m) => Number(m[1]),
      );
    for (const jeton of ['--nav-verre', '--m-verre', '--m-verre-titre']) {
      const alphas = alphasDe(GLOBALS_P8, jeton);
      expect([jeton, alphas.length]).toEqual([jeton, 2]);
      expect([jeton, alphas.filter((a) => a < 0.8)]).toEqual([jeton, []]);
    }
    // Witness: a glass at 70 % is read as such.
    expect(alphasDe('--nav-verre: rgba(22, 22, 24, 0.7);', '--nav-verre')).toEqual([0.7]);
  });
});

/**
 * Visuel p8, step C: the drawings of the open modules (schema-module.tsx). A line of 1.5 px whatever the scale, the
 * colours of the theme (principal or secondary text, his blue for the key idea), red and green only on a market
 * candle in the colour of its own direction (product decision), and still.
 */
describe('formation.css, visuel p8 etape C : les schemas des modules', () => {
  const regles = () => reglesDe(SANS_COMMENTAIRES).filter((r) => r.prelude.includes('.fx-schema'));
  const JETONS_PERMIS = ['--fx-t1', '--fx-t2', '--fx-bleu', '--fx-bleu-texte'];
  /** A market candle of a drawing takes the colour of its own direction, and that one only (product decision). */
  const sensDeMarche = (prelude: string) =>
    /\[data-bougie='(hausse|baisse)'\]/.exec(prelude)?.[1] as 'hausse' | 'baisse' | undefined;
  const permises = (prelude: string) => {
    const sens = sensDeMarche(prelude);
    return [
      ...JETONS_PERMIS.map((j) => `var(${j})`),
      'currentColor',
      'none',
      ...(sens ? [`var(--fx-${sens})`] : []),
      // The halo under a candle body: the card colour, and on a candle only.
      ...(/\[data-bougie[\]=]/.test(prelude) ? ['var(--fx-carte-fond, transparent)'] : []),
    ];
  };

  /** Red or green by its hue (a grey has none): what his rule keeps for the sellers and the buyers. */
  function rougeOuVert(v: string): boolean {
    const [r, g, b] = couleur(v)
      .slice(0, 3)
      .map((c) => c / 255) as [number, number, number];
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    const l = (max + Math.min(r, g, b)) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (s < 0.15) return false;
    const h = (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
    const teinte = (h + 360) % 360;
    return teinte < 25 || teinte > 335 || (teinte > 70 && teinte < 170);
  }

  it('chaque couleur des schemas vient d un jeton : texte principal, texte secondaire ou son bleu', () => {
    const valeurs = regles().flatMap(({ prelude, corps }) =>
      [
        ...corps.matchAll(
          /(?:^|[;\s])(color|fill|stroke|background|background-color|border-color|outline-color):\s*([^;]+);/g,
        ),
      ].map((m) => [prelude, `${prelude} ${m[1]}: ${m[2]!.trim()}`] as const),
    );
    expect(valeurs.length).toBeGreaterThan(5);
    expect(
      valeurs
        .filter(([prelude, v]) => !permises(prelude).some((p) => v.endsWith(`: ${p}`)))
        .map(([, v]) => v),
    ).toEqual([]);
    expect(valeurs.some(([, v]) => v.endsWith(': var(--fx-bleu)'))).toBe(true);
    // Both directions of the market window are drawn, each in its own colour (a swapped pair is red here).
    expect(
      valeurs.map(([, v]) => v).filter((v) => /var\(--fx-(?:hausse|baisse)\)$/.test(v)),
    ).toEqual([
      "[data-formation] .fx-schema-dessin [data-bougie='hausse'] color: var(--fx-hausse)",
      "[data-formation] .fx-schema-dessin [data-bougie='baisse'] color: var(--fx-baisse)",
    ]);
  });

  it('les couleurs posees en image, en bord ou en ombre viennent aussi d un jeton (W2-A, besoin 1)', () => {
    // The sieve above reads one word per property (color, fill, stroke, background): a colour written in a
    // background-image, a border or a box-shadow escaped it. These hold several words: each one is a token of the
    // schema or of the cards (W2-C), a keyword, a number, a mix or a flat gradient of them.
    const CARTES = ['--fx-carte-fond', '--fx-carte-bord', '--fx-carte-ombre'];
    const MOT = new RegExp(
      `^(?:var\\((?:${[...JETONS_PERMIS, ...CARTES].join('|')})|currentColor|transparent|none|solid|in|srgb|color-mix\\(|(?:repeating-)?linear-gradient\\(|-?\\d+(?:\\.\\d+)?(?:px|%|deg)?|[(),])$`,
    );
    const morceaux = (v: string) => v.match(/var\(--[\w-]+|[\w-]+\(|[(),]|[^\s(),]+/g) ?? [];
    const fautives = (corps: string) =>
      [
        ...corps.matchAll(
          /(?:^|[;\s])(background-image|border(?:-top|-right|-bottom|-left)?|box-shadow|outline):\s*([^;]+);/g,
        ),
      ]
        .map((m) => `${m[1]}: ${m[2]!.replace(/\s+/g, ' ').trim()}`)
        .filter((v) => !morceaux(v.slice(v.indexOf(':') + 1)).every((x) => MOT.test(x)));
    const lues = regles().flatMap(({ corps }) => [
      ...corps.matchAll(
        /(?:^|[;\s])(?:background-image|border(?:-top|-right|-bottom|-left)?|box-shadow)\s*:/g,
      ),
    ]);
    // Its cells are rules on the page, no longer cards: the sieve still reads their rule, their hatching, their outline.
    expect(lues.length).toBeGreaterThan(2);
    expect(
      regles().flatMap(({ prelude, corps }) => fautives(corps).map((v) => `${prelude} ${v}`)),
    ).toEqual([]);
    // Witnesses: a red border, a red glow and a literal colour in a flat gradient are seen ; a card token with its
    // fallback and the still ring of the key cell are not.
    expect(fautives('border: 1px solid red;')).toHaveLength(1);
    expect(fautives('box-shadow: 0 0 4px rgba(255, 0, 0, 1);')).toHaveLength(1);
    expect(fautives('background-image: linear-gradient(#ff0000 0 0);')).toHaveLength(1);
    expect(
      fautives(
        'border: 1px solid var(--fx-carte-bord, color-mix(in srgb, currentColor 12%, transparent)); box-shadow: 0 0 0 4px color-mix(in srgb, var(--fx-bleu) 15%, transparent);',
      ),
    ).toEqual([]);
  });

  it('rouge et vert seulement sur une bougie de marche : ailleurs, aucun jeton employe n en a la teinte (temoins vus)', () => {
    expect(['#ff3b30', '#34c759', '#22c55e', '#ef4444'].map(rougeOuVert)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(['#3b82f6', '#b4b4b9', '#f5f5f7', '#1d1d1f'].map(rougeOuVert)).toEqual([
      false,
      false,
      false,
      false,
    ]);
    const fautes = BLOCS.flatMap((nom) => {
      const j = bloc(nom);
      return JETONS_PERMIS.filter((t) => j[t] !== undefined && rougeOuVert(j[t]!)).map(
        (t) => `${nom} ${t}`,
      );
    });
    expect(fautes).toEqual([]);
    const employes = regles().flatMap((r) =>
      [...r.corps.matchAll(/var\((--fx-[a-z0-9-]+)\)/g)].map((m) => [r.prelude, m[1]!] as const),
    );
    expect(employes.length).toBeGreaterThan(0);
    // Red and green only on a market candle, in the colour of its own direction (product decision).
    expect(
      employes
        .filter(
          ([prelude, t]) =>
            !JETONS_PERMIS.includes(t) && t !== `--fx-${sensDeMarche(prelude) ?? 'aucun'}`,
        )
        .map(([prelude, t]) => `${prelude} ${t}`),
    ).toEqual([]);
  });

  it('un trait de 1,5 px quelle que soit l echelle ; aucun mouvement', () => {
    const traits = corpsExact(
      SANS_COMMENTAIRES,
      '[data-formation] .fx-schema-dessin :is(path, line, rect, polyline, circle)',
    );
    expect(traits).toMatch(/(?:^|[;\s])stroke-width: 1\.5px;/);
    expect(traits).toMatch(/(?:^|[;\s])vector-effect: non-scaling-stroke;/);
    expect(
      regles()
        .filter((r) => /animation|transition/.test(r.corps))
        .map((r) => r.prelude),
    ).toEqual([]);
  });
});

/**
 * The candles of the market in the colours of TradingView (product decision: green and red, as on
 * TradingView) : declared once per theme, at the values of that platform, and read only by a candle
 * (`[data-bougie='hausse']` or `'baisse'` inside `.fx-schema-dessin`, `.fx-promesse-dessin` or `.fx-bougies`, the grid of
 * module 1 included, by the same decision: the grid of judgment is not excepted) ; never by a verdict, a cell, the
 * mirror nor any word of the person. With
 * forced colours the rising candle turns hollow, so its direction never rests on a colour alone.
 *
 * A guard that listed the families of « the person » stayed open (a family, a property or a token
 * forgotten each time). The rule is turned over and closed: red and green live in the two declarations
 * of `--fx-hausse` and `--fx-baisse`, read by the six candle rules and by nothing else (fallback and spacing included) ;
 * everywhere else in formation.css, the token blocks included, a colour is written as a hex or an rgb() and is a grey
 * (saturation under 0.15) or his blue (hue 190 to 260 degrees), and any other way of writing one (hsl, hwb, lab, lch,
 * oklab, oklch, color(), a colour name, a hue filter) is refused. Its limit, written: it reads this sheet only. A colour
 * set in the TSX, an SVG attribute or another sheet is judged by the tests of its component and by the measure of the
 * computed colours in the real browser.
 */
describe('formation.css, les bougies du marche comme TradingView', () => {
  const MARCHE = /var\(\s*--fx-(hausse|baisse)(?![\w-])/;
  const fautives = (rs: readonly { prelude: string; corps: string }[]) =>
    rs.flatMap(({ prelude, corps }) => {
      const sens = MARCHE.exec(corps)?.[1];
      if (!sens) return [];
      const juste =
        /(?:^|\s)\.fx-(?:(?:schema|promesse)-dessin|bougies) \[data-bougie='(hausse|baisse)'\]$/.exec(
          prelude,
        )?.[1];
      return juste === sens ? [] : [`${prelude} : var(--fx-${sens})`];
    });

  it('les deux themes portent les couleurs de TradingView, hausse #089981 et baisse #f23645', () => {
    for (const j of [SOMBRE, CLAIR]) {
      expect(j['--fx-hausse']?.toLowerCase()).toBe('#089981');
      expect(j['--fx-baisse']?.toLowerCase()).toBe('#f23645');
    }
  });

  it('seule une bougie de marche les lit, chacune la couleur de son sens (temoins vus)', () => {
    expect(
      fautives([
        { prelude: ".fx-bougies [data-bougie='hausse']", corps: 'color: var(--fx-baisse);' },
      ]),
    ).toHaveLength(1);
    expect(
      fautives([{ prelude: '.fx-test-verdict', corps: 'color: var(--fx-baisse);' }]),
    ).toHaveLength(1);
    // With a fallback or a space, it is still the market's red.
    expect(
      fautives([{ prelude: '.fx-test-verdict', corps: 'color: var( --fx-baisse, currentColor);' }]),
    ).toHaveLength(1);
    expect(
      fautives([
        { prelude: '.fx-miroir-etat', corps: '--fx-x: var(--fx-hausse); color: var(--fx-x);' },
      ]),
    ).toHaveLength(1);
    expect(
      fautives([
        { prelude: ".fx-schema-dessin [data-bougie='hausse']", corps: 'color: var(--fx-baisse);' },
      ]),
    ).toHaveLength(1);
    expect(
      fautives([
        {
          prelude: "[data-formation] .fx-promesse-dessin [data-bougie='hausse']",
          corps: 'color: var(--fx-hausse);',
        },
      ]),
    ).toEqual([]);
    const lues = reglesDe(SANS_COMMENTAIRES).filter((r) => MARCHE.test(r.corps));
    expect(lues.map((r) => r.prelude).sort()).toEqual([
      "[data-formation] .fx-bougies [data-bougie='baisse']",
      "[data-formation] .fx-bougies [data-bougie='hausse']",
      "[data-formation] .fx-promesse-dessin [data-bougie='baisse']",
      "[data-formation] .fx-promesse-dessin [data-bougie='hausse']",
      "[data-formation] .fx-schema-dessin [data-bougie='baisse']",
      "[data-formation] .fx-schema-dessin [data-bougie='hausse']",
    ]);
    expect(fautives(lues)).toEqual([]);
  });

  /** The 148 colour names of CSS Color (the table of the color-name package, 1.1.4, copied as data). */
  const NOMS_DE_COULEUR = new Set(
    [
      'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue',
      'blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue',
      'cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey',
      'darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon',
      'darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet',
      'deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen',
      'fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew',
      'hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon',
      'lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey',
      'lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey',
      'lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine',
      'mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen',
      'mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite',
      'navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen',
      'paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple',
      'rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell',
      'sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan',
      'teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen',
    ]
      .join(' ')
      .split(' '),
  );

  /** A hex or an rgb() written in the sheet, read as a grey (saturation under 0.15) or his blue (hue 190 to 260). */
  function grisOuBleu(ecrite: string): boolean {
    let r: number, g: number, b: number;
    const hex = /^#([0-9a-f]{3,8})$/i.exec(ecrite)?.[1];
    if (hex !== undefined && [3, 4, 6, 8].includes(hex.length)) {
      const x = hex.length < 6 ? [...hex].map((c) => c + c).join('') : hex;
      [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(x.slice(i, i + 2), 16)) as [
        number,
        number,
        number,
      ];
    } else {
      const parts = /^rgba?\(([^)]*)\)$/i
        .exec(ecrite)?.[1]
        ?.split(/[\s,/]+/)
        .filter(Boolean);
      const lu = (v: string | undefined) =>
        v !== undefined && /^-?\d+(?:\.\d+)?%?$/.test(v)
          ? v.endsWith('%')
            ? (Number.parseFloat(v) * 255) / 100
            : Number.parseFloat(v)
          : NaN;
      [r, g, b] = [lu(parts?.[0]), lu(parts?.[1]), lu(parts?.[2])] as [number, number, number];
      if ([r, g, b].some(Number.isNaN)) return false;
    }
    const [R, G, B] = [r / 255, g / 255, b / 255];
    const max = Math.max(R, G, B);
    const min = Math.min(R, G, B);
    const d = max - min;
    const s = d === 0 ? 0 : d / (1 - Math.abs(max + min - 1));
    if (s < 0.15) return true;
    const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    const teinte = (h * 60 + 360) % 360;
    return teinte >= 190 && teinte <= 260;
  }

  it('hors de hausse et baisse, toute couleur ecrite est un gris ou son bleu, et rien ne s ecrit autrement (temoins vus)', () => {
    const fautes = (css: string) => {
      const texte = css
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/--fx-(?:hausse|baisse)\s*:\s*#[0-9a-f]{6}\s*;/gi, '');
      const ecrites = [...texte.matchAll(/#[0-9a-f]{3,8}(?![\w-])|\brgba?\([^)]*\)/gi)]
        .map((m) => m[0])
        .filter((c) => !grisOuBleu(c));
      const formes = [
        ...texte.matchAll(/\b(?:hsla?|hwb|lab|lch|oklab|oklch|color|hue-rotate|sepia)\(/gi),
      ].map((m) => m[0]);
      // A colour name is a whole word of a declared value (an identifier with a dash, as fx-gold, is not one).
      const noms = [...texte.matchAll(/[\w-]+\s*:\s*([^;{}]+)(?=[;}])/g)].flatMap((m) =>
        m[1]!
          .replace(/(['"]).*?\1/g, '')
          .split(/[\s,()/]+/)
          .filter((mot) => NOMS_DE_COULEUR.has(mot.toLowerCase())),
      );
      return [...ecrites, ...formes, ...noms];
    };
    for (const temoin of [
      "[data-formation] .fx-test-verdict:not([data-reussie='oui']) {\n  color: #f23645;\n}",
      '[data-formation] .fx-test-bonne {\n  color: rgb(8 153 129);\n}',
      '[data-formation] .fx-test-bonne {\n  color: rgb(3% 60% 50%);\n}',
      '[data-formation] .fx-juger-issue {\n  color: Red;\n}',
      '[data-formation] .fx-juger-issue {\n  accent-color: LimeGreen;\n}',
      '[data-formation] .fx-chaine-noeud {\n  color: oklch(0.6 0.2 25);\n}',
      '[data-formation] .fx-miroir-etat {\n  background: hsl(0 0% 50%);\n}',
      '[data-formation] {\n  --fx-juste: #089981;\n}',
      '[data-formation] .fx-test-bonne {\n  --fx-x: #089981;\n  color: var(--fx-x);\n}',
      '[data-formation] .fx-test-bonne {\n  text-decoration: underline wavy #f23645;\n}',
      '[data-formation] .fx-test-bonne{fill:var(--fx-t1);COLOR:#089981}',
      '[data-formation] .fx-sim-champ-aide[data-erreur] {\n  color: #f23645;\n}',
      "[data-formation] [data-reussie='non'] {\n  caret-color: #f00;\n}",
      '[data-formation] .fx-cases-case {\n  color: #089981ff;\n}',
      '[data-formation] .fx-cases-case {\n  box-shadow: 0 0 4px rgba(242, 54, 69, 0.5);\n}',
      '[data-formation] .fx-cases-case {\n  filter: hue-rotate(120deg);\n}',
    ]) {
      expect(fautes(temoin), temoin).toHaveLength(1);
    }
    // His blue, the greys of the sheet, a token, a system colour, a mix and the two market declarations stay free.
    expect(
      fautes(
        '[data-formation] {\n  --fx-hausse: #089981;\n  --fx-baisse: #f23645;\n  --fx-bleu: #3b82f6;\n}\n[data-formation] .fx-test-verdict {\n  color: var(--fx-bleu);\n  border-color: CanvasText;\n  background: rgba(17, 24, 39, 0.06);\n  outline-color: #05070b;\n  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--fx-bleu) 60%, transparent);\n  animation: fx-gold 1s;\n}',
      ),
    ).toEqual([]);
    expect(fautes(CSS)).toEqual([]);
  });

  it('chaque corps de bougie porte un lisere de la carte : 3:1 au moins, meme sur une zone ou une case de son bleu', () => {
    // In the light theme a green body on his blue at 14 % fell to 2.9:1. A halo of the card colour,
    // painted under the body, makes the card its neighbour: the pairs of PAIRES (hausse and baisse on carte-fond) hold.
    const halo =
      /(?:^|[;\s])stroke: var\(--fx-carte-fond, transparent\);\s*stroke-width: 2px;\s*paint-order: stroke;/;
    for (const p of [
      "[data-formation] .fx-bougies [data-corps='plein']",
      '[data-formation] .fx-promesse-dessin [data-plein] rect',
      '[data-formation] .fx-schema-dessin [data-bougie] rect',
    ]) {
      const r = reglesDe(SANS_COMMENTAIRES).filter((x) => x.prelude === p);
      expect([p, r.length, halo.test(r[0]?.corps ?? '')]).toEqual([p, 1, true]);
    }
  });

  it('en couleurs forcees, la bougie qui monte redevient creuse : le sens ne repose jamais sur la couleur seule', () => {
    const forcees =
      /@media \(forced-colors: active\) \{\s*\[data-formation\]\s+:is\(\.fx-schema-dessin, \.fx-promesse-dessin, \.fx-bougies\)\s+g\[data-bougie='hausse'\]\s+rect \{\s*fill: none;\s*stroke: currentColor;\s*stroke-width: 1\.5px;\s*\}\s*\}/;
    expect(SANS_COMMENTAIRES).toMatch(forcees);
  });
});

/**
 * Nothing under 14 px in the formation (DIRECTION-UNIQUE-v3 §4.3 ; « textes trop petits », the second defect of the three
 * blind juries). Every size written in px is 14 at least, in rem or em 0.875 at least ; the only exception is a word
 * drawn inside a schema (`.fx-schema-dessin text`), whose size is in units of its drawing and
 * follows its scale: that one is measured in the real browser, never read here.
 */
describe('formation.css, aucun texte sous 14 px', () => {
  it('chaque taille ecrite vaut 14 px au moins, hors des mots dessines dans un schema (temoins vus)', () => {
    const petites = (css: string) =>
      reglesDe(css).flatMap(({ prelude, corps }) =>
        [...corps.matchAll(/(?:^|[;\s])font-size:\s*([\d.]+)(px|rem|em)\b/g)]
          .filter(([, v, u]) => Number(v) < (u === 'px' ? 14 : 0.875))
          .filter(() => !/(?:^|\s)\.fx-schema-dessin text$/.test(prelude))
          .map(([, v, u]) => `${prelude}: ${v}${u}`),
      );
    expect(petites('[data-formation] .x {\n  font-size: 13px;\n}')).toHaveLength(1);
    expect(petites('[data-formation] .x {\n  font-size: 0.75rem;\n}')).toHaveLength(1);
    expect(petites('[data-formation] .fx-schema-dessin text {\n  font-size: 13.5px;\n}')).toEqual(
      [],
    );
    expect(petites(SANS_COMMENTAIRES)).toEqual([]);
  });
});

/**
 * The words of a drawing carry the key idea of a card, so inside a card they are never smaller than its running text.
 * The key idea of card 1 was once written smaller than the text around
 * it (15 px against 17, then 17 against 19 from 1024 px). The sizes are the tokens `--fx-sch-courant` and `--fx-sch-fort`,
 * read at every threshold the sheet writes for them or for the running text. Only the card's own rules may set them: a
 * rule elsewhere could reach a drawing inside a card unseen, so it is refused here until it is read. The shared line of
 * the tokens (`.fx-carte, .fx-fin, .fx-module, .fx-seance`) keeps the module and the end as they are.
 */
describe('formation.css, les mots des dessins d une carte', () => {
  // The shared line of the tokens gained `.fx-seance` (the session return drew bare on the waiting screen, outside a
  // card, an end or a module) ; this list and the three sheet templates below follow it.
  const CARTE = [
    '[data-formation] :is(.fx-carte, .fx-fin, .fx-module, .fx-seance)',
    '[data-formation] .fx-carte',
  ];
  const CORPS = '[data-formation] .fx-carte-texte p';
  /** The selectors of a prelude, split on its top-level commas only (`:is(a, b)` stays whole), spaces folded. */
  const selecteurs = (prelude: string) => {
    const out: string[] = [];
    let prof = 0;
    let debut = 0;
    for (let i = 0; i < prelude.length; i++) {
      if (prelude[i] === '(') prof++;
      else if (prelude[i] === ')') prof--;
      else if (prelude[i] === ',' && prof === 0) {
        out.push(prelude.slice(debut, i));
        debut = i + 1;
      }
    }
    out.push(prelude.slice(debut));
    return out.map((s) => s.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim());
  };
  /** 0 at top level, N inside `@media (min-width: Npx)`, NaN anywhere else (refused, never guessed). */
  const seuilDe = (contexte: string) =>
    contexte === '' ? 0 : Number(/^@media \(min-width: (\d+)px\)$/.exec(contexte)?.[1] ?? NaN);
  /** The declarations of a body, the last one read with or without its semicolon. */
  const declarations = (corps: string) =>
    new Map(corps.split(';').map((d) => d.trim().split(/\s*:\s*([\s\S]*)/, 2) as [string, string]));
  const valeur = (corps: string, propriete: string) => declarations(corps).get(propriete);
  const enPx = (v: string | undefined) => Number(/^(\d+(?:\.\d+)?)px$/.exec(v ?? '')?.[1] ?? NaN);
  /** A token of the drawings, read whole: `var(--fx-sch-x)`, no fallback. */
  const JETON = /^var\((--fx-sch-[\w-]+)\)$/;
  /**
   * The ONE rule allowed to lower the words of a drawing under a width.
   * The two by two grid of card 7 (quatre-cases) gives its words back, on a screen under 360 px, the sizes they had
   * before the raise (15 and 17 px): at 17 and 19 px its verdicts were cut in the middle of a word at 320 px,
   * and one column would break its two axes, which are its meaning. The drawing sizes itself by its surface: under 360 px
   * of screen is under 254 px of surface (360 less 2 x (16 page + 16 card + 20 surface + 1 border)). Any other rule of
   * the card that sets a size in a context is a fault, the raise of its tokens at a threshold aside.
   * Its heads and its two axes carry the idea, so they
   * keep the running text there (courant 17 px) ; its verdicts alone keep their size of before the raise (fort 17 px).
   */
  // A4 bis (F2), the heads and axes of the grid rise to the running text under 254 px: courant 17, not 15.
  const GRILLE = {
    contexte: '@container fx-surface (max-width: 253px)',
    prelude: '[data-formation] .fx-carte .fx-cases-grille',
    tailles: 'courant 17px, fort 17px',
  } as const;
  type Regle = ReturnType<typeof reglesDe>[number];
  const estGrille = (r: Regle) => r.contexte === GRILLE.contexte && r.prelude === GRILLE.prelude;
  /** A text of an SVG drawing: its size is in units of the drawing, judged against its own size at top level. */
  const dessine = (prelude: string) =>
    selecteurs(prelude).every((s) => /(^| )(text|tspan)$/.test(s));

  /** Every fault of a sheet, one a rule (no form of query is recognised to judge). At top
   *  level: a rule other than the card's own that sets a token `--fx-sch-*`, or a rule that names `.fx-carte` with a
   *  `font-size` that is neither a token nor the running text at least, or a `font` other than `inherit`. In any
   *  context, whatever its writing (media, container, supports or other): a rule that names `.fx-carte`, sets a token or
   *  sizes the running text, save two exact cases, the grid of card 7 at its two sizes and, at a threshold
   *  `@media (min-width: Npx)`, the running text alone or every token of the card raised above its value under it ; a
   *  drawn text under its own size, save above a width `(min-width: Npx)`, where its drawing grows. Then, at every
   *  threshold, a word of a drawing smaller than the running text (`courant`) or not larger than it (`fort`). */
  // This control judges every context (it once let nine lowerings through).
  // Its ceiling: it reads the text of the sheet; a rule that does not name .fx-carte escapes it (a token, the running text or a drawn text aside); the judge of this class is the measure of the rendered sizes, in the real browser.
  function ecarts(css: string): string[] {
    const regles = reglesDe(css);
    const propres = regles.filter((r) => selecteurs(r.prelude).every((s) => CARTE.includes(s)));
    const corps = regles.filter((r) => selecteurs(r.prelude).includes(CORPS));
    // A size in px, a token by its value in the card's own rules at top level ; anything else is NaN, refused.
    function px(v: string | undefined): number {
      const j = JETON.exec(v ?? '')?.[1];
      return j ? a(propres, j, 0) : enPx(v);
    }
    // The last rule in source order wins: the card's rules and the shared line have the same specificity.
    function a(regs: Regle[], p: string, seuil: number): number {
      const vus = regs.filter((r) => seuilDe(r.contexte) <= seuil).map((r) => valeur(r.corps, p));
      return px(vus.filter((v) => v !== undefined).at(-1));
    }
    const texte0 = a(corps, 'font-size', 0);
    // A rule with sizes (`t`: its tokens, its `font-size`, its `font`) and whether it names the card: a fault or not.
    const fautif = (r: Regle, t: [string, string][], carte: boolean) => {
      const seuil = seuilDe(r.contexte);
      if (r.contexte === '')
        return t.some(([p, v]) =>
          p.startsWith('--')
            ? !propres.includes(r)
            : carte && (p === 'font' ? v !== 'inherit' : !JETON.test(v) && !(enPx(v) >= texte0)),
        );
      if (propres.includes(r))
        return !t.every(([p, v]) => p.startsWith('--') && enPx(v) >= a(propres, p, seuil - 1));
      if (carte || t.some(([p]) => p.startsWith('--'))) return true;
      if (corps.includes(r)) return !(seuil >= 0 && t.every(([p]) => p === 'font-size'));
      const base = a(
        regles.filter((b) => b.prelude === r.prelude),
        'font-size',
        0,
      );
      return (
        dessine(r.prelude) &&
        !/^@(media|container)( [\w-]+)? \(min-width: \d+px\)$/.test(r.contexte) &&
        t.some(([p, v]) => p !== 'font-size' || !(px(v) >= base))
      );
    };
    const fautes: string[] = [];
    for (const r of regles) {
      const t = [...declarations(r.corps)].filter(([p]) => /^(--fx-sch-|font(-size)?$)/.test(p));
      const carte = /\.fx-carte(?![\w-])/.test(r.prelude);
      const vus = t.map(([p, v]) => `${p.replace('--fx-sch-', '')} ${v}`).join(', ');
      if (estGrille(r)) {
        if (vus !== GRILLE.tailles)
          fautes.push(`la grille de la carte 7 sous une largeur : ${vus}`);
      } else if (t.length > 0 && fautif(r, t, carte)) {
        const ou = r.contexte
          ? /max-(width|inline-size)|width </.test(r.contexte)
            ? 'sous une largeur'
            : 'dans un contexte'
          : `${carte ? 'dans' : 'hors de'} la carte`;
        const dit = t.filter(([p]) => !p.startsWith('--')).map((d) => d.join(' '));
        fautes.push(
          `${ou} : ${r.contexte} ${r.prelude} ${dit.join(' ')}`.replace(/\s+/g, ' ').trim(),
        );
      }
    }
    for (const s of new Set([0, ...regles.map((r) => seuilDe(r.contexte))].filter((x) => x >= 0))) {
      const [courant, fort] = [a(propres, '--fx-sch-courant', s), a(propres, '--fx-sch-fort', s)];
      const texte = a(corps, 'font-size', s);
      if (!(courant >= texte && fort > texte))
        fautes.push(`des ${s} px : courant ${courant}, fort ${fort}, corps ${texte}`);
    }
    return fautes;
  }

  it('sous une largeur, une seule baisse permise : la grille a quatre cases de la carte 7, a ses tailles d avant A4 (temoins vus)', () => {
    const base =
      '[data-formation] :is(.fx-carte, .fx-fin, .fx-module, .fx-seance) {\n  --fx-sch-petit: 15px;\n  --fx-sch-courant: 15px;\n  --fx-sch-fort: 17px;\n}\n' +
      '[data-formation] .fx-carte {\n  --fx-sch-courant: 17px;\n  --fx-sch-fort: 19px;\n}\n' +
      '[data-formation] .fx-carte-texte p {\n  font-size: 17px;\n}\n' +
      '[data-formation] .fx-recul-dessin text {\n  font-size: var(--fx-sch-petit);\n}\n';
    const sous = (ctx: string, sel: string, corps: string) =>
      `${ctx} {\n  ${sel} {\n    ${corps}\n  }\n}\n`;
    // A4 bis (F2), the witness grid at the grid's new sizes (courant 17 px, not 15).
    const grille = sous(
      GRILLE.contexte,
      GRILLE.prelude,
      '--fx-sch-courant: 17px;\n    --fx-sch-fort: 17px;',
    );
    const recul = '[data-formation] .fx-recul-dessin text';
    // Witnesses: the grid and a drawn text raised under a width, no fault ; the same lowering on a neighbour, a word of
    // a drawing set smaller under a screen width, a drawn text lowered, the grid at other sizes: one fault each.
    expect(ecarts(base + grille + sous(GRILLE.contexte, recul, 'font-size: 20px;'))).toEqual([]);
    expect(
      ecarts(
        base +
          grille +
          sous(
            GRILLE.contexte,
            '[data-formation] .fx-carte .fx-sim-faits',
            '--fx-sch-courant: 15px;',
          ),
      ),
    ).toEqual([`sous une largeur : ${GRILLE.contexte} [data-formation] .fx-carte .fx-sim-faits`]);
    expect(
      ecarts(
        base +
          grille +
          sous(
            '@media (max-width: 479px)',
            '[data-formation] .fx-carte .fx-partir-plaque',
            'font-size: 15px;',
          ),
      ),
    ).toEqual([
      'sous une largeur : @media (max-width: 479px) [data-formation] .fx-carte .fx-partir-plaque font-size 15px',
    ]);
    expect(ecarts(base + grille + sous(GRILLE.contexte, recul, 'font-size: 12px;'))).toEqual([
      `sous une largeur : ${GRILLE.contexte} ${recul} font-size 12px`,
    ]);
    expect(
      ecarts(
        base +
          sous(
            GRILLE.contexte,
            GRILLE.prelude,
            '--fx-sch-courant: 14px;\n    --fx-sch-fort: 17px;',
          ),
      ),
    ).toEqual(['la grille de la carte 7 sous une largeur : courant 14px, fort 17px']);
    // The real sheet: no other lowering ; the grid's rule, once.
    // A4 bis (F2), the grid's rule at its new sizes (courant 17 px, not 15).
    expect(ecarts(SANS_COMMENTAIRES)).toEqual([]);
    expect(
      reglesDe(SANS_COMMENTAIRES)
        .filter(estGrille)
        .map((r) => r.corps.replace(/\s+/g, ' ').trim()),
    ).toEqual(['--fx-sch-courant: 17px; --fx-sch-fort: 17px;']);
  });

  it('dans une carte, chaque mot de dessin courant vaut au moins le corps, fort le depasse, a chaque seuil (temoins vus)', () => {
    // Witnesses: the sizes B4 saw, then a drawing's own rule that shrinks its words under a card.
    const vu =
      '[data-formation] :is(.fx-carte, .fx-fin, .fx-module, .fx-seance) {\n  --fx-sch-courant: 15px;\n  --fx-sch-fort: 17px;\n}\n' +
      '[data-formation] .fx-carte-texte p {\n  font-size: 17px;\n}\n';
    expect(ecarts(vu)).toEqual(['des 0 px : courant 15, fort 17, corps 17']);
    expect(
      ecarts(
        '[data-formation] .fx-carte {\n  --fx-sch-courant: 17px;\n  --fx-sch-fort: 19px;\n}\n' +
          '[data-formation] .fx-carte-texte p {\n  font-size: 17px;\n}\n' +
          '[data-formation] .fx-juger {\n  --fx-sch-courant: 14px;\n}\n',
      ),
    ).toEqual(['hors de la carte : [data-formation] .fx-juger']);
    expect(ecarts(SANS_COMMENTAIRES)).toEqual([]);
  });

  /**
   * In a drawing, a word that carries the idea reads
   * at least at the running text of the card, at every threshold. The real browser saw the classes below under it,
   * 15 px against 17 and 16 against 19, and the drawn text of
   * card 5 at 14.3 px at 320. Three families alone may stay smaller, never under 14 px: (a) the button of a drawing,
   * (b) the credit of a source and its link, (c) the graduations and units of a chart's axis. A class is read through
   * its rules at top level or above a width, a rule that names the card first, then the last in source order ; a token
   * by the card's own rules. A drawn text is read rendered, its units times the scale of its drawing, at the surfaces
   * of the measured widths: 320 to 405 px, stacked, the 300 units as wide as the surface ; 1440, a 960 px surface
   * where the drawing is 400 px wide (the real browser read 12 units at 16 px).
   */
  const MONTE: readonly (readonly [string, ...string[]])[] = [
    ['.fx-chaine-noeud'],
    ['.fx-arene-mot'],
    ['.fx-arene-nom'],
    ['.fx-cases-axe'],
    ['.fx-cases-rang'],
    ['.fx-cases-tete'],
    ['.fx-sim-faits dt'],
    // The names of the two compared columns of the simulator (« La même taille », « En
    // doublant », mode « Je double »), labels of its values ; seen after a gesture only, the measure never read them.
    ['.fx-sim-chiffres-tete'],
    // An answer of the prediction, not a control of the drawing: without a size of its own it reads the button's.
    ['.fx-vingt-choix', '.fx-carte-bouton'],
    // His answer placed in a cell of the grid (« Dernier gagnant »), as the answers above.
    ['.fx-cases-jeton'],
  ];
  const PERMISES = [
    ['(a)', '.fx-carte-bouton'],
    ['(b)', '.fx-vingt-credit'],
    ['(c)', '.fx-sim-graphe text'],
    ['(c)', '.fx-sim-cent-axe text'],
  ] as const;
  const DESSINES = ['.fx-recul-dessin text'] as const;
  /** [screen, surface, scale of the 300 units of a drawing]: the measured widths and the edges of the steps. */
  const SURFACES = [
    [320, 214, 214 / 300],
    [360, 254, 254 / 300],
    [375, 269, 269 / 300],
    [390, 284, 284 / 300],
    [405, 299, 299 / 300],
    [1440, 960, 400 / 300],
  ] as const;
  function petitsMots(css: string): string[] {
    const regles = reglesDe(css);
    const propres = regles.filter((r) => selecteurs(r.prelude).every((s) => CARTE.includes(s)));
    const corps = regles.filter((r) => selecteurs(r.prelude).includes(CORPS));
    const dernier = (regs: Regle[], p: string, seuil: number) =>
      regs
        .filter((r) => seuilDe(r.contexte) <= seuil)
        .map((r) => valeur(r.corps, p))
        .filter((v) => v !== undefined)
        .at(-1);
    // A size in px at a threshold, a token by the card's own rules ; anything else is NaN, refused.
    const px = (v: string | undefined, seuil: number): number => {
      const j = JETON.exec(v ?? '')?.[1];
      return j ? px(dernier(propres, j, seuil), seuil) : enPx(v);
    };
    const taille = (corpsRegle: string) =>
      valeur(corpsRegle, 'font-size') ??
      /(?:^|\s)(\d+(?:\.\d+)?px)\//.exec(valeur(corpsRegle, 'font') ?? '')?.[1];
    const dernierCompose = (sel: string) => {
      let prof = 0;
      let debut = 0;
      for (let i = 0; i < sel.length; i++) {
        if (sel[i] === '(') prof++;
        else if (sel[i] === ')') prof--;
        else if (sel[i] === ' ' && prof === 0) debut = i + 1;
      }
      return sel.slice(debut);
    };
    // Whether a prelude has the class as its subject, alone or in the list of a final `:is()`.
    const nomme = (prelude: string, cls: string) =>
      selecteurs(prelude).some((sel) => {
        const dans = /^:is\(([\s\S]*)\)$/.exec(dernierCompose(sel))?.[1];
        return (dans === undefined ? [sel] : selecteurs(dans)).some((s) =>
          cls.includes(' ')
            ? s === cls || s.endsWith(` ${cls}`)
            : new RegExp(`${echapper(cls)}(?![\\w-])`).test(dernierCompose(s)),
        );
      });
    // The size of a class at a threshold: its rules with a size, at top level or above a width, the card's first.
    const lue = (classes: readonly string[], seuil: number) => {
      for (const cls of classes) {
        const siennes = regles.filter(
          (r) =>
            seuilDe(r.contexte) <= seuil && taille(r.corps) !== undefined && nomme(r.prelude, cls),
        );
        const carte = siennes.filter((r) => /\.fx-carte(?![\w-])/.test(r.prelude));
        const r = (carte.length ? carte : siennes).at(-1);
        if (r) return px(taille(r.corps), seuil);
      }
      return Number.NaN;
    };
    const fautes: string[] = [];
    const seuils = [
      ...new Set([0, ...regles.map((r) => seuilDe(r.contexte))].filter((x) => x >= 0)),
    ];
    for (const s of seuils) {
      const texte = px(dernier(corps, 'font-size', s), s);
      for (const classes of MONTE) {
        const v = lue(classes, s);
        if (!(v >= texte)) fautes.push(`${classes[0]} des ${s} px : ${v} contre ${texte}`);
      }
      for (const [famille, cls] of PERMISES) {
        const v = lue([cls], s);
        if (!(v >= 14)) fautes.push(`${famille} ${cls} des ${s} px : ${v} sous 14`);
      }
    }
    // Under a width of its surface, a token of the drawings goes down to the running text at most.
    const texte0 = px(dernier(corps, 'font-size', 0), 0);
    for (const r of regles.filter((x) => x.contexte.startsWith('@container')))
      for (const [p, v] of declarations(r.corps))
        if (/^--fx-sch-(courant|fort)$/.test(p) && !(px(v, 0) >= texte0))
          fautes.push(`${r.contexte} ${r.prelude} : ${p} ${v} contre ${texte0}`);
    // A drawn text, rendered: the last rule that applies to the surface, its units times the drawing's scale.
    // The words of the drawings are the page's own text: a sheet that draws none has none to read.
    for (const cls of DESSINES.filter((c) => regles.some((r) => nomme(r.prelude, c))))
      for (const [ecran, surface, echelle] of SURFACES) {
        const s = Math.max(...seuils.filter((x) => x <= ecran));
        const applique = (c: string) => {
          const m = /^@container fx-surface \((max|min)-width: (\d+)px\)$/.exec(c);
          if (!m) return seuilDe(c) <= ecran;
          return m[1] === 'max' ? surface <= Number(m[2]) : surface >= Number(m[2]);
        };
        const r = regles
          .filter(
            (x) => applique(x.contexte) && taille(x.corps) !== undefined && nomme(x.prelude, cls),
          )
          .at(-1);
        const rendu = Math.round(px(r && taille(r.corps), s) * echelle * 10) / 10;
        const texte = px(dernier(corps, 'font-size', s), s);
        if (!(rendu >= texte)) fautes.push(`${cls} a ${ecran} px : ${rendu} contre ${texte}`);
      }
    return fautes;
  }

  it('A4 bis : un mot de dessin qui porte l idee vaut le corps a chaque largeur ; trois familles plus petites, jamais sous 14 px (temoins vus)', () => {
    const base =
      '[data-formation] :is(.fx-carte, .fx-fin, .fx-module, .fx-seance) {\n  --fx-sch-petit: 15px;\n  --fx-sch-courant: 15px;\n}\n' +
      '[data-formation] .fx-carte {\n  --fx-sch-courant: 17px;\n  --fx-sch-fort: 19px;\n}\n' +
      '[data-formation] .fx-carte-texte p {\n  font-size: 17px;\n}\n';
    const petit = '[data-formation] .fx-arene-mot {\n  font-size: var(--fx-sch-petit);\n}\n';
    const commun =
      '[data-formation] .fx-carte :is(.fx-arene-mot, .fx-sim-faits dt) {\n  font-size: var(--fx-sch-courant);\n}\n';
    const recul = '[data-formation] .fx-recul-dessin text';
    // Witnesses: a word of a drawing at the small token ; the same word raised by a rule of the card, written before
    // it (the card wins, as in the browser) ; a credit under 14 px ; a grid token lowered under a width ; the drawn
    // text the real browser read at 14.3 px at 320 (20 units on a 214 px surface).
    expect(petitsMots(base + petit)).toContain('.fx-arene-mot des 0 px : 15 contre 17');
    const leve = petitsMots(base + commun + petit);
    expect(leve.filter((f) => /^\.fx-(arene-mot|sim-faits dt) /.test(f))).toEqual([]);
    expect(
      petitsMots(base + '[data-formation] .fx-vingt-credit {\n  font-size: 13px;\n}\n'),
    ).toContain('(b) .fx-vingt-credit des 0 px : 13 sous 14');
    expect(
      petitsMots(
        base +
          '@container fx-surface (max-width: 253px) {\n  [data-formation] .fx-carte .fx-cases-grille {\n    --fx-sch-courant: 15px;\n  }\n}\n',
      ),
    ).toContain(
      '@container fx-surface (max-width: 253px) [data-formation] .fx-carte .fx-cases-grille : --fx-sch-courant 15px contre 17',
    );
    expect(
      petitsMots(
        base +
          `${recul} {\n  font-size: var(--fx-sch-petit);\n}\n` +
          `@container fx-surface (max-width: 299px) {\n  ${recul} {\n    font-size: 20px;\n  }\n}\n`,
      ),
    ).toContain('.fx-recul-dessin text a 320 px : 14.3 contre 17');
    // The real sheet: every word that carries the idea at the running text, every label allowed at 14 px at least.
    expect(petitsMots(SANS_COMMENTAIRES)).toEqual([]);
  });

  /**
   * Nine lowerings an earlier control let through, each added to the real sheet as a rule. Each one is one fault,
   * said where it stands.
   */
  const V = '[data-formation] .fx-carte .fx-cases-case .fx-cases-verdict';
  const dans = (contexte: string, sel: string, decl: string) =>
    `${contexte} {\n  ${sel} {\n    ${decl}\n  }\n}\n`;
  const BAISSES = [
    [
      'H1',
      dans('@media (width < 360px)', V, 'font-size: 15px;'),
      `sous une largeur : @media (width < 360px) ${V} font-size 15px`,
    ],
    [
      'H2',
      dans('@container fx-surface (max-inline-size: 253px)', V, 'font-size: 15px;'),
      `sous une largeur : @container fx-surface (max-inline-size: 253px) ${V} font-size 15px`,
    ],
    [
      'H3',
      dans('@media (max-width: 359.98px)', V, 'font-size: 15px;'),
      `sous une largeur : @media (max-width: 359.98px) ${V} font-size 15px`,
    ],
    [
      'H4',
      dans('@media (max-width: 22.4em)', V, 'font-size: 15px;'),
      `sous une largeur : @media (max-width: 22.4em) ${V} font-size 15px`,
    ],
    [
      'H5',
      dans(
        '@media (max-width: 479px)',
        '[data-formation] .fx-carte .fx-partir-plaque',
        'font: 600 12px/1.3 sans-serif;',
      ),
      'sous une largeur : @media (max-width: 479px) [data-formation] .fx-carte .fx-partir-plaque font 600 12px/1.3 sans-serif',
    ],
    [
      'H6',
      dans(GRILLE.contexte, '[data-formation] .fx-carte .fx-cases-axe', '--fx-sch-petit: 11px;'),
      `sous une largeur : ${GRILLE.contexte} [data-formation] .fx-carte .fx-cases-axe`,
    ],
    [
      'H7',
      `${GRILLE.contexte} {\n  [data-formation] .fx-carte .fx-sim-faits {\n    --fx-sch-courant: 12px\n  }\n}\n`,
      `sous une largeur : ${GRILLE.contexte} [data-formation] .fx-carte .fx-sim-faits`,
    ],
    ['H8', `${V} {\n  font-size: 15px;\n}\n`, `dans la carte : ${V} font-size 15px`],
    [
      'H9',
      dans('@media (pointer: coarse)', V, 'font-size: 14px;'),
      `dans un contexte : @media (pointer: coarse) ${V} font-size 14px`,
    ],
  ] as const;
  it.each(BAISSES)(
    'une baisse laissee passer aux tours 2 et 3 est une faute : %s (temoin vu rouge)',
    (_nom, regle, faute) => {
      expect(ecarts(`${SANS_COMMENTAIRES}\n${regle}`)).toEqual([faute]);
    },
  );

  // A raise in a context was once said "hors de la carte", and no test held it.
  it('une hausse ecrite autrement que celle du seuil large est refusee, et dite ou elle est (m1, temoins vus rouges)', () => {
    const hausse = dans(
      '@container fx-surface (min-width: 640px)',
      '[data-formation] .fx-carte .fx-partir',
      '--fx-sch-fort: 21px;',
    );
    expect(ecarts(`${SANS_COMMENTAIRES}\n${hausse}`)).toEqual([
      'dans un contexte : @container fx-surface (min-width: 640px) [data-formation] .fx-carte .fx-partir',
    ]);
    const baisse = dans(
      '@media (min-width: 1024px)',
      '[data-formation] .fx-carte',
      '--fx-sch-petit: 12px;',
    );
    expect(ecarts(`${SANS_COMMENTAIRES}\n${baisse}`)).toEqual([
      'dans un contexte : @media (min-width: 1024px) [data-formation] .fx-carte',
    ]);
  });

  it('sous 480 px, les trois empreintes a laisser partir et les faits du simulateur tiennent sur une colonne ; au-dessus, leurs trois colonnes restent (m2, temoin vu rouge)', () => {
    const sels = ['[data-formation] .fx-partir-liste', '[data-formation] .fx-sim-faits'];
    const lu = (contexte: string, attendu: string) =>
      sels.filter((s) => !corpsExact(SANS_COMMENTAIRES, s, contexte).includes(attendu));
    expect(lu('@media (max-width: 479px)', 'grid-template-columns: minmax(0, 1fr);')).toEqual([]);
    expect(lu('', 'grid-template-columns: repeat(3, minmax(0, 1fr));')).toEqual([]);
  });

  /**
   * A SENTENCE of a drawing, one that says what to do or carries the
   * idea, reads like the running text, in size and in colour. A label of an axis, a row or a legend may stay at 14 or
   * 15 px: none is listed here. Card 7 sorted word by word: these five are its sentences ;
   * its other small words are labels (`.fx-sim-faits dt`, `.fx-cases-axe`, `.fx-cases-rang`), buttons and the licence
   * credit of the chart.
   */
  const PHRASES = [
    '.fx-carte-schema-consigne',
    '.fx-sim-champ-aide',
    '.fx-sim-avertissement',
    '.fx-vingt-etape p',
    '.fx-vingt-prediction legend',
  ];
  const nomme = (s: string, ph: string) =>
    s.replace(/\[data-[\w-]+\]$/, '').endsWith(` ${ph}`) ||
    (/:is\(([^()]*)\)$/.exec(s)?.[1]?.split(', ') ?? []).includes(ph);
  /** Every fault: a sentence without its one rule of the card, that rule off the running text, or any other rule that
   *  gives the sentence another size or colour (its base rule, less specific than the card's, excepted). */
  function phrasesAEcart(css: string): string[] {
    const regles = reglesDe(css);
    const texte = regles.find((r) => r.prelude === CORPS && r.contexte === '')?.corps ?? '';
    const attendu = { 'font-size': 'var(--fx-sch-courant)', color: valeur(texte, 'color') };
    const fautes: string[] = [];
    for (const ph of PHRASES) {
      const touchent = regles.filter(
        (r) =>
          selecteurs(r.prelude).some((s) => nomme(s, ph)) &&
          (['font-size', 'color'] as const).some((p) => valeur(r.corps, p) !== undefined),
      );
      const carte = touchent.filter(
        (r) =>
          r.contexte === '' &&
          selecteurs(r.prelude).some(
            (s) => s.startsWith('[data-formation] .fx-carte ') && nomme(s, ph),
          ),
      );
      if (carte.length !== 1) {
        fautes.push(`${ph} : ${carte.length} regle(s) de la carte`);
        continue;
      }
      for (const r of touchent) {
        // Its base rules, at any threshold (the sheet keeps one at 1024 px for the module and the end), are less
        // specific than the card's and lose to it: they are not faults.
        if (r !== carte[0] && r.prelude === `[data-formation] ${ph}`) continue;
        for (const p of ['font-size', 'color'] as const) {
          const v = valeur(r.corps, p);
          if ((r === carte[0] || v !== undefined) && v !== attendu[p])
            fautes.push(`${ph} : ${r.contexte} ${r.prelude} ${p} ${v}`.replace(/\s+/g, ' '));
        }
      }
    }
    return fautes;
  }

  it('dans une carte, chaque phrase d un dessin vaut le corps en taille et en couleur ; les etiquettes n y entrent pas (temoins vus)', () => {
    const texte =
      '[data-formation] .fx-carte-texte p {\n  color: var(--fx-t1);\n  font-size: 17px;\n}\n';
    const carte = `[data-formation] .fx-carte :is(${PHRASES.join(', ')}) {\n  color: var(--fx-t1);\n  font-size: var(--fx-sch-courant);\n}\n`;
    // Witnesses: a label left at 15 px, a base rule at a threshold, no fault ; a rule as specific as the card's that greys
    // a sentence, one ; no rule of the card, five.
    expect(
      phrasesAEcart(
        texte +
          carte +
          '[data-formation] .fx-cases-axe {\n  font-size: 15px;\n}\n' +
          '@media (min-width: 1024px) {\n  [data-formation] .fx-carte-schema-consigne {\n    font-size: 17px;\n  }\n}\n',
      ),
    ).toEqual([]);
    const grise = phrasesAEcart(
      texte +
        carte +
        '@container fx-surface (min-width: 640px) {\n  [data-formation] .fx-carte .fx-sim-avertissement {\n    color: var(--fx-t2);\n  }\n}\n',
    );
    expect(grise).toHaveLength(1);
    expect(grise[0]).toMatch(/^\.fx-sim-avertissement : @container .* color var\(--fx-t2\)$/);
    expect(
      phrasesAEcart(
        texte + '[data-formation] .fx-carte-schema-consigne {\n  font-size: 15px;\n}\n',
      ),
    ).toEqual(PHRASES.map((ph) => `${ph} : 0 regle(s) de la carte`));
    expect(phrasesAEcart(SANS_COMMENTAIRES)).toEqual([]);
  });
});

describe('formation.css, les mots des schemas (passe des pages, etape D)', () => {
  it('ils se composent a l echelle du dessin, sinon Chromium les compose a la taille de l ecran, plus larges que leur boite', () => {
    const regle = /\[data-formation\] \.fx-schema-dessin text \{([^}]*)\}/.exec(CSS);
    expect(regle?.[1] ?? '').toMatch(/text-rendering: geometricPrecision;/);
  });
});

/**
 * The light drawn, not a dark inverted: the tokens of the drawn
 * light, white cards on the #f5f5f7 floor under a soft shadow, the dark covers framed, a white veil on a closed
 * vignette ; neutral in the dark, where the covers were made for black. Their shadows are swept by the one light and by
 * the no-glow guard above, which both read these two tokens.
 */
describe('formation.css, le clair dessine (visuel p9, vague 2)', () => {
  it('les jetons du clair : carte blanche sur le sol, ombre douce en deux couches, vignette cerclee, voile blanc', () => {
    expect([CLAIR['--fx-sol'], CLAIR['--fx-carte-fond']]).toEqual(['#f5f5f7', '#ffffff']);
    const couches = auPremierNiveau(CLAIR['--fx-carte-ombre'] ?? '');
    expect(couches).toHaveLength(2);
    // Black at 6 % at most in each layer: a shadow that draws the card, never a dark slab.
    expect(
      couches.map((c) => Number(/rgba\(0, 0, 0, ([\d.]+)\)$/.exec(c)?.[1] ?? 1) <= 0.06),
    ).toEqual([true, true]);
    expect(CLAIR['--fx-carte-bord']).toBe('rgba(0, 0, 0, 0.06)');
    expect(CLAIR['--fx-vignette-anneau']).toMatch(/^0 0 0 1px rgba\(255, 255, 255, 0\.6\), /);
    expect(CLAIR['--fx-voile-ferme']).toBe('rgba(255, 255, 255, 0.3)');
  });

  it('neutres dans le sombre : ni anneau, ni ombre de carte, ni voile ; une carte y est la matiere', () => {
    expect([
      SOMBRE['--fx-carte-ombre'],
      SOMBRE['--fx-vignette-anneau'],
      SOMBRE['--fx-voile-ferme'],
    ]).toEqual(['none', 'none', 'transparent']);
    expect(SOMBRE['--fx-carte-fond']).toBe(SOMBRE['--fx-matiere']);
  });

  it('un seul gris secondaire par theme : le jeton du second texte est t2, juge plus haut sur chaque fond', () => {
    for (const j of [SOMBRE, CLAIR]) expect(j['--fx-texte-2']).toBe('var(--fx-t2)');
  });

  it('la pile en clair : les cartes arriere se fondent dans le sol, un calque de sa couleur plus fort a chaque rang', () => {
    const voile = corpsExact(SANS_COMMENTAIRES, '.light [data-formation] .fx-pile-plaque::after');
    expect(voile).toMatch(/background: var\(--fx-sol\);/);
    const m = /opacity: calc\(([\d.]+) \+ var\(--fx-rang\) \* ([\d.]+)\);/.exec(voile);
    expect(m).not.toBeNull();
    const [base, pas] = [Number(m![1]), Number(m![2])];
    // The nearest card a third lighter at least, the farthest of three still seen (a fifth of it at least).
    expect([pas > 0, base + pas >= 0.3, Math.round((base + 3 * pas) * 100) <= 80]).toEqual([
      true,
      true,
      true,
    ]);
  });
});

describe('formation.css, le moment fort', () => {
  // On a screen only: a printed page never waits on a delay with its layers hidden.
  const PERMIS = '@media screen and (prefers-reduced-motion: no-preference)';
  const corps = (sel: string, contexte = PERMIS) =>
    corpsExact(SANS_COMMENTAIRES, sel, contexte).trim();

  it('ses calques paraissent l un apres l autre : chacun en 400 ms, enchaines, sans couche gardee apres la fin, retenus sous le pli', () => {
    expect(corps('[data-formation] .fx-moment img[data-partie]')).toBe(
      'animation: fx-moment-calque var(--fx-d-contenu) var(--fx-reponse) backwards;',
    );
    const n = Math.max(...Object.values(MOMENTS_ILLUSTRATION));
    for (let k = 1; k <= n + 1; k += 1)
      expect(corps(`[data-formation] .fx-moment img[data-partie='${k}']`), `calque ${k}`).toBe(
        k <= n ? `animation-delay: ${200 + 400 * (k - 1)}ms;` : '',
      );
    expect(
      reglesDe(SANS_COMMENTAIRES)
        .filter((r) => r.contexte === '@keyframes fx-moment-calque')
        .map((r) => `${r.prelude} {${r.corps.replace(/\s+/g, ' ')}}`),
    ).toEqual(['from { opacity: 0; }']);
    expect(
      corps(
        "[data-formation] .fx-moment[data-revele='attente'] img[data-partie]",
        '@media screen and (prefers-reduced-motion: no-preference)',
      ),
    ).toBe('opacity: 0; animation: none;');
  });

  it('l image tient dans la colonne de lecture : jamais plus large qu elle, centree par les marges de l en-tete large', () => {
    expect(corps('[data-formation] .fx-moment', '')).toContain(
      'width: min(100%, var(--fx-carte-colonne, 100%));',
    );
    expect(corps('[data-formation] .fx-moment', '')).not.toMatch(/(^|;) ?width: 100%;/);
    expect(
      corps('[data-formation] .fx-carte-tete > .fx-moment', '@media (min-width: 1024px)'),
    ).toBe('margin-bottom: 28px;');
    expect(corps('[data-formation] .fx-miroir > .fx-moment', '')).toBe('justify-self: center;');
  });
});

describe('formation.css, l exercice du graphique', () => {
  const regles = () => reglesDe(SANS_COMMENTAIRES).filter((r) => r.prelude.includes('.fx-vingt'));

  it('aucune couleur du marche dans ses regles : la case jamais rouge, le verdict en bleu', () => {
    expect(regles().length).toBeGreaterThan(5);
    const marche = regles().filter((r) => /--fx-(baisse|hausse)|#f23645|#089981/i.test(r.corps));
    expect(marche.map((r) => r.prelude)).toEqual([]);
    expect(
      corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-vingt-case dd:last-of-type'),
    ).toContain('color: var(--fx-bleu);');
  });

  it('ses gestes font 48 px de haut au moins : la suite, les vingt, et les deux choix de la prediction', () => {
    for (const sel of ['[data-formation] .fx-vingt-bouton', '[data-formation] .fx-vingt-choix']) {
      const h = /min-height: ([0-9]+)px;/.exec(corpsExact(SANS_COMMENTAIRES, sel))?.[1];
      expect(Number(h), sel).toBeGreaterThanOrEqual(48);
    }
  });
});

/**
 * V4-A7 (« lisible pour tous », WCAG 2.2 AA), what the sheet alone can prove: the marks that are not text hold 3:1 on
 * the raised matter too ; a field is found by its edge, the trace, never the filet alone (1.4.11) ; a field writes in
 * 16 px at least, so Safari never zooms on it ; the box of the step link is 24 px without moving its row (2.5.8) ; his
 * blue and t3 never colour a text on the raised matter (1.4.3). What only a browser sees (every text node at 4.5, the
 * text at 200 %, the spacing of 1.4.12, a focus under the bar) is measured by the real browser, not here.
 */

/** A colour laid over an opaque ground, as the screen composes it. */
const posee = (avant: Rgba, fond: Rgba): Rgba => [
  avant[3] * avant[0] + (1 - avant[3]) * fond[0],
  avant[3] * avant[1] + (1 - avant[3]) * fond[1],
  avant[3] * avant[2] + (1 - avant[3]) * fond[2],
  1,
];

/** The fields of the formation as the sheet dresses them: the element that carries the edge, the element that writes. */
const CHAMPS_BORD = [
  '.fx-question-zone',
  '.fx-question-lien-champ',
  '.fx-esma-champ input',
  '.fx-sim-champ-cadre',
];
const CHAMPS_TEXTE = [
  '.fx-question-zone',
  '.fx-question-lien-champ',
  '.fx-esma-champ input',
  '.fx-sim-champ',
];

/** Every rule one of whose selectors targets this element, in any state, theme or at-rule ; never a longer class. */
const reglesDuChamp = (sel: string) =>
  reglesDe(SANS_COMMENTAIRES).filter((r) =>
    selecteurs(r.prelude).some((s) => new RegExp(`(?:^|\\s)${echapper(sel)}(?![\\w-])`).test(s)),
  );

/** Each font size a body sets, in px ; another unit or a variable reads NaN, which no bound lets through. */
const taillesDe = (corps: string) =>
  [...corps.matchAll(/(?:^|[;\s])font(-size)?\s*:\s*([^;]+)/g)].map(([, seule, v]) => {
    const m = seule
      ? /^(\d+(?:\.\d+)?)px$/.exec(v!.trim())
      : /(?:^|\s)(\d+(?:\.\d+)?)px(?:\/|\s|$)/.exec(v!);
    return m ? Number(m[1]) : Number.NaN;
  });

/** The fields written in the screens of the formation (components and pages, tests aside): tag, type, class. */
function champsDesEcrans(): { ou: string; type: string; classe: string | null; esma: boolean }[] {
  const dossiers = [
    path.join(import.meta.dirname, '..', '..', 'components', 'pedagogie'),
    path.join(import.meta.dirname, 'formation'),
  ];
  return dossiers.flatMap((dossier) =>
    readdirSync(dossier, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))
      .flatMap((f) => {
        const texte = readFileSync(path.join(dossier, f), 'utf8');
        return [...texte.matchAll(/<(input|textarea)\b/g)].map((m) => {
          const fins = [texte.indexOf('/>', m.index), texte.indexOf('</textarea>', m.index)];
          const balise = texte.slice(m.index, Math.min(...fins.filter((i) => i >= 0)));
          return {
            ou: `${f} (${m[1]})`,
            type:
              m[1] === 'textarea' ? 'textarea' : (/\btype="([a-z]+)"/.exec(balise)?.[1] ?? 'text'),
            classe: /\bclassName="([^"]+)"/.exec(balise)?.[1] ?? null,
            esma: dansElement(texte, m.index, 'fx-esma-champ'),
          };
        });
      }),
  );
}

/**
 * Whether the tag at `index` sits inside the element that carries this class: that element opened before it and not
 * closed between, its own tag counted (a field laid just after it, outside, is not dressed by its rule).
 */
function dansElement(texte: string, index: number | undefined, classe: string): boolean {
  if (index === undefined) return false;
  const attribut = texte.lastIndexOf(`className="${classe}"`, index);
  const nom = attribut < 0 ? undefined : /<([a-z]+)\b[^<]*$/.exec(texte.slice(0, attribut))?.[1];
  if (!nom) return false;
  const entre = texte.slice(attribut, index);
  const ouverts = entre.split(new RegExp(`<${nom}\\b`)).length - 1;
  const fermes = entre.split(`</${nom}>`).length - 1;
  return fermes <= ouverts;
}

const RELEVEE =
  /(?:^|[;\s])background(?:-color)?\s*:\s*var\(--fx-(?:matiere-2|plan-fond|releve-fond)\)/;
const TEINTE_FAIBLE = /(?:^|[;\s])color\s*:\s*var\(--fx-(?:bleu|t3)\)/;

/** The classes of the element a selector paints: its last compound, brackets and parentheses kept whole. */
function classesDuSujet(sel: string): string[] {
  let profondeur = 0;
  let debut = 0;
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i]!;
    if (ch === '(' || ch === '[') profondeur++;
    else if (ch === ')' || ch === ']') profondeur--;
    else if (profondeur === 0 && /[\s>+~]/.test(ch)) debut = i + 1;
  }
  return [...sel.slice(debut).matchAll(/\.fx-[\w-]+/g)].map((m) => m[0]);
}

/**
 * The selectors of a sheet that colour a text in his blue or in t3 on the raised matter (the token, or the planes of
 * a card that take it in the dark): in the same rule as the ground, or inside an element that has it, its own ground
 * unset. Not a text: an icon (an svg), an inactive control (1.4.3 exempts it), or a mark listed with its proof.
 * Its bound: it sees a raised ground set in the same rule, or by a class its selector names. A raised ground that comes
 * from an ancestor the selector does not name (classes laid together in the JSX), or one painted by background-image
 * (`.fx-schema-case[data-cle]`: the card's ground plus 8 % of his blue), is not seen here: the real browser measures it.
 */
function textesFaiblesSurRelevee(texte: string, icones: readonly string[]): string[] {
  const regles = reglesDe(texte);
  const relevees = new Set(
    regles
      .filter((r) => RELEVEE.test(r.corps))
      .flatMap((r) => selecteurs(r.prelude).flatMap(classesDuSujet)),
  );
  return regles
    .filter((r) => TEINTE_FAIBLE.test(r.corps))
    .flatMap((r) =>
      selecteurs(r.prelude).filter((sel) => {
        if (/(?:^|[\s>+~])svg(?![\w-])/.test(sel) || /:disabled|\[aria-disabled/.test(sel))
          return false;
        if (icones.includes(sel.replace(/\s+/g, ' '))) return false;
        if (RELEVEE.test(r.corps)) return true;
        if (/(?:^|[;\s])background(?:-color)?\s*:/.test(r.corps)) return false;
        return [...relevees].some((c) => new RegExp(`${echapper(c)}(?![\\w-])`).test(sel));
      }),
    );
}

/** Each set of tokens a screen may draw with: the four themes, and a reduced transparency alone or with more contrast. */
const VARIANTES: Record<string, Jetons> = {
  ...THEMES,
  'sombre, transparence reduite': { ...SOMBRE, ...bloc('JETONS-SOMBRE-OPAQUE') },
  'clair, transparence reduite': { ...CLAIR, ...bloc('JETONS-CLAIR-OPAQUE') },
  'sombre, contraste accru et transparence reduite': {
    ...SOMBRE,
    ...bloc('JETONS-SOMBRE-PLUS'),
    ...bloc('JETONS-SOMBRE-OPAQUE'),
    ...bloc('JETONS-SOMBRE-PLUS-OPAQUE'),
  },
  'clair, contraste accru et transparence reduite': {
    ...CLAIR,
    ...bloc('JETONS-CLAIR-PLUS'),
    ...bloc('JETONS-CLAIR-OPAQUE'),
    ...bloc('JETONS-CLAIR-PLUS-OPAQUE'),
  },
};

/** The colour that draws an edge in a body: a border (never its radius, width or style), or a ring of inset shadow. */
const couleursDeBord = (corps: string): string[] => [
  ...[
    ...corps.matchAll(
      /(?:^|[;\s])border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?\s*:\s*([^;]+)/g,
    ),
  ].map(([, v]) => {
    const c =
      /var\(--fx-[\w-]+\)|#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(?:transparent|currentcolor)\b/i.exec(
        v!,
      );
    return c ? c[0] : /^(?:none|0)$/.test(v!.trim()) ? 'transparent' : v!.trim();
  }),
  ...[...corps.matchAll(/(?:^|[;\s])box-shadow\s*:\s*([^;]+)/g)].flatMap(([, v]) =>
    auPremierNiveau(v!).flatMap(
      (ombre) => /^inset\s+0\s+0\s+0\s+[\d.]+px\s+(.+)$/.exec(ombre.trim())?.[1] ?? [],
    ),
  ),
];

/**
 * Each colour a value may take in these tokens ; a token declared outside the blocks (a plane of a card) is read at
 * every place it is declared. Null when one of them cannot be read: an edge the test cannot judge is refused.
 */
function teintes(v: string, j: Jetons): Rgba[] | null {
  const nom = /^var\((--fx-[\w-]+)\)$/.exec(v.trim())?.[1];
  if (nom) {
    const valeurs =
      j[nom] !== undefined
        ? [j[nom]!]
        : [
            ...SANS_COMMENTAIRES.matchAll(
              new RegExp(`(?<![\\w-])${echapper(nom)}\\s*:\\s*([^;]+);`, 'g'),
            ),
          ].map((m) => m[1]!.trim());
    const lues = valeurs.map((x) => teintes(x, j));
    return valeurs.length > 0 && lues.every((l) => l !== null) ? lues.flatMap((l) => l!) : null;
  }
  if (v.trim() === 'transparent') return [[0, 0, 0, 0]];
  try {
    return [couleur(v.trim())];
  } catch {
    return null;
  }
}

describe('formation.css, lisible pour tous', () => {
  it('t3 et la trace tiennent 3:1 sur la matiere relevee et sur une carte, dans les quatre themes et en transparence reduite', () => {
    const variantes = VARIANTES;
    const sous = Object.entries(variantes).flatMap(([theme, j]) =>
      ['t3', 'trace'].flatMap((marque) =>
        ['sol', 'matiere', 'matiere-2', 'carte-fond'].flatMap((fond) => {
          const r = contraste(lire(j, marque), lire(j, fond));
          return r >= 3 ? [] : [`${theme} : ${marque} sur ${fond} ${r.toFixed(2)}`];
        }),
      ),
    );
    expect(Object.keys(variantes)).toHaveLength(8);
    expect(sous).toEqual([]);
  });

  it('contraste accru et transparence reduite ensemble : chaque jeton du contraste accru garde sa valeur, pleine', () => {
    for (const theme of ['SOMBRE', 'CLAIR'] as const) {
      const base = theme === 'SOMBRE' ? SOMBRE : CLAIR;
      const plus = bloc(`JETONS-${theme}-PLUS`);
      const ensemble =
        VARIANTES[
          `${theme === 'SOMBRE' ? 'sombre' : 'clair'}, contraste accru et transparence reduite`
        ]!;
      const sol = lire(base, 'sol');
      const ecarts = Object.entries(plus).flatMap(([jeton, valeur]) => {
        // Solid: itself ; translucent: the same colour laid on the floor, so the edge keeps its strength.
        const attendu = posee(couleur(valeur), sol).map(Math.round);
        const lu = couleur(ensemble[jeton]!);
        return lu.every((x, i) => x === attendu[i])
          ? []
          : [`${theme} ${jeton} : ${ensemble[jeton]} pour ${valeur}`];
      });
      expect(Object.keys(plus)).toContain('--fx-trace');
      expect(ecarts).toEqual([]);
    }
    expect(SANS_COMMENTAIRES).toMatch(
      /@media \(prefers-reduced-transparency: reduce\)[\s\S]*?@media \(prefers-contrast: more\) and \(prefers-reduced-transparency: reduce\)/,
    );
  });

  it('un champ se trouve par son bord : la trace a 3:1, jamais le filet seul', () => {
    for (const sel of CHAMPS_BORD) {
      const corps = corpsExact(SANS_COMMENTAIRES, `[data-formation] ${sel}`);
      expect([sel, /(?:^|[;\s])border: 1px solid var\(--fx-trace\);/.test(corps)]).toEqual([
        sel,
        true,
      ]);
    }
    // No rule of a field (a state, a theme, a query), nor any rule of a bare input or textarea, draws an edge under
    // 3:1 on the grounds a field sits on, in any set of tokens: judged by its colour, never by its name (a filet, a
    // translucent rgba, the transparent edge of a plane are all refused). Its own text colour (currentColor) is held
    // to 4.5 by the pairs ; the system colours of forced colours are the browser's.
    const touchees = [
      ...CHAMPS_BORD.flatMap(reglesDuChamp),
      ...reglesDe(SANS_COMMENTAIRES).filter((r) =>
        /(?:^|[\s>+~(,])(?:input|textarea|select)(?![\w-])/.test(r.prelude),
      ),
    ];
    expect(touchees.length).toBeGreaterThan(8);
    const bordsFaibles = (regles: typeof touchees) =>
      regles
        .filter((r) => !/forced-colors/.test(r.contexte))
        .flatMap((r) =>
          couleursDeBord(r.corps)
            .filter((c) => !/^currentcolor$/i.test(c))
            .flatMap((c) =>
              Object.entries(VARIANTES)
                .filter(
                  ([nom]) => !r.prelude.trim().startsWith('.light') || nom.startsWith('clair'),
                )
                .flatMap(([nom, j]) => {
                  const ts = teintes(c, j);
                  if (!ts) return [`${r.prelude.trim()} : ${c} illisible (${nom})`];
                  return ts.flatMap((t) =>
                    ['matiere', 'matiere-2', 'carte-fond'].flatMap((f) => {
                      const fond = lire(j, f);
                      const k = contraste(posee(t, fond), fond);
                      return k >= 3
                        ? []
                        : [`${r.prelude.trim()} : ${c} sur ${f} ${k.toFixed(2)} (${nom})`];
                    }),
                  );
                }),
            ),
        );
    expect(touchees.flatMap((r) => couleursDeBord(r.corps)).length).toBeGreaterThanOrEqual(8);
    expect(bordsFaibles(touchees)).toEqual([]);
    // Witnesses of the sweep: a translucent edge, the filet and the transparent plane are seen ; the trace is not.
    const temoin = reglesDe(
      [
        '[data-formation] .fx-t:focus { border-color: rgba(255, 255, 255, 0.2); }',
        '[data-formation] .fx-t[data-x] { transition: none; border-color: var(--fx-filet); }',
        '[data-formation] .fx-t[data-y] { border: 1px solid var(--fx-plan-bord); }',
        '[data-formation] .fx-t[data-z] { box-shadow: inset 0 0 0 1px var(--fx-filet), var(--fx-elev-1); }',
        '[data-formation] .fx-t { border: 1px solid var(--fx-trace); border-radius: 12px; }',
      ].join('\n'),
    );
    expect([...new Set(bordsFaibles(temoin).map((l) => l.split(' : ')[0]))]).toEqual([
      '[data-formation] .fx-t:focus',
      '[data-formation] .fx-t[data-x]',
      '[data-formation] .fx-t[data-y]',
      '[data-formation] .fx-t[data-z]',
    ]);
    // Why: the filet laid on the grounds a field sits on stays under 3:1 in both themes ; the trace holds (test above).
    for (const [nom, j] of [
      ['sombre', SOMBRE],
      ['clair', CLAIR],
    ] as const)
      for (const fond of ['matiere', 'matiere-2', 'carte-fond']) {
        const f = lire(j, fond);
        const r = contraste(posee(couleur(j['--fx-filet']!), f), f);
        expect([nom, fond, r < 3]).toEqual([nom, fond, true]);
      }
  });

  it('chaque champ de saisie des ecrans de la formation est un des champs que la feuille habille', () => {
    // A range writes nothing: the ruler of a drawing is dressed by its own rule (tenue.tsx), never as a field.
    const champs = champsDesEcrans().filter(
      (c) => !['radio', 'hidden', 'checkbox', 'range'].includes(c.type),
    );
    expect(champs.length).toBeGreaterThanOrEqual(5);
    const connus = new Set([
      'fx-question-zone',
      'fx-question-lien-champ',
      'fx-sim-champ',
      'fx-fin-phrase',
    ]);
    const inconnus = champs.filter((c) => !(c.classe ? connus.has(c.classe) : c.esma));
    // A scene has no field of its own: he writes in the field of the card.
    expect(inconnus.map((c) => c.ou)).toEqual([]);
    // Witness: a field inside the element of the class is dressed ; one laid just after it, outside, is not.
    const jsx =
      '<span className="fx-esma-champ">\n<input id={a} />\n<span>x</span>\n</span>\n<input id={b} />';
    expect(
      [...jsx.matchAll(/<input\b/g)].map((m) => dansElement(jsx, m.index, 'fx-esma-champ')),
    ).toEqual([true, false]);
    expect(dansElement('<input id={c} />', 0, 'fx-esma-champ')).toBe(false);
  });

  it('un champ ecrit en 16 px au moins dans chaque regle qui le touche : Safari ne zoome pas au focus sur telephone', () => {
    for (const sel of CHAMPS_TEXTE) {
      const tailles = reglesDuChamp(sel).flatMap((r) => taillesDe(r.corps));
      expect([sel, tailles.length > 0]).toEqual([sel, true]);
      expect([sel, tailles.filter((t) => !(t >= 16))]).toEqual([sel, []]);
    }
    // Witnesses of the reading: a shorthand size is read, a variable is refused, a long property is no size.
    expect(taillesDe('font: 600 15px/1 var(--fx-police);')).toEqual([15]);
    expect(taillesDe('font-size: var(--fx-sch-courant);').map(Number.isNaN)).toEqual([true]);
    expect(taillesDe('font-variant-numeric: tabular-nums; font-size: 16px;')).toEqual([16]);
  });

  it('le lien d une etape a une boite de 24 px au moins sans deplacer sa rangee ; sa cible reste la rangee entiere', () => {
    const lien = corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-etape-lien');
    const ligne = Number(
      /line-height: (\d+)px;/.exec(
        corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-etape-nom'),
      )?.[1],
    );
    const haut = Number(/padding-block: (\d+)px;/.exec(lien)?.[1] ?? 0);
    const marge = Number(/margin-block: (-?\d+)px;/.exec(lien)?.[1] ?? 0);
    expect(ligne).toBe(22);
    expect(ligne + 2 * haut).toBeGreaterThanOrEqual(24);
    // The negative margin gives the padding back: the row's track keeps the 22 px of the line.
    expect(marge + haut).toBe(0);
    expect(lien).not.toMatch(/(?:^|[;\s])(?:min-|max-)?(?:height|block-size)\s*:/);
    expect(corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-etape-lien::after')).toMatch(
      /position: absolute; inset: 0;/,
    );
    const rangee = /min-height: (\d+)px;/.exec(
      corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-etape'),
    );
    expect(Number(rangee?.[1])).toBeGreaterThanOrEqual(52);
  });

  it('la case cle de la grille : chaque mot bleu tient 4,5:1 sur sa teinte, dans les quatre themes et en transparence reduite', () => {
    const CASE = '[data-formation] .fx-schema-case[data-cle]';
    const regle = (sel: string) => corpsExact(SANS_COMMENTAIRES, sel);
    const encre = (sel: string) => /(?:^|[;\s])color: var\(--fx-([\w-]+)\);/.exec(regle(sel))?.[1];
    /** The share of his blue in the tint of the cell, the ground of its words. */
    const deLaCase =
      Number(
        /background-image: linear-gradient\(color-mix\(in srgb, var\(--fx-bleu\) (\d+)%, transparent\) 0 0\);/.exec(
          regle(CASE),
        )?.[1],
      ) / 100;
    // [what, the rule that gives its colour] ; no word of the cell has a ground of its own.
    const mots = [
      ['etiquette', `${CASE} .fx-bougies-etiquette[data-touche]`],
      ['puce', `${CASE} .fx-schema-puce`],
      ['verdict', CASE],
    ] as const;
    expect(deLaCase).toBe(0.1);
    expect(
      reglesDe(SANS_COMMENTAIRES).filter(
        (r) =>
          /\.fx-schema-(?:verdict|puce)/.test(r.prelude) &&
          /(?:^|[;\s])background(?:-[a-z]+)?\s*:/.test(r.corps),
      ),
    ).toEqual([]);
    expect(mots.map(([quoi, sel]) => [quoi, encre(sel)])).toEqual(
      mots.map(([quoi]) => [quoi, 'bleu-texte']),
    );
    // The verdict takes the colour of its cell: no rule of its own gives it another.
    expect(
      reglesDe(SANS_COMMENTAIRES).filter(
        (r) => r.prelude.includes('.fx-schema-verdict') && /(?:^|[;\s])color\s*:/.test(r.corps),
      ),
    ).toEqual([]);
    const rapport = (j: Jetons, texte: string) => {
      const bleu = lire(j, 'bleu');
      const ligne = posee([bleu[0], bleu[1], bleu[2], deLaCase], lire(j, 'sol'));
      return contraste(lire(j, texte), ligne);
    };
    // His blue words, and the two that stay in the second grey (a level not touched, the condition of the verdict).
    const faibles = Object.entries(VARIANTES).flatMap(([theme, j]) =>
      ['bleu-texte', 't2'].flatMap((encreDuMot) => {
        const r = rapport(j, encreDuMot);
        return r >= 4.5 ? [] : [`${theme} : ${encreDuMot} ${r.toFixed(2)}`];
      }),
    );
    expect(Object.keys(VARIANTES)).toHaveLength(8);
    expect(faibles).toEqual([]);
    // Witness: his plain blue is under the 4.5 of a text on the same tint.
    expect(rapport(CLAIR, 'bleu')).toBeLessThan(4.5);
  });

  it('les deux liens du credit du graphique : une boite de 24 px, entiere sur sa ligne', () => {
    const lien = corpsExact(SANS_COMMENTAIRES, '[data-formation] .fx-vingt-credit a');
    // An inline link keeps the height of its glyphs (17 px) whatever its height says: the box comes first.
    expect(lien).toMatch(/(?:^|[;\s])display: inline-block;/);
    expect(Number(/(?:^|[;\s])min-height: (\d+)px;/.exec(lien)?.[1])).toBeGreaterThanOrEqual(24);
    expect(Number(/(?:^|[;\s])line-height: (\d+)px;/.exec(lien)?.[1])).toBeGreaterThanOrEqual(24);
  });

  it('ni le bleu ni t3 ne colorent un texte sur la matiere relevee, ou ils restent sous 4,5 pour 1', () => {
    // The rule is not empty: on the raised matter of the dark theme, both stay under the 4.5 of a text.
    for (const t of ['bleu', 't3'])
      expect(contraste(lire(SOMBRE, t), lire(SOMBRE, 'matiere-2'))).toBeLessThan(4.5);
    // The one mark allowed, with its proof: the marker of a step done holds its icon only (parcours-vue.tsx).
    const REPERE = "[data-formation] .fx-etape[data-etat='faite'] .fx-etape-repere";
    const vue = readFileSync(
      path.join(import.meta.dirname, '..', '..', 'components', 'pedagogie', 'parcours-vue.tsx'),
      'utf8',
    );
    expect(vue).toMatch(
      /<span className="fx-etape-repere" aria-hidden>\s*\{Icone \? <Icone[^>]*\/> : null\}\s*<\/span>/,
    );
    expect(textesFaiblesSurRelevee(SANS_COMMENTAIRES, [REPERE])).toEqual([]);
    // Witnesses: a text inside the raised matter is seen ; an icon, an inactive control and a text on its own ground are not.
    const temoin = [
      '[data-formation] .fx-temoin { background: var(--fx-matiere-2); }',
      '[data-formation] .fx-temoin .fx-temoin-texte { color: var(--fx-bleu); }',
      '[data-formation] .fx-temoin svg { color: var(--fx-t3); }',
      '[data-formation] .fx-temoin:disabled { color: var(--fx-t3); }',
      '[data-formation] .fx-temoin .fx-temoin-autre { background: var(--fx-sol); color: var(--fx-t3); }',
      '[data-formation] .fx-temoin-plan { background: var(--fx-plan-fond); color: var(--fx-t3); }',
    ].join('\n');
    expect(textesFaiblesSurRelevee(temoin, [])).toEqual([
      '[data-formation] .fx-temoin .fx-temoin-texte',
      '[data-formation] .fx-temoin-plan',
    ]);
  });
});
