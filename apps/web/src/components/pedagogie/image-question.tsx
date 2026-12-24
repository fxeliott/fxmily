import type { GraphiqueServi } from '@/lib/pedagogie/graphique';
import type { ImageServie } from '@/lib/pedagogie/images-questions';
import { couperEnonce } from '@/lib/pedagogie/phrases';
import { typographier } from '@/lib/pedagogie/copy';

import { BlocCapture } from './carte/bloc-capture';
import { BlocGraphique } from './carte/bloc-graphique';

/**
 * The image of a question: the capture of a card, drawn by the component of the card, its legend under it. No
 * image, nothing ; an image the browser could not load leaves its legend, never a broken image (bloc-capture.tsx). Its
 * key is its address: the next question never keeps the scroll of the last one.
 */
export function ImageDeLaQuestion({
  image,
  requise = false,
  premiere = true,
}: {
  image: ImageServie | undefined;
  /** The question cannot be answered without it (`imageManque`) ; in a correction, nothing waits for it. */
  requise?: boolean | undefined;
  /** A question is read on it: fetched at once. A correction, often folded, fetches it when it is near. */
  premiere?: boolean | undefined;
}) {
  if (!image) return null;
  return (
    <BlocCapture
      key={image.src}
      texte={image.legende}
      videoId={null}
      capture={image}
      premiere={premiere}
      requise={requise}
    />
  );
}

/**
 * The chart of a question: the one of the cards, drawn by the same component. The server writes it whole in the page, so
 * nothing waits for it. Its key is its candles: the next question never plays on the chart of the last one.
 */
export function GraphiqueDeLaQuestion({ graphique }: { graphique: GraphiqueServi | undefined }) {
  if (!graphique) return null;
  return (
    <BlocGraphique
      key={graphique.texte}
      id="question"
      attributs={graphique.attributs}
      texte={graphique.texte}
      videoId={null}
      question
    />
  );
}

/**
 * Whether a question of this form misses the image it is read on (not arrived yet, or failed): its answer is not sent,
 * given blind it would be a mistake he does not deserve. The focus goes to the button that asks for the image again. Read
 * in the page at the moment of the send: an image that arrived or failed before the hydration told nobody.
 */
export function imageManque(formulaire: Element): boolean {
  for (const figure of formulaire.querySelectorAll('[data-image-requise]')) {
    const img = figure.querySelector('img');
    if (img?.complete && img.naturalWidth > 0) continue;
    figure.querySelector('button')?.focus();
    return true;
  }
  return false;
}

/** What a statement tells, then what it asks. */
export function couperEnTitre(enonce: string): { readonly recit: string; readonly titre: string } {
  const { recit, demande } = couperEnonce(enonce);
  return { recit, titre: demande };
}

/**
 * The statement of a question, inside its `fieldset`, its image or its chart above it. Without one, the legend of always.
 * With one, a `legend` would be drawn over the image or come second in the `fieldset`: the statement is then a paragraph, and
 * the `fieldset` is named by it (`aria-labelledby`, the same id), in the order the eye reads.
 */
export function EnonceDeLaQuestion({
  id,
  enonce,
  image,
  facultative = false,
  graphique,
  coupe = false,
}: {
  id: string;
  enonce: string;
  image: ImageServie | undefined;
  /** Its author says the statement stands without its image: its answer never waits for it. */
  facultative?: boolean | undefined;
  graphique?: GraphiqueServi | undefined;
  /** One question a screen: what is told steps back, what is asked is its title. The text stays whole, in one piece. */
  coupe?: boolean | undefined;
}) {
  const { recit, titre } = coupe ? couperEnTitre(enonce) : { recit: '', titre: enonce };
  const dit = recit ? (
    <>
      <span className="fx-q-recit">{typographier(recit)}</span>
      <strong className="fx-q-demande">{typographier(titre)}</strong>
    </>
  ) : coupe ? (
    typographier(enonce)
  ) : (
    enonce
  );
  // One question a screen: its statement faces its answers on a desk, and Safari lets no `legend` leave the top of its box. The
  // fieldset is then named by it, with an image or without.
  if (!image && !graphique && !coupe) return <legend className="fx-question-libelle">{dit}</legend>;
  return (
    <>
      <ImageDeLaQuestion image={image} requise={!facultative} />
      <GraphiqueDeLaQuestion graphique={graphique} />
      <p id={id} className="fx-question-libelle">
        {dit}
      </p>
    </>
  );
}
