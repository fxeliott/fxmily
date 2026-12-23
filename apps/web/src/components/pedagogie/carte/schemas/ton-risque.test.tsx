// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

import { Schema } from './ton-risque';

const NB = String.fromCharCode(0xa0);
const espaces = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ');

function poser(onGeste = vi.fn(), question = 'mon-risque-ecrit') {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="ton-risque"
        lignes={[]}
        texte=""
        attributs={{}}
        carte={1}
        videoId={null}
        onGeste={onGeste}
      />
      <textarea
        className="fx-question-zone"
        data-fx-brouillon={`fx-carte-brouillon:analyse-technique-et-gestion.${question}`}
      />
    </div>,
  );
  const q = <E extends Element>(s: string) => [...container.querySelectorAll<E>(s)];
  const champs = () => q<HTMLInputElement>('input.fx-sim-champ');
  return {
    container,
    q,
    onGeste,
    risque: () => champs()[0]!,
    limite: () => champs()[1]!,
    taper: (el: HTMLInputElement, v: string) => fireEvent.change(el, { target: { value: v } }),
    perles: () => q<HTMLElement>('[data-perle]'),
    marquees: (attr: string) =>
      q<HTMLElement>(`[data-perle][${attr}]`).map((p) => Number(p.dataset['perle'])),
    phrases: () => espaces(container.querySelector('.fx-risque-phrases')?.textContent),
    tenirA: (t: number) =>
      fireEvent.input(container.querySelector('input[type="range"]')!, {
        target: { value: String(t * 100) },
      }),
    boutons: () => q<HTMLButtonElement>('.fx-risque-touche button'),
  };
}

function permettre() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ton-risque : son chiffre, jamais un chiffre proposé', () => {
  it('le champ du risque est vide au départ : ni dessin, ni réglette, ni consigne avant son chiffre', () => {
    const d = poser();
    expect(d.risque().value).toBe('');
    expect(d.limite().value).toBe('');
    const tenue = () => d.container.querySelector('.fx-tenue')!.closest('[hidden]');
    expect(tenue()).not.toBeNull();
    expect(d.container.textContent).not.toContain(COPY['schema.ton-risque.consigne']);
    d.taper(d.risque(), '2');
    expect(tenue()).toBeNull();
    expect(d.container.textContent).toContain(COPY['schema.ton-risque.consigne']);
    d.taper(d.risque(), '');
    expect(tenue()).not.toBeNull();
    expect(d.phrases()).toBe(espaces(COPY['schema.ton-risque.vide']));
    expect(d.container.textContent).toContain(COPY['schema.ton-risque.risque.libelle']);
    expect(d.container.textContent).toContain(COPY['schema.ton-risque.limite.aide']);
  });

  it('mêmes bornes et mêmes messages que le simulateur, virgule comprise', () => {
    const d = poser();
    d.taper(d.risque(), '30');
    expect(d.container.textContent).toContain(COPY['simulateur.risque.hors-bornes']);
    expect(d.risque().getAttribute('aria-invalid')).toBe('true');
    expect(d.perles()).toHaveLength(1);
    d.taper(d.risque(), 'deux');
    expect(d.container.textContent).toContain(COPY['simulateur.risque.illisible']);
    d.taper(d.risque(), '1,5');
    expect(d.risque().getAttribute('aria-invalid')).toBeNull();
    expect(d.container.textContent).toContain(COPY['simulateur.risque.aide']);
    expect(d.perles()).toHaveLength(11);
    d.taper(d.limite(), '40');
    expect(d.limite().getAttribute('aria-invalid')).toBe('true');
  });
});

