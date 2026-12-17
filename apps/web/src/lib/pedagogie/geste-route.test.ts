import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The door of the gestures, POST /formation/geste: it reads the access rule
 * first, opens to the same origin only, reads one small event, and hands it as it is to the one function that judges
 * and writes (`jouerExerciceAction`, whose own suite holds the contract and every guard). Fictive hosts and a fictive
 * event. It lives outside the route folder, as media-route.test.ts: the suite path of a mutation must stay free of
 * shell metacharacters, and `(pedagogie)` is not (scripts/pedagogie/muter.mjs refuses it).
 */
const { jouerMock, accesMock } = vi.hoisted(() => ({
  jouerMock: vi.fn<(entree: unknown) => Promise<unknown>>(),
  accesMock: vi.fn<() => Promise<{ statut: string; userId?: string }>>(),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ jouerExerciceAction: jouerMock }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ lireAccesFormation: accesMock }));
// The one writer of the traces, and the report of its failures (scope and error only).
const { noterMock, rapporterMock } = vi.hoisted(() => ({
  noterMock: vi.fn<(userId: string, trace: unknown) => Promise<string>>(),
  rapporterMock: vi.fn<(scope: string, err: unknown) => void>(),
}));
vi.mock('@/lib/pedagogie/noter-trace', () => ({ noterTrace: noterMock }));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: rapporterMock }));

const { POST } = await import('@/app/(pedagogie)/formation/geste/route');
const { ADRESSE_GESTE } = await import('./vue-parcours');

const HOTE = 'app.exemple.test';
const CORPS = { evenement: { kind: 'exercice_joue', payload: { exercice: 'vingt-avenirs' } } };
const requete = (
  entetes: Record<string, string> = { origin: `https://${HOTE}`, host: HOTE },
  corps: string = JSON.stringify(CORPS),
) =>
  new Request(`http://interne.test/formation/geste`, {
    method: 'POST',
    headers: entetes,
    body: corps,
  });

beforeEach(() => {
  jouerMock.mockReset();
  jouerMock.mockResolvedValue({ ok: true });
  accesMock.mockReset();
  accesMock.mockResolvedValue({ statut: 'permis', userId: 'usr_fictif_1000000001' });
});

