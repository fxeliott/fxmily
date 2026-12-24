import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { cleCarte, cleEtape, cleRevision, clesDuParcours, cleVideo } from './evenements';
import { PARCOURS } from './parcours';
import {
  enForme1,
  formeDe,
  PLAGES_MAX,
  SUIVI_REFUSE_PAR_DEFAUT,
  TRACE_KINDS,
  TraceSchema,
} from './traces';

/**
 * The contract of a reading or watching trace: what the browser may send at `POST /formation/geste`, and nothing
 * more. Fixtures are invented (a card name made up for the test, UUIDs drawn for it) ; the unit keys come from the
 * path itself, so a module renamed or a video added never leaves a fixture pointing at nothing.
 */
const M = PARCOURS.find((m) => m.videos.length > 0)!;
const CLE_CARTE = cleCarte(M.id, 'carte-inventee');
const CLE_VIDEO = cleVideo(M.id, M.videos[0]!);
const TRACE_KEY = '3f1c2a4e-8b7d-4c6a-9e2f-1a2b3c4d5e6f';
const VISITE = '7a9d0b2c-4e6f-4a1b-8c3d-5e7f9a1b3c5d';
// The browser clock in its longest written form (an offset, not `Z`), never a date written by hand.
const QUAND = new Date().toISOString().replace('Z', '+00:00');

const MESURE_CARTE = { visibleMs: 42_000, blocsAtteints: 3, blocsTotal: 5, remontees: 1 };
const MESURE_VIDEO = {
  plages: [
    [0, 120],
    [180, 300],
  ],
  positionSec: 300,
  dureeSec: 1131,
  lectureMs: 240_000,
  pauses: 2,
  sautsAvant: 1,
  sautsArriere: 0,
  fin: false,
  pageVisible: true,
};
type Champs = Record<string, unknown>;
const carte = (mesure: Champs = {}, autres: Champs = {}) => ({
  traceKey: TRACE_KEY,
  occurredAt: QUAND,
  visite: VISITE,
  kind: 'carte',
  unitKey: CLE_CARTE,
  mesure: { ...MESURE_CARTE, ...mesure },
  ...autres,
});
const video = (mesure: Champs = {}, autres: Champs = {}) => ({
  traceKey: TRACE_KEY,
  occurredAt: QUAND,
  visite: VISITE,
  kind: 'video',
  unitKey: CLE_VIDEO,
  mesure: { ...MESURE_VIDEO, ...mesure },
  ...autres,
});
/** `n` plages written with four digits each, in order, none overlapping. */
const plages = (n: number) => Array.from({ length: n }, (_, i) => [1000 + i * 200, 1100 + i * 200]);
const passe = (x: unknown) => TraceSchema.safeParse(x).success;

