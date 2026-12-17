import { ArrowLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { auth } from '@/auth';
import { DashboardAmbient } from '@/components/dashboard/dashboard-ambient';
import { Card } from '@/components/ui/card';
import { Pill } from '@/components/ui/pill';
import {
  lireAvantAppel,
  type AvantAppel,
  type LectureVue,
  type ModuleVu,
  type PointVu,
  type PreuveVue,
} from '@/lib/admin/avant-appel-service';
import { logAudit } from '@/lib/auth/audit';
import type { Genre } from '@/lib/pedagogie/avant-appel';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import type { TypeEtape } from '@/lib/pedagogie/parcours';

export const metadata = {
  title: 'Avant l’appel · Admin',
};

export const dynamic = 'force-dynamic';

const INSECABLE = String.fromCodePoint(0xa0);
/** The French spaces that never break a line: before « : », « ? » and inside the quotes. Our words only, never his. */
const fr = (texte: string) =>
  texte.replace(/ (?=[:?»%])/g, INSECABLE).replace(/« /g, `«${INSECABLE}`);

const FMT_LE = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
});

const ETAPES: Readonly<Record<TypeEtape, string>> = {
  video: 'Vidéo',
  carte: 'Cours écrit',
  'auto-evaluation': 'Auto-évaluation',
  'question-libre': 'Question libre',
  'test-de-notion': 'Test',
  'compte-rendu': 'Compte rendu',
};

/**
 * What each sign is called, and the question to ask him: the reasoning before the correction, never a reproach. The
 * references are the parts of the teaching method each question comes from.
 */
const SIGNES: Readonly<Record<Genre, { readonly nom: string; readonly question: string }>> = {
  // 13.7, 13.10, 15 C4
  'sur-et-faux': {
    nom: 'Sûr, et faux',
    question: 'Qu’est-ce qui te rend sûr de cette réponse ? Explique-moi ton raisonnement.',
  },
  // 13.7, 13.8
  'meme-idee': {
    nom: 'Deux fois la même idée fausse',
    question: 'D’où te vient cette idée ? Donne-moi un cas où elle ne tient plus.',
  },
  // 13.6
  'pas-compris': {
    nom: 'Il a dit « Pas compris »',
    question: 'À quel moment tu décroches ? Dis-le avec tes mots, ou dessine-le.',
  },
  // 13.10
  'pas-d-accord': {
    nom: 'Il a dit « Pas d’accord »',
    question: 'Argumente : pourquoi ta réponse tient, selon toi ?',
  },
  // 13.7
  'juste-en-devinant': {
    nom: 'Juste, en devinant',
    question: 'Pourquoi cette réponse est la bonne ? Explique-moi le mécanisme.',
  },
  // 13.8
  retombe: {
    nom: 'Le point retombe',
    question: 'Repars du principe : comment tu reconstruis ce point ?',
  },
  // 14.6
  'trop-vite': {
    nom: 'Il a dit « Trop vite », plus d’une fois',
    question: 'Refais cette question devant moi, sans te presser : que regardes-tu en premier ?',
  },
  // 13.7
  'pas-encore': {
    nom: 'Raté, pas encore repris',
    question:
      'Qu’est-ce qui te paraît juste dans ta réponse ? Explique-moi ton raisonnement, pas à pas.',
  },
  // 13.1, 13.6, 13.8
  'vu-pas-compris': {
    nom: 'Vu, mais pas compris',
    question: 'Redis-moi ce point comme si j’étais débutant, à l’oral ou en dessin.',
  },
  // 13.7
  'passe-sans-lire': {
    nom: 'Passé vite',
    question: 'Pourquoi ce passage compte, selon toi ?',
  },
  // 13.1, 13.6
  revient: {
    nom: 'Revient au même endroit',
    question: 'Qu’est-ce que tu cherches quand tu reviens ici ?',
  },
  // 13.1, 13.6
  remonte: {
    nom: 'Remonte dans cette carte',
    question: 'Qu’est-ce que tu cherches quand tu remontes dans cette carte ?',
  },
  // 13.7
  'une-fois': {
    nom: 'Raté une fois, pas encore repris',
    question: 'Raconte-moi comment tu as choisi cette réponse.',
  },
};
/** The points of a module shown at once, the most useful ; the others wait behind one touch. */
const POINTS_MONTRES = 5;
// 13.12
const QUESTION_ARRET = 'Qu’est-ce qui t’aiderait à reprendre ?';

