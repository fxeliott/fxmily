'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { jetonDeRevisionAction } from '@/app/(pedagogie)/formation/jeton-question';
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
import {
  CorrectionDeQuestion,
  LieuxSurLaScene,
} from '@/components/pedagogie/correction-de-question';
import {
  OptionDeLaQuestion,
  PiedDeLaQuestion,
  useCordesDeLaQuestion,
} from '@/components/pedagogie/question-en-salle';
import { reponsesDe, Salle, useRegie, useTendre } from '@/components/pedagogie/salle-de-question';
import { effleurer, mettreLeRappel } from '@/components/pedagogie/scene/mise-en-scene';
import { SuiviEcran } from '@/components/pedagogie/suivi-ecran';
import {
  EnonceDeLaQuestion,
  GraphiqueDeLaQuestion,
  ImageDeLaQuestion,
  imageManque,
} from '@/components/pedagogie/image-question';
import { erreurDe, pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
import { MinuteARevoir, type QuestionDeLaPorte } from '@/components/pedagogie/porte-video';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { mesurerChoix, type MesureChoix } from '@/lib/pedagogie/deroule-mesure';
import type { Certitude } from '@/lib/pedagogie/etats';
import type { Correction, CorrectionVue } from '@/lib/pedagogie/fin-du-module';
import { ordreMontre } from '@/lib/pedagogie/melange-options';

/**
 * One review question, asked like the gate of the video (`porte-video.tsx`): its « why now » line, the
 * question and its options as radio choices, then `tenterRevisionAction`. After the answer, its correction (its chart or
 * its image again, the right option, the explanation, the minute to watch again), then « Continuer »: the page is read
 * again, and serves the next question due or goes back to the formation. A retry after a lost send resends the same key
 * (one row kept).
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
  suivi,
  seule = false,
  ouverte = true,
  onRendue,
}: {
  question: QuestionDeLaPorte;
  pourquoi: string;
  /** The question of a return: the way back sits under it, the one filled button, so no « Continuer » and calm sends. */
  seule?: boolean;
  /** Its sheet is open: closed, the question is mounted and not shown, so nothing is measured and no hour is asked. */
  ouverte?: boolean;
  /** His answer is kept, its correction shown. */
  onRendue?: () => void;
  /** The key of the traces of this screen, for a member who accepted to be followed here ; without it, nothing is. */
  suivi?: string | undefined;
}) {
  const router = useRouter();
  const base = useId();
  const [choix, setChoix] = useState<number | null>(null);
  // The token of its display, asked once, when it shows (below): a page read again never dates it anew.
  const jeton = useRef<string | undefined>(undefined);
  // Frozen like the token: a page read again never moves the options on screen.
  const [melange] = useState(question.melange);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<CleCopy | null>(null);
  const [perime, setPerime] = useState(false);
  const [correction, setCorrection] = useState<Correction | null>(null);
  const [envoyee, setEnvoyee] = useState<Envoye | null>(null);
  const enCours = useRef<Envoye | null>(null);
  const occupe = useRef(false);
  const touchee = useRef<Certitude | undefined>(undefined);
  const cible = useRef<HTMLParagraphElement>(null);
  // In the room: why it comes back, then the question, then how sure he is. Inside another page, all at once.
  const [etape, setEtape] = useState<'pourquoi' | 'choix' | 'certitude'>(
    seule ? 'choix' : 'pourquoi',
  );
  const posee = ouverte && etape !== 'pourquoi';
  const ordre = ordreMontre(question.options, melange);
  // The déroulé of the question on screen (deroule-mesure.ts), born at its display ; hidden at its display, it counts.
  // Its sheet closed again hides it as a page does.
  const mesure = useRef<MesureChoix | null>(null);
  useEffect(() => {
    if (!posee) {
      mesure.current?.visibilite(true);
      return undefined;
    }
    mesure.current ??= mesurerChoix();
    const surVisibilite = () => mesure.current?.visibilite(document.visibilityState === 'hidden');
    surVisibilite();
    document.addEventListener('visibilitychange', surVisibilite);
    return () => document.removeEventListener('visibilitychange', surVisibilite);
  }, [posee]);
  // Behind a touch everywhere (its sheet, or the line that says why it comes back), so the hour of its display is asked when it
  // shows, as the gate of the video does, never signed with the page ; none in time, the answer leaves without an hour.
  const demandee = useRef(false);
  useEffect(() => {
    if (!posee || demandee.current) return;
    demandee.current = true;
    Promise.resolve()
      .then(() => jetonDeRevisionAction({ itemId: question.id }))
      .then((valeur) => {
        if (typeof valeur === 'string') jeton.current = valeur;
      })
      .catch(() => undefined);
  }, [posee, question.id]);
  // The form is gone once corrected: the focus goes to what replaced it, never to the body (WCAG 2.4.3).
  useEffect(() => {
    if (correction && seule) cible.current?.focus();
  }, [correction, seule]);

  if (correction && seule)
    return (
      <div className="fx-porte">
        <p ref={cible} tabIndex={-1} role="status" className="fx-porte-validee">
          {correction.reussie ? COPY['carte.test.juste'] : COPY['carte.test.a-revoir']}
        </p>
        {/* The explanation speaks of the chart or the image he answered on: it stays above it, with what was asked. */}
        {question.image || question.graphique ? (
          <div className="fx-porte-question">
            <ImageDeLaQuestion image={question.image} premiere={false} />
            <GraphiqueDeLaQuestion graphique={question.graphique} />
            <p className="fx-question-libelle">{question.enonce}</p>
          </div>
        ) : null}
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
      </div>
    );

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    // The button that sent the form names the certitude (one touch) ; read once, whatever follows.
    const certitude = touchee.current;
    touchee.current = undefined;
    if (occupe.current || perime) return;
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
    let perte: unknown;
    const r: ResultatRevision | null = await tenterRevisionAction({
      attemptKey: envoye.attemptKey,
      itemId: question.id,
      choix: envoye.choix,
      ...(envoye.certitude ? { certitude: envoye.certitude } : {}),
      ...(deroule ? { deroule } : {}),
      ...(jeton.current ? { affichage: jeton.current } : {}),
    }).catch((err: unknown) => {
      perte = err;
      return null;
    });
    occupe.current = false;
    setEnvoi(false);
    if (!r?.ok) {
      // Refused, a new key next time ; lost (`unknown`), the same key: the server may have kept the row.
      if (r && r.error !== 'unknown') enCours.current = null;
      setPerime(pagePerimee(perte));
      setErreur(erreurDe(r, perte));
      return;
    }
    enCours.current = null;
    setEnvoyee(envoye);
    setCorrection(r.correction);
    onRendue?.();
  };

  const choisir = (i: number) => {
    if (envoi) return;
    mesure.current?.choix(i);
    setChoix(i);
    if (!perime) setErreur(null);
  };
  const boutons = perime ? (
    <RechargerLaPage />
  ) : (
    <BoutonsCertitude
      choisi={choix !== null}
      envoi={envoi}
      plein={!seule}
      garde
      onTouche={(c) => {
        touchee.current = c;
      }}
    />
  );
  const etat = (
    <p className="fx-question-etat" role="status">
      {erreur ? COPY[erreur] : envoi ? COPY['carte.question.envoi'] : ''}
    </p>
  );
  const enonce = (
    <EnonceDeLaQuestion
      id={`${base}-enonce`}
      enonce={question.enonce}
      image={question.image}
      facultative={question.imageFacultative}
      graphique={question.graphique}
      coupe={!seule}
    />
  );
  const dessin = Boolean(question.image ?? question.graphique);

  const formulaire = (contenu: ReactNode) => (
    <form className="fx-porte" method="post" data-fx-garde="" onSubmit={valider} noValidate>
      <SuiviEcran unitKey={suivi} envoyee={envoi} />
      {contenu}
    </form>
  );

  if (seule)
    return formulaire(
      <>
        <p className="fx-revoir-pourquoi">{pourquoi}</p>
        <fieldset
          className="fx-porte-question"
          aria-labelledby={dessin ? `${base}-enonce` : undefined}
        >
          {enonce}
          <div className="fx-porte-options">
            {/* `i` is the rank in the bank, the one sent: only the drawing order changes. */}
            {ordre.map((i) => (
              <label key={`${question.id}-${i}`} className="fx-porte-option">
                <input
                  type="radio"
                  name={`${base}-choix`}
                  value={i}
                  checked={choix === i}
                  onKeyDown={bloquerEntree}
                  aria-disabled={envoi || undefined}
                  onChange={() => choisir(i)}
                />
                <span>{question.options[i]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {boutons}
        <div className="fx-question-pied">{etat}</div>
      </>,
    );

  const montree: CorrectionVue | null = correction && {
    ...correction,
    enonce: question.enonce,
    compte: question.options.length !== 2,
    ...(envoyee ? { attemptKey: envoyee.attemptKey } : {}),
    ...(envoyee?.certitude ? { certitude: envoyee.certitude } : {}),
    ...(question.image ? { image: question.image } : {}),
    ...(question.graphique ? { graphique: question.graphique } : {}),
  };
  return (
    <Salle
      vue={montree ? 'correction' : etape}
      sortie="/formation"
      noms={
        posee && question.graphique ? (
          <LieuxSurLaScene
            graphique={question.graphique}
            options={question.options}
            choisie={envoyee?.choix ?? choix}
            toucher={
              etape === 'choix'
                ? (i) => {
                    choisir(i);
                    setEtape('certitude');
                  }
                : undefined
            }
          />
        ) : null
      }
    >
      {montree ? (
        <CorrectionDeQuestion
          correction={montree}
          options={question.options}
          ordre={ordre}
          choisie={envoyee?.choix ?? null}
          // The review page exists only while his reviews are active: a right guess is told it comes back.
          revisionsActives
          suite={
            <button type="button" className="fx-scene-principal" onClick={() => router.refresh()}>
              {COPY['etape.continuer']}
            </button>
          }
        />
      ) : (
        formulaire(
          <>
            <PourquoiElleRevient
              texte={pourquoi}
              la={etape === 'pourquoi'}
              suite={() => setEtape('choix')}
            />
            <QuestionDeRevision
              question={question}
              base={base}
              ordre={ordre}
              enonce={enonce}
              etape={etape === 'pourquoi' ? null : etape}
              choix={choix}
              envoi={envoi}
              onChoix={choisir}
              onEtape={setEtape}
              boutons={boutons}
              etat={etat}
            />
          </>,
        )
      )}
    </Salle>
  );
}

/** Why it comes back, first and alone: his line of that day, then one touch opens the question. */
function PourquoiElleRevient({
  texte,
  la,
  suite,
}: {
  texte: string;
  la: boolean;
  suite: () => void;
}) {
  const regie = useRegie();
  const bloc = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = bloc.current;
    if (!regie || !la || !e) return;
    mettreLeRappel(regie, e);
  }, [regie, la]);
  return (
    <div className="fx-q-ecran fx-q-plan fx-q-rappelle" data-la={la ? '' : undefined}>
      <div ref={bloc} className="fx-q-place" aria-hidden="true" />
      <div className="fx-q-dit">
        <p className="fx-q-sur" data-entre="">
          {COPY['revoir.titre']}
        </p>
        <h2 className="fx-q-titre" data-titre="" data-entre="" tabIndex={-1}>
          {COPY['revoir.attend']}
        </h2>
        <p className="fx-revoir-pourquoi" data-entre="">
          {texte}
        </p>
        <div className="fx-scene-actions" data-entre="">
          <button type="button" className="fx-scene-principal" onClick={suite}>
            {COPY['revoir.bouton']}
          </button>
        </div>
      </div>
    </div>
  );
}

/** The question of a review in the room: its answers, then how sure he is, which sends both in one gesture. */
function QuestionDeRevision({
  question,
  base,
  ordre,
  enonce,
  etape,
  choix,
  envoi,
  onChoix,
  onEtape,
  boutons,
  etat,
}: {
  question: QuestionDeLaPorte;
  base: string;
  ordre: readonly number[];
  enonce: ReactNode;
  etape: 'choix' | 'certitude' | null;
  choix: number | null;
  envoi: boolean;
  onChoix: (i: number) => void;
  onEtape: (e: 'choix' | 'certitude') => void;
  boutons: ReactNode;
  etat: ReactNode;
}) {
  const regie = useRegie();
  const bloc = useRef<HTMLFieldSetElement>(null);
  const la = etape !== null;
  const lieux = useCordesDeLaQuestion({ bloc, la, etape, item: question, choix });
  const reponses = () => (bloc.current ? reponsesDe(bloc.current, lieux) : null);
  useTendre({
    actif: etape === 'certitude' && !envoi,
    zone: bloc,
    reponses,
    k: choix,
    valeur: -1,
    choisir: () => undefined,
    // The word he let go on is the button that sends: his gesture is the touch it waits for.
    ensuite: (n) =>
      bloc.current?.querySelectorAll<HTMLButtonElement>('[data-tendre] > button')[n]?.click(),
  });
  const dessin = Boolean(question.image ?? question.graphique);
  return (
    <fieldset
      ref={bloc}
      className="fx-porte-question fx-q-ecran fx-q-plan fx-q-question"
      data-la={la ? '' : undefined}
      data-etape={etape ?? undefined}
      data-dessin={dessin ? '' : undefined}
      data-lieux={lieux ? '' : undefined}
      aria-labelledby={`${base}-enonce`}
    >
      {enonce}
      <div className="fx-porte-options">
        {/* `i` is the rank in the bank, the one sent: only the drawing order changes. */}
        {ordre.map((i) => (
          <OptionDeLaQuestion
            key={`${question.id}-${i}`}
            nom={`${base}-choix`}
            j={i}
            texte={question.options[i]!}
            choisie={choix === i}
            inactif={envoi}
            posee={etape === 'certitude'}
            effleure={(oui) => {
              const q = reponses();
              if (regie && q && etape === 'choix') effleurer(regie, q, i, choix, oui);
            }}
            onChoix={() => onChoix(i)}
            onSuite={etape === 'choix' ? () => onEtape('certitude') : undefined}
          />
        ))}
      </div>
      {boutons}
      <PiedDeLaQuestion
        etape={etape}
        lieux={lieux !== null}
        enonce={question.enonce}
        pret={choix !== null}
        revenir={() => onEtape('choix')}
        suite={etape === 'choix' ? () => onEtape('certitude') : undefined}
      />
      <div className="fx-question-pied">{etat}</div>
    </fieldset>
  );
}
