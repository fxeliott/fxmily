import { beforeEach, describe, expect, it, vi } from 'vitest';

import { empreinteEnonce } from '@/lib/pedagogie/empreinte';
import { MODULES } from '@/lib/pedagogie/parcours';

/**
 * The page of a card, its own decision executed. Every read around it is a fake (no base, no
 * session, no member): a card without exactly one production is refused by the barrier of a refused card ; with one,
 * the screen receives its key and the fingerprint of ITS statement, computed by the page.
 */
const {
  rapporterErreur,
  productionDeLaCarte,
  momentDeLaCarte,
  lireIllustrations,
  lireCaptures,
  IX,
  TABLE,
} = vi.hoisted(() => {
  const IX = { entrees: [], versions: {} };
  return {
    rapporterErreur: vi.fn(),
    productionDeLaCarte: vi.fn(),
    momentDeLaCarte: vi.fn(),
    lireIllustrations: vi.fn(async () => IX),
    lireCaptures: vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => ({})),
    IX,
    // The cards that name a moment, per test (MOMENT_DE_CARTE).
    TABLE: {} as Record<string, Record<string, string>>,
  };
});
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'membre-fictif' }),
}));
vi.mock('@/lib/pedagogie/lecons', () => ({
  cartesServies: async () => [{ lecon: { carte: 'carte-fictive', videoId: null } }],
}));
// He reached the cards of every module: the page's own rule on a step not open yet is judged in its page.test.tsx.
vi.mock('@/lib/pedagogie/faits', async () => {
  const { MODULES: tous, moduleParcours } = await import('@/lib/pedagogie/parcours');
  const actes = Object.fromEntries(
    tous.map((m) => [
      m,
      { soumis: new Set(moduleParcours(m).etapes.map((e) => e.type)), videoValidee: true },
    ]),
  );
  return {
    faitsDuMembre: async () => ({ entreeVue: true, actes, sousUnites: new Set<string>() }),
  };
});
vi.mock('@/lib/pedagogie/lecon/schema', () => ({
  assembler: () => [],
  CHOIX_NEUTRE: {},
  sansCorriges: (noeuds: unknown[]) => noeuds,
}));
vi.mock('@/lib/pedagogie/evenements', () => ({
  cleCarte: (m: string, c: string) => `${m}.${c}`,
}));
// The default of the follow-up behind a getter, so a test can turn it (the real schemas of traces.ts read
// evenements.ts, replaced above, and are not needed by the page).
const defaut = vi.hoisted(() => ({ refuse: false }));
vi.mock('@/lib/pedagogie/traces', () => ({
  get SUIVI_REFUSE_PAR_DEFAUT() {
    return defaut.refuse;
  },
}));
// The page reads his choice by `suiviDuMembre` (changer-preference.ts), in the form his words announce ; no row here, never the real base, so
// the default above decides, read where `lireChoix` reads it.
vi.mock('@/lib/db', () => ({
  db: {
    formationPreference: { findUnique: async () => null },
    learningEvent: { findFirst: async () => null },
  },
}));
// The real module, `productionDeLaCarte` driven: the page reads `lienDemande` from it too.
vi.mock('@/lib/pedagogie/question-libre', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/question-libre')>()),
  productionDeLaCarte,
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur }));
// The images of the card's captures, driven: no disk is read here (captures.test.ts judges the read).
vi.mock('@/lib/pedagogie/captures', () => ({ lireCaptures }));
// The index of the render, and the moment of the card read from it, driven.
vi.mock('@/lib/pedagogie/illustrations', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/illustrations')>()),
  lireIllustrations,
  momentDeLaCarte,
  MOMENT_DE_CARTE: TABLE,
}));
vi.mock('@/components/pedagogie/carte/carte-ecran', () => ({ CarteEcran: () => null }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not-found');
  },
  redirect: (href: string) => {
    throw new Error(`redirect:${href}`);
  },
}));

