'use client';

import { Play } from 'lucide-react';
import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';

import {
  boutonPlein,
  type BoutonPlein,
  type EcranQuiAttend,
  type GesteDeLEtape,
} from '@/lib/pedagogie/bouton-plein';
import {
  Mots,
  SalleAvant,
  SalleDuModuleProvider,
  useMoment,
  type FilDeLaSalle,
  type SalleDuModule,
  type VueDeLaSalle,
} from '@/components/pedagogie/salle-avant';
import type { Lieu, Reperes } from '@/components/pedagogie/scene/salle-avant';
import { SousTitres } from '@/components/pedagogie/sous-titres';
import { COPY } from '@/lib/pedagogie/copy';
import { passageDit, secondesDe, titreEtReste } from '@/lib/pedagogie/enonce-en-salle';
import { REPRISE_MARGE_SEC } from '@/lib/pedagogie/lecture-traces';
import { creerMesure, enTrace } from '@/lib/pedagogie/mesure-video';
import type { MesureVideo, Suivi } from '@/lib/pedagogie/traces';
import {
  EVENEMENTS_SUIVIS,
  lireMessage,
  lirePosition,
  ORIGINE_VIMEO,
} from '@/lib/pedagogie/vimeo-messages';
import { ADRESSE_GESTE } from '@/lib/pedagogie/vue-parcours';

/**
 * A principal video of the module, as the server reads it in parcours.ts (`videosPrincipales`) ; on the module screen
 * with its key, where he left it and whether he is followed. Without them (a test, the atelier) nothing is measured.
 */
export type VideoAffiche = {
  readonly vimeoId: string;
  readonly duree: string;
  /** `<module>.video.<cle>` (`cleVideo`): the key of its traces, never the Vimeo id. */
  readonly cleVideo?: string;
  /** Where to resume, read by the server from his traces (`dernierePosition`) ; null: from the start. */
  readonly dernierePosition?: number | null;
  /**
   * 0: no subscription, no send, no resume, no label ; his frame then waits for him, paused (`useCadreQuiAttend`). Else the form
   * of the slices sent.
   */
  readonly suivi?: Suivi;
  /**
   * The second to start at, asked by a link (the video page). In the frame's address (`#t=`), so it works
   * without any message to Vimeo, for a member followed or not ; it wins over where he left (no resume, no label).
   */
  readonly depart?: number | undefined;
  /** The line above the poster for this video (a moment the course no longer teaches), already worded by the copy. */
  readonly avant?: string;
};

/** What the video gate shows: its declaration, its form, its message once validated, or its empty bank. */
export type PhasePorte = 'declaration' | 'ouverte' | 'validee' | 'indisponible';

type Lecture = {
  readonly videos: readonly VideoAffiche[];
  readonly numero: number;
  /** The rank of the last video he played on this page, null before. */
  readonly derniere: number | null;
  /** Opens the room on the player of this rank. */
  readonly lancer: (rang: number) => void;
  /** The room stands over the page: the poster rests, one drawing lives at a time. */
  readonly salleOuverte: boolean;
  /** False while his return on his sentence is due: the video opens after it, on the poster as in the column. */
  readonly offerte: boolean;
  /** The video step done: the calls say « Revoir ». */
  readonly videoVue: boolean;
  readonly leverQuestion: () => void;
  /** The one filled button of the screen, computed here once by `boutonPlein`. */
  readonly plein: BoutonPlein | null;
  readonly signalerPorte: (porte: PorteMontree | null) => void;
  readonly signalerAvantTest: (reste: boolean) => void;
  readonly signalerAttente: (ecran: Exclude<EcranQuiAttend, 'porte'>, attend: boolean) => void;
  /** A screen held keeps the template of the module (`ModuleAuGabarit`). */
  readonly tenir: (cle: string, tenu: boolean) => void;
  readonly tenu: boolean;
};

/** What the gate shows, and the video it validates. */
type PorteMontree = { readonly phase: PhasePorte; readonly cleVideo: string | undefined };

const LectureDuModule = createContext<Lecture | null>(null);

function useLecture(): Lecture {
  const lecture = useContext(LectureDuModule);
  if (!lecture) throw new Error('AfficheVideo et BoutonRegarder vivent dans LecteurDuModule');
  return lecture;
}

/**
 * What the question before the video calls once answered or set aside ; null outside the module's player (a test,
 * the atelier), where no button waits on it.
 */
export function useLeverQuestionAvant(): (() => void) | null {
  return useContext(LectureDuModule)?.leverQuestion ?? null;
}

