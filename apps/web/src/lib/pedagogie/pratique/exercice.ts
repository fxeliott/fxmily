import { z } from 'zod';

import type { Bougie, Champ } from '@/lib/pedagogie/gravure/b-carte5-bougie';

/**
 * Practice on a real market (format v1). An exercise is a JSON file of the private course repository: the app
 * only animates it, so no text of an exercise is ever written in the code. The schema is CLOSED: an unknown field is
 * refused, so a key mistyped by an author never passes silently. Below it, pure functions: where each candle stands (by
 * its RANK, never by its date: a weekend leaves no hole), the price scale fitted to the visible window, the verdict of a
 * step, the note of the process, the first step that diverges, the cell of the two-by-two grid.
 */

export const UNITES = ['W1', 'D1', 'H4', 'H1'] as const;

const INSTANT = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
const MINUTE = z.string().regex(/^\d{2}:[0-5]\d:[0-5]\d$/);
const SLUG = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const TEXTE = z.string().regex(/\S/);
const ID_ETAPE = z.string().regex(/^e\d+$/);
const UNITE = z.enum(UNITES);

const CITATION = z.strictObject({ minute: MINUTE, citation: TEXTE });

const COMMUN_ETAPE = {
  id: ID_ETAPE,
  unite: UNITE,
  question: TEXTE,
  /** Absent: a step of free reading, never judged. */
  attendu: z.number().int().nonnegative().optional(),
  /** One code per option, `null` on the right one: the misconception an option reveals. */
  pieges: z.array(SLUG.nullable()).optional(),
  /** The written rule of the method, said when he has no phrase on the step. */
  regle: TEXTE.optional(),
  eliott: z.array(CITATION).min(1).optional(),
};

const ETAPE_CHOIX = z.strictObject({
  ...COMMUN_ETAPE,
  type: z.literal('choix'),
  options: z.array(TEXTE).min(2),
});

const ZONE = z.strictObject({
  nom: z.string().regex(/^[A-Z]$/),
  haut: z.number().positive(),
  bas: z.number().positive(),
  dit: TEXTE,
});

const ETAPE_ZONE = z.strictObject({
  ...COMMUN_ETAPE,
  type: z.literal('zone-a-choisir'),
  zones: z.array(ZONE).min(2),
  attendu_note: TEXTE.optional(),
});

const TRANCHE = z.strictObject({ unite: UNITE, depuis: INSTANT });

