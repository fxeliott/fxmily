import { describe, expect, it } from 'vitest';

import { cales, phrases, rangA, rangDepuis, type SousTitresServis } from './sous-titres-vue';

const l = (debutMs: number, finMs: number, texte: string) => ({ debutMs, finMs, texte });
const SERVIS: SousTitresServis = {
  lignes: [
    l(0, 2000, 'Une phrase fictive,\nsur deux lignes'),
    l(2000, 3500, 'et sa fin.'),
    l(5000, 6000, 'Une suite sans point'),
    l(20_000, 21_000, 'reprise plus loin.'),
  ],
  retires: [{ debutMs: 7000, finMs: 19_000 }],
};

describe('sous-titres : la ligne du moment', () => {
  it('le debut compris, la fin non, rien entre deux ni apres', () => {
    const rangs = [0, 1999, 2000, 3499, 3500, 4999, 5000, 21_000].map((ms) =>
      rangA(SERVIS.lignes, ms),
    );
    expect(rangs).toEqual([0, 0, 1, 1, -1, -1, 2, -1]);
    expect(rangA([], 5)).toBe(-1);
  });

  it('entre deux, la derniere commencee ; avant la premiere, la premiere', () => {
    const rangs = [0, 1999, 3500, 4999, 7000, 25_000].map((ms) => rangDepuis(SERVIS.lignes, ms));
    expect(rangs).toEqual([0, 0, 1, 1, 2, 3]);
    expect([rangDepuis([l(500, 900, 'a')], 0), rangDepuis([], 5)]).toEqual([0, 0]);
  });
});

describe('sous-titres : le texte a lire', () => {
  it('une phrase finit a son point, garde son debut, et jamais par dessus un passage retire', () => {
    expect(phrases(SERVIS)).toEqual([
      l(0, 3500, 'Une phrase fictive, sur deux lignes et sa fin.'),
      l(5000, 6000, 'Une suite sans point'),
      l(20_000, 21_000, 'reprise plus loin.'),
    ]);
  });

  it('la ligne d un membre reste seule, meme au milieu d une phrase', () => {
    const lignes = [
      l(0, 1000, 'Tu me demandes'),
      { ...l(1000, 2000, 'Un membre parle.'), membre: true as const },
      l(2000, 3000, 'donc je reponds.'),
    ];
    expect(phrases({ lignes, retires: [] }).map((p) => p.texte)).toEqual([
      'Tu me demandes',
      'Un membre parle.',
      'donc je reponds.',
    ]);
  });

  it('une phrase sans fin est coupee, aucun mot perdu', () => {
    const lignes = Array.from({ length: 12 }, (_, i) =>
      l(i * 1000, i * 1000 + 1000, `mot${i} `.repeat(10).trim()),
    );
    const lues = phrases({ lignes, retires: [] });
    expect(lues.length).toBeGreaterThan(1);
    expect(lues.map((p) => p.texte).join(' ')).toBe(lignes.map((x) => x.texte).join(' '));
  });

  it('les cales sont les textes longs, chacun une fois', () => {
    const deux = [...SERVIS.lignes, ...SERVIS.lignes];
    expect(cales(deux)).toEqual(['Une phrase fictive,\nsur deux lignes']);
    expect(cales(deux, 0.5)).toHaveLength(3);
    expect(cales([])).toEqual([]);
  });
});