/**
 * Whether this button is the one `boutonPlein` names. Outside the module's player (a screen
 * rendered alone, in its own tests or the atelier) nothing decides for the screen: `horsDuLecteur` says what it shows.
 */
export function useEstPlein(bouton: BoutonPlein, horsDuLecteur: boolean): boolean {
  const lecture = useContext(LectureDuModule);
  return lecture ? lecture.plein === bouton : horsDuLecteur;
}

/**
 * The attribute of a screen whose button is the field's own (`BlocQuestionLibre` keeps its
 * class): set while the one filled button is another than `siens`, the sheet then calms it (`data-plein-ailleurs`).
 */
export function usePleinAilleurs(...siens: BoutonPlein[]): '' | undefined {
  const lecture = useContext(LectureDuModule);
  return lecture && !(lecture.plein && siens.includes(lecture.plein)) ? '' : undefined;
}

/** The gate tells the player what it shows, and for which video ; gone, it says nothing any more. */
export function useSignalerPorte(phase: PhasePorte, cleVideo?: string): void {
  const signaler = useContext(LectureDuModule)?.signalerPorte;
  useLayoutEffect(() => {
    if (!signaler) return;
    signaler({ phase, cleVideo });
    return () => signaler(null);
  }, [signaler, phase, cleVideo]);
}

/** The before-test tells the player whether a question is still to answer ; gone, none is. */
export function useSignalerAvantTest(reste: boolean): void {
  const signaler = useContext(LectureDuModule)?.signalerAvantTest;
  useLayoutEffect(() => {
    if (!signaler) return;
    signaler(reste);
    return () => signaler(false);
  }, [signaler, reste]);
}

/** A screen of the panel stored, its « Continuer » waits ; gone or continued, it waits no more. */
export function useSignalerAttente(ecran: Exclude<EcranQuiAttend, 'porte'>, attend: boolean): void {
  const signaler = useContext(LectureDuModule)?.signalerAttente;
  useLayoutEffect(() => {
    if (!signaler || !attend) return;
    signaler(ecran, true);
    return () => signaler(ecran, false);
  }, [signaler, ecran, attend]);
}

/** A boundary held (from before its write to its « Continuer ») holds the module's template. */
export function useTenirGabarit(tenu: boolean): void {
  const tenir = useContext(LectureDuModule)?.tenir;
  const cle = useId();
  useLayoutEffect(() => {
    if (!tenir || !tenu) return;
    tenir(cle, true);
    return () => tenir(cle, false);
  }, [tenir, tenu, cle]);
}

const SEP = COPY['meta.separateur'];

const remplir = (gabarit: string, valeurs: Readonly<Record<string, string | number>>) =>
  Object.entries(valeurs).reduce((t, [k, v]) => t.replace(`{${k}}`, () => String(v)), gabarit);

const avec = <T,>(liste: readonly T[], x: T, garder: boolean): readonly T[] => {
  const sans = liste.filter((y) => y !== x);
  return garder ? [...sans, x] : sans;
};

/**
 * Vimeo's player without tracking (`dnt=1`), started by the touch that asked for it (`autoplay=1`). The CSP lets
 * this host frame and no other (next.config.ts, `frame-src https://player.vimeo.com`).
 */
function adresse(vimeoId: string, depart?: number): string {
  const base = `https://player.vimeo.com/video/${encodeURIComponent(vimeoId)}?dnt=1&autoplay=1`;
  // Vimeo's own start fragment, read by the player from its address: no message is needed to start there.
  return depart === undefined ? base : `${base}#t=${depart}s`;
}

/**
 * The player of the module screen: « Regarder la vidéo » opens the room (salle-avant.tsx) on the player ; a touch on
 * the poster does the same (on a phone the button stood 2.6 screens under an image that looked
 * like a video and answered nothing). The button keeps the same shape as « Commencer » and stays in the column that
 * follows the reading. Nothing loads from Vimeo
 * before a touch. Once the player is put, and only for a member followed, the page measures how the video is
 * watched (`useMesureDuCadre`) ; the before-test, the declaration and the question that close the video step keep their
 * own components (avant-test.tsx, porte-video.tsx), which the room only shows, and no trace ever opens a step. It gathers what the screen shows (the server's props, then each screen's
 * signals) and computes its one filled button, once, by `boutonPlein`.
 */
