import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));

import { lireCarte } from '@/lib/pedagogie/lecon/schema';

import { CarteLecon } from './carte-lecon';
import { jugerCarte } from './schemas/juger-dessins';

const BLOC = (corps: string) => `::: graphique id=un-marche paire=EURUSD unite=H4 prix=video
Regarde la fin du marche [100000 16:53].
@bougies 100,130,90,120 120,160,110,150 150,190,145,180 180,220,170,210 210,260,200,250
@bougies 250,255,205,215 215,220,175,180 180,190,140,150 150,155,110,120 120,125,95,120
${corps}
:::
`;
const QUESTION = '\n::: question-libre id=q\nEcris ta lecture.\n:::\n';
const rendre = (texte: string, indice: number) =>
  renderToStaticMarkup(
    <CarteLecon
      numero={1}
      total={1}
      titre="Titre"
      videoId="100000"
      noeuds={lireCarte(texte)}
      faites={[]}
      production={{ indice, cle: 'm.q' }}
      envoyer={() => Promise.reject(new Error('no answer is sent here'))}
    />,
  );

describe('bloc graphique : une image qui ne dit pas son marche', () => {
  const sans = (paire: string, unite: string) =>
    rendre(BLOC('').replace('paire=EURUSD unite=H4', `paire=${paire} unite=${unite}`), 9);

  it('paire inconnue : l en-tete dit l unite seule, le lecteur d ecran aussi', () => {
    const html = sans('inconnue', 'H4');
    expect(/<p class="fx-graphique-tete"[^>]*>(.*?)<\/p>/.exec(html)![1]!.trim()).toBe('H4');
    expect(html).toContain('aria-label="Graphique en bougies, en H4, 10 bougies."');
    expect(html).not.toContain('inconnue');
  });

  it('unite inconnue : la paire seule', () => {
    const html = sans('EURUSD', 'inconnue');
    expect(/<p class="fx-graphique-tete"[^>]*>(.*?)<\/p>/.exec(html)![1]!.trim()).toBe(
      '<b>EURUSD</b>',
    );
    expect(html).toContain('aria-label="Graphique en bougies, EURUSD, 10 bougies."');
  });

  it('les deux inconnues : aucun en-tete, et le nombre de bougies pour qui ecoute', () => {
    const html = sans('inconnue', 'inconnue');
    expect(html).not.toContain('fx-graphique-tete');
    expect(html).toContain('aria-label="Graphique en bougies, 10 bougies."');
    expect(html).not.toContain('inconnue');
  });

  it('la garde des dessins l accepte, et ne lit nulle part le mot « inconnue »', () => {
    const juge = jugerCarte(
      BLOC('').replace('paire=EURUSD unite=H4', 'paire=inconnue unite=inconnue'),
    );
    expect(juge.refus).toEqual([]);
    expect(juge.dessins[0]!.rendu).toMatch(/^Regarde la fin du/);
    expect(juge.dessins[0]!.rendu).not.toContain('inconnue');
  });
});

describe('bloc graphique : dessine par le serveur', () => {
  const html = rendre(BLOC('@bougie 9-10 la fin\n@zone 1 170 165 la zone'), 9);

  it('les dix bougies sont la, chacune dans sa couleur, une cloture egale comprise', () => {
    expect(html.match(/class="fx-bougie"/g)).toHaveLength(10);
    const hausses = /data-bougie="hausse"[\s\S]*?<\/svg>/.exec(html)![0];
    expect(hausses.match(/class="fx-bougie"/g)).toHaveLength(5);
    expect(html).not.toContain('height="0%"');
    // Ten candles on a desk: a field kept narrow, never a flattened market.
    expect(html).toContain('max-width:480px');
  });

  it('un lecteur d ecran entend le marche et les mots du dessin, une seule fois', () => {
    expect(html).toContain('role="img"');
    expect(html).toContain(
      'aria-label="Graphique en bougies, EURUSD en H4, 10 bougies. la fin, la zone."',
    );
  });

  it('la minute de la legende n est pas lue comme un texte, aucun credit TradingView', () => {
    expect(html).toContain('Regarde la fin du ');
    expect(html).not.toContain('[100000');
    expect(html).not.toContain('TradingView');
  });

  it('rien ne bouge au repos : le serveur rend le dessin fini', () => {
    expect(html).not.toContain('data-joue');
  });

  it('apres la question, il attend la reponse, comme une capture', () => {
    expect(rendre(BLOC('') + QUESTION, 1)).not.toContain('data-attente');
    expect(rendre(QUESTION + BLOC(''), 0)).toContain('data-attente');
  });

  it('la garde des dessins le connait : juge, et refuse quand il ne se lit pas', () => {
    const juste = jugerCarte(BLOC(''));
    expect(juste.refus).toEqual([]);
    expect(juste.dessins[0]).toMatchObject({ type: 'graphique', attributs: { id: 'un-marche' } });
    expect(juste.dessins[0]!.rendu).toContain('EURUSD H4');
    expect(jugerCarte(BLOC('@cercle 3')).refus).toEqual([{ id: 'un-marche', raison: 'rien' }]);
  });
});
