import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

// The catalogue of faults that scripts/pedagogie/muter.mjs plays: an entry whose text no longer appears in its target,
// or whose suite is gone, cannot be played, and the guard it stands for proves nothing while nobody notices.
const RACINE = path.resolve(import.meta.dirname, '..', '..', '..', '..', '..');
const WEB = path.join(RACINE, 'apps', 'web');

type Entree = { cible: string; n: number; avant: string; suite: string };
const { mutations } = JSON.parse(
  readFileSync(path.join(RACINE, 'docs', 'pedagogie', 'mutations.json'), 'utf8'),
) as { mutations: Entree[] };

/** What keeps one entry from being played on today's code, empty when it can be. */
function defauts(e: Entree): string[] {
  const d: string[] = [];
  const cible = path.join(RACINE, e.cible);
  if (!existsSync(cible)) d.push('cible absente');
  else {
    const fois = readFileSync(cible, 'utf8').split(e.avant).length - 1;
    if (fois !== 1) d.push(`avant ${fois} fois`);
  }
  if (!existsSync(path.join(WEB, e.suite))) d.push('suite absente');
  return d;
}

describe('le catalogue des pannes vise le code d aujourd hui', () => {
  it('le catalogue est lu (sinon ce banc ne prouve rien)', () => {
    expect(mutations.length).toBeGreaterThan(0);
  });

  it('chaque entree a une cible et une suite qui existent, et son texte avant parait une seule fois dans sa cible', () => {
    const perimees = mutations.flatMap((e) => {
      const d = defauts(e);
      return d.length > 0 ? [`${e.cible} n=${e.n} : ${d.join(', ')}`] : [];
    });
    expect(perimees).toEqual([]);
  });
});
