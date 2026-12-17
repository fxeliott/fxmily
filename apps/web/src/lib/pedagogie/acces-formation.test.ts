import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The one access rule of the formation. `accesFormation()` lets through an active admin, or an
 * active member the switch row and the pure rule permit ; anything else is `notFound()`. The images route reads the
 * same rule by `lireAccesFormation()`, the shell by `accesDeLaCoque(session)`, the legal pages by
 * `lireTextesLegaux()`. Fictive sessions and rows only ; the rule's own table is `regle-ouverture.test.ts`. The
 * sweep at the end reads every source file of the formation and the legal pages, found on disk. The account, the
 * notice's proofs and the suppression list keep a fake here only to count that the gate never reads them any more.
 */

const authMock = vi.fn();
const reportErrorMock = vi.fn();
const base = vi.hoisted(() => ({
  reglage: vi.fn(),
  user: vi.fn(),
  preuve: vi.fn(),
  suppression: vi.fn(),
  geste: vi.fn(),
  accord: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: authMock }));
vi.mock('@/lib/observability', () => ({ reportError: reportErrorMock }));
vi.mock('@/lib/db', () => ({
  db: {
    formationReglage: { findUnique: base.reglage },
    user: { findUnique: base.user },
    emailDispatchClaim: { findFirst: base.preuve },
    emailSuppression: { findUnique: base.suppression },
    // The consent and the gestures are two reads of the same journal, told apart by their kind.
    learningEvent: {
      findFirst: (args: { where: { kind?: unknown } }) =>
        args.where.kind === 'accord_testeur' ? base.accord(args) : base.geste(args),
    },
  },
}));
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

const {
  accesAccord,
  accesDeLaCoque,
  accesFormation,
  formationPermise,
  lireAccesFormation,
  lireTextesLegaux,
} = await import('./acces-formation');

const USER = 'usr_fictif_1000000001';
// Under exactOptionalPropertyTypes a session without a role has no `role` key, never `role: undefined`.
const session = (role: string | undefined, status: string) => ({
  user: { id: USER, status, ...(role === undefined ? {} : { role }) },
});
const enTest = (comptesTest: string[] = [USER]) =>
  base.reglage.mockResolvedValue({ etat: 'test', comptesTest, ouverteLe: null });
const OUVERTE = new Date('2026-01-01T00:00:00.000Z');
const tousOuvert = () =>
  base.reglage.mockResolvedValue({ etat: 'tous', comptesTest: [], ouverteLe: OUVERTE });
const erreurPrisma = (code: string) => Object.assign(new Error('table absente'), { code });

beforeEach(() => {
  authMock.mockReset();
  reportErrorMock.mockReset();
  for (const f of Object.values(base)) f.mockReset();
  base.reglage.mockResolvedValue(null);
  base.user.mockResolvedValue({
    createdAt: new Date('2025-06-01T00:00:00.000Z'),
    email: 'Membre@Exemple.invalid ',
  });
  base.preuve.mockResolvedValue(null);
  base.suppression.mockResolvedValue(null);
  base.geste.mockResolvedValue(null);
  base.accord.mockResolvedValue(null);
});

