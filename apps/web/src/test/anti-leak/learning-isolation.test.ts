import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Suite v3, phase 04 : isolation of the learning data, in both directions (REGLES §6, §8 quinquies, point 1).
 * Sibling of `tracking-isolation.test.ts` and `training-isolation.test.ts`.
 *
 *   1. SCHEMA : each member model of the pedagogy has ONE relation to `User`, with `onDelete: Cascade`
 *      (the account purge goes through the cascade), and none to a trade, a score, a replay session or
 *      a monthly snapshot ; the two content models carry no `userId` and no relation at all.
 *   2. SOURCE, pedagogy side : `lib/pedagogie/**` imports no frozen scoring surface and reads no P&L
 *      token, no trade outcome and no check-in answer (`formationFollowed`).
 *   3. SOURCE, scoring side : the frozen surfaces and `lib/verification` (constancy score) never
 *      import `lib/pedagogie` nor read a learning table : a learning fact can never move a score.
 */

function readApp(rel: string): string {
  return readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8').replace(
    /\r\n/g,
    '\n',
  );
}

/** Strip comments before scanning: defensive comments name the very tokens they forbid. */
function sansCommentaires(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** Every non-test `.ts` / `.tsx` file under a directory of `src/`, recursively. */
function sources(relDir: string): string[] {
  const racine = fileURLToPath(new URL(`../../${relDir}`, import.meta.url));
  const out: string[] = [];
  const tour = (abs: string, rel: string) => {
    for (const nom of readdirSync(abs)) {
      const a = `${abs}/${nom}`;
      const r = `${rel}/${nom}`;
      if (statSync(a).isDirectory()) tour(a, r);
      else if (/\.tsx?$/.test(nom) && !/\.(test|spec)\.tsx?$/.test(nom)) out.push(r);
    }
  };
  tour(racine, relDir);
  return out;
}

const MEMBRES = [
  'LearningTrace',
  'LearningEvent',
  'LearningQuizAttempt',
  'FormationFreeAnswer',
  'FormationDelivery',
  'FormationPreference',
  'FormationGain',
  'FormationEchange',
  'FormationRefus',
  'TrainingExAnte',
] as const;
const CONTENU = ['FormationContenu', 'NotionRef'] as const;
/** The one model that hangs off another table of the formation too: an exchange leaves with the answer it is about. */
const RATTACHES: Readonly<Record<string, RegExp>> = {
  FormationEchange: /^freeAnswer\s+FormationFreeAnswer\s+@relation\(.*onDelete: Cascade/,
};
/**
 * Models a learning table never names: the trade, and every behavioural score or report (R l.478
 * names `Trade`, `BehavioralScore`, `WeeklyReport`, `MindsetCheck` and any behavioural score ;
 * a review found the two middle ones missing).
 */
const INTERDITS = [
  'Trade',
  'BehavioralScore',
  'WeeklyReport',
  'MindsetCheck',
  'DailyCheckin',
  'ConstancyScore',
  'ScoreEvent',
  'ReplaySession',
  'MemberProfileMonthlySnapshot',
  'PreTradeCheck',
];

const schema = readApp('prisma/schema.prisma');
function bloc(modele: string): string {
  const debut = schema.indexOf(`model ${modele} {`);
  expect(debut, `model ${modele} absent de schema.prisma`).toBeGreaterThan(-1);
  return schema.slice(debut, schema.indexOf('\n}', debut));
}
/** Field lines of a model block (not the header, not `@@` lines, not comments). */
function champs(b: string): string[] {
  return b
    .split('\n')
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('//') && !l.startsWith('@@'));
}

describe('isolation des donnees d apprentissage : schema', () => {
  it('chaque modele interdit existe dans le schema (un nom mal ecrit ne garderait rien)', () => {
    for (const x of INTERDITS)
      expect(new RegExp(`^model ${x} \\{`, 'm').test(schema), `model ${x} absent`).toBe(true);
  });

  it('la section pedagogie declare exactement les modeles attendus', () => {
    const marque = schema.indexOf('// === pedagogie v3, phase 04');
    const fin = schema.indexOf('// === fin de la section pedagogie v3, phase 04 ===');
    expect(marque).toBeGreaterThan(-1);
    expect(fin).toBeGreaterThan(marque);
    const section = schema.slice(marque, fin);
    const declares = [...section.matchAll(/^model (\w+) \{/gm)].map((m) => m[1]);
    expect(declares.sort()).toEqual([...MEMBRES, ...CONTENU].sort());
  });

  it.each(MEMBRES)('%s : une seule relation, vers User, en cascade', (modele) => {
    const b = bloc(modele);
    const toutes = champs(b).filter((l) => /@relation\b/.test(l));
    const rattache = RATTACHES[modele];
    const relations = rattache ? toutes.filter((l) => !rattache.test(l)) : toutes;
    expect(toutes.length - relations.length).toBe(rattache ? 1 : 0);
    expect(relations, `${modele} : une seule @relation`).toHaveLength(1);
    expect(relations[0]).toMatch(/^user\s+User\s+@relation\(.*onDelete: Cascade/);
    expect(b).not.toMatch(/onDelete: (Restrict|NoAction|SetDefault)/);
    for (const x of INTERDITS)
      expect(new RegExp(`\\s${x}\\b`).test(b), `${modele} ne nomme pas ${x}`).toBe(false);
  });

  it.each(CONTENU)('%s : aucun userId, aucune relation', (modele) => {
    const b = bloc(modele);
    expect(/\buserId\b/.test(b)).toBe(false);
    expect(/@relation\b/.test(b)).toBe(false);
    expect(/\bUser\b/.test(b)).toBe(false);
  });
});

/**
 * The gains of « Tes maîtrises », read and written for ONE member: every call on `formationGain`, in the app and in
 * the replay script, found in the sources (never a hand list of call sites). A read filters on his `userId`, a
 * write carries it in its rows ; any other method (update, delete) never comes from the app: the table is
 * append-only.
 */
const APPEL_GAINS = /\.formationGain\.(\w+)\(/g;
type AppelGains = { readonly methode: string; readonly args: string };
function appelsGains(code: string): AppelGains[] {
  return [...code.matchAll(APPEL_GAINS)].map((m) => {
    const debut = (m.index ?? 0) + m[0].length;
    let i = debut;
    for (let profondeur = 1; profondeur > 0 && i < code.length; i++) {
      if (code[i] === '(') profondeur++;
      else if (code[i] === ')') profondeur--;
    }
    return { methode: m[1] ?? '', args: code.slice(debut, i - 1) };
  });
}
const LECTURES_GAINS = new Set([
  'findMany',
  'findFirst',
  'findUnique',
  'count',
  'aggregate',
  'groupBy',
]);
const ECRITURES_GAINS = new Set(['create', 'createMany']);
function horsDuMembre(a: AppelGains): boolean {
  if (LECTURES_GAINS.has(a.methode)) return !/\bwhere\s*:\s*\{\s*userId\b/.test(a.args);
  if (ECRITURES_GAINS.has(a.methode)) return !/\bdata\s*:[\s\S]*\buserId\b/.test(a.args);
  return true;
}

describe('isolation des donnees d apprentissage : les gains de « Tes maitrises »', () => {
  const fichiers = [
    ...sources('lib/pedagogie'),
    ...sources('app/(pedagogie)'),
    ...sources('components/pedagogie'),
    ...sources('lib/account'),
  ]
    .map((rel) => `src/${rel}`)
    .concat('scripts/formation-gains-rejouer.ts');
  const appels = fichiers.flatMap((rel) =>
    appelsGains(sansCommentaires(readApp(rel))).map((a) => ({ rel, ...a })),
  );

  it('le parcours trouve chaque lecteur et l ecrivain des gains', () => {
    expect(new Set(appels.map((a) => a.rel))).toEqual(
      new Set([
        'src/lib/pedagogie/maitrises-ecriture.ts',
        'src/lib/pedagogie/maitrises-lecture.ts',
        'src/lib/account/export.ts',
        'scripts/formation-gains-rejouer.ts',
      ]),
    );
    expect(appels.some((a) => ECRITURES_GAINS.has(a.methode))).toBe(true);
  });

  it('un membre ne lit ni n ecrit les gains d un autre : chaque appel porte son userId', () => {
    expect(appels.filter(horsDuMembre).map((a) => `${a.rel} ${a.methode}`)).toEqual([]);
  });

  it.each([
    'db.formationGain.findMany({ select: { cle: true } })',
    'tx.formationGain.count({ where: { cle } })',
    'db.formationGain.createMany({ data: gains, skipDuplicates: true })',
    'db.formationGain.deleteMany({ where: { userId } })',
  ])('temoin : %s est vu comme hors du membre', (s) => {
    expect(appelsGains(s).filter(horsDuMembre)).toHaveLength(1);
  });
});

/**
 * Score surfaces, never read by the pedagogy and never reading it: the frozen ones (REGLES §6 gel)
 * plus `lib/verification`, where the constancy score is computed (without it
 * the promise « a learning fact can never move a score » was wider than the scan).
 */
const GELES = [
  'lib/scoring',
  'lib/checkin',
  'lib/metrics',
  'lib/method-mirror',
  'lib/verification',
] as const;
const JETONS_PEDAGOGIE = ['resultR', 'realizedR', 'plannedRR', 'formationFollowed'];

/**
 * Every name a source can use to reach some models, DERIVED from the schema, never a hand list: the client
 * accessor (camelCase model name, behind ANY object: `db.`, `tx.`, `prisma.`), the SQL table (`@@map`) and the
 * relation fields typed by the model (of `User` only, or of every model). Fresh review of the real phase, R04-04:
 * `include: { learningEvents: true }`, `tx.learningEvent` and `learning_events` in raw SQL all passed a
 * `db.<model>` scan, while the header promised that a learning fact can never move a score.
 */
function acces(modeles: readonly string[], relationsDe: 'User' | 'tous') {
  const debutModele = (m: string) => schema.indexOf(`model ${m} {`);
  const blocSeul = (m: string) =>
    schema.slice(debutModele(m), schema.indexOf('\n}', debutModele(m)));
  const accesseurs = modeles.map((m) => m.charAt(0).toLowerCase() + m.slice(1));
  const tables = modeles
    .map((m) => /@@map\("([a-z_]+)"\)/.exec(blocSeul(m))?.[1])
    .filter((t): t is string => Boolean(t));
  const champsTypes = new RegExp(`^\\s+(\\w+)\\s+(${modeles.join('|')})(\\[\\])?\\??(\\s|$)`, 'gm');
  const relations = [...(relationsDe === 'User' ? blocSeul('User') : schema).matchAll(champsTypes)]
    .map((m) => m[1])
    .filter((r): r is string => Boolean(r));
  return { accesseurs, tables, relations };
}
const SCORES = acces(
  ['Trade', 'BehavioralScore', 'ReplaySession', 'MemberProfileMonthlySnapshot'],
  'User',
);
/** A read of a trade or a score from the pedagogy: accessor, relation key, or table after an SQL verb. */
const LECTURE_SCORES = new RegExp(
  `[.](${SCORES.accesseurs.join('|')})[.]|\\b(${SCORES.relations.join('|')})\\s*:|\\b(FROM|JOIN|INTO|UPDATE)\\s+"?(${SCORES.tables.join('|')})\\b`,
  'i',
);
const APPRENTISSAGE = acces([...MEMBRES, ...CONTENU], 'tous');
/** A read of a learning table from a score surface: accessor or relation behind any dot, relation key, table name. */
const LECTURE_APPRENTISSAGE = new RegExp(
  `[.](${[...APPRENTISSAGE.accesseurs, ...APPRENTISSAGE.relations].join('|')})\\b|\\b(${APPRENTISSAGE.relations.join('|')})\\s*:|\\b(${APPRENTISSAGE.tables.join('|')})\\b`,
);

describe('isolation des donnees d apprentissage : noms d acces derives du schema', () => {
  it('chaque forme a son denominateur', () => {
    expect(APPRENTISSAGE.accesseurs).toHaveLength(12);
    expect(APPRENTISSAGE.tables).toHaveLength(12);
    expect(APPRENTISSAGE.relations).toEqual(expect.arrayContaining(['learningEvents', 'exAnte']));
    expect(APPRENTISSAGE.relations.length).toBeGreaterThanOrEqual(8);
    expect(SCORES.tables).toHaveLength(4);
    expect(SCORES.relations).toEqual(expect.arrayContaining(['trades', 'behavioralScores']));
  });

  it.each([
    'const e = await tx.learningEvent.findMany();',
    'db.user.findUnique({ where, include: { learningEvents: true } });',
    'await prisma.$queryRaw`SELECT count(*) FROM learning_events`;',
    'const r = trade.exAnte?.rubrics;',
    'db.notionRef.count();',
  ])('temoin, cote surfaces gelees : %s est vu', (s) => {
    expect(LECTURE_APPRENTISSAGE.test(s)).toBe(true);
  });

  it.each([
    'const t = await tx.trade.findMany();',
    'db.user.findUnique({ where, include: { trades: true } });',
    'await prisma.$queryRawUnsafe("SELECT * FROM trades");',
  ])('temoin, cote pedagogie : %s est vu', (s) => {
    expect(LECTURE_SCORES.test(s)).toBe(true);
  });

  it('temoins de precision : une phrase de cours et le check-in ne sont pas des lectures', () => {
    expect(LECTURE_SCORES.test("classer des trades decrits selon qu'ils suivent le plan")).toBe(
      false,
    );
    expect(
      LECTURE_APPRENTISSAGE.test(
        'db.dailyCheckin.findMany({ where: { formationFollowed: true } });',
      ),
    ).toBe(false);
  });
});
const IMPORT_GELE = new RegExp(
  `from ['"](@/(${GELES.join('|')})|(\\.\\./)+(scoring|checkin|metrics|method-mirror|verification))(/|['"])`,
);
/**
 * The pedagogy side: its logic AND its routes, where the only writer of the learning facts lives
 * (`actions.ts` ; L1a review, 6: the sweep read `lib/pedagogie` alone), its components (a server
 * component reads the base: `formation-nav.tsx`) and its images route (L3c A4).
 */
const PEDAGOGIE = [
  ...sources('lib/pedagogie'),
  ...sources('app/(pedagogie)'),
  ...sources('components/pedagogie'),
  ...sources('app/api/media-pedagogie'),
  // B2, P15: the route that counts the browser errors of the formation.
  ...sources('app/api/formation'),
];

describe('isolation des donnees d apprentissage : cote pedagogie', () => {
  it('le parcours de la pedagogie trouve ses modules et son ecrivain', () => {
    expect(PEDAGOGIE).toContain('lib/pedagogie/evenements.ts');
    expect(PEDAGOGIE).toContain('lib/pedagogie/etats.ts');
    expect(PEDAGOGIE).toContain('app/(pedagogie)/formation/actions.ts');
    expect(PEDAGOGIE).toContain('components/pedagogie/formation-nav.tsx');
    expect(PEDAGOGIE).toContain('app/api/media-pedagogie/[...chemin]/route.ts');
    expect(PEDAGOGIE).toContain('app/api/formation/erreur/route.ts');
    expect(PEDAGOGIE.length).toBeGreaterThanOrEqual(10);
  });

  it('aucun fichier de la pedagogie, composants et route des images compris, ne lit un trade ni un score', () => {
    const lisent = PEDAGOGIE.filter((rel) =>
      LECTURE_SCORES.test(sansCommentaires(readApp(`src/${rel}`))),
    );
    expect(lisent).toEqual([]);
  });

  it.each(PEDAGOGIE)("%s n'importe aucune surface gelee et ne lit ni P&L ni issue", (rel) => {
    const code = sansCommentaires(readApp(`src/${rel}`));
    expect(IMPORT_GELE.test(code), `${rel} importe une surface gelee`).toBe(false);
    expect(
      /import\s*\(?\s*['"]@\/lib\/(scoring|checkin|metrics|method-mirror|verification)/.test(code),
    ).toBe(false);
    for (const j of JETONS_PEDAGOGIE) expect(code, `${rel} contient ${j}`).not.toContain(j);
    expect(LECTURE_SCORES.test(code), `${rel} lit un trade ou un score`).toBe(false);
    expect(/\boutcome\b/.test(code), `${rel} lit une issue de trade`).toBe(false);
  });
});

describe('isolation des donnees d apprentissage : cote surfaces gelees', () => {
  const GELEES = GELES.flatMap((d) => sources(d));
  it('le parcours des surfaces gelees trouve leurs modules', () => {
    for (const d of GELES)
      expect(
        GELEES.some((f) => f.startsWith(`${d}/`)),
        d,
      ).toBe(true);
  });

  it.each(GELEES)("%s n'importe pas la pedagogie et ne lit aucune table d apprentissage", (rel) => {
    const code = sansCommentaires(readApp(`src/${rel}`));
    expect(/['"](@\/lib\/pedagogie|(\.\.\/)+pedagogie)(\/|['"])/.test(code)).toBe(false);
    expect(LECTURE_APPRENTISSAGE.test(code), `${rel} lit une table d apprentissage`).toBe(false);
  });
});
