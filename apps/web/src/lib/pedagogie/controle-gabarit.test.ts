import { createHash } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));

import {
  defautsDuContenu,
  objectifsDuControle,
  verdictsDuControle,
  type QuestionDuTest,
} from './controle';
import { COPY } from './copy';
import type { Lecon } from './lecon/schema';
import { OBJECTIFS } from './objectifs';
import type { ModuleId } from './parcours';
import type { LigneRevision } from './revisions';

/**
 * The template of modules 2 to 5: rules R1 and R2 of the check, and the content check on data faithful to the
 * course (each card and its objective, each test question with its id, its notion and its number of options, read on the
 * course branches). The course is not in this repository: its texts are left out, and each card carries one
 * free question (each real card has one outside « avant »). Q1, Q2 and Q4 are the questions the proposal asks for module
 * 5, not written in its bank yet.
 */
const M1 = 'independance-education' as const;
const M2 = 'parametres-tradingview' as const;
const M3 = 'prop-firms' as const;
const M4 = 'comprehension-de-marche' as const;
const M5 = 'analyse-technique-et-gestion' as const;

type Donnees = {
  readonly cartes: readonly (readonly [string, string])[];
  readonly test: readonly (readonly [string, string, number])[];
};

const DONNEES: Readonly<Record<string, Donnees>> = {
  [M1]: {
    cartes: [
      ['fxmily-passee-a-la-grille', 'juger-un-discours'],
      ['l-independance', 'rediger-sa-reunion-du-matin'],
      ['la-regularite-bat-l-intensite', 'juger-sur-le-plan'],
      ['le-copy-trading-les-signaux', 'juger-sur-le-plan'],
      ['le-revenu-passif-existe', 'juger-sur-le-plan'],
      ['le-trading-n-est-pas-passif', 'distinguer-trading-et-placement'],
      ['objectif-chiffre-et-besoin', 'rediger-sa-reunion-du-matin'],
      ['ou-tu-en-es-reellement', 'repondre-aux-cinq-questions'],
      ['pour-l-argent-tu-vas-perdre', 'juger-sur-le-plan'],
    ],
    test: [
      ['ie-test-plan-tenu-stop-touche', 'respect-du-plan', 4],
      ['ie-test-cinq-questions-deux-secondes', 'cinq-questions', 3],
      ['ie-test-gagnant-sans-plan-decrit', 'respect-du-plan', 3],
      ['ie-test-question-du-matin', 'reunion-du-matin', 3],
      ['ie-test-signal-copie-classe', 'investissement-confie-au-temps', 3],
      ['ie-test-discours-parrainage', 'rien-a-vendre', 3],
      ['ie-test-argent-sur-les-marches', 'investissement-confie-au-temps', 3],
      ['ie-test-ennui-stop-eloigne', 'respect-du-plan', 3],
      ['ie-test-trade-ouvert', 'reunion-du-matin', 3],
      ['ie-test-copie-qui-s-arrete', 'dependance-a-celui-copie', 3],
      ['ie-test-gains-sans-les-cinq-reponses', 'cinq-questions', 3],
      ['ie-test-perte-sans-plan-ecrit', 'respect-du-plan', 3],
    ],
  },
  [M2]: {
    cartes: [
      ['le-bon-fuseau-horaire', 'verifier-ses-reglages'],
      ['le-no-gaps-candle', 'verifier-ses-reglages'],
      ['le-placement-de-la-zone', 'preparer-ses-outils-de-dessin'],
      ['le-retracement-de-fibonacci', 'preparer-ses-outils-de-dessin'],
      ['le-rsi-surachat-survente', 'verifier-ses-reglages'],
      ['position-longue-et-short', 'preparer-ses-outils-de-dessin'],
      ['rayon-horizontal-et-favoris', 'preparer-ses-outils-de-dessin'],
      ['ta-watchlist-et-tes-paires', 'composer-sa-liste-de-surveillance'],
      ['tes-unites-de-temps', 'verifier-ses-reglages'],
      ['une-alerte-sur-ta-zone', 'poser-une-alerte'],
    ],
    test: [
      ['pt-test-ranger-en-sections', 'sections-watchlist', 3],
      ['pt-test-trois-parts-de-la-liste', 'actifs-trades', 3],
      ['pt-test-reglage-no-gaps-candle', 'reglages-no-gaps-candle', 3],
      ['pt-test-reglage-du-rsi', 'reglages-rsi', 3],
      ['pt-test-ordre-des-gestes-alerte', 'alerte-de-croisement', 3],
      ['pt-test-quand-l-alerte-sonne', 'alertes-tradingview', 3],
      ['pt-test-outils-en-favoris', 'liste-favoris-dessin', 3],
      ['pt-test-zone-ou-ligne', 'zones-pas-niveaux', 3],
      ['pt-test-deux-poussees-mesurees', 'taille-des-poussees', 3],
      ['pt-test-lecture-dessinee', 'dessins-explicatifs', 3],
    ],
  },
  [M3]: {
    cartes: [
      ['ce-que-tu-paies', 'classer-simule-et-reel'],
      ['ce-qui-ferme-un-compte', 'classer-une-pratique'],
      ['funding-pips-conduite-retrait', 'classer-une-pratique'],
      ['funding-pips-modeles-limites', 'calculer-la-marge-journaliere'],
      ['l-argent-qui-sort', 'calculer-ce-qui-te-revient'],
      ['la-base-du-lendemain', 'calculer-la-marge-journaliere'],
      ['la-perte-du-jour', 'calculer-la-marge-journaliere'],
      ['le-plancher-qui-suit', 'calculer-le-plancher-de-perte'],
      ['les-deux-cote-a-cote', 'calculer-la-marge-journaliere'],
      ['les-etapes-du-challenge', 'classer-les-etapes-du-challenge'],
      ['les-regles-du-calendrier', 'appliquer-la-regle-d-inactivite'],
      ['the5ers-conduite-retraits', 'calculer-ce-qui-te-revient'],
      ['the5ers-programmes-limites', 'calculer-le-plancher-de-perte'],
    ],
    test: [
      ['pf-test-gain-sur-la-demo', 'simule-et-reel', 3],
      ['pf-test-avoir-ou-argent', 'simule-et-reel', 3],
      ['pf-test-regles-en-haut', 'types-challenges', 3],
      ['pf-test-marche-apres-reussite', 'types-challenges', 3],
      ['pf-test-gain-clos-perte-ouverte', 'limite-du-jour', 3],
      ['pf-test-base-sur-le-solde', 'base-du-lendemain', 3],
      ['pf-test-plancher-qui-se-fige', 'plancher-fixe-ou-suiveur', 3],
      ['pf-test-quel-plus-haut', 'plancher-fixe-ou-suiveur', 3],
      ['pf-test-jour-profitable-pile', 'compteurs-du-calendrier', 3],
      ['pf-test-un-ami-sur-ton-compte', 'pratiques-et-sanctions', 3],
      ['pf-test-pratique-absente', 'pratiques-et-sanctions', 3],
      ['pf-test-versement-plafonne', 'chemin-d-une-recompense', 3],
    ],
  },
  [M4]: {
    cartes: [
      ['acheteurs-moins-vendeurs-plus', 'justifier-un-retournement'],
      ['apres-un-retournement', 'situer-le-contexte'],
      ['deux-camps-une-respiration', 'lire-la-cloture'],
      ['jamais-en-ligne-droite', 'situer-le-contexte'],
      ['jusqu-au-point-de-non-retour', 'justifier-un-retournement'],
      ['la-bougie-qui-engage', 'justifier-un-retournement'],
      ['la-correction-qui-englobe', 'mesurer-une-correction'],
      ['le-pilote-d-un-seul-circuit', 'situer-le-contexte'],
      ['le-retournement-deja-connu', 'justifier-un-retournement'],
      ['le-train-entre-en-gare', 'lire-la-cloture'],
      ['les-pommes-a-trois-euros', 'situer-le-contexte'],
      ['les-vendeurs-s-essoufflent', 'justifier-un-retournement'],
      ['poussee-directe-correction', 'classer-les-poussees'],
      ['poussees-de-meme-taille', 'mesurer-une-correction'],
      ['ta-definition-se-corrige', 'classer-les-poussees'],
      ['ta-lecture-en-six-gestes', 'justifier-un-retournement'],
      ['trois-bougies-pleines', 'classer-les-poussees'],
      ['un-double-bottom-sans-nom', 'lire-la-cloture'],
      ['un-mouvement-en-quatre', 'lire-la-cloture'],
    ],
    test: [
      ['cm-test-poussee-droite-en-daily', 'multi-time-frame', 3],
      ['cm-test-la-meche-du-sommet', 'cloture-des-bougies', 3],
      ['cm-test-une-verte-apres-l-amas', 'accumulation-trois-bougies', 3],
      ['cm-test-deux-corrections-de-30-pips', 'ecart-debut-poussee-fin-correction', 3],
      ['cm-test-nommer-la-tete', 'trois-etats-du-marche', 3],
      ['cm-test-incertitude-en-pleine-hausse', 'definition-bougie-incertitude', 3],
      ['cm-test-ce-qui-confirme-au-plus-bas', 'bougie-d-engagement', 3],
      ['cm-test-une-correction-d-un-trait', 'correction-structuree', 3],
      ['cm-test-ecarts-et-poussees', 'ecart-debut-poussee-fin-correction', 3],
      ['cm-test-aucun-retournement-a-lire', 'comprendre-mouvement-globalite', 3],
    ],
  },
  [M5]: {
    cartes: [
      ['acheter-bas-vendre-haut', 'justifier-son-biais'],
      ['cas-eurusd-deux-zones', 'placer-ses-zones'],
      ['cas-eurusd-entree-et-stop', 'calculer-le-rr'],
      ['cas-eurusd-sortir-en-lisant', 'classer-les-gestes-de-gestion'],
      ['cas-gbpusd-il-se-corrige', 'corriger-sa-lecture'],
      ['cas-gbpusd-lire-le-daily', 'justifier-son-biais'],
      ['cas-gbpusd-trader-correction', 'construire-scenario-et-invalidation'],
      ['du-daily-au-h4', 'justifier-son-biais'],
      ['la-bougie-d-engagement', 'construire-scenario-et-invalidation'],
      ['la-golden-zone-une-indication', 'placer-ses-zones'],
      ['la-strategie-vient-apres', 'construire-scenario-et-invalidation'],
      ['la-zone-attend-un-rejet', 'construire-scenario-et-invalidation'],
      ['le-noyau-c-est-la-lecture', 'construire-scenario-et-invalidation'],
      ['les-gaps-du-week-end', 'classer-les-gestes-de-gestion'],
      ['regarder-puis-pratiquer', 'corriger-sa-lecture'],
      ['ta-sortie-suit-tes-zones', 'classer-les-gestes-de-gestion'],
      ['ta-zone-sur-les-clotures', 'placer-ses-zones'],
      ['ton-circuit-avant-ta-voiture', 'construire-scenario-et-invalidation'],
      ['ton-compte-rendu', 'corriger-sa-lecture'],
      ['ton-rr-depend-de-ton-stop', 'calculer-le-rr'],
      ['ton-stop-selon-ton-heure', 'calculer-le-rr'],
      ['tout-noter-puis-trier', 'placer-ses-zones'],
    ],
    test: [
      ['atg-test-rr-jusqu-a-la-sortie', 'zones-d-attention', 3],
      ['atg-test-partielle-sur-un-retournement', 'placement-du-tp', 3],
      ['atg-test-stop-et-session-asiatique', 'placement-du-sl', 3],
      ['atg-test-fondamental-se-degrade', 'clotures-partielles', 3],
      ['atg-test-niveaux-contre-ta-vente', 'zones-contre-scenario', 3],
      ['atg-test-rr-poussee-reportee', 'comparaison-taille-poussees', 3],
      ['atg-test-avant-le-week-end', 'tenir-le-week-end', 3],
      ['atg-test-la-lecture-se-retourne', 'cloture-definitive', 3],
      ['atg-test-taille-atteinte', 'continuation-baissiere', 3],
    ],
  },
};

