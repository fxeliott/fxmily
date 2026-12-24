/**
 * The sheets: what a member taps about his own trading (a trade, his rule, his risk, his firm) and answers again later.
 * Definitions only, one code for all of them: a field, its closed answers, the places where it comes back.
 *
 * - An answer is kept under its key (`oui`, `refaire`), never under its rank nor its words: a card may be rewritten, the
 *   two sheets still compare. A key keeps its meaning forever ; an answer is added at the end, never moved: the rank an
 *   answer has on the screen of a card is its rank here (`fautesDeFiches` refuses a card that differs).
 * - No sentence of his in a sheet: a text goes by the fields that read it for distress and can be erased one by one.
 * - No place he touched on a drawing: the privacy page says it is never kept.
 * - A field is asked only if something reads it later (`revient`) ; a test refuses the others.
 *
 * A card in scene says in its `@donnees` which moment fills which sheet, and nothing else is needed:
 *   "fiches": { "ta-perte": { "fiche": "trade", "sujet": "perdant", "champs": ["plan", "qui"] } }
 */
import type { ModuleId } from './parcours';
import { estListe, vuesDe, type Bornes, type Geste, type Reponses, type Scene } from './scene';

export interface Champ {
  /** Its name in a comparison: « Plan écrit avant : non, puis oui. » */
  readonly nom: string;
  readonly question: string;
  /** The closed answers, by key, in the order of the screen. */
  readonly options?: Readonly<Record<string, string>>;
  /** Several answers, in his order, this many at most. */
  readonly liste?: number;
  readonly nombre?: { readonly min: number; readonly max: number; readonly unite: string };
  /** The answer the course works towards, when there is one: the only one a count looks at. */
  readonly mieux?: string;
  /** Asked only after one of these answers to another field of the same sheet. */
  readonly si?: { readonly champ: string; readonly vaut: readonly string[] };
}

export const OU = ['ouverture', 'fin', 'compte-rendu', 'visite', 'carte'] as const;
export interface Retour {
  readonly ou: (typeof OU)[number];
  readonly modules?: readonly ModuleId[];
  /** `<module>.<card>`, for a place that is a card. */
  readonly cartes?: readonly string[];
  /** Which ones of the sheet ; all of them when absent. */
  readonly sujets?: readonly string[];
  /** What is asked again. The answer of before is shown after his new one. */
  readonly champs: readonly string[];
  /** What is only shown, his last answer: nothing is asked. */
  readonly rappelle?: readonly string[];
  /** Asked here for the first time ; elsewhere a sheet he never began does not come back. */
  readonly nait?: true;
  /** Asked only if he gave this answer, here, on another one of the sheet. */
  readonly si?: { readonly champ: string; readonly vaut: string };
  /** A visit: this many days (of Paris) after his last answer ; `encore`, again and again. */
  readonly apresJours?: number;
  readonly encore?: true;
}
export interface Fiche {
  readonly sujets: Readonly<Record<string, string>>;
  /** In the order of what matters: the first field that moved is the one that is said. */
  readonly champs: Readonly<Record<string, Champ>>;
  readonly revient: readonly Retour[];
}

const OUI_NON = { oui: 'Oui', non: 'Non' } as const;
const EN_PARTIE = { oui: 'Oui', 'en-partie': 'En partie', non: 'Non' } as const;
const BLOQUE = { bloque: 'Je bloque' } as const;
const [M1, M2, M3, M4, M5] = [
  'independance-education',
  'parametres-tradingview',
  'prop-firms',
  'comprehension-de-marche',
  'analyse-technique-et-gestion',
] as const satisfies readonly ModuleId[];
const PALIERS = [M2, M4, M5] as const;

