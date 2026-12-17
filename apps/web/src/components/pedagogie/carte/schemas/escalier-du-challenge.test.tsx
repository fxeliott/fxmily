// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import {
  HAUT,
  LARGE,
  hauteur,
  marches,
  masque,
  passes,
  sol,
} from '@/lib/pedagogie/gravure/escalier-du-challenge';

import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';
import { Schema } from './escalier-du-challenge';

/** The stairs of a challenge as a member meets them. Fictive lines only. */
const LIGNES = [
  'Epreuve fictive : atteindre un objectif fictif sans franchir une limite fictive.',
  'Passee : la suite, ou le compte fictif.',
  'Selon le cas : aucune, seule, double ou triple epreuves fictives.',
];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="escalier-du-challenge"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={1}
        videoId={null}
      />
    </div>,
  );
  const q = <E extends Element>(s: string) => [...container.querySelectorAll<E>(s)];
  const regle = () => container.querySelector<HTMLInputElement>('input[type="range"]');
  const tenue = () => container.querySelector<HTMLElement>('.fx-tenue')!;
  return {
    container,
    q,
    regle,
    tenue,
    mot: (nom: string) => q<HTMLElement>(`[data-mot="${nom}"]`).map((e) => e.textContent),
    tenirA: (t: number) => fireEvent.input(regle()!, { target: { value: String(t * 100) } }),
    v: (nom: string) => tenue().style.getPropertyValue(nom),
    phrases: () => q('.fx-pf-phrases > li').map((e) => e.textContent!.replace(/\s/g, ' ')),
  };
}

/** Motion allowed, and nothing that plays by itself. */
function permettre(images: FrameRequestCallback[] = []) {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {});
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const lieu = (x: number, y: number) => [enPart(x, LARGE), enPart(y, HAUT)].map(Number.parseFloat);
const place = ({ style }: HTMLElement) => [style.left, style.top].map(Number.parseFloat);
const yA = (n: number, t: number) => enPart(hauteur(n, t), HAUT);

/** Reduced motion unless a test allows it: the drawings are whole and still. */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

