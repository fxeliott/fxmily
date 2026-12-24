'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import {
  garderBrouillon,
  lireBrouillon,
  sansAbonnement,
} from '@/components/pedagogie/brouillon-onglet';
import {
  CorrectionDeQuestion,
  LieuxSurLaScene,
} from '@/components/pedagogie/correction-de-question';
import { LignesDesReponses } from '@/components/pedagogie/question-en-salle';
import { Salle, useRegie, useVivante } from '@/components/pedagogie/salle-de-question';
import { mettreLeMiroir, type NiveauPose } from '@/components/pedagogie/scene/mise-en-scene';
import { compteDesCorrections } from '@/lib/pedagogie/compte-des-corrections';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import {
  miroirDeCertitude,
  nomAccessibleDuDessin,
  nomDuNiveau,
  type MiroirDeCertitude,
} from '@/lib/pedagogie/dessin-de-certitude';
import type { CorrectionVue } from '@/lib/pedagogie/fin-du-module';

/**
 * The corrections of a test, on the whole screen: his answers become the mirror of how sure he was, then what is to see
 * again, one at a time, then all of them, one touch from any. The page under it says the same things (`CorrectionsDuTest`),
 * without a script and on paper ; closed, he is on it.
 *
 * What opens it is the key of one answer of the series just sent, drawn at random by the browser: the page that carries that
 * very key opens the room, no other member's page ever can, and it says nothing of anyone. It lives in the page ; the tab
 * holds it only across the one reload of the safety net (`garderLEnvoi`), and nothing stays once the room is closed.
 */
export const CLE_CORRIGE = 'fx-test-corrige';
let vientDePartir: string | null = null;
export const annoncerLEnvoi = (cle: string | null) => {
  vientDePartir = cle;
};
export const garderLEnvoi = () => garderBrouillon(CLE_CORRIGE, vientDePartir ?? '');

const oublierLEnvoi = () => {
  annoncerLEnvoi(null);
  garderBrouillon(CLE_CORRIGE, '');
};

export function useSalleDesCorrections(
  corrections: readonly CorrectionVue[],
): readonly [boolean, (oui: boolean) => void] {
  const marque = useSyncExternalStore(
    sansAbonnement,
    () => vientDePartir ?? lireBrouillon(CLE_CORRIGE),
    () => null,
  );
  const [dite, setDite] = useState<boolean | null>(null);
  const vient = marque !== null && corrections.some((c) => c.attemptKey === marque);
  const poser = useCallback((oui: boolean) => {
    if (!oui) oublierLEnvoi();
    setDite(oui);
  }, []);
  return [dite ?? vient, poser];
}

/** « Revoir »: the way back into the room, once it is closed ; nothing to see again, no button. */
export function RevoirSesReponses({ ouvrir, rien }: { ouvrir: () => void; rien: boolean }) {
  const vivante = useVivante();
  if (rien || !vivante) return null;
  return (
    <button type="button" className="fx-btn fx-btn-calme fx-q-revoir" onClick={ouvrir}>
      {COPY['revoir.bouton']}
    </button>
  );
}

type Vue =
  | { readonly type: 'miroir' }
  | { readonly type: 'point'; readonly j: number }
  | { readonly type: 'lignes' }
  | { readonly type: 'rouverte'; readonly i: number };

