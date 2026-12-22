import test from 'node:test';
import assert from 'node:assert/strict';
import { adfToText, issueToHistoryItem, issuesToHistory } from '../src/adapters/jira.js';
import { generateHistory } from '../src/adapters/synthetic.js';
import { createActions } from '../src/actions.js';

const issue = (key, f) => ({ key, fields: { summary: `Epic ${key}`, issuetype: { name: 'Epic' }, created: '2026-01-01T00:00:00Z', duedate: '2026-01-21', components: [{ name: 'payments' }], labels: [], ...f } });

test('adf to text', () => {
  const adf = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello ' }, { type: 'text', text: 'world' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] }] };
  assert.equal(adfToText(adf), 'Hello world\nSecond');
  assert.equal(adfToText(null), '');
  assert.equal(adfToText('plain'), 'plain');
});

test('jira mapping: shipped, cancelled, open, and miss labels', () => {
  const shipped = issueToHistoryItem(issue('A-1', { resolutiondate: '2026-02-10T00:00:00Z', resolution: { name: 'Done' }, labels: ['miss-auth-team-dependency', 'other'] })).item;
  assert.equal(shipped.plannedDays, 20);
  assert.equal(shipped.actualDays, 40);
  assert.equal(shipped.outcome, 'shipped');
  assert.deepEqual(shipped.missReasons, ['auth team dependency']);
  assert.deepEqual(shipped.componentIds, ['payments']);

  const cancelled = issueToHistoryItem(issue('A-2', { resolutiondate: '2026-01-15T00:00:00Z', resolution: { name: "Won't Do" } })).item;
  assert.equal(cancelled.outcome, 'cancelled');
  assert.equal(cancelled.actualDays, null);

  assert.equal(issueToHistoryItem(issue('A-3', {})).item.outcome, 'open');
});

test('jira mapping: custom start field, and transparent skips', () => {
  const withStart = issueToHistoryItem(issue('B-1', { customfield_1: '2026-01-11T00:00:00Z', resolutiondate: '2026-02-10T00:00:00Z' }), { startField: 'customfield_1' }).item;
  assert.equal(withStart.plannedDays, 10);
  assert.equal(withStart.actualDays, 30);

  const { items, skipped } = issuesToHistory([
    issue('C-1', { resolutiondate: '2026-02-01T00:00:00Z' }),
    issue('C-2', { duedate: null }),
    issue('C-3', { duedate: '2025-12-01' }),
    issue('C-4', { resolution: { name: 'Duplicate' }, resolutiondate: '2026-01-05T00:00:00Z' }),
  ]);
  assert.equal(items.length, 1);
  assert.deepEqual(skipped.map((s) => s.key), ['C-2', 'C-3', 'C-4']);
  assert.ok(skipped.every((s) => s.reason));
});

test('synthetic history is deterministic, tagged, and has realistic spread', () => {
  const a = generateHistory({ seed: 7, count: 60 });
  const b = generateHistory({ seed: 7, count: 60 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.items, generateHistory({ seed: 8, count: 60 }).items);
  assert.equal(a.source, 'synthetic');
  assert.ok(a.items.every((i) => i.source === 'synthetic'));
  assert.ok(a.items.some((i) => i.outcome === 'cancelled'));
  const pay = a.items.filter((i) => i.componentIds[0] === 'payments' && i.outcome === 'shipped');
  const web = a.items.filter((i) => i.componentIds[0] === 'web' && i.outcome === 'shipped');
  const avg = (xs) => xs.reduce((n, i) => n + i.actualDays / i.plannedDays, 0) / xs.length;
  assert.ok(avg(pay) > avg(web), 'payments should slip more than web');
});

function memoryIO(history) {
  let records = [];
  return { io: { loadHistory: async () => history, loadRecords: async () => records, saveRecords: async (r) => { records = r; } }, get records() { return records; } };
}

test('actions: forecast -> remember -> resolve -> accuracy, end to end', async () => {
  const history = { ...generateHistory({ seed: 1, count: 80 }), skipped: [{ key: 'X-1', reason: 'no due date' }] };
  const mem = memoryIO(history);
  const act = createActions(mem.io);

  const f = await act.forecastPlan({ id: 'PLAN-1', title: 'Migrate payments gateway', componentIds: ['payments'], type: 'epic', plannedDays: 20 });
  assert.ok(f.forecastDays, 'should have a forecast with 80 synthetic items');
  assert.equal(f.evidence.source, 'synthetic');
  assert.equal(f.evidence.skipped, 1);
  assert.equal(mem.records.length, 1);

  await act.forecastPlan({ id: 'PLAN-1', title: 'Migrate payments gateway', componentIds: ['payments'], type: 'epic', plannedDays: 20 });
  assert.equal(mem.records.length, 1, 're-forecasting replaces the unscored record');

  assert.equal((await act.forecastAccuracy()).pending, 1);
  const r = await act.resolveForecast('PLAN-1', f.forecastDays.p50);
  assert.equal(r.found, true);
  assert.equal(r.scored.beatP50, true);
  assert.equal((await act.resolveForecast('PLAN-1', 10)).found, false);
  assert.equal((await act.forecastAccuracy()).status, 'too-few');

  const sim = await act.findSimilarWork({ title: 'payments gateway migration', componentIds: ['payments'] });
  assert.ok(sim.length > 0 && sim[0].similarity >= sim[sim.length - 1].similarity);

  await assert.rejects(() => act.forecastPlan({ title: 'x' }));
});
