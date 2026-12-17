// node --test ops/stress/lib/repartition.test.mjs (no server, no k6): the pure logic of S5.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  carteDuChemin,
  choixDuVu,
  corpsMultipart,
  generateur,
  lireEtapes,
  repartition,
  uuid,
} from './repartition.js';

const compte = (t, c) => t.filter((x) => x === c).length;

test('150 membres : exactement 75 acceptent et 75 refusent', () => {
  const t = repartition(150, 20261205);
  assert.equal(t.length, 150);
  assert.equal(compte(t, 'accepter'), 75);
  assert.equal(compte(t, 'refuser'), 75);
});

test('impair : le refus prend la moitie entiere, l accord le reste', () => {
  const t = repartition(151, 7);
  assert.equal(compte(t, 'refuser'), 75);
  assert.equal(compte(t, 'accepter'), 76);
  assert.deepEqual(repartition(1, 7), ['accepter']);
  assert.deepEqual(repartition(0, 7), []);
});

test('hasard fixe : meme graine, meme tirage ; autre graine, autre tirage', () => {
  assert.deepEqual(repartition(150, 42), repartition(150, 42));
  assert.notDeepEqual(repartition(150, 42), repartition(150, 43));
});

test('melange le long de la montee : les deux choix des les 20 premiers, et jamais la moitie triee', () => {
  const t = repartition(150, 20261205);
  const debut = t.slice(0, 20);
  assert.ok(compte(debut, 'accepter') > 0 && compte(debut, 'refuser') > 0);
  const premiere = t.slice(0, 75);
  assert.ok(compte(premiere, 'accepter') > 20 && compte(premiere, 'refuser') > 20);
});

test('entree invalide refusee', () => {
  assert.throws(() => repartition(-1, 1), RangeError);
  assert.throws(() => repartition(1.5, 1), RangeError);
  assert.throws(() => repartition('150', 1), RangeError);
  assert.throws(() => choixDuVu([], 1), RangeError);
});

test('choixDuVu suit __VU (base 1) et reboucle', () => {
  const t = ['a', 'b', 'c'];
  assert.equal(choixDuVu(t, 1), 'a');
  assert.equal(choixDuVu(t, 3), 'c');
  assert.equal(choixDuVu(t, 4), 'a');
});

test('uuid : version 4, variante RFC, sans doublon sur 5000', () => {
  const r = generateur(99);
  const vus = new Set();
  for (let i = 0; i < 5000; i++) {
    const u = uuid(r);
    assert.match(u, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    vus.add(u);
  }
  assert.equal(vus.size, 5000);
});

test('carteDuChemin : la cle de cleCarte, rien hors de /formation/<module>/<carte>', () => {
  assert.deepEqual(carteDuChemin('/formation/independance-education/c1'), {
    module: 'independance-education',
    carte: 'c1',
    cle: 'independance-education.carte.c1',
  });
  for (const faux of [
    '/formation',
    '/formation/m',
    '/formation/m/c/x',
    '/autre/m/c',
    '/formation/M/c',
    '',
    '/formation/m/c?x=1',
  ])
    assert.equal(carteDuChemin(faux), null, faux);
});

test('corpsMultipart : les champs dans l ordre, la frontiere fermee', () => {
  const corps = corpsMultipart(
    [
      ['$ACTION_REF_1', ''],
      ['$ACTION_1:0', '{"id":"ab","bound":"$@1"}'],
    ],
    'XX',
  );
  assert.equal(
    corps,
    '--XX\r\nContent-Disposition: form-data; name="$ACTION_REF_1"\r\n\r\n\r\n' +
      '--XX\r\nContent-Disposition: form-data; name="$ACTION_1:0"\r\n\r\n{"id":"ab","bound":"$@1"}\r\n' +
      '--XX--\r\n',
  );
  assert.throws(() => corpsMultipart([['a"b', '']], 'XX'));
  assert.throws(() => corpsMultipart([['a\r\nb', '']], 'XX'));
});

const ACTION = 'a'.repeat(42);
const CARTE = '/formation/independance-education/c1';
const bonnes = () => [
  { nom: 'texte_libre', page: '/formation', action: ACTION, corps: '[{"reponse":"r __VU__"}]' },
  { nom: 'video', page: '/formation', action: ACTION, corps: '[{}]' },
  { nom: 'jeton_question', page: '/formation', action: ACTION, corps: '[{}]', attendu: '"' },
  { nom: 'production', page: CARTE, action: ACTION, corps: '[{}]', etatRouteur: '%5B%5D' },
];

test('lireEtapes : les envois captures, attendu par defaut "ok":true', () => {
  const e = lireEtapes(JSON.stringify(bonnes()), CARTE);
  assert.equal(e.length, 4);
  assert.equal(e[0].attendu, '"ok":true');
  assert.equal(e[2].attendu, '"');
  const avecMarque = String.fromCharCode(0xfeff) + JSON.stringify(bonnes());
  assert.equal(lireEtapes(avecMarque, CARTE).length, 4);
});

test('lireEtapes refuse et nomme chaque defaut', () => {
  assert.throws(() => lireEtapes('pas du json', CARTE), /JSON illisible/);
  assert.throws(() => lireEtapes('{}', CARTE), /tableau/);
  const sansVideo = bonnes().filter((x) => x.nom !== 'video');
  assert.throws(() => lireEtapes(JSON.stringify(sansVideo), CARTE), /etape video absente/);
  const autreCarte = bonnes();
  autreCarte[3].page = '/formation/independance-education/c2';
  assert.throws(() => lireEtapes(JSON.stringify(autreCarte), CARTE), /production sur .*c2/);
  const double = [...bonnes(), bonnes()[0]];
  assert.throws(() => lireEtapes(JSON.stringify(double), CARTE), /en double/);
  const sansAction = bonnes();
  sansAction[1].action = 'abc';
  assert.throws(() => lireEtapes(JSON.stringify(sansAction), CARTE), /etape 2: action/);
  const horsFormation = bonnes();
  horsFormation[0].page = '/dashboard';
  assert.throws(() => lireEtapes(JSON.stringify(horsFormation), CARTE), /etape 1: page/);
  const corpsVide = bonnes();
  corpsVide[0].corps = '';
  assert.throws(() => lireEtapes(JSON.stringify(corpsVide), CARTE), /etape 1: corps/);
});

test('lireEtapes : l avant-test, un envoi par question, se rejoue avant la video', () => {
  const avec = bonnes();
  avec.splice(
    1,
    0,
    { nom: 'avant_test_1', page: '/formation', action: ACTION, corps: '[{"choix":0}]' },
    { nom: 'avant_test_2', page: '/formation', action: ACTION, corps: '[{"choix":1}]' },
  );
  const e = lireEtapes(JSON.stringify(avec), CARTE);
  assert.deepEqual(e.map((x) => x.nom).slice(0, 4), [
    'texte_libre',
    'avant_test_1',
    'avant_test_2',
    'video',
  ]);
});

test('lireEtapes refuse un avant-test rejoue apres la video (step_closed)', () => {
  const apres = bonnes();
  apres.splice(2, 0, {
    nom: 'avant_test_1',
    page: '/formation',
    action: ACTION,
    corps: '[{"choix":0}]',
  });
  assert.throws(() => lireEtapes(JSON.stringify(apres), CARTE), /avant_test_1 apres video/);
});
