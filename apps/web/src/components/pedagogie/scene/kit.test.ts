// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defautsDeScene } from './controle-scene';
import { creerBouton, creerCourbe, creerEtiquette, creerPoignee, creerSvg, type ReglagePoignee } from './kit'; // prettier-ignore

/** A stage of 400 by 400, and what stands on it, each thing where the test puts it: jsdom lays nothing out. */
const boite = (e: Element, x: number, y: number, l: number, h: number) =>
  vi.spyOn(e, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, l, h));
let sur: HTMLElement;
let svg: SVGSVGElement;
const perdu = vi.fn();
beforeEach(() => {
  document.body.innerHTML = '<svg></svg><div id="sur"></div>';
  svg = document.querySelector('svg')!;
  sur = document.querySelector('#sur')!;
  boite(sur, 0, 0, 400, 400);
  perdu.mockClear();
});
afterEach(() => vi.restoreAllMocks());

const pointe = (e: Element, type: string, x: number, y: number) =>
  e.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }), { pointerId: 1 })); // prettier-ignore
const touche = (e: Element, key: string, type = 'keydown', repeat = false) =>
  e.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true, repeat }));

describe('une poignee, dans tous les sens', () => {
  let v = 2;
  const lache = vi.fn();
  const poser = (plus: Partial<ReglagePoignee> = {}) => {
    v = 2;
    lache.mockClear();
    const p = creerPoignee(sur, svg, 'Combien', 'rond', { min: 0, max: 5, pas: 1, lire: () => v, ecrire: (x) => (v = x), valeurA: (x) => x / 80, lache, ...plus }, perdu); // prettier-ignore
    const e = sur.querySelector('button')!;
    p.place(160, 200);
    boite(e, 132, 172, 56, 56);
    return { p, e };
  };

  it('suit le doigt la ou il l a prise, et s arrete a ses bouts', () => {
    const { e } = poser({ sens: 'horizontal' });
    pointe(e, 'pointerdown', 170, 200);
    pointe(e, 'pointermove', 170, 200);
    // Held ten pixels to the right of its middle: it has not jumped.
    expect(v).toBe(2);
    pointe(e, 'pointermove', 250, 200);
    expect(v).toBe(3);
    pointe(e, 'pointermove', 4000, 200);
    expect(v).toBe(5);
    pointe(e, 'pointerup', 4000, 200);
    expect(lache).toHaveBeenCalledExactlyOnceWith(5);
    pointe(e, 'pointermove', 0, 200);
    expect(v).toBe(5);
  });

  it('repond aux fleches, et se dit en mots', () => {
    const { p, e } = poser({ sens: 'horizontal', dire: (x) => `${x} sur 5` });
    expect(e.getAttribute('role')).toBe('slider');
    expect(e.getAttribute('aria-label')).toBe('Combien');
    expect(e.getAttribute('aria-orientation')).toBe('horizontal');
    touche(e, 'ArrowRight');
    expect(v).toBe(3);
    touche(e, 'Home');
    expect(v).toBe(0);
    touche(e, 'ArrowLeft');
    expect(v).toBe(0);
    p.place(0, 200);
    expect(e.getAttribute('aria-valuetext')).toBe('0 sur 5');
  });

  it('hors jeu, elle reste en vue et sous le clavier, le dit, et ne bouge plus ; rendue, elle repond', () => {
    const { p, e } = poser({ sens: 'horizontal' });
    p.etat('inactif');
    expect([e.getAttribute('aria-disabled'), e.hidden]).toEqual(['true', false]);
    pointe(e, 'pointerdown', 160, 200);
    pointe(e, 'pointermove', 320, 200);
    touche(e, 'ArrowRight');
    expect(v).toBe(2);
    p.etat('vif');
    touche(e, 'ArrowRight');
    expect(v).toBe(3);
  });

  it('une poignee nommee se tient par son milieu quand on le demande', () => {
    const tenue = (ancre?: 'm') => {
      const p = creerPoignee(sur, svg, 'Stop', 'stop', { min: 0, max: 5, pas: 1, lire: () => 1, ecrire: () => undefined, valeurA: () => 1, ...(ancre ? { ancre } : {}) }, perdu); // prettier-ignore
      p.place(100, 50);
      return [...sur.querySelectorAll('button')].at(-1)!.style.transform;
    };
    expect(tenue()).toContain('translate(-100%');
    expect(tenue('m')).toContain('translate(-50%');
  });

  it('une etiquette grande le dit a la feuille, et le controle la voit comme les autres', () => {
    creerEtiquette(sur, 'moins 1 %', 'blanc', { taille: 'grande' });
    creerEtiquette(sur, 'un nom');
    expect([...sur.querySelectorAll('span')].map((e) => e.dataset['taille'])).toEqual(['grande', undefined]); // prettier-ignore
  });

  it('aux pas fins, dit sa vraie valeur, jamais seulement son premier ou son dernier bout', () => {
    const { p, e } = poser({ max: 1, pas: 0.05, valeurA: (x) => x / 400 });
    v = 0.35;
    p.place(140, 200);
    expect([e.getAttribute('aria-valuenow'), e.getAttribute('aria-valuemax')]).toEqual([
      '0.35',
      '1',
    ]);
  });

  it('toute la scene la tire quand on le demande, jamais quand elle est cachee', () => {
    const { p } = poser({ partout: true });
    expect(svg.hasAttribute('data-tire')).toBe(true);
    pointe(svg, 'pointerdown', 300, 100);
    pointe(svg, 'pointermove', 380, 100);
    expect(v).toBe(3);
    pointe(svg, 'pointerup', 380, 100);
    p.place(160, 200, 0);
    expect(svg.hasAttribute('data-tire')).toBe(false);
    pointe(svg, 'pointerdown', 300, 100);
    pointe(svg, 'pointermove', 100, 100);
    expect(v).toBe(3);
  });

  it('cachee pendant qu il la tient au clavier, elle rend la main au titre', () => {
    const { p, e } = poser();
    e.focus();
    p.place(160, 200, 0);
    expect(e.hidden).toBe(true);
    expect(perdu).toHaveBeenCalledTimes(1);
    p.place(160, 200, 0);
    expect(perdu).toHaveBeenCalledTimes(1);
  });
});

