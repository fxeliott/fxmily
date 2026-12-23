import { COPY, typographier } from '@/lib/pedagogie/copy';
import {
  DESSIN,
  geometrieDuDessin,
  miroirDeCertitude,
  nomAccessibleDuDessin,
  nomDuNiveau,
  type ReponseDuTest,
} from '@/lib/pedagogie/dessin-de-certitude';

/**
 * The mirror of the end test, drawn under the count: above, his line of
 * « Certain » with the numbers of this test ; the blue plan, what his certainty announced, and one line per certainty
 * he used, falling the more he was sure and wrong ; under it, one caption. Named level by level for a screen reader,
 * the drawing itself hidden from it. Fixed: nothing moves. No certainty stored with any answer: no figure at all.
 */
export function DessinDeCertitude({ reponses }: { reponses: readonly ReponseDuTest[] }) {
  const miroir = miroirDeCertitude(reponses);
  if (!miroir) return null;
  const { certain } = miroir;
  // Every answer right: his lines lie on the straight one, and a caption about errors would speak of none. The count says it.
  const sansFaute = reponses.every((r) => r.reussie);
  if (sansFaute && !certain) return null;
  const { hauteur, traits } = geometrieDuDessin(miroir.niveaux);
  return (
    <figure className="fx-calibrage" aria-label={nomAccessibleDuDessin(miroir.niveaux)}>
      {certain ? (
        <p className="fx-calibrage-dit">
          {COPY['controle.certitude']
            .replace('{n}', () => String(certain.dit))
            .replace('{m}', () => String(certain.juste))}
        </p>
      ) : null}
      {sansFaute ? null : (
        <>
          <svg
            className="fx-calibrage-dessin"
            viewBox={`0 0 ${DESSIN.largeur} ${hauteur}`}
            aria-hidden="true"
            focusable="false"
          >
            {traits.map((t) => (
              <path
                key={t.certitude}
                className="fx-calibrage-trait"
                data-certitude={t.certitude}
                d={t.d}
              />
            ))}
            {/* Drawn over the lines: where his answers kept to the plan, the blue stays in sight. */}
            <line
              className="fx-calibrage-plan"
              x1={0}
              y1={DESSIN.haut}
              x2={DESSIN.finDuPlan}
              y2={DESSIN.haut}
            />
            {traits.map((t) => (
              <circle
                key={t.certitude}
                className="fx-calibrage-bout"
                cx={DESSIN.finDuPlan}
                cy={t.yFin}
                r={4.5}
              />
            ))}
            {/* Two ends that meet push the lower names down: a fine trait leads each one back to its end. */}
            {traits.map((t) =>
              t.rappel ? (
                <path key={`rappel-${t.certitude}`} className="fx-calibrage-rappel" d={t.rappel} />
              ) : null,
            )}
            {traits.map((t) => (
              <text
                key={t.certitude}
                className="fx-calibrage-nom"
                x={DESSIN.debutDesNoms}
                y={t.yNom + 5}
              >
                {nomDuNiveau(t.certitude)}
              </text>
            ))}
          </svg>
          <figcaption className="fx-calibrage-legende">
            {typographier(COPY['test.calibrage.legende'])}
          </figcaption>
        </>
      )}
    </figure>
  );
}
