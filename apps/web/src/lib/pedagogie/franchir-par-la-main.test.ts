import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { FaitsMembre } from './faits';
import { lireCarte } from './lecon/schema';
import { carteDEssai } from './scene.test-aide';

/**
 * A card crossed by the hand, against a base that really filters and keeps one row per member and key. Each test is a way to
 * have the card done without its gestures, or a gesture counted twice. Fictitious card, a gardener.
 */
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
type Ligne = {
  userId: string;
  eventKey: string;
  kind: string;
  unitKey: string;
  payload: Record<string, unknown>;
  contentHash: string | null;
  recordedAt: Date;
};
const h = vi.hoisted(() => ({
  lignes: [] as unknown[],
  textes: [] as Record<string, string>[],
  cartes: [] as unknown[],
  /** How many next reads or writes of the journal break, and what each read waits for. */
  casse: { ecrire: 0, lire: 0 },
  barriere: null as Promise<void> | null,
  gains: vi.fn(async () => 0),
  membre: 'membre-a',
  plafond: 0,
  soumis: ['video'] as string[],
  phrase: vi.fn(async (_: unknown): Promise<unknown> => null),
}));
const lignes = h.lignes as Ligne[];
vi.mock('@/lib/db', () => {
  const garde = (l: Ligne, w: Record<string, unknown>) =>
    l.userId === w['userId'] &&
    (w['kind'] === undefined || l.kind === w['kind']) &&
    (typeof w['unitKey'] !== 'string' || l.unitKey === w['unitKey']) &&
    (w['payload'] === undefined ||
      l.payload['exercice'] === (w['payload'] as { equals: string }).equals);
  const db = {
    learningEvent: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        if (h.casse.lire > 0 && h.casse.lire-- > 0) throw new Error('base coupee');
        const lues = lignes.filter((l) => garde(l, where));
        await h.barriere;
        return lues;
      },
      count: async () => h.plafond,
      createMany: async ({ data }: { data: Ligne[] }) => {
        if (h.casse.ecrire > 0 && h.casse.ecrire-- > 0) throw new Error('base coupee');
        for (const l of data)
          if (!lignes.some((x) => x.userId === l.userId && x.eventKey === l.eventKey))
            lignes.push({ ...l, recordedAt: new Date() });
      },
    },
    formationFreeAnswer: {
      create: async ({ data }: { data: Record<string, string> }) => void h.textes.push(data),
      findUnique: h.phrase,
    },
    $transaction: async (l: Promise<unknown>[]) => Promise.all(l),
  };
  return { db };
});
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: h.membre, admin: false }),
}));
vi.mock('@/lib/pedagogie/maitrises-ecriture', () => ({ rangerGains: h.gains }));
vi.mock('@/lib/pedagogie/limite-textes', () => ({ envoiTexteRefuse: () => false }));
vi.mock('@/lib/pedagogie/noter-deroule', () => ({ noterDeroules: vi.fn(async () => 'ecrit') }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));
vi.mock('@/lib/pedagogie/lecons', async (orig) => ({
  ...(await orig<typeof import('./lecons')>()),
  cartesServies: async () => h.cartes,
}));
vi.mock('@/lib/pedagogie/faits', async (orig) => ({
  ...(await orig<typeof import('./faits')>()),
  faitsDuMembre: async (userId: string): Promise<FaitsMembre> => ({
    actes: { 'independance-education': { soumis: new Set(h.soumis), videoValidee: true } } as never,
    comptesRendusDeposes: 0,
    entreeVue: true,
    sousUnites: new Set(
      lignes
        .filter((l) => l.userId === userId && l.kind === 'unite_completee')
        .map((l) => l.unitKey),
    ),
  }),
}));

const { jouerExerciceAction, deposerProductionAction } =
  await import('@/app/(pedagogie)/formation/actions');
const { empreinteEnonce, nomDesBrouillons } = await import('./empreinte');
const { FICHES } = await import('./fiches');
const { LIGNES_PAR_JOUR } = await import('./unite-ouverte');
const { comptesDuMembre, phraseAjoutee, PHRASE_DU_COMPTE } = await import('./fiches-serveur');

