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
const g = vi.hoisted(() => ({
  etat: '',
  lecteurs: new Set<() => void>(),
  garderMoment: vi.fn(),
  arrive: [] as unknown[],
  /** The file of the actor cannot be read ; the kit the engine handed him ; what he does when a moment opens. */
  coupe: false,
  kit: null as unknown as { garde: (k: string, v: number) => void; pret: (oui: boolean) => void },
  entre: () => undefined as void,
}));
vi.mock('./garder', () => ({
  garderMoment: g.garderMoment,
  reprendreGestes: () => undefined,
  ouEnEst: () => g.etat,
  suivreLesCartes: (f: () => void) => {
    g.lecteurs.add(f);
    return () => g.lecteurs.delete(f);
  },
}));
vi.mock('./acteurs', () => ({
  ACTEURS_DE_SCENE: {
    lumieres: async () => {
      if (g.coupe) throw new Error('fichier absent');
      return {
        acteur: (kit: typeof g.kit) => {
          g.kit = kit;
          return {
            etat: () => g.entre(),
            arrive: (...a: unknown[]) => g.arrive.push(a),
            peins: () => undefined,
            vivant: true,
          };
        },
      };
    },
  },
}));

import { BrouillonsDuMembre } from '../brouillon-onglet';
import { CarteLecon } from '../carte/carte-lecon';
import { ReponseNonEnregistree, type IssueEnvoi } from '../carte/envoi';
import { PhraseEnAttente } from '../phrase-en-attente';

/** A card crossed by the hand, as a member plays it. Fictitious words, a gardener. */
const m = (id: string, ...l: string[]) => `::: moment id=${id}\n${l.join('\n')}\n:::`;
const CARTE = [
  '::: scene acteur=essai\nUn jardin.\n:::',
  m('debut', '# Le jardin', 'Regarde ton stop.'),
  m(
    'range',
    '# Où ?',
    '@case Ici',
    '@case Là',
    '@item 1 La pelle | **Ici.**',
    '@item 2 Le seau | **Là.**',
  ),
  m('fiche', '# Ta récolte', '@champ Ton plan | Écrit | Pas écrit', '@champ Qui | Moi | Lui'),
  'Un cours qui parle de lot.',
  '::: question-libre id=ta-regle\nQuelle règle fictive ?\n:::',
  '::: corrige id=ta-regle\nUne réponse fictive.\n- Un.\n- Deux.\n- Trois.\n:::',
  m('fin', '# À toi.'),
].join('\n\n');
/** Two gestures of the hand, the second one at the last moment. */
const DEUX = [
  '::: scene acteur=essai\nUn jardin.\n@gardes {"graines": [1, 1], "jours": [1, 1]}\n:::',
  m('semer', '# Sème.', '@scene Touche la terre.', '@laisse graines'),
  '::: question-libre id=ta-regle\nQuelle règle fictive ?\n:::',
  '::: corrige id=ta-regle\nUne réponse fictive.\n- Un.\n- Deux.\n- Trois.\n:::',
  m('fin', '# Chaque jour.', '@scene Pose un jour.', '@laisse jours'),
].join('\n\n');
const envoyer = vi.fn(async (_texte: string): Promise<IssueEnvoi> => ({ niveau: 'none' }));
const onFaite = vi.fn();
const ecran = (
  { cle = 'module-fictif.ta-regle', ...props }: { cle?: string; [nom: string]: unknown } = {},
  faite = false,
  texte = CARTE,
) => {
  const noeuds = faite
    ? lireCarte(carteDEssai(texte))
    : sansCorriges(lireCarte(carteDEssai(texte)));
  return (
    <BrouillonsDuMembre nom="membre-fictif">
      <CarteLecon
        numero={2}
        total={9}
        titre="Carte fictive"
        videoId={null}
        noeuds={noeuds}
        faites={[true]}
        cleUnite="module-fictif.carte.fictive"
        suivante={{ titre: 'La suivante', href: '/suivante' }}
        production={{
          indice: noeuds.findIndex((n) => n.nature === 'bloc' && n.bloc.type === 'question-libre'),
          cle,
        }}
        envoyer={envoyer}
        faite={faite}
        onFaite={onFaite}
        {...props}
      />
    </BrouillonsDuMembre>
  );
};
let t = 0;
let images: FrameRequestCallback[] = [];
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
const mots = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/gu, ' ').trim();
const la = () => document.querySelector<HTMLElement>('.fx-scene-moment[data-la]')!;
const clic = async (s: string, i = 0) =>
  act(async () => {
    fireEvent.click(la().querySelectorAll(s)[i]!);
  });
