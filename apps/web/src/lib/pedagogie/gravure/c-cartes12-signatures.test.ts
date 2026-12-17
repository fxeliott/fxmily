import { describe, expect, it } from 'vitest';

import { BOITE, signatureDe, type SorteDeTrait } from './c-cartes12-signatures';

/** The names as the card writes them. */
const NOMS = ['Chasseur de signaux', 'Touriste', 'Pressé', 'Collectionneur', 'Fantôme'] as const;
const traits = (nom: string, sorte: SorteDeTrait) =>
  signatureDe(nom)!.filter((t) => t.sorte === sorte);
/** The points a trace goes through: the end of each of its orders. */
function places(d: string): (readonly [number, number])[] {
  const out: (readonly [number, number])[] = [];
  let [x, y] = [0, 0];
  for (const [, ordre, reste] of d.matchAll(/([MLCHVhva])([^MLCHVhvaZ]*)/g)) {
    const n = (reste!.match(/-?[\d.]+/g) ?? []).map(Number);
    const [a, b] = [n[n.length - 2]!, n[n.length - 1]!];
    if (ordre === 'H') x = b;
    else if (ordre === 'V') y = b;
    else if (ordre === 'h') x += b;
    else if (ordre === 'v') y += b;
    else if (ordre === 'a') [x, y] = [x + a, y + b];
    else [x, y] = [a, b];
    out.push([x, y]);
  }
  return out;
}
const xs = (d: string) => places(d).map(([x]) => x);

