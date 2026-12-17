// tests.mjs : banques de questions et de tests de la phase 02 (U12) : amorcage vide et mesure d'une banque.
// contrat : REGLES §14, section Generateurs
// Aucune dependance npm, aucun reseau. La phase 02 n'ecrit aucun item : elle amorce des banques vides a leur schema,
// et --verifier mesure ce qu'une phase suivante y mettra (explication, ancre minutee, claim source, abstention).
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { args, aveugle, ecrireJson, gererContrat, lireJson, temoin } from './lib/commun.mjs';
import { MODULES, notionsFusionnees } from './fiches.mjs';

export const CONTRAT = `
tests.mjs  (contrat : REGLES §14, section Generateurs)
--verifier <banque.json> : banque {items: [...]}, item {id, notionId, claimId, forme, enonce, options, reponse, explication,
    ancre: {videoId, debutMs}, abstention}. Une ligne chacun, dans cet ordre :
    ITEMS n ; SANS-EXPLICATION n (explication absente ou vide) ; SANS-ANCRE n (ancre sans videoId non vide ou sans debutMs
    entier >= 0) ; ABSTENTION n (series, dans l'ordre du tableau, de quatre items consecutifs ou plus dont aucun ne porte
    abstention: true) ; SANS-CLAIM n (claimId absent ou vide). Banque {items: []} : tout a 0, code 0.
    Fichier absent, JSON illisible ou items qui n'est pas un tableau : FAIL-AVEUGLE, code 2.
--verifier <banque.json> --racine <contenu@> : les cinq lignes, puis NOTION-INCONNUE n (items dont le notionId n'est pas
    celui d'une notion active de la lecture fusionnee de notions/*.json, notionsFusionnees : absent, vide ou retire) ;
    notions/ absent : FAIL-AVEUGLE, code 2.
--amorcer <racine> : ecrit {items: []} pour les sept slugs sous banques/questions/<slug>.json et banques/tests/<slug>.json,
    banques/remarques-eliott.json {remarques: []} et banques/repli-ia.json {items: []} ; un fichier deja present n'est
    JAMAIS ecrase. Imprime AMORCE <chemin relatif> ou EXISTE <chemin relatif> par fichier, puis AMORCES <n>/16.
    Slugs : ${MODULES.join(' ')}.
--temoin : banque fabriquee (quatre items sans abstention, un sans explication, un sans ancre, un sans claim) ;
    ROUGE tests <motif>, code 1.
--contrat : ce texte, code 0.
Codes : 0 mesure ou production faite ; 1 temoin rouge ; 2 FAIL-AVEUGLE <motif> sur stderr.
`;

export const SERIE_MAX = 4;

const texteVide = (x) => typeof x !== 'string' || !x.trim();
export const sansAncre = (it) =>
  !it.ancre ||
  typeof it.ancre !== 'object' ||
  texteVide(String(it.ancre.videoId ?? '')) ||
  !Number.isInteger(it.ancre.debutMs) ||
  it.ancre.debutMs < 0;

/** Series de SERIE_MAX items consecutifs ou plus sans item d'abstention. */
export function seriesSansAbstention(items) {
  let series = 0;
  let courant = 0;
  for (const it of items) {
    if (it && it.abstention === true) {
      if (courant >= SERIE_MAX) series++;
      courant = 0;
    } else courant++;
  }
  return courant >= SERIE_MAX ? series + 1 : series;
}

/** Mesure pure d'une banque deja lue : les cinq lignes du contrat. */
export function mesurerBanque(banque) {
  const items = banque.items;
  const n = (pred) => items.filter((it) => !it || typeof it !== 'object' || pred(it)).length;
  return [
    `ITEMS ${items.length}`,
    `SANS-EXPLICATION ${n((it) => texteVide(it.explication))}`,
    `SANS-ANCRE ${n(sansAncre)}`,
    `ABSTENTION ${seriesSansAbstention(items)}`,
    `SANS-CLAIM ${n((it) => texteVide(it.claimId))}`,
  ];
}