const suite = async () => {
  await clic('.fx-scene-principal');
  await passe(100);
};
const dire = async (etat: string) =>
  act(async () => {
    g.etat = etat;
    g.lecteurs.forEach((f) => f());
  });
const jusquaLaFiche = async () => {
  await suite();
  await clic('.fx-scene-cases button', 0);
  await suite();
  await clic('.fx-scene-cases button', 1);
  await suite();
};
const remplir = async () => {
  await clic('.fx-scene-fiche fieldset[data-ici] button', 1);
  await clic('.fx-scene-fiche fieldset[data-ici] button', 0);
};

beforeEach(() => {
  t = 0;
  images = [];
  Object.assign(g, { etat: 'envoi', arrive: [], coupe: false, entre: () => undefined });
  g.garderMoment.mockReset();
  onFaite.mockReset();
  envoyer.mockClear();
  window.sessionStorage.clear();
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => (images = []));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('la fiche remplie, puis la fin', () => {
  it('chaque reponse a cote de sa question ; dessous, une ligne discrete ouvre le champ de la carte', async () => {
    render(ecran());
    await jusquaLaFiche();
    expect(la().querySelector('.fx-scene-ajouter')).toBeNull();
    await remplir();
    expect([...la().querySelectorAll('.fx-scene-dites button')].map(mots)).toEqual([
      'Ton planPas écrit',
      'QuiMoi',
      COPY['scene.phrase.ajouter'],
    ]);
    expect(la().querySelector('.fx-scene-loin[data-ouvert]')).toBeNull();
    await clic('.fx-scene-ajouter');
    const feuille = la().querySelector<HTMLElement>('.fx-scene-loin[data-ouvert]')!;
    expect(mots(feuille)).toContain('Quelle règle fictive ?');
    fireEvent.change(feuille.querySelector('textarea')!, { target: { value: 'Je sème.' } });
    await act(async () => fireEvent.submit(feuille.querySelector('form')!));
    expect(envoyer).toHaveBeenCalledTimes(1);
    // Stored, it crosses nothing: the next card is not offered, and nothing says so.
    expect(mots(feuille)).not.toContain(COPY['carte.question.franchie']);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(la().querySelector('.fx-scene-loin[data-ouvert]')).toBeNull();
    expect(mots(la().querySelector('.fx-scene-ajouter'))).toBe(COPY['scene.phrase.gardee']);
  });

  it('le clavier ouvert sur la feuille : elle defile jusqu au champ et a son bouton, sous sa barre', async () => {
    const lecteurs: (() => void)[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(f: () => void) {
          lecteurs.push(f);
        }
        observe() {}
        disconnect() {}
      },
    );
    const boite = (e: Element, y: () => number, h: number) =>
      vi.spyOn(e, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, y(), 320, h));
    render(ecran());
    await jusquaLaFiche();
    await remplir();
    await clic('.fx-scene-ajouter');
    const feuille = la().querySelector<HTMLElement>('.fx-scene-loin[data-ouvert]')!;
    const champ = feuille.querySelector('textarea')!;
    let reste = 280;
    vi.spyOn(feuille, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 40, 320, reste)); // prettier-ignore
    boite(feuille.firstElementChild!, () => 40, 74);
    boite(champ, () => 395 - feuille.scrollTop, 105);
    boite(champ.closest('form')!, () => 340 - feuille.scrollTop, 230);
    const tourne = async () => act(async () => lecteurs.forEach((f) => f()));
    await tourne();
    // Nothing is written yet: the sheet is read from its top.
    expect(feuille.scrollTop).toBe(0);
    champ.focus();
    await tourne();
    // The field from its first line, under the bar of the sheet ; its button under it, the question gone above.
    expect(champ.getBoundingClientRect().top).toBeGreaterThanOrEqual(40 + 74);
    expect(champ.closest('form')!.getBoundingClientRect().bottom).toBeLessThanOrEqual(320);
    // Too low for both: the field, whole, and never its first line under the bar.
    reste = 200;
    await tourne();
    const { top, bottom } = champ.getBoundingClientRect();
    expect([top >= 40 + 74, bottom <= 240]).toEqual([true, true]);
  });

  it('la carte suivante ne s offre que quand le serveur l a dite faite', async () => {
    render(ecran());
    await jusquaLaFiche();
    await remplir();
    await suite();
    const etat = () => mots(la().querySelector('.fx-scene-etat'));
    expect(etat()).toBe(COPY['scene.garde.envoi']);
    expect(la().querySelector('a.fx-scene-principal')).toBeNull();
    await dire('attente');
    expect(etat()).toBe(COPY['scene.garde.reseau']);
    await dire('faite');
    expect(onFaite).toHaveBeenCalledTimes(1);
    expect(la().querySelector('a.fx-scene-principal')!.getAttribute('href')).toBe('/suivante');
    expect(la().querySelector('.fx-scene-etat')).toBeNull();
  });

  it('il manque une reponse : ce que l onglet tient repart une fois, puis il peut y revenir', async () => {
    render(ecran());
    await jusquaLaFiche();
    await remplir();
    await suite();
    g.garderMoment.mockClear();
    await dire('manque:range');
    expect(g.garderMoment.mock.calls.map(([x]) => x)).toEqual([
      {
        carte: 'module-fictif.carte.fictive',
        moment: 'range',
        valeurs: { range: [0, 1] },
        encore: true,
      },
    ]);
    await dire('envoi');
    await dire('manque:range');
    expect(g.garderMoment).toHaveBeenCalledTimes(1);
    expect(mots(la().querySelector('.fx-scene-etat'))).toBe(COPY['scene.garde.manque']);
    await clic('.fx-scene-principal');
    expect(mots(la().querySelector('[data-titre]'))).toBe('Où ?');
  });

  it('rien n est jamais arrive (navigateur vide depuis) : tout repart, une fois', async () => {
    render(ecran());
    await jusquaLaFiche();
    await remplir();
    g.garderMoment.mockClear();
    g.etat = '';
    await suite();
    const partis = g.garderMoment.mock.calls.map(([x]) => (x as { moment: string }).moment);
    expect(partis.sort()).toEqual(['fiche', 'fiche', 'range']);
    await dire('');
    expect(g.garderMoment).toHaveBeenCalledTimes(3);
  });

  it('faite, la reponse qui tient se lit au dernier moment et sous la fiche', async () => {
    render(ecran({}, true));
    for (const i of [2, 3]) expect(mots(document.querySelectorAll('.fx-scene-moment')[i]!.querySelector('.fx-scene-plus') ?? document.querySelectorAll('.fx-scene-moment')[2]!.querySelector('.fx-scene-plus'))).toBe(COPY['carte.bloc.corrige']); // prettier-ignore
    expect(document.querySelectorAll('.fx-scene-moment')[2]!.querySelector('.fx-bloc-corrige')).not.toBeNull(); // prettier-ignore
  });

  it('sans script, la page porte la question et son champ, et aucun mot ne se touche', () => {
    const page = document.createElement('div');
    page.innerHTML = renderToString(ecran());
    expect(page.querySelectorAll('textarea')).toHaveLength(1);
    expect(mots(page)).toContain('Quelle règle fictive ?');
    expect(page.querySelector('.fx-mot, .fx-scene-ajouter, .fx-scene-termes')).toBeNull();
  });
});

