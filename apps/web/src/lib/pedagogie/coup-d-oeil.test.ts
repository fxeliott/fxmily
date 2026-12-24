import { describe, expect, it } from 'vitest';

import {
  confusion,
  finie,
  FORMES,
  marche,
  MAX,
  NOMBRE,
  prochaine,
  reconnue,
  suite,
  type Forme,
  type Vu,
} from './coup-d-oeil';
import type { Bougie } from './gravure/b-carte5-bougie';

/**
 * A second reader: it names the shape from the candles alone, by the words of the card, and knows nothing of how they
 * were made. A market this reader and the maker do not name alike would teach a member something false.
 */
function lecteur(bougies: readonly Bougie[]): Forme | 'douteux' {
  const net = bougies[0]!.ouvre - bougies[bougies.length - 1]!.ferme;
  const dans = (b: Bougie) => Math.sign(b.ouvre - b.ferme) === Math.sign(net);
  const reculs = bougies.filter((b) => !dans(b)).length;
  const chemin = bougies.reduce((s, b) => s + Math.abs(b.ouvre - b.ferme), 0);
  const garde = Math.abs(net) / chemin;
  if (reculs === 0 && garde > 0.99) return 'directe';
  if (garde < 0.12 && suite(bougies).length >= 4) return 'consolidation';
  if (reculs >= 3 && garde > 0.3 && garde < 0.82) return 'structuree';
  return 'douteux';
}
const GRAINES = Array.from({ length: 400 }, (_, i) => i * 7919 + 3);
const vu = (forme: Forme, choix: Forme = forme): Vu => ({ forme, choix });

describe('les marches de « Coup d oeil »', () => {
  it.each(FORMES)(
    '%s : 400 marches, et un second lecteur nomme chacun comme celui qui l a fait',
    (f) => {
      const lus = GRAINES.map((g) => lecteur(marche(f, g).bougies));
      expect(lus.filter((x) => x !== f)).toEqual([]);
    },
  );

  it.each(FORMES)(
    '%s : monte aussi souvent qu elle descend, le sens ne dit jamais la forme',
    (f) => {
      const haut = GRAINES.filter((g) => {
        const b = marche(f, g).bougies;
        return b[0]!.ferme < b[0]!.ouvre;
      }).length;
      expect(haut / GRAINES.length).toBeGreaterThan(0.42);
      expect(haut / GRAINES.length).toBeLessThan(0.58);
    },
  );

  it('le meme nombre de bougies, la meme hauteur, une cloture qui ouvre la suivante : rien d autre ne trahit la forme', () => {
    for (const f of FORMES)
      for (const g of GRAINES.slice(0, 60)) {
        const { bougies } = marche(f, g);
        expect(bougies).toHaveLength(NOMBRE);
        expect(Math.min(...bougies.map((b) => b.haut))).toBeCloseTo(10, 6);
        expect(Math.max(...bougies.map((b) => b.bas))).toBeCloseTo(90, 6);
        bougies.forEach((b, i) => {
          expect(b.haut).toBeLessThanOrEqual(Math.min(b.ouvre, b.ferme));
          expect(b.bas).toBeGreaterThanOrEqual(Math.max(b.ouvre, b.ferme));
          if (i) expect(b.ouvre).toBeCloseTo(bougies[i - 1]!.ferme, 9);
        });
      }
  });

  it('la meme graine fait le meme marche, deux graines deux marches', () => {
    expect(marche('structuree', 5)).toEqual(marche('structuree', 5));
    expect(marche('structuree', 5).bougies).not.toEqual(marche('structuree', 6).bougies);
  });

  it('les marques disent pourquoi : un trait, chaque recul une fois, les deux bornes', () => {
    for (const g of GRAINES.slice(0, 80)) {
      expect(marche('directe', g).marques.map((m) => m.sorte)).toEqual(['trait']);
      expect(marche('consolidation', g).marques.map((m) => m.sorte)).toEqual(['borne', 'borne']);
      const s = marche('structuree', g);
      const sens = s.bougies[0]!.ferme < s.bougies[0]!.ouvre;
      expect(s.marques).toHaveLength(suite(s.bougies).filter((x) => x.monte !== sens).length);
      for (const m of s.marques) {
        if (m.sorte !== 'recul') throw new Error('recul attendu');
        const dedans = s.bougies.filter((b) => Math.abs(b.x - m.x) < m.large / 2);
        expect(dedans.length).toBeGreaterThan(0);
        for (const b of dedans) expect(b.ferme < b.ouvre).toBe(!sens);
      }
    }
  });

  it('en mots, pour qui ne voit pas : les bougies dans l ordre, regroupees par sens', () => {
    const b = (ouvre: number, ferme: number) => ({ x: 0, ouvre, ferme, haut: 0, bas: 0 });
    expect(suite([b(5, 4), b(4, 3), b(3, 6), b(6, 2)])).toEqual([
      { monte: true, n: 2 },
      { monte: false, n: 1 },
      { monte: true, n: 1 },
    ]);
  });
});

describe('la seance', () => {
  it('une forme est reconnue apres deux bonnes reponses de suite, et se perd a la suivante manquee', () => {
    expect(reconnue('directe', [vu('directe')])).toBe(false);
    expect(reconnue('directe', [vu('directe'), vu('structuree', 'directe'), vu('directe')])).toBe(
      true,
    );
    expect(reconnue('directe', [vu('directe'), vu('directe'), vu('directe', 'structuree')])).toBe(
      false,
    );
  });

  it('finie quand les trois sont reconnues, ou au bout du maximum', () => {
    const six = FORMES.flatMap((f) => [vu(f), vu(f)]);
    expect(finie(six.slice(0, 5))).toBe(false);
    expect(finie(six)).toBe(true);
    const manques = Array.from({ length: MAX }, () => vu('directe', 'structuree'));
    expect(finie(manques.slice(1))).toBe(false);
    expect(finie(manques)).toBe(true);
  });

  it('jamais trois fois la meme de suite ; celle qui manque revient plus souvent, sans etre la seule', () => {
    const tirages = Array.from({ length: 1000 }, (_, i) => i / 1000);
    expect(tirages.map((h) => prochaine([vu('directe'), vu('directe')], h))).not.toContain(
      'directe',
    );
    const vus = [vu('directe'), vu('directe'), vu('structuree'), vu('structuree'), vu('directe')];
    const n = (f: Forme) => tirages.filter((h) => prochaine(vus, h) === f).length;
    expect(n('consolidation')).toBeGreaterThan(n('directe'));
    expect(n('directe')).toBeGreaterThan(0);
    expect(n('structuree')).toBeGreaterThan(0);
    for (const h of [-1, 0, 1, 2]) expect(FORMES).toContain(prochaine([], h));
  });

  it('la confusion la plus frequente, la forme qui etait la et celle qu il a vue ; aucune sans erreur', () => {
    expect(confusion([vu('directe')])).toBeNull();
    expect(
      confusion([
        vu('directe', 'structuree'),
        vu('structuree', 'consolidation'),
        vu('structuree', 'consolidation'),
      ]),
    ).toEqual({ forme: 'structuree', choix: 'consolidation' });
  });
});
