import 'server-only';

import { revalidatePath } from 'next/cache';

import { db } from '@/lib/db';
import { safeFreeText } from '@/lib/text/safe';

import {
  aCompteRendu,
  APRES_MAX,
  CHAMP_APRES,
  champ,
  cleCompteRendu,
  ISSUES,
  jugerTexte,
  MOMENT_APRES,
  MOMENT_ISSUE,
  RUBRIQUES_AVANT,
  RUBRIQUE_MAX,
  VERSION_GRILLE,
  type Avant,
  type ChampRefuse,
  type Issue,
} from './compte-rendu';
import { COPY } from './copy';
import { bienFormer, niveauAlerte, type NiveauAlerte } from './detection';
import { cleDerivee } from './empreinte';
import { EvenementSchema } from './evenements';
import { faitsDuMembre } from './faits';
import { envoiTexteRefuse } from './limite-textes';
import { rangerGains } from './maitrises-ecriture';
import type { ModuleId } from './parcours';
import { rapporterErreur, signalerInjection } from './rapport-erreur';
import { etapeFermeeDans } from './unite-ouverte';

/**
 * The server of the replay report: what the page reads, what its two sends write. Judged like every write of
 * the formation (actions.ts): the member is the one of the session, never a field received ; the step is open on his
 * facts (`etapeFermeeDans`, the same function as the other steps) ; the texts go through `safeFreeText`, the crisis
 * detector reads them, the bound of text sends holds ; a failure of the base is reported and answered `unknown`.
 *
 * Idempotent by its keys, never by a token of the browser: one sealed « avant » per member and module
 * (`training_ex_antes` unique `(user_id, ex_ante_key)`), one « après » (`formation_free_answers` unique), and a completion
 * whose event key is derived from the member and the step, so a double click, a back button or a resend after a lost
 * answer writes nothing twice ; the SAME text sent again answers ok, another text `already_answered`.
 * The tracking setting is never read: depositing works whatever he chose, like the free question.
 */

export type ResultatCompteRendu =
  | { readonly ok: true; readonly crisisLevel?: NiveauAlerte }
  | {
      readonly ok: false;
      readonly error:
        | 'invalid_input'
        | 'unknown_item'
        | 'step_closed'
        | 'needs_before'
        | 'already_answered'
        | 'rate_limited'
        | 'unknown';
      readonly champs?: readonly ChampRefuse[];
      readonly crisisLevel?: NiveauAlerte;
    };

export type CompteRenduLu = {
  readonly avant: Avant | null;
  readonly scelleLe: Date | null;
  readonly apres: string | null;
  readonly issue: Issue | null;
  /** The crisis level of what the page shows again: a reload or a visit the next day shows the help with it. */
  readonly niveau: NiveauAlerte | null;
};

const PORTEE = 'formation.compte_rendu';
const nettoyer = (t: string) => safeFreeText(bienFormer(t));
const estP2002 = (err: unknown) => (err as { code?: unknown } | null)?.code === 'P2002';

/** His report of one module, read for the member of the session: the sealed « avant », then the « après ». */
export async function lireCompteRendu(userId: string, module: ModuleId): Promise<CompteRenduLu> {
  const cle = cleCompteRendu(module);
  const [scelle, ecrites] = await Promise.all([
    db.trainingExAnte.findUnique({
      where: { userId_exAnteKey: { userId, exAnteKey: cle } },
      select: { rubrics: true, sealedAt: true },
    }),
    db.formationFreeAnswer.findMany({
      where: { userId, questionKey: cle },
      select: { moment: true, answerText: true },
    }),
  ]);
  const de = (moment: string) => ecrites.find((e) => e.moment === moment)?.answerText ?? null;
  const issue = de(MOMENT_ISSUE);
  const avant = scelle ? lireAvant(scelle.rubrics) : null;
  const apres = de(MOMENT_APRES);
  return {
    avant,
    scelleLe: scelle?.sealedAt ?? null,
    apres,
    issue: (ISSUES as readonly string[]).includes(issue ?? '') ? (issue as Issue) : null,
    niveau: niveauAlerte(...Object.values(avant ?? {}), apres ?? ''),
  };
}

