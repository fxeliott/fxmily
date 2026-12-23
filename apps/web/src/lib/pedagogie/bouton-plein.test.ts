import { describe, expect, it } from 'vitest';

import { boutonPlein, type EcranDuModule } from '@/lib/pedagogie/bouton-plein';

// The order is written here from the product decision's words, never from
// the code.
// (0) a screen held waits for its « Continuer », the first in the order of the code ; (a) the gate open ; (b) his
// return due, then the question before the video, then the before-test ; (c) a video to watch ; (d) the video playing, its declaration ;
// (e) the open step's own gesture.
const ECRANS = ['porte', 'auto-evaluation', 'question-libre'] as const;
const ETAPES = [null, 'auto-evaluation', 'question-libre', 'lien'] as const;

const VIDE: EcranDuModule = {
  attendent: [],
  porteOuverte: false,
  seance: false,
  questionAvant: false,
  avantTest: false,
  aRegarder: false,
  declaration: false,
  etape: null,
};

/** The oracle: the list of every candidate the screen shows, strongest first ; the filled one is the head. */
function oracle(e: EcranDuModule): string | null {
  const candidats = [
    ...ECRANS.filter((x) => e.attendent.includes(x)).map((x) => `continuer:${x}`),
    ...(e.porteOuverte ? ['valider'] : []),
    ...(e.seance ? ['seance'] : []),
    ...(e.questionAvant ? ['question-avant'] : []),
    ...(e.avantTest ? ['avant-test'] : []),
    ...(e.aRegarder ? ['regarder'] : []),
    ...(e.declaration ? ['declaration'] : []),
    ...(e.etape ? [`etape:${e.etape}`] : []),
  ];
  return candidats[0] ?? null;
}

/** Every subset of the held screens, each given in the reverse of the code's order (the order given never decides). */
const sousEnsembles = [0, 1, 2, 3, 4, 5, 6, 7].map((m) =>
  ECRANS.filter((_, i) => m & (1 << i)).reverse(),
);

describe('boutonPlein : une seule source decide du bouton plein', () => {
  it('table de verite complete : 8 x 2^6 x 4 etats, chacun rend la tete de la liste des candidats', () => {
    const etats: EcranDuModule[] = [];
    for (const attendent of sousEnsembles)
      for (let m = 0; m < 64; m++)
        for (const etape of ETAPES)
          etats.push({
            attendent,
            porteOuverte: Boolean(m & 1),
            seance: Boolean(m & 2),
            questionAvant: Boolean(m & 4),
            aRegarder: Boolean(m & 8),
            declaration: Boolean(m & 16),
            avantTest: Boolean(m & 32),
            etape,
          });
    expect(etats).toHaveLength(2048);
    const ecarts = etats.filter((e) => boutonPlein(e) !== oracle(e));
    expect(ecarts).toEqual([]);
  });

  it('chaque rang l emporte sur le suivant, et rien a l ecran ne rend aucun plein', () => {
    const tous: EcranDuModule = {
      attendent: ['question-libre', 'auto-evaluation', 'porte'],
      porteOuverte: true,
      seance: true,
      questionAvant: true,
      avantTest: true,
      aRegarder: true,
      declaration: true,
      etape: 'lien',
    };
    const retire = (e: EcranDuModule, k: keyof EcranDuModule): EcranDuModule => ({
      ...e,
      [k]: k === 'attendent' ? [] : k === 'etape' ? null : false,
    });
    const vus: (string | null)[] = [];
    let e = tous;
    for (const k of [
      'attendent',
      'porteOuverte',
      'seance',
      'questionAvant',
      'avantTest',
      'aRegarder',
      'declaration',
      'etape',
    ] as const) {
      vus.push(boutonPlein(e));
      e = retire(e, k);
    }
    vus.push(boutonPlein(e));
    expect(vus).toEqual([
      'continuer:porte',
      'valider',
      'seance',
      'question-avant',
      'avant-test',
      'regarder',
      'declaration',
      'etape:lien',
      null,
    ]);
    // Two screens held at once: the first in the code's order, whatever the order they were told in.
    expect(boutonPlein({ ...VIDE, attendent: ['question-libre', 'auto-evaluation'] })).toBe(
      'continuer:auto-evaluation',
    );
    expect(boutonPlein({ ...VIDE, etape: 'auto-evaluation' })).toBe('etape:auto-evaluation');
    expect(boutonPlein({ ...VIDE, etape: 'question-libre' })).toBe('etape:question-libre');
    expect(boutonPlein(VIDE)).toBeNull();
  });
});
