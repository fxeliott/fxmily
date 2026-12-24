import { afterEach, describe, expect, it, vi } from 'vitest';

import { PRIVACY_SECTION_9, type BlocDuTexte } from '@/lib/legal/preavis-formation';
import { TRADING_PAIRS } from '@/lib/trading/pairs';

import { A_APPROUVER, PAIRES, PORTES } from './refus-mots';
import { refusAllumes } from './refus-reglage';

const PHRASE = A_APPROUVER['confidentialite.garde'];
const avec = (ligne: string): readonly BlocDuTexte[] =>
  PRIVACY_SECTION_9.map((b) => (b.items ? { ...b, items: [...b.items, ligne] } : b));
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('le réglage des refus notés', () => {
  it.each([undefined, '', 'non', 'true', '1', 'OUI', 'oui '])(
    '« %s » ne l’allume pas, même annoncé',
    (valeur) => {
      vi.stubEnv('PEDAGOGIE_REFUS', valeur);
      expect(refusAllumes(avec(PHRASE))).toBe(false);
    },
  );

  it.each([
    ['telle qu’elle est servie', undefined],
    ['qui n’en dit qu’une partie', avec(PHRASE.slice(0, 40))],
  ])('« oui » ne suffit pas devant la page de confidentialité %s', (_, section) => {
    vi.stubEnv('PEDAGOGIE_REFUS', 'oui');
    expect(refusAllumes(section)).toBe(false);
  });

  it('« oui » et la phrase qui l’annonce : allumé', () => {
    vi.stubEnv('PEDAGOGIE_REFUS', 'oui');
    expect(refusAllumes(avec(PHRASE))).toBe(true);
  });
});

describe('les deux listes', () => {
  it('les neuf portes de la carte, dans son ordre et ses mots', () => {
    expect(Object.values(PORTES).join(' ; ')).toBe(
      'Biais ; Extrême ; Origine ; Structure ; Déjà fait ; Même pari ; Même moteur ; Marge ; Brouillard',
    );
  });

  it('chaque paire du journal, et chaque paire de l’exercice « Dire non »', () => {
    const exercice =
      'USDCAD EURGBP GBPNZD EURUSD NZDUSD NZDCAD USDJPY GBPCHF AUDNZD CHFJPY AUDJPY EURAUD';
    expect(PAIRES).toEqual(expect.arrayContaining([...TRADING_PAIRS, ...exercice.split(' ')]));
    expect(new Set(PAIRES).size).toBe(PAIRES.length);
  });

  it('chaque valeur tient dans sa colonne, et la base connaît les neuf portes', async () => {
    const { readFileSync } = await import('node:fs');
    const sql = readFileSync(
      'prisma/migrations/20261222110000_formation_refus/migration.sql',
      'utf8',
    );
    const liste = /CHECK \("porte" IN \(([^)]+)\)\)/.exec(sql)?.[1];
    expect(liste?.split(', ').map((p) => p.slice(1, -1))).toEqual(Object.keys(PORTES));
    for (const p of PAIRES) expect(p.length).toBeLessThanOrEqual(12);
    for (const p of Object.keys(PORTES)) expect(p.length).toBeLessThanOrEqual(16);
  });
});
