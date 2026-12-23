import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import {
  CorrectionsDuTest,
  MiroirDuModule,
  TestDeNotion,
} from '@/components/pedagogie/fin-du-module';
import { ControleDuModule } from '@/components/pedagogie/controle-du-module';
import {
  EcranDeLaFin,
  FinEnScene,
  LeTempsDeLaFin,
  type EcranFin,
} from '@/components/pedagogie/fin-en-scene';
import { GainDuMoment } from '@/components/pedagogie/gain-du-moment';

import '../../maitrises/maitrises.css';
import '../fin.css';
import { BrouillonsDuMembre } from '@/components/pedagogie/brouillon-onglet';
import { TitreQuiPrendLeFocus } from '@/components/pedagogie/titre-qui-prend-le-focus';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { carteDeLaNotion } from '@/lib/pedagogie/carte-de-la-notion';
import { AvantApres } from '@/components/pedagogie/avant-test';
import { lireAvantApres, type LigneAvantApres } from '@/lib/pedagogie/avant-test';
import { itemsDuTest, type ItemServi } from '@/lib/pedagogie/banques';
import { ecranSuivi, lireChoix } from '@/lib/pedagogie/changer-preference';
import type { VerdictObjectif } from '@/lib/pedagogie/controle';
import { lireBornesDuTest, lireControleDuModule } from '@/lib/pedagogie/controle-lecture';
import { archeDuControle, placesDuModule } from '@/lib/pedagogie/fin-en-arche';
import { lireGains } from '@/lib/pedagogie/maitrises-lecture';
import { gainsDuMoment, type GainGarde } from '@/lib/pedagogie/maitrises-vue';
import { COPY } from '@/lib/pedagogie/copy';
import { empreinteEnonce, nomDesBrouillons } from '@/lib/pedagogie/empreinte';
import { epreuveAttend } from '@/lib/pedagogie/epreuve/questions';
import { cleEtape } from '@/lib/pedagogie/evenements';
import { faitsDepuisJournal, lireOuEnEst, ouEnEst } from '@/lib/pedagogie/faits';
import {
  cleLettre,
  cleSiAlors,
  correctionsDuDernierTest,
  derniereEtape,
  miroirDuModule,
  MOMENT_LETTRE,
  MOMENT_SI_ALORS,
  type CorrectionVue,
  type Miroir,
} from '@/lib/pedagogie/fin-du-module';
import {
  lireIllustrations,
  momentFortDe,
  type CouvertureServie,
} from '@/lib/pedagogie/illustrations';
import { CIBLES, jetonOuRien } from '@/lib/pedagogie/jeton-affichage';
import type { Lecon } from '@/lib/pedagogie/lecon/schema';
import { cartesServies, type CarteServie } from '@/lib/pedagogie/lecons';
import { adresseCompteRendu } from '@/lib/pedagogie/compte-rendu';
import { MODULES, numeroAffiche, type ModuleId } from '@/lib/pedagogie/parcours';
import { enonceStockable } from '@/lib/pedagogie/question-libre';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import {
  adresseEpreuve,
  etapesDuModule,
  lienVideo,
  moduleSuivant,
  moduleSuivantPublie,
  stationsDuParcours,
} from '@/lib/pedagogie/vue-parcours';

type Vue =
  | { readonly type: 'test'; readonly items: readonly ItemServi[] }
  | {
      /** Modules 4 and 5, the test tried and the report still to write: his corrections now, the mirror after it. */
      readonly type: 'corrections';
      readonly corrections: readonly CorrectionVue[];
      readonly revisionsActives: boolean;
    }
  | {
      readonly type: 'miroir';
      readonly corrections: readonly CorrectionVue[];
      /** His reviews active: a right guess at his test is told it comes back (K2C §1) ; stopped, never. */
      readonly revisionsActives: boolean;
      readonly miroir: Miroir;
      /** « acquis » or « pas encore » for each objective his served cards carry. */
      readonly controle: readonly VerdictObjectif[];
      readonly illustration: CouvertureServie | null;
      /** His choices before the video beside his answers at the test ; empty: no block. */
      readonly avantApres: readonly LigneAvantApres[];
    };

