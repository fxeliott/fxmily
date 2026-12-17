import { estClasseAppareil, type ClasseAppareil } from './erreurs-appareil';
import { CLE_ENTREE, cleEtape } from './evenements';
import { errorFields } from './ouverture-core';
import { chaineOuverte } from './parcours';
import {
  faitsNecessaires,
  regleOuverture,
  STATUTS_ADMIS,
  type FaitsDuMembre,
  type ReglageOuverture,
} from './regle-ouverture';

/**
 * The three numbers of the opening: the decision core of `scripts/formation-chiffres.ts`, read only.
 *
 * 1 `ouvrent`: members who touched « Commencer » (`unite_deverrouillee` on the entry key; a second touch is one);
 * 2 `premiereEtape`: members who completed the first step of module 1; 3 `module1Fini`: its last step. Distinct
 * members, keys read in the path; admins and every account ever given as a test account are excluded, and
 * every account the formation does not admit (a status outside `STATUTS_ADMIS`, a deletion scheduled).
 * The output is numbers only: the admin keeps each one (no table, no scheduled task).
 *
 * The fourth number: `erreursParJour`, the browser errors of the formation per Paris day
 * and device class, one entry per day of `formation_erreurs_appareil`, the oldest first. Per day, never one sum: the
 * admin reads the days from the opening, so the closed phase (testers, admins, the deliberate error of its proof)
 * never hides in the number of the opening. That table holds no member, by design: unlike the three
 * others, a day counts every session the formation let in. Its reader absent: printed null, never guessed.
 */

export interface ChiffresUser {
  id: string;
  role: string;
  /** `UserStatus`: only a status of `STATUTS_ADMIS` enters the denominator. */
  status: string;
  /** A scheduled deletion (the account keeps `active` for a day): no number counts it. */
  deletedAt: Date | null;
}

/**
 * The denominator's statuses: the rule's own list (`STATUTS_ADMIS`, `active` only since a product decision)
 * an inclusion, never an exclusion: a status added later stays out. The numerators read the same list
 * so an account the denominator never counts is counted in no number.
 */
const STATUTS_COMPTES: ReadonlySet<string> = new Set(STATUTS_ADMIS);
export interface ChiffresEvent {
  userId: string;
  kind: string;
  unitKey: string | null;
}
export interface ChiffresDeps {
  listUsers(): Promise<ChiffresUser[]>;
  /** The journal rows of the two kinds read here (the command may filter on the kind, never on anything else). */
  listEvents(): Promise<ChiffresEvent[]>;
  /** The test lists of the setting row, or null when the row is absent. */
  readTestAccounts(): Promise<{ comptesTest: string[]; comptesTestVus: string[] } | null>;
  /** The access rule for one member. Absent: the denominator is printed null, never guessed. */
  isPermitted?: ((userId: string) => Promise<boolean>) | undefined;
  /** The rows of `formation_erreurs_appareil` (every day). Absent: the fourth number is printed null. */
  listErreursAppareil?: (() => Promise<ChiffresErreurAppareil[]>) | undefined;
  log(line: string): void;
}

/** One row of `formation_erreurs_appareil`: its Paris day (a SQL date, read at UTC midnight), its class, its count. */
export interface ChiffresErreurAppareil {
  jour: Date;
  classe: string;
  compte: number;
}

/**
 * A counted member's facts, when the rule needs them: never a test account (excluded by the run), so his consent is
 * never read, and his gesture only chooses between two closed answers (`pause` or none), which changes no `permis`.
 */
const FAITS_DU_DENOMINATEUR: FaitsDuMembre = { accord: false, aCommence: false };

/**
 * `isPermitted` by the opening rule itself, asked as `acces-formation.ts` asks it, so the denominator never guesses a
 * rule of its own: facts only when `faitsNecessaires` says so, none in `tous`, where every admitted member is
 * permitted. Nothing is read for it but the setting row the caller gives.
 */
export function permisParLaRegle(
  reglage: ReglageOuverture | null,
): (userId: string) => Promise<boolean> {
  return async (userId) => {
    const faits = faitsNecessaires(reglage, userId) ? FAITS_DU_DENOMINATEUR : null;
    return regleOuverture({ userId, admin: false }, reglage, faits).statut === 'permis';
  };
}

/** Exit code: 0 printed, 2 crashed. */
export async function runFormationChiffres(deps: ChiffresDeps): Promise<number> {
  try {
    const m1 = chaineOuverte()[0];
    const first = m1?.etapes[0];
    const last = m1?.etapes.at(-1);
    if (!m1 || !first || !last)
      throw Object.assign(new Error('module 1 absent'), { name: 'PathEmpty' });
    const firstKey = cleEtape(m1.id, first.type);
    const lastKey = cleEtape(m1.id, last.type);

    const tests = await deps.readTestAccounts();
    const excluded = new Set([...(tests?.comptesTest ?? []), ...(tests?.comptesTestVus ?? [])]);
    const users = await deps.listUsers();
    const counted = new Set(
      users.filter((u) => u.role === 'member' && !excluded.has(u.id)).map((u) => u.id),
    );

    // The numerators count only the accounts the denominator can count (an admitted
    // status, no deletion scheduled), so a suspended account who opened is counted nowhere. Not a bound on every run:
    // the numerators read the journal's whole history and the denominator the rule at the time of the run, so once the
    // setting leaves `tous` (a pause) the numerators stay and the denominator is 0.
    const actifs = new Set(
      users.filter((u) => STATUTS_COMPTES.has(u.status) && u.deletedAt === null).map((u) => u.id),
    );
    const ouvrent = new Set<string>();
    const premiereEtape = new Set<string>();
    const module1Fini = new Set<string>();
    for (const e of await deps.listEvents()) {
      if (!counted.has(e.userId) || !actifs.has(e.userId)) continue;
      if (e.kind === 'unite_deverrouillee' && e.unitKey === CLE_ENTREE) ouvrent.add(e.userId);
      if (e.kind === 'unite_completee' && e.unitKey === firstKey) premiereEtape.add(e.userId);
      if (e.kind === 'unite_completee' && e.unitKey === lastKey) module1Fini.add(e.userId);
    }

    let denominateur: number | null = null;
    if (deps.isPermitted) {
      denominateur = 0;
      for (const id of counted) if (actifs.has(id) && (await deps.isPermitted(id))) denominateur++;
    }

    // A class outside the three cannot be written (the migration's check constraint): none is invented here either.
    let erreursParJour: ({ jour: string } & Record<ClasseAppareil, number>)[] | null = null;
    if (deps.listErreursAppareil) {
      const parJour = new Map<string, Record<ClasseAppareil, number>>();
      for (const r of await deps.listErreursAppareil()) {
        if (!estClasseAppareil(r.classe)) continue;
        const jour = r.jour.toISOString().slice(0, 10);
        const classes = parJour.get(jour) ?? { iphone: 0, android: 0, ordinateur: 0 };
        classes[r.classe] += r.compte;
        parJour.set(jour, classes);
      }
      erreursParJour = [...parJour]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([jour, classes]) => ({ jour, ...classes }));
    }

    deps.log(
      JSON.stringify({
        event: 'chiffres',
        ouvrent: ouvrent.size,
        premiereEtape: premiereEtape.size,
        module1Fini: module1Fini.size,
        erreursParJour,
        denominateur,
        comptesTestExclus: excluded.size,
      }),
    );
    return 0;
  } catch (error) {
    deps.log(JSON.stringify({ event: 'crashed', ...errorFields(error) }));
    return 2;
  }
}
