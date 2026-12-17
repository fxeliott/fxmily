import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * `LearningUnitState` was written for no
 * step and read by nothing of the formation, the progression is the event journal read by `ouEnEst`.
 * It was kept for the measure of a video ; that measure got a table of its own (`LearningTrace`),
 * and the table left in the same migration, which fails if it carries a row. What stays true: no code
 * names the table nor its model again. Three files may, each for a reason: the migration that created
 * the table (history, never rewritten), the migration that removes it, and the export test that proves
 * the relation is no longer exported. A fourth file that names it (a new migration that brings it back,
 * a reader, a writer) turns this test red.
 *
 * The sweep reads the whole app on disk (never a named list), the migrations included, under every
 * spelling of the model, of its Prisma accessor and of its table. Its only exclusions: the generated
 * client (`src/generated`, written by `prisma generate`, which names every model) and this file, which
 * names the model to look for it.
 */
const ICI = fileURLToPath(import.meta.url);
const WEB = path.resolve(path.dirname(ICI), '../../..');
const rel = (f: string) => path.relative(WEB, f).split(path.sep).join('/');
const SAUTES = new Set(['node_modules', '.next', '.turbo', 'coverage', '.git']);
const EXCLUS = ['src/generated', rel(ICI)];
const fichiers = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (EXCLUS.includes(rel(p))) return [];
    if (e.isDirectory()) return SAUTES.has(e.name) ? [] : fichiers(p);
    return /\.(tsx?|jsx?|mjs|cjs|prisma|sql)$/.test(e.name) ? [rel(p)] : [];
  });
const NOM = /learning_?unit_?state/i;
const CREEE = 'prisma/migrations/20260927000000_pedagogie_v3_modeles/migration.sql';
const RETIREE = 'prisma/migrations/20261125000000_formation_traces/migration.sql';
const NOMMENT = [CREEE, RETIREE, 'src/lib/account/export.test.ts'];
const BALAYES = fichiers(WEB).sort();

describe('LearningUnitState n est ni ecrite ni lue par la formation (L1b, 12, Q9)', () => {
  it('le balayage lit l app sur le disque, migrations comprises, sans ses exclusions (sinon il ne prouve rien)', () => {
    expect(BALAYES).toContain('src/lib/pedagogie/lecons.ts');
    expect(BALAYES).toContain('src/app/(pedagogie)/layout.tsx');
    expect(BALAYES).toContain('src/lib/account/export.ts');
    expect(BALAYES).toContain('prisma/schema.prisma');
    expect(BALAYES).toContain(CREEE);
    expect(BALAYES).toContain(RETIREE);
    expect(BALAYES.filter((f) => EXCLUS.some((x) => f === x || f.startsWith(`${x}/`)))).toEqual([]);
  });

  it.each([
    'await db.learningUnitState.findMany()',
    'type T = LearningUnitState;',
    'SELECT * FROM learning_unit_state',
  ])('temoin : %s nomme le modele', (s) => {
    expect(NOM.test(s)).toBe(true);
  });

  it('temoin de precision : la cle d une unite n est pas le modele', () => {
    expect(NOM.test('const unitKey = learningUnit.key;')).toBe(false);
  });

  it('seules la migration qui l a creee, celle qui la retire et la preuve de l export nomment encore LearningUnitState', () => {
    expect(BALAYES.filter((f) => NOM.test(fs.readFileSync(path.join(WEB, f), 'utf8')))).toEqual(
      NOMMENT,
    );
  });

  it('la migration des traces retire la table apres un controle qui la fait echouer si une ligne y est', () => {
    const sql = fs.readFileSync(path.join(WEB, RETIREE), 'utf8').replace(/--[^\n]*/g, '');
    const controle = sql.search(
      /IF EXISTS \(SELECT 1 FROM "learning_unit_states"\) THEN\s+RAISE EXCEPTION/,
    );
    const retrait = sql.indexOf('DROP TABLE "learning_unit_states";');
    expect(controle).toBeGreaterThan(-1);
    expect(retrait).toBeGreaterThan(controle);
  });
});