export function LecteurDuModule({
  apresQuestion = false,
  avantTest = false,
  seance = false,
  videoVue = false,
  etape = null,
  videos: servies,
  numero,
  children,
}: {
  videos: readonly VideoAffiche[];
  numero: number;
  children: ReactNode;
  /** Read by the server: the opening poses its question before the video, whose button comes first. */
  apresQuestion?: boolean;
  /** Read by the server: questions before the video are to ask. Without it the first render fills « Regarder », then the block says so. */
  avantTest?: boolean;
  /** His return on his sentence is due (its screen comes first). */
  seance?: boolean;
  /** The video step done: « Revoir », never the next gesture. */
  videoVue?: boolean;
  /** The open step whose screen is served, and where its gesture lives. */
  etape?: GesteDeLEtape | null;
}) {
  const [derniere, setDerniere] = useState<number | null>(null);
  const [questionLevee, setQuestionLevee] = useState(false);
  const leverQuestion = () => setQuestionLevee(true);
  const [porte, signalerPorte] = useState<PorteMontree | null>(null);
  const [avantTestReste, signalerAvantTest] = useState(avantTest);
  const [attentes, setAttentes] = useState<readonly Exclude<EcranQuiAttend, 'porte'>[]>([]);
  const [tenus, setTenus] = useState<readonly string[]>([]);
  const signalerAttente = useCallback(
    (ecran: Exclude<EcranQuiAttend, 'porte'>, attend: boolean) =>
      setAttentes((a) => avec(a, ecran, attend)),
    [],
  );
  const tenir = useCallback(
    (cle: string, tenu: boolean) => setTenus((t) => avec(t, cle, tenu)),
    [],
  );

  /* ---- The room over the page ---- */
  const [vue, setVue] = useState<VueDeLaSalle | null>(null);
  const vueLa = useRef<VueDeLaSalle | null>(null);
  const [note, setNote] = useState(false);
  const [lecture, setLecture] = useState<LectureEnCours | null>(null);
  const [pret, surPret] = useState<{
    readonly corps: HTMLElement;
    readonly lieu: Lieu | null;
  } | null>(null);
  const [fil, poserFil] = useState<FilDeLaSalle | null>(null);
  const [reperes] = useState<Reperes>(() => new Map());
  /** Where he stopped each video on this page, for a member followed ; null once it went to its end. */
  const [arrets, setArrets] = useState<Readonly<Record<string, number | null>>>({});
  const montrer = useCallback((v: VueDeLaSalle | null) => {
    vueLa.current = v;
    setVue(v);
  }, []);
  const videos = useMemo(
    () =>
      servies.map((v) => {
        const arret = v.suivi ? arrets[v.vimeoId] : undefined;
        return arret === undefined ? v : { ...v, dernierePosition: arret, depart: undefined };
      }),
    [servies, arrets],
  );
  const jouer = useCallback(
    (rang: number, depart?: number) => {
      const la = vueLa.current;
      setLecture((l) => {
        const retour = la === 'lecture' ? (l?.retour ?? null) : la;
        // The frame that waits plays on, unless a passage is asked.
        if (l?.rang === rang && depart === undefined && !servies[rang]?.suivi)
          return { ...l, retour };
        return { rang, depart, essai: (l?.essai ?? 0) + 1, retour };
      });
      setDerniere(rang);
      montrer('lecture');
    },
    [montrer, servies],
  );
  const oublier = useCallback(() => setLecture(null), []);
  const lancer = useCallback((rang: number) => jouer(rang), [jouer]);
  const sansVideo = servies.length === 0;
  const aller = useCallback<SalleDuModule['aller']>(
    (v, { depuis, note: dite = false } = {}) => {
      if (depuis !== undefined && vueLa.current !== depuis) return;
      setNote(dite);
      // A module without a video has questions before its course all the same: they done, the page is what follows.
      montrer(v === 'video' && sansVideo ? null : v);
    },
    [montrer, sansVideo],
  );
  const salle = useMemo<SalleDuModule>(() => {
    const deLaCle = (cle: string) =>
      Math.max(
        0,
        videos.findIndex((v) => v.cleVideo === cle),
      );
    return {
      vue,
      corps: pret?.corps ?? null,
      lieu: pret?.lieu ?? null,
      aller,
      revoir: (cle, sec) => jouer(deLaCle(cle), sec),
      apres: (ms, fin) => (pret?.lieu ? pret.lieu.apres(ms, fin, 'suite') : fin()),
      partDe: (cle, sec) =>
        Math.min(1, sec / (secondesDe(videos[deLaCle(cle)]?.duree ?? '') ?? (2 * sec || 1))),
      poserFil,
    };
  }, [vue, pret, aller, jouer, videos]);

  const declarable = porte?.phase === 'declaration' || porte?.phase === 'ouverte';
  /** The video the gate validates: the one the room offers. */
  const rangOffert = Math.max(
    0,
    videos.findIndex((v) => v.cleVideo !== undefined && v.cleVideo === porte?.cleVideo),
  );
  const vueEntiere = derniere !== null && arrets[videos[derniere]?.vimeoId ?? ''] === null;
  const plein = boutonPlein({
    attendent: porte?.phase === 'validee' ? ['porte', ...attentes] : attentes,
    porteOuverte: porte?.phase === 'ouverte',
    seance,
    questionAvant: apresQuestion && !questionLevee,
    avantTest: avantTestReste,
    aRegarder: !videoVue && videos.length > 0 && !(vueEntiere && videos.length === 1),
    declaration: vueEntiere && porte?.phase === 'declaration',
    etape,
  });
  const quitter = () => {
    if (vue === 'lecture') return montrer(lecture?.retour ?? null);
    montrer(null);
  };
  const jouee = lecture ? videos[lecture.rang] : undefined;
  const surArret = useCallback(
    (vimeoId: string, sec: number | null) => setArrets((a) => ({ ...a, [vimeoId]: sec })),
    [],
  );
  const durees = videos.map((v) => secondesDe(v.duree) ?? 0);
  const passage = passageDit(videos[0]?.avant);
  const lecteur =
    lecture && jouee && (vue === 'lecture' || !jouee.suivi) ? (
      <Cinema
        key={lecture.essai}
        montre={vue === 'lecture'}
        oublier={oublier}
        video={lecture.depart === undefined ? jouee : { ...jouee, depart: lecture.depart }}
        titre={titreDeLecture(numero, lecture.rang, videos.length)}
        declarer={declarable ? () => aller('porte') : null}
        surArret={surArret}
        surFin={
          // At its end the question comes by itself, only for the video it validates.
          declarable && (videos.length === 1 || lecture.rang === rangOffert)
            ? () => aller('porte', { depuis: 'lecture' })
            : null
        }
      />
    ) : null;
  return (
    <LectureDuModule.Provider
      value={{
        videos,
        numero,
        derniere,
        lancer,
        salleOuverte: vue !== null,
        offerte: !seance,
        videoVue,
        leverQuestion,
        plein,
        signalerPorte,
        signalerAvantTest,
        signalerAttente,
        tenir,
        tenu: tenus.length > 0,
      }}
    >
      <SalleDuModuleProvider value={salle}>
        {children}
        {vue === null && !lecteur ? null : (
          <SalleAvant
            lecteur={lecteur}
            nom={
              vue === 'avant'
                ? COPY['avant-test.titre']
                : titreDeLecture(numero, lecture?.rang ?? rangOffert, videos.length)
            }
            vue={vue}
            fil={fil}
            reperes={reperes}
            coupe={videos.length === 2 && durees[1] ? durees[0]! / (durees[0]! + durees[1]) : 0}
            saut={passage && durees[0] ? [passage[0] / durees[0], passage[1] / durees[0]] : [0, 0]}
            quitter={quitter}
            suite={COPY['etape.type.carte']}
            surPret={surPret}
            face={
              vue === 'video' ? (
                <FaceDeLaVideo rang={rangOffert} videos={videos} lancer={lancer} />
              ) : null
            }
          >
            {vue === 'video' ? (
              <EcranDeLaVideo
                rang={rangOffert}
                videos={videos}
                numero={numero}
                note={note}
                lancer={lancer}
                declarer={declarable ? () => aller('porte') : null}
                indisponible={porte?.phase === 'indisponible'}
              />
            ) : null}
          </SalleAvant>
        )}
      </SalleDuModuleProvider>
    </LectureDuModule.Provider>
  );
}

