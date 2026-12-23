import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import {
  AfficheVideo,
  BoutonRegarder,
  LecteurDuModule,
  type VideoAffiche,
} from '@/components/pedagogie/affiche-video';
import { MinuteARevoir } from '@/components/pedagogie/porte-video';
import { EcranDeLumiere } from '@/components/pedagogie/salle-avant';
import { TitreQuiPrendLeFocus } from '@/components/pedagogie/titre-qui-prend-le-focus';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { lireChoix, suiviDe } from '@/lib/pedagogie/changer-preference';
import { COPY } from '@/lib/pedagogie/copy';
import { cleVideo } from '@/lib/pedagogie/evenements';
import { lireOuEnEst, ouEnEst } from '@/lib/pedagogie/faits';
import { minutage } from '@/lib/pedagogie/minutage';
import { MODULES, numeroAffiche, PUBLICATION, type ModuleId } from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import type { Suivi } from '@/lib/pedagogie/traces';
import { etapesDuModule, replayDuModule, videoDuModule } from '@/lib/pedagogie/vue-parcours';

/** A second written in digits only: never « -5 », « 9.5 », « 1e3 » nor « 0x10 ». */
const EN_CHIFFRES = /^\d+$/;

/** The start asked by `a`: a second of the video, at most its length ; anything else is ignored (null). */
function departLu(a: string | string[] | undefined, dureeSec: number): number | null {
  const depart = typeof a === 'string' && EN_CHIFFRES.test(a) ? Number(a) : null;
  return depart !== null && depart <= dureeSec ? depart : null;
}

/**
 * The video of a module at a minute, `/formation/video/<module>?v=<vimeoId>&a=<seconds>`, reached from the
 * minute of a correction (`lienVideo`: the end of the module, the reviews), when the module screen mounts no player
 * any more. Gate first (E10): a closed formation does not exist for a member, before the URL is read. Then a published
 * module, reached (its video step open or done ; otherwise back to the formation ; the owner opens them all, his view
 * before a call leads to the minute a member missed), `v` one of its principal videos or, once its cards are reached, a
 * replay joined to it (never followed) (otherwise `notFound()`), `a` taken only in digits and within its length (otherwise ignored: the video starts at its
 * beginning, without the line of its minute). His choice of tracking is read as the formation page reads it: refused,
 * no message to Vimeo at all, the start rides in the address (`#t=`). Nothing starts by itself: the player comes at
 * his touch. Only texts already in COPY. No metadata, as the home.
 */
export default async function VideoDuModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ module: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { userId, admin } = await accesFormation();
  const { module } = await params;
  if (!(MODULES as readonly string[]).includes(module)) notFound();
  const id = module as ModuleId;
  if (!PUBLICATION.has(id)) notFound();
  const { v, a } = await searchParams;
  // A replay is opened by the passage of a card, so with the cards, never before them.
  const replay = typeof v === 'string' ? replayDuModule(id, v) : null;
  let atteint = false;
  let suivi: Suivi = 0;
  try {
    const [lu, choix] = await Promise.all([lireOuEnEst(userId), lireChoix(userId)]);
    const etapes = etapesDuModule(id, ouEnEst(lu, new Date()));
    atteint = etapes.some((e) => e.type === (replay ? 'carte' : 'video') && e.etat !== 'fermee');
    // A replay is never followed: what is traced of a member is the videos of his path, nothing more.
    suivi = replay ? 0 : await suiviDe(userId, choix);
  } catch (err) {
    // The barrier of the home and of the card screen: reported by its name, the page fails on an error that carries
    // nothing of the member.
    rapporterErreur('formation.video', err);
    throw new Error('formation.video');
  }
  // A video he has not reached yet is not served by another door (outside the try: a redirect is thrown).
  if (!atteint && !admin) redirect('/formation');
  const video = replay ?? (typeof v === 'string' ? videoDuModule(id, v) : null);
  if (!video) notFound();
  const depart = departLu(a, video.dureeSec);
  const lue: VideoAffiche = {
    vimeoId: video.vimeoId,
    duree: video.duree,
    cleVideo: cleVideo(id, video),
    // Never his resume here: the link asked for a minute, or for the beginning.
    dernierePosition: null,
    suivi,
    ...(depart === null ? {} : { depart }),
  };
  const numero = numeroAffiche(id);
  return (
    <main className="fx-page">
      {/* The full width of the end of the module (`fx-fin`), where he comes from: never the module screen's grid. */}
      <section className="fx-fin fx-av-page" aria-labelledby="video-titre">
        <TitreQuiPrendLeFocus id="video-titre" className="fx-titre">
          {COPY['lecteur.titre'].replace('{n}', () => String(numero))}
        </TitreQuiPrendLeFocus>
        <LecteurDuModule videos={[lue]} numero={numero}>
          {depart === null ? null : (
            <p className="fx-chiffre">
              <MinuteARevoir debutMs={depart * 1000} />
            </p>
          )}
          {/* The screen of the room, still: its light stands at the minute his correction asked for. */}
          <AfficheVideo
            couverture={
              <EcranDeLumiere
                part={(depart ?? 0) / video.dureeSec}
                minute={depart ? minutage(depart * 1000) : undefined}
              />
            }
          />
          {/* « Regarder la vidéo », filled: the one gesture of the page ; under it, what loads from Vimeo. */}
          <BoutonRegarder />
        </LecteurDuModule>
        <p>
          <Link className="fx-lien-minute" href="/formation">
            {COPY['formation.retour']}
          </Link>
        </p>
      </section>
    </main>
  );
}
