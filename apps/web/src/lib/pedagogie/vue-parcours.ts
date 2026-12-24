import { COPY, type CleCopy } from './copy';
import type { OuEnEst } from './faits';
import type { Noeud } from './lecon/schema';
import {
  ORDRE,
  PUBLICATION,
  chainePubliee,
  moduleParcours,
  numeroAffiche,
  type ModuleId,
  type ModuleParcours,
  type Publication,
  type TypeEtape,
} from './parcours';
import { lireScene } from './scene';
import {
  ARRONDI_DUREE_SEC,
  LECTURE_MOTS_PAR_MINUTE,
  SEC_PAR_QUESTION_A_CHOIX,
  SEC_PAR_REPONSE_ECRITE,
} from './seuils';

/**
 * What the formation home draws, PURE: computed from `parcours.ts` and the one
 * reader `ouEnEst`, never stored, never invented. A length is drawn only from a served duration:
 * a module without a served video (the third, a product decision) or to come has none. A length is a
 * label, never a bar (readers read the bar of relative length as a
 * progress) ; the progress is the count of the steps, one cell per step.
 */

/** Where a module stands for the member: done, his, later in the chain, or not in the chain yet. */
export type EtatStation = 'fait' | 'courant' | 'plus-tard' | 'a-venir';

/**
 * The steps of a module for the member: their number, those done, and whether one is open. Read from
 * `etapesDuModule`, so a count never says more than the steps drawn: all done for a module passed ; on his module,
 * the steps before the open one done and the open one counted open ; none done further on ; none at all to come.
 */
export type EtapesStation = {
  readonly total: number;
  readonly faites: number;
  readonly ouverte: boolean;
};

export type Station = {
  readonly id: ModuleId;
  readonly numero: number;
  readonly nom: string;
  readonly etat: EtatStation;
  /** Seconds of the principal videos; null without a served video. */
  readonly dureeSec: number | null;
  /** The line under the name: its duration, the written course alone, or "À venir". */
  readonly meta: string;
  readonly etapes: EtapesStation;
  /** One line written from the module's real objectives (`module.<id>.promesse`), null for a module to come. */
  readonly promesse: string | null;
};

export type EtatEtape = 'faite' | 'ouverte' | 'fermee';

export type EtapeVue = {
  readonly type: TypeEtape;
  readonly libelle: string;
  readonly etat: EtatEtape;
  /** "Cette étape s'ouvre quand ..." for a closed step, null otherwise. */
  readonly ouvreQuand: string | null;
  /** The module's duration on its video step, null on every other step. */
  readonly duree: string | null;
  /**
   * Where the step leads, when it has a screen and is not closed: the card step of the member's module, to the
   * card he is on (open) or to the first card, to read again (done). Absent everywhere else: no dead link.
   */
  readonly href?: string;
};

type Ou = Pick<OuEnEst, 'entreeVue' | 'module' | 'etape'> & {
  /** The card he is on, as `ouEnEst` computes it from the served cards (null without them). */
  readonly carte?: string | null;
  /** His module waits for his return on his sentence: its first step stays closed. */
  readonly seance?: boolean;
};

/** The address of one card's screen, `/formation/<module>/<carte>`: built here only, never copied by hand. */
export function adresseCarte(module: ModuleId, carte: string): string {
  return `/formation/${module}/${carte}`;
}

/** One line of the list a card in scene opens beside its image. */
export type LigneDuModule = {
  readonly cle: string;
  readonly type: 'video' | 'carte' | 'epreuve';
  readonly titre: string;
  readonly etat: 'faite' | 'ici' | 'a-venir';
  /** Where it leads ; null for the card on screen and for what is not open yet: no dead link. */
  readonly href: string | null;
};
export type ModuleDeLaCarte = {
  /** « Module 1 sur 7 ». */
  readonly position: string;
  readonly nom: string;
  readonly etapes: readonly LigneDuModule[];
};

/**
 * The module as a card in scene shows it: its number, its name, its video, its cards in their order, its test. A card is
 * open when it is done, and the first one that is not (the page sends any other back to it) ; the test, when its step is.
 */
