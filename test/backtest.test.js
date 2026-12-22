import test from 'node:test';
import assert from 'node:assert/strict';
import { backtest } from '../src/core/backtest.js';
import { generateHistory } from '../src/adapters/synthetic.js';

test('backtest produces an honest calibration report from history alone', () => {
  const { items } = generateHistory({ seed: 42, count: 80 });
  const r = backtest(items);
  assert.ok(r.tested >= 30, `tested ${r.tested}`);
  assert.ok(['well-calibrated', 'optimistic', 'pessimistic'].includes(r.status));
  assert.ok(r.p80Coverage >= 0.5 && r.p80Coverage <= 1);
  assert.ok(Number.isFinite(r.medianBiasPct) && Number.isFinite(r.meanAbsErrorPct));
});

test('backtest never tests an item against itself', () => {
  // one outlier among identical items: if it leaked into its own forecast, p80 would cover it
  const same = (id, actual) => ({ id, title: 'Migrate payments gateway', componentIds: ['payments'], type: 'epic', plannedDays: 10, actualDays: actual, outcome: 'shipped' });
  const items = [same('a', 10), same('b', 10), same('c', 10), same('d', 10), same('e', 10), same('f', 10), same('out', 100)];
  const r = backtest(items);
  assert.equal(r.tested, 7);
  assert.ok(r.p80Coverage < 1, 'the 100-day outlier must fall outside its own leave-one-out p80');
});

test('backtest is graceful with thin or empty history', () => {
  assert.equal(backtest([]).status, 'too-few');
  const r = backtest(generateHistory({ seed: 1, count: 3 }).items);
  assert.equal(r.status, 'too-few');
  assert.ok(r.noForecast >= 0);
});

test('backtest ignores cancelled and unresolved items', () => {
  const { items } = generateHistory({ seed: 3, count: 60 });
  const shipped = items.filter((i) => i.outcome === 'shipped').length;
  assert.ok(backtest(items, { maxItems: 1000 }).tested <= shipped);
});
