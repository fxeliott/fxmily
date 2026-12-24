// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { lireCarte, sansCorriges } from '@/lib/pedagogie/lecon/schema';
import { carteDEssai } from '@/lib/pedagogie/scene.test-aide';

vi.mock('@/app/(pedagogie)/formation/actions', () => ({ deposerProductionAction: vi.fn() }));
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));
const { garderMoment, jeu } = vi.hoisted(() => ({
  garderMoment: vi.fn(),
  // What the actor of the test does: read at each call, so a test sets only what it looks at.
  jeu: { ms: 0, etat: [] as unknown[], juge: null as null | { bon: boolean; dit: string }, kit: null as never }, // prettier-ignore
}));
vi.mock('./garder', async (vrai) => ({ ...(await vrai<object>()), garderMoment }));
vi.mock('./acteurs', () => ({
  ACTEURS_DE_SCENE: {
    lumieres: async () => ({
      acteur: (kit: never) => {
        jeu.kit = kit;
        return {
          etat: (m: string, p: Record<string, unknown>) => {
            jeu.etat.push([m, p]);
            return p['entree'] ? undefined : jeu.ms;
          },
          juge: () => jeu.juge,
          peins: () => undefined,
        };
      },
    }),
  },
}));

import { BrouillonsDuMembre } from '../brouillon-onglet';
import { CarteLecon } from '../carte/carte-lecon';
import type { Kit } from './kit';

/** A card that uses what a moment offers beyond one gesture. Fictitious words, a gardener: no word of a real card. */
const m = (id: string, ...l: string[]) => `::: moment id=${id}\n${l.join('\n')}\n:::`;
const CARTE = [
  '::: scene acteur=essai\nCinq lampes.\n@gardes {"cru": [0, 5], "cartes": [0, 7, 3]}\n:::',
  m('serie', '@enchaine', '@pas sait', '# Combien arroses-tu ?', '@touche Je sais', '@touche Je bloque', '@pas litres [sait 1]', '# Combien de litres ?', '@touche Un', '@touche Deux', '@pas jour', '# Quel jour ?', '@touche Demain', '@touche Ce soir | **Bien.**'),
  'Le cours partagé des trois questions.',
  m('secs', '# Jours secs ?', '@nombre min=0 max=20 depart=3 jours | Ton estimation', '@vrai 9 | **Neuf.**', '@suite Voir'),
  m('choix', '# Lequel ?', '@option Celui-ci | **Non.**', '@juste Celui-là | **Oui.**', '@source Avant. | Après.'),
  m('range', '# Où ?', '@case Ici', '@case Là', '@item 1 La pelle | **Ici.**', '@item 2 Le seau | **Là.**'),
  m('fiche', '# Ta récolte', '@champ Ton plan | Écrit | Pas écrit', '@champ {sait} Arrosage | Je savais | Je bloquais'),
  m('retour', '# Relis-la.', '@garde Plan {fiche.1}.', '@garde [fiche.1 2] À écrire avant.'),
  m('ecrit', '# Écris-la.'),
  '::: question-libre id=ta-regle\nQuelle règle fictive ?\n:::',
].join('\n\n'); // prettier-ignore

const ecran = (props: object = {}) => {
  const noeuds = sansCorriges(lireCarte(carteDEssai(CARTE)));
  return (
    <BrouillonsDuMembre nom="membre-fictif">
      <CarteLecon
        numero={2}
        total={9}
        titre="Carte fictive"
        videoId="900000001"
        noeuds={noeuds}
        faites={[true]}
        cleUnite="module-fictif.carte.fictive"
        production={{
          indice: noeuds.findIndex((n) => n.nature === 'bloc' && n.bloc.type === 'question-libre'),
          cle: 'module-fictif.ta-regle',
        }}
        envoyer={vi.fn(async () => ({ niveau: 'none' as const }))}
        {...props}
      />
    </BrouillonsDuMembre>
  );
};

