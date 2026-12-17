// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  BOUGIES,
  FINS,
  SOUFFLE,
  hauteurDuSouffle,
} from '@/lib/pedagogie/gravure/respiration-du-marche';

import { Schema, phases } from './respiration-du-marche';

/** Fictive lines only. */
const LIGNES = ['Premier mot, deuxieme mot, troisieme mot.', 'Un pas, son recul, un autre pas.'];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="respiration-du-marche"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={4}
        videoId={null}
      />
    </div>,
  );
  const regle = container.querySelector<HTMLInputElement>('input[type="range"]')!;
  return {
    container,
    tenirA: (t: number) => fireEvent.input(regle, { target: { value: String(t * 100) } }),
    absentes: () => container.querySelectorAll('.fx-bougie[data-la="0"]').length,
    air: () =>
      Number(
        container
          .querySelector<HTMLElement>('.fx-tenue')!
          .style.getPropertyValue('--fx-souffle-air'),
      ),
  };
}

afterEach(cleanup);

describe('la respiration du marche', () => {
  it('au repos tout est la : toutes les bougies, et les six mots dans l ordre des deux lignes', () => {
    const c = poser();
    expect(c.absentes()).toBe(0);
    expect(c.container.querySelectorAll('.fx-bougie').length).toBe(BOUGIES.length);
    expect([...c.container.querySelectorAll('li')].map((m) => m.textContent)).toEqual([
      'Premier mot',
      'deuxieme mot',
      'troisieme mot',
      'Un pas',
      'son recul',
      'un autre pas',
    ]);
  });

  it('un mot se lit et se copie : la souris sur lui ne tient pas le dessin, le doigt si', () => {
    const c = poser();
    const mot = c.container.querySelector('li')!;
    const scene = c.container.querySelector<HTMLElement>('.fx-tenue-dessin')!;
    const avant = c.container.querySelector<HTMLElement>('.fx-tenue')!;
    c.tenirA(0.4);
    scene.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
    const vus: string[] = [];
    const noter = (e: PointerEvent) => vus.push(e.pointerType);
    document.addEventListener('pointerdown', noter);
    fireEvent.pointerDown(mot, { pointerType: 'mouse', isPrimary: true, button: 0, clientX: 80 });
    fireEvent.pointerDown(mot, { pointerType: 'touch', isPrimary: true, button: 0, clientX: 80 });
    document.removeEventListener('pointerdown', noter);
    expect(vus).toEqual(['touch']);
    expect(avant.style.getPropertyValue('--fx-t')).toBe('0.4000');
    fireEvent.pointerDown(scene, { pointerType: 'mouse', isPrimary: true, button: 0, clientX: 80 });
    expect(avant.style.getPropertyValue('--fx-t')).not.toBe('0.4000');
  });

  it('le rond descend avec l air, et sa place est posee pour le serveur', () => {
    const c = poser();
    const champ = c.container.querySelector<HTMLElement>('.fx-souffle-champ')!;
    const y = () => Number.parseFloat(champ.style.getPropertyValue('--fx-main-y'));
    for (const t of [1, 0.1, FINS[0], 0.9]) {
      if (t < 1) c.tenirA(t);
      expect(y()).toBeCloseTo((hauteurDuSouffle(t) / SOUFFLE.hauteur) * 100, 1);
    }
  });

  it('tenir la poignee : les bougies viennent une a une, et tout revient a la fin', () => {
    const c = poser();
    c.tenirA(0.3);
    expect(c.absentes()).toBe(BOUGIES.length - Math.ceil(0.3 * BOUGIES.length));
    c.tenirA(0);
    expect(c.absentes()).toBe(BOUGIES.length);
    c.tenirA(1);
    expect(c.absentes()).toBe(0);
  });

  it('la lumiere de la main respire : elle s eteint ou la poussee finit, elle revient ensuite', () => {
    const c = poser();
    c.tenirA(FINS[0]);
    expect(c.air()).toBeLessThan(0.05);
    c.tenirA(FINS[1]);
    expect(c.air()).toBeGreaterThan(0.9);
  });

  it('le dessin est cache au lecteur d ecran, ses mots le decrivent', () => {
    const c = poser();
    expect(c.container.querySelector('.fx-souffle-champ')!.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(c.container.querySelector('.fx-souffle-champ')!.textContent).toBe('');
    const id = c.container.querySelector('input')!.getAttribute('aria-describedby')!;
    expect(document.getElementById(id)!.textContent).toContain('deuxieme mot');
  });

  it('une ligne qui n a pas trois mots reste une phrase entiere ; une de plus aussi', () => {
    const c = poser(['Une seule phrase fictive.', LIGNES[1]!, 'Encore une ligne.']);
    expect(
      [...c.container.querySelectorAll('.fx-souffle-ligne')].map((p) => p.textContent),
    ).toEqual(['Une seule phrase fictive.', 'Encore une ligne.']);
    expect(phases('Un, deux, trois.')).toEqual(['Un', 'deux', 'trois']);
  });
});
