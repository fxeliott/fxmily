'use client';

import type { ReactNode } from 'react';

import { SurfaceSchema, useJoueALEntree } from './commun';
import { DOSSIER_PHOTOS, type PhotoRef } from './ref-photos';

/**
 * The frame of a drawn reference (mandate REFERENCES-LUMIERE): a reference everybody knows, drawn in the language of
 * the formation, that plays once at its entry from below and ends on its final drawing, with a short legend whose
 * facts are sourced in the report of its lot ; a logo only where it helps the eye, in one ink, never a broker's nor a
 * prop firm's. Where a free photo exists (mandate PHOTOS-REFS, `ref-photos.ts`), it heads the frame as the landmark
 * one recognises at first sight, with what it shows and its credit under it ; the drawing stays below it and shows
 * the mechanism. The photo never moves.
 *
 * At rest, on the server, under reduced motion and before its entry, the scene is final: `data-joue` is set only
 * while it may play, and every animation of its sheet is `backwards`, so nothing is kept after its end. "Rejouer"
 * remounts the scene (`tour`). Every class is `<classe>-<part>`, `classe` being `fx-ref-<name>` ; the photo's are
 * `fx-ref-photo-<part>`, one rule for every reference.
 */
export function CadreRef({
  id,
  classe,
  legende,
  photo,
  children,
}: {
  id: string;
  classe: string;
  legende: string;
  photo?: PhotoRef | undefined;
  children: ReactNode;
}) {
  const { ref, joue, tour, rejouer, permis } = useJoueALEntree<HTMLDivElement>();
  return (
    <SurfaceSchema id={id} className={`${classe}-surface`} onRejouer={permis ? rejouer : undefined}>
      {photo ? <PhotoDeRef photo={photo} /> : null}
      <div ref={ref} className={`${classe}-scene`}>
        <div key={tour} className={`${classe}-jeu`} data-joue={joue ? '' : undefined}>
          {children}
        </div>
      </div>
      <p className={`${classe}-legende`}>{legende}</p>
    </SurfaceSchema>
  );
}

const fichier = (nom: string, largeur: number) => `${DOSSIER_PHOTOS}/${nom}-${largeur}.webp`;

/** The photo, its legend (place and date), then its credit: the author linked to the original, the licence. */
function PhotoDeRef({ photo }: { photo: PhotoRef }) {
  const { nom, format, largeurs, largeur, hauteur, alt, legende, credit } = photo;
  const lien = (href: string, texte: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {texte}
    </a>
  );
  return (
    <figure className="fx-ref-photo" data-format={format}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a free photo served whole from public/, cut at the widths it is served at */}
      <img
        className="fx-ref-photo-image"
        src={fichier(nom, largeur)}
        srcSet={
          largeurs.length > 1
            ? largeurs.map((l) => `${fichier(nom, l)} ${l}w`).join(', ')
            : undefined
        }
        sizes={format === 'paysage' ? '(max-width: 640px) calc(100vw - 64px), 560px' : undefined}
        width={largeur}
        height={hauteur}
        alt={alt}
        loading="lazy"
        decoding="async"
      />
      <figcaption className="fx-ref-photo-texte">
        <span className="fx-ref-photo-legende">{legende}</span>
        <span className="fx-ref-photo-credit">
          {'Photo\u00a0: '}
          {lien(credit.source, credit.auteur)}
          {`, ${credit.licence}. ${credit.retouche}`}
        </span>
      </figcaption>
    </figure>
  );
}
