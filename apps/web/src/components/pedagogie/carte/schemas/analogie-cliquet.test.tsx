// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import {
  HAUT,
  SOMMET,
  compteA,
  plancherA,
  plusHautA,
} from '@/lib/pedagogie/gravure/analogie-cliquet';
import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';

import { BlocAnalogie } from '../bloc-analogie';
import { Schema } from './analogie-cliquet';

/** The floor that follows as a member meets it, inside its analogy. A fictive line only. */
const DEUX =
  "Ton niveau fictif monte : le sol fictif monte d'autant. Ton avoir fictif baisse : le sol fictif ne bouge pas.";
const LIGNE = `Une image fictive, sans effet. ${DEUX}`;

function poser(lignes: readonly string[] = [LIGNE]) {
  const texte = lignes.join('\n');
  const { container } = render(
    <div data-formation="">
      <BlocAnalogie
        texte={texte}
        videoId={null}
        schema={
          <Schema
            id="analogie-cliquet"
            lignes={lignes}
            texte={texte}
            attributs={{}}
            carte={5}
            videoId={null}
          />
        }
      />
    </div>,
  );
  const q = <E extends Element>(s: string) => [...container.querySelectorAll<E>(s)];
  const regle = () => container.querySelector<HTMLInputElement>('input[type="range"]')!;
  const tenue = () => container.querySelector<HTMLElement>('.fx-tenue')!;
  return {
    container,
    q,
    regle,
    tenue,
    scene: () => q<HTMLElement>('.fx-pf-scene')[0]!,
    mots: () => q('.fx-pf-mot').map((e) => e.textContent),
    tenirA: (t: number) => fireEvent.input(regle(), { target: { value: String(t * 100) } }),
    v: (nom: string) => tenue().style.getPropertyValue(nom),
  };
}

/** Motion allowed, and nothing that plays by itself. */
function permettre(images: FrameRequestCallback[]) {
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
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {});
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Reduced motion unless a test allows it: the drawings are whole and still. */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