/**
 * Q1, Q2 and Q4 of the proposal (OBJECTIFS-2-5-v2 §3), the minimum the code asks of module 5 ; Q2 on
 * analyse-multi-time-frame, as the course bank (atg-test-daily-puis-h4).
 */
const PROPOSEES_M5: readonly (readonly [string, string, number])[] = [
  ['q1-biais-propose', 'biais-directeur', 3],
  ['q2-zones-propose', 'analyse-multi-time-frame', 3],
  ['q4-correction-propose', 'se-faire-corriger', 3],
];

/**
 * Which objective each test question counts for, written apart from objectifs.ts: modules 2 to 5 from the table of the
 * notions to add (OBJECTIFS-2-5-v2 §3), module 1 as served. A notion moved to another objective of its module turns the
 * test below red, even when each question still counts once.
 */
const PORTEURS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  [M1]: {
    'repondre-aux-cinq-questions': [
      'ie-test-cinq-questions-deux-secondes',
      'ie-test-gains-sans-les-cinq-reponses',
    ],
    'juger-sur-le-plan': [
      'ie-test-plan-tenu-stop-touche',
      'ie-test-gagnant-sans-plan-decrit',
      'ie-test-ennui-stop-eloigne',
      'ie-test-perte-sans-plan-ecrit',
    ],
    'rediger-sa-reunion-du-matin': ['ie-test-question-du-matin', 'ie-test-trade-ouvert'],
    'distinguer-trading-et-placement': [
      'ie-test-signal-copie-classe',
      'ie-test-argent-sur-les-marches',
    ],
    'juger-un-discours': ['ie-test-discours-parrainage', 'ie-test-copie-qui-s-arrete'],
  },
  [M2]: {
    'verifier-ses-reglages': ['pt-test-reglage-no-gaps-candle', 'pt-test-reglage-du-rsi'],
    'composer-sa-liste-de-surveillance': [
      'pt-test-ranger-en-sections',
      'pt-test-trois-parts-de-la-liste',
    ],
    'poser-une-alerte': ['pt-test-ordre-des-gestes-alerte', 'pt-test-quand-l-alerte-sonne'],
    'preparer-ses-outils-de-dessin': [
      'pt-test-outils-en-favoris',
      'pt-test-zone-ou-ligne',
      'pt-test-deux-poussees-mesurees',
      'pt-test-lecture-dessinee',
    ],
  },
  [M3]: {
    'calculer-la-marge-journaliere': [
      'pf-test-gain-clos-perte-ouverte',
      'pf-test-base-sur-le-solde',
    ],
    'appliquer-la-regle-d-inactivite': ['pf-test-jour-profitable-pile'],
    'classer-les-etapes-du-challenge': ['pf-test-regles-en-haut', 'pf-test-marche-apres-reussite'],
    'classer-simule-et-reel': ['pf-test-gain-sur-la-demo', 'pf-test-avoir-ou-argent'],
    'classer-une-pratique': ['pf-test-un-ami-sur-ton-compte', 'pf-test-pratique-absente'],
    'calculer-ce-qui-te-revient': ['pf-test-versement-plafonne'],
    'calculer-le-plancher-de-perte': ['pf-test-plancher-qui-se-fige', 'pf-test-quel-plus-haut'],
  },
  [M4]: {
    'situer-le-contexte': ['cm-test-nommer-la-tete', 'cm-test-poussee-droite-en-daily'],
    'lire-la-cloture': ['cm-test-incertitude-en-pleine-hausse', 'cm-test-la-meche-du-sommet'],
    'classer-les-poussees': ['cm-test-une-verte-apres-l-amas', 'cm-test-une-correction-d-un-trait'],
    'mesurer-une-correction': ['cm-test-deux-corrections-de-30-pips', 'cm-test-ecarts-et-poussees'],
    'justifier-un-retournement': [
      'cm-test-ce-qui-confirme-au-plus-bas',
      'cm-test-aucun-retournement-a-lire',
    ],
  },
  [M5]: {
    'justifier-son-biais': ['q1-biais-propose'],
    'placer-ses-zones': ['q2-zones-propose'],
    'construire-scenario-et-invalidation': ['atg-test-niveaux-contre-ta-vente'],
    'calculer-le-rr': [
      'atg-test-rr-jusqu-a-la-sortie',
      'atg-test-rr-poussee-reportee',
      'atg-test-stop-et-session-asiatique',
    ],
    'classer-les-gestes-de-gestion': [
      'atg-test-fondamental-se-degrade',
      'atg-test-partielle-sur-un-retournement',
      'atg-test-avant-le-week-end',
      'atg-test-taille-atteinte',
      'atg-test-la-lecture-se-retourne',
    ],
    'corriger-sa-lecture': ['q4-correction-propose'],
  },
};

