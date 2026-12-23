/**
 * How one video frame is watched, as a state machine fed with the player's events (A1): it builds the ranges watched,
 * the slices of time and their counts, and gives back the measures to send, each one a slice.
 *
 * Why each rule (the probe of the real player):
 * - ranges follow the POSITION the messages carry, never their number: with the tab hidden the player still plays and
 *   writes every 0.27 s to 2.9 s ; two positions 0 to 5 s apart extend the range, more (or a `seeked`) starts a new one ;
 * - after a jump, the position arrives BEFORE the `seeked`, so the jump is judged from the position before that one ;
 * - the player sends a `pause` 8 ms before `ended`: that one is the end, never his pause ;
 * - a pause lasts from its `pause` to his next `play` (or to the end): a slice that closes meanwhile says how long it
 *   has lasted so far, and the one where he plays again says the whole of it (`pauseMaxMs`, the longest) ;
 * - a phone can kill a tab without a signal: a slice leaves after at most 120 s of reading, and a page that hides
 *   closes its slice (the next one says `pageVisible: false`), so nothing long is lost ;
 * - the resume moves the video itself: the `seeked` it causes is never his jump.
 *
 * Pure: no window, no clock, no I/O ; the caller gives each event its time in ms and draws the keys of a trace.
 */
import { enForme1, PLAGES_MAX, type MesureVideo, type Trace } from './traces';
import type { EvenementLecteur } from './vimeo-messages';

/** Two positions further apart than this are not one continuous reading. */
export const ECART_MAX_SEC = 5;
/** A `pause` this close before `ended` belongs to the end. */
export const PAUSE_AVANT_FIN_MS = 500;
/** The longest reading a slice holds before it leaves. */
export const TRANCHE_MAX_MS = 120_000;
/** The bound of `MS` (deroule.ts), 30 days: a pause longer than that says the bound, its slice is never refused. */
const PAUSE_MAX_MS = 2_592_000_000;

export type Entree =
  | {
      readonly type: 'lecteur';
      readonly evenement: Exclude<EvenementLecteur, { type: 'ready' }>;
      readonly t: number;
    }
  | { readonly type: 'visibilite'; readonly visible: boolean; readonly t: number }
  /** The page is about to move the video to `position` (`setCurrentTime`). */
  | { readonly type: 'reprise'; readonly position: number }
  | { readonly type: 'quitter'; readonly t: number };

export type Mesureur = { readonly recevoir: (entree: Entree) => readonly MesureVideo[] };

