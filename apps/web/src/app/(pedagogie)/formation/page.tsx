import { AvantTest } from '@/components/pedagogie/avant-test';
import { avantTestAPoser, type AvantTestAPoser } from '@/lib/pedagogie/avant-test';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import {
  AfficheVideo,
  BoutonRegarder,
  LecteurDuModule,
  LienDeLEtape,
  LigneAvantVideo,
  ModuleAuGabarit,
  type VideoAffiche,
} from '@/components/pedagogie/affiche-video';
import { BlocARevoir } from '@/components/pedagogie/bloc-a-revoir';
import { EcranRetenu } from '@/components/pedagogie/ecran-retenu';
import { EntreeCommencer } from '@/components/pedagogie/entree-commencer';
import { LumiereVivante } from '@/components/pedagogie/lumiere-vivante';
import { NiveauEntree } from '@/components/pedagogie/maitrises-ecran';
import { MethodeVue } from '@/components/pedagogie/methode-vue';
import { BandeDesSept, ModuleSuivantVue } from '@/components/pedagogie/module-suivant';
import { QuestionAvant, RetourDeSeanceRetenu } from '@/components/pedagogie/ouverture-module';
import {
  EtapesDuModuleVue,
  ParcoursVue,
  ProgressionModule,
} from '@/components/pedagogie/parcours-vue';
import { PorteVideo, type QuestionDeLaPorte } from '@/components/pedagogie/porte-video';
import { QuestionApres } from '@/components/pedagogie/question-apres';
import { AutoEvaluationEtape } from '@/components/pedagogie/auto-evaluation';
import { LumiereDePlaque, PlaqueQuiVoyage, PlaqueVivante } from '@/components/pedagogie/plaques';
import { PromesseVue } from '@/components/pedagogie/promesse-entree';
import { SchemaModule } from '@/components/pedagogie/schema-module';
import { TesChoix } from '@/components/pedagogie/tes-choix';
import { TitreQuiPrendLeFocus } from '@/components/pedagogie/titre-qui-prend-le-focus';
import { db } from '@/lib/db';
import { accesFormation, lireTextesLegaux } from '@/lib/pedagogie/acces-formation';
import { questionsDeVisionnage } from '@/lib/pedagogie/banques';
import type { GesteDeLEtape } from '@/lib/pedagogie/bouton-plein';
import { lireChoix, suiviDejaChoisi, type Choix } from '@/lib/pedagogie/changer-preference';
import { COPY } from '@/lib/pedagogie/copy';
import { empreinteEnonce } from '@/lib/pedagogie/empreinte';
import { perleDesEtapes } from '@/lib/pedagogie/gravure/lumiere';
import { CLE_ENTREE, cleEtape, cleSeance, cleVideo } from '@/lib/pedagogie/evenements';
import { faitsDepuisJournal, lireOuEnEst, ouEnEst, type OuEnEst } from '@/lib/pedagogie/faits';
import { MOMENT_SEANCE, phraseARelire } from '@/lib/pedagogie/fin-du-module';
import { CIBLES, jetonOuRien } from '@/lib/pedagogie/jeton-affichage';
import { lireCouvertures, miniaturesDu, type Couvertures } from '@/lib/pedagogie/illustrations';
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
import { MesureVideoSchema } from '@/lib/pedagogie/traces';
import {
  adresseCarte,
  adresseFin,
  etapesDuModule,
  panneauDuModule,
  methodeDuParcours,
  moduleSuivant,
  resumeParcours,
  stationsDuParcours,
  videosPrincipales,
} from '@/lib/pedagogie/vue-parcours';

import './maitrises/maitrises.css';

/**
 * The formation home. Before « Commencer »: the entry,
 * the pile of his covers receding toward the one light (the front one travels), the one action, the
 * method in five nodes, then the path drawn from its data. A member who has made no tracking choice yet gets, in place of
 * the action, a link to « Avant de commencer » (the sentence on who reads, the link to what
 * the app keeps and his two choices live there, before any answer) ; « Tes choix » sits at the foot of the two other
 * states. After it: the module in progress, its poster a real control that puts its Vimeo player, its steps
 * and their progress with their real state, the next module, the band of seven at its head ; the list of the path only when
 * all is done (« Revoir tes modules »). The one step with a screen, the written course, is a link once it is open
 * (to the card he is on) or done (to the first card, to read again), never while closed ; the player is the
 * other control, no control is dead. The risk statement is in every state.
 *
 * Gate first: a closed formation does not exist for a member (`notFound()`). No metadata here: a
 * title would name the formation on the 404 a member gets (same reason as the layout).
 */
