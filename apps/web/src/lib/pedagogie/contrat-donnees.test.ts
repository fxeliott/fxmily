import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { PRIVACY_SECTION_9 } from '@/lib/legal/preavis-formation';

import { empreinteVideo } from './empreinte';
import { cleVideo, EVENT_KINDS, EvenementSchema } from './evenements';
import { PARCOURS } from './parcours';
import { MesureCarteSchema, MesureVideoSchema, TRACE_KINDS, TraceSchema } from './traces';

/**
 * The data contract of the formation (`docs/pedagogie/CONTRAT-DONNEES.md`) against the
 * schema, on the model of the guard of the export (`export.test.ts`): every column of every table of the formation has
 * its line in the dictionary (what it measures, the sign of success it serves, how long it is kept, its legal basis, its
 * xAPI or Caliper name, what it reveals, what is done with it), and no line names a column that does not exist. The tables are read in the schema, never listed
 * here: a table added under `learning_` or `formation_` is judged the day it appears.
 */
const lire = (url: URL) => readFileSync(fileURLToPath(url), 'utf8').replace(/\r\n/g, '\n');
const SCHEMA = lire(new URL('../../../prisma/schema.prisma', import.meta.url));
const CONTRAT = lire(new URL('../../../../../docs/pedagogie/CONTRAT-DONNEES.md', import.meta.url));

/** The signs of his four signs of success, then `preuve` and `aucun` ; the three keepings (point 10 of the contract). */
const SIGNES = ['processus', 'comprend', 'autonomie', 'résultats', 'preuve', 'aucun'];
const GARDES = ['compte', 'accord', 'sans membre'];

/** The tables of the formation by their name, and its models by theirs (a model may lack its `@@map`). */
const TABLE_DE_LA_FORMATION = /^(?:learning_|formation_)|^training_ex_antes$/;
const MODELE_DE_LA_FORMATION = /^(?:Learning|Formation|TrainingExAnte)/;

/**
 * `table.colonne` of every column of the formation's tables (a relation field is not a column). Without `@@map`,
 * Prisma names the table after its model: a model of the formation without it is judged under that name, which no
 * line of the dictionary can hold, so it turns red instead of being skipped.
 */
