'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import {
  jouerEpreuveAction,
  type ReponseDeLEpreuve,
} from '@/app/(pedagogie)/formation/epreuve/actions';
import { lireBrouillon } from '@/components/pedagogie/brouillon-onglet';
import { EpreuveFinie } from '@/components/pedagogie/epreuve-finie';
import {
  Actions,
  Choix,
  Ecran,
  Etiquettes,
  Mots,
  Plan,
  pourCent,
  remplir,
  useEcran,
} from '@/components/pedagogie/epreuve-mots';
import { JeuDuPlan } from '@/components/pedagogie/epreuve-plan';
import { pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
import { Feuille, useVivante } from '@/components/pedagogie/salle-de-question';
import { creerRegie, type Regie, type Tableau } from '@/components/pedagogie/scene/epreuve';
import { cleBrouillonDuTest, TestDeNotion } from '@/components/pedagogie/test-de-notion';
import type { ItemServi } from '@/lib/pedagogie/banques';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import type { FinDeLEpreuve } from '@/lib/pedagogie/epreuve/fin';
import {
  LECTURES,
  RANGEMENTS,
  RECHERCHES,
  type Acte,
  type Geste,
} from '@/lib/pedagogie/epreuve/regles';
import type { VueDuMatin, VueDuPassage } from '@/lib/pedagogie/epreuve/vue';
import { CERTITUDES, type Certitude } from '@/lib/pedagogie/etats';

/**
 * The exam at the end of a module, one crossing: his questions (the room of every test, `TestDeNotion`), then a real morning
 * alone, then one instant of a trade already lost, then what he can do. One image from end to end (scene/epreuve.ts).
 *
 * The browser decides nothing and knows nothing it should not: each act leaves with the rank he has seen, and the server
 * answers with the state as it is kept, one candle further at most. What he prepares before an act (his line, his stop) lives
 * in this tab, as a draft.
 */
const calme = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clair = () => document.documentElement.classList.contains('light');

/** After something happened (his line touched, his stop, the voice), a finger already on its way passes over nothing. */
const GARDE_MS = 350;
/** Held this long, « J'attends » goes on by itself. */
const TENIR_MS = 480;

type Props = {
  readonly module: Parameters<typeof TestDeNotion>[0]['cleEtape'];
  readonly slug: string;
  readonly numero: number;
  readonly membre: string;
  /** His questions, while they wait for him ; null once they are sealed. */
  readonly questions: {
    readonly items: readonly ItemServi[];
    readonly suivi?: string | undefined;
    readonly affichage?: string | undefined;
  } | null;
  readonly vue: VueDuPassage | null;
  readonly fin: FinDeLEpreuve | null;
  /** The next passage is open already: the last one was finished on another day. */
  readonly repasser: boolean;
  /** The risk he set himself in his card, in per cent. */
  readonly risque: number | null;
  readonly revisionsActives: boolean;
  /** Where the cross and the end lead. */
  readonly sortie: string;
  readonly suite: string;
};

export function EpreuveEnScene(p: Props) {
  const router = useRouter();
  const vivante = useVivante();
  const racine = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const [regie, setRegie] = useState<Regie | null>(null);
  const [vue, setVue] = useState(p.vue);
  const [fin, setFin] = useState(p.fin);
  const [entre, setEntre] = useState(p.fin !== null);
  const [eteint, setEteint] = useState(false);
  const [regles, setRegles] = useState(false);
  const [relu, setRelu] = useState(false);
  const [repasse, setRepasse] = useState(false);

  // The page read again after his questions: the server says what comes next.
  const [lue, setLue] = useState(p.vue);
  if (p.vue !== lue) {
    setLue(p.vue);
    if (p.vue && (!vue || p.vue.passage !== vue.passage || p.vue.rang > vue.rang)) setVue(p.vue);
    if (p.fin && !fin) setFin(p.fin);
  }

  useEffect(() => {
    const [r, t] = [racine.current, toile.current];
    if (!vivante || !r || !t) return undefined;
    const lu = creerRegie(r, t, { calme, clair });
    lu.mesurer();
    setRegie(lu);
    const mesurer = () => lu.mesurer();
    const tailles = typeof ResizeObserver === 'function' ? new ResizeObserver(mesurer) : null;
    tailles?.observe(r);
    // Another question, of another height: the water comes to its first line. All his answers together have strings of their own.
    const ecrans = new MutationObserver(() => {
      const lignes = r.querySelector('.fx-q-lignes[data-la]') !== null;
      if (r.dataset['ou'] === 'questions') lu.fils(!lignes);
      lu.mesurer(700);
    });
    ecrans.observe(r, { subtree: true, attributes: true, attributeFilter: ['data-la', 'data-etape', 'data-lettres'] }); // prettier-ignore
    void document.fonts?.ready.then(mesurer);
    const theme = new MutationObserver(mesurer);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      tailles?.disconnect();
      theme.disconnect();
      ecrans.disconnect();
      lu.fini();
      setRegie(null);
    };
  }, [vivante]);

  const questions = !fin || repasse ? p.questions : null;
  const total = questions?.items.length ?? 0;
  // The strings of his answers, laid on the water as he gives them.
  const poserLesFils = useCallback(
    (c: readonly (Certitude | null)[]) => regie?.certitudes(c),
    [regie],
  );
  useEffect(() => {
    if (regie && total > 0) regie.certitudes(Array.from({ length: total }, () => null));
  }, [regie, total]);
  useEffect(() => {
    if (!regie) return;
    if (!entre) regie.pose({ scene: 'seuil', eteint });
    else if (questions) regie.pose({ scene: 'lac' });
  }, [regie, entre, eteint, questions]);

  const brouillon = questions ? cleBrouillonDuTest(p.membre, p.module) : null;
  const commence =
    (vue !== null && vue.rang > 1) || (vivante && Boolean(brouillon && lireBrouillon(brouillon)));
  const entrer = () => {
    setEteint(true);
    if (regie && !commence) regie.apres(1150, () => setEntre(true), 'entre');
    else setEntre(true);
  };

  const enJeu = entre && !questions && vue && !(fin && vue.etape === 'fini');
  return (
    <div
      ref={racine}
      className="fx-scene fx-ep"
      data-prise={vivante ? '' : undefined}
      data-ou={!entre ? 'seuil' : questions ? 'questions' : enJeu ? vue.etape : 'fin'}
      suppressHydrationWarning
    >
      <canvas ref={toile} className="fx-scene-toile fx-ep-toile" aria-hidden="true" />
      <div className="fx-scene-cadre" aria-hidden="true" />
      {entre && questions ? (
        <TestDeNotion
          items={questions.items}
          suivi={questions.suivi}
          cleEtape={p.module}
          membre={p.membre}
          affichage={questions.affichage}
          surCertitudes={poserLesFils}
        />
      ) : (
        <Fil sortie={p.sortie} part={partDe(entre, vue, fin)} />
      )}
      {!entre ? (
        <Mots cle="seuil" regie={regie}>
          <Ecran
            sur={remplir('epreuve.seuil.sur', { n: p.numero })}
            titre={COPY['test.libelle']}
            premier
            dit={commence ? 'epreuve.seuil.reprise' : 'epreuve.seuil.dit'}
          >
            <Actions
              dit={COPY[commence ? 'etape.continuer' : 'entree.commencer']}
              pret={vivante && !eteint}
              faire={entrer}
              autre={{ dit: COPY['epreuve.regles'], faire: () => setRegles(true) }}
            />
          </Ecran>
        </Mots>
      ) : null}
      {enJeu ? (
        <Partie
          key={vue.passage}
          slug={p.slug}
          membre={p.membre}
          vue={vue}
          regie={regie}
          risque={p.risque}
          reprise={vue.rang > 1 && vue === p.vue}
          recu={(r) => {
            setVue(r.vue);
            if (r.fin) setFin(r.fin);
          }}
        />
      ) : null}
      {entre && fin && !questions ? (
        <EpreuveFinie
          fin={fin}
          regie={regie}
          numero={p.numero}
          repasser={
            p.repasser
              ? () => {
                  // The end of the passage before goes, the questions of this one come.
                  setFin(null);
                  setRepasse(true);
                  router.refresh();
                }
              : null
          }
          revisionsActives={p.revisionsActives}
          suite={p.suite}
          dejaVue={p.fin !== null && !relu}
          revoir={() => setRelu(true)}
        />
      ) : null}
      <Feuille
        titre={COPY['epreuve.regles']}
        ouverte={regles}
        fermer={useCallback(() => setRegles(false), [])}
      >
        <p>{typographier(COPY['epreuve.regles.tete'])}</p>
        {(['questions', 'matin', 'instant', 'fin'] as const).map((k) => (
          <section key={k}>
            <h3>{COPY[`epreuve.regles.${k}`]}</h3>
            <p>{typographier(COPY[`epreuve.regles.${k}.dit`])}</p>
          </section>
        ))}
      </Feuille>
    </div>
  );
}