type LectureEnCours = {
  readonly rang: number;
  /** The second asked by a passage to see again ; undefined: where he left it, or the start its link asked for. */
  readonly depart: number | undefined;
  readonly essai: number;
  /** Where the cross leads: the screen he touched it from. */
  readonly retour: VueDeLaSalle | null;
};

const titreDeLecture = (numero: number, rang: number, total: number) =>
  total > 1
    ? remplir(COPY['lecteur.titre-partie'], { n: numero, i: rang + 1, t: total })
    : remplir(COPY['lecteur.titre'], { n: numero });

/** Its length, or its place and its length, then where it resumes. */
const PucesDeLaVideo = ({
  video,
  rang,
  total,
}: {
  video: VideoAffiche;
  rang: number;
  total: number;
}) => {
  const reprise = repriseDe(video);
  return (
    <>
      {total > 1
        ? [remplir(COPY['lecteur.partie'], { i: rang + 1, n: total }), video.duree].join(SEP)
        : video.duree}
      {reprise === null ? null : (
        <>
          {SEP}
          <span className="fx-affiche-reprise">
            {remplir(COPY['lecteur.reprise'], { min: Math.floor(reprise / 60) })}
          </span>
        </>
      )}
    </>
  );
};

/** The screen of light plays: the whole of it, as the poster of the page. */
function FaceDeLaVideo({
  rang,
  videos,
  lancer,
}: {
  rang: number;
  videos: readonly VideoAffiche[];
  lancer: (rang: number) => void;
}) {
  return (
    <>
      <button
        type="button"
        className="fx-av-lecture"
        aria-label={motsDeLecture(false, rang, videos.length)}
        onClick={() => lancer(rang)}
      >
        <span className="fx-av-rond">
          <Play aria-hidden />
        </span>
      </button>
      <span className="fx-av-puce fx-chiffre">
        <PucesDeLaVideo video={videos[rang]!} rang={rang} total={videos.length} />
      </span>
    </>
  );
}

