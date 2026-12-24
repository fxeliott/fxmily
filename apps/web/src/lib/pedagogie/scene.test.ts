import { describe, expect, it } from 'vitest';

import { motsVisibles } from '../../../../../scripts/pedagogie/couverture-cours.mjs';
import {
  noeudsDe,
  refusDessins,
  refusScenes,
} from '../../../../../scripts/pedagogie/lib/dessins.mjs';

import { LeconSchema, lireCarte } from './lecon/schema';
import {
  DEPART,
  ecrireEtat,
  estFait,
  lire,
  lireScene,
  motsDuMoment,
  optionsDe,
  relireEtat,
  type Moment,
} from './scene';

// The format of a card in scene. Fictitious card and words, a gardener and his rows: no word of a real card.
const SCENE = [
  '::: scene acteur=lumieres',
  'Cent graines, une par rang.',
  '@donnees {',
  '  "noms": ["Trop tôt", "Trop tard", "Trop peu"],',
  '  "etats": {',
  '    "debut": { "forme": "carre", "vient": true },',
  '    "combien": { "suitNombre": true },',
  '    "vrai": { "perdus": [40, 60], "compte": true },',
  '    "raison": { "forme": "trois", "suit": "raison" },',
  '    "regle": { "suit": "raison" },',
  '    "ecrit": {}, "fin": { "seul": true }',
  '  }',
  '}',
  ':::',
];
const MOMENTS: Record<string, string[]> = {
  debut: ['# Le jardin', 'Cent graines. Cent rangs.', '@suite Commencer'],
  combien: ['# Combien lèvent ?', '@nombre min=0 max=100 depart=10 sur 100 | Ton estimation'],
  vrai: [
    '@chiffre 40 | à 60 sur 100',
    'Tu avais dit **{combien}**.',
    '[combien 0-39] Un peu plus.',
    '[combien 40-100] Tu avais vu juste.',
    '@source Le carnet du jardinier, 2020',
  ],
  raison: ['# Trois raisons', '@touche Trop tôt', '@touche Trop tard', '@touche Trop peu'],
  regle: [
    '# Quelle règle ?',
    "@option Être meilleur | **Meilleur, c'est quoi ?** Personne ne sait.",
    '@juste [raison 1] Je sème après la pluie | **Oui.** Ça se vérifie.',
    '@juste [raison 2-3] Je note ma date | **Oui.** Ça se vérifie.',
  ],
  ecrit: ['# Écris-la.'],
  fin: [
    '# Elle est à toi.',
    '@garde [raison 1] Je sème après la pluie. | On en reparle.',
    '@garde [raison 2-3] Je note ma date.',
  ],
};
const QUESTION = '::: question-libre id=ta-regle\nQuelle règle gardes-tu ?\n:::';
const COURS: Record<string, string> = {
  debut: 'Le cours écrit du début.',
  vrai: 'Le carnet entier [900000001 13:25].\n\n::: approfondir\nUne source fictive.\n:::',
  ecrit: QUESTION,
};
const carte = (
  change: Record<string, string[]> = {},
  { scene = SCENE, cours = COURS }: { scene?: string[]; cours?: Record<string, string> } = {},
) =>
  [
    '---\nmodule: comprehension-de-marche\n---',
    scene.join('\n'),
    ...Object.entries({ ...MOMENTS, ...change }).flatMap(([id, l]) => [
      `::: moment id=${id}\n${l.join('\n')}\n:::`,
      cours[id] ?? '',
    ]),
  ].join('\n\n');
const lue = (texte: string) => lireScene(lireCarte(texte));
const fautes = (...a: Parameters<typeof carte>) => lue(carte(...a)).fautes.join(' ; ');

