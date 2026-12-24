// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Donnees } from '@/lib/pedagogie/scene';

import { fautesDeCercle } from '@/lib/pedagogie/scene-juges/cercle';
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
import { acteur } from './cercle';

/**
 * A fictitious market of sixteen candles, and a beekeeper's words: no candle and no word of a real card. Two falls of ten: the
 * first one, from 50, never meets 10 and comes back ; the second one, from 60, has met 52 and goes on falling.
 */
const MARCHE =
  '20,24,18,22 22,34,20,32 32,48,30,46 46,54,44,50 50,52,44,45 45,46,38,40 40,52,36,51 51,64,50,60 60,62,50,52 52,58,50,57 57,60,55,58 58,63,57,60 60,61,54,55 55,56,48,50 50,51,38,40 40,42,28,30';
/** A hundred seasons, half of them bad ; the longest bad run is four. */
const SYSTEME = `${'gp'.repeat(20)}ppp${'gp'.repeat(28)}g`;
const MOTS = ['entree', 'entreeDite', 'sorti', 'zone', 'stop', 'stopDit', 'raison', 'sortie', 'histoire', 'lui', 'toi', 'gagnes', 'perdus']; // prettier-ignore
const donnees = () => ({
  marche: MARCHE,
  perte: 10,
  cas: {
    premier: { entree: 50, debut: 4, dit: 6, fin: 8, stop: 10, zone: [20, 30, 1] },
    second: { entree: 60, debut: 12, dit: 14, fin: 16, stop: 52, zone: [53, 56, 9] },
  },
  systeme: SYSTEME,
  serie: 4,
  source: {
    marche: ['Le carnet de la ruche, inventé', 'Carnet inventé'],
    systeme: ['Cent saisons imaginées', 'Saisons imaginées'],
    exemple: ['Une ruche', 'Une ruche'],
  } as Record<string, string[]>,
  signal: ['Billet reçu', 'Ouvre la ruche'],
  poignee: 'Élargir',
  decouvre: [
    [0.2, 'Phrase un.'],
    [0.5, 'Phrase deux.'],
    [0.8, 'Phrase trois.'],
  ] as [number, string][],
  ouvert: 'Phrase ouverte.',
  questions: ['Question une ?', 'Question deux ?', 'Question trois ?'],
  mots: { ...Object.fromEntries(MOTS.map((m) => [m, `mot ${m}`])), moins: 'moins {n} pots' } as Record<string, string>, // prettier-ignore
  etats: {
    debut: { joue: 'signal' },
    un: { joue: 'recul', trade: 'premier', coupe: 1 },
    deux: { joue: 'recul', trade: 'second', coupe: 1 },
    ouvre: { joue: 'elargit' },
    encore: { joue: 'plan', pas: { a: 'premier', b: 'second' } },
    compte: { joue: 'serie' },
    trace: { joue: 'fiche' },
    ecrit: { joue: 'raconte' },
    fin: { joue: 'seul' },
  } as Record<string, Record<string, unknown>>,
});
type D = ReturnType<typeof donnees>;