// Fiche 2 ter: the publication behind a getter, so a test can pass the five modules of `TOUS` (tous-publies.test-aide.ts)
// to the page's own guard ; null (the default) is the single source of parcours.ts, the real state.
const pub = vi.hoisted(() => ({ p: null as ReadonlySet<string> | null }));
vi.mock('@/lib/pedagogie/parcours', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/parcours')>();
  return {
    ...vrai,
    get PUBLICATION() {
      return pub.p ?? vrai.PUBLICATION;
    },
  };
});

import CartePage from '@/app/(pedagogie)/formation/[module]/[carte]/page';
import { TOUS } from '@/lib/pedagogie/tous-publies.test-aide';

const MODULE = MODULES[0] as string;
const ouvrir = () =>
  CartePage({ params: Promise.resolve({ module: MODULE, carte: 'carte-fictive' }) });

beforeEach(() => {
  rapporterErreur.mockReset();
  productionDeLaCarte.mockReset();
  momentDeLaCarte.mockReset();
  lireIllustrations.mockClear();
  for (const k of Object.keys(TABLE)) delete TABLE[k];
});

describe('la page d une carte', () => {
  it('sans une production exactement : refusee par la barriere d une carte refusee, rien de servi', async () => {
    productionDeLaCarte.mockReturnValue(null);
    await expect(ouvrir()).rejects.toThrow('formation.carte');
    expect(productionDeLaCarte).toHaveBeenCalledWith(MODULE, []);
    expect(rapporterErreur).toHaveBeenCalledTimes(1);
    expect(rapporterErreur.mock.calls[0]![0]).toBe('formation.carte');
    expect((rapporterErreur.mock.calls[0]![1] as Error).message).toBe('card-production');
  });

  it('avec une production : l ecran recoit sa cle, l empreinte de SON enonce et son rang', async () => {
    productionDeLaCarte.mockReturnValue({
      questionKey: 'module-fictif.production-fictive',
      enonce: 'Une consigne fictive.',
      indice: 2,
    });
    const page = (await ouvrir()) as unknown as {
      props: { children: { props: { question: unknown; etatQuestion: unknown } } };
    };
    expect(page.props.children.props.question).toEqual({
      questionKey: 'module-fictif.production-fictive',
      enonceVu: empreinteEnonce('Une consigne fictive.'),
      indice: 2,
      lien: false,
      // The token the page signed when it served the card.
      affichage: expect.stringMatching(/^a1\.\d+\./),
    });
    expect(page.props.children.props.etatQuestion).toBeUndefined();
    expect(rapporterErreur).not.toHaveBeenCalled();
  });

  it('le suivi de la lecture : mesure sauf refus, lu au seul endroit du defaut', async () => {
    productionDeLaCarte.mockReturnValue({
      questionKey: 'module-fictif.production-fictive',
      enonce: 'Une consigne fictive.',
      indice: 0,
    });
    const suivi = async () =>
      ((await ouvrir()) as unknown as { props: { children: { props: { suivi: unknown } } } }).props
        .children.props.suivi;
    try {
      defaut.refuse = false;
      expect(await suivi()).toBe(1);
      defaut.refuse = true;
      expect(await suivi()).toBe(0);
    } finally {
      defaut.refuse = false;
    }
  });

  it('la production de la carte 8 : l ecran recoit aussi le champ du lien de son graphique', async () => {
    const { CLE_TEST_DISPARITION } = await import('@/lib/pedagogie/question-libre');
    productionDeLaCarte.mockReturnValue({
      questionKey: CLE_TEST_DISPARITION,
      enonce: 'Une consigne fictive.',
      indice: 0,
    });
    const page = (await ouvrir()) as unknown as {
      props: { children: { props: { question: { lien?: unknown } } } };
    };
    expect(page.props.children.props.question.lien).toBe(true);
  });

  it('le moment de la carte, lu par son nom dans l index du rendu, passe a l ecran', async () => {
    productionDeLaCarte.mockReturnValue({
      questionKey: 'module-fictif.production-fictive',
      enonce: 'Une consigne fictive.',
      indice: 0,
    });
    const moment = {
      nom: 'carte-8',
      illustration: { fond: { clair: '/a-clair.webp', sombre: '/a-sombre.webp' }, calques: [] },
    };
    momentDeLaCarte.mockReturnValue(moment);
    TABLE[MODULE] = { 'carte-fictive': 'carte-8' };
    const page = (await ouvrir()) as unknown as {
      props: { children: { props: { moment: unknown } } };
    };
    expect(momentDeLaCarte).toHaveBeenCalledWith(IX, MODULE, 'carte-fictive');
    expect(page.props.children.props.moment).toBe(moment);
    expect(lireIllustrations).toHaveBeenCalledTimes(1);
  });

  it('les images des captures passent a l ecran, lues sur ce que le membre lit et sur la publication du jour', async () => {
    productionDeLaCarte.mockReturnValue({
      questionKey: 'module-fictif.production-fictive',
      enonce: 'Une consigne fictive.',
      indice: 0,
    });
    const captures = { '100000009_1': { src: '/a.webp', largeur: 1600, hauteur: 526 } };
    lireCaptures.mockClear();
    lireCaptures.mockResolvedValueOnce(captures);
    pub.p = TOUS;
    try {
      const page = (await ouvrir()) as unknown as {
        props: { children: { props: { captures: unknown } } };
      };
      expect(page.props.children.props.captures).toBe(captures);
    } finally {
      pub.p = null;
    }
    expect(lireCaptures.mock.calls).toEqual([[[], TOUS]]);
    expect(lireCaptures.mock.calls[0]![1]).toBe(TOUS);
  });

  it('une carte qui ne nomme aucun moment ne lit pas l index des images', async () => {
    productionDeLaCarte.mockReturnValue({
      questionKey: 'module-fictif.production-fictive',
      enonce: 'Une consigne fictive.',
      indice: 0,
    });
    await ouvrir();
    expect(lireIllustrations).not.toHaveBeenCalled();
    expect(momentDeLaCarte).toHaveBeenCalledWith(
      { entrees: [], versions: {} },
      MODULE,
      'carte-fictive',
    );
  });
});

