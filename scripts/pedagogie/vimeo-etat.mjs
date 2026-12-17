// vimeo-etat.mjs : releve en LECTURE SEULE l'etat de videos Vimeo (nom, duree, confidentialite, domaines, rendus,
// pistes de texte), une ligne TSV de douze colonnes par identifiant.
// contrat : REGLES §14, section Generateurs
// Seules des requetes GET partent (aucune ecriture cote Vimeo). Le jeton se charge dans la seule branche qui appelle
// le reseau, par VIMEO_TOKEN ou par le fichier que nomme VIMEO_ENV_FILE ; il n'est jamais imprime, ni son chemin.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { args, aveugle, gererContrat, temoin } from './lib/commun.mjs';

export const CONTRAT = `
vimeo-etat.mjs  (contrat : REGLES §14, section Generateurs)
<id> [<id> ...] : GET /videos/<id>, /videos/<id>/texttracks et /videos/<id>/privacy/domains (API 3.4, lecture
    seule). Une ligne TSV par id, douze colonnes : id, statut HTTP, nom, duree (s), date de creation (AAAA-MM-JJ),
    view=, embed=, dl=, domains=, download=, files=, texttracks(<statut>)=<langue/type/active|inactive> | ...
    Sur stderr, une ligne DEFAUT <id> <motif> par defaut vu (HTTP-VIDEO-<n>, HTTP-PISTES-<n>, HTTP-DOMAINES-<n>,
    SANS-DUREE, SANS-PISTE).
    Jeton : VIMEO_TOKEN, sinon la ligne VIMEO_TOKEN=... du fichier nomme par VIMEO_ENV_FILE ; jamais imprime ;
    une valeur hors de la forme b64token (RFC 6750) est refusee comme absente.
--temoin : un etat fabrique (video en 404, sans duree), lu par la fonction d'analyse, sans reseau ;
    ROUGE vimeo-etat <motif>, code 1.
--contrat : ce texte, code 0.
Codes : 0 releve fait (defauts compris) ; 1 temoin rouge ; 2 FAIL-AVEUGLE <motif> sur stderr (aucun id, id non
    numerique, jeton absent ou refuse en 401/403, reseau injoignable).
`;

const API = 'https://api.vimeo.com';
const CHAMPS =
  'name,duration,created_time,privacy,download.rendition,files.rendition,files.quality';
const propre = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ');

/** Jeton depuis l'environnement donne ; rend null si absent. Ne l'imprime jamais. */
export function chargerJeton(env = process.env) {
  // Bearer token syntax (RFC 6750, b64token), here and below: nothing else read from outside goes out in a request.
  if (env.VIMEO_TOKEN && env.VIMEO_TOKEN.trim()) {
    const v = env.VIMEO_TOKEN.trim();
    return /^[A-Za-z0-9._~+/-]+=*$/.test(v) ? v : null;
  }
  if (!env.VIMEO_ENV_FILE) return null;
  let texte;
  try {
    texte = readFileSync(env.VIMEO_ENV_FILE, 'utf8');
  } catch {
    return null;
  }
  for (const l of texte.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?VIMEO_TOKEN\s*=\s*(.*?)\s*$/.exec(l);
    if (m) {
      const v = m[1].replace(/^(["'])(.*)\1$/, '$2').trim();
      return /^[A-Za-z0-9._~+/-]+=*$/.test(v) ? v : null;
    }
  }
  return null;
}

/**
 * Analyse d'un etat releve : {id, video: {status, j}, pistes: {status, j}, domaines: {status, j}}.
 * Rend {colonnes (douze), defauts}. Fonction pure : c'est elle que le temoin met a l'epreuve.
 */
export function analyser(etat) {
  const { id, video, pistes, domaines } = etat;
  const d = (video && video.j) || {};
  const p = d.privacy || {};
  const doms = ((domaines && domaines.j && domaines.j.data) || []).map((x) => x.domain).join(',');
  const dls = (d.download || []).map((x) => x.rendition).join(',');
  const fls = (d.files || []).map((x) => x.rendition || x.quality).join(',');
  const listePistes = (pistes && pistes.j && pistes.j.data) || [];
  const tts = listePistes
    .map((x) => [x.language, x.type, x.active ? 'active' : 'inactive'].join('/'))
    .join(' | ');
  const colonnes = [
    id,
    video?.status,
    d.name,
    d.duration,
    String(d.created_time || '').slice(0, 10),
    `view=${p.view}`,
    `embed=${p.embed}`,
    `dl=${p.download}`,
    `domains=${doms}`,
    `download=${dls}`,
    `files=${fls}`,
    `texttracks(${pistes?.status})=${tts}`,
  ].map(propre);
  const defauts = [];
  if (video?.status !== 200) defauts.push(`HTTP-VIDEO-${video?.status}`);
  if (pistes?.status !== 200) defauts.push(`HTTP-PISTES-${pistes?.status}`);
  if (domaines?.status !== 200) defauts.push(`HTTP-DOMAINES-${domaines?.status}`);
  if (!(Number(d.duration) > 0)) defauts.push('SANS-DUREE');
  if (pistes?.status === 200 && listePistes.length === 0) defauts.push('SANS-PISTE');
  return { colonnes, defauts };
}

async function releve(ids, jeton) {
  const H = {
    Authorization: `bearer ${jeton}`,
    Accept: 'application/vnd.vimeo.*+json;version=3.4',
  };
  const get = async (chemin) => {
    let r;
    try {
      r = await fetch(API + chemin, { method: 'GET', headers: H });
    } catch (e) {
      aveugle(`reseau injoignable (${e.cause?.code || e.name})`);
    }
    if (r.status === 401 || r.status === 403) aveugle(`jeton refuse (HTTP ${r.status})`);
    const j = await r.json().catch(() => ({}));
    return { status: r.status, j };
  };
  for (const id of ids) {
    const video = await get(`/videos/${id}?fields=${CHAMPS}`);
    const pistes = await get(`/videos/${id}/texttracks`);
    const domaines = await get(`/videos/${id}/privacy/domains`);
    const { colonnes, defauts } = analyser({ id, video, pistes, domaines });
    process.stdout.write(`${colonnes.join('\t')}\n`);
    for (const m of defauts) process.stderr.write(`DEFAUT ${id} ${m}\n`);
  }
}

function modeTemoin() {
  temoin('vimeo-etat', () => {
    const etat = {
      id: '1000000001',
      video: { status: 404, j: { error: 'fabrique' } },
      pistes: { status: 200, j: { data: [{ language: 'fr', type: 'captions', active: true }] } },
      domaines: { status: 200, j: { data: [] } },
    };
    const { defauts } = analyser(etat);
    const vu = defauts.includes('HTTP-VIDEO-404') && defauts.includes('SANS-DUREE');
    return {
      rouge: vu,
      motif: vu
        ? defauts.join(',')
        : `etat fabrique non vu (${defauts.join(',') || 'aucun defaut'})`,
    };
  });
}

async function principal() {
  gererContrat(CONTRAT);
  if (process.argv.includes('--temoin')) modeTemoin();
  const { pos } = args();
  if (pos.length === 0) aveugle('usage : node vimeo-etat.mjs <id> [<id> ...]');
  const mauvais = pos.filter((x) => !/^\d{6,12}$/.test(x));
  if (mauvais.length) aveugle(`identifiant non numerique : ${mauvais.map(propre).join(' ')}`);
  const jeton = chargerJeton();
  if (!jeton) aveugle('jeton Vimeo absent ou mal forme (VIMEO_TOKEN ou VIMEO_ENV_FILE)');
  await releve(pos, jeton);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  await principal();
