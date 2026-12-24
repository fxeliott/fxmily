import type { DonneesLumieres, EtatLumieres } from '@/lib/pedagogie/scene';

import type { FaireActeur, Kit } from '../kit';

/**
 * A hundred lights, one for each account: how many go out, in which groups they stand, which one is him. What each moment
 * shows is written in the card (`EtatLumieres`), never here.
 */
const N = 100;
/** The one that stays when it is him: a place near the middle, never the exact centre. */
const LUI = 45;
/** `q`: from the square, 0, to the three groups, 1. */
type Place = { x: number; y: number; z: number; o: number; q: number };
const grille = (i: number) => [(i % 10) / 9, Math.floor(i / 10) / 9] as const;
/** The three groups, equal: a card gives three reasons, never their share. */
const CENTRES = [
  [0.2, 0.24],
  [0.8, 0.24],
  [0.5, 0.77],
] as const;
const TOUR = 2.39996;
/** How wide a group is, in parts of the square. */
const RAYON = 0.155 * 1.12;
const FORMES: Record<'carre' | 'loin' | 'trois', (i: number) => Place> = {
  carre: (i) => ({ x: grille(i)[0], y: grille(i)[1], z: 1, o: 1, q: 0 }),
  loin: (i) => ({
    x: 0.5 + (grille(i)[0] - 0.5) * 1.9,
    y: 0.5 + (grille(i)[1] - 0.5) * 1.9,
    z: 1.5,
    o: 1,
    q: 0,
  }),
  trois: (i) => {
    if (i === N - 1) return { x: 0.5, y: 0.5, z: 0.4, o: 0, q: 1 };
    const [cx, cy] = CENTRES[(i % 3) as 0 | 1 | 2];
    const rang = Math.floor(i / 3);
    const r = RAYON * Math.sqrt((rang + 0.5) / 33);
    return {
      x: cx + r * Math.cos(rang * TOUR),
      y: cy + r * Math.sin(rang * TOUR),
      z: 0.74,
      o: 1,
      q: 1,
    };
  },
};
/** Off and lit, in each theme: numbers, because a light stands anywhere between the two. */
const ETEINT = { sombre: [44, 45, 52], clair: [205, 206, 212] } as const;
const ALLUME = { sombre: [236, 243, 255], clair: [37, 99, 235] } as const;
const DEMI = 0.42;
/** Three names side by side need this much of the stage, in CSS pixels. */
const NOMS_MIN = 275;
/** Under this a name would lie on its own lights: the words of the moment say them. */
const NOM_MIN = 130;
/** On a stage this much wider than high, the three groups leave their triangle for one line ; back under the first number. */
const [TRIANGLE, LIGNE] = [2.15, 2.3];
/** There, the height of their names ; and the room each one needs to stand under its own group. */
const [LIGNE_DU_NOM, NOM_LARGE] = [22, 165];
/** How far a group goes with the size of its last light. */
const AVEC_SES_LUMIERES = 1.12;

interface Lumiere extends Place {
  readonly lueur: SVGCircleElement;
  readonly point: SVGCircleElement;
  /** How lit it is, 0 to 1. */
  a: number;
  readonly phase: number;
}

