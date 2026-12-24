'use client';

import { ChevronRight } from 'lucide-react';
import { type ReactNode, type RefObject, useMemo, useState } from 'react';

import { MomentFort } from '@/components/pedagogie/moment-fort';
import { SceneLecon } from '@/components/pedagogie/scene/scene-lecon';
import type { CapturesServies } from '@/lib/pedagogie/captures';
import { COPY, typographier, type CleCopy } from '@/lib/pedagogie/copy';
import type { MomentDeLaCarte } from '@/lib/pedagogie/illustrations';
import type { Noeud } from '@/lib/pedagogie/lecon/schema';
import { lireScene, type Scene } from '@/lib/pedagogie/scene';
import type { ModuleDeLaCarte } from '@/lib/pedagogie/vue-parcours';

import { BlocAnalogie } from './bloc-analogie';
import { BlocCapture } from './bloc-capture';
import { BlocCitation } from './bloc-citation';
import { BlocGraphique } from './bloc-graphique';
import { BlocQuestionLibre, type EnvoyerReponse, type EtatQuestion } from './bloc-question-libre';
import { BLOCS_DE_ROLE, BlocExerciceCourt } from './bloc-role';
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
  /** A card in scene: where the video says each of its moments, by its rank (`liensMoments`). */
  revoirs?: Readonly<Record<number, { readonly href: string; readonly temps: string }>> | undefined;
  /** `<module>.carte.<card>`: names what the tab keeps of a card in scene. */
  cleUnite?: string | undefined;
  /** A card in scene: the list of its module. */
  leModule?: ModuleDeLaCarte | undefined;
  /** A card in scene: his taps of another day, and those of other cards by `<card>/<moment>`. */
  gestes?: Readonly<Record<string, unknown>> | undefined;
  ailleurs?: Readonly<Record<string, unknown>> | undefined;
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
  /** The card is done, whatever became of its question: a card crossed by the hand may hold no text. */
  faite?: boolean | undefined;
  /** The server has just said it done, after one of his gestures: what it served before is read again. */
  onFaite?: (() => void) | undefined;
  etatQuestion?: EtatQuestion | undefined;
  texteQuestion?: string | undefined;
  /** The body of the card, handed to the screen that measures its reading (`suivi-lecture.ts`). */
  corpsRef?: RefObject<HTMLDivElement | null> | undefined;
  /** After the correction, before the next card: what the owner answered him, or the gesture that asks him. */
  eliott?: ReactNode;
}

const estCorrige = (n: NoeudCarte | undefined): boolean =>
  n?.nature === 'bloc' && n.bloc.type === 'corrige';
const estExemple = (n: NoeudCarte | undefined): boolean =>
  n?.nature === 'bloc' && n.bloc.attributs['etayage'] === 'exemple-travaille';

/** What goes further: folded, so it stands between no two things of the trunk. */
const estPli = (n: NoeudCarte): boolean => n.nature === 'bloc' && n.bloc.type === 'approfondir';
/**
 * It quotes pages by their address: its button says so, never « Lire l'explication » over a list of sources. A fold
 * that opens on its source (the line « Adresse : » right under the first one) is such a list, whatever the ending of the
 * address ; one that explains first and gives its study after stays an explanation.
 */
const citeDesPages = (texte: string): boolean =>
  /\b[\w-]+\.(?:com|be|fr)\/|^[^\n]+\nAdresse\s:/.test(texte);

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

/** The line that answers, at the foot of a card, the question a short exercise asked at its head. */
const RE_REPONSE_DU_DEBUT = /^Réponse à la question du début\s?:/mu;

/** The short exercise whose answer waits at the foot of the card, and the text that holds this answer ; null without both. */
function questionDuDebut(
  noeuds: readonly NoeudCarte[],
): { readonly question: number; readonly reponse: number } | null {
  const question = noeuds.findIndex((n) => n.nature === 'bloc' && n.bloc.type === 'exercice-court');
  const reponse = noeuds.findIndex(
    (n, i) => i > question && n.nature === 'texte' && RE_REPONSE_DU_DEBUT.test(n.texte),
  );
  return question >= 0 && reponse >= 0 ? { question, reponse } : null;
}

/** One sentence: up to a mark followed by a capital. No lookbehind: an older Safari would refuse the whole file. */
const RE_PHRASE = /\S.*?[.?!](?=\s+[A-ZÀ-ÝŒ«]|$)|\S.*$/gu;
/** What he does without the tool the instruction asks for: always the end of it, in the words of the card. */
const RE_CAS =
  /^(?:Pas encore de|Pas de|Sans) (?:compte|replay|graphique|challenge|trade|position)\b/u;
