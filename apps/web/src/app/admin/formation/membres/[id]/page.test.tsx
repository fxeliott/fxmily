import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The owner's page of one member before a call. The page function is run for real and its markup read: who gets in,
 * what is shown, what never is, and what the audit line never carries. Fictive member only.
 */
const { authMock, lireMock, auditMock, redirectMock, notFoundMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  lireMock: vi.fn(),
  auditMock: vi.fn(),
  redirectMock: vi.fn(),
  notFoundMock: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth: authMock }));
vi.mock('@/lib/admin/avant-appel-service', () => ({ lireAvantAppel: lireMock }));
vi.mock('@/lib/auth/audit', () => ({ logAudit: auditMock }));
vi.mock('next/navigation', () => ({ redirect: redirectMock, notFound: notFoundMock }));
// A moving background of the admin pages: nothing of this page.
vi.mock('@/components/dashboard/dashboard-ambient', () => ({ DashboardAmbient: () => null }));

import { GENRES } from '@/lib/pedagogie/avant-appel';

import AdminAvantAppelPage from './page';

const ADMIN = { user: { id: 'admin-fictif', role: 'admin', status: 'active' } };
const ID = 'cmfictifavantappel0000001';
const INSECABLE = String.fromCodePoint(0xa0);
/** The markup with its unbreakable spaces written as plain ones, and its apostrophes as typed. */
const simple = (html: string) => html.split(INSECABLE).join(' ').replaceAll('&#x27;', "'");

const preuve = (o: Record<string, unknown> = {}) => ({
  id: 'essai-fictif',
  changee: false,
  enonce: 'Question fictive ?',
  choix: 'Option fictive',
  reussie: false,
  certitude: 'certain',
  raison: null,
  le: '2026-01-19T09:15:00.000Z',
  video: null,
  ...o,
});
const point = (
  genre: string,
  o: { preuves?: unknown[]; lectures?: unknown[]; notionId?: string } = {},
) => ({
  notionId: o.notionId ?? `notion-${genre}`,
  carte: null,
  signaux: [{ genre, le: ['2026-01-19T09:15:00.000Z'], lectures: o.lectures ?? [] }],
  preuves: o.preuves ?? [preuve()],
});
const vue = (o: Record<string, unknown> = {}, points: unknown[] = []) => ({
  membre: { id: ID, nom: 'Membre Fictif' },
  commence: true,
  derniereActivite: '2026-01-19T09:15:00.000Z',
  suivi: false,
  arret: null,
  modules: [
    {
      id: 'independance-education',
      numero: 1,
      nom: 'Module fictif',
      etapes: [
        { type: 'video', faite: true },
        { type: 'carte', faite: false },
        { type: 'test-de-notion', faite: false },
      ],
      cartes: { lues: 3, total: 10 },
      points,
    },
  ],
  ...o,
});
const rendre = async (id = ID) =>
  simple(renderToStaticMarkup(await AdminAvantAppelPage({ params: Promise.resolve({ id }) })));

beforeEach(() => {
  vi.resetAllMocks();
  // Next's own signals never return.
  redirectMock.mockImplementation((adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  });
  notFoundMock.mockImplementation(() => {
    throw new Error('INTROUVABLE');
  });
  auditMock.mockResolvedValue(undefined);
  authMock.mockResolvedValue(ADMIN);
  lireMock.mockResolvedValue(vue());
});

describe('qui entre', () => {
  it.each([
    ['personne de connecté', null],
    ['un membre', { user: { id: 'membre-1', role: 'member', status: 'active' } }],
    ['une session sans rôle', { user: { id: 'membre-1', status: 'active' } }],
    [
      'un administrateur suspendu',
      { user: { id: 'admin-fictif', role: 'admin', status: 'suspended' } },
    ],
  ])('%s est renvoyé à la connexion, sans que rien soit lu ni tracé', async (_, session) => {
    authMock.mockResolvedValue(session);
    await expect(rendre()).rejects.toThrow('REDIRECTION /login');
    expect(lireMock).not.toHaveBeenCalled();
    expect(auditMock).not.toHaveBeenCalled();
  });

  it('un membre actif n’entre jamais, même sur sa propre page', async () => {
    authMock.mockResolvedValue({ user: { id: ID, role: 'member', status: 'active' } });
    await expect(rendre()).rejects.toThrow('REDIRECTION /login');
    expect(lireMock).not.toHaveBeenCalled();
  });

  it('une adresse forgée n’atteint jamais la base', async () => {
    await expect(rendre('../../etc/passwd')).rejects.toThrow('INTROUVABLE');
    expect(lireMock).not.toHaveBeenCalled();
  });

  it('un compte absent : introuvable, et rien n’est tracé', async () => {
    lireMock.mockResolvedValue(null);
    await expect(rendre()).rejects.toThrow('INTROUVABLE');
    expect(lireMock).toHaveBeenCalledWith(ID);
    expect(auditMock).not.toHaveBeenCalled();
  });
});

