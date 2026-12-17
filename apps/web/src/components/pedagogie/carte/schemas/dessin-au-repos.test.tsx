// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Schema as Analogie } from './analogie-carte-3';
import { Schema as Partir } from './ce-qui-peut-partir';
import { Schema as Analyste } from './celui-qui-a-analyse-et-toi';
import { Schema as Profils } from './cinq-profils';
import type { SchemaProps } from './commun';
import { Schema as Juger } from './deux-facons-de-juger-une-perte';
import { Schema as Chaine } from './la-chaine-du-besoin';
import { Schema as Placement } from './placement-ou-trading';
import { Schema as Cases } from './quatre-cases';

/**
 * Every schema that moves shows its FINAL drawing at rest, never a waiting,
 * empty one: without an observer, under reduced motion, and while it has never entered the screen (a full-page
 * capture, a screen reader, a jump to it). The final drawing is the one reduced motion shows.
 *
 * What this file judges: the MARKUP (the state React renders), in every way a drawing can be reached. At rest it is
 * the markup reduced motion renders; entering from below starts the motion. What it no longer judges: the sheet. Its
 * reader of `formation.css` was enlarged three times and each time a waiting state
 * written another way passed, so it is removed. The pixels are judged in Chromium by
 * `tests/e2e/dessins-au-repos-rendu.spec.ts`: at rest, the reduced drawing pixel for pixel, at 390 and 1440, with an
 * ink floor. Fictive lines only.
 */
const ETATS = ['data-joue', 'data-phase', 'data-lecture'] as const;

/**
 * The markup of a drawing, the ids React makes aside (they count renders), and its "Rejouer" foot aside: that button
 * exists only where motion may play (measured, r3: the one difference with reduced motion), it is not the drawing.
 */
function balisage(racine: Element): string {
  const copie = racine.cloneNode(true) as Element;
  for (const pied of copie.querySelectorAll('[data-rejouer]')) pied.remove();
  return copie.outerHTML.replace(/_r_[0-9a-z]+_|«[^»]*»/g, '_id_');
}
/** Where two markups part, in a short window, so a failure names what differs ; '' when they are the same. */
function ecart(a: string, b: string): string {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return '';
  const autour = (s: string) => s.slice(Math.max(0, i - 60), i + 60);
  return `${autour(a)}  <au repos | final>  ${autour(b)}`;
}

const GENERIQUES = [
  'Ligne fictive un : une definition fictive.',
  'Ligne fictive deux : une autre definition.',
  'Ligne fictive trois : encore une.',
];
const JUGER = [
  'Un cote fictif : cible une, cible deux. Rien de fictif a en tirer.',
  'L autre cote fictif : une question fictive ? Issue une : une suite fictive. Issue deux : une autre suite.',
];
const CASES = [
  'Decision fictive A, resultat fictif X : verdict fictif un.',
  'Decision fictive B, resultat fictif X : verdict fictif deux.',
  'Decision fictive A, resultat fictif Y : verdict fictif trois.',
  'Decision fictive B, resultat fictif Y : verdict fictif quatre.',
];

/** The eight schemas that move, with lines each one reads. */
const DESSINS: readonly (readonly [string, ComponentType<SchemaProps>, readonly string[]])[] = [
  ['analogie-carte-3', Analogie, GENERIQUES],
  ['ce-qui-peut-partir', Partir, GENERIQUES],
  ['celui-qui-a-analyse-et-toi', Analyste, GENERIQUES],
  ['cinq-profils', Profils, GENERIQUES],
  ['deux-facons-de-juger-une-perte', Juger, JUGER],
  ['la-chaine-du-besoin', Chaine, GENERIQUES],
  ['placement-ou-trading', Placement, GENERIQUES],
  ['quatre-cases', Cases, CASES],
];

type Entree = {
  isIntersecting: boolean;
  intersectionRatio: number;
  boundingClientRect: { top: number };
  rootBounds: { top: number; height: number };
};
// A screen of 900 px: its last quarter starts at 675.
const ecran = { rootBounds: { top: 0, height: 900 } };
const HORS_ECRAN: Entree = {
  ...ecran,
  isIntersecting: false,
  intersectionRatio: 0,
  boundingClientRect: { top: 2400 },
};
// A wheel notch on a short drawing: more than a quarter of the DRAWING shows, its top is low.
const ENTRE_PAR_LE_BAS: Entree = {
  ...ecran,
  isIntersecting: true,
  intersectionRatio: 0.6,
  boundingClientRect: { top: 790 },
};
const HAUT_DANS_L_ECRAN: Entree = {
  ...ecran,
  isIntersecting: true,
  intersectionRatio: 1,
  boundingClientRect: { top: 120 },
};