export function verifierBanque(chemin) {
  if (!existsSync(chemin)) aveugle(`banque absente : ${chemin}`);
  const b = lireJson(chemin);
  if (!b || typeof b !== 'object' || !Array.isArray(b.items))
    aveugle(`schema casse, items n'est pas un tableau : ${chemin}`);
  return mesurerBanque(b);
}

/** Items dont le notionId n'est pas une notion active de la lecture fusionnee (un notionId de deux videos = une notion). */
export function notionsInconnues(banque, racine) {
  const connues = new Set(notionsFusionnees(racine).map((x) => x.notionId));
  return banque.items.filter((it) => !it || typeof it !== 'object' || !connues.has(it.notionId))
    .length;
}

/** Les seize fichiers amorces, chemins relatifs a la racine de contenu@, et leur contenu vide. */
export function fichiersAmorces() {
  const out = [];
  for (const famille of ['questions', 'tests'])
    for (const s of MODULES) out.push([`banques/${famille}/${s}.json`, { items: [] }]);
  out.push(['banques/remarques-eliott.json', { remarques: [] }]);
  out.push(['banques/repli-ia.json', { items: [] }]);
  return out;
}

export function amorcer(racine) {
  if (!existsSync(racine)) aveugle(`racine absente : ${racine}`);
  const lignes = [];
  let ecrits = 0;
  for (const [rel, vide] of fichiersAmorces()) {
    const p = join(racine, rel);
    if (existsSync(p)) {
      lignes.push(`EXISTE ${rel}`);
      continue;
    }
    ecrireJson(p, vide);
    ecrits++;
    lignes.push(`AMORCE ${rel}`);
  }
  lignes.push(`AMORCES ${ecrits}/${fichiersAmorces().length}`);
  return lignes;
}

// ---------------------------------------------------------------- temoin

/** Item fictif complet ; les champs passes en surcharge sement le defaut. */
export function itemFictif(k, surcharge = {}) {
  return {
    id: `q-${k}`,
    notionId: 'comprehension-de-marche.meche-de-rejet',
    claimId: `1000000001-c00${k}`,
    forme: 'qcm',
    enonce: 'Que montre une longue meche au-dessus du corps de la bougie ?',
    options: ['un rejet du prix', 'une hausse sure'],
    reponse: 0,
    explication: 'Le prix est monte puis a ete repousse : les vendeurs ont repris la main.',
    ancre: { videoId: '1000000001', debutMs: 60000 },
    abstention: false,
    ...surcharge,
  };
}

export function controleTemoin() {
  const base = mkdtempSync(join(tmpdir(), 'tests-temoin-'));
  const p = join(base, 'banque.json');
  ecrireJson(p, {
    items: [
      itemFictif(1),
      itemFictif(2, { explication: '' }),
      itemFictif(3, { ancre: null }),
      itemFictif(4, { claimId: '' }),
    ],
  });
  const l = verifierBanque(p);
  const vus = ['SANS-EXPLICATION 1', 'SANS-ANCRE 1', 'ABSTENTION 1', 'SANS-CLAIM 1'].filter((x) =>
    l.includes(x),
  );
  return {
    rouge: vus.length === 4,
    motif: `defauts-vus=${vus.length}/4 ${l.join(',').replace(/ /g, '=')}`,
  };
}

// ---------------------------------------------------------------- principal

function principal() {
  gererContrat(CONTRAT);
  const { pos, opt } = args();
  const imprimer = (lignes) => process.stdout.write(lignes.join('\n') + '\n');
  if (opt.temoin === true) return temoin('tests', controleTemoin);
  if (typeof opt.verifier === 'string' && !pos.length) {
    const lignes = verifierBanque(opt.verifier);
    if (opt.racine === undefined) return imprimer(lignes);
    if (typeof opt.racine !== 'string') aveugle('--racine exige <contenu@>');
    const n = notionsInconnues(lireJson(opt.verifier), resolve(opt.racine));
    return imprimer([...lignes, `NOTION-INCONNUE ${n}`]);
  }
  if (typeof opt.amorcer === 'string' && !pos.length) return imprimer(amorcer(opt.amorcer));
  aveugle(
    'usage : --verifier <banque.json> [--racine <contenu@>] | --amorcer <racine> | --temoin | --contrat',
  );
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  principal();
