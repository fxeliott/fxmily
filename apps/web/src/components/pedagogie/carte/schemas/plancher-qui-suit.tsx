'use client';

import { memo, useCallback, useEffect, useId, useRef, useState } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  A,
  CHAMP_PLANCHER as CHAMP,
  COMPTE,
  DE,
  PLANCHERS,
  SOIRS_X,
  VUES,
  bande,
  chemin,
  couper,
  disent,
  margeAuSoir,
  nombresDuPlancher,
  placeY,
  plancherAuSoir,
  soirA,
  unChiffre,
  valeurA,
  xDuSoir,
  type Vue,
} from '@/lib/pedagogie/gravure/marge';
import { remplir } from '@/lib/pedagogie/simulateur-lecture';

import {
  SchemaEnConstruction,
  SurfaceSchema,
  useMouvementPermis,
  type SchemaProps,
} from './commun';
import { cote } from './compteur-du-jour';
import { Phrases } from './prop-firms-commun';
import { Tenue, type Avance } from './tenue';
import { ChoixDeVue, useScriptPret } from './vues';

/**
 * Schema `plancher-qui-suit` (module 3, « le plancher qui suit »): the four evenings of the exercise and the floor under
 * them, chosen with a button: fixed, following the evenings, following the equity. A view shows ONE floor ; without a
 * script, where nothing can be chosen, the three views are drawn one under the other, each named. The hand goes from evening
 * to evening: the chosen floor rises a notch and never comes down, the light of the margin between the account and the floor
 * narrows, and the margin of the evening is a distance: a short upright stroke from the account down to the floor, its
 * number on it.
 *
 * Every number of the sentences is read on the drawn lines (marge.ts): sentences that say other numbers are not drawn. At
 * rest, on the server, on paper and under reduced motion the four evenings are whole ; the drawing is hidden from a screen
 * reader, which reads the three floors in the sentences.
 */
const ATTENDUS = nombresDuPlancher();
const MARGE = DE / 100;
const N = SOIRS_X.length;
const NOMS: Readonly<Record<Vue, string>> = {
  fixe: T['schema.plancher-qui-suit.vue.fixe'],
  soirs: T['schema.plancher-qui-suit.vue.soirs'],
  equite: T['schema.plancher-qui-suit.vue.equite'],
};
const pc = (v: number) => `${Number(v.toFixed(3))}%`;
const y = (v: number) => pc(placeY(CHAMP, v));

/** Where the floor and its light stop: at the evening under the hand ; after the last one, its night too. */
const jusqua = (k: number) => (k === N ? A : xDuSoir(k));

function traits(vue: Vue, k: number) {
  const plancher = couper(PLANCHERS[vue], jusqua(k));
  return {
    bande: bande(CHAMP, couper(COMPTE, jusqua(k)), plancher),
    plancher: chemin(CHAMP, plancher),
  };
}

/** What the hand reads at evening k: the margin, from the account (haut) down to the floor (bas), in % of the height. */
export function lu(vue: Vue, k: number) {
  const x = xDuSoir(k);
  const haut = placeY(CHAMP, valeurA(COMPTE, x));
  const bas = placeY(CHAMP, plancherAuSoir(vue, k));
  return {
    x,
    haut,
    bas,
    texte: remplir(T['schema.plancher-qui-suit.marge'], { marge: unChiffre(margeAuSoir(vue, k)) }),
  };
}

/** The drawing at this share of the ruler: set on the DOM, never by a render. */
function poser(racine: ParentNode, vue: Vue, t: number) {
  const k = soirA(t);
  const d = traits(vue, k);
  racine.querySelector('[data-trait="bande"]')?.setAttribute('d', d.bande);
  racine.querySelector('[data-trait="plancher"]')?.setAttribute('d', d.plancher);
  racine.querySelectorAll<HTMLElement>('[data-soir]').forEach((el) => {
    el.toggleAttribute('data-avant', Number(el.dataset['soir']) > k);
  });
  const l = lu(vue, k);
  const doigt = racine.querySelector<HTMLElement>('.fx-marge-doigt');
  if (doigt)
    Object.assign(doigt.style, { left: pc(l.x), top: pc(l.haut), bottom: pc(100 - l.bas) });
  const nombre = racine.querySelector<HTMLElement>('.fx-marge-lu');
  if (!nombre) return;
  nombre.textContent = l.texte;
  nombre.style.left = pc(l.x);
  nombre.style.top = pc((l.haut + l.bas) / 2);
  nombre.dataset['cote'] = cote(l.x);
}

