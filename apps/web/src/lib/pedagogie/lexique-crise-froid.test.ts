import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * V8 compiles a regular expression the first time it runs it,
 * so the first text read in a process paid the compilation of every pattern of the detectors.
 * Measured that day, each time in a new process: 940 to 1 150 ms for the first text, then 1 to 3 ms.
 * `detection.ts` now reads two texts when it loads. This test reads the FIRST call in a NEW process,
 * a child of this one, never this worker (a test run before in it would have compiled them), the
 * module loaded by tsx, which resolves the app's aliases from tsconfig.json.
 *
 * The bound, 100 ms: a tenth of a second, the delay a person still reads as immediate ; five times
 * under the first call that the same child measured without the warm-up (521 ms on this PC), and
 * about ten times above the first call measured with it (1 to 12 ms): a margin for a loaded machine.
 */
const WEB = fileURLToPath(new URL('../../../', import.meta.url));
const ENFANT = [
  "const { criseDe } = await import('./src/lib/pedagogie/detection.ts');",
  'const debut = performance.now();',
  "const { level } = criseDe('Le marche a casse mon stop, je reprends demain matin.');",
  'console.log(JSON.stringify({ premier: performance.now() - debut, level }));',
].join('\n');

describe('detresse : le premier texte lu dans un processus neuf', () => {
  it('ne paie plus la compilation des expressions : moins de 100 ms', () => {
    const sortie = execFileSync(
      process.execPath,
      ['--import', 'tsx', '--input-type=module', '--eval', ENFANT],
      { cwd: WEB, encoding: 'utf8' },
    );
    const { premier, level } = JSON.parse(sortie.trim().split('\n').at(-1) ?? '') as {
      premier: number;
      level: string;
    };
    expect(level).toBe('none');
    expect(premier).toBeLessThan(100);
  }, 120_000);
});