type Colonne = {
  readonly nom: string;
  readonly type: string;
  readonly facultative: boolean;
  /** The native type the schema names (`@db.Date`), null without one. */
  readonly natif: string | null;
};
function colonnesDecrites(schema: string): Colonne[] {
  const modeles = new Set([...schema.matchAll(/^model (\w+) \{/gm)].map((m) => m[1]!));
  const colonnes: Colonne[] = [];
  for (const m of schema.matchAll(/^model (\w+) \{\n([\s\S]*?)^\}/gm)) {
    const nom = m[1]!;
    const corps = m[2]!;
    const carte = /@@map\("([a-z_]+)"\)/.exec(corps)?.[1];
    const table = carte ?? nom;
    if (!TABLE_DE_LA_FORMATION.test(table) && !MODELE_DE_LA_FORMATION.test(nom)) continue;
    for (const ligne of corps.split('\n')) {
      const c = /^\s+([a-zA-Z]\w*)\s+([A-Za-z]\w*)(\[\]|\?)?(.*)$/.exec(ligne);
      if (!c || modeles.has(c[2]!)) continue;
      colonnes.push({
        nom: `${table}.${/@map\("([a-z0-9_]+)"\)/.exec(c[4]!)?.[1] ?? c[1]!}`,
        type: c[2]!,
        facultative: c[3] === '?',
        natif: /@db\.(\w+)/.exec(c[4]!)?.[1] ?? null,
      });
    }
  }
  return colonnes;
}
const colonnesDeLaFormation = (schema: string): string[] =>
  colonnesDecrites(schema).map((c) => c.nom);

/**
 * The dictionary: one row per column, `| \`table.colonne\` | mesure | signe | garde | base | xAPI ou Caliper | ce
 * qu'elle revele | ce qu'on en fera |`. The cells may be padded with spaces: the commit hook runs Prettier on the contract, which aligns the table (a one-space
 * pattern read 1 of the 95 rows once Prettier had aligned them).
 */
function dictionnaire(contrat: string): Map<string, string[]> {
  const lignes = new Map<string, string[]>();
  for (const m of contrat.matchAll(/^\|\s*`([a-z_]+\.[a-z0-9_]+)`\s*\|(.*)\|$/gm))
    lignes.set(
      m[1]!,
      m[2]!.split('|').map((c) => c.trim()),
    );
  return lignes;
}

describe('contrat des donnees : chaque colonne de la formation decrite', () => {
  it('chaque colonne de chaque table de la formation a sa ligne dans le dictionnaire du contrat', () => {
    const colonnes = colonnesDeLaFormation(SCHEMA);
    // The reading of the schema found the tables: the seven of the export, the contents, the switch, the counter.
    expect(colonnes).toEqual(
      expect.arrayContaining([
        'learning_traces.notions',
        'learning_events.schema_version',
        'formation_preferences.suivi_refuse',
        'formation_erreurs_appareil.compte',
      ]),
    );
    const decrites = dictionnaire(CONTRAT);
    expect(colonnes.filter((c) => !decrites.has(c))).toEqual([]);
  });

  it('aucune ligne du dictionnaire ne nomme une colonne absente du schema, ni deux fois la meme', () => {
    const colonnes = new Set(colonnesDeLaFormation(SCHEMA));
    // Padded cells, as Prettier aligns the table (a one-space pattern read 1 row of 95).
    const lignes = [...CONTRAT.matchAll(/^\|\s*`([a-z_]+\.[a-z0-9_]+)`\s*\|/gm)].map((m) => m[1]!);
    // One row per column of the formation, no more: a reading that misses rows turns red here.
    expect(lignes).toHaveLength(colonnes.size);
    expect(new Set(lignes).size).toBe(lignes.length);
    expect(lignes.filter((c) => !colonnes.has(c))).toEqual([]);
  });

  it('chaque ligne dit sa mesure, un signe de la liste, une garde de la liste, sa base et son nom xAPI ou Caliper', () => {
    const lignes = dictionnaire(CONTRAT);
    expect(lignes.size).toBeGreaterThan(0);
    for (const [colonne, cases] of lignes) {
      expect(cases, colonne).toHaveLength(7);
      for (const c of cases) expect(c.length, colonne).toBeGreaterThan(0);
      for (const s of cases[1]!.split(', ')) expect(SIGNES, colonne).toContain(s);
      expect(GARDES, colonne).toContain(cases[2]);
    }
  });

  it('une colonne neuve d une table de la formation, ou une table neuve, se voit non decrite', () => {
    const neuf = SCHEMA.replace(
      'model FormationPreference {\n',
      'model FormationPreference {\n  vitesseLue Json? @map("vitesse_lue")\n',
    ).concat('\nmodel FormationFictive {\n  id String @id\n\n  @@map("formation_fictives")\n}\n');
    const decrites = dictionnaire(CONTRAT);
    expect(colonnesDeLaFormation(neuf).filter((c) => !decrites.has(c))).toEqual([
      'formation_preferences.vitesse_lue',
      'formation_fictives.id',
    ]);
  });

  it('un modele de la formation sans @@map est juge sous son nom de modele, et se voit non decrit', () => {
    const sansCarte = `${SCHEMA}\nmodel LearningFictif {\n  id    String @id\n  etat  String\n}\n`;
    const colonnes = colonnesDeLaFormation(sansCarte);
    const neuves = ['LearningFictif.id', 'LearningFictif.etat'];
    expect(colonnes).toEqual(expect.arrayContaining(neuves));
    const decrites = dictionnaire(CONTRAT);
    expect(colonnes.filter((c) => !decrites.has(c))).toEqual(neuves);
    // Today every model of the formation has its map: the same reading finds the thirteen tables, and nothing else.
    expect(new Set(colonnesDeLaFormation(SCHEMA).map((c) => c.split('.')[0])).size).toBe(13);
  });

  it('la garde est tant que le compte existe, et aucune purge a coder', () => {
    expect(CONTRAT).toContain('K16');
    expect(CONTRAT).toMatch(/aucune purge à date n'est codée, et aucune n'est à coder/);
  });

  it('le commentaire du schema dit le suivi eteint avant son accord, comme la colonne', () => {
    const avant = SCHEMA.slice(0, SCHEMA.indexOf('model FormationPreference {'));
    const commentaire = avant.slice(avant.lastIndexOf('\n}\n'));
    expect(commentaire).not.toMatch(/unless he refuses/);
    expect(commentaire).toMatch(/true by default/);
    expect(SCHEMA).toMatch(/suiviRefuse\s+Boolean\s+@default\(true\)/);
  });
});

/**
 * What each column reveals, and what is done with it. The second cell takes names from ONE closed table of the contract
 * (« Les usages »), or `aucun` and its reason: a vague purpose has no name there. A use that exists names the files that
 * read the column, a use to come names none, and every use quotes the words of the privacy page that announce it.
 */
type Usage = {
  readonly etat: string;
  readonly accord: string;
  readonly recoit: string;
  readonly fichiers: readonly string[];
  readonly annonces: readonly string[];
};
/** What a use says of the consent to the follow-up: asked for, not asked for, or no member behind the column. */
const ACCORDS = ['exigé', 'non demandé', 'aucun membre'];

function usagesDuContrat(contrat: string): Map<string, Usage> {
  const usages = new Map<string, Usage>();
  for (const m of contrat.matchAll(
    /^\|\s*`([a-z-]+)`\s*\|\s*(existe|éteint|prévu)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|$/gm,
  ))
    usages.set(m[1]!, {
      etat: m[2]!,
      accord: m[3]!,
      recoit: m[4]!,
      fichiers: [...m[5]!.matchAll(/`([^`]+)`/g)].map((f) => f[1]!),
      annonces: [...m[6]!.matchAll(/« ([^»]+) »/g)].map((a) => a[1]!),
    });
  return usages;
}

/** Words that say nothing of a fact, and words that judge him: neither has its place in « ce qu'elle révèle ». */
const VAGUE =
  /amélior|analys|statisti|optimis|personnalis|divers|interne à l.app|usage futur|au cas où|mieux (?:te |le )?(?:connaître|comprendre|servir)|du service|de l.expérience/i;
const JUGEMENT =
  /\b(?:paresseu|mauvais|faible|nul(?:le)?\b|sérieu|distrait|doué|motivé|intelligen|personnalité|émoti|stress)/i;

/**
 * The columns nothing reads and nothing announced will read, pinned: a column enters this list by a choice, never by an
 * empty cell. The first are never filled ; the others are kept today for the export alone.
 */
const VIDES = [
  'learning_quiz_attempts.deroule',
  'formation_free_answers.ai_response',
  'formation_free_answers.ai_responded_at',
  'formation_free_answers.deroule',
  ...[
    'id',
    'user_id',
    'packet_id',
    'event',
    'source',
    'packet',
    'rendered_text',
    'delivered_at',
    'seen_at',
    'helpful',
  ].map((c) => `formation_deliveries.${c}`),
  'formation_preferences.register',
  'formation_preferences.show_all',
  'formation_preferences.not_me_anymore_at',
  'training_ex_antes.exercise_ref',
];
const GARDEES_SANS_LECTEUR = [
  'learning_events.occurred_at',
  'formation_gains.genre',
  'formation_gains.preuve',
  'learning_traces.occurred_at',
  'formation_echanges.auteur_id',
  'formation_refus.porte',
];

const PAGE = JSON.stringify(PRIVACY_SECTION_9);
const source = (fichier: string) => lire(new URL(`../../../${fichier}`, import.meta.url));
/** The name the code gives a table or a column (`presented_at` is `presentedAt`). */
const enCode = (nom: string) => nom.replace(/_([a-z])/g, (_, l: string) => l.toUpperCase());

/** The queries a file makes on one table (`learning_events` is `db.learningEvent`), each with its arguments. */
function requetes(table: string, code: string): string {
  const debut = new RegExp(
    `\\.${enCode(table).replace(/s$/, '')}s?\\.(?:find[A-Za-z]+|groupBy|aggregate|count)\\(`,
    'g',
  );
  return [...code.matchAll(debut)]
    .map(({ index, 0: appel }) => {
      let fin = index + appel.length;
      for (let ouvertes = 1; ouvertes > 0 && fin < code.length; fin++)
        ouvertes += code[fin] === '(' ? 1 : code[fin] === ')' ? -1 : 0;
      return code.slice(index, fin);
    })
    .join('\n');
}

/**
 * Whether a file reads a column: a query on its own table selects it, groups by it, filters or sorts on it. A file that
 * only writes the field, or reads the same name in another table, does not use it. A use whose file is the schema (a
 * link, a setting, the course) needs the field to exist, no more.
 */
const lue = (colonne: string, fichier: string) => {
  const [table, nom] = colonne.split('.') as [string, string];
  const c = enCode(nom);
  const lecture = `\\b${c}: true\\b|by: \\[[^\\]]*'${c}'|(?:where|orderBy): \\{[^}]*\\b${c}\\b`;
  return fichier.endsWith('.prisma')
    ? new RegExp(`\\b${c}\\b`).test(source(fichier))
    : new RegExp(lecture).test(requetes(table, source(fichier)));
};

function ecartsDesUsages(contrat: string): string[] {
  const usages = usagesDuContrat(contrat);
  const ecarts: string[] = [];
  for (const [nom, u] of usages) {
    if (!ACCORDS.includes(u.accord)) ecarts.push(`${nom} : accord`);
    if (u.recoit.length < 20 || VAGUE.test(u.recoit)) ecarts.push(`${nom} : vague`);
    // A use to come has no file yet ; a use that exists, or is written and off, names at least one.
    if ((u.etat === 'prévu') !== (u.fichiers.length === 0)) ecarts.push(`${nom} : fichiers`);
    if (u.accord === 'aucun membre') continue;
    // On, it is announced ; off, the page says nothing of it yet, and the cell says so.
    const annoncee = u.annonces.length > 0 && u.annonces.every((a) => PAGE.includes(a));
    if (u.etat === 'éteint' ? u.annonces.length > 0 : !annoncee) ecarts.push(`${nom} : annonce`);
  }
  for (const [colonne, cases] of dictionnaire(contrat)) {
    const [, signe, garde, , , revele, fera] = cases;
    const sansUsage = VIDES.includes(colonne) || GARDEES_SANS_LECTEUR.includes(colonne);
    if (!revele || revele.split(' ').length < 2 || VAGUE.test(revele) || JUGEMENT.test(revele))
      ecarts.push(`${colonne} : revele`);
    if (sansUsage) {
      if (!/^aucun : \S+ \S+/.test(fera ?? '')) ecarts.push(`${colonne} : sans usage`);
      continue;
    }
    for (const nom of (fera ?? '').split(', ')) {
      const u = usages.get(nom.replace(/^`(.+)`$/, '$1'));
      if (!u) {
        ecarts.push(`${colonne} : usage « ${nom} »`);
        continue;
      }
      // What only his consent allows is never asked of a column kept without it, nor the other way round.
      if (u.accord === 'exigé' && garde !== 'accord')
        ecarts.push(`${colonne} : ${nom} sans accord`);
      if ((u.accord === 'aucun membre') !== (garde === 'sans membre') && nom !== '`ouverture`')
        ecarts.push(`${colonne} : ${nom} et ses membres`);
      if (nom === '`mecanique`' && signe !== 'aucun') ecarts.push(`${colonne} : mecanique`);
      if (u.fichiers.length > 0 && !u.fichiers.some((f) => lue(colonne, f)))
        ecarts.push(`${colonne} : ${nom} ne la lit pas`);
    }
  }
  return ecarts;
}

describe('contrat des donnees : ce que chaque colonne revele, et ce qu on en fait', () => {
  /** The contract with one cell of a column replaced: a change simulated here, never written. */
  const avec = (colonne: string, rang: 'revele' | 'fera', texte: string) =>
    CONTRAT.replace(
      new RegExp(`^\\|\\s*\`${colonne.replace('.', '\\.')}\`\\s*\\|.*$`, 'm'),
      (ligne) => {
        const cases = ligne.split('|');
        cases[rang === 'revele' ? 7 : 8] = ` ${texte} `;
        return cases.join('|');
      },
    );

  it('chaque colonne dit un fait et un usage qui existe, qui est eteint ou qui est annonce', () => {
    const usages = usagesDuContrat(CONTRAT);
    expect(usages.size).toBeGreaterThan(10);
    expect(ecartsDesUsages(CONTRAT)).toEqual([]);
    // No use is written for nothing: each one is the use of a column.
    const pris = new Set([...dictionnaire(CONTRAT).values()].flatMap((c) => c[6]!.split(', ')));
    expect([...usages.keys()].filter((u) => !pris.has(`\`${u}\``))).toEqual([]);
  });

  it('une case vide, une phrase vague ou un jugement se voit', () => {
    const colonne = 'learning_traces.payload';
    for (const texte of ['', 'temps', 'amélioration du service', 'analyse', 'un membre distrait'])
      expect(ecartsDesUsages(avec(colonne, 'revele', texte)), texte).toEqual([
        `${colonne} : revele`,
      ]);
    for (const texte of [
      '',
      'amélioration du service',
      'analyse',
      'statistiques',
      'le bilan',
      '`profil`',
    ])
      expect(ecartsDesUsages(avec(colonne, 'fera', texte)), texte).toEqual([
        `${colonne} : usage « ${texte} »`,
      ]);
    // One good name does not cover a bad one beside it.
    expect(ecartsDesUsages(avec(colonne, 'fera', '`bilan`, analyse'))).toEqual([
      `${colonne} : usage « analyse »`,
    ]);
  });

  it('un usage que son accord seul permet, ou que rien ne lit, est refuse', () => {
    expect(ecartsDesUsages(avec('formation_free_answers.answer_text', 'fera', '`cours`'))).toEqual([
      'formation_free_answers.answer_text : `cours` sans accord',
    ]);
    expect(ecartsDesUsages(avec('learning_traces.appareil', 'fera', '`appel`'))).toEqual([
      'learning_traces.appareil : `appel` ne la lit pas',
    ]);
    expect(
      ecartsDesUsages(avec('formation_free_answers.answer_text', 'fera', '`mecanique`')),
    ).toEqual(
      ['formation_free_answers.answer_text : `mecanique`'].map((e) =>
        e.replace('`mecanique`', 'mecanique'),
      ),
    );
    // Writing is not reading: the file of the gains writes this column, and no screen takes it back.
    expect(ecartsDesUsages(avec('formation_gains.version_regle', 'fera', '`maitrises`'))).toEqual([
      'formation_gains.version_regle : `maitrises` ne la lit pas',
    ]);
    // The same name in another table is not this column: the file reads the hour of his texts and the content of his
    // self-assessments, never the hour of a gain nor a trace.
    for (const colonne of ['formation_gains.created_at', 'learning_traces.payload'])
      expect(ecartsDesUsages(avec(colonne, 'fera', '`avant-apres`')), colonne).toEqual([
        `${colonne} : \`avant-apres\` ne la lit pas`,
      ]);
    // « No use » is a choice pinned above, never a way out of the table.
    expect(
      ecartsDesUsages(
        avec('formation_free_answers.answer_text', 'fera', 'aucun : plus rien ne la lit'),
      ),
    ).toEqual(['formation_free_answers.answer_text : usage « aucun : plus rien ne la lit »']);
    expect(ecartsDesUsages(avec('formation_gains.preuve', 'fera', ''))).toEqual([
      'formation_gains.preuve : sans usage',
    ]);
  });

  it('un usage que la page n annonce pas, ou sans fichier, est refuse', () => {
    const casse = (de: RegExp, vers: string) => ecartsDesUsages(CONTRAT.replace(de, vers));
    const ligne = (nom: string) => new RegExp(`^(\\|\\s*\`${nom}\`.*)« .+ »`, 'm');
    expect(casse(ligne('bilan'), '$1« vendre un profil de toi »')).toEqual(['bilan : annonce']);
    expect(casse(ligne('revisions'), '$1rien')).toEqual(['revisions : annonce']);
    // Two quotes, both on the page: each one counts, and one good quote does not cover a bad one beside it.
    expect(casse(ligne('cours'), '$1« améliorer le cours » ; « choisir tes révisions »')).toEqual(
      [],
    );
    expect(casse(ligne('cours'), '$1« améliorer le cours » ; « vendre un profil »')).toEqual([
      'cours : annonce',
    ]);
    expect(casse(/^(\|\s*`bilan`\s*\|\s*)prévu/m, '$1existe')).toEqual(['bilan : fichiers']);
  });
});

/**
 * The exchange names (point 11 of the contract): what a later conversion to xAPI writes in place of our
 * local keys. No code uses them yet, so they live in the contract, and this test carries their literal value: a
 * statement already sent is found again by its exact name only. A name is added, never changed.
 */
const JAMAIS =
  'un nom d echange ne change plus jamais : une declaration deja partie ne se retrouve que par son nom exact';

const BASE = 'tag:fxmilyapp.com,2026-11:formation';
/** Address, and the cell of the columns whose value fills its last part. */
const ADRESSES: readonly (readonly [string, string])[] = [
  ['unite/<unit_key>', '`unit_key`'],
  ['question/<module>/<item_id>', '`item_id`'],
  ['question-libre/<question_key>', '`question_key`'],
  ['notion/<notion_id>', '`notion_id`'],
  ['objectif/<objectif_id>', '`objectif_id`'],
  ['serie/<series_id>', '`series_id`'],
  ['choix/<champ>', '`payload.champ`'],
  ['accord/testeur', 'aucune'],
  ['grille/<instrument_version>', '`instrument_version`'],
  ['exercice/<exercise_ref>', '`exercise_ref`'],
  ['paquet/<packet_id>', '`packet_id`'],
  ['gain/<cle>', '`cle`'],
  ['texte-ecrit/<free_answer_id>', '`free_answer_id`'],
  ['marche/<paire>', '`paire`'],
];
const EXTENSIONS = [
  'ext/learning_events/payload',
  'ext/learning_events/recorded_at',
  'ext/learning_events/schema_version',
  'ext/learning_traces/visite',
  'ext/learning_traces/payload',
  'ext/learning_traces/recorded_at',
  'ext/learning_traces/schema_version',
  'ext/learning_traces/appareil',
  'ext/learning_quiz_attempts/binaire',
  'ext/learning_quiz_attempts/contexte_neuf',
  'ext/learning_quiz_attempts/ordre',
  'ext/learning_quiz_attempts/presented_at',
  'ext/learning_quiz_attempts/deroule',
  'ext/learning_quiz_attempts/certitude',
  'ext/learning_quiz_attempts/piege',
  'ext/formation_free_answers/moment',
  'ext/formation_free_answers/deroule',
  'ext/formation_free_answers/presented_at',
  'ext/formation_free_answers/updated_at',
  'ext/formation_deliveries/event',
  'ext/formation_deliveries/packet',
  'ext/training_ex_antes/rubrics',
];
const EXTENSIONS_DU_PROFIL_VIDEO: readonly (readonly [string, string])[] = [
  ['session-id', '`visite`'],
  ['played-segments', '`payload.plages`'],
  ['length', '`payload.dureeSec` (le lecteur), ou la durée du tableau plus bas (le parcours)'],
  ['progress', '`payload.plages` rapportées à la durée'],
];
const VERBES_A_NOUS: readonly (readonly [string, string])[] = [
  [
    'verbe/preference-modifiee',
    "Le membre a changé un de ses choix dans la formation : l'objet est le choix, le résultat sa valeur.",
  ],
  [
    'verbe/accord-testeur',
    "Le titulaire d'un compte de test a accepté d'essayer la formation avant son ouverture.",
  ],
];
/**
 * Key and seconds, pinned here: a line is added, never changed, so a stored fingerprint always finds its own. The video
 * id of each key is read from parcours.ts, the one file allowed to hold a video id (formation-module.test.ts).
 */
const DUREES_PAR_CLE: readonly (readonly [string, number])[] = [
  ['independance-education.video.1', 1132],
  ['parametres-tradingview.video.1', 2258],
  ['prop-firms.video.1', 1434],
  ['comprehension-de-marche.video.1', 4023],
  ['comprehension-de-marche.video.2', 1497],
  ['comprehension-de-marche.video.3', 2732],
  ['analyse-technique-et-gestion.video.1', 2664],
  ['analyse-technique-et-gestion.video.2', 904],
  ['analyse-technique-et-gestion.video.3', 2894],
  ['analyse-technique-et-gestion.video.4', 3406],
];
const VIDEO_DE_LA_CLE = new Map(
  PARCOURS.flatMap((m) => m.videos.map((v) => [cleVideo(m.id, v), v.vimeoId] as const)),
);
/** Key, video, seconds, as the contract's table writes them. A key unknown to the path has no video: the test turns red. */
const DUREES: readonly (readonly [string, string, number])[] = DUREES_PAR_CLE.map(
  ([cle, s]) => [cle, VIDEO_DE_LA_CLE.get(cle) ?? 'cle-absente-du-parcours', s] as const,
);
const GENRE_RESERVE = 'compte-rendu-vu';

describe('contrat des donnees : les noms d echange, fixes avant l ouverture', () => {
  it('l adresse de base des contenus est celle-ci, a la lettre', () => {
    const lues = [...CONTRAT.matchAll(/^`([^`]+)`$/gm)].map((m) => m[1]!);
    expect(lues, JAMAIS).toEqual([BASE]);
    // RFC 4151: a domain held on a date, then a name of ours ; an IRI with no host to serve.
    expect(BASE).toMatch(/^tag:[a-z0-9-]+(?:\.[a-z0-9-]+)+,\d{4}(?:-\d{2}){0,2}:[a-z]+$/);
    // The full address of one unit, as the contract spells it.
    expect(CONTRAT).toContain(`\`${BASE}/unite/<unit_key>\``);
  });

  it('chaque adresse de contenu est celle-ci, a la lettre, et aucune ne se confond avec une autre', () => {
    const lues = [
      ...CONTRAT.matchAll(/^\|\s*`([a-z-]+\/[^`]+)`\s*\|[^|]+\|\s*([^|]+?)\s*\|$/gm),
    ].map((m) => [m[1]!, m[2]!]);
    expect(lues, JAMAIS).toEqual(ADRESSES);
    // Two addresses never share their first part, nor take the one of the verbs or the extensions.
    const prefixes = [...ADRESSES.map(([a]) => a.split('/')[0]!), 'verbe', 'ext'];
    expect(new Set(prefixes).size).toBe(prefixes.length);
    // Every column an address names is a column of the formation.
    const colonnes = new Set(colonnesDeLaFormation(SCHEMA).map((c) => c.split('.')[1]!));
    for (const [adresse, colonne] of ADRESSES)
      if (colonne !== 'aucune')
        expect(colonnes, adresse).toContain(colonne.replaceAll('`', '').split('.')[0]);
  });

  it('chaque extension du dictionnaire a son nom, et chaque nom fixe designe encore sa colonne', () => {
    // What the dictionary sends to an extension, or to `stored` (which the receiving software sets itself).
    const versUneExtension = [...dictionnaire(CONTRAT)]
      .filter(([, cases]) => /extensions|`stored`/.test(cases[4]!.split(' ; Caliper')[0]!))
      .map(([colonne]) => `ext/${colonne.replace('.', '/')}`);
    const lues = [...CONTRAT.matchAll(/`(ext\/[a-z_]+\/[a-z0-9_]+)`/g)].map((m) => m[1]!);
    expect(lues, JAMAIS).toEqual(EXTENSIONS);
    expect([...versUneExtension].sort()).toEqual([...EXTENSIONS].sort());
    expect(CONTRAT).toContain('`ext/<table>/<colonne>/<champ>`');
  });

  it('les extensions du profil video se remplissent depuis la trace d une video', () => {
    const lues = [...CONTRAT.matchAll(/^\|\s*`([a-z]+(?:-[a-z]+)*)`\s*\|\s*(`[^|]+?)\s*\|$/gm)].map(
      (m) => [m[1]!, m[2]!],
    );
    expect(lues, JAMAIS).toEqual(EXTENSIONS_DU_PROFIL_VIDEO);
    expect(Object.keys(MesureVideoSchema.shape)).toEqual(
      expect.arrayContaining(['plages', 'dureeSec']),
    );
  });

  it('les deux verbes a nous et leur definition sont ceux-ci, a la lettre', () => {
    const lus = [...CONTRAT.matchAll(/^\|\s*`(verbe\/[a-z-]+)`\s*\|\s*([^|]+?)\s*\|$/gm)].map(
      (m) => [m[1]!, m[2]!],
    );
    expect(lus, JAMAIS).toEqual(VERBES_A_NOUS);
  });

  it('chaque heure de la formation est sans fuseau en base, donc en UTC, sauf les deux jours de Paris', () => {
    const heures = colonnesDecrites(SCHEMA).filter((c) => c.type === 'DateTime');
    expect(heures.length).toBeGreaterThan(15);
    expect(heures.filter((c) => c.natif !== null).map((c) => `${c.nom} ${c.natif}`)).toEqual([
      'formation_refus.jour Date',
      'formation_erreurs_appareil.jour Date',
    ]);
    expect(CONTRAT).toContain('Toutes les heures de ces tables sont en UTC.');
  });

  it('une heure sans fuseau venue du navigateur est refusee, et un decalage garde l instant', () => {
    const evenement = (occurredAt: string) =>
      EvenementSchema.safeParse({
        kind: 'video_declaree_vue',
        eventKey: '00000000-0000-4000-8000-000000000901',
        occurredAt,
        unitKey: 'independance-education.video.1',
        payload: {},
      });
    const trace = (occurredAt: string) =>
      TraceSchema.safeParse({
        kind: 'carte',
        traceKey: '00000000-0000-4000-8000-000000000902',
        visite: '00000000-0000-4000-8000-000000000903',
        occurredAt,
        unitKey: 'independance-education.carte.carte-a',
        mesure: { visibleMs: 1000, blocsAtteints: 1, blocsTotal: 2, remontees: 0 },
      });
    for (const juger of [evenement, trace]) {
      expect(juger('2026-09-27T10:00:00').success).toBe(false);
      expect(juger('2026-09-27T08:00:00Z').success).toBe(true);
      const lu = juger('2026-09-27T10:00:00+02:00');
      // Same instant, spelled in UTC: what the base keeps and what the export writes.
      expect(lu.success && new Date(lu.data.occurredAt).toISOString()).toBe(
        '2026-09-27T08:00:00.000Z',
      );
    }
  });

  it('le reglage de production ne pose aucun fuseau', () => {
    // The compose file only: a zone set at initdb or by ALTER DATABASE is not read here (point 8 of the contract).
    const prod = lire(
      new URL('../../../../../ops/docker/docker-compose.prod.yml', import.meta.url),
    );
    expect(prod).toMatch(/image: postgres:/);
    expect(prod).not.toMatch(/\b(?:PG)?TZ\s*[:=]|timezone\s*[:=]/i);
  });

  it('la duree de chaque video se lit en clair, et une empreinte gardee n en nomme qu une', () => {
    const lues = [
      ...CONTRAT.matchAll(/^\|\s*`([a-z-]+\.video\.\d+)`\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|$/gm),
    ].map((m) => [m[1]!, m[2]!, Number(m[3]!)]);
    expect(lues, JAMAIS).toEqual(DUREES);
    // Every video of the path, archived ones included: a duration changed in place turns red.
    for (const m of PARCOURS)
      for (const v of m.videos)
        expect(DUREES, 'une duree corrigee ajoute une ligne, l ancienne reste').toContainEqual([
          cleVideo(m.id, v),
          v.vimeoId,
          v.dureeSec,
        ]);
    const empreintes = DUREES.map(([, video, s]) => empreinteVideo(video, s));
    expect(new Set(empreintes).size).toBe(DUREES.length);
  });

  it('le compte rendu vu est reserve aux traces sous accord, sous ce seul nom', () => {
    const ligne = genresDuContrat(CONTRAT).find((g) => g.genre === GENRE_RESERVE);
    expect(ligne, JAMAIS).toMatchObject({
      table: 'learning_traces',
      heure: 'occurred_at',
      resultat: 'payload.visibleMs',
    });
    // Under the consent of the follow-up, like every trace: erased when he takes it back.
    expect(dictionnaire(CONTRAT).get('learning_traces.kind')?.[2]).toBe('accord');
    // Only its name and its place are taken: what its `unit_key` names (a module, a week, the whole path) is left to
    // the lot of the screen, and the verb never enters the name of its object.
    expect(CONTRAT).not.toContain(`.${GENRE_RESERVE}\``);
    expect(CONTRAT).toContain("ce que nomme son `unit_key` est laissé au lot de l'écran");
    // The name fits its column, and the time seen is the one a card already measures.
    expect(GENRE_RESERVE.length).toBeLessThanOrEqual(16);
    expect(Object.keys(MesureCarteSchema.shape)).toContain('visibleMs');
    // Today nothing writes it ; the day a kind for a report exists, it is this one, never in the journal.
    const desRapports = (genres: readonly string[]) =>
      genres.filter((g) => /rendu|rapport|bilan/.test(g));
    expect(desRapports(EVENT_KINDS)).toEqual([]);
    expect(desRapports(TRACE_KINDS).filter((g) => g !== GENRE_RESERVE)).toEqual([]);
  });
});

/**
 * Proof that a conversion will lose nothing (the table of kinds): every kind of data names what fills the
 * actor, the verb, the object, the hour and, where there is one, the result of an xAPI statement. The journal is judged
 * on its witness (`contrat-evenements.json`, one stored row per kind: the part must be FILLED in it), the other tables
 * on the schema (a column that may be empty fills nothing).
 */
type Genre = Readonly<
  Record<
    'genre' | 'table' | 'signe' | 'acteur' | 'verbe' | 'objet' | 'objetCase' | 'heure' | 'resultat',
    string
  >
>;
/** The name a cell starts with, without its backticks and the note after it ; the cell itself when it has none. */
const nomDe = (c: string | undefined) => /^`([^`]+)`/.exec(c ?? '')?.[1] ?? c ?? '';

function genresDuContrat(contrat: string): Genre[] {
  return [
    ...contrat.matchAll(/^\|\s*`([a-z_-]+)`(?: \(réservé\))?\s*\|\s*`([a-z_]+)`\s*\|(.*)\|$/gm),
  ].map((m) => {
    const [signe, acteur, verbe, objet, heure, resultat] = m[3]!.split('|').map((c) => c.trim());
    return {
      genre: m[1]!,
      table: m[2]!,
      signe: signe ?? '',
      acteur: nomDe(acteur),
      verbe: nomDe(verbe),
      objet: nomDe(objet),
      objetCase: objet ?? '',
      heure: nomDe(heure),
      resultat: nomDe(resultat),
    };
  });
}

/**
 * The addresses of point 11 a kind's object takes: the ones its cell names by their first part (`question/`), else
 * the one whose column fills it. A cell names them where its column alone would lead to the wrong one (relecture
 * V6-DATA, m2: the unit key of an answer holds a question, never a step).
 */
function adressesDeLObjet(g: Genre): string[] {
  const nommees = new Set([...g.objetCase.matchAll(/`([a-z-]+)\/[^`]*`/g)].map((m) => m[1]!));
  if (nommees.size > 0)
    return ADRESSES.map(([a]) => a).filter((a) => nommees.has(a.split('/')[0]!));
  const parColonne = ([a, c]: readonly [string, string]) =>
    c === 'aucune' ? a === g.objet : c.replaceAll('`', '') === g.objet;
  return ADRESSES.filter(parColonne).map(([a]) => a);
}

