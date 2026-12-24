import { describe, expect, it } from 'vitest';

import { bilanDireNon, juste, lireDireNon, SITUATIONS_MAX, type Choix } from './dire-non';

/** Fictitious words only: no word of a real card. */
const PORTES = 'Portes : Rouge ; Bleue ; Verte';
const FERMEE = [
  'Situation : Achat AAABBB, H4',
  '- Un fait.',
  '- Un autre : avec deux points.',
  'Porte : Bleue',
  'Pourquoi : parce que.',
  'Mots : « des mots »',
];
const OUVERTE = [
  'Situation : Vente CCCDDD, H4',
  '- Un fait.',
  'Porte : aucune',
  'Pourquoi : rien ne dit non.',
];
const LU = [PORTES, ...FERMEE, ...OUVERTE];

describe('the block of « Dire non »', () => {
  it('reads the gates, the facts, the one gate that says no and his words', () => {
    expect(lireDireNon(LU)).toEqual({
      portes: ['Rouge', 'Bleue', 'Verte'],
      situations: [
        {
          trade: 'Achat AAABBB, H4',
          faits: ['Un fait.', 'Un autre : avec deux points.'],
          porte: 1,
          pourquoi: 'parce que.',
          mots: '« des mots »',
          graphique: null,
        },
        {
          trade: 'Vente CCCDDD, H4',
          faits: ['Un fait.'],
          porte: null,
          pourquoi: 'rien ne dit non.',
          mots: null,
          graphique: null,
        },
      ],
    });
  });

  it.each([
    [
      'a gate that is not in the list',
      LU.map((l) => (l === 'Porte : Bleue' ? 'Porte : Jaune' : l)),
    ],
    ['a situation without its gate', LU.filter((l) => l !== 'Porte : Bleue')],
    ['a situation without its why', LU.filter((l) => l !== 'Pourquoi : parce que.')],
    ['a situation without a fact', [PORTES, ...OUVERTE.filter((l) => !l.startsWith('-'))]],
    ['two gates for one situation', [...LU, 'Porte : Rouge']],
    ['a line of no known kind', [...LU, 'Une phrase de trop.']],
    ['no list of gates', [...FERMEE, ...OUVERTE]],
    ['a gate named twice', ['Portes : Rouge ; Rouge', ...OUVERTE]],
    ['the list of gates written after a situation', [...OUVERTE, PORTES]],
    ['a fact before any situation', [PORTES, '- Un fait.', ...OUVERTE]],
    ['no situation', [PORTES]],
    [
      'more situations than a gesture can name',
      [PORTES, ...Array.from({ length: SITUATIONS_MAX + 1 }, () => OUVERTE).flat()],
    ],
  ])('refuses %s', (_, lignes) => {
    expect(lireDireNon(lignes)).toBeNull();
  });
});

describe('what his choices show', () => {
  const d = lireDireNon([PORTES, ...FERMEE, ...OUVERTE, ...FERMEE])!;
  const avec = (...c: Choix[]) => bilanDireNon(d, new Map(c.map((x, i) => [i, x])));

  it('is right when he passes a shut gate, and when he takes the open one', () => {
    expect(juste(d.situations[0]!, 'passe')).toBe(true);
    expect(juste(d.situations[0]!, 'prends')).toBe(false);
    expect(juste(d.situations[1]!, 'prends')).toBe(true);
    expect(juste(d.situations[1]!, 'passe')).toBe(false);
  });

  it('names a gate once, however often he missed it', () => {
    expect(avec('prends', 'prends', 'prends')).toEqual({
      manquees: [0, 2],
      portes: ['Bleue'],
      laisses: 0,
    });
  });

  it('refusing everything is not a perfect run: the good trade he let go is said', () => {
    expect(avec('passe', 'passe', 'passe')).toEqual({ manquees: [1], portes: [], laisses: 1 });
  });

  it('nothing missed, nothing said', () => {
    expect(avec('passe', 'prends', 'passe')).toEqual({ manquees: [], portes: [], laisses: 0 });
  });
});