describe('ce qui refuse les donnees de la carte', () => {
  it('laisse passer deux reculs que les bougies racontent vraiment', () => {
    expect(fautesDeCercle(donnees())).toEqual([]);
  });
  it.each<[string, (d: D) => void]>([
    ['marche : des bougies', (d) => (d.marche = MARCHE.replace('20,24,18,22', '20,21,18,22'))],
    ['marche : des bougies', (d) => (d.marche = MARCHE.replace('20,24,18,22', '20,24,21,22'))],
    ['marche : des bougies', (d) => (d.marche += ' douze')],
    ['perte : ce que vaut', (d) => (d.perte = 0)],
    ['trade second : entree, debut', (d) => delete (d.cas as Partial<D['cas']>).second],
    ['trade premier : entree, debut', (d) => d.cas.premier.zone.pop()],
    ['trade premier : debut, dit, fin', (d) => (d.cas.premier.fin = 6)],
    ['trade second : debut, dit, fin', (d) => (d.cas.second.fin = 17)],
    ['trade premier : le stop sous la zone', (d) => (d.cas.premier.stop = 21)],
    ['trade second : le stop sous la zone', (d) => (d.cas.second.zone[2] = 12)],
    ['trade premier : l entree est la cloture', (d) => (d.cas.premier.entree = 49)],
    ['trade second : un pour cent perdu', (d) => (d.cas.second.dit = 13)],
    ['trade premier : le stop jamais touche', (d) => (d.cas.premier = { ...d.cas.premier, stop: 37, zone: [38, 39, 1] })],
    ['trade premier : le stop jamais touche', (d) => (d.cas.premier = { ...d.cas.second, stop: 10 })],
    ['trade second : le stop deja touche', (d) => (d.cas.second.stop = 49)],
    ['trade second : le stop deja touche', (d) => (d.cas.second = { ...d.cas.premier })],
    ['trade second : le stop deja touche', (d) => (d.marche = MARCHE.replace('40,42,28,30', '40,56,28,55'))],
    ['systeme : g ou p', (d) => (d.systeme = 'gpx'.repeat(40))],
    ['serie : la plus longue du systeme est 4', (d) => (d.serie = 7)],
    ['source systeme', (d) => (d.source['systeme'] = ['Seule'])],
    ['signal : son nom', (d) => d.signal.pop()],
    ['poignee : son nom', (d) => (d.poignee = '')],
    ['decouvre : un seuil', (d) => (d.decouvre[1]![0] = 0.1)],
    ['ouvert : ce que', (d) => (d.ouvert = '<b>Ouvert</b>')],
    ['questions : trois', (d) => d.questions.pop()],
    ['mot zone', (d) => delete d.mots['zone']],
    ['mot moins', (d) => (d.mots['moins'] = 'moins')],
    ['etat fin : joue inconnu', (d) => (d.etats['fin'] = { joue: 'danse' })],
    ['etat un : son trade', (d) => (d.etats['un'] = { joue: 'recul', trade: 'premier' })],
    ['etat encore : un trade par pas', (d) => (d.etats['encore'] = { joue: 'plan', pas: { a: 'troisieme' } })],
  ])('refuse, par son nom : %s', (faute, casser) => {
    const d = donnees();
    casser(d);
    expect(fautesDeCercle(d as unknown as Donnees).join('\n')).toContain(faute);
  }); // prettier-ignore
});

/** The stage of the engine, its clock in the hand of the test: jsdom lays nothing out, the actor only needs a size. */
let sur: HTMLElement;
let svg: SVGSVGElement;
let instant = 0;
let calme = false;
let taille = [390, 844] as [number, number];
/** The foot of the image: what the words leave ; its head, and its sides. */
let [bas, haut, marge] = [500, 92, 22];
const [pret, garde, dit, chiffre] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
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
    cadre: () => ({ g: marge, d: taille[0] - marge, h: haut, b: bas, barre: 64 }),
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
    chiffre,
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
const net = (t: string | null) => (t ?? '').replace(/[\u00a0\u202f]/g, ' ');
/** How much a name of the stage, or a word of the drawing, is seen ; 0 when it is not there. */
const vu = (texte: string) =>
  Math.max(
    0,
    ...[...sur.querySelectorAll('span')]
      .filter((x) => net(x.textContent) === texte)
      .map((x) => Number(x.style.opacity)),
    ...[...svg.querySelectorAll('text')]
      .filter((x) => net(x.textContent) === texte)
      .map((x) => Number(x.getAttribute('opacity'))),
  );
const mot = (nom: string) => vu(`mot ${nom}`);
const encre = (id: string) => svg.querySelector(`[fill="url(#fx-cercle-${id})"], [stroke="url(#fx-cercle-${id})"]`)!; // prettier-ignore
const rayon = () => Number(encre('bord').getAttribute('r'));
const poignee = () => sur.querySelector<HTMLElement>('[role=slider]')!;
const touche = (key: string) => poignee().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); // prettier-ignore
const doigt = (genre: string, x: number, y: number) => svg.dispatchEvent(new MouseEvent(genre, { clientX: x, clientY: y, bubbles: true })); // prettier-ignore
/** The strokes of a drawing: how many it holds. */
const traits = (stroke: string, bout: string) =>
  [...svg.querySelectorAll(`path[stroke="${stroke}"]`)]
    .filter(
      (e) => e.getAttribute('stroke-linecap') === bout && Number(e.getAttribute('opacity')) > 0.3,
    ) // prettier-ignore
    .map((e) => (e.getAttribute('d')?.match(/v/g) ?? []).length);
