'use client';

import Link from 'next/link';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { expliquerErreurAction } from '@/app/(pedagogie)/formation/actions';
import { EnvoiGarde } from '@/components/pedagogie/envoi-garde';
import { pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
import type { LienCarte } from '@/lib/pedagogie/carte-de-la-notion';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { MOT_CERTITUDE } from '@/lib/pedagogie/dessin-de-certitude';
import { CERTITUDES, type Certitude } from '@/lib/pedagogie/etats';
import { RAISONS_ERREUR, type RaisonErreur } from '@/lib/pedagogie/evenements';

/** The word of each certitude, in the order of the buttons: one table, kept with the drawing of the mirror. */
export { MOT_CERTITUDE };

/** The word of each reason of a mistake, in the order of RAISONS_ERREUR. */
export const MOT_RAISON = {
  oublie: 'raison.oublie',
  'pas-repere': 'raison.pas-repere',
  'trop-vite': 'raison.trop-vite',
  'pas-d-accord': 'raison.pas-d-accord',
  'pas-compris': 'raison.pas-compris',
} as const satisfies Record<RaisonErreur, CleCopy>;

/**
 * Enter on a radio: the browser would send the form by its first button, even one that is not on screen: « Je devine », a
 * certitude he never chose, or the whole test, from any of its questions. The keyboard reaches the buttons by Tab.
 */
export function bloquerEntree(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key === 'Enter') e.preventDefault();
}

/**
 * A single question (the video gate, a review): three buttons replace « Valider », each sends the answer and its
 * certitude in one touch. Real submit buttons (`name="certitude"`), so the form says which one sent it. No
 * option chosen: `aria-disabled`, and a touch only says the message of the form, as « Valider » did.
 */
