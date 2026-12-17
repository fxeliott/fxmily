'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import {
  deposerAutoEvaluationAction,
  type ResultatFormation,
} from '@/app/(pedagogie)/formation/actions';
import { useEstPlein, useSignalerAttente } from '@/components/pedagogie/affiche-video';
import { useRetenue } from '@/components/pedagogie/ecran-retenu';
import { EnvoiGarde } from '@/components/pedagogie/envoi-garde';
import { useFiletDuContinuer } from '@/components/pedagogie/filet-ecran';
import { erreurDe } from '@/components/pedagogie/porte-video';
import type { AUTO_EVALUATION } from '@/lib/pedagogie/adaptation/input';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';

/** The three states, in the order of the contract. */
const ETATS = [
  'je-sais-le-faire',
  'pas-encore',
  'je-ne-sais-pas',
] as const satisfies readonly (typeof AUTO_EVALUATION)[number][];
type Etat = (typeof ETATS)[number];

export type ObjectifAEvaluer = { readonly id: string; readonly contenu: string };

type Issue =
  | { readonly type: 'aucune' }
  | { readonly type: 'manquant' }
  | { readonly type: 'envoi' }
  | { readonly type: 'erreur'; readonly cle: CleCopy }
  | { readonly type: 'rangee' };

/**
 * Step 3 of a module, the self-assessment: one question of three states for each objective his
 * served cards carry (the server sends them, `objectifsPortes`), never a score. The step is complete when all are
 * stored, so they are sent together, once each is chosen ; a missing choice is said, nothing sent. A retry after a lost
 * answer resends the same keys (the server keeps one row) ; a verdict, or a changed choice, makes new ones. Stored,
 * the line says so and takes the focus, and « Continuer » shows the next step: the screen never moves by itself.
 */
export function AutoEvaluationEtape({
  objectifs,
  cleEtape,
}: {
  objectifs: readonly ObjectifAEvaluer[];
  /** `<module>.auto-evaluation`, from the server. */
  cleEtape: string;
}) {
  const router = useRouter();
  const retenue = useRetenue();
  const filet = useFiletDuContinuer();
  const base = useId();
  const [choix, setChoix] = useState<Readonly<Record<string, Etat>>>({});
  const [issue, setIssue] = useState<Issue>({ type: 'aucune' });
  // Stored, its « Continuer » waits ; each of its buttons is filled only when `boutonPlein`
  // names it (alone, in its own tests, both are).
  useSignalerAttente('auto-evaluation', issue.type === 'rangee');
  const continuerPlein = useEstPlein('continuer:auto-evaluation', true);
  const rangerPlein = useEstPlein('etape:auto-evaluation', true);
  const cles = useRef<{
    readonly fin: string;
    readonly par: Readonly<Record<string, string>>;
  } | null>(null);
  const statut = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (issue.type === 'rangee') statut.current?.focus();
  }, [issue.type]);

  async function ranger(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (issue.type === 'envoi') return;
    if (objectifs.some((o) => !choix[o.id])) {
      setIssue({ type: 'manquant' });
      return;
    }
    cles.current ??= {
      fin: crypto.randomUUID(),
      par: Object.fromEntries(objectifs.map((o) => [o.id, crypto.randomUUID()])),
    };
    const k = cles.current;
    const occurredAt = new Date().toISOString();
    setIssue({ type: 'envoi' });
    // Before the write: the page it revalidates no longer renders this step once done.
    retenue?.retenir();
    let r: ResultatFormation | null = null;
    try {
      r = await deposerAutoEvaluationAction({
        evaluations: objectifs.map((o) => ({
          kind: 'auto_evaluation',
          eventKey: k.par[o.id],
          occurredAt,
          payload: { objectifId: o.id, reponse: choix[o.id], contexte: 'chaud', version: 1 },
        })),
        completion: {
          kind: 'unite_completee',
          eventKey: k.fin,
          occurredAt,
          unitKey: cleEtape,
          payload: {},
        },
      });
    } catch {
      // The answer was lost, not refused: the same keys go again.
    }
    if (r?.ok) {
      cles.current = null;
      setIssue({ type: 'rangee' });
      return;
    }
    if (r && r.error !== 'unknown') cles.current = null;
    // Refused or lost, nothing is held ; the boundary shows what the server sends.
    retenue?.relacher();
    setIssue({ type: 'erreur', cle: erreurDe(r) });
  }

  if (issue.type === 'rangee')
    return (
      <section id="etape-auto-evaluation" className="fx-etape-ecran" aria-labelledby={`${base}-t`}>
        <h2 id={`${base}-t`} className="fx-h2">
          {COPY['etape.type.auto-evaluation']}
        </h2>
        <p ref={statut} tabIndex={-1} role="status" className="fx-etape-rangee">
          {COPY['auto-evaluation.rangee']}
        </p>
        <button
          type="button"
          className={continuerPlein ? 'fx-btn' : 'fx-btn fx-btn-calme'}
          onClick={(e) => {
            retenue?.relacher();
            router.refresh();
            // Still offered after the wait: one reload (filet-ecran.ts).
            filet(e.currentTarget);
          }}
        >
          {COPY['etape.continuer']}
        </button>
      </section>
    );
  const message =
    issue.type === 'manquant'
      ? COPY['auto-evaluation.manquant']
      : issue.type === 'erreur'
        ? COPY[issue.cle]
        : issue.type === 'envoi'
          ? COPY['carte.question.envoi']
          : '';
  return (
    <section id="etape-auto-evaluation" className="fx-etape-ecran" aria-labelledby={`${base}-t`}>
      <h2 id={`${base}-t`} className="fx-h2">
        {COPY['etape.type.auto-evaluation']}
      </h2>
      {/* Sent by the server but never hydrated, the form was sent by the browser
          itself, in GET, his choices in the address. Its button waits for the hydration (EnvoiGarde) ; a POST all the same. */}
      <form
        className="fx-porte fx-auto-eval"
        method="post"
        data-fx-garde=""
        onSubmit={ranger}
        noValidate
      >
        <p>{COPY['carte.auto-eval.legende']}</p>
        {objectifs.map((o, i) => (
          <fieldset key={o.id} className="fx-porte-question">
            <legend className="fx-question-libelle">{o.contenu}</legend>
            <div className="fx-porte-options">
              {ETATS.map((etat) => (
                <label key={etat} className="fx-porte-option">
                  <input
                    type="radio"
                    name={`${base}-${i}`}
                    value={etat}
                    checked={choix[o.id] === etat}
                    onChange={() => {
                      cles.current = null;
                      setChoix((c) => ({ ...c, [o.id]: etat }));
                      if (issue.type !== 'envoi') setIssue({ type: 'aucune' });
                    }}
                  />
                  <span>{COPY[`carte.auto-eval.${etat}`]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="fx-question-pied">
          <p className="fx-question-etat" role="status">
            {message}
          </p>
          <EnvoiGarde
            className={rangerPlein ? 'fx-btn' : 'fx-btn fx-btn-calme'}
            aria-disabled={issue.type === 'envoi' || undefined}
          >
            {COPY['auto-evaluation.ranger']}
          </EnvoiGarde>
        </div>
      </form>
    </section>
  );
}
