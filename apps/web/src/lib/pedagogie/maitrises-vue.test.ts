import { describe, expect, it } from 'vitest';

import { COPY } from './copy';
import { FAMILLES } from './maitrises';
import { OBJECTIFS, VERBES_A_CAPTURE } from './objectifs';
import {
  attendSesCaptures,
  dateCourte,
  gainsDuMoment,
  nomDuGain,
  vueMaitrises,
  vueNiveau,
  type GainGarde,
} from './maitrises-vue';

/** Fictive gains only ; the visible text with its no-break spaces read as spaces. */
const mots = (s: string | null) => (s ?? '').replace(/\s+/g, ' ');
const g = (cle: string, iso: string): GainGarde => ({ cle, gagneLe: new Date(iso) });
const MAINTENANT = new Date('2026-03-01T12:00:00Z');
const INSTALLE = [
  g('palier:le-cadre:1', '2026-01-10T09:00:00Z'),
  g('palier:la-preparation:1', '2026-01-12T09:00:00Z'),
  g('niveau:installe', '2026-01-12T09:00:00Z'),
];
const TOUTES_I = [
  'le-cadre',
  'la-preparation',
  'le-risque-et-le-compte',
  'la-lecture-du-marche',
  'le-biais',
  'les-zones-et-l-entree',
  'le-plan-et-la-gestion',
  'la-correction',
].map((f) => g(`palier:${f}:1`, '2026-01-15T09:00:00Z'));

describe('dateCourte', () => {
  it('le jour et le mois, sans l annee quand c est celle de maintenant, avec sinon', () => {
    expect(dateCourte(new Date('2026-01-12T09:00:00Z'), MAINTENANT)).toBe('12 janv.');
    expect(dateCourte(new Date('2025-12-12T09:00:00Z'), MAINTENANT)).toBe('12 déc. 2025');
  });
  it('le jour de Paris, pas celui de Greenwich (23 h 30 UTC le 11 est le 12 a Paris)', () => {
    expect(dateCourte(new Date('2025-12-11T23:30:00Z'), new Date('2025-12-20T12:00:00Z'))).toBe(
      '12 déc.',
    );
  });
});

describe('vueNiveau', () => {
  it('aucun gain : Pas encore de niveau, aucune date, la prochaine etape nomme les deux familles', () => {
    const v = vueNiveau([], MAINTENANT);
    expect(v.nom).toBe(COPY['maitrises.niveau.aucun']);
    expect(v.atteint).toBe(false);
    expect(v.gagne).toBeNull();
    expect(mots(v.prochaine)).toBe(
      'Prochaine étape, Installé : il te reste 2 familles à acquérir (Le cadre, La préparation).',
    );
  });
  it('une seule famille manque : une famille, au singulier', () => {
    const v = vueNiveau([INSTALLE[0]!], MAINTENANT);
    expect(mots(v.prochaine)).toBe(
      'Prochaine étape, Installé : il te reste une famille à acquérir (La préparation).',
    );
  });
  it('Installe : son nom, sa date et sa preuve, puis ce qui reste a acquerir et a ancrer', () => {
    const v = vueNiveau(INSTALLE, MAINTENANT);
    expect(v.nom).toBe('Installé');
    expect(mots(v.gagne)).toBe('Gagné le 12 janv., par : les paliers que ce niveau demande.');
    expect(mots(v.prochaine)).toBe(
      'Prochaine étape, Lecteur de marché : il te reste 2 familles à acquérir (Le risque et le compte, La lecture du marché) et 2 familles à ancrer (Le cadre, La préparation).',
    );
  });
  it('les trois niveaux de la formation : aucune prochaine etape inventee', () => {
    const tous = [
      ...TOUTES_I,
      g('niveau:installe', '2026-01-15T09:00:00Z'),
      g('niveau:lecteur-de-marche', '2026-02-15T09:00:00Z'),
      g('niveau:redacteur-de-plans', '2026-02-16T09:00:00Z'),
    ];
    const v = vueNiveau(tous, MAINTENANT);
    expect(v.nom).toBe('Rédacteur de plans');
    expect(v.prochaine).toBeNull();
  });
  it('tous ses paliers sont la mais pas encore la ligne du niveau : rien de faux sur ce qui reste', () => {
    expect(vueNiveau(INSTALLE.slice(0, 2), MAINTENANT).prochaine).toBeNull();
  });
});

