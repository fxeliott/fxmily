import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));

import { mesureDuCours, objectifsDuControle, verdictsDuControle } from './controle';
import { gestesDeScene, reponsesDuMoment } from './fiches';
import { lireCarte, type Lecon } from './lecon/schema';
import {
  ACTEURS,
  ecrireEtat,
  estFait,
  lire,
  lireScene,
  ouvrirAilleurs,
  relireEtat,
  resteADonner,
  trierReponses,
  VU,
} from './scene';
import { carteDEssai } from './scene.test-aide';

/** How a card in scene says it is crossed: by the place of its question. Fictitious words, a gardener. */
const m = (id: string, ...l: string[]) => `::: moment id=${id}\n${l.join('\n')}\n:::`;
const QUESTION = '::: question-libre id=ta-regle\nQuelle règle ?\n:::';
const TETE =
  '::: scene acteur=essai\nUn jardin.\n@gardes {"graines": [0, 9], "cartes": [0, 7, 3], "lieu": null}\n:::';
const SEMER = m('semer', '# Sème.', '@scene Touche la terre.', '@laisse graines');
const FIN = m('fin', '# À toi.');
const lue = (...blocs: string[]) =>
  lireScene(lireCarte(carteDEssai([TETE, ...blocs].join('\n\n'))));
const fautes = (...blocs: string[]) => lue(...blocs).fautes.join('\n');

describe('la place de la question dit comment la carte se franchit', () => {
  it('sous un geste, par la main ; sous un moment qui ne demande rien, par le texte', () => {
    const main = lue(SEMER, 'Le cours.', QUESTION, FIN);
    expect(main.fautes).toEqual([]);
    expect([main.scene!.parLaMain, main.scene!.moments[0]!.phrase]).toEqual([true, true]);
    // The question is not a line of the course of its moment.
    expect(main.scene!.moments[0]!.cours).toEqual([2]);
    const texte = lue(SEMER, m('ecrit', '# Écris-la.'), QUESTION, FIN);
    expect([texte.scene!.parLaMain, texte.scene!.moments[1]!.geste]).toEqual([
      false,
      { type: 'ecrire' },
    ]);
  });

  it.each([
    ['un geste qui ne laisse rien', [m('semer', '# Sème.', '@scene Touche.'), QUESTION, FIN], 'moment semer : son geste ne laisse aucune reponse'],
    ['un geste sur la scene que le serveur ne verrait pas', [m('glisse', '# Glisse.', '@scene Glisse.'), SEMER, QUESTION, FIN], 'moment glisse : un geste sur la scene sans @laisse'],
    ['une fiche au dernier moment', [SEMER, QUESTION, m('fin', '# À toi.', '@champ A | Oui | Non')], 'son dernier moment ne laisse rien, sauf un geste sur la scene'],
    ['@laisse sans nom', [m('semer', '# Sème.', '@scene Touche.', '@laisse'), QUESTION, FIN], 'laisse : aucun nom'],
    ['@laisse d un nom que rien ne garde', [m('semer', '# Sème.', '@scene Touche.', '@laisse lieu'), QUESTION, FIN], 'laisse : lieu, absent de @gardes ou sans bornes'],
    ['@laisse sans geste de la main', [m('semer', '# Sème.', '@laisse graines'), QUESTION, FIN], 'laisse sans geste sur la scene'],
    ['la phrase courte d avant', [m('f', '# Quoi ?', '@champ A | Oui | Non', '@phrase Pourquoi ?'), QUESTION, FIN], 'ligne inconnue : @phrase'],
    ['un delai sur une reponse qui se lit', [m('f', '# Quoi ?', '@enchaine 400', '@touche A | **Bien.**', '@touche B'), QUESTION, FIN], 'le temps de la lire ne se regle pas'],
    ['un delai sans fin', [m('f', '# Quoi ?', '@enchaine 9000', '@touche A', '@touche B'), QUESTION, FIN], 'enchaine : des millisecondes'],
  ] as [string, string[], string][])('refuse %s', (_, blocs, dit) => {
    expect(fautes(...blocs)).toContain(dit);
  }); // prettier-ignore

  it('le dernier geste peut etre celui de la main, et il est demande comme les autres', () => {
    const { scene, fautes: f } = lue(
      SEMER,
      QUESTION,
      m('fin', '# À toi.', '@scene Touche.', '@laisse cartes'),
    );
    expect(f).toEqual([]);
    expect(resteADonner(scene!.moments, { graines: 1 })).toEqual(['fin']);
    expect(resteADonner(scene!.moments, { graines: 1, cartes: [2] })).toEqual([]);
  });

  it('une carte franchie par le texte garde ses gestes libres', () => {
    expect(
      fautes(m('glisse', '# Glisse.', '@scene Glisse.'), m('ecrit', '# Écris-la.'), QUESTION, FIN),
    ).toBe('');
  });

  it('un geste de la main attend ce qu il laisse ; un titre peut citer une reponse', () => {
    const { scene } = lue(
      m('f', '# Quoi ?', '@enchaine 400', '@touche La pluie', '@touche Le vent'),
      m('semer', '# {f} : combien de graines ?', '@scene Touche.', '@laisse graines cartes'),
      QUESTION,
      FIN,
    );
    const [f, semer] = scene!.moments;
    expect(f!.delai).toBe(400);
    expect(estFait(semer!, {}, false)).toBe(false);
    expect(estFait(semer!, { graines: 0 }, false)).toBe(false);
    expect(estFait(semer!, { graines: 0, cartes: [1] }, false)).toBe(true);
    expect(lire([{ si: null, texte: semer!.titre }], {}, { f: 'La pluie' })).toBe(
      'La pluie : combien de graines ?',
    );
  });
});