export function BoutonsCertitude({
  choisi,
  envoi,
  plein = true,
  garde = false,
  onTouche,
}: {
  choisi: boolean;
  envoi: boolean;
  plein?: boolean;
  /** A guarded form (a review): each button waits for the hydration, as its one button did (`EnvoiGarde`). */
  garde?: boolean;
  onTouche: (c: Certitude) => void;
}) {
  const ligne = useId();
  const inactif = envoi || !choisi || undefined;
  return (
    <div className="fx-certitude" role="group" aria-labelledby={ligne}>
      <p id={ligne} className="fx-certitude-ligne">
        {COPY['certitude.question']}
      </p>
      <div className="fx-certitude-envoi" data-tendre="">
        {CERTITUDES.map((c) => {
          const commun = {
            name: 'certitude',
            value: c,
            className: plein ? 'fx-btn' : 'fx-btn fx-btn-calme',
            'aria-disabled': inactif,
            'aria-busy': envoi || undefined,
            onClick: () => onTouche(c),
          };
          return garde ? (
            <EnvoiGarde key={c} {...commun}>
              {COPY[MOT_CERTITUDE[c]]}
            </EnvoiGarde>
          ) : (
            <button key={c} type="submit" {...commun}>
              {COPY[MOT_CERTITUDE[c]]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The test of a module: under each question, once an option is chosen, the line and its three pastilles (radio
 * choices). A group named by its line, never a second `fieldset`: Safari keeps a `legend` at the top of its box, whatever its
 * place says, and here the line stands under the three words. Inside the question's fieldset, after its options: the keyboard and a screen reader meet the question,
 * its options, then « À quel point en es-tu sûr ? ».
 */
export function PastillesCertitude({
  nom,
  valeur,
  inactif,
  onChoix,
  onSuite,
}: {
  nom: string;
  valeur: Certitude | undefined;
  inactif: boolean;
  onChoix: (c: Certitude) => void;
  /** Enter, once a word is taken: goes on, as « Continuer ». */
  onSuite?: (() => void) | undefined;
}) {
  const ligne = useId();
  return (
    <div className="fx-certitude" role="group" aria-labelledby={ligne}>
      <p id={ligne} className="fx-certitude-ligne">
        {COPY['certitude.question']}
      </p>
      <div className="fx-certitude-pastilles" data-tendre="">
        {CERTITUDES.map((c) => (
          <label key={c} className="fx-certitude-pastille">
            <input
              type="radio"
              name={nom}
              value={c}
              checked={valeur === c}
              aria-disabled={inactif || undefined}
              onKeyDown={(e) => {
                bloquerEntree(e);
                if (e.key === 'Enter' && valeur !== undefined && !inactif) onSuite?.();
              }}
              onChange={() => {
                if (!inactif) onChoix(c);
              }}
            />
            <span>{COPY[MOT_CERTITUDE[c]]}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * The one line after a correction, in two cases only: wrong and « Certain », right and « Je devine ». A right
 * guess is told it comes back only while his reviews are active AND its question counts for them: stopped, nothing
 * comes back ; a two-option question is never served nor counted by the reviews (revisions.ts, binaire). Either way the
 * promise would lie: the line without it is said instead.
 */
export function ligneApresCorrection(
  reussie: boolean,
  certitude: Certitude | null | undefined,
  revisionsActives: boolean,
  compte: boolean,
): CleCopy | null {
  if (!reussie && certitude === 'certain') return 'certitude.apres.certain-faux';
  if (!reussie || certitude !== 'devine') return null;
  return revisionsActives && compte ? 'certitude.apres.devine-retour' : 'certitude.apres.devine';
}

/** The same line as a text, empty when none: for a message made of several sentences (the video gate). */
export function texteApresCorrection(
  reussie: boolean,
  certitude: Certitude | null | undefined,
  revisionsActives: boolean,
  compte: boolean,
): string {
  const cle = ligneApresCorrection(reussie, certitude, revisionsActives, compte);
  return cle ? COPY[cle] : '';
}

export function LigneApresCorrection({
  reussie,
  certitude,
  revisionsActives,
  compte,
}: {
  reussie: boolean;
  certitude: Certitude | null | undefined;
  revisionsActives: boolean;
  /** Its question counts for his reviews (not a two-option one): see ligneApresCorrection. */
  compte: boolean;
}) {
  const cle = ligneApresCorrection(reussie, certitude, revisionsActives, compte);
  return cle ? <p className="fx-certitude-apres">{COPY[cle]}</p> : null;
}

type EtatRaison = 'libre' | 'envoi' | 'notee' | 'echec' | 'perime';

/**
 * « Pourquoi je me suis trompé »: after a WRONG answer only, under its correction, never required. One
 * touch marks the choice and puts the others out: it never changes (the server keeps the first one). A lost send
 * says the message of the app ; the same choice touched again sends it again, as the same event.
 * « Pas compris » touched, the card that teaches the notion, under « C'est noté. », from the touch on (a lost
 * send never hides the help) ; no card, no link.
 */
export function RaisonDeLErreur({
  attemptKey,
  carte = null,
}: {
  attemptKey: string;
  carte?: LienCarte | null;
}) {
  const ligne = useId();
  const [raison, setRaison] = useState<RaisonErreur | null>(null);
  const [etat, setEtat] = useState<EtatRaison>('libre');
  const occupe = useRef(false);
  const evenement = useRef<{ readonly eventKey: string; readonly occurredAt: string } | null>(null);
  const toucher = async (r: RaisonErreur) => {
    if (occupe.current || etat === 'notee') return;
    occupe.current = true;
    setRaison(r);
    setEtat('envoi');
    evenement.current ??= { eventKey: crypto.randomUUID(), occurredAt: new Date().toISOString() };
    const res = await expliquerErreurAction({
      evenement: {
        kind: 'erreur_expliquee',
        ...evenement.current,
        payload: { attemptKey, raison: r, version: 1 },
      },
    }).catch((err: unknown) => (pagePerimee(err) ? ('perime' as const) : null));
    occupe.current = false;
    setEtat(res === 'perime' ? 'perime' : res?.ok ? 'notee' : 'echec');
  };
  return (
    <div className="fx-raison" role="group" aria-labelledby={ligne}>
      <p id={ligne} className="fx-raison-ligne">
        {COPY['raison.question']}
      </p>
      <div className="fx-raison-choix">
        {RAISONS_ERREUR.map((r) => (
          <button
            key={r}
            type="button"
            className="fx-raison-bouton"
            aria-pressed={raison === r}
            disabled={raison !== null && raison !== r}
            onClick={() => void toucher(r)}
          >
            {COPY[MOT_RAISON[r]]}
          </button>
        ))}
      </div>
      <p className="fx-raison-etat" role="status">
        {etat === 'notee'
          ? COPY['carte.auto-eval.enregistree']
          : etat === 'echec'
            ? COPY['carte.erreur.inconnue']
            : etat === 'perime'
              ? COPY['carte.erreur.invalide']
              : ''}
      </p>
      {etat === 'perime' ? <RechargerLaPage /> : null}
      {raison === 'pas-compris' && carte ? (
        <p className="fx-raison-carte">
          <Link href={carte.href}>
            {COPY['raison.relire-carte'].replace('{titre}', () => carte.titre)}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