const M = 'independance-education';
const CARTE = `${M}.carte.jardin`;
const mots = (c: string) => Object.values(FICHES.trade.champs[c]!.options!).join(' | ');
const m = (id: string, ...l: string[]) => `::: moment id=${id}\n${l.join('\n')}\n:::`;
const QUESTION = 'Quelle règle fictive gardes-tu ?';
const TEXTE = [
  '::: scene acteur=essai\nUn jardin.\n@gardes {"graines": [0, 9], "lieu": null}\n@donnees {"fiches":{"recolte":{"fiche":"trade","sujet":"perdant","champs":["plan","qui"]}}}\n:::',
  m('debut', '# Le jardin'),
  m('semer', '# Sème.', '@scene Touche la terre.', '@laisse graines'),
  m(
    'regle',
    '# Quelle règle ?',
    '@option Être meilleur | **Vague.**',
    '@juste Je sème tôt | **Oui.**',
  ),
  m(
    'sol',
    '@pas dur',
    '# Dur ?',
    '@touche Oui',
    '@touche Non',
    '@pas eau [dur 1]',
    '# Assez d eau ?',
    '@touche Oui',
    '@touche Non',
  ),
  m(
    'recolte',
    '# Ta récolte',
    `@champ Mon plan était écrit | ${mots('plan')}`,
    `@champ Qui a décidé | ${mots('qui')}`,
  ),
  `::: question-libre id=ta-regle\n${QUESTION}\n:::`,
  '::: corrige id=ta-regle\nUne réponse.\n- Un.\n- Deux.\n- Trois.\n:::',
  m('fin', '# À toi.'),
].join('\n\n');
const carte = (nom: string, texte: string, hash = 'empreinte-1') => ({
  lecon: { module: M, carte: nom, noeuds: lireCarte(carteDEssai(texte)), omissibles: [] },
  hash,
});
const TOUS: Record<string, unknown> = {
  semer: { graines: 4 },
  regle: { regle: 1 },
  sol: { dur: 1 },
  recolte: { recolte: [1, 3] },
};
let n = 0;
const cle = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const envoi = (
  moment: string,
  valeurs: unknown = TOUS[moment],
  eventKey = cle(),
  unitKey = CARTE,
) =>
  jouerExerciceAction({
    nom: nomDesBrouillons(h.membre),
    evenement: {
      kind: 'exercice_joue',
      eventKey,
      occurredAt: '2026-01-03T18:00:00Z',
      unitKey,
      payload: { exercice: 'scene', moment, valeurs, version: 1 },
    },
  });
const finies = (u = 'membre-a') =>
  lignes.filter((l) => l.kind === 'unite_completee' && l.userId === u).map((l) => l.unitKey);
const gestes = () => lignes.filter((l) => l.kind === 'exercice_joue');
const phrase = () =>
  deposerProductionAction({
    questionKey: `${M}.ta-regle`,
    enonceVu: empreinteEnonce(QUESTION),
    eventKey: cle(),
    occurredAt: '2026-01-03T18:00:00Z',
    reponse: 'Je sème après la pluie.',
  });

beforeEach(() => {
  lignes.length = 0;
  h.textes.length = 0;
  h.cartes.length = 0;
  h.cartes.push(carte('jardin', TEXTE));
  Object.assign(h, { barriere: null, membre: 'membre-a', plafond: 0, soumis: ['video'] });
  Object.assign(h.casse, { ecrire: 0, lire: 0 });
  h.gains.mockClear();
});

