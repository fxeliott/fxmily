import { describe, expect, it } from 'vitest';

import { RUBRIQUES_AVANT } from './compte-rendu';
import {
  dejaAilleurs,
  demande,
  fautesDeFiches,
  FICHES,
  gestesDeScene,
  NOMS_FICHES,
  reponsesDuMoment,
  valeursDeFiche,
  type GesteGarde,
} from './fiches';
import { PORTES } from './refus-mots';
import { BORNES_SCENE, type Gardes, type Geste, type Moment, type Scene } from './scene';

/** Fictitious moments, on the real sheets: what a card declares is judged against them. */
const moment = (id: string, geste: Geste | null, pas: readonly Moment[] = []): Moment =>
  ({ id, geste, pas }) as unknown as Moment;
const fiche = (...options: string[][]): Geste => ({
  type: 'fiche',
  champs: options.map((o) => ({ question: 'Une question', options: o, deja: null })),
});
const choix = (textes: readonly string[], si: ([number, number] | null)[] = []): Geste => ({
  type: 'choix',
  libre: true,
  options: textes.map((texte, i) => ({
    texte,
    dessin: null,
    retour: '',
    juste: false,
    si: si[i] ? { id: 'autre', de: si[i][0], a: si[i][1] } : null,
  })),
});
const NOMBRE: Geste = {
  type: 'nombre',
  min: 0,
  max: 100,
  pas: 10,
  depart: 10,
  unite: 'sur 100',
  nom: 'x',
  vrai: null,
};
const MAIN: Geste = { type: 'scene', mesure: false, consigne: '', laisse: [] };
const mots = (f: keyof typeof FICHES, c: string) => Object.values(FICHES[f].champs[c]!.options!);
const scene = (moments: readonly Moment[], fiches?: Record<string, unknown>, gardes: Gardes = {}) =>
  ({
    acteur: 'lumieres',
    image: 'x',
    donnees: fiches ? { fiches } : {},
    moments,
    gardes,
  }) as unknown as Scene;

const PERTE = { fiche: 'trade', sujet: 'perdant', champs: ['plan', 'qui'] };
const CARTE = scene(
  [
    moment('ta-perte', fiche(mots('trade', 'plan'), mots('trade', 'qui'))),
    moment('raison', choix(mots('regle', 'raison'))),
    moment('combien', NOMBRE),
    moment('regle', choix(['a', 'b', 'c', 'd'], [null, [0, 0], [1, 2], [1, 1]])),
    moment('tri', {
      type: 'ranger',
      cases: ['x', 'y'],
      items: [1, 2, 3].map(() => ({ texte: '', bonne: 0, retours: [''] })),
    }),
    moment('trois', MAIN),
    moment('photo', null, [
      moment('risque', choix(mots('photo', 'risque'))),
      moment('mois', choix(mots('photo', 'mois'))),
      moment('pari', choix(['Oui', 'Non'])),
    ]),
    moment('limite', NOMBRE),
  ],
  {
    'ta-perte': PERTE,
    raison: { fiche: 'regle', sujet: 'mienne', champs: ['raison'] },
    trois: { fiche: 'ordre', sujet: 'trader-seul', champs: ['cartes'] },
    risque: { fiche: 'photo', sujet: 'moi', champs: ['risque'] },
    mois: { fiche: 'photo', sujet: 'moi', champs: ['mois'] },
    limite: { fiche: 'societe', sujet: 'the5ers', champs: ['limite'] },
  },
  { tenus: [0, 3], prix: null, vus: [0, 4, 2], cartes: [0, 7, 3] },
);

