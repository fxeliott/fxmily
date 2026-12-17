'use client';

import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';

import {
  RISQUE_MAX,
  RISQUE_MIN,
  SYSTEME_IMAGINAIRE,
  probaSerieAuMoins,
  resumerTirages,
  simuler,
} from '@/lib/pedagogie/simulateur';
import {
  empiler,
  formaterPct,
  lirePrediction,
  lireRisque,
  pireBaisse,
  remplir,
  serieLaPlusLongue,
  tradesDoubles,
} from '@/lib/pedagogie/simulateur-lecture';

import { BoutonSecondaire, RepliSchema, SurfaceSchema, type SchemaProps } from './commun';
import { EnvoiGarde } from '@/components/pedagogie/envoi-garde';
import { COPY as T } from '@/lib/pedagogie/copy';
import {
  corpsEnJeu,
  creuxDe,
  echelle,
  enJeu,
  grain,
  placeDuGrain,
  sorts,
} from '@/lib/pedagogie/gravure/f-carte7-mise';
import { surface } from '@/lib/pedagogie/lumiere';

/**
 * The risk simulator of cards 5 and 7.
 *
 * Why it looks like this: the member types HIS risk (an empty field, never a proposed number), may predict his worst
 * losing streak first (who predicts understands), then watches one path of 200 trades of an imaginary system draw
 * itself trade by trade (pausable, skippable: WCAG 2.2.2), with the longest streak and the worst fall pointed at. The
 * same seed replays « je double après une perte » on the very same trades, so the only visible difference is his rule.
 * Then 100 paths of the same system as 100 dots (their worst fall), because one draw teaches nothing (Hertwig 2004):
 * the counts of falls of 20 % or more, of half or more, and of accounts wiped out by doubling. Never the mean, never
 * the best path, never the final balance as the hero, no celebration, no red nor green, no zone coloured.
 * `reglage=serie` (card 5) stresses the streaks; `reglage=double` (card 7) ties the switch to the four cases: a loss
 * of the planned size is a cost of the system, a doubled trade a deviation from the rule.
 * The engine (simulateur.ts) is untouched; what the screen points at comes from simulateur-lecture.ts. Words: the simulateur.* keys
 * of copy.ts.
 */

type Mode = 'fixe' | 'double-apres-perte';
type Etape = 'joue' | 'pause' | 'fini';
interface Partie {
  risque: number;
  graine: number;
  prediction: number | null;
}

const SYS = SYSTEME_IMAGINAIRE;
const N = SYS.nombreTrades;
/** The whole path in about 4 s: 20 ms a trade, short enough never to make anyone wait, and it can be skipped. */
const DUREE_MS = 4000;
const REJEUX = 100;
const NB = String.fromCharCode(0xa0);

const nouvelleGraine = () => Math.floor(Math.random() * 2 ** 31);
const mouvementReduit = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pertes = (n: number) => (n === 1 ? T['simulateur.mot.perte'] : T['simulateur.mot.pertes']);
const risqueEcrit = (r: number) => `${String(r).replace('.', ',')}${NB}%`;