export default async function FormationPage() {
  const { userId } = await accesFormation();
  let ou: OuEnEst;
  let noms: readonly string[] = [];
  let ouverture: OuvertureModule = OUVERTURE_VIDE;
  let porte: Porte | null = null;
  let autoEvaluation: readonly ObjectifPorte[] = [];
  let apres: QuestionDuMiroir | null = null;
  let seance: Seance | null = null;
  let attente: Seance | null = null;
  let revoir: string | null = null;
  let lienTextes = false;
  let reprises: ReadonlyMap<string, number> = new Map();
  let aRevoir = false;
  let duree: string | null = null;
  // A1 (« Tes choix »): his two choices, ONE read for the three states ; the block shows them, and the videos of his
  // module are measured and resumed only while he has not refused (`suivi`). A failed read fails the page by its
  // barrier, like the facts it is read with.
  let choix: Choix;
  // Article 82: whether he has ever chosen the tracking ; until he has, « Commencer » leads to
  // the screen « Avant de commencer » and « Tes choix » says the tracking was never accepted. Read with his choices.
  let suiviJamaisChoisi: boolean;
  let suivi = false;
  try {
    const [lu, lus, deja] = await Promise.all([
      lireOuEnEst(userId),
      lireChoix(userId),
      suiviDejaChoisi(userId),
    ]);
    choix = lus;
    suiviJamaisChoisi = !deja;
    suivi = !choix.suiviRefuse;
    const maintenant = new Date();
    ou = ouEnEst(lu, maintenant);
    // Product decision: his module waits for his return on his sentence ; it is read only then. A failed read fails the
    // page by its barrier, never a module screen whose every step is closed and no control is left.
    if (ou.entreeVue && ou.module && ou.seance) seance = await seanceLue(userId, ou.module);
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
      const cartes = cartesOuvertes || aLOuverture ? await cartesDuModule(sien) : [];
      if (cartesOuvertes) {
        noms = cartes.map((c) => c.lecon.carte);
        if (noms.length > 0) ou = ouEnEst(lu, maintenant, { module: sien, noms });
      }
      if (aLOuverture) {
        ouverture = await ouvertureLue(userId, sien, cartes);
        // The note's link to the formation section of the privacy page only once the legal
        // texts are open ; before (a tester), or on a failed read, the sentence stays without it, the page never fails.
        lienTextes = await lienDesTextes();
      }
      // L4C-2 and L4C-4: the screens of steps 3 and 4 while each is open, read from the same served cards (the card
      // step is then done, so they were read above): the objectives they carry (D3), the block « après ».
      const ouverteIci = (type: string) =>
        etapes.some((e) => e.type === type && e.etat === 'ouverte');
      const lecons = cartes.map((c) => c.lecon);
      if (ouverteIci('auto-evaluation')) autoEvaluation = objectifsPortes(sien, lecons);
      if (ouverteIci('question-libre')) apres = questionDuMiroir(sien, lecons, 'apres');
      // L4C-1: the gate of the video step while it is open, on the first principal video he has not validated.
      if (etapes.some((e) => e.type === 'video' && e.etat === 'ouverte'))
        porte = await porteDuModule(userId, sien, faitsDepuisJournal(lu.journal).sousUnites);
      // Where he left each video of his module, one read for all of them ; none for a member not followed.
      if (suivi) reprises = await reprisesLues(userId, sien);
      // The block « À revoir » under his module, never once he stopped them. The block computes
      // the reviews due and shows nothing when none is: ONE computation per load, never the page and then the block.
      // It takes his `userId` from here, the gate: it never reads his session nor the decision again.
      aRevoir = !choix.revisionsArretees;
      // The estimated length under the module's promise ; a failed read shows no line.
      duree = await dureeLue(sien, cartes);
    }
  } catch (err) {
    // 9c-G2b: Next prints an error it did not catch to its journal, which no filter of Sentry reads.
    // The read is reported by the barrier, by its name and code, and the page fails on an error
    // that carries nothing of the member.
    rapporterErreur('formation.page', err);
    throw new Error('formation.page');
  }
  const couvertures = await lireCouvertures(ou);
  // The before-test while his video step is open ; its read never fails the page (no block).
  const avantTest =
    ou.entreeVue && ou.module ? await avantTestSansPanne(userId, ou.module, ou) : null;
  // « Ton niveau » once the formation has begun, never before ; its read never fails the page.
  const niveau = ou.entreeVue ? await niveauSansPanne(userId) : null;
  return (
    <main className="fx-page">
      {!ou.entreeVue ? (
        <Entree ou={ou} couvertures={couvertures} avant={suiviJamaisChoisi} />
      ) : ou.module ? (
        <ModuleEnCours
          ou={ou}
          moduleId={ou.module}
          couvertures={couvertures}
          noms={noms}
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
          avantTest={avantTest}
        />
      ) : (
        <Revoir
          ou={ou}
          couvertures={couvertures}
          attente={attente}
          attendu={ou.retourAttendu ?? null}
          revoir={revoir}
          choix={choix}
          suiviJamaisChoisi={suiviJamaisChoisi}
          niveau={niveau}
        />
      )}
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

/** His return on his sentence: the sentence to read again, the statement and its fingerprint. */
type Seance = {
  readonly phrase: string | null;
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
  return {
    phrase: await phraseARelire(userId, module),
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
  suivi: boolean,
): readonly VideoAffiche[] {
  // The key is the number carried by the video itself: never looked up again by its Vimeo id,
  // which a remade video may keep, and never a fallback number that the contract of the traces would refuse.
  return videosPrincipales(module).map(({ cle: numero, ...v }) => {
    const cle = cleVideo(module, { cle: numero });
    return { ...v, cleVideo: cle, dernierePosition: reprises.get(cle) ?? null, suivi };
  });
}

/** The opening of the module (L4C-3): what he will know how to do, his quoted sentence and its minute, the question « avant ». */
function OuvertureVue({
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
  const { objectifs, citation, avant } = ouverture;
  // The question sits in a boundary whose place never depends on it, so its outcome and its crisis
  // help stay mounted once his answer is stored and the revalidated page no longer poses it.
  const question = (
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
  if (objectifs.length === 0 && !citation) return question;
  return (
    <div className="fx-module-ouverture">
      {objectifs.length > 0 ? (
        <section className="fx-ouverture-objectifs" aria-labelledby="ouverture-titre">
          <h2 id="ouverture-titre" className="fx-h2">
            {COPY['ouverture.objectifs']}
          </h2>
          <ul>
            {objectifs.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {citation ? (
        <figure className="fx-citation fx-ouverture-citation" data-source="video">
          <blockquote>
            <p className="fx-citation-texte">{citation.parole}</p>
          </blockquote>
          <figcaption className="fx-citation-source">
            <span>{COPY['carte.citation.auteur']}</span>
            <span className="fx-chiffre">
              {COPY['ouverture.citation.temps'].replace('{temps}', () => citation.temps)}
            </span>
          </figcaption>
        </figure>
      ) : null}
      {question}
    </div>
  );
}

/** The risk statement, the same in every state: a calm note. */
function Risque() {
  return (
    <section className="fx-risque" aria-labelledby="risque-titre">
      <h2 id="risque-titre" className="fx-risque-titre">
        {COPY['entree.risque.titre']}
      </h2>
      <div className="fx-risque-texte">
        <p>{COPY['entree.risque.texte']}</p>
        <p>{COPY['entree.risque.date']}</p>
      </div>
    </section>
  );
}

/** The light of the entry, as the prototype he chose draws it (visuel/direction.html, the hero). */
const LUMIERE_ENTREE = { horizon: 0.3, chute: 0.52, perle: 0.27 } as const;
/** The smaller light of the card of the module in progress, under « Ton parcours » (the prototype's second drawing). */
const LUMIERE_PARCOURS = { horizon: 0.34, chute: 0.46, perle: 0.2, lignes: 64, halo: 0.8 } as const;

/** The entry. `avant`: he has never chosen the tracking, so « Commencer » leads to « Avant de commencer » first. */
function Entree({
  ou,
  couvertures,
  avant,
}: {
  ou: OuEnEst;
  couvertures: Couvertures;
  avant: boolean;
}) {
  // The chip on the drawing says what the first open module is, read from the stations (the one reader of the
  // publication, visuel p9 §4): « Module 1 · 19 min ».
  const stations = stationsDuParcours(ou);
  const devant = stations.find((s) => s.etat !== 'a-venir');
  const puce = devant
    ? [COPY['rail.module'].replace('{n}', () => String(devant.numero)), devant.meta].join(
        COPY['meta.separateur'],
      )
    : undefined;
  // Style A: the living light across the top replaces the pile of plates and the relief of the
  // sessions. A decor: the chip is said again under « Ton parcours », so the whole scene is hidden from a reader. No
  // plate leaves this screen any more: « Commencer » reaches the module by the default cross-fade of the page.
  return (
    <>
      <section className="fx-heros fx-entree" aria-labelledby="entree-titre">
        <div className="fx-entree-scene" aria-hidden="true">
          <LumiereVivante reglages={LUMIERE_ENTREE} className="fx-entree-dessin" />
          {puce ? <span className="fx-entree-puce">{puce}</span> : null}
        </div>
        <div className="fx-heros-texte">
          <p className="fx-surtitre">{COPY['entree.surtitre']}</p>
          <h1 id="entree-titre" className="fx-titre">
            {COPY['entree.titre']}
          </h1>
          <p className="fx-entree-promesse">
            {COPY['entree.promesse']} {phraseDesModules()}
          </p>
          {avant ? <CommencerAvant /> : <EntreeCommencer cle={CLE_ENTREE} />}
          <p className="fx-chapo">{COPY['entree.texte']}</p>
        </div>
      </section>
      <PromesseVue />
      <MethodeVue methode={methodeDuParcours()} />
      <ParcoursVue
        stations={stationsDuParcours(ou)}
        resume={resumeParcours(ou)}
        couvertures={couvertures.modules}
        lumiere={LUMIERE_PARCOURS}
      />
      <Risque />
    </>
  );
}

/**
 * « Commencer » for a member who has never chosen the tracking (off until he accepts it): a
 * link to the screen « Avant de commencer », which asks it once and then does what « Commencer » does. A link, never a
 * form: it writes nothing, works with no script, and keeps the place and the dress of the button
 * (`.fx-entree .fx-action .fx-btn`).
 */
function CommencerAvant() {
  return (
    <div className="fx-action">
      <Link href="/formation/avant-de-commencer" className="fx-btn">
        {COPY['entree.commencer']}
        <ArrowRight aria-hidden />
      </Link>
    </div>
  );
}

/**
 * The steps he passes without the drawing of the module: it is drawn from the module's objectives, so it could help him
 * while he judges himself.
 */
const SANS_DESSIN: readonly TypeEtape[] = ['auto-evaluation', 'question-libre', 'test-de-notion'];

function ModuleEnCours({
  ou,
  moduleId,
  couvertures,
  noms,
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
  avantTest,
}: {
  ou: OuEnEst;
  moduleId: ModuleId;
  /** The before-test still to ask before the video ; null: no block. */
  avantTest: AvantTestAPoser | null;
  /** His level for the block « Ton niveau » ; null when it could not be read. */
  niveau: VueNiveau | null;
  /** Where he left each video, by its key ; and whether he is followed. */
  reprises: ReadonlyMap<string, number>;
  suivi: boolean;
  /** A review is due: the block « À revoir » under the module. */
  aRevoir: boolean;
  /** « Environ {durée} en tout : la vidéo, la lecture et les questions. », or null. */
  duree: string | null;
  /** The member the gate of the page let in: the block « À revoir » reads his reviews by it. */
  userId: string;
  choix: Choix;
  suiviJamaisChoisi: boolean;
  couvertures: Couvertures;
  /** The legal texts are open: the note of the first free field carries its link (A9). */
  lienTextes: boolean;
  /** His return on his sentence is due: its screen comes first ; null otherwise. */
  seance: Seance | null;
  /** The served cards of this module, in their order (empty when not read). */
  noms: readonly string[];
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
  // D26 (PORT-b): the poster is the module's cover at his step (its ground, then its layers 1 to k), the facade of the
  // video laid on it at every step (« Regarder » before the video, « Revoir » after) ; the thumbnail of each video,
  // small, in the line of its step. L4C-2 and L4C-4: an open step 3 or 4 whose screen is rendered leads to it.
  // L4C-5: the open notion test leads to the end of the module (its own screen, which turns into the mirror after the
  // attempt, D2): the link is there whatever its bank holds, the screen says `test.indisponible` when it is empty.
  const ecrans: Partial<Record<string, string>> = {
    ...(autoEvaluation.length > 0 ? { 'auto-evaluation': '#etape-auto-evaluation' } : {}),
    ...(apres ? { 'question-libre': '#etape-question-libre' } : {}),
    'test-de-notion': adresseFin(moduleId),
  };
  const etapes = etapesDuModule(moduleId, ou, noms).map((e) => {
    const href = e.etat === 'ouverte' ? ecrans[e.type] : undefined;
    return href ? { ...e, href } : e;
  });
  const suivantId = moduleSuivant(moduleId);
  const suivant = suivantId ? stations.find((s) => s.id === suivantId) : undefined;
  // The head names the screen first (its place, its name, its promise), then the
  // poster and the steps under it, the column of the one call beside them on a wide screen ; under both,
  // the drawing across the whole width (no void beside the steps any more), placed by its class
  // (a module without a drawing never moves the column). Each datum said once: the length on the poster, the
  // count at the head of the steps.
  // The video seen, an open step that lives on another page (the written course,
  // the test) is the screen's next gesture: a filled link « Continuer » to the address its line already gives.
  const ailleurs = etapes.find(
    (e) => e.etat === 'ouverte' && (e.type === 'carte' || e.type === 'test-de-notion'),
  );
  const videoVue = etapes.some((e) => e.type === 'video' && e.etat === 'faite');
  const seJuge = etapes.some((e) => e.etat === 'ouverte' && SANS_DESSIN.includes(e.type));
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
  return (
    <>
      <LecteurDuModule
        videos={videosDuModule(moduleId, reprises, suivi)}
        numero={ici.numero}
        apresQuestion={Boolean(ouverture.avant)}
        seance={seance !== null}
        videoVue={videoVue}
        etape={geste}
      >
        {/* The desktop template follows the step open, written by
            the server, so no gesture moves it ; a screen held that waits for its « Continuer » keeps the one it had. */}
        <ModuleAuGabarit
          panneau={panneauDuModule(etapes, seance !== null)}
          className="fx-module"
          titre="module-en-cours-titre"
        >
          <div className="fx-module-tete">
            <BandeDesSept stations={stations} />
            <TitreQuiPrendLeFocus id="module-en-cours-titre" className="fx-titre">
              {ici.nom}
            </TitreQuiPrendLeFocus>
            {ici.promesse ? <p className="fx-chapo fx-module-promesse">{ici.promesse}</p> : null}
            {duree ? <p className="fx-module-duree">{duree}</p> : null}
            {/* B9: right above the poster, in the head so the grid of the screen never moves. */}
            <LigneAvantVideo />
          </div>
          {/* Style A (the cover drawn live): the poster draws the very light of the plate of
              « Avant de commencer », its bead at the step he reached. */}
          <PlaqueQuiVoyage>
            <AfficheVideo couverture={<LumiereDePlaque perle={perleDesEtapes(ici.etapes)} />} />
          </PlaqueQuiVoyage>
          <div className="fx-module-cote">
            <div className="fx-module-action">
              {/* Product decision: before everything, his return ; kept mounted after its write until « Continuer ». */}
              <RetourDeSeanceRetenu module={moduleId} seance={seance} />
              <OuvertureVue
                ouverture={ouverture}
                cleQuestion={cleEtape(moduleId, 'question-libre')}
                lienTextes={lienTextes}
                affichage={affichageAvant}
              />
              {/* While his return is due, the video is not offered (the module opens after it). */}
              {/* Before « Revoir la vidéo », which stays discreet ; its name says the step (WCAG 2.5.3). */}
              {/* Rendered only while it is the one filled button (`boutonPlein`, rank (e)). */}
              {ailleurs?.href ? (
                <LienDeLEtape
                  href={ailleurs.href}
                  nom={COPY['etape.continuer-vers'].replace('{etape}', () => ailleurs.libelle)}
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
              {seance ? null : <BoutonRegarder revoir={videoVue} />}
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
            <section className="fx-bloc fx-module-etapes" aria-labelledby="etapes-titre">
              <div className="fx-etapes-tete">
                <h2 id="etapes-titre" className="fx-h2">
                  {COPY['formation.etapes']}
                </h2>
                <ProgressionModule etapes={ici.etapes} />
              </div>
              <EtapesDuModuleVue etapes={etapes} miniatures={miniaturesDu(couvertures, moduleId)} />
            </section>
          </div>
          {seJuge ? null : <SchemaModule id={moduleId} taille="grand" />}
        </ModuleAuGabarit>
      </LecteurDuModule>
      {aRevoir ? <BlocARevoir userId={userId} /> : null}
      {suivant ? (
        <ModuleSuivantVue station={suivant} couverture={couvertures.modules[suivant.id]} />
      ) : null}
      {niveau ? <NiveauEntree vue={niveau} /> : null}
      <TesChoix choix={choix} suiviJamaisChoisi={suiviJamaisChoisi} />
      <Risque />
    </>
  );
}

/**
 * Every published module done: the waiting screen. It says the module
 * is done, then, only when his sentence is stored and his return is not, his sentence and his return with one
 * gesture, his line ; then the next one comes (no promise to tell him: nothing writes to a member when a module is
 * published) and the way back to the module done. Its numbers come from the data. One filled control at most, his
 * line's: the way back is always calm and after it, acting on his sentence comes before reading again. The order is
 * the same with or without his return, so nothing moves while its boundary holds it. His first cover, and his path.
 */
function Revoir({
  ou,
  couvertures,
  attente,
  attendu,
  revoir,
  choix,
  suiviJamaisChoisi,
  niveau,
}: {
  ou: OuEnEst;
  couvertures: Couvertures;
  attente: Seance | null;
  niveau: VueNiveau | null;
  attendu: ModuleId | null;
  revoir: string | null;
  choix: Choix;
  suiviJamaisChoisi: boolean;
}) {
  const fait = dernierPublie();
  const n = String(numeroAffiche(fait));
  const prochain = moduleSuivant(fait);
  const retour = attendu !== null && attente !== null;
  const etapes = moduleParcours(fait).etapes.length;
  return (
    <>
      <section className="fx-heros" aria-labelledby="module-en-cours-titre">
        <PlaqueQuiVoyage>
          {/* Style A: the very light of the module's poster, its bead at the end of the line (the module is done). */}
          <PlaqueVivante perle={perleDesEtapes({ faites: etapes, total: etapes })} />
        </PlaqueQuiVoyage>
        <div className="fx-heros-texte">
          <TitreQuiPrendLeFocus id="module-en-cours-titre" className="fx-titre">
            {COPY['attente.titre'].replace('{n}', () => n)}
          </TitreQuiPrendLeFocus>
          {/* Always rendered at its place, like the module's: his line stored, the
              revalidated page no longer serves his return, and the boundary keeps « C'est noté. », its focus and its
              crisis help until « Continuer ». */}
          <RetourDeSeanceRetenu
            module={attendu ?? fait}
            seance={retour ? attente : null}
            sansModule={{ fait: numeroAffiche(fait) }}
          />
          {prochain || revoir ? (
            <div>
              {prochain ? (
                <p className="fx-attente-ligne">
                  {COPY['attente.ligne']
                    .replace('{m}', () => String(numeroAffiche(prochain)))
                    .replace('{n}', () => n)}
                </p>
              ) : null}
              {revoir ? (
                <Link href={revoir} className="fx-btn fx-btn-calme">
                  {COPY['nav.formation.revoir.un'].replace('{n}', () => n)}
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
      <ParcoursVue
        stations={stationsDuParcours(ou)}
        resume={resumeParcours(ou)}
        couvertures={couvertures.modules}
      />
      {niveau ? <NiveauEntree vue={niveau} /> : null}
      <TesChoix choix={choix} suiviJamaisChoisi={suiviJamaisChoisi} />
      <Risque />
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
