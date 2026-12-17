import { describe, expect, it } from 'vitest';

import {
  approfondissements,
  blocs,
  INTERACTIFS,
  mesurerCours,
  mesurerHorsVideo,
} from '../../../../../../scripts/pedagogie/couverture-cours.mjs';

import { assembler, CHOIX_NEUTRE, LeconSchema, lireCarte, TYPES_BLOC } from './schema';

// What goes further than the trunk of a card: one block, the same for every member. Fictive card, no word of a real one.
const carte = (bloc: string) =>
  `---\nmodule: comprehension-de-marche\n---\nUn paragraphe fictif.\n\n${bloc}\n`;
const lire = (bloc: string) =>
  LeconSchema.safeParse({
    module: 'comprehension-de-marche',
    carte: 'carte-fictive',
    videoId: '100000001',
    premiereDuModule: true,
    objectif: 'comprehension-de-marche.situer-le-contexte',
    notions: ['comprehension-de-marche.notion-fictive'],
    noeuds: lireCarte(carte(bloc)),
  });
const messages = (bloc: string) => {
  const r = lire(bloc);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('bloc approfondir', () => {
  it('est un type de bloc, jamais un exercice, lu pareil par les deux lecteurs', () => {
    expect(TYPES_BLOC as readonly string[]).toContain('approfondir');
    expect(INTERACTIFS).not.toContain('approfondir');
    const texte = carte('::: approfondir\nUne etude fictive.\n:::');
    expect(lireCarte(texte)[1]).toEqual({
      nature: 'bloc',
      bloc: { type: 'approfondir', attributs: {}, texte: 'Une etude fictive.' },
    });
    expect(blocs(texte)).toEqual({ approfondir: 1 });
    expect(approfondissements(texte).map((p) => p.mots)).toEqual([3]);
  });

  it('reste dans ce que chaque membre recoit, quel que soit son choix', () => {
    const r = lire('::: approfondir\nUne etude fictive.\n:::');
    expect(r.success).toBe(true);
    if (!r.success) return;
    for (const choix of [
      CHOIX_NEUTRE,
      { ouverture: 'b' as const, blocsPourquoi: false, omission: true },
    ])
      expect(assembler(r.data, choix)).toHaveLength(2);
  });

  it('un attribut ou un texte vide refuse la carte, et aucun bloc ne s y range', () => {
    expect(messages('::: approfondir notion=une-notion\nUne etude fictive.\n:::')).toEqual([
      'attribut d approfondissement inconnu',
    ]);
    expect(messages('::: approfondir\n\n:::')).toEqual(['approfondissement vide']);
    expect(() =>
      lireCarte(carte('::: approfondir\n::: question-libre id=x\nUne question.\n:::\n:::')),
    ).toThrow('bloc imbrique');
  });
});

describe('la mesure du cours et ce qui va plus loin', () => {
  const mots = (n: number, m: string) => Array.from({ length: n }, (_, i) => `${m}${i}`).join(' ');
  const transcript = `${mots(60, 'parole')} ${mots(60, 'suite')}`;
  const minutes = `[00:00] ${mots(60, 'parole')}\n\n[00:30] ${mots(60, 'suite')}\n`;
  const cours = (tronc: number, pli: number) =>
    `---\nmodule: comprehension-de-marche\nvideoId: 100000001\n---\n${mots(tronc, 'tronc')} [100000001 00:00] [100000001 00:30]\n\n` +
    (pli > 0 ? `::: approfondir\n${mots(pli, 'etude')}\n:::\n\n` : '') +
    '::: question-libre id=une-question\nUne question fictive ?\n:::\n';
  const mesure = (tronc: number, pli: number) =>
    mesurerCours({ cours: cours(tronc, pli), minutes, transcript, id: '100000001' });
  const refus = (m: { motifs: string[] }, debut: string) =>
    m.motifs.filter((x) => x.startsWith(debut));

  it('les mots replies ne comptent pas dans la part du chapitre', () => {
    expect(mesure(40, 15).texteVisible).toBe(mesure(40, 0).texteVisible);
    expect(mesure(55, 0).texteVisible).toBeGreaterThan(mesure(40, 0).texteVisible);
  });

  it('au-dela de la moitie du tronc, ils sont refuses', () => {
    expect(refus(mesure(40, 20), 'approfondir')).toEqual([]);
    expect(refus(mesure(40, 40), 'approfondir')).toHaveLength(1);
  });

  describe('trois seuils se jugent sur le tronc seul, un pli ne les rend jamais verts', () => {
    const V = '100000001';
    const parole = `${mots(200, 'parole')} ${mots(200, 'suite')}`;
    const deuxMinutes = `[00:00] ${mots(200, 'parole')}\n\n[00:30] ${mots(200, 'suite')}\n`;
    const avec = (tronc: string, pli: string) =>
      `---\nmodule: comprehension-de-marche\nvideoId: ${V}\n---\n${tronc}\n\n` +
      (pli ? `::: approfondir\n${pli}\n:::\n\n` : '') +
      '::: question-libre id=une-question\nUne question fictive ?\n:::\n';
    const juger = (tronc: string, pli = '') =>
      mesurerCours({ cours: avec(tronc, pli), minutes: deuxMinutes, transcript: parole, id: V });
    const horsVideo = (tronc: string, pli = '') =>
      mesurerHorsVideo({ cours: avec(tronc, pli), transcript: parole });
    const ancres = `[${V} 00:00] [${V} 00:30]`;

    it('les citations : des mots replies ne font pas baisser leur part', () => {
      const tronc = `${mots(90, 'tronc')} [${V} 00:00] « ${mots(10, 'cite')} » [${V} 00:30]`;
      const seule = juger(tronc).partCitations;
      expect(refus(juger(tronc), 'part-citations')).toHaveLength(1);
      expect(juger(tronc, mots(45, 'pli')).partCitations).toBe(seule);
      expect(refus(juger(tronc, mots(45, 'pli')), 'part-citations')).toHaveLength(1);
      expect(refus(horsVideo(tronc, mots(45, 'pli')), 'part-citations')).toHaveLength(1);
    });

    it('les citations : celles d un pli comptent aussi, sur la carte entiere', () => {
      const pli = `${mots(20, 'pli')} [${V} 00:00] « ${mots(25, 'cite')} »`;
      expect(refus(juger(`${mots(90, 'tronc')} ${ancres}`, pli), 'part-citations')).toHaveLength(1);
    });

    it('la couverture : une minute citee dans un pli seulement ne couvre rien', () => {
      const tronc = `${mots(90, 'tronc')} [${V} 00:00]`;
      const replie = `${mots(20, 'pli')} [${V} 00:30]`;
      expect(juger(tronc).couverture).toBe(50);
      expect(juger(tronc, replie).couverture).toBe(50);
      expect(refus(juger(tronc, replie), 'couverture')).toHaveLength(1);
      expect(juger(`${tronc} [${V} 00:30]`, mots(20, 'pli')).couverture).toBe(100);
    });

    it('la reprise de la video : des mots neufs replies ne la font pas baisser', () => {
      const tronc = `${mots(90, 'tronc')} ${mots(24, 'parole')} ${ancres}`;
      expect(refus(juger(tronc), 'recouvrement')).toHaveLength(1);
      expect(refus(juger(tronc, mots(55, 'pli')), 'recouvrement')).toHaveLength(1);
      expect(refus(horsVideo(tronc, mots(55, 'pli')), 'recouvrement')).toHaveLength(1);
    });

    it('la reprise de la video : celle d un pli compte aussi, sur la carte entiere', () => {
      expect(
        refus(juger(`${mots(90, 'tronc')} ${ancres}`, mots(40, 'parole')), 'recouvrement'),
      ).toHaveLength(1);
    });

    it('une carte qui n est qu un pli ne se mesure pas', () => {
      expect(() =>
        mesurerCours({
          cours: `---\nmodule: comprehension-de-marche\nvideoId: ${V}\n---\n::: approfondir\n${mots(40, 'pli')}\n:::\n`,
          minutes: deuxMinutes,
          transcript: parole,
          id: V,
        }),
      ).toThrow('tronc sans texte visible');
    });
  });

  it('une carte sans video a le meme compte : son tronc sous son plafond, ses plis sous leur moitie', () => {
    const hors = (tronc: number, pli: number) =>
      mesurerHorsVideo({ cours: cours(tronc, pli), transcript });
    expect(refus(hors(440, 120), 'mots-visibles')).toEqual([]);
    expect(refus(hors(460, 0), 'mots-visibles')).toHaveLength(1);
    expect(refus(hors(200, 150), 'approfondir')).toHaveLength(1);
  });
});
