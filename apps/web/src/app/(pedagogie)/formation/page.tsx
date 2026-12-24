import { AvantTest } from '@/components/pedagogie/avant-test';
import { avantTestAPoser, type AvantTestAPoser } from '@/lib/pedagogie/avant-test';
import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  BoutonRegarder,
  LecteurDuModule,
  LienDeLEtape,
  LigneAvantVideo,
  MinuteGardee,
  ModuleAuGabarit,
  type VideoAffiche,
} from '@/components/pedagogie/affiche-video';
import { BlocARevoir } from '@/components/pedagogie/bloc-a-revoir';
import { EcranRetenu } from '@/components/pedagogie/ecran-retenu';
import { EntreeCommencer } from '@/components/pedagogie/entree-commencer';
import { RappelDeLEpreuve } from '@/components/pedagogie/epreuve-qui-revient';
import { Feuille, OuvreFeuille } from '@/components/pedagogie/feuille';
import { DoigtSurLaLigne, LigneEnScene, MotsDuPoint } from '@/components/pedagogie/ligne-en-scene';
import { NiveauEntree } from '@/components/pedagogie/maitrises-ecran';
import { MethodeVue } from '@/components/pedagogie/methode-vue';
import { QuestionAvant, RetourDeSeanceRetenu } from '@/components/pedagogie/ouverture-module';
import {
  EtapesDuModuleVue,
  ParcoursVue,
  ProgressionModule,
} from '@/components/pedagogie/parcours-vue';
import { PhraseEnAttente } from '@/components/pedagogie/phrase-en-attente';
import { PorteVideo, type QuestionDeLaPorte } from '@/components/pedagogie/porte-video';
import { BrouillonsDuMembre } from '@/components/pedagogie/brouillon-onglet';
import { QuestionApres } from '@/components/pedagogie/question-apres';
import { AutoEvaluationEtape } from '@/components/pedagogie/auto-evaluation';
import { PromesseVue } from '@/components/pedagogie/promesse-entree';
import { RefusAccueil } from '@/components/pedagogie/refus';
import { ReponseEliottAccueil } from '@/components/pedagogie/reponse-eliott';
import {
  ReprendsIci,
  RevisionDuRetour,
  TitreDuRetour,
} from '@/components/pedagogie/retour-absence';
import {
  FeuilleDuRisque,
  RetourALaVue,
  RisqueEnVue,
} from '@/components/pedagogie/risque-et-retour';
import { SchemaModule } from '@/components/pedagogie/schema-module';
import { TesChoix } from '@/components/pedagogie/tes-choix';
import { TitreQuiPrendLeFocus } from '@/components/pedagogie/titre-qui-prend-le-focus';
import { db } from '@/lib/db';
import { accesFormation, lireTextesLegaux } from '@/lib/pedagogie/acces-formation';
import { adresseCompteRendu } from '@/lib/pedagogie/compte-rendu';
import { questionsDeVisionnage } from '@/lib/pedagogie/banques';
import type { GesteDeLEtape } from '@/lib/pedagogie/bouton-plein';
import {
  lireChoix,
  suiviDe,
  suiviDejaChoisi,
  type Choix,
} from '@/lib/pedagogie/changer-preference';
import { COPY } from '@/lib/pedagogie/copy';
import { empreinteEnonce, nomDesBrouillons } from '@/lib/pedagogie/empreinte';
import { epreuveQuiRevient, type EpreuveQuiRevient } from '@/lib/pedagogie/epreuve/questions';
import { COPY_PRATIQUE } from '@/lib/pedagogie/pratique/copy-pratique';
import { pratiqueOuverte } from '@/lib/pedagogie/pratique/pratique';
import { CLE_ENTREE, cleEtape, cleSeance, cleVideo } from '@/lib/pedagogie/evenements';
import { faitsDepuisJournal, lireOuEnEst, ouEnEst, type OuEnEst } from '@/lib/pedagogie/faits';
import { MOMENT_SEANCE, phraseARelire } from '@/lib/pedagogie/fin-du-module';
import {
  arretsDuModule,
  arretsDuModuleFait,
  titreDeCarte,
} from '@/lib/pedagogie/ligne-du-parcours';
import { CIBLES, jetonOuRien } from '@/lib/pedagogie/jeton-affichage';
import { niveauAlerte, type NiveauAlerte } from '@/lib/pedagogie/detection';
import { lireLigneDuree } from '@/lib/pedagogie/controle-lecture';
import { cartesServies, type CarteServie } from '@/lib/pedagogie/lecons';
import { lireGains } from '@/lib/pedagogie/maitrises-lecture';
import { vueNiveau, type VueNiveau } from '@/lib/pedagogie/maitrises-vue';
import { dernierePosition } from '@/lib/pedagogie/lecture-traces';
import {
  avantDejaRange,
  objectifsPortes,
  OUVERTURE_VIDE,
  ouvertureDuModule,
  questionDuMiroir,
  type ObjectifPorte,
  type OuvertureModule,
  type QuestionAvant as QuestionDuMiroir,
} from '@/lib/pedagogie/ouverture';
import {
  chaineOuverte,
  moduleParcours,
  numeroAffiche,
  ORDRE,
  PUBLICATION,
  type ModuleId,
  type TypeEtape,
} from '@/lib/pedagogie/parcours';
import { enonceStockable } from '@/lib/pedagogie/question-libre';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { estUnRetour, retourAllume, revisionDuRetour } from '@/lib/pedagogie/retour';
import type { RevisionLue } from '@/lib/pedagogie/revisions-lecture';
import { MesureVideoSchema, type Suivi } from '@/lib/pedagogie/traces';
import { ordreAVenir, videosAVenir } from '@/lib/pedagogie/videos-a-venir';
import {
  adresseCarte,
  adresseEpreuve,
  etapesDuModule,
  panneauDuModule,
  methodeDuParcours,
  moduleSuivant,
  resumeParcours,
  stationsDuParcours,
  videosPrincipales,
  type EtapeVue,
  type Station,
} from '@/lib/pedagogie/vue-parcours';

import './maitrises/maitrises.css';

/**
 * The formation home, one line of light (ligne-en-scene.tsx): the first screen says where he is and gives one gesture ; the
 * rest is one touch away, whole. Three states: the entry (« Commencer », through « Avant de commencer » while he has made no
 * tracking choice), the module in progress (its steps along the line, the gesture and the forms of the open one), every
 * module done. In each: « Ton parcours », the same line seen from far, opened by its address ; the sheets, his choices, what
 * the module teaches and its steps in words, the method, the risk statement, whose first sentence stays on the screen.
 *
 * The one step with a screen, the written course, is a link once it is open (to the card he is on) or done (to the first
 * card, to read again), never while closed: no control is dead.
 *
 * Gate first: a closed formation does not exist for a member (`notFound()`). No metadata here: a
 * title would name the formation on the 404 a member gets (same reason as the layout).
 */
