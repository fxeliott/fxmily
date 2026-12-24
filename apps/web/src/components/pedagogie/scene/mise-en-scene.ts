import type { Certitude } from '@/lib/pedagogie/etats';
import type { NiveauDuDessin } from '@/lib/pedagogie/dessin-de-certitude';
import type { LieuDuGraphique } from '@/lib/pedagogie/lieux';

import type { Ancre, Cordes, Lieu } from './acteurs/cordes';
import type { Horloge } from './horloge';

/**
 * What the strings do on each screen of a question. The words, the answers and their state belong to React ; these only read
 * where they stand in the page and move the image to them. Nothing here is needed to answer: without it, every word and
 * every control is there.
 */
export interface Boite {
  readonly x: number;
  readonly y: number;
  readonly l: number;
  readonly h: number;
}
export type Pose = readonly [x: number, y: number, opacite: number];
export interface Regie {
  readonly horloge: Horloge;
  readonly cordes: Cordes;
  /** Where something of the page stands on the stage, now. */
  readonly boite: (e: Element) => Boite;
  /** An element of the stage, held at a place at each image ; `null` gives it back. */
  readonly place: (e: HTMLElement, lieu: (() => Pose | null) | null) => void;
  /** The piece of the thread that is this question. */
  readonly segment: (i: number) => Ancre | null;
  readonly calme: () => boolean;
  /** Where the halo looks. */
  readonly regarde: (lieu: (() => readonly [number, number]) | null) => void;
}

/** Where a level of the chart, or the foot of a candle, stands on the stage. */
const champ = (r: Regie, racine: Element): Boite | null => {
  const e = racine.querySelector('.fx-graphique-champ');
  const b = e ? r.boite(e) : null;
  return b && b.h > 0 ? b : null;
};
const surLieu =
  (r: Regie, racine: Element, l: LieuDuGraphique): Lieu =>
  () => {
    const c = champ(r, racine);
    if (!c) return null;
    const y = c.y + (l.y / 100) * c.h + (l.x === null ? 0 : 5);
    // A price has no edge: its level crosses the whole room, or stops where the words begin beside the chart.
    if (l.x === null) {
      const salle = racine.closest('.fx-salle');
      const large = salle ? r.boite(salle).l : c.x + c.l;
      const figure = r.boite(racine.querySelector('.fx-graphique') ?? racine);
      const droite = figure.x + figure.l;
      return { x0: 0, x1: droite < large * 0.75 ? droite : large, y };
    }
    const x = c.x + (l.x / 100) * c.l;
    return { x0: x - 26, x1: x + 26, y };
  };
/** An answer rests on its string: the foot of its line, from edge to edge. */
const souslaLigne =
  (r: Regie, e: Element): Lieu =>
  () => {
    const b = r.boite(e);
    return b.l > 0 ? { x0: b.x, x1: b.x + b.l, y: b.y + b.h - 1 } : null;
  };

export interface Reponses {
  /** What holds the chart and the lines of the answers. */
  readonly racine: Element;
  /** The lines, by the rank of the bank. */
  readonly rangs: ReadonlyMap<number, HTMLElement>;
  readonly lieux: readonly LieuDuGraphique[] | null;
}
const nomDe = (k: number) => `r${k}`;
const cordeDe = (r: Regie, q: Reponses, k: number): Lieu | null => {
  const l = q.lieux?.[k];
  if (l) return surLieu(r, q.racine, l);
  const e = q.rangs.get(k);
  return e ? souslaLigne(r, e) : null;
};
const rangsDe = (q: Reponses): number[] =>
  q.lieux ? q.lieux.map((_, k) => k) : [...q.rangs.keys()];
