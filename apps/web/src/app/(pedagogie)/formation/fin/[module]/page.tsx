import { notFound } from 'next/navigation';

import {
  CorrectionsDuTest,
  MiroirDuModule,
  TestDeNotion,
} from '@/components/pedagogie/fin-du-module';
import { ControleDuModule } from '@/components/pedagogie/controle-du-module';
import { GainDuMoment } from '@/components/pedagogie/gain-du-moment';

import '../../maitrises/maitrises.css';
import { TitreQuiPrendLeFocus } from '@/components/pedagogie/titre-qui-prend-le-focus';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { carteDeLaNotion } from '@/lib/pedagogie/carte-de-la-notion';
import { AvantApres } from '@/components/pedagogie/avant-test';
import { lireAvantApres, type LigneAvantApres } from '@/lib/pedagogie/avant-test';
import { itemsDuTest, type ItemServi } from '@/lib/pedagogie/banques';
import { lireChoix } from '@/lib/pedagogie/changer-preference';
import type { VerdictObjectif } from '@/lib/pedagogie/controle';
import { lireBornesDuTest, lireControleDuModule } from '@/lib/pedagogie/controle-lecture';
import { lireGains } from '@/lib/pedagogie/maitrises-lecture';
import type { GainGarde } from '@/lib/pedagogie/maitrises-vue';
import { COPY } from '@/lib/pedagogie/copy';
import { empreinteEnonce } from '@/lib/pedagogie/empreinte';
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
import { MODULES, numeroAffiche, type ModuleId } from '@/lib/pedagogie/parcours';
import { enonceStockable } from '@/lib/pedagogie/question-libre';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import {
  etapesDuModule,
  lienVideo,
  moduleSuivant,
  moduleSuivantPublie,
  stationsDuParcours,
} from '@/lib/pedagogie/vue-parcours';

type Vue =
  | { readonly type: 'test'; readonly items: readonly ItemServi[] }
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
 */
export default async function FinDuModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { userId } = await accesFormation();
  const { module } = await params;
  if (!(MODULES as readonly string[]).includes(module)) notFound();
  const id = module as ModuleId;
  let vue: Vue | null = null;
  let gain: Gain | null = null;
  let nom = '';
  try {
    const lu = await lireOuEnEst(userId);
    const ou = ouEnEst(lu, new Date());
    nom = stationsDuParcours(ou).find((s) => s.id === id)?.nom ?? '';
    const etapes = etapesDuModule(id, ou);
    const derniere = derniereEtape(id);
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
      // The cards he crossed, read in the journal already read here: a link only toward a card he read.
      const faites = faitsDepuisJournal(lu.journal).sousUnites;
      vue = {
        type: 'miroir',
        // A wrong answer carries the card of its notion, read in the cards already read here (no query more).
        // The notion itself stays on the server: no component of the browser reads it.
        // Right or wrong, each minute leads to the video at that minute (computed, no query more).
        corrections: corrections.map(({ notionId, ...c }) => {
          const v = { ...c, video: lienVideo(id, c.ancre) };
          return c.reussie || !notionId
            ? v
            : { ...v, carte: carteDeLaNotion(id, cartes, notionId, c.ancre, faites) };
        }),
        // Read as the formation page reads it: stopped, nothing comes back, the promise would lie.
        revisionsActives: !choix.revisionsArretees,
        miroir: await miroirDuModule(userId, id, lecons),
        controle: await controleDuModule(userId, id, lecons),
        illustration: momentFortDe(ix, id, 'miroir'),
        avantApres: await avantApresSansPanne(userId, id),
      };
      gain = await gainSansPanne(userId, id);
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
            cleEtape={cleEtape(id, 'test-de-notion')}
            affichage={jetonOuRien(userId, CIBLES.test(cleEtape(id, 'test-de-notion')))}
          />
        ) : (
          <>
            <CorrectionsDuTest
              corrections={vue.corrections}
              revisionsActives={vue.revisionsActives}
            />
            {/* Its own section before the mirror, so the mirror stays « sans note ». */}
            <ControleDuModule
              verdicts={vue.controle}
              evaluations={vue.miroir.evaluations}
              revisionsActives={vue.revisionsActives}
            />
            {/* What his last series won, between the check and the mirror ; nothing when it won nothing. */}
            {gain ? <GainDuMoment gains={gain.gains} serie={gain.serie} /> : null}
            {/* His before beside his after, judged now on the bank served ; nothing without a line. */}
            <AvantApres lignes={vue.avantApres} />
            {/* Both fields show with this page (the mirror is rendered once the test is sent). */}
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
              suite={suivant || prochain ? '/formation' : null}
              arrive={prochain ? numeroAffiche(prochain) : null}
              illustration={vue.illustration}
            />
          </>
        )}
      </section>
    </main>
  );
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