export function moduleDeLaCarte(
  id: ModuleId,
  cartes: readonly { readonly cle: string; readonly faite: boolean }[],
  ici: string,
  epreuve: { readonly ouverte: boolean; readonly faite: boolean },
  p: Publication = PUBLICATION,
): ModuleDeLaCarte {
  const m = moduleParcours(id);
  const video = principales(m)[0];
  const premiere = cartes.findIndex((c) => !c.faite);
  const titreDe = (cle: string) => COPY[`carte.titre.${cle}` as CleCopy] ?? cle;
  return {
    position: COPY['module.position']
      .replace('{n}', String(numeroAffiche(id)))
      .replace('{t}', String(ORDRE.length)),
    nom: COPY[`module.${id}.nom` as CleCopy],
    etapes: [
      // His cards open once the video is seen: on any of them, it is behind him.
      ...(video
        ? [
            {
              cle: 'video',
              type: 'video' as const,
              titre: COPY['etape.type.video'],
              etat: 'faite' as const,
              href: lienVideo(id, { videoId: video.vimeoId, debutMs: 0 }, p),
            },
          ]
        : []),
      ...cartes.map((c, i): LigneDuModule => {
        const la = c.cle === ici;
        const ouverte = c.faite || i === premiere;
        return {
          cle: c.cle,
          type: 'carte',
          titre: titreDe(c.cle),
          etat: la ? 'ici' : c.faite ? 'faite' : 'a-venir',
          href: !la && ouverte ? adresseCarte(id, c.cle) : null,
        };
      }),
      ...(m.etapes.some((e) => e.type === 'test-de-notion')
        ? [
            {
              cle: 'epreuve',
              type: 'epreuve' as const,
              titre: COPY['scene.module.epreuve'],
              etat: epreuve.faite ? ('faite' as const) : ('a-venir' as const),
              href: epreuve.ouverte ? adresseEpreuve(id) : null,
            },
          ]
        : []),
    ],
  };
}

/** L4C-5 and L4C-6: the end of a module, its notion test then its mirror (a static segment, before `[module]`). */
export function adresseFin(module: ModuleId): string {
  return `/formation/fin/${module}`;
}

/** The exam of a module: its test, then a real morning. A module without one is sent back to `adresseFin` by the page. */
export function adresseEpreuve(module: ModuleId): string {
  return `/formation/epreuve/${module}`;
}

/** A principal video of the module by its Vimeo id: its length, and the number of its key. */
export type VideoDuModule = {
  readonly vimeoId: string;
  /**
   * The number written on it in parcours.ts, the one of its key (`cleVideo`), never its rank: carried from the
   * video itself, so no page looks a video up again to name it.
   */
  readonly cle: number;
  readonly duree: string;
  readonly dureeSec: number;
};

/** The principal video `vimeoId` of the module ; null for a satellite, an archive or an id it does not hold. */
export function videoDuModule(id: ModuleId, vimeoId: string): VideoDuModule | null {
  return videoDeRole(id, vimeoId, 'principale');
}

/**
 * The replay of a meeting joined to the module (a satellite). The passage of a card leads to it
 * (`liensReplay`), but its door is the card step of its module: from the first card, its address opens it whole (a
 * product
 * decision: the meetings are joined to the module). Never a step, never a trace: the video page serves it
 * unfollowed.
 */
export function replayDuModule(id: ModuleId, vimeoId: string): VideoDuModule | null {
  return videoDeRole(id, vimeoId, 'satellite');
}

function videoDeRole(
  id: ModuleId,
  vimeoId: string,
  role: 'principale' | 'satellite',
): VideoDuModule | null {
  const v = moduleParcours(id).videos.find((x) => x.role === role && x.vimeoId === vimeoId);
  return v
    ? { vimeoId: v.vimeoId, cle: v.cle, duree: dureeAffichee(v.dureeSec), dureeSec: v.dureeSec }
    : null;
}

/**
 * Where « À revoir dans la vidéo, à 12:38. » leads, `/formation/video/<module>?v=<vimeoId>&a=<seconds>`,
 * built here only. The second is the anchor's, rounded down as its minute is written (`minutage`): the video starts
 * where the line says, never a second later. Null, and the line stays text: no anchor, a module not published, a video
 * the module does not play (a satellite, an archive, an id it does not hold), or a start past its end.
 */