/** The screen is open: the video, whole, and what he may need around it, no more. */
function EcranDeLaVideo({
  rang,
  videos,
  numero,
  note,
  lancer,
  declarer,
  indisponible,
}: {
  rang: number;
  videos: readonly VideoAffiche[];
  numero: number;
  /** He has just answered the questions before it, and the server kept one at least. */
  note: boolean;
  lancer: (rang: number) => void;
  declarer: (() => void) | null;
  indisponible: boolean;
}) {
  const video = videos[rang]!;
  const durees = videos.map((v) => secondesDe(v.duree) ?? 0);
  const total = durees.reduce((a, b) => a + b, 0);
  const avantElle = durees.slice(0, rang).reduce((a, b) => a + b, 0) + (repriseDe(video) ?? 0);
  useMoment('ecran', { part: total > 0 ? avantElle / total : 0 });
  const { titre, reste } = note
    ? titreEtReste(COPY['avant-test.fin'])
    : { titre: titreDeLecture(numero, rang, videos.length), reste: '' };
  return (
    <Mots cle={`video-${rang}`}>
      <div className="fx-scene-dits">
        <div className="fx-scene-tete">
          <h2 className="fx-scene-titre" data-titre="">
            {titre}
          </h2>
          {reste ? <p className="fx-scene-dit">{reste}</p> : null}
          {video.avant ? <p className="fx-scene-dit">{video.avant}</p> : null}
        </div>
        <div className="fx-scene-suite">
          <div className="fx-scene-actions fx-av-pile">
            <button type="button" className="fx-scene-principal" onClick={() => lancer(rang)}>
              {motsDeLecture(false, rang, videos.length)}
            </button>
            {declarer ? (
              <button type="button" className="fx-av-second" onClick={declarer}>
                {COPY['visionnage.declarer']}
              </button>
            ) : null}
          </div>
          {indisponible ? <p className="fx-scene-dit">{COPY['visionnage.indisponible']}</p> : null}
          <p className="fx-scene-source">{COPY['lecteur.tiers']}</p>
        </div>
      </div>
    </Mots>
  );
}

/** After its last image, the time to breathe before the question. */
const APRES_LA_FIN_MS = 1400;

