import { describe, expect, it } from 'vitest';

import { lireCarte } from './lecon/schema';
import { MODULES, moduleParcours, type ModuleId, type Publication } from './parcours';
import { liensReplay, replayDuModule, videoDuModule } from './vue-parcours';

/**
 * Where a passage to see again leads. The videos are read from the path itself, never written here.
 */
const TOUS: Publication = new Set(MODULES);
const MODULE = MODULES.find((id) =>
  moduleParcours(id).videos.some((v) => v.role === 'satellite'),
)! as ModuleId;
const replay = moduleParcours(MODULE).videos.find((v) => v.role === 'satellite')!;
const principale = moduleParcours(MODULE).videos.find((v) => v.role === 'principale')!;
/** The replays of the other modules: none of them is his to see here. */
const AILLEURS = MODULES.filter((id) => id !== MODULE).flatMap((id) =>
  moduleParcours(id).videos.filter((v) => v.role === 'satellite'),
);
const passage = (attributs: string) =>
  lireCarte(`Un texte fictif.\n\n::: lien-replay ${attributs}\nCompare.\n:::\n`);
const liens = (attributs: string, p: Publication = TOUS) =>
  liensReplay(MODULE, passage(attributs), p);
const adresse = (a: number, v = replay) => `/formation/video/${MODULE}?v=${v.vimeoId}&a=${a}`;

describe('liensReplay : un passage a revoir mene a sa minute', () => {
  it('le replay joint au module : sa page a la seconde du debut, sous le rang de son bloc', () => {
    expect(liens(`video=${replay.vimeoId} debut=09:43 fin=16:39`)).toEqual({ 1: adresse(583) });
    expect(liens(`video=${replay.vimeoId} debut=0:09:43 fin=0:16:39`)).toEqual({ 1: adresse(583) });
  });

  it('une video de cours du module y mene aussi', () => {
    expect(liens(`video=${principale.vimeoId} debut=00:05 fin=00:09`)).toEqual({
      1: adresse(5, principale),
    });
  });

  it('un module non publie, une video d ailleurs, un debut absent, mal ecrit ou apres la fin : aucun lien', () => {
    expect(liens(`video=${replay.vimeoId} debut=09:43`, new Set())).toEqual({});
    expect(liens('video=900000001 debut=09:43')).toEqual({});
    expect(liens(`video=${replay.vimeoId}`)).toEqual({});
    expect(liens(`video=${replay.vimeoId} debut=583`)).toEqual({});
    expect(liens(`video=${replay.vimeoId} debut=9:59:59`)).toEqual({});
  });

  it('un autre bloc qui porte les memes attributs n est pas un passage a revoir', () => {
    const noeuds = lireCarte(`::: piege video=${replay.vimeoId} debut=09:43\nUn texte.\n:::\n`);
    expect(liensReplay(MODULE, noeuds, TOUS)).toEqual({});
  });

  it('le replay d un autre module n est ni celui de ce module, ni un lien de ses cartes', () => {
    expect(AILLEURS.length > 0).toBe(true);
    for (const v of AILLEURS) {
      expect(replayDuModule(MODULE, v.vimeoId)).toBeNull();
      expect(liens(`video=${v.vimeoId} debut=00:05`)).toEqual({});
    }
  });

  it('un replay n est jamais une video du parcours, ni une video archivee un replay', () => {
    expect(videoDuModule(MODULE, replay.vimeoId)).toBeNull();
    expect(replayDuModule(MODULE, replay.vimeoId)?.cle).toBe(replay.cle);
    expect(replayDuModule(MODULE, principale.vimeoId)).toBeNull();
    for (const id of MODULES)
      for (const v of moduleParcours(id).videos.filter((x) => x.role === 'archivee'))
        expect(replayDuModule(id, v.vimeoId)).toBeNull();
  });
});