describe('l accord du compte de test, lu dans le journal de la formation', () => {
  it('sans accord : ferme avec la marque accord, pages et actions refusees ; son accord ecrit le laisse entrer', async () => {
    enTest();
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'ferme', marque: 'accord' });
    expect(base.accord).toHaveBeenCalledWith({
      where: { userId: USER, kind: 'accord_testeur' },
      select: { id: true },
    });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesFormation()).rejects.toThrow('NEXT_NOT_FOUND');
    base.accord.mockResolvedValueOnce({ id: 'evt_fictif_1' });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesFormation()).resolves.toEqual({ userId: USER });
  });

  it('en tous, la regle ordinaire s applique au compte de test : son accord n est meme pas lu', async () => {
    base.reglage.mockResolvedValue({ etat: 'tous', comptesTest: [USER], ouverteLe: OUVERTE });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'permis', userId: USER });
    expect(base.accord).not.toHaveBeenCalled();
  });

  it('l accord n est pas un geste : refermee apres ouverture, un testeur qui n a fait que consentir n est pas en pause', async () => {
    base.reglage.mockResolvedValue({ etat: 'fermee', comptesTest: [USER], ouverteLe: OUVERTE });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'ferme' });
    expect(base.geste).toHaveBeenCalledWith({
      where: { userId: USER, kind: { not: 'accord_testeur' } },
      select: { id: true },
    });
  });

  it('accesAccord ouvre l ecran d accord au seul compte de test qui attend son accord, et a personne d autre', async () => {
    enTest();
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesAccord()).resolves.toEqual({ userId: USER });
    // Already consented, he enters the formation: the consent screen is no longer his.
    base.accord.mockResolvedValueOnce({ id: 'evt_fictif_1' });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesAccord()).rejects.toThrow('NEXT_NOT_FOUND');
    authMock.mockResolvedValueOnce(session('admin', 'active'));
    await expect(accesAccord()).rejects.toThrow('NEXT_NOT_FOUND');
    authMock.mockResolvedValueOnce(session('member', 'suspended'));
    await expect(accesAccord()).rejects.toThrow('NEXT_NOT_FOUND');
    authMock.mockResolvedValueOnce(null);
    await expect(accesAccord()).rejects.toThrow('NEXT_NOT_FOUND');
    enTest(['usr_fictif_autre']);
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesAccord()).rejects.toThrow('NEXT_NOT_FOUND');
    base.reglage.mockResolvedValue({ etat: 'tous', comptesTest: [USER], ouverteLe: OUVERTE });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesAccord()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('accesAccord rend la main a dejaPermis pour un compte deja permis ; sans elle, et pour tout autre, refuse', async () => {
    const dejaPermis = vi.fn((): never => {
      throw new Error('NEXT_REDIRECT');
    });
    enTest();
    base.accord.mockResolvedValue({ id: 'evt_fictif_1' });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesAccord(dejaPermis)).rejects.toThrow('NEXT_REDIRECT');
    expect(dejaPermis).toHaveBeenCalledTimes(1);
    // The consent page passes none: the same account there is still a 404.
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesAccord()).rejects.toThrow('NEXT_NOT_FOUND');
    // Anyone the rule does not permit is refused, the hand-over never called.
    base.accord.mockResolvedValue(null);
    enTest(['usr_fictif_autre']);
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesAccord(dejaPermis)).rejects.toThrow('NEXT_NOT_FOUND');
    authMock.mockResolvedValueOnce(session('member', 'suspended'));
    await expect(accesAccord(dejaPermis)).rejects.toThrow('NEXT_NOT_FOUND');
    expect(dejaPermis).toHaveBeenCalledTimes(1);
  });

  it('le compte de test sans accord, dejaPermis donnee, ouvre l ecran d accord et la poignee n est jamais appelee', async () => {
    // The action's own call (« D'accord, j'entre », first click): the hand-over is only for an account the rule already
    // permits ; called on the mark `accord`, it would send him back to /formation without his consent written.
    const dejaPermis = vi.fn((): never => {
      throw new Error('NEXT_REDIRECT');
    });
    enTest();
    base.accord.mockResolvedValue(null);
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesAccord(dejaPermis)).resolves.toEqual({ userId: USER });
    expect(base.accord).toHaveBeenCalledTimes(1);
    expect(dejaPermis).not.toHaveBeenCalled();
  });

  it('accesAccord : une session illisible ferme l ecran, rapportee, et une lecture de l accord en erreur aussi', async () => {
    authMock.mockRejectedValueOnce(new Error('session illisible'));
    await expect(accesAccord()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(reportErrorMock).toHaveBeenCalledWith('formation.access', expect.any(Error));
    enTest();
    base.accord.mockRejectedValueOnce(new Error('journal illisible'));
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesAccord()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(reportErrorMock).toHaveBeenCalledWith('formation.reglage', expect.any(Error));
  });
});

describe('la lecture des faits', () => {
  it('en test, un membre hors de la liste et sans ouverte_le ne lit aucun fait', async () => {
    enTest(['usr_fictif_autre']);
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'ferme' });
    expect(base.user).not.toHaveBeenCalled();
    expect(base.geste).not.toHaveBeenCalled();
    expect(base.accord).not.toHaveBeenCalled();
  });
});

