'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';

import { Bougies } from '@/components/pedagogie/carte/schemas/bougies-pleines';
import { useMouvementPermis } from '@/components/pedagogie/carte/schemas/commun';
import { BoutonsCertitude, MOT_CERTITUDE } from '@/components/pedagogie/certitude';
import { COPY } from '@/lib/pedagogie/copy';
import type { Certitude } from '@/lib/pedagogie/etats';
import { COPY_PRATIQUE as P, remplir } from '@/lib/pedagogie/pratique/copy-pratique';
import {
  camera,
  caseDuCadran,
  dateDuMoment,
  dureeDesNaissances,
  jourDeLaCoupe,
  minuteLue,
  naissance,
  niveauxDePrix,
  noteDuProcessus,
  pasLePlusDifficile,
  phraseDOuverture,
  placerBougies,
  placerZone,
  premierPasDivergent,
  prixLu,
  rangDepuis,
  reperesDeTemps,
  texteDuChoix,
  transformDe,
  yDe,
  type BougiesExercice,
  type Etape,
  type Exercice,
  type Pause,
  type Placement,
  type PrixBougie,
  type Zone,
  type ZonePlacee,
} from '@/lib/pedagogie/pratique/exercice';

/**
 * The practice on a real market. The member reads the moment as he
 * read it live: a short band of context, the daily chart born candle after candle on a quiet grid (prices on the right,
 * months below), two decisions on it ; the frame goes down to the last days in H1 (the camera), two decisions there.
 * Each decision LOCKS with its certitude and stays written. Then the note of his PROCESS, before he sees anything of the
 * market ; then the week that followed: the Friday close cut by a line, his phrase at the open beside the gap, then the
 * week born to the right of the cut ; then the correction at his FIRST step apart, in his trainer's exact words, and the
 * grid that judges the decision apart from what the market did ; then the same bet, a question without a note. No call
 * to the server here. Reduced motion: every drawing at its final state, the phrase of the open written under the chart.
 */

/** The field of every chart, in its own units: the CSS gives the box its ratio, the candles stand in shares of it. */
const CHAMP = { largeur: 400, hauteur: 300 } as const;
/** The last hours before the cut kept in the film, so the open is seen against the close. */
const QUEUE_DU_FILM = 24;
/** The birth of a candle (the formation's small move), and the gap between two births, daily then film. */
const DUREE_NAISSANCE = 240;
const ECART_LARGE = 16;
const ECART_FILM = 40;
/** The held breath at the open: his phrase shows, then fades before the rest of the week is born. */
const PAUSE_OUVERTURE = 3200;
const FIN_DE_LA_PHRASE = DUREE_NAISSANCE + PAUSE_OUVERTURE - 600;
/** A price level this close (a share of the height) to a mark or a zone name is not written: on a phone the field is
 * about 200 px high and a label 18 px, so the labels would touch. */
const PRES = 0.12;

type Ecran = 'decisions' | 'note' | 'film' | 'suite';
type Unite = BougiesExercice['film']['unite'];
export interface Reponse {
  readonly choix: number;
  readonly certitude: Certitude;
}
interface Axes {
  readonly niveaux: readonly { readonly y: number; readonly texte: string }[];
  readonly temps: readonly { readonly x: number; readonly texte: string }[];
}
interface Marque {
  readonly y: number;
  readonly texte: string;
  readonly sorte: 'zone' | 'cloture';
}

const pc = (f: number) => `${(f * 100).toFixed(3)}%`;
const part = (y: number) => y / CHAMP.hauteur;
const enY = (y: number) => ({ '--fx-pratique-y': pc(y) }) as CSSProperties;
const enX = (x: number) => ({ '--fx-pratique-x': pc(x) }) as CSSProperties;
const placeDeZone = (z: ZonePlacee) =>
  ({
    '--fx-pratique-haut': pc(part(z.haut)),
    '--fx-pratique-h': pc(part(z.bas - z.haut)),
    '--fx-pratique-centre': pc(part((z.haut + z.bas) / 2)),
  }) as CSSProperties;
