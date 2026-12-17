#!/usr/bin/env node
// fiches.mjs : notions stables depuis les claims SOUTENU, part du cadre, plan de tournage (phase 02, U8).
// contrat : REGLES §14, section Generateurs
// Aucune dependance npm, aucun reseau, aucun appel modele : tout ici est derive par code.
import { existsSync, readdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, basename, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  CODE_NOTIONS,
  empreinteCode,
  empreinteReprises,
  args,
  aveugle,
  lireJson,
  ecrireJson,
  ecrireTexte,
  ecrireRun,
  produitPar,
  sha256Fichier,
  mots,
  parseTemps,
  fmtTemps,
  gererContrat,
  temoin,
  failliFaux,
  lireCues,
  slug,
} from './lib/commun.mjs';
import { resoudreRegle } from './localiser.mjs';

// liste FERMEE des mots vides retires avant de comparer deux slugs
export const MOTS_VIDES = [
  'a',
  'au',
  'aux',
  'avec',
  'd',
  'dans',
  'de',
  'des',
  'du',
  'en',
  'et',
  'l',
  'la',
  'le',
  'les',
  'par',
  'pour',
  'sur',
  'un',
  'une',
];

export const CONTRAT = `
fiches.mjs (contrat : REGLES §14, section Generateurs)
--notions --id <id> --racine <contenu@> [--module <slug>] : ecrit notions/<id>.json depuis les seuls claims final SOUTENU
  (notionId <slug-module>.<slug-notion> reutilise d'une passe a l'autre pour le meme slug ; notion disparue = retiree ;
  cadre par majorite des claims, egalite = autre ; ecartes = DIVERGENT, INCERTAIN, abandonne, sans verdict, sans ancre,
  notion egale au slug du module ; libelle = libelleNotion du claim de la premiere occurrence de la notion dans la
  video (ordre des cues, accents gardes), sinon null, jamais derive du slug ; enonces = {claimId, texte, marque = type
  du claim} par claim de la notion ; alias = ceux de la passe precedente, [] au depart ; un notionId deja present dans
  un autre notions/*.json (meme prefixe de module) reprend le libelle et le cadre non nuls qu'il y porte, premier
  fichier dans l'ordre des noms) et notions/<id>.run.json (sha256 des cues, claims, verdicts et de la sortie, sha256Code
  de fiches.mjs, lib/commun.mjs et schemas/notions.schema.json, sha256Reprises des notions actives du module dans les
  autres notions/*.json) ; stdout : NOTIONS-ACTIVES n, NOTIONS-RETIREES n, ECARTES n,
  NOTION-EGALE-MODULE n, SANS-LIBELLE n, REPRISES n, une ligne ECART-REPRIS <notionId> <libelle|cadre> par valeur
  locale non nulle remplacee par celle du module, ECARTS-REPRIS n, ECRIT notions/<id>.json
--part-cadre <racine> : lecture fusionnee par notionId des notions actives de tous les notions/*.json (claims et ancres
  gardes par video) : NOTIONS n (notionId uniques), BIAIS n, TECHNIQUE n, AUTRE n, SANS-CADRE n, SANS-LIBELLE n,
  CADRE-CONFLIT n (cadre different d'une video a l'autre), une ligne NOTION-CONFLIT <notionId> par notionId dont le
  libelle ou le cadre differe d'une video a l'autre, NOTIONS-CONFLIT n ; puis part du cadre PAR CHAPITRE sur les
  identifiants servi: true de corpus/MANIFESTE.json qui ont chapitres, claims et verdicts : chaque chapitre compte sa
  duree entiere au cadre majoritaire de ses claims SOUTENU (non abandonnes, hors zone correction-en-direct-avant,
  cueIndex dans [cueDebut, cueFin]) : MINUTES-BIAIS n, MINUTES-TECHNIQUE n, MINUTES-AUTRE n, une ligne
  CHAPITRE-EGALITE <id> <index> par chapitre a egalite en tete, MINUTES-EGALITE n, MINUTES-COUVERTES n (chapitres
  portant au moins un claim SOUTENU cadre), MINUTES-VIDEO m (videos mesurees : rendu.dureeFfprobeMs, sinon dureeSec,
  sinon fin du dernier chapitre), IDENTIFIANTS k/N (N = identifiants servi: true du manifeste) ; une decimale
--paires <racine> : une ligne PAIRE-SIMILAIRE <notionIdA> <notionIdB> (A avant B) par paire de notions actives du meme
  module dont les slugs portent le meme ensemble de mots, ordre ignore, hors mots vides (${MOTS_VIDES.join(' ')}),
  puis PAIRES n
--a-tourner <racine> <constitution> : ecrit a-tourner.md (prive ; part du cadre par chapitre SANS cible chiffree : le
  80/20 est un cadre, le biais commande, la technique execute) ; stdout : REGLES n, REGLES-A-TOURNER n, NOTIONS-BIAIS n,
  MODULES-SANS-VIDEO n, PROPFIRMS-A-REMPLACER n, SANS-SOUTIEN n (cadres a zero minute et identifiants servis non
  mesures), ECRIT a-tourner.md
--temoin : notions semees (claim DIVERGENT dans une notion, notion precedente perdue) ; ROUGE fiches <motif>, code 1
--contrat : ce texte, code 0
Codes : 0 mesure ou production faite ; 1 temoin rouge ; 2 FAIL-AVEUGLE <motif> (entree absente, illisible, schema casse)
`;

