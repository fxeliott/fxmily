// localiser.mjs : localisateurs vimeo:<id> hh:mm:ss des regles de la methode (REGLES §8 quater).
// contrat : REGLES §14, section Generateurs
// Aucune dependance npm, aucun reseau. --proposer ecrit une PROPOSITION (preuves/02/localisateurs.json),
// jamais la constitution : c'est la session qui la re-epingle (U13), et --verifier qui la juge.
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  args,
  aveugle,
  ecrireJson,
  ecrireRun,
  gererContrat,
  lireCues,
  mots,
  ngrams,
  parseTemps,
  produitPar,
  sha256Texte,
  temoin,
} from './lib/commun.mjs';

export const CONTRAT = `
localiser.mjs  (contrat : REGLES §14, section Generateurs)
Regles lues : puces de la section "## 8 quater" de la constitution, une par puce commencant par "- Règle :"
(lignes de suite indentees jointes) ; phrases sources = texte entre « ».
--proposer <constitution> <racine> [--videos <id,id>] : 4-grammes des phrases (la phrase entiere si elle a 2 ou 3 mots)
    cherches dans corpus/norm/<id>.cues.json des videos candidates (celles des t0N cites par la regle, sinon les sept :
    t01=1224034094 t02=1224381885 t03=1224254123 t04=1217738742 t05=1224410356 t06=1224412609 t07=1215581743 ;
    --videos remplace ce jeu) ; score = part des n-grammes de la regle trouves dans une fenetre de 30 s ;
    ecrit <racine>/preuves/02/localisateurs.json [{regle, proposition: "vimeo:<id> hh:mm:ss"|null, score}]
    et preuves/02/localisateurs.run.json ; imprime PROPOSITION <k> <vimeo:<id> hh:mm:ss|aucune> <score>, puis PROPOSEES <m>/<n>.
    Une regle sans phrase « » se cherche par les 4-grammes de son enonce portant deux mots de quatre lettres ou plus.
--appliquer <constitution> <racine> --registre <a-verifier.md> [--seuil 0.5] : ECRIT la constitution : pour chaque regle
    ni localisee ni porteuse d'un AV, proposition de score >= seuil qui se resout = son segment t0N remplace par
    vimeo:<id> hh:mm:ss ; sinon une ligne AV a huit colonnes ajoutee au registre et " · AV-0NN" inscrit dans la regle ;
    imprime APPLIQUEES <n>, A-REGISTRE <n>, puis la sortie de --verifier.
--verifier <constitution> <racine> : REGLES <n>, LOCALISEES <n>, NON-RESOLUES <n>, SANS-AV <n>, puis
    REGLE-NON-RESOLUE <k> <motif> et REGLE-SANS-AV <k>.
    LOCALISEE : un vimeo:<id> <m:ss|h:mm:ss> dont la seconde tombe dans un cue de corpus/norm/<id>.cues.json et, si la regle
    porte une phrase « » de 2 mots ou plus, dont au moins un n-gramme est dit a plus ou moins 30 s.
    NON-RESOLUE : regle qui porte un vimeo: qui ne se resout pas (cues absents, hors cue, phrase absente) ou un numero de
    ligne t0N:<ligne> restant. SANS-AV : regle ni localisee ni portant un AV-0NN.
--temoin : constitution semee (un localisateur hors cue, une regle sans localisateur ni AV) ; ROUGE localiser <motif>, code 1.
--contrat : ce texte, code 0.
Codes : 0 mesure ou production faite ; 1 temoin rouge ; 2 FAIL-AVEUGLE <motif> sur stderr.
`;

export const CANDIDATS = {
  t01: '1224034094',
  t02: '1224381885',
  t03: '1224254123',
  t04: '1217738742',
  t05: '1224410356',
  t06: '1224412609',
  t07: '1215581743',
};

const FENETRE_MS = 30000;
const RE_VIMEO = /vimeo:(\d+)\s+(\d{1,2}:\d{2}(?::\d{2})?)(?![\d:])/g;
const RE_LIGNE = /\bt\d{2}:\d+/;
const RE_AV = /\bAV-\d{3}\b/;

// ---------------------------------------------------------------- lecture de la constitution