const centreDe = (z: ZonePlacee) => part((z.haut + z.bas) / 2);

function axesDe(p: Placement, bougies: readonly PrixBougie[], unite: Unite): Axes {
  return {
    niveaux: niveauxDePrix(p.echelle).map((n) => ({
      y: yDe(n.prix, p.echelle, 1),
      texte: n.texte,
    })),
    temps: reperesDeTemps(bougies, unite).map((r) => ({
      x: r.rang / bougies.length,
      texte: r.texte,
    })),
  };
}

/**
 * Candles born one after another: `--p` of each `.fx-bougie[data-pas]` under `ref`, by its rank `--k`, from the TIME
 * elapsed since the start (a late frame jumps to the right state) ; a timer writes the final state when the births are
 * over even if no frame ever ran (a tab in the background), then `onFin`. Never while `actif` is false.
 */
function useNaissances(
  ref: RefObject<HTMLElement | null>,
  {
    actif,
    tour,
    ecart,
    pauseMs = 0,
    onFin,
    onTemps,
  }: {
    actif: boolean;
    tour: number;
    ecart: number;
    pauseMs?: number;
    onFin?: () => void;
    onTemps?: (t: number) => void;
  },
) {
  const fin = useRef(onFin);
  const temps = useRef(onTemps);
  useEffect(() => {
    fin.current = onFin;
    temps.current = onTemps;
  });
  useEffect(() => {
    const racine = ref.current;
    if (!actif || !racine) return;
    const bougies = [...racine.querySelectorAll<SVGGElement>('.fx-bougie[data-pas]')];
    const rangs = bougies.map((e) => Number(e.style.getPropertyValue('--k')));
    const pause: Pause | undefined = pauseMs > 0 ? { apres: 1, ms: pauseMs } : undefined;
    const total = dureeDesNaissances(bougies.length, ecart, DUREE_NAISSANCE, pause);
    const debut = performance.now();
    let id = 0;
    let fini = false;
    const ecrire = (t: number) => {
      bougies.forEach((e, i) => {
        const p = String(naissance(rangs[i]!, t, ecart, DUREE_NAISSANCE, pause));
        if (e.style.getPropertyValue('--p') !== p) e.style.setProperty('--p', p);
      });
      temps.current?.(t);
    };
    const finir = () => {
      if (fini) return;
      fini = true;
      cancelAnimationFrame(id);
      ecrire(total);
      fin.current?.();
    };
    const cadre = () => {
      const t = performance.now() - debut;
      if (t >= total) {
        finir();
        return;
      }
      ecrire(t);
      id = requestAnimationFrame(cadre);
    };
    ecrire(0);
    id = requestAnimationFrame(cadre);
    const minuterie = setTimeout(finir, total);
    return () => {
      fini = true;
      cancelAnimationFrame(id);
      clearTimeout(minuterie);
    };
  }, [ref, actif, tour, ecart, pauseMs]);
}