export const CADRES = ['biais', 'technique', 'autre'];
export const SLUGS_MODULES = [
  'independance-education',
  'parametres-tradingview',
  'prop-firms',
  'comprehension-de-marche',
  'analyse-technique-et-gestion',
  'gestion-du-risque',
  'sites-importants',
];
export const MODULES = SLUGS_MODULES;
export const RAISON_MODULE = 'notion egale au module';

export const slugNotion = slug;
export const slugDe = (notionId) => String(notionId).slice(String(notionId).indexOf('.') + 1);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Union d'intervalles [debutMs, finMs] : deux ancres qui se recouvrent ne comptent qu'une fois. */
export function fusionner(intervalles) {
  const tri = intervalles
    .filter((x) => x.finMs >= x.debutMs)
    .sort((a, b) => a.debutMs - b.debutMs || a.finMs - b.finMs);
  const out = [];
  for (const x of tri) {
    const d = out[out.length - 1];
    if (d && x.debutMs <= d.finMs) d.finMs = Math.max(d.finMs, x.finMs);
    else out.push({ debutMs: x.debutMs, finMs: x.finMs });
  }
  return out;
}
export const dureeMs = (intervalles) =>
  fusionner(intervalles).reduce((s, x) => s + x.finMs - x.debutMs, 0);

/** Majorite des cadres ; egalite en tete = autre ; aucun cadre valide = null (compte SANS-CADRE). */
export function majorite(compte) {
  const max = Math.max(...CADRES.map((c) => compte[c] || 0));
  if (max === 0) return null;
  const tete = CADRES.filter((c) => (compte[c] || 0) === max);
  return tete.length === 1 ? tete[0] : 'autre';
}

/**
 * Libelle de chaque slug : le libelleNotion du claim de sa PREMIERE occurrence dans la video (ordre des cues, puis
 * identifiant, sur tous les claims : meme definition que pipeline.mjs), ou null. Jamais un libelle fabrique depuis le
 * slug : sans libelleNotion, la notion attend une relecture humaine.
 */
export function libellesLocaux(claims) {
  const rang = (c) => (Number.isInteger(c?.cueIndex) ? c.cueIndex : Infinity);
  const tri = [...(claims?.claims ?? [])].sort((a, b) => rang(a) - rang(b) || cmp(a.id, b.id));
  const out = new Map();
  for (const c of tri) {
    const s = slugNotion(c?.notion);
    if (!s || out.has(s)) continue;
    out.set(
      s,
      typeof c.libelleNotion === 'string' && c.libelleNotion.trim() ? c.libelleNotion : null,
    );
  }
  return out;
}

/**
 * Notions d'une video et bilan des reprises : fonction pure, sans horloge, sans produitPar (pose par l'appelant).
 * reprises : Map notionId -> {libelle, cadre} deja poses par les AUTRES videos du module (reprisesDuModule) ; une valeur
 * non nulle y prime la valeur locale, et une valeur locale non nulle differente est rendue dans bilan.ecarts.
 */
