// S5 — La formation dans l'heure qui suit la réunion (150 VUs en 10 min).
//
// Modélise le soir de l'ouverture : la réunion finit, chaque membre se connecte
// (une connexion par VU, pas un pool partagé : la connexion fait partie du pic)
// et fait, UNE fois, le chemin d'un membre neuf de la porte à sa première carte
// franchie : Accueil, formation, l'écran « Avant de commencer » (la moitié
// accepte le suivi, l'autre le refuse, au hasard fixe de S5_GRAINE), sa réponse
// libre « avant », la vidéo déclarée vue (bonne réponse), la carte lue (une trace
// de lecture) puis franchie (sa production), et « Tes maîtrises ». Puis il
// continue à lire (Accueil, formation, carte et sa trace, Tes maîtrises) jusqu'à
// la fin du palier, une pause de S5_PAUSE secondes entre deux tours.
//
// « Avant de commencer » est un formulaire du serveur qui marche sans script :
// k6 renvoie ses champs cachés (lib/formulaire.js), rien de capturé. Les autres
// envois sont des Server Actions appelées par l'écran : leur identifiant change à
// chaque construction. Le run rejoue donc les envois réels d'un membre neuf,
// capturés dans le navigateur de la répétition, sur la même image, dans l'ordre
// (fichier local gitignoré S5_ETAPES, README § S5). `__VU__` dans un corps est
// remplacé par le numéro du VU. Les clés d'un envoi (événement, tentative) sont
// uniques par membre (@@unique([userId, ...]) du schéma) : le même corps rejoué
// par 150 membres écrit 150 lignes. Sans ces envois, la carte ou un premier
// membre neuf, setup() échoue : jamais un run qui mesure moins qu'il n'annonce.
//
// Un écran fermé, un choix ou un envoi refusé répondent 200, 303 ou 307 (k6 ne
// les compte pas en échec) : les checks les attrapent, et les seuils `checks`
// et `parcours_complets` (chaque membre a franchi sa carte) font échouer le run.

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';
import { BASE_URL, memberEmail, MEMBER_PASSWORD, S5, READ_P95_MS } from './lib/config.js';
import { login, authParams } from './lib/auth.js';
import { champsDuChoix } from './lib/formulaire.js';
import {
  carteDuChemin,
  choixDuVu,
  corpsMultipart,
  generateur,
  lireEtapes,
  repartition,
  uuid,
} from './lib/repartition.js';

// open() n'existe qu'à l'initialisation : les envois sont lus ici, jamais dans setup(). Un fichier mal formé arrête
// le run avant le premier membre, chaque défaut nommé (lireEtapes).
const ETAPES = S5.etapesFichier ? lireEtapes(open(S5.etapesFichier), S5.carte) : null;
const CARTE = carteDuChemin(S5.carte);
const CHOIX = repartition(S5.vus, S5.graine);
const ECRAN = '/formation/avant-de-commencer';

const parcoursComplets = new Counter('parcours_complets');

// Derrière Caddy, chaque membre se connecte depuis sa propre adresse : la DERNIÈRE entrée de X-Forwarded-For
// (callerIdTrusted, token-bucket-core.ts). Sans elle, tous les VU partagent le seau « unknown » des connexions (10, puis
// 1 par minute) : k6 mesurerait ce seau, pas l'app. Une adresse de test (198.18.0.0/15) par VU.
const adresse = (n) => ({ 'X-Forwarded-For': `198.18.${Math.floor(n / 250)}.${(n % 250) + 1}` });

/** The tag of a page read: one name per kind of page, each with its own p95. */
const nomDePage = (chemin) =>
  chemin === '/formation'
    ? 'formation'
    : chemin === S5.carte
      ? 'carte'
      : `page_${chemin.split('/')[2].replace(/-/g, '_')}`;

const lectures = [
  'accueil',
  'formation',
  'avant_de_commencer',
  'consentement',
  'carte',
  'trace',
  'maitrises',
];
const noms = new Set(lectures);
for (const e of ETAPES || []) {
  noms.add(e.nom);
  noms.add(nomDePage(e.page));
}
const thresholds = {
  http_req_failed: ['rate<0.01'],
  checks: ['rate>0.99'],
  // Every check of the path from the door to the first card: one member stopped before his card is a red run.
  'checks{famille:parcours}': ['rate>0.999'],
  'checks{famille:accueil}': ['rate>0.999'],
  'checks{famille:formation}': ['rate>0.999'],
  'checks{famille:carte}': ['rate>0.999'],
  'checks{famille:trace}': ['rate>0.999'],
  'checks{famille:maitrises}': ['rate>0.999'],
  // Each of the S5_VUS members crossed his card (an empty run never passes as green).
  parcours_complets: [`count>=${S5.vus}`],
};
for (const nom of noms) thresholds[`http_req_duration{name:${nom}}`] = [`p(95)<${READ_P95_MS}`];

