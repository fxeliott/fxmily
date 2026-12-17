import * as React from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { ImageDuTheme } from '@/components/pedagogie/image-du-theme';
import { LumiereVivante } from '@/components/pedagogie/lumiere-vivante';
import type { ReglagesLumiere } from '@/lib/pedagogie/gravure/lumiere';
import type { CouvertureServie } from '@/lib/pedagogie/illustrations';
import type { ModuleId } from '@/lib/pedagogie/parcours';

/**
 * The covers of the formation as objects: the pile of the entry, its front plate, a cover alone.
 * Server side (their illustrations come from `illustrations.ts`, read once per request), except the living light of
 * style A that `PlaqueVivante` carries (a client canvas, `lumiere-vivante.tsx`) ; the poster of the module, a
 * client control, receives its cover already drawn. The boundary that makes a plate travel lives here
 * (`PlaqueQuiVoyage`), one export for every page that holds a plate, the same on each of its ends.
 */

type PropsVue = {
  name: string;
  share?: string;
  default?: string;
  children: ReactNode;
};
/**
 * React's <ViewTransition> (it animates between two routes without a flag on Next 16.2.11, whose canary React
 * exports it). The tests run the app's stable React, which does not: the plate is then rendered as is.
 */
function SansVoyage({ children }: PropsVue) {
  return <>{children}</>;
}
export const Voyage: React.ComponentType<PropsVue> =
  (React as unknown as { ViewTransition?: React.ComponentType<PropsVue> }).ViewTransition ??
  SansVoyage;

/**
 * The pair that travels: ONE boundary, the same props on every end, the front plate of the entry,
 * the plate of « Avant de commencer », the poster of the module and the plate of « Revoir ». `share="morph"` keeps the
 * morph that `default="none"` alone would cut in silence ; `default="none"` keeps still every other change of the
 * refresh (a transition without type). The element is the boundary's direct child, never wrapped, never transformed
 * by the sheet. Exported once, so no page holds a copy of it with other props.
 */
export function PlaqueQuiVoyage({ children }: { children: ReactNode }) {
  return (
    <Voyage name="plaque" share="morph" default="none">
      {children}
    </Voyage>
  );
}

/** The ratio every cover is drawn at (16:9), set on each <img> so its box exists before the file arrives (CLS 0). */
const LARGEUR = 1600;
const HAUTEUR = 900;
/** The two themes of an illustration of Claude, each its own file: the app's theme class shows one (globals.css). */
const THEMES_ILLUSTRATION = ['clair', 'sombre'] as const;

/**
 * The image of a module: its illustration of Claude when it has one whole, otherwise a calm tile,
 * CSS alone: the old plate is no longer served. Decorative: the text beside
 * it says everything.
 */
export function ImagePlaque({
  priorite,
  cachee = false,
  illustration,
}: {
  /** `high` for the one cover of the screen, fetched first ; `low` for a card behind it. */
  priorite?: 'high' | 'low';
  /** A cover behind another one: out of the accessibility tree. */
  cachee?: boolean;
  /**
   * An illustration of Claude, drawn in place of the plate: its ground, then its layers 1 to k, each in the two
   * themes. Served whole (its bytes are its index's file: no `srcSet`), and lazy: the theme not shown has no box, so
   * its file is never fetched.
   */
  illustration?: CouvertureServie | null | undefined;
}) {
  if (illustration) {
    return <ImageIllustration illustration={illustration} priorite={priorite} cachee={cachee} />;
  }
  return <span className="fx-tuile" aria-hidden />;
}

/**
 * The ground of a cover alone, its layers dropped: the object of a module the member cannot open yet, unlit. One rule
 * for the path and for the next module.
 */
export function fondSeul(c: CouvertureServie | undefined): CouvertureServie | undefined {
  return c ? { fond: c.fond, calques: [] } : undefined;
}

/**
 * An illustration of Claude: its ground, then its layers 1 to k, each in the two themes. Served whole (its bytes
 * are its index's file: no `srcSet`) ; the image of the theme shown is fetched at once, the other one never
 * (`ImageDuTheme`).
 */
