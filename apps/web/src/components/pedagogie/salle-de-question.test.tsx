// @vitest-environment jsdom
/**
 * The gesture of the room, as a hand makes it: the light slid, let go, taken back within the second ; then the next screen
 * comes by itself, or the review leaves, once. The page has a shape and a clock here: both are held by the test.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { tenter } = vi.hoisted(() => ({ tenter: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/(pedagogie)/formation/revoir/actions', () => ({ tenterRevisionAction: tenter }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  tenterTestAction: vi.fn(),
  expliquerErreurAction: vi.fn(async () => ({ ok: true })),
  declarerVisionnageAction: vi.fn(),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { COPY } from '@/lib/pedagogie/copy';
import { lieuxDe } from '@/lib/pedagogie/lieux';

import { Revision } from './revision';
import { ATTENTE_REPRISE_MS } from './salle-de-question';
import { poserLesNoms, type Pose, type Regie } from './scene/mise-en-scene';
import { TestDeNotion } from './test-de-notion';

/** A market that falls then climbs back: beside each candle, a neighbour stands lower, another higher. */
const BOUGIES = [200, 170, 140, 110, 80, 110, 140, 170, 200, 230]
  .map((p) => `${p},${p + 20},${p - 10},${p + 15}`)
  .join(' ');
const graphique = (...marques: string[]) => ({
  attributs: { id: 'question', paire: 'EURUSD', unite: 'H4', prix: 'video' },
  texte: [`@bougies ${BOUGIES}`, ...marques].join('\n'),
});

/* ---- The clock: nothing moves but when it is told to ---- */
let instant = 0;
let images = new Map<number, FrameRequestCallback>();
const avancer = (ms: number) =>
  act(async () => {
    for (const fin = instant + ms; instant < fin; ) {
      instant += Math.min(25, fin - instant);
      const ici = images;
      images = new Map();
      ici.forEach((f) => f(instant));
    }
    await Promise.resolve();
  });
const ecran = () => document.querySelector<HTMLElement>('.fx-q-ecran[data-la]')!;
/* ---- The shape: the zone is 300 wide, each of its three words 100 ---- */
const MOT = { devine: 50, plutot: 150, certain: 250 } as const;
const main = (type: string, x: number) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, button: 0 });
  Object.defineProperties(e, { isPrimary: { value: true }, pointerId: { value: 1 } });
  act(() => void ecran().querySelector('[data-tendre]')!.dispatchEvent(e));
};
/** What a hand does: it takes the light where it is, slides, and lets go. */
const glisser = (de: number, a: number) => {
  main('pointerdown', de);
  main('pointermove', (de + a) / 2);
  main('pointermove', a);
};
const etape = () => ecran().dataset['etape'];
const demande = () => ecran().querySelector('.fx-question-libelle')!.textContent;
const toucher = (texte: string) =>
  fireEvent.click(within(ecran()).getByText(texte).closest('label')!, { detail: 1 });

