// vtt-minutes.mjs : transforme des cues (WebVTT ou cues.json en millisecondes) en texte minute.
// contrat : REGLES §14, section Generateurs
//
// Sortie : un Markdown ou chaque paragraphe commence par [mm:ss] (h:mm:ss au-dela d'une heure), temps de debut
// du premier cue du paragraphe. Un paragraphe se ferme quand il dure FENETRE secondes ou plus ET qu'un cue se
// termine par une ponctuation forte, ou quand il dure PLAFOND secondes ou plus. C'est le socle de la citation
// minutee (cours et video) et du chapitrage. Deterministe, sans dependance, sans reseau, sans horloge.
// Avant d'ecrire, le texte produit est relu par controlerMinutes (memes mots que les cues, dans l'ordre, et
// chaque minutage egal au debut d'un cue) : un ecart refuse l'ecriture (code 2).
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  args,
  aveugle,
  ecrireJson,
  ecrireTexte,
  fmtTemps,
  gererContrat,
  lireCues,
  lireJson,
  mots,
  parseTemps,
  produitPar,
  temoin,
} from './lib/commun.mjs';

export const CONTRAT = `
vtt-minutes.mjs  (contrat : REGLES §14, section Generateurs)
<fichier.vtt> [--fenetre=45] [--plafond=90] [--json] : ecrit <fichier>.minutes.md a cote du VTT ; --json ecrit aussi
    <fichier>.cues.json ({produitPar, origine: "vtt", cues: [{i, debutMs, finMs, texte}]}, millisecondes).
--cues <id>.cues.json [--fenetre=45] [--plafond=90] : lit un cues.json (REGLES §14, format corpus/norm, millisecondes)
    et ecrit <id>.minutes.md dans le meme dossier ; id = videoId du fichier, sinon le nom avant .cues.json.
    Paragraphes "[mm:ss] texte" separes par une ligne vide, h:mm:ss au-dela d'une heure, precedes d'un commentaire
    d'en-tete sans horloge. Imprime une ligne "<chemin> : <n> cues, <p> paragraphes, dernier cue a <mm:ss>".
    Avant ecriture : memes mots que les cues dans l'ordre, chaque minutage egal au debut d'un cue, sinon refus.
--temoin : minutes fabriquees depuis des cues fictifs, un cue retire du texte ; ROUGE vtt-minutes <motif>, code 1.
--contrat : ce texte, code 0.
Codes : 0 production faite ; 1 temoin rouge ; 2 FAIL-AVEUGLE <motif> sur stderr (entree absente, VTT invalide,
    aucun cue, controle des minutes en ecart).
`;

export const FENETRE_DEFAUT = 45;
export const PLAFOND_DEFAUT = 90;
const finForte = (t) => /[.!?»]\s*$/.test(t);

/** Regroupe des cues {debutMs, finMs, texte} en paragraphes {debutMs, finMs, textes}. */
export function paragraphes(cues, fenetre = FENETRE_DEFAUT, plafond = PLAFOND_DEFAUT) {
  const out = [];
  let courant = null;
  for (const c of cues) {
    if (!courant) {
      courant = { debutMs: c.debutMs, finMs: c.finMs, textes: [c.texte] };
      continue;
    }
    courant.textes.push(c.texte);
    courant.finMs = c.finMs;
    const duree = (courant.finMs - courant.debutMs) / 1000;
    if (duree >= plafond || (duree >= fenetre && finForte(c.texte))) {
      out.push(courant);
      courant = null;
    }
  }
  if (courant) out.push(courant);
  return out;
}

/** Texte complet du fichier minutes (en-tete sans horloge, puis paragraphes). */
export function construireMinutes(
  cues,
  source,
  fenetre = FENETRE_DEFAUT,
  plafond = PLAFOND_DEFAUT,
) {
  const ps = paragraphes(cues, fenetre, plafond);
  const corps = ps
    .map((p) => `[${fmtTemps(p.debutMs)}] ${p.textes.join(' ').replace(/\s+/g, ' ').trim()}`)
    .join('\n\n');
  const entete =
    `<!-- produit par vtt-minutes.mjs depuis ${source} ; ${cues.length} cues ; ${ps.length} paragraphes ; ` +
    `fenetre ${fenetre} s, plafond ${plafond} s ; dernier cue ${fmtTemps(cues[cues.length - 1].finMs)} -->`;
  return { texte: `${entete}\n\n${corps}\n`, nbParagraphes: ps.length };
}