export const acteur: FaireActeur = (kit: Kit) => {
  const { svg, el, vit, aise, temps, cadre, reponses, etiquette } = kit;
  const { noms = [], etats } = kit.donnees as unknown as DonneesLumieres;

  const defs = el('defs', {}, svg);
  const lueur = el('radialGradient', { id: 'fx-scene-lueur' }, defs);
  for (const [ou, a] of [
    [0, 0.55],
    [0.35, 0.22],
    [1, 0],
  ] as const)
    el('stop', { offset: ou, class: 'fx-scene-lueur', 'stop-opacity': a }, lueur);

  // The same order for every member and every visit: who goes out first is drawn once, from a fixed seed.
  let graine = 7;
  const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const ordre = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [ordre[i], ordre[j]] = [ordre[j]!, ordre[i]!];
  }
  const rang: number[] = [];
  ordre.forEach((p, k) => (rang[p] = k));

  const fond = el('g', {}, svg);
  const dessus = el('g', {}, svg);
  const L: Lumiere[] = ordre.map(() => ({
    lueur: el('circle', { fill: 'url(#fx-scene-lueur)' }, fond),
    point: el('circle', {}, dessus),
    a: 0,
    ...FORMES.carre(0),
    phase: alea() * 6.28,
  }));
  L.forEach((l, i) => Object.assign(l, FORMES.carre(i)));
  const mots = noms.map((n) => etiquette(n));
  let nommes = 0;
  let forme: 'carre' | 'trois' = 'carre';

  const vers = (f: 'carre' | 'trois', ms: number) => {
    forme = f;
    L.forEach((l, i) => {
      const de = { x: l.x, y: l.y, z: l.z, o: l.o, q: l.q };
      const a = FORMES[f](i);
      vit(
        ms,
        (x) => {
          for (const k of ['x', 'y', 'z', 'o', 'q'] as const) l[k] = de[k] + (a[k] - de[k]) * x;
        },
        { ease: aise, retard: (i % 10) * 14, cle: `place${i}` },
      );
    });
  };
  const eclaire = (
    a: (i: number, r: number) => number,
    ms: number,
    retard: (i: number, r: number) => number = () => 0,
  ) =>
    L.forEach((l, i) => {
      const r = rang[i]!;
      const cible = a(i, r);
      let de: number | null = null;
      vit(
        ms,
        (x) => {
          de ??= l.a;
          l.a = de + (cible - de) * x;
        },
        { cle: `feu${i}`, retard: retard(i, r) },
      );
    });
  const nommer = (v: number, retard = 0) => {
    const de = nommes;
    vit(500, (x) => (nommes = de + (v - de) * x), { cle: 'noms', retard });
  };
  /** The group he chose at the moment a state follows ; null before his answer. */
  const groupe = (e: EtatLumieres): number | null => {
    const v = e.suit === undefined ? null : reponses[e.suit];
    return typeof v === 'number' ? v : null;
  };
  let suivi: EtatLumieres = {};

  /** One line or a triangle: the shape of the stage says it, and the groups walk from one to the other. */
  let [aligne, enLigne] = [false, 0];
  const aligner = (forme: number) => {
    const veut = forme > (aligne ? TRIANGLE : LIGNE);
    if (veut === aligne) return;
    aligne = veut;
    const de = enLigne;
    vit(350, (x) => (enLigne = de + (Number(veut) - de) * x), { cle: 'ligne' });
  };

  const lieu = () => {
    const c = cadre();
    const [large, haut] = [c.d - c.g, c.b - c.h];
    const k = Math.min(large, haut);
    // How wide each group is, once the three stand in one line.
    const rayon = Math.min((haut - LIGNE_DU_NOM) * (kit.large() ? 0.36 : 0.47), (large / 6) * 0.82);
    return { k, ox: c.g + (large - k) / 2, oy: c.h + (haut - k) / 2, c, large, haut, rayon };
  };

  return {
    vivant: true,
    valeur: (_, v) => eclaire((_i, r) => (r < v ? 0 : 1), 260),
    etat(nom, { entree, avant, juste }) {
      const e = etats[nom];
      if (!e) return;
      suivi = e;
      const g = groupe(e);
      if (!entree) {
        // His answer: his group alone, full.
        if (g !== null && (e.suit === nom || juste))
          eclaire((i) => (i % 3 === g ? 1 : 0.1), e.suit === nom ? 420 : 700);
        return;
      }
      if (e.vient && avant === null)
        L.forEach((l, i) => Object.assign(l, FORMES.loin(i), { a: 0 }));
      const pose = e.forme ?? forme;
      if (pose !== forme || e.vient) vers(pose, e.vient ? 2400 : pose === 'trois' ? 1400 : 1600);
      nommer(pose === 'trois' ? 1 : 0, pose === 'trois' && nommes < 1 ? 1300 : 0);
      if (e.vient)
        eclaire(
          () => 1,
          900,
          (_i, r) => 200 + r * 16,
        );
      else if (e.seul)
        eclaire(
          (i) => (i === LUI ? 1 : 0),
          900,
          (i, r) => (i === LUI ? 1500 : 200 + r * 6),
        );
      else if (e.perdus) {
        const [tous = 0, au = tous] = e.perdus;
        eclaire(
          (_i, r) => (r < tous ? 0 : r < au ? DEMI : 1),
          500,
          (_i, r) => (e.compte ? 700 + r * 26 : 300 + r * 13),
        );
      } else if (pose === 'trois') {
        if (g === null)
          eclaire(
            () => 0.5,
            700,
            (_i, r) => 300 + r * 5,
          );
        else {
          const plein = e.suit === nom || juste;
          eclaire((i) => (i % 3 === g ? (plein ? 1 : 0.55) : plein ? 0.1 : 0), 600);
        }
      }
      if (e.compte) kit.compte(2600, 700);
    },
    peins() {
      const { k, ox, oy, c: bords, large, haut: H, rayon } = lieu();
      aligner(large / H);
      const theme = kit.clair() ? 'clair' : 'sombre';
      const [bas, haut] = [ETEINT[theme], ALLUME[theme]];
      const r0 = (k / 10) * 0.235;
      const t = temps();
      const carre = (x: number, y: number) => [ox + k * (0.05 + 0.9 * x), oy + k * (0.05 + 0.9 * y)] as const; // prettier-ignore
      const milieu = (g: number) =>
        [bords.g + (large * (g + 0.5)) / 3, bords.h + (H - LIGNE_DU_NOM) / 2] as const;
      for (const [i, l] of L.entries()) {
        const [x0, y0] = carre(l.x, l.y);
        const part = l.q * enLigne;
        let [dx, dy, plus] = [0, 0, 1];
        if (part > 0 && i < N - 1) {
          const groupe3 = (i % 3) as 0 | 1 | 2;
          const [{ x: tx, y: ty }, [cx, cy], [mx, my]] = [FORMES.trois(i), CENTRES[groupe3], milieu(groupe3)]; // prettier-ignore
          const [qx, qy] = carre(tx, ty);
          [dx, dy] = [mx + ((tx - cx) / RAYON) * rayon - qx, my + ((ty - cy) / RAYON) * rayon - qy];
          plus = 1 + (rayon / (0.9 * k * RAYON) - 1) * part;
        }
        const [x, y] = [(x0 + dx * part).toFixed(2), (y0 + dy * part).toFixed(2)];
        const r = r0 * l.z * (0.82 + 0.18 * l.a) * plus;
        const souffle = kit.calme() ? 1 : 1 + 0.05 * Math.sin(t / 900 + l.phase);
        const c = bas.map((v, i) => Math.round(v + (haut[i]! - v) * l.a));
        for (const [
          n,
          v,
        ] of Object.entries({ cx: x, cy: y, r: r.toFixed(2), fill: `rgb(${c.join()})`, opacity: l.o })) // prettier-ignore
          l.point.setAttribute(n, String(v));
        const o = l.o * l.a * (theme === 'clair' ? 0.5 : 0.95);
        for (const [
          n,
          v,
        ] of Object.entries({ cx: x, cy: y, r: (r * 3.6 * souffle).toFixed(2), opacity: o.toFixed(3) })) // prettier-ignore
          l.lueur.setAttribute(n, v);
      }
      const g = groupe(suivi);
      const etroit = NOMS_MIN * (kit.large() ? 1.18 : 1);
      mots.forEach((m, i) => {
        const [cx, cy] = CENTRES[i as 0 | 1 | 2];
        const y = oy + k * (0.05 + 0.9 * (cy + 0.245));
        // On a stage too small for two names side by side, each goes to its own edge ; his answer given, his own is enough.
        const serre = k < etroit && cx !== 0.5;
        const tient = large / 3 > NOM_LARGE;
        const vu = g === null || g === i ? 1 : 0.35;
        if (aligne) {
          const [mx, my] = milieu(i);
          const oL = nommes * enLigne * (tient ? vu : Number(g === i));
          const bord = tient ? 1 : i;
          m.place([bords.g, mx, bords.d][bord]!, my + rayon * AVEC_SES_LUMIERES + 12, oL, (['g', 'm', 'd'] as const)[bord]); // prettier-ignore
          return;
        }
        const o = k < NOM_MIN ? 0 : nommes * (1 - enLigne) * (g === null || g === i ? 1 : k < etroit ? 0 : 0.35); // prettier-ignore
        if (serre && g === null)
          m.place(cx < 0.5 ? cadre().g : cadre().d, y, o, cx < 0.5 ? 'g' : 'd');
        else m.place(ox + k * (0.05 + 0.9 * cx), y, o);
      });
    },
    foyer: () => {
      const { k, ox, oy } = lieu();
      return [ox + k / 2, oy + k / 2];
    },
  };
};
