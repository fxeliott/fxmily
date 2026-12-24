// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY, typographier, type CleCopy } from '@/lib/pedagogie/copy';
import { epreuveInventee } from '@/lib/pedagogie/epreuve/epreuve.test-aide';
import {
  jouer,
  passageNeuf,
  rejouer,
  type Acte,
  type ActeGarde,
  type Tirage,
} from '@/lib/pedagogie/epreuve/regles';
import type { FinDeLEpreuve } from '@/lib/pedagogie/epreuve/fin';
import { vueDuMatin, vueDuPassage } from '@/lib/pedagogie/epreuve/vue';

/**
 * The screens of the exam against the real rules, without an image (no canvas here): what each touch sends, under which rank,
 * and what a lost send, a second click or a page left behind may do. Invented markets.
 */
const h = vi.hoisted(() => ({ envoi: vi.fn(), refresh: vi.fn() }));
vi.mock('@/app/(pedagogie)/formation/epreuve/actions', () => ({ jouerEpreuveAction: h.envoi }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  tenterTestAction: vi.fn(),
  expliquerErreurAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));

const { EpreuveEnScene } = await import('./epreuve-en-scene');
const { EpreuveFinie } = await import('./epreuve-finie');
const { ecarterLesNoms } = await import('./scene/epreuve');

const E = epreuveInventee();
const T: Tirage = { matins: [E.matins[2]!, E.matins[0]!], instant: E.instants[0]! };
let actes: ActeGarde[] = [];
const vue = () => vueDuPassage(rejouer(actes, T)!.passage, T, 0, actes.length);
/** The server of the test: the rank decides, as the true one. */
const serveur = async (e: { rang: number; acte: Acte }) => {
  let chemin: unknown = [];
  if (e.rang === actes.length) {
    const p = rejouer(actes, T)?.passage ?? passageNeuf();
    const c = jouer(p, e.acte, T);
    if (!c) return { ok: false, error: 'invalid_input' };
    actes = [...actes, e.acte];
    chemin = c;
  }
  return { ok: true, vue: vue(), chemin, fin: null };
};
const mot = (cle: CleCopy) => typographier(COPY[cle]);
/** Read with its French spaces, as written. */
const dit = (cle: CleCopy) => screen.queryByText(mot(cle), { normalizer: (x) => x });
const attendre = (cle: CleCopy) => vi.waitFor(() => expect(dit(cle)).not.toBeNull(), { timeout: 4000 }); // prettier-ignore
const bouton = (cle: CleCopy) =>
  screen.getByRole('button', { name: (n) => n.startsWith(mot(cle)) });
const touche = async (e: HTMLElement) => {
  await act(async () => {
    fireEvent.click(e, { detail: 1 });
    await Promise.resolve();
  });
};
const ouvrir = (o: { risque?: number | null } = {}) =>
  render(
    <EpreuveEnScene
      module="independance-education.test-de-notion"
      slug="independance-education"
      numero={1}
      membre="membre-fictif"
      questions={null}
      vue={vue()}
      fin={null}
      repasser={false}
      risque={o.risque === undefined ? 1 : o.risque}
      revisionsActives
      sortie="/formation"
      suite="/formation/fin/independance-education"
    />,
  );
const PLAN: Acte = { type: 'plan', plan: { sens: 'achat', ligne: T.matins[0].bougies[31]![3] + 400, stop: T.matins[0].bougies[31]![3] + 200, risque: 1, heure: 13 } }; // prettier-ignore
const AVANT: ActeGarde[] = [
  { type: 'questions', serie: '00000000-0000-4000-8000-000000000001' },
  { type: 'lecture', lit: 'monte', certitude: 'certain' },
  { type: 'cherche', quoi: 'si-ca-continue' },
];
const envoyes = () => h.envoi.mock.calls.map(([e]) => [e.rang, e.acte.geste ?? e.acte.type]);

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  h.envoi.mockImplementation(serveur);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(cleanup);