describe('franchie par la main', () => {
  it('au dernier geste demande, et pas avant ; la reponse dit ce qui manque', async () => {
    expect(await envoi('semer')).toEqual({
      ok: true,
      carte: { faite: false, manque: ['regle', 'sol', 'recolte'] },
    });
    expect(await envoi('regle')).toMatchObject({ carte: { manque: ['sol', 'recolte'] } });
    expect(await envoi('sol')).toMatchObject({ carte: { manque: ['recolte'] } });
    expect(finies()).toEqual([]);
    expect(await envoi('recolte')).toEqual({ ok: true, carte: { faite: true, manque: [] } });
    // The only card of its module: its step is done with it.
    expect(finies()).toEqual([CARTE, `${M}.carte`]);
    expect(h.gains).toHaveBeenCalledTimes(1);
  });

  it('dans n importe quel ordre, comme le reseau les rend', async () => {
    for (const x of ['recolte', 'sol', 'semer']) await envoi(x);
    expect(finies()).toEqual([]);
    await envoi('regle');
    expect(finies()).toHaveLength(2);
  });

  it('une question qui ne se pose qu a certaines reponses est attendue quand elle se pose', async () => {
    for (const x of ['semer', 'regle', 'recolte']) await envoi(x);
    expect(await envoi('sol', { dur: 0 })).toMatchObject({ carte: { manque: ['sol'] } });
    expect(await envoi('sol', { dur: 0, eau: 1 })).toMatchObject({ carte: { faite: true } });
  });

  it.each([
    ['une reponse fausse', { regle: 0 }, 'regle'],
    ['un moment sans rien', {}, null],
    ['un nom invente', { fini: 1 }, null],
    ['le mot du navigateur', { faite: 1, regle: 1 }, null],
  ])('%s ne la franchit pas', async (_, valeurs, manque) => {
    for (const x of ['semer', 'sol', 'recolte']) await envoi(x);
    const r = await envoi('regle', valeurs);
    if (manque) expect(r).toMatchObject({ carte: { faite: false, manque: [manque] } });
    expect(finies()).toEqual([]);
  });

  it('une fiche a moitie, un nombre hors de ses bornes, un prix que rien ne garde : refuses ou sans effet', async () => {
    for (const x of ['regle', 'sol']) await envoi(x);
    expect(await envoi('recolte', { recolte: [1] })).toEqual({ ok: false, error: 'invalid_input' });
    expect(await envoi('semer', { graines: 99 })).toEqual({ ok: false, error: 'invalid_input' });
    expect(await envoi('semer', { lieu: 12 })).toMatchObject({
      carte: { manque: ['semer', 'recolte'] },
    });
    expect(gestes()).toHaveLength(2);
  });
});

describe('une carte faite de gestes sur la scene, comme la quatrieme du module 1', () => {
  /** Its four gestures under the names its actor keeps (`foule`, scene-juges/foule.ts), one of them at the last moment. */
  const QUATRE = [
    '::: scene acteur=essai\nUn jardin.\n@gardes {"place": [1, 1], "achete": [1, 1], "tient": [1, 1], "heures": [1, 1]}\n:::',
    m('ouverture', '# Le jardin'),
    m('placement', '# Une fois.', '@scene Touche.', '@laisse place'),
    m('bouton', '# Un bouton ?', '@scene Appuie.', '@laisse achete'),
    m('foule', '# Avant, et pendant.', '@scene Tiens.', '@laisse tient'),
    m(
      'tri',
      '# Où ?',
      '@case Ici',
      '@case Là',
      '@item 1 La pelle | Oui.',
      '@item 2 Le seau | Oui.',
    ),
    `::: question-libre id=ta-regle\n${QUESTION}\n:::`,
    m('soir', '# Le soir'),
    m('heure', '# Une heure.', '@scene Pose un jour.', '@laisse heures'),
  ].join('\n\n');
  const GESTES: Record<string, unknown> = {
    placement: { place: 1 },
    bouton: { achete: 1 },
    foule: { tient: 1 },
    tri: { tri: [0, 1] },
    heure: { heures: 1 },
  };
  beforeEach(() => void (h.cartes[0] = carte('jardin', QUATRE)));

  it.each(Object.keys(GESTES))(
    'sans %s, elle n est pas faite, et le serveur le nomme',
    async (la) => {
      for (const x of Object.keys(GESTES)) if (x !== la) await envoi(x, GESTES[x]);
      expect(finies()).toEqual([]);
      expect(
        await envoi(la === 'tri' ? 'bouton' : 'tri', GESTES[la === 'tri' ? 'bouton' : 'tri']),
      ).toEqual({
        ok: true,
        carte: { faite: false, manque: [la] },
      });
      // A gesture said done by a value its actor never keeps is refused, and closes nothing.
      if (la !== 'tri')
        expect(await envoi(la, { [Object.keys(GESTES[la] as object)[0]!]: 0 })).toEqual({
          ok: false,
          error: 'invalid_input',
        });
      expect(await envoi(la, GESTES[la])).toMatchObject({ carte: { faite: true } });
      expect(finies()).toEqual([CARTE, `${M}.carte`]);
    },
  );
});

