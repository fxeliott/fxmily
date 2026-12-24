'use client';

import { memo, useId, useState } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  A,
  BASCULE,
  CHAMP_JOUR as CHAMP,
  DE,
  EQUITE,
  MOMENT,
  NIVEAU,
  SOLDE,
  bande,
  chemin,
  couper,
  disent,
  margeA,
  margeDuSolde,
  nombresDuJour,
  placeY,
  unChiffre,
  valeurA,
  xA,
} from '@/lib/pedagogie/gravure/marge';
import { remplir } from '@/lib/pedagogie/simulateur-lecture';

import {
  SchemaEnConstruction,
  SurfaceSchema,
  useMouvementPermis,
  type SchemaProps,
} from './commun';
import { Phrases } from './prop-firms-commun';
import { Tenue, type Avance } from './tenue';

/**
 * Schema `compteur-du-jour` (module 3, « la perte du jour »): one day of the card's fictional firm, from a reset to the
 * next. The balance moves only at a close, in steps ; the equity lives ; the level of the day is a line of ink. Between the
 * equity and the level, the margin is light: it narrows and widens ; the hand drops from the equity, and its number rides
 * at its foot, in a lane where no line, bar, number or name ever goes. Each of the two lines is named where it runs on
 * top and alone: the balance before noon, the equity after the reset. At the moment of
 * the exercise a hollow bar shows what the balance alone would make him believe (3), a full one what is left (1,5). At the
 * reset the base of the next day takes the higher of the two, and the level steps down with it.
 *
 * Every number of the sentences is read on the drawn lines (marge.ts): sentences that say other numbers are not drawn. At
 * rest, on the server, on paper and under reduced motion the day is whole ; the drawing is hidden from a screen reader,
 * which reads the same numbers in the sentences.
 */
const ATTENDUS = nombresDuJour();
const MARGE = DE / 100;
const pc = (v: number) => `${Number(v.toFixed(3))}%`;

/** Which side of the hand its number hangs, so that it never leaves the drawing. */
export const cote = (x: number): string => (x < 20 ? 'debut' : x > 80 ? 'fin' : 'milieu');

/** What the hand reads at this share of the ruler: the margin between the equity and the level. */
function lu(t: number) {
  const x = xA(t);
  return {
    x,
    haut: placeY(CHAMP, valeurA(EQUITE, x)),
    texte: remplir(T['schema.compteur-du-jour.marge'], { marge: unChiffre(margeA(x)) }),
  };
}

/** The lines the hand has passed: the day so far. The level is known from the morning, it is drawn whole. */
function traits(x: number) {
  const equite = couper(EQUITE, x);
  return {
    bande: bande(CHAMP, equite, couper(NIVEAU, x)),
    equite: chemin(CHAMP, equite),
    solde: chemin(CHAMP, couper(SOLDE, x)),
  };
}

const REPOS = traits(A);
const LU = lu(1);
const NOMS = ['bande', 'equite', 'solde'] as const;

const avancer: Avance = (t, racine) => {
  const d = traits(xA(t));
  NOMS.forEach((nom) => racine.querySelector(`[data-trait="${nom}"]`)?.setAttribute('d', d[nom]));
  const l = lu(t);
  const doigt = racine.querySelector<HTMLElement>('.fx-marge-doigt');
  if (doigt) Object.assign(doigt.style, { left: pc(l.x), top: pc(l.haut) });
  const nombre = racine.querySelector<HTMLElement>('.fx-marge-lu');
  if (!nombre) return;
  nombre.textContent = l.texte;
  nombre.style.left = pc(l.x);
  nombre.dataset['cote'] = cote(l.x);
};

const y = (v: number) => pc(placeY(CHAMP, v));
const jusquA = (v: number) => pc(100 - placeY(CHAMP, v));
/** Before noon the balance runs alone above the equity: its name sits there, over its line. */
export const SOLDE_SEUL = 22;

