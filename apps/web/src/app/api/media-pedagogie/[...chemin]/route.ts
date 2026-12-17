import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

import { lireAccesFormation } from '@/lib/pedagogie/acces-formation';
import { entreesSous } from '@/lib/pedagogie/illustrations';
import { extensionMedia, TYPES_MEDIA } from '@/lib/pedagogie/media-cles';
import { MODULES, moduleParcours, PUBLICATION } from '@/lib/pedagogie/parcours';
import { versionDuFichier } from '@/lib/pedagogie/version-plaques';

/**
 * GET /api/media-pedagogie/[...chemin] : the bytes of a course image (captures and the illustrations of
 * Claude), for the active session the one access rule permits (suite v3, phase 05 ; B3, the opening switch
 * read by that rule alone). The segment is inverted from the page group on purpose (REGLES §11) : a Server Action cannot
 * stream file bytes.
 *
 * Order, and nothing before it : the access gate, then the closed formation (a member gets the same
 * 404 as an unknown key) ; the root, read from `PEDAGOGIE_MEDIA_RACINE`
 * (absent or empty : 503, no disk access) ; a closed key grammar (a character whitelist, then the
 * forms the private content repository uses) ; the width asked, if any ; the module that carries the image, which
 * must be published (an image no published module carries is served to nobody, the ground alone of a module's cover
 * excepted: a closed vignette shows it unlit) ; the real path, which must
 * stay under the real root (a link or junction created later inside the root never leads out) ; then
 * the bytes. A key off the grammar and a missing file get the SAME 404 : no answer tells what exists.
 *
 * The plates of the phase 02 (`plaques/`) stay in the content's history, no longer served (REGLES l.536, M2 of the
 * review of PORT-b): one gets the same 404 as a key off the grammar, before any disk access. The grammar keeps their
 * form, since it is the content's (the gate 05 runs it on the content's real names, its criterion 7). No image is
 * served reduced any more (the light covers of the visuel p9 were the plates'): a width `l` is refused (400) before any
 * disk access, and a refusal tells nothing of what exists.
 *
 * Deliberate gap to the house convention : the variable is read here, not declared in `lib/env.ts`,
 * and nothing is imported from `lib/storage` : both are being reworked outside this module,
 * and a phase never writes into it nor depends on it (phase 05 decision, Q3 ; the registry carries
 * the declaration in `env.ts` once that rework lands).
 *
 * The illustrations of Claude (D26, `illustrations/`, read by `illustrations.ts`): a module's cover, its layers and a
 * video's thumbnail, served only while an entry of their index names the file (a layer outside the index, even present
 * on disk, gets the same 404), and always whole: the bytes served are the file its entry names, which the line V of
 * the gates compares. Caching: one asked at its exact version (`?v=`, the size and date of its file, see
 * `version-plaques.ts`) rests a year in the member's own cache, `private, max-age=31536000, immutable` (visuel p8 §5,
 * research W2 D3) ; any other medium, or another version, `private, no-store` : a course image never rests in a shared
 * cache.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const introuvable = (): Response =>
  new Response('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
const refuse = (): Response =>
  new Response('Bad request', { status: 400, headers: { 'Cache-Control': 'private, no-store' } });

interface RouteContext {
  params: Promise<{ chemin: string[] }>;
}

export async function GET(req: Request, { params }: RouteContext): Promise<Response> {
  // The one access rule of the formation (acces-formation.ts, E10), one read of the session: no
  // session of an active member, 401 ; anything but `permis` (closed, a test account without consent, a pause), the
  // same 404 as an unknown key, never an explanation (B3-7).
  const acces = await lireAccesFormation();
  if (acces.statut === 'sans-session') return new Response('Unauthorized', { status: 401 });
  if (acces.statut !== 'permis') return introuvable();

  const racine = process.env.PEDAGOGIE_MEDIA_RACINE;
  if (!racine) return new Response('Media root not configured', { status: 503 });

  const { chemin } = await params;
  const cle = chemin.join('/');
  const ext = extensionMedia(cle);
  // An old plate (REGLES l.536): the same 404 as a key off the grammar.
  if (!ext || cle.startsWith('plaques/')) return introuvable();
  // A width, read before the module and before any disk access (a refusal never tells what exists, restes 3 m2: the
  // same 400 whether the id is a served video's, an unpublished module's or nobody's): none is served any more.
  const recherche = new URL(req.url).searchParams;
  if (recherche.has('l')) return refuse();

  const illustration = cle.startsWith('illustrations/');
  // An image of a module is served only while that module is published, else the same 404,
  // before any disk access. An illustration named by its module (`<module>-...`, the grammar of media-cles.ts), the
  // longest id first ; a video's thumbnail (`illustrations/<id>-<theme>`) and a capture (`captures/<id>/...`) by the
  // module whose videos carry that id in parcours.ts, the link `miniaturesDu` reads (restes 2, B1). An inclusion, never
  // an exclusion (restes 3, m1): an id that no module carries (a video to come, a remade one not listed yet) is served
  // to nobody, even present on the disk and named by the index.
  const video = /^(?:captures[/]|illustrations[/])([0-9]+)[-/]/.exec(cle)?.[1];
  const duModule =
    video !== undefined
      ? MODULES.find((m) => moduleParcours(m).videos.some((v) => v.vimeoId === video))
      : illustration
        ? MODULES.filter((m) => cle.startsWith(`illustrations/${m}-`)).sort(
            (a, b) => b.length - a.length,
          )[0]
        : undefined;
  // The ground alone of a module's cover (`illustrations/<module>-<theme>`, no layer, no moment) is
  // served for a module to come too: the parcours shows it unlit in its closed vignette. It is a decor that tells no more
  // than the module's title the page already shows ; its layers, moments, thumbnails and captures stay refused.
  const fondDeCouverture =
    duModule !== undefined &&
    new RegExp(`^illustrations/${duModule}-(?:clair|sombre)\\.(?:webp|avif)$`).test(cle);
  if (duModule === undefined || (!PUBLICATION.has(duModule) && !fondDeCouverture))
    return introuvable();

  let racineReelle: string;
  try {
    racineReelle = await realpath(racine);
  } catch {
    return new Response('Media root unreadable', { status: 503 });
  }
  try {
    // An illustration is served only while its index names it (D26): outside it, the same 404 as an unknown key.
    if (
      illustration &&
      !(await entreesSous(racineReelle)).some((e) => cle === `illustrations/${e.fichier}`)
    ) {
      return introuvable();
    }
    const fichier = await realpath(path.join(racineReelle, cle));
    if (!fichier.startsWith(racineReelle + path.sep)) return introuvable();
    const s = await stat(fichier);
    if (!s.isFile()) return introuvable();
    // A versioned illustration rests a year in the member's own browser (`private`: never a proxy nor a CDN). The
    // limit, accepted (RP8-3): once his access is withdrawn, or after a sign-out on a shared device, whoever reopens
    // that exact address (the history) still sees the image from that cache, without passing the gate again.
    // Acceptable for these files alone: decorative covers of the modules, the same for every member, no data of
    // anyone ; every other medium stays `no-store`. The sign-out of the app is not touched for it.
    const durable = illustration && recherche.get('v') === versionDuFichier(s);
    const flux = Readable.toWeb(createReadStream(fichier)) as unknown as ReadableStream;
    return new Response(flux, {
      status: 200,
      headers: {
        'Content-Type': TYPES_MEDIA[ext],
        'Content-Length': String(s.size),
        'Cache-Control': durable ? 'private, max-age=31536000, immutable' : 'private, no-store',
        'Content-Security-Policy': "default-src 'none'",
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return introuvable();
  }
}
