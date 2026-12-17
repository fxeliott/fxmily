// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The adapter of lightweight-charts, the library replaced by a fake that records what it is
 * asked. What is judged: the logo off (its notice lives under the chart), no grid, no price, no date, no line under the hand ; what
 * is painted: the candles in the market's two tokens, the plan in his blue (its zone a band that melts, three levels, four words,
 * the point of his entry), the twenty futures in ink ; the chart removed once, its movements stopped, and nothing drawn after the
 * end. Fictive candles only.
 */
const { creer, series, retire, attaches, echec, vue, main } = vi.hoisted(() => ({
  creer: vi.fn(),
  series: [] as {
    type: string;
    options: Record<string, unknown>;
    setData: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  }[],
  retire: vi.fn(),
  attaches: [] as {
    paneViews: () => readonly {
      zOrder: () => string;
      renderer: () => { draw: (c: unknown) => void } | null;
    }[];
  }[],
  /** What the chart tells when the hand moves over it. */
  main: { dire: (() => {}) as (m: { point?: { x: number; y: number } }) => void },
  /** Set by a test: the next series cannot be created. */
  echec: { oui: false },
  /** The visible range asked of the time scale. */
  vue: vi.fn(),
}));
vi.mock('lightweight-charts', () => ({
  CandlestickSeries: 'bougies',
  ColorType: { Solid: 'solid' },
  CrosshairMode: { MagnetOHLC: 3 },
  createChart: (el: unknown, options: unknown) => {
    creer(el, options);
    // One step of time is 10 px, the price 1.1 is at the top and a pip is a pixel.
    const chart = {
      addSeries: (type: string, options: Record<string, unknown>) => {
        if (echec.oui) throw new Error('serie');
        const s = { type, options, setData: vi.fn(), update: vi.fn() };
        series.push(s);
        return {
          ...s,
          attachPrimitive: (p: (typeof attaches)[number] & { attached: (a: unknown) => void }) => {
            attaches.push(p);
            p.attached({
              chart,
              series: { priceToCoordinate: (prix: number) => (1.1 - prix) * 10000 },
              requestUpdate: () => {},
            });
          },
        };
      },
      timeScale: () => ({
        setVisibleLogicalRange: vue,
        timeToCoordinate: (temps: number) => 100 + temps * 10,
      }),
      subscribeCrosshairMove: (f: typeof main.dire) => {
        main.dire = f;
      },
      remove: retire,
    };
    return chart;
  },
}));

import { bougiesDessinees, creerGraphique, planDessine } from './vingt-avenirs-graphique';

const COULEURS = {
  bleu: '#2563eb',
  mot: '#1d4ed8',
  sol: '#ffffff',
  cerne: '#fffffe',
  encre: '#1d1d1f',
  gris: '#5f5f64',
  hausse: '#089981',
  baisse: '#f23645',
  nuit: false,
};
const JETON: Record<string, string> = {
  mot: 'bleu-texte',
  cerne: 'sur-remplir',
  encre: 't1',
  gris: 't2',
};
/** A sheet that keeps everything drawn on it, in order: each call, and each property set (its name after « = »). */
function papier() {
  const faits: { quoi: string; a: unknown[] }[] = [];
  const degrades: [number, string][][] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    set: (_, k: string, v: unknown) => {
      faits.push({ quoi: `=${k}`, a: [v] });
      return true;
    },
    get: (_, k: string) =>
      /^create(Linear|Radial)Gradient$/.test(k)
        ? () => {
            const g: [number, string][] = [];
            degrades.push(g);
            return { arrets: g, addColorStop: (p: number, coul: string) => g.push([p, coul]) };
          }
        : (...a: unknown[]) => {
            faits.push({ quoi: k, a });
          },
  });
  const cible = {
    useMediaCoordinateSpace: (f: (s: unknown) => void) =>
      f({ context: ctx, mediaSize: { width: 400, height: 300 } }),
  };
  const peindre = (p: { paneViews?: () => readonly unknown[] }) => {
    for (const v of p.paneViews!() as ReturnType<(typeof attaches)[number]['paneViews']>)
      v.renderer()!.draw(cible);
  };
  const de = (quoi: string) => faits.filter((f) => f.quoi === quoi);
  return { faits, degrades, peindre, de };
}
/** The chart a drawing is attached to: one step of time is 10 px, a pip is a pixel. */
const ATTACHE = {
  chart: { timeScale: () => ({ timeToCoordinate: (temps: number) => 100 + temps * 10 }) },
  series: { priceToCoordinate: (prix: number) => (1.1 - prix) * 10000 },
  requestUpdate: () => {},
};
const entiers = (f: { a: unknown[] }) => f.a.map((n) => Math.round(Number(n)));