beforeEach(() => {
  tenter.mockReset();
  window.sessionStorage.clear();
  [instant, images] = [0, new Map()];
  let n = 0;
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
    images.set(++n, f);
    return n;
  });
  vi.stubGlobal('cancelAnimationFrame', (i: number) => images.delete(i));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const zone = this.closest('[data-tendre]');
    const i = zone ? [...zone.children].findIndex((e) => e.contains(this)) : -1;
    return new DOMRect(i < 0 ? 0 : i * 100, 0, !zone ? 0 : i < 0 ? 300 : 100, zone ? 100 : 0);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('la lumiere, sous la main', () => {
  const ITEMS = [
    { id: 'q-1', enonce: 'Que fais-tu ?', options: ['Rien', 'Tout', 'Un peu'] },
    { id: 'q-2', enonce: 'Que notes-tu ?', options: ['Ceci', 'Cela', 'Autre'] },
  ];
  const ouvrir = async () => {
    render(<TestDeNotion items={ITEMS} cleEtape="etape-fictive" membre="membre-fictif" />);
    await avancer(100);
    toucher('Rien');
    await avancer(100);
    expect(etape()).toBe('certitude');
  };
  const prise = () =>
    ecran().querySelector<HTMLInputElement>('[data-tendre] input:checked')?.value ?? null;

  it('lachee, elle prend le mot ou elle est ; la question suivante vient seule, apres la seconde, pas avant', async () => {
    await ouvrir();
    glisser(26, MOT.certain);
    // Held, it says over which word it stands, and takes nothing yet.
    expect(ecran().querySelector('[data-vif]')!.textContent).toBe(COPY['certitude.certain']);
    expect(prise()).toBeNull();
    main('pointerup', MOT.certain);
    expect(prise()).toBe('certain');
    await avancer(ATTENTE_REPRISE_MS - 100);
    expect(demande()).toContain('Que fais-tu');
    await avancer(200);
    expect(demande()).toContain('Que notes-tu');
    expect(etape()).toBe('choix');
  });

  it('reprise dans la seconde, l ecran attend, aussi longtemps qu il la tient ; c est le dernier mot qui compte', async () => {
    await ouvrir();
    glisser(26, MOT.certain);
    main('pointerup', MOT.certain);
    await avancer(700);
    main('pointerdown', MOT.certain);
    await avancer(4000);
    expect(demande()).toContain('Que fais-tu');
    main('pointermove', MOT.plutot);
    main('pointerup', MOT.plutot);
    await avancer(ATTENTE_REPRISE_MS - 100);
    expect(demande()).toContain('Que fais-tu');
    await avancer(200);
    expect(demande()).toContain('Que notes-tu');
    fireEvent.click(screen.getByRole('button', { name: `2 sur 2. ${COPY['salle.toutes']}` }));
    expect(
      screen.getByRole('button', { name: `Question 1, ${COPY['certitude.plutot']}` }),
    ).toBeTruthy();
  });

  it('un geste que le telephone interrompt ne choisit rien, et rien ne vient', async () => {
    await ouvrir();
    glisser(26, MOT.certain);
    main('pointercancel', MOT.certain);
    expect(prise()).toBeNull();
    await avancer(4000);
    expect(demande()).toContain('Que fais-tu');
    expect(etape()).toBe('certitude');
    // Interrupted while he takes it back: what he had chosen stays, and the screen still waits for him.
    glisser(26, MOT.plutot);
    main('pointerup', MOT.plutot);
    await avancer(500);
    glisser(MOT.plutot, MOT.certain);
    main('pointercancel', MOT.certain);
    await avancer(4000);
    expect(prise()).toBe('plutot');
    expect(demande()).toContain('Que fais-tu');
  });
});

describe('une revision part par ce geste', () => {
  const QUESTION = {
    id: 'q-fictive',
    enonce: 'Le prix revient. Quel stop ?',
    options: ['Le stop 1.', 'Le stop 2.'],
    graphique: graphique('@trait 1 260 stop 1', '@trait 1 60 stop 2'),
  };
  const ouvrir = async () => {
    tenter.mockResolvedValue({
      ok: true,
      correction: { itemId: QUESTION.id, reussie: false, reponse: 'Le stop 1.', explication: 'Une raison.', ancre: null }, // prettier-ignore
    });
    render(<Revision question={QUESTION} pourquoi="Une ligne fictive." />);
    await avancer(100);
    fireEvent.click(within(ecran()).getByRole('button', { name: COPY['revoir.bouton'] }));
    await avancer(100);
    toucher('Le stop 2.');
    await avancer(100);
    expect(etape()).toBe('certitude');
  };
  /** The browser follows a gesture that ends over a button with its click: this one would send at once. */
  const clicDuNavigateur = () =>
    fireEvent.click(ecran().querySelectorAll('[data-tendre] > button')[2]!, { detail: 1 });

  it('un seul envoi, sa reponse et le mot ou il a lache, une fois la seconde passee', async () => {
    await ouvrir();
    glisser(26, MOT.certain);
    main('pointerup', MOT.certain);
    clicDuNavigateur();
    await avancer(ATTENTE_REPRISE_MS - 100);
    expect(tenter).not.toHaveBeenCalled();
    await avancer(200);
    await avancer(5000);
    expect(tenter).toHaveBeenCalledTimes(1);
    expect(tenter.mock.calls[0]![0]).toMatchObject({ choix: 1, certitude: 'certain' });
  });

  it('corrigee sur un graphique, elle dit encore ce qui etait demande', async () => {
    await ouvrir();
    glisser(26, MOT.devine);
    main('pointerup', MOT.devine);
    await avancer(ATTENTE_REPRISE_MS + 100);
    expect(ecran().querySelector('.fx-porte-validee')!.textContent).toMatch(/Quel stop\s\?/);
  });
});

