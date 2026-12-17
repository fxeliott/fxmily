/**
 * The « why now » line of a review question, drawn from HIS line, never invented: the date of his answer, where he
 * gave it (the test, the video or a review) and the option he chose then. Pure. The date comes in words from the
 * caller, which chooses the time zone: here no clock is read, so no gap (« il y a ») and no date to come can be written.
 */
import { COPY, type CleCopy } from './copy';
import type { Certitude } from './etats';
import type { GenreRevision } from './revisions';

/** Where his cited answer was given: a notion test, a question of a video, or a review. */
export type LieuRevision = 'test' | 'video' | 'revision';

export type Pourquoi = {
  readonly genre: GenreRevision;
  /** Null when the question of his line is no longer in the bank: the fallback sentence, which cites nothing. */
  readonly lieu: LieuRevision | null;
  /** The date of HIS line, or of the card he crossed for a point he only read, in words (« 12 novembre »). */
  readonly date: string;
  readonly numeroModule: number;
  /** The options he chose then ; null or empty on the rows written before the choice was kept. */
  readonly choix: readonly string[] | null;
  /** The statement of the question of his line. */
  readonly question: string | null;
  /** His cited line right or not ; a caller that does not say reads as a miss, as before. */
  readonly reussie?: boolean;
  /** The certitude of his cited line ; absent or null on the rows written before it was asked. */
  readonly certitude?: Certitude | null;
  readonly memeQuestion: boolean;
};

/** Which sentence his line calls for: a miss, a right guess, a miss made while certain, or its check. */
type Famille = 'rate' | 'devinee' | 'certaine' | 'verification';

const GABARITS = {
  rate: {
    test: 'revoir.pourquoi.test',
    video: 'revoir.pourquoi.video',
    revision: 'revoir.pourquoi.revision',
    secours: 'revoir.pourquoi.secours',
  },
  devinee: {
    test: 'revoir.pourquoi.devinee.test',
    video: 'revoir.pourquoi.devinee.video',
    revision: 'revoir.pourquoi.devinee.revision',
    secours: 'revoir.pourquoi.devinee.secours',
  },
  certaine: {
    test: 'revoir.pourquoi.certaine.test',
    video: 'revoir.pourquoi.certaine.video',
    revision: 'revoir.pourquoi.certaine.revision',
    secours: 'revoir.pourquoi.certaine.secours',
  },
  verification: {
    test: 'revoir.pourquoi.verification.test',
    video: 'revoir.pourquoi.verification.video',
    revision: 'revoir.pourquoi.verification.revision',
    secours: 'revoir.pourquoi.verification.secours',
  },
} as const satisfies Record<Famille, Record<LieuRevision | 'secours', CleCopy>>;

/** A check cites the miss made while certain ; a weak point, his unsure line: guessed right, or missed while certain. */
function familleDe(p: Pourquoi): Famille {
  if (p.genre === 'verification') return 'verification';
  if (p.reussie === true && p.certitude === 'devine') return 'devinee';
  if (p.reussie !== true && p.certitude === 'certain') return 'certaine';
  return 'rate';
}

export function pourquoiRevient(p: Pourquoi): string {
  // A point he read and never answered has no line of his to cite ; a line of its own waits to be approved, and
  // until then it says only what is true of every review.
  if (p.genre === 'lecture') return COPY['revoir.attend'];
  const cite = p.lieu !== null && p.choix !== null && p.choix.length > 0 && p.question !== null;
  const lignes = GABARITS[familleDe(p)];
  const gabarit =
    p.genre === 'rappel'
      ? COPY['revoir.pourquoi.rappel']
      : COPY[cite && p.lieu ? lignes[p.lieu] : lignes.secours];
  const valeurs: Readonly<Record<string, string>> = {
    date: p.date,
    n: String(p.numeroModule),
    choix: (p.choix ?? []).join(' ; '),
    question: p.question ?? '',
  };
  // One pass: an option or a statement that holds « {date} » is cited as it is, never filled again.
  const phrase = gabarit.replace(
    /{(date|n|choix|question)}/g,
    (_, cle: string) => valeurs[cle] ?? '',
  );
  return p.memeQuestion ? `${phrase} ${COPY['revoir.meme-question']}` : phrase;
}
