// sous-titres.mjs : ecrit les sous-titres d'une video servie, tires des paroles minutees du depot prive du cours.
// Aucune dependance npm, aucun reseau, aucun modele. La coupe et ses bornes vivent dans lib/sous-titres.mjs.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  args,
  aveugle,
  CODES,
  ecrireJson,
  ecrireRun,
  gererContrat,
  lireJson,
  produitPar,
  sha256Fichier,
} from './lib/commun.mjs';
import {
  defauts,
  minuter,
  passagesDeMembres,
  propre,
  refusMembres,
  sousTitres,
} from './lib/sous-titres.mjs';
import { chargerPrenoms, detecterFuitesTexte } from './normaliser.mjs';
import { PARCOURS } from '../../apps/web/src/lib/pedagogie/parcours.ts';

export const CONTRAT = `
sous-titres.mjs --racine <contenu@> --prenoms <prenoms.json> [--asr <dossier des asr.json>] [--id <video>] [--a-sec]
  lit corpus/norm/<id>.cues.json, corpus/sous-titres-corrections.json, exemptions/hors-cours.json et parcours.ts ;
  ecrit sous-titres/<id>.json {videoId, produitPar, retires[{debutMs, finMs}], lignes[{debutMs, finMs, texte}]}
  un replay a en plus membres[{debutMs, finMs, dit}] : les passages ou un membre parle, ou dont Eliott lit le message,
  lus dans corpus/sous-titres-membres.json {videos[{videoId, sha256Cues, passages[{debutMs, finMs, dit, raison}]}]}. Leurs mots
  ne sont jamais ecrits : une phrase les dit (question, parole), ou rien (doute). Un replay absent de ce fichier est
  refuse (membres-non-bornes), comme des passages juges sur d'autres paroles (membres-a-rejuger)
  et sous-titres/<id>.run.json, pour chaque video servie (ou celle de --id) ; --a-sec n'ecrit rien
  --asr : le transcript brut de l'abri, dont seuls les TEMPS des mots sont lus (jamais son texte, qui n'est pas masque) ;
  sans lui, les mots d'une replique se partagent son temps
  une correction {videoId, cue, de, vers, raison} s'applique une fois, a la replique qu'elle nomme ; introuvable = refus
  refus, rien n'est ecrit : un nom de la liste, un courriel, un telephone, un lien, ou une borne de lib/sous-titres.mjs
  VIDEO <id> lignes=<n> minutes=<n> corrections=<n> courts=<n> membres=<n> doutes=<n> ; REFUS <id> <motif> ; VIDEOS <n> sur <m> MINUTES <n>
codes : 0 conforme ; 1 refus ; 2 FAIL-AVEUGLE
`;

/** Les videos servies aux membres (jamais une video archivee), dans l'ordre du parcours. */
export const videosServies = () =>
  PARCOURS.flatMap((m) =>
    m.videos.filter((v) => v.role !== 'archivee').map((v) => ({ ...v, module: m.id })),
  );

/** Les passages d'une video sortis du cours (exemptions/hors-cours.json), les seuls bornes. */
export const passagesRetires = (horsCours, id) =>
  (horsCours?.horsCours ?? [])
    .filter((h) => h.videoId === id)
    .map(({ debutMs, finMs }) => ({ debutMs, finMs }));

/** Les corrections d'une video posees sur ses repliques ; leve sur une correction qui ne trouve pas son mot. */
export function corriger(cues, corrections) {
  const out = cues.map((c) => ({ ...c, texte: propre(c.texte) }));
  for (const k of corrections) {
    const c = out.find((x) => x.i === k.cue);
    const de = propre(k.de);
    if (!c || c.texte.split(de).length !== 2)
      throw new Error(`correction-introuvable cue=${k.cue}`);
    c.texte = c.texte.split(de).join(propre(k.vers));
  }
  return out;
}