export function SalleDesCorrections({
  corrections,
  revisionsActives,
  fermer,
}: {
  corrections: readonly CorrectionVue[];
  revisionsActives: boolean;
  fermer: () => void;
}) {
  const [vue, setVue] = useState<Vue>({ type: 'miroir' });
  const aRevoir = corrections.flatMap((c, i) => (c.reussie ? [] : [i]));
  const miroir = miroirDeCertitude(corrections);
  const i = vue.type === 'point' ? aRevoir[vue.j]! : vue.type === 'rouverte' ? vue.i : null;
  const c = i === null ? null : corrections[i]!;
  const options = c?.options ?? [];
  const quitter = () => {
    fermer();
    // The page behind is there again: the keyboard lands on the title of what he has just seen.
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('.fx-test-corrections h2')?.focus(),
    );
  };
  return (
    <Salle
      vue={
        vue.type === 'point' ? `point.${vue.j}` : vue.type === 'rouverte' ? `r.${vue.i}` : vue.type
      }
      sortie={quitter}
      dialogue={COPY['test.corrections']}
      fil={
        vue.type === 'point'
          ? {
              faits: aRevoir.map((_, j) => j <= vue.j),
              ou: COPY['scene.ou']
                .replace('{n}', String(vue.j + 1))
                .replace('{total}', String(aRevoir.length)),
            }
          : { faits: [], ou: '' }
      }
      noms={
        c ? (
          <LieuxSurLaScene
            key={c.itemId}
            graphique={c.graphique}
            options={options}
            choisie={c.choix ?? null}
          />
        ) : vue.type === 'miroir' ? (
          <NomsDesNiveaux miroir={miroir} />
        ) : null
      }
    >
      {c ? (
        <CorrectionDeQuestion
          key={`${vue.type}-${c.itemId}`}
          correction={c}
          options={options}
          choisie={c.choix ?? null}
          revisionsActives={revisionsActives}
          posee={vue.type === 'rouverte'}
          suite={
            <button
              type="button"
              className="fx-scene-principal"
              onClick={() =>
                setVue(
                  vue.type === 'point' && vue.j + 1 < aRevoir.length
                    ? { type: 'point', j: vue.j + 1 }
                    : { type: 'lignes' },
                )
              }
            >
              {COPY['etape.continuer']}
            </button>
          }
        />
      ) : vue.type === 'lignes' ? (
        <div className="fx-q-ecran fx-q-plan fx-q-lignes" data-la="">
          <LignesDesReponses
            titre={COPY['test.corrections']}
            geste={COPY['salle.lignes.apres']}
            lignes={corrections.map(({ reussie }) => ({ reussie }))}
            ouvrir={(n) => setVue({ type: 'rouverte', i: n })}
          />
          <button type="button" className="fx-scene-principal" onClick={quitter}>
            {COPY['etape.continuer']}
          </button>
        </div>
      ) : (
        <Miroir
          corrections={corrections}
          miroir={miroir}
          aRevoir={aRevoir.length}
          revoir={() => setVue({ type: 'point', j: 0 })}
          tout={() => setVue({ type: 'lignes' })}
        />
      )}
    </Salle>
  );
}

/** « 3 justes sur 5 »: the words of the count, the singular under two. */
const surCombien = (justes: number, n: number) =>
  COPY['salle.niveau']
    .replace('{justes}', () =>
      justes < 2
        ? COPY['test.compte.une-juste'].replace('1', () => String(justes))
        : COPY['test.compte.justes'].replace('{n}', () => String(justes)),
    )
    .replace('{n}', () => String(n));

/** Said once by the name of the figure ; these stand at the ends of the strings. */
function NomsDesNiveaux({ miroir }: { miroir: MiroirDeCertitude | null }) {
  return miroir?.niveaux.map((n) => (
    <span
      key={n.certitude}
      className="fx-q-niveau"
      data-niveau={n.certitude}
      aria-hidden="true"
      style={{ visibility: 'hidden' }}
    >
      {nomDuNiveau(n.certitude)}
      <small>{surCombien(n.justes, n.reponses)}</small>
    </span>
  ));
}

function Miroir({
  corrections,
  miroir,
  aRevoir,
  revoir,
  tout,
}: {
  corrections: readonly CorrectionVue[];
  miroir: MiroirDeCertitude | null;
  aRevoir: number;
  revoir: () => void;
  tout: () => void;
}) {
  const regie = useRegie();
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = place.current;
    const salle = e?.closest('.fx-salle');
    if (!regie || !e || !salle || !miroir) return undefined;
    const niveaux = miroir.niveaux.flatMap((n): NiveauPose[] => {
      const nom = salle.querySelector<HTMLElement>(`[data-niveau="${n.certitude}"]`);
      const rangs = corrections.flatMap((c, i) => (c.certitude === n.certitude ? [i] : []));
      return nom ? [{ ...n, rangs, nom }] : [];
    });
    return mettreLeMiroir(regie, e, niveaux);
  }, [regie, miroir, corrections]);
  const certain = miroir?.certain;
  return (
    <div className="fx-q-ecran fx-q-plan fx-q-miroir" data-la="">
      <div
        ref={place}
        className="fx-q-place"
        {...(miroir ? { role: 'img', 'aria-label': nomAccessibleDuDessin(miroir.niveaux) } : {})}
      />
      <h3 className="fx-q-titre" data-titre="" data-entre="" tabIndex={-1}>
        {compteDesCorrections(aRevoir, corrections.length - aRevoir)}
      </h3>
      <div className="fx-q-dit">
        {certain ? (
          <p className="fx-q-certain" data-entre="">
            {COPY['controle.certitude']
              .replace('{n}', () => String(certain.dit))
              .replace('{m}', () => String(certain.juste))}
          </p>
        ) : null}
        {miroir ? <p data-entre="">{typographier(COPY['test.calibrage.legende'])}</p> : null}
        <div className="fx-scene-actions" data-entre="">
          {aRevoir > 0 ? (
            <button type="button" className="fx-scene-principal" onClick={revoir}>
              {COPY['revoir.bouton']}
            </button>
          ) : null}
          <button
            type="button"
            className={aRevoir > 0 ? 'fx-scene-plus' : 'fx-scene-principal'}
            onClick={tout}
          >
            {COPY['test.corrections']}
          </button>
        </div>
      </div>
    </div>
  );
}
