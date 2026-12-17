import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Modules 2 to 5, what the sheet alone decides: one table, one reader. A row says: this selector, in this context, gives
 * this property that value. A row whose selector is gone is red too: a check never speaks of a dead name.
 * How a rule is grouped or cut on its lines changes nothing: every `:is()` and every comma is opened before it is read.
 */
const CSS = readFileSync(path.join(import.meta.dirname, 'formation.css'), 'utf8');
const DEBUT = '/* MODULES 2 A 5 debut */';
const FIN = '/* MODULES 2 A 5 fin */';
const sansNotes = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const BLOC = sansNotes(CSS.slice(CSS.indexOf(DEBUT) + DEBUT.length, CSS.indexOf(FIN)));

interface Regle {
  readonly contexte: string;
  readonly selecteurs: readonly string[];
  readonly declarations: ReadonlyMap<string, string>;
}
const serre = (s: string) =>
  s.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();

/** Cut at this mark, never inside a pair of brackets or of quotes. */
function couper(texte: string, marque: string): string[] {
  const out: string[] = [];
  let [debut, fond, citation] = [0, 0, ''];
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i]!;
    if (citation) citation = c === citation ? '' : citation;
    else if (c === "'" || c === '"') citation = c;
    else if ('([{'.includes(c)) fond++;
    else if (')]}'.includes(c)) fond--;
    else if (c === marque && fond === 0) {
      out.push(texte.slice(debut, i));
      debut = i + 1;
    }
  }
  return [...out, texte.slice(debut)].map(serre).filter(Boolean);
}
/** Every `:is()` opened: one selector for each of what it holds. */
function ouvrir(selecteur: string): string[] {
  const i = selecteur.indexOf(':is(');
  if (i < 0) return [serre(selecteur)];
  let [fin, fond] = [i + 4, 1];
  for (; fond > 0; fin++) fond += selecteur[fin] === '(' ? 1 : selecteur[fin] === ')' ? -1 : 0;
  return couper(selecteur.slice(i + 4, fin - 1), ',').flatMap((un) =>
    ouvrir(selecteur.slice(0, i) + un + selecteur.slice(fin)),
  );
}
function reglesDe(texte: string): Regle[] {
  const out: Regle[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < texte.length; i++) {
    if (texte[i] === '{') {
      ouvertes.push(serre(texte.slice(debut, i)));
      debut = i + 1;
    } else if (texte[i] === '}') {
      const prelude = ouvertes.pop() ?? '';
      if (!prelude.startsWith('@'))
        out.push({
          contexte: ouvertes.join(' '),
          selecteurs: couper(prelude, ',').flatMap(ouvrir),
          declarations: new Map(
            couper(texte.slice(debut, i), ';').map((d) => {
              const k = d.indexOf(':');
              return [d.slice(0, k).trim(), serre(d.slice(k + 1))] as const;
            }),
          ),
        });
      debut = i + 1;
    }
  }
  return out;
}
const REGLES = reglesDe(BLOC);

/** Where a rule is read: everywhere, or in one of these. */
const OU = {
  partout: '',
  papier: '@media print',
  forcees: '@media (forced-colors: active)',
  sansScript: '@media (scripting: none)',
  large: '@container fx-surface (min-width: 640px)',
  tableau: '@container fx-surface (min-width: 780px)',
  etroit: '@container fx-surface (max-width: 299px)',
} as const;
/** What a value must be when its figures are free: ink and never blue ; a colour of the system ; nothing said at all. */
const ENCRE = 'encre';
const SYSTEME = 'systeme';
const RIEN = 'rien';
const tient = (valeur: string | undefined, attendu: string) => {
  if (attendu === RIEN) return valeur === undefined;
  if (valeur === undefined) return false;
  if (attendu === ENCRE) return /var\(--fx-t[12]\)/.test(valeur) && !valeur.includes('--fx-bleu');
  if (attendu === SYSTEME) return /\b(?:CanvasText|Highlight|GrayText)\b/.test(valeur);
  return valeur === attendu;
};

type Rangee = readonly [selecteur: string, ou: keyof typeof OU, propriete: string, attendu: string];
const pour = (
  selecteurs: readonly string[],
  ou: keyof typeof OU,
  propriete: string,
  attendu: string,
): Rangee[] => selecteurs.map((s) => [s, ou, propriete, attendu] as const);
const BASE = ".fx-pf-scene[data-scene='base']";
const NIVEAU = ['base', 'limite'].map((n) => `.fx-pf-niveau[data-niveau='${n}']`);
const LUE = ".fx-bougies.fx-lue[data-part='lue']";
const LARGE = '.fx-regles-modele > tr:first-child > td[data-large]';

