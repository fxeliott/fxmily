// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { EtapesDuModuleVue, ParcoursVue } from '@/components/pedagogie/parcours-vue';
import { COPY } from '@/lib/pedagogie/copy';
import { ORDRE, publication } from '@/lib/pedagogie/parcours';
import { A_VENIR } from '@/lib/pedagogie/videos-a-venir';
import { etapesDuModule, stationsDuParcours } from '@/lib/pedagogie/vue-parcours';

/**
 * The seven modules along the line: their names, and one at a time what each one says. The line draws a point beside each
 * name from the state it carries (`data-ligne-station`) ; no image, no lock, nothing fetched.
 */
const AVANT = { entreeVue: false, module: null, etape: null };
type Ou = Parameters<typeof stationsDuParcours>[0];
const DEUX = publication(ORDRE.slice(0, 2));
const rendre = (ou: Ou = AVANT, p = DEUX, aVenir = {}) => {
  const { container } = render(
    <ParcoursVue stations={stationsDuParcours(ou, p)} aVenir={aVenir} />,
  );
  return [...container.querySelectorAll<HTMLElement>('.fx-ligne-route > li')];
};
const meta = (li: Element) => li.querySelector('.fx-ligne-station-meta')?.textContent ?? null;
const FERME = COPY['rail.ferme'].replace('{preuve}', () => COPY['preuve.module-precedent-franchi']);

afterEach(cleanup);

describe('« Ton parcours » le long de la ligne', () => {
  it('sept noms dans l ordre, leur numero dit une fois, leur etat pose pour la ligne', () => {
    const lis = rendre();
    expect(lis.map((li) => li.querySelector('summary')!.lastChild!.textContent)).toEqual(
      ORDRE.map((id) => COPY[`module.${id}.nom` as keyof typeof COPY]),
    );
    expect(lis.map((li) => li.querySelector('.fx-ligne-station-numero')!.textContent)).toEqual(
      ORDRE.map((_, i) => String(i + 1)),
    );
    for (const li of lis)
      expect(li.querySelector('.fx-ligne-station-numero')!.getAttribute('aria-hidden')).toBe(
        'true',
      );
    expect(
      lis.map((li) => li.querySelector('summary')!.getAttribute('data-ligne-station')),
    ).toEqual(['courant', 'plus-tard', ...Array.from({ length: 5 }, () => 'a-venir')]);
  });

  it('le sien est ouvert et dit ou il en est ; un ferme dit pourquoi ; un a venir le dit une seule fois', () => {
    const lis = rendre();
    expect(lis.map((li) => li.querySelector('details')!.hasAttribute('open'))).toEqual([
      true,
      ...Array.from({ length: 6 }, () => false),
    ]);
    expect(meta(lis[0]!)).toBe('Tu es ici\u00a0· 19 min\u00a0· 0 sur 5 étapes');
    expect(meta(lis[1]!)).toBe('38 min');
    expect(lis[1]!.textContent).toContain(FERME);
    expect(meta(lis[5]!)).toBeNull();
    expect(lis[5]!.querySelector('.fx-ligne-station-corps')!.textContent).toBe(
      COPY['etat-ecran.module-a-venir.texte'],
    );
  });

  it('un module fait est « Franchi », jamais « Valide » ; tout fait, le premier s ouvre', () => {
    const fait = rendre({ entreeVue: true, module: ORDRE[1]!, etape: 'video' });
    expect(meta(fait[0]!)).toBe('Franchi\u00a0· 19 min');
    expect(fait[0]!.textContent).not.toContain(COPY['etat-module.valide']);
    expect(fait[0]!.textContent).not.toContain(FERME);
    cleanup();
    const tout = rendre({ entreeVue: true, module: null, etape: null });
    expect(tout.findIndex((li) => li.querySelector('details')!.hasAttribute('open'))).toBe(0);
    expect(tout.filter((li) => li.getAttribute('aria-current'))).toHaveLength(0);
  });

  it('la ligne « a venir » d un module ouvert sans video prend la place de sa duree absente', () => {
    const p = publication(ORDRE.slice(0, 3));
    const ou: Ou = { entreeVue: true, module: 'prop-firms', etape: 'carte' };
    expect(meta(rendre(ou, p)[2]!)).toContain(COPY['rail.sans-video']);
    cleanup();
    const li = rendre(ou, p, A_VENIR)[2]!;
    expect(li.textContent).not.toContain(COPY['rail.sans-video']);
    expect(li.querySelector('.fx-ligne-station-a-venir')!.textContent).toBe(A_VENIR['prop-firms']);
  });
});

describe('les etapes du module, en mots', () => {
  it('une ligne par etape : faite ou ouverte se dit, une fermee dit ce qui l ouvre, un lien seulement s il a une adresse', () => {
    const etapes = etapesDuModule('independance-education', {
      entreeVue: true,
      module: 'independance-education',
      etape: 'carte',
    }).map((e) => (e.type === 'carte' ? { ...e, href: '/formation/fictif/carte' } : e));
    const { container } = render(<EtapesDuModuleVue etapes={etapes} />);
    const lis = [...container.querySelectorAll('li')];
    expect(lis).toHaveLength(etapes.length);
    expect(lis[0]!.textContent).toContain(COPY['etape.faite']);
    expect(lis[1]!.textContent).toContain(COPY['etape.ouverte']);
    expect(lis[2]!.textContent).toContain(COPY['preuve.interaction-de-carte-soumise']);
    expect([...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/formation/fictif/carte',
    ]);
    expect(container.querySelectorAll('img')).toHaveLength(0);
  });

  it('une etape dont l ecran est la page meme n est pas un lien : la liste est dans une feuille posee dessus', () => {
    const etapes = etapesDuModule('independance-education', {
      entreeVue: true,
      module: 'independance-education',
      etape: 'auto-evaluation',
    }).map((e) => (e.type === 'auto-evaluation' ? { ...e, href: '#etape-auto-evaluation' } : e));
    const { container } = render(<EtapesDuModuleVue etapes={etapes} />);
    expect(container.querySelectorAll('a')).toHaveLength(0);
    expect(container.querySelector('[data-etat="ouverte"]')!.textContent).toContain(
      COPY['etape.type.auto-evaluation'],
    );
  });
});