describe('les fiches, en donnees', () => {
  it('chaque champ garde est relu quelque part : redemande apres, ou rappele', () => {
    const jamaisRelus = NOMS_FICHES.flatMap((nom) => {
      const { champs, revient } = FICHES[nom];
      return Object.keys(champs)
        .filter(
          (c) => !revient.some((r) => (!r.nait && r.champs.includes(c)) || r.rappelle?.includes(c)),
        )
        .map((c) => `${nom}.${c}`);
    });
    expect(jamaisRelus).toEqual([]);
  });

  it('chaque retour nomme des champs, des sujets et un endroit qui existent', () => {
    for (const nom of NOMS_FICHES) {
      const { champs, sujets, revient } = FICHES[nom];
      for (const r of revient) {
        for (const c of [...r.champs, ...(r.rappelle ?? []), ...(r.si ? [r.si.champ] : [])])
          expect(champs, `${nom} ${c}`).toHaveProperty([c]);
        for (const s of r.sujets ?? []) expect(sujets, `${nom} ${s}`).toHaveProperty([s]);
        const lieu =
          r.ou === 'visite' ? r.apresJours : (r.ou === 'carte' ? r.cartes : r.modules)?.length;
        expect(lieu, `${nom} ${r.ou}`).toBeGreaterThan(0);
      }
      for (const [cle, c] of Object.entries(champs)) {
        expect(Number(!!c.options) + Number(!!c.nombre), `${nom}.${cle}`).toBe(1);
        if (c.mieux) expect(c.options, `${nom}.${cle}`).toHaveProperty([c.mieux]);
        for (const v of c.si?.vaut ?? [])
          expect(champs[c.si!.champ]?.options, `${nom}.${cle}`).toHaveProperty([v]);
        // A key that looks like a number would be moved ahead of the others by the language itself.
        for (const k of Object.keys(c.options ?? {})) expect(k).not.toMatch(/^\d+$/);
        // What a card can write as one answer of a trace.
        for (const m of Object.values(c.options ?? {}))
          expect(m.length, m).toBeLessThanOrEqual(BORNES_SCENE.caseSignes);
      }
    }
  });

  it('les neuf portes et les six gestes d un compte rendu gardent les cles que l app a deja', () => {
    expect(FICHES.regle.champs['porte']!.options).toEqual(PORTES);
    expect(Object.keys(FICHES.ecarts.champs['geste']!.options!)).toEqual([...RUBRIQUES_AVANT]);
  });

  it('aucun mot ne juge la personne, ne la felicite ni ne parle de son argent gagne', () => {
    const dits = JSON.stringify(FICHES);
    expect(dits).not.toMatch(
      /bravo|félicit|progr[eè]s|rentab|\bgains?\b|profit|€|euros gagn|mauvais|\bnul\b/i,
    );
  });
});

describe('la liste fermee', () => {
  it('une reponse se dit par son rang ou par sa cle, et se garde par sa cle', () => {
    expect(valeursDeFiche('trade', 'perdant', { plan: 1, qui: 'refaire' })).toEqual({
      plan: 'non',
      qui: 'refaire',
    });
    expect(valeursDeFiche('ordre', 'trader-seul', { cartes: [6, 1, 'lecture'] })).toEqual({
      cartes: ['risque', 'plan', 'lecture'],
    });
    expect(valeursDeFiche('societe', 'the5ers', { limite: 4.5 })).toEqual({ limite: 4.5 });
  });

  it.each([
    ['fiche inconnue', 'inconnue', 'perdant', { plan: 0 }],
    ['fiche nommee comme un objet', 'constructor', 'perdant', { plan: 0 }],
    ['sujet inconnu', 'trade', 'cousin', { plan: 0 }],
    ['champ inconnu', 'trade', 'perdant', { plan: 0, montant: 1200 }],
    ['rang hors de la liste', 'trade', 'perdant', { plan: 2 }],
    ['rang negatif', 'trade', 'perdant', { plan: -1 }],
    ['texte libre', 'trade', 'perdant', { plan: 'je ne sais plus trop' }],
    ['nombre hors de ses bornes', 'societe', 'the5ers', { limite: 101 }],
    ['pas un nombre', 'societe', 'the5ers', { limite: Number.NaN }],
    ['trop de cartes', 'ordre', 'trader-seul', { cartes: [0, 1, 2, 3] }],
    ['deux fois la meme carte', 'ordre', 'trader-seul', { cartes: [1, 1] }],
    ['rien', 'trade', 'perdant', {}],
  ])('%s : rien n est garde', (_nom, f, sujet, valeurs) => {
    expect(valeursDeFiche(f, sujet, valeurs)).toBeNull();
  });

  it('un champ qui depend d un autre ne se demande qu apres lui', () => {
    const { fait, manque } = FICHES.regle.champs;
    expect(demande(fait!, {})).toBe(false);
    expect(demande(fait!, { occasion: 'non' })).toBe(false);
    expect(demande(fait!, { occasion: 'oui' })).toBe(true);
    expect(demande(manque!, { occasion: 'oui', seul: 'non' })).toBe(false);
  });
});