export const ExerciceSchema = z
  .strictObject({
    id: SLUG,
    version: z.literal(1),
    famille: z.enum(['replay', 'coup-d-oeil', 'piege', 'processus-ou-resultat', 'ecrit']),
    notions: z.array(z.string().regex(/^\d+(?:\.\d+)*$/)),
    notions_note: TEXTE.optional(),
    categorie: SLUG,
    difficulte: z.number().int().min(1).max(5),
    source: z.strictObject({
      enregistrement: TEXTE,
      date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      minute: MINUTE.optional(),
      nature: TEXTE,
      groupe: z.boolean(),
      position_eliott: z.boolean(),
    }),
    marche: z.strictObject({
      instrument: z.string().regex(/^[A-Z]{6}$/),
      prix: TEXTE,
      coupe: INSTANT,
      unites: z.array(UNITE).optional(),
      contexte: TRANCHE,
      detail: TRANCHE,
      film: z.strictObject({
        unite: UNITE,
        depuis: INSTANT,
        jusqua: INSTANT,
        /**
         * His phrase said at the open, shown once in the film beside the gap between the close and the open: a minute
         * that names one of the exercise's citations, and the number of its first words kept (the rest becomes « [...] »).
         */
        ouverture: z
          .strictObject({ minute: MINUTE, mots: z.number().int().positive().optional() })
          .optional(),
      }),
    }),
    contexte: z.strictObject({ phrase: TEXTE, biais: TEXTE.nullable() }),
    etapes: z.array(z.discriminatedUnion('type', [ETAPE_CHOIX, ETAPE_ZONE])).min(1),
    note_processus: z.strictObject({ regles: z.array(TEXTE).min(1) }),
    issue: z.strictObject({
      dit_par_eliott: z.boolean(),
      minute: MINUTE.optional(),
      faits: TEXTE.optional(),
      sens: z.enum(['hausse', 'baisse', 'range']),
    }),
    suite_meme_pari: z
      .strictObject({ question: TEXTE, eliott: z.array(CITATION).min(1).optional() })
      .optional(),
    estompage: z.array(ID_ETAPE),
    relecture: z.strictObject({
      auteur: TEXTE,
      relecteur: TEXTE.nullable(),
      citations_verifiees: z.boolean(),
    }),
  })
  .superRefine((ex, ctx) => {
    const faute = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: 'custom', message, path });
    const ids = ex.etapes.map((e) => e.id);
    if (new Set(ids).size !== ids.length) faute('deux etapes portent le meme id', ['etapes']);
    ex.etapes.forEach((e, i) => {
      const n = nombreDOptions(e);
      if (e.attendu !== undefined && e.attendu >= n)
        faute("l'attendu sort des options", ['etapes', i, 'attendu']);
      if (e.pieges && e.pieges.length !== n) faute('un piege par option', ['etapes', i, 'pieges']);
      if (e.attendu !== undefined && e.pieges?.[e.attendu])
        faute('la bonne reponse ne porte pas de piege', ['etapes', i, 'pieges']);
      if (e.type === 'zone-a-choisir')
        e.zones.forEach((zone, j) => {
          if (zone.haut <= zone.bas)
            faute('le haut est au-dessus du bas', ['etapes', i, 'zones', j]);
        });
    });
    if (
      new Set(ex.estompage).size !== ex.estompage.length ||
      ex.estompage.some((id) => !ids.includes(id))
    )
      faute("l'estompage nomme chaque etape une fois au plus", ['estompage']);
    if (ex.marche.film.depuis <= ex.marche.coupe || ex.marche.film.jusqua <= ex.marche.film.depuis)
      faute('le film commence apres la coupe et finit apres son debut', ['marche', 'film']);
    const ouverture = ex.marche.film.ouverture;
    if (ouverture && !citationsDe(ex).some((c) => c.minute === ouverture.minute))
      faute("la phrase de l'ouverture nomme une citation de l'exercice", [
        'marche',
        'film',
        'ouverture',
      ]);
  });

/** Every phrase of his an exercise carries, steps first, then the same bet. */
function citationsDe(ex: {
  etapes: readonly { eliott?: readonly { minute: string; citation: string }[] | undefined }[];
  suite_meme_pari?:
    | { eliott?: readonly { minute: string; citation: string }[] | undefined }
    | undefined;
}) {
  return [...ex.etapes.flatMap((e) => e.eliott ?? []), ...(ex.suite_meme_pari?.eliott ?? [])];
}

export type Exercice = z.infer<typeof ExerciceSchema>;
export type Etape = Exercice['etapes'][number];
export type Zone = z.infer<typeof ZONE>;

const BOUGIE_PRIX = z.strictObject({
  t: INSTANT,
  o: z.number().positive(),
  h: z.number().positive(),
  l: z.number().positive(),
  c: z.number().positive(),
});
const SERIE = z.strictObject({ unite: UNITE, bougies: z.array(BOUGIE_PRIX).min(1) });

/** The real prices of an exercise, already cut: what he sees before the cut, then the film after it. */
export const BougiesExerciceSchema = z
  .strictObject({
    instrument: z.string().regex(/^[A-Z]{6}$/),
    coupe: INSTANT,
    contexte: SERIE,
    detail: SERIE,
    film: SERIE,
  })
  .superRefine((f, ctx) => {
    for (const nom of ['contexte', 'detail', 'film'] as const) {
      f[nom].bougies.forEach((b, i, toutes) => {
        const faute = (message: string) =>
          ctx.addIssue({ code: 'custom', message, path: [nom, 'bougies', i] });
        if (b.h < Math.max(b.o, b.c) || b.l > Math.min(b.o, b.c))
          faute('la meche contient le corps');
        if (i > 0 && b.t <= toutes[i - 1]!.t) faute('les bougies avancent dans le temps');
        if ((nom === 'film') !== b.t > f.coupe)
          faute(
            nom === 'film' ? 'le film vient apres la coupe' : 'rien apres la coupe avant le film',
          );
      });
    }
  });

