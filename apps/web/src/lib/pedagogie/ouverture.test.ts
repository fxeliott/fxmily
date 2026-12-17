import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));

import { empreinteEnonce } from './empreinte';
import type { Lecon } from './lecon/schema';
import { OBJECTIFS } from './objectifs';
import { ouvertureDuModule } from './ouverture';
import { moduleParcours } from './parcours';

/** L4C-3: the opening read in the served cards. Fictive cards and invented texts only. */
const M = 'independance-education' as const;
const VIDEO = moduleParcours(M).videos.find((v) => v.role === 'principale')!.vimeoId;
const OBJ = OBJECTIFS.filter((o) => o.module === M);

const bloc = (type: string, texte: string, attributs: Record<string, string> = {}) => ({
  nature: 'bloc',
  bloc: { type, attributs, texte },
});
const lecon = (carte: string, objectif: string, noeuds: unknown[], module: string = M): Lecon =>
  ({
    module,
    carte,
    videoId: VIDEO,
    premiereDuModule: false,
    objectif,
    notions: [],
    noeuds,
  }) as unknown as Lecon;

describe('ouverture du module', () => {
  it('les objectifs portes par les cartes servies, dans leur ordre, une fois chacun ; jamais ceux d un autre module', () => {
    const o = ouvertureDuModule(M, [
      lecon('c1', OBJ[1]!.id, []),
      lecon('c2', OBJ[0]!.id, []),
      lecon('c3', OBJ[1]!.id, []),
      lecon('c4', OBJ[2]!.id, [], 'prop-firms'),
    ]);
    expect(o.objectifs).toEqual([OBJ[1]!.texte, OBJ[0]!.texte]);
    expect(o.objectifs).not.toContain(OBJ[1]!.contenu);
  });

  it('la phrase citee : la premiere dont la source est une video principale du module, avec sa minute', () => {
    const o = ouvertureDuModule(M, [
      lecon('c1', OBJ[0]!.id, [bloc('citation', 'Sans source inventee.')]),
      lecon('c2', OBJ[0]!.id, [bloc('citation', '[1000000009 1:00] Autre video inventee.')]),
      lecon('c3', OBJ[0]!.id, [bloc('citation', `[${VIDEO} 3:12] Phrase inventee.`)]),
      lecon('c4', OBJ[0]!.id, [bloc('citation', `[${VIDEO} 5:00] Seconde inventee.`)]),
    ]);
    expect(o.citation).toEqual({ parole: 'Phrase inventee.', videoId: VIDEO, temps: '3:12' });
  });

  it('la question avant : sa cle, son enonce, son empreinte calculee comme l action ; ni apres ni carte', () => {
    const o = ouvertureDuModule(M, [
      lecon('c1', OBJ[0]!.id, [
        bloc('question-libre', 'Apres inventee ?', { id: 'question-fictive', moment: 'apres' }),
        bloc('question-libre', 'Production inventee ?', { id: 'production-fictive' }),
      ]),
      lecon('c2', OBJ[0]!.id, [
        bloc('question-libre', 'Avant inventee ?', { id: 'question-fictive', moment: 'avant' }),
      ]),
    ]);
    expect(o.avant).toEqual({
      questionKey: `${M}.question-fictive`,
      enonce: 'Avant inventee ?',
      enonceVu: empreinteEnonce('Avant inventee ?'),
    });
  });

  it('une question avant que l action refuserait n est jamais montree : sans id, ou vide une fois nettoyee', () => {
    const o = ouvertureDuModule(M, [
      lecon('c1', OBJ[0]!.id, [
        bloc('question-libre', 'Sans id inventee ?', { moment: 'avant' }),
        bloc('question-libre', '   ', { id: 'vide-fictive', moment: 'avant' }),
      ]),
    ]);
    expect(o.avant).toBeNull();
  });

  it('des cartes qui ne portent rien : aucune ouverture', () => {
    expect(ouvertureDuModule(M, [lecon('c1', 'objectif-inconnu', [])])).toEqual({
      objectifs: [],
      citation: null,
      avant: null,
    });
  });
});