const bloc = (type: string, texte: string, attributs: Record<string, string>) => ({
  nature: 'bloc',
  bloc: { type, attributs, texte },
});
const carte = (module: ModuleId, nom: string, objectif: string): Lecon =>
  ({
    module,
    carte: nom,
    videoId: null,
    premiereDuModule: false,
    objectif: `${module}.${objectif}`,
    notions: [],
    noeuds: [bloc('question-libre', 'Ta reponse.', { id: `${nom}-ecrit` })],
  }) as unknown as Lecon;
const cartesDe = (m: ModuleId) => DONNEES[m]!.cartes.map(([nom, o]) => carte(m, nom, o));
const questions = (
  m: ModuleId,
  lignes: readonly (readonly [string, string, number])[],
): QuestionDuTest[] =>
  lignes.map(([id, notion, n]) => ({
    id,
    notionId: `${m}.${notion}`,
    options: Array.from({ length: n }, (_, i) => `option ${i}`),
  }));
const testDe = (m: ModuleId) => questions(m, DONNEES[m]!.test);
const TEST_M5 = [...testDe(M5), ...questions(M5, PROPOSEES_M5)];

/** One finished series of the test, every question right without « Je devine ». */
const serieJuste = (qs: readonly QuestionDuTest[]): LigneRevision[] =>
  qs.map((q, i) => ({
    itemId: q.id,
    notionId: q.notionId,
    seriesId: 's1',
    reussie: true,
    binaire: false,
    contexteNeuf: false,
    le: new Date(Date.UTC(2026, 0, 10)),
    ordre: i,
    certitude: 'certain',
    choix: null,
  }));