export function lienVideo(
  id: ModuleId,
  ancre: { readonly videoId: string; readonly debutMs: number } | null,
  p: Publication = PUBLICATION,
): string | null {
  if (!ancre || !p.has(id)) return null;
  const v = videoDuModule(id, ancre.videoId);
  if (!v || !Number.isFinite(ancre.debutMs) || ancre.debutMs < 0) return null;
  const a = Math.floor(ancre.debutMs / 1000);
  if (a > v.dureeSec) return null;
  return `/formation/video/${id}?v=${encodeURIComponent(v.vimeoId)}&a=${a}`;
}

/** `mm:ss` or `h:mm:ss`, as a card writes the start of a passage. */
const DEBUT = /^(?:\d{1,2}:)?\d{1,2}:\d{2}$/;

/**
 * Where each passage to see again of a card leads (`::: lien-replay video=... debut=...`), by the rank
 * of its block among the nodes: the video page at the second the block starts at. Absent, and the block stays text: a
 * module not published, a video that is neither the module's nor a replay joined to it, no start, or one past the end.
 */
export function liensReplay(
  id: ModuleId,
  noeuds: readonly Noeud[],
  p: Publication = PUBLICATION,
): Readonly<Record<number, string>> {
  const liens: Record<number, string> = {};
  if (!p.has(id)) return liens;
  for (const [i, n] of noeuds.entries()) {
    if (n.nature !== 'bloc' || n.bloc.type !== 'lien-replay') continue;
    const { video = '', debut = '' } = n.bloc.attributs;
    const v = videoDuModule(id, video) ?? replayDuModule(id, video);
    if (!v || !DEBUT.test(debut)) continue;
    const a = debut.split(':').reduce((total, part) => total * 60 + Number(part), 0);
    if (a <= v.dureeSec)
      liens[i] = `/formation/video/${id}?v=${encodeURIComponent(v.vimeoId)}&a=${a}`;
  }
  return liens;
}

/**
 * Where the video says each moment of a card in scene, by the rank of the moment: the first minute its written course
 * cites in the card's own video. Absent: a moment whose course cites none, or a minute the module does not play.
 */
export function liensMoments(
  id: ModuleId,
  noeuds: readonly Noeud[],
  videoId: string | null,
  p: Publication = PUBLICATION,
): Readonly<Record<number, { readonly href: string; readonly temps: string }>> {
  const liens: Record<number, { href: string; temps: string }> = {};
  if (videoId === null) return liens;
  for (const [i, m] of (lireScene(noeuds).scene?.moments ?? []).entries()) {
    const minutes = m.cours.flatMap((k) => {
      const n = noeuds[k]!;
      const texte = n.nature === 'texte' ? n.texte : n.bloc.texte;
      return [...texte.matchAll(/\[(\d{6,12}) ((?:\d{1,2}:)?\d{1,2}:\d{2})\]/g)]
        .filter((x) => x[1] === videoId)
        .map((x) => x[2]!.split(':').reduce((total, part) => total * 60 + Number(part), 0));
    });
    if (minutes.length === 0) continue;
    const a = Math.min(...minutes);
    const href = lienVideo(id, { videoId, debutMs: a * 1000 }, p);
    if (href)
      liens[i] = { href, temps: `${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}` };
  }
  return liens;
}

/**
 * The door of the gestures of an exercise (`app/(pedagogie)/formation/geste/route.ts`). One constant for the
 * screen that posts and for the test that finds the route's file from it (three literals, so a route moved
 * with its own test left the screen posting to nothing, every test green).
 */
export const ADRESSE_GESTE = '/formation/geste';

/** Rounded minutes ; from 59 min 30 s on, "1 h 07". Never "0 min" (a served video lasts). */
export function dureeAffichee(secondes: number): string {
  if (!Number.isFinite(secondes) || secondes <= 0) throw new Error(`duree invalide : ${secondes}`);
  const minutes = Math.max(1, Math.round(secondes / 60));
  if (minutes < 60) return COPY['duree.minutes'].replace('{m}', () => String(minutes));
  const mm = String(minutes % 60).padStart(2, '0');
  return COPY['duree.heures']
    .replace('{h}', () => String(Math.floor(minutes / 60)))
    .replace('{mm}', () => mm);
}