const TABLE: readonly Rangee[] = [
  // Paper: a drawing stays on one page with its words, its light is printed, the hand is not.
  ...pour(
    '.fx-souffle .fx-escalier .fx-ecart .fx-mesurer .fx-camps .fx-pommes .fx-doubles .fx-reporte .fx-terrain .fx-large .fx-pf .fx-regles .fx-face .fx-gap .fx-stops .fx-alerte'.split(
      ' ',
    ),
    'papier',
    'break-inside',
    'avoid',
  ),
  ['.fx-m4-champ', 'partout', 'break-inside', 'avoid'],
  ...pour(
    '.fx-m4-champ .fx-camps-conviction .fx-pf-scene .fx-stops-champ .fx-alerte-champ .fx-gap-champ .fx-regles-modele'.split(
      ' ',
    ),
    'partout',
    'print-color-adjust',
    'exact',
  ),
  ['.fx-face-rangee > td', 'partout', 'print-color-adjust', 'exact'],
  ...pour(['.fx-m25b-dessin', '.fx-large-dessin'], 'papier', 'print-color-adjust', 'exact'),
  ...pour(['.fx-main-fil', '.fx-main-halo'], 'papier', 'display', 'none'),
  [`${BASE} .fx-pf-lumiere`, 'papier', 'mask-image', 'var(--fx-pf-bords)'],
  [LUE, 'papier', 'mask-image', 'none'],
  // His blue is what he holds, decides or sets ; the market's and the firm's are ink.
  ...pour(
    [
      `${BASE} [data-arret='eteint']`,
      `${BASE} [data-arret='eteint-loin']`,
      ".fx-pf-scene[data-scene='chemin'] [data-arret='garde']",
    ],
    'partout',
    'stop-color',
    ENCRE,
  ),
  ...pour(
    ['.fx-pf-niveau', ...NIVEAU, '.fx-pf-cloture', '.fx-large-zone', '.fx-pommes-zone'],
    'partout',
    'background',
    ENCRE,
  ),
  ['.fx-stops-zone', 'partout', 'background', ENCRE],
  [".fx-pf-avenir [data-trait='avenir']", 'partout', 'stroke', ENCRE],
  ['.fx-souffle-mots', 'partout', 'color', ENCRE],
  [".fx-souffle-mots[data-rang='souffle']", 'partout', 'color', RIEN],
  ['.fx-doubles-w > path', 'partout', 'stroke', ENCRE],
  [
    '.fx-alerte-niveau',
    'partout',
    'background',
    'linear-gradient(90deg, color-mix(in srgb, var(--fx-bleu) 55%, transparent) 80%, transparent)',
  ],
  // The hand, what it sets, what it measures: his, so blue, and each with its size.
  ['.fx-main-bout', 'partout', 'background', 'var(--fx-sur-remplir)'],
  ['.fx-main-bout', 'partout', 'border', '3.5px solid var(--fx-bleu)'],
  ['.fx-main-bout', 'partout', 'width', 'var(--fx-main-bout, 16px)'],
  ['.fx-main-pose', 'partout', 'background', 'var(--fx-bleu)'],
  ['.fx-main-pose', 'partout', 'border', '2.5px solid var(--fx-sur-remplir)'],
  ['.fx-main-pose', 'partout', 'width', 'var(--fx-main-pose, 15px)'],
  ['.fx-main-mesure', 'partout', 'background', 'var(--fx-bleu)'],
  ['.fx-main-mesure', 'partout', 'width', 'var(--fx-mesure, 4px)'],
  [
    '.fx-stops-perle',
    'partout',
    'background',
    'color-mix(in srgb, var(--fx-bleu) 78%, transparent)',
  ],
  ...pour(['.fx-stops-risque', '.fx-large-mot'], 'partout', 'color', 'var(--fx-t1)'),
  ['.fx-large-fois', 'partout', 'background', 'var(--fx-t1)'],
  ['.fx-reporte-zone', 'partout', 'border', RIEN],
  ['.fx-reporte-zone', 'forcees', 'display', RIEN],
  ['.fx-alerte-niveau', 'partout', 'display', RIEN],
  ...pour(
    '.fx-stops-perle .fx-mesurer-echelle .fx-pommes-route .fx-souffle-air .fx-pf-marche .fx-pf-ruban'.split(
      ' ',
    ),
    'partout',
    'opacity',
    RIEN,
  ),
  // Paper: three fields on one page.
  ['.fx-doubles-champ', 'papier', 'height', '150px'],
  ['.fx-doubles-champ', 'papier', 'aspect-ratio', 'auto'],
  // What must be seen is seen ; what is empty, or cannot be used, is not.
  ['.fx-face-qui', 'partout', 'display', 'block'],
  ['.fx-face-qui .fx-face-nom', 'partout', 'display', RIEN],
  ['.fx-regles-modele > tr:first-child > td[data-vide]', 'partout', 'display', 'none'],
  ['.fx-doubles-champ .fx-main-bout', 'partout', 'opacity', 'var(--fx-main-tenu)'],
  ['.fx-pf-choix input', 'sansScript', 'display', 'none'],
  [
    ".fx-pf-niveau[data-niveau='seuil']",
    'partout',
    'top',
    'calc(var(--fx-pf-rang) - var(--fx-pf-u))',
  ],
  // Forced colours: what he holds and what he set stay, in the colours of the system.
  ['.fx-main-pose', 'forcees', 'background', 'Highlight'],
  ['.fx-main-pose', 'forcees', 'forced-color-adjust', 'none'],
  ['.fx-main-bout', 'forcees', 'border-color', 'Highlight'],
  ['.fx-main-fil', 'forcees', 'background', 'Highlight'],
  ...pour(['.fx-main-halo', '.fx-doubles-w'], 'forcees', 'display', 'none'),
  ['.fx-terrain-rond', 'forcees', 'border-color', SYSTEME],
  ['.fx-camps-conviction::before', 'forcees', 'border', SYSTEME],
  ['.fx-stops-zone', 'forcees', 'border-block', SYSTEME],
  [".fx-pf-avenir [data-trait='avenir']", 'forcees', 'stroke', SYSTEME],
  ...pour(NIVEAU, 'forcees', 'background', SYSTEME),
  [".fx-gap-calque [data-trait='pente']", 'forcees', 'stroke', SYSTEME],
  ...pour(['.fx-regles-modele[data-tenu]', '.fx-face-rangee > td'], 'forcees', 'border', SYSTEME),
  // The base of the next day: its light melts before the hand, no side of a box stands under it.
  [BASE, 'partout', '--fx-pf-fondu', 'calc(72px * var(--fx-main-tenu) + 1px)'],
  [BASE, 'partout', '--fx-main-coeur', '16% 34%'],
  [
    `${BASE} .fx-pf-lumiere`,
    'partout',
    '--fx-pf-fond',
    'var(--fx-pf-bords), linear-gradient(90deg, var(--fx-t1) calc(var(--fx-main-x) - var(--fx-pf-fondu)), transparent var(--fx-main-x))',
  ],
  ...pour(
    NIVEAU,
    'partout',
    'mask-image',
    'linear-gradient(90deg, var(--fx-t1) calc(var(--fx-pf-apres) - 1.6 * var(--fx-pf-fondu)), transparent var(--fx-pf-apres))',
  ),
  // Three W: the name is a thread, the market to come a tenth, the one he reads uncovered up to his hand.
  ['.fx-doubles-w > path', 'partout', 'stroke-width', '1.5px'],
  ['.fx-doubles-champ', 'partout', 'aspect-ratio', '350 / 176'],
  [".fx-lue[data-part='a-venir']", 'partout', 'opacity', 'var(--fx-m4-a-venir)'],
  ['.fx-doubles-champ', 'partout', '--fx-m4-a-venir', '0.2'],
  ['.light .fx-doubles-champ', 'partout', '--fx-m4-a-venir', '0.1'],
  [LUE, 'partout', 'mask-image', 'var(--fx-lue-fond)'],
  [LUE, 'partout', '--fx-lue-fin', 'calc(var(--fx-main-x) + 8% * (1 - var(--fx-main-tenu)))'],
  // The gap has its word between its two prices ; its wick, or its body, takes the same place.
  ['.fx-gap-mot', 'partout', 'right', 'calc(100% - var(--fx-main-x) + 12px)'],
  ['.fx-gap-mot', 'etroit', 'right', 'calc(100% - var(--fx-main-x) + 7px)'],
  [".fx-gap-mot[data-mot='gap']", 'partout', 'top', '51.5%'],
  [".fx-gap-mot[data-mot='gap']", 'partout', 'opacity', 'clamp(0, (0.3 - var(--fx-t)) * 8, 1)'],
  ...pour(
    ['meche', 'corps'].map((m) => `.fx-gap-mot[data-mot='${m}']`),
    'partout',
    'left',
    RIEN,
  ),
  // A round hangs on the edge its word hangs on ; two titles stand on one line ; a breath runs over its columns.
  ...pour(
    ['.fx-camps-conviction::before', '.fx-camps-conviction > .fx-main-pose'],
    'partout',
    'left',
    '8.5px',
  ),
  ['.fx-escalier-scene', 'large', 'grid-template-columns', 'fit-content(340px) minmax(0, 1fr)'],
  [LARGE, 'tableau', 'grid-column', 'span var(--fx-regles-large, 1)'],
];