export const options = {
  scenarios: {
    formation_apres_reunion: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: S5.ramp, target: S5.vus },
        { duration: S5.hold, target: S5.vus },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '30s',
      gracefulStop: '30s',
    },
  },
  thresholds,
};

export function setup() {
  const manque = [];
  if (!CARTE) manque.push('S5_CARTE (/formation/<module>/<carte>)');
  if (!ETAPES) manque.push('S5_ETAPES (envois captures, fichier local)');
  if (S5.vus < 2) manque.push('S5_VUS >= 2 (la moitie accepte, la moitie refuse)');
  if (manque.length) throw new Error(`S5 setup: il manque ${manque.join(', ')}. Voir README § S5.`);
  // Le premier membre, en préalable : la formation doit lui être servie (mode « tous »), et il doit être NEUF (jamais
  // choisi le suivi), sinon tout le run mesurerait des redirections ou des refus.
  const t = login(memberEmail(S5.offset), MEMBER_PASSWORD, BASE_URL, adresse(0));
  if (!t) throw new Error('S5 setup: le premier membre ne se connecte pas (seed, BASE_URL).');
  const f = http.get(`${BASE_URL}/formation`, authParams(t, { tags: { name: 'setup' } }));
  if (f.status !== 200)
    throw new Error(`S5 setup: /formation répond ${f.status} (formation en mode « tous » ?).`);
  const a = http.get(`${BASE_URL}${ECRAN}`, authParams(t, { tags: { name: 'setup' } }));
  if (a.status !== 200) {
    throw new Error(
      `S5 setup: ${ECRAN} répond ${a.status} : le membre ${S5.offset} a déjà choisi (autre S5_OFFSET).`,
    );
  }
  const refus = CHOIX.filter((c) => c === 'refuser').length;
  console.log(
    `S5: ${S5.vus} membres des le n° ${S5.offset}, ${S5.vus - refus} acceptent, ${refus} refusent (graine ${S5.graine}).`,
  );
  return {};
}

// État propre au VU (un module par VU dans k6) : sa session, son tirage, son chemin fait.
let session = null;
let r = null;
let cheminFait = false;

export default function () {
  if (!session) {
    session = login(memberEmail(S5.offset + __VU - 1), MEMBER_PASSWORD, BASE_URL, adresse(__VU));
    if (!check(session, { 'connexion ok': (s) => s !== null }, { famille: 'parcours' })) {
      sleep(1);
      return;
    }
    r = generateur((S5.graine ^ Math.imul(__VU, 0x9e3779b1)) >>> 0);
  }
  const p = (name, headers) =>
    authParams(session, { tags: { name }, headers: { ...adresse(__VU), ...(headers || {}) } });

  if (!cheminFait) {
    cheminFait = true;
    if (chemin(p)) parcoursComplets.add(1);
  } else {
    lire(p);
  }
  sleep(S5.pause);
}