describe('ce qu une carte declare', () => {
  it('une carte juste ne se fait rien dire, une carte sans fiche non plus', () => {
    expect(fautesDeFiches(CARTE)).toEqual([]);
    expect(fautesDeFiches(scene([moment('a', null)]))).toEqual([]);
  });

  it.each([
    ['un moment absent', { ailleurs: PERTE }, /aucun moment/],
    ['une fiche inconnue', { m: { ...PERTE, fiche: 'x' } }, /inconnus/],
    ['un sujet inconnu', { m: { ...PERTE, sujet: 'x' } }, /inconnus/],
    ['un champ inconnu', { m: { ...PERTE, champs: ['x', 'y'] } }, /inconnus/],
    ['un champ de moins', { m: { ...PERTE, champs: ['plan'] } }, /mot pour mot/],
    // The very fault a rank hides: « Non » would be kept as « oui ».
    ['deux reponses inversees', { n: { ...PERTE, champs: ['plan'] } }, /mot pour mot/],
  ])('%s se refuse par son nom', (_nom, fiches, dit) => {
    const s = scene(
      [
        moment('m', fiche(mots('trade', 'plan'), mots('trade', 'qui'))),
        moment('n', choix(['Non', 'Oui'])),
      ],
      fiches,
    );
    expect(fautesDeFiches(s).join()).toMatch(dit);
  });

  it('un champ rempli par l acteur se declare dans @gardes, avec les reponses du champ', () => {
    const avec = (gardes: Gardes) =>
      fautesDeFiches(
        scene(
          [moment('m', MAIN)],
          { m: { fiche: 'ordre', sujet: 'trader-seul', champs: ['cartes'] } },
          gardes,
        ),
      ).join();
    expect(avec({ cartes: [0, 7, 3] })).toBe('');
    // Not declared, one card more, no list, one more kept: each says what the card must write.
    for (const g of [
      {},
      { cartes: [0, 8, 3] },
      { cartes: [0, 7] },
      { cartes: [0, 7, 4] },
    ] as Gardes[])
      expect(avec(g)).toContain('@gardes veut "cartes": [0,7,3]');
  });

  it('la typographie de la carte ne la fait pas refuser', () => {
    const s = scene(
      [
        moment(
          'm',
          choix([
            'Mon plan',
            'Quelqu’un d’autre',
            'Le prix qui bougeait ',
            'L’envie de me refaire',
          ]),
        ),
      ],
      {
        m: { fiche: 'trade', sujet: 'perdant', champs: ['qui'] },
      },
    );
    expect(fautesDeFiches(s)).toEqual([]);
  });
});