const TRADE: Fiche = {
  sujets: {
    perdant: 'Ton dernier trade perdant',
    gagnant: 'Ton dernier trade gagnant',
    copie: 'Ton dernier trade copié',
    recent: 'Ton dernier trade',
  },
  champs: {
    plan: {
      nom: 'Plan écrit avant',
      question: "Mon plan était écrit avant d'entrer",
      options: OUI_NON,
      mieux: 'oui',
    },
    qui: {
      nom: 'Qui a décidé',
      question: 'Qui a décidé',
      options: {
        plan: 'Mon plan',
        autre: "Quelqu'un d'autre",
        prix: 'Le prix qui bougeait',
        refaire: "L'envie de me refaire",
      },
      mieux: 'plan',
    },
    pendant: {
      nom: 'Pendant le trade',
      question: 'Pendant le trade',
      options: {
        rien: 'Rien changé',
        stop: 'Stop éloigné',
        taille: 'Taille augmentée',
        peur: 'Coupé par peur',
      },
      mieux: 'rien',
    },
    accuse: {
      nom: "J'ai accusé",
      question: "Sur le moment, j'ai accusé",
      options: {
        marche: 'Le marché',
        annonce: 'Une annonce',
        courtier: 'Mon courtier',
        strategie: 'Ma stratégie',
        meche: 'Une mèche',
        moi: 'Moi',
      },
    },
    raison: {
      nom: 'Je savais pourquoi entrer',
      question: 'Je savais pourquoi entrer',
      options: OUI_NON,
      mieux: 'oui',
    },
    sortie: {
      nom: 'Je savais où sortir',
      question: 'Je savais où sortir',
      options: OUI_NON,
      mieux: 'oui',
    },
    series: {
      nom: 'Je connaissais ses séries de pertes',
      question: 'Je connaissais ses séries de pertes',
      options: OUI_NON,
      mieux: 'oui',
    },
    manque: {
      nom: "Ce qui m'a le plus manqué",
      question: "Ce qui m'a le plus manqué",
      options: {
        raison: 'La raison',
        sortie: 'La sortie',
        historique: "L'historique",
        rien: 'Rien',
      },
    },
    regarde: {
      nom: 'Marché regardé avant',
      question: "J'avais regardé le marché avant",
      options: OUI_NON,
      mieux: 'oui',
    },
    strategie: {
      nom: 'Ma stratégie suivie',
      question: "J'ai suivi ma stratégie",
      options: OUI_NON,
      mieux: 'oui',
    },
    marche: {
      nom: 'Le marché ce jour-là',
      question: 'Le marché, ce jour-là',
      options: { montait: 'Montait', baissait: 'Baissait', 'va-et-vient': 'Allait et venait' },
    },
  },
  revient: [
    {
      ou: 'fin',
      modules: PALIERS,
      sujets: ['perdant'],
      champs: ['plan', 'qui', 'pendant', 'accuse'],
    },
    { ou: 'fin', modules: PALIERS, sujets: ['gagnant'], champs: ['plan', 'qui', 'pendant'] },
    {
      ou: 'fin',
      modules: PALIERS,
      sujets: ['copie'],
      champs: ['raison', 'sortie', 'series', 'manque'],
      si: { champ: 'qui', vaut: 'autre' },
    },
    { ou: 'fin', modules: [M5], sujets: ['recent'], champs: ['strategie', 'marche', 'regarde'] },
  ],
};

