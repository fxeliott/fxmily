'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

import {
  deposerQuestionLibreAction,
  deposerSeanceAction,
  type ResultatFormation,
} from '@/app/(pedagogie)/formation/actions';
import { useLeverQuestionAvant, usePleinAilleurs } from '@/components/pedagogie/affiche-video';
import {
  BlocQuestionLibre,
  type EnvoyerReponse,
} from '@/components/pedagogie/carte/bloc-question-libre';
import { issueDeLEnvoi, ReponseNonEnregistree } from '@/components/pedagogie/carte/envoi';
import { EcranRetenu, ecrireRetenu, useRetenue } from '@/components/pedagogie/ecran-retenu';
import { AideDuTexteRange } from '@/components/pedagogie/aide-de-crise';
import { useFiletDuContinuer } from '@/components/pedagogie/filet-ecran';
import { pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
import { COPY } from '@/lib/pedagogie/copy';
import type { NiveauAlerte } from '@/lib/pedagogie/detection';
import type { ModuleId } from '@/lib/pedagogie/parcours';

/**
 * Product decision: the first screen of a module after the first,
 * before its question « avant » and its video. His sentence « si... alors » of the module before, read again above, then
 * one line on how it went in a real session (the field of the card screen, its crisis help on every outcome, kept
 * mounted once sent), or « Pas encore tradé », which opens the module too: nothing blocks him, no date, no duration, no
 * pressing button. A module whose sentence he never wrote says so and opens by one « Continuer »: nothing to read here
 * afterwards, so nothing holds the screen. Stored, the line says so
 * and takes the focus ; the revalidated page has opened the module under it (its opening, its video), so its « Continuer »
 * is calm and only gives the place back: one filled button stays, the module's. The screen never
 * moves by itself.
 */
export function RetourDeSeance({
  module,
  phrase,
  niveau,
  enonce,
  enonceVu,
  sansModule,
  affichage,
}: {
  module: ModuleId;
  /** His sentence of the module before, or null when he never wrote one. */
  phrase: string | null;
  /** The crisis level the server read on that sentence: the help stands under it. */
  niveau?: NiveauAlerte | null | undefined;
  enonce: string;
  enonceVu: string;
  /** The token the server signed when it served this question: sent back with his line, never read here. */
  affichage?: string | undefined;
  /**
   * The waiting screen, no module opens behind it. His line is the one
   * gesture (no « Pas encore tradé »), and once stored the line says it is noted, never that a module opens. `fait`
   * is the displayed number of the module done: his sentence is named after it, never « précédent ».
   */
  sansModule?: { readonly fait: number } | undefined;
}) {
  const router = useRouter();
  const retenue = useRetenue();
  const filet = useFiletDuContinuer();
  const base = useId();
  // A retry after a lost answer resends the same key (the server keeps one row) ; a refusal makes a new one.
  const cle = useRef<string | null>(null);
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jeton] = useState(affichage);
  const [issue, setIssue] = useState<'aucune' | 'envoi' | 'rangee' | 'erreur'>('aucune');
  // Its field's button is filled only when `boutonPlein` names his return.
  const pleinAilleurs = usePleinAilleurs('seance');
  const [parGeste, setParGeste] = useState(false);
  // His line came after one stored in another tab: the module opens, nothing new was noted.
  const [deja, setDeja] = useState(false);
  // A gesture over the bound of sends (`rate_limited`) says when to try again.
  const [limite, setLimite] = useState(false);
  const [perime, setPerime] = useState(false);
  const statut = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (issue === 'rangee') statut.current?.focus();
  }, [issue]);
  const commun = () => ({
    module,
    eventKey: (cle.current ??= crypto.randomUUID()),
    occurredAt: new Date().toISOString(),
  });
  // While his line is on its way, « Pas encore tradé » waits (one key, one stored answer).
  const envoyer: EnvoyerReponse = async (texte, _lien, deroule) => {
    setIssue('envoi');
    try {
      const envoyee = await ecrireRetenu(retenue, async () =>
        issueDeLEnvoi(
          await deposerSeanceAction({
            ...commun(),
            geste: 'ligne',
            enonceVu,
            reponse: texte,
            deroule,
            ...(jeton ? { affichage: jeton } : {}),
          }),
        ),
      );
      if (envoyee.deja) setDeja(true);
      return envoyee;
    } catch (err) {
      // A line refused because the screen no longer matches the server (its step closed, a state it
      // was built on) is refused again at every try: the page reads it again, as after a gesture. The field keeps his
      // text and its crisis help ; a lost line keeps its key.
      if (
        err instanceof ReponseNonEnregistree &&
        (err.raison === 'step_closed' || err.raison === 'invalid_input')
      ) {
        cle.current = null;
        router.refresh();
      }
      throw err;
    } finally {
      setIssue((i) => (i === 'envoi' ? 'aucune' : i));
    }
  };
  async function geste(g: 'pas-encore' | 'sans-phrase', bouton: Element) {
    if (issue === 'envoi') return;
    setIssue('envoi');
    // Before the write: the page it revalidates no longer renders this screen once the return is stored.
    if (g === 'pas-encore') retenue?.retenir();
    let r: ResultatFormation | null = null;
    let perte: unknown;
    try {
      r = await deposerSeanceAction(
        g === 'pas-encore' ? { ...commun(), geste: g, enonceVu } : { ...commun(), geste: g },
      );
    } catch (err) {
      // The answer was lost, not refused: the same key goes again.
      perte = err;
    }
    if (r && (r.ok || r.error === 'already_answered')) {
      if (g === 'sans-phrase') {
        // The same touch shows the module ; still here after the wait, one reload (filet-ecran.ts).
        router.refresh();
        filet(bouton);
        return;
      }
      setParGeste(true);
      setIssue('rangee');
      return;
    }
    // Refused or lost, nothing is held: the boundary shows what the server sends.
    retenue?.relacher();
    setLimite(Boolean(r && r.error === 'rate_limited'));
    setPerime(pagePerimee(perte));
    setIssue('erreur');
    // A gesture carries no text, so a refusal means the screen no longer matches the server (his
    // sentence written elsewhere, a changed statement): the page reads it again ; a lost answer keeps its key.
    // A refusal by the bound of sends comes before any read, the screen still matches the
    // server: like a lost answer, it keeps its key and the page is not read again.
    if (r && r.error !== 'unknown' && r.error !== 'rate_limited') {
      cle.current = null;
      router.refresh();
    }
  }
  const rangee = issue === 'rangee';
  const rappel = sansModule
    ? COPY['seance.attente.rappel'].replace('{n}', () => String(sansModule.fait))
    : COPY['seance.rappel'];
  return (
    <section
      className="fx-etape-ecran fx-seance"
      data-plein-ailleurs={pleinAilleurs}
      aria-labelledby={`${base}-t`}
    >
      <h2 id={`${base}-t`} className="fx-h2">
        {COPY['seance.titre']}
      </h2>
      {phrase === null ? (
        <>
          <p>{COPY['seance.sans-phrase']}</p>
          <button
            type="button"
            className="fx-btn"
            aria-disabled={issue === 'envoi' || undefined}
            onClick={(e) => void geste('sans-phrase', e.currentTarget)}
          >
            {COPY['etape.continuer']}
          </button>
        </>
      ) : (
        <>
          <div className="fx-miroir-cote fx-seance-phrase">
            <p className="fx-surtitre">{rappel}</p>
            <p className="fx-miroir-reponse">{phrase}</p>
          </div>
          <AideDuTexteRange niveau={niveau} />
          {parGeste ? null : (
            <BlocQuestionLibre
              id={`${module}.seance`}
              consigne={enonce}
              videoId={null}
              envoyer={envoyer}
              onFranchie={() => setIssue('rangee')}
              acote={
                rangee || sansModule ? null : (
                  <button
                    type="button"
                    className="fx-btn fx-btn-calme"
                    aria-disabled={issue === 'envoi' || undefined}
                    onClick={(e) => void geste('pas-encore', e.currentTarget)}
                  >
                    {COPY['seance.pas-encore']}
                  </button>
                )
              }
            />
          )}
        </>
      )}
      {rangee ? (
        <>
          <p ref={statut} tabIndex={-1} role="status" className="fx-etape-rangee">
            {COPY[sansModule ? 'seance.attente.rangee' : deja ? 'seance.ouvert' : 'seance.rangee']}
          </p>
          <button
            type="button"
            className="fx-btn fx-btn-calme"
            onClick={(e) => {
              retenue?.relacher();
              router.refresh();
              // Still offered after the wait: one reload ; never over the crisis help (filet-ecran.ts).
              filet(e.currentTarget);
            }}
          >
            {COPY['etape.continuer']}
          </button>
        </>
      ) : null}
      {issue === 'erreur' ? (
        <>
          <p className="fx-question-etat" role="status">
            {/* A gesture has no text, so its error never speaks of one. */}
            {COPY[limite ? 'seance.limite' : perime ? 'carte.erreur.invalide' : 'seance.erreur']}
          </p>
          {perime ? <RechargerLaPage /> : null}
        </>
      ) : null}
    </section>
  );
}

