/**
 * Lesson schema of the pedagogy module.
 *
 * contrat : REGLES §8 (closed list of block types), §8 ter (Adaptation: one lesson is one tree,
 * `corps` blocks identical to the byte for every member, slots only, two variants at most and only
 * for the first lesson of a module), §8 quinquies ⑤ (card grammar, interaction and immersion
 * floors), §12 (scaffolding: worked example, completion, autonomous).
 *
 * A lesson is the typed tree of one card ("carte" is the interface word, `Lecon` the code type).
 * Its written form is the one `scripts/pedagogie/couverture-cours.mjs` already measures: a block
 * opens on a line `::: <type> [cle=valeur ...]` and closes on a line `:::` ; HTML comments are
 * removed first. The block types are the enum below, which contains the interactive and immersive
 * types of that script (a unit test imports them from it: one list, never two).
 *
 * A node belongs to the `corps` unless its `fente` attribute names one of the three slots the
 * adaptation may touch (the exercise order is the same for all):
 *   - `ouverture` : blocks `fente=ouverture variante=a|b`, one variant is shown ;
 *   - `blocs-pourquoi` : blocks `fente=blocs-pourquoi`, shown or not ;
 *   - `longueur-par-omission` : blocks `fente=longueur-par-omission`, omitted or not.
 * `assembler` is the only function that turns a lesson and a choice of slots into what a member
 * reads; `serialiserCorps` lets a test prove that the corps never forks.
 */
import { z } from 'zod';

import { lireGraphique } from '../graphique';
import { OBJECTIFS } from '../objectifs';
import { MODULES } from '../parcours';
import { fautesDeFiches } from '../fiches';
import { fautesDesMots } from '../glossaire';
import { lireScene } from '../scene';

import { SCHEMAS_RETIRES } from './schemas-retires';

/** Closed list of block types: REGLES §8 plus the interactive types the coverage script counts. */
export const TYPES_BLOC = [
  'definition',
  'analogie',
  'schema',
  'capture',
  // The real chart: real candles and the few marks that say where to look (graphique.ts reads and refuses it).
  'graphique',
  'checklist',
  'exercice',
  'exercice-court',
  'question-libre',
  'citation',
  'piege',
  'hors-perimetre',
  'auto-eval',
  'lien-replay',
  // The risk simulator of cards 5 and 7. couverture-cours.mjs reads it as a block and counts it
  // in neither floor (not in INTERACTIFS nor IMMERSIFS) until its exception is written.
  'simulateur',
  // What goes further than the trunk of a card: the same words for every member, folded until he opens it. No question
  // and no exercise can stand in it (a block holds no block). That no notion is said only there is read by a person: no
  // check knows which words of a card say which notion.
  'approfondir',
  // What a member reads once he has sent his own answer to the question above it: an answer that holds, and three points
  // to check in his. The page leaves it out until then (`sansCorriges`): it never reaches a browser before his answer.
  'corrige',
  // A card in scene: its stage, then its moments ; what stands under a moment is its written course (scene.ts reads and
  // refuses them). A card that carries neither stays exactly what it is.
  'scene',
  'moment',
] as const;
export type TypeBloc = (typeof TYPES_BLOC)[number];

/** The simulators the screen draws (closed list: a typo is refused at load, never drawn as a stand-in). */
export const ID_SIMULATEURS = ['simulateur-risque'] as const;
/** `serie`: the streaks of losses with his risk (card 5) ; `double`: the same size, or doubling after a loss (card 7). */
export const REGLAGES_SIMULATEUR = ['serie', 'double'] as const;
const ATTRIBUTS_SIMULATEUR = ['id', 'reglage'];
/** An analogy names its drawing by `id`, and may sit in a slot of the adaptation: nothing else. */
const ATTRIBUTS_ANALOGIE = ['id', 'fente', 'variante'];