describe('deux fois, deux onglets, un reseau coupe', () => {
  it('le meme envoi rejoue, ou la meme reponse d un autre onglet, ne s ecrit qu une fois', async () => {
    const k = cle();
    await envoi('semer', TOUS['semer'], k);
    await envoi('semer', TOUS['semer'], k);
    await envoi('semer');
    expect(gestes()).toHaveLength(1);
    // Changed, then changed back: three answers, in their order.
    await envoi('semer', { graines: 5 });
    await envoi('semer', { graines: 4 });
    expect(gestes().map((l) => (l.payload['valeurs'] as { graines: number }).graines)).toEqual([
      4, 5, 4,
    ]);
  });

  it('deux onglets au meme instant : une seule reponse pour qui la lit, une seule carte faite', async () => {
    for (const x of ['semer', 'regle', 'sol']) await envoi(x);
    let ouvrir = () => undefined as void;
    h.barriere = new Promise((f) => (ouvrir = f));
    const deux = Promise.all([envoi('recolte'), envoi('recolte')]);
    await new Promise((f) => setTimeout(f, 5));
    ouvrir();
    h.barriere = null;
    expect(await deux).toEqual([
      { ok: true, carte: { faite: true, manque: [] } },
      { ok: true, carte: { faite: true, manque: [] } },
    ]);
    // Both may have written it: the sheet is still told once.
    expect(gestes().length).toBeGreaterThan(4);
    vi.stubEnv('PEDAGOGIE_FICHES_COMPTE', 'oui');
    const comptes = await comptesDuMembre('membre-a', [{ text: PHRASE_DU_COMPTE }] as never);
    vi.unstubAllEnvs();
    expect(JSON.stringify(comptes)).not.toContain('sur 2');
    expect(finies()).toEqual([CARTE, `${M}.carte`]);
  });

  it('la base casse apres le geste : « unknown », et le meme envoi finit la carte sans redire le geste', async () => {
    for (const x of ['semer', 'regle', 'sol']) await envoi(x);
    const k = cle();
    // The gesture is written ; the row that closes the card is not.
    const vrai = lignes.push.bind(lignes);
    vi.spyOn(lignes, 'push').mockImplementationOnce((l) => {
      h.casse.ecrire = 1;
      return vrai(l);
    });
    expect(await envoi('recolte', TOUS['recolte'], k)).toEqual({ ok: false, error: 'unknown' });
    expect(finies()).toEqual([]);
    expect(await envoi('recolte', TOUS['recolte'], k)).toMatchObject({ carte: { faite: true } });
    expect(gestes()).toHaveLength(4);
  });

  it('rejouee apres coup, elle ne se franchit pas deux fois', async () => {
    for (const x of Object.keys(TOUS)) await envoi(x);
    expect(await envoi('semer', { graines: 1 })).toMatchObject({ carte: { faite: true } });
    expect(finies()).toHaveLength(2);
    expect(h.gains).toHaveBeenCalledTimes(1);
  });

  it('le plafond du jour ne perd jamais la premiere reponse d un moment', async () => {
    h.plafond = LIGNES_PAR_JOUR;
    for (const x of Object.keys(TOUS)) await envoi(x);
    expect(finies()).toHaveLength(2);
    // Past it, one more change of an answer already kept is dropped, as before.
    await envoi('semer', { graines: 1 });
    expect(gestes()).toHaveLength(4);
  });
});