/** The path of a new member, once: true only when every check of it passed. */
function chemin(p) {
  const ok = (res, tests) => check(res, tests, { famille: 'parcours' });
  let vert = true;

  vert =
    ok(http.get(`${BASE_URL}/dashboard`, p('accueil')), {
      'accueil 200': (x) => x.status === 200,
    }) && vert;
  // A member who never chose the tracking: « Commencer » is a link to the screen, nothing written yet.
  vert =
    ok(http.get(`${BASE_URL}/formation`, p('formation')), {
      'formation 200': (x) => x.status === 200,
      'Commencer mène à Avant de commencer': (x) =>
        typeof x.body === 'string' && x.body.includes(ECRAN),
    }) && vert;

  const choix = choixDuVu(CHOIX, __VU);
  const ecran = http.get(`${BASE_URL}${ECRAN}`, p('avant_de_commencer'));
  const champs =
    ecran.status === 200 && typeof ecran.body === 'string'
      ? champsDuChoix(ecran.body, choix)
      : null;
  if (
    !ok(ecran, {
      'Avant de commencer 200': (x) => x.status === 200,
      'bouton du choix trouvé': () => champs !== null,
    })
  )
    return false;

  // His choice, then what « Commencer » does, then /formation (avant-de-commencer/actions.ts): a 303 to /formation.
  // A failed write throws: the page of error, never a redirect.
  const frontiere = `s5-${__VU}-${uuid(r)}`;
  const envoi = http.post(
    `${BASE_URL}${ECRAN}`,
    corpsMultipart(champs, frontiere),
    p('consentement', {
      'Content-Type': `multipart/form-data; boundary=${frontiere}`,
      Origin: BASE_URL,
    }),
  );
  const vers = String(envoi.headers.Location || envoi.headers.location || '').split('?')[0];
  if (
    !ok(envoi, {
      [`${choix} : redirigé vers /formation`]: (x) =>
        x.status >= 300 && x.status < 400 && /\/formation$/.test(vers),
    })
  ) {
    return false;
  }

  // The captured sends, in their order ; the page a member is on is read before its send.
  let page = '/formation';
  vert =
    ok(http.get(`${BASE_URL}/formation`, p('formation')), {
      'formation 200 après le choix': (x) => x.status === 200,
    }) && vert;
  for (const e of ETAPES) {
    if (e.page !== page) {
      page = e.page;
      vert =
        ok(http.get(`${BASE_URL}${page}`, p(nomDePage(page))), {
          [`${e.nom} : page 200`]: (x) => x.status === 200,
        }) && vert;
      if (page === S5.carte)
        vert = ok(tracer(p), { 'trace de lecture 204': (x) => x.status === 204 }) && vert;
    }
    const res = rejouer(e, p);
    vert =
      ok(res, {
        [`${e.nom} 200`]: (x) => x.status === 200,
        [`${e.nom} accepté`]: (x) => typeof x.body === 'string' && x.body.includes(e.attendu),
      }) && vert;
  }

  vert =
    ok(http.get(`${BASE_URL}/formation/maitrises`, p('maitrises')), {
      'Tes maîtrises 200': (x) => x.status === 200,
    }) && vert;
  return vert;
}

/** One captured server action, as the screen sends it. */
function rejouer(e, p) {
  return http.post(
    `${BASE_URL}${e.page}`,
    e.corps.split('__VU__').join(String(__VU)),
    p(e.nom, {
      'Next-Action': e.action,
      Accept: 'text/x-component',
      'Content-Type': 'text/plain;charset=UTF-8',
      // Next compare l'Origin à l'hôte pour ses actions : sans elle, l'envoi est refusé.
      Origin: BASE_URL,
      ...(e.etatRouteur ? { 'Next-Router-State-Tree': e.etatRouteur } : {}),
    }),
  );
}

/**
 * One trace of reading of the card (POST /formation/geste, traces.ts): 204 when written, and 204 too when his
 * refusal stops it (`suivi-refuse`) ; 404 when the card is not open to him.
 */
function tracer(p) {
  const trace = {
    kind: 'carte',
    traceKey: uuid(r),
    occurredAt: new Date().toISOString(),
    visite: uuid(r),
    unitKey: CARTE.cle,
    mesure: { visibleMs: 30000, blocsAtteints: 3, blocsTotal: 6, remontees: 0 },
  };
  return http.post(
    `${BASE_URL}/formation/geste`,
    JSON.stringify({ trace }),
    p('trace', { 'Content-Type': 'application/json', Origin: BASE_URL }),
  );
}

/** After the path: he keeps reading. Each family of reads is tagged and has its own threshold. */
function lire(p) {
  const accueil = http.get(`${BASE_URL}/dashboard`, p('accueil'));
  check(accueil, { 'accueil 200': (x) => x.status === 200 }, { famille: 'accueil' });
  const formation = http.get(`${BASE_URL}/formation`, p('formation'));
  check(formation, { 'formation 200': (x) => x.status === 200 }, { famille: 'formation' });
  const carte = http.get(`${BASE_URL}${S5.carte}`, p('carte'));
  check(carte, { 'carte 200': (x) => x.status === 200 }, { famille: 'carte' });
  check(tracer(p), { 'trace 204': (x) => x.status === 204 }, { famille: 'trace' });
  const maitrises = http.get(`${BASE_URL}/formation/maitrises`, p('maitrises'));
  check(maitrises, { 'Tes maîtrises 200': (x) => x.status === 200 }, { famille: 'maitrises' });
}
