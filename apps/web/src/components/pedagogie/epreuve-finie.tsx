'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import {
  Actions,
  Ecran,
  Etiquettes,
  Mots,
  pourCent,
  remplir,
} from '@/components/pedagogie/epreuve-mots';
import { Feuille } from '@/components/pedagogie/salle-de-question';
import { SalleDesCorrections } from '@/components/pedagogie/salle-des-corrections';
import type { Regie } from '@/components/pedagogie/scene/epreuve';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import type { FinDeLEpreuve, MatinFini, ObjectifVu } from '@/lib/pedagogie/epreuve/fin';
import { minutage } from '@/lib/pedagogie/minutage';

/** After the last act: how his mornings went, what he can do, then his badge, or where to go back. */
type Ecran_ =
  | { readonly quoi: 'matin'; readonly n: number }
  | { readonly quoi: 'objectifs' | 'fin' };

export function EpreuveFinie({
  fin,
  regie,
  numero,
  repasser,
  revisionsActives,
  suite,
  dejaVue,
}: {
  fin: FinDeLEpreuve;
  regie: Regie | null;
  numero: number;
  repasser: (() => void) | null;
  revisionsActives: boolean;
  suite: string;
  /** He comes back to an exam finished before: its last screen first. */
  dejaVue: boolean;
  revoir: () => void;
}) {
  const [ici, setIci] = useState<Ecran_>(dejaVue ? { quoi: 'fin' } : { quoi: 'matin', n: 0 });
  const [preuve, setPreuve] = useState<ObjectifVu | null>(null);
  const [corrections, setCorrections] = useState(false);
  const fermer = useCallback(() => setPreuve(null), []);
  const m = ici.quoi === 'matin' ? fin.matins[ici.n]! : null;
  useEffect(() => {
    if (!regie) return;
    if (ici.quoi === 'matin') {
      const x = fin.matins[ici.n]!;
      regie.pose({ scene: 'bilan', matin: x.vue, tenu: x.ecart === null && !x.rien });
    } else if (ici.quoi === 'objectifs') regie.pose({ scene: 'objectifs' });
    else regie.pose({ scene: 'badge', rayons: fin.rayons, acquis: fin.objectifs.map((o) => o.acquis), gagne: fin.reussie }); // prettier-ignore
  }, [regie, ici, fin]);
  // The room of his answers stands in the same sheet, and its first line had set the height of the image: closed, the place is read
  // again, or his badge stays as small as it was under a question.
  useEffect(() => {
    if (!corrections) regie?.mesurer(700);
  }, [regie, corrections]);

  const corriger = fin.corrections.length
    ? { dit: COPY['epreuve.corrigees'], faire: () => setCorrections(true) }
    : undefined;
  return (
    <>
      {m ? (
        <Mots cle={`fin-matin-${(ici as { n: number }).n}`} regie={regie}>
          <Verdict
            m={m}
            suite={() => {
              const n = (ici as { n: number }).n + 1;
              setIci(n < fin.matins.length ? { quoi: 'matin', n } : { quoi: 'objectifs' });
            }}
          />
          <Etiquettes matin={m.vue} />
        </Mots>
      ) : null}
      {ici.quoi === 'objectifs' ? (
        <Mots cle="objectifs" regie={regie}>
          <Ecran sur={COPY['epreuve.objectifs.sur']} titre={COPY['epreuve.objectifs']}>
            <ol className="fx-ep-objectifs">
              {fin.objectifs.map((o, i) => (
                <li key={o.id} style={{ ['--i' as string]: i }}>
                  <button
                    type="button"
                    data-acquis={o.acquis ? '' : undefined}
                    onClick={() => setPreuve(o)}
                  >
                    <span>{typographier(o.texte)}</span>
                    <em>{COPY[o.acquis ? 'epreuve.acquis' : 'epreuve.pas-encore']}</em>
                  </button>
                </li>
              ))}
            </ol>
            <Actions dit={COPY['etape.continuer']} pret faire={() => setIci({ quoi: 'fin' })} />
          </Ecran>
        </Mots>
      ) : null}
      {ici.quoi === 'fin' ? (
        <Mots cle="badge" regie={regie}>
          {fin.reussie ? (
            <Badge fin={fin} numero={numero} suite={suite} corriger={corriger} />
          ) : (
            <Reprises fin={fin} repasser={repasser} suite={suite} corriger={corriger} />
          )}
        </Mots>
      ) : null}
      <Feuille
        titre={COPY[preuve?.acquis ? 'epreuve.acquis' : 'epreuve.pas-encore']}
        ouverte={preuve !== null}
        fermer={fermer}
      >
        {preuve ? <Preuve o={preuve} fin={fin} /> : null}
      </Feuille>
      {corrections ? (
        <SalleDesCorrections
          corrections={fin.corrections}
          revisionsActives={revisionsActives}
          fermer={() => setCorrections(false)}
        />
      ) : null}
    </>
  );
}