export function creerMesure(visibleAuDepart: boolean): Mesureur {
  let visible = visibleAuDepart;
  // The slice in progress.
  let plages: [number, number][] = [];
  let lectureMs = 0;
  let pauses = 0;
  let pauseMaxMs = 0;
  let sautsAvant = 0;
  let sautsArriere = 0;
  let fin = false;
  let pageVisible = visible;
  // Across slices.
  let enPauseDepuis: number | null = null;
  let derniere: number | null = null;
  let precedente: number | null = null;
  let duree: number | null = null;
  let depuis: number | null = null;
  let pauseEnAttente: number | null = null;
  let repriseAttendue: number | null = null;
  // The resume's `seeked` comes a few ms after the first event that follows it (the probe), or never: a video already
  // at that position, a player that sends none. Awaited this long from that first event, and no longer, so a jump of
  // his near that position later is counted again ; from the first event, never from the resume, as a player that
  // moves only at his `play` sends its `seeked` then.
  const ATTENTE_REPRISE_MS = 2_000;
  let repriseVue: number | null = null;

  /** The pause in progress, measured up to `t`. */
  function mesurerPause(t: number): void {
    if (enPauseDepuis === null) return;
    pauseMaxMs = Math.max(pauseMaxMs, Math.min(Math.round(t - enPauseDepuis), PAUSE_MAX_MS));
  }

  function fermer(t: number): MesureVideo[] {
    mesurerPause(t);
    if (depuis !== null) {
      lectureMs += t - depuis;
      depuis = t;
    }
    if (pauseEnAttente !== null) pauses += 1;
    pauseEnAttente = null;
    const vues = plages
      .filter(([d, f]) => f > d)
      .map(([d, f]): [number, number] => [Math.floor(d), Math.ceil(f)]);
    const vide =
      vues.length === 0 && lectureMs === 0 && pauses + sautsAvant + sautsArriere === 0 && !fin;
    const mesure: MesureVideo = {
      plages: vues,
      positionSec: Math.floor(derniere ?? 0),
      dureeSec: Math.ceil(duree ?? 0),
      lectureMs: Math.round(lectureMs),
      pauses,
      sautsAvant,
      sautsArriere,
      fin,
      pageVisible,
      pauseMaxMs,
    };
    // The next slice starts where this one stopped, on the page as it is now.
    plages = derniere === null ? [] : [[derniere, derniere]];
    lectureMs = 0;
    pauses = 0;
    pauseMaxMs = 0;
    sautsAvant = 0;
    sautsArriere = 0;
    fin = false;
    pageVisible = visible;
    return vide ? [] : [mesure];
  }

  function nouvellePlage(s: number, t: number, sortie: MesureVideo[]): void {
    if (plages.length >= PLAGES_MAX) sortie.push(...fermer(t));
    plages.push([s, s]);
  }

  function positionner(s: number, t: number, sortie: MesureVideo[]): void {
    const derPlage = plages.at(-1);
    const ecart = derniere === null ? null : s - derniere;
    if (!derPlage || ecart === null || ecart < 0 || ecart > ECART_MAX_SEC)
      nouvellePlage(s, t, sortie);
    else derPlage[1] = s;
    precedente = derniere;
    derniere = s;
  }

  function arreter(t: number): void {
    if (depuis === null) return;
    lectureMs += t - depuis;
    depuis = null;
  }

  function lecteur(e: Extract<Entree, { type: 'lecteur' }>): MesureVideo[] {
    const { evenement: ev, t } = e;
    const sortie: MesureVideo[] = [];
    if (repriseAttendue !== null) {
      if (repriseVue === null) repriseVue = t;
      else if (t - repriseVue > ATTENTE_REPRISE_MS) repriseAttendue = null;
    }
    if (ev.duree !== null) duree = ev.duree;
    const finDeLecture =
      ev.type === 'ended' && pauseEnAttente !== null && t - pauseEnAttente < PAUSE_AVANT_FIN_MS;
    if (pauseEnAttente !== null && !finDeLecture) pauses += 1;
    pauseEnAttente = null;
    if (ev.type === 'play' || ev.type === 'ended') {
      if (!finDeLecture) mesurerPause(t);
      enPauseDepuis = null;
    }
    switch (ev.type) {
      case 'play':
        positionner(ev.seconds, t, sortie);
        if (depuis === null) depuis = t;
        break;
      case 'timeupdate':
        positionner(ev.seconds, t, sortie);
        break;
      case 'pause':
        positionner(ev.seconds, t, sortie);
        arreter(t);
        pauseEnAttente = t;
        enPauseDepuis ??= t;
        break;
      case 'ended':
        positionner(ev.seconds, t, sortie);
        arreter(t);
        fin = true;
        break;
      case 'seeked':
        sauter(ev.seconds, t, sortie);
        break;
    }
    if (depuis !== null && lectureMs + (t - depuis) >= TRANCHE_MAX_MS) sortie.push(...fermer(t));
    return sortie;
  }

  function sauter(s: number, t: number, sortie: MesureVideo[]): void {
    const deLaReprise = repriseAttendue !== null && Math.abs(s - repriseAttendue) < 1;
    if (deLaReprise) repriseAttendue = null;
    else {
      // The position update of the jump came first: the jump starts from the one before it.
      const avant = derniere === s ? precedente : derniere;
      if (avant !== null && s > avant) sautsAvant += 1;
      if (avant !== null && s < avant) sautsArriere += 1;
      // A jump of 5 s or less forward: its position came first and extended the range ; he never watched those
      // seconds, so the range stops where he was and the `seeked` opens a new one, whatever its length.
      const etendue = plages.at(-1);
      if (derniere === s && precedente !== null && precedente < s && etendue?.[1] === s)
        etendue[1] = Math.max(etendue[0], precedente);
    }
    const derPlage = plages.at(-1);
    if (derPlage?.[0] === s && derPlage[1] === s) return;
    nouvellePlage(s, t, sortie);
    precedente = derniere;
    derniere = s;
  }

  return {
    recevoir(entree) {
      switch (entree.type) {
        case 'lecteur':
          return lecteur(entree);
        case 'visibilite': {
          if (entree.visible === visible) return [];
          const sortie = fermer(entree.t);
          visible = entree.visible;
          pageVisible = visible;
          return sortie;
        }
        case 'reprise':
          repriseAttendue = entree.position;
          repriseVue = null;
          return [];
        case 'quitter':
          return fermer(entree.t);
      }
    },
  };
}

/** One measure as the trace the browser sends, in the form his words announce: its keys are drawn by the caller. */
export function enTrace(
  mesure: MesureVideo,
  cles: {
    readonly traceKey: string;
    readonly occurredAt: string;
    readonly visite: string;
    readonly unitKey: string;
  },
  forme: 1 | 2,
): Trace {
  return {
    ...cles,
    kind: 'video',
    mesure: forme === 2 ? mesure : (enForme1(mesure) as MesureVideo),
  };
}