/** The room is dark: the player, its words under it, and the way to say it is seen. Hidden, it waits (`useCadreQuiAttend`). */
function Cinema({
  montre,
  oublier,
  video,
  titre,
  declarer,
  surArret,
  surFin,
}: {
  montre: boolean;
  /** Takes the player away: nothing in it is worth waiting for. */
  oublier: () => void;
  video: VideoAffiche;
  titre: string;
  declarer: (() => void) | null;
  surArret: (vimeoId: string, sec: number | null) => void;
  surFin: (() => void) | null;
}) {
  const cadre = useRef<HTMLIFrameElement>(null);
  const boite = useRef<HTMLDivElement>(null);
  useMoment(montre ? 'lecture' : null);
  // The touched control is gone: the focus goes to the player it put, never to the body (WCAG 2.4.3).
  useEffect(() => {
    if (montre) cadre.current?.focus();
  }, [montre]);
  // Hidden, it holds the focus no more: the room, closing right after, gives it back to what he had touched.
  useLayoutEffect(() => {
    const actif = document.activeElement;
    if (!montre && actif instanceof HTMLElement && boite.current?.contains(actif)) actif.blur();
  }, [montre]);
  useCadreQuiAttend(cadre, montre, oublier);
  const [finie, setFinie] = useState(false);
  useMesureDuCadre(cadre, video, { surArret, surFin: () => setFinie(true) });
  const suite = useRef(surFin);
  useEffect(() => {
    suite.current = surFin;
  });
  useEffect(() => {
    if (!finie) return undefined;
    const attente = window.setTimeout(() => {
      // The browser's own full screen would hide the question.
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      suite.current?.();
    }, APRES_LA_FIN_MS);
    return () => window.clearTimeout(attente);
  }, [finie]);
  return (
    <div ref={boite} className="fx-av-cinema" hidden={!montre}>
      <div className="fx-affiche-et-paroles">
        <div className="fx-affiche fx-affiche-lecteur">
          {/* Another start, another frame, never a new address in the same one, so the Back button leaves the page. */}
          <iframe
            ref={cadre}
            src={adresse(video.vimeoId, video.depart)}
            title={titre}
            allow="autoplay; fullscreen; picture-in-picture"
          />
        </div>
        {/* Under the image, never over it: its subtitles and its whole text, at his touch. */}
        <SousTitres
          cadre={cadre}
          vimeoId={video.vimeoId}
          suivi={Boolean(video.suivi && video.cleVideo)}
        />
      </div>
      {declarer ? (
        <button type="button" className="fx-av-second" onClick={declarer}>
          {COPY['visionnage.declarer']}
        </button>
      ) : null}
    </div>
  );
}

/** Longer than this without a word of its player, a frame left had not begun: it goes, or it could start unseen. */
const SANS_REPONSE_MS = 1000;

/**
 * The frame of a member who is not followed. The page knows nothing of his minute, its player alone does: leaving hides the frame,
 * paused, and the same one plays on when he comes back. Asked where it stands (`getCurrentTime`, as `sous-titres.tsx` does at his
 * touch), it only proves that it heard and had begun ; the answer is neither kept nor sent. For a member followed, the frame goes
 * when he leaves, and the minute the page measured brings a new one back there.
 */
function useCadreQuiAttend(
  cadre: RefObject<HTMLIFrameElement | null>,
  montre: boolean,
  oublier: () => void,
): void {
  const cache = useRef(false);
  useEffect(() => {
    const ordonner = (method: string) =>
      cadre.current?.contentWindow?.postMessage({ method, value: undefined }, ORIGINE_VIMEO);
    if (montre) {
      if (cache.current) ordonner('play');
      cache.current = false;
      return undefined;
    }
    cache.current = true;
    const limite = window.setTimeout(oublier, SANS_REPONSE_MS);
    const recevoir = (message: MessageEvent) => {
      if (lirePosition(message, cadre.current?.contentWindow)) window.clearTimeout(limite);
    };
    window.addEventListener('message', recevoir);
    ordonner('pause');
    ordonner('getCurrentTime');
    return () => {
      window.clearTimeout(limite);
      window.removeEventListener('message', recevoir);
    };
  }, [cadre, montre, oublier]);
}

/**
 * The module and its desktop template, which the
 * server writes (`panneauDuModule`). While a screen held waits for its « Continuer », the template keeps the value it had
 * before the page came back, so the message and its button never jump between « Valider » and « Continuer » ; the last
 * one left, it takes the server's. The first render is the server's own HTML.
 */
export function ModuleAuGabarit({
  className,
  panneau,
  titre,
  children,
}: {
  /** The class of the module, written by its page. */
  className: string;
  panneau: 'lourd' | 'leger';
  /** The id of the module's title. */
  titre: string;
  children: ReactNode;
}) {
  const { tenu } = useLecture();
  const [garde, setGarde] = useState(panneau);
  // The value before the page came back, kept from the render before (React: « storing information from previous renders »).
  if (!tenu && garde !== panneau) setGarde(panneau);
  return (
    <section className={className} data-panneau={tenu ? garde : panneau} aria-labelledby={titre}>
      {children}
    </section>
  );
}

/**
 * The open step that lives on another page (the written course, the test), its link
 * « Continuer » to the address its line gives ; rendered only while it is the one filled button, so never beside a
 * stronger one (never two « Continuer » on the screen). Its name says the step (WCAG 2.5.3).
 */
export function LienDeLEtape({
  href,
  nom,
  children,
}: {
  href: string;
  nom: string;
  children: ReactNode;
}) {
  return useEstPlein('etape:lien', true) ? (
    <Link href={href} className="fx-btn" aria-label={nom}>
      {children}
    </Link>
  ) : null;
}

