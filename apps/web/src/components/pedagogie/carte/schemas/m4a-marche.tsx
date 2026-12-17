import { Fragment, useId, type CSSProperties, type PointerEvent } from 'react';

import { Bougies } from './bougies-pleines';
import { placeDe, sens, type Bougie, type Champ } from '@/lib/pedagogie/gravure/b-carte5-bougie';
import {
  bougieA,
  doux,
  enPart,
  faite,
  sansBout,
  type traitsEtires,
} from '@/lib/pedagogie/gravure/m4a-marche';

/**
 * What the held drawings of modules 2 to 5 share: the hand, its light and what it holds. What those of module 4 share: a
 * market whose candles are made under the hand.
 */

/** A name of its own for what a drawing points at, in the characters a fragment reads the same in every engine. */
export const useCle = (nom: string) => `fx-${nom}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

/** A field stretched to its box: its strokes are not (the sheet). */
export const boite = (large: number, haut: number) =>
  ({
    viewBox: `0 0 ${large} ${haut}`,
    preserveAspectRatio: 'none',
    'aria-hidden': true,
    focusable: false,
  }) as const;

/** The share of the width the sheet leaves empty on each side of a field: the mark is under the finger. */
export const MARGE = 0.025;

export function Marche({ bougies, champ }: { bougies: readonly Bougie[]; champ: Champ }) {
  return (
    <div className="fx-bougies fx-m4-bougies">
      <Bougies bougies={bougies.map(sansBout)} champ={champ} />
    </div>
  );
}

/**
 * A market in a few strokes (`traitsEtires`), in its stretched field: the one to come, faint ; the one the hand has read,
 * uncovered up to it (the sheet).
 */
export function MarcheLue({
  traits,
  large,
  haut,
}: {
  traits: ReturnType<typeof traitsEtires> | undefined;
  large: number;
  haut: number;
}) {
  return (['a-venir', 'lue'] as const).map((part) => (
    <div key={part} className="fx-bougies fx-lue" data-part={part}>
      {(['hausse', 'baisse'] as const).map((sorte) => (
        <svg key={sorte} className="fx-bougies-sens" data-bougie={sorte} {...boite(large, haut)}>
          {traits?.[sorte]
            .filter((t) => part === 'lue' || t.part !== 'reflet')
            .map((t, i) => (
              <path key={i} data-part={t.part} d={t.d} />
            ))}
        </svg>
      ))}
    </div>
  ));
}

/** Sets a candle where it stands. */
export function poserBougie(el: Element, b: Bougie, champ: Champ) {
  const { meche, corps } = placeDe(sansBout(b), champ);
  const pose = (nom: string, place: Readonly<Record<string, string>>) => {
    const e = el.querySelector(nom);
    for (const [k, v] of Object.entries(place)) e?.setAttribute(k, v);
  };
  pose('line', meche);
  pose('rect', corps);
}

/** A candle being made comes out of the faint market to come: it never stands as a stub beside the mark. */
function naitre(el: SVGElement, part: number) {
  if (part > 0 && part < 1) el.style.setProperty('--fx-m4-nait', doux(part).toFixed(3));
  else el.style.removeProperty('--fx-m4-nait');
}

/** The market at this share of its time: what is made, the candle being made, what is not there yet. */
export function tenirMarche(
  racine: ParentNode,
  bougies: readonly Bougie[],
  champ: Champ,
  t: number,
) {
  const dessinees = {
    hausse: [...racine.querySelectorAll<SVGGElement>('[data-bougie="hausse"] > .fx-bougie')],
    baisse: [...racine.querySelectorAll<SVGGElement>('[data-bougie="baisse"] > .fx-bougie')],
  };
  const passees = { hausse: 0, baisse: 0 };
  bougies.forEach((b, rang) => {
    const sorte = sens(b);
    const el = dessinees[sorte][passees[sorte]++];
    if (!el) return;
    const part = faite(bougies, rang, t);
    const etat = part === 0 ? '0' : part === 1 ? '1' : 'en-cours';
    // What has not moved is not written again: a step of the hand touches one candle, or two.
    if (etat !== 'en-cours' && (el.dataset['la'] ?? '1') === etat) return;
    el.dataset['la'] = etat;
    naitre(el, part);
    poserBougie(el, bougieA(b, part || 1), champ);
  });
}

/** The light of the hand, behind what it lights: the glow round its mark, its beam. */
export function Lueur({ halo = true }: { halo?: boolean }) {
  return (
    <Fragment>
      {halo ? <span className="fx-main-halo" /> : null}
      <span className="fx-main-fil" />
    </Fragment>
  );
}
/** What the hand holds, over the drawing. */
export function Main() {
  return <span className="fx-main-bout" />;
}

/** A measure, a distance in price: one straight thread from one height of its field to another, in shares of it. */
const tendu = (de: number, a: number) => ({ top: enPart(de, 100), height: enPart(a - de, 100) });
export function Fil({ nom, x, de, a }: { nom: string; x: number; de: number; a: number }) {
  return (
    <span
      className="fx-main-mesure"
      data-fil={nom}
      style={{ left: enPart(x, 100), ...tendu(de, a) }}
    />
  );
}
/** The thread under the hand: only it is written again. */
export function tendre(fil: HTMLElement | null, de: number, a: number) {
  if (fil) Object.assign(fil.style, tendu(de, a));
}

/** A word of the course is read, and kept: a mouse on it selects it, it does not hold the drawing ; a finger still does. */
export const seLit = (e: PointerEvent) => {
  if (e.pointerType === 'mouse') e.stopPropagation();
};

/** Where the mark stands in its field: written once for the server, then under the hand. */
export const hauteur = (y: string) => ({ '--fx-main-y': y }) as CSSProperties;
export function poserHauteur(racine: ParentNode, y: string) {
  for (const champ of racine.querySelectorAll<HTMLElement>('.fx-m4-champ'))
    champ.style.setProperty('--fx-main-y', y);
}
