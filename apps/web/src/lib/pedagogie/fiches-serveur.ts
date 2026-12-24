import 'server-only';

import { db } from '@/lib/db';
import { PRIVACY_SECTION_9, type BlocDuTexte } from '@/lib/legal/preavis-formation';

import type { Evenement } from './evenements';
import { faitsDuMembre, type FaitsMembre } from './faits';
import { dejaAilleurs, gestesDeScene, reponsesDuMoment, valeursDeFiche } from './fiches';
import type { GesteGarde } from './fiches';
import { compter, connuDuModule, depotDe, fichesIci, lireEndroit } from './fiches-retour';
import type { Compte, Depot, Endroit, FichesIci } from './fiches-retour';
import { derniereEtape, moduleDontRevientLaPhrase } from './fin-du-module';
import type { ModuleId } from './parcours';
import { assembler, CHOIX_NEUTRE, type Noeud } from './lecon/schema';
import { rapporterErreur } from './rapport-erreur';
import { lireScene, resteADonner, trierReponses, vuesDe, type Reponses, type Scene } from './scene';
import { etapeFermeeDans, lireCarte, moduleDe } from './unite-ouverte';

/**
 * The sheets in the base: rows of the journal (`learning_events`, kind `exercice_joue`), like every other gesture of an
 * exercise. The one reader of these rows, beside his export ; every read asks for one member, the one of the session.
 */
async function lireDepots(userId: string): Promise<readonly Depot[]> {
  const lignes = await db.learningEvent.findMany({
    where: {
      userId,
      kind: 'exercice_joue',
      payload: { path: ['exercice'], equals: 'fiche' },
    },
    orderBy: { recordedAt: 'asc' },
    select: { unitKey: true, payload: true, recordedAt: true },
  });
  // In one card, the very same answer twice in a row is one answer: two tabs sent it together.
  const derniers = new Map<string, string>();
  return lignes.flatMap((l) => {
    const dit = JSON.stringify(l.payload);
    const la = `${l.unitKey}|${place(l.payload as unknown as GesteGarde)}`;
    const encore = l.unitKey?.includes('.carte.') === true && derniers.get(la) === dit;
    derniers.set(la, dit);
    return encore ? [] : (depotDe(l) ?? []);
  });
}

/** What comes back at this place, now. For a page that already opened to him: it judges no access. */
export const fichesDuMembre = async (userId: string, endroit: Endroit): Promise<FichesIci> =>
  fichesIci(await lireDepots(userId), endroit, new Date());

export interface Reprise {
  /** What he did in this card, by the names the engine keeps his answers under. */
  readonly gestes?: Reponses;
  /** What another card of the module already asked, by `<card>/<moment>`. */
  readonly ailleurs?: Reponses;
}
/** The rows of this card in his journal, the oldest first. */
const lignesDeLaCarte = (userId: string, unitKey: string) =>
  db.learningEvent.findMany({
    where: { userId, kind: 'exercice_joue', unitKey },
    orderBy: { recordedAt: 'asc' },
    select: { payload: true, contentHash: true },
  });
type LigneDeCarte = Awaited<ReturnType<typeof lignesDeLaCarte>>[number];
/** What these rows say of the card he is served, under the names the engine keeps his answers: the last word of each. */
function gestesLus(scene: Scene, lignes: readonly LigneDeCarte[], hash: string): Reponses {
  const lues: Record<string, unknown> = {};
  for (const { payload, contentHash } of lignes) {
    const g = payload as unknown as GesteGarde;
    if (g.exercice === 'fiche') Object.assign(lues, reponsesDuMoment(scene, g));
    if (g.exercice === 'scene' && contentHash === hash) Object.assign(lues, g.valeurs);
  }
  // In the order of the card: an answer that depends on another one is read after it.
  const ordre = [...vuesDe(scene.moments).map((v) => v.id), ...Object.keys(lues)];
  return Object.fromEntries(ordre.flatMap((k) => (k in lues ? [[k, lues[k]]] : [])));
}

/**
 * What is still missing to a card crossed by the hand, by the names of its moments ; none, it is done. Read from the base
 * after the write, never from what the browser says it has sent.
 */
