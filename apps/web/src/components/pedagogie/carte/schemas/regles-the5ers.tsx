import type { SchemaProps } from './commun';
import { TableauRegles } from './tableau-regles';

/**
 * Schema `regles-the5ers` (module 3): the programmes of this firm, its rules in the order of the other table. One programme
 * says two of them in one breath (« objectif … et plancher … chacune »): that breath is never cut.
 */
const ORDRE = ['objectif', 'limite', 'plancher', 'jours', 'levier'] as const;

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  return (
    <TableauRegles id={id} lignes={lignes} ordre={ORDRE} videoId={videoId} onRevoir={onRevoir} />
  );
}