const B = (time: number, close: number) => ({ time, open: close, high: close, low: close, close });
const PLAN = { zone: 1.084, zoneBas: 1.0815, entree: 1.0864, stop: 1.0803, objectif: 1.0948 };
const MOTS = { zone: 'Zone', entree: 'Entrée', stop: 'Stop', objectif: 'Objectif' };
const AVENIR = {
  issue: 'stop' as const,
  points: [
    { time: 2, value: 1.0864 },
    { time: 3, value: 1.0803 },
  ],
};

const GAGNE = {
  issue: 'objectif' as const,
  points: [
    { time: 2, value: 1.0864 },
    { time: 3, value: 1.09 },
    { time: 4, value: 1.0948 },
  ],
};

const nouveau = () => {
  const el = document.createElement('div');
  for (const [nom, v] of Object.entries(COULEURS))
    if (typeof v === 'string') el.style.setProperty(`--fx-${JETON[nom] ?? nom}`, v);
  document.body.append(el);
  return creerGraphique(el, [B(1, 1.08), B(2, 1.0864)], PLAN, MOTS);
};

afterEach(() => {
  creer.mockClear();
  retire.mockClear();
  series.length = 0;
  attaches.length = 0;
  echec.oui = false;
  vue.mockClear();
  vi.unstubAllGlobals();
});