/** Two names of places that would touch are held apart: each keeps its own 44 px under the finger. */
export function ecarter(ys: readonly number[], ecart: number): number[] {
  const ordre = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let tour = 0; tour < 8; tour++)
    for (let j = 1; j < ordre.length; j++) {
      const manque = ecart - (ordre[j]!.y - ordre[j - 1]!.y);
      if (manque <= 0) continue;
      ordre[j - 1]!.y -= manque / 2;
      ordre[j]!.y += manque / 2;
    }
  const rendus = [...ys];
  for (const { y, i } of ordre) rendus[i] = y;
  return rendus;
}
/** A box of the field, in its pixels. */
export type Bande = readonly [gauche: number, haut: number, droite: number, bas: number];
const seTouchent = (a: Bande, b: Bande) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
/** What a finger needs ; the least stem between a candle and its name ; what stays free around a name. */
const DOIGT = 44;
const TIGE = 14;
const AUTOUR = 2;
/** How far a name may leave the field, whose edges hold no candle. */
const DEHORS = 10;
/**
 * Where the names of the candles stand, their middles in the pixels of the field: each as near as it can to the foot of its
 * own candle, or to its top, on no candle, its 44 px apart from those of the others. One candle a column: the stem that
 * ties a name to its own crosses none. `null` when it finds no place.
 */
export function nommerLesBougies(
  noms: readonly { readonly la: Bande; readonly l: number; readonly h: number }[],
  bougies: readonly Bande[],
  champ: { readonly l: number; readonly h: number },
): readonly (readonly [x: number, y: number] | null)[] {
  const pris: Bande[] = [];
  return noms.map(({ la, l, h }) => {
    if (l === 0) return null;
    const centre = (la[0] + la[2]) / 2;
    const doigt = Math.max(DOIGT, l) / 2;
    let mieux: { cout: number; x: number; y: number } | null = null;
    for (const sens of [1, -1])
      for (let d = 0; d <= l / 2 - 6; d += 3)
        for (const cote of d === 0 ? [1] : [1, -1]) {
          const x = Math.max(doigt - DEHORS, Math.min(champ.l + DEHORS - doigt, centre + cote * d));
          // Held too far aside by the edge, it would no longer hang from its candle.
          if (Math.abs(x - centre) > l / 2 - 4) continue;
          const depart = sens > 0 ? la[3] + TIGE + h / 2 : la[1] - TIGE - h / 2;
          let y = depart;
          for (;;) {
            const mot: Bande = [x - l / 2 - AUTOUR, y - h / 2 - AUTOUR, x + l / 2 + AUTOUR, y + h / 2 + AUTOUR]; // prettier-ignore
            const main: Bande = [x - doigt, y - DOIGT / 2, x + doigt, y + DOIGT / 2];
            const bougie = bougies.find((b) => seTouchent(mot, b));
            const autre = pris.find((b) => seTouchent(main, b));
            if (!bougie && !autre) break;
            const [gene, moitie] = bougie ? [bougie, h / 2 + AUTOUR] : [autre!, DOIGT / 2];
            y = sens > 0 ? gene[3] + moitie + 0.01 : gene[1] - moitie - 0.01;
          }
          if (y - h / 2 < 0 || y + h / 2 > champ.h + DEHORS) continue;
          // Under its candle first, where its string is ; right under it rather than aside.
          const cout = Math.abs(y - depart) + d * 0.4 + (sens > 0 ? 0 : 8);
          if (!mieux || cout < mieux.cout) mieux = { cout, x, y };
        }
    if (!mieux) return null;
    const { x, y } = mieux;
    pris.push([x - doigt, y - DOIGT / 2, x + doigt, y + DOIGT / 2]);
    return [x, y];
  });
}
/** Between the edge of the market and the name of a level. */
const ECART_NOM = 6;
/**
 * The names of the places, on the chart and never on its market: a level's at the right of the field, which leaves the room
 * of the widest one (`--fx-q-marge`) ; a candle's hung from its own, where no other stands.
 */
