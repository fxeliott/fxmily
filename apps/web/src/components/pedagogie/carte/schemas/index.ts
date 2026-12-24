import type { ComponentType } from 'react';

import type { SchemaProps } from './commun';
import { Schema as DeuxFaconsDeJugerUnePerte } from './deux-facons-de-juger-une-perte';
import { Schema as CinqProfils } from './cinq-profils';
import { Schema as LaChaineDuBesoin } from './la-chaine-du-besoin';
import { Schema as PlacementOuTrading } from './placement-ou-trading';
import { Schema as CeluiQuiAAnalyseEtToi } from './celui-qui-a-analyse-et-toi';
import { Schema as QuatreCases } from './quatre-cases';
import { Schema as CeQuiPeutPartir } from './ce-qui-peut-partir';
import { Schema as SimulateurRisque } from './simulateur-risque';
import { Schema as AnalogieCarte3 } from './analogie-carte-3';
import { Schema as FaitCarte6 } from './fait-carte-6';
import { Schema as VingtAvenirs } from './vingt-avenirs';
import { Schema as CompareLesPoussees } from './compare-les-poussees';
import { Schema as CoupDOeil } from './coup-d-oeil';
import { Schema as DeuxTraces } from './deux-traces';
import { Schema as DireNon } from './dire-non';
import { Schema as AlerteSurTaZone } from './alerte-sur-ta-zone';
import { Schema as AnalogieCliquet } from './analogie-cliquet';
import { Schema as BaisseAMesurer } from './baisse-a-mesurer';
import { Schema as BaseDuLendemain } from './base-du-lendemain';
import { Schema as CalendrierTrenteJours } from './calendrier-trente-jours';
import { Schema as CheminDUnRetrait } from './chemin-d-un-retrait';
import { Schema as CompteurDuJour } from './compteur-du-jour';
import { Schema as DroitePuisEscalier } from './droite-puis-escalier';
import { Schema as EcartDebutFinCorrection } from './ecart-debut-fin-correction';
import { Schema as EcartDevientMeche } from './ecart-devient-meche';
import { Schema as EscalierDuChallenge } from './escalier-du-challenge';
import { Schema as MemeRisqueDeuxStops } from './meme-risque-deux-stops';
import { Schema as PlancherQuiSuit } from './plancher-qui-suit';
import { Schema as PoseTaZone } from './pose-ta-zone';
import { Schema as PousseePuisCorrection } from './poussee-puis-correction';
import { Schema as PousseeReportee } from './poussee-reportee';
import { Schema as ReglesCoteACote } from './regles-cote-a-cote';
import { Schema as ReglesFundingPips } from './regles-funding-pips';
import { Schema as ReglesThe5ers } from './regles-the5ers';
import { Schema as RespirationDuMarche } from './respiration-du-marche';
import { Schema as RayonOuLigne } from './rayon-ou-ligne';
import { Schema as RouteDesPommes } from './route-des-pommes';
import { Schema as RsiDivergence } from './rsi-divergence';
import { Schema as TableauDeuxCamps } from './tableau-deux-camps';
import { Schema as TerrainPuisStrategie } from './terrain-puis-strategie';
import { Schema as TonRisque } from './ton-risque';
import { Schema as UneBougie } from './une-bougie';
import { Schema as Trier } from './trier';
import { Schema as TroisDoubleBottoms } from './trois-double-bottoms';
import { Schema as UnStopPlusLarge } from './un-stop-plus-large';
import { Schema as RefRobinhoodConfettis } from './ref-robinhood-confettis';
import { Schema as RefBns2015 } from './ref-bns-2015';
import { Schema as RefResultingSuperBowl } from './ref-resulting-super-bowl';
import { Schema as RefKrach1987 } from './ref-krach-1987';
import { Schema as RefBoeing299 } from './ref-boeing-299';
import { Schema as RefReminiscences } from './ref-reminiscences';
import { Schema as RefPluieCircuit } from './ref-pluie-circuit';

/**
 * The registry of the drawn schemas, one id, one file. The eight ids of the
 * cards' schema blocks ; `simulateur-risque` for the simulator block of cards 5 and 7 ;
 * `analogie-carte-3` drawn inside the analogy of card 3 ; `fait-carte-6` for the ESMA fact of card 6. An id absent
 * from here renders the stand-in of commun.tsx.
 */
export type RegistreSchemas = Readonly<Record<string, ComponentType<SchemaProps>>>;