describe('traces : le contrat de ce que le navigateur envoie', () => {
  it('une trace de carte exacte passe, telle quelle', () => {
    const lu = TraceSchema.safeParse(carte());
    expect(lu.success).toBe(true);
    expect(lu.data).toEqual(carte());
  });

  it('une trace de video exacte passe, telle quelle', () => {
    const lu = TraceSchema.safeParse(video());
    expect(lu.success).toBe(true);
    expect(lu.data).toEqual(video());
  });

  it('un champ de plus a cote de la mesure est refuse', () => {
    expect(passe(carte({}, { curseur: 1 }))).toBe(false);
    expect(passe(video({}, { page: 'cours' }))).toBe(false);
  });

  it('un champ de plus dans la mesure est refuse, pour une carte comme pour une video', () => {
    expect(passe(carte({ clics: 1 }))).toBe(false);
    expect(passe(video({ sourisX: 10 }))).toBe(false);
  });

  it('un texte dans un champ de nombre est refuse', () => {
    expect(passe(carte({ visibleMs: '42000' }))).toBe(false);
    expect(passe(video({ positionSec: '300' }))).toBe(false);
    expect(passe(video({ plages: [['0', '120']] }))).toBe(false);
  });

  it('un contentHash envoye par le navigateur est refuse : seul le serveur le pose', () => {
    expect(passe(carte({}, { contentHash: 'a'.repeat(64) }))).toBe(false);
    expect(passe(video({}, { contentHash: null }))).toBe(false);
  });

  it('40 plages passent', () => {
    expect(PLAGES_MAX).toBe(40);
    expect(passe(video({ plages: plages(40) }))).toBe(true);
  });

  it('41 plages sont refusees', () => {
    expect(passe(video({ plages: plages(41) }))).toBe(false);
  });

  it('une plage inversee (debut apres fin) est refusee, une plage d un instant passe', () => {
    expect(passe(video({ plages: [[300, 120]] }))).toBe(false);
    expect(passe(video({ plages: [[120, 120]] }))).toBe(true);
  });

  it('une seconde negative est refusee', () => {
    expect(passe(video({ plages: [[-1, 10]] }))).toBe(false);
    expect(passe(video({ positionSec: -1 }))).toBe(false);
    expect(passe(carte({ visibleMs: -1 }))).toBe(false);
  });

  it('pageVisible non booleen est refuse', () => {
    expect(passe(video({ pageVisible: 'true' }))).toBe(false);
    expect(passe(video({ pageVisible: 1 }))).toBe(false);
    expect(passe(video({ pageVisible: false }))).toBe(true);
  });

  it('blocsAtteints plus grand que blocsTotal est refuse, egal passe', () => {
    expect(passe(carte({ blocsAtteints: 6, blocsTotal: 5 }))).toBe(false);
    expect(passe(carte({ blocsAtteints: 5, blocsTotal: 5 }))).toBe(true);
  });

  it('une cle de video sur une trace de carte est refusee, et l inverse', () => {
    expect(passe(carte({}, { unitKey: CLE_VIDEO }))).toBe(false);
    expect(passe(video({}, { unitKey: CLE_CARTE }))).toBe(false);
  });

  it('une cle de video inconnue du parcours est refusee', () => {
    const neuf = { cle: Math.max(...M.videos.map((v) => v.cle)) + 1 };
    expect(passe(video({}, { unitKey: cleVideo(M.id, neuf) }))).toBe(false);
  });

  it('traceKey ou visite qui n est pas un UUID est refuse', () => {
    expect(passe(carte({}, { traceKey: 'pas-un-uuid' }))).toBe(false);
    expect(passe(video({}, { visite: TRACE_KEY.replaceAll('-', '') }))).toBe(false);
  });

  it('la trace de 40 plages a quatre chiffres tient sous 2048 caracteres, enveloppe comprise', () => {
    const plusLongue = clesDuParcours()
      .filter((c) => c.includes('.video.'))
      .sort((a, b) => b.length - a.length)[0];
    // Every other number at the bound the schema allows: the measure is the worst body a browser can send.
    const trace = video(
      {
        plages: plages(40),
        positionSec: 2_592_000,
        dureeSec: 2_592_000,
        lectureMs: 2_592_000_000,
        pauses: 1_000_000,
        sautsAvant: 1_000_000,
        sautsArriere: 1_000_000,
        pageVisible: false,
        pauseMaxMs: 2_592_000_000,
      },
      { unitKey: plusLongue },
    );
    expect(passe(trace)).toBe(true);
    expect(JSON.stringify({ trace }).length).toBeLessThanOrEqual(2048);
  });

  // Form 2, beside form 1: a tab opened before the update still sends the first, and is never refused.
  const FIN = { cause: 'inactif', dernierGeste: QUAND };

  it('forme 1 et forme 2 passent cote a cote, chacune dite par son numero', () => {
    const forme = (x: unknown) => formeDe(TraceSchema.parse(x));
    expect(forme(carte())).toBe(1);
    expect(forme(video())).toBe(1);
    expect(forme(carte(FIN))).toBe(2);
    expect(forme(video({ pauseMaxMs: 0 }))).toBe(2);
    for (const cause of ['quittee', 'cachee', 'inactif', 'envoyee'])
      expect(passe(carte({ ...FIN, cause })), cause).toBe(true);
  });

  it('la cause et l heure du dernier geste vont ensemble ; une cause inconnue ou une heure sans fuseau est refusee', () => {
    expect(passe(carte({ cause: 'quittee' }))).toBe(false);
    expect(passe(carte({ dernierGeste: QUAND }))).toBe(false);
    expect(passe(carte({ ...FIN, cause: 'distrait' }))).toBe(false);
    expect(passe(carte({ ...FIN, dernierGeste: '2026-09-27T10:00:00' }))).toBe(false);
    expect(passe(carte({ ...FIN, pauseMaxMs: 1 }))).toBe(false);
    expect(passe(video({ pauseMaxMs: -1 }))).toBe(false);
    expect(passe(video({ pauseMaxMs: 2_592_000_001 }))).toBe(false);
  });

  it('un ecran : le test d un module ou une revision, sa cause toujours dite, aucune autre cle', () => {
    const ecran = (unitKey: string, fin: Champs = FIN) => carte(fin, { kind: 'ecran', unitKey });
    for (const cle of [cleEtape(M.id, 'test-de-notion'), cleRevision(M.id)]) {
      expect(passe(ecran(cle)), cle).toBe(true);
      expect(cle.length).toBeLessThanOrEqual(64);
      expect(formeDe(TraceSchema.parse(ecran(cle)))).toBe(2);
      expect(passe(ecran(cle, {})), 'sans cause').toBe(false);
    }
    for (const cle of [CLE_CARTE, CLE_VIDEO, cleEtape(M.id, 'auto-evaluation'), 'x.revision'])
      expect(passe(ecran(cle)), cle).toBe(false);
  });

  it('enForme1 rend la mesure d avant, entiere, sans les champs neufs', () => {
    expect(enForme1({ ...MESURE_CARTE, ...FIN })).toEqual(MESURE_CARTE);
    expect(enForme1({ ...MESURE_VIDEO, pauseMaxMs: 3 })).toEqual(MESURE_VIDEO);
  });

  // Under article 82, the tracking is off until he accepts it, never on until he refuses.
  it('SUIVI_REFUSE_PAR_DEFAUT vaut vrai : aucun suivi tant qu il ne l accepte pas', () => {
    expect(SUIVI_REFUSE_PAR_DEFAUT).toBe(true);
  });
});

