import { SurfaceSchema, type SchemaProps } from './commun';
import { AvecNombres } from './tableau-regles';
import { coteACote } from '@/lib/pedagogie/gravure/regles-prop';

/**
 * Schema `regles-cote-a-cote` (module 3): two firms, rule against rule, a true table. The card prefers neither, so the two
 * columns are the same light, the same width, the same type, and nothing here can be held. What a page does not write is
 * said in its own words, in a quieter ink: an absence stays an absence. Narrow, each cell names its firm and the programme
 * it speaks of: a rule of one programme is never read as the rule of the whole firm.
 */
const MUETTE = /la page ne /u;

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const { societes, avant, rangees } = coteACote(lignes);
  const minutes = { videoId, onRevoir };
  return (
    <SurfaceSchema id={id} className="fx-face">
      {avant.map((ligne) => (
        <p key={ligne} className="fx-face-avant">
          <AvecNombres texte={ligne} {...minutes} />
        </p>
      ))}
      <table
        className="fx-face-table"
        role="table"
        aria-label={societes.map((s) => s.nom).join(', ')}
      >
        <thead className="fx-face-tete" role="rowgroup">
          <tr role="row">
            <td role="cell" />
            {societes.map((s) => (
              <th key={s.nom} role="columnheader" scope="col">
                <span className="fx-face-nom">{s.nom}</span>
                {s.precision ? <span className="fx-face-precision">{s.precision}</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rangees.map(({ entete, cellules }, i) => (
            <tr key={i} role="row" className="fx-face-rangee">
              <th role="rowheader" scope="row">
                {entete}
              </th>
              {cellules.map((phrases, k) => (
                <td key={k} role="cell">
                  <span className="fx-face-qui" aria-hidden="true">
                    <span className="fx-face-nom">{societes[k]?.nom}</span>
                    {societes[k]?.precision ? `, ${societes[k].precision}` : null}
                  </span>
                  {phrases.map((p, j) => (
                    <span
                      key={j}
                      className="fx-face-phrase"
                      data-muette={MUETTE.test(p) ? '' : undefined}
                    >
                      <AvecNombres texte={p} {...minutes} />
                      {j < phrases.length - 1 ? ' ' : null}
                    </span>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </SurfaceSchema>
  );
}
