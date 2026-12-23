// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jugerCinq } from '@/lib/pedagogie/scene-juges/cinq';
import { lireCarte } from '@/lib/pedagogie/lecon/schema';
import { lireScene, type Moment, type Pas, type Scene } from '@/lib/pedagogie/scene';

import { aise, creerHorloge, doux, droit } from '../horloge';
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
import { acteur } from './cinq';

// A fictitious card, a gardener's: no word of a real one.
const NOMS = ['eau', 'terre', 'soleil', 'taille', 'saison'];
const DONNEES = {
  etats: {
    debut: { montre: 'lunes' },
    croire: { montre: 'main' },
    serie: { montre: 'questions' },
    fleur: { montre: 'piece' },
    lignes: { montre: 'lignes' },
    ecrire: { montre: 'rangee' },
    fin: { montre: 'retour' },
  },
  unite: 'sur 5',
  glisse: 'Combien de réponses',
  questions: NOMS.map((n, i) => ({
    su: `${n}-su`,
    ...(i < 4 ? { combien: `${n}-dit` } : {}),
    champ: n,
    bloque: i < 4 ? 3 : 1,
    nom: n,
    je: `mon ${n}`,
  })),
  rien: 'Rien.',
  contredit: { au: 'taille-dit', avec: 'soleil-dit', paires: [[2, 0]], dit: 'Les deux ne vont pas ensemble.' }, // prettier-ignore
  photo: { pas: 'photo', croyait: 'Avant', repond: 'Maintenant', toutes: 'Toutes.' },
  retour: { ici: 'Ce jour', attend: 'Plus tard' },
  bilan: { bloque: 'Je cherche', et: 'et', toutes: 'Je sais tout.' },
  lignes: NOMS.map((n) => ({ je: `Je regarde ${n}`, dit: `Le mot de ${n}.` })),
};
type Donnees = typeof DONNEES;
const moment = (id: string, ...l: string[]) => `::: moment id=${id}\n${l.join('\n')}\n:::`;
const carte = (d: unknown) =>
  [
    `::: scene acteur=cinq\nCinq lampes.\n@gardes ${JSON.stringify({ crois: [0, 5], profil: [0, 4], ...Object.fromEntries(NOMS.map((n) => [n, [0, 3]])), bilan: null, ligne: null })}\n@donnees ${JSON.stringify(d)}\n:::`, // prettier-ignore
    moment('debut', '# Le jardin'),
    moment('croire', '# Combien de réponses ?', '@scene Glisse.', '@mesure'),
    moment(
      'serie',
      ...NOMS.flatMap((n, i) => [
        `@pas ${n}-su`,
        `# Sais-tu pour ${n} ?`,
        '@touche Je sais',
        '@touche Je cherche',
        '@enchaine',
        ...(i < 4
          ? [`@pas ${n}-dit [${n}-su 1]`, '# Combien ?', '@touche Un', '@touche Deux', '@touche Trois', '@enchaine'] // prettier-ignore
          : []),
      ]),
      '@pas photo',
      '# Les deux rangées',
      '@scene Regarde.',
      '@mesure',
    ),
    moment('fleur', '# Une fleur', '@juste Oui | Elle pousse.', '@option Non | Regarde mieux.'),
    moment('lignes', '# Laquelle ?', '@scene Touche.'),
    moment('ecrire', '# Écris.'),
    '::: question-libre id=ta-regle\nQuelle règle gardes-tu ?\n:::',
    moment('fin', '# Voilà', '@garde {bilan} {ligne}'),
  ].join('\n\n');
const lue = (): Scene => {
  const { scene, fautes } = lireScene(lireCarte(carte(DONNEES)));
  expect(fautes).toEqual([]);
  return scene!;
};
/** What the judge says once one thing of the data is changed. */
const juge = (change: (d: Donnees) => void): string => {
  const d = structuredClone(DONNEES);
  change(d);
  return jugerCinq(d, lue().moments).join(' ; ');
};

