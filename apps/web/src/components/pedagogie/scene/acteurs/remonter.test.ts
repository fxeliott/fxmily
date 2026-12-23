// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Donnees } from '@/lib/pedagogie/scene';

import { VUES, fautesDeRemonter } from '@/lib/pedagogie/scene-juges/remonter';
import { creerHorloge } from '../horloge';
import {
  COULEURS,
  creerBouton,
  creerCourbe,
  creerEtiquette,
  creerPoignee,
  creerSvg,
  type Acteur,
  type Kit,
} from '../kit';
import { acteur } from './remonter';

/**
 * A fictitious market of ten candles, and a gardener's words: no candle and no word of a real card. He buys at the close of
 * the fourth one (20) ; the price meets 15 in the seventh, comes back, then meets 10 in the ninth.
 */
const BOUGIES =
  '10,12,9,11 11,14,10,13 13,18,12,17 17,21,16,20 20,22,18,19 19,20,16,17 17,18,14,16 16,21,16,20 20,20,8,9 9,11,7,10';
const dire = (x: string): [string, string] => [`Phrase ${x}.`, `lieu ${x}`];
const MOTS = ['achat', 'stop', 'arret', 'ou', 'risque', 'quand', 'entree', 'sortie', 'ecrite', 'eloigne', 'perdu', 'prevue', 'prevu', 'plus', 'sorti', 'suite', 'remonte', 'remonteCourt', 'rien', 'accuse']; // prettier-ignore
const donnees = () => ({
  marche: { debut: 0, bougies: BOUGIES },
  cas: { bougie: 3, entree: 20, stop: 15, loin: 10, sortie: 30, presque: 6.1, rebond: 8 },
  tot: { bougie: 2, sortie: 19 },
  vues: Object.fromEntries(VUES.map((v) => [v, [0, 12, 5, 35]])) as Record<string, number[]>,
  source: ['Le carnet du jardinier, inventé', 'Un carnet inventé'],
  noms: ['La pluie', 'Le voisin', 'Mon outil', 'La graine', 'Une limace', 'Moi'].map((n) => [n, `**${n}.** Une réponse.`]), // prettier-ignore
  lui: 5,
  raisons: ['Mon carnet', 'Le voisin'],
  temps: { nom: 'Remonter', avant: dire('avant'), pendant: dire('pendant'), apres: dire('après') },
  mots: Object.fromEntries(MOTS.map((m) => [m, [`mot ${m}`]])) as Record<string, string[]>,
  etats: {
    ouvre: { joue: 'monte' },
    qui: { joue: 'accuse' },
    temps: { joue: 'remonte' },
    trois: { joue: 'ecrit' },
    choix: { joue: 'tient' },
    cas: { joue: 'nomme', accuse: 1, pas: { un: 'dehors', deux: 'tot', trois: 'suivi', quatre: 'eloigne' } }, // prettier-ignore
    fiche: { joue: 'fiche' },
    ecrit: { joue: 'raconte' },
    fin: { joue: 'revient' },
  } as Record<string, Record<string, unknown>>,
});
type D = ReturnType<typeof donnees>;

describe('ce qui refuse les donnees de la carte', () => {
  it('laisse passer une histoire que les bougies racontent vraiment', () => {
    expect(fautesDeRemonter(donnees())).toEqual([]);
  });
  it.each<[string, (d: D) => void]>([
    ['marche : des bougies', (d) => (d.marche.bougies = BOUGIES.replace('10,12,9,11', '10,12,9,13'))],
    ['marche : des bougies', (d) => (d.marche.bougies += ' douze')],
    ['sous le stop, sous l entree', (d) => (d.cas.loin = 16)],
    ['sous le stop, sous l entree', (d) => (d.cas.sortie = 19)],
    ['la cloture de sa bougie', (d) => (d.cas.entree = 19.5)],
    ['jamais', (d) => (d.cas.loin = 2)],
    ['presque, apres l entree', (d) => (d.cas.presque = 6.9)],
    ['presque, apres l entree', (d) => (d.cas.presque = 3.5)],
    ['rebond, entre les deux stops', (d) => (d.cas.rebond = 8.99)],
    ['rebond, entre les deux stops', (d) => (d.cas.rebond = 5)],
    ['cas : bougie, entree', (d) => delete (d.cas as Partial<D['cas']>).presque],
    ['tot : une bougie qui monte', (d) => (d.tot.sortie = 16)],
    ['tot : une bougie qui monte', (d) => (d.tot.bougie = 5)],
    ['vue long', (d) => (d.vues['long'] = [12, 0, 5, 35])],
    ['noms : six', (d) => d.noms.pop()],
    ['lui : le rang', (d) => (d.lui = 6)],
    ['raisons : 24 signes', (d) => (d.raisons[0] = 'Une raison bien trop longue ici')],
    ['source : entiere', (d) => d.source.pop()],
    ['temps : nom, avant', (d) => (d.temps.avant = ['Seule'] as never)],
    ['mot rien', (d) => delete d.mots['rien']],
    ['mot perdu', (d) => (d.mots['perdu'] = ['<b>Perdu</b>'])],
    ['etat fin : joue inconnu', (d) => (d.etats['fin'] = { joue: 'danse' })],
    ['etat cas : un cas connu', (d) => (d.etats['cas'] = { joue: 'nomme', accuse: 1, pas: { un: 'ailleurs' } })],
    ['etat cas : un cas connu', (d) => (d.etats['cas'] = { joue: 'nomme', accuse: 9, pas: { un: 'tot' } })],
  ])('refuse, par son nom : %s', (faute, casser) => {
    const d = donnees();
    casser(d);
    expect(fautesDeRemonter(d).join('\n')).toContain(faute);
  }); // prettier-ignore
});

