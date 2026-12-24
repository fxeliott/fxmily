'use client';

import { memo, useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  A,
  DE,
  EPREUVES,
  HAUT,
  LARGE,
  hauteur,
  marches,
  masque,
  partDuTemps,
  passages,
  passes,
  sol,
  type Marche,
} from '@/lib/pedagogie/gravure/escalier-du-challenge';
import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';
import { sous, souple } from '@/lib/pedagogie/gravure/souple';

import { Enligne } from '../bloc-texte';
import {
  SchemaEnConstruction,
  SurfaceSchema,
  useMouvementPermis,
  type SchemaProps,
} from './commun';
import { LigneDuBloc, teteEtSuite } from './ligne-du-bloc';
import { Lueur, Main, boite, useCle } from './m4a-marche';
import { Phrases, finir } from './prop-firms-commun';
import { Tenue, type Avance } from './tenue';

/**
 * Schema `escalier-du-challenge`: the steps of a challenge. A step is a lane between two threads of ink, as clear one as the
 * other: the limit under it, the target over it. The account goes through it ; at the target its point is set, the lane goes
 * out, and the next one is a new account, from the middle of its own lane. The last test stays open between its two threads.
 * What is not reached is there, pale, with its name: the next lanes, and the reward account at the top, a limit without a
 * target. No test at all, and the reward account is the only step, open over its limit.
 *
 * The number of tests is the member's: the words of the block's third sentence are the choice. The drawing plays again for
 * the number he takes. Every word is the block's ; the drawing is hidden from a screen reader, which reads the sentences.
 */
const DEFAUT = 2;
const MARGE = DE / LARGE;
/** How far up the light of the reward account goes: it has no target to stop at. */
const CIEL = 120;

/** The words the drawing carries, found in the sentences ; null when a sentence does not say them. */
function motsDe(lignes: readonly string[]) {
  const [epreuve, reussie, modele] = lignes.map((l) => teteEtSuite(l));
  const bornes = /(un objectif [^.]+?) sans franchir (une limite [^.]+?)\.?$/u.exec(
    epreuve?.suite ?? '',
  );
  const sommet = / ou (le compte [^.]+?)\.?$/u.exec(reussie?.suite ?? '');
  const choix = /^(\S+), (\S+), (\S+) ou (\S+) (.+)$/u.exec(modele?.suite ?? '');
  if (!epreuve?.tete || !reussie?.tete || !modele?.tete) return null;
  if (!bornes?.[1] || !bornes[2] || !sommet?.[1] || !choix) return null;
  return {
    epreuve: epreuve.tete,
    objectif: bornes[1],
    limite: bornes[2],
    sommet: sommet[1],
    modele: modele.tete,
    choix: choix.slice(1, 5),
    fin: choix[5]!,
  };
}
type Mots = NonNullable<ReturnType<typeof motsDe>>;

/** When a lane lights up, and when it goes out. */
const duree = (m: Marche) =>
  ({ '--fx-pf-nait': m.nait.toFixed(4), '--fx-pf-passe': m.passe.toFixed(4) }) as CSSProperties;
const lieu = (x: number, y: number) => ({ left: enPart(x, LARGE), top: enPart(y, HAUT) });
/** A mark of the field: where it stands, and from which share of the time the hand has passed it. */
const place = (x: number, y: number) =>
  ({ ...lieu(x, y), '--fx-pf-des': partDuTemps(x).toFixed(4) }) as CSSProperties;

/** The name of the reward account: on its limit, or over its line when it has one. */
const nomDuSommet = (epreuves: number, m: Marche): CSSProperties =>
  epreuves > 0
    ? { top: enPart(m.limite, HAUT) }
    : { ...lieu(m.debut, Math.min(...passes(0)[0]!.map(([, y]) => y)) - 14), right: 'auto' };