describe('accesFormation', () => {
  it('un admin fictif actif passe, sans lire le reglage', async () => {
    authMock.mockResolvedValueOnce(session('admin', 'active'));
    await expect(accesFormation()).resolves.toEqual({ userId: USER, admin: true });
    expect(base.reglage).not.toHaveBeenCalled();
  });

  it('ligne absente, un membre fictif actif est refuse', async () => {
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(accesFormation()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('une session sans role est un membre : refusee tant que la ligne est absente', async () => {
    authMock.mockResolvedValueOnce(session(undefined, 'active'));
    await expect(accesFormation()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('table absente (P2021) ou base illisible, ferme et rapporte formation.reglage', async () => {
    for (const err of [erreurPrisma('P2021'), new Error('base illisible')]) {
      reportErrorMock.mockReset();
      base.reglage.mockRejectedValueOnce(err);
      authMock.mockResolvedValueOnce(session('member', 'active'));
      await expect(lireAccesFormation()).resolves.toEqual({ statut: 'ferme' });
      expect(reportErrorMock).toHaveBeenCalledWith('formation.reglage', expect.any(Error));
    }
  });

  it('une lecture du journal en erreur ferme, rapportee', async () => {
    base.reglage.mockResolvedValue({ etat: 'fermee', comptesTest: [], ouverteLe: OUVERTE });
    base.geste.mockRejectedValueOnce(new Error('journal illisible'));
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'ferme' });
    expect(reportErrorMock).toHaveBeenCalledWith('formation.reglage', expect.any(Error));
  });

  it('un statut inactif est refuse, admin compris, meme ouvert a tous', async () => {
    tousOuvert();
    authMock.mockResolvedValueOnce(session('admin', 'suspended'));
    await expect(accesFormation()).rejects.toThrow('NEXT_NOT_FOUND');
    authMock.mockResolvedValueOnce(session('member', 'suspended'));
    await expect(accesFormation()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  // `active` against every other value, never against `suspended` alone.
  it.each(['deleted', 'pending', '', 'Active', undefined])(
    'un statut autre que active est refuse, admin compris, ouvert a tous : %s (L3c B3-06)',
    async (status) => {
      tousOuvert();
      authMock.mockResolvedValueOnce({ user: { id: USER, role: 'admin', status } });
      await expect(lireAccesFormation()).resolves.toEqual({ statut: 'sans-session' });
    },
  );
});

describe('sans le verrou des 14 jours : en tous, la ligne de reglage seule', () => {
  /** Every fake of the base but the switch row: the gate must call none of them in `tous`. */
  const autresLectures = () => [base.user, base.preuve, base.suppression, base.geste, base.accord];

  it('tous : un membre actif entre, et le controle n a fait qu une lecture, la ligne de reglage', async () => {
    for (const ouverteLe of [OUVERTE, null]) {
      for (const f of Object.values(base)) f.mockClear();
      base.reglage.mockResolvedValue({ etat: 'tous', comptesTest: [], ouverteLe });
      authMock.mockResolvedValueOnce(session('member', 'active'));
      await expect(accesFormation()).resolves.toEqual({ userId: USER });
      expect(base.reglage).toHaveBeenCalledTimes(1);
      for (const f of autresLectures()) expect(f).not.toHaveBeenCalled();
    }
  });

  it('tous : la coque et formationPermise disent permis au membre actif, sans autre lecture', async () => {
    tousOuvert();
    await expect(accesDeLaCoque(session('member', 'active'))).resolves.toEqual({
      statut: 'permis',
      userId: USER,
    });
    authMock.mockResolvedValueOnce(session(undefined, 'active'));
    await expect(formationPermise()).resolves.toEqual({ userId: USER });
    for (const f of autresLectures()) expect(f).not.toHaveBeenCalled();
  });

  it('tous : un compte suspendu n entre pas, refuse avant la regle, sans aucune lecture', async () => {
    tousOuvert();
    authMock.mockResolvedValueOnce(session('member', 'suspended'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'sans-session' });
    authMock.mockResolvedValueOnce(session('member', 'suspended'));
    await expect(accesFormation()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(base.reglage).not.toHaveBeenCalled();
  });

  it('hors de tous, la porte ne lit plus le compte : un testeur sans accord ni geste a des faits faux, faux, pas absents', async () => {
    enTest();
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'ferme', marque: 'accord' });
    base.reglage.mockResolvedValue({ etat: 'fermee', comptesTest: [], ouverteLe: OUVERTE });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'ferme' });
    base.geste.mockResolvedValueOnce({ id: 'evt_fictif_2' });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'ferme', marque: 'pause' });
    for (const f of [base.user, base.preuve, base.suppression]) expect(f).not.toHaveBeenCalled();
  });
});

describe('la meme regle, lue par la route des images, la navigation et la coque', () => {
  it('lireAccesFormation : sans session active, fermee, permise ; une lecture de session par appel', async () => {
    authMock.mockResolvedValueOnce(null);
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'sans-session' });
    authMock.mockResolvedValueOnce(session('member', 'suspended'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'sans-session' });
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({ statut: 'ferme' });
    authMock.mockResolvedValueOnce(session('admin', 'active'));
    await expect(lireAccesFormation()).resolves.toEqual({
      statut: 'permis',
      userId: USER,
      admin: true,
    });
    expect(authMock).toHaveBeenCalledTimes(4);
  });

  it('la coque recoit la session deja lue et ne relit jamais auth()', async () => {
    enTest(['usr_fictif_autre']);
    await expect(accesDeLaCoque(session('member', 'active'))).resolves.toEqual({
      statut: 'ferme',
    });
    await expect(accesDeLaCoque(session('admin', 'active'))).resolves.toEqual({
      statut: 'permis',
      userId: USER,
      admin: true,
    });
    expect(authMock).not.toHaveBeenCalled();
  });

  it('formationPermise ne leve jamais : null pour un membre fictif, l utilisateur pour un admin fictif', async () => {
    authMock.mockResolvedValueOnce(session('member', 'active'));
    await expect(formationPermise()).resolves.toBeNull();
    authMock.mockResolvedValueOnce(session('admin', 'active'));
    await expect(formationPermise()).resolves.toEqual({ userId: USER, admin: true });
  });

  it('une session illisible ferme la formation, signalee, sans jamais lever', async () => {
    authMock.mockRejectedValueOnce(new Error('session illisible'));
    await expect(formationPermise()).resolves.toBeNull();
    expect(reportErrorMock).toHaveBeenCalledWith('formation.access', expect.any(Error));
    authMock.mockRejectedValueOnce(new Error('session illisible'));
    await expect(accesFormation()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('une session illisible est rapportee par son nom et son code, jamais son message ni sa cause', async () => {
    const CANARI = 'canari-acces-e94-8b7c';
    authMock.mockRejectedValueOnce(
      Object.assign(new Error(`jeton ${CANARI} ${USER}`, { cause: new Error(`cause ${CANARI}`) }), {
        code: 'JWTSessionError',
        meta: { userId: USER },
      }),
    );
    await expect(formationPermise()).resolves.toBeNull();
    expect(reportErrorMock).toHaveBeenCalledTimes(1);
    const [scope, err] = reportErrorMock.mock.calls[0]! as [string, Error];
    expect(scope).toBe('formation.access');
    expect(err).toBeInstanceOf(Error);
    const vu = JSON.stringify({
      ...err,
      name: err.name,
      message: err.message,
      stack: err.stack,
      cause: String(err.cause),
    });
    expect(vu, 'le code reste').toContain('JWTSessionError');
    expect(vu).not.toContain(CANARI);
    expect(vu).not.toContain(USER);
  });
});

describe('lireTextesLegaux (contrat avec les pages legales)', () => {
  it('table absente (P2021) ou ligne absente : ferme, sans date', async () => {
    base.reglage.mockRejectedValueOnce(erreurPrisma('P2021'));
    await expect(lireTextesLegaux()).resolves.toEqual({ ouvert: false, ouverteLe: null });
    await expect(lireTextesLegaux()).resolves.toEqual({ ouvert: false, ouverteLe: null });
  });

  it('ouverte_le passe : ouvert, a vie, quel que soit l etat ; a venir : ferme', async () => {
    base.reglage.mockResolvedValueOnce({ ouverteLe: OUVERTE });
    await expect(lireTextesLegaux()).resolves.toEqual({ ouvert: true, ouverteLe: OUVERTE });
    const demain = new Date(Date.now() + 86_400_000);
    base.reglage.mockResolvedValueOnce({ ouverteLe: demain });
    await expect(lireTextesLegaux()).resolves.toEqual({ ouvert: false, ouverteLe: demain });
  });

  it('refermee apres l ouverture (etat fermee, ouverte_le passe) : les textes restent ouverts (PR6)', async () => {
    base.reglage.mockResolvedValueOnce({ etat: 'fermee', comptesTest: [], ouverteLe: OUVERTE });
    await expect(lireTextesLegaux()).resolves.toEqual({ ouvert: true, ouverteLe: OUVERTE });
  });

  it('la borne : 1 ms avant ouverte_le ferme, a ouverte_le pile ouvert', async () => {
    const T = new Date('2026-11-26T00:00:00.000Z'); // allow-absolute-date pinned-clock
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(T.getTime() - 1);
      base.reglage.mockResolvedValueOnce({ ouverteLe: T });
      await expect(lireTextesLegaux()).resolves.toEqual({ ouvert: false, ouverteLe: T });
      vi.setSystemTime(T);
      base.reglage.mockResolvedValueOnce({ ouverteLe: T });
      await expect(lireTextesLegaux()).resolves.toEqual({ ouvert: true, ouverteLe: T });
    } finally {
      vi.useRealTimers();
    }
  });

  it('base illisible : la fonction leve, jamais un texte devine', async () => {
    base.reglage.mockRejectedValueOnce(erreurPrisma('P1001'));
    await expect(lireTextesLegaux()).rejects.toThrow('table absente');
  });
});

// The sweep: every source file of the formation found on disk, never a named list.
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fichiers = (dir: string): string[] =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return fichiers(p);
        return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
      })
    : [];