/** The rubrics as stored, each a string (a malformed row reads empty, never throws). */
function lireAvant(rubrics: unknown): Avant {
  const r = (rubrics ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    RUBRIQUES_AVANT.map((id) => [id, typeof r[id] === 'string' ? r[id] : '']),
  ) as Avant;
}

const avecNiveau = (r: ResultatCompteRendu, niveau: NiveauAlerte | null): ResultatCompteRendu =>
  niveau ? { ...r, crisisLevel: niveau } : r;

/**
 * The common gate of both sends, in this order: the bound of text sends (before any read), a module whose chain holds a
 * report, the crisis level of every text received (it travels on every outcome), the fields, then his facts.
 */
async function porte(
  userId: string,
  fd: FormData,
  textes: readonly string[],
  champs: () => readonly ChampRefuse[],
): Promise<
  | { readonly refus: ResultatCompteRendu }
  | { readonly refus: null; readonly module: ModuleId; readonly niveau: NiveauAlerte | null }
> {
  const bruts = textes.map((t) => t.slice(0, 4 * APRES_MAX));
  const niveau = niveauAlerte(...bruts, ...bruts.map(nettoyer));
  if (envoiTexteRefuse(userId))
    return { refus: avecNiveau({ ok: false, error: 'rate_limited' }, niveau) };
  const slug = champ(fd, 'module');
  if (!aCompteRendu(slug))
    return { refus: avecNiveau({ ok: false, error: 'unknown_item' }, niveau) };
  const refuses = champs();
  if (refuses.length > 0)
    return { refus: avecNiveau({ ok: false, error: 'invalid_input', champs: refuses }, niveau) };
  try {
    if (etapeFermeeDans(await faitsDuMembre(userId), slug, 'compte-rendu'))
      return { refus: avecNiveau({ ok: false, error: 'step_closed' }, niveau) };
  } catch (err) {
    rapporterErreur(PORTEE, err);
    return { refus: avecNiveau({ ok: false, error: 'unknown' }, niveau) };
  }
  return { refus: null, module: slug, niveau };
}

/** « Avant »: the six rubrics, sealed by the server, never replaced. It does not complete the step. */
export async function deposerAvant(userId: string, fd: FormData): Promise<ResultatCompteRendu> {
  const bruts = RUBRIQUES_AVANT.map((id) => champ(fd, id));
  const juges = RUBRIQUES_AVANT.map((id, i) => jugerTexte(id, bruts[i]!, RUBRIQUE_MAX, nettoyer));
  const p = await porte(userId, fd, bruts, () =>
    juges.filter((j): j is ChampRefuse => 'champ' in j),
  );
  if (p.refus) return p.refus;
  const rubrics = Object.fromEntries(
    RUBRIQUES_AVANT.map((id, i) => [id, (juges[i] as { texte: string }).texte]),
  ) as Avant;
  const cle = cleCompteRendu(p.module);
  try {
    await db.trainingExAnte.create({
      data: {
        userId,
        exAnteKey: cle,
        exerciseRef: null,
        instrumentVersion: VERSION_GRILLE,
        rubrics,
      },
    });
  } catch (err) {
    if (!estP2002(err)) {
      rapporterErreur(PORTEE, err);
      return avecNiveau({ ok: false, error: 'unknown' }, p.niveau);
    }
    // Sealed already: his own send again (same rubrics) is ok ; another text stays refused, never written over.
    const deja = await lireOuNull(() =>
      db.trainingExAnte.findUnique({
        where: { userId_exAnteKey: { userId, exAnteKey: cle } },
        select: { rubrics: true },
      }),
    );
    const meme =
      deja !== null &&
      deja !== undefined &&
      RUBRIQUES_AVANT.every((id) => lireAvant(deja.rubrics)[id] === rubrics[id]);
    if (!meme) return avecNiveau({ ok: false, error: 'already_answered' }, p.niveau);
  }
  signalerInjection([...bruts, ...Object.values(rubrics)]);
  revalidatePath('/formation', 'layout');
  return avecNiveau({ ok: true }, p.niveau);
}