describe('escalier du challenge', () => {
  it('au repos le dessin est entier : deux epreuves, le compte du haut, chacun son nom', () => {
    const c = poser();
    expect(c.regle()!.value).toBe('100');
    expect(c.q('.fx-pf-scene')[0]!.getAttribute('data-epreuves')).toBe('2');
    expect(c.mot('epreuve')).toEqual(['Epreuve fictive', 'Epreuve fictive']);
    expect(c.mot('sommet')).toEqual(['le compte fictif']);
    expect([c.mot('objectif'), c.mot('limite')]).toEqual([
      ['un objectif fictif'],
      ['une limite fictive'],
    ]);
    const scene = c.q<HTMLElement>('.fx-pf-scene')[0]!;
    expect(scene.style.getPropertyValue('--fx-main-fin')).toBe(yA(2, 1));
  });

  it('choisir trois epreuves dessine trois marches ; un point n est pose que sur un objectif atteint', () => {
    const c = poser();
    fireEvent.click(c.q<HTMLInputElement>('input[type="radio"]')[3]!);
    expect(c.q('.fx-pf-scene')[0]!.getAttribute('data-epreuves')).toBe('3');
    expect([c.mot('epreuve').length, c.mot('sommet').length]).toEqual([3, 1]);
    const points = c.q<HTMLElement>('.fx-pf-decide').map(place);
    expect(points).toEqual([0, 1].map((k) => lieu(marches(3)[k]!.fin, marches(3)[k]!.objectif!)));
    expect(c.q('.fx-pf-marche').map((e) => e.getAttribute('data-etape'))).toEqual([
      'epreuve',
      'epreuve',
      'epreuve',
      'sommet',
    ]);
  });

  it('sans epreuve : ni objectif, ni limite, ni passage, le compte du haut seul', () => {
    const c = poser();
    fireEvent.click(c.q<HTMLInputElement>('input[type="radio"]')[0]!);
    expect([c.mot('epreuve'), c.mot('objectif'), c.mot('limite')]).toEqual([[], [], []]);
    expect(c.mot('sommet')).toEqual(['le compte fictif']);
    expect(c.q('[data-trait="passage"], .fx-pf-decide')).toEqual([]);
    expect(c.q('[data-trait="courbe"]').length).toBe(1);
    const nom = place(c.q<HTMLElement>('[data-mot="sommet"]')[0]!)[1]!;
    for (const [, y] of passes(0)[0]!) expect(nom).toBeLessThan(lieu(0, y - 8)[1]!);
  });

  it('la phrase du choix se lit entiere, dans son ordre, et nomme le groupe', () => {
    const c = poser();
    const groupe = c.q('[role="radiogroup"]')[0]!;
    expect(groupe.textContent!.replace(/\s+/g, ' ')).toBe(LIGNES[2]);
    const nom = c.q('[id]').find((e) => e.id === groupe.getAttribute('aria-labelledby'))!;
    expect(nom.textContent!.replace(/\s/g, ' ').trim()).toBe('Selon le cas :');
    expect(c.q('label').map((e) => e.textContent)).toEqual(['aucune', 'seule', 'double', 'triple']);
    expect(c.phrases()).toEqual(LIGNES.slice(0, 2));
  });

  it('une minute dans la phrase du choix se lit comme dans les autres, jamais son repere', () => {
    const repere = `[${'1'.repeat(7)} 1:05]`;
    const c = poser([LIGNES[0]!, LIGNES[1]!, LIGNES[2]!.replace(/\.$/, ` ${repere}.`)]);
    const fin = c.q('.fx-pf-modele-fin')[0]!.textContent!;
    expect(fin).toContain('epreuves fictives');
    expect(fin).not.toContain('[1111111');
  });

  it('le repere suit la ligne, et son faisceau s arrete sur la marche', () => {
    const c = poser();
    for (const t of [0, 0.2, 0.5, 0.77, 1]) {
      c.tenirA(t);
      expect(c.v('--fx-main-y')).toBe(yA(2, t));
      expect(c.v('--fx-pf-sol')).toBe(enPart(HAUT - sol(2, t), HAUT));
    }
  });

  it('changer de nombre pose le repere sur la nouvelle ligne, la ou la main etait', () => {
    const c = poser();
    c.tenirA(0.4);
    fireEvent.click(c.q<HTMLInputElement>('input[type="radio"]')[1]!);
    expect(c.v('--fx-t')).toBe('0.4000');
    expect(c.v('--fx-main-y')).toBe(yA(1, 0.4));
    expect(c.v('--fx-pf-sol')).toBe(enPart(HAUT - sol(1, 0.4), HAUT));
  });

  it('choisir un nombre rejoue le dessin la ou le mouvement est permis', () => {
    permettre();
    const c = poser();
    expect(c.tenue().getAttribute('data-joue')).toBe('0');
    fireEvent.click(c.q<HTMLInputElement>('input[type="radio"]')[1]!);
    expect(c.tenue().getAttribute('data-joue')).toBe('1');
  });

  it('une seule ligne bleue par marche, du meme trait, et aucune au compte du haut', () => {
    const c = poser();
    expect(c.q('.fx-pf-pousse path').map((e) => e.getAttribute('data-trait'))).toEqual([
      'passage',
      'courbe',
      'courbe',
    ]);
    const masques = c.q<SVGElement>('.fx-pf-lumiere > svg').map((e) => e.style.maskImage);
    expect(masques[0]!.split('transparent').length).toBe(masque(2).split('transparent').length);
  });

  it('le premier objectif a son mot sur son fil, la limite sous le sien, au debut de la marche', () => {
    const c = poser();
    const premiere = marches(2)[0]!;
    const un = (m: string) => place(c.q<HTMLElement>(`[data-mot="${m}"]`)[0]!);
    expect(un('objectif')).toEqual(lieu(premiere.debut, premiere.objectif!));
    expect(un('limite')).toEqual(lieu(premiere.debut, premiere.limite));
  });

  it('chaque marche porte son nom dans son couloir, pas sous la limite d une autre', () => {
    const c = poser();
    const ms = marches(2);
    const noms = c.q<HTMLElement>('[data-mot="epreuve"]').map(place);
    expect(noms).toEqual([0, 1].map((k) => lieu(ms[k]!.debut, ms[k]!.objectif!)));
    expect(place(c.q<HTMLElement>('[data-mot="sommet"]')[0]!)[1]).toBe(lieu(0, ms[2]!.limite)[1]);
  });

  it('un couloir, ses mots et sa lumiere s allument et s eteignent ensemble', () => {
    const c = poser();
    const temps = (e: HTMLElement | SVGElement) => [
      e.style.getPropertyValue('--fx-pf-nait'),
      e.style.getPropertyValue('--fx-pf-passe'),
    ];
    const dits = marches(2).map((m) => [m.nait.toFixed(4), m.passe.toFixed(4)]);
    expect(c.q<HTMLElement>('.fx-pf-marche').map(temps)).toEqual(dits);
    expect(c.q<SVGElement>('[data-trait="aire"]').map(temps)).toEqual(dits.slice(0, 2));
    const mots = ['objectif', 'limite', 'epreuve'].flatMap((m) =>
      c.q<HTMLElement>(`[data-mot="${m}"]`),
    );
    expect(mots.map(temps)).toEqual([dits[0], dits[0], dits[0], dits[1]]);
    expect(c.q<HTMLElement>('[data-mot="sommet"]').map(temps)).toEqual([dits[2]]);
  });

  it('des phrases qui ne disent plus ces mots se lisent, sans dessin', () => {
    for (const lignes of [
      ['Une phrase.', LIGNES[1]!, LIGNES[2]!],
      [LIGNES[0]!, 'Passee : la suite.', LIGNES[2]!],
      [LIGNES[0]!, LIGNES[1]!, 'Selon le cas : une ou deux.'],
      [...LIGNES, 'Une de trop.'],
      [],
    ]) {
      const c = poser(lignes);
      expect(c.q('.fx-pf-scene, input')).toEqual([]);
      const lu = c.container.textContent!.replace(/\s/g, ' ');
      for (const l of lignes) expect(lu).toContain(l);
      cleanup();
    }
  });

  it('escalier : le dessin est cache au lecteur d ecran, et la poignee est decrite par les phrases', () => {
    const c = poser();
    expect(c.q('.fx-pf-scene').map((e) => e.getAttribute('aria-hidden'))).toEqual(['true']);
    const id = c.regle()!.getAttribute('aria-describedby');
    const dites = c.q('[id]').find((e) => e.id === id)!;
    expect(dites.textContent!.replace(/\s/g, ' ')).toBe(LIGNES.slice(0, 2).join(''));
  });

  it('escalier : le repere reste sous le doigt : la marge de la poignee est celle du dessin', () => {
    const c = poser();
    const dessin = c.q<HTMLElement>('.fx-tenue-dessin')[0]!;
    dessin.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
    for (const x of [45, 500, 1000 - 45]) {
      act(() => {
        const e = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: x });
        Object.defineProperties(e, {
          pointerId: { value: 1 },
          isPrimary: { value: true },
          pointerType: { value: 'mouse' },
        });
        dessin.dispatchEvent(e);
      });
      expect(Number(c.regle()!.value)).toBeCloseTo(((x - 45) / (1000 - 2 * 45)) * 100, 1);
    }
  });

  it('escalier : Rejouer n existe que la ou le mouvement est permis, et rejoue du debut a la fin', () => {
    expect(poser().q('[data-rejouer] button')).toEqual([]);
    cleanup();
    const images: FrameRequestCallback[] = [];
    permettre(images);
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const c = poser();
    expect(c.tenue().getAttribute('data-joue')).toBe('0');
    const bouton = c.q<HTMLButtonElement>('[data-rejouer] button')[0]!;
    expect(bouton.textContent).toBe(COPY['carte.schema.rejouer']);
    fireEvent.click(bouton);
    expect(c.tenue().getAttribute('data-joue')).toBe('1');
    const jouerA = (ms: number) => act(() => images.pop()!(ms));
    jouerA(400);
    expect(c.v('--fx-t')).toBe('0.0000');
    jouerA(400 + 2600 / 2);
    expect(c.v('--fx-t')).toBe('0.5000');
    jouerA(400 + 2600);
    expect(c.v('--fx-t')).toBe('1.0000');
    expect(images).toEqual([]);
  });

  it('escalier : le rond tenu est sur tout le dessin, et sa marge est celle de la feuille', () => {
    const scene = poser().q<HTMLElement>('.fx-pf-scene')[0]!;
    expect(scene.lastElementChild!.className).toBe('fx-main-bout');
    expect(scene.style.getPropertyValue('--fx-pf-de')).toBe('4.50%');
  });

  it('escalier : deux planches sur la page : chaque peinture garde la sienne', () => {
    const { container } = render(
      <>
        <Schema id="a" lignes={LIGNES} texte="" attributs={{}} carte={1} videoId={null} />
        <Schema id="b" lignes={LIGNES} texte="" attributs={{}} carte={1} videoId={null} />
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const prises = [...container.innerHTML.matchAll(/url\(#([^)"&]+)\)/g)].map((m) => m[1]!);
    expect(prises.length).toBeGreaterThan(1);
    expect(prises.every((p) => ids.includes(p) && /^[a-zA-Z0-9_-]+$/.test(p))).toBe(true);
  });
});