export function genererNotionsBilan({
  videoId,
  module,
  claims,
  verdicts,
  cues,
  precedent,
  reprises = new Map(),
}) {
  const verdictDe = new Map((verdicts?.verdicts ?? []).map((v) => [v.claimId, v]));
  const groupes = new Map();
  const ecartes = [];
  for (const c of claims?.claims ?? []) {
    const v = verdictDe.get(c.id);
    let raison = null;
    if (c.abandonne === true) raison = 'abandonne';
    else if (!v) raison = 'sans-verdict';
    else if (v.final !== 'SOUTENU') raison = `final ${v.final}`;
    else if (v.couche === 'correction-en-direct-avant') raison = 'zone correction-en-direct-avant';
    else if (!Number.isInteger(c.cueIndex) || !cues[c.cueIndex]) raison = 'sans-ancre';
    else if (!slugNotion(c.notion)) raison = 'sans-notion';
    // une notion egale au slug du module est un fourre-tout : refusee et comptee
    else if (slugNotion(c.notion) === slugNotion(module)) raison = RAISON_MODULE;
    if (raison) {
      ecartes.push({ claimId: c.id, raison });
      continue;
    }
    const s = slugNotion(c.notion);
    if (!groupes.has(s)) groupes.set(s, []);
    groupes.get(s).push(c);
  }
  const prec = new Map((precedent?.notions ?? []).map((n) => [slugDe(n.notionId), n]));
  const ancienSlugDuClaim = new Map();
  for (const n of precedent?.notions ?? [])
    for (const id of n.claims ?? []) ancienSlugDuClaim.set(id, slugDe(n.notionId));
  const libelles = libellesLocaux(claims);
  const bilan = { reprises: 0, ecarts: [] };

  const notions = [];
  for (const [s, cs] of groupes) {
    const ancien = prec.get(s);
    const compte = {};
    for (const c of cs) if (CADRES.includes(c.cadre)) compte[c.cadre] = (compte[c.cadre] || 0) + 1;
    const finDe = (c) =>
      Number.isInteger(c.cueFin) && c.cueFin >= c.cueIndex && cues[c.cueFin]
        ? c.cueFin
        : c.cueIndex;
    const ancres = fusionner(
      cs.map((c) => ({ debutMs: cues[c.cueIndex].debutMs, finMs: cues[finDe(c)].finMs })),
    );
    const premier = [...cs].sort(
      (a, b) => cues[a.cueIndex].debutMs - cues[b.cueIndex].debutMs || cmp(a.id, b.id),
    )[0];
    const relations = new Map();
    for (const r of ancien?.relations ?? []) relations.set(`${r.type}|${r.cible}`, r);
    // remplace : un claim de cette notion appartenait, a la passe precedente, a une notion d'un autre slug disparue ici.
    for (const c of cs) {
      const as = ancienSlugDuClaim.get(c.id);
      if (as && as !== s && !groupes.has(as)) {
        const cible = prec.get(as).notionId;
        relations.set(`remplace|${cible}`, { type: 'remplace', cible, statut: 'candidat' });
      }
    }
    const notionId = ancien ? ancien.notionId : `${module}.${s}`;
    // meme notionId dans le module = meme libelle et meme cadre partout ; l'ecart local est nomme
    const local = { libelle: libelles.get(s) ?? null, cadre: majorite(compte) };
    const m = reprises.get(notionId);
    if (m && (m.libelle !== null || m.cadre !== null)) bilan.reprises++;
    for (const k of ['libelle', 'cadre'])
      if (m && m[k] !== null && local[k] !== null && m[k] !== local[k])
        bilan.ecarts.push(`${notionId} ${k}`);
    const tri = [...cs].sort((a, b) => cmp(a.id, b.id));
    notions.push({
      notionId,
      libelle: m?.libelle ?? local.libelle,
      cadre: m?.cadre ?? local.cadre,
      claims: tri.map((c) => c.id),
      // enonces marques : ce que la base de connaissance cite, sans rouvrir claims/
      enonces: tri.map((c) => ({ claimId: c.id, texte: c.texte, marque: c.type })),
      alias: Array.isArray(ancien?.alias) ? ancien.alias : [],
      ancres,
      referenceMinutee: { claimId: premier.id, debutMs: cues[premier.cueIndex].debutMs },
      relations: [...relations.values()].sort((a, b) =>
        cmp(`${a.type}|${a.cible}`, `${b.type}|${b.cible}`),
      ),
      statut: 'active',
    });
  }
  // une notion disparue passe retiree, jamais supprimee (son identifiant reste reserve) ; un fichier d'ancien format
  // recoit enonces et alias vides pour rester au schema
  for (const [s, n] of prec)
    if (!groupes.has(s))
      notions.push({
        ...n,
        libelle: n.libelle ?? null,
        enonces: Array.isArray(n.enonces) ? n.enonces : [],
        alias: Array.isArray(n.alias) ? n.alias : [],
        statut: 'retiree',
      });
  notions.sort((a, b) => cmp(a.notionId, b.notionId));
  ecartes.sort((a, b) => cmp(a.claimId, b.claimId));
  bilan.ecarts.sort(cmp);
  return { doc: { videoId, module, notions, ecartes }, bilan };
}

/** Notions d'une video, sans le bilan des reprises. */
export const genererNotions = (entree) => genererNotionsBilan(entree).doc;

/** Controle d'un fichier notions contre ses claims, ses verdicts et la passe precedente : liste des defauts. */
export function controlerNotions({ notionsDoc, claims, verdicts, precedent }) {
  const defauts = [];
  const finalDe = new Map((verdicts?.verdicts ?? []).map((v) => [v.claimId, v.final]));
  const abandonnes = new Set(
    (claims?.claims ?? []).filter((c) => c.abandonne === true).map((c) => c.id),
  );
  const vus = new Set();
  const couverts = new Set((notionsDoc?.ecartes ?? []).map((e) => e.claimId));
  for (const n of notionsDoc?.notions ?? []) {
    if (vus.has(n.notionId)) defauts.push({ motif: 'doublon', detail: n.notionId });
    vus.add(n.notionId);
    if (n.statut !== 'active') continue;
    for (const id of n.claims ?? []) {
      couverts.add(id);
      if (finalDe.get(id) !== 'SOUTENU' || abandonnes.has(id))
        defauts.push({ motif: 'claim-non-soutenu', detail: `${n.notionId} ${id}` });
    }
  }
  for (const p of precedent?.notions ?? []) {
    if (!vus.has(p.notionId)) defauts.push({ motif: 'notion-perdue', detail: p.notionId });
    const autre = (notionsDoc?.notions ?? []).find(
      (n) => slugDe(n.notionId) === slugDe(p.notionId) && n.notionId !== p.notionId,
    );
    if (autre) defauts.push({ motif: 'id-instable', detail: `${p.notionId} ${autre.notionId}` });
  }
  for (const c of claims?.claims ?? [])
    if (!couverts.has(c.id)) defauts.push({ motif: 'claim-orphelin', detail: c.id });
  return defauts;
}

