import { describe, expect, it } from 'vitest';

import { COPY } from './copy';
import { pourquoiRevient, type Pourquoi } from './pourquoi-revient';

const BASE: Pourquoi = {
  genre: 'faible',
  lieu: 'test',
  date: '12 janvier',
  numeroModule: 1,
  choix: ['Option fictive B'],
  question: 'Enonce fictif du point',
  memeQuestion: false,
};

describe('pourquoiRevient : la ligne « pourquoi maintenant », tiree de SA ligne', () => {
  it('cite le choix, la question et la date de sa ligne, au test du module', () => {
    const p = pourquoiRevient(BASE);
    expect(p.startsWith('Le 12 janvier, au test du module 1, tu as choisi')).toBe(true);
    expect(p).toContain('Option fictive B');
    expect(p).toContain('Enonce fictif du point');
    expect(p).not.toMatch(/[{}]/);
  });

  it('dit l endroit de sa ligne : la video, une revision', () => {
    expect(pourquoiRevient({ ...BASE, lieu: 'video' })).toContain('pendant la vidéo du module 1');
    expect(pourquoiRevient({ ...BASE, lieu: 'revision' })).toContain('à une révision');
  });

  it('plusieurs options choisies sont toutes citees', () => {
    expect(pourquoiRevient({ ...BASE, choix: ['Option un', 'Option deux'] })).toContain(
      'Option un ; Option deux',
    );
  });

  it('sans choix garde (ligne ancienne, liste vide) ou sans question : la phrase de secours, sans citation', () => {
    const secours = COPY['revoir.pourquoi.secours'].replace('{date}', '12 janvier');
    expect(pourquoiRevient({ ...BASE, choix: null })).toBe(secours);
    expect(pourquoiRevient({ ...BASE, choix: [] })).toBe(secours);
    expect(pourquoiRevient({ ...BASE, question: null })).toBe(secours);
    expect(pourquoiRevient({ ...BASE, lieu: null })).toBe(secours);
  });

  it('un rappel dit qu il a repondu juste, a sa date', () => {
    expect(pourquoiRevient({ ...BASE, genre: 'rappel' })).toBe(
      COPY['revoir.pourquoi.rappel'].replace('{date}', '12 janvier'),
    );
  });

  it('un point lu et jamais demande ne cite aucune reponse : sa revision l attend', () => {
    const p = pourquoiRevient({
      ...BASE,
      genre: 'lecture',
      lieu: null,
      choix: null,
      question: null,
    });
    expect(p).toBe(COPY['revoir.attend']);
    // He never answered on this point: nothing says he was right nor wrong.
    expect(p).not.toMatch(/répondu|choisi|juste|question/);
  });

  it('une notion d une seule question ajoute « C est la meme question »', () => {
    const p = pourquoiRevient({ ...BASE, memeQuestion: true });
    expect(p.endsWith(COPY['revoir.meme-question'])).toBe(true);
    expect(pourquoiRevient(BASE)).not.toContain(COPY['revoir.meme-question']);
  });

  it('jamais « il y a » ni une date qu il n a pas donnee : seule la date de sa ligne est ecrite', () => {
    for (const genre of ['faible', 'rappel'] as const)
      for (const lieu of ['test', 'video', 'revision', null] as const)
        for (const memeQuestion of [true, false]) {
          const p = pourquoiRevient({ ...BASE, genre, lieu, memeQuestion });
          expect(p).not.toContain('il y a');
          expect(p).toContain('Le 12 janvier,');
          expect(p).not.toMatch(/[{}]/);
        }
  });

  it('une option qui contient « {date} » est citee telle quelle, jamais remplie a son tour', () => {
    const p = pourquoiRevient({ ...BASE, choix: ['{date}'] });
    expect(p.split('{date}')).toHaveLength(2);
    expect(p.split('12 janvier')).toHaveLength(2);
  });
});