const Scene = memo(function Scene({ epreuves, mots }: { epreuves: number; mots: Mots }) {
  const cle = useCle('pf');
  const ms = marches(epreuves);
  const lignes = passes(epreuves);
  const premiere = ms[0]!;
  return (
    <div
      className="fx-pf-scene"
      data-scene="escalier"
      data-epreuves={epreuves}
      aria-hidden="true"
      style={finir(MARGE, hauteur(epreuves, 1) / HAUT, sol(epreuves, 1) / HAUT)}
    >
      {ms.map((m, k) => {
        const haut = m.objectif ?? Math.max(0, m.limite - CIEL);
        return (
          <span
            key={k}
            className="fx-pf-marche"
            data-etape={m.objectif === null ? 'sommet' : 'epreuve'}
            style={{
              ...duree(m),
              left: enPart(m.de, LARGE),
              width: enPart(m.a - m.de, LARGE),
              top: enPart(haut, HAUT),
              height: enPart(m.limite - haut, HAUT),
            }}
          />
        );
      })}
      <span className="fx-pf-lumiere">
        <svg
          {...boite(LARGE, HAUT)}
          style={{ maskImage: masque(epreuves), WebkitMaskImage: masque(epreuves) }}
        >
          <defs>
            <linearGradient id={cle} x1="0" y1="0" x2="0" y2="1">
              <stop data-arret="vif" offset="0" />
              <stop data-arret="parti" offset="1" />
            </linearGradient>
          </defs>
          {lignes.map((points, k) => (
            <path
              key={k}
              data-trait="aire"
              d={sous(points, ms[k]!.limite)}
              fill={`url(#${cle})`}
              style={duree(ms[k]!)}
            />
          ))}
        </svg>
      </span>
      <span className="fx-pf-pousse">
        <svg {...boite(LARGE, HAUT)}>
          {passages(epreuves).map((points, k) => (
            <path key={k} data-trait="passage" d={souple(points)} />
          ))}
          {lignes.map((points, k) => (
            <path key={k} data-trait="courbe" d={souple(points)} />
          ))}
        </svg>
      </span>
      {ms.map((m, k) =>
        m.objectif === null || m.passe > 1 ? null : (
          <span key={k} className="fx-main-pose fx-pf-decide" style={place(m.fin, m.objectif)} />
        ),
      )}
      {premiere.objectif === null ? null : (
        <>
          <span
            className="fx-pf-mot"
            data-mot="objectif"
            style={{
              ...duree(premiere),
              ...lieu(premiere.debut, premiere.objectif),
              maxWidth: enPart((ms[1]!.objectif === null ? A : ms[1]!.debut) - DE - 16, LARGE),
            }}
          >
            {mots.objectif}
          </span>
          <span
            className="fx-pf-mot"
            data-mot="limite"
            style={{ ...duree(premiere), ...lieu(premiere.debut, premiere.limite) }}
          >
            {mots.limite}
          </span>
        </>
      )}
      {ms.map((m, k) => (
        <span
          key={k}
          className="fx-pf-mot"
          data-mot={m.objectif === null ? 'sommet' : 'epreuve'}
          style={{
            ...duree(m),
            ...(m.objectif !== null ? lieu(m.debut, m.objectif) : nomDuSommet(epreuves, m)),
          }}
        >
          {m.objectif === null ? mots.sommet : mots.epreuve}
        </span>
      ))}
      <Lueur />
      <Main />
    </div>
  );
});

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const mots = motsDe(lignes);
  const [epreuves, setEpreuves] = useState<number>(DEFAUT);
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  // Motion refused, nothing plays (tenue.tsx).
  const rejouer = () => setTour((t) => t + 1);
  const cle = useId();
  const champ = useRef<HTMLDivElement>(null);
  const suivre = useCallback<Avance>(
    (t, racine) => {
      racine.style.setProperty('--fx-main-y', enPart(hauteur(epreuves, t), HAUT));
      racine.style.setProperty('--fx-pf-sol', enPart(HAUT - sol(epreuves, t), HAUT));
    },
    [epreuves],
  );
  // Another number, other stairs: the mark goes on the new line at once, wherever the hand had left it.
  useEffect(() => {
    const tenue = champ.current?.querySelector<HTMLElement>('.fx-tenue');
    if (tenue) suivre(Number(tenue.style.getPropertyValue('--fx-t') || 1), tenue);
  }, [suivre]);
  if (!mots || lignes.length !== 3) return <SchemaEnConstruction {...props} />;
  return (
    <SurfaceSchema
      id={id}
      className="fx-pf"
      consigne={T['schema.tenue.consigne-point']}
      onRejouer={permis ? rejouer : undefined}
    >
      <div ref={champ}>
        <Tenue
          rejeu={tour}
          duree={2600}
          marge={MARGE}
          decritPar={`${cle}-phrases`}
          onAvance={suivre}
        >
          <Scene epreuves={epreuves} mots={mots} />
        </Tenue>
      </div>
      <Phrases
        id={`${cle}-phrases`}
        lignes={lignes.slice(0, 2)}
        videoId={videoId}
        onRevoir={onRevoir}
      />
      <div className="fx-pf-modele" role="radiogroup" aria-labelledby={`${cle}-modele`}>
        <span className="fx-pf-modele-tete" id={`${cle}-modele`}>
          <LigneDuBloc ligne={`${mots.modele} : `} videoId={null} />
        </span>
        <span className="fx-pf-choix">
          {EPREUVES.map((n) => (
            <span key={n} className="fx-pf-choix-un">
              <label>
                <input
                  type="radio"
                  name={`${cle}-n`}
                  value={n}
                  checked={n === epreuves}
                  autoComplete="off"
                  onChange={() => {
                    setEpreuves(n);
                    rejouer();
                  }}
                />
                <span>{mots.choix[n]}</span>
              </label>
              <span className="fx-pf-choix-lien">{n < 2 ? ', ' : n === 2 ? ' ou ' : ' '}</span>
            </span>
          ))}
        </span>
        <span className="fx-pf-modele-fin">
          <Enligne texte={mots.fin} videoId={videoId} onRevoir={onRevoir} />
        </span>
      </div>
    </SurfaceSchema>
  );
}
