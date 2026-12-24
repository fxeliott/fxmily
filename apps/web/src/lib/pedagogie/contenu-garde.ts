import 'server-only';

import { cache } from 'react';

import { db } from '@/lib/db';

import { rapporterErreur } from './rapport-erreur';

/**
 * The published content of the formation kept in the memory of the process. `formation_contenus` is the same for every
 * member and only the loader writes it. The version is a fingerprint of the content itself (each row by its key, the
 * hash of its body and its retirement), never an hour: the loader writes the hour its transaction BEGAN, so two loads
 * that overlap could commit a correction under an hour already passed, and the old right answer would go on judging.
 *
 * - A key names content only (`cartes:<module>`, `banque:<famille>:<module>`): no reader kept here takes a member, so
 *   no answer, choice, consent or state of a member is ever stored. What depends on a member (the order of the options,
 *   his attempts) is computed per request from the kept content, never kept.
 * - A failed read is never kept: its entry leaves as soon as it fails.
 * - Two requests on a cold key share the one read in flight, for `DELAI_PARTAGE_MS` at most: a read that hangs on a dead
 *   connection holds its own request, not every one that comes after.
 * - At most `MAX_ENTREES` keys, the least recently used leaves first.
 * - The version costs one short read per page (`cache` of React ; an action reads it once per key). When it cannot be
 *   read, the content is read directly, nothing is kept, and the failure is reported, once a minute at most.
 *
 * Values are shared between requests: a caller copies before it changes anything. Outside production they are frozen,
 * so the first change made to a shared value is a red test, not another member's screen.
 */
const MAX_ENTREES = 64;
const DELAI_PARTAGE_MS = 5_000;
const RAPPORT_TOUTES_LES_MS = 60_000;

type Entree = {
  readonly version: string;
  readonly valeur: Promise<unknown>;
  readonly depuis: number;
  lue: boolean;
};

const entrees = new Map<string, Entree>();

let dernierRapport = -Infinity;

/** The fingerprint of the published content, the served and the retired rows alike. */
export const versionDuContenu = cache(async (): Promise<string> => {
  const lignes = await db.$queryRaw<{ empreinte: string }[]>`
    SELECT count(*) || ' ' || md5(coalesce(string_agg(
      family || '|' || content_key || '|' || hash || '|' || coalesce(retired_at::text, ''),
      ',' ORDER BY family, content_key), '')) AS empreinte
    FROM formation_contenus`;
  const empreinte = lignes?.[0]?.empreinte;
  if (!empreinte) throw new Error('ContenuVersionError');
  return empreinte;
});

/** Frozen in depth, outside production only: the walk has a cost, and a shared value is never changed there either. */
function figer<T>(valeur: T): T {
  if (process.env.NODE_ENV === 'production') return valeur;
  if (valeur && typeof valeur === 'object' && !Object.isFrozen(valeur)) {
    Object.freeze(valeur);
    for (const v of Object.values(valeur)) figer(v);
  }
  return valeur;
}

/** The content `lire` reads, kept under `cle` for the current version of the published content. */
export async function contenuGarde<T>(cle: string, lire: () => Promise<T>): Promise<T> {
  let version: string;
  try {
    version = await versionDuContenu();
  } catch (err) {
    const maintenant = Date.now();
    if (maintenant - dernierRapport >= RAPPORT_TOUTES_LES_MS) {
      dernierRapport = maintenant;
      rapporterErreur('formation.contenu.version', err);
    }
    return lire();
  }
  const presente = entrees.get(cle);
  entrees.delete(cle);
  if (
    presente &&
    presente.version === version &&
    (presente.lue || Date.now() - presente.depuis < DELAI_PARTAGE_MS)
  ) {
    entrees.set(cle, presente);
    return presente.valeur as Promise<T>;
  }
  const valeur = lire().then(figer);
  const entree: Entree = { version, valeur, depuis: Date.now(), lue: false };
  entrees.set(cle, entree);
  if (entrees.size > MAX_ENTREES) {
    const plusVieille = entrees.keys().next().value;
    if (plusVieille !== undefined) entrees.delete(plusVieille);
  }
  valeur.then(
    () => {
      entree.lue = true;
    },
    () => {
      if (entrees.get(cle) === entree) entrees.delete(cle);
    },
  );
  return valeur;
}

/** Tests only: forget every kept value. */
export function viderContenuGarde(): void {
  entrees.clear();
  dernierRapport = -Infinity;
}

/** Tests only: the keys kept, oldest first. */
export function clesGardees(): readonly string[] {
  return [...entrees.keys()];
}