export type BougiesExercice = z.infer<typeof BougiesExerciceSchema>;
export type PrixBougie = BougiesExercice['film']['bougies'][number];

/** A window of a series, by rank: `debut` included, `fin` excluded. */
export interface Fenetre {
  readonly debut: number;
  readonly fin: number;
}
/** The prices at the top and at the bottom of a field. */
export interface Echelle {
  readonly haut: number;
  readonly bas: number;
}

/** The share of the visible amplitude left above and below, so a wick never touches the frame. */
export const MARGE_PRIX = 0.08;

/**
 * The price scale of a window: its highest high and lowest low (and the prices it must show, `inclure`), with a margin.
 * A flat window (one flat candle, a market that did not move) still has a height: a thousandth of its price.
 */
export function echelleDe(
  bougies: readonly PrixBougie[],
  { debut, fin }: Fenetre,
  inclure: readonly number[] = [],
  marge = MARGE_PRIX,
): Echelle {
  if (
    !Number.isInteger(debut) ||
    !Number.isInteger(fin) ||
    debut < 0 ||
    fin <= debut ||
    fin > bougies.length
  )
    throw new RangeError(`fenetre ${debut}..${fin} hors de ${bougies.length} bougies`);
  let haut = Number.NEGATIVE_INFINITY;
  let bas = Number.POSITIVE_INFINITY;
  for (const b of bougies.slice(debut, fin)) {
    haut = Math.max(haut, b.h);
    bas = Math.min(bas, b.l);
  }
  for (const p of inclure) {
    haut = Math.max(haut, p);
    bas = Math.min(bas, p);
  }
  if (haut - bas <= 0) {
    const d = Math.abs(haut) * 1e-3 || 1e-3;
    haut += d;
    bas -= d;
  }
  const m = (haut - bas) * marge;
  return { haut: haut + m, bas: bas - m };
}

/** Where a price stands in a field of this height: the top at 0, the price rising when `y` falls. */
export const yDe = (prix: number, { haut, bas }: Echelle, hauteur: number) =>
  ((haut - prix) / (haut - bas)) * hauteur;

/** The share of its step a body takes: wide enough to read, a gap between neighbours. */
const PART_CORPS = 0.62;
/** A wick never shorter than this share of the field: a flat candle (high = low) still has a height to grow from. */
const MECHE_MIN = 0.002;

export interface Placement {
  readonly bougies: Bougie[];
  readonly champ: Champ;
  readonly echelle: Echelle;
  readonly pas: number;
}

/**
 * The candles of a window in a field: each at the middle of its step by its RANK in the window (a weekend, a holiday
 * leave no hole: the market is read candle after candle), the prices on the scale of the visible window.
 */
export function placerBougies(
  bougies: readonly PrixBougie[],
  fenetre: Fenetre,
  { largeur, hauteur }: { largeur: number; hauteur: number },
  inclure: readonly number[] = [],
): Placement {
  const echelle = echelleDe(bougies, fenetre, inclure);
  const pas = largeur / (fenetre.fin - fenetre.debut);
  const min = hauteur * MECHE_MIN;
  const y = (p: number) => yDe(p, echelle, hauteur);
  const placees = bougies.slice(fenetre.debut, fenetre.fin).map((b, i) => {
    let haut = y(b.h);
    let bas = y(b.l);
    if (bas - haut < min) {
      const centre = (haut + bas) / 2;
      haut = centre - min / 2;
      bas = centre + min / 2;
    }
    return { x: (i + 0.5) * pas, ouvre: y(b.o), ferme: y(b.c), haut, bas };
  });
  return {
    bougies: placees,
    champ: { largeur, hauteur, demi: (pas * PART_CORPS) / 2 },
    echelle,
    pas,
  };
}

export interface ZonePlacee {
  readonly haut: number;
  readonly bas: number;
  /** Some of it is in the field. */
  readonly dedans: boolean;
  /** It goes beyond the field, so an edge is cut. */
  readonly coupee: boolean;
}

