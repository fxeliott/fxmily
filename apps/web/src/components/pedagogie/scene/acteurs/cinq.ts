import { type DonneesCinq, NOMBRE, type Tableau } from '@/lib/pedagogie/scene-juges/cinq';

import type { FaireActeur, Kit, Passage } from '../kit';

/**
 * One line that carries five lights, one for each question. A light he can answer stays full ; one he blocks on is eclipsed.
 * The same line then moves in five ways, one for each habit. Nothing here is a score: one row is what he believed, the other
 * what he answered, and the row that waits at the end is his next photo. Every word comes from the card.
 */

const borne = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, x: number) => a + (b - a) * x;

/** The light in each theme: its glow, its night, its body. Offset, colour, strength. */
type Arret = readonly [number, string, number?];
const LUEUR: Record<'sombre' | 'clair', readonly Arret[]> = {
  sombre: [[0, '#7db0ff', 0.6], [0.4, '#3b82f6', 0.2], [1, '#3b82f6', 0]], // prettier-ignore
  clair: [[0, '#2563eb', 0.42], [0.42, '#2563eb', 0.13], [1, '#2563eb', 0]], // prettier-ignore
};
const NUIT: Record<'sombre' | 'clair', readonly Arret[]> = {
  sombre: [[0, '#12141b'], [1, '#07080c']], // prettier-ignore
  clair: [[0, '#e9eaf0'], [1, '#d3d5de']], // prettier-ignore
};
const CORPS: Record<'sombre' | 'clair', readonly Arret[]> = {
  sombre: [[0, '#ffffff'], [0.66, '#eaf2ff'], [1, '#9dc0ff']], // prettier-ignore
  clair: [[0, '#6a9bff'], [0.66, '#3672f3'], [1, '#1f55d6']], // prettier-ignore
};
/** The two rows of the last image, one under the other: the title of a row over its circles, its names under them, and the air
    before the title of the next. What is left is shared by the circles: one of his row, and one a little smaller. */
const TITRE = 34;
const NOM = 30;
const TITRE_DEUX = 32;
const PETITE = 0.82;
/** Layers that make the edge of a phase soft, without a filter ; a small light needs fewer. */
const FONDU = 22;

/** A way for the line to move: its height at u (0 to 1), and how much ink is left along it. */
interface Facon {
  readonly y: (u: number) => number;
  readonly encre: readonly (readonly [number, number])[];
  /** A point that falls on it: where, how high, how present. */
  readonly point?: readonly [number, number, number];
  readonly mur?: number;
  readonly pile?: number;
}
const FACONS: readonly ((t: number, calme: boolean) => Facon)[] = [
  // Flat until a point falls on it from outside.
  (t, calme) => {
    const T = 2900;
    const p = calme ? 0.43 : (t % T) / T;
    const u0 = calme ? 0.78 : [0.78, 0.9, 0.66][Math.floor(t / T) % 3]!;
    const a = p < 0.38 ? 0 : Math.min(1, (p - 0.38) / 0.035) * Math.exp(-Math.max(0, p - 0.5) * 13);
    return {
      y: (u) => -1.25 * a * Math.exp(-(((u - u0) * 30) ** 2)),
      encre: [[0, 0.8], [1, 0.8]], // prettier-ignore
      point: [
        u0,
        p < 0.38 ? -2.2 + 0.95 * (p / 0.38) ** 2 : -1.25 * a,
        p < 0.38 ? Math.min(1, p * 9) : a,
      ],
    };
  },
  // A wave goes by, and leaves nothing.
  (t, calme) => {
    const T = 5200;
    const c = -0.15 + 1.5 * (calme ? 0.5 : (t % T) / T);
    return {
      y: (u) => 1.05 * Math.sin((u - c) * 44) * Math.exp(-(((u - c) * 7) ** 2)),
      encre: [[c - 0.5, 0.1], [c - 0.12, 0.85], [c + 0.04, 1], [c + 0.16, 0.1]], // prettier-ignore
    };
  },
  // It hurries towards a wall.
  (t, calme) => {
    const m = 0.76;
    const w = calme ? 1 : t / 150;
    return {
      y: (u) => (u < m ? 1.15 * (u / m) ** 2.4 * Math.sin(6 + 52 * (u / m) ** 2.1 - w) : 0),
      encre: [[0, 0.8], [m - 0.01, 1], [m, 0.14], [1, 0.14]], // prettier-ignore
      mur: m,
    };
  },
  // Lines pile up, none of them moves.
  (t, calme) => ({
    y: () => 0.95,
    encre: [[0, 0.8], [1, 0.8]], // prettier-ignore
    pile: calme ? 4 : borne(((t % 7000) / 7000) * 9 - 0.3, 0, 4),
  }),
  // A strong start, then it fades out.
  (t, calme) => {
    const T = 5600;
    const p = calme ? 0.3 : (t % T) / T;
    const o = p < 0.34 ? 1 : Math.max(0, 1 - (p - 0.34) / 0.3);
    const c = p * 1.9;
    return {
      y: (u) => (u < c ? -1.15 * Math.sin(u * 46) * Math.exp(-(((u - 0.17) * 7.5) ** 2)) : 0),
      encre: [[0, 0.95 * o], [0.3, 0.85 * o], [0.62, 0], [1, 0]], // prettier-ignore
    };
  },
];

