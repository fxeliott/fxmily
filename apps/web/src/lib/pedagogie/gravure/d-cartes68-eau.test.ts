import { describe, expect, it, vi } from 'vitest';

import {
  AU_DELA,
  boucle,
  canne,
  contour,
  CONTOUR,
  epaisseur,
  fil,
  FORMATS,
  poisson,
  SA_VAGUE,
  SORTIE,
  surLaCanne,
  uneFois,
  vagues,
  type Format,
} from './d-cartes68-eau';

type P = readonly [number, number];
const nombres = (d: string) => d.match(/-?[\d.]+/g)!.map(Number);
/** The points a path goes by, its pulls with them: they hold the curve inside them. */
const paires = (d: string): P[] => {
  const v = nombres(d);
  return Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i]!, v[2 * i + 1]!] as const);
};
/** The line, sampled. */
const trajet = (f: Format): P[] => {
  const [a, b, c, d] = paires(fil(f)) as [P, P, P, P];
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const q = 1 - t;
    const en = (k: 0 | 1) =>
      q ** 3 * a[k] + 3 * q * q * t * b[k] + 3 * q * t * t * c[k] + t ** 3 * d[k];
    return [en(0), en(1)] as const;
  });
};
const angle = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0]);

for (const f of FORMATS) {
  const quoi = `format ${f.nom}`;
  const [l, h] = f.boite;

  it(`${quoi} : le poisson est sous la surface, entier, pres du fil, la tete vers lui`, () => {
    const points = contour(f);
    const surface = vagues(f)[0]!;
    for (const [x, y] of points) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(f.entree[0]);
      expect(y).toBeGreaterThan(Math.max(...surface.points.map((p) => p[1])));
      expect(y).toBeLessThan(h - 20);
    }
    const ecart = Math.min(
      ...points.flatMap(([x, y]) => trajet(f).map(([u, v]) => Math.hypot(u - x, v - y))),
    );
    expect(ecart).toBeGreaterThan(20);
    expect(ecart).toBeLessThan(100);
    // The foremost point is its head, on the side of the line.
    const tete = points.reduce((a, p) => (p[0] > a[0] ? p : a));
    expect(tete).toEqual(points[0]);
  });

  it(`${quoi} : la canne entre par le bord droit, en fondu, couchee, la pointe au tiers haut`, () => {
    expect(f.canne[0][0]).toBeGreaterThan(l);
    const largeurs = Array.from({ length: 11 }, (_, k) => epaisseur(f, k / 10));
    for (let k = 1; k < largeurs.length; k++) expect(largeurs[k]).toBeLessThan(largeurs[k - 1]!);
    expect(largeurs[10]).toBe(2);
    expect(largeurs[0]).toBeGreaterThanOrEqual(8);
    // Neither the bottom nor the top ever cuts it.
    for (let k = 0; k <= 40; k++) {
      const [x, y] = surLaCanne(f, k / 40);
      expect(y - epaisseur(f, k / 40)).toBeGreaterThan(10);
      expect(y + epaisseur(f, k / 40)).toBeLessThan(h - 60);
      expect(x).toBeGreaterThan(f.entree[0]);
    }
    // It comes out of nothing over 60 units at least, and stands in full before its tip.
    expect(SORTIE).toBeGreaterThanOrEqual(60);
    expect(l - SORTIE).toBeGreaterThan(f.canne[3][0] + 40);
    expect(Math.abs(f.canne[3][1] / h - 1 / 3)).toBeLessThan(0.06);
  });

  it(`${quoi} : la canne est pliee d un seul geste, jamais plus raide que 45 degres : pas une arche`, () => {
    const c = Array.from({ length: 41 }, (_, k) => surLaCanne(f, k / 40));
    const virages = c.slice(2).map((p, i) => {
      const [a, b] = [c[i]!, c[i + 1]!];
      return (b[0] - a[0]) * (p[1] - b[1]) - (b[1] - a[1]) * (p[0] - b[0]);
    });
    expect(new Set(virages.map(Math.sign)).size).toBe(1);
    for (let k = 1; k < c.length; k++) {
      const pente = Math.abs((c[k]![1] - c[k - 1]![1]) / (c[k]![0] - c[k - 1]![0]));
      expect(pente).toBeLessThanOrEqual(1);
      // It never comes down again: its tip is its highest point.
      expect(c[k]![1]).toBeLessThan(c[k - 1]![1]);
    }
    expect(canne(f)).toMatch(/^M[^M]+Z$/);
  });

  it(`${quoi} : le fil tombe de la pointe presque droit, et fait un angle net avec la canne`, () => {
    const t = trajet(f);
    expect(t[0]).toEqual(f.canne[3]);
    expect(t[40]!.map(Math.round)).toEqual([...f.entree]);
    for (let k = 1; k < t.length; k++) expect(t[k]![1]).toBeGreaterThan(t[k - 1]![1]);
    const tourne = angle(f.canne[2], f.canne[3]) - angle(t[0]!, t[4]!);
    expect(Math.abs(Math.atan2(Math.sin(tourne), Math.cos(tourne)))).toBeGreaterThan(0.8);
    const [a, b] = [t[0]!, t[40]!];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const creux = t.map(
      ([x, y]) => Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / long,
    );
    expect(Math.max(...creux)).toBeLessThan(long / 15);
  });

  it(`${quoi} : le fil est vivant : un leger S, d un cote puis de l autre`, () => {
    const t = trajet(f);
    const [a, b] = [t[0]!, t[40]!];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ecarts = t.map(
      ([x, y]) => ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / long,
    );
    expect(Math.max(...ecarts)).toBeGreaterThan(2);
    expect(Math.min(...ecarts)).toBeLessThan(-2);
  });

  it(`${quoi} : aucune vague ne coupe le poisson, a aucun moment de la main`, () => {
    const vague = vagues(f);
    const hauteur = (k: number, x: number) => {
      const p = vague[k]!.points;
      const i = Math.max(
        1,
        p.findIndex(([v]) => v >= x),
      );
      const [m, n] = [p[i - 1]!, p[i]!];
      return m[1] + ((n[1] - m[1]) * (x - m[0])) / (n[0] - m[0]);
    };
    for (let t = 0; t <= 1; t += 0.05)
      for (const [x, y] of contour(f)) {
        // The sheet moves each wave by 30 px and 12 more for each nearer one, over the whole time.
        const de = (k: number) => x - (t - 1) * (30 + 12 * k);
        expect(y - hauteur(1, de(1))).toBeGreaterThan(4);
        expect(hauteur(2, de(2)) - y).toBeGreaterThan(4);
      }
    expect(f.eau[SA_VAGUE]).toBeDefined();
  });

  it(`${quoi} : le fil entre dans l eau, pas au-dessus ni au bord`, () => {
    const [x, y] = f.entree;
    const premiere = vagues(f)[0]!;
    const dessus = premiere.points.reduce((a, p) =>
      Math.abs(p[0] - x) < Math.abs(a[0] - x) ? p : a,
    );
    expect(y).toBeGreaterThan(dessus[1]);
    expect(x).toBeGreaterThan(l * 0.4);
    expect(y).toBeLessThan(h * 0.8);
  });

  it(`${quoi} : trois vagues qui ne se croisent jamais, chacune plus haute que la precedente`, () => {
    const v = vagues(f);
    expect(v).toHaveLength(3);
    for (let k = 1; k < v.length; k++) {
      v[k]!.points.forEach(([x, y], i) => {
        expect(x).toBe(v[k - 1]!.points[i]![0]);
        // Even when the hand makes the nearer one flow further (12 units a wave).
        const voisins = v[k - 1]!.points.slice(Math.max(0, i - 1), i + 2).map((p) => p[1]);
        expect(y).toBeGreaterThan(Math.max(...voisins) + 2);
      });
      expect(f.eau[k]![1]).toBeGreaterThan(f.eau[k - 1]![1]);
    }
  });

  it(`${quoi} : les vagues sont lisses : aucune ligne brisee, aucun virage brusque`, () => {
    for (const v of vagues(f)) {
      expect(v.crete).toMatch(/^M[-\d. ]+(C[-\d. ]+)+$/);
      const pentes = v.points.slice(1).map((p, i) => angle(v.points[i]!, p));
      for (let k = 1; k < pentes.length; k++)
        expect(Math.abs(pentes[k]! - pentes[k - 1]!)).toBeLessThan(0.3);
    }
  });

  it(`${quoi} : l eau deborde du cadre des deux cotes : elle coule sans montrer son bout`, () => {
    for (const v of vagues(f)) {
      expect(v.points[0]![0]).toBe(-AU_DELA);
      expect(v.points[v.points.length - 1]![0]).toBeGreaterThan(l + 60);
      expect(v.bas).toBeGreaterThan(v.haut);
    }
  });
}

