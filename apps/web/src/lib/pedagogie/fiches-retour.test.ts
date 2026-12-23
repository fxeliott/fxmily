import { describe, expect, it } from 'vitest';

import { FICHES, NOMS_FICHES, type NomFiche, type Valeurs } from './fiches';
import {
  cleEndroit,
  comparer,
  compter,
  connuDuModule,
  depotDe,
  fichesIci,
  lireEndroit,
  type Depot,
  type Endroit,
} from './fiches-retour';
import { MODULES } from './parcours';

const [M1, M2, M3, M4, M5] = MODULES;
const carte = (c: string, m: string = M1): Endroit => ({ ou: 'carte', carte: `${m}.${c}` });
const fin = (module: (typeof MODULES)[number]): Endroit => ({ ou: 'fin', module });
const VISITE: Endroit = { ou: 'visite' };
/** One row of a fictitious member ; `le` in UTC. */
const depot = (
  fiche: NomFiche,
  sujet: string,
  valeurs: Valeurs,
  endroit: Endroit,
  le: string,
): Depot => ({ fiche, sujet, valeurs, endroit, le: new Date(le) });
const perte = (valeurs: Valeurs, endroit: Endroit, le: string) =>
  depot('trade', 'perdant', valeurs, endroit, le);
const JANVIER = '2026-01-03T18:00:00Z';
const FEVRIER = new Date('2026-02-10T18:00:00Z');
const A_LA_CARTE = perte({ plan: 'non', qui: 'refaire' }, carte('perdre'), JANVIER);

describe('les endroits', () => {
  it('la cle d un endroit se relit, une autre ne veut rien dire', () => {
    for (const e of [
      carte('perdre'),
      fin(M2),
      VISITE,
      { ou: 'ouverture', module: M3 },
      { ou: 'compte-rendu', module: M5 },
    ] as Endroit[])
      expect(lireEndroit(cleEndroit(e))).toEqual(e);
    expect(cleEndroit(carte('perdre'))).toBe(`${M1}.carte.perdre`);
    for (const c of [
      '',
      'pratique',
      `${M1}.video.1`,
      'fiche.fin.ailleurs',
      'fiche.visite.x.y',
      'x.carte.y',
    ])
      expect(lireEndroit(c), c).toBeNull();
    // Every place holds in the column (64 signs).
    for (const m of MODULES)
      expect(cleEndroit({ ou: 'compte-rendu', module: m }).length).toBeLessThanOrEqual(64);
  });

  it('une ligne gardee se relit ; ce que la fiche n offre plus se laisse, une fiche disparue aussi', () => {
    const ligne = (payload: unknown) =>
      depotDe({ unitKey: 'fiche.visite', payload, recordedAt: new Date(JANVIER) });
    expect(
      ligne({
        fiche: 'trade',
        sujet: 'perdant',
        valeurs: { plan: 'non', qui: 'hier', retire: 'x' },
      }),
    ).toEqual({
      fiche: 'trade',
      sujet: 'perdant',
      valeurs: { plan: 'non' },
      endroit: VISITE,
      le: new Date(JANVIER),
    });
    expect(ligne({ fiche: 'ancienne', sujet: 'x', valeurs: { a: 'b' } })).toBeNull();
    expect(ligne(null)).toBeNull();
  });
});