/** The clock of the page in the hand of the test: `passe` plays so many milliseconds. */
let t = 0;
let images: FrameRequestCallback[] = [];
let calme = false;
const passe = async (ms: number) => {
  await act(async () => {
    for (const fin = t + ms; t < fin; ) {
      t = Math.min(fin, t + 50);
      const l = images;
      images = [];
      for (const f of l) f(t);
      await Promise.resolve();
    }
  });
};
beforeEach(() => {
  t = 0;
  images = [];
  calme = false;
  Object.assign(jeu, { ms: 0, etat: [], juge: null });
  garderMoment.mockReset();
  window.sessionStorage.clear();
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => (images = []));
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: calme && q.includes('reduce') }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const ouvre = async (props: object = {}) => {
  render(ecran(props));
  await passe(100);
};
const mots = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/gu, ' ').trim();
const la = () => document.querySelector<HTMLElement>('.fx-scene-moment[data-la]')!;
const titre = () => mots(la().querySelector('[data-titre]'));
const verdict = () => mots(la().querySelector('[role="status"]'));
const principal = () => la().querySelector<HTMLButtonElement>('.fx-scene-principal')!;
const clic = async (s: string, i = 0) => {
  await act(async () => {
    fireEvent.click(la().querySelectorAll(s)[i]!);
  });
};
const suite = async () => {
  await clic('.fx-scene-principal');
  await passe(100);
};
const choisir = (i: number) => clic('.fx-scene-choix button', i);
const segment = () =>
  [...document.querySelectorAll<HTMLElement>('.fx-scene-segs > *')].map((e) =>
    Number(e.style.getPropertyValue('--p') || 0),
  );
/** To a moment, by the shortest answers. */
const jusqua = async (id: 'secs' | 'choix' | 'range' | 'fiche', props: object = {}) => {
  await ouvre(props);
  for (const i of [1, 0]) {
    await choisir(i);
    await suite();
  }
  if (id === 'secs') return;
  await suite();
  await suite();
  if (id === 'choix') return;
  await choisir(1);
  await suite();
  if (id === 'range') return;
  await clic('.fx-scene-cases button', 0);
  await suite();
  await clic('.fx-scene-cases button', 1);
  await suite();
};

describe('plusieurs questions dans un seul moment', () => {
  it('la suivante vient seule apres le temps de lire, la barre avance un peu, le focus va a son titre', async () => {
    await ouvre();
    expect(la().querySelector('.fx-scene-avant')).toBeNull();
    await choisir(0);
    await passe(500);
    expect(titre()).toBe('Combien arroses-tu ?');
    await passe(1500);
    expect(titre()).toBe('Combien de litres ?');
    expect(document.activeElement).toBe(la().querySelector('[data-titre]'));
    await passe(800);
    expect(segment()[0]).toBeCloseTo(1 / 3, 5);
    expect(jeu.etat.at(-1)).toEqual(['serie', { entree: true, avant: 'serie', pas: 'litres', rang: 1, juste: false }]); // prettier-ignore
  });

  it('« Revenir » rend la question d avant et sa reponse ; un pas qui ne tient plus est saute', async () => {
    await ouvre();
    await choisir(0);
    await suite();
    expect(titre()).toBe('Combien de litres ?');
    await clic('.fx-scene-avant');
    await passe(100);
    expect(titre()).toBe('Combien arroses-tu ?');
    expect(mots(la().querySelector('[aria-pressed="true"]'))).toBe('Je sais');
    await choisir(1);
    await suite();
    expect(titre()).toBe('Quel jour ?');
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(titre()).toBe('Combien arroses-tu ?');
  });

  it('un rechargement rend le pas atteint', async () => {
    await ouvre();
    await choisir(1);
    await suite();
    cleanup();
    await ouvre();
    expect(titre()).toBe('Quel jour ?');
  });

  it('sans script, toutes ses questions se lisent, et son cours une seule fois', () => {
    const page = document.createElement('div');
    page.innerHTML = renderToString(ecran());
    page.querySelectorAll('script').forEach((s) => s.remove());
    for (const x of [
      'Combien arroses-tu',
      'Combien de litres',
      'Quel jour',
      'Je bloque',
      '9 jours. Neuf.',
    ])
      expect(mots(page)).toContain(x);
    expect(mots(page).split('Le cours partagé des trois questions.')).toHaveLength(2);
    expect(page.querySelectorAll('h1')).toHaveLength(1);
    // An answer nobody has given is never written as a name between braces.
    expect(mots(page)).toContain('À écrire avant.');
    expect(mots(page)).not.toContain('{');
  });
});

