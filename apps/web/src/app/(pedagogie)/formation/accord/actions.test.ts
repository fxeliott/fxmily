import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CLE_ACCORD, EvenementSchema } from '@/lib/pedagogie/evenements';

/**
 * P6 c: « D'accord, j'entre » writes the consent of a test account, dated by the server, ONCE: one key for every
 * consent, so the base's unique (member, key) keeps a single row whatever the clicks. Behind its gate `accesAccord()`
 * only ; a refused gate writes nothing. A failed write is reported by its name and code, never its message (the data
 * of the call). Fictive user only.
 */
const accesAccordMock = vi.hoisted(() => vi.fn());
const createManyMock = vi.hoisted(() => vi.fn());
const redirectMock = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
);
const reportErrorMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesAccord: accesAccordMock }));
vi.mock('@/lib/db', () => ({ db: { learningEvent: { createMany: createManyMock } } }));
vi.mock('next/navigation', () => ({ redirect: redirectMock }));
const revalidateMock = vi.hoisted(() => vi.fn());
vi.mock('next/cache', () => ({ revalidatePath: revalidateMock }));
vi.mock('@/lib/observability', () => ({ reportError: reportErrorMock }));

const { donnerAccord } = await import('./actions');

const USER = 'usr_fictif_1000000001';

/**
 * R1: the events' witness, read from its file (`contrat-evenements.json`), never from the imported
 * constant, so the row the action writes is judged against the line `accord_testeur` the contract froze.
 */
const TEMOIN = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('../../../../lib/pedagogie/contrat-evenements.json', import.meta.url)),
    'utf8',
  ),
) as { lignes: Array<{ id: string; ecrite: Record<string, unknown> }> };
/** A row without its instant: `occurredAt` is the server's, judged by the first test. */
const sansInstant = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'occurredAt'));

beforeEach(() => {
  for (const m of [accesAccordMock, createManyMock, redirectMock, reportErrorMock]) m.mockClear();
  accesAccordMock.mockReset();
  createManyMock.mockReset();
});

describe('donnerAccord', () => {
  it('ecrit l accord date, sous la cle unique, puis mene a la formation', async () => {
    accesAccordMock.mockResolvedValue({ userId: USER });
    createManyMock.mockResolvedValue({ count: 1 });
    const avant = Date.now();
    await expect(donnerAccord()).rejects.toThrow('NEXT_REDIRECT');
    expect(redirectMock).toHaveBeenCalledWith('/formation');
    // The shell drawn before he entered is drawn again, before he leaves this page.
    expect(revalidateMock).toHaveBeenCalledWith('/', 'layout');
    expect(revalidateMock.mock.invocationCallOrder[0]).toBeLessThan(
      redirectMock.mock.invocationCallOrder[0]!,
    );
    expect(createManyMock).toHaveBeenCalledTimes(1);
    const args = createManyMock.mock.calls[0]![0] as {
      data: Array<Record<string, unknown>>;
      skipDuplicates: boolean;
    };
    expect(args.skipDuplicates).toBe(true);
    expect(args.data).toHaveLength(1);
    const ligne = args.data[0]!;
    expect(ligne).toEqual({
      userId: USER,
      kind: 'accord_testeur',
      eventKey: CLE_ACCORD,
      payload: { version: 1 },
      occurredAt: expect.any(Date),
    });
    const quand = (ligne.occurredAt as Date).getTime();
    expect(quand).toBeGreaterThanOrEqual(avant);
    expect(quand).toBeLessThanOrEqual(Date.now());
    // The row is one the journal's contract accepts.
    expect(
      EvenementSchema.safeParse({
        kind: ligne.kind,
        eventKey: ligne.eventKey,
        occurredAt: (ligne.occurredAt as Date).toISOString(),
        payload: ligne.payload,
      }).success,
    ).toBe(true);
  });

  it('un second clic ecrit sous la meme cle : la base n en garde qu une ligne', async () => {
    accesAccordMock.mockResolvedValue({ userId: USER });
    createManyMock.mockResolvedValue({ count: 0 });
    await expect(donnerAccord()).rejects.toThrow('NEXT_REDIRECT');
    await expect(donnerAccord()).rejects.toThrow('NEXT_REDIRECT');
    const cles = createManyMock.mock.calls.map(
      (c) => (c[0] as { data: Array<{ eventKey: string }> }).data[0]!.eventKey,
    );
    expect(cles).toEqual([CLE_ACCORD, CLE_ACCORD]);
  });

  it('la ligne ecrite, sans son instant, egale la ligne accord_testeur du temoin des evenements', async () => {
    const ligneTemoin = TEMOIN.lignes.find((l) => l.id === 'accord_testeur');
    expect(ligneTemoin, 'la ligne accord_testeur du temoin').toBeDefined();
    const attendu = sansInstant(ligneTemoin!.ecrite);
    accesAccordMock.mockResolvedValue({ userId: USER });
    createManyMock.mockResolvedValue({ count: 1 });
    await expect(donnerAccord()).rejects.toThrow('NEXT_REDIRECT');
    const args = createManyMock.mock.calls[0]![0] as { data: Array<Record<string, unknown>> };
    const ecrite = sansInstant(args.data[0]!);
    // Every column the action sends is one the witness knows.
    expect(Object.keys(ecrite).filter((k) => !(k in attendu))).toEqual([]);
    // A nullable column the call leaves out (unitKey, objectifId, contentHash: no default in `schema.prisma`) is
    // written null by the base: it reads null here, and the witness must say null too.
    const enBase = Object.fromEntries(Object.keys(attendu).map((k) => [k, ecrite[k] ?? null]));
    expect(enBase).toStrictEqual(attendu);
  });

  it('un second envoi, son accord deja ecrit : il va a la formation, rien n est ecrit, jamais une page introuvable', async () => {
    // The real gate (acces-formation.test.ts, T10): the rule permits him, so it hands over to `dejaPermis`.
    accesAccordMock.mockImplementationOnce(async (dejaPermis?: () => never) => {
      if (dejaPermis) dejaPermis();
      throw new Error('NEXT_NOT_FOUND');
    });
    await expect(donnerAccord()).rejects.toThrow('NEXT_REDIRECT');
    expect(redirectMock).toHaveBeenCalledWith('/formation');
    expect(createManyMock).not.toHaveBeenCalled();
  });

  it('refusee par sa porte : rien n est ecrit', async () => {
    accesAccordMock.mockRejectedValueOnce(new Error('NEXT_NOT_FOUND'));
    await expect(donnerAccord()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(createManyMock).not.toHaveBeenCalled();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it('une ecriture en panne est rapportee par son nom, jamais son message, et ne mene pas a la formation', async () => {
    const CANARI = 'canari-accord-7f3e';
    accesAccordMock.mockResolvedValue({ userId: USER });
    createManyMock.mockRejectedValueOnce(
      Object.assign(new Error(`echec ${CANARI} ${USER}`), { code: 'P1001' }),
    );
    await expect(donnerAccord()).rejects.toThrow();
    expect(redirectMock).not.toHaveBeenCalled();
    expect(reportErrorMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(reportErrorMock.mock.calls)).not.toContain(CANARI);
  });
});