/**
 * The end of a module (L4C-5 then L4C-6, D2), reached by the link of its open notion test on the module screen. While the
 * test is open: the test, its items in the four-field projection (`itemsDuTest`), nothing of an answer before the
 * attempt. Once the last step of the chain is submitted (the test, tried even failed, for module 1): the corrections of
 * his last series read from the rows kept, then the mirror, then « la suite » toward the module screen, where the next
 * module is now open. The action revalidates `/formation` and its layout: this same address renders the second state
 * from the server, so the corrections never live only in the browser. Any other state of the module: `notFound()`.
 * A module with an exam asks its questions there: while it waits for him, at its questions or in the middle, this address sends
 * him to it, before anything of his answers is read.
 */
export default async function FinDuModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { userId } = await accesFormation();
  const { module } = await params;
  if (!(MODULES as readonly string[]).includes(module)) notFound();
  const id = module as ModuleId;
  if (await attendSonEpreuve(userId, id)) redirect(adresseEpreuve(id));
  let vue: Vue | null = null;
  let gain: Gain | null = null;
  let nom = '';
  try {
    const lu = await lireOuEnEst(userId);
    const ou = ouEnEst(lu, new Date());
    nom = stationsDuParcours(ou).find((s) => s.id === id)?.nom ?? '';
    const etapes = etapesDuModule(id, ou);
    const derniere = derniereEtape(id);
    // The cards he crossed, read in the journal already read here: a link only toward a card he read.
    const faites = faitsDepuisJournal(lu.journal).sousUnites;
    // A wrong answer carries the card of its notion, read in the cards already read here (no query more).
    // The notion itself stays on the server: no component of the browser reads it.
    // Right or wrong, each minute leads to the video at that minute (computed, no query more).
    const vues = (
      corrections: Awaited<ReturnType<typeof correctionsDuDernierTest>>,
      cartes: readonly CarteServie[],
    ): readonly CorrectionVue[] =>
      corrections.map(({ notionId, ...c }) => {
        const v = { ...c, video: lienVideo(id, c.ancre) };
        return c.reussie || !notionId
          ? v
          : { ...v, carte: carteDeLaNotion(id, cartes, notionId, c.ancre, faites) };
      });
    if (etapes.some((e) => e.type === 'test-de-notion' && e.etat === 'ouverte')) {
      vue = { type: 'test', items: await itemsDuTest(id, userId) };
    } else if (etapes.some((e) => e.type === derniere && e.etat === 'faite')) {
      const [corrections, cartes, ix, choix] = await Promise.all([
        correctionsDuDernierTest(userId, id),
        cartesDuModule(id),
        lireIllustrations(),
        lireChoix(userId),
      ]);
      const lecons = cartes.map((c) => c.lecon);
      vue = {
        type: 'miroir',
        corrections: vues(corrections, cartes),
        // Read as the formation page reads it: stopped, nothing comes back, the promise would lie.
        revisionsActives: !choix.revisionsArretees,
        miroir: await miroirDuModule(userId, id, lecons),
        controle: await controleDuModule(userId, id, lecons),
        illustration: momentFortDe(ix, id, 'miroir'),
        avantApres: await avantApresSansPanne(userId, id),
      };
      gain = await gainSansPanne(userId, id);
    } else if (etapes.some((e) => e.type === 'compte-rendu' && e.etat === 'ouverte')) {
      // A correction is worth most right after the answer: shown before the report, never held back by it.
      const [corrections, cartes, choix] = await Promise.all([
        correctionsDuDernierTest(userId, id),
        cartesDuModule(id),
        lireChoix(userId),
      ]);
      vue = {
        type: 'corrections',
        corrections: vues(corrections, cartes),
        revisionsActives: !choix.revisionsArretees,
      };
    }
  } catch (err) {
    // The barrier of the home and of the card screen: reported by its name, the page fails on an error that carries
    // nothing of the member.
    rapporterErreur('formation.fin', err);
    throw new Error('formation.fin');
  }
  if (!vue) notFound();
  const enonce = enonceStockable(COPY['miroir.si-alors.question']);
  const enonceLettre = enonceStockable(COPY['miroir.lettre.question']);
  if (!enonce || !enonceLettre) throw new Error('formation.fin');
  // « La suite » only toward a published module ; otherwise the way back to the formation
  // and the line that says the next one comes (its number). Never a link toward a module to come.
  const suivant = moduleSuivantPublie(id);
  const prochain = suivant ? null : moduleSuivant(id);
  const apres = suivant ?? prochain;
  const suite = apres ? '/formation' : null;
  const gagne = gain !== null && gainsDuMoment(gain.gains, gain.serie).length > 0;
  const arche =
    vue.type === 'miroir' ? archeDuControle(vue.controle, vue.miroir.evaluations) : null;
  // The screens of this end, in the order of the page ; a section with nothing to say has none.
  const ecrans: readonly EcranFin[] =
    vue.type === 'miroir'
      ? [
          ...(arche ? (['controle'] as const) : []),
          ...(gagne ? (['gain'] as const) : []),
          ...(vue.avantApres.length > 0 ? (['avant'] as const) : []),
          ...(vue.miroir.lettreRendue ? (['lettre-rendue'] as const) : []),
          ...(vue.miroir.palier ? (['palier'] as const) : []),
          'miroir',
          'si-alors',
          ...(vue.miroir.lettre ? (['lettre'] as const) : []),
          'fait',
          ...(apres ? (['suivant'] as const) : []),
        ]
      : [];
  return (
    <main className="fx-page">
      {/* Never the module screen's grid, whose 360 px column
          held the test, the corrections and the mirror at 1024 px and wider ; the end composes its own full width. */}
      <section className="fx-fin" aria-labelledby="fin-titre">
        <TitreQuiPrendLeFocus id="fin-titre" className="fx-titre">
          {nom}
        </TitreQuiPrendLeFocus>
        {vue.type === 'test' ? (
          <TestDeNotion
            items={vue.items}
            suivi={(await ecranSuivi(userId)) ? cleEtape(id, 'test-de-notion') : undefined}
            cleEtape={cleEtape(id, 'test-de-notion')}
            // His own draft on a shared tab, by a name that says nothing of him.
            membre={nomDesBrouillons(userId)}
            affichage={jetonOuRien(userId, CIBLES.test(cleEtape(id, 'test-de-notion')))}
          />
        ) : vue.type === 'corrections' ? (
          <>
            <CorrectionsDuTest
              corrections={vue.corrections}
              revisionsActives={vue.revisionsActives}
            />
            <p className="fx-chapo">{COPY['compte-rendu.depuis-le-test']}</p>
            <Link className="fx-btn" href={adresseCompteRendu(id)}>
              {COPY['etape.type.compte-rendu']}
            </Link>
          </>
        ) : (
          <>
            <CorrectionsDuTest
              corrections={vue.corrections}
              revisionsActives={vue.revisionsActives}
            />
            {/* Both fields show with this page (the mirror is rendered once the test is sent). */}
            <BrouillonsDuMembre nom={nomDesBrouillons(userId)}>
              {/* The same sections, one after the other on the page, or one at a time in the room of the arch. */}
              <FinEnScene
                module={id}
                numero={numeroAffiche(id)}
                nom={nom}
                ecrans={ecrans}
                aFaire={vue.miroir.siAlors === null}
                crise={vue.miroir.niveau !== null}
                phrase={vue.miroir.siAlors}
                apres={
                  apres
                    ? {
                        nom: COPY[`module.${apres}.nom`],
                        promesse:
                          (COPY as Readonly<Record<string, string>>)[`module.${apres}.promesse`] ??
                          null,
                        numero: numeroAffiche(apres),
                        publie: suivant !== null,
                        places: placesDuModule(apres),
                      }
                    : null
                }
                suite={suite}
              >
                {/* Its own section before the mirror, so the mirror stays « sans note ». */}
                <EcranDeLaFin
                  nom="controle"
                  vue={arche?.vue ?? null}
                  noms={arche?.noms}
                  premiere={arche?.premiere ?? 0}
                  liste=".fx-controle-ligne"
                  titre={COPY['miroir.auto-evaluation'].split(', ')[0]}
                  dit={arche?.vue.quoi === 'controle' ? COPY['fin.contour'] : undefined}
                >
                  <ControleDuModule
                    verdicts={vue.controle}
                    evaluations={vue.miroir.evaluations}
                    revisionsActives={vue.revisionsActives}
                  />
                </EcranDeLaFin>
                {/* What his last series won, between the check and the mirror ; nothing when it won nothing. */}
                <EcranDeLaFin
                  nom="gain"
                  vue={{ quoi: 'gain' }}
                  titre={COPY['maitrises.gain.titre']}
                >
                  {gain ? <GainDuMoment gains={gain.gains} serie={gain.serie} /> : null}
                </EcranDeLaFin>
                {/* His before beside his after, judged now on the bank served ; nothing without a line. */}
                <EcranDeLaFin
                  nom="avant"
                  vue={{
                    quoi: 'avant',
                    lignes: vue.avantApres.map((l) => ({
                      avant: l.avantJuste,
                      apres: l.apresJuste,
                    })),
                  }}
                  noms={vue.avantApres.map((l) => l.enonce)}
                  liste=".fx-avant-apres-liste > li"
                  titre={COPY['avant-apres.titre']}
                >
                  <LeTempsDeLaFin />
                  <AvantApres lignes={vue.avantApres} />
                </EcranDeLaFin>
                <MiroirDuModule
                  module={id}
                  miroir={vue.miroir}
                  siAlors={{
                    enonce,
                    enonceVu: empreinteEnonce(enonce),
                    affichage: jetonOuRien(userId, CIBLES.ecrit(cleSiAlors(id), MOMENT_SI_ALORS)),
                  }}
                  lettre={{
                    enonce: enonceLettre,
                    enonceVu: empreinteEnonce(enonceLettre),
                    affichage: jetonOuRien(userId, CIBLES.ecrit(cleLettre(id), MOMENT_LETTRE)),
                  }}
                  suite={suite}
                  arrive={prochain ? numeroAffiche(prochain) : null}
                  illustration={vue.illustration}
                />
              </FinEnScene>
            </BrouillonsDuMembre>
          </>
        )}
      </section>
    </main>
  );
}

