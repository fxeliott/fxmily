'use client';

import { useEffect, useMemo, useRef, type RefObject } from 'react';

import {
  IndiceDeLaLumiere,
  parLaMain,
  reponsesDe,
  useRegie,
} from '@/components/pedagogie/salle-de-question';
import {
  marquer,
  mettreLesLignes,
  mettreLesReponses,
  poserLesNoms,
  type LigneTenue,
} from '@/components/pedagogie/scene/mise-en-scene';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import { MOT_CERTITUDE } from '@/lib/pedagogie/dessin-de-certitude';
import type { GraphiqueServi } from '@/lib/pedagogie/graphique';
import { lieuxDe, type LieuDuGraphique } from '@/lib/pedagogie/lieux';
import { couperEnonce } from '@/lib/pedagogie/phrases';

/** The pieces a question is made of in the room, shared by the test and by the reviews. */

function Avant() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M12.5 3.5L6 10l6.5 6.5" />
    </svg>
  );
}

/** The strings of the question on screen: under its answers, or on the places of its chart. */
export function useCordesDeLaQuestion({
  bloc,
  la,
  etape,
  item,
  choix,
}: {
  bloc: RefObject<HTMLElement | null>;
  la: boolean;
  etape: string | null;
  item: { readonly options: readonly string[]; readonly graphique?: GraphiqueServi | undefined };
  choix: number | null | undefined;
}): readonly LieuDuGraphique[] | null {
  const regie = useRegie();
  const { graphique, options } = item;
  const lieux = useMemo(() => lieuxDe(graphique, options), [graphique, options]);
  const pris = useRef(choix ?? null);
  useEffect(() => {
    if (!regie || !la || etape !== 'choix' || !bloc.current) return;
    mettreLesReponses(regie, reponsesDe(bloc.current, lieux), pris.current);
  }, [regie, la, etape, lieux, bloc]);
  // Taken without leaving the screen (the keyboard): his string lights, the others wait.
  useEffect(() => {
    const avant = pris.current;
    pris.current = choix ?? null;
    if (!regie || !la || etape !== 'choix' || !bloc.current || avant === pris.current) return;
    marquer(regie, reponsesDe(bloc.current, lieux), pris.current);
  }, [regie, la, etape, lieux, bloc, choix]);
  useEffect(() => {
    const e = bloc.current;
    if (!regie || !la || !lieux || !e) return undefined;
    const noms = [...(e.closest('.fx-salle')?.querySelectorAll<HTMLElement>('.fx-q-lieu') ?? [])];
    return poserLesNoms(regie, reponsesDe(e, lieux), noms);
  }, [regie, la, lieux, bloc]);
  return lieux;
}

/**
 * An answer: the whole line answers. A native radio, so the arrows walk the answers without leaving the question ; only the
 * hand, or Enter, goes on.
 */
export function OptionDeLaQuestion({
  nom,
  j,
  texte,
  choisie,
  inactif,
  posee = false,
  effleure,
  onChoix,
  onSuite,
}: {
  nom: string;
  j: number;
  texte: string;
  choisie: boolean;
  inactif: boolean;
  /** How sure he is, is asked: his answer is read above it, and the keyboard goes straight to the three words. */
  posee?: boolean;
  effleure?: ((oui: boolean) => void) | undefined;
  onChoix: () => void;
  onSuite: (() => void) | undefined;
}) {
  return (
    <label
      className="fx-porte-option"
      data-rang={j}
      data-choisie={choisie ? '' : undefined}
      onPointerEnter={(e) => e.pointerType === 'mouse' && effleure?.(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && effleure?.(false)}
      onClick={(e) => {
        if (inactif || !onSuite || !parLaMain(e)) return;
        onChoix();
        onSuite();
      }}
    >
      <input
        type="radio"
        name={nom}
        value={j}
        checked={choisie}
        tabIndex={posee ? -1 : undefined}
        aria-disabled={inactif || undefined}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          // The browser would send the form by its first button, a certitude he never chose.
          e.preventDefault();
          if (choisie && !inactif) onSuite?.();
        }}
        onChange={() => {
          if (!inactif) onChoix();
        }}
      />
      <span data-entre="">{typographier(texte)}</span>
    </label>
  );
}

/** The foot of a question: what to do, the way back to his answer, and the way on for who does not use his hand. */
export function PiedDeLaQuestion({
  etape,
  lieux,
  enonce,
  pret,
  revenir,
  suite,
}: {
  etape: string | null;
  lieux: boolean;
  enonce: string;
  /** The way on is open. */
  pret: boolean;
  revenir: () => void;
  /** None: how sure he is sends by itself (a review). */
  suite?: (() => void) | undefined;
}) {
  return (
    <div className="fx-q-pied">
      {etape === 'choix' && lieux ? (
        <p className="fx-q-indice" data-entre="">
          {COPY['salle.lieu']}
        </p>
      ) : null}
      {etape === 'certitude' ? <IndiceDeLaLumiere /> : null}
      <div className="fx-scene-actions" data-entre="">
        {etape === 'certitude' ? (
          <button
            type="button"
            className="fx-scene-avant"
            aria-label={typographier(
              COPY['scene.revenir'].replace('{titre}', () => couperEnonce(enonce).demande),
            )}
            onClick={revenir}
          >
            <Avant />
          </button>
        ) : null}
        {suite ? (
          <button
            type="button"
            className="fx-scene-principal"
            data-pret={pret ? '' : undefined}
            disabled={!pret}
            onClick={suite}
          >
            {COPY['etape.continuer']}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** His answers, all together, one string each ; one touch opens any of them. */
export function LignesDesReponses({
  titre,
  geste,
  lignes,
  inactif = false,
  ouvrir,
}: {
  titre: string;
  geste: string;
  lignes: readonly LigneTenue[];
  inactif?: boolean;
  ouvrir: (i: number) => void;
}) {
  const regie = useRegie();
  const liste = useRef<HTMLOListElement>(null);
  const dernieres = useRef(lignes);
  useEffect(() => {
    dernieres.current = lignes;
  });
  useEffect(() => {
    if (!regie || !liste.current) return;
    const pistes = [...liste.current.querySelectorAll<HTMLElement>('[data-piste]')];
    mettreLesLignes(regie, pistes, dernieres.current);
  }, [regie]);
  const dit = (l: LigneTenue) =>
    'reussie' in l
      ? COPY[l.reussie ? 'carte.test.juste' : 'carte.test.a-revoir']
      : l.dit
        ? COPY[MOT_CERTITUDE[l.dit]]
        : '';
  return (
    <>
      <h3 className="fx-q-titre" data-titre="" data-entre="" tabIndex={-1}>
        {titre}
      </h3>
      <p className="fx-q-indice" data-entre="">
        {geste}
      </p>
      <ol className="fx-q-harpe" ref={liste}>
        {lignes.map((l, i) => {
          const mot = dit(l);
          const numero = COPY['test.corrections.numero'].replace('{numero}', () => String(i + 1));
          return (
            <li key={i}>
              <button
                type="button"
                aria-label={mot ? `${numero}, ${mot}` : numero}
                aria-disabled={inactif || undefined}
                data-fort={'reussie' in l && !l.reussie ? '' : undefined}
                onClick={() => {
                  if (!inactif) ouvrir(i);
                }}
              >
                <b>{i + 1}</b>
                <i data-piste="" />
                <span>{mot}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}
