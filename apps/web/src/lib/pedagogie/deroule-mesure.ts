import type { DerouleChoix, DerouleEcrit } from './deroule';

/**
 * The browser's side of the « déroulé » (deroule.ts): counters only. It is handed lengths, the browser's input type, the
 * page's visibility, the draft taken up and, for a question, the index of the option taken ; it reads its own clock and
 * keeps only its counts, a flag, a few instants and durations, and the last index (to count a change), never a text, and
 * returns no index: a word the member erases cannot leave, even by mistake. Pure, no React: one per field or question
 * shown, read by every send of it (the written field and the module test at their first render, the video gate one per
 * question shown).
 */
export type Horloge = () => number;
const parDefaut: Horloge = () => performance.now();

/** A gap of this much or more between two inputs is a pause (the usual threshold of the research on writing). */
export const SEUIL_PAUSE_MS = 2_000;
// The bounds of deroule.ts: a value is clamped into them, so a measure is never the reason a déroulé is dropped.
const MS_MAX = 2_592_000_000;
const COMPTE_MAX = 1_000_000;
const COLLAGES: ReadonlySet<string> = new Set([
  'insertFromPaste',
  'insertFromPasteAsQuotation',
  'insertFromDrop',
]);

const ms = (x: number) => Math.min(MS_MAX, Math.max(0, Math.round(x)));
const compte = (x: number) => Math.min(COMPTE_MAX, x);

/** The time the page spent hidden (`visibilitychange`), and how many times it was hidden. */
function suiviDuCache() {
  let depuis: number | null = null;
  let cumul = 0;
  let sorties = 0;
  return {
    noter(cachee: boolean, t: number) {
      if (cachee && depuis === null) {
        depuis = t;
        sorties += 1;
      } else if (!cachee && depuis !== null) {
        cumul += t - depuis;
        depuis = null;
      }
    },
    /** At `t`, the current hidden stretch included (a page still hidden when it sends). */
    lire: (t: number) => ({
      cacheMs: ms(cumul + (depuis === null ? 0 : t - depuis)),
      sorties: compte(sorties),
    }),
  };
}

export interface MesureEcrit {
  /** One input event: the length of the text before and after it, and `InputEvent.inputType` when the browser gives it. */
  saisie(avant: number, apres: number, type?: string): void;
  visibilite(cachee: boolean): void;
  /** The field started from the draft of this tab: its times cover this visit only. */
  reprendreBrouillon(): void;
  /** A send is tried. */
  envoi(): void;
  /** The state at this instant, the one sent ; reading it changes nothing. */
  figer(): DerouleEcrit;
}

/** The déroulé of a written answer (`BlocQuestionLibre`), from the first display of its field. */
export function mesurerEcrit(horloge: Horloge = parDefaut): MesureEcrit {
  const debut = horloge();
  const cache = suiviDuCache();
  let premiere: number | null = null;
  let derniere: number | null = null;
  let frappes = 0;
  let pauses = 0;
  let pauseMax = 0;
  let effacements = 0;
  let effaces = 0;
  let collages = 0;
  let colles = 0;
  let brouillon = false;
  let essais = 0;
  return {
    saisie(avant, apres, type = '') {
      const t = horloge();
      if (derniere !== null && t - derniere >= SEUIL_PAUSE_MS) {
        pauses += 1;
        pauseMax = Math.max(pauseMax, t - derniere);
      }
      premiere ??= t;
      derniere = t;
      frappes += 1;
      // A selection replaced by a shorter text counts its drop only: an approximation, never the words.
      if (type.startsWith('delete') || apres < avant) {
        effacements += 1;
        effaces += Math.max(0, avant - apres);
      }
      if (COLLAGES.has(type)) {
        collages += 1;
        colles += Math.max(0, apres - avant);
      }
    },
    visibilite(cachee) {
      cache.noter(cachee, horloge());
    },
    reprendreBrouillon() {
      brouillon = true;
    },
    envoi() {
      essais += 1;
    },
    figer() {
      const t = horloge();
      return {
        v: 1,
        avantPremiereFrappeMs: premiere === null ? null : ms(premiere - debut),
        ecritureMs: premiere === null ? null : ms(t - premiere),
        totalMs: ms(t - debut),
        ...cache.lire(t),
        frappes: compte(frappes),
        pauses: compte(pauses),
        pauseMaxMs: ms(pauseMax),
        effacements: compte(effacements),
        caracteresEffaces: compte(effaces),
        collages: compte(collages),
        caracteresColles: compte(colles),
        brouillonRepris: brouillon,
        essais: compte(essais),
      };
    },
  };
}

export interface MesureChoix {
  /** One choice of an option, by its index. */
  choix(valeur: number): void;
  visibilite(cachee: boolean): void;
  /** A send is tried. */
  envoi(): void;
  /** The state at this instant, the one sent ; reading it changes nothing. */
  figer(): DerouleChoix;
}

/** The déroulé of one question with options (the module test, the video question), from the display of its screen. */
export function mesurerChoix(horloge: Horloge = parDefaut): MesureChoix {
  const debut = horloge();
  const cache = suiviDuCache();
  let premier: { t: number } | null = null;
  let dernier: { t: number; valeur: number } | null = null;
  let changements = 0;
  let essais = 0;
  return {
    choix(valeur) {
      const t = horloge();
      if (dernier !== null && dernier.valeur !== valeur) changements += 1;
      premier ??= { t };
      dernier = { t, valeur };
    },
    visibilite(cachee) {
      cache.noter(cachee, horloge());
    },
    envoi() {
      essais += 1;
    },
    figer() {
      const t = horloge();
      // How many times he changed, never which option he gave up (the server keeps none on a two-option question).
      return {
        v: 1,
        avantPremierChoixMs: premier === null ? null : ms(premier.t - debut),
        dernierChoixMs: dernier === null ? null : ms(dernier.t - debut),
        changements: compte(changements),
        totalMs: ms(t - debut),
        ...cache.lire(t),
        essais: compte(essais),
      };
    },
  };
}
