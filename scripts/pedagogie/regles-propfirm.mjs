// regles-propfirm.mjs : registres des deux guides prop firms convertis en regles typees, confrontees au releve officiel.
// contrat : REGLES §14, section Generateurs
// Aucune dependance npm, aucun reseau. Le releve officiel est une ENTREE datee (produit avant la phase) ; cet outil ne
// fait aucune requete vers le site d'une firme. regles.ts est ecrit sous une forme que les greps de la porte 08 lisent :
// `firme: '<slug>'` et `fiabilite: '<valeur>'`, valeurs ASCII sans accent (un accent couperait le dernier mot du grep).
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  args,
  aveugle,
  ecrireRun,
  ecrireTexte,
  gererContrat,
  lireJson,
  produitPar,
  sha256Fichier,
  temoin,
  lireSiPresent,
  lireJsonSiPresent,
} from './lib/commun.mjs';

export const ATTENDU = 371;
export const FIABILITES = ['officiel', 'recoupe', 'temoignage', 'contredit']; // prudence croissante
export const VERDICTS = ['identique', 'different', 'non-trouve', 'imprecis'];
export const NOM_OFFICIEL = 'officiel-2026-09-19.json';
export const MAX_MOTS = 40;

export const CONTRAT = `
regles-propfirm.mjs  (contrat : REGLES §14, section Generateurs)
--convertir --fp <07-catalogue-regles.md> --the5ers <dossier docs> --officiel <releve.json> --racine <contenu@>
    Funding Pips : une regle par titre '#### R-XXX-NN', ancre <fichier>:<ligne du titre>. The5ers : une regle par titre
    '### R-..' ou '#### R-..' des fichiers regles-<lettre>-*.md du dossier. Cle = firme + id (doublon : FAIL-AVEUGLE).
    fiabilite (officiel|recoupe|temoignage|contredit), fiabiliteOrigine (lue|derivee|confrontation) :
      the5ers : marqueurs MAJUSCULES du titre et du corps (accents retires), le plus prudent gagne (lue) ;
      funding-pips : aucun marqueur dans le guide ; contredit si l'id est cite en section 4 (Contradictions) ou si le
        corps renvoie a un paragraphe 4.N, sinon recoupe si la ligne Source cite deux sources ou plus, sinon officiel
        (derivee) si la ligne Source nomme un domaine officiel (hote COMPLET, www. retire, d'une urlOfficielle funding-pips
        du releve, egal a l'hote d'une URL ou d'un domaine nu de la ligne Source ou suffixe exact de celui-ci ; jamais
        un domaine lu dans un chemin), sinon aucune valeur ;
      puis, pour les deux firmes, le plus prudent gagne entre marqueur et verdict officiel (confrontation) :
        different => contredit ; imprecis ou non-trouve => au plus temoignage (officiel, recoupe ou aucune valeur deviennent
        temoignage, contredit reste) ; regle sans marqueur et identique => officiel ; sinon aucune valeur (comptee dans
        marqueurs-inconnus).
    releveLe = guides.<firme>.collecteLe du releve ; verdict, citation (texte de la firme), urlOfficielle, verifieLe du releve.
    Ecrit prop-firms/regles.ts (export const regles entre // DEBUT-REGLES et // FIN-REGLES, schema zod en commentaire),
    prop-firms/RELEVE.md, prop-firms/${NOM_OFFICIEL} (copie a l'octet), prop-firms/regles.run.json ; imprime la ligne de --verifier.
--verifier <dossier prop-firms> : une ligne
    regles=<n> par-firme=<firme:n,...> sans-source=<n> sans-date=<n> non-confronte=<n> marqueurs-inconnus=<n> citations-longues=<n> divergences=<n> fiabilite-incoherente=<n> verdict=PASS|FAIL
    sans-source : ancre hors forme <fichier>:<ligne>, ou verdict identique|different|imprecis sans urlOfficielle.
    sans-date : releveLe ou verifieLe hors forme AAAA-MM-JJ.
    non-confronte : verdict hors des quatre valeurs, ou (si ${NOM_OFFICIEL} est dans le dossier) cle absente du releve
      ou verdict different de celui du releve.
    marqueurs-inconnus : regles dont fiabilite est hors des quatre valeurs, plus l'ecart entre les quatre valeurs et
      l'ensemble lu par le grep de la porte 08 sur regles.ts, plus l'ecart entre les firmes lues par son grep et celles des regles.
    citations-longues : citation de plus de ${MAX_MOTS} mots. divergences : verdict 'different' (informatif).
    fiabilite-incoherente : fiabilite officiel ou recoupe avec un verdict autre que identique (verdict absent compris).
    PASS si regles=${ATTENDU} et tous les compteurs a 0 sauf divergences. regles.ts absent ou illisible : FAIL-AVEUGLE, code 2.
--temoin : registres fabriques, conversion, puis une fiabilite semee hors des quatre valeurs ; ROUGE regles-propfirm <ligne>, code 1.
--contrat : ce texte, code 0.
Codes : 0 mesure ou production faite ; 1 temoin rouge ; 2 FAIL-AVEUGLE <motif> sur stderr.
`;
// --contrat se lit dans principal() : un outil qui importe celui-ci ne doit jamais imprimer ce contrat a sa place.