describe('ce que la carte doit donner', () => {
  it('accepte des donnees entieres', () => expect(juge(() => undefined)).toBe(''));

  it.each<[string, (d: Donnees) => void, string]>([
    ['un moment sans image', (d) => (d.etats.fin.montre = 'rideau'), 'etat fin : montre inconnu'],
    ['la main sans sa mesure', (d) => (d.etats.lignes.montre = 'main'), 'etat lignes : la main'],
    ['des lignes sans la main', (d) => (d.etats.debut.montre = 'lignes'), 'etat debut : les lignes'], // prettier-ignore
    ['une piece sans choix juge', (d) => (d.etats.debut.montre = 'piece'), 'etat debut : la piece'],
    ['quatre questions', (d) => d.questions.pop(), 'questions : 5'],
    ['une question sans nom', (d) => (d.questions[0]!.nom = ' '), 'question eau-su : nom'],
    ['un pas qui n existe pas', (d) => (d.questions[0]!.su = 'pluie'), 'question pluie : un pas'],
    ['un rang qui dirait autre chose', (d) => (d.questions[1]!.bloque = 2), 'question terre-su : bloque'], // prettier-ignore
    ['la reponse d une autre question', (d) => (d.questions[0]!.combien = 'terre-dit'), 'terre-dit vient juste apres'], // prettier-ignore
    ['une photo au milieu', (d) => (d.photo.pas = 'eau-su'), 'photo : le dernier pas'],
    ['un choix qui n existe pas', (d) => (d.contredit.paires = [[2, 3]]), 'une reponse qui n existe pas'], // prettier-ignore
    ['un ordre a l envers', (d) => Object.assign(d.contredit, { au: 'soleil-dit', avec: 'taille-dit' }), 'contredit : deux pas'], // prettier-ignore
    ['une ligne muette', (d) => (d.lignes[4]!.dit = ''), 'lignes : 5'],
  ])('refuse %s', (_, change, dite) => expect(juge(change)).toContain(dite));

  it('refuse une suite demandee a qui bloque, ou posee plus loin', () => {
    const suite = 'question eau-su : eau-dit vient juste apres';
    const autrement = (change: (pas: Pas[]) => void) => {
      const moments = structuredClone(lue().moments) as Moment[];
      change(moments.find((m) => m.id === 'serie')!.pas as Pas[]);
      return jugerCinq(DONNEES, moments).join(' ; ');
    };
    expect(autrement(() => undefined)).toBe('');
    expect(autrement((p) => (p[1] = { ...p[1]!, si: { id: 'eau-su', de: 1, a: 1 } }))).toBe(`${suite}, s il a repondu`); // prettier-ignore
    expect(autrement((p) => p.splice(1, 2, p[2]!, p[1]!))).toContain(suite);
  });
});

