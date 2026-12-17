import { useId, type ReactNode } from 'react';

import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { aire, courbe, type Point as Place } from '@/lib/pedagogie/lumiere';
import type { ModuleId } from '@/lib/pedagogie/parcours';

import { BougiesCase, type Colonne, type Rang } from './bougies-grille';
import {
  Chandelles,
  COTES,
  Flou,
  Fondu,
  Halo,
  peint,
  Point,
  trace,
  Voile,
  type Chandelle,
} from './lumiere-traits';

/**
 * The drawing of each open module, computed here from its objectives (`objectifs.ts`, field
 * `contenu`), never a generated image: 1 the grid of decision and result, 2 an alert posed on the level of a zone,
 * 3 what is left before the daily loss limit, 4 the three contexts of a market, 5 the zone H4 inside the zone Daily and
 * the bar entry, stop, objective without any figure (no ratio that reads as a recommendation of risk, his rule). The
 * modules to come have none: nothing invented. Large under the title of the module screen with its legend, small in
 * the current station of the path, the drawing alone (its words would be too small to read there).
 *
 * The grid of module 1 becomes a true schema in HTML, its two axes named outside the cells,
 * tinted cells, and in each cell a small price chart that plays its scenario (`bougies-grille.tsx`). Colours of the
 * theme (formation.css): secondary text by default, `data-trait="principal"` for the principal text, `data-cle` for his
 * blue on the key idea. The market window of module 2 and the small charts of the grid of
 * module 1 draw their candles full, in the colours of TradingView (product decision: the grid of
 * judgment too) ; a cell and its verdict keep his blue and grey. Still: no motion at all.
 *
 * The grid at the level of the images, across the whole width of
 * the module screen under the poster and the steps. A visible title (it heads its own section) names the figure. On a
 * wide column, a true grid: the two columns named above, an axis column of 72 px at left (« Gain », « Perte »), the
 * arrows gone ; on a phone, four cards, each titled by a chip that names its column and its row, the heads kept for a
 * screen reader. The verdict, his words, in a pill with a check for « refais pareil » and a cross for « ne recommence
 * pas » (drawn here, painted by the theme: never green nor red) ; the key cell bordered in his blue with a halo.
 */

export type TailleSchema = 'grand' | 'petit';

/** The width of every drawing of modules 2 to 5, in its own units. */
export const LARGEUR = 320;
/**
 * The narrowest column that shows a large drawing: a phone 320 px wide less its two margins of 16 px (formation.css,
 * `--fx-marge`). The drawing fills it, so a word drawn at TAILLE_TEXTE shows at TAILLE_TEXTE x 288 / 320 px there.
 */
export const COLONNE_MIN = 288;
/**
 * The size of the words, derived for 14 px at least in the narrowest column, half units (ECRANS-B): 14 x 320 / 288 is
 * 15.6, so 16, 14.4 px at 320 px ; 13.5 gave 12.2 px, under the 14 px floor of the formation (11 gave 9.9).
 */
export const TAILLE_TEXTE = Math.ceil(((14 * LARGEUR) / COLONNE_MIN) * 2) / 2;
/**
 * Where the drawing is not cut down that much, its words keep 13.5 units (16 everywhere gave 22 px
 * on a column of 440): 14 px from a column of 14 x 320 / 13.5 = 331.9, so 332 ; formation.css sets 16 under 364 px.
 */
export const TAILLE_TEXTE_LARGE = 13.5;
export const COLONNE_LARGE = Math.ceil((14 * LARGEUR) / TAILLE_TEXTE_LARGE);
/** Two lines of one label clear each other: the size and its 3 units of descent. */
const INTERLIGNE = TAILLE_TEXTE + 3;

type SuffixeDe<I extends string, K = CleCopy> = K extends `schema-module.${I}.${infer S}`
  ? S
  : never;

/** A word of the drawing of a module, from copy.ts, its suffix checked at compile time. */
function mot<I extends ModuleId>(id: I, suffixe: SuffixeDe<I>): string {
  const cle: string = `schema-module.${id}.${suffixe}`;
  return COPY[cle as CleCopy];
}

type Dessin = {
  readonly hauteur: number;
  readonly corps: (avecTexte: boolean, id: string) => ReactNode;
};

