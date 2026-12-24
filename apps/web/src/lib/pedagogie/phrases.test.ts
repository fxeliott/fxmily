import { describe, expect, it } from 'vitest';

import { couperEnonce, nomDuLieu, phrases, visee } from './phrases';

describe('phrases : le texte de la banque, coupe et jamais reecrit', () => {
  it('recolle, chaque texte est le meme, signe pour signe', () => {
    for (const t of [
      'Une phrase. Une autre\u202f? Et la fin',
      "Un compte dit\u00a0: «\u00a0Copie. Tu n'as rien a faire.\u00a0» Que fais-tu\u202f?",
      '  Des espaces.   Gardes.  ',
      '',
      'Rien qui finisse',
    ])
      expect(phrases(t).join('')).toBe(t);
  });

  it('un point dans une citation ouverte ne coupe rien', () => {
    expect(phrases('Il dit « Copie. Attends. » Que fais-tu ?')).toEqual([
      'Il dit « Copie. Attends. » ',
      'Que fais-tu ?',
    ]);
  });

  it('un nombre a point ne coupe pas', () => {
    expect(phrases('Le risque est de 0.5 lot. Tu gardes.')).toHaveLength(2);
  });

  it('l enonce : ce qui est raconte, puis ce qui est demande ; une seule phrase est la demande', () => {
    expect(couperEnonce('Tu perds. Puis le prix repart. Que fais-tu ?')).toEqual({
      recit: 'Tu perds. Puis le prix repart. ',
      demande: 'Que fais-tu ?',
    });
    expect(couperEnonce('Que fais-tu ?')).toEqual({ recit: '', demande: 'Que fais-tu ?' });
  });
});

describe('visee : de quelle reponse parle une phrase', () => {
  const STOPS = ['Le stop 1.', 'Le stop 2.', 'Le stop 3.'];
  it('la reponse nommee ; deux nommees, la bonne', () => {
    expect(visee(STOPS, 1, 'Le stop 1 est dans la zone.')).toBe(0);
    expect(visee(STOPS, 1, 'Entre le stop 1 et le stop 3, rien ne tient.')).toBe(1);
    expect(visee(['La bougie A.', 'La bougie B.'], 0, 'Ici, la bougie B casse tout.')).toBe(1);
  });
  it('« X tente parce que » : la fausse qu elle demonte ; sinon la bonne', () => {
    const o = ['Tu changes de méthode', 'Tu refais pareil', 'Tu ne recommences pas'];
    expect(visee(o, 1, 'Changer de méthode tente parce que tu viens de perdre.')).toBe(0);
    expect(visee(o, 1, 'La carte range ce trade.')).toBe(1);
  });
  it('le nom d un lieu, sans son article ni son point', () => {
    expect(STOPS.map(nomDuLieu)).toEqual(['stop 1', 'stop 2', 'stop 3']);
  });
});
