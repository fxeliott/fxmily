import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const lire = (f: string) =>
  readFileSync(path.join(import.meta.dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const FEUILLES = ['formation-fin.css', 'formation/maitrises/maitrises-scene.css'];

/** The selectors that hold a `:has()` inside another: a browser drops the whole rule, and says nothing. */
function imbriques(css: string): readonly string[] {
  return css.match(/[^{}]*\{/g)!.filter((s) => {
    for (let i = s.indexOf(':has('); i >= 0; i = s.indexOf(':has(', i + 1)) {
      let [fond, j] = [1, i + 5];
      for (; fond > 0 && j < s.length; j++) fond += s[j] === '(' ? 1 : s[j] === ')' ? -1 : 0;
      if (s.slice(i + 5, j).includes(':has(')) return true;
    }
    return false;
  });
}

describe('the sheets of the end and of the masteries', () => {
  it('no :has() inside a :has(): « Changer » stood on the button that sends, its rule dropped without a word', () => {
    expect(imbriques('.a:has(.b:not(:has(.c))) { x: y }')).toHaveLength(1);
    expect(imbriques('.a:has(.b):has(.c) { x: y }')).toHaveLength(0);
    for (const f of FEUILLES) expect(imbriques(lire(f))).toEqual([]);
  });

  it('his fields never go under 16 px: below, a phone zooms on them and the arch is lost', () => {
    const regle = /\.fx-fin-phrase, \.fx-question-zone\) \{([^}]*)\}/.exec(
      lire('formation-fin.css'),
    )![1]!;
    expect(regle).toMatch(/font-size: max\(16px,/);
  });

  it('a closed room is put away: the rule that hides it weighs at least as much as the one that unwraps it, and comes later', () => {
    // Classes, attributes and pseudo-classes only: `:is()` and `:not()` weigh as their heaviest argument.
    const parts = (s: string): string[] => {
      const r: string[] = [''];
      let fond = 0;
      for (const c of s) {
        if (c === '(') fond++;
        if (c === ')') fond--;
        if (c === ',' && fond === 0) r.push('');
        else r[r.length - 1] += c;
      }
      return r;
    };
    const poids = (s: string): number => {
      const m = /:(?:is|not)\(/.exec(s);
      if (!m) return s.match(/\.[\w-]+|\[[^\]]*\]/g)?.length ?? 0;
      let [fond, j] = [1, m.index + m[0].length];
      const debut = j;
      for (; fond > 0; j++) fond += s[j] === '(' ? 1 : s[j] === ')' ? -1 : 0;
      const dedans = parts(s.slice(debut, j - 1)).map(poids);
      return poids(s.slice(0, m.index)) + Math.max(...dedans) + poids(s.slice(j));
    };
    expect(poids('.a:is(.b, .c .d[e]) .f')).toBe(5);
    expect(poids('.a:not([b]) > .c')).toBe(3);
    const css = lire('formation-fin.css');
    const deplie = /(\[data-formation\]\s*:is\([\s\S]*?\)\s*)\{\s*display: contents;/.exec(css)!;
    const range = /([^{};]*\.fx-auto-salle[^{}]*)\{\s*display: none;/.exec(css)!;
    expect(range.index).toBeGreaterThan(deplie.index);
    for (const s of parts(range[1]!))
      expect(poids(s), s.trim()).toBeGreaterThanOrEqual(poids(deplie[1]!));
  });
});