/**
 * « Après »: what he keeps from it, and the outcome if he gives it, written with the completion of the step in one
 * transaction. Refused while no « avant » is sealed for this module.
 */
export async function deposerApres(userId: string, fd: FormData): Promise<ResultatCompteRendu> {
  const brut = champ(fd, CHAMP_APRES);
  const jugee = jugerTexte(CHAMP_APRES, brut, APRES_MAX, nettoyer);
  const issueBrute = champ(fd, 'issue');
  const issue = issueBrute === '' ? null : issueBrute;
  const p = await porte(userId, fd, [brut], () => [
    ...('champ' in jugee ? [jugee] : []),
    ...(issue !== null && !(ISSUES as readonly string[]).includes(issue)
      ? [{ champ: 'issue', raison: 'invalide' as const }]
      : []),
  ]);
  if (p.refus) return p.refus;
  const lecon = (jugee as { texte: string }).texte;
  const cle = cleCompteRendu(p.module);
  const scelle = await lireOuNull(() =>
    db.trainingExAnte.findUnique({
      where: { userId_exAnteKey: { userId, exAnteKey: cle } },
      select: { rubrics: true, sealedAt: true },
    }),
  );
  if (scelle === undefined) return avecNiveau({ ok: false, error: 'unknown' }, p.niveau);
  if (scelle === null) return avecNiveau({ ok: false, error: 'needs_before' }, p.niveau);
  const ecrites = [
    { moment: MOMENT_APRES, questionText: COPY['compte-rendu.apres.lecon'], answerText: lecon },
    ...(issue
      ? [
          {
            moment: MOMENT_ISSUE,
            questionText: COPY['compte-rendu.issue.titre'],
            answerText: issue,
          },
        ]
      : []),
  ];
  const fin = EvenementSchema.parse({
    kind: 'unite_completee',
    eventKey: cleDerivee(userId, cle),
    occurredAt: new Date().toISOString(),
    unitKey: cle,
    payload: {},
  });
  try {
    await db.$transaction([
      ...ecrites.map((e) =>
        db.formationFreeAnswer.create({ data: { userId, questionKey: cle, ...e } }),
      ),
      db.learningEvent.createMany({
        data: [
          {
            userId,
            eventKey: fin.eventKey,
            kind: fin.kind,
            unitKey: cle,
            objectifId: null,
            payload: {},
            contentHash: null,
            occurredAt: new Date(fin.occurredAt),
          },
        ],
        skipDuplicates: true,
      }),
    ]);
  } catch (err) {
    if (!estP2002(err)) {
      rapporterErreur(PORTEE, err);
      return avecNiveau({ ok: false, error: 'unknown' }, p.niveau);
    }
    const deja = await lireOuNull(() =>
      db.formationFreeAnswer.findMany({
        where: { userId, questionKey: cle },
        select: { moment: true, answerText: true },
      }),
    );
    const meme =
      Array.isArray(deja) &&
      ecrites.every((e) =>
        deja.some((d) => d.moment === e.moment && d.answerText === e.answerText),
      );
    if (!meme) return avecNiveau({ ok: false, error: 'already_answered' }, p.niveau);
  }
  signalerInjection([brut, lecon]);
  try {
    await rangerGains(userId);
  } catch (err) {
    rapporterErreur('formation.gains', err);
  }
  revalidatePath('/formation', 'layout');
  return avecNiveau({ ok: true }, p.niveau);
}

/** One read after a refused write: undefined when it fails (reported), so the caller answers `unknown`. */
async function lireOuNull<T>(lecture: () => Promise<T>): Promise<T | undefined> {
  try {
    return await lecture();
  } catch (err) {
    rapporterErreur(PORTEE, err);
    return undefined;
  }
}
