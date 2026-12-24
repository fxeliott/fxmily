'use client';

import { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import {
  CHAMP,
  confusion,
  finie,
  FORMES,
  marche,
  prochaine,
  reconnue,
  suite,
  type Forme,
  type Marche,
  type Marque,
  type Vu,
} from '@/lib/pedagogie/coup-d-oeil';
import { remplir } from '@/lib/pedagogie/simulateur-lecture';

import { useAppui } from './appui';
import { Bougies } from './bougies-pleines';
import { SchemaEnConstruction, SurfaceSchema, type SchemaProps } from './commun';
import { LigneDuBloc, teteEtSuite } from './ligne-du-bloc';
import { boite } from './m4a-marche';

/**
 * Schema `coup-d-oeil` (module 4): his method is a reading of charts, and no exercise showed one. Three examples, named,
 * then a market made on the spot: he names its shape, and the answer is drawn on the chart itself (the way it went, each
 * pull-back, the two bounds). Another one, until he has each shape twice in a row ; no mark, no count, nothing sent or
 * kept. The three names and what they mean are the lines of the block, in the order of `FORMES`.
 *
 * On the server, on paper and without a script: the three examples and their lines. Who cannot see the chart reads it in
 * words, candle by candle in order, never its name. The focus follows a gesture, never the load.
 */

/** The seeds of the three examples: one of each, the first and the last going up, the second down. */
const EXEMPLES: Readonly<Record<Forme, number>> = { directe: 3, structuree: 12, consolidation: 8 };
const abonner = () => () => {};
const useScript = () =>
  useSyncExternalStore(
    abonner,
    () => true,
    () => false,
  );
const pct = (v: number) => `${v.toFixed(2)}%`;

function Trace({ marque }: { marque: Marque }) {
  if (marque.sorte === 'trait')
    return (
      <svg className="fx-oeil-trait" {...boite(100, 100)}>
        <line x1={marque.de[0]} y1={marque.de[1]} x2={marque.a[0]} y2={marque.a[1]} />
      </svg>
    );
  if (marque.sorte === 'borne')
    return <span className="fx-oeil-borne" style={{ top: pct(marque.y) }} />;
  return (
    <span
      className="fx-oeil-recul"
      style={{
        left: pct(marque.x),
        top: pct(marque.y),
        width: pct(marque.large + 4),
        height: pct(marque.haut + 10),
      }}
    />
  );
}

const Graphique = memo(function Graphique({ m, marques }: { m: Marche; marques: boolean }) {
  return (
    <div className="fx-oeil-champ fx-bougies" aria-hidden="true">
      <Bougies bougies={m.bougies} champ={CHAMP} />
      {marques ? m.marques.map((x, i) => <Trace key={i} marque={x} />) : null}
    </div>
  );
});

/** The chart in words: how many candles go up, then down, then up, in their order. */
const enMots = (m: Marche) =>
  remplir(COPY['schema.coup-d-oeil.en-mots'], {
    n: String(m.bougies.length),
    suite: suite(m.bougies)
      .map(({ monte, n }) =>
        remplir(
          COPY[
            monte
              ? n > 1
                ? 'schema.coup-d-oeil.montent'
                : 'schema.coup-d-oeil.monte'
              : n > 1
                ? 'schema.coup-d-oeil.descendent'
                : 'schema.coup-d-oeil.descend'
          ],
          { n: String(n) },
        ),
      )
      .join(', '),
  });

const tirer = (vus: readonly Vu[]): Marche =>
  marche(prochaine(vus, Math.random()), Math.floor(Math.random() * 2 ** 31));

type Noms = Readonly<Record<Forme, { nom: string; dit: string }>>;

function Jeu({ noms }: { noms: Noms }) {
  const [vus, setVus] = useState<readonly Vu[]>([]);
  const [m, setM] = useState<Marche>(() => tirer([]));
  const [choix, setChoix] = useState<Forme | null>(null);
  const [arret, setArret] = useState(false);
  const zone = useRef<HTMLDivElement>(null);
  const { aussitot, apresGeste } = useAppui();

  useEffect(() => {
    if (apresGeste.current)
      zone.current?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
  }, [m, choix, arret, apresGeste]);

  const choisir = (f: Forme) => {
    if (choix !== null || aussitot()) return;
    setChoix(f);
    setVus([...vus, { forme: m.forme, choix: f }]);
  };
  const suivant = () => {
    if (aussitot()) return;
    if (finie(vus)) return setArret(true);
    setChoix(null);
    setM(tirer(vus));
  };
  const recommencer = () => {
    if (aussitot()) return;
    setVus([]);
    setChoix(null);
    setArret(false);
    setM(tirer([]));
  };

  if (arret) {
    const manque = FORMES.every((f) => reconnue(f, vus)) ? null : confusion(vus);
    return (
      <div ref={zone} className="fx-oeil-jeu">
        <p className="fx-oeil-question" tabIndex={-1} data-focus="">
          {manque
            ? remplir(COPY['schema.coup-d-oeil.encore'], {
                forme: noms[manque.forme].nom,
                choix: noms[manque.choix].nom,
              })
            : COPY['schema.coup-d-oeil.fini']}
        </p>
        <div className="fx-oeil-gestes">
          <button type="button" className="fx-btn fx-btn-calme" onClick={recommencer}>
            {COPY['schema.coup-d-oeil.recommencer']}
          </button>
        </div>
      </div>
    );
  }
  const juste = choix === m.forme;
  return (
    <div ref={zone} className="fx-oeil-jeu">
      <p className="fx-oeil-question" tabIndex={-1} data-focus={choix === null ? '' : undefined}>
        {COPY['schema.coup-d-oeil.question']}
        <span className="sr-only"> {enMots(m)}</span>
      </p>
      <Graphique m={m} marques={choix !== null} />
      <div className="fx-oeil-choix" role="group" aria-label={COPY['schema.coup-d-oeil.question']}>
        {FORMES.map((f) => (
          <button
            key={f}
            type="button"
            className="fx-btn fx-btn-calme"
            aria-pressed={choix === f}
            aria-disabled={choix === null ? undefined : true}
            data-bonne={choix !== null && f === m.forme ? '' : undefined}
            onClick={() => choisir(f)}
          >
            {noms[f].nom}
          </button>
        ))}
      </div>
      {/* Always its place, so the buttons never move under his thumb. */}
      <div className="fx-oeil-reponse">
        {choix === null ? null : (
          <>
            <p
              className="fx-oeil-verdict"
              tabIndex={-1}
              data-focus=""
              data-juste={juste ? '' : undefined}
            >
              {remplir(COPY[juste ? 'schema.coup-d-oeil.juste' : 'schema.coup-d-oeil.pas-encore'], {
                forme: noms[m.forme].nom,
              })}
            </p>
            <p className="fx-oeil-pourquoi">{COPY[`schema.coup-d-oeil.marque.${m.forme}`]}</p>
            <button type="button" className="fx-btn" onClick={suivant}>
              {COPY[finie(vus) ? 'schema.coup-d-oeil.voir' : 'schema.coup-d-oeil.suivant']}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const script = useScript();
  const dites = lignes.map(teteEtSuite);
  if (dites.length !== FORMES.length || dites.some((l) => !l.tete || !l.suite))
    return <SchemaEnConstruction {...props} />;
  const noms = Object.fromEntries(
    FORMES.map((f, i) => [f, { nom: dites[i]!.tete, dit: dites[i]!.suite }]),
  ) as unknown as Noms;
  return (
    <SurfaceSchema
      id={id}
      className="fx-oeil"
      titre={COPY['schema.coup-d-oeil.titre']}
      consigne={COPY['schema.coup-d-oeil.consigne']}
    >
      <ul className="fx-oeil-exemples">
        {FORMES.map((f, i) => (
          <li key={f}>
            <Graphique m={marche(f, EXEMPLES[f])} marques />
            <p>
              <LigneDuBloc ligne={lignes[i]!} videoId={videoId} onRevoir={onRevoir} />
            </p>
          </li>
        ))}
      </ul>
      {script ? <Jeu noms={noms} /> : null}
    </SurfaceSchema>
  );
}