const exiger = (racine, rel) => {
  const p = join(racine, rel);
  if (!existsSync(p)) aveugle(`entree absente : ${rel}`);
  return p;
};
const lireManifeste = (racine) => {
  const m = lireJson(exiger(racine, 'corpus/MANIFESTE.json'));
  if (!m?.ids || typeof m.ids !== 'object')
    aveugle('schema manifeste casse : corpus/MANIFESTE.json');
  return m;
};

/** Libelle et cadre deja poses pour chaque notionId par les AUTRES notions/*.json (premier non nul, ordre des noms). */
export function reprisesDuModule(racine, id) {
  const d = join(racine, 'notions');
  const out = new Map();
  if (!existsSync(d)) return out;
  for (const f of readdirSync(d)
    .filter((x) => x.endsWith('.json') && !x.endsWith('.run.json') && x !== `${id}.json`)
    .sort()) {
    const doc = lireJson(join(d, f));
    if (!Array.isArray(doc?.notions)) aveugle(`schema notions casse : notions/${f}`);
    for (const n of doc.notions) {
      if (n?.statut !== 'active' || typeof n.notionId !== 'string') continue;
      const m = out.get(n.notionId) ?? { libelle: null, cadre: null };
      if (m.libelle === null && typeof n.libelle === 'string' && n.libelle) m.libelle = n.libelle;
      if (m.cadre === null && CADRES.includes(n.cadre)) m.cadre = n.cadre;
      out.set(n.notionId, m);
    }
  }
  return out;
}

function modeNotions(opt) {
  if (!opt.id || !opt.racine || opt.id === true || opt.racine === true)
    aveugle('--notions exige --id <id> et --racine <contenu@>');
  const R = resolve(opt.racine);
  const id = String(opt.id);
  const pClaims = exiger(R, `claims/${id}.json`);
  const pVerdicts = exiger(R, `verdicts/${id}.json`);
  const pCues = exiger(R, `corpus/norm/${id}.cues.json`);
  const claims = lireJson(pClaims);
  const verdicts = lireJson(pVerdicts);
  if (!Array.isArray(claims?.claims)) aveugle(`schema claims casse : claims/${id}.json`);
  if (!Array.isArray(verdicts?.verdicts)) aveugle(`schema verdicts casse : verdicts/${id}.json`);
  const cues = lireCues(pCues);
  let module = typeof opt.module === 'string' ? opt.module : null;
  if (!module) module = lireJson(exiger(R, 'corpus/MANIFESTE.json'))?.ids?.[id]?.module ?? null;
  if (!module || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(module))
    aveugle(`module inconnu pour ${id} (manifeste ou --module)`);
  const pSortie = join(R, 'notions', `${id}.json`);
  const precedent = existsSync(pSortie) ? lireJson(pSortie) : null;
  if (precedent && !Array.isArray(precedent.notions))
    aveugle(`schema notions precedent casse : notions/${id}.json`);
  const { doc, bilan } = genererNotionsBilan({
    videoId: id,
    module,
    claims,
    verdicts,
    cues,
    precedent,
    reprises: reprisesDuModule(R, id),
  });
  // Lue au meme instant que la reprise : pipeline.mjs aJour la relit.
  const sha256Reprises = empreinteReprises(R, id, module);
  const defauts = controlerNotions({ notionsDoc: doc, claims, verdicts, precedent });
  if (defauts.length) {
    const motif = defauts.map((d) => `${d.motif} ${d.detail}`).join(' ; ');
    failliFaux(R, 'fiches.mjs', id, motif);
    aveugle(`controle notions refuse : ${motif}`);
  }
  doc.produitPar = produitPar('fiches.mjs', process.argv.slice(2), R);
  ecrireJson(pSortie, doc);
  ecrireRun(join(R, 'notions'), id, {
    outil: 'fiches.mjs',
    sha256Claims: sha256Fichier(pClaims),
    sha256Verdicts: sha256Fichier(pVerdicts),
    sha256Cues: sha256Fichier(pCues),
    sha256Sortie: sha256Fichier(pSortie),
    sha256Code: empreinteCode(dirname(fileURLToPath(import.meta.url)), CODE_NOTIONS),
    sha256Reprises,
  });
  const actives = doc.notions.filter((n) => n.statut === 'active');
  process.stdout.write(
    [
      `NOTIONS-ACTIVES ${actives.length}`,
      `NOTIONS-RETIREES ${doc.notions.length - actives.length}`,
      `ECARTES ${doc.ecartes.length}`,
      `NOTION-EGALE-MODULE ${doc.ecartes.filter((e) => e.raison === RAISON_MODULE).length}`,
      `SANS-LIBELLE ${actives.filter((n) => n.libelle === null).length}`,
      `REPRISES ${bilan.reprises}`,
      ...bilan.ecarts.map((e) => `ECART-REPRIS ${e}`),
      `ECARTS-REPRIS ${bilan.ecarts.length}`,
      `ECRIT notions/${id}.json`,
    ].join('\n') + '\n',
  );
}

