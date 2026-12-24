import { describe, expect, it } from 'vitest';

import { COPY } from './copy';
import {
  arretDuMembre,
  arretsDuModule,
  arretsDuModuleFait,
  placesDesArrets,
} from './ligne-du-parcours';
import { adresseCarte, etapesDuModule } from './vue-parcours';

const M1 = 'independance-education' as const;
const CARTES = ['pour-l-argent-tu-vas-perdre', 'ou-tu-en-es-reellement', 'l-independance'];
const etapes = (etape: 'video' | 'carte' | 'auto-evaluation') =>
  etapesDuModule(M1, { entreeVue: true, module: M1, etape });

describe('les arrets de la ligne', () => {
  it('un arret par etape ; celui de la video dit sa duree', () => {
    const a = arretsDuModule(M1, etapes('video'));
    expect(a.map((x) => x.etat)).toEqual(['ici', 'fermee', 'fermee', 'fermee', 'fermee']);
    expect(a.map((x) => x.nom)).toEqual([
      'La vidéo\u00a0· 19 min',
      COPY['etape.type.carte'],
      COPY['etape.type.auto-evaluation'],
      COPY['etape.type.question-libre'],
      COPY['test.libelle'],
    ]);
  });

  it('une etape fermee dit ce qui l ouvre, une faite « Faite. », jamais un lien vers rien', () => {
    const a = arretsDuModule(M1, etapes('auto-evaluation'), { cartes: CARTES });
    expect(a.map((x) => x.dit).slice(0, 3)).toEqual(['Faite.', 'Faite.', 'Ouverte.']);
    expect(a[3]!.dit).toContain(COPY['preuve.auto-evaluation-deposee']);
    expect(a.every((x) => x.lien === null)).toBe(true);
    // The written course done, its cards leave the line: one step like the others.
    expect(a.some((x) => x.petit)).toBe(false);
  });

  it('au cours ecrit : ses cartes entre les etapes, la sienne seule ouverte, les faites seules a relire', () => {
    const a = arretsDuModule(M1, etapes('carte'), { cartes: CARTES, carte: CARTES[1]! });
    expect(a.map((x) => [x.etat, x.petit])).toEqual([
      ['faite', false],
      ['faite', true],
      ['ici', true],
      ['fermee', true],
      ['fermee', false],
      ['fermee', false],
      ['fermee', false],
    ]);
    expect(a[2]!.nom).toBe('Carte 2 sur 3');
    expect(a[2]!.titre).toBe(COPY['carte.titre.ou-tu-en-es-reellement']);
    expect(a.map((x) => x.lien?.href ?? null)).toEqual([
      null,
      adresseCarte(M1, CARTES[0]!),
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it('cartes non lues, ou la sienne inconnue : l etape reste une seule, jamais une carte inventee', () => {
    for (const o of [{}, { cartes: CARTES }, { cartes: CARTES, carte: 'carte-inconnue' }]) {
      const a = arretsDuModule(M1, etapes('carte'), o);
      expect(a.map((x) => x.etat)).toEqual(['faite', 'ici', 'fermee', 'fermee', 'fermee']);
    }
  });

  it('un titre absent de la liste ne montre jamais un nom de fichier', () => {
    const a = arretsDuModule(M1, etapes('carte'), {
      cartes: ['carte-sans-titre'],
      carte: 'carte-sans-titre',
    });
    expect(a[1]!.titre).toBe(COPY['etape.type.carte']);
  });

  it('module fait : chaque etape faite, puis le module a venir devant lui ; le dernier, rien devant', () => {
    const a = arretsDuModuleFait(etapes('video'), 2);
    expect(a.map((x) => x.etat)).toEqual(['faite', 'faite', 'faite', 'faite', 'faite', 'fermee']);
    expect(a.at(-1)!.nom).toBe('Module 2');
    expect(arretDuMembre(a)).toBe(5);
    expect(arretDuMembre(arretsDuModuleFait(etapes('video'), null))).toBe(4);
  });

  it('module fait : son epreuve seule se relit, a son adresse ; sans module nomme, aucun lien', () => {
    const liens = (m: typeof M1 | null) =>
      arretsDuModuleFait(etapes('video'), 2, m).flatMap((x) => (x.lien ? [[x.cle, x.lien]] : []));
    expect(liens(M1)).toEqual([
      ['test-de-notion', { href: `/formation/epreuve/${M1}`, mot: COPY['epreuve.corrigees'] }],
    ]);
    expect(liens(null)).toEqual([]);
  });

  it('le sien : l etape ouverte ; aucune ouverte, la premiere fermee', () => {
    expect(arretDuMembre(arretsDuModule(M1, etapes('auto-evaluation')))).toBe(2);
    expect(arretDuMembre([{ etat: 'fermee' }, { etat: 'fermee' }])).toBe(0);
    expect(arretDuMembre([{ etat: 'faite' }, { etat: 'fermee' }, { etat: 'fermee' }])).toBe(1);
  });
});

describe('leurs places sur la ligne', () => {
  const arrets = (avant: number, cartes: number, apres: number, suivant = false) => [
    ...Array.from({ length: avant }, () => ({ petit: false, cle: 'e' })),
    ...Array.from({ length: cartes }, () => ({ petit: true, cle: 'c' })),
    ...Array.from({ length: apres }, () => ({ petit: false, cle: 'e' })),
    ...(suivant ? [{ petit: false, cle: 'suivant' }] : []),
  ];
  const CAS = [
    arrets(5, 0, 0),
    arrets(6, 0, 0),
    arrets(1, 8, 3),
    arrets(1, 17, 4),
    arrets(0, 13, 3),
    arrets(0, 1, 3),
    arrets(5, 0, 0, true),
  ];

  it('toujours dans l ordre, toujours sur l image, une par arret', () => {
    for (const large of [false, true])
      for (const c of CAS) {
        const p = placesDesArrets(c, large);
        expect(p).toHaveLength(c.length);
        expect(p.every((v) => v >= 0.05 && v <= 0.95)).toBe(true);
        for (let i = 1; i < p.length; i++) expect(p[i]!).toBeGreaterThan(p[i - 1]!);
      }
  });

  it('sur un grand ecran, les etapes qui suivent les cartes gardent la place de leur nom (140 px a 1 184 de large)', () => {
    for (const c of CAS.filter((x) => x.some((a) => a.petit))) {
      const p = placesDesArrets(c, true);
      const apres = p.filter((_, i) => !c[i]!.petit && i > 0);
      for (let i = 1; i < apres.length; i++)
        expect((apres[i]! - apres[i - 1]!) * 1184).toBeGreaterThan(140);
    }
  });
});