type Temoin = {
  readonly formeRemplacee?: string;
  /** What its writer received: a sending of `EvenementSchema` when its kind is the one of a journal row. */
  readonly envoi?: Readonly<Record<string, unknown>>;
  readonly ecrite: Readonly<Record<string, unknown>> & { readonly kind: string };
};
/** What judges a sending of the journal: `EvenementSchema`, or a stand-in that lets a field go, in a test. */
type Ecrivain = {
  readonly safeParse: (envoi: unknown) => {
    readonly success: boolean;
    readonly error?: { readonly issues: readonly { readonly path: readonly PropertyKey[] }[] };
  };
};
const TEMOIN = (
  JSON.parse(lire(new URL('./contrat-evenements.json', import.meta.url))) as {
    readonly lignes: readonly Temoin[];
  }
).lignes;

const VERBES_DE_LA_NORME = [
  'initialized',
  'completed',
  'experienced',
  'responded',
  'answered',
  'interacted',
  'commented',
];
/** The kinds that are a bare fact: every other one has a result. */
const SANS_RESULTAT = [
  'unite_deverrouillee',
  'unite_completee',
  'video_declaree_vue',
  'accord_testeur',
];
/** The one hour that may be empty: the fact exists only once it is filled (a packet seen). */
const FAIT_SI_REMPLI = ['formation_deliveries.seen_at'];
/** A state, not a fact: each of its changes is a `preference_modifiee` of the journal. */
const ETATS = ['formation_preferences'];

