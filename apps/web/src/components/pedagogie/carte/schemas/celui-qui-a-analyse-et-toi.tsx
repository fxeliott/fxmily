'use client';

import { useId, useState, type CSSProperties, type ReactNode } from 'react';

import { Enligne } from '../bloc-texte';
import { BougiesDUnTrait, traitsDe } from './bougies-pleines';
import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { Tenue, type Avance } from './tenue';
import { COPY as T, typographier } from '@/lib/pedagogie/copy';
import { sens } from '@/lib/pedagogie/gravure/b-carte5-bougie';
import {
  BOUGIES,
  CHAMP,
  COUPE,
  ENTREE,
  LIMITE,
  RANGS,
  SORTIE,
  ZONE,
  chaleurA,
  ecart,
  enCours,
  instant,
  prixA,
  scenario,
} from '@/lib/pedagogie/gravure/b-carte5-recul';

/**
 * Card 5, schema `celui-qui-a-analyse-et-toi`: one and the same price, candle by candle, drawn twice on one time axis,
 * one above the other, under one clock: the ruler, whose light goes through both drawings. The one who did the analysis
 * had drawn his entry, his zone, his limit and his scenario (a curve) before: they are there from the first moment and never
 * move ; what he decided alone carries the blue mark ringed with white. The
 * price comes near the limit without touching it, leaves the scenario twice and ends lower than it: the idea held, not the
 * line. The one who copies has an empty field: nothing is drawn ahead of the price. As it goes away from his entry the
 * ground between them thickens (« ton ventre ») ; at « moins 1 % » he cuts: his light goes out at once, his drawing turns
 * grey, and the same candles go on without him while the light of the other goes on. Nothing eases the cut: it is there or
 * it is not, on the very step of the hand.
 * Never a gain or loss colour: green and red are the candles of the market alone. The blue is only on the side of the
 * one who decided. The drawings and their words are hidden from a screen reader: the two sentences say it.
 */
const K = 'schema.celui-qui-a-analyse-et-toi';
const COTES = ['analyste', 'copieur'] as const;
type Cote = (typeof COTES)[number];
const W = CHAMP.largeur;
const H = CHAMP.hauteur;
/** The share of the width the sheet leaves empty on each side of a field: the mark of the price is under the finger. */
const MARGE = 0.025;

/** A line of the block cut at its first colon: who (its parenthesis apart, secondary), then what he lives. */
export function quiEtQuoi(ligne: string): { qui: string; precision: string; quoi: string } {
  const i = ligne.indexOf(' : ');
  const tete = i < 0 ? ligne : ligne.slice(0, i);
  const quoi = i < 0 ? '' : ligne.slice(i + 3);
  const p = /^(.*?)\s(\([^)]*\))$/.exec(tete);
  return { qui: p ? p[1]! : tete, precision: p ? p[2]! : '', quoi };
}

/** Where the word of his zone ends: at the foot of the pull-back it names, its candles and its curve just after it. */
const COUPE_DU_MOT = 170;
const enX = (x: number) => `${((x / W) * 100).toFixed(2)}%`;
const enY = (y: number) => `${((y / H) * 100).toFixed(2)}%`;
/** Read by the sheet: the moments of the story, the levels, and where the two marks stand when nothing has moved them. */
const REPERES = {
  '--fx-recul-te': instant(ENTREE).toFixed(4),
  '--fx-recul-tc': instant(COUPE).toFixed(4),
  '--fx-recul-fin': enY(SORTIE.y),
  '--fx-recul-fin-copie': enY(COUPE.y),
  '--fx-recul-entree': enY(ENTREE.y),
  '--fx-recul-coupe': enY(COUPE.y),
  '--fx-recul-limite': enY(LIMITE),
  '--fx-recul-zone': enY(ZONE.haut),
  '--fx-recul-zone-h': enY(ZONE.bas - ZONE.haut),
  '--fx-recul-zone-x': enX(ZONE.gauche),
  '--fx-recul-mot-x': enX(W - COUPE_DU_MOT),
} as CSSProperties;