/**
 * Every formation source but the rule itself (`acces-formation.ts`), its pure rule (`regle-ouverture.ts`) and the
 * phase 05 gate kept for its own gate (`acces.ts`, which nothing may import any more). The components of the
 * formation live
 * under `components/pedagogie` (two folders only were read).
 */
const REGLE = [
  'lib/pedagogie/acces-formation.ts',
  'lib/pedagogie/regle-ouverture.ts',
  'lib/pedagogie/acces.ts',
];
const relatifs = (racines: string[]) =>
  racines
    .flatMap((racine) => fichiers(path.join(SRC, racine)))
    .map((f) => path.relative(SRC, f).split(path.sep).join('/'))
    .filter((f) => !REGLE.includes(f));
const SOURCES = relatifs([
  'app/(pedagogie)',
  'app/api/media-pedagogie',
  // The route that counts the browser errors.
  'app/api/formation',
  'components/pedagogie',
  'lib/pedagogie',
]);
/** The legal pages read the switch through `lireTextesLegaux()` only, never the row themselves. */
const LECTEURS = [...SOURCES, ...relatifs(['app/legal'])];
const lire = (f: string) => fs.readFileSync(path.join(SRC, f), 'utf8');
/** The name of the first awaited call after `depuis` in `texte`. */
const premierAwait = (texte: string, depuis: number) =>
  /await\s+([\w.]+)\(/.exec(texte.slice(depuis))?.[1];
/**
 * A read of the session, the role, the switch row or an old flag, by any spelling: an import of the session, of
 * `acces` or `flags` by any path, a call of `auth(`, `user.role` with or without `?.`, `.admin`, `formationReglage`.
 */
// Both quotes, a dynamic import of the session, the session's user under any name, a
// nested destructuring, a flag read from the environment, the token of next-auth, the cookies.
const LECTURE_DIRECTE =
  /from ['"]@\/auth['"]|from ['"]@\/lib\/auth|from ['"][^'"]*\/(acces|flags|ouverture-core)['"]|import\(\s*['"]@\/(auth|lib\/auth)|import\(\s*['"][^'"]*\/(acces|flags|ouverture-core)['"]|\bauth\s*\(|\buser\s*\??\.\s*role\b|\buser\s*\??\.?\s*\[\s*['"]role['"]|\{[^}]*\brole\b[^}]*\}\s*=\s*[\w.?]*user\b|\.admin\b|\bsession\s*\??\.\s*user\b|\buser\s*:\s*\{[^}]*\brole\b|process\.env\.FORMATION|process\.env\[\s*['"]FORMATION|\bgetToken\b|['"]next-auth|\bcookies\s*\(|\bformationReglage\b|\bformation_reglage\b/;

describe('une seule regle d acces dans tout le code de la formation', () => {
  it('le balayage trouve les actions, la route des images, la logique et les pages legales (sinon il ne prouve rien)', () => {
    expect(SOURCES).toContain('app/(pedagogie)/formation/actions.ts');
    expect(SOURCES).toContain('app/api/media-pedagogie/[...chemin]/route.ts');
    expect(SOURCES).toContain('app/api/formation/erreur/route.ts');
    expect(SOURCES).toContain('lib/pedagogie/etats.ts');
    expect(LECTEURS).toContain('app/legal/privacy/page.tsx');
    for (const f of REGLE) expect(LECTEURS).not.toContain(f);
  });

  it.each([
    'const s = await auth();',
    "import { OUVERT } from './flags';",
    "import { accesMembre } from '../pedagogie/acces';",
    'if (session?.user?.role === "admin") {}',
    'const r = session.user.role;',
    'const { role } = session.user;',
    "const r = session.user['role'];",
    "const { OUVERT } = await import('./flags');",
    "const r = await db.formationReglage.findUnique({ where: { id: 'ouverture' } });",
    'SELECT ouverte_le FROM formation_reglage',
    // The opening command's core writes the row without naming it at the call site.
    "import { writeSwitchOn } from './ouverture-core';",
    "const { writeSwitchOn } = await import('@/lib/pedagogie/ouverture-core');",
  ])('temoin : %s est une lecture directe', (s) => {
    expect(LECTURE_DIRECTE.test(s)).toBe(true);
  });

  it('temoin de precision : le role d une video n est pas une lecture du role', () => {
    expect(LECTURE_DIRECTE.test("video?.role !== 'principale'")).toBe(false);
  });

  /** Seven spellings the first pattern let through, each one fictive. */
  const DETOURNEES = [
    "const { auth: lire } = await import('@/auth');",
    'const u = session.user; const r = u.role;',
    'import { auth } from "@/auth";',
    "const ouverte = process.env.FORMATION_ETAT === 'tous';",
    "import { getToken } from 'next-auth/jwt';",
    'const { user: { role } } = session;',
    "const jeton = (await cookies()).get('authjs.session-token');",
  ];
  it.each(DETOURNEES.map((s, i) => [i + 1, s] as const))(
    'temoin B3-07 : la graphie detournee %i est une lecture directe',
    (_i, s) => {
      expect(LECTURE_DIRECTE.test(s)).toBe(true);
    },
  );

  /**
   * The two cores of the opening command: run by `scripts/` only, they get the database as
   * a parameter and write the switch row by its contract's name (`ouverture-core.ts`), or take one helper from that
   * core (`chiffres-core.ts`). Only those two tokens are forgiven, in those two files named exactly: every other
   * reading (session, role, cookies, flags) is still refused there, and any other file importing the core is refused.
   */
  const COEURS_DE_COMMANDE: Record<string, RegExp> = {
    'lib/pedagogie/ouverture-core.ts': /\bformationReglage\b|\bformation_reglage\b/g,
    // The exact line of its one import, never every import of the core.
    'lib/pedagogie/chiffres-core.ts': /^import \{ errorFields \} from '\.\/ouverture-core';\r?$/gm,
  };
  const jugerTexte = (f: string, texte: string) => {
    const pardon = COEURS_DE_COMMANDE[f];
    return pardon ? texte.replace(pardon, '') : texte;
  };
  const texteJuge = (f: string) => jugerTexte(f, lire(f));

  it('le pardon de chiffres-core ne couvre que la ligne exacte de son import de errorFields', () => {
    const f = 'lib/pedagogie/chiffres-core.ts';
    const permis = "import { errorFields } from './ouverture-core';";
    expect(LECTURE_DIRECTE.test(jugerTexte(f, permis))).toBe(false);
    for (const detour of [
      `${permis}\nimport { writeSwitchOn } from './ouverture-core';`,
      "import { errorFields, writeSwitchOn } from './ouverture-core';",
      "import { writeSwitchOn as errorFields } from './ouverture-core';",
    ]) {
      expect(LECTURE_DIRECTE.test(jugerTexte(f, detour)), detour).toBe(true);
    }
  });

  /** The consent screen and its action: the one door of the formation its own gate opens. */
  const PORTE_ACCORD = 'app/(pedagogie)/formation/accord/page.tsx';
  const ACTION_ACCORD = 'app/(pedagogie)/formation/accord/actions.ts';

  it('l ecran d accord et son action commencent par accesAccord(), l action n exporte que des fonctions async', () => {
    expect(SOURCES).toContain(PORTE_ACCORD);
    expect(SOURCES).toContain(ACTION_ACCORD);
    const page = lire(PORTE_ACCORD);
    expect(premierAwait(page, page.indexOf('export default'))).toBe('accesAccord');
    const texte = lire(ACTION_ACCORD);
    const exports = [...texte.matchAll(/^export\s+(?!type\b)(?:async\s+function\s+(\w+)|\S+)/gm)];
    expect(exports.length).toBeGreaterThan(0);
    for (const e of exports) {
      expect(e[1], e[0]).toBeDefined();
      expect(premierAwait(texte, e.index ?? 0), e[1]).toBe('accesAccord');
    }
  });

  it('aucune source de la formation ni page legale ne lit la session, le role, le reglage ou un drapeau', () => {
    for (const f of Object.keys(COEURS_DE_COMMANDE)) expect(LECTEURS).toContain(f);
    expect(LECTEURS.filter((f) => LECTURE_DIRECTE.test(texteJuge(f)))).toEqual([]);
  });

  it('les anciens drapeaux ont disparu de tout src, tests compris', () => {
    // The names are built from pieces, so this file never finds itself.
    const NOMS = [['FORMATION', 'OUVERTE'].join('_'), ['DATE', 'OUVERTURE'].join('_')];
    const tout = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return tout(p);
        return /\.(tsx?|json)$/.test(e.name) ? [p] : [];
      });
    const fichiersVus = tout(SRC);
    expect(fichiersVus.length).toBeGreaterThan(100);
    const trouves = fichiersVus.flatMap((f) =>
      fs
        .readFileSync(f, 'utf8')
        .split('\n')
        .flatMap((ligne, i) =>
          NOMS.some((n) => new RegExp(`\\b${n}\\b`).test(ligne))
            ? [`${path.relative(SRC, f).split(path.sep).join('/')}:${i + 1}`]
            : [],
        ),
    );
    expect(trouves).toEqual([]);
  });

  it('actions.ts n exporte que des fonctions async, chacune gardee', () => {
    const texte = lire('app/(pedagogie)/formation/actions.ts');
    const exports = [...texte.matchAll(/^export\s+(?!type\b)(?:async\s+function\b|\S+)/gm)].map(
      (m) => m[0],
    );
    expect(exports.length).toBeGreaterThan(0);
    expect(exports.filter((e) => !/^export\s+async\s+function$/.test(e))).toEqual([]);
  });

  it('chaque handler de route lit la regle, aucun layout n attend une lecture', () => {
    const METHODE = 'GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS';
    const routes = SOURCES.filter((s) => s.endsWith('/route.ts'));
    expect(routes.length).toBeGreaterThan(0);
    for (const f of routes) {
      const texte = lire(f);
      const handlers = [
        ...texte.matchAll(
          new RegExp(
            `export\\s+(?:async\\s+)?function\\s+(${METHODE})\\b|export\\s+const\\s+(${METHODE})\\b`,
            'g',
          ),
        ),
      ];
      expect(handlers.length, f).toBeGreaterThan(0);
      for (const h of handlers)
        expect(premierAwait(texte, h.index ?? 0), `${f} ${h[1] ?? h[2]}`).toBe(
          'lireAccesFormation',
        );
    }
    const layouts = SOURCES.filter((s) => s.endsWith('/layout.tsx'));
    expect(layouts.length).toBeGreaterThan(0);
    for (const f of layouts) expect(/\bawait\b/.test(lire(f)), f).toBe(false);
  });

  it('chaque action exportee commence par accesFormation()', () => {
    const texte = lire('app/(pedagogie)/formation/actions.ts');
    const actions = [...texte.matchAll(/export async function (\w+)/g)];
    expect(actions.length).toBeGreaterThan(0);
    for (const a of actions) expect(premierAwait(texte, a.index ?? 0), a[1]).toBe('accesFormation');
  });

  it('chaque page commence par accesFormation(), chaque route par lireAccesFormation()', () => {
    for (const f of SOURCES.filter((s) => s.endsWith('/page.tsx') && s !== PORTE_ACCORD)) {
      const texte = lire(f);
      expect(premierAwait(texte, texte.indexOf('export default')), f).toBe('accesFormation');
    }
    const routes = SOURCES.filter((s) => s.endsWith('/route.ts'));
    expect(routes.length).toBeGreaterThan(0);
    for (const f of routes) {
      const texte = lire(f);
      // Its first handler, whatever its method (the door of the gestures is a POST ; this test knew GET only).
      const handler = texte.search(
        /export async function (?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/,
      );
      expect(handler, f).toBeGreaterThanOrEqual(0);
      expect(premierAwait(texte, handler), f).toBe('lireAccesFormation');
    }
  });
});