describe('du seuil au plan', () => {
  it('le seuil, le souffle, sa lecture : un acte par reponse, sous le rang qu il a vu', async () => {
    actes = AVANT.slice(0, 1);
    ouvrir();
    await touche(bouton('entree.commencer'));
    await attendre('epreuve.souffle');
    await touche(bouton('epreuve.souffle.ouvrir'));
    await touche(bouton('epreuve.lit.monte'));
    expect(h.envoi).not.toHaveBeenCalled();
    await act(async () => void fireEvent.click(bouton('certitude.plutot'), { detail: 0 }));
    await attendre('epreuve.cherche');
    expect(h.envoi.mock.calls[0]![0]).toEqual({
      module: 'independance-education',
      passage: 0,
      rang: 1,
      acte: { type: 'lecture', lit: 'monte', certitude: 'plutot' },
    });
  });

  it('au-dela de deux fois ce qu il a vu, l ecran le dit, puis le laisse faire', async () => {
    actes = [...AVANT];
    ouvrir();
    await touche(bouton('etape.continuer'));
    const ligne = screen.getByRole('slider', { name: mot('epreuve.endroit.nom') });
    for (let i = 0; i < 11; i++) fireEvent.keyDown(ligne, { key: 'PageUp' });
    expect(dit('epreuve.loin')).toBeNull();
    for (let i = 0; i < 4; i++) fireEvent.keyDown(ligne, { key: 'PageUp' });
    expect(dit('epreuve.loin')).not.toBeNull();
    expect(screen.queryByRole('button', { name: mot('etape.continuer') })).toBeNull();
    await touche(bouton('epreuve.loin.garder'));
    await touche(bouton('epreuve.vente'));
    expect((bouton('etape.continuer') as HTMLButtonElement).disabled).toBe(false);
    // Moved again, still out of reach: said again.
    fireEvent.keyDown(ligne, { key: 'PageUp' });
    expect(dit('epreuve.loin')).not.toBeNull();
  });

  it('son risque de la carte est repris, jamais redemande ; sans lui, il est demande', async () => {
    for (const [risque, cle] of [
      [1, 'epreuve.risque.changer'],
      [null, 'epreuve.risque.quoi'],
    ] as const) {
      // prettier-ignore
      actes = [...AVANT];
      sessionStorage.clear();
      ouvrir({ risque });
      await touche(bouton('etape.continuer'));
      await touche(bouton('epreuve.achat'));
      await touche(bouton('etape.continuer'));
      expect(dit(cle)).not.toBeNull();
      expect((bouton('etape.continuer') as HTMLButtonElement).disabled).toBe(risque === null);
      cleanup();
    }
  });

  it('le brouillon de son plan survit a un rechargement ; rien ne part avant la seance', async () => {
    actes = [...AVANT];
    ouvrir();
    await touche(bouton('etape.continuer'));
    await touche(bouton('epreuve.vente'));
    cleanup();
    ouvrir();
    await touche(bouton('etape.continuer'));
    expect(bouton('epreuve.vente').getAttribute('aria-pressed')).toBe('true');
    expect(h.envoi).not.toHaveBeenCalled();
  });
});

describe('le lendemain, et les matins sans rien a decider', () => {
  const fin = (o: Partial<FinDeLEpreuve> = {}): FinDeLEpreuve => ({
    reussie: false,
    matins: [],
    rayons: [],
    instant: { nom: 'un marché inventé', tenu: false, range: false, juste: 'bonne-plan' },
    objectifs: [{ id: 'o', texte: 'Un objectif inventé.', acquis: false, questions: [], gestes: [{ geste: 'matin', tenu: false }] }], // prettier-ignore
    reprises: [{ href: '/formation/x', carte: 'Une carte inventée', quoi: 3, seconde: null, video: null }], // prettier-ignore
    corrections: [],
    ...o,
  });
  const rien = { nom: 'un marché inventé', vue: vueDuMatin(T.matins[0].bougies, 0, (PLAN as Extract<Acte, { type: 'plan' }>).plan, null), ecart: null, rien: true, gagne: null, dit: 'suivi' } as const; // prettier-ignore

  it('sa fin d hier d abord, puis « Repasser » : les questions neuves, son matin, et plus rien d hier', async () => {
    const items = [{ id: 'cas-1', enonce: 'Une question neuve, inventée ?', options: ['Un', 'Deux', 'Trois'] }]; // prettier-ignore
    const lu = (p: Partial<Parameters<typeof EpreuveEnScene>[0]>) => (
      <EpreuveEnScene
        module="independance-education.test-de-notion"
        slug="independance-education"
        numero={1}
        membre="membre-fictif"
        questions={null}
        vue={null}
        fin={null}
        repasser={false}
        risque={1}
        revisionsActives
        sortie="/formation"
        suite="/formation/fin/independance-education"
        {...p}
      />
    );
    const { rerender, container } = render(
      lu({ questions: { items }, fin: fin(), repasser: true }),
    );
    expect(container.textContent).toContain('Une carte inventée');
    expect(container.textContent).toContain(mot('epreuve.reprises.source.ouverte'));
    expect(container.textContent).not.toContain('Une question neuve');
    await touche(bouton('epreuve.repasser'));
    expect(container.textContent).toContain('Une question neuve');
    expect(container.textContent).not.toContain('Une carte inventée');
    // Sealed: the page read again gives the morning of the second passage.
    actes = AVANT.slice(0, 1);
    rerender(lu({ vue: vueDuPassage(rejouer(actes, T)!.passage, T, 1, 1) }));
    await attendre('epreuve.souffle');
    expect(container.textContent).not.toContain('Une carte inventée');
  });

  it('ses reponses corrigees refermees, l image reprend sa place : relue une fois la salle partie', async () => {
    const lues: number[] = [];
    const regie = { pose: vi.fn(), mesurer: () => lues.push(document.querySelectorAll('.fx-q-ecran').length) }; // prettier-ignore
    const corrigee = { itemId: 'cas-1', enonce: 'Une question inventée ?', options: ['Un', 'Deux'], choix: 0, reussie: false, reponse: 'Deux', explication: 'Parce que, inventé.' }; // prettier-ignore
    render(
      <EpreuveFinie
        fin={fin({ corrections: [corrigee] as never })}
        regie={regie as never}
        numero={1}
        repasser={null}
        revisionsActives
        suite="/formation"
        dejaVue
        revoir={() => {}}
      />,
    );
    await touche(bouton('epreuve.corrigees'));
    expect(document.querySelectorAll('.fx-q-ecran').length).toBeGreaterThan(0);
    const avant = lues.length;
    await touche(document.querySelector<HTMLElement>('.fx-salle .fx-scene-sortir')!);
    expect(lues.slice(avant)).toEqual([0]);
  });

  it('un matin sans rien a decider n est dit ni suivi, ni ecarte ; deux, il en faut un autre', async () => {
    const vu = (dejaVue: boolean, f: FinDeLEpreuve) =>
      render(
        <EpreuveFinie
          fin={f}
          regie={null}
          numero={1}
          repasser={null}
          revisionsActives
          suite="/formation"
          dejaVue={dejaVue}
          revoir={() => {}}
        />,
      ).container.textContent;
    const matin = vu(false, fin({ matins: [rien, rien] }));
    expect(matin).toContain(mot('epreuve.fin.rien'));
    expect(matin).not.toContain(mot('epreuve.fin.suivi'));
    expect(matin).not.toContain(mot('epreuve.fin.ecart'));
    cleanup();
    const bout = vu(true, fin({ matins: [rien, rien], reprises: [] }));
    expect(bout).toContain(mot('epreuve.reprises.matin'));
    expect(bout).toContain(mot('epreuve.reprises.source'));
    expect(bout).not.toContain(mot('epreuve.reprises.minute'));
    expect(bout).not.toContain(mot('epreuve.reprises.un'));
  });
});

