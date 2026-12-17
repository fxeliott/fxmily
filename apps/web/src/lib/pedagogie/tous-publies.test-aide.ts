import { chaineOuverte, publication, type Publication } from './parcours';

/**
 * Every open module of the structure published: the state the tests written before « le module 1
 * seul » assume. They pass it explicitly as the last parameter `p` ; the real state is the single
 * source of parcours.ts. Defined here once.
 */
export const TOUS: Publication = publication(chaineOuverte().map((m) => m.id));
