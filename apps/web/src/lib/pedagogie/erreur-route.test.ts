import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ADRESSE_ERREUR,
  CLASSES_APPAREIL,
  SIGNAUX_PAR_HEURE,
  classeAppareil,
} from './erreurs-appareil';

/**
 * The door of the browser errors, POST /api/formation/erreur. It reads the access rule
 * first, opens to the same origin only, reads the device class from the user-agent on the server, spends the member's
 * own bucket, and adds one to the count of the Paris day in ONE atomic statement; it never reads the body and never
 * writes the member's id. Fictive hosts and ids (every id carries MARK, so an id echoed into a write is visible). It
 * lives outside the route folder, as geste-route.test.ts, with the suites of the formation.
 */
const { accesMock, executeMock } = vi.hoisted(() => ({
  accesMock: vi.fn<() => Promise<{ statut: string; userId?: string }>>(),
  executeMock: vi.fn<(sql: TemplateStringsArray, ...valeurs: unknown[]) => Promise<number>>(),
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ lireAccesFormation: accesMock }));
vi.mock('@/lib/db', () => ({ db: { $executeRaw: executeMock } }));

const { POST } = await import('@/app/api/formation/erreur/route');

const MARK = 'ZQX7';
const LEAK = /zqx7/i;
const membre = (nom: string) => `${MARK}${nom}`;
const HOTE = 'app.exemple.test';
const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  android:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  ordinateur:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
} as const;

const requete = (entetes: Record<string, string | undefined> = {}, corps?: string) =>
  new Request('http://interne.test/api/formation/erreur', {
    method: 'POST',
    headers: Object.fromEntries(
      Object.entries({
        origin: `https://${HOTE}`,
        host: HOTE,
        'user-agent': UA.ordinateur,
        ...entetes,
      }).filter((e): e is [string, string] => e[1] !== undefined),
    ),
    body: corps ?? null,
  });

/** What the one statement received: its SQL text and its values. */
const ecrit = (n = 0) => {
  const appel = executeMock.mock.calls[n];
  if (!appel) throw new Error(`no write number ${n}`);
  const [sql, ...valeurs] = appel;
  return { sql: sql.join('?'), valeurs };
};

