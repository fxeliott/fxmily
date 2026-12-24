/**
 * Observable learning objectives of the path.
 *
 * contrat : REGLES §8 quinquies ② (an objective opens on an observable verb ; the verb commands the
 * form of the item and its corrector), §8 (forbidden verbs), §1 D13 (the member aimed at), D9
 * (replay reports are corrected by Eliott, never by the AI).
 *
 * Each objective is the single source of its id `<module>.<slug>`: the notion tests,
 * the exercise sheets (`exercices/<module>-<slug>.md`) and the replay report cite this
 * id, never another spelling. Notions are ids frozen by phase 02 in `contenu@/notions/*.json`; the
 * phase 03 gate checks each one exists there (CI has no private content, the unit tests cannot).
 * Only `import type` here: the gate loads this file with Node's type stripping.
 */
import type { ModuleId } from './parcours';

/** The member aimed at: a beginner who has already touched trading. */
export const NIVEAU_VISE = 'debutant-ayant-touche' as const;

/** Forms of evaluation and their corrector (REGLES §8 quinquies ②). */
export const FORMES = ['test-de-notion', 'compte-rendu', 'question-libre'] as const;
export type Forme = (typeof FORMES)[number];
export const CORRECTEUR: Readonly<Record<Forme, 'deterministe' | 'eliott' | 'aucun'>> = {
  'test-de-notion': 'deterministe',
  'compte-rendu': 'eliott',
  'question-libre': 'aucun',
};

/**
 * Closed list of observable verbs and the form each one commands. The first three rows are the
 * table of REGLES §8 quinquies ② ; `rediger`, `tracer`, `placer`, `comparer`, `decrire`, `estimer`
 * are the product's reading of the verbs that table lists without a row:
 * placing or tracing on a chart needs a capture, which only Eliott reads.
 */
export const VERBES = {
  identifier: 'test-de-notion',
  classer: 'test-de-notion',
  calculer: 'test-de-notion',
  appliquer: 'test-de-notion',
  justifier: 'compte-rendu',
  construire: 'compte-rendu',
  corriger: 'compte-rendu',
  tracer: 'compte-rendu',
  placer: 'compte-rendu',
  rediger: 'question-libre',
  comparer: 'question-libre',
  decrire: 'question-libre',
  estimer: 'question-libre',
} as const satisfies Readonly<Record<string, Forme>>;
export type Verbe = keyof typeof VERBES;

/**
 * Rule R2: the verbs whose proof is a capture of the chart that only Eliott reads. Writing never
 * replaces that capture, and the replay report that carries it is not built: the check holds such an objective at
 * « pas encore » whatever the test and the written answers say (controle.ts `attendLeCompteRendu`), until that report
 * exists and the check reads it.
 */
export const VERBES_A_CAPTURE: readonly Verbe[] = ['placer', 'tracer'];

/** Cognitive process (Krathwohl 2002, revised taxonomy). */
export const PROCESSUS = [
  'se-souvenir',
  'comprendre',
  'appliquer',
  'analyser',
  'evaluer',
  'creer',
] as const;
/** Kind of knowledge (Krathwohl 2002). */
export const CONNAISSANCES = ['factuelle', 'conceptuelle', 'procedurale', 'metacognitive'] as const;

export type Objectif = {
  readonly id: `${ModuleId}.${string}`;
  readonly module: ModuleId;
  readonly verbe: Verbe;
  /** What the member does, in one sentence that starts with the verb. Design text: the screens show `texte`. */
  readonly contenu: string;
  /**
   * The sentence the member reads (the opening, the self-assessment, the mirror, the check), in "tu",
   * Absent on an objective no served card carries ; a carried one without it
   * turns the content check of its module red (controle.ts `defautsDuContenu`). Every text is pinned by a fingerprint
   * (controle-gabarit.test.ts « les mots du membre »): a changed text turns it red until the fingerprint moves with it.
   */
  readonly texte?: string;
  readonly processus: (typeof PROCESSUS)[number];
  readonly connaissance: (typeof CONNAISSANCES)[number];
  /**
   * Notion ids frozen by phase 02 (`contenu@/notions`), at least one. The notions of the test questions that
   * prove it, each notion in one objective of its module only (a missed recall on a shared notion would turn two
   * objectives back to « pas encore »).
   */
  readonly notions: readonly [string, ...string[]];
};