describe('vueMaitrises', () => {
  const vue = (gains: readonly GainGarde[], travailles: readonly string[] = []) =>
    vueMaitrises(gains, {
      maintenant: MAINTENANT,
      travailles: new Set(travailles),
      revisionsArretees: false,
    });

  it('la route : atteint, actuel, pas encore, puis 4 a 7 apres la formation, chacun en mots', () => {
    const r = vue([...INSTALLE]).route;
    expect(r.map((n) => n.etat)).toEqual([
      'actuel',
      'pas-encore',
      'pas-encore',
      'apres',
      'apres',
      'apres',
      'apres',
    ]);
    expect(mots(r[0]!.mots)).toBe('Ton niveau, atteint le 12 janv.');
    expect(r[1]!.mots).toBe('Pas encore');
    expect(r.slice(3).every((n) => n.mots === COPY['maitrises.palier.apres'])).toBe(true);
  });
  it('Redacteur sans Lecteur : Lecteur reste pas encore, Redacteur est le sien, Installe atteint', () => {
    const v = vue([
      ...TOUTES_I,
      g('palier:le-risque-et-le-compte:2', '2026-02-10T09:00:00Z'),
      g('palier:la-lecture-du-marche:2', '2026-02-10T09:00:00Z'),
      g('niveau:installe', '2026-01-15T09:00:00Z'),
      g('niveau:redacteur-de-plans', '2026-02-10T09:00:00Z'),
    ]);
    expect(v.route.slice(0, 3).map((n) => n.etat)).toEqual(['atteint', 'pas-encore', 'actuel']);
    expect(v.nom).toBe('Rédacteur de plans');
    expect(mots(v.prochaine)).toContain('Lecteur de marché');
  });
  it('une famille : son plus haut palier date, ou pas encore acquise si son module a ete travaille, sinon jamais', () => {
    const v = vue([...INSTALLE, g('palier:le-cadre:2', '2026-02-02T09:00:00Z')], ['prop-firms']);
    const parId = new Map(v.familles.map((f) => [f.id, f]));
    expect(parId.get('le-cadre')!.mots).toBe('Ancré le 2 févr.');
    expect(parId.get('la-preparation')!.mots).toBe('Acquis le 12 janv.');
    expect(parId.get('le-risque-et-le-compte')!.mots).toBe('Pas encore acquise');
    expect(parId.get('la-correction')!.mots).toBe('Pas encore travaillée');
    expect(mots(parId.get('la-preparation')!.points)).toBe(
      'Paliers : I gagné, II pas encore, demandé pour ta prochaine étape, III à V après la formation.',
    );
    // One objective of module 1 has no member text (objectifs.ts `texte`): it is left out, never an empty line.
    expect(parId.get('le-cadre')!.objectifs).toHaveLength(5);
    expect(parId.get('le-cadre')!.objectifs.every((o) => o.length > 0)).toBe(true);
  });
  it('les badges : gagne avec date et preuve, sinon Pas encore et ce qu il demande, jamais un compte', () => {
    const v = vue([g('badge:certitude-juste', '2026-01-20T09:00:00Z')]);
    const [certitude, erreur] = v.badges;
    expect(certitude!.gagne).toBe(true);
    expect(mots(certitude!.phrase)).toMatch(/^Gagné le 20 janv\., par : quand tu as dit/);
    expect(erreur!.gagne).toBe(false);
    expect(erreur!.phrase).toBe(`Pas encore. ${COPY['maitrises.badge.erreur-localisee.demande']}`);
  });
});