/** The observers alive, each with its callback ; `disconnect` removes it, as a real observer stops calling. */
const vivants = new Set<{ rappel: (entrees: Entree[]) => void }>();
class Observateur {
  rappel: (entrees: Entree[]) => void;
  observe = vi.fn();
  unobserve = vi.fn();
  takeRecords = vi.fn(() => []);
  disconnect = vi.fn(() => {
    vivants.delete(this);
  });
  constructor(rappel: (entrees: Entree[]) => void) {
    this.rappel = rappel;
    vivants.add(this);
  }
}

function milieu({ observateur, reduit }: { observateur: boolean; reduit: boolean }) {
  vivants.clear();
  vi.stubGlobal('IntersectionObserver', observateur ? Observateur : undefined);
  vi.stubGlobal('matchMedia', (requete: string) => ({
    matches: reduit && requete.includes('reduce'),
    media: requete,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  // No frame ever comes: a drawing that starts its motion stays on its first step, which is all this judges.
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 1),
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
}

const signaler = (entree: Entree) =>
  act(() => {
    for (const o of [...vivants]) o.rappel([entree]);
  });

const etats = (racine: Element) =>
  [...racine.querySelectorAll(ETATS.map((attr) => `[${attr}]`).join(', '))].length;

/** The final drawing of each schema: its markup under reduced motion, rendered once. */
const FINAL = new Map<string, string>();
function finalDe(nom: string, rendre: () => Element): string {
  if (!FINAL.has(nom)) {
    milieu({ observateur: true, reduit: true });
    FINAL.set(nom, balisage(rendre()));
    cleanup();
    vi.unstubAllGlobals();
  }
  return FINAL.get(nom)!;
}

/** At rest: the final drawing, its markup and a state read. */
function auRepos(racine: Element, final: string) {
  expect(etats(racine)).toBeGreaterThan(0);
  expect(ecart(balisage(racine), final)).toBe('');
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vivants.clear();
});

describe('chaque dessin montre son etat final sans mouvement', () => {
  for (const [nom, Dessin, lignes] of DESSINS) {
    const rendre = () =>
      render(
        <div data-formation="">
          <Dessin
            id={nom}
            lignes={lignes}
            texte="Texte fictif."
            attributs={{}}
            carte={1}
            videoId={null}
          />
        </div>,
      ).container.firstElementChild!;

    it(`${nom} : sans observateur, final`, () => {
      const final = finalDe(nom, rendre);
      milieu({ observateur: false, reduit: false });
      auRepos(rendre(), final);
    });

    it(`${nom} : mouvement reduit, final, meme quand il entre`, () => {
      const final = finalDe(nom, rendre);
      milieu({ observateur: true, reduit: true });
      const c = rendre();
      signaler(HORS_ECRAN);
      signaler(ENTRE_PAR_LE_BAS);
      auRepos(c, final);
    });

    it(`${nom} : jamais entre dans l ecran (capture pleine page, lecteur d ecran), final`, () => {
      const final = finalDe(nom, rendre);
      milieu({ observateur: true, reduit: false });
      const c = rendre();
      auRepos(c, final);
      signaler(HORS_ECRAN);
      auRepos(c, final);
    });

    it(`${nom} : en vue des sa premiere observation, il reste final (aucun eclair)`, () => {
      const final = finalDe(nom, rendre);
      milieu({ observateur: true, reduit: false });
      const c = rendre();
      signaler(HAUT_DANS_L_ECRAN);
      auRepos(c, final);
    });

    it(`${nom} : en vue des sa premiere observation au bas de l ecran, il reste final`, () => {
      const final = finalDe(nom, rendre);
      milieu({ observateur: true, reduit: false });
      const c = rendre();
      signaler(ENTRE_PAR_LE_BAS);
      auRepos(c, final);
    });

    it(`${nom} : atteint par un saut (vu sous l ecran, puis haut dans l ecran), il reste final`, () => {
      const final = finalDe(nom, rendre);
      milieu({ observateur: true, reduit: false });
      const c = rendre();
      signaler(HORS_ECRAN);
      signaler(HAUT_DANS_L_ECRAN);
      auRepos(c, final);
    });

    it(`${nom} : entre par le haut (page rouverte plus bas), il reste final`, () => {
      const final = finalDe(nom, rendre);
      milieu({ observateur: true, reduit: false });
      const c = rendre();
      signaler({ ...HORS_ECRAN, boundingClientRect: { top: -2400 } });
      signaler({ ...ENTRE_PAR_LE_BAS, boundingClientRect: { top: -500 } });
      auRepos(c, final);
    });

    it(`${nom} : entre par le bas d un cran (plus d un quart du dessin visible), son mouvement demarre`, () => {
      const final = finalDe(nom, rendre);
      milieu({ observateur: true, reduit: false });
      const c = rendre();
      signaler(HORS_ECRAN);
      signaler(ENTRE_PAR_LE_BAS);
      expect(ecart(balisage(c), final)).not.toBe('');
    });
  }
});