/**
 * What a sheet cannot compute: the two marks ride the price (the one of the copier stays where he cut), his belly heats, the
 * candles already made are uncovered, and the one being made grows from its open, in both fields at once. Past the cut it
 * is made without him. One candle is redrawn, never the market: the step stays light on a phone.
 */
const suivreLePrix: Avance = (t, racine) => {
  const { faits, rang, bougie } = enCours(t);
  racine.style.setProperty('--fx-recul-y', enY(prixA(t * W)));
  racine.style.setProperty('--fx-recul-y-copie', enY(prixA(Math.min(t * W, COUPE.x))));
  racine.style.setProperty('--fx-recul-faits', faits.toFixed(4));
  racine.style.setProperty('--fx-recul-chaleur', chaleurA(t * W).toFixed(3));
  for (const s of racine.querySelectorAll<SVGSVGElement>('[data-en-cours]')) {
    s.toggleAttribute('data-absente', !bougie || t === 0);
    if (!bougie) continue;
    const sans = s.dataset['enCours'] === 'copieur' && rang > RANGS.coupe;
    const sorte = sans ? undefined : sens(BOUGIES[rang]!);
    // An attribute written again, even the same, makes the browser look for who reads it: only what changes is written.
    if (s.dataset['bougie'] !== sorte || s.hasAttribute('data-sans-lui') !== sans) {
      s.toggleAttribute('data-sans-lui', sans);
      if (sorte) s.dataset['bougie'] = sorte;
      else delete s.dataset['bougie'];
    }
    const traits = traitsDe([bougie], CHAMP.demi);
    [...s.children].forEach((p, i) => p.setAttribute('d', traits[i]!.d));
  }
};

