'use client';

import { useRouter } from 'next/navigation';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';

import { tenterTestAction, type ResultatFormation } from '@/app/(pedagogie)/formation/actions';
import {
  garderBrouillon,
  lireBrouillon,
  sansAbonnement,
} from '@/components/pedagogie/brouillon-onglet';
import { RepliSchema } from '@/components/pedagogie/carte/schemas/commun';
import {
  LigneApresCorrection,
  PastillesCertitude,
  RaisonDeLErreur,
} from '@/components/pedagogie/certitude';
import { LieuxSurLaScene } from '@/components/pedagogie/correction-de-question';
import { DessinDeCertitude } from '@/components/pedagogie/dessin-de-certitude';
import { EnvoiGarde } from '@/components/pedagogie/envoi-garde';
import { armerFilet } from '@/components/pedagogie/filet-ecran';
import {
  couperEnTitre,
  EnonceDeLaQuestion,
  GraphiqueDeLaQuestion,
  ImageDeLaQuestion,
  imageManque,
} from '@/components/pedagogie/image-question';
import { erreurDe, pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
import { MinuteARevoir } from '@/components/pedagogie/porte-video';
import {
  LignesDesReponses,
  OptionDeLaQuestion,
  PiedDeLaQuestion,
  useCordesDeLaQuestion,
} from '@/components/pedagogie/question-en-salle';
import {
  annoncerLEnvoi,
  garderLEnvoi,
  RevoirSesReponses,
  SalleDesCorrections,
  useSalleDesCorrections,
} from '@/components/pedagogie/salle-des-corrections';
import { reponsesDe, Salle, useRegie, useTendre } from '@/components/pedagogie/salle-de-question';
import { effleurer, envoler } from '@/components/pedagogie/scene/mise-en-scene';
import { SuiviEcran } from '@/components/pedagogie/suivi-ecran';
import { TitreQuiPrendLeFocus } from '@/components/pedagogie/titre-qui-prend-le-focus';
import type { ItemServi } from '@/lib/pedagogie/banques';
import { compteDesCorrections } from '@/lib/pedagogie/compte-des-corrections';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import { mesurerChoix, type MesureChoix } from '@/lib/pedagogie/deroule-mesure';
import { CERTITUDES, type Certitude } from '@/lib/pedagogie/etats';
import type { CorrectionVue } from '@/lib/pedagogie/fin-du-module';
import { ordreMontre } from '@/lib/pedagogie/melange-options';

type Cles = {
  readonly seriesId: string;
  readonly completion: string;
  readonly le: string;
  readonly tentatives: Readonly<Record<string, string>>;
};

/** The wait of « Commencer » (ATTENTE_ECRAN_MS, entree-commencer.tsx), written here: importing that screen for a number
 * would pull its whole module into the end of the module. */
export const ATTENTE_CORRECTIONS_MS = 8_000;

const neuves = (items: readonly ItemServi[]): Cles => ({
  seriesId: crypto.randomUUID(),
  completion: crypto.randomUUID(),
  le: new Date().toISOString(),
  tentatives: Object.fromEntries(items.map((i) => [i.id, crypto.randomUUID()])),
});

/** What he set in the test and the keys of its send, together: one draft, one state. */
type Saisie = {
  readonly choix: Readonly<Record<string, number>>;
  readonly certitudes: Readonly<Record<string, Certitude>>;
  readonly cles: Cles;
};

/** Where the draft of this test lives in his tab: the exam looks there to say « Continuer » (epreuve-en-scene.tsx). */
export const cleBrouillonDuTest = (membre: string, cleEtape: string): string =>
  `fx-test-brouillon:${membre}:${cleEtape}`;

/** The questions as he reads them: a draft made on others (a question replaced, an option reworded) is dropped. */
const serieDe = (items: readonly ItemServi[]): string =>
  JSON.stringify(items.map((i) => [i.id, i.enonce, i.options]));

/** The draft kept in this tab for this very series, or null. */
function reprendre(brut: string | null, serie: string): Saisie | null {
  if (brut === null) return null;
  try {
    const lu = JSON.parse(brut) as { serie?: unknown; saisie?: Partial<Saisie> } | null;
    const s = lu?.serie === serie ? lu.saisie : undefined;
    return s?.choix && s.certitudes && s.cles?.tentatives ? (s as Saisie) : null;
  } catch {
    return null;
  }
}

/**
 * Step 5 of a module, the notion test: one question a screen (`Salle`), its options as radio choices, every served item
 * in the one form, the page holding the four-field projection only (no answer, no explanation before the attempt). Nothing
 * says right or wrong before the send. He goes in the order he likes: his answers all together, one touch from any of them,
 * then one send,
 * the whole series (`tenterTestAction` tries exactly the served items) ; a missing choice is said, nothing sent. A lost
 * send keeps its keys (the same series resent is judged by its stored rows), a verdict of the server gives new ones.
 * Tried, even failed, the step is done and the next module opens: the server renders the corrections, then the mirror.
 * His choices, their certitudes and the keys live in this tab (`brouillon-onglet.ts`), per member and per module, until
 * the series is stored: a reload or an update of the app no longer costs him the whole test.
 */
export function TestDeNotion({
  items,
  suivi,
  cleEtape,
  membre,
  affichage,
  surCertitudes,
}: {
  items: readonly ItemServi[];
  /** The key of the traces of this screen, for a member who accepted to be followed here ; without it, nothing is. */
  suivi?: string | undefined;
  cleEtape: string;
  /** What sets this member's draft apart on a shared tab, opaque ; without it nothing is kept in the tab. */
  membre?: string | undefined;
  /** The token the server signed when it served this series: sent back as is, never read here. */
  affichage?: string | undefined;
  /** How sure he is of each answer, in the order asked, each time he says it: the exam lays them on its water. */
  surCertitudes?: ((dites: readonly (Certitude | null)[]) => void) | undefined;
}) {
  const router = useRouter();
  const titre = useId();
  const cleBrouillon = membre ? cleBrouillonDuTest(membre, cleEtape) : null;
  // Frozen at the first render, like the options below: the draft names the series he answers.
  const [serie] = useState(() => serieDe(items));
  const [vide] = useState<Saisie>(() => ({ choix: {}, certitudes: {}, cles: neuves(items) }));
  // Read during the render, after hydration only (the server reads none), as the draft of a free answer.
  const brut = useSyncExternalStore(
    sansAbonnement,
    () => (cleBrouillon ? lireBrouillon(cleBrouillon) : null),
    () => null,
  );
  // `null` until he touches the test: the screen shows the draft ; from then on, this state is the test's own.
  const [saisie, setSaisie] = useState<Saisie | null>(null);
  const reprise = useMemo(
    () => (saisie === null ? reprendre(brut, serie) : null),
    [saisie, brut, serie],
  );
  const { choix, certitudes, cles } = saisie ?? reprise ?? vide;
  const poser = (suivre: (s: Saisie) => Saisie) => setSaisie((s) => suivre(s ?? reprise ?? vide));
  useEffect(() => {
    surCertitudes?.(
      items.map((i) => (choix[i.id] === undefined ? null : (certitudes[i.id] ?? null))),
    );
  }, [surCertitudes, items, choix, certitudes]);
  // Written at each touch only: a render that follows a stored series never writes back the draft it removed.
  useEffect(() => {
    if (cleBrouillon && saisie) garderBrouillon(cleBrouillon, JSON.stringify({ serie, saisie }));
  }, [cleBrouillon, serie, saisie]);
  // Another series, or a text no longer read: it can only be in the way.
  useEffect(() => {
    if (cleBrouillon && !saisie && brut !== null && !reprise) garderBrouillon(cleBrouillon, '');
  }, [cleBrouillon, saisie, brut, reprise]);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState('');
  // The app was updated, or his session ended, since the page was read (page-perimee.ts): only a reload mends it.
  const [perime, setPerime] = useState(false);
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jetonSerie] = useState(affichage);
  // Frozen like the token: a page read again never moves the options of a series on screen.
  const [melanges] = useState(() => new Map(items.map((i) => [i.id, i.melange] as const)));
  const statut = useRef<HTMLParagraphElement>(null);
  const filet = useRef<(() => void) | undefined>(undefined);
  // The test leaves the page when its corrections come: the safety net below is no longer needed.
  useEffect(() => () => filet.current?.(), []);
  // The déroulé of each question (deroule-mesure.ts), each born when its question first shows: one question a screen.
  const mesures = useRef(new Map<string, MesureChoix>());
  const mesureDe = (id: string): MesureChoix => {
    const m = mesures.current.get(id) ?? mesurerChoix();
    if (!mesures.current.has(id)) {
      mesures.current.set(id, m);
      if (document.visibilityState === 'hidden') m.visibilite(true);
    }
    return m;
  };
  useEffect(() => {
    const surVisibilite = () => {
      const cachee = document.visibilityState === 'hidden';
      mesures.current.forEach((m) => m.visibilite(cachee));
    };
    document.addEventListener('visibilitychange', surVisibilite);
    return () => document.removeEventListener('visibilitychange', surVisibilite);
  }, []);

  /** The first question still without its answer or its certitude ; all given, his answers together. */
  const manque = (i: number) =>
    choix[items[i]!.id] === undefined || certitudes[items[i]!.id] === undefined;
  const premiere = items.findIndex((_, i) => manque(i));
  const [posee, setPosee] = useState<Vue | null>(null);
  /** He came from his answers together to change one: he goes back there. */
  const [detour, setDetour] = useState(false);
  const vue: Vue = posee ?? (premiere < 0 ? 'lignes' : { i: premiere, etape: 'choix' });
  const ici = vue === 'lignes' ? -1 : vue.i;
  const etape = vue === 'lignes' ? null : vue.etape;
  useEffect(() => {
    if (ici >= 0) mesureDe(items[ici]!.id);
  }, [ici, items]);
  const choisir = (id: string, j: number) => {
    if (envoi) return;
    mesureDe(id).choix(j);
    poser((s) => ({ ...s, choix: { ...s.choix, [id]: j } }));
  };
  const montrer = (v: Vue) => {
    if (envoi) return;
    setMessage('');
    setPosee(v);
  };
  /** After a question: the next one that waits, then the ones he left behind, then his answers together. */
  const suivante = (i: number) => {
    const suite = [...items.keys()];
    const n = [...suite.slice(i + 1), ...suite.slice(0, i)].find(manque);
    montrer(detour || n === undefined ? 'lignes' : { i: n, etape: 'choix' });
  };

  const dire = (texte: string) => {
    setMessage(texte);
    statut.current?.focus();
  };

  const valider = async (ev: FormEvent) => {
    ev.preventDefault();
    if (envoi || perime) return;
    // His answers all together are the one place to send from: a form sent from anywhere else (a key, an assistive tool)
    // leads him there, where what is missing is seen and said.
    if (vue !== 'lignes') return montrer('lignes');
    // Every question needs its answer AND its certitude: one missing, the message, nothing sent.
    if (items.some((i) => choix[i.id] === undefined || certitudes[i.id] === undefined))
      return dire(COPY['test.manquant']);
    if (imageManque(ev.currentTarget)) return setMessage(COPY['seance.erreur']);
    // What is sent is held by the test: stored, its draft is removed, and a test sent as it came back would empty itself.
    setSaisie((s) => s ?? reprise);
    setEnvoi(true);
    setMessage(COPY['carte.question.envoi']);
    // The series leaves at once: every question counts this try.
    for (const i of items) mesureDe(i.id).envoi();
    let r: ResultatFormation | null = null;
    let perte: unknown;
    try {
      r = await tenterTestAction({
        completion: {
          kind: 'unite_completee',
          eventKey: cles.completion,
          occurredAt: cles.le,
          unitKey: cleEtape,
          payload: {},
        },
        seriesId: cles.seriesId,
        ...(jetonSerie ? { affichage: jetonSerie } : {}),
        reponses: items.map((i) => ({
          attemptKey: cles.tentatives[i.id]!,
          itemId: i.id,
          choix: choix[i.id]!,
          certitude: certitudes[i.id],
          deroule: mesureDe(i.id).figer(),
        })),
      });
    } catch (err) {
      perte = err;
    }
    if (r?.ok) {
      if (cleBrouillon) garderBrouillon(cleBrouillon, '');
      // His corrections open on the whole screen when they come (`SalleDesCorrections`).
      annoncerLEnvoi(cles.tentatives[items[0]!.id] ?? null);
      // Stored, the page reads itself again to show the corrections ; until it does (slow or cut), the
      // button stays busy and a line says what became of his answers, never a blank screen that invites a second send.
      setMessage(COPY['test.envoye']);
      router.refresh();
      // Safety net (Chromium, 2 runs in 10): stored, the refresh left the
      // test on screen and its corrections never came. The hang of « Commencer » (entree-commencer.tsx), its
      // remedy: still here after ATTENTE_CORRECTIONS_MS, one reload, and the server renders the corrections (filet-ecran.ts:
      // never once the test is gone, its line `statut` unmounted ; offline, it waits for the network).
      filet.current = armerFilet(() => {
        const la = statut.current !== null;
        // The one reload would take the page's memory with it: his corrections still open by themselves after it.
        if (la) garderLEnvoi();
        return la;
      }, ATTENTE_CORRECTIONS_MS);
      return;
    }
    setEnvoi(false);
    // A failed write (`unknown`) may have kept the series: the same keys, judged by the stored rows.
    if (r && !r.ok && r.error !== 'unknown') poser((s) => ({ ...s, cles: neuves(items) }));
    setPerime(pagePerimee(perte));
    dire(COPY[erreurDe(r, perte)]);
  };

  const item = items[ici];
  return (
    <section id="etape-test-de-notion" className="fx-etape-ecran" aria-labelledby={titre}>
      <h2 id={titre} className="fx-h2">
        {COPY['test.libelle']}
      </h2>
      {items.length === 0 ? (
        <p role="status">{COPY['test.indisponible']}</p>
      ) : (
        <Salle
          vue={vue === 'lignes' ? 'lignes' : `${vue.i}.${vue.etape}`}
          sortie="/formation"
          fil={{
            faits: items.map((_, i) => !manque(i)),
            ou: item
              ? COPY['scene.ou']
                  .replace('{n}', String(ici + 1))
                  .replace('{total}', String(items.length))
              : '',
            toutes: item
              ? () => {
                  setDetour(premiere < 0);
                  montrer('lignes');
                }
              : undefined,
          }}
          noms={
            item?.graphique ? (
              <LieuxSurLaScene
                key={item.id}
                graphique={item.graphique}
                options={item.options}
                choisie={choix[item.id] ?? null}
                toucher={
                  etape === 'choix'
                    ? (j) => {
                        choisir(item.id, j);
                        montrer({ i: ici, etape: 'certitude' });
                      }
                    : undefined
                }
              />
            ) : null
          }
        >
          {/* Sent by the server but never hydrated, the form was sent by the browser
              itself, in GET, his answers in the address. Its button waits for the hydration (EnvoiGarde) ; a POST all the same. */}
          <form
            className="fx-porte fx-test"
            method="post"
            data-fx-garde=""
            onSubmit={valider}
            noValidate
          >
            <SuiviEcran unitKey={suivi} envoyee={envoi} />
            {items.map((x, i) => (
              <QuestionDuTest
                key={x.id}
                item={x}
                rang={i}
                base={titre}
                la={i === ici}
                etape={i === ici ? etape : null}
                ordre={ordreMontre(x.options, melanges.get(x.id) ?? x.melange)}
                choix={choix[x.id]}
                certitude={certitudes[x.id]}
                envoi={envoi}
                onChoix={(j) => choisir(x.id, j)}
                onCertitude={(c) => {
                  // The question on screen is held: told, it does not leave under his hand.
                  setPosee((v) => v ?? vue);
                  poser((s) => ({ ...s, certitudes: { ...s.certitudes, [x.id]: c } }));
                }}
                onEtape={(e) => montrer({ i, etape: e })}
                onSuite={() => suivante(i)}
              />
            ))}
            <div
              className="fx-q-ecran fx-q-plan fx-q-lignes"
              data-la={vue === 'lignes' ? '' : undefined}
            >
              {vue === 'lignes' ? (
                <LignesDesReponses
                  titre={COPY['test.libelle']}
                  geste={COPY['salle.lignes.avant']}
                  inactif={envoi}
                  lignes={items.map((x) => {
                    const c = certitudes[x.id];
                    return { dit: c && choix[x.id] !== undefined ? c : null };
                  })}
                  ouvrir={(i) => {
                    setDetour(premiere < 0);
                    montrer({ i, etape: 'choix' });
                  }}
                />
              ) : null}
              {/* `aria-disabled`, as on the video gate: the focus stays on it during the send. */}
              {perime ? (
                <RechargerLaPage />
              ) : (
                <EnvoiGarde className="fx-btn" aria-disabled={envoi}>
                  {COPY['test.valider']}
                </EnvoiGarde>
              )}
              <p ref={statut} tabIndex={-1} role="status" className="fx-porte-statut">
                {message || (reprise ? COPY['carte.question.brouillon'] : '')}
              </p>
            </div>
          </form>
        </Salle>
      )}
    </section>
  );
}

