import { COPY } from '@/lib/pedagogie/copy';

import { PuceTemps, type Revoir } from './bloc-texte';

/**
 * The key idea, his words in large type, one per visible screen.
 *
 * The block opens on its source `[<video> mm:ss]`. When that video is the card's, the attribution reads "Eliott" with
 * the chip of the minute ; when it is another session (card 9 quotes the live of 185160248), it says so and never
 * "dans la vidéo": the member would look for those words in the module's video and not find them.
 */
const RE_SOURCE = /^\[(\d{6,12}) ((?:\d{1,2}:)?\d{1,2}:\d{2})\]\s*/u;

export function BlocCitation({
  texte,
  videoId,
  onRevoir,
}: {
  texte: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
}) {
  const source = RE_SOURCE.exec(texte);
  const parole = (source ? texte.slice(source[0].length) : texte).trim();
  const autreSeance = source !== null && source[1] !== videoId;
  return (
    <figure className="fx-citation" data-source={autreSeance ? 'autre-seance' : 'video'}>
      <blockquote>
        <p className="fx-citation-texte">{parole}</p>
      </blockquote>
      <figcaption className="fx-citation-source">
        <span>{COPY[autreSeance ? 'carte.citation.autre-seance' : 'carte.citation.auteur']}</span>
        {source?.[1] && source[2] ? (
          <PuceTemps
            videoId={source[1]}
            temps={source[2]}
            onRevoir={onRevoir}
            autreSeance={autreSeance}
          />
        ) : null}
      </figcaption>
    </figure>
  );
}