const REGLE: Fiche = {
  sujets: { mienne: 'Ta règle' },
  champs: {
    fait: {
      nom: "Je l'ai fait",
      question: "Tu l'as fait ?",
      options: EN_PARTIE,
      mieux: 'oui',
      si: { champ: 'occasion', vaut: ['oui'] },
    },
    seul: {
      nom: 'Seul, sans direct ni analyse',
      question: 'Tu étais seul, sans direct ni analyse ?',
      options: OUI_NON,
      mieux: 'oui',
      si: { champ: 'occasion', vaut: ['oui'] },
    },
    manque: {
      nom: "Ce qui m'a manqué",
      question: "Ce qui t'a manqué",
      options: {
        marche: 'Savoir où en était le marché',
        zone: 'Ma zone',
        risque: 'Mon risque',
        rien: 'Rien',
      },
      mieux: 'rien',
      si: { champ: 'seul', vaut: ['oui'] },
    },
    occasion: {
      nom: "L'occasion est venue",
      question: "L'occasion est venue ?",
      options: { oui: 'Oui', non: 'Non', 'pas-trade': 'Pas encore tradé' },
    },
    quand: {
      nom: 'Le moment',
      question: 'Le moment où ta règle sert',
      options: {
        avant: "Avant d'entrer",
        position: 'En position',
        perte: 'Après une perte',
        fermer: 'Avant de fermer',
      },
    },
    raison: {
      nom: 'La raison',
      question: 'Touche celle que tu as déjà vue chez toi.',
      options: {
        objectif: 'Un objectif en euros',
        methode: 'Pas de méthode',
        risque: 'Trop de risque',
      },
    },
    porte: {
      nom: 'Ma porte la plus dure',
      question: 'La porte fermée que tu as passée quand même',
      // The nine gates of « Dire non », under the keys a noted refusal already has (refus-mots.ts ; a test compares).
      options: {
        biais: 'Biais',
        extreme: 'Extrême',
        origine: 'Origine',
        structure: 'Structure',
        'deja-fait': 'Déjà fait',
        'meme-pari': 'Même pari',
        'meme-moteur': 'Même moteur',
        marge: 'Marge',
        brouillard: 'Brouillard',
      },
    },
    dit: {
      nom: 'Ce que je me suis dit',
      question: "Ce que tu t'es dit",
      options: {
        beau: 'Trop beau pour le laisser',
        rater: 'Peur de le rater',
        refaire: 'Je me refais',
        autre: "Quelqu'un entrait",
      },
    },
  },
  revient: [
    { ou: 'fin', modules: [M1, M2, M3, M4], champs: ['quand'], nait: true },
    {
      ou: 'ouverture',
      modules: [M2, M3, M4, M5],
      champs: ['occasion', 'fait', 'seul', 'manque'],
      rappelle: ['quand', 'raison'],
    },
    { ou: 'compte-rendu', modules: [M5], champs: [], rappelle: ['porte', 'dit'] },
  ],
};

/** One subject per module, with its own cards. Only the list of module 1 is written: a module without one asks nothing. */
const ORDRE: Fiche = {
  sujets: { 'trader-seul': 'Pour trader seul' },
  champs: {
    cartes: {
      nom: 'Mes trois cartes',
      question: 'Pour trader seul, garde trois cartes.',
      liste: 3,
      options: {
        signal: 'Un bon signal',
        plan: 'Un plan écrit avant',
        ecrans: "Plus d'écrans",
        lecture: 'Une lecture à toi',
        'sans-perte': 'Une stratégie sans perte',
        groupe: 'Un groupe',
        risque: 'Un risque décidé avant',
        argent: "Plus d'argent",
      },
    },
  },
  revient: [
    { ou: 'ouverture', modules: [M1], champs: ['cartes'], nait: true },
    { ou: 'carte', cartes: [`${M1}.l-independance`], champs: ['cartes'] },
  ],
};