export function poserLesNoms(r: Regie, q: Reponses, noms: readonly HTMLElement[]): () => void {
  const lieux = q.lieux ?? [];
  const figure = q.racine.querySelector<HTMLElement>('.fx-graphique');
  const poses = new Map<HTMLElement, string>();
  /** Written only when it changes: a style written at each image would be read again at each image. */
  const ecrire = (e: HTMLElement | null, valeurs: Readonly<Record<string, number>>) => {
    const lu = JSON.stringify(valeurs);
    if (!e || poses.get(e) === lu) return;
    poses.set(e, lu);
    for (const [nom, v] of Object.entries(valeurs)) e.style.setProperty(nom, `${v}px`);
  };
  const garderLaMarge = () => {
    const large = Math.max(0, ...noms.map((e, k) => (lieux[k]?.x === null ? e.offsetWidth : 0)));
    if (large > 0) ecrire(figure, { '--fx-q-marge': large + ECART_NOM });
  };
  garderLaMarge();
  let [vu, places]: [string, ReturnType<typeof nommerLesBougies>] = ['', []];
  const pres = (c: Boite, k: number): Pose => {
    const { rang, bougies } = lieux[k]!.parmi!;
    const mots = noms.map((e) => (e.firstElementChild as HTMLElement | null) ?? e);
    const lu = [c.l, c.h, ...mots.flatMap((e) => [e.offsetWidth, e.offsetHeight])].map(Math.round).join(' '); // prettier-ignore
    const bandes = bougies.map(
      (b): Bande => [
        ((b.x - b.demi) / 100) * c.l,
        (b.haut / 100) * c.h,
        ((b.x + b.demi) / 100) * c.l,
        (b.bas / 100) * c.h,
      ],
    );
    const la = bandes[rang]!;
    if (lu !== vu) {
      vu = lu;
      places = nommerLesBougies(
        mots.map((e, i) => ({
          la: bandes[lieux[i]!.parmi!.rang]!,
          l: e.offsetWidth,
          h: e.offsetHeight,
        })),
        bandes,
        c,
      );
    }
    const demi = mots[k]!.offsetHeight / 2;
    const centre = (la[0] + la[2]) / 2;
    const [x, y] = places[k] ?? [centre, la[3] + TIGE + demi];
    const dessous = y > la[3];
    noms[k]!.dataset['tige'] = dessous ? 'dessous' : 'dessus';
    ecrire(noms[k]!, {
      '--fx-q-tige-x': Math.round(centre - x),
      '--fx-q-tige-y': demi,
      '--fx-q-tige': Math.max(0, Math.round(dessous ? y - demi - la[3] : la[1] - y - demi)),
    });
    return [c.x + x, c.y + y, 1];
  };
  noms.forEach((e, k) => {
    const l = lieux[k];
    r.place(
      e,
      l
        ? () => {
            const c = champ(r, q.racine);
            if (!c) return null;
            if (l.parmi) return pres(c, k);
            garderLaMarge();
            const ys = ecarter(
              lieux.map((x) => c.y + (x.y / 100) * c.h),
              DOIGT,
            );
            return [c.x + c.l + ECART_NOM + e.offsetWidth / 2, ys[k]!, 1];
          }
        : null,
    );
  });
  return () => {
    noms.forEach((e) => r.place(e, null));
    figure?.style.removeProperty('--fx-q-marge');
  };
}

/** The question: a string is drawn under each answer, or along each place of the chart. */
export function mettreLesReponses(r: Regie, q: Reponses, choisie: number | null): void {
  const ici = rangsDe(q);
  r.cordes.eteins(ici.map(nomDe));
  r.cordes.perle.montre(0, 200);
  r.regarde(null);
  ici.forEach((k, rang) => {
    const c = r.cordes.corde(nomDe(k));
    const lieu = cordeDe(r, q, k);
    const mienne = k === choisie;
    // Back from how sure he is: his own string goes home, the others come back to it.
    const revient = mienne && c.etat.o > 0.5 && c.ou() !== null;
    c.suit(lieu, revient ? 700 : 0);
    if (!revient) c.pose({ o: 0, amp: 0, sag: 0, chute: 0, tenu: 1, bleu: 0, long: 0, ep: 1.4 });
    c.mene({ long: 1, amp: 0, tenu: 1 }, 900, revient ? 0 : 200 + rang * 90);
    c.mene({ o: mienne ? 1 : q.lieux ? 0.62 : 0.34, bleu: mienne ? 1 : 0 }, 500, 200 + rang * 90);
  });
}
/** Another answer taken on the same screen: its string lights, the others wait. */
export function marquer(r: Regie, q: Reponses, choisie: number | null): void {
  for (const k of rangsDe(q)) {
    const mienne = k === choisie;
    r.cordes.corde(nomDe(k)).mene({ o: mienne ? 1 : q.lieux ? 0.62 : 0.34, bleu: mienne ? 1 : 0 }, 260); // prettier-ignore
  }
}
/** The mouse is on an answer: its string says so. */
export function effleurer(r: Regie, q: Reponses, k: number, choisie: number | null, oui: boolean) {
  if (k === choisie) return;
  r.cordes
    .corde(nomDe(k))
    .mene({ o: oui ? 0.95 : q.lieux ? 0.62 : 0.34, bleu: oui ? 0.35 : 0 }, 220);
}