/** One morning, told by its plan: the result is said to change nothing. */
function direLeMatin({
  vue,
  ecart,
  rien,
  gagne,
}: MatinFini): readonly [titre: string, dit: string] {
  const p = vue.plan!;
  const h = COPY[`epreuve.heure.${p.heure}`].toLowerCase();
  const agit = COPY[p.sens === 'achat' ? 'epreuve.j-achete' : 'epreuve.je-vends'];
  if (ecart) {
    const dit = remplir(`epreuve.fin.${ecart}.dit`, { agit });
    return [
      COPY[`epreuve.fin.${ecart}`],
      // A gain got by leaving his plan: said once, where he could believe it.
      gagne && ecart !== 'coupe' ? `${dit} ${COPY['epreuve.fin.gagne']}` : dit,
    ];
  }
  if (rien) return [COPY['epreuve.fin.attendu'], COPY['epreuve.fin.rien.dit']];
  const tour = vue.tours[0];
  if (!tour) return [COPY['epreuve.fin.attendu'], remplir('epreuve.fin.attendu.dit', { h })];
  return tour.sortie?.raison === 'stop'
    ? [COPY['epreuve.fin.perdu'], remplir('epreuve.fin.perdu.dit', { r: pourCent(p.risque) })]
    : [COPY['epreuve.fin.tenu'], COPY['epreuve.fin.tenu.dit']];
}

function Verdict({ m, suite }: { m: MatinFini; suite: () => void }) {
  const [titre, dit] = direLeMatin(m);
  const tenu = m.ecart === null;
  const vu = (m.dit === 'suivi') === tenu;
  const sur = m.rien
    ? 'fin.rien'
    : tenu
      ? vu
        ? 'fin.suivi'
        : 'fin.suivi.pas-vu'
      : vu
        ? 'fin.ecart.vu'
        : 'fin.ecart';
  return (
    <Ecran sur={COPY[`epreuve.${sur}`]} titre={titre} dit={{ texte: dit }}>
      <p className="fx-scene-source">
        {typographier(remplir('epreuve.fin.marche', { nom: m.nom }))}
      </p>
      <Actions dit={COPY['etape.continuer']} pret faire={suite} />
    </Ecran>
  );
}

function Preuve({ o, fin }: { o: ObjectifVu; fin: FinDeLEpreuve }) {
  const etats = { juste: 'epreuve.objectif.juste', devine: 'epreuve.objectif.devine', 'a-revoir': 'epreuve.objectif.a-revoir' } as const; // prettier-ignore
  const rate = fin.matins.find((m) => m.ecart);
  return (
    <>
      <p>{typographier(o.texte)}</p>
      <dl className="fx-ep-preuve">
        {o.questions.map((q) => (
          <div key={q.n}>
            <dt>{remplir('epreuve.objectif.question', { n: q.n })}</dt>
            <dd>{typographier(COPY[etats[q.etat]])}</dd>
          </div>
        ))}
        {o.gestes.map(({ geste, tenu }) => (
          <div key={geste}>
            <dt>{COPY[`epreuve.geste-nom.${geste}`]}</dt>
            <dd>
              {tenu
                ? COPY[geste === 'matin' ? 'epreuve.fin.suivi' : 'epreuve.objectif.juste']
                : geste === 'matin' && rate
                  ? typographier(direLeMatin(rate)[0])
                  : COPY[geste === 'matin' ? 'epreuve.fin.rien' : 'epreuve.objectif.a-revoir']}
            </dd>
          </div>
        ))}
      </dl>
      <p>{typographier(COPY['epreuve.objectif.regle'])}</p>
    </>
  );
}

