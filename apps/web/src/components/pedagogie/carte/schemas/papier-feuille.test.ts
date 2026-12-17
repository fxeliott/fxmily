import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/** The drawings of module 1 on paper, what their sheet alone decides. */
const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
  'utf8',
);

/** The rules of every block of this condition, in the order of the sheet: each selector on one line, and its body. */
function reglesSous(condition: string): (readonly [string, string])[] {
  const blocs: string[] = [];
  for (let i = CSS.indexOf(`${condition} {`); i >= 0; i = CSS.indexOf(`${condition} {`, i + 1)) {
    const debut = CSS.indexOf('{', i) + 1;
    let fin = debut;
    for (let dans = 1; dans > 0 && fin < CSS.length; fin++)
      dans += CSS[fin] === '{' ? 1 : CSS[fin] === '}' ? -1 : 0;
    blocs.push(CSS.slice(debut, fin - 1));
  }
  return blocs.flatMap((b) =>
    [...b.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
      ([, s, r]) => [s!.trim().replace(/\s+/g, ' '), r!] as const,
    ),
  );
}
const PAPIER = reglesSous('@media print');
const SANS_SCRIPT = reglesSous('@media (scripting: none)');
/** The names a selector is made of. */
const noms = (selecteur: string) => selecteur.split(/[ ,()>]+/);
const corps = (regles: typeof PAPIER, selecteur: RegExp) =>
  regles
    .filter(([s]) => selecteur.test(s))
    .map(([, r]) => r)
    .join('');

describe('les dessins du module 1 sur le papier', () => {
  it('un dessin reste sur une page, avec son titre et ses mots : les neuf sont nommes', () => {
    const entiers = PAPIER.filter(([s, r]) => /figure/.test(s) && /break-inside: avoid/.test(r))
      .map(([s]) => s)
      .join();
    for (const id of [
      'deux-facons-de-juger-une-perte',
      'cinq-profils',
      'analogie-carte-3',
      'la-chaine-du-besoin',
      'placement-ou-trading',
      'celui-qui-a-analyse-et-toi',
      'fait-carte-6',
      'quatre-cases',
      'ce-qui-peut-partir',
    ])
      expect(entiers).toContain(`[data-schema='${id}']`);
  });

  it('ce qu il a decide garde son bleu : les reperes, les niveaux et les champs', () => {
    const gardes = PAPIER.filter(([, r]) => /[^-]print-color-adjust: exact/.test(r)).flatMap(
      ([s]) => noms(s),
    );
    for (const s of [
      '.fx-juger-marche',
      '.fx-juger-racine-point',
      '.fx-juger-rang::before',
      '.fx-juger-rang::after',
      '.fx-reunions-point',
      '.fx-chaine-marque',
      '.fx-arene-point',
      '.fx-arene-bout',
      '.fx-recul-champ',
      '.fx-recul-qui::before',
      '.fx-partir-reste::before',
    ])
      expect(gardes).toContain(s);
  });

  it('aucune boite de texte ne garde son fond : il s imprimerait en bande grise', () => {
    const gardes = PAPIER.filter(([, r]) => /print-color-adjust: exact/.test(r)).map(([s]) => s);
    expect(gardes.length).toBeGreaterThan(0);
    for (const s of gardes)
      expect([
        s,
        /\.fx-recul-(?:texte|quoi|temps|plan|scenes)|\.fx-recul-qui(?!::before)|\.fx-juger(?![-\w])|\.fx-carte-schema|figure|\*/.test(
          s,
        ),
      ]).toEqual([s, false]);
  });

  it('carte 1, la ligne bleue n est tenue par aucune aire de grille : elle perdrait sa place au changement de page', () => {
    const etroit =
      '@container fx-surface (width < 640px) {\n    [data-formation] .fx-juger-chemins';
    expect(CSS).toContain(etroit);
    const regles = PAPIER.filter(([s]) =>
      s.endsWith(".fx-juger-chemins > .fx-juger-ligne[data-ligne='juger']"),
    ).map(([, r]) => r);
    expect(regles).toHaveLength(2);
    // Narrow: a piece of the flow, in its row. Wide: held by the box of the paths.
    expect(regles[0]).toContain('position: relative');
    expect(regles[0]).toContain('inset: auto');
    expect(regles[0]).not.toMatch(/margin(?:-top|-bottom)?:/);
    expect(regles[1]).toContain('grid-area: auto');
    expect(regles[1]).toContain('left: calc(var(--fx-juger-x) - var(--fx-juger-air))');
    // As tall as on a screen: from the loss down to the first mark of its column.
    expect(corps(PAPIER, /fx-juger-ligne\[data-ligne='juger'\] > svg$/)).toContain(
      'height: calc(100% + var(--fx-juger-descente) + var(--fx-juger-tete-y))',
    );
    expect(corps(PAPIER, /> \.fx-juger-chemin\[data-chemin='exterieur'\]$/)).toContain('1 / 1');
    expect(corps(PAPIER, /> \.fx-juger-chemin\[data-chemin='decision'\]$/)).toContain('2 / 1');
  });

  it('carte 5, le repere du prix a une place, pas un deplacement qui se perd au changement de page', () => {
    const porte = corps(PAPIER, /fx-recul-temps [^ ]*champ [^ ]*porte$/);
    expect(porte).toContain('top: var(--fx-recul-y, var(--fx-recul-fin))');
    expect(porte).toContain('transform: none');
    expect(corps(PAPIER, /champ.data-cote='copieur'. [^ ]*porte$/)).toContain(
      'top: var(--fx-recul-y-copie, var(--fx-recul-fin-copie))',
    );
  });

  it('la chaine n a aucun trait a ses joints : un fil d encre pleine qui entre dans le suivant, sans corps', () => {
    expect(corps(PAPIER, /\.fx-chaine-brin \.fx-chaine-voile$/)).toContain('display: none');
    expect(corps(PAPIER, /\.fx-chaine-brin \.fx-chaine-fil$/)).toContain('stroke-linecap: square');
    const encre = corps(PAPIER, /\.fx-chaine-brin stop$/);
    expect(encre).toContain('stop-opacity: 1');
    expect(encre).toContain(
      'color-mix(in srgb, var(--fx-t1) var(--fx-chaine-e), var(--fx-sur-remplir))',
    );
  });

  it('l image est celle du theme clair, quel que soit le theme ou il lit', () => {
    for (const boite of ['.fx-station-vignette', '.fx-plaque', '.fx-moment']) {
      const de = (theme: string) =>
        PAPIER.filter(
          ([s]) => s.includes(boite) && s.endsWith(`> .fx-illu > img.fx-illu-${theme}`),
        ).map(([, r]) => r.trim());
      expect(de('clair')).toEqual(['display: block;']);
      expect(de('sombre')).toEqual(['display: none;']);
    }
  });

  it('aucun bouton qui ne peut rien : ni sur le papier, ni sans script', () => {
    const rien = (regles: typeof PAPIER, s: string) =>
      regles.some(([sel, r]) => noms(sel).includes(s) && r.trim() === 'display: none;');
    expect(rien(PAPIER, '.fx-chaine-pied')).toBe(true);
    expect(rien(PAPIER, '.fx-carte-schema-pied[data-rejouer]')).toBe(true);
    expect(rien(SANS_SCRIPT, '.fx-chaine-pied')).toBe(true);
  });

  it('la feuille ne declare plus le jeton des pointilles, que rien ne lit', () => {
    expect(CSS).not.toContain('--fx-pointille');
  });
});
