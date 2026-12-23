'use client';

import type { CSSProperties } from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import type { Bougie } from '@/lib/pedagogie/gravure/b-carte5-bougie';
import {
  FLECHE,
  LARGEUR_BOUGIE,
  LARGEUR_MIN_BUREAU,
  bornesDe,
  champDe,
  lireGraphique,
  placerMots,
  pousseeDe,
  type Graphique,
  type Repere,
} from '@/lib/pedagogie/graphique';

import { Enligne } from './bloc-texte';
import { Bougies } from './schemas/bougies-pleines';
import { SurfaceSchema, useJoueALEntree, type SchemaProps } from './schemas/commun';

/**
 * The real chart of a card (`::: graphique`): real candles, drawn by the server with the candle of the other drawings
 * (`Bougies`), in the green and red of TradingView. Every place is a share of the field and every stroke and word keeps
 * its size, so the chart is sharp and whole at every width: a phone never scrolls it sideways. The marks say where to
 * look and nothing else ; their words stand where `placerMots` found them free, in every frame.
 *
 * The candles settle once, from left to right, when the chart enters the screen from below ; then nothing moves. Under
 * reduced motion, without a script or already in view: the final drawing.
 */
const pc = (v: number) => `${v}%`;
/** A body too short to be seen keeps a hair of height: a candle that closed on its open is a line, never a hole. */
const FIN = 0.5;

function bougiesDe(g: Graphique): Bougie[] {
  const { x, y } = champDe(g);
  return g.bougies.map(([o, h, l, c], i) => {
    const [ouvre, ferme] = [y(o), y(c)];
    const vu = Math.abs(ouvre - ferme) >= FIN ? ferme : c > o ? ouvre - FIN : ouvre + FIN;
    return { x: x(i + 1), ouvre, ferme: vu, haut: y(h), bas: y(l) };
  });
}

function Marque({ g, r }: { g: Graphique; r: Repere }) {
  const { x, y, demi } = champDe(g);
  const entre = (de: number, a: number): CSSProperties => ({
    left: pc(x(de) - demi),
    width: pc(x(a) - x(de) + 2 * demi),
  });
  const bande = (haut: number, bas: number): CSSProperties => ({
    top: pc(y(haut)),
    height: pc(y(bas) - y(haut)),
  });
  if (r.sorte === 'zone')
    return (
      <i data-marque="zone" style={{ left: pc(x(r.de)), right: 0, ...bande(r.haut, r.bas) }} />
    );
  if (r.sorte === 'trait')
    return <i data-marque="trait" style={{ left: pc(x(r.de)), right: 0, top: pc(y(r.prix)) }} />;
  if (r.sorte === 'position')
    return (
      <>
        {(
          [
            ['gain', r.entree, r.sortie],
            ['perte', r.entree, r.stop],
          ] as const
        ).map(([part, p, q]) => (
          <i
            key={part}
            data-marque="position"
            data-part={part}
            style={{ left: pc(x(r.de)), right: 0, ...bande(Math.max(p, q), Math.min(p, q)) }}
          />
        ))}
        {[r.entree, r.stop, r.sortie].map((p) => (
          <i key={p} data-marque="trait" style={{ left: pc(x(r.de)), right: 0, top: pc(y(p)) }} />
        ))}
      </>
    );
  if (r.sorte === 'poussee') {
    const { baisse, haut, bas } = pousseeDe(g, r.de, r.a);
    return (
      <i
        data-marque="poussee"
        data-sens={baisse ? 'baisse' : 'hausse'}
        style={{ ...entre(r.de, r.a), ...bande(haut, bas) }}
      />
    );
  }
  if (r.sorte === 'bougie') {
    // The bracket goes to the side its word went to.
    const mot = placerMots(g).places.find((m) => m.sorte === 'bougie' && m.mot === r.mot);
    const { haut, bas } = bornesDe(g, r.de, r.a);
    const dessous = (mot?.dy ?? 0) > 0;
    return (
      <i
        data-marque="accolade"
        data-cote={dessous ? 'dessous' : 'dessus'}
        style={{ ...entre(r.de, r.a), top: pc(dessous ? y(bas) : y(haut)) }}
      />
    );
  }
  if (r.sorte === 'origine') {
    const b = g.bougies[r.rang - 1]!;
    return (
      <svg
        data-marque="origine"
        data-sens={r.sens}
        viewBox={`0 0 ${FLECHE.largeur} ${FLECHE.hauteur}`}
        width={FLECHE.largeur}
        height={FLECHE.hauteur}
        style={{ left: pc(x(r.rang)), top: pc(y(r.sens === 'vente' ? b[1] : b[2])) }}
        focusable="false"
      >
        <path
          d={r.sens === 'vente' ? 'M4.5 1h5v7H13L7 15 1 8h3.5Z' : 'M4.5 15h5V8H13L7 1 1 8h3.5Z'}
        />
      </svg>
    );
  }
  const points = r.points.map(([rang, p]) => [x(rang), y(p)] as const);
  return (
    <svg data-marque="chemin" width="100%" height="100%" focusable="false">
      {points.slice(1).map(([x2, y2], k) => (
        <line key={k} x1={pc(points[k]![0])} y1={pc(points[k]![1])} x2={pc(x2)} y2={pc(y2)} />
      ))}
      <circle cx={pc(points.at(-1)![0])} cy={pc(points.at(-1)![1])} r="4" />
    </svg>
  );
}

