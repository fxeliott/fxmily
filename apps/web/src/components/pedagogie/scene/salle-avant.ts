import { creerPeintre, REPERES_MAX, type Boite, type Peintre } from './acteurs/salle';
import { aise, creerHorloge, doux, type Allure } from './horloge';

/**
 * What the room before the written course plays (its image: acteurs/salle.ts). One line of light holds everything: it is the
 * video, where he left it, then how sure he is, then the passage to see again, then what goes out by the door.
 *
 * The page says which moment it is ; this file says where the eye stands and what the light does. It draws nothing at rest:
 * four seconds after the last thing that happened, not one image is asked for.
 */
export type Moment =
  | 'avant'
  | 'ecran'
  | 'lecture'
  | 'question'
  | 'sure'
  | 'juste'
  | 'partie'
  | 'faux';

/** Where the room may stand, in pixels of the room: under the thread, above the words. */
export interface Cadre {
  readonly gauche: number;
  readonly droite: number;
  readonly haut: number;
  readonly bas: number;
  /** One pixel of the drawing, grown with the screen. */
  readonly echelle: number;
  readonly large: boolean;
}

/** How near he is: the part of the width the screen takes, the part of the height it may take, the door beside it. */
interface Prise {
  readonly w: number;
  readonly haut: number;
  readonly porte?: true;
}
const DEVANT: Prise = { w: 0.97, haut: 0.74 };
const A_COTE: Prise = { w: 0.74, haut: 0.62, porte: true };
/** `pas`: from 0 to 1, how many of the questions before the video he has answered. Each one brings him a step closer. */
const PRISES: Readonly<Record<Exclude<Moment, 'lecture'>, (pas: number) => Prise>> = {
  avant: (pas) => ({ w: 0.6 + 0.24 * pas, haut: 0.68 }),
  ecran: () => DEVANT,
  partie: () => DEVANT,
  faux: () => DEVANT,
  question: () => A_COTE,
  juste: () => A_COTE,
  sure: () => ({ w: 1, haut: 0.74 }),
};

const RATIO = 9 / 16;
/** The door stands past the screen: together they take this much of its width. */
const AVEC_LA_PORTE = 1.32;
const LARGEUR_MAX = { haut: 760, large: 1040 } as const;
const largeurUtile = (c: Cadre) =>
  Math.min(c.droite - c.gauche, LARGEUR_MAX[c.large ? 'large' : 'haut'] * c.echelle);

/** The screen seen from where he stands: its width, its middle, its foot. It never leaves the frame. */
export function viser(c: Cadre, p: Prise): { w: number; cx: number; yb: number } {
  const l = largeurUtile(c);
  const place = Math.max(1, c.bas - c.haut);
  const w = Math.min(l * p.w, p.porte ? l / AVEC_LA_PORTE : l, (place * p.haut) / RATIO);
  const reste = place - w * RATIO;
  const pied = c.large ? 0.62 : place < 130 ? 0.92 : 0.56;
  return { w, cx: (c.gauche + c.droite) / 2 - (p.porte ? w * 0.16 : 0), yb: c.bas - reste * pied };
}

/** His answers on the floor: the first one is the nearest, each next one a step closer to the screen. */
export const profondeur = (k: number, total: number): number =>
  0.98 - 0.66 * (total > 1 ? Math.min(1, k / (total - 1)) : 0);
/** An answer has its place across the floor: its rank in the bank, never right nor wrong. */
const ECART = 0.17;

/** The brake. The room is read over its last images ; too slow, it is drawn with fewer pixels, then without the card. */
export const CRANS = [1, 0.66, 0.42] as const;
export const IMAGES_LUES = 24;
const LENT_MS = 34;
/** The notch after these images ; `CRANS.length`: the card is given back, the plain room takes its place. */
export function freiner(ecarts: readonly number[], cran: number): number {
  if (ecarts.length < IMAGES_LUES) return cran;
  const milieu = [...ecarts].sort((a, b) => a - b)[ecarts.length >> 1]!;
  return milieu > LENT_MS ? cran + 1 : cran;
}
/** While the page opens every device is slow: nothing is read of it. */
const OUVERTURE_MS = 900;
const PIXELS_MAX = 3.2e6;

const borne = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** The line starts at 7 % of the screen and stops at 93 %. */
const surLaLigne = (p: number) => 0.07 + 0.86 * p;
const HAUTEUR_LIGNE = 0.7;
const CERTITUDES = 3;

export interface Repere {
  /** From the middle: -1, 0, 1 for three answers. */
  readonly ecart: number;
  readonly total: number;
}
/** What the page keeps of them from one opening of the room to the next. */
export type Reperes = Map<number, Repere>;

