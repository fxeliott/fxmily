import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';

import { describe, expect, it, vi } from 'vitest';

/**
 * An error report of the formation carries the error's name and its code, never
 * its message, its cause or its own fields (a Prisma error's message recopies the call, a member's
 * answer and id among them). `rapport-erreur.ts` is the one door to the error
 * service and the journal; no other source file of the formation reports an error, writes to the
 * console or imports the error service, read on disk below. The error service
 * itself keeps a Prisma error's type and code only, whatever path brought it (a relay, a built name,
 * a try forgotten, `onRequestError`), and the formation page reports a failed read by the barrier.
 * Fictive texts and a fictive member only.
 */
const { reportErrorMock, initMock, lireOuEnEstMock, MEMBRE } = vi.hoisted(() => ({
  reportErrorMock: vi.fn(),
  initMock: vi.fn(),
  lireOuEnEstMock: vi.fn(),
  MEMBRE: 'cmfictif9c2bmembre000001',
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/observability', () => ({ reportError: reportErrorMock, reportWarning: vi.fn() }));
vi.mock('@sentry/nextjs', () => ({ init: initMock }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: MEMBRE }),
}));
vi.mock('@/lib/pedagogie/faits', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pedagogie/faits')>()),
  lireOuEnEst: lireOuEnEstMock,
}));
// L4B: the page reads the served cards of his module ; never the real base in a test.
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: async () => [] }));
const { rapporterErreur } = await import('./rapport-erreur');

const CANARI = 'canari-nom-et-code-9d0e';
const tout = (x: unknown) =>
  inspect(x, { depth: Infinity, showHidden: true, breakLength: Infinity });

/** What the one call of `reportError` receives when the formation reports `err`. */
function rapporte(err: unknown): Error {
  reportErrorMock.mockReset();
  rapporterErreur('formation.essai', err);
  expect(reportErrorMock).toHaveBeenCalledTimes(1);
  const [scope, envoyee, extra] = reportErrorMock.mock.calls[0]! as [string, Error, unknown];
  expect([scope, extra]).toEqual(['formation.essai', undefined]);
  return envoyee;
}

describe('rapporterErreur, la seule porte du rapport d erreur de la formation', () => {
  it('garde le nom et le code, jamais le message, la cause ni les champs', () => {
    const brute = Object.assign(new Error(`message ${CANARI}`, { cause: new Error(CANARI) }), {
      name: 'PrismaClientKnownRequestError',
      code: 'P2003',
      meta: { reponse: CANARI },
    });
    expect(brute.message, 'temoin : l erreur brute porte le canari').toContain(CANARI);
    const e = rapporte(brute);
    expect(e.name).toBe('PrismaClientKnownRequestError');
    expect(e.message).toBe('PrismaClientKnownRequestError P2003');
    expect(e.cause).toBeUndefined();
    expect(JSON.stringify({ ...e, message: e.message, stack: e.stack })).not.toContain(CANARI);
  });

  it('un nom ou un code hors de leur forme ne passe pas, une valeur qui n est pas une erreur non plus', () => {
    const e = rapporte(
      Object.assign(new Error('x'), { name: `nom ${CANARI}`, code: `code ${CANARI}` }),
    );
    expect([e.name, e.message]).toEqual(['Error', 'Error']);
    expect(rapporte(`texte ${CANARI}`).message).toBe('Error');
    expect(rapporte(null).message).toBe('Error');
    // A name kept has an error's form, a code kept has Prisma's (P and four digits).
    const membre = rapporte(Object.assign(new Error('x'), { name: MEMBRE, code: 'perdu' }));
    expect([membre.name, membre.message]).toEqual(['Error', 'Error']);
    const nomLettres = rapporte(Object.assign(new Error('x'), { name: 'Cmfictif', code: 'P2002' }));
    expect(nomLettres.message).toBe('Error P2002');
    const codeLettres = rapporte(Object.assign(new TypeError('x'), { code: 'cmfictif' }));
    expect(codeLettres.message).toBe('TypeError');
    // A code in an error's form stays: Auth.js names its codes so (acces-formation.test.ts).
    const auth = rapporte(Object.assign(new Error('x'), { code: 'JWTSessionError' }));
    expect(auth.message).toBe('Error JWTSessionError');
    const codeMajuscule = rapporte(Object.assign(new Error('x'), { code: 'Cmfictif9c2b' }));
    expect(codeMajuscule.message).toBe('Error');
    const exception = rapporte(Object.assign(new Error('x'), { name: 'DomaineException' }));
    expect([exception.name, exception.message]).toEqual(['DomaineException', 'DomaineException']);
  });
});

