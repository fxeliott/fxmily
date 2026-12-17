'use client';

import { useId, useState, type CSSProperties } from 'react';

import { marqueursDe, premiereMinute, PuceTemps, type Marqueur } from '../bloc-texte';
import { COPY as T } from '@/lib/pedagogie/copy';
import { SchemaEnConstruction, SurfaceSchema, type SchemaProps } from './commun';
import { sansMarqueurs, useLecture } from './deux-facons-de-juger-une-perte';
import { BOITE, signatureDe, type Trait } from '@/lib/pedagogie/gravure/c-cartes12-signatures';

/**
 * Schema `cinq-profils` (card 2).
 *
 * What it explains: five ways to believe you are trading while you are not. The five names come in one after the
 * other, on one raised plane, one row each, with the minute of the video ; touching a name opens what the profile
 * really does, which is the card's question ("où en es-tu réellement, pas où crois-tu être"). The name invites the
 * member to recognise himself before he reads ; nothing is scored, nothing is kept.
 *
 * Five rows of one list instead of five tiles (the tiles had "a big void at the top, the name stuck at the bottom,
 * the same turning icon five times, the fifth alone under a 2 + 2"), so the layout is balanced at
 * every width and nothing is empty before the touch ; no icon repeated, the instruction says it once. The definition opens
 * under the name ; a closed row keeps no room for it. His blue marks the rows that are open.
 *
 * Each profile has its signature: a small piece of market that shows what it does, whole from the start, found by the
 * profile's own name, never by its place ; when the row opens it is drawn again, from left to right.
 * It repeats the definition for the eye, and is hidden from a reader.
 *
 * Words: the name and the definition of each line of the block, split at its first colon. One chip per line, its
 * first minute ; the other minutes are heard by a screen reader in the chip's label. The row's
 * button carries the name and the definition (an open row reads both) ; the chip sits above the button's stretched
 * target, so a touch on it reopens the video and a touch anywhere else opens the row.
 */

interface Profil {
  nom: string;
  definition: string;
  marqueurs: Marqueur[];
}

function lire(lignes: readonly string[]): Profil[] | null {
  const profils = lignes.map((ligne) => {
    const m = /^(.+?)\s*:\s*(.+)$/u.exec(ligne.trim());
    return m?.[1] && m[2]
      ? { nom: m[1], definition: sansMarqueurs(m[2]), marqueurs: marqueursDe(m[2]) }
      : null;
  });
  return profils.length >= 2 && profils.every((p) => p !== null && p.definition !== '')
    ? (profils as Profil[])
    : null;
}

/** The signature of a profile, at the size of two lines of words. */
function Signature({ nom }: { nom: string }) {
  const cle = useId();
  const s = signatureDe(nom);
  if (!s) return null;
  const fond = (t: Trait) => {
    if (t.sorte === 'aire') return `url(#${cle}aire)`;
    if (t.sorte === 'nuee') return `url(#${cle}nuee)`;
    return t.sorte === 'corps' ? `url(#${cle}${t.sens})` : undefined;
  };
  return (
    <svg
      className="fx-profil-signature fx-bougies"
      viewBox={`0 0 ${BOITE.largeur} ${BOITE.hauteur}`}
      width={BOITE.largeur}
      height={BOITE.hauteur}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* The light under a line, gone before its two ends and its ground. */}
        <radialGradient id={`${cle}aire`} cx="0.5" cy="0" r="0.54" gradientTransform="scale(1 1.8)">
          <stop data-arret="pres" offset="0" />
          <stop data-arret="loin" offset="1" />
        </radialGradient>
        <radialGradient id={`${cle}nuee`} cx="0.26" cy="0.1" r="0.6">
          <stop data-arret="pres" offset="0" />
          <stop data-arret="loin" offset="1" />
        </radialGradient>
        <linearGradient id={`${cle}efface`} gradientUnits="userSpaceOnUse" x1="4" x2="112">
          <stop data-arret="vif" offset="0.12" />
          <stop data-arret="parti" offset="1" />
        </linearGradient>
        {(['hausse', 'baisse'] as const).map((sens) => (
          <linearGradient
            key={sens}
            id={`${cle}${sens}`}
            data-bougie={sens}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop data-arret="clair" offset="0" />
            <stop data-arret="plein" offset="1" />
          </linearGradient>
        ))}
      </defs>
      {s.map((t, k) => (
        <path
          key={k}
          data-trait={t.sorte}
          data-bougie={t.sens}
          d={t.d}
          fill={fond(t)}
          stroke={t.sorte === 'efface' ? `url(#${cle}efface)` : undefined}
          style={t.force === undefined ? undefined : { opacity: t.force }}
        />
      ))}
    </svg>
  );
}

export function Schema(props: SchemaProps) {
  const profils = lire(props.lignes);
  const { ref, lecture } = useLecture<HTMLUListElement>(1100);
  const [ouverts, setOuverts] = useState<ReadonlySet<number>>(() => new Set());
  if (!profils) return <SchemaEnConstruction {...props} />;
  const basculer = (i: number) =>
    setOuverts((avant) => {
      const apres = new Set(avant);
      if (apres.has(i)) apres.delete(i);
      else apres.add(i);
      return apres;
    });
  return (
    <SurfaceSchema
      id={props.id}
      titre={T['schema.cinq-profils.titre']}
      consigne={T['schema.cinq-profils.consigne']}
    >
      <ul ref={ref} className="fx-carte-plan fx-profils" data-lecture={lecture}>
        {profils.map((profil, i) => {
          const ouvert = ouverts.has(i);
          const puce = premiereMinute(profil.marqueurs, props.videoId);
          const autres = profil.marqueurs.filter((m) => m !== puce);
          return (
            <li
              key={profil.nom}
              className="fx-profil"
              data-ouvert={ouvert ? '' : undefined}
              style={{ '--i': i } as CSSProperties}
            >
              <button
                type="button"
                className="fx-profil-bouton"
                aria-expanded={ouvert}
                onClick={() => basculer(i)}
              >
                <span className="fx-profil-nom">{profil.nom}</span>
                <Signature nom={profil.nom} />
                <span className="fx-profil-dessous">
                  <span className="fx-profil-definition">{profil.definition}</span>
                </span>
              </button>
              {puce ? (
                <span className="fx-profil-puce">
                  <PuceTemps
                    videoId={puce.videoId}
                    temps={puce.temps}
                    onRevoir={props.onRevoir}
                    autreSeance={props.videoId !== null && puce.videoId !== props.videoId}
                    autres={autres}
                  />
                </span>
              ) : null}
              {/* At every width the "+" says that the row opens. */}
              <span className="fx-profil-plus" aria-hidden="true" />
            </li>
          );
        })}
      </ul>
    </SurfaceSchema>
  );
}