describe('un resultat se dit apres son image', () => {
  it('ni marque, ni mot, ni suite pendant qu elle joue ; puis tout', async () => {
    await jusqua('choix');
    jeu.ms = 1200;
    await choisir(1);
    await passe(1000);
    expect([verdict(), la().querySelector('.fx-scene-marque'), principal().disabled]).toEqual(['', null, true]); // prettier-ignore
    expect(mots(la().querySelector('.fx-scene-source'))).toBe('Avant.');
    await passe(400);
    expect(verdict()).toBe('Oui.');
    expect(la().querySelector('.fx-scene-marque')).not.toBeNull();
    expect(principal().disabled).toBe(false);
    expect(mots(la().querySelector('.fx-scene-source'))).toBe('Après.');
  });

  it('une autre reponse pendant l image : seule la derniere se dit', async () => {
    await jusqua('choix');
    jeu.ms = 1200;
    await choisir(1);
    await passe(1000);
    await choisir(0);
    await passe(400);
    expect(verdict()).toBe('');
    await passe(1000);
    expect(verdict()).toBe('Non.');
    expect(principal().disabled).toBe(true);
  });

  it('en mouvement reduit, tout de suite ; le temps de lire, lui, reste entier', async () => {
    calme = true;
    await jusqua('range');
    jeu.ms = 1200;
    await clic('.fx-scene-cases button', 0);
    await passe(100);
    expect(verdict()).toBe('Ici.');
    await passe(700);
    expect(mots(la().querySelector('.fx-scene-item'))).toBe('La pelle');
    await passe(400);
    expect(mots(la().querySelector('.fx-scene-item'))).toBe('Le seau');
  });
});

describe('ranger, et le temps de lire', () => {
  it('la chose rangee reste, « Suivant » passe a la prochaine ; ses cases ne repondent pas entre temps', async () => {
    await jusqua('range');
    expect(principal().disabled).toBe(true);
    await clic('.fx-scene-cases button', 0);
    expect(mots(la().querySelector('.fx-scene-item'))).toBe('La pelle');
    expect(mots(principal())).toBe(COPY['scene.suivant']);
    await clic('.fx-scene-cases button', 1);
    expect(verdict()).toBe('Ici.');
    await suite();
    expect(mots(la().querySelector('.fx-scene-item'))).toBe('Le seau');
    // Read, the reason stays until his next answer.
    expect(verdict()).toBe('Ici.');
  });
});

describe('le nombre vrai', () => {
  it('prend la place du sien quand il avance, les deux restent dits, puis il avance vraiment', async () => {
    await jusqua('secs');
    fireEvent.change(la().querySelector('input')!, { target: { value: '4' } });
    expect(mots(principal())).toBe('Voir');
    jeu.ms = 800;
    await suite();
    expect(jeu.etat.at(-1)).toEqual(['secs', { valeur: 4, vrai: 9 }]);
    expect(titre()).toBe('Jours secs ?');
    expect(mots(la().querySelector('.fx-scene-val'))).toBe('4');
    act(() => (jeu.kit as unknown as Kit).chiffre(7));
    expect(mots(la().querySelector('.fx-scene-val'))).toBe('7');
    await passe(900);
    expect(mots(la().querySelector('.fx-scene-val'))).toBe('9');
    expect(mots(la().querySelector('.fx-scene-estime'))).toBe('Tu avais dit 4.');
    expect(verdict()).toBe('Neuf.');
    // A reload gives back the true one, his own, and why.
    cleanup();
    await ouvre();
    expect([mots(la().querySelector('.fx-scene-val')), verdict()]).toEqual(['9', 'Neuf.']);
    expect(jeu.etat.at(-1)).toMatchObject(['secs', { entree: true, valeur: 4, vrai: 9 }]);
    expect(mots(principal())).toBe(COPY['scene.continuer']);
    await suite();
    expect(titre()).toBe('Lequel ?');
  });
});

describe('la fiche', () => {
  const ici = () => la().querySelector<HTMLElement>('.fx-scene-fiche [data-ici]')!;
  it('une question a la fois, deja remplie de ce qu il a dit, corrigeable', async () => {
    await jusqua('fiche');
    expect([...la().querySelectorAll('.fx-scene-dites button')].map(mots)).toEqual(['Je bloquais']);
    expect(mots(ici().querySelector('legend'))).toBe('Ton plan');
    expect(la().querySelectorAll('.fx-scene-fiche fieldset:not([inert])')).toHaveLength(1);
    await clic('.fx-scene-fiche [data-ici] button', 1);
    // Both known: each answer beside its question, nothing to write. The keyboard stands on the block.
    expect([...la().querySelectorAll('.fx-scene-dites button')].map(mots)).toEqual(['Ton planPas écrit', 'ArrosageJe bloquais']); // prettier-ignore
    expect(la().querySelector('input')).toBeNull();
    expect(document.activeElement).toBe(ici());
    expect(principal().disabled).toBe(false);
    await clic('.fx-scene-dites button', 1);
    expect(mots(ici().querySelector('legend'))).toBe('Arrosage');
    await clic('.fx-scene-fiche [data-ici] button', 0);
    expect([...la().querySelectorAll('.fx-scene-dites button')].map(mots)).toEqual(['Ton planPas écrit', 'ArrosageJe savais']); // prettier-ignore
  });

  it('l acteur dit que ses reponses ne vont pas ensemble : il corrige avant d avancer', async () => {
    await jusqua('fiche');
    jeu.juge = { bon: false, dit: '**Rien d écrit.** Et tenu ?' };
    await clic('.fx-scene-fiche [data-ici] button', 1);
    expect(verdict()).toBe('Rien d écrit. Et tenu ?');
    expect(principal().disabled).toBe(true);
    jeu.juge = { bon: true, dit: '**Cohérent.**' };
    await clic('.fx-scene-dites button', 0);
    await clic('.fx-scene-fiche [data-ici] button', 0);
    expect(verdict()).toBe('Cohérent.');
    expect(principal().disabled).toBe(false);
  });
});