/**
 * The return in its boundary, exactly as the page renders it: the page and its test mount this one, so
 * the screen, its crisis help and « C'est noté » are proved to stay when the revalidated page no longer serves the return.
 */
export function RetourDeSeanceRetenu({
  module,
  seance,
  sansModule,
}: {
  module: ModuleId;
  /** The waiting screen: no module opens behind his return ; `fait`, the module done. */
  sansModule?: { readonly fait: number };
  /** His return is due: what the page read ; null otherwise. */
  seance: {
    readonly phrase: string | null;
    readonly niveau?: NiveauAlerte | null | undefined;
    readonly enonce: string;
    readonly enonceVu: string;
    readonly affichage?: string | undefined;
  } | null;
}) {
  return (
    <EcranRetenu gabarit>
      {seance ? (
        <RetourDeSeance
          module={module}
          phrase={seance.phrase}
          niveau={seance.niveau}
          enonce={seance.enonce}
          enonceVu={seance.enonceVu}
          sansModule={sansModule}
          affichage={seance.affichage}
        />
      ) : null}
    </EcranRetenu>
  );
}

/**
 * The question « avant » of the module opening:
 * the field of the card screen (`BlocQuestionLibre`, its crisis help on every outcome included),
 * sent with the moment `avant`, which stores the answer and never completes a step (`deposerQuestionLibreAction`) ;
 * the completion it carries only names the module and the step, the server writes none for this moment. « Passer » sets
 * the question aside on this screen, nothing is written, the video and the cards stay as they were. No pressing button,
 * no duration said. Answered or set aside, it tells the module's player, so « Regarder la vidéo » becomes the one
 * filled button of the screen ; the focus after « Passer » stays where it was. Once the video gate is open or just
 * validated, it holds that button ; the question stays on the screen,
 * open, and its « J'ai répondu » takes the calm of `.fx-btn-calme` by a rule of the sheet (`data-plein-ailleurs`, set
 * while `boutonPlein` names another button), so
 * `BlocQuestionLibre` keeps its own behaviour and class.
 */
