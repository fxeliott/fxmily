import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The owner's page that shows what members write in the formation (A9, product decision). The
 * page function is run for real and its markup read: who gets in, what is shown, and what the audit line never
 * carries. Fictive members only.
 */
const { authMock, listMock, auditMock, redirectMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  listMock: vi.fn(),
  auditMock: vi.fn(),
  redirectMock: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth: authMock }));
vi.mock('@/lib/admin/formation-answers-service', () => ({
  listFormationAnswersForAdmin: listMock,
}));
vi.mock('@/lib/auth/audit', () => ({ logAudit: auditMock }));
vi.mock('next/navigation', () => ({ redirect: redirectMock }));
// A moving background of the admin pages: nothing of this page.
vi.mock('@/components/dashboard/dashboard-ambient', () => ({ DashboardAmbient: () => null }));

import AdminFormationAnswersPage from './page';

const ADMIN = { user: { id: 'admin-fictif', role: 'admin', status: 'active' } };
const CUID = 'cmg1a2b3c4d5e6f7g8h9i0j1k';

const reponse = (o: Record<string, unknown> = {}) => ({
  id: 'reponse-1',
  memberId: 'membre-1',
  memberDisplayName: 'Membre Fictif',
  questionKey: 'independance-education.question-libre',
  moment: 'apres',
  questionText: 'Question fictive du module',
  answerText: 'Réponse fictive du membre',
  createdAt: '2026-11-30T09:15:00.000Z', // allow-absolute-date display-only
  ...o,
});

const rendre = async (search: { cursor?: string } = {}) =>
  renderToStaticMarkup(await AdminFormationAnswersPage({ searchParams: Promise.resolve(search) }));

beforeEach(() => {
  vi.resetAllMocks();
  // Next's redirect never returns: it throws its own signal.
  redirectMock.mockImplementation((adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  });
  auditMock.mockResolvedValue(undefined);
  listMock.mockResolvedValue({ items: [], nextCursor: null });
});

describe('qui entre', () => {
  it.each([
    ['personne de connecté', null],
    ['un membre', { user: { id: 'membre-1', role: 'member', status: 'active' } }],
    ['une session sans rôle', { user: { id: 'membre-1', status: 'active' } }],
    // The proxy refuses a non-active account first ; the page locks on it too, as health, system and cards do.
    [
      'un administrateur suspendu',
      { user: { id: 'admin-fictif', role: 'admin', status: 'suspended' } },
    ],
  ])(
    '%s est renvoyé à la connexion, sans qu’une réponse soit lue ni tracée',
    async (_, session) => {
      authMock.mockResolvedValue(session);
      await expect(rendre()).rejects.toThrow('REDIRECTION /login');
      expect(listMock).not.toHaveBeenCalled();
      expect(auditMock).not.toHaveBeenCalled();
    },
  );

  it('l’administrateur entre', async () => {
    authMock.mockResolvedValue(ADMIN);
    await expect(rendre()).resolves.toContain('Réponses de la formation');
    expect(redirectMock).not.toHaveBeenCalled();
  });
});

