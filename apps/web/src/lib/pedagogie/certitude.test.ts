import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));

import { CHAMPS_PEDAGOGIE, EXPORT_SCHEMA_VERSION } from '@/lib/account/export';

import { CERTITUDES } from './etats';
import { tentativeDepuisLigne } from './evenements';

/**
 * The certitude he gives with each answer, its data side: the column and its closed list, the table kept
 * append-only, its reading as a `Tentative`, its export. The writers are judged in formation-actions.test.ts and
 * revoir/actions.test.ts, the reviews in revisions.test.ts. Fictive values only.
 */
const lire = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8').replace(
    /\r\n/g,
    '\n',
  );
// The header of a migration names what it does in words: the comments go before the search.
const sansCommentaires = (sql: string) => sql.replace(/--[^\n]*/g, '');
const SQL = sansCommentaires(
  lire('prisma/migrations/20261128000000_formation_certitude/migration.sql'),
);
const BASE = sansCommentaires(
  lire('prisma/migrations/20260927000000_pedagogie_v3_modeles/migration.sql'),
);
const SCHEMA = lire('prisma/schema.prisma');
const ligne = (certitude?: string | null) => ({
  itemId: 'item-fictif',
  reussie: true,
  binaire: false,
  contexteNeuf: false,
  ordre: 0,
  answeredAt: new Date('2026-01-05T09:00:00Z'),
  ...(certitude === undefined ? {} : { certitude }),
});

describe('certitude (K2C) : la colonne, sa liste fermee, sa lecture et son export', () => {
  it('trois valeurs, dans cet ordre : devine, plutot, certain', () => {
    expect(CERTITUDES).toEqual(['devine', 'plutot', 'certain']);
  });

  it('la contrainte de la base egale exactement CERTITUDES, vide permis', () => {
    const m = /CHECK \("certitude" IS NULL OR "certitude" IN \(([^)]*)\)\)/u.exec(SQL);
    expect(m, 'contrainte absente').not.toBeNull();
    expect(m![1]!.split(',').map((c) => c.trim().replace(/'/gu, ''))).toEqual([...CERTITUDES]);
  });

  it('migration additive : une colonne nullable, rien d autre ne change', () => {
    expect(SQL).toContain(
      'ALTER TABLE "learning_quiz_attempts" ADD COLUMN "certitude" VARCHAR(8);',
    );
    expect(SQL).not.toMatch(/NOT NULL|DEFAULT|DROP|UPDATE|DELETE/i);
  });

  it('la table reste en ajout seul : son declencheur refuse toute mise a jour, la migration n y touche pas', () => {
    expect(BASE).toContain(
      'CREATE TRIGGER "learning_quiz_attempts_ajout_seul" BEFORE UPDATE OR DELETE ON "learning_quiz_attempts" FOR EACH ROW EXECUTE FUNCTION "pedagogie_ajout_seul"();',
    );
    expect(SQL).not.toMatch(/TRIGGER/i);
  });

  it('le schema porte la colonne, texte court facultatif', () => {
    const debut = SCHEMA.indexOf('model LearningQuizAttempt {');
    expect(debut).toBeGreaterThan(-1);
    const bloc = SCHEMA.slice(debut, SCHEMA.indexOf('\n}', debut));
    expect(bloc).toMatch(/certitude\s+String\?\s+@db\.VarChar\(8\)/u);
  });

  it('une ligne lue porte sa certitude ; une ligne ancienne (null) ou absente n en porte aucune ; hors liste, ignoree', () => {
    for (const c of CERTITUDES) expect(tentativeDepuisLigne(ligne(c)).certitude).toBe(c);
    expect(tentativeDepuisLigne(ligne(null))).not.toHaveProperty('certitude');
    expect(tentativeDepuisLigne(ligne())).not.toHaveProperty('certitude');
    expect(tentativeDepuisLigne(ligne('sur'))).not.toHaveProperty('certitude');
  });

  it('export : la certitude sort avec chaque tentative, et la version est montee a 5 au moins', () => {
    expect(CHAMPS_PEDAGOGIE.learningQuizAttempt.exportes).toContain('certitude');
    // The certitude came with version 5 ; later versions raise it (6 with the data contract). The exact version
    // of the day is pinned once, in export.test.ts.
    expect(EXPORT_SCHEMA_VERSION).toBeGreaterThanOrEqual(5);
  });
});