/** The three slots the adaptation may touch, and nothing else. */
export const FENTES = ['ouverture', 'blocs-pourquoi', 'longueur-par-omission'] as const;
export type Fente = (typeof FENTES)[number];
export type Role = 'corps' | Fente;

/** Variants of the opening (REGLES §8 ter: two at most). a: the objective first ; b: a question first. */
export const VARIANTES = ['a', 'b'] as const;
export type Variante = (typeof VARIANTES)[number];

/** Scaffolding of an exercise block, entry form for all, the member moves up alone (REGLES §12). */
export const ETAYAGES = ['exemple-travaille', 'completion', 'autonome'] as const;

/** A worked example crosses decision quality and outcome ; these two crossings are required per module. */
export const CROISEMENTS_REQUIS = ['bon-processus/perte', 'mauvais-processus/gain'] as const;

/** The points to check in his own answer, under each corrected answer. */
export const CORRIGE_POINTS = 3;

const cle = z.string().regex(/^[a-z][a-z0-9-]*$/);
/** Id of a schema block, as `SCHEMAS_RETIRES` names it. */
export const ID_SCHEMA = /^[a-z0-9][a-z0-9-]*$/;
const NOTION_ID = /^[a-z0-9-]+\.[a-z0-9-]+$/;

export const BlocSchema = z
  .object({
    type: z.enum(TYPES_BLOC),
    attributs: z.record(cle, z.string().min(1)),
    texte: z.string(),
  })
  .strict();
export type Bloc = z.infer<typeof BlocSchema>;

export const NoeudSchema = z.discriminatedUnion('nature', [
  z.object({ nature: z.literal('texte'), texte: z.string().min(1) }).strict(),
  z.object({ nature: z.literal('bloc'), bloc: BlocSchema }).strict(),
]);
export type Noeud = z.infer<typeof NoeudSchema>;

/** Role of a node, from its attributes only: the content never decides its own slot. */
export function roleDe(n: Noeud): Role {
  if (n.nature === 'texte') return 'corps';
  const f = n.bloc.attributs['fente'];
  return f === 'ouverture' || f === 'blocs-pourquoi' || f === 'longueur-par-omission' ? f : 'corps';
}

/** What he reads before he has answered: the card without its corrected answers. */
export const sansCorriges = (noeuds: readonly Noeud[]): readonly Noeud[] =>
  noeuds.filter((n) => !(n.nature === 'bloc' && n.bloc.type === 'corrige'));

/**
 * Width of a card name: the key of its production, `<module>.carte.<carte>`, fills the 64 of
 * `unit_key` with the longest module (28 characters) and a name of 29. A published name is never
 * renamed nor withdrawn once the formation is open.
 */
export const CARTE_NOM_MAX = 29;