describe('une carte en scene : lue entiere, ou refusee par son nom', () => {
  const { scene, fautes: f } = lue(carte());

  it('se lit : son acteur, ses moments, son cours range sous le bon moment', () => {
    expect(f).toEqual([]);
    expect(scene?.acteur).toBe('lumieres');
    expect(scene?.image).toBe('Cent graines, une par rang.');
    expect(scene?.moments.map((m) => m.id)).toEqual(Object.keys(MOMENTS));
    expect(scene?.moments.map((m) => m.geste?.type ?? null)).toEqual([
      null,
      'nombre',
      null,
      'choix',
      'choix',
      'ecrire',
      null,
    ]);
    // Ranks among the nodes: the paragraph and the fold under « vrai », nothing under the question's moment but itself.
    const noeuds = lireCarte(carte());
    expect(scene?.moments.map((m) => m.cours.length)).toEqual([1, 0, 2, 0, 0, 0, 0]);
    expect(noeuds[scene!.moments[2]!.cours[0]!]).toEqual({
      nature: 'texte',
      texte: 'Le carnet entier [900000001 13:25].',
    });
  });

  it('une carte sans moment reste ce qu elle est : aucune scene, aucune faute', () => {
    expect(lue('Un paragraphe.\n\n' + QUESTION)).toEqual({ scene: null, fautes: [] });
  });

  it('le schema de la lecon la prend, et refuse la meme avec un defaut', () => {
    const lecon = (texte: string) =>
      LeconSchema.safeParse({
        module: 'comprehension-de-marche',
        carte: 'carte-fictive',
        videoId: '900000001',
        premiereDuModule: false,
        objectif: 'comprehension-de-marche.situer-le-contexte',
        notions: ['comprehension-de-marche.notion-fictive'],
        noeuds: lireCarte(texte),
      }).success;
    expect(lecon(carte())).toBe(true);
    expect(lecon(carte({ debut: ['@inconnue x', '# Le jardin'] }))).toBe(false);
  });

  it('le chargeur lit les memes noeuds que l app, et rend les memes refus', () => {
    expect(noeudsDe(carte())).toEqual(lireCarte(carte()));
    expect(refusScenes([{ carte: 'fictive.md', texte: carte() }])).toEqual([]);
    expect(refusScenes([{ carte: 'fictive.md', texte: carte({ debut: ['@x'] }) }]).join()).toMatch(
      /^fictive\.md : moment debut : /,
    );
  });

  const long = Array.from({ length: 26 }, () => 'mot').join(' ');
  it.each([
    ['une ligne inconnue', { debut: ['# Le jardin', '@danse vite'] }, 'ligne inconnue : @danse'],
    ['un titre de 13 mots', { debut: ['# un deux trois quatre cinq six sept huit neuf dix onze douze treize'] }, 'titre : 12 mots'], // prettier-ignore
    ['une phrase de 26 mots', { debut: ['# Le jardin', long] }, 'phrase : 25 mots'],
    ['un retour de 26 mots', { regle: ['# Quoi ?', `@option Un | ${long}`, '@juste Deux | Oui.'] }, 'retour : 25 mots'], // prettier-ignore
    ['un moment sans titre', { debut: ['Une phrase seule.'] }, 'un titre, un chiffre'],
    ['un geste sans juste', { regle: ['# Quoi ?', '@option Un | Non.', '@option Deux | Non.'] }, 'geste sans juste'], // prettier-ignore
    ['un geste sans juste pour une seule des reponses', { regle: ['# Quoi ?', '@option Un | Non.', '@option Deux | Non.', '@juste [raison 1-2] Trois | Oui.'] }, 'geste sans juste (raison 3)'], // prettier-ignore
    ['deux justes', { regle: ['# Quoi ?', '@juste Un | Oui.', '@juste Deux | Oui.'] }, 'geste a plusieurs justes'], // prettier-ignore
    ['une option jugee sans retour', { regle: ['# Quoi ?', '@option Un', '@juste Deux | Oui.'] }, 'option sans retour'], // prettier-ignore
    ['un dessin inconnu', { regle: ['# Quoi ?', '@option :lune: Un | Non.', '@juste Deux | Oui.'] }, 'dessin inconnu : lune'], // prettier-ignore
    ['du bleu sur un choix juge', { regle: ['# Quoi ?', '@option Un | Non.', '@juste :bleu: Deux | Oui.'] }, 'bleu sur un choix juge'], // prettier-ignore
    ['deux reponses en bleu', { raison: ['# Trois raisons', '@touche :bleu: Un', '@touche :bleu: Deux'] }, 'deux reponses en bleu'], // prettier-ignore
    ['une seule option', { raison: ['# Trois raisons', '@touche Seule'] }, 'options : 2 a 4'],
    ['deux gestes', { combien: ['# Combien ?', '@nombre min=0 max=9 depart=1 sur 9 | Nom', '@touche Un', '@touche Deux'] }, 'un seul geste'], // prettier-ignore
    ['un nombre dont le depart sort des bornes', { combien: ['# Combien ?', '@nombre min=0 max=9 depart=10 sur 9 | Nom'] }, 'nombre : min, max et depart'], // prettier-ignore
    ['un item sans case', { raison: ['# Range', '@case Ici', '@case Là', '@item 3 Une pomme | Non.', '@item 1 Une poire | Oui.'] }, 'geste sans juste : Une pomme'], // prettier-ignore
    ['une condition sur une reponse jamais demandee', { debut: ['# Le jardin', '[pluie 1] Il pleut.'] }, 'condition hors de la reponse : [pluie 1]'], // prettier-ignore
    ['une condition hors des bornes', { regle: ['# Quoi ?', '@option [raison 4] Un | Non.', '@juste Deux | Oui.'] }, 'condition hors de la reponse : [raison 4]'], // prettier-ignore
    ['une reponse citee avant d etre donnee', { debut: ['# Le jardin', 'Tu as dit {combien}.'] }, 'reponse inconnue : {combien}'], // prettier-ignore
    ['une regle gardee qui se tait pour une reponse', { fin: ['# À toi.', '@garde [raison 1-2] Je sème.'] }, 'garde : rien a dire pour raison 3'], // prettier-ignore
    ['une balise', { debut: ['# Le <b>jardin</b>'] }, 'aucune balise'],
    ['une minute dans les mots', { debut: ['# Le jardin', 'Vois [900000001 13:25].'] }, 'une minute va dans le cours'], // prettier-ignore
    ['un bouton trop long', { debut: ['# Le jardin', '@suite Continuer vers la suite du jardin'] }, 'suite : 28 signes'], // prettier-ignore
  ] as [string, Record<string, string[]>, string][])('refuse %s', (_, change, dit) => {
    expect(fautes(change)).toContain(dit);
  });

  it('refuse une scene mal montee', () => {
    const sans = (l: string) => SCENE.filter((x) => !x.includes(l));
    const change = (de: string, a: string) => SCENE.map((x) => x.replace(de, a));
    expect(fautes({}, { scene: change('lumieres', 'fanfare') })).toContain('acteur inconnu');
    expect(fautes({}, { scene: sans('Cent graines') })).toContain('une phrase qui dit');
    expect(fautes({}, { scene: change('"noms"', 'noms') })).toContain('donnees illisibles');
    expect(fautes({}, { scene: sans('"debut"') })).toContain('etat absent : debut');
    expect(fautes({}, { scene: change('"debut"', '"depart"') })).toContain('etat sans moment');
    expect(fautes({}, { scene: change('"seul"', '"seule"') })).toContain('etat fin : inconnu');
    expect(fautes({}, { scene: change('[40, 60]', '[60, 40]') })).toContain('perdus');
    expect(fautes({}, { cours: { ...COURS, ecrit: '' } })).toContain('la question de la carte');
    // Under a gesture, the question says the card is crossed by the hand (scene-par-la-main.test.ts).
    expect(fautes({}, { cours: { ...COURS, raison: QUESTION, ecrit: '' } })).toBe('');
    expect(lue(`Un paragraphe.\n\n${carte()}`).fautes.join()).toContain('le premier bloc');
    expect(lue(carte().replace(':::\n\n::: moment id=debut', ':::\n\nTrop tôt.\n\n::: moment id=debut')).fautes.join()).toContain('un moment avant le premier paragraphe'); // prettier-ignore
  });
});