export async function resteDeLaCarte(
  userId: string,
  unitKey: string,
  scene: Scene,
  hash: string,
): Promise<readonly string[]> {
  const lues = gestesLus(scene, await lignesDeLaCarte(userId, unitKey), hash);
  return resteADonner(scene.moments, trierReponses(scene.moments, lues, scene.gardes));
}

/**
 * The sentence he has added to a card crossed by the hand, as he wrote it, for his own page: the card offers to read it again.
 * Null without one ; a failed read is reported and answers null.
 */
export async function phraseAjoutee(userId: string, questionKey: string): Promise<string | null> {
  try {
    const la = await db.formationFreeAnswer.findUnique({
      where: { userId_questionKey_moment: { userId, questionKey, moment: 'carte' } },
      select: { answerText: true },
    });
    return la?.answerText ?? null;
  } catch (err) {
    rapporterErreur('formation.read', err);
    return null;
  }
}

/**
 * What a card finds again when he opens it, on any device ; a card that is no scene reads nothing. `hash`: a card
 * rewritten since does not read the ranks of the one before ; its sheets, kept by their keys, stand. A failure is
 * reported and the card opens as on the first day: his answers of another day never stand between him and the course.
 */
export async function repriseDeLaCarte(
  userId: string,
  unitKey: string,
  noeuds: readonly Noeud[],
  hash: string,
): Promise<Reprise> {
  const { scene } = lireScene(noeuds);
  const idModule = moduleDe(unitKey);
  if (!scene || !idModule) return {};
  try {
    const [lignes, depots] = await Promise.all([
      lignesDeLaCarte(userId, unitKey),
      lireDepots(userId),
    ]);
    const gestes = gestesLus(scene, lignes, hash);
    const ailleurs = dejaAilleurs(scene, (f, sujet) => connuDuModule(depots, f, sujet, idModule));
    return {
      ...(Object.keys(gestes).length > 0 ? { gestes } : {}),
      ...(Object.keys(ailleurs).length > 0 ? { ailleurs } : {}),
    };
  } catch (err) {
    rapporterErreur('formation.read', err);
    return {};
  }
}

/** Has he reached this place ? The pages ask the same facts before they open. */
function endroitOuvert(faits: FaitsMembre, e: Endroit): boolean {
  const { actes, entreeVue } = faits;
  if (!entreeVue || e.ou === 'carte') return false;
  if (e.ou === 'visite') return true;
  const fini = (m: ModuleId) => {
    const derniere = derniereEtape(m);
    return derniere !== null && actes[m]?.soumis.has(derniere) === true;
  };
  if (e.ou === 'fin') return fini(e.module);
  if (e.ou === 'compte-rendu') return !etapeFermeeDans(faits, e.module, 'compte-rendu');
  // The module before is ended ; the first one has none. Begun since, its opening stays his to correct.
  const avant = moduleDontRevientLaPhrase(e.module);
  return avant === null || fini(avant);
}

type Joue = Extract<Evenement, { kind: 'exercice_joue' }>;
export type GesteAGarder =
  | { readonly refus: 'invalid_input' | 'unknown_item' | 'step_closed' }
  /** No gesture: nothing in it is kept, or it was already, and nothing is wrong. */
  | {
      readonly gestes: readonly {
        readonly geste: GesteGarde;
        /** The first answer kept for this moment: the cap of the day never drops it, the card would never be done. */
        readonly premier: boolean;
      }[];
      readonly hash: string | null;
      /** The card in scene it belongs to. */
      readonly scene: Scene | null;
    };
/** Which answer a row is: the next one of the same kind takes its place. */
const place = (g: GesteGarde): string =>
  g.exercice === 'fiche' ? `fiche|${g.fiche}|${g.sujet}|${g.moment}` : `scene|${g.moment}`;