/** What the estimated length counts besides the videos (controle.ts `mesureDuCours`, the two banks). */
export type MesureDuModule = {
  readonly mots: number;
  readonly questionsAChoix: number;
  readonly questionsLibres: number;
};

/**
 * The estimated length of a module in seconds: its principal videos (never a satellite nor an archive),
 * its words at LECTURE_MOTS_PAR_MINUTE, SEC_PAR_QUESTION_A_CHOIX per question with choices, SEC_PAR_REPONSE_ECRITE per
 * written answer, rounded UP to ARRONDI_DUREE_SEC. Null on a count that is not a whole number of zero or more, or when
 * nothing is counted.
 */
export function dureeEstimeeSec(m: ModuleParcours, mesure: MesureDuModule): number | null {
  const comptes = [mesure.mots, mesure.questionsAChoix, mesure.questionsLibres];
  if (!comptes.every((n) => Number.isInteger(n) && n >= 0)) return null;
  const brut =
    (dureePrincipale(m) ?? 0) +
    (mesure.mots * 60) / LECTURE_MOTS_PAR_MINUTE +
    mesure.questionsAChoix * SEC_PAR_QUESTION_A_CHOIX +
    mesure.questionsLibres * SEC_PAR_REPONSE_ECRITE;
  return brut > 0 ? Math.ceil(brut / ARRONDI_DUREE_SEC) * ARRONDI_DUREE_SEC : null;
}

/** « Environ 1 h 25 en tout : la vidéo, la lecture et les questions. », the length by `dureeAffichee` ; null, no line. */
export function ligneDureeEstimee(m: ModuleParcours, mesure: MesureDuModule): string | null {
  const s = dureeEstimeeSec(m, mesure);
  return s === null
    ? null
    : COPY['module.duree-estimee'].replace('{duree}', () => dureeAffichee(s));
}

function principales(m: ModuleParcours) {
  return m.videos.filter((v) => v.role === 'principale');
}

function dureePrincipale(m: ModuleParcours): number | null {
  const s = principales(m).reduce((t, v) => t + v.dureeSec, 0);
  return s > 0 ? s : null;
}

/** "19 min" ; with two principal videos (the fifth module), "59 min, 2 vidéos": never one video implied. */
function dureeDesVideos(m: ModuleParcours, secondes: number): string {
  const n = principales(m).length;
  const d = dureeAffichee(secondes);
  return n > 1
    ? COPY['rail.duree-videos'].replace('{duree}', () => d).replace('{n}', () => String(n))
    : d;
}

/** The module the member is on: the first one before « Commencer », else the one `ouEnEst` names. */
function courant(ou: Ou): ModuleId | null {
  return ou.entreeVue ? ou.module : ORDRE.map(moduleParcours).find((m) => m.etat === 'ouvert')!.id;
}

function etatStation(m: ModuleParcours, ou: Ou, p: Publication): EtatStation {
  // A module not published is to come, as 6 and 7, whatever the reader
  // says ; so the null module `ouEnEst` names after the last published one means « every PUBLISHED module done ».
  if (m.etat === 'a-venir' || !p.has(m.id)) return 'a-venir';
  const ici = courant(ou);
  if (ici === null) return 'fait';
  if (m.id === ici) return 'courant';
  return ORDRE.indexOf(m.id) < ORDRE.indexOf(ici) ? 'fait' : 'plus-tard';
}