export function QuestionAvant({
  questionKey,
  enonce,
  enonceVu,
  cleEtape,
  lienTextes,
  affichage,
}: {
  questionKey: string;
  enonce: string;
  enonceVu: string;
  /** `<module>.question-libre`, from the server. */
  cleEtape: string;
  /** The legal texts are open (`lireTextesLegaux`): the privacy page carries its formation section. */
  lienTextes: boolean;
  /** The token the server signed when it served this question: sent back as is, never read here. */
  affichage?: string | undefined;
}) {
  const [passee, setPassee] = useState(false);
  const [gardee, setGardee] = useState(false);
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jeton] = useState(affichage);
  const retenue = useRetenue();
  const lever = useLeverQuestionAvant();
  const pleinAilleurs = usePleinAilleurs('question-avant');
  const statut = useRef<HTMLParagraphElement>(null);
  // « Passer » is gone once touched: the focus goes to the line that replaced it, never to the body (WCAG 2.4.3).
  useEffect(() => {
    if (passee) statut.current?.focus();
  }, [passee]);
  if (passee)
    return (
      <p ref={statut} tabIndex={-1} role="status" className="fx-ouverture-passee">
        {COPY['ouverture.avant.passee']}
      </p>
    );
  const envoyer: EnvoyerReponse = async (texte, _lien, deroule) => {
    // Before the write: the page it revalidates no longer poses the question once stored.
    return ecrireRetenu(retenue, async () =>
      issueDeLEnvoi(
        await deposerQuestionLibreAction({
          completion: {
            kind: 'unite_completee',
            eventKey: crypto.randomUUID(),
            occurredAt: new Date().toISOString(),
            unitKey: cleEtape,
            payload: {},
          },
          questionKey,
          moment: 'avant',
          enonceVu,
          reponse: texte,
          deroule,
          ...(jeton === undefined ? {} : { affichage: jeton }),
        }),
      ),
    );
  };
  return (
    <div className="fx-ouverture-avant" data-plein-ailleurs={pleinAilleurs}>
      {/* The draft of the moment `avant` never shares its key with the answer `apres` of the same question. */}
      <BlocQuestionLibre
        id={`${questionKey}:avant`}
        consigne={enonce}
        videoId={null}
        envoyer={envoyer}
        onFranchie={() => {
          setGardee(true);
          lever?.();
        }}
        note={
          // Product decision: the module's first free field says once how long it is
          // kept, how to erase it, what to write about ; then one quiet link. Who reads is the entry's sentence. The link
          // shows only once the legal texts are open: before, a tester's privacy page has no formation section.
          <>
            {COPY['ouverture.avant.garde']}
            {lienTextes ? (
              <>
                {' '}
                <a href="/legal/privacy#formation">{COPY['ouverture.avant.garde-lien']}</a>
              </>
            ) : null}
          </>
        }
      />
      {gardee ? null : (
        <button
          type="button"
          className="fx-btn fx-btn-calme"
          onClick={() => {
            setPassee(true);
            lever?.();
          }}
        >
          {COPY['ouverture.avant.passer']}
        </button>
      )}
    </div>
  );
}