/** Every kind of data a member leaves: the closed lists of the code, then the tables of one kind, read in the schema. */
const GENRES: readonly string[] = [
  ...new Set([
    ...EVENT_KINDS,
    ...TRACE_KINDS,
    GENRE_RESERVE,
    ...colonnesDeLaFormation(SCHEMA)
      .filter((c) => c.endsWith('.user_id'))
      .map((c) => c.split('.')[0]!)
      .filter((table) => !['learning_events', 'learning_traces', ...ETATS].includes(table)),
  ]),
];

/** A column path (`payload.champ`) read in a stored row, whose fields are the ones of the code (`unitKey`). */
const valeur = (ligne: unknown, chemin: string): unknown =>
  chemin
    .split('.')
    .map((k) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()))
    .reduce<unknown>((o, k) => (o as Record<string, unknown> | null | undefined)?.[k], ligne);

/** Where a stored column comes from in a sending: its own field, or the field of its payload (`objectif_id`). */
const camel = (chemin: string) => chemin.replace(/_([a-z])/g, (_, l: string) => l.toUpperCase());
const champDeLEnvoi = (envoi: unknown, chemin: string): string | undefined =>
  [camel(chemin), `payload.${camel(chemin)}`].find((c) => valeur(envoi, c) !== undefined);

