import {
  bougiesDe,
  type DonneesRiviere,
  fautesDeRiviere,
  type Jeu,
  NB_BONNES,
  NB_CARTES,
  NB_LAMPES,
  SANS_LIEU,
} from '@/lib/pedagogie/scene-juges/riviere';

import type { FaireActeur, Kit } from '../kit';

/**
 * One night by the water. Five lamps on the far bank, one for each help he leans on, and what they do to the water. His own
 * hand puts them out ; what is left is a line of light, his, and what he sees by himself: a ring on the water, then a market
 * with nobody on it.
 *
 * Everything is drawn from the clock, never from the image before: any instant can be painted alone. The water is a canvas,
 * every name and every button stands on the stage. The words, the candles and the part each moment plays come from the card.
 */

/** Where each lamp stands on the bank, from 0 to 1, how high, how large ; and on a short stage, where each name needs room. */
const LAMPES = [
  { x: 0.08, h: 0.46, court: [0.08, 0.28], t: 1 },
  { x: 0.28, h: 0.8, court: [0.26, 0.82], t: 0.9 },
  { x: 0.5, h: 1.02, court: [0.5, 1.02], t: 1.3 },
  { x: 0.73, h: 0.7, court: [0.77, 0.78], t: 0.9 },
  { x: 0.92, h: 0.4, court: [0.92, 0.22], t: 1 },
] as const;
const MILIEU = 2;
/** The order they light up in. */
const TOUR_LAMPES = [2, 1, 3, 0, 4] as const;
/** Alone by the water: how long before something moves, the first time, then after a throw at random. */
const [ATTENTE, ENCORE] = [4200, 3000];
/** What the last gesture says stays this long before the whole of it is said. */
const LIRE = 2600;
const TAU = Math.PI * 2;

type Couleur = readonly [number, number, number];
/** Numbers, because a light stands anywhere between two of them. */
const THEMES = {
  sombre: {
    vif: [232, 240, 255],
    bleu: [84, 146, 255],
    gris: [150, 164, 198],
    coeur: [255, 255, 255],
    ciel: [26, 52, 116],
    fond: [14, 28, 66],
    tete: [226, 236, 255],
    dos: [8, 16, 40],
    lueur: [
      [0, 1],
      [0.07, 0.62],
      [0.2, 0.26],
      [0.48, 0.075],
      [1, 0],
    ],
  },
  clair: {
    vif: [37, 99, 235],
    bleu: [59, 130, 246],
    gris: [92, 104, 132],
    coeur: [37, 99, 235],
    ciel: [96, 140, 226],
    fond: [96, 140, 226],
    tete: [30, 78, 190],
    dos: [255, 255, 255],
    lueur: [
      [0, 0.5],
      [0.12, 0.3],
      [0.36, 0.1],
      [1, 0],
    ],
  },
} as const satisfies Record<string, Record<string, Couleur | readonly (readonly number[])[]>>;

const borne = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mel = (a: number, b: number, x: number) => a + (b - a) * x;
const mix = (a: Couleur, b: Couleur, x: number): Couleur => [
  mel(a[0], b[0], x),
  mel(a[1], b[1], x),
  mel(a[2], b[2], x),
];
const encre = (c: Couleur, a: number) =>
  `rgba(${c.map((v) => Math.round(v)).join()},${a < 0.002 ? 0 : a.toFixed(3)})`;
