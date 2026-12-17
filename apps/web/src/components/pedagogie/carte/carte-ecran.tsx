'use client';

import { useRef, useState } from 'react';

import { deposerProductionAction } from '@/app/(pedagogie)/formation/actions';
import type { CapturesServies } from '@/lib/pedagogie/captures';
import { COPY } from '@/lib/pedagogie/copy';
import type { DerouleEcrit } from '@/lib/pedagogie/deroule';
import type { GesteExercice } from '@/lib/pedagogie/evenements';
import type { MomentDeLaCarte } from '@/lib/pedagogie/illustrations';
import type { Noeud } from '@/lib/pedagogie/lecon/schema';
import { ADRESSE_GESTE } from '@/lib/pedagogie/vue-parcours';

import type { EtatQuestion } from './bloc-question-libre';
import { CarteLecon, titreDeCarte } from './carte-lecon';
import { issueDeLEnvoi } from './envoi';
import { useSuiviLecture } from './suivi-lecture';

/**
 * The production of the card as the server served it (`productionDeLaCarte`): its key, the fingerprint of its
 * statement, and its rank among the nodes (the one block rendered as a field).
 */
export interface QuestionServie {
  readonly questionKey: string;
  readonly enonceVu: string;
  readonly indice: number;
  /** Card 8: the field offers the link of his TradingView chart (`lienDemande`). */
  readonly lien?: boolean;
  /** The token the server signed when it served this card: sent back with his answer, never read here. */
  readonly affichage?: string | undefined;
}

export interface CarteEcranProps {
  readonly numero: number;
  readonly total: number;
  /** The card's key (`carte:` of its front-matter) ; its title is read from copy.ts. */
  readonly cle: string;
  readonly videoId: string | null;
  readonly noeuds: readonly Noeud[];
  /** Which cards of the module he has done, by rank: each segment of the plan line follows its own card (carte-lecon.tsx). */
  readonly faites: readonly boolean[];
  /** The next card's key, or null after the last card (the link goes back to the path). */
  readonly suivante: { readonly cle: string | null; readonly href: string };
  /** Never null: the page refuses a card without exactly one production. */
  readonly question: QuestionServie;
  readonly etatQuestion?: EtatQuestion | undefined;
  /** The card's strong moment, read by the page (`momentDeLaCarte`) ; null on the other cards. */
  readonly moment?: MomentDeLaCarte | null | undefined;
  /** The images of the card's captures, resolved by the page (`lireCaptures`). */
  readonly captures?: CapturesServies | undefined;
  /** Where each passage to see again leads, by the rank of its block (`liensReplay`, built by the page). */
  readonly replays?: Readonly<Record<number, string>> | undefined;
  /**
   * The reading of this card is measured (`suivi-lecture.ts`). The page passes it ; absent or false, the
   * screen sets no observer, no listener, and sends nothing.
   */
  readonly suivi?: boolean | undefined;
}

/** A second try after this long, once: a send lost on its way (the network, a base that answered `unknown`). */
const REPRISE_MS = 2000;

/**
 * Nothing a member does is lost: one gesture of an exercise, sent to his journal. Never awaited by
 * the exercise and never shown: a send that fails changes nothing on the screen. Posted to its own door, never as a
 * server action: Next plays the actions of a page one at a time, so the first candle
 * and the answer of the card waited for this write ; `keepalive` lets the request finish when he leaves the page
 * (« Carte suivante » is a plain link). Tried twice under the SAME event key (the journal keeps one row per key, so a
 * first try that had arrived is not written again): after a request that did not arrive, a server that failed, or a
 * base that answered `unknown`. A refusal the server states (the card is not his, the step is closed) is final. The
 * second try lives in this page: it is lost if he leaves within its two seconds, and after two failures the gesture
 * is lost ; nothing says so, the next one stands alone, whole.
 */
async function envoyerGeste(evenement: Record<string, unknown>): Promise<void> {
  const body = JSON.stringify({ evenement });
  for (let essai = 0; essai < 2; essai++) {
    try {
      const r = await fetch(ADRESSE_GESTE, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (r.status < 500) {
        const dit = r.ok ? ((await r.json()) as { ok?: boolean; error?: string }) : null;
        if (!dit || dit.ok === true || dit.error !== 'unknown') return;
      }
    } catch {
      // The request did not reach the server, or its answer could not be read: tried once more below.
    }
    if (essai === 0) await new Promise((suite) => setTimeout(suite, REPRISE_MS));
  }
}

/**
 * The client half of the route `/formation/<module>/<carte>`. The server page reads, guards and
 * serves ; this half only sends the answer through the existing action (`deposerProductionAction`: the production
 * of the card is its proof, and the action measures the crisis level of every text) and turns its result into the
 * states of the free question, the help included.
 *
 * No `onRevoir`: since a reader takes an instant, the video page `/formation/video/<module>` (its
 * address built by `lienVideo`, its Vimeo address `#t=`), reached from the minute of a correction only. The card screen
 * does not hand it yet, so « Revoir ce passage » is not rendered. Handing it here is another change, with the guard
 * of the drawings in the same commit (the test of the real course in schemas/juger-dessins.test.ts, whose tripwire
 * reads this file): the list of the course says what a member reads in each drawing, and the drawings then show a
 * minute more. */
export function CarteEcran({
  numero,
  total,
  cle,
  videoId,
  noeuds,
  faites,
  suivante,
  question,
  etatQuestion,
  moment,
  captures,
  replays,
  suivi = false,
}: CarteEcranProps) {
  const corps = useRef<HTMLDivElement>(null);
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jeton] = useState(question.affichage);
  const envoyer = async (texte: string, lien?: string, deroule?: DerouleEcrit) =>
    issueDeLEnvoi(
      await deposerProductionAction({
        questionKey: question.questionKey,
        enonceVu: question.enonceVu,
        eventKey: crypto.randomUUID(),
        occurredAt: new Date().toISOString(),
        reponse: texte,
        deroule,
        ...(jeton ? { affichage: jeton } : {}),
        // Sent only filled: the server's guard refuses an empty link.
        ...(question.lien === true && lien ? { lien } : {}),
      }),
    );
  // The key of this card in the journal, `<module>.carte.<carte>`: the module is the head of the question key the
  // server served. The server checks it against the cards it serves this member before writing anything.
  const cleUnite = `${question.questionKey.slice(0, question.questionKey.indexOf('.'))}.carte.${cle}`;
  // The same key for the traces of its reading: one derivation, never a second one that could drift.
  useSuiviLecture(corps, cleUnite, suivi);
  const onGeste = (geste: GesteExercice) => {
    void envoyerGeste({
      kind: 'exercice_joue',
      eventKey: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
      unitKey: cleUnite,
      payload: geste,
    });
  };
  return (
    <CarteLecon
      numero={numero}
      total={total}
      titre={titreDeCarte(cle)}
      videoId={videoId}
      noeuds={noeuds}
      faites={faites}
      suivante={
        suivante.cle === null
          ? { titre: COPY['carte.fin.retour'], href: suivante.href, fin: true }
          : { titre: titreDeCarte(suivante.cle), href: suivante.href }
      }
      production={{
        indice: question.indice,
        cle: question.questionKey,
        lien: question.lien === true,
      }}
      envoyer={envoyer}
      onGeste={onGeste}
      etatQuestion={etatQuestion}
      moment={moment}
      captures={captures}
      replays={replays}
      corpsRef={corps}
    />
  );
}