const RE_MONTANT = /^Sans montant/u;
// A statement that already says what to do without a trade is his only instruction: the app adds none under it. Read on
// the whole statement: that sentence is folded apart from the instruction the field shows.
const RE_DIT_SANS_TRADE = /pas encore de trade/iu;

/**
 * The instruction of the production as the screen sets it out: its first sentence apart (71 words in one block were a
 * wall at the very moment he must act), and the way without an account, a replay or a chart taken out, to fold under the
 * question. The words are the card's, all of them, in their order. An instruction written in lines keeps its lines.
 */
export function consigneLue(texte: string): {
  readonly consigne: string;
  readonly cas: { readonly titre: string; readonly texte: string } | null;
} {
  if (texte.includes('\n')) return { consigne: texte, cas: null };
  const phrases = texte.match(RE_PHRASE) ?? [texte];
  const k = phrases.findIndex((p, i) => i > 0 && RE_CAS.test(p));
  const enCas = (p: string, i: number) => k > 0 && i >= k && !RE_MONTANT.test(p);
  const [premiere = '', ...suite] = phrases.filter((p, i) => !enCas(p, i));
  const consigne = suite.length > 0 ? `${premiere}\n${suite.join(' ')}` : premiere;
  const [tete = '', ...reste] = phrases.filter(enCas);
  // « Pas de replay ? Fais ... » is its own title ; « Sans replay, un graphique ... » is cut at its first comma.
  const coupe = tete.endsWith('?') ? null : /^([^,]+), (\S)(.*)$/u.exec(tete);
  const titre = coupe?.[1] ?? tete;
  const corps = [...(coupe ? [`${coupe[2]!.toUpperCase()}${coupe[3]}`] : []), ...reste].join(' ');
  if (corps) return { consigne, cas: { titre, texte: corps } };
  // A title with nothing under it is no fold: the instruction stays whole.
  return { consigne: tete ? texte : consigne, cas: null };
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
  revoirs,
  cleUnite = titre,
  gestes,
  ailleurs,
  leModule,
  moment = null,
  suivante,
  onRevoir,
  onGeste,
  production,
  envoyer,
  faite = false,
  onFaite,
  etatQuestion,
  texteQuestion,
  corpsRef,
  eliott,
}: CarteLeconProps) {
  const ecrite = etatQuestion === 'envoyee' || etatQuestion === 'aide';
  const [franchie, setFranchie] = useState(faite || ecrite);
  const [ajoutee, setAjoutee] = useState(ecrite);
  // His choice on the question the card opens on, kept in the page until its answer ; never sent, never judged.
  const [choix, choisir] = useState<string | null>(null);
  const duDebut = questionDuDebut(noeuds);
  // A card that carries moments is a scene ; every other one stays the page below.
  const scene = useMemo(() => lireScene(noeuds).scene, [noeuds]);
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

  // The answer to the question the card opens on, wherever it is drawn (in its place, or with the reading of a replay):
  // his own choice is said just above it. One element with or without a choice: the mark of its block stays on it.
  const reponseDuDebut = (i: number, lu: string): ReactNode => {
    const ou = lu.search(RE_REPONSE_DU_DEBUT);
    const [avant, reponse] = [lu.slice(0, ou), lu.slice(ou)];
    return (
      <div key={i} className="fx-carte-texte">
        {avant.trim() ? <BlocTexte texte={avant} videoId={videoId} onRevoir={onRevoir} /> : null}
        {choix ? (
          <p className="fx-carte-ton-choix">
            {COPY['carte.exercice.ton-choix'].replace('{choix}', () => typographier(choix))}
          </p>
        ) : null}
        <BlocTexte texte={reponse} videoId={videoId} onRevoir={onRevoir} />
      </div>
    );
  };

  const rendre = (n: NoeudCarte, i: number): ReactNode => {
    if (n.nature === 'texte') {
      // Drawn with its passage, below: it waits for his own answer.
      if (replayDeLaLecture(noeuds, i, production.indice) >= 0) return null;
      if (duDebut?.reponse === i) return reponseDuDebut(i, n.texte);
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
    if (type === 'graphique')
      return (
        <BlocGraphique
          key={i}
          {...propsSchema(idDuDessin(type, attributs), texte, attributs)}
          // After the production, the chart is its answer, like a capture: it waits for his own.
          enAttente={i > production.indice && !franchie}
        />
      );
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
          sansGraphique={attributs['source'] === 'video'}
        />
      );
    if (type === 'question-libre') {
      // One field per card, its production, sent under its own key. The other moments are not rendered on
      // this screen: `pre` belongs to the opening of the module, before the video (`deposerPreQuestionAction`: once
      // the video is seen it predicts nothing) ; `avant` and `apres` to the mirror of the module
      // (`deposerQuestionLibreAction` takes only them).
      if (i !== production.indice) return null;
      const { consigne, cas } = consigneLue(texte);
      const question = (
        <BlocQuestionLibre
          key={i}
          id={production.cle}
          consigne={consigne}
          videoId={videoId}
          onRevoir={onRevoir}
          envoyer={envoyer}
          exemple={noeuds.slice(0, i).some(estExemple) && !RE_DIT_SANS_TRADE.test(texte)}
          lien={production.lien === true}
          ajout={scene?.parLaMain === true}
          onFranchie={() => {
            setAjoutee(true);
            // Crossed by the hand, a sentence closes nothing: the gestures do, and the server says so.
            if (!scene?.parLaMain) setFranchie(true);
          }}
          etatInitial={etatQuestion}
          texteInitial={texteQuestion}
        />
      );
      if (!cas) return question;
      const titreDuCas = typographier(cas.titre);
      // One element for the two: the ranks of the blocks under it stay what they were.
      return (
        <div key={i} className="fx-question-et-cas">
          {question}
          <RepliSchema className="fx-question-cas" ouvrir={titreDuCas} fermer={titreDuCas}>
            <BlocTexte texte={cas.texte} videoId={videoId} onRevoir={onRevoir} />
          </RepliSchema>
        </div>
      );
    }
    // A block with a role of its own (short exercise, trap, list, aside): drawn for it, never as a bare paragraph.
    const Role = Object.hasOwn(BLOCS_DE_ROLE, type)
      ? BLOCS_DE_ROLE[type as keyof typeof BLOCS_DE_ROLE]
      : undefined;
    if (type === 'exercice-court' && duDebut?.question === i)
      return (
        <BlocExerciceCourt
          key={i}
          texte={texte}
          videoId={videoId}
          onRevoir={onRevoir}
          debut={{ choix, choisir }}
        />
      );
    if (Role) return <Role key={i} texte={texte} videoId={videoId} onRevoir={onRevoir} />;
    const lu = <BlocTexte key={i} texte={texte} videoId={videoId} onRevoir={onRevoir} />;
    if (type === 'lien-replay') {
      const href = replays[i];
      const temps = formaterTemps(attributs['debut'] ?? '');
      const suite: ReactNode[] = noeuds.map((x, k) =>
        x.nature === 'texte' && replayDeLaLecture(noeuds, k, production.indice) === i ? (
          duDebut?.reponse === k ? (
            reponseDuDebut(k, x.texte)
          ) : (
            <BlocTexte key={k} texte={x.texte} videoId={videoId} onRevoir={onRevoir} />
          )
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
    if (type !== 'approfondir') return lu;
    const pages = citeDesPages(texte);
    return (
      <RepliSchema
        key={i}
        ouvrir={pages ? COPY['carte.repli.pages'] : undefined}
        fermer={pages ? COPY['carte.repli.pages-fermer'] : undefined}
      >
        {lu}
      </RepliSchema>
    );
  };

  /** The answer that holds, in a card crossed by the hand: served once the card is done. */
  const corrigeDe = (s: Scene): ReactNode => {
    const rangs = s.moments.flatMap((m) =>
      m.phrase ? m.cours.filter((i) => estCorrige(noeuds[i])) : [],
    );
    return rangs.length > 0 ? rangs.map((i) => rendre(noeuds[i]!, i)) : null;
  };
  if (scene)
    return (
      <SceneLecon
        scene={scene}
        noeuds={noeuds}
        numero={numero}
        cle={cleUnite}
        cours={scene.moments.map((m) => {
          const ecrit = m.geste?.type === 'ecrire';
          const rangs = m.phrase ? m.cours.filter((i) => !estCorrige(noeuds[i])) : m.cours;
          return rangs.length > 0 || (ecrit && eliott) ? (
            <>
              {rangs.map((i) => rendre(noeuds[i]!, i))}
              {ecrit ? eliott : null}
            </>
          ) : null;
        })}
        question={
          <>
            {rendre(noeuds[production.indice]!, production.indice)}
            {scene.parLaMain ? eliott : null}
          </>
        }
        corrige={corrigeDe(scene)}
        phraseGardee={ajoutee}
        franchie={franchie}
        onFaite={() => {
          setFranchie(true);
          onFaite?.();
        }}
        suivante={suivante}
        revoirs={revoirs}
        gestes={gestes}
        ailleurs={ailleurs}
        leModule={leModule}
        corpsRef={corpsRef}
        marquer={marquerBlocs}
      />
    );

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

      {eliott}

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
