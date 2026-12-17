import { useId } from 'react';

import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { courbe, type Point as Place } from '@/lib/pedagogie/lumiere';
import type { ModuleId } from '@/lib/pedagogie/parcours';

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
 * The promise of the entry, drawn: three tiles between the opening
 * block and the method, what the member learns to do, each one read from the real objectives of its module
 * (objectifs.ts) and named by it. Three small scenes of light: no price, no figure, no gain ; every candle in the
 * colours of TradingView, the tile of the plan too ; still, the show stays at the edges. Decorative: each title says
 * what it shows.
 */
type Dessin = 'marche' | 'scenario' | 'plan';

export const TUILES_PROMESSE: readonly {
  readonly cle: CleCopy;
  readonly module: ModuleId;
  readonly dessin: Dessin;
}[] = [
  { cle: 'promesse.lire', module: 'comprehension-de-marche', dessin: 'marche' },
  { cle: 'promesse.ecrire', module: 'analyse-technique-et-gestion', dessin: 'scenario' },
  { cle: 'promesse.decider', module: 'independance-education', dessin: 'plan' },
];

/** The box of the three scenes, the same light and the same air around them. */
const LARGEUR = 320;
const HAUTEUR = 176;
const BOITE = `0 0 ${LARGEUR} ${HAUTEUR}`;

/**
 * Module 4 (`comprehension-de-marche.situer-le-contexte`): a fall into the band, the market leaning on its light, the
 * turn. Each candle opens where the one before it closed.
 */
export const MARCHE: readonly Chandelle[] = [
  [18, 22, 40, 12, 47],
  [40, 40, 30, 23, 46],
  [62, 30, 56, 26, 62],
  [84, 56, 78, 50, 84],
  [106, 78, 64, 57, 83],
  [128, 64, 92, 60, 98],
  [150, 92, 112, 87, 122],
  [172, 112, 102, 94, 117],
  [194, 102, 130, 98, 144],
  [216, 130, 118, 110, 148],
  [238, 118, 129, 113, 146],
  [260, 129, 100, 93, 136],
  [282, 100, 108, 94, 114],
  [304, 108, 70, 60, 112],
];
/** The band they lean on. */
export const BANDE = { x: 0, y: 118, largeur: 320, hauteur: 34 } as const;

function DessinMarche() {
  const id = useId();
  return (
    <svg viewBox={BOITE} preserveAspectRatio="xMidYMid meet">
      <defs>
        <Flou id={`${id}-flou`} largeur={LARGEUR} hauteur={HAUTEUR} force={5} />
        <Fondu
          id={`${id}-bande`}
          de={[BANDE.x, 0]}
          a={[BANDE.x + BANDE.largeur, 0]}
          arrets={[
            [0, 0.06],
            [0.64, 0.36],
            [1, 0],
          ]}
          bleu
        />
      </defs>
      <Halo id={`${id}-halo`} x={224} y={134} rx={104} ry={42} force={0.5} />
      <rect
        data-zone=""
        x={BANDE.x}
        y={BANDE.y}
        width={BANDE.largeur}
        height={BANDE.hauteur}
        rx={10}
        style={peint(`${id}-bande`)}
      />
      <Chandelles id={id} bougies={MARCHE} corps={13} />
    </svg>
  );
}

/**
 * Module 5: the sheet written before entering (`construire-scenario-et-invalidation`, `calculer-le-rr`): his scenario, a
 * line of light from his entry to his objective, and under the entry the light of his risk, denser down to the stop. Four words, each at the height of what it names, never a figure.
 */
