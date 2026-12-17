import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Outillage Node des captures du guide (J8 scope 2 — « 1 capture » par entrée).
 *
 * ⚠️ Module **test/outil uniquement** : il touche `node:fs`. Il ne doit JAMAIS
 * être importé par une page ou un composant. La page, elle, ne lit que le
 * manifeste JSON (`src/app/guide/guide-shots.manifest.json`), qui est de la
 * donnée pure.
 *
 * Le champ `sourceHash` du manifeste est ÉCRIT par le générateur
 * (`tests/e2e/guide-surfaces-walk.spec.ts`) et RELU par deux gardes, décrits
 * ci-dessous. Une description qui ne dirait pas cela mentirait sur la couverture.
 *
 * CE QUE LE CHAMP EST :
 *  - `guide-shots-staleness.test.ts` le RELIT et le recalcule chaque nuit
 *    (`guide-surfaces.yml`, `GUIDE_SHOTS_STALENESS=1`), et signale les vignettes
 *    prises avant une refonte de leur route ;
 *  - `guide-shots.test.ts` garde sa FORME à chaque PR (16 hex, ou `null` si et
 *    seulement si la route n'a pas de dossier propre), pour que le champ ne
 *    puisse pas se vider en silence et rendre le rapport vert par vacuité.
 *
 * Quiconque « nettoie » ce champ casse ces deux gardes.
 *
 * POURQUOI PAS DE PORTE BLOQUANTE, décision mesurée :
 * `dashboard/page.tsx` totalise 13 commits sur 30 jours, l'ensemble des routes
 * plus de 130. Une assertion de péremption serait rouge une PR sur deux et
 * exigerait à chaque fois une régénération Playwright complète pour un commit
 * qui n'a parfois changé qu'un commentaire. Un garde qu'on apprend à contourner
 * ne garde rien. Le rapport nocturne INFORME donc, il ne bloque pas — l'écart
 * avec l'état d'avant n'est pas « bloquant vs non bloquant », c'est « détecté vs
 * jamais détecté ».
 *
 * Limite supplémentaire du hash lui-même : il ne couvre que les fichiers du
 * dossier de la route. Une refonte d'un composant partagé (`components/ui/…`,
 * un token de `globals.css`) change l'écran sans changer ce hash.
 */

/** Racine `src/app`, résolue depuis ce fichier (`src/test/`). */
const APP_ROOT = path.resolve(import.meta.dirname, '..', 'app');

/** Dossier public des captures. */
export const SHOTS_PUBLIC_DIR = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'public',
  'guide-shots',
);

/** Chemin du manifeste versionné. */
export const SHOTS_MANIFEST_PATH = path.resolve(
  import.meta.dirname,
  '..',
  'app',
  'guide',
  'guide-shots.manifest.json',
);

/**
 * `/checkin/history` → `checkin-history`, `/dashboard` → `dashboard`.
 *
 * Nom de fichier stable, sans slash, dérivé de l'unique identifiant que le
 * catalogue possède déjà (le `href`) — jamais un libellé, qui bouge.
 */