describe('jamais pour un autre, ni hors de son tour', () => {
  it('les gestes d un membre ne franchissent rien pour un autre', async () => {
    for (const x of ['semer', 'regle', 'sol']) await envoi(x);
    h.membre = 'membre-b';
    expect(await envoi('recolte')).toMatchObject({ carte: { manque: ['semer', 'regle', 'sol'] } });
    expect([finies(), finies('membre-b')]).toEqual([[], []]);
  });

  it('la carte recrite depuis : ses rangs d avant ne comptent plus, sa fiche si', async () => {
    for (const x of ['semer', 'regle', 'recolte']) await envoi(x);
    h.cartes[0] = carte('jardin', TEXTE, 'empreinte-2');
    expect(await envoi('sol')).toMatchObject({ carte: { manque: ['semer', 'regle'] } });
  });

  it('la carte d avant n est pas faite : rien ne s ecrit', async () => {
    h.cartes.unshift(carte('terre', TEXTE.replace('id=ta-regle', 'id=autre')));
    for (const x of Object.keys(TOUS))
      expect(await envoi(x)).toEqual({ ok: false, error: 'step_closed' });
    expect(lignes).toEqual([]);
  });

  it('l etape des cartes fermee : les gestes sont gardes, la carte n est pas faite', async () => {
    h.soumis = [];
    for (const x of Object.keys(TOUS)) await envoi(x);
    expect(finies()).toEqual([]);
  });
});

describe('sa phrase, a cote', () => {
  it('ne franchit pas la carte a la place des gestes ; ajoutee avant ou apres, elle est gardee', async () => {
    expect(await phrase()).toEqual({ ok: true });
    expect([h.textes.length, finies()]).toEqual([1, []]);
    for (const x of Object.keys(TOUS)) await envoi(x);
    expect(finies()).toHaveLength(2);
    await phrase();
    expect([h.textes.length, finies().length]).toEqual([2, 2]);
  });

  it('se relit telle qu il l a ecrite ; effacee ou illisible, il n y en a pas', async () => {
    h.phrase.mockResolvedValueOnce({ answerText: 'Je sème après la pluie.' });
    expect(await phraseAjoutee('membre-a', `${M}.ta-regle`)).toBe('Je sème après la pluie.');
    expect(h.phrase).toHaveBeenLastCalledWith({
      where: {
        userId_questionKey_moment: {
          userId: 'membre-a',
          questionKey: `${M}.ta-regle`,
          moment: 'carte',
        },
      },
      select: { answerText: true },
    });
    expect(await phraseAjoutee('membre-a', `${M}.ta-regle`)).toBeNull();
    h.phrase.mockRejectedValueOnce(new Error('base coupee'));
    expect(await phraseAjoutee('membre-a', `${M}.ta-regle`)).toBeNull();
  });

  it('une carte deja franchie par un texte le reste, ses gestes n y changent rien', async () => {
    lignes.push({
      userId: 'membre-a',
      eventKey: cle(),
      kind: 'unite_completee',
      unitKey: CARTE,
      payload: {},
      contentHash: 'avant',
      recordedAt: new Date(),
    });
    expect(await envoi('semer')).toEqual({ ok: true, carte: { faite: true, manque: [] } });
    expect(finies()).toEqual([CARTE]);
  });

  it('une carte franchie par le texte l est toujours par lui', async () => {
    const ecrite = TEXTE.replace(
      `::: question-libre`,
      `${m('ecrit', '# Écris-la.')}\n\n::: question-libre`,
    );
    h.cartes[0] = carte('jardin', ecrite);
    for (const x of Object.keys(TOUS)) expect(await envoi(x)).toEqual({ ok: true });
    expect(finies()).toEqual([]);
    await phrase();
    expect(finies()).toEqual([CARTE, `${M}.carte`]);
  });
});
