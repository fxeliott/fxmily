import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

describe('la migration des gains, lue sans base', () => {
  const sql = readFileSync(
    path.join(
      import.meta.dirname,
      '..',
      '..',
      '..',
      'prisma',
      'migrations',
      '20261204000000_formation_gains',
      'migration.sql',
    ),
    'utf8',
  );
  it('le genre est lie au prefixe de la cle par une contrainte de la base', () => {
    expect(sql).toContain(
      `ADD CONSTRAINT "formation_gains_genre_cle" CHECK (split_part("cle", ':', 1) = "genre"::text);`,
    );
  });
});