describe('la porte des gestes d exercice', () => {
  it.each([
    ['sans session d un membre actif', 'sans-session', 401],
    ['formation fermee pour lui', 'ferme', 404],
  ] as const)(
    '%s : %s, refusee avant tout le reste, rien n est remis a l action',
    async (_nom, statut, code) => {
      accesMock.mockResolvedValue({ statut });
      const r = await POST(requete());
      expect(r.status).toBe(code);
      expect(r.headers.get('cache-control')).toBe('private, no-store');
      expect(await r.text()).toBe('');
      expect(jouerMock).not.toHaveBeenCalled();
    },
  );

  it('son adresse est celle que l ecran appelle', () => {
    // One constant (`ADRESSE_GESTE`, vue-parcours.ts): the screen posts to it (judged in carte-ecran-dom.test.tsx) and
    // the file of the route is found from it here, so a route moved without it turns this test red, and the constant
    // changed without the route too. A route group, `(pedagogie)`, is no part of it.
    expect(ADRESSE_GESTE).toMatch(/^\/formation\/[a-z]+$/u);
    const fichier = new URL(`../../app/(pedagogie)${ADRESSE_GESTE}/route.ts`, import.meta.url);
    expect(existsSync(fileURLToPath(fichier))).toBe(true);
  });

  it('meme origine : l evenement est remis tel quel, et la reponse de l action revient, jamais gardee en cache', async () => {
    jouerMock.mockResolvedValue({ ok: false, error: 'step_closed' });
    const r = await POST(requete());
    expect(jouerMock).toHaveBeenCalledTimes(1);
    expect(jouerMock).toHaveBeenCalledWith(CORPS);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(await r.json()).toEqual({ ok: false, error: 'step_closed' });
  });

  it('derriere le proxy, l hote demande est celui qu il transmet', async () => {
    const r = await POST(
      requete({ origin: `https://${HOTE}`, host: '127.0.0.1:3000', 'x-forwarded-host': HOTE }),
    );
    expect(r.status).toBe(200);
    expect(jouerMock).toHaveBeenCalledTimes(1);
    // A chain of proxies forwards a list: its first host is the one the browser asked (as Next reads it).
    const chaine = await POST(
      requete({
        origin: `https://${HOTE}`,
        host: '127.0.0.1:3000',
        'x-forwarded-host': `${HOTE}, interne.exemple.test`,
      }),
    );
    expect(chaine.status).toBe(200);
    expect(jouerMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      'dont le premier hote d une chaine de proxys n est pas le sien',
      {
        origin: `https://${HOTE}`,
        host: HOTE,
        'x-forwarded-host': `ailleurs.exemple.test, ${HOTE}`,
      },
    ],
    ['sans origine', { host: HOTE }],
    ['d un autre site', { origin: 'https://ailleurs.exemple.test', host: HOTE }],
    ['d un autre port', { origin: `https://${HOTE}:8443`, host: HOTE }],
    ['d une origine illisible', { origin: 'null', host: HOTE }],
    [
      'dont l hote transmis par le proxy n est pas le sien',
      {
        origin: `https://${HOTE}`,
        host: HOTE,
        'x-forwarded-host': 'ailleurs.exemple.test',
      },
    ],
  ] as const)(
    'une requete %s est refusee (403), rien n est remis a l action',
    async (_nom, entetes) => {
      const r = await POST(requete(entetes));
      expect(r.status).toBe(403);
      expect(r.headers.get('cache-control')).toBe('private, no-store');
      expect(await r.text()).toBe('');
      expect(jouerMock).not.toHaveBeenCalled();
    },
  );

  it('un corps plus long qu un evenement est refuse (413) avant d etre lu comme un evenement', async () => {
    const long = JSON.stringify({ evenement: { remplissage: 'x'.repeat(2048) } });
    const r = await POST(requete(undefined, long));
    expect(r.status).toBe(413);
    expect(jouerMock).not.toHaveBeenCalled();
    // Just under the bound, it is read.
    const court = JSON.stringify({ evenement: { remplissage: 'x'.repeat(1000) } });
    expect((await POST(requete(undefined, court))).status).toBe(200);
    expect(jouerMock).toHaveBeenCalledTimes(1);
  });

  // The body was read whole before its bound.
  it('une longueur annoncee au-dessus de la borne est refusee (413) sans que le corps soit lu', async () => {
    const lire = vi.fn<() => Promise<string>>();
    const annonce = (longueur: string) =>
      ({
        headers: new Headers({ origin: `https://${HOTE}`, host: HOTE, 'content-length': longueur }),
        text: lire,
      }) as unknown as Request;
    const r = await POST(annonce('2049'));
    expect(r.status).toBe(413);
    expect(lire).not.toHaveBeenCalled();
    expect(jouerMock).not.toHaveBeenCalled();
    // At the bound, the body is read.
    lire.mockResolvedValue(JSON.stringify(CORPS));
    expect((await POST(annonce('2048'))).status).toBe(200);
    expect(lire).toHaveBeenCalledTimes(1);
  });

  it('un corps qui n est pas du JSON est refuse (400), rien n est remis a l action', async () => {
    const r = await POST(requete(undefined, '{evenement'));
    expect(r.status).toBe(400);
    expect(jouerMock).not.toHaveBeenCalled();
  });
});

/**
 * The traces of reading take the same door. A body `{ trace }` goes to its one writer with the member of the
 * access decision ; any other body goes, as it is, to the gestures (a page loaded before the update loses nothing).
 * A fictive trace: the writer is a fake here, its own suite judges the contract (noter-trace.test.ts).
 */
