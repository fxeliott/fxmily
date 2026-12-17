import {
  Fragment,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';

import { SurfaceSchema, useEntreeParLeBas, useMouvementPermis, type SchemaProps } from './commun';
import { COPY as T, avecCoupuresEcrites } from '@/lib/pedagogie/copy';
// The reader of the block is shared with the action that keeps where he filed (one reader, never two).
import { lireMatrice } from '@/lib/pedagogie/quatre-cases';

/**
 * Card 7, schema `quatre-cases`: the matrix decision x result of module 1
 * (schema-module.tsx, bougies-grille.tsx) brought to the card, in its spirit and its conventions (columns: the
 * decision ; rows: the result ; never red nor green), but
 * every word from the card's block, cut at its colon and its comma: the heads are the block's own « Bonne décision »,
 * « trade gagnant »..., each cell its verdict. The block of copy.ts for module 1 says it otherwise: never copied here.
 *
 * The gesture of the card's question: the member files his two trades. The row is given by the result (his last
 * winner can only sit on the winning row), so the only choice left to him is the column, his decision: the drawing is
 * the lesson (judge on the plan, never on the result). A tap on a cell files the trade of its row there ; a tap on the
 * other cell of the row moves it across (the change is the content: same result, other decision, other verdict) ; a
 * tap on the same cell takes it back. Kept in the tab, read back while it stays open. The matrix draws itself once
 * in view, each cell then receiving its verdict (400 ms at most per step) ; complete and still under reduced motion.
 *
 * The common surface and its one title form (title, then the instruction) ; each cell a plane of the
 * surface (matter and shadow, never a very light grey on white) ; an empty cell shows no slot at all: under the hand only,
 * the light of the trade that would land there (written by the sheet, from `data-jeton`) ; no cell is lit before he files
 * (a lit one looks chosen and whispers the answer), his blue is where he filed ; the filed trade lands under the
 * verdict, in a place kept so nothing jumps, and glides from its other cell when it moves ; the closing message takes room only once both trades are filed (it left 50 px empty).
 */

const NBSP = String.fromCharCode(0xa0);
/** The filing lives in the tab (sessionStorage), as the draft of the card: it leaves with the
 *  tab, never left behind on a shared device ; keyed by the card and its block. */
const cleStockage = (carte: number, id: string) => `fx-carte-rangement:${carte}.${id}`;

type Rangement = readonly [number | null, number | null];

/** No subscription: the filing is written by this schema only ; React reads it again on each render. */
const sansAbonnement = () => () => {};
function lireStocke(cle: string): string | null {
  try {
    return window.sessionStorage.getItem(cle);
  } catch {
    return null; /* storage refused: start empty */
  }
}

function lire(brut: string | null): Rangement {
  try {
    const v: unknown = JSON.parse(brut ?? 'null');
    if (Array.isArray(v) && v.length === 2 && v.every((x) => x === null || x === 0 || x === 1))
      return [v[0] as number | null, v[1] as number | null];
  } catch {
    /* storage refused or empty: start empty */
  }
  return [null, null];
}

function ecrire(cle: string, r: Rangement) {
  try {
    window.sessionStorage.setItem(cle, JSON.stringify(r));
  } catch {
    /* storage refused: the filing lives as long as the page */
  }
}

type Phase = 'fin' | 'joue';

export function Schema({ id, lignes, carte, onGeste }: SchemaProps) {
  const cle = cleStockage(carte, id);
  const { decisions, resultats, grille } = lireMatrice(lignes);
  const cadre = useRef<HTMLDivElement>(null);
  // The permission to play and the filing kept in the tab are read during the render (the server
  // reads neither: still, empty), never set in an effect ; once the member files a trade, his filing is the page's own.
  const permis = useMouvementPermis();
  const [joue, setJoue] = useState(false);
  // Final at rest ; the matrix plays from its entry from below (commun.tsx).
  const phase: Phase = joue && permis ? 'joue' : 'fin';
  const jouer = useCallback(() => setJoue(true), []);
  useEntreeParLeBas(cadre, jouer, permis);
  const stocke = useSyncExternalStore(
    sansAbonnement,
    () => lireStocke(cle),
    () => null,
  );
  const [pose, setRange] = useState<Rangement | null>(null);
  const range = pose ?? lire(stocke);
  const [depuis, setDepuis] = useState<readonly [string, string]>(['', '']);

  const jeton = (r: number) =>
    T[r === 0 ? 'schema.quatre-cases.gagnant' : 'schema.quatre-cases.perdant'];

  function ranger(r: number, c: number) {
    const avant = range[r] ?? null;
    const apres = avant === c ? null : c;
    const suivant: Rangement = r === 0 ? [apres, range[1]] : [range[0], apres];
    // Where the token comes from: across its row (left or right), or from nowhere.
    const sens = avant === null || apres === null ? 'rien' : avant < apres ? 'gauche' : 'droite';
    setDepuis(r === 0 ? [sens, depuis[1]] : [depuis[0], sens]);
    setRange(suivant);
    ecrire(cle, suivant);
    // Where his two trades are now, in the words of the card (the decision of each column) ; a trade taken back
    // is a gesture too. The tab still keeps the filing for the page ; the journal keeps it for him.
    const decision = (c: number | null) => (c === null ? null : (decisions[c] ?? null));
    onGeste?.({
      exercice: 'quatre-cases',
      gagnant: decision(suivant[0]),
      perdant: decision(suivant[1]),
      version: 1,
    });
  }

  if (decisions.length !== 2 || resultats.length !== 2) return null;
  const complet = range[0] !== null && range[1] !== null;
  let rangCase = 0;

  return (
    <SurfaceSchema
      id={id}
      className="fx-cases"
      data-phase={phase}
      titre={T['schema.quatre-cases.titre']}
      consigne={T['schema.quatre-cases.consigne']}
    >
      <div
        ref={cadre}
        className="fx-cases-grille"
        role="group"
        aria-label={T['schema.quatre-cases.titre']}
      >
        <p className="fx-cases-axe" aria-hidden="true">
          <span>{T['schema.quatre-cases.axe-decision']}</span>
        </p>
        {decisions.map((d) => (
          <p key={d} className="fx-cases-tete" aria-hidden="true">
            {d}
          </p>
        ))}
        {resultats.map((res, r) => (
          <Fragment key={res}>
            <p className="fx-cases-rang" aria-hidden="true">
              <span>{res}</span>
            </p>
            {decisions.map((d, c) => {
              const cellule = grille[r]![c];
              if (!cellule) return <div key={d} />;
              const ici = range[r] === c;
              const i = rangCase++;
              return (
                <button
                  key={d}
                  type="button"
                  className="fx-carte-plan fx-cases-case"
                  style={{ '--fx-cases-i': i } as CSSProperties}
                  data-decision={c === 0 ? 'bonne' : 'mauvaise'}
                  data-ici={ici ? '' : undefined}
                  aria-pressed={ici}
                  aria-label={`${cellule.ligne} ${jeton(r)}`}
                  onClick={() => ranger(r, c)}
                >
                  {/* A word goes to the line only at a written cut (copy.ts), on the visible verdict
                      only ; the name of the cell (aria-label above) keeps the whole word. */}
                  <span className="fx-cases-verdict">
                    {avecCoupuresEcrites(cellule.verdict.replace(/ ([,;])/g, `${NBSP}$1`))}
                  </span>
                  <span className="fx-cases-place" data-jeton={jeton(r)}>
                    {ici ? (
                      <span
                        key={`${depuis[r]}-${c}`}
                        className="fx-cases-jeton"
                        data-depuis={depuis[r]}
                      >
                        {jeton(r)}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
      <div className="fx-cases-ensuite" aria-live="polite">
        {complet ? <p>{T['schema.quatre-cases.ensuite']}</p> : null}
      </div>
    </SurfaceSchema>
  );
}