export default async function FormationPage() {
  const { userId } = await accesFormation();
  let ou: OuEnEst;
  let noms: readonly string[] = [];
  let ouverture: OuvertureModule = OUVERTURE_VIDE;
  // What the module teaches, for its sheet, at every step: from the cards already read, never a read of its own.
  let objectifs: readonly string[] = [];
  let porte: Porte | null = null;
  let autoEvaluation: readonly ObjectifPorte[] = [];
  let apres: QuestionDuMiroir | null = null;
  let seance: Seance | null = null;
  let attente: Seance | null = null;
  let revoir: string | null = null;
  let lienTextes = false;
  let reprises: ReadonlyMap<string, number> = new Map();
  let aRevoir = false;
  // He comes back to his module after an absence (retour.ts) ; off, never.
  let revient = false;
  let pratique = false;
  let duree: string | null = null;
  // A1 (« Tes choix »): his two choices, ONE read for the three states ; the block shows them, and the videos of his
  // module are measured and resumed only while he has not refused (`suivi`). A failed read fails the page by its
  // barrier, like the facts it is read with.
  let choix: Choix;
  // Article 82: whether he has ever chosen the tracking ; until he has, « Commencer » leads to
  // the screen « Avant de commencer » and « Tes choix » says the tracking was never accepted. Read with his choices.
  let suiviJamaisChoisi: boolean;
  let suivi: Suivi = 0;
  try {
    const [lu, lus, deja] = await Promise.all([
      lireOuEnEst(userId),
      lireChoix(userId),
      suiviDejaChoisi(userId),
    ]);
    choix = lus;
    suiviJamaisChoisi = !deja;
    suivi = await suiviDe(userId, choix);
    const maintenant = new Date();
    ou = ouEnEst(lu, maintenant);
    pratique = pratiqueOuverte(faitsDepuisJournal(lu.journal).actes);
    // Every published module done, the waiting screen. His return is
    // due on the module to come (`retourAttendu`) and shown only when his sentence is stored ; the first card of the
    // module done is read for the way back to it (none served, no link).
    if (ou.entreeVue && !ou.module) {
      const attendu = ou.retourAttendu ?? null;
      if (attendu) {
        const lue = await seanceLue(userId, attendu, 'seance.attente.question');
        if (lue.phrase !== null) attente = lue;
      }
      const fait = dernierPublie();
      const premiere = (await cartesDuModule(fait))[0];
      if (premiere) revoir = adresseCarte(fait, premiere.lecon.carte);
    }
    // L4B: the cards are read only when his card step is open or done, then `ouEnEst` computes the card he is on from
    // the cards served, once, on the server (the same read and the same order as the card screen). L4C-3: they are
    // read too at the opening of his module (its first step open, not done), for the opening they carry.
    const sien = ou.entreeVue ? ou.module : null;
    if (sien) {
      const etapes = etapesDuModule(sien, ou);
      const cartesOuvertes = etapes.some((e) => e.type === 'carte' && e.etat !== 'fermee');
      const aLOuverture = etapes[0]?.etat === 'ouverte';
      // Product decision: his module waits for his return on his sentence ; it is read only then, with his cards. A
      // failed read fails the page by its barrier, never a module screen whose every step is closed and no control is left.
      const [cartes, lueSeance] = await Promise.all([
        cartesOuvertes || aLOuverture ? cartesDuModule(sien) : [],
        ou.seance ? seanceLue(userId, sien) : null,
      ]);
      seance = lueSeance;
      if (cartesOuvertes) {
        noms = cartes.map((c) => c.lecon.carte);
        if (noms.length > 0) ou = ouEnEst(lu, maintenant, { module: sien, noms });
      }
      // L4C-2 and L4C-4: the screens of steps 3 and 4 while each is open, read from the same served cards (the card
      // step is then done, so they were read above): the objectives they carry (D3), the block « après ».
      const ouverteIci = (type: string) =>
        etapes.some((e) => e.type === type && e.etat === 'ouverte');
      const lecons = cartes.map((c) => c.lecon);
      if (ouverteIci('auto-evaluation')) autoEvaluation = objectifsPortes(sien, lecons);
      if (ouverteIci('question-libre')) apres = questionDuMiroir(sien, lecons, 'apres');
      objectifs = objectifsSansPanne(sien, lecons);
      // The reads below depend on none of the others: they leave together, each one only in the state that asks it.
      [ouverture, lienTextes, porte, reprises, duree] = await Promise.all([
        aLOuverture ? ouvertureLue(userId, sien, cartes) : ouverture,
        // The note's link to the formation section of the privacy page only once the legal
        // texts are open ; before (a tester), or on a failed read, the sentence stays without it, the page never fails.
        aLOuverture ? lienDesTextes() : lienTextes,
        // L4C-1: the gate of the video step while it is open, on the first principal video he has not validated.
        etapes.some((e) => e.type === 'video' && e.etat === 'ouverte')
          ? porteDuModule(userId, sien, faitsDepuisJournal(lu.journal).sousUnites)
          : porte,
        // Where he left each video of his module, one read for all of them ; none for a member not followed.
        suivi ? reprisesLues(userId, sien) : reprises,
        // The estimated length under the module's promise ; a failed read shows no line.
        dureeLue(sien, cartes),
      ]);
      // The block « À revoir » under his module, never once he stopped them. The block computes
      // the reviews due and shows nothing when none is: ONE computation per load, never the page and then the block.
      // It takes his `userId` from here, the gate: it never reads his session nor the decision again.
      aRevoir = !choix.revisionsArretees;
      revient = retourAllume() && estUnRetour(ou, faitsDepuisJournal(lu.journal));
    }
  } catch (err) {
    // 9c-G2b: Next prints an error it did not catch to its journal, which no filter of Sentry reads.
    // The read is reported by the barrier, by its name and code, and the page fails on an error
    // that carries nothing of the member.
    rapporterErreur('formation.page', err);
    throw new Error('formation.page');
  }
  const [avantTest, niveau, dueAuRetour, epreuve] = await Promise.all([
    // The before-test while his video step is open ; its read never fails the page (no block).
    ou.entreeVue && ou.module ? avantTestSansPanne(userId, ou.module, ou) : null,
    // « Ton niveau » once the formation has begun, never before ; its read never fails the page.
    ou.entreeVue ? niveauSansPanne(userId) : null,
    revient && aRevoir ? revisionSansPanne(userId) : null,
    // The exam that comes back the day after ; its read never fails the page.
    ou.entreeVue ? epreuveSansPanne(userId) : null,
  ]);
  // « J'ai dit non »: one place, right under his module or, every module done, under the head of the screen.
  const refus = ou.entreeVue ? await RefusAccueil({ userId }) : null;
  return (
    <main className="fx-page">
      {await ReponseEliottAccueil({ userId })}
      <BrouillonsDuMembre nom={nomDesBrouillons(userId)}>
        <PhraseEnAttente />
        {!ou.entreeVue ? (
          <Entree ou={ou} avant={suiviJamaisChoisi} />
        ) : ou.module ? (
          <ModuleEnCours
            ou={ou}
            moduleId={ou.module}
            noms={noms}
            objectifs={objectifs}
            ouverture={ouverture}
            lienTextes={lienTextes}
            porte={porte}
            autoEvaluation={autoEvaluation}
            apres={apres}
            seance={seance}
            reprises={reprises}
            suivi={suivi}
            aRevoir={aRevoir}
            duree={duree}
            userId={userId}
            choix={choix}
            suiviJamaisChoisi={suiviJamaisChoisi}
            niveau={niveau}
            pratique={pratique}
            avantTest={avantTest}
            refus={refus}
            revient={revient}
            dueAuRetour={dueAuRetour}
            epreuve={epreuve}
          />
        ) : (
          <Revoir
            ou={ou}
            attente={attente}
            attendu={ou.retourAttendu ?? null}
            revoir={revoir}
            choix={choix}
            suiviJamaisChoisi={suiviJamaisChoisi}
            niveau={niveau}
            pratique={pratique}
            refus={refus}
            epreuve={epreuve}
            aRevoir={!choix.revisionsArretees}
            userId={userId}
          />
        )}
      </BrouillonsDuMembre>
    </main>
  );
}