/**
 * What is seen on a chart, for who must answer without seeing it: the colours in their order, the highest and the lowest
 * candle. Facts only, never a reading of them (a push, a correction): the question asks for it.
 */
function direCeQuiSeVoit(g: Graphique): string {
  const suites: { verte: boolean; n: number }[] = [];
  for (const [ouvre, , , ferme] of g.bougies) {
    const verte = ferme > ouvre;
    const derniere = suites.at(-1);
    if (derniere?.verte === verte) derniere.n += 1;
    else suites.push({ verte, n: 1 });
  }
  const { haut, bas } = bornesDe(g, 1, g.bougies.length);
  return COPY['question.graphique.vu']
    .replace(
      '{suite}',
      suites
        .map(({ verte, n }) =>
          COPY[verte ? 'question.graphique.verte' : 'question.graphique.rouge']
            .replace('{n}', String(n))
            .replace('{s}', n > 1 ? 's' : ''),
        )
        .join(', '),
    )
    .replace('{haut}', String(g.bougies.findIndex((b) => b[1] === haut) + 1))
    .replace('{bas}', String(g.bougies.findIndex((b) => b[2] === bas) + 1));
}

/** What a screen reader hears in place of the drawing: the market, what a question is read on, the words written on it. */
export function direGraphique(g: Graphique, question = false): string {
  const marche = [g.paire, g.unite && COPY['carte.graphique.unite'].replace('{unite}', g.unite)]
    .filter(Boolean)
    .join(' ');
  const annonce = COPY[marche ? 'carte.graphique.aria' : 'carte.graphique.aria.sans-marche']
    .replace('{marche}', marche)
    .replace('{n}', String(g.bougies.length));
  const tete = question ? `${annonce} ${direCeQuiSeVoit(g)}` : annonce;
  const { places, cle } = placerMots(g);
  const mots = [...places, ...cle].map(({ mot }) => mot);
  return mots.length > 0 ? `${tete} ${mots.join(', ')}.` : tete;
}

export function BlocGraphique({
  id,
  attributs,
  texte,
  videoId,
  onRevoir,
  enAttente = false,
  question = false,
}: Pick<SchemaProps, 'id' | 'attributs' | 'texte' | 'videoId' | 'onRevoir'> & {
  /** The chart waits for the answer of the card, and its legend with it, until then (carte-lecon.tsx). */
  enAttente?: boolean | undefined;
  /** Drawn over a question (image-question.tsx): it may have no legend, and who listens hears what is seen on it. */
  question?: boolean | undefined;
}) {
  const { ref, joue, tour } = useJoueALEntree<HTMLDivElement>();
  const { graphique: g } = lireGraphique(attributs, texte, question);
  // Refused at the loading of the course and of the card: nothing is drawn of a chart that does not read.
  if (!g) return null;
  const { places, demi } = champDe(g);
  const { places: mots, cle } = placerMots(g);
  return (
    <SurfaceSchema
      id={id}
      className="fx-graphique"
      data-attente={enAttente ? '' : undefined}
      data-dense={places > 40 ? '' : undefined}
    >
      {g.paire || g.unite ? (
        <p className="fx-graphique-tete" aria-hidden="true">
          {g.paire ? <b>{g.paire}</b> : null} {g.unite}
        </p>
      ) : null}
      <div
        ref={ref}
        key={tour}
        className="fx-graphique-champ"
        role="img"
        aria-label={direGraphique(g, question)}
        data-joue={joue ? '' : undefined}
        style={{ maxWidth: Math.max(LARGEUR_MIN_BUREAU, places * LARGEUR_BOUGIE) }}
      >
        <div className="fx-graphique-fond">
          {g.reperes
            .filter((r) => r.sorte === 'zone' || r.sorte === 'position' || r.sorte === 'poussee')
            .map((r, i) => (
              <Marque key={i} g={g} r={r} />
            ))}
        </div>
        <div className="fx-bougies fx-graphique-bougies">
          <Bougies
            bougies={bougiesDe(g)}
            champ={{ largeur: 100, hauteur: 100, demi }}
            styleDe={(rang) =>
              ({ '--part': Number((rang / g.bougies.length).toFixed(3)) }) as CSSProperties
            }
          />
        </div>
        <div className="fx-graphique-reperes">
          {g.reperes
            .filter((r) => r.sorte !== 'zone' && r.sorte !== 'position' && r.sorte !== 'poussee')
            .map((r, i) => (
              <Marque key={i} g={g} r={r} />
            ))}
          {mots.map(({ mot, sorte, x, y, part, dy }, i) => (
            <span
              key={i}
              data-mot={sorte}
              style={{
                left: pc(x),
                top: `calc(${y}% + ${dy}px)`,
                transform: part > 0 ? `translateX(-${part * 100}%)` : undefined,
              }}
            >
              {mot}
            </span>
          ))}
        </div>
      </div>
      {cle.length > 0 ? (
        // Heard already in the name of the chart.
        <ul className="fx-graphique-cle" aria-hidden="true">
          {cle.map(({ mot, sorte }) => (
            <li key={sorte}>
              <i data-marque={sorte} />
              {mot}
            </li>
          ))}
        </ul>
      ) : null}
      {g.legende ? (
        <p className="fx-graphique-legende">
          <Enligne texte={g.legende} videoId={videoId} onRevoir={onRevoir} />
        </p>
      ) : null}
    </SurfaceSchema>
  );
}
