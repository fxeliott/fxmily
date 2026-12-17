import { Fragment, type ReactNode } from 'react';

import { COPY, typographier } from '@/lib/pedagogie/copy';

/**
 * The text of a card.
 *
 * Each line of a paragraph is a block of its own (card 9 writes one answer per line), a line `## ...` is a heading.
 *
 * The markers `[<video> mm:ss]` of a line show ONE time chip, the first minute of the passage, at the END of the line,
 * glued to its last word by a non-breaking space. Why: one chip per sentence crowded the reading (13 on card 3), and a
 * chip in the middle of a sentence left its punctuation orphan (« l'envie ▸00:07 . », a « ? » starting a line at 390).
 * The other markers stay in the DOM, visually hidden, for a screen reader and for review (`data-video`,
 * `data-secondes`). Taking the markers out, the spaces they leave before a punctuation mark are set right: none before
 * . , ) and the French non-breaking spaces before ? ! ; and before : ».
 *
 * `puces`: 'une' (the default, every paragraph and every schema line), 'aucune' (a fragment of a line that another
 * fragment closes: its markers go hidden, the closing fragment carries the chip), 'toutes' (each marker in place, the
 * original behaviour, only where a schema needs a chip per item). A slot `[À TOI : ...]` is never shown to a member: it
 * becomes a neutral mark, the same words for every slot ("à compléter par Eliott").
 */

/** Reopens the video `videoId` at `secondes`: the host decides how (the player of the module, its time anchor). */
export type Revoir = (videoId: string, secondes: number) => void;

/** How a line shows its time markers. */
export type ModePuces = 'une' | 'aucune' | 'toutes';

const RE_ENLIGNE = /\[(\d{6,12}) ((?:\d{1,2}:)?\d{1,2}:\d{2})\]|\[(?:À|A) TOI\s*:[^\]]*\]/gu;
const RE_TEMPS = /\s*\[(\d{6,12}) ((?:\d{1,2}:)?\d{1,2}:\d{2})\]/gu;
const RE_EMPLACEMENT = /\[(?:À|A) TOI\s*:[^\]]*\]/gu;
const RE_PONCTUATION = /^\s?[.,;:!?)»]+/u;
const INSECABLE = String.fromCharCode(0xa0);
const INSECABLE_FINE = String.fromCharCode(0x202f);

/**
 * A paragraph of 483 characters (card 1) or 417 (card 7) reads as a wall of text. Without
 * changing a word, a paragraph of the card text longer than `MUR` is cut for the eye into groups of sentences (one
 * paragraph still, each group a block), and its opening clause, when it names the idea before a colon within
 * `AMORCE_MAX` characters (« Ce que dit la recherche : », « Imagine : »), carries the typographic accent.
 * Five sentences still read as a wall (cards 1 and 3): a paragraph of four lines and more
 * on a phone (220 characters) is cut too, into groups of two or three lines.
 */
const MUR = 220;
const GROUPE_MIN = 100;
const RESTE_MIN = 60;
const AMORCE_MAX = 80;
/** The end of a sentence: . ! or ? (maybe closed by » or a parenthesis), before a space and a capital or an «. */
const RE_FIN_PHRASE = /[.!?](?:\s?[»)])?(?=\s+[«\p{Lu}])/gu;
/** An opening clause that ends on a colon, with no sentence end inside it. */
const RE_AMORCE = new RegExp(`^[^.!?:]{3,${AMORCE_MAX}}?\\s?:(?=\\s)`, 'u');

/** A long paragraph as groups of sentences, every word kept and in order ; a short one stays whole. */
export function groupesDe(texte: string): string[] {
  if (texte.length < MUR) return [texte];
  const phrases: string[] = [];
  let debut = 0;
  for (const m of texte.matchAll(RE_FIN_PHRASE)) {
    const fin = (m.index ?? 0) + m[0].length;
    phrases.push(texte.slice(debut, fin).trim());
    debut = fin;
  }
  phrases.push(texte.slice(debut).trim());
  const nettes = phrases.filter(Boolean);
  if (nettes.length < 2) return [texte];
  const groupes: string[] = [];
  let courant = '';
  for (const p of nettes) {
    courant = courant ? `${courant} ${p}` : p;
    if (courant.length >= GROUPE_MIN) {
      groupes.push(courant);
      courant = '';
    }
  }
  if (courant) {
    if (courant.length < RESTE_MIN && groupes.length > 0)
      groupes.push(`${groupes.pop() ?? ''} ${courant}`);
    else groupes.push(courant);
  }
  return groupes;
}