describe('ton-risque : la cinquième et la dixième perte, et ce qu il faut regagner', () => {
  it('à 2 % : 90,4 puis 81,7, et 10,6 % puis 22,4 % à regagner, dans le dessin comme dans les phrases', () => {
    const d = poser();
    d.taper(d.risque(), '2');
    expect(d.perles()).toHaveLength(11);
    expect(d.phrases()).toContain('Après 5 pertes de suite, ton compte est à 90,4.');
    expect(d.phrases()).toContain(`il faut ensuite gagner 10,6 % de ce qui reste.`);
    expect(d.phrases()).toContain('Après 10 pertes de suite, ton compte est à 81,7.');
    expect(d.phrases()).toContain(`il faut ensuite gagner 22,4 % de ce qui reste.`);
    // The two named pearls are named with the same numbers a screen reader hears.
    expect(d.q('[data-nombre]').map((e) => e.textContent)).toEqual(['90,4', '81,7']);
    expect(d.marquees('data-nommee')).toEqual([5, 10]);
  });

  it('les perles descendent de perte en perte, la première au départ', () => {
    const d = poser();
    d.taper(d.risque(), '10');
    const hauts = d.perles().map((p) => parseFloat(p.style.top));
    expect(hauts[0]).toBeLessThan(hauts[1]!);
    expect(hauts.every((h, i) => i === 0 || h > hauts[i - 1]!)).toBe(true);
    const gauches = d.perles().map((p) => parseFloat(p.style.left));
    expect(gauches[0]).toBe(5);
    expect(gauches[10]).toBe(95);
  });

  it('le dessin est caché au lecteur d écran, qui entend les phrases', () => {
    const d = poser();
    d.taper(d.risque(), '2');
    expect(d.container.querySelector('.fx-risque-dessin')!.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(d.container.querySelector('.fx-risque-phrases')!.getAttribute('aria-live')).toBe(
      'polite',
    );
  });
});

describe('ton-risque : la ligne de la perte du jour', () => {
  it('à 1 % et 5 % : la ligne à 95, cinq pertes avant de la toucher, les perles 6 à 10 creuses', () => {
    const d = poser();
    d.taper(d.risque(), '1');
    d.taper(d.limite(), '5');
    expect(d.phrases()).toContain('Ta limite du jour est à 95.');
    expect(d.phrases()).toContain(
      'Le même jour, tu peux prendre 5 pertes de suite avant de la toucher.',
    );
    expect(d.marquees('data-dessous')).toEqual([6, 7, 8, 9, 10]);
    expect(d.container.querySelector<HTMLElement>('.fx-risque-ligne')!.style.top).toBe('11.4%');
    expect(d.boutons()).toHaveLength(0);
  });

  it('une seule perte avant la ligne se dit au singulier', () => {
    const d = poser();
    d.taper(d.risque(), '4,9');
    d.taper(d.limite(), '5');
    expect(d.phrases()).toContain('tu peux prendre 1 perte de suite avant');
    expect(d.boutons()).toHaveLength(0);
  });

  it('sans limite, ni ligne, ni perle creuse, ni légende', () => {
    const d = poser();
    d.taper(d.risque(), '25');
    expect(d.container.querySelector('.fx-risque-ligne')).toBeNull();
    expect(d.marquees('data-dessous')).toEqual([]);
    expect(d.container.querySelector('.fx-risque-legende')).toBeNull();
  });
});

describe('ton-risque : une seule perte touche la limite', () => {
  it.each([
    ['5', '5'],
    ['6', '5'],
  ])('à %s pour cent, limite du jour %s pour cent : une phrase calme et deux gestes', (r, l) => {
    const d = poser();
    d.taper(d.risque(), r);
    d.taper(d.limite(), l);
    const touche = espaces(d.container.querySelector('.fx-risque-touche')?.textContent);
    expect(touche).toContain(`Une seule perte à ${r} % touche déjà ta limite du jour, à 95.`);
    expect(d.boutons().map((b) => b.textContent)).toEqual([
      COPY['schema.ton-risque.corriger'],
      COPY['schema.ton-risque.tient'],
    ]);
    expect(d.phrases()).not.toContain('tu peux prendre');
    expect(d.marquees('data-dessous')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('« Je corrige mon chiffre » rend la main à son champ', () => {
    const d = poser();
    d.taper(d.risque(), '6');
    d.taper(d.limite(), '5');
    fireEvent.click(d.boutons()[0]!);
    expect(document.activeElement).toBe(d.risque());
  });

  it('« Il tient, voici pourquoi » rend la main à la question écrite de la carte', () => {
    const d = poser();
    d.taper(d.risque(), '6');
    d.taper(d.limite(), '5');
    fireEvent.click(d.boutons()[1]!);
    expect(document.activeElement).toBe(d.container.querySelector('textarea'));
  });

  it('une question de la carte sous un autre nom reprend la main quand même', () => {
    const d = poser(vi.fn(), 'autre-question');
    d.taper(d.risque(), '6');
    d.taper(d.limite(), '5');
    fireEvent.click(d.boutons()[1]!);
    expect(document.activeElement).toBe(d.container.querySelector('textarea'));
  });

  it('rien n est envoyé ni gardé : aucun geste, aucun stockage, aucun formulaire', () => {
    const garde = vi.spyOn(Storage.prototype, 'setItem');
    const d = poser();
    d.taper(d.risque(), '6');
    d.taper(d.limite(), '5');
    d.boutons().forEach((b) => fireEvent.click(b));
    expect(d.onGeste).not.toHaveBeenCalled();
    expect(garde).not.toHaveBeenCalled();
    expect(d.container.querySelector('.fx-risque form')).toBeNull();
  });
});

describe('ton-risque : le doigt va de perte en perte', () => {
  it('au repos tout est là, la dixième sous le doigt, et sans mouvement aucun « Rejouer »', () => {
    const d = poser();
    d.taper(d.risque(), '3');
    expect(d.marquees('data-avant')).toEqual([]);
    expect(d.marquees('data-doigt')).toEqual([10]);
    expect(d.container.querySelector('[data-rejouer]')).toBeNull();
  });

  it('tenu à 30 % : la troisième sous le doigt, les suivantes pâles ; un chiffre changé garde la place', () => {
    permettre();
    const d = poser();
    d.taper(d.risque(), '3');
    expect(d.container.querySelector('[data-rejouer]')).not.toBeNull();
    d.tenirA(0.3);
    expect(d.marquees('data-doigt')).toEqual([3]);
    expect(d.marquees('data-avant')).toEqual([4, 5, 6, 7, 8, 9, 10]);
    d.taper(d.risque(), 'x');
    d.taper(d.risque(), '4');
    expect(d.marquees('data-doigt')).toEqual([3]);
    expect(d.marquees('data-avant')).toEqual([4, 5, 6, 7, 8, 9, 10]);
  });
});

describe('ton-risque : le départ et la ligne du jour ont leur nom, là où aucune perle ne passe', () => {
  it('100 au départ ; la ligne nommée au-dessus quand le compte passe dessous, au-dessous sinon', () => {
    const d = poser();
    d.taper(d.risque(), '2');
    expect(d.q('.fx-risque-depart').map((e) => e.textContent)).toEqual(['100']);
    expect(d.q('.fx-risque-nom')).toHaveLength(0);
    const nom = () => d.q<HTMLElement>('.fx-risque-nom')[0]!;
    d.taper(d.limite(), '5');
    expect([nom().textContent, nom().dataset['ligne']]).toEqual([
      COPY['schema.ton-risque.ligne.nom'],
      'dessus',
    ]);
    expect(nom().style.top).toBe(d.q<HTMLElement>('.fx-risque-ligne')[0]!.style.top);
    d.taper(d.limite(), '25');
    expect(nom().dataset['ligne']).toBe('dessous');
  });
});

describe('ton-risque : ses mots et sa feuille', () => {
  it('aucun mot qui juge, aucun argent, aucune promesse', () => {
    const textes = Object.entries(COPY)
      .filter(([cle]) => cle.startsWith('schema.ton-risque.'))
      .map(([, v]) => v)
      .join(' ');
    expect(textes).not.toMatch(
      /trop|raisonnable|conseill|recommand|idéal|€|\$|dollar|euro|garanti/iu,
    );
    expect(textes).toContain('{gain}' + NB + '%');
  });

  it('la feuille : ni masque, ni couleur mêlée, aucun texte sous 14 px, couleurs forcées prévues', () => {
    const css = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const debut = css.indexOf('/* TON RISQUE debut');
    const fin = css.indexOf('/* TON RISQUE fin */');
    expect(debut).toBeGreaterThan(0);
    const feuille = css.slice(debut, fin).replace(/\/\*[\s\S]*?\*\//gu, '');
    expect(feuille).not.toMatch(/mask|color-mix|calc\(/u);
    const tailles = [...feuille.matchAll(/font-size:\s*(?:var\([^,]+,\s*)?(\d+)px/gu)].map((m) =>
      Number(m[1]),
    );
    expect(tailles.length).toBeGreaterThanOrEqual(3);
    expect(tailles.filter((t) => t < 14)).toEqual([]);
    expect(feuille).toContain('@media (forced-colors: active)');
    expect(feuille).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|red\b/iu);
  });
});
