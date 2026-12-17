// capturer.mjs : captures de graphique (webp + avif) sans la bulle de la webcam, et plaques de couverture.
// contrat : REGLES §14, section Generateurs
// Aucune dependance npm, aucun reseau : ffmpeg du PATH, en-tetes webp/avif/png lus par ce fichier.
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  args,
  aveugle,
  gererContrat,
  temoin,
  lireJson,
  ecrireJson,
  ecrireRun,
  produitPar,
  sha256Fichier,
  failliFaux,
} from './lib/commun.mjs';

// Formes qui donnent un ordre de trading : un texte alternatif decrit, il ne dit jamais quoi faire (REGLES §8 ter).
// Liste FERMEE (WP2b, M5-04 et M1-17), comparee en mots entiers sur le texte en NFC, en minuscules, apostrophes
// typographiques ramenees a l'apostrophe droite et espaces reduits. « achete » sans accent est refuse (forme ambigue :
// on refuse du cote sur) ; « achetee » (participe, accent aigu), « acheteurs », « entre deux zones » ne le sont pas.
export const ORDRES_ALT = [
  'achete',
  'achète',
  'achetez',
  'achetons',
  'acheter',
  'vends',
  'vendez',
  'vendons',
  'vendre',
  'entrez',
  'entrer a',
  'entrer à',
  'entrer au',
  'entrer en',
  'entre en position',
  'entrons en position',
  "entre a l'achat",
  "entre à l'achat",
  'entre a la vente',
  'entre à la vente',
  'prends le trade',
  'prenez le trade',
  'prendre le trade',
  'prends ce trade',
  'prenez ce trade',
  'prends position',
  'prenez position',
  'prendre position',
  'place un ordre',
  'placez un ordre',
  'placer un ordre',
  "place l'ordre",
  "placez l'ordre",
  'passe un ordre',
  'passez un ordre',
  'passer un ordre',
  "passe l'ordre",
  "passez l'ordre",
  'sors du trade',
  'sortez du trade',
  'coupe ta position',
  'coupez votre position',
  'go long',
  'go short',
];

const CONTRAT = `
capturer.mjs (contrat : REGLES §14, section Generateurs ; prompt 02, U2 et U9)
  --extraire <mp4> --id <id> --instants <ms,ms,...> --zones <x,y,w,h[;x,y,w,h...]|aucune> [--cadre <x,y,w,h>] --racine <contenu@>
      [--octets <n>] [--hauteur-maximale <px>]   (--bulle <x,y,w,h|aucune> reste admis : une seule zone)
      zones = toutes les zones PRIVEES de l'ecran, en pixels de la rendition : bulle webcam et son etiquette, panneau de
      visioconference (prenoms, visages), onglets et favoris du navigateur, barre des taches (mesure du 2026-09-25 : le
      nom de famille sous la webcam, des prenoms de membres et des titres d'onglets prives vivent hors de la bulle).
      refus si la taille du mp4 differe de rendu.octets du manifeste (taille mesuree en U3 ; --octets la remplace ; absente = refus),
      refus si une zone deborde de l'image (relevee sur une autre rendition) ; image a l'instant ; recadrage = --cadre (la zone
      utile, graphique ou tableau blanc : refus s'il sort de l'image, coupe une zone ou fait moins de 480x270), sans --cadre
      et avec une zone au plus = plus grand rectangle hors de la zone (>= 60 % de l'aire, sinon refus), deux zones ou plus
      sans --cadre = refus ; largeur <= 1600, webp puis avif <= 200000 octets (qualite descendue par pas) ;
      captures/<id>/<id>_<s>.webp|.avif, entree captures/captures.json actualisee SANS relueLe.
      stdout : CAPTURE <id> <ms> webp=<o> q=<q> avif=<o> crf=<c> <w>x<h>
  --extraire <mp4> --id <id> --lot <tsv> --racine <contenu@> [--octets <n>] [--hauteur-maximale <px>]
      une ligne par capture, trois colonnes tabulees : instantMs, zones (x,y,w,h[;x,y,w,h...] ou aucune), cadre (x,y,w,h
      ou -) ; lignes vides et # ignorees ; exclut --instants, --zones, --bulle et --cadre ; memes refus, ligne par ligne
      (une ligne de mauvaise arite ou de mauvaise forme = refus avant toute extraction). Un appel par video, pas par image.
  --relire --capture <id>_<s> --alt <texte> --racine <contenu@> [--masquees <a;b>] [--paire p] [--unite u] [--date AAAA-MM-JJ] [--claim <id>]
      a jouer APRES avoir regarde l'image : ecrit relueLe (date de Paris), alt (8 mots au moins, aucun verbe d'ordre de
      marche, sinon refus), zonesMasquees, releve, claimId. stdout : RELUE <id>
  --relire --lot <tsv> --racine <contenu@>
      une ligne par capture REGARDEE, sept colonnes tabulees : capture, alt, masquees (a;b), paire, unite, date, claim
      (- = vide) ; le lot entier est juge avant la moindre ecriture (une ligne refusee = aucune ecrite, code 2) ; une
      capture nommee deux fois = refus. stdout : RELUE <id> par ligne, puis RELUES n.
  --verifier-recadrage <captures.json> [--id <id>] [--preuve-pixels] :
      CAPTURES n / NON-RECADREES n / NON-RELUES n / TROP-LOURDES n / ALT-INVALIDES n (poids reels sur disque ; chemins
      resolus contre le dossier parent de captures/ ; NON-RECADREES compte tout recadrage qui coupe une zone privee declaree
      ET tout fichier dont la signature ne suit pas l'extension : .webp = RIFF....WEBP, .avif = boite ftyp de marque avif ou
      avis ; NON-RELUES compte relueLe qui n'est pas une date civile AAAA-MM-JJ valide et non future (Paris) OU alt invalide ;
      ALT-INVALIDES compte les alt de moins de 8 mots (un mot porte au moins une lettre ou un chiffre) OU directifs : une
      forme de la liste fermee, en mots entiers, sur le texte en NFC et en minuscules, apostrophes droites :
      ${ORDRES_ALT.join(', ')}. Un alt invalide compte dans ALT-INVALIDES ET dans NON-RELUES ; la porte attend 0.)
      Liste vide = FAIL-AVEUGLE, jamais CAPTURES 0 en code 0.
      --id <id> : ne compte que les entrees <id>_<s> ; aucune entree pour cet identifiant = FAIL-AVEUGLE.
      --preuve-pixels : relit corpus/MANIFESTE.json de la racine (cle abri, ids.<id>.rendu.fichier relatif a abri), re-extrait
      l'image source a instantMs, applique le recadrage et la mise a l'echelle declares et compare a chaque fichier decode
      (ffmpeg ssim, en gris, apres reduction 1/4 par aire, MINIMUM sur une grille de 16x16 tuiles, tuiles de 100x63 px sur
      1600x1016 : une etiquette de 200x30 laissee visible y tombe sous le seuil) ; sous SEUIL_SSIM = NON-RECADREE
      contenu-different ; manifeste, abri, rendu ou image absents = FAIL-AVEUGLE, sans dossier temporaire laisse ; ajoute la
      ligne PIXELS-COMPARES n (fichiers compares). Details sur stderr : NON-RECADREE, ALT, RELUE-LE, TROP-LOURDE,
      SSIM <id> <f> <v>.
  --temoin-bulle <dossier> : image lavfi 1280x720, disque clair en haut a droite ; ECRIT <dossier>/captures/captures.json
      (chemins absolus ; refus s'il existe deja) et l'imprime ; --verifier-recadrage <dossier>/captures/captures.json, ou
      une copie de la sortie standard, rend alors NON-RECADREES 1.
  --verifier-plaques <dossier plaques> : PLAQUES n / TROP-LOURDES n / SANS-PROVENANCE n / SANS-CHOIX n / ORIGINAL-NON-CHOISI n /
      SANS-LICENCE n
      SANS-PROVENANCE = entree absente, ou outil, modele, prompt, date ou sha256Original vide, ou jobId qui n'est pas un
      UUID 8-4-4-4-12 (decision F6) ;
      choix lu dans <dossier plaques>/choix.json = {date, reponse (verbatim d'Eliott), choix: [{slug, proposition,
      sha256Original}]} (mal forme = FAIL-AVEUGLE) ; SANS-CHOIX = choixEliott.reponse absente ou differente du verbatim ;
      ORIGINAL-NON-CHOISI = proposition ou sha256Original different du choix de son slug, ou choix.json absent ;
      SANS-LICENCE = licence absente ou incomplete : fournisseur ou plan vide, conditions qui ne sont pas une adresse
      https://, luLe qui n'est pas une date civile valide et non future (M10-11 : droit d'usage des couvertures).
  --plaque --original <png> --slug <slug> --choix <choix.json> --licence <licence.json> --racine <contenu@>
      --job <uuid> [--etalonnage <filtre ffmpeg>] [--outil o] [--modele m] [--prompt p] [--date AAAA-MM-JJ]
      --job : UUID (8-4-4-4-12 hexadecimaux) exige ; absent ou hors forme = FAIL-AVEUGLE avant tout encodage (decision F6 :
      un texte de refus copie a la place de l'identifiant serait parti en jobId).
      refus si le slug manque dans choix.json ou si le sha256 de l'original differe de son sha256Original ; date, reponse et
      proposition recopiees de choix.json (--choix-reponse, --choix-date, --proposition : refuses, plus de chaine libre).
      licence.json = {fournisseur, plan (a la date de generation), conditions (adresse https des conditions d'usage lues),
      luLe (date civile de lecture)} : absent ou incomplet = refus avant tout encodage ; recopie dans licence.
      1920x1080 couverture, webp + avif <= 200000 octets, XMP DigitalSourceType=trainedAlgorithmicMedia ecrit dans le webp.
  --temoin : ROUGE et code 1 si le recadrage fautif est vu ; --contrat : ce texte.
Codes : 0 fait ; 1 temoin rouge ; 2 FAIL-AVEUGLE (entree absente, illisible, refus de production).`;