/** How far he is in each of the three times. */
function partDe(
  entre: boolean,
  vue: VueDuPassage | null,
  fin: FinDeLEpreuve | null,
): readonly number[] | null {
  if (!entre) return null;
  if (fin || !vue) return [1, 1, 1];
  const k = vue.matin?.k ?? 0;
  const matin = { lecture: 0.05, cherche: 0.15, plan: 0.3, seance: 0.5 + (0.45 * k) / 16, dit: 1 };
  if (vue.etape in matin) return [1, matin[vue.etape as keyof typeof matin], 0];
  return [1, 1, vue.etape === 'instant' ? 0.1 : 0.6];
}

/** The thread of the exam, and the way out: what is done stays done. */
function Fil({ sortie, part }: { sortie: string; part: readonly number[] | null }) {
  const n = part ? part.findIndex((x) => x < 1) : -1;
  return (
    <header className="fx-scene-fil">
      <Link href={sortie} className="fx-scene-sortir" aria-label={COPY['salle.quitter']}>
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          <path d="M4 4l12 12M16 4L4 16" />
        </svg>
      </Link>
      <div className="fx-scene-segs" aria-hidden="true">
        {part?.map((x, i) => (
          <span key={i} style={{ ['--p' as string]: x }} />
        ))}
      </div>
      <span className="fx-scene-ou">
        {part && n >= 0
          ? COPY['scene.ou'].replace('{n}', String(n + 1)).replace('{total}', String(part.length))
          : ''}
      </span>
    </header>
  );
}

