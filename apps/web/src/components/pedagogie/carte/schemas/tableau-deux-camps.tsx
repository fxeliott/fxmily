import { useId, type CSSProperties } from 'react';

import { Enligne } from '../bloc-texte';
import { BougiesDUnTrait } from './bougies-pleines';
import { SurfaceSchema, type SchemaProps } from './commun';
import { teteEtSuite } from './ligne-du-bloc';
import { FORCES, TAILLES, type Petit } from '@/lib/pedagogie/gravure/tableau-deux-camps';

/**
 * Module 4, the table of the sellers: a real table, one row a question, one cell an answer. Each answer of the two first rows
 * is a small market that shows it, three pushes in order, its pull-backs built ; the last row is what he
 * decides, in his blue: one mark, and a light round it as strong as his conviction. No rule, no grid: the rows stand apart.
 */
/** The answers of a line, in order, its full stop off ; the last one keeps the word that joins it. */
export const reponses = (suite: string) =>
  suite
    .replace(/\.\s*$/, '')
    .split(/,\s+(?!ou )|,?\s+(?=ou )/)
    .filter(Boolean);

const COLONNES = 3;
const MARCHES: readonly (readonly Petit[])[] = [TAILLES, FORCES];
const FORCES_DITES = ['faible', 'moyenne', 'forte'] as const;

function Marche({ petit }: { petit: Petit }) {
  return (
    <span
      className="fx-bougies fx-camps-marche"
      aria-hidden="true"
      style={
        {
          aspectRatio: `${petit.champ.largeur} / ${petit.champ.hauteur}`,
          '--fx-camps-n': petit.bougies.length,
        } as CSSProperties
      }
    >
      <BougiesDUnTrait bougies={petit.bougies} champ={petit.champ} />
    </span>
  );
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const texte = { videoId, onRevoir };
  const verdict = lignes.length - 1;
  const nom = useId();
  return (
    <SurfaceSchema id={id} className="fx-camps">
      <table className="fx-camps-table" role="table" aria-labelledby={nom}>
        <tbody role="rowgroup">
          {lignes.map((ligne, rang) => {
            const { tete, suite } = teteEtSuite(ligne);
            const choix = reponses(suite);
            const petits = rang === verdict ? [] : (MARCHES[rang] ?? []);
            return (
              <tr key={rang} role="row" data-rang={rang === verdict ? 'verdict' : 'vendeurs'}>
                <th scope="row" role="rowheader" id={rang === verdict ? nom : undefined}>
                  <Enligne texte={tete || suite} {...texte} />
                </th>
                {(tete ? choix : []).map((mot, k) => {
                  const petit = petits.length === choix.length ? petits[k] : undefined;
                  const reste = k === choix.length - 1 ? COLONNES - choix.length + 1 : 1;
                  return (
                    <td key={k} role="cell" colSpan={reste > 1 ? reste : undefined}>
                      {petit ? <Marche petit={petit} /> : null}
                      {rang === verdict && choix.length === FORCES_DITES.length ? (
                        <span
                          className="fx-camps-conviction"
                          data-force={FORCES_DITES[k]}
                          aria-hidden="true"
                        >
                          <span className="fx-main-pose" />
                        </span>
                      ) : null}
                      <span className="fx-camps-mot">
                        <Enligne texte={mot} {...texte} />
                      </span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </SurfaceSchema>
  );
}