/** The seven stations of the path, in its one order (`ORDRE`). */
export function stationsDuParcours(ou: Ou, p: Publication = PUBLICATION): readonly Station[] {
  return ORDRE.map(moduleParcours).map((m) => {
    const etat = etatStation(m, ou, p);
    const dureeSec = etat === 'a-venir' ? null : dureePrincipale(m);
    const meta =
      etat === 'a-venir'
        ? COPY['etat-ecran.module-a-venir.titre']
        : dureeSec === null
          ? COPY['rail.sans-video']
          : dureeDesVideos(m, dureeSec);
    const etapes = etapesDuModule(m.id, ou, [], p);
    return {
      id: m.id,
      numero: numeroAffiche(m.id),
      nom: COPY[`module.${m.id}.nom` as CleCopy],
      etat,
      dureeSec,
      meta,
      etapes: {
        total: etapes.length,
        faites: etapes.filter((e) => e.etat === 'faite').length,
        ouverte: etapes.some((e) => e.etat === 'ouverte'),
      },
      promesse: etat === 'a-venir' ? null : COPY[`module.${m.id}.promesse` as CleCopy],
    };
  });
}

export type ResumeParcours = {
  /** Modules passed (their station done). */
  readonly franchis: number;
  /** Every module of the path, the ones to come included. */
  readonly total: number;
  /** The published modules: « 1 module disponible sur 7 ». */
  readonly ouverts: number;
  /** The principal videos served, all modules together, as `dureeAffichee` writes it. */
  readonly duree: string;
};

/** The line under the title of the path: « 1 module disponible sur 7 · 19 min de vidéo ». */
export function resumeParcours(ou: Ou, p: Publication = PUBLICATION): ResumeParcours {
  const stations = stationsDuParcours(ou, p);
  return {
    franchis: stations.filter((s) => s.etat === 'fait').length,
    total: stations.length,
    ouverts: chainePubliee(p).length,
    // The published modules only: never the length of seven modules for the first one.
    duree: dureeAffichee(chainePubliee(p).reduce((t, m) => t + (dureePrincipale(m) ?? 0), 0)),
  };
}

/** The module after this one in `ORDRE`, null after the last. */
export function moduleSuivant(id: ModuleId): ModuleId | null {
  const i = ORDRE.indexOf(id);
  if (i < 0) throw new Error(`module absent de ORDRE : ${id}`);
  return ORDRE[i + 1] ?? null;
}

/**
 * The module after this one when it is published, null otherwise: the end of a module never
 * leads to a module to come. `moduleSuivant` stays structural for the module page (« Module 2 · À venir »).
 */
export function moduleSuivantPublie(id: ModuleId, p: Publication = PUBLICATION): ModuleId | null {
  const suivant = moduleSuivant(id);
  return suivant !== null && p.has(suivant) ? suivant : null;
}

export type VideoVue = {
  readonly vimeoId: string;
  /** The number of its key (`cleVideo`), carried from parcours.ts: the poster never looks it up by its id. */
  readonly cle: number;
  readonly duree: string;
  /** The line above the poster, read from the copy by the key of parcours.ts ; absent for every other video. */
  readonly avant?: string;
};

/** What the poster of a module plays: its principal videos, in their order (never a satellite, never an archive). */
export function videosPrincipales(id: ModuleId): readonly VideoVue[] {
  return principales(moduleParcours(id)).map((v) => ({
    vimeoId: v.vimeoId,
    cle: v.cle,
    duree: dureeAffichee(v.dureeSec),
    ...(v.avant === undefined ? {} : { avant: COPY[v.avant] }),
  }));
}

export type Methode = {
  readonly etapes: readonly { readonly type: TypeEtape; readonly libelle: string }[];
  /** Numbers of the modules whose chain adds a report (the decision modules). */
  readonly avecCompteRendu: readonly number[];
};

/**
 * « Chaque module, le même chemin »: the steps every module with a served video shares, in their order (it is
 * `PROCEDURAL` of parcours.ts, read from the modules rather than declared twice), and the modules that add a
 * report (`DECISIONNEL`).
 */
export function methodeDuParcours(p: Publication = PUBLICATION): Methode {
  const chaine = chainePubliee(p);
  const avecVideo = chaine.filter((m) => dureePrincipale(m) !== null);
  const premier = avecVideo[0]!;
  const communes = premier.etapes
    .map((e) => e.type)
    .filter((t) => avecVideo.every((m) => m.etapes.some((e) => e.type === t)));
  return {
    etapes: communes.map((type) => ({ type, libelle: libelleEtape(type, premier) })),
    avecCompteRendu: chaine
      .filter((m) => m.etapes.some((e) => e.type === 'compte-rendu'))
      .map((m) => numeroAffiche(m.id)),
  };
}