const PHOTO: Fiche = {
  sujets: { moi: 'Ta photo' },
  champs: {
    dernier: {
      nom: 'Dire pourquoi, mon dernier trade',
      question: "Ton dernier trade : pourquoi l'as-tu pris ?",
      options: {
        oui: 'Oui, en trois phrases',
        'pas-trade': "Je n'ai pas encore tradé",
        ...BLOQUE,
      },
      mieux: 'oui',
    },
    avantage: {
      nom: 'Mon avantage',
      question: 'Ton avantage, en une phrase ?',
      options: { oui: "Je l'ai", ...BLOQUE },
      mieux: 'oui',
    },
    risque: {
      nom: 'Mon risque par trade',
      question: 'Ton risque par trade, en pour cent ?',
      options: {
        'moins-de-1': 'Moins de 1 %',
        '1-a-2': '1 à 2 %',
        '2-a-5': '2 à 5 %',
        'plus-de-5': 'Plus de 5 %',
        ...BLOQUE,
      },
    },
    mois: {
      nom: 'Ma perte maximale sur un mois',
      question: 'Ta perte maximale sur un mois, en pour cent ?',
      options: {
        'moins-de-2': 'Moins de 2 %',
        '2-a-5': '2 à 5 %',
        '5-a-10': '5 à 10 %',
        'plus-de-10': 'Plus de 10 %',
        ...BLOQUE,
      },
    },
    heures: {
      nom: 'Mes heures de la semaine',
      question: "Cette semaine, combien d'heures de vrai travail du marché ?",
      options: {
        zero: 'Zéro',
        '1-a-3': '1 à 3 h',
        '4-a-10': '4 à 10 h',
        'plus-de-10': 'Plus de 10 h',
        ...BLOQUE,
      },
    },
    profil: {
      nom: 'Mon profil',
      question: 'Lequel te ressemble ?',
      options: {
        signaux: "J'attends qu'on me donne l'entrée",
        touriste: 'Je regarde le direct, je ne note rien',
        presse: 'Je me suis fixé une date',
        collection: "J'ai des formations, aucun trade noté",
        fantome: 'Je paie, puis je disparais',
      },
    },
    taille: {
      nom: 'Ma taille après trois pertes',
      question: 'Après trois pertes, ta taille ?',
      options: { meme: 'La même', petite: 'Plus petite', grosse: 'Plus grosse' },
    },
  },
  revient: [
    {
      ou: 'fin',
      modules: [M3, M5],
      champs: ['heures', 'dernier', 'risque', 'mois', 'avantage', 'profil'],
    },
    { ou: 'compte-rendu', modules: [M5], champs: [], rappelle: ['risque', 'taille'] },
  ],
};

const SOCIETE: Fiche = {
  sujets: { the5ers: 'The5ers', 'funding-pips': 'Funding Pips', autre: 'Ta société' },
  champs: {
    lignes: {
      nom: 'Ta page et le cours',
      question: 'Ta page dit-elle la même chose ?',
      options: { pareil: 'Pareil', different: 'Différent', 'pas-ecrit': 'Pas écrit' },
    },
    plancher: {
      nom: 'Le plancher',
      question: 'Ton plancher, fixe ou suiveur ?',
      options: { fixe: 'Fixe', suiveur: 'Suiveur' },
    },
    limite: {
      nom: 'La limite du jour',
      question: 'Ta limite du jour',
      nombre: { min: 0, max: 100, unite: '%' },
    },
    inactif: {
      nom: 'Jours sans trade permis',
      question: 'Combien de jours sans trade ?',
      nombre: { min: 1, max: 365, unite: 'jours' },
    },
    cycle: {
      nom: 'Le cycle des retraits',
      question: 'Le cycle de tes retraits',
      nombre: { min: 1, max: 90, unite: 'jours' },
    },
    part: {
      nom: 'La part versée',
      question: 'La part qui te revient',
      nombre: { min: 0, max: 100, unite: '%' },
    },
  },
  revient: [
    {
      ou: 'carte',
      cartes: [`${M5}.ton-risque-avant-d-entrer`],
      champs: [],
      rappelle: ['limite', 'plancher'],
    },
    {
      ou: 'visite',
      apresJours: 30,
      encore: true,
      champs: ['lignes'],
      rappelle: ['limite', 'plancher', 'inactif', 'cycle', 'part'],
    },
  ],
};

const ECARTS: Fiche = {
  sujets: { replay: 'Ton écart' },
  champs: {
    ecart: {
      nom: 'Mon écart',
      question: 'Ton écart, cette fois',
      options: {
        comprise: 'Règle mal comprise',
        appliquee: 'Règle mal appliquée',
        marche: 'Le marché',
        aucun: 'Aucun écart',
      },
    },
    geste: {
      nom: 'Le geste raté',
      question: 'Quel geste ?',
      // The six rubrics of the replay report, under their ids (constants.ts ; a test compares).
      options: {
        'biais-directeur': 'Mon biais',
        'lecture-daily': 'Ma lecture Daily',
        'zones-h4': 'Mes zones H4',
        'scenario-et-invalidation': 'Mon scénario et son invalidation',
        entree: 'Mon entrée',
        'gestion-prevue': 'Ma gestion',
      },
      si: { champ: 'ecart', vaut: ['comprise', 'appliquee'] },
    },
  },
  revient: [
    { ou: 'compte-rendu', modules: [M4, M5], champs: ['ecart', 'geste'], nait: true },
    { ou: 'fin', modules: [M5], champs: [], rappelle: ['ecart', 'geste'] },
  ],
};