export const LeconSchema = z
  .object({
    module: z.enum(MODULES),
    carte: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .max(CARTE_NOM_MAX),
    videoId: z
      .string()
      .regex(/^[0-9]{6,12}$/)
      .nullable(),
    premiereDuModule: z.boolean(),
    /** Notions the card serves: the adaptation reads the member's demonstrated state on them. */
    notions: z.array(z.string().regex(NOTION_ID)).min(1),
    /** The objective the card serves: an id of `OBJECTIFS` in the card's own module. */
    objectif: z.string(),
    noeuds: z.array(NoeudSchema).min(1),
  })
  .strict()
  .superRefine((l, ctx) => {
    // The objective is required and belongs to the card's module ; an id
    // absent from OBJECTIFS, or of another module, refuses the card at load: never served without one.
    if (!OBJECTIFS.some((o) => o.id === l.objectif && o.module === l.module))
      ctx.addIssue({ code: 'custom', path: ['objectif'], message: 'objectif hors du module' });
    const variantes = new Set<string>();
    l.noeuds.forEach((n, i) => {
      if (n.nature !== 'bloc') return;
      const a = n.bloc.attributs;
      const chemin = (k: string) => ['noeuds', i, 'bloc', 'attributs', k];
      if (a['fente'] !== undefined && !(FENTES as readonly string[]).includes(a['fente']))
        ctx.addIssue({ code: 'custom', path: chemin('fente'), message: 'fente inconnue' });
      if (a['fente'] === 'ouverture') {
        if (
          a['variante'] === undefined ||
          !(VARIANTES as readonly string[]).includes(a['variante'])
        )
          ctx.addIssue({ code: 'custom', path: chemin('variante'), message: 'variante a ou b' });
        else variantes.add(a['variante']);
      }
      // A schema is withdrawn by its id, so a schema block carries one, in the
      // grammar of a key (`SCHEMAS_RETIRES` compares ids exactly).
      if (n.bloc.type === 'schema' && !ID_SCHEMA.test(a['id'] ?? ''))
        ctx.addIssue({ code: 'custom', path: chemin('id'), message: 'schema sans id' });
      // A simulator names its drawing and its setting, and nothing else (no risk, no rate, no seed in
      // the card: the system is fixed in simulateur.ts and the risk field starts empty).
      if (n.bloc.type === 'simulateur') {
        if (!(ID_SIMULATEURS as readonly string[]).includes(a['id'] ?? ''))
          ctx.addIssue({ code: 'custom', path: chemin('id'), message: 'simulateur inconnu' });
        if (!(REGLAGES_SIMULATEUR as readonly string[]).includes(a['reglage'] ?? ''))
          ctx.addIssue({
            code: 'custom',
            path: chemin('reglage'),
            message: 'reglage serie ou double',
          });
        for (const k of Object.keys(a))
          if (!ATTRIBUTS_SIMULATEUR.includes(k))
            ctx.addIssue({
              code: 'custom',
              path: chemin(k),
              message: 'attribut de simulateur inconnu',
            });
      }
      // A chart is read whole or refused: a candle whose high does not hold its body, a word that finds no free place.
      if (n.bloc.type === 'graphique')
        for (const message of lireGraphique(a, n.bloc.texte).fautes)
          ctx.addIssue({ code: 'custom', path: ['noeuds', i, 'bloc', 'texte'], message });
      // « ::: analogie dessin=analogie-carte-3 » was read as an analogy without a
      // drawing, and the screen showed its words alone. A key the screen does not read is refused, never ignored.
      if (n.bloc.type === 'analogie')
        for (const k of Object.keys(a))
          if (!ATTRIBUTS_ANALOGIE.includes(k))
            ctx.addIssue({
              code: 'custom',
              path: chemin(k),
              message: 'attribut d analogie inconnu',
            });
      // Same rule for what goes further: it names nothing, and a fold with no word is refused, never drawn empty.
      if (n.bloc.type === 'approfondir') {
        for (const k of Object.keys(a))
          ctx.addIssue({
            code: 'custom',
            path: chemin(k),
            message: 'attribut d approfondissement inconnu',
          });
        if (n.bloc.texte.trim() === '')
          ctx.addIssue({
            code: 'custom',
            path: ['noeuds', i, 'bloc', 'texte'],
            message: 'approfondissement vide',
          });
      }
      // A corrected answer stands right under its question and names it ; three points to check, no more, no fewer.
      if (n.bloc.type === 'corrige') {
        const avant = l.noeuds[i - 1];
        if (
          Object.keys(a).join() !== 'id' ||
          avant?.nature !== 'bloc' ||
          avant.bloc.type !== 'question-libre' ||
          avant.bloc.attributs['id'] !== a['id'] ||
          // Only the production of the card is answered on the card: the question of another moment is shown elsewhere.
          avant.bloc.attributs['moment'] !== undefined
        )
          ctx.addIssue({ code: 'custom', path: chemin('id'), message: 'corrige sans sa question' });
        const lignes = n.bloc.texte.split('\n').filter((x) => x.trim() !== '');
        const points = lignes.filter((x) => x.startsWith('- ')).length;
        if (points !== CORRIGE_POINTS || points === lignes.length || lignes[0]!.startsWith('- '))
          ctx.addIssue({
            code: 'custom',
            path: ['noeuds', i, 'bloc', 'texte'],
            message: 'corrige : une reponse, puis trois points',
          });
      }
      if (a['etayage'] !== undefined && !(ETAYAGES as readonly string[]).includes(a['etayage']))
        ctx.addIssue({ code: 'custom', path: chemin('etayage'), message: 'etayage inconnu' });
      if (a['etayage'] === 'exemple-travaille') {
        if (!['bon', 'mauvais'].includes(a['processus'] ?? ''))
          ctx.addIssue({
            code: 'custom',
            path: chemin('processus'),
            message: 'processus bon ou mauvais',
          });
        if (!['gain', 'perte'].includes(a['issue'] ?? ''))
          ctx.addIssue({ code: 'custom', path: chemin('issue'), message: 'issue gain ou perte' });
        // Auto-explication : l'exemple travaille pose au membre au
        // moins une question a laquelle il repond avant de lire la suite.
        if (!n.bloc.texte.includes('?'))
          ctx.addIssue({
            code: 'custom',
            path: ['noeuds', i, 'bloc', 'texte'],
            message: 'exemple travaille sans question au membre',
          });
      }
    });
    const { scene, fautes } = lireScene(l.noeuds);
    for (const message of [
      ...fautes,
      ...(scene ? [...fautesDeFiches(scene), ...fautesDesMots(scene)] : []),
    ])
      ctx.addIssue({ code: 'custom', path: ['noeuds'], message });
    l.notions.forEach((notion, k) => {
      if (!notion.startsWith(`${l.module}.`))
        ctx.addIssue({ code: 'custom', path: ['notions', k], message: 'notion hors du module' });
    });
    if (variantes.size > 1 && !l.premiereDuModule)
      ctx.addIssue({
        code: 'custom',
        path: ['premiereDuModule'],
        message: 'deux variantes : premiere lecon seulement',
      });
  });