/** Which screen of the test: a question, at its answer or at how sure he is ; or his answers, all together. */
type Etape = 'choix' | 'certitude';
type Vue = 'lignes' | { readonly i: number; readonly etape: Etape };

/** One question of the test: its statement, its answers on their strings, then how sure he is, held along his own. */
function QuestionDuTest({
  item,
  rang,
  base,
  la,
  etape,
  ordre,
  choix,
  certitude,
  envoi,
  onChoix,
  onCertitude,
  onEtape,
  onSuite,
}: {
  item: ItemServi;
  rang: number;
  base: string;
  la: boolean;
  etape: Etape | null;
  /** The ranks of the bank, in the order they are drawn. */
  ordre: readonly number[];
  choix: number | undefined;
  certitude: Certitude | undefined;
  envoi: boolean;
  onChoix: (j: number) => void;
  onCertitude: (c: Certitude) => void;
  onEtape: (e: Etape) => void;
  onSuite: () => void;
}) {
  const regie = useRegie();
  const bloc = useRef<HTMLFieldSetElement>(null);
  const enonce = `${base}-${item.id}-enonce`;
  const lieux = useCordesDeLaQuestion({ bloc, la, etape, item, choix });
  const suite = () => {
    if (regie && choix !== undefined) envoler(regie, choix, rang);
    onSuite();
  };
  useTendre({
    actif: la && etape === 'certitude',
    zone: bloc,
    reponses: () => (bloc.current ? reponsesDe(bloc.current, lieux) : null),
    k: choix ?? null,
    valeur: certitude ? CERTITUDES.indexOf(certitude) : -1,
    choisir: (n) => onCertitude(CERTITUDES[n]!),
    ensuite: suite,
  });
  return (
    <fieldset
      ref={bloc}
      className="fx-porte-question fx-q-ecran fx-q-plan fx-q-question"
      data-la={la ? '' : undefined}
      data-etape={etape ?? undefined}
      data-dessin={item.image || item.graphique ? '' : undefined}
      data-lieux={lieux ? '' : undefined}
      aria-labelledby={enonce}
    >
      <EnonceDeLaQuestion
        id={enonce}
        enonce={item.enonce}
        image={item.image}
        facultative={item.imageFacultative}
        graphique={item.graphique}
        coupe
      />
      <div className="fx-porte-options">
        {/* `j` is the rank in the bank, the one sent: only the drawing order changes. */}
        {ordre.map((j) => (
          <OptionDeLaQuestion
            key={`${item.id}-${j}`}
            nom={`${base}-${item.id}`}
            j={j}
            texte={item.options[j]!}
            choisie={choix === j}
            inactif={envoi}
            posee={etape === 'certitude'}
            effleure={(oui) =>
              regie && bloc.current && etape === 'choix'
                ? effleurer(regie, reponsesDe(bloc.current, lieux), j, choix ?? null, oui)
                : undefined
            }
            onChoix={() => onChoix(j)}
            onSuite={etape === 'choix' ? () => onEtape('certitude') : undefined}
          />
        ))}
      </div>
      {choix !== undefined ? (
        <PastillesCertitude
          nom={`${base}-${item.id}-certitude`}
          valeur={certitude}
          inactif={envoi}
          onChoix={onCertitude}
          onSuite={la && etape === 'certitude' ? suite : undefined}
        />
      ) : null}
      {la ? (
        <PiedDeLaQuestion
          etape={etape}
          lieux={lieux !== null}
          enonce={item.enonce}
          pret={etape === 'choix' ? choix !== undefined : certitude !== undefined}
          revenir={() => onEtape('choix')}
          suite={() => (etape === 'choix' ? onEtape('certitude') : suite())}
        />
      ) : null}
    </fieldset>
  );
}