/** The stage of the engine, its clock in the hand of the test: jsdom lays nothing out, the actor only needs a size. */
let sur: HTMLElement;
let svg: SVGSVGElement;
let instant = 0;
let calme = false;
let taille = [390, 844] as [number, number];
/** The foot of the stage, when a test sets it. */
let pied: number | null = null;
const [pret, garde, dit] = [vi.fn(), vi.fn(), vi.fn()];
const reponses: Record<string, unknown> = {};
let horloge = creerHorloge(() => calme);
function monter(d: object = donnees()): Acteur {
  document.body.innerHTML = '<svg></svg><div></div>';
  svg = document.querySelector('svg')!;
  sur = document.querySelector('div')!;
  horloge = creerHorloge(() => calme);
  instant = 0;
  const perdu = () => undefined;
  const ease = (x: number) => x;
  return acteur({
    svg,
    el: creerSvg,
    vit: horloge.vit,
    temps: horloge.temps,
    doux: ease,
    aise: ease,
    droit: ease,
    large: () => taille[0] >= 900,
    clair: () => false,
    calme: () => calme,
    cadre: () => ({
      g: 22,
      d: taille[0] - 22,
      h: 92,
      b: pied ?? (taille[1] < 500 ? 170 : taille[1] < 600 ? 200 : 500),
      barre: 64,
    }),
    largeur: () => taille[0],
    hauteur: () => taille[1],
    lieu: (v) => [v.clientX, v.clientY],
    reponses,
    donnees: d as Donnees,
    couleurs: COULEURS,
    etiquette: (t, g) => creerEtiquette(sur, t, g),
    bouton: (t, r) => creerBouton(sur, t, r, perdu),
    poignee: (t, g, r) => creerPoignee(sur, svg, t, g, r, perdu),
    courbe: creerCourbe,
    pret,
    dit,
    reserve: () => undefined,
    garde: (c: string, v: number | string) => {
      reponses[c] = v;
      garde(c, v);
    },
  } as Partial<Kit> as Kit);
}
/** So much time goes by, an image every 50 ms. */
const passe = (a: Acteur, ms: number) => {
  for (let t = 0; t < ms; t += 50) {
    horloge.avance((instant += 50));
    a.peins(instant);
  }
};
const bouton = (nom: string) =>
  [...sur.querySelectorAll('button')].find((b) => b.textContent === nom)!;
const poignee = () => sur.querySelector<HTMLElement>('[role=slider]')!;
const touche = (key: string) => poignee().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); // prettier-ignore
const vu = (texte: string) => {
  const e = [...sur.querySelectorAll<HTMLElement>('span')].filter((x) => x.textContent === texte);
  return Math.max(0, ...e.map((x) => Number(x.style.opacity)));
};
beforeEach(() => {
  for (const k of Object.keys(reponses)) delete reponses[k];
  for (const f of [pret, garde, dit]) f.mockClear();
  [calme, taille, pied] = [false, [390, 844], null];
});