const bouton = () => la().querySelector<HTMLButtonElement>('.fx-scene-principal')!;
const titre = () => mots(la().querySelector('[data-titre]'));
/** The actor holds the button of each moment until its gesture is made. */
const tenir = () => (g.entre = () => g.kit.pret(false));
const geste = async (nom: string) =>
  act(async () => {
    g.kit.garde(nom, 1);
    g.kit.pret(true);
  });

describe('le dernier moment attend son geste', () => {
  it('carte deja faite : le meme mot, eteint, puis le lien', async () => {
    tenir();
    render(ecran({}, true, DEUX));
    await passe(100);
    expect(bouton().disabled).toBe(true);
    await geste('graines');
    await suite();
    expect(titre()).toBe('Chaque jour.');
    expect([bouton().tagName, mots(bouton()), bouton().disabled]).toEqual([
      'BUTTON',
      COPY['carte.suivante'],
      true,
    ]);
    await geste('jours');
    expect([bouton().tagName, bouton().getAttribute('href')]).toEqual(['A', '/suivante']);
  });

  it('il part des qu il est donne, une fois ; avant lui, rien ne manque a l ecran', async () => {
    tenir();
    render(ecran({}, false, DEUX));
    await passe(100);
    await geste('graines');
    await suite();
    g.garderMoment.mockClear();
    await dire('manque:fin');
    expect(la().querySelector('.fx-scene-etat')).toBeNull();
    expect([mots(bouton()), bouton().disabled]).toEqual([COPY['carte.suivante'], true]);
    expect(g.garderMoment).not.toHaveBeenCalled();
    await geste('jours');
    expect(g.garderMoment.mock.calls.map(([x]) => x)).toEqual([
      { carte: 'module-fictif.carte.fictive', moment: 'fin', valeurs: { jours: 1 } },
    ]);
    await dire('envoi');
    expect(mots(la().querySelector('.fx-scene-etat'))).toBe(COPY['scene.garde.envoi']);
    expect(bouton()).toBeNull();
    await dire('faite');
    expect(onFaite).toHaveBeenCalledTimes(1);
    expect(bouton().getAttribute('href')).toBe('/suivante');
  });
});

