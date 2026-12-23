'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import {
  dessinDe,
  finie,
  juste,
  ligneFaible,
  marcheAComparer,
  prochaine,
  sait,
  SORTES,
  TAILLES,
  type MarcheAComparer,
  type Reponse,
  type Vu,
} from '@/lib/pedagogie/compare-les-poussees';
import { COPY } from '@/lib/pedagogie/copy';
import { remplir } from '@/lib/pedagogie/simulateur-lecture';

import { useAppui } from './appui';
import { Bougies } from './bougies-pleines';
import { SchemaEnConstruction, SurfaceSchema, type SchemaProps } from './commun';
import { LigneDuBloc, teteEtSuite } from './ligne-du-bloc';

/**
 * Schema `compare-les-poussees` (module 4): the two lines of his method, size then shape, on three numbered pushes of a
 * market made on the spot. He answers the two, then each push is measured on the chart, in pips, and each candle the other
 * camp took inside it is ringed ; a sentence says what the two lines make together. Until three in a row ; no mark,
 * nothing sent or kept. The two lines of the block, « Taille » and « Forme », are the rule, word for word.
 *
 * On the server, on paper and without a script: one market measured, and the two lines. Who cannot see the chart hears
 * the pushes in words, as many facts as the eye takes and never the answer.
 */

/** The market of the paper: pushes smaller and smaller, held back more and more. */
const EXEMPLE = marcheAComparer({ taille: 'moins', forme: 'structurees' }, 5);
const abonner = () => () => {};
const useScript = () =>
  useSyncExternalStore(
    abonner,
    () => true,
    () => false,
  );
const pct = (v: number) => `${v.toFixed(2)}%`;

function Graphique({ m, reponse }: { m: MarcheAComparer; reponse: boolean }) {
  const d = dessinDe(m);
  const monte = m.camp === 'acheteurs';
  return (
    <div
      className="fx-compare-champ fx-bougies"
      data-camp={m.camp}
      data-mesure={reponse ? '' : undefined}
      aria-hidden="true"
    >
      <Bougies bougies={d.bougies} champ={d.champ} />
      {d.poussees.map((p, i) => (
        <span
          key={i}
          className="fx-compare-rang"
          style={{ left: pct(p.x), top: pct(monte ? p.haut : p.bas) }}
        >
          {i + 1}
        </span>
      ))}
      {reponse
        ? d.poussees.map((p, i) => (
            <span
              key={i}
              className="fx-compare-mesure"
              style={{ left: pct(p.gauche), top: pct(p.haut), height: pct(p.bas - p.haut) }}
            >
              <span>
                {remplir(COPY['schema.compare-les-poussees.mesure'], {
                  pips: String(m.poussees[i]!.pips),
                })}
              </span>
            </span>
          ))
        : null}
      {reponse
        ? d.poussees.flatMap((p, i) =>
            p.reculs.map((r, k) => (
              <span
                key={`${i}.${k}`}
                className="fx-compare-recul"
                style={{ left: pct(r.x), top: pct(r.y) }}
              />
            )),
          )
        : null}
    </div>
  );
}

/** What the eye takes, in words: each push by its pips and by the candles of the other camp inside it. */
const enMots = (m: MarcheAComparer) =>
  remplir(COPY[`schema.compare-les-poussees.mots.${m.camp}`], {
    suite: m.poussees
      .map(({ pips, reculs }) =>
        remplir(
          COPY[
            `schema.compare-les-poussees.mots.${
              reculs.length === 0 ? 'trait' : reculs.length === 1 ? 'recul' : 'reculs'
            }`
          ],
          { pips: String(pips), n: String(reculs.length) },
        ),
      )
      .join(' ; '),
  });

const tirer = (vus: readonly Vu[]) =>
  marcheAComparer(prochaine(vus, Math.random()), Math.floor(Math.random() * 2 ** 31));

