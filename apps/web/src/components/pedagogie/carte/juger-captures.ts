import { createElement, type FunctionComponent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { cleDeCapture, lireCaptures, type CapturesServies } from '@/lib/pedagogie/captures';
import type { Noeud } from '@/lib/pedagogie/lecon/schema';
import { MODULES } from '@/lib/pedagogie/parcours';

import type { EnvoyerReponse } from './bloc-question-libre';
import { CarteLecon, type CarteLeconProps } from './carte-lecon';

/**
 * Guard of the captures, the twin of the guard of the drawings (schemas/juger-dessins.ts): no card carries a capture
 * block whose image is not drawn. The screen had no case for this block: a card drew the legend of an image nobody saw,
 * under a question that said « on the image above », and every gate was green.
 *
 * Each capture block is drawn by the screen of a card itself, alone on it, with the image the server resolved for it
 * (`lireCaptures`, the real read). Refused: an id off the grammar, an image not resolved, a capture without a legend
 * (its image would have no text for a screen reader), and a block drawn without its image. What the image shows is
 * judged by eyes.
 */
export type RaisonCapture = 'id-mal-forme' | 'image-absente' | 'legende-vide' | 'rien';

export interface RefusCapture {
  readonly id: string;
  readonly raison: RaisonCapture;
}

const jamaisEnvoyee: EnvoyerReponse = () => Promise.reject(new Error('no answer is sent here'));

export function jugerCaptures(
  noeuds: readonly Noeud[],
  captures: CapturesServies,
  /** The screen of a card: the app's own, unless a test hands another. */
  Carte: FunctionComponent<CarteLeconProps> = CarteLecon,
): { readonly juges: number; readonly refus: readonly RefusCapture[] } {
  const refus: RefusCapture[] = [];
  let juges = 0;
  for (const n of noeuds) {
    if (n.nature !== 'bloc' || n.bloc.type !== 'capture') continue;
    juges += 1;
    const id = n.bloc.attributs['id'] ?? '';
    const capture = Object.hasOwn(captures, id) ? captures[id] : undefined;
    if (cleDeCapture(id) === null) refus.push({ id, raison: 'id-mal-forme' });
    else if (!capture) refus.push({ id, raison: 'image-absente' });
    else if (n.bloc.texte.trim() === '') refus.push({ id, raison: 'legende-vide' });
    else {
      const html = renderToStaticMarkup(
        createElement(Carte, {
          numero: 1,
          total: 1,
          titre: '',
          videoId: null,
          noeuds: [n],
          captures,
          faites: [],
          // A production after this only block: its image waits for no answer.
          production: { indice: 1, cle: '' },
          envoyer: jamaisEnvoyee,
        }),
      );
      if (!html.includes(` src="${capture.src}"`)) refus.push({ id, raison: 'rien' });
    }
  }
  return { juges, refus };
}

/**
 * What keeps a card of a course from being served with every capture it writes, one line each, named by the card ; empty
 * when nothing does. Judged as if every module were published, so a missing image is red before its module opens. The
 * captures are counted in the text itself too: a card whose blocks are not all judged is never green.
 */
export async function ecartsDesCaptures(
  nom: string,
  texte: string,
  noeuds: readonly Noeud[],
): Promise<string[]> {
  const captures = await lireCaptures(noeuds, new Set(MODULES));
  const { juges, refus } = jugerCaptures(noeuds, captures);
  const ecrites = (
    texte.replace(/<!--[\s\S]*?-->/g, ' ').match(/^[ \t]*:::[ \t]*capture(?![a-z-])/gm) ?? []
  ).length;
  return [
    ...refus.map((x) => `${nom} capture ${x.id || '(sans id)'} : ${x.raison}`),
    ...(juges === ecrites ? [] : [`${nom} : captures ecrites ${ecrites}, jugees ${juges}`]),
  ];
}