/** A zone (a band of prices) in a field: cut to the field, and said absent when none of it is visible. */
export function placerZone(
  zone: { haut: number; bas: number },
  echelle: Echelle,
  hauteur: number,
): ZonePlacee {
  const yHaut = yDe(zone.haut, echelle, hauteur);
  const yBas = yDe(zone.bas, echelle, hauteur);
  const dedans = yBas > 0 && yHaut < hauteur;
  const haut = Math.min(Math.max(yHaut, 0), hauteur);
  const bas = Math.min(Math.max(yBas, 0), hauteur);
  return { haut, bas, dedans, coupee: dedans && (haut !== yHaut || bas !== yBas) };
}

/** The first rank whose candle opens at or after `instant` (UTC ISO texts compare as text) ; the length when none. */
export function rangDepuis(bougies: readonly PrixBougie[], instant: string): number {
  const i = bougies.findIndex((b) => b.t >= instant);
  return i === -1 ? bougies.length : i;
}

export interface Camera {
  readonly sx: number;
  readonly sy: number;
  readonly tx: number;
  readonly ty: number;
}

/**
 * The frame that goes down a unit: the transform that brings a part of a wide window (its last days, at the scale of the
 * finer unit) onto the whole field, in shares of the field (origin top left, the scale first).
 */
export function camera(n: number, cible: Fenetre, large: Echelle, fine: Echelle): Camera {
  const x0 = cible.debut / n;
  const x1 = cible.fin / n;
  const y0 = (large.haut - fine.haut) / (large.haut - large.bas);
  const y1 = (large.haut - fine.bas) / (large.haut - large.bas);
  const sx = 1 / (x1 - x0);
  const sy = 1 / (y1 - y0);
  return { sx, sy, tx: -x0 * sx, ty: -y0 * sy };
}

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
export const transformDe = ({ sx, sy, tx, ty }: Camera) =>
  `translate(${r4(tx * 100)}%, ${r4(ty * 100)}%) scale(${r4(sx)}, ${r4(sy)})`;

export type Verdict = 'juste' | 'ecart' | 'sans-attendu';

export const nombreDOptions = (e: Etape) =>
  e.type === 'choix' ? e.options.length : e.zones.length;

const INSECABLE = String.fromCharCode(0xa0);

/** The words of a choice, as he chose it: the option, or the zone and what it is. */
export function texteDuChoix(etape: Etape, choix: number): string {
  if (etape.type === 'choix') return etape.options[choix] ?? '';
  const zone = etape.zones[choix];
  return zone ? `${zone.nom}${INSECABLE}: ${zone.dit}` : '';
}

/** A step against its expected answer: right, apart (with the trap of the option), or a free reading never judged. */
export function evaluerEtape(
  etape: Etape,
  choix: number,
): { verdict: Verdict; piege: string | null } {
  if (!Number.isInteger(choix) || choix < 0 || choix >= nombreDOptions(etape))
    throw new RangeError(`choix ${choix} hors des options de ${etape.id}`);
  if (etape.attendu === undefined) return { verdict: 'sans-attendu', piege: null };
  if (choix === etape.attendu) return { verdict: 'juste', piege: null };
  return { verdict: 'ecart', piege: etape.pieges?.[choix] ?? null };
}

export interface LigneNote {
  readonly etape: Etape;
  readonly choix: number;
  readonly verdict: Verdict;
  readonly piege: string | null;
}
export interface NoteProcessus {
  readonly lignes: readonly LigneNote[];
  readonly justes: number;
  /** The steps that have an expected answer. */
  readonly jugees: number;
  readonly regles: readonly string[];
}

/** The note of the PROCESS, shown before the film: each decision against the plan, never against what the market did. */
export function noteDuProcessus(ex: Exercice, choix: readonly number[]): NoteProcessus {
  if (choix.length !== ex.etapes.length)
    throw new RangeError(`${choix.length} decisions pour ${ex.etapes.length} etapes`);
  const lignes = ex.etapes.map((etape, i) => ({
    etape,
    choix: choix[i]!,
    ...evaluerEtape(etape, choix[i]!),
  }));
  return {
    lignes,
    justes: lignes.filter((l) => l.verdict === 'juste').length,
    jugees: lignes.filter((l) => l.verdict !== 'sans-attendu').length,
    regles: ex.note_processus.regles,
  };
}