/** Two answers of module 1 that stand alone, promised to come back by their cards. */
const LECTURE: Fiche = {
  sujets: { seul: 'Que fait ce marché ?' },
  champs: {
    indice: {
      nom: 'Ce qui me le dit',
      question: 'Ce qui me le dit',
      options: {
        poussee: 'Une poussée',
        correction: 'Une correction',
        cloture: 'Une clôture',
        rien: 'Rien de précis',
      },
    },
    prix: {
      nom: 'Le prix',
      question: 'Le prix',
      options: {
        monte: 'Monte',
        baisse: 'Baisse',
        'va-et-vient': 'Va et vient',
        'sais-pas': 'Je ne sais pas',
      },
    },
    conviction: {
      nom: 'Ma conviction',
      question: 'Ma conviction',
      options: { faible: 'Faible', moyenne: 'Moyenne', forte: 'Forte' },
    },
  },
  revient: [
    { ou: 'fin', modules: [M2, M4], champs: ['prix', 'indice', 'conviction'] },
    // The end of module 5 already asks the most: its reading comes back with the report of that module.
    { ou: 'compte-rendu', modules: [M5], champs: ['prix', 'indice', 'conviction'] },
  ],
};
const QUESTION: Fiche = {
  sujets: { matin: 'Ta question du matin' },
  champs: {
    reponse: {
      nom: "J'ai eu ma réponse",
      question: 'Tu as eu ta réponse ?',
      options: EN_PARTIE,
      mieux: 'oui',
    },
    theme: {
      nom: 'Ma question',
      question: 'Laquelle te manque le plus ?',
      options: {
        comprendre: 'Comprendre le marché',
        discipline: 'Ma discipline',
        plan: 'Tenir mon plan',
        routine: 'Ma routine',
        ouvert: 'Mon trade ouvert',
      },
    },
  },
  revient: [{ ou: 'visite', apresJours: 1, champs: ['reponse'], rappelle: ['theme'] }],
};

export const NOMS_FICHES = [
  'trade',
  'regle',
  'ordre',
  'photo',
  'societe',
  'ecarts',
  'lecture',
  'question',
] as const;
export type NomFiche = (typeof NOMS_FICHES)[number];
export const FICHES: Readonly<Record<NomFiche, Fiche>> = {
  trade: TRADE,
  regle: REGLE,
  ordre: ORDRE,
  photo: PHOTO,
  societe: SOCIETE,
  ecarts: ECARTS,
  lecture: LECTURE,
  question: QUESTION,
};

// ---------------------------------------------------------------------------------------------
// The closed list

export type Valeur = string | number | readonly string[];
export type Valeurs = Readonly<Record<string, Valeur>>;
const a = <T>(o: Readonly<Record<string, T>>, k: string): T | undefined =>
  Object.hasOwn(o, k) ? o[k] : undefined;
export const ficheDe = (nom: string): Fiche | undefined =>
  a(FICHES as Readonly<Record<string, Fiche>>, nom);

/** An answer of one field, from its key or its rank on the screen ; null when the field does not offer it. */
function valeurDe(c: Champ, v: unknown): Valeur | null {
  if (c.nombre) return typeof v === 'number' && v >= c.nombre.min && v <= c.nombre.max ? v : null;
  const cles = Object.keys(c.options ?? {});
  const une = (x: unknown) => (typeof x === 'number' ? cles[x] : cles.find((k) => k === x)) ?? null;
  if (c.liste === undefined) return une(v);
  if (!Array.isArray(v) || v.length === 0 || v.length > c.liste) return null;
  const lues = v.map(une);
  return lues.every((x) => x !== null) && new Set(lues).size === lues.length ? lues : null;
}