export type Lecon = z.infer<typeof LeconSchema>;

/** The choice the adaptation makes, one value per slot and nothing else. */
export const ChoixFentesSchema = z
  .object({ ouverture: z.enum(VARIANTES), blocsPourquoi: z.boolean(), omission: z.boolean() })
  .strict();
export type ChoixFentes = z.infer<typeof ChoixFentesSchema>;

/** Choice when no profile exists or the member refused adaptation: everything shown, first variant. */
export const CHOIX_NEUTRE: ChoixFentes = { ouverture: 'a', blocsPourquoi: true, omission: false };

/** A schema block whose id is in `retires`: withdrawn for every member. */
const estRetire = (n: Noeud, retires: readonly string[]) =>
  n.nature === 'bloc' && n.bloc.type === 'schema' && retires.includes(n.bloc.attributs['id'] ?? '');

/**
 * What a member reads: corps nodes in file order, the chosen opening variant (the first variant
 * when the chosen one does not exist), why-blocks and omissible blocks per choice. The schemas
 * named by `retires` (by default `SCHEMAS_RETIRES`) are removed first, for every
 * member and every choice, as if the card did not carry them: never at loading, the stored card
 * keeps them.
 */
export function assembler(
  l: Lecon,
  choix: ChoixFentes,
  retires: readonly string[] = SCHEMAS_RETIRES,
): Noeud[] {
  const gardes = l.noeuds.filter((n) => !estRetire(n, retires));
  const presentes = new Set(
    gardes.flatMap((n) =>
      n.nature === 'bloc' && roleDe(n) === 'ouverture' ? [n.bloc.attributs['variante']] : [],
    ),
  );
  // Repli sur la PREMIERE variante presente dans le fichier, jamais sur la lettre 'a' : une lecon qui ne
  // porte que 'b' perdrait sinon son ouverture pour tous les membres sans registre socratique.
  const variante = presentes.has(choix.ouverture) ? choix.ouverture : [...presentes][0];
  return gardes.filter((n) => {
    const role = roleDe(n);
    if (role === 'corps') return true;
    if (role === 'ouverture')
      return n.nature === 'bloc' && n.bloc.attributs['variante'] === variante;
    if (role === 'blocs-pourquoi') return choix.blocsPourquoi;
    return !choix.omission;
  });
}

