'use client';

import Link from 'next/link';
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  garderBrouillon,
  lireBrouillon,
  sansAbonnement,
  useCleBrouillon,
  usePhraseEnAttente,
} from '@/components/pedagogie/brouillon-onglet';
import { COPY, typographier, type CleCopy } from '@/lib/pedagogie/copy';
import {
  motsDans,
  motsDesVues,
  type MotDuMetier,
  type ZoneTouchee,
} from '@/lib/pedagogie/glossaire';
import { lireGraphique, type Graphique } from '@/lib/pedagogie/graphique';
import type { Noeud } from '@/lib/pedagogie/lecon/schema';
import type { ModuleDeLaCarte } from '@/lib/pedagogie/vue-parcours';
import {
  DEPART,
  VU,
  ecrireEtat,
  enArrivant,
  enMots,
  estFait,
  gestesDe,
  lire,
  optionsDe,
  ouvrirAilleurs,
  pasVoisin,
  relireEtat,
  valeurDe,
  vueDe,
  vuesDe,
  type EtatDeScene,
  type Moment,
  type Reponses,
  type Scene,
} from '@/lib/pedagogie/scene';

import { ACTEURS_DE_SCENE } from './acteurs';
import { garderMoment, ouEnEst, suivreLesCartes } from './garder';
import { GesteDuMoment, GesteLu, motLong, Mots, MotTouche, Place, verdictsDe } from './gestes';
import { aise, creerHorloge, doux, droit, tempsDeLire } from './horloge';
import {
  COULEURS,
  creerBouton,
  creerCourbe,
  creerEtiquette,
  creerPhoto,
  creerPoignee,
  creerSvg,
  creerToile,
  lieuSur,
  type Acteur,
  type Kit,
  type Passage,
} from './kit';

/**
 * The screen of a card in scene: one stage that stays, one moment at a time, and the whole written course one touch away.
 *
 * The server writes every moment, its words and its course, one under the other: read without the script, the card is a
 * page that says everything. A line of script, first in the card, gives the screen to the scene before the first image ;
 * if the app never comes alive, it gives the page back (`DELAI_SANS_VIE_MS`).
 *
 * What he does stays in this tab, like his drafts: the moment reached and his answers (`relireEtat`). His taps also leave by
 * `garderMoment` when he goes on, and nothing here waits for them. A card whose question stands under a gesture is crossed by
 * the hand (`Scene.parLaMain`): its last moment says where his answers are, and offers the next card when the server says this
 * one done and its own gesture is made, never before. The question is then a sentence he may add, by the same field and the same
 * action as any other card.
 * Any other card in scene is crossed by its written answer ; nothing after that moment opens before it is stored.
 */
export const DELAI_SANS_VIE_MS = 15_000;
const PRISE = `(function(s){var a=s.parentNode;a.setAttribute('data-prise','');setTimeout(function(){a.hasAttribute('data-vivante')||a.removeAttribute('data-prise')},${DELAI_SANS_VIE_MS})})(document.currentScript)`;

/** The four families of place ; formation-scene.css alone decides which one, by the size of the scene (`--fx-scene-place`). */
type Famille = 'debout' | 'couche' | 'tablette' | 'large';
/** The edges of the image, in pixels of the screen. */
type Bords = Readonly<Record<'g' | 'd' | 'h' | 'b', number>>;
const COTES = ['g', 'd', 'h', 'b'] as const;
/** The meaning of each word of the trade (copy.ts). */
const DEFINITIONS: Readonly<Record<MotDuMetier, CleCopy>> = {
  trade: 'mot.trade',
  direct: 'mot.direct',
  entrée: 'mot.entree',
  stop: 'mot.stop',
  lot: 'mot.lot',
  risque: 'mot.risque',
  bougie: 'mot.bougie',
  mèche: 'mot.meche',
  taille: 'mot.taille',
  courtier: 'mot.courtier',
  signal: 'mot.signal',
  position: 'mot.position',
};
/** What unfolds over the stage: the course of the moment, or the sentence he may add. */
type Feuille = 'cours' | 'phrase';
/** Over this for one image, in milliseconds, a device is slow ; judged on so many images it has really painted. */
const LENTE_MS = 50;
const IMAGES_JUGEES = 12;
const SANS_BORDS: Bords = { g: 0, d: 0, h: 0, b: 0 };
/** An image is never thinner than this, whatever the words take. */
const MINCE = 40;
/** A mouse has only to come near ; a finger slides this far from the edge. */
const GLISSE = 28;
/** Past so many signs a title is a sentence: on a desk it is set a little smaller, and takes nothing from the image. */
const PHRASE = 44;
const CHAMP = 'textarea, input:not([type="range"])';
const defiler = (place: Element, de: number) => {
  place.scrollTop += de;
};
/** Nothing plays: a stage that breathes is painted this often, no more. */
const SOUFFLE_MS = 66;
/** The file of the stage did not arrive: asked for again after this long, then twice as long each time, and when the network is back. */
const RELANCE_MS = 2000;
const RELANCE_MAX_MS = 30_000;
const calme = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clair = () => document.documentElement.classList.contains('light');

export interface SceneLeconProps {
  readonly scene: Scene;
  readonly noeuds: readonly Noeud[];
  readonly numero: number;
  /** Names what the tab keeps, `<module>.<card>`. */
  readonly cle: string;
  /** The written course of each moment, by its rank, drawn by the card screen. */
  readonly cours: readonly ReactNode[];
  /** The one field of the card. */
  readonly question: ReactNode;
  /** A card crossed by the hand: the answer that holds, served once the card is done ; and whether a sentence is stored. */
  readonly corrige?: ReactNode;
  readonly phraseGardee?: boolean | undefined;
  readonly franchie: boolean;
  /** The server has said the card done, after one of his gestures. */
  readonly onFaite?: (() => void) | undefined;
  readonly suivante: { readonly titre: string; readonly href: string; readonly fin?: boolean | undefined } | null | undefined; // prettier-ignore
  /** Where the video says this moment, by its rank. */
  readonly revoirs?: Readonly<Record<number, { readonly href: string; readonly temps: string }>> | undefined; // prettier-ignore
  /** His answers of another day, when this tab holds none: the card opens where he was, each one in its place. */
  readonly gestes?: Reponses | undefined;
  /** His answers in other cards, by `<card>/<moment>`: what a trace may come filled with. */
  readonly ailleurs?: Reponses | undefined;
  /** The list of his module, as the page read it: beside the image on a desk, one touch away on a phone. */
  readonly leModule?: ModuleDeLaCarte | undefined;
  readonly corpsRef?: RefObject<HTMLDivElement | null> | undefined;
  readonly marquer: (corps: HTMLElement | null) => void;
}

function Avant() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M12.5 3.5L6 10l6.5 6.5" />
    </svg>
  );
}
function Croix() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M4 4l12 12M16 4L4 16" />
    </svg>
  );
}

/** What stays said under a gesture: the reason of the answer he gave, a reload included. */
function verdictGarde(m: Moment, r: Reponses): string {
  const g = m.geste;
  if (g?.type === 'scene') return g.consigne;
  if (g?.type === 'nombre') return r[VU(m.id)] === 1 ? (g.vrai?.retour ?? '') : '';
  if (g?.type !== 'choix') return '';
  const v = r[m.id];
  return typeof v === 'number' ? (optionsDe(g, r)[v]?.retour ?? '') : '';
}
/** A quoted answer that is not known here: the title is said without it. */
const sansCitation = (t: string) => t.replace(/\s*\{[^}]*\}/g, '');
const nomDe = (m: Moment): string =>
  sansCitation(m.titre) ||
  (m.chiffre
    ? `${m.chiffre.valeur} ${m.chiffre.unite}`
    : m.sur || (m.pas[0] ? nomDe(m.pas[0]) : ''));
/** Where the actor stands in a moment that has steps. */
const pasDe = (m: Moment, k: number): Passage => (m.pas[k] ? { pas: m.pas[k].id, rang: k } : {});
/** A state, its step named only when there is one. */
const etatA = (n: number, k: number, reponses: Reponses): EtatDeScene =>
  k > 0 ? { n, k, reponses } : { n, reponses };
