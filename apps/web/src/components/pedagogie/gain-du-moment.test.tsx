import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { GainDuMoment } from './gain-du-moment';
import { COPY } from '@/lib/pedagogie/copy';
import type { GainGarde } from '@/lib/pedagogie/maitrises-vue';

/** Fictive gains only. The visible text: tags out, no-break spaces read as spaces. */
const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ');
const g = (cle: string, iso: string): GainGarde => ({ cle, gagneLe: new Date(iso) });
const SERIE = { debut: new Date('2026-01-12T09:00:00Z'), fin: new Date('2026-01-12T09:20:00Z') };

describe('GainDuMoment', () => {
  it('aucun gain, aucune serie, ou rien gagne dans sa serie : absent, aucun cadre vide', () => {
    expect(renderToStaticMarkup(<GainDuMoment gains={[]} serie={SERIE} />)).toBe('');
    expect(
      renderToStaticMarkup(
        <GainDuMoment gains={[g('niveau:installe', '2026-01-12T09:10:00Z')]} serie={null} />,
      ),
    ).toBe('');
    expect(
      renderToStaticMarkup(
        <GainDuMoment gains={[g('niveau:installe', '2026-01-11T09:10:00Z')]} serie={SERIE} />,
      ),
    ).toBe('');
  });

  it('ce que sa serie vient de gagner, nomme en mots, avec le lien vers Tes maitrises, sans aucun nombre', () => {
    const html = renderToStaticMarkup(
      <GainDuMoment
        gains={[
          g('palier:le-cadre:1', '2026-01-10T09:00:00Z'),
          g('palier:la-preparation:1', '2026-01-12T09:05:00Z'),
          g('niveau:installe', '2026-01-12T09:05:00Z'),
        ]}
        serie={SERIE}
      />,
    );
    const vu = texte(html);
    expect(vu).toContain(COPY['maitrises.gain.titre']);
    expect(vu).toContain('La préparation : palier Acquis');
    expect(vu).toContain('Niveau Installé');
    expect(vu).not.toContain('Le cadre');
    expect(html).toContain('href="/formation/maitrises"');
    expect(vu).not.toMatch(/\d/);
  });
});
