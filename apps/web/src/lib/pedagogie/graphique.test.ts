import { describe, expect, it } from 'vitest';

import { refusDessins } from '../../../../../scripts/pedagogie/lib/dessins.mjs';

import { COPY } from './copy';
import {
  BORNES_GRAPHIQUE,
  CADRES_GRAPHIQUE,
  MOTS_POSITION,
  UNITES_GRAPHIQUE,
  champDe,
  lireGraphique,
  lireGraphiqueDeQuestion,
  placerMots,
  pousseeDe,
} from './graphique';
import { LeconSchema, assembler, CHOIX_NEUTRE, lireCarte } from './lecon/schema';
import { OBJECTIFS } from './objectifs';
import { UNITES } from './pratique/exercice';

const ATTRIBUTS = { id: 'un-marche', paire: 'EURUSD', unite: 'H4', prix: 'video' };
/** A rise then a fall, invented: ten candles, each opening where the one before closed. */
const BOUGIES =
  '@bougies 100,130,90,120 120,160,110,150 150,190,145,180 180,220,170,210 210,260,200,250 ' +
  '250,255,205,215 215,220,175,180 180,190,140,150 150,155,110,120 120,125,95,100';
const texte = (...plus: string[]) => ['Regarde la fin du marche.', BOUGIES, ...plus].join('\n');
const fautes = (corps: string, attributs: Record<string, string> = ATTRIBUTS) =>
  lireGraphique(attributs, corps).fautes;

describe('bloc graphique : ferme, borne, refuse par son nom', () => {
  it('un marche et tous ses reperes se lisent', () => {
    const { graphique, fautes: f } = lireGraphique(
      ATTRIBUTS,
      texte(
        '@trait 5 260 plus haut',
        '@origine vente 5',
        '@bougie 9-10 la fin',
        '@chemin 10,100 12,130 14,60',
      ),
    );
    expect(f).toEqual([]);
    expect(graphique?.bougies).toHaveLength(10);
    expect(graphique?.legende).toBe('Regarde la fin du marche.');
    expect(graphique?.reperes.map((r) => r.sorte)).toEqual([
      'trait',
      'origine',
      'bougie',
      'chemin',
    ]);
  });

  it.each([
    ['un haut sous le corps', texte('@bougies 100,105,90,120'), 'le haut et le bas tiennent'],
    ['un bas au-dessus du corps', texte('@bougies 100,130,101,120'), 'le haut et le bas tiennent'],
    ['une bougie a trois prix', texte('@bougies 100,130,90'), 'ouverture,haut,bas,cloture'],
    ['un prix a virgule', texte('@bougies 1.0,2,0,1'), 'ouverture,haut,bas,cloture'],
    ['un marche de deux bougies', 'Vois.\n@bougies 1,2,0,1 1,3,0,2', 'bougies : 8 a 90'],
    ['trop de bougies', texte('@bougies ' + '5,9,1,6 '.repeat(90)), 'bougies : 8 a 90'],
    ['sans legende', BOUGIES, 'legende'],
    ['un repere inconnu', texte('@cercle 4'), 'repere inconnu : cercle'],
    ['une bougie hors du marche', texte('@bougie 11 la fin'), 'bougie : son rang'],
    ['une zone a l envers', texte('@zone 2 100 120 ma zone'), 'zone :'],
    ['un chemin qui recule', texte('@chemin 10,100 9,120'), 'chemin :'],
    ['un chemin trop loin', texte('@chemin 10,100 41,120'), 'chemin :'],
    ['un stop du mauvais cote', texte('@position achat 8 150 160 200'), 'position :'],
    ['un mot trop long', texte('@bougie 9 ' + 'mot '.repeat(8)), 'mot trop long'],
  ])('%s est refuse', (_, corps, dit) => {
    expect(fautes(corps).join(' ; ')).toContain(dit);
    expect(lireGraphique(ATTRIBUTS, corps).graphique).toBeNull();
  });

  it.each([
    [{ ...ATTRIBUTS, unite: 'M15' }, 'unite inconnue'],
    [{ ...ATTRIBUTS, paire: 'eurusd' }, 'paire'],
    [{ ...ATTRIBUTS, paire: 'EURU' }, 'paire'],
    [{ ...ATTRIBUTS, prix: 'devine' }, 'prix : video ou histdata'],
    [{ ...ATTRIBUTS, source: 'tradingview' }, 'attribut inconnu : source'],
    [{ paire: 'EURUSD', unite: 'H4', prix: 'video' }, 'graphique sans id'],
  ])('un attribut faux est refuse : %o', (attributs, dit) => {
    expect(fautes(texte(), attributs as Record<string, string>).join(' ; ')).toContain(dit);
  });

  it('un indice a trois lettres se lit comme une paire : le DXY, qu il regarde a cote', () => {
    expect(fautes(texte(), { ...ATTRIBUTS, paire: 'DXY' })).toEqual([]);
  });

  it('une paire et une unite illisibles sur l image se disent inconnues, jamais inventees', () => {
    const lu = (plus: Record<string, string>) =>
      lireGraphique({ ...ATTRIBUTS, ...plus }, texte()).graphique;
    expect(lu({ paire: 'inconnue' })).toMatchObject({ paire: null, unite: 'H4' });
    expect(lu({ unite: 'inconnue' })).toMatchObject({ paire: 'EURUSD', unite: null });
    expect(lu({ paire: 'inconnue', unite: 'inconnue' })).toMatchObject({
      paire: null,
      unite: null,
    });
  });

  it.each([
    [{ ...ATTRIBUTS, paire: 'inconnue', prix: 'histdata' }, 'inconnue : sur une image de la video'],
    [{ ...ATTRIBUTS, unite: 'inconnue', prix: 'histdata' }, 'inconnue : sur une image de la video'],
    [{ ...ATTRIBUTS, paire: 'INCONNUE' }, 'paire : trois ou six lettres'],
    [{ id: 'un-marche', unite: 'H4', prix: 'video' }, 'paire : trois ou six lettres'],
    [{ id: 'un-marche', paire: 'inconnue', prix: 'video' }, 'unite inconnue'],
  ])('une paire ou une unite tue n est pas une inconnue : %o', (attributs, dit) => {
    expect(fautes(texte(), attributs as Record<string, string>).join(' ; ')).toContain(dit);
  });

  it('les unites sont celles de la pratique, les mots de la position ceux de copy.ts', () => {
    expect(UNITES_GRAPHIQUE).toEqual(UNITES);
    expect(MOTS_POSITION).toEqual({
      entree: COPY['carte.graphique.entree'],
      stop: COPY['carte.graphique.stop'],
      sortie: COPY['carte.graphique.sortie'],
    });
  });
});

