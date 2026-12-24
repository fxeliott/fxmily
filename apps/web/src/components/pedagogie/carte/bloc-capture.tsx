'use client';

import { useEffect, useId, useRef, useState } from 'react';

import type { CaptureServie } from '@/lib/pedagogie/captures';
import { COPY } from '@/lib/pedagogie/copy';

import { BlocTexte, texteNu, type Revoir } from './bloc-texte';

/**
 * A capture of a card: the still of the chart, wide like the drawings, its legend under it. Its text for a screen
 * reader is the whole legend, without its minutes.
 *
 * The image fills its frame as soon as the frame has 640 px (formation.css, `.fx-capture-cadre`: 960 px at most, never
 * more than its own width). The frame of a phone has less: the image keeps 640 px there, and the frame alone scrolls
 * sideways, opened on the middle of the chart. Its width and height are known before it arrives, so nothing moves under
 * the reader.
 *
 * No image (the server could not resolve it, or it failed to load): the legend alone, never the icon of a broken image.
 * Failed under a question that is read on it (`requise`): a button asks for it again, in its place.
 * An image that waits for his answer is that answer: its legend waits with it (`data-attente`, formation.css: without a
 * script and on paper it is written). Without JavaScript the image is a plain image in a frame the browser scrolls.
 */
export function BlocCapture({
  texte,
  videoId,
  onRevoir,
  capture,
  premiere,
  enAttente = false,
  requise = false,
  sansGraphique = false,
}: {
  texte: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
  /** The image the server resolved (`lireCaptures`) ; absent, the legend is drawn alone. */
  capture: CaptureServie | undefined;
  /** The first image of the card: fetched at once, before the others. */
  premiere: boolean;
  /** The image waits for the answer of the card, and its legend with it, until then (carte-lecon.tsx). */
  enAttente?: boolean | undefined;
  /** A question cannot be answered without it: its form looks for this mark before it sends (image-question.tsx). */
  requise?: boolean | undefined;
  /** A still of a video that shows no chart: no credit to TradingView. */
  sansGraphique?: boolean | undefined;
}) {
  const figure = useRef<HTMLElement>(null);
  const cadre = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const idLegende = useId();
  const [cassee, setCassee] = useState<string | null>(null);
  // Reached by the keyboard until it is known to fit its frame: without JavaScript, always.
  const [defile, setDefile] = useState(true);
  const src = capture?.src;
  const montree = src !== undefined && cassee !== src && !enAttente;

  // An image that failed before hydration told nobody: asked again, its failure is heard this time.
  useEffect(() => {
    const img = image.current;
    if (img && src && img.complete && img.naturalWidth === 0) img.setAttribute('src', src);
  }, [src]);

  // Opened on its middle, and again when a turned phone makes it scroll: the subject of these charts is seldom at their
  // left edge, which is blank on some of them. Never over a place the reader chose.
  useEffect(() => {
    const el = cadre.current;
    if (!el) return;
    let defilait = false;
    const mesurer = () => {
      const deborde = el.scrollWidth > el.clientWidth;
      if (deborde && !defilait && el.scrollLeft === 0)
        el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      defilait = deborde;
      return deborde;
    };
    mesurer();
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(() => setDefile(mesurer()));
    o.observe(el);
    return () => o.disconnect();
  }, [montree]);

  const legende = <BlocTexte texte={texte} videoId={videoId} onRevoir={onRevoir} />;
  if (!capture) return legende;
  return (
    // The same element while its image waits, shows or fails: the mark of its reading (`data-bloc`, suivi-lecture.ts)
    // stays on it.
    <figure
      ref={figure}
      className="fx-capture"
      tabIndex={requise ? -1 : undefined}
      data-image-requise={requise ? '' : undefined}
      data-large={montree ? '' : undefined}
      data-attente={enAttente ? '' : undefined}
    >
      {montree ? (
        <div
          ref={cadre}
          className="fx-capture-cadre"
          tabIndex={defile ? 0 : undefined}
          role={defile ? 'group' : undefined}
          aria-labelledby={defile ? idLegende : undefined}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a private course image: /_next/image would cache it for every member */}
          <img
            ref={image}
            src={capture.src}
            alt={texteNu(texte)}
            width={capture.largeur}
            height={capture.hauteur}
            loading={premiere ? 'eager' : 'lazy'}
            decoding="async"
            {...(premiere ? { fetchPriority: 'high' as const } : {})}
            onError={() => setCassee(capture.src)}
          />
        </div>
      ) : requise ? (
        <button
          type="button"
          className="fx-btn fx-btn-calme"
          onClick={() => {
            setCassee(null);
            // The button leaves with the failure: the focus goes to what replaces it, never to the body (WCAG 2.4.3).
            figure.current?.focus();
          }}
        >
          {COPY['carte.question.reessayer']}
        </button>
      ) : null}
      <figcaption>
        {/* The name of the frame is the legend alone, never the credit under it. */}
        <div id={idLegende}>{legende}</div>
        {montree && !sansGraphique ? (
          <p className="fx-capture-credit">{COPY['carte.capture.credit']}</p>
        ) : null}
      </figcaption>
    </figure>
  );
}