/** The id of the drawing a block asks for, as the card screen resolves it ; '' when it names none. */
export function idDuDessin(type: string, attributs: Readonly<Record<string, string>>): string {
  return attributs['id'] ?? (type === 'simulateur' ? 'simulateur-risque' : '');
}

export const REGISTRE: RegistreSchemas = {
  'deux-facons-de-juger-une-perte': DeuxFaconsDeJugerUnePerte,
  'cinq-profils': CinqProfils,
  'la-chaine-du-besoin': LaChaineDuBesoin,
  'placement-ou-trading': PlacementOuTrading,
  'celui-qui-a-analyse-et-toi': CeluiQuiAAnalyseEtToi,
  'quatre-cases': QuatreCases,
  'ce-qui-peut-partir': CeQuiPeutPartir,
  'simulateur-risque': SimulateurRisque,
  'analogie-carte-3': AnalogieCarte3,
  'fait-carte-6': FaitCarte6,
  // « Un passé, vingt avenirs », the exercise of card 7 (its chart library fetched on demand).
  'vingt-avenirs': VingtAvenirs,
  // « Ta définition se corrige » (module 4): the two shapes he drew by hand, point for point.
  'deux-traces': DeuxTraces,
  // « Dire non », the refusals, before the replay report of module 5.
  'dire-non': DireNon,
  'alerte-sur-ta-zone': AlerteSurTaZone,
  'analogie-cliquet': AnalogieCliquet,
  'baisse-a-mesurer': BaisseAMesurer,
  'base-du-lendemain': BaseDuLendemain,
  'calendrier-trente-jours': CalendrierTrenteJours,
  'chemin-d-un-retrait': CheminDUnRetrait,
  // « La perte du jour » (module 3): the margin of one day, light between the equity and the level, after the exercise.
  'compteur-du-jour': CompteurDuJour,
  'droite-puis-escalier': DroitePuisEscalier,
  'ecart-debut-fin-correction': EcartDebutFinCorrection,
  'ecart-devient-meche': EcartDevientMeche,
  'escalier-du-challenge': EscalierDuChallenge,
  'meme-risque-deux-stops': MemeRisqueDeuxStops,
  // « Le plancher qui suit » (module 3): four evenings, three floors chosen with a button, after the exercise.
  'plancher-qui-suit': PlancherQuiSuit,
  // « Ta zone se pose sur les clôtures » (module 5): the two edges of a zone, on markets made on the spot.
  'pose-ta-zone': PoseTaZone,
  'poussee-puis-correction': PousseePuisCorrection,
  'poussee-reportee': PousseeReportee,
  'regles-cote-a-cote': ReglesCoteACote,
  'regles-funding-pips': ReglesFundingPips,
  'regles-the5ers': ReglesThe5ers,
  'respiration-du-marche': RespirationDuMarche,
  'route-des-pommes': RouteDesPommes,
  // « Le RSI, surachat et survente » (module 2): the price and its RSI computed on it, two views.
  'rsi-divergence': RsiDivergence,
  // « Rayon horizontal et favoris » (module 2): the same level, by the line or by the ray.
  'rayon-ou-ligne': RayonOuLigne,
  'tableau-deux-camps': TableauDeuxCamps,
  'terrain-puis-strategie': TerrainPuisStrategie,
  // « Ton risque avant d'entrer » (module 5): HIS number after 5 or 10 losses in a row, and the line of his daily limit.
  'ton-risque': TonRisque,
  // « Coup d'œil » (module 4): he names the shape of markets made on the spot, the answer is drawn on the chart.
  'coup-d-oeil': CoupDOeil,
  // « Les vendeurs s'essoufflent » (module 4): three pushes, their size and their shape, on markets made on the spot.
  'compare-les-poussees': CompareLesPoussees,
  // « Une bougie en quatre prix » (module 2, its first card): one hour of price, and the candle it leaves.
  'une-bougie': UneBougie,
  // « Trier » (prop firms, TradingView): one element at a time into its case, the why at once ; the paper without script.
  trier: Trier,
  'trois-double-bottoms': TroisDoubleBottoms,
  'un-stop-plus-large': UnStopPlusLarge,
  // The drawn references everybody knows (V17), in the frame of ref-cadre.tsx: four of module 1, four of module 4.
  'ref-robinhood-confettis': RefRobinhoodConfettis,
  'ref-bns-2015': RefBns2015,
  'ref-resulting-super-bowl': RefResultingSuperBowl,
  'ref-krach-1987': RefKrach1987,
  'ref-boeing-299': RefBoeing299,
  'ref-reminiscences': RefReminiscences,
  'ref-pluie-circuit': RefPluieCircuit,
};
