import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const va = await import('./vingt-avenirs');

/**
 * The constructed chart of « Un passé, vingt avenirs ». The same chart for every member ; the shown future a good
 * plan that loses, no wick touching a level before its last candle ; among the twenty, both outcomes, each ending on its level ;
 * a neutral walk, proved by its mean ; weekdays only, one slot after another ; nothing of the future inside the past.
 */
const bienFormee = (b: { open: number; high: number; low: number; close: number }) =>
  b.high >= Math.max(b.open, b.close) && b.low <= Math.min(b.open, b.close);
const quatreDecimales = (x: number) => Math.round(x * 1e4) / 1e4 === x;
const jourOuvre = (t: number) => [1, 2, 3, 4, 5].includes(new Date(t * 1000).getUTCDay());
/** Each time after the one before: four hours later, or, from Friday 20:00 UTC, the Monday 00:00 after the weekend (52 hours). */
const creneauSuivant = (t: readonly number[]) =>
  t.slice(1).every((x, i) => {
    const d = new Date(t[i]! * 1000);
    const finDeSemaine = d.getUTCDay() === 5 && d.getUTCHours() === 20;
    return x - t[i]! === (finDeSemaine ? 52 : 4) * 3600;
  });

describe('le graphique construit de « Un passe, vingt avenirs »', () => {
  it('le meme graphique pour chaque membre : memes bougies, meme avenir, memes vingt avenirs', () => {
    expect(va.passe()).toEqual(va.passe());
    expect(va.avenirMontre()).toEqual(va.avenirMontre());
    expect(va.vingtAvenirs()).toEqual(va.vingtAvenirs());
  });

  it('le passe finit sur la bougie qui s engage, a l entree du plan ; son origine tient dans la zone ; rien apres le point de decision', () => {
    const p = va.passe();
    expect(p.at(-1)!.close).toBe(va.PLAN.entree);
    expect(
      p.slice(0, va.ORIGINE).every((b) => b.close >= va.PLAN.zoneBas && b.close <= va.PLAN.zone),
    ).toBe(true);
    expect(p.every(bienFormee)).toBe(true);
  });

  it('les heures : des jours ouvres seulement, un creneau apres l autre, du passe a la suite et le long de chaque avenir', () => {
    const p = va.passe();
    const f = va.avenirMontre();
    const rangs = [...p, ...f].map((b) => b.time);
    expect(creneauSuivant(rangs)).toBe(true);
    expect(rangs.every(jourOuvre)).toBe(true);
    for (const a of va.vingtAvenirs()) {
      const t = a.points.map((x) => x.time);
      expect(t[0]).toBe(p.at(-1)!.time);
      expect(creneauSuivant(t)).toBe(true);
      expect(t.every(jourOuvre)).toBe(true);
    }
  });

  it('l avenir montre est un bon plan qui perd : aucune meche ne touche un niveau avant sa derniere bougie, qui touche le stop ; douze gestes au plus', () => {
    const f = va.avenirMontre();
    expect(f.length).toBeGreaterThan(3);
    // One « Bougie suivante » per candle: a drawn walk once took 89 of them.
    expect(f.length).toBeLessThanOrEqual(12);
    expect(f.slice(0, -1).every((b) => b.low > va.PLAN.stop && b.high < va.PLAN.objectif)).toBe(
      true,
    );
    expect(f.at(-1)!.low).toBeLessThanOrEqual(va.PLAN.stop);
    expect(f.at(-1)!.close).toBeLessThanOrEqual(va.PLAN.stop);
    expect(f.every(bienFormee)).toBe(true);
    expect(f.every((b) => [b.open, b.high, b.low, b.close].every(quatreDecimales))).toBe(true);
  });

  it('parmi les vingt avenirs, certains touchent l objectif et d autres le stop ; chacun s arrete sur le premier niveau touche, au prix montre', () => {
    const v = va.vingtAvenirs();
    expect(v).toHaveLength(va.NOMBRE_AVENIRS);
    const issues = v.map((a) => a.issue);
    expect(issues).toContain('objectif');
    expect(issues).toContain('stop');
    for (const a of v) {
      const valeurs = a.points.slice(1).map((x) => x.value);
      expect(valeurs.every(quatreDecimales)).toBe(true);
      expect(valeurs.slice(0, -1).every((x) => x > va.PLAN.stop && x < va.PLAN.objectif)).toBe(
        true,
      );
      expect(valeurs.at(-1)).toBe(a.issue === 'stop' ? va.PLAN.stop : va.PLAN.objectif);
      // The view widens to the longest future: bounded, so the past and the shown future stay readable.
      expect(a.points.length).toBeLessThanOrEqual(120);
    }
  });

  it('la marche est neutre : sur 10 000 pas d une graine fixe, la moyenne reste sous trois erreurs-types', () => {
    const h = va.graine(4242);
    const pas = Array.from({ length: 10_000 }, () => va.pasNeutre(h));
    const moyenne = pas.reduce((s, x) => s + x, 0) / pas.length;
    const ecart = Math.sqrt(pas.reduce((s, x) => s + (x - moyenne) ** 2, 0) / (pas.length - 1));
    expect(Math.abs(moyenne)).toBeLessThan((3 * ecart) / Math.sqrt(pas.length));
  });
});
