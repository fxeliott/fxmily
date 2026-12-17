// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { signatureDe } from '@/lib/pedagogie/gravure/c-cartes12-signatures';

import { Schema } from './cinq-profils';

/** Card 2, the five profiles: the names are the card's, their definitions are fictive. */
const NOMS = ['Chasseur de signaux', 'Touriste', 'Pressé', 'Collectionneur', 'Fantôme'] as const;
const ligne = (nom: string) => `${nom} : une definition fictive de ${nom.toLowerCase()}.`;
function poser(noms: readonly string[] = NOMS) {
  const { container } = render(
    <Schema
      id="cinq-profils"
      lignes={noms.map(ligne)}
      texte="Texte fictif."
      attributs={{}}
      carte={2}
      videoId={null}
    />,
  );
  const lignes = [...container.querySelectorAll<HTMLElement>('.fx-profil')];
  return {
    container,
    lignes,
    boutons: lignes.map((l) => l.querySelector<HTMLButtonElement>('button')!),
    /** What each row draws, under its name. */
    dessins: () =>
      new Map(
        lignes.map((l) => [
          l.querySelector('.fx-profil-nom')!.textContent!,
          [...l.querySelectorAll('.fx-profil-signature path')].map((p) => p.getAttribute('d')),
        ]),
      ),
  };
}

afterEach(cleanup);

describe('carte 2 : chaque profil a sa signature', () => {
  it('chaque profil porte le dessin de son nom, au trait pres', () => {
    const dessins = poser().dessins();
    for (const nom of NOMS) expect(dessins.get(nom)).toEqual(signatureDe(nom)!.map((t) => t.d));
  });

  it('deux lignes echangees : chaque profil garde son dessin, jamais celui de l autre', () => {
    const avant = poser().dessins();
    cleanup();
    const apres = poser([...NOMS].reverse()).dessins();
    for (const nom of NOMS) expect(apres.get(nom)).toEqual(avant.get(nom));
  });

  it('un profil sans dessin reste lisible, sans emprunter celui d un autre', () => {
    const { lignes } = poser([...NOMS, 'Profil fictif']);
    expect(lignes.length).toBe(6);
    expect(lignes.map((l) => l.querySelectorAll('svg').length)).toEqual([1, 1, 1, 1, 1, 0]);
  });

  it('une signature fait deux lignes de haut, entiere ligne fermee, muette pour un lecteur d ecran', () => {
    for (const svg of poser().container.querySelectorAll('.fx-profil-signature')) {
      expect([svg.getAttribute('width'), svg.getAttribute('height')]).toEqual(['120', '48']);
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.querySelectorAll('path').length).toBeGreaterThan(0);
      expect(svg.getAttribute('viewBox')).toBe('0 0 120 48');
    }
  });

  it('une bougie dit son sens a la regle des couleurs du marche, et elle seule', () => {
    const { container } = poser();
    const svgs = [...container.querySelectorAll('.fx-profil-signature')];
    expect(svgs.every((s) => s.classList.contains('fx-bougies'))).toBe(true);
    for (const p of container.querySelectorAll('.fx-profil-signature path')) {
      const bougie = ['meche', 'corps'].includes(p.getAttribute('data-trait')!);
      expect(p.hasAttribute('data-bougie')).toBe(bougie);
    }
    expect(
      new Set(
        [...container.querySelectorAll('path[data-bougie]')].map((p) =>
          p.getAttribute('data-bougie'),
        ),
      ).size,
    ).toBe(2);
  });

  it('chaque signature prend ses propres degrades : celui de sa lumiere, celui du sens de chaque bougie, celui qui efface', () => {
    const { container } = poser();
    const ids = [...container.querySelectorAll('linearGradient, radialGradient')].map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    let pris = 0;
    for (const svg of container.querySelectorAll('.fx-profil-signature'))
      for (const p of svg.querySelectorAll('path')) {
        const [sorte, sens] = [p.getAttribute('data-trait'), p.getAttribute('data-bougie')];
        const url = p.getAttribute(sorte === 'efface' ? 'stroke' : 'fill');
        if (!['aire', 'nuee', 'corps', 'efface'].includes(sorte!)) {
          expect(url).toBeNull();
          continue;
        }
        const cle = /^url\(#(.+)\)$/.exec(url!)![1]!;
        expect(cle.endsWith(sorte === 'corps' ? sens! : sorte!)).toBe(true);
        expect(
          [...svg.querySelectorAll('linearGradient, radialGradient')].some((g) => g.id === cle),
        ).toBe(true);
        pris++;
      }
    // A light for each curve (four of them piled), three candles, the line that goes out and its own.
    expect(pris).toBe(12);
  });

  it('ouvrir un profil le marque ouvert et laisse les autres fermes ; le retoucher le ferme', () => {
    const { lignes, boutons } = poser();
    const ouverts = () => lignes.map((l) => l.hasAttribute('data-ouvert'));
    fireEvent.click(boutons[1]!);
    expect(ouverts()).toEqual([false, true, false, false, false]);
    expect(boutons.map((b) => b.getAttribute('aria-expanded'))).toEqual([
      'false',
      'true',
      'false',
      'false',
      'false',
    ]);
    fireEvent.click(boutons[1]!);
    expect(ouverts()).toEqual([false, false, false, false, false]);
  });

  it('le nom du bouton reste le nom et la definition : la signature n y ajoute aucun mot', () => {
    expect(poser().boutons[0]!.textContent).toBe(
      'Chasseur de signauxune definition fictive de chasseur de signaux',
    );
  });
});
