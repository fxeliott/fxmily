import { randomUUID } from 'node:crypto';

import { ArrowLeft, ChevronRight, GraduationCap } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { auth } from '@/auth';
import { DashboardAmbient } from '@/components/dashboard/dashboard-ambient';
import { btnVariants } from '@/components/ui/btn';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import {
  listFormationAnswersForAdmin,
  type AdminFormationAnswer,
} from '@/lib/admin/formation-answers-service';
import { displayNameOf } from '@/lib/admin/reflections-service';
import { logAudit } from '@/lib/auth/audit';
import { COPY } from '@/lib/pedagogie/copy';
import {
  dernieresReponses,
  echangesPourEliott,
  fileDEliott,
  REPONSE_MAX,
  type EchangeVuDEliott,
} from '@/lib/pedagogie/reponse-eliott';
import { reponsesAllumees } from '@/lib/pedagogie/reponse-eliott-reglage';
import { cn } from '@/lib/utils';

import { PageQuiConfirme, RepondreForm } from './repondre-form';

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

/** A text of the queue or of his last answers, as the card of the list shows it. */
function pourCarte(reponse: Awaited<ReturnType<typeof dernieresReponses>>[number]) {
  return {
    ...reponse,
    memberId: reponse.userId,
    memberDisplayName: displayNameOf(reponse.user),
    createdAt: reponse.createdAt.toISOString(),
  };
}