const PENTES = { monte: 1, descend: -1, 'va-et-vient': 0, 'ne-sait-pas': 0 } as const;

/** What waits for his hand once his questions are sealed, act by act. */
function Partie({
  slug,
  membre,
  vue,
  regie,
  risque,
  reprise,
  recu,
}: {
  slug: string;
  membre: string;
  vue: VueDuPassage;
  regie: Regie | null;
  risque: number | null;
  reprise: boolean;
  recu: (r: Extract<ReponseDeLEpreuve, { ok: true }>) => void;
}) {
  const [souffle, setSouffle] = useState(!reprise && vue.etape === 'lecture');
  const [lit, setLit] = useState<(typeof LECTURES)[number] | null>(null);
  const [sur, setSur] = useState(0);
  const [pris, setPris] = useState<string | null>(null);
  const [echec, setEchec] = useState<{ acte: Acte; perime: boolean } | null>(null);
  const occupe = useRef(false);

  const envoyer = async (
    acte: Acte,
    o: { vite?: boolean; ensuite?: (v: VueDuMatin) => void } = {},
  ) => {
    if (occupe.current) return;
    occupe.current = true;
    setEchec(null);
    let r: ReponseDeLEpreuve | null = null;
    let perte: unknown;
    try {
      r = await jouerEpreuveAction({ module: slug, passage: vue.passage, rang: vue.rang, acte });
    } catch (err) {
      perte = err;
    }
    const lache = () => {
      occupe.current = false;
      setPris(null);
    };
    // Lost on its way: the same act, under the same rank, is sent again ; kept already, it changes nothing.
    if (!r?.ok) {
      lache();
      return setEchec({ acte, perime: pagePerimee(perte) });
    }
    const recue = r;
    const m = recue.vue.matin;
    const ensuite = () => {
      lache();
      recu(recue);
      if (m) o.ensuite?.(m);
    };
    if (regie && m && acte.type === 'geste') regie.passe(recue.chemin, m, o.vite === true, ensuite);
    else ensuite();
  };
  /** A choice shows it is taken, then leaves. */
  const choisir = (cle: string, acte: Acte) => {
    if (occupe.current || pris) return;
    setPris(cle);
    if (regie) regie.apres(calme() ? 1 : 380, () => void envoyer(acte), 'choix');
    else void envoyer(acte);
  };

  const { etape, matin, instant } = vue;
  const tableau = useMemo((): Tableau | null => {
    if (souffle) return { scene: 'souffle' };
    if ((etape === 'lecture' || etape === 'cherche') && matin)
      return {
        scene: 'marche',
        matin,
        avis:
          etape === 'lecture' && lit && lit !== 'ne-sait-pas' ? { pente: PENTES[lit], sur } : null,
      };
    if (etape === 'seance' && matin) return { scene: 'seance', matin };
    if (etape === 'dit' && matin) return { scene: 'bilan', matin, tenu: null };
    if (etape === 'case' && instant)
      return { scene: 'instant', instant, rang: instant.sortieA + 1, tient: false };
    return null;
  }, [souffle, etape, matin, instant, lit, sur]);
  useEffect(() => {
    if (regie && tableau) regie.pose(tableau);
  }, [regie, tableau]);

  const pied = echec ? (
    <p className="fx-ep-echec" role="alert">
      {COPY['epreuve.retenue']}{' '}
      {echec.perime ? (
        <RechargerLaPage calme />
      ) : (
        <button type="button" className="fx-scene-plus" onClick={() => void envoyer(echec.acte)}>
          {COPY['carte.question.reessayer']}
        </button>
      )}
    </p>
  ) : null;

  if (souffle)
    return (
      <Mots cle="souffle" regie={regie}>
        <Ecran
          sur={COPY['epreuve.souffle.sur']}
          titre={COPY['epreuve.souffle']}
          dit="epreuve.souffle.dit"
        >
          <Actions dit={COPY['epreuve.souffle.ouvrir']} pret faire={() => setSouffle(false)} />
        </Ecran>
      </Mots>
    );
  if (etape === 'lecture')
    return lit === null || lit === 'ne-sait-pas' ? (
      <Mots cle="lit" regie={regie}>
        <Ecran titre={COPY['epreuve.lit']} apres={pied}>
          <div className="fx-ep-puces">
            {LECTURES.map((x) => (
              <button
                key={x}
                type="button"
                aria-pressed={pris === x}
                onClick={() =>
                  x === 'ne-sait-pas'
                    ? choisir(x, { type: 'lecture', lit: x, certitude: null })
                    : setLit(x)
                }
              >
                {COPY[`epreuve.lit.${x}`]}
              </button>
            ))}
          </div>
          <p className="fx-scene-source">{typographier(COPY['epreuve.lit.source'])}</p>
        </Ecran>
        <Etiquettes />
      </Mots>
    ) : (
      <Mots cle="sur" regie={regie}>
        <Ecran titre={COPY[`epreuve.lit.${lit}`] + '.'} rappel={COPY['epreuve.lit']} apres={pied}>
          <Tendre
            regie={regie}
            bouge={setSur}
            lache={(c) => void envoyer({ type: 'lecture', lit, certitude: c })}
          />
        </Ecran>
        <Etiquettes />
      </Mots>
    );
  if (etape === 'cherche')
    return (
      <Mots cle="cherche" regie={regie}>
        <Ecran titre={COPY['epreuve.cherche']} apres={pied}>
          <Choix
            pris={pris}
            options={[RECHERCHES[2], RECHERCHES[0], RECHERCHES[3], RECHERCHES[1]].map((x) => ({
              cle: x,
              dit: COPY[`epreuve.cherche.${x}`],
            }))}
            choisir={(x) => choisir(x, { type: 'cherche', quoi: x })}
          />
        </Ecran>
        <Etiquettes />
      </Mots>
    );
  if (etape === 'plan' && matin)
    return (
      <JeuDuPlan
        key={matin.n}
        matin={matin}
        regie={regie}
        risqueDeLaCarte={risque}
        cle={`fx-epreuve-plan:${membre}:${vue.passage}:${matin.n}`}
        ecrit={(plan) => void envoyer({ type: 'plan', plan })}
        pied={pied}
      />
    );
  if (etape === 'seance' && matin)
    return <LaSeance matin={matin} regie={regie} envoyer={envoyer} pied={pied} />;
  if (etape === 'dit' && matin?.plan) {
    const prise = matin.tours.length > 0;
    const h = COPY[`epreuve.heure.${matin.plan.heure}`];
    return (
      <Mots cle={`dit${matin.n}`} regie={regie}>
        <Ecran
          sur={prise ? COPY['epreuve.dit.prise'] : remplir('epreuve.dit.rien', { h })}
          titre={COPY['epreuve.dit']}
          dit={prise ? 'epreuve.dit.prise.quoi' : 'epreuve.dit.rien.quoi'}
          apres={pied}
        >
          <Choix
            seul
            pris={pris}
            options={(['suivi', 'ecart'] as const).map((x) => ({
              cle: x,
              dit: COPY[`epreuve.dit.${x}`],
            }))}
            choisir={(x) => choisir(x, { type: 'dit', dit: x })}
          />
        </Ecran>
        <Etiquettes matin={matin} />
      </Mots>
    );
  }
  if (etape === 'instant' && instant)
    return (
      <LInstant
        instant={instant}
        regie={regie}
        ici={(rang) => void envoyer({ type: 'instant', rang })}
        pied={pied}
      />
    );
  if (etape === 'case' && instant)
    return (
      <Mots cle="case" regie={regie}>
        <Ecran sur={COPY['epreuve.case.sur']} titre={COPY['epreuve.case']} apres={pied}>
          <Choix
            pris={pris}
            options={[RANGEMENTS[2], RANGEMENTS[0], RANGEMENTS[3], RANGEMENTS[1]].map((x) => ({
              cle: x,
              dit: COPY[`epreuve.case.${x}`],
            }))}
            choisir={(x) => choisir(x, { type: 'case', case: x })}
          />
        </Ecran>
        <Etiquettes instant={instant} />
      </Mots>
    );
  return null;
}

