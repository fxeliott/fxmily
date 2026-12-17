'use client';

import type { SchemaProps } from './commun';
import { CadreRef } from './ref-cadre';
import { PHOTOS } from './ref-photos';

/**
 * Reference `ref-madoff-courbe` (module 1, card "Fxmily passée à la grille", questions 1, 4 and 10). A curve too
 * regular beside the curve of a real market, on the same scale. Its structure only comes from a public count (Time,
 * February 2009, as cited by the article on Harry Markopolos): over 87 months, 3 losing months reported by Madoff,
 * 28 for the S&P 500. The sizes of the months are drawn, not recorded: no axis, no year, no figure on the drawing.
 * Never set beside an answer of Fxmily (mandate): it lives on the drawing of the ten questions.
 */
export const LEGENDE =
  'Bernard Madoff : des rendements trop réguliers, signalés à la SEC dès 2000 par Harry Markopolos.';
export const DESCRIPTION =
  'Deux courbes sur la même échelle : un vrai marché monte en dents de scie, avec des baisses ; la courbe de Madoff monte presque en ligne droite, sans presque jamais baisser.';

export const MOIS = 87;
export const PERTES = { reguliere: 3, marche: 28 } as const;

/** A fixed draw (Park and Miller), so the server and the browser draw the same curve. */
function tirage(graine: number) {
  let s = graine;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** The value month after month, from 1: `pertes` months lose, the others gain, sizes drawn in the two ranges. */
export function serie(
  pertes: number,
  graine: number,
  gain: readonly [number, number],
  perte: readonly [number, number],
): number[] {
  const hasard = tirage(graine);
  const perdants = new Set(
    Array.from({ length: MOIS }, (_, i) => ({ i, r: hasard() }))
      .sort((a, b) => a.r - b.r)
      .slice(0, pertes)
      .map((m) => m.i),
  );
  const valeurs = [1];
  for (let i = 0; i < MOIS; i++) {
    const [bas, haut] = perdants.has(i) ? perte : gain;
    const r = bas + hasard() * (haut - bas);
    valeurs.push(valeurs[i]! * (1 + (perdants.has(i) ? -r : r)));
  }
  return valeurs;
}

export const REGULIERE = serie(PERTES.reguliere, 7, [0.007, 0.013], [0.001, 0.004]);
export const MARCHE = serie(PERTES.marche, 11, [0.015, 0.055], [0.015, 0.06]);

const HAUT = Math.max(...REGULIERE, ...MARCHE);
const BAS = Math.min(...REGULIERE, ...MARCHE);
const points = (valeurs: readonly number[]) =>
  valeurs
    .map(
      (v, i) =>
        `${(14 + (i * 272) / MOIS).toFixed(1)},${(12 + ((HAUT - v) / (HAUT - BAS)) * 146).toFixed(1)}`,
    )
    .join(' ');

export function Schema({ id }: SchemaProps) {
  return (
    <CadreRef
      id={id}
      classe="fx-ref-madoff-courbe"
      legende={LEGENDE}
      photo={PHOTOS['ref-madoff-courbe']}
    >
      <svg
        className="fx-ref-madoff-courbe-dessin"
        viewBox="0 0 300 170"
        role="img"
        aria-label={DESCRIPTION}
      >
        <line className="fx-ref-madoff-courbe-axe" x1="14" y1="164" x2="286" y2="164" />
        <polyline className="fx-ref-madoff-courbe-marche" points={points(MARCHE)} />
        <polyline className="fx-ref-madoff-courbe-reguliere" points={points(REGULIERE)} />
      </svg>
      <ul className="fx-ref-madoff-courbe-cles" aria-hidden="true">
        <li data-serie="marche">
          <span className="fx-ref-madoff-courbe-trait" />
          Un vrai marché
        </li>
        <li data-serie="reguliere">
          <span className="fx-ref-madoff-courbe-trait" />
          Madoff : trop régulière
        </li>
      </ul>
    </CadreRef>
  );
}
