// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Arret } from '@/lib/pedagogie/ligne-du-parcours';

import { creerFrein, elan, monterLeLieu, VIE_MS, type Lieu } from './lieu-de-la-ligne';

/**
 * The stage of the line, its clock held by the test: how long it lives, where it goes, what it gives back. The canvas is a
 * stand-in that counts ; what it looks like is judged on the pictures of the bench, never here.
 */
const arret = (etat: Arret['etat'], petit = false): Arret => ({
  cle: `${etat}${petit}`,
  etat,
  petit,
  nom: 'Nom',
  titre: 'Titre',
  dit: '',
  lien: null,
});
const ARRETS = [arret('faite'), arret('ici'), arret('fermee'), arret('fermee')];

let files: FrameRequestCallback[] = [];
let t = 0;
let traits = 0;
let lenteur = 0;
/** Plays `ms` of images, 16 ms each ; stops asking when the stage does. */
const passe = (ms: number) => {
  for (const fin = t + ms; t < fin; ) {
    t += 16;
    const la = files;
    files = [];
    for (const f of la) f(t);
  }
};
const contexte = (canvas: HTMLCanvasElement) =>
  new Proxy(
    { canvas },
    {
      get: (o, k) => {
        if (k === 'canvas') return o.canvas;
        if (k === 'createLinearGradient' || k === 'createRadialGradient')
          return () => ({ addColorStop: () => undefined });
        if (k === 'stroke')
          return () => {
            traits += 1;
          };
        return () => undefined;
      },
      set: () => true,
    },
  );

const PAGE = `
  <canvas data-ligne-toile></canvas><div class="fx-ligne-voile"></div><div class="fx-ligne-doigt"></div>
  <span data-ligne-mot="chip"></span><span data-ligne-mot="due"></span>
  <div data-ligne-vue><div data-ligne-fil></div><div data-ligne-mots></div></div>`;
let racine: HTMLElement;
let lieu: Lieu | null = null;
const monter = (o: Partial<Parameters<typeof monterLeLieu>[1]> = {}) =>
  (lieu = monterLeLieu(racine, {
    vue: 'module',
    arrets: ARRETS,
    due: null,
    lent: false,
    calme: () => false,
    clair: () => false,
    ...o,
  }));
const y = () =>
  parseFloat(
    racine.querySelector<HTMLElement>('.fx-ligne-doigt')!.style.getPropertyValue('--fx-ligne-y'),
  );

