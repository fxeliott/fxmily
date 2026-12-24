'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import {
  depart,
  dessinDe,
  ECART_MIN,
  finie,
  hauteurDe,
  juger,
  marcheAPoser,
  sait,
  type Bords,
  type MarcheAPoser,
  type Verdict,
} from '@/lib/pedagogie/pose-ta-zone';
import { remplir } from '@/lib/pedagogie/simulateur-lecture';

import { useAppui } from './appui';
import { Bougies } from './bougies-pleines';
import { SchemaEnConstruction, SurfaceSchema, type SchemaProps } from './commun';
import { LigneDuBloc, teteEtSuite } from './ligne-du-bloc';

/**
 * Schema `pose-ta-zone` (module 5): he lays the two edges of his zone on a market made on the spot, and the answer says
 * what his edge did: on a wick, up to the far origin, an origin left out. The two edges are two rulers under the chart, so
 * no finger ever hides the candle he aims at ; a keyboard moves them, and a screen reader hears the closes and the wicks
 * of the origins before it, in words. Until two in a row ; no mark, nothing sent or kept. The three lines of the block,
 * « Haut », « Bas », « Dehors », are the rule, word for word.
 *
 * On the server, on paper and without a script: one market with its zone laid, and the three lines.
 */

/** The market of the paper. */
const EXEMPLE = 3;
const NOMS = 3;
/** « any » has no step of its own: an arrow moves by half a price, a page by five. */
const PAS: Readonly<Record<string, number>> = {
  ArrowUp: 0.5,
  ArrowRight: 0.5,
  ArrowDown: -0.5,
  ArrowLeft: -0.5,
  PageUp: 5,
  PageDown: -5,
};
const abonner = () => () => {};
const useScript = () =>
  useSyncExternalStore(
    abonner,
    () => true,
    () => false,
  );
const pct = (v: number) => `${v.toFixed(2)}%`;
const rond = (v: number) => String(Math.round(v));

function Graphique({ m, pose, reponse }: { m: MarcheAPoser; pose: Bords; reponse: boolean }) {
  const d = dessinDe(m);
  const y = (p: number) => hauteurDe(p, m.vu);
  const bande = (b: Bords): CSSProperties => ({
    top: pct(y(b.haut)),
    height: pct(y(b.bas) - y(b.haut)),
  });
  return (
    <div className="fx-pose-champ fx-bougies" data-sens={m.sens} aria-hidden="true">
      <span className="fx-pose-zone" style={bande(pose)} />
      <Bougies bougies={d.bougies} champ={d.champ} />
      {m.origines.map((o) => (
        <span
          key={o.rang}
          className="fx-pose-fleche"
          style={{ left: pct(d.x(o.rang)), top: pct(y(o.meche)) }}
        />
      ))}
      {reponse ? (
        <>
          <span className="fx-pose-juste" style={bande(m.zone)} />
          {m.origines
            .filter((o) => !o.loin)
            .map((o) => (
              <span
                key={o.rang}
                className="fx-pose-cloture"
                style={{ left: pct(d.x(o.rang)), top: pct(y(o.cloture)) }}
              />
            ))}
        </>
      ) : null}
    </div>
  );
}

/** The market in words: its origins from the oldest, each one by its close and the end of its wick, then the price. */
const enMots = (m: MarcheAPoser) =>
  remplir(COPY[`schema.pose-ta-zone.mots.${m.sens}`], {
    suite: m.origines
      .map((o) =>
        remplir(COPY['schema.pose-ta-zone.mots.origine'], {
          cloture: rond(o.cloture),
          meche: rond(o.meche),
        }),
      )
      .join(' ; '),
    prix: rond(m.cours.at(-1)!.ferme),
  });

function Regle({
  nom,
  valeur,
  vu,
  fige,
  onValeur,
}: {
  nom: string;
  valeur: number;
  vu: Bords;
  fige: boolean;
  onValeur: (v: number) => void;
}) {
  return (
    <label className="fx-pose-regle">
      <span>{nom}</span>
      <input
        className="fx-tenue-regle"
        type="range"
        min={vu.bas}
        max={vu.haut}
        step="any"
        value={valeur}
        disabled={fige}
        autoComplete="off"
        aria-valuetext={rond(valeur)}
        style={{ '--fx-t': (valeur - vu.bas) / (vu.haut - vu.bas) } as CSSProperties}
        onChange={(e) => onValeur(Number(e.target.value))}
        onKeyDown={(e) => {
          const pas = PAS[e.key];
          if (pas === undefined) return;
          e.preventDefault();
          onValeur(Math.min(vu.haut, Math.max(vu.bas, valeur + pas)));
        }}
      />
    </label>
  );
}

