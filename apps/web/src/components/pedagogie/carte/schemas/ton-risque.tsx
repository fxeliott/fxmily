'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  DE,
  NOMMEES,
  PERTES,
  aRegagner,
  compteApres,
  enNombre,
  ligneDuJour,
  pas,
  perles,
  pertesAvantLimite,
  place,
  sousLaLigne,
  tel,
} from '@/lib/pedagogie/gravure/ton-risque';
import { RISQUE_MAX, RISQUE_MIN } from '@/lib/pedagogie/simulateur';
import { lireRisque, remplir, type LectureRisque } from '@/lib/pedagogie/simulateur-lecture';

import { BoutonSecondaire, SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { Tenue, type Avance } from './tenue';

/**
 * Schema `ton-risque` (module 5): what HIS number does to an account of 100 after 5 or 10 losses in a row. His risk is
 * an empty field, never a proposed number, with the bounds and the messages of the simulator ; his daily loss limit is
 * optional. Ten pearls, one per loss, drawn with plain shapes and plain colours (no mask, no colour mixed from nested
 * calc: a neighbour of module 3 makes WebKit die, and its piece is not yet known). The hand of the ruler goes from loss to
 * loss ; at rest, under reduced motion and on the server, every pearl is there. The pearls on the line of the day or
 * under it are hollow. When ONE loss touches the limit, a calm sentence and two gestures: his field, or the written
 * question of the card. Nothing is sent or kept by the drawing ; the drawing is hidden from a screen reader, which reads
 * the same numbers in the sentences.
 */
const NB = String.fromCharCode(0xa0);
const pourcent = (v: number) => `${tel(v)}${NB}%`;
const pertes = (n: number) => (n === 1 ? T['simulateur.mot.perte'] : T['simulateur.mot.pertes']);
/** The id of the written question a « Il tient » goes to, as the card names it: letters, digits and dashes only. */
const QUESTION = 'mon-risque-ecrit';

/** The pearls behind the hand are faint, the one under it is ringed: set on the DOM, never by a render. */
function marquer(racine: ParentNode, k: number) {
  racine.querySelectorAll<HTMLElement>('[data-perle]').forEach((p) => {
    const i = Number(p.dataset['perle']);
    p.toggleAttribute('data-avant', i > k);
    p.toggleAttribute('data-doigt', i === k);
  });
}

function aideDe(lecture: LectureRisque, repos: string): { texte: string; erreur: boolean } {
  if (lecture.etat === 'hors-bornes')
    return { texte: T['simulateur.risque.hors-bornes'], erreur: true };
  if (lecture.etat === 'illisible')
    return { texte: T['simulateur.risque.illisible'], erreur: true };
  return { texte: repos, erreur: false };
}

function Dessin({ risque, limite }: { risque: number | null; limite: number | null }) {
  const comptes = risque === null ? [100] : perles(risque);
  const points = comptes.map((c, n) => place(n, c));
  const d = points.map(([x, y], n) => `${n ? 'L' : 'M'}${x} ${y}`).join('');
  const ligne = limite === null ? 0 : place(0, ligneDuJour(limite))[1];
  return (
    <div className="fx-risque-dessin" aria-hidden="true">
      <svg className="fx-risque-fil" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d={d} />
      </svg>
      {limite !== null ? (
        <>
          <span className="fx-risque-ligne" style={{ top: `${ligne}%` }} />
          {/* Where no pearl goes: above it at its end once the account has passed under it, under it at its start before. */}
          <span
            className="fx-risque-nom"
            data-ligne={sousLaLigne(comptes[comptes.length - 1]!, limite) ? 'dessus' : 'dessous'}
            style={{ top: `${ligne}%` }}
          >
            {T['schema.ton-risque.ligne.nom']}
          </span>
        </>
      ) : null}
      {risque === null ? null : (
        <span
          className="fx-risque-depart"
          style={{ left: `${points[0]![0]}%`, top: `${points[0]![1]}%` }}
        >
          100
        </span>
      )}
      {comptes.map((c, n) => (
        <span
          key={n}
          className="fx-risque-perle"
          data-perle={n}
          data-nommee={NOMMEES.includes(n) ? '' : undefined}
          data-dessous={limite !== null && n > 0 && sousLaLigne(c, limite) ? '' : undefined}
          style={{ left: `${points[n]![0]}%`, top: `${points[n]![1]}%` }}
        />
      ))}
      {risque === null
        ? null
        : NOMMEES.map((n) => (
            <span
              key={n}
              className="fx-risque-nombre"
              data-nombre={n}
              style={{ left: `${points[n]![0]}%`, top: `${points[n]![1]}%` }}
            >
              {enNombre(comptes[n]!)}
            </span>
          ))}
    </div>
  );
}

export function Schema({ attributs }: SchemaProps) {
  const base = useId();
  const champ = useRef<HTMLInputElement>(null);
  const dessin = useRef<HTMLDivElement>(null);
  const ou = useRef(PERTES);
  const [saisie, setSaisie] = useState('');
  const [saisieLimite, setSaisieLimite] = useState('');
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();

  const lecture = lireRisque(saisie, RISQUE_MIN, RISQUE_MAX);
  const lectureLimite = lireRisque(saisieLimite, RISQUE_MIN, RISQUE_MAX);
  const risque = lecture.etat === 'ok' ? lecture.valeur : null;
  const limite = lectureLimite.etat === 'ok' ? lectureLimite.valeur : null;
  const avant = risque !== null && limite !== null ? pertesAvantLimite(risque, limite) : null;
  const touche = avant === 0;

  const avancer = useCallback<Avance>((t, racine) => {
    ou.current = pas(t);
    marquer(racine, ou.current);
  }, []);
  // New pearls under a hand that has already moved: they take its place at once.
  useEffect(() => {
    if (dessin.current) marquer(dessin.current, ou.current);
  }, [risque, limite]);

  const aide = aideDe(lecture, T['simulateur.risque.aide']);
  const aideLimite = aideDe(lectureLimite, T['schema.ton-risque.limite.aide']);
  const question = /^[a-z0-9-]+$/.test(attributs['question'] ?? '')
    ? attributs['question']!
    : QUESTION;
  const corriger = () => {
    champ.current?.focus();
    champ.current?.select();
  };
  const ecrire = () => {
    const zone =
      document.querySelector<HTMLTextAreaElement>(`textarea[data-fx-brouillon$=".${question}"]`) ??
      document.querySelector<HTMLTextAreaElement>('textarea.fx-question-zone');
    zone?.focus();
  };

  return (
    <SurfaceSchema
      id="ton-risque"
      className="fx-risque"
      titre={T['schema.ton-risque.titre']}
      consigne={risque !== null ? T['schema.ton-risque.consigne'] : undefined}
      onRejouer={permis && risque !== null ? () => setTour((t) => t + 1) : undefined}
    >
      <div className="fx-risque-champs">
        <div className="fx-sim-champ-bloc">
          <label className="fx-sim-champ-libelle" htmlFor={`${base}-risque`}>
            {T['schema.ton-risque.risque.libelle']}
          </label>
          <div className="fx-sim-champ-cadre" data-erreur={aide.erreur ? '' : undefined}>
            <input
              ref={champ}
              id={`${base}-risque`}
              className="fx-sim-champ"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              value={saisie}
              onChange={(e) => setSaisie(e.target.value)}
              aria-describedby={`${base}-risque-aide`}
              aria-invalid={aide.erreur || undefined}
            />
            <span className="fx-sim-champ-unite" aria-hidden="true">
              %
            </span>
          </div>
          <p
            id={`${base}-risque-aide`}
            className="fx-sim-champ-aide"
            data-erreur={aide.erreur ? '' : undefined}
          >
            {aide.texte}
          </p>
        </div>
        <div className="fx-sim-champ-bloc">
          <label className="fx-sim-champ-libelle" htmlFor={`${base}-limite`}>
            {T['schema.ton-risque.limite.libelle']}
          </label>
          <div className="fx-sim-champ-cadre" data-erreur={aideLimite.erreur ? '' : undefined}>
            <input
              id={`${base}-limite`}
              className="fx-sim-champ"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              value={saisieLimite}
              onChange={(e) => setSaisieLimite(e.target.value)}
              aria-describedby={`${base}-limite-aide`}
              aria-invalid={aideLimite.erreur || undefined}
            />
            <span className="fx-sim-champ-unite" aria-hidden="true">
              %
            </span>
          </div>
          <p
            id={`${base}-limite-aide`}
            className="fx-sim-champ-aide"
            data-erreur={aideLimite.erreur ? '' : undefined}
          >
            {aideLimite.texte}
          </p>
        </div>
      </div>

      {/* Nothing to hold before his number is there ; kept mounted, it keeps the place of the hand when he corrects it. */}
      <div hidden={risque === null}>
        <Tenue
          rejeu={tour}
          duree={3000}
          marge={DE / 100}
          decritPar={`${base}-phrases`}
          onAvance={avancer}
        >
          <div ref={dessin}>
            <Dessin risque={risque} limite={limite} />
          </div>
        </Tenue>
      </div>

      <div id={`${base}-phrases`} className="fx-risque-phrases" aria-live="polite">
        {risque === null ? (
          <p>{T['schema.ton-risque.vide']}</p>
        ) : (
          <>
            <ul>
              {NOMMEES.map((n) => {
                const compte = compteApres(risque, n);
                return (
                  <li key={n} data-apres={n}>
                    {remplir(T['schema.ton-risque.apres'], { n, compte: enNombre(compte) })}{' '}
                    {remplir(T['schema.ton-risque.regagner'], {
                      gain: enNombre(aRegagner(compte)),
                    })}
                  </li>
                );
              })}
            </ul>
            {limite !== null ? (
              <p data-ligne="">
                {remplir(T['schema.ton-risque.ligne'], { ligne: tel(ligneDuJour(limite)) })}
                {avant !== null && avant > 0
                  ? ` ${remplir(T['schema.ton-risque.avant-ligne'], { n: avant, pertes: pertes(avant) })}`
                  : null}
              </p>
            ) : null}
          </>
        )}
        {touche && risque !== null && limite !== null ? (
          <div className="fx-risque-touche" role="group" aria-labelledby={`${base}-touche`}>
            <p id={`${base}-touche`}>
              {remplir(T['schema.ton-risque.touche'], {
                risque: pourcent(risque),
                ligne: tel(ligneDuJour(limite)),
              })}{' '}
              {T['schema.ton-risque.touche.suite']}
            </p>
            <div className="fx-risque-gestes">
              <BoutonSecondaire onClick={corriger}>
                {T['schema.ton-risque.corriger']}
              </BoutonSecondaire>
              <BoutonSecondaire onClick={ecrire}>{T['schema.ton-risque.tient']}</BoutonSecondaire>
            </div>
          </div>
        ) : null}
      </div>
      {limite !== null && risque !== null ? (
        <ul className="fx-risque-legende" aria-hidden="true">
          <li data-forme="pleine">{T['schema.ton-risque.legende.dessus']}</li>
          <li data-forme="creuse">{T['schema.ton-risque.legende.dessous']}</li>
        </ul>
      ) : null}
    </SurfaceSchema>
  );
}
