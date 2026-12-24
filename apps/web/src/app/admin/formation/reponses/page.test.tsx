import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The owner's page that shows what members write in the formation (A9, product decision). The
 * page function is run for real and its markup read: who gets in, what is shown, and what the audit line never
 * carries. Fictive members only.
 */
const { authMock, listMock, auditMock, redirectMock, eliott } = vi.hoisted(() => ({
  /** The owner's answers: off, as they are served, until a test turns the setting on. */
  eliott: { allume: false, file: vi.fn(), dernieres: vi.fn(), echanges: vi.fn() },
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
vi.mock('@/lib/pedagogie/reponse-eliott-reglage', () => ({
  reponsesAllumees: () => eliott.allume,
}));
vi.mock('@/lib/pedagogie/reponse-eliott', () => ({
  REPONSE_MAX: 4000,
  fileDEliott: eliott.file,
  dernieresReponses: eliott.dernieres,
  echangesPourEliott: eliott.echanges,
}));
vi.mock('./actions', () => ({ repondreAction: vi.fn() }));
vi.mock('@/lib/admin/reflections-service', () => ({
  displayNameOf: (u: { firstName: string | null }) => u.firstName ?? '',
}));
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
  eliott.allume = false;
  eliott.file.mockResolvedValue({ demandes: [], suite: false });
  eliott.dernieres.mockResolvedValue([]);
  eliott.echanges.mockResolvedValue(new Map());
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

describe('répondre', () => {
  const demande = (id: string, texte: string) => ({
    le: new Date('2026-12-01T09:15:00.000Z'), // allow-absolute-date display-only
    reponse: {
      id,
      userId: 'membre-2',
      moment: 'carte',
      questionText: 'Question fictive',
      answerText: texte,
      createdAt: new Date('2026-11-30T09:15:00.000Z'), // allow-absolute-date display-only
      user: { firstName: 'Second', lastName: null, email: 'second@example.test' },
    },
  });
  beforeEach(() => {
    authMock.mockResolvedValue(ADMIN);
    listMock.mockResolvedValue({ items: [reponse()], nextCursor: null });
  });

  it('éteint : aucun champ, et la page dit que personne ne répond', async () => {
    const html = await rendre();
    expect(html).not.toContain('<form');
    expect(html).not.toContain('Répondre');
    expect(html).toContain('Lecture seule');
    expect(html).toContain('Personne ne leur répond ici pour l’instant.');
  });

  it('allumé : un champ sous chaque réponse, et aucune n’est dite en attente', async () => {
    eliott.allume = true;
    const html = await rendre();
    expect(html.match(/<form/g)).toHaveLength(1);
    expect(html).toContain('name="id" value="reponse-1"');
    expect(html).toMatch(/name="cle" value="[0-9a-f-]{36}"/);
    expect(html).not.toContain('Lecture seule');
    expect(html).not.toContain('Personne ne leur répond');
    expect(html).not.toContain('admin-formation-demandes');
    expect(html).not.toMatch(/attente|attend /);
  });

  it('ce qu’on lui demande passe avant tout, dans l’ordre reçu, avec sa date', async () => {
    eliott.allume = true;
    eliott.file.mockResolvedValue({
      demandes: [demande('d1', 'Ancienne demande'), demande('d2', 'Demande suivante')],
      suite: true,
    });
    const html = await rendre();
    const rangs = [
      'Ils te demandent une réponse',
      'Ancienne demande',
      'Demande suivante',
      'D’autres demandes attendent',
      'Toutes les réponses',
      'Réponse fictive du membre',
    ].map((t) => html.indexOf(t));
    expect(rangs.every((r) => r >= 0)).toBe(true);
    expect([...rangs].sort((a, b) => a - b)).toEqual(rangs);
    expect(html).toMatch(/Demandé<time[^>]*>01\/12\/2026/);
    // Two keys, never one key for two sends.
    const cles = [...html.matchAll(/name="cle" value="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(cles).size).toBe(3);
    expect(auditMock.mock.calls[0]![0].metadata).toEqual({ count: 1, demandes: 2 });
  });

  it('son mot, corrigé : le dernier est montré, l’ancien est gardé dessous, le champ repart du dernier', async () => {
    eliott.allume = true;
    const le = new Date('2026-12-02T09:15:00.000Z'); // allow-absolute-date display-only
    eliott.echanges.mockResolvedValue(
      new Map([
        [
          'reponse-1',
          {
            demandeLe: null,
            mots: [
              { id: 'm1', texte: 'Ancien mot', le },
              { id: 'm2', texte: 'Dernier mot', le },
            ],
          },
        ],
      ]),
    );
    const html = await rendre();
    expect(html.indexOf('Dernier mot')).toBeLessThan(html.indexOf('Avant correction'));
    expect(html.indexOf('Avant correction')).toBeLessThan(html.indexOf('Ancien mot'));
    expect(html).toMatch(/<textarea[^>]*>\n?Dernier mot<\/textarea>/);
    expect(eliott.echanges).toHaveBeenCalledWith(['reponse-1']);
  });

  it('ses dernières réponses restent sous la file, à corriger, même loin dans la liste', async () => {
    eliott.allume = true;
    eliott.file.mockResolvedValue({ demandes: [demande('d1', 'Demande')], suite: false });
    eliott.dernieres.mockResolvedValue([demande('vieille', 'Texte ancien').reponse]);
    const le = new Date('2026-12-02T09:15:00.000Z'); // allow-absolute-date display-only
    eliott.echanges.mockResolvedValue(
      new Map([['vieille', { demandeLe: le, mots: [{ id: 'm1', texte: 'Mon mot', le }] }]]),
    );
    const html = await rendre();
    const rangs = [
      'Ils te demandent une réponse',
      'Tes dernières réponses',
      'Texte ancien',
      'Mon mot',
      'Corriger<span class="sr-only"> à Second',
      'Toutes les réponses',
    ].map((t) => html.indexOf(t));
    expect(rangs.every((r) => r >= 0)).toBe(true);
    expect([...rangs].sort((a, b) => a - b)).toEqual(rangs);
    expect(html).toMatch(/<textarea[^>]*>\n?Mon mot<\/textarea>/);
    // Its exchange is read with those of the page, though it is not in it.
    expect(eliott.echanges).toHaveBeenCalledWith(['vieille', 'reponse-1']);
    expect(auditMock.mock.calls[0]![0].metadata).toEqual({ count: 1, demandes: 1, dernieres: 1 });
  });

  it('plus loin dans la liste, les demandes et ses dernières réponses ne se répètent pas', async () => {
    eliott.allume = true;
    await rendre({ cursor: CUID });
    expect(eliott.file).not.toHaveBeenCalled();
    expect(eliott.dernieres).not.toHaveBeenCalled();
  });
});