/** How sure he is of his reading: he slides the light over the three words, or touches one. */
function Tendre({
  regie,
  bouge,
  lache,
}: {
  regie: Regie | null;
  bouge: (x: number) => void;
  lache: (c: Certitude) => void;
}) {
  const zone = useRef<HTMLDivElement>(null);
  const [part, setPart] = useState<number | null>(null);
  const [pris, setPris] = useState<number | null>(null);
  const tient = useRef(false);
  const aller = (x: number) => {
    setPart(x);
    bouge(x);
  };
  const lire = (clientX: number) => {
    const b = zone.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - b.left) / b.width));
  };
  const rang = (x: number) => Math.min(CERTITUDES.length - 1, Math.floor(x * CERTITUDES.length));
  const poser = (n: number) => {
    setPris(n);
    aller(n / (CERTITUDES.length - 1));
    // A moment to take the light back, as on every question.
    const fin = () => lache(CERTITUDES[n]!);
    if (regie) regie.apres(1050, fin, 'tendre');
    else fin();
  };
  const vif = pris ?? (part === null ? -1 : rang(part));
  return (
    <>
      <h3 className="fx-ep-question" id="ep-sur">
        {typographier(COPY['epreuve.sur'])}
      </h3>
      <div
        ref={zone}
        className="fx-ep-tendre"
        role="group"
        aria-labelledby="ep-sur"
        style={{
          ['--p' as string]: part === null ? 0.04 : pris === null ? part : (pris + 0.5) / 3,
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          tient.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setPris(null);
          aller(lire(e.clientX));
        }}
        onPointerMove={(e) => tient.current && aller(lire(e.clientX))}
        onPointerUp={(e) => {
          if (!tient.current) return;
          tient.current = false;
          poser(rang(lire(e.clientX)));
        }}
        onPointerCancel={() => {
          tient.current = false;
        }}
      >
        <i aria-hidden="true" />
        {CERTITUDES.map((c, n) => (
          <button
            key={c}
            type="button"
            data-vif={vif === n ? '' : undefined}
            // The hand has already said it ; the keyboard says it here.
            onClick={(e) => e.detail === 0 && poser(n)}
          >
            {COPY[`certitude.${c}`]}
          </button>
        ))}
      </div>
    </>
  );
}