describe('où il en est', () => {
  it('son nom, sa dernière activité à l’heure de Paris, ses étapes et ses cartes', async () => {
    const html = await rendre();
    expect(html).toContain('Membre Fictif');
    expect(html).toContain(`href="/admin/members/${ID}"`);
    // 09:15 UTC is 10:15 in Paris, the owner's clock.
    expect(html).toMatch(/Dernière activité : <time[^>]*>19\/01\/2026[^<]*10:15/);
    expect(html).toContain('Module 1 · Module fictif');
    expect(html).toContain('Vidéo : faite · Cours écrit : 3 cartes sur 10 · Test : à faire');
    expect(html).toContain('Rien à reprendre sur ce module pour l’instant.');
    expect(html).not.toContain('Arrêt en route');
    expect(html).not.toContain('pas encore commencé');
  });

  it('pas commencé : la page le dit, sans date inventée', async () => {
    lireMock.mockResolvedValue(vue({ commence: false, derniereActivite: null }));
    const html = await rendre();
    expect(html).toContain('Il n’a pas encore commencé la formation.');
    expect(html).not.toContain('Dernière activité');
  });

  it('arrêt en route : l’étape et la carte où il s’est arrêté, et une question sans reproche', async () => {
    lireMock.mockResolvedValue(
      vue({ arret: { numero: 1, etape: 'carte', carte: 'Titre fictif' } }),
    );
    const html = await rendre();
    expect(html).toContain('Arrêt en route : Module 1 · Cours écrit · Titre fictif');
    expect(html).toContain('Qu’est-ce qui t’aiderait à reprendre ?');
    expect(html).not.toContain('Où t’es-tu arrêté');
    lireMock.mockResolvedValue(vue({ arret: { numero: 2, etape: null, carte: null } }));
    expect(await rendre()).toContain('Arrêt en route : Module 2 · Retour de séance');
  });

  it('sans son accord la page dit seulement cela ; avec, elle dit que sa lecture compte', async () => {
    const refuse = await rendre();
    expect(refuse).toContain('Il n’a pas accepté le suivi : rien sur sa lecture.');
    expect(refuse).not.toContain('Il a accepté le suivi');
    lireMock.mockResolvedValue(vue({ suivi: true }));
    const accepte = await rendre();
    expect(accepte).toContain('Il a accepté le suivi : sa lecture compte dans les points.');
    expect(accepte).not.toContain('pas accepté');
  });
});