describe('garder ses gestes', () => {
  it('repasser un moment sans rien y changer ne garde rien de plus ; y changer sa reponse, si', async () => {
    await jusqua('choix');
    expect(garderMoment).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await passe(100);
    expect(titre()).toBe('Jours secs ?');
    await suite();
    expect(titre()).toBe('Lequel ?');
    expect(garderMoment).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await passe(100);
    await choisir(1);
    await suite();
    expect(garderMoment).toHaveBeenLastCalledWith({
      carte: 'module-fictif.carte.fictive',
      moment: 'serie',
      valeurs: { sait: 1, jour: 1 },
    });
  });

  it('a chaque moment passe, sous leur nom', async () => {
    await jusqua('fiche');
    act(() => (jeu.kit as unknown as Kit).garde('cru', 3));
    await clic('.fx-scene-fiche [data-ici] button', 1);
    await suite();
    const carte = 'module-fictif.carte.fictive';
    expect(garderMoment.mock.calls.map(([g]) => g)).toEqual([
      { carte, moment: 'serie', valeurs: { sait: 1, jour: 0 } },
      { carte, moment: 'secs', valeurs: { secs: 3 } },
      { carte, moment: 'choix', valeurs: { choix: 1 } },
      { carte, moment: 'range', valeurs: { range: [0, 1] } },
      { carte, moment: 'fiche', valeurs: { fiche: [1, 1], cru: 3 } },
    ]);
    expect(mots(la().querySelector('.fx-scene-regle'))).toBe('Plan Pas écrit. À écrire avant.');
  });

  it('l acteur garde une liste : elle part, et ce qu il en fait ensuite ne la change pas', async () => {
    await jusqua('secs');
    const { garde } = jeu.kit as unknown as Kit;
    const sienne = [6, 1];
    act(() => garde('cartes', sienne));
    sienne.push(3);
    act(() => garde('cartes', sienne));
    sienne.length = 0;
    // The true number first, then the next moment.
    await suite();
    await suite();
    expect(garderMoment).toHaveBeenLastCalledWith({
      carte: 'module-fictif.carte.fictive',
      moment: 'secs',
      valeurs: { secs: 3, cartes: [6, 1, 3] },
    });
  });

  it('rouverte un autre jour, elle ne redit que ce qui change', async () => {
    await ouvre({ gestes: { sait: 1, jour: 0, secs: 3 } });
    expect(titre()).toBe('Lequel ?');
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await passe(100);
    await choisir(1);
    await suite();
    expect(garderMoment.mock.calls.map(([g]) => (g as { valeurs: unknown }).valeurs)).toEqual([
      { sait: 1, jour: 1 },
    ]);
  });

  it('un envoi qui casse ne retient pas la carte', async () => {
    garderMoment.mockImplementation(() => {
      throw new Error('reseau coupe');
    });
    await jusqua('choix');
    expect(titre()).toBe('Lequel ?');
    expect(garderMoment).toHaveBeenCalledTimes(2);
  });

  it('rouverte un autre jour, elle s ouvre sur la premiere question qui attend encore, ses reponses avant elle', async () => {
    await ouvre({ gestes: { sait: 1, jour: 9, choix: 1 } });
    expect(titre()).toBe('Quel jour ?');
    expect(la().querySelector('[aria-pressed="true"]')).toBeNull();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await passe(100);
    expect(titre()).toBe('Combien arroses-tu ?');
    expect(mots(la().querySelector('[aria-pressed="true"]'))).toBe('Je bloque');
  });
});

describe('un acteur qui n arrive pas', () => {
  it('laisse la carte entiere : ses mots, ses gestes, sa suite', async () => {
    const { ACTEURS_DE_SCENE } = await import('./acteurs');
    const vrai = ACTEURS_DE_SCENE.lumieres;
    ACTEURS_DE_SCENE.lumieres = () => Promise.reject(new Error('fichier absent'));
    await jusqua('fiche');
    ACTEURS_DE_SCENE.lumieres = vrai;
    expect(titre()).toBe('Ta récolte');
  });
});
