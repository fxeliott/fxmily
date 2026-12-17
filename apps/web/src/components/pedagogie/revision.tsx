'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import {
  tenterRevisionAction,
  type ResultatRevision,
} from '@/app/(pedagogie)/formation/revoir/actions';
import {
  bloquerEntree,
  BoutonsCertitude,
  LigneApresCorrection,
  RaisonDeLErreur,
} from '@/components/pedagogie/certitude';
import { EnonceDeLaQuestion, imageManque } from '@/components/pedagogie/image-question';
import {
  erreurDe,
  MinuteARevoir,
  type QuestionDeLaPorte,
} from '@/components/pedagogie/porte-video';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { mesurerChoix, type MesureChoix } from '@/lib/pedagogie/deroule-mesure';
import type { Certitude } from '@/lib/pedagogie/etats';
import type { Correction } from '@/lib/pedagogie/fin-du-module';
import { ordreMontre } from '@/lib/pedagogie/melange-options';

/**
 * One review question, asked like the gate of the video (`porte-video.tsx`): its « why now » line, the
 * question and its options as radio choices, then `tenterRevisionAction`. After the answer, its correction (the right
 * option, the explanation, the minute to watch again), then « Continuer »: the page is read again, and serves the
 * next question due or goes back to the formation. A retry after a lost send resends the same key (one row kept).
 * The form waits for the hydration (`EnvoiGarde`) and is a POST all the same: sent by the browser alone, nothing leaves.
 */
/** What was sent for the question on screen: its key, its option, its certitude ; kept for a resend and the correction. */
type Envoye = {
  readonly attemptKey: string;
  readonly choix: number;
  readonly certitude: Certitude | undefined;
};

export function Revision({
  question,
  pourquoi,
}: {
  question: QuestionDeLaPorte;
  pourquoi: string;
}) {
  const router = useRouter();
  const base = useId();
  const [choix, setChoix] = useState<number | null>(null);
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jeton] = useState(question.affichage);
  // Frozen like the token: a page read again never moves the options on screen.
  const [melange] = useState(question.melange);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<CleCopy | null>(null);
  const [correction, setCorrection] = useState<Correction | null>(null);
  const [envoyee, setEnvoyee] = useState<Envoye | null>(null);
  const enCours = useRef<Envoye | null>(null);
  const occupe = useRef(false);
  const touchee = useRef<Certitude | undefined>(undefined);
  const cible = useRef<HTMLParagraphElement>(null);
  // The déroulé of the question on screen (deroule-mesure.ts), born at its display ; hidden at its display, it counts.
  const mesure = useRef<MesureChoix | null>(null);
  useEffect(() => {
    mesure.current = mesurerChoix();
    if (document.visibilityState === 'hidden') mesure.current.visibilite(true);
    const surVisibilite = () => mesure.current?.visibilite(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', surVisibilite);
    return () => document.removeEventListener('visibilitychange', surVisibilite);
  }, []);
  // The form is gone once corrected: the focus goes to what replaced it, never to the body (WCAG 2.4.3).
  useEffect(() => {
    if (correction) cible.current?.focus();
  }, [correction]);

  if (correction)
    return (
      <div className="fx-porte">
        <p ref={cible} tabIndex={-1} role="status" className="fx-porte-validee">
          {correction.reussie ? COPY['carte.test.juste'] : COPY['carte.test.a-revoir']}
        </p>
        <p className="fx-porte-reponse">
          {COPY['carte.test.bonne-reponse']} {correction.reponse}
        </p>
        {correction.explication ? <p>{correction.explication}</p> : null}
        {/* The minute leads to the video at that minute when the server found its page (`video`). */}
        {correction.ancre ? (
          <p>
            <MinuteARevoir debutMs={correction.ancre.debutMs} video={correction.video ?? null} />
          </p>
        ) : null}
        {/* The review page exists only while his reviews are active: a right guess is told it comes back. */}
        <LigneApresCorrection
          reussie={correction.reussie}
          certitude={envoyee?.certitude}
          compte={question.options.length !== 2}
          revisionsActives
        />
        {!correction.reussie && envoyee ? (
          <RaisonDeLErreur attemptKey={envoyee.attemptKey} carte={correction.carte ?? null} />
        ) : null}
        <button type="button" className="fx-btn" onClick={() => router.refresh()}>
          {COPY['etape.continuer']}
        </button>
      </div>
    );

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    // The button that sent the form names the certitude (one touch) ; read once, whatever follows.
    const certitude = touchee.current;
    touchee.current = undefined;
    if (occupe.current) return;
    if (choix === null) {
      setErreur('carte.erreur.choix-vide');
      return;
    }
    if (imageManque(e.currentTarget)) {
      setErreur('seance.erreur');
      return;
    }
    occupe.current = true;
    setEnvoi(true);
    setErreur(null);
    const garde = enCours.current;
    // A resend after a lost send keeps its key when the option is the same, even sent by another button: the server
    // may have kept the first row (it keeps the first), so the first certitude is sent again, and its line is shown.
    const envoye: Envoye =
      garde && garde.choix === choix
        ? garde
        : { attemptKey: crypto.randomUUID(), choix, certitude };
    enCours.current = envoye;
    mesure.current?.envoi();
    const deroule = mesure.current?.figer();
    const r: ResultatRevision | null = await tenterRevisionAction({
      attemptKey: envoye.attemptKey,
      itemId: question.id,
      choix: envoye.choix,
      ...(envoye.certitude ? { certitude: envoye.certitude } : {}),
      ...(deroule ? { deroule } : {}),
      ...(jeton ? { affichage: jeton } : {}),
    }).catch(() => null);
    occupe.current = false;
    setEnvoi(false);
    if (!r?.ok) {
      // Refused, a new key next time ; lost (`unknown`), the same key: the server may have kept the row.
      if (r && r.error !== 'unknown') enCours.current = null;
      setErreur(erreurDe(r));
      return;
    }
    enCours.current = null;
    setEnvoyee(envoye);
    setCorrection(r.correction);
  };

  return (
    <form className="fx-porte" method="post" data-fx-garde="" onSubmit={valider} noValidate>
      <p className="fx-revoir-pourquoi">{pourquoi}</p>
      <fieldset
        className="fx-porte-question"
        aria-labelledby={question.image ? `${base}-enonce` : undefined}
      >
        <EnonceDeLaQuestion
          id={`${base}-enonce`}
          enonce={question.enonce}
          image={question.image}
          facultative={question.imageFacultative}
        />
        <div className="fx-porte-options">
          {/* `i` is the rank in the bank, the one sent: only the drawing order changes. */}
          {ordreMontre(question.options, melange).map((i) => (
            <label key={`${question.id}-${i}`} className="fx-porte-option">
              <input
                type="radio"
                name={`${base}-choix`}
                value={i}
                checked={choix === i}
                onKeyDown={bloquerEntree}
                aria-disabled={envoi || undefined}
                onChange={() => {
                  if (envoi) return;
                  mesure.current?.choix(i);
                  setChoix(i);
                  setErreur(null);
                }}
              />
              <span>{question.options[i]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <BoutonsCertitude
        choisi={choix !== null}
        envoi={envoi}
        garde
        onTouche={(c) => {
          touchee.current = c;
        }}
      />
      <div className="fx-question-pied">
        <p className="fx-question-etat" role="status">
          {erreur ? COPY[erreur] : envoi ? COPY['carte.question.envoi'] : ''}
        </p>
      </div>
    </form>
  );
}
