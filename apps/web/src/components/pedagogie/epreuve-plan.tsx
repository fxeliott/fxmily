'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { garderBrouillon, lireBrouillon } from '@/components/pedagogie/brouillon-onglet';
import {
  Actions,
  Ecran,
  Etiquettes,
  Mots,
  Plan as PlanEcrit,
  pourCent,
  remplir,
  Texte,
} from '@/components/pedagogie/epreuve-mots';
import type { Regie } from '@/components/pedagogie/scene/epreuve';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import {
  estLoin,
  HEURES,
  LIGNE_MAX,
  LIGNE_MIN,
  RISQUES,
  STOP_MAX,
  STOP_MIN,
  type Heure,
  type Plan,
  type Sens,
} from '@/lib/pedagogie/epreuve/regles';
import type { VueDuMatin } from '@/lib/pedagogie/epreuve/vue';

/**
 * His plan, written with his hand on the market: his place and his side, his stop and what it costs, his hour. It stays in this
 * tab until he opens the session ; then it leaves once, whole, and nothing can change it.
 */
type Pas = 'endroit' | 'stop' | 'heure' | 'ecrit';
type Brouillon = {
  readonly sens: Sens | null;
  readonly ligne: number;
  readonly tire: boolean;
  /** He was told his line stands out of reach, and kept it. */
  readonly garde: boolean;
  readonly stop: number | null;
  readonly risque: number | null;
  readonly heure: Heure | null;
};
const CRAN = 25;
const cote = (s: Sens | null) => (s === 'vente' ? 1 : -1);

function lire(cle: string, neuf: Brouillon): Brouillon {
  try {
    const lu = JSON.parse(lireBrouillon(cle) ?? 'null') as Partial<Brouillon> | null;
    return lu && typeof lu.ligne === 'number' ? { ...neuf, ...lu } : neuf;
  } catch {
    return neuf;
  }
}