describe('ce qui manque a la carte', () => {
  const { scene } = lue(
    m('debut', '# Le jardin'),
    SEMER,
    m('nombre', '# Combien ?', '@nombre min=0 max=9 depart=3 jours | Nom', '@vrai 7 | Sept.'),
    m('juge', '# Lequel ?', '@option A | Non.', '@juste B | Oui.'),
    m(
      'range',
      '# Où ?',
      '@case Ici',
      '@case Là',
      '@item 1 La pelle | Oui.',
      '@item 2 Le seau | Oui.',
    ),
    m('fiche', '# Ta récolte', '@champ Plan | Oui | Non', '@champ Qui | Moi | Lui'),
    QUESTION,
    FIN,
  );
  const tout = { graines: 0, nombre: 3, juge: 1, range: [0, 1], fiche: [0, 1] };
  it('se dit moment par moment', () => {
    expect(resteADonner(scene!.moments, {})).toEqual(['semer', 'nombre', 'juge', 'range', 'fiche']);
    expect(resteADonner(scene!.moments, tout)).toEqual([]);
  });
  it.each([
    ['un choix faux', { juge: 0 }, 'juge'],
    ['un rangement a moitie', { range: [0] }, 'range'],
    ['une fiche a moitie', { fiche: [0, null] }, 'fiche'],
    ['rien de la main', { graines: undefined }, 'semer'],
  ])('%s manque encore', (_, faux, id) => {
    expect(resteADonner(scene!.moments, { ...tout, ...faux })).toEqual([id]);
  });
});

describe('une reponse qui choisit ce qu une autre offre', () => {
  it('se relit dans l ordre de la carte, meme arrivee apres elle', () => {
    const { scene } = lue(
      m('raison', '# Pourquoi ?', '@touche A', '@touche B', '@touche C'),
      m(
        'regle',
        '# Et alors ?',
        '@option Rien | Non.',
        '@option [raison 3] Encore | Non.',
        '@juste Semer | Oui.',
      ),
      QUESTION,
      FIN,
    );
    // The network gave the second one back first: its right answer is the third one only because of the first.
    const r = trierReponses(scene!.moments, { regle: 2, raison: 2 }, {});
    expect(r).toEqual({ raison: 2, regle: 2 });
    expect(resteADonner(scene!.moments, r)).toEqual([]);
  });
});