/** A failed read never opens his corrections early: reported by its name, the page fails as it does for the rest. */
async function attendSonEpreuve(userId: string, module: ModuleId): Promise<boolean> {
  try {
    return await epreuveAttend(userId, module);
  } catch (err) {
    rapporterErreur('formation.fin', err);
    throw new Error('formation.fin');
  }
}

/**
 * The served cards of the module, for the questions and objectives of its mirror and the card of a wrong answer (lot
 * A2b) ; refused, the mirror says them absent and no correction carries a link.
 */
async function cartesDuModule(module: ModuleId): Promise<readonly CarteServie[]> {
  try {
    return await cartesServies(module);
  } catch (err) {
    rapporterErreur('formation.fin.cartes', err);
    return [];
  }
}

type Gain = {
  readonly gains: readonly GainGarde[];
  readonly serie: { readonly debut: Date; readonly fin: Date } | null;
};

/** His stored gains and the window of his last series ; a failed read never takes the page down: no block, reported. */
async function gainSansPanne(userId: string, module: ModuleId): Promise<Gain | null> {
  try {
    const [gains, serie] = await Promise.all([lireGains(userId), lireBornesDuTest(userId, module)]);
    return { gains, serie };
  } catch (err) {
    rapporterErreur('formation.maitrises', err);
    return null;
  }
}

/** The check of the module ; a failed read is reported, the end shows the test and the mirror. */
async function controleDuModule(
  userId: string,
  module: ModuleId,
  lecons: readonly Lecon[],
): Promise<readonly VerdictObjectif[]> {
  try {
    return await lireControleDuModule(userId, module, lecons);
  } catch (err) {
    rapporterErreur('formation.fin.controle', err);
    return [];
  }
}

/** His before and after ; a failed read is reported, the end shows without the block. */
async function avantApresSansPanne(
  userId: string,
  module: ModuleId,
): Promise<readonly LigneAvantApres[]> {
  try {
    return await lireAvantApres(userId, module);
  } catch (err) {
    rapporterErreur('formation.fin.avant-test', err);
    return [];
  }
}
