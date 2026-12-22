import test from 'node:test';
import assert from 'node:assert/strict';
import { forecast, similarity, weightedQuantile } from '../src/core/forecast.js';
import { recordForecast, scoreForecast, calibrationReport, biasFactor } from '../src/core/calibration.js';

const mk = (id, title, planned, actual, extra = {}) => ({
  id, title, plannedDays: planned, actualDays: actual, componentIds: ['payments'], type: 'epic', ...extra,
});

const history = [
  mk('E1', 'Migrate payments gateway to new provider', 20, 40, { missReasons: ['auth-team dependency'] }),
  mk('E2', 'Payments gateway provider upgrade', 15, 30, { missReasons: ['auth-team dependency', 'scope creep'] }),
  mk('E3', 'Payments retry gateway rework', 10, 12),
  mk('E4', 'Payments settlement gateway migration', 25, 55, { missReasons: ['auth-team dependency'] }),
  mk('E5', 'Gateway provider migration for payments', 30, null, { outcome: 'cancelled', missReasons: ['scope creep'] }),
  mk('E6', 'Redesign marketing landing page', 5, 5, { componentIds: ['web'] }),
];

const plan = { title: 'Migrate payments gateway to provider v2', componentIds: ['payments'], type: 'epic', plannedDays: 20 };

test('similarity ranks related work above unrelated work', () => {
  assert.ok(similarity(plan, history[0]) > similarity(plan, history[5]));
  assert.ok(similarity(plan, history[5]) < 0.12);
});

test('weighted quantile', () => {
  assert.equal(weightedQuantile([{ value: 1, weight: 1 }, { value: 3, weight: 1 }], 0.5), 1);
  assert.equal(weightedQuantile([{ value: 1, weight: 1 }, { value: 3, weight: 9 }], 0.5), 3);
  assert.equal(weightedQuantile([], 0.5), null);
});

test('forecast: uses only similar work, slips are visible, reasons cited', () => {
  const f = forecast(history, plan);
  assert.ok(!f.similar.some((s) => s.id === 'E6'));
  assert.ok(f.ratio.p50 > 1.5, `expected slippage, got ${f.ratio.p50}`);
  assert.ok(f.forecastDays.p80 >= f.forecastDays.p50);
  assert.ok(f.cancelRate > 0);
  assert.equal(f.topMissReasons[0].reason, 'auth-team dependency');
  assert.ok(f.onTimeProbability < 0.5);
});

test('forecast refuses to invent a number from thin evidence', () => {
  const f = forecast(history.slice(0, 2), plan);
  assert.equal(f.confidence, 'insufficient');
  assert.equal(f.forecastDays, null);
  assert.equal(forecast([], plan).sampleSize, 0);
  assert.throws(() => forecast(history, { ...plan, plannedDays: 0 }));
});

test('forecast ignores unresolved work and the plan itself', () => {
  const open = [...history, mk('E7', 'Payments gateway migration v3', 20, null, { outcome: 'open' }), mk('SELF', plan.title, 20, 99)];
  const f = forecast(open, { ...plan, id: 'SELF' });
  assert.ok(!f.similar.some((s) => s.id === 'E7' || s.id === 'SELF'));
});

test('calibration: scores, reports, and refuses to judge on too little data', () => {
  const f = forecast(history, plan);
  const rec = recordForecast('P1', f, '2026-12-01T00:00:00Z');
  assert.equal(rec.plannedDays, 20);
  assert.equal(recordForecast('P2', forecast([], plan)), null);

  assert.equal(calibrationReport([]).status, 'too-few');

  // Forecaster consistently too optimistic: actuals 2x the p50
  const recs = Array.from({ length: 8 }, () => scoreForecast({ ...rec }, rec.p50Days * 2));
  const r = calibrationReport(recs);
  assert.equal(r.status, 'optimistic');
  assert.ok(r.medianBiasPct > 90);
  assert.equal(r.p80Coverage, rec.p80Days >= rec.p50Days * 2 ? 1 : 0);
  assert.ok(biasFactor(recs) > 1.5);
  assert.equal(biasFactor(recs.slice(0, 3)), 1); // not enough data -> no self-correction

  const good = Array.from({ length: 8 }, () => scoreForecast({ ...rec }, rec.p50Days));
  assert.equal(calibrationReport(good).status, 'well-calibrated');
  assert.equal(biasFactor(good), 1);

  assert.equal(scoreForecast(rec, null).cancelled, true);
});

test('correction feeds back into the next forecast', () => {
  const a = forecast(history, plan);
  const b = forecast(history, plan, { correction: 1.2 });
  assert.ok(b.ratio.p50 > a.ratio.p50);
  assert.equal(b.correctionApplied, 1.2);
});
