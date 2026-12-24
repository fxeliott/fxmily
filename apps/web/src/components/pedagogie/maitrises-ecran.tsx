import { ArrowRight, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

import { LumiereVivante } from '@/components/pedagogie/lumiere-vivante';
import { MaitrisesEnScene } from '@/components/pedagogie/maitrises-en-scene';
import { COPY } from '@/lib/pedagogie/copy';
import { PALIERS_FAMILLE } from '@/lib/pedagogie/maitrises';
import type { SceneDesMaitrises } from '@/lib/pedagogie/maitrises-scene';
import {
  FIN_DU_COURS,
  miniRelief,
  PLACES,
  PLAN_CONVERGENCE_PX,
  reglagesFamille,
} from '@/lib/pedagogie/maitrises-relief';

import {
  romain,
  type EtatPalier,
  type VueMaitrises,
  type VueNiveau,
} from '@/lib/pedagogie/maitrises-vue';

/**
 * « Tes maîtrises », drawn from the view only (`maitrises-vue.ts`): his level in large words, the horizon of the seven
 * levels, the eight families, each a living light whose crowd gathers on its plan as he wins its tiers (style A, « la
 * convergence » ; one light lives, the family he works next, the
 * others are their still image), the legend of the four marks, the badges, the foot. Every state is in the server's
 * page before any script and said in words (a mark is never the only carrier ; the light is a decor, hidden from a
 * reader) ; a family opens with the native `details`.
 */

/** The address of « Tes maîtrises ». */
export const ADRESSE_MAITRISES = '/formation/maitrises';

type Marque = EtatPalier;

/** One mark, the same vocabulary for levels, tiers and the legend: its shape carries the state, never its color. */
function Point({ etat, grand = false }: { etat: Marque; grand?: boolean }) {
  return (
    <span className="fx-mt-marque" aria-hidden="true">
      <span className={grand ? 'fx-mt-pt fx-mt-pt-grand' : 'fx-mt-pt'} data-etat={etat} />
    </span>
  );
}

/** The link to the page, the same on the entry and under a gain. */
export function LienMaitrises() {
  return (
    <Link href={ADRESSE_MAITRISES} className="fx-mt-lien">
      {COPY['maitrises.entree.lien']}
      <ArrowRight aria-hidden="true" size={16} />
    </Link>
  );
}

/** The small block of the entry, once the formation has begun: his level, the next step, the link, a small relief. */
export function NiveauEntree({ vue }: { vue: VueNiveau }) {
  return (
    <section className="fx-bloc fx-mt-entree" aria-labelledby="niveau-entree-titre">
      <div className="fx-mt-entree-texte">
        <h2 id="niveau-entree-titre" className="fx-mt-entree-titre">
          {COPY['maitrises.entree.niveau'].replace('{nom}', () => vue.nom)}
        </h2>
        {vue.prochaine ? <p className="fx-mt-entree-prochaine">{vue.prochaine}</p> : null}
        <LienMaitrises />
      </div>
      <svg
        className="fx-mt-mini"
        viewBox="0 0 100 80"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {miniRelief(vue.reliefs).map((l, k) => (
          <g key={k}>
            <path className="fx-mt-mini-masque" d={l.masque} />
            <path className="fx-mt-mini-ligne" d={l.ligne} />
            {l.crete ? <path className="fx-mt-mini-crete" d={l.crete} /> : null}
          </g>
        ))}
      </svg>
    </section>
  );
}

/** « Prochaine étape, Installé : il te reste … »: the head before the colon is set in bold. */
function Prochaine({ texte }: { texte: string }) {
  const coupe = texte.indexOf(' :');
  if (coupe < 0) return <p className="fx-mt-prochaine">{texte}</p>;
  return (
    <p className="fx-mt-prochaine">
      <strong>{texte.slice(0, coupe + 2)}</strong>
      {texte.slice(coupe + 2)}
    </p>
  );
}

const pourcent = (x: number) => `${x}%`;

function Famille({
  f,
  i,
  vivante,
}: {
  f: VueMaitrises['familles'][number];
  i: number;
  /** The family he works next: its light lives ; the others are its still image. */
  vivante: boolean;
}) {
  const gagnes = f.paliers.filter((p) => p.etat === 'gagne').length;
  return (
    <li className="fx-mt-rang" style={{ '--i': i } as CSSProperties}>
      <details className="fx-mt-famille" data-famille={f.id}>
        <summary>
          <span className="fx-mt-qui">
            <span className="fx-mt-famille-nom">{f.nom}</span>
            <span className="fx-mt-famille-mots">{f.mots}</span>
          </span>
          <span className="fx-mt-ligne">
            <span className="fx-mt-dessin">
              {/* A new state (a tier won, the family worked next) draws a new canvas: its settings are read once. */}
              <LumiereVivante
                key={`${gagnes}-${vivante}`}
                className="fx-mt-lumiere"
                immobile={!vivante}
                reglages={reglagesFamille(gagnes)}
              />
              <span className="fx-mt-points" role="img" aria-label={f.points}>
                {f.paliers.map((p) => (
                  <span
                    key={p.rang}
                    className="fx-mt-pt"
                    data-etat={p.etat}
                    data-rang={p.rang}
                    style={{ left: pourcent(PLACES[p.rang]), top: `${PLAN_CONVERGENCE_PX}px` }}
                  />
                ))}
              </span>
            </span>
          </span>
          <ChevronDown className="fx-mt-chevron" aria-hidden="true" size={20} />
        </summary>
        <div className="fx-mt-famille-corps">
          {f.objectifs.length > 0 ? (
            <>
              <h3>{COPY['maitrises.famille.objectifs']}</h3>
              <ul role="list" className="fx-mt-objectifs">
                {f.objectifs.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </>
          ) : null}
          <h3>{COPY['maitrises.famille.paliers']}</h3>
          <ol role="list" className="fx-mt-paliers">
            {f.paliers.map((p) => (
              <li key={p.rang} data-etat={p.etat}>
                <Point etat={p.etat} />
                <span className="fx-mt-palier-nom">
                  {p.romain} {p.nom}
                </span>
                <span className="fx-mt-palier-mots">
                  {p.mots}
                  {p.etat === 'vise' ? (
                    <span className="fx-mt-palier-vise">{COPY['maitrises.palier.vise']}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </details>
    </li>
  );
}

/** Each badge's mark: thin lines of light around one point, lit when the badge is won. */
const EMBLEMES: Record<string, { traits: ReactNode; cx: number; cy: number }> = {
  'certitude-juste': {
    traits: (
      <>
        <circle className="fx-mt-em-trait" cx="28" cy="28" r="19" />
        <circle className="fx-mt-em-trait fx-mt-em-fin" cx="28" cy="28" r="11" />
        <path className="fx-mt-em-trait" d="M28 3v5M28 48v5M3 28h5M48 28h5" />
      </>
    ),
    cx: 28,
    cy: 28,
  },
  'erreur-localisee': {
    traits: (
      <>
        <path className="fx-mt-em-trait" d="M5 10 C 17 10, 21 20, 25 28 S 33 40, 39 40" />
        <circle className="fx-mt-em-trait" cx="40" cy="40" r="9" />
        <path className="fx-mt-em-trait fx-mt-em-fin" d="M5 20 C 15 22, 19 30, 22 36" />
      </>
    ),
    cx: 40,
    cy: 40,
  },
  'regard-neuf': {
    traits: (
      <>
        <path className="fx-mt-em-trait" d="M22 15 A 14 14 0 0 1 22 41" />
        <path className="fx-mt-em-trait fx-mt-em-fin" d="M31 7 A 24 24 0 0 1 31 49" />
        <path className="fx-mt-em-trait fx-mt-em-fin" d="M40 2 A 32 32 0 0 1 40 54" />
      </>
    ),
    cx: 13,
    cy: 28,
  },
  // The badge of the exam: a ring, the strands that meet in him, the one line that leaves.
  'decide-seul': {
    traits: (
      <>
        <circle className="fx-mt-em-trait" cx="28" cy="28" r="19" />
        <path
          className="fx-mt-em-trait fx-mt-em-fin"
          d="M12 18 C 19 20, 23 27, 28 28 M12 38 C 19 36, 23 29, 28 28"
        />
        <path className="fx-mt-em-trait" d="M28 28h25" />
      </>
    ),
    cx: 28,
    cy: 28,
  },
};

function Badge({ b }: { b: VueMaitrises['badges'][number] }) {
  const em = EMBLEMES[b.id]!;
  const coupe = b.gagne ? b.phrase.indexOf(',') : -1;
  return (
    <li className="fx-mt-badge" data-gagne={b.gagne ? 'oui' : 'non'}>
      <svg className="fx-mt-em" viewBox="0 0 56 56" aria-hidden="true" focusable="false">
        {em.traits}
        {b.gagne ? (
          <>
            <circle className="fx-mt-em-halo" cx={em.cx} cy={em.cy} r="12" />
            <circle className="fx-mt-em-coeur" cx={em.cx} cy={em.cy} r="4.5" />
            <circle className="fx-mt-em-eclat" cx={em.cx} cy={em.cy} r="1.6" />
          </>
        ) : (
          <circle className="fx-mt-em-vide" cx={em.cx} cy={em.cy} r="3.5" />
        )}
      </svg>
      <div>
        <h3 className="fx-mt-badge-nom">{b.nom}</h3>
        <p className="fx-mt-badge-phrase">
          {coupe > 0 ? (
            <>
              <strong>{b.phrase.slice(0, coupe + 1)}</strong>
              {b.phrase.slice(coupe + 1)}
            </>
          ) : (
            b.phrase
          )}
        </p>
      </div>
    </li>
  );
}

/** The page, and the scene that takes its place once the app is alive ; without `scene`, the page alone. */
export function TesMaitrises({
  vue,
  scene,
}: {
  vue: VueMaitrises;
  scene?: SceneDesMaitrises | undefined;
}) {
  const page = <PageDesMaitrises vue={vue} />;
  return scene ? (
    <MaitrisesEnScene vue={vue} scene={scene}>
      {page}
    </MaitrisesEnScene>
  ) : (
    page
  );
}

function PageDesMaitrises({ vue }: { vue: VueMaitrises }) {
  const prochain = vue.route.findIndex((n) => n.etat === 'pas-encore');
  // One light lives on the screen: the family he works next, the first asked for his next level ; none asked, none lives.
  const vivante = vue.familles.findIndex((f) => f.paliers.some((p) => p.etat === 'vise'));
  return (
    <div className="fx-mt">
      <section className="fx-mt-heros" aria-labelledby="maitrises-niveau">
        <h1 id="maitrises-titre" className="fx-mt-h1">
          {COPY['maitrises.titre']}
        </h1>
        <h2 id="maitrises-niveau" className="fx-mt-surtitre">
          {COPY['maitrises.niveau.titre']}
        </h2>
        <p className="fx-mt-nom" data-atteint={vue.atteint ? 'oui' : 'non'}>
          {vue.nom}
        </p>
        {vue.gagne ? (
          <p className="fx-mt-preuve">
            <Point etat="gagne" />
            <span>{vue.gagne}</span>
          </p>
        ) : null}
        {vue.prochaine ? <Prochaine texte={vue.prochaine} /> : null}
        {vue.revisionsArretees ? (
          <p className="fx-mt-note">{COPY['maitrises.revisions-arretees']}</p>
        ) : null}
        <p className="fx-mt-sommet">{COPY['maitrises.niveau.sommet']}</p>
      </section>
      <div className="fx-mt-paysage">
        <section className="fx-mt-section" aria-labelledby="maitrises-route">
          <h2 id="maitrises-route" className="fx-mt-surtitre">
            {COPY['maitrises.route']}
          </h2>
          <ol role="list" className="fx-mt-route" aria-label={COPY['maitrises.route']}>
            {vue.route.map((n, i) => (
              <li key={n.id} data-etat={n.etat} style={{ '--i': i } as CSSProperties}>
                <Point
                  etat={
                    n.etat === 'actuel' || n.etat === 'atteint'
                      ? 'gagne'
                      : n.etat === 'apres'
                        ? 'apres'
                        : i === prochain
                          ? 'vise'
                          : 'pas-encore'
                  }
                  grand={n.etat === 'actuel'}
                />
                <span className="fx-mt-route-nom">{n.nom}</span>
                <span className="fx-mt-route-mots">{n.mots}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="fx-mt-section" aria-labelledby="maitrises-familles">
          <h2 id="maitrises-familles" className="fx-mt-surtitre">
            {COPY['maitrises.familles']}
          </h2>
          <div className="fx-mt-rl">
            <div className="fx-mt-tete" aria-hidden="true">
              <span className="fx-mt-tete-ligne">
                <span
                  className="fx-mt-zone"
                  style={{ left: 0, right: pourcent(100 - FIN_DU_COURS + 3) }}
                >
                  {COPY['maitrises.zone.dans']}
                </span>
                <span className="fx-mt-zone" style={{ left: pourcent(FIN_DU_COURS + 3), right: 0 }}>
                  {COPY['maitrises.palier.apres']}
                </span>
                {PALIERS_FAMILLE.map((p) => (
                  <span
                    key={p.rang}
                    className="fx-mt-tete-pal"
                    data-loin={p.calcule ? 'non' : 'oui'}
                    style={{ left: pourcent(PLACES[p.rang]) }}
                  >
                    <b>{romain(p.rang)}</b>
                    <span>{COPY[`maitrises.palier.${p.rang}`]}</span>
                  </span>
                ))}
              </span>
            </div>
            <ul role="list" className="fx-mt-familles">
              {vue.familles.map((f, i) => (
                <Famille key={f.id} f={f} i={i} vivante={i === vivante} />
              ))}
            </ul>
          </div>
          <ul role="list" className="fx-mt-legende">
            <li>
              <Point etat="gagne" />
              {COPY['maitrises.legende.gagne']}
            </li>
            <li>
              <Point etat="vise" />
              {COPY['maitrises.legende.vise']}
            </li>
            <li>
              <Point etat="pas-encore" />
              {COPY['maitrises.route.pas-encore']}
            </li>
            <li>
              <Point etat="apres" />
              {COPY['maitrises.palier.apres']}
            </li>
          </ul>
        </section>
      </div>
      <section className="fx-mt-section fx-mt-section-badges" aria-labelledby="maitrises-badges">
        <h2 id="maitrises-badges" className="fx-mt-surtitre">
          {COPY['maitrises.badges']}
        </h2>
        <ul role="list" className="fx-mt-badges">
          {vue.badges.map((b) => (
            <Badge key={b.id} b={b} />
          ))}
        </ul>
      </section>
      <p className="fx-mt-pied">{COPY['maitrises.pied']}</p>
    </div>
  );
}
