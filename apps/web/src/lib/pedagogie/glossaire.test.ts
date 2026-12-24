import { describe, expect, it } from 'vitest';

import { COPY, type CleCopy } from './copy';
import { fautesDesMots, motsDans, motsDesVues, MOTS_DU_METIER } from './glossaire';
import { lireCarte } from './lecon/schema';
import { lireScene } from './scene';
import { carteDEssai } from './scene.test-aide';

/** Fictitious cards: a gardener who meets the words of the trade. */
const m = (id: string, ...l: string[]) => `::: moment id=${id}\n${l.join('\n')}\n:::`;
const lue = (donnees: object, ...moments: string[]) => {
  const { scene, fautes } = lireScene(
    lireCarte(
      carteDEssai(
        [
          `::: scene acteur=essai\nUn jardin.\n@donnees ${JSON.stringify(donnees)}\n:::`,
          ...moments,
          m('ecrit', '# Écris-la.'),
          '::: question-libre id=ta-regle\nQuelle règle ?\n:::',
        ].join('\n\n'),
      ),
    ),
  );
  expect(fautes).toEqual([]);
  return scene!;
};

describe('les mots du metier', () => {
  it('se lisent au singulier, au pluriel, apres une apostrophe ; jamais dans un autre mot', () => {
    expect(motsDans("L'entrée, tes Stops, deux signaux. Une mèche.")).toEqual([
      'entrée',
      'stop',
      'signal',
      'mèche',
    ]);
    expect(motsDans('Le trading directement stoppé, une allotropie, positionné, entrer.')).toEqual(
      [],
    );
  });

  it('chacun a son explication, courte, et sans un autre mot jamais explique', () => {
    const cles = Object.keys(COPY).filter((k) => k.startsWith('mot.'));
    expect(cles).toHaveLength(Object.keys(MOTS_DU_METIER).length);
    for (const k of cles) {
      const phrases = COPY[k as CleCopy].split(/(?<=[.!?])\s+/);
      for (const p of phrases) expect(p.split(/\s+/).length, p).toBeLessThanOrEqual(25);
    }
  });
});

describe('la premiere fois qu une carte ecrit un mot', () => {
  it('il se touche la ou il se lit ; dans un bouton ou une raison, il est nomme dessous ; ensuite, plus rien', () => {
    const s = lue(
      {},
      m('un', '# Ton stop', 'Ton stop et ton trade.', '@source Un direct.'),
      m(
        'deux',
        '# Quel lot ?',
        '@option Un trade | **Non.** Ton risque.',
        '@juste Rien | **Oui.**',
      ),
      m(
        'trois',
        '# Ton lot',
        '@pas a',
        '@touche Un signal',
        '@touche Rien',
        '@pas b',
        '@sur Une position',
      ),
    );
    const v = motsDesVues(s.moments);
    expect(v.get('un')).toEqual({ ou: { dit: ['stop', 'trade'], source: ['direct'] }, noms: [] });
    expect(v.get('deux')).toEqual({ ou: { titre: ['lot'] }, noms: ['risque'] });
    expect(v.get('a')).toEqual({ ou: {}, noms: ['signal'] });
    expect(v.get('b')).toEqual({ ou: { sur: ['position'] }, noms: [] });
  });

  it('une ligne dite pour certaines reponses seulement ne suffit pas : le mot est nomme', () => {
    const s = lue(
      {},
      m('un', '# Quoi ?', '@touche A', '@touche B'),
      m('deux', '# Et ?', '[un 1] Ton stop.'),
    );
    expect(motsDesVues(s.moments).get('deux')).toEqual({ ou: {}, noms: ['stop'] });
  });
});

describe('le refus', () => {
  it('un mot que seule la scene ecrit, sans explication, est refuse par son nom ; annonce, il passe', () => {
    const noms = (n: unknown, ...l: string[]) => ({
      ...lue({}, m('un', '# Le jardin', ...l)),
      donnees: { noms: n },
    });
    const muet = noms(['Une mèche', { x: 'Ton courtier' }]);
    expect(fautesDesMots(muet).join('\n')).toMatch(/« mèche »[\s\S]*« courtier »/);
    const dit = noms(['Une mèche'], '@mots mèche');
    expect(fautesDesMots(dit)).toEqual([]);
  });

  it('un mot ecrit pour un moment et explique apres lui est refuse', () => {
    const etats = { un: { nom: 'Ton stop' }, deux: {}, ecrit: {} };
    const avec = (...l: string[]) => ({ ...lue({}, ...l), donnees: { etats } });
    const tard = avec(m('un', '# Le jardin'), m('deux', '# Et ton stop ?'));
    expect(fautesDesMots(tard).join()).toContain('au moment un');
    const tot = avec(m('un', '# Et ton stop ?'), m('deux', '# Le jardin'));
    expect(fautesDesMots(tot)).toEqual([]);
  });

  it('un nom que le glossaire ne connait pas', () => {
    expect(fautesDesMots(lue({}, m('un', '# Le jardin', '@mots arrosoir')))).toEqual([
      'moment un : mot inconnu : arrosoir',
    ]);
  });

  it('un signal se definit sans contredire la carte 4 : celui qui le suit decide', () => {
    expect(COPY['mot.signal']).toContain("c'est toi qui décides");
    expect(COPY['mot.signal']).not.toMatch(/autre a décidé|quand sortir/);
  });
});
