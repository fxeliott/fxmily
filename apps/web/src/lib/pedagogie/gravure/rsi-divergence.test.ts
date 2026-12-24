import { describe, expect, it } from 'vitest';

import {
  CREUX,
  DROITE,
  GAUCHE,
  LONGUEUR,
  PRIX,
  RSI_BAS,
  RSI_HAUT,
  SURACHAT,
  auDessus,
  dessinDe,
  rsi,
  serie,
  xDe,
  yPrix,
  yRsi,
} from './rsi-divergence';

/* The worked example of StockCharts ChartSchool (« Relative Strength Index », its spreadsheet), the closes and the RSI 14
   it publishes, to the hundredth: a suite computed elsewhere, never by this file. */
const CLOSES = [
  44.3389, 44.0902, 44.1497, 43.6124, 44.3278, 44.8264, 45.0955, 45.4245, 45.8433, 46.0826, 45.8931,
  46.0328, 45.614, 46.282, 46.282, 46.0028, 46.0328, 46.4116, 46.2222, 45.6439, 46.2122, 46.2521,
  45.7137, 46.4515, 45.7835, 45.3548, 44.0288, 44.1783, 44.2181, 44.5672, 43.4205, 42.6628, 43.1314,
];
const PUBLIE = [
  70.53, 66.32, 66.55, 69.41, 66.36, 57.97, 62.93, 63.26, 56.06, 62.38, 54.71, 50.42, 39.99, 41.46,
  41.87, 45.46, 37.3, 33.08, 37.77,
];

describe('le RSI de Wilder, longueur 14', () => {
  it('rend au centième la suite publiée par StockCharts', () => {
    const r = rsi(CLOSES);
    expect(r.slice(0, LONGUEUR).every((v) => v === null)).toBe(true);
    const calcules = r.slice(LONGUEUR).map((v) => Number(v!.toFixed(2)));
    expect(calcules).toEqual(PUBLIE);
  });

  it('naît à la 15e clôture : avant, il n existe pas, comme sur TradingView', () => {
    expect(rsi(CLOSES.slice(0, 14)).every((v) => v === null)).toBe(true);
    expect(rsi(CLOSES.slice(0, 15))[14]).not.toBeNull();
  });

  it('une montée sans recul vaut 100, une baisse sans rebond 0, un marché immobile 50', () => {
    const monte = serie(10, Array<number>(20).fill(0.5));
    const baisse = serie(30, Array<number>(20).fill(-0.5));
    expect(rsi(monte).at(-1)).toBe(100);
    expect(rsi(baisse).at(-1)).toBe(0);
    expect(rsi(Array<number>(20).fill(5)).at(-1)).toBe(50);
  });

  it('chaque nouvelle moyenne garde 13/14 de la précédente (une moyenne simple ne donne pas la même suite)', () => {
    const simple = (p: readonly number[], i: number) => {
      let [g, l] = [0, 0];
      for (let k = i - LONGUEUR + 1; k <= i; k++) {
        const d = p[k]! - p[k - 1]!;
        if (d > 0) g += d;
        else l -= d;
      }
      return 100 - 100 / (1 + g / l);
    };
    expect(simple(CLOSES, 15)).not.toBeCloseTo(rsi(CLOSES)[15]!, 1);
  });

  it('une entrée trop courte ou une longueur absurde ne casse rien', () => {
    expect(rsi([])).toEqual([]);
    expect(rsi([1, 2, 3], 0)).toEqual([null, null, null]);
  });
});

describe('les deux marchés du dessin', () => {
  it('« Surachat » : le RSI reste au-dessus de 70 pendant 22 bougies, et le prix continue de monter', () => {
    const r = rsi(PRIX.surachat);
    const suite = auDessus(r, SURACHAT)!;
    expect(suite).toEqual({ debut: 19, fin: 40 });
    expect(suite.fin - suite.debut + 1).toBe(22);
    expect(suite.fin).toBe(PRIX.surachat.length - 1);
    // One crossing only: before the run, never above 70.
    expect(r.slice(0, suite.debut).some((v) => v !== null && v > SURACHAT)).toBe(false);
    const p = PRIX.surachat;
    expect(p[suite.fin]!).toBeGreaterThan(p[suite.debut]! + 10);
    expect(Math.max(...p)).toBe(p[suite.fin]);
  });

  it('« Divergence » : le prix fait un creux plus bas, le RSI un creux plus haut, 9 puis 28', () => {
    const p = PRIX.divergence;
    const r = rsi(p);
    const [a, b] = CREUX;
    expect(p[b]!).toBeLessThan(p[a]!);
    expect(r[b]!).toBeGreaterThan(r[a]!);
    expect([Math.round(r[a]!), Math.round(r[b]!)]).toEqual([9, 28]);
    // Each low is a true low, of the price and of the RSI, among its three neighbours on each side.
    for (const i of CREUX) {
      for (let k = i - 3; k <= i + 3; k++) {
        if (k === i) continue;
        expect(p[k]!).toBeGreaterThan(p[i]!);
        expect(r[k]!).toBeGreaterThan(r[i]!);
      }
    }
    expect(Math.min(...p)).toBe(p[b]);
  });

  it('aucune suite au-dessus d un seuil jamais franchi', () => {
    expect(auDessus([null, 40, 60], 70)).toBeNull();
    expect(auDessus([80, 50, 75, 76], 70)).toEqual({ debut: 2, fin: 3 });
  });
});

describe('la place des choses', () => {
  it('le temps va de bord à bord, le prix dans son étage, le RSI de 100 en haut à 0 en bas', () => {
    expect(xDe(0, 41)).toBe(GAUCHE);
    expect(xDe(40, 41)).toBe(DROITE);
    expect(yRsi(100)).toBe(RSI_HAUT);
    expect(yRsi(0)).toBe(RSI_BAS);
    expect(yRsi(130)).toBe(RSI_HAUT);
    const p = PRIX.surachat;
    expect(yPrix(Math.max(...p), p)).toBeLessThan(yPrix(Math.min(...p), p));
  });

  it('les deux étages partagent le même temps : chaque point du RSI est sous la clôture de sa bougie', () => {
    const d = dessinDe('divergence');
    const xs = (s: string) => [...s.matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1]));
    const prix = xs(d.lignePrix);
    expect(xs(d.ligneRsi)).toEqual(prix.slice(LONGUEUR));
    expect(d.creux!.map((c) => c.x)).toEqual(CREUX.map((i) => prix[i]));
    expect(d.suite).toBeNull();
    expect(dessinDe('surachat').creux).toBeNull();
  });
});