/** The words of the call that plays the video of this rank: « Regarder », « Revoir », or the part it plays. */
function motsDeLecture(revoir: boolean, rang: number, total: number): string {
  return total > 1
    ? remplir(COPY[revoir ? 'lecteur.revoir-partie' : 'lecteur.regarder-partie'], { i: rang + 1 })
    : COPY[revoir ? 'lecteur.revoir' : 'lecteur.regarder'];
}

/**
 * The poster: the cover that travelled from the entry (its `name`), with the length of each principal
 * video in a chip (« 19 min », or « Partie 1 sur 2 · 44 min » for the fifth module), and one play button over the whole
 * image, which does what « Regarder la vidéo » does and bears its name: the room opens on the player. Never blue: the one
 * filled button of the screen stays the one `boutonPlein` names. No video (the third module), or his return still due: no
 * button. While the room stands its cover rests: one drawing lives at a time.
 */
export function AfficheVideo({ couverture }: { couverture: ReactNode }) {
  const { videos, derniere, lancer, offerte, videoVue, salleOuverte } = useLecture();
  const rang = derniere ?? 0;
  return (
    <div className="fx-affiche fx-plaque">
      {salleOuverte ? null : couverture}
      {videos.length > 0 && offerte ? (
        <button
          type="button"
          className="fx-affiche-lecture"
          aria-label={motsDeLecture(videoVue, rang, videos.length)}
          onClick={() => lancer(rang)}
        >
          <span className="fx-affiche-rond">
            <Play aria-hidden />
          </span>
        </button>
      ) : null}
      {videos.length > 0 ? (
        <span className="fx-affiche-parties">
          {videos.map((v, i) => (
            <span data-empilement="" key={v.vimeoId} className="fx-affiche-puce fx-chiffre">
              <PucesDeLaVideo video={v} rang={i} total={videos.length} />
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The line above the poster, for a video that shows a moment the course no longer
 * teaches (the second module's two averages). A paragraph of the module's head, so it reads right before the poster on
 * every width and never joins the grid of the screen ; it stays while the player is put, so the member can still skip.
 * No video with such a line: nothing is rendered, not even an empty element.
 */
export function LigneAvantVideo() {
  const { videos } = useLecture();
  const lignes = videos.filter((v) => v.avant);
  if (lignes.length === 0) return null;
  return (
    <>
      {lignes.map((v) => (
        <p key={v.vimeoId} className="fx-affiche-avant">
          {v.avant}
        </p>
      ))}
    </>
  );
}

/**
 * Where he left the video, in the words of the module: its first screen has the line of light for poster, so only this is
 * left to say. As fresh as the room: the minute he has just left it at, before any reload.
 */
export function MinuteGardee() {
  const { videos, videoVue } = useLecture();
  const rang = videoVue ? -1 : videos.findIndex((v) => repriseDe(v) !== null);
  if (rang < 0) return null;
  return (
    <p className="fx-ligne-la fx-chiffre">
      {[
        videos.length > 1
          ? remplir(COPY['lecteur.partie'], { i: rang + 1, n: videos.length })
          : COPY['etape.type.video'],
        remplir(COPY['lecteur.reprise'], { min: Math.floor(repriseDe(videos[rang])! / 60) }),
      ].join(SEP)}
    </p>
  );
}

/** A resume worth offering: a member followed, a position past the first seconds (the server checked the end). */
function repriseDe(video: VideoAffiche | undefined): number | null {
  // A start asked by a link wins: neither the label nor the move to where he left.
  if (video?.depart !== undefined) return null;
  const position = video?.suivi ? (video.dernierePosition ?? null) : null;
  return position !== null && position >= REPRISE_MARGE_SEC ? position : null;
}

const estVisible = () => document.visibilityState !== 'hidden';

/**
 * The dialogue with the frame of the video playing, for a member followed. It waits for `ready` (it comes alone ;
 * `ping` after 1.5 s in case), subscribes to the five events the measure needs, resumes where he left, then feeds
 * the measure (`mesure-video.ts`) and sends each slice it gives back to the route, never awaited, never shown: a send
 * that fails is lost, the video plays on. Not followed, or no key: no listener at all here (his touch on the subtitles
 * opens their own, `sous-titres.tsx`, which sends nothing).
 */
function useMesureDuCadre(
  cadre: RefObject<HTMLIFrameElement | null>,
  video: VideoAffiche | undefined,
  suites: {
    /** Where he stops it (null: at its end), so the page offers that minute at once, before the server reads his traces. */
    readonly surArret: (vimeoId: string, sec: number | null) => void;
    readonly surFin: () => void;
  },
): void {
  const forme = video?.suivi || undefined;
  const cle = forme ? video?.cleVideo : undefined;
  // Read at the frame's `ready` only: a refresh of the page that brings a newer position never moves a video playing.
  const reprise = useRef<number | null>(null);
  const position = repriseDe(video);
  // The start asked by a link, read at the same `ready` ; the frame is already there by its address.
  const depart = useRef<number | null>(null);
  const debut = video?.depart ?? null;
  const vimeoId = video?.vimeoId ?? '';
  const dites = useRef(suites);
  useEffect(() => {
    reprise.current = position;
    depart.current = debut;
    dites.current = suites;
  });
  useEffect(() => {
    if (!cle || !forme) return;
    const visite = crypto.randomUUID();
    const mesure = creerMesure(estVisible());
    const envoyer = (mesures: readonly MesureVideo[]) => {
      for (const m of mesures) {
        const cles = {
          traceKey: crypto.randomUUID(),
          occurredAt: new Date().toISOString(),
          visite,
          unitKey: cle,
        };
        const trace = enTrace(m, cles, forme);
        fetch(ADRESSE_GESTE, {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trace }),
        }).catch(() => undefined);
      }
    };
    const ecrire = (method: string, value?: unknown) =>
      cadre.current?.contentWindow?.postMessage({ method, value }, ORIGINE_VIMEO);
    let pret = false;
    let arret: number | null | undefined;
    const recevoir = (message: MessageEvent) => {
      const lu = lireMessage(message, cadre.current?.contentWindow);
      if (!lu) return;
      if (lu.type !== 'ready') {
        envoyer(mesure.recevoir({ type: 'lecteur', evenement: lu, t: Date.now() }));
        if (lu.type === 'ended') dites.current.surFin();
        if (lu.type === 'ended') arret = null;
        else if (lu.type === 'timeupdate' || lu.type === 'seeked') arret = lu.seconds;
        return;
      }
      if (pret) return;
      pret = true;
      for (const nom of EVENEMENTS_SUIVIS) ecrire('addEventListener', nom);
      const d = depart.current;
      if (d !== null) {
        // The `seeked` of that start is not a jump of his ; nothing is sent to move the video.
        mesure.recevoir({ type: 'reprise', position: d });
        return;
      }
      const p = reprise.current;
      if (p === null) return;
      mesure.recevoir({ type: 'reprise', position: p });
      ecrire('setCurrentTime', p);
    };
    const secours = window.setTimeout(() => {
      if (!pret) ecrire('ping');
    }, 1500);
    const voir = () =>
      envoyer(mesure.recevoir({ type: 'visibilite', visible: estVisible(), t: Date.now() }));
    const quitter = () => envoyer(mesure.recevoir({ type: 'quitter', t: Date.now() }));
    window.addEventListener('message', recevoir);
    document.addEventListener('visibilitychange', voir);
    window.addEventListener('pagehide', quitter);
    return () => {
      window.clearTimeout(secours);
      window.removeEventListener('message', recevoir);
      document.removeEventListener('visibilitychange', voir);
      window.removeEventListener('pagehide', quitter);
      quitter();
      if (arret !== undefined) dites.current.surArret(vimeoId, arret);
    };
  }, [cadre, cle, forme, vimeoId]);
}

/**
 * « Regarder la vidéo »: the poster's action (the first part when there are two), the room opens on the player ; nothing
 * without a video. Once a part was played (the fifth module), it offers the next one, so each part stays one touch away,
 * the poster keeping the one he left.
 * Once its step is done (`revoir`, read by the server), it says « Revoir »: the same video, watched again.
 */
export function BoutonRegarder({ revoir = false }: { revoir?: boolean }) {
  const { videos, derniere, lancer, plein } = useLecture();
  if (videos.length === 0) return null;
  const rang = derniere === null ? 0 : (derniere + 1) % videos.length;
  return (
    // One filled button says what comes next. This one is
    // filled only when `boutonPlein` names it (a video not seen, nothing stronger on the screen) ; « Revoir » never is.
    // The server's first render already says so (no gate is open before a touch), so without JavaScript the screen
    // never shows two filled buttons. Under it, what loads from Vimeo, and when (`lecteur.tiers`).
    <>
      <button
        type="button"
        className={plein === 'regarder' ? 'fx-btn' : 'fx-btn fx-btn-calme'}
        onClick={() => lancer(rang)}
      >
        <Play aria-hidden />
        {motsDeLecture(revoir, rang, videos.length)}
      </button>
      <p className="fx-lecteur-tiers">{COPY['lecteur.tiers']}</p>
    </>
  );
}