export const HAUTEURS = { objectif: 32, entree: 88, invalidation: 120, stop: 148 } as const;
const FICHE: readonly (readonly [keyof typeof HAUTEURS, CleCopy])[] = [
  ['entree', 'schema-module.analyse-technique-et-gestion.entree'],
  ['stop', 'schema-module.analyse-technique-et-gestion.stop'],
  ['objectif', 'schema-module.analyse-technique-et-gestion.objectif'],
  ['invalidation', 'promesse.invalidation'],
];
export const APPROCHE: readonly Chandelle[] = [
  [12, 26, 46, 18, 52],
  [33, 46, 35, 29, 51],
  [54, 35, 64, 31, 70],
  [75, 64, 82, 58, 90],
  [96, 82, 70, 63, 88],
  [117, 70, 88, 65, 96],
];
const ENTREE_X = 117;
const FIN_X = 200;
export const SCENARIO: readonly Place[] = [
  [ENTREE_X, HAUTEURS.entree],
  [146, 63],
  [168, 60],
  [FIN_X, HAUTEURS.objectif],
];
/** What he writes, line by line, in the light of his risk ; the objective is where his scenario ends. */
const LIGNES = ['entree', 'invalidation', 'stop'] as const;

function DessinScenario() {
  const id = useId();
  const h = HAUTEURS;
  return (
    <div className="fx-promesse-scenario">
      <ul className="fx-promesse-fiche">
        {FICHE.map(([marque, cle]) => (
          <li
            key={marque}
            data-marque={marque}
            style={{ top: `${((h[marque] / HAUTEUR) * 100).toFixed(3)}%` }}
          >
            <span className="fx-promesse-mot">{COPY[cle]}</span>
          </li>
        ))}
      </ul>
      <svg viewBox={BOITE} preserveAspectRatio="xMidYMid meet">
        <defs>
          <Flou id={`${id}-flou`} largeur={LARGEUR} hauteur={HAUTEUR} force={5} />
          <Fondu
            id={`${id}-risque`}
            de={[0, h.entree]}
            a={[0, h.stop]}
            arrets={[
              [0, 0.1],
              [1, 0.38],
            ]}
            bleu
          />
          <Fondu id={`${id}-cotes`} de={[ENTREE_X, 0]} a={[FIN_X, 0]} arrets={COTES} />
          <Voile id={`${id}-voile`} fondu={`${id}-cotes`} largeur={LARGEUR} hauteur={HAUTEUR} />
          <Fondu
            id={`${id}-ligne`}
            de={[ENTREE_X, 0]}
            a={[FIN_X, 0]}
            arrets={[
              [0, 0.5],
              [0.6, 1],
            ]}
            bleu
          />
          <Fondu
            id={`${id}-niveau`}
            de={[ENTREE_X, 0]}
            a={[FIN_X, 0]}
            arrets={[
              [0, 0.35],
              [0.5, 0.85],
              [1, 0.45],
            ]}
            bleu
          />
        </defs>
        <rect
          data-risque=""
          x={ENTREE_X}
          y={h.entree}
          width={FIN_X - ENTREE_X}
          height={h.stop - h.entree}
          style={peint(`${id}-risque`)}
          mask={`url(#${id}-voile)`}
        />
        {LIGNES.map((l) => (
          <line
            key={l}
            data-ligne={l}
            x1={ENTREE_X}
            y1={h[l]}
            x2={FIN_X}
            y2={h[l]}
            style={trace(`${id}-niveau`)}
          />
        ))}
        <Halo id={`${id}-halo`} x={FIN_X} y={h.objectif} rx={44} force={0.45} />
        <Chandelles id={id} bougies={APPROCHE} corps={13} />
        <path
          className="fx-trait-lueur"
          data-lumiere="bleu"
          data-forme="scenario"
          filter={`url(#${id}-flou)`}
          d={courbe(SCENARIO)}
        />
        <path data-scenario="" d={courbe(SCENARIO)} style={trace(`${id}-ligne`)} />
        <Point marque="entree" x={ENTREE_X} y={h.entree} />
        <Point marque="objectif" x={FIN_X} y={h.objectif} anneau />
      </svg>
    </div>
  );
}

/**
 * Module 1 (`independance-education.juger-sur-le-plan`): a market, then the moment he decides. What he holds is his plan,
 * the band from his stop to his objective, written before ; the futures all leave from the same decision, all grey, as
 * many to one edge as to the other, and each goes out on the edge it touches, a point he had decided. The plan chooses no
 * future, and no path of his is drawn.
 */