describe('ce qui revient ici', () => {
  const dues = (d: readonly Depot[], e: Endroit, quand = FEVRIER) =>
    fichesIci(d, e, quand).aFaire.map((f) => `${f.fiche}.${f.sujet}`);

  it('une fiche jamais commencee ne revient pas : la carte n a pas ete jouee', () => {
    expect(fichesIci([], fin(M5), FEVRIER)).toEqual({ aFaire: [], faites: [], rappels: [] });
    // Only what is born at that very place is asked there.
    expect(dues([], fin(M2))).toEqual(['regle.mienne']);
  });

  it('la fiche d un trade revient a la fin des modules 2, 4 et 5, nulle part ailleurs', () => {
    for (const m of MODULES)
      expect(dues([A_LA_CARTE], fin(m)).includes('trade.perdant'), m).toBe(
        [M2, M4, M5].some((x) => x === m),
      );
    expect(dues([A_LA_CARTE], VISITE)).toEqual([]);
    expect(dues([A_LA_CARTE], { ou: 'ouverture', module: M2 })).toEqual([]);
  });

  it('avant sa nouvelle reponse, l ancienne n est donnee nulle part : il y en a une, et son jour', () => {
    const ici = fichesIci([A_LA_CARTE], fin(M2), FEVRIER);
    const [f] = ici.aFaire;
    expect(f).toMatchObject({
      titre: 'Ton dernier trade perdant',
      deja: {},
      depuis: new Date(JANVIER),
    });
    expect(f!.champs.map((c) => c.cle)).toEqual(['plan', 'qui', 'pendant', 'accuse']);
    // Nothing of what he answered then leaves with it, under any name.
    const { champs: _, ...reste } = f!;
    expect(JSON.stringify({ ...ici, aFaire: [reste] })).not.toMatch(/refaire|"non"/);
  });

  it('une fiche laissee a moitie continue ou il en etait ; entiere, les deux sont cote a cote', () => {
    const debut = perte({ plan: 'oui', qui: 'plan' }, fin(M2), '2026-02-10T10:00:00Z');
    const suite = perte({ pendant: 'rien', accuse: 'moi' }, fin(M2), '2026-02-10T10:01:00Z');
    expect(fichesIci([A_LA_CARTE, debut], fin(M2), FEVRIER).aFaire[0]).toMatchObject({
      deja: { plan: 'oui', qui: 'plan' },
    });
    const { aFaire, faites } = fichesIci([A_LA_CARTE, debut, suite], fin(M2), FEVRIER);
    expect(aFaire.map((f) => f.fiche)).toEqual(['regle']);
    expect(faites[0]).toMatchObject({
      depuis: new Date(JANVIER),
      phrase: 'Plan écrit avant : non, puis oui.',
    });
    expect(faites[0]!.lignes.map((l) => [l.cle, l.avant, l.maintenant, l.bouge])).toEqual([
      ['plan', 'non', 'oui', true],
      ['qui', "l'envie de me refaire", 'mon plan', true],
      ['pendant', null, 'rien changé', false],
      ['accuse', null, 'moi', false],
    ]);
  });

  it('un membre qui saute un module : la fiche revient au suivant, a cote de la derniere qu il a remplie', () => {
    // Nothing at the end of module 2 ; module 4 compares with the card of module 1.
    const enM4 = perte(
      { plan: 'oui', qui: 'plan', pendant: 'rien', accuse: 'moi' },
      fin(M4),
      '2026-02-10T10:00:00Z',
    );
    expect(dues([A_LA_CARTE], fin(M4))).toContain('trade.perdant');
    expect(fichesIci([A_LA_CARTE, enM4], fin(M4), FEVRIER).faites[0]!.depuis).toEqual(
      new Date(JANVIER),
    );
    // The photo, due at the end of modules 3 and 5: skipped at 3, it stands at 5.
    const photo = depot('photo', 'moi', { heures: 'zero' }, carte('ou-tu-en-es'), JANVIER);
    expect(dues([photo], fin(M5))).toEqual(['photo.moi']);
  });

  it('le trade copie ne revient que s il redit, ici, que quelqu un d autre a decide', () => {
    const copie = depot('trade', 'copie', { raison: 'non' }, carte('copier'), JANVIER);
    const ici = (qui: string) => perte({ plan: 'non', qui }, fin(M2), '2026-02-10T10:00:00Z');
    expect(dues([copie, A_LA_CARTE], fin(M2))).not.toContain('trade.copie');
    expect(dues([copie, A_LA_CARTE, ici('prix')], fin(M2))).not.toContain('trade.copie');
    expect(dues([copie, A_LA_CARTE, ici('autre')], fin(M2))).toContain('trade.copie');
    // Said in module 1, not here: it is not today's trade.
    const jadis = perte({ qui: 'autre' }, carte('perdre'), JANVIER);
    expect(dues([copie, jadis], fin(M2))).not.toContain('trade.copie');
  });

  it('sa regle : le moment a la fin du module, puis tenue ou non a l ouverture du suivant', () => {
    expect(dues([], fin(M1))).toEqual(['regle.mienne']);
    const ouverture: Endroit = { ou: 'ouverture', module: M2 };
    expect(dues([], ouverture)).toEqual([]);
    const quand = depot('regle', 'mienne', { quand: 'perte' }, fin(M1), JANVIER);
    const [f] = fichesIci([quand], ouverture, FEVRIER).aFaire;
    expect(f).toMatchObject({
      rappels: [{ nom: 'Le moment', dit: 'après une perte' }],
      depuis: null,
    });
    // « Pas encore tradé » is a whole answer: one tap, nothing else is asked.
    const retour = (valeurs: Valeurs) =>
      depot('regle', 'mienne', valeurs, ouverture, '2026-02-10T10:00:00Z');
    expect(
      fichesIci([quand, retour({ occasion: 'pas-trade' })], ouverture, FEVRIER).aFaire,
    ).toEqual([]);
    expect(dues([quand, retour({ occasion: 'oui', fait: 'non' })], ouverture)).toEqual([
      'regle.mienne',
    ]);
    expect(dues([quand, retour({ occasion: 'oui', fait: 'non', seul: 'non' })], ouverture)).toEqual(
      [],
    );
  });

  it('sa question du matin revient a sa visite du lendemain, une fois', () => {
    const question = depot(
      'question',
      'matin',
      { theme: 'plan' },
      carte('objectif'),
      '2026-01-03T22:30:00Z',
    );
    // 23:30 then 00:10 in Paris: the next day, forty minutes later.
    expect(dues([question], VISITE, new Date('2026-01-03T22:50:00Z'))).toEqual([]);
    expect(dues([question], VISITE, new Date('2026-01-03T23:10:00Z'))).toEqual(['question.matin']);
    const reponse = depot('question', 'matin', { reponse: 'oui' }, VISITE, '2026-01-04T09:00:00Z');
    expect(
      fichesIci([question, reponse], VISITE, new Date('2026-01-04T10:00:00Z')).faites,
    ).toHaveLength(1);
    expect(dues([question, reponse], VISITE, new Date('2026-01-09T09:00:00Z'))).toEqual([]);
  });

  it('la fiche de sa societe revient trente jours apres, et encore, l heure d ete au milieu', () => {
    const page = depot(
      'societe',
      'the5ers',
      { lignes: 'pareil', limite: 5 },
      carte('regles', M3),
      '2026-03-10T22:30:00Z',
    );
    // Thirty days of Paris, across the night of March 29th: 23:30 on the 10th, then 00:15 on the 9th of April (22:15 UTC).
    expect(dues([page], VISITE, new Date('2026-04-08T21:45:00Z'))).toEqual([]);
    expect(dues([page], VISITE, new Date('2026-04-08T22:15:00Z'))).toEqual(['societe.the5ers']);
    const relue = depot(
      'societe',
      'the5ers',
      { lignes: 'different' },
      VISITE,
      '2026-04-09T08:00:00Z',
    );
    const { faites, aFaire } = fichesIci([page, relue], VISITE, new Date('2026-04-09T09:00:00Z'));
    expect(aFaire).toEqual([]);
    expect(faites[0]).toMatchObject({
      phrase: 'Ta page et le cours : pareil, puis différent.',
      rappels: [{ nom: 'La limite du jour', dit: '5 %' }],
    });
    expect(dues([page, relue], VISITE, new Date('2026-05-01T09:00:00Z'))).toEqual([]);
    expect(dues([page, relue], VISITE, new Date('2026-05-09T09:00:00Z'))).toEqual([
      'societe.the5ers',
    ]);
  });

  it('sa lecture, seul : a la fin des modules 2 et 4, et avec le compte rendu du module 5', () => {
    const lecture = depot('lecture', 'seul', { prix: 'monte' }, carte('independance'), JANVIER);
    expect(MODULES.filter((m) => dues([lecture], fin(m)).includes('lecture.seul'))).toEqual([
      M2,
      M4,
    ]);
    const compteRendu: Endroit = { ou: 'compte-rendu', module: M5 };
    expect(dues([lecture], compteRendu)).toEqual(['ecarts.replay', 'lecture.seul']);
    // What the end of module 5 asks of a member who filled everything, in taps.
    const toutes = Object.entries(FICHES).flatMap(([f, { sujets, champs }]) =>
      Object.keys(sujets).map((s) =>
        depot(
          f as NomFiche,
          s,
          {
            [Object.keys(champs).at(-1)!]:
              Object.keys(Object.values(champs).at(-1)!.options ?? {})[0] ?? 5,
          },
          carte('x'),
          JANVIER,
        ),
      ),
    );
    const touches = (e: Endroit) =>
      fichesIci(toutes, e, FEVRIER).aFaire.reduce((n, f) => n + f.champs.length, 0);
    expect([fin(M2), fin(M4), fin(M5), compteRendu].map(touches)).toEqual([11, 11, 16, 5]);
  });

  it('ce qui se rappelle sans rien demander porte sa derniere reponse, corrigee comprise', () => {
    const d = [
      depot('photo', 'moi', { risque: '2-a-5' }, carte('ou-tu-en-es'), JANVIER),
      depot(
        'photo',
        'moi',
        { risque: '1-a-2', taille: 'petite' },
        carte('ton-risque', M5),
        '2026-02-01T10:00:00Z',
      ),
    ];
    const { aFaire, rappels } = fichesIci(d, { ou: 'compte-rendu', module: M5 }, FEVRIER);
    expect(rappels[0]!.rappels.map((r) => r.dit)).toEqual(['1 à 2 %', 'plus petite']);
    expect(aFaire.map((f) => f.fiche)).toEqual(['ecarts']);
  });
});

