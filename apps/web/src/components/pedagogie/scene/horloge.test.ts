import { describe, expect, it, vi } from 'vitest';

import { aise, creerHorloge, doux, droit } from './horloge';

describe('l horloge d une scene', () => {
  it('joue de 0 a 1 sur la duree, une fois, puis dit sa fin', () => {
    const h = creerHorloge(() => false);
    const vus: number[] = [];
    const fin = vi.fn();
    h.vit(100, (x) => vus.push(x), { ease: droit, retard: 50, fin });
    h.avance(40);
    expect(vus).toEqual([]);
    h.avance(100);
    expect(vus).toEqual([0.5]);
    h.avance(500);
    h.avance(600);
    expect(vus).toEqual([0.5, 1]);
    expect(fin.mock.calls.length).toBe(1);
    expect(h.repos()).toBe(true);
  });

  it('une seconde vie sous la meme cle prend la place de la premiere', () => {
    const h = creerHorloge(() => false);
    const vus: string[] = [];
    h.vit(100, () => vus.push('a'), { cle: 'camera' });
    h.vit(100, () => vus.push('b'), { cle: 'camera' });
    h.avance(200);
    expect(vus).toEqual(['b']);
  });

  it('une vie retiree par une autre, dans le meme instant, ne joue pas', () => {
    const h = creerHorloge(() => false);
    const vus: string[] = [];
    h.vit(1, () => h.vit(100, () => vus.push('neuve'), { cle: 'x' }));
    h.vit(1, () => vus.push('ancienne'), { cle: 'x' });
    h.avance(10);
    expect(vus).toEqual([]);
  });

  it('mouvement reduit : tout est a sa fin a l image suivante, le temps de lire reste entier', () => {
    const h = creerHorloge(() => true);
    const vus: number[] = [];
    const lu = vi.fn();
    h.vit(2000, (x) => vus.push(x), { retard: 900 });
    h.attends(1500, lu, 'lire');
    h.avance(16);
    expect(vus).toEqual([1]);
    expect(lu.mock.calls.length).toBe(0);
    h.avance(1500);
    expect(lu.mock.calls.length).toBe(1);
  });

  it('chaque allure part de 0 et finit a 1', () => {
    for (const f of [doux, aise, droit]) expect([f(0), f(1)]).toEqual([0, 1]);
  });
});