const sansAccents = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '');
const nbMots = (s) =>
  String(s || '')
    .split(/\s+/)
    .filter(Boolean).length;
// Caracteres jamais ecrits en clair dans ce source : tirets cadratin et demi-cadratin, separateurs de ligne, point median.
const CAR = (...c) => String.fromCharCode(...c);
const TIRETS = CAR(0x2013, 0x2014);
const SEP_LIGNE = CAR(0x2028, 0x2029);
const POINT_MEDIAN = CAR(0xb7);
const BARRE = CAR(92);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TITRE = /^(#{3,4}) (R-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)(.*)$/;

/** Decoupe un registre : une entree par titre de regle aux niveaux donnes, corps jusqu'au prochain titre de niveau inferieur ou egal au plus profond. */
function decouper(texte, fichier, niveaux) {
  const l = (texte.charCodeAt(0) === 0xfeff ? texte.slice(1) : texte).split(/\r?\n/);
  const out = [];
  let cur = null;
  const fin = new RegExp(`^#{1,${Math.max(...niveaux)}} `);
  for (let i = 0; i < l.length; i++) {
    const m = TITRE.exec(l[i]);
    if (m && niveaux.includes(m[1].length)) {
      if (cur) out.push(cur);
      cur = {
        id: m[2],
        titre: m[3].replace(new RegExp(`^[ ${POINT_MEDIAN}${TIRETS}:-]+`), '').trim(),
        ancre: `${fichier}:${i + 1}`,
        corps: [],
      };
    } else if (cur && fin.test(l[i])) {
      out.push(cur);
      cur = null;
    } else if (cur) cur.corps.push(l[i]);
  }
  if (cur) out.push(cur);
  return out;
}

const sansWww = (h) => h.replace(/^www\./, '');
/**
 * Hotes officiels d'une firme, lus dans le releve : hote COMPLET de chaque urlOfficielle, www. retire. Reduire a deux
 * libelles rendait officiels gitbook.io, zendesk.com ou co.uk.
 */
export function domainesOfficiels(officiel, firme) {
  const d = new Set();
  for (const o of officiel.regles || []) {
    if (o.firme !== firme || !o.urlOfficielle) continue;
    try {
      const h = sansWww(new URL(String(o.urlOfficielle)).hostname.toLowerCase());
      if (h.includes('.')) d.add(h);
    } catch {
      // url illisible : aucun domaine
    }
  }
  return [...d].sort();
}

/**
 * Hotes des URL d'un texte : le texte se decoupe sur les blancs et les delimiteurs
 * <>()[]{}"' et l'accent grave ; seul un jeton qui COMMENCE par http:// ou https:// compte, et son hote est
 * new URL(jeton).hostname (identifiant avant @ et port ecartes par l'analyseur). Une URL officielle enveloppee dans une
 * autre (archive web.archive.org/web/<date>/https://..., redirection ?u=https://...) ne compte donc pas : l'hote est
 * l'archive ou le forum. Un domaine nu ne compte jamais, un domaine lu dans un chemin non plus. La
 * ponctuation de fin de phrase (. , ; : ! ?) est retiree du jeton avant l'analyse.
 */
function hotesDe(texte) {
  const out = [];
  for (const brut of String(texte || '').split(/[\s<>()[\]{}"'`]+/)) {
    const jeton = brut.replace(/[.,;:!?]+$/, '');
    if (!/^https?:\/\//i.test(jeton)) continue;
    let h;
    try {
      h = new URL(jeton).hostname.toLowerCase().replace(/\.+$/, '');
    } catch {
      continue;
    }
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)) out.push(sansWww(h));
  }
  return out;
}
/**
 * Vrai si l'HOTE d'une URL a schema du texte est un hote officiel ou l'un de ses sous-domaines (suffixe exact) ; un
 * domaine nu ou lu dans un chemin (avis, forum) ne compte jamais.
 */
export function nommeDomaine(texte, domaines) {
  const off = domaines.map((d) => sansWww(String(d).toLowerCase()));
  return hotesDe(texte).some((h) => off.some((d) => h === d || h.endsWith('.' + d)));
}

/** Funding Pips : derivation ecrite (aucun marqueur dans le guide). officiel seulement si la ligne Source nomme un domaine officiel. */
export function lireRegistreFp(texte, fichier, domaines = []) {
  const l = texte.split(/\r?\n/);
  const d = l.findIndex((x) => /^## 4\./.test(x));
  const f = d < 0 ? -1 : l.findIndex((x, i) => i > d && /^## /.test(x));
  const cites4 = new Set(
    d < 0
      ? []
      : l
          .slice(d, f < 0 ? undefined : f)
          .join('\n')
          .match(/R-[A-Z]+-\d+[a-z]*/g) || [],
  );
  return decouper(texte, fichier, [4]).map((r) => {
    const corps = r.corps.join('\n');
    const src = (/\*\*Source\*\*\s*:\s*(.*)$/m.exec(corps) || [])[1] || '';
    let fiabilite = null;
    if (cites4.has(r.id) || /\xa7\s?4\.\d+/.test(corps)) fiabilite = 'contredit';
    else if (src && src.split(' ; ').filter((x) => x.trim()).length >= 2) fiabilite = 'recoupe';
    // Une seule source : officiel seulement si elle nomme le domaine officiel ; sinon aucune valeur (la confrontation tranche).
    else if (src && nommeDomaine(src, domaines)) fiabilite = 'officiel';
    return {
      firme: 'funding-pips',
      id: r.id,
      titre: r.titre,
      ancre: r.ancre,
      fiabilite,
      fiabiliteOrigine: fiabilite ? 'derivee' : null,
    };
  });
}

/** The5ers : marqueurs majuscules du corps, le plus prudent gagne. */
export function lireRegistreThe5ers(texte, fichier) {
  return decouper(texte, fichier, [3, 4]).map((r) => {
    const vus = new Set(
      (
        sansAccents([r.titre, ...r.corps].join('\n')).match(
          /\b(OFFICIEL|RECOUPE|TEMOIGNAGE|CONTREDIT)\b/g,
        ) || []
      ).map((x) => x.toLowerCase()),
    );
    const fiabilite = [...FIABILITES].reverse().find((v) => vus.has(v)) || null;
    return {
      firme: 'the5ers',
      id: r.id,
      titre: r.titre,
      ancre: r.ancre,
      fiabilite,
      fiabiliteOrigine: fiabilite ? 'lue' : null,
    };
  });
}

/** Confrontation au releve officiel : champs officiels, et la divergence rend la regle 'contredit'. */
export function confronter(guide, officiel) {
  const index = new Map((officiel.regles || []).map((o) => [`${o.firme}|${o.id}`, o]));
  const vues = new Set();
  const regles = guide.map((g) => {
    const cle = `${g.firme}|${g.id}`;
    if (vues.has(cle)) aveugle(`doublon de cle ${cle}`);
    vues.add(cle);
    const o = index.get(cle) || {};
    let { fiabilite, fiabiliteOrigine } = g;
    if (o.verdict === 'different' && fiabilite !== 'contredit') {
      fiabilite = 'contredit';
      fiabiliteOrigine = 'confrontation';
    }
    if (!fiabilite && o.verdict === 'identique') {
      fiabilite = 'officiel';
      fiabiliteOrigine = 'confrontation';
    }
    // Sans confirmation officielle nette (imprecis, non-trouve) : la regle ne tient que par le guide, donc au plus
    // temoignage ; le plus prudent gagne entre marqueur et verdict (officiel et recoupe plafonnes, contredit garde).
    if (
      (o.verdict === 'imprecis' || o.verdict === 'non-trouve') &&
      FIABILITES.indexOf(fiabilite) < FIABILITES.indexOf('temoignage')
    ) {
      fiabilite = 'temoignage';
      fiabiliteOrigine = 'confrontation';
    }
    return {
      firme: g.firme,
      id: g.id,
      titre: g.titre,
      ancre: g.ancre,
      fiabilite,
      fiabiliteOrigine,
      releveLe: ((officiel.guides || {})[g.firme] || {}).collecteLe || null,
      verdict: o.verdict ?? null,
      citation: o.citation ?? null,
      urlOfficielle: o.urlOfficielle ?? null,
      verifieLe: o.verifieLe ?? null,
    };
  });
  const orphelins = [...index.keys()].filter((k) => !vues.has(k));
  return { regles, orphelins };
}

// --- regles.ts : ecriture et relecture (sous-ensemble strict, jamais evalue) ---
const CLES = [
  'firme',
  'id',
  'titre',
  'ancre',
  'fiabilite',
  'fiabiliteOrigine',
  'releveLe',
  'verdict',
  'citation',
  'urlOfficielle',
  'verifieLe',
];
export const chaineTs = (s) =>
  `'${String(s)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(
      new RegExp(`[${TIRETS}${SEP_LIGNE}]`, 'g'),
      (c) => `${BARRE}u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
    )}'`;
const valeurTs = (v) =>
  v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : chaineTs(v);

export function ecrireReglesTs(regles, entete) {
  const lignes = regles.map(
    (r) => `  { ${CLES.map((k) => `${k}: ${valeurTs(r[k])}`).join(', ')} },`,
  );
  return [
    `// prop-firms/regles.ts : ${regles.length} regles typees, produit par ${entete}`,
    '// Ne pas editer a la main : regenerer par regles-propfirm.mjs --convertir.',
    "// Schema d'usage (zod), a declarer cote app ; cles entre apostrophes expres, hors des greps de la porte 08 :",
    "//   const Regle = z.object({ 'firme': z.enum(['funding-pips', 'the5ers']), 'id': z.string(), 'titre': z.string(),",
    "//     'ancre': z.string().regex(/^[^\\s:]+:\\d+$/), 'fiabilite': z.enum([" +
      FIABILITES.map((f) => `'${f}'`).join(', ') +
      ']),',
    "//     'fiabiliteOrigine': z.enum(['lue', 'derivee', 'confrontation']), 'releveLe': z.string().date(),",
    "//     'verdict': z.enum([" +
      VERDICTS.map((f) => `'${f}'`).join(', ') +
      "]), 'citation': z.string().nullable(),",
    "//     'urlOfficielle': z.string().nullable(), 'verifieLe': z.string().date() });",
    '// DEBUT-REGLES',
    'export const regles = [',
    ...lignes,
    '];',
    '// FIN-REGLES',
    '',
  ].join('\n');
}

/** Relit le litteral entre les marqueurs : tableau d'objets, cles identifiants, chaines '...', nombres, null, booleens. */
export function lireReglesTs(texte) {
  const a = texte.indexOf('// DEBUT-REGLES');
  const b = texte.indexOf('// FIN-REGLES');
  if (a < 0 || b < a) throw new Error('marqueurs DEBUT-REGLES / FIN-REGLES absents');
  const src = texte.slice(a, b).replace('// DEBUT-REGLES', '').trim();
  const m = /^export const regles\s*=\s*/.exec(src);
  if (!m) throw new Error('export const regles absent');
  let i = m[0].length;
  const blanc = () => {
    while (i < src.length && /\s/.test(src[i])) i++;
  };
  const err = (q) => {
    throw new Error(`${q} a la position ${i}`);
  };
  const valeur = () => {
    blanc();
    const c = src[i];
    if (c === '[') {
      i++;
      const t = [];
      for (;;) {
        blanc();
        if (src[i] === ']') {
          i++;
          return t;
        }
        t.push(valeur());
        blanc();
        if (src[i] === ',') i++;
        else if (src[i] !== ']') err('virgule attendue');
      }
    }
    if (c === '{') {
      i++;
      const o = {};
      for (;;) {
        blanc();
        if (src[i] === '}') {
          i++;
          return o;
        }
        const k = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
        if (!k) err('cle attendue');
        i += k[0].length;
        blanc();
        if (src[i] !== ':') err('deux-points attendu');
        i++;
        o[k[0]] = valeur();
        blanc();
        if (src[i] === ',') i++;
        else if (src[i] !== '}') err('virgule attendue');
      }
    }
    if (c === "'") {
      i++;
      let s = '';
      while (i < src.length && src[i] !== "'") {
        if (src[i] === '\\') {
          const e = src[++i];
          if (e === 'u') {
            s += String.fromCharCode(parseInt(src.slice(i + 1, i + 5), 16));
            i += 5;
            continue;
          }
          s += e === 'n' ? '\n' : e === 'r' ? '\r' : e;
          i++;
          continue;
        }
        s += src[i++];
      }
      if (src[i] !== "'") err('chaine non fermee');
      i++;
      return s;
    }
    for (const [mot, v] of [
      ['null', null],
      ['true', true],
      ['false', false],
    ])
      if (src.startsWith(mot, i)) {
        i += mot.length;
        return v;
      }
    const n = /^-?\d+(\.\d+)?/.exec(src.slice(i));
    if (n) {
      i += n[0].length;
      return Number(n[0]);
    }
    return err('valeur inattendue');
  };
  const t = valeur();
  blanc();
  if (src[i] === ';') i++;
  blanc();
  if (i !== src.length || !Array.isArray(t)) err('contenu hors du tableau');
  return t;
}

/** Les deux greps de la porte 08, rejoues a l'identique sur le texte de regles.ts. */
export function grepsPorte08(texte) {
  const marqueurs = new Set(
    (texte.match(/fiabilite: *[^A-Za-z]*[A-Za-z_-]+/g) || []).map((x) => /[A-Za-z_-]+$/.exec(x)[0]),
  );
  const firmes = new Set(
    (texte.match(/firme: *'[A-Za-z0-9-]+'/g) || []).map((x) => x.split("'")[1]),
  );
  return { marqueurs, firmes };
}

/** Controle d'un dossier prop-firms : les compteurs de la ligne --verifier. */
export function verifierDossier(dossier, attendu = ATTENDU) {
  const p = join(dossier, 'regles.ts');
  const texte = lireSiPresent(p);
  if (texte === null) aveugle(`regles.ts absent : ${p}`);
  let regles;
  try {
    regles = lireReglesTs(texte);
  } catch (e) {
    aveugle(`regles.ts illisible : ${e.message}`);
  }
  const po = join(dossier, NOM_OFFICIEL);
  const lu = lireJsonSiPresent(po);
  const off = lu === null ? null : new Map((lu.regles || []).map((o) => [`${o.firme}|${o.id}`, o]));
  const c = {
    sansSource: 0,
    sansDate: 0,
    nonConfronte: 0,
    marqueursInconnus: 0,
    citationsLongues: 0,
    divergences: 0,
    fiabiliteIncoherente: 0,
  };
  const parFirme = {};
  for (const r of regles) {
    parFirme[r.firme] = (parFirme[r.firme] || 0) + 1;
    const confronte = VERDICTS.includes(r.verdict);
    if (
      !/^[^\s:]+:\d+$/.test(String(r.ancre || '')) ||
      (confronte && r.verdict !== 'non-trouve' && !r.urlOfficielle)
    )
      c.sansSource++;
    if (!DATE.test(String(r.releveLe || '')) || !DATE.test(String(r.verifieLe || ''))) c.sansDate++;
    if (
      !confronte ||
      (off &&
        (!off.has(`${r.firme}|${r.id}`) || off.get(`${r.firme}|${r.id}`).verdict !== r.verdict))
    )
      c.nonConfronte++;
    if (!FIABILITES.includes(r.fiabilite)) c.marqueursInconnus++;
    if (nbMots(r.citation) > MAX_MOTS) c.citationsLongues++;
    if (r.verdict === 'different') c.divergences++;
    if ((r.fiabilite === 'officiel' || r.fiabilite === 'recoupe') && r.verdict !== 'identique')
      c.fiabiliteIncoherente++;
  }
  const g = grepsPorte08(texte);
  const firmes = new Set(regles.map((r) => r.firme));
  c.marqueursInconnus +=
    [...g.marqueurs].filter((m) => !FIABILITES.includes(m)).length +
    FIABILITES.filter((f) => !g.marqueurs.has(f)).length;
  c.marqueursInconnus +=
    [...g.firmes].filter((f) => !firmes.has(f)).length +
    [...firmes].filter((f) => !g.firmes.has(f)).length;
  const pass =
    regles.length === attendu &&
    Object.entries(c).every(([k, v]) => k === 'divergences' || v === 0);
  const pf = Object.keys(parFirme)
    .sort()
    .map((k) => `${k}:${parFirme[k]}`)
    .join(',');
  const ligne =
    `regles=${regles.length} par-firme=${pf} sans-source=${c.sansSource} sans-date=${c.sansDate} non-confronte=${c.nonConfronte} ` +
    `marqueurs-inconnus=${c.marqueursInconnus} citations-longues=${c.citationsLongues} divergences=${c.divergences} ` +
    `fiabilite-incoherente=${c.fiabiliteIncoherente} verdict=${pass ? 'PASS' : 'FAIL'}`;
  return { ...c, regles: regles.length, parFirme, verdict: pass ? 'PASS' : 'FAIL', ligne };
}

function releveMd(regles, orphelins, officielSha, entete, ligne) {
  const firmes = [...new Set(regles.map((r) => r.firme))].sort();
  const compte = (f, fn) => regles.filter((r) => r.firme === f && fn(r)).length;
  const t = [
    '# Releve des regles prop firms',
    '',
    `Produit par : ${entete}`,
    `Releve officiel copie : ${NOM_OFFICIEL} (sha256 ${officielSha})`,
    '',
    '## Fiabilite par firme',
    '',
    `| firme | regles | releveLe | ${FIABILITES.join(' | ')} | sans | lue | derivee | confrontation |`,
    `|${'---|'.repeat(FIABILITES.length + 7)}`,
  ];
  for (const f of firmes) {
    const rl = regles.find((r) => r.firme === f).releveLe;
    t.push(
      `| ${f} | ${compte(f, () => true)} | ${rl} | ${FIABILITES.map((v) => compte(f, (r) => r.fiabilite === v)).join(' | ')} | ${compte(f, (r) => !r.fiabilite)} | ` +
        `${['lue', 'derivee', 'confrontation'].map((o) => compte(f, (r) => r.fiabiliteOrigine === o)).join(' | ')} |`,
    );
  }
  t.push(
    '',
    '## Verdicts officiels par firme',
    '',
    `| firme | ${VERDICTS.join(' | ')} | non confronte |`,
    `|${'---|'.repeat(VERDICTS.length + 2)}`,
  );
  for (const f of firmes)
    t.push(
      `| ${f} | ${VERDICTS.map((v) => compte(f, (r) => r.verdict === v)).join(' | ')} | ${compte(f, (r) => !VERDICTS.includes(r.verdict))} |`,
    );
  const liste = (titre, fn) => {
    const x = regles.filter(fn);
    t.push('', `## ${titre} (${x.length})`, '');
    for (const r of x) t.push(`- ${r.firme} ${r.id} ${r.ancre} ${r.urlOfficielle || 'sans url'}`);
  };
  liste('Divergences, verdict different', (r) => r.verdict === 'different');
  liste('Non trouvees sur le site officiel', (r) => r.verdict === 'non-trouve');
  liste('Imprecises', (r) => r.verdict === 'imprecis');
  liste('Sans marqueur de fiabilite', (r) => !FIABILITES.includes(r.fiabilite));
  t.push(
    '',
    `## Entrees du releve sans regle dans les guides (${orphelins.length})`,
    '',
    ...orphelins.map((o) => `- ${o.replaceAll('|', ' ')}`),
  );
  t.push('', '## Ligne de verification', '', ligne);
  return t.join('\n') + '\n';
}

/** Conversion complete : guides + releve -> prop-firms/ sous la racine. Rend le resultat de verifierDossier. */
export function convertir({
  fp,
  the5ers,
  officiel,
  racine,
  entete = 'regles-propfirm.mjs --convertir',
  attendu = ATTENDU,
}) {
  for (const [n, p] of [
    ['fp', fp],
    ['the5ers', the5ers],
    ['officiel', officiel],
    ['racine', racine],
  ])
    if (!p || !existsSync(p)) aveugle(`--${n} absent : ${p}`);
  const fichiers = readdirSync(the5ers)
    .filter((n) => /^regles-[A-Z]-.*\.md$/.test(n))
    .sort();
  if (!fichiers.length) aveugle(`aucun regles-<lettre>-*.md dans ${the5ers}`);
  const off = lireJson(officiel);
  if (!Array.isArray(off.regles)) aveugle(`releve sans tableau regles : ${officiel}`);
  const guide = [
    ...lireRegistreFp(
      readFileSync(fp, 'utf8'),
      basename(fp),
      domainesOfficiels(off, 'funding-pips'),
    ),
    ...fichiers.flatMap((n) => lireRegistreThe5ers(readFileSync(join(the5ers, n), 'utf8'), n)),
  ];
  const { regles, orphelins } = confronter(guide, off);
  const dossier = join(racine, 'prop-firms');
  ecrireTexte(join(dossier, 'regles.ts'), ecrireReglesTs(regles, entete));
  copyFileSync(officiel, join(dossier, NOM_OFFICIEL));
  const res = verifierDossier(dossier, attendu);
  const sha = sha256Fichier(officiel);
  ecrireTexte(join(dossier, 'RELEVE.md'), releveMd(regles, orphelins, sha, entete, res.ligne));
  ecrireRun(dossier, 'regles', {
    produitPar: entete,
    sha256Officiel: sha,
    sha256Fp: sha256Fichier(fp),
    regles: regles.length,
    orphelins: orphelins.length,
  });
  return { ...res, orphelins };
}

/** Entrees fabriquees pour le temoin (aucun texte reel). */
function fabriquer(dir) {
  const fp = join(dir, 'catalogue.md');
  const pm = POINT_MEDIAN;
  writeFileSync(
    fp,
    [
      '# Catalogue fictif',
      '## 2. Regles',
      '### 2.1 Risque',
      `#### R-TST-01 ${pm} Perte du jour plafonnee`,
      `- **Portee** : tous ${pm} **Source** : contrat`,
      `#### R-TST-02 ${pm} Levier borne`,
      `- **Portee** : tous ${pm} **Source** : contrat ; page`,
      `#### R-TST-03 ${pm} Retrait`,
      `- **Portee** : tous ${pm} **Source** : aide`,
      '## 4. Contradictions',
      '### 4.1 R-TST-03 deux textes',
      '',
    ].join('\n'),
  );
  const d5 = join(dir, 'docs');
  ecrireTexte(
    join(d5, 'regles-A-fictif.md'),
    [
      '# Famille A',
      `### R-A1 ${CAR(0x2014)} Taille de compte`,
      '- **Source** : forum **TEMOIGNAGE**',
      '',
    ].join('\n'),
  );
  const off = join(dir, 'officiel.json');
  const o = (firme, id) => ({
    firme,
    id,
    verdict: 'identique',
    citation: 'the rule is written here',
    urlOfficielle: 'https://exemple.invalid/r',
    verifieLe: '2026-01-04',
  });
  writeFileSync(
    off,
    JSON.stringify({
      guides: {
        'funding-pips': { collecteLe: '2026-01-02' },
        the5ers: { collecteLe: '2026-01-03' },
      },
      regles: [
        o('funding-pips', 'R-TST-01'),
        o('funding-pips', 'R-TST-02'),
        o('funding-pips', 'R-TST-03'),
        o('the5ers', 'R-A1'),
      ],
    }),
  );
  return { fp, the5ers: d5, officiel: off, racine: dir };
}

function principal() {
  gererContrat(CONTRAT);
  const { pos, opt } = args();
  if (opt.temoin) {
    temoin('regles-propfirm', () => {
      const dir = mkdtempSync(join(tmpdir(), 'regles-propfirm-temoin-'));
      const sain = convertir({ ...fabriquer(dir), attendu: 4 });
      if (sain.verdict !== 'PASS')
        return { rouge: false, motif: `entree saine deja rouge : ${sain.ligne}` };
      const p = join(dir, 'prop-firms', 'regles.ts');
      writeFileSync(
        p,
        readFileSync(p, 'utf8').replace(/fiabilite: '[a-z]+'/, "fiabilite: 'ZZINCONNU'"),
      );
      const r = verifierDossier(join(dir, 'prop-firms'), 4);
      return { rouge: r.marqueursInconnus > 0 && r.verdict === 'FAIL', motif: r.ligne };
    });
  }
  if (opt.convertir) {
    const racine = resolve(String(opt.racine || ''));
    const r = convertir({
      fp: opt.fp && resolve(opt.fp),
      the5ers: opt.the5ers && resolve(opt.the5ers),
      officiel: opt.officiel && resolve(opt.officiel),
      racine,
      entete: produitPar('regles-propfirm.mjs', process.argv.slice(2), racine),
    });
    process.stdout.write(`${r.ligne}\n`);
    process.exit(0);
  }
  if (opt.verifier) {
    const d = typeof opt.verifier === 'string' ? opt.verifier : pos[0];
    if (!d) aveugle('--verifier sans dossier');
    process.stdout.write(`${verifierDossier(resolve(d)).ligne}\n`);
    process.exit(0);
  }
  aveugle('mode attendu : --convertir, --verifier, --temoin ou --contrat');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  principal();
