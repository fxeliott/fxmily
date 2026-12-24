/**
 * What the arch of the end shows of his objectives. PURE: the page reads, this only orders, and no rule is decided here:
 * a verdict is the check's (`controle.ts`), what he said is his self-assessment.
 */
import type { VerdictObjectif } from './controle';
import type { EvaluationVue } from './fin-du-module';
import { OBJECTIFS } from './objectifs';
import type { ModuleId } from './parcours';

/** What he said is ahead of what his answers say by this much ; an objective he never assessed claims nothing. */
const DIT = { 'je-sais-le-faire': 2, 'pas-encore': 1, 'je-ne-sais-pas': 0 } as const;
const PROUVE = { acquis: 2, 'pas-encore': 1 } as const;

export function archeDuControle(
  verdicts: readonly Pick<VerdictObjectif, 'id' | 'texte' | 'etat'>[],
  evaluations: readonly EvaluationVue[],
) {
  const dit = (id: string) => evaluations.find((e) => e.id === id)?.etat ?? null;
  // The check not read: his self-assessment alone, as the page says it.
  if (verdicts.length === 0)
    return evaluations.length === 0
      ? null
      : {
          vue: { quoi: 'range', etats: evaluations.map((e) => e.etat) } as const,
          noms: evaluations.map((e) => e.objectif),
          premiere: 0,
        };
  const toi = verdicts.map((v) => dit(v.id));
  // The first one read is the one where he and his answers are the furthest apart: the one worth his minute.
  const ecarts = verdicts.map((v, i) => {
    const e = toi[i];
    return e ? Math.abs(DIT[e] - PROUVE[v.etat]) : 0;
  });
  return {
    vue: { quoi: 'controle', toi, reponses: verdicts.map((v) => v.etat) } as const,
    noms: verdicts.map((v) => v.texte),
    premiere: ecarts.indexOf(Math.max(...ecarts)),
  };
}

/** How many empty places the arch of a module holds: its objectives ; a module that names none yet has the plainest one. */
export const placesDuModule = (module: ModuleId): number =>
  OBJECTIFS.filter((o) => o.id.startsWith(`${module}.`)).length || 4;