/* 1. Independence and education: a decision is judged on the plan, never on the result of the trade. Columns: the
   decision (in the plan, out of the plan) ; rows: the result (gain, loss). The key idea in his blue: in the plan and a
   loss, the stop touched, do it again. Reading order of the cells: by row, so the two cells of one decision stand one
   above the other and their four first candles line up. */
const COLONNES: readonly Colonne[] = ['dans', 'hors'];
const RANGS: readonly Rang[] = ['gain', 'perte'];
const CELLULE = {
  dans: { gain: 'bonne-gain', perte: 'bonne-perte' },
  hors: { gain: 'mauvaise-gain', perte: 'mauvaise-perte' },
} as const;
const CELLULE_CLE = 'bonne-perte';

/**
 * His sentence of a cell, cut at its colon into the condition and the verdict, word for word (the colon and its
 * no-break space stay with the condition): « Bonne décision, mauvais résultat : » then « refais pareil ».
 */
export function conditionEtVerdict(phrase: string): readonly [string, string] {
  const i = phrase.indexOf(' : ');
  if (i < 0) return [phrase, ''];
  return [phrase.slice(0, i + 2), phrase.slice(i + 3)];
}

function GrilleGrande({ base }: { base: string }) {
  const id = 'independance-education';
  return (
    <figure
      className="fx-schema"
      data-schema="grille"
      data-taille="grand"
      aria-labelledby={`${base}-titre`}
      aria-describedby={`${base}-legende`}
    >
      <h2 id={`${base}-titre`} className="fx-h2 fx-schema-titre">
        {mot(id, 'titre')}
      </h2>
      <div className="fx-schema-grille">
        <p className="fx-schema-axe" data-axe="decision">
          {mot(id, 'axe-decision')}
        </p>
        <div className="fx-schema-colonnes">
          {COLONNES.map((c) => (
            <p key={c} className="fx-schema-tete" data-colonne={c}>
              <span className="fx-schema-tete-nom">{mot(id, c)}</span>{' '}
              <span className="fx-schema-tete-detail">{mot(id, `${c}-detail`)}</span>
            </p>
          ))}
        </div>
        <p className="fx-schema-axe" data-axe="resultat">
          {mot(id, 'axe-resultat')}
        </p>
        {RANGS.map((r) => (
          <div key={r} className="fx-schema-rangee" data-rang={r}>
            <p className="fx-schema-rang">{mot(id, r)}</p>
            <ul className="fx-schema-cases">
              {COLONNES.map((c) => {
                const cellule = CELLULE[c][r];
                const cle = cellule === CELLULE_CLE;
                const [condition, verdict] = conditionEtVerdict(mot(id, cellule));
                return (
                  <li
                    key={cellule}
                    className="fx-schema-case"
                    data-cellule={cellule}
                    data-cle={cle ? '' : undefined}
                  >
                    {/* On a phone the card names its column and its row (the heads are read, not shown). */}
                    <span className="fx-schema-puce" aria-hidden="true">
                      {[mot(id, c), mot(id, r)].join(COPY['meta.separateur'])}
                    </span>
                    <BougiesCase colonne={c} rang={r} cle={cle} />
                    <p className="fx-schema-phrase">
                      <span className="fx-schema-condition">{condition}</span>{' '}
                      <strong
                        className="fx-schema-verdict"
                        data-verdict={c === 'dans' ? 'refaire' : 'eviter'}
                      >
                        <Signe refaire={c === 'dans'} />
                        {verdict}
                      </strong>
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <figcaption id={`${base}-legende`} className="fx-schema-legende">
        {mot(id, 'legende')}
      </figcaption>
    </figure>
  );
}

/**
 * The sign of a verdict, drawn here and painted by the theme (never a written colour): a check for « refais pareil »
 * (in the plan), a cross for « ne recommence pas » (out of the plan). The verdict follows the column, never the row.
 */
function Signe({ refaire }: { refaire: boolean }) {
  return (
    <svg
      className="fx-schema-signe"
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 16 16"
      data-signe={refaire ? 'coche' : 'croix'}
    >
      <path d={refaire ? 'M3.5 8.5 6.5 11.5 12.5 4.5' : 'M4.5 4.5 11.5 11.5 M11.5 4.5 4.5 11.5'} />
    </svg>
  );
}

/** Small, in a station: the four cells alone, in the order of the large grid, the key cell in his blue. */
const PETITE = { bord: 1, ecart: 6, hauteur: 70, rayon: 10 };
const LARGEUR_PETITE = (LARGEUR - 2 * PETITE.bord - PETITE.ecart) / 2;
function grillePetite(): ReactNode {
  return RANGS.flatMap((r, i) =>
    COLONNES.map((c, j) => {
      const cellule = CELLULE[c][r];
      return (
        <rect
          key={cellule}
          data-cellule={cellule}
          data-cle={cellule === CELLULE_CLE ? '' : undefined}
          x={PETITE.bord + j * (LARGEUR_PETITE + PETITE.ecart)}
          y={PETITE.bord + i * (PETITE.hauteur + PETITE.ecart)}
          width={LARGEUR_PETITE}
          height={PETITE.hauteur}
          rx={PETITE.rayon}
        />
      );
    }),
  );
}

/* 2. TradingView settings: a market coming down to a zone, and the bell of an alert posed on the level of the zone, in
   his blue. The price comes down to the zone and touches its level. */
const ZONE_ALERTE = { x: 14, y: 116, largeur: 254, hauteur: 28 };
const CLOCHE_X = 284;
const BOUGIES: readonly Chandelle[] = [
  [32, 36, 54, 28, 60],
  [60, 54, 44, 38, 58],
  [88, 44, 68, 40, 74],
  [116, 68, 86, 62, 92],
  [144, 86, 76, 70, 90],
  [172, 76, 100, 72, 106],
  [200, 100, 88, 82, 105],
  [228, 88, 108, 84, 116],
];

function alerte(avecTexte: boolean, base: string): ReactNode {
  const id = 'parametres-tradingview';
  const z = ZONE_ALERTE;
  return (
    <>
      <defs>
        <Flou id={`${base}-flou`} largeur={LARGEUR} hauteur={170} force={5} />
        <Fondu
          id={`${base}-fenetre`}
          de={[0, 0]}
          a={[0, 170]}
          arrets={[
            [0, 0.75],
            [1, 0.75],
          ]}
          surface
        />
        <Fondu
          id={`${base}-zone`}
          de={[z.x, 0]}
          a={[z.x + z.largeur, 0]}
          arrets={[
            [0, 0.1],
            [0.7, 0.24],
            [1, 0.08],
          ]}
          bleu
        />
        <Fondu
          id={`${base}-niveau`}
          de={[z.x, 0]}
          a={[z.x + z.largeur, 0]}
          arrets={[
            [0, 0.15],
            [1, 1],
          ]}
          bleu
        />
      </defs>
      <g data-forme="fenetre">
        <rect
          data-surface=""
          x={0}
          y={0}
          width={LARGEUR}
          height={170}
          rx={20}
          style={peint(`${base}-fenetre`)}
        />
      </g>
      <Halo id={`${base}-halo`} x={CLOCHE_X} y={z.y} rx={40} force={0.55} />
      <rect
        data-forme="zone"
        data-bande=""
        x={z.x}
        y={z.y}
        width={z.largeur}
        height={z.hauteur}
        rx={10}
        style={peint(`${base}-zone`)}
      />
      {avecTexte ? (
        <text x={z.x + 12} y={z.y + 19}>
          {mot(id, 'zone')}
        </text>
      ) : null}
      <Chandelles id={base} bougies={BOUGIES} corps={14} />
      <line
        data-cle=""
        data-forme="niveau"
        x1={z.x}
        y1={z.y}
        x2={z.x + z.largeur}
        y2={z.y}
        style={trace(`${base}-niveau`)}
      />
      <g
        data-forme="cloche"
        data-cle=""
        data-lumiere="bleu"
        transform={`translate(${CLOCHE_X} ${z.y})`}
      >
        <path
          data-plein=""
          d="M0 -11A7.5 7.5 0 0 1 7.5 -3.5C7.5 1 8.4 2.8 9.8 4.4A1.6 1.6 0 0 1 8.6 7H-8.6A1.6 1.6 0 0 1 -9.8 4.4C-8.4 2.8 -7.5 1 -7.5 -3.5A7.5 7.5 0 0 1 0 -11Z"
        />
        <path data-plein="" d="M-3 9H3A3 3 0 0 1 -3 9Z" />
        {avecTexte ? (
          <text x={0} y={30} textAnchor="middle">
            {mot(id, 'alerte')}
          </text>
        ) : null}
      </g>
    </>
  );
}

/* 3. Prop firms: the equity of the day, open positions included (the dated official rule counts their floating
   losses), a smooth line with its ground, the fixed line of the daily loss limit, and what is left between them,
   in his blue, from the last point of the curve straight down to the line. */
export const EQUITY: readonly Place[] = [
  [12, 64],
  [40, 72],
  [64, 60],
  [92, 82],
  [120, 76],
  [148, 98],
  [176, 90],
  [204, 110],
  [232, 104],
  [252, 116],
];
const LIMITE_DU_JOUR = 150;

function reste(avecTexte: boolean, base: string): ReactNode {
  const id = 'prop-firms';
  const [xFin, yFin] = EQUITY.at(-1)!;
  return (
    <>
      <defs>
        <Flou id={`${base}-flou`} largeur={LARGEUR} hauteur={176} force={5} />
        <Fondu
          id={`${base}-sol`}
          de={[0, 60]}
          a={[0, LIMITE_DU_JOUR]}
          arrets={[
            [0, 0.26],
            [1, 0.03],
          ]}
        />
        <Fondu
          id={`${base}-cotes`}
          de={[12, 0]}
          a={[xFin, 0]}
          arrets={[
            [0, 0],
            [0.5, 0.7],
            [1, 1],
          ]}
        />
        <Voile id={`${base}-voile`} fondu={`${base}-cotes`} largeur={LARGEUR} hauteur={176} />
        <Fondu
          id={`${base}-ligne`}
          de={[12, 0]}
          a={[xFin, 0]}
          arrets={[
            [0, 0.2],
            [0.4, 0.85],
            [1, 1],
          ]}
        />
        <Fondu
          id={`${base}-limite`}
          de={[12, 0]}
          a={[308, 0]}
          arrets={[
            [0, 0.2],
            [0.75, 0.8],
            [1, 0.2],
          ]}
        />
      </defs>
      <path
        data-forme="sol"
        d={aire(EQUITY, LIMITE_DU_JOUR)}
        style={peint(`${base}-sol`)}
        mask={`url(#${base}-voile)`}
      />
      <Halo id={`${base}-halo`} x={xFin} y={(yFin + LIMITE_DU_JOUR) / 2} rx={48} force={0.5} />
      <line
        data-forme="limite"
        x1={12}
        y1={LIMITE_DU_JOUR}
        x2={308}
        y2={LIMITE_DU_JOUR}
        style={trace(`${base}-limite`)}
      />
      <path
        data-forme="solde"
        data-trait="principal"
        d={courbe(EQUITY)}
        style={trace(`${base}-ligne`)}
      />
      {avecTexte ? (
        <>
          {/* Its label on two lines, cut after its comma, above the start of the curve. */}
          {mot(id, 'solde')
            .split(/(?<=,) /)
            .map((ligne, k) => (
              <text key={ligne} x={12} y={20 + k * INTERLIGNE} data-trait="principal">
                {ligne}
              </text>
            ))}
          <text x={12} y={LIMITE_DU_JOUR + 19}>
            {mot(id, 'limite')}
          </text>
        </>
      ) : null}
      <g data-forme="ecart" data-cle="" data-lumiere="bleu">
        <line x1={xFin} y1={yFin} x2={xFin} y2={LIMITE_DU_JOUR} />
        <Point marque="equity" x={xFin} y={yFin} anneau />
        {avecTexte ? (
          <text x={xFin - 12} y={140} textAnchor="end">
            {mot(id, 'reste')}
          </text>
        ) : null}
      </g>
    </>
  );
}

/* 4. Understanding the market: one scene per context, its curve in ink on its ground, the level it tests a soft line. His
   blue is only the round where he recognises the context: the high passed, the low broken, the edge touched. Large, the
   three scenes side by side (one under the other on a phone), each named under it, in HTML. */
export const SCENE = { largeur: 300, hauteur: 150 } as const;
export const SCENES: readonly {
  readonly nom: 'continuite' | 'retournement' | 'accumulation';
  readonly points: readonly Place[];
  /** Where he recognises it, a point of the curve. */
  readonly repere: Place;
  readonly niveaux: readonly (readonly [x1: number, x2: number, y: number])[];
}[] = [
  {
    nom: 'continuite',
    points: [
      [4, 134],
      [60, 84],
      [96, 106],
      [158, 52],
      [196, 80],
      [230, 52],
      [252, 30],
      [271, 38],
      [296, 16],
    ],
    repere: [230, 52],
    niveaux: [[118, 292, 52]],
  },
  {
    nom: 'retournement',
    points: [
      [4, 124],
      [58, 60],
      [92, 92],
      [150, 26],
      [196, 92],
      [224, 122],
      [250, 112],
      [296, 138],
    ],
    repere: [196, 92],
    niveaux: [[54, 266, 92]],
  },
  {
    nom: 'accumulation',
    points: [
      [4, 78],
      [36, 38],
      [78, 112],
      [112, 56],
      [138, 94],
      [176, 38],
      [222, 112],
      [256, 70],
      [296, 88],
    ],
    repere: [222, 112],
    niveaux: [
      [0, 300, 38],
      [0, 300, 112],
    ],
  },
];
/** A level melts at both ends, a curve and its ground too: no line ends in the void, no ground on a wall. */
const FONDU_DES_BOUTS = [
  [0, 0],
  [0.16, 0.9],
  [0.86, 1],
  [1, 0],
] as const;

function Contexte({
  id,
  scene: s,
  echelle,
  petit = false,
}: {
  id: string;
  scene: (typeof SCENES)[number];
  echelle: number;
  petit?: boolean;
}) {
  const a = ([x, y]: Place): Place => [x * echelle, y * echelle];
  const points = s.points.map(a);
  const [x, y] = a(s.repere);
  const L = SCENE.largeur * echelle;
  const H = SCENE.hauteur * echelle;
  return (
    <>
      <defs>
        <Fondu id={`${id}-ligne`} de={[0, 0]} a={[L, 0]} arrets={FONDU_DES_BOUTS} />
        <Fondu
          id={`${id}-sol`}
          de={[0, 0]}
          a={[0, H]}
          arrets={[
            [0, 0.24],
            [1, 0],
          ]}
        />
        <Fondu id={`${id}-cotes`} de={[0, 0]} a={[L, 0]} arrets={COTES} />
        <Voile id={`${id}-voile`} fondu={`${id}-cotes`} largeur={L} hauteur={H} />
        {s.niveaux.map(([x1, x2, v]) => (
          <Fondu
            key={v}
            id={`${id}-niveau-${v}`}
            de={[x1 * echelle, 0]}
            a={[x2 * echelle, 0]}
            arrets={[
              [0, 0],
              [0.5, 0.6],
              [1, 0],
            ]}
          />
        ))}
      </defs>
      <path
        data-forme="sol"
        d={aire(points, H)}
        style={peint(`${id}-sol`)}
        mask={`url(#${id}-voile)`}
      />
      {s.niveaux.map(([x1, x2, v]) => (
        <line
          key={v}
          data-forme="niveau"
          x1={x1 * echelle}
          y1={v * echelle}
          x2={x2 * echelle}
          y2={v * echelle}
          style={trace(`${id}-niveau-${v}`)}
        />
      ))}
      <path data-trait="principal" d={courbe(points)} style={trace(`${id}-ligne`)} />
      <g data-cle="" data-lumiere="bleu">
        <Halo id={`${id}-halo`} x={x} y={y} rx={petit ? 18 : 36} force={0.5} />
        <Point marque="contexte" x={x} y={y} r={petit ? 4.5 : 6.5} anneau />
      </g>
    </>
  );
}

/** Small, in a station: the three curves side by side. */
const ECHELLE_PETITE = 1 / 3;
function contextes(_avecTexte: boolean, base: string): ReactNode {
  return SCENES.map((s, i) => (
    <g key={s.nom} data-forme="trace" transform={`translate(${2 + i * 108} 38)`}>
      <Contexte id={`${base}-${s.nom}`} scene={s} echelle={ECHELLE_PETITE} petit />
    </g>
  ));
}

function ContextesGrands({ base }: { base: string }) {
  const lumieres = useId();
  const id = 'comprehension-de-marche';
  return (
    <figure className="fx-schema" data-schema="contextes">
      <div
        className="fx-schema-dessin fx-schema-contextes"
        data-taille="grand"
        role="img"
        aria-label={mot(id, 'titre')}
        aria-describedby={`${base}-legende`}
      >
        {SCENES.map((s) => (
          <div key={s.nom} className="fx-schema-contexte" data-forme="trace">
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox={`0 0 ${SCENE.largeur} ${SCENE.hauteur}`}
            >
              <Contexte id={`${lumieres}-${s.nom}`} scene={s} echelle={1} />
            </svg>
            <span className="fx-schema-contexte-nom">{mot(id, s.nom)}</span>
          </div>
        ))}
      </div>
      <figcaption id={`${base}-legende`} className="fx-schema-legende">
        {mot(id, 'legende')}
      </figcaption>
    </figure>
  );
}

/* 5. Technical analysis and management: a curve comes down to the zone H4 found inside the zone Daily, two soft lights
   without an edge. In his blue, what he writes before he enters, of a long: the level of the entry, of the objective and of
   the stop, each one held by its round, and the light of the risk. What the price does next is not his: ink, and it goes out
   on the way, before any of them. No figure on it, and its drawn distances never a round ratio. */
const ZONE_DAILY = { x: 0, y: 68, largeur: 214, hauteur: 58 };
const ZONE_H4 = { x: 60, y: 90, largeur: 140, hauteur: 26 };
/** 242: the longest word beside it, "Objectif" at 16 units, ends inside the drawing. */
const MOTS_X = 242;
export const BARRE_DU_MODULE_5 = {
  objectif: 20,
  entree: ZONE_H4.y + ZONE_H4.hauteur / 2,
  stop: 140,
} as const;
const ENTREE_X = 166;
const OBJECTIF_X = 230;
const ARRIVEE: readonly Place[] = [
  [6, 22],
  [38, 14],
  [72, 50],
  [98, 38],
  [134, 74],
  [ENTREE_X, BARRE_DU_MODULE_5.entree],
];
/** What the price does next: it leaves his entry, comes back on it, leaves again ; nobody knows where it goes. */
export const SUITE_DU_MODULE_5: readonly Place[] = [
  [ENTREE_X, BARRE_DU_MODULE_5.entree],
  [178, 90],
  [190, 97],
  [204, 79],
  [218, 72],
];

function cascade(avecTexte: boolean, base: string): ReactNode {
  const id = 'analyse-technique-et-gestion';
  const d = ZONE_DAILY;
  const h = ZONE_H4;
  const { objectif, entree, stop } = BARRE_DU_MODULE_5;
  return (
    <>
      <defs>
        <Flou id={`${base}-doux`} largeur={LARGEUR} hauteur={156} force={7} />
        <Flou id={`${base}-net`} largeur={LARGEUR} hauteur={156} force={3.5} />
        <Fondu
          id={`${base}-daily`}
          de={[d.x, 0]}
          a={[d.x + d.largeur, 0]}
          arrets={[
            [0, 0],
            [0.3, 0.13],
            [0.7, 0.11],
            [1, 0],
          ]}
        />
        <Fondu
          id={`${base}-h4`}
          de={[h.x, 0]}
          a={[h.x + h.largeur, 0]}
          arrets={[
            [0, 0],
            [0.3, 0.3],
            [0.76, 0.44],
            [1, 0],
          ]}
          bleu
        />
        <Fondu
          id={`${base}-arrivee`}
          de={[6, 0]}
          a={[ENTREE_X, 0]}
          arrets={[
            [0, 0.05],
            [0.6, 0.8],
            [1, 1],
          ]}
        />
        <Fondu
          id={`${base}-risque`}
          de={[0, entree]}
          a={[0, stop]}
          arrets={[
            [0, 0.08],
            [1, 0.46],
          ]}
          bleu
        />
        <Fondu
          id={`${base}-suite`}
          de={[ENTREE_X, 0]}
          a={[218, 0]}
          arrets={[
            [0, 0.95],
            [0.4, 0.6],
            [1, 0],
          ]}
        />
        <Fondu id={`${base}-cotes`} de={[ENTREE_X, 0]} a={[OBJECTIF_X, 0]} arrets={COTES} />
        <Voile id={`${base}-voile`} fondu={`${base}-cotes`} largeur={LARGEUR} hauteur={156} />
        <Fondu
          id={`${base}-niveau`}
          de={[ENTREE_X, 0]}
          a={[OBJECTIF_X, 0]}
          arrets={[
            [0, 0.35],
            [0.5, 0.85],
            [1, 0.45],
          ]}
          bleu
        />
      </defs>
      <rect
        data-forme="zone-daily"
        data-surface=""
        x={d.x}
        y={d.y}
        width={d.largeur}
        height={d.hauteur}
        rx={14}
        filter={`url(#${base}-doux)`}
        style={peint(`${base}-daily`)}
      />
      {avecTexte ? (
        <text x={d.x + 16} y={d.y + 19} data-trait="principal">
          {mot(id, 'zone-daily')}
        </text>
      ) : null}
      <g data-cle="" data-lumiere="bleu">
        <rect
          data-forme="zone-h4"
          data-surface=""
          x={h.x}
          y={h.y}
          width={h.largeur}
          height={h.hauteur}
          rx={10}
          filter={`url(#${base}-net)`}
          style={peint(`${base}-h4`)}
        />
        {avecTexte ? (
          <text x={h.x + 22} y={h.y + 18} data-trait="principal">
            {mot(id, 'zone-h4')}
          </text>
        ) : null}
      </g>
      <path
        data-forme="arrivee"
        data-trait="principal"
        d={courbe(ARRIVEE)}
        style={trace(`${base}-arrivee`)}
      />
      <g data-partie="barre">
        <rect
          data-forme="risque"
          x={ENTREE_X}
          y={entree}
          width={OBJECTIF_X - ENTREE_X}
          height={stop - entree}
          style={peint(`${base}-risque`)}
          mask={`url(#${base}-voile)`}
        />
        <path
          data-forme="suite"
          data-trait="principal"
          d={courbe(SUITE_DU_MODULE_5)}
          style={trace(`${base}-suite`)}
        />
        <g data-cle="" data-lumiere="bleu">
          {[objectif, entree, stop].map((y) => (
            <line
              key={y}
              data-forme="niveau"
              x1={ENTREE_X}
              y1={y}
              x2={OBJECTIF_X}
              y2={y}
              style={trace(`${base}-niveau`)}
            />
          ))}
          <Point marque="entree" x={ENTREE_X} y={entree} />
          <Point marque="objectif" x={OBJECTIF_X} y={objectif} />
          <Point marque="stop" x={OBJECTIF_X} y={stop} />
        </g>
        {avecTexte ? (
          <>
            <text x={MOTS_X} y={objectif + 5} data-trait="principal">
              {mot(id, 'objectif')}
            </text>
            <text x={MOTS_X} y={entree + 5} data-trait="principal">
              {mot(id, 'entree')}
            </text>
            <text x={MOTS_X} y={stop + 5} data-trait="principal">
              {mot(id, 'stop')}
            </text>
          </>
        ) : null}
      </g>
    </>
  );
}

const DESSINS: Readonly<Partial<Record<ModuleId, Dessin>>> = {
  'independance-education': {
    hauteur: 2 * PETITE.bord + 2 * PETITE.hauteur + PETITE.ecart,
    corps: grillePetite,
  },
  'parametres-tradingview': { hauteur: 170, corps: alerte },
  'prop-firms': { hauteur: 176, corps: reste },
  'comprehension-de-marche': { hauteur: 126, corps: contextes },
  'analyse-technique-et-gestion': { hauteur: 156, corps: cascade },
};

/**
 * The drawing of a module: an image named by its title and described by its legend. Large: a figure, its legend
 * visible under it (module 1: the grid in HTML, its axes the image). Small: the drawing alone, its legend kept for a
 * screen reader. Nothing for a module to come.
 */
export function SchemaModule({ id, taille }: { id: ModuleId; taille: TailleSchema }) {
  const trait = useId();
  const dessin = DESSINS[id];
  if (!dessin) return null;
  const base = `schema-${id}-${taille}`;
  if (id === 'independance-education' && taille === 'grand') return <GrilleGrande base={base} />;
  if (id === 'comprehension-de-marche' && taille === 'grand')
    return <ContextesGrands base={base} />;
  const legende = mot(id, 'legende');
  const svg = (
    <svg
      className="fx-schema-dessin"
      data-taille={taille}
      role="img"
      aria-labelledby={`${base}-titre`}
      aria-describedby={`${base}-legende`}
      viewBox={`0 0 ${LARGEUR} ${dessin.hauteur}`}
    >
      <title id={`${base}-titre`}>{mot(id, 'titre')}</title>
      {taille === 'petit' ? <desc id={`${base}-legende`}>{legende}</desc> : null}
      {dessin.corps(taille === 'grand', trait)}
    </svg>
  );
  if (taille === 'petit') return svg;
  return (
    <figure className="fx-schema" data-schema="dessin">
      {svg}
      <figcaption id={`${base}-legende`} className="fx-schema-legende">
        {legende}
      </figcaption>
    </figure>
  );
}
