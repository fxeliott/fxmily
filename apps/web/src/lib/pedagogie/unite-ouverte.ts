import 'server-only';

import { cleCarte } from '@/lib/pedagogie/evenements';
import { etapeOuverte, preuvesDuModule } from '@/lib/pedagogie/etats';
import { faitsDuMembre, type FaitsMembre } from '@/lib/pedagogie/faits';
import { CarteRefusee, cartesServies, type CarteServie } from '@/lib/pedagogie/lecons';
import { MODULES, moduleParcours, type ModuleId, type TypeEtape } from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

/**
 * What the two writers of a unit share: the gestures of an exercise (`jouerExerciceAction`) and the traces of
 * reading (`noterTrace`). Out of the actions file of the formation because that file starts with 'use server':
 * everything it exports becomes an action any page can call, and these helpers take a member's id.
 */

/** The module of a key `<module>.<rest>`, or null outside the closed list. */
export function moduleDe(cle: string): ModuleId | null {
  const slug = cle.slice(0, cle.indexOf('.'));
  return (MODULES as readonly string[]).includes(slug) ? (slug as ModuleId) : null;
}

/**
 * E12, REGLES §12: an act counts only on a step that is open for the member, read from his facts
 * (`faitsDuMembre`, one read) along the chain (`preuvesDuModule`, then `etapeOuverte`). The moment
 * « avant » of a free question (the pre-question, the mirror at the start of a module) asks only that
 * the module is open, i.e. its first step. A closed step is refused before any write: stored, the act
 * would count later, out of order.
 */
export function etapeFermeeDans(
  faits: FaitsMembre,
  module: ModuleId,
  type: TypeEtape | 'debut-du-module',
): boolean {
  const { actes, entreeVue } = faits;
  // Until « Commencer » was touched on the entry screen (the risk statement said once),
  // every step is closed, the first one too: an action called directly never acts before it.
  if (!entreeVue) return true;
  const etapes = moduleParcours(module).etapes;
  const etape = type === 'debut-du-module' ? etapes[0] : etapes.find((e) => e.type === type);
  return !etape || !etapeOuverte(etape, preuvesDuModule(module, actes));
}

/**
 * The served cards of the module, with their hash. A refused card (`CarteRefusee`: a content defect,
 * the module is not served) serves no question ; any other error (the database) is thrown to the
 * caller, never read as a missing question.
 */
export async function servies(module: ModuleId): Promise<readonly CarteServie[]> {
  try {
    return await cartesServies(module);
  } catch (e) {
    if (e instanceof CarteRefusee) return [];
    throw e;
  }
}

/**
 * The card of a key as the page of that card serves it, and whether it is open to this member: the entry seen
 * (« Commencer »), his module open (published, its first step open), and every served card before it done (the page
 * sends him back to the first one that is not, `[module]/[carte]/page.tsx`). Two reads, in parallel: his facts and
 * the served cards. `carte` is undefined when the key names no served card. A failure of the base is thrown.
 */
export async function lireCarte(
  userId: string,
  idModule: ModuleId,
  unitKey: string,
): Promise<{ readonly carte: CarteServie | undefined; readonly ouverte: boolean }> {
  const [faits, cartes] = await Promise.all([faitsDuMembre(userId), servies(idModule)]);
  const cles = cartes.map((c) => cleCarte(idModule, c.lecon.carte));
  const rang = cles.indexOf(unitKey);
  const ouverte =
    !etapeFermeeDans(faits, idModule, 'debut-du-module') &&
    cles.slice(0, rang).every((k) => faits.sousUnites.has(k));
  return { carte: cartes[rang], ouverte };
}

/**
 * Rows kept per unit and per member over one day, far above any real use (a run of the simulator every three
 * minutes, day and night ; a slice of reading every two minutes) ; a page that loops on a send stops filling the base.
 */
export const LIGNES_PAR_JOUR = 500;
const JOUR_MS = 24 * 60 * 60 * 1000;
/** The start of the day a cap counts, on the server's clock (never the browser's). */
export const depuisUnJour = (): Date => new Date(Date.now() - JOUR_MS);

/**
 * The caps this process already reported today, one mark per scope, member, unit and day: a page that loops past its
 * cap is reported once, never once per send. The scope is in the mark so that a cap of the
 * gestures never silences a cap of the traces of the same card. Kept in memory only, emptied when it grows.
 */
const plafondsSignales = new Set<string>();

/** Reports a cap once per scope, member, unit and day, by the scope and the name of the error alone (never the member). */
export function signalerPlafondUneFois(
  portee: `formation.${string}`,
  userId: string,
  unitKey: string,
  erreur: Error,
): void {
  const marque = `${portee}|${userId}|${unitKey}|${new Date().toISOString().slice(0, 10)}`;
  if (plafondsSignales.has(marque)) return;
  if (plafondsSignales.size >= 1000) plafondsSignales.clear();
  plafondsSignales.add(marque);
  rapporterErreur(portee, erreur);
}
