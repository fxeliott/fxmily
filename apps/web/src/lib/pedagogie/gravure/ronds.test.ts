import { describe, expect, it } from 'vitest';

import { anneaux, dessinerRonds, PLAT, VIE } from '@/lib/pedagogie/gravure/ronds';

type Appel = {
  readonly f: string;
  readonly args: readonly number[];
  readonly alpha: number;
  readonly mode: unknown;
};
function contexte() {
  const appels: Appel[] = [];
  const degrade: (readonly [number, string])[] = [];
  const etat: Record<string, unknown> = { globalAlpha: 1, globalCompositeOperation: 'source-over' };
  const x = new Proxy(etat, {
    get: (o, nom: string) =>
      nom in o
        ? o[nom]
        : (...args: number[]) => {
            appels.push({
              f: nom,
              args,
              alpha: Number(o.globalAlpha),
              mode: o.globalCompositeOperation,
            });
            return { addColorStop: (part: number, c: string) => degrade.push([part, c]) };
          },
    set: (o, nom: string, v) => {
      o[nom] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { x, appels, degrade };
}
const dessiner = (ronds: Parameters<typeof dessinerRonds>[5], nappe = { haut: 0.4, bas: 1 }) => {
  const { x, appels, degrade } = contexte();
  dessinerRonds(x, 720, 405, 'bleu', nappe, ronds);
  return { x, appels, degrade, traits: appels.filter((a) => a.f === 'stroke') };
};

describe('un rond dans l eau', () => {
  it('avant le toucher et une fois mort, l eau est plate', () => {
    for (const age of [-1, 0, VIE, VIE + 1]) {
      expect(anneaux(age)).toEqual([]);
      expect(dessiner([{ x: 360, y: 300, age }]).appels.map((a) => a.f)).toEqual(['clearRect']);
    }
    expect(dessiner([]).traits).toEqual([]);
  });

  it('il s elargit en ralentissant, et s eteint', () => {
    const premier = (age: number) => anneaux(age)[0]!;
    expect(premier(0.4).rayon).toBeGreaterThan(premier(0.1).rayon);
    expect(premier(0.5).rayon - premier(0.1).rayon).toBeGreaterThan(
      premier(1.5).rayon - premier(1.1).rayon,
    );
    expect(premier(0.2).force).toBeGreaterThan(premier(0.9).force);
    expect(premier(VIE - 0.01).force).toBeLessThan(0.01);
  });

  it('un rond plus faible le suit, parti apres lui', () => {
    expect(anneaux(0.05)).toHaveLength(1);
    const [a, b] = anneaux(0.9);
    expect(a!.rayon).toBeGreaterThan(b!.rayon);
    expect(a!.force).toBeGreaterThan(2 * b!.force);
  });

  it('loin, pres du bord, un rond est plus petit que devant', () => {
    const large = (y: number) =>
      dessiner([{ x: 360, y, age: 1 }]).appels.find((a) => a.f === 'ellipse')!.args[2]!;
    expect(large(170)).toBeLessThan(0.6 * large(400));
    expect(large(280)).toBeGreaterThan(large(170));
    expect(large(280)).toBeLessThan(large(400));
  });

  it('ses ronds sont a plat, autour du doigt, dans la couleur du membre', () => {
    const { appels, x } = dessiner([{ x: 120, y: 300, age: 0.6 }]);
    const ellipses = appels.filter((a) => a.f === 'ellipse');
    expect(ellipses).toHaveLength(12);
    for (const { args } of ellipses) {
      expect(args.slice(0, 2)).toEqual([120, 300]);
      expect(args[2]! / args[3]!).toBeCloseTo(PLAT, 6);
      expect(args[2]).toBeLessThan(0.3 * 720);
    }
    expect(x.strokeStyle).toBe('bleu');
  });

  it('une lumiere : large et pale, puis fine et vive', () => {
    const alphas = dessiner([{ x: 120, y: 300, age: 0.6 }]).traits.map((t) => t.alpha);
    expect(alphas.slice(0, 6)).toEqual([...alphas.slice(0, 6)].sort((a, b) => a - b));
    expect(alphas[0]).toBeLessThan(0.1 * alphas[5]! + 0.02);
  });

  it('au-dessus du bord rien ne reste, et aucun rond n y est coupe net', () => {
    const { appels, degrade, x } = dessiner([{ x: 360, y: 200, age: 1 }]);
    const masque = appels.filter((a) => a.f === 'fillRect');
    expect(masque).toHaveLength(1);
    expect(masque[0]!.mode).toBe('destination-in');
    expect(masque[0]!.alpha).toBe(1);
    expect(masque[0]!.args).toEqual([0, 0, 720, 405]);
    expect(appels.indexOf(masque[0]!)).toBeGreaterThan(
      appels.findLastIndex((a) => a.f === 'stroke'),
    );
    const fondu = appels.find((a) => a.f === 'createLinearGradient')!.args;
    expect(fondu[1]).toBeCloseTo(0.4 * 405, 6);
    expect(fondu[3]).toBeCloseTo(405, 6);
    expect(degrade.map(([, c]) => c)).toEqual([
      'rgb(0 0 0 / 0)',
      'rgb(0 0 0 / 1)',
      'rgb(0 0 0 / 1)',
      'rgb(0 0 0 / 1)',
    ]);
    expect(degrade[1]![0] * 0.6).toBeCloseTo(0.14, 6);
    // Where the water ends before the image, its light goes there too.
    const fin = dessiner([{ x: 360, y: 250, age: 1 }], { haut: 0.5, bas: 0.82 }).degrade;
    expect(fin.map(([, c]) => c).at(-1)).toBe('rgb(0 0 0 / 0)');
    expect(fin.map(([part]) => part)).toEqual([...fin.map(([part]) => part)].sort((a, b) => a - b));
    expect(x.globalCompositeOperation).toBe('source-over');
  });

  it('une image coute douze traits par toucher au plus', () => {
    const ronds = [0.2, 0.5, 0.9, 1.3].map((age, i) => ({ x: 120 + 150 * i, y: 320, age }));
    const { traits, x } = dessiner(ronds);
    expect(traits.length).toBeGreaterThan(36);
    expect(traits.length).toBeLessThanOrEqual(48);
    expect(x.globalAlpha).toBe(1);
  });
});