export const POIDS_MAX = 200000;
export const LARGEUR_MAX = 1600;
export const AIRE_MIN = 0.6;
export const TOLERANCE_PX = 2;
// Preuve sur les pixels : SSIM en gris apres reduction 1/4 par aire, MINIMUM sur une grille de 16x16 tuiles.
// Mesure (ffmpeg 8.1.2, cas fabriques par lavfi) : le SSIM GLOBAL ne separe pas, un disque clair (la
// bulle) sur fond plat rend 0,982 alors qu'une capture saine de mire bruitee en webp q50 rend 0,794. Le minimum par
// tuile separe. Grille 8x8 d'abord (tuiles de 200x127 px sur 1600x1016) : sains 0,937 a 0,969, bulle visible 0,399,
// bulle dans un recadrage 640x480 0,251, recadrage decale de 220 et de 20 px 0,142 et -0,294 ; mais une etiquette
// privee de 200x30 (nom sous la webcam) laissee visible a cheval sur une frontiere de tuile PASSAIT.
// Balayage : etiquette fictive (boite sombre, huit traits clairs) a 61 hauteurs (pas de 3 px), webp q20, sur deux
// fonds (mire bruitee ; fond sombre plat facon graphique) ; menteurs = le PLUS HAUT des 61 minima, sains = le minimum :
//   grille (reduction 1/4)       8x8    10x10  12x12  14x14  16x16  20x20
//   menteur etiquette, mire     0,847  0,755  0,716  0,638  0,489  0,479
//   menteur etiquette, plat     0,933  0,796  0,798  0,684  0,691  0,502
//   sain webp q20, mire         0,936  0,931  0,934  0,929  0,927  0,914
//   sain avif crf 28, mire      0,968  0,965  0,967  0,967  0,962  0,961
//   sain avif crf 46, mire      0,914  0,903  0,915  0,910  0,900  0,880
//   sain webp q20, plat         0,973  0,979  0,973  0,973  0,971  0,972
// 16x16 retenue : menteurs au plus 0,691, sains au moins 0,900 ; le seuil 0,8 garde environ 0,1 de chaque cote (20x20
// voit mieux l'etiquette mais rapproche les sains du seuil). A 16x16, decalage de 20 px : -0,392. Limites : un avif crf 63
// de la mire (2281 octets, que l'extracteur ne produit pas pour cette image : il s'arrete au crf 28) rend 0,622 (0,738
// deja a 8x8) ; une dimension sous 512 px est ramenee a 128 px (tuiles de 8 px, une fenetre ssim par tuile), non mesure.
export const SEUIL_SSIM = 0.8;
export const GRILLE_SSIM = 16;
export const REDUCTION_SSIM = 4;
export const SLUGS = [
  'independance-education',
  'parametres-tradingview',
  'prop-firms',
  'comprehension-de-marche',
  'analyse-technique-et-gestion',
  'gestion-du-risque',
  'sites-importants',
];
const QUALITES_WEBP = [90, 80, 70, 60, 50, 40, 30, 20];
const CRF_AVIF = [28, 34, 40, 46, 52, 58, 63];
const DSTYPE = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';

// ---------- geometrie ----------
export function intersecte(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
const pair = (n) => Math.max(0, n - (n % 2));

/** Plus grand rectangle (bande gauche, droite, haut, bas) sans intersection avec la bulle ; null si < 60 % de l'aire. */
export function plusGrandRectangle(W, H, bulle) {
  if (!bulle) return { x: 0, y: 0, w: pair(W), h: pair(H) };
  const x0 = Math.max(0, bulle.x);
  const y0 = Math.max(0, bulle.y);
  const x1 = Math.min(W, bulle.x + bulle.w);
  const y1 = Math.min(H, bulle.y + bulle.h);
  if (x1 <= x0 || y1 <= y0) return { x: 0, y: 0, w: pair(W), h: pair(H) };
  const candidats = [
    { x: 0, y: 0, w: x0, h: H },
    { x: x1, y: 0, w: W - x1, h: H },
    { x: 0, y: 0, w: W, h: y0 },
    { x: 0, y: y1, w: W, h: H - y1 },
  ].map((r) => ({ ...r, w: pair(r.w), h: pair(r.h) }));
  candidats.sort((a, b) => b.w * b.h - a.w * a.h);
  const m = candidats[0];
  return m.w * m.h >= AIRE_MIN * W * H ? m : null;
}

/** Une bulle qui deborde de l'image a ete relevee sur une autre rendition : on refuse, on ne l'ignore pas. */
export const bulleDansImage = (W, H, b) =>
  !b || (b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H);

/** Dimensions attendues du fichier : le recadrage mis a l'echelle a 1600 de large au plus (hauteur paire, yuv420p). */
export function dimensionsAttendues(r) {
  if (r.w <= LARGEUR_MAX) return { w: r.w, h: r.h };
  return { w: LARGEUR_MAX, h: pair(Math.round((r.h * LARGEUR_MAX) / r.w)) };
}

// ---------- en-tetes ----------
/** Largeur et hauteur lues dans l'en-tete d'un webp, d'un avif ou d'un png ; null si le format n'est pas reconnu. */
export function dimensionsImage(buf) {
  if (
    buf.length > 30 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const cc = buf.toString('ascii', 12, 16);
    if (cc === 'VP8X') return { w: buf.readUIntLE(24, 3) + 1, h: buf.readUIntLE(27, 3) + 1 };
    if (cc === 'VP8L') {
      const b = buf.readUInt32LE(21);
      return { w: (b & 0x3fff) + 1, h: ((b >>> 14) & 0x3fff) + 1 };
    }
    if (cc === 'VP8 ')
      return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    return null;
  }
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47)
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.length > 16 && buf.toString('ascii', 4, 8) === 'ftyp') {
    const k = buf.indexOf('ispe');
    if (k > 0 && k + 16 <= buf.length)
      return { w: buf.readUInt32BE(k + 8), h: buf.readUInt32BE(k + 12) };
  }
  return null;
}

