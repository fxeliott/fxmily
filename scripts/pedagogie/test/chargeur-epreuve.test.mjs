// test/chargeur-epreuve.test.mjs : banc sans framework de la famille epreuve (les marches de l'epreuve d'un module), aucun
// appel modele, aucun reseau, aucune base. Marches INVENTES en memoire. Avec PEDAGOGIE_CONTENU (le depot prive du cours), ses
// epreuves sont chargees aussi : zero refus attendu ; sans lui, ce cas n'est pas joue et le banc l'ecrit.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as C from '../chargeur.mjs';

const M = 'independance-education';
const plat = (o, c) => [o, Math.max(o, c) + 5, Math.min(o, c) - 5, c, 1];
const matin = (n) => {
  const b = Array.from({ length: 48 }, (_, i) => plat(500 + ((i * n) % 9), 505));
  b[3] = [500, 1000, 480, 505, 0];
  b[5] = [500, 520, 0, 505, 0];
  return { id: `matin-0${n}`, nom: `un marche fictif numero ${n}`, bougies: b };
};
const instant = (o = {}) => {
  const b = Array.from({ length: 48 }, () => plat(600, 602));
  b[36] = [600, 610, 480, 560, 1];
  for (let i = 37; i < 40; i++) b[i] = plat(560, 550);
  b[40] = [550, 560, 380, 390, 1];
  return {
    id: 'instant-01',
    nom: 'un autre marche fictif',
    sens: 'achat',
    ligne: 500,
    stop: 400,
    entree: 500,
    rangEntree: 36,
    rangSortie: 40,
    planSuivi: true,
    bougies: b,
    ...o,
  };
};
const passage = { carte: 'une-carte', titre: 'Un moment fictif', seconde: 12 };
const GESTES = 'ailleurs copie sens coupe eloigne reprend laisse instant case cherche'.split(' ');
const epreuve = (o = {}) => ({
  version: 1,
  source: 'Des marches fictifs, aucun prix reel.',
  objectifs: { [`${M}.decider-seul`]: ['matin'] },
  risque: { carte: 'une-carte', nom: 'risque' },
  revoir: Object.fromEntries(GESTES.map((g) => [g, passage])),
  matins: [matin(1), matin(2)],
  instants: [instant()],
  ...o,
});
const FICHIER = `epreuves/${M}.json`;
const source = (d) => ({
  commit: 'racine-fictive',
  noms: Object.keys(d),
  lire: (nom) => (typeof d[nom] === 'string' ? d[nom] : JSON.stringify(d[nom])),
  octets: (nom) => Buffer.from(JSON.stringify(d[nom])),
});
const refus = (d) => C.construire(source(d), null).refus.filter((r) => r.startsWith('epreuve'));

let n = 0;
const ko = [];
function t(nom, fn) {
  n++;
  try {
    fn();
  } catch (e) {
    ko.push(`${nom} : ${e?.message ?? e}`);
  }
}
function eq(vu, attendu, quoi) {
  const v = JSON.stringify(vu);
  const a = JSON.stringify(attendu);
  if (v !== a) throw new Error(`${quoi} : vu ${v}, attendu ${a}`);
}
const un = (raison) => [`epreuve ${FICHIER} ${raison}`];

t('epreuve : un champ inconnu, un marche en double, une bougie impossible', () => {
  eq(refus({ [FICHIER]: epreuve({ intrus: 1 }) }), un('hors-schema'), 'intrus');
  const double = { [FICHIER]: epreuve({ matins: [matin(1), matin(1)] }) };
  eq(refus(double), un('refuse-par-l-app'), 'double');
  const b = matin(1);
  b.bougies[9] = [500, 400, 300, 505, 1];
  eq(refus({ [FICHIER]: epreuve({ matins: [b, matin(2)] }) }), un('refuse-par-l-app'), 'bougie');
});
t(
  'epreuve : une echelle calculee sur toute la matinee, un trade que ses bougies contredisent',
  () => {
    const b = matin(1);
    b.bougies[3] = [500, 800, 480, 505, 0];
    b.bougies[45] = [500, 1000, 480, 505, 0];
    eq(refus({ [FICHIER]: epreuve({ matins: [b, matin(2)] }) }), un('refuse-par-l-app'), 'echelle');
    const jamais = { [FICHIER]: epreuve({ instants: [instant({ stop: 300 })] }) };
    eq(refus(jamais), un('refuse-par-l-app'), 'stop jamais touche');
  },
);
t('epreuve : une carte que le module ne sert pas', () => {
  eq(refus({ [FICHIER]: epreuve() }), [`epreuve ${M} carte-hors-module`], 'carte');
});

const COURS = process.env.PEDAGOGIE_CONTENU;
if (COURS && existsSync(join(COURS, 'epreuves'))) {
  t('epreuve : celles du cours se chargent sans refus, huit matins et huit instants', () => {
    const lire = (dossier) =>
      readdirSync(join(COURS, dossier), { recursive: true, withFileTypes: true }).flatMap((f) =>
        f.isFile() && /\.(json|md)$/.test(f.name)
          ? [
              join(f.parentPath, f.name)
                .slice(COURS.length + 1)
                .replaceAll('\\', '/'),
            ]
          : [],
      );
    const noms = ['epreuves', 'cours', 'banques', 'notions'].flatMap(lire);
    const lot = C.construire(
      {
        commit: 'cours',
        noms,
        lire: (nom) => readFileSync(join(COURS, nom), 'utf8'),
        octets: (nom) => readFileSync(join(COURS, nom)),
      },
      null,
    );
    const refuses = lot.refus.filter((r) => r.startsWith('epreuve'));
    eq(refuses, [], 'refus');
    const e = lot.contenus.filter((c) => c.family === 'epreuve');
    const stock = e.map((c) => [c.content_key, c.body.matins.length, c.body.instants.length]);
    eq(stock, [[M, 8, 8]], 'stock');
  });
} else console.log('chargeur-epreuve : PEDAGOGIE_CONTENU absent, le vrai cours n est pas joue');

for (const k of ko) console.log(`ECHEC ${k}`);
console.log(`chargeur-epreuve : ${n - ko.length} sur ${n}`);
process.exit(ko.length ? 1 : 0);