export function Schema({ attributs, onGeste }: SchemaProps) {
  const reglage = attributs['reglage'] === 'double' ? 'double' : 'serie';
  const base = useId();
  const champ = useRef<HTMLInputElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const depuis = useRef(0);
  /** The last run handed to the journal (`dire`). */
  const dit = useRef('');
  const [saisie, setSaisie] = useState('');
  const [saisiePrediction, setSaisiePrediction] = useState('');
  const [tente, setTente] = useState(false);
  const [mode, setMode] = useState<Mode>('fixe');
  const [partie, setPartie] = useState<Partie | null>(null);
  const [etape, setEtape] = useState<Etape>('fini');
  const [vus, setVus] = useState(0);
  const [largeur, setLargeur] = useState(320);

  const lecture = lireRisque(saisie, RISQUE_MIN, RISQUE_MAX);
  const fini = partie !== null && etape === 'fini';

  const calcul = useMemo(() => (partie ? calculer(partie) : null), [partie]);

  // The drawing, trade by trade; `depuis` is where a resume starts, so a pause loses nothing.
  useEffect(() => {
    if (etape !== 'joue') return;
    let id = 0;
    const t0 = performance.now() - (depuis.current / N) * DUREE_MS;
    const pas = (t: number) => {
      const n = Math.min(N, Math.floor(((t - t0) / DUREE_MS) * N));
      setVus(n);
      if (n >= N) setEtape('fini');
      else id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [etape, partie, mode]);

  // SVG at 1 unit = 1 CSS px: the drawing follows the width of its column, observed again once the scene is mounted
  // (a dependency the hooks rule can read, not an expression).
  const avecPartie = partie !== null;
  useEffect(() => {
    const el = scene.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(
      ([e]) => e && setLargeur(Math.max(240, Math.round(e.contentRect.width))),
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [avecPartie]);

  const demarrer = () => {
    depuis.current = 0;
    if (mouvementReduit()) {
      setVus(N);
      setEtape('fini');
    } else {
      setVus(0);
      setEtape('joue');
    }
  };
  // What he set and what he predicted, with the seed and the sizing that draw these very trades again. Handed at
  // each run he starts (Jouer, Rejouer, a change of sizing on a run): one row of his journal each. The same run
  // started again says nothing new and is not handed twice (« Jouer » keeps the seed, so a held
  // Enter sent one identical row per repeat of the key).
  const dire = (p: Partie, dimensionnement: Mode) => {
    const geste = {
      exercice: 'simulateur-risque',
      reglage,
      dimensionnement,
      ...p,
      version: 1,
    } as const;
    const empreinte = JSON.stringify(geste);
    if (empreinte === dit.current) return;
    dit.current = empreinte;
    onGeste?.(geste);
  };
  const lancer = (graine: number, risque: number) => {
    const p = { risque, graine, prediction: lirePrediction(saisiePrediction, N) };
    setPartie(p);
    demarrer();
    dire(p, mode);
  };
  // Jouer keeps the trades already drawn (a new risk on the same trades); Rejouer draws other trades.
  const jouer = () => {
    if (lecture.etat !== 'ok') {
      setTente(true);
      champ.current?.focus();
      return;
    }
    lancer(partie?.graine ?? nouvelleGraine(), lecture.valeur);
  };
  const rejouer = () => {
    const risque = lecture.etat === 'ok' ? lecture.valeur : partie?.risque;
    if (risque !== undefined) lancer(nouvelleGraine(), risque);
  };
  const choisirMode = (m: Mode) => {
    if (m === mode) return;
    setMode(m);
    if (partie) {
      demarrer();
      dire(partie, m);
    }
  };

  const aide =
    lecture.etat === 'hors-bornes'
      ? T['simulateur.risque.hors-bornes']
      : lecture.etat === 'illisible'
        ? T['simulateur.risque.illisible']
        : lecture.etat === 'vide' && tente
          ? T['simulateur.risque.vide']
          : T['simulateur.risque.aide'];
  const erreur =
    lecture.etat === 'hors-bornes' ||
    lecture.etat === 'illisible' ||
    (lecture.etat === 'vide' && tente);

  // The common surface of the schemas (radius, light, one title form, « Rejouer » bottom right), no
  // product kicker above the title ; the system and the settings side by side once the surface is wide.
  return (
    <SurfaceSchema
      id="simulateur-risque"
      className="fx-sim"
      data-reglage={reglage}
      data-mode={mode}
      titre={T[reglage === 'double' ? 'simulateur.titre.double' : 'simulateur.titre.serie']}
      onRejouer={fini ? rejouer : undefined}
    >
      {/* Never hydrated, the browser sent this form itself and reloaded the card ;
          its button waits for the hydration (EnvoiGarde, so Enter plays nothing either), and it is a POST all the same. */}
      <form
        className="fx-sim-reglages"
        method="post"
        data-fx-garde=""
        onSubmit={(e) => {
          e.preventDefault();
          jouer();
        }}
        noValidate
      >
        <div className="fx-sim-champ-bloc">
          <label className="fx-sim-champ-libelle" htmlFor={`${base}-risque`}>
            {T['simulateur.risque.libelle']}
          </label>
          <div className="fx-sim-champ-cadre" data-erreur={erreur ? '' : undefined}>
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
              aria-invalid={erreur || undefined}
            />
            <span className="fx-sim-champ-unite" aria-hidden="true">
              %
            </span>
          </div>
          <p
            id={`${base}-risque-aide`}
            className="fx-sim-champ-aide"
            data-erreur={erreur ? '' : undefined}
          >
            {aide}
          </p>
        </div>

        <div className="fx-sim-champ-bloc">
          <span className="fx-sim-champ-libelle fx-sim-champ-libelle-doux">
            {T['simulateur.prediction.libelle']}
          </span>
          <label className="fx-sim-prediction" htmlFor={`${base}-prediction`}>
            {remplir(T['simulateur.prediction.question'], { nombreDeTrades: N })}
          </label>
          <div className="fx-sim-champ-cadre fx-sim-champ-court">
            <input
              id={`${base}-prediction`}
              className="fx-sim-champ"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={saisiePrediction}
              onChange={(e) => setSaisiePrediction(e.target.value)}
            />
          </div>
        </div>

        {/* The one secondary button of the schemas, kept a submit so Enter in a field plays. */}
        <EnvoiGarde
          className="fx-carte-bouton fx-sim-jouer"
          aria-disabled={lecture.etat !== 'ok'}
          aria-describedby={`${base}-risque-aide`}
        >
          <svg aria-hidden="true" viewBox="0 0 18 18" width="18" height="18">
            <path d="M6 4.2v9.6L13.6 9z" fill="currentColor" />
          </svg>
          <span>{T['simulateur.jouer']}</span>
        </EnvoiGarde>
      </form>

      {partie && calcul ? (
        <div className="fx-sim-scene" ref={scene}>
          <fieldset className="fx-sim-modes">
            <legend className="fx-sim-modes-libelle">{T['simulateur.mode.libelle']}</legend>
            <div className="fx-sim-modes-piste">
              {(['fixe', 'double-apres-perte'] as const).map((m) => (
                <label key={m} className="fx-sim-option" data-actif={m === mode ? '' : undefined}>
                  <input
                    type="radio"
                    name={`${base}-mode`}
                    checked={m === mode}
                    onChange={() => choisirMode(m)}
                  />
                  {/* The words of the curves' legend: two halves of one line each at 390 (« Je garde la même taille »
                      broke on two lines against « Je double » on one), and the switch names what the curves name. */}
                  <span>
                    {T[m === 'fixe' ? 'simulateur.legende.fixe' : 'simulateur.legende.double']}
                  </span>
                </label>
              ))}
            </div>
            {mode === 'double-apres-perte' ? (
              <p className="fx-sim-memes">{T['simulateur.memes-trades']}</p>
            ) : null}
          </fieldset>

          {mode === 'double-apres-perte' ? (
            <CentComptes
              vides={calcul.centDouble.ruinesSur100}
              tienVide={calcul.double.ruine}
              fini={fini}
              largeur={largeur}
            />
          ) : null}
          <Parcours
            calcul={calcul}
            mode={mode}
            vus={vus}
            fini={fini}
            largeur={largeur}
            descr={`${base}-lecteur`}
          />

          {fini ? null : (
            <div className="fx-sim-commandes">
              <BoutonSecondaire
                onClick={() => {
                  if (etape === 'joue') setEtape('pause');
                  else {
                    depuis.current = vus;
                    setEtape('joue');
                  }
                }}
              >
                {T[etape === 'joue' ? 'simulateur.pause' : 'simulateur.reprendre']}
              </BoutonSecondaire>
              <BoutonSecondaire
                onClick={() => {
                  setVus(N);
                  setEtape('fini');
                }}
              >
                {T['simulateur.aller-au-resultat']}
              </BoutonSecondaire>
              <span className="fx-sim-avancement" aria-hidden="true">
                {remplir(T['simulateur.graphe.avancement'], { n: vus, total: N })}
              </span>
            </div>
          )}

          {fini ? (
            <Resultat calcul={calcul} mode={mode} partie={partie} reglage={reglage} base={base} />
          ) : null}
        </div>
      ) : (
        <Apercu />
      )}

      {/* The simulator says less before it is played ; the imaginary system is one tap away. */}
      <RepliSchema className="fx-sim-explication">
        <div className="fx-carte-plan fx-sim-systeme">
          <p className="fx-sim-systeme-titre">{T['simulateur.systeme.titre']}</p>
          <dl className="fx-sim-faits">
            <div>
              <dt>{T['simulateur.systeme.gagnants']}</dt>
              <dd>{T['simulateur.systeme.gagnants.valeur']}</dd>
            </div>
            <div>
              <dt>{T['simulateur.systeme.gain']}</dt>
              <dd>
                {remplir(T['simulateur.systeme.gain.valeur'], {
                  gain: String(SYS.gainEnR).replace('.', ','),
                })}
              </dd>
            </div>
            <div>
              <dt>{T['simulateur.systeme.trades']}</dt>
              <dd>{remplir(T['simulateur.systeme.trades.valeur'], { nombreDeTrades: N })}</dd>
            </div>
          </dl>
          <p className="fx-sim-systeme-texte">{T['simulateur.systeme.texte']}</p>
        </div>
      </RepliSchema>
      <p className="fx-sim-avertissement">{T['simulateur.avertissement']}</p>
      {/* « Rejouer » is the surface's own, bottom right ; what it draws is said just above it. */}
      {fini ? <p className="fx-sim-rejouer-aide">{T['simulateur.rejouer.aide']}</p> : null}
    </SurfaceSchema>
  );
}

/** Everything one play shows, from one risk and one seed: both sizings on the same trades, and their 100 replays. */
function calculer(partie: Partie) {
  const p = { ...SYS, risquePct: partie.risque, graine: partie.graine };
  const fixe = simuler({ ...p, dimensionnement: 'fixe' });
  const double = simuler({ ...p, dimensionnement: 'double-apres-perte' });
  return {
    fixe,
    double,
    serie: serieLaPlusLongue(fixe.issues),
    baisseFixe: pireBaisse(fixe.capital),
    baisseDouble: pireBaisse(double.capital),
    doubles: tradesDoubles(double.issues),
    enJeuFixe: enJeu(fixe.capital, fixe.issues, partie.risque, SYS.gainEnR, false),
    enJeuDouble: enJeu(double.capital, double.issues, partie.risque, SYS.gainEnR, true),
    centFixe: resumerTirages({ ...p, dimensionnement: 'fixe' }, REJEUX),
    centDouble: resumerTirages({ ...p, dimensionnement: 'double-apres-perte' }, REJEUX),
  };
}
type Calcul = ReturnType<typeof calculer>;

interface ParcoursProps {
  calcul: Calcul;
  mode: Mode;
  vus: number;
  fini: boolean;
  largeur: number;
  descr: string;
}

/**
 * Doubling, the hundred accounts before his own: one path that went well is luck, and the eye would keep its climb. Each
 * round is one path of the same system, ink when it was emptied ; his own lights up once his path is drawn.
 */
const CentComptes = memo(function CentComptes({
  vides,
  tienVide,
  fini,
  largeur: L,
}: {
  vides: number;
  tienVide: boolean;
  fini: boolean;
  largeur: number;
}) {
  const ronds = sorts(vides, tienVide, L);
  const pas = L / (ronds.filter((r) => r.cy === ronds[0]!.cy).length || 1);
  const r = Math.min(5.5, pas * 0.34);
  const H = Math.ceil(Math.max(...ronds.map((p) => p.cy)) + r + 4);
  const tien = fini ? ronds.find((p) => p.tien) : undefined;
  return (
    <div className="fx-sim-sort">
      <p>{remplir(T['simulateur.cent.vides'], { k: vides })}</p>
      <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} aria-hidden="true">
        {ronds.map((p) =>
          p === tien ? null : (
            <circle
              key={`${p.cx}-${p.cy}`}
              cx={p.cx}
              cy={p.cy}
              r={r}
              data-vide={p.vide ? '' : undefined}
            />
          ),
        )}
        {tien ? (
          <circle
            cx={tien.cx}
            cy={tien.cy}
            r={r + 1.5}
            data-vide={tien.vide ? '' : undefined}
            data-tien=""
          />
        ) : null}
      </svg>
    </div>
  );
});

/**
 * One path: the account trade by trade, its corners kept (each is a fact), in the soft light of what is at stake at each
 * trade, so doubling is felt: the light swells with each loss and closes with the win. The start is a level, the longest
 * streak a soft band, the worst fall the hollow under its high. It stops short of the edge, on the round of where he is.
 */
/** The air kept at the right of the path, where its ground melts. */
const QUEUE = 24;
/** The height follows the surface, 960 px wide from 1024 px (886 of drawing): never a flat strip. */
const hauteurParcours = (L: number) => (L < 560 ? 240 : L < 800 ? 290 : 330);

function Parcours({ calcul: c, mode, vus, fini, largeur: L, descr }: ParcoursProps) {
  const id = useId();
  const H = hauteurParcours(L);
  const haut = 34;
  const bas = 38;
  const double = mode === 'double-apres-perte';
  const courbes = double ? [c.fixe.capital, c.double.capital] : [c.fixe.capital];
  // The scale is set by the whole paths and all that is at stake on them, not the drawn part: it never jumps while the
  // path draws itself, and the light stays inside the drawing.
  const mises = double ? c.enJeuDouble : c.enJeuFixe;
  const sol = H - bas;
  const y = echelle([...courbes.flat(), ...mises.flatMap((m) => [m.haut, m.bas])], haut, sol);
  const x = (j: number) => (j / N) * (L - QUEUE);
  const trace = (cap: readonly number[]) =>
    cap
      .slice(0, Math.min(cap.length, vus + 1))
      .map((v, j) => `${j ? 'L' : 'M'}${x(j).toFixed(1)} ${y(v).toFixed(1)}`)
      .join('');

  const active = double ? c.double : c.fixe;
  /** The last trade drawn: where the light is while the path draws itself. */
  const bout = Math.min(vus, active.capital.length - 1);
  /** The other sizing stops earlier too when its account is wiped out (a high risk does it to both). */
  const boutFixe = Math.min(vus, c.fixe.capital.length - 1);
  const xBout = x(bout);
  const yBout = y(active.capital[bout]!);
  /** The ground between the start and the path: what it costs, then what it brings back. It goes on level past its last
      point, under its veil, so no edge is seen. */
  const matiere = surface(
    [
      ...active.capital.slice(0, vus + 1).map((v, j) => [x(j), y(v)] as const),
      [xBout + QUEUE, yBout] as const,
    ],
    y(100),
  );
  const baisse = double ? c.baisseDouble : c.baisseFixe;
  const { debut, longueur } = c.serie;
  const libSerie = remplir(T['simulateur.graphe.serie'], { n: longueur, pertes: pertes(longueur) });
  const largeurLib = largeurTexte(libSerie, 15);
  const centre = x(debut + longueur / 2);
  const xLib = Math.max(largeurLib / 2, Math.min(L - largeurLib / 2, centre));
  const xb = x(baisse.creux);
  const libBaisse = active.ruine ? T['simulateur.graphe.vide'] : formaterPct(baisse.pct);
  const corps = corpsEnJeu(mises, active.capital, x, y, vus);
  /** Still drawing itself: only then is there a light under its last point. */
  const enRoute = !fini;
  /** Doubling, and still there at the end: luck. Its line stays, quieter, its light goes out, the hundred accounts speak. */
  const survit = double && fini && !active.ruine;
  /** The account is wiped out: its light is out, at the trade it happens, while the other path goes on. */
  const eteint = active.ruine && bout === active.capital.length - 1;

  // No label ever collides (« Départ » and the fall's figure once sat on each other, and the path
  // through « Départ »). Each label tries its places in order and takes the first one that stays in the drawing and
  // that no curve, no line of the fall and no label already placed passes through. The whole paths decide, so a label
  // never moves while the path draws itself.
  const yCreux = y(active.capital[baisse.creux]!);
  const xFin = x(active.capital.length - 1);
  const obstacles: Boite[] = [];
  if (longueur > 0) obstacles.push(boite({ x: xLib, y: 16, ancre: 'middle' }, largeurLib, 15));
  if (!active.ruine) obstacles.push({ x: xb - 8, y: yCreux - 8, l: 16, h: 16 });
  // The level of the start, and the round at the end of the path.
  obstacles.push({ x: 0, y: y(100) - 2, l: L, h: 4 });
  obstacles.push({ x: xFin - 10, y: y(active.capital.at(-1)!) - 10, l: 20, h: 20 });
  /** The figures are read once the path is drawn: only a light that stays then can be under them. */
  const allume = !double || active.ruine;
  // The box carries a 3 px margin: kept whole inside the drawing, the word stays clear of its edges.
  const libre = (b: Boite, marge: number) =>
    b.x >= 0 &&
    b.x + b.l <= L &&
    b.y >= haut - 8 &&
    b.y + b.h <= H &&
    !traverse(b, courbes, x, y) &&
    !(allume ? mises : []).some(
      (m, i) =>
        x(i + 1) >= b.x - marge &&
        x(i) <= b.x + b.l + marge &&
        y(m.bas) >= b.y - marge &&
        y(m.haut) <= b.y + b.h + marge,
    ) &&
    !obstacles.some((o) => chevauche(b, o));
  // Measured on 192 plays (sim-c3.mjs): near a path that hugs its start line or two crossing paths, no place near the
  // point can be free. So the drawing keeps a floor band under the paths (`bas`), where no path ever goes: the label of
  // a wiped account always sits there, under its dot ; the fall's figure goes there when none of its near places is free. « Départ » left the drawing for the legend: it can never be crossed there.
  const largeurBaisse = largeurTexte(libBaisse, 15);
  const xAncre = active.ruine ? xFin : xb;
  const auSol: Place = {
    x: Math.max(largeurBaisse / 2, Math.min(L - largeurBaisse / 2, xAncre)),
    y: H - 5,
    ancre: 'middle',
  };
  // Read once the path is drawn, so it is looked for once: the nearest free place to its point, above it first ; then
  // closer to the light, then a little further away, the floor last.
  const pBaisse =
    !fini || active.ruine
      ? auSol
      : ([
          [29, 6],
          [29, 0],
          [48, 0],
        ].reduce<Place | null>(
          (trouvee, [portee, marge]) =>
            trouvee ??
            placer(autourDe(xb, yCreux, largeurBaisse, portee!), largeurBaisse, 15, (b) =>
              libre(b, marge!),
            ),
          null,
        ) ?? auSol);

  return (
    <div className="fx-sim-parcours">
      <ul className="fx-sim-legende" aria-hidden="true">
        <li data-courbe="depart">{T['simulateur.graphe.depart']}</li>
        {double ? <li data-courbe="fixe">{T['simulateur.legende.fixe']}</li> : null}
        {double ? <li data-courbe="double">{T['simulateur.legende.double']}</li> : null}
      </ul>
      <svg
        className="fx-sim-graphe"
        width={L}
        height={H}
        viewBox={`0 0 ${L} ${H}`}
        role="img"
        aria-label={T['simulateur.graphe.aria']}
        aria-describedby={descr}
        data-fini={fini ? '' : undefined}
        data-survit={survit ? '' : undefined}
      >
        <defs>
          <linearGradient
            id={`${id}m`}
            gradientUnits="userSpaceOnUse"
            x1="0"
            x2="0"
            y1={haut}
            y2={sol}
          >
            <stop className="fx-sim-m1" offset="0" />
            <stop className="fx-sim-m0" offset={(y(100) - haut) / (sol - haut)} />
            <stop className="fx-sim-m1" offset="1" />
          </linearGradient>
          {/* One soft contour: the corners of what is at stake melt, the path keeps its own. */}
          <filter
            id={`${id}b`}
            filterUnits="userSpaceOnUse"
            x={-30}
            y={0}
            width={L + 60}
            height={H}
          >
            <feGaussianBlur stdDeviation={double ? '11 7' : '6 5'} />
          </filter>
          <linearGradient
            id={`${id}q`}
            gradientUnits="userSpaceOnUse"
            x1={xBout}
            x2={xBout + QUEUE}
            y1={0}
            y2={0}
          >
            <stop offset="0" />
            <stop offset="0.5" stopOpacity="0.4" />
            <stop offset="1" stopOpacity="0" />
          </linearGradient>
          <mask
            id={`${id}v`}
            maskUnits="userSpaceOnUse"
            x={0}
            y={0}
            width={L}
            height={H}
            style={{ maskType: 'alpha' }}
          >
            <rect width={L} height={H} style={{ fill: `url(#${id}q)` }} />
          </mask>
          {/* The hollow of a fall that never came back melts before the end of the path. */}
          <linearGradient
            id={`${id}k`}
            gradientUnits="userSpaceOnUse"
            x1={xFin - 2 * QUEUE}
            x2={xFin}
            y1={0}
            y2={0}
          >
            <stop offset="0" />
            <stop offset="1" stopOpacity="0" />
          </linearGradient>
          <mask
            id={`${id}w`}
            maskUnits="userSpaceOnUse"
            x={0}
            y={0}
            width={L}
            height={H}
            style={{ maskType: 'alpha' }}
          >
            <rect width={L} height={H} style={{ fill: `url(#${id}k)` }} />
          </mask>
          <linearGradient id={`${id}d`} x1="0" x2="1" y1="0" y2="0">
            <stop className="fx-sim-e0" offset="0" />
            <stop className="fx-sim-e1" offset="0.12" />
            <stop className="fx-sim-e1" offset="0.88" />
            <stop className="fx-sim-e0" offset="1" />
          </linearGradient>
          <linearGradient id={`${id}s`} x1="0" x2="0" y1="0" y2="1">
            <stop className="fx-sim-s1" offset="0" />
            <stop className="fx-sim-e0" offset="1" />
          </linearGradient>
          <linearGradient id={`${id}c`} x1="0" x2="0" y1="0" y2="1">
            <stop className="fx-sim-e0" offset="0" />
            <stop className="fx-sim-c1" offset="1" />
          </linearGradient>
          <radialGradient id={`${id}h`}>
            <stop className="fx-sim-h1" offset="0" />
            <stop className="fx-sim-h0" offset="1" />
          </radialGradient>
        </defs>
        {longueur > 0 ? (
          <g className="fx-sim-serie">
            <rect
              className="fx-sim-bande"
              x={x(debut) - 3}
              y={haut - 4}
              width={x(debut + longueur) - x(debut) + 6}
              height={H - haut + 4 - bas}
              rx={10}
              style={{ fill: `url(#${id}s)` }}
            />
            <text x={xLib} y={16} textAnchor="middle">
              {libSerie}
            </text>
          </g>
        ) : null}
        <rect
          className="fx-sim-depart"
          x={0}
          y={y(100) - 1}
          width={L}
          height={2}
          fill={`url(#${id}d)`}
        />
        <path className="fx-sim-matiere" d={matiere} fill={`url(#${id}m)`} mask={`url(#${id}v)`} />
        {baisse.pct > 0 && !active.ruine ? (
          <path
            className="fx-sim-creux"
            data-fini={fini ? '' : undefined}
            d={creuxDe(active.capital, baisse.sommet, baisse.creux, x, y)}
            fill={`url(#${id}c)`}
            mask={`url(#${id}w)`}
          />
        ) : null}
        <path className="fx-sim-corps" data-mode={mode} d={corps} filter={`url(#${id}b)`} />
        {courbes.map((cap, k) => (
          <path
            key={k}
            className="fx-sim-courbe"
            data-courbe={k === 0 && double ? 'fixe' : double ? 'double' : 'seule'}
            d={trace(cap)}
          />
        ))}
        {double ? (
          <circle
            className="fx-sim-borne"
            cx={x(boutFixe)}
            cy={y(c.fixe.capital[boutFixe]!)}
            r={4}
          />
        ) : null}
        {eteint ? (
          <circle className="fx-sim-eteint" cx={xBout} cy={yBout} r={6} />
        ) : (
          <g className="fx-sim-tete">
            {enRoute ? (
              <circle cx={xBout} cy={yBout} r={90} fill={`url(#${id}h)`} data-halo="" />
            ) : null}
            <circle cx={xBout} cy={yBout} r={6.5} />
          </g>
        )}
        {baisse.pct > 0 || active.ruine ? (
          <g className="fx-sim-baisse">
            {active.ruine ? null : <circle cx={xb} cy={yCreux} r={5} />}
            <text x={pBaisse.x} y={pBaisse.y} textAnchor={pBaisse.ancre}>
              {libBaisse}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}

interface ResultatProps {
  calcul: Calcul;
  mode: Mode;
  partie: Partie;
  reglage: 'serie' | 'double';
  base: string;
}

function Resultat({ calcul: c, mode, partie, reglage, base }: ResultatProps) {
  const double = mode === 'double-apres-perte';
  const valeurBaisse = (t: typeof c.fixe) =>
    t.ruine
      ? remplir(T['simulateur.resultat.vide'], { n: t.issues.length })
      : formaterPct(t.creuxMaxPct);
  const valeurSerie = (t: typeof c.fixe) =>
    remplir(T['simulateur.resultat.serie.valeur'], { n: t.plusLongueSerieDePertes });
  const p = partie.prediction;
  const nombreCout = c.double.issues.filter((g, i) => !g && !c.doubles[i]).length;
  const nombreCoutFixe = c.fixe.issues.filter((g) => !g).length;
  const nombreEcart = c.doubles.filter(Boolean).length;
  const n = c.fixe.plusLongueSerieDePertes;
  const lecteur = [
    remplir(T['simulateur.sr.parcours'], {
      risque: risqueEcrit(partie.risque),
      nombreDeTrades: N,
      n,
      pertes: pertes(n),
      baisse: formaterPct(c.fixe.creuxMaxPct),
    }),
    c.double.ruine
      ? remplir(T['simulateur.sr.double-vide'], { n: c.double.issues.length })
      : remplir(T['simulateur.sr.double'], { baisse: formaterPct(c.double.creuxMaxPct) }),
    // The falls of the same size are said with the same size only: heard while doubling, they would be read as his.
    double
      ? remplir(T['simulateur.cent.vides'], { k: c.centDouble.ruinesSur100 })
      : remplir(T['simulateur.sr.cent'], {
          b20: c.centFixe.baisse20Sur100,
          b50: c.centFixe.moitieSur100,
          vides: c.centDouble.ruinesSur100,
        }),
  ].join(' ');

  return (
    <div className="fx-sim-resultat">
      <dl className="fx-sim-chiffres" data-colonnes={double ? '2' : '1'}>
        {double ? (
          <div className="fx-sim-chiffres-tete" aria-hidden="true">
            <span />
            <span data-courbe="fixe">{T['simulateur.legende.fixe']}</span>
            <span data-courbe="double">{T['simulateur.legende.double']}</span>
          </div>
        ) : null}
        {/* The streak belongs to the trades, not to the sizing: in the comparison it would only repeat itself. */}
        {double ? null : (
          <Ligne
            libelle={T['simulateur.resultat.serie']}
            fixe={valeurSerie(c.fixe)}
            double={null}
          />
        )}
        <Ligne
          libelle={T['simulateur.resultat.baisse']}
          fixe={valeurBaisse(c.fixe)}
          double={double ? valeurBaisse(c.double) : null}
        />
      </dl>

      {p !== null ? (
        <div className="fx-sim-prediction-retour">
          <p>{remplir(T['simulateur.prediction.retour'], { p, pertes: pertes(p), n })}</p>
          <p>
            {remplir(T['simulateur.prediction.frequence'], {
              k: Math.round(100 * probaSerieAuMoins(N, 1 - SYS.tauxReussite, p)),
              p,
              pertes: pertes(p),
            })}
          </p>
        </div>
      ) : null}

      {reglage === 'double' ? (
        <div className="fx-sim-cases">
          <p className="fx-sim-cases-titre">{T['simulateur.cases.titre']}</p>
          <ul>
            <li data-type="cout">
              <span className="fx-sim-cases-texte">{T['simulateur.cases.cout']}</span>
              <span className="fx-sim-cases-compte">
                {remplir(T['simulateur.cases.compte'], { n: double ? nombreCout : nombreCoutFixe })}
              </span>
            </li>
            {double ? (
              <li data-type="ecart">
                <span className="fx-sim-cases-texte">{T['simulateur.cases.ecart']}</span>
                <span className="fx-sim-cases-compte">
                  {remplir(T['simulateur.cases.compte'], { n: nombreEcart })}
                </span>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <Cent calcul={c} mode={mode} />

      <p id={`${base}-lecteur`} className="fx-sim-lecteur" aria-live="polite">
        {lecteur}
      </p>
    </div>
  );
}

function Ligne({
  libelle,
  fixe,
  double,
}: {
  libelle: string;
  fixe: string;
  double: string | null;
}) {
  return (
    <div className="fx-sim-chiffre">
      <dt>{libelle}</dt>
      <dd data-courbe={double === null ? 'seule' : 'fixe'}>{fixe}</dd>
      {double !== null ? <dd data-courbe="double">{double}</dd> : null}
    </div>
  );
}

/** 100 paths of the same system, one dot each at its worst fall, on an axis that never changes with the risk. */
function Cent({ calcul: c, mode }: { calcul: Calcul; mode: Mode }) {
  const titre = useId();
  const scene = useRef<HTMLDivElement>(null);
  const [L, setL] = useState(320);
  useEffect(() => {
    const el = scene.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(
      ([e]) => e && setL(Math.max(240, Math.round(e.contentRect.width))),
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const rangs: { cle: Mode; libelle: string; creux: readonly number[]; tien: number }[] = [
    {
      cle: 'fixe',
      libelle: T['simulateur.legende.fixe'],
      creux: c.centFixe.creux,
      tien: c.fixe.creuxMaxPct,
    },
  ];
  if (mode === 'double-apres-perte')
    rangs.push({
      cle: 'double-apres-perte',
      libelle: T['simulateur.legende.double'],
      creux: c.centDouble.creux,
      tien: c.double.creuxMaxPct,
    });

  // The played simulator read as a dashboard (curve, band, figures, cloud of dots, three
  // sentences, one after the other). The 100 paths now say their summary first, the three counts, and fold their
  // detail (the dots and how to read them) behind the one secondary button: one tap away, never in the way.
  return (
    <section className="fx-sim-cent" aria-labelledby={titre}>
      <p id={titre} className="fx-sim-cent-titre">
        {T['simulateur.cent.titre']}
      </p>
      {/* The falls of the same size: doubling, they would be read as his (« 0 sur 100 » under a fall of half). And what
          doubling did is already said at the top, with its hundred accounts. */}
      {mode === 'fixe' ? (
        <ul className="fx-sim-cent-comptes">
          <li>{remplir(T['simulateur.cent.baisse20'], { k: c.centFixe.baisse20Sur100 })}</li>
          <li>{remplir(T['simulateur.cent.moitie'], { k: c.centFixe.moitieSur100 })}</li>
          <li>{remplir(T['simulateur.cent.vides'], { k: c.centDouble.ruinesSur100 })}</li>
        </ul>
      ) : null}
      <RepliSchema
        className="fx-sim-cent-repli"
        ouvrir={T['simulateur.cent.ouvrir']}
        fermer={T['simulateur.cent.fermer']}
      >
        <p className="fx-sim-cent-texte">
          {remplir(T['simulateur.cent.texte'], { nombreDeTrades: N })}
        </p>
        <div ref={scene} className="fx-sim-cent-rangs">
          {rangs.map((r) => (
            <Points
              key={r.cle}
              largeur={L}
              libelle={r.libelle}
              creux={r.creux}
              tien={r.tien}
              plusHaute={Math.max(...rangs.map((x) => plusHauteDe(x.creux)))}
              avecLibelle={rangs.length > 1}
            />
          ))}
          <svg
            className="fx-sim-cent-axe"
            width={L}
            height={26}
            viewBox={`0 0 ${L} 26`}
            aria-hidden="true"
          >
            {(
              [
                { v: 20, t: T['simulateur.cent.axe.20'], a: 'middle' },
                { v: 50, t: T['simulateur.cent.axe.moitie'], a: 'middle' },
                { v: 100, t: T['simulateur.cent.axe.vide'], a: 'end' },
              ] as const
            ).map(({ v, t, a }) => (
              <text key={v} x={(v / 100) * L} y={20} textAnchor={a}>
                {t}
              </text>
            ))}
          </svg>
        </div>
      </RepliSchema>
    </section>
  );
}

function Points({
  largeur: L,
  libelle,
  creux,
  tien,
  plusHaute,
  avecLibelle,
}: {
  largeur: number;
  libelle: string;
  creux: readonly number[];
  tien: number;
  /** The tallest pile of the rows shown: one dot has one size in all of them. */
  plusHaute: number;
  avecLibelle: boolean;
}): ReactNode {
  const id = useId();
  const colonne = (L * PAS_POINTS) / 100;
  const piles = empiler(creux, PAS_POINTS);
  const { r, pas, parRang } = grain(L, plusHaute);
  const rangees = Math.ceil(plusHauteDe(creux) / parRang);
  // Never lower than the light of its two thresholds.
  const H = Math.max(64, Math.ceil((rangees - 1) * pas + 2 * r + 16));
  const points = piles.map((p) => {
    const { part, rangee } = placeDuGrain(p.rang, parRang);
    return { cx: (p.colonne + part) * colonne, cy: H - 8 - r - rangee * pas };
  });
  const indexTien = creux.findIndex((v) => v === tien);
  return (
    <div className="fx-sim-points">
      {avecLibelle ? <p className="fx-sim-points-libelle">{libelle}</p> : null}
      <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}b`} x1="0" x2="0" y1="0" y2="1">
            <stop className="fx-sim-e0" offset="0" />
            <stop className="fx-sim-e1" offset="1" />
          </linearGradient>
        </defs>
        {[20, 50].map((v) => (
          <rect
            key={v}
            className="fx-sim-seuil"
            x={(v / 100) * L - 1}
            y={0}
            width={2}
            height={H - 3}
            fill={`url(#${id}b)`}
          />
        ))}
        <rect className="fx-sim-cent-sol" x={0} y={H - 3} width={L} height={3} rx={1.5} />
        {points.map((p, i) => (i === indexTien ? null : <circle key={i} {...p} r={r} />))}
        {/* His own path, drawn last and a size up so no neighbour covers it. */}
        {indexTien >= 0 ? (
          <circle {...points[indexTien]!} r={Math.max(5, r + 1)} data-tien="" />
        ) : null}
      </svg>
    </div>
  );
}

/** A column of the dots: 2 % of the axis. */
const PAS_POINTS = 2;
const plusHauteDe = (creux: readonly number[]) =>
  Math.max(1, ...empiler(creux, PAS_POINTS).map((p) => p.rang + 1));

/** A label's box in the drawing (with a 3 px margin), and the place of its anchor. */
interface Boite {
  x: number;
  y: number;
  l: number;
  h: number;
}
interface Place {
  x: number;
  y: number;
  ancre: 'start' | 'middle' | 'end';
}

/**
 * About the width of a label in Inter: 8 px a character at 14 px, 9.6 at 15 px semibold. An overestimate keeps air:
 * 8.8 was measured short (« 27 % » is 38 px wide, not 35), and two labels left the drawing by a pixel in 192 plays.
 */
function largeurTexte(t: string, taille: 14 | 15): number {
  return t.length * (taille === 14 ? 8 : 9.6);
}

function boite(p: Place, l: number, taille: 14 | 15): Boite {
  const x0 = p.ancre === 'start' ? p.x : p.ancre === 'end' ? p.x - l : p.x - l / 2;
  return { x: x0 - 3, y: p.y - taille * 0.8 - 3, l: l + 6, h: taille + 6 };
}

function chevauche(a: Boite, b: Boite): boolean {
  return a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Does a curve pass through the box? A segment is 1 to 3 px wide, so its vertical span is what matters. */
function traverse(
  b: Boite,
  courbes: readonly (readonly number[])[],
  x: (j: number) => number,
  y: (v: number) => number,
): boolean {
  return courbes.some((cap) => {
    for (let j = 1; j < cap.length; j++) {
      if (x(j) < b.x || x(j - 1) > b.x + b.l) continue;
      const y0 = y(cap[j - 1]!);
      const y1 = y(cap[j]!);
      if (Math.max(y0, y1) >= b.y && Math.min(y0, y1) <= b.y + b.h) return true;
    }
    return false;
  });
}

/** The places of a word around its point, the nearest first, no further than `portee` px ; at equal distance, above it. */
function autourDe(x: number, y: number, l: number, portee: number): Place[] {
  const places: { p: Place; loin: number }[] = [];
  for (let dy = -portee; dy <= portee + 12; dy += 3)
    for (let dx = -l / 2 - portee; dx <= l / 2 + portee; dx += l / 12) {
      const cote = Math.max(0, Math.abs(dx) - l / 2);
      const loin = Math.hypot(cote, dy < 0 ? -dy : Math.max(0, dy - 12));
      if (loin <= portee)
        places.push({
          p: { x: x + dx, y: y + dy, ancre: 'middle' },
          loin: loin + (dy < 0 ? 0 : 1),
        });
    }
  return places.sort((a, b) => a.loin - b.loin).map(({ p }) => p);
}

/** The first free place, in the order given ; none if no place is free (the caller has a place that always is). */
function placer(
  places: readonly Place[],
  l: number,
  taille: 14 | 15,
  libre: (b: Boite) => boolean,
): Place | null {
  return places.find((p) => libre(boite(p, l, taille))) ?? null;
}

/**
 * Before the first play: where his path will start, and nothing else. No path, no pile of points: a shape that rises before
 * he has chosen anything reads as his result (a missing figure is shown missing). It has the height of the real drawing, so
 * the first play takes its place.
 */
function Apercu() {
  const id = useId();
  const scene = useRef<HTMLDivElement>(null);
  const [L, setL] = useState(320);
  useEffect(() => {
    const el = scene.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(
      ([e]) => e && setL(Math.max(240, Math.round(e.contentRect.width))),
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const H = hauteurParcours(L);
  const yDepart = 34 + 0.5 * (H - 34 - 38);
  return (
    <div className="fx-sim-apercu" ref={scene} aria-hidden="true">
      <p className="fx-sim-apercu-legende">{T['simulateur.apercu']}</p>
      <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`}>
        <defs>
          <linearGradient id={`${id}d`} x1="0" x2="1" y1="0" y2="0">
            <stop className="fx-sim-e1" offset="0" />
            <stop className="fx-sim-e1" offset="0.3" />
            <stop className="fx-sim-e0" offset="1" />
          </linearGradient>
          <radialGradient id={`${id}l`}>
            <stop className="fx-sim-apercu-l0" offset="0" />
            <stop className="fx-sim-apercu-l1" offset="1" />
          </radialGradient>
        </defs>
        <circle cx={8} cy={yDepart} r={84} fill={`url(#${id}l)`} />
        <rect
          className="fx-sim-depart"
          x={0}
          y={yDepart - 1}
          width={L}
          height={2}
          fill={`url(#${id}d)`}
        />
        <circle className="fx-sim-apercu-point" cx={8} cy={yDepart} r={6} />
      </svg>
    </div>
  );
}