describe('carte 8 : les dessins', () => {
  it('le poisson est une seule courbe pleine et fermee : ni oeil, ni nageoire, ni angle', () => {
    for (const f of FORMATS) {
      const d = poisson(f);
      expect(d).toMatch(/^M[-\d. ]+(C[-\d. ]+)+Z$/);
      expect(d.match(/C/g)).toHaveLength(contour(f).length);
      // It ends where it began, and each piece leaves the way the one before came: no corner anywhere.
      const v = paires(d);
      expect(v[v.length - 1]).toEqual(v[0]);
      const n = (v.length - 1) / 3;
      for (let k = 0; k < n; k++) {
        const ici = v[3 * k]!;
        const avant = v[3 * ((k - 1 + n) % n) + 2]!;
        const apres = v[3 * k + 1]!;
        const tourne = angle(avant, ici) - angle(ici, apres);
        expect(Math.abs(Math.atan2(Math.sin(tourne), Math.cos(tourne)))).toBeLessThan(0.05);
      }
    }
  });

  it('le poisson est une amande d environ 90 unites, sa queue aussi haute que son corps', () => {
    const xs = CONTOUR.map(([x]) => x);
    const long = Math.max(...xs) - Math.min(...xs);
    expect(long).toBeGreaterThan(84);
    expect(long).toBeLessThan(100);
    const haut = (garde: (x: number) => boolean) => {
      const ys = CONTOUR.filter(([x]) => garde(x)).map(([, y]) => y);
      return Math.max(...ys) - Math.min(...ys);
    };
    const [corps, queue, taille] = [
      haut((x) => x > -15),
      haut((x) => x < -33),
      haut((x) => x > -30 && x < -25),
    ];
    expect(Math.abs(corps - queue)).toBeLessThan(3);
    // Between them it is thin: an almond and a tail, never a whale.
    expect(taille).toBeLessThan(corps / 4);
    expect(long / corps).toBeGreaterThan(2.6);
    for (const f of FORMATS) expect(f.poisson.e).toBeGreaterThan(0.85);
  });

  it('une boucle passe par chaque point, dans l ordre, et revient au premier', () => {
    const carre: P[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const v = paires(boucle(carre));
    expect([v[0], v[3], v[6], v[9], v[12]]).toEqual([...carre, carre[0]]);
  });

  it('un dessin se fait une seule fois pour toute la page', () => {
    const faire = vi.fn(() => 'fait');
    expect(uneFois('essai-d68', faire)).toBe('fait');
    expect(uneFois('essai-d68', faire)).toBe('fait');
    expect(faire.mock.calls.length).toBe(1);
  });
});