describe('les points', () => {
  it('la preuve : la question, son choix tel quel, la certitude, la raison, la date et la minute', async () => {
    const video = { debutMs: 758_900, href: '/formation/video/fictive?v=1&a=758' };
    lireMock.mockResolvedValue(
      vue({}, [
        point('sur-et-faux', {
          preuves: [preuve({ choix: 'Option <b>deux</b>', raison: 'pas-repere', video })],
        }),
      ]),
    );
    const html = await rendre();
    expect(html).toContain('Question fictive ?');
    expect(html).toContain('Sa réponse : Option &lt;b&gt;deux&lt;/b&gt;');
    expect(html).toMatch(/Certain · Pas repéré · Faux · <time[^>]*>19\/01\/2026[^<]*10:15/);
    expect(html).toContain('href="/formation/video/fictive?v=1&amp;a=758"');
    expect(html).toContain('Vidéo, à 12:38');
  });

  it('ce qui manque est dit, jamais inventé', async () => {
    lireMock.mockResolvedValue(
      vue({}, [
        point('meme-idee', {
          preuves: [
            preuve({
              enonce: null,
              choix: null,
              certitude: null,
              video: { debutMs: 3_661_000, href: null },
            }),
          ],
        }),
      ]),
    );
    const html = await rendre();
    expect(html).toContain('Cette question n’est plus dans le cours.');
    expect(html).not.toContain('a changé');
    expect(html).toContain('Sa réponse : non gardée');
    expect(html).toContain('Certitude non donnée');
    expect(html).toContain('Vidéo, à 1:01:01');
    expect(html).toContain('Point du cours');
  });

  it('une question changée depuis sa réponse le dit, à la place de son énoncé', async () => {
    lireMock.mockResolvedValue(
      vue({}, [point('meme-idee', { preuves: [preuve({ enonce: null, changee: true })] })]),
    );
    const html = await rendre();
    expect(html).toContain('Cette question a changé depuis sa réponse.');
    expect(html).not.toContain('n’est plus dans le cours');
  });

  it('une réponse se lit une fois par point, sous tous ses signes', async () => {
    const deux = point('sur-et-faux');
    lireMock.mockResolvedValue(
      vue({}, [
        { ...deux, signaux: [...deux.signaux, { genre: 'meme-idee', le: [], lectures: [] }] },
      ]),
    );
    const html = await rendre();
    expect(html.split('Question fictive ?')).toHaveLength(2);
    expect(html.indexOf('Deux fois la même idée fausse')).toBeLessThan(
      html.indexOf('Ses réponses :'),
    );
    expect(html.indexOf('Ses réponses :')).toBeLessThan(html.indexOf('Question fictive ?'));
  });

  it('cinq points d’abord, les autres derrière un seul geste ; cinq juste, rien à ouvrir', async () => {
    const n = (combien: number) =>
      Array.from({ length: combien }, (_, i) =>
        point('retombe', {
          notionId: `notion-${i}`,
          preuves: [preuve({ enonce: `Question ${i} fictive` })],
        }),
      );
    lireMock.mockResolvedValue(vue({}, n(7)));
    const html = await rendre();
    const [montres, caches] = html.split('<details') as [string, string];
    expect(montres).toContain('Question 4 fictive');
    expect(montres).not.toContain('Question 5 fictive');
    expect(caches).toContain('Voir les autres points (2)');
    expect(caches).toContain('Question 6 fictive');
    lireMock.mockResolvedValue(vue({}, n(5)));
    expect(await rendre()).not.toContain('<details');
  });

  it('les points ratés une fois : comptés et repliés à part, jamais sous « Rien à reprendre »', async () => {
    const fois = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        point('une-fois', {
          notionId: `fois-${i}`,
          preuves: [preuve({ enonce: `Ratée ${i} fictive` })],
        }),
      );
    lireMock.mockResolvedValue(vue({}, fois(7)));
    const seuls = await rendre();
    expect(seuls).not.toContain('Rien à reprendre');
    expect(seuls).not.toContain('Voir les autres points');
    const [avant, volet, ...autres] = seuls.split('<details') as [string, string, ...string[]];
    expect(autres).toEqual([]);
    expect(avant).not.toContain('Ratée 0 fictive');
    expect(volet).toContain('>7 points ratés une fois, pas encore repris</summary>');
    expect(volet).toContain('Ratée 0 fictive');
    expect(volet).toContain('Ratée 6 fictive');
    expect(volet).toContain('Raconte-moi comment tu as choisi cette réponse.');

    lireMock.mockResolvedValue(vue({}, fois(1)));
    expect(await rendre()).toContain('>1 point raté une fois, pas encore repris</summary>');

    // Behind the signs, never among the five shown first.
    const signe = point('retombe', { preuves: [preuve({ enonce: 'Retombée fictive' })] });
    lireMock.mockResolvedValue(vue({}, [signe, ...fois(6)]));
    const deux = await rendre();
    expect(deux.split('<details')[0]).toContain('Retombée fictive');
    expect(deux).not.toContain('Voir les autres points');
    expect(deux).toContain('6 points ratés une fois');
  });

  it('le point porte la carte du cours, par son titre et son lien', async () => {
    const carte = { href: '/formation/fictif/carte', titre: 'Carte fictive' };
    lireMock.mockResolvedValue(vue({}, [{ ...point('retombe'), carte }]));
    expect(await rendre()).toMatch(/href="\/formation\/fictif\/carte"[^>]*>Carte fictive</);
  });

  it('chaque signe a son nom et sa question, et aucun n’en partage une autre', async () => {
    lireMock.mockResolvedValue(
      vue(
        {},
        GENRES.map((g) => point(g)),
      ),
    );
    const questions = [...(await rendre()).matchAll(/À lui demander : <\/span>([^<]+)</g)].map(
      (m) => m[1],
    );
    expect(questions).toHaveLength(GENRES.length);
    expect(new Set(questions).size).toBe(GENRES.length);
  });

  it('un fait de sa lecture, dit en clair et mené à sa carte ou à sa minute', async () => {
    const fait = (o: Record<string, unknown>) => ({ titre: null, href: null, ...o });
    const lectures = [
      fait({ type: 'tout-vu', video: true }),
      fait({ type: 'tout-vu', video: false }),
      fait({
        type: 'carte-survolee',
        carte: 'c',
        atteints: 2,
        total: 10,
        titre: 'Carte fictive',
        href: '/formation/fictif/carte',
      }),
      fait({ type: 'carte-survolee', carte: 'c', atteints: 1, total: 8 }),
      fait({ type: 'carte-vite', carte: 'c', atteints: 10, total: 10, visibleMs: 3_400 }),
      fait({ type: 'carte-vite', carte: 'c', atteints: 9, total: 10, visibleMs: 1_000 }),
      fait({ type: 'video-survolee', part: 0.409, sautsAvant: 4 }),
      fait({
        type: 'passage',
        videoId: '1',
        debutSec: 758,
        finSec: 800,
        fois: 3,
        href: '/v?a=758',
      }),
      fait({ type: 'remontees', carte: 'c', remontees: 4, visites: 2 }),
    ];
    lireMock.mockResolvedValue(vue({ suivi: true }, [point('revient', { lectures })]));
    const html = await rendre();
    expect(html).toContain('Cartes lues jusqu’au bout, vidéo vue en entier.');
    expect(html).toContain('>Cartes lues jusqu’au bout.<');
    expect(html).toMatch(
      /href="\/formation\/fictif\/carte"[^>]*>Carte fictive : 2 parties vues sur 10/,
    );
    expect(html).toContain('Carte : 1 partie vue sur 8.');
    expect(html).toContain('Carte : 10 parties en 3 s, jusqu’en bas.');
    expect(html).toContain('Carte : 9 parties sur 10 en 1 s.');
    expect(html).toContain('Vidéo : 40 % vue ici, 4 passages sautés.');
    expect(html).toMatch(/href="\/v\?a=758"[^>]*>Vidéo, de 12:38 à 13:20 : vu 3 fois\./);
    expect(html).toContain('Carte : remonté 4 fois, en l’ouvrant 2 fois.');
  });

  it('le même fait dit deux fois reste deux lignes', async () => {
    const meme = { type: 'passage', videoId: '1', debutSec: 10, finSec: 40, fois: 3 };
    const lectures = [meme, { ...meme, videoId: '2' }].map((f) => ({
      ...f,
      titre: null,
      href: null,
    }));
    lireMock.mockResolvedValue(vue({ suivi: true }, [point('revient', { lectures })]));
    expect((await rendre()).split('Vidéo, de 0:10 à 0:40')).toHaveLength(3);
  });

  it('jamais une couleur d’alerte, quel que soit le signe', async () => {
    lireMock.mockResolvedValue(
      vue(
        {},
        GENRES.map((g) => point(g)),
      ),
    );
    const html = await rendre();
    expect(html).not.toMatch(/--bad|--warn|data-tone="(?:bad|warn)"|red-/);
  });

  it('les espaces françaises tiennent leur mot : un deux-points ne passe jamais seul à la ligne', async () => {
    lireMock.mockResolvedValue(vue({}, [point('pas-compris')]));
    const html = renderToStaticMarkup(
      await AdminAvantAppelPage({ params: Promise.resolve({ id: ID }) }),
    );
    expect(html).toContain(`À lui demander${INSECABLE}:`);
    expect(html).toContain(`«${INSECABLE}Pas compris${INSECABLE}»`);
  });
});

describe('la trace', () => {
  it('une ligne par affichage : qui, quel membre ; jamais combien de points, une réponse ni un nom', async () => {
    lireMock.mockResolvedValue(vue({}, [point('retombe'), point('revient')]));
    await rendre();
    expect(auditMock).toHaveBeenCalledTimes(1);
    expect(auditMock).toHaveBeenCalledWith({
      action: 'admin.formation.member.viewed',
      userId: 'admin-fictif',
      metadata: { memberId: ID },
    });
    const trace = JSON.stringify(auditMock.mock.calls);
    for (const mot of ['fictive', 'Membre', 'retombe', 'revient']) expect(trace).not.toContain(mot);
  });
});

describe('le chemin jusqu’ici', () => {
  it('la fiche de chaque membre y mène, celui qui n’a rien écrit compris', () => {
    const fiche = readFileSync(
      fileURLToPath(new URL('../../../members/[id]/page.tsx', import.meta.url)),
      'utf8',
    );
    expect(fiche).toContain('href={`/admin/formation/membres/${memberId}`}');
  });
});
