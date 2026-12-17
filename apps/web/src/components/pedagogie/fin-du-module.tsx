'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import {
  deposerLettreAction,
  deposerSiAlorsAction,
  tenterTestAction,
  type ResultatFormation,
} from '@/app/(pedagogie)/formation/actions';
import {
  BlocQuestionLibre,
  type EnvoyerReponse,
} from '@/components/pedagogie/carte/bloc-question-libre';
import { issueDeLEnvoi } from '@/components/pedagogie/carte/envoi';
import { RepliSchema } from '@/components/pedagogie/carte/schemas/commun';
import {
  LigneApresCorrection,
  PastillesCertitude,
  RaisonDeLErreur,
} from '@/components/pedagogie/certitude';
import { EcranRetenu, ecrireRetenu, useRetenue } from '@/components/pedagogie/ecran-retenu';
import { EnvoiGarde } from '@/components/pedagogie/envoi-garde';
import { armerFilet } from '@/components/pedagogie/filet-ecran';
import {
  EnonceDeLaQuestion,
  ImageDeLaQuestion,
  imageManque,
} from '@/components/pedagogie/image-question';
import { ApparitionAuDefilement } from '@/components/pedagogie/apparition-au-defilement';
import { DessinDeCertitude } from '@/components/pedagogie/dessin-de-certitude';
import { MomentFort } from '@/components/pedagogie/moment-fort';
import { SignatureFx } from '@/components/pedagogie/signature-fx';
import { TitreQuiPrendLeFocus } from '@/components/pedagogie/titre-qui-prend-le-focus';
import { erreurDe, MinuteARevoir } from '@/components/pedagogie/porte-video';
import type { ItemServi } from '@/lib/pedagogie/banques';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import { mesurerChoix, type MesureChoix } from '@/lib/pedagogie/deroule-mesure';
import type { Certitude } from '@/lib/pedagogie/etats';
import type { CorrectionVue, Miroir } from '@/lib/pedagogie/fin-du-module';
import type { CouvertureServie } from '@/lib/pedagogie/illustrations';
import { ordreMontre } from '@/lib/pedagogie/melange-options';

type Cles = {
  readonly seriesId: string;
  readonly completion: string;
  readonly le: string;
  readonly tentatives: Readonly<Record<string, string>>;
};

/** The wait of « Commencer » (ATTENTE_ECRAN_MS, entree-commencer.tsx), written here: importing that screen for a number
 * would pull its whole module into the end of the module. */
export const ATTENTE_CORRECTIONS_MS = 8_000;

const neuves = (items: readonly ItemServi[]): Cles => ({
  seriesId: crypto.randomUUID(),
  completion: crypto.randomUUID(),
  le: new Date().toISOString(),
  tentatives: Object.fromEntries(items.map((i) => [i.id, crypto.randomUUID()])),
});

/**
 * Step 5 of a module, the notion test: every served item at once, its options as radio
 * choices, the page holding the four-field projection only (no answer, no explanation before the attempt). One send,
 * the whole series (`tenterTestAction` tries exactly the served items) ; a missing choice is said, nothing sent. A lost
 * send keeps its keys (the same series resent is judged by its stored rows), a verdict of the server gives new ones.
 * Tried, even failed, the step is done and the next module opens: the server renders the corrections, then the mirror.
 */