/** Entrees actives de toute la racine, une par fichier et par notion, avec leur video. */
export function lireNotions(racine) {
  const d = join(racine, 'notions');
  if (!existsSync(d)) aveugle('entree absente : notions/');
  const out = [];
  for (const f of readdirSync(d)
    .filter((x) => x.endsWith('.json') && !x.endsWith('.run.json'))
    .sort()) {
    const doc = lireJson(join(d, f));
    if (!Array.isArray(doc?.notions)) aveugle(`schema notions casse : notions/${f}`);
    for (const n of doc.notions) {
      if (n.statut !== 'active') continue;
      if (
        !Array.isArray(n.ancres) ||
        n.ancres.some((a) => !Number.isFinite(a?.debutMs) || !Number.isFinite(a?.finMs))
      ) {
        aveugle(`ancre invalide : notions/${f} ${n.notionId}`);
      }
      out.push({ ...n, videoId: String(doc.videoId ?? f.replace(/\.json$/, '')) });
    }
  }
  return out;
}

/**
 * Lecture fusionnee : les entrees d'un meme notionId (une par video du module) forment UNE notion, ses
 * claims et ses ancres gardes video par video. Un libelle ou un cadre qui differe d'une video a l'autre est un conflit
 * nomme (conflitLibelle, conflitCadre), jamais une fusion silencieuse ; le cadre en conflit se range en autre.
 */
export function fusionnerNotions(entrees) {
  const par = new Map();
  for (const n of entrees) {
    if (!par.has(n.notionId)) par.set(n.notionId, []);
    par.get(n.notionId).push(n);
  }
  return [...par]
    .map(([notionId, es]) => {
      es.sort((a, b) => cmp(a.videoId, b.videoId));
      const libelles = new Set(es.map((e) => e.libelle ?? null));
      const cadres = new Set(es.map((e) => (CADRES.includes(e.cadre) ? e.cadre : null)));
      const vrais = [...cadres].filter(Boolean);
      return {
        notionId,
        libelle: es.map((e) => e.libelle ?? null).find((x) => x !== null) ?? null,
        cadre: !vrais.length ? null : cadres.size === 1 ? vrais[0] : 'autre',
        conflitLibelle: libelles.size > 1,
        conflitCadre: cadres.size > 1,
        videos: es.map((e) => ({
          videoId: e.videoId,
          claims: e.claims ?? [],
          ancres: e.ancres,
          referenceMinutee: e.referenceMinutee ?? null,
          enonces: e.enonces ?? [],
        })),
      };
    })
    .sort((a, b) => cmp(a.notionId, b.notionId));
}
export const notionsFusionnees = (racine) => fusionnerNotions(lireNotions(racine));

/**
 * Part du cadre par chapitre : chaque chapitre d'un identifiant servi mesure compte sa duree ENTIERE au
 * cadre majoritaire de ses claims SOUTENU ; une egalite en tete est dite et comptee a part ; un chapitre sans claim
 * SOUTENU cadre n'est pas couvert. L'unite ne depend donc plus de la densite d'extraction ni du decoupage en notions.
 */
