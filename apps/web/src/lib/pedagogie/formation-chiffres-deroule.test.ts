import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

/**
 * The opening numbers' script (`scripts/formation-chiffres.ts`) asks the rule as the gate does, without the 14-day
 * notice: in `tous` its denominator reads the setting row and nothing else, no account, no proof of a notice, no
 * suppression list. The script runs on a fake base whose reads are counted; fictitious ids only.
 */
const base = vi.hoisted(() => ({
  isPermitted: undefined as ((userId: string) => Promise<boolean>) | undefined,
  lectures: { reglage: 0, compte: 0, preuve: 0, suppression: 0, journal: 0 },
}));
vi.mock('@/lib/pedagogie/chiffres-core', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/pedagogie/chiffres-core')>();
  return {
    ...real,
    runFormationChiffres: async (deps: { isPermitted: (userId: string) => Promise<boolean> }) => {
      base.isPermitted = deps.isPermitted;
      return 0;
    },
  };
});
vi.mock('@/lib/db', () => ({
  db: {
    user: { findUnique: async () => void base.lectures.compte++ },
    emailDispatchClaim: { findFirst: async () => void base.lectures.preuve++ },
    emailSuppression: { findUnique: async () => void base.lectures.suppression++ },
    learningEvent: { findFirst: async () => void base.lectures.journal++ },
    formationReglage: {
      findUnique: async () => {
        base.lectures.reglage++;
        return { etat: 'tous', comptesTest: [], comptesTestVus: [], ouverteLe: null };
      },
    },
    $disconnect: async () => undefined,
  },
}));

const SCRIPT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../scripts/formation-chiffres.ts',
);

describe('the opening numbers without the 14-day notice', () => {
  it('N1 in tous the script counts an admitted member permitted, having read the setting row only', async () => {
    const exitCode = process.exitCode;
    try {
      await import('../../../scripts/formation-chiffres');
    } finally {
      process.exitCode = exitCode;
    }
    if (!base.isPermitted) throw new Error('the script never gave the rule to the core');
    expect(await base.isPermitted('usr_fictif_1000000001')).toBe(true);
    expect(await base.isPermitted('usr_fictif_1000000002')).toBe(true);
    expect(base.lectures).toEqual({ reglage: 1, compte: 0, preuve: 0, suppression: 0, journal: 0 });
  });

  it('N2 the script imports nothing of the removed notice', () => {
    const texte = fs.readFileSync(SCRIPT, 'utf8');
    expect(texte).toMatch(/from '@\/lib\/pedagogie\/chiffres-core'/);
    // `[n]` keeps the whole-tree sweep of `sans-preavis-formation.test.ts` from finding this very line.
    expect(texte).not.toMatch(/formation-[n]otice|@\/lib\/email\//);
  });
});