export function TestDeNotion({
  items,
  cleEtape,
  affichage,
}: {
  items: readonly ItemServi[];
  cleEtape: string;
  /** The token the server signed when it served this series: sent back as is, never read here. */
  affichage?: string | undefined;
}) {
  const router = useRouter();
  const titre = useId();
  const [choix, setChoix] = useState<Readonly<Record<string, number>>>({});
  const [certitudes, setCertitudes] = useState<Readonly<Record<string, Certitude>>>({});
  const [cles, setCles] = useState<Cles>(() => neuves(items));
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState('');
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jetonSerie] = useState(affichage);
  // Frozen like the token: a page read again never moves the options of a series on screen.
  const [melanges] = useState(() => new Map(items.map((i) => [i.id, i.melange] as const)));
  const statut = useRef<HTMLParagraphElement>(null);
  const filet = useRef<(() => void) | undefined>(undefined);
  // The test leaves the page when its corrections come: the safety net below is no longer needed.
  useEffect(() => () => filet.current?.(), []);
  // The déroulé of each question (deroule-mesure.ts): all are on this screen, each born at its first render.
  const mesures = useRef<ReadonlyMap<string, MesureChoix> | null>(null);
  if (mesures.current === null)
    mesures.current = new Map(items.map((i): [string, MesureChoix] => [i.id, mesurerChoix()]));
  useEffect(() => {
    const surVisibilite = () => {
      const cachee = document.visibilityState === 'hidden';
      mesures.current?.forEach((m) => m.visibilite(cachee));
    };
    // Hidden from the start (a background tab): the hidden time counts from the display.
    if (document.visibilityState === 'hidden') surVisibilite();
    document.addEventListener('visibilitychange', surVisibilite);
    return () => document.removeEventListener('visibilitychange', surVisibilite);
  }, []);

  const dire = (texte: string) => {
    setMessage(texte);
    statut.current?.focus();
  };

  const valider = async (ev: FormEvent) => {
    ev.preventDefault();
    if (envoi) return;
    // Every question needs its answer AND its certitude: one missing, the message, nothing sent.
    if (items.some((i) => choix[i.id] === undefined || certitudes[i.id] === undefined))
      return dire(COPY['test.manquant']);
    if (imageManque(ev.currentTarget)) return setMessage(COPY['seance.erreur']);
    setEnvoi(true);
    setMessage(COPY['carte.question.envoi']);
    // The series leaves at once: every question counts this try.
    mesures.current?.forEach((m) => m.envoi());
    let r: ResultatFormation | null = null;
    try {
      r = await tenterTestAction({
        completion: {
          kind: 'unite_completee',
          eventKey: cles.completion,
          occurredAt: cles.le,
          unitKey: cleEtape,
          payload: {},
        },
        seriesId: cles.seriesId,
        ...(jetonSerie ? { affichage: jetonSerie } : {}),
        reponses: items.map((i) => ({
          attemptKey: cles.tentatives[i.id]!,
          itemId: i.id,
          choix: choix[i.id]!,
          certitude: certitudes[i.id],
          deroule: mesures.current?.get(i.id)?.figer(),
        })),
      });
    } catch {
      r = null;
    }
    if (r?.ok) {
      // Stored, the page reads itself again to show the corrections ; until it does (slow or cut), the
      // button stays busy and a line says what became of his answers, never a blank screen that invites a second send.
      setMessage(COPY['test.envoye']);
      router.refresh();
      // Safety net (Chromium, 2 runs in 10): stored, the refresh left the
      // test on screen and its corrections never came. The hang of « Commencer » (entree-commencer.tsx), its
      // remedy: still here after ATTENTE_CORRECTIONS_MS, one reload, and the server renders the corrections (filet-ecran.ts:
      // never once the test is gone, its line `statut` unmounted ; offline, it waits for the network).
      filet.current = armerFilet(() => statut.current !== null, ATTENTE_CORRECTIONS_MS);
      return;
    }
    setEnvoi(false);
    // A failed write (`unknown`) may have kept the series: the same keys, judged by the stored rows.
    if (r && !r.ok && r.error !== 'unknown') setCles(neuves(items));
    dire(COPY[erreurDe(r)]);
  };

  return (
    <section id="etape-test-de-notion" className="fx-etape-ecran" aria-labelledby={titre}>
      <h2 id={titre} className="fx-h2">
        {COPY['test.libelle']}
      </h2>
      {items.length === 0 ? (
        <p role="status">{COPY['test.indisponible']}</p>
      ) : (
        // Sent by the server but never hydrated, the form was sent by the browser
        // itself, in GET, his answers in the address. Its button waits for the hydration (EnvoiGarde) ; a POST all the same.
        <form
          className="fx-porte fx-test"
          method="post"
          data-fx-garde=""
          onSubmit={valider}
          noValidate
        >
          {items.map((item) => (
            <fieldset
              key={item.id}
              className="fx-porte-question"
              aria-labelledby={item.image ? `${titre}-${item.id}-enonce` : undefined}
            >
              <EnonceDeLaQuestion
                id={`${titre}-${item.id}-enonce`}
                enonce={item.enonce}
                image={item.image}
                facultative={item.imageFacultative}
              />
              <div className="fx-porte-options">
                {/* `j` is the rank in the bank, the one sent: only the drawing order changes. */}
                {ordreMontre(item.options, melanges.get(item.id) ?? item.melange).map((j) => (
                  <label key={`${item.id}-${j}`} className="fx-porte-option">
                    <input
                      type="radio"
                      name={`${titre}-${item.id}`}
                      value={j}
                      checked={choix[item.id] === j}
                      aria-disabled={envoi}
                      onChange={() => {
                        if (envoi) return;
                        mesures.current?.get(item.id)?.choix(j);
                        setChoix((c) => ({ ...c, [item.id]: j }));
                      }}
                    />
                    <span>{item.options[j]}</span>
                  </label>
                ))}
              </div>
              {choix[item.id] !== undefined ? (
                <PastillesCertitude
                  nom={`${titre}-${item.id}-certitude`}
                  valeur={certitudes[item.id]}
                  inactif={envoi}
                  onChoix={(c) => setCertitudes((x) => ({ ...x, [item.id]: c }))}
                />
              ) : null}
            </fieldset>
          ))}
          {/* `aria-disabled`, as on the video gate: the focus stays on it during the send. */}
          <EnvoiGarde className="fx-btn" aria-disabled={envoi}>
            {COPY['test.valider']}
          </EnvoiGarde>
          <p ref={statut} tabIndex={-1} role="status" className="fx-porte-statut">
            {message}
          </p>
        </form>
      )}
    </section>
  );
}