beforeEach(() => {
  for (const k of Object.keys(reponses)) delete reponses[k];
  for (const f of [pret, garde, dit, chiffre]) f.mockClear();
  [calme, taille, bas, haut, marge] = [false, [390, 844], 500, 92, 22];
});

describe('le cercle, a l image', () => {
  it('ne se monte pas sur des donnees refusees : la carte garde ses mots', () => {
    expect(() => monter({ ...donnees(), serie: 9 })).toThrow('la plus longue du systeme');
  });

  it('montre le signal, puis le recul, et ne dit la suite qu une fois le prix revenu', () => {
    const a = monter();
    a.etat('debut', { entree: true, avant: null });
    passe(a, 3000);
    expect(vu('Ouvre la ruche')).toBe(1);
    a.etat('un', { entree: true, avant: 'debut' });
    passe(a, 5000);
    expect(vu('Ouvre la ruche')).toBe(0);
    expect(vu('moins 1 pots')).toBe(1);
    const ms = a.etat('un', { choix: 1 })!;
    expect(ms).toBeGreaterThan(1200);
    passe(a, 1000);
    expect(mot('sorti')).toBeGreaterThan(0.3);
    passe(a, ms);
    expect(vu('moins 1 pots')).toBe(0);
    // Changed his mind: the same question again, and this time he is still in.
    expect(a.etat('un', { choix: 0 })).toBe(ms);
    passe(a, 550);
    // On its way back up, the loss is no longer said ; and the ground he had lost is gone with it.
    expect([...svg.querySelectorAll('text')].filter((e) => /^moins/.test(e.textContent ?? '') && Number(e.getAttribute('opacity')) > 0)).toEqual([]); // prettier-ignore
    passe(a, ms);
    expect(Number(encre('sol').getAttribute('opacity'))).toBe(0);
    expect(mot('sorti')).toBe(0);
  });

  it('continue de tomber au second signal, et dit combien il perd', () => {
    const a = monter();
    a.etat('deux', { entree: true, avant: 'un' });
    passe(a, 1200);
    expect(vu('Ouvre la ruche')).toBeGreaterThan(0.5);
    passe(a, 6000);
    expect(vu('Ouvre la ruche')).toBe(0);
    passe(a, (a.etat('deux', { choix: 0 }) as number) + 100);
    expect(vu('moins 3 pots')).toBe(1);
  });

  it('rend la fin du trade a qui revient sur sa reponse', () => {
    reponses['un'] = 1;
    const a = monter();
    a.etat('un', { entree: true, avant: 'deux' });
    passe(a, 1200);
    expect(vu('Ouvre la ruche')).toBe(0);
    const { cx, cy } = Object.fromEntries(['cx', 'cy'].map((k) => [k, Number(svg.querySelector('circle[r="6"], circle[r="6.000"]')!.getAttribute(k))])); // prettier-ignore
    expect(Number.isFinite(cx! + cy!)).toBe(true);
    expect(pret).not.toHaveBeenCalled();
  });

  it.each([false, true])('ouvre le cercle a la main, et laisse lire avant la suite (calme : %s)', (repos) => {
    calme = repos;
    const a = monter();
    a.etat('ouvre', { entree: true, avant: 'deux' });
    expect(pret).toHaveBeenLastCalledWith(false);
    passe(a, 1500);
    const ferme = rayon();
    expect(mot('zone')).toBe(0);
    for (let i = 0; i < 4; i++) touche('ArrowRight');
    passe(a, 50);
    expect(dit).toHaveBeenLastCalledWith('Phrase un.');
    expect(rayon()).toBeGreaterThan(ferme + 10);
    expect(mot('zone')).toBe(0);
    for (let i = 0; i < 4; i++) touche('ArrowRight');
    passe(a, 50);
    expect(dit).toHaveBeenLastCalledWith('Phrase deux.');
    expect(mot('zone')).toBe(1);
    expect(mot('stopDit')).toBe(0);
    touche('End');
    expect(dit).toHaveBeenLastCalledWith('Phrase trois.');
    passe(a, 2000);
    expect(mot('stopDit')).toBe(1);
    expect(pret).toHaveBeenLastCalledWith(false);
    passe(a, 1000);
    expect(dit).toHaveBeenLastCalledWith('Phrase ouverte.');
    expect(garde).toHaveBeenCalledWith('elargi', 1);
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(poignee().hidden).toBe(true);
  }); // prettier-ignore

  it('se tire de n importe quel bord, toujours vers le dehors, et finit seul', () => {
    const a = monter();
    a.etat('ouvre', { entree: true, avant: 'deux' });
    passe(a, 1500);
    expect(svg.hasAttribute('data-tire')).toBe(true);
    const bord = encre('bord');
    const [cx, cy] = [Number(bord.getAttribute('cx')), Number(bord.getAttribute('cy'))];
    const r = rayon();
    doigt('pointerdown', cx - r, cy);
    doigt('pointermove', cx - r - 40, cy);
    passe(a, 50);
    expect(rayon()).toBeGreaterThan(r + 30);
    doigt('pointermove', cx - r - 64, cy);
    doigt('pointerup', cx - r - 64, cy);
    passe(a, 3500);
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(svg.hasAttribute('data-tire')).toBe(false);
  });

  it('reste ouvert pour qui l a deja ouvert', () => {
    reponses['elargi'] = 1;
    const a = monter();
    a.etat('ouvre', { entree: true, avant: null });
    passe(a, 1500);
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(dit).toHaveBeenLastCalledWith('Phrase ouverte.');
    expect(mot('stopDit')).toBe(1);
    expect(poignee().hidden).toBe(true);
  });

  it('repose les deux reculs avec le plan : le second marque la sortie sur le stop', () => {
    const a = monter();
    a.etat('encore', { entree: true, avant: 'ouvre', pas: 'a' });
    passe(a, 3000);
    expect(mot('zone')).toBe(1);
    expect(mot('stopDit')).toBe(1);
    a.etat('encore', { entree: true, avant: 'encore', pas: 'b' });
    passe(a, 3500);
    expect(mot('stop')).toBe(1);
    expect(mot('stopDit')).toBe(0);
    const anneau = svg.querySelector('circle[stroke-width="2"]')!;
    a.etat('encore', { pas: 'b', choix: 0, juste: false });
    passe(a, 700);
    expect(Number(anneau.getAttribute('opacity'))).toBe(0);
    a.etat('encore', { pas: 'b', choix: 1, juste: true });
    passe(a, 700);
    expect(Number(anneau.getAttribute('opacity'))).toBe(1);
    const stop = svg.querySelector('path[stroke-dasharray="7 6"]')!.getAttribute('d')!;
    expect(Number(anneau.getAttribute('cy'))).toBeCloseTo(Number(/ ([\d.]+)H/.exec(stop)![1]), -1);
    expect(mot('sorti')).toBe(0);
  });

  it('compte son nombre, vit la serie une perte apres l autre, puis montre tout le reste', () => {
    const a = monter();
    a.etat('compte', { entree: true, avant: 'encore' });
    a.valeur!('compte', 3);
    passe(a, 1600);
    expect(traits(COULEURS.texte, 'round')).toContain(3);
    const ms = a.etat('compte', { valeur: 3, vrai: 4 }) as number;
    passe(a, 700);
    expect(chiffre).toHaveBeenLastCalledWith(1);
    passe(a, 1500);
    expect(chiffre).toHaveBeenLastCalledWith(4);
    expect(mot('toi')).toBe(0);
    expect(ms).toBeGreaterThan(4500);
    passe(a, ms - 2200);
    expect(mot('toi')).toBeGreaterThan(0.4);
    passe(a, 500);
    expect(traits(COULEURS.bleuClair, 'butt')).toContain(4);
    expect(traits(COULEURS.doux, 'butt')).toContain(49);
  });

  it('montre la serie deja vecue a qui y revient', () => {
    const a = monter();
    a.etat('compte', { entree: true, avant: 'trace', valeur: 3, vrai: 4 });
    passe(a, 1600);
    expect(mot('toi')).toBe(1);
    expect(chiffre).not.toHaveBeenCalled();
  });

  it('agrandit le cercle a chaque chose qu il savait, et la garde pour la suite', () => {
    const a = monter();
    a.etat('trace', { entree: true, avant: 'compte' });
    passe(a, 2000);
    const rien = rayon();
    reponses['trace'] = [1, null, null, null];
    a.etat('trace', { champ: 0, valeur: 1 });
    passe(a, 1200);
    expect(rayon()).toBeCloseTo(rien, 0);
    expect(mot('raison')).toBe(0);
    reponses['trace'] = [0, 0, null, null];
    a.etat('trace', { champ: 1, valeur: 0 });
    passe(a, 1200);
    expect(rayon()).toBeGreaterThan(rien + 10);
    expect([mot('raison'), mot('sortie')]).toEqual([1, 1]);
    expect(mot('histoire')).toBe(0);
    reponses['trace'] = [0, 0, 0, 3];
    a.etat('ecrit', { entree: true, avant: 'trace' });
    passe(a, 1200);
    expect(mot('histoire')).toBe(1);
    expect(vu('Une ruche')).toBe(1);
    // Two names of one list: the same edge, or a tablet lays them askew, one against the other.
    const bord = (nom: string) => [...sur.querySelectorAll<HTMLElement>('span')].filter((e) => e.textContent === `mot ${nom}`).map((e) => /translate\(([^,]+),/.exec(e.style.transform)?.[1]); // prettier-ignore
    expect(bord('histoire')).toEqual(bord('sortie'));
  });

  it.each([
    [1, [1]],
    [3, [0, 1, 2]],
  ])('finit sans signal, sur les trois questions, la sienne allumee (%s)', (manque, allumees) => {
    reponses['trace'] = [1, 1, 1, manque];
    const a = monter();
    a.etat('fin', { entree: true, avant: 'ecrit' });
    passe(a, 1200);
    expect(vu('Ouvre la ruche')).toBe(1);
    passe(a, 3500);
    expect(vu('Ouvre la ruche')).toBe(0);
    const q = donnees().questions.map((t) => [...svg.querySelectorAll('text')].find((e) => net(e.textContent) === t)!); // prettier-ignore
    expect(q.map((e) => Number(e.getAttribute('opacity')))).toEqual([1, 1, 1]);
    expect(q.flatMap((e, i) => (e.getAttribute('fill') === COULEURS.bleuClair ? [i] : []))).toEqual(allumees); // prettier-ignore
    expect(vu('Le carnet de la ruche, inventé')).toBe(0);
  });

  it('ne laisse rien d un moment sur le suivant, dans quelque ordre qu il passe', () => {
    const a = monter();
    const ordre = ['debut', 'deux', 'compte', 'un', 'trace', 'encore', 'ouvre', 'fin', 'debut'];
    for (const [i, m] of ordre.entries()) {
      a.etat(m, { entree: true, avant: ordre[i - 1] ?? null, ...(m === 'encore' ? { pas: 'b' } : {}) }); // prettier-ignore
      passe(a, 250);
    }
    passe(a, 3500);
    expect(vu('Ouvre la ruche')).toBe(1);
    for (const m of ['entree', 'zone', 'stop', 'toi', 'histoire', 'sorti']) expect(mot(m)).toBe(0);
    expect(poignee().hidden).toBe(true);
    expect([...svg.querySelectorAll('*')].some((e) => [...e.attributes].some((x) => x.value.includes('NaN')))).toBe(false); // prettier-ignore
  });

  /** Where a word stands, its two ends ; on the drawing, by its anchor. */
  const lieuDe = (texte: string): [number, number, number] => {
    const e = [...svg.querySelectorAll('text')].find((x) => net(x.textContent) === texte)!;
    const long = net(e.textContent).length * Number(e.getAttribute('font-size')) * 0.46;
    const part = { start: 0, middle: 0.5, end: 1 }[e.getAttribute('text-anchor') as 'start'];
    const x = Number(e.getAttribute('x')) - part * long;
    return [x, x + long, Number(e.getAttribute('y'))];
  };
  const bord = () => ['cx', 'cy', 'r'].map((k) => Number(encre('bord').getAttribute(k))) as [number, number, number]; // prettier-ignore
  const place = (nom: string) => {
    const e = [...sur.querySelectorAll('span')].find((x) => x.textContent === `mot ${nom}`)!;
    return e.style.transform.match(/-?[\d.]+/g)!.map(Number);
  };

  it('dans un cercle plus etroit que les mots, la perte et l entree se disent a cote, jamais sur son bord', () => {
    [taille, bas] = [[320, 568], 210];
    const a = monter();
    a.etat('un', { entree: true, avant: null });
    passe(a, 6500);
    const [cx, , r] = bord();
    expect(vu('moins 1 pots')).toBe(1);
    expect(lieuDe('moins 1 pots')[0]).toBeGreaterThan(cx + r);
    expect(mot('entree')).toBe(1);
    // Held by its left edge, at the end of its line.
    expect(place('entree')[2]).toBe(0);
    expect(place('entree')[0]).toBeGreaterThan(cx + r * 0.5);
    // With room, both come back inside.
    [taille, bas] = [[390, 844], 500];
    passe(a, 100);
    const [x, , R] = bord();
    expect(lieuDe('moins 1 pots')[1]).toBeLessThan(x + R);
    expect(place('entree')[2]).toBe(-100);
  });

  /** The four corners of the loss in its circle ; its letters as wide as the app writes them (measured at 15, 19 and 26). */
  const entiere = (e: Element) => {
    const [x, pied, corps] = ['x', 'y', 'font-size'].map((n) => Number(e.getAttribute(n))) as [number, number, number]; // prettier-ignore
    // Given by the foot of its letters ; its middle is a third of their size higher.
    const y = pied - corps * 0.35;
    const long = net(e.textContent).length * (corps * 0.48 + 0.65);
    const g = e.getAttribute('text-anchor') === 'end' ? x - long : x;
    const [cx, cy, r] = bord();
    for (const u of [g, g + long])
      for (const v of [y - corps / 2, y + corps / 2])
        expect(Math.hypot(u - cx, v - cy)).toBeLessThan(r);
  };
  // The stage of the card on these screens, as the sheet gives it: its foot, its head, its sides.
  it.each([
    [360, 640, 279, 70, 19],
    [390, 844, 437, 92, 22],
    [1024, 768, 479, 104, 60],
    [1280, 720, 431, 104, 60],
    [1366, 768, 476, 105, 61],
    [1440, 900, 565, 116, 72],
  ])(
    'a %i par %i, la perte reste entiere dans son cercle, et n y change jamais de cote',
    (l, h, pied, tete, cote) => {
      [taille, bas, haut, marge] = [[l, h], pied, tete, cote];
      const d = donnees();
      d.mots['moins'] = 'moins {n} %';
      const a = monter(d);
      for (const [m, avant] of [
        ['un', null],
        ['deux', 'un'],
      ] as const) {
        a.etat(m, { entree: true, avant });
        const cotes = new Set<string>();
        for (let i = 0; i < 130; i++) {
          passe(a, 50);
          const e = [...svg.querySelectorAll('text')].find((x) =>
            /^moins/.test(net(x.textContent)),
          )!;
          if (Number(e.getAttribute('opacity')) <= 0.3) continue;
          cotes.add(e.getAttribute('text-anchor')!);
          entiere(e);
        }
        expect(cotes.size).toBe(1);
        expect(vu('moins 1 %')).toBe(1);
      }
    },
  );

  it('plus larges que le cercle, les trois questions se tiennent a sa droite, et il leur fait la place', () => {
    [taille, bas] = [[320, 568], 200];
    const a = monter();
    a.etat('fin', { entree: true, avant: 'ecrit' });
    passe(a, 5000);
    const [cx, , r] = bord();
    expect(cx).toBeLessThan(160);
    for (const q of donnees().questions) {
      expect(lieuDe(q)[0]).toBeGreaterThan(cx + r + 8);
      expect(lieuDe(q)[1]).toBeLessThan(320);
    }
    const lignes = donnees().questions.map((q) => lieuDe(q)[2]);
    expect(lignes[1]! - lignes[0]!).toBeGreaterThan(18);
    [taille, bas] = [[390, 844], 500];
    passe(a, 100);
    expect(bord()[0]).toBeCloseTo(195, 0);
    for (const q of donnees().questions) expect(lieuDe(q)[0]).toBeGreaterThan(195 - bord()[2]);
  });
});
