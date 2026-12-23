import { describe, expect, it, vi } from 'vitest';

import { COPY, type CleCopy } from './copy';
import { ouEnEst, type Lu, type OuEnEst } from './faits';
import { ORDRE, moduleParcours, publication } from './parcours';
import { TOUS } from './tous-publies.test-aide';
import {
  dureeAffichee,
  etapesDuModule,
  lienVideo,
  methodeDuParcours,
  moduleDeLaCarte,
  moduleSuivant,
  resumeParcours,
  stationsDuParcours,
  videoDuModule,
  videosPrincipales,
} from './vue-parcours';

// The one reader `ouEnEst` is fed below on an empty journal: its module reads the base, never reached here.
vi.mock('@/lib/db', () => ({ db: {} }));

/**
 * What the formation home draws, computed from parcours.ts and the one reader `ouEnEst`, never
 * invented (no length without a duration). Fictive states only.
 */
const ou = (o: Partial<OuEnEst>): Pick<OuEnEst, 'entreeVue' | 'module' | 'etape'> => ({
  entreeVue: true,
  module: null,
  etape: null,
  ...o,
});

describe('dureeAffichee', () => {
  it('minutes arrondies, heures au-dela de 59 min 30 s, jamais 0 min', () => {
    expect(dureeAffichee(1132)).toBe('19 min');
    expect(dureeAffichee(2258)).toBe('38 min');
    expect(dureeAffichee(3568)).toBe('59 min');
    expect(dureeAffichee(3570)).toBe('1 h 00');
    expect(dureeAffichee(4023)).toBe('1 h 07');
    expect(dureeAffichee(20)).toBe('1 min');
  });

  it('refuse une duree qui n est pas un nombre positif', () => {
    for (const d of [0, -5, Number.NaN, Number.POSITIVE_INFINITY])
      expect(() => dureeAffichee(d)).toThrow();
  });
});