beforeEach(() => {
  files = [];
  t = 0;
  traits = 0;
  lenteur = 0;
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => files.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {
    files = [];
  });
  let horloge = 1e6;
  vi.spyOn(performance, 'now').mockImplementation(() => (horloge += lenteur));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    return contexte(this) as never;
  });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(390);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(787);
  racine = document.createElement('div');
  racine.innerHTML = PAGE;
  document.body.append(racine);
});
afterEach(() => {
  lieu?.detruis();
  lieu = null;
  // What the last page handed on is spent, so no test starts on the line of another.
  racine.innerHTML = PAGE;
  monter()?.detruis();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('la vie de la ligne', () => {
  it('sans toile, elle ne se monte pas, et la page n en sait rien', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(monter()).toBeNull();
  });

  it('elle vit quatre secondes apres un geste, puis plus une image n est demandee', () => {
    monter();
    passe(1500);
    expect(files.length).toBe(1);
    passe(9000);
    expect(files.length).toBe(0);
    const repos = traits;
    passe(2000);
    expect(traits).toBe(repos);
    lieu!.choisis(2, true);
    expect(files.length).toBe(1);
    passe(VIE_MS + 1500);
    expect(files.length).toBe(0);
  });

  it('le souffle ralentit puis s arrete, sans saut', () => {
    const pas = Array.from({ length: 500 }, (_, i) => elan(i * 10));
    for (let i = 1; i < pas.length; i++)
      expect(pas[i]! - pas[i - 1]!).toBeGreaterThanOrEqual(-1e-6);
    expect(elan(VIE_MS)).toBeCloseTo(elan(VIE_MS - 1), 0);
    expect(elan(VIE_MS + 9999)).toBe(elan(VIE_MS));
  });

  it('mouvement reduit : tout est a sa place en deux images, rien ne respire', () => {
    monter({ calme: () => true });
    passe(200);
    expect(files.length).toBe(0);
    const apres = y();
    expect(apres).toBeGreaterThan(0);
    lieu!.vue('fini');
    passe(200);
    expect(files.length).toBe(0);
  });

  it('une salle ouverte par-dessus : la ligne finit sans etre vue, un seul dessin vit a la fois', () => {
    monter();
    passe(300);
    racine.style.visibility = 'hidden';
    passe(200);
    expect(files.length).toBe(0);
  });

  it('la foule des lignes n est redessinee que si la ligne respire : sous mouvement reduit, le doigt ne bouge que son anneau', () => {
    const FOULE = 90;
    monter();
    passe(9000);
    traits = 0;
    lieu!.choisis(3, true);
    passe(200);
    expect(traits).toBeGreaterThan(FOULE);
    lieu!.detruis();
    monter({ calme: () => true });
    passe(200);
    traits = 0;
    lieu!.choisis(2, true);
    passe(200);
    expect(traits).toBeGreaterThan(0);
    expect(traits).toBeLessThan(FOULE);
  });
});

describe('ou elle va', () => {
  it('ce qu il tient se trouve sous son doigt, du premier au dernier arret', () => {
    monter({ calme: () => true });
    passe(100);
    expect(lieu!.proche(0)).toBe(0);
    expect(lieu!.proche(390)).toBe(ARRETS.length - 1);
    expect(lieu!.proche(390 * 0.4)).toBe(1);
  });

  it('le serveur dit d autres arrets : la ligne les prend, sans garder ce qu il tenait', () => {
    monter({ calme: () => true });
    passe(100);
    lieu!.choisis(3, true);
    lieu!.pose([arret('faite'), arret('faite')], null);
    passe(100);
    expect(lieu!.proche(390)).toBe(1);
    // A stop that is no longer there is not held: nothing to throw.
    expect(() => lieu!.choisis(3, true)).not.toThrow();
  });

  it('d une page a l autre, la ligne repart d ou elle etait ; longtemps apres, elle renait', () => {
    monter({ vue: 'entree' });
    passe(5000);
    const laissee = y();
    lieu!.detruis();
    monter({ vue: 'module' });
    passe(16);
    // Handed on: it stands where he left it, then goes where this page wants it.
    expect(Math.abs(y() - laissee)).toBeLessThan(12);
    passe(5000);
    const voulue = y();
    expect(Math.abs(voulue - laissee)).toBeGreaterThan(20);
    lieu!.detruis();
    lenteur = 10_000;
    monter({ vue: 'entree' });
    lenteur = 0;
    passe(16);
    expect(Math.abs(y() - laissee)).toBeLessThan(12);
  });

  it('quittee, elle rend la memoire de ses toiles et ne redemande rien', () => {
    monter();
    passe(200);
    const toile = racine.querySelector('canvas')!;
    expect(toile.width).toBeGreaterThan(0);
    lieu!.detruis();
    expect([toile.width, toile.height, files.length]).toEqual([0, 0, 0]);
    lieu = null;
  });
});

describe('le frein d un appareil lent', () => {
  it('des images lourdes de suite descendent d un cran, deux crans au plus, jamais de retour', () => {
    const f = creerFrein();
    const note = (ms: number, n: number) =>
      Array.from({ length: n }, () => f.note(ms)).filter(Boolean);
    expect(note(20, 40)).toEqual([]);
    expect(f.niveau()).toBe(0);
    expect(note(90, 8)).toEqual([true]);
    expect(f.niveau()).toBe(1);
    note(90, 8);
    expect(f.niveau()).toBe(2);
    expect(note(90, 40)).toEqual([]);
    note(5, 80);
    expect(f.niveau()).toBe(2);
  });

  it('deux images bloquees de suite suffisent : le plus lent n attend pas la fin d une fenetre', () => {
    const f = creerFrein();
    expect([f.note(300), f.note(300)]).toEqual([false, true]);
    expect(f.niveau()).toBe(1);
    expect([f.note(300), f.note(20), f.note(300)]).toEqual([false, false, false]);
    expect(f.note(300)).toBe(true);
    expect(f.niveau()).toBe(2);
  });

  it('une seule image lente (un onglet qui revient) ne freine rien', () => {
    const f = creerFrein();
    for (let i = 0; i < 40; i++) f.note(i % 8 === 0 ? 900 : 12);
    expect(f.niveau()).toBe(0);
  });

  it('la page qui se reveille n est pas jugee : une demi-seconde lourde au depart garde toute la lumiere', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    lenteur = 300;
    monter();
    passe(480);
    lenteur = 0;
    passe(6000);
    // Two points for each one of the screen, as on a phone that keeps up.
    expect(racine.querySelector('canvas')!.width).toBe(780);
  });

  it('au dernier cran elle ne respire plus, mais va encore ou il le demande', () => {
    lenteur = 60;
    monter();
    passe(3200);
    lenteur = 0;
    passe(1200);
    // At rest well before its four seconds.
    expect(files.length).toBe(0);
    lieu!.choisis(3, true);
    passe(600);
    expect(files.length).toBe(0);
    const toile = racine.querySelector('canvas')!;
    expect(toile.width).toBe(390);
  });
});