const etats = (m: ModuleId, qs: readonly QuestionDuTest[], ecritsEnvoyes: boolean) => {
  const objectifs = objectifsDuControle(m, cartesDe(m));
  const ecrits = new Set(ecritsEnvoyes ? objectifs.flatMap((o) => o.questionsEcrites) : []);
  return Object.fromEntries(
    verdictsDuControle({ objectifs, questionsDuTest: qs, lignes: serieJuste(qs), ecrits }).map(
      (v) => [v.id.slice(m.length + 1), v.etat],
    ),
  );
};
const ids = (m: ModuleId, slugs: readonly string[]) => slugs.map((s) => `${m}.${s}`);

describe('le gabarit des modules, sur des donnees fideles au cours', () => {
  it('module 1 : vert sur ses donnees fideles, la regle R1 comprise', () => {
    expect(defautsDuContenu(M1, cartesDe(M1), testDe(M1))).toEqual([]);
  });

  it('module 2 : vert sur ses donnees fideles, ses dix questions comptent', () => {
    expect(defautsDuContenu(M2, cartesDe(M2), testDe(M2))).toEqual([]);
  });

  it('module 3 : ses sept objectifs, dont les quatre neufs, servis et verts sur ses donnees fideles', () => {
    const servis = objectifsDuControle(M3, cartesDe(M3)).map((o) => o.id);
    expect([...servis].sort()).toEqual(
      OBJECTIFS.filter((o) => o.module === M3)
        .map((o) => o.id)
        .sort(),
    );
    expect(servis).toEqual(
      expect.arrayContaining(
        ids(M3, [
          'classer-simule-et-reel',
          'classer-une-pratique',
          'calculer-ce-qui-te-revient',
          'calculer-le-plancher-de-perte',
        ]),
      ),
    );
    expect(servis).toHaveLength(7);
    expect(defautsDuContenu(M3, cartesDe(M3), testDe(M3))).toEqual([]);
  });

  it('module 4 : vert sur ses donnees fideles', () => {
    expect(defautsDuContenu(M4, cartesDe(M4), testDe(M4))).toEqual([]);
  });

  it('module 5 : vert avec les trois questions proposees Q1, Q2 et Q4', () => {
    expect(defautsDuContenu(M5, cartesDe(M5), TEST_M5)).toEqual([]);
  });

  it('module 5 sans les questions proposees : rouge sur ses trois objectifs sans question, et seulement eux', () => {
    expect(defautsDuContenu(M5, cartesDe(M5), testDe(M5))).toEqual(
      ids(M5, ['justifier-son-biais', 'placer-ses-zones', 'corriger-sa-lecture']).map(
        (objectif) => ({ defaut: 'objectif-sans-question-du-test', objectif }),
      ),
    );
  });

  it('chaque question du test compte pour l objectif que le tableau des porteurs lui donne, et lui seul', () => {
    const comptees: number[] = [];
    for (const m of [M1, M2, M3, M4, M5]) {
      const objectifs = objectifsDuControle(m, cartesDe(m));
      const test = m === M5 ? TEST_M5 : testDe(m);
      const attendu = new Map<string, string>();
      for (const [o, qs] of Object.entries(PORTEURS[m]!))
        for (const q of qs) attendu.set(q, `${m}.${o}`);
      // A question written under two objectives of the table would keep the last one: the table guards itself.
      expect(Object.values(PORTEURS[m]!).flat()).toHaveLength(test.length);
      expect([m, [...attendu.keys()].sort()]).toEqual([m, test.map((q) => q.id).sort()]);
      for (const q of test) {
        const porteurs = objectifs.filter((o) => o.notions.includes(q.notionId)).map((o) => o.id);
        expect([q.id, porteurs]).toEqual([q.id, [attendu.get(q.id)]]);
      }
      comptees.push(test.length);
    }
    expect(comptees).toEqual([12, 10, 12, 10, 12]);
  });
});