const hexa = (t: string): Couleur => {
  const n = parseInt(t.replace('#', ''), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** The same chance at every image. */
const has = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Half the room a name takes on the stage: close enough to keep it inside. */
const demi = (texte: string, large: boolean) => (texte.length * (large ? 8.4 : 7.2)) / 2;

/** Everything that moves, and where it stands when a moment does not ask for it. */
const REPOS = {
  /** The horizon, from the top of the stage to its foot ; the water, the bank. */
  hz: 0.46, eau: 1, quai: 1,
  /** The fish, and how much it shows without a lamp. */
  poisson: 0, vu: 0,
  /** The one who fishes for him ; his own line: there, thrown, its ring, and how wide it goes once he is alone. */
  peche: 0, ligne: 0, jet: 0, onde: 0, ample: 0,
  /** The two lines of the two members, and their names. */
  a: 0, b: 0, mA: 0,
  cartes: 0,
  /** The market: how much of it has risen, how bright ; its name, what he read in it. */
  marche: 0, force: 1, mM: 0, mL: 0,
  /** The names of what may leave ; the last lamp. */
  rP: 0, rR: 0, rF: 0, regard: 0,
}; // prettier-ignore
type Etat = typeof REPOS;
const TABLEAUX: Readonly<Record<Jeu, Partial<Etat>>> = {
  allume: { poisson: 1 },
  eteint: { poisson: 1 },
  lance: { hz: 0.4 },
  part: { hz: 0.4, poisson: 1, vu: 0.95, peche: 1, ligne: 1, jet: 1, onde: 0.5 },
  copie: { hz: 0.5, a: 1, b: 0.62, mA: 1 },
  trois: { hz: 0.3, cartes: 1 },
  lit: { hz: 0.74, marche: 1, mM: 1 },
  ecrit: { hz: 0.42, ligne: 1, jet: 1, onde: 0.6 },
  regard: { hz: 0.72, marche: 1, force: 0.34, regard: 1 },
};
/** A lamp: lit, its post, its name. A card: there, held by his line, sinking. */
const LAMPE = { f: 0, p: 1, n: 0 };
const CARTE = { c: 1, l: 0, s: 0 };

export const acteur: FaireActeur = (kit: Kit) => {
  const fautes = fautesDeRiviere(kit.donnees);
  if (fautes.length > 0) throw new Error(`riviere : ${fautes.join(' ; ')}`);
  const D = kit.donnees as unknown as DonneesRiviere;
  const { vit, temps, doux, aise, droit, large, cadre, reponses } = kit;
  const B = bougiesDe(D.marche);
  const HAUT = Math.max(...B.map((b) => b.h));
  const BAS = Math.min(...B.map((b) => b.l));

  const S: Etat = { ...REPOS, quai: 0 };
  const lampes = LAMPES.map(() => ({ ...LAMPE }));
  const cartes = D.cartes.map(() => ({ ...CARTE }));
  /** Where the fish swims and how far ; where his line rests, on the stage from 0 to 1. */
  const nageur = { x: 0.5, y: 0.5, a: 0.34 };
  const pose = { x: 0.3, y: 0.7 };
  let jeu: Jeu = 'allume';
  /** Since when the water moves somewhere, null while it does not ; and that he has thrown there. */
  let bouge: number | null = null;
  let vu = false;
  let rates = 0;
  let chutes: { readonly x: number; readonly y: number; readonly d: number }[] = [];
  /** The cards he has touched, in his order. */
  let touchees: number[] = [];
  /** The market may be touched ; his line stands on a candle, whatever the size of the stage. */
  let montrable = false;
  let surBougie = false;
  let clair = kit.clair();

  const mener = <T extends Record<string, number>>(
    o: T,
    cle: string,
    vers: Partial<T>,
    ms: number,
    { retard = 0, ease = aise }: { retard?: number; ease?: typeof aise } = {},
  ) => {
    for (const k of Object.keys(vers) as (keyof T & string)[]) {
      const a = vers[k] as number;
      let de: number | null = null;
      vit(
        ms,
        (x) => {
          de ??= o[k]!;
          o[k] = mel(de, a, x) as T[typeof k];
        },
        { cle: `riviere-${cle}-${k}`, retard, ease },
      );
    }
  };
  type Regle = Parameters<typeof mener>[4];
  const va = (vers: Partial<Etat>, ms = 900, regle?: Regle) => mener(S, 's', vers, ms, regle);
  const vaLampe = (i: number, vers: Partial<typeof LAMPE>, ms = 900, regle?: Regle) =>
    mener(lampes[i]!, `l${i}`, vers, ms, regle);
  const vaCarte = (i: number, vers: Partial<typeof CARTE>, ms = 900, regle?: Regle) =>
    mener(cartes[i]!, `c${i}`, vers, ms, regle);
  /** Later, once ; the same name again takes its place. */
  const puis = (ms: number, cle: string, fin: () => void) =>
    vit(1, () => undefined, { retard: ms, cle: `riviere-puis-${cle}`, fin });
  /** Time to read, never time to look at: reduced motion does not shorten it. */
  const lisible = (cle: string, fin: () => void) => {
    const but = temps() + LIRE;
    const attendre = () =>
      temps() >= but ? fin() : puis(kit.calme() ? 0 : but - temps(), cle, attendre);
    attendre();
  };
  const personne = () => undefined;
  const SUITES = ['noir', 'plouf', 'dit', 'range', 'bouge', 'trois', 'ligne'] as const;

  // ---- The places
  /** What the words leave to the image: letters twice as large make a tall phone a short stage. */
  const reste = () => cadre().b - cadre().h;
  const court = () => !large() && (kit.hauteur() < 700 || reste() < 230);
  const lieu = () => {
    const c = cadre();
    const h = c.h + (large() ? 0 : 10);
    const H = Math.max(40, c.b - h);
    // Five names to touch need height: on the shortest stage the water steps down for them.
    const hz = jeu === 'eteint' && !large() ? Math.max(S.hz, mel(0.46, 0.76, borne((230 - H) / 80))) : S.hz; // prettier-ignore
    return {
      ...c, h, H,
      L: c.d - c.g,
      yh: h + H * hz,
      l: kit.largeur(),
      k: large() ? 1.5 : Math.min(1, kit.hauteur() / 780),
    }; // prettier-ignore
  };
  type Lieu = ReturnType<typeof lieu>;
  const enEau = (l: Lieu, p: number) => l.yh + (l.b - l.yh) * p;
  const lampe = (l: Lieu, i: number) => {
    const { x: ample, h, court: serre } = LAMPES[i]!;
    // Twice as large, the letters take a third of a tall phone: the lamps close up as the stage goes down, never at once.
    const f = court() ? 1 : large() ? 0 : borne((420 - reste()) / 40);
    const [x, u] = [mel(ample, serre[0], f), mel(h, serre[1], f)];
    return {
      x: l.g + l.L * x,
      y: l.yh - (l.yh - l.h - 14 * l.k) * u + (u > 1 ? 4 : 0),
    };
  };
  const rond = (l: Lieu) => [l.g + l.L * 0.3, enEau(l, 0.5)] as const;
  const auPrix = (l: Lieu, v: number) =>
    mel(l.yh - 8 * l.k, l.h + 34 * l.k, (v - BAS) / (HAUT - BAS));
  const auJour = (l: Lieu, i: number) => l.g + l.L * (0.02 + (0.9 * (i + 0.5)) / B.length);
  const deLaLigne = (l: Lieu) => [l.g + l.L * pose.x, l.h + l.H * pose.y] as const;
  const poserLigne = (l: Lieu, x: number, y: number) => {
    pose.x = (x - l.g) / l.L;
    pose.y = (y - l.h) / l.H;
  };

  // ---- What is touched, in the order it is read
  const bLampes = D.lampes.map((x, i) =>
    kit.bouton('', { genre: 'zone', nom: `${D.gestes.eteindre} : ${x.nom}`, touche: () => eteindre(i) }),
  ); // prettier-ignore
  const bEau = kit.bouton('', { genre: 'zone', nom: D.gestes.eau, touche: lancer });
  const bRond = kit.bouton('', {
    genre: 'zone',
    nom: D.gestes.rond,
    touche: () => lancer(...rond(lieu())),
  });
  const bMarche = kit.bouton('', { genre: 'zone', nom: D.gestes.marche, touche: montrer });
  const bCartes = D.cartes.map((c, i) => kit.bouton(c.nom, { touche: () => prendre(i) }));
  // The buttons of the engine stay on one line ; two columns of cards on a phone need two: they are found once, by their kind.
  const pilules = [
    ...(kit.svg.parentElement?.querySelectorAll<HTMLElement>(
      '.fx-scene-bouton[data-genre="mot"]',
    ) ?? []),
  ].slice(-NB_CARTES);
  let habit = '';
  function habiller(l: Lieu) {
    const s = `${large()} ${court()} ${Math.round(l.L)}`;
    if (s === habit) return;
    habit = s;
    for (const e of pilules)
      Object.assign(e.style, {
        whiteSpace: 'normal',
        textWrap: 'balance',
        lineHeight: '1.16',
        width: 'max-content',
        maxWidth: `${Math.round(l.L / 2 - 10)}px`,
        letterSpacing: '-0.01em',
        padding: large() ? '12px 24px' : court() ? '4px 10px' : '6px 11px',
        minHeight: large() ? '58px' : '46px',
        borderRadius: large() ? '29px' : '23px',
        fontSize: large() ? '18px' : court() ? '14px' : '',
      });
  }

  const noms = D.lampes.map((x) => kit.etiquette(x.nom));
  const N = {
    riviere: kit.etiquette(D.noms.riviere),
    poisson: kit.etiquette(D.noms.poisson),
    pecheur: kit.etiquette(D.noms.pecheur),
    premier: kit.etiquette(D.noms.premier),
    second: kit.etiquette(D.noms.second),
    marche: kit.etiquette(D.noms.marche, 'gris'),
    regard: kit.etiquette(D.noms.regard),
  };
  const lus = [kit.etiquette(''), kit.etiquette('')] as const;

  // ---- His hand
  const eteintes = new Set<number>();
  function eteindre(i: number) {
    if (jeu !== 'eteint' || eteintes.has(i)) return;
    eteintes.add(i);
    bLampes[i]!.etat('inactif');
    vaLampe(i, { f: 0 }, 620, { ease: doux });
    vaLampe(i, { n: 0.34 }, 620);
    kit.dit(D.lampes[i]!.dit);
    if (eteintes.size < NB_LAMPES) return;
    kit.garde('noir', 1);
    kit.pret(true);
    lisible('noir', () => kit.dit(D.eteint));
  }
  function jeter(l: Lieu, x: number, y: number) {
    poserLigne(l, x, y);
    S.jet = 0;
    va({ ligne: 1 }, 200);
    va({ jet: 1 }, 760, { ease: doux });
  }
  function lancer(x: number, y: number) {
    if (jeu !== 'lance' || vu) return;
    const l = lieu();
    const [rx, ry] = rond(l);
    const la = borne(y, l.yh + 14, l.b - 10);
    const bon = bouge !== null && Math.abs(x - rx) < 74 * l.k && Math.abs(la - ry) < 52 * l.k;
    jeter(l, bon ? rx : x, bon ? ry : la);
    const chute = { x: pose.x, y: pose.y };
    puis(620, 'plouf', () => chutes.push({ ...chute, d: temps() }));
    // What the throw before had left to do is no longer true.
    puis(0, 'range', personne);
    if (bon) {
      vu = true;
      kit.garde('hasard', Math.min(9, rates));
      puis(900, 'dit', () => {
        va({ onde: 1 }, 700);
        bouge = null;
        kit.dit(D.lance.vu);
        kit.pret(true);
      });
      return;
    }
    rates++;
    const rien = bouge === null;
    puis(700, 'dit', () => kit.dit(rien ? D.lance.hasard : D.lance.cote));
    puis(1900, 'range', () => va({ ligne: 0 }, 700));
    if (rien) puis(ENCORE, 'bouge', () => (bouge = temps()));
  }
  const bonne = (i: number) => D.cartes[i]!.bonne === true;
  function prendre(i: number) {
    if (jeu !== 'trois' || touchees.includes(i)) return;
    const trouvees = () => touchees.filter(bonne).length;
    if (trouvees() === NB_BONNES) return;
    touchees = [...touchees, i];
    // His first three, right or wrong: what he would have kept without being told.
    if (touchees.length <= 3) kit.garde('cartes', touchees);
    kit.dit(D.cartes[i]!.dit);
    bCartes[i]!.etat(bonne(i) ? 'allume' : 'inactif');
    if (!bonne(i)) return vaCarte(i, { c: 0.2, s: 1 }, 1000);
    vaCarte(i, { l: 1 }, 700, { ease: doux });
    if (trouvees() < NB_BONNES) return undefined;
    kit.garde('essais', touchees.length);
    D.cartes.forEach((_, j) => {
      if (bonne(j)) return;
      bCartes[j]!.etat('inactif');
      vaCarte(j, { c: 0, s: 1 }, 1100, { retard: 1500 + j * 60 });
    });
    kit.pret(true);
    lisible('trois', () => kit.dit(D.trois));
    return undefined;
  }
  function montrer(x: number) {
    if (jeu !== 'lit' || !montrable) return;
    const l = lieu();
    const u = ((x - l.g) / l.L - 0.02) / 0.9;
    kit.garde('ou', Math.round(borne(u * B.length - 0.5, 0, B.length - 1)));
    surBougie = true;
    S.jet = 0;
    va({ ligne: 1 }, 200);
    va({ jet: 1 }, 700, { ease: doux });
    kit.source(D.aide.note);
  }
  /** The candle he showed ; the last one when he showed none. */
  const montree = () => {
    const v = reponses['ou'];
    return typeof v === 'number' && v >= 0 && v < B.length ? v : null;
  };
  /** What he has said so far, written on the water. */
  function lire(tout: readonly (number | null)[]) {
    const dit = (k: 'prix' | 'indice' | 'conviction', i: number) => {
      const v = tout[i];
      return typeof v === 'number' ? (D.lecture[k][v] ?? '') : '';
    };
    lus[0].dit(dit('prix', 0));
    lus[1].dit([dit('indice', 1), dit('conviction', 2)].filter(Boolean).join(', '));
    va({ mL: dit('prix', 0) ? 1 : 0 }, 400);
  }

  function entrer(joue: Jeu, juste: boolean) {
    const la = jeu;
    jeu = joue;
    SUITES.forEach((s) => puis(0, s, personne));
    chutes = [];
    bouge = null;
    montrable = false;
    const but = { ...REPOS, ...TABLEAUX[joue] };
    va(but, 1000);
    LAMPES.forEach((_, i) => {
      const seule = i === MILIEU;
      if (joue === 'copie') vaLampe(i, { f: +seule, p: +seule, n: +seule });
      else vaLampe(i, { f: 0, p: joue === 'lance' ? 0.5 : 0, n: 0 });
    });
    if (joue !== 'trois') cartes.forEach((_, i) => vaCarte(i, { l: 0 }, 600));
    if (joue !== 'part') Object.assign(nageur, { x: 0.5, y: 0.5, a: 0.34 });
    if (joue !== 'lit' && joue !== 'regard') surBougie = false;
    if (joue === 'allume')
      LAMPES.forEach((_, i) => {
        vaLampe(i, { p: 1 }, 900);
        vaLampe(i, { f: 1 }, 1300, { retard: 350 + TOUR_LAMPES.findIndex((x) => x === i) * 380, ease: doux }); // prettier-ignore
      });
    if (joue === 'eteint') {
      kit.reserve([...D.lampes.map((x) => x.dit), D.eteint]);
      va({ hz: court() ? 0.62 : 0.46 }, 900);
      // He comes back to a night already dark: it stays dark.
      const noir = reponses['noir'] === 1;
      eteintes.clear();
      LAMPES.forEach((_, i) => {
        if (noir) eteintes.add(i);
        bLampes[i]!.etat(noir ? 'inactif' : 'allume');
        vaLampe(i, { f: noir ? 0 : 1, p: 1 }, 500);
        vaLampe(i, { n: noir ? 0.34 : 1 }, 700, { retard: 350 + i * 90 });
      });
      if (noir) kit.dit(D.eteint);
      else kit.pret(false);
    }
    if (joue === 'lance') {
      kit.reserve(Object.values(D.lance));
      vu = typeof reponses['hasard'] === 'number';
      rates = 0;
      if (vu) {
        const l = lieu();
        poserLigne(l, ...rond({ ...l, yh: l.h + l.H * but.hz }));
        va({ ligne: 1, jet: 1, onde: 1 }, 900);
        kit.dit(D.lance.vu);
      } else {
        kit.pret(false);
        puis(ATTENTE, 'bouge', () => (bouge = temps()));
      }
    }
    if (joue === 'part') {
      Object.assign(nageur, { x: 0.66, y: 0.56, a: 0.05 });
      // His line has just found the ring: it stays where it stood.
      if (la !== 'lance') Object.assign(pose, { x: 0.3, y: 0.7 });
      if (juste) {
        va({ poisson: 0, peche: 0, eau: 0, onde: 1, ample: 1 }, 700);
        mener(pose, 'pose', { x: 0.5 }, 900);
      } else va({ rP: 1, rR: 1, rF: 1 }, 700, { retard: 900 });
    }
    if (joue === 'copie') {
      if (juste) {
        vaLampe(MILIEU, { f: 0, n: 0.34 }, 500);
        va({ a: 0.12, b: 1 }, 700);
      } else va({ a: 1, b: 0.62, mA: 1 }, 1000, { retard: 700 });
    }
    if (joue === 'trois') {
      kit.reserve([...D.cartes.map((c) => c.dit), D.trois]);
      const faite = typeof reponses['essais'] === 'number';
      touchees = faite ? D.cartes.flatMap((_, i) => (bonne(i) ? [i] : [])) : [];
      cartes.forEach((c, i) => {
        Object.assign(c, { c: faite && !bonne(i) ? 0 : 1, l: 0, s: 0 });
        bCartes[i]!.etat(faite ? (bonne(i) ? 'allume' : 'inactif') : 'eteint');
        if (faite && bonne(i)) vaCarte(i, { l: 1 }, 900, { retard: 500 });
      });
      va({ cartes: 1 }, 900, { retard: 350 });
      if (faite) kit.dit(D.trois);
      else kit.pret(false);
    }
    if (joue === 'lit') {
      if (court()) va({ hz: 0.86 }, 1000);
      const tout = sienne();
      lire(tout);
      montrable = typeof tout[1] === 'number' && tout[1] < SANS_LIEU;
      if (montree() !== null && montrable) puis(1600, 'ligne', () => surMarche());
      va({ marche: 1 }, 2400, { retard: 700, ease: droit });
      va({ mM: 1 }, 700, { retard: 1500 });
    }
    if (joue === 'ecrit') Object.assign(pose, { x: 0.5, y: 0.72 });
    if (joue === 'regard') {
      va({ marche: 1 }, 1700, { ease: droit });
      // His line leaves the water before it lands on what he saw.
      va({ ligne: 0, jet: 0 }, 300);
      puis(900, 'ligne', () => surMarche());
      vaLampe(MILIEU, { f: 1 }, 1500, { retard: 1300, ease: doux });
      va({ regard: 1 }, 700, { retard: 2100 });
    }
  }
  function surMarche() {
    surBougie = true;
    S.jet = 0;
    va({ ligne: 1 }, 400);
    va({ jet: 1 }, 900, { ease: doux });
  }
  /** The name of the moment he reads the market in: its answers are kept under it. */
  const CLE_LECTURE = Object.entries(D.etats).find(([, e]) => e.joue === 'lit')?.[0] ?? '';
  function sienne(): readonly (number | null)[] {
    const v = reponses[CLE_LECTURE];
    return Array.isArray(v) ? (v as (number | null)[]) : [];
  }

  // ---- The canvas. Between two calls of `peindre`, `g` is not looked at.
  const page = kit.toile();
  let g: CanvasRenderingContext2D;
  let C: (typeof THEMES)['sombre' | 'clair'] = THEMES.sombre;
  /** One soft light for each theme, painted once and laid wherever something shines. */
  const lueurs = new Map<boolean, HTMLCanvasElement>();
  function lueur(): HTMLCanvasElement {
    const faite = lueurs.get(clair);
    if (faite) return faite;
    const e = document.createElement('canvas');
    e.width = e.height = 256;
    const q = e.getContext('2d');
    if (q) {
      const r = q.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (const [ou, a] of C.lueur as readonly (readonly [number, number])[])
        r.addColorStop(ou, encre(clair ? C.bleu : mix([190, 214, 255], [48, 112, 255], Math.min(1, ou * 4)), a)); // prettier-ignore
      q.fillStyle = r;
      q.fillRect(0, 0, 256, 256);
    }
    lueurs.set(clair, e);
    return e;
  }
  const eclat = (x: number, y: number, r: number, a: number) => {
    if (a < 0.01) return;
    g.globalAlpha = borne(a);
    g.drawImage(lueur(), x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
  };
  const trait = (x: number, y: number, w: number, e: number) => {
    g.lineWidth = e;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x + w / 2, y);
    g.stroke();
  };
  const disque = (x: number, y: number, r: number, c: Couleur, a: number) => {
    g.fillStyle = encre(c, a);
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
  /** A light does not lie on the water as a disc: it breaks into dashes, wider and wider as they come to him. */
  function reflet(
    l: Lieu,
    x0: number,
    haut: number,
    f: number,
    t: number,
    { graine, taille = 1 }: { readonly graine: number; readonly taille?: number },
  ) {
    if (f < 0.01) return;
    const H = l.b - l.yh;
    const m = borne((haut / H) * 0.62, 0.05, 0.7);
    for (let y = l.yh + 2, i = 0; y < l.b; i++) {
      const p = (y - l.yh) / H;
      const e = 1.1 + p * 4.6 * l.k;
      const n = has(i * 3.1 + graine);
      const v = Math.sin(t / (760 + 300 * n) + i * 1.9 + graine);
      const u = Math.sin(t / 1300 + i * 0.7 + graine * 3);
      const x = x0 + (v * (1 + p * 9) + u * p * 12) * l.k * taille;
      const w = (2.5 + p * 30 * (0.35 + 0.65 * Math.abs(v))) * l.k * taille;
      const a = f * Math.exp(-(((p - m) / 0.36) ** 2)) * (0.35 + 0.65 * n) * (1 - p * 0.35);
      if (a > 0.006) {
        g.strokeStyle = encre(C.bleu, a * (clair ? 0.22 : 0.3));
        trait(x, y, w * 2.7, e * 1.5);
        g.strokeStyle = encre(mix(C.vif, C.bleu, borne(p * 1.5 - 0.1)), a * (clair ? 0.75 : 0.95));
        trait(x, y, w, e);
      }
      y += e * 1.75 + 0.6;
    }
  }
  function eau(l: Lieu, t: number) {
    if (S.eau < 0.01) return;
    const H = l.b - l.yh;
    const f = LAMPES.reduce((s, x, i) => s + lampes[i]!.f * x.t, 0) / NB_LAMPES;
    const r = g.createLinearGradient(0, l.yh, 0, l.b);
    r.addColorStop(0, encre(C.ciel, S.eau * (clair ? 0.13 : 0.3) * (0.55 + f * 0.7)));
    r.addColorStop(0.5, encre(C.fond, S.eau * (clair ? 0.07 : 0.34) * (0.5 + f * 0.6)));
    r.addColorStop(1, encre(C.fond, 0));
    g.fillStyle = r;
    g.fillRect(0, l.yh, l.l, H);
    const s = g.createLinearGradient(large() ? l.g - 120 : 0, 0, l.l, 0);
    for (const [ou, a] of [[0, 0], [0.3, 0.42], [0.7, 0.42], [1, large() ? 0.1 : 0]] as const)
      s.addColorStop(ou, encre(C.gris, a * S.eau)); // prettier-ignore
    g.strokeStyle = s;
    trait(l.l / 2, l.yh, l.l, 1);
    for (let y = l.yh + 5, i = 0; y < l.b; i++) {
      const p = (y - l.yh) / H;
      const n = Math.ceil(9 - p * 4) * (large() ? 2 : 1);
      for (let j = 0; j < n; j++) {
        const z = i * 17 + j;
        const u = (has(z) + (t / 90_000) * (has(z + 5) - 0.4) + 2) % 1;
        const w = (6 + 46 * p) * (0.5 + has(z + 9)) * l.k;
        const vie = 0.55 + 0.45 * Math.sin(t / 1100 + z * 2.1);
        g.strokeStyle = encre(C.gris, S.eau * (0.05 + 0.17 * has(z + 3)) * vie * (1 - p * 0.5) * (clair ? 0.8 : 1)); // prettier-ignore
        trait(u * l.l, y, w, 0.8 + p * 1.1);
      }
      y += 4.5 + p * 15 * l.k;
    }
  }
  const cercle = (x: number, y: number, r: number, a: number, e = 1.6) => {
    if (a < 0.01) return;
    g.strokeStyle = encre(clair ? C.bleu : mix(C.vif, C.bleu, 0.35), a);
    g.lineWidth = e;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.3, 0, 0, TAU);
    g.stroke();
  };
  const ondes = (l: Lieu, x: number, y: number, t: number, f: number, R = 62) => {
    if (f < 0.01) return;
    for (let k = 0; k < 3; k++) {
      const u = kit.calme() ? 0.22 + k * 0.3 : (t / 2600 + k / 3) % 1;
      cercle(x, y, (4 + u * R) * l.k, f * (1 - u) ** 1.4 * 0.95, 1.9 - u);
    }
  };

  /** Seen from above, flat with the water, bending from the shoulders to the tail. */
  const nage = (t: number) =>
    [
      nageur.x + nageur.a * Math.sin(t / 5200 + 0.6),
      nageur.y + (0.04 + nageur.a * 0.16) * Math.sin(t / 3400 + 1),
    ] as const;
  function poisson(l: Lieu, t: number) {
    if (S.poisson < 0.01 || S.eau < 0.02) return;
    const [u, p] = nage(t);
    const [u2, p2] = nage(t + 60);
    const eclaire = LAMPES.reduce(
      (s, x, i) => s + lampes[i]!.f * 0.85 * Math.exp(-(((u - x.x) / 0.13) ** 2)),
      0,
    );
    const lum = S.poisson * S.eau * borne(S.vu + eclaire);
    if (lum < 0.02) return;
    const T = 84 * l.k * (0.72 + p * 0.5);
    const haut: [number, number][] = [];
    const bas: [number, number][] = [];
    const dos: [number, number][] = [];
    for (let i = 0; i <= 24; i++) {
      const s = i / 24;
      const q = Math.max(0, (s - 0.8) / 0.2);
      const bat = 0.12 * T * s * s * Math.sin(t / 210 - s * 4.2) + 0.014 * T * Math.sin(t / 210);
      const corps = s < 0.84 ? 0.098 * Math.sin(Math.PI * Math.min(1, s / 0.84) ** 0.58) ** 0.8 : 0;
      const w = T * (corps + 0.016 * (s > 0.3 ? 1 : s / 0.3) + 0.1 * q ** 1.5);
      const x0 = T * (0.42 - s) - q * T * 0.1;
      dos.push([T * (0.42 - s) - q * T * 0.02, bat]);
      haut.push([x0, bat - w]);
      bas.push([x0, bat + w]);
    }
    const suivre = (pts: readonly (readonly [number, number])[], debut = true) =>
      pts.forEach(([x, y], i) => (debut && i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.save();
    g.translate(l.g + l.L * u, enEau(l, p));
    g.scale(1, 0.5);
    g.rotate(Math.atan2(((p2 - p) * (l.b - l.yh)) / 0.5, (u2 - u) * l.L));
    g.fillStyle = encre(C.bleu, lum * 0.34);
    for (const s of [1, -1]) {
      g.beginPath();
      g.moveTo(T * 0.22, s * T * 0.07);
      g.quadraticCurveTo(T * 0.15, s * T * 0.19, T * 0.03, s * T * 0.2);
      g.quadraticCurveTo(T * 0.09, s * T * 0.13, T * 0.1, s * T * 0.07);
      g.fill();
    }
    const r = g.createLinearGradient(T * 0.45, 0, -T * 0.62, 0);
    r.addColorStop(0, encre(C.tete, lum * 0.95));
    r.addColorStop(0.45, encre(C.bleu, lum * 0.72));
    r.addColorStop(1, encre(C.bleu, lum * 0.16));
    g.fillStyle = r;
    g.beginPath();
    suivre(haut);
    g.lineTo(dos[24]![0] + T * 0.03, dos[24]![1]);
    suivre(bas.reverse(), false);
    g.closePath();
    g.fill();
    g.strokeStyle = encre(C.dos, lum * 0.42);
    g.lineWidth = 1.1;
    g.beginPath();
    suivre(dos.slice(3, 20));
    g.stroke();
    g.restore();
  }

  /** A line comes from above, it hangs, it rests on one point ; what comes from the top of the screen is born under the bar. */
  function ligne(
    l: Lieu,
    [x0, y0]: readonly [number, number],
    [x1, y1]: readonly [number, number],
    a: number,
    bleue: boolean,
    bout = 1,
  ) {
    if (a < 0.01) return;
    const k = bleue ? C.bleu : C.gris;
    const tombe = y0 < l.barre;
    const fin = encre(
      bleue ? mix(C.bleu, C.vif, clair ? 0.5 : 0.75) : C.vif,
      a * (bleue ? 1 : 0.8),
    );
    const couches = [[13, 0.1], [5, 0.24], [2.1, 1]] as const; // prettier-ignore
    couches.forEach(([e, f], i) => {
      if (!bleue && i < 2) return;
      const q = tombe
        ? g.createLinearGradient(0, l.barre - 4, 0, Math.max(y1, l.barre + 48))
        : g.createLinearGradient(x0, y0, x1, y1);
      q.addColorStop(0, encre(k, 0));
      q.addColorStop(0.3, encre(k, a * f * 0.7));
      q.addColorStop(1, i < 2 ? encre(k, a * f) : fin);
      g.strokeStyle = q;
      g.lineWidth = e;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(mel(x0, x1, 0.82), mel(y0, y1, 0.4), x1, y1);
      g.stroke();
    });
    if (bleue) eclat(x1, y1, 46 * bout, a * 0.95);
    disque(x1, y1, (bleue ? 5.2 : 4) * bout, clair && !bleue ? C.gris : C.coeur, a);
  }

  /** It stands on the far bank, where the lamps were, and the water gives it back. */
  function marche(l: Lieu, t: number) {
    if (S.marche < 0.01) return;
    const [hausse, baisse] = [hexa(kit.teinte('hausse')), hexa(kit.teinte('baisse'))];
    const pas = (l.L * 0.9) / B.length;
    const H = l.b - l.yh;
    B.forEach((b, i) => {
      const k = doux(borne(S.marche * 1.7 - (i / B.length) * 0.7));
      if (k < 0.01) return;
      const x = auJour(l, i);
      const y = (v: number) => mel(l.yh, auPrix(l, v), k);
      const col = b.c >= b.o ? hausse : baisse;
      const a = S.force * k;
      g.lineCap = 'butt';
      g.strokeStyle = encre(col, a * 0.9);
      g.lineWidth = Math.max(1, pas * 0.12);
      g.beginPath();
      g.moveTo(x, y(b.h));
      g.lineTo(x, y(b.l));
      g.stroke();
      g.lineCap = 'round';
      const [h, bas] = [y(Math.max(b.o, b.c)), y(Math.min(b.o, b.c))];
      g.fillStyle = encre(col, a);
      g.beginPath();
      g.roundRect(x - pas * 0.33, h, pas * 0.66, Math.max(1.4, bas - h), Math.min(2, pas * 0.16));
      g.fill();
      if (S.eau < 0.02) return;
      for (let q = 3, j = 0; q < H; j++) {
        const p = q / H;
        const e = 1 + p * 3.4 * l.k;
        const la = l.yh - q * ((l.yh - l.h) / H) * 0.98;
        if (la < bas + 2 && la > h - 2) {
          const v = Math.sin(t / 820 + j * 1.8 + i * 0.22);
          g.strokeStyle = encre(col, a * S.eau * (clair ? 0.3 : 0.34) * (1 - p) * (0.5 + 0.5 * has(j * 5.3 + i))); // prettier-ignore
          trait(x + v * (0.6 + p * 5) * l.k, l.yh + q, pas * (0.5 + p * 0.9), e);
        }
        q += e * 1.8 + 0.8;
      }
    });
  }

  function peindreLampes(l: Lieu, t: number) {
    LAMPES.forEach((x, i) => {
      const q = lampe(l, i);
      const { f, n } = lampes[i]!;
      const p = lampes[i]!.p * S.quai;
      if (p > 0.01) {
        const m = g.createLinearGradient(0, q.y, 0, l.yh);
        m.addColorStop(0, encre(C.gris, p * 0.5));
        m.addColorStop(1, encre(C.gris, p * 0.12));
        g.strokeStyle = m;
        g.lineWidth = 1.1;
        // The post steps aside for the name.
        const [my, trou] = [q.y + sousLampe(l, i), 12 * Math.min(1, n * 3)];
        g.beginPath();
        g.moveTo(q.x, q.y + 6 * l.k);
        if (n > 0.02) {
          g.lineTo(q.x, Math.max(q.y + 6 * l.k, my - trou));
          g.moveTo(q.x, my + trou);
        }
        if (n <= 0.02 || my + trou < l.yh) g.lineTo(q.x, l.yh);
        g.stroke();
        g.strokeStyle = encre(C.gris, p * 0.7 * (1 - f));
        g.lineWidth = 1.3;
        g.beginPath();
        g.arc(q.x, q.y, 4.4 * x.t * l.k, 0, TAU);
        g.stroke();
      }
      const vie = kit.calme() ? 1 : 1 + 0.035 * Math.sin(t / 700 + i * 2);
      reflet(l, q.x, l.yh - q.y, f * S.eau, t, { graine: i * 7.7, taille: x.t });
      eclat(q.x, q.y, 92 * x.t * l.k * vie * (0.4 + 0.6 * f), f);
      if (f > 0.02) disque(q.x, q.y, 4.6 * x.t * l.k, C.coeur, f);
    });
  }
  /** The one who fishes for him: a rod that comes from the side, and its grey line. */
  const canne = (l: Lieu) => [l.g + l.L * 0.7, l.h + (l.yh - l.h) * 0.3] as const;
  function pecheur(l: Lieu, t: number) {
    if (S.peche < 0.01) return;
    const [ax, ay] = [l.d + 60, mel(l.yh, l.b, 0.3)];
    const [bx, by] = canne(l);
    const [qx, qy] = [mel(ax, bx, 0.55), by + 6];
    const z = (u: number) =>
      [
        (1 - u) ** 2 * ax + 2 * u * (1 - u) * qx + u * u * bx,
        (1 - u) ** 2 * ay + 2 * u * (1 - u) * qy + u * u * by,
      ] as const;
    const bords: [number, number][][] = [[], []];
    for (let k = 0; k <= 30; k++) {
      const [A, F] = [z(k / 30), z(k / 30 + 0.01)];
      const n = Math.hypot(F[0] - A[0], F[1] - A[1]) || 1;
      const e = mel(4.6, 0.7, k / 30) * l.k;
      const [nx, ny] = [((F[1] - A[1]) / n) * e, ((F[0] - A[0]) / n) * e];
      bords[0]!.push([A[0] - nx, A[1] + ny]);
      bords[1]!.unshift([A[0] + nx, A[1] - ny]);
    }
    g.fillStyle = encre(C.gris, S.peche * 0.72);
    g.beginPath();
    bords.flat().forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
    const bout = [l.g + l.L * 0.66, enEau(l, 0.4)] as const;
    ligne(l, [bx, by], bout, S.peche * 0.9, false);
    ondes(l, ...bout, t, S.peche * S.eau * 0.3, 34);
  }
  /** Two members, one lamp: the first one holds to the lamp, the second one to nothing. */
  const deux = (l: Lieu) => ({ y: enEau(l, 0.42), a: l.g + l.L * 0.2, b: l.g + l.L * 0.8 });
  function membres(l: Lieu, t: number) {
    if (S.a < 0.01 && S.b < 0.01) return;
    const [q, { y, a, b }] = [lampe(l, MILIEU), deux(l)];
    const vif = borne((S.b - 0.62) / 0.38);
    const haut = [b + l.L * 0.1, -30] as const;
    ligne(l, [q.x, q.y], [a, y], S.a, false);
    ondes(l, a, y, t, S.a * 0.35, 30);
    ligne(l, haut, [b, y], S.b * (1 - vif), false);
    ligne(l, haut, [b, y], vif * borne(S.b), true);
    ondes(l, b, y, t, S.b * mel(0.35, 0.8, vif), 38);
  }
  function peindre(l: Lieu, T: number) {
    const calme = kit.calme();
    const t = calme ? 900 : T;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (!clair) g.globalCompositeOperation = 'lighter';
    eau(l, t);
    poisson(l, t);
    peindreLampes(l, t);
    marche(l, t);
    pecheur(l, t);
    membres(l, t);
    if (bouge !== null) ondes(l, ...rond(l), t - bouge, calme ? 1 : borne((T - bouge) / 700));
    chutes = chutes.filter((c) => T - c.d < 1300);
    for (const c of calme ? [] : chutes)
      for (const d of [0, 0.22]) {
        const u = (T - c.d) / 1300;
        if (u > d)
          cercle(l.g + l.L * c.x, l.h + l.H * c.y, (4 + (u - d) * 40) * l.k, (1 - u) * 0.7);
      }
    const [x1, y1] = deLaLigne(l);
    const x0 = x1 + l.L * 0.34;
    ondes(l, x1, y1, t, S.ligne * S.onde * S.jet, mel(54, large() ? 190 : 96, S.ample));
    if (S.ligne > 0.01) {
      ligne(l, [x0, -30], [mel(x0 - 10, x1, S.jet), mel(-30, y1, S.jet ** 0.8)], S.ligne, true);
      if (S.eau > 0.05 && y1 > l.yh)
        reflet({ ...l, yh: y1 + 3 }, x1, 6, S.ligne * S.jet * S.eau * 0.55, t, { graine: 91, taille: 0.55 }); // prettier-ignore
    }
    if (S.cartes > 0.02)
      cartes.forEach((c, i) => {
        if (c.l < 0.01) return;
        const { x, y, demiH } = placeCarte(l, i, t);
        ligne(l, [x + l.L * 0.16, -30], [mel(x + l.L * 0.15, x, c.l), mel(-30, y - demiH, c.l)], c.l * S.cartes, true, 0.7); // prettier-ignore
      });
    g.globalCompositeOperation = 'source-over';
  }

  // ---- The names and the buttons: the stage without its canvas
  const sousLampe = (l: Lieu, i: number) => 27 * LAMPES[i]!.t * l.k + 4;
  function placeCarte(l: Lieu, i: number, t: number) {
    const [h0, c] = [l.h + (large() ? 40 : court() ? 2 : 14), cartes[i]!];
    const pas = (l.b - h0 - (court() ? 0 : 6)) / 4;
    const cote = i % 2 ? 1 : -1;
    const flotte = kit.calme() ? 0 : Math.sin(t / 1100 + i * 1.7) * 2.2 * (1 - c.s);
    const ecart = court() ? 0 : 5;
    return {
      x: l.g + (l.L / 2) * ((i % 2) + 0.5) + (large() ? 0 : cote * 2),
      y: h0 + pas * (Math.floor(i / 2) + 0.5) + cote * ecart + (court() ? flotte / 2 : flotte) + c.s * 9 + (1 - S.cartes) * 24, // prettier-ignore
      demiH: large() ? 29 : 23,
    };
  }
  function disposer(l: Lieu, T: number) {
    const [grand, t] = [large(), kit.calme() ? 900 : T];
    habiller(l);
    LAMPES.forEach((_, i) => {
      const q = lampe(l, i);
      const d = demi(D.lampes[i]!.nom, grand);
      const nx = borne(q.x, l.g + d - 14, l.d - d + 14);
      const [my, n] = [q.y + sousLampe(l, i), lampes[i]!.n];
      noms[i]!.place(nx, my, n);
      // The lamp and its name are one target.
      const bas = my + (grand ? 12 : 10);
      const haut =
        reste() < 190 && !grand ? bas - 44 : q.y - (court() ? 20 : 22) * (grand ? 1.5 : 1);
      bLampes[i]!.taille(Math.max(52, d * 2 + 4), bas - haut);
      bLampes[i]!.place(nx, (haut + bas) / 2, jeu === 'eteint' ? 1 : 0);
    });
    const [rx, ry] = rond(l);
    const pretALancer = jeu === 'lance' && !vu ? 1 : 0;
    const g0 = grand ? l.g : 0;
    bEau.taille(l.l - g0, l.b - l.yh);
    bEau.place((g0 + l.l) / 2, (l.yh + l.b) / 2, pretALancer);
    bRond.taille(120 * l.k, 72 * l.k);
    bRond.place(rx, ry, bouge === null ? 0 : pretALancer);
    const h0 = l.h + 24;
    bMarche.taille(l.L, l.yh - h0);
    bMarche.place((l.g + l.d) / 2, (h0 + l.yh) / 2, jeu === 'lit' && montrable ? 1 : 0);
    bCartes.forEach((b, i) => {
      const { x, y } = placeCarte(l, i, t);
      b.place(x, y, S.cartes * cartes[i]!.c);
    });
    const [bx, by] = canne(l);
    N.pecheur.place(bx + 4, by - 15, S.rP * S.peche, 'g');
    N.poisson.place(l.g + l.L * 0.66, enEau(l, 0.56) + (grand ? 62 : 34 * l.k), S.rF * S.poisson);
    N.riviere.place(l.g, l.yh + 16, S.rR * S.eau, 'g');
    const m = deux(l);
    N.premier.place(m.a, m.y + 34, S.mA * Math.max(0.35, S.a));
    N.second.place(m.b, m.y + 34, S.mA);
    // On a desk the line of the card stands at the left, under the bar: this one keeps to the right of it.
    const cadre = kit.cadre();
    if (kit.large()) N.marche.place(cadre.d, cadre.h - 26, S.mM, 'd');
    else N.marche.place(l.g, l.h + 4, S.mM, 'g');
    // A short stage keeps its room for the market: his answers already stand under the title.
    const [milieu, cy, dite] = [(l.g + l.d) / 2, mel(l.yh, l.b, 0.5), court() ? 0 : S.mL];
    lus[0].place(milieu, cy - (grand ? 11 : 9), dite);
    lus[1].place(milieu, cy + (grand ? 12 : 10), dite);
    const q = lampe(l, MILIEU);
    // On a short stage the market comes up to the lamp: its name stands beside it.
    if (court() && l.yh - l.h < 130) N.regard.place(q.x - 16, q.y - 3, S.regard, 'd');
    else N.regard.place(q.x, q.y + 42 * l.k, S.regard);
  }

  return {
    vivant: true,
    etat(id, { entree, choix, juste, champ, tout }) {
      const e = D.etats[id];
      if (!e) return undefined;
      if (entree) return entrer(e.joue, juste === true);
      if (e.joue === 'part' && choix !== undefined) {
        const quoi = e.part![choix];
        if (quoi === 'poisson') va({ poisson: 0, rF: 0 }, 900);
        if (quoi === 'riviere') va({ eau: 0, rR: 0, rF: 0 }, 1000);
        if (quoi === 'pecheur') va({ peche: 0, rP: 0 }, 900);
        if (quoi === 'reste') {
          va({ poisson: 0, peche: 0, eau: 0, rF: 0, rR: 0, rP: 0 }, 1100);
          va({ onde: 1, ample: 1 }, 900);
          // What nobody can take stays alone: it takes the middle of the stage.
          mener(pose, 'pose', { x: 0.5 }, 1300);
        }
        // He sees it go, then he reads why.
        return 800;
      }
      if (e.joue === 'copie') {
        vaLampe(MILIEU, { f: 0, n: 0.34 }, 700, { retard: 200, ease: doux });
        va({ a: 0.12 }, 800, { retard: 550 });
        if (juste) va({ b: 1 }, 900, { retard: 300 });
        return 1300;
      }
      if (e.joue === 'lit' && tout) {
        lire(tout);
        if (champ === 0) kit.source(D.aide.mots);
        if (champ === 1) {
          montrable = typeof tout[1] === 'number' && tout[1] < SANS_LIEU;
          kit.source(montrable ? D.aide.montre : D.aide.rien);
          if (!montrable) {
            kit.garde('ou', -1);
            surBougie = false;
            va({ ligne: 0 }, 400);
          }
        }
      }
      return undefined;
    },
    peins(t) {
      clair = kit.clair();
      C = THEMES[clair ? 'clair' : 'sombre'];
      const l = lieu();
      if (surBougie) {
        const i = montree() ?? B.length - 1;
        poserLigne(l, auJour(l, i), auPrix(l, (B[i]!.o + B[i]!.c) / 2));
      }
      const p = page();
      if (p) {
        g = p;
        peindre(l, t);
      }
      disposer(l, t);
    },
    foyer() {
      const l = lieu();
      if (jeu === 'copie' || jeu === 'regard') {
        const q = lampe(l, MILIEU);
        return [q.x, q.y + 40];
      }
      if (jeu === 'lance' || jeu === 'part' || jeu === 'ecrit') {
        const v = S.ligne * S.jet;
        const [x, y] = deLaLigne(l);
        return [mel(l.g + l.L / 2, x, v), mel(enEau(l, 0.4), y, v)];
      }
      return [l.g + l.L / 2, l.yh];
    },
  };
};