describe('l image n arrive pas', () => {
  it('un geste qui laisse une reponse attend : il le lit, il peut recharger, elle revient avec le reseau', async () => {
    g.coupe = true;
    tenir();
    render(ecran({}, false, DEUX));
    await passe(300);
    expect(mots(la().querySelector('.fx-scene-etat'))).toBe(mots({ textContent: COPY['scene.absente'] } as Element)); // prettier-ignore
    expect([mots(bouton()), bouton().disabled]).toEqual([COPY['carte.question.recharger'], false]);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    await passe(100);
    expect(titre()).toBe('Sème.');
    expect(g.garderMoment).not.toHaveBeenCalled();
    g.coupe = false;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await passe(200);
    expect(la().querySelector('.fx-scene-etat')).toBeNull();
    expect([mots(bouton()), bouton().disabled]).toEqual([COPY['scene.continuer'], true]);
    await geste('graines');
    await suite();
    expect(titre()).toBe('Chaque jour.');
  });

  it('pas encore la, sans etre perdue : le bouton attend, et rien n est dit', async () => {
    tenir();
    render(ecran({}, false, DEUX));
    // The very first image, before the file has been read.
    expect(bouton().disabled).toBe(true);
    expect(la().querySelector('.fx-scene-etat')).toBeNull();
    await passe(200);
    expect(bouton().disabled).toBe(true);
  });

  it('les mots et les autres gestes restent entiers sans elle ; une carte deja faite se relit jusqu au bout', async () => {
    g.coupe = true;
    render(ecran());
    await jusquaLaFiche();
    await remplir();
    expect(titre()).toBe('Ta récolte');
    cleanup();
    window.sessionStorage.clear();
    render(ecran({}, true, DEUX));
    await suite();
    expect(titre()).toBe('Chaque jour.');
    expect(bouton().getAttribute('href')).toBe('/suivante');
  });
});

