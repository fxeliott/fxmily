'use client';

import { Fragment, useState, type CSSProperties } from 'react';

import { Enligne, marqueursDe, sansReperes, type Revoir } from '../bloc-texte';
import { SurfaceSchema, type SchemaProps } from './commun';
import { teteEtSuite } from './ligne-du-bloc';
import { typographier } from '@/lib/pedagogie/copy';
import { soufflesDe, tableauDe, type Famille } from '@/lib/pedagogie/gravure/regles-prop';

/**
 * The rules of a prop firm, a true table (module 3): one row per model, one column per family of rules, the figures in
 * weight. No grid: each model lies on its own soft band of light. The member finds his model: his hand lights its band, and
 * a press on its name holds it there, in blue, while he reads across ; a second press lets it go. On a narrow surface each
 * model is its own block, each figure next to the name of its rule. The roles are written out, because a table laid out as
 * blocks would lose them.
 */
const INSECABLE = String.fromCharCode(0xa0);
const NOMBRE = new RegExp(`(\\d+(?:,\\d+)?${INSECABLE}[%$]|\\d+:\\d+)`, 'u');

/** The minute of a line, and what plays it again: every phrase of a rule keeps its own. */
export interface Minutes {
  videoId: string | null;
  onRevoir?: Revoir | undefined;
}

/** Words of the block, their figures in weight and never cut from their unit ; the minute they say, a chip after them. */
export function AvecNombres({ texte, videoId, onRevoir }: Minutes & { texte: string }) {
  const minutes = marqueursDe(texte).map((m) => `[${m.videoId} ${m.temps}]`);
  return (
    <>
      {typographier(sansReperes(texte))
        .replace(/(\d) \$/gu, `$1${INSECABLE}$$`)
        .split(NOMBRE)
        .map((m, i) => (i % 2 ? <b key={i}>{m}</b> : <Fragment key={i}>{m}</Fragment>))}
      {minutes.length > 0 ? (
        <>
          {INSECABLE}
          <Enligne texte={minutes.join(' ')} videoId={videoId} onRevoir={onRevoir} />
        </>
      ) : null}
    </>
  );
}

/** A line on its own: what it names in weight, then its words. */
function Note({ ligne, ...minutes }: Minutes & { ligne: string }) {
  const { tete, suite } = teteEtSuite(ligne);
  return (
    <>
      {tete ? <strong>{`${tete}${INSECABLE}: `}</strong> : null}
      <AvecNombres texte={suite} {...minutes} />
    </>
  );
}

export function TableauRegles({
  id,
  lignes,
  ordre,
  videoId,
  onRevoir,
}: Pick<SchemaProps, 'id' | 'lignes'> & Minutes & { ordre: readonly Famille[] }) {
  const [tenu, setTenu] = useState<number | null>(null);
  const { entetes, modeles, pied } = tableauDe(lignes);
  const colonnes = ordre.filter((f) =>
    modeles.some((m) => m.cellules.some((c) => c.familles.includes(f))),
  );
  const largeur = colonnes.length + 1;
  const minutes = { videoId, onRevoir };
  return (
    <SurfaceSchema id={id} className="fx-regles">
      <table
        className="fx-regles-table"
        role="table"
        style={{ '--fx-regles-n': colonnes.length } as CSSProperties}
        data-colonnes={colonnes.length}
        aria-label={modeles.map((m) => m.nom).join(', ')}
      >
        <thead className="fx-regles-tete" role="rowgroup">
          <tr role="row">
            <td role="cell" />
            {colonnes.map((f) => (
              <th key={f} role="columnheader" scope="col">
                {entetes[f]}
              </th>
            ))}
          </tr>
        </thead>
        {modeles.map((m, i) => {
          const souffles = soufflesDe(m, colonnes);
          return (
            <tbody
              key={m.nom}
              className="fx-regles-modele"
              role="rowgroup"
              data-tenu={tenu === i ? '' : undefined}
            >
              <tr role="row">
                <th role="rowheader" scope="row" className="fx-regles-qui">
                  <button
                    type="button"
                    aria-pressed={tenu === i}
                    onClick={() => setTenu(tenu === i ? null : i)}
                  >
                    {m.nom}
                  </button>
                  {m.adresse ? <span className="fx-regles-adresse">{m.adresse}</span> : null}
                </th>
                {colonnes.map((f, k) => {
                  const c = m.cellules.find((d) => d.familles.includes(f));
                  // One breath for two rules is said once, from the first of their columns to the last, when its model says
                  // nothing between the two ; on the first otherwise.
                  const souffle = souffles.find((s) => k >= s.de && k <= s.a);
                  if (souffle && k > souffle.de) return null;
                  if (!c || (!souffle && k > colonnes.findIndex((g) => c.familles.includes(g))))
                    return <td key={f} role="cell" data-vide="" />;
                  const entier = c.familles.length > 1;
                  const large = souffle ? souffle.a - souffle.de + 1 : undefined;
                  return (
                    <td
                      key={f}
                      role="cell"
                      colSpan={large}
                      aria-colspan={large}
                      data-large={entier ? '' : undefined}
                      style={large ? ({ '--fx-regles-large': large } as CSSProperties) : undefined}
                    >
                      {entier ? null : (
                        <span className="fx-regles-nom" aria-hidden="true">
                          {c.nom || entetes[f]}
                        </span>
                      )}
                      <span className="fx-regles-mots">
                        {c.nom ? <span className="fx-regles-propre">{`${c.nom} `}</span> : null}
                        <AvecNombres texte={c.mots} {...minutes} />
                      </span>
                    </td>
                  );
                })}
              </tr>
              {m.notes.map((note) => (
                <tr key={note} role="row" className="fx-regles-note">
                  <td role="cell" colSpan={largeur} aria-colspan={largeur}>
                    <Note ligne={note} {...minutes} />
                  </td>
                </tr>
              ))}
            </tbody>
          );
        })}
        {pied.length > 0 ? (
          <tfoot className="fx-regles-pied" role="rowgroup">
            {pied.map((ligne) => (
              <tr key={ligne} role="row">
                <td role="cell" colSpan={largeur} aria-colspan={largeur}>
                  <Note ligne={ligne} {...minutes} />
                </td>
              </tr>
            ))}
          </tfoot>
        ) : null}
      </table>
    </SurfaceSchema>
  );
}