describe('un coupable corrige plus loin change la fiche', () => {
  const { scene } = lireScene(
    lireCarte(
      carteDEssai(
        [
          '::: scene acteur=essai\nUn jardin.\n@gardes {"accuse": [0, 5]}\n@donnees {"fiches": {"accuser": {"fiche": "trade", "sujet": "perdant", "champs": ["accuse"]}, "perte": {"fiche": "trade", "sujet": "perdant", "champs": ["plan"]}}}\n:::',
          m('accuser', '# Qui ?', '@scene Touche.', '@laisse accuse'),
          m('perte', '# Ta perte', '@champ Mon plan | Oui | Non'),
          QUESTION,
          FIN,
        ].join('\n\n'),
      ),
    ),
  );
  it('il part avec le moment ou il a change, dans la meme fiche, et se relit', () => {
    const [ligne, ...reste] = gestesDeScene(scene!, 'perte', { perte: [1], accuse: 4 })!;
    expect(reste).toEqual([]);
    expect(ligne).toMatchObject({
      exercice: 'fiche',
      fiche: 'trade',
      sujet: 'perdant',
      moment: 'perte',
    });
    expect(reponsesDuMoment(scene!, ligne as never)).toEqual({ perte: [1], accuse: 4 });
  });
});

describe('chaque acteur refuse ses donnees fausses au chargement, par son nom', () => {
  it.each(ACTEURS)('%s', (acteur) => {
    const vide = `::: scene acteur=${acteur}\nUn jardin.\n@donnees {"etats": {}}\n:::`;
    const { scene, fautes: f } = lireScene(
      lireCarte([vide, SEMER.replace('@laisse graines', ''), QUESTION, FIN].join('\n\n')),
    );
    expect(scene).toBeNull();
    // Its own data, and not only a state that is missing.
    if (acteur !== 'lumieres') expect(f.filter((x) => x.startsWith(`${acteur} : `) && !x.includes('etat')).length).toBeGreaterThan(0); // prettier-ignore
    expect(f.some((x) => x.startsWith(`${acteur} : etat absent`))).toBe(true);
  });
});

describe('ce que prouve la carte franchie par la main', () => {
  const M = 'independance-education';
  const lecon = (texte: string) =>
    ({
      module: M,
      carte: 'jardin',
      objectif: `${M}.decider-seul`,
      notions: [],
      noeuds: lireCarte(carteDEssai(texte)),
    }) as unknown as Lecon;
  const main = lecon([TETE, SEMER, QUESTION, FIN].join('\n\n'));
  const texte = lecon([TETE, SEMER, m('ecrit', '# Écris-la.'), QUESTION, FIN].join('\n\n'));
  const NOTION = `${M}.demarche-pas-idee`;
  const verdict = (l: Lecon, ...ecrits: string[]) => {
    const objectifs = objectifsDuControle(M, [l]).map((o) => ({ ...o, notions: [NOTION] }));
    const ligne = { itemId: 't', notionId: NOTION, seriesId: 's', reussie: true, binaire: false, contexteNeuf: false, ordre: 1, le: new Date(), certitude: 'sur', choix: null };
    return verdictsDuControle({
      objectifs,
      questionsDuTest: [{ id: 't', notionId: NOTION, options: ['a', 'b', 'c'], image: undefined }] as never,
      lignes: [ligne] as never,
      ecrits: new Set(ecrits),
    })[0]!.etat;
  }; // prettier-ignore

  it('sa fiche gardee, ou le texte s il en a laisse un ; une carte au texte veut son texte', () => {
    const [CARTE, TEXTE] = [`${M}.carte.jardin`, `${M}.ta-regle|carte`];
    expect([verdict(main), verdict(main, CARTE), verdict(main, TEXTE)]).toEqual([
      'pas-encore',
      'acquis',
      'acquis',
    ]);
    expect([verdict(texte, CARTE), verdict(texte, TEXTE)]).toEqual(['pas-encore', 'acquis']);
  });

  it('la phrase qu il peut ajouter ne compte pas dans la duree annoncee', () => {
    expect([
      mesureDuCours(M, [main]).questionsLibres,
      mesureDuCours(M, [texte]).questionsLibres,
    ]).toEqual([0, 1]);
  });
});

