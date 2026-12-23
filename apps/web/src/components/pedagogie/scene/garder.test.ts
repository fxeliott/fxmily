import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The queue of a browser, played with two tabs, a network that goes and a session that ends. Fictitious card and names.
 * Each tab is the module loaded again: the same storage, its own memory.
 */
let stockage: Map<string, string>;
let plein = false;
/** What the server answers next ; the last one stays. */
let reponses: (() => Promise<Response>)[] = [];
let envois: {
  nom: string;
  evenement: { eventKey: string; unitKey: string; payload: { valeurs: unknown } };
}[] = [];
let ecoutes: (() => void)[] = [];

const dit =
  (corps: unknown, status = 200) =>
  async () =>
    status === 200 ? Response.json(corps) : new Response(null, { status });
const OUI = dit({ ok: true });
const COUPE = async () => Promise.reject(new TypeError('Failed to fetch'));

beforeEach(() => {
  stockage = new Map();
  plein = false;
  reponses = [OUI];
  envois = [];
  ecoutes = [];
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-03T18:00:00Z'));
  vi.stubGlobal('window', {
    addEventListener: (_: string, f: () => void) => ecoutes.push(f),
    localStorage: {
      get length() {
        return stockage.size;
      },
      key: (i: number) => [...stockage.keys()][i] ?? null,
      getItem: (k: string) => stockage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (plein) throw new Error('QuotaExceededError');
        stockage.set(k, v);
      },
      removeItem: (k: string) => stockage.delete(k),
    },
  });
  vi.stubGlobal('fetch', (_: string, init: { body: string; keepalive: boolean }) => {
    expect(init.keepalive).toBe(true);
    envois.push(JSON.parse(init.body));
    return (reponses.length > 1 ? reponses.shift()! : reponses[0]!)();
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const onglet = async (nom = 'nom-a') => {
  vi.resetModules();
  const g = await import('./garder');
  g.reprendreGestes(nom);
  await calme();
  return g;
};
const calme = () => vi.advanceTimersByTimeAsync(1);
const PERTE = { carte: 'module-x.carte-y', moment: 'ta-perte', valeurs: { 'ta-perte': [1, 3] } };
const valeurs = () => envois.map((e) => e.evenement.payload.valeurs);
const cles = () => new Set(envois.map((e) => e.evenement.eventKey));

describe('ce qu une carte garde', () => {
  it('part tout de suite, sous la cle de la carte, puis quitte la file', async () => {
    const { garderMoment } = await onglet();
    garderMoment(PERTE);
    expect(stockage.size).toBe(1);
    await calme();
    expect(envois).toMatchObject([
      {
        nom: 'nom-a',
        evenement: {
          kind: 'exercice_joue',
          unitKey: 'module-x.carte.carte-y',
          payload: { exercice: 'scene', moment: 'ta-perte', valeurs: { 'ta-perte': [1, 3] } },
        },
      },
    ]);
    expect(stockage.size).toBe(0);
  });

  it('une phrase ne part jamais par ici ; un oui ou un non devient un nombre ; rien, rien', async () => {
    const { garderMoment } = await onglet();
    garderMoment({
      ...PERTE,
      valeurs: { a: 'Je cherche à comprendre', b: true, c: 'plan', d: '1,1040' },
    });
    garderMoment({ ...PERTE, moment: 'vide', valeurs: { phrase: 'Une phrase' } });
    await calme();
    expect(valeurs()).toEqual([{ b: 1, c: 'plan' }]);
  });

  it('repasser sans rien changer ne dit rien de plus ; changer d avis apres l envoi le dit', async () => {
    const { garderMoment } = await onglet();
    garderMoment(PERTE);
    await calme();
    garderMoment(PERTE);
    garderMoment({ ...PERTE, valeurs: { 'ta-perte': [0, 0] } });
    await calme();
    expect(valeurs()).toEqual([{ 'ta-perte': [1, 3] }, { 'ta-perte': [0, 0] }]);
    expect(cles().size).toBe(2);
  });

  it('sans nom de membre, rien n est garde ni envoye', async () => {
    vi.resetModules();
    const { garderMoment } = await import('./garder');
    garderMoment(PERTE);
    await calme();
    expect([envois.length, stockage.size]).toEqual([0, 0]);
  });
});

describe('le reseau coupe, puis revenu', () => {
  it('rien n est perdu : reparti au retour du reseau, sous la meme cle', async () => {
    reponses = [COUPE];
    const { garderMoment } = await onglet();
    garderMoment(PERTE);
    garderMoment({ ...PERTE, moment: 'risque', valeurs: { risque: 2 } });
    await calme();
    expect(stockage.size).toBe(2);
    reponses = [OUI];
    ecoutes.forEach((f) => f());
    await calme();
    expect(stockage.size).toBe(0);
    expect(cles().size).toBe(2);
  });

  it('change avant d etre parti, seul son dernier choix part : celui qu il abandonne n est jamais envoye', async () => {
    reponses = [COUPE];
    const { garderMoment } = await onglet();
    await calme();
    garderMoment(PERTE);
    await calme();
    envois = [];
    garderMoment({ ...PERTE, valeurs: { 'ta-perte': [0, 0] } });
    reponses = [OUI];
    await vi.advanceTimersByTimeAsync(60_000);
    expect(new Set(valeurs().map((v) => JSON.stringify(v)))).toEqual(
      new Set(['{"ta-perte":[0,0]}']),
    );
    expect(stockage.size).toBe(0);
  });

  it('change pendant l envoi : le second part apres le premier, jamais avant', async () => {
    let finir = () => {};
    reponses = [
      () => new Promise<Response>((ok) => (finir = () => ok(Response.json({ ok: true })))),
      OUI,
    ];
    const { garderMoment } = await onglet();
    garderMoment(PERTE);
    garderMoment({ ...PERTE, valeurs: { 'ta-perte': [0, 0] } });
    await calme();
    expect(envois).toHaveLength(1);
    finir();
    await calme();
    expect(valeurs()).toEqual([{ 'ta-perte': [1, 3] }, { 'ta-perte': [0, 0] }]);
    expect(stockage.size).toBe(0);
  });

  it('l onglet se ferme avant l envoi : la page suivante l envoie, une seule fois, sous la meme cle', async () => {
    reponses = [COUPE];
    (await onglet()).garderMoment(PERTE);
    await calme();
    reponses = [OUI];
    await onglet();
    await onglet();
    expect(envois).toHaveLength(2);
    expect(cles().size).toBe(1);
    expect(stockage.size).toBe(0);
  });

  it('le serveur en panne : on reessaie de moins en moins souvent, sans jamais boucler', async () => {
    reponses = [dit(null, 500)];
    (await onglet()).garderMoment(PERTE);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(envois.length).toBeGreaterThan(5);
    expect(envois.length).toBeLessThan(25);
    expect(stockage.size).toBe(1);
  });

  it('sans place dans le navigateur, la reponse part quand meme', async () => {
    plein = true;
    reponses = [COUPE, OUI];
    (await onglet()).garderMoment(PERTE);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(envois).toHaveLength(2);
    expect(cles().size).toBe(1);
  });
});

describe('deux onglets', () => {
  it('vident la meme file : la meme ligne deux fois, jamais deux lignes', async () => {
    reponses = [COUPE];
    const a = await onglet();
    a.garderMoment(PERTE);
    await calme();
    envois = [];
    reponses = [OUI];
    await Promise.all([onglet(), onglet()]);
    ecoutes.forEach((f) => f());
    await calme();
    expect(cles().size).toBe(1);
    expect(stockage.size).toBe(0);
  });

  it('l un change la reponse pendant que l autre envoie : la nouvelle garde sa place', async () => {
    let finir = () => {};
    reponses = [
      () => new Promise<Response>((ok) => (finir = () => ok(Response.json({ ok: true })))),
    ];
    const a = await onglet();
    a.garderMoment(PERTE);
    await calme();
    reponses = [COUPE];
    const b = await onglet();
    b.garderMoment({ ...PERTE, valeurs: { 'ta-perte': [0, 0] } });
    await calme();
    finir();
    await calme();
    expect([...stockage.values()][0]).toContain('[0,0]');
  });
});

describe('la session finie, ou un autre membre', () => {
  it('une session finie garde la reponse ; il se reconnecte, elle part', async () => {
    reponses = [dit(null, 401)];
    (await onglet()).garderMoment(PERTE);
    await calme();
    expect(stockage.size).toBe(1);
    reponses = [OUI];
    await onglet();
    expect(stockage.size).toBe(0);
  });

  it('la page d un autre membre n envoie jamais ce qui attend', async () => {
    reponses = [COUPE];
    (await onglet()).garderMoment(PERTE);
    await calme();
    envois = [];
    reponses = [OUI];
    await onglet('nom-b');
    expect(envois).toEqual([]);
    expect(stockage.size).toBe(1);
    await onglet('nom-a');
    expect(envois).toMatchObject([{ nom: 'nom-a' }]);
  });

  it.each([
    ['refusee par le serveur', dit({ ok: false, error: 'invalid_input' }), 0],
    ['illisible pour lui', dit(null, 400), 0],
    ['une base en panne', dit({ ok: false, error: 'unknown' }), 1],
    ['la formation en pause', dit(null, 404), 1],
  ])('%s', async (_nom, reponse, reste) => {
    reponses = [reponse];
    (await onglet()).garderMoment(PERTE);
    await calme();
    expect(stockage.size).toBe(reste);
  });

  it('ce qui attend depuis plus de trente jours, ou ne se lit plus, s en va sans partir', async () => {
    reponses = [COUPE];
    (await onglet()).garderMoment(PERTE);
    await calme();
    stockage.set('fx-geste:nom-a:abime', '{');
    stockage.set('autre-chose', 'reste');
    envois = [];
    vi.setSystemTime(new Date('2026-02-03T18:00:00Z'));
    reponses = [OUI];
    await onglet();
    expect(envois).toEqual([]);
    expect([...stockage.keys()]).toEqual(['autre-chose']);
  });
});

describe('ou en est une carte franchie par la main', () => {
  const CARTE = PERTE.carte;
  const reste = (faite: boolean, ...manque: string[]) =>
    dit({ ok: true, carte: { faite, manque } });

  it('en route, puis le mot du serveur, dit a qui l attend', async () => {
    reponses = [reste(false, 'fin', 'milieu'), reste(true)];
    const { garderMoment, ouEnEst, suivreLesCartes } = await onglet();
    const vus: string[] = [];
    const arret = suivreLesCartes(() => vus.push(ouEnEst(CARTE)));
    expect(ouEnEst(CARTE)).toBe('');
    garderMoment(PERTE);
    expect(ouEnEst(CARTE)).toBe('envoi');
    await calme();
    expect(ouEnEst(CARTE)).toBe('manque:fin,milieu');
    garderMoment({ ...PERTE, moment: 'fin', valeurs: { fin: 1 } });
    await calme();
    expect(vus).toEqual(['envoi', 'manque:fin,milieu', 'envoi', 'faite']);
    expect(ouEnEst('module-x.autre-carte')).toBe('');
    arret();
  });

  it('coupee : elle attend et le dit ; le reseau revenu, elle finit seule, une seule fois', async () => {
    reponses = [COUPE];
    const { garderMoment, ouEnEst } = await onglet();
    garderMoment(PERTE);
    await calme();
    expect(ouEnEst(CARTE)).toBe('attente');
    reponses = [reste(true)];
    envois = [];
    ecoutes.forEach((f) => f());
    await calme();
    expect(ouEnEst(CARTE)).toBe('faite');
    expect(envois).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(envois).toHaveLength(1);
  });

  it('faite le reste, meme quand une reponse plus ancienne arrive apres', async () => {
    reponses = [reste(true), reste(false, 'fin')];
    const { garderMoment, ouEnEst } = await onglet();
    garderMoment(PERTE);
    await calme();
    garderMoment({ ...PERTE, moment: 'fin', valeurs: { fin: 1 } });
    await calme();
    expect(ouEnEst(CARTE)).toBe('faite');
  });

  it('refusee : elle le dit ; redemandee par le serveur, la meme reponse repart', async () => {
    reponses = [dit({ ok: false, error: 'step_closed' })];
    const { garderMoment, ouEnEst } = await onglet();
    garderMoment(PERTE);
    await calme();
    expect(ouEnEst(CARTE)).toBe('refus');
    garderMoment(PERTE);
    await calme();
    expect(envois).toHaveLength(1);
    garderMoment({ ...PERTE, encore: true });
    await calme();
    expect(envois).toHaveLength(2);
  });
});
