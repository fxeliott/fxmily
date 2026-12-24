'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';

import {
  deposerAutoEvaluationAction,
  type ResultatFormation,
} from '@/app/(pedagogie)/formation/actions';
import { useEstPlein, useSignalerAttente } from '@/components/pedagogie/affiche-video';
import { useRetenue } from '@/components/pedagogie/ecran-retenu';
import { EnvoiGarde } from '@/components/pedagogie/envoi-garde';
import { useFiletDuContinuer } from '@/components/pedagogie/filet-ecran';
import { useAideGardee } from '@/components/pedagogie/brouillon-onglet';
import {
  SalleDeLArche,
  TeteDEcran,
  useSceneArche,
  useVivante,
  useVueArche,
} from '@/components/pedagogie/salle-de-l-arche';
import { erreurDe, pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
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
  | { readonly type: 'erreur'; readonly cle: CleCopy; readonly perime: boolean }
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
  // The room: one objective a screen on the arch he builds, then all of them ; closed, his choices stay.
  const vivante = useVivante();
  // The numbers the tab kept stand on this page: his objectives are asked under them, on the page itself.
  const enSalle = !useAideGardee();
  const [ouverte, setOuverte] = useState(false);
  const [rang, setRang] = useState(0);
  const recapitule = rang >= objectifs.length;
  // What he chose before the page came alive is his: read at the first commit, or the next render would clear it.
  const reprendre = useCallback((form: HTMLFormElement | null) => {
    const dites = [...(form?.querySelectorAll<HTMLInputElement>('input:checked') ?? [])].flatMap(
      (e): [string, Etat][] => {
        const id = e.closest<HTMLElement>('[data-objectif]')?.dataset['objectif'];
        const etat = ETATS.find((x) => x === e.value);
        return id && etat ? [[id, etat]] : [];
      },
    );
    if (dites.length > 0) setChoix((c) => ({ ...Object.fromEntries(dites), ...c }));
  }, []);
  const ouvrir = () => {
    const manque = objectifs.findIndex((o) => !choix[o.id]);
    setRang(manque < 0 ? objectifs.length : manque);
    setOuverte(true);
  };
  const choisir = (id: string, etat: Etat) => {
    cles.current = null;
    setChoix((c) => ({ ...c, [id]: etat }));
    if (issue.type !== 'envoi' && !(issue.type === 'erreur' && issue.perime))
      setIssue({ type: 'aucune' });
  };
  /** The next one he has not placed ; he came back to change one, all of them again. */
  const avancer = (depuis: number) => {
    const reste = objectifs.findIndex((o, i) => i > depuis && !choix[o.id]);
    setRang(reste < 0 ? objectifs.length : reste);
  };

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
    let perte: unknown;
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
    } catch (err) {
      // The answer was lost, not refused: the same keys go again.
      perte = err;
    }
    if (r?.ok) {
      cles.current = null;
      setIssue({ type: 'rangee' });
      return;
    }
    if (r && r.error !== 'unknown') cles.current = null;
    // Refused or lost, nothing is held ; the boundary shows what the server sends.
    retenue?.relacher();
    setIssue({ type: 'erreur', cle: erreurDe(r, perte), perime: pagePerimee(perte) });
  }

  const rangee = issue.type === 'rangee';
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
      {/* The page before its script is the form itself ; alive, one button opens the arch. */}
      {vivante && enSalle && !rangee ? (
        <button
          type="button"
          className={`${rangerPlein ? 'fx-btn' : 'fx-btn fx-btn-calme'} fx-fin-ouvrir`}
          // Its name says the step, as the link of any other one (WCAG 2.5.3).
          aria-label={COPY['etape.continuer-vers'].replace(
            '{etape}',
            () => COPY['etape.type.auto-evaluation'],
          )}
          onClick={ouvrir}
        >
          {COPY['etape.continuer']}
        </button>
      ) : null}
      <SalleDeLArche
        ouverte={ouverte}
        ecran={rangee ? 'rangee' : recapitule ? 'range' : `o${rang}`}
        nom={COPY['etape.type.auto-evaluation']}
        fil={rangee || recapitule ? null : { n: rang + 1, total: objectifs.length }}
        fermer={() => setOuverte(false)}
        className="fx-auto-salle"
      >
        <PierresDeLAutoEvaluation
          objectifs={objectifs}
          choix={choix}
          rang={rang}
          rangee={rangee}
          choisir={choisir}
          avancer={avancer}
          ouvrir={setRang}
        />
        {rangee ? (
          <div data-ecran="rangee" data-la="" className="fx-fin-rangee">
            <p ref={statut} tabIndex={-1} role="status" className="fx-etape-rangee">
              {COPY['auto-evaluation.rangee']}
            </p>
            <div className="fx-fin-pied">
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
            </div>
          </div>
        ) : (
          <>
            {/* Sent by the server but never hydrated, the form was sent by the browser
          itself, in GET, his choices in the address. Its button waits for the hydration (EnvoiGarde) ; a POST all the same. */}
            <form
              className="fx-porte fx-auto-eval"
              ref={reprendre}
              method="post"
              data-fx-garde=""
              onSubmit={ranger}
              noValidate
            >
              <p className="fx-auto-legende">{COPY['carte.auto-eval.legende']}</p>
              {objectifs.map((o, i) => (
                <fieldset
                  key={o.id}
                  className="fx-porte-question"
                  data-objectif={o.id}
                  data-ecran={`o${i}`}
                  data-la={ouverte && rang === i ? '' : undefined}
                >
                  <legend className="fx-question-libelle" data-titre="" data-entre="">
                    {ouverte && rang === i ? (
                      <span className="fx-scene-sur">{COPY['etape.type.auto-evaluation']} </span>
                    ) : null}
                    {o.contenu}
                  </legend>
                  {ouverte && rang === i && i === 0 ? (
                    <p className="fx-scene-source" data-entre="">
                      {COPY['fin.pousse']}
                    </p>
                  ) : null}
                  <div className="fx-porte-options" data-rail="" data-entre="">
                    {ETATS.map((etat) => (
                      <label key={etat} className="fx-porte-option">
                        <input
                          type="radio"
                          name={`${base}-${i}`}
                          value={etat}
                          checked={choix[o.id] === etat}
                          onChange={() => choisir(o.id, etat)}
                          // In the room Enter goes on, it never sends the whole form from the first objective.
                          onKeyDown={(e) => {
                            if (!ouverte || e.key !== 'Enter') return;
                            e.preventDefault();
                            if (choix[o.id]) avancer(i);
                          }}
                        />
                        <span>{COPY[`carte.auto-eval.${etat}`]}</span>
                      </label>
                    ))}
                  </div>
                  {ouverte && rang === i ? (
                    <div className="fx-scene-actions fx-fin-pied" data-entre="">
                      <button
                        type="button"
                        className="fx-scene-principal"
                        disabled={!choix[o.id]}
                        onClick={() => avancer(i)}
                      >
                        {COPY['etape.continuer']}
                      </button>
                    </div>
                  ) : null}
                </fieldset>
              ))}
              <div
                className="fx-question-pied"
                data-ecran="range"
                data-la={ouverte && recapitule ? '' : undefined}
              >
                {ouverte && recapitule ? (
                  <>
                    <TeteDEcran
                      sur={COPY['etape.type.auto-evaluation']}
                      titre={COPY['miroir.auto-evaluation']}
                    />
                    <p className="fx-scene-dit" data-entre="">
                      {COPY['fin.changer-pierre']}
                    </p>
                  </>
                ) : null}
                <p className="fx-question-etat" role="status">
                  {message}
                </p>
                {issue.type === 'erreur' && issue.perime ? (
                  <RechargerLaPage />
                ) : (
                  <EnvoiGarde
                    // Alive, the page has one full button: the one that opens the arch ; in it, this one.
                    className={
                      rangerPlein && (ouverte || !vivante || !enSalle)
                        ? 'fx-btn'
                        : 'fx-btn fx-btn-calme'
                    }
                    aria-disabled={issue.type === 'envoi' || undefined}
                  >
                    {COPY['auto-evaluation.ranger']}
                  </EnvoiGarde>
                )}
              </div>
            </form>
          </>
        )}
      </SalleDeLArche>
    </section>
  );
}

