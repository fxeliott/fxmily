import { describe, expect, it } from 'vitest';

import {
  acquiseLe,
  etatModule,
  moduleOuvert,
  etatNotion,
  lectureOuvre,
  PALIERS,
  palierAtteint,
  rappelDu,
  signalerAEliott,
  vueEntiere,
  type Tentative,
} from './etats';
import { moduleParcours, PARCOURS, type ModuleId, type TypeEtape } from './parcours';
import {
  ECHECS_A_REVOIR,
  FENETRE_TENTATIVES,
  LARGEUR_MIN,
  MS_PAR_JOUR,
  PART_DEVERROUILLAGE,
  PART_VUE_ENTIERE,
  RAPPELS_JOURS,
} from './seuils';
import { TOUS } from './tous-publies.test-aide';

const J0 = new Date('2026-01-05T09:00:00Z');
const jour = (n: number) => new Date(J0.getTime() + n * MS_PAR_JOUR);
/** Builds attempts from a string such as "R,E,R" ; each attempt on its own item unless `items` says otherwise. */
function serie(
  s: string,
  o: { items?: string[]; neuf?: boolean[]; binaire?: boolean[]; jours?: number[] } = {},
): Tentative[] {
  return s.split(',').map((c, i) => ({
    itemId: o.items?.[i] ?? `item-${i}`,
    reussie: c === 'R',
    binaire: o.binaire?.[i] ?? false,
    contexteNeuf: o.neuf?.[i] ?? true,
    le: jour(o.jours?.[i] ?? i),
    ordre: i,
  }));
}

describe('etatNotion', () => {
  it('R,E,R,E,R ne rend jamais acquise', () => {
    const t = serie('R,E,R,E,R');
    for (let i = 1; i <= t.length; i++) expect(etatNotion(t.slice(0, i))).not.toBe('acquise');
  });
  it('R,R,R sur un meme item ne rend pas acquise', () => {
    expect(etatNotion(serie('R,R,R', { items: ['a', 'a', 'a'] }))).toBe('en-cours');
  });
  it('R,R,R sur trois items distincts dont un en contexte neuf rend acquise', () => {
    expect(etatNotion(serie('R,R,R', { neuf: [false, false, true] }))).toBe('acquise');
  });
  it('acquise exige un item en contexte neuf', () => {
    expect(etatNotion(serie('R,R,R', { neuf: [false, false, false] }))).toBe('en-cours');
  });
  it('un item binaire ne compte jamais', () => {
    expect(etatNotion(serie('R,R,R', { binaire: [true, false, false] }))).toBe('en-cours');
    expect(etatNotion(serie('R,R,R', { binaire: [true, true, true] }))).toBe('en-cours');
  });
  // L3c A3: a yes/no item is found by chance one time out of two, its failures count no more than
  // its successes.
  it('deux echecs sur des items binaires ne rendent pas a-revoir', () => {
    expect(etatNotion(serie('E,E', { binaire: [true, true] }))).toBe('en-cours');
  });
  it('des echecs binaires apres une acquisition la gardent acquise', () => {
    expect(etatNotion(serie('R,R,R,E,E', { binaire: [false, false, false, true, true] }))).toBe(
      'acquise',
    );
  });
  it('des echecs binaires ne signalent jamais a Eliott', () => {
    expect(
      signalerAEliott(serie('E,E,R,R,E,E', { binaire: [true, true, false, false, true, true] })),
    ).toBe(false);
  });
  it('deux echecs sur les trois dernieres tentatives rendent a-revoir', () => {
    expect(etatNotion(serie('R,R,R,E,R,E'))).toBe('a-revoir');
    expect(etatNotion(serie('E,E'))).toBe('a-revoir');
    expect(etatNotion(serie('E,E,R'))).toBe('a-revoir');
    expect(etatNotion(serie('E'))).toBe('en-cours');
  });
  it('acquise puis echec au rappel rend a-revoir', () => {
    expect(etatNotion(serie('R,R,R,E', { jours: [0, 1, 2, 9] }))).toBe('a-revoir');
  });
  it('un rappel reussi sur un item deja vu garde acquise', () => {
    expect(etatNotion(serie('R,R,R,R', { items: ['a', 'b', 'c', 'a'], jours: [0, 1, 2, 4] }))).toBe(
      'acquise',
    );
  });
  it('aucune tentative rend non-travaillee', () => {
    expect(etatNotion([])).toBe('non-travaillee');
  });
  it("l'ordre d'arrivee ne change rien : les tentatives se lisent par date", () => {
    const t = serie('R,E,R,E,R');
    expect(etatNotion([...t].reverse())).toBe(etatNotion(t));
  });
});