const DU_TRADE = { tient: 1, coupe: 1, eloigne: 1 } as const;

/** The session: one act, one candle ; held down, the hours pass, and stop at whatever happens. */
function LaSeance({
  matin: m,
  regie,
  envoyer,
  pied,
}: {
  matin: VueDuMatin;
  regie: Regie | null;
  envoyer: (a: Acte, o?: { vite?: boolean; ensuite?: (v: VueDuMatin) => void }) => Promise<void>;
  pied: React.ReactNode;
}) {
  const [feuille, setFeuille] = useState(false);
  const tenu = useRef<{ minuteur: ReturnType<typeof setTimeout> | undefined; long: boolean }>({ minuteur: undefined, long: false }); // prettier-ignore
  const frein = useRef(0);
  const evt = m.evt;
  useLayoutEffect(() => {
    if (evt !== 'cloture' && evt !== 'ouvre') frein.current = performance.now() + GARDE_MS;
  }, [evt, m.k]);
  const lacher = () => {
    clearTimeout(tenu.current.minuteur);
    tenu.current.minuteur = undefined;
  };
  useEffect(() => lacher, []);
  const jouer = (geste: Geste, vite = false) => {
    if (performance.now() < frein.current) return;
    void envoyer(
      { type: 'geste', geste },
      {
        vite,
        ensuite: (v) => {
          // Still held, and nothing happened: the next quarter of an hour.
          if (tenu.current.long && v.evt === 'cloture' && v.permis.includes(geste))
            tenu.current.minuteur = setTimeout(() => suivre.current(geste), 40);
          else tenu.current.long = false;
        },
      },
    );
  };
  const suivre = useRef<(g: Geste) => void>(() => undefined);
  useEffect(() => {
    suivre.current = (g) => tenu.current.long && jouer(g, true);
  });
  const p = m.plan!;
  const permis = [...m.permis].sort((a, b) => ORDRE.indexOf(a) - ORDRE.indexOf(b));
  const heure = 9 * 60 + m.k * 15;
  const [h, min] = [Math.floor(heure / 60), heure % 60];
  return (
    <Mots cle={`seance${m.n}`} regie={regie} change={`${m.voix?.genre ?? ''}${permis.length}`}>
      <Ecran
        titre={
          h === 12 && min === 0
            ? COPY['epreuve.heure.12']
            : `${h}\u00a0h${min ? `\u00a0${min}` : ''}`
        }
        heure
        cote={
          <button type="button" className="fx-scene-plus" onClick={() => setFeuille(true)}>
            {COPY['epreuve.mon-plan']}
          </button>
        }
        apres={pied}
        tete={
          m.voix ? (
            <div className="fx-ep-voix" role="status">
              <small>{COPY['epreuve.voix']}</small>
              <p>
                {typographier(
                  COPY[
                    `epreuve.voix.${m.voix.genre === 'entre' ? (m.voix.sens > 0 ? 'achete' : 'vend') : m.voix.genre}`
                  ],
                )}
              </p>
            </div>
          ) : null
        }
      >
        <p className="fx-ep-fait" aria-live="polite">
          <Fait m={m} />
        </p>
        <div className="fx-ep-gestes" data-long={permis.some((g) => g in DU_TRADE) || undefined}>
          {permis.map((g) => (
            <button
              key={g}
              type="button"
              onPointerDown={
                g === 'attend' || g === 'tient'
                  ? () => {
                      lacher();
                      tenu.current.minuteur = setTimeout(() => {
                        tenu.current.long = true;
                        jouer(g, true);
                      }, TENIR_MS);
                    }
                  : undefined
              }
              onPointerUp={lacher}
              onPointerLeave={() => {
                lacher();
                tenu.current.long = false;
              }}
              onPointerCancel={() => {
                lacher();
                tenu.current.long = false;
              }}
              onClick={() => {
                // The click that ends a long press has already been played.
                if (tenu.current.long) tenu.current.long = false;
                else jouer(g);
              }}
            >
              {COPY[`epreuve.geste.${g}`]}
            </button>
          ))}
        </div>
      </Ecran>
      <Etiquettes matin={m} />
      <Feuille
        titre={COPY['epreuve.mon-plan']}
        ouverte={feuille}
        fermer={useCallback(() => setFeuille(false), [])}
      >
        <Plan plan={p} prix={m.bougies[31]![3]} />
      </Feuille>
    </Mots>
  );
}
const ORDRE: readonly Geste[] = ['attend', 'vend', 'achete', 'tient', 'coupe', 'eloigne', 'reste', 'reprend']; // prettier-ignore