/**
 * French spacing of the member's sentences, the law of copy.ts (WebKit opened a line on a lone « : »):
 * the space written before « : » becomes a no-break space, before « ; ! ? » a narrow one. The sentences below stay
 * written as approved, letter for letter.
 */
export function espacesFrancaises(s: string): string {
  return s.replace(/ ([:;!?])/g, (_, signe: string) =>
    String.fromCharCode(signe === ':' ? 0xa0 : 0x202f).concat(signe),
  );
}

const SOURCES: readonly Objectif[] = [
  // independance-education
  {
    id: 'independance-education.repondre-aux-cinq-questions',
    module: 'independance-education',
    verbe: 'decrire',
    contenu:
      "décrire par écrit, sans se relire, ses réponses aux cinq questions de la vidéo d'entrée",
    texte:
      'Répondre sans tes notes aux cinq questions du début de la vidéo, et voir où tu bloques.',
    processus: 'evaluer',
    connaissance: 'metacognitive',
    notions: ['independance-education.cinq-questions', 'independance-education.ou-vous-en-etes'],
  },
  {
    id: 'independance-education.juger-sur-le-plan',
    module: 'independance-education',
    verbe: 'classer',
    contenu:
      "classer des trades décrits selon qu'ils suivent ou non le plan annoncé, quel que soit leur résultat",
    texte: "Classer des trades selon qu'ils suivent ou non leur plan, quel que soit leur résultat.",
    processus: 'comprendre',
    connaissance: 'conceptuelle',
    notions: ['independance-education.respect-du-plan'],
  },
  {
    id: 'independance-education.rediger-sa-reunion-du-matin',
    module: 'independance-education',
    verbe: 'rediger',
    contenu:
      "rédiger avant la séance ce que le marché semble faire et ce qu'il cherche à y comprendre",
    texte: 'Choisir, parmi cinq, la question à te poser avant ta prochaine séance.',
    processus: 'creer',
    connaissance: 'procedurale',
    notions: ['independance-education.reunion-du-matin'],
  },
  {
    id: 'independance-education.distinguer-trading-et-placement',
    module: 'independance-education',
    verbe: 'classer',
    contenu:
      "classer des situations entre ce qui relève du trading actif et ce qui relève d'un placement confié au temps",
    texte:
      'Classer des situations entre le trading, qui est un métier actif, et un placement confié au temps.',
    processus: 'comprendre',
    connaissance: 'conceptuelle',
    notions: ['independance-education.investissement-confie-au-temps'],
  },
  {
    id: 'independance-education.situer-son-profil',
    module: 'independance-education',
    verbe: 'estimer',
    contenu: "estimer lequel des cinq profils décrits lui ressemble aujourd'hui, en deux phrases",
    processus: 'evaluer',
    connaissance: 'metacognitive',
    notions: ['independance-education.cinq-profils'],
  },
  {
    // The last goal of the module: its last card carries it, and its free question is the proof.
    id: 'independance-education.decider-seul',
    module: 'independance-education',
    verbe: 'decrire',
    contenu: "décrire seul ce qu'il voit et ce qu'il décide, sans la consigne de personne",
    texte:
      'Décrire seul ce que tu vois et ce que tu décides, sans attendre la consigne de personne.',
    processus: 'evaluer',
    connaissance: 'metacognitive',
    notions: [
      'independance-education.test-de-la-disparition',
      'independance-education.dependance-a-celui-copie',
    ],
  },
  // parametres-tradingview
  {
    id: 'parametres-tradingview.verifier-ses-reglages',
    module: 'parametres-tradingview',
    verbe: 'identifier',
    contenu:
      'identifier sur une capture de réglages celui qui diffère des réglages montrés (fuseau horaire, bougies sans écart, lignes de prix)',
    texte:
      "Repérer, parmi des réglages décrits, celui qui diffère du cours : l'heure, les bougies sans écart ou l'indicateur RSI.",
    processus: 'analyser',
    connaissance: 'procedurale',
    notions: [
      'parametres-tradingview.bon-fuseau-horaire',
      'parametres-tradingview.reglages-no-gaps-candle',
      'parametres-tradingview.reglages-rsi',
      'parametres-tradingview.bougie-en-quatre-prix',
    ],
  },
  {
    id: 'parametres-tradingview.composer-sa-liste-de-surveillance',
    module: 'parametres-tradingview',
    verbe: 'classer',
    contenu:
      'classer des actifs proposés entre ceux à garder dans sa liste de surveillance et ceux à écarter',
    texte:
      "Classer les marchés que tu suis entre ceux que tu trades, ceux qui t'aident à les lire, et ceux à écarter.",
    processus: 'comprendre',
    connaissance: 'procedurale',
    notions: [
      'parametres-tradingview.watchlist-paires-devises',
      'parametres-tradingview.sections-watchlist',
      'parametres-tradingview.actifs-trades',
    ],
  },
  {
    id: 'parametres-tradingview.poser-une-alerte',
    module: 'parametres-tradingview',
    verbe: 'identifier',
    contenu: "identifier l'ordre des gestes qui pose une alerte sur le niveau d'une zone",
    texte:
      "Retrouver l'ordre des gestes qui posent une alerte sur ta zone de prix, et ce que tu fais quand elle sonne.",
    processus: 'se-souvenir',
    connaissance: 'procedurale',
    notions: [
      'parametres-tradingview.alertes-tradingview',
      'parametres-tradingview.alerte-de-croisement',
    ],
  },
  {
    id: 'parametres-tradingview.preparer-ses-outils-de-dessin',
    module: 'parametres-tradingview',
    verbe: 'identifier',
    contenu:
      'identifier les outils de dessin à garder en favoris pour annoter une zone et une position',
    texte:
      "Choisir l'outil de dessin qui convient pour marquer une zone, mesurer une montée, annoter une position ou montrer ta lecture sur le prix.",
    processus: 'se-souvenir',
    connaissance: 'procedurale',
    notions: [
      'parametres-tradingview.liste-favoris-dessin',
      'parametres-tradingview.dessins-explicatifs',
      'parametres-tradingview.zones-pas-niveaux',
      'parametres-tradingview.taille-des-poussees',
    ],
  },
  // prop-firms (procedural ; source : the dated official guides). Four objectives the cards of the
  // written course already teach ; seven of its notions exist in no notions file yet.
  {
    id: 'prop-firms.calculer-la-marge-journaliere',
    module: 'prop-firms',
    verbe: 'calculer',
    contenu:
      'calculer sur un compte fictif ce qui reste avant la limite de perte journalière de la règle officielle datée',
    texte:
      "Calculer, sur un compte fictif, ce qu'il te reste avant la limite de perte du jour, positions ouvertes comprises.",
    processus: 'appliquer',
    connaissance: 'procedurale',
    notions: [
      'prop-firms.stop-journalier-cinq-pourcent',
      'prop-firms.limite-du-jour',
      'prop-firms.base-du-lendemain',
    ],
  },
  {
    id: 'prop-firms.appliquer-la-regle-d-inactivite',
    module: 'prop-firms',
    verbe: 'appliquer',
    contenu:
      "appliquer la règle d'inactivité de la firme à un calendrier fictif et dire le jour où elle joue",
    texte:
      "Appliquer une règle de calendrier d'une prop firm à des journées fictives, en comptant les jours qu'elle retient.",
    processus: 'appliquer',
    connaissance: 'procedurale',
    notions: ['prop-firms.regle-inactivite', 'prop-firms.compteurs-du-calendrier'],
  },
  {
    id: 'prop-firms.classer-les-etapes-du-challenge',
    module: 'prop-firms',
    verbe: 'classer',
    contenu: "classer les règles d'un challenge en deux étapes selon l'étape où chacune s'applique",
    texte:
      "Classer les règles d'un challenge, la suite d'épreuves d'une prop firm, selon l'étape où chacune s'applique.",
    processus: 'comprendre',
    connaissance: 'factuelle',
    notions: ['prop-firms.challenge-deux-step', 'prop-firms.types-challenges'],
  },
  {
    id: 'prop-firms.classer-simule-et-reel',
    module: 'prop-firms',
    verbe: 'classer',
    contenu: "classer ce qu'une société affiche ou verse : simulé, réel, ou non dit par sa page",
    texte:
      "Dire si ce qu'une prop firm t'affiche ou te verse est simulé ou réel, ou si sa page ne le dit pas.",
    processus: 'comprendre',
    connaissance: 'conceptuelle',
    notions: ['prop-firms.simule-et-reel'],
  },
  {
    id: 'prop-firms.classer-une-pratique',
    module: 'prop-firms',
    verbe: 'classer',
    contenu:
      'classer une pratique selon la page : permise, interdite et sa sanction (gain annulé, compte fermé), ou absente',
    texte:
      "Classer une pratique selon la page de règles d'une prop firm : interdite, avec sa sanction, ou non écrite.",
    processus: 'comprendre',
    connaissance: 'conceptuelle',
    notions: ['prop-firms.pratiques-et-sanctions'],
  },
  {
    id: 'prop-firms.calculer-ce-qui-te-revient',
    module: 'prop-firms',
    verbe: 'calculer',
    contenu:
      'calculer sur un compte fictif ce que la société verse après ses portes (date, part, plafond)',
    texte:
      'Calculer, sur un compte fictif, ce que la prop firm te verse vraiment quand tu demandes ta part.',
    processus: 'appliquer',
    connaissance: 'procedurale',
    notions: ['prop-firms.chemin-d-une-recompense'],
  },
  {
    id: 'prop-firms.calculer-le-plancher-de-perte',
    module: 'prop-firms',
    verbe: 'calculer',
    contenu: 'calculer sur un compte fictif le plancher de perte maximale, fixe ou suiveur',
    texte:
      'Calculer, sur un compte fictif, le plancher de perte qui le ferme, fixe ou qui monte avec tes gains, ou voir quand la page de la prop firm ne tranche pas.',
    processus: 'appliquer',
    connaissance: 'procedurale',
    notions: ['prop-firms.plancher-fixe-ou-suiveur'],
  },
  // comprehension-de-marche (decisional: one written justification at least)
  {
    id: 'comprehension-de-marche.situer-le-contexte',
    module: 'comprehension-de-marche',
    verbe: 'identifier',
    contenu:
      'identifier sur un graphique jamais vu si le marché est en continuité, en retournement ou en accumulation',
    texte:
      'Reconnaître, dans un cas jamais vu, si le marché continue en hausse, en baisse, ou va et vient, et quand ouvrir une autre unité de temps.',
    processus: 'analyser',
    connaissance: 'conceptuelle',
    notions: [
      'comprehension-de-marche.contexte-marche-global',
      'comprehension-de-marche.trois-etats-du-marche',
      'comprehension-de-marche.multi-time-frame',
    ],
  },
  {
    id: 'comprehension-de-marche.lire-la-cloture',
    module: 'comprehension-de-marche',
    verbe: 'identifier',
    contenu:
      'identifier pour une bougie désignée le camp qui gagne la confrontation et la clôture qui le montre',
    texte:
      'Reconnaître, sur une bougie décrite, qui gagne sa clôture, le prix où elle finit : les acheteurs, les vendeurs ou aucun.',
    processus: 'analyser',
    connaissance: 'conceptuelle',
    notions: [
      'comprehension-de-marche.comprehension-definition-bougie',
      'comprehension-de-marche.confrontation-acheteurs-vendeurs',
      'comprehension-de-marche.definition-bougie-incertitude',
      'comprehension-de-marche.cloture-des-bougies',
    ],
  },
  {
    id: 'comprehension-de-marche.classer-les-poussees',
    module: 'comprehension-de-marche',
    verbe: 'classer',
    contenu: 'classer une poussée donnée comme exponentielle ou structurée',
    texte:
      "Classer une poussée du prix, ou sa correction : directe, d'un seul trait, ou structurée, en marches, ou voir qu'il est trop tôt pour le dire.",
    processus: 'comprendre',
    connaissance: 'conceptuelle',
    notions: [
      'comprehension-de-marche.force-des-poussees',
      'comprehension-de-marche.accumulation-trois-bougies',
      'comprehension-de-marche.correction-structuree',
    ],
  },
  {
    id: 'comprehension-de-marche.mesurer-une-correction',
    module: 'comprehension-de-marche',
    verbe: 'calculer',
    contenu:
      "calculer l'écart entre le début d'une poussée et la fin de sa correction sur un graphique fictif",
    texte:
      "Calculer, dans un cas fictif, l'écart entre le début d'une poussée et la fin de sa correction, puis le comparer à sa poussée.",
    processus: 'appliquer',
    connaissance: 'procedurale',
    notions: ['comprehension-de-marche.ecart-debut-poussee-fin-correction'],
  },
  {
    // Comprehension-definition-bougie stays with lire-la-cloture alone.
    id: 'comprehension-de-marche.justifier-un-retournement',
    module: 'comprehension-de-marche',
    verbe: 'justifier',
    contenu:
      'justifier par écrit, sur un replay, la lecture de retournement retenue en citant deux clôtures',
    texte:
      "Justifier par écrit, sur un replay, le retournement que tu lis, ou qu'il n'y en a pas, en citant deux clôtures.",
    processus: 'evaluer',
    connaissance: 'conceptuelle',
    notions: [
      'comprehension-de-marche.comprehension-marche-retournement',
      'comprehension-de-marche.bougie-d-engagement',
      'comprehension-de-marche.comprendre-mouvement-globalite',
    ],
  },
  // analyse-technique-et-gestion (decisional ; the seven rubrics of the replay report)
  {
    id: 'analyse-technique-et-gestion.justifier-son-biais',
    module: 'analyse-technique-et-gestion',
    verbe: 'justifier',
    contenu:
      'justifier en deux phrases son biais directeur de la semaine avant toute analyse technique',
    texte:
      'Justifier en deux phrases ton biais de la semaine, le sens que tu attends, avant toute analyse du graphique.',
    processus: 'evaluer',
    connaissance: 'conceptuelle',
    notions: [
      'analyse-technique-et-gestion.biais-directeur',
      'analyse-technique-et-gestion.correlation-gbpusd-dxy',
      'analyse-technique-et-gestion.mouvement-evenementiel',
    ],
  },
  {
    id: 'analyse-technique-et-gestion.placer-ses-zones',
    module: 'analyse-technique-et-gestion',
    verbe: 'placer',
    contenu: 'placer sur un replay les zones Daily puis H4 à partir des origines de poussée',
    texte:
      'Placer sur un replay ta zone Daily, puis ta zone H4 dedans, là où les poussées sont parties.',
    processus: 'appliquer',
    connaissance: 'procedurale',
    notions: [
      'analyse-technique-et-gestion.placer-zones-daily',
      'analyse-technique-et-gestion.origines-de-zone',
      'analyse-technique-et-gestion.analyse-multi-time-frame',
    ],
  },
  {
    id: 'analyse-technique-et-gestion.construire-scenario-et-invalidation',
    module: 'analyse-technique-et-gestion',
    verbe: 'construire',
    contenu: "construire avant l'entrée un scénario et le niveau qui l'invalide",
    texte:
      "Construire avant d'entrer ton scénario, les niveaux qui iraient contre lui, et celui qui l'invalide, qui dit que tu avais tort.",
    processus: 'creer',
    connaissance: 'procedurale',
    notions: [
      'analyse-technique-et-gestion.strategie-suite-de-confirmation',
      'analyse-technique-et-gestion.confirmations-points-entree',
      'analyse-technique-et-gestion.zones-contre-scenario',
    ],
  },
  {
    id: 'analyse-technique-et-gestion.calculer-le-rr',
    module: 'analyse-technique-et-gestion',
    verbe: 'calculer',
    contenu: "calculer le RR visé d'une position fictive à partir de l'entrée, du SL et du TP",
    texte:
      "Calculer le RR d'une position fictive (son gain jusqu'à ta sortie divisé par son risque, même quand ta sortie vient de la taille de la poussée d'avant, comptée depuis le départ de la nouvelle), et placer ton stop selon l'heure.",
    processus: 'appliquer',
    connaissance: 'procedurale',
    notions: [
      'analyse-technique-et-gestion.rr-vise',
      'analyse-technique-et-gestion.placement-du-sl',
      'analyse-technique-et-gestion.zones-d-attention',
      'analyse-technique-et-gestion.comparaison-taille-poussees',
      'analyse-technique-et-gestion.ton-risque-avant-d-entrer',
    ],
  },
  {
    id: 'analyse-technique-et-gestion.classer-les-gestes-de-gestion',
    module: 'analyse-technique-et-gestion',
    verbe: 'classer',
    contenu:
      "classer des gestes de gestion (clôture partielle, SL à BE, laisser courir) selon qu'ils suivent la gestion prévue",
    texte:
      "Classer des gestes de gestion selon ta lecture, du graphique ou du fondamental : fermer une partie de ta position, mettre ton stop à l'entrée, tenir le week-end, sortir, ou voir qu'on ne peut pas encore trancher.",
    processus: 'comprendre',
    connaissance: 'procedurale',
    notions: [
      'analyse-technique-et-gestion.clotures-partielles',
      'analyse-technique-et-gestion.sl-a-be',
      'analyse-technique-et-gestion.laisser-tourner-la-position',
      'analyse-technique-et-gestion.placement-du-tp',
      'analyse-technique-et-gestion.tenir-le-week-end',
      'analyse-technique-et-gestion.continuation-baissiere',
      'analyse-technique-et-gestion.cloture-definitive',
    ],
  },
  {
    id: 'analyse-technique-et-gestion.corriger-sa-lecture',
    module: 'analyse-technique-et-gestion',
    verbe: 'corriger',
    contenu:
      "corriger après coup la lecture scellée avant l'entrée, en jugeant le processus séparément de l'issue",
    texte:
      "Corriger après coup ta lecture écrite avant d'entrer, en jugeant ta décision à part de son résultat.",
    processus: 'evaluer',
    connaissance: 'metacognitive',
    notions: ['analyse-technique-et-gestion.se-faire-corriger'],
  },
];

/** The objectives, each member sentence with its French spacing (`espacesFrancaises`). */
export const OBJECTIFS: readonly Objectif[] = SOURCES.map((o) =>
  o.texte === undefined ? o : { ...o, texte: espacesFrancaises(o.texte) },
);

/** An evaluation item as the notion tests and exercises will declare it (phases 07 and 09). */
export type ItemEvalue = { readonly objectifId: string; readonly forme: Forme };

/** True when the item evaluates this objective with the form its verb commands (Biggs 1996). */
export function aligne(objectif: Objectif, item: ItemEvalue): boolean {
  return item.objectifId === objectif.id && item.forme === VERBES[objectif.verbe];
}

/** Form and corrector an objective commands. */
export function formeDe(objectif: Objectif): {
  forme: Forme;
  correcteur: (typeof CORRECTEUR)[Forme];
} {
  const forme = VERBES[objectif.verbe];
  return { forme, correcteur: CORRECTEUR[forme] };
}