/** A chart: the field (grid, then what it draws), the prices on its right, the time under it, the touch targets over. */
function Graphique({
  vue,
  axes,
  etiquette,
  marques = [],
  evite = [],
  style,
  cibles,
  children,
}: {
  vue: string;
  axes: Axes;
  etiquette: string;
  marques?: readonly Marque[];
  evite?: readonly number[];
  style?: CSSProperties;
  cibles?: ReactNode;
  children: ReactNode;
}) {
  const cloture = marques.find((m) => m.sorte === 'cloture');
  // A zone name too close to the close moves away from it, on its own side: the two labels never touch.
  const places = marques.map((m) =>
    cloture && m !== cloture && Math.abs(m.y - cloture.y) < PRES
      ? { ...m, y: Math.min(0.96, Math.max(0.04, cloture.y + (m.y < cloture.y ? -PRES : PRES))) }
      : m,
  );
  const proches = [...places.map((m) => m.y), ...evite];
  const niveaux = axes.niveaux.filter((n) => proches.every((y) => Math.abs(y - n.y) >= PRES));
  const serre = axes.temps.some((t, i) => i > 0 && t.x - axes.temps[i - 1]!.x < 0.2);
  return (
    <div className="fx-pratique-graphe">
      <div
        className="fx-pratique-champ"
        data-vue={vue}
        style={style}
        role="img"
        aria-label={etiquette}
      >
        <div className="fx-pratique-grille" key={`g-${vue}`} aria-hidden="true">
          {niveaux.map((n) => (
            <span key={n.texte} className="fx-pratique-ligne-h" style={enY(n.y)} />
          ))}
          {axes.temps.map((t) => (
            <span key={t.texte} className="fx-pratique-ligne-v" style={enX(t.x)} />
          ))}
        </div>
        {children}
      </div>
      <div className="fx-pratique-prix" key={`p-${vue}`} aria-hidden="true">
        {niveaux.map((n) => (
          <span key={n.texte} style={enY(n.y)}>
            {n.texte}
          </span>
        ))}
        {places.map((m) => (
          <span key={`${m.sorte}-${m.texte}`} data-sorte={m.sorte} style={enY(m.y)}>
            {m.texte}
          </span>
        ))}
      </div>
      <div
        className="fx-pratique-temps"
        key={`t-${vue}`}
        aria-hidden="true"
        data-serre={serre || undefined}
      >
        {axes.temps.map((t, i) => (
          <span key={t.texte} style={enX(t.x)} data-impair={i % 2 === 1 || undefined}>
            {t.texte}
          </span>
        ))}
      </div>
      {cibles ? <div className="fx-pratique-cibles">{cibles}</div> : null}
    </div>
  );
}

function Citations({ citations }: { citations: NonNullable<Etape['eliott']> }) {
  return citations.map((c) => (
    <figure key={c.minute} className="fx-pratique-citation">
      <blockquote>
        <p>{c.citation}</p>
      </blockquote>
      <figcaption className="fx-pratique-minute">
        {remplir(P['pratique.correction.minute'], { minute: minuteLue(c.minute) })}
      </figcaption>
    </figure>
  ));
}