/** Where in the formation he wrote it. A moment this page does not know yet is shown as stored. */
const MOMENTS: Readonly<Record<string, string>> = {
  avant: 'Avant le module',
  apres: 'Après le module',
  carte: 'Dans le cours',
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

/** One text of a member: who, where, when, the question he saw, his words, then what stands under them. */
function CarteReponse({
  reponse,
  children,
}: {
  reponse: Omit<AdminFormationAnswer, 'questionKey'>;
  children?: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <Link
          href={`/admin/members/${reponse.memberId}`}
          className="group inline-flex min-w-0 items-center gap-1 text-[var(--t-1)] transition-colors hover:text-[var(--acc)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--acc)]"
        >
          <span className="t-eyebrow-lg [overflow-wrap:anywhere]">{reponse.memberDisplayName}</span>
          <ChevronRight
            className="h-3.5 w-3.5 text-[var(--t-3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--acc)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </Link>
        <p className="t-cap text-[var(--t-2)]">
          {libelleMoment(reponse)}
          <time dateTime={reponse.createdAt} className="ml-2 font-mono text-[var(--t-3)]">
            {FMT_ECRIT_LE.format(new Date(reponse.createdAt))}
          </time>
        </p>
      </header>
      <p className="t-cap break-words text-[var(--t-3)]">{reponse.questionText}</p>
      <p className="t-body break-words whitespace-pre-wrap text-[var(--t-1)]">
        {reponse.answerText}
      </p>
      {children}
      <Link
        href={`/admin/formation/membres/${reponse.memberId}`}
        prefetch={false}
        className="t-cap inline-flex min-h-11 w-fit items-center text-[var(--acc)] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--acc)]"
      >
        Avant l’appel
        <span className="sr-only"> avec {reponse.memberDisplayName}</span>
      </Link>
    </Card>
  );
}

/** What he already answered under this text, every version, and his field ; folded, so the page stays a reading. */
function Echange({
  reponse,
  echange,
}: {
  reponse: { readonly id: string; readonly memberDisplayName: string };
  echange: EchangeVuDEliott | undefined;
}) {
  const mots = echange?.mots ?? [];
  const dernier = mots.at(-1);
  return (
    <>
      {dernier ? (
        <div className="rounded-control flex flex-col gap-1 border border-[var(--b-default)] bg-[var(--bg-2)] px-3 py-2">
          <p className="t-cap text-[var(--t-2)]">
            Ta réponse
            <time dateTime={dernier.le.toISOString()} className="ml-2 font-mono text-[var(--t-3)]">
              {FMT_ECRIT_LE.format(dernier.le)}
            </time>
          </p>
          <p className="t-body [overflow-wrap:anywhere] whitespace-pre-wrap text-[var(--t-1)]">
            {dernier.texte}
          </p>
          {mots.length > 1 ? (
            <details>
              <summary className="t-cap inline-flex min-h-11 cursor-pointer items-center text-[var(--t-3)]">
                Avant correction
              </summary>
              <ul className="flex flex-col gap-2">
                {mots.slice(0, -1).map((m) => (
                  <li
                    key={m.id}
                    className="t-cap break-words whitespace-pre-wrap text-[var(--t-3)]"
                  >
                    {m.texte}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
      <details>
        <summary className="t-cap inline-flex min-h-11 cursor-pointer items-center text-[var(--acc)]">
          {dernier ? 'Corriger' : 'Répondre'}
          <span className="sr-only"> à {reponse.memberDisplayName}</span>
        </summary>
        {/* One text can stand twice on this page: corrected in one place, the other field starts again from it. */}
        <RepondreForm
          key={dernier?.id}
          id={reponse.id}
          cle={randomUUID()}
          membre={reponse.memberDisplayName}
          max={REPONSE_MAX}
          mot={dernier?.texte ?? ''}
        />
      </details>
    </>
  );
}

/**
 * What members write in the formation, for the owner (A9, product decision: the owner reads them now, an AI
 * later). The twin of `/admin/reflections`: read-only, newest first, cursor in the address, one audit line per
 * display with a count and never a word of a member. While the setting is on (`reponsesAllumees`), he answers here: what
 * a member asked him comes first, the oldest first, then what he answered last, to correct it, and any other text can be
 * answered, none said to wait. Nothing marks a text by what it says (one label apart, for a sentence of the server: `libelleMoment`). A member's own address (`lien`) is shown as text: this page never links out.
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

  const allume = reponsesAllumees();
  // What members asked him and what he answered last, on the first page only ; then his words under each text shown.
  const [file, dernieres] = cursor
    ? [{ demandes: [], suite: false }, []]
    : await Promise.all([fileDEliott(), dernieresReponses()]);
  const echanges = await echangesPourEliott([
    ...new Set([...dernieres, ...page.items].map((r) => r.id)),
  ]);

  await logAudit({
    action: 'admin.formation.answers.listed',
    userId: session.user.id,
    metadata: {
      count: page.items.length,
      ...(file.demandes.length > 0 ? { demandes: file.demandes.length } : {}),
      ...(dernieres.length > 0 ? { dernieres: dernieres.length } : {}),
      ...(cursor ? { cursor } : {}),
    },
  });

  return (
    <PageQuiConfirme className="relative mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-6 px-4 py-8 lg:px-8">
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
            <span className="t-eyebrow">{allume ? 'Ton privé' : 'Lecture seule · ton privé'}</span>
          </div>
          <h1
            className="f-display h-rise text-[28px] leading-[1.05] font-medium tracking-[-0.02em] text-[var(--t-1)] sm:text-[32px]"
            style={{ fontFeatureSettings: '"ss01" 1' }}
          >
            Réponses de la formation
          </h1>
          <p className="t-body max-w-[52ch] text-[var(--t-3)]">
            Ce que les membres écrivent dans la formation, du plus récent au plus ancien, tous
            membres confondus.{' '}
            {allume
              ? 'Ce que tu réponds s’affiche dans l’app, pour ce membre seulement.'
              : 'Personne ne leur répond ici pour l’instant.'}{' '}
            Cette vue est privée&nbsp;: elle n’est jamais partagée par e-mail ni notification.
          </p>
        </div>
      </header>

      {file.demandes.length > 0 ? (
        <section className="flex flex-col gap-3" aria-labelledby="demandes-titre">
          <h2 id="demandes-titre" className="t-h2">
            Ils te demandent une réponse
          </h2>
          <ul className="flex flex-col gap-3" data-slot="admin-formation-demandes">
            {file.demandes.map(({ le, reponse: sienne }) => {
              const reponse = pourCarte(sienne);
              return (
                <li key={reponse.id}>
                  <CarteReponse reponse={reponse}>
                    <p className="t-cap text-[var(--t-2)]">
                      Demandé
                      <time
                        dateTime={le.toISOString()}
                        className="ml-2 font-mono text-[var(--t-3)]"
                      >
                        {FMT_ECRIT_LE.format(le)}
                      </time>
                    </p>
                    <RepondreForm
                      id={reponse.id}
                      cle={randomUUID()}
                      membre={reponse.memberDisplayName}
                      max={REPONSE_MAX}
                    />
                  </CarteReponse>
                </li>
              );
            })}
          </ul>
          {file.suite ? (
            <p className="t-foot text-[var(--t-4)]">
              D’autres demandes attendent, plus récentes. Elles s’affichent quand celles-ci ont ta
              réponse.
            </p>
          ) : null}
        </section>
      ) : null}

      {dernieres.length > 0 ? (
        <section className="flex flex-col gap-3" aria-labelledby="dernieres-titre">
          <h2 id="dernieres-titre" className="t-h2">
            Tes dernières réponses
          </h2>
          <ul className="flex flex-col gap-3" data-slot="admin-formation-dernieres">
            {dernieres.map((sienne) => {
              const reponse = pourCarte(sienne);
              return (
                <li key={reponse.id}>
                  <CarteReponse reponse={reponse}>
                    <Echange reponse={reponse} echange={echanges.get(reponse.id)} />
                  </CarteReponse>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {file.demandes.length + dernieres.length > 0 ? (
        <h2 className="t-h2">Toutes les réponses</h2>
      ) : null}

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
                <CarteReponse reponse={reponse}>
                  {allume ? <Echange reponse={reponse} echange={echanges.get(reponse.id)} /> : null}
                </CarteReponse>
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
    </PageQuiConfirme>
  );
}