/** Canonical text of the corps: the same lesson gives the same string for every member. */
export function serialiserCorps(noeuds: readonly Noeud[]): string {
  return noeuds
    .filter((n) => roleDe(n) === 'corps')
    .map((n) =>
      n.nature === 'texte'
        ? `T\u0000${n.texte}`
        : `B\u0000${n.bloc.type}\u0000${Object.keys(n.bloc.attributs)
            .sort()
            .map((k) => `${k}=${n.bloc.attributs[k]}`)
            .join('\u0001')}\u0000${n.bloc.texte}`,
    )
    .join('\u0002');
}

/** Crossings of decision quality and outcome that the worked examples of a set of lessons miss. */
export function croisementsManquants(lecons: readonly Lecon[]): string[] {
  const vus = new Set<string>();
  for (const l of lecons)
    for (const n of l.noeuds)
      if (n.nature === 'bloc' && n.bloc.attributs['etayage'] === 'exemple-travaille')
        vus.add(`${n.bloc.attributs['processus']}-processus/${n.bloc.attributs['issue']}`);
  return CROISEMENTS_REQUIS.filter((c) => !vus.has(c));
}

const RE_OUVRE = /^[ \t]*:::[ \t]*([a-z][a-z-]*)(.*)$/;
const RE_FERME = /^[ \t]*:::[ \t]*$/;

/**
 * Reads a card written in the grammar of couverture-cours.mjs into nodes. Throws on an unclosed
 * block, a nested block or a malformed attribute: a card that two readers would read differently
 * is refused, never guessed.
 */
export function lireCarte(texte: string): Noeud[] {
  const sansFront = texte.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  const lignes = sansFront.replace(/<!--[\s\S]*?-->/g, ' ').split(/\r?\n/);
  const noeuds: Noeud[] = [];
  let para: string[] = [];
  let bloc: { type: string; attributs: Record<string, string>; lignes: string[] } | null = null;
  const fermerPara = () => {
    const t = para.join('\n').trim();
    if (t) noeuds.push({ nature: 'texte', texte: t });
    para = [];
  };
  for (const l of lignes) {
    const ouvre = RE_OUVRE.exec(l);
    if (bloc) {
      if (RE_FERME.test(l)) {
        noeuds.push(
          NoeudSchema.parse({
            nature: 'bloc',
            bloc: {
              type: bloc.type,
              attributs: bloc.attributs,
              texte: bloc.lignes.join('\n').trim(),
            },
          }),
        );
        bloc = null;
      } else if (ouvre) throw new Error(`bloc imbrique : ${l.trim()}`);
      else bloc.lignes.push(l);
      continue;
    }
    if (ouvre) {
      fermerPara();
      const attributs: Record<string, string> = {};
      for (const jeton of (ouvre[2] ?? '').trim().split(/\s+/).filter(Boolean)) {
        const m = /^([a-z][a-z0-9-]*)=(\S+)$/.exec(jeton);
        if (!m) throw new Error(`attribut mal forme : ${jeton}`);
        attributs[m[1]!] = m[2]!;
      }
      bloc = { type: ouvre[1]!, attributs, lignes: [] };
    } else if (RE_FERME.test(l)) throw new Error('fermeture sans bloc ouvert');
    else if (l.trim() === '') fermerPara();
    else para.push(l);
  }
  if (bloc) throw new Error(`bloc non ferme : ${bloc.type}`);
  fermerPara();
  return noeuds;
}