function ListeDecisions({
  etapes,
  reponses,
}: {
  etapes: readonly Etape[];
  reponses: readonly Reponse[];
}) {
  const titre = useId();
  if (reponses.length === 0) return null;
  return (
    <section className="fx-pratique-bloc" aria-labelledby={titre}>
      <h2 id={titre} className="fx-pratique-sous-titre">
        {P['pratique.decisions.titre']}
      </h2>
      <ol className="fx-pratique-decisions">
        {reponses.map((r, i) => (
          <li key={etapes[i]!.id} className="fx-pratique-decision">
            <span className="fx-pratique-num" aria-hidden="true">
              {i + 1}
            </span>
            <div className="fx-pratique-texte">
              <p className="fx-pratique-cache">{etapes[i]!.question}</p>
              <p className="fx-pratique-choisi">{texteDuChoix(etapes[i]!, r.choix)}</p>
            </div>
            <span className="fx-pratique-pastille">{COPY[MOT_CERTITUDE[r.certitude]]}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Cadran({ juste, sens }: { juste: boolean; sens: Exercice['issue']['sens'] }) {
  const ici = caseDuCadran(juste, sens);
  const titre = useId();
  const lignes = [
    ['juste', P['pratique.cadran.juste']],
    ['a-revoir', P['pratique.cadran.a-revoir']],
  ] as const;
  const colonnes = [
    ['a-baisse', P['pratique.cadran.a-baisse']],
    ['n-a-pas-baisse', P['pratique.cadran.n-a-pas-baisse']],
  ] as const;
  return (
    <section className="fx-pratique-bloc" aria-labelledby={titre}>
      <h3 id={titre} className="fx-pratique-sous-titre">
        {P['pratique.cadran.titre']}
      </h3>
      <table className="fx-pratique-cadran">
        <thead>
          <tr>
            <td />
            {colonnes.map(([c, mot]) => (
              <th key={c} scope="col">
                {mot}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map(([l, mot]) => (
            <tr key={l}>
              <th scope="row">{mot}</th>
              {colonnes.map(([c]) => {
                const marque = ici.decision === l && ici.marche === c;
                return (
                  <td key={c} className="fx-pratique-case" data-ici={marque || undefined}>
                    {marque ? P['pratique.cadran.ici'] : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fx-pratique-discret">{P['pratique.cadran.phrase']}</p>
    </section>
  );
}

export function ExercicePratique({
  exercice,
  bougies,
  onDecisions,
  fin,
}: {
  exercice: Exercice;
  bougies: BougiesExercice;
  /** Called once, when the last decision locks: what the page keeps of the play. */
  onDecisions?: (decisions: readonly Reponse[]) => void;
  /** The way out, shown at the very end (after the correction, and the same bet when there is one). */
  fin?: React.ReactNode;
}) {
  const permis = useMouvementPermis();
  const { etapes } = exercice;
  const [reponses, setReponses] = useState<Reponse[]>([]);
  const [choix, setChoix] = useState<number | null>(null);
  const [ecran, setEcran] = useState<Ecran>('decisions');
  const [tourFilm, setTourFilm] = useState(0);
  const [filmVu, setFilmVu] = useState(false);
  const [voitPhrase, setVoitPhrase] = useState(false);
  const [suiteMontree, setSuiteMontree] = useState(false);
  const refLarge = useRef<HTMLDivElement>(null);
  const refFilm = useRef<HTMLDivElement>(null);
  const titre = useRef<HTMLHeadingElement>(null);
  const legende = useId();
  const phrase = useMemo(() => phraseDOuverture(exercice), [exercice]);

  const vues = useMemo(() => {
    const { contexte, detail, film } = bougies;
    const zonesLarges = etapes.flatMap((e) =>
      e.type === 'zone-a-choisir' && e.unite === contexte.unite
        ? e.zones.flatMap((z) => [z.haut, z.bas])
        : [],
    );
    const n = contexte.bougies.length;
    const large = placerBougies(contexte.bougies, { debut: 0, fin: n }, CHAMP, zonesLarges);
    const fin = placerBougies(detail.bougies, { debut: 0, fin: detail.bougies.length }, CHAMP);
    const debut = Math.min(rangDepuis(contexte.bougies, detail.bougies[0]!.t), n - 1);
    const zoom = transformDe(camera(n, { debut, fin: n }, large.echelle, fin.echelle));
    const etapeZone = etapes.find((e) => e.type === 'zone-a-choisir');
    const attendue =
      etapeZone?.attendu === undefined ? undefined : etapeZone.zones[etapeZone.attendu];
    const queue = Math.min(QUEUE_DU_FILM, detail.bougies.length);
    const suite = [...detail.bougies.slice(-queue), ...film.bougies];
    const semaine = placerBougies(
      suite,
      { debut: 0, fin: suite.length },
      CHAMP,
      attendue ? [attendue.haut, attendue.bas] : [],
    );
    const fermeture = detail.bougies.at(-1)!.c;
    return {
      large,
      fin,
      zoom,
      semaine,
      queue,
      attendue,
      fermeture,
      coupe: queue / suite.length,
      cloture: yDe(fermeture, semaine.echelle, CHAMP.hauteur),
      axesLarge: axesDe(large, contexte.bougies, contexte.unite),
      axesFin: axesDe(fin, detail.bougies, detail.unite),
      axesSemaine: axesDe(semaine, suite, film.unite),
    };
  }, [bougies, etapes]);

  const k = reponses.length;
  const etape = etapes[k];
  const fini = k === etapes.length;
  const cle = `${ecran}-${k}`;
  const vu = useRef(cle);
  useEffect(() => {
    if (vu.current === cle) return;
    vu.current = cle;
    titre.current?.focus();
  }, [cle]);

  useNaissances(refLarge, { actif: permis, tour: 0, ecart: ECART_LARGE });
  useNaissances(refFilm, {
    actif: permis && ecran !== 'decisions' && ecran !== 'note',
    tour: tourFilm,
    ecart: ECART_FILM,
    pauseMs: phrase ? PAUSE_OUVERTURE : 0,
    onFin: () => setFilmVu(true),
    onTemps: (t) => setVoitPhrase(t >= DUREE_NAISSANCE && t < FIN_DE_LA_PHRASE),
  });

  const verrouiller = (certitude: Certitude) => {
    if (choix === null || fini) return;
    const suivantes = [...reponses, { choix, certitude }];
    setReponses(suivantes);
    setChoix(null);
    if (suivantes.length === etapes.length) {
      setEcran('note');
      onDecisions?.(suivantes);
    }
  };

  const naitre = (rang: number) => ({ '--k': rang, '--p': permis ? 0 : 1 }) as CSSProperties;
  const instrument = exercice.marche.instrument;
  const enDetail = etape !== undefined && etape.unite !== bougies.contexte.unite;
  const etapeZone = etapes.findIndex((e) => e.type === 'zone-a-choisir');
  const zoneRetenue: Zone | undefined = (() => {
    const e = etapes[etapeZone];
    const r = reponses[etapeZone];
    return e?.type === 'zone-a-choisir' && r ? e.zones[r.choix] : undefined;
  })();
  const retenueFine = zoneRetenue ? placerZone(zoneRetenue, vues.fin.echelle, CHAMP.hauteur) : null;
  const choixLecture = fini ? reponses.map((r) => r.choix) : null;
  const unite = etape ? etape.unite : ecran === 'note' ? null : bougies.film.unite;
  const zonesDeLEtape =
    etape?.type === 'zone-a-choisir' && !enDetail
      ? etape.zones.map((z) => placerZone(z, vues.large.echelle, CHAMP.hauteur))
      : [];
  const zoneDuFilm = vues.attendue
    ? placerZone(vues.attendue, vues.semaine.echelle, CHAMP.hauteur)
    : null;

  return (
    <article className="fx-pratique">
      <header className="fx-pratique-tete">
        <p className="fx-pratique-contexte">
          <span className="fx-pratique-paire">{instrument}</span>
          {unite ? <span>{unite}</span> : null}
          <span>
            {remplir(P['pratique.moment'], { date: dateDuMoment(exercice.marche.film.depuis) })}
          </span>
        </p>
        {etape ? (
          <div className="fx-pratique-avancee">
            <p className="fx-pratique-etape">
              {remplir(P['pratique.etape'], { n: k + 1, total: etapes.length })}
            </p>
            <ol
              className="fx-pratique-segments"
              aria-hidden="true"
              style={{ '--fx-pratique-n': etapes.length } as CSSProperties}
            >
              {etapes.map((e, i) => (
                <li key={e.id} data-etat={i < k ? 'fait' : i === k ? 'ici' : undefined} />
              ))}
            </ol>
          </div>
        ) : null}
      </header>

      {etape ? (
        <>
          {k === 0 ? <p className="fx-pratique-phrase">{exercice.contexte.phrase}</p> : null}
          <div className="fx-pratique-plaque">
            <Graphique
              vue={enDetail ? 'detail' : 'large'}
              axes={enDetail ? vues.axesFin : vues.axesLarge}
              etiquette={remplir(P['pratique.graphique'], { unite: etape.unite, instrument })}
              style={{ '--fx-pratique-zoom': vues.zoom } as CSSProperties}
              marques={
                enDetail && zoneRetenue && retenueFine?.dedans
                  ? [{ y: centreDe(retenueFine), texte: zoneRetenue.nom, sorte: 'zone' }]
                  : []
              }
              evite={zonesDeLEtape.filter((z) => z.dedans).map(centreDe)}
              cibles={
                etape.type === 'zone-a-choisir' && !enDetail
                  ? etape.zones.map((z, i) => {
                      const place = zonesDeLEtape[i]!;
                      if (!place.dedans) return null;
                      // The 44 px target spans the field and the price column ; its name sits in that column.
                      return (
                        <button
                          key={z.nom}
                          type="button"
                          className="fx-pratique-bande"
                          style={placeDeZone(place)}
                          aria-pressed={choix === i}
                          aria-label={remplir(P['pratique.zone.nom'], { nom: z.nom })}
                          aria-describedby={`${legende}-${z.nom}`}
                          onClick={() => setChoix(i)}
                        >
                          <span className="fx-pratique-bande-nom" aria-hidden="true">
                            {z.nom}
                          </span>
                        </button>
                      );
                    })
                  : null
              }
            >
              <div className="fx-pratique-couche fx-pratique-camera" ref={refLarge}>
                <div className="fx-bougies">
                  <Bougies bougies={vues.large.bougies} champ={vues.large.champ} styleDe={naitre} />
                </div>
              </div>
              <div className="fx-pratique-couche fx-pratique-fin">
                {retenueFine?.dedans ? (
                  <span className="fx-pratique-zone" style={placeDeZone(retenueFine)} />
                ) : null}
                <div className="fx-bougies">
                  <Bougies bougies={vues.fin.bougies} champ={vues.fin.champ} />
                </div>
              </div>
              {zonesDeLEtape.map((place, i) =>
                place.dedans ? (
                  <span
                    key={i}
                    className="fx-pratique-zone"
                    data-choisie={choix === i || undefined}
                    style={placeDeZone(place)}
                  />
                ) : null,
              )}
            </Graphique>
          </div>

          <section className="fx-pratique-carte" aria-labelledby={`${legende}-q`}>
            <h2 id={`${legende}-q`} ref={titre} tabIndex={-1} className="fx-pratique-question">
              {etape.question}
            </h2>
            {etape.type === 'choix' ? (
              <ul className="fx-pratique-options">
                {etape.options.map((o, i) => (
                  <li key={o}>
                    <button
                      type="button"
                      className="fx-pratique-option"
                      aria-pressed={choix === i}
                      onClick={() => setChoix(i)}
                    >
                      {o}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <p className="fx-pratique-discret">{P['pratique.zone.consigne']}</p>
                <dl className="fx-pratique-legende">
                  {etape.zones.map((z, i) => (
                    <div key={z.nom} data-choisie={choix === i || undefined}>
                      <dt>{z.nom}</dt>
                      <dd id={`${legende}-${z.nom}`}>{z.dit}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {/* Sent by the server but never hydrated, a form without method was sent by the browser itself, in GET :
                POST, and each button waits for the hydration (garde, EnvoiGarde), as the review form does. */}
            <form
              className="fx-pratique-verrou"
              method="post"
              data-fx-garde=""
              onSubmit={(e) => e.preventDefault()}
            >
              <BoutonsCertitude
                choisi={choix !== null}
                envoi={false}
                plein={false}
                garde
                onTouche={verrouiller}
              />
            </form>
          </section>
        </>
      ) : null}

      {ecran === 'note' && choixLecture ? (
        <NoteEcran
          exercice={exercice}
          choix={choixLecture}
          titre={titre}
          onFilm={() => setEcran('film')}
        />
      ) : null}

      {(ecran === 'film' || ecran === 'suite') && choixLecture ? (
        <section className="fx-pratique-ecran" aria-labelledby={`${legende}-f`}>
          <h2
            id={`${legende}-f`}
            ref={ecran === 'film' ? titre : undefined}
            tabIndex={-1}
            className="fx-pratique-titre"
          >
            {P['pratique.film.titre']}
          </h2>
          <div className="fx-pratique-plaque">
            <Graphique
              vue="film"
              axes={vues.axesSemaine}
              etiquette={remplir(P['pratique.graphique'], {
                unite: bougies.film.unite,
                instrument,
              })}
              marques={[
                ...(vues.attendue && zoneDuFilm?.dedans
                  ? [{ y: centreDe(zoneDuFilm), texte: vues.attendue.nom, sorte: 'zone' as const }]
                  : []),
                {
                  y: part(vues.cloture),
                  texte: prixLu(vues.fermeture, 4),
                  sorte: 'cloture' as const,
                },
              ]}
            >
              {zoneDuFilm?.dedans ? (
                <span
                  className="fx-pratique-zone"
                  data-attendue=""
                  style={placeDeZone(zoneDuFilm)}
                />
              ) : null}
              <span className="fx-pratique-cloture" style={enY(part(vues.cloture))} />
              <div className="fx-bougies">
                <Bougies
                  bougies={vues.semaine.bougies.slice(0, vues.queue)}
                  champ={vues.semaine.champ}
                />
              </div>
              <div className="fx-bougies fx-pratique-film" ref={refFilm}>
                <Bougies
                  bougies={vues.semaine.bougies.slice(vues.queue)}
                  champ={vues.semaine.champ}
                  styleDe={naitre}
                />
              </div>
              <span className="fx-pratique-coupe" style={enX(vues.coupe)}>
                <span className="fx-pratique-coupe-mot">
                  {remplir(P['pratique.film.coupe'], { jour: jourDeLaCoupe(bougies.coupe) })}
                </span>
              </span>
              {phrase && permis ? (
                <figure
                  className="fx-pratique-bulle"
                  data-visible={voitPhrase || undefined}
                  style={{ ...enX(vues.coupe), ...enY(part(vues.cloture)) }}
                >
                  <blockquote>
                    <p>{phrase.texte}</p>
                  </blockquote>
                  <figcaption className="fx-pratique-minute">
                    {remplir(P['pratique.correction.minute'], { minute: minuteLue(phrase.minute) })}
                  </figcaption>
                </figure>
              ) : null}
            </Graphique>
            {permis ? (
              <div className="fx-pratique-pied">
                <button
                  type="button"
                  className="fx-btn fx-btn-calme"
                  onClick={() => setTourFilm((t) => t + 1)}
                >
                  {COPY['carte.schema.rejouer']}
                </button>
              </div>
            ) : null}
          </div>
          {phrase && !permis ? (
            <div className="fx-pratique-bloc">
              <p className="fx-pratique-etiquette">{P['pratique.film.a-l-ouverture']}</p>
              <Citations citations={[{ minute: phrase.minute, citation: phrase.texte }]} />
            </div>
          ) : null}
          {filmVu || !permis ? (
            <Correction exercice={exercice} choix={choixLecture} reponses={reponses} />
          ) : null}
          {(filmVu || !permis) && exercice.suite_meme_pari && ecran === 'film' ? (
            <button type="button" className="fx-btn" onClick={() => setEcran('suite')}>
              {COPY['etape.continuer']}
            </button>
          ) : null}
        </section>
      ) : null}

      {ecran === 'suite' && exercice.suite_meme_pari ? (
        <section className="fx-pratique-ecran fx-pratique-carte" aria-labelledby={`${legende}-s`}>
          <h2 id={`${legende}-s`} ref={titre} tabIndex={-1} className="fx-pratique-titre">
            {P['pratique.suite.titre']}
          </h2>
          <p className="fx-pratique-question">{exercice.suite_meme_pari.question}</p>
          <p className="fx-pratique-discret">{P['pratique.suite.consigne']}</p>
          {suiteMontree && exercice.suite_meme_pari.eliott ? (
            <Citations citations={exercice.suite_meme_pari.eliott} />
          ) : exercice.suite_meme_pari.eliott ? (
            <button
              type="button"
              className="fx-btn fx-btn-calme"
              onClick={() => setSuiteMontree(true)}
            >
              {P['pratique.suite.voir']}
            </button>
          ) : null}
        </section>
      ) : null}

      {fin &&
      choixLecture &&
      (filmVu || !permis) &&
      (ecran === 'suite' || !exercice.suite_meme_pari) ? (
        <div className="fx-pratique-pied" data-fin="">
          {fin}
        </div>
      ) : null}

      <ListeDecisions etapes={etapes} reponses={reponses} />
    </article>
  );
}

function NoteEcran({
  exercice,
  choix,
  titre,
  onFilm,
}: {
  exercice: Exercice;
  choix: readonly number[];
  titre: RefObject<HTMLHeadingElement | null>;
  onFilm: () => void;
}) {
  const note = noteDuProcessus(exercice, choix);
  const id = useId();
  const MOT = {
    juste: 'pratique.note.juste',
    ecart: 'pratique.note.ecart',
    'sans-attendu': 'pratique.note.libre',
  } as const;
  return (
    <section className="fx-pratique-ecran" aria-labelledby={id}>
      <h2 id={id} ref={titre} tabIndex={-1} className="fx-pratique-titre">
        {P['pratique.note.titre']}
      </h2>
      <p className="fx-pratique-discret">{P['pratique.note.intro']}</p>
      <div className="fx-pratique-carte">
        <div className="fx-pratique-score">
          <p className="fx-pratique-chiffre">
            {remplir(P['pratique.note.chiffre'], { n: note.justes, total: note.jugees })}
          </p>
          <p className="fx-pratique-discret">
            {note.justes > 1 ? P['pratique.note.suivent'] : P['pratique.note.suit']}
          </p>
        </div>
        <ol className="fx-pratique-note">
          {note.lignes.map((l, i) => (
            <li key={l.etape.id} className="fx-pratique-ligne">
              <span className="fx-pratique-num" aria-hidden="true">
                {i + 1}
              </span>
              <div className="fx-pratique-texte">
                <p className="fx-pratique-q">{l.etape.question}</p>
                <p className="fx-pratique-choisi">{texteDuChoix(l.etape, l.choix)}</p>
                {l.verdict === 'ecart' && l.etape.attendu !== undefined ? (
                  <p className="fx-pratique-q">
                    {remplir(P['pratique.note.plan-dit'], {
                      plan: texteDuChoix(l.etape, l.etape.attendu),
                    })}
                  </p>
                ) : null}
                {l.etape.regle ? <p className="fx-pratique-q">{l.etape.regle}</p> : null}
              </div>
              <span className="fx-pratique-verdict" data-verdict={l.verdict}>
                {P[MOT[l.verdict]]}
              </span>
            </li>
          ))}
        </ol>
        <details className="fx-pratique-repli">
          <summary>{remplir(P['pratique.note.regles'], { n: note.regles.length })}</summary>
          <ul className="fx-pratique-regles">
            {note.regles.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </details>
      </div>
      <button type="button" className="fx-btn" onClick={onFilm}>
        {P['pratique.film.lancer']}
      </button>
    </section>
  );
}

function Correction({
  exercice,
  choix,
  reponses,
}: {
  exercice: Exercice;
  choix: readonly number[];
  reponses: readonly Reponse[];
}) {
  const id = useId();
  const divergent = premierPasDivergent(exercice, choix);
  const juste = divergent === null;
  const i = divergent ?? pasLePlusDifficile(exercice);
  const etape = exercice.etapes[i]!;
  const r = reponses[i]!;
  return (
    <section className="fx-pratique-carte fx-pratique-correction" aria-labelledby={id}>
      <h3 id={id} className="fx-pratique-sous-titre">
        {juste ? P['pratique.correction.juste.titre'] : P['pratique.correction.ecart']}
      </h3>
      {juste ? <p className="fx-pratique-discret">{P['pratique.correction.juste.intro']}</p> : null}
      <p className="fx-pratique-question">{etape.question}</p>
      <dl className="fx-pratique-compare">
        <div>
          <dt>{P['pratique.note.ta-decision']}</dt>
          <dd>{texteDuChoix(etape, r.choix)}</dd>
        </div>
        {!juste && etape.attendu !== undefined ? (
          <div data-plan="">
            <dt>{P['pratique.note.plan']}</dt>
            <dd>{texteDuChoix(etape, etape.attendu)}</dd>
          </div>
        ) : null}
      </dl>
      {etape.eliott ? (
        <>
          <p className="fx-pratique-etiquette">{P['pratique.correction.ses-mots']}</p>
          <Citations citations={etape.eliott} />
        </>
      ) : etape.regle ? (
        <>
          <p className="fx-pratique-etiquette">{P['pratique.correction.regle']}</p>
          <p>{etape.regle}</p>
        </>
      ) : null}
      <Cadran juste={juste} sens={exercice.issue.sens} />
    </section>
  );
}