describe('ce que ses reponses changent aux mots', () => {
  const m = Object.fromEntries(lue(carte()).scene!.moments.map((x) => [x.id, x])) as Record<
    string,
    Moment
  >;

  it('une ligne se dit pour sa reponse seulement, et jamais avant elle', () => {
    expect(lire(m['vrai']!.dit, {})).toBe('');
    expect(lire(m['vrai']!.dit, { combien: 39 })).toBe('Tu avais dit **39**. Un peu plus.');
    expect(lire(m['vrai']!.dit, { combien: 40 })).toBe('Tu avais dit **40**. Tu avais vu juste.');
    // The author counts a choice from 1, the answer is kept from 0.
    expect(lire(m['fin']!.garde, { raison: 0 })).toBe('Je sème après la pluie.');
    expect(lire(m['fin']!.garde, { raison: 2 })).toBe('Je note ma date.');
  });

  it('une bougie se pose a cote d une option, jamais dans ses mots', () => {
    const g = lue(
      carte({ regle: ['# Quoi ?', '@option :hausse: Un | Non.', '@juste Deux | Oui.'] }),
    ).scene!.moments[4]!.geste;
    expect(g?.type === 'choix' && g.options.map((o) => [o.texte, o.dessin])).toEqual([
      ['Un', 'hausse'],
      ['Deux', null],
    ]);
  });

  it('les options suivent la reponse d avant ; toutes, dans la page lue sans son script', () => {
    const g = m['regle']!.geste;
    if (g?.type !== 'choix') throw new Error('un choix');
    expect(optionsDe(g, { raison: 1 }).map((o) => o.texte)).toEqual([
      'Être meilleur',
      'Je note ma date',
    ]);
    expect(optionsDe(g, {}, true)).toHaveLength(3);
  });
});