describe('les noms des lieux, hors du marche', () => {
  const CHAMP = { x: 20, y: 100, l: 270, h: 240 };
  const [LARGE, HAUT] = [60, 32];
  const poser = (options: readonly string[], ...marques: string[]) => {
    const lieux = lieuxDe(graphique(...marques), options)!;
    const racine = document.createElement('div');
    racine.innerHTML = '<div class="fx-graphique"><div class="fx-graphique-champ"></div></div>';
    const noms = lieux.map((l) => {
      const e = document.createElement('button');
      e.innerHTML = `<span>${l.nom}</span>`;
      for (const x of [e, e.firstElementChild!])
        Object.defineProperties(x, {
          offsetWidth: { value: LARGE },
          offsetHeight: { value: HAUT },
        });
      return e;
    });
    const poses = new Map<HTMLElement, () => Pose | null>();
    const regie = { boite: () => CHAMP, place: (e: HTMLElement, l: () => Pose | null) => poses.set(e, l) }; // prettier-ignore
    poserLesNoms(regie as unknown as Regie, { racine, rangs: new Map(), lieux }, noms);
    return { racine, noms, places: noms.map((e) => poses.get(e)!()!) };
  };

  it('un niveau : a droite du champ, qui lui laisse sa place ; deux trop proches gardent leurs 44 px', () => {
    const { racine, places } = poser(['Le stop 1.', 'Le stop 2.'], '@trait 1 60 stop 1', '@trait 1 50 stop 2'); // prettier-ignore
    for (const [x] of places) expect(x - LARGE / 2).toBeGreaterThan(CHAMP.x + CHAMP.l);
    expect(Math.abs(places[0]![1] - places[1]![1])).toBeGreaterThan(43.9);
    const marge = racine
      .querySelector<HTMLElement>('.fx-graphique')!
      .style.getPropertyValue('--fx-q-marge');
    expect(parseFloat(marge)).toBeGreaterThan(LARGE);
    // The name ends where the room it asked for ends: never out of the screen.
    expect(places[0]![0] + LARGE / 2).toBeLessThanOrEqual(CHAMP.x + CHAMP.l + parseFloat(marge));
    const feuille = readFileSync(
      path.join(import.meta.dirname, '..', '..', 'app', '(pedagogie)', 'formation-question.css'),
      'utf8',
    );
    expect(feuille).toContain('padding: 0 var(--fx-q-marge, 0px) 0 0;');
  });

  it('une bougie : sous la sienne ou au-dessus, sur aucune, et rattachee a la sienne', () => {
    const OPTIONS = ['La bougie A.', 'La bougie B.', 'La bougie C.'];
    const MARQUES = ['@bougie 2 A', '@bougie 5 B', '@bougie 8 C'];
    const { noms, places } = poser(OPTIONS, ...MARQUES);
    const { bougies } = lieuxDe(graphique(...MARQUES), OPTIONS)![0]!.parmi!;
    expect(bougies).toHaveLength(10);
    places.forEach(([x, y], k) => {
      const couvertes = bougies.filter((b) => {
        const [g, d] = [b.x - b.demi, b.x + b.demi].map((v) => CHAMP.x + (v / 100) * CHAMP.l);
        const [h, p] = [b.haut, b.bas].map((v) => CHAMP.y + (v / 100) * CHAMP.h);
        return x - LARGE / 2 < d! && g! < x + LARGE / 2 && y - HAUT / 2 < p! && h! < y + HAUT / 2;
      });
      expect(couvertes, `le nom ${k}`).toEqual([]);
      // Its stem falls from its own candle, inside its own width.
      const sienne = CHAMP.x + ([15, 45, 75][k]! / 100) * CHAMP.l;
      expect(noms[k]!.dataset['tige']).toMatch(/^dess(ous|us)$/);
      expect(parseFloat(noms[k]!.style.getPropertyValue('--fx-q-tige-x'))).toBeCloseTo(sienne - x, -1); // prettier-ignore
      expect(Math.abs(sienne - x)).toBeLessThan(LARGE / 2);
    });
  });
});