describe('l adaptateur de lightweight-charts', () => {
  /** Is movement allowed: never, unless the test says so. */
  const mouvement = (permis: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: permis }));
  beforeEach(() => {
    mouvement(false);
  });

  it('le logo coupe, aucun quadrillage, aucune echelle, aucune date, aucun trait sous la main ; le plan, la lumiere, les avenirs, puis les bougies', () => {
    nouveau();
    const options = creer.mock.calls[0]![1] as {
      layout: { attributionLogo: boolean };
      grid: Record<string, { visible: boolean }>;
      rightPriceScale: { visible: boolean };
      timeScale: { visible: boolean };
      crosshair: Record<'vertLine' | 'horzLine', { visible: boolean; labelVisible: boolean }>;
    };
    expect(options.layout.attributionLogo).toBe(false);
    expect(Object.values(options.grid).map((g) => g.visible)).toEqual([false, false]);
    expect([options.rightPriceScale.visible, options.timeScale.visible]).toEqual([false, false]);
    for (const l of [options.crosshair.vertLine, options.crosshair.horzLine])
      expect([l.visible, l.labelVisible]).toEqual([false, false]);
    expect(series.map((s) => s.type)).toEqual(['bougies']);
    expect(attaches.map((p) => p.paneViews().map((v) => v.zOrder()))).toEqual([
      ['bottom', 'top'],
      ['bottom'],
      ['normal'],
      ['normal'],
    ]);
  });

  it('les bougies peintes aux deux jetons du marche, coins doux, meche ronde ; celles de la bibliotheque ne se voient pas', () => {
    nouveau();
    const o = series[0]!.options;
    for (const k of ['upColor', 'downColor', 'wickUpColor', 'wickDownColor'])
      expect(o[k]).toBe('transparent');
    const { peindre, de, degrades } = papier();
    peindre(attaches[3]!);
    // The two candles of the past: both stand, none has a flat or square body.
    const corps = de('roundRect');
    expect(corps).toHaveLength(2);
    for (const f of corps) {
      const [, , l, h, r] = f.a.map(Number) as [number, number, number, number, number];
      expect(h).toBeGreaterThan(1);
      expect(r).toBeCloseTo(Math.min(4, l / 3, h / 2), 5);
    }
    expect(de('=lineCap').at(-1)!.a).toEqual(['round']);
    const baisse = papier();
    const dessin = bougiesDessinees(
      () => ({
        bougies: [
          { time: 1, open: 1.08, close: 1.09, high: 1.092, low: 1.079 },
          { time: 2, open: 1.09, close: 1.085, high: 1.091, low: 1.084 },
        ],
        formee: 1,
        rejouees: 1,
      }),
      2,
      COULEURS,
    );
    dessin.attached(ATTACHE as never);
    baisse.peindre(dessin);
    expect(baisse.de('=strokeStyle').map((f) => f.a[0])).toEqual(['#089981', '#f23645']);
    expect(baisse.degrades.map((g) => g.at(-1)![1])).toEqual(['#089981', '#f23645']);
    expect(degrades.every((g) => g.at(-1)![1] === '#089981')).toBe(true);
  });

  it('le plan en bleu sur toute la largeur : la zone en bande qui s efface de tous cotes, trois niveaux, quatre mots, son entree un rond ; aucun prix, aucune ligne sans nom', () => {
    const { peindre, de, degrades } = papier();
    const p = planDessine(PLAN, MOTS, 2, COULEURS, 'Inter');
    const chart = { timeScale: () => ({ timeToCoordinate: () => 240 }) };
    const prix = (v: number) => (1.1 - v) * 10000;
    p.attached!({ chart, series: { priceToCoordinate: prix } } as never);
    expect(p.paneViews!().map((v) => v.zOrder!())).toEqual(['bottom', 'top']);
    peindre(p as never);
    // The zone: one band, from its top (160) to its bottom (185), the whole width, and the two edges that melt.
    expect(de('fillRect').map(entiers)).toEqual([
      [0, 152, 400, 41],
      [0, 151, 400, 18],
      [0, 176, 400, 18],
    ]);
    const [bande, dessus, dessous, ...lignes] = degrades;
    for (const bord of [dessus!, dessous!]) {
      expect(bord[0]).toEqual([0, '#ffffff']);
      expect(bord.at(-1)![1]).toContain('0.5%, transparent');
    }
    expect([bande![0]![1], bande!.at(-1)![1]].every((x) => x.includes('0.5%, transparent'))).toBe(
      true,
    );
    // Three levels, each with its word: no line without a name, and each melts at its two ends.
    expect(de('lineTo').map(entiers)).toEqual([
      [400, 52],
      [400, 136],
      [400, 197],
    ]);
    expect(lignes).toHaveLength(3);
    for (const l of lignes) {
      expect(l[0]![1]).toContain('0.5%, transparent');
      expect(l.at(-1)![1]).toContain('0.5%, transparent');
      expect(l.map(([, coul]) => coul)).toContain('#2563eb');
    }
    const mots = de('fillText');
    expect(mots.map((f) => f.a[0])).toEqual(['Objectif', 'Entrée', 'Stop', 'Zone']);
    expect(mots.every((f) => Number(f.a[1]) < 400)).toBe(true);
    const hauteur = (m: string) => Number(mots.find((f) => f.a[0] === m)!.a[2]);
    expect([hauteur('Objectif') < 52, hauteur('Entrée') < 136, hauteur('Stop') > 209]).toEqual([
      true,
      true,
      true,
    ]);
    expect(hauteur('Zone') > 170 && hauteur('Zone') < 185).toBe(true);
    // His blue, and nothing that fades through black.
    const couleurs = [bande!, ...lignes].flat().map(([, coul]) => coul);
    expect(couleurs.filter((coul) => !coul.includes('#2563eb'))).toEqual([]);
    expect(degrades.flat().filter(([, coul]) => / 0%/.test(coul))).toEqual([]);
    // The point of his entry, at the decision.
    expect(de('arc').map((f) => entiers(f).slice(0, 2))).toEqual([[240, 136]]);
    expect(de('save').length).toBe(de('restore').length);
  });

  it('le stop et l objectif sont dans la vue des le depart ; detache, le plan ne dessine plus son point', () => {
    const p = planDessine(PLAN, MOTS, 2, COULEURS, 'Inter');
    expect(p.autoscaleInfo!(0 as never, 1 as never)).toEqual({
      priceRange: { minValue: PLAN.stop, maxValue: PLAN.objectif },
    });
    const arcs: unknown[] = [];
    const rien = () => {};
    const ctx = {
      save: rien,
      restore: rien,
      beginPath: rien,
      arc: () => arcs.push(1),
      fill: rien,
      stroke: rien,
    };
    const cible = {
      useMediaCoordinateSpace: (f: (s: unknown) => void) =>
        f({ context: ctx, mediaSize: { width: 400, height: 300 } }),
    };
    const dessus = p.paneViews!()[1]!;
    const dessiner = () => dessus.renderer()!.draw(cible as never);
    dessiner();
    expect(arcs).toHaveLength(0);
    const chart = { timeScale: () => ({ timeToCoordinate: () => 10 }) };
    p.attached!({ chart, series: { priceToCoordinate: () => 5 } } as never);
    dessiner();
    expect(arcs).toHaveLength(1);
    p.detached!();
    dessiner();
    expect(arcs).toHaveLength(1);
  });

  it('l axe du temps parle francais, quelle que soit la langue du navigateur (GRAPHIQUE-2)', () => {
    nouveau();
    const options = creer.mock.calls[0]![1] as { localization?: { locale?: string } };
    expect(options.localization?.locale).toBe('fr-FR');
  });

  it('aucun prix n est ecrit : l echelle est cachee, chaque serie se tait (GRAPHIQUE-2)', () => {
    nouveau().tracer([AVENIR], true);
    expect(series).toHaveLength(1);
    for (const s of series) {
      const format = s.options['priceFormat'] as { type: string; formatter: (p: number) => string };
      expect(format.type).toBe('custom');
      expect(format.formatter(1.0948)).toBe('');
    }
  });

  it('les vingt avenirs en encre, jamais en bleu ni aux couleurs du marche : chacun part de l entree et finit par un point sur le niveau qu il touche', () => {
    nouveau().tracer([AVENIR, GAGNE, AVENIR], true);
    const { peindre, de, degrades } = papier();
    peindre(attaches[2]!);
    // The entry is at 120 (its time) and 136 (its price) ; each line is drawn twice, its light then itself.
    expect(de('moveTo').map(entiers)).toEqual(Array.from({ length: 6 }, () => [120, 136]));
    const points = de('arc').map(entiers);
    expect(points.map(([, y]) => y)).toEqual([197, 52, 197]);
    // Two futures that stop at the same place are still two points.
    expect(Math.abs(points[0]![0]! - points[2]![0]!)).toBeGreaterThanOrEqual(2 * 2 + 1);
    expect(de('=globalAlpha').map((f) => Number(f.a[0]))).toEqual([1, 1, 1, 1]);
    const couleurs = [
      ...degrades.flat().map(([, coul]) => coul),
      ...de('=fillStyle').map((f) => String(f.a[0])),
    ];
    expect(couleurs.length).toBeGreaterThan(4);
    expect(couleurs.filter((coul) => !/#5f5f64|#1d1d1f/.test(coul))).toEqual([]);
  });

  it('les avenirs viennent d une seule lumiere qui s eloigne de l entree ; d un coup sous mouvement reduit', () => {
    const images: ((temps: number) => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: (temps: number) => void) => images.push(f));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const g = nouveau();
    const vus = () => {
      const { peindre, de } = papier();
      peindre(attaches[2]!);
      return de('=globalAlpha')
        .slice(0, -1)
        .map((f) => Number(f.a[0]));
    };
    expect(vus()).toEqual([]);
    g.tracer([AVENIR, GAGNE], false);
    const jouer = (temps: number) => images.splice(0).forEach((f) => f(temps));
    jouer(0);
    expect(vus().every((a) => a === 0)).toBe(true);
    jouer(20);
    const milieu = vus();
    jouer(5000);
    jouer(5001);
    expect(vus()).toEqual([1, 1]);
    expect(milieu.some((a) => a < 1)).toBe(true);
    expect(images).toHaveLength(0);
  });

  it('une bougie rejouee part de son ouverture et va a sa fermeture ; d un coup sous mouvement reduit, elle recule devant les avenirs', () => {
    const b = { time: 3, open: 1.0864, close: 1.0824, high: 1.0874, low: 1.0814 };
    const corps = (formee: number) => {
      const p = papier();
      const dessin = bougiesDessinees(
        () => ({ bougies: [B(1, 1.08), B(2, 1.0864), b], formee, rejouees: 0.5 }),
        2,
        COULEURS,
      );
      dessin.attached(ATTACHE as never);
      p.peindre(dessin);
      expect(p.de('=globalAlpha').map((f) => Number(f.a[0]))).toEqual([1, 1, 0.5, 1]);
      const [, y, , h] = entiers(p.de('roundRect').at(-1)!);
      return [y, y! + h!];
    };
    expect(corps(0)).toEqual([136, 138]);
    expect(corps(0.5)).toEqual([136, 156]);
    expect(corps(1)).toEqual([136, 176]);
    const g = nouveau();
    g.ajouter(b);
    expect(series[0]!.update).toHaveBeenCalledTimes(1);
    const p = papier();
    p.peindre(attaches[3]!);
    expect(entiers(p.de('roundRect').at(-1)!)[3]).toBe(40);
    // The twenty are there: it steps back, the past does not.
    g.tracer([AVENIR], true);
    const apres = papier();
    apres.peindre(attaches[3]!);
    const alphas = apres.de('=globalAlpha').map((f) => Number(f.a[0]));
    expect([alphas[0], alphas[1], alphas[3]]).toEqual([1, 1, 1]);
    expect(alphas[2]).toBeLessThan(0.5);
    expect(alphas[2]).toBeGreaterThan(0.2);
  });

  it('la lumiere suit la main : rien au repos, un halo et un faisceau sous elle, puis plus rien', () => {
    nouveau();
    const vu = () => {
      const p = papier();
      p.peindre(attaches[1]!);
      return p;
    };
    expect(vu().de('fill')).toHaveLength(0);
    main.dire({ point: { x: 90, y: 60 } });
    const la = vu();
    expect(entiers(la.de('arc')[0]!).slice(0, 3)).toEqual([90, 60, 90]);
    expect(la.de('fillRect').map(entiers)).toEqual([[89, 0, 2, 300]]);
    expect(la.degrades.flat().every(([, coul]) => coul.includes('#2563eb'))).toBe(true);
    main.dire({});
    expect(vu().faits.filter((f) => f.quoi === 'fill' || f.quoi === 'fillRect')).toEqual([]);
  });

  it('detruit : supprime une fois, arrete les mouvements en cours, et ne dessine plus rien ensuite', () => {
    const images: number[] = [];
    const arretees: number[] = [];
    vi.stubGlobal('requestAnimationFrame', () => images.push(1));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => arretees.push(id));
    const g = nouveau();
    g.tracer([AVENIR, AVENIR, AVENIR], false);
    const lancees = images.length;
    expect(lancees).toBeGreaterThan(0);
    arretees.length = 0;
    g.detruire();
    g.detruire();
    // Every movement under way is stopped, not only kept from drawing.
    expect(arretees.length).toBe(lancees);
    g.ajouter(B(3, 1.085));
    g.tracer([AVENIR], true);
    expect(retire).toHaveBeenCalledTimes(1);
    expect(series).toHaveLength(1);
    expect(images).toHaveLength(lancees);
    expect(series[0]!.update).not.toHaveBeenCalled();
  });

  it('la vue garde huit places a droite des le depart et jusqu au bout, la place des mots du plan', () => {
    const g = nouveau();
    expect(vue).toHaveBeenLastCalledWith({ from: -1, to: 10 });
    for (let k = 0; k < 8; k += 1) g.ajouter(B(3 + k, 1.085));
    expect(vue).toHaveBeenLastCalledWith({ from: -1, to: 18 });
    // With the twenty futures the past keeps more than a third of the plate.
    g.tracer([AVENIR], true);
    const [{ to }] = vue.mock.calls.at(-1)! as [{ to: number }];
    expect(3 / (to + 1)).toBeGreaterThan(0.2);
    expect(to).toBeLessThanOrEqual(12);
  });

  it('un graphique a moitie cree est supprime, et l erreur remonte a l ecran', () => {
    echec.oui = true;
    expect(() => nouveau()).toThrow('serie');
    expect(retire).toHaveBeenCalledTimes(1);
  });
});
