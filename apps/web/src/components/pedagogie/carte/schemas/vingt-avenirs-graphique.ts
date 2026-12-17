import {
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  type IPrimitivePaneRenderer,
  type ISeriesPrimitive,
  type SeriesAttachedParameter,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';

import { adoucir, ecarter, horizon, souple } from '@/lib/pedagogie/gravure/f-carte7-avenirs';
import type { Avenir, Bougie } from '@/lib/pedagogie/vingt-avenirs';

/**
 * The one file that touches lightweight-charts 5.2.1 (its dependency fancy-canvas 2.1.0 comes
 * with it), so the screen's tests replace it and its own test replaces the library. Created once, destroyed at unmount ; nothing is
 * drawn after `detruire` (a read that comes back late). `attributionLogo: false`: the licence's notice and its link to TradingView
 * sit under the chart instead (vingt-avenirs.tsx, README « License » of v5.2.1). The library holds the candles, their scales and
 * the hand ; what is seen is painted here on its canvas, in the language of the other drawings (« Lumière »): the candles solid,
 * soft corners, a round wick, a little of their own light, in the market's two colours ; the plan in his blue
 * (`planDessine`) ; the twenty futures soft lines of ink that leave his entry and each end in a point on the level they touch ; a
 * light that follows the hand. The colours are read once, at creation, from the formation's tokens. No grid, no axis of prices nor
 * of time (the prices and the dates are built for the exercise, the lesson uses none): the drawing takes the whole plate.
 * ponytail: colours read once ; after a switch of theme the chart keeps the theme it was drawn in until the card is reopened.
 */
export type Plan = {
  readonly zone: number;
  readonly zoneBas: number;
  readonly entree: number;
  readonly stop: number;
  readonly objectif: number;
};
/** The words of the plan's lines ; the bottom of the zone has none (the prototype's rule). */
export type MotsDuPlan = Readonly<Record<'zone' | 'entree' | 'stop' | 'objectif', string>>;

export interface Graphique {
  /**
   * One more candle of the shown future. The view keeps 8 empty slots on the right from the start (a fixed margin, never the
   * future's length) and widens with the candles once they pass it.
   */
  ajouter(b: Bougie): void;
  /** The twenty futures from the entry, as one light that goes away from it ; whole at once under reduced motion. */
  tracer(avenirs: readonly Avenir[], dUnCoup: boolean): void;
  detruire(): void;
}

const t = (s: number) => s as UTCTimestamp;

/** No price is written on this chart, the lesson uses none (the candles are built for the exercise). */
const SANS_PRIX = { type: 'custom', minMove: 0.0001, formatter: () => '' } as const;

/** The room of a word of the plan at the right edge, in px: no candle and no future goes there. */
const PLACE_DU_MOT = 76;

/** The room kept inside the levels, right of the futures: the two words that stand between them. */
const PLACE_DES_AVENIRS = 64;
/** How far each edge of the zone melts, inside and outside, in px. */
const BORD_DOUX = 8;
/** The last pixels of a level melt: no line ends against the edge of the plate. */
const FONDU = 24;

export interface Couleurs {
  readonly bleu: string;
  readonly mot: string;
  readonly sol: string;
  readonly cerne: string;
  readonly encre: string;
  readonly gris: string;
  readonly hausse: string;
  readonly baisse: string;
  /** The dark theme: a light shows less on a light ground. */
  readonly nuit: boolean;
}
/** Never a bare « transparent »: a canvas would fade through black, a grey stain on a light ground. */
const ETEINT = 0.5;
const teinte = (couleur: string, part: number) =>
  `color-mix(in srgb, ${couleur} ${part}%, transparent)`;

/** A drawing made on the chart's canvas, under, among or over what the library draws. */
const vue = (
  zOrder: 'bottom' | 'normal' | 'top',
  dessiner: (ctx: CanvasRenderingContext2D, largeur: number, hauteur: number) => void,
) => ({
  zOrder: () => zOrder,
  renderer: (): IPrimitivePaneRenderer => ({
    draw: (cible) =>
      cible.useMediaCoordinateSpace(({ context, mediaSize }) => {
        context.save();
        dessiner(context, mediaSize.width, mediaSize.height);
        context.restore();
      }),
  }),
});

/** What a drawing reads of the chart it is attached to: the place of a price and of a time, and a way to be drawn again. */
function attache() {
  let a: SeriesAttachedParameter<Time> | null = null;
  return {
    x: (temps: number): number | null => a?.chart.timeScale().timeToCoordinate(t(temps)) ?? null,
    y: (prix: number): number => a?.series.priceToCoordinate(prix) ?? -1000,
    redessiner: () => a?.requestUpdate(),
    crochets: {
      attached: (p: SeriesAttachedParameter<Time>) => {
        a = p;
      },
      detached: () => {
        a = null;
      },
    },
  };
}

/**
 * The plan, written before: under the candles, its zone and its three levels with their words at the right edge, the
 * objective and the entry above their line, the stop under its own ; over them, the point of his entry. It also keeps
 * the stop and the objective in view from the start, so nothing jumps when the futures reach them.
 */
export function planDessine(
  plan: Plan,
  mots: MotsDuPlan,
  decision: number,
  couleurs: Couleurs,
  police: string,
): ISeriesPrimitive<Time> {
  const { x, y, crochets } = attache();
  const { bleu, mot, sol, cerne, nuit } = couleurs;
  const niveaux = [
    { prix: plan.objectif, nom: mots.objectif, dy: -9, trait: 1.75 },
    { prix: plan.entree, nom: mots.entree, dy: -9, trait: 2.5 },
    { prix: plan.stop, nom: mots.stop, dy: 20, trait: 1.75 },
  ];
  const fond = (ctx: CanvasRenderingContext2D, largeur: number) => {
    const haut = y(plan.zone);
    const bas = y(plan.zoneBas);
    const feuille = ctx.createLinearGradient(0, 0, largeur, 0);
    feuille.addColorStop(0, teinte(bleu, ETEINT));
    feuille.addColorStop(Math.min(0.2, 40 / largeur), teinte(bleu, nuit ? 40 : 28));
    feuille.addColorStop(0.45, teinte(bleu, nuit ? 28 : 20));
    feuille.addColorStop(Math.max(0.5, 1 - PLACE_DU_MOT / largeur), teinte(bleu, 6));
    feuille.addColorStop(1, teinte(bleu, ETEINT));
    ctx.fillStyle = feuille;
    ctx.fillRect(0, haut - BORD_DOUX, largeur, bas - haut + 2 * BORD_DOUX);
    // Its two edges melt into the ground, which nothing else covers yet: a band of light, never a rectangle.
    for (const [bord, sens] of [
      [haut, 1],
      [bas, -1],
    ] as const) {
      const fonte = ctx.createLinearGradient(
        0,
        bord - sens * BORD_DOUX,
        0,
        bord + sens * BORD_DOUX,
      );
      fonte.addColorStop(0, sol);
      fonte.addColorStop(0.5, teinte(sol, 45));
      fonte.addColorStop(1, teinte(sol, ETEINT));
      ctx.fillStyle = fonte;
      ctx.fillRect(0, bord - BORD_DOUX - 1, largeur, 2 * BORD_DOUX + 2);
    }
    ctx.lineCap = 'round';
    for (const n of niveaux) {
      const ligne = ctx.createLinearGradient(0, 0, largeur, 0);
      ligne.addColorStop(0, teinte(bleu, ETEINT));
      ligne.addColorStop(0.5, teinte(bleu, 55));
      ligne.addColorStop(Math.max(0.5, 1 - (2 * FONDU) / largeur), bleu);
      ligne.addColorStop(1, teinte(bleu, ETEINT));
      ctx.strokeStyle = ligne;
      ctx.lineWidth = n.trait;
      ctx.beginPath();
      ctx.moveTo(0, y(n.prix));
      ctx.lineTo(largeur, y(n.prix));
      ctx.stroke();
    }
    ctx.font = `600 15px ${police}`;
    ctx.textAlign = 'right';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = sol;
    ctx.fillStyle = mot;
    const ecrits = [
      ...niveaux.map((n) => [n.nom, y(n.prix) + n.dy] as const),
      [mots.zone, (haut + bas) / 2 + 5] as const,
    ];
    for (const [nom, hauteur] of ecrits) {
      ctx.strokeText(nom, largeur - 8, hauteur);
      ctx.fillText(nom, largeur - 8, hauteur);
    }
  };
  const dessus = (ctx: CanvasRenderingContext2D) => {
    const xEntree = x(decision);
    if (xEntree === null) return;
    ctx.beginPath();
    ctx.arc(xEntree, y(plan.entree), 6.5, 0, 2 * Math.PI);
    ctx.fillStyle = bleu;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = cerne;
    ctx.stroke();
  };
  const vues = [vue('bottom', fond), vue('top', dessus)];
  return {
    ...crochets,
    paneViews: () => vues,
    autoscaleInfo: () => ({ priceRange: { minValue: plan.stop, maxValue: plan.objectif } }),
  };
}

/** The candles shown, and how much of the last one is formed (from 0, its opening, to 1, the candle as it closed). */
export interface Montrees {
  readonly bougies: readonly Bougie[];
  readonly formee: number;
  /** The candles of the future he replayed, from 0 to 1: they step back once the twenty are there, the past never does. */
  readonly rejouees: number;
}

/** A candle on its way: it leaves its opening, and its two ends come with it. */
function enRoute(b: Bougie, part: number): Bougie {
  const de = (v: number, depuis: number) => depuis + (v - depuis) * part;
  return { ...b, close: de(b.close, b.open), high: de(b.high, b.open), low: de(b.low, b.open) };
}

/** The candles: solid, soft corners, a round wick, lit from above, each with a little of its own light. */
export function bougiesDessinees(montrees: () => Montrees, decision: number, couleurs: Couleurs) {
  const { x, y, crochets, redessiner } = attache();
  const { hausse, baisse, cerne, nuit } = couleurs;
  const dessiner = (ctx: CanvasRenderingContext2D) => {
    const { bougies, formee, rejouees } = montrees();
    const places = bougies.map((b) => x(b.time));
    const pas = (places[1] ?? 0) - (places[0] ?? 0);
    const large = Math.max(1.5, Math.min(14, pas * 0.64));
    const densite = globalThis.devicePixelRatio || 1;
    ctx.lineCap = 'round';
    bougies.forEach((entiere, i) => {
      const cx = places[i];
      if (cx === null || cx === undefined) return;
      const b = i === bougies.length - 1 ? enRoute(entiere, formee) : entiere;
      const couleur = entiere.close >= entiere.open ? hausse : baisse;
      ctx.globalAlpha = entiere.time > decision ? rejouees : 1;
      const haut = y(Math.max(b.open, b.close));
      const bas = Math.max(haut + 2, y(Math.min(b.open, b.close)));
      ctx.strokeStyle = couleur;
      ctx.lineWidth = Math.min(1.75, large * 0.45);
      ctx.beginPath();
      ctx.moveTo(cx, y(b.high));
      ctx.lineTo(cx, y(b.low));
      ctx.stroke();
      const jour = ctx.createLinearGradient(0, haut, 0, bas);
      jour.addColorStop(0, `color-mix(in srgb, ${couleur} 76%, ${cerne})`);
      jour.addColorStop(1, couleur);
      ctx.fillStyle = jour;
      ctx.shadowColor = teinte(couleur, nuit ? 50 : 32);
      ctx.shadowBlur = (nuit ? 9 : 6) * densite * Math.min(1, large / 10);
      ctx.shadowOffsetY = (nuit ? 0 : 2) * densite;
      ctx.beginPath();
      ctx.roundRect(
        cx - large / 2,
        haut,
        large,
        bas - haut,
        Math.min(4, large / 3, (bas - haut) / 2),
      );
      ctx.fill();
      ctx.shadowColor = 'transparent';
    });
    ctx.globalAlpha = 1;
  };
  const vues = [vue('normal', dessiner)];
  return { ...crochets, redessiner, paneViews: () => vues };
}

/** The twenty futures, and how far their light went away from the entry (0 to 1). */
export interface Eventail {
  readonly avenirs: readonly Avenir[];
  readonly front: number;
}

/** The twenty futures: soft lines of ink from his entry, the light going away from it, a point where each one ends. */
export function avenirsDessines(
  eventail: () => Eventail,
  passe: readonly Bougie[],
  couleurs: Couleurs,
) {
  const { x, y, crochets, redessiner } = attache();
  const dessiner = (ctx: CanvasRenderingContext2D, largeur: number) => {
    const { avenirs, front } = eventail();
    const depart = x(passe.at(-1)?.time ?? 0);
    const avant = x(passe.at(-2)?.time ?? 0);
    if (!avenirs.length || depart === null || avant === null || front <= 0) return;
    const place = Math.max(24, largeur - PLACE_DES_AVENIRS - depart);
    const loin = horizon(
      depart - avant,
      place,
      Math.max(...avenirs.map((a) => a.points.length - 1)),
    );
    const etroit = largeur < 560;
    const lignes = avenirs.map((a) =>
      a.points.map((p, k) => [loin(k), y(p.value)] as [number, number]),
    );
    // Where each one ends, level by level: two points never touch.
    const fins = lignes.map((l) => l.at(-1)![0]);
    for (const issue of ['objectif', 'stop'] as const) {
      const rangs = avenirs.flatMap((a, i) => (a.issue === issue ? [i] : []));
      ecarter(
        rangs.map((i) => fins[i]!),
        etroit ? 5.5 : 10,
        place,
      ).forEach((x, k) => (fins[rangs[k]!] = x));
    }
    const bord = depart + place * front * 1.25;
    const voile = (part: number) => {
      const g = ctx.createLinearGradient(depart, 0, depart + place, 0);
      const vu = (bord - depart) / place;
      // Light where they all leave together, firmer where each one ends ; nothing past the front.
      for (const [ou, force] of [
        [0, 0.42],
        [0.35, 0.75],
        [1, 1],
      ] as const)
        if (ou < vu - 0.2) g.addColorStop(ou, teinte(couleurs.gris, part * force));
      if (vu < 1.2) {
        if (vu > 0.2) g.addColorStop(vu - 0.2, teinte(couleurs.gris, part * 0.8));
        g.addColorStop(Math.min(1, vu), teinte(couleurs.gris, ETEINT));
      }
      return g;
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Each line is drawn twice: its light, wide, then itself.
    for (const [epais, part] of [
      [etroit ? 7 : 12, 5],
      [etroit ? 1 : 1.25, 56],
    ] as const) {
      ctx.lineWidth = epais;
      ctx.strokeStyle = voile(part);
      lignes.forEach((l, i) => {
        const tire = fins[i]! / l.at(-1)![0];
        const ligne = adoucir(
          l.map(([lx, ly]) => [depart + lx * tire, ly] as const),
          etroit ? 10 : 18,
          etroit ? 22 : 48,
        );
        ctx.beginPath();
        ctx.moveTo(ligne[0]![0], ligne[0]![1]);
        for (const piece of souple(ligne)) ctx.bezierCurveTo(...piece);
        ctx.stroke();
      });
    }
    ctx.fillStyle = couleurs.encre;
    lignes.forEach((l, i) => {
      const fx = depart + fins[i]!;
      ctx.globalAlpha = Math.max(0, Math.min(1, (bord - fx) / (place * 0.16)));
      ctx.beginPath();
      ctx.arc(fx, l.at(-1)![1], etroit ? 2 : 3, 0, 2 * Math.PI);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  };
  const vues = [vue('normal', dessiner)];
  return { ...crochets, redessiner, paneViews: () => vues };
}

/** The light of the hand: a soft halo, and a beam that melts at both ends ; nothing at rest. */
export function lumiereDeLaMain(main: () => { x: number; y: number } | null, couleurs: Couleurs) {
  const { crochets, redessiner } = attache();
  const { bleu, nuit } = couleurs;
  const dessiner = (ctx: CanvasRenderingContext2D, largeur: number, hauteur: number) => {
    const m = main();
    if (!m) return;
    const halo = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 90);
    halo.addColorStop(0, teinte(bleu, nuit ? 30 : 14));
    halo.addColorStop(1, teinte(bleu, ETEINT));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 90, 0, 2 * Math.PI);
    ctx.fill();
    const faisceau = ctx.createLinearGradient(0, 0, 0, hauteur);
    faisceau.addColorStop(0, teinte(bleu, ETEINT));
    faisceau.addColorStop(0.3, teinte(bleu, 55));
    faisceau.addColorStop(0.7, teinte(bleu, 55));
    faisceau.addColorStop(1, teinte(bleu, ETEINT));
    ctx.fillStyle = faisceau;
    ctx.fillRect(Math.min(largeur, Math.max(0, m.x)) - 1, 0, 2, hauteur);
  };
  const vues = [vue('bottom', dessiner)];
  return { ...crochets, redessiner, paneViews: () => vues };
}

export function creerGraphique(
  el: HTMLElement,
  passe: readonly Bougie[],
  plan: Plan,
  mots: MotsDuPlan,
): Graphique {
  const style = getComputedStyle(el);
  const jeton = (nom: string) => style.getPropertyValue(nom).trim();
  const couleurs: Couleurs = {
    bleu: jeton('--fx-bleu'),
    mot: jeton('--fx-bleu-texte'),
    sol: jeton('--fx-sol'),
    cerne: jeton('--fx-sur-remplir'),
    encre: jeton('--fx-t1'),
    gris: jeton('--fx-t2'),
    hausse: jeton('--fx-hausse'),
    baisse: jeton('--fx-baisse'),
    nuit: el.closest('.light') === null,
  };
  const immobile = !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;
  const chart = createChart(el, {
    autoSize: true,
    layout: {
      attributionLogo: false,
      background: { type: ColorType.Solid, color: couleurs.sol },
      textColor: jeton('--fx-t2'),
      fontSize: 14,
    },
    // The app speaks French ; left alone, a date would follow the browser's language.
    localization: { locale: 'fr-FR' },
    grid: { vertLines: { visible: false }, horzLines: { visible: false } },
    rightPriceScale: { visible: false, scaleMargins: { top: 0.14, bottom: 0.14 } },
    timeScale: { visible: false, rightOffset: 6 },
    // No line crosses the drawing under the hand: its light does (`lumiereDeLaMain`).
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: { visible: false, labelVisible: false },
      horzLine: { visible: false, labelVisible: false },
    },
    handleScroll: false,
    handleScale: false,
  });
  try {
    // The library's own candles are not painted ; it reads this word itself, it takes no mixed colour.
    const rien = 'transparent';
    const bougies = chart.addSeries(CandlestickSeries, {
      upColor: rien,
      downColor: rien,
      wickUpColor: rien,
      wickDownColor: rien,
      borderVisible: false,
      priceFormat: SANS_PRIX,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    bougies.setData(passe.map((b) => ({ ...b, time: t(b.time) })));
    let montrees: Montrees = { bougies: passe, formee: 1, rejouees: 1 };
    let eventail: Eventail = { avenirs: [], front: 0 };
    let main: { x: number; y: number } | null = null;
    const police = style.fontFamily || 'sans-serif';
    const lumiere = lumiereDeLaMain(() => main, couleurs);
    const futurs = avenirsDessines(() => eventail, passe, couleurs);
    const corps = bougiesDessinees(() => montrees, passe.at(-1)?.time ?? 0, couleurs);
    for (const p of [
      planDessine(plan, mots, passe.at(-1)?.time ?? 0, couleurs, police),
      lumiere,
      futurs,
      corps,
    ])
      bougies.attachPrimitive(p);
    chart.subscribeCrosshairMove(({ point }) => {
      main = point ? { x: point.x, y: point.y } : null;
      lumiere.redessiner();
    });
    let derniere = passe.length;
    let fini = false;
    const images = new Map<string, number>();
    /** One movement of each kind at a time: the next one takes over where it is ; at once under reduced motion. */
    const jouer = (quoi: string, ms: number, dUnCoup: boolean, pas: (part: number) => void) => {
      cancelAnimationFrame(images.get(quoi) ?? 0);
      images.delete(quoi);
      if (dUnCoup) return pas(1);
      let t0 = -1;
      const image = (temps: number) => {
        if (t0 < 0) t0 = temps;
        const part = Math.min(1, (temps - t0) / ms);
        pas(1 - (1 - part) ** 3);
        if (part < 1) images.set(quoi, requestAnimationFrame(image));
        else images.delete(quoi);
      };
      images.set(quoi, requestAnimationFrame(image));
    };
    // The words of the plan keep their room after the last candle shown, whatever its width.
    const marge = (n: number) =>
      Math.max(
        8,
        el.clientWidth > 2 * PLACE_DU_MOT
          ? Math.ceil((PLACE_DU_MOT * (n + 1)) / (el.clientWidth - PLACE_DU_MOT))
          : 0,
      );
    let droite = passe.length + marge(passe.length);
    const voir = (to: number, dUnCoup: boolean, ms = 320) => {
      const avant = droite;
      jouer('vue', ms, dUnCoup, (part) => {
        droite = avant + (to - avant) * part;
        chart.timeScale().setVisibleLogicalRange({ from: -1, to: droite });
      });
    };
    voir(droite, true);
    return {
      ajouter(b) {
        if (fini) return;
        bougies.update({ ...b, time: t(b.time) });
        derniere += 1;
        const toutes = [...montrees.bougies, b];
        montrees = { bougies: toutes, formee: 0, rejouees: 1 };
        jouer('bougie', 320, immobile, (part) => {
          montrees = { bougies: toutes, formee: part, rejouees: 1 };
          corps.redessiner();
        });
        voir(derniere + marge(derniere), immobile);
      },
      tracer(avenirs, dUnCoup) {
        if (fini) return;
        eventail = { avenirs, front: 0 };
        // The past keeps its candles, the futures take the rest of the plate.
        voir(
          Math.max(derniere + 2, passe.length / (el.clientWidth < 560 ? 0.36 : 0.42) - 1),
          dUnCoup,
          800,
        );
        jouer('avenirs', 1600, dUnCoup, (part) => {
          eventail = { avenirs, front: part };
          montrees = { ...montrees, rejouees: 1 - 0.68 * part };
          futurs.redessiner();
        });
      },
      detruire() {
        if (fini) return;
        fini = true;
        images.forEach((id) => cancelAnimationFrame(id));
        chart.remove();
      },
    };
  } catch (e) {
    // A chart half created is removed, never left behind.
    chart.remove();
    throw e;
  }
}