describe('une chose a la fois', () => {
  it('la suivante arrive : l acteur le sait, son rang compris', async () => {
    render(ecran());
    await passe(100);
    await suite();
    await clic('.fx-scene-cases button', 0);
    expect(g.arrive).toEqual([]);
    await suite();
    expect(g.arrive).toEqual([['range', 1, undefined]]);
  });
});

describe('un mot du metier', () => {
  it('se touche, dit ce qu il veut dire sans quitter le moment, et s en va', async () => {
    render(ecran());
    const mot = la().querySelector<HTMLButtonElement>('.fx-mot')!;
    expect([mots(mot), mot.dataset['mot']]).toEqual(['stop', 'stop']);
    await act(async () => fireEvent.click(mot));
    const dit = document.querySelector('.fx-scene-terme')!;
    expect(mots(dit)).toContain('il ferme ton trade tout seul');
    expect(document.activeElement).toBe(dit);
    expect(mots(la().querySelector('[data-titre]'))).toBe('Le jardin');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.querySelector('.fx-scene-terme')).toBeNull();
    expect(document.activeElement).toBe(la().querySelector('.fx-mot'));
    await act(async () => fireEvent.click(la().querySelector('.fx-mot')!));
    fireEvent.pointerDown(la());
    expect(document.querySelector('.fx-scene-terme')).toBeNull();
  });

  it('dans le cours d un moment, un mot jamais dit est nomme au-dessus', async () => {
    render(ecran());
    await jusquaLaFiche();
    expect(mots(la().querySelector('[data-feuille="cours"] .fx-scene-termes'))).toContain('lot');
  });
});

describe('un appareil lent', () => {
  /** Each image costs so many milliseconds on the clock of the device. */
  const cout = (ms: () => number) => {
    let reel = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (reel += ms()));
  };
  const allege = () => document.querySelector<HTMLElement>('.fx-scene')!.dataset['leger'];
  afterEach(() => vi.restoreAllMocks());

  it('la scene s allege d un cran, puis de deux, et ne change ni un mot ni un geste', async () => {
    cout(() => 90);
    render(ecran());
    const avant = mots(la());
    await passe(1800);
    expect(allege()).toBe('1');
    await suite();
    await clic('.fx-scene-principal');
    await passe(3000);
    expect(allege()).toBe('2');
    expect(la().querySelectorAll('.fx-scene-cases button')).toHaveLength(2);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await passe(3000);
    expect(mots(la())).toBe(avant);
  });

  it('un appareil qui suit garde tout, et une seule image lente ne compte pas', async () => {
    let n = 0;
    cout(() => (++n % 11 === 0 ? 400 : 17));
    render(ecran());
    await passe(3000);
    await suite();
    await passe(3000);
    expect(allege()).toBeUndefined();
  });
});