const lire = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8').replace(
    /\r\n/g,
    '\n',
  );
// The header of a migration names what it does in words: the comments go before the search.
const SQL = lire('prisma/migrations/20261125000000_formation_traces/migration.sql').replace(
  /--[^\n]*/g,
  '',
);
const SCHEMA = lire('prisma/schema.prisma');
const blocModele = (nom: string) => {
  const debut = SCHEMA.indexOf(`model ${nom} {`);
  expect(debut, `model ${nom} absent`).toBeGreaterThan(-1);
  return SCHEMA.slice(debut, SCHEMA.indexOf('\n}', debut));
};

describe('traces : la table learning_traces et sa migration', () => {
  it('la contrainte de liste de kind egale exactement TRACE_KINDS, dans la migration qui l elargit', () => {
    expect(TRACE_KINDS).toEqual(['carte', 'video', 'reponse', 'ecran']);
    const genres = (sql: string) =>
      (/CHECK \("kind" IN \(([^)]*)\)\)/u.exec(sql)?.[1] ?? '')
        .split(',')
        .map((c) => c.trim().replace(/'/gu, ''));
    // The first migration keeps its two kinds ; each widening one drops the constraint and sets it again, one kind more.
    expect(genres(SQL)).toEqual(['carte', 'video']);
    const elargies = [
      'prisma/migrations/20261129000000_formation_deroule_sous_accord/migration.sql',
      'prisma/migrations/20261222020000_formation_traces_ecran/migration.sql',
    ].map(lire);
    for (const elargie of elargies)
      expect(elargie).toContain(
        'ALTER TABLE "learning_traces" DROP CONSTRAINT "learning_traces_kind";',
      );
    expect(elargies.map(genres)).toEqual([['carte', 'video', 'reponse'], [...TRACE_KINDS]]);
  });

  it('un renvoi n ecrit rien : cle unique (user_id, trace_key), dans la migration et le schema', () => {
    expect(SQL).toContain(
      'CREATE UNIQUE INDEX "learning_traces_user_id_trace_key_key" ON "learning_traces"("user_id", "trace_key");',
    );
    expect(blocModele('LearningTrace')).toContain('@@unique([userId, traceKey])');
  });

  it('la table part avec le compte : cle etrangere en cascade', () => {
    expect(SQL).toContain(
      'ALTER TABLE "learning_traces" ADD CONSTRAINT "learning_traces_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;',
    );
    expect(blocModele('LearningTrace')).toMatch(
      /user\s+User\s+@relation\(fields: \[userId\], references: \[id\], onDelete: Cascade\)/,
    );
  });

  it('l index de lecture est (user_id, unit_key, recorded_at)', () => {
    expect(SQL).toContain(
      'CREATE INDEX "learning_traces_user_id_unit_key_recorded_at_idx" ON "learning_traces"("user_id", "unit_key", "recorded_at");',
    );
  });

  it('la table reste effacable : aucun declencheur dans sa migration', () => {
    expect(SQL).not.toMatch(/CREATE TRIGGER/i);
  });

  // Under article 82, the column says, as the constant, no tracking before his consent.
  it('le refus du suivi est une colonne de formation_preferences, vraie par defaut comme la constante', () => {
    expect(SUIVI_REFUSE_PAR_DEFAUT).toBe(true);
    expect(SQL).toContain(
      'ALTER TABLE "formation_preferences" ADD COLUMN "suivi_refuse" BOOLEAN NOT NULL DEFAULT true;',
    );
    expect(blocModele('FormationPreference')).toMatch(
      /suiviRefuse\s+Boolean\s+@default\(true\) @map\("suivi_refuse"\)/,
    );
  });
});