/** A correction of the test: the page reads the key and the certitude of his answer with it (CorrectionVue). */
export type CorrectionDuTest = CorrectionVue;

/**
 * After the attempt only: each answer judged, the right option by its text, its explanation and its minute. Design:
 * the explained why on a mistake teaches most (Van der Kleij 2015), and a folded block may never be opened:
 * the count above the list ; the questions « à revoir » first, then the right ones, each group in the order of the test,
 * each with the number of its question. Each shows its statement, its verdict and the FIRST sentence of its why, a
 * mistake its right answer too ; the rest waits behind one touch (`RepliSchema`, a native fold: it opens without
 * JavaScript ; on paper and without script it is written, fin.css). Whole, twelve corrections held some fifteen screens
 * of a phone, and nobody reached the mirror under them.
 */
export function CorrectionsDuTest({
  corrections,
  revisionsActives = false,
}: {
  corrections: readonly CorrectionDuTest[];
  /** His reviews active: a right guess is told it comes back ; unknown or stopped, no promise. */
  revisionsActives?: boolean;
}) {
  const titre = useId();
  const compte = useId();
  const [ouverte, setOuverte] = useSalleDesCorrections(corrections);
  if (corrections.length === 0) return null;
  const numerotees = corrections.map((c, i) => ({ c, numero: i + 1 }));
  const aRevoir = numerotees.filter((n) => !n.c.reussie);
  const justes = numerotees.filter((n) => n.c.reussie);
  return (
    <>
      {/* One by one, on the whole screen: right after the send it opens by itself ; later, one touch away. */}
      {ouverte ? (
        <SalleDesCorrections
          corrections={corrections}
          revisionsActives={revisionsActives}
          fermer={() => setOuverte(false)}
        />
      ) : null}
      {/* The section is described by its count, heard when the focus lands on its title. */}
      <section
        className="fx-etape-ecran fx-test-corrections"
        aria-labelledby={titre}
        aria-describedby={compte}
      >
        {/* After a sent test its button is gone ; the corrections, its main return, take the focus. */}
        <TitreQuiPrendLeFocus niveau="h2" id={titre} className="fx-h2">
          {COPY['test.corrections']}
        </TitreQuiPrendLeFocus>
        <p id={compte} className="fx-test-compte">
          {compteDesCorrections(aRevoir.length, justes.length)}
        </p>
        {/* Under the count, the mirror of the test drawn from the certainty stored with each answer. */}
        <DessinDeCertitude reponses={corrections} />
        <ol>
          {[...aRevoir, ...justes].map(({ c, numero }) => (
            <li key={c.itemId} value={numero} data-reussie={c.reussie ? 'oui' : 'non'}>
              <div className="fx-test-ligne">
                <span className="fx-test-numero">
                  {COPY['test.corrections.numero'].replace('{numero}', () => String(numero))}
                </span>
                <span className="fx-test-verdict">
                  {c.reussie ? COPY['carte.test.juste'] : COPY['carte.test.a-revoir']}
                </span>
                {/* What it asked, in the French spacing of its answer ; what it told first opens its return. */}
                <p className="fx-question-libelle">{typographier(couperEnTitre(c.enonce).titre)}</p>
              </div>
              <Retour correction={c} />
              <LigneApresCorrection
                reussie={c.reussie}
                certitude={c.certitude}
                compte={c.compte === true}
                revisionsActives={revisionsActives}
              />
            </li>
          ))}
        </ol>
        <RevoirSesReponses ouvrir={() => setOuverte(true)} rien={aRevoir.length === 0} />
      </section>
    </>
  );
}

