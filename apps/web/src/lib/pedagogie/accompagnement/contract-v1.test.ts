import { describe, expect, it } from 'vitest';

import { formulesInterdites } from '../constants';
import { COPY } from '../copy';
import { cleQuestionLibre, QUESTION_KEY_MAX } from '../question-libre';
import { MS_PAR_JOUR } from '../seuils';

import {
  CLE_DIVULGATION,
  COMPTES_RENDUS_MAX,
  composerEntree,
  EntreeSchema,
  formulesDuPaquet,
  GARDES,
  PaquetSchema,
  QuestionSchema,
  ReponseSchema,
  SujetSchema,
  type FaitsMembre,
  type Paquet,
  type Sujet,
} from './contract-v1';

const J0 = new Date('2026-01-05T09:00:00Z');
const jour = (n: number) => new Date(J0.getTime() + n * MS_PAR_JOUR);
const tentative = (item: string, ordre: number) => ({
  itemId: item,
  reussie: true,
  binaire: false,
  contexteNeuf: true,
  le: J0,
  ordre,
});

/** Fictive facts: invented words, no real member. */
const faits = (): FaitsMembre => ({
  profil: { coachingTone: null, learningStage: null, axesStructured: null },
  entretien: 'completed',
  autoEvaluations: [],
  routine: null,
  corrections: [],
  reponsesLibres: ['reponse fictive'],
  comptesRendus: [{ exAnte: 'avant fictif', exPost: 'apres fictif', resultatR: 2 }],
  tentatives: {
    'comprehension-de-marche.notion-fictive': [
      tentative('a', 0),
      tentative('b', 1),
      tentative('c', 2),
    ],
  },
  refusAdaptation: false,
});
const sujet: Sujet = {
  module: 'comprehension-de-marche',
  carte: 'carte-fictive',
  notionIds: ['comprehension-de-marche.notion-fictive'],
  questionKey: null,
};

const paquet = (): Paquet => ({
  version: 'v1',
  source: 'pedagogie',
  evenement: 'apres-reponse-libre',
  redigePar: 'accompagnement-fxmily',
  questions: [],
  relances: [],
  exemples: [],
  resume: null,
  reponses: [
    {
      questionKey: 'comprehension-de-marche.q-fictive',
      objectifVise: 'Identifier le camp qui gagne la bougie.',
      ecartConstate: 'Ta reponse cite la meche, pas la cloture.',
      prochaineAction: 'Relis la carte et refais un item.',
      exemples: [],
    },
  ],
  notesEliott: [],
});

