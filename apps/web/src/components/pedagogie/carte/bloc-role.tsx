import { useId, type ReactNode } from 'react';

import { useAfterHydration } from '@/lib/hooks';
import { COPY } from '@/lib/pedagogie/copy';

import { Enligne, type Revoir } from './bloc-texte';

/**
 * The five blocks of a card that have a role of their own in his learning, each drawn for it (formation-blocs.css):
 *   - `exercice-court`: its name, its question, its options as a real list ; he answers first, its « Réponse : »
 *     paragraph folds apart under it (carte-lecon.tsx, `reponseDExercice`), natively, script or not ; when its answer
 *     waits at the foot of the card instead, its options are a choice he touches (`Choix`) ;
 *   - `piege`: its name first, then the mistake and what to do instead, in the words and the order of the card ;
 *   - `checklist`: a real list, one line one item, with or without its dash ; nothing to tick, no card asks it ;
 *   - `hors-perimetre`: one quiet line, its name then what the card leaves aside ;
 *   - `corrige`: what he compares his own answer with, once it is sent.
 * Without a branch of its own a type falls to the plain paragraph, and nothing says it. The words are the card's: none is added but the block's name, written in copy.ts.
 */

type Proprietes = { texte: string; videoId: string | null; onRevoir?: Revoir | undefined };

/** A line of a list: `- `, `* `, `1. ` or `1) `, the mark taken off. */
const RE_POINT = /^(?:[-*]|(\d+)[.)])\s+(.*)$/u;

const lignesDe = (texte: string) =>
  texte
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

type Morceau =
  | { liste: false; ligne: string }
  | { liste: true; ordonnee: boolean; points: string[] };

/** The lines of a block in order: a run of list lines makes one list, any other line one paragraph. */
function morceauxDe(texte: string): Morceau[] {
  const morceaux: Morceau[] = [];
  for (const ligne of lignesDe(texte)) {
    const point = RE_POINT.exec(ligne);
    const dernier = morceaux.at(-1);
    if (!point) morceaux.push({ liste: false, ligne });
    else if (dernier?.liste) dernier.points.push(point[2] ?? '');
    else morceaux.push({ liste: true, ordonnee: point[1] !== undefined, points: [point[2] ?? ''] });
  }
  return morceaux;
}

function Liste({
  ordonnee,
  points,
  className,
  videoId,
  onRevoir,
}: Omit<Proprietes, 'texte'> & {
  ordonnee: boolean;
  points: readonly string[];
  className: string;
}) {
  const items = points.map((p, i) => (
    <li key={i}>
      <Enligne texte={p} videoId={videoId} onRevoir={onRevoir} />
    </li>
  ));
  return ordonnee ? <ol className={className}>{items}</ol> : <ul className={className}>{items}</ul>;
}

/** His choice among the options, by its own words ; it stays in the page, nothing is sent nor judged. */
type ChoixDuDebut = { readonly choix: string | null; readonly choisir: (option: string) => void };

/**
 * The options he touches, one at a time: native radios, so the round says the choice as much as the blue does, and the
 * arrows walk them. The rows look like the list they replace once the page is alive.
 */
function Choix({
  points,
  question,
  choix,
  choisir,
  videoId,
  onRevoir,
}: Omit<Proprietes, 'texte'> & ChoixDuDebut & { points: readonly string[]; question: string }) {
  const nom = useId();
  return (
    <div role="radiogroup" aria-labelledby={question} className="fx-bloc-choix">
      {points.map((p) => (
        <label key={p}>
          <input type="radio" name={nom} checked={choix === p} onChange={() => choisir(p)} />
          <span>
            <Enligne texte={p} videoId={videoId} onRevoir={onRevoir} />
          </span>
        </label>
      ))}
    </div>
  );
}