/** Seconds of a time written `mm:ss` or `hh:mm:ss`. */
export function secondesDe(temps: string): number {
  return temps.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

/** A time as a chip shows it: `mm:ss`, the hour kept only when there is one. */
export function formaterTemps(temps: string): string {
  const parts = temps.split(':');
  if (parts.length === 3 && Number(parts[0]) === 0) return `${parts[1]}:${parts[2]}`;
  return temps;
}

export interface Marqueur {
  videoId: string;
  temps: string;
  secondes: number;
}

/** Every time marker of a text, in order. */
export function marqueursDe(texte: string): Marqueur[] {
  return [...texte.matchAll(RE_ENLIGNE)].flatMap((m) =>
    m[1] && m[2] ? [{ videoId: m[1], temps: m[2], secondes: secondesDe(m[2]) }] : [],
  );
}

/** The chip a passage shows: its first minute in the card's own video, else its first minute at all. */
export function premiereMinute(
  marqueurs: readonly Marqueur[],
  videoId: string | null,
): Marqueur | undefined {
  const siens = marqueurs.filter((m) => m.videoId === videoId);
  return (siens.length > 0 ? siens : marqueurs).reduce<Marqueur | undefined>(
    (premier, m) => (!premier || m.secondes < premier.secondes ? m : premier),
    undefined,
  );
}

/** A text without its time markers, the spaces before its punctuation set right (French typography). */
export function sansReperes(texte: string): string {
  // The one French spacing of the app, « 1 % » and « 3 à 5 » kept whole.
  return typographier(
    texte
      .replace(RE_TEMPS, '')
      .replace(/\s+([.,)])/gu, '$1')
      .replace(/\s+([?!;])/gu, `${INSECABLE_FINE}$1`)
      .replace(/\s+([:»])/gu, `${INSECABLE}$1`)
      .replace(/«\s+/gu, `«${INSECABLE}`)
      .replace(/ {2,}/gu, ' '),
  );
}

/** The words of a text alone, for an attribute (`alt`): no minute, a slot by its neutral mark, on one line. */
export function texteNu(texte: string): string {
  return sansReperes(texte)
    .replace(RE_EMPLACEMENT, COPY['carte.a-completer'])
    .replace(/\s*\n\s*/gu, ' ')
    .trim();
}

export function PuceTemps({
  videoId,
  temps,
  onRevoir,
  autreSeance = false,
  autres = [],
}: {
  videoId: string;
  temps: string;
  onRevoir?: Revoir | undefined;
  autreSeance?: boolean | undefined;
  /** The markers of the passage the chip does not show: a screen reader hears them in its label. */
  autres?: readonly Marqueur[] | undefined;
}) {
  // No action, no chip: a time chip that cannot play its passage is never drawn (no dead control).
  if (!onRevoir) return null;
  const affiche = formaterTemps(temps);
  const aria =
    COPY[autreSeance ? 'carte.temps.autre-seance' : 'carte.temps.aria'].replace(
      '{temps}',
      affiche,
    ) +
    (autres.length > 0
      ? `. ${COPY['carte.temps.autres']} ${autres.map((m) => formaterTemps(m.temps)).join(', ')}`
      : '');
  return (
    <button
      type="button"
      className="fx-temps"
      data-video={videoId}
      data-secondes={secondesDe(temps)}
      aria-label={aria}
      onClick={() => onRevoir?.(videoId, secondesDe(temps))}
    >
      <svg aria-hidden="true" viewBox="0 0 8 8" width="8" height="8">
        <path d="M1.5 0.8 7 4 1.5 7.2Z" />
      </svg>
      <span>{affiche}</span>
    </button>
  );
}

function Emplacement() {
  return (
    <span className="fx-a-completer" data-emplacement="eliott">
      {COPY['carte.a-completer']}
    </span>
  );
}

/**
 * The markers a line does not show, kept in the DOM for review (`video@seconds`), never on screen and with no box to
 * clip: a screen reader hears them in the label of the chip (`autres`).
 */
function ReperesCaches({ marqueurs }: { marqueurs: readonly Marqueur[] }) {
  if (marqueurs.length === 0) return null;
  return (
    <span
      className="fx-temps-reperes"
      hidden
      data-reperes={marqueurs.map((m) => `${m.videoId}@${m.secondes}`).join(' ')}
    />
  );
}

