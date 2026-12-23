'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { LigneApresCorrection, RaisonDeLErreur } from '@/components/pedagogie/certitude';
import {
  couperEnTitre,
  GraphiqueDeLaQuestion,
  ImageDeLaQuestion,
} from '@/components/pedagogie/image-question';
import { MinuteARevoir } from '@/components/pedagogie/porte-video';
import { Feuille, reponsesDe, useRegie } from '@/components/pedagogie/salle-de-question';
import { tempsDeLire } from '@/components/pedagogie/scene/horloge';
import {
  eclairer,
  mettreLaCorrection,
  poserLesNoms,
} from '@/components/pedagogie/scene/mise-en-scene';
import Link from 'next/link';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import type { CorrectionVue } from '@/lib/pedagogie/fin-du-module';
import { lieuxDe } from '@/lib/pedagogie/lieux';
import { phrases, visee } from '@/lib/pedagogie/phrases';

/** The breath before the first sentence: his string lets go, the right one lights, then the why. */
const SOUFFLE = { fausse: 2100, juste: 800 } as const;

function Chevron() {
  return (
    <svg viewBox="0 0 9 15" width="9" height="15" aria-hidden="true">
      <path d="M1.5 1.5l6 6-6 6" />
    </svg>
  );
}

/**
 * One answer, corrected, in the room: what was asked, the right answer lit beside his own that let go, the why, one sentence
 * after the other, each showing on the image the answer it speaks of. Nothing makes him wait: a touch lights the whole why,
 * the buttons are there from the start, and who asked for less motion reads it whole at once. The rest is one touch away:
 * the whole statement, the card that teaches it, the minute of the video ; and, on a mistake, what he thinks happened.
 */