describe('la seance', () => {
  const enSeance = async () => {
    actes = [...AVANT, PLAN];
    ouvrir();
    await touche(bouton('etape.continuer'));
  };

  it('trois clics avant la reponse : un seul acte', async () => {
    await enSeance();
    const b = bouton('epreuve.geste.attend');
    await act(async () => {
      for (let i = 0; i < 3; i++) fireEvent.click(b, { detail: 1 });
      await Promise.resolve();
    });
    expect(envoyes()).toEqual([[4, 'attend']]);
  });

  it('perdu en route : dit, garde, et renvoye sous le meme rang', async () => {
    await enSeance();
    h.envoi.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await touche(bouton('epreuve.geste.attend'));
    expect(screen.getByRole('alert').textContent).toContain(mot('epreuve.retenue'));
    await touche(bouton('carte.question.reessayer'));
    expect(envoyes()).toEqual([[4, 'attend'], [4, 'attend']]); // prettier-ignore
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('une page laissee en arriere : l acte refuse par son rang rend l etat garde', async () => {
    await enSeance();
    const { passage } = rejouer(actes, T)!;
    jouer(passage, { type: 'geste', geste: 'vend' }, T);
    // Another tab has gone in meanwhile.
    actes = [...actes, { type: 'geste', geste: 'vend' }];
    await touche(bouton('epreuve.geste.attend'));
    expect(actes).toHaveLength(5);
    expect(screen.queryByRole('button', { name: mot('epreuve.geste.attend') })).toBeNull();
  });

  it('jamais un prix a venir dans la page', async () => {
    await enSeance();
    for (const b of T.matins[0].bougies.slice(32))
      expect(document.body.innerHTML).not.toContain(b.slice(0, 4).join(','));
    expect(document.body.textContent).not.toContain(T.matins[0].nom);
  });
});

describe('les noms poses sur l image', () => {
  it('trop proches, ils s ecartent de leur vraie hauteur, un nom sur deux lignes compris ; loin, ils ne bougent pas', () => {
    const noms = [{ y: 100, h: 29 }, { y: 112, h: 15 }, { y: 240, h: 15 }]; // prettier-ignore
    ecarterLesNoms(noms, 1);
    expect(noms[1]!.y - noms[0]!.y).toBeCloseTo(28);
    expect(noms[1]!.y + noms[0]!.y).toBeCloseTo(212);
    expect(noms[2]!.y).toBe(240);
    const trois = [{ y: 100, h: 29 }, { y: 100, h: 29 }, { y: 101, h: 15 }]; // prettier-ignore
    ecarterLesNoms(trois, 1);
    expect(trois[1]!.y - trois[0]!.y).toBeGreaterThan(29);
    expect(trois[2]!.y - trois[1]!.y).toBeGreaterThan(22);
  });
});
