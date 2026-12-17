# `ops/stress` — suite de tests de charge k6 (J7)

Suite **versionnée et exécutable** qui reproduit les 5 scénarios de pointe
réalistes de Fxmily. Objectif J7 : mesurer les surfaces membre sous charge,
prouver que les goulots identifiés par la revue sont fermés (ou chiffrés en
TODO), et documenter les chiffres avant/après dans [`RESULTS.md`](./RESULTS.md).

> ⚠️ **Local uniquement.** On ne charge **jamais** la prod Hetzner. Tous les
> runs visent un serveur local (`http://localhost:3000`) adossé à une base
> Postgres jetable (conteneur de vérif, port `55432`). Le seed de 1000 membres
> refuse de tourner si `DATABASE_URL` ne pointe pas sur `:55432/` (garde-fou dur
> dans `apps/web/scripts/seed-stress-cohort.ts`).

## Prérequis

| Outil                              | Version vérifiée                   | Note                                         |
| ---------------------------------- | ---------------------------------- | -------------------------------------------- |
| [k6](https://grafana.com/docs/k6/) | `k6.exe` v2.1.0 (déjà sur le PATH) | **Aucune install réseau nécessaire.**        |
| Node                               | 22 LTS                             | pour `gen-fixture.mjs` et le build.          |
| Docker                             | —                                  | Postgres de vérif (`fxmily-j7`, port 55432). |
| pnpm                               | 10                                 | build + start du serveur.                    |

## Les 5 scénarios

| Fichier                                                            | Scénario                                        | Charge                                                                               | Verdict (seuil)                                         |
| ------------------------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| [`s1-checkin-burst.js`](./s1-checkin-burst.js)                     | **S1** — burst de check-ins 21h                 | 100 VUs, lecture dashboard+checkin+classement                                        | `http_req_failed < 1%` et `p95 < 800 ms` par route      |
| [`s2-uploads.js`](./s2-uploads.js)                                 | **S2** — uploads simultanés                     | 50 VUs, preuve MT5 ~5 Mo                                                             | `upload_server_errors == 0` (0 OOM/5xx)                 |
| [`s3-leaderboard-read.js`](./s3-leaderboard-read.js)               | **S3** — lecture leaderboard                    | montée VUs sur 1000 membres seedés                                                   | `p95 < 800 ms`, `p99 < 1500 ms`, `failed < 1%`          |
| [`s4-api-under-batch.js`](./s4-api-under-batch.js)                 | **S4** — API membre sous charge du worker batch | batch recompute en boucle + cohorte membre                                           | `{scope:member} failed < 1%` et `p95 < 800 ms`          |
| [`s5-formation-apres-reunion.js`](./s5-formation-apres-reunion.js) | **S5** — la formation après la réunion          | 150 VUs en 10 min : accord ou refus du suivi, texte libre, carte franchie, maîtrises | `failed < 1%`, `checks > 99%`, `p95 < 800 ms` par route |

Config partagée pilotée par env : [`lib/config.js`](./lib/config.js). Login
Auth.js v5 (CSRF → callback credentials → cookie de session) :
[`lib/auth.js`](./lib/auth.js).

## Étape 1 — base Postgres de vérif + seed

```bash
# Conteneur Postgres jetable (si pas déjà lancé)
docker run -d --name fxmily-j7-verify -e POSTGRES_PASSWORD=verify \
  -p 55432:5432 postgres:17

export DATABASE_URL='postgres://postgres:verify@localhost:55432/fxmily_j7'
pnpm --filter @fxmily/web prisma:migrate deploy   # applique les migrations
pnpm --filter @fxmily/web exec tsx scripts/seed-stress-cohort.ts
```

Le seed est **idempotent** : 1000 membres `stress-cohort-NNNN.member.e2e.test@fxmily.local`
(mot de passe `stress-cohort-verify-only`), + snapshots de score, + rangs
calculés. Il ne crée **aucun compte MT5** (cf. § S2).

## Étape 2 — fixture d'upload (S2 uniquement)

Le fixture binaire (~5 Mo) est **gitignoré** (repo public, poids). On le génère
localement :

```bash
node ops/stress/gen-fixture.mjs        # -> fixtures/proof-5mb.jpg
```

## Étape 3 — lancer un scénario

Toujours après un **warm-up** des routes (le premier hit compile la route sous
Next.js et fausse le p95) et avec un **serveur fraîchement (re)démarré entre
chaque scénario** (pas de pollution de pool/cache entre runs).

```bash
# variables communes
export BASE_URL='http://localhost:3000'
export MEMBER_PASSWORD='stress-cohort-verify-only'

k6 run ops/stress/s1-checkin-burst.js     --summary-export ops/stress/.results/s1.json
k6 run ops/stress/s3-leaderboard-read.js  --summary-export ops/stress/.results/s3.json
k6 run -e CRON_SECRET="$CRON_SECRET" \
       ops/stress/s4-api-under-batch.js   --summary-export ops/stress/.results/s4.json
```

Le plus simple : le runner PowerShell [`run-suite.ps1`](./run-suite.ps1)
enchaîne build → start → warm-up → S1/S3/S4 → RAM/CPU → teardown et écrit les
digests dans `.results/` (gitignoré).

### S2 (uploads) — prérequis particulier

L'upload MT5 est protégé par un contrôle d'accès **BOLA** : il faut une session
membre **active qui possède le `accountId`** ciblé. La cohorte seedée n'a
volontairement **aucun compte MT5**. S2 exige donc un uploader dédié fourni au
run (jamais commité) :

```bash
k6 run -e UPLOAD_EMAIL=... -e UPLOAD_PASSWORD=... -e UPLOAD_ACCOUNT_ID=... \
       ops/stress/s2-uploads.js --summary-export ops/stress/.results/s2.json
```

Sans ces variables, `setup()` échoue avec un message explicite (pas de faux
vert). Le fix du goulot d'upload (#8, sémaphore de concurrence `sharp`) est
prouvé **unitairement** indépendamment de ce run (cf. `RESULTS.md`).

### S5 (la formation) — prérequis particulier

S5 se joue à la répétition, jamais sur la prod : image de production, web à
1024 Mo et Postgres à 1500 Mo comme la prod, cohorte seedée, formation en mode
« tous » (setup() échoue si `/formation` ne répond pas 200 au premier membre,
ou si ce membre a déjà choisi le suivi).
L'espace de répétition est sur la même machine que la prod : fenêtre calme
(2 h à 8 h) et `--cpus=2`.

Chaque VU est un membre NEUF (il n'a jamais choisi le suivi) qui fait une fois
le chemin de la porte à sa première carte franchie, puis lit jusqu'à la fin :

1. Accueil, `/formation` (« Commencer » y mène à `/formation/avant-de-commencer`).
2. « Avant de commencer » : un formulaire du serveur qui marche sans script ;
   k6 renvoie les champs cachés du bouton tiré (la moitié accepte le suivi,
   l'autre le refuse, au hasard fixe de `S5_GRAINE`) et attend la redirection
   vers `/formation`. Rien à capturer pour cette étape.
3. Les envois capturés, dans leur ordre (`S5_ETAPES`) : au moins `texte_libre`
   (la question « avant », sur `/formation`), `video` (« J'ai déjà vu cette
   vidéo » avec la BONNE réponse : sans elle la carte reste fermée,
   `step_closed`) et `production` (la réponse de la carte `S5_CARTE`, qui la
   franchit). Avant `production`, la carte est lue et une trace de lecture part
   (`/formation/geste`, 204 qu'il ait accepté ou refusé le suivi).
4. « Tes maîtrises » (`/formation/maitrises`).
   L'avant-test (« D'où tu pars », un envoi par question, facultatif : « Passer ») se capture s'il est
   répondu, sous `avant_test_1`, `avant_test_2`... et AVANT `video` : après, il répond `step_closed`
   (refusé à la lecture du fichier).

Ces envois sont des Server Actions : leur identifiant change à chaque build.
Dans le navigateur de la répétition, sur la même image, avec un membre neuf qui
n'est pas dans la cohorte du run, faire ce chemin et relever pour chaque envoi
la page, l'en-tête `Next-Action`, le corps et (facultatif) l'en-tête
`Next-Router-State-Tree`, dans `ops/stress/.results/s5-etapes.json` (dossier
gitignoré, jamais commité : les corps portent des clés de questions du cours) :

```json
[
  { "nom": "texte_libre", "page": "/formation", "action": "<Next-Action>", "corps": "<corps>" },
  { "nom": "video", "page": "<page de la vidéo>", "action": "<Next-Action>", "corps": "<corps>" },
  {
    "nom": "production",
    "page": "/formation/<module>/<carte>",
    "action": "<Next-Action>",
    "corps": "<corps>"
  }
]
```

Un autre envoi du même chemin (le jeton de la question, une pré-question)
s'ajoute à sa place ; `attendu` (par défaut `"ok":true`) dit ce que sa réponse
doit contenir. Mettre `__VU__` dans les réponses libres. Les clés d'un corps
(événement, tentative) sont uniques par membre : le même corps rejoué par 150
membres écrit 150 lignes. Un fichier mal formé arrête le run avant le premier
membre, chaque défaut nommé. Chemin ABSOLU dans `-e S5_ETAPES` : un chemin
relatif dépend du dossier d'où k6 le résout.

```bash
k6 run -e S5_CARTE=/formation/<module>/<carte> \
       -e S5_ETAPES="$PWD/ops/stress/.results/s5-etapes.json" \
       ops/stress/s5-formation-apres-reunion.js --summary-export ops/stress/.results/s5.json
```

Vert : `http_req_failed < 1 %`, `checks > 99 %`, chaque famille de checks
au-dessus de 99,9 % (`parcours` : un seul membre arrêté avant sa carte suffit à
rougir), p95 < 800 ms par nom de requête (lectures, choix, envois, trace), et
`parcours_complets >= S5_VUS` (chaque membre a franchi sa carte).

Un membre qui a déjà choisi n'est plus neuf : un second run sur la même base
prend d'autres membres (`-e S5_OFFSET=150`). Réglages : `S5_VUS` (150),
`S5_RAMP` (`10m`), `S5_HOLD` (`2m`, palier au pic), `S5_GRAINE`, `S5_PAUSE`
(1 s entre deux tours de lecture : la marge de capacité ; 20 environ
pour le rythme d'un membre qui lit). Chaque VU porte sa propre adresse
`X-Forwarded-For` (198.18.0.0/15) : sans Caddy, sinon, toutes les connexions
partageraient le seau « unknown » (10 connexions, puis 1 par minute).

## Secrets & posture (repo PUBLIC)

- **Aucun secret dans le code / les commits.** `CRON_SECRET`, `UPLOAD_*`,
  tokens admin batch : uniquement via env au moment du run.
- **Aucun chiffre d'infra prod sensible** dans `RESULTS.md` (on documente les
  mesures locales, pas la topologie prod).
- Fixtures binaires, dossier `.results/` : gitignorés.
- On **annonce** toute commande réseau sortante avant de la lancer (k6 est déjà
  installé — aucun téléchargement nécessaire pour la suite).
