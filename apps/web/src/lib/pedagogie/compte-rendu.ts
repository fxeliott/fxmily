/**
 * The replay report of modules 4 and 5 (step `compte-rendu`, REGLES §8 ter and §8 quinquies ①): its names, its bounds,
 * the reading of its two forms. Pure: the screen reads its bounds here, the server its rules (`compte-rendu-serveur.ts`).
 *
 * Two times. « Avant »: the six ex-ante rubrics of RUBRIQUES_COMPTE_RENDU, written before the replay moves on, sealed by
 * the server in `training_ex_antes` (append-only), never changed after. « Après »: what he keeps from it (`lecon`), a
 * free answer of key `<module>.compte-rendu`, moment `apres`, written with the completion of the step ; and, if he
 * wants, how the replay ended, in three words, under the one name a reader of the process must exclude (CHAMP_ISSUE):
 * never a note, never an input of progress. Asked in words, never in R: R is only taught in module 5.
 */
import { CHAMP_ISSUE, RUBRIQUES_COMPTE_RENDU } from './constants';
import { moduleParcours, MODULES, type ModuleId } from './parcours';

/** The version of the grid, written with every sealed « avant » (`instrument_version`). */
export const VERSION_GRILLE = 'compte-rendu-replay-v1';

export const RUBRIQUES_AVANT = RUBRIQUES_COMPTE_RENDU.filter((r) => r.partie === 'ex-ante').map(
  (r) => r.id,
) as readonly Exclude<(typeof RUBRIQUES_COMPTE_RENDU)[number]['id'], 'lecon'>[];
export type RubriqueAvant = (typeof RUBRIQUES_AVANT)[number];
export type Avant = Readonly<Record<RubriqueAvant, string>>;

/** The field of the « après », the seventh rubric. */
export const CHAMP_APRES = 'lecon';
export const MOMENT_APRES = 'apres';
/** The moment of the optional outcome: the one name CHAMP_ISSUE gives to what no correction may read. */
export const MOMENT_ISSUE = CHAMP_ISSUE;
export const ISSUES = ['cible', 'invalidation', 'ni-l-un-ni-l-autre'] as const;
export type Issue = (typeof ISSUES)[number];

/** A short answer per rubric of the « avant » (one idea each), in characters as the browser counts them. */
export const RUBRIQUE_MAX = 600;
/** The « après », as long as any free answer (REPONSE_MAX of the formation actions). */
export const APRES_MAX = 4000;

export type RaisonRefus = 'vide' | 'trop-long' | 'invalide';
export type ChampRefuse = { readonly champ: string; readonly raison: RaisonRefus };

/** Whether a slug names a module whose chain holds the report (modules 4 and 5 today). */
export function aCompteRendu(module: string): module is ModuleId {
  return (
    (MODULES as readonly string[]).includes(module) &&
    moduleParcours(module as ModuleId).etapes.some((e) => e.type === 'compte-rendu')
  );
}

/** The key of the report: the step key, the sealed key, the question key of its « après ». */
export const cleCompteRendu = (module: ModuleId): string => `${module}.compte-rendu`;

/** Whether a free answer belongs to a report (its « après » and its outcome never cross to the accompaniment). */
export const estCompteRendu = (questionKey: string): boolean =>
  questionKey.endsWith('.compte-rendu');

export const adresseCompteRendu = (module: ModuleId): string => `/formation/compte-rendu/${module}`;

/** A raw field: a string, or nothing (a file or a missing field counts as empty). */
export const champ = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === 'string' ? v : '';
};

/**
 * One text judged against its bound: too long on the raw text (what the browser's `maxLength` already holds), empty
 * once cleaned (`nettoyer`, the server's `safeFreeText`).
 */
export function jugerTexte(
  nom: string,
  brut: string,
  max: number,
  nettoyer: (t: string) => string,
): { readonly texte: string } | ChampRefuse {
  if (brut.length > max) return { champ: nom, raison: 'trop-long' };
  const texte = nettoyer(brut).trim();
  return texte ? { texte } : { champ: nom, raison: 'vide' };
}