/** His level for the block « Ton niveau » ; a failed read shows no block, reported, and never fails the page. */
async function niveauSansPanne(userId: string): Promise<VueNiveau | null> {
  try {
    return vueNiveau(await lireGains(userId), new Date());
  } catch (err) {
    rapporterErreur('formation.maitrises', err);
    return null;
  }
}

/** The exam that waits for him ; a failed read shows no reminder, reported, and never fails the page. */
async function epreuveSansPanne(userId: string): Promise<EpreuveQuiRevient | null> {
  try {
    return await epreuveQuiRevient(userId, [...PUBLICATION]);
  } catch (err) {
    rapporterErreur('formation.epreuve', err);
    return null;
  }
}

/** The question of his return ; a failed read shows none, reported, and never fails the page. */
async function revisionSansPanne(userId: string): Promise<RevisionLue | null> {
  try {
    return await revisionDuRetour(userId, new Date());
  } catch (err) {
    rapporterErreur('formation.retour', err);
    return null;
  }
}

/** His return on his sentence: the sentence to read again, the statement and its fingerprint. */
type Seance = {
  readonly phrase: string | null;
  /** The crisis level of that sentence, shown again: the help comes with it. */
  readonly niveau: NiveauAlerte | null;
  readonly enonce: string;
  readonly enonceVu: string;
  /** The token of its display (A6.1b): the question shows with this page. */
  readonly affichage?: string | undefined;
};

/**
 * The statement is ours (`seance.question`, or `seance.attente.question` on the waiting screen), passed by
 * the rule the action stores it with, then by its fingerprint.
 */
async function seanceLue(
  userId: string,
  module: ModuleId,
  cle: 'seance.question' | 'seance.attente.question' = 'seance.question',
): Promise<Seance> {
  const enonce = enonceStockable(COPY[cle]);
  if (!enonce) throw new Error('formation.seance');
  const phrase = await phraseARelire(userId, module);
  return {
    phrase,
    niveau: phrase === null ? null : niveauAlerte(phrase),
    enonce,
    enonceVu: empreinteEnonce(enonce),
    affichage: jetonOuRien(userId, CIBLES.ecrit(cleSeance(module), MOMENT_SEANCE)),
  };
}

/**
 * The served cards of his module, in their order. A refused card refuses the module (`cartesServies`): the home
 * stays, reported by its name, and the card step simply has no link (no dead control), the opening shows nothing ;
 * the card screen fails on the same read with its own barrier.
 */
async function cartesDuModule(module: ModuleId): Promise<readonly CarteServie[]> {
  try {
    return await cartesServies(module);
  } catch (err) {
    rapporterErreur('formation.page.cartes', err);
    return [];
  }
}

/**
 * The link to the formation section of the privacy page only once the legal
 * texts are open ; before (a tester), or on a failed read, the sentence stays without it, the page never fails.
 */
async function lienDesTextes(): Promise<boolean> {
  try {
    return (await lireTextesLegaux()).ouvert;
  } catch (err) {
    rapporterErreur('formation.page.textes', err);
    return false;
  }
}

/**
 * The opening his served cards carry. The question « avant » only on a module whose chain has the step it
 * names (`<module>.question-libre`, the completion the action reads), and never again once his answer is stored.
 * A failed read shows no opening, reported by its name: the module screen stays.
 */
async function ouvertureLue(
  userId: string,
  module: ModuleId,
  cartes: readonly CarteServie[],
): Promise<OuvertureModule> {
  try {
    const lue = ouvertureDuModule(
      module,
      cartes.map((c) => c.lecon),
    );
    const avecEtape = moduleParcours(module).etapes.some((e) => e.type === 'question-libre');
    const poser = lue.avant && avecEtape && !(await avantDejaRange(userId, lue.avant.questionKey));
    return poser ? lue : { ...lue, avant: null };
  } catch (err) {
    rapporterErreur('formation.page.ouverture', err);
    return OUVERTURE_VIDE;
  }
}

/** What the module teaches ; cards that cannot be read as an opening show none, reported by the opening itself. */
function objectifsSansPanne(
  module: ModuleId,
  lecons: readonly CarteServie['lecon'][],
): readonly string[] {
  try {
    return ouvertureDuModule(module, lecons).objectifs;
  } catch {
    return [];
  }
}

/** The line of the estimated length ; a failed read is reported, the screen shows none. */
async function dureeLue(module: ModuleId, cartes: readonly CarteServie[]): Promise<string | null> {
  try {
    return await lireLigneDuree(module, cartes);
  } catch (err) {
    rapporterErreur('formation.page.duree', err);
    return null;
  }
}

/** The gate of the video step: the keys the action reads, and the questions served for that video (L4C-1). */
type Porte = {
  readonly cleVideo: string;
  readonly cleEtape: string;
  readonly questions: readonly QuestionDeLaPorte[];
};