function Ligne<T extends string>({
  nom,
  choix,
  mots,
  dite,
  vraie,
  onChoix,
}: {
  nom: string;
  choix: readonly T[];
  mots: (c: T) => string;
  dite: T | null;
  /** The right one, once both lines are answered. */
  vraie: T | null;
  onChoix: (c: T) => void;
}) {
  return (
    <div className="fx-compare-ligne" role="group" aria-label={nom}>
      <span aria-hidden="true">{nom}</span>
      <div className="fx-oeil-choix" data-n={choix.length}>
        {choix.map((c) => (
          <button
            key={c}
            type="button"
            className="fx-btn fx-btn-calme"
            aria-pressed={dite === c}
            aria-disabled={vraie === null ? undefined : true}
            data-bonne={vraie === c ? '' : undefined}
            onClick={() => onChoix(c)}
          >
            {mots(c)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Jeu({ noms }: { noms: readonly [string, string] }) {
  const [vus, setVus] = useState<readonly Vu[]>([]);
  const [m, setM] = useState<MarcheAComparer>(() => tirer([]));
  const [dite, setDite] = useState<Partial<Reponse>>({});
  const [arret, setArret] = useState(false);
  const zone = useRef<HTMLDivElement>(null);
  const { aussitot, marquer, apresGeste } = useAppui();
  const faite = dite.taille !== undefined && dite.forme !== undefined;

  useEffect(() => {
    if (apresGeste.current)
      zone.current?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
  }, [m, faite, arret, apresGeste]);

  const choisir = (c: Partial<Reponse>) => {
    if (faite) return;
    const apres = { ...dite, ...c };
    setDite(apres);
    if (apres.taille === undefined || apres.forme === undefined) return;
    // The second line is the answer: the button that comes is guarded from the same press.
    marquer();
    setVus([
      ...vus,
      {
        juste: { taille: m.taille, forme: m.forme },
        dite: { taille: apres.taille, forme: apres.forme },
      },
    ]);
  };
  const presser = () => {
    if (aussitot()) return;
    if (!arret && finie(vus)) return setArret(true);
    const suite = arret ? [] : vus;
    if (arret) {
      setArret(false);
      setVus([]);
    }
    setDite({});
    setM(tirer(suite));
  };

  const dernierVu = vus.at(-1);
  const faible = ligneFaible(vus);
  return (
    <div ref={zone} className="fx-compare-jeu">
      <p className="fx-oeil-question" tabIndex={-1} data-focus={faite ? undefined : ''}>
        {COPY[`schema.compare-les-poussees.question.${m.camp}`]}
        <span className="sr-only"> {enMots(m)}</span>
      </p>
      <Graphique m={m} reponse={faite} />
      <Ligne
        nom={noms[0]}
        choix={TAILLES}
        mots={(c) => COPY[`schema.compare-les-poussees.taille.${c}`]}
        dite={dite.taille ?? null}
        vraie={faite ? m.taille : null}
        onChoix={(taille) => choisir({ taille })}
      />
      <Ligne
        nom={noms[1]}
        choix={SORTES}
        mots={(c) => COPY[`schema.compare-les-poussees.forme.${c}`]}
        dite={dite.forme ?? null}
        vraie={faite ? m.forme : null}
        onChoix={(forme) => choisir({ forme })}
      />
      {/* Always its place, so the buttons never move under his thumb. */}
      <div className="fx-compare-reponse">
        {faite && dernierVu ? (
          <>
            <p
              className="fx-oeil-verdict"
              tabIndex={-1}
              data-focus=""
              data-juste={!arret && juste(dernierVu) ? '' : undefined}
            >
              {
                COPY[
                  arret
                    ? sait(vus)
                      ? 'schema.compare-les-poussees.fini'
                      : 'schema.compare-les-poussees.encore'
                    : juste(dernierVu)
                      ? 'schema.compare-les-poussees.juste'
                      : 'schema.compare-les-poussees.pas-encore'
                ]
              }
            </p>
            <p className="fx-oeil-pourquoi">
              {arret
                ? faible && !sait(vus)
                  ? COPY[`schema.compare-les-poussees.faible.${faible}`]
                  : COPY['schema.compare-les-poussees.suite']
                : remplir(COPY[`schema.compare-les-poussees.dit.${m.taille}.${m.forme}`], {
                    camp: COPY[`schema.compare-les-poussees.camp.${m.camp}`],
                    autre:
                      COPY[
                        `schema.compare-les-poussees.camp.${
                          m.camp === 'acheteurs' ? 'vendeurs' : 'acheteurs'
                        }`
                      ],
                  })}
            </p>
            <button type="button" className="fx-btn" onClick={presser}>
              {
                COPY[
                  `schema.compare-les-poussees.${
                    arret ? 'recommencer' : finie(vus) ? 'voir' : 'suivant'
                  }`
                ]
              }
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const script = useScript();
  const tetes = lignes.map((l) => teteEtSuite(l).tete);
  if (lignes.length !== 2 || tetes.some((t) => !t)) return <SchemaEnConstruction {...props} />;
  return (
    <SurfaceSchema
      id={id}
      className="fx-compare"
      titre={COPY['schema.compare-les-poussees.titre']}
      consigne={COPY['schema.compare-les-poussees.consigne']}
    >
      {script ? <Jeu noms={[tetes[0]!, tetes[1]!]} /> : <Graphique m={EXEMPLE} reponse />}
      <ul className="fx-pose-ecrite">
        {lignes.map((l) => (
          <li key={l}>
            <LigneDuBloc ligne={l} videoId={videoId} onRevoir={onRevoir} />
          </li>
        ))}
      </ul>
    </SurfaceSchema>
  );
}