export interface Tendre {
  /** The hand is there: the light follows it, and says over which word it stands. */
  readonly tiens: (x: number) => number;
  /** Let go, or chosen another way: it settles on the word. */
  readonly pose: (n: number) => void;
  readonly fini: () => void;
}
/** How sure: he slides the light along his own string ; what he holds is straight, the rest trembles. */
export function mettreLaCertitude(
  r: Regie,
  q: Reponses,
  k: number,
  zone: HTMLElement,
  mots: readonly HTMLElement[],
  deja: number,
): Tendre {
  const { cordes, horloge } = r;
  const c = cordes.corde(nomDe(k));
  const { perle } = cordes;
  const ici = () => r.boite(zone);
  // Read in the sheet, which alone knows the screen: how far under its top the string runs.
  const y = () =>
    ici().y + (parseFloat(getComputedStyle(zone).getPropertyValue('--fx-q-corde')) || 52);
  const centre = (n: number) => {
    const b = r.boite(mots[n] ?? zone);
    return b.x + b.l / 2;
  };
  const debut = () => ici().x + 24;
  const ampleur = () => Math.max(14, Math.min(46, (ici().h - 44) * 0.42));
  cordes.eteins([nomDe(k)], 300);
  if (!c.ou()) c.suit(cordeDe(r, q, k));
  c.suit(() => {
    const b = ici();
    return b.l > 0 ? { x0: b.x, x1: b.x + b.l, y: y() } : null;
  }, 760);
  c.mene({ o: 1, sag: 0, long: 1 }, 400);
  let touchee = deja >= 0;
  Object.assign(perle, { tenue: false, y });
  perle.x = debut();
  perle.cible = deja >= 0 ? centre(deja) : debut();
  perle.grossit(1);
  perle.montre(1, 400, 420);
  r.regarde(() => [perle.x, y()]);
  // The string follows the light: written at each image, so it can never disagree with it.
  const suivre = () => {
    const b = ici();
    if (b.l > 0) {
      const p = Math.max(
        0,
        Math.min(1, (perle.x - centre(0)) / (centre(mots.length - 1) - centre(0) || 1)),
      );
      c.etat.amp = ampleur() * (1 - p) ** 1.5;
      c.etat.bleu = touchee ? 0.45 + 0.55 * p : 0.3;
      c.etat.tenu = p > 0.985 ? 1 : Math.max(0.02, Math.min(0.99, (perle.x - b.x) / b.l));
    }
    horloge.vit(1, () => undefined, { cle: 'tendre', fin: suivre });
  };
  c.mene({ amp: ampleur() }, 500, 250);
  horloge.vit(620, () => undefined, { cle: 'tendre', fin: suivre });
  // It shows once that it slides, then waits.
  if (deja < 0 && !r.calme())
    horloge.vit(1500, (x) => (perle.cible = debut() + Math.sin(x * Math.PI) * 46), { retard: 1200, cle: 'invite', ease: (x) => x }); // prettier-ignore
  const pres = (x: number) => {
    const d = mots.map((_, n) => Math.abs(centre(n) - x));
    return d.indexOf(Math.min(...d));
  };
  return {
    tiens(x) {
      horloge.oublie('invite');
      const b = ici();
      touchee = true;
      if (!perle.tenue) perle.grossit(1.25);
      perle.tenue = true;
      perle.cible = Math.max(b.x + 24, Math.min(b.x + b.l - 24, x));
      return pres(perle.cible);
    },
    pose(n) {
      horloge.oublie('invite');
      touchee = true;
      perle.tenue = false;
      perle.grossit(1);
      perle.cible = centre(n);
    },
    fini() {
      horloge.oublie('invite');
      horloge.oublie('tendre');
      perle.montre(0, 220);
      r.regarde(null);
    },
  };
}
/** His string leaves by the thread: it becomes the part of the test he has done. */
export function envoler(r: Regie, k: number, i: number): void {
  const c = r.cordes.corde(nomDe(k));
  const la = c.ou();
  if (!la) return;
  const v = r.cordes.corde(`v${i}`);
  v.suit(() => la);
  v.pose({ ...c.etat });
  c.pose({ o: 0 });
  v.suit(() => r.segment(i), 620);
  v.mene({ amp: 0, tenu: 1 }, 420);
  v.mene({ o: 0 }, 260, 560);
}

