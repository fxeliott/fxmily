/**
 * The one-off replay of the gains for the members who answered before `formation_gains` existed
 * (scripts/formation-gains-rejouer.ts). A dry run by default: it says what it would store and writes nothing ;
 * `--confirmer` writes. Any option it does not know is refused before any read: an invented option never writes.
 * Its output names no member: a rank, the keys of the gains, the count stored.
 */
import type { Gain } from './maitrises';

export type OptionsRejeu = { readonly confirmer: boolean; readonly membre: string | null };

/** The options, or the reason of the refusal. */
export function lireOptionsRejeu(argv: readonly string[]): OptionsRejeu | string {
  let confirmer = false;
  let membre: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--confirmer') confirmer = true;
    else if (a === '--membre') {
      const v = argv[++i];
      if (!v || v.startsWith('--') || membre !== null) return 'membre_invalid';
      membre = v;
    } else return 'unknown_option';
  }
  return { confirmer, membre };
}

export type ClientRejeu = {
  /** The members who have at least one attempt. */
  readonly membres: () => Promise<readonly string[]>;
  readonly constater: (userId: string) => Promise<readonly Gain[]>;
  readonly dejaGagnes: (userId: string) => Promise<ReadonlySet<string>>;
  readonly ranger: (userId: string, gains: readonly Gain[]) => Promise<number>;
  readonly ecrireLigne: (ligne: string) => void;
};

/** Runs the replay ; its exit code: 0 done, 2 refused. */
export async function rejouerGains(argv: readonly string[], client: ClientRejeu): Promise<number> {
  const opts = lireOptionsRejeu(argv);
  if (typeof opts === 'string') {
    client.ecrireLigne(JSON.stringify({ event: 'refused', reason: opts }));
    return 2;
  }
  const tous = await client.membres();
  const membres = opts.membre === null ? tous : tous.filter((m) => m === opts.membre);
  let neufs = 0;
  let ranges = 0;
  for (const [rang, userId] of membres.entries()) {
    const deja = await client.dejaGagnes(userId);
    const dus = (await client.constater(userId)).filter((g) => !deja.has(g.cle));
    neufs += dus.length;
    const n = opts.confirmer && dus.length > 0 ? await client.ranger(userId, dus) : 0;
    ranges += n;
    client.ecrireLigne(
      JSON.stringify({
        event: opts.confirmer ? 'written' : 'dry_run',
        rang,
        gains: dus.map((g) => g.cle),
        ranges: n,
      }),
    );
  }
  client.ecrireLigne(
    JSON.stringify({
      event: 'summary',
      confirmer: opts.confirmer,
      membres: membres.length,
      dus: neufs,
      ranges,
    }),
  );
  return 0;
}
