// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { lireCarte, sansCorriges } from '@/lib/pedagogie/lecon/schema';
import { ACTEURS, lireScene } from '@/lib/pedagogie/scene';

vi.mock('@/app/(pedagogie)/formation/actions', () => ({ deposerProductionAction: vi.fn() }));
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));

import { BrouillonsDuMembre } from '../brouillon-onglet';
import { CarteLecon } from '../carte/carte-lecon';
import { ACTEURS_DE_SCENE } from './acteurs';
import { GesteDuMoment } from './gestes';

/** A card in scene, played by hand. Fictitious words and a fictitious video id, a gardener: no word of a real card. */
const V = '900000001';
const m = (id: string, ...l: string[]) => `::: moment id=${id}\n${l.join('\n')}\n:::`;
const CARTE = [
  '::: scene acteur=lumieres\nCent graines, une par rang.\n@donnees {"noms":["Trop tôt","Trop tard","Trop peu"],"etats":{"debut":{"vient":true},"combien":{"suitNombre":true},"vrai":{"perdus":[40]},"raison":{"forme":"trois","suit":"raison"},"regle":{"suit":"raison"},"ecrit":{},"fin":{"seul":true}}}\n:::',
  m('debut', '# Le jardin', 'Cent graines. Cent rangs.', '@suite Commencer'),
  m('combien', '# Combien lèvent', '@nombre min=0 max=100 depart=10 sur 100 | Ton estimation'),
  m('vrai', '@chiffre 40 | sur 100', 'Tu avais dit **{combien}**.', '[combien 0-39] Un peu plus.'),
  `Le carnet entier du jardinier [${V} 13:25].`,
  m('raison', '# Trois raisons', '@touche Trop tôt', '@touche Trop tard', '@touche Trop peu'),
  m(
    'regle',
    '# Quelle règle',
    '@option Être meilleur | **Vague.** Personne ne sait.',
    '@juste [raison 1] Je sème après la pluie | **Oui.** Ça se vérifie.',
    '@juste [raison 2-3] Je note ma date | **Oui.** Ça se vérifie.',
  ),
  m('ecrit', '# Écris-la.'),
  '::: question-libre id=ta-regle\nQuelle règle fictive gardes-tu ?\n:::',
  '::: corrige id=ta-regle\nUne réponse fictive.\n- Un.\n- Deux.\n- Trois.\n:::',
  m('fin', '# Elle est à toi.', '@garde [raison 1] Je sème.', '@garde [raison 2-3] Je note.'),
].join('\n\n');

const envoyer = vi.fn(async (_texte: string) => ({ niveau: 'none' as const }));
const MODULE = {
  position: 'Module 1 sur 7',
  nom: 'Le potager',
  etapes: [
    { cle: 'video', type: 'video', titre: 'La vidéo', etat: 'faite', href: '/video' },
    { cle: 'a', type: 'carte', titre: 'La terre', etat: 'faite', href: '/a' },
    { cle: 'b', type: 'carte', titre: 'Le jardin', etat: 'ici', href: null },
    { cle: 'c', type: 'carte', titre: 'La pluie', etat: 'a-venir', href: null },
  ],
} as const;
const ecran = (franchie = false, leModule: typeof MODULE | undefined = undefined) => {
  const noeuds = franchie ? lireCarte(CARTE) : sansCorriges(lireCarte(CARTE));
  return (
    <BrouillonsDuMembre nom="membre-fictif">
      <CarteLecon
        numero={2}
        total={9}
        titre="Carte fictive"
        videoId={V}
        noeuds={noeuds}
        faites={[true]}
        cleUnite="module-fictif.carte.fictive"
        revoirs={{ 2: { href: '/video-fictive?a=805', temps: '13:25' } }}
        suivante={{ titre: 'La suivante', href: '/suivante' }}
        production={{
          indice: noeuds.findIndex((n) => n.nature === 'bloc' && n.bloc.type === 'question-libre'),
          cle: 'module-fictif.ta-regle',
        }}
        envoyer={envoyer}
        leModule={leModule}
        {...(franchie ? { etatQuestion: 'envoyee' as const } : {})}
      />
    </BrouillonsDuMembre>
  );
};
const mots = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/gu, ' ').trim();
const la = () => document.querySelector<HTMLElement>('.fx-scene-moment[data-la]')!;
const principal = () => la().querySelector<HTMLButtonElement>('.fx-scene-principal')!;
const option = (i: number) =>
  la().querySelectorAll<HTMLButtonElement>('.fx-scene-choix button')[i]!;
const suite = () => fireEvent.click(principal());
/** To the moment where the rule is chosen, the third reason touched. */
const jusquALaRegle = () => {
  suite();
  suite();
  suite();
  fireEvent.click(option(2));
  suite();
};