export function partChapitres(racine, manifeste) {
  const servis = Object.entries(manifeste.ids)
    .filter(([, e]) => e?.servi === true)
    .map(([id]) => id)
    .sort(cmp);
  const ms = { biais: 0, technique: 0, autre: 0, egalite: 0, couvertes: 0, video: 0 };
  const r = { servis: servis.length, mesures: [], nonMesures: [], egalites: [] };
  for (const id of servis) {
    const p = ['chapitres', 'claims', 'verdicts'].map((d) => join(racine, d, `${id}.json`));
    if (!p.every((x) => existsSync(x))) {
      r.nonMesures.push(id);
      continue;
    }
    const [chap, claims, verdicts] = p.map((x) => lireJson(x));
    if (
      !Array.isArray(chap?.chapitres) ||
      !Array.isArray(claims?.claims) ||
      !Array.isArray(verdicts?.verdicts)
    )
      aveugle(`schema casse : chapitres, claims ou verdicts de ${id}`);
    r.mesures.push(id);
    const v = new Map(verdicts.verdicts.map((x) => [x?.claimId, x]));
    const soutenus = claims.claims.filter(
      (c) =>
        c?.abandonne !== true &&
        v.get(c.id)?.final === 'SOUTENU' &&
        v.get(c.id)?.couche !== 'correction-en-direct-avant' &&
        Number.isInteger(c.cueIndex) &&
        CADRES.includes(c.cadre),
    );
    let finMax = 0;
    for (const ch of chap.chapitres) {
      if (![ch?.debutMs, ch?.finMs, ch?.cueDebut, ch?.cueFin].every(Number.isInteger))
        aveugle(`chapitre invalide : chapitres/${id}.json index ${ch?.index}`);
      const d = Math.max(0, ch.finMs - ch.debutMs);
      finMax = Math.max(finMax, ch.finMs);
      const compte = {};
      for (const c of soutenus)
        if (c.cueIndex >= ch.cueDebut && c.cueIndex <= ch.cueFin)
          compte[c.cadre] = (compte[c.cadre] || 0) + 1;
      const max = Math.max(0, ...CADRES.map((x) => compte[x] || 0));
      if (!max) continue;
      ms.couvertes += d;
      const tete = CADRES.filter((x) => (compte[x] || 0) === max);
      if (tete.length === 1) ms[tete[0]] += d;
      else {
        ms.egalite += d;
        r.egalites.push(`${id} ${ch.index}`);
      }
    }
    const e = manifeste.ids[id];
    ms.video +=
      Number.isInteger(e?.rendu?.dureeFfprobeMs) && e.rendu.dureeFfprobeMs > 0
        ? e.rendu.dureeFfprobeMs
        : Number.isFinite(e?.dureeSec) && e.dureeSec > 0
          ? Math.round(e.dureeSec * 1000)
          : finMax;
  }
  const min = (x) => x / 60000;
  return {
    ...r,
    minutesBiais: min(ms.biais),
    minutesTechnique: min(ms.technique),
    minutesAutre: min(ms.autre),
    minutesEgalite: min(ms.egalite),
    minutesCouvertes: min(ms.couvertes),
    minutesVideo: min(ms.video),
  };
}

/**
 * Part du cadre : les notions comptent par notionId UNIQUE (les corrections humaines les designent par {moduleId,
 * notionId}), les minutes viennent des chapitres (partChapitres), le denominateur est imprime.
 */
export function partCadre(racine) {
  const notions = notionsFusionnees(racine);
  const manifeste = lireManifeste(racine);
  const r = {
    notions: notions.length,
    biais: 0,
    technique: 0,
    autre: 0,
    sansCadre: 0,
    sansLibelle: 0,
    conflitsCadre: 0,
    conflits: [],
  };
  for (const x of notions) {
    if (x.cadre) r[x.cadre]++;
    else r.sansCadre++;
    if (x.libelle === null) r.sansLibelle++;
    if (x.conflitCadre) r.conflitsCadre++;
    if (x.conflitCadre || x.conflitLibelle) r.conflits.push(x.notionId);
  }
  return { ...r, ...partChapitres(racine, manifeste) };
}

function modePartCadre(pos) {
  if (!pos[0]) aveugle('--part-cadre exige <racine>');
  const r = partCadre(resolve(pos[0]));
  const f = (x) => x.toFixed(1);
  process.stdout.write(
    [
      `NOTIONS ${r.notions}`,
      `BIAIS ${r.biais}`,
      `TECHNIQUE ${r.technique}`,
      `AUTRE ${r.autre}`,
      `SANS-CADRE ${r.sansCadre}`,
      `SANS-LIBELLE ${r.sansLibelle}`,
      `CADRE-CONFLIT ${r.conflitsCadre}`,
      ...r.conflits.map((id) => `NOTION-CONFLIT ${id}`),
      `NOTIONS-CONFLIT ${r.conflits.length}`,
      `MINUTES-BIAIS ${f(r.minutesBiais)}`,
      `MINUTES-TECHNIQUE ${f(r.minutesTechnique)}`,
      `MINUTES-AUTRE ${f(r.minutesAutre)}`,
      ...r.egalites.map((x) => `CHAPITRE-EGALITE ${x}`),
      `MINUTES-EGALITE ${f(r.minutesEgalite)}`,
      `MINUTES-COUVERTES ${f(r.minutesCouvertes)}`,
      `MINUTES-VIDEO ${f(r.minutesVideo)}`,
      `IDENTIFIANTS ${r.mesures.length}/${r.servis}`,
    ].join('\n') + '\n',
  );
}

/** Cle d'un slug : ensemble trie de ses mots hors mots vides ; vide si le slug n'a que des mots vides. */
const cleMots = (s) =>
  [...new Set(s.split('-').filter((m) => m && !MOTS_VIDES.includes(m)))].sort().join(' ');

/** Paires de notions du meme module au meme ensemble de mots, pour une relecture humaine avant gel. */
export function pairesSimilaires(notions) {
  const par = new Map();
  for (const x of notions) {
    const i = x.notionId.indexOf('.');
    const cle = cleMots(x.notionId.slice(i + 1));
    if (!cle) continue;
    const k = `${x.notionId.slice(0, i)}|${cle}`;
    if (!par.has(k)) par.set(k, new Set());
    par.get(k).add(x.notionId);
  }
  const out = [];
  for (const ids of par.values()) {
    const tri = [...ids].sort(cmp);
    for (let a = 0; a < tri.length; a++)
      for (let b = a + 1; b < tri.length; b++) out.push([tri[a], tri[b]]);
  }
  return out.sort((x, y) => cmp(x.join(' '), y.join(' ')));
}