describe('regle R1 : une question du test hors de tout objectif du module', () => {
  it('une question du test dont la notion n est celle d aucun objectif du module rend le controle rouge', () => {
    const test = [
      ...testDe(M2),
      ...questions(M2, [['pt-hors', 'notion-fictive', 3]]),
      { id: 'pt-ailleurs', notionId: `${M4}.multi-time-frame`, options: ['a', 'b', 'c'] },
    ];
    expect(defautsDuContenu(M2, cartesDe(M2), test)).toEqual([
      {
        defaut: 'question-du-test-hors-objectif',
        question: 'pt-hors',
        notion: `${M2}.notion-fictive`,
      },
      {
        defaut: 'question-du-test-hors-objectif',
        question: 'pt-ailleurs',
        notion: `${M4}.multi-time-frame`,
      },
    ]);
  });

  it('une question a deux choix hors objectif ne rougit pas : elle ne compte jamais', () => {
    const test = [...testDe(M2), ...questions(M2, [['pt-deux', 'notion-fictive', 2]])];
    expect(defautsDuContenu(M2, cartesDe(M2), test)).toEqual([]);
  });

  it('objectif sans texte : un objectif porte qui n en a pas rend le controle rouge', () => {
    const cartes = [carte(M1, 'c-profil', 'situer-son-profil')];
    const test = questions(M1, [['ie-profil', 'cinq-profils', 3]]);
    expect(defautsDuContenu(M1, cartes, test)).toEqual([
      { defaut: 'objectif-sans-texte', objectif: `${M1}.situer-son-profil` },
    ]);
  });
});