describe('ce qu un moment laisse', () => {
  it('une fiche par ses cles, un autre geste par ses rangs', () => {
    expect(gestesDeScene(CARTE, 'ta-perte', { 'ta-perte': [1, 3] })).toEqual([
      {
        exercice: 'fiche',
        fiche: 'trade',
        sujet: 'perdant',
        moment: 'ta-perte',
        valeurs: { plan: 'non', qui: 'refaire' },
        version: 1,
      },
    ]);
    expect(gestesDeScene(CARTE, 'combien', { combien: 40, tenus: 2 })).toEqual([
      { exercice: 'scene', moment: 'combien', valeurs: { combien: 40, tenus: 2 }, version: 1 },
    ]);
    // The case of each thing: two may go to the same one ; and a list the actor keeps for itself.
    expect(gestesDeScene(CARTE, 'tri', { tri: [1, 1, 0], vus: [4, 0] })).toMatchObject([
      { exercice: 'scene', valeurs: { tri: [1, 1, 0], vus: [4, 0] } },
    ]);
  });

  it('un moment en plusieurs pas remplit une seule fiche, et garde a part ce qui n en est pas', () => {
    expect(gestesDeScene(CARTE, 'photo', { risque: 3, mois: 4, pari: 1 })).toMatchObject([
      { exercice: 'scene', moment: 'photo', valeurs: { pari: 1 } },
      { exercice: 'fiche', fiche: 'photo', valeurs: { risque: 'plus-de-5', mois: 'bloque' } },
    ]);
  });

  it('un acteur nomme lui meme le champ qu il remplit', () => {
    expect(gestesDeScene(CARTE, 'trois', { cartes: [1, 3, 6] })).toMatchObject([
      { exercice: 'fiche', fiche: 'ordre', valeurs: { cartes: ['plan', 'lecture', 'risque'] } },
    ]);
  });

  it('un mot que l acteur garde pour la carte ne part jamais, et ne fait rien refuser', () => {
    expect(gestesDeScene(CARTE, 'combien', { combien: 40, prix: 1.104 })).toMatchObject([
      { valeurs: { combien: 40 } },
    ]);
    expect(gestesDeScene(CARTE, 'trois', { prix: 'cher' })).toEqual([]);
  });

  it.each([
    ['un moment que la carte n a pas', 'inconnu', { inconnu: 1 }],
    ['un nom que la carte n a pas', 'combien', { combien: 40, solde: 3 }],
    ['un nom d objet', 'combien', { constructor: 1 }],
    ['un rang hors de la liste', 'ta-perte', { 'ta-perte': [0, 4] }],
    ['une question de moins', 'ta-perte', { 'ta-perte': [0] }],
    ['un nombre entre deux pas', 'combien', { combien: 45 }],
    ['un nombre hors des bornes', 'combien', { combien: 110 }],
    ['une reponse jamais offerte a la fois', 'regle', { regle: 3 }],
    ['une case que le tri n a pas', 'tri', { tri: [0, 2] }],
    ['une chose de trop', 'tri', { tri: [0, 0, 0, 0] }],
    ['une liste trop longue', 'tri', { vus: [0, 1, 2] }],
    ['deux fois la meme dans une liste', 'tri', { vus: [1, 1] }],
    ['une liste la ou il faut un nombre', 'tri', { tenus: [1] }],
    ['un nom de l acteur hors de ses bornes', 'combien', { tenus: 4 }],
    ['pas un nombre', 'combien', { tenus: Number.NaN }],
    ['une fiche a moitie inventee', 'trois', { cartes: ['plan', 'fusee'] }],
    ['une reponse a une scene qui se joue a la main', 'trois', { trois: 1 }],
  ])('%s : rien de l envoi n est garde', (_nom, m, valeurs) => {
    expect(gestesDeScene(CARTE, m, valeurs)).toBeNull();
  });

  it('un geste que cette liste ne connait pas encore est refuse, jamais garde tel quel', () => {
    const s = scene([moment('neuf', { type: 'souffler' } as unknown as Geste)]);
    expect(gestesDeScene(s, 'neuf', { neuf: 1 })).toBeNull();
  });
});

describe('la carte rouverte', () => {
  it('chaque fiche rend a la carte exactement ce qu elle avait donne', () => {
    for (const [m, recues] of [
      ['ta-perte', { 'ta-perte': [1, 3] }],
      ['raison', { raison: 2 }],
      ['trois', { cartes: [6, 1, 3] }],
      ['photo', { risque: 0, mois: 4 }],
      ['limite', { limite: 50 }],
    ] as const) {
      const [g] = gestesDeScene(CARTE, m, recues)!;
      expect(reponsesDuMoment(CARTE, g as Extract<GesteGarde, { exercice: 'fiche' }>)).toEqual(
        recues,
      );
    }
  });

  it('un champ deja demande par une autre carte s ouvre rempli, le reste reste a dire', () => {
    const [plan, qui, pendant] = ['plan', 'qui', 'pendant'].map((c) => mots('trade', c));
    const g = fiche(plan!, qui!, pendant!) as Extract<Geste, { type: 'fiche' }>;
    const s = scene(
      [
        moment('perdant', {
          ...g,
          champs: [
            { ...g.champs[0]!, deja: 'autre-carte/ta-perte.1' },
            { ...g.champs[1]!, deja: 'autre-carte/ta-perte.2' },
            g.champs[2]!,
          ],
        }),
      ],
      { perdant: { ...PERTE, champs: ['plan', 'qui', 'pendant'] } },
    );
    expect(dejaAilleurs(s, () => ({ plan: 'non', qui: 'refaire', pendant: 'peur' }))).toEqual({
      'autre-carte/ta-perte': [1, 3],
    });
    expect(dejaAilleurs(s, () => ({}))).toEqual({});
  });
});
