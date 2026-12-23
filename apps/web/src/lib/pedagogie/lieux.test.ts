import { describe, expect, it } from 'vitest';

import { lieuxDe } from './lieux';

const BOUGIES = '@bougies ' + Array.from({ length: 10 }, (_, i) => `${100 + i * 10},${120 + i * 10},${90 + i * 10},${115 + i * 10}`).join(' '); // prettier-ignore
const servi = (...marques: string[]) => ({
  attributs: { id: 'question', paire: 'EURUSD', unite: 'H4', prix: 'video' },
  texte: [BOUGIES, ...marques].join('\n'),
});
const STOPS = ['@trait 1 260 stop 1', '@trait 1 230 stop 2', '@trait 1 80 stop 3'];

describe('lieuxDe : les reponses qui sont des lieux du graphique', () => {
  it('trois niveaux, dans l ordre des options, jamais dans celui du dessin', () => {
    const l = lieuxDe(servi(...STOPS), ['Le stop 3.', 'Le stop 1.', 'Le stop 2.'])!;
    expect(l.map((x) => x.nom)).toEqual(['stop 3', 'stop 1', 'stop 2']);
    expect(l.every((x) => x.x === null)).toBe(true);
    // The highest price is the highest on the screen.
    expect(l[1]!.y).toBeLessThan(l[2]!.y);
    expect(l[2]!.y).toBeLessThan(l[0]!.y);
  });

  it('trois bougies : chacune a sa place, son nom est la lettre du dessin', () => {
    const l = lieuxDe(servi('@bougie 2 A', '@bougie 5 B', '@bougie 9 C'), [
      'La bougie A.',
      'La bougie B.',
      'La bougie C.',
    ])!;
    expect(l.map((x) => x.nom)).toEqual(['A', 'B', 'C']);
    expect(l.map((x) => x.x)).toEqual([15, 45, 85]);
  });

  it('une seule reponse sans lieu, ou aucun graphique lisible : il repond en mots', () => {
    expect(lieuxDe(servi(...STOPS), ['Le stop 1.', 'Le stop 2.', 'Aucun des deux.'])).toBeNull();
    expect(lieuxDe(servi(...STOPS), ['Au-dessus de la zone.', 'Dans la zone.'])).toBeNull();
    expect(lieuxDe(undefined, ['Le stop 1.', 'Le stop 2.'])).toBeNull();
    expect(lieuxDe({ attributs: {}, texte: 'rien' }, ['Le stop 1.', 'Le stop 2.'])).toBeNull();
  });
});