describe('signalerAEliott', () => {
  it('deux cycles a-revoir consecutifs signalent a Eliott', () => {
    expect(signalerAEliott(serie('E,E,E,R,R,E,E'))).toBe(true);
  });
  it('un seul cycle ne signale pas', () => {
    expect(signalerAEliott(serie('E,E,E,R,R'))).toBe(false);
  });
  it('une acquisition entre deux cycles remet le compte a zero', () => {
    expect(signalerAEliott(serie('E,E,E,R,R,R,E,E'))).toBe(false);
  });
});

describe('rappelDu', () => {
  it('rappel du a J+2 puis couvert par une tentative', () => {
    const t = serie('R,R,R', { jours: [0, 0, 0] });
    expect(acquiseLe(t)?.getTime()).toBe(jour(0).getTime());
    expect(rappelDu(t, jour(1))).toBe(false);
    expect(rappelDu(t, jour(2))).toBe(true);
    const couvert = [...t, ...serie('R', { items: ['item-9'], jours: [2] })];
    expect(rappelDu(couvert, jour(3))).toBe(false);
    expect(rappelDu(couvert, jour(7))).toBe(true);
  });
  it('rappel du a J+21 une fois J+2 et J+7 couverts', () => {
    const t = [
      ...serie('R,R,R', { jours: [0, 0, 0] }),
      ...serie('R,R', { items: ['item-8', 'item-9'], jours: [2, 7] }),
    ];
    expect(rappelDu(t, jour(20))).toBe(false);
    expect(rappelDu(t, jour(21))).toBe(true);
  });
  it('une notion acquise revient encore apres le vingt et unieme jour', () => {
    const t = [
      ...serie('R,R,R', { jours: [0, 0, 0] }),
      ...serie('R,R,R', { items: ['item-7', 'item-8', 'item-9'], jours: [2, 7, 21] }),
    ];
    expect(rappelDu(t, jour(44))).toBe(false);
    expect(rappelDu(t, jour(45))).toBe(true);
  });
  it('aucun rappel pour une notion non acquise', () => {
    expect(rappelDu(serie('R,E,R'), jour(30))).toBe(false);
  });
});

describe('etatModule', () => {
  const ie = moduleParcours('independance-education');
  const tout = new Set<TypeEtape>(ie.etapes.map((e) => e.type));
  const cas: [string, ReadonlySet<TypeEtape>, boolean, string][] = [
    ['rien de soumis', new Set<TypeEtape>(), false, 'a-faire'],
    ['une etape soumise', new Set<TypeEtape>(['video']), false, 'en-cours'],
    ['tout soumis, video pas encore validee', tout, false, 'depose'],
    ['tout soumis, video validee', tout, true, 'valide'],
  ];
  it.each(cas)('%s', (_, soumis, videoValidee, attendu) => {
    expect(etatModule(ie, { soumis, videoValidee })).toBe(attendu);
  });
  it("un module a venir n'a pas d'etat", () => {
    expect(
      etatModule(moduleParcours('gestion-du-risque'), { soumis: new Set(), videoValidee: false }),
    ).toBeNull();
  });
});