/** The last value the sheet gives to this property of this selector, in this very context ; whether it speaks of it at all. */
function lire([selecteur, ou, propriete, attendu]: Rangee) {
  const plein = `[data-formation] ${selecteur}`.replace(
    '[data-formation] .light ',
    '.light [data-formation] ',
  );
  const siennes = REGLES.filter((r) => r.selecteurs.includes(plein));
  const valeur = siennes
    .filter((r) => r.contexte === OU[ou])
    .flatMap((r) => r.declarations.get(propriete) ?? [])
    .at(-1);
  // Nothing said, of a selector nobody writes any more, is what a word without its colour looks like.
  const vivante = attendu === RIEN || siennes.length > 0;
  return vivante && tient(valeur, attendu)
    ? []
    : [`${selecteur} (${ou}) ${propriete}: ${valeur ?? 'rien'}`];
}

describe('modules 2 a 5, la feuille', () => {
  it('chaque rangee de la table tient, et aucune ne parle d un nom mort', () => {
    expect(TABLE.flatMap(lire)).toEqual([]);
  });

  it('aucune regle de ces modules ne touche un dessin du module 1 : chacune nomme ce qui est a eux', () => {
    const classes = (s: string) => s.match(/[.]fx-[\w-]+|='[\w-]+'/g) ?? [];
    const avant = new Set(classes(sansNotes(CSS.slice(0, CSS.indexOf(DEBUT)))));
    const dehors = REGLES.filter((r) => r.contexte !== OU.papier)
      .flatMap((r) => r.selecteurs)
      .filter((s) => s.startsWith('[') || s.startsWith('.'))
      .filter((s) => classes(s).every((c) => avant.has(c)));
    expect(dehors).toEqual([]);
  });

  it('au repos rien n est cache : une opacite lue d un pas de la main vaut 1 sans lui, la main exceptee', () => {
    const cachees = REGLES.filter((r) => !r.selecteurs[0]?.endsWith('.fx-main-bout')).flatMap(
      (r) => {
        const repli = /^var\(--[\w-]+, ?([^)]+)\)$/.exec(r.declarations.get('opacity') ?? '')?.[1];
        return repli === undefined || repli === '1' ? [] : [r.selecteurs[0]];
      },
    );
    expect(cachees).toEqual([]);
  });

  it('sur le papier l encre est celle du theme clair, quel que soit le theme ou il lit', () => {
    const jetons = (nom: string) => {
      const entre = CSS.split(`/* ${nom} debut */`)[1]!.split(`/* ${nom} fin */`)[0]!;
      return reglesDe(sansNotes(entre))[0]!.declarations;
    };
    const clair = jetons('JETONS-CLAIR');
    const sombre = jetons('JETONS-SOMBRE');
    const papier = REGLES.filter(
      (r) => r.contexte === OU.papier && r.selecteurs.includes('[data-formation]'),
    ).flatMap((r) => [...r.declarations]);
    // Every colour of the light theme that the dark one changes, but the edges and the shadows of the screen.
    const encres = [...clair].filter(
      ([nom, v]) =>
        /^(?:#|rgba\()/.test(v) && !/arete|bord|voile/.test(nom) && sombre.get(nom) !== v,
    );
    expect(encres.length).toBeGreaterThan(8);
    expect(papier.filter(([nom, v]) => clair.get(nom) !== v)).toEqual([]);
    const dits = new Set(papier.map(([nom]) => nom));
    expect(encres.map(([nom]) => nom).filter((nom) => !dits.has(nom))).toEqual([]);
  });
});