/** The answers of a sheet, every one of them offered by its field ; null as soon as one is not. */
export function valeursDeFiche(
  fiche: string,
  sujet: string,
  recues: Readonly<Record<string, unknown>>,
): Valeurs | null {
  const f = ficheDe(fiche);
  if (!f || a(f.sujets, sujet) === undefined) return null;
  const lues: [string, Valeur][] = [];
  for (const [k, v] of Object.entries(recues)) {
    const c = a(f.champs, k);
    const lue = c ? valeurDe(c, v) : null;
    if (lue === null) return null;
    lues.push([k, lue]);
  }
  return lues.length > 0 ? Object.fromEntries(lues) : null;
}

/** Whether a field is asked after these answers. */
export const demande = (c: Champ, valeurs: Valeurs): boolean =>
  !c.si || c.si.vaut.some((v) => v === valeurs[c.si!.champ]);

// ---------------------------------------------------------------------------------------------
// A card in scene

export interface FicheDuMoment {
  readonly fiche: NomFiche;
  readonly sujet: string;
  readonly champs: readonly string[];
}
const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** What the card declares for this moment, or this step of one, already judged when the course was loaded ; null when it fills no sheet. */
export function ficheDuMoment(scene: Scene, moment: string): FicheDuMoment | null {
  const toutes = scene.donnees['fiches'];
  const d = objet(toutes) ? a(toutes, moment) : undefined;
  if (!objet(d)) return null;
  const f = ficheDe(String(d['fiche']));
  const [sujet, champs] = [d['sujet'], d['champs']];
  if (!f || typeof sujet !== 'string' || a(f.sujets, sujet) === undefined) return null;
  if (!Array.isArray(champs) || champs.length === 0) return null;
  if (!champs.every((c) => typeof c === 'string' && a(f.champs, c) !== undefined)) return null;
  return { fiche: d['fiche'] as NomFiche, sujet, champs };
}

const memes = (x: readonly string[], y: readonly string[]) => {
  const net = (t: string) =>
    t
      .replace(/[\u00a0\u202f]/g, ' ')
      .replace(/\u2019/g, "'")
      .trim();
  return x.length === y.length && x.every((t, i) => net(t) === net(y[i]!));
};

/**
 * What refuses a card whose sheets the app could not read. The order and the words of its answers are those of the
 * field: a rank would otherwise name another answer, in silence.
 */
export function fautesDeFiches(scene: Scene): readonly string[] {
  const toutes = scene.donnees['fiches'];
  if (toutes === undefined) return [];
  if (!objet(toutes)) return ['fiches : un objet, par moment'];
  return Object.keys(toutes).flatMap((id) => {
    const m = vuesDe(scene.moments).find((x) => x.id === id);
    if (!m) return [`fiches ${id} : aucun moment de ce nom`];
    const d = ficheDuMoment(scene, id);
    if (!d) return [`fiches ${id} : fiche, sujet ou champs inconnus`];
    const defs = d.champs.map((c) => FICHES[d.fiche].champs[c]!);
    const mots = (c: Champ) => Object.values(c.options ?? {});
    const faux = (quoi: string) => [`fiches ${id} : ${quoi}`];
    const g = m.geste;
    if (g?.type === 'fiche')
      return g.champs.length === defs.length &&
        g.champs.every((c, i) => defs[i]!.liste === undefined && memes(c.options, mots(defs[i]!)))
        ? []
        : faux('les reponses de chaque champ, mot pour mot et dans leur ordre');
    if (g?.type === 'choix')
      return defs.length === 1 &&
        defs[0]!.liste === undefined &&
        g.options.every((o) => !o.si) &&
        memes(
          g.options.map((o) => o.texte),
          mots(defs[0]!),
        )
        ? []
        : faux('un seul champ, ses reponses mot pour mot et dans leur ordre');
    if (g?.type === 'nombre') {
      const n = defs[0]!.nombre;
      return defs.length === 1 && n && g.min >= n.min && g.max <= n.max
        ? []
        : faux('un champ qui est un nombre, dans ses bornes');
    }
    if (g?.type !== 'scene') return faux('un moment sans reponse');
    // The stage itself: the actor names each field in what it keeps, and the card declares it with the same answers.
    const attendues = (c: Champ): Bornes => {
      if (c.nombre) return [c.nombre.min, c.nombre.max];
      const dernier = mots(c).length - 1;
      return c.liste === undefined ? [0, dernier] : [0, dernier, c.liste];
    };
    return d.champs.flatMap((k, i) => {
      const [dite, juste] = [scene.gardes[k], attendues(defs[i]!)].map((b) => JSON.stringify(b));
      return dite === juste ? [] : faux(`@gardes veut "${k}": ${juste}`);
    });
  });
}