describe('le module 1 seul', () => {
  it('la carte d un module non publie ne se lit pas par son adresse : 404 ; celle du module 1 se sert', async () => {
    productionDeLaCarte.mockReturnValue({
      questionKey: 'question-fictive',
      enonce: 'Enonce fictif ?',
      indice: null,
    });
    const ouvrirDans = (module: string) =>
      CartePage({ params: Promise.resolve({ module, carte: 'carte-fictive' }) });
    await expect(ouvrirDans(MODULE)).resolves.toBeTruthy();
    for (const m of MODULES.slice(1)) await expect(ouvrirDans(m)).rejects.toThrow('not-found');
  });

  // The guard reads `PUBLICATION`, the one value the fakes of the screen tests
  // pass ; `chainePubliee()` without argument read the local binding of parcours.ts, out of reach of any fake.
  it('la garde lit PUBLICATION : sous les cinq modules du faux, la carte du module 2 se sert ; dans l etat reel, 404', async () => {
    productionDeLaCarte.mockReturnValue({
      questionKey: 'question-fictive',
      enonce: 'Enonce fictif ?',
      indice: null,
    });
    const module2 = [...TOUS][1]!;
    const ouvrir2 = () =>
      CartePage({ params: Promise.resolve({ module: module2, carte: 'carte-fictive' }) });
    pub.p = TOUS;
    try {
      await expect(ouvrir2()).resolves.toBeTruthy();
    } finally {
      pub.p = null;
    }
    await expect(ouvrir2()).rejects.toThrow('not-found');
  });
});