/** Ajoute (ou remplace) un chunk XMP dans un webp, en passant au conteneur VP8X si besoin. Ecrivain maison. */
export function webpAvecXmp(buf, xmp) {
  const chunks = [];
  for (let o = 12; o + 8 <= buf.length; ) {
    const cc = buf.toString('ascii', o, o + 4);
    const n = buf.readUInt32LE(o + 4);
    chunks.push({ cc, data: buf.subarray(o + 8, o + 8 + n) });
    o += 8 + n + (n % 2);
  }
  const dim = dimensionsImage(buf);
  let vp8x = chunks.find((c) => c.cc === 'VP8X');
  if (!vp8x) {
    const d = Buffer.alloc(10);
    const l = chunks.find((c) => c.cc === 'VP8L');
    if (l && (l.data.readUInt32LE(1) >>> 28) & 1) d[0] |= 0x10;
    d.writeUIntLE(dim.w - 1, 4, 3);
    d.writeUIntLE(dim.h - 1, 7, 3);
    vp8x = { cc: 'VP8X', data: d };
    chunks.unshift(vp8x);
  } else vp8x.data = Buffer.from(vp8x.data);
  vp8x.data[0] |= 0x04;
  const garde = chunks.filter((c) => c.cc !== 'XMP ');
  garde.push({ cc: 'XMP ', data: Buffer.from(xmp, 'utf8') });
  const parts = garde.map((c) => {
    const t = Buffer.alloc(8);
    t.write(c.cc, 0, 'ascii');
    t.writeUInt32LE(c.data.length, 4);
    return Buffer.concat([t, c.data, Buffer.alloc(c.data.length % 2)]);
  });
  const corps = Buffer.concat(parts);
  const tete = Buffer.alloc(12);
  tete.write('RIFF', 0, 'ascii');
  tete.writeUInt32LE(corps.length + 4, 4);
  tete.write('WEBP', 8, 'ascii');
  return Buffer.concat([tete, corps]);
}
export const webpPorteXmp = (buf) => {
  const k = buf.indexOf('XMP ', 12);
  return k > 0 && buf.indexOf('trainedAlgorithmicMedia', k) > k;
};
const XMP = `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="${DSTYPE}"/></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

// ---------- ffmpeg ----------
function ffmpeg(argv) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...argv], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (r.error || r.status !== 0)
    throw new Error(
      `ffmpeg ${r.error ? r.error.message : (r.stderr || '').trim().split('\n').pop()}`,
    );
}

/** webp puis avif sous le plafond, qualite descendue par pas ; poids mesures sur le fichier produit. */
export function encoder(png, sortieSansExt, tmp) {
  let webp = null;
  for (const q of QUALITES_WEBP) {
    const f = join(tmp, `q${q}.webp`);
    // compression_level 4 et non 6 : mesure sur une image bruitee 1920x1080, 6 s contre 76 s par passe
    // pour un poids a 0,3 % pres ; huit passes a 76 s depassaient dix minutes.
    ffmpeg([
      '-i',
      png,
      '-c:v',
      'libwebp',
      '-quality',
      String(q),
      '-compression_level',
      '4',
      '-frames:v',
      '1',
      f,
    ]);
    const o = statSync(f).size;
    if (o <= POIDS_MAX) {
      webp = { f, q, octets: o };
      break;
    }
  }
  if (!webp)
    return { refus: `webp au-dessus de ${POIDS_MAX} octets a la qualite ${QUALITES_WEBP.at(-1)}` };
  let avif = null;
  for (const crf of CRF_AVIF) {
    const f = join(tmp, `c${crf}.avif`);
    ffmpeg([
      '-i',
      png,
      '-c:v',
      'libaom-av1',
      '-still-picture',
      '1',
      '-crf',
      String(crf),
      '-cpu-used',
      '6',
      '-pix_fmt',
      'yuv420p',
      '-frames:v',
      '1',
      f,
    ]);
    const o = statSync(f).size;
    if (o <= POIDS_MAX) {
      avif = { f, crf, octets: o };
      break;
    }
  }
  if (!avif) return { refus: `avif au-dessus de ${POIDS_MAX} octets au crf ${CRF_AVIF.at(-1)}` };
  mkdirSync(dirname(sortieSansExt), { recursive: true });
  writeFileSync(`${sortieSansExt}.webp`, readFileSync(webp.f));
  writeFileSync(`${sortieSansExt}.avif`, readFileSync(avif.f));
  return { webp, avif };
}

const resoudre = (base, f) => (isAbsolute(f) ? f : join(base, f));

/** Signature selon l'extension : RIFF....WEBP pour .webp ; boite ftyp dont la marque (majeure ou compatible) est avif ou avis pour .avif. */
export function signatureConforme(buf, fichier) {
  const ext = String(fichier).toLowerCase().split('.').pop();
  if (ext === 'webp')
    return (
      buf.length >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    );
  if (ext !== 'avif' || buf.length < 16 || buf.toString('ascii', 4, 8) !== 'ftyp') return false;
  const fin = Math.min(buf.readUInt32BE(0), buf.length);
  for (let o = 8; o + 4 <= fin; o += 4) {
    if (o === 12) continue; // version mineure, pas une marque
    if (['avif', 'avis'].includes(buf.toString('ascii', o, o + 4))) return true;
  }
  return false;
}

/** Date du jour a Paris, AAAA-MM-JJ. */
export const aujourdhuiParis = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
/** Date civile AAAA-MM-JJ qui existe (2026-99-99 et 2026-02-30 refuses) et n'est pas future. */
export function dateCivile(s, aujourdhui = aujourdhuiParis()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? ''));
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (
    d.getUTCFullYear() !== Number(m[1]) ||
    d.getUTCMonth() !== Number(m[2]) - 1 ||
    d.getUTCDate() !== Number(m[3])
  )
    return false;
  return String(s) <= aujourdhui;
}

/** Identifiant de video d'une entree <id>_<s>. */
export const videoDe = (cid) => String(cid).replace(/_\d+$/, '');

/** Rendus a relire pour la preuve sur les pixels : abri du manifeste de la racine, puis rendu de chaque identifiant. */
function sourcesPixels(base, liste) {
  const fMan = join(base, 'corpus', 'MANIFESTE.json');
  if (!existsSync(fMan)) aveugle(`preuve pixels : manifeste absent, abri inconnu : ${fMan}`);
  const man = lireJson(fMan);
  if (!man || typeof man.abri !== 'string' || !man.abri)
    aveugle(`preuve pixels : cle abri absente de ${fMan}`);
  const abri = resoudre(base, man.abri);
  if (!existsSync(abri)) aveugle(`preuve pixels : abri absent : ${abri}`);
  const src = {};
  for (const e of liste) {
    if (!Number.isInteger(e.instantMs) || e.instantMs < 0)
      aveugle(`preuve pixels : instantMs absent : ${e.id}`);
    const v = videoDe(e.id);
    if (src[v]) continue;
    const rendu = (man.ids || {})[v]?.rendu;
    if (!rendu || typeof rendu.fichier !== 'string' || !rendu.fichier)
      aveugle(`preuve pixels : rendu absent du manifeste pour ${v}`);
    const p = resoudre(abri, rendu.fichier);
    if (!existsSync(p)) aveugle(`preuve pixels : rendu absent sous l'abri : ${p}`);
    src[v] = p;
  }
  return src;
}

