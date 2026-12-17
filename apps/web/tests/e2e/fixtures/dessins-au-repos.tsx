import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';

import { Schema as Analogie } from '@/components/pedagogie/carte/schemas/analogie-carte-3';
import { Schema as Partir } from '@/components/pedagogie/carte/schemas/ce-qui-peut-partir';
import { Schema as Analyste } from '@/components/pedagogie/carte/schemas/celui-qui-a-analyse-et-toi';
import { Schema as Profils } from '@/components/pedagogie/carte/schemas/cinq-profils';
import type { SchemaProps } from '@/components/pedagogie/carte/schemas/commun';
import { Schema as Juger } from '@/components/pedagogie/carte/schemas/deux-facons-de-juger-une-perte';
import { Schema as Chaine } from '@/components/pedagogie/carte/schemas/la-chaine-du-besoin';
import { Schema as Placement } from '@/components/pedagogie/carte/schemas/placement-ou-trading';
import { Schema as Cases } from '@/components/pedagogie/carte/schemas/quatre-cases';

/**
 * The browser side of `dessins-au-repos-rendu.spec.ts`: bundled by the spec as one IIFE (`Dessins`), of which only the
 * JS chunk is kept (a CSS file imported by a schema is dropped, never rendered). It mounts one schema with
 * `createRoot` (client render: no server render, no hydration), with fixed props and fictive lines only (never a
 * member, never a real card text). The eight schemas that move are listed here BY HAND: one added to
 * the app without being added here and to `PLANCHER` is judged by nothing.
 */
const GENERIQUES = [
  'Ligne fictive un : une definition fictive.',
  'Ligne fictive deux : une autre definition.',
  'Ligne fictive trois : encore une.',
];
const JUGER = [
  'Un cote fictif : cible une, cible deux. Rien de fictif a en tirer.',
  'L autre cote fictif : une question fictive ? Issue une : une suite fictive. Issue deux : une autre suite.',
];
const CASES = [
  'Decision fictive A, resultat fictif X : verdict fictif un.',
  'Decision fictive B, resultat fictif X : verdict fictif deux.',
  'Decision fictive A, resultat fictif Y : verdict fictif trois.',
  'Decision fictive B, resultat fictif Y : verdict fictif quatre.',
];

const DESSINS: Record<string, readonly [ComponentType<SchemaProps>, readonly string[]]> = {
  'analogie-carte-3': [Analogie, GENERIQUES],
  'ce-qui-peut-partir': [Partir, GENERIQUES],
  'celui-qui-a-analyse-et-toi': [Analyste, GENERIQUES],
  'cinq-profils': [Profils, GENERIQUES],
  'deux-facons-de-juger-une-perte': [Juger, JUGER],
  'la-chaine-du-besoin': [Chaine, GENERIQUES],
  'placement-ou-trading': [Placement, GENERIQUES],
  'quatre-cases': [Cases, CASES],
};

export const noms = (): string[] => Object.keys(DESSINS);

export function monter(nom: string, ou: Element | null): void {
  const dessin = DESSINS[nom];
  if (!dessin || !ou) throw new Error(`dessin inconnu ou sans place : ${nom}`);
  const [Dessin, lignes] = dessin;
  createRoot(ou).render(
    <Dessin
      id={nom}
      lignes={lignes}
      texte="Texte fictif."
      attributs={{}}
      carte={1}
      videoId={null}
    />,
  );
}
