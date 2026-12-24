// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

import { Schema } from './trier';

/** Fictitious words only: no word of a real card. */
const LIGNES = [
  'Règle : Page fictive. Ce qui roule est rond.',
  'Cases : Rond ; Carré ; La page ne le dit pas ; Ovale',
  'Une bille. | Rond | Une bille roule.',
  'Un dé. | Carré | Un dé a six faces plates.',
  'Une étoile. | La page ne le dit pas | La page ne parle pas des étoiles.',
  'Un ballon. | Rond | Un ballon roule.',
];
const espaces = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ');

let maintenant = 1000;
beforeEach(() => {
  maintenant = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => maintenant);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const props = (lignes: readonly string[]) => ({
  id: 'trier',
  lignes,
  texte: lignes.join('\n'),
  attributs: { id: 'trier' },
  carte: 1,
  videoId: null,
});

const monter = (lignes: readonly string[] = LIGNES) => {
  const onGeste = vi.fn();
  const r = render(<Schema {...props(lignes)} onGeste={onGeste} />);
  const jeu = () => r.container.querySelector('.fx-trier-jeu') as HTMLElement;
  return {
    onGeste,
    racine: r.container,
    jeu,
    /** The one element on screen, never the others, hidden in the same place. */
    vue: () => jeu().querySelector('.fx-trier-pile:not(.fx-trier-reponse) > [data-vue]'),
    vues: () => jeu().querySelectorAll('.fx-trier-pile:not(.fx-trier-reponse) > [data-vue]').length,
    reponse: () => jeu().querySelector('.fx-trier-reponse > [data-vue]'),
    bouton: (nom: string) => within(jeu()).getByRole('button', { name: nom }),
    presser: (nom: string, ms = 1000) => {
      maintenant += ms;
      act(() => {
        fireEvent.click(within(jeu()).getByRole('button', { name: nom }));
      });
    },
  };
};

/** Answers the four elements: the bille in Carré (wrong), the dé in Carré, the étoile in Rond (wrong), the ballon in Rond. */
function jouerTout(d: ReturnType<typeof monter>) {
  for (const c of ['Carré', 'Carré', 'Rond', 'Rond']) {
    d.presser(c);
    d.presser(d.jeu().querySelector('.fx-trier-gestes .fx-btn')!.textContent!);
  }
}

describe('trier : sans script et sur papier', () => {
  it('le serveur rend la page, les cases, la liste et les réponses repliées, sans aucun bouton de case', () => {
    const html = renderToStaticMarkup(<Schema {...props(LIGNES)} />);
    const texte = espaces(html.replace(/<[^>]*>/g, ' '));
    expect(html).toContain('data-schema="trier"');
    expect(html).toContain('data-mode="papier"');
    expect(html).not.toContain('fx-trier-jeu');
    expect(texte).toContain('Page fictive. Ce qui roule est rond.');
    expect(texte).toContain('Les cases : Rond ; Carré ; La page ne le dit pas ; Ovale');
    for (const e of ['Une bille.', 'Un dé.', 'Une étoile.', 'Un ballon.'])
      expect(texte).toContain(e);
    const repli = html.slice(html.indexOf('<details'));
    expect(repli).toContain(COPY['schema.trier.reponses.ouvrir']);
    expect(espaces(repli.replace(/<[^>]*>/g, ' '))).toMatch(
      /La page ne le dit pas\. +La page ne parle pas des étoiles\./u,
    );
  });

  it('un bloc mal formé rend le remplaçant, jamais un jeu à moitié', () => {
    const html = renderToStaticMarkup(
      <Schema {...props([LIGNES[1]!, LIGNES[2]!, LIGNES[3]!, 'Un œuf. | Inconnue | Il roule.'])} />,
    );
    expect(html).toContain('data-stub');
    expect(html).not.toContain('fx-trier');
  });

  it('avec le script, le papier reste dans la page pour l impression, et la page fictive reste au-dessus du jeu', () => {
    const d = monter();
    expect(d.racine.querySelector('.fx-trier')?.getAttribute('data-mode')).toBe('jeu');
    expect(d.racine.querySelector('.fx-trier-papier')).not.toBeNull();
    expect(d.racine.querySelector('.fx-trier-regle')?.textContent).toBe(
      'Page fictive. Ce qui roule est rond.',
    );
  });
});

describe('trier : un élément à la fois, ses cases en boutons', () => {
  it('au départ, le premier élément seul, ses quatre cases, aucune réponse, et le focus reste où il était', () => {
    const d = monter();
    expect(d.vues()).toBe(1);
    expect(espaces(d.vue()?.textContent)).toBe('1 sur 4Une bille.');
    const groupe = within(d.jeu()).getByRole('group', {
      name: COPY['schema.trier.question'],
    });
    expect(
      within(groupe)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Rond', 'Carré', 'La page ne le dit pas', 'Ovale']);
    expect(d.reponse()).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('un mauvais choix : « Pas encore », la bonne case nommée, le pourquoi, et le focus sur la réponse', () => {
    const d = monter();
    d.presser('Carré');
    expect(espaces(d.reponse()?.textContent)).toBe(
      'Pas encore. Sa case : « Rond ».Une bille roule.',
    );
    expect(d.reponse()?.querySelector('[data-juste]')).toBeNull();
    expect(document.activeElement).toBe(d.reponse()?.querySelector('.fx-trier-verdict'));
    expect(d.bouton('Carré').getAttribute('aria-pressed')).toBe('true');
    expect(d.bouton('Rond').hasAttribute('data-bonne')).toBe(true);
    expect(d.bouton('Carré').hasAttribute('data-bonne')).toBe(false);
  });

  it('une fois choisi, les cases ne changent plus la réponse', () => {
    const d = monter();
    d.presser('Carré');
    d.presser('Rond');
    expect(d.bouton('Rond').getAttribute('aria-disabled')).toBe('true');
    expect(d.bouton('Carré').getAttribute('aria-pressed')).toBe('true');
    expect(d.bouton('Rond').getAttribute('aria-pressed')).toBe('false');
    expect(espaces(d.reponse()?.textContent)).toMatch(/^Pas encore\./u);
  });

  it('un bon choix : « Juste », puis « Suivant » montre le deuxième et lui rend le focus', () => {
    const d = monter();
    d.presser('Rond');
    expect(espaces(d.reponse()?.textContent)).toBe('Juste. Sa case : « Rond ».Une bille roule.');
    expect(d.reponse()?.querySelector('[data-juste]')).not.toBeNull();
    d.presser(COPY['schema.trier.suivant']);
    expect(espaces(d.vue()?.textContent)).toBe('2 sur 4Un dé.');
    expect(d.reponse()).toBeNull();
    expect(document.activeElement).toBe(d.vue()?.querySelector('.fx-trier-element'));
    expect(d.bouton('Rond').getAttribute('aria-pressed')).toBe('false');
  });

  it('deux appuis dans le même instant ne sautent jamais une réponse', () => {
    const d = monter();
    d.presser('Rond');
    d.presser(COPY['schema.trier.suivant'], 100);
    expect(espaces(d.vue()?.textContent)).toBe('1 sur 4Une bille.');
    expect(d.reponse()).not.toBeNull();
  });

  it('le dernier mène au rangement, pas à un cinquième', () => {
    const d = monter();
    for (const c of ['Rond', 'Carré', 'La page ne le dit pas']) {
      d.presser(c);
      d.presser(COPY['schema.trier.suivant']);
    }
    d.presser('Rond');
    expect(
      within(d.jeu()).queryByRole('button', { name: COPY['schema.trier.suivant'] }),
    ).toBeNull();
    d.presser(COPY['schema.trier.voir']);
    expect(d.jeu().querySelector('.fx-trier-rangement')).not.toBeNull();
  });
});

describe('trier : le rangement, puis refaire', () => {
  it('chaque élément dans SA case, un rond creux et son choix sur ceux rangés ailleurs, une case vide dite vide', () => {
    const d = monter();
    jouerTout(d);
    expect(espaces(d.jeu().querySelector('.fx-trier-bilan-titre')?.textContent)).toBe(
      espaces(COPY['schema.trier.bilan.revoir']),
    );
    expect(document.activeElement).toBe(d.jeu().querySelector('.fx-trier-bilan-titre'));
    const casier = (k: number) => d.jeu().querySelector(`[data-case="${k}"]`)!;
    expect([...casier(0).querySelectorAll('li')].map((li) => espaces(li.textContent))).toEqual([
      'Une bille.Ton choix : Carré',
      'Un ballon.',
    ]);
    expect(
      [...casier(0).querySelectorAll('li')].map((li) => li.hasAttribute('data-revoir')),
    ).toEqual([true, false]);
    expect(espaces(casier(1).textContent)).toBe('CarréUn dé.');
    expect(espaces(casier(2).textContent)).toBe('La page ne le dit pasUne étoile.Ton choix : Rond');
    expect(espaces(casier(3).textContent)).toBe(`Ovale${COPY['schema.trier.vide']}`);
    expect(d.jeu().textContent).not.toMatch(/%|\/ ?4|note|score/iu);
  });

  it('« Refaire ceux-là » rejoue les seuls rangés ailleurs ; tout juste, « Tout refaire » rejoue tout', () => {
    const d = monter();
    jouerTout(d);
    d.presser(COPY['schema.trier.refaire']);
    expect(espaces(d.vue()?.textContent)).toBe('1 sur 2Une bille.');
    expect(document.activeElement).toBe(d.vue()?.querySelector('.fx-trier-element'));
    d.presser('Rond');
    d.presser(COPY['schema.trier.suivant']);
    expect(espaces(d.vue()?.textContent)).toBe('2 sur 2Une étoile.');
    d.presser('La page ne le dit pas');
    d.presser(COPY['schema.trier.voir']);
    expect(d.jeu().querySelector('.fx-trier-bilan-titre')?.textContent).toBe(
      COPY['schema.trier.bilan.tout'],
    );
    expect(d.jeu().querySelectorAll('[data-revoir]')).toHaveLength(0);
    d.presser(COPY['schema.trier.tout-refaire']);
    expect(espaces(d.vue()?.textContent)).toBe('1 sur 4Une bille.');
    expect(d.reponse()).toBeNull();
  });

  it('rien n est envoyé ni gardé : aucun geste, aucun stockage, aucun formulaire', () => {
    const garde = vi.spyOn(Storage.prototype, 'setItem');
    const d = monter();
    jouerTout(d);
    d.presser(COPY['schema.trier.refaire']);
    expect(d.onGeste).not.toHaveBeenCalled();
    expect(garde).not.toHaveBeenCalled();
    expect(d.racine.querySelector('form')).toBeNull();
  });
});

describe('trier : ses mots et sa feuille', () => {
  it('aucune note, aucun pourcentage, aucun mot qui juge', () => {
    const textes = Object.entries(COPY)
      .filter(([cle]) => cle.startsWith('schema.trier.'))
      .map(([, v]) => v)
      .join(' ');
    expect(textes).not.toMatch(/%|note|score|faux|erreur|raté|nul|bravo|parfait/iu);
    expect(COPY['schema.trier.refaire']).toBe('Refaire ceux-là');
    expect(COPY['schema.trier.tout-refaire']).toBe('Tout refaire');
  });

  it('la feuille : boutons de 48 px au moins, ni masque ni couleur mêlée, aucun texte sous 14 px, impression et couleurs forcées prévues', () => {
    const css = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const debut = css.indexOf('/* TRIER debut');
    const fin = css.indexOf('/* TRIER fin */');
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeLessThan(css.indexOf('/* MODULES 2 A 5 fin */'));
    const feuille = css.slice(debut, fin).replace(/\/\*[\s\S]*?\*\//gu, '');
    expect(feuille).not.toMatch(/mask|color-mix|calc\(|blur/u);
    const tailles = [...feuille.matchAll(/font-size:\s*(?:var\([^,]+,\s*)?(\d+)px/gu)].map((m) =>
      Number(m[1]),
    );
    expect(tailles.length).toBeGreaterThanOrEqual(8);
    expect(tailles.filter((t) => t < 14)).toEqual([]);
    const boutons = /\.fx-trier-cases \.fx-btn \{[^}]*min-height:\s*(\d+)px/u.exec(feuille);
    expect(Number(boutons?.[1])).toBeGreaterThanOrEqual(48);
    expect(feuille).toContain('@media (forced-colors: active)');
    expect(feuille).toMatch(/@media print \{[^@]*\.fx-trier-jeu \{\s*display: none;/u);
    expect(feuille).toMatch(/\.fx-trier-pile > div:not\(\[data-vue\]\) \{\s*visibility: hidden;/u);
    expect(feuille).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|red\b/iu);
  });
});