/** The first step of his chain that leaves the plan (the correction goes back to it) ; null when none does. */
export function premierPasDivergent(ex: Exercice, choix: readonly number[]): number | null {
  const i = noteDuProcessus(ex, choix).lignes.findIndex((l) => l.verdict === 'ecart');
  return i === -1 ? null : i;
}

/**
 * The hardest step, told when every decision is right: among the steps he commented, the one with the most traps (the
 * first on a tie) ; the first step when he commented none.
 */
export function pasLePlusDifficile(ex: Exercice): number {
  let meilleur = 0;
  let plus = -1;
  ex.etapes.forEach((e, i) => {
    if (!e.eliott) return;
    const n = (e.pieges ?? []).filter((p) => p !== null).length;
    if (n > plus) {
      plus = n;
      meilleur = i;
    }
  });
  return meilleur;
}

export interface CaseCadran {
  readonly decision: 'juste' | 'a-revoir';
  readonly marche: 'a-baisse' | 'n-a-pas-baisse';
}

/** The cell of the two-by-two grid: the decision judged on its own, crossed with what the market did. */
export const caseDuCadran = (
  decisionJuste: boolean,
  sens: Exercice['issue']['sens'],
): CaseCadran => ({
  decision: decisionJuste ? 'juste' : 'a-revoir',
  marche: sens === 'baisse' ? 'a-baisse' : 'n-a-pas-baisse',
});

/** A held breath in a sequence of births: from rank `apres` on, every candle starts `ms` later. */
export interface Pause {
  readonly apres: number;
  readonly ms: number;
}

/** When the candle of this rank starts to be born. */
export const departDe = (rang: number, ecart: number, pause?: Pause) =>
  rang * ecart + (pause && rang >= pause.apres ? pause.ms : 0);

/**
 * The share of its birth a candle has reached `ms` after the start: one after another every `ecart`, each in `duree`
 * (and, with a pause, the later ones after it). It depends on the TIME elapsed only, never on how many frames ran.
 */
export const naissance = (rang: number, ms: number, ecart: number, duree: number, pause?: Pause) =>
  Math.min(1, Math.max(0, (ms - departDe(rang, ecart, pause)) / duree));

/** How long `n` births last. */
export const dureeDesNaissances = (n: number, ecart: number, duree: number, pause?: Pause) =>
  n <= 0 ? 0 : departDe(n - 1, ecart, pause) + duree;

export interface Niveau {
  readonly prix: number;
  readonly texte: string;
}

/** The steps a price axis may take, in a power of ten: round prices only. */
const PAS_RONDS = [1, 1.5, 2, 2.5, 3, 4, 5] as const;
/** No level this close to the top or the bottom of the field: its label would be cut. */
const BORD_DES_NIVEAUX = 0.05;

/** A price as it is read in French: the comma, the decimals of the step. */
export const prixLu = (prix: number, decimales: number) =>
  prix.toFixed(decimales).replace('.', ',');

/**
 * The levels of a price axis: round prices inside the scale (never at its very edge), four or five when a round step
 * gives them, otherwise the count nearest to it (the larger on a tie) ; from the top down.
 */
export function niveauxDePrix({ haut, bas }: Echelle): Niveau[] {
  const amplitude = haut - bas;
  if (!(amplitude > 0)) return [];
  const de = bas + amplitude * BORD_DES_NIVEAUX;
  const a = haut - amplitude * BORD_DES_NIVEAUX;
  const puissance = Math.floor(Math.log10(amplitude));
  let meilleur: { pas: number; decimales: number; n: number } | null = null;
  for (let p = puissance - 2; p <= puissance; p += 1) {
    for (const m of PAS_RONDS) {
      const pas = m * 10 ** p;
      const n = Math.floor(a / pas + 1e-9) - Math.ceil(de / pas - 1e-9) + 1;
      const decimales = Math.max(0, -p + (Number.isInteger(m) ? 0 : 1));
      const ecart = (x: number) => Math.abs(x - 4.5);
      if (
        !meilleur ||
        ecart(n) < ecart(meilleur.n) ||
        (ecart(n) === ecart(meilleur.n) && n > meilleur.n)
      )
        meilleur = { pas, decimales, n };
    }
  }
  if (!meilleur || meilleur.n <= 0) return [];
  const { pas, decimales } = meilleur;
  const niveaux: Niveau[] = [];
  for (let k = Math.floor(a / pas + 1e-9); k * pas >= de - pas * 1e-9; k -= 1) {
    const prix = Number((k * pas).toFixed(decimales + 2));
    niveaux.push({ prix, texte: prixLu(prix, decimales) });
  }
  return niveaux;
}

