// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ModuleSuivantVue } from '@/components/pedagogie/module-suivant';
import type { CouvertureServie } from '@/lib/pedagogie/illustrations';
import { PUBLICATION } from '@/lib/pedagogie/parcours';
import { stationsDuParcours } from '@/lib/pedagogie/vue-parcours';

const AVANT = { entreeVue: false, module: null, etape: null };
const SUIVANT = stationsDuParcours(AVANT, PUBLICATION)[1]!;
const COUVERTURE = {
  fond: { clair: '/fictif/m2-clair.webp', sombre: '/fictif/m2-sombre.webp' },
  calques: [{ clair: '/fictif/m2-p1-clair.webp', sombre: '/fictif/m2-p1-sombre.webp' }],
} as unknown as CouvertureServie;

describe('le module suivant montre son objet eteint', () => {
  afterEach(cleanup);

  it('avec une couverture : son fond seul, dans les deux themes, jamais un calque', () => {
    const { container } = render(<ModuleSuivantVue station={SUIVANT} couverture={COUVERTURE} />);
    const sources = [...container.querySelectorAll('.fx-suivant img')].map(
      (i) => i.getAttribute('src') ?? '',
    );
    expect(sources).toEqual(['/fictif/m2-clair.webp', '/fictif/m2-sombre.webp']);
    expect(container.querySelector('.fx-suivant .fx-tuile')).toBeNull();
  });

  it('sans couverture : la tuile neutre, aucune image', () => {
    const { container } = render(<ModuleSuivantVue station={SUIVANT} />);
    expect(container.querySelectorAll('.fx-suivant img')).toHaveLength(0);
    expect(container.querySelector('.fx-suivant .fx-tuile')).not.toBeNull();
  });

  it('le cadenas reste pose sur l image', () => {
    const { container } = render(<ModuleSuivantVue station={SUIVANT} couverture={COUVERTURE} />);
    expect(container.querySelector('.fx-suivant .fx-station-vignette .fx-cadenas')).not.toBeNull();
  });
});