const MOTS = '.fx-scene-moment[data-la] > .fx-scene-dits';

export function SceneLecon({
  scene,
  noeuds,
  numero,
  cle,
  cours,
  question,
  corrige = null,
  phraseGardee = false,
  franchie,
  onFaite,
  suivante,
  revoirs = {},
  gestes,
  ailleurs,
  leModule,
  corpsRef,
  marquer,
}: SceneLeconProps) {
  const { moments } = scene;
  const dernier = moments.length - 1;
  const base = useId();
  const pris = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  const cleEtat = useCleBrouillon('fx-scene', cle);
  const garde = useSyncExternalStore(
    sansAbonnement,
    () => lireBrouillon(cleEtat),
    () => null,
  );
  const [pose, poser] = useState<EtatDeScene | null>(null);
  // Read once: the page read again under his eyes (his answers of another device, the card now done) never moves him.
  const [ailleursIci] = useState(() =>
    gestes ? ouvrirAilleurs(moments, gestes, franchie, scene.gardes, ailleurs) : DEPART,
  );
  const relu = useMemo(
    () => (garde === null ? ailleursIci : relireEtat(moments, garde, franchie, scene.gardes)),
    [moments, garde, franchie, ailleursIci, scene.gardes],
  );
  const { n: voulu, k = 0, reponses } = pris ? (pose ?? relu) : DEPART;
  // Read again shorter under his eyes (the course was rewritten meanwhile), the card keeps him on its last moment.
  const n = Math.min(voulu, dernier);
  const dites = useMemo(() => enMots(moments, reponses), [moments, reponses]);
  const [horloge] = useState(() => creerHorloge(calme));
  const [feuille, setFeuille] = useState<Feuille | null>(null);
  const ouvert = feuille !== null;
  /** The word of the trade he has touched. */
  const [terme, setTerme] = useState<MotDuMetier | null>(null);
  /** The list of the module, called back over the stage. */
  const [liste, setListe] = useState(false);
  // What the actor says of the moment it was said for: gone with it, never carried to the next one.
  const [dit, setDit] = useState<{ id: string; texte: string } | null>(null);
  const [mesure, setMesure] = useState<{ id: string; valeur: string; unite: string } | null>(null);
  const [suite, setSuite] = useState<{ id: string; texte: string } | null>(null);
  const [source, setSource] = useState<{ id: string; texte: string } | null>(null);
  const [reserve, setReserve] = useState<{ id: string; textes: readonly string[] } | null>(null);
  const [tenu, setTenu] = useState<string | null>(null);
  /** An answer whose image still plays ; then the one whose reason is being read. */
  const [retenu, setRetenu] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  /** The actor of the stage: on its way, there, or not arrived. */
  const [arrivee, setArrivee] = useState<'attend' | 'la' | 'manque'>('attend');

  const termes = useMemo(() => motsDesVues(moments), [moments]);
  /** The moment under which the question stands, in a card crossed by the hand ; -1 in any other. */
  const porte = scene.parLaMain ? moments.findIndex((m) => m.phrase) : -1;
  const enFin = pris && porte >= 0 && n === dernier && !franchie;
  /** And its own gesture is made. */
  const auBout = enFin && estFait(moments[dernier]!, reponses, franchie);
  /** The card whose sentence did not leave this tab ; here, its field is one touch away. */
  const enAttente = usePhraseEnAttente();
  const phraseIci = porte >= 0 && !phraseGardee && enAttente?.ici === true;
  const suiteDeCarte = useSyncExternalStore(
    suivreLesCartes,
    () => (enFin ? ouEnEst(cle) : ''),
    () => '',
  );

  const racine = useRef<HTMLElement>(null);
  const corps = useRef<HTMLDivElement>(null);
  const fil = useRef<HTMLElement>(null);
  const cadre = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);
  const fond = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const sur = useRef<HTMLDivElement>(null);
  const voile = useRef<HTMLDivElement>(null);
  const halo = useRef<HTMLDivElement>(null);
  const acteur = useRef<Acteur | null>(null);
  const vif = useRef<EtatDeScene>(DEPART);
  /** The same object for the whole life of the card: an actor reads his answers in it at any image. */
  const vivantes = useRef<Record<string, unknown>>({});
  /**
   * The family, how much the stage is grown (`z`), the size of its box, the foot of the bar, the edges of the image and where
   * they are going (`vise`), whether the words already stand there (`plein`), and whether something waits to be painted.
   */
  const plan = useRef({
    famille: 'debout' as Famille,
    z: 1,
    l: 0,
    h: 0,
    barre: 0,
    bords: SANS_BORDS,
    vise: SANS_BORDS,
    plein: false,
    sale: true,
  });
  const precedent = useRef<{ readonly moment: string; readonly vue: string } | null>(null);
  /** The names the actor has kept since he arrived on this moment. */
  const ecrits = useRef(new Set<string>());
  /** What this device can draw (`Kit.leger`), judged on the images it paints. */
  const leger = useRef<0 | 1 | 2>(0);
  /** What each moment has already handed over: passed again without a change, it hands over nothing. */
  const remis = useRef(new Map<string, string>());

  const suivre = useCallback((e: EtatDeScene) => {
    vif.current = e;
    for (const k of Object.keys(vivantes.current))
      if (!(k in e.reponses)) delete vivantes.current[k];
    Object.assign(vivantes.current, e.reponses);
    plan.current.sale = true;
  }, []);
  const changer = useCallback(
    (e: EtatDeScene) => {
      suivre(e);
      poser(e);
      garderBrouillon(cleEtat, ecrireEtat(moments, e));
    },
    [cleEtat, moments, suivre],
  );

  const lieu = () => {
    const { n: ici, k: pas = 0, reponses: r } = vif.current;
    const m = moments[ici]!;
    return { ici, pas, r, m, v: vueDe(m, pas) };
  };
  /** Nothing said of an answer outlives it: a new one, or another moment, stops what was still to come. */
  const oublier = () => {
    horloge.oublie('resultat');
    horloge.oublie('lire');
    setRetenu(null);
    setLit(null);
  };
  const aller = (a: number, pas = 0) => {
    const { r, v } = lieu();
    const pleines: Record<string, unknown> = { ...r };
    // Left where it stood, the number is his answer too.
    if (v.geste?.type === 'nombre') pleines[v.id] ??= v.geste.depart;
    setFeuille(null);
    setTerme(null);
    setListe(false);
    setTenu(null);
    oublier();
    changer(etatA(a, pas, enArrivant(vueDe(moments[a]!, pas), pleines, ailleurs)));
  };
  /**
   * His taps of a moment leave the card. Never in his way: whatever becomes of them, the card goes on. With them the names its
   * actor has kept: those of this moment (`@laisse`, a reload since included), and those he corrected here though another moment
   * asked for them. `encore`: the server asks for them again. True when something leaves.
   */
  const garder = (m: Moment, encore = false): boolean => {
    const noms = new Set(ecrits.current);
    for (const { geste: g } of vuesDe([m]))
      if (g?.type === 'scene') for (const k of g.laisse) noms.add(k);
    const valeurs = gestesDe(m, vif.current.reponses, noms);
    ecrits.current = new Set();
    const tout = JSON.stringify(valeurs);
    // Opened again, it hands over nothing he had already said: his answer keeps the day he gave it.
    const dela = gestes && JSON.stringify(gestesDe(m, gestes, noms));
    if (tout === '{}' || (!encore && (remis.current.get(m.id) ?? dela) === tout)) return false;
    remis.current.set(m.id, tout);
    queueMicrotask(() => {
      try {
        garderMoment({ carte: cle, moment: m.id, valeurs, ...(encore ? { encore } : {}) });
      } catch {
        // They stay in the tab.
      }
    });
    return true;
  };
  /** An answer is given: its image first, then its words, then, when it goes on by itself, the time to read them. */
  const conclure = (v: Moment, ms: number | void, texte: string, encore: boolean) => {
    const dire = () => {
      setRetenu(null);
      if (!encore) return;
      setLit(v.id);
      horloge.attends(v.delai ?? tempsDeLire(texte), () => lue.current(), 'lire');
    };
    if (typeof ms !== 'number' || ms <= 0) return dire();
    setRetenu(v.id);
    horloge.vit(ms, () => undefined, { cle: 'resultat', fin: dire });
  };
  const avancer = () => {
    const { ici, pas, r, m, v } = lieu();
    if (retenu === v.id) return;
    // The hand works on the stage: its actor alone holds the button (`pret`), which may be a part of the gesture (`avantSuite`).
    const fait = v.geste?.type === 'scene' || estFait(v, r, franchie);
    // Still reading why a thing goes there: he may go to the next one at once.
    if (lit === v.id && !fait) {
      oublier();
      return arriver();
    }
    if (tenu === v.id) return;
    const g = v.geste;
    if (g?.type === 'nombre' && g.vrai && !fait) {
      const sien = typeof r[v.id] === 'number' ? (r[v.id] as number) : g.depart;
      changer(etatA(ici, pas, { ...r, [v.id]: sien, [VU(v.id)]: 1 }));
      const ms = acteur.current?.etat(m.id, { ...pasDe(m, pas), valeur: sien, vrai: g.vrai.valeur }); // prettier-ignore
      return conclure(v, ms, g.vrai.retour, false);
    }
    if (!fait) return;
    const apres = pasVoisin(m, pas, 1, r);
    if (apres === null && ici >= dernier) return;
    if (acteur.current?.avantSuite?.(m.id, m.pas[pas]?.id)) return;
    // What it leaves is not there: he does not go on from a gesture the server would ask him again, whether its actor has
    // arrived or not. A card already done owes it nothing: read again without its image, it opens to the end.
    if (!estFait(v, vif.current.reponses, franchie) && (acteur.current || !franchie)) return;
    if (apres !== null) return aller(ici, apres);
    aller(ici + 1);
    garder(m);
  };
  const reculer = () => {
    const { ici, pas, r, m } = lieu();
    const avant = pasVoisin(m, pas, -1, r);
    if (avant !== null) return aller(ici, avant);
    if (ici === 0) return;
    const veille = moments[ici - 1]!;
    aller(ici - 1, pasVoisin(veille, veille.pas.length, -1, r) ?? 0);
  };
  /** A trace is whole: the actor says whether its answers hold together. */
  const juger = () => {
    const { r, m, v } = lieu();
    const g = v.geste;
    if (g?.type !== 'fiche') return;
    const tout = (r[v.id] ?? []) as (number | null)[];
    const j = estFait(v, r, franchie)
      ? acteur.current?.juge?.(m.id, tout.slice(0, g.champs.length))
      : null;
    setDit(j?.dit ? { id: v.id, texte: j.dit } : null);
    setTenu(j && !j.bon ? v.id : null);
  };
  const repondre = (valeur: unknown, passage: Passage, texte?: string) => {
    const { ici, pas, r, m, v } = lieu();
    const g = v.geste;
    const neuves: Record<string, unknown> = { ...r, [v.id]: valeur };
    // An answer that chose what a later moment offers, or filled it, takes the answer of that moment with it.
    const change = (nom: string | null | undefined) =>
      nom != null && valeurDe(r, nom) !== valeurDe(neuves, nom);
    const vues = vuesDe(moments);
    for (const { id, geste: x } of vues.slice(vues.indexOf(v) + 1))
      if (
        (x?.type === 'choix' && x.options.some((o) => change(o.si?.id))) ||
        (x?.type === 'fiche' && x.champs.some((c) => change(c.deja)))
      )
        delete neuves[id];
    oublier();
    changer(etatA(ici, pas, neuves));
    if (g?.type === 'nombre') return acteur.current?.valeur?.(m.id, Number(valeur), m.pas[pas]?.id);
    setDit(texte === undefined ? null : { id: v.id, texte });
    const ms = acteur.current?.etat(m.id, { ...pasDe(m, pas), ...passage });
    if (g?.type === 'fiche') return juger();
    const fait = estFait(v, neuves, franchie);
    const encore = g?.type === 'ranger' ? passage.juste === true && !fait : v.enchaine && fait;
    conclure(v, ms, texte ?? verdictGarde(v, neuves), encore);
  };
  /** One thing at a time: the next one is there, the actor is told which. */
  const arriver = () => {
    const { r, m, v, pas } = lieu();
    if (v.geste?.type !== 'ranger') return;
    const faits = (r[v.id] ?? []) as readonly number[];
    if (faits.length < v.geste.items.length)
      acteur.current?.arrive?.(m.id, faits.length, m.pas[pas]?.id);
    plan.current.sale = true;
  };
  /** The time to read is over: the next thing to put away, or the next question. */
  const lue = useRef<() => void>(() => undefined);
  const relue = useRef<() => void>(() => undefined);
  useEffect(() => {
    relue.current = juger;
    lue.current = () => {
      setLit(null);
      const { r, v } = lieu();
      if (v.enchaine && estFait(v, r, franchie)) avancer();
      else arriver();
    };
  });

  /**
   * The last moment of a card crossed by the hand. The server has said it done: the page is told, once. He never goes on from
   * here, so the gesture of this moment leaves as soon as it is made, and nothing is missing before it. It misses an answer, or
   * has heard nothing (this browser was emptied, the course was rewritten while he played): what this tab holds is sent again,
   * once ; what is written here changes nothing to what the server keeps.
   */
  const redit = useRef<string | null>(null);
  const conclureLaCarte = useRef<() => void>(() => undefined);
  useEffect(() => {
    conclureLaCarte.current = () => {
      if (!enFin) return;
      if (suiteDeCarte === 'faite') return onFaite?.();
      if (!auBout || garder(moments[dernier]!)) return;
      if (suiteDeCarte !== '' && !suiteDeCarte.startsWith('manque:')) return;
      if (redit.current === suiteDeCarte || redit.current === 'tout') return;
      const manque = suiteDeCarte.slice('manque:'.length).split(',');
      redit.current = suiteDeCarte === '' ? 'tout' : suiteDeCarte;
      for (const m of moments) if (suiteDeCarte === '' || manque.includes(m.id)) garder(m, true);
    };
  });
  useEffect(() => conclureLaCarte.current(), [enFin, auBout, suiteDeCarte]);

  /**
   * The sheet says where things stand, this reads it: the family, the scale, the edges of the image. Where the words stand at
   * its foot, the image takes all the height they leave. It aims at the height they will have, at once: when they grow it
   * steps back faster than they show, and what it leaves is veiled first ; when they shrink it takes its time.
   */
  const mesurer = useCallback(
    (quand: 'ouverture' | 'moment' | 'mots') => {
      const [c, boite, place] = [cadre.current, fond.current, corps.current];
      const p = plan.current;
      if (!c || !boite || !place) return;
      const lu = getComputedStyle(c);
      p.famille = (lu.getPropertyValue('--fx-scene-place').trim() || 'debout') as Famille;
      const z = Math.max(1, parseFloat(lu.fontSize) / 10 || 1);
      p.z = z;
      [p.l, p.h] = [boite.offsetWidth, boite.offsetHeight];
      p.barre = fil.current?.offsetHeight ?? 0;
      p.sale = true;
      // The stage is drawn for one size, then grown whole with the screen: its lines, its names, its buttons, the finger on them.
      svg.current?.setAttribute('viewBox', `0 0 ${p.l / z} ${p.h / z}`);
      if (sur.current)
        Object.assign(sur.current.style, {
          width: `${p.l / z}px`,
          height: `${p.h / z}px`,
          transform: z > 1 ? `scale(${z})` : '',
        });
      racine.current?.style.setProperty('--fx-scene-z', z.toFixed(3));
      // His own size of text, for what comes in plain pixels (the field of the card).
      const texte = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
      racine.current?.style.setProperty('--fx-scene-r', Math.max(1, texte).toFixed(3));
      const haut = c.offsetTop;
      const pied =
        p.famille === 'couche'
          ? haut + c.offsetHeight
          : place.offsetTop - (parseFloat(lu.paddingBottom) || 0);
      const vise: Bords = {
        g: c.offsetLeft,
        d: c.offsetLeft + c.offsetWidth,
        h: haut,
        b: Math.max(pied, haut + MINCE),
      };
      if (quand === 'ouverture' || !p.bords.d) {
        horloge.oublie('bords');
        p.bords = p.vise = vise;
        return;
      }
      if (COTES.every((k) => Math.abs(vise[k] - p.vise[k]) <= 1)) return;
      const de = p.bords;
      p.vise = vise;
      p.plein = quand === 'mots';
      const recule = vise.b < de.b;
      const entre = (k: keyof Bords, x: number) => de[k] + (vise[k] - de[k]) * x;
      horloge.vit(
        recule ? 420 : 900,
        (x) =>
          (p.bords = { g: entre('g', x), d: entre('d', x), h: entre('h', x), b: entre('b', x) }),
        { ease: recule ? doux : aise, cle: 'bords' },
      );
    },
    [horloge],
  );
  /** He writes: the field and the button under it stay in sight, whatever the keyboard or a turn of the phone left. In a sheet, it
      is the sheet that scrolls, under its own bar. */
  const montrerLeChamp = useCallback(() => {
    const champ = document.activeElement;
    if (!champ?.matches(CHAMP)) return;
    const feuille = champ.closest('.fx-scene-loin[data-ouvert]');
    const place = feuille ?? corps.current;
    if (!place?.contains(champ)) return;
    const [p, c] = [place.getBoundingClientRect(), champ.getBoundingClientRect()];
    const haut = feuille?.firstElementChild?.getBoundingClientRect().bottom ?? p.top;
    const bas = (champ.closest('form') ?? champ).getBoundingClientRect().bottom;
    defiler(place, Math.min(bas - p.bottom + 12, c.top - haut - 8));
  }, []);

  /** The help of crisis never waits under the fold: the moment it comes with his answer, its numbers are in sight. */
  const aideVue = useRef(false);
  const montrerLAide = useCallback(() => {
    const place = corps.current;
    const aide = place?.querySelector('.fx-scene-moment[data-la] .fx-aide');
    if (place && aide && !aideVue.current)
      place.scrollTop += aide.getBoundingClientRect().top - place.getBoundingClientRect().top - 8;
    aideVue.current = Boolean(aide);
  }, []);

  useLayoutEffect(() => {
    if (pris) suivre(etatA(n, k, reponses));
  }, [pris, n, k, reponses, suivre]);

  // The stage: the actor, the loop, and what takes them down.
  const graphiques = useMemo(() => {
    const lus = new Map<string, Graphique>();
    for (const x of noeuds) {
      if (x.nature !== 'bloc' || x.bloc.type !== 'graphique') continue;
      const { graphique } = lireGraphique(x.bloc.attributs, x.bloc.texte);
      if (graphique) lus.set(graphique.id, graphique);
    }
    return lus;
  }, [noeuds]);
  const monture = useRef({ scene, graphiques, changer });
  useLayoutEffect(() => {
    monture.current = { scene, graphiques, changer };
  });
  useEffect(() => {
    const [r, s, e, sous] = [racine.current, svg.current, sur.current, fond.current];
    if (!pris || !r || !s || !e || !sous) return undefined;
    const p = plan.current;
    let fini = false;
    const moment = () => monture.current.scene.moments[vif.current.n]!;
    const ici = () => vueDe(moment(), vif.current.k);
    const cadre = () => ({
      g: p.bords.g / p.z,
      d: p.bords.d / p.z,
      h: p.bords.h / p.z,
      b: p.bords.b / p.z,
      barre: p.barre / p.z,
    });
    const chiffre = () => r.querySelector<HTMLElement>(`${MOTS} .fx-scene-val`);
    // What he held has left the stage: the keyboard finds the title, never a hole.
    const perdu = () =>
      r.querySelector<HTMLElement>(`${MOTS} [data-titre]`)?.focus({ preventScroll: true });
    const teintes = new Map<string, string>();
    const kit: Kit = {
      svg: s,
      el: creerSvg,
      vit: horloge.vit,
      temps: horloge.temps,
      doux,
      aise,
      droit,
      large: () => p.famille === 'large',
      clair,
      calme,
      leger: () => leger.current,
      lis: tempsDeLire,
      attends: (ms, fin, cle) => horloge.attends(ms, fin, `acteur-${cle}`),
      oublie: (cle) => horloge.oublie(`acteur-${cle}`),
      cadre,
      largeur: () => p.l / p.z,
      hauteur: () => p.h / p.z,
      lieu: (v) => lieuSur(e, v),
      reponses: vivantes.current,
      donnees: monture.current.scene.donnees,
      graphique: (id) => monture.current.graphiques.get(id) ?? null,
      etiquette: (texte, genre, reglage) => creerEtiquette(e, texte, genre, reglage),
      poignee: (texte, genre, reglage) => creerPoignee(e, s, texte, genre, reglage, perdu),
      bouton: (texte, reglage) => creerBouton(e, texte, reglage, perdu),
      courbe: creerCourbe,
      // A slow device fills fewer points of it: the picture is the same, a little softer.
      toile: () =>
        creerToile(sous, () => [p.l / p.z, p.h / p.z, p.z * [1, 0.7, 0.5][leger.current]!]),
      couleurs: COULEURS,
      teinte(nom) {
        const cle = `${clair()} ${nom}`;
        const lue = teintes.get(cle);
        if (lue) return lue;
        const t = getComputedStyle(r).getPropertyValue(COULEURS[nom].slice(4, -1)).trim();
        teintes.set(cle, t);
        return t;
      },
      photo: (nom, parent) => creerPhoto(nom, parent, p.l * (window.devicePixelRatio || 1)),
      source: (texte) => setSource(texte === null ? null : { id: ici().id, texte }),
      reserve: (textes) => setReserve({ id: ici().id, textes }),
      dit: (texte) => {
        p.sale = true;
        setDit((x) => (x?.id === ici().id && x.texte === texte ? x : { id: ici().id, texte }));
      },
      mesure: (valeur, unite) => setMesure({ id: ici().id, valeur, unite }),
      compte(ms, retard) {
        const val = chiffre();
        const fin = Number(val?.textContent);
        if (!val || !Number.isFinite(fin)) return;
        val.textContent = calme() ? String(fin) : '0';
        horloge.vit(ms, (x) => (val.textContent = String(Math.round(fin * x))), {
          ease: droit,
          retard,
          cle: 'compte',
        });
      },
      chiffre(v) {
        const val = chiffre();
        if (val) val.textContent = String(v);
      },
      pret: (oui) => setTenu(oui ? null : ici().id),
      garde(c, v) {
        const etat = vif.current;
        ecrits.current.add(c);
        // A list is copied: the actor goes on with its own.
        if (JSON.stringify(etat.reponses[c]) !== JSON.stringify(v))
          monture.current.changer({
            ...etat,
            reponses: { ...etat.reponses, [c]: typeof v === 'object' ? [...v] : v },
          });
      },
      suite: (texte) => setSuite(texte === null ? null : { id: ici().id, texte }),
    };
    // Without its actor (a file that did not arrive), the words and the other gestures stay whole on an empty stage ; a gesture
    // that leaves an answer waits for it (`absente`). Some browsers never ask twice for the same file: he may reload the page too.
    let relance: ReturnType<typeof setTimeout> | undefined;
    let essais = 0;
    const charger = () => {
      relance = undefined;
      ACTEURS_DE_SCENE[monture.current.scene.acteur]().then(
        (x) => {
          if (fini) return;
          // Not there until it stands: data it refuses leave the stage empty too.
          setArrivee('manque');
          acteur.current = x.acteur(kit);
          setArrivee('la');
          entrer(acteur.current, moment(), vif.current.k ?? 0, vivantes.current, null);
          relue.current();
        },
        () => {
          if (fini) return;
          setArrivee('manque');
          relance = setTimeout(charger, Math.min(RELANCE_MS * 2 ** essais++, RELANCE_MAX_MS));
        },
      );
    };
    const auRetour = () => {
      if (relance === undefined) return;
      clearTimeout(relance);
      charger();
    };
    charger();
    window.addEventListener('online', auRetour);

    let peinte = -SOUFFLE_MS;
    const peindre = () => {
      const a = acteur.current;
      a?.peins(horloge.temps());
      const c = cadre();
      const [x, y] = a?.foyer?.() ?? [(c.g + c.d) / 2, (c.h + c.b) / 2];
      const pied = p.plein ? Math.min(p.bords.b, p.vise.b) : p.bords.b;
      if (voile.current) voile.current.style.top = p.famille === 'couche' ? '' : `${pied + 4}px`;
      const ampleur = (p.famille === 'large' ? 1.3 : 0.85) * p.z;
      if (halo.current)
        halo.current.style.transform = `translate(${x * p.z}px, ${y * p.z}px) scale(${ampleur})`;
    };
    /**
     * The scene times itself: what an image it has painted really costs, from its start to the start of the next one, on the
     * clock of the device. Slow over a dozen of them (the middle one: a single hitch says nothing), the drawing steps down one
     * step, for good, and is judged again: fewer points and less blur, then a stage that is still when nothing plays.
     */
    let depuis: number | null = null;
    const couts: number[] = [];
    const mesurerLaVitesse = (peint: boolean) => {
      const t = performance.now();
      if (depuis !== null && document.visibilityState !== 'hidden') couts.push(t - depuis);
      depuis = peint ? t : null;
      if (couts.length < IMAGES_JUGEES) return;
      const milieu = couts.sort((a, b) => a - b)[IMAGES_JUGEES >> 1]!;
      couts.length = 0;
      if (milieu <= LENTE_MS || leger.current === 2) return;
      leger.current = leger.current === 0 ? 1 : 2;
      r.dataset['leger'] = String(leger.current);
      p.sale = true;
    };
    let image = 0;
    let zero: number | null = null;
    const boucle = (maintenant: number) => {
      zero ??= maintenant - horloge.temps();
      const bouge = !horloge.repos() || p.sale;
      p.sale = false;
      horloge.avance(maintenant - zero);
      const souffle = acteur.current?.vivant === true && !calme() && leger.current < 2;
      const peint = bouge || (souffle && horloge.temps() - peinte >= SOUFFLE_MS);
      if (acteur.current) mesurerLaVitesse(peint);
      if (peint) {
        peinte = horloge.temps();
        peindre();
      }
      image = requestAnimationFrame(boucle);
    };
    image = requestAnimationFrame(boucle);
    const tailles =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            mesurer('ouverture');
            montrerLeChamp();
          })
        : null;
    tailles?.observe(r);
    return () => {
      fini = true;
      clearTimeout(relance);
      window.removeEventListener('online', auRetour);
      cancelAnimationFrame(image);
      tailles?.disconnect();
      acteur.current = null;
      s.replaceChildren();
      e.replaceChildren();
      // Emptied first: Safari keeps the memory of a canvas long after it has left the page.
      for (const c of sous.querySelectorAll('canvas')) c.width = c.height = 0;
      sous.replaceChildren();
    };
  }, [pris, horloge, mesurer, montrerLeChamp]);

  // The keyboard of a phone lies over the page without changing its size: the scene takes what is left in sight, and gives it
  // back when the field is left. Pinched, the page is only looked at closer: nothing moves.
  useEffect(() => {
    const [r, vue] = [racine.current, window.visualViewport];
    if (!pris || !r || !vue) return undefined;
    const suivreLaVue = () => {
      if (vue.scale > 1.01) return;
      const champ = document.activeElement;
      const ecrit = champ !== null && champ.matches(CHAMP) && r.contains(champ);
      const couvert = document.documentElement.clientHeight - vue.height > 120;
      r.toggleAttribute('data-clavier', ecrit && couvert);
      // Said above the card: the help of crisis, beside it, stands in the same part of the screen.
      const lieu = r.parentElement ?? r;
      lieu.style.setProperty('--fx-scene-vue', `${vue.height}px`);
      lieu.style.setProperty('--fx-scene-vue-haut', `${vue.offsetTop}px`);
    };
    vue.addEventListener('resize', suivreLaVue);
    vue.addEventListener('scroll', suivreLaVue);
    return () => {
      vue.removeEventListener('resize', suivreLaVue);
      vue.removeEventListener('scroll', suivreLaVue);
    };
  }, [pris]);

  // The words of a moment: they arrive one after the other ; those the page opened on are already there.
  useLayoutEffect(() => {
    const r = racine.current;
    if (!pris || !r) return undefined;
    const m = moments[n]!;
    const v = vueDe(m, k);
    const avant = precedent.current;
    precedent.current = { moment: m.id, vue: v.id };
    if (avant?.moment !== m.id) ecrits.current = new Set();
    const section = r.querySelector<HTMLElement>('.fx-scene-moment[data-la]');
    mesurer(avant === null ? 'ouverture' : 'moment');
    r.querySelectorAll<HTMLElement>('.fx-scene-segs > *').forEach((s, i) => {
      // A step moves the line a little inside its own segment.
      const a = i < n ? 1 : i === n && m.pas.length > 0 ? k / m.pas.length : 0;
      const de = Number(s.style.getPropertyValue('--p') || 0);
      if (de !== a)
        horloge.vit(700, (x) => s.style.setProperty('--p', String(de + (a - de) * x)), { cle: `seg${i}` }); // prettier-ignore
    });
    if (avant === null || avant.vue === v.id || !section) return undefined;
    if (acteur.current) entrer(acteur.current, m, k, vivantes.current, avant.moment);
    if (v.geste?.type === 'fiche')
      horloge.vit(1, () => undefined, { cle: 'juge', fin: () => relue.current() });
    const mots = [...section.querySelectorAll<HTMLElement>('[data-entre]')];
    mots.forEach((e, i) => {
      e.style.opacity = '0';
      const jouer = (x: number) => {
        e.style.opacity = x < 1 ? String(x) : '';
        e.style.transform = x < 1 ? `translateY(${(1 - x) * 22}px)` : '';
      };
      horloge.vit(720, jouer, { retard: 160 + i * 65, cle: `mot${i}` });
    });
    // Longer than its place, a moment is read from its first line.
    corps.current?.scrollTo?.(0, 0);
    // The button he pressed has left with its moment: the focus goes to the new title, read first.
    section.querySelector<HTMLElement>('[data-titre]')?.focus({ preventScroll: true });
    return () =>
      mots.forEach((e) => {
        e.style.opacity = '';
        e.style.transform = '';
      });
  }, [pris, n, k, moments, horloge, mesurer]);
  // A verdict, the whole of a stored answer, a font that arrives: whatever changes the words, the stage gives them their room.
  useEffect(() => {
    const e = racine.current?.querySelector(MOTS);
    if (!pris || !e || typeof ResizeObserver !== 'function') return undefined;
    const o = new ResizeObserver(() => {
      mesurer('mots');
      montrerLAide();
    });
    o.observe(e);
    return () => o.disconnect();
  }, [pris, n, k, mesurer, montrerLAide]);

  // The course of the moment, over the stage ; the rest waits behind it.
  const premier = useRef(true);
  const derniere = useRef<Feuille>('cours');
  useEffect(() => {
    const r = racine.current;
    if (premier.current || !r) {
      premier.current = false;
      return;
    }
    const la = r.querySelector('.fx-scene-moment[data-la]');
    if (feuille) derniere.current = feuille;
    la?.querySelector<HTMLElement>(
      feuille
        ? '.fx-scene-loin[data-ouvert] .fx-scene-loin-fermer'
        : `[data-ouvre='${derniere.current}']`,
    )?.focus({ preventScroll: true });
  }, [feuille]);
  // The meaning of a word takes the focus, so a voice reads it ; put away, the word has it again.
  const definition = useRef<HTMLDivElement>(null);
  const dernierTerme = useRef<MotDuMetier | null>(null);
  useEffect(() => {
    if (terme) definition.current?.focus({ preventScroll: true });
    else if (dernierTerme.current && definition.current === null)
      racine.current
        ?.querySelector<HTMLElement>(
          `.fx-scene-loin[data-ouvert] [data-mot='${dernierTerme.current}'], .fx-scene-moment[data-la] > .fx-scene-dits [data-mot='${dernierTerme.current}']`,
        )
        ?.focus({ preventScroll: true });
    dernierTerme.current = terme;
  }, [terme]);
  /** Called by a button or a key, the list takes the focus ; put away, it gives it back to the title. */
  const appeler = () => {
    setListe(true);
    // Not seen before the next image, it could not take it.
    requestAnimationFrame(() => rail.current?.focus({ preventScroll: true }));
  };
  const ranger = () => {
    const tenait = rail.current?.contains(document.activeElement);
    setListe(false);
    if (tenait)
      racine.current
        ?.querySelector<HTMLElement>(`${MOTS} [data-titre]`)
        ?.focus({ preventScroll: true });
  };
  /** Back to his sentence, as he left it, in its field. */
  const reprendreLaPhrase = () => {
    if (n !== porte) aller(porte);
    setFeuille('phrase');
  };
  const depart = useRef<number | null>(null);

  const touches = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    touches.current = (e) => {
      const la = document.activeElement;
      if (e.key === 'Escape') {
        if (terme) return setTerme(null);
        if (ouvert) return setFeuille(null);
        if (liste) return ranger();
        if (leModule && !e.isComposing && !la?.matches(CHAMP)) appeler();
        return;
      }
      const prend =
        la?.matches(
          'input, textarea, [role="slider"], .fx-scene-loin *, .fx-scene-module *, .fx-scene-terme, .fx-scene-terme *',
        ) ?? false;
      if (ouvert || prend || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
      if (e.key === 'ArrowRight') avancer();
      if (e.key === 'ArrowLeft') reculer();
    };
  });
  useEffect(() => {
    if (!pris) return undefined;
    const surTouche = (e: KeyboardEvent) => touches.current(e);
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [pris]);

  /** Where a number comes from: said by the actor, then by the card, its second line once the answer is given. */
  const origineDe = (v: Moment): string => {
    const apres = v.geste !== null && retenu !== v.id && estFait(v, reponses, franchie);
    return (source?.id === v.id && source.texte) || (apres && v.sourceApres) || v.source;
  };
  const ouvrirMot = pris ? setTerme : undefined;
  /** Words of the trade that cannot be touched where they stand (a button, the stage, the course): named, one touch each. */
  const nommes = (noms: readonly MotDuMetier[]): ReactNode =>
    noms.length > 0 && ouvrirMot ? (
      <p className="fx-scene-termes">
        <span>{typographier(COPY['scene.mots'])}</span>
        {noms.map((x) => (
          <MotTouche key={x} mot={x} ouvrir={ouvrirMot}>
            {x}
          </MotTouche>
        ))}
      </p>
    ) : null;
  /** The words a text writes that no moment up to this one has explained. */
  const motsNeufs = (texte: string, i: number): readonly MotDuMetier[] => {
    const connus = new Set(moments.slice(0, i + 1).flatMap((m) => termesDe(m)));
    return motsDans(texte).filter((x) => !connus.has(x));
  };
  const termesDe = (m: Moment): readonly MotDuMetier[] =>
    vuesDe([m]).flatMap((v) => {
      const la = termes.get(v.id);
      return la ? [...Object.values(la.ou).flat(), ...la.noms] : [];
    });
  const texteDe = (rangs: readonly number[]): string =>
    rangs
      .map((x) => noeuds[x])
      .map((x) => (x?.nature === 'texte' ? x.texte : x?.bloc.type === 'graphique' ? '' : (x?.bloc.texte ?? '')))
      .join(' '); // prettier-ignore
  /** The words and the gesture of a moment, or of one of its steps. */
  const mots = (
    v: Moment,
    titre: string,
    premier: boolean,
    la: boolean,
    fin: ReactNode = null,
  ): ReactNode => {
    const g = v.geste;
    const Titre = premier ? 'h1' : 'h2';
    const dite = lire(v.dit, reponses, dites);
    const marques = (z: ZoneTouchee) => ({ marques: termes.get(v.id)?.ou[z], ouvrir: ouvrirMot });
    const intitule = lire([{ si: null, texte: v.titre }], reponses, dites) || sansCitation(v.titre);
    const ajout =
      porte >= 0 && la && pris && moments[n]!.phrase ? (
        // Its room is there from the start: his last answer moves nothing.
        <button
          type="button"
          className="fx-scene-ajouter"
          data-ouvre="phrase"
          data-attend={estFait(moments[n]!, reponses, franchie) ? undefined : ''}
          onClick={() => setFeuille('phrase')}
        >
          {typographier(
            COPY[
              phraseGardee
                ? 'scene.phrase.gardee'
                : phraseIci
                  ? 'scene.phrase.reprendre'
                  : 'scene.phrase.ajouter'
            ],
          )}
        </button>
      ) : null;
    // Before the page is alive no answer is known: a rule said for each of them is read whole, one under the other ; one that
    // quotes an answer steps back.
    const regles = (
      pris
        ? [lire(v.garde, reponses, dites)]
        : v.garde.map((l) => lire([{ si: null, texte: l.texte }], {}))
    ).filter(Boolean);
    const attend = retenu === v.id;
    const verdict = attend ? '' : dit?.id === v.id ? dit.texte : verdictGarde(v, reponses);
    const places = [
      ...(g ? verdictsDe(g, reponses) : []),
      ...(reserve?.id === v.id ? reserve.textes : []),
    ];
    // A free choice, a trace, a number say something only when their card, or its actor, has something to say.
    const parle =
      g?.type === 'ranger' ||
      g?.type === 'scene' ||
      (g?.type === 'choix' && !g.libre) ||
      places.some(Boolean) ||
      (g != null && verdict !== '');
    const origine = origineDe(v);
    const phrase = dite ? (
      <p className="fx-scene-dit" data-entre="">
        <Mots texte={dite} {...marques('dit')} />
      </p>
    ) : null;
    // Two parts, one under the other on a phone, side by side on a desk: what the moment says, then what he reads and does.
    const tete = (
      <div className="fx-scene-tete">
        {v.sur ? (
          <p className="fx-scene-sur" data-entre="">
            <Mots texte={v.sur} {...marques('sur')} />
          </p>
        ) : null}
        {v.chiffre ? (
          <p className="fx-scene-nombre" data-entre="">
            <span className="fx-scene-val">{v.chiffre.valeur}</span>
            <small> {typographier(v.chiffre.unite)}</small>
          </p>
        ) : null}
        {v.titre ? (
          <Titre
            id={titre}
            className="fx-scene-titre"
            style={{ ['--long' as string]: motLong(intitule) }}
            data-entre=""
            data-titre=""
            data-phrase={intitule.length > PHRASE ? '' : undefined}
            tabIndex={-1}
          >
            <Mots texte={intitule} unis {...marques('titre')} />
          </Titre>
        ) : (
          <h2 id={titre} className="fx-scene-hors" data-titre="" tabIndex={-1}>
            <Mots texte={nomDe(v)} />
          </h2>
        )}
        {/* The sentence of the first image belongs to its title: never on the other side of the screen. */}
        {premier ? phrase : null}
      </div>
    );
    return (
      <>
        {tete}
        <div className="fx-scene-suite">
          {premier ? null : phrase}
          {g && la && pris ? (
            <GesteDuMoment
              g={g}
              m={v}
              reponses={reponses}
              repondre={repondre}
              retenu={attend}
              lit={lit === v.id}
              nom={titre}
              sous={g.type === 'fiche' ? ajout : null}
            />
          ) : g && !pris ? (
            <GesteLu g={g} />
          ) : null}
          {g?.type === 'scene' && g.mesure && pris ? (
            // Its room is there before its number: the words do not jump at his first move.
            <p className="fx-scene-mesure" aria-hidden="true">
              {mesure?.id === v.id ? mesure.valeur : '\u00a0'}
              <small>{mesure?.id === v.id ? mesure.unite : ''}</small>
            </p>
          ) : null}
          {parle && pris ? (
            <Place textes={places}>
              <p className="fx-scene-verdict" role="status" data-entre="">
                <Mots texte={verdict} />
              </p>
            </Place>
          ) : null}
          {/* One line for both: the words he may not know, then, his gesture done, the sentence he may add. */}
          {la && pris ? (
            <div className="fx-scene-bas">
              {nommes(termes.get(v.id)?.noms ?? [])}
              {g?.type === 'fiche' ? null : ajout}
            </div>
          ) : null}
          {g?.type === 'ecrire' ? <div className="fx-carte fx-scene-cours">{question}</div> : null}
          {regles.length > 0 ? (
            <div className="fx-scene-regle" data-entre="">
              {regles.map((t) => (
                <p key={t}>
                  <Mots texte={t} />
                </p>
              ))}
              {v.gardeDit ? (
                <span>
                  <Mots texte={v.gardeDit} />
                </span>
              ) : null}
            </div>
          ) : null}
          {origine ? (
            <p className="fx-scene-source" data-entre="">
              <Mots texte={origine} {...marques('source')} />
            </p>
          ) : null}
          {fin}
        </div>
      </>
    );
  };

  /** A sheet over the stage ; in the page read without its script, its content in its place. */
  const feuilleDe = (quoi: Feuille, titre: string, la: boolean, contenu: ReactNode): ReactNode => (
    <div
      className="fx-scene-loin"
      data-feuille={quoi}
      role={pris ? 'dialog' : undefined}
      aria-modal={pris ? true : undefined}
      aria-label={titre}
      data-ouvert={la && feuille === quoi ? '' : undefined}
      inert={pris && !(la && feuille === quoi)}
    >
      <div className="fx-scene-loin-tete">
        <span aria-hidden="true">{titre}</span>
        <button
          type="button"
          className="fx-scene-loin-fermer"
          aria-label={COPY['scene.loin.fermer']}
          onClick={() => setFeuille(null)}
        >
          <Croix />
        </button>
      </div>
      {/* The blocks of a card read their surfaces and their rhythm from `.fx-carte`: here too. */}
      <div className="fx-carte fx-scene-cours">
        <div className="fx-scene-loin-corps fx-carte-corps">{contenu}</div>
      </div>
    </div>
  );
  /** At the last moment of a card crossed by the hand: where his answers are, in words ; and the way back to one that misses. */
  const etatDeLaCarte = (): ReactNode => {
    const manque = suiteDeCarte.startsWith('manque:')
      ? moments.findIndex((m) => suiteDeCarte.slice('manque:'.length).split(',').includes(m.id))
      : -1;
    const dit: CleCopy =
      suiteDeCarte === 'attente'
        ? 'scene.garde.reseau'
        : suiteDeCarte === 'refus'
          ? 'scene.garde.refus'
          : manque >= 0
            ? 'scene.garde.manque'
            : 'scene.garde.envoi';
    return (
      <>
        <p className="fx-scene-etat" role="status">
          {typographier(COPY[dit])}
        </p>
        {manque >= 0 ? (
          <button type="button" className="fx-scene-principal" onClick={() => aller(manque)}>
            {COPY['scene.garde.reprendre']}
          </button>
        ) : null}
      </>
    );
  };

  const rendre = (m: Moment, i: number): ReactNode => {
    const la = i === n;
    const v = vueDe(m, la ? k : 0);
    const g = v.geste;
    const titre = `${base}-titre-${i}`;
    const fait = g?.type === 'scene' || estFait(v, reponses, franchie);
    const aMontrer = g?.type === 'nombre' && g.vrai !== null && !fait;
    const passe = lit === v.id && !fait;
    // His hand has nothing to work on yet, and the server will ask for what it leaves.
    const absente =
      pris && la && !franchie && g?.type === 'scene' && arrivee !== 'la' && !estFait(v, reponses, franchie); // prettier-ignore
    const pret = !absente && retenu !== v.id && tenu !== v.id && (fait || aMontrer || passe);
    /** Nothing comes after this one in the card: what it offers is the next card, once its own gesture is made. */
    const bout = i === dernier && !aMontrer && pasVoisin(m, k, 1, reponses) === null;
    const motSuivante = suivante ? COPY[suivante.fin ? 'carte.fin' : 'carte.suivante'] : '';
    const revoir = revoirs[i];
    // Crossed by the hand, the answer that holds opens the sheet of the last moment, and of the gesture it answers.
    const tient = porte >= 0 && corrige != null && (i === porte || (pris && i === dernier));
    const plus = cours[i] != null || revoir !== undefined || tient;
    // His answer stored, what stands under it is first the corrected one: the button says so.
    const laReponse =
      tient ||
      (g?.type === 'ecrire' &&
        m.cours.some((x) => {
          const y = noeuds[x];
          return y?.nature === 'bloc' && y.bloc.type === 'corrige';
        }));
    // The words of a number to come are those of its reveal ; once shown, he simply goes on.
    const sien = g?.type === 'nombre' && g.vrai && !aMontrer ? '' : v.suite;
    const mot = passe
      ? COPY['scene.suivant']
      : (suite?.id === v.id ? suite.texte : '') || sien || COPY['scene.continuer'];
    const actions = (
      <div className="fx-scene-actions" data-entre="">
        {la && pasVoisin(m, k, -1, reponses) !== null ? (
          <button
            type="button"
            className="fx-scene-avant"
            aria-label={COPY['scene.pas.revenir']}
            onClick={reculer}
          >
            <Avant />
          </button>
        ) : null}
        {bout && enFin && pret ? etatDeLaCarte() : null}
        {/* Said once the card is done: before, the network may still be away, and he has nothing to do. */}
        {la && bout && franchie && enAttente && (phraseIci || !enAttente.ici) ? (
          <p className="fx-scene-attente" role="status">
            <span>{typographier(COPY['scene.phrase.attente'])}</span>
            {phraseIci ? (
              <button type="button" onClick={reprendreLaPhrase}>
                {COPY['scene.phrase.reprendre']}
              </button>
            ) : (
              <a href={enAttente.adresse}>{COPY['scene.phrase.y-revenir']}</a>
            )}
          </p>
        ) : null}
        {absente && arrivee === 'manque' ? (
          <>
            <p className="fx-scene-etat" role="status">
              {typographier(COPY['scene.absente'])}
            </p>
            <button
              type="button"
              className="fx-scene-principal"
              onClick={() => window.location.reload()}
            >
              {COPY['carte.question.recharger']}
            </button>
          </>
        ) : bout && suivante && franchie && pret ? (
          <a className="fx-scene-principal" href={suivante.href} onClick={() => garder(m)}>
            {motSuivante}
          </a>
        ) : bout && suivante && pris && !pret && (franchie || porte >= 0) ? (
          <button type="button" className="fx-scene-principal" disabled>
            {motSuivante}
          </button>
        ) : bout || (g?.type === 'ecrire' && !franchie) ? null : (
          <button
            type="button"
            className="fx-scene-principal"
            disabled={!pris || !pret}
            onClick={avancer}
          >
            {typographier(mot)}
          </button>
        )}
        {plus ? (
          <button
            type="button"
            className="fx-scene-plus"
            data-ouvre="cours"
            data-tient={laReponse ? '' : undefined}
            disabled={!pris}
            aria-expanded={la && feuille === 'cours'}
            onClick={() => setFeuille('cours')}
          >
            {COPY[laReponse ? 'carte.bloc.corrige' : 'scene.loin']}
          </button>
        ) : null}
      </div>
    );
    return (
      <section
        key={m.id}
        className="fx-scene-moment"
        data-la={la ? '' : undefined}
        data-geste={g?.type}
        data-mots={termesDe(m).join(' ') || undefined}
        aria-labelledby={titre}
      >
        <div key={pris ? v.id : m.id} className="fx-scene-dits" inert={la && ouvert}>
          {pris || m.pas.length === 0
            ? mots(v, titre, i === 0, la, actions)
            : m.pas.map((p, j) => (
                <div key={p.id} className="fx-scene-pas">
                  {mots(p, j === 0 ? titre : `${titre}-${j}`, i === 0 && j === 0, la)}
                </div>
              ))}
          {pris || m.pas.length === 0 ? null : actions}
        </div>
        {i === porte ? feuilleDe('phrase', COPY['scene.phrase.ajouter'], la, question) : null}
        {plus
          ? feuilleDe(
              'cours',
              COPY['scene.loin'],
              la,
              <>
                {tient ? corrige : null}
                {la ? nommes(motsNeufs(texteDe(m.cours), i)) : null}
                {cours[i]}
                {revoir ? (
                  <a className="fx-carte-bouton fx-scene-revoir" href={revoir.href}>
                    {COPY['scene.revoir'].replace('{temps}', revoir.temps)}
                  </a>
                ) : null}
              </>,
            )
          : null}
      </section>
    );
  };

  const ici = n > 0 ? COPY['scene.ou'].replace('{n}', String(n)).replace('{total}', String(dernier)) : ''; // prettier-ignore
  const note = pris ? origineDe(vueDe(moments[n]!, k)) : '';
  // The first image and the last one are seen with the module beside them ; his first gesture puts it away.
  const enPlace = pris && leModule !== undefined && (n === 0 || n === dernier);
  return (
    <article
      ref={racine}
      className="fx-scene"
      data-module={enPlace ? '' : undefined}
      data-carte={numero}
      data-franchie={franchie ? '' : undefined}
      data-prise={pris ? '' : undefined}
      data-vivante={pris ? '' : undefined}
      data-loin={ouvert ? '' : undefined}
      style={{ viewTransitionName: `fx-carte-${numero}` }}
      suppressHydrationWarning
      // Touched anywhere else, the meaning of a word goes away.
      onPointerDownCapture={(e) => {
        if (terme && !(e.target as Element).closest('.fx-scene-terme')) setTerme(null);
      }}
      // A held Enter repeats the click of a button: one press, one gesture.
      onKeyDown={(e) => {
        if (e.repeat && e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement))
          e.preventDefault();
      }}
    >
      {pris ? null : <script dangerouslySetInnerHTML={{ __html: PRISE }} />}
      <div ref={halo} className="fx-scene-halo" aria-hidden="true" />
      <div ref={fond} className="fx-scene-toile" aria-hidden="true" />
      <svg ref={svg} className="fx-scene-dessin" role="img" aria-label={scene.image} />
      <div ref={voile} className="fx-scene-voile" aria-hidden="true" />
      <div ref={cadre} className="fx-scene-cadre" aria-hidden="true" />
      <header ref={fil} className="fx-scene-fil" inert={ouvert}>
        <Link className="fx-scene-sortir" href="/formation" aria-label={COPY['scene.quitter']}>
          <Croix />
        </Link>
        <div className="fx-scene-segs" data-depart={n === 0 ? '' : undefined}>
          {moments
            .slice(1)
            .map((m, i) =>
              i < n ? (
                <button
                  key={m.id}
                  type="button"
                  aria-label={COPY['scene.revenir'].replace('{titre}', nomDe(moments[i]!))}
                  onClick={() => aller(i)}
                />
              ) : (
                <span key={m.id} />
              ),
            )}
        </div>
        {leModule && pris && n > 0 ? (
          <button
            type="button"
            className="fx-scene-ou"
            aria-expanded={liste}
            aria-label={`${ici}. ${COPY['scene.module.voir']}`}
            onClick={appeler}
          >
            {ici}
          </button>
        ) : (
          <span className="fx-scene-ou">{ici}</span>
        )}
      </header>
      {leModule && pris ? (
        <>
          <nav
            ref={rail}
            className="fx-scene-module"
            aria-label={`${leModule.position}, ${leModule.nom}`}
            data-pose={enPlace ? '' : undefined}
            data-ouvert={liste ? '' : undefined}
            inert={ouvert}
            tabIndex={-1}
            onFocus={() => setListe(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setListe(false);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') setListe(false);
            }}
          >
            <p>{leModule.position}</p>
            <p>{leModule.nom}</p>
            <button
              type="button"
              className="fx-scene-loin-fermer fx-scene-module-fermer"
              aria-label={COPY['scene.loin.fermer']}
              onClick={ranger}
            >
              <Croix />
            </button>
            <ul>
              {leModule.etapes.map((x) => {
                const dedans = (
                  <span>
                    {typographier(x.titre)}
                    {x.etat === 'faite' ? (
                      <span className="fx-scene-hors">, {COPY['etape.faite']}</span>
                    ) : null}
                  </span>
                );
                return (
                  <li key={x.cle} data-type={x.type} data-etat={x.etat}>
                    {x.href && x.etat !== 'ici' ? (
                      <a href={x.href}>{dedans}</a>
                    ) : (
                      <div aria-current={x.etat === 'ici' ? 'step' : undefined}>{dedans}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="fx-scene-ombre" aria-hidden="true" onClick={ranger} />
          <div
            className="fx-scene-bord"
            aria-hidden="true"
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setListe(true);
            }}
            onPointerDown={(e) => {
              depart.current = e.clientX;
            }}
            onPointerMove={(e) => {
              if (depart.current === null || e.clientX - depart.current < GLISSE) return;
              depart.current = null;
              setListe(true);
            }}
            onPointerUp={() => {
              depart.current = null;
            }}
          />
        </>
      ) : null}
      {note ? (
        <p className="fx-scene-source fx-scene-note">
          <Mots texte={note} />
        </p>
      ) : null}
      <div
        className="fx-scene-mots"
        ref={(e) => {
          corps.current = e;
          marquer(e);
          if (corpsRef) corpsRef.current = e;
        }}
      >
        {moments.map(rendre)}
      </div>
      {/* After the words, for the keyboard as for a voice: the title is read first, then what the hand touches. */}
      <div ref={sur} className="fx-scene-surface" inert={ouvert} />
      {terme ? (
        <div
          ref={definition}
          className="fx-scene-terme"
          role="dialog"
          aria-label={terme}
          tabIndex={-1}
        >
          <p>
            <strong>{terme}</strong>
            <span>{typographier(COPY[DEFINITIONS[terme]])}</span>
          </p>
          <button
            type="button"
            className="fx-scene-loin-fermer"
            aria-label={COPY['scene.loin.fermer']}
            onClick={() => setTerme(null)}
          >
            <Croix />
          </button>
        </div>
      ) : null}
    </article>
  );
}

/** He arrives on a moment, or on a step: the stage takes its state, the number he left where it stood. */
function entrer(a: Acteur, m: Moment, k: number, r: Reponses, avant: string | null): void {
  const v = vueDe(m, k);
  const g = v.geste;
  const sien = r[v.id];
  const revele = g?.type === 'nombre' && g.vrai !== null && r[VU(v.id)] === 1 ? g.vrai : null;
  // Back on a judged choice he has already found, the stage shows it found ; on a number already met, the true one.
  a.etat(m.id, {
    entree: true,
    avant,
    ...pasDe(m, k),
    juste: g?.type === 'choix' && !g.libre && estFait(v, r, true),
    ...(revele && typeof sien === 'number' ? { valeur: sien, vrai: revele.valeur } : {}),
  });
  if (g?.type === 'nombre' && !revele)
    a.valeur?.(m.id, typeof sien === 'number' ? sien : g.depart, m.pas[k]?.id);
}