describe('une reponse changee apres coup', () => {
  it('tant que la suivante n est pas commencee, la derniere remplace ; apres, le passe ne bouge plus', () => {
    const corrige = perte({ plan: 'oui' }, carte('perdre'), '2026-01-04T09:00:00Z');
    const neuve = perte(
      { plan: 'oui', qui: 'plan', pendant: 'rien', accuse: 'moi' },
      fin(M2),
      '2026-02-10T10:00:00Z',
    );
    expect(fichesIci([A_LA_CARTE, corrige, neuve], fin(M2), FEVRIER).faites[0]!.phrase).toBe(
      "Qui a décidé : l'envie de me refaire, puis mon plan.",
    );
    const tard = perte({ plan: 'oui' }, carte('perdre'), '2026-02-10T12:00:00Z');
    const { faites } = fichesIci([A_LA_CARTE, neuve, tard], fin(M2), FEVRIER);
    expect(faites[0]!.phrase).toBe('Plan écrit avant : non, puis oui.');
    // Changed here, the new one follows him, whatever the order the rows are read in.
    const change = perte({ plan: 'non' }, fin(M2), '2026-02-10T13:00:00Z');
    expect(
      fichesIci([change, neuve, A_LA_CARTE], fin(M2), FEVRIER).faites[0]!.lignes[0]!.maintenant,
    ).toBe('non');
  });

  it('une reponse qui n a plus de sens apres un changement ne se montre plus', () => {
    const ouverture: Endroit = { ou: 'ouverture', module: M2 };
    const quand = depot('regle', 'mienne', { quand: 'perte' }, fin(M1), JANVIER);
    const dit = (valeurs: Valeurs, le: string) => depot('regle', 'mienne', valeurs, ouverture, le);
    const d = [
      quand,
      dit({ occasion: 'oui', fait: 'non', seul: 'oui', manque: 'zone' }, '2026-02-10T10:00:00Z'),
      dit({ seul: 'non' }, '2026-02-10T10:05:00Z'),
    ];
    const { faites } = fichesIci(d, ouverture, FEVRIER);
    expect(faites[0]!.lignes.map((l) => l.cle)).toEqual(['fait', 'seul', 'occasion']);
  });

  it('une seconde carte du module relit la premiere, et ce qu il corrige vaut pour les deux', () => {
    const seconde = perte(
      { qui: 'prix', pendant: 'stop' },
      carte('quatre-cases'),
      '2026-01-09T09:00:00Z',
    );
    expect(connuDuModule([A_LA_CARTE, seconde], 'trade', 'perdant', M1)).toEqual({
      plan: 'non',
      qui: 'prix',
      pendant: 'stop',
    });
    expect(connuDuModule([A_LA_CARTE], 'trade', 'gagnant', M1)).toEqual({});
    expect(connuDuModule([A_LA_CARTE], 'trade', 'perdant', M2)).toEqual({});
  });
});

