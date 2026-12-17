import assert from 'node:assert/strict';

import { test } from 'vitest';

import {
  compteApresPertes,
  esperanceEnR,
  generateur,
  probaSerieAuMoins,
  remonterApres,
  resumerTirages,
  simuler,
  SYSTEME_IMAGINAIRE,
  tirerIssues,
  validerParametres,
  type ParametresSimulation,
} from './simulateur';

// Integration L4: the 12 cases of the original simulateur.check.ts (node:test), ported to vitest as they are,
// same assertions and same thresholds ; only the index reads carry `!` (noUncheckedIndexedAccess of the app).
const LONG = 60_000;

const base: ParametresSimulation = {
  tauxReussite: 0.45,
  gainEnR: 1.5,
  risquePct: 1,
  nombreTrades: 200,
  dimensionnement: 'fixe',
  graine: 7,
};

test('same seed replays the same trades; another seed does not', () => {
  assert.deepEqual(tirerIssues(0.45, 200, 7), tirerIssues(0.45, 200, 7));
  assert.notDeepEqual(tirerIssues(0.45, 200, 7), tirerIssues(0.45, 200, 8));
});

test('both sizing modes play the very same wins and losses', () => {
  const a = simuler(base);
  const b = simuler({ ...base, dimensionnement: 'double-apres-perte' });
  const n = b.issues.length;
  assert.deepEqual(a.issues.slice(0, n), b.issues);
});

test('fixed sizing: a loss takes exactly the risk, a win pays risk times R', () => {
  const vus = new Set<boolean>();
  for (let g = 0; g < 40; g++) {
    const t = simuler({ ...base, risquePct: 2, nombreTrades: 1, graine: g });
    vus.add(t.issues[0]!);
    assert.equal(t.capital[1], t.issues[0] ? 103 : 98);
  }
  assert.equal(vus.size, 2, 'both a win and a loss must be exercised');
});

test('fixed fractional sizing never wipes the account out at small risk', () => {
  for (let g = 0; g < 50; g++) assert.equal(simuler({ ...base, graine: g }).ruine, false);
});

test(
  'doubling after losses wipes out far more accounts than fixed sizing on the same trades',
  () => {
    let ruinesFixe = 0;
    let ruinesDouble = 0;
    for (let g = 0; g < 500; g++) {
      if (simuler({ ...base, risquePct: 5, graine: g }).ruine) ruinesFixe++;
      if (
        simuler({ ...base, risquePct: 5, graine: g, dimensionnement: 'double-apres-perte' }).ruine
      )
        ruinesDouble++;
    }
    assert.equal(ruinesFixe, 0);
    assert.ok(ruinesDouble > 100, `ruines en doublant : ${ruinesDouble} sur 500`);
  },
  LONG,
);

test('longest losing streak and drawdown are measured, not guessed', () => {
  const issues = tirerIssues(0.45, 200, 7);
  let run = 0;
  let best = 0;
  for (const w of issues) {
    run = w ? 0 : run + 1;
    best = Math.max(best, run);
  }
  assert.equal(simuler(base).plusLongueSerieDePertes, best);
  const t = simuler(base);
  assert.ok(t.creuxMaxPct >= 0 && t.creuxMaxPct < 100);
});

test('exact streak probability matches brute force on small n', () => {
  // n=4, q=0.5, k=2: sequences of 4 coin flips containing LL; 8 of 16.
  assert.ok(Math.abs(probaSerieAuMoins(4, 0.5, 2) - 8 / 16) < 1e-12);
  assert.equal(probaSerieAuMoins(3, 0.5, 4), 0);
  assert.ok(Math.abs(probaSerieAuMoins(5, 1, 5) - 1) < 1e-12);
  assert.equal(probaSerieAuMoins(5, 0, 1), 0);
});