/**
 * « 5 à revoir, 7 justes » ; nothing to see again: a sentence that says so, plainly. No right one: « 12 à revoir » alone
 * (a mistake is information, not a fault to underline).
 */
function compteDesCorrections(aRevoir: number, justes: number): string {
  if (aRevoir === 0) return COPY['test.compte.rien'];
  if (justes === 0) return COPY['test.compte.a-revoir'].replace('{n}', () => String(aRevoir));
  const j =
    justes === 1
      ? COPY['test.compte.une-juste']
      : COPY['test.compte.justes'].replace('{n}', () => String(justes));
  return COPY['test.compte']
    .replace('{aRevoir}', () => String(aRevoir))
    .replace('{justes}', () => j);
}

/** A correction of the test: the page reads the key and the certitude of his answer with it (CorrectionVue). */
export type CorrectionDuTest = CorrectionVue;

/**
 * After the attempt only: each answer judged, the right option by its text, its explanation and its minute. Design:
 * the explained why on a mistake teaches most (Van der Kleij 2015), and a folded block may never be opened:
 * the count above the list ; the questions « à revoir » first, then the right ones, each group in the order of the test,
 * each with the number of its question ; one « à revoir » keeps everything in sight ; a right one holds one line, its right
 * answer, why and minute behind one touch (`RepliSchema`, a native fold: it opens without JavaScript).
 */