describe('bloc graphique : aucun mot sur le marche', () => {
  const lire = (...plus: string[]) => lireGraphique(ATTRIBUTS, texte(...plus)).graphique!;

  it('chaque mot reste dans le cadre et ne touche aucune bougie, a toute largeur', () => {
    const g = lire('@trait 5 260 plus haut', '@bougie 9-10 la fin', '@bougie 1 le depart');
    const { places, x, y, demi } = { ...champDe(g), places: placerMots(g).places };
    expect(places).toHaveLength(3);
    for (const { largeur, hauteur } of CADRES_GRAPHIQUE)
      for (const m of places) {
        const l = m.mot.length * 8;
        const gauche = (m.x / 100) * largeur - m.part * l;
        const haut = (m.y / 100) * hauteur + m.dy;
        expect(gauche).toBeGreaterThanOrEqual(0);
        expect(gauche + l).toBeLessThanOrEqual(largeur);
        expect(haut).toBeGreaterThanOrEqual(0);
        expect(haut + 18).toBeLessThanOrEqual(hauteur);
        g.bougies.forEach((b, i) => {
          const [bg, bd] = [x(i + 1) - demi, x(i + 1) + demi].map((v) => (v / 100) * largeur);
          const [bh, bb] = [y(b[1]), y(b[2])].map((v) => (v / 100) * hauteur);
          const touche = gauche < bd! && bg! < gauche + l && haut < bb! && bh! < haut + 18;
          expect(touche, `${m.mot} sur la bougie ${i + 1} a ${largeur} px`).toBe(false);
        });
      }
  });

  it('le mot d une zone sans place passe dans la cle ; deux zones sans place : refuse', () => {
    const une = lire('@zone 1 170 165 la zone de la semaine');
    expect(placerMots(une).cle).toEqual([{ mot: 'la zone de la semaine', sorte: 'zone' }]);
    expect(placerMots(une).places).toEqual([]);
    const deux = texte(
      '@zone 1 170 165 la zone de la semaine',
      '@zone 1 160 155 la zone du mois passe',
    );
    expect(fautes(deux).join()).toContain('mot sans place : la zone de la semaine');
  });

  it('deux mots pour la meme bougie : l un dessous, l autre dessus', () => {
    const [a, b] = placerMots(lire('@bougie 10 fin', '@bougie 10 bas')).places;
    expect([a!.dy > 0, b!.dy < 0]).toEqual([true, true]);
  });

  it('une poussee se mesure d un bout a l autre, dans les deux sens', () => {
    const g = lire();
    expect(pousseeDe(g, 1, 5)).toEqual({ baisse: false, haut: 260, bas: 90 });
    expect(pousseeDe(g, 5, 10)).toEqual({ baisse: true, haut: 260, bas: 95 });
  });

  it('un chemin elargit le champ : la derniere bougie laisse la place de l avenir', () => {
    expect(champDe(lire()).places).toBe(10);
    expect(champDe(lire('@chemin 10,100 14,130')).places).toBe(14);
  });

  it('les bornes sont celles du contrat', () => {
    expect(BORNES_GRAPHIQUE).toMatchObject({ bougiesMin: 8, bougiesMax: 90, reperesMax: 8 });
  });
});