function Lignes({
  texte,
  videoId,
  onRevoir,
  debut,
}: Proprietes & { debut?: ChoixDuDebut | undefined }): ReactNode {
  const base = useId();
  return morceauxDe(texte).map((m, i) =>
    m.liste && debut && !m.ordonnee ? (
      <Choix
        key={i}
        points={m.points}
        question={`${base}-${i - 1}`}
        videoId={videoId}
        onRevoir={onRevoir}
        {...debut}
      />
    ) : m.liste ? (
      <Liste
        key={i}
        ordonnee={m.ordonnee}
        points={m.points}
        className="fx-bloc-options"
        videoId={videoId}
        onRevoir={onRevoir}
      />
    ) : (
      <p key={i} id={debut ? `${base}-${i}` : undefined}>
        <Enligne texte={m.ligne} videoId={videoId} onRevoir={onRevoir} />
      </p>
    ),
  );
}

/**
 * `debut`: its answer waits at the foot of the card (`Réponse à la question du début`), so he can keep a choice until
 * then. Before React is there, and without JavaScript, the options are the plain list: never a round that keeps nothing.
 */
export function BlocExerciceCourt({
  debut,
  ...p
}: Proprietes & { debut?: ChoixDuDebut | undefined }) {
  const pret = useAfterHydration();
  return (
    <div className="fx-bloc fx-bloc-exercice">
      <p className="fx-bloc-nom">{COPY['carte.bloc.exercice-court']}</p>
      <Lignes {...p} debut={pret ? debut : undefined} />
    </div>
  );
}

export function BlocPiege(p: Proprietes) {
  return (
    <div className="fx-bloc fx-bloc-piege">
      <p className="fx-bloc-nom">{COPY['carte.bloc.piege']}</p>
      <Lignes {...p} />
    </div>
  );
}

/** Every line is an item: three lists of the course write theirs without a dash. */
export function BlocListe({ texte, videoId, onRevoir }: Proprietes) {
  const points = lignesDe(texte).map((l) => RE_POINT.exec(l)?.[2] ?? l);
  const ordonnee = lignesDe(texte).every((l) => RE_POINT.exec(l)?.[1] !== undefined);
  return (
    <Liste
      ordonnee={ordonnee}
      points={points}
      className="fx-bloc fx-bloc-liste"
      videoId={videoId}
      onRevoir={onRevoir}
    />
  );
}

export function BlocHorsPerimetre(p: Proprietes) {
  return (
    <div className="fx-bloc fx-bloc-hors">
      <p className="fx-bloc-nom">{COPY['carte.bloc.hors-perimetre']}</p>
      <Lignes {...p} />
    </div>
  );
}

/**
 * What he reads after his own answer: an answer that holds, then three points to check in his. No mark, no verdict: he
 * compares, the app says nothing of him here.
 */
export function BlocCorrige({ texte, videoId, onRevoir }: Proprietes) {
  const points = lignesDe(texte).flatMap((l) => RE_POINT.exec(l)?.[2] ?? []);
  return (
    <div className="fx-bloc fx-bloc-corrige">
      <p className="fx-bloc-nom">{COPY['carte.bloc.corrige']}</p>
      {lignesDe(texte)
        .filter((l) => !RE_POINT.test(l))
        .map((l, i) => (
          <p key={i}>
            <Enligne texte={l} videoId={videoId} onRevoir={onRevoir} />
          </p>
        ))}
      <p className="fx-bloc-nom">{COPY['carte.bloc.corrige.points']}</p>
      <Liste
        ordonnee={false}
        points={points}
        className="fx-bloc-liste"
        videoId={videoId}
        onRevoir={onRevoir}
      />
    </div>
  );
}

/** The role blocks by their type: carte-lecon.tsx draws a type found here with its component. */
export const BLOCS_DE_ROLE = {
  'exercice-court': BlocExerciceCourt,
  piege: BlocPiege,
  checklist: BlocListe,
  'hors-perimetre': BlocHorsPerimetre,
  corrige: BlocCorrige,
} as const;