describe('la lumiere, a l image', () => {
  it('ne se monte pas sur des donnees refusees : la carte garde ses mots', () => {
    expect(() => monter({ ...donnees(), lui: 9 })).toThrow('lui : le rang');
  });

  it('retient le premier nom accuse, l eteint quand la lumiere en revient, et laisse le sien', () => {
    const a = monter();
    a.etat('qui', { entree: true, avant: 'ouvre' });
    expect(pret).toHaveBeenLastCalledWith(false);
    passe(a, 4500);
    bouton('Une limace').click();
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(dit).toHaveBeenLastCalledWith('**Une limace.** Une réponse.');
    passe(a, 900);
    expect(bouton('Une limace').getAttribute('aria-pressed')).toBe('true');
    passe(a, 1500);
    expect(bouton('Une limace').getAttribute('aria-disabled')).toBe('true');
    bouton('Moi').click();
    passe(a, 3000);
    expect(bouton('Moi').getAttribute('aria-pressed')).toBe('true');
    expect(garde.mock.calls).toEqual([['accuse', 4]]);
  });

  it('des qu il peut continuer, son geste est garde : jamais un bouton qui dit oui et n avance pas', () => {
    const a = monter();
    a.etat('temps', { entree: true, avant: 'qui' });
    passe(a, 1500);
    garde.mockClear();
    const gardeAlors: boolean[] = [];
    pret.mockImplementation((oui: boolean) => {
      if (oui) gardeAlors.push(garde.mock.calls.some(([nom]) => nom === 'remonte'));
    });
    // At once to the far end, his hand not lifted yet.
    touche('Home');
    pret.mockReset();
    expect(gardeAlors.length).toBeGreaterThan(0);
    expect(gardeAlors).not.toContain(false);
  });

  it('attend sa main, puis se pose seule juste avant l entree ; le clavier en repart dans les deux sens', () => {
    const a = monter();
    a.etat('temps', { entree: true, avant: 'qui' });
    expect(pret).toHaveBeenLastCalledWith(false);
    passe(a, 1500);
    touche('ArrowLeft');
    expect(dit).toHaveBeenLastCalledWith('Phrase pendant.');
    expect(pret).not.toHaveBeenCalledWith(true);
    for (let i = 0; i < 2; i++) touche('ArrowLeft');
    passe(a, 700);
    expect(poignee().getAttribute('aria-valuenow')).toBe('3');
    expect(poignee().getAttribute('aria-valuetext')).toBe('lieu avant');
    expect([pret.mock.lastCall, garde.mock.lastCall]).toEqual([[true], ['remonte', 1]]);
    expect(vu('mot suite')).toBe(1);
    touche('ArrowRight');
    passe(a, 700);
    expect(poignee().getAttribute('aria-valuenow')).toBe('4');
  });

  it('joue la faute jusqu au bout avant de la dire, et rejoue du meme point', () => {
    const a = monter();
    a.etat('choix', { entree: true, avant: 'trois' });
    passe(a, 3500);
    const ms = a.etat('choix', { choix: 0, juste: false }) as number;
    passe(a, 2700);
    expect(vu('mot remonte')).toBeGreaterThan(0.9);
    expect(vu('mot plus')).toBe(0);
    passe(a, ms - 2700 + 700);
    expect([vu('mot remonte'), vu('mot plus'), vu('mot prevu')]).toEqual([0, 1, 1]);
    const encore = a.etat('choix', { choix: 1, juste: true }) as number;
    // Said too early, the result would come before its image: the time grows by the way back.
    expect(encore).toBe(1400);
    passe(a, encore + 700);
    expect([vu('mot plus'), vu('mot prevue')]).toEqual([0, 1]);
  });

  it('envoie la lumiere vers celui que la phrase accuse, et la rend quand il l a nomme', () => {
    const a = monter();
    a.etat('cas', { entree: true, avant: 'choix', pas: 'un' });
    passe(a, 2200);
    const la = a.foyer!();
    expect(la[1]).toBeLessThan(150);
    a.etat('cas', { pas: 'un', choix: 0, juste: true });
    passe(a, 1200);
    expect(a.foyer!()[1]).toBeGreaterThan(la[1] + 40);
  });

  it('remplit sa fiche, la corrige, et la retrouve sur l ecran d apres', () => {
    reponses['accuse'] = 4;
    const a = monter();
    a.etat('fiche', { entree: true, avant: 'cas' });
    passe(a, 1500);
    expect(bouton('Une limace').getAttribute('aria-pressed')).toBe('true');
    reponses['fiche'] = [1, null];
    a.etat('fiche', { champ: 0, valeur: 1, tout: [1, null] });
    passe(a, 900);
    expect([vu('mot rien'), vu('mot quand')]).toEqual([1, 0]);
    reponses['fiche'] = [0, 1];
    a.etat('fiche', { champ: 1, valeur: 1, tout: [0, 1] });
    passe(a, 900);
    expect([vu('mot rien'), vu('mot quand'), vu('Le voisin')]).toEqual([0, 1, 1]);
    bouton('La graine').click();
    expect(garde.mock.lastCall).toEqual(['accuse', 3]);
    a.etat('ecrit', { entree: true, avant: 'fiche' });
    passe(a, 1500);
    expect([vu('mot quand'), Number(bouton('La graine').hidden)]).toEqual([1, 1]);
  });

  it('sur un petit telephone, ne garde que le nom accuse', () => {
    taille = [320, 568];
    reponses['accuse'] = 1;
    const a = monter();
    a.etat('fiche', { entree: true, avant: 'cas' });
    passe(a, 1500);
    expect([vu('Le voisin'), vu('mot accuse'), vu('mot perdu')]).toEqual([1, 1, 0]);
    expect([...sur.querySelectorAll('button')].every((b) => b.hidden)).toBe(true);
  });

  /** Where a name stands: its middle, on the stage. */
  const hauteurDe = (texte: string) => {
    const e = [...sur.querySelectorAll<HTMLElement>('span')].find((x) => x.textContent === texte && Number(x.style.opacity) > 0.4)!; // prettier-ignore
    return Number(/translate\([^,]+, ([\d.-]+)px/.exec(e.style.transform)![1]);
  };

  it('l ecran retrecit sous sa fiche : les six noms s en vont, le sien reste ; il s agrandit, ils reviennent', () => {
    reponses['accuse'] = 1;
    const a = monter();
    a.etat('fiche', { entree: true, avant: 'cas' });
    passe(a, 1500);
    const noms = () => [...sur.querySelectorAll('button')].filter((b) => !b.hidden && b.textContent).length; // prettier-ignore
    expect(noms()).toBe(6);
    taille = [320, 568];
    passe(a, 1500);
    expect([noms(), vu('Le voisin'), vu('mot accuse')]).toEqual([0, 1, 1]);
    taille = [844, 844];
    passe(a, 1500);
    expect(noms()).toBe(6);
  });

  it('sur une scene basse, aucun nom du marche ne monte sur la ligne qui dit d ou il vient', () => {
    taille = [320, 480];
    const a = monter();
    a.etat('trois', { entree: true, avant: 'temps' });
    passe(a, 4000);
    // That line stands 13 px under the bar ; two lines of 14 px need 17 between their middles.
    expect(hauteurDe('mot quand')).toBeGreaterThan(64 + 13 + 17);
  });

  it.each([[230], [270], [300], [340], [500]])(
    '« Ça remonte » ne descend jamais sur le nom de l entree : pied de la scene a %s',
    (b) => {
      taille = [360, 640];
      pied = b;
      // The entry high on the stage, as on a small phone: the sentence is held under the bar, right over its name.
      const d = donnees();
      d.vues['long'] = [d.vues['long']![0]!, d.vues['long']![1]!, 5, 24];
      const a = monter(d);
      a.etat('choix', { entree: true, avant: 'cas' });
      passe(a, 3000);
      a.etat('choix', { choix: 0, juste: false });
      let vues = 0;
      for (let i = 0; i < 120; i++) {
        passe(a, 50);
        const long = vu('mot remonte');
        if (Math.max(long, vu('mot remonteCourt')) < 0.5) continue;
        vues += 1;
        // Two lines round its middle, then the name of the entry: 34 px between the two, or one line.
        if (long > 0.5) expect(hauteurDe('mot entree') - hauteurDe('mot remonte')).toBeGreaterThan(34); // prettier-ignore
      }
      expect(vues).toBeGreaterThan(5);
    },
  );

  it('sans mouvement, chaque moment arrive a son image en deux passages', () => {
    calme = true;
    const a = monter();
    const vues: string[] = [];
    for (const [m, dernier] of [
      ['ouvre', 'mot achat'],
      ['qui', 'mot perdu'],
      ['temps', 'mot stop'],
      ['trois', 'mot quand'],
      ['choix', 'mot arret'],
      ['fin', 'mot ou'],
    ] as const) {
      // prettier-ignore
      a.etat(m, { entree: true, avant: 'x' });
      passe(a, 300);
      if (vu(dernier) > 0.4) vues.push(m);
    }
    expect(vues).toEqual(['ouvre', 'qui', 'temps', 'trois', 'choix', 'fin']);
  });
});