test(
  'exact streak probability matches the simulation on n=200',
  () => {
    const p = probaSerieAuMoins(200, 0.55, 8);
    let hits = 0;
    const N = 20000;
    for (let g = 0; g < N; g++) {
      const alea = generateur(g * 7919 + 1);
      let run = 0;
      let ok = false;
      for (let i = 0; i < 200; i++) {
        run = alea() < 0.45 ? 0 : run + 1;
        if (run >= 8) {
          ok = true;
          break;
        }
      }
      if (ok) hits++;
    }
    assert.ok(Math.abs(hits / N - p) < 0.02, `exact ${p} contre simule ${hits / N}`);
  },
  LONG,
);

test(
  'the summary gives the middle, never the mean, and counts ruins per 100',
  () => {
    const r = resumerTirages(
      { ...base, risquePct: 2, dimensionnement: 'double-apres-perte' },
      1000,
    );
    assert.ok(r.ruinesSur100 > 60 && r.ruinesSur100 < 90, `ruines ${r.ruinesSur100}`);
    // The middle of a mostly ruined population sits near zero, whatever the lucky few reach.
    assert.ok(r.medianeFin < 5, `mediane ${r.medianeFin}`);
    assert.ok(!('moyenneFin' in r));
    const f = resumerTirages({ ...base, risquePct: 1 }, 1000);
    assert.equal(f.ruinesSur100, 0);
    assert.ok(f.medianeCreux > 5 && f.medianeCreux < 25, `creux ${f.medianeCreux}`);
    assert.throws(() => resumerTirages(base, 0), RangeError);
  },
  LONG,
);

test(
  'the imaginary system gives back card 5: median longest streak 7 over 200 trades',
  () => {
    const r = resumerTirages(
      { ...SYSTEME_IMAGINAIRE, risquePct: 1, dimensionnement: 'fixe', graine: 1 },
      2000,
    );
    assert.equal(r.medianeSerie, 7);
    assert.ok(Math.abs(100 * probaSerieAuMoins(200, 0.5, 8) - 32) < 0.5);
    assert.equal(r.creux.length, 2000);
    assert.ok(r.creux[0]! <= r.creux[1999]!);
    // At 10 % the fall of half or more is near certain (R2 §2.5: 97.6 %), at 1 % it never happens.
    const dix = resumerTirages(
      { ...SYSTEME_IMAGINAIRE, risquePct: 10, dimensionnement: 'fixe', graine: 1 },
      1000,
    );
    assert.ok(dix.moitieSur100 > 90, `moitie ${dix.moitieSur100}`);
    assert.equal(r.moitieSur100, 0);
    assert.ok(r.baisse20Sur100 >= 0 && r.baisse20Sur100 < 15, `b20 ${r.baisse20Sur100}`);
    assert.deepEqual(validerParametres({ ...base, risquePct: 26 }), ['risquePct']);
  },
  LONG,
);

test('losses in a row, compounded or on the starting account, for Mon plan', () => {
  assert.ok(Math.abs(compteApresPertes(1, 10, 'composee') - 90.438) < 0.001);
  assert.equal(compteApresPertes(1, 10, 'simple'), 90);
  assert.equal(compteApresPertes(10, 12, 'simple'), 0);
  assert.equal(compteApresPertes(2, 0, 'composee'), 100);
  assert.throws(() => compteApresPertes(0, 5, 'simple'), RangeError);
  assert.throws(() => compteApresPertes(1, -1, 'composee'), RangeError);
  // @ts-expect-error a base outside the two regimes is refused
  assert.throws(() => compteApresPertes(1, 5, 'autre'), RangeError);
});

test('expectancy, recovery and input guards', () => {
  assert.ok(Math.abs(esperanceEnR(0.4, 1.5) - 0) < 1e-12);
  assert.ok(Math.abs(remonterApres(50) - 100) < 1e-9);
  assert.throws(() => remonterApres(100), RangeError);
  assert.deepEqual(validerParametres({ ...base, risquePct: 0 }), ['risquePct']);
  assert.deepEqual(validerParametres({ ...base, tauxReussite: 1 }), ['tauxReussite']);
  assert.throws(() => simuler({ ...base, nombreTrades: 0 }), RangeError);
});