const Scene = memo(function Scene({ vue }: { vue: Vue }) {
  const repos = traits(vue, N);
  const l = lu(vue, N);
  return (
    <div className="fx-marge-dessin" data-dessin="plancher" data-vue={vue} aria-hidden="true">
      {SOIRS_X.map((x, i) => (
        <span key={x} className="fx-marge-colonne" style={{ left: pc(x) }}>
          <span className="fx-marge-mot">
            {remplir(T['schema.plancher-qui-suit.soir'], { n: i + 1 })}
          </span>
        </span>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path data-trait="bande" d={repos.bande} />
        <path data-trait="plancher" d={repos.plancher} />
        <path data-trait="compte" d={chemin(CHAMP, COMPTE)} />
      </svg>
      {SOIRS_X.map((x, i) => (
        <span
          key={x}
          className="fx-marge-perle"
          data-soir={i + 1}
          style={{ left: pc(x), top: y(valeurA(COMPTE, x)) }}
        />
      ))}
      {SOIRS_X.map((x, i) => (
        <span
          key={x}
          className="fx-marge-mot"
          data-soir={i + 1}
          data-plancher={i + 1}
          data-place="dessous"
          style={{ left: pc(x), top: y(plancherAuSoir(vue, i + 1)) }}
        >
          {unChiffre(plancherAuSoir(vue, i + 1))}
        </span>
      ))}
      <span
        className="fx-marge-mot"
        data-mot="compte"
        data-place="dessus"
        data-cote="debut"
        style={{ left: pc(DE), top: y(valeurA(COMPTE, DE)) }}
      >
        {T['schema.plancher-qui-suit.compte']}
      </span>
      <span
        className="fx-marge-mot"
        data-mot="plancher"
        data-place="dessus"
        data-cote="debut"
        style={{ left: pc(DE), top: y(plancherAuSoir(vue, 0)) }}
      >
        {T['schema.plancher-qui-suit.plancher']}
      </span>
      <span
        className="fx-marge-doigt"
        style={{ left: pc(l.x), top: pc(l.haut), bottom: pc(100 - l.bas) }}
      />
      <span
        className="fx-marge-lu"
        data-cote={cote(l.x)}
        style={{ left: pc(l.x), top: pc((l.haut + l.bas) / 2) }}
      >
        {l.texte}
      </span>
    </div>
  );
});

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const [vue, setVue] = useState<Vue>('fixe');
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const pret = useScriptPret();
  const cle = useId();
  const dessin = useRef<HTMLDivElement>(null);
  const ou = useRef(1);
  const avancer = useCallback<Avance>(
    (t, racine) => {
      ou.current = t;
      poser(racine, vue, t);
    },
    [vue],
  );
  // Another floor chosen under a hand that has already moved: it is drawn up to the same evening at once.
  useEffect(() => {
    if (dessin.current) poser(dessin.current, vue, ou.current);
  }, [vue]);
  if (!disent(lignes, ATTENDUS)) return <SchemaEnConstruction {...props} />;
  const phrases = (
    <Phrases id={`${cle}-phrases`} lignes={lignes} videoId={videoId} onRevoir={onRevoir} />
  );
  // On the server, during the hydration and without a script nothing can be chosen: the three views, each named.
  if (!pret)
    return (
      <SurfaceSchema id={id} className="fx-marge">
        {VUES.map((v) => (
          <div key={v} className="fx-marge-vue">
            <p className="fx-marge-nom" aria-hidden="true">
              {NOMS[v]}
            </p>
            <Scene vue={v} />
          </div>
        ))}
        {phrases}
      </SurfaceSchema>
    );
  return (
    <SurfaceSchema
      id={id}
      className="fx-marge"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <ChoixDeVue
        vues={VUES}
        noms={NOMS}
        choisie={vue}
        onChoix={setVue}
        libelle={T['schema.plancher-qui-suit.vues']}
      />
      <Tenue
        rejeu={tour}
        duree={3600}
        marge={MARGE}
        decritPar={`${cle}-phrases`}
        onAvance={avancer}
      >
        <div ref={dessin}>
          <Scene vue={vue} />
        </div>
      </Tenue>
      {phrases}
    </SurfaceSchema>
  );
}
