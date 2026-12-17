import type { ReactNode } from 'react';

import { COPY } from '@/lib/pedagogie/copy';

import { BlocTexte, type Revoir } from './bloc-texte';

/**
 * The analogy, a matter of its own, one plane lower than the schemas and the
 * question (flat, no shadow ; in the light theme a grey recessed into the floor, never a white card). Its drawing, when
 * the registry has one (named by the block, `id=analogie-carte-3`), lives inside it: the image and its words are one thing.
 */
export function BlocAnalogie({
  texte,
  videoId,
  onRevoir,
  schema,
}: {
  texte: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
  schema?: ReactNode | undefined;
}) {
  return (
    <aside className="fx-analogie" aria-label={COPY['carte.analogie.libelle']}>
      <p className="fx-analogie-libelle" aria-hidden="true">
        {COPY['carte.analogie.libelle']}
      </p>
      <BlocTexte texte={texte} videoId={videoId} onRevoir={onRevoir} />
      {schema}
    </aside>
  );
}
