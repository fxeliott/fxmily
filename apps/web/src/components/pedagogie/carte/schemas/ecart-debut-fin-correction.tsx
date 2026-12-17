'use client';

import { useCallback, useId, useMemo, useState, type CSSProperties } from 'react';

import { Enligne } from '../bloc-texte';
import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { INSECABLE, LigneDuBloc } from './ligne-du-bloc';
import { Lueur, Main, MARGE, Marche, hauteur, poserHauteur, tenirMarche } from './m4a-marche';
import { Tenue, type Avance } from './tenue';
import { COPY as T } from '@/lib/pedagogie/copy';
import {
  descente,
  mesureDe,
  vagueA,
  type Descente,
  type Mesure,
} from '@/lib/pedagogie/gravure/ecart-debut-fin-correction';
import { enPart, prixA } from '@/lib/pedagogie/gravure/m4a-marche';

/**
 * Module 4, the gap between where a push starts and where its pull-back ends. One fall, to the scale of the block's own
 * numbers. His marks, full and ringed with white, stand at each start ; his blue light lies on what is left between them, and
 * has no side. Under the hand the light opens while the push goes down, then the pull-back closes it
 * again: less and less is left, and it is seen against its push. The last gap is drawn, never written: it is for him to find.
 */
const DUREE = 6000;

/** The sentences of a line, in order: the push, what is taken back, the gap. A number keeps its unit on its line. */
export const phrases = (ligne: string) =>
  ligne.match(/[^.]+\.?/g)?.map((p) => p.trim().replace(/(\d) (?=\S+$)/, `$1${INSECABLE}`)) ?? [];

const LUMIERES = ['reste', 'niveau', 'fin'] as const;
interface Place {
  readonly left: string;
  readonly width: string;
  readonly top: string;
  readonly height?: string;
}
/** Where a wave stands at this moment: the gap, the level it started from, the one it has come to ; null before it starts. */
function placesDe(d: Descente, rang: number, t: number): readonly Place[] | null {
  const a = vagueA(d, rang, t);
  if (!a) return null;
  const { debut } = d.vagues[rang]!;
  const n = d.vagues.length;
  const cote = { left: enPart(rang, n), width: enPart(a.part, n) };
  const niveau = (y: number): Place => ({ ...cote, top: enPart(y, d.champ.hauteur) });
  return [
    { ...niveau(debut), height: enPart(Math.max(0, a.prix - debut), d.champ.hauteur) },
    niveau(debut),
    niveau(a.prix),
  ];
}

/** His marks: where the first push starts, then where each pull-back ends, which is where the next push starts. */
const reperes = (d: Descente) => {
  const n = d.vagues.length;
  return [0, ...d.vagues.map((_, k) => k + 1)].map((k) => ({
    x: k / n,
    y: k === 0 ? d.vagues[0]!.debut : d.vagues[k - 1]!.fin,
  }));
};

function Dessin({ d }: { d: Descente }) {
  return (
    <div
      className="fx-m4-champ fx-ecart-champ"
      aria-hidden="true"
      style={hauteur(enPart(prixA(d.bougies, 1), d.champ.hauteur))}
    >
      <Lueur />
      {d.vagues.map((_, k) => {
        const places = placesDe(d, k, 1)!;
        return (
          <span key={k} className="fx-ecart-vague" data-vague={k}>
            {LUMIERES.map((nom, i) => (
              <span key={nom} className={`fx-ecart-${nom}`} style={places[i]} />
            ))}
          </span>
        );
      })}
      <Marche bougies={d.bougies} champ={d.champ} />
      {reperes(d).map(({ x, y }, k) => (
        <span
          key={`p${k}`}
          className="fx-main-pose"
          style={
            {
              left: enPart(x, 1),
              top: enPart(y, d.champ.hauteur),
              '--fx-ecart-a': Math.min(x, 0.995).toFixed(4),
            } as CSSProperties
          }
        />
      ))}
      <Main />
    </div>
  );
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const texte = { videoId, onRevoir };
  const d = useMemo(() => {
    const lues = lignes.map(mesureDe);
    return lues.every((m): m is Mesure => m !== null) ? descente(lues) : null;
  }, [lignes]);
  const avancer: Avance = useCallback(
    (t, racine) => {
      if (!d) return;
      poserHauteur(racine, enPart(prixA(d.bougies, t), d.champ.hauteur));
      tenirMarche(racine, d.bougies, d.champ, t);
      racine.querySelectorAll<HTMLElement>('.fx-ecart-vague').forEach((vague, k) => {
        const places = placesDe(d, k, t);
        vague.toggleAttribute('data-absente', places === null);
        places?.forEach((p, i) => Object.assign((vague.children[i] as HTMLElement).style, p));
      });
      racine
        .closest('figure')
        ?.querySelectorAll<HTMLElement>('.fx-ecart-ligne')
        .forEach((ligne, k) => {
          const part = t * d.vagues.length - k;
          ligne.toggleAttribute('data-tenue', t < 1 && part > 0 && part <= 1);
        });
    },
    [d],
  );
  return (
    <SurfaceSchema
      id={id}
      className="fx-ecart"
      consigne={d ? T['schema.tenue.consigne'] : undefined}
      onRejouer={d && permis ? () => setTour((n) => n + 1) : undefined}
    >
      {d ? (
        <Tenue rejeu={tour} duree={DUREE} marge={MARGE} decritPar={cle} onAvance={avancer}>
          <Dessin d={d} />
        </Tenue>
      ) : null}
      <ol id={cle} className="fx-ecart-lignes">
        {lignes.map((ligne, k) => {
          const [poussee = '', ...suite] = phrases(ligne);
          const ecart = suite.length > 1 ? suite.pop()! : '';
          return (
            <li key={k} className="fx-ecart-ligne">
              <span className="fx-ecart-dit" data-dit="poussee">
                <LigneDuBloc fort ligne={poussee} {...texte} />
              </span>{' '}
              <span className="fx-ecart-dit" data-dit="reprise">
                <Enligne texte={suite.join(' ')} {...texte} />
              </span>{' '}
              {ecart ? (
                <span className="fx-ecart-dit" data-dit="ecart">
                  <LigneDuBloc fort ligne={ecart} {...texte} />
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </SurfaceSchema>
  );
}
