import { describe, expect, it } from 'vitest';

import { calendrier, noteDe, parEchelle, revientLe, type NoteReponse } from './calendrier';
import { MS_PAR_JOUR, RAPPELS_JOURS, RAPPELS_SUITE_JOURS } from './seuils';

/** When a notion comes back, for one member. Fictive answers on a fixed clock, in days after the proof. */
const J0 = Date.UTC(2026, 0, 10);
const jour = (j: number) => new Date(J0 + j * MS_PAR_JOUR);
const rep = (j: number, note: NoteReponse = 'sur') => ({ note, le: jour(j) });
/** The day, counted from the proof, at which the notion comes back. */
const revient = (...reponses: { note: NoteReponse; le: Date }[]) =>
  (parEchelle(reponses, jour(0)).getTime() - J0) / MS_PAR_JOUR;

describe('noteDe : la note d une reponse, sa certitude comprise', () => {
  it('juste en devinant compte comme un rate', () => {
    expect(noteDe({ reussie: true, certitude: 'devine' })).toBe('rate');
  });

  it('juste et plutot sur : hesite ; juste et certain : sur', () => {
    expect(noteDe({ reussie: true, certitude: 'plutot' })).toBe('hesite');
    expect(noteDe({ reussie: true, certitude: 'certain' })).toBe('sur');
  });

  it('fausse : un rate, quelle que soit la certitude', () => {
    for (const certitude of ['devine', 'plutot', 'certain'] as const)
      expect(noteDe({ reussie: false, certitude })).toBe('rate');
    expect(noteDe({ reussie: false })).toBe('rate');
  });

  it('une ligne sans certitude, juste, se lit sure', () => {
    expect(noteDe({ reussie: true })).toBe('sur');
  });
});