describe('une carte commencee ailleurs', () => {
  it('s ouvre ou il en etait, ses reponses posees ; il revient en arriere, et rien ne repart', async () => {
    render(ecran({ gestes: { range: [0, 1] } }));
    await passe(100);
    expect(titre()).toBe('Ta récolte');
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await passe(100);
    expect(titre()).toBe('Où ?');
    expect(bouton().disabled).toBe(false);
    await suite();
    expect(titre()).toBe('Ta récolte');
    expect(g.garderMoment).not.toHaveBeenCalled();
  });

  it('dans le meme onglet, la place de l onglet gagne', async () => {
    render(ecran());
    await suite();
    expect(titre()).toBe('Où ?');
    cleanup();
    render(ecran({ gestes: { range: [0, 1], fiche: [1, 0] } }));
    await passe(100);
    expect(titre()).toBe('Où ?');
  });

  it('deja faite, elle se rouvre a sa premiere image', async () => {
    render(ecran({ gestes: { range: [0, 1], fiche: [1, 0] } }, true));
    await passe(100);
    expect(titre()).toBe('Le jardin');
  });

  it('tout est donne, le serveur n a rien conclu : la fin le redemande une fois, et la page relue ne le deplace pas', async () => {
    g.etat = '';
    const gestes = { range: [0, 1], fiche: [1, 0] };
    const { rerender } = render(ecran({ gestes }));
    await passe(100);
    expect(titre()).toBe('À toi.');
    expect(g.garderMoment.mock.calls.map(([x]) => (x as { encore?: boolean }).encore)).toEqual([true, true]); // prettier-ignore
    await dire('faite');
    expect(onFaite).toHaveBeenCalledTimes(1);
    await act(async () => rerender(ecran({ gestes: { ...gestes } }, true)));
    expect(titre()).toBe('À toi.');
    expect(bouton().getAttribute('href')).toBe('/suivante');
  });
});

describe('la carte reecrite pendant qu il la lit', () => {
  it('relue plus courte, elle le garde sur son dernier moment', async () => {
    const { rerender } = render(ecran({ gestes: { range: [0, 1], fiche: [1, 0] } }));
    await passe(100);
    expect(titre()).toBe('À toi.');
    await act(async () => rerender(ecran({ gestes: { graines: 1 } }, false, DEUX)));
    await passe(100);
    expect(titre()).toBe('Chaque jour.');
  });
});