function Calque({ role, children }: { role: string; children: ReactNode }) {
  return (
    <svg
      className="fx-recul-calque"
      data-calque={role}
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** The candles made, then the one being made ; those of the market he is in, or those that go on without him. */
function Marche({ cote }: { cote: Cote }) {
  const avecLui = cote === 'analyste' ? BOUGIES.length : RANGS.coupe + 1;
  return (
    <>
      <div className="fx-bougies fx-recul-marche" data-marche="avec">
        <div className="fx-recul-fixe">
          <BougiesDUnTrait bougies={BOUGIES.slice(0, avecLui)} champ={CHAMP} />
        </div>
      </div>
      {avecLui < BOUGIES.length ? (
        <div className="fx-bougies fx-recul-marche" data-marche="sans">
          <div className="fx-recul-fixe">
            <BougiesDUnTrait bougies={BOUGIES.slice(avecLui)} champ={CHAMP} eteintes />
          </div>
        </div>
      ) : null}
      <div className="fx-bougies fx-recul-marche" data-marche="en-cours">
        <svg
          className="fx-bougies-sens"
          data-en-cours={cote}
          data-absente=""
          viewBox={`0 0 ${W} ${H}`}
          aria-hidden="true"
          focusable="false"
        >
          <path data-part="meche" />
          <path data-part="corps" />
        </svg>
      </div>
    </>
  );
}

/** The light of the hand, its beam and its halo: it goes with the price, under the drawing, and never leaves the plate. */
function Lumiere() {
  return (
    <span className="fx-recul-lumiere">
      <span className="fx-recul-porte">
        <span className="fx-recul-fil" />
        <span className="fx-recul-halo" />
      </span>
    </span>
  );
}

function Prix() {
  return (
    <span className="fx-recul-porte">
      <span className="fx-recul-point" data-point="prix" />
    </span>
  );
}

/** A soft ramp along the height of the field: [place in the field, name of its stop], read by the sheet. */
function Degrade({ id, bouts }: { id: string; bouts: readonly (readonly [number, string])[] }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
      {bouts.map(([y, nom]) => (
        <stop key={nom} data-bout={nom} offset={(y / H).toFixed(3)} />
      ))}
    </linearGradient>
  );
}

function DessinAnalyste() {
  const id = useId();
  return (
    <div className="fx-recul-champ" data-cote="analyste">
      <Lumiere />
      {/* What he drew before never moves: the sheet keeps the hand out of it. */}
      <div className="fx-recul-fixe">
        <span className="fx-recul-zone" />
        <span className="fx-recul-limite" />
        <span
          className="fx-recul-point"
          data-point="limite"
          style={{ left: enX(W), top: enY(LIMITE) }}
        />
        <Calque role="carte">
          <defs>
            <linearGradient id={`${id}s`} gradientUnits="userSpaceOnUse" x1={ENTREE.x} x2={W}>
              <stop data-bout="debut" offset="0" />
              <stop data-bout="suite" offset="0.78" />
              <stop data-bout="fin" offset="1" />
            </linearGradient>
          </defs>
          <path data-trait="scenario" d={scenario()} stroke={`url(#${id}s)`} />
        </Calque>
      </div>
      <Calque role="tenu">
        <defs>
          <Degrade
            id={`${id}t`}
            bouts={[
              [34, 'gagne'],
              [ENTREE.y - 1, 'seuil-haut'],
              [ENTREE.y + 1, 'seuil-bas'],
              [132, 'recul'],
            ]}
          />
        </defs>
        <path data-trait="ecart" d={ecart(BOUGIES.length - 1)} fill={`url(#${id}t)`} />
      </Calque>
      <span className="fx-recul-position" />
      <Marche cote="analyste" />
      <span
        className="fx-recul-point"
        data-point="entree"
        style={{ left: enX(ENTREE.x), top: enY(ENTREE.y) }}
      />
      <Prix />
      <span className="fx-recul-mot" data-mot="correction">
        {T[`${K}.correction` as const]}
      </span>
      <span className="fx-recul-mot" data-mot="reprise">
        {T[`${K}.reprise` as const]}
      </span>
      <span className="fx-recul-mot" data-mot="stop">
        {T['graphique.mot.stop']}
      </span>
    </div>
  );
}

function DessinCopieur() {
  const id = useId();
  return (
    <div className="fx-recul-champ" data-cote="copieur">
      <Lumiere />
      <div className="fx-recul-allume">
        <Calque role="tenu">
          <defs>
            <Degrade
              id={`${id}v`}
              bouts={[
                [ENTREE.y, 'froid'],
                [COUPE.y, 'chaud'],
              ]}
            />
          </defs>
          <path data-trait="ventre" d={ecart(RANGS.coupe)} fill={`url(#${id}v)`} />
        </Calque>
        <span className="fx-recul-seuil" />
        <span className="fx-recul-position" />
      </div>
      <span className="fx-recul-sans-lui" />
      <Marche cote="copieur" />
      <span className="fx-recul-lame" />
      <span
        className="fx-recul-point"
        data-point="entree"
        style={{ left: enX(ENTREE.x), top: enY(ENTREE.y) }}
      />
      <Prix />
      <span
        className="fx-recul-point"
        data-point="coupe"
        style={{ left: enX(COUPE.x), top: enY(COUPE.y) }}
      />
      <span className="fx-recul-suit">
        <span className="fx-recul-mot" data-mot="ventre">
          {T[`${K}.ventre` as const]}
        </span>
        <span className="fx-recul-mot" data-mot="moins-un">
          {T[`${K}.moins-un` as const]}
        </span>
      </span>
      <span className="fx-recul-mot" data-mot="coupe">
        {T[`${K}.coupe` as const]}
      </span>
    </div>
  );
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  return (
    <SurfaceSchema
      id={id}
      className="fx-recul"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <div className="fx-recul-plan">
        {COTES.map((cote, i) => {
          const { qui, precision, quoi } = quiEtQuoi(lignes[i] ?? '');
          return (
            <section key={cote} className="fx-recul-texte" data-cote={cote}>
              <h3 className="fx-recul-qui">
                {typographier(qui)}
                {precision ? <span className="fx-recul-precision"> {precision}</span> : null}
              </h3>
              {quoi ? (
                <p className="fx-recul-quoi">
                  <Enligne texte={quoi} videoId={videoId} onRevoir={onRevoir} />
                </p>
              ) : null}
            </section>
          );
        })}
        <Tenue className="fx-recul-temps" rejeu={tour} marge={MARGE} onAvance={suivreLePrix}>
          <div className="fx-recul-scenes" style={REPERES} aria-hidden="true">
            <DessinAnalyste />
            <DessinCopieur />
          </div>
        </Tenue>
      </div>
    </SurfaceSchema>
  );
}
