// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, render } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SchemaProps } from './commun';
import { Schema as Bns2015 } from './ref-bns-2015';
import { Schema as Boeing299 } from './ref-boeing-299';
import { Schema as Krach1987 } from './ref-krach-1987';
import { Schema as MadoffCourbe } from './ref-madoff-courbe';
import { DOSSIER_PHOTOS, PHOTOS } from './ref-photos';
import { Schema as PluieCircuit } from './ref-pluie-circuit';
import { Schema as Reminiscences } from './ref-reminiscences';
import { Schema as ResultingSuperBowl } from './ref-resulting-super-bowl';
import { Schema as RobinhoodConfettis } from './ref-robinhood-confettis';

type Id = keyof typeof PHOTOS;
const AVEC_PHOTO: Record<Id, ComponentType<SchemaProps>> = {
  'ref-madoff-courbe': MadoffCourbe,
  'ref-bns-2015': Bns2015,
  'ref-reminiscences': Reminiscences,
  'ref-krach-1987': Krach1987,
  'ref-boeing-299': Boeing299,
};
const PUBLIC = path.join(import.meta.dirname, '../../../../../public');

function poser(id: string, Dessin: ComponentType<SchemaProps>) {
  return render(<Dessin id={id} lignes={[]} texte="" attributs={{}} carte={1} videoId={null} />)
    .container;
}
const apres = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & 4);

beforeEach(() =>
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })),
);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('references : la vraie photo au-dessus du dessin', () => {
  it('cinq references ont une photo, dans l ordre du module', () => {
    expect(Object.keys(PHOTOS)).toEqual([
      'ref-madoff-courbe',
      'ref-bns-2015',
      'ref-reminiscences',
      'ref-krach-1987',
      'ref-boeing-299',
    ]);
  });

  it.each(Object.keys(AVEC_PHOTO) as Id[])(
    '%s : une photo avant le dessin, son texte alternatif, ses largeurs, sa legende et son credit dessous',
    (id) => {
      const c = poser(id, AVEC_PHOTO[id]);
      const photo: (typeof PHOTOS)[Id] = PHOTOS[id];
      const figures = c.querySelectorAll('.fx-ref-photo');
      expect(figures.length).toBe(1);
      const fig = figures[0]!;
      // The landmark first, then the drawing that shows the mechanism, which stays.
      const dessin = c.querySelector('svg')!;
      expect(apres(fig, dessin)).toBe(true);
      expect(fig.contains(dessin)).toBe(false);
      const img = fig.querySelector('img')!;
      expect(img.getAttribute('alt')).toBe(photo.alt);
      expect(photo.alt.length).toBeGreaterThan(40);
      expect(img.getAttribute('loading')).toBe('lazy');
      expect([img.getAttribute('width'), img.getAttribute('height')]).toEqual([
        String(photo.largeur),
        String(photo.hauteur),
      ]);
      expect(img.getAttribute('src')).toBe(`${DOSSIER_PHOTOS}/${photo.nom}-${photo.largeur}.webp`);
      if (photo.largeurs.length > 1)
        expect(img.getAttribute('srcset')).toBe(
          photo.largeurs.map((l) => `${DOSSIER_PHOTOS}/${photo.nom}-${l}.webp ${l}w`).join(', '),
        );
      const texte = fig.querySelector('figcaption')!;
      expect(apres(img, texte)).toBe(true);
      // What the photo shows: its place and its year.
      expect(texte.querySelector('.fx-ref-photo-legende')!.textContent).toBe(photo.legende);
      expect(photo.legende).toMatch(/\b(?:19|20)\d\d\b/);
      const credit = texte.querySelector('.fx-ref-photo-credit')!;
      expect(credit.textContent).toBe(
        `Photo\u00a0: ${photo.credit.auteur}, ${photo.credit.licence}. ${photo.credit.retouche}`,
      );
      expect(credit.querySelector(`a[href="${photo.credit.source}"]`)!.textContent).toBe(
        photo.credit.auteur,
      );
    },
  );

  it('chaque photo est libre sans condition de partage (domaine public ou CC0) et son credit le dit sous l image', () => {
    for (const [id, p] of Object.entries(PHOTOS)) {
      expect(['domaine public', 'CC0'], id).toContain(p.credit.licence);
      expect(Object.keys(p.credit).sort(), id).toEqual(['auteur', 'licence', 'retouche', 'source']);
    }
    const credit = poser('ref-madoff-courbe', MadoffCourbe).querySelector(
      'figure.fx-ref-photo figcaption .fx-ref-photo-credit',
    )!;
    expect(credit.textContent).toBe(
      'Photo\u00a0: département de la Justice des États-Unis, domaine public. Recadrée et passée en noir et blanc.',
    );
    expect(credit.querySelectorAll('a').length).toBe(1);
  });

  it('aucun deux-points derriere une espace ordinaire, il ne part jamais seul en debut de ligne', () => {
    // copy.ts puts a no-break space before every « : » ; the photos wrote an ordinary one.
    for (const [id, Dessin] of Object.entries(AVEC_PHOTO)) {
      const fig = poser(id, Dessin).querySelector('.fx-ref-photo')!;
      const textes = [
        fig.querySelector('img')!.getAttribute('alt')!,
        fig.querySelector('figcaption')!.textContent!,
      ];
      // The witness: the credit always says « Photo : », so the check is never empty.
      expect(textes.join(' '), id).toContain(':');
      for (const t of textes) expect(t, id).not.toMatch(/ :/);
    }
  });

  it('chaque fichier servi existe, en webp, a moins de 200 Ko, et le dossier ne garde aucun autre fichier', () => {
    const attendus: string[] = [];
    for (const p of Object.values(PHOTOS))
      for (const l of p.largeurs) {
        const f = path.join(PUBLIC, DOSSIER_PHOTOS, `${p.nom}-${l}.webp`);
        attendus.push(`${p.nom}-${l}.webp`);
        // One read: the size and the header judged are those of the same bytes.
        let octets: Buffer | null = null;
        try {
          octets = readFileSync(f);
        } catch {
          // Missing: said by the line below, with its path.
        }
        expect(octets, f).not.toBeNull();
        expect(octets!.length).toBeLessThan(200_000);
        const tete = octets!.subarray(0, 12).toString('latin1');
        expect(tete.slice(0, 4) + tete.slice(8)).toBe('RIFFWEBP');
      }
    expect(readdirSync(path.join(PUBLIC, DOSSIER_PHOTOS)).sort()).toEqual(attendus.sort());
  });

  it('sans photo (Robinhood, le Super Bowl XLIX, la monoplace sous la pluie), le dessin reste seul', () => {
    for (const [id, Dessin] of [
      ['ref-robinhood-confettis', RobinhoodConfettis],
      ['ref-resulting-super-bowl', ResultingSuperBowl],
      ['ref-pluie-circuit', PluieCircuit],
    ] as const) {
      const c = poser(id, Dessin);
      expect(c.querySelectorAll('.fx-ref-photo, img').length, id).toBe(0);
      expect(c.querySelector('svg'), id).not.toBeNull();
      expect(id in PHOTOS).toBe(false);
    }
  });
});