export function CorrectionsDuTest({
  corrections,
  revisionsActives = false,
}: {
  corrections: readonly CorrectionDuTest[];
  /** His reviews active: a right guess is told it comes back ; unknown or stopped, no promise. */
  revisionsActives?: boolean;
}) {
  const titre = useId();
  const compte = useId();
  if (corrections.length === 0) return null;
  const numerotees = corrections.map((c, i) => ({ c, numero: i + 1 }));
  const aRevoir = numerotees.filter((n) => !n.c.reussie);
  const justes = numerotees.filter((n) => n.c.reussie);
  return (
    // The section is described by its count, heard when the focus lands on its title.
    <section
      className="fx-etape-ecran fx-test-corrections"
      aria-labelledby={titre}
      aria-describedby={compte}
    >
      {/* After a sent test its button is gone ; the corrections, its main return, take the focus. */}
      <TitreQuiPrendLeFocus niveau="h2" id={titre} className="fx-h2">
        {COPY['test.corrections']}
      </TitreQuiPrendLeFocus>
      <p id={compte} className="fx-test-compte">
        {compteDesCorrections(aRevoir.length, justes.length)}
      </p>
      {/* Under the count, the mirror of the test drawn from the certainty stored with each answer. */}
      <DessinDeCertitude reponses={corrections} />
      <ol>
        {[...aRevoir, ...justes].map(({ c, numero }) => (
          <li key={c.itemId} value={numero} data-reussie={c.reussie ? 'oui' : 'non'}>
            <div className="fx-test-ligne">
              <span className="fx-test-numero">
                {COPY['test.corrections.numero'].replace('{numero}', () => String(numero))}
              </span>
              <span className="fx-test-verdict">
                {c.reussie ? COPY['carte.test.juste'] : COPY['carte.test.a-revoir']}
              </span>
              {/* Its statement in the French spacing of its answer. */}
              <p className="fx-question-libelle">{typographier(c.enonce)}</p>
            </div>
            {c.reussie ? (
              <RepliSchema
                className="fx-test-repli"
                {...(c.explication || c.ancre
                  ? {}
                  : {
                      ouvrir: COPY['test.repli.reponse'],
                      fermer: COPY['test.repli.reponse-fermer'],
                    })}
              >
                <Reponse correction={c} />
              </RepliSchema>
            ) : (
              <Reponse correction={c} />
            )}
            <LigneApresCorrection
              reussie={c.reussie}
              certitude={c.certitude}
              compte={c.compte === true}
              revisionsActives={revisionsActives}
            />
            {!c.reussie && c.attemptKey ? (
              <RaisonDeLErreur attemptKey={c.attemptKey} carte={c.carte ?? null} />
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * One correction's return: the right answer, its explanation, then the minute of the video to see again. Both in
 * the French spacing of the app (`typographier`, copy.ts): a sign, a « % » or « 3 à 5 » never starts a line.
 */
function Reponse({ correction: c }: { correction: CorrectionVue }) {
  const etiquette = useId();
  return (
    <>
      {/* The image his answer was read on comes back with its correction. */}
      <ImageDeLaQuestion image={c.image} premiere={false} />
      {/* Fiche 2, point 9: the label alone on its line, the answer alone below it (never « : Plan respecté : »). */}
      <p className="fx-surtitre" id={etiquette}>
        {COPY['carte.test.bonne-reponse']}
      </p>
      {/* Fiche 2 ter: for a screen reader, the answer is a group named by its label ; nothing drawn changes. */}
      <p className="fx-test-bonne" role="group" aria-labelledby={etiquette}>
        {typographier(c.reponse)}
      </p>
      {c.explication ? <p className="fx-test-explication">{typographier(c.explication)}</p> : null}
      {/* The minute leads to the video at that minute when the server found its page (`video`). */}
      {c.ancre ? (
        <p className="fx-chiffre">
          <MinuteARevoir debutMs={c.ancre.debutMs} video={c.video ?? null} />
        </p>
      ) : null}
    </>
  );
}

/**
 * The safety net of the mirror (chromium 1440x900: his letter stored, « Franchi », and 30 s later
 * the mirror still waited for it, no full button ; a soft navigation or a reload got out of it). The action revalidates
 * and the server's mirror comes back with its result ; reading the code found nothing in the app that holds that
 * update. Still waiting for THIS exercise after the wait: one reload, and the server renders what it stored. The
 * predicate reads what the server last said (`data-attend`), never « still mounted »: the held screen keeps the field
 * mounted after a success, it would reload at every letter. Never armed on an answer that came back with a crisis
 * level: the crisis help lives in the state of this page only, a reload would take it away.
 */
function useFiletDuMiroir(moi: 'si-alors' | 'lettre') {
  const filet = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => filet.current?.(), []);
  return () => {
    filet.current?.();
    filet.current = armerFilet(
      () => document.querySelector('.fx-miroir')?.getAttribute('data-attend') === moi,
      ATTENTE_CORRECTIONS_MS,
    );
  };
}

/** His sentence « si... alors », a free answer in the field of the card screen (crisis help on every outcome). */
function SiAlors({
  module,
  enonce,
  enonceVu,
  alerte,
  affichage,
}: {
  module: string;
  enonce: string;
  enonceVu: string;
  /** Called when the answer comes back with a crisis level (the mirror then hides « Seul »). */
  alerte: () => void;
  /** The token the server signed when it served this field: sent back as is, never read here. */
  affichage?: string | undefined;
}) {
  const retenue = useRetenue();
  const armerSiAlors = useFiletDuMiroir('si-alors');
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jetonPhrase] = useState(affichage);
  const envoyer: EnvoyerReponse = async (texte, _lien, deroule) => {
    // Before the write: the mirror it revalidates shows the stored sentence, no longer this field.
    return ecrireRetenu(retenue, async () => {
      const r = await deposerSiAlorsAction({
        module,
        enonceVu,
        reponse: texte,
        deroule,
        ...(jetonPhrase ? { affichage: jetonPhrase } : {}),
      });
      if (r.crisisLevel) alerte();
      else if (r.ok) armerSiAlors();
      return issueDeLEnvoi(r);
    });
  };
  return (
    <BlocQuestionLibre
      id={`${module}:si-alors`}
      consigne={enonce}
      videoId={null}
      envoyer={envoyer}
    />
  );
}

/** His letter: an optional free line, the same field and the same crisis help ; once kept, never shown again. */
function Lettre({
  module,
  enonce,
  enonceVu,
  alerte,
  affichage,
}: {
  module: string;
  enonce: string;
  enonceVu: string;
  /** Called when the answer comes back with a crisis level (the mirror then hides « Seul »). */
  alerte: () => void;
  /** The token the server signed when it served this field: sent back as is, never read here. */
  affichage?: string | undefined;
}) {
  const retenue = useRetenue();
  const armerLettre = useFiletDuMiroir('lettre');
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jetonLettre] = useState(affichage);
  const envoyer: EnvoyerReponse = async (texte, _lien, deroule) =>
    ecrireRetenu(retenue, async () => {
      const r = await deposerLettreAction({
        module,
        enonceVu,
        reponse: texte,
        deroule,
        ...(jetonLettre ? { affichage: jetonLettre } : {}),
      });
      if (r.crisisLevel) alerte();
      else if (r.ok) armerLettre();
      return issueDeLEnvoi(r);
    });
  return (
    <BlocQuestionLibre id={`${module}:lettre`} consigne={enonce} videoId={null} envoyer={envoyer} />
  );
}

/**
 * The mirror at the end of a module, in his order: first,
 * large, his answer « avant » beside his answer « après » ; then his sentence « si... alors » ; then « la suite », a link to
 * the next module, without any date. His self-assessment is read once, beside the check (`ControleDuModule`), so the
 * mirror stays without a note nor a verdict. Never « 100 % », « terminé », a badge
 * nor a countdown ; a datum he never stored is said absent. One component for every module. Module 1 (product choice):
 * beside his before and after, his answer to card 8 (« Le pic ») ; after « si... alors », his letter.
 */
export function MiroirDuModule({
  module,
  miroir,
  siAlors,
  lettre,
  suite,
  arrive = null,
  illustration = null,
}: {
  module: string;
  miroir: Miroir;
  /** The statement of the sentence and its fingerprint, from the server. */
  siAlors: {
    readonly enonce: string;
    readonly enonceVu: string;
    readonly affichage?: string | undefined;
  };
  /** The statement of his letter and its fingerprint, from the server. */
  lettre: {
    readonly enonce: string;
    readonly enonceVu: string;
    readonly affichage?: string | undefined;
  };
  /** The address of the next module ; null: no link. */
  suite: string | null;
  /** The number of the next module while it is not published: the way back to the formation, and the line that says it comes. */
  arrive?: number | null;
  /** The mirror's illustration (its two pages, before and after), whole ; null without it. */
  illustration?: CouvertureServie | null | undefined;
}) {
  const titre = useId();
  // An answer of this visit (his sentence, his letter) came back with a crisis level: the crisis help
  // shows, and no invitation to trade alone shows with it, whatever the server read in the stored text (cleaned, it may
  // no longer read as a crisis).
  const [alerte, setAlerte] = useState(false);
  const signaler = () => setAlerte(true);
  const paire = (cle: 'miroir.avant' | 'miroir.apres', reponse: string | null) => (
    <div className="fx-miroir-cote" data-cote={cle === 'miroir.avant' ? 'avant' : 'apres'}>
      <h3 className="fx-surtitre">{COPY[cle]}</h3>
      <p className="fx-miroir-reponse">{reponse ?? COPY['miroir.absent']}</p>
    </div>
  );
  const question = miroir.avant?.question ?? miroir.apres?.question ?? null;
  // One full button at each state, read from what the server stored: the first exercise still to
  // do keeps it, the next one and « La suite » are calm (the sheet, under the mirror alone, reads `data-attend`) ;
  // « La suite » is full once nothing waits. Both exercises stay in sight and reachable.
  const attend = !miroir.siAlors ? 'si-alors' : miroir.lettre === 'a-ecrire' ? 'lettre' : 'rien';
  return (
    <section className="fx-miroir" data-attend={attend} aria-labelledby={titre}>
      {/* The last thing of the module opens on his logo, revealed once along its slope. */}
      <SignatureFx revelation />
      <h2 id={titre} className="fx-h2">
        {COPY['miroir.titre']}
      </h2>
      {/* The image of the pair below it, his « avant » and his « après », without a mark. */}
      {illustration ? <MomentFort nom="miroir" illustration={illustration} priorite="low" /> : null}
      <div className="fx-miroir-paire" data-ordre="1">
        {question ? <p className="fx-question-libelle">{question}</p> : null}
        {paire('miroir.avant', miroir.avant?.reponse ?? null)}
        {paire('miroir.apres', miroir.apres?.reponse ?? null)}
        {miroir.rappel ? (
          <div className="fx-miroir-cote fx-miroir-rappel">
            <h3 className="fx-surtitre">{COPY['miroir.rappel.titre']}</h3>
            <p className="fx-miroir-reponse">{miroir.rappel}</p>
          </div>
        ) : null}
      </div>
      <div className="fx-miroir-si-alors" data-ordre="2">
        <h3 className="fx-surtitre">{COPY['miroir.si-alors.titre']}</h3>
        <EcranRetenu
          repli={miroir.siAlors ? <p className="fx-miroir-reponse">{miroir.siAlors}</p> : null}
        >
          {miroir.siAlors ? null : (
            <SiAlors
              module={module}
              enonce={siAlors.enonce}
              enonceVu={siAlors.enonceVu}
              alerte={signaler}
              affichage={siAlors.affichage}
            />
          )}
        </EcranRetenu>
        {/* Product decision: an invitation, never an order ; the server says when (`Miroir.seul`:
            module 1, his sentence kept, never a sentence that reads as a crisis). */}
        {miroir.seul && !alerte ? (
          <p className="fx-miroir-seul">{COPY['miroir.si-alors.seul']}</p>
        ) : null}
      </div>
      {miroir.lettre ? (
        <div className="fx-miroir-lettre" data-ordre="3">
          <h3 className="fx-surtitre">{COPY['miroir.lettre.titre']}</h3>
          <EcranRetenu repli={<p className="fx-miroir-reponse">{COPY['miroir.lettre.gardee']}</p>}>
            {miroir.lettre === 'a-ecrire' ? (
              <>
                <p>{COPY['miroir.lettre.aide']}</p>
                <Lettre
                  module={module}
                  enonce={lettre.enonce}
                  enonceVu={lettre.enonceVu}
                  alerte={signaler}
                  affichage={lettre.affichage}
                />
              </>
            ) : null}
          </EcranRetenu>
        </div>
      ) : null}
      {suite ? (
        <p data-ordre={miroir.lettre ? '4' : '3'}>
          {arrive === null ? null : (
            <span className="fx-miroir-arrive">
              {COPY['miroir.module-arrive'].replace('{n}', () => String(arrive))}
            </span>
          )}
          <Link href={suite} className={attend === 'rien' ? 'fx-btn' : 'fx-btn fx-btn-calme'}>
            {arrive === null ? COPY['miroir.suite'] : COPY['miroir.retour-formation']}
          </Link>
        </p>
      ) : null}
      {/* After a breath as it comes into view, its title and its parts enter ; the logo and the image keep their own
          reveal. It draws nothing. */}
      <ApparitionAuDefilement cible={titre} />
    </section>
  );
}