describe('stationsDuParcours', () => {
  it('sept stations dans l ordre du parcours, numerotees de 1 a 7', () => {
    const s = stationsDuParcours(ou({ entreeVue: false }), TOUS);
    expect(s.map((x) => x.id)).toEqual([...ORDRE]);
    expect(s.map((x) => x.numero)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('avant Commencer : le module 1 est le tien, 2 a 5 plus tard, 6 et 7 a venir', () => {
    const s = stationsDuParcours(ou({ entreeVue: false }), TOUS);
    expect(s.map((x) => x.etat)).toEqual([
      'courant',
      'plus-tard',
      'plus-tard',
      'plus-tard',
      'plus-tard',
      'a-venir',
      'a-venir',
    ]);
  });

  it('les durees viennent des videos principales seules ; sans video servie, aucune longueur', () => {
    const s = stationsDuParcours(ou({ entreeVue: false }), TOUS);
    const par = Object.fromEntries(s.map((x) => [x.id, x]));
    expect(par['independance-education']!.meta).toBe('19 min');
    // Module 4: one principal video (its two satellites are not the path).
    expect(par['comprehension-de-marche']!.meta).toBe('1 h 07');
    expect(par['comprehension-de-marche']!.dureeSec).toBe(4023);
    // Module 5: two principal videos, 2664 s and 904 s: the line says both, never one video of 59 min.
    expect(par['analyse-technique-et-gestion']!.dureeSec).toBe(3568);
    const deux = COPY['rail.duree-videos'].replace('{duree}', '59 min').replace('{n}', '2');
    expect(par['analyse-technique-et-gestion']!.meta).toBe(deux);
    expect(par['independance-education']!.meta).toBe('19 min');
    // Module 3 opens without its video (product decision): written course, no length.
    expect(par['prop-firms']!.dureeSec).toBeNull();
    expect(par['prop-firms']!.meta).toBe(COPY['rail.sans-video']);
    expect(par['gestion-du-risque']!.meta).toBe(COPY['etat-ecran.module-a-venir.titre']);
    expect(par['sites-importants']!.dureeSec).toBeNull();
  });

  it('module 3 en cours : 1 et 2 faits, 4 et 5 plus tard', () => {
    const s = stationsDuParcours(ou({ module: 'prop-firms', etape: 'carte' }), TOUS);
    expect(s.map((x) => x.etat).slice(0, 5)).toEqual([
      'fait',
      'fait',
      'courant',
      'plus-tard',
      'plus-tard',
    ]);
  });

  it('tout est fait : les cinq modules ouverts faits, les deux a venir le restent', () => {
    const s = stationsDuParcours(ou({ module: null }), TOUS);
    expect(s.map((x) => x.etat)).toEqual([
      'fait',
      'fait',
      'fait',
      'fait',
      'fait',
      'a-venir',
      'a-venir',
    ]);
  });
});

/**
 * The bar of relative length (`part`) is gone (testers read it as a
 * progress) ; a station carries the true count of its steps instead, computed by `etapesDuModule`.
 */
describe('stationsDuParcours, etapes et promesse (visuel p8)', () => {
  it('plus aucune part de duree sur une station, dans aucun etat', () => {
    for (const o of [ou({ entreeVue: false }), ou({ module: 'prop-firms', etape: 'carte' })])
      for (const s of stationsDuParcours(o, TOUS)) expect(Object.keys(s)).not.toContain('part');
  });

  it('avant Commencer : aucune etape ouverte, le serveur les tient toutes fermees, rien de fait, rien pour un module a venir', () => {
    expect(stationsDuParcours(ou({ entreeVue: false }), TOUS).map((x) => x.etapes)).toEqual([
      { total: 5, faites: 0, ouverte: false },
      { total: 5, faites: 0, ouverte: false },
      { total: 4, faites: 0, ouverte: false },
      { total: 6, faites: 0, ouverte: false },
      { total: 6, faites: 0, ouverte: false },
      { total: 0, faites: 0, ouverte: false },
      { total: 0, faites: 0, ouverte: false },
    ]);
  });

  it('avant Commencer, nourri par le vrai lecteur sur un journal vide : aucune etape ouverte', () => {
    const vide: Lu = { journal: [], derniereReponse: null, derniereTentative: null };
    const lu = ouEnEst(vide, new Date('2026-10-21T08:00:00Z'), undefined, TOUS);
    // Witness of the state: before « Commencer », the reader names the first module and its video.
    expect([lu.entreeVue, lu.module, lu.etape]).toEqual([false, ORDRE[0], 'video']);
    expect(stationsDuParcours(lu, TOUS)[0]!.etapes).toEqual({
      total: 5,
      faites: 0,
      ouverte: false,
    });
    expect(etapesDuModule(ORDRE[0]!, lu, undefined, TOUS).map((e) => e.etat)).toEqual(
      Array(5).fill('fermee'),
    );
  });

  it('au milieu du module 1 : les etapes avant l ouverte faites, l ouverte comptee ouverte', () => {
    const s = stationsDuParcours(
      ou({ module: 'independance-education', etape: 'question-libre' }),
      TOUS,
    );
    expect(s[0]!.etapes).toEqual({ total: 5, faites: 3, ouverte: true });
    expect(s[1]!.etapes).toEqual({ total: 5, faites: 0, ouverte: false });
  });

  it('module 3 en cours : 1 et 2 pleins ; tout fait : chaque module ouvert plein, sans etape ouverte', () => {
    expect(
      stationsDuParcours(ou({ module: 'prop-firms', etape: 'carte' }), TOUS)
        .slice(0, 3)
        .map((x) => x.etapes),
    ).toEqual([
      { total: 5, faites: 5, ouverte: false },
      { total: 5, faites: 5, ouverte: false },
      { total: 4, faites: 0, ouverte: true },
    ]);
    const fini = stationsDuParcours(ou({ module: null }), TOUS);
    expect(fini.map((x) => x.etapes.faites)).toEqual([5, 5, 4, 6, 6, 0, 0]);
    expect(fini.every((x) => x.etapes.faites === x.etapes.total && !x.etapes.ouverte)).toBe(true);
  });

  it('les comptes sont ceux des etapes dessinees, jamais un nombre ecrit a part', () => {
    for (const o of [
      ou({ entreeVue: false }),
      ou({ module: 'comprehension-de-marche', etape: 'test-de-notion' }),
      ou({ module: null }),
    ])
      for (const s of stationsDuParcours(o, TOUS)) {
        const e = etapesDuModule(s.id, o, undefined, TOUS);
        expect([s.id, s.etapes]).toEqual([
          s.id,
          {
            total: e.length,
            faites: e.filter((x) => x.etat === 'faite').length,
            ouverte: e.some((x) => x.etat === 'ouverte'),
          },
        ]);
      }
  });

  it('une promesse d une phrase par module ouvert, lue dans copy.ts ; aucune pour un module a venir', () => {
    const s = stationsDuParcours(ou({ entreeVue: false }), TOUS);
    for (const x of s.slice(0, 5)) {
      expect(typeof x.promesse).toBe('string');
      expect(x.promesse).toBe(COPY[`module.${x.id}.promesse` as CleCopy]);
      expect(x.promesse!.length).toBeGreaterThan(20);
      expect(x.promesse!.endsWith('.')).toBe(true);
      expect(x.promesse!.slice(0, -1)).not.toMatch(/[.:;!?]/);
    }
    expect(s.slice(5).map((x) => x.promesse)).toEqual([null, null]);
  });
});

describe('resumeParcours', () => {
  it('les modules franchis sur sept, avant, pendant et apres le parcours', () => {
    expect(resumeParcours(ou({ entreeVue: false }), TOUS)).toEqual({
      franchis: 0,
      total: 7,
      // TEST-CORRIGE: the open modules, a new field of the resume (« 5 modules ouverts sur 7 »).
      ouverts: 5,
      duree: '3 h 03',
    });
    expect(resumeParcours(ou({ module: 'prop-firms', etape: 'carte' }), TOUS).franchis).toBe(2);
    expect(resumeParcours(ou({ module: null }), TOUS).franchis).toBe(5);
  });

  it('la duree totale : les videos principales servies, sans satellite, video archivee ni module a venir', () => {
    const somme = stationsDuParcours(ou({ entreeVue: false }), TOUS).reduce(
      (t, s) => t + (s.dureeSec ?? 0),
      0,
    );
    expect(somme).toBe(1132 + 2258 + 4023 + 2664 + 904);
    expect(resumeParcours(ou({ entreeVue: false }), TOUS).duree).toBe(dureeAffichee(somme));
  });
});

describe('moduleSuivant', () => {
  it('le suivant dans ORDRE, null apres le dernier', () => {
    expect(ORDRE.map((id) => moduleSuivant(id))).toEqual([...ORDRE.slice(1), null]);
  });
});

describe('videosPrincipales', () => {
  it('les videos que joue l affiche : principales seules, avec leur duree, dans leur ordre', () => {
    // The ids are read in parcours.ts, never copied here: the principal ones, in their order.
    const ids = (id: Parameters<typeof moduleParcours>[0]) =>
      moduleParcours(id)
        .videos.filter((v) => v.role === 'principale')
        .map((v) => v.vimeoId);
    // Each with the number of its key, read on the video in parcours.ts.
    const cles = (id: Parameters<typeof moduleParcours>[0]) =>
      moduleParcours(id)
        .videos.filter((v) => v.role === 'principale')
        .map((v) => v.cle);
    expect(videosPrincipales('independance-education')).toEqual([
      {
        vimeoId: ids('independance-education')[0],
        cle: cles('independance-education')[0],
        duree: '19 min',
      },
    ]);
    const [a, b] = ids('analyse-technique-et-gestion');
    const [ca, cb] = cles('analyse-technique-et-gestion');
    expect(videosPrincipales('analyse-technique-et-gestion')).toEqual([
      { vimeoId: a, cle: ca, duree: '44 min' },
      { vimeoId: b, cle: cb, duree: '15 min' },
    ]);
    // Module 4 keeps its satellites out ; module 3 serves none (its video is archived) ; a module to come, none.
    const m4 = moduleParcours('comprehension-de-marche').videos;
    expect(videosPrincipales('comprehension-de-marche').map((v) => v.vimeoId)).toEqual(
      ids('comprehension-de-marche'),
    );
    expect(videosPrincipales('comprehension-de-marche')).toHaveLength(1);
    expect(m4.length).toBeGreaterThan(1);
    for (const v of [
      ...videosPrincipales('independance-education'),
      ...videosPrincipales('analyse-technique-et-gestion'),
    ])
      expect(v.vimeoId).toMatch(/^\d+$/);
    expect(videosPrincipales('prop-firms')).toEqual([]);
    expect(videosPrincipales('gestion-du-risque')).toEqual([]);
  });
});

describe('methodeDuParcours', () => {
  it('cinq noeuds : le chemin commun des modules a video, dans leur ordre, avec leurs libelles', () => {
    const m = methodeDuParcours(TOUS);
    expect(m.etapes.map((e) => e.type)).toEqual([
      'video',
      'carte',
      'auto-evaluation',
      'question-libre',
      'test-de-notion',
    ]);
    expect(m.etapes.map((e) => e.type)).toEqual(
      moduleParcours('independance-education').etapes.map((e) => e.type),
    );
    expect(m.etapes.map((e) => e.libelle)).toEqual([
      COPY['etape.type.video'],
      COPY['etape.type.carte'],
      COPY['etape.type.auto-evaluation'],
      COPY['etape.type.question-libre'],
      COPY['test.libelle'],
    ]);
  });

  it('les modules qui ajoutent un compte rendu, lus dans leurs etapes : 4 et 5', () => {
    expect(methodeDuParcours(TOUS).avecCompteRendu).toEqual([4, 5]);
  });
});

describe('etapesDuModule', () => {
  it('etape en cours au milieu : avant faites, elle ouverte, apres fermees avec ce qui les ouvre', () => {
    const e = etapesDuModule(
      'independance-education',
      ou({ module: 'independance-education', etape: 'auto-evaluation' }),
      undefined,
      TOUS,
    );
    expect(e.map((x) => [x.type, x.etat])).toEqual([
      ['video', 'faite'],
      ['carte', 'faite'],
      ['auto-evaluation', 'ouverte'],
      ['question-libre', 'fermee'],
      ['test-de-notion', 'fermee'],
    ]);
    expect(e[3]!.ouvreQuand).toBe(
      COPY['etape.fermee'].replace('{preuve}', () => COPY['preuve.auto-evaluation-deposee']),
    );
    expect(e[2]!.ouvreQuand).toBeNull();
    expect(e[4]!.libelle).toBe(COPY['test.libelle']);
    expect(e[0]!.libelle).toBe(COPY['etape.type.video']);
  });

  it('la video porte la duree du module ; les autres etapes, aucune', () => {
    const e = etapesDuModule(
      'independance-education',
      ou({ module: 'independance-education', etape: 'video' }),
      undefined,
      TOUS,
    );
    expect(e[0]!.duree).toBe('19 min');
    expect(e.slice(1).every((x) => x.duree === null)).toBe(true);
  });

  it('module 5, deux videos principales : « Les vidéos », la duree des deux et leur nombre', () => {
    const e = etapesDuModule(
      'analyse-technique-et-gestion',
      ou({ module: 'analyse-technique-et-gestion', etape: 'video' }),
      undefined,
      TOUS,
    );
    expect(e[0]!.libelle).toBe(COPY['etape.type.videos']);
    expect(e[0]!.duree).toBe(
      COPY['rail.duree-videos'].replace('{duree}', '59 min').replace('{n}', '2'),
    );
    expect(
      etapesDuModule(
        'independance-education',
        ou({ entreeVue: true, module: 'independance-education', etape: 'video' }),
        undefined,
        TOUS,
      )[0]!.libelle,
    ).toBe(COPY['etape.type.video']);
  });

  it('module 3 sans video : il commence au cours ecrit', () => {
    const e = etapesDuModule(
      'prop-firms',
      ou({ module: 'prop-firms', etape: 'carte' }),
      undefined,
      TOUS,
    );
    expect(e[0]!.type).toBe('carte');
    expect(e.some((x) => x.type === 'video')).toBe(false);
  });

  it('module deja franchi : tout fait ; module plus loin : tout ferme', () => {
    const avant = etapesDuModule(
      'independance-education',
      ou({ module: 'prop-firms', etape: 'carte' }),
      undefined,
      TOUS,
    );
    expect(avant.every((x) => x.etat === 'faite')).toBe(true);
    const apres = etapesDuModule(
      'comprehension-de-marche',
      ou({ module: 'prop-firms', etape: 'carte' }),
      undefined,
      TOUS,
    );
    expect(apres.every((x) => x.etat === 'fermee')).toBe(true);
    const fini = etapesDuModule(
      'analyse-technique-et-gestion',
      ou({ module: null }),
      undefined,
      TOUS,
    );
    expect(fini.every((x) => x.etat === 'faite')).toBe(true);
  });

  it('un module a venir n a aucune etape', () => {
    expect(etapesDuModule('gestion-du-risque', ou({ module: null }), undefined, TOUS)).toEqual([]);
  });
});

describe('moduleDeLaCarte : la liste a cote d une carte en scene', () => {
  const [m1, m3] = [ORDRE[0]!, ORDRE[2]!];
  const cartes = [
    { cle: 'l-independance', faite: true },
    { cle: 'carte-fictive', faite: true },
    { cle: 'la-troisieme', faite: false },
    { cle: 'la-derniere', faite: false },
  ];
  const liste = (id = m1, ici = 'la-troisieme', epreuve = { ouverte: false, faite: false }) =>
    moduleDeLaCarte(id, cartes, ici, epreuve, TOUS);

  it('son rang, son nom, sa video, ses cartes dans leur ordre, son epreuve', () => {
    const l = liste();
    expect([l.position, l.nom]).toEqual(['Module 1 sur 7', COPY[`module.${m1}.nom` as CleCopy]]);
    expect(l.etapes.map((e) => `${e.type} ${e.etat}`)).toEqual([
      'video faite',
      'carte faite',
      'carte faite',
      'carte ici',
      'carte a-venir',
      'epreuve a-venir',
    ]);
    expect(l.etapes[1]!.titre).toBe(COPY['carte.titre.l-independance']);
    // A card copy.ts does not name yet says its key: never an empty line.
    expect(l.etapes[2]!.titre).toBe('carte-fictive');
  });

  it('ne mene que la ou il peut aller : rien vers la carte a l ecran, ni vers ce qui est ferme', () => {
    expect(liste().etapes.map((e) => e.href)).toEqual([
      lienVideo(m1, { videoId: moduleParcours(m1).videos.find((v) => v.role === 'principale')!.vimeoId, debutMs: 0 }, TOUS), // prettier-ignore
      `/formation/${m1}/l-independance`,
      `/formation/${m1}/carte-fictive`,
      null,
      null,
      null,
    ]);
    // Back on a done card, the first one not done is open to him ; the test, once its step is.
    const relue = liste(m1, 'l-independance', { ouverte: true, faite: true }).etapes;
    expect(relue.map((e) => e.href !== null)).toEqual([true, false, true, true, false, true]);
    expect(relue.at(-1)).toMatchObject({ etat: 'faite', href: `/formation/epreuve/${m1}` });
  });

  it('un module sans video commence a ses cartes', () => {
    expect(liste(m3).etapes[0]!.type).toBe('carte');
  });
});

describe('lienVideo : la minute de la video en lien', () => {
  const M1 = 'independance-education' as const;
  const principale = moduleParcours(M1).videos.find((v) => v.role === 'principale')!;
  const ancre = (debutMs: number, videoId = principale.vimeoId) => ({ videoId, debutMs });
  const adresse = (a: number) => `/formation/video/${M1}?v=${principale.vimeoId}&a=${a}`;

  it('la seconde de l ancre arrondie vers le bas : 921200 et 921600 donnent 921, 0 donne 0', () => {
    expect(lienVideo(M1, ancre(921_200))).toBe(adresse(921));
    expect(lienVideo(M1, ancre(921_600))).toBe(adresse(921));
    expect(lienVideo(M1, ancre(0))).toBe(adresse(0));
  });

  it('sans ancre, une video satellite, archivee ou inconnue : aucun lien', () => {
    expect(lienVideo(M1, null)).toBeNull();
    expect(lienVideo(M1, ancre(60_000, 'video-fictive'))).toBeNull();
    for (const role of ['satellite', 'archivee'] as const) {
      const m = ORDRE.find((id) => moduleParcours(id).videos.some((v) => v.role === role))!;
      const v = moduleParcours(m).videos.find((x) => x.role === role)!;
      expect(
        lienVideo(m, { videoId: v.vimeoId, debutMs: 60_000 }, TOUS),
        `${m} ${role}`,
      ).toBeNull();
      // Witness: the same module, published, links its principal video when it has one.
      const p = moduleParcours(m).videos.find((x) => x.role === 'principale');
      if (p) expect(lienVideo(m, { videoId: p.vimeoId, debutMs: 60_000 }, TOUS)).not.toBeNull();
    }
  });

  it('un module non publie : aucun lien, meme pour sa video principale', () => {
    const autre = ORDRE.find(
      (id) => id !== M1 && moduleParcours(id).videos.some((v) => v.role === 'principale'),
    )!;
    const v = moduleParcours(autre).videos.find((x) => x.role === 'principale')!;
    const a = { videoId: v.vimeoId, debutMs: 60_000 };
    expect(lienVideo(autre, a, TOUS)).toBe(`/formation/video/${autre}?v=${v.vimeoId}&a=60`);
    expect(lienVideo(autre, a, publication([M1]))).toBeNull();
  });

  it('au-dela de sa duree, negative ou illisible : aucun lien ; sa derniere seconde, oui', () => {
    const fin = principale.dureeSec;
    expect(lienVideo(M1, ancre(fin * 1000 + 999))).toBe(adresse(fin));
    expect(lienVideo(M1, ancre((fin + 1) * 1000))).toBeNull();
    expect(lienVideo(M1, ancre(-1))).toBeNull();
    expect(lienVideo(M1, ancre(Number.NaN))).toBeNull();
  });

  it('videoDuModule : sa duree affichee, et le numero de sa cle porte par la video elle-meme', () => {
    expect(videoDuModule(M1, principale.vimeoId)).toEqual({
      vimeoId: principale.vimeoId,
      cle: principale.cle,
      duree: dureeAffichee(principale.dureeSec),
      dureeSec: principale.dureeSec,
    });
    expect(videoDuModule(M1, 'video-fictive')).toBeNull();
  });
});