/** Every value of `neuves` is already the last word of `tenues`. */
const redit = (
  neuves: Readonly<Record<string, unknown>>,
  tenues: Readonly<Record<string, unknown>>,
) => Object.entries(neuves).every(([k, v]) => JSON.stringify(tenues[k]) === JSON.stringify(v));
/**
 * What is new in this send: the same answer again (a second tab, a page reloaded, a reply lost on its way) writes nothing. Two
 * tabs at the very same instant may still write it twice: the readers of the sheets then see it once (`lireDepots`), and the
 * card is done once (`franchirParLaMain`).
 */
function neufs(gestes: readonly GesteGarde[], lignes: readonly LigneDeCarte[], hash: string) {
  return gestes.flatMap((geste) => {
    const meme = lignes.filter(
      (l) =>
        place(l.payload as unknown as GesteGarde) === place(geste) &&
        (geste.exercice === 'fiche' || l.contentHash === hash),
    );
    const dernier = meme.at(-1);
    if (dernier && redit(geste.valeurs, (dernier.payload as unknown as GesteGarde).valeurs))
      return [];
    return [{ geste, premier: !dernier }];
  });
}
const refus = (r: Extract<GesteAGarder, { refus: unknown }>['refus']): GesteAGarder => ({
  refus: r,
});

/**
 * What the journal keeps of a gesture of a scene, or of a sheet filled elsewhere: judged on the card as he is served it,
 * or on what comes back to him at that place now. Never a name nor an answer the browser made up.
 */
export async function gesteAGarder(userId: string, e: Joue): Promise<GesteAGarder> {
  const g = e.payload;
  const endroit = lireEndroit(e.unitKey);
  const idModule = moduleDe(e.unitKey);
  if (endroit?.ou === 'carte' && idModule && g.exercice === 'scene') {
    const { carte, ouverte } = await lireCarte(userId, idModule, e.unitKey);
    const scene = carte ? lireScene(assembler(carte.lecon, CHOIX_NEUTRE)).scene : null;
    if (!carte || !scene) return refus('unknown_item');
    const gestes = gestesDeScene(scene, g.moment, g.valeurs);
    if (!gestes) return refus('invalid_input');
    if (!ouverte) return refus('step_closed');
    const lignes = await lignesDeLaCarte(userId, e.unitKey);
    return { gestes: neufs(gestes, lignes, carte.hash), hash: carte.hash, scene };
  }
  if (!endroit || endroit.ou === 'carte' || g.exercice !== 'fiche' || g.moment !== null)
    return refus('invalid_input');
  const valeurs = valeursDeFiche(g.fiche, g.sujet, g.valeurs);
  if (!valeurs) return refus('invalid_input');
  const [faits, ici] = await Promise.all([faitsDuMembre(userId), fichesDuMembre(userId, endroit)]);
  if (!endroitOuvert(faits, endroit)) return refus('step_closed');
  const la = [...ici.aFaire, ...ici.faites].find((f) => f.fiche === g.fiche && f.sujet === g.sujet);
  if (!la || !Object.keys(valeurs).every((k) => la.champs.some((c) => c.cle === k)))
    return refus('unknown_item');
  const geste = { ...g, valeurs } as GesteGarde;
  return { gestes: [{ geste, premier: false }], hash: null, scene: null };
}

/**
 * The line of section 9, « Ce que l'app calcule », that a count over time waits for. Proposed wording, not approved by
 * the owner: until it stands in the page, word for word, nothing is counted, whatever the environment says.
 */
export const PHRASE_DU_COMPTE =
  'et, dans les fiches que tu remplis (un trade, ta règle, ton risque), combien de fois tu as donné chaque réponse.';
export const comptesAllumes = (section9: readonly BlocDuTexte[] = PRIVACY_SECTION_9): boolean =>
  process.env.PEDAGOGIE_FICHES_COMPTE === 'oui' &&
  section9.some((b) => b.text.includes(PHRASE_DU_COMPTE));

/** How often each answer he works towards came, at first and lately ; nothing is read while the setting is off. */
export const comptesDuMembre = async (
  userId: string,
  section9: readonly BlocDuTexte[] = PRIVACY_SECTION_9,
): Promise<readonly Compte[]> =>
  comptesAllumes(section9) ? compter(await lireDepots(userId)) : [];
