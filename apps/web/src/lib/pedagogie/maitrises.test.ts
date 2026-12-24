import { describe, expect, it } from 'vitest';

import type { ObjectifDuControle, QuestionDuTest } from './controle';
import {
  FAMILLES,
  NIVEAUX,
  constaterGains,
  joursEntre,
  type DonneesMaitrises,
  type FamilleId,
  type ModuleDuControle,
  type TentativeGain,
} from './maitrises';
import { OBJECTIFS, VERBES_A_CAPTURE } from './objectifs';
import type { ModuleId } from './parcours';
import { PREFIXE_REVISION } from './revisions';

const JOUR = 86_400_000;
const D1 = new Date('2026-01-10T10:00:00.000Z');
const LOIN = new Date('2026-06-30T00:00:00.000Z');
const plus = (d: Date, jours: number) => new Date(d.getTime() + jours * JOUR);

let rang = 0;
const t = (notionId: string, le: Date, o: Partial<TentativeGain> = {}): TentativeGain => {
  rang++;
  return {
    itemId: `q:${notionId}`,
    notionId,
    seriesId: 'serie-1',
    reussie: true,
    binaire: false,
    contexteNeuf: false,
    le,
    ordre: rang,
    choix: null,
    attemptKey: `k${rang}`,
    ...o,
  };
};

const famille = (id: FamilleId) => FAMILLES.find((f) => f.id === id)!;
const objectifsDe = (ids: readonly string[], o: Partial<ObjectifDuControle> = {}) =>
  ids.map((id): ObjectifDuControle => {
    const x = OBJECTIFS.find((y) => y.id === id)!;
    return {
      id,
      texte: id,
      notions: x.notions,
      ecrit: false,
      attendLeCompteRendu: VERBES_A_CAPTURE.includes(x.verbe),
      questionsEcrites: [],
      ...o,
    };
  });
const notionsDe = (objectifs: readonly ObjectifDuControle[]) => [
  ...new Set(objectifs.flatMap((o) => o.notions)),
];
const questionsDe = (objectifs: readonly ObjectifDuControle[]): QuestionDuTest[] =>
  notionsDe(objectifs).map((n) => ({
    id: `q:${n}`,
    notionId: n,
    options: ['a', 'b', 'c'],
    imageFacultative: false,
  }));
const moduleDe = (
  ids: readonly string[],
  o: Partial<ObjectifDuControle> = {},
): ModuleDuControle => {
  const objectifs = objectifsDe(ids, o);
  return {
    module: ids[0]!.split('.')[0] as ModuleId,
    objectifs,
    questionsDuTest: questionsDe(objectifs),
  };
};
/** One test series of a module, every question right, at one hour. */
const serie = (m: ModuleDuControle, le: Date, seriesId: string, o: Partial<TentativeGain> = {}) =>
  m.questionsDuTest.map((q) => t(q.notionId, le, { itemId: q.id, seriesId, ...o }));
/** One right review of every notion of a module, at one hour. */
const revues = (m: ModuleDuControle, le: Date, o: Partial<TentativeGain> = {}) =>
  m.questionsDuTest.map((q) =>
    t(q.notionId, le, { itemId: q.id, seriesId: `${PREFIXE_REVISION}${q.id}`, ...o }),
  );
const donnees = (o: Partial<DonneesMaitrises>): DonneesMaitrises => ({
  modules: [],
  tentatives: [],
  ecrits: new Map(),
  erreursExpliquees: [],
  ...o,
});
const cles = (d: DonneesMaitrises, maintenant = LOIN) =>
  constaterGains(d, maintenant).map((g) => g.cle);

const CADRE = moduleDe(famille('le-cadre').objectifs);
const PREPA = moduleDe(famille('la-preparation').objectifs);

