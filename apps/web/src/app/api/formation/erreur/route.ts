import { db } from '@/lib/db';
import { lireAccesFormation } from '@/lib/pedagogie/acces-formation';
import { SIGNAUX_PAR_HEURE, classeAppareil } from '@/lib/pedagogie/erreurs-appareil';
// The class of `token-bucket-core.ts`, through its server-only facade (the core's own rule: only the proxy imports it).
import { TokenBucketLimiter } from '@/lib/rate-limit/token-bucket';

/**
 * POST /api/formation/erreur : one browser error of the formation, counted. The screen
 * sends an empty request (`components/pedagogie/garde-erreurs.tsx`, at most one per page load); this adds one to the
 * count of the Paris day and of the device class, in `formation_erreurs_appareil`, and nothing else.
 *
 * Order, and nothing before it: the one access rule of the formation, as every route (acces-formation.ts, E10: 401
 * without the session of an active member, 404 while the formation is closed to him); the same origin only, as
 * /formation/geste checks it; the class of the device, read by the server from the `user-agent` (400 without one);
 * the member's own bucket, in memory and keyed by his id, which is never written anywhere (429 once spent). Then one
 * statement, `INSERT ... ON CONFLICT DO UPDATE`, atomic under concurrent errors. The body is never read: no error
 * text reaches the server, and none is kept. Every answer is `private, no-store`, without a body.
 */

export const dynamic = 'force-dynamic';

const PRIVE = { 'Cache-Control': 'private, no-store' } as const;
/** Every answer, a refusal or the 204 of a counted error: no body. */
const vide = (status: number): Response => new Response(null, { status, headers: PRIVE });

/** Its own bucket (never a limiter of another surface): `SIGNAUX_PAR_HEURE` at once, refilled over an hour. */
const limiteur = new TokenBucketLimiter({
  bucketSize: SIGNAUX_PAR_HEURE,
  refillRate: SIGNAUX_PAR_HEURE / 3600,
  maxKeys: 1000,
});

/**
 * The Paris day of the count, `YYYY-MM-DD` (a Swedish date is written that way). Computed here and not by the
 * check-in's `localDateOf`: the formation never imports a frozen score surface (`learning-isolation.test.ts`).
 */
const JOUR_DE_PARIS = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });

export async function POST(req: Request): Promise<Response> {
  const acces = await lireAccesFormation();
  if (acces.statut !== 'permis') return vide(acces.statut === 'sans-session' ? 401 : 404);
  const origine = req.headers.get('origin');
  const transmis = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const hote = transmis || req.headers.get('host');
  if (!origine || !hote || !URL.canParse(origine) || new URL(origine).host !== hote)
    return vide(403);
  const classe = classeAppareil(req.headers.get('user-agent'));
  if (!classe) return vide(400);
  if (!limiteur.consume(acces.userId).allowed) return vide(429);
  const jour = JOUR_DE_PARIS.format(new Date());
  await db.$executeRaw`INSERT INTO "formation_erreurs_appareil" ("jour", "classe", "compte")
    VALUES (${jour}::date, ${classe}, 1)
    ON CONFLICT ("jour", "classe") DO UPDATE SET "compte" = "formation_erreurs_appareil"."compte" + 1`;
  return vide(204);
}