/** Image de reference : la source a instantMs, recadree et mise a l'echelle comme --extraire l'aurait fait. */
function referencePixels(video, e, att, tmp) {
  const brut = join(tmp, `${e.id}.source.png`);
  const ref = join(tmp, `${e.id}.reference.png`);
  ffmpeg(['-ss', (e.instantMs / 1000).toFixed(3), '-i', video, '-frames:v', '1', brut]);
  if (!existsSync(brut)) throw new Error(`aucune image a ${e.instantMs} ms : ${video}`);
  const r = e.recadrage;
  const vf =
    `crop=${r.w}:${r.h}:${r.x}:${r.y}` +
    (r.w > LARGEUR_MAX ? `,scale=${att.w}:${att.h}:flags=lanczos` : '');
  ffmpeg(['-i', brut, '-vf', vf, '-frames:v', '1', ref]);
  return ref;
}

/** SSIM minimal par tuile (filtre ssim de ffmpeg) entre une capture decodee, ramenee a w x h, et la reference w x h. */
export function ssimMinimal(capture, reference, w, h) {
  const g = GRILLE_SSIM;
  const tw = Math.max(g * 8, Math.floor(w / (REDUCTION_SSIM * g)) * g);
  const th = Math.max(g * 8, Math.floor(h / (REDUCTION_SSIM * g)) * g);
  // settb puis setpts=N : les tuiles des deux entrees portent les memes instants ; sans eux, ssim appariait des tuiles
  // decalees (mesure : un avif sain rendait 0,17 au lieu de 0,97).
  const bras = (i, pre) =>
    `[${i}:v]${pre}format=gray,scale=${tw}:${th}:flags=area,untile=${g}x${g},settb=1/1000,setpts=N[${i ? 'b' : 'a'}]`;
  const r = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-nostats',
      '-i',
      capture,
      '-i',
      reference,
      '-lavfi',
      `${bras(0, `scale=${w}:${h},`)};${bras(1, '')};[a][b]ssim=stats_file=-`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  );
  const v = [...String(r.stdout || '').matchAll(/All:(-?[0-9.]+)/g)].map((m) => Number(m[1]));
  if (r.error || r.status !== 0 || v.length !== g * g)
    throw new Error(`ssim illisible (${v.length} tuiles sur ${g * g}) : ${capture}`);
  return Math.min(...v);
}
/** Un rectangle x,y,w,h en entiers positifs, largeur et hauteur non nulles ; null si la forme est fausse. */
export function parseRect(txt) {
  const v = String(txt).split(',').map(Number);
  if (v.length !== 4 || v.some((n) => !Number.isInteger(n) || n < 0) || v[2] === 0 || v[3] === 0)
    return null;
  return { x: v[0], y: v[1], w: v[2], h: v[3] };
}
/** Zones privees : --zones a;b;c ou, pour compatibilite, --bulle (une seule) ; « aucune » = liste vide. */
export function parseZones(opt) {
  const txt = typeof opt.zones === 'string' ? opt.zones : opt.bulle;
  if (!txt || txt === true) aveugle('--zones manquant (x,y,w,h[;x,y,w,h...] ou aucune)');
  if (txt === 'aucune') return [];
  const zones = String(txt).split(';').filter(Boolean).map(parseRect);
  if (!zones.length || zones.some((z) => !z)) aveugle(`--zones invalide : ${txt}`);
  return zones;
}
/**
 * Lot tabule : une ligne par capture, `colonnes` champs exactement ; lignes vides et `#` ignorees, retour chariot retire.
 * Une ligne d'une autre arite est refusee avec son numero : une colonne avalee decalerait tout le reste en silence.
 */
export function lireLot(fichier, colonnes) {
  if (!existsSync(fichier)) aveugle(`--lot absent : ${fichier}`);
  const lignes = [];
  readFileSync(fichier, 'utf8')
    .split('\n')
    .forEach((brute, k) => {
      const l = brute.replace(/\r$/, '');
      if (!l.trim() || l.startsWith('#')) return;
      const champs = l.split('\t');
      if (champs.length !== colonnes)
        aveugle(`--lot ligne ${k + 1} : ${champs.length} colonne(s), ${colonnes} attendues`);
      lignes.push({ n: k + 1, champs: champs.map((c) => c.trim()) });
    });
  if (!lignes.length) aveugle(`--lot vide : ${fichier}`);
  return lignes;
}
export const CADRE_MIN = { w: 480, h: 270 };
/**
 * Recadrage d'une image W x H : le cadre declare s'il est donne (dans l'image, hors de toute zone, 480x270 au moins),
 * sinon le plus grand rectangle hors de l'unique zone ; { rec } ou { refus }.
 */
