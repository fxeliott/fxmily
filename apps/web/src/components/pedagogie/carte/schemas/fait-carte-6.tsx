'use client';

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { flushSync } from 'react-dom';

import {
  BoutonSecondaire,
  PlanSchema,
  SurfaceSchema,
  useJoueALEntree,
  type SchemaProps,
} from './commun';
import { COPY as T } from '@/lib/pedagogie/copy';
import { deCote, departDe, type Depart } from '@/lib/pedagogie/geste';
import {
  CASE,
  centPoints,
  centre,
  COTE,
  AU_REPOS,
  limite,
  PETIT,
  PLEIN,
} from '@/lib/pedagogie/gravure/d-cartes68-comptes';

/**
 * Card 6, the ESMA fact in frequencies. A hundred accounts as a hundred
 * round points, never a percentage alone. A real pre-test: in the card, this schema comes BEFORE the paragraph that gives
 * the figure. First an optional guess: the member slides on the board (or taps it, or types a number), each account he
 * counts swells and fills in blue under his hand, and one blue line goes round where he stops ; no value is proposed,
 * nothing is preset (an anchor would answer for him): until his first count the board only lies in an even light, the same
 * on every side, which comes under his mouse. Then the answer passes over the board in one wave of light: 74
 * accounts in full ink, up to 89 in grey (the range the card states), the others small and empty, and his line stays
 * where he stopped, with no verdict, no score, no praise. The only numbers shown are the card's (74, 89, 2018), his own
 * and the frame of a hundred. No red, no green, no colour of a loss: ink only. The sentence of the answer is its own key:
 * before each of its two figures, the point that stands for it. Under reduced motion the answer appears at once and
 * whole. The board is a picture (aria-hidden): the field and the sentence say it, and the field is its keyboard.
 */
const K = 'schema.fait-carte-6';
const TOTAL = 100;
/** Exported for the guard of the drawings: this drawing writes its two figures itself, the card must still say them. */
export const BAS = 74;
export const HAUT = 89;

/** The light of the board: at rest, under a mouse, and over the accounts he counts. */
const REPOS = centPoints(() => AU_REPOS);
const PRES = centPoints(() => PETIT);
const COMPTES = centPoints(() => PLEIN);

/** The sentence of the answer, a point before each figure it draws: the words stay the card's, in one line of text. */
function Fait() {
  return T[`${K}.fait` as const].split(new RegExp(`(${BAS}|${HAUT})`, 'u')).map((bout, i) =>
    i % 2 === 0 ? (
      bout
    ) : (
      <span key={i} className="fx-esma-cle" data-perd={Number(bout) === BAS ? 'sur' : 'fourchette'}>
        <svg viewBox="-10 -10 20 20" aria-hidden="true" focusable="false">
          <circle r="9" />
        </svg>
        {bout}
      </span>
    ),
  );
}

/** One account: a point that swells as it fills, and the light that passes over it. */
const Compte = memo(function Compte({
  i,
  lueur,
  perd,
  estime,
}: {
  i: number;
  lueur: string;
  perd: 'sur' | 'fourchette' | undefined;
  estime: boolean;
}) {
  const [x, y] = centre(i);
  return (
    <g
      className="fx-esma-point"
      data-i={i}
      data-perd={perd}
      data-estime={estime ? '' : undefined}
      transform={`translate(${x} ${y})`}
      style={{ '--vague': Math.floor((i - 1) / 10) * 3 + ((i - 1) % 10) } as CSSProperties}
    >
      <circle className="fx-esma-lueur" r={CASE * 0.75} fill={`url(#${lueur})`} />
      <circle className="fx-esma-rond" r={PLEIN} />
    </g>
  );
});