describe('parEchelle : le calendrier de repli, sans bibliotheque', () => {
  it('les jours de l echelle : 2, 7, 21, puis 45 et 90', () => {
    expect([...RAPPELS_JOURS, ...RAPPELS_SUITE_JOURS]).toEqual([2, 7, 21, 45, 90]);
  });

  it('aucune reponse depuis la preuve : deux jours apres', () => {
    expect(revient()).toBe(2);
  });

  it('juste et sur a chaque rappel, le jour dit : 7, 21, 45, 90', () => {
    expect(revient(rep(2))).toBe(7);
    expect(revient(rep(2), rep(7))).toBe(21);
    expect(revient(rep(2), rep(7), rep(21))).toBe(45);
    expect(revient(rep(2), rep(7), rep(21), rep(45))).toBe(90);
  });

  it('apres le quatre-vingt-dixieme jour elle revient encore, tous les 90 jours', () => {
    const tous = [rep(2), rep(7), rep(21), rep(45), rep(90)];
    expect(revient(...tous)).toBe(180);
    expect(revient(...tous, rep(180))).toBe(270);
    expect(revient(...tous, rep(180), rep(500))).toBe(590);
  });

  it('juste en hesitant : le meme ecart encore, depuis cette reponse', () => {
    expect(revient(rep(2, 'hesite'))).toBe(4);
    expect(revient(rep(2), rep(7, 'hesite'))).toBe(12);
  });

  it('hesitant deux fois au meme ecart : un cran de plus', () => {
    expect(revient(rep(2, 'hesite'), rep(4, 'hesite'))).toBe(9);
    // The third doubt starts a new pair: the same gap again, then one step more.
    const trois = [rep(2, 'hesite'), rep(4, 'hesite'), rep(9, 'hesite')];
    expect(revient(...trois)).toBe(14);
    expect(revient(...trois, rep(14, 'hesite'))).toBe(28);
  });

  it('un rate ou une reponse sure entre deux doutes : la paire recommence', () => {
    expect(revient(rep(2, 'hesite'), rep(4, 'rate'), rep(6, 'hesite'))).toBe(8);
    expect(revient(rep(2, 'hesite'), rep(4), rep(9, 'hesite'))).toBe(14);
  });

  it('une reponse avant son jour ne fait pas la paire', () => {
    expect(revient(rep(2, 'hesite'), rep(3, 'hesite'))).toBe(4);
  });

  it('toujours juste en hesitant : douze retours en un an, de plus en plus espaces', () => {
    const reponses: { note: NoteReponse; le: Date }[] = [];
    const jours: number[] = [];
    for (let j = revient(); j <= 365; j = revient(...reponses)) {
      jours.push(j);
      reponses.push(rep(j, 'hesite'));
    }
    expect(jours).toEqual([2, 4, 9, 14, 28, 42, 66, 90, 135, 180, 270, 360]);
  });

  it('un rate fait repartir l echelle du debut, depuis ce jour', () => {
    expect(revient(rep(2), rep(7), rep(21, 'rate'))).toBe(23);
    expect(revient(rep(2), rep(7), rep(21, 'rate'), rep(23))).toBe(28);
  });

  it('un rate avant son jour compte aussi', () => {
    expect(revient(rep(2), rep(3, 'rate'))).toBe(5);
  });

  it('juste avant son jour : la date ne bouge pas, ni plus tard ni plus tot', () => {
    expect(revient(rep(1))).toBe(2);
    expect(revient(rep(1), rep(1.5))).toBe(2);
    expect(revient(rep(2), rep(4))).toBe(7);
    expect(revient(rep(2), rep(4, 'hesite'))).toBe(7);
  });

  it('juste et sur longtemps apres : le premier ecart plus long que celui qu il vient de tenir', () => {
    expect(revient(rep(30))).toBe(75);
    expect(revient(rep(6))).toBe(20);
    expect(revient(rep(400))).toBe(490);
  });

  it('juste en hesitant longtemps apres : l ecart ne grandit pas', () => {
    expect(revient(rep(30, 'hesite'))).toBe(32);
  });

  it('les reponses d avant la preuve, et du meme instant, ne comptent pas', () => {
    expect(revient(rep(-30, 'rate'), rep(-3), rep(0))).toBe(2);
    expect(revient(rep(0, 'rate'))).toBe(2);
  });

  it('deux membres aux reponses differentes n ont pas la meme date', () => {
    expect(revient(rep(2, 'sur'))).not.toBe(revient(rep(2, 'hesite')));
  });
});

describe('revientLe : depuis ses tentatives', () => {
  const t = (j: number, o: { reussie?: boolean; binaire?: boolean; ordre?: number } = {}) => ({
    itemId: 'item-fictif',
    reussie: o.reussie ?? true,
    binaire: o.binaire ?? false,
    contexteNeuf: false,
    le: jour(j),
    ordre: o.ordre ?? 0,
  });

  it('les lit par date, dans quelque ordre qu on les donne, et ne change pas la liste recue', () => {
    const lignes = [t(7), t(2, { reussie: false })];
    const copie = [...lignes];
    expect(revientLe(lignes, jour(0))).toEqual(jour(21));
    expect(lignes).toEqual(copie);
  });

  it('a la meme heure, le rang departage : la derniere reponse du meme envoi l emporte', () => {
    const rate = t(2, { reussie: false, ordre: 0 });
    const juste = t(2, { ordre: 1 });
    expect(revientLe([juste, rate], jour(0))).toEqual(jour(4));
    expect(revientLe([t(2, { ordre: 0 }), t(2, { reussie: false, ordre: 1 })], jour(0))).toEqual(
      jour(4),
    );
  });

  it('une question a deux choix ne compte jamais, ratee ou juste', () => {
    expect(revientLe([t(2, { binaire: true })], jour(0))).toEqual(jour(2));
    expect(revientLe([t(2), t(3, { binaire: true, reussie: false })], jour(0))).toEqual(jour(7));
  });

  it('le calendrier servi est celui de l echelle', () => {
    expect(calendrier([rep(2)], jour(0))).toEqual(jour(7));
  });
});