/** The time he has to take the stone back before the next one comes. */
export const ATTENTE_PIERRE_MS = 1_150;

/**
 * The hand on the stones. Pushed by the hand, or a word touched, the next one comes by itself after a moment ; chosen with
 * the arrows of the keyboard, it waits for « Continuer »: an arrow only walks over the words.
 */
function PierresDeLAutoEvaluation({
  objectifs,
  choix,
  rang,
  rangee,
  choisir,
  avancer,
  ouvrir,
}: {
  objectifs: readonly ObjectifAEvaluer[];
  choix: Readonly<Record<string, Etat>>;
  rang: number;
  rangee: boolean;
  choisir: (id: string, etat: Etat) => void;
  avancer: (depuis: number) => void;
  ouvrir: (rang: number) => void;
}) {
  const scene = useSceneArche();
  const etats = objectifs.map((o) => choix[o.id] ?? null);
  const recapitule = rang >= objectifs.length;
  useVueArche(
    scene,
    rangee
      ? { quoi: 'rangee', etats }
      : recapitule
        ? { quoi: 'range', etats }
        : { quoi: 'objectif', rang, etats },
    objectifs.map((o) => o.contenu),
  );
  const suites = useRef({ choisir, avancer, ouvrir });
  useEffect(() => {
    suites.current = { choisir, avancer, ouvrir };
  });
  const ici = rangee || recapitule ? null : objectifs[rang]!.id;
  useEffect(() => {
    if (!scene) return undefined;
    const attendre = () =>
      scene.horloge.attends(ATTENTE_PIERRE_MS, () => suites.current.avancer(rang), 'suite');
    scene.ecouter({
      pierre: rangee ? undefined : (r) => suites.current.ouvrir(r),
      pousse: ici
        ? (etat) => {
            suites.current.choisir(ici, etat as Etat);
            attendre();
          }
        : undefined,
    });
    // A word under the finger: a real press, never the click the browser makes of an arrow.
    const surClic = (e: MouseEvent) => {
      const mot = (e.target as Element).closest?.('[data-ecran][data-la] .fx-porte-option');
      if (ici && mot && e.detail > 0) attendre();
    };
    document.addEventListener('click', surClic);
    return () => {
      document.removeEventListener('click', surClic);
      scene.horloge.oublie('suite');
      scene.ecouter(null);
    };
  }, [scene, ici, rang, rangee]);
  return null;
}
