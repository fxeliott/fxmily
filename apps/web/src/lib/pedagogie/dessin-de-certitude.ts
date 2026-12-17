import { COPY, typographier, type CleCopy } from '@/lib/pedagogie/copy';
import { CERTITUDES, type Certitude } from '@/lib/pedagogie/etats';

/**
 * The mirror of the end test, drawn. PURE: from the answers of his test, the
 * certainty stored with each one and right or wrong (the rows the corrections already read: nothing stored, nothing
 * read more), one level per certainty he used ; each falls from the plan by what it announced minus what his answers
 * showed, never above the plan.
 */

/**
 * What each certainty announces, as a share of right answers: a guess none, rather sure three in four, certain all.
 * The design of the certainty (K2C) names the three buttons and what follows a wrong « Certain », never a share: these
 * are the values of the prototype he chose.
 */
export const ANNONCE_DE_LA_CERTITUDE: Readonly<Record<Certitude, number>> = {
  devine: 0,
  plutot: 0.75,
  certain: 1,
};

/** The frame, in units of its viewBox: the plan and every line end before the names begin, so no line crosses a word. */
export const DESSIN = {
  largeur: 320,
  haut: 14,
  pente: 116,
  depart: 8,
  finDuPlan: 200,
  debutDesNoms: 212,
  ecart: 20,
  bas: 22,
} as const;

export type ReponseDuTest = {
  readonly reussie: boolean;
  readonly certitude?: Certitude | undefined;
};

export type NiveauDuDessin = {
  readonly certitude: Certitude;
  readonly reponses: number;
  readonly justes: number;
  /** What it announced minus what his answers showed, never below zero. */
  readonly chute: number;
};

export type MiroirDeCertitude = {
  readonly niveaux: readonly NiveauDuDessin[];
  /** His line of « Certain » above the drawing, from this test ; null when he never said it here. */
  readonly certain: { readonly dit: number; readonly juste: number } | null;
};

export type TraitDuDessin = {
  readonly certitude: Certitude;
  readonly d: string;
  readonly yFin: number;
  readonly yNom: number;
  /** From the end of its line to its name, when two ends that meet pushed the name down ; null otherwise. */
  readonly rappel: string | null;
};

/** Null when no answer of the test carries a stored certainty: then neither drawing nor caption. */
export function miroirDeCertitude(reponses: readonly ReponseDuTest[]): MiroirDeCertitude | null {
  const niveaux = CERTITUDES.map((certitude) => {
    const siennes = reponses.filter((r) => r.certitude === certitude);
    const justes = siennes.filter((r) => r.reussie).length;
    const annonce = ANNONCE_DE_LA_CERTITUDE[certitude];
    const montre = siennes.length === 0 ? annonce : justes / siennes.length;
    return { certitude, reponses: siennes.length, justes, chute: Math.max(0, annonce - montre) };
  }).filter((n) => n.reponses > 0);
  if (niveaux.length === 0) return null;
  const certain = niveaux.find((n) => n.certitude === 'certain');
  return { niveaux, certain: certain ? { dit: certain.reponses, juste: certain.justes } : null };
}

/** Each line leaves the plan and ends at its fall ; its name sits after the end of the plan. */
export function geometrieDuDessin(niveaux: readonly NiveauDuDessin[]): {
  readonly hauteur: number;
  readonly traits: readonly TraitDuDessin[];
} {
  const { haut, pente, depart, finDuPlan, debutDesNoms, ecart, bas } = DESSIN;
  const fins = niveaux.map((n) => ({ certitude: n.certitude, yFin: haut + n.chute * pente }));
  // The names from the highest end down: two ends that meet push the lower name down.
  const noms = new Map<Certitude, number>();
  let precedent = -Infinity;
  for (const f of [...fins].sort((a, b) => a.yFin - b.yFin)) {
    const y = Math.max(f.yFin, precedent + ecart);
    noms.set(f.certitude, y);
    precedent = y;
  }
  const traits = fins.map(({ certitude, yFin }) => {
    const yNom = noms.get(certitude) ?? yFin;
    return {
      certitude,
      yFin,
      yNom,
      d: `M ${depart} ${haut} C 80 ${haut}, 130 ${yFin}, ${finDuPlan} ${yFin}`,
      // A name pushed down keeps a fine trait back to its end: all right on three levels never reads as a fall.
      rappel: yNom === yFin ? null : `M ${finDuPlan} ${yFin} L ${debutDesNoms - 4} ${yNom}`,
    };
  });
  return { hauteur: Math.max(haut, ...traits.map((t) => t.yNom)) + bas, traits };
}

/** The word of each certainty, in the order of the buttons, from the least sure to the most: one table, the buttons import it. */
export const MOT_CERTITUDE = {
  devine: 'certitude.devine',
  plutot: 'certitude.plutot',
  certain: 'certitude.certain',
} as const satisfies Record<Certitude, CleCopy>;

/** The name of a level: the word of its button, never written twice. */
export function nomDuNiveau(certitude: Certitude): string {
  return COPY[MOT_CERTITUDE[certitude]];
}

/** The name of the figure, level by level: « Certain : 2 justes sur 4. », the words of the count reused. */
export function nomAccessibleDuDessin(niveaux: readonly NiveauDuDessin[]): string {
  return niveaux
    .map((n) =>
      typographier(
        COPY['test.calibrage.niveau']
          .replace('{nom}', () => nomDuNiveau(n.certitude))
          .replace('{justes}', () =>
            // 0 and 1 take the singular in French (« 0 juste »): the singular of the count, its number set.
            n.justes < 2
              ? COPY['test.compte.une-juste'].replace('1', () => String(n.justes))
              : COPY['test.compte.justes'].replace('{n}', () => String(n.justes)),
          )
          .replace('{n}', () => String(n.reponses)),
      ),
    )
    .join(' ');
}