describe('le plancher qui suit, tenu dans son analogie', () => {
  it('cliquet : au repos le dessin est entier, avec quatre morceaux de la ligne et aucun autre mot', () => {
    const c = poser();
    expect([c.regle().value, c.v('--fx-t')]).toEqual(['100', '1']);
    expect(c.mots()).toEqual([
      'ton niveau fictif monte',
      'le sol fictif monte',
      'ton avoir fictif baisse',
      'le sol fictif ne bouge pas',
    ]);
    expect(c.scene().textContent).toBe(c.mots().join(''));
    expect(c.scene().textContent!).not.toMatch(/\d/);
    for (const m of c.mots()) expect(LIGNE.toLowerCase()).toContain(m!);
  });

  it('cliquet : une apostrophe courbe, une espace insecable et une ligne coupee se lisent pareil', () => {
    const insecable = String.fromCharCode(0xa0);
    const c = poser([
      'Une image fictive, sans effet.',
      DEUX.replace("d'autant", `d${String.fromCharCode(0x2019)}autant`).replaceAll(
        ' :',
        `${insecable}:`,
      ),
    ]);
    expect(c.mots()[1]).toBe('le sol fictif monte');
    expect(c.mots()[3]).toBe('le sol fictif ne bouge pas');
  });

  it('cliquet : une seule image, nommee par les deux phrases de la ligne, qui decrit aussi la poignee', () => {
    const c = poser();
    expect(c.q('[role="img"]').map((e) => e.getAttribute('aria-label'))).toEqual([DEUX]);
    expect(c.regle().getAttribute('aria-describedby')).toBe(c.scene().id);
    for (const s of c.q('.fx-pf-scene svg')) expect(s.getAttribute('aria-hidden')).toBe('true');
  });

  it('cliquet : une ligne qui raconte autre chose ne dessine rien, ses mots restent au-dessus', () => {
    for (const ligne of [
      LIGNE.replace('ne bouge pas', 'baisse aussi'),
      LIGNE.replace("le sol fictif monte d'autant", 'le sol fictif attend'),
      LIGNE.replace('fictif baisse', 'fictif monte'),
      LIGNE.replace('Ton niveau fictif monte', 'Ton niveau fictif tient'),
      LIGNE.replace(' Ton avoir', ' Un fait : un autre. Ton avoir'),
      `${LIGNE} Un fait : un autre.`,
      'Une image fictive, sans effet.',
    ]) {
      const c = poser([ligne]);
      expect(c.q('figure, input')).toEqual([]);
      expect(c.container.textContent!.replace(/\s/g, ' ')).toContain(ligne);
      cleanup();
    }
  });

  it('cliquet : le compte, son plus haut et le plancher suivent la main', () => {
    const c = poser();
    for (const t of [0, 0.15, 0.25, 0.41, 0.7, 1]) {
      c.tenirA(t);
      expect(c.v('--fx-main-y')).toBe(enPart(compteA(t), HAUT));
      expect(c.v('--fx-cliquet-haut')).toBe(enPart(plusHautA(t), HAUT));
      expect(c.v('--fx-cliquet-sol')).toBe(enPart(plancherA(t), HAUT));
      expect(c.v('--fx-pf-sol')).toBe(enPart(HAUT - plancherA(t), HAUT));
    }
    expect(c.scene().style.getPropertyValue('--fx-main-fin')).toBe(enPart(compteA(1), HAUT));
    expect(c.scene().style.getPropertyValue('--fx-cliquet-sol-fin')).toBe(
      enPart(plancherA(1), HAUT),
    );
  });

  it('cliquet : le compte baisse sous la main, le plancher reste ou il est, et se raffermit', () => {
    const c = poser();
    const lire = (t: number) => {
      c.tenirA(t);
      return {
        compte: Number.parseFloat(c.v('--fx-main-y')),
        sol: c.v('--fx-cliquet-sol'),
        bas: Number(c.v('--fx-cliquet-bas')),
      };
    };
    const vus = [0.45, 0.52, 0.72, 1].map(lire);
    expect(new Set(vus.map((v) => v.sol)).size).toBe(1);
    vus.slice(1).forEach((v, i) => {
      expect(v.compte).toBeGreaterThan(vus[i]!.compte);
      expect(v.bas).toBeGreaterThan(vus[i]!.bas);
    });
    expect(lire(0.1).bas).toBeLessThan(0.02);
    expect(vus[3]!.bas).toBeGreaterThan(0.6);
  });

  it('cliquet : devant la main, deux niveaux du meme trait : le plus haut et le plancher du moment', () => {
    const niveaux = poser().q('.fx-cliquet-avant path');
    expect(niveaux.map((e) => e.getAttribute('data-niveau'))).toEqual(['plus-haut', 'plancher']);
    expect(new Set(niveaux.map((e) => e.getAttribute('d'))).size).toBe(1);
  });

  it('cliquet : a t = 0 le compte a venir est la, en pale ; une baisse ne se dit qu apres le plus haut', () => {
    const c = poser();
    expect(c.q('[data-trait="avenir"]')[0]!.getAttribute('d')).toBe(
      c.q('[data-trait="courbe"]')[0]!.getAttribute('d'),
    );
    const des = (m: string) =>
      Number(c.q<HTMLElement>(`[data-mot="${m}"]`)[0]!.style.getPropertyValue('--fx-pf-des'));
    expect(des('monte')).toBe(0);
    expect(des('suit')).toBeGreaterThan(0);
    expect(des('suit')).toBeLessThan(SOMMET);
    // A word starts to show a twelfth of the time before its moment.
    for (const m of ['baisse', 'bloque']) expect(des(m) - 1 / 12).toBeGreaterThan(SOMMET);
  });

  it('cliquet : le rond tenu est sur tout le dessin, et sa marge est celle de la feuille', () => {
    const c = poser();
    expect(c.scene().lastElementChild!.className).toBe('fx-main-bout');
    expect(c.scene().style.getPropertyValue('--fx-pf-de')).toBe('4.00%');
    const dessin = c.q<HTMLElement>('.fx-tenue-dessin')[0]!;
    dessin.getBoundingClientRect = () => ({ left: 0, width: 1000 }) as DOMRect;
    for (const x of [40, 500, 960]) {
      act(() => {
        const e = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: x });
        Object.defineProperties(e, {
          pointerId: { value: 1 },
          isPrimary: { value: true },
          pointerType: { value: 'mouse' },
        });
        dessin.dispatchEvent(e);
      });
      expect(Number(c.regle().value)).toBeCloseTo(((x - 40) / 920) * 100, 1);
    }
  });

  it('cliquet : Rejouer n existe que la ou le mouvement est permis, et rejoue du debut a la fin', () => {
    expect(poser().q('[data-rejouer] button')).toEqual([]);
    cleanup();
    const images: FrameRequestCallback[] = [];
    permettre(images);
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const c = poser();
    const bouton = c.q<HTMLButtonElement>('[data-rejouer] button')[0]!;
    expect(bouton.textContent).toBe(COPY['carte.schema.rejouer']);
    fireEvent.click(bouton);
    const jouerA = (ms: number) => act(() => images.pop()!(ms));
    jouerA(400);
    expect(c.v('--fx-t')).toBe('0.0000');
    jouerA(400 + 4200 / 2);
    expect(c.v('--fx-t')).toBe('0.5000');
    jouerA(400 + 4200);
    expect(c.v('--fx-t')).toBe('1.0000');
    expect(images).toEqual([]);
  });

  it('cliquet : deux planches sur la page : chaque peinture garde la sienne', () => {
    const un = (id: string) => (
      <Schema id={id} lignes={[LIGNE]} texte={LIGNE} attributs={{}} carte={5} videoId={null} />
    );
    const { container } = render(
      <>
        {un('a')}
        {un('b')}
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const prises = [...container.innerHTML.matchAll(/url\(#([^)"&]+)\)/g)].map((m) => m[1]!);
    expect(prises.length).toBe(2);
    expect(prises.every((p) => ids.includes(p) && /^[a-zA-Z0-9_-]+$/.test(p))).toBe(true);
  });
});