describe('la scene', () => {
  let a: Acteur;
  let sur: HTMLElement;
  let svg: SVGSVGElement;
  let reponses: Record<string, unknown>;
  let calme: boolean;
  let bureau: boolean;
  /** Another desk than the usual one, when a trial says so. */
  let lieu: { g: number; d: number; h: number; b: number; barre: number } | null;
  /** The foot of the stage on a phone: low, or held upright. */
  let pied: number;
  let instant: number;
  let horloge: ReturnType<typeof creerHorloge>;
  const [dit, pret, mesure, reserve] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];

  /** Time goes by, image after image. */
  const passe = (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      horloge.avance((instant += 50));
      a.peins(instant);
    }
  };
  beforeEach(() => {
    reponses = {};
    [calme, bureau, pied, lieu] = [false, false, 390, null];
    instant = 0;
    for (const f of [dit, pret, mesure, reserve]) f.mockClear();
    document.body.innerHTML = '<svg></svg><div id="sur"></div>';
    svg = document.querySelector('svg')!;
    sur = document.querySelector('#sur')!;
    for (const e of [svg, sur])
      vi.spyOn(e, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 800));
    horloge = creerHorloge(() => calme);
    const kit: Partial<Kit> = {
      svg,
      el: creerSvg,
      vit: horloge.vit,
      temps: horloge.temps,
      doux,
      aise,
      droit,
      large: () => bureau,
      clair: () => false,
      calme: () => calme,
      leger: () => 0,
      cadre: () =>
        lieu ??
        (bureau
          ? { g: 72, d: 1368, h: 90, b: 640, barre: 40 }
          : { g: 0, d: 400, h: 90, b: pied, barre: 40 }),
      largeur: () => (bureau ? 1440 : 400),
      hauteur: () => 800,
      lieu: (v) => [v.clientX, v.clientY],
      reponses,
      donnees: DONNEES,
      etiquette: (t, genre) => creerEtiquette(sur, t, genre),
      poignee: (t, genre, r) => creerPoignee(sur, svg, t, genre, r, () => undefined),
      bouton: (t, r) => creerBouton(sur, t, r, () => undefined),
      courbe: creerCourbe,
      couleurs: COULEURS,
      dit,
      pret,
      mesure,
      reserve,
      garde: (k, v) => void (reponses[k] = v),
    };
    a = acteur(kit as Kit);
  });
  afterEach(() => vi.restoreAllMocks());

  const pointe = (type: string, x: number) =>
    svg.querySelector('rect')!.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 240 }), { pointerId: 1 })); // prettier-ignore
  const arrive = (pas: string) => a.etat('serie', { entree: true, avant: 'croire', pas });
  /** He answers a step, as the frame tells the actor. */
  const repond = (pas: string, choix: number) => {
    reponses[pas] = choix;
    a.etat('serie', { pas, choix });
  };

  it('se remplit sous le doigt, jusqu a la lumiere touchee', () => {
    a.etat('croire', { entree: true, avant: 'debut' });
    expect(pret).toHaveBeenLastCalledWith(false);
    passe(100);
    // The middle of the fourth light: a tap is enough.
    pointe('pointerdown', 280);
    pointe('pointerup', 280);
    expect(reponses['crois']).toBe(4);
    expect(mesure).toHaveBeenLastCalledWith('4', 'sur 5');
    expect(pret).toHaveBeenLastCalledWith(true);
    // Let go, a finger that passes over the lights changes nothing.
    pointe('pointermove', 390);
    pointe('pointerup', 390);
    expect(reponses['crois']).toBe(4);
    expect(mesure).toHaveBeenLastCalledWith('4', 'sur 5');
  });

  it('repond aux fleches, d une lumiere a la fois', () => {
    a.etat('croire', { entree: true, avant: 'debut' });
    passe(1600);
    const e = sur.querySelector<HTMLElement>('[role="slider"]')!;
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft'])
      e.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    passe(500);
    expect(reponses['crois']).toBe(2);
    expect(e.getAttribute('aria-valuenow')).toBe('2');
  });

  it('dit que rien n est venu quand la lumiere s est videe, jamais apres une reponse', () => {
    arrive('eau-su');
    passe(4500);
    expect(dit).not.toHaveBeenCalled();
    passe(600);
    expect(dit).toHaveBeenCalledExactlyOnceWith('Rien.');
    dit.mockClear();
    arrive('terre-su');
    passe(2500);
    repond('terre-su', 0);
    passe(6000);
    expect(dit).not.toHaveBeenCalled();
  });

  it('ne presse personne en mouvement reduit', () => {
    calme = true;
    arrive('eau-su');
    passe(8000);
    expect(dit).not.toHaveBeenCalled();
  });

  it('garde chaque reponse sous son rang, et la phrase qui les dit', () => {
    Object.assign(reponses, { crois: 4, 'eau-su': 0, 'eau-dit': 1, 'soleil-su': 0, 'soleil-dit': 0, 'taille-su': 0, 'taille-dit': 2, 'saison-su': 1 }); // prettier-ignore
    // Answered, then taken back: what he had chosen before counts no more.
    Object.assign(reponses, { 'terre-su': 1, 'terre-dit': 2 });
    arrive('photo');
    expect(NOMS.map((n) => reponses[n])).toEqual([1, 3, 0, 2, 1]);
    expect(reponses['bilan']).toBe('Je cherche mon terre et mon saison.');
    expect(mesure).toHaveBeenLastCalledWith('3', 'sur 5');
    expect(dit).not.toHaveBeenCalled();
    Object.assign(reponses, { 'terre-su': 0, 'saison-su': 0 });
    arrive('photo');
    expect(NOMS.map((n) => reponses[n])).toEqual([1, 2, 0, 2, 0]);
    expect(reponses['bilan']).toBe('Je sais tout.');
    expect(dit).toHaveBeenLastCalledWith('Toutes.');
  });

  it('retient une fois deux reponses qui se contredisent, puis laisse passer', () => {
    Object.assign(reponses, { 'soleil-su': 0, 'soleil-dit': 2, 'taille-su': 0 });
    arrive('taille-dit');
    repond('taille-dit', 0);
    expect(dit).toHaveBeenLastCalledWith('Les deux ne vont pas ensemble.');
    expect(a.avantSuite!('serie', 'taille-dit')).toBe(true);
    expect(a.avantSuite!('serie', 'taille-dit')).toBe(false);
    // Another answer, which holds: nothing keeps him.
    dit.mockClear();
    repond('taille-dit', 1);
    expect(dit).not.toHaveBeenCalled();
    expect(a.avantSuite!('serie', 'taille-dit')).toBe(false);
    // He blocked on the first of the two: there is nothing to hold the second against.
    reponses['soleil-su'] = 1;
    repond('taille-dit', 0);
    expect(dit).not.toHaveBeenCalled();
    expect(a.avantSuite!('serie', 'taille-dit')).toBe(false);
  });

  it('attend une ligne, puis garde celle qu il touche', () => {
    a.etat('lignes', { entree: true, avant: 'fleur' });
    expect(pret).toHaveBeenLastCalledWith(false);
    passe(2500);
    const zones = [...sur.querySelectorAll<HTMLElement>('[data-genre="zone"]')];
    expect(zones.map((z) => z.getAttribute('aria-label'))).toEqual(DONNEES.lignes.map((l) => l.je));
    zones[2]!.click();
    passe(800);
    expect([reponses['profil'], reponses['ligne']]).toEqual([2, 'Je regarde soleil.']);
    expect(dit).toHaveBeenLastCalledWith('Le mot de soleil.');
    expect(pret).toHaveBeenLastCalledWith(true);
    expect(zones.findIndex((z) => z.getAttribute('aria-pressed') === 'true')).toBe(2);
    // Elsewhere, no zone stays under a finger that only wants to read.
    a.etat('ecrire', { entree: true, avant: 'lignes' });
    passe(600);
    expect(zones.every((z) => z.hidden)).toBe(true);
  });

  it('retrouve un autre jour la ligne qu il avait touchee, et sa phrase', () => {
    reponses['profil'] = 3;
    a.etat('lignes', { entree: true, avant: 'fleur' });
    expect(reponses['ligne']).toBe('Je regarde taille.');
    expect(dit).toHaveBeenLastCalledWith('Le mot de taille.');
    expect(pret).toHaveBeenLastCalledWith(true);
  });

  it('a l ouverture, un telephone tenu droit donne sa hauteur a la lumiere', () => {
    const rayon = (b: number) => {
      pied = b;
      a.etat('debut', { entree: true, avant: null });
      passe(3000);
      return Math.max(...[...svg.querySelectorAll('circle[fill="url(#fx-cinq-nuit)"]')].map((e) => Number(e.getAttribute('r')))); // prettier-ignore
    };
    const bas = rayon(390);
    expect(rayon(700)).toBeGreaterThan(bas * 1.2);
  });

  it('sur un ordinateur, les cinq lignes partent du bord ; ce qui s empile ne touche pas son nom', () => {
    bureau = true;
    a.etat('lignes', { entree: true, avant: 'fleur' });
    // Long enough for the four to be there, not for the pile to begin again.
    passe(3000);
    const traits = [0, 1, 2, 3, 4].map((i) => [...svg.querySelectorAll(`path[stroke="url(#fx-cinq-e${i})"]`)].map((e) => e.getAttribute('d')!)); // prettier-ignore
    for (const l of traits) for (const d of l) expect(d).toMatch(/^M0(\.0+)? /);
    const hauts = traits[3]!.map((d) => Number(/^M\S+ ([\d.]+)/.exec(d)![1]));
    const nom = [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')].find((e) => e.textContent === DONNEES.lignes[3]!.je)!; // prettier-ignore
    const milieu = Number(/translate\([^,]+, ([\d.-]+)px/.exec(nom.style.transform)![1]);
    // Its letters reach 9 px under their middle ; the line, a stroke of two.
    expect(Math.min(...hauts)).toBeGreaterThan(milieu + 15);
  });

  /** Where the names of the stage stand, by their words ; the circles that wait, dotted. */
  const hauteurDe = (texte: string) => {
    const e = [...sur.querySelectorAll<HTMLElement>('.fx-scene-etiquette')].find((x) => x.textContent === texte && Number(x.style.opacity) > 0.5); // prettier-ignore
    return e ? Number(/translate\([^,]+, ([\d.-]+)px/.exec(e.style.transform)![1]) : null;
  };
  it.each([
    ['une tablette couchee', true, 90, 403],
    ['un ordinateur bas', true, 84, 420],
    ['un grand ordinateur', true, 92, 640],
    ['un telephone droit', false, 90, 330],
  ])('a la fin, les deux rangees ne se melangent pas : %s', (_, large, h, b) => {
    bureau = large;
    lieu = large ? { g: 72, d: 952, h, b, barre: 40 } : { g: 22, d: 368, h, b, barre: 40 };
    a.etat('fin', { entree: true, avant: 'serie' });
    passe(5000);
    const attend = [...svg.querySelectorAll('circle[stroke-dasharray="3 5"]')].filter((e) => e.getAttribute('stroke-opacity') !== '0'); // prettier-ignore
    expect(attend).toHaveLength(5);
    const [cy, r] = ['cy', 'r'].map((k) => Number(attend[0]!.getAttribute(k))) as [number, number];
    const [ici, noms, plus] = ['Ce jour', DONNEES.questions[0]!.nom, 'Plus tard'].map(hauteurDe) as number[]; // prettier-ignore
    expect(ici! - 10).toBeGreaterThanOrEqual(h - 0.5);
    // More than one line of air between the names of the first row and the title of the second ; its circles under that title.
    expect(plus! - noms!).toBeGreaterThanOrEqual(35);
    expect(cy - r - (plus! + 10)).toBeGreaterThanOrEqual(10);
    expect(cy + r).toBeLessThanOrEqual(b + 0.5);
    expect(r).toBeGreaterThan(9);
  });
  it('a la fin, sur la plus petite scene, sa rangee reste seule et ses noms se lisent', () => {
    lieu = { g: 18, d: 302, h: 62, b: 149, barre: 40 };
    a.etat('fin', { entree: true, avant: 'serie' });
    passe(5000);
    expect(hauteurDe('Plus tard')).toBeNull();
    const nom = hauteurDe(DONNEES.questions.at(-1)!.nom) ?? hauteurDe(DONNEES.questions[0]!.nom);
    expect(nom).not.toBeNull();
    expect(nom! + 10).toBeLessThanOrEqual(149.5);
  });

  it('laisse l image finir avant de juger la piece', () => {
    a.etat('fleur', { entree: true, avant: 'serie' });
    expect(a.etat('fleur', { choix: 1, juste: false })).toBeGreaterThan(0);
    passe(2500);
    expect(a.etat('fleur', { choix: 0, juste: true })).toBeGreaterThan(0);
    passe(500);
  });
});
