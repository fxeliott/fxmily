'use client';

import { useEffect, useId, useRef, useState } from 'react';

import {
  bougieSuivanteAction,
  passeAction,
  vingtAvenirsAction,
} from '@/app/(pedagogie)/formation/vingt-avenirs-actions';
import {
  DELAI_REDEMANDE_MS,
  redemanderPuisRecharger,
} from '@/components/pedagogie/reprise-avant-hydratation';
import { adresseDuFichier } from '@/components/pedagogie/reprise-morceau';
import { COPY } from '@/lib/pedagogie/copy';

import { BoutonSecondaire, SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import type { Graphique, MotsDuPlan } from './vingt-avenirs-graphique';

/**
 * « Un passé, vingt avenirs »:
 * the exercise of card 7, right before the four cases. A constructed training chart, said so on screen ; the plan
 * written BEFORE (zone, entry, stop, objective, in his blue) ; his prediction in one gesture ; then the future replayed one
 * candle per gesture (« Bougie suivante », the button or the right arrow, never a held key: no going back, no
 * autoplay), which ends on the stop: a good plan that loses ; then the twenty futures of the same past, in grey, no
 * number nor rate, and the cell of the grid, « Bonne décision · Perte → Refais pareil », in blue and grey, never red.
 *
 * The future stays on the server until the gesture: the page receives the past and the plan, then each candle, then
 * the twenty, from the three reads of vingt-avenirs-actions.ts. Of the member, one thing is kept: his
 * prediction, handed once to the journal when he makes it (`onGeste`) ; he draws nothing in module 1, and the candles he
 * plays are not kept. A read that fails says so and offers to start again. A screen reader hears one short
 * line after each gesture (a polite region of its own), never the whole step again.
 */
const MOTS: MotsDuPlan = {
  zone: COPY['graphique.mot.zone'],
  entree: COPY['graphique.mot.entree'],
  stop: COPY['graphique.mot.stop'],
  objectif: COPY['graphique.mot.objectif'],
};

/**
 * The chart library, fetched once for the page: strict mode plays the effect twice in the same instant, and both runs wait on
 * this one fetch (two imports of one module at once are a case vitest's mocks say they do not cover, and
 * the second one received the real library). A fetch that failed stays failed for the page: the bundler's loader keeps the
 * failure (measured in the real browser, Chromium and WebKit: a return to the card without a reload showed the
 * error again), so « Recommencer » asks the lost file again, past every cache, then reloads.
 */
const charger = () => import('./vingt-avenirs-graphique');
let bibliotheque: ReturnType<typeof charger> | null = null;
/**
 * The build's file a failed fetch names, read as the recovery of the lost files reads it (from its `static/` part:
 * Turbopack's, webpack's or WebKit's words), under `/_next/` (no basePath nor assetPrefix in next.config, as
 * reprise-avant-hydratation.tsx assumes) ; none, and « Recommencer » only reloads.
 */
const morceauxPerdus = (e: unknown): string[] => {
  const texte = e instanceof Error ? e.message : String(e);
  const adresse = texte.includes('static/chunks/') ? adresseDuFichier(texte) : null;
  return adresse ? [`/_next/${adresse}`] : [];
};

type Etape =
  | { readonly nom: 'charge' }
  | { readonly nom: 'prediction' }
  | { readonly nom: 'rejeu'; readonly pas: number; readonly monte: boolean }
  | { readonly nom: 'stop' }
  | { readonly nom: 'vingt' }
  | { readonly nom: 'erreur' };

/** A gesture of the exercise, 48 px high ; while a read runs it says so (`aria-disabled`), the read itself refuses a second one. */
function Bouton({
  occupe,
  onClick,
  children,
  decrit,
}: {
  occupe: boolean;
  onClick: () => void;
  children: string;
  /** The id of a line that describes the gesture to a screen reader. */
  decrit?: string;
}) {
  return (
    <button
      type="button"
      className="fx-carte-bouton fx-vingt-bouton"
      onClick={onClick}
      aria-disabled={occupe || undefined}
      aria-describedby={decrit}
    >
      {children}
    </button>
  );
}

export function Schema({ id, onGeste }: SchemaProps) {
  const boite = useRef<HTMLDivElement>(null);
  const graphique = useRef<Graphique | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  /** The entry of the plan, to say where each candle goes. */
  const entree = useRef(0);
  /** The rank of the next candle, advanced inside the lock (never the rank of a stale render). */
  const rang = useRef(0);
  /**
   * The step as the last change left it, read by the gestures: a press can arrive after a read and before React shows its step,
   * when the rendered `etape` is still the step of before (at the last candle, at « Voir vingt
   * avenirs »). Every change of step sets it with `etape`.
   */
  const etapeLue = useRef<Etape['nom']>('charge');
  /** The build's files the first load lost, if any: « Recommencer » asks them again before reloading (WebKit). */
  const perdus = useRef<string[]>([]);
  /** « Recommencer » leaves once: a second press while the lost file is asked again reads nothing. */
  const parti = useRef(false);
  /** Set by a gesture of the member: only then does the next step take the focus (never at load). */
  const apresGeste = useRef(false);
  // One read at a time, locked at once: two presses in the same instant would otherwise both see the state of before.
  const enCours = useRef(false);
  const mouvement = useMouvementPermis();
  const [etape, setEtape] = useState<Etape>({ nom: 'charge' });
  const [prediction, setPrediction] = useState<'objectif' | 'stop' | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [annonce, setAnnonce] = useState('');
  /** The chart is drawn: only then does its box say « image » and its name (never while it loads, never after a failed load). */
  const [dessine, setDessine] = useState(false);
  const idQuestion = useId();
  const aller = (e: Etape) => {
    etapeLue.current = e.nom;
    setEtape(e);
  };

  useEffect(() => {
    if (!apresGeste.current) return;
    // The first button of the step ; at the last step, which has none, its first line.
    zone.current
      ?.querySelector<HTMLElement>('button, [data-focus-fin]')
      ?.focus({ preventScroll: true });
  }, [etape, prediction]);

  useEffect(() => {
    let vivant = true;
    // The box as this run of the effect saw it: only `vivant` says whether the screen is still here (in
    // strict mode the effect plays twice with the box attached, and the first run's answer must create nothing).
    const el = boite.current;
    // The chart library is fetched with the past, on the one card that carries the exercise, never in every card's bundle.
    Promise.all([passeAction(), (bibliotheque ??= charger())])
      .then(([{ passe, plan }, { creerGraphique }]) => {
        if (!vivant || !el) return;
        entree.current = plan.entree;
        graphique.current = creerGraphique(el, passe, plan, MOTS);
        setDessine(true);
        etapeLue.current = 'prediction';
        setEtape({ nom: 'prediction' });
      })
      .catch((e: unknown) => {
        // A read refused, or a chart that could not be drawn: said, with « Recommencer ».
        if (!vivant) return;
        perdus.current = morceauxPerdus(e);
        etapeLue.current = 'erreur';
        setEtape({ nom: 'erreur' });
      });
    return () => {
      vivant = false;
      graphique.current?.detruire();
      graphique.current = null;
    };
  }, []);

  const unSeul = async (lecture: () => Promise<void>) => {
    if (enCours.current) return;
    enCours.current = true;
    apresGeste.current = true;
    setOccupe(true);
    try {
      await lecture();
    } catch {
      aller({ nom: 'erreur' });
    } finally {
      enCours.current = false;
      setOccupe(false);
    }
  };

  const predire = (p: 'objectif' | 'stop') => {
    apresGeste.current = true;
    setPrediction(p);
    setAnnonce(COPY['graphique.rejeu.debut']);
    // What he predicted BEFORE the candles replay, one row of his journal ; never a verdict (the lesson says the
    // result judges neither his prediction nor his decision).
    onGeste?.({ exercice: 'vingt-avenirs', prediction: p, version: 1 });
  };

  const suivante = () => {
    const e = etapeLue.current;
    if (!(e === 'rejeu' || (e === 'prediction' && prediction))) return;
    return unSeul(async () => {
      const r = await bougieSuivanteAction(rang.current);
      if (!r) throw new Error('bougie');
      rang.current += 1;
      graphique.current?.ajouter(r.bougie);
      if (r.derniere) {
        aller({ nom: 'stop' });
        setAnnonce(COPY['graphique.stop']);
      } else {
        // Where the price is, against his entry: a candle can fall and stay above it.
        const monte = r.bougie.close >= entree.current;
        aller({ nom: 'rejeu', pas: rang.current, monte });
        setAnnonce(
          `${COPY['graphique.rejeu'].replace('{n}', String(rang.current))} ${COPY[monte ? 'graphique.rejeu.haut' : 'graphique.rejeu.bas']}`,
        );
      }
    });
  };

  const vingt = () => {
    // From the stop's screen only, as the last change left it: a second press before the twenty are shown reads nothing.
    if (etapeLue.current !== 'stop') return;
    return unSeul(async () => {
      const avenirs = await vingtAvenirsAction();
      // Read after the answer: a screen left meanwhile has no chart any more.
      graphique.current?.tracer(avenirs, !mouvement);
      aller({ nom: 'vingt' });
      // The focus goes to its first line, which is read: the polite region says nothing more.
      setAnnonce('');
    });
  };

  return (
    <SurfaceSchema
      id={id}
      className="fx-vingt"
      data-etape={etape.nom}
      titre={COPY['graphique.titre']}
      consigne={COPY['graphique.construit']}
      onKeyDown={(e) => {
        // A held Enter repeats a focused button's click in a real browser: the nine candles, then the twenty, would play by
        // themselves and skip the question. Space clicks once, on
        // release: a held Space keeps scrolling the page.
        if (e.repeat && e.key === 'Enter') {
          e.preventDefault();
          return;
        }
        // One candle per press: a held key repeats, and would replay the whole future by itself.
        if (e.key === 'ArrowRight' && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey)
          void suivante();
      }}
    >
      <div
        ref={boite}
        className="fx-vingt-graphique"
        role={dessine ? 'img' : undefined}
        aria-label={dessine ? COPY['graphique.nom'] : undefined}
      />
      {/* The licence of lightweight-charts: its notice, a link to its maker (logo off) and one to the licence's text, which
          Apache-2.0 4(a) asks to give to whoever receives the code (the bundle reaches the member's browser). */}
      <p className="fx-vingt-credit">
        {COPY['graphique.credit']}{' '}
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
          {COPY['graphique.credit.lien']}
          <span className="sr-only"> {COPY['graphique.credit.onglet']}</span>
        </a>
        {' · '}
        <a
          href="https://www.apache.org/licenses/LICENSE-2.0"
          target="_blank"
          rel="noopener noreferrer"
        >
          {COPY['graphique.credit.licence']}
          <span className="sr-only"> {COPY['graphique.credit.onglet']}</span>
        </a>
      </p>
      <p className="sr-only" aria-live="polite">
        {annonce}
      </p>
      <div ref={zone} className="fx-vingt-etape">
        {etape.nom === 'charge' ? <p>{COPY['graphique.charge']}</p> : null}
        {etape.nom === 'erreur' ? (
          <>
            <p>{COPY['graphique.erreur']}</p>
            <Bouton
              occupe={occupe}
              onClick={() => {
                if (parti.current) return;
                parti.current = true;
                setOccupe(true);
                redemanderPuisRecharger(window, perdus.current, DELAI_REDEMANDE_MS);
              }}
            >
              {COPY['graphique.recommencer']}
            </Bouton>
          </>
        ) : null}
        {etape.nom === 'prediction' ? (
          <>
            <p>{COPY['graphique.plan']}</p>
            {prediction === null ? (
              <fieldset className="fx-vingt-prediction">
                <legend>{COPY['graphique.prediction']}</legend>
                {(['objectif', 'stop'] as const).map((p) => (
                  <BoutonSecondaire key={p} className="fx-vingt-choix" onClick={() => predire(p)}>
                    {COPY[`graphique.prediction.${p}`]}
                  </BoutonSecondaire>
                ))}
              </fieldset>
            ) : (
              <>
                <p>{COPY['graphique.rejeu.debut']}</p>
                <Bouton occupe={occupe} onClick={() => void suivante()}>
                  {COPY['graphique.suivante']}
                </Bouton>
              </>
            )}
          </>
        ) : null}
        {etape.nom === 'rejeu' ? (
          <>
            <p>
              {COPY['graphique.rejeu'].replace('{n}', String(etape.pas))}{' '}
              {COPY[etape.monte ? 'graphique.rejeu.haut' : 'graphique.rejeu.bas']}
            </p>
            <Bouton occupe={occupe} onClick={() => void suivante()}>
              {COPY['graphique.suivante']}
            </Bouton>
          </>
        ) : null}
        {etape.nom === 'stop' ? (
          <>
            <p>
              <strong>{COPY['graphique.stop']}</strong>
            </p>
            <p id={idQuestion}>{COPY['graphique.question']}</p>
            <Bouton occupe={occupe} onClick={() => void vingt()} decrit={idQuestion}>
              {COPY['graphique.vingt']}
            </Bouton>
          </>
        ) : null}
        {etape.nom === 'vingt' ? (
          <>
            <p tabIndex={-1} data-focus-fin="">
              <strong>{COPY['graphique.vingt.texte']}</strong>
            </p>
            <p>{COPY['graphique.vingt.distance']}</p>
            <p>{COPY['graphique.vingt.lecon']}</p>
            <p>{COPY['graphique.prediction.retour']}</p>
            <div role="group" aria-label={COPY['graphique.case.nom']} className="fx-vingt-case">
              <dl>
                <dt>{COPY['graphique.case.decision']}</dt>
                <dd>{COPY['graphique.case.bonne']}</dd>
                <dt>{COPY['graphique.case.resultat']}</dt>
                <dd>{COPY['graphique.case.perte']}</dd>
                <dt>{COPY['graphique.case.verdict']}</dt>
                <dd>{COPY['graphique.case.refais']}</dd>
              </dl>
            </div>
          </>
        ) : null}
      </div>
    </SurfaceSchema>
  );
}
