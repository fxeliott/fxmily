import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));

import { CHAMPS_PEDAGOGIE, EXPORT_SCHEMA_VERSION } from '@/lib/account/export';

/**
 * The code of the trap he chose, its data side: the column, its closed form, its export. Its writer is judged in
 * revoir/actions.test.ts, its reader in revisions-lecture.test.ts, its choice in choix-cas.test.ts.
 */
const lire = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8').replace(
    /\r\n/g,
    '\n',
  );
const MIGRATION = '20261202120000_formation_piege';
// The header of a migration names what it does in words: the comments go before the search.
const SQL = lire(`prisma/migrations/${MIGRATION}/migration.sql`).replace(/--[^\n]*/g, '');
const SCHEMA = lire('prisma/schema.prisma');

describe('le piege choisi : la colonne, sa forme, son export', () => {
  it('migration additive : une colonne vide par defaut, rien d autre ne change', () => {
    expect(SQL).toContain('ALTER TABLE "learning_quiz_attempts" ADD COLUMN "piege" VARCHAR(64);');
    expect(SQL).not.toMatch(/NOT NULL|DEFAULT|DROP|UPDATE|DELETE|TRIGGER/i);
  });

  it('la base n admet que des minuscules, des chiffres et des tirets : jamais une phrase', () => {
    const m = /CHECK \("piege" IS NULL OR "piege" ~ '([^']+)'\)/u.exec(SQL);
    expect(m, 'contrainte absente').not.toBeNull();
    const forme = new RegExp(m![1]!, 'u');
    expect(forme.test('croit-reel-ce-qui-est-simule')).toBe(true);
    for (const x of ['', 'Une phrase', 'a--b', '-a', 'a-', 'a_b', 'é'])
      expect(forme.test(x), x).toBe(false);
  });

  it('la migration passe apres toutes les autres tables de la formation', () => {
    const dossiers = readdirSync(
      fileURLToPath(new URL('../../../prisma/migrations/', import.meta.url)),
    ).sort();
    expect(dossiers.indexOf(MIGRATION)).toBeGreaterThan(
      dossiers.indexOf('20261129100000_formation_versions_notions'),
    );
  });

  it('le schema porte la colonne, texte court facultatif', () => {
    const debut = SCHEMA.indexOf('model LearningQuizAttempt {');
    expect(debut).toBeGreaterThan(-1);
    const bloc = SCHEMA.slice(debut, SCHEMA.indexOf('\n}', debut));
    expect(bloc).toMatch(/piege\s+String\?\s+@db\.VarChar\(64\)/u);
  });

  it('export : le code sort avec chaque tentative, et la version est montee a 7 au moins', () => {
    expect(CHAMPS_PEDAGOGIE.learningQuizAttempt.exportes).toContain('piege');
    expect(EXPORT_SCHEMA_VERSION).toBeGreaterThanOrEqual(7);
  });

  // No screen: the components of the formation never name the code nor the level of a case.
  it('aucun composant de la formation ne nomme le piege d une option ni la difficulte d un cas', () => {
    const DOSSIER = new URL('../../components/pedagogie/', import.meta.url);
    const fichiers = readdirSync(fileURLToPath(DOSSIER)).filter(
      (f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'),
    );
    expect(fichiers).toContain('revision.tsx');
    for (const f of fichiers)
      expect(readFileSync(fileURLToPath(new URL(f, DOSSIER)), 'utf8'), f).not.toMatch(
        /\.pieges\b|\.piege\b|\.difficulte\b/,
      );
  });
});