describe('regle R2 : un verbe de compte rendu demande ses ecrits', () => {
  it('un verbe de compte rendu : test juste sans ecrit envoye, pas encore ; ecrits envoyes, acquis', () => {
    expect(etats(M5, TEST_M5, true)['construire-scenario-et-invalidation']).toBe('acquis');
    expect(etats(M5, TEST_M5, false)['construire-scenario-et-invalidation']).toBe('pas-encore');
    expect(etats(M4, testDe(M4), false)['justifier-un-retournement']).toBe('pas-encore');
    expect(etats(M4, testDe(M4), true)['justifier-un-retournement']).toBe('acquis');
    // A verb of the test asks no writing.
    expect(etats(M5, TEST_M5, false)['calculer-le-rr']).toBe('acquis');
  });

  it('chaque objectif dont le verbe n est pas un test demande ses ecrits', () => {
    // Written apart from objectifs.ts and controle.ts: the verbs of a free question or of a replay report.
    const ECRIT: readonly string[] = [
      'comparer',
      'construire',
      'corriger',
      'decrire',
      'estimer',
      'justifier',
      'placer',
      'rediger',
      'tracer',
    ];
    for (const m of [M1, M2, M3, M4, M5])
      for (const o of objectifsDuControle(m, cartesDe(m))) {
        const verbe = OBJECTIFS.find((x) => x.id === o.id)!.verbe;
        expect([o.id, o.ecrit]).toEqual([o.id, ECRIT.includes(verbe)]);
      }
  });

  it('placer reste pas encore tant que le compte rendu n existe pas, meme test juste et ecrits envoyes', () => {
    const e = etats(M5, TEST_M5, true);
    expect(e['placer-ses-zones']).toBe('pas-encore');
    expect(e['justifier-son-biais']).toBe('acquis');
    expect(
      objectifsDuControle(M5, cartesDe(M5))
        .filter((o) => o.attendLeCompteRendu)
        .map((o) => o.id),
    ).toEqual([`${M5}.placer-ses-zones`]);
  });
});