function libelleEtape(type: TypeEtape, m: ModuleParcours): string {
  if (type === 'test-de-notion') return COPY['test.libelle'];
  if (type === 'video' && principales(m).length > 1) return COPY['etape.type.videos'];
  return COPY[`etape.type.${type}` as CleCopy];
}

/**
 * The steps of one module with their state. On the member's module: before his step, done ; his step,
 * open ; after it, closed with what opens them (the chain opens a step by the proof of the one before).
 * A module already passed: all done ; a module further on: all closed. With `noms`, the served cards of HIS module in
 * their order, its card step leads to a card: open, to `ou.carte`, the first card not crossed that `ouEnEst`
 * computed from the same cards ; done, to the first card. Closed, without cards, or on another module: no address.
 */
export function etapesDuModule(
  id: ModuleId,
  ou: Ou,
  noms: readonly string[] = [],
  p: Publication = PUBLICATION,
): readonly EtapeVue[] {
  // A module not published has no step for the member.
  if (!p.has(id)) return [];
  const m = moduleParcours(id);
  const station = etatStation(m, ou, p);
  // Before « Commencer » no step is his yet, whatever step the reader already names (on an empty journal
  // `ouEnEst` names the first module and its video, `entreeVue` false): every step stays closed.
  const ici =
    station === 'courant' && ou.entreeVue && ou.etape
      ? m.etapes.findIndex((e) => e.type === ou.etape)
      : -1;
  const duree = dureePrincipale(m);
  return m.etapes.map((e, i) => {
    const etat: EtatEtape =
      station === 'fait'
        ? 'faite'
        : station === 'plus-tard' || station === 'a-venir'
          ? 'fermee'
          : i < ici
            ? 'faite'
            : // Before « Commencer » every step is closed, as the server holds them (`etapeFermeeDans`) ;
              // while his return on his sentence is due, the first one too (`seanceOuverte`).
              i === ici || (ici < 0 && i === 0 && ou.entreeVue && !ou.seance)
              ? 'ouverte'
              : 'fermee';
    // The first step of a module that waits for his return opens by that return, not by the module before.
    const preuve = i === 0 && station === 'courant' && ou.seance ? 'seance' : e.ouvrePar;
    // Open: the card he is on ; every card passed and the step not proved yet: the first one.
    const carte =
      e.type !== 'carte' || station !== 'courant' || noms.length === 0
        ? null
        : etat === 'ouverte'
          ? (ou.carte ?? noms[0]!)
          : etat === 'faite'
            ? noms[0]!
            : null;
    return {
      type: e.type,
      libelle: libelleEtape(e.type, m),
      etat,
      ouvreQuand:
        etat === 'fermee'
          ? COPY['etape.fermee'].replace('{preuve}', () => COPY[`preuve.${preuve}` as CleCopy])
          : null,
      duree: e.type === 'video' && duree !== null ? dureeDesVideos(m, duree) : null,
      ...(carte ? { href: adresseCarte(id, carte) } : {}),
    };
  });
}

/**
 * The desktop template of the module follows the step open (a template that followed a form in the
 * action panel jumped under the hand at each gesture), which
 * the server writes on `.fx-module`. Heavy (`lourd`): the open step is done in the action panel (the video, from its
 * arrival to its validation ; the self-assessment ; the free question), or his return is due. Light (`leger`): it lives
 * on another page (the written course, the test ; the report, which has no screen in the panel), or none is open.
 * The self-assessment and the free question are heavy only when their screen is really
 * served in the panel, which the page says by the address of their line (no objective, no question: light).
 */
export function panneauDuModule(
  etapes: readonly Pick<EtapeVue, 'type' | 'etat' | 'href'>[],
  seanceDue: boolean,
): 'lourd' | 'leger' {
  if (seanceDue) return 'lourd';
  const ouverte = etapes.find((e) => e.etat === 'ouverte');
  if (ouverte?.type === 'video') return 'lourd';
  const dansLePanneau = ouverte?.type === 'auto-evaluation' || ouverte?.type === 'question-libre';
  return dansLePanneau && ouverte?.href ? 'lourd' : 'leger';
}