describe('une carte commencee sur un autre appareil', () => {
  const { scene, fautes: f } = lue(
    m('debut', '# Le jardin'),
    m('estime', '# Combien ?', '@nombre min=0 max=9 depart=3 jours | Nom'),
    m('lu', '# Sept, en vrai.'),
    m('juge', '# Lequel ?', '@option A | Non.', '@juste B | Oui.'),
    m('vrai', '# Et là ?', '@nombre min=0 max=9 depart=3 jours | Nom', '@vrai 7 | Sept.'),
    m('fiche', '# Ta récolte', '@champ Plan | Oui | Non', '@champ Qui | Moi | Lui'),
    m('reste', '# Et puis ?', '@champ {fiche.2} Qui | Moi | Lui', '@champ Quand | Tôt | Tard'),
    QUESTION,
    FIN,
  );
  const { moments, gardes } = scene!;
  const deux = { estime: 5, juge: 1 };
  const quatre = { ...deux, vrai: 2, fiche: [0, 1] };
  it('se lit sans faute', () => expect(f).toEqual([]));

  it.each([
    ['rien de garde', {}, 'debut', {}],
    ['un moment qui se lit n est jamais saute', { estime: 5 }, 'lu', {}],
    ['une reponse fausse ramene a elle', { estime: 5, juge: 0 }, 'juge', { juge: 0 }],
    ['le premier geste pas encore fait', deux, 'vrai', { juge: 1 }],
    ['un nombre deja compare le reste', { ...deux, vrai: 2 }, 'fiche', { [VU('vrai')]: 1 }],
    ['une fiche s ouvre avec ce qu il a deja dit', quatre, 'reste', { reste: [1, null] }],
    ['une fiche a moitie', { ...quatre, reste: [1, null] }, 'reste', { reste: [1, null] }],
    ['tout est donne', { ...quatre, reste: [1, 0] }, 'fin', {}],
    ['reecrite depuis, elle ne garde que sa fiche', { fiche: [0, 1] }, 'debut', { fiche: [0, 1] }],
    ['une valeur que la carte n offre plus', { ...deux, vrai: 99 }, 'vrai', { vrai: undefined }],
  ] as const)('%s', (_, gestes, id, tient) => {
    const e = ouvrirAilleurs(moments, gestes, false, gardes);
    expect(moments[e.n]!.id).toBe(id);
    for (const [k, v] of Object.entries(tient)) expect(e.reponses[k]).toEqual(v);
    // Kept by the tab at his next gesture, then reloaded: the same place, the same answers.
    expect(relireEtat(moments, ecrireEtat(moments, e), false, gardes)).toEqual(e);
  });

  it('deja faite : sa premiere image, ses reponses dessus', () => {
    expect(ouvrirAilleurs(moments, quatre, true, gardes)).toEqual({ n: 0, reponses: quatre });
  });

  it('ce qu une autre carte a deja demande remplit la fiche ou il arrive', () => {
    const { scene: s } = lue(
      SEMER,
      m(
        'fiche',
        '# Ta récolte',
        '@champ {autre/plan.1} Plan | Oui | Non',
        '@champ Qui | Moi | Lui',
      ),
      QUESTION,
      FIN,
    );
    const e = ouvrirAilleurs(s!.moments, { graines: 4 }, false, s!.gardes, { 'autre/plan': [1] });
    expect([e.n, e.reponses['fiche']]).toEqual([1, [1, null]]);
  });

  it('franchie par le texte : jamais plus loin que ce qu il doit ecrire', () => {
    const { scene: s } = lue(SEMER, m('ecrit', '# Écris-la.'), QUESTION, m('apres', '# Lis.'), FIN);
    const e = ouvrirAilleurs(s!.moments, { graines: 4 }, false, s!.gardes);
    expect(s!.moments[e.n]!.id).toBe('ecrit');
  });
});