describe('les traces de lecture passent par la meme porte', () => {
  const TRACE = { traceKey: '00000000-0000-4000-8000-000000000001', kind: 'carte' };
  const corpsTrace = (trace: unknown = TRACE) => JSON.stringify({ trace });

  beforeEach(() => {
    noterMock.mockReset();
    noterMock.mockResolvedValue('ecrite');
    rapporterMock.mockReset();
  });

  it('un corps d exercice nu, tel qu aujourd hui, va a jouerExerciceAction et jamais a noterTrace', async () => {
    const r = await POST(requete());
    expect(r.status).toBe(200);
    expect(jouerMock).toHaveBeenCalledWith(CORPS);
    expect(noterMock).not.toHaveBeenCalled();
  });

  it('un corps qui porte trace va a noterTrace avec le membre de l acces, jamais a jouerExerciceAction', async () => {
    const r = await POST(requete(undefined, corpsTrace()));
    expect(noterMock).toHaveBeenCalledTimes(1);
    expect(noterMock).toHaveBeenCalledWith('usr_fictif_1000000001', TRACE);
    expect(jouerMock).not.toHaveBeenCalled();
    expect(r.status).toBe(204);
  });

  it.each([
    ['ecrite', 204],
    ['deja-ecrite', 204],
    ['suivi-refuse', 204],
    ['plafond', 204],
    ['invalide', 400],
    ['unite-fermee', 404],
  ] as const)(
    'le mot %s de l ecrivain repond %i, sans corps, jamais garde en cache',
    async (mot, code) => {
      noterMock.mockResolvedValue(mot);
      const r = await POST(requete(undefined, corpsTrace()));
      expect(r.status).toBe(code);
      expect(r.headers.get('cache-control')).toBe('private, no-store');
      expect(await r.text()).toBe('');
    },
  );

  it('une trace avec autre chose a cote est refusee (400), rien n est remis', async () => {
    const r = await POST(requete(undefined, JSON.stringify({ trace: TRACE, evenement: {} })));
    expect(r.status).toBe(400);
    expect(noterMock).not.toHaveBeenCalled();
    expect(jouerMock).not.toHaveBeenCalled();
  });

  it('les gardes de la porte passent avant l ecrivain : 401, 404, 403, 413', async () => {
    accesMock.mockResolvedValue({ statut: 'sans-session' });
    expect((await POST(requete(undefined, corpsTrace()))).status).toBe(401);
    accesMock.mockResolvedValue({ statut: 'ferme' });
    expect((await POST(requete(undefined, corpsTrace()))).status).toBe(404);
    accesMock.mockResolvedValue({ statut: 'permis', userId: 'usr_fictif_1000000001' });
    const ailleurs = { origin: 'https://ailleurs.exemple.test', host: HOTE };
    expect((await POST(requete(ailleurs, corpsTrace()))).status).toBe(403);
    const long = corpsTrace({ remplissage: 'x'.repeat(2048) });
    expect((await POST(requete(undefined, long))).status).toBe(413);
    expect(noterMock).not.toHaveBeenCalled();
  });

  it('une trace video de 40 plages a quatre chiffres tient sous la borne du corps', async () => {
    const video = {
      traceKey: '00000000-0000-4000-8000-000000000002',
      occurredAt: '2026-09-27T08:00:00.000+02:00',
      visite: '00000000-0000-4000-8000-000000000003',
      kind: 'video',
      unitKey: 'independance-education.video.1',
      mesure: {
        plages: Array.from({ length: 40 }, () => [9999, 9999]),
        positionSec: 9999,
        dureeSec: 9999,
        lectureMs: 2_592_000_000,
        pauses: 9999,
        sautsAvant: 9999,
        sautsArriere: 9999,
        fin: false,
        pageVisible: true,
      },
    };
    expect(corpsTrace(video).length).toBeLessThanOrEqual(2048);
    expect((await POST(requete(undefined, corpsTrace(video)))).status).toBe(204);
    expect(noterMock).toHaveBeenCalledWith('usr_fictif_1000000001', video);
  });

  it('une panne de la base chez l ecrivain repond 500, privee, signalee sans le membre', async () => {
    const panne = new Error('base fictive');
    noterMock.mockRejectedValue(panne);
    const r = await POST(requete(undefined, corpsTrace()));
    expect(r.status).toBe(500);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(rapporterMock).toHaveBeenCalledWith('formation.traces', panne);
    expect(JSON.stringify(rapporterMock.mock.calls)).not.toContain('usr_fictif_1000000001');
  });
});
