import type { Certitude } from '@/lib/pedagogie/etats';
import type {
  Chemin,
  Ohlc,
  PriseVue,
  VueDeLInstant,
  VueDuMatin,
} from '@/lib/pedagogie/epreuve/vue';

import { allegement } from './acteurs/cordes';
import {
  ETAT_NEUF,
  NEUF,
  peindre,
  repere,
  type BougieVue,
  type Donnees,
  type Etat,
  type Place,
} from './acteurs/epreuve';
import { aise, creerHorloge, doux, droit, type Allure } from './horloge';

/**
 * What the exam plays (its image: acteurs/epreuve.ts). The page says which picture it is and hands it what he may see ; this
 * file moves from one to the other on one clock, sets the names and the handles where the drawing stands, and reads the
 * finger. It never holds a candle he has not lived.
 */
export type Tableau =
  | { readonly scene: 'seuil'; readonly eteint?: boolean }
  | { readonly scene: 'lac' }
  | { readonly scene: 'souffle' }
  | { readonly scene: 'marche'; readonly matin: VueDuMatin; readonly avis?: { readonly pente: number; readonly sur: number } | null } // prettier-ignore
  | { readonly scene: 'plan'; readonly matin: VueDuMatin; readonly plan: PlanVu; readonly tout?: boolean } // prettier-ignore
  | { readonly scene: 'seance'; readonly matin: VueDuMatin }
  | { readonly scene: 'bilan'; readonly matin: VueDuMatin; readonly tenu: boolean | null }
  | { readonly scene: 'instant'; readonly instant: VueDeLInstant; readonly rang: number; readonly tient: boolean } // prettier-ignore
  | { readonly scene: 'objectifs' }
  | { readonly scene: 'badge'; readonly rayons: readonly Ohlc[]; readonly acquis: readonly boolean[]; readonly gagne: boolean }; // prettier-ignore
export interface PlanVu {
  readonly ligne: number;
  readonly stop: number | null;
  /** In quarter-hours of the morning. */
  readonly heure: number | null;
}

export interface Regie {
  readonly pose: (t: Tableau) => void;
  /** The last candle, price by price ; `fin` once the image shows what `matin` says. */
  readonly passe: (c: Chemin, matin: VueDuMatin, vite: boolean, fin: () => void) => void;
  readonly certitudes: (c: readonly (Certitude | null)[]) => void;
  /** The strings on the water, or none: where he reads all his answers, each has its own. */
  readonly fils: (la: boolean) => void;
  readonly prixA: (clientY: number) => number;
  readonly rangA: (clientX: number) => number;
  readonly apres: (ms: number, fin: () => void, cle: string) => void;
  readonly mesurer: (ms?: number) => void;
  readonly fini: () => void;
}

/** What the names of the right side need, from the last candle to the edge. */
const MARGE = 78;
const MARGE_LARGE = 128;
/** The least room between two names one above the other. */
const LIGNE_DE_NOM = 21;
/** The air between them: a name that takes two lines on a small phone is never read on into the next one. */
const AIR_DES_NOMS = 6;
const OUVERTURE_MS = 900;
const PIXELS_MAX = 3.4e6;
/** Four seconds after the last thing that happened, only the water breathes, and twice slower. */
const SOUFFLE_MS = 32;

const bougie = ([o, h, l, c]: Ohlc, e = 1): BougieVue => ({ o, h, l, c, e });
const nombre = (v: string) => Number.parseFloat(v) || 0;

/**
 * PURE: the names, from the top of the image down. Too near for their own heights, two of them step aside, one up and one down
 * by as much: none covers another, none reads as the end of another.
 */
export function ecarterLesNoms(noms: { y: number; readonly h: number }[], e: number): void {
  for (let tour = 0; tour < 4; tour++)
    for (let i = 1; i < noms.length; i++) {
      const [haut, bas] = [noms[i - 1]!, noms[i]!];
      const voulu = Math.max(LIGNE_DE_NOM * e, (haut.h + bas.h) / 2 + AIR_DES_NOMS * e);
      const manque = voulu - (bas.y - haut.y);
      if (manque <= 0) continue;
      bas.y += manque / 2;
      haut.y -= manque / 2;
    }
}