export function JeuDuPlan({
  matin,
  regie,
  risqueDeLaCarte,
  cle,
  ecrit,
  pied,
}: {
  matin: VueDuMatin;
  regie: Regie | null;
  risqueDeLaCarte: number | null;
  cle: string;
  ecrit: (p: Plan) => void;
  pied: ReactNode;
}) {
  const prix = matin.prix;
  const [b, setB] = useState<Brouillon>(
    () =>
    lire(cle, { sens: null, ligne: prix + 300, tire: false, garde: false, stop: null, risque: risqueDeLaCarte, heure: null }), // prettier-ignore
  );
  const [pas, setPas] = useState<Pas>('endroit');
  const [choisitLeRisque, setChoisitLeRisque] = useState(false);
  const poser = (x: Partial<Brouillon>) =>
    setB((v) => {
      const neuf = { ...v, ...x };
      garderBrouillon(cle, JSON.stringify(neuf));
      return neuf;
    });

  const { ligne, stop, heure } = b;
  useEffect(() => {
    regie?.pose({
      scene: 'plan',
      matin,
      plan: { ligne, stop: pas === 'endroit' ? null : stop, heure: pas === 'endroit' || pas === 'stop' || !heure ? null : HEURES[heure] }, // prettier-ignore
      tout: pas === 'ecrit',
    });
  }, [regie, matin, ligne, stop, heure, pas]);

  const va = COPY[ligne > prix ? 'epreuve.monte' : 'epreuve.descend'];
  const agit = COPY[b.sens === 'vente' ? 'epreuve.je-vends' : 'epreuve.j-achete'];
  const loin = estLoin(ligne, prix);
  const mettreLaLigne = (v: number) => {
    const ecart = Math.max(LIGNE_MIN, Math.min(LIGNE_MAX, Math.abs(v - prix)));
    poser({ ligne: Math.round(prix + (v >= prix ? ecart : -ecart)), tire: true, garde: false, stop: null }); // prettier-ignore
  };
  const mettreLeStop = (v: number) => {
    const c = cote(b.sens);
    const ecart = Math.max(STOP_MIN, Math.min(STOP_MAX, (v - ligne) * c));
    poser({ stop: Math.round(ligne + c * ecart) });
  };

  if (pas === 'endroit')
    return (
      <Mots cle="endroit" regie={regie} change={loin ? 'loin' : ''}>
        <Ecran
          sur={matin.n > 0 ? COPY['epreuve.second.sur'] : COPY['epreuve.plan.sur']}
          titre={COPY['epreuve.endroit']}
          apres={pied}
          dit={{
            texte: !b.tire
              ? `${matin.n > 0 ? `${COPY['epreuve.second']} ` : ''}${COPY['epreuve.endroit.tire']}`
              : loin && !b.garde
                ? COPY['epreuve.loin']
                : remplir('epreuve.endroit.dit', { va, agit: b.sens ? agit : '…' }),
          }}
        >
          {loin && !b.garde ? (
            <Actions dit={COPY['epreuve.loin.garder']} pret faire={() => poser({ garde: true })} />
          ) : (
            <>
              <div
                className="fx-ep-puces"
                data-deux=""
                role="group"
                aria-label={COPY['epreuve.endroit']}
              >
                {(['achat', 'vente'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={b.sens === s}
                    onClick={() =>
                      poser({ sens: s, stop: b.sens === s ? b.stop : null, tire: true })
                    }
                  >
                    {COPY[`epreuve.${s}`]}
                    <small>{COPY[`epreuve.${s}.dit`]}</small>
                  </button>
                ))}
              </div>
              <Actions
                dit={COPY['etape.continuer']}
                pret={b.tire && b.sens !== null}
                faire={() => {
                  if (b.stop === null) poser({ stop: ligne + cote(b.sens) * 200 });
                  setPas('stop');
                }}
              />
            </>
          )}
        </Ecran>
        <Etiquettes>
          <Poignee
            nom="ligne"
            dit={COPY['epreuve.endroit.nom']}
            regie={regie}
            valeur={ligne}
            mettre={mettreLaLigne}
            lu={COPY[ligne > prix ? 'epreuve.dessus' : 'epreuve.dessous']}
          />
        </Etiquettes>
      </Mots>
    );

  if (pas === 'stop')
    return (
      <Mots cle="stop" regie={regie} change={String(choisitLeRisque || !b.risque)}>
        <Ecran
          sur={COPY['epreuve.plan.sur']}
          titre={COPY['epreuve.stop']}
          dit="epreuve.stop.dit"
          apres={pied}
        >
          {b.risque && !choisitLeRisque ? (
            <p className="fx-scene-dit">
              <Texte
                dit={remplir(b.risque === risqueDeLaCarte ? 'epreuve.risque.carte' : 'epreuve.risque.su', { r: pourCent(b.risque) })} // prettier-ignore
              />{' '}
              <button type="button" className="fx-ep-lien" onClick={() => setChoisitLeRisque(true)}>
                {COPY['epreuve.risque.changer']}
              </button>
            </p>
          ) : (
            <>
              <p className="fx-scene-dit">{typographier(COPY['epreuve.risque.quoi'])}</p>
              <div className="fx-ep-puces">
                {RISQUES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={b.risque === r}
                    onClick={() => {
                      poser({ risque: r });
                      setChoisitLeRisque(false);
                    }}
                  >
                    {pourCent(r)}
                  </button>
                ))}
              </div>
            </>
          )}
          <Actions
            dit={COPY['etape.continuer']}
            pret={b.risque !== null && stop !== null}
            faire={() => setPas('heure')}
            autre={{ dit: COPY['epreuve.revenir'], faire: () => setPas('endroit') }}
          />
        </Ecran>
        <Etiquettes matin={matin}>
          <Poignee
            nom="stop"
            dit={COPY['epreuve.stop.nom']}
            regie={regie}
            valeur={stop ?? ligne}
            mettre={mettreLeStop}
            lu={COPY[(stop ?? ligne) > ligne ? 'epreuve.au-dessus' : 'epreuve.en-dessous']}
          />
        </Etiquettes>
      </Mots>
    );

  if (pas === 'heure')
    return (
      <Mots cle="heure" regie={regie}>
        <Ecran
          sur={COPY['epreuve.plan.sur']}
          titre={COPY['epreuve.heure']}
          dit="epreuve.heure.dit"
          apres={pied}
        >
          <div className="fx-ep-puces">
            {([11, 12, 13] as const).map((h) => (
              <button
                key={h}
                type="button"
                aria-pressed={heure === h}
                onClick={() => poser({ heure: h })}
              >
                {COPY[`epreuve.heure.${h}`]}
              </button>
            ))}
          </div>
          <Actions
            dit={COPY['etape.continuer']}
            pret={heure !== null}
            faire={() => setPas('ecrit')}
            autre={{ dit: COPY['epreuve.revenir'], faire: () => setPas('stop') }}
          />
        </Ecran>
        <Etiquettes matin={matin} />
      </Mots>
    );

  const plan = b.sens && stop !== null && b.risque && heure ? { sens: b.sens, ligne, stop, risque: b.risque, heure } : null; // prettier-ignore
  return plan ? (
    <Mots cle="ecrit" regie={regie}>
      <Ecran sur={COPY['epreuve.ecrit.sur']} titre={COPY['epreuve.ecrit']} apres={pied}>
        <PlanEcrit plan={plan} prix={prix} />
        <Actions
          dit={COPY['epreuve.ouvrir']}
          pret
          faire={() => ecrit(plan)}
          autre={{ dit: COPY['epreuve.risque.changer'], faire: () => setPas('endroit') }}
        />
      </Ecran>
      <Etiquettes matin={{ ...matin, plan }} />
    </Mots>
  ) : null;
}

/** A line of the drawing under his finger, or under the arrows of his keyboard. */
function Poignee({
  nom,
  dit,
  regie,
  valeur,
  mettre,
  lu,
}: {
  nom: 'ligne' | 'stop';
  dit: string;
  regie: Regie | null;
  valeur: number;
  mettre: (v: number) => void;
  lu: string;
}) {
  const ecart = useRef<number | null>(null);
  return (
    <button
      type="button"
      className="fx-ep-poignee"
      data-nom={`poignee-${nom}`}
      role="slider"
      aria-label={dit}
      aria-orientation="vertical"
      aria-valuenow={valeur}
      aria-valuetext={lu}
      onPointerDown={(e) => {
        if (!regie) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        ecart.current = regie.prixA(e.clientY) - valeur;
      }}
      onPointerMove={(e) => {
        if (ecart.current !== null && regie) mettre(regie.prixA(e.clientY) - ecart.current);
      }}
      onPointerUp={() => {
        ecart.current = null;
      }}
      onPointerCancel={() => {
        ecart.current = null;
      }}
      onKeyDown={(e) => {
        const pas = { ArrowUp: 1, ArrowDown: -1, PageUp: 6, PageDown: -6 }[e.key];
        if (!pas) return;
        e.preventDefault();
        mettre(valeur + pas * CRAN);
      }}
    >
      <span>
        <svg viewBox="0 0 14 18" aria-hidden="true">
          <path d="M3 6l4-4 4 4M3 12l4 4 4-4" />
        </svg>
        {dit}
      </span>
    </button>
  );
}