beforeEach(() => {
  window.sessionStorage.clear();
  envoyer.mockClear();
});
afterEach(cleanup);

describe('la carte en scene, sans son script', () => {
  const page = document.createElement('div');
  page.innerHTML = renderToString(ecran());

  it('se lit d un trait : tous les moments et tout le cours, un seul grand titre', () => {
    expect(page.querySelectorAll('.fx-scene-moment')).toHaveLength(7);
    expect(page.querySelectorAll('h1')).toHaveLength(1);
    expect(mots(page)).toContain('Le carnet entier du jardinier');
    for (const t of ['Trop tôt', 'Je sème après la pluie', 'Je note ma date', 'Je sème.'])
      expect(mots(page)).toContain(t);
  });

  it('ne montre ni reponse qu il n a pas donnee, ni verdict', () => {
    expect(mots(page)).not.toContain('Tu avais dit');
    expect(mots(page)).not.toContain('{combien}');
    expect(page.querySelector('.fx-scene-verdict')).toBeNull();
  });

  it('aucun bouton de la scene n y est vivant, et rien n y est retire du lecteur d ecran', () => {
    const vivants = [...page.querySelectorAll('button:not([disabled])')].filter(
      (b) => !b.closest('.fx-scene-loin-tete'),
    );
    expect(vivants).toEqual([]);
    expect(page.querySelector('.fx-scene-loin')?.hasAttribute('inert')).toBe(false);
  });

  it('rend la page si l app ne prend jamais la main', () => {
    const script = page.querySelector('.fx-scene > script')!.textContent!;
    expect(script).toContain("setAttribute('data-prise'");
    expect(script).toContain("removeAttribute('data-prise')");
  });
});