describe('bloc graphique : l app et le chargeur refusent la meme carte', () => {
  const mod = 'comprehension-de-marche';
  const bloc = (corps: string) =>
    `::: graphique id=un-marche paire=EURUSD unite=H4 prix=video\n${corps}\n:::\n`;
  const lecon = (corps: string) =>
    LeconSchema.safeParse({
      module: mod,
      carte: 'un-essai',
      videoId: null,
      premiereDuModule: false,
      notions: [`${mod}.une-notion`],
      objectif: OBJECTIFS.find((o) => o.module === mod)!.id,
      noeuds: lireCarte(bloc(corps)),
    });
  const charger = (corps: string) => {
    const attributs = ATTRIBUTS;
    const lignes = corps.split('\n');
    return refusDessins(
      [{ carte: 'un-essai.md', texte: bloc(corps) }],
      [{ carte: 'un-essai.md', type: 'graphique', attributs, lignes, rendu: '' }],
    );
  };

  it('un graphique juste passe les deux', () => {
    const lu = lecon(texte());
    expect(lu.success).toBe(true);
    expect(assembler(lu.data!, CHOIX_NEUTRE)).toHaveLength(1);
    expect(charger(texte())).toEqual([]);
  });

  it('une bougie impossible est refusee des deux cotes, par la meme phrase', () => {
    const faux = texte('@bougies 100,105,90,120');
    expect(JSON.stringify(lecon(faux).error?.issues)).toContain('le haut et le bas tiennent');
    expect(charger(faux)).toEqual([
      'un-essai.md graphique un-marche : bougie 11 : le haut et le bas tiennent le corps',
    ]);
  });
});

describe('le graphique d une question : le bloc d une carte, ecrit dans la question', () => {
  const bloc = (...lignes: string[]) => ({
    attributs: { paire: 'EURUSD', unite: 'H4', prix: 'video' } as Record<string, string>,
    lignes: [BOUGIES, ...lignes],
  });

  it('il se lit par le lecteur des cartes, ses reperes compris', () => {
    const { servi, fautes: f } = lireGraphiqueDeQuestion(bloc('@bougie 9-10 la fin', 'Regarde.'));
    expect(f).toEqual([]);
    const { graphique } = lireGraphique(servi!.attributs, servi!.texte);
    expect(graphique?.bougies).toHaveLength(10);
    expect(graphique?.reperes).toEqual([{ sorte: 'bougie', de: 9, a: 10, mot: 'la fin' }]);
    expect(graphique?.legende).toBe('Regarde.');
  });

  it('le nom que lui donne son auteur et les minutes de sa legende ne partent jamais', () => {
    const b = bloc('Regarde la fin [1000000001 09:14] du marche.');
    b.attributs['id'] = 'la-reponse-est-une-correction';
    const { servi } = lireGraphiqueDeQuestion(b);
    expect(JSON.stringify(servi)).not.toContain('correction');
    expect(JSON.stringify(servi)).not.toContain('09:14');
    expect(servi!.texte).toContain('Regarde la fin du marche.');
  });

  it('sans legende il se lit : l enonce dit ce qu il faut lire ; une carte en demande toujours une', () => {
    const { servi } = lireGraphiqueDeQuestion(bloc());
    expect(servi).not.toBeNull();
    expect(lireGraphique(servi!.attributs, servi!.texte, true).graphique?.legende).toBe('');
    expect(lireGraphique(servi!.attributs, servi!.texte).fautes).toEqual([
      'legende : 1 a 240 signes',
    ]);
    expect(lireGraphiqueDeQuestion(bloc('a'.repeat(241))).fautes).toEqual([
      'legende : 1 a 240 signes',
    ]);
  });

  it('ce qu un membre lit avant de repondre : la legende et chaque mot, ceux d une position compris', () => {
    const { dits } = lireGraphiqueDeQuestion(
      bloc('Vois la fin.', '@bougie 1-2 le debut', '@position vente 9 170 230 60'),
    );
    expect([...dits].sort()).toEqual(['Vois la fin.', 'entrée', 'le debut', 'sortie', 'stop']);
  });

  it.each([
    ['rien', null, 'attributs, lignes'],
    ['un texte', 'paire=EURUSD', 'attributs, lignes'],
    ['sans lignes', { attributs: bloc().attributs }, 'attributs, lignes'],
    ['une ligne qui n est pas un texte', { ...bloc(), lignes: [BOUGIES, 4] }, 'attributs, lignes'],
    [
      'un attribut qui n est pas un texte',
      { ...bloc(), attributs: { paire: 4 } },
      'attributs, lignes',
    ],
    ['une unite inconnue', { ...bloc(), attributs: { ...bloc().attributs, unite: 'M5' } }, 'unite'],
    ['un marche coupe trop court', { ...bloc(), lignes: ['@bougies 1,2,0,1'] }, 'bougies : 8 a 90'],
    ['un repere apres la derniere bougie', bloc('@bougie 11 la suite'), 'bougie : son rang'],
  ])('%s : refuse et nomme, jamais dessine', (_, b, dit) => {
    const { servi, fautes: f } = lireGraphiqueDeQuestion(b);
    expect(servi).toBeNull();
    expect(f.join(' ; ')).toContain(dit);
  });
});