describe('sa phrase n est pas partie', () => {
  const ICI = '/formation/module-fictif/fictive';
  const TEXTE = 'Une phrase inventee.';
  const dit = () => document.querySelector('.fx-scene-attente');
  const ailleurs = (nom = 'membre-fictif') =>
    render(
      <BrouillonsDuMembre nom={nom}>
        <PhraseEnAttente />
      </BrouillonsDuMembre>,
    );
  const feuille = () => la().querySelector<HTMLElement>('.fx-scene-loin[data-ouvert]');
  const envoie = async (texte: string) => {
    fireEvent.change(feuille()!.querySelector('textarea')!, { target: { value: texte } });
    await act(async () => fireEvent.submit(feuille()!.querySelector('form')!));
  };
  const ecrireSansReseau = async (perte: Error = new TypeError('Failed to fetch')) => {
    envoyer.mockRejectedValueOnce(perte);
    render(ecran());
    await jusquaLaFiche();
    await remplir();
    await clic('.fx-scene-ajouter');
    await envoie(TEXTE);
    fireEvent.keyDown(window, { key: 'Escape' });
  };
  const auBout = async () => {
    await suite();
    await dire('faite');
  };
  beforeEach(() => window.history.replaceState(null, '', ICI));
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('la carte finie le dit, un toucher la rend dans son champ ; changee, elle part une fois, et plus rien ne la rappelle', async () => {
    await ecrireSansReseau();
    expect(mots(la().querySelector('.fx-scene-ajouter'))).toBe(COPY['scene.phrase.reprendre']);
    await suite();
    // Without the network there is nothing he can do yet: not a word more.
    await dire('attente');
    expect(dit()).toBeNull();
    await dire('faite');
    expect(mots(dit())).toContain(mots({ textContent: COPY['scene.phrase.attente'] } as Element));
    // The one filled button stays the next card.
    expect(bouton().getAttribute('href')).toBe('/suivante');
    await clic('.fx-scene-attente button');
    expect(titre()).toBe('Ta récolte');
    expect(feuille()!.querySelector('textarea')!.value).toBe(TEXTE);
    await envoie('Changee avant de partir.');
    expect(envoyer.mock.calls.map(([x]) => x)).toEqual([TEXTE, 'Changee avant de partir.']);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(mots(la().querySelector('.fx-scene-ajouter'))).toBe(COPY['scene.phrase.gardee']);
    await suite();
    expect(dit()).toBeNull();
    cleanup();
    ailleurs();
    expect(document.querySelector('a')).toBeNull();
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain('attente');
  });

  it('jamais hors de l onglet : ni la file des gestes ni aucune autre memoire n en garde un mot', async () => {
    await ecrireSansReseau();
    await auBout();
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('inventee');
    expect(JSON.stringify(g.garderMoment.mock.calls)).not.toContain('inventee');
  });

  it('renvoyee, l aide parait avec elle, sous ses yeux', async () => {
    await ecrireSansReseau();
    await auBout();
    await clic('.fx-scene-attente button');
    envoyer.mockResolvedValueOnce({ niveau: 'high' });
    await act(async () => fireEvent.submit(feuille()!.querySelector('form')!));
    expect(feuille()!.querySelector('.fx-aide a[href="tel:15"]')).not.toBeNull();
  });

  it('sur une autre page, un lien ramene a la carte ; un autre membre du meme onglet ne voit rien', async () => {
    await ecrireSansReseau();
    cleanup();
    ailleurs();
    expect(document.querySelector('a')!.getAttribute('href')).toBe(ICI);
    expect(document.body.textContent).not.toContain(TEXTE);
    cleanup();
    ailleurs('un-autre-membre');
    expect(document.querySelector('a')).toBeNull();
  });

  it('la fin d une autre carte y ramene aussi', async () => {
    await ecrireSansReseau();
    cleanup();
    window.history.replaceState(null, '', '/formation/module-fictif/autre');
    const gestes = { range: [0, 1], fiche: [1, 0] };
    render(
      ecran({ cle: 'module-fictif.autre', cleUnite: 'module-fictif.carte.autre', gestes }, true),
    );
    expect(dit()).toBeNull();
    for (let i = 0; i < 3; i++) await suite();
    expect(titre()).toBe('À toi.');
    expect(dit()!.querySelector('a')!.getAttribute('href')).toBe(ICI);
  });

  it('gardee depuis un autre appareil : plus rien ne la reclame', async () => {
    await ecrireSansReseau();
    cleanup();
    render(ecran({ etatQuestion: 'envoyee', texteQuestion: 'Venue d ailleurs.' }, true));
    await passe(100);
    cleanup();
    ailleurs();
    expect(document.querySelector('a')).toBeNull();
  });

  it.each([
    ['la base en panne', new ReponseNonEnregistree('none', 'unknown'), true],
    ['trop d envois', new ReponseNonEnregistree('none', 'rate_limited'), true],
    ['un refus qui ne changera pas', new ReponseNonEnregistree('none', 'step_closed'), false],
  ])('%s', async (_, perte, attend) => {
    await ecrireSansReseau(perte);
    cleanup();
    ailleurs();
    expect(document.querySelector('a') !== null).toBe(attend);
  });

  it('effacee par lui, elle n attend plus ; une adresse fabriquee n est jamais un lien', async () => {
    await ecrireSansReseau();
    await clic('.fx-scene-ajouter');
    fireEvent.change(feuille()!.querySelector('textarea')!, { target: { value: '' } });
    cleanup();
    ailleurs();
    expect(document.querySelector('a')).toBeNull();
    cleanup();
    window.sessionStorage.setItem('fx-carte-brouillon:membre-fictif:m.q', 'x');
    window.sessionStorage.setItem(
      'fx-carte-brouillon:membre-fictif:m.q:attente',
      '//ailleurs.test/x',
    );
    ailleurs();
    expect(document.querySelector('a')).toBeNull();
  });
});