describe('ce qu un membre lit d une scene : ses mots, jamais ses donnees', () => {
  it('les mots d un moment, sans le nom de ses lignes, ses reglages ni ses conditions', () => {
    const lus = (t: string) => motsDuMoment(t).split(/\s+/).filter(Boolean);
    expect(lus('# Un titre\n@nombre min=0 max=9 depart=1 sur neuf | Son nom')).toEqual([
      'Un',
      'titre',
      'sur',
      'neuf',
      'Son',
      'nom',
    ]);
    expect(lus('@option [r 1-2] :hausse: Une option | Son retour.')).toEqual([
      'Une',
      'option',
      'Son',
      'retour.',
    ]);
  });

  it('la mesure du cours et la garde des dessins ne lisent pas les donnees de la scene', () => {
    expect(motsVisibles(`${SCENE.join('\n')}\n\nDeux mots.`)).toHaveLength(2);
    const dessin = { carte: 'c.md', type: 'schema', attributs: { id: 'd' }, lignes: [], rendu: '' };
    const texte = `${SCENE.join('\n')}\n\n::: schema id=d\n:::\n\nIl en reste 39.`;
    const refus = (n: string) =>
      refusDessins([{ carte: 'c.md', texte }], [{ ...dessin, nombres: [n] }]).join();
    expect(refus('39')).toBe('');
    expect(refus('60')).toContain('la carte ne dit plus 60');
  });
});

describe('ce que l onglet garde', () => {
  const moments = lue(carte()).scene!.moments;
  const etat = (a: string, r: Record<string, unknown>) => JSON.stringify({ a, r });

  it('un rechargement rend le moment atteint et ses reponses', () => {
    const e = { n: 4, reponses: { combien: 52, raison: 2 } };
    expect(relireEtat(moments, ecrireEtat(moments, e), false)).toEqual(e);
  });

  it('jamais plus loin que le premier geste qui attend, tant que la carte n est pas franchie', () => {
    const r = { combien: 52, raison: 2, regle: 1 };
    expect(relireEtat(moments, etat('fin', r), false).n).toBe(5);
    expect(relireEtat(moments, etat('fin', r), true).n).toBe(6);
    expect(relireEtat(moments, etat('fin', { ...r, regle: 0 }), true).n).toBe(4);
  });

  it('un etat abime, d une carte reecrite ou hors de ses bornes repart de ce qui tient', () => {
    expect(relireEtat(moments, null, false)).toEqual(DEPART);
    expect(relireEtat(moments, '{', false)).toEqual(DEPART);
    expect(relireEtat(moments, etat('parti', { combien: 5 }), false).n).toBe(0);
    expect(relireEtat(moments, etat('vrai', { combien: 500, raison: 9 }), false)).toEqual({
      n: 2,
      reponses: {},
    });
  });

  it('un geste est fait : la bonne reponse, jamais une autre', () => {
    const regle = moments[4]!;
    expect(estFait(regle, { raison: 0, regle: 0 }, false)).toBe(false);
    expect(estFait(regle, { raison: 0, regle: 1 }, false)).toBe(true);
    expect(estFait(moments[5]!, {}, false)).toBe(false);
    expect(estFait(moments[5]!, {}, true)).toBe(true);
  });
});

