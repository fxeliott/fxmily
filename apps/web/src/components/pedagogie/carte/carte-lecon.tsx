'use client';

import { ChevronRight } from 'lucide-react';
import { type ReactNode, type RefObject, useState } from 'react';

import { MomentFort } from '@/components/pedagogie/moment-fort';
import type { CapturesServies } from '@/lib/pedagogie/captures';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import type { MomentDeLaCarte } from '@/lib/pedagogie/illustrations';
import type { Noeud } from '@/lib/pedagogie/lecon/schema';

import { BlocAnalogie } from './bloc-analogie';
import { BlocCapture } from './bloc-capture';
import { BlocCitation } from './bloc-citation';
import { BlocQuestionLibre, type EnvoyerReponse, type EtatQuestion } from './bloc-question-libre';
import { BlocTexte, formaterTemps, marqueursDe, type Revoir } from './bloc-texte';
import { REGISTRE, idDuDessin, type RegistreSchemas } from './schemas';
import {
  RepliSchema,
  SchemaEnConstruction,
  lignesDuBloc,
  type SchemaProps,
} from './schemas/commun';
import { marquerBlocs } from './suivi-lecture';

/**
 * The screen of one card, mobile first.
 *
 * Header: "Carte n sur 9" and the title open the card, then the button "Revoir ce passage mm:ss" at the first minute of
 * the card's chapter. Nothing above them (the neutral plate, an empty grey box over 8 cards of 9, is
 * gone, and nothing replaces it) ; card 8 keeps its strong moment at the head. Then the nodes in file order, each by its block: text, key idea, analogy,
 * schema (by its id in the registry, one file per schema), simulator, capture (its image resolved by the server), free
 * question. Footer: nine segments (never a
 * percentage) and the next card. Every word shown comes from copy.ts or the card. Wide screen: a reading column of
 * 680 px, the schemas wider (formation.css).
 *
 * `simulateur` is a block type of the app (lecon/schema.ts validates its
 * id and its setting): the screen reads it through the registry like a schema.
 */

export type NoeudCarte = Noeud;

export interface CarteSuivante {
  titre: string;
  href: string;
  /** The last card of the module: the link goes back to the path. */
  fin?: boolean | undefined;
}

export interface CarteLeconProps {
  numero: number;
  total: number;
  titre: string;
  videoId: string | null;
  noeuds: readonly NoeudCarte[];
  /**
   * Which cards of the module the member has done, by rank (the journal the page reads for its redirect): each
   * segment of the plan line follows its own card ; reading card 4 again after the ninth, he sees nine done.
   */
  faites: readonly boolean[];
  registre?: RegistreSchemas | undefined;
  /** The images of the card's captures, resolved by the server (`lireCaptures`) ; one absent shows its legend alone. */
  captures?: CapturesServies | undefined;
  /** The address of each passage to see again, by the rank of its block, as the page built it (`liensReplay`). */
  replays?: Readonly<Record<number, string>> | undefined;
  /** The card's strong moment (card 8), drawn whole above its number ; absent on the other cards. */
  moment?: MomentDeLaCarte | null | undefined;
  suivante?: CarteSuivante | null | undefined;
  /** Opens the video at an instant. Absent, « Revoir ce passage » is not rendered. */
  onRevoir?: Revoir | undefined;
  /** Each gesture of an exercise of the card, handed to the screen that sends it. Absent, nothing is sent. */
  onGeste?: SchemaProps['onGeste'];
  /**
   * The card's production as the server served it: the rank of its block among the nodes and its question
   * key `<module>.<id>`, which names the field and its draft. Only this block becomes a field.
   */
  production: { readonly indice: number; readonly cle: string; readonly lien?: boolean };
  envoyer: EnvoyerReponse;
  etatQuestion?: EtatQuestion | undefined;
  texteQuestion?: string | undefined;
  /** The body of the card, handed to the screen that measures its reading (`suivi-lecture.ts`). */
  corpsRef?: RefObject<HTMLDivElement | null> | undefined;
}