/** What his doubt looks like, once told: a certain line is straight. */
const TREMBLE: Readonly<Record<Certitude, number>> = { devine: 1, plutot: 0.4, certain: 0 };
const FORCE: Readonly<Record<Certitude, number>> = { devine: 0.2, plutot: 0.45, certain: 0.7 };
export type LigneTenue = { readonly dit: Certitude | null } | { readonly reussie: boolean };
const surPiste =
  (r: Regie, e: Element): Lieu =>
  () => {
    const b = r.boite(e);
    return b.l > 0 ? { x0: b.x, x1: b.x + b.l, y: b.y + b.h / 2 } : null;
  };
/** His answers, all together, one string each: before the send, how sure he was ; after, which ones let go. */
export function mettreLesLignes(
  r: Regie,
  pistes: readonly HTMLElement[],
  lignes: readonly LigneTenue[],
): void {
  const noms = pistes.map((_, i) => `t${i}`);
  r.cordes.eteins(noms);
  r.cordes.perle.montre(0, 200);
  r.cordes.sansBouts();
  r.regarde(null);
  pistes.forEach((e, i) => {
    const c = r.cordes.corde(noms[i]!);
    const l = lignes[i]!;
    const haut = Math.max(20, r.boite(e).h);
    if (c.etat.o < 0.05) {
      c.pose({ amp: 0, tenu: 1, chute: 0, sag: 0, long: 1, bleu: 0 });
      c.suit(() => r.segment(i) ?? surPiste(r, e)());
    }
    c.suit(surPiste(r, e), 800, i * 26);
    const vers =
      'reussie' in l
        ? { o: l.reussie ? 0.62 : 1, bleu: l.reussie ? 0.42 : 0, sag: l.reussie ? 0 : haut * 0.32, amp: 0, tenu: 1, ep: 1.6 } // prettier-ignore
        : { o: l.dit ? 1 : 0.3, bleu: l.dit ? FORCE[l.dit] : 0, amp: l.dit ? TREMBLE[l.dit] * haut * 0.4 : 0, tenu: l.dit ? 0.02 : 1, sag: 0, ep: 1.4 }; // prettier-ignore
    c.mene({ ...vers, chute: 0 }, 800, 180 + i * 26);
  });
}

