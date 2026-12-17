import { ArrowLeft, ChevronRight, GraduationCap } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { auth } from '@/auth';
import { DashboardAmbient } from '@/components/dashboard/dashboard-ambient';
import { btnVariants } from '@/components/ui/btn';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { listFormationAnswersForAdmin } from '@/lib/admin/formation-answers-service';
import { logAudit } from '@/lib/auth/audit';
import { COPY } from '@/lib/pedagogie/copy';
import { cn } from '@/lib/utils';

export const metadata = {
  title: 'Réponses de la formation · Admin',
};

export const dynamic = 'force-dynamic';

const ICI = '/admin/formation/reponses';

/** Ids are cuids: anything else degrades to the first page, never reaches the Prisma cursor (as `admin/reflections`). */
function parseCursor(value: string | undefined): string | undefined {
  return value && /^[a-z0-9]{20,40}$/i.test(value) ? value : undefined;
}

const FMT_ECRIT_LE = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
});

/** Where in the formation he wrote it. A moment this page does not know yet is shown as stored. */
const MOMENTS: Readonly<Record<string, string>> = {
  avant: 'Avant le module',
  apres: 'Après le module',
  carte: 'Dans le cours',
  'si-alors': 'Phrase « si... alors »',
  lettre: 'Lettre à lui-même',
  seance: 'Après une séance',
  lien: 'Lien vers son graphique',
};

/**
 * After a session he may touch « Pas encore tradé » : the server stores that sentence as the answer, and the page says
 * a button was touched. Known limit, accepted: a member who TYPES exactly that sentence is stored the same way and is
 * shown the same way (same words, same meaning ; telling them apart would take a new column). Compared with the
 * sentence of the day: rewording `seance.pas-encore.reponse` would drop the label on the rows already stored.
 */
function libelleMoment(reponse: { moment: string; answerText: string }): string {
  if (reponse.moment === 'seance' && reponse.answerText === COPY['seance.pas-encore.reponse']) {
    return `${MOMENTS.seance} · bouton touché`;
  }
  return MOMENTS[reponse.moment] ?? reponse.moment;
}

/**
 * What members write in the formation, for the owner (A9, product decision: the owner reads them now, an AI
 * later). The twin of `/admin/reflections`: read-only, newest first, cursor in the address, one audit line per
 * display with a count and never a word of a member. Nothing here answers a member, and nothing marks a text by what
 * it says (one label apart, for a sentence of the server: `libelleMoment`). A member's own address (`lien`) is shown as text: this page never links out.
 */
export default async function AdminFormationAnswersPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const session = await auth();
  // The proxy already refuses a non-active account ; locked here too, as health, system and cards (defense in depth).
  if (!session?.user || session.user.role !== 'admin' || session.user.status !== 'active') {
    redirect('/login');
  }

  const cursor = parseCursor((await searchParams).cursor);

  // As the twin: a stale cursor gives an empty page (the dead end below) ; a read that fails WITH a cursor goes back to
  // the first page ; a real failure of the base, without a cursor, surfaces instead of looping on this address.
  let page: Awaited<ReturnType<typeof listFormationAnswersForAdmin>> | null = null;
  try {
    page = await listFormationAnswersForAdmin({ limit: 50, cursor });
  } catch (err) {
    if (!cursor) throw err;
  }
  if (page === null) redirect(ICI);

  await logAudit({
    action: 'admin.formation.answers.listed',
    userId: session.user.id,
    metadata: { count: page.items.length, ...(cursor ? { cursor } : {}) },
  });

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-6 px-4 py-8 lg:px-8">
      <DashboardAmbient />
      <header className="relative flex flex-col gap-4">
        <Link
          href="/admin"
          className="inline-flex w-fit items-center gap-1.5 text-[12px] text-[var(--t-3)] transition-colors hover:text-[var(--t-1)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          Console
        </Link>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <Pill tone="acc">ADMIN</Pill>
            <span className="t-eyebrow">Lecture seule · ton privé</span>
          </div>
          <h1
            className="f-display h-rise text-[28px] leading-[1.05] font-medium tracking-[-0.02em] text-[var(--t-1)] sm:text-[32px]"
            style={{ fontFeatureSettings: '"ss01" 1' }}
          >
            Réponses de la formation
          </h1>
          <p className="t-body max-w-[52ch] text-[var(--t-3)]">
            Ce que les membres écrivent dans la formation, du plus récent au plus ancien, tous
            membres confondus. Personne ne leur répond ici pour l’instant. Cette vue est
            privée&nbsp;: elle n’est jamais partagée par e-mail ni notification.
          </p>
        </div>
      </header>

      {page.items.length === 0 ? (
        <Card primary className="py-2">
          <EmptyState
            icon={GraduationCap}
            headline={cursor ? 'Fin de la liste.' : 'Aucune réponse pour le moment.'}
            lead={
              cursor
                ? 'Tu as atteint le bas du fil des réponses.'
                : 'Les réponses des membres apparaîtront ici dès qu’un premier texte sera envoyé dans la formation.'
            }
            {...(cursor ? { ctaPrimary: <>Revenir au début</>, ctaHref: ICI } : {})}
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-3" data-slot="admin-formation-answers-list">
            {page.items.map((reponse) => (
              <li key={reponse.id}>
                <Card className="flex flex-col gap-3 p-4">
                  <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <Link
                      href={`/admin/members/${reponse.memberId}`}
                      className="group inline-flex min-w-0 items-center gap-1 text-[var(--t-1)] transition-colors hover:text-[var(--acc)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--acc)]"
                    >
                      <span className="t-eyebrow-lg [overflow-wrap:anywhere]">
                        {reponse.memberDisplayName}
                      </span>
                      <ChevronRight
                        className="h-3.5 w-3.5 text-[var(--t-3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--acc)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </Link>
                    <p className="t-cap text-[var(--t-2)]">
                      {libelleMoment(reponse)}
                      <time
                        dateTime={reponse.createdAt}
                        className="ml-2 font-mono text-[var(--t-3)]"
                      >
                        {FMT_ECRIT_LE.format(new Date(reponse.createdAt))}
                      </time>
                    </p>
                  </header>
                  <p className="t-cap break-words text-[var(--t-3)]">{reponse.questionText}</p>
                  <p className="t-body break-words whitespace-pre-wrap text-[var(--t-1)]">
                    {reponse.answerText}
                  </p>
                  <Link
                    href={`/admin/formation/membres/${reponse.memberId}`}
                    prefetch={false}
                    className="t-cap inline-flex min-h-11 w-fit items-center text-[var(--acc)] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--acc)]"
                  >
                    Avant l’appel
                    <span className="sr-only"> avec {reponse.memberDisplayName}</span>
                  </Link>
                </Card>
              </li>
            ))}
          </ul>

          <footer className="flex flex-col items-center gap-3 border-t border-[var(--b-subtle)] pt-2">
            {page.nextCursor ? (
              <Link
                href={`${ICI}?cursor=${page.nextCursor}`}
                prefetch={false}
                className={cn(btnVariants({ kind: 'ghost', size: 'm' }))}
              >
                Voir les réponses plus anciennes
              </Link>
            ) : null}
            <p className="t-foot text-center text-[var(--t-4)]">
              Affichage de {page.items.length} réponse{page.items.length > 1 ? 's' : ''}
              {cursor ? (
                <>
                  {' · '}
                  <Link href={ICI} className="underline hover:text-[var(--t-2)]">
                    revenir au début
                  </Link>
                </>
              ) : null}
            </p>
          </footer>
        </div>
      )}
    </main>
  );
}