/** `apps/web/src`, and the formation's source folders under it (PLAN-G). */
const SRC = fileURLToPath(new URL('../../', import.meta.url));
const PERIMETRE = [
  'app/(pedagogie)',
  'components/pedagogie',
  'lib/pedagogie',
  'app/api/media-pedagogie',
  // P15 (C): the route that counts the browser errors.
  'app/api/formation',
];
const BARRIERE = 'lib/pedagogie/rapport-erreur.ts';

/**
 * A call of `reportError` or `reportWarning`; the console and the error service by their very names (an
 * alias, an `import()` with a comment); the process's streams by their names.
 */
const SORTIES: ReadonlyArray<readonly [string, RegExp]> = [
  ['appel de reportError', /\breportError\s*\(/g],
  ['appel de reportWarning', /\breportWarning\s*\(/g],
  ['console', /\bconsole\b/g],
  ['service d erreurs', /\bobservability\b/g],
  ['flux du processus', /\b(?:stdout|stderr|emitWarning|writeSync)\b/g],
];
/** A module specifier: static, re-exported, side effect, dynamic or required. */
const SPECIFIEUR = /\b(?:from|import|require)\s*\(?\s*['"`]([^'"`]+)['"`]/g;
/** The error service: `lib/observability` by any path, and the Sentry SDK itself. */
const SERVICE = /(?:^|\/)observability(?:\/|\.[cm]?[jt]sx?$|$)|^@sentry\//;

/** Every door to the error service or the journal in a source text, by line. */
function portes(texte: string): string[] {
  const ligne = (i: number | undefined) => texte.slice(0, i).split('\n').length;
  const vues = SORTIES.flatMap(([nom, re]) =>
    [...texte.matchAll(re)].map((m) => `${ligne(m.index)}: ${nom}`),
  );
  for (const m of texte.matchAll(SPECIFIEUR)) {
    const cible = m[1] ?? '';
    if (SERVICE.test(cible)) vues.push(`${ligne(m.index)}: import de ${cible}`);
  }
  return vues;
}

/**
 * A source file of the formation: every script but the tests vitest plays, `.test.ts` and `.test.tsx`
 * (they mock the error service on purpose). Nothing else is left out (9c-G2b, M3).
 */
function estSource(f: string): boolean {
  return /\.[cm]?[jt]sx?$/.test(f) && !/\.test\.tsx?$/.test(f);
}

/** The source files of a folder. */
function sources(dossier: string): string[] {
  return readdirSync(join(SRC, dossier), { recursive: true, encoding: 'utf8' })
    .map((f) => `${dossier}/${f.replaceAll('\\', '/')}`)
    .filter(estSource);
}

describe('une seule porte vers le service d erreurs et le journal (9c-G2)', () => {
  it('le detecteur voit chaque porte, contournements compris, et rien d autre (temoin du balayage)', () => {
    const appats: ReadonlyArray<readonly [string, string]> = [
      ["reportError('formation.x', err);", 'appel de reportError'],
      ['obs.reportError (scope, err)', 'appel de reportError'],
      ["reportWarning('formation.x', 'm');", 'appel de reportWarning'],
      ['console.error(err)', 'console'],
      ["console['warn'](err)", 'console'],
      ['const { error: dire } = console;', 'console'],
      ['process.stderr.write(String(err))', 'flux du processus'],
      ["import { stderr } from 'node:process';", 'flux du processus'],
      ['stdout.write(String(err));', 'flux du processus'],
      ['writeSync(2, String(err));', 'flux du processus'],
      ['process.emitWarning(String(err));', 'flux du processus'],
      ["const o = await import(/* x */ '@/lib/observability');", 'service d erreurs'],
      ["import { reportError } from '@/lib/observability';", 'import de @/lib/observability'],
      ["import { reportError as r } from '../observability';", 'import de ../observability'],
      [
        "export { reportWarning } from '@/lib/observability/index';",
        'import de @/lib/observability/index',
      ],
      [
        "const o = await import('../../lib/observability.ts');",
        'import de ../../lib/observability.ts',
      ],
      ['const o = require("@/lib/observability");', 'import de @/lib/observability'],
      ["import * as Sentry from '@sentry/nextjs';", 'import de @sentry/nextjs'],
    ];
    for (const [texte, porte] of appats) expect(portes(texte), texte).toContain(`1: ${porte}`);
    expect(
      portes("import { rapporterErreur } from './rapport-erreur';\nconst consoleur = 1;"),
    ).toEqual([]);
  });

  it('seuls les tests que vitest joue sont laisses hors du balayage', () => {
    const balayes = ['a.ts', 'a.tsx', 'a.js', 'a.mjs', 'a.cjs', 'a.mts', 'a.cts', 'a.jsx'];
    const nomsDeTest = ['a.test.mts', 'a.test.mjs', 'a.test.js', 'a.test.cts', 'a.spec.ts'];
    for (const f of [...balayes, ...nomsDeTest])
      expect(estSource(`lib/pedagogie/${f}`), f).toBe(true);
    for (const f of ['a.test.ts', 'a.test.tsx', 'a.md', 'a.json', 'a.css'])
      expect(estSource(`lib/pedagogie/${f}`), f).toBe(false);
  });

  it('hors de la barriere, aucun fichier de la formation n appelle reportError, la console ni le service d erreurs', () => {
    const fichiers = PERIMETRE.flatMap(sources);
    // The scan reads every folder and the files that report through the barrier: a folder that moved
    // would leave this test green on nothing.
    for (const dossier of PERIMETRE)
      expect(
        fichiers.some((f) => f.startsWith(`${dossier}/`)),
        dossier,
      ).toBe(true);
    expect(fichiers).toEqual(
      expect.arrayContaining([
        'app/(pedagogie)/formation/actions.ts',
        'app/(pedagogie)/formation/page.tsx',
        'components/pedagogie/formation-nav.tsx',
        'lib/pedagogie/acces-formation.ts',
        BARRIERE,
      ]),
    );
    const vues = fichiers
      .filter((f) => f !== BARRIERE)
      .flatMap((f) => portes(readFileSync(join(SRC, f), 'utf8')).map((p) => `${f}:${p}`));
    expect(vues).toEqual([]);
  });

  it('la barriere : un import du service, un reportError sur nomEtCode, un reportWarning d injection, aucun re-export', () => {
    const texte = readFileSync(join(SRC, BARRIERE), 'utf8');
    expect(texte.match(/^.*\bobservability\b.*$/gm)).toEqual([
      "import { reportError, reportWarning } from '@/lib/observability';",
    ]);
    // Each name twice exactly, its import and its one call: an alias exported would be a third.
    expect(texte.match(/\breportError\b/g)).toHaveLength(2);
    expect(texte).toMatch(/\breportError\s*\(\s*scope\s*,\s*nomEtCode\s*\(\s*err\s*\)\s*\)/);
    expect(texte.match(/\breportWarning\b/g)).toHaveLength(2);
    expect(texte).toMatch(
      /\breportWarning\s*\(\s*'formation\.injection'\s*,\s*'prompt_injection_suspected'\s*,/,
    );
    expect(
      texte.match(/\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\b/g),
    ).toBeNull();
    const permises = [
      ': appel de reportError',
      ': appel de reportWarning',
      ': service d erreurs',
      ': import de @/lib/observability',
    ];
    expect(portes(texte).filter((p) => !permises.some((q) => p.endsWith(q)))).toEqual([]);
  });
});

/** A fictive answer of the fictive member: what a Prisma error recopies of the call. */
const REPONSE = 'canari-reponse-9c2b-7d3e';

/**
 * Two real Prisma errors (real client, NODE_ENV=production, errorFormat 'minimal', no connection: the
 * call is refused before): a validation error that recopies the call, and a P2002 that carries the
 * member in its message and its meta.
 */
async function erreursPrisma(): Promise<readonly [Error, Error]> {
  const { Prisma, PrismaClient } = await import('@/generated/prisma/client');
  const { PrismaPg } = await import('@prisma/adapter-pg');
  vi.stubEnv('NODE_ENV', 'production');
  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    errorFormat: 'minimal',
  });
  let validation: unknown = null;
  try {
    await client.formationFreeAnswer.create({
      data: {
        userId: MEMBRE,
        questionKey: 'm1.question-fictive',
        moment: 'apres',
        questionText: 'Question inventee ?',
        answerText: `Reponse ${REPONSE} inventee.`,
        champInconnu: 1,
      } as never,
    });
  } catch (err) {
    validation = err;
  } finally {
    vi.unstubAllEnvs();
    await client.$disconnect();
  }
  const unique = new Prisma.PrismaClientKnownRequestError(`Unique ${REPONSE} ${MEMBRE}`, {
    code: 'P2002',
    clientVersion: 'fictif',
    meta: { target: ['userId'], userId: MEMBRE },
  });
  return [validation as Error, unique];
}

type Miette = Record<string, unknown>;
type Evenement = {
  exception?: { values?: Array<{ type?: string; value?: string; mechanism?: unknown }> };
  breadcrumbs?: Miette[];
  request?: { headers?: Record<string, string> };
};

/**
 * The event the SDK builds for an error that reaches it raw (`onRequestError`, a relay, a built name),
 * with the breadcrumb its console integration leaves when the error was printed first.
 */
function evenement(err: Error): Evenement {
  const imprimee = { ...err, message: err.message, name: err.name, stack: err.stack };
  return {
    exception: {
      values: [
        {
          type: err.name,
          value: err.message,
          mechanism: { type: 'onRequestError', handled: false },
        },
      ],
    },
    breadcrumbs: [miette(err, imprimee)],
  };
}
function miette(err: Error, argument: unknown): Miette {
  return {
    category: 'console',
    level: 'error',
    message: `[formation.x] ${String(err)}`,
    data: { arguments: ['[formation.x]', argument], logger: 'console' },
  };
}

/** The real options of sentry.server.config.ts, its SDK mocked at `init` (no network). */
async function optionsDeSentry() {
  if (initMock.mock.calls.length === 0) {
    vi.stubEnv('SENTRY_DSN', 'https://cle-fictive@exemple.invalid/1');
    try {
      await import('../../../sentry.server.config');
    } finally {
      vi.unstubAllEnvs();
    }
  }
  return initMock.mock.calls[0]![0] as {
    beforeSend: (e: Evenement, h: object) => Promise<Evenement>;
    beforeBreadcrumb?: (b: Miette, h?: object) => Miette | null;
  };
}

describe('le service d erreurs ne garde d une erreur Prisma que son type et son code (9c-G2b)', () => {
  it(
    'beforeSend reecrit la valeur et la miette de vraies erreurs Prisma, beforeBreadcrumb la miette a la source',
    { timeout: 120_000 },
    async () => {
      const [validation, unique] = await erreursPrisma();
      expect(validation.name).toBe('PrismaClientValidationError');
      expect(validation.message, 'temoin').toContain(REPONSE);
      const { beforeSend, beforeBreadcrumb } = await optionsDeSentry();
      const cas = [
        [validation, 'PrismaClientValidationError'],
        [unique, 'PrismaClientKnownRequestError P2002'],
      ] as const;
      for (const [err, attendu] of cas) {
        expect(err.message, 'temoin').toContain(MEMBRE);
        expect(JSON.stringify(evenement(err)), 'temoin').toContain(MEMBRE);
        const apres = await beforeSend(evenement(err), { originalException: err });
        expect(apres.exception?.values?.[0]?.value).toBe(attendu);
        expect(apres.breadcrumbs).toEqual([
          { category: 'console', level: 'error', message: attendu },
        ]);
        expect(tout(apres)).not.toContain(MEMBRE);
        expect(tout(apres)).not.toContain(REPONSE);
        // At the source too, the raw error in the arguments: a transaction carries the breadcrumbs, and
        // beforeSend never sees a transaction.
        const source = beforeBreadcrumb?.(miette(err, err), {});
        expect(source).toEqual({ category: 'console', level: 'error', message: attendu });
      }
    },
  );

  it('une erreur qui n est pas de Prisma garde sa valeur, une miette sans Prisma reste entiere', async () => {
    const { beforeSend, beforeBreadcrumb } = await optionsDeSentry();
    const navigation = { category: 'navigation', message: '/formation', data: { from: '/' } };
    const apres = await beforeSend(
      {
        exception: { values: [{ type: 'TypeError', value: 'x is not a function' }] },
        breadcrumbs: [navigation],
      },
      { originalException: new TypeError('x is not a function') },
    );
    expect(apres.exception?.values?.[0]?.value).toBe('x is not a function');
    expect(apres.breadcrumbs).toEqual([navigation]);
    expect(beforeBreadcrumb?.(navigation, {})).toEqual(navigation);
  });
});

describe('l adresse IP ne part pas vers l outil d erreurs', () => {
  it('beforeSend filtre chaque en-tete qui porte une adresse, quelle que soit sa casse, et garde les autres', async () => {
    const { beforeSend } = await optionsDeSentry();
    // Documentation addresses (RFC 5737), never a real one.
    const [IP, RELAIS] = ['203.0.113.42', '198.51.100.7'];
    const adresses = {
      'X-Forwarded-For': `${IP}, ${RELAIS}`,
      'x-real-ip': IP,
      'CF-Connecting-IP': IP,
      'True-Client-IP': IP,
      Forwarded: `for=${IP};proto=https`,
    };
    const headers = { ...adresses, 'user-agent': 'navigateur-fictif' };
    expect(JSON.stringify(headers), 'temoin').toContain(IP);
    const apres = await beforeSend({ request: { headers: { ...headers } } }, {});
    expect(tout(apres)).not.toContain(IP);
    expect(tout(apres)).not.toContain(RELAIS);
    expect(apres.request?.headers).toEqual({
      ...Object.fromEntries(Object.keys(adresses).map((k) => [k, '[Filtered]'])),
      'user-agent': 'navigateur-fictif',
    });
  });

  it('beforeSendTransaction filtre les memes en-tetes : une transaction ne passe jamais par beforeSend (C4)', async () => {
    const options = (await optionsDeSentry()) as unknown as {
      beforeSendTransaction?: (e: Evenement, h: object) => Evenement | Promise<Evenement>;
    };
    const [IP, RELAIS] = ['203.0.113.42', '198.51.100.7'];
    const filtres = {
      'X-Forwarded-For': `${IP}, ${RELAIS}`,
      'x-real-ip': IP,
      'CF-Connecting-IP': IP,
      'True-Client-IP': IP,
      Forwarded: `for=${IP};proto=https`,
      'X-Client-IP': IP,
      'Fastly-Client-IP': IP,
      'x-cluster-client-ip': IP,
      'Forwarded-For': IP,
      Cookie: 'session=fictive',
      Authorization: 'Bearer fictif',
      'X-Cron-Secret': 'fictif',
    };
    const transaction = { request: { headers: { ...filtres, 'user-agent': 'navigateur-fictif' } } };
    expect(JSON.stringify(transaction), 'temoin').toContain(IP);
    expect(options.beforeSendTransaction, 'beforeSendTransaction').toBeTypeOf('function');
    const apres = await options.beforeSendTransaction!(transaction, {});
    expect(tout(apres)).not.toContain(IP);
    expect(tout(apres)).not.toContain(RELAIS);
    expect(apres.request?.headers).toEqual({
      ...Object.fromEntries(Object.keys(filtres).map((k) => [k, '[Filtered]'])),
      'user-agent': 'navigateur-fictif',
    });
  });
});

describe('la page de la formation : une lecture qui echoue passe par la barriere (9c-G2b)', () => {
  // The page's import tree takes minutes to load on a slow disk (232 s measured on 2026-10-27).
  it(
    'le journal de Next ne recoit qu une erreur neutre, le rapport le nom seul',
    { timeout: 600_000 },
    async () => {
      const [validation] = await erreursPrisma();
      const { default: FormationPage } = await import('@/app/(pedagogie)/formation/page');
      lireOuEnEstMock.mockRejectedValueOnce(validation);
      reportErrorMock.mockReset();
      const echec: unknown = await FormationPage().then(
        () => null,
        (e: unknown) => e,
      );
      expect(echec).toBeInstanceOf(Error);
      expect(tout(echec)).not.toContain(MEMBRE);
      expect(tout(echec)).not.toContain(REPONSE);
      expect(reportErrorMock).toHaveBeenCalledTimes(1);
      const [scope, envoyee] = reportErrorMock.mock.calls[0]! as [string, Error];
      expect([scope, envoyee.message]).toEqual(['formation.page', 'PrismaClientValidationError']);
    },
  );
});