/**
 * The first principal video of the module he has not validated (module 5 serves two), and its questions: the
 * four-field projection (`questionsDeVisionnage`), never an answer nor an explanation. A failed read of the bank
 * is reported and shows the named state (`visionnage.indisponible`), never a form that could only fail.
 */
async function porteDuModule(
  userId: string,
  module: ModuleId,
  faites: { has(cle: string): boolean },
): Promise<Porte | null> {
  const videos = moduleParcours(module).videos;
  const i = videos.findIndex((v) => v.role === 'principale' && !faites.has(cleVideo(module, v)));
  const video = videos[i];
  if (!video) return null;
  let questions: readonly QuestionDeLaPorte[] = [];
  try {
    // No display token here. This page is rendered when the module opens, BEFORE he
    // watches the video, and the question opens later by a local touch (« J'ai déjà vu cette vidéo »): a token signed
    // now would date the question before the video. Until a token is signed when the question shows (A6.1b), its
    // hour stays absent, never false.
    questions = await questionsDeVisionnage(module, video.vimeoId, userId);
  } catch (err) {
    rapporterErreur('formation.page.porte', err);
  }
  return { cleVideo: cleVideo(module, video), cleEtape: cleEtape(module, 'video'), questions };
}

/**
 * A1 (resume): where he left each video of his module, from his own video traces, in ONE read for all of them, by the
 * pure rule `dernierePosition` (none near the start or the end, none once ended). A row that no longer passes the
 * measure's schema is skipped. A failed read resumes nothing, reported by its name: the video plays from its start.
 */
async function reprisesLues(
  userId: string,
  module: ModuleId,
): Promise<ReadonlyMap<string, number>> {
  const videos = moduleParcours(module).videos;
  const reprises = new Map<string, number>();
  if (videos.length === 0) return reprises;
  const cles = videos.map((v) => cleVideo(module, v));
  try {
    const lignes = await db.learningTrace.findMany({
      where: { userId, kind: 'video', unitKey: { in: cles } },
      select: { unitKey: true, visite: true, recordedAt: true, payload: true },
    });
    videos.forEach((v, i) => {
      const cle = cles[i]!;
      const traces = lignes.flatMap((l) => {
        const lue = l.unitKey === cle ? MesureVideoSchema.safeParse(l.payload) : null;
        return lue?.success
          ? [{ visite: l.visite, recordedAt: l.recordedAt, mesure: lue.data }]
          : [];
      });
      const position = dernierePosition(traces, v.dureeSec);
      if (position !== null) reprises.set(cle, position);
    });
  } catch (err) {
    rapporterErreur('formation.page.reprise', err);
    reprises.clear();
  }
  return reprises;
}

/** The principal videos as the poster shows them (A1): each with its key, where to resume, and whether followed. */
function videosDuModule(
  module: ModuleId,
  reprises: ReadonlyMap<string, number>,
  suivi: Suivi,
): readonly VideoAffiche[] {
  // The key is the number carried by the video itself: never looked up again by its Vimeo id,
  // which a remade video may keep, and never a fallback number that the contract of the traces would refuse.
  return videosPrincipales(module).map(({ cle: numero, ...v }) => {
    const cle = cleVideo(module, { cle: numero });
    return { ...v, cleVideo: cle, dernierePosition: reprises.get(cle) ?? null, suivi };
  });
}

/** The question « avant » of the opening (L4C-3), and its own words: what he will know is in the sheet of the module. */
function QuestionDeLOuverture({
  ouverture,
  cleQuestion,
  lienTextes,
  affichage,
}: {
  ouverture: OuvertureModule;
  cleQuestion: string;
  lienTextes: boolean;
  /** The token of the question « avant » (A6.1b), signed by the server with this page. */
  affichage?: string | undefined;
}) {
  const { avant } = ouverture;
  // The question sits in a boundary whose place never depends on it, so its outcome and its crisis
  // help stay mounted once his answer is stored and the revalidated page no longer poses it.
  return (
    <EcranRetenu>
      {avant ? (
        <QuestionAvant
          questionKey={avant.questionKey}
          enonce={avant.enonce}
          enonceVu={avant.enonceVu}
          cleEtape={cleQuestion}
          lienTextes={lienTextes}
          affichage={affichage}
        />
      ) : null}
    </EcranRetenu>
  );
}

/* ---- What every state shares ---- */

/** The views opened by their address, whatever the state: the sheet of the style does it with no script. */
const VUES = { 'ton-parcours': 'parcours' } as const;
const F_METHODE = 'feuille-methode';
const F_CHOIX = 'feuille-choix';
const F_MODULE = 'feuille-module';

function VersLeParcours() {
  return (
    <a href="#ton-parcours" className="fx-ligne-second">
      {COPY['rail.titre']}
    </a>
  );
}

/** « Module 1 sur 7 », and the seven at a glance ; one touch opens the path. */
function FilDuModule({ stations, numero }: { stations: readonly Station[]; numero: number }) {
  const position = COPY['module.position']
    .replace('{n}', () => String(numero))
    .replace('{t}', () => String(stations.length));
  return (
    <div className="fx-ligne-fil" data-ligne-fil="">
      <a
        href="#ton-parcours"
        className="fx-ligne-fil-lien"
        aria-label={`${position}. ${COPY['rail.titre']}`}
      >
        {position}
        <span className="fx-ligne-sept" aria-hidden="true">
          {stations.map((s) => (
            <span key={s.id} data-etat={s.etat} />
          ))}
        </span>
      </a>
      <OuvreFeuille id={F_CHOIX} className="fx-ligne-fil-lien">
        {COPY['choix.titre']}
      </OuvreFeuille>
    </div>
  );
}

/**
 * « Ton parcours »: the same line, seen from far. The seven modules, one open at a time ; under them the order of the
 * modules, the way back to where he is, and the method behind « Aller plus loin ».
 */