export function CorrectionDeQuestion({
  correction: c,
  options,
  ordre,
  choisie,
  revisionsActives,
  posee = false,
  suite,
}: {
  correction: CorrectionVue;
  options: readonly string[];
  /** The ranks, in the order he read them ; none, the order of the bank. */
  ordre?: readonly number[] | undefined;
  /** The rank of his own answer ; null when its row does not say it. */
  choisie: number | null;
  revisionsActives: boolean;
  /** Opened again from the list: nothing plays, everything is read. */
  posee?: boolean;
  suite: ReactNode;
}) {
  const regie = useRegie();
  const ecran = useRef<HTMLDivElement>(null);
  const [feuille, setFeuille] = useState<'loin' | 'raison' | null>(null);
  const fermer = useCallback(() => setFeuille(null), []);
  const bonne = options.indexOf(c.reponse);
  const lieux = useMemo(() => lieuxDe(c.graphique, options), [c.graphique, options]);
  const dites = useMemo(() => phrases(c.explication ?? ''), [c.explication]);
  /** How far the why has been read ; past its end, it is whole. */
  const [lue, setLue] = useState<number>(posee ? dites.length : -1);
  const [visible, setVisible] = useState<number | null>(null);
  const suit = useRef(!posee);
  const entiere = !regie || lue >= dites.length;
  const { titre: demande } = couperEnTitre(c.enonce);

  useEffect(() => {
    const e = ecran.current;
    if (!regie || !e) return undefined;
    const q = reponsesDe(e, lieux);
    const posees = posee || regie.calme();
    mettreLaCorrection(regie, q, {
      choisie,
      bonne: bonne < 0 ? null : bonne,
      reussie: c.reussie,
      posee: posees,
    });
    const noms = [...(e.closest('.fx-salle')?.querySelectorAll<HTMLElement>('.fx-q-lieu') ?? [])];
    const oter = lieux ? poserLesNoms(regie, q, noms) : undefined;
    const lire = (j: number) => {
      setLue(j);
      setVisible(j < dites.length ? j : null);
      if (j < dites.length)
        regie.horloge.attends(Math.max(2000, tempsDeLire(dites[j]!)), () => lire(j + 1), 'phrase');
    };
    regie.horloge.attends(
      posees ? 1 : c.reussie ? SOUFFLE.juste : SOUFFLE.fausse,
      () => lire(posees ? dites.length : 0),
      'phrase',
    );
    return () => {
      regie.horloge.oublie('phrase');
      regie.horloge.oublie('lache');
      oter?.();
    };
  }, [regie, lieux, dites, choisie, bonne, c.reussie, posee]);

  // The sentence being read shows its answer on the image, and stays in sight in its place.
  useEffect(() => {
    const e = ecran.current;
    if (!regie || !e || lue < 0) return;
    const q = reponsesDe(e, lieux);
    const vue = visible === null ? null : visee(options, bonne, dites[visible] ?? '');
    eclairer(regie, q, vue, choisie, bonne < 0 ? null : bonne);
    for (const x of e.closest('.fx-salle')?.querySelectorAll('.fx-q-lieu') ?? [])
      x.toggleAttribute('data-vif', Number((x as HTMLElement).dataset['lieu']) === (vue ?? bonne));
    if (!suit.current) return;
    const p = e.querySelector<HTMLElement>('.fx-q-dites');
    const s = visible === null ? null : p?.querySelector<HTMLElement>(`[data-phrase="${visible}"]`);
    const glisser = (x: HTMLElement, a: number, cle: string) => {
      const de = x.scrollTop;
      const vers = Math.max(0, Math.min(a, x.scrollHeight - x.clientHeight));
      if (Math.abs(vers - de) > 1)
        regie.horloge.vit(600, (t) => (x.scrollTop = de + (vers - de) * t), { cle });
    };
    if (p && s && p.scrollHeight > p.clientHeight + 1)
      glisser(p, s.offsetTop - p.offsetTop - 16, 'defile');
    // On a small screen the words pass under the foot: what is being read, then what follows the why, comes above it.
    const pied = e.querySelector('.fx-q-pied')?.getBoundingClientRect().top;
    const suivi =
      (s ? p : null) ?? (lue >= dites.length ? e.querySelector('.fx-q-pourquoi') : null);
    if (pied !== undefined && suivi) {
      const cache = suivi.getBoundingClientRect().bottom + 10 - pied;
      if (cache > 0) glisser(e, e.scrollTop + cache, 'defile ecran');
    }
  }, [regie, lue, visible, lieux, options, bonne, choisie, dites]);

  /** He scrolls by himself: the page is his, nothing moves it any more. */
  const prendre = () => {
    suit.current = false;
  };
  /** A touch: the whole why at once ; on a sentence, what it shows. */
  const toucher = (e: { target: EventTarget }) => {
    regie?.horloge.oublie('phrase');
    setLue(dites.length);
    const j = (e.target as Element).closest<HTMLElement>('[data-phrase]')?.dataset['phrase'];
    setVisible(j === undefined ? null : Number(j));
  };

  const dessin = Boolean(c.image ?? c.graphique);
  // Places of the chart: it shows them all, the words say the two that count, the right one and his own.
  const rangs =
    bonne < 0
      ? []
      : (ordre ?? options.map((_, k) => k)).filter((k) => !lieux || k === bonne || k === choisie);
  return (
    <div
      className="fx-porte fx-q-ecran"
      data-la=""
      ref={ecran}
      onWheel={prendre}
      onTouchMove={prendre}
    >
      <div
        className="fx-q-plan fx-q-correction"
        data-dessin={dessin ? '' : undefined}
        data-lieux={lieux ? '' : undefined}
        inert={feuille !== null}
      >
        <p role="status" className="fx-porte-validee" data-titre="" data-entre="" tabIndex={-1}>
          <b>{c.reussie ? COPY['carte.test.juste'] : COPY['carte.test.a-revoir']}</b>
          <span className="fx-q-rappel"> {typographier(demande)}</span>
        </p>
        {dessin ? (
          <div className="fx-porte-question">
            <ImageDeLaQuestion image={c.image} premiere={false} />
            <GraphiqueDeLaQuestion graphique={c.graphique} />
          </div>
        ) : null}
        <ul className="fx-q-rangs">
          {rangs.length === 0 ? (
            <li className="fx-porte-reponse" data-bonne="">
              <small>{COPY['carte.test.bonne-reponse']}</small>{' '}
              <span>{typographier(c.reponse)}</span>
            </li>
          ) : (
            rangs.map((k) => (
              <li
                key={k}
                data-rang={k}
                className={k === bonne ? 'fx-porte-reponse' : undefined}
                data-bonne={k === bonne ? '' : undefined}
                data-sienne={k === choisie ? '' : undefined}
              >
                {k === bonne || k === choisie ? (
                  <small>
                    {
                      COPY[
                        k === bonne && !(c.reussie && k === choisie)
                          ? 'carte.test.bonne-reponse'
                          : 'carte.reponse.label'
                      ]
                    }
                  </small>
                ) : null}{' '}
                <span>{typographier(options[k]!)}</span>
              </li>
            ))
          )}
        </ul>
        <div className="fx-q-pourquoi">
          {dites.length > 0 ? (
            // A touch is a shortcut to what is already coming: nothing here is reached by it alone.
            <p className="fx-q-dites" onPointerUp={toucher} data-entiere={entiere ? '' : undefined}>
              {dites.map((t, j) => (
                <span
                  key={j}
                  data-phrase={j}
                  data-lue={entiere || j <= lue ? '' : undefined}
                  data-dite={visible === j ? '' : undefined}
                >
                  {typographier(t)}
                </span>
              ))}
            </p>
          ) : null}
          <LigneApresCorrection
            reussie={c.reussie}
            certitude={c.certitude}
            compte={c.compte === true}
            revisionsActives={revisionsActives}
          />
        </div>
        <div className="fx-q-pied">
          {!c.reussie && c.attemptKey ? (
            <button type="button" className="fx-q-pli" onClick={() => setFeuille('raison')}>
              <span>{COPY['raison.question']}</span>
              <Chevron />
            </button>
          ) : null}
          <div className="fx-scene-actions">
            {suite}
            <button type="button" className="fx-scene-plus" onClick={() => setFeuille('loin')}>
              {COPY['scene.loin']}
            </button>
          </div>
        </div>
      </div>
      <Feuille titre={COPY['scene.loin']} ouverte={feuille === 'loin'} fermer={fermer}>
        <p className="fx-q-entier">{typographier(c.enonce)}</p>
        {c.carte ? (
          <p className="fx-q-lien">
            <Link href={c.carte.href}>
              {COPY['raison.relire-carte'].replace('{titre}', () => c.carte!.titre)}
            </Link>
          </p>
        ) : null}
        {c.ancre ? (
          <p className="fx-q-lien">
            <MinuteARevoir debutMs={c.ancre.debutMs} video={c.video ?? null} />
          </p>
        ) : null}
      </Feuille>
      {!c.reussie && c.attemptKey ? (
        <Feuille titre={COPY['raison.question']} ouverte={feuille === 'raison'} fermer={fermer}>
          <RaisonDeLErreur attemptKey={c.attemptKey} carte={c.carte ?? null} />
        </Feuille>
      ) : null}
    </div>
  );
}

/** The names of the places of a chart, laid on it by the stage. Under the hand they answer ; the radios stay the answer. */
export function LieuxSurLaScene({
  graphique,
  options,
  choisie,
  toucher,
}: {
  graphique: CorrectionVue['graphique'];
  options: readonly string[];
  choisie: number | null;
  toucher?: ((k: number) => void) | undefined;
}) {
  const lieux = useMemo(() => lieuxDe(graphique, options), [graphique, options]);
  return lieux?.map((l, k) => (
    // Heard and reached by the radios of the question: this one is for the finger alone. Corrected, the words under the
    // chart say which one was his and which one was right: written here, they would cover the market.
    <button
      key={k}
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      disabled={!toucher}
      className="fx-q-lieu"
      data-lieu={k}
      data-choisi={k === choisie ? '' : undefined}
      style={{ visibility: 'hidden' }}
      onClick={() => toucher?.(k)}
    >
      <span>{l.nom}</span>
    </button>
  ));
}