const tirer = () => marcheAPoser(Math.floor(Math.random() * 2 ** 31));

function Jeu({ haut, bas }: { haut: string; bas: string }) {
  const [m, setM] = useState<MarcheAPoser>(tirer);
  const [pose, setPose] = useState<Bords>(() => depart(m));
  const [vus, setVus] = useState<readonly Verdict[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [arret, setArret] = useState(false);
  const zone = useRef<HTMLDivElement>(null);
  const { aussitot, apresGeste } = useAppui();

  useEffect(() => {
    if (apresGeste.current)
      zone.current?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
  }, [m, verdict, arret, apresGeste]);

  const neuf = () => {
    const suivant = tirer();
    setM(suivant);
    setPose(depart(suivant));
    setVerdict(null);
  };
  const presser = () => {
    if (aussitot()) return;
    if (arret) {
      setVus([]);
      setArret(false);
      neuf();
    } else if (verdict === null) {
      const v = juger(pose, m);
      setVerdict(v);
      setVus([...vus, v]);
    } else if (finie(vus)) setArret(true);
    else neuf();
  };

  const geste = arret
    ? 'recommencer'
    : verdict === null
      ? 'verifier'
      : finie(vus)
        ? 'voir'
        : 'suivant';
  return (
    <div ref={zone} className="fx-pose-jeu">
      <p className="fx-pose-question" tabIndex={-1} data-focus={verdict === null ? '' : undefined}>
        {COPY[`schema.pose-ta-zone.${m.sens}`]}
        <span className="sr-only"> {enMots(m)}</span>
      </p>
      <Graphique m={m} pose={pose} reponse={verdict !== null} />
      <p className="fx-pose-legende" data-sens={m.sens} aria-hidden="true">
        <span data-nom="origine">{COPY[`schema.pose-ta-zone.origine.${m.sens}`]}</span>
        <span data-nom="zone">{COPY['schema.pose-ta-zone.la-tienne']}</span>
        {/* Its place is kept before it is said: nothing moves under his thumb. */}
        <span data-nom="juste" data-la={verdict === null ? undefined : ''}>
          {COPY['schema.pose-ta-zone.clotures']}
        </span>
      </p>
      <div className="fx-pose-regles">
        <Regle
          nom={haut}
          valeur={pose.haut}
          vu={m.vu}
          fige={verdict !== null}
          onValeur={(v) => setPose({ ...pose, haut: Math.max(v, pose.bas + ECART_MIN) })}
        />
        <Regle
          nom={bas}
          valeur={pose.bas}
          vu={m.vu}
          fige={verdict !== null}
          onValeur={(v) => setPose({ ...pose, bas: Math.min(v, pose.haut - ECART_MIN) })}
        />
      </div>
      {/* Always its place, so the button never moves under his thumb. */}
      <div className="fx-pose-reponse">
        <button type="button" className="fx-btn" onClick={presser}>
          {COPY[`schema.pose-ta-zone.${geste}`]}
        </button>
        {verdict === null ? null : (
          <p
            className="fx-pose-verdict"
            tabIndex={-1}
            data-focus=""
            data-juste={verdict === 'juste' ? '' : undefined}
          >
            {arret
              ? COPY[sait(vus) ? 'schema.pose-ta-zone.fini' : 'schema.pose-ta-zone.encore']
              : COPY[`schema.pose-ta-zone.dit.${verdict}`]}
          </p>
        )}
      </div>
    </div>
  );
}

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const script = useScript();
  const tetes = lignes.map((l) => teteEtSuite(l).tete);
  if (lignes.length !== NOMS || tetes.some((t) => !t)) return <SchemaEnConstruction {...props} />;
  const exemple = marcheAPoser(EXEMPLE);
  return (
    <SurfaceSchema
      id={id}
      className="fx-pose"
      titre={COPY['schema.pose-ta-zone.titre']}
      consigne={COPY['schema.pose-ta-zone.consigne']}
    >
      {script ? (
        <Jeu haut={tetes[0]!} bas={tetes[1]!} />
      ) : (
        <Graphique m={exemple} pose={exemple.zone} reponse />
      )}
      <ul className="fx-pose-ecrite">
        {lignes.map((l) => (
          <li key={l}>
            <LigneDuBloc ligne={l} videoId={videoId} onRevoir={onRevoir} />
          </li>
        ))}
      </ul>
    </SurfaceSchema>
  );
}