function modePaires(pos) {
  if (!pos[0]) aveugle('--paires exige <racine>');
  const p = pairesSimilaires(notionsFusionnees(resolve(pos[0])));
  process.stdout.write(
    [...p.map(([a, b]) => `PAIRE-SIMILAIRE ${a} ${b}`), `PAIRES ${p.length}`].join('\n') + '\n',
  );
}

/** Puces `- Regle :` du bloc `## 8 quater` (continuation = lignes indentees) ; null si le bloc manque. */
export function reglesQuater(texte) {
  const l = texte.replace(/^﻿/, '').split(/\r?\n/);
  const debut = l.findIndex((x) => /^## 8 quater\b/.test(x));
  if (debut < 0) return null;
  let fin = l.findIndex((x, i) => i > debut && /^## /.test(x));
  if (fin < 0) fin = l.length;
  const regles = [];
  let cur = null;
  for (let i = debut + 1; i < fin; i++) {
    if (/^- R[eè]gle\s*:/u.test(l[i])) {
      cur = { ligne: i + 1, texte: l[i].slice(2).trim() };
      regles.push(cur);
    } else if (cur && /^\s+\S/.test(l[i])) cur.texte += ` ${l[i].trim()}`;
    else cur = null;
  }
  return regles;
}

/** Une regle est localisee au sens de localiser.mjs, fonction unique. */
export const localisation = (texteRegle, racine) => resoudreRegle(texteRegle, racine);

function modeATourner(pos) {
  if (!pos[0] || !pos[1]) aveugle('--a-tourner exige <racine> <constitution>');
  const R = resolve(pos[0]);
  if (!existsSync(pos[1])) aveugle('entree absente : constitution');
  const regles = reglesQuater(readFileSync(pos[1], 'utf8'));
  if (!regles) aveugle('bloc ## 8 quater absent de la constitution');
  const manifeste = lireManifeste(R);
  const pc = partCadre(R);
  // une notion vue dans deux videos du module se liste une fois, ses minutes additionnees video par video (M5-06)
  const notions = notionsFusionnees(R);
  const aTourner = regles
    .map((r) => ({ ...r, ...localisation(r.texte, R) }))
    .filter((r) => !r.resolu);
  const minutesDe = (x) => x.videos.reduce((s, v) => s + dureeMs(v.ancres), 0) / 60000;
  const biais = notions
    .filter((x) => x.cadre === 'biais')
    .sort((a, b) => minutesDe(a) - minutesDe(b) || cmp(a.notionId, b.notionId));
  const sansCadre = notions.filter((x) => !x.cadre);
  const entrees = Object.entries(manifeste.ids).sort(([a], [b]) => cmp(a, b));
  const couverts = new Set(
    entrees
      .filter(([, e]) => e?.role === 'principale' || e?.role === 'satellite')
      .map(([, e]) => e.module),
  );
  const sansVideo = SLUGS_MODULES.filter((s) => !couverts.has(s));
  const propFirms = entrees.filter(
    ([, e]) => e?.module === 'prop-firms' && e?.role === 'principale',
  );
  const f = (x) => x.toFixed(1);
  // ce qu'aucune minute ne soutient : un cadre sans aucun chapitre majoritaire, un identifiant servi non mesure
  const sansSoutien = [
    ...[
      ['biais', pc.minutesBiais],
      ['technique', pc.minutesTechnique],
      ['autre', pc.minutesAutre],
    ]
      .filter(([, m]) => m === 0)
      .map(([c]) => `- cadre ${c} : aucun chapitre a majorite ${c}`),
    ...pc.nonMesures.map(
      (id) => `- vimeo:${id} : servi, non mesure (chapitres, claims ou verdicts absents)`,
    ),
  ];
  const argv = process.argv.slice(2).map((a) => (a === pos[1] ? basename(a) : a));
  const md = [
    '# A tourner',
    '',
    `produitPar: ${produitPar('fiches.mjs', argv, R)}`,
    '',
    `## Regles de §8 quater sans localisateur resolu (${aTourner.length} sur ${regles.length})`,
    '',
    ...(aTourner.length
      ? aTourner.map(
          (r) => `- constitution ligne ${r.ligne} : ${r.texte.slice(0, 240)} (${r.motif})`,
        )
      : ['- aucune']),
    '',
    `## Notions du cadre biais et leurs minutes soutenues (${biais.length})`,
    '',
    ...(biais.length
      ? biais.map(
          (x) =>
            `- ${x.notionId} (${x.libelle ?? 'sans libelle'}) : ${f(minutesDe(x))} min, video ${x.videos[0].videoId} a ${fmtTemps(x.videos[0].referenceMinutee?.debutMs ?? 0)}`,
        )
      : ['- aucune notion biais soutenue']),
    '',
    `## Notions sans cadre (${sansCadre.length})`,
    '',
    ...(sansCadre.length
      ? sansCadre.map((x) => `- ${x.notionId} (video ${x.videos.map((v) => v.videoId).join(', ')})`)
      : ['- aucune']),
    '',
    '## Part du cadre par chapitre',
    '',
    "- le 80/20 d'Eliott est un cadre (le biais commande, la technique execute), jamais un chiffre a atteindre : aucune cible de minutes n'est calculee",
    `- identifiants mesures : ${pc.mesures.length}/${pc.servis}`,
    `- minutes couvertes : ${f(pc.minutesCouvertes)} sur ${f(pc.minutesVideo)} minutes de video`,
    `- minutes biais : ${f(pc.minutesBiais)} ; technique : ${f(pc.minutesTechnique)} ; autre : ${f(pc.minutesAutre)} ; egalite : ${f(pc.minutesEgalite)}`,
    ...pc.egalites.map(
      (x) => `- chapitre a egalite de cadres : video ${x.replace(' ', ', chapitre ')}`,
    ),
    '',
    `## Ce qu'aucune minute ne soutient (${sansSoutien.length})`,
    '',
    ...(sansSoutien.length ? sansSoutien : ['- rien']),
    '',
    `## Modules sans video (${sansVideo.length})`,
    '',
    ...(sansVideo.length ? sansVideo.map((s) => `- ${s}`) : ['- aucun']),
    '',
    `## Video prop firms a remplacer (${propFirms.length})`,
    '',
    ...(propFirms.length
      ? propFirms.map(
          ([id]) =>
            `- vimeo:${id} (principale du module prop-firms, a remplacer, aucun remplacant au manifeste)`,
        )
      : ['- aucune video principale prop-firms au manifeste']),
  ].join('\n');
  ecrireTexte(join(R, 'a-tourner.md'), md);
  process.stdout.write(
    [
      `REGLES ${regles.length}`,
      `REGLES-A-TOURNER ${aTourner.length}`,
      `NOTIONS-BIAIS ${biais.length}`,
      `MODULES-SANS-VIDEO ${sansVideo.length}`,
      `PROPFIRMS-A-REMPLACER ${propFirms.length}`,
      `SANS-SOUTIEN ${sansSoutien.length}`,
      'ECRIT a-tourner.md',
    ].join('\n') + '\n',
  );
}

/** Temoin : un fichier notions seme de deux defauts, relu du disque, juge par la VRAIE fonction de controle. */
function modeTemoin() {
  const d = mkdtempSync(join(tmpdir(), 'fiches-temoin-'));
  const claims = {
    videoId: '1000000001',
    claims: [
      {
        id: '1000000001-c001',
        cueIndex: 0,
        cueFin: 0,
        notion: 'escalier',
        cadre: 'technique',
        abandonne: false,
      },
      {
        id: '1000000001-c002',
        cueIndex: 1,
        cueFin: 1,
        notion: 'escalier',
        cadre: 'technique',
        abandonne: false,
      },
    ],
  };
  const verdicts = {
    videoId: '1000000001',
    verdicts: [
      { claimId: '1000000001-c001', final: 'SOUTENU' },
      { claimId: '1000000001-c002', final: 'DIVERGENT' },
    ],
  };
  const precedent = {
    notions: [{ notionId: 'comprehension-de-marche.biais-du-jour', claims: [], statut: 'active' }],
  };
  const seme = {
    videoId: '1000000001',
    notions: [
      {
        notionId: 'comprehension-de-marche.escalier',
        cadre: 'technique',
        claims: ['1000000001-c001', '1000000001-c002'],
        ancres: [],
        statut: 'active',
      },
    ],
    ecartes: [],
  };
  for (const [n, o] of Object.entries({ claims, verdicts, precedent, seme }))
    ecrireJson(join(d, `${n}.json`), o);
  temoin('fiches', () => {
    const defauts = controlerNotions({
      notionsDoc: lireJson(join(d, 'seme.json')),
      claims: lireJson(join(d, 'claims.json')),
      verdicts: lireJson(join(d, 'verdicts.json')),
      precedent: lireJson(join(d, 'precedent.json')),
    });
    return {
      rouge: defauts.length > 0,
      motif: [...new Set(defauts.map((x) => x.motif))].join(',') || 'aucun defaut vu',
    };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  gererContrat(CONTRAT);
  const { pos, opt } = args();
  const avec = (cle) => (typeof opt[cle] === 'string' ? [opt[cle], ...pos] : pos);
  if (opt.temoin) modeTemoin();
  else if (opt.notions) modeNotions(opt);
  else if (opt['part-cadre']) modePartCadre(avec('part-cadre'));
  else if (opt.paires) modePaires(avec('paires'));
  else if (opt['a-tourner']) modeATourner(avec('a-tourner'));
  else
    aveugle('mode inconnu (--notions, --part-cadre, --paires, --a-tourner, --temoin, --contrat)');
}
