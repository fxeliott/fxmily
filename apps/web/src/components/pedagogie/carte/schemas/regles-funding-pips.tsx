import type { SchemaProps } from './commun';
import { TableauRegles } from './tableau-regles';

/** Schema `regles-funding-pips` (module 3): the models of this firm, in the order the card writes their rules. */
const ORDRE = ['objectif', 'limite', 'plancher', 'jours', 'levier'] as const;

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  return (
    <TableauRegles id={id} lignes={lignes} ordre={ORDRE} videoId={videoId} onRevoir={onRevoir} />
  );
}
