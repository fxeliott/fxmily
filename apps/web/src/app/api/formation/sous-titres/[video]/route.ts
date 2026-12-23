import { lireAccesFormation } from '@/lib/pedagogie/acces-formation';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { sousTitresDe, videoAtteinte } from '@/lib/pedagogie/sous-titres';

/**
 * GET /api/formation/sous-titres/[video]: the subtitles of a video, for a member who may watch it. The one access rule of
 * the formation first, then the rule of the video page (`videoAtteinte`). A module closed or not reached, an archive, an
 * unknown id and a video without subtitles get the SAME 404: no answer tells what exists. Asked by the page itself, to
 * this app only ; nothing about the member is written.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SANS_CACHE = { 'Cache-Control': 'private, no-store' };
const introuvable = (): Response => new Response('Not found', { status: 404, headers: SANS_CACHE });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ video: string }> },
): Promise<Response> {
  const acces = await lireAccesFormation();
  if (acces.statut === 'sans-session')
    return new Response('Unauthorized', { status: 401, headers: SANS_CACHE });
  if (acces.statut !== 'permis') return introuvable();
  const { userId, admin } = acces;
  const { video } = await params;
  if (!/^\d{1,20}$/.test(video)) return introuvable();
  try {
    if (!(await videoAtteinte(userId, admin === true, video))) return introuvable();
    const servis = await sousTitresDe(video);
    return servis ? Response.json(servis, { headers: SANS_CACHE }) : introuvable();
  } catch (err) {
    rapporterErreur('formation.sous-titres', err);
    return new Response('Unavailable', { status: 503, headers: SANS_CACHE });
  }
}
