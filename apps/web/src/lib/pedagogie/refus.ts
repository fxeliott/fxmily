import 'server-only';

import { db } from '@/lib/db';

import { cleCarte } from './evenements';
import { jourParis } from './maitrises';
import type { Paire, Refus } from './refus-mots';
import { refusAllumes } from './refus-reglage';
import { MS_PAR_JOUR } from './seuils';

/**
 * The trades a member let go (`formation_refus`): one row per day, pair and gate, those four columns being its key. The
 * one reader and the one writer of that table, beside the member's export. Each function starts with `ouvert`: the
 * setting, then the card « Dire non » done, for who has not met the nine gates has nothing to touch.
 */
const CARTE = cleCarte('analyse-technique-et-gestion', 'dire-non');
const JOURS = 7;
/** Enough rows to find his last pairs, whatever the length of his history. */
const DERNIERS = 30;

/** The day in Paris, `moins` days before, as the column holds it: midnight UTC of that date. */
const jour = (moins = 0) => new Date((jourParis(new Date()) - moins) * MS_PAR_JOUR);

async function ouvert(userId: string): Promise<boolean> {
  if (!refusAllumes()) return false;
  const finie = await db.learningEvent.findFirst({
    where: { userId, kind: 'unite_completee', unitKey: CARTE },
    select: { id: true },
  });
  return finie !== null;
}

export type RefusDuMembre = {
  /** The pairs of his last refusals, the last day first. */
  readonly paires: readonly Paire[];
  /** How many he noted in the last seven days, today included. */
  readonly sept: number;
};

/** What the block shows him ; null when it is not for him. */
export async function refusDuMembre(userId: string): Promise<RefusDuMembre | null> {
  if (!(await ouvert(userId))) return null;
  const [sept, derniers] = await Promise.all([
    db.formationRefus.count({ where: { userId, jour: { gte: jour(JOURS - 1) } } }),
    db.formationRefus.findMany({
      where: { userId },
      orderBy: [{ jour: 'desc' }, { paire: 'asc' }],
      take: DERNIERS,
      select: { paire: true },
    }),
  ]);
  return { paires: [...new Set(derniers.map((r) => r.paire as Paire))], sept };
}

/** `neuf` false: this very refusal was already noted today, nothing was written. Null: not for him. */
export async function noterRefus(
  userId: string,
  { paire, porte }: Refus,
): Promise<{ readonly jour: string; readonly neuf: boolean } | null> {
  if (!(await ouvert(userId))) return null;
  const le = jour();
  const { count } = await db.formationRefus.createMany({
    data: [{ userId, jour: le, paire, porte }],
    skipDuplicates: true,
  });
  return { jour: le.toISOString().slice(0, 10), neuf: count > 0 };
}

/** Takes back one of his refusals, by its key ; already gone is taken back too. */
export async function annulerRefus(
  userId: string,
  { paire, porte, jour: le }: Refus & { readonly jour: string },
): Promise<boolean> {
  if (!(await ouvert(userId))) return false;
  await db.formationRefus.deleteMany({ where: { userId, jour: new Date(le), paire, porte } });
  return true;
}