export function Schema({ id }: SchemaProps) {
  // Kept to the characters a fragment reads the same in every engine.
  const lueur = `fx-esma-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [saisie, setSaisie] = useState('');
  const [revele, setRevele] = useState(false);
  const champ = useId();
  const champRef = useRef<HTMLInputElement>(null);
  const faitRef = useRef<HTMLParagraphElement>(null);
  const [suivi, setSuivi] = useState(false);
  const { ref: grilleRef, joue } = useJoueALEntree<HTMLDivElement>();
  const presRef = useRef<SVGRadialGradientElement>(null);
  const estime = saisie === '' ? null : Number(saisie);

  const ecrire = (valeur: string) => {
    const chiffres = valeur.replace(/\D/gu, '').slice(0, 3);
    setSaisie(chiffres === '' ? '' : String(Math.min(TOTAL, Number(chiffres))));
  };
  // A tap counts where it lands on the board, its gaps included, in tenths of its width and height ; the ring drawn
  // under the finger was 9 px at 360 px, the gaps between the points answered nothing.
  const toucher = (e: MouseEvent<HTMLDivElement>) => {
    if (revele) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return;
    const dixieme = (d: number, t: number) => Math.min(9, Math.max(0, Math.floor((d / t) * 10)));
    const colonne = dixieme(e.clientX - r.left, r.width);
    const rang = dixieme(e.clientY - r.top, r.height);
    setSaisie(String(rang * 10 + colonne + 1));
  };
  // The board is held like every drawing of the formation: a mouse holds it at once, a finger once it has gone sideways
  // (before that it may be scrolling), and then it follows the hand both ways, one for one, like a selection of text.
  const pose = useRef<Depart | null>(null);
  const tenu = useRef(false);
  const prendre = (e: PointerEvent<HTMLDivElement>) => {
    tenu.current = true;
    toucher(e);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const lacher = useCallback(() => {
    pose.current = null;
    tenu.current = false;
    setSuivi(false);
  }, []);
  // A second finger, wherever it lands, zooms the page: it writes no estimate, and the first one lets go of the board.
  useEffect(() => {
    const second = (e: globalThis.PointerEvent) => {
      if (!e.isPrimary) lacher();
    };
    window.addEventListener('pointerdown', second, true);
    return () => window.removeEventListener('pointerdown', second, true);
  }, [lacher]);
  // The light comes under a mouse that has not pressed yet: one gradient moves, nothing is counted.
  const approcher = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return;
    presRef.current?.setAttribute('cx', (((e.clientX - r.left) / r.width) * COTE).toFixed(1));
    presRef.current?.setAttribute('cy', (((e.clientY - r.top) / r.height) * COTE).toFixed(1));
  };
  // The button that was pressed leaves the page: the focus goes to what replaced it, at once.
  const voir = () => {
    flushSync(() => setRevele(true));
    faitRef.current?.focus({ preventScroll: true });
  };
  const refaire = () => {
    flushSync(() => setRevele(false));
    champRef.current?.focus({ preventScroll: true });
  };

  return (
    <SurfaceSchema
      id={id}
      className="fx-esma"
      data-etat={revele ? 'revele' : 'question'}
      data-joue={joue ? '1' : '0'}
      titre={T[`${K}.question` as const]}
      consigne={T[`${K}.consigne` as const]}
    >
      <div className="fx-esma-corps">
        <PlanSchema className="fx-esma-plateau">
          <div
            ref={grilleRef}
            className="fx-esma-grille"
            data-compte={estime === null ? undefined : ''}
            data-tenu={suivi ? '' : undefined}
            aria-hidden="true"
            onClick={toucher}
            onPointerDown={(e) => {
              // A second finger zooms the page ; it writes no estimate, and the first one lets go of the board.
              if (!e.isPrimary) return lacher();
              if (e.button !== 0 || revele) return;
              if (e.pointerType === 'touch') pose.current = departDe(e);
              else prendre(e);
            }}
            onPointerMove={(e) => {
              if (!e.isPrimary) return;
              if (e.pointerType === 'mouse') approcher(e);
              if (pose.current) {
                if (!deCote(pose.current, e)) return;
                pose.current = null;
                prendre(e);
              } else if (tenu.current) {
                setSuivi(true);
                toucher(e);
              }
            }}
            onPointerUp={lacher}
            onPointerCancel={lacher}
            onLostPointerCapture={lacher}
          >
            <svg viewBox={`0 0 ${COTE} ${COTE}`} focusable="false">
              <defs>
                <radialGradient id={lueur}>
                  <stop className="fx-esma-l0" offset="0" />
                  <stop className="fx-esma-l1" offset="1" />
                </radialGradient>
                <radialGradient id={`${lueur}-main`}>
                  <stop className="fx-esma-m0" offset="0" />
                  <stop className="fx-esma-m1" offset="1" />
                </radialGradient>
                <radialGradient
                  id={`${lueur}-repos`}
                  gradientUnits="userSpaceOnUse"
                  cx={COTE / 2}
                  cy={COTE / 2}
                  r="118"
                >
                  <stop className="fx-esma-r0" offset="0" />
                  <stop className="fx-esma-r1" offset="0.5" />
                  <stop className="fx-esma-r2" offset="1" />
                </radialGradient>
                <radialGradient
                  ref={presRef}
                  id={`${lueur}-pres`}
                  gradientUnits="userSpaceOnUse"
                  cx={COTE / 2}
                  cy={COTE / 2}
                  r="38"
                >
                  <stop className="fx-esma-p0" offset="0" />
                  <stop className="fx-esma-p1" offset="1" />
                </radialGradient>
                <linearGradient
                  id={`${lueur}-voile`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2="0"
                  y1="0"
                  y2={Math.max(1, Math.ceil((estime ?? 0) / 10)) * CASE}
                >
                  <stop className="fx-esma-v0" offset="0" />
                  <stop className="fx-esma-v1" offset="1" />
                </linearGradient>
                <linearGradient
                  id={`${lueur}-coupe`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2={COTE}
                  y1="0"
                  y2="0"
                >
                  <stop className="fx-esma-t0" offset="0.8" />
                  <stop className="fx-esma-t1" offset="1" />
                </linearGradient>
              </defs>
              {estime !== null && estime > 0 ? (
                <circle
                  className="fx-esma-main"
                  r="46"
                  fill={`url(#${lueur}-main)`}
                  style={{ '--x': centre(estime)[0], '--y': centre(estime)[1] } as CSSProperties}
                />
              ) : null}
              {Array.from({ length: TOTAL }, (_, k) => (
                <Compte
                  key={k}
                  i={k + 1}
                  lueur={lueur}
                  perd={k < BAS ? 'sur' : k < HAUT ? 'fourchette' : undefined}
                  estime={estime !== null && k < estime}
                />
              ))}
              {(['repos', 'pres'] as const).map((n) => (
                <g key={n} className={`fx-esma-${n}`} fill={`url(#${lueur}-${n})`}>
                  {n === 'pres' ? (
                    <rect className="fx-esma-sol" x="-40" y="-40" width="280" height="280" />
                  ) : null}
                  <path d={n === 'repos' ? REPOS : PRES} />
                </g>
              ))}
              <path className="fx-esma-voile" d={COMPTES} fill={`url(#${lueur}-voile)`} />
              {estime !== null ? (
                <path
                  className="fx-esma-coupe"
                  data-n={estime}
                  stroke={`url(#${lueur}-coupe)`}
                  d={limite(estime)}
                  style={{ d: `path("${limite(estime)}")` } as CSSProperties}
                />
              ) : null}
            </svg>
            {revele
              ? [BAS, HAUT].map((n) => (
                  <span
                    key={n}
                    className="fx-esma-repere"
                    style={{ '--rang': Math.ceil(n / 10) } as CSSProperties}
                  >
                    {n}
                  </span>
                ))
              : null}
            {estime !== null ? (
              <span
                className="fx-esma-repere"
                data-role="estime"
                style={{ '--rang': Math.ceil(estime / 10) + 0.5 } as CSSProperties}
              >
                {estime}
              </span>
            ) : null}
          </div>
        </PlanSchema>
        {revele ? (
          <div className="fx-esma-panneau" data-panneau="reponse">
            <p className="fx-esma-fait" ref={faitRef} tabIndex={-1}>
              <Fait />
            </p>
            <p className="fx-esma-source">{T[`${K}.source` as const]}</p>
            {estime !== null ? (
              <p className="fx-esma-estime">
                <span className="fx-esma-pastille" aria-hidden="true" />
                {T[`${K}.estimation` as const].replace('{n}', String(estime))}
              </p>
            ) : null}
            <BoutonSecondaire className="fx-esma-bouton" onClick={refaire}>
              {T[`${K}.refaire` as const]}
            </BoutonSecondaire>
          </div>
        ) : (
          <div className="fx-esma-panneau" data-panneau="question">
            <div className="fx-esma-saisie">
              <label className="fx-esma-libelle" htmlFor={champ}>
                {T[`${K}.champ` as const]}
              </label>
              <span className="fx-esma-champ">
                <input
                  ref={champRef}
                  id={champ}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={3}
                  value={saisie}
                  onChange={(e) => ecrire(e.target.value)}
                />
                <span>{T[`${K}.sur-100` as const]}</span>
              </span>
            </div>
            <BoutonSecondaire className="fx-esma-bouton" onClick={voir}>
              {T[`${K}.voir` as const]}
            </BoutonSecondaire>
          </div>
        )}
      </div>
    </SurfaceSchema>
  );
}