describe('le marche : ses donnees se jugent avant d etre dessinees', () => {
  const GRAPHIQUE = `::: graphique id=un-marche paire=EURUSD unite=H4 prix=video\nRegarde la fin.\n@bougies ${'5,9,1,6 '.repeat(10)}\n:::`;
  const bandes = [
    { a: 10, dit: '**Trop près.** Il respire encore.' },
    { a: 30, dit: '**Là où tu as tort.**', bon: true },
  ];
  const D = {
    graphique: 'un-marche',
    vues: { pres: { x0: 1, x1: 9, y0: 0, y1: 10 } },
    zones: { vente: { de: 2, haut: 8, bas: 6, nom: 'Une zone' } },
    futurs: { engage: [{ o: 5, h: 6, l: 1, c: 2 }] },
    chemins: { passe: [[9, 5], [11, 2]], touche: [[9, 5], [11, 9]] }, // prettier-ignore
    position: { sens: -1, entree: 5, stop: { depart: 7, min: 6, max: 20, bandes } },
    epreuve: { moment: 'stop', seuil: 9, touche: 'touche', passe: 'passe', ditTouche: 'Sorti.', ditPasse: 'Passé.', rejouer: 'Rejouer' }, // prettier-ignore
    etats: {
      debut: { vue: 'tout', dessine: true },
      bougie: { vue: 'pres', zones: ['vente'], choix: [{}, { futur: 'engage' }] },
      stop: { position: ['entree', 'stop'], main: 'stop' },
      ecrit: {},
    },
  };
  const marche = (d: object) =>
    [
      `::: scene acteur=marche\nUn marché fictif.\n@donnees ${JSON.stringify(d)}\n:::`,
      '::: moment id=debut\n# Un marché\n:::',
      GRAPHIQUE,
      '::: moment id=bougie\n# Laquelle ?\n@option Une | Non.\n@juste Deux | Oui.\n:::',
      '::: moment id=stop\n# Où ?\n@scene Fais glisser ton stop.\n:::',
      '::: moment id=ecrit\n# Écris.\n:::',
      QUESTION,
    ].join('\n\n');
  const refus = (change: object) => lue(marche({ ...D, ...change })).fautes.join(' ; ');

  it('se lit', () => {
    expect(lue(marche(D)).fautes).toEqual([]);
    // Which moment fills which sheet is judged with the sheets ; any other name is still unknown to this stage.
    expect(refus({ fiches: {} })).toBe('');
    expect(refus({ fiche: {} })).toContain('donnee inconnue : fiche');
  });

  it.each([
    ['un graphique absent de la carte', { graphique: 'ailleurs' }, 'l id d un graphique'],
    ['un etat qui montre une zone inconnue', { zones: {} }, 'vente inconnu'],
    ['un futur inconnu', { futurs: {} }, 'futur inconnu'],
    ['une bougie dont le haut est sous le corps', { futurs: { engage: [{ o: 5, h: 4, l: 1, c: 2 }] } }, 'futur engage'], // prettier-ignore
    ['un stop sans bonne place', { position: { ...D.position, stop: { ...D.position.stop, bandes: [{ a: 30, dit: 'Non.' }] } } }, 'stop : geste sans juste'], // prettier-ignore
    ['des bandes qui s arretent avant le max', { position: { ...D.position, stop: { ...D.position.stop, max: 40 } } }, 'jusqu au max'], // prettier-ignore
    ['un geste sur la scene sans prise', { etats: { ...D.etats, stop: {} } }, 'geste sur la scene sans main'], // prettier-ignore
    ['une option sans son etat', { etats: { ...D.etats, bougie: { choix: [{}] } } }, 'un etat par option'], // prettier-ignore
    ['une epreuve sans chemin', { chemins: {} }, 'epreuve'],
  ] as [string, object, string][])('refuse %s', (_, change, dit) => {
    expect(refus(change)).toContain(dit);
  });
});