describe('contrat de l accompagnement', () => {
  it('la cle d une question servie passe le sujet ET la reponse de la 12 (L1b, 1)', () => {
    // The key is derived where the card and the action derive it, never typed here.
    const cle = cleQuestionLibre('comprehension-de-marche', { id: 'q-fictive' })?.questionKey;
    expect(cle).toBe('comprehension-de-marche.q-fictive');
    expect(SujetSchema.safeParse({ ...sujet, questionKey: cle }).success).toBe(true);
    expect(ReponseSchema.safeParse({ ...paquet().reponses[0], questionKey: cle }).success).toBe(
      true,
    );
    // A bare id is no key: neither schema takes it.
    expect(SujetSchema.safeParse({ ...sujet, questionKey: 'q-fictive' }).success).toBe(false);
    expect(
      ReponseSchema.safeParse({ ...paquet().reponses[0], questionKey: 'q-fictive' }).success,
    ).toBe(false);
  });
  it('une cle de question de 97 caracteres est refusee par le sujet ET la reponse (L1b, 1)', () => {
    // Review of block 1, 6: the bound of the key, not only its grammar: 96 passes, 97 not.
    const cle = (n: number) => `comprehension-de-marche.${'q'.repeat(n - 24)}`;
    const reponse = paquet().reponses[0];
    expect(cle(QUESTION_KEY_MAX + 1)).toHaveLength(97);
    const sujetDe = (n: number) => SujetSchema.safeParse({ ...sujet, questionKey: cle(n) });
    const reponseDe = (n: number) => ReponseSchema.safeParse({ ...reponse, questionKey: cle(n) });
    expect(sujetDe(QUESTION_KEY_MAX).success).toBe(true);
    expect(reponseDe(QUESTION_KEY_MAX).success).toBe(true);
    expect(sujetDe(QUESTION_KEY_MAX + 1).success).toBe(false);
    expect(reponseDe(QUESTION_KEY_MAX + 1).success).toBe(false);
  });

  it('la cle de divulgation IA est non vide et nomme une IA', () => {
    expect(COPY[CLE_DIVULGATION].length).toBeGreaterThan(0);
    expect(COPY[CLE_DIVULGATION]).toMatch(/\bIA\b/);
  });
  it('un paquet qui porte un champ etat est refuse', () => {
    const r = PaquetSchema.safeParse({ ...paquet(), etat: 'acquise' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.code).toBe('unrecognized_keys');
  });
  it('une question sans consommateur est refusee', () => {
    expect(QuestionSchema.safeParse({ cle: 'q', texte: 'Question fictive ?' }).success).toBe(false);
  });
  it('composerEntree est deterministe a maintenant fixe', () => {
    const t = jour(3);
    expect(composerEntree('entree-module', sujet, faits(), t)).toEqual(
      composerEntree('entree-module', sujet, faits(), t),
    );
    expect(composerEntree('entree-module', sujet, faits(), t).gardes).toEqual([...GARDES]);
  });
  it('maintenant vient de l appelant, jamais de l horloge', () => {
    const rappel = (t: Date) =>
      composerEntree('entree-module', sujet, faits(), t).adaptation.demontre[0]?.rappelDu;
    expect(rappel(jour(1))).toBe(false);
    expect(rappel(jour(3))).toBe(true);
  });
  it("jumeaux par l'issue : meme entree", () => {
    const t = jour(3);
    const autre = {
      ...faits(),
      comptesRendus: [{ exAnte: 'avant fictif', exPost: 'autre apres', resultatR: -1 }],
    };
    expect(composerEntree('apres-correction', sujet, autre, t)).toEqual(
      composerEntree('apres-correction', sujet, faits(), t),
    );
  });
  it('aucune date ne sort de composerEntree', () => {
    const e = composerEntree('entree-module', sujet, faits(), jour(3));
    expect(JSON.stringify(e)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(e.adaptation.demontre).toEqual([
      { notionId: 'comprehension-de-marche.notion-fictive', etat: 'acquise', rappelDu: true },
    ]);
  });
  it('une pratique sans fin ne fait jamais echouer le passage : seuls les plus recents passent', () => {
    const long = {
      ...faits(),
      comptesRendus: Array.from({ length: COMPTES_RENDUS_MAX + 1 }, (_, i) => ({
        exAnte: `avant ${i}`,
      })),
      reponsesLibres: Array.from({ length: 60 }, (_, i) => `reponse ${i}`),
    };
    const e = composerEntree('apres-correction', sujet, long, jour(3));
    expect(e.comptesRendus).toHaveLength(COMPTES_RENDUS_MAX);
    expect(e.comptesRendus[e.comptesRendus.length - 1]?.texte).toBe(`avant ${COMPTES_RENDUS_MAX}`);
    expect(e.adaptation.reponsesLibres[e.adaptation.reponsesLibres.length - 1]?.texte).toBe(
      'reponse 59',
    );
  });
  it('le sujet du passage est exige et ferme', () => {
    const e = composerEntree('entree-module', sujet, faits(), jour(3));
    const sansSujet: Record<string, unknown> = { ...e };
    delete sansSujet.sujet;
    expect(EntreeSchema.safeParse(sansSujet).success).toBe(false);
    expect(
      EntreeSchema.safeParse({ ...e, sujet: { ...sujet, module: 'module-invente' } }).success,
    ).toBe(false);
  });
  it('les huit gardes, dans leur ordre', () => {
    const e = composerEntree('entree-module', sujet, faits(), jour(3));
    expect(EntreeSchema.safeParse({ ...e, gardes: [...GARDES].reverse() }).success).toBe(false);
    expect(EntreeSchema.safeParse({ ...e, gardes: GARDES.map(() => GARDES[0]) }).success).toBe(
      false,
    );
  });
});

describe('copie et formules', () => {
  it('formules interdites : revenu passif refuse, revenu disponible accepte', () => {
    expect(formulesInterdites('Vise un revenu passif.')).toContain('promesse-revenu-passif');
    expect(formulesInterdites('Le revenu disponible des menages baisse.')).toEqual([]);
  });
  it('recommandation d instrument sous toutes ses formes, jamais les acheteurs ni les vendeurs', () => {
    for (const t of [
      'Achete maintenant.',
      'Ne pas acheter ici.',
      'Il faut vendre.',
      'Mieux vaut acheter.',
      'Prends position.',
    ])
      expect([t, formulesInterdites(t)]).toEqual([t, ['recommandation-instrument']]);
    for (const t of [
      'Les acheteurs et les vendeurs se confrontent.',
      'Vendredi, le marche ferme plus tot.',
    ])
      expect([t, formulesInterdites(t)]).toEqual([t, []]);
  });
  it('une formule ne s echappe ni par la composition, ni par l apostrophe courbe, ni par l espace insecable', () => {
    expect(formulesInterdites(`l${String.fromCharCode(0x2019)}IA te connait`)).toContain(
      'ia-qui-connait',
    );
    const aigu = String.fromCharCode(0x301); // e suivi de l'accent aigu combinant : la forme NFD
    expect(formulesInterdites(`tu as de${aigu}bloque${aigu} le palier`)).toContain(
      'deblocage-comme-prix',
    );
    expect(formulesInterdites(`100${String.fromCharCode(0x202f)}%`)).toContain('fin-de-pratique');
  });
  it('pourcentages de fin, series et emotions pretees', () => {
    expect(formulesInterdites('0 % fait')).toContain('fin-de-pratique');
    expect(formulesInterdites('50 % des cas')).toEqual([]);
    expect(formulesInterdites("5 bonnes réponses d'affilée")).toContain('serie-de-jours');
    expect(formulesInterdites('tu as peur de rater')).toContain('trait-prete');
    expect(formulesInterdites('tu te sens frustré')).toContain('trait-prete');
  });
  it('aucune formule interdite dans la copie', () => {
    for (const [cle, valeur] of Object.entries(COPY))
      expect([cle, formulesInterdites(valeur)]).toEqual([cle, []]);
  });
  it('aucune formule interdite dans un paquet sain, une formule vue dans un paquet fautif', () => {
    expect(formulesDuPaquet(paquet())).toEqual([]);
    const fautif = paquet();
    fautif.reponses[0] = {
      ...fautif.reponses[0]!,
      prochaineAction: 'Tu as debloque le niveau suivant.',
    };
    expect(formulesDuPaquet(fautif)).toContain('deblocage-comme-prix');
  });
  // Each of the six member-facing sources of a pack, one at a time.
  const FAUTE = 'Tu as debloque le niveau suivant.';
  const question = { cle: 'q', texte: FAUTE, consommateur: 'phase12.fictif' };
  it.each<[string, (p: Paquet) => Paquet]>([
    ['questions', (p) => ({ ...p, questions: [question] })],
    ['relances', (p) => ({ ...p, relances: [question] })],
    ['resume', (p) => ({ ...p, resume: { texte: FAUTE, evidence: ['mot fictif'] } })],
    ['objectifVise', (p) => ({ ...p, reponses: [{ ...p.reponses[0]!, objectifVise: FAUTE }] })],
    ['ecartConstate', (p) => ({ ...p, reponses: [{ ...p.reponses[0]!, ecartConstate: FAUTE }] })],
    [
      'prochaineAction',
      (p) => ({ ...p, reponses: [{ ...p.reponses[0]!, prochaineAction: FAUTE }] }),
    ],
  ])('une formule fautive dans %s est vue par le filtre du paquet (L3c B3-09)', (_champ, muter) => {
    expect(formulesDuPaquet(paquet())).toEqual([]);
    expect(formulesDuPaquet(muter(paquet()))).toContain('deblocage-comme-prix');
  });
  it('aucun vouvoiement hors des cles citation', () => {
    const vous = /\b(vous|votre|vos)\b|la family/i;
    for (const [cle, valeur] of Object.entries(COPY))
      if (!cle.startsWith('citation.')) expect([cle, vous.test(valeur)]).toEqual([cle, false]);
  });
  it('cles plates et pointees', () => {
    for (const cle of Object.keys(COPY)) expect(cle).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
    for (const v of Object.values(COPY)) expect(typeof v).toBe('string');
  });
});