/** What the price does, against what he wrote: never what he should do. */
function Fait({ m }: { m: VueDuMatin }) {
  const p = m.plan!;
  const r = pourCent(p.risque);
  const ou = (v: number) => COPY[m.prix > v ? 'epreuve.au-dessus' : 'epreuve.en-dessous'];
  let dit: string;
  if (m.permis.includes('reste')) dit = remplir('epreuve.fait.stop', { r });
  else if (m.prise)
    dit =
      m.prise.k === m.k
        ? COPY[m.prise.sens === 'achat' ? 'epreuve.fait.achete' : 'epreuve.fait.vendu']
        : remplir(`epreuve.fait.tient.${m.prise.sens}`, { ou: ou(m.prise.entree) });
  else if (m.evt === 'touche') dit = COPY['epreuve.fait.touche'];
  else if (m.k === 0 && !m.encours) dit = COPY['epreuve.fait.ouvre'];
  else dit = remplir('epreuve.fait.ligne', { ou: ou(p.ligne) });
  return useEcran(dit);
}

/** Another market, a trade already lost: he goes back to the last instant that could have changed it. */
function LInstant({
  instant,
  regie,
  ici,
  pied,
}: {
  instant: NonNullable<VueDuPassage['instant']>;
  regie: Regie | null;
  ici: (rang: number) => void;
  pied: React.ReactNode;
}) {
  const max = instant.sortieA + 1;
  const [rang, setRang] = useState(max);
  const [envoye, setEnvoye] = useState(false);
  const tient = useRef<number | null>(null);
  useEffect(() => {
    regie?.pose({ scene: 'instant', instant, rang, tient: true });
  }, [regie, instant, rang]);
  const min = Math.max(1, instant.sortieA - 18);
  const aller = (v: number) => setRang(Math.max(min, Math.min(max, v)));
  const minutes = 60 + Math.floor(rang) * 15;
  const [h, reste] = [Math.floor(minutes / 60), minutes % 60];
  const heure =
    h === 12 && !reste ? COPY['epreuve.heure.12'] : `${h}\u00a0h${reste ? `\u00a0${reste}` : ''}`;
  return (
    <Mots cle="instant" regie={regie}>
      <Ecran sur={COPY['epreuve.instant.sur']} titre={COPY['epreuve.instant']} apres={pied}>
        <dl className="fx-ep-plan">
          <div>
            <dt>{typographier(COPY['epreuve.instant.plan'])}</dt>
            <dd>{COPY[`epreuve.instant.plan.${instant.sens}`]}</dd>
          </div>
          <div>
            <dt>{COPY['epreuve.instant.sort']}</dt>
            <dd>{typographier(COPY['epreuve.instant.sort.dit'])}</dd>
          </div>
        </dl>
        <Actions
          dit={COPY['epreuve.instant.ici']}
          pret={rang < max - 0.5 && !envoye}
          faire={() => {
            setEnvoye(true);
            ici(Number(rang.toFixed(2)));
          }}
        />
      </Ecran>
      <Etiquettes instant={instant}>
        <span className="fx-ep-nom fx-ep-heure" data-nom="instant" aria-hidden="true">
          {heure}
        </span>
        <button
          type="button"
          className="fx-ep-lumiere"
          data-nom="lumiere"
          role="slider"
          aria-label={COPY['epreuve.instant.lumiere']}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={Math.round(rang)}
          aria-valuetext={heure}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            tient.current = regie ? regie.rangA(e.clientX) - rang : 0;
          }}
          onPointerMove={(e) => {
            if (tient.current !== null && regie) aller(regie.rangA(e.clientX) - tient.current);
          }}
          onPointerUp={() => {
            tient.current = null;
          }}
          onPointerCancel={() => {
            tient.current = null;
          }}
          onKeyDown={(e) => {
            const pas = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -4, PageUp: 4 }[e.key]; // prettier-ignore
            if (!pas) return;
            e.preventDefault();
            aller(Math.round(rang) + pas);
          }}
        >
          <svg viewBox="0 0 24 18" aria-hidden="true">
            <path d="M8 3L2.5 9 8 15M16 3l5.5 6L16 15" />
          </svg>
        </button>
      </Etiquettes>
    </Mots>
  );
}