export function shotSlug(href: string): string {
  const trimmed = href.replace(/^\/+/, '').replace(/\/+$/, '');
  return trimmed === '' ? 'root' : trimmed.replace(/\//g, '-');
}

/**
 * Le dossier de route App Router correspondant à un `href`.
 *
 * L'arbre `src/app` de ce repo est PLAT (aucun route group `(...)` — vérifié),
 * donc le href se traduit segment par segment. Retourne `null` si le dossier
 * n'existe pas : une route rendue par un segment dynamique parent n'a pas de
 * dossier propre, et c'est un cas légitime, pas une erreur.
 */
export function routeDir(href: string): string | null {
  const segments = href.split('/').filter(Boolean);
  const dir = path.join(APP_ROOT, ...segments);
  return existsSync(dir) ? dir : null;
}

/**
 * Empreinte d'une liste de fichiers `(nom, contenu)`. Pure, testable, sans I/O.
 *
 * ⚠️ LES FINS DE LIGNE SONT NORMALISÉES, ET C'EST OBLIGATOIRE — pas une
 * élégance. Sans ça, l'empreinte dépend de la plateforme : ce dépôt se checkout
 * en CRLF sur un poste Windows et en LF sur un runner Linux, donc CHAQUE octet
 * de CHAQUE fichier diffère entre les deux. Mesuré, et par le
 * pire chemin : le rapport de péremption était vert en local et signalait
 * **les 24 captures** sur le premier run CI. Un rapport rouge intégralement,
 * toutes les nuits, ne dit plus rien — on apprend à ne plus le lire, et la
 * vraie dérive se noie dedans.
 *
 * Une fin de ligne ne change pas un pixel du rendu. La normaliser retire donc
 * du bruit sans retirer un seul signal.
 */
export function hashSourceFiles(files: ReadonlyArray<{ name: string; content: Buffer }>): string {
  const hash = createHash('sha256');
  for (const { name, content } of [...files].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    // Le NOM entre dans l'empreinte : supprimer un fichier de la route doit
    // suffire à la faire bouger, même si le reste est inchangé.
    hash.update(name);
    hash.update('\0');
    hash.update(content.toString('utf8').replace(/\r\n/g, '\n'));
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

/**
 * Empreinte des sources PROPRES de la route (non récursif).
 *
 * Non récursif à dessein : `src/app/journal/` contient `new/`, qui est une autre
 * surface avec sa propre vie. Descendre y ferait rougir la capture de `/journal`
 * à chaque retouche d'un écran voisin.
 *
 * Retourne `null` quand la route n'a pas de dossier propre — le garde saute
 * alors la vérification de péremption pour cette entrée, en le disant.
 */
export function routeSourceHash(href: string): string | null {
  const dir = routeDir(href);
  if (!dir) return null;

  const names = readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /\.(tsx|ts|css)$/.test(entry.name) &&
        // ⚠️ LES FICHIERS DE TEST SORTENT DE L'EMPREINTE. Un test co-localisé ne
        // peut pas déplacer un pixel de l'écran ; l'y compter ne produit que du
        // faux positif. Une PR ne touchant qu'un `*.test.ts` déclarait la
        // vignette périmée et réclamait une régénération Playwright + base de
        // données pour rien.
        //
        // Mesuré : **6 des 24 routes** du catalogue hébergent au
        // moins un test dans leur dossier propre, pour **9 fichiers** de test au
        // total. Ne pas confondre le nombre de FICHIERS avec le nombre de ROUTES :
        // annoncer « ~9 des 24 routes » surestimerait de 50 % la seule
        // justification chiffrée de cet élargissement. Le dépôt
        // porte déjà le canon « une mesure empruntée n'est pas une preuve » ;
        // il vaut aussi quand le chiffre arrange l'argument.
        //
        // Le mémo qui justifie le caractère non bloquant du rapport chiffrait le
        // bruit à « 1 capture sur 24, pour un commentaire » — il ignorait cette
        // source-là, bien plus large. Retirer du bruit sans retirer de signal,
        // c'est la même règle que la normalisation des fins de ligne.
        !/\.(test|spec)\.(tsx|ts)$/.test(entry.name),
    )
    .map((entry) => entry.name);

  if (names.length === 0) return null;

  return hashSourceFiles(
    names.map((name) => ({ name, content: readFileSync(path.join(dir, name)) })),
  );
}

// Les TYPES du manifeste vivent avec la page (`src/app/guide/guide-shots.ts`,
// module pur) : une seule définition, et c'est celle que le rendu utilise. Les
// ré-exporter ici évite au générateur et au garde d'importer deux chemins.
export type { GuideShotManifest, GuideShotRecord } from '@/app/guide/guide-shots';