/** The part still lit is a phase, drawn with two arcs ; `m`: the side it stays on. */
const phase = (x: number, y: number, r: number, part: number, m: number): string => {
  const f = borne(part, 0, 1);
  if (f < 0.004) return '';
  const rx = (r * Math.abs(1 - 2 * f)).toFixed(2);
  const a = m > 0 ? 1 : 0;
  return `M${x} ${y - r}A${r} ${r} 0 0 ${a} ${x} ${y + r}A${rx} ${r} 0 0 ${f < 0.5 ? 1 - a : a} ${x} ${y - r}Z`;
};

/** `f`: how much of it is lit ; `m`: on which side ; `o`: how present it is. */
type Lumiere = { f: number; m: number; o: number };
interface Lampe {
  readonly corps: SVGRadialGradientElement | null;
  readonly halo: SVGCircleElement | null;
  readonly nuit: SVGCircleElement;
  readonly couches: readonly SVGPathElement[];
  readonly bord: SVGCircleElement;
}

export const acteur: FaireActeur = (kit: Kit) => {
  const { svg, el, vit, aise, doux, droit, temps, large, calme, cadre, reponses, couleurs } = kit;
  const d = kit.donnees as unknown as DonneesCinq;
  const { questions } = d;

  /* ---- Light and matter: the theme may change while the card is open, its stops are written again then ---- */
  const defs = el('defs', {}, svg);
  const poseArrets = (g: Element, arrets: readonly Arret[]) =>
    g.replaceChildren(
      ...arrets.map(([offset, couleur, a = 1]) =>
        el('stop', { offset, 'stop-color': couleur, 'stop-opacity': a }, defs),
      ),
    );
  const themes: { readonly g: Element; readonly de: Record<'sombre' | 'clair', readonly Arret[]> }[] = []; // prettier-ignore
  const radial = (id: string, de: Record<'sombre' | 'clair', readonly Arret[]>, a = {}) => {
    const g = el('radialGradient', { id, ...a }, defs);
    themes.push({ g, de });
    return g;
  };
  const lineaire = (
    id: string,
    couleur: string,
    arrets: readonly (readonly [number, number])[],
  ) => {
    const g = el('linearGradient', { id, gradientUnits: 'userSpaceOnUse' }, defs);
    poseArrets(
      g,
      arrets.map(([o, a]) => [o, couleur, a]),
    );
    return g;
  };
  radial('fx-cinq-lueur', LUEUR);
  radial('fx-cinq-nuit', NUIT, { cx: 0.5, cy: 0.4, r: 0.62 });
  const bord = lineaire('fx-cinq-fil', couleurs.texte, [[0, 0], [0.14, 1], [0.86, 1], [1, 0]]); // prettier-ignore
  let theme: 'sombre' | 'clair' | null = null;

  const fond = el('g', {}, svg);
  const lueurs = el('g', {}, svg);
  const dessus = el('g', {}, svg);
  const filDeux = el('path', { fill: 'none', stroke: 'url(#fx-cinq-fil)', 'stroke-width': 1.5, 'stroke-linecap': 'round' }, fond); // prettier-ignore
  const filUn = el('path', { fill: 'none', stroke: 'url(#fx-cinq-fil)', 'stroke-width': 1.5 }, fond); // prettier-ignore

  const traits = d.lignes.map((_, i) => {
    const g = el('g', {}, fond);
    const quatre = [[0, 1], [0, 1], [1, 1], [1, 1]] as const; // prettier-ignore
    const encre = lineaire(`fx-cinq-e${i}`, couleurs.texte, quatre);
    const vif = lineaire(`fx-cinq-v${i}`, couleurs.bleu, quatre);
    const trait = (a: Record<string, string | number>) =>
      el('path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...a }, g);
    return {
      g,
      encre,
      vif,
      mur: i === 2 ? trait({ stroke: couleurs.texte, 'stroke-width': 1.5 }) : null,
      pile:
        i === 3
          ? [0, 1, 2, 3].map(() => trait({ stroke: `url(#fx-cinq-e${i})`, 'stroke-width': 2 }))
          : [],
      lueurs: [11, 5.5, 2.2].map((w) =>
        trait({ stroke: `url(#fx-cinq-v${i})`, 'stroke-width': w }),
      ),
      fil: trait({ stroke: `url(#fx-cinq-e${i})`, 'stroke-width': 2.2 }),
      halo: i === 0 ? el('circle', { fill: 'url(#fx-cinq-lueur)' }, g) : null,
      point: i === 0 ? el('circle', { fill: couleurs.bleuClair }, g) : null,
    };
  });

  let rangLampe = 0;
  const lampe = (vive: boolean): Lampe => {
    const id = `fx-cinq-p${rangLampe++}`;
    return {
      corps: vive ? radial(id, CORPS, { gradientUnits: 'userSpaceOnUse' }) : null,
      halo: vive ? el('circle', { fill: 'url(#fx-cinq-lueur)' }, lueurs) : null,
      nuit: el('circle', { fill: 'url(#fx-cinq-nuit)' }, dessus),
      couches: Array.from({ length: vive ? FONDU : 1 }, () =>
        el('path', { fill: vive ? `url(#${id})` : couleurs.faible }, dessus),
      ),
      bord: el('circle', { fill: 'none', stroke: couleurs.texte, 'stroke-width': 1 }, dessus),
    };
  };
  const ecrire = (e: Element | null, a: Record<string, string | number>) => {
    for (const k in a) e?.setAttribute(k, String(a[k]));
  };
  const peinsLampe = (e: Lampe, x: number, y: number, r: number, l: Lumiere, attend = false) => {
    const { f, m, o } = l;
    const vue = o > 0.01 && x > -r * 3 && x < kit.largeur() + r * 3 ? 'inline' : 'none';
    for (const q of [e.halo, e.nuit, ...e.couches, e.bord]) if (q) q.style.display = vue;
    if (vue === 'none') return;
    const clair = theme === 'clair';
    ecrire(e.nuit, { cx: x, cy: y, r, opacity: attend ? 0 : o });
    ecrire(e.bord, {
      cx: x,
      cy: y,
      r: r - 0.5,
      'stroke-opacity': o * (attend ? 0.5 : mix(clair ? 0.3 : 0.34, 0.04, f)),
      'stroke-dasharray': attend ? '3 5' : 'none',
    });
    ecrire(e.halo, {
      cx: x + m * r * 0.5 * (1 - f),
      cy: y,
      r: r * mix(1.7, 2.7, f),
      opacity: o * Math.min(1, f * 1.5) * (clair ? 0.8 : 1),
    });
    ecrire(e.corps, { cx: x, cy: y - r * 0.06, r: r * 1.06 });
    // The widest layer first, each one a little stronger: the light falls off in a straight ramp.
    // A slow device: a ramp of fewer steps.
    const n = !e.corps ? 1 : Math.ceil((r > 110 ? FONDU : r > 40 ? 13 : 5) / (1 + kit.leger()));
    const flou = 0.17 * Math.min(1, f * 5, (1 - f) * 5);
    e.couches.forEach((c, i) => {
      if (i >= n) {
        if (c.getAttribute('d')) c.setAttribute('d', '');
        return;
      }
      const ecart = n > 1 ? (0.5 - i / (n - 1)) * flou : 0;
      ecrire(c, {
        d: phase(x, y, r, f + ecart, m),
        opacity: o * (e.corps ? 1 / (n - i) : clair ? 0.45 : 0.8),
      });
    });
  };

  const L: Lumiere[] = questions.map(() => ({ f: 1, m: 1, o: 1 }));
  const B: Lumiere[] = questions.map(() => ({ f: 0, m: -1, o: 0 }));
  const lampesB = B.map(() => lampe(false));
  const lampesL = L.map(() => lampe(true));
  const noms = questions.map((q) => kit.etiquette(q.nom));
  const nomUn = kit.etiquette('');
  const nomDeux = kit.etiquette('', 'gris');

  /* ---- What the stage is made of, all of it moved by the one clock ---- */
  const S = { z: 0.62, k: 1.1, fil: 0, ecart: 0, noms: 0, rangs: 0, voies: 0, souffle: 0 };
  type Cle = keyof typeof S;
  let attend = false;
  const V = d.lignes.map((_, i) => ({ w: 1, vif: 0, t0: -i * 700 }));
  const va = <T extends Record<string, number>>(
    o: T,
    but: Partial<T>,
    ms: number,
    cle: string,
    { retard = 0, ease = aise } = {},
  ) => {
    let de: T | null = null;
    vit(
      ms,
      (x) => {
        de ??= { ...o };
        for (const k in but) (o as Record<string, number>)[k] = mix(de[k]!, but[k]!, x);
      },
      { cle, retard, ease },
    );
  };
  const cam = (z: number, k: number, ms: number) => va(S, { z, k }, ms, 'cam');
  /** Every line of the stage goes to its place, or to nothing: a moment never inherits what the last one left. */
  const pose = (but: Partial<Record<Cle, number>>, ms: number, retard = 0) => {
    for (const k of ['fil', 'ecart', 'noms', 'rangs', 'voies', 'souffle'] as const) {
      const vers = but[k] ?? 0;
      const vient = Math.abs(vers) > Math.abs(S[k]);
      va(S, { [k]: vers }, vient ? ms : 500, `s-${k}`, { retard: vient ? retard : 0 });
    }
  };
  const lumiere = (i: number, but: Partial<Lumiere>, ms = 500, retard = 0) =>
    va(L[i]!, but, ms, `l${i}`, { ease: doux, retard });
  const taire = (cle: string) => vit(1, () => undefined, { cle });
  /** Lines that move, or a light that turns, need every image ; a stage that only breathes does not. */
  const VIE_MS = 40_000;
  const anime = () => vit(VIE_MS, () => undefined, { cle: 'vie', ease: droit });

  let montre: Tableau = 'lunes';
  /** The light that turns: since when, from which angle ; null at rest. */
  let tourne: { readonly depuis: number; readonly angle: number } | null = null;
  const tour = (a: number) => {
    L[1]!.f = 0.5 + 0.5 * Math.cos(a);
    L[1]!.m = Math.sin(a) >= 0 ? 1 : -1;
  };

  const sait = (i: number) => reponses[questions[i]!.su] === 0;
  const compte = () => questions.filter((_, i) => sait(i)).length;
  const reelles = (retard: number) =>
    L.forEach((l, i) => {
      l.m = 1;
      lumiere(i, { f: sait(i) ? 1 : 0, o: 1 }, 700, retard + i * 90);
    });
  const croyait = () => (typeof reponses['crois'] === 'number' ? reponses['crois'] : null);

  /* ---- His hand on the lights ---- */
  let cru = 0;
  const entier = (v: number) => (v < 0.2 ? 0 : Math.min(NOMBRE, Math.ceil(v - 0.1)));
  const remplis = (v: number) =>
    L.forEach((l, i) => {
      l.m = -1;
      l.f = borne((v - i - 0.14) / 0.72, 0, 1);
    });
  const glisse = (v: number) => {
    taire('doigt');
    for (let i = 0; i < NOMBRE; i++) taire(`l${i}`);
    cru = borne(v, 0, NOMBRE);
    remplis(cru);
    kit.mesure(String(entier(cru)), d.unite);
    kit.pret(true);
  };
  const lache = () => {
    const n = entier(cru);
    const de = cru;
    kit.garde('crois', n);
    if (de !== n) vit(420, (x) => remplis((cru = mix(de, n, x))), { cle: 'doigt' });
  };
  const poignee = kit.poignee(d.glisse, 'but', {
    min: 0,
    max: NOMBRE,
    pas: 1,
    sens: 'horizontal',
    partout: true,
    lire: () => cru,
    ecrire: glisse,
    lache,
    dire: (v) => `${entier(v)} ${d.unite}`,
    valeurA: (x) => surLeFil(x),
  });
  poignee.petite(true);
  const surLeFil = (x: number) => {
    const c = cadre();
    return ((x - c.g) / (c.d - c.g)) * NOMBRE;
  };
  // A finger laid on a light fills up to it ; the handle alone would only answer a pull.
  const piste = el('rect', { fill: 'transparent' }, svg);
  let tenu = false;
  const suis = (e: PointerEvent) => glisse(surLeFil(kit.lieu(e)[0]));
  piste.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    piste.setPointerCapture?.(e.pointerId);
    tenu = true;
    suis(e);
  });
  piste.addEventListener('pointermove', (e) => {
    if (tenu) suis(e);
  });
  for (const fin of ['pointerup', 'pointercancel'])
    piste.addEventListener(fin, () => {
      if (tenu) lache();
      tenu = false;
    });

  /* ---- The five ways: the one he touches takes the room and the light ---- */
  const choisie = () => (typeof reponses['profil'] === 'number' ? reponses['profil'] : null);
  /** Never sent, so never given back on another day: written again from the one he had touched. */
  const ditSaLigne = (i: number) => kit.garde('ligne', `${d.lignes[i]!.je}.`);
  const eclaire = (i: number | null, ms: number) =>
    V.forEach((v, k) => {
      voies[k]!.etat(k === i ? 'allume' : 'eteint');
      va(v, { w: k === i ? 1.75 : 1, vif: k === i ? 1 : 0 }, ms, `v${k}`);
    });
  const voies = d.lignes.map((l, i) =>
    kit.bouton('', {
      genre: 'zone',
      nom: l.je,
      touche: () => {
        V[i]!.t0 = temps();
        anime();
        kit.garde('profil', i);
        ditSaLigne(i);
        kit.dit(l.dit);
        kit.pret(true);
        eclaire(i, 700);
      },
    }),
  );
  // After the ways they name: a finger on the words touches the way under them.
  const nomsVoies = d.lignes.map((l) => kit.etiquette(l.je));

  /* ---- The questions: two seconds each, then the answer, or nothing ---- */
  /** The sentence of the two answers that cannot both be true, already read once. */
  let relu = false;
  const contredit = () => {
    const [avec, au] = [reponses[d.contredit.avec], reponses[d.contredit.au]];
    const tenue = questions.find((q) => q.combien === d.contredit.avec);
    if (tenue && reponses[tenue.su] !== 0) return false;
    return d.contredit.paires.some(([a, b]) => a === avec && b === au);
  };
  const demande = (i: number) => {
    const premiere = i === 0;
    pose({ fil: 1 }, 700);
    cam(1, i, premiere ? 1500 : 1000);
    L.forEach((l, k) => {
      if (k < i) lumiere(k, { f: sait(k) ? 1 : 0, o: 1 }, 500);
      if (k > i) lumiere(k, { f: 0, o: 0.55 }, 500);
      if (k === i) l.m = 1;
    });
    lumiere(i, { f: 1, o: 1 }, 700);
  };
  const sable = (i: number) => {
    if (calme()) return;
    vit(2000, (x) => (L[i]!.f = 1 - x), {
      cle: 'sable',
      ease: droit,
      retard: i === 0 ? 2900 : 2300,
      fin: () => kit.dit(d.rien),
    });
  };
  /** The sheet is written once, when the five are answered: a page read again half way loses none of them. */
  const range = () => {
    for (const [i, q] of questions.entries()) {
      const v = q.combien === undefined ? 0 : reponses[q.combien];
      kit.garde(q.champ, sait(i) && typeof v === 'number' ? v : q.bloque);
    }
    const s = questions.filter((_, i) => !sait(i)).map((q) => q.je);
    const liste = s.length > 1 ? `${s.slice(0, -1).join(', ')} ${d.bilan.et} ${s.at(-1)}` : s[0];
    kit.garde('bilan', liste === undefined ? d.bilan.toutes : `${d.bilan.bloque} ${liste}.`);
  };
  const deuxRangs = () => {
    range();
    const c = croyait() ?? 0;
    cam(0, 2, 1500);
    pose({ fil: 1, ecart: 1, noms: 1, rangs: 1 }, 900, 700);
    reelles(0);
    nomUn.dit(d.photo.repond);
    nomDeux.dit(d.photo.croyait);
    B.forEach((b, i) => {
      Object.assign(b, { m: -1, f: 0 });
      va(b, { o: 1 }, 700, `b${i}`, { retard: 800 });
      if (i < c) vit(500, (x) => (b.f = x), { cle: `bf${i}`, retard: 1100 + i * 110 });
    });
    kit.mesure(String(compte()), d.unite);
    if (compte() === NOMBRE) kit.dit(d.photo.toutes);
  };
  const pas = (p: Passage): number | void => {
    if (p.pas === d.photo.pas) return p.entree ? deuxRangs() : undefined;
    const i = questions.findIndex((q) => q.su === p.pas || q.combien === p.pas);
    if (i < 0) return undefined;
    const demandee = questions[i]!.su === p.pas;
    if (!p.entree) {
      if (p.choix === undefined) return undefined;
      taire('sable');
      // « I am stuck »: the light goes out. An answer on its way holds half of it ; given, it is whole again.
      const plein = !demandee || questions[i]!.combien === undefined;
      lumiere(i, { f: demandee && p.choix === 1 ? 0 : plein ? 1 : 0.5 }, 500);
      if (p.pas === d.contredit.au) {
        relu = false;
        if (contredit()) kit.dit(d.contredit.dit);
      }
      return undefined;
    }
    demande(i);
    if (demandee) {
      kit.reserve([d.rien]);
      return sable(i);
    }
    lumiere(i, { f: 0.5, o: 1 }, 600);
    if (p.pas === d.contredit.au) {
      kit.reserve([d.contredit.dit]);
      if ((relu = contredit())) kit.dit(d.contredit.dit);
    }
    return undefined;
  };

  /* ---- Each moment, as he arrives on it ---- */
  const ENTREES: Record<Exclude<Tableau, 'questions'>, (juste: boolean) => void> = {
    lunes() {
      S.souffle = 1;
      pose({ fil: 1, souffle: 1 }, 1600);
      L.forEach((l, i) => {
        l.o = 0;
        lumiere(i, { o: 1 }, 1500, 150 + i * 160);
      });
      Object.assign(S, { z: 0.62, k: 1.1 });
      vit(9000, (x) => (S.k = 1.1 + 1.1 * x), { cle: 'cam' });
    },
    main() {
      cam(0, 2, 1500);
      pose({ fil: 1 }, 700);
      cru = croyait() ?? 0;
      L.forEach((_, i) => lumiere(i, { f: i < cru ? 1 : 0, o: 1 }, 700));
      kit.mesure(String(cru), d.unite);
      kit.pret(croyait() !== null);
      // The lights answer once by themselves: they say that they can be touched.
      if (!calme() && croyait() === null)
        vit(1500, (x) => remplis(Math.sin(Math.PI * x) * 1.6), {
          cle: 'doigt',
          ease: droit,
          retard: 1500,
        });
    },
    piece(juste) {
      cam(1.12, 1, 1500);
      pose({}, 900);
      L.forEach((l, i) => {
        l.m = 1;
        lumiere(i, { f: i === 1 ? 1 : 0, o: i === 1 ? 1 : 0 }, 900, i === 1 ? 500 : 0);
      });
      if (juste) lance();
    },
    lignes() {
      cam(0, 2, 900);
      L.forEach((_, i) => lumiere(i, { o: 0, f: 0 }, 600));
      pose({ voies: 1 }, 1500, 350);
      const c = choisie();
      kit.reserve(d.lignes.map((l) => l.dit));
      if (c !== null) {
        ditSaLigne(c);
        kit.dit(d.lignes[c]!.dit);
      }
      kit.pret(c !== null);
      eclaire(c, 1);
      anime();
    },
    rangee() {
      cam(0, 2, 900);
      pose({ fil: 1, noms: 1 }, 900, 500);
      reelles(400);
    },
    retour() {
      cam(0, 2, 900);
      pose({ fil: 1, ecart: -1, noms: 1, rangs: 1 }, 900, 700);
      reelles(500);
      nomUn.dit(d.retour.ici);
      nomDeux.dit(d.retour.attend);
      attend = true;
      B.forEach((b, i) => {
        Object.assign(b, { f: 0, o: 0 });
        va(b, { o: 1 }, 800, `b${i}`, { retard: 1300 + i * 120 });
      });
    },
  };
  const lance = () => {
    taire('l1');
    tourne = { depuis: temps(), angle: L[1]!.f < 0.5 ? Math.PI : 0 };
    anime();
  };

  /* ---- One image ---- */
  const peinsVoies = (haut0: number, H: number, mid: number, x0: number, x1: number) => {
    const c = cadre();
    const W = c.d - c.g;
    const vue = S.voies > 0.01;
    const total = V.reduce((a, v) => a + v.w, 0);
    const choisi = Math.max(...V.map((v) => v.vif));
    const texte = kit.hauteur() < 700 ? 17 : large() ? 26 : 21;
    const arrive = borne(S.voies * 3 - 2, 0, 1);
    const eteint = theme === 'clair' ? 0.68 : 0.56;
    const t = temps();
    let haut = haut0;
    V.forEach((v, i) => {
      const T = traits[i]!;
      const h = (H * v.w) / total;
      const force = mix(0.82, mix(eteint, 1, v.vif), choisi);
      T.g.style.display = vue ? '' : 'none';
      nomsVoies[i]!.place(c.g, haut + texte / 2, vue ? arrive * force : 0, 'g');
      voies[i]!.taille(W, h);
      voies[i]!.place(c.g + W / 2, haut + h / 2, montre === 'lignes' && arrive > 0.5 ? 1 : 0);
      const base = mix(mid, haut + texte + (h - texte) * 0.56, S.voies);
      haut += h;
      if (!vue) return;
      const amp = Math.min((h - texte) * 0.34, 58) * borne(S.voies * 2 - 1, 0, 1);
      const F = FACONS[i]!(Math.max(0, t - v.t0), calme());
      const long = x1 - x0;
      ecrire(T.g, { opacity: mix(1, mix(0.32, 1, v.vif), choisi) * S.voies ** 0.5 });
      for (const [g, k] of [
        [T.encre, mix(0.72, 1, v.vif)],
        [T.vif, 1],
      ] as const) {
        ecrire(g, { x1: x0, x2: x1 });
        [...g.children].forEach((s, j) => {
          const [ou, o] = F.encre[Math.min(j, F.encre.length - 1)]!;
          ecrire(s, { offset: borne(ou, 0, 1), 'stop-opacity': o * k });
        });
      }
      let trace = '';
      const N = i === 2 ? 420 : 170;
      for (let j = 0; j <= N; j++) {
        const u = j / N;
        // Never quite flat: a gradient along a line needs a box that has a height.
        trace += `${j ? 'L' : 'M'}${(x0 + u * long).toFixed(1)} ${(base + F.y(u) * amp + 0.001 * j).toFixed(2)}`;
      }
      ecrire(T.fil, { d: trace, 'stroke-opacity': theme === 'clair' ? 1 - v.vif : 1 });
      T.lueurs.forEach((p, j) =>
        ecrire(p, {
          d: trace,
          'stroke-opacity': v.vif * (theme === 'clair' ? [0.12, 0.24, 1] : [0.2, 0.42, 0])[j]!,
        }),
      );
      T.pile.forEach((p, j) => {
        const x = borne((F.pile ?? 0) - j, 0, 1);
        // The highest of the pile stays clear of the name above it.
        const y = base + (0.95 - (j + 1) * 0.55) * amp - (1 - x) * 14;
        ecrire(p, { d: `M${x0} ${y}L${x1} ${y + 0.1}`, opacity: x * 0.9 });
      });
      if (F.mur !== undefined) {
        const x = x0 + F.mur * long;
        ecrire(T.mur, {
          d: `M${x} ${base - amp * 1.2}V${base + amp * 1.2}`,
          'stroke-opacity': mix(0.55, 0.9, v.vif),
        });
      }
      if (F.point) {
        const [u, y, o] = F.point;
        const la = { cx: x0 + u * long, cy: base + y * amp };
        const opacity = o * borne(S.voies * 2 - 1, 0, 1);
        ecrire(T.halo, { ...la, r: 22, opacity });
        ecrire(T.point, { ...la, r: 4.5, opacity });
      }
    });
  };

  return {
    vivant: true,
    avantSuite(_moment, p) {
      // He is shown it once before going on ; the second time, he has chosen.
      if (p !== d.contredit.au || relu || !contredit()) return false;
      relu = true;
      return true;
    },
    etat(moment, passage) {
      const vu = d.etats[moment]?.montre;
      if (!vu) return undefined;
      if (passage.entree) {
        montre = vu;
        tourne = null;
        attend = false;
        taire('sable');
        taire('doigt');
        taire('vie');
        const deux = vu === 'retour' || passage.pas === d.photo.pas;
        if (!deux) B.forEach((b, i) => va(b, { o: 0 }, 400, `b${i}`));
      }
      if (vu === 'questions') return pas(passage);
      if (passage.entree) ENTREES[vu](passage.juste === true);
      else if (vu === 'piece' && passage.choix !== undefined) {
        if (passage.juste) {
          lance();
          return 900;
        }
        tourne = null;
        taire('vie');
        const de = L[1]!.f < 0.5 ? Math.PI : 0;
        vit(2300, (x) => tour(mix(de, 5 * Math.PI, x)), { cle: 'l1', ease: doux });
        return 1100;
      }
      return undefined;
    },
    peins() {
      const la = kit.clair() ? 'clair' : 'sombre';
      if (la !== theme) {
        theme = la;
        for (const x of themes) poseArrets(x.g, x.de[la]);
      }
      const c = cadre();
      const [W, H] = [c.d - c.g, c.b - c.h];
      const mid = (c.h + c.b) / 2;
      const t = temps();
      // The camera: five lights in the frame, or one, with its neighbours at the edge.
      const air = large() ? 26 : 18;
      // The row that waits stands under his: on a low stage the circles give their room to the words between them.
      const tient = (H - TITRE - NOM - air - TITRE_DEUX) / (2 + 2 * PETITE);
      const attente = borne(-S.ecart, 0, 1);
      // A very short stage keeps one row, and it is his: its circles go up until their names are over the edge of the words.
      const deux = attente > 0 ? borne((tient - 9) / 3, 0, 1) : borne((H - 130) / 40, 0, 1);
      const nommes = borne((H - 60) / 12, 0, 1);
      const r1 = Math.min(W * 0.08, H * 0.19);
      const r0 = mix(r1, Math.min(r1, tient), attente * deux);
      const rz = Math.min(W * 0.27, H * 0.36);
      const saut = Math.max(W * 0.66, rz * 2.35);
      // The opening on a phone held upright: the height is there, the light comes closer instead of leaving it empty.
      const z = mix(S.z, 1, S.souffle * borne((H / W - 1) * 3, 0, 1));
      const r = mix(r0, rz, z);
      const X = (k: number) =>
        mix(c.g + (W * (k + 0.5)) / NOMBRE, (c.g + c.d) / 2 + (k - S.k) * saut, Math.min(z, 1));
      const onde = calme() ? 0 : Math.sin(t / 1700) * 3 * S.z;
      const ecart = S.ecart * deux;
      const loin = Math.max(H * 0.5, (1 + PETITE) * r + NOM + air + TITRE_DEUX);
      const premier = c.h + (H - (TITRE + (1 + PETITE) * r + loin)) / 2 + TITRE + r;
      const seul = Math.min(mid, mix(mid, c.b - r - NOM, S.noms));
      const yUn = ecart < 0 ? mix(seul, premier, -ecart) : seul + ecart * H * 0.23;
      const yDeux = ecart < 0 ? mix(mid, premier + loin, -ecart) : mid - ecart * H * 0.27;
      const [x0, x1] = [0, kit.largeur()];

      if (S.souffle > 0.01)
        L.forEach((l, i) => {
          const a = (calme() ? 0.7 : t / 4600) + i * 1.05 - 0.6;
          l.f = mix(l.f, 0.5 + 0.5 * Math.cos(a), S.souffle);
          l.m = Math.sin(a) >= 0 ? 1 : -1;
        });
      if (tourne) tour(calme() ? Math.PI / 2 : tourne.angle + ((t - tourne.depuis) / 1000) * 2.6);

      ecrire(bord, { x1: x0, x2: x1 });
      ecrire(filUn, {
        d: `M${x0} ${yUn + onde}H${x1}`,
        'stroke-opacity': S.fil * (theme === 'clair' ? 0.3 : 0.34),
      });
      ecrire(filDeux, {
        d: `M${x0} ${yDeux}H${x1}`,
        'stroke-opacity': Math.abs(ecart) * 0.22,
        'stroke-dasharray': attend ? '2 7' : 'none',
      });
      // One light at a time: its neighbours only say that there is a before and an after.
      const seule = (i: number) => {
        const loin = Math.min(1, Math.abs(i - S.k)) * Math.min(1, S.z);
        const cote = large() ? borne((X(i) - c.g) / (kit.largeur() * 0.06), 0, 1) : 1;
        return (1 - (montre === 'lunes' ? 0.25 : 0.78) * loin) * cote;
      };
      L.forEach((l, i) =>
        peinsLampe(lampesL[i]!, X(i), yUn + onde, r, { ...l, o: l.o * seule(i) }),
      );
      const petite = r * PETITE;
      B.forEach((b, i) =>
        peinsLampe(lampesB[i]!, X(i), yDeux, petite, { ...b, o: b.o * Math.abs(ecart) }, attend),
      );
      noms.forEach((n, i) =>
        n.place(X(i), yUn + r + 20, S.noms * nommes * (L[i]!.f > 0.5 ? 1 : 0.55)),
      );
      nomUn.place(c.g, yUn - r - 24, S.rangs * deux, 'g');
      nomDeux.place(c.g, yDeux - petite - 22, S.rangs * deux, 'g');

      const main = montre === 'main';
      piste.style.display = main ? '' : 'none';
      ecrire(piste, { x: c.g, y: mid - 70, width: W, height: 140 });
      poignee.place(
        borne(c.g + (W * cru) / NOMBRE, c.g + 22, c.d - 22) + 22,
        mid + r + 42,
        main ? borne(1 - S.z * 4, 0, 1) : 0,
      );
      peinsVoies(c.h, H, mid, x0, x1);
    },
    foyer() {
      const c = cadre();
      const [x, mid, H] = [(c.g + c.d) / 2, (c.h + c.b) / 2, c.b - c.h];
      const i = choisie();
      if (S.voies > 0.5 && i !== null) {
        const total = V.reduce((a, v) => a + v.w, 0);
        const avant = V.slice(0, i).reduce((a, v) => a + v.w, 0);
        return [x, c.h + (H * (avant + V[i]!.w / 2)) / total];
      }
      return [x, mid + S.ecart * H * 0.23];
    },
  };
};
