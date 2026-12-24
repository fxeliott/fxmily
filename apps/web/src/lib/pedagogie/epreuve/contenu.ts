import { z } from 'zod';

/**
 * The markets of the exam of a module, as the course stores them (`epreuves/<module>.json`, family `epreuve`): read whole by
 * the server alone. The loader judges the file with this same schema, so a file it accepts is a file the app plays.
 *
 * No import of the app here: the loader reads this file as it is.
 */

/** Quarter-hours before 9 h, then the morning, to 13 h. */
export const VUES = 32;
export const SEANCE = 16;
/** The height of what he sees before 9 h, once scaled. */
export const ETENDUE = 1000;

/** open, high, low, close ; 1 when the high came before the low, read in the minutes of that quarter of an hour. */
const Bougie = z
  .tuple([
    z.number().int(),
    z.number().int(),
    z.number().int(),
    z.number().int(),
    z.union([z.literal(0), z.literal(1)]),
  ])
  .refine(([o, h, l, c]) => h >= Math.max(o, c) && l <= Math.min(o, c), 'une bougie impossible');
export type Bougie = z.infer<typeof Bougie>;
const Bougies = z.array(Bougie).length(VUES + SEANCE);
const nom = z.string().min(8).max(120);

/**
 * A morning. Its scale is the one of the candles he sees before 9 h, 0 to 1000: scaled on the whole morning, the top of the
 * scale would say in the page how far the price is going to go.
 */
export const MatinSchema = z
  .strictObject({ id: z.string().regex(/^matin-\d{2}$/), nom, bougies: Bougies })
  .refine(({ bougies }) => {
    const vues = bougies.slice(0, VUES);
    return (
      Math.min(...vues.map((b) => b[2])) === 0 && Math.max(...vues.map((b) => b[1])) === ETENDUE
    );
  }, 'une echelle qui ne suit pas les bougies vues');
export type Matin = z.infer<typeof MatinSchema>;

/** Another market, a trade already over and lost, and the plan written at 9 h beside it. */
export const InstantSchema = z
  .strictObject({
    id: z.string().regex(/^instant-\d{2}$/),
    nom,
    sens: z.enum(['achat', 'vente']),
    ligne: z.number().int(),
    stop: z.number().int(),
    entree: z.number().int(),
    rangEntree: z.number().int().min(VUES),
    rangSortie: z
      .number()
      .int()
      .max(VUES + SEANCE - 1),
    /** He entered at his line. Never sent before the last act. */
    planSuivi: z.boolean(),
    bougies: Bougies,
  })
  .refine((i) => {
    const s = i.sens === 'achat' ? 1 : -1;
    const sortie = i.bougies[i.rangSortie]!;
    const entree = i.bougies[i.rangEntree]!;
    const pire = (b: Bougie) => (s > 0 ? b[2] : -b[1]);
    return (
      i.rangSortie > i.rangEntree &&
      (i.entree - i.stop) * s > 0 &&
      i.planSuivi === (i.entree === i.ligne) &&
      i.entree <= entree[1] &&
      i.entree >= entree[2] &&
      // His stop is what took him out, and nothing before it did.
      pire(sortie) <= i.stop * s + 1 &&
      i.bougies.slice(i.rangEntree + 1, i.rangSortie).every((b) => pire(b) > i.stop * s) &&
      // Out of his plan, the price never came to his line: else he could have entered there.
      (i.planSuivi || i.bougies.slice(VUES, i.rangSortie + 1).every((b) => pire(b) > i.ligne * s))
    );
  }, 'un trade que ses bougies contredisent');
export type InstantDeMarche = z.infer<typeof InstantSchema>;

/** What an exam asks with the hand. */
export const GESTES_JUGES = ['matin', 'instant', 'case', 'cherche'] as const;
export type GesteJuge = (typeof GESTES_JUGES)[number];
/** The ways a morning leaves its plan, then the three other gestures: each has its passage to see again. */
export const A_REVOIR = [
  'ailleurs',
  'copie',
  'sens',
  'coupe',
  'eloigne',
  'reprend',
  'laisse',
  'instant',
  'case',
  'cherche',
] as const;
export type ARevoir = (typeof A_REVOIR)[number];

const Carte = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const Passage = z.strictObject({
  carte: Carte,
  /** The title of the moment of that card. */
  titre: z.string().min(3).max(90),
  seconde: z.number().int().min(0),
});
export type PassageARevoir = z.infer<typeof Passage>;

export const EpreuveSchema = z
  .strictObject({
    version: z.literal(1),
    /** Where the candles come from, for whoever reads the file. */
    source: z.string().min(20),
    /** What each objective asks beside its questions. */
    objectifs: z.record(z.string(), z.array(z.enum(GESTES_JUGES)).min(1)),
    /** The card where he set his own risk, and the name of what he left there. */
    risque: z.strictObject({ carte: Carte, nom: Carte }),
    revoir: z.record(z.enum(A_REVOIR), Passage),
    matins: z.array(MatinSchema).min(2),
    instants: z.array(InstantSchema).min(1),
  })
  .refine((e) => {
    const ids = [...e.matins, ...e.instants].map((m) => m.id);
    const noms = [...e.matins, ...e.instants].map((m) => m.nom);
    return new Set(ids).size === ids.length && new Set(noms).size === noms.length;
  }, 'un marche en double');
export type Epreuve = z.infer<typeof EpreuveSchema>;
