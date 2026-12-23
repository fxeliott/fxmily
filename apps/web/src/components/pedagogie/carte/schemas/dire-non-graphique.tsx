import { memo, type CSSProperties } from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import {
  CAMPS,
  dessiner,
  joursDe,
  type Boite,
  type Camp,
  type Graphique,
} from '@/lib/pedagogie/dire-non-graphique';

import { Bougies } from './bougies-pleines';

/**
 * The chart of one situation of « Dire non »: the candles, the zones with their names under it, where he would go in, and
 * once he has answered, what it was about. Hidden from a screen reader: the line « Vu : » says the same in words.
 */
const pct = (v: number) => `${v.toFixed(2)}%`;
const place = (b: Boite): CSSProperties => ({
  left: pct(b.x),
  top: pct(b.y),
  width: pct(b.large),
  height: pct(b.haut),
});

export const GraphiqueDuNon = memo(function GraphiqueDuNon({
  g,
  graine,
  trade = '',
  reponse,
}: {
  g: Graphique;
  graine: number;
  /** The trade it belongs to, for the days under its candles ; without it, none. */
  trade?: string;
  reponse: boolean;
}) {
  const d = dessiner(g, graine);
  const jours = joursDe(trade, d.bougies.length);
  return (
    <div className="fx-non-graphique fx-bougies" aria-hidden="true">
      {jours.map(({ rang, jour }, i) => {
        const fin = jours[i + 1]?.rang ?? d.bougies.length;
        return (
          <span
            key={rang}
            className="fx-non-jour"
            style={{ left: pct(rang * d.pas), width: pct((fin - rang) * d.pas) }}
          >
            {/* A day cut short at the left has no room for its name ; the last one has the room of what is to come. */}
            {fin - rang > 2 || fin === d.bougies.length
              ? COPY[`schema.dire-non.jour.${jour}`]
              : null}
          </span>
        );
      })}
      {d.zones.map((z, i) => (
        <span key={i} className="fx-non-prix" data-camp={z.camp} style={place(z)} />
      ))}
      <Bougies bougies={d.bougies} champ={d.champ} />
      <span className="fx-non-entree" style={{ left: pct(d.entree.x), top: pct(d.entree.y) }} />
      {reponse && d.montre ? (
        <span className="fx-non-montre" data-sorte={d.montre.sorte} style={place(d.montre)} />
      ) : null}
    </div>
  );
});

/** What the marks of the chart are called: the zones it has, in one order, then his entry. */
export function Legende({ g }: { g: Graphique }) {
  const camps: readonly (Camp | 'entree')[] = [
    ...CAMPS.filter((c) => g.zones.some((z) => z.camp === c)),
    'entree',
  ];
  return camps.map((c) => (
    <li key={c} data-camp={c}>
      {COPY[`schema.dire-non.graphique.${c}`]}
    </li>
  ));
}