/**
 * One correction's return, in the French spacing of the app (`typographier`, copy.ts): a sign, a « % » or « 3 à 5 »
 * never starts a line. A mistake shows its whole why: the explained why is what teaches (Van der Kleij 2015), and its
 * first sentence alone often repeats the statement. Only its five optional reasons fold. A right answer folds whole.
 */
function Retour({ correction: c }: { correction: CorrectionVue }) {
  if (c.reussie)
    return (
      <RepliSchema
        className="fx-test-repli"
        {...(c.explication || c.ancre
          ? {}
          : { ouvrir: COPY['test.repli.reponse'], fermer: COPY['test.repli.reponse-fermer'] })}
      >
        <Reponse correction={c} />
      </RepliSchema>
    );
  return (
    <>
      <Reponse correction={c} />
      {c.attemptKey ? (
        // Its button says the question of the group, which is then said once (fin.css) ; it still names the group.
        <RepliSchema
          className="fx-test-repli fx-test-raison"
          ouvrir={COPY['raison.question']}
          fermer={COPY['raison.question']}
        >
          <RaisonDeLErreur attemptKey={c.attemptKey} carte={c.carte ?? null} />
        </RepliSchema>
      ) : null}
    </>
  );
}

/** The image or the chart his answer was read on, the right answer, its why, then the minute of the video to see again. */
function Reponse({ correction: c }: { correction: CorrectionVue }) {
  const { recit } = couperEnTitre(c.enonce);
  return (
    <>
      {recit ? <p className="fx-test-recit">{typographier(recit)}</p> : null}
      <ImageDeLaQuestion image={c.image} premiere={false} />
      <GraphiqueDeLaQuestion graphique={c.graphique} />
      <BonneReponse texte={c.reponse} />
      {c.explication ? <p className="fx-test-explication">{typographier(c.explication)}</p> : null}
      {/* The minute leads to the video at that minute when the server found its page (`video`). */}
      {c.ancre ? (
        <p className="fx-chiffre">
          <MinuteARevoir debutMs={c.ancre.debutMs} video={c.video ?? null} />
        </p>
      ) : null}
    </>
  );
}

/** The right answer: its label alone on its line, the answer alone below it (never « : Plan respecté : »), named by it. */
function BonneReponse({ texte }: { texte: string }) {
  const etiquette = useId();
  return (
    <>
      <p className="fx-surtitre" id={etiquette}>
        {COPY['carte.test.bonne-reponse']}
      </p>
      <p className="fx-test-bonne" role="group" aria-labelledby={etiquette}>
        {typographier(texte)}
      </p>
    </>
  );
}