describe('un bouton pose sur la scene', () => {
  it('dit ses etats, et hors jeu ne repond plus', () => {
    const t = vi.fn();
    const b = creerBouton(sur, '', { genre: 'lampe', nom: 'Éteindre', touche: t }, perdu);
    const e = sur.querySelector('button')!;
    b.place(100, 100);
    boite(e, 72, 72, 56, 56);
    b.etat('allume');
    expect(e.getAttribute('aria-pressed')).toBe('true');
    e.click();
    expect(t).toHaveBeenLastCalledWith(100, 100);
    pointe(e, 'click', 90, 80);
    e.dispatchEvent(new MouseEvent('click', { detail: 1, clientX: 90, clientY: 80 }));
    expect(t).toHaveBeenLastCalledWith(90, 80);
    b.etat('eteint');
    expect(e.getAttribute('aria-pressed')).toBe('false');
    t.mockClear();
    b.etat('allume');
    b.etat('inactif');
    e.click();
    expect(t).not.toHaveBeenCalled();
    // Off for good, and still there for who reads with a keyboard.
    expect([e.disabled, e.getAttribute('aria-disabled'), e.hasAttribute('aria-pressed')]).toEqual([
      false,
      'true',
      false,
    ]);
  });

  it('se tient : au doigt, a la touche, et d un simple clic pour qui ne peut pas tenir', () => {
    const vu: boolean[] = [];
    const b = creerBouton(sur, 'Tiens', { tient: (oui) => void vu.push(oui) }, perdu);
    const e = sur.querySelector('button')!;
    b.place(100, 100);
    pointe(e, 'pointerdown', 100, 100);
    pointe(e, 'pointerup', 100, 100);
    e.dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(vu).toEqual([true, false]);
    touche(e, ' ');
    touche(e, ' ', 'keydown', true);
    touche(e, ' ', 'keyup');
    expect(vu).toEqual([true, false, true, false]);
    e.click();
    e.click();
    expect(vu).toEqual([true, false, true, false, true, false]);
  });

  it('sur une scene grandie avec l ecran, le doigt tombe ou il se pose', () => {
    const t = vi.fn();
    // Drawn for 400 px, shown on 800: a place of the screen is worth half of it on the drawing.
    boite(sur, 100, 50, 800, 600);
    Object.defineProperty(sur, 'offsetWidth', { value: 400, configurable: true });
    const b = creerBouton(sur, 'Ici', { touche: t }, perdu);
    const e = sur.querySelector('button')!;
    b.place(100, 100);
    e.dispatchEvent(new MouseEvent('click', { detail: 1, clientX: 300, clientY: 250 }));
    expect(t).toHaveBeenLastCalledWith(100, 100);
    boite(e, 260, 210, 80, 80);
    e.click();
    expect(t).toHaveBeenLastCalledWith(100, 100);
  });

  it('jamais plus petit que le bout d un doigt', () => {
    creerBouton(sur, '', { genre: 'zone', nom: 'Ici' }, perdu).taille(10, 200);
    const { width, height } = sur.querySelector('button')!.style;
    expect([width, height]).toEqual(['44px', '200px']);
  });
});

