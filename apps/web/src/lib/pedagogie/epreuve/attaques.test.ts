import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ItemBanque } from '../banques';
import type { FaitsMembre } from '../faits';
import type { Matin } from './contenu.ts';
import { CARTE, epreuveInventee } from './epreuve.test-aide';
import type { Acte } from './regles';

/**
 * The exam against a base that really filters, keeps one row per member and key, and undoes a transaction that breaks. Each
 * test is a way to have a second chance, a candle in advance or a verdict before the end. Everything is invented.
 */
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
type Ligne = { userId: string; eventKey: string; kind: string; unitKey: string | null; payload: Record<string, unknown>; recordedAt: Date; id: string }; // prettier-ignore
type Tentative = { userId: string; attemptKey: string; itemId: string; notionId: string; seriesId: string; ordre: number; reussie: boolean; binaire: boolean; certitude: string | null; answeredAt: Date; choix: unknown; piege?: string }; // prettier-ignore
const h = vi.hoisted(() => ({
  lignes: [] as unknown[],
  tentatives: [] as unknown[],
  gains: [] as unknown[],
  contenus: {} as Record<string, unknown>,
  cartes: [] as unknown[],
  membre: 'membre-a',
  casse: 0,
  ferme: false,
  /** His steps read in his own journal, and not said by the test. */
  journal: false,
  barriere: null as Promise<void> | null,
}));
const lignes = h.lignes as Ligne[];
const tentatives = h.tentatives as Tentative[];
vi.mock('@/lib/db', () => {
  type W = Record<string, unknown>;
  const la = (x: W, w: W): boolean =>
    Object.entries(w).every(([k, v]) => {
      if (k === 'NOT') return !la(x, v as W);
      if (v === null || typeof v !== 'object') return x[k] === v;
      const o = v as { startsWith?: string; in?: unknown[]; contains?: string; not?: unknown };
      if (o.not !== undefined) return x[k] !== o.not;
      if (o.startsWith !== undefined) return String(x[k]).startsWith(o.startsWith);
      if (o.contains !== undefined) return String(x[k]).includes(o.contains);
      return o.in ? o.in.includes(x[k]) : true;
    });
  let n = 0;
  const evenement = (l: W) => ({ ...l, id: `ligne-${++n}`, recordedAt: new Date() });
  const tenu = (l: W) => (h.lignes as W[]).some((x) => x['userId'] === l['userId'] && x['eventKey'] === l['eventKey']); // prettier-ignore
  const db = {
    learningEvent: {
      findMany: async ({ where }: { where: W }) => {
        const lues = (h.lignes as W[]).filter((l) => la(l, where));
        await h.barriere;
        return lues;
      },
      count: async () => 0,
      // The journal, one row by kind and key, with the hours of its first and last write.
      groupBy: async ({ where }: { where: W }) => {
        const groupes = new Map<string, W[]>();
        for (const l of (h.lignes as W[]).filter((x) => la(x, where))) {
          const cle = `${String(l['kind'])} ${String(l['unitKey'])}`;
          groupes.set(cle, [...(groupes.get(cle) ?? []), l]);
        }
        return [...groupes.values()].map((g) => ({
          kind: g[0]!['kind'],
          unitKey: g[0]!['unitKey'],
          _min: { recordedAt: g[0]!['recordedAt'] },
          _max: { recordedAt: g.at(-1)!['recordedAt'] },
        }));
      },
      create: async ({ data }: { data: W }) => {
        if (tenu(data)) throw Object.assign(new Error('unique'), { code: 'P2002' });
        h.lignes.push(evenement(data));
      },
      createMany: async ({ data }: { data: W[] }) => {
        if (h.casse > 0 && h.casse-- > 0) throw new Error('base coupee');
        for (const l of data) if (!tenu(l)) h.lignes.push(evenement(l));
      },
    },
    learningQuizAttempt: {
      findMany: async ({ where }: { where: W }) =>
        (h.tentatives as W[]).filter((l) => la(l, where)),
      findFirst: async ({ where }: { where: W }) =>
        (h.tentatives as W[]).filter((l) => la(l, where)).at(-1) ?? null,
      findUnique: async ({ where }: { where: { userId_attemptKey: W } }) =>
        (h.tentatives as W[]).find((l) => la(l, where.userId_attemptKey)) ?? null,
      groupBy: async () => [],
      aggregate: async ({ where }: { where: W }) => ({
        _max: { answeredAt: (h.tentatives as W[]).findLast((l) => la(l, where))?.['answeredAt'] ?? null }, // prettier-ignore
      }),
      createMany: async ({ data }: { data: W[] }) => {
        if (h.casse > 0 && h.casse-- > 0) throw new Error('base coupee');
        for (const l of data) h.tentatives.push({ certitude: null, ...l, answeredAt: new Date() });
      },
    },
    formationContenu: {
      findUnique: async ({ where }: { where: { family_contentKey: { family: string } } }) => {
        const body = h.contenus[where.family_contentKey.family];
        return body ? { body, retiredAt: null } : null;
      },
    },
    formationGain: {
      findFirst: async ({ where }: { where: W }) =>
        (h.gains as W[]).find((g) => la(g, where)) ?? null,
      findMany: async ({ where }: { where: W }) => (h.gains as W[]).filter((g) => la(g, where)),
      createMany: async ({ data }: { data: W[] }) => {
        for (const g of data)
          if (!(h.gains as W[]).some((x) => x['userId'] === g['userId'] && x['cle'] === g['cle']))
            h.gains.push(g);
        return { count: data.length };
      },
    },
    // Two cards crossed by a text of his, sent long before.
    formationFreeAnswer: {
      findMany: async () =>
        [0, 2].map((i) => ({ questionKey: `independance-education.question-${i}`, moment: 'carte', createdAt: new Date(0) })), // prettier-ignore
      findFirst: async () => null,
      aggregate: async () => ({ _max: { createdAt: new Date(0) } }),
    },
    $transaction: async (o: unknown) => {
      if (typeof o !== 'function') return Promise.all(o as Promise<unknown>[]);
      // It undoes what it wrote, and nothing another one wrote meanwhile.
      const siens: [unknown[], unknown][] = [];
      const suivi =
        (liste: unknown[], ecrit: (a: never) => Promise<unknown>) => async (a: never) => {
          const deja = new Set(liste);
          await ecrit(a);
          for (const x of liste) if (!deja.has(x)) siens.push([liste, x]);
        };
      const tx = {
        learningEvent: {
          create: suivi(h.lignes, db.learningEvent.create),
          createMany: suivi(h.lignes, db.learningEvent.createMany),
        },
        learningQuizAttempt: { createMany: suivi(h.tentatives, db.learningQuizAttempt.createMany) },
      };
      try {
        return await (o as (tx: unknown) => Promise<unknown>)(tx);
      } catch (e) {
        for (const [liste, x] of siens) liste.splice(liste.indexOf(x), 1);
        throw e;
      }
    },
  };
  return { db };
});
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: h.membre, admin: false }),
}));
vi.mock('@/lib/pedagogie/contenu-garde', () => ({
  contenuGarde: (_: string, lire: () => unknown) => lire(),
}));
vi.mock('@/lib/pedagogie/images-questions', () => ({
  imagesDesQuestions: async () => new Map(),
  posable: () => true,
}));
vi.mock('@/lib/pedagogie/noter-deroule', () => ({ noterDeroules: vi.fn(async () => 'ecrit') }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));
vi.mock('@/lib/pedagogie/lecons', async (orig) => ({
  ...(await orig<typeof import('../lecons')>()),
  cartesServies: async () => h.cartes,
}));
vi.mock('@/lib/pedagogie/faits', async (orig) => {
  const vrai = await orig<typeof import('../faits')>();
  return {
    ...vrai,
    refusAdaptationDe: async () => false,
    lireJournal: async (userId: string) => (h.journal ? vrai.lireJournal(userId) : []),
    faitsDuMembre: async (userId: string): Promise<FaitsMembre> => {
      if (h.journal) return vrai.faitsDuMembre(userId);
      const siennes = lignes.filter((l) => l.userId === userId && l.kind === 'unite_completee');
      const soumis = siennes.map((l) => l.unitKey!.split('.')[1]!);
      return {
        actes: {
          [M]: {
            soumis: new Set(h.ferme ? [] : ['video', 'carte', 'question-libre', 'auto-evaluation', ...soumis]), // prettier-ignore
            videoValidee: !h.ferme,
          },
        } as never,
        comptesRendusDeposes: 0,
        entreeVue: true,
        sousUnites: new Set([`${M}.carte.${CARTE}`]),
      };
    },
  };
});
vi.mock('@/lib/pedagogie/illustrations', async (orig) => ({
  ...(await orig<typeof import('../illustrations')>()),
  lireIllustrations: async () => ({ entrees: [], versions: {} }),
}));

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (adresse: string) => {
    throw new Error(`NEXT_REDIRECT:${adresse}`);
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('@/lib/pedagogie/changer-preference', async (orig) => ({
  ...(await orig<typeof import('../changer-preference')>()),
  lireChoix: async () => ({ revisionsArretees: false }),
  ecranSuivi: async () => false,
}));

const { tenterTestAction, jouerExerciceAction } =
  await import('@/app/(pedagogie)/formation/actions');
const { jouerEpreuveAction } = await import('@/app/(pedagogie)/formation/epreuve/actions');
const { epreuveAttend, epreuveQuiRevient, lireEtatDeLEpreuve } = await import('./questions');
const { lireBornesDuTest, lireControleDuModule, questionsDuTest } =
  await import('../controle-lecture');
const { correctionsDuDernierTest } = await import('../fin-du-module');
const { lireDonneesMaitrises } = await import('../maitrises-ecriture');
const { lireRevisionsDues } = await import('../revisions-lecture');
const { default: EpreuvePage } = await import('@/app/(pedagogie)/formation/epreuve/[module]/page');
const { default: FinDuModulePage } = await import('@/app/(pedagogie)/formation/fin/[module]/page');
const { CorrectionsDuTest } = await import('@/components/pedagogie/fin-du-module');
const { nomDesBrouillons } = await import('../empreinte');
const { CLE_ENTREE, cleEpreuve } = await import('../evenements');
const { lireOuEnEst, ouEnEst } = await import('../faits');
const { lireGains } = await import('../maitrises-lecture');
const { sceneDesMaitrises } = await import('../maitrises-scene');
const { gainsDuMoment } = await import('../maitrises-vue');
const { moduleParcours } = await import('../parcours');

const M = 'independance-education';
const NOTIONS = [
  'cinq-questions',
  'respect-du-plan',
  'reunion-du-matin',
  'investissement-confie-au-temps',
  'test-de-la-disparition',
];
const item = (notion: string, n: number, cas = false): ItemBanque & object => ({
  id: `${cas ? 'cas' : 'test'}-${notion}-${n}`,
  notionId: `${M}.${notion}`,
  enonce: `Question inventée ${notion} ${n} ?`,
  options: ['Un', 'Deux', 'Trois'],
  reponse: 1,
  explication: `Explication secrète ${notion} ${n}.`,
  ancre: null,
  ...(cas ? { difficulte: 2, pieges: ['piege-un', null, 'piege-trois'] } : {}),
});
const banque = (cas: boolean, par: number) => ({
  items: NOTIONS.flatMap((n) => Array.from({ length: par }, (_, i) => item(n, i + 1, cas))),
});
const OBJECTIFS = ['repondre-aux-cinq-questions', 'juger-sur-le-plan', 'rediger-sa-reunion-du-matin', 'distinguer-trading-et-placement', 'decider-seul']; // prettier-ignore

/** The hour his browser gives, which the server keeps apart from its own. */
const LE = new Date().toISOString();
let n = 0;
const cle = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const etat = (le?: Date) => lireEtatDeLEpreuve(h.membre, M, le);
/** He answers what the server asks now ; `choix`: the rank he picks, the right one by default. */
async function questions(choix = 1, serie = cle(), items?: readonly { id: string }[]) {
  const poses = items ?? (await etat())!.questions!;
  return tenterTestAction({
    completion: { kind: 'unite_completee', eventKey: cle(), occurredAt: LE, unitKey: `${M}.test-de-notion`, payload: {} }, // prettier-ignore
    seriesId: serie,
    reponses: poses.map((i) => ({ attemptKey: cle(), itemId: i.id, choix, certitude: 'certain' })),
  });
}
const joue = (rang: number, acte: Acte, passage = 0) =>
  jouerEpreuveAction({ module: M, passage, rang, acte });
const actes = () => lignes.filter((l) => l.unitKey === cleEpreuve(M));
/** From where he stands to the end of the passage, his plan followed ; every answer of the server, in order. */
async function jusquAuBout(o: { rate?: boolean; loin?: boolean } = {}) {
  const recues: Awaited<ReturnType<typeof joue>>[] = [];
  const e = (await etat())!;
  let rang = e.garde?.actes.length ?? 0;
  const envoyer = async (acte: Acte) => {
    const r = await joue(rang++, acte, e.n);
    if (!r.ok) throw new Error(`${r.error} a l acte ${rang - 1} ${JSON.stringify(acte)}`);
    recues.push(r);
    return r.vue;
  };
  const planDe = ({ bougies }: Matin): Acte => {
    const prix = bougies[31]![3];
    const suite = bougies.slice(32);
    const monte = Math.max(...suite.map((b) => b[1])) - prix;
    // `loin`: out of reach, on the side the price leaves alone.
    const cote = monte < prix - Math.min(...suite.map((b) => b[2])) ? 1 : -1;
    const ligne = prix + (o.loin ? cote * 2900 : 200);
    return {
      type: 'plan',
      plan: { sens: 'achat', ligne, stop: ligne - 200, risque: 1, heure: 13 },
    };
  };
  await envoyer({ type: 'lecture', lit: 'monte', certitude: 'plutot' });
  await envoyer({ type: 'cherche', quoi: 'si-ca-continue' });
  let vue = await envoyer(planDe(e.tirage.matins[0]));
  for (;;) {
    while (vue.etape === 'seance') {
      const m = vue.matin!;
      // `rate`: he goes in at once, far from his line and the other way ; then he files a trade by its result.
      const geste = m.prise ? 'tient' : m.permis.includes('reste') ? 'reste' : o.rate ? 'vend' : m.evt === 'touche' ? 'achete' : 'attend'; // prettier-ignore
      vue = await envoyer({ type: 'geste', geste });
    }
    vue = await envoyer({ type: 'dit', dit: 'suivi' });
    if (vue.etape !== 'plan') break;
    vue = await envoyer(planDe(e.tirage.matins[1]));
  }
  await envoyer({ type: 'instant', rang: vue.instant!.entreeA - 1 });
  await envoyer({
    type: 'case',
    case: o.rate ? 'mauvaise-perte' : e.tirage.instant.planSuivi ? 'bonne-plan' : 'mauvaise-plan',
  });
  return recues;
}

beforeEach(() => {
  vi.useRealTimers();
  for (const l of [h.lignes, h.tentatives, h.gains]) l.length = 0;
  Object.assign(h, { membre: 'membre-a', casse: 0, barriere: null, ferme: false, journal: false });
  h.contenus = { epreuve: epreuveInventee(), 'banque-tests': banque(false, 2), 'banque-cas': banque(true, 3) }; // prettier-ignore
  h.cartes = OBJECTIFS.map((o, i) => ({
    lecon: {
      module: M,
      carte: i === 0 ? CARTE : `carte-${i}`,
      objectif: `${M}.${o}`,
      notions: [`${M}.${NOTIONS[i]}`],
      omissibles: [],
      noeuds: [
        { nature: 'bloc', bloc: { type: 'question-libre', texte: 'Écris.', attributs: { id: `question-${i}`, ...(o === 'decider-seul' ? { moment: 'apres' } : {}) } } }, // prettier-ignore
      ],
    },
    hash: 'x',
  }));
});

describe('les questions se scellent une fois', () => {
  it('la reponse du serveur ne dit ni juste, ni faux, ni pourquoi', async () => {
    const r = await questions();
    expect(r).toEqual({ ok: true });
    expect(tentatives).toHaveLength(10);
    expect(actes().map((l) => (l.payload['acte'] as Acte | { type: string }).type)).toEqual(['questions']); // prettier-ignore
  });
  it('un second onglet, d autres reponses : la premiere serie reste la seule', async () => {
    const items = (await etat())!.questions!;
    await questions(0, cle(), items);
    expect(await questions(1, cle(), items)).toEqual({ ok: true });
    expect(tentatives.map((t) => t.reussie)).toEqual(Array(10).fill(false));
    expect(new Set(tentatives.map((t) => t.seriesId)).size).toBe(1);
  });
  it('deux onglets au meme instant : une serie entiere, jamais deux moities', async () => {
    const items = (await etat())!.questions!;
    let ouvre!: () => void;
    h.barriere = new Promise((f) => (ouvre = f));
    const deux = [questions(0, cle(), items), questions(1, cle(), items)];
    await new Promise((f) => setTimeout(f, 5));
    ouvre();
    expect(await Promise.all(deux)).toEqual([{ ok: true }, { ok: true }]);
    expect(tentatives).toHaveLength(10);
    expect(new Set(tentatives.map((t) => t.seriesId)).size).toBe(1);
  });
  it('la base casse au milieu : rien n est scelle, le meme envoi repasse', async () => {
    const items = (await etat())!.questions!;
    h.casse = 1;
    expect(await questions(1, cle(), items)).toMatchObject({ ok: false });
    expect([actes().length, tentatives.length]).toEqual([0, 0]);
    expect(await questions(1, cle(), items)).toEqual({ ok: true });
    expect([actes().length, tentatives.length]).toEqual([1, 10]);
  });
  it('la matinee attend ses questions', async () => {
    expect(await joue(0, { type: 'lecture', lit: 'monte', certitude: 'certain' })).toEqual({ ok: false, error: 'step_closed' }); // prettier-ignore
    expect(actes()).toHaveLength(0);
  });
  it('un module sans epreuve garde son test et ses corrections', async () => {
    delete h.contenus['epreuve'];
    const r = await questions(1, cle(), banque(false, 2).items);
    expect(r).toMatchObject({ ok: true });
    expect(JSON.stringify(r)).toContain('Explication secrète');
    expect(actes()).toHaveLength(0);
  });
});

/** So many days later, on the clock of the server. */
const plusTard = (j: number) => {
  vi.useFakeTimers({ now: Date.now() + j * 86_400_000, toFake: ['Date'] });
};
const etapesFaites = () => lignes.filter((l) => l.kind === 'unite_completee').map((l) => l.unitKey);
const lecons = () => (h.cartes as { lecon: never }[]).map((c) => c.lecon);

describe('l etape est faite au dernier acte, jamais avant', () => {
  it('ses questions scellees n ouvrent rien ; reussie ou non, le dernier acte la dit faite, une fois', async () => {
    await questions(0);
    expect(etapesFaites()).toEqual([]);
    const recues = await jusquAuBout({ rate: true });
    expect(recues.at(-1)).toMatchObject({ fin: { reussie: false } });
    expect(etapesFaites()).toEqual([`${M}.test-de-notion`]);
    plusTard(1);
    await questions();
    await jusquAuBout();
    expect(etapesFaites()).toHaveLength(1);
  });
  it('avant l acte de la case, elle attend encore', async () => {
    await questions();
    const e = (await etat())!;
    await jusquAuBout();
    // Every act but the last one, kept as they are.
    const derniere = actes().at(-1)!;
    expect(derniere.payload['acte']).toMatchObject({ type: 'case' });
    expect(e.garde!.actes).toHaveLength(1);
    const faite = lignes.find((l) => l.kind === 'unite_completee')!;
    expect(lignes.indexOf(faite)).toBeGreaterThan(lignes.indexOf(derniere));
  });
});

describe('deux matins sans rien a decider', () => {
  it('ni reussie ni ratee : pas de badge, aucun ecart dit, et l epreuve revient le lendemain', async () => {
    await questions();
    const fin = (await jusquAuBout({ loin: true })).at(-1)!;
    if (!fin.ok || !fin.fin) throw new Error('fin');
    expect(fin.fin.reussie).toBe(false);
    expect(fin.fin.matins.map((m) => [m.rien, m.ecart])).toEqual([[true, null], [true, null]]); // prettier-ignore
    expect(fin.fin.objectifs.find((o) => o.id.endsWith('decider-seul'))!.acquis).toBe(false);
    expect(fin.fin.reprises).toEqual([]);
    expect(h.gains.filter((g) => (g as { cle: string }).cle.startsWith('badge'))).toEqual([]);
    plusTard(1);
    expect(await etat()).toMatchObject({ statut: 'questions', n: 1 });
  });
});

describe('aucune autre porte ne dit un verdict avant le dernier acte', () => {
  it('le controle, les maitrises, les corrections : sa serie n y est qu apres', async () => {
    await questions();
    const acquis = async () =>
      (await lireControleDuModule(h.membre, M, lecons())).filter((v) => v.etat === 'acquis').length;
    expect(await acquis()).toBe(0);
    expect((await lireDonneesMaitrises(h.membre)).tentatives).toEqual([]);
    expect(h.gains).toEqual([]);
    expect(await correctionsDuDernierTest(h.membre, M)).toEqual([]);
    await jusquAuBout();
    expect(await acquis()).toBeGreaterThan(3);
    expect((await lireDonneesMaitrises(h.membre)).tentatives).toHaveLength(10);
    expect(await correctionsDuDernierTest(h.membre, M)).toHaveLength(10);
  });
  it('les revisions : jamais une reponse de l epreuve en cours, jamais une de ses questions', async () => {
    await questions(0);
    plusTard(3);
    expect(await lireRevisionsDues(h.membre, new Date())).toEqual([]);
    await jusquAuBout();
    plusTard(3);
    // Witness: over, the same answers bring their points back.
    expect((await lireRevisionsDues(h.membre, new Date())).length).toBeGreaterThan(0);
  });
  it('un second passage en cours : le controle lit encore le premier', async () => {
    await questions();
    await jusquAuBout({ rate: true });
    const avant = await lireControleDuModule(h.membre, M, lecons());
    expect(avant.some((v) => v.etat === 'acquis')).toBe(true);
    plusTard(1);
    await questions(0);
    expect(await lireControleDuModule(h.membre, M, lecons())).toEqual(avant);
  });
});

describe('une revision entre deux passages', () => {
  it('ne pose jamais une question du passage en cours : elle la rendrait corrigee', async () => {
    await questions(0);
    await jusquAuBout({ rate: true });
    plusTard(1);
    await questions(0);
    const scellees = tentatives.filter((t) => t.seriesId.startsWith('epreuve.1.')).map((t) => t.itemId); // prettier-ignore
    expect(scellees).toHaveLength(10);
    const revues: string[] = [];
    for (let j = 0; j < 6; j++) {
      plusTard(1);
      for (const d of await lireRevisionsDues(h.membre, new Date())) {
        revues.push(d.itemId);
        tentatives.push({ userId: h.membre, attemptKey: cle(), itemId: d.itemId, notionId: d.notionId, seriesId: `revision.${cle()}`, ordre: 0, reussie: false, binaire: false, certitude: 'certain', answeredAt: new Date(), choix: ['Un'] }); // prettier-ignore
      }
    }
    expect(revues.length).toBeGreaterThan(2);
    expect(revues.filter((id) => scellees.includes(id))).toEqual([]);
  });
  it('ne pose jamais une question deja tiree pour le suivant', async () => {
    await questions(0);
    await jusquAuBout({ rate: true });
    plusTard(1);
    const tirees = (await etat())!.questions!.map((q) => q.id);
    const revues: string[] = [];
    for (let j = 0; j < 9; j++) {
      plusTard(1);
      for (const d of await lireRevisionsDues(h.membre, new Date())) {
        revues.push(d.itemId);
        tentatives.push({ userId: h.membre, attemptKey: cle(), itemId: d.itemId, notionId: d.notionId, seriesId: `revision.${cle()}`, ordre: 0, reussie: false, binaire: false, certitude: 'certain', answeredAt: new Date(), choix: ['Un'] }); // prettier-ignore
      }
    }
    expect(revues.length).toBeGreaterThan(4);
    expect(revues.filter((id) => tirees.includes(id))).toEqual([]);
    // And what waits for him has not moved.
    expect((await etat())!.questions!.map((q) => q.id)).toEqual(tirees);
  });
});

describe('la reserve reste aux modules qui ont une epreuve, et aux passages suivants', () => {
  it('sans epreuve, le controle et la fin du module ne connaissent aucun cas', async () => {
    const cas = async () => (await questionsDuTest(M)).filter((q) => q.id.startsWith('cas-'));
    expect((await cas()).every((q) => q.reserve)).toBe(true);
    expect(await cas()).toHaveLength(15);
    delete h.contenus['epreuve'];
    expect(await cas()).toEqual([]);
  });
});

/** What the page of the exam hands to its screen. */
const page = async (module: string = M) => {
  const lu = await EpreuvePage({ params: Promise.resolve({ module }) });
  return (lu.props as { children: { props: Record<string, unknown> } }).children.props as {
    questions: { items: readonly { id: string }[] } | null;
    vue: { etape: string; passage: number; rang: number; matin: { bougies: unknown[] } } | null;
    fin: { reussie: boolean; corrections: unknown[] } | null;
    repasser: boolean;
    risque: number | null;
    suite: string;
  };
};
describe('la page, sur la meme base', () => {
  it('sans epreuve, il va a la fin du module ; etape fermee ou module inconnu, rien', async () => {
    h.ferme = true;
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(page('module-inconnu')).rejects.toThrow('NEXT_NOT_FOUND');
    h.ferme = false;
    delete h.contenus['epreuve'];
    await expect(page()).rejects.toThrow(`NEXT_REDIRECT:/formation/fin/${M}`);
  });
  it('ses questions, sans une reponse ; puis son matin, rechargee ou non, sans un nom ni une bougie d avance', async () => {
    const avant = await page();
    expect(avant).toMatchObject({ vue: null, fin: null, repasser: false, risque: null });
    expect(avant.questions!.items).toHaveLength(10);
    expect(JSON.stringify(avant)).not.toMatch(/Explication|"reponse"|pieges/);
    await questions();
    const apres = await page();
    expect(apres).toMatchObject({ questions: null, fin: null, repasser: false, vue: { etape: 'lecture', passage: 0, rang: 1 } }); // prettier-ignore
    expect(apres.vue!.matin.bougies).toHaveLength(32);
    expect(JSON.stringify(apres)).not.toMatch(/invent|matin-0|instant-0|planSuivi/);
    await joue(1, { type: 'lecture', lit: 'monte', certitude: 'certain' });
    expect((await page()).vue).toMatchObject({ etape: 'cherche', rang: 2 });
    expect(await page()).toEqual(await page());
  });
  it('finie : sa fin, relue telle quelle ; gagnee, rien a repasser', async () => {
    await questions();
    await jusquAuBout();
    const lu = await page();
    expect(lu).toMatchObject({ questions: null, fin: { reussie: true }, repasser: false });
    expect(lu.fin!.corrections).toHaveLength(10);
    plusTard(5);
    expect(await page()).toMatchObject({
      questions: null,
      fin: { reussie: true },
      repasser: false,
    });
  });
  it('le lendemain d une epreuve pas encore gagnee : sa fin d hier, « Repasser », et les questions neuves', async () => {
    await questions(0);
    await jusquAuBout({ rate: true });
    expect(await page()).toMatchObject({
      questions: null,
      fin: { reussie: false },
      repasser: false,
    });
    plusTard(1);
    const lu = await page();
    expect(lu).toMatchObject({ vue: null, fin: { reussie: false }, repasser: true });
    expect(lu.fin!.corrections).toHaveLength(10);
    expect(lu.questions!.items.map((i) => i.id)).toEqual((await etat())!.questions!.map((i) => i.id)); // prettier-ignore
    await questions();
    expect(await page()).toMatchObject({ questions: null, fin: null, repasser: false, vue: { passage: 1, etape: 'lecture' } }); // prettier-ignore
    await jusquAuBout();
    expect(await page()).toMatchObject({
      questions: null,
      fin: { reussie: true },
      repasser: false,
    });
  });
  it('le risque de sa carte est repris ; absent ou hors bornes, il sera demande', async () => {
    await questions();
    const laisse = (risque?: number) => {
      lignes.splice(0, lignes.length, ...lignes.filter((l) => l.id !== 'risque'));
      if (risque !== undefined)
        lignes.push({ id: 'risque', userId: h.membre, eventKey: 'risque', kind: 'exercice_joue', unitKey: `${M}.carte.${CARTE}`, payload: { valeurs: { risque } }, recordedAt: new Date() }); // prettier-ignore
    };
    const lus = [];
    for (const r of [undefined, 1.26, 5, 5.5, 0, 8]) {
      laisse(r);
      lus.push((await page()).risque);
    }
    expect(lus).toEqual([null, 1.3, 5, null, null, null]);
  });
});

describe('ce que l accueil rappelle', () => {
  const attend = () => epreuveQuiRevient(h.membre, [M]);
  it('rien avant, ni pendant le premier passage, ni le jour meme ; le lendemain, elle l attend ; commencee, elle le garde', async () => {
    expect(await attend()).toBeNull();
    await questions(0);
    // The step of the module says it already: said twice, one would be too many.
    expect(await attend()).toBeNull();
    await jusquAuBout({ rate: true });
    expect(await attend()).toBeNull();
    plusTard(1);
    expect(await attend()).toEqual({ module: M, commencee: false });
    await questions();
    expect(await attend()).toEqual({ module: M, commencee: true });
    await jusquAuBout();
    expect(await attend()).toBeNull();
    plusTard(5);
    expect(await attend()).toBeNull();
  });
  it('une epreuve qui ne le retient pas : gagnee, retiree du cours, celle d un autre membre, un module non demande', async () => {
    await questions(0);
    await jusquAuBout({ rate: true });
    plusTard(1);
    expect(await epreuveQuiRevient(h.membre, [])).toBeNull();
    expect(await epreuveQuiRevient('membre-b', [M])).toBeNull();
    delete h.contenus['epreuve'];
    expect(await attend()).toBeNull();
  });
});

describe('une bougie par acte ecrit, jamais une seconde chance', () => {
  const LECTURE: Acte = { type: 'lecture', lit: 'monte', certitude: 'certain' };
  async function enSeance() {
    await questions();
    await joue(1, LECTURE);
    await joue(2, { type: 'cherche', quoi: 'si-ca-continue' });
    const prix = (await etat())!.tirage.matins[0].bougies[31]![3];
    const plan = { sens: 'achat', ligne: prix + 2500, stop: prix + 2300, risque: 1, heure: 13 } as const; // prettier-ignore
    return joue(3, { type: 'plan', plan });
  }
  const attend: Acte = { type: 'geste', geste: 'attend' };
  const vue = (r: Awaited<ReturnType<typeof joue>>) => {
    if (!r.ok) throw new Error(r.error);
    return r.vue;
  };

  it('la meme requete rejouee ne donne pas la bougie d apres', async () => {
    await enSeance();
    const a = vue(await joue(4, attend));
    const encore = [await joue(4, attend), await joue(4, attend)];
    for (const r of encore) {
      expect(vue(r)).toEqual(a);
      expect(r.ok && r.chemin).toEqual([...(r.ok ? r.chemin : [])]);
    }
    expect(actes()).toHaveLength(5);
    expect(a.matin!.bougies.length + (a.matin!.encours ? 1 : 0)).toBeLessThanOrEqual(33);
  });
  it('un rang d avance est ignore, un autre acte au meme rang aussi', async () => {
    await enSeance();
    for (const rang of [5, 9, 400]) expect(vue(await joue(rang, attend)).rang).toBe(4);
    await joue(4, { type: 'geste', geste: 'vend' });
    // He goes back, or reloads, and plays it another way: his entry is still there.
    const r = vue(await joue(4, attend));
    expect(r.matin!.prise ?? r.matin!.tours[0]).toMatchObject({ sens: 'vente' });
    expect(actes()).toHaveLength(5);
  });
  it('deux onglets au meme instant, deux gestes contraires : un seul compte, les deux le voient', async () => {
    await enSeance();
    let ouvre!: () => void;
    h.barriere = new Promise((f) => (ouvre = f));
    const deux = [joue(4, { type: 'geste', geste: 'vend' }), joue(4, attend)];
    await new Promise((f) => setTimeout(f, 5));
    ouvre();
    const [a, b] = await Promise.all(deux);
    expect(vue(a!)).toEqual(vue(b!));
    expect(actes()).toHaveLength(5);
  });
  it('un acte que le moment ne permet pas, ou une forme inventee, n ecrit rien', async () => {
    await enSeance();
    for (const acte of [{ type: 'geste', geste: 'tient' }, { type: 'case', case: 'bonne-plan' }, LECTURE, { type: 'plan', plan: { sens: 'achat', ligne: 900, stop: 700, risque: 1, heure: 13 } }] as Acte[]) // prettier-ignore
      expect(await joue(4, acte)).toEqual({ ok: false, error: 'invalid_input' });
    for (const brut of [null, {}, { module: M, passage: 0, rang: 4, acte: { type: 'questions', serie: cle() } }, { module: M, passage: 0, rang: 4, acte: attend, prix: 3 }]) // prettier-ignore
      expect(await jouerEpreuveAction(brut)).toEqual({ ok: false, error: 'invalid_input' });
    expect(actes()).toHaveLength(4);
  });
  it('l autre porte, celle des gestes d une carte, ne prend pas un acte de l epreuve', async () => {
    await enSeance();
    const r = await jouerExerciceAction({
      nom: nomDesBrouillons(h.membre),
      evenement: { kind: 'exercice_joue', eventKey: cle(), occurredAt: LE, unitKey: cleEpreuve(M), payload: { ...actes()[3]!.payload, rang: 4, acte: attend } }, // prettier-ignore
    });
    expect(r).toEqual({ ok: false, error: 'invalid_input' });
    expect(actes()).toHaveLength(4);
  });
  it('un autre passage, un autre module, un autre membre : rien', async () => {
    await enSeance();
    expect(vue(await joue(0, LECTURE, 1)).passage).toBe(0);
    h.membre = 'membre-b';
    expect(await joue(4, attend)).toEqual({ ok: false, error: 'step_closed' });
    expect(actes()).toHaveLength(4);
  });
});

describe('les verdicts viennent apres le dernier acte', () => {
  it('avant : ni nom, ni date, ni explication, ni verdict ; au dernier : tout', async () => {
    await questions();
    const recues = await jusquAuBout();
    const { matins, instant } = (await etat())!.tirage;
    const dernier = JSON.stringify(recues.at(-1));
    for (const r of recues.slice(0, -1)) {
      const dit = JSON.stringify(r);
      expect(dit).not.toMatch(/Explication|acquis|reussi|planSuivi|février|mars 2031/);
      expect(r).toMatchObject({ fin: null });
    }
    for (const s of [matins[0].nom, instant.nom, 'Explication secrète', 'acquis']) expect(dernier).toContain(s); // prettier-ignore
    expect(dernier).not.toContain(matins[0].id);
  });
  it('la fin du module attend le dernier acte : elle montre ses reponses corrigees', async () => {
    expect(await epreuveAttend(h.membre, M)).toBe(true);
    await questions();
    expect(await epreuveAttend(h.membre, M)).toBe(true);
    await jusquAuBout();
    expect(await epreuveAttend(h.membre, M)).toBe(false);
    delete h.contenus['epreuve'];
    expect(await epreuveAttend(h.membre, M)).toBe(false);
  });
  it('la ligne gardee, a l octet : des noms qui ne disent rien du marche, aucun verdict', async () => {
    await questions();
    await joue(1, { type: 'lecture', lit: 'va-et-vient', certitude: 'devine' });
    const { id, recordedAt, occurredAt, eventKey, ...ligne } = actes()[1]! as Ligne & { occurredAt: Date }; // prettier-ignore
    expect([typeof id, recordedAt instanceof Date, occurredAt instanceof Date]).toEqual(['string', true, true]); // prettier-ignore
    expect(eventKey).toMatch(/^[0-9a-f-]{36}$/);
    const { matins, instant } = (await etat())!.tirage;
    expect(ligne).toEqual({
      userId: 'membre-a',
      kind: 'exercice_joue',
      unitKey: 'epreuve.independance-education',
      objectifId: null,
      contentHash: null,
      payload: {
        exercice: 'epreuve',
        passage: 0,
        rang: 1,
        matins: [matins[0].id, matins[1].id],
        instant: instant.id,
        acte: { type: 'lecture', lit: 'va-et-vient', certitude: 'devine' },
        version: 1,
      },
    });
    for (const m of [...matins, instant]) expect(m.id).toMatch(/^(matin|instant)-\d{2}$/);
  });
  it('reussie : le badge est garde avec la preuve de ses actes, une seule fois', async () => {
    await questions();
    const fin = (await jusquAuBout()).at(-1)!;
    expect(fin).toMatchObject({ ok: true, fin: { reussie: true } });
    const badge = (h.gains as { cle: string; preuve: { evenements: string[] } }[]).filter((g) => g.cle === 'badge:decide-seul'); // prettier-ignore
    expect(badge).toHaveLength(1);
    expect(badge[0]!.preuve.evenements).toHaveLength(actes().length);
    expect((await etat())!.statut).toBe('reussie');
  });
  it('deux objectifs manques, ou un ecart a son plan : pas de badge', async () => {
    const faux = new Set([`${M}.cinq-questions`, `${M}.investissement-confie-au-temps`]);
    const items = (await etat())!.questions!;
    await tenterTestAction({
      completion: { kind: 'unite_completee', eventKey: cle(), occurredAt: LE, unitKey: `${M}.test-de-notion`, payload: {} }, // prettier-ignore
      seriesId: cle(),
      reponses: items.map((i) => ({ attemptKey: cle(), itemId: i.id, choix: faux.has(i.notionId) ? 0 : 1, certitude: 'certain' })), // prettier-ignore
    });
    const fin = (await jusquAuBout()).at(-1)!;
    expect(fin).toMatchObject({ fin: { reussie: false } });
    expect(h.gains.filter((g) => (g as { cle: string }).cle.startsWith('badge'))).toEqual([]);
  });
  it('un geste rate retire son objectif du controle, et l ecran de fin dit la meme chose', async () => {
    await questions();
    const fin = (await jusquAuBout({ rate: true })).at(-1)!;
    if (!fin.ok || !fin.fin) throw new Error('fin');
    const lecons = (h.cartes as { lecon: never }[]).map((c) => c.lecon);
    const dit = (await lireControleDuModule(h.membre, M, lecons)).map((v) => [v.id, v.etat === 'acquis']); // prettier-ignore
    expect(fin.fin.objectifs.map((o) => [o.id, o.acquis])).toEqual(dit);
    // His questions are all right: his gestures alone take these two back.
    expect(Object.fromEntries(dit)).toMatchObject({
      [`${M}.decider-seul`]: false,
      [`${M}.juger-sur-le-plan`]: false,
      [`${M}.rediger-sa-reunion-du-matin`]: true,
    });
  });
});

describe('le lendemain, un autre passage', () => {
  const demain = (j: number) => {
    vi.useFakeTimers({ now: Date.now() + j * 86_400_000, toFake: ['Date'] });
  };
  it('le jour meme rien ne s ouvre ; le lendemain, d autres marches et d autres questions', async () => {
    const premieres = (await etat())!.questions!.map((q) => q.id);
    // The first passage is the test of the module, never a case kept for later.
    expect(premieres).toEqual(banque(false, 2).items.map((i) => i.id));
    await questions(0);
    await jusquAuBout();
    const { tirage } = (await etat())!;
    expect((await etat())!.statut).toBe('demain');
    expect(await questions(1, cle(), (await etat())!.questions ?? banque(false, 2).items)).toEqual({ ok: true }); // prettier-ignore
    expect(tentatives).toHaveLength(10);
    demain(1);
    const neuf = (await etat())!;
    expect([neuf.statut, neuf.n]).toEqual(['questions', 1]);
    const memes = neuf.questions!.filter((q) => premieres.includes(q.id));
    expect(neuf.questions).toHaveLength(10);
    expect(memes.length).toBeLessThanOrEqual(5);
    expect(neuf.tirage.matins[0].id).not.toBe(tirage.matins[0].id);
    expect(neuf.tirage.instant.id).not.toBe(tirage.instant.id);
    // The same draw each time it is read: nothing moves under his eyes.
    expect((await etat())!.questions!.map((q) => q.id)).toEqual(neuf.questions!.map((q) => q.id));
  });
  it('le second passage gagne ses objectifs sur les questions qu il a posees, et le badge', async () => {
    await questions(0);
    await jusquAuBout();
    demain(1);
    await questions();
    const rows = tentatives.filter((t) => t.seriesId.startsWith('epreuve.1.'));
    expect(rows).toHaveLength(10);
    const fin = (await jusquAuBout()).at(-1)!;
    expect(fin).toMatchObject({ ok: true, fin: { reussie: true } });
    if (fin.ok && fin.fin) expect(fin.fin.corrections).toHaveLength(10);
  });
  it('une fausse reponse a un cas garde l idee fausse qu elle cachait', async () => {
    await questions(0);
    await jusquAuBout();
    demain(1);
    await questions(0);
    const cas = tentatives.filter((t) => t.itemId.startsWith('cas-'));
    expect(cas.length).toBeGreaterThan(4);
    expect(new Set(cas.map((t) => t.piege))).toEqual(new Set(['piege-un']));
  });
  it('un module fini avant l epreuve : ses objectifs restent acquis tant qu il n y touche pas', async () => {
    const { epreuve, ...sans } = h.contenus;
    h.contenus = sans;
    await questions(1, cle(), banque(false, 2).items);
    h.contenus = { ...sans, epreuve };
    const lecons = (h.cartes as { lecon: never }[]).map((c) => c.lecon);
    const avant = await lireControleDuModule(h.membre, M, lecons);
    expect(avant.find((v) => v.id.endsWith('juger-sur-le-plan'))!.etat).toBe('acquis');
    expect((await etat())!.statut).toBe('en-cours');
    // He has read these answers corrected: his end of module stays open, before his morning and in the middle of it.
    expect(await epreuveAttend(h.membre, M)).toBe(false);
    expect(await joue(0, { type: 'lecture', lit: 'monte', certitude: 'certain' })).toMatchObject({ ok: true }); // prettier-ignore
    expect(await epreuveAttend(h.membre, M)).toBe(false);
    expect(await lireControleDuModule(h.membre, M, lecons)).toEqual(avant);
    expect(await correctionsDuDernierTest(h.membre, M)).toHaveLength(10);
  });
  it('un module fini avant l epreuve, son matin des semaines plus tard : ce qu il vient de gagner part de ce matin', async () => {
    const { epreuve, ...sans } = h.contenus;
    h.contenus = sans;
    await questions(1, cle(), banque(false, 2).items);
    const envoi = (await lireBornesDuTest(h.membre, M))!;
    h.contenus = { ...sans, epreuve };
    demain(20);
    await jusquAuBout();
    const finie = (await lireBornesDuTest(h.membre, M))!;
    expect(finie.debut.getTime()).toBeGreaterThan(envoi.fin.getTime() + 19 * 86_400_000);
    expect(finie.fin.getTime()).toBeGreaterThanOrEqual(finie.debut.getTime());
  });
});

describe('d un bout a l autre, ses etapes lues dans son vrai journal', () => {
  const fait = (unitKey: string, kind = 'unite_completee') =>
    lignes.push({ id: unitKey, userId: h.membre, eventKey: cle(), kind, unitKey, payload: {}, recordedAt: new Date() }); // prettier-ignore
  /** The step the formation opens for him: what its first screen reads. */
  const ici = async () => {
    const o = ouEnEst(await lireOuEnEst(h.membre), new Date());
    return o.module === M ? o.etape : null;
  };
  /** So many corrected answers on the end of his module, or where it sends him. */
  const fin = async (): Promise<number | string> => {
    try {
      const pile: unknown[] = [await FinDuModulePage({ params: Promise.resolve({ module: M }) })];
      while (pile.length > 0) {
        const x = pile.pop() as { type?: unknown; props?: Record<string, unknown> } | null;
        if (Array.isArray(x)) pile.push(...(x as unknown[]));
        else if (x?.type === CorrectionsDuTest)
          return (x.props!['corrections'] as unknown[]).length;
        else if (x?.props) pile.push(x.props['children']);
      }
      return 'sans corrections';
    } catch (e) {
      return (e as Error).message;
    }
  };
  /** What the end of the module says he has just won. */
  const gagnes = async () =>
    gainsDuMoment(await lireGains(h.membre), await lireBornesDuTest(h.membre, M)).map((g) => g.cle);
  const L_EPREUVE = `NEXT_REDIRECT:/formation/epreuve/${M}`;
  const sonBadge = async () =>
    sceneDesMaitrises(await lireGains(h.membre), new Date()).badges.at(-1);
  /** Every step before the exam, each one the only one open, the exam closed until the last of them. */
  const avantLEpreuve = async () => {
    h.journal = true;
    fait(CLE_ENTREE, 'unite_deverrouillee');
    const etapes = moduleParcours(M).etapes.map((e) => e.type);
    expect(etapes.at(-1)).toBe('test-de-notion');
    for (const type of etapes.slice(0, -1)) {
      expect(await ici()).toBe(type);
      await expect(page()).rejects.toThrow('NEXT_NOT_FOUND');
      if (type === 'carte')
        for (const c of h.cartes as { lecon: { carte: string } }[]) fait(`${M}.carte.${c.lecon.carte}`); // prettier-ignore
      fait(`${M}.${type}`);
    }
  };

  it('les cartes, son auto-evaluation, l epreuve, la fin du module, les maitrises : une porte a la fois', async () => {
    await avantLEpreuve();
    expect([await ici(), await fin()]).toEqual(['test-de-notion', L_EPREUVE]);
    expect((await page()).questions!.items).toHaveLength(10);
    await questions();
    // His questions sent, nothing more is open: the end still sends him back to his morning.
    expect([await ici(), await fin(), await sonBadge()]).toEqual(['test-de-notion', L_EPREUVE, false]); // prettier-ignore
    expect((await page()).vue).toMatchObject({ etape: 'lecture' });
    // Ten minutes of a morning: what it wins is dated after his last answer, and his end of module still says it.
    plusTard(1 / 144);
    await jusquAuBout();
    expect([await ici(), await fin(), await sonBadge()]).toEqual([null, 10, true]);
    expect(await gagnes()).toContain('badge:decide-seul');
    expect((await page()).suite).toBe(`/formation/fin/${M}`);
  });

  it('pas encore gagnee : sa fin s ouvre le jour meme ; le lendemain il repasse, et son badge arrive', async () => {
    await avantLEpreuve();
    await questions(0);
    await jusquAuBout({ rate: true });
    // Tried, even not won, it opens what follows.
    expect([await ici(), await fin(), await sonBadge()]).toEqual([null, 10, false]);
    expect(await page()).toMatchObject({ fin: { reussie: false }, repasser: false });
    plusTard(1);
    // He comes back: his end of module is still his, and the exam is there again, on new questions.
    expect([await ici(), await fin()]).toEqual([null, 10]);
    expect(await page()).toMatchObject({ fin: { reussie: false }, repasser: true });
    await questions();
    expect([await ici(), await fin()]).toEqual([null, L_EPREUVE]);
    await jusquAuBout();
    expect([await ici(), await fin(), await sonBadge()]).toEqual([null, 10, true]);
    expect(await page()).toMatchObject({ fin: { reussie: true }, repasser: false });
  });
});