export function ImageIllustration({
  illustration,
  priorite,
  cachee = false,
}: {
  illustration: CouvertureServie;
  /** `high` for the one image of the screen, fetched first ; `low` for one behind it. */
  priorite?: 'high' | 'low' | undefined;
  /** An image behind another one: out of the accessibility tree. */
  cachee?: boolean;
}) {
  return (
    <span className="fx-illu" {...(cachee ? { 'aria-hidden': true } : {})}>
      {[illustration.fond, ...illustration.calques].flatMap((image, rang) =>
        THEMES_ILLUSTRATION.map((theme) => (
          <ImageDuTheme
            key={`${rang}-${theme}`}
            src={image[theme]}
            theme={theme}
            partie={rang > 0 ? rang : undefined}
            largeur={LARGEUR}
            hauteur={HAUTEUR}
            priorite={priorite}
          />
        )),
      )}
    </span>
  );
}

/**
 * The front plate of the pile, rank 0: the element that travels into the poster of the module. Nothing moves or
 * scales it (a transform on the named element breaks the pair) ; the page wraps it in the boundary.
 */
export function PlaqueDevant({
  puce,
  illustration,
}: {
  /** Its illustration of Claude at the member's step, drawn in place of the plate. */
  illustration?: CouvertureServie | null | undefined;
  /** What the front card is, read from the path (« Module 1 · 19 min »), as the poster's chip. */
  puce?: string | undefined;
}) {
  return (
    <div className="fx-plaque fx-pile-devant">
      <ImagePlaque priorite="high" illustration={illustration} />
      {puce ? <span className="fx-affiche-puce">{puce}</span> : null}
    </div>
  );
}

/**
 * Three cards behind the front one at most: the pile stays inside its frame whatever the number of open
 * modules (a sixth open module used to put a fifth rank above the reserve and a negative delay on its cascade).
 */
export const RANGS_MAX = 3;

/**
 * The image of the entry: the covers of the open modules in a pile that recedes
 * toward the one light, top right. In front, the plate given by the page ; behind it, one rank each, the next modules,
 * three at most (`RANGS_MAX`), each its calm tile. The server sets their number on the pile (`--fx-rangs`): the sheet
 * derives from it the room above the front plate, the inset that keeps the last card inside the frame and the delays
 * of the cascade. A module to come has no cover here. A decor as a whole: the path below says everything it shows, so
 * it leaves the accessibility tree ; the front plate inside is the page's, untouched (its boundary, its name).
 */
export function PileDesPlaques({
  devant,
  derriere,
}: {
  devant: ReactNode;
  derriere: readonly ModuleId[];
}) {
  const arriere = derriere.slice(0, RANGS_MAX);
  return (
    <div
      className="fx-pile"
      aria-hidden="true"
      style={{ '--fx-rangs': arriere.length } as CSSProperties}
    >
      <div className="fx-pile-scene">
        {devant}
        {arriere.map((id, i) => (
          <span
            key={id}
            className="fx-pile-plaque"
            style={{ '--fx-rang': i + 1, zIndex: arriere.length - i } as CSSProperties}
          >
            <ImagePlaque />
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The light of the plate that travels, the same on « Avant de commencer » and on the module's poster, so the plate
 * lands light on light: only its bead moves, to the step he reached. Its plan line sits under the chip of the poster
 * (top left); on a phone the glow of the bead still reaches the chip's foot, under its opaque ground.
 */
export const LUMIERE_PLAQUE = {
  horizon: 0.36,
  chute: 0.5,
  lignes: 80,
  halo: 0.9,
} as const satisfies Partial<ReglagesLumiere>;

/**
 * The light of a plate, its bead at `perle` ; a new bead draws it again (the settings are read once). It rides the
 * name of `PlaqueQuiVoyage`: in a voyage, the light that lands goes on where the light that left was (lumiere-vivante.tsx).
 */
export function LumiereDePlaque({ perle }: { perle: number }) {
  return (
    <LumiereVivante
      key={perle}
      reglages={{ ...LUMIERE_PLAQUE, perle }}
      className="fx-plaque-lumiere"
      voyage="plaque"
    />
  );
}

/**
 * Style A (the cover drawn live, one plan line that holds and a crowd that leaves it):
 * the plate that travels carries the living light instead of an image. The plate keeps its class and its measured box
 * (the sheet sizes `.fx-avant > .fx-plaque`), so nothing under it moves ; the light is decorative, hidden from a reader.
 */
export function PlaqueVivante({ perle }: { perle: number }) {
  return (
    <div className="fx-plaque fx-plaque-vivante">
      <LumiereDePlaque perle={perle} />
    </div>
  );
}