let suivant = 0;
beforeEach(() => {
  executeMock.mockReset();
  executeMock.mockResolvedValue(1);
  accesMock.mockReset();
  // A member of his own per test: the route's bucket lives in the module, across the tests of this file.
  suivant += 1;
  accesMock.mockResolvedValue({ statut: 'permis', userId: membre(`m${suivant}`) });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('la porte des erreurs du navigateur', () => {
  it.each([
    ['sans session d un membre actif', 'sans-session', 401],
    ['formation fermee pour lui', 'ferme', 404],
  ] as const)(
    '%s : %s, refusee avant tout le reste, rien n est ecrit',
    async (_n, statut, code) => {
      accesMock.mockResolvedValue({ statut });
      const r = await POST(requete());
      expect(r.status).toBe(code);
      expect(r.headers.get('cache-control')).toBe('private, no-store');
      expect(await r.text()).toBe('');
      expect(executeMock).not.toHaveBeenCalled();
    },
  );

  it('son adresse est celle que le garde appelle, et la route vit a cette adresse', () => {
    expect(ADRESSE_ERREUR).toBe('/api/formation/erreur');
    const fichier = new URL(`../../app${ADRESSE_ERREUR}/route.ts`, import.meta.url);
    expect(existsSync(fileURLToPath(fichier))).toBe(true);
  });

  it.each(CLASSES_APPAREIL)(
    'la classe %s est deduite par le serveur de l en-tete user-agent, et comptee en une requete atomique',
    async (classe) => {
      const r = await POST(requete({ 'user-agent': UA[classe] }));
      expect(r.status).toBe(204);
      expect(r.headers.get('cache-control')).toBe('private, no-store');
      expect(await r.text()).toBe('');
      expect(executeMock).toHaveBeenCalledTimes(1);
      const { sql, valeurs } = ecrit();
      expect(valeurs).toEqual([expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/u), classe]);
      expect(sql).toMatch(/INSERT INTO "formation_erreurs_appareil"/u);
      expect(sql).toMatch(
        /ON CONFLICT \("jour", "classe"\) DO UPDATE SET "compte" = "formation_erreurs_appareil"\."compte" \+ 1/u,
      );
    },
  );

  it.each([
    ['2026-11-30T23:30:00.000Z', '2026-12-01'], // allow-absolute-date pinned-clock
    ['2026-07-14T22:30:00.000Z', '2026-07-15'],
    ['2026-07-14T21:59:00.000Z', '2026-07-14'],
  ])('a %s, le jour compte est celui de Paris : %s', async (instant, jour) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(instant));
    expect((await POST(requete())).status).toBe(204);
    expect(ecrit().valeurs[0]).toBe(jour);
  });

  it('aucun id de membre n est ecrit, ni aucun texte envoye par le navigateur : le corps n est jamais lu', async () => {
    const r = await POST(requete({}, `TypeError: x is undefined at ${membre('page')} ${HOTE}`));
    expect(r.status).toBe(204);
    const { sql, valeurs } = ecrit();
    expect(valeurs).toHaveLength(2);
    expect(JSON.stringify(executeMock.mock.calls)).not.toMatch(LEAK);
    expect(`${sql} ${valeurs.join(' ')}`).not.toContain('TypeError');
    // A request whose body would throw if read: nothing reads it.
    const lire = vi.fn(() => Promise.reject(new Error('body read')));
    const sansCorpsLu = {
      headers: new Headers({ origin: `https://${HOTE}`, host: HOTE, 'user-agent': UA.iphone }),
      text: lire,
      json: lire,
      arrayBuffer: lire,
      formData: lire,
      blob: lire,
    } as unknown as Request;
    expect((await POST(sansCorpsLu)).status).toBe(204);
    expect(lire).not.toHaveBeenCalled();
  });

  it('la limite est a lui : au-dela de son seau, 429 et rien d ecrit ; un autre membre garde le sien ; le seau se remplit', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T10:00:00.000Z')); // allow-absolute-date pinned-clock
    for (let i = 0; i < SIGNAUX_PAR_HEURE; i++) expect((await POST(requete())).status).toBe(204);
    const trop = await POST(requete());
    expect(trop.status).toBe(429);
    expect(trop.headers.get('cache-control')).toBe('private, no-store');
    expect(executeMock).toHaveBeenCalledTimes(SIGNAUX_PAR_HEURE);

    const lui = membre(`m${suivant}`);
    accesMock.mockResolvedValue({ statut: 'permis', userId: membre('autre-seau') });
    expect((await POST(requete())).status).toBe(204);

    // Seven minutes later, his bucket holds one more (ten an hour), and only one.
    accesMock.mockResolvedValue({ statut: 'permis', userId: lui });
    vi.setSystemTime(new Date('2026-11-20T10:07:00.000Z')); // allow-absolute-date pinned-clock
    expect((await POST(requete())).status).toBe(204);
    expect((await POST(requete())).status).toBe(429);
    expect(executeMock).toHaveBeenCalledTimes(SIGNAUX_PAR_HEURE + 2);
  });

  it.each([
    ['d un autre site', { origin: 'https://ailleurs.exemple.test' }, 403],
    ['sans origine', { origin: undefined }, 403],
    ['d une origine illisible', { origin: 'null' }, 403],
    ['sans user-agent', { 'user-agent': undefined }, 400],
    ['au user-agent vide', { 'user-agent': '   ' }, 400],
  ] as const)('une requete %s est refusee (%s), rien n est ecrit', async (_n, entetes, code) => {
    const r = await POST(requete(entetes));
    expect(r.status).toBe(code);
    expect(executeMock).not.toHaveBeenCalled();
  });

  it('la contrainte de la migration liste exactement les classes du code, et aucune colonne de membre', () => {
    const sql = readFileSync(
      fileURLToPath(
        new URL(
          '../../../prisma/migrations/20261117150000_formation_erreurs_appareil/migration.sql',
          import.meta.url,
        ),
      ),
      'utf8',
    );
    const liste = /CHECK \("classe" IN \(([^)]*)\)\)/u.exec(sql)?.[1] ?? '';
    expect(liste.split(',').map((c) => c.trim().replace(/'/gu, ''))).toEqual([...CLASSES_APPAREIL]);
    // Its header names the very token it forbids (« ni user_id ») ; the comments go before the search,
    // as `learning-isolation.test.ts` does, and the header stays.
    const sansCommentaires = (s: string) => s.replace(/--[^\n]*/gu, '');
    expect(sansCommentaires(sql)).not.toMatch(/user_?id/iu);
    // Witness: a member column added to the table is still seen once the comments are gone.
    const avecColonne = sql.replace('"compte" INTEGER', '"user_id" TEXT,\n    "compte" INTEGER');
    expect(avecColonne).not.toBe(sql);
    expect(sansCommentaires(avecColonne)).toMatch(/user_?id/iu);
  });
});

describe('la classe d un appareil, lue dans le seul user-agent', () => {
  it.each([
    [UA.iphone, 'iphone'],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
      'iphone',
    ],
    [
      'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      'iphone',
    ],
    [UA.android, 'android'],
    [
      'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'android',
    ],
    [UA.ordinateur, 'ordinateur'],
    // iPadOS 13 and later says « Macintosh »: the server cannot tell it from a Mac.
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
      'ordinateur',
    ],
    [
      'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      'ordinateur',
    ],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', 'ordinateur'],
  ] as const)('%s : %s', (ua, classe) => {
    expect(classeAppareil(ua)).toBe(classe);
  });

  it.each([null, '', '  '])('sans user-agent (%j) : aucune classe', (ua) => {
    expect(classeAppareil(ua)).toBeNull();
  });
});
