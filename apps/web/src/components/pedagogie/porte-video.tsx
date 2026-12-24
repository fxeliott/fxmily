'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { declarerVisionnageAction } from '@/app/(pedagogie)/formation/actions';
import { jetonDeQuestionAction } from '@/app/(pedagogie)/formation/jeton-question';
import { useEstPlein, useSignalerPorte } from '@/components/pedagogie/affiche-video';
import {
  bloquerEntree,
  BoutonsCertitude,
  LigneApresCorrection,
  texteApresCorrection,
} from '@/components/pedagogie/certitude';
import { ecrireRetenu, useRetenue } from '@/components/pedagogie/ecran-retenu';
import { useFiletDuContinuer } from '@/components/pedagogie/filet-ecran';
import {
  GraphiqueDeLaQuestion,
  ImageDeLaQuestion,
  imageManque,
} from '@/components/pedagogie/image-question';
import { erreurDe, pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
import { Demande, Mots, useLumiere, useMoment, useSalle } from '@/components/pedagogie/salle-avant';
import { COPY, typographier, type CleCopy } from '@/lib/pedagogie/copy';
import { mesurerChoix, type MesureChoix } from '@/lib/pedagogie/deroule-mesure';
import { recitEtDemande, titreEtReste } from '@/lib/pedagogie/enonce-en-salle';
import type { Certitude } from '@/lib/pedagogie/etats';
import type { GraphiqueServi } from '@/lib/pedagogie/graphique';
import type { ImageServie } from '@/lib/pedagogie/images-questions';
import { ordreMontre, type Melange } from '@/lib/pedagogie/melange-options';
import { minutage } from '@/lib/pedagogie/minutage';

export { minutage };

/** One served question, the fields of the projection (`questionsDeVisionnage`): never an answer, never an explanation. */
export type QuestionDeLaPorte = {
  readonly id: string;
  readonly enonce: string;
  /** In the order of the bank: the rank of an option here is the one the answer sends back. */
  readonly options: readonly string[];
  /** The seed of the order they are drawn in (melange-options.ts) ; none, the order of the bank. */
  readonly melange?: Melange | undefined;
  /**
   * The token the server signed when it served this question, sent back as is by the review screen
   * (revision.tsx). The gate of a video never sends it: it asks for its own when the question shows.
   */
  readonly affichage?: string | undefined;
  /** The capture drawn above the statement ; none, no image. */
  readonly image?: ImageServie | undefined;
  /** With its image only: the statement stands without it, its answer never waits for it. */
  readonly imageFacultative?: boolean | undefined;
  /** The chart drawn above the statement ; none, no chart. */
  readonly graphique?: GraphiqueServi | undefined;
};

type Envoi = {
  readonly declaration: {
    readonly kind: 'video_declaree_vue';
    readonly eventKey: string;
    readonly occurredAt: string;
    readonly unitKey: string;
    readonly payload: Record<string, never>;
  };
  readonly completion: {
    readonly kind: 'unite_completee';
    readonly eventKey: string;
    readonly occurredAt: string;
    readonly unitKey: string;
    readonly payload: Record<string, never>;
  };
  readonly question: {
    readonly attemptKey: string;
    readonly seriesId: string;
    readonly itemId: string;
    readonly choix: number;
    readonly certitude?: Certitude;
  };
};

type Issue =
  | { readonly type: 'aucune' }
  | { readonly type: 'choix-vide' }
  | {
      readonly type: 'erreur';
      readonly cle: CleCopy;
      readonly perime?: boolean;
      /** The answer that was sent and lost ; none, nothing had left (its image missing). */
      readonly envoi?: Envoi['question'];
    }
  | {
      readonly type: 'a-revoir';
      readonly debutMs: number | null;
      readonly certitude: Certitude | undefined;
    }
  | {
      readonly type: 'validee';
      readonly etapeFaite: boolean;
      readonly certitude: Certitude | undefined;
      readonly compte: boolean;
    };

/**
 * « À revoir dans la vidéo, à 12:38. », the minute of an anchor. With the address of its video page (the
 * server's `lienVideo`), the sentence itself is the link, its words unchanged: its name already says where it leads.
 * Without one (a satellite, an archive, a module not published), the text alone. Nothing starts by itself: he touches.
 */
export function MinuteARevoir({
  debutMs,
  video = null,
}: {
  debutMs: number;
  video?: string | null;
}) {
  const texte = COPY['carte.test.revoir-a'].replace('{temps}', () => minutage(debutMs));
  // Its own class, or the base styles draw it as plain text and nothing says it can be touched.
  return video ? (
    <Link className="fx-lien-minute" href={video}>
      {texte}
    </Link>
  ) : (
    <>{texte}</>
  );
}

/**
 * The gate of the video step (the declared viewing validated by a notion question answered right):
 * « J'ai déjà vu cette vidéo » shows ONE question of the bank anchored in this video, its options as radio choices,
 * then `declarerVisionnageAction` judges it on the stored bank. Its answer is a gate (`PorteVisionnage`): validated, or
 * « à revoir » with the minute to watch again, never the right option nor an explanation ; after a wrong
 * answer the next question of the bank is asked (one at a time), with new keys. A retry after a failed send resends the
 * same keys (the server keeps one row). An empty bank names the state (`visionnage.indisponible`), never a form that
 * could only fail. The keys of the video and of the step come from the server, never built here.
 * The page renders the gate in an `EcranRetenu`. Held before its write, it stays mounted when the
 * revalidated page no longer serves it (the step done): its message takes the focus, and « Continuer » releases it and
 * refreshes, the screen never moves by itself. One part of a two-video step validated (module 5), the page serves the
 * gate of the next video in these same props: « Continuer » brings back the declaration, for that video.
 * In the module's page the declaration opens the room (salle-avant.tsx), where the same form shows one thing at a time: the
 * question, then how sure he is, under his hand ; missed, the minute first, then the next question when he asks for it.
 * Its state, its keys and its writes stay here, whatever the room shows. Alone, the whole form stands in its page.
 */
export function PorteVideo({
  cleVideo,
  cleEtape,
  questions,
  revisionsActives = false,
}: {
  cleVideo: string;
  cleEtape: string;
  questions: readonly QuestionDeLaPorte[];
  /** His reviews active: a right guess is told it comes back ; unknown or stopped, no promise. */
  revisionsActives?: boolean;
}) {
  const router = useRouter();
  const retenue = useRetenue();
  const filet = useFiletDuContinuer();
  const base = useId();
  const salle = useSalle();
  const [ouverteIci, setOuverteIci] = useState(false);
  const ouverte = salle ? salle.vue === 'porte' : ouverteIci;
  /** What the room shows of the form. In its page the form shows whole, and this stays « question ». */
  const [temps, setTemps] = useState<Temps>('question');
  /** His choice did not come from his hand (the keyboard walks over the answers, a screen reader ticks one): « Continuer » waits. */
  const [auClavier, setAuClavier] = useState(false);
  const [rang, setRang] = useState(0);
  // The answers kept for each question, as served when the gate opened, then counted here: a page read again (each action
  // does it) never moves the options on screen, and a question missed then asked again is drawn anew.
  const [essais, setEssais] = useState<Readonly<Record<string, number>>>({});
  // With the question it answers: the list read again may be shorter, and another question then takes this place.
  const [coche, setCoche] = useState<{ readonly itemId: string; readonly rang: number } | null>(
    null,
  );
  const [issue, setIssue] = useState<Issue>({ type: 'aucune' });
  // The gate opens, by any road (its button, the room, the end of the video): the counts of the answers as served now.
  const [etaitOuverte, setEtaitOuverte] = useState(false);
  if (ouverte !== etaitOuverte) {
    setEtaitOuverte(ouverte);
    if (ouverte) {
      setEssais((x) =>
        Object.fromEntries(
          questions.map((q) => [q.id, Math.max(q.melange?.essai ?? 0, x[q.id] ?? 0)]),
        ),
      );
      // Missed while the room was closed (the cross during the send), or closed on it: its minute is still the first thing said.
      setTemps(salle && issue.type === 'a-revoir' ? 'faux' : 'question');
    }
  }
  const [envoi, setEnvoi] = useState(false);
  const enCours = useRef<Envoi | null>(null);
  const occupe = useRef(false);
  const touchee = useRef<Certitude | undefined>(undefined);
  const cible = useRef<HTMLParagraphElement>(null);
  const declarer = useRef<HTMLButtonElement>(null);
  const indisponible = useRef<HTMLParagraphElement>(null);
  const partieSuivante = useRef(false);
  const formulaire = useRef<HTMLFormElement>(null);
  const parLaMain = useRef(false);
  // The touched control is gone (the declaration, then the form once validated): the focus goes to what replaced it,
  // never to the body (WCAG 2.4.3).
  const validee = issue.type === 'validee';
  useEffect(() => {
    if (ouverte) cible.current?.focus();
  }, [ouverte, validee, rang]);
  // The gate tells the module's player what it shows (closed again
  // after one part of two, or gone, it gives the place back), and each of its buttons is filled only when `boutonPlein`
  // names it. Alone (its own tests), its « Continuer » and « Valider » are filled, its declaration discreet.
  useSignalerPorte(
    validee
      ? 'validee'
      : questions.length === 0
        ? 'indisponible'
        : ouverte
          ? 'ouverte'
          : 'declaration',
    cleVideo,
  );
  const continuerPlein = useEstPlein('continuer:porte', true);
  const validerPlein = useEstPlein('valider', true);
  const declarationPleine = useEstPlein('declaration', false);
  // « Continuer » after one part left with the message ; the declaration of the next video (or its
  // named state, its bank empty) takes the focus.
  useEffect(() => {
    if (ouverte || !partieSuivante.current) return;
    partieSuivante.current = false;
    (declarer.current ?? indisponible.current)?.focus();
  }, [ouverte]);
  // The déroulé of the question on screen (deroule-mesure.ts): a new one for each question shown, from its display ;
  // a resend of the same question keeps it, its tries counted.
  const questionVue =
    ouverte && !validee && temps !== 'faux' && questions.length > 0
      ? `${rang}:${questions[rang % questions.length]!.id}`
      : null;
  const mesure = useRef<MesureChoix | null>(null);
  useEffect(() => {
    mesure.current = questionVue === null ? null : mesurerChoix();
    // Hidden at its display (the next question of a missed answer, shown while he is away): its hidden time counts
    // from the display, and one exit.
    if (document.visibilityState === 'hidden') mesure.current?.visibilite(true);
  }, [questionVue]);
  useEffect(() => {
    const surVisibilite = () => mesure.current?.visibilite(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', surVisibilite);
    return () => document.removeEventListener('visibilitychange', surVisibilite);
  }, []);
  // The display token of the question on screen, signed by the server when the
  // question SHOWS (after the declaration, and for each next question), never with the page, rendered before the video.
  // A new question drops the token of the last one. Failed, or not back yet: no token, the answer goes without it and
  // is kept without an hour, never refused. A resend of the same question keeps its token. A question gone before its
  // request leaves (replaced, or the gate unmounted, in the same tick) asks for none.
  const jeton = useRef<string | null>(null);
  const itemVu = questions.length > 0 ? questions[rang % questions.length]!.id : null;
  useEffect(() => {
    jeton.current = null;
    if (questionVue === null || itemVu === null) return;
    let vivante = true;
    Promise.resolve()
      .then(() => (vivante ? jetonDeQuestionAction({ itemId: itemVu }) : null))
      .then((valeur) => {
        if (vivante && typeof valeur === 'string') jeton.current = valeur;
      })
      .catch(() => undefined);
    return () => {
      vivante = false;
    };
  }, [questionVue, itemVu]);

  // The page stops serving the gate (its step done, « Continuer » pressed): the room gives the page back.
  const rendreLaPage = useRef<() => void>(() => undefined);
  useEffect(() => {
    rendreLaPage.current = () => salle?.aller(null, { depuis: 'porte' });
  });
  useEffect(() => () => rendreLaPage.current(), []);
  const ratee = issue.type === 'a-revoir' ? issue.debutMs : null;
  useMoment(
    !ouverte || questions.length === 0
      ? null
      : issue.type === 'validee'
        ? issue.etapeFaite
          ? 'juste'
          : 'partie'
        : temps,
    temps === 'faux' && ratee !== null && salle
      ? { part: salle.partDe(cleVideo, ratee / 1000), minute: minutage(ratee) }
      : {},
  );
  useLumiere(ouverte && temps === 'sure' && !validee, formulaire);
  /** The screen of the moment: in the room while it shows the gate, in its page otherwise. */
  const presenter = (cle: string, ecran: ReactNode, page: ReactNode = ecran) =>
    salle?.vue !== 'porte'
      ? page
      : salle.corps
        ? createPortal(<Mots cle={cle}>{ecran}</Mots>, salle.corps)
        : null;

  if (issue.type === 'validee') {
    const etapeFaite = issue.etapeFaite;
    const continuer = (bouton: HTMLButtonElement) => {
      if (etapeFaite) {
        retenue?.relacher();
        router.refresh();
        // Still offered after the wait: one reload (filet-ecran.ts). One part of two reads no page: no net.
        filet(bouton);
        return;
      }
      partieSuivante.current = true;
      setIssue({ type: 'aucune' });
      setRang(0);
      setCoche(null);
      setOuverteIci(false);
      salle?.aller('video', { depuis: 'porte' });
    };
    const message = COPY[etapeFaite ? 'visionnage.reussie' : 'visionnage.partie-validee'];
    const suite = (
      <LigneApresCorrection
        reussie
        certitude={issue.certitude}
        compte={issue.compte}
        revisionsActives={revisionsActives}
      />
    );
    return presenter(
      'validee',
      <div className="fx-scene-dits">
        <div className="fx-scene-tete">
          <h2 className="fx-scene-titre" data-titre="" role="status">
            {message}
          </h2>
        </div>
        <div className="fx-scene-suite">
          {suite}
          <div className="fx-scene-actions">
            <button
              type="button"
              className="fx-scene-principal"
              onClick={(e) => continuer(e.currentTarget)}
            >
              {COPY['etape.continuer']}
            </button>
          </div>
        </div>
      </div>,
      <div className="fx-porte">
        <p ref={cible} tabIndex={-1} role="status" className="fx-porte-validee">
          {message}
        </p>
        {suite}
        <button
          type="button"
          className={continuerPlein ? 'fx-btn' : 'fx-btn fx-btn-calme'}
          onClick={(e) => continuer(e.currentTarget)}
        >
          {COPY['etape.continuer']}
        </button>
      </div>,
    );
  }
  if (questions.length === 0)
    return (
      <p ref={indisponible} tabIndex={-1} className="fx-porte-indisponible">
        {COPY['visionnage.indisponible']}
      </p>
    );
  if (!ouverte)
    return (
      <button
        ref={declarer}
        type="button"
        className={declarationPleine ? 'fx-btn' : 'fx-btn fx-btn-calme'}
        onClick={() => {
          if (salle) salle.aller('porte');
          else setOuverteIci(true);
        }}
      >
        {COPY['visionnage.declarer']}
      </button>
    );
  const question = questions[rang % questions.length]!;
  const choix = coche?.itemId === question.id ? coche.rang : null;
  const ordre = ordreMontre(
    question.options,
    question.melange && {
      graine: question.melange.graine,
      essai: essais[question.id] ?? question.melange.essai,
    },
  );

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    // The button that sent the form names the certitude (one touch) ; read once, whatever follows.
    const certitude = touchee.current;
    touchee.current = undefined;
    if (occupe.current) return;
    if (choix === null) {
      setIssue({ type: 'choix-vide' });
      return;
    }
    if (imageManque(e.currentTarget)) {
      // In the room, back under his eyes with the button that asks for it again: hidden, nothing says what is missing.
      setTemps('question');
      setIssue({ type: 'erreur', cle: 'seance.erreur' });
      return;
    }
    occupe.current = true;
    setEnvoi(true);
    const garde = enCours.current;
    // A resend after a lost send keeps its keys when the option is the same, even sent by another button: the server
    // may have kept the first row (it keeps the first), so the first certitude is sent again, and its line is shown.
    const envoye: Envoi =
      garde && garde.question.itemId === question.id && garde.question.choix === choix
        ? garde
        : nouvelEnvoi(cleVideo, cleEtape, question.id, choix, certitude);
    enCours.current = envoye;
    // Held before the write: its new tree comes back with it, and may no longer serve this gate.
    // The déroulé rides with the question, never in the kept keys: a resend carries the same keys and its own count.
    mesure.current?.envoi();
    const deroule = mesure.current?.figer();
    // The token of the question on screen only: none back yet, or failed, the answer goes without it.
    const affichage = jeton.current ?? undefined;
    let perte: unknown;
    const r = await ecrireRetenu(retenue, () =>
      declarerVisionnageAction({
        ...envoye,
        question: {
          ...envoye.question,
          ...(deroule ? { deroule } : {}),
          ...(affichage ? { affichage } : {}),
        },
      }),
    ).catch((err: unknown) => {
      perte = err;
      return null;
    });
    occupe.current = false;
    setEnvoi(false);
    if (!r?.ok || !r.porte) {
      // Refused or lost, nothing is held ; the boundary shows what the server sends.
      retenue?.relacher();
      setIssue({
        type: 'erreur',
        cle: erreurDe(r, perte),
        perime: pagePerimee(perte),
        envoi: envoye.question,
      });
      return;
    }
    enCours.current = null;
    if (r.porte.reussie) {
      // The step done, held until « Continuer » ; one part only, the page still serves a gate: released.
      if (r.etapeFaite !== true) retenue?.relacher();
      setIssue({
        type: 'validee',
        etapeFaite: r.etapeFaite === true,
        certitude: envoye.question.certitude,
        compte: question.options.length !== 2,
      });
      return;
    }
    retenue?.relacher();
    setIssue({
      type: 'a-revoir',
      debutMs: r.porte.ancre?.debutMs ?? null,
      certitude: envoye.question.certitude,
    });
    setCoche(null);
    if (salle) setTemps('faux');
    setEssais((x) => ({
      ...x,
      [question.id]: (x[question.id] ?? question.melange?.essai ?? 0) + 1,
    }));
    setRang((x) => x + 1);
  };

  if (salle && temps === 'faux' && issue.type === 'a-revoir') {
    const { debutMs, certitude } = issue;
    const { titre, reste } = titreEtReste(COPY['visionnage.a-revoir']);
    const apres = texteApresCorrection(false, certitude, revisionsActives, false);
    const reprendre = () => {
      setTemps('question');
      setIssue({ type: 'aucune' });
    };
    return presenter(
      `faux-${rang}`,
      <div className="fx-scene-dits">
        <div className="fx-scene-tete">
          <h2 className="fx-scene-titre" data-titre="">
            {titre}
          </h2>
          <p className="fx-scene-dit">{reste}</p>
          {apres ? <p className="fx-scene-dit">{apres}</p> : null}
        </div>
        <div className="fx-scene-suite">
          <div className="fx-scene-actions fx-av-pile">
            {debutMs === null ? null : (
              <button
                type="button"
                className="fx-scene-principal"
                onClick={() => {
                  reprendre();
                  salle.revoir(cleVideo, Math.floor(debutMs / 1000));
                }}
              >
                {/* A button, no more a sentence: its words, without their full stop. */}
                {COPY['carte.test.revoir-a']
                  .replace('{temps}', () => minutage(debutMs))
                  .replace(/\.$/, '')}
              </button>
            )}
            <button
              type="button"
              className={debutMs === null ? 'fx-scene-principal' : 'fx-av-second'}
              onClick={reprendre}
            >
              {COPY['carte.question.reessayer']}
            </button>
          </div>
        </div>
      </div>,
    );
  }
  const enSalle = salle !== null;
  const sure = enSalle && temps === 'sure';
  const { recit, demande } = recitEtDemande(question.enonce);
  const avancer = () => {
    if (choix !== null) setTemps('sure');
  };
  /** What was lost is the answer on screen: only then does « Réessayer » send, for it says nothing of how sure he is. */
  const perdu =
    issue.type === 'erreur' &&
    !issue.perime &&
    issue.envoi?.itemId === question.id &&
    issue.envoi.choix === choix;

  const message =
    issue.type === 'choix-vide'
      ? COPY['carte.erreur.choix-vide']
      : issue.type === 'erreur'
        ? COPY[issue.cle]
        : issue.type === 'a-revoir'
          ? [
              COPY['visionnage.a-revoir'],
              issue.debutMs === null
                ? ''
                : COPY['carte.test.revoir-a'].replace('{temps}', () => minutage(issue.debutMs!)),
              // A wrong answer is promised nothing: whether its question counts changes nothing here.
              texteApresCorrection(false, issue.certitude, revisionsActives, false),
            ]
              .filter(Boolean)
              .join(' ')
          : envoi
            ? COPY['carte.question.envoi']
            : '';

  return presenter(
    `${temps}-${rang}`,
    <form ref={formulaire} className="fx-porte" onSubmit={valider} noValidate data-temps={temps}>
      {/* Hidden while he says how sure he is, never taken away: his answer and its image stay in the form. */}
      <fieldset className="fx-porte-question" hidden={sure} key={rang}>
        <legend className="fx-question-libelle">{COPY['visionnage.question.legende']}</legend>
        <div className="fx-scene-tete">
          <ImageDeLaQuestion image={question.image} requise={!question.imageFacultative} />
          <GraphiqueDeLaQuestion graphique={question.graphique} />
          <p
            ref={cible}
            tabIndex={-1}
            className="fx-porte-enonce"
            data-titre={sure ? undefined : ''}
          >
            {enSalle ? (
              <>
                {recit ? <span className="fx-av-recit">{typographier(recit)}</span> : null}
                <strong className="fx-av-demande">
                  <Demande texte={demande} />
                </strong>
              </>
            ) : (
              question.enonce
            )}
          </p>
        </div>
        <div className="fx-scene-suite">
          <div className="fx-porte-options" data-pris={choix === null ? undefined : ''}>
            {/* `i` is the rank in the bank, the one sent: only the drawing order changes. */}
            {ordre.map((i) => (
              <label
                key={`${question.id}-${i}`}
                className="fx-porte-option"
                onClick={(e) => {
                  // His hand on an answer: it is taken, the next screen follows. The keyboard's own click has no count.
                  if (!enSalle || e.detail === 0) return;
                  parLaMain.current = true;
                  setAuClavier(false);
                  salle.apres(PRISE_MS, () => {
                    parLaMain.current = false;
                    setTemps('sure');
                  });
                }}
              >
                <input
                  type="radio"
                  name={`${base}-choix`}
                  value={i}
                  checked={choix === i}
                  onKeyDown={(e) => {
                    bloquerEntree(e);
                    if (enSalle && e.key === 'Enter') avancer();
                  }}
                  onChange={() => {
                    if (!parLaMain.current) setAuClavier(true);
                    mesure.current?.choix(i);
                    setCoche({ itemId: question.id, rang: i });
                    // What was said of another answer goes with it ; a page out of date stays one.
                    if (issue.type === 'choix-vide' || (issue.type === 'erreur' && !issue.perime))
                      setIssue({ type: 'aucune' });
                  }}
                />
                <span>{enSalle ? typographier(question.options[i]!) : question.options[i]}</span>
              </label>
            ))}
          </div>
          {enSalle ? (
            <div className="fx-scene-actions fx-av-seul">
              {auClavier && choix !== null ? (
                <button type="button" className="fx-scene-principal" onClick={avancer}>
                  {COPY['etape.continuer']}
                </button>
              ) : null}
              <button
                type="button"
                className="fx-scene-plus"
                onClick={() => salle.revoir(cleVideo)}
              >
                {COPY['lecteur.revoir']}
              </button>
            </div>
          ) : null}
        </div>
      </fieldset>
      {sure && choix !== null ? (
        <div className="fx-av-rappel" data-entre="">
          <button
            type="button"
            className="fx-scene-avant"
            aria-label={COPY['scene.revenir'].replace('{titre}', () => demande)}
            onClick={() => setTemps('question')}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M12.5 3.5L6 10l6.5 6.5" />
            </svg>
          </button>
          <p>
            <span>{typographier(demande)}</span>{' '}
            <strong>{typographier(question.options[choix]!)}</strong>
          </p>
        </div>
      ) : null}
      {issue.type === 'erreur' && issue.perime ? (
        <RechargerLaPage />
      ) : enSalle && !sure ? null : (
        <BoutonsCertitude
          choisi={choix !== null}
          envoi={envoi}
          plein={validerPlein}
          onTouche={(c) => {
            touchee.current = c;
          }}
        />
      )}
      <div className="fx-question-pied">
        {sure && !envoi && !message ? (
          <p className="fx-scene-dit">{COPY['avant.lumiere']}</p>
        ) : null}
        <p className="fx-question-etat" role="status">
          {message}
        </p>
        {/* The same answer: `valider` sends the lost keys again, the first certitude with them. */}
        {sure && perdu ? (
          <button type="submit" className="fx-scene-principal">
            {COPY['carte.question.reessayer']}
          </button>
        ) : null}
      </div>
    </form>,
  );
}

/** What the room shows of the gate, one at a time: the question, how sure he is, the minute of a missed answer. */
type Temps = 'question' | 'sure' | 'faux';
/** The answer he took stays under his eyes this long. */
const PRISE_MS = 340;

/** A new attempt: its own keys, the client clock (untrusted, never the server time). */
function nouvelEnvoi(
  cleVideo: string,
  cleEtape: string,
  itemId: string,
  choix: number,
  certitude: Certitude | undefined,
): Envoi {
  const occurredAt = new Date().toISOString();
  return {
    declaration: {
      kind: 'video_declaree_vue',
      eventKey: crypto.randomUUID(),
      occurredAt,
      unitKey: cleVideo,
      payload: {},
    },
    completion: {
      kind: 'unite_completee',
      eventKey: crypto.randomUUID(),
      occurredAt,
      unitKey: cleEtape,
      payload: {},
    },
    question: {
      attemptKey: crypto.randomUUID(),
      seriesId: crypto.randomUUID(),
      itemId,
      choix,
      ...(certitude ? { certitude } : {}),
    },
  };
}