/**
 * The words the member reads, pinned in this repository: the text of every objective, French spacing included, in the
 * order of objectifs.ts, and the promise of module 3. A text changed without this fingerprint turns it red: the new
 * fingerprint is set in the same change as the approved words.
 */
const EMPREINTE_DES_MOTS = 'd8f4722838c72ad3948e0a2163a200af98f2a4aa20789157a0aa3c470c857b14';
function motsDuMembre(): string {
  return JSON.stringify([
    ...OBJECTIFS.filter((o) => o.texte !== undefined).map((o) => [o.id, o.texte]),
    ['module.prop-firms.promesse', COPY['module.prop-firms.promesse']],
  ]);
}

describe('les mots du membre, epingles dans le depot', () => {
  it('chaque module garde son nombre de textes du membre', () => {
    const nombre = (m: ModuleId) => OBJECTIFS.filter((o) => o.module === m && o.texte).length;
    expect([M1, M2, M3, M4, M5].map(nombre)).toEqual([5, 4, 7, 5, 6]);
  });

  it('un texte du membre ou la promesse du module 3 change sans son empreinte : rouge', () => {
    const empreinte = createHash('sha256').update(motsDuMembre(), 'utf8').digest('hex');
    expect(empreinte, 'un mot du membre a change sans son empreinte').toBe(EMPREINTE_DES_MOTS);
  });
});