/** What a moment leaves in the journal: a sheet by its keys, any other gesture by its ranks on the card he was served. */
export type GesteGarde =
  | {
      readonly exercice: 'fiche';
      readonly fiche: NomFiche;
      readonly sujet: string;
      readonly moment: string | null;
      readonly valeurs: Readonly<Record<string, string | number | string[]>>;
      readonly version: 1;
    }
  | {
      readonly exercice: 'scene';
      readonly moment: string;
      readonly valeurs: Readonly<Record<string, number | number[]>>;
      readonly version: 1;
    };

const entier = (v: unknown, n: number): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;
/** The answers offered at once, at most: some depend on an answer given before, which this row does not say. */
const offertes = (g: Extract<Geste, { type: 'choix' }>): number => {
  const vues = g.options.flatMap((o) => (o.si ? [o.si.de, o.si.a] : []));
  return Math.max(
    ...(vues.length > 0 ? vues : [0]).map(
      (v) => g.options.filter((o) => !o.si || (v >= o.si.de && v <= o.si.a)).length,
    ),
  );
};
/** Is this an answer the moment can receive ? A kind of gesture added to the engine has no answer here until it is named. */
function repond(g: Geste | null, v: unknown): v is number | number[] {
  switch (g?.type) {
    case 'choix':
      return entier(v, offertes(g));
    case 'nombre':
      return typeof v === 'number' && v >= g.min && v <= g.max && (v - g.min) % g.pas === 0;
    case 'ranger':
      // The case of each thing, in their order.
      return (
        Array.isArray(v) &&
        v.length > 0 &&
        v.length <= g.items.length &&
        v.every((x) => entier(x, g.cases.length))
      );
    case 'fiche':
      return (
        Array.isArray(v) &&
        v.length === g.champs.length &&
        v.every((x, i) => entier(x, g.champs[i]!.options.length))
      );
    default:
      return false;
  }
}
/**
 * What a card in scene may keep of one of its moments: the names and the answers it declares, nothing else. Null: a name
 * it does not have, an answer it does not offer, and nothing of the send is kept. Empty: nothing in it is kept. Its plain
 * gestures come first, in one row, then one row for each sheet it fills.
 */
export function gestesDeScene(
  scene: Scene,
  moment: string,
  recues: Readonly<Record<string, unknown>>,
): readonly GesteGarde[] | null {
  const m = scene.moments.find((x) => x.id === moment);
  if (!m) return null;
  const vues = vuesDe([m]);
  /** The sheets an actor fills by itself: it names each field. In the whole card: he may correct it in a later moment. */
  const parNom = vuesDe(scene.moments).flatMap((v) =>
    v.geste?.type === 'scene' ? (ficheDuMoment(scene, v.id) ?? []) : [],
  );
  const brutes: [string, number | number[]][] = [];
  const fiches = new Map<string, { readonly f: FicheDuMoment; lues: Map<string, unknown> }>();
  const ranger = (f: FicheDuMoment, champ: string, v: unknown) => {
    const cle = `${f.fiche}.${f.sujet}`;
    const la = fiches.get(cle) ?? { f, lues: new Map() };
    la.lues.set(champ, v);
    fiches.set(cle, la);
  };
  for (const [k, v] of Object.entries(recues)) {
    const vue = vues.find((x) => x.id === k);
    const nomme = parNom.find((f) => f.champs.includes(k));
    if (vue) {
      if (!repond(vue.geste, v)) return null;
      const f = ficheDuMoment(scene, k);
      if (!f) brutes.push([k, v]);
      else for (const [i, x] of (Array.isArray(v) ? v : [v]).entries()) ranger(f, f.champs[i]!, x);
    } else if (nomme) ranger(nomme, k, v);
    else {
      const bornes = a(scene.gardes, k);
      if (bornes === undefined) return null;
      // A word for the card alone (a price he placed): it never enters the journal.
      if (bornes === null) continue;
      const [de, jusqua] = bornes;
      if (
        bornes.length === 3 ? estListe(v, bornes) : typeof v === 'number' && v >= de && v <= jusqua
      )
        brutes.push([k, v as number | number[]]);
      else return null;
    }
  }
  const gestes: GesteGarde[] =
    brutes.length > 0
      ? [{ exercice: 'scene', moment, valeurs: Object.fromEntries(brutes), version: 1 }]
      : [];
  for (const { f, lues } of fiches.values()) {
    const valeurs = valeursDeFiche(f.fiche, f.sujet, Object.fromEntries(lues));
    if (!valeurs) return null;
    gestes.push({
      exercice: 'fiche',
      fiche: f.fiche,
      sujet: f.sujet,
      moment,
      valeurs: valeurs as Record<string, string | number | string[]>,
      version: 1,
    });
  }
  return gestes;
}