const estExemple = (n: NoeudCarte | undefined): boolean =>
  n?.nature === 'bloc' && n.bloc.attributs['etayage'] === 'exemple-travaille';

/** What goes further: folded, so it stands between no two things of the trunk. */
const estPli = (n: NoeudCarte): boolean => n.nature === 'bloc' && n.bloc.type === 'approfondir';

/**
 * The answer of a worked example after the first one of its card (the paragraph « Réponse : » right under it, folds
 * apart): the first example shows how, the next ones are his to answer, so their answer waits for his gesture.
 */
function reponseAOuvrir(noeuds: readonly NoeudCarte[], i: number): boolean {
  const n = noeuds[i];
  if (n?.nature !== 'texte' || !/^Réponse\s?:/u.test(n.texte)) return false;
  const avant = noeuds.slice(0, i).filter((x) => !estPli(x));
  return estExemple(avant.at(-1)) && avant.slice(0, -1).some(estExemple);
}

/**
 * The answer of an exercise he does himself (the paragraph « Réponse : » right under it, folds apart): looked for, then
 * read. A worked example keeps its own rule, above.
 */
function reponseDExercice(noeuds: readonly NoeudCarte[], i: number): boolean {
  const n = noeuds[i];
  if (!(n?.nature === 'texte' && /^Réponse\s?:/u.test(n.texte))) return false;
  const avant = noeuds
    .slice(0, i)
    .filter((x) => !estPli(x))
    .at(-1);
  return (
    avant?.nature === 'bloc' &&
    (avant.bloc.type === 'exercice' || avant.bloc.type === 'exercice-court') &&
    !estExemple(avant)
  );
}

const estReplay = (n: NoeudCarte | undefined): boolean =>
  n?.nature === 'bloc' && n.bloc.type === 'lien-replay';

/**
 * The reading of a passage to see again: the paragraphs right under its block, when the block stands after the
 * production. The rank of that block for a paragraph of a reading ; -1 for any other paragraph of the card.
 */
function replayDeLaLecture(noeuds: readonly NoeudCarte[], i: number, production: number): number {
  let k = i - 1;
  while (noeuds[k]?.nature === 'texte') k -= 1;
  return k > production && estReplay(noeuds[k]) ? k : -1;
}

/** The title of a card from its key, written in copy.ts (no card carries a title of its own). */
export function titreDeCarte(cle: string): string {
  const k = `carte.titre.${cle}`;
  return k in COPY ? COPY[k as CleCopy] : cle;
}

function IconeRevoir() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20">
      <circle cx="10" cy="10" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8.25 6.6 13.6 10 8.25 13.4Z" fill="currentColor" />
    </svg>
  );
}