describe('une courbe', () => {
  it('rend le point d une valeur, et la valeur du point le plus proche', () => {
    const trace = creerSvg('path', { d: 'M0 0H100' }, svg);
    // jsdom has no geometry: a straight line of a hundred.
    Object.assign(trace, { getTotalLength: () => 100, getPointAtLength: (l: number) => ({ x: l, y: 0 }) }); // prettier-ignore
    const c = creerCourbe(trace);
    expect(c.point(0.25)).toEqual([25, 0]);
    expect(c.point(3)).toEqual([100, 0]);
    expect(c.proche(33.3, 40)).toBeCloseTo(0.333, 3);
    expect(c.proche(-50, 0)).toBe(0);
    expect(c.proche(900, 9)).toBe(1);
  });
});

describe('le controle d une scene au repos', () => {
  const poser = (...l: [string, number, number, number, number][]) => {
    document.body.innerHTML =
      '<article class="fx-scene"><header class="fx-scene-fil"></header><section class="fx-scene-moment" data-la=""><div class="fx-scene-dits"><h2>Un titre</h2></div></section><div class="fx-scene-surface"></div></article>';
    const q = (s: string) => document.querySelector(s)!;
    boite(q('.fx-scene'), 0, 0, 390, 844);
    boite(q('.fx-scene-fil'), 0, 0, 390, 64);
    boite(q('.fx-scene-dits'), 22, 500, 346, 300);
    boite(q('h2'), 22, 500, 346, 40);
    for (const [html, x, y, w, h] of l) {
      q('.fx-scene-surface').insertAdjacentHTML('beforeend', html);
      boite(q('.fx-scene-surface').lastElementChild!, x, y, w, h);
    }
    return defautsDeScene(document);
  };
  const B = '<button>Un</button>';

  it('ne dit rien d une scene saine', () => {
    expect(poser([B, 100, 100, 56, 56], ['<span>la gare</span>', 100, 170, 60, 17])).toEqual([]);
  });

  it.each([
    [
      'deux boutons qui se couvrent',
      [
        [B, 100, 100, 56, 56],
        ['<button>Deux</button>', 140, 100, 56, 56],
      ],
      'chevauche : Un / Deux',
    ],
    [
      'un nom sous un bouton',
      [
        [B, 100, 100, 56, 56],
        ['<span>nom</span>', 110, 110, 30, 17],
      ],
      'chevauche : Un / nom',
    ],
    ['un bouton qui sort', [[B, 360, 100, 56, 56]], 'sort de la scene : Un'],
    ['un bouton sous la barre', [[B, 100, 40, 56, 56]], 'sous la barre : Un'],
    ['un nom sous le titre', [['<span>nom</span>', 100, 505, 30, 17]], 'sous les mots : nom'],
    ['une cible trop petite', [[B, 100, 100, 30, 56]], 'cible de moins de 44 px : Un'],
  ] as [string, [string, number, number, number, number][], string][])('voit %s', (_, l, dit) => {
    expect(poser(...l)).toContain(dit);
  });

  it('voit des noms qui ne sont plus poses sur le dessin', () => {
    poser();
    const scene = document.querySelector('.fx-scene')!;
    scene.insertAdjacentHTML('afterbegin', '<svg class="fx-scene-dessin"></svg>');
    const [dessin, surface] = ['.fx-scene-dessin', '.fx-scene-surface'].map((s) => scene.querySelector(s)!); // prettier-ignore
    boite(dessin!, 0, 0, 390, 844);
    boite(surface!, 0, 0, 390, 844);
    expect(defautsDeScene(document)).toEqual([]);
    boite(surface!, -40, -80, 390, 844);
    expect(defautsDeScene(document)).toContain('les noms ne sont pas poses sur le dessin');
  });

  it('voit un trait du dessin qui passe dans les lettres d un nom, pas celui qui passe dessous, ni une trace', () => {
    const avec = (y: number, plus: string, autour = '', dessus = '') => {
      poser(['<span>nom</span>', 100, 170, 60, 17]);
      const scene = document.querySelector('.fx-scene')!;
      scene.insertAdjacentHTML('afterbegin', `<svg class="fx-scene-dessin"><g ${autour}><path style="${plus}"></path></g>${dessus}</svg>`);
      boite(scene.querySelector('svg')!, 0, 0, 400, 400);
      boite(scene.querySelector('.fx-scene-surface')!, 0, 0, 400, 400);
      boite(scene.querySelector('path')!, 20, y, 300, 1.6);
      if (dessus) boite(scene.querySelector('rect')!, 0, 0, 400, 400);
      return defautsDeScene(document);
    };
    expect(avec(178, 'stroke: red; stroke-width: 1.6')).toEqual(['trait sur le nom : nom']);
    expect(avec(187, 'stroke: red; stroke-width: 1.6')).toEqual([]);
    expect(avec(178, 'stroke: red; stroke-width: 1.6; stroke-opacity: 0.2')).toEqual([]);
    expect(avec(178, 'stroke: red; stroke-width: 1.6', 'clip-path="url(#rond)"')).toEqual([]);
    expect(avec(178, 'stroke: url(#fondu); stroke-width: 1.6')).toEqual([]);
    const nuit = '<rect style="fill: url(#nuit)"></rect>';
    expect(avec(178, 'stroke: red; stroke-width: 1.6', '', nuit)).toEqual([]);
  }); // prettier-ignore

  it('suit une courbe, un cercle, un trait qui s efface : vus la ou leur encre passe dans les lettres, pas ailleurs', () => {
    /** A line that sags to `creux` in its middle, 400 long, its paint fading at its two ends. */
    const avec = (balise: string, creux: number, x: number, plus = 'stroke: red') => {
      poser([`<span>nom</span>`, x, 170, 60, 17]);
      const scene = document.querySelector('.fx-scene')!;
      scene.insertAdjacentHTML('afterbegin', `<svg class="fx-scene-dessin"><defs><linearGradient id="fil" gradientUnits="userSpaceOnUse" x1="0" x2="400"><stop offset="0" stop-opacity="0"/><stop offset="50%" stop-opacity="1"/><stop offset="1" stop-opacity="0"/></linearGradient><linearGradient id="boite"></linearGradient></defs><${balise} style="${plus}; stroke-width: 3"></${balise}></svg>`);
      boite(scene.querySelector('svg')!, 0, 0, 400, 400);
      boite(scene.querySelector('.fx-scene-surface')!, 0, 0, 400, 400);
      const trait = scene.querySelector(balise)!;
      boite(trait, 0, 100, 400, creux - 100);
      Object.assign(trait, {
        getTotalLength: () => 200,
        // Drawn at half the size of the screen: the points of a line are those of its drawing.
        getPointAtLength: (d: number) => ({ x: d, y: (creux - 50 * (Math.abs(d - 100) / 100)) / 2 }),
        getScreenCTM: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }),
      });
      return defautsDeScene(document);
    };
    for (const balise of ['path', 'circle']) {
      expect(avec(balise, 180, 170)).toEqual(['trait sur le nom : nom']);
      // Its box holds the name, the line goes under it.
      expect(avec(balise, 210, 170)).toEqual([]);
    }
    expect(avec('path', 180, 170, 'stroke: url(#fil)')).toEqual(['trait sur le nom : nom']);
    expect(avec('path', 210, 60, 'stroke: red')).toEqual(['trait sur le nom : nom']);
    // The same place, where its paint has all but gone ; a paint that is not laid along the stage says nothing.
    expect(avec('path', 210, 60, 'stroke: url(#fil)')).toEqual([]);
    expect(avec('path', 180, 170, 'stroke: url(#boite)')).toEqual([]);
  }); // prettier-ignore

  it('voit deux noms trop proches l un au-dessus de l autre, jamais cote a cote', () => {
    const avec = (y: number, x = 80) => poser(['<span>Heures</span>', 100, 100, 60, 19], ['<span>Plus tard</span>', x, y, 90, 19]); // prettier-ignore
    expect(avec(121)).toEqual(['noms serres : Heures / Plus tard']);
    expect(avec(125)).toEqual([]);
    expect(avec(100, 162)).toEqual([]);
    // One text in two lines: the same edge, the same middle.
    expect([avec(121, 100), avec(121, 70), avec(121, 85)]).toEqual([[], [], []]);
  });

  it('voit une cible que ses voisines couvrent, pas celle que le defilement coupe', () => {
    const avec = (couvre: (x: number, y: number) => boolean, mot = 520, haut = 480) => {
      poser();
      const place = document.createElement('div');
      place.className = 'fx-scene-mots';
      const section = document.querySelector('section')!;
      section.replaceWith(place);
      place.append(section);
      boite(place, 0, haut, 390, 844 - haut);
      document.querySelector('.fx-scene-dits')!.insertAdjacentHTML('beforeend', '<p>Un <button>mot</button></p>'); // prettier-ignore
      const e = document.querySelector<HTMLElement>('.fx-scene-dits button')!;
      boite(e, 100, mot, 60, 44);
      document.elementFromPoint = (x, y) => (x >= 100 && x < 160 && y >= mot && y < mot + 44 && !couvre(x, y) ? e : place); // prettier-ignore
      return defautsDeScene(document);
    };
    try {
      expect(avec(() => false)).toEqual([]);
      // The line after it lies over its foot.
      expect(avec((_x, y) => y > 552)).toEqual(['ne repond que sur 60 x 33 px : mot']);
      expect(avec(() => true)).toEqual(['ne repond que sur 0 x 0 px : mot']);
      // Its place cuts it: for good when the words stand at their top, for a moment when they have scrolled.
      expect(avec((_x, y) => y < 540, 520, 540)).toContain('ne repond que sur 60 x 24 px : mot');
      expect(avec((_x, y) => y > 844, 820)).toEqual([]);
      // Two words of the trade, one line over the other: they share the room between, each keeps its letters.
      const autre = Object.assign(document.createElement('button'), { className: 'fx-mot' });
      const deux = (des: number) => {
        avec(() => false);
        const e = document.querySelector<HTMLElement>('.fx-scene-dits button')!;
        const seul = document.elementFromPoint;
        document.elementFromPoint = (x, y) => (y > des ? autre : seul.call(document, x, y));
        const sans = defautsDeScene(document);
        e.className = 'fx-mot';
        return [sans, defautsDeScene(document)];
      };
      expect(deux(552)).toEqual([['ne repond que sur 60 x 33 px : mot'], []]);
      expect(deux(545)[1]).toEqual(['ne repond que sur 60 x 26 px : mot']);
    } finally {
      Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('voit deux blocs de mots dont les lettres se touchent, jamais la place gardee a des mots caches', () => {
    const haut = (n: Node) => (n.textContent === 'Un titre' ? 500 : Number(n.parentElement!.dataset['y']));
    Range.prototype.getBoundingClientRect = function (this: Range) {
      return new DOMRect(22, haut(this.startContainer.firstChild ?? this.startContainer), 200, 30);
    };
    const avec = (y: number, style = '') => {
      poser();
      document.querySelector('h2')!.style.fontSize = '18px';
      document.querySelector('.fx-scene-dits')!.insertAdjacentHTML('beforeend', `<p data-y="${y}" style="font-size: 16px; ${style}">une ligne</p>`);
      return defautsDeScene(document);
    };
    try {
      expect(avec(528)).toEqual(['mots colles : Un titre / une ligne']);
      expect(avec(532)).toEqual([]);
      expect(avec(510, 'visibility: hidden')).toEqual([]);
      // Beside a number three times as large, the box says nothing of the letters.
      expect(avec(518, 'font-size: 60px')).toEqual([]);
    } finally {
      Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
    }
  }); // prettier-ignore

  it('des mots a cote de la scene ne lui prennent pas sa hauteur', () => {
    poser();
    const place = document.createElement('div');
    place.className = 'fx-scene-mots';
    const section = document.querySelector('section')!;
    section.replaceWith(place);
    place.append(section);
    boite(document.querySelector('.fx-scene')!, 0, 0, 844, 390);
    boite(document.querySelector('.fx-scene-dits')!, 422, 10, 400, 370);
    boite(document.querySelector('h2')!, 422, 10, 400, 60);
    boite(place, 422, 0, 422, 390);
    expect(defautsDeScene(document)).toEqual([]);
    boite(place, 0, 0, 844, 390);
    expect(defautsDeScene(document).join()).toContain('mots trop hauts');
  });

  it('un nom sous sa propre zone se touche bien ; un bouton sous une zone, jamais', () => {
    const zone = '<button data-genre="zone" aria-label="La ligne"></button>';
    expect(poser(['<span>nom</span>', 60, 160, 80, 17], [zone, 20, 140, 350, 60])).toEqual([]);
    expect(poser([B, 60, 145, 50, 50], [zone, 20, 140, 350, 60])).toContain(
      'chevauche : Un / La ligne',
    );
  });

  it('des mots plus longs que leur place defilent : ce qui en sort ne couvre rien', () => {
    poser(['<span>nom</span>', 100, 150, 30, 17]);
    const section = document.querySelector('section')!;
    const place = document.createElement('div');
    place.className = 'fx-scene-mots';
    section.replaceWith(place);
    place.append(section);
    boite(document.querySelector('.fx-scene-dits')!, 22, -40, 346, 860);
    boite(document.querySelector('h2')!, 22, -40, 346, 300);
    expect(defautsDeScene(document).join()).toContain('mots trop hauts');
    boite(place, 0, 204, 390, 640);
    expect(defautsDeScene(document)).toEqual([]);
  });

  it('une zone peut porter un bouton plus petit ; un nom efface ne compte pas', () => {
    const zone = '<button data-genre="zone" aria-label="L eau"></button>';
    expect(poser([zone, 20, 100, 350, 300], [B, 100, 150, 56, 56])).toEqual([]);
    expect(poser([B, 100, 100, 56, 56], ['<span style="opacity:0">nom</span>', 110, 110, 30, 17])).toEqual([]); // prettier-ignore
  });
});
