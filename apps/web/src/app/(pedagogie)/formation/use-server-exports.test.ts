import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * The 'use server' file of the formation re-exported an imported type
 * (`export type { Correction };`). Unit tests, tsc and the build were green ; built, the module threw
 * `ReferenceError: Correction is not defined` and « Commencer » answered 500 for every member. A 'use server' file of the
 * formation exports async functions and declared types, never an export list (`export { ... }`, `export type { ... }`,
 * `export * from`). Scanned from the working directory of the suite (`apps/web`) ; the first test proves the scan sees
 * the formation actions, so a wrong root fails instead of passing on nothing.
 */
const RACINES = ['src/app/(pedagogie)', 'src/lib/pedagogie'];
const SERVEUR = /^['"]use server['"];?\s*$/m;
const LISTE = /^export\s+(type\s+)?(\{|\*)/m;

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = path.join(dossier, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : fichiers(chemin);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [chemin] : [];
  });
}

const serveur = RACINES.flatMap((r) => fichiers(path.resolve(process.cwd(), r))).filter((f) =>
  SERVEUR.test(readFileSync(f, 'utf8')),
);

describe('the use-server files of the formation export no list (RAPPORT-VRAI-2)', () => {
  it('the scan sees the formation actions', () => {
    expect(serveur.some((f) => f.endsWith(path.join('formation', 'actions.ts')))).toBe(true);
  });

  it('none of them exports a list', () => {
    const fautifs = serveur
      .filter((f) => LISTE.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(process.cwd(), f));
    expect(fautifs).toEqual([]);
  });
});