describe('lecture', () => {
  it('le deverrouillage suit la part de la duree, la vue entiere la sienne', () => {
    expect(lectureOuvre(59, 100)).toBe(false);
    expect(lectureOuvre(60, 100)).toBe(true);
    expect(vueEntiere(98, 100)).toBe(false);
    expect(vueEntiere(99, 100)).toBe(true);
    expect(lectureOuvre(10, 0)).toBe(false);
  });
});

describe('egalite de dates', () => {
  it("a date egale, l'ordre de la tentative tranche, jamais l'ordre du tableau", () => {
    // Meme horodatage pour les quatre : dans l'ordre E,R,R,R la notion est acquise ; lu dans l'ordre du
    // tableau renverse (R,R,R,E), elle serait a revoir. Seul le champ ordre peut trancher.
    const meme = serie('E,R,R,R', { jours: [0, 0, 0, 0] });
    expect(etatNotion(meme)).toBe('acquise');
    expect(etatNotion([...meme].reverse())).toBe('acquise');
  });
});

describe('moduleOuvert', () => {
  it('le premier module est ouvert, le suivant quand la derniere etape du precedent est soumise', () => {
    expect(moduleOuvert('independance-education', {}, TOUS)).toBe(true);
    expect(moduleOuvert('parametres-tradingview', {}, TOUS)).toBe(false);
    const ie = moduleParcours('independance-education');
    const derniere = ie.etapes[ie.etapes.length - 1]!.type;
    const avant = new Set<TypeEtape>(ie.etapes.slice(0, -1).map((e) => e.type));
    expect(
      moduleOuvert(
        'parametres-tradingview',
        {
          'independance-education': { soumis: avant, videoValidee: true },
        },
        TOUS,
      ),
    ).toBe(false);
    expect(
      moduleOuvert(
        'parametres-tradingview',
        {
          'independance-education': { soumis: new Set([derniere]), videoValidee: false },
        },
        TOUS,
      ),
    ).toBe(true);
    expect(moduleOuvert('gestion-du-risque', {}, TOUS)).toBe(false);
  });
});

describe('seuils', () => {
  it('les valeurs de la constitution, nommees une seule fois', () => {
    expect([LARGEUR_MIN, FENETRE_TENTATIVES, ECHECS_A_REVOIR]).toEqual([3, 3, 2]);
    expect([PART_DEVERROUILLAGE, PART_VUE_ENTIERE]).toEqual([0.6, 0.99]);
    expect([...RAPPELS_JOURS]).toEqual([2, 7, 21]);
  });
});

describe('paliers', () => {
  const valides = (...ids: ModuleId[]): Partial<Record<ModuleId, 'valide'>> =>
    Object.fromEntries(ids.map((i) => [i, 'valide' as const]));
  it('palierAtteint suit la conjonction des modules valides et des comptes rendus deposes', () => {
    expect(palierAtteint({}, 0)).toBeNull();
    expect(palierAtteint(valides('independance-education', 'parametres-tradingview'), 0)).toBe(
      'installe',
    );
    const quatre = valides(
      'independance-education',
      'parametres-tradingview',
      'prop-firms',
      'comprehension-de-marche',
    );
    expect(palierAtteint(quatre, 0)).toBe('lecteur-de-marche');
    const cinq = { ...quatre, ...valides('analyse-technique-et-gestion') };
    expect(palierAtteint(cinq, 1)).toBe('lecteur-de-marche');
    expect(palierAtteint(cinq, 2)).toBe('redacteur-de-plans');
  });
  it('chaque palier dit et ensuite', () => {
    for (const p of PALIERS) expect(p.ensuite.length).toBeGreaterThan(0);
  });
  it('un palier ne depend que de modules ouverts', () => {
    for (const p of PALIERS)
      for (const m of p.modules) expect(PARCOURS.find((x) => x.id === m)?.etat).toBe('ouvert');
  });
});