export function creerRegie(
  racine: HTMLElement,
  toile: HTMLCanvasElement,
  o: { readonly calme: () => boolean; readonly clair: () => boolean },
): Regie {
  const horloge = creerHorloge(o.calme);
  const S: Etat = { ...ETAT_NEUF };
  const d: Donnees = { bougies: [], prises: [], instant: null, certitudes: [], rayons: [], acquis: [], gagne: false }; // prettier-ignore
  const ctx = toile.getContext('2d');
  const net = document.createElement('canvas').getContext('2d');
  let place: Place = { l: 1, h: 1, gauche: 0, droite: 1, haut: 0, bas: 1, e: 1, marge: 0 };
  let basVoulu = 1;
  let ici: Tableau | null = null;
  let [image, zero, avant, peinte, finesse] = [0, NaN, 0, 0, 0];
  let sale = true;
  const ecarts: number[] = [];
  const r = repere(S, () => place);

  const va = (cible: Partial<Etat>, ms = 900, ease: Allure = aise, retard = 0) => {
    for (const [k, v] of Object.entries(cible) as [keyof Etat, number][]) {
      let de: number | null = null;
      horloge.vit(ms, (x) => {
        de ??= S[k];
        S[k] = de + (v - de) * x;
      }, { ease, retard, cle: `s-${k}` }); // prettier-ignore
    }
  };
  /** The heights he needs to see: every candle he has, his line, his stop, and some air. */
  const cadrer = (plus: readonly (number | null | undefined)[], ms = 900, depuis = 0) => {
    const la = d.bougies.slice(Math.max(0, Math.floor(depuis)));
    const v = [...la.flatMap((b) => [b.h, b.l]), ...plus.filter((x) => typeof x === 'number')];
    const [h, l] = [Math.max(...v), Math.min(...v)];
    va({ y0: l - (h - l) * 0.1, y1: h + (h - l) * 0.1 }, ms);
  };

  // ---- the place it has, read in the sheet
  const lire = (): Place => {
    const boite = racine.getBoundingClientRect();
    const cadre = racine.querySelector<HTMLElement>('.fx-scene-cadre');
    const c = cadre?.getBoundingClientRect() ?? boite;
    const style = cadre ? getComputedStyle(cadre) : null;
    const e = style ? nombre(style.fontSize) / 10 || 1 : 1;
    const couche = style?.getPropertyValue('--fx-scene-place').trim() === 'couche';
    // The questions have no box of words of their own: their first line says where the water ends.
    const question = racine.querySelector<HTMLElement>('.fx-q-ecran[data-la]');
    const premiers = question ? [...question.children].map((x) => x.getBoundingClientRect()).filter((b) => b.height > 0) : []; // prettier-ignore
    const mots = question
      ? { top: Math.min(...premiers.map((b) => b.top)), left: boite.right }
      : racine.querySelector<HTMLElement>('.fx-scene-mots')?.getBoundingClientRect();
    const h = boite.height;
    // Held sideways, a question fills the width: the water ends over its first line there too, never under his words.
    const bas = (couche && !question) || !mots ? h - 20 * e : mots.top - boite.top - (style ? nombre(style.paddingBottom) : 0) * 0.6; // prettier-ignore
    const large = style?.getPropertyValue('--fx-scene-place').trim() === 'large';
    return {
      l: boite.width,
      h,
      gauche: c.left - boite.left,
      droite: (couche && mots ? mots.left - boite.left - 12 * e : c.right - boite.left) || 1,
      haut: c.top - boite.top,
      bas: Math.max(h * 0.16, bas),
      e,
      marge: (large ? MARGE_LARGE : MARGE) * e,
    };
  };
  const mesurer = (ms = 0) => {
    const neuf = lire();
    basVoulu = neuf.bas;
    const de = place.h === neuf.h ? place.bas : neuf.bas;
    place = { ...neuf, bas: de };
    if (Math.abs(de - basVoulu) < 1 || ms === 0) place = { ...place, bas: basVoulu };
    else horloge.vit(ms, (x) => (place = { ...place, bas: de + (basVoulu - de) * x }), { ease: aise, cle: 'bas' }); // prettier-ignore
    sale = true;
    const dpr = Math.min(
      2,
      window.devicePixelRatio || 1,
      Math.sqrt(PIXELS_MAX / (neuf.l * neuf.h)),
    );
    const [w, h] = [Math.round(neuf.l * dpr), Math.round(neuf.h * dpr)];
    for (const t of [toile, net?.canvas])
      if (t && (t.width !== w || t.height !== h)) [t.width, t.height] = [w, h];
  };

  // ---- the names and the handles, where the drawing stands
  const poser = (nom: string, x: number, y: number, a: number) => {
    const e = racine.querySelector<HTMLElement>(`[data-nom="${nom}"]`);
    if (!e) return;
    e.style.opacity = a >= 1 ? '' : a.toFixed(3);
    e.style.visibility = a > 0.02 ? 'visible' : 'hidden';
    e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  };
  const nommer = () => {
    const x = place.droite - place.marge + 12 * place.e;
    const marche = S.marche * (S.autre > 0.5 ? S.autre : S.ligne);
    const la: { nom: string; y: number; a: number; h: number }[] = [];
    if (ici?.scene === 'instant') {
      const i = ici.instant;
      la.push({ nom: 'ligne', y: r.y(i.ligne), a: marche, h: 0 });
      la.push({ nom: 'entree', y: r.y(i.entree), a: i.entree === i.ligne ? 0 : marche, h: 0 });
      la.push({ nom: 'stop', y: r.y(i.stop), a: marche, h: 0 });
    } else {
      const t = d.prises[0];
      const ailleurs = ici?.scene === 'bilan' && t && Math.abs(t.entree - S.vLigne) > 1;
      la.push({ nom: 'ligne', y: r.y(S.vLigne), a: marche, h: 0 });
      // Under his finger, the handle already says its name.
      const tire = racine.querySelector('[data-nom="poignee-stop"]') !== null;
      la.push({ nom: 'stop', y: r.y(S.vStop), a: tire ? 0 : marche * S.stop, h: 0 });
      la.push({ nom: 'entree', y: t ? r.y(t.entree) : 0, a: ailleurs ? marche : 0, h: 0 });
    }
    // Names never cover one another: too near, they step aside, up and down.
    const vus = la.filter((n) => n.a > 0.02).sort((a, b) => a.y - b.y);
    for (const n of vus)
      n.h = racine.querySelector<HTMLElement>(`[data-nom="${n.nom}"]`)?.offsetHeight ?? 0;
    ecarterLesNoms(vus, place.e);
    for (const n of la) poser(n.nom, x, n.y, n.a);
    poser('heure', r.x(NEUF - 0.5 + S.vHeure), r.haut() - 6 * place.e, S.marche * S.heure * (S.autre > 0.5 ? 0 : 1)); // prettier-ignore
    poser('poignee-ligne', place.droite, r.y(S.vLigne), S.marche * S.ligne);
    poser('poignee-stop', place.droite, r.y(S.vStop), S.marche * S.stop);
    poser('lumiere', r.x(S.lumiere - 0.5), Math.min(r.horizon() + 12 * place.e, place.bas - 26 * place.e), S.autre * S.ouvert); // prettier-ignore
    poser('instant', r.x(S.lumiere - 0.5), r.haut() - 6 * place.e, S.autre * S.ouvert);
    const b = d.bougies.at(-1);
    poser('voix', r.x(d.bougies.length - 1), b ? r.y(b.h) : 0, 1);
  };

  const boucle = (maintenant: number) => {
    if (Number.isNaN(zero)) zero = maintenant;
    const t = maintenant - zero;
    const bouge = !horloge.repos() || sale;
    sale = false;
    horloge.avance(t);
    const vit = !o.calme() && S.eau > 0.01;
    if (ctx && net && (bouge || (vit && t - peinte >= SOUFFLE_MS * (1 + finesse)))) {
      peindre(ctx, net, { S, p: place, d, t: o.calme() ? 0 : t / 1000, clair: o.clair(), dpr: toile.width / place.l, finesse }); // prettier-ignore
      nommer();
      peinte = t;
      if (bouge && t > OUVERTURE_MS && t - avant < 400) {
        ecarts.push(t - avant);
        if (ecarts.length > 24) ecarts.shift();
        finesse = Math.max(finesse, allegement(ecarts));
        racine.dataset['finesse'] = String(finesse);
      }
    }
    avant = t;
    image = requestAnimationFrame(boucle);
  };

  // ---- the pictures
  const bougiesDe = (m: VueDuMatin) => [...m.bougies, ...(m.encours ? [m.encours] : [])].map((b) => bougie(b)); // prettier-ignore
  const prisesDe = (m: VueDuMatin): readonly PriseVue[] => (m.prise ? [...m.tours, m.prise] : m.tours); // prettier-ignore
  const jourA = (k: number) => 0.3 + (0.6 * k) / 16;
  const NUIT: Partial<Etat> = {
    nappe: 0,
    marche: 0,
    autre: 0,
    badge: 0,
    avis: 0,
    tenue: 0,
    ouvert: 0,
  };
  /** The candles come in one by one, the first time he sees a market. */
  const lever = () =>
    d.bougies.forEach((b, i) => {
      b.e = 0;
      horloge.vit(520, (x) => { b.e = x; }, { ease: doux, retard: 200 + i * 30, cle: `bougie-${i}` }); // prettier-ignore
    });
  const montrer = (m: VueDuMatin, neuf: boolean) => {
    d.bougies = bougiesDe(m);
    d.prises = prisesDe(m);
    d.instant = null;
    if (neuf) lever();
  };

  const pose = (t: Tableau) => {
    const de = ici;
    ici = t;
    const change = de?.scene !== t.scene;
    const marcheVue = de && 'matin' in de ? de.matin.n : -1;
    switch (t.scene) {
      case 'seuil':
        va({ ...NUIT, lampes: t.eteint ? 0 : 1, fils: 0, eau: 1, hor: 0.7, aube: 0 }, t.eteint ? 1100 : 1300); // prettier-ignore
        break;
      case 'lac':
        // The water of the questions: high, wide, lit from the first one, the strings he has laid and the ones to come.
        va({ ...NUIT, nappe: 1, lampes: 0, fils: 1, unis: 0, eau: 1, hor: 0.42, aube: 0.42 + 0.3 * (d.certitudes.filter(Boolean).length / Math.max(1, d.certitudes.length)) }, change ? 1100 : 700); // prettier-ignore
        break;
      case 'souffle':
        va({ ...NUIT, nappe: 0.6, lampes: 0, fils: 1, eau: 1, hor: 0.62, aube: 0.3 }, 1000);
        va({ unis: 1 }, 1500, aise, 250);
        break;
      case 'marche':
        if (change || marcheVue !== t.matin.n) {
          montrer(t.matin, true);
          Object.assign(S, { x0: -1, x1: 33.5, ligne: 0, stop: 0, heure: 0 });
          cadrer([], 1);
          va({ fils: 0 }, 500);
          va({ ...NUIT, lampes: 0, hor: 0.86, eau: 0.75, aube: 0.3, marche: 1, prix: 1 }, 1000);
        }
        if (t.avis) {
          Object.assign(S, { pente: t.avis.pente });
          va({ avis: 1 }, 900);
          va({ doute: 1 - t.avis.sur }, 260, doux);
        } else va({ avis: 0 }, 300);
        break;
      case 'plan': {
        if (de?.scene !== 'plan' || marcheVue !== t.matin.n) {
          montrer(t.matin, marcheVue !== t.matin.n);
          va({ fils: 0 }, 500);
          va({ ...NUIT, lampes: 0, hor: 0.88, eau: 0.75, marche: 1, prix: 1, aube: 0.3, x0: 0, x1: 48 }, 1000); // prettier-ignore
          if (!de || !('plan' in de)) S.vLigne = t.plan.ligne;
        }
        const { ligne, stop, heure } = t.plan;
        horloge.oublie('s-vLigne');
        S.vLigne = ligne;
        if (stop !== null) S.vStop = stop;
        if (heure !== null && S.heure < 0.01) S.vHeure = heure;
        va({ ligne: 1, stop: stop === null ? 0 : 1, heure: heure === null ? 0 : 1 }, 420);
        if (heure !== null) va({ vHeure: heure }, 700);
        va({ ouvert: t.tout ? 1 : 0 }, 700);
        cadrer([ligne, stop], change ? 900 : 220);
        break;
      }
      case 'seance':
      case 'bilan': {
        const m = t.matin;
        if (change && de?.scene !== 'seance') montrer(m, false);
        d.prises = prisesDe(m);
        Object.assign(S, { vLigne: m.plan?.ligne ?? 0, vHeure: { 11: 8, 12: 12, 13: 16 }[m.plan?.heure ?? 13] }); // prettier-ignore
        va({ vStop: (t.scene === 'seance' ? m.prise?.stop : undefined) ?? m.plan?.stop ?? 0 }, 400); // prettier-ignore
        const tenu = t.scene === 'bilan' ? t.tenu : null;
        va({ nappe: 0, fils: 0, lampes: 0, avis: 0, autre: 0, badge: 0 }, 400);
        va({ marche: 1, hor: 0.88, eau: 0.75, ligne: 1, stop: 1, heure: 1, prix: 1, x0: 0, x1: 48 }, change ? 900 : 400); // prettier-ignore
        va({ ouvert: t.scene === 'seance' && !m.prise && m.tours.length === 0 ? 1 : 0, tenue: tenu ? 1 : 0, aube: tenu === null ? jourA(m.k) : tenu ? 1 : 0.55 }, tenu === null ? 600 : 1600); // prettier-ignore
        if (change) cadrer([m.plan?.ligne, m.plan?.stop, m.prise?.stop]);
        break;
      }
      case 'instant': {
        const i = t.instant;
        if (change) {
          d.bougies = i.bougies.map((b) => bougie(b));
          d.prises = [];
          d.instant = i;
          const n = place.l > 700 ? 40 : 21;
          Object.assign(S, { x1: i.sortieA + 1, x0: Math.max(-1, i.sortieA + 1 - n), lumiere: t.rang, vHeure: 16, heure: 0, ligne: 0, stop: 0 }); // prettier-ignore
          cadrer([i.ligne, i.stop], 1, S.x0);
          lever();
          va({ nappe: 0, fils: 0, lampes: 0, avis: 0, tenue: 0, badge: 0 }, 300);
          va({ marche: 1, autre: 1, prix: 0, aube: 0.5, hor: 0.82, eau: 0.75 }, 900);
        }
        if (t.tient) {
          horloge.oublie('s-lumiere');
          S.lumiere = t.rang;
          va({ ouvert: 1 }, 500);
        } else {
          va({ lumiere: i.sortieA + 1 }, 900);
          va({ ouvert: 0 }, 500);
        }
        break;
      }
      case 'objectifs':
        va({ ...NUIT, fils: 0, lampes: 0, ligne: 0, stop: 0, heure: 0, prix: 0, hor: 0.5, eau: 1, aube: 0.4 }, 900); // prettier-ignore
        break;
      case 'badge':
        Object.assign(d, { rayons: t.rayons, acquis: t.acquis, gagne: t.gagne });
        va({ ...NUIT, fils: 0, lampes: 0, ligne: 0, stop: 0, heure: 0, prix: 0, badge: 1, hor: 0.78, eau: 1 }, 700); // prettier-ignore
        if (change) Object.assign(S, { leve: 0, mue: 0 });
        va({ leve: t.gagne ? 1 : 0.5, aube: t.gagne ? 1 : 0.45 }, 2400, aise, 250);
        va({ mue: 1 }, 2600, aise, 800);
        break;
    }
    sale = true;
  };

  image = requestAnimationFrame(boucle);
  return {
    pose,
    certitudes(c) {
      d.certitudes = c;
      sale = true;
    },
    fils: (la) => va({ fils: la ? 1 : 0 }, 500),
    passe(chemin, matin, vite, fin) {
      const pas = Math.max(180, chemin.length * (vite ? 70 : 165));
      let fait = 0;
      const marcher = ([k, de, a]: Chemin[number], x: number) => {
        const i = NEUF + k;
        const b = (d.bougies[i] ??= { o: de, h: de, l: de, c: de, e: 1 });
        b.c = de + (a - de) * x;
        b.h = Math.max(b.h, b.c);
        b.l = Math.min(b.l, b.c);
      };
      const finir = () => {
        d.bougies = bougiesDe(matin);
        const { plan, prise } = matin;
        cadrer([plan?.ligne, plan?.stop, prise?.stop], 500);
        fin();
      };
      if (chemin.length === 0) return finir();
      horloge.vit(pas, (x) => {
        const u = x * chemin.length;
        while (fait < Math.floor(u) && fait < chemin.length) marcher(chemin[fait++]!, 1);
        if (fait < chemin.length) marcher(chemin[fait]!, u - fait);
      }, { ease: droit, cle: 'passe', fin: finir }); // prettier-ignore
    },
    prixA: (y) => r.prixA(y - racine.getBoundingClientRect().top),
    rangA: (x) => r.rangA(x - racine.getBoundingClientRect().left) + 0.5,
    apres: (ms, fin, cle) => horloge.attends(ms, fin, cle),
    mesurer,
    fini() {
      cancelAnimationFrame(image);
      // The device takes its memory back at once: a page of the app never keeps two images.
      for (const t of [toile, net?.canvas]) if (t) [t.width, t.height] = [1, 1];
    },
  };
}