/** A sending without one field (`payload.objectifId`): a new object, the witness is never touched. */
function sans(envoi: unknown, chemin: string): unknown {
  const [tete, ...reste] = chemin.split('.');
  const o = envoi as Readonly<Record<string, unknown>>;
  return reste.length === 0
    ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== tete))
    : { ...o, [tete!]: sans(o[tete!], reste.join('.')) };
}

/** The keys of the charge of each trace kind, as its code measures it ; the reserved kind measures as a card. */
const CHARGES: Readonly<Record<string, readonly string[]>> = {
  carte: Object.keys(MesureCarteSchema.shape),
  video: Object.keys(MesureVideoSchema.shape),
  [GENRE_RESERVE]: Object.keys(MesureCarteSchema.shape),
};

function ecartsDesGenres(
  contrat: string,
  attendus: readonly string[] = GENRES,
  temoins: readonly Temoin[] = TEMOIN,
  ecrivain: Ecrivain = EvenementSchema,
): string[] {
  const colonnes = new Map(colonnesDecrites(SCHEMA).map((c) => [c.nom, c]));
  const genres = genresDuContrat(contrat);
  const noms = genres.map((g) => g.genre);
  const ecarts = [
    ...attendus.filter((g) => !noms.includes(g)).map((g) => `${g} : aucune ligne`),
    ...noms
      .filter((g, i) => !attendus.includes(g) || noms.indexOf(g) !== i)
      .map((g) => `${g} : ligne en trop`),
  ];
  for (const g of genres) {
    const nomComplet = (chemin: string) => `${g.table}.${chemin.split('.')[0]!}`;
    const colonne = (chemin: string) => colonnes.get(nomComplet(chemin));
    const lignes = temoins
      .filter((t) => t.ecrite.kind === g.genre && !t.formeRemplacee)
      .map((t) => t.ecrite);
    const duJournal = g.table === 'learning_events';
    const remplie = (chemin: string) =>
      duJournal
        ? colonne(chemin) !== undefined &&
          lignes.length > 0 &&
          lignes.every((l) => (valeur(l, chemin) ?? null) !== null)
        : colonne(chemin)?.facultative === false || FAIT_SI_REMPLI.includes(nomComplet(chemin));
    // The witness proves one row of the journal, the code of its writer every row: a sending
    // of the kind without the field is refused, on that field or on the object that holds it.
    const envois = temoins.map((t) => t.envoi).filter((e) => e?.kind === g.genre);
    const exigee = (chemin: string) =>
      !duJournal ||
      (envois.length > 0 &&
        envois.every((e) => {
          const champ = champDeLEnvoi(e, chemin);
          if (champ === undefined || !ecrivain.safeParse(e).success) return false;
          const refus = ecrivain.safeParse(sans(e, champ));
          return (
            !refus.success &&
            (refus.error?.issues ?? []).some((i) => {
              const p = i.path.map(String).join('.');
              return p !== '' && (p === champ || champ.startsWith(`${p}.`));
            })
          );
        }));
    // A result may be « nothing said » (a column that may be empty), never a name that is nowhere ; a field of the
    // charge of a trace is one its code measures.
    const portee = (chemin: string) =>
      colonne(chemin) !== undefined &&
      (duJournal
        ? lignes.length > 0 && lignes.every((l) => valeur(l, chemin) !== undefined)
        : !chemin.includes('.') || (CHARGES[g.genre] ?? []).some((k) => chemin === `payload.${k}`));

    const juge: readonly (readonly [string, boolean])[] = [
      ['acteur', g.acteur === 'user_id' && remplie(g.acteur)],
      [
        'verbe',
        VERBES_DE_LA_NORME.includes(g.verbe) || VERBES_A_NOUS.some(([verbe]) => verbe === g.verbe),
      ],
      [
        'objet',
        ADRESSES.some(([a, c]) => c === 'aucune' && a === g.objet) ||
          (remplie(g.objet) && exigee(g.objet)),
      ],
      ['heure', colonne(g.heure)?.type === 'DateTime' && remplie(g.heure) && exigee(g.heure)],
      [
        'resultat',
        SANS_RESULTAT.includes(g.genre) ? g.resultat === 'sans objet' : portee(g.resultat),
      ],
    ];
    for (const [part, tenue] of juge) if (!tenue) ecarts.push(`${g.genre} : ${part}`);
  }
  return ecarts;
}