describe('la liste fermee des familles', () => {
  it('huit familles, chaque objectif de objectifs.ts dans une seule, chacune dans un seul module', () => {
    expect(FAMILLES).toHaveLength(8);
    const toutes = FAMILLES.flatMap((f) => [...f.objectifs]);
    expect([...toutes].sort()).toEqual(OBJECTIFS.map((o) => o.id).sort());
    expect(new Set(toutes).size).toBe(toutes.length);
    for (const f of FAMILLES)
      expect(new Set(f.objectifs.map((o) => o.split('.')[0])).size, f.id).toBe(1);
  });

  it('sept niveaux, seuls les trois premiers se calculent', () => {
    expect(NIVEAUX.map((n) => n.rang)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(NIVEAUX.filter((n) => n.exige).map((n) => n.id)).toEqual([
      'installe',
      'lecteur-de-marche',
      'redacteur-de-plans',
    ]);
    expect(NIVEAUX.at(-1)!.id).toBe('independant');
  });
});

describe('constaterGains', () => {
  it('un membre sans aucune donnee ne gagne rien', () => {
    expect(constaterGains(donnees({}), LOIN)).toEqual([]);
    expect(cles(donnees({ modules: [CADRE, PREPA] }))).toEqual([]);
  });

  it('palier I : chaque objectif acquis au controle, date de la serie, preuve par ses tentatives', () => {
    const lignes = serie(CADRE, D1, 's1');
    const [g, ...autres] = constaterGains(donnees({ modules: [CADRE], tentatives: lignes }), LOIN);
    expect(autres).toEqual([]);
    expect(g).toEqual({
      genre: 'palier',
      cle: 'palier:le-cadre:1',
      gagneLe: D1,
      preuve: { tentatives: lignes.map((l) => l.attemptKey) },
      versionRegle: 1,
    });
  });

  it('palier I : une seule reponse « Je devine », ou une fausse, et rien n est gagne', () => {
    const devine = serie(CADRE, D1, 's1');
    devine[0] = { ...devine[0]!, certitude: 'devine' };
    expect(cles(donnees({ modules: [CADRE], tentatives: devine }))).toEqual([]);
    const fausse = serie(CADRE, D1, 's1');
    fausse[1] = { ...fausse[1]!, reussie: false };
    expect(cles(donnees({ modules: [CADRE], tentatives: fausse }))).toEqual([]);
  });

  it('un gain ne se perd pas : une serie ratee ensuite, un rappel rate ensuite, le palier I reste a sa date', () => {
    const ratee = serie(CADRE, plus(D1, 3), 's2');
    ratee[0] = { ...ratee[0]!, reussie: false };
    const rappelRate = t(CADRE.questionsDuTest[0]!.notionId, plus(D1, 5), {
      seriesId: `${PREFIXE_REVISION}x`,
      reussie: false,
    });
    const g = constaterGains(
      donnees({ modules: [CADRE], tentatives: [...serie(CADRE, D1, 's1'), ...ratee, rappelRate] }),
      LOIN,
    );
    expect(g.map((x) => [x.cle, x.gagneLe])).toEqual([['palier:le-cadre:1', D1]]);
  });

  it('palier I : le texte attendu envoye apres la serie date le gain a son heure ; sans lui, rien', () => {
    const m = moduleDe(famille('le-cadre').objectifs, {
      ecrit: true,
      questionsEcrites: ['k|apres'],
    });
    const lignes = serie(m, D1, 's1');
    expect(cles(donnees({ modules: [m], tentatives: lignes }))).toEqual([]);
    const texte = plus(D1, 2);
    const g = constaterGains(
      donnees({ modules: [m], tentatives: lignes, ecrits: new Map([['k|apres', texte]]) }),
      LOIN,
    );
    expect(g.map((x) => [x.cle, x.gagneLe])).toEqual([['palier:le-cadre:1', texte]]);
  });

  it('un objectif qu aucune carte ne porte n est demande a personne ; un objectif porte et pas acquis retient tout', () => {
    // The course as it is served: « situer son profil » is in the family, and no card of the module teaches it.
    const portes = famille('le-cadre').objectifs.filter((o) => !o.endsWith('.situer-son-profil'));
    expect(portes).toHaveLength(famille('le-cadre').objectifs.length - 1);
    const m = moduleDe(portes);
    const tout = serie(m, D1, 's1');
    expect(cles(donnees({ modules: [m], tentatives: tout }))).toEqual(['palier:le-cadre:1']);
    // Its tier II asks for the notions of these alone too.
    expect(
      cles(donnees({ modules: [m], tentatives: [...tout, ...revues(m, plus(D1, 21))] })),
    ).toContain('palier:le-cadre:2');
    // One right answer less on what is carried: nothing.
    expect(cles(donnees({ modules: [m], tentatives: tout.slice(1) }))).toEqual([]);
    // A module that serves no objective of the family gives it to nobody.
    expect(cles(donnees({ modules: [{ ...m, objectifs: [] }], tentatives: tout }))).toEqual([]);
  });

  it('horloge : une reponse datee apres maintenant ne compte pas', () => {
    const d = donnees({ modules: [CADRE], tentatives: serie(CADRE, D1, 's1') });
    expect(cles(d, new Date(D1.getTime() - 1))).toEqual([]);
    expect(cles(d, D1)).toEqual(['palier:le-cadre:1']);
  });

  it('palier II : chaque notion juste en revision 21 jours apres le palier I, pas 20', () => {
    const base = serie(CADRE, D1, 's1');
    const a20 = cles(
      donnees({ modules: [CADRE], tentatives: [...base, ...revues(CADRE, plus(D1, 20))] }),
    );
    expect(a20).toEqual(['palier:le-cadre:1']);
    const le = plus(D1, 21);
    const g = constaterGains(
      donnees({ modules: [CADRE], tentatives: [...base, ...revues(CADRE, le)] }),
      LOIN,
    );
    expect(g.map((x) => [x.cle, x.gagneLe])).toEqual([
      ['palier:le-cadre:1', D1],
      ['palier:le-cadre:2', le],
    ]);
  });

  it('palier II : une notion sans revue, une revue « Je devine », oui/non ou hors revision ne prouve rien', () => {
    const base = serie(CADRE, D1, 's1');
    const le = plus(D1, 30);
    const manque = revues(CADRE, le).slice(1);
    const devine = revues(CADRE, le);
    devine[0] = { ...devine[0]!, certitude: 'devine' };
    const binaire = revues(CADRE, le);
    binaire[0] = { ...binaire[0]!, binaire: true };
    const horsRevue = revues(CADRE, le);
    horsRevue[0] = { ...horsRevue[0]!, seriesId: 'video-1' };
    for (const r of [manque, devine, binaire, horsRevue])
      expect(cles(donnees({ modules: [CADRE], tentatives: [...base, ...r] }))).toEqual([
        'palier:le-cadre:1',
      ]);
  });

  it('fuseau : les 21 jours se comptent en jours de Paris, pas en heures ni en jours UTC', () => {
    const minuit = new Date('2026-01-01T23:30:00.000Z');
    expect(joursEntre(minuit, new Date('2026-01-22T22:30:00.000Z'))).toBe(20);
    expect(joursEntre(minuit, new Date('2026-01-22T23:30:00.000Z'))).toBe(21);
    // Across the change to summer time: 20 days and a half, but the 21st day in Paris.
    expect(
      joursEntre(new Date('2026-03-10T12:00:00.000Z'), new Date('2026-03-31T00:30:00.000Z')),
    ).toBe(21);
    const base = serie(CADRE, minuit, 's1');
    expect(
      cles(
        donnees({
          modules: [CADRE],
          tentatives: [...base, ...revues(CADRE, new Date('2026-01-22T22:30:00.000Z'))],
        }),
      ),
    ).toEqual(['palier:le-cadre:1']);
    expect(
      cles(
        donnees({
          modules: [CADRE],
          tentatives: [...base, ...revues(CADRE, new Date('2026-01-22T23:30:00.000Z'))],
        }),
      ),
    ).toContain('palier:le-cadre:2');
  });

  it('niveau Installe : le cadre ET la preparation au palier I, date du dernier', () => {
    expect(
      cles(donnees({ modules: [CADRE, PREPA], tentatives: serie(CADRE, D1, 's1') })),
    ).not.toContain('niveau:installe');
    const d2 = plus(D1, 4);
    const g = constaterGains(
      donnees({
        modules: [CADRE, PREPA],
        tentatives: [...serie(CADRE, D1, 's1'), ...serie(PREPA, d2, 's2')],
      }),
      LOIN,
    );
    expect(g.find((x) => x.cle === 'niveau:installe')).toEqual({
      genre: 'niveau',
      cle: 'niveau:installe',
      gagneLe: d2,
      preuve: { gains: ['palier:le-cadre:1', 'palier:la-preparation:1'] },
      versionRegle: 1,
    });
  });

  it('niveau Lecteur de marche : cadre et preparation au II, risque et lecture au I', () => {
    const RISQUE = moduleDe(famille('le-risque-et-le-compte').objectifs);
    const LECTURE = moduleDe(famille('la-lecture-du-marche').objectifs, { ecrit: false });
    const modules = [CADRE, PREPA, RISQUE, LECTURE];
    const au1 = [CADRE, PREPA, RISQUE, LECTURE].flatMap((m, i) => serie(m, D1, `s${i}`));
    const sansAncre = cles(donnees({ modules, tentatives: au1 }));
    expect(sansAncre).toContain('niveau:installe');
    expect(sansAncre).not.toContain('niveau:lecteur-de-marche');
    const ancres = [...au1, ...revues(CADRE, plus(D1, 21)), ...revues(PREPA, plus(D1, 22))];
    const g = constaterGains(donnees({ modules, tentatives: ancres }), LOIN);
    expect(g.find((x) => x.cle === 'niveau:lecteur-de-marche')?.gagneLe).toEqual(plus(D1, 22));
  });

  it('niveau Redacteur de plans : jamais tant que « placer ses zones » attend le compte rendu ; les huit au I et risque et lecture au II sinon', () => {
    const tous = (o: Partial<ObjectifDuControle>) => {
      const parModule = new Map<string, string[]>();
      for (const f of FAMILLES)
        for (const id of f.objectifs) {
          const m = id.split('.')[0]!;
          parModule.set(m, [...(parModule.get(m) ?? []), id]);
        }
      return [...parModule.values()].map((ids) => moduleDe(ids, o));
    };
    const tentativesDe = (modules: ModuleDuControle[]) => [
      ...modules.flatMap((m, i) => serie(m, D1, `s${i}`)),
      ...modules.flatMap((m) => revues(m, plus(D1, 21))),
    ];
    const reels = tous({});
    const sansCompteRendu = cles(donnees({ modules: reels, tentatives: tentativesDe(reels) }));
    expect(sansCompteRendu).not.toContain('palier:les-zones-et-l-entree:1');
    expect(sansCompteRendu).not.toContain('niveau:redacteur-de-plans');
    const forces = tous({ attendLeCompteRendu: false });
    expect(cles(donnees({ modules: forces, tentatives: tentativesDe(forces) }))).toContain(
      'niveau:redacteur-de-plans',
    );
  });

  const certains = (justes: readonly boolean[], o: Partial<TentativeGain> = {}) =>
    justes.map((r, i) =>
      t(`independance-education.n${i}`, plus(D1, i), {
        itemId: `c${i}`,
        reussie: r,
        certitude: 'certain',
        ...o,
      }),
    );
  const vrai = (n: number) => Array.from({ length: n }, () => true);

  it('Certitude juste : 19 « Certain » justes ne suffisent pas, 20 dont 18 justes oui, 17 non', () => {
    expect(cles(donnees({ tentatives: certains(vrai(19)) }))).toEqual([]);
    const dix8 = certains([...vrai(18), false, false]);
    const g = constaterGains(donnees({ tentatives: dix8 }), LOIN);
    expect(g.map((x) => [x.cle, x.gagneLe])).toEqual([['badge:certitude-juste', dix8[19]!.le]]);
    expect(g[0]!.preuve.tentatives).toHaveLength(20);
    expect(cles(donnees({ tentatives: certains([...vrai(17), false, false, false]) }))).toEqual([]);
  });

  it('Certitude juste : une question oui/non ne compte pas, et seuls les 20 derniers jugent', () => {
    const avecOuiNon = [...certains(vrai(19)), ...certains([true], { binaire: true })];
    expect(cles(donnees({ tentatives: avecOuiNon }))).toEqual([]);
    const debutRate = certains([false, false, false, ...vrai(18)]);
    const g = constaterGains(donnees({ tentatives: debutRate }), LOIN);
    expect(g.map((x) => [x.cle, x.gagneLe])).toEqual([
      ['badge:certitude-juste', debutRate[20]!.le],
    ]);
  });

  const erreur = (notionId: string, le: Date) =>
    t(notionId, le, { itemId: `v:${notionId}`, seriesId: 'video-1', reussie: false });
  const NOTIONS_CADRE = notionsDe(CADRE.objectifs);

  it('Erreur localisee : sur 3 notions, une erreur expliquee puis la notion acquise apres ; 2 ne suffisent pas', () => {
    const fautes = NOTIONS_CADRE.slice(0, 3).map((n) => erreur(n, plus(D1, -2)));
    const expliquees = fautes.map((f, i) => ({ id: `e${i}`, attemptKey: f.attemptKey }));
    const lignes = [...fautes, ...serie(CADRE, D1, 's1')];
    const g = constaterGains(
      donnees({ modules: [CADRE], tentatives: lignes, erreursExpliquees: expliquees }),
      LOIN,
    );
    expect(g.find((x) => x.cle === 'badge:erreur-localisee')).toMatchObject({
      gagneLe: D1,
      preuve: { tentatives: fautes.map((f) => f.attemptKey), evenements: ['e0', 'e1', 'e2'] },
    });
    expect(
      cles(
        donnees({
          modules: [CADRE],
          tentatives: lignes,
          erreursExpliquees: expliquees.slice(0, 2),
        }),
      ),
    ).not.toContain('badge:erreur-localisee');
  });

  it('Erreur localisee : la meme notion deux fois compte une fois ; sans nouvel acquis apres l erreur, rien', () => {
    const n = NOTIONS_CADRE.slice(0, 2);
    const fautes = [
      erreur(n[0]!, plus(D1, -3)),
      erreur(n[0]!, plus(D1, -2)),
      erreur(n[1]!, plus(D1, -2)),
    ];
    const expliquees = fautes.map((f, i) => ({ id: `e${i}`, attemptKey: f.attemptKey }));
    expect(
      cles(
        donnees({
          modules: [CADRE],
          tentatives: [...fautes, ...serie(CADRE, D1, 's1')],
          erreursExpliquees: expliquees,
        }),
      ),
    ).not.toContain('badge:erreur-localisee');
    const apres = NOTIONS_CADRE.slice(0, 3).map((x) => erreur(x, plus(D1, 2)));
    expect(
      cles(
        donnees({
          modules: [CADRE],
          tentatives: [...serie(CADRE, D1, 's1'), ...apres],
          erreursExpliquees: apres.map((f, i) => ({ id: `e${i}`, attemptKey: f.attemptKey })),
        }),
      ),
    ).not.toContain('badge:erreur-localisee');
  });

  const MODULES3 = ['independance-education', 'parametres-tradingview', 'prop-firms'];
  const neuves = (n: number, modules: readonly string[], o: Partial<TentativeGain> = {}) =>
    Array.from({ length: n }, (_, i) =>
      t(`${modules[i % modules.length]}.n${i}`, plus(D1, i), {
        itemId: `n${i}`,
        contexteNeuf: true,
        ...o,
      }),
    );

  it('Regard neuf : 15 cas jamais vus justes du premier coup dans 3 modules ; 14, ou 2 modules, non', () => {
    const quinze = neuves(15, MODULES3);
    const g = constaterGains(donnees({ tentatives: quinze }), LOIN);
    expect(g.map((x) => [x.cle, x.gagneLe])).toEqual([['badge:regard-neuf', quinze[14]!.le]]);
    expect(cles(donnees({ tentatives: neuves(14, MODULES3) }))).toEqual([]);
    expect(cles(donnees({ tentatives: neuves(15, MODULES3.slice(0, 2)) }))).toEqual([]);
  });

  it('Regard neuf : rate au premier coup, « Je devine » ou oui/non ne comptent pas', () => {
    const base = neuves(15, MODULES3);
    const premierRate = [
      { ...base[0]!, reussie: false },
      { ...base[0]!, attemptKey: 'r', le: plus(D1, 40) },
      ...base.slice(1),
    ];
    expect(cles(donnees({ tentatives: premierRate }))).toEqual([]);
    expect(
      cles(donnees({ tentatives: [{ ...base[0]!, certitude: 'devine' }, ...base.slice(1)] })),
    ).toEqual([]);
    expect(
      cles(donnees({ tentatives: [{ ...base[0]!, binaire: true }, ...base.slice(1)] })),
    ).toEqual([]);
  });

  it('Regard neuf : la preuve garde les seules 15 reponses qui le prouvent, la derniere comprise', () => {
    // 16 answers in two modules, then a 17th opens a third: the badge is won at the 17th.
    const deux = neuves(16, MODULES3.slice(0, 2));
    const troisieme = t(`${MODULES3[2]}.n99`, plus(D1, 30), { itemId: 'n99', contexteNeuf: true });
    const tous = [...deux, troisieme];
    const b = constaterGains(donnees({ tentatives: tous }), LOIN).find(
      (x) => x.cle === 'badge:regard-neuf',
    )!;
    expect(b.gagneLe).toEqual(troisieme.le);
    expect(b.preuve.tentatives).toHaveLength(15);
    expect(b.preuve.tentatives).toContain(troisieme.attemptKey);
    const modules = new Set(
      b.preuve.tentatives!.map((k) => tous.find((x) => x.attemptKey === k)!.notionId.split('.')[0]),
    );
    expect(modules.size).toBe(3);
  });

  it('un niveau merite s ecrit sur les paliers gardes, meme si l un ne se recalcule plus', () => {
    const d2 = plus(D1, 4);
    const seul = donnees({ modules: [CADRE, PREPA], tentatives: serie(PREPA, d2, 's2') });
    expect(cles(seul)).not.toContain('niveau:installe');
    const garde = { cle: 'palier:le-cadre:1', gagneLe: D1 };
    expect(
      constaterGains({ ...seul, gardes: [garde] }, LOIN).find((x) => x.genre === 'niveau'),
    ).toMatchObject({
      cle: 'niveau:installe',
      gagneLe: d2,
      preuve: { gains: ['palier:le-cadre:1', 'palier:la-preparation:1'] },
    });
    // a stored tier dated after maintenant never counts
    expect(cles({ ...seul, gardes: [{ ...garde, gagneLe: plus(LOIN, 1) }] })).not.toContain(
      'niveau:installe',
    );
  });

  it('meme entree, meme sortie : deux appels rendent les memes gains (l ecriture les range une fois)', () => {
    const d = donnees({
      modules: [CADRE, PREPA],
      tentatives: [...serie(CADRE, D1, 's1'), ...serie(PREPA, D1, 's2')],
    });
    expect(constaterGains(d, LOIN)).toEqual(constaterGains(d, LOIN));
  });
});
