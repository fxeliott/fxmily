'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useVivante } from '@/components/pedagogie/salle-de-l-arche';
import {
  creerSceneFils,
  type SceneFils,
  type VueFils,
} from '@/components/pedagogie/scene/acteurs/fils';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import type { SceneDesMaitrises } from '@/lib/pedagogie/maitrises-scene';
import type { VueMaitrises } from '@/lib/pedagogie/maitrises-vue';

/**
 * « Tes maîtrises » in scene: eight threads come towards him, one for each family ; what he has won holds and reaches him.
 * Every word is the one of the page (`maitrises-ecran.tsx`), which stays whole under it, read without a script or on paper.
 * The time is under his finger: his threads fall away or gather by the true days of his gains.
 */
const calme = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FORMAT = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Europe/Paris',
});
/** How long his road takes to play by itself, the first time he sees it. */
const CHEMIN_MS = 5200;
type Lieu = 'niveau' | 'badges';

export function MaitrisesEnScene({
  vue,
  scene: donnees,
  children,
}: {
  vue: VueMaitrises;
  scene: SceneDesMaitrises;
  /** The page as it was: every word of it, before the script and on paper. */
  children: ReactNode;
}) {
  const vivante = useVivante();
  const racine = useRef<HTMLDivElement>(null);
  const fond = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<SceneFils | null>(null);
  const [ici, setIci] = useState<VueFils>({ quoi: 'niveau' });
  const [temps, setTemps] = useState(1);
  const [loin, setLoin] = useState<'etape' | 'objectifs' | null>(null);
  const [touche, setTouche] = useState(false);

  useEffect(() => {
    const [r, f] = [racine.current, fond.current];
    if (!vivante || !r || !f) return undefined;
    const toile = document.createElement('canvas');
    f.replaceChildren(toile);
    const s = creerSceneFils(r, toile, donnees, calme);
    if (!s) return undefined;
    s.surTemps.fn = (t) => setTemps(Math.round(t * 1000) / 1000);
    const tailles = typeof ResizeObserver === 'function' ? new ResizeObserver(s.mesure) : null;
    for (const e of [r, r.querySelector('[data-mots]')]) if (e) tailles?.observe(e);
    void document.fonts?.ready.then(s.mesure);
    s.va({ quoi: 'niveau' });
    if (donnees.etapes.length > 0 && !calme()) {
      s.temps(0, 1);
      s.horloge.attends(900, () => s.temps(1, CHEMIN_MS), 'chemin');
    }
    setScene(s);
    return () => {
      tailles?.disconnect();
      s.fini();
      f.replaceChildren();
      setScene(null);
    };
  }, [vivante, donnees]);

  const titre = useRef<HTMLHeadingElement>(null);
  const change = useRef(false);
  const aller = (v: VueFils) => {
    scene?.horloge.oublie('chemin');
    change.current = v.quoi !== ici.quoi || (v.quoi !== 'badges' && ici.quoi !== 'badges');
    setLoin(null);
    setIci(v);
  };
  const cle = JSON.stringify(ici);
  useEffect(() => {
    if (!scene) return;
    scene.va(JSON.parse(cle) as VueFils);
    scene.mesure();
    if (change.current) titre.current?.focus({ preventScroll: true });
    change.current = false;
  }, [scene, cle]);
  const retour = useMemo(() => ['etape', 'route', 'famille'].includes(ici.quoi), [ici.quoi]);
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (loin) setLoin(null);
      else if (retour) setIci({ quoi: 'niveau' });
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [loin, retour]);

  if (!vivante) return children;
  const lieu: Lieu = ici.quoi === 'badges' ? 'badges' : 'niveau';
  const etape = donnees.etapes.findLast((e) => e.t <= temps + 0.0005);
  const auPresent = temps > 0.995;
  const jour = FORMAT.format(new Date(donnees.debut + temps * (donnees.fin - donnees.debut)));
  const date = auPresent ? COPY['maitrises.scene.aujourdhui'] : jour;
  const nomAlors = auPresent ? vue.nom : (etape?.niveau ?? COPY['maitrises.niveau.aucun']);
  const p = donnees.prochaine;
  const f = ici.quoi === 'famille' ? vue.familles[ici.i]! : null;
  const palier = ici.quoi === 'famille' ? f!.paliers[ici.palier - 1]! : null;
  const b = ici.quoi === 'badges' ? vue.badges[ici.i]! : null;
  const [preuve, suiteDuBadge] = b ? couper(b.phrase, b.gagne ? ',' : '.') : ['', ''];
  const bouton = (mot: string, v: VueFils | null, principal = true) =>
    v ? (
      <button
        type="button"
        className={principal ? 'fx-mt-s-principal' : 'fx-mt-s-plus'}
        onClick={() => aller(v)}
      >
        {mot}
      </button>
    ) : null;
  const feuille = (quoi: 'etape' | 'objectifs', mot: string) => (
    <button type="button" className="fx-mt-s-plus" onClick={() => setLoin(quoi)}>
      {mot}
    </button>
  );

  return (
    <>
      <div className="fx-mt-page">{children}</div>
      <div ref={racine} className="fx-mt-scene" data-vue={ici.quoi}>
        <div ref={fond} className="fx-mt-s-toile" aria-hidden="true" />
        <header className="fx-mt-s-tete" inert={loin !== null}>
          {retour ? (
            <button
              type="button"
              className="fx-mt-s-retour"
              aria-label={COPY['maitrises.niveau.titre']}
              onClick={() => aller({ quoi: 'niveau' })}
            >
              <svg viewBox="0 0 16 16" width="19" height="19" aria-hidden="true">
                <path d="M10 3L5 8l5 5" />
              </svg>
            </button>
          ) : null}
          <nav className="fx-mt-s-lieux" aria-label={COPY['maitrises.titre']}>
            {(['niveau', 'badges'] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-current={lieu === l ? 'page' : undefined}
                onClick={() =>
                  lieu !== l && aller(l === 'badges' ? { quoi: l, i: 0 } : { quoi: 'niveau' })
                }
              >
                {COPY[l === 'badges' ? 'maitrises.badges' : 'maitrises.niveau.titre']}
              </button>
            ))}
          </nav>
        </header>

        {/* What he touches on the image ; the stage gives each its place. */}
        <div className="fx-mt-s-surface" inert={loin !== null}>
          {vue.familles.map((x, i) => {
            const v = donnees.vises[i];
            return (
              <button
                key={x.id}
                type="button"
                data-fam=""
                className="fx-mt-s-fam"
                aria-label={`${x.nom}. ${x.points}`}
                onClick={() => {
                  const n = x.paliers.filter((q) => q.etat === 'gagne').length;
                  aller({ quoi: 'famille', i, palier: Math.min(2, n + 1) });
                }}
              >
                <span>
                  {x.nom}
                  {ici.quoi === 'etape' && v ? (
                    <b data-vise="">
                      {COPY['maitrises.scene.a'].replace('{verbe}', COPY[`maitrises.verbe.${v}`])}
                    </b>
                  ) : ici.quoi === 'niveau' ? (
                    <>
                      <b data-si="1">{COPY['maitrises.palier.1']}</b>
                      <b data-si="2">{COPY['maitrises.palier.2']}</b>
                    </>
                  ) : null}
                </span>
              </button>
            );
          })}
          {f ? (
            <>
              <span data-zone="" className="fx-mt-s-zone">
                {COPY['maitrises.zone.dans']}
              </span>
              <span data-zone="" className="fx-mt-s-zone">
                {COPY['maitrises.palier.apres']}
              </span>
              {f.paliers.map((q, k) => (
                <button
                  key={q.rang}
                  type="button"
                  data-pal=""
                  className="fx-mt-s-pal"
                  data-etat={q.etat}
                  aria-pressed={palier === q}
                  onClick={() =>
                    ici.quoi === 'famille' && setIci({ quoi: 'famille', i: ici.i, palier: k + 1 })
                  }
                >
                  <b>{q.romain}</b>
                  <span>{q.nom}</span>
                </button>
              ))}
            </>
          ) : null}
          {b
            ? vue.badges.map((x, i) => (
                <button
                  key={x.id}
                  type="button"
                  data-med=""
                  className="fx-mt-s-med"
                  aria-pressed={x === b}
                  onClick={() => aller({ quoi: 'badges', i })}
                >
                  <span>{x.nom}</span>
                </button>
              ))
            : null}
        </div>
        {ici.quoi === 'route' ? (
          <ol role="list" className="fx-mt-s-surface">
            {vue.route.map((n) => (
              <li key={n.id} data-niv="" className="fx-mt-s-niv" data-etat={n.etat}>
                {n.nom}
                <small>{n.mots}</small>
              </li>
            ))}
          </ol>
        ) : null}

        <div className="fx-mt-s-mots" data-mots="" inert={loin !== null}>
          {ici.quoi === 'niveau' && donnees.etapes.length > 0 ? (
            <div className="fx-mt-s-temps">
              <p>
                <span>{COPY[touche ? 'maitrises.scene.ouvrir' : 'maitrises.scene.temps']}</span>
                <b>{date}</b>
              </p>
              <div>
                <input
                  type="range"
                  min={0}
                  max={1000}
                  step={5}
                  value={Math.round(temps * 1000)}
                  style={{ ['--v' as string]: temps }}
                  aria-label={COPY['maitrises.scene.remonter']}
                  aria-valuetext={`${date.replace(/\.$/, '')}. ${nomAlors}`}
                  onChange={(e) => {
                    scene?.horloge.oublie('chemin');
                    setTouche(true);
                    scene?.temps(Number(e.target.value) / 1000, 200);
                  }}
                />
                <span aria-hidden="true">
                  {donnees.etapes.map((e) => (
                    <i
                      key={e.date}
                      style={{ left: `${e.t * 100}%` }}
                      data-passe={e.t <= temps + 0.001 ? '' : undefined}
                      data-niveau={e.estNiveau ? '' : undefined}
                    />
                  ))}
                </span>
              </div>
            </div>
          ) : null}
          <div
            className="fx-mt-s-moment"
            key={ici.quoi === 'badges' ? cle : ici.quoi === 'famille' ? `f${ici.i}` : ici.quoi}
          >
            {ici.quoi === 'niveau' ? (
              <>
                <p className="fx-mt-s-sur">
                  {auPresent
                    ? COPY['maitrises.titre']
                    : COPY['maitrises.scene.le'].replace('{date}', jour)}
                </p>
                <h1 ref={titre} tabIndex={-1} className="fx-mt-s-nom">
                  {nomAlors}
                </h1>
                <p className="fx-mt-s-dit" data-tient="">
                  {auPresent ? (
                    (vue.gagne ?? COPY['maitrises.scene.huit-fils'])
                  ) : etape ? (
                    <>
                      <strong>{COPY['maitrises.scene.le'].replace('{date}', etape.date)}</strong>{' '}
                      {etape.dit}
                    </>
                  ) : null}
                </p>
                <div className="fx-mt-s-actions">
                  {bouton(COPY['maitrises.scene.prochaine'], p ? { quoi: 'etape' } : null)}
                  {bouton(COPY['maitrises.route'], { quoi: 'route' }, !p)}
                </div>
              </>
            ) : ici.quoi === 'etape' && p ? (
              <>
                <p className="fx-mt-s-sur">{COPY['maitrises.scene.prochaine']}</p>
                <h1 ref={titre} tabIndex={-1} className="fx-mt-s-titre">
                  {p.nom}
                </h1>
                <p className="fx-mt-s-dit">{p.reste ?? p.capture}</p>
                {vue.revisionsArretees && donnees.vises.includes(2) ? (
                  <p className="fx-mt-s-note">{COPY['maitrises.revisions-arretees']}</p>
                ) : p.reste && p.capture ? (
                  <p className="fx-mt-s-note">{p.capture}</p>
                ) : null}
                <div className="fx-mt-s-actions">
                  <Link className="fx-mt-s-principal" href="/formation">
                    {COPY['miroir.retour-formation']}
                  </Link>
                  {feuille('etape', COPY['scene.loin'])}
                </div>
              </>
            ) : ici.quoi === 'route' ? (
              <>
                <h1 ref={titre} tabIndex={-1} className="fx-mt-s-titre">
                  {COPY['maitrises.route']}
                </h1>
                <p className="fx-mt-s-dit">{COPY['maitrises.niveau.sommet']}</p>
                <p className="fx-mt-s-note">{COPY['maitrises.pied']}</p>
                <div className="fx-mt-s-actions">
                  {bouton(COPY['maitrises.scene.prochaine'], p ? { quoi: 'etape' } : null)}
                </div>
              </>
            ) : f && palier && ici.quoi === 'famille' ? (
              <>
                <p className="fx-mt-s-sur">{f.mots}</p>
                <h1 ref={titre} tabIndex={-1} className="fx-mt-s-titre">
                  {f.nom}
                </h1>
                <p className="fx-mt-s-dit" aria-live="polite">
                  <strong>
                    {palier.romain} {palier.nom}.
                  </strong>{' '}
                  {point(palier.mots)}{' '}
                  {palier.etat === 'vise' ? <strong>{COPY['maitrises.palier.vise']}</strong> : null}
                </p>
                <div className="fx-mt-s-actions">
                  {f.objectifs.length > 0
                    ? feuille('objectifs', COPY['maitrises.famille.objectifs'])
                    : null}
                </div>
              </>
            ) : b ? (
              <>
                <h1 ref={titre} tabIndex={-1} className="fx-mt-s-titre">
                  {b.nom}
                </h1>
                <p className="fx-mt-s-dit">
                  <strong>{preuve}</strong>
                  {suiteDuBadge}
                </p>
              </>
            ) : null}
          </div>
        </div>
        {loin ? (
          <Feuille
            titre={
              loin === 'etape'
                ? COPY['maitrises.scene.prochaine']
                : COPY['maitrises.famille.objectifs']
            }
            fermer={() => setLoin(null)}
          >
            {loin === 'objectifs' ? (
              <ul role="list">
                {f?.objectifs.map((o) => (
                  <li key={o}>{typographier(o)}</li>
                ))}
              </ul>
            ) : (
              <>
                {vue.prochaine ? <p>{vue.prochaine}</p> : null}
                {([1, 2] as const).map((k) => (
                  <div key={k}>
                    <h3>{COPY[`maitrises.palier.${k}`]}</h3>
                    <p>{COPY[`maitrises.palier.${k}.regle`]}</p>
                  </div>
                ))}
                <p>{COPY['maitrises.pied']}</p>
              </>
            )}
          </Feuille>
        ) : null}
      </div>
    </>
  );
}

const point = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
/** « Gagné le 11 févr., par… », « Pas encore. Dire… »: its head in bold, as on the page. */
export function couper(phrase: string, signe: string): readonly [string, string] {
  // « févr., »: the point of a month is not the end of a sentence, so the comma is looked for, then the full stop.
  const i = phrase.indexOf(signe);
  return i < 0 ? ['', phrase] : [phrase.slice(0, i + 1), phrase.slice(i + 1)];
}

function Feuille({
  titre,
  fermer,
  children,
}: {
  titre: string;
  fermer: () => void;
  children: ReactNode;
}) {
  const croix = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const rend = document.activeElement;
    croix.current?.focus({ preventScroll: true });
    return () => {
      if (rend instanceof HTMLElement) rend.focus({ preventScroll: true });
    };
  }, []);
  return (
    <>
      <div className="fx-mt-s-ombre" aria-hidden="true" onClick={fermer} />
      <div className="fx-mt-s-feuille" role="dialog" aria-modal="true" aria-label={titre}>
        <div className="fx-mt-s-feuille-tete">
          <span aria-hidden="true">{titre}</span>
          <button ref={croix} type="button" aria-label={COPY['scene.loin.fermer']} onClick={fermer}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path d="M4 4l12 12M16 4L4 16" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