describe('contrat des donnees : chaque genre porte de quoi remplir une declaration', () => {
  /** The contract with one cell of a kind replaced: a change simulated here, never written. */
  const avecCase = (genre: string, rang: number, texte: string) =>
    CONTRAT.replace(
      new RegExp(`^\\|\\s*\`${genre}\`[^|]*\\|\\s*\`[a-z_]+\`\\s*\\|.*$`, 'm'),
      (ligne) =>
        ligne
          .split('|')
          .map((c, i) => (i === rang ? ` ${texte} ` : c))
          .join('|'),
    );
  const [ACTEUR, VERBE, OBJET, HEURE, RESULTAT] = [4, 5, 6, 7, 8] as const;

  it('chaque genre a sa ligne : acteur, verbe, objet et heure remplis, et son resultat s il en a un', () => {
    // The lists read something: nine facts of the journal, the traces, and the four tables of one kind.
    expect(GENRES).toEqual(
      expect.arrayContaining([
        'erreur_expliquee',
        'reponse',
        'learning_quiz_attempts',
        'formation_free_answers',
        'formation_deliveries',
        'training_ex_antes',
      ]),
    );
    expect(ecartsDesGenres(CONTRAT)).toEqual([]);
    for (const g of genresDuContrat(CONTRAT))
      for (const s of g.signe.split(', ')) expect(SIGNES, g.genre).toContain(s);
  });

  it('l objet de chaque genre a son adresse au point 11', () => {
    const adresses = genresDuContrat(CONTRAT).map((g) => [g.genre, adressesDeLObjet(g)] as const);
    // One address per object, but two: the statement an explanation explains has none (found by its own id), an
    // answer has the two kinds of question.
    expect(adresses.filter(([, a]) => a.length !== 1).map(([g]) => g)).toEqual([
      'erreur_expliquee',
      'reponse',
    ]);
    expect(adresses.find(([g]) => g === 'erreur_expliquee')?.[1]).toEqual([]);
    // An answer keeps its question in `unit_key`: its object is that question, never a step.
    expect(adresses.find(([g]) => g === 'reponse')?.[1], JAMAIS).toEqual([
      'question/<module>/<item_id>',
      'question-libre/<question_key>',
    ]);
  });

  it('un identifiant de question n est jamais repris, et ce que le chargeur ne voit pas reste a comparer', () => {
    const lu = CONTRAT.replace(/\s+/g, ' ');
    expect(lu, JAMAIS).toContain(
      "Un `item_id` n'est jamais repris pour une autre question, même une fois la sienne retirée",
    );
    expect(lu).toContain(
      "à chaque chargement après l'ouverture, comparer les identifiants des banques à ceux de toutes les versions chargées depuis l'ouverture",
    );
    expect(lu, JAMAIS).toContain(
      "La même règle vaut pour `question_key`, `notion_id`, `objectif_id` et la carte d'un `unit_key`",
    );
  });

  it('un genre sans acteur, sans verbe, sans objet, sans heure ou sans resultat se voit', () => {
    const cas: readonly (readonly [string, number, string, string])[] = [
      ['auto_evaluation', ACTEUR, '', 'acteur'],
      ['auto_evaluation', VERBE, '', 'verbe'],
      ['preference_modifiee', VERBE, '`verbe/inconnu`', 'verbe'],
      // Its row has no unit: the column exists, its stored row leaves it empty.
      ['auto_evaluation', OBJET, '`unit_key`', 'objet'],
      ['exercice_joue', OBJET, '', 'objet'],
      ['carte', HEURE, '`payload`', 'heure'],
      ['learning_quiz_attempts', HEURE, '`presented_at`', 'heure'],
      ['erreur_expliquee', RESULTAT, 'sans objet', 'resultat'],
      ['erreur_expliquee', RESULTAT, '`payload.motif`', 'resultat'],
      // A column that may be empty never fills an object.
      ['training_ex_antes', OBJET, '`exercise_ref`', 'objet'],
      // A field of the charge of a trace is one its code measures.
      ['carte', RESULTAT, '`payload.inexistant`', 'resultat'],
      [GENRE_RESERVE, RESULTAT, '`payload.vuMs`', 'resultat'],
    ];
    for (const [genre, rang, texte, part] of cas)
      expect(ecartsDesGenres(avecCase(genre, rang, texte)), `${genre} ${part}`).toEqual([
        `${genre} : ${part}`,
      ]);
  });

  it('un genre neuf sans ligne, une ligne sans genre et un genre sans temoin se voient', () => {
    expect(ecartsDesGenres(CONTRAT, [...GENRES, 'geste_neuf'])).toEqual([
      'geste_neuf : aucune ligne',
    ]);
    expect(
      ecartsDesGenres(
        CONTRAT,
        GENRES.filter((g) => g !== 'rappel'),
      ),
    ).toEqual(['rappel : ligne en trop']);
    const sansRappel = TEMOIN.filter((l) => l.ecrite.kind !== 'rappel');
    expect(ecartsDesGenres(CONTRAT, GENRES, sansRappel)).toEqual([
      'rappel : acteur',
      'rappel : objet',
      'rappel : heure',
      'rappel : resultat',
    ]);
  });

  it('un objet ou une heure que le code du journal laisse vide se voit, meme rempli dans son temoin', () => {
    // A writer whose code lets the field go, while the witness row still carries it.
    const laissant = (genre: string, champ: string): Ecrivain => ({
      safeParse: (envoi) => {
        const e = envoi as Readonly<Record<string, unknown>>;
        return e.kind === genre && e[champ] === undefined
          ? { success: true }
          : EvenementSchema.safeParse(envoi);
      },
    });
    expect(
      ecartsDesGenres(CONTRAT, GENRES, TEMOIN, laissant('unite_completee', 'unitKey')),
    ).toEqual(['unite_completee : objet']);
    expect(ecartsDesGenres(CONTRAT, GENRES, TEMOIN, laissant('rappel', 'occurredAt'))).toEqual([
      'rappel : heure',
    ]);
  });

  it('un envoi refuse pour une autre raison ne prouve pas que son champ est exige', () => {
    // A writer that refuses the sending without its unit, but says so on the path given here.
    const refusant = (path: readonly string[]): Ecrivain => ({
      safeParse: (envoi) => {
        const e = envoi as Readonly<Record<string, unknown>>;
        return e.kind === 'unite_completee' && e.unitKey === undefined
          ? { success: false, error: { issues: [{ path }] } }
          : EvenementSchema.safeParse(envoi);
      },
    });
    // On another field, on none, or on a field whose name only begins like it.
    for (const path of [['eventKey'], [], ['unit']]) {
      const ecarts = ecartsDesGenres(CONTRAT, GENRES, TEMOIN, refusant(path));
      expect(ecarts, `refus sur [${path.join('.')}]`).toEqual(['unite_completee : objet']);
    }
    // The same writer on the field itself: proved, nothing to say.
    expect(ecartsDesGenres(CONTRAT, GENRES, TEMOIN, refusant(['unitKey']))).toEqual([]);
  });
});
