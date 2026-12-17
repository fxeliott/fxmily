import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The entry seen (kind `unite_deverrouillee`) has ONE writer,
 * `commencerFormationAction`, at the gesture "Commencer", never a render. This sweep reads the source:
 * no file under `app/` or `components/` other than the actions file names the kind. It is a string
 * sweep: a writer that built the name from pieces would pass it.
 * Left to the entry screen and its pages: the red "two renders, zero row" and its mutant
 * "a write at render", which need a page to render.
 */
const SRC = fileURLToPath(new URL('../../', import.meta.url));
const ACTIONS = 'app/(pedagogie)/formation/actions.ts';

const fichiers = (dir: string): string[] =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return fichiers(p);
        return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
      })
    : [];

/** The sources under `app/` and `components/` that name the kind, relative to `src/`, with `/`. */
const ecrivains = (): string[] =>
  ['app', 'components']
    .flatMap((racine) => fichiers(path.join(SRC, racine)))
    .filter((f) => fs.readFileSync(f, 'utf8').includes('unite_deverrouillee'))
    .map((f) => path.relative(SRC, f).split(path.sep).join('/'));

/**
 * The entry screen: the gesture « Commencer » hands its event to the one writer, so
 * it names the kind too. The list of the files that name it is CLOSED: the writer and this gesture,
 * nothing else ; that the gesture calls the writer only on a click, never at a render, is proven by
 * behaviour in `components/pedagogie/entree-commencer.test.tsx` (two renders, zero call).
 */
const GESTE = 'components/pedagogie/entree-commencer.tsx';
// The two buttons of « Avant de commencer » start the formation as « Commencer » does,
// through its one writer: a second caller, named here, never a second writer.
const AVANT = 'app/(pedagogie)/formation/avant-de-commencer/actions.ts';

describe('un seul ecrivain de l entree vue (L1b, 4)', () => {
  it('le balayage voit l ecrivain d aujourd hui, le fichier des actions (temoin)', () => {
    expect(ecrivains()).toContain(ACTIONS);
  });

  it('sous app/ et components/, seuls l ecrivain et le geste Commencer nomment unite_deverrouillee', () => {
    expect(ecrivains()).toContain(AVANT);
    expect(ecrivains().filter((f) => f !== ACTIONS && f !== GESTE && f !== AVANT)).toEqual([]);
  });

  it('seul le geste Commencer appelle l ecrivain', () => {
    const appelants = ['app', 'components']
      .flatMap((racine) => fichiers(path.join(SRC, racine)))
      .filter((f) => fs.readFileSync(f, 'utf8').includes('commencerFormationAction'))
      .map((f) => path.relative(SRC, f).split(path.sep).join('/'))
      .filter((f) => f !== ACTIONS);
    expect([...appelants].sort()).toEqual([AVANT, GESTE].sort());
  });

  // The gesture takes its key as a prop, so any page could
  // render it without naming the kind nor the action; the one screen allowed to import it is the
  // formation home, the screen that shows the risk statement.
  it('seule la page d accueil de la formation importe le geste Commencer', () => {
    const importeurs = ['app', 'components']
      .flatMap((racine) => fichiers(path.join(SRC, racine)))
      .filter((f) => /['"][^'"]*\/entree-commencer['"]/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(SRC, f).split(path.sep).join('/'));
    expect(importeurs).toEqual(['app/(pedagogie)/formation/page.tsx']);
  });
});