describe('ce que la page montre', () => {
  beforeEach(() => authMock.mockResolvedValue(ADMIN));

  it('ses mots tels quels, la question qu’il a vue, qui il est et quand', async () => {
    listMock.mockResolvedValue({
      items: [reponse({ answerText: 'Ligne une.\nLigne <b>deux</b> & fin.' })],
      nextCursor: null,
    });
    const html = await rendre();
    expect(html).toContain('data-slot="admin-formation-answers-list"');
    expect(html).toContain('Membre Fictif');
    // A member without a name is shown by his e-mail: a long one breaks instead of pushing a phone's page wide.
    expect(html).toMatch(/overflow-wrap:anywhere[^>]*>Membre Fictif/);
    expect(html).toContain('Question fictive du module');
    // Verbatim, and never as markup of the page.
    expect(html).toContain('Ligne une.\nLigne &lt;b&gt;deux&lt;/b&gt; &amp; fin.');
    // His line breaks are kept, on HIS text.
    expect(html).toMatch(/whitespace-pre-wrap[^>]*>Ligne une\./);
    expect(html).toContain('dateTime="2026-11-30T09:15:00.000Z"'); // allow-absolute-date display-only
    // 09:15 UTC is 10:15 in Paris, the owner's clock.
    expect(html).toMatch(/30\/11\/2026[^<]*10:15/);
    expect(html).toContain('href="/admin/members/membre-1"');
  });

  it.each([
    ['avant', 'Avant le module'],
    ['apres', 'Après le module'],
    ['carte', 'Dans le cours'],
    ['si-alors', 'Phrase « si... alors »'],
    ['lettre', 'Lettre à lui-même'],
    ['seance', 'Après une séance'],
    ['lien', 'Lien vers son graphique'],
  ])('le moment « %s » est dit en clair : %s', async (moment, libelle) => {
    listMock.mockResolvedValue({ items: [reponse({ moment })], nextCursor: null });
    expect(await rendre()).toContain(libelle);
  });

  it('chaque réponse mène à l’écran d’avant l’appel de son membre, nommé pour un lecteur d’écran', async () => {
    listMock.mockResolvedValue({ items: [reponse()], nextCursor: null });
    expect(await rendre()).toMatch(
      /href="\/admin\/formation\/membres\/membre-1"[^>]*>Avant l’appel<span class="sr-only"> avec Membre Fictif/,
    );
  });

  it('un moment inconnu s’affiche tel quel, jamais une page cassée', async () => {
    listMock.mockResolvedValue({ items: [reponse({ moment: 'moment-neuf' })], nextCursor: null });
    expect(await rendre()).toContain('moment-neuf');
  });

  it('une adresse écrite par un membre reste du texte, jamais un lien à suivre', async () => {
    listMock.mockResolvedValue({
      items: [reponse({ moment: 'lien', answerText: 'https://exemple.test/graphique' })],
      nextCursor: null,
    });
    const html = await rendre();
    expect(html).toContain('https://exemple.test/graphique');
    expect(html).not.toMatch(/href="https?:/);
  });

  // After a session a member may touch « Pas encore tradé » : the server stores that sentence as the answer.
  it('« Pas encore tradé » est un bouton touché, pas un texte écrit : la page le dit', async () => {
    listMock.mockResolvedValue({
      // Written whole, never read from COPY: a rewording of the key must turn this test red (the stored rows keep
      // the old sentence).
      items: [reponse({ moment: 'seance', answerText: 'Pas encore tradé.' })],
      nextCursor: null,
    });
    expect(await rendre()).toContain('Après une séance · bouton touché');
    listMock.mockResolvedValue({
      items: [reponse({ moment: 'seance', answerText: 'Ma phrase a tenu.' })],
      nextCursor: null,
    });
    expect(await rendre()).not.toContain('bouton touché');
    // The same sentence at another moment is a text he wrote: only the session has that button.
    listMock.mockResolvedValue({
      items: [reponse({ moment: 'apres', answerText: 'Pas encore tradé.' })],
      nextCursor: null,
    });
    expect(await rendre()).not.toContain('bouton touché');
  });

  it('le chapeau garde son deux-points sur la ligne de son mot, par une espace insécable', async () => {
    expect(await rendre()).toContain(`privée${String.fromCodePoint(0xa0)}:`);
  });

  // Product decision (on distress, only the helpline numbers) and the privacy text (« l'app ne marque ni ne signale
  // rien »): a message of distress follows the ordinary circuit, here too.
  it('rien n’est marqué selon ce qu’un texte dit : la même page pour des mots de détresse', async () => {
    const page = async (answerText: string) => {
      listMock.mockResolvedValue({ items: [reponse({ answerText })], nextCursor: null });
      return (await rendre()).split(answerText).join('§');
    };
    expect(await page('Je veux mourir, je n’en peux plus.')).toBe(
      await page('Je note mon plan avant la séance.'),
    );
  });

  it('le pied dit combien de réponses sont montrées, et ramène au début quand on est plus bas', async () => {
    listMock.mockResolvedValue({ items: [reponse()], nextCursor: null });
    expect(await rendre()).toMatch(/Affichage de 1 réponse(?!s)/);
    listMock.mockResolvedValue({
      items: [reponse(), reponse({ id: 'reponse-2' })],
      nextCursor: null,
    });
    const html = await rendre({ cursor: CUID });
    expect(html).toContain('Affichage de 2 réponses');
    expect(html).toMatch(/href="\/admin\/formation\/reponses"[^>]*>revenir au début/);
  });

  it('rien : la page le dit, sans liste', async () => {
    const html = await rendre();
    expect(html).toContain('Aucune réponse pour le moment.');
    expect(html).not.toContain('admin-formation-answers-list');
    // An empty display is traced too: he opened the page.
    expect(auditMock).toHaveBeenCalledWith(expect.objectContaining({ metadata: { count: 0 } }));
  });

  it('le bas du fil : la page le dit et ramène au début', async () => {
    const html = await rendre({ cursor: CUID });
    expect(html).toContain('Fin de la liste.');
    expect(html).toContain('href="/admin/formation/reponses"');
  });

  it('une suite : un lien vers les réponses plus anciennes, par le dernier identifiant montré', async () => {
    listMock.mockResolvedValue({ items: [reponse()], nextCursor: CUID });
    expect(await rendre()).toContain(`href="/admin/formation/reponses?cursor=${CUID}"`);
  });
});

describe('le curseur de l’adresse', () => {
  beforeEach(() => authMock.mockResolvedValue(ADMIN));

  it('un curseur forgé retombe sur la première page, jamais dans la requête', async () => {
    await rendre({ cursor: '../../etc/passwd' });
    expect(listMock).toHaveBeenCalledWith({ limit: 50, cursor: undefined });
  });

  it('un identifiant bien formé est transmis', async () => {
    await rendre({ cursor: CUID });
    expect(listMock).toHaveBeenCalledWith({ limit: 50, cursor: CUID });
  });

  it('une lecture qui échoue avec un curseur ramène au début, sans page d’erreur', async () => {
    listMock.mockRejectedValue(new Error('curseur absent'));
    await expect(rendre({ cursor: CUID })).rejects.toThrow('REDIRECTION /admin/formation/reponses');
    expect(auditMock).not.toHaveBeenCalled();
  });

  it('une vraie panne de la base, sans curseur, remonte', async () => {
    listMock.mockRejectedValue(new Error('base en panne'));
    await expect(rendre()).rejects.toThrow('base en panne');
    expect(auditMock).not.toHaveBeenCalled();
  });
});

describe('la trace', () => {
  it('une ligne par affichage : qui, combien, le curseur ; jamais un mot d’un membre', async () => {
    authMock.mockResolvedValue(ADMIN);
    listMock.mockResolvedValue({
      items: [reponse(), reponse({ id: 'reponse-2' })],
      nextCursor: null,
    });
    await rendre({ cursor: CUID });
    expect(auditMock).toHaveBeenCalledTimes(1);
    expect(auditMock).toHaveBeenCalledWith({
      action: 'admin.formation.answers.listed',
      userId: 'admin-fictif',
      metadata: { count: 2, cursor: CUID },
    });
    const trace = JSON.stringify(auditMock.mock.calls);
    expect(trace).not.toContain('Réponse fictive');
    expect(trace).not.toContain('Question fictive');
    expect(trace).not.toContain('Membre Fictif');
  });
});