/** Controle : rend la liste des ecarts entre un texte minute et ses cues (vide = conforme). */
export function controlerMinutes(texte, cues) {
  const defauts = [];
  const paras = [...String(texte).matchAll(/^\[(\d{1,2}:\d{2}(?::\d{2})?)\] (.*)$/gm)];
  if (paras.length === 0) return ['AUCUN-PARAGRAPHE'];
  const debuts = new Set(cues.map((c) => fmtTemps(c.debutMs)));
  let avant = -1;
  for (const m of paras) {
    const ms = parseTemps(m[1]);
    if (!debuts.has(m[1])) defauts.push(`TEMPS-HORS-CUE ${m[1]}`);
    if (ms == null || ms <= avant) defauts.push(`TEMPS-NON-CROISSANT ${m[1]}`);
    avant = ms ?? avant;
  }
  if (paras[0][1] !== fmtTemps(cues[0].debutMs)) defauts.push(`PREMIER-TEMPS ${paras[0][1]}`);
  const motsMinutes = paras.map((m) => mots(m[2]).join(' ')).join(' ');
  const motsCues = cues
    .map((c) => mots(c.texte).join(' '))
    .filter(Boolean)
    .join(' ');
  if (motsMinutes !== motsCues) defauts.push('TEXTE-DIFFERENT');
  return defauts;
}

function nombreOpt(opt, nom, defaut) {
  if (opt[nom] === undefined) return defaut;
  const v = Number(opt[nom]);
  if (!Number.isFinite(v) || v <= 0) aveugle(`--${nom} invalide : ${opt[nom]}`);
  return v;
}

function produire(cues, source, cible, fenetre, plafond) {
  if (cues.length === 0) aveugle(`aucun cue exploitable : ${source}`);
  const { texte, nbParagraphes } = construireMinutes(cues, source, fenetre, plafond);
  const defauts = controlerMinutes(texte, cues);
  if (defauts.length) aveugle(`minutes en ecart pour ${source} : ${defauts.join(', ')}`);
  ecrireTexte(cible, texte);
  process.stdout.write(
    `${cible} : ${cues.length} cues, ${nbParagraphes} paragraphes, dernier cue a ${fmtTemps(cues[cues.length - 1].finMs)}\n`,
  );
}

function modeTemoin() {
  temoin('vtt-minutes', () => {
    const d = mkdtempSync(join(tmpdir(), 'vtt-minutes-temoin-'));
    const cues = [
      { i: 0, debutMs: 0, finMs: 30000, texte: 'le plan se prepare avant la seance' },
      { i: 1, debutMs: 30000, finMs: 60000, texte: 'on note la zone et le scenario.' },
      { i: 2, debutMs: 60000, finMs: 90000, texte: 'ensuite on attend que le prix vienne a nous.' },
    ];
    const { texte } = construireMinutes(cues, '1000000001.cues.json');
    const seme = texte.replace(' on note la zone et le scenario.', '');
    writeFileSync(join(d, '1000000001.minutes.md'), seme, 'utf8');
    const defauts = controlerMinutes(seme, cues);
    return { rouge: defauts.length > 0, motif: defauts.join(',') || 'cue retire non vu' };
  });
}

function principal() {
  gererContrat(CONTRAT);
  if (process.argv.includes('--temoin')) modeTemoin();
  const { pos, opt } = args();
  const fenetre = nombreOpt(opt, 'fenetre', FENETRE_DEFAUT);
  const plafond = nombreOpt(opt, 'plafond', PLAFOND_DEFAUT);
  if (opt.cues !== undefined) {
    if (typeof opt.cues !== 'string') aveugle('usage : --cues <id>.cues.json');
    const p = resolve(opt.cues);
    const d = lireJson(p);
    const id = String(
      d.videoId ??
        basename(p)
          .replace(/\.cues\.json$/i, '')
          .replace(/\.json$/i, ''),
    );
    if (!/^[A-Za-z0-9_-]+$/.test(id)) aveugle(`identifiant de video illisible : ${id}`);
    produire(lireCues(p), basename(p), join(dirname(p), `${id}.minutes.md`), fenetre, plafond);
    return;
  }
  // --json sans valeur : args() peut lui avoir attribue le fichier qui le suit
  const fichier = pos[0] ?? (typeof opt.json === 'string' ? opt.json : undefined);
  if (!fichier)
    aveugle(
      'usage : node vtt-minutes.mjs <fichier.vtt> [--fenetre=45] [--plafond=90] [--json] | --cues <id>.cues.json',
    );
  const p = resolve(fichier);
  let cues;
  try {
    cues = lireCues(p);
  } catch (e) {
    aveugle(`entree illisible : ${basename(p)} (${e.code || e.message})`);
  }
  const base = p.replace(/\.vtt$/i, '');
  produire(cues, basename(p), `${base}.minutes.md`, fenetre, plafond);
  if (opt.json !== undefined) {
    ecrireJson(`${base}.cues.json`, {
      produitPar: produitPar('vtt-minutes.mjs', process.argv.slice(2), dirname(p)),
      origine: 'vtt',
      cues,
    });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  principal();