function VueDuParcours({
  ou,
  retour,
  niveau,
  geste,
}: {
  ou: OuEnEst;
  /** The id of the title of the first view, and what the way back to it says. */
  retour: { readonly vers: string; readonly mot: string };
  /** His level, once the formation has begun ; null before, or when it could not be read. */
  niveau: VueNiveau | null;
  /** The one gesture of the view. */
  geste: ReactNode;
}) {
  const ordre = ordreAVenir();
  return (
    <section
      id="ton-parcours"
      tabIndex={-1}
      className="fx-ligne-vue fx-ligne-parcours"
      data-ligne-vue="parcours"
      aria-labelledby="parcours-titre"
    >
      <div className="fx-ligne-fil" data-ligne-fil="">
        <RetourALaVue vers={retour.vers}>{retour.mot}</RetourALaVue>
        {niveau ? (
          <Link href="/formation/maitrises" className="fx-ligne-fil-lien">
            {COPY['maitrises.entree.lien']}
          </Link>
        ) : null}
      </div>
      <ParcoursVue stations={stationsDuParcours(ou)} aVenir={videosAVenir()} />
      <div className="fx-ligne-mots" data-ligne-mots="">
        <h2 id="parcours-titre" className="fx-ligne-titre">
          {COPY['rail.titre']}
        </h2>
        <div className="fx-ligne-corps">
          <p className="fx-ligne-dit">{phraseDesModules()}</p>
          {ordre ? <p className="fx-ligne-source">{ordre}</p> : null}
          <div className="fx-ligne-gestes">
            {geste}
            <OuvreFeuille id={F_METHODE} className="fx-ligne-second">
              {COPY['scene.loin']}
            </OuvreFeuille>
          </div>
          <RisqueEnVue />
        </div>
      </div>
    </section>
  );
}

/** « Aller plus loin » of the path: the way every module goes, what he learns to do, where he stands. */
function FeuilleDeLaMethode({ ou, niveau }: { ou: OuEnEst; niveau: VueNiveau | null }) {
  const { ouverts, total, duree } = resumeParcours(ou);
  return (
    <Feuille id={F_METHODE} titre={COPY['methode.titre']}>
      <MethodeVue methode={methodeDuParcours()} />
      <p>{COPY['entree.texte']}</p>
      <PromesseVue />
      <p className="fx-ligne-source fx-chiffre">
        {COPY[ouverts === 1 ? 'rail.resume.un' : 'rail.resume.plusieurs']
          .replace('{ouverts}', () => String(ouverts))
          .replace('{total}', () => String(total))
          .replace('{duree}', () => duree)}
      </p>
      {niveau ? <NiveauEntree vue={niveau} /> : null}
    </Feuille>
  );
}

/** « Tes choix », who reads, and what the app keeps once the legal texts say it. */
function FeuilleDesChoix({
  choix,
  suiviJamaisChoisi,
  lienTextes = false,
}: {
  choix: Choix;
  suiviJamaisChoisi: boolean;
  lienTextes?: boolean;
}) {
  return (
    <Feuille id={F_CHOIX} titre={COPY['choix.titre']}>
      <TesChoix choix={choix} suiviJamaisChoisi={suiviJamaisChoisi} />
      <p className="fx-ligne-source">{COPY['qui-lit.phrase']}</p>
      {lienTextes ? (
        <p className="fx-choix-garde">
          <a href="/legal/privacy#formation">{COPY['ouverture.avant.garde-lien']}</a>
        </p>
      ) : null}
    </Feuille>
  );
}

/** The entry. `avant`: he has never chosen the tracking, so « Commencer » leads to « Avant de commencer » first. */
function Entree({ ou, avant }: { ou: OuEnEst; avant: boolean }) {
  return (
    <>
      <LigneEnScene vue="entree" vues={VUES}>
        <section className="fx-ligne-vue" data-ligne-vue="" aria-labelledby="entree-titre">
          <div className="fx-ligne-fil" data-ligne-fil="" />
          <div className="fx-ligne-mots" data-ligne-mots="">
            <div className="fx-ligne-tete">
              <p className="fx-ligne-sur">{COPY['entree.surtitre']}</p>
              <h1 id="entree-titre" className="fx-ligne-titre" tabIndex={-1}>
                {COPY['entree.titre']}
              </h1>
            </div>
            <div className="fx-ligne-corps">
              <p className="fx-ligne-dit">{COPY['entree.promesse']}</p>
              <div className="fx-ligne-gestes">
                {avant ? <CommencerAvant /> : <EntreeCommencer cle={CLE_ENTREE} />}
                <VersLeParcours />
              </div>
              <RisqueEnVue />
            </div>
          </div>
        </section>
        <VueDuParcours
          ou={ou}
          retour={{ vers: 'entree-titre', mot: COPY['entree.surtitre'] }}
          niveau={null}
          geste={
            avant ? (
              <Link href="/formation/avant-de-commencer" className="fx-ligne-principal">
                {COPY['entree.commencer']}
              </Link>
            ) : null
          }
        />
      </LigneEnScene>
      <FeuilleDeLaMethode ou={ou} niveau={null} />
      <FeuilleDuRisque />
    </>
  );
}

/**
 * « Commencer » for a member who has never chosen the tracking (off until he accepts it): a
 * link to the screen « Avant de commencer », which asks it once and then does what « Commencer » does. A link, never a
 * form: it writes nothing, works with no script, and keeps the place and the dress of the button.
 */
function CommencerAvant() {
  return (
    <Link href="/formation/avant-de-commencer" className="fx-btn">
      {COPY['entree.commencer']}
    </Link>
  );
}

/**
 * The steps he passes without the drawing of the module: it is drawn from the module's objectives, so it could help him
 * while he judges himself. The video step asks twice (its before-test, then its gate): the grid of module 1 wrote the
 * answers of both on the same page.
 */
const SANS_DESSIN: readonly TypeEtape[] = [
  'video',
  'auto-evaluation',
  'question-libre',
  'test-de-notion',
];

/** Where he is, in one line: the card he is on by its title, the length of the module before its video, his step else. */
function OuIlEnEst({
  ouverte,
  carte,
  duree,
}: {
  ouverte: EtapeVue | undefined;
  carte: string | null;
  duree: string | null;
}) {
  if (!ouverte || ouverte.type === 'video')
    return duree ? <p className="fx-ligne-source">{duree}</p> : null;
  // Its form is on this very screen and says its name.
  if (ouverte.type === 'auto-evaluation' || ouverte.type === 'question-libre') return null;
  const titre = ouverte.type === 'carte' && carte ? titreDeCarte(carte) : null;
  return (
    <p className="fx-ligne-la">
      {[ouverte.libelle, titre].filter(Boolean).join(COPY['meta.separateur'])}
    </p>
  );
}

