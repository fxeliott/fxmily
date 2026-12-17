import { useId } from 'react';

import { COPY, typographier } from '@/lib/pedagogie/copy';

import { SurfaceSchema, type SchemaProps } from './commun';

/**
 * Card 9, schema `la-grille-des-dix-questions`: the ten questions of
 * the block, in their order, and nothing else. Fxmily's answers live in the reviewed text of the card, which is the
 * reference: drawn here as well, each answer had two copies, and the drawing's copy had already drifted from the card
 * (three `{a-completer}` slots where the card now says the figures are not counted yet). A question the block does
 * not carry is not drawn: the list shows what the card says, never a stand-in.
 */

/** « 1. D'où vient l'argent de celui qui parle ? » into its number and its question. */
export function lireQuestions(lignes: readonly string[]): ReadonlyMap<number, string> {
  const m = new Map<number, string>();
  for (const l of lignes) {
    const q = /^(\d{1,2})\.\s+(.+)$/u.exec(l.trim());
    if (q) m.set(Number(q[1]), typographier(q[2]!));
  }
  return m;
}

export function Schema({ id, lignes }: SchemaProps) {
  const base = useId();
  const questions = [...lireQuestions(lignes)].sort(([a], [b]) => a - b);
  return (
    <SurfaceSchema
      id={id}
      className="fx-dix"
      titre={<span id={`${base}-titre`}>{COPY['schema.la-grille-des-dix-questions.titre']}</span>}
    >
      <ul className="fx-dix-liste" aria-labelledby={`${base}-titre`}>
        {questions.map(([n, q]) => (
          <li key={n} className="fx-dix-ligne">
            <span className="fx-dix-question">
              <span className="fx-dix-num">{n}</span>
              <span className="fx-dix-texte">{q}</span>
            </span>
          </li>
        ))}
      </ul>
    </SurfaceSchema>
  );
}
