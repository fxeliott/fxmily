import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));

import { CHAMPS_PEDAGOGIE } from '@/lib/account/export';

import { EVENT_KINDS, EvenementSchema, RAISONS_ERREUR } from './evenements';
import { faitsDepuisJournal } from './faits';

/**
 * The data side of the reason a member gives to one wrong answer of his: the
 * closed list of reasons, the strict contract of its event, its migration apart, its absence from
 * every state and review, and its export. The writer is judged in `formation-actions.test.ts`.
 * Fictive keys only.
 */
const lire = (chemin: string) =>
  readFileSync(fileURLToPath(new URL(chemin, import.meta.url)), 'utf8');
const MIGRATIONS = '../../../prisma/migrations/';
const MIGRATION = '20261128000001_formation_erreur_expliquee';

const PAYLOAD = {
  attemptKey: '00000000-0000-4000-8000-000000000902',
  raison: 'trop-vite',
  version: 1,
};
const envoi = (payload: Record<string, unknown>, plus: Record<string, unknown> = {}) => ({
  kind: 'erreur_expliquee',
  eventKey: '00000000-0000-4000-8000-000000000901',
  occurredAt: '2026-09-27T08:00:00Z',
  payload,
  ...plus,
});

describe('raison d une erreur : la liste et le contrat', () => {
  it('cinq raisons, celles des mots approuves, dans cet ordre, la cinquieme ajoutee en fin', () => {
    expect(RAISONS_ERREUR).toEqual([
      'oublie',
      'pas-repere',
      'trop-vite',
      'pas-d-accord',
      'pas-compris',
    ]);
  });

  it('le genre erreur_expliquee s ajoute en fin du contrat', () => {
    expect(EVENT_KINDS.at(-1)).toBe('erreur_expliquee');
    expect(EVENT_KINDS.indexOf('accord_testeur')).toBe(EVENT_KINDS.length - 2);
  });

  it.each(RAISONS_ERREUR)('%s : le contrat l accepte', (raison) => {
    expect(EvenementSchema.safeParse(envoi({ ...PAYLOAD, raison })).success).toBe(true);
  });

  it.each([
    ['un mot jamais approuve', { ...PAYLOAD, raison: 'flemme' }],
    ['raison vide', { ...PAYLOAD, raison: '' }],
    ['sans raison', { attemptKey: PAYLOAD.attemptKey, version: 1 }],
    ['sans version', { attemptKey: PAYLOAD.attemptKey, raison: PAYLOAD.raison }],
    ['version 2', { ...PAYLOAD, version: 2 }],
    ['tentative qui n est pas un uuid', { ...PAYLOAD, attemptKey: 'tentative-fictive-1' }],
    ['un champ de plus', { ...PAYLOAD, itemId: 'item-fictif-1' }],
  ])('%s : refuse', (_nom, payload) => {
    expect(EvenementSchema.safeParse(envoi(payload)).success).toBe(false);
  });

  it.each([
    ['une unite', { unitKey: 'independance-education.video' }],
    ['une empreinte de contenu', { contentHash: 'a'.repeat(64) }],
  ])('%s envoyee avec la raison : refuse', (_nom, plus) => {
    expect(EvenementSchema.safeParse(envoi(PAYLOAD, plus)).success).toBe(false);
  });
});

describe('raison d une erreur : la base', () => {
  it('migration a part : le seul ajout de la valeur, rien d autre', () => {
    const ordres = lire(`${MIGRATIONS}${MIGRATION}/migration.sql`)
      .split('\n')
      .filter((l) => l.trim() !== '' && !l.startsWith('--'));
    expect(ordres).toEqual([
      `ALTER TYPE "LearningEventKind" ADD VALUE IF NOT EXISTS 'erreur_expliquee';`,
    ]);
  });

  it('la migration passe apres celle de la certitude', () => {
    const dossiers = readdirSync(fileURLToPath(new URL(MIGRATIONS, import.meta.url))).sort();
    expect(dossiers.indexOf(MIGRATION)).toBeGreaterThan(
      dossiers.indexOf('20261128000000_formation_certitude'),
    );
    expect(dossiers.indexOf('20261128000000_formation_certitude')).toBeGreaterThan(-1);
  });
});

describe('raison d une erreur : ni etat ni revision, mais l export', () => {
  it('les faits du journal sont les memes avec et sans raison', () => {
    const le = new Date('2026-09-27T08:00:05.000Z');
    const avant = [
      {
        kind: 'unite_completee',
        unitKey: 'independance-education.video',
        premier: le,
        dernier: le,
      },
    ];
    // A step key on the reason: a filter that let `erreur_expliquee` in would add a fact.
    // (a real step type, TYPES_ETAPE : `test-de-notion` ; a key the facts do not read would leave the test blind)
    const apres = [
      ...avant,
      {
        kind: 'erreur_expliquee',
        unitKey: 'independance-education.test-de-notion',
        premier: le,
        dernier: le,
      },
    ];
    expect(faitsDepuisJournal(apres)).toEqual(faitsDepuisJournal(avant));
  });

  // The states, the reviews and their readers never read the reason: a reader that starts to turns red here.
  it.each(['./etats.ts', './revisions.ts', './revisions-lecture.ts', './faits.ts'])(
    '%s ne lit pas la raison',
    (chemin) => {
      const source = lire(chemin);
      expect(source).not.toContain('erreur_expliquee');
      expect(source).not.toContain('RAISONS_ERREUR');
    },
  );

  it('l export du journal porte la raison : son genre et son payload sont exportes', () => {
    expect(CHAMPS_PEDAGOGIE.learningEvent.exportes).toEqual(
      expect.arrayContaining(['kind', 'payload', 'eventKey', 'occurredAt']),
    );
  });
});