export const MARCHE_DU_PLAN: readonly Chandelle[] = [
  [12, 60, 78, 52, 84],
  [33, 78, 68, 62, 83],
  [54, 68, 96, 64, 102],
  [75, 96, 114, 90, 122],
  [96, 114, 102, 95, 119],
  [117, 102, 84, 77, 108],
];
const DECISION: Place = [117, 84];
export const PLAN_TENU = { objectif: 34, stop: 126, de: 117, a: 316 } as const;
export const FUTURS: readonly (readonly Place[])[] = [
  [DECISION, [138, 64], [160, 74], [200, PLAN_TENU.objectif]],
  [DECISION, [152, 98], [190, 64], [222, 84], [276, PLAN_TENU.objectif]],
  [DECISION, [136, 94], [148, 90], [172, PLAN_TENU.stop]],
  [DECISION, [154, 74], [196, 106], [220, 94], [250, PLAN_TENU.stop]],
];

function DessinPlan() {
  const id = useId();
  const p = PLAN_TENU;
  return (
    <svg viewBox={BOITE} preserveAspectRatio="xMidYMid meet">
      <defs>
        <Flou id={`${id}-flou`} largeur={LARGEUR} hauteur={HAUTEUR} force={5} />
        <Fondu
          id={`${id}-tenue`}
          de={[p.de, 0]}
          a={[p.a, 0]}
          arrets={[
            [0, 0],
            [0.16, 0.14],
            [0.4, 0.2],
            [0.72, 0.13],
            [1, 0],
          ]}
          bleu
        />
        <Fondu
          id={`${id}-bord`}
          de={[p.de, 0]}
          a={[p.a, 0]}
          arrets={[
            [0, 0],
            [0.2, 0.8],
            [0.8, 0.8],
            [1, 0],
          ]}
          bleu
        />
        <Fondu
          id={`${id}-futur`}
          de={[p.de, 0]}
          a={[276, 0]}
          arrets={[
            [0, 0.85],
            [1, 0.4],
          ]}
        />
      </defs>
      <g data-plan="tenu" data-cle="">
        <rect
          data-zone=""
          x={p.de}
          y={p.objectif}
          width={p.a - p.de}
          height={p.stop - p.objectif}
          style={peint(`${id}-tenue`)}
        />
        {[p.objectif, p.stop].map((y) => (
          <line
            key={y}
            data-ligne={y === p.stop ? 'stop' : 'objectif'}
            x1={p.de}
            y1={y}
            x2={p.a}
            y2={y}
            style={trace(`${id}-bord`)}
          />
        ))}
      </g>
      <Chandelles id={id} bougies={MARCHE_DU_PLAN} corps={13} />
      {FUTURS.map((points) => {
        const [x, y] = points.at(-1)!;
        return (
          <g key={x} data-chemin="futur">
            <path data-trait="" d={courbe(points)} style={trace(`${id}-futur`)} />
            <Point marque="sortie" x={x} y={y} />
          </g>
        );
      })}
      <Point marque="decision" x={DECISION[0]} y={DECISION[1]} />
    </svg>
  );
}

/** « Ce que tu apprends à faire »: the three tiles, a row the thumb slides on the phone, three columns at a desk. */
export function PromesseVue() {
  return (
    <section className="fx-bloc fx-promesse" aria-labelledby="promesse-titre">
      <h2 id="promesse-titre" className="fx-h2">
        {COPY['promesse.titre']}
      </h2>
      <ul className="fx-promesse-tuiles">
        {TUILES_PROMESSE.map((t) => (
          <li key={t.cle} className="fx-promesse-tuile" data-dessin={t.dessin}>
            <div className="fx-promesse-dessin" aria-hidden="true">
              {t.dessin === 'marche' ? (
                <DessinMarche />
              ) : t.dessin === 'scenario' ? (
                <DessinScenario />
              ) : (
                <DessinPlan />
              )}
            </div>
            <h3 className="fx-promesse-nom">{COPY[t.cle]}</h3>
          </li>
        ))}
      </ul>
    </section>
  );
}