export interface PiecesDuLieu {
  readonly racine: HTMLElement;
  readonly toile: HTMLCanvasElement;
  readonly secours: HTMLElement;
  readonly cadre: HTMLElement;
  readonly face: HTMLElement;
  readonly seuil: HTMLElement;
  readonly minute: HTMLElement;
  readonly graine: HTMLElement;
}
export interface Lieu {
  readonly joue: (m: Moment, o?: { pas?: number; part?: number; minute?: string }) => void;
  /** The words or the screen changed of size: the eye finds its place again. */
  readonly mesurer: (ms?: number) => void;
  /** His answer leaves his finger and lands on the floor. Kept once it has been seen. */
  readonly depose: (k: number, r: Repere, de: readonly [number, number]) => Promise<void>;
  /** The light under his finger ; the rank of the word it is over. */
  readonly tendre: (x: number) => number;
  /** The light on the word of this rank ; -1, where it waits. */
  readonly pose: (n: number) => void;
  readonly apres: (ms: number, fin: () => void, cle: string) => void;
  readonly oublie: (cle: string) => void;
  readonly fini: () => void;
}

export function creerLieu(
  e: PiecesDuLieu,
  o: {
    readonly calme: () => boolean;
    readonly clair: () => boolean;
    readonly reperes: Reperes;
    /** Where the second part begins on the line, 0 without one ; the passage the course no longer teaches. */
    readonly coupe: number;
    readonly saut: readonly [number, number];
  },
): Lieu {
  const { racine, face } = e;
  const horloge = creerHorloge(o.calme);
  let peintre: Peintre | null = creerPeintre(e.toile, o.clair);
  const sansCarte = () => {
    peintre?.finir();
    peintre = null;
    racine.dataset['carte'] = 'sans';
    sale = true;
  };
  let sale = true;
  // The root may outlive a room (its player waits in it): what that one said of the card is not said of this one.
  delete racine.dataset['carte'];
  delete racine.dataset['cran'];
  if (!peintre) racine.dataset['carte'] = 'sans';

  const P: Record<string, number> = {
    w: 0, cx: 0, yb: 0, mi: 0, l: 0, ecran: 0, porte: 0, feu: 0, part: 0, temps: 0, nuit: 1, coin: 1,
    seuil: 0, minute: 0, gx: 0, gy: 0, graine: 0,
  }; // prettier-ignore
  for (let i = 0; i < REPERES_MAX; i++) Object.assign(P, { [`m${i}`]: 0, [`z${i}`]: 1.6 });
  for (const k of o.reperes.keys()) Object.assign(P, { [`m${k}`]: 0.8, [`z${k}`]: 0.25 });

  let moment: Moment | null = null;
  let pas = 0;
  let image = 0;
  let decale = { zone: null as HTMLElement | null, x: 0, y: 0 };
  /** What was asked while nothing moved: it starts on the next image, at its own hour. */
  let aFaire: (() => void)[] = [];
  const enVol = new Set<() => void>();
  let dedans = false;
  let mort = false;

  const fais = (fn: () => void) => {
    if (mort) return undefined;
    if ((dedans || image !== 0) && aFaire.length === 0) return fn();
    aFaire.push(fn);
    if (image === 0) image = requestAnimationFrame(boucle);
  };
  const mene = (
    vers: Record<string, number>,
    ms = 900,
    { retard = 0, ease = aise }: { retard?: number; ease?: Allure } = {},
  ) => {
    for (const [k, a] of Object.entries(vers)) {
      let de: number | null = null;
      const aller = (x: number) => {
        de ??= P[k]!;
        P[k] = de + (a - de) * x;
      };
      horloge.vit(Math.max(1, ms), aller, { ease, retard, cle: `av-${k}` });
    }
  };

  /* ---- Where he stands ---- */
  const zone = () => racine.querySelector<HTMLElement>('.fx-certitude-envoi');
  const style = () => getComputedStyle(e.cadre);
  const lireCadre = (): Cadre => {
    const [r, c] = [racine.getBoundingClientRect(), e.cadre.getBoundingClientRect()];
    const mots = racine.querySelector('.fx-av-mots')?.getBoundingClientRect();
    const place = style().getPropertyValue('--fx-scene-place').trim();
    const bas = place === 'couche' || !mots?.height ? c.bottom : Math.min(c.bottom, mots.top);
    return {
      gauche: c.left - r.left,
      droite: c.right - r.left,
      haut: c.top - r.top,
      bas: bas - r.top,
      echelle: (parseFloat(style().fontSize) || 10) / 10,
      large: place === 'large',
    };
  };
  let premier = true;
  const regarder = (ms: number) => {
    if (!moment) return;
    const c = lireCadre();
    const cinema = racine.querySelector('.fx-av-cinema .fx-affiche-lecteur');
    let vers: Record<string, number>;
    if (moment === 'lecture' && cinema) {
      // The screen he walked to becomes the screen he watches, at the very place of the player.
      const [r, b] = [racine.getBoundingClientRect(), cinema.getBoundingClientRect()];
      vers = { w: b.width, cx: b.left - r.left + b.width / 2, yb: b.bottom - r.top };
    } else vers = viser(c, PRISES[moment === 'lecture' ? 'ecran' : moment](pas));
    vers = { ...vers, mi: moment === 'lecture' ? vers['cx']! : (c.gauche + c.droite) / 2 };
    // A turned phone changes how far he sees ; a step does not.
    vers['l'] = largeurUtile(c);
    if (premier) {
      premier = false;
      // He comes in from further away.
      Object.assign(P, vers, { w: vers['w']! * 0.86 });
      P['yb'] = vers['yb']! - (vers['w']! * RATIO * 0.14) / 2;
    }
    mene(vers, ms);
    decale = { zone: null, x: 0, y: 0 };
  };

  const lieuDeLaPorte = (): Boite => {
    const [w, x] = [P['w']!, P['cx']! + P['w']! * 0.61];
    return [x, P['yb']! - w * 0.43 * P['porte']!, x + w * 0.17 * Math.min(1, P['porte']! * 4), P['yb']!]; // prettier-ignore
  };
  const oeil = () => ({ haut: P['w']! * 0.175, focale: 1.617 * Math.max(P['l']!, P['w']!) });
  /** Where a point of the floor is seen: across, deep, in widths of the screen. */
  const auSol = (x: number, d: number): [number, number, number] => {
    const { haut, focale } = oeil();
    const s = Math.max(0.05, 1 - (d * P['w']!) / focale);
    return [P['mi']! + (x * P['w']!) / s, P['yb']! - haut + haut / s, 1 / s];
  };
  const surLEcran = (p: number): [number, number] => [
    P['cx']! + P['w']! * (surLaLigne(p) - 0.5),
    P['yb']! - P['w']! * RATIO * (1 - HAUTEUR_LIGNE),
  ];

  /* ---- One image ---- */
  let cran = 0;
  const peindre = () => {
    const [W, H] = [racine.clientWidth, racine.clientHeight];
    const w = P['w']!;
    const h = w * RATIO;
    if (!(W > 0) || !(H > 0) || !(w > 0)) return;
    const A: Boite = [P['cx']! - w / 2, P['yb']! - h, P['cx']! + w / 2, P['yb']!];
    const B = lieuDeLaPorte();
    const { haut, focale } = oeil();
    const reperes = Array.from({ length: REPERES_MAX }, (_, i): Boite => {
      const r = o.reperes.get(i);
      if (!r) return [0, 0, 0, 0];
      return [r.ecart * ECART * w, profondeur(i, r.total) * w, P[`z${i}`]!, P[`m${i}`]!];
    });
    const enClair = o.clair();
    if (peintre) {
      const densite =
        Math.min(devicePixelRatio || 1, 2, Math.sqrt(PIXELS_MAX / (W * H))) * CRANS[cran]!;
      peintre.peins(
        {
          largeur: W, hauteur: H, sol: P['yb']!, horizon: P['yb']! - haut, focale, milieu: P['mi']!,
          temps: P['temps']!, part: P['part']!, ecran: enClair ? 0.7 + 0.3 * P['ecran']! : P['ecran']!, porte: P['feu']!,
          nuit: P['nuit']!, coin: borne(w * 0.03, 4, 16) * P['coin']!, coupe: moment === 'ecran' ? o.coupe : 0,
          saut: moment === 'ecran' || moment === 'avant' ? o.saut : [0, 0], A, B, reperes,
        },
        densite,
      ); // prettier-ignore
    } else {
      // Without the card: the same places, in plain boxes.
      const s = e.secours.style;
      s.setProperty('--ax', `${A[0].toFixed(1)}px`);
      s.setProperty('--ay', `${A[1].toFixed(1)}px`);
      s.setProperty('--aw', `${w.toFixed(1)}px`);
      s.setProperty('--p', P['part']!.toFixed(4));
      s.setProperty('--ecran', P['ecran']!.toFixed(3));
      s.setProperty('--nuit', P['nuit']!.toFixed(3));
      s.setProperty('--bx', `${B[0].toFixed(1)}px`);
      s.setProperty('--bh', `${(B[3] - B[1]).toFixed(1)}px`);
      s.setProperty('--feu', P['feu']!.toFixed(3));
      [...e.secours.querySelectorAll<HTMLElement>('[data-repere]')].forEach((n, i) => {
        const r = reperes[i]!;
        const [x, y, pres] = auSol(r[0] / w, r[1] / w);
        n.style.opacity = String(r[3] * P['nuit']!);
        n.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${((w * pres) / 1000).toFixed(4)})`;
      });
    }
    face.style.transform = `translate(${A[0].toFixed(2)}px, ${A[1].toFixed(2)}px)`;
    face.style.width = `${w.toFixed(2)}px`;
    face.style.height = `${h.toFixed(2)}px`;
    e.minute.style.opacity = P['minute']!.toFixed(3);
    e.minute.style.left = `${(borne(surLaLigne(P['part']!), 0.09, 0.91) * 100).toFixed(2)}%`;
    // Where the door leads, over it ; too near the edge, it stays inside, above the screen.
    const demi = e.seuil.offsetWidth / 2;
    const x = Math.min((B[0] + B[2]) / 2, W - demi - 14);
    const y = (x - demi < A[2] + 6 ? Math.min(A[1], B[1]) : B[1]) - 12;
    e.seuil.style.opacity = y - e.seuil.offsetHeight < hautLu - 24 ? '0' : P['seuil']!.toFixed(3);
    e.seuil.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    e.graine.style.opacity = P['graine']!.toFixed(3);
    e.graine.style.transform = `translate(${P['gx']!.toFixed(1)}px, ${P['gy']!.toFixed(1)}px)`;
    poserLesMots(A, w, h);
  };
  /** Under the thread: a name that would touch it is not shown. */
  let hautLu = 0;
  /** « À quel point en es-tu sûr ? »: its three buttons are the screen itself, a third of it each. */
  const poserLesMots = (A: Boite, w: number, h: number) => {
    const z = zone();
    if (!z) return;
    const s = z.style;
    if (decale.zone !== z) {
      // A fixed box starts from the window or from the room: the browser says which.
      s.left = s.top = '0px';
      const [r, b] = [racine.getBoundingClientRect(), z.getBoundingClientRect()];
      decale = { zone: z, x: r.left - b.left, y: r.top - b.top };
    }
    s.left = `${(A[0] + decale.x).toFixed(2)}px`;
    s.top = `${(A[1] + decale.y).toFixed(2)}px`;
    s.width = `${w.toFixed(2)}px`;
    s.height = `${h.toFixed(2)}px`;
  };

  /* ---- The clock: awake while something moves ---- */
  let ouverte = NaN;
  let avant = NaN;
  let ecarts: number[] = [];
  function boucle(t: number) {
    image = 0;
    dedans = true;
    if (Number.isNaN(ouverte)) ouverte = t;
    horloge.avance(t);
    const liste = aFaire;
    aFaire = [];
    for (const f of liste) f();
    peindre();
    sale = false;
    if (peintre && t - ouverte > OUVERTURE_MS && t - avant < 400) {
      ecarts.push(t - avant);
      if (ecarts.length > IMAGES_LUES) ecarts.shift();
      const suivant = freiner(ecarts, cran);
      if (suivant !== cran) {
        ecarts = [];
        if (suivant >= CRANS.length) sansCarte();
        else cran = suivant;
        racine.dataset['cran'] = String(suivant);
      }
    }
    avant = t;
    dedans = false;
    if (!horloge.repos() || sale || aFaire.length > 0) image = requestAnimationFrame(boucle);
    else avant = NaN;
  }
  /** The light that is still open breathes, then rests. */
  const remue = () => {
    if (!o.calme()) mene({ temps: P['temps']! + 2.6 }, 4000, { ease: doux });
  };

  const vole = (de: readonly [number, number], vers: () => readonly number[], ms: number, fin: () => void) => {
    [P['gx'], P['gy']] = [de[0], de[1]];
    mene({ graine: 1 }, 120);
    const haut = Math.min(90, Math.abs(de[1] - vers()[1]!) * 0.25 + 24);
    horloge.vit(
      ms,
      (x) => {
        const b = vers();
        P['gx'] = de[0] + (b[0]! - de[0]) * x;
        P['gy'] = de[1] + (b[1]! - de[1]) * x - Math.sin(x * Math.PI) * haut;
      },
      {
        ease: (x) => x * x * (3 - 2 * x),
        cle: 'av-vole',
        fin: () => {
          mene({ graine: 0 }, 260, { ease: doux });
          fin();
        },
      },
    );
  }; // prettier-ignore

  const perdue = (ev: Event) => {
    ev.preventDefault();
    if (!peintre) return;
    peintre = null;
    fais(sansCarte);
  };
  e.toile.addEventListener('webglcontextlost', perdue);

  const lumiere = (part: number, ms = 1200) => mene({ part }, ms);
  return {
    joue(m, { pas: p = 0, part = 0, minute = '' } = {}) {
      fais(() => {
        hautLu = lireCadre().haut;
        const change = moment !== m;
        [moment, pas] = [m, p];
        horloge.oublie('av-porte-s-ouvre');
        horloge.oublie('av-vole');
        mene({ graine: 0 }, 120);
        for (const k of o.reperes.keys()) mene({ [`m${k}`]: 0.8, [`z${k}`]: 0.25 }, 1200);
        const porte = m === 'question' || m === 'juste';
        mene({ porte: porte ? 1 : 0 }, porte ? 1100 : 420);
        mene({ seuil: porte ? 1 : 0 }, 600, { retard: porte ? 500 : 0 });
        if (m !== 'juste') mene({ feu: 0 }, 420);
        mene({ minute: m === 'faux' && minute ? 1 : 0 }, 500, { retard: m === 'faux' ? 1300 : 0 });
        if (minute) e.minute.textContent = minute;
        mene(m === 'lecture' ? { nuit: 0, coin: 0.4 } : { nuit: 1, coin: 1 }, 800);
        const lit = { avant: 0.55 + 0.35 * p, question: 0.62, juste: 0.62 } as const;
        mene({ ecran: m in lit ? lit[m as keyof typeof lit] : 1 }, 1200);
        if (m === 'sure') {
          if (change) lumiere(0.015, 900);
        } else lumiere(porte || m === 'partie' ? 1 : part, m === 'faux' ? 1500 : 1200);
        regarder(1100);
        if (m === 'juste') {
          // The light leaves the screen, and the door opens.
          const partir = () =>
            vole(
              surLEcran(1),
              () => {
                const b = lieuDeLaPorte();
                return [(b[0] + b[2]) / 2, surLEcran(1)[1]];
              },
              620,
              () => {
                mene({ feu: 1 }, 1300, { ease: doux });
                mene({ ecran: 0.5 }, 1500);
                e.seuil.toggleAttribute('data-ouvert', true);
              },
            );
          horloge.attends(o.calme() ? 1 : 900, partir, 'av-porte-s-ouvre');
        } else e.seuil.removeAttribute('data-ouvert');
        remue();
      });
    },
    mesurer(ms = 0) {
      fais(() => {
        hautLu = lireCadre().haut;
        regarder(ms);
      });
    },
    depose(k, r, de) {
      return new Promise((fin) => {
        if (mort) return fin();
        enVol.add(fin);
        const pose = () => {
          enVol.delete(fin);
          fin();
        };
        fais(() => {
          Object.assign(P, { [`m${k}`]: 0, [`z${k}`]: 1.7 });
          o.reperes.set(k, r);
          const b = racine.getBoundingClientRect();
          vole(
            [de[0] - b.left, de[1] - b.top],
            () => auSol(r.ecart * ECART, profondeur(k, r.total)),
            720,
            () => {
              mene({ [`m${k}`]: 1, [`z${k}`]: 0 }, 520, { ease: doux });
              horloge.attends(o.calme() ? 260 : 440, pose, 'av-depose');
            },
          );
          remue();
        });
      });
    },
    tendre(x) {
      const p = borne(((x - racine.getBoundingClientRect().left - P['cx']!) / (P['w']! || 1) + 0.5 - 0.07) / 0.86); // prettier-ignore
      fais(() => {
        horloge.oublie('av-part');
        P['part'] = p;
        sale = true;
        remue();
      });
      return Math.min(CERTITUDES - 1, Math.floor(p * CERTITUDES));
    },
    pose(n) {
      fais(() => {
        mene({ part: n < 0 ? 0.015 : (n + 0.5) / CERTITUDES }, 420, { ease: doux });
        remue();
      });
    },
    apres: (ms, fin, cle) => fais(() => horloge.attends(ms, fin, cle)),
    oublie: (cle) => horloge.oublie(cle),
    fini() {
      mort = true;
      cancelAnimationFrame(image);
      e.toile.removeEventListener('webglcontextlost', perdue);
      peintre?.finir();
      peintre = null;
      for (const fin of enVol) fin();
      enVol.clear();
    },
  };
}
