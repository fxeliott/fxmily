import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The registry read as text: importing it loads the server actions of `vingt-avenirs` and next-auth behind them,
 * which a test of what is declared does not need. An id of the registry is the name of its file.
 */
const DOSSIER = fileURLToPath(new URL('.', import.meta.url));
const lire = (nom: string) => readFileSync(`${DOSSIER}${nom}`, 'utf8');
const INDEX = lire('index.ts');
const FICHIERS = readdirSync(DOSSIER)
  .filter((n) => n.endsWith('.tsx') && !n.endsWith('.test.tsx'))
  .map((n) => n.slice(0, -'.tsx'.length));
const IDS = [...INDEX.matchAll(/^\s+'([a-z0-9-]+)': \w+,$/gm)].map((m) => m[1] ?? '');

/** The eight drawn references (V17): four of module 1, four of module 4. */
const REFERENCES = [
  'ref-robinhood-confettis',
  'ref-bns-2015',
  'ref-madoff-courbe',
  'ref-resulting-super-bowl',
  'ref-krach-1987',
  'ref-boeing-299',
  'ref-reminiscences',
  'ref-pluie-circuit',
] as const;

/** True when the registry imports the Schema of `./<id>` and maps `id` to it. */
function declare(id: string): boolean {
  const importe = INDEX.split('\n')
    .map((l) => /^import \{ Schema as (\w+) \} from '\.\/([a-z0-9-]+)';$/.exec(l))
    .find((m) => m?.[2] === id);
  return importe != null && INDEX.includes(`'${id}': ${importe[1]},`);
}

describe('registre des dessins', () => {
  // A drawing left out of the registry renders the stand-in of commun.tsx on its card, with every test of the drawing green.
  it('chaque référence dessinée du dossier (ref-*, sauf le cadre) est au registre, sous son nom de fichier', () => {
    const references = FICHIERS.filter(
      (n) => n.startsWith('ref-') && /^export function Schema\b/m.test(lire(`${n}.tsx`)),
    );
    expect([...references].sort()).toEqual([...REFERENCES].sort());
    expect(references.filter((id) => !declare(id))).toEqual([]);
  });

  it('chaque id du registre nomme un fichier du dossier, une seule fois', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(41);
    expect(IDS.filter((id) => !FICHIERS.includes(id))).toEqual([]);
    expect(new Set(IDS).size).toBe(IDS.length);
  });
});