/** Each marker a chip in place, its punctuation kept on its line. Only for `puces="toutes"`. */
function EnligneToutes({
  texte,
  videoId,
  onRevoir,
}: {
  texte: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
}): ReactNode {
  const morceaux: ReactNode[] = [];
  let reste = 0;
  let k = 0;
  for (const m of texte.matchAll(RE_ENLIGNE)) {
    morceaux.push(typographier(texte.slice(reste, m.index)));
    reste = (m.index ?? 0) + m[0].length;
    if (m[1] && m[2]) {
      const ponctuation = RE_PONCTUATION.exec(texte.slice(reste))?.[0] ?? '';
      reste += ponctuation.length;
      morceaux.push(
        <span key={k++} className="fx-temps-groupe">
          <PuceTemps
            videoId={m[1]}
            temps={m[2]}
            onRevoir={onRevoir}
            autreSeance={videoId !== null && m[1] !== videoId}
          />
          {ponctuation.replace(/^\s/u, INSECABLE)}
        </span>,
      );
    } else morceaux.push(<Emplacement key={k++} />);
  }
  morceaux.push(typographier(texte.slice(reste)));
  return <Fragment>{morceaux}</Fragment>;
}

/** A line of card text with its chip and its neutral slots. `videoId` is the video of the card, or null. */
export function Enligne({
  texte,
  videoId,
  onRevoir,
  puces = 'une',
  decoupe = false,
}: {
  texte: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
  puces?: ModePuces | undefined;
  /** A paragraph of the card text: a long one is cut for the eye, its opening clause accented. */
  decoupe?: boolean | undefined;
}): ReactNode {
  if (puces === 'toutes')
    return <EnligneToutes texte={texte} videoId={videoId} onRevoir={onRevoir} />;
  const marqueurs = marqueursDe(texte);
  const propre = sansReperes(texte);
  const puce = puces === 'une' ? premiereMinute(marqueurs, videoId) : undefined;
  // A line with a neutral slot (card 9) is never cut.
  const mur = decoupe && propre.length >= MUR && propre.search(RE_EMPLACEMENT) < 0;
  const groupes = mur ? groupesDe(propre) : [propre];
  const amorce = mur ? (RE_AMORCE.exec(groupes[0] ?? '')?.[0] ?? '') : '';
  let k = 0;

  const ligne = (morceau: string, derniere: boolean): ReactNode[] => {
    const morceaux: ReactNode[] = [];
    let reste = 0;
    for (const m of morceau.matchAll(RE_EMPLACEMENT)) {
      morceaux.push(morceau.slice(reste, m.index));
      morceaux.push(<Emplacement key={k++} />);
      reste = (m.index ?? 0) + m[0].length;
    }
    const fin = morceau.slice(reste);
    if (derniere && puce) {
      // The last word, a non-breaking space and the chip never part: the chip never starts a line alone.
      const net = fin.trimEnd();
      const coupe = net.lastIndexOf(' ') + 1;
      morceaux.push(net.slice(0, coupe));
      morceaux.push(
        <span key={k++} className="fx-temps-groupe">
          {net.slice(coupe)}
          {net.length > 0 || morceaux.length > 1 ? INSECABLE : ''}
          <PuceTemps
            videoId={puce.videoId}
            temps={puce.temps}
            onRevoir={onRevoir}
            autreSeance={videoId !== null && puce.videoId !== videoId}
            autres={marqueurs.filter((m) => m !== puce)}
          />
        </span>,
      );
    } else morceaux.push(fin);
    return morceaux;
  };

  const caches = <ReperesCaches key={k++} marqueurs={marqueurs.filter((m) => m !== puce)} />;
  if (groupes.length === 1 && !amorce)
    return (
      <Fragment>
        {ligne(propre, true)}
        {caches}
      </Fragment>
    );
  return (
    <Fragment>
      {groupes.map((groupe, i) => {
        const tete = i === 0 ? amorce : '';
        return (
          <span key={`g${i}`} className="fx-carte-phrases">
            {tete ? <span className="fx-carte-amorce">{tete}</span> : null}
            {ligne(groupe.slice(tete.length), i === groupes.length - 1)}
          </span>
        );
      })}
      {caches}
    </Fragment>
  );
}

export function BlocTexte({
  texte,
  videoId,
  onRevoir,
}: {
  texte: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
}) {
  const lignes = texte
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return (
    <div className="fx-carte-texte">
      {lignes.map((ligne, i) => {
        const titre = /^#{2,3}\s+(.*)$/u.exec(ligne);
        return titre ? (
          <h2 key={i} className="fx-carte-intertitre">
            <Enligne texte={titre[1] ?? ''} videoId={videoId} onRevoir={onRevoir} />
          </h2>
        ) : (
          <p key={i}>
            <Enligne texte={ligne} videoId={videoId} onRevoir={onRevoir} decoupe />
          </p>
        );
      })}
    </div>
  );
}