/** The rank an answer has on the screen, from its key ; undefined for a field not answered. */
const rangDe = (c: Champ, v: Valeur | undefined): unknown => {
  if (v === undefined || typeof v === 'number') return v;
  const cles = Object.keys(c.options ?? {});
  return typeof v === 'string' ? cles.indexOf(v) : v.map((x) => cles.indexOf(x));
};

/** The way back: what the card had in hand at this moment, from what the sheet holds. */
export function reponsesDuMoment(
  scene: Scene,
  g: Extract<GesteGarde, { exercice: 'fiche' }>,
): Reponses {
  const m = scene.moments.find((x) => x.id === g.moment);
  const lues: Record<string, unknown> = {};
  // The names of the actor, from any moment: he may have corrected one further in the card.
  for (const vue of vuesDe(scene.moments)) {
    const f = vue.geste?.type === 'scene' ? ficheDuMoment(scene, vue.id) : null;
    if (f?.fiche !== g.fiche || f.sujet !== g.sujet) continue;
    for (const c of f.champs) {
      const r = rangDe(FICHES[f.fiche].champs[c]!, g.valeurs[c]);
      if (r !== undefined) lues[c] = r;
    }
  }
  for (const vue of m ? vuesDe([m]) : []) {
    const f = ficheDuMoment(scene, vue.id);
    if (!f || f.fiche !== g.fiche || f.sujet !== g.sujet) continue;
    const rangs = f.champs.map((c) => rangDe(FICHES[f.fiche].champs[c]!, g.valeurs[c]));
    if (rangs.some((r) => r === undefined)) continue;
    if (vue.geste?.type === 'fiche') lues[vue.id] = rangs;
    else if (vue.geste?.type !== 'scene') lues[vue.id] = rangs[0];
  }
  return lues;
}

/**
 * What another card already asked, under the names this one gives it (`@champ {card/trace.2} question`): the field opens
 * filled, he only corrects it. `connu`: what the cards of the module know of a sheet.
 */
export function dejaAilleurs(
  scene: Scene,
  connu: (fiche: NomFiche, sujet: string) => Valeurs,
): Reponses {
  const lues: Record<string, unknown[]> = {};
  for (const vue of vuesDe(scene.moments)) {
    const f = ficheDuMoment(scene, vue.id);
    if (!f || vue.geste?.type !== 'fiche') continue;
    for (const [i, c] of vue.geste.champs.entries()) {
      const [, id, rang] = /^([^./]+\/[^.]+)\.(\d)$/.exec(c.deja ?? '') ?? [];
      const champ = f.champs[i]!;
      const r = rangDe(FICHES[f.fiche].champs[champ]!, connu(f.fiche, f.sujet)[champ]);
      if (id && r !== undefined) (lues[id] ??= [])[Number(rang) - 1] = r;
    }
  }
  return lues;
}