describe('la carte en scene, a la main', () => {
  it('un moment a la fois ; sa reponse change la phrase du suivant', () => {
    render(ecran());
    expect(mots(la().querySelector('h1'))).toBe('Le jardin');
    suite();
    fireEvent.change(la().querySelector('input')!, { target: { value: '25' } });
    suite();
    expect(mots(la().querySelector('.fx-scene-dit'))).toBe('Tu avais dit 25. Un peu plus.');
    expect(document.querySelectorAll('.fx-scene-moment[data-la]')).toHaveLength(1);
  });

  it('un nombre laisse ou il etait est sa reponse', () => {
    render(ecran());
    suite();
    suite();
    expect(mots(la().querySelector('.fx-scene-dit'))).toContain('Tu avais dit 10');
  });

  it('une option fausse dit pourquoi, ne ferme rien, et ne laisse pas passer', () => {
    render(ecran());
    jusquALaRegle();
    expect(principal().disabled).toBe(true);
    fireEvent.click(option(0));
    expect(mots(la().querySelector('[role="status"]'))).toBe('Vague. Personne ne sait.');
    expect(principal().disabled).toBe(true);
    fireEvent.click(option(1));
    expect(mots(la().querySelector('[role="status"]'))).toBe('Oui. Ça se vérifie.');
    expect(option(1).getAttribute('aria-pressed')).toBe('true');
    expect(principal().disabled).toBe(false);
  });

  it('les options suivent la raison ; une raison changee reprend la regle choisie', () => {
    render(ecran());
    jusquALaRegle();
    expect(mots(option(1))).toBe('Je note ma date');
    fireEvent.click(option(1));
    // Back by the segment of that moment, then another reason.
    fireEvent.click(document.querySelectorAll<HTMLButtonElement>('.fx-scene-segs button')[3]!);
    fireEvent.click(option(0));
    suite();
    expect(mots(option(1))).toBe('Je sème après la pluie');
    expect(la().querySelector('[aria-pressed="true"]')).toBeNull();
    expect(principal().disabled).toBe(true);
  });

  it('la carte se franchit par sa reponse ecrite, la meme action : rien ne passe avant', async () => {
    render(ecran());
    jusquALaRegle();
    fireEvent.click(option(1));
    suite();
    expect(mots(la().querySelector('h2'))).toBe('Écris-la.');
    expect(la().querySelector('.fx-scene-principal')).toBeNull();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(mots(la().querySelector('h2'))).toBe('Écris-la.');
    fireEvent.change(la().querySelector('textarea')!, { target: { value: 'Ma règle fictive.' } });
    await act(async () => {
      fireEvent.submit(la().querySelector('form')!);
    });
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(envoyer.mock.calls[0]![0]).toBe('Ma règle fictive.');
    suite();
    expect(mots(la().querySelector('.fx-scene-regle'))).toBe('Je note.');
    expect(la().querySelector('a.fx-scene-principal')?.getAttribute('href')).toBe('/suivante');
  });

  it('un texte de detresse montre les numeros, dans la scene', async () => {
    envoyer.mockResolvedValueOnce({ niveau: 'high' } as never);
    render(ecran());
    jusquALaRegle();
    fireEvent.click(option(1));
    suite();
    fireEvent.change(la().querySelector('textarea')!, { target: { value: 'Un texte fictif.' } });
    await act(async () => {
      fireEvent.submit(la().querySelector('form')!);
    });
    expect(la().querySelector('.fx-aide')).not.toBeNull();
  });

  it('un rechargement rend le moment atteint et sa reponse ; un autre membre repart de zero', () => {
    render(ecran());
    jusquALaRegle();
    fireEvent.click(option(1));
    cleanup();
    render(ecran());
    expect(mots(la().querySelector('h2'))).toBe('Quelle règle');
    expect(mots(la().querySelector('[aria-pressed="true"]'))).toBe('Je note ma date');
    expect(mots(la().querySelector('[role="status"]'))).toBe('Oui. Ça se vérifie.');
    expect(Object.keys(window.sessionStorage).join()).toContain('membre-fictif');
  });

  it('le focus va au titre du moment neuf, jamais au premier affichage', () => {
    render(ecran());
    expect(document.activeElement).toBe(document.body);
    principal().focus();
    suite();
    expect(document.activeElement).toBe(la().querySelector('[data-titre]'));
  });

  it('les fleches avancent et reculent, jamais dans un champ ni avec une touche de l appareil', () => {
    render(ecran());
    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
    expect(mots(la().querySelector('h1'))).toBe('Le jardin');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    la().querySelector('input')!.focus();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(mots(la().querySelector('h2'))).toBe('Combien lèvent');
    la().querySelector('input')!.blur();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(mots(la().querySelector('h1'))).toBe('Le jardin');
  });

  it('« Aller plus loin » ouvre le cours du moment et la minute de la video, et rend le focus', () => {
    render(ecran());
    suite();
    suite();
    const plus = la().querySelector<HTMLButtonElement>('.fx-scene-plus')!;
    const loin = la().querySelector<HTMLElement>('.fx-scene-loin')!;
    expect(loin.hasAttribute('inert')).toBe(true);
    fireEvent.click(plus);
    expect(loin.hasAttribute('inert')).toBe(false);
    expect(mots(loin)).toContain('Le carnet entier du jardinier');
    const lien = loin.querySelector('.fx-scene-revoir')!;
    expect(lien.getAttribute('href')).toBe('/video-fictive?a=805');
    expect(mots(lien)).toContain('13:25');
    // Its blocks read their surfaces from `.fx-carte` (formation.css): without it a drawing lost its card.
    expect(lien.closest('.fx-carte')).not.toBeNull();
    expect(document.activeElement).toBe(loin.querySelector('.fx-scene-loin-fermer'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(loin.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(plus);
    // A moment with nothing written under it offers nothing.
    suite();
    expect(la().querySelector('.fx-scene-plus')).toBeNull();
  });

  it('la reponse corrigee arrive apres la sienne, et le bouton le dit', () => {
    render(ecran(true));
    const ecrit = document.querySelectorAll<HTMLElement>('.fx-scene-moment')[5]!;
    expect(ecrit.querySelector('.fx-bloc-corrige')).not.toBeNull();
    expect(mots(ecrit.querySelector('.fx-scene-plus'))).toBe(COPY['carte.bloc.corrige']);
    cleanup();
    render(ecran());
    expect(document.querySelector('.fx-bloc-corrige')).toBeNull();
  });
});

describe('la liste du module a cote de la scene', () => {
  const nav = () => document.querySelector<HTMLElement>('.fx-scene-module')!;
  const compteur = () => document.querySelector<HTMLElement>('.fx-scene-ou')!;

  it('sans elle, rien ne change ; sans script, elle n est pas dans la page', () => {
    render(ecran());
    suite();
    expect(nav()).toBeNull();
    expect(compteur().tagName).toBe('SPAN');
    expect(renderToString(ecran(false, MODULE))).not.toContain('Le potager');
  });

  it('en place au premier et au dernier moment, rangee entre les deux', () => {
    render(ecran(false, MODULE));
    const enPlace = () => nav().hasAttribute('data-pose');
    expect(enPlace()).toBe(true);
    expect(document.querySelector('.fx-scene')!.hasAttribute('data-module')).toBe(true);
    suite();
    expect(enPlace()).toBe(false);
    expect(document.querySelector('.fx-scene')!.hasAttribute('data-module')).toBe(false);
  });

  it('dit ou il est, et ne lie que ce qui est ouvert', () => {
    render(ecran(false, MODULE));
    expect(nav().getAttribute('aria-label')).toBe('Module 1 sur 7, Le potager');
    expect([...nav().querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/video', '/a']); // prettier-ignore
    expect(mots(nav().querySelector('[aria-current="step"]'))).toBe('Le jardin');
    expect(mots(nav().querySelector('a'))).toBe('La vidéo, Faite');
  });

  it('le compteur l ouvre, Echap la range, le geste suivant aussi', () => {
    render(ecran(false, MODULE));
    suite();
    const ouverte = () => nav().hasAttribute('data-ouvert');
    expect(compteur().getAttribute('aria-label')).toBe('1 sur 6. Voir le module');
    fireEvent.click(compteur());
    expect(ouverte()).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ouverte()).toBe(false);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ouverte()).toBe(true);
    // The arrows of the card do not turn its page while he reads the list.
    act(() => nav().querySelector('a')!.focus());
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(compteur().textContent).toBe('1 sur 6');
    suite();
    expect(ouverte()).toBe(false);
    expect(compteur().textContent).toBe('2 sur 6');
  });

  it('la souris pres du bord l appelle, sans prendre le clavier ; le geste suivant la range', () => {
    render(ecran(false, MODULE));
    suite();
    const titre = document.activeElement;
    fireEvent.pointerEnter(document.querySelector('.fx-scene-bord')!, { pointerType: 'mouse' });
    expect(nav().hasAttribute('data-ouvert')).toBe(true);
    expect(document.activeElement).toBe(titre);
    suite();
    expect(nav().hasAttribute('data-ouvert')).toBe(false);
  });

  it('pendant qu il ecrit, Echap ne la pose pas sur son champ', () => {
    render(ecran(false, MODULE));
    suite();
    const champ = document.createElement('textarea');
    document.body.append(champ);
    champ.focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(nav().hasAttribute('data-ouvert')).toBe(false);
    champ.remove();
  });
});

describe('la place des reponses', () => {
  const { moments } = lireScene(lireCarte(CARTE)).scene!;
  const choix = (textes: readonly string[], phare?: number) => {
    const options = textes.map((texte, i) => ({ si: null, texte, dessin: null, retour: '', juste: false, ...(i === phare ? { phare: true as const } : {}) })); // prettier-ignore
    render(<GesteDuMoment g={{ type: 'choix', libre: true, options }} m={moments[0]!} reponses={{}} repondre={vi.fn()} retenu={false} lit={false} nom="t" />); // prettier-ignore
    return document.querySelector<HTMLElement>('.fx-scene-choix')!;
  };

  it('deux ou quatre reponses courtes vont deux par deux ; trois, ou une longue, une par ligne', () => {
    const cote = (...l: string[]) => {
      const c = choix(l).hasAttribute('data-cote');
      cleanup();
      return c;
    };
    expect(cote('Oui', 'Non')).toBe(true);
    expect(cote('Zéro', '1 à 3 h', '4 à 10 h', 'Plus de 10 h')).toBe(true);
    expect(cote('Zéro', 'Un', 'Deux')).toBe(false);
    expect(cote('Zéro', 'Un', 'Deux', 'Bien plus que dix heures')).toBe(false);
  });

  it('le chemin que la carte montre est en bleu, lui seul', () => {
    const c = choix(['Je réponds', 'Je bloque'], 0);
    expect([...c.children].map((b) => b.hasAttribute('data-phare'))).toEqual([true, false]);
    expect(mots(c.children[0])).toBe('Je réponds');
  });
});

describe('la scene grandit avec l ecran', () => {
  it('l echelle et la famille se lisent dans la feuille, une fois : le dessin et les noms grandissent ensemble', () => {
    const feuille = document.createElement('style');
    feuille.textContent = '.fx-scene-cadre { font-size: 16px }';
    document.head.append(feuille);
    const tailles = { offsetWidth: 2560, offsetHeight: 1440 };
    const avant = Object.fromEntries(
      Object.keys(tailles).map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)!]), // prettier-ignore
    );
    for (const [k, value] of Object.entries(tailles))
      Object.defineProperty(HTMLElement.prototype, k, { value, configurable: true });
    render(ecran());
    const surface = document.querySelector<HTMLElement>('.fx-scene-surface')!;
    expect(document.querySelector('.fx-scene-dessin')!.getAttribute('viewBox')).toBe(
      '0 0 1600 900',
    );
    expect([surface.style.width, surface.style.height, surface.style.transform]).toEqual(['1600px', '900px', 'scale(1.6)']); // prettier-ignore
    for (const [k, d] of Object.entries(avant)) Object.defineProperty(HTMLElement.prototype, k, d);
    feuille.remove();
  });
});

describe('les acteurs', () => {
  it('un fichier par nom, et aucun nom sans fichier', () => {
    expect(Object.keys(ACTEURS_DE_SCENE).sort()).toEqual([...ACTEURS].sort());
  });

  it('chacun se charge et rend de quoi tenir la scene', async () => {
    expect(lireScene(lireCarte(CARTE)).fautes).toEqual([]);
    for (const nom of ACTEURS)
      expect(typeof (await ACTEURS_DE_SCENE[nom]()).acteur, nom).toBe('function');
  });
});
