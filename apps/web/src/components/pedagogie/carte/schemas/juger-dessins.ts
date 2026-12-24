import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { lireCarte, type Noeud } from '@/lib/pedagogie/lecon/schema';

import { BlocGraphique } from '../bloc-graphique';

import { lignesDuBloc, type SchemaProps } from './commun';
import { REGISTRE, idDuDessin, type RegistreSchemas } from './index';

/**
 * Guard of the drawings, the half that DRAWS . Card 1 of module 1 showed the stand-in of its drawing for days:
 * a line of its block had lost the form its component reads, and every gate was green. The gates read
 * the text, the browser checks ran on older content ; none asked what a member's eye asks: is each drawing drawn with
 * ITS text.
 *
 * `jugerNoeuds` renders each drawing block with the app's own component, id and lines, on the server path (the still,
 * first state), and refuses three things: an id absent from the registry, the stand-in (`data-stub`), and a drawing
 * that renders nothing (a component may return null on a text it cannot read).
 *
 * A rendering that passes is not a drawing that is right. Cases a count would let through:
 * a grid with no question, a half drawing, two sentences under the wrong figures, a card that had lost its block,
 * and a component that no longer read its lines, all green. No count read on a surface closes that class. What closes
 * it is the list of the expected drawings kept with the course (`dessins/<module>.json`): for each block, the lines its
 * component receives and `rendu`, the text a member reads in the drawing as the app renders it. The text half of the
 * comparison lives where every course passes, in the loader (scripts/pedagogie/lib/dessins.mjs) ; `rendu` is judged by
 * juger-dessins.test.ts, here, because only the app can draw. A component that changes what it shows of a real card
 * no longer matches the list, and the list is rewritten only by a run that someone reads.
 *
 * What this guard does NOT see (a drawing hidden with one attribute stays green):
 * `rendu` is the TEXT of the first state. A drawing hidden by an attribute, a class or
 * a rule of the stylesheet keeps its text ; no reading of a server render can see what a screen displays. That
 * question is asked where it can be answered, in the real browser pass, which measures on each card the frame of
 * each drawing the list expects and what is visible inside it. A shape drawn wrong under the same words (a geometry,
 * a colour), and what a gesture reveals, are judged by no control: each drawing's own tests, and the eyes on the
 * captures of every change that touches a drawing or the stylesheet.
 */
const DESSINES = new Set(['schema', 'simulateur', 'analogie', 'graphique']);

export type RaisonRefus = 'id-absent' | 'remplacement' | 'rien';

export interface RefusDessin {
  readonly id: string;
  readonly raison: RaisonRefus;
}

export interface DessinJuge {
  readonly type: string;
  readonly attributs: Readonly<Record<string, string>>;
  readonly lignes: readonly string[];
  readonly rendu: string;
}

const ENTITES: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#x27;': "'",
};

/** The text of a server render: tags removed, the five entities React writes read back, spaces folded. */
export const texteVisible = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|#x27);/g, (e) => ENTITES[e] ?? e)
    .replace(/\s+/g, ' ')
    .trim();

export function jugerNoeuds(
  noeuds: readonly Noeud[],
  {
    registre = REGISTRE,
    videoId = null,
    onRevoir,
  }: {
    readonly registre?: RegistreSchemas;
    readonly videoId?: string | null;
    readonly onRevoir?: SchemaProps['onRevoir'];
  } = {},
): { readonly refus: readonly RefusDessin[]; readonly dessins: readonly DessinJuge[] } {
  const refus: RefusDessin[] = [];
  const dessins: DessinJuge[] = [];
  for (const n of noeuds) {
    if (n.nature !== 'bloc' || !DESSINES.has(n.bloc.type)) continue;
    const { type, attributs, texte: corps } = n.bloc;
    const lignes = lignesDuBloc(corps);
    const id = idDuDessin(type, attributs);
    // An analogy that names no drawing is only its words: nothing to draw, but it is listed (the list sees an analogy
    // that loses its id, and one that appears).
    if (type === 'analogie' && !id) {
      dessins.push({ type, attributs, lignes, rendu: '' });
      continue;
    }
    // An own key only: `constructor` or `toString` are no drawings (the screen asks the same question).
    const Dessin = Object.hasOwn(registre, id) ? registre[id] : undefined;
    // A chart has one component and no place in the registry: its candles are its own.
    const Rendu = type === 'graphique' ? BlocGraphique : Dessin;
    // The props are those the SCREEN gives a drawing, and the screen is carte-ecran.tsx, the one caller of the card: it
    // hands no `onRevoir` today (no reader opens the video at an instant), so none is handed here unless the caller of
    // this guard says so. Handed here, this guard would draw « watch again » minutes no
    // member sees, and the list of the course would be rewritten on them. The
    // day carte-ecran.tsx hands `onRevoir`, the test of the real course hands it too, in the same commit. `carte`
    // names a key of the tab (quatre-cases), never a text.
    const html = Rendu
      ? renderToStaticMarkup(
          createElement(Rendu, {
            id,
            lignes,
            texte: corps,
            attributs,
            carte: 1,
            videoId,
            onRevoir,
          }),
        )
      : '';
    dessins.push({ type, attributs, lignes, rendu: texteVisible(html) });
    if (!Rendu) refus.push({ id, raison: 'id-absent' });
    else if (html.includes('data-stub')) refus.push({ id, raison: 'remplacement' });
    else if (!html.includes(`data-schema="${id}"`)) refus.push({ id, raison: 'rien' });
  }
  return { refus, dessins };
}

/** A card read with the app's own reader, then judged. */
export const jugerCarte = (texte: string, registre: RegistreSchemas = REGISTRE) =>
  jugerNoeuds(lireCarte(texte), { registre });