type Corriger = { readonly dit: string; readonly faire: () => void } | undefined;

/** The badge is born under his eyes ; its drawing is its rule. */
function Badge({
  fin,
  numero,
  suite,
  corriger,
}: {
  fin: FinDeLEpreuve;
  numero: number;
  suite: string;
  corriger: Corriger;
}) {
  const pris = fin.matins.some((m) => m.vue.tours.length > 0);
  const tous = fin.objectifs.every((o) => o.acquis);
  return (
    <Ecran
      sur={remplir('epreuve.badge.sur', { n: numero })}
      titre={COPY['maitrises.badge.decide-seul']}
      dit={pris ? 'epreuve.badge.dit.prise' : 'epreuve.badge.dit.rien'}
    >
      <p className="fx-scene-source">
        {typographier(COPY[tous ? 'epreuve.badge.source.tous' : 'epreuve.badge.source.reste'])}
      </p>
      <Suite suite={suite} corriger={corriger} />
    </Ecran>
  );
}

/** Not yet: never a failure in large letters. One or two places to go back to, by their names. */
function Reprises({
  fin,
  repasser,
  suite,
  corriger,
}: {
  fin: FinDeLEpreuve;
  repasser: (() => void) | null;
  suite: string;
  corriger: Corriger;
}) {
  const n = fin.objectifs.filter((o) => o.acquis).length;
  const total = fin.objectifs.length;
  // Two mornings, and nothing to decide in either: there is no passage to see again for that, only another morning.
  const rien = fin.matins.length > 0 && fin.matins.every((m) => m.rien);
  const quand = COPY[repasser ? 'epreuve.reprises.source.ouverte' : 'epreuve.reprises.source'];
  const sur = n === 0 ? COPY['epreuve.reprises.sur.zero'] : remplir(n === 1 ? 'epreuve.reprises.sur.un' : 'epreuve.reprises.sur', { n, total }); // prettier-ignore
  return (
    <Ecran
      sur={sur}
      titre={
        COPY[
          fin.reprises.length > 1
            ? 'epreuve.reprises.deux'
            : fin.reprises.length === 1
              ? 'epreuve.reprises.un'
              : 'epreuve.reprises.matin'
        ]
      }
      {...(rien ? { dit: 'epreuve.reprises.matin.dit' as const } : {})}
    >
      <ol className="fx-ep-reprises">
        {fin.reprises.map((r) => (
          <li key={r.href}>
            <Link href={r.href}>
              <b>{typographier(r.carte)}</b>
              <span>
                {typeof r.quoi === 'number'
                  ? remplir('epreuve.reprises.question', { n: r.quoi })
                  : typographier(r.quoi)}
              </span>
            </Link>
            {r.video && r.seconde !== null ? (
              <Link
                href={r.video}
                className="fx-ep-minute"
                aria-label={COPY['carte.test.revoir-a'].replace(
                  '{temps}',
                  minutage(r.seconde * 1000),
                )}
              >
                {minutage(r.seconde * 1000)}
              </Link>
            ) : null}
          </li>
        ))}
      </ol>
      <p className="fx-scene-source">
        {typographier(
          fin.reprises.length > 0 ? `${COPY['epreuve.reprises.minute']} ${quand}` : quand,
        )}
      </p>
      {repasser ? (
        <Actions
          dit={COPY['epreuve.repasser']}
          pret
          faire={repasser}
          {...(corriger ? { autre: corriger } : {})}
        />
      ) : (
        <Suite suite={suite} corriger={corriger} />
      )}
    </Ecran>
  );
}

function Suite({ suite, corriger }: { suite: string; corriger: Corriger }) {
  return (
    <div className="fx-scene-actions">
      <Link href={suite} className="fx-scene-principal">
        {COPY['etape.continuer']}
      </Link>
      {corriger ? (
        <button type="button" className="fx-scene-plus" onClick={corriger.faire}>
          {corriger.dit}
        </button>
      ) : null}
    </div>
  );
}