function ModuleEnCours({
  ou,
  moduleId,
  noms,
  objectifs,
  ouverture,
  lienTextes,
  porte,
  autoEvaluation,
  apres,
  seance,
  reprises,
  suivi,
  aRevoir,
  duree,
  userId,
  choix,
  suiviJamaisChoisi,
  niveau,
  pratique,
  avantTest,
  refus,
  revient,
  dueAuRetour,
  epreuve,
}: {
  ou: OuEnEst;
  moduleId: ModuleId;
  /** « J'ai dit non » ; null: not for him. */
  refus: ReactNode;
  /** He comes back after an absence: his place is the title, and « Reprends ici » the gesture. */
  revient: boolean;
  /** The one review of his return, on the last card he finished ; null when none is due. */
  dueAuRetour: RevisionLue | null;
  /** The exam of a module before, not won, that waits for him ; null: no reminder. */
  epreuve: EpreuveQuiRevient | null;
  /** The before-test still to ask before the video ; null: no block. */
  avantTest: AvantTestAPoser | null;
  /** His level for the block « Ton niveau » ; null when it could not be read. */
  niveau: VueNiveau | null;
  /** Module 5 is done: the practice is open. */
  pratique: boolean;
  /** Where he left each video, by its key ; and whether he is followed. */
  reprises: ReadonlyMap<string, number>;
  suivi: Suivi;
  /** A review is due: the block « À revoir » under the module. */
  aRevoir: boolean;
  /** « Environ {durée} en tout : la vidéo, la lecture et les questions. », or null. */
  duree: string | null;
  /** The member the gate of the page let in: the block « À revoir » reads his reviews by it. */
  userId: string;
  choix: Choix;
  suiviJamaisChoisi: boolean;
  /** The legal texts are open: the note of the first free field carries its link (A9). */
  lienTextes: boolean;
  /** His return on his sentence is due: its screen comes first ; null otherwise. */
  seance: Seance | null;
  /** The served cards of this module, in their order (empty when not read). */
  noms: readonly string[];
  /** What the module teaches, for its sheet (empty when not read). */
  objectifs: readonly string[];
  ouverture: OuvertureModule;
  porte: Porte | null;
  /** Step 3 open: the objectives his cards carry (empty: no screen, no link). */
  autoEvaluation: readonly ObjectifPorte[];
  /** Step 4 open: the block « après » served (null: no screen, no link). */
  apres: QuestionDuMiroir | null;
}) {
  const stations = stationsDuParcours(ou);
  const ici = stations.find((s) => s.id === moduleId)!;
  // Each written question this view renders shows with the page (the question « avant » of the
  // opening, the question « après » of step 4), never behind a later touch: the server signs its hour now.
  const affichageAvant = ouverture.avant
    ? jetonOuRien(userId, CIBLES.ecrit(ouverture.avant.questionKey, 'avant'))
    : undefined;
  const affichageApres = apres
    ? jetonOuRien(userId, CIBLES.ecrit(apres.questionKey, 'apres'))
    : undefined;
  // L4C-2 and L4C-4: an open step 3 or 4 whose screen is rendered leads to it.
  // L4C-5: the open notion test leads to the exam of the module, on its own screen ; a module without one is sent by that
  // page to its end, which says `test.indisponible` when its bank is empty: the link is there whatever the course holds.
  const ecrans: Partial<Record<string, string>> = {
    ...(autoEvaluation.length > 0 ? { 'auto-evaluation': '#etape-auto-evaluation' } : {}),
    ...(apres ? { 'question-libre': '#etape-question-libre' } : {}),
    'test-de-notion': adresseEpreuve(moduleId),
    // The report of modules 4 and 5 lives on its own page.
    'compte-rendu': adresseCompteRendu(moduleId),
  };
  const etapes = etapesDuModule(moduleId, ou, noms).map((e) => {
    const href = e.etat === 'ouverte' ? ecrans[e.type] : undefined;
    return href ? { ...e, href } : e;
  });
  // The video seen, an open step that lives on another page (the written course,
  // the test) is the screen's next gesture: a filled link « Continuer » to the address its line already gives.
  const ailleurs = etapes.find(
    (e) =>
      e.etat === 'ouverte' &&
      (e.type === 'carte' || e.type === 'test-de-notion' || e.type === 'compte-rendu'),
  );
  const videoVue = etapes.some((e) => e.type === 'video' && e.etat === 'faite');
  // While his return on his sentence is due no step is open, and the before-test comes right after it.
  const seJuge =
    seance !== null || etapes.some((e) => e.etat === 'ouverte' && SANS_DESSIN.includes(e.type));
  // The open step's own gesture, in the panel or on another page ; nothing when its screen
  // is not served (no objective, no question, no card, the report), so `boutonPlein` names nothing for it.
  const geste: GesteDeLEtape | null =
    autoEvaluation.length > 0
      ? 'auto-evaluation'
      : apres
        ? 'question-libre'
        : ailleurs?.href
          ? 'lien'
          : null;
  const ouverte = etapes.find((e) => e.etat === 'ouverte');
  // Coming back, « Reprends ici » leads to the open step: it takes the place of « Continuer », same address, and is then
  // the one filled button, unless the question « avant » is posed ; a step done on this page keeps its own.
  const retour = revient ? ouverte : undefined;
  const reprend = retour !== undefined && geste === 'lien' && !ouverture.avant;
  const arrets = arretsDuModule(moduleId, etapes, { cartes: noms, carte: ou.carte });
  // The question of his return is on the last card he finished: that point lights again.
  const surSaCarte = arrets.findIndex((a) => a.petit && a.etat === 'ici');
  const rappel = seance ? null : <RappelDeLEpreuve attend={epreuve} />;
  const nomDeLaFeuille = COPY[objectifs.length > 0 ? 'ouverture.objectifs' : 'formation.etapes'];
  return (
    <>
      <LecteurDuModule
        videos={videosDuModule(moduleId, reprises, suivi)}
        numero={ici.numero}
        apresQuestion={Boolean(ouverture.avant)}
        avantTest={Boolean(avantTest && !seance)}
        seance={seance !== null}
        videoVue={videoVue}
        etape={reprend ? null : geste}
      >
        {/* The template follows the step open, written by the server, so no gesture moves it ; a screen held that waits
            for its « Continuer » keeps the one it had. */}
        <ModuleAuGabarit
          panneau={panneauDuModule(etapes, seance !== null)}
          className="fx-ligne-module"
          titre="module-en-cours-titre"
        >
          <LigneEnScene
            vue="module"
            vues={VUES}
            arrets={arrets}
            due={dueAuRetour && surSaCarte > 0 ? surSaCarte - 1 : null}
            lent={retour !== undefined}
          >
            <div className="fx-ligne-vue" data-ligne-vue="" data-retour={retour ? '' : undefined}>
              <FilDuModule stations={stations} numero={ici.numero} />
              <DoigtSurLaLigne />
              <div className="fx-ligne-mots" data-ligne-mots="">
                <div className="fx-ligne-tete">
                  {retour ? (
                    <>
                      <h1 id="module-en-cours-titre" className="fx-ligne-sur" tabIndex={-1}>
                        {ici.nom}
                      </h1>
                      <TitreDuRetour carte={ou.carte} etape={retour.libelle} />
                    </>
                  ) : (
                    <TitreQuiPrendLeFocus id="module-en-cours-titre" className="fx-ligne-titre">
                      {ici.nom}
                    </TitreQuiPrendLeFocus>
                  )}
                </div>
                <div className="fx-ligne-corps">
                  {seance ? null : (
                    <MotsDuPoint>
                      {retour ? null : (
                        <>
                          {ici.promesse ? <p className="fx-ligne-dit">{ici.promesse}</p> : null}
                          <OuIlEnEst ouverte={ouverte} carte={ou.carte} duree={duree} />
                          <MinuteGardee />
                        </>
                      )}
                    </MotsDuPoint>
                  )}
                  {/* B9: right above the video, never far from what it speaks of. */}
                  {seance ? null : <LigneAvantVideo />}
                  <div className="fx-ligne-liens">
                    <OuvreFeuille id={F_MODULE}>{nomDeLaFeuille}</OuvreFeuille>
                    {/* Seen, the video stays one touch away, discreet: the open step has the one gesture. */}
                    {seance || !videoVue ? null : <BoutonRegarder revoir />}
                  </div>
                  <RevisionDuRetour due={dueAuRetour} />
                  {/* The question of his return is one of the two of the day: never offered twice on the screen. */}
                  {/* One line at a time: his review of the day, else the exam that waits for him. */}
                  {dueAuRetour ? null : aRevoir ? (
                    <BlocARevoir userId={userId} sinon={rappel} />
                  ) : (
                    rappel
                  )}
                  <div className="fx-ligne-gestes fx-module-action">
                    {/* Product decision: before everything, his return ; kept mounted after its write until « Continuer ». */}
                    <RetourDeSeanceRetenu module={moduleId} seance={seance} />
                    <QuestionDeLOuverture
                      ouverture={ouverture}
                      cleQuestion={cleEtape(moduleId, 'question-libre')}
                      lienTextes={lienTextes}
                      affichage={affichageAvant}
                    />
                    {retour?.href ? (
                      <ReprendsIci
                        carte={ou.carte}
                        etape={retour.libelle}
                        href={retour.href}
                        plein={reprend}
                      />
                    ) : null}
                    {/* Its name says the step (WCAG 2.5.3) ; rendered only while it is the one filled button (`boutonPlein`). */}
                    {ailleurs?.href ? (
                      <LienDeLEtape
                        href={ailleurs.href}
                        nom={COPY['etape.continuer-vers'].replace(
                          '{etape}',
                          () => ailleurs.libelle,
                        )}
                      >
                        {COPY['etape.continuer']}
                      </LienDeLEtape>
                    ) : null}
                    {/* The before-test comes before the video, never in its way: « Regarder » stays below. Held in its
                        boundary like the screens below: after his last choice the revalidated page serves no before-test,
                        and its closing sentence stays until he leaves the page. */}
                    <EcranRetenu>
                      {avantTest && !seance ? (
                        <AvantTest module={moduleId} avantTest={avantTest} />
                      ) : null}
                    </EcranRetenu>
                    {/* While his return is due, the video is not offered (the module opens after it). */}
                    {seance || videoVue ? null : <BoutonRegarder />}
                    {/* A form to answer takes the screen: the path stays behind the thread. */}
                    {autoEvaluation.length > 0 || apres ? null : <VersLeParcours />}
                    {/* Each screen in a boundary always rendered at its place, which
                        keeps it mounted after its own write (the revalidated page no longer renders a done step) until
                        « Continuer ». The gate has no `key`: one part of a two-video step validated, it keeps its message and
                        takes the next video from these props at « Continuer ». */}
                    <EcranRetenu gabarit>
                      {porte ? (
                        <PorteVideo
                          cleVideo={porte.cleVideo}
                          cleEtape={porte.cleEtape}
                          questions={porte.questions}
                          revisionsActives={aRevoir}
                        />
                      ) : null}
                    </EcranRetenu>
                    <EcranRetenu gabarit>
                      {autoEvaluation.length > 0 ? (
                        <AutoEvaluationEtape
                          objectifs={autoEvaluation}
                          cleEtape={cleEtape(moduleId, 'auto-evaluation')}
                        />
                      ) : null}
                    </EcranRetenu>
                    <EcranRetenu gabarit>
                      {apres ? (
                        <QuestionApres
                          questionKey={apres.questionKey}
                          enonce={apres.enonce}
                          enonceVu={apres.enonceVu}
                          cleEtape={cleEtape(moduleId, 'question-libre')}
                          affichage={affichageApres}
                        />
                      ) : null}
                    </EcranRetenu>
                  </div>
                  <RisqueEnVue />
                </div>
              </div>
            </div>
            <VueDuParcours
              ou={ou}
              retour={{ vers: 'module-en-cours-titre', mot: COPY['formation.retour-module'] }}
              niveau={niveau}
              geste={
                <a href="#module-en-cours-titre" className="fx-ligne-principal">
                  {COPY['formation.retour-module']}
                </a>
              }
            />
          </LigneEnScene>
          <Feuille id={F_MODULE} titre={nomDeLaFeuille}>
            {objectifs.length > 0 ? (
              <section aria-labelledby="ouverture-titre">
                <h2 id="ouverture-titre">{COPY['ouverture.objectifs']}</h2>
                <ul className="fx-ligne-objectifs">
                  {objectifs.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </section>
            ) : null}
            {ouverture.citation ? (
              <figure className="fx-citation fx-ouverture-citation" data-source="video">
                <blockquote>
                  <p className="fx-citation-texte">{ouverture.citation.parole}</p>
                </blockquote>
                <figcaption className="fx-citation-source">
                  <span>{COPY['carte.citation.auteur']}</span>
                  <span className="fx-chiffre">
                    {COPY['ouverture.citation.temps'].replace(
                      '{temps}',
                      () => ouverture.citation!.temps,
                    )}
                  </span>
                </figcaption>
              </figure>
            ) : null}
            <section aria-labelledby="etapes-titre">
              <div className="fx-etapes-tete">
                <h2 id="etapes-titre">{COPY['formation.etapes']}</h2>
                <ProgressionModule etapes={ici.etapes} />
              </div>
              <EtapesDuModuleVue etapes={etapes} />
              {duree ? <p className="fx-ligne-source">{duree}</p> : null}
              {/* The video seen, the sentence on what Vimeo loads no longer stands beside « Revoir »: it is kept here. */}
              {videoVue ? <p className="fx-ligne-source">{COPY['lecteur.tiers']}</p> : null}
            </section>
            {seJuge ? null : <SchemaModule id={moduleId} taille="grand" />}
          </Feuille>
        </ModuleAuGabarit>
      </LecteurDuModule>
      {refus}
      {pratique ? <PorteDeLaPratique /> : null}
      <FeuilleDeLaMethode ou={ou} niveau={niveau} />
      <FeuilleDesChoix
        choix={choix}
        suiviJamaisChoisi={suiviJamaisChoisi}
        lienTextes={lienTextes}
      />
      <FeuilleDuRisque />
    </>
  );
}

/** The door of the practice on a real market, once module 5 is done: before that its page only says when it opens. */
function PorteDeLaPratique() {
  return (
    <section className="fx-bloc fx-mt-entree" aria-labelledby="pratique-entree-titre">
      <div className="fx-mt-entree-texte">
        <h2 id="pratique-entree-titre" className="fx-mt-entree-titre">
          <Link href="/formation/pratique" className="fx-mt-lien">
            {COPY_PRATIQUE['pratique.liste.titre']}
          </Link>
        </h2>
        <p className="fx-mt-entree-prochaine">{COPY_PRATIQUE['pratique.liste.intro']}</p>
      </div>
    </section>
  );
}

/**
 * Every published module done: the waiting screen. It says the module
 * is done, then, only when his sentence is stored and his return is not, his sentence and his return with one
 * gesture, his line ; then the next one comes (no promise to tell him: nothing writes to a member when a module is
 * published) and the way back to the module done. Its numbers come from the data. One filled control at most, his
 * line's: the way back is always calm and after it, acting on his sentence comes before reading again. The order is
 * the same with or without his return, so nothing moves while its boundary holds it. On the line every step of his module
 * is lit, and the next one stands ahead, open.
 */
function Revoir({
  ou,
  attente,
  attendu,
  revoir,
  choix,
  suiviJamaisChoisi,
  niveau,
  pratique,
  refus,
  epreuve,
  aRevoir,
  userId,
}: {
  ou: OuEnEst;
  /** « J'ai dit non » ; null: not for him. */
  refus: ReactNode;
  attente: Seance | null;
  niveau: VueNiveau | null;
  /** Module 5 is done: the practice is open. */
  pratique: boolean;
  attendu: ModuleId | null;
  revoir: string | null;
  choix: Choix;
  suiviJamaisChoisi: boolean;
  /** The exam not won that waits for him: what he can do today, said before what is to come ; null: no reminder. */
  epreuve: EpreuveQuiRevient | null;
  /** He has not stopped his reviews: they go on between two modules, where nothing else is left to do. */
  aRevoir: boolean;
  userId: string;
}) {
  const fait = dernierPublie();
  const n = String(numeroAffiche(fait));
  const prochain = moduleSuivant(fait);
  const retour = attendu !== null && attente !== null;
  return (
    <>
      <LigneEnScene
        vue="fini"
        vues={VUES}
        arrets={arretsDuModuleFait(
          etapesDuModule(fait, ou),
          prochain ? numeroAffiche(prochain) : null,
          // While it waits for him, the reminder leads to it: his answers corrected are not its first page then.
          epreuve ? null : fait,
        )}
      >
        <section className="fx-ligne-vue" data-ligne-vue="" aria-labelledby="module-en-cours-titre">
          <FilDuModule stations={stationsDuParcours(ou)} numero={numeroAffiche(fait)} />
          <DoigtSurLaLigne />
          <div className="fx-ligne-mots" data-ligne-mots="">
            <div className="fx-ligne-tete">
              <TitreQuiPrendLeFocus id="module-en-cours-titre" className="fx-ligne-titre">
                {COPY['attente.titre'].replace('{n}', () => n)}
              </TitreQuiPrendLeFocus>
            </div>
            <div className="fx-ligne-corps">
              {/* Always rendered at its place, like the module's: his line stored, the
                  revalidated page no longer serves his return, and the boundary keeps « C'est noté. », its focus and its
                  crisis help until « Continuer ». */}
              <RetourDeSeanceRetenu
                module={attendu ?? fait}
                seance={retour ? attente : null}
                sansModule={{ fait: numeroAffiche(fait) }}
              />
              {/* What he can do today comes before what is to come ; his line, while it is due, stands alone. */}
              {retour ? null : (
                <>
                  <RappelDeLEpreuve attend={epreuve} />
                  {aRevoir ? <BlocARevoir userId={userId} /> : null}
                </>
              )}
              {/* The point he touches says itself here ; the exam, the way back to his answers. */}
              <MotsDuPoint>
                {prochain ? (
                  <p className="fx-ligne-dit fx-attente-ligne">
                    {COPY['attente.ligne']
                      .replace('{m}', () => String(numeroAffiche(prochain)))
                      .replace('{n}', () => n)}
                  </p>
                ) : null}
              </MotsDuPoint>
              <div className="fx-ligne-gestes">
                {revoir ? (
                  <Link href={revoir} className="fx-btn fx-btn-calme">
                    {COPY['nav.formation.revoir.un'].replace('{n}', () => n)}
                  </Link>
                ) : null}
                <VersLeParcours />
              </div>
              <RisqueEnVue />
            </div>
          </div>
        </section>
        <VueDuParcours
          ou={ou}
          retour={{ vers: 'module-en-cours-titre', mot: COPY['entree.surtitre'] }}
          niveau={niveau}
          geste={null}
        />
      </LigneEnScene>
      {refus}
      {pratique ? <PorteDeLaPratique /> : null}
      <FeuilleDeLaMethode ou={ou} niveau={niveau} />
      <FeuilleDesChoix choix={choix} suiviJamaisChoisi={suiviJamaisChoisi} />
      <FeuilleDuRisque />
    </>
  );
}

/**
 * The sentence under the promise: the modules planned,
 * then the published ones ; every number comes from the data, none from the text.
 */
function phraseDesModules(): string {
  const n = PUBLICATION.size;
  return COPY[n === 1 ? 'entree.modules.un' : 'entree.modules.plusieurs']
    .replace('{total}', () => String(ORDRE.length))
    .replace('{n}', () => String(n));
}

/**
 * The last published module, read from `PUBLICATION` like `phraseDesModules`: `chainePubliee()` reads
 * its own binding by default, which the page tests cannot set.
 */
function dernierPublie(): ModuleId {
  const publies = chaineOuverte().filter((m) => PUBLICATION.has(m.id));
  return publies[publies.length - 1]!.id;
}

/** The before-test still to ask ; a failed read is reported, no block, the page never fails. */
async function avantTestSansPanne(
  userId: string,
  module: ModuleId,
  ou: OuEnEst,
): Promise<AvantTestAPoser | null> {
  try {
    return await avantTestAPoser(userId, module, ou);
  } catch (err) {
    rapporterErreur('formation.avant-test', err);
    return null;
  }
}