/** Le document d'une video, ou les motifs de son refus. */
export function document({
  id,
  cues,
  corrections = [],
  minutes = [],
  sautes = [],
  replay = false,
  membres = null,
  dureeMs,
  P,
}) {
  const repliques = corriger(cues, corrections);
  const mots = repliques.flatMap((c) =>
    minuter(
      c,
      minutes.filter((m) => m.debutMs >= c.debutMs && m.debutMs < c.finMs),
    ),
  );
  const passages = (membres ?? []).map(({ debutMs, finMs, dit }) => ({ debutMs, finMs, dit }));
  const lignes = sousTitres(mots, sautes, passages);
  const doc = { videoId: id, retires: sautes, ...(replay ? { membres: passages } : {}), lignes };
  const refus = defauts(doc, sautes, dureeMs);
  const parle = refusMembres(doc, replay, membres);
  if (parle) refus.push(parle);
  // Le texte entier d'un seul tenant : un nom coupe entre deux lignes ou deux sous-titres se voit aussi.
  const fuites = detecterFuitesTexte(lignes.map((l) => l.texte.replace(/\n/g, ' ')).join(' '), P);
  if (fuites.length) refus.push(`fuite:${[...new Set(fuites)].join(',')}`);
  return { doc, refus };
}

function principal() {
  gererContrat(CONTRAT);
  const { opt } = args();
  if (typeof opt.racine !== 'string' || typeof opt.prenoms !== 'string')
    aveugle('--racine et --prenoms sont exiges');
  const racine = resolve(opt.racine);
  const P = chargerPrenoms(lireJson(opt.prenoms));
  if (!P) aveugle('liste de prenoms illisible ou vide');
  const lire = (rel, defaut) =>
    existsSync(join(racine, rel)) ? lireJson(join(racine, rel)) : defaut;
  const horsCours = lire('exemptions/hors-cours.json', null);
  if (!horsCours) aveugle('exemptions/hors-cours.json absent');
  const corrections = lire('corpus/sous-titres-corrections.json', { corrections: [] }).corrections;
  const fichierMembres = lire('corpus/sous-titres-membres.json', null);
  const servies = videosServies();
  const voulues = opt.id ? servies.filter((v) => v.vimeoId === String(opt.id)) : servies;
  if (!voulues.length) aveugle('aucune video servie de ce nom');
  let rouges = 0;
  let faites = 0;
  let minutesFaites = 0;
  for (const v of voulues) {
    const id = v.vimeoId;
    const f = join(racine, 'corpus', 'norm', `${id}.cues.json`);
    if (!existsSync(f)) {
      process.stdout.write(`REFUS ${id} paroles-absentes\n`);
      rouges++;
      continue;
    }
    const replay = v.role === 'satellite';
    const membres = passagesDeMembres(fichierMembres, id);
    if (
      membres &&
      fichierMembres.videos.find((x) => x.videoId === id).sha256Cues !== sha256Fichier(f)
    ) {
      process.stdout.write(`REFUS ${id} membres-a-rejuger\n`);
      rouges++;
      continue;
    }
    const brut = typeof opt.asr === 'string' ? join(resolve(opt.asr), `${id}.asr.json`) : null;
    const siennes = corrections.filter((c) => c.videoId === id);
    const { doc, refus } = document({
      id,
      cues: lireJson(f).cues,
      corrections: siennes,
      minutes: brut && existsSync(brut) ? lireJson(brut).mots : [],
      sautes: passagesRetires(horsCours, id),
      replay,
      membres,
      dureeMs: v.dureeSec * 1000,
      P,
    });
    if (refus.length) {
      process.stdout.write(`REFUS ${id} ${refus.slice(0, 8).join(' ')}\n`);
      rouges++;
      continue;
    }
    faites++;
    minutesFaites += v.dureeSec / 60;
    const courts = doc.lignes.filter((l) => l.finMs - l.debutMs < 1000).length;
    process.stdout.write(
      `VIDEO ${id} lignes=${doc.lignes.length} minutes=${Math.round(v.dureeSec / 60)} corrections=${siennes.length} courts=${courts} ` +
        `membres=${(membres ?? []).length} doutes=${(membres ?? []).filter((m) => m.dit === 'doute').length}\n`,
    );
    if (opt['a-sec']) continue;
    const cible = join(racine, 'sous-titres', `${id}.json`);
    ecrireJson(cible, { ...doc, produitPar: produitPar('sous-titres.mjs', undefined, racine) });
    ecrireRun(join(racine, 'sous-titres'), id, {
      sha256Cues: sha256Fichier(f),
      sha256Asr: brut && existsSync(brut) ? sha256Fichier(brut) : null,
      sha256Sortie: sha256Fichier(cible),
    });
  }
  process.stdout.write(
    `VIDEOS ${faites} sur ${voulues.length} MINUTES ${Math.round(minutesFaites)}\n`,
  );
  process.exit(rouges ? CODES.ROUGE : CODES.OK);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
