import type { ComponentType } from 'react';

import type { SchemaProps } from './commun';
import { Schema as DeuxFaconsDeJugerUnePerte } from './deux-facons-de-juger-une-perte';
import { Schema as CinqProfils } from './cinq-profils';
import { Schema as LaChaineDuBesoin } from './la-chaine-du-besoin';
import { Schema as PlacementOuTrading } from './placement-ou-trading';
import { Schema as CeluiQuiAAnalyseEtToi } from './celui-qui-a-analyse-et-toi';
import { Schema as QuatreCases } from './quatre-cases';
import { Schema as CeQuiPeutPartir } from './ce-qui-peut-partir';
import { Schema as LaGrilleDesDixQuestions } from './la-grille-des-dix-questions';
import { Schema as SimulateurRisque } from './simulateur-risque';
import { Schema as AnalogieCarte3 } from './analogie-carte-3';
import { Schema as FaitCarte6 } from './fait-carte-6';
import { Schema as VingtAvenirs } from './vingt-avenirs';
import { Schema as AlerteSurTaZone } from './alerte-sur-ta-zone';
import { Schema as AnalogieCliquet } from './analogie-cliquet';
import { Schema as BaisseAMesurer } from './baisse-a-mesurer';
import { Schema as BaseDuLendemain } from './base-du-lendemain';
import { Schema as CalendrierTrenteJours } from './calendrier-trente-jours';
import { Schema as CheminDUnRetrait } from './chemin-d-un-retrait';
import { Schema as DroitePuisEscalier } from './droite-puis-escalier';
import { Schema as EcartDebutFinCorrection } from './ecart-debut-fin-correction';
import { Schema as EcartDevientMeche } from './ecart-devient-meche';
import { Schema as EscalierDuChallenge } from './escalier-du-challenge';
import { Schema as MemeRisqueDeuxStops } from './meme-risque-deux-stops';
import { Schema as PousseeReportee } from './poussee-reportee';
import { Schema as ReglesCoteACote } from './regles-cote-a-cote';
import { Schema as ReglesFundingPips } from './regles-funding-pips';
import { Schema as ReglesThe5ers } from './regles-the5ers';
import { Schema as RespirationDuMarche } from './respiration-du-marche';
import { Schema as RouteDesPommes } from './route-des-pommes';
import { Schema as TableauDeuxCamps } from './tableau-deux-camps';
import { Schema as TerrainPuisStrategie } from './terrain-puis-strategie';
import { Schema as TroisDoubleBottoms } from './trois-double-bottoms';
import { Schema as UnStopPlusLarge } from './un-stop-plus-large';
import { Schema as RefRobinhoodConfettis } from './ref-robinhood-confettis';
import { Schema as RefBns2015 } from './ref-bns-2015';
import { Schema as RefMadoffCourbe } from './ref-madoff-courbe';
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
  'la-grille-des-dix-questions': LaGrilleDesDixQuestions,
  'simulateur-risque': SimulateurRisque,
  'analogie-carte-3': AnalogieCarte3,
  'fait-carte-6': FaitCarte6,
  // « Un passé, vingt avenirs », the exercise of card 7 (its chart library fetched on demand).
  'vingt-avenirs': VingtAvenirs,
  'alerte-sur-ta-zone': AlerteSurTaZone,
  'analogie-cliquet': AnalogieCliquet,
  'baisse-a-mesurer': BaisseAMesurer,
  'base-du-lendemain': BaseDuLendemain,
  'calendrier-trente-jours': CalendrierTrenteJours,
  'chemin-d-un-retrait': CheminDUnRetrait,
  'droite-puis-escalier': DroitePuisEscalier,
  'ecart-debut-fin-correction': EcartDebutFinCorrection,
  'ecart-devient-meche': EcartDevientMeche,
  'escalier-du-challenge': EscalierDuChallenge,
  'meme-risque-deux-stops': MemeRisqueDeuxStops,
  'poussee-reportee': PousseeReportee,
  'regles-cote-a-cote': ReglesCoteACote,
  'regles-funding-pips': ReglesFundingPips,
  'regles-the5ers': ReglesThe5ers,
  'respiration-du-marche': RespirationDuMarche,
  'route-des-pommes': RouteDesPommes,
  'tableau-deux-camps': TableauDeuxCamps,
  'terrain-puis-strategie': TerrainPuisStrategie,
  'trois-double-bottoms': TroisDoubleBottoms,
  'un-stop-plus-large': UnStopPlusLarge,
  // The drawn references everybody knows (V17), in the frame of ref-cadre.tsx: four of module 1, four of module 4.
  'ref-robinhood-confettis': RefRobinhoodConfettis,
  'ref-bns-2015': RefBns2015,
  'ref-madoff-courbe': RefMadoffCourbe,
  'ref-resulting-super-bowl': RefResultingSuperBowl,
  'ref-krach-1987': RefKrach1987,
  'ref-boeing-299': RefBoeing299,
  'ref-reminiscences': RefReminiscences,
  'ref-pluie-circuit': RefPluieCircuit,
};