/** Rend les puces de regle de ## 8 quater, texte joint sur une ligne ; FAIL-AVEUGLE si la section ou ses regles manquent. */
export function lireRegles(constitution) {
  if (!existsSync(constitution)) aveugle(`constitution absente : ${constitution}`);
  const lignes = readFileSync(constitution, 'utf8')
    .replace(/^﻿/, '')
    .normalize('NFC')
    .split(/\r?\n/);
  const debut = lignes.findIndex((l) => /^## 8 quater\b/.test(l));
  if (debut < 0) aveugle(`section ## 8 quater absente : ${constitution}`);
  const regles = [];
  let courante = null;
  for (let i = debut + 1; i < lignes.length; i++) {
    const l = lignes[i];
    if (/^## /.test(l)) break;
    if (/^- R(?:è|e)gle\s*:/.test(l)) {
      courante = [l.replace(/^- /, '')];
      regles.push(courante);
    } else if (courante && /^\s+\S/.test(l)) courante.push(l.trim());
    else courante = null;
  }
  if (!regles.length) aveugle(`aucune puce "- Règle :" sous ## 8 quater : ${constitution}`);
  return regles.map((r, k) => ({ k: k + 1, ...regleDepuisTexte(r.join(' ')) }));
}
/** Une regle depuis son texte joint : enonce (avant le premier « · ») et phrases citees entre « ». */
export function regleDepuisTexte(texte) {
  return {
    texte,
    enonce: texte.split(' · ')[0].replace(/^R(?:è|e)gle\s*:\s*/, ''),
    phrases: [...texte.matchAll(/«\s*([^»]+?)\s*»/g)].map((m) => m[1]),
  };
}

/**
 * n-grammes d'une regle : 4-grammes des phrases citees de 4 mots ou plus, la phrase entiere si elle a 2 ou 3 mots ;
 * une regle SANS phrase citee se cherche par les 4-grammes de son enonce qui portent au moins deux mots de quatre lettres
 * ou plus (revue M8-12 : « de moins en moins grandes » etait dit aux cues 689-690 et la regle restait sans proposition).
 */
export function gramsRegle(regle) {
  const g = new Set();
  for (const p of regle.phrases) {
    const t = mots(p);
    if (t.length >= 4) for (const x of ngrams(t, 4)) g.add(x);
    else if (t.length >= 2) g.add(t.join(' '));
  }
  if (!g.size && regle.enonce)
    for (const x of ngrams(mots(regle.enonce), 4))
      if (x.split(' ').filter((w) => w.length >= 4).length >= 2) g.add(x);
  return g;
}

// ---------------------------------------------------------------- cues et correspondances

function lireCuesVideo(racine, id) {
  const p = join(racine, 'corpus', 'norm', `${id}.cues.json`);
  if (!existsSync(p)) return null;
  try {
    return lireCues(p);
  } catch (e) {
    aveugle(`cues illisibles : ${p} (${String(e.message).split('\n')[0]})`);
  }
}

/** Occurrences des n-grammes dans le flux de mots d'une video (un n-gramme peut chevaucher deux cues). */
export function occurrences(cues, grams) {
  const flux = [];
  const cueDe = [];
  cues.forEach((c, j) => {
    for (const w of mots(c.texte)) {
      flux.push(w);
      cueDe.push(j);
    }
  });
  const tailles = new Set([...grams].map((g) => g.split(' ').length));
  const hits = [];
  for (const n of tailles) {
    for (let p = 0; p + n <= flux.length; p++) {
      const g = flux.slice(p, p + n).join(' ');
      if (grams.has(g)) hits.push({ gram: g, cue: cues[cueDe[p]] });
    }
  }
  return hits;
}

const hhmmss = (ms) => {
  const t = Math.floor(ms / 1000);
  const p = (x) => String(x).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}`;
};

// ---------------------------------------------------------------- --proposer

export function proposer(constitution, racine, videos = null) {
  const regles = lireRegles(constitution);
  const cache = new Map();
  const cuesDe = (id) => {
    if (!cache.has(id)) cache.set(id, lireCuesVideo(racine, id));
    return cache.get(id);
  };
  const tous = videos || Object.values(CANDIDATS);
  if (!tous.some((id) => cuesDe(id)))
    aveugle(`aucun cues.json pour les videos candidates sous ${join(racine, 'corpus', 'norm')}`);
  const sortie = [];
  for (const r of regles) {
    const grams = gramsRegle(r);
    const cites = [...new Set([...r.texte.matchAll(/\b(t0[1-7])\b/g)].map((m) => CANDIDATS[m[1]]))];
    const ids = videos || (cites.length ? cites : Object.values(CANDIDATS));
    let meilleur = null;
    for (const id of ids) {
      const cues = cuesDe(id);
      if (!cues || !grams.size) continue;
      const hits = occurrences(cues, grams);
      for (const h of hits) {
        const vus = new Set(
          hits
            .filter((x) => Math.abs(x.cue.debutMs - h.cue.debutMs) <= FENETRE_MS)
            .map((x) => x.gram),
        );
        const score = Math.round((vus.size / grams.size) * 1000) / 1000;
        const mieux =
          !meilleur ||
          score > meilleur.score ||
          (score === meilleur.score && id === meilleur.id && h.cue.debutMs < meilleur.ms);
        if (mieux) meilleur = { id, ms: h.cue.debutMs, score };
      }
    }
    sortie.push({
      regle: r.enonce,
      proposition: meilleur ? `vimeo:${meilleur.id} ${hhmmss(meilleur.ms)}` : null,
      score: meilleur ? meilleur.score : 0,
    });
  }
  return sortie;
}

// ---------------------------------------------------------------- --verifier

/** Juge un localisateur : rend null s'il se resout, sinon le motif. */
function jugerLocalisateur(r, id, temps, cuesDe) {
  const t = parseTemps(temps);
  const cues = cuesDe(id);
  if (!cues) return `cues-absents vimeo:${id}`;
  if (t === null || !cues.some((c) => c.debutMs <= t + 999 && c.finMs > t))
    return `hors-cue vimeo:${id} ${temps}`;
  const grams = gramsRegle(r);
  if (!grams.size) return null;
  const proches = cues.filter(
    (c) => c.debutMs <= t + FENETRE_MS + 999 && c.finMs >= t - FENETRE_MS,
  );
  return occurrences(proches, grams).length ? null : `phrase-absente-a-30s vimeo:${id} ${temps}`;
}

/**
 * Une seule definition de « regle localisee » pour tout l'outillage (revue M5-07 : fiches.mjs et localiser.mjs se
 * contredisaient) : un `vimeo:<id> <temps>` du texte tombe dans un cue ET une phrase citee de la regle est dite a
 * plus ou moins 30 s. Rend { resolu: true, localisateur } ou { resolu: false, motif }.
 */
export function resoudreRegle(texteRegle, racine) {
  const texte = String(texteRegle).normalize('NFC');
  const r = regleDepuisTexte(texte);
  const cache = new Map();
  const cuesDe = (id) => {
    if (!cache.has(id)) cache.set(id, lireCuesVideo(racine, id));
    return cache.get(id);
  };
  let motif = 'aucun localisateur vimeo';
  for (const m of texte.matchAll(/vimeo:(\d+)\s+(\d{1,2}:\d{2}(?::\d{2})?)/g)) {
    const refus = jugerLocalisateur(r, m[1], m[2], cuesDe);
    if (!refus) return { resolu: true, localisateur: `vimeo:${m[1]} ${m[2]}` };
    motif = refus;
  }
  return { resolu: false, motif };
}

export function verifier(constitution, racine) {
  const regles = lireRegles(constitution);
  const cache = new Map();
  const cuesDe = (id) => {
    if (!cache.has(id)) cache.set(id, lireCuesVideo(racine, id));
    return cache.get(id);
  };
  let localisees = 0;
  const nonResolues = [];
  const sansAv = [];
  for (const r of regles) {
    const motifs = [];
    let resolue = false;
    for (const m of r.texte.matchAll(RE_VIMEO)) {
      const motif = jugerLocalisateur(r, m[1], m[2], cuesDe);
      if (motif) motifs.push(motif);
      else resolue = true;
    }
    const ligne = RE_LIGNE.exec(r.texte);
    if (ligne) motifs.push(`numero-de-ligne ${ligne[0]}`);
    if (resolue) localisees++;
    if (motifs.length) nonResolues.push(`REGLE-NON-RESOLUE ${r.k} ${motifs[0]}`);
    if (!resolue && !RE_AV.test(r.texte)) sansAv.push(`REGLE-SANS-AV ${r.k}`);
  }
  return [
    `REGLES ${regles.length}`,
    `LOCALISEES ${localisees}`,
    `NON-RESOLUES ${nonResolues.length}`,
    `SANS-AV ${sansAv.length}`,
    ...nonResolues,
    ...sansAv,
  ];
}

// ---------------------------------------------------------------- --appliquer

/**
 * Ecrit dans la constitution ce que --proposer a trouve (revue M6-10 : aucun outil ne l'ecrivait, U13 aurait edite la
 * constitution a la main). Pour chaque regle : proposition de score >= seuil ET localisateur qui se resout = le segment
 * de localisateurs (celui qui porte t0N) est remplace par `vimeo:<id> hh:mm:ss` ; sinon, une entree au registre
 * (a-verifier.md, huit colonnes) et ` · AV-0NN` inscrit dans la regle. Deja localisee ou deja porteuse d'un AV : inchangee.
 * Rend { lignes, texte } ; le texte n'est ecrit que par l'appelant.
 */
export function appliquer(constitution, racine, cheminAv, { seuil = 0.5, date } = {}) {
  const pl = join(racine, 'preuves', '02', 'localisateurs.json');
  if (!existsSync(pl)) aveugle(`propositions absentes : ${pl} (jouer --proposer d'abord)`);
  let brutAv;
  try {
    brutAv = readFileSync(cheminAv, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
    aveugle(`registre absent : ${cheminAv}`);
  }
  const props = JSON.parse(readFileSync(pl, 'utf8'));
  const regles = lireRegles(constitution);
  if (props.length !== regles.length)
    aveugle(`propositions (${props.length}) et regles (${regles.length}) en nombre different`);
  const brut = readFileSync(constitution, 'utf8').replace(/^﻿/, '').normalize('NFC');
  const eol = brut.includes('\r\n') ? '\r\n' : '\n';
  const lignesC = brut.split(/\r?\n/);
  // Blocs des regles, dans l'ordre de lireRegles : ligne de la puce et nombre de lignes de suite indentees.
  const blocs = [];
  {
    const d = lignesC.findIndex((l) => /^## 8 quater\b/.test(l));
    for (let i = d + 1; i < lignesC.length && !/^## /.test(lignesC[i]); i++) {
      if (!/^- R(?:è|e)gle\s*:/.test(lignesC[i])) continue;
      let n = 1;
      while (i + n < lignesC.length && /^\s+\S/.test(lignesC[i + n])) n++;
      blocs.push({ debut: i, n });
    }
  }
  if (blocs.length !== regles.length) aveugle('blocs de regles et regles lues en nombre different');
  const remplacements = new Map();
  let maxAv = Math.max(0, ...[...brutAv.matchAll(/AV-(\d+)/g)].map((m) => Number(m[1])));
  const cache = new Map();
  const cuesDe = (id) => {
    if (!cache.has(id)) cache.set(id, lireCuesVideo(racine, id));
    return cache.get(id);
  };
  const neuves = [];
  let appliquees = 0;
  for (const [k, r] of regles.entries()) {
    const deja = [...r.texte.matchAll(RE_VIMEO)].some(
      (m) => !jugerLocalisateur(r, m[1], m[2], cuesDe),
    );
    if (deja || RE_AV.test(r.texte)) continue;
    const p = props[k];
    const segments = r.texte.split(' · ');
    const iLoc = segments.findIndex((s) => /\bt0[1-7]\b/.test(s));
    let nouveau = null;
    const m = p && p.proposition ? /^vimeo:(\d+) (\d{2}:\d{2}:\d{2})$/.exec(p.proposition) : null;
    if (m && p.score >= seuil && !jugerLocalisateur(r, m[1], m[2], cuesDe)) {
      if (iLoc >= 0) segments[iLoc] = p.proposition;
      else segments.splice(Math.max(1, segments.length - 1), 0, p.proposition);
      appliquees++;
    } else {
      const av = `AV-${String(++maxAv).padStart(3, '0')}`;
      // Le numero de ligne t0N ne survit jamais : il devient l'entree du registre (sinon NON-RESOLUE pour toujours).
      if (iLoc >= 0) segments[iLoc] = av;
      else segments.splice(Math.max(1, segments.length - 1), 0, av);
      neuves.push({
        av,
        question: `Regle 8 quater numero ${k + 1} non localisee dans les cues (${m ? `score ${p.score}` : 'aucune proposition'}) : quelle minute d'une video la porte ?`,
      });
    }
    nouveau = segments.join(' · ');
    // La puce se reecrit sur une seule ligne (la constitution vit hors de D:\Fxmily : aucun formateur ne la retouche).
    remplacements.set(blocs[k].debut, { n: blocs[k].n, ligne: `- ${nouveau}` });
  }
  const sortie = [];
  for (let i = 0; i < lignesC.length; i++) {
    const rp = remplacements.get(i);
    if (rp) {
      sortie.push(rp.ligne);
      i += rp.n - 1;
    } else sortie.push(lignesC[i]);
  }
  const texte = sortie.join(eol);
  if (neuves.length) {
    const lignesAv = neuves.map(
      (e) =>
        `| ${[
          e.av,
          e.question,
          'phase 02, localiser.mjs --appliquer',
          'regle-non-localisee',
          "La regle reste publiee comme CADRE ou HYPOTHESE sans minute, jamais comme FAIT, tant qu'Eliott n'a pas designe la minute.",
          'OUVERT',
          date || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date()),
          'aucune',
        ].join(' | ')} |`,
    );
    const L = brutAv.split(/\r?\n/);
    const i = L.findLastIndex((l) => /^\|\s*AV-\d+\s*\|/.test(l));
    if (i >= 0) L.splice(i + 1, 0, ...lignesAv);
    else L.push(...lignesAv);
    writeFileSync(cheminAv, L.join(brutAv.includes('\r\n') ? '\r\n' : '\n'), 'utf8');
  }
  return { lignes: [`APPLIQUEES ${appliquees}`, `A-REGISTRE ${neuves.length}`], texte };
}

// ---------------------------------------------------------------- temoin

export function controleTemoin() {
  const base = mkdtempSync(join(tmpdir(), 'localiser-temoin-'));
  const cues = [
    { i: 0, debutMs: 0, finMs: 5000, texte: 'le marche avance par vagues et il respire' },
    { i: 1, debutMs: 5000, finMs: 9000, texte: 'on note le processus pas le resultat' },
  ];
  ecrireJson(join(base, 'corpus', 'norm', '1000000001.cues.json'), {
    videoId: '1000000001',
    produitPar: 'temoin',
    origine: 'asr-local',
    cues,
  });
  const constitution = join(base, 'constitution.md');
  writeFileSync(
    constitution,
    [
      '# Constitution fictive',
      '## 8 quater. Methode fictive',
      '',
      '- Règle : le marche respire · source : « avance par vagues » · vimeo:1000000001 00:09:00 · FAIT.',
      '- Règle : le processus prime · source : « le processus pas le resultat » · HYPOTHESE.',
      '',
    ].join('\n'),
    'utf8',
  );
  const l = verifier(constitution, base);
  const hors = l.includes('NON-RESOLUES 1');
  const sans = l.includes('SANS-AV 2');
  return { rouge: hors && sans, motif: `localisateur-hors-cue=${hors} regle-sans-av=${sans}` };
}

// ---------------------------------------------------------------- principal

function principal() {
  gererContrat(CONTRAT);
  const { pos, opt } = args();
  if (opt.temoin === true) return temoin('localiser', controleTemoin);
  const imprimer = (lignes) => process.stdout.write(lignes.join('\n') + '\n');
  if (typeof opt.verifier === 'string' && pos.length === 1)
    return imprimer(verifier(opt.verifier, pos[0]));
  if (typeof opt.proposer === 'string' && pos.length === 1) {
    const racine = pos[0];
    const videos = typeof opt.videos === 'string' ? opt.videos.split(',').filter(Boolean) : null;
    const sortie = proposer(opt.proposer, racine, videos);
    const dossier = join(racine, 'preuves', '02');
    ecrireJson(join(dossier, 'localisateurs.json'), sortie);
    ecrireRun(dossier, 'localisateurs', {
      produitPar: produitPar('localiser.mjs', process.argv.slice(2), resolve(racine)),
      sha256Constitution: sha256Texte(readFileSync(opt.proposer)),
      videos: videos || Object.values(CANDIDATS),
    });
    const lignes = sortie.map(
      (s, k) => `PROPOSITION ${k + 1} ${s.proposition || 'aucune'} ${s.score}`,
    );
    lignes.push(`PROPOSEES ${sortie.filter((s) => s.proposition).length}/${sortie.length}`);
    return imprimer(lignes);
  }
  if (typeof opt.appliquer === 'string' && pos.length === 1 && typeof opt.registre === 'string') {
    const seuil = opt.seuil === undefined ? 0.5 : Number(opt.seuil);
    if (!(seuil > 0 && seuil <= 1)) aveugle(`--seuil hors de ]0,1] : ${opt.seuil}`);
    const r = appliquer(opt.appliquer, pos[0], opt.registre, { seuil });
    writeFileSync(opt.appliquer, r.texte, 'utf8');
    return imprimer([...r.lignes, ...verifier(opt.appliquer, pos[0])]);
  }
  aveugle(
    'usage : --proposer <constitution> <racine> [--videos <id,...>] | --appliquer <constitution> <racine> --registre <a-verifier.md> [--seuil s] | --verifier <constitution> <racine> | --temoin | --contrat',
  );
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  principal();