export function CarteLecon({
  numero,
  total,
  titre,
  videoId,
  noeuds,
  faites,
  registre = REGISTRE,
  captures = {},
  replays = {},
  moment = null,
  suivante,
  onRevoir,
  onGeste,
  production,
  envoyer,
  etatQuestion,
  texteQuestion,
  corpsRef,
}: CarteLeconProps) {
  const [franchie, setFranchie] = useState(etatQuestion === 'envoyee' || etatQuestion === 'aide');
  // A segment is lit when its own card is done, never by its rank ; this card's own follows his answer live.
  const faiteA = (i: number): boolean => (i === numero - 1 ? franchie : faites[i] === true);

  // The chapter starts at the first minute the trunk of the card cites in its own video.
  const debut = videoId
    ? noeuds
        .filter((n) => !estPli(n))
        .flatMap((n) => marqueursDe(n.nature === 'texte' ? n.texte : n.bloc.texte))
        .filter((m) => m.videoId === videoId)
        .sort((a, b) => a.secondes - b.secondes)[0]
    : undefined;

  const propsSchema = (
    id: string,
    texte: string,
    attributs: Record<string, string>,
  ): SchemaProps => ({
    id,
    lignes: lignesDuBloc(texte),
    texte,
    attributs,
    carte: numero,
    videoId,
    onRevoir,
    onGeste,
  });

  // An own key only, like the registry of the drawings: `id=constructor` names a function of every object.
  const captureDe = (n: NoeudCarte) => {
    const id =
      n.nature === 'bloc' && n.bloc.type === 'capture' ? n.bloc.attributs['id'] : undefined;
    return id !== undefined && Object.hasOwn(captures, id) ? captures[id] : undefined;
  };
  const premiereCapture = noeuds.findIndex((n) => captureDe(n) !== undefined);

  const rendre = (n: NoeudCarte, i: number): ReactNode => {
    if (n.nature === 'texte') {
      // Drawn with its passage, below: it waits for his own answer.
      if (replayDeLaLecture(noeuds, i, production.indice) >= 0) return null;
      const texte = <BlocTexte key={i} texte={n.texte} videoId={videoId} onRevoir={onRevoir} />;
      const exercice = reponseDExercice(noeuds, i);
      // A native disclosure: without JavaScript the answer opens all the same.
      return exercice || reponseAOuvrir(noeuds, i) ? (
        <RepliSchema
          key={i}
          className={exercice ? 'fx-carte-reponse' : undefined}
          ouvrir={COPY['test.repli.reponse']}
          fermer={COPY['test.repli.reponse-fermer']}
        >
          {texte}
        </RepliSchema>
      ) : (
        texte
      );
    }
    const { type, attributs, texte } = n.bloc;
    if (type === 'citation')
      return <BlocCitation key={i} texte={texte} videoId={videoId} onRevoir={onRevoir} />;
    if (type === 'analogie') {
      // An analogy names its drawing in its own block (`::: analogie id=analogie-carte-3`), never by
      // the card's rank: a reordered module would have moved the drawing to another card without any refusal.
      const id = idDuDessin(type, attributs);
      // An own key only: `id=constructor` named a function of every object, and the screen fell.
      const Dessin = Object.hasOwn(registre, id) ? registre[id] : undefined;
      return (
        <BlocAnalogie
          key={i}
          texte={texte}
          videoId={videoId}
          onRevoir={onRevoir}
          schema={Dessin ? <Dessin {...propsSchema(id, texte, attributs)} /> : null}
        />
      );
    }
    if (type === 'schema' || type === 'simulateur') {
      const id = idDuDessin(type, attributs);
      const Dessin =
        (Object.hasOwn(registre, id) ? registre[id] : undefined) ?? SchemaEnConstruction;
      return <Dessin key={i} {...propsSchema(id, texte, attributs)} />;
    }
    if (type === 'capture')
      return (
        <BlocCapture
          key={i}
          texte={texte}
          videoId={videoId}
          onRevoir={onRevoir}
          capture={captureDe(n)}
          premiere={i === premiereCapture}
          // After the production, the image is its answer: drawn once he has sent his own.
          enAttente={i > production.indice && !franchie}
        />
      );
    if (type === 'question-libre') {
      // One field per card, its production, sent under its own key. The other moments are not rendered on
      // this screen: `pre` belongs to the opening of the module, before the video (`deposerPreQuestionAction`: once
      // the video is seen it predicts nothing) ; `avant` and `apres` to the mirror of the module
      // (`deposerQuestionLibreAction` takes only them).
      if (i !== production.indice) return null;
      return (
        <BlocQuestionLibre
          key={i}
          id={production.cle}
          consigne={texte}
          videoId={videoId}
          onRevoir={onRevoir}
          envoyer={envoyer}
          exemple={noeuds.slice(0, i).some(estExemple)}
          lien={production.lien === true}
          onFranchie={() => setFranchie(true)}
          etatInitial={etatQuestion}
          texteInitial={texteQuestion}
        />
      );
    }
    const lu = <BlocTexte key={i} texte={texte} videoId={videoId} onRevoir={onRevoir} />;
    if (type === 'lien-replay') {
      const href = replays[i];
      const temps = formaterTemps(attributs['debut'] ?? '');
      const suite: ReactNode[] = noeuds.map((x, k) =>
        x.nature === 'texte' && replayDeLaLecture(noeuds, k, production.indice) === i ? (
          <BlocTexte key={k} texte={x.texte} videoId={videoId} onRevoir={onRevoir} />
        ) : null,
      );
      if (href)
        suite.unshift(
          <a
            key="lien"
            className="fx-carte-bouton fx-carte-revoir"
            href={href}
            aria-label={COPY['carte.revoir.aria'].replace('{temps}', temps)}
          >
            <IconeRevoir />
            <span>{COPY['carte.revoir']}</span>
            <span className="fx-carte-revoir-temps">{temps}</span>
          </a>,
        );
      if (!suite.some(Boolean)) return lu;
      // The same element while his reading waits or shows: the mark of its block (`data-bloc`) stays on it. His own
      // answer first, then the passage and the reading ; a native disclosure never locks them.
      return (
        <div key={i} className="fx-carte-lecture">
          {lu}
          {i > production.indice && !franchie ? (
            <RepliSchema>{suite}</RepliSchema>
          ) : (
            <div className="fx-carte-repli-corps">{suite}</div>
          )}
        </div>
      );
    }
    // A native disclosure, closed for every member: the words stay in the page, one gesture away, script or not.
    return type === 'approfondir' ? <RepliSchema key={i}>{lu}</RepliSchema> : lu;
  };

  const numeroTexte = COPY['carte.numero']
    .replace('{n}', String(numero))
    .replace('{total}', String(total));

  // The passage from card to card (formation.css): each card names itself by its number, so the card that leaves and the
  // one that comes are never paired ; each keeps its own place on the screen (a shared name made the new card travel
  // from the old card's scrolled place, hundreds of pixels). The sheet animates them by their class, fx-carte ; the
  // rail leaves and comes inside its card.
  return (
    <article
      className="fx-carte"
      data-carte={numero}
      data-franchie={franchie ? '' : undefined}
      style={{ viewTransitionName: `fx-carte-${numero}` }}
    >
      <header className="fx-carte-tete">
        {/* Style A, « le filet de plan »: the rail opens the card as a thin plan line (at the foot, a long card hid it
            under the fold), the bead on this card's own segment. The number under it says it in words: hidden. */}
        <div className="fx-carte-segments" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              data-etat={faiteA(i) ? 'franchie' : i === numero - 1 ? 'courante' : 'a-venir'}
              data-ici={i === numero - 1 ? '' : undefined}
            />
          ))}
        </div>
        {moment ? (
          <MomentFort nom={moment.nom} illustration={moment.illustration} priorite="high" />
        ) : null}
        <p className="fx-carte-numero">{numeroTexte}</p>
        <h1 className="fx-carte-titre">{titre}</h1>
        {debut && videoId && onRevoir ? (
          <button
            type="button"
            className="fx-carte-bouton fx-carte-revoir"
            aria-label={COPY['carte.revoir.aria'].replace('{temps}', formaterTemps(debut.temps))}
            onClick={() => onRevoir(videoId, debut.secondes)}
          >
            <IconeRevoir />
            <span>{COPY['carte.revoir']}</span>
            <span className="fx-carte-revoir-temps">{formaterTemps(debut.temps)}</span>
          </button>
        ) : null}
      </header>

      {/* Each block rendered carries its rank (`data-bloc`), marked again at every render of the card. */}
      <div
        className="fx-carte-corps"
        ref={(corps) => {
          marquerBlocs(corps);
          if (corpsRef) corpsRef.current = corps;
        }}
      >
        {noeuds.map(rendre)}
      </div>

      {/* The next card is offered once this one is crossed ; before, the page sends back here (no empty foot). */}
      {suivante && franchie ? (
        <footer className="fx-carte-pied">
          <a className="fx-carte-suivante" href={suivante.href}>
            <span className="fx-carte-suivante-libelle">
              {COPY[suivante.fin ? 'carte.fin' : 'carte.suivante']}
            </span>
            <span className="fx-carte-suivante-titre">{suivante.titre}</span>
            <ChevronRight aria-hidden="true" strokeWidth={2} />
          </a>
        </footer>
      ) : null}
    </article>
  );
}