const Scene = memo(function Scene() {
  const solde = valeurA(SOLDE, MOMENT);
  const equite = valeurA(EQUITE, MOMENT);
  const niveau = valeurA(NIVEAU, DE);
  const demain = valeurA(NIVEAU, BASCULE);
  return (
    <div className="fx-marge-dessin" data-dessin="jour" aria-hidden="true">
      <span className="fx-marge-remise" style={{ left: pc(BASCULE) }}>
        <span className="fx-marge-mot" data-mot="remise" data-cote="avant">
          {T['schema.compteur-du-jour.remise']}
        </span>
      </span>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path data-trait="bande" d={REPOS.bande} />
        <path data-trait="niveau" d={chemin(CHAMP, NIVEAU)} />
        <path data-trait="solde" d={REPOS.solde} />
        <path data-trait="equite" d={REPOS.equite} />
      </svg>
      <span
        className="fx-marge-creux"
        style={{ left: pc(MOMENT), top: y(solde), bottom: jusquA(niveau) }}
      />
      <span
        className="fx-marge-plein"
        style={{ left: pc(MOMENT), top: y(equite), bottom: jusquA(niveau) }}
      />
      <span
        className="fx-marge-nombre"
        data-nombre="solde"
        style={{ left: pc(MOMENT), top: y((solde + equite) / 2) }}
      >
        {unChiffre(margeDuSolde(MOMENT))}
      </span>
      <span
        className="fx-marge-nombre"
        data-nombre="marge"
        style={{ left: pc(MOMENT), top: y((equite + niveau) / 2) }}
      >
        {unChiffre(margeA(MOMENT))}
      </span>
      <span
        className="fx-marge-mot"
        data-mot="solde"
        data-place="dessus"
        style={{ left: pc(SOLDE_SEUL), top: y(valeurA(SOLDE, SOLDE_SEUL)) }}
      >
        {T['schema.compteur-du-jour.solde']}
      </span>
      <span
        className="fx-marge-mot"
        data-mot="equite"
        data-place="dessus"
        data-cote="apres"
        style={{ left: pc(BASCULE), top: y(valeurA(EQUITE, A)) }}
      >
        {T['schema.compteur-du-jour.equite']}
      </span>
      <span
        className="fx-marge-mot"
        data-mot="niveau"
        data-place="dessous"
        data-cote="debut"
        style={{ left: pc(DE), top: y(niveau) }}
      >
        {remplir(T['schema.compteur-du-jour.niveau'], { niveau: unChiffre(niveau) })}
      </span>
      <span
        className="fx-marge-mot"
        data-mot="niveau-demain"
        data-place="milieu"
        data-cote="avant"
        style={{ left: pc(BASCULE), top: y(demain) }}
      >
        {remplir(T['schema.compteur-du-jour.niveau'], { niveau: unChiffre(demain) })}
      </span>
      <span className="fx-marge-doigt" style={{ left: pc(LU.x), top: pc(LU.haut) }} />
      <span className="fx-marge-lu" data-cote={cote(LU.x)} style={{ left: pc(LU.x) }}>
        {LU.texte}
      </span>
    </div>
  );
});

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  if (!disent(lignes, ATTENDUS)) return <SchemaEnConstruction {...props} />;
  return (
    <SurfaceSchema
      id={id}
      className="fx-marge"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <Tenue
        rejeu={tour}
        duree={4200}
        marge={MARGE}
        decritPar={`${cle}-phrases`}
        onAvance={avancer}
      >
        <Scene />
      </Tenue>
      <ul className="fx-marge-legende" aria-hidden="true">
        <li data-forme="pleine">{T['schema.compteur-du-jour.legende.marge']}</li>
        <li data-forme="creuse">{T['schema.compteur-du-jour.legende.solde']}</li>
      </ul>
      <Phrases id={`${cle}-phrases`} lignes={lignes} videoId={videoId} onRevoir={onRevoir} />
    </SurfaceSchema>
  );
}