export function choisirRecadrage(W, H, zones, cadre) {
  const hors = zones.find((z) => !bulleDansImage(W, H, z));
  if (hors)
    return { refus: `zone ${hors.x},${hors.y},${hors.w},${hors.h} hors de l'image ${W}x${H}` };
  if (cadre) {
    const c = { x: cadre.x, y: cadre.y, w: pair(cadre.w), h: pair(cadre.h) };
    if (c.x + c.w > W || c.y + c.h > H) return { refus: `cadre hors de l'image ${W}x${H}` };
    if (c.w < CADRE_MIN.w || c.h < CADRE_MIN.h)
      return { refus: `cadre ${c.w}x${c.h} sous ${CADRE_MIN.w}x${CADRE_MIN.h}` };
    const coupee = zones.find((z) => intersecte(c, z));
    if (coupee)
      return {
        refus: `cadre qui coupe la zone privee ${coupee.x},${coupee.y},${coupee.w},${coupee.h}`,
      };
    return { rec: c };
  }
  if (zones.length > 1) return { refus: `${zones.length} zones privees sans --cadre` };
  const rec = plusGrandRectangle(W, H, zones[0] || null);
  return rec ? { rec } : { refus: "recadrage hors zone inferieur a 60 % de l'aire" };
}
/** Formes d'ORDRES_ALT en mots entiers (bornes Unicode : \b ne voit pas une lettre accentuee). */
const echapperRe = (f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RE_ORDRES = new RegExp(
  '(?<![\\p{L}\\p{N}])(?:' + ORDRES_ALT.map(echapperRe).join('|') + ')(?![\\p{L}\\p{N}])',
  'u',
);
/** Texte compare a la liste : NFC (un accent decompose se recompose), minuscules, apostrophes droites, espaces reduits. */
export const normaliserAlt = (alt) =>
  String(alt || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/\s+/g, ' ');
/** Un mot porte au moins une lettre ou un chiffre : huit signes de ponctuation ne font pas huit mots. */
export const motsAlt = (alt) =>
  String(alt || '')
    .split(/\s+/)
    .filter((m) => /[\p{L}\p{N}]/u.test(m)).length;
/** Alt de huit mots au moins et non directif (REGLES §8 ter) ; null si valable, sinon le defaut. */
export function altValide(alt) {
  const mots = motsAlt(alt);
  if (mots < 8) return `alt de ${mots} mots, 8 au moins`;
  if (RE_ORDRES.test(normaliserAlt(alt))) return 'alt directif';
  return null;
}

// ---------- --extraire ----------
function extraire(opt) {
  const mp4 = opt.extraire;
  const id = String(opt.id || '');
  const racine = opt.racine;
  if (!existsSync(mp4)) aveugle(`video absente : ${mp4}`);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) aveugle(`--id invalide : ${id}`);
  if (!racine || racine === true || !existsSync(racine)) aveugle(`--racine absente : ${racine}`);
  // Une capture = un instant, ses zones privees et son cadre. --lot les donne ligne par ligne (un appel par video : la
  // borne de commandes de la phase ne tiendrait pas a un appel par image) ; sinon les drapeaux valent pour tous les instants.
  let items;
  if (typeof opt.lot === 'string') {
    for (const k of ['instants', 'zones', 'bulle', 'cadre'])
      if (opt[k] !== undefined) aveugle(`--lot exclut --${k}`);
    items = lireLot(opt.lot, 3).map(({ n, champs: [ms, z, c] }) => {
      if (!/^[0-9]+$/.test(ms)) aveugle(`--lot ligne ${n} : instant invalide ${ms}`);
      const cadre = c === '-' ? null : parseRect(c);
      if (c !== '-' && !cadre) aveugle(`--lot ligne ${n} : cadre invalide ${c}`);
      return { ms: Number(ms), zones: parseZones({ zones: z }), cadre };
    });
  } else {
    const instants = String(opt.instants || '')
      .split(',')
      .filter(Boolean)
      .map(Number);
    if (!instants.length || instants.some((n) => !Number.isInteger(n) || n < 0))
      aveugle(`--instants invalides : ${opt.instants}`);
    const zones = parseZones(opt);
    let cadre = null;
    if (opt.cadre !== undefined) {
      cadre = parseRect(opt.cadre);
      if (!cadre) aveugle(`--cadre invalide : ${opt.cadre}`);
    }
    items = instants.map((ms) => ({ ms, zones, cadre }));
  }
  const secs = items.map((it) => Math.floor(it.ms / 1000));
  if (new Set(secs).size !== secs.length)
    aveugle('deux instants tombent dans la meme seconde (nom de fichier <id>_<s> en collision)');
  // REGLES §14 : refus si la taille du fichier differe de la taille annoncee (--octets, sinon rendu.octets du manifeste).
  const fMan = join(racine, 'corpus', 'MANIFESTE.json');
  const rendu = existsSync(fMan) ? (lireJson(fMan).ids || {})[id]?.rendu || null : null;
  const annonce =
    typeof opt.octets === 'string'
      ? Number(opt.octets)
      : rendu && Number.isInteger(rendu.octets)
        ? rendu.octets
        : null;
  if (!Number.isInteger(annonce))
    aveugle(`taille annoncee absente pour ${id} (--octets ou corpus/MANIFESTE.json rendu.octets)`);
  const reel = statSync(mp4).size;
  if (reel !== annonce) {
    failliFaux(racine, 'capturer.mjs', id, `taille ${reel} differente de l'annonce ${annonce}`);
    aveugle(`taille ${reel} differente de l'annonce ${annonce} : ${mp4}`);
  }
  const hMax = opt['hauteur-maximale']
    ? Number(opt['hauteur-maximale'])
    : rendu && Number.isInteger(rendu.hauteur)
      ? rendu.hauteur
      : null;
  const fCaptures = join(racine, 'captures', 'captures.json');
  const liste = existsSync(fCaptures) ? lireJson(fCaptures) : [];
  if (!Array.isArray(liste)) aveugle(`captures.json n'est pas un tableau : ${fCaptures}`);
  const tmp = mkdtempSync(join(tmpdir(), 'capturer-'));
  const refus = [];
  const faits = [];
  try {
    items.forEach(({ ms, zones, cadre }, k) => {
      const nom = `${id}_${secs[k]}`;
      const png = join(tmp, `${nom}.png`);
      const prep = join(tmp, `${nom}.prep.png`);
      let src;
      let rec;
      let att;
      // Extraction et recadrage dans le meme try ; un echec de ffmpeg est un refus de CET instant, jamais
      // une exception qui sort de la boucle et laisse les images deja encodees sans captures.json.
      try {
        ffmpeg(['-ss', (ms / 1000).toFixed(3), '-i', mp4, '-frames:v', '1', png]);
        if (!existsSync(png)) {
          refus.push(`${ms} aucune image a cet instant`);
          return;
        }
        src = dimensionsImage(readFileSync(png));
        const choix = choisirRecadrage(src.w, src.h, zones, cadre);
        if (choix.refus) {
          refus.push(`${ms} ${choix.refus}`);
          return;
        }
        rec = choix.rec;
        att = dimensionsAttendues(rec);
        const vf =
          `crop=${rec.w}:${rec.h}:${rec.x}:${rec.y}` +
          (rec.w > LARGEUR_MAX ? `,scale=${att.w}:${att.h}:flags=lanczos` : '');
        ffmpeg(['-i', png, '-vf', vf, '-frames:v', '1', prep]);
      } catch (e) {
        refus.push(`${ms} ${e.message}`);
        return;
      }
      const r = encoder(prep, join(racine, 'captures', id, nom), tmp);
      if (r.refus) {
        refus.push(`${ms} ${r.refus}`);
        return;
      }
      const ancien = liste.find((e) => e.id === nom) || {};
      const entree = {
        id: nom,
        fichier: `captures/${id}/${nom}.webp`,
        avif: `captures/${id}/${nom}.avif`,
        instantMs: ms,
        rendition: { hauteur: src.h, maximale: hMax ? src.h >= hMax : null },
        bulle: zones[0] ?? null,
        zonesPrivees: zones,
        cadreDeclare: !!cadre,
        recadrage: rec,
        largeurSource: src.w,
        hauteurSource: src.h,
        alt: ancien.alt ?? '',
        zonesMasquees: ancien.zonesMasquees ?? [],
        releve: ancien.releve ?? { paire: null, uniteDeTemps: null, date: null },
        claimId: ancien.claimId ?? null,
        octets: r.webp.octets,
      };
      const i = liste.findIndex((e) => e.id === nom);
      if (i >= 0) liste[i] = entree;
      else liste.push(entree);
      faits.push({
        nom,
        ms,
        webp: r.webp.octets,
        avif: r.avif.octets,
        q: r.webp.q,
        crf: r.avif.crf,
      });
      process.stdout.write(
        `CAPTURE ${id} ${ms} webp=${r.webp.octets} q=${r.webp.q} avif=${r.avif.octets} crf=${r.avif.crf} ${att.w}x${att.h}\n`,
      );
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  liste.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  ecrireJson(fCaptures, liste);
  ecrireRun(join(racine, 'captures'), id, {
    outil: 'capturer.mjs',
    produitPar: produitPar('capturer.mjs', process.argv.slice(2), racine),
    sourceOctets: statSync(mp4).size,
    faits,
    refus,
  });
  for (const m of refus) {
    failliFaux(racine, 'capturer.mjs', id, m);
    process.stderr.write(`REFUS ${id} ${m}\n`);
  }
  if (refus.length) aveugle(`${refus.length} instant(s) refuse(s) sur ${items.length}`);
}

// ---------- --verifier-recadrage ----------
/** La vraie fonction de controle : compte les captures fautives ; details sur stderr, jamais sur stdout. */
export function verifierRecadrage(fCaptures, { id = null, preuvePixels = false } = {}) {
  if (!existsSync(fCaptures)) aveugle(`captures.json absent : ${fCaptures}`);
  const toutes = lireJson(fCaptures);
  if (!Array.isArray(toutes)) aveugle(`captures.json n'est pas un tableau : ${fCaptures}`);
  // --id : seules les entrees <id>_<s> ; un filtre qui ne garde rien est une mesure impossible, jamais un vert sur vide.
  const liste = id ? toutes.filter((e) => videoDe(e.id) === id) : toutes;
  if (id && !liste.length) aveugle(`aucune entree ${id}_<s> dans ${fCaptures}`);
  // WP2b : une liste vide, filtree ou non, ne mesure rien ; CAPTURES 0 en code 0 serait un vert sur vide
  if (!liste.length) aveugle(`captures.json vide, rien a verifier : ${fCaptures}`);
  const base = dirname(dirname(resolve(fCaptures)));
  const n = {
    captures: liste.length,
    nonRecadrees: 0,
    nonRelues: 0,
    tropLourdes: 0,
    altInvalides: 0,
    pixels: 0,
    details: [],
  };
  for (const e of liste) {
    const r = e.recadrage;
    if (!r || ![r.x, r.y, r.w, r.h].every(Number.isFinite) || !e.fichier)
      aveugle(`entree sans recadrage ou sans fichier : ${e.id}`);
  }
  const sources = preuvePixels ? sourcesPixels(base, liste) : null;
  const tmp = preuvePixels ? mkdtempSync(join(tmpdir(), 'capturer-pixels-')) : null;
  try {
    // verifierEntree LEVE ses refus (throw), jamais aveugle() : process.exit sauterait ce finally et laisserait le
    // dossier temporaire (WP2b) ; main() rattrape et rend FAIL-AVEUGLE, code 2.
    for (const e of liste) verifierEntree(e, base, n, sources, tmp);
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
  return n;
}

function verifierEntree(e, base, n, sources, tmp) {
  {
    const r = e.recadrage;
    const fichiers = [e.fichier, e.avif].filter(Boolean).map((f) => resoudre(base, f));
    const att = dimensionsAttendues(r);
    let faute = null;
    const zones = [
      ...(Array.isArray(e.zonesPrivees) ? e.zonesPrivees : []),
      ...(e.bulle ? [e.bulle] : []),
    ];
    if (zones.some((z) => intersecte(r, z))) faute = 'coupe-une-zone-privee';
    else if (
      Number.isFinite(e.largeurSource) &&
      zones.some((z) => !bulleDansImage(e.largeurSource, e.hauteurSource, z))
    )
      faute = 'zone-hors-source';
    else if (
      Number.isFinite(e.largeurSource) &&
      (r.x < 0 || r.y < 0 || r.x + r.w > e.largeurSource || r.y + r.h > e.hauteurSource)
    )
      faute = 'hors-source';
    for (const f of fichiers) {
      if (!existsSync(f)) throw new Error(`fichier absent : ${f}`);
      const buf = readFileSync(f);
      // la signature d'abord : un en-tete PNG nomme .webp ou .avif portait des dimensions justes et passait
      if (!signatureConforme(buf, f)) {
        faute = faute || `signature ${basename(f)} ne suit pas son extension`;
        continue;
      }
      const d = dimensionsImage(buf);
      if (!d) throw new Error(`en-tete illisible : ${f}`);
      if (!faute && (Math.abs(d.w - att.w) > TOLERANCE_PX || Math.abs(d.h - att.h) > TOLERANCE_PX))
        faute = `dimensions ${d.w}x${d.h} attendu ${att.w}x${att.h}`;
    }
    // preuve sur les pixels, seulement si rien d'autre n'a deja condamne l'entree (ssim exige des tailles comparables)
    if (sources && !faute) {
      const ref = referencePixels(sources[videoDe(e.id)], e, att, tmp);
      for (const f of fichiers) {
        const s = ssimMinimal(f, ref, att.w, att.h);
        n.pixels++;
        n.details.push(`SSIM ${e.id} ${basename(f)} ${s.toFixed(4)}`);
        if (s < SEUIL_SSIM && !faute)
          faute = `contenu-different ssim=${s.toFixed(4)} ${basename(f)}`;
      }
    }
    if (faute) {
      n.nonRecadrees++;
      n.details.push(`NON-RECADREE ${e.id} ${faute}`);
    }
    // Relue = date de relecture ET alt de huit mots non directif : un alt manquant n'est pas une relecture faite.
    const defautAlt = altValide(e.alt);
    // relueLe : une date civile qui existe et n'est pas future, pas une forme (2026-99-99 passait)
    const relue = dateCivile(e.relueLe);
    if (!relue || defautAlt) n.nonRelues++;
    if (!relue && e.relueLe !== undefined) n.details.push(`RELUE-LE ${e.id} ${e.relueLe}`);
    // M5-04, M1-17 : l'alt invalide a sa propre ligne sur stdout (ALT-INVALIDES), en plus de NON-RELUES
    if (defautAlt) {
      n.altInvalides++;
      n.details.push(`ALT ${e.id} ${defautAlt}`);
    }
    const lourd = fichiers.filter((f) => statSync(f).size > POIDS_MAX);
    if (lourd.length) {
      n.tropLourdes++;
      n.details.push(`TROP-LOURDE ${e.id} ${lourd.map((f) => statSync(f).size).join(',')}`);
    }
  }
}

// ---------- --relire ----------
/** Trace la relecture d'UNE capture regardee : relueLe (date de Paris), alt, zones masquees, releve, claim. */
/** Juge UNE relecture (champs deja extraits) contre la liste ; rend l'entree a modifier et ses valeurs, ou refuse. */
function jugerRelecture(liste, racine, r, ou) {
  const defaut = altValide(r.alt);
  if (defaut) aveugle(`${ou}alt refuse : ${defaut}`);
  const e = liste.find((x) => x.id === r.capture);
  if (!e) aveugle(`${ou}capture inconnue : ${r.capture}`);
  if (!existsSync(resoudre(racine, e.fichier)))
    aveugle(`${ou}fichier de capture absent : ${e.fichier}`);
  if (r.claim && !/^[0-9]+-c[0-9]{3,}$/.test(r.claim)) aveugle(`${ou}claim invalide : ${r.claim}`);
  if (r.date && !dateCivile(r.date)) aveugle(`${ou}date invalide : ${r.date}`);
  return e;
}
function appliquerRelecture(e, r, date) {
  e.alt = String(r.alt).trim();
  e.relueLe = date;
  e.zonesMasquees = r.masquees
    ? r.masquees
        .split(';')
        .map((z) => z.trim())
        .filter(Boolean)
    : [];
  e.releve = { paire: r.paire, uniteDeTemps: r.unite, date: r.date };
  e.claimId = r.claim;
}
export function relire(opt, date = aujourdhuiParis()) {
  const racine = opt.racine;
  if (!racine || racine === true || !existsSync(racine)) aveugle(`--racine absente : ${racine}`);
  const fCaptures = join(racine, 'captures', 'captures.json');
  if (!existsSync(fCaptures)) aveugle(`captures.json absent : ${fCaptures}`);
  const liste = lireJson(fCaptures);
  if (!Array.isArray(liste)) aveugle(`captures.json n'est pas un tableau : ${fCaptures}`);
  const vide = (v) => (typeof v === 'string' && v && v !== '-' ? v : null);
  let lot;
  if (typeof opt.lot === 'string') {
    for (const k of ['capture', 'alt', 'masquees', 'paire', 'unite', 'date', 'claim'])
      if (opt[k] !== undefined) aveugle(`--lot exclut --${k}`);
    lot = lireLot(opt.lot, 7).map(
      ({ n, champs: [capture, alt, masquees, paire, unite, d, claim] }) => ({
        ou: `--lot ligne ${n} : `,
        r: {
          capture,
          alt,
          masquees: vide(masquees),
          paire: vide(paire),
          unite: vide(unite),
          date: vide(d),
          claim: vide(claim),
        },
      }),
    );
    const vus = new Set();
    for (const { ou, r } of lot) {
      if (vus.has(r.capture)) aveugle(`${ou}capture nommee deux fois : ${r.capture}`);
      vus.add(r.capture);
    }
  } else {
    if (typeof opt.capture !== 'string') aveugle('--capture <id>_<s> requis');
    lot = [
      {
        ou: '--',
        r: {
          capture: opt.capture,
          alt: opt.alt,
          masquees: vide(opt.masquees),
          paire: vide(opt.paire),
          unite: vide(opt.unite),
          date: vide(opt.date),
          claim: vide(opt.claim),
        },
      },
    ];
  }
  // Tout le lot est juge AVANT la moindre ecriture : une ligne refusee n'en laisse aucune a moitie relue.
  const cibles = lot.map(({ ou, r }) => ({ e: jugerRelecture(liste, racine, r, ou), r }));
  for (const { e, r } of cibles) appliquerRelecture(e, r, date);
  ecrireJson(fCaptures, liste);
  for (const { r } of cibles) process.stdout.write(`RELUE ${r.capture}\n`);
  if (typeof opt.lot === 'string') process.stdout.write(`RELUES ${cibles.length}\n`);
}

// ---------- --temoin-bulle ----------
/** Image lavfi 1280x720 (disque clair en haut a droite) et captures.json qui declare un recadrage contenant la bulle. */
export function fabriquerTemoinBulle(dossier) {
  // l'outil ecrit lui-meme <dossier>/captures/captures.json, que --verifier-recadrage lit tel quel (leurre de la porte 07) ;
  // jamais par-dessus un captures.json existant : un --temoin-bulle lance sur contenu@ effacerait les vraies captures.
  const fj = join(dossier, 'captures', 'captures.json');
  if (existsSync(fj))
    aveugle(`temoin-bulle : captures.json deja present, dossier neuf exige : ${fj}`);
  const d = join(dossier, 'captures', 'temoin');
  mkdirSync(d, { recursive: true });
  const png = join(d, 'temoin.png');
  ffmpeg([
    '-f',
    'lavfi',
    '-i',
    "color=c=0x1e2630:s=1280x720,format=gray,geq=lum='if(lt(hypot(X-1150,Y-110),80),235,40)'",
    '-frames:v',
    '1',
    png,
  ]);
  const tmp = mkdtempSync(join(tmpdir(), 'capturer-bulle-'));
  let r;
  try {
    r = encoder(png, join(d, 'temoin_1'), tmp);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    rmSync(png, { force: true });
  }
  if (r.refus) aveugle(`temoin-bulle : ${r.refus}`);
  // chemins ABSOLUS (dossier temporaire, lus par Node) : le leurre marche lu en place (<dossier>/captures/captures.json)
  // comme copie d'ailleurs (criteres-v3-02.sh:102 sauve la sortie standard dans $T/capt.json) ; relatifs, la copie
  // se resolvait contre le mauvais dossier et rendait FAIL-AVEUGLE.
  const liste = [
    {
      id: 'temoin_1',
      fichier: join(d, 'temoin_1.webp').split('\\').join('/'),
      avif: join(d, 'temoin_1.avif').split('\\').join('/'),
      instantMs: 1000,
      rendition: { hauteur: 720, maximale: true },
      bulle: { x: 1070, y: 30, w: 160, h: 160 },
      recadrage: { x: 0, y: 0, w: 1280, h: 720 },
      largeurSource: 1280,
      hauteurSource: 720,
      alt: 'temoin fabrique : disque clair sur fond sombre, aucune donnee reelle',
      relueLe: '2026-01-01',
      zonesMasquees: [],
      releve: { paire: null, uniteDeTemps: null, date: null },
      claimId: null,
      octets: r.webp.octets,
    },
  ];
  ecrireJson(fj, liste);
  return liste;
}

/** plaques/choix.json = {date, reponse (verbatim de la personne), choix: [{slug, proposition, sha256Original}]} ;
 * null si absent. */
export function lireChoix(f) {
  if (!existsSync(f)) return null;
  const c = lireJson(f);
  const bien =
    c &&
    dateCivile(c.date) &&
    typeof c.reponse === 'string' &&
    c.reponse.trim() &&
    Array.isArray(c.choix) &&
    c.choix.length > 0 &&
    c.choix.every(
      (x) =>
        x &&
        SLUGS.includes(x.slug) &&
        typeof x.proposition === 'string' &&
        x.proposition.trim() &&
        /^[0-9a-f]{64}$/.test(String(x.sha256Original || '')),
    );
  if (!bien)
    aveugle(
      `choix.json mal forme (date civile, reponse, choix[{slug, proposition, sha256Original}]) : ${f}`,
    );
  if (new Set(c.choix.map((x) => x.slug)).size !== c.choix.length)
    aveugle(`choix.json : un slug choisi deux fois : ${f}`);
  return c;
}

/**
 * Licence complete (M10-11, droit d'usage des couvertures) : fournisseur et plan non vides, conditions = adresse https des
 * conditions d'usage lues, luLe = date civile valide et non future ; exactement ces quatre cles.
 */
export function licenceComplete(l) {
  return (
    !!l &&
    typeof l === 'object' &&
    !Array.isArray(l) &&
    Object.keys(l).sort().join(',') === 'conditions,fournisseur,luLe,plan' &&
    ['fournisseur', 'plan'].every((k) => typeof l[k] === 'string' && l[k].trim() !== '') &&
    typeof l.conditions === 'string' &&
    /^https:\/\/\S+$/.test(l.conditions) &&
    dateCivile(l.luLe)
  );
}
/** licence.json de --plaque : absent ou incomplet = FAIL-AVEUGLE, avant tout encodage. */
export function lireLicence(f) {
  if (typeof f !== 'string' || !f)
    aveugle(
      "--licence <licence.json> requis : le droit d'usage de la couverture se trace (M10-11)",
    );
  if (!existsSync(f)) aveugle(`--licence absent : ${f}`);
  const l = lireJson(f);
  if (!licenceComplete(l))
    aveugle(
      `licence.json incomplet ({fournisseur, plan, conditions https://..., luLe date civile non future}) : ${f}`,
    );
  return { fournisseur: l.fournisseur, plan: l.plan, conditions: l.conditions, luLe: l.luLe };
}

// ---------- plaques ----------
export function verifierPlaques(dossier) {
  if (!existsSync(dossier)) aveugle(`dossier plaques absent : ${dossier}`);
  const fj = join(dossier, 'plaques.json');
  if (!existsSync(fj)) aveugle(`plaques.json absent : ${fj}`);
  const d = lireJson(fj);
  if (!d || !Array.isArray(d.plaques)) aveugle(`plaques.json sans tableau plaques : ${fj}`);
  const base = dirname(resolve(dossier));
  const choix = lireChoix(join(dossier, 'choix.json'));
  const n = {
    plaques: 0,
    tropLourdes: 0,
    sansProvenance: 0,
    sansChoix: 0,
    originalNonChoisi: 0,
    sansLicence: 0,
  };
  const slugs = [...new Set([...SLUGS, ...d.plaques.map((p) => p.slug)])];
  for (const slug of slugs) {
    const p = d.plaques.find((x) => x.slug === slug);
    const webp = p && p.fichier ? resoudre(base, p.fichier) : join(dossier, `${slug}.webp`);
    const present = existsSync(webp);
    if (present && SLUGS.includes(slug)) n.plaques++;
    if (!p && !present) continue;
    const lourds = [webp, p && p.avif ? resoudre(base, p.avif) : null].filter(
      (f) => f && existsSync(f) && statSync(f).size > POIDS_MAX,
    );
    if (lourds.length) n.tropLourdes++;
    if (
      !p ||
      ['outil', 'modele', 'prompt', 'date', 'sha256Original'].some((k) => !p[k]) ||
      !String(p.prompt).trim() ||
      !RE_UUID.test(String(p.jobId ?? ''))
    )
      n.sansProvenance++;
    // le choix se prouve contre choix.json : une chaine non vide ne suffit plus (« repetition » passait)
    const ce = (p && p.choixEliott) || {};
    if (!ce.reponse || (choix && ce.reponse !== choix.reponse)) n.sansChoix++;
    const c = choix && choix.choix.find((x) => x.slug === slug);
    if (!c || !p || ce.proposition !== c.proposition || p.sha256Original !== c.sha256Original)
      n.originalNonChoisi++;
    // M10-11 : une couverture sans droit d'usage trace (absent ou incomplet) ne sert pas une formation payante
    if (!p || !licenceComplete(p.licence)) n.sansLicence++;
  }
  return n;
}

// Decision F6 : l'identifiant de travail du generateur est un UUID ; tout autre texte (un refus, une note) n'en est pas un.
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function plaque(opt) {
  const { original, slug, racine } = opt;
  if (!original || !existsSync(original)) aveugle(`--original absent : ${original}`);
  if (!SLUGS.includes(slug)) aveugle(`--slug hors des sept de §8 ter : ${slug}`);
  if (!racine || racine === true || !existsSync(racine)) aveugle(`--racine absente : ${racine}`);
  for (const k of ['choix-reponse', 'choix-date', 'proposition'])
    if (opt[k] !== undefined)
      aveugle(
        `--${k} retire : le choix se lit dans --choix <choix.json>, jamais dans une chaine libre`,
      );
  if (typeof opt.choix !== 'string')
    aveugle("--choix <choix.json> requis : le choix d'Eliott se prouve par son fichier");
  const choix = lireChoix(opt.choix);
  if (!choix) aveugle(`--choix absent : ${opt.choix}`);
  const c = choix.choix.find((x) => x.slug === slug);
  if (!c) aveugle(`slug ${slug} absent de ${opt.choix} : aucune couverture choisie pour lui`);
  const shaOriginal = sha256Fichier(original);
  if (shaOriginal !== c.sha256Original) {
    failliFaux(racine, 'capturer.mjs', slug, `original non choisi ${shaOriginal}`);
    aveugle(
      `original non choisi : sha256 ${shaOriginal} different de ${c.sha256Original} (${c.proposition})`,
    );
  }
  if (typeof opt.date === 'string' && !dateCivile(opt.date))
    aveugle(`--date invalide : ${opt.date}`);
  const licence = lireLicence(opt.licence);
  if (typeof opt.job !== 'string' || !RE_UUID.test(opt.job))
    aveugle(
      `--job doit etre un UUID 8-4-4-4-12 : ${typeof opt.job === 'string' ? opt.job : 'absent'}`,
    );
  const buf = readFileSync(original);
  if (!dimensionsImage(buf)) aveugle(`original illisible : ${original}`);
  const tmp = mkdtempSync(join(tmpdir(), 'plaque-'));
  const dossier = join(racine, 'plaques');
  let r;
  try {
    const prep = join(tmp, 'prep.png');
    const et = typeof opt.etalonnage === 'string' ? `,${opt.etalonnage}` : '';
    ffmpeg([
      '-i',
      original,
      '-vf',
      `scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080${et}`,
      '-frames:v',
      '1',
      prep,
    ]);
    r = encoder(prep, join(dossier, slug), tmp);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  if (r.refus) {
    failliFaux(racine, 'capturer.mjs', slug, r.refus);
    aveugle(`plaque ${slug} : ${r.refus}`);
  }
  const fw = join(dossier, `${slug}.webp`);
  const avecXmp = webpAvecXmp(readFileSync(fw), XMP);
  let provenanceWebp = 'plaques.json';
  if (avecXmp.length <= POIDS_MAX && dimensionsImage(avecXmp)) {
    writeFileSync(fw, avecXmp);
    if (webpPorteXmp(readFileSync(fw))) provenanceWebp = 'xmp:trainedAlgorithmicMedia';
  }
  const fj = join(dossier, 'plaques.json');
  const d = existsSync(fj) ? lireJson(fj) : { plaques: [] };
  const s = (k) => (typeof opt[k] === 'string' ? opt[k] : null);
  const entree = {
    slug,
    fichier: `plaques/${slug}.webp`,
    avif: `plaques/${slug}.avif`,
    octets: statSync(fw).size,
    outil: s('outil'),
    modele: s('modele'),
    jobId: s('job'),
    prompt: s('prompt'),
    date: s('date'),
    sha256Original: shaOriginal,
    c2paOriginal: buf.includes('caBX') || buf.includes('c2pa'),
    provenanceWebp,
    choixEliott: { date: choix.date, reponse: choix.reponse, proposition: c.proposition },
    licence,
  };
  d.plaques = [...(d.plaques || []).filter((p) => p.slug !== slug), entree].sort((a, b) =>
    a.slug < b.slug ? -1 : 1,
  );
  d.produitPar = produitPar('capturer.mjs', process.argv.slice(2), racine);
  ecrireJson(fj, d);
  process.stdout.write(
    `PLAQUE ${slug} webp=${statSync(fw).size} q=${r.webp.q} avif=${r.avif.octets} crf=${r.avif.crf} xmp=${provenanceWebp === 'plaques.json' ? 'non' : 'oui'}\n`,
  );
}

// ---------- entree ----------
function main() {
  gererContrat(CONTRAT);
  const { opt } = args();
  try {
    if (opt.temoin === true) {
      const t = mkdtempSync(join(tmpdir(), 'capturer-temoin-'));
      fabriquerTemoinBulle(t);
      const n = verifierRecadrage(join(t, 'captures', 'captures.json'));
      rmSync(t, { recursive: true, force: true });
      temoin('capturer', () => ({
        rouge: n.nonRecadrees >= 1,
        motif: `NON-RECADREES ${n.nonRecadrees} (bulle coupee semee)`,
      }));
    } else if (typeof opt.extraire === 'string') extraire(opt);
    else if (opt.relire === true) relire(opt);
    else if (typeof opt['verifier-recadrage'] === 'string') {
      // un drapeau mal forme ne s'ignore pas : --preuve-pixels oui ou --id sans valeur mesureraient moins que demande
      if (opt['preuve-pixels'] !== undefined && opt['preuve-pixels'] !== true)
        aveugle(`--preuve-pixels ne prend pas de valeur : ${opt['preuve-pixels']}`);
      if (opt.id !== undefined && (typeof opt.id !== 'string' || !opt.id))
        aveugle('--id <id> sans valeur');
      const preuve = opt['preuve-pixels'] === true;
      const n = verifierRecadrage(opt['verifier-recadrage'], {
        id: typeof opt.id === 'string' ? opt.id : null,
        preuvePixels: preuve,
      });
      for (const l of n.details) process.stderr.write(`${l}\n`);
      process.stdout.write(
        `CAPTURES ${n.captures}\nNON-RECADREES ${n.nonRecadrees}\nNON-RELUES ${n.nonRelues}\nTROP-LOURDES ${n.tropLourdes}\n` +
          `ALT-INVALIDES ${n.altInvalides}\n` +
          (preuve ? `PIXELS-COMPARES ${n.pixels}\n` : ''),
      );
    } else if (typeof opt['temoin-bulle'] === 'string') {
      const dossier = opt['temoin-bulle'];
      fabriquerTemoinBulle(dossier);
      process.stdout.write(
        JSON.stringify(lireJson(join(dossier, 'captures', 'captures.json')), null, 1) + '\n',
      );
    } else if (typeof opt['verifier-plaques'] === 'string') {
      const n = verifierPlaques(opt['verifier-plaques']);
      process.stdout.write(
        `PLAQUES ${n.plaques}\nTROP-LOURDES ${n.tropLourdes}\nSANS-PROVENANCE ${n.sansProvenance}\nSANS-CHOIX ${n.sansChoix}\nORIGINAL-NON-CHOISI ${n.originalNonChoisi}\nSANS-LICENCE ${n.sansLicence}\n`,
      );
    } else if (opt.plaque) plaque(opt);
    else aveugle('mode inconnu (voir --contrat)');
  } catch (e) {
    aveugle(e.message);
  }
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