/** `m:ss` or `h:mm:ss`, as the corrections write a minute (their own `minutage` lives in a browser file). */
function minute(secondes: number): string {
  const s = Math.floor(secondes);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const s = (n: number) => (n > 1 ? 's' : '');

function ditLecture(f: LectureVue): string {
  const titre = f.titre ?? 'Carte';
  switch (f.type) {
    case 'tout-vu':
      return f.video
        ? 'Cartes lues jusqu’au bout, vidéo vue en entier.'
        : 'Cartes lues jusqu’au bout.';
    case 'carte-survolee':
      return `${titre} : ${f.atteints} partie${s(f.atteints)} vue${s(f.atteints)} sur ${f.total}.`;
    case 'carte-vite':
      return f.atteints === f.total
        ? `${titre} : ${f.total} partie${s(f.total)} en ${Math.round(f.visibleMs / 1000)} s, jusqu’en bas.`
        : `${titre} : ${f.atteints} partie${s(f.atteints)} sur ${f.total} en ${Math.round(f.visibleMs / 1000)} s.`;
    case 'video-survolee':
      return `Vidéo : ${Math.floor(f.part * 100)} % vue ici, ${f.sautsAvant} passages sautés.`;
    case 'passage':
      return `Vidéo, de ${minute(f.debutSec)} à ${minute(f.finSec)} : vu ${f.fois} fois.`;
    case 'remontees':
      return `${titre} : remonté ${f.remontees} fois, en l’ouvrant ${f.visites} fois.`;
  }
}

function ditArret(arret: NonNullable<AvantAppel['arret']>): string {
  const ou = arret.etape ? ETAPES[arret.etape] : 'Retour de séance';
  return `Module ${arret.numero} · ${ou}${arret.carte ? ` · ${arret.carte}` : ''}`;
}

function ditEtape(m: ModuleVu, e: ModuleVu['etapes'][number]): string {
  const compte =
    e.type === 'carte' && m.cartes.total > 0
      ? `${m.cartes.lues} cartes sur ${m.cartes.total}`
      : e.faite
        ? 'faite'
        : 'à faire';
  return `${ETAPES[e.type]} : ${compte}`;
}

const LIEN =
  'text-[var(--acc)] underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--acc)]';

function Preuve({ preuve }: { preuve: PreuveVue }) {
  const details = [
    preuve.certitude ? COPY[`certitude.${preuve.certitude}` as CleCopy] : 'Certitude non donnée',
    ...(preuve.raison ? [COPY[`raison.${preuve.raison}` as CleCopy]] : []),
    preuve.reussie ? 'Juste' : 'Faux',
  ];
  return (
    <li className="flex flex-col gap-1 border-l border-[var(--b-default)] pl-3">
      <p className="t-cap break-words text-[var(--t-2)]">
        {preuve.enonce ??
          (preuve.changee
            ? 'Cette question a changé depuis sa réponse.'
            : 'Cette question n’est plus dans le cours.')}
      </p>
      <p className="t-body break-words text-[var(--t-1)]">
        {fr('Sa réponse : ')}
        {preuve.choix ?? 'non gardée'}
      </p>
      <p className="t-cap text-[var(--t-3)]">
        {details.join(' · ')}
        {' · '}
        <time dateTime={preuve.le} className="font-mono">
          {FMT_LE.format(new Date(preuve.le))}
        </time>
        {preuve.video ? (
          <>
            {' · '}
            {preuve.video.href ? (
              <Link href={preuve.video.href} prefetch={false} className={LIEN}>
                Vidéo, à {minute(preuve.video.debutMs / 1000)}
              </Link>
            ) : (
              <>Vidéo, à {minute(preuve.video.debutMs / 1000)}</>
            )}
          </>
        ) : null}
      </p>
    </li>
  );
}

function PointDuCours({ point }: { point: PointVu }) {
  return (
    <li>
      <Card className="flex flex-col gap-4 p-4">
        <h3 className="t-eyebrow-lg [overflow-wrap:anywhere] text-[var(--t-1)]">
          {point.carte ? (
            <Link href={point.carte.href} prefetch={false} className={LIEN}>
              {point.carte.titre}
            </Link>
          ) : (
            'Point du cours'
          )}
        </h3>
        {point.signaux.map((signe) => (
          <section key={signe.genre} className="flex flex-col gap-2">
            <Pill tone="mute" className="h-auto w-fit py-1 normal-case">
              {fr(SIGNES[signe.genre].nom)}
            </Pill>
            {signe.lectures.map((f, i) => {
              const texte = fr(ditLecture(f));
              return (
                <p key={`${i}-${texte}`} className="t-cap break-words text-[var(--t-2)]">
                  {f.href ? (
                    <Link href={f.href} prefetch={false} className={LIEN}>
                      {texte}
                    </Link>
                  ) : (
                    texte
                  )}
                </p>
              );
            })}
            <p className="t-body text-[var(--t-1)]">
              <span className="text-[var(--t-3)]">{fr('À lui demander : ')}</span>
              {fr(SIGNES[signe.genre].question)}
            </p>
          </section>
        ))}
        <section className="flex flex-col gap-2">
          <p className="t-cap text-[var(--t-3)]">{fr('Ses réponses :')}</p>
          <ul className="flex flex-col gap-3">
            {point.preuves.map((p) => (
              <Preuve key={p.id} preuve={p} />
            ))}
          </ul>
        </section>
      </Card>
    </li>
  );
}

function Points({ points }: { points: readonly PointVu[] }) {
  return (
    <ul className="flex flex-col gap-3" data-slot="avant-appel-points">
      {points.map((p) => (
        <PointDuCours key={p.notionId} point={p} />
      ))}
    </ul>
  );
}

function Volet({ titre, points }: { titre: string; points: readonly PointVu[] }) {
  return (
    <details className="flex flex-col gap-3">
      <summary className="t-body flex min-h-11 w-fit cursor-pointer items-center text-[var(--acc)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--acc)]">
        {titre}
      </summary>
      <Points points={points} />
    </details>
  );
}

/** The points of a module: the signs first, five shown, then the ones missed once, which stand apart and folded. */
function PointsDuModule({ points }: { points: readonly PointVu[] }) {
  const uneFois = points.filter((p) => p.signaux.every((x) => x.genre === 'une-fois'));
  const signales = points.filter((p) => !uneFois.includes(p));
  const n = uneFois.length;
  return (
    <>
      {signales.length > 0 ? <Points points={signales.slice(0, POINTS_MONTRES)} /> : null}
      {signales.length > POINTS_MONTRES ? (
        <Volet
          titre={`Voir les autres points (${signales.length - POINTS_MONTRES})`}
          points={signales.slice(POINTS_MONTRES)}
        />
      ) : null}
      {n > 0 ? (
        <Volet
          titre={`${n} point${s(n)} raté${s(n)} une fois, pas encore repris`}
          points={uneFois}
        />
      ) : null}
    </>
  );
}

/**
 * One member before a call, for the owner: where he is, then, module by module, the points of the course to take up
 * with him, each with its proof and a question to ask. The twin of `/admin/formation/reponses`: the same gate, read
 * only, one audit line per display with ids alone. No score, no rank, no comparison between members, no red ; no
 * text he wrote ; without his consent, nothing of his reading.
 */
export default async function AdminAvantAppelPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.role !== 'admin' || session.user.status !== 'active') {
    redirect('/login');
  }

  const { id } = await params;
  // Ids are cuids: anything else never reaches the base (as the cursor of the answers).
  const vue = /^[a-z0-9]{20,40}$/i.test(id) ? await lireAvantAppel(id) : null;
  if (!vue) notFound();

  await logAudit({
    action: 'admin.formation.member.viewed',
    userId: session.user.id,
    metadata: { memberId: id },
  });

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-6 px-4 py-8 lg:px-8">
      <DashboardAmbient />
      <header className="relative flex flex-col gap-4">
        <Link
          href="/admin/formation/reponses"
          className="inline-flex w-fit items-center gap-1.5 text-[12px] text-[var(--t-3)] transition-colors hover:text-[var(--t-1)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          Réponses de la formation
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
            Avant l’appel
          </h1>
          <Link
            href={`/admin/members/${vue.membre.id}`}
            className="group inline-flex w-fit min-w-0 items-center gap-1 text-[var(--t-1)] transition-colors hover:text-[var(--acc)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--acc)]"
          >
            <span className="t-eyebrow-lg [overflow-wrap:anywhere]">{vue.membre.nom}</span>
            <ChevronRight
              className="h-3.5 w-3.5 text-[var(--t-3)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </Link>
          <p className="t-body max-w-[52ch] text-[var(--t-3)]">
            Les points du cours à reprendre avec lui, les plus utiles d’abord. Chaque point est un
            sujet d’appel, jamais une note.
          </p>
        </div>
      </header>

      <Card className="relative flex flex-col gap-2 p-4">
        <h2 className="t-eyebrow-lg text-[var(--t-1)]">Où il en est</h2>
        {vue.commence ? null : (
          <p className="t-body text-[var(--t-2)]">Il n’a pas encore commencé la formation.</p>
        )}
        {vue.derniereActivite ? (
          <p className="t-body text-[var(--t-2)]">
            {fr('Dernière activité : ')}
            <time dateTime={vue.derniereActivite} className="font-mono">
              {FMT_LE.format(new Date(vue.derniereActivite))}
            </time>
          </p>
        ) : null}
        {vue.arret ? (
          <div className="flex flex-col gap-1">
            <p className="t-body text-[var(--t-2)]">
              {fr('Arrêt en route : ')}
              {ditArret(vue.arret)}
            </p>
            <p className="t-body text-[var(--t-1)]">
              <span className="text-[var(--t-3)]">{fr('À lui demander : ')}</span>
              {fr(QUESTION_ARRET)}
            </p>
          </div>
        ) : null}
        <p className="t-body text-[var(--t-2)]">
          {fr(
            vue.suivi
              ? 'Il a accepté le suivi : sa lecture compte dans les points.'
              : 'Il n’a pas accepté le suivi : rien sur sa lecture.',
          )}
        </p>
      </Card>

      {vue.modules.map((m) => (
        <section key={m.id} className="relative flex flex-col gap-3">
          <h2 className="t-eyebrow-lg text-[var(--t-1)]">
            Module {m.numero} · {m.nom}
          </h2>
          <p className="t-cap text-[var(--t-3)]">
            {m.etapes.map((e) => fr(ditEtape(m, e))).join(' · ')}
          </p>
          {m.points.length === 0 ? (
            <p className="t-body text-[var(--t-2)]">
              Rien à reprendre sur ce module pour l’instant.
            </p>
          ) : (
            <PointsDuModule points={m.points} />
          )}
        </section>
      ))}
    </main>
  );
}