export interface NiveauPose extends NiveauDuDessin {
  /** The answers of the test that were given with it, by their rank. */
  readonly rangs: readonly number[];
  readonly nom: HTMLElement;
}
/** The names of the levels, from the highest end down: two ends that meet push the lower name down. */
export function placerNiveaux(fins: readonly number[], ecart: number): number[] {
  const ordre = fins.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i);
  const rendus = [...fins];
  let avant = -Infinity;
  for (const { y, i } of ordre) rendus[i] = avant = Math.max(y, avant + ecart);
  return rendus;
}
/** The twelve gather by certainty on the blue line, then fall by what each certainty had promised for nothing. */
export function mettreLeMiroir(
  r: Regie,
  place: Element,
  niveaux: readonly NiveauPose[],
): () => void {
  const { cordes, horloge } = r;
  const noms = niveaux.flatMap((n) => n.rangs.map((i) => `t${i}`));
  cordes.eteins([...noms, 'plan']);
  cordes.perle.montre(0, 200);
  const plus = Math.max(0.15, ...niveaux.map((n) => n.chute));
  const cadre = () => {
    const b = r.boite(place);
    const l = Math.min(b.l, 720);
    const bout = Math.max(...niveaux.map((n) => n.nom.offsetWidth), 90);
    const pente = Math.min((b.h - 56) / plus, l * 0.8);
    return { x0: b.x + 2, x1: b.x + l - bout - 22, xn: b.x + l - bout, y: b.y + Math.max(20, (b.h - plus * pente) / 2 - 8), pente }; // prettier-ignore
  };
  const au =
    (d: number): Lieu =>
    () => {
      const c = cadre();
      return c.x1 > c.x0 ? { x0: c.x0, x1: c.x1, y: c.y + d } : null;
    };
  const chute = new Map<string, number>();
  niveaux.forEach((n) =>
    n.rangs.forEach((i, j) => {
      const c = cordes.corde(`t${i}`);
      const lieu = au((j - (n.rangs.length - 1) / 2) * 2.4);
      const de = c.ou();
      if (c.etat.o < 0.05 || !de) {
        c.pose({ o: 0, amp: 0, tenu: 1, sag: 0, chute: 0, bleu: 0, long: 1 });
        c.suit(lieu);
      } else c.suit(lieu, 900, i * 26);
      c.mene({ amp: 0, tenu: 1, sag: 0, bleu: 0, o: n.certitude === 'certain' ? 1 : n.certitude === 'plutot' ? 0.72 : 0.5, ep: 1.5 }, 800); // prettier-ignore
      // It falls, and settles after a breath: written in shares, so a screen that turns keeps it at its place.
      horloge.vit(1700, (x) => { chute.set(n.certitude, x); c.etat.chute = n.chute * cadre().pente * x || 0; }, { retard: 1400, cle: `t${i} tombe`, ease: (x) => 1 - (1 - x) ** 3 * Math.cos(x * 5.2) }); // prettier-ignore
    }),
  );
  const plan = cordes.corde('plan');
  plan.suit(au(0));
  plan.pose({ o: 0, bleu: 1, amp: 0, tenu: 1, sag: 0, chute: 0, ep: 1.6, long: 1 });
  plan.mene({ o: 1 }, 700, 850);
  const vu = { bout: 0, nom: 0 };
  horloge.vit(500, (x) => (vu.bout = x), { retard: 1000, cle: 'miroir bouts' });
  horloge.vit(600, (x) => (vu.nom = x), { retard: 2200, cle: 'miroir noms' });
  const fin = (n: NiveauPose) => {
    const c = cadre();
    return c.y + n.chute * c.pente * (chute.get(n.certitude) ?? 0);
  };
  const tenir = () => {
    // Once fallen, the place alone may still change: a phone turned, a letter grown.
    if (horloge.repos()) for (const n of niveaux) for (const i of n.rangs) cordes.corde(`t${i}`).etat.chute = n.chute * cadre().pente; // prettier-ignore
  };
  niveaux.forEach((n, i) => {
    cordes.bout(n.certitude, () => [cadre().x1, fin(n), vu.bout]);
    r.place(n.nom, () => {
      if (i === 0) tenir();
      const c = cadre();
      const ys = placerNiveaux(
        niveaux.map((x) => c.y + x.chute * c.pente),
        n.nom.offsetHeight + 4,
      );
      return [c.xn + n.nom.offsetWidth / 2, ys[i]!, vu.nom];
    });
  });
  r.regarde(() => [cadre().x1, cadre().y + plus * cadre().pente * 0.4]);
  return () => {
    cordes.sansBouts();
    for (const n of niveaux) r.place(n.nom, null);
    r.regarde(null);
  };
}