const HEURE = 3_600_000;

/**
 * The day of the forex market an instant belongs to: a day opens at 17:00 in New York (21:00 or 22:00 UTC), so the
 * Sunday evening open is already Monday. Returned as the UTC midnight of that day.
 */
export function jourDeMarche(instant: string): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
  }).formatToParts(new Date(instant));
  const v = (type: string) => Number(parts.find((x) => x.type === type)?.value);
  const local = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour')) + 7 * HEURE;
  const d = new Date(local);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

const formeDe = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options });
const MOIS_COURT = formeDe({ month: 'short' });
const JOUR_COURT = formeDe({ weekday: 'short', day: 'numeric' });
const JOUR_LONG = formeDe({ weekday: 'long', day: 'numeric' });
const DATE_LONGUE = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export interface Repere {
  readonly rang: number;
  readonly texte: string;
}

/**
 * The time marks under a chart: a month at its first candle (daily and weekly charts), a day of the market at its first
 * candle (finer units) ; a mark is dropped when it would stand closer than `place` (a share of the width) to the one
 * before it, or too near the right edge for its label.
 */
export function reperesDeTemps(
  bougies: readonly PrixBougie[],
  unite: (typeof UNITES)[number],
  place = 0.14,
): Repere[] {
  const parMois = unite === 'D1' || unite === 'W1';
  const n = bougies.length;
  const reperes: Repere[] = [];
  let avant = '';
  bougies.forEach((b, rang) => {
    const jour = jourDeMarche(b.t);
    const cle = parMois ? jour.toISOString().slice(0, 7) : jour.toISOString().slice(0, 10);
    if (cle === avant) return;
    avant = cle;
    const dernier = reperes.at(-1);
    if (dernier && (rang - dernier.rang) / n < place) return;
    if (rang / n > 1 - place / 2) return;
    reperes.push({
      rang,
      texte: parMois ? MOIS_COURT.format(jour) : JOUR_COURT.format(jour),
    });
  });
  return reperes;
}

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

/** The day of a cut as it is said: « Vendredi 16 ». */
export const jourDeLaCoupe = (instant: string) =>
  majuscule(JOUR_LONG.format(jourDeMarche(instant)));

/** The evening he prepares, in France: « dimanche 18 octobre ». */
export const dateDuMoment = (instant: string) => DATE_LONGUE.format(new Date(instant));

/** His phrase at the open, from the file: the citation its minute names, cut after its first words by « [...] ». */
export function phraseDOuverture(ex: Exercice): { texte: string; minute: string } | null {
  const ouverture = ex.marche.film.ouverture;
  if (!ouverture) return null;
  const c = citationsDe(ex).find((x) => x.minute === ouverture.minute);
  if (!c) return null;
  const mots = c.citation.trim().split(/\s+/);
  if (ouverture.mots === undefined || ouverture.mots >= mots.length)
    return { texte: c.citation, minute: c.minute };
  const debut = mots
    .slice(0, ouverture.mots)
    .join(' ')
    .replace(/[\s,;:.!?]+$/u, '');
  return { texte: `${debut} [...]`, minute: c.minute };
}

/** A minute of a recording as it is read: « 24:10 », the hour only when there is one. */
export function minuteLue(minute: string): string {
  const [h = '00', m = '00', s = '00'] = minute.split(':');
  return h === '00' ? `${m}:${s}` : `${Number(h)}:${m}:${s}`;
}

/** The cut falls on a Friday (UTC): its last close is the close of the week. */
export const coupeUnVendredi = (instant: string) => new Date(instant).getUTCDay() === 5;