describe('une famille qui se prouve par une capture : aucune reponse ne la gagne aujourd hui', () => {
  // Derived here from the verbs, apart from the screen code.
  const A_CAPTURE = FAMILLES.filter((f) =>
    (f.objectifs as readonly string[]).some((id) => {
      const o = OBJECTIFS.find((x) => x.id === id);
      return o !== undefined && VERBES_A_CAPTURE.includes(o.verbe);
    }),
  ).map((f) => f.id);
  const AUTRES = FAMILLES.map((f) => f.id).filter((id) => !A_CAPTURE.includes(id));
  const LECTEUR = [
    g('palier:le-cadre:2', '2026-02-05T09:00:00Z'),
    g('palier:la-preparation:2', '2026-02-05T09:00:00Z'),
    g('palier:le-risque-et-le-compte:1', '2026-01-20T09:00:00Z'),
    g('palier:la-lecture-du-marche:1', '2026-01-20T09:00:00Z'),
    g('niveau:lecteur-de-marche', '2026-02-05T09:00:00Z'),
  ];
  // Everything an answer can win today: every other family at I, the risk and the reading anchored.
  const TOUT_LE_POSSIBLE = [
    ...INSTALLE,
    ...LECTEUR,
    ...AUTRES.map((f) => g(`palier:${f}:1`, '2026-01-20T09:00:00Z')),
    g('palier:le-risque-et-le-compte:2', '2026-02-20T09:00:00Z'),
    g('palier:la-lecture-du-marche:2', '2026-02-20T09:00:00Z'),
  ];
  /** The families a « il te reste » phrase counts, inside its parentheses. */
  const comptees = (s: string | null) =>
    [...mots(s).matchAll(/à (?:acquérir|ancrer) \(([^)]*)\)/g)].flatMap((m) => m[1]!.split(', '));

  it('le denominateur : derive des verbes a capture, au moins la famille des zones', () => {
    expect(A_CAPTURE).toContain('les-zones-et-l-entree');
    expect(A_CAPTURE.every((f) => attendSesCaptures(f))).toBe(true);
    expect(AUTRES.some((f) => attendSesCaptures(f))).toBe(false);
  });

  it('tout le possible gagne : la prochaine etape dit les captures, jamais il te reste', () => {
    expect(mots(vueNiveau(TOUT_LE_POSSIBLE, MAINTENANT).prochaine)).toBe(
      "Prochaine étape, Rédacteur de plans : la famille Les zones et l'entrée se gagne avec tes captures, quand elles arrivent dans la formation.",
    );
  });

  it('d autres familles restent : elles sont comptees, celle des captures est dite a part', () => {
    expect(mots(vueNiveau([...INSTALLE, ...LECTEUR], MAINTENANT).prochaine)).toBe(
      "Prochaine étape, Rédacteur de plans : il te reste 3 familles à acquérir (Le biais, Le plan et la gestion, La correction) et 2 familles à ancrer (Le risque et le compte, La lecture du marché), et la famille Les zones et l'entrée se gagne avec tes captures, quand elles arrivent dans la formation.",
    );
  });

  it.each([
    ['aucun gain', []],
    ['Installe', INSTALLE],
    ['Lecteur de marche', [...INSTALLE, ...LECTEUR]],
    ['tout le possible', TOUT_LE_POSSIBLE],
  ] as const)(
    '%s : aucune phrase ne presente comme atteignable un palier a capture',
    (_n, gains) => {
      const v = vueMaitrises(gains, {
        maintenant: MAINTENANT,
        travailles: new Set(['analyse-technique-et-gestion']),
        revisionsArretees: false,
      });
      for (const id of A_CAPTURE) {
        const f = v.familles.find((x) => x.id === id)!;
        expect(f.mots).toBe(COPY['maitrises.famille.capture']);
        const calcules = f.paliers.filter((p) => p.etat !== 'apres');
        expect(calcules.map((p) => p.mots)).toEqual(
          calcules.map(() => COPY['maitrises.palier.capture']),
        );
        expect(comptees(v.prochaine)).not.toContain(f.nom);
      }
      expect(v.route.find((n) => n.id === 'redacteur-de-plans')!.mots).toBe(
        COPY['maitrises.route.capture'],
      );
      expect(v.route.find((n) => n.id === 'installe')!.mots).not.toBe(
        COPY['maitrises.route.capture'],
      );
    },
  );
});

describe('nomDuGain et gainsDuMoment', () => {
  it('nomme un palier, un niveau, un badge ; une cle inconnue n est jamais montree', () => {
    expect(mots(nomDuGain('palier:le-cadre:1')!.nom)).toBe('Le cadre : palier Acquis');
    expect(nomDuGain('niveau:installe')!.nom).toBe('Niveau Installé');
    expect(nomDuGain('badge:regard-neuf')!.nom).toBe('Badge Regard neuf');
    expect(nomDuGain('palier:le-cadre:9')).toBeNull();
    expect(nomDuGain('palier:inconnue:1')).toBeNull();
    expect(nomDuGain('niveau:inconnu')).toBeNull();
    expect(nomDuGain('autre:x')).toBeNull();
  });
  it('les gains de sa derniere serie, bornes comprises ; aucun hors serie ; aucune serie, rien', () => {
    const serie = {
      debut: new Date('2026-01-12T09:00:00Z'),
      fin: new Date('2026-01-12T09:20:00Z'),
    };
    const gains = [
      g('palier:le-cadre:1', '2026-01-12T08:59:59Z'),
      g('palier:la-preparation:1', '2026-01-12T09:00:00Z'),
      g('niveau:installe', '2026-01-12T09:20:00Z'),
      g('badge:inconnu', '2026-01-12T09:10:00Z'),
      g('badge:certitude-juste', '2026-01-12T09:20:01Z'),
    ];
    expect(gainsDuMoment(gains, serie).map((x) => x.cle)).toEqual([
      'palier:la-preparation:1',
      'niveau:installe',
    ]);
    expect(gainsDuMoment(gains, null)).toEqual([]);
    expect(gainsDuMoment([], serie)).toEqual([]);
  });
});
