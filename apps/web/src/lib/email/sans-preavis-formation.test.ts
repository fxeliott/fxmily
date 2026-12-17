import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The 14-day notice of the formation is gone: its two e-mails, their rule, their sender and its command left the
 * repository, because the owner tells his members himself and each reads what the formation keeps before starting.
 * This sweep keeps them gone: no source and no test under `src/` and `scripts/` names one of their modules again.
 * The two names are written in two pieces, so this file never finds itself (and it is skipped by name too).
 */

const NOMS = ['formation-' + 'notice', 'formation-deroule-' + 'notice'];
const MOI = 'src/lib/email/sans-preavis-formation.test.ts';

/** Every `.ts` / `.tsx` / `.mjs` file under a directory of the app, tests included, recursively. */
function fichiers(relDir: string): string[] {
  const racine = fileURLToPath(new URL(`../../../${relDir}`, import.meta.url));
  const out: string[] = [];
  const tour = (abs: string, rel: string) => {
    for (const nom of readdirSync(abs)) {
      if (nom === 'node_modules') continue;
      const a = `${abs}/${nom}`;
      const r = `${rel}/${nom}`;
      if (statSync(a).isDirectory()) tour(a, r);
      else if (/\.(tsx?|mjs)$/.test(nom)) out.push(r);
    }
  };
  tour(racine, relDir);
  return out;
}

const lire = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8');
const nomme = (code: string) => NOMS.some((n) => code.includes(n));

const TOUS = [...fichiers('src'), ...fichiers('scripts')].filter((r) => r !== MOI);

describe('the 14-day notice of the formation stays gone', () => {
  it('the walk finds the sources, the tests and the scripts, and skips itself', () => {
    expect(TOUS).toContain('src/app/api/formation/erreur/route.ts');
    expect(TOUS).toContain('src/lib/pedagogie/ouverture-core.test.ts');
    expect(TOUS).toContain('scripts/formation-ouverture.ts');
    expect(TOUS).not.toContain(MOI);
    expect(fichiers('src/lib/email')).toContain(MOI);
    expect(TOUS.length).toBeGreaterThanOrEqual(100);
  });

  it('the detector sees an import of either module, and not the legal texts module that stays', () => {
    expect(nomme(`import { x } from '@/lib/email/${NOMS[0]}-rule';`)).toBe(true);
    expect(nomme(`import { y } from '@/lib/email/templates/${NOMS[1]}';`)).toBe(true);
    expect(nomme(`import { z } from '@/lib/legal/preavis-formation';`)).toBe(false);
  });

  it('no source, test or script under src/ and scripts/ names the notice e-mails or their command', () => {
    expect(TOUS.filter((rel) => nomme(lire(rel)))).toEqual([]);
  });
});