describe('les cinq signatures de la carte 2', () => {
  it('chaque nom a la sienne, toutes differentes, calculee une fois', () => {
    const dessins = NOMS.map((nom) => JSON.stringify(signatureDe(nom)));
    expect(new Set(dessins).size).toBe(5);
    expect(dessins.every((d) => d.length > 100)).toBe(true);
    expect(signatureDe('Touriste') === signatureDe('Touriste')).toBe(true);
  });

  it('une signature suit le nom, pas sa place : capitale, accent et suite du nom ne changent rien', () => {
    expect(signatureDe('presse') === signatureDe('Pressé')).toBe(true);
    expect(signatureDe('chasseur') === signatureDe('Chasseur de signaux')).toBe(true);
  });

  it('un nom sans dessin n en emprunte aucun', () => {
    for (const nom of ['Profil fictif', '', 'constructor', 'Chasseurs'])
      expect(signatureDe(nom)).toBeNull();
  });

  it('chacune tient dans sa boite, son trait compris', () => {
    for (const nom of NOMS)
      for (const { d } of signatureDe(nom)!) {
        expect(d).not.toMatch(/NaN|Infinity|undefined/);
        for (const [x, y] of places(d)) {
          expect(x).toBeGreaterThanOrEqual(1.25);
          expect(x).toBeLessThanOrEqual(BOITE.largeur - 1.25);
          expect(y).toBeGreaterThanOrEqual(1.25);
          expect(y).toBeLessThanOrEqual(BOITE.hauteur - 1.25);
        }
      }
  });

  it('une seule matiere : chaque signature est une courbe et sa lumiere', () => {
    for (const nom of NOMS) {
      const sortes = signatureDe(nom)!.map((t) => t.sorte);
      expect([nom, sortes.some((s) => ['courbe', 'sourde', 'efface'].includes(s))]).toEqual([
        nom,
        true,
      ]);
      expect([nom, sortes.some((s) => ['aire', 'nuee'].includes(s))]).toEqual([nom, true]);
    }
  });

  it('une ligne est une courbe : jamais un morceau droit, sauf le sol de sa lumiere et la meche d une bougie', () => {
    for (const nom of NOMS)
      for (const { sorte, d } of signatureDe(nom)!)
        if (['courbe', 'sourde', 'efface'].includes(sorte)) expect(d).not.toMatch(/[LHVhv]/);
  });

  it('une bougie est pleine, a coins doux, et dit son sens par son ouverture et sa cloture', () => {
    const corps = traits('Chasseur de signaux', 'corps');
    expect(corps.map((t) => t.sens)).toEqual(['hausse', 'baisse', 'hausse']);
    for (const { d } of corps) {
      expect(d.match(/a4 4 0 0 1/g)!.length).toBe(4);
      expect(d.endsWith('Z')).toBe(true);
    }
    // Its wick goes past its body on both sides.
    traits('Chasseur de signaux', 'meche').forEach((m, k) => {
      const ys = places(m.d).map(([, y]) => y);
      const cs = places(corps[k]!.d).map(([, y]) => y);
      expect(Math.min(...ys)).toBeLessThan(Math.min(...cs));
      expect(Math.max(...ys)).toBeGreaterThan(Math.max(...cs));
    });
  });

  it('le chasseur n a que des coups isoles : de longs vides entre eux, ou le marche passe en sourdine', () => {
    const s = signatureDe('Chasseur de signaux')!;
    const coups = s.filter((t) => t.sens !== undefined);
    const tous = coups.flatMap((t) => xs(t.d)).sort((a, b) => a - b);
    const vides = tous.slice(1).map((x, k) => x - tous[k]!);
    expect(vides.filter((v) => v > 20).length).toBe(2);
    // The market goes from one end to the other, behind them.
    expect(s.filter((t) => t.sens === undefined).map((t) => t.sorte)).toEqual(['aire', 'sourde']);
    const marche = xs(traits('Chasseur de signaux', 'sourde')[0]!.d);
    expect([marche[0]! < 6, marche[marche.length - 1]! > 114]).toEqual([true, true]);
    expect(s.slice(0, 2).every((t) => t.sens === undefined)).toBe(true);
  });

  it('le marche du chasseur se tient : chaque bougie repart du prix ou l autre a fini, et la ligne vient a elle', () => {
    const corps = traits('Chasseur de signaux', 'corps').map((t) => {
      const ys = places(t.d).map(([, y]) => y);
      const [de, a] = [Math.min(...ys), Math.max(...ys)];
      const px = places(t.d).map(([x]) => x);
      const milieu = (Math.min(...px) + Math.max(...px)) / 2;
      return t.sens === 'hausse'
        ? { ouvre: a, ferme: de, milieu }
        : { ouvre: de, ferme: a, milieu };
    });
    for (const k of [1, 2]) expect(corps[k]!.ouvre).toBe(corps[k - 1]!.ferme);
    const ligne = places(traits('Chasseur de signaux', 'sourde')[0]!.d);
    for (const { ouvre, ferme, milieu } of corps) {
      const avant = ligne.filter(([x]) => x < milieu).at(-1)!;
      const apres = ligne.find(([x]) => x > milieu)!;
      expect([avant[1], apres[1]]).toEqual([ouvre, ferme]);
    }
  });

  it('le touriste revient d ou il etait parti ; le marche continue sans lui, en sourdine', () => {
    const passage = places(traits('Touriste', 'courbe')[0]!.d);
    const [debut, fin] = [passage[0]!, passage[passage.length - 1]!];
    expect(Math.abs(debut[1] - fin[1])).toBeLessThan(1);
    expect(Math.min(...passage.map(([, y]) => y))).toBeLessThan(debut[1] - 25);
    const suite = places(traits('Touriste', 'sourde')[0]!.d);
    expect(suite[0]).toEqual(fin);
    expect(suite[suite.length - 1]![0]).toBeGreaterThan(110);
    expect(suite[suite.length - 1]![1]).toBeLessThan(fin[1] - 15);
    // He stops at a point, where he left.
    expect(places(traits('Touriste', 'point')[0]!.d)[0]).toEqual(fin);
  });

  it('le presse monte de plus en plus raide, puis tombe bien plus vite qu il n est monte, et n en revient pas', () => {
    const pente = places(traits('Pressé', 'courbe')[0]!.d);
    const i = pente.reduce((k, [, y], j) => (y < pente[k]![1] ? j : k), 0);
    const [sommet, sol] = [pente[i]!, pente[pente.length - 1]!];
    const aMi = (liste: typeof pente) =>
      liste.find(([, y]) => Math.abs(y - (sommet[1] + sol[1]) / 2) < 4)![0];
    const [montee, chute] = [sommet[0] - aMi(pente.slice(0, i)), aMi(pente.slice(i)) - sommet[0]];
    expect(montee).toBeGreaterThan(1.8 * chute);
    expect(sol[1]).toBeGreaterThan(sommet[1] + 30);
    expect(pente.slice(i + 15).every(([, y]) => y > sommet[1] + 30)).toBe(true);
  });

  it('le collectionneur empile quatre lignes, chacune plus sourde que celle du dessus, sans se toucher', () => {
    const lignes = traits('Collectionneur', 'courbe');
    expect(lignes.length).toBe(4);
    const forces = lignes.map((t) => t.force ?? 1);
    expect(forces[0]).toBe(1);
    expect(forces).toEqual([...forces].sort((a, b) => b - a));
    expect(new Set(forces).size).toBe(4);
    for (let k = 1; k < 4; k++) {
      const [dessus, dessous] = [places(lignes[k - 1]!.d), places(lignes[k]!.d)];
      dessous.forEach(([, y], j) => expect(y - dessus[j]![1]).toBeGreaterThan(5));
    }
    // Each one has its own light, no stronger than itself.
    expect(traits('Collectionneur', 'aire').map((t) => t.force ?? 1)).toEqual(forces);
  });

  it('le fantome est une seule ligne qui s efface, et bouge de moins en moins', () => {
    const s = signatureDe('Fantôme')!;
    expect(s.map((t) => t.sorte)).toEqual(['nuee', 'efface']);
    const p = places(s[1]!.d);
    const ample = (liste: typeof p) => {
      const ys = liste.map(([, y]) => y);
      return Math.max(...ys) - Math.min(...ys);
    };
    const tiers = Math.floor(p.length / 3);
    const amples = [0, 1, 2].map((k) => ample(p.slice(k * tiers, (k + 1) * tiers)));
    expect(amples).toEqual([...amples].sort((a, b) => b - a));
    expect(amples[2]).toBeLessThan(amples[0]! / 2);
  });
});