describe('ce qui a bouge', () => {
  it('rien ne bouge : aucune phrase ; un recul se dit comme une avancee, avec les memes mots', () => {
    const { trade } = FICHES;
    expect(comparer(trade, { plan: 'oui' }, { plan: 'oui' }).phrase).toBeNull();
    expect(comparer(trade, {}, { plan: 'oui' })).toEqual({
      lignes: [
        { cle: 'plan', nom: 'Plan écrit avant', avant: null, maintenant: 'oui', bouge: false },
      ],
      phrase: null,
    });
    expect(comparer(trade, { plan: 'oui' }, { plan: 'non' }).phrase).toBe(
      'Plan écrit avant : oui, puis non.',
    );
  });

  it('plusieurs cartes choisies : ce qui entre, ce qui sort', () => {
    const c = (...cartes: string[]) => ({ cartes });
    expect(
      comparer(FICHES.ordre, c('signal', 'plan', 'groupe'), c('plan', 'lecture', 'risque')).phrase,
    ).toBe(
      'Mes trois cartes : en plus, une lecture à toi, un risque décidé avant ; en moins, un bon signal, un groupe.',
    );
    expect(comparer(FICHES.ordre, c('plan', 'signal'), c('signal', 'plan')).phrase).toBe(
      'Mes trois cartes : les mêmes, dans un autre ordre.',
    );
  });

  it('toutes les phrases possibles tiennent en une phrase, sans jugement ni argent gagne', () => {
    let vues = 0;
    for (const nom of NOMS_FICHES)
      for (const [cle, c] of Object.entries(FICHES[nom].champs)) {
        const offertes = c.nombre ? [c.nombre.min, c.nombre.max] : Object.keys(c.options!);
        for (const x of offertes)
          for (const y of offertes) {
            const v = (z: string | number) => ({ [cle]: c.liste ? [String(z)] : z });
            const { phrase } = comparer(FICHES[nom], v(x), v(y));
            if (x === y) expect(phrase).toBeNull();
            else {
              vues++;
              expect(phrase).toMatch(/^[^.]+ : .+\.$/);
              expect(phrase).not.toMatch(/undefined|bravo|mieux|progr|gagn|gains?\b|€|\. /i);
            }
          }
      }
    expect(vues).toBeGreaterThan(200);
  });
});

describe('compter dans le temps', () => {
  const serie = (...plans: string[]) =>
    plans.map((plan, i) =>
      perte({ plan }, VISITE, new Date(Date.UTC(2026, 0, 1 + i, 9)).toISOString()),
    );
  it('ses premieres fiches, puis les dernieres, autant de chaque', () => {
    const dix = serie('non', 'non', 'oui', 'non', 'non', 'oui', 'oui', 'non', 'oui', 'oui');
    expect(compter(dix)).toEqual([
      { fiche: 'trade', champ: 'plan', phrase: 'Plan écrit avant, oui : 1 sur 5, puis 4 sur 5.' },
    ]);
    expect(compter(serie('non', 'non', 'oui', 'non', 'oui'))[0]!.phrase).toBe(
      'Plan écrit avant, oui : 0 sur 2, puis 1 sur 2.',
    );
    expect(compter(serie('non', 'oui', 'oui'))).toEqual([]);
  });
});