/** Why a question comes back: one string, that day's, let go then ready to be taken again. */
export function mettreLeRappel(r: Regie, place: Element): void {
  r.cordes.eteins(['rappel']);
  r.regarde(null);
  const c = r.cordes.corde('rappel');
  c.suit(() => {
    const b = r.boite(place);
    return b.l > 0 ? { x0: b.x, x1: b.x + b.l, y: b.y + b.h * 0.46 } : null;
  });
  c.pose({ o: 0, amp: 0, tenu: 1, sag: 0, chute: 0, bleu: 0, long: 0, ep: 1.8 });
  c.mene({ o: 1, bleu: 1, long: 1 }, 700, 60);
  c.mene({ sag: Math.min(90, r.boite(place).h * 0.3) }, 1500, 1300, (x) => 1 - (1 - x) ** 3 * Math.cos(x * 9)); // prettier-ignore
  // One life by name: what comes after the first waits for its end.
  r.horloge.vit(1, () => undefined, { retard: 1300, cle: 'rappel', fin: () => c.mene({ bleu: 0.12, o: 0.8 }, 900) }); // prettier-ignore
}

/** The correction: his string lets go, the right one lights ; right, his own does. */
export function mettreLaCorrection(
  r: Regie,
  q: Reponses,
  { choisie, bonne, reussie, posee }: { choisie: number | null; bonne: number | null; reussie: boolean; posee: boolean }, // prettier-ignore
): void {
  const ici = rangsDe(q);
  r.cordes.eteins(ici.map(nomDe));
  r.cordes.perle.montre(0, 200);
  r.regarde(null);
  for (const k of ici) {
    const c = r.cordes.corde(nomDe(k));
    const vive = c.etat.o > 0.5 && c.ou() !== null;
    c.suit(cordeDe(r, q, k), vive ? 760 : 0);
    if (!vive) c.pose({ o: 0, amp: 0, tenu: 1, sag: 0, chute: 0, long: 1, ep: 1.4, bleu: k === choisie && !posee ? 0.6 : 0 }); // prettier-ignore
    if (k === bonne) {
      c.mene({ o: 1, bleu: 1, amp: 0, tenu: 1, sag: 0 }, 800, reussie || posee ? 0 : 1300);
    } else if (k === choisie) {
      const pend = q.lieux ? 0 : 12;
      if (posee) c.mene({ o: 0.6, bleu: 0, amp: 0, tenu: 1, sag: pend }, 500);
      else {
        c.pose({ o: 1 });
        c.mene({ bleu: 0, o: 0.6 }, 700, 800);
        c.mene({ sag: pend }, 900, 800, (x) => 1 - (1 - x) ** 3 * Math.cos(x * 7));
        // A last shiver, all along it.
        r.horloge.vit(1400, (x) => { c.etat.tenu = x < 1 ? 0 : 1; c.etat.amp = x < 1 ? (1 - x) ** 2 * 15 : 0; }, { retard: 800, cle: 'lache', ease: (x) => x }); // prettier-ignore
      }
    } else c.mene({ o: q.lieux ? 0.3 : 0.18, bleu: 0, amp: 0, tenu: 1, sag: 0 }, 500);
  }
}
/** While a sentence is read, the string it speaks of comes forward. */
export function eclairer(
  r: Regie,
  q: Reponses,
  vue: number | null,
  choisie: number | null,
  bonne: number | null,
): void {
  for (const k of rangsDe(q)) {
    const v = k === vue;
    const o = v ? 1 : k === bonne ? 0.8 : k === choisie ? 0.5 : q.lieux ? 0.3 : 0.18;
    r.cordes.corde(nomDe(k)).mene({ o, bleu: k === bonne ? (v || vue === null ? 1 : 0.55) : 0, ep: v ? 2 : 1.4 }, 420); // prettier-ignore
  }
}
