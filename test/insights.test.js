import test from 'node:test';
import assert from 'node:assert/strict';
import { promiseHistory, issueToHistoryItem } from '../src/adapters/jira.js';
import { forecast } from '../src/core/forecast.js';
import { promiseCurve, auditPromises, openPromises } from '../src/core/insights.js';
import { createActions } from '../src/actions.js';

const change = (created, from, to) => ({ created, items: [{ field: 'duedate', from, to }] });
const issue = (duedate, histories, extra = {}) => ({
  key: 'PLAT-1',
  fields: { summary: 'Migrate', created: '2026-01-01T00:00:00Z', duedate, ...extra },
  changelog: { histories },
});

test('original due date and move count come from the changelog, in any order', () => {
  const h = [change('2026-03-01T00:00:00Z', '2026-02-20', '2026-04-10'), change('2026-02-10T00:00:00Z', '2026-01-21', '2026-02-20')];
  assert.deepEqual(promiseHistory(issue('2026-04-10', h)), { originalDue: '2026-01-21', moves: 2, trail: ['2026-01-21', '2026-02-20', '2026-04-10'] });
  assert.deepEqual(promiseHistory(issue('2026-01-21', [])), { originalDue: '2026-01-21', moves: 0, trail: ['2026-01-21'] });
});

test('setting a due date for the first time is the promise, not a move; clearing it keeps the promise', () => {
  assert.deepEqual(promiseHistory(issue('2026-01-21', [change('2026-01-02T00:00:00Z', null, '2026-01-21')])), { originalDue: '2026-01-21', moves: 0, trail: ['2026-01-21'] });
  assert.deepEqual(promiseHistory(issue(null, [change('2026-01-25T00:00:00Z', '2026-01-21', null)])), { originalDue: '2026-01-21', moves: 0, trail: ['2026-01-21'] });
});

test('slip is measured against the original promise, not the moved date', () => {
  const { item } = issueToHistoryItem(issue('2026-02-20', [change('2026-01-19T00:00:00Z', '2026-01-21', '2026-02-20')], { resolutiondate: '2026-02-15T00:00:00Z', resolution: { name: 'Done' } }));
  assert.equal(item.plannedDays, 20);
  assert.equal(item.finalPlannedDays, 50);
  assert.equal(item.actualDays, 45);
  assert.equal(item.moves, 1);
  const a = auditPromises([item]);
  assert.equal(a.keptOnPaperPct, 100);
  assert.equal(a.keptInFactPct, 0);
  assert.equal(a.rewritten[0].id, 'PLAT-1');
});

test('audit of no work is empty rather than NaN', () => {
  assert.deepEqual(auditPromises([]), { finished: 0, keptOnPaperPct: null, keptInFactPct: null, moved: 0, hiddenLateDays: 0, hiddenCount: 0, rewritten: [] });
});

const past = (id, actual) => ({ id, title: 'Migrate payments gateway', componentIds: ['payments'], type: 'epic', plannedDays: 10, actualDays: actual, outcome: 'shipped' });
const history = [past('a', 8), past('b', 10), past('c', 15), past('d', 20), past('e', 30)];
const plan = { title: 'Migrate payments gateway', componentIds: ['payments'], type: 'epic', plannedDays: 10 };

test('promise curve is sorted and never decreases as the promise gets longer', () => {
  const c = promiseCurve(forecast(history, plan));
  assert.ok(c.length >= 4);
  for (let i = 1; i < c.length; i++) {
    assert.ok(c[i].days > c[i - 1].days);
    assert.ok(c[i].chance >= c[i - 1].chance);
  }
  assert.equal(c.find((p) => p.days === 10).chance, 40);
  assert.deepEqual(promiseCurve(forecast([], plan)), []);
});

test('open promises: past the date is broken, long-running work is riskier, no history is unknown', () => {
  const now = Date.parse('2026-12-17T00:00:00Z');
  const open = (id, daysAgo, extra = {}) => ({ ...plan, id, outcome: 'open', start: new Date(now - daysAgo * 86400000).toISOString(), ...extra });
  const out = openPromises(history, [open('NEW-1', 0), open('MID-1', 9), open('LATE-1', 14), open('ODD-1', 1, { title: 'zzz', componentIds: [], type: 'other' })], now);
  const by = Object.fromEntries(out.map((e) => [e.id, e]));
  assert.equal(by['LATE-1'].state, 'broken');
  assert.equal(by['LATE-1'].daysLate, 4);
  assert.ok(by['MID-1'].chance < by['NEW-1'].chance);
  assert.equal(by['ODD-1'].state, 'unknown');
  assert.equal(out[0].id, 'LATE-1');
});

function actionsWith(hist, records = []) {
  let stored = records;
  const act = createActions({ loadHistory: async () => hist, loadRecords: async () => stored, saveRecords: async (r) => { stored = r; } });
  return { act, get records() { return stored; } };
}
const rec = (planId, madeAt) => ({ planId, madeAt, plannedDays: 10, p50Days: 15, p80Days: 20, onTimeProbability: 0.4, scored: false });

test('a tracked forecast grades itself once Jira shows the epic finished after the forecast was made', async () => {
  const items = [...history, { ...past('PLAT-9', 18), resolvedAt: '2026-12-10T00:00:00Z' }];
  const h = actionsWith({ items, source: 'jira' }, [rec('PLAT-9', '2026-11-20T00:00:00Z'), rec('PLAT-10', '2026-11-20T00:00:00Z')]);
  const out = await h.act.forecastAccuracy();
  assert.equal(out.pending, 1);
  assert.equal(out.gradedList[0].planId, 'PLAT-9');
  assert.equal(out.gradedList[0].withinP80, true);
  assert.equal(h.records[0].scored, true);
});

test('never grades against simulated history, or against work that finished before the forecast', async () => {
  const items = [{ ...past('PLAT-9', 18), resolvedAt: '2026-12-10T00:00:00Z' }];
  const sim = actionsWith({ items, simulated: true }, [rec('PLAT-9', '2026-11-20T00:00:00Z')]);
  assert.equal((await sim.act.forecastAccuracy()).pending, 1);
  const late = actionsWith({ items }, [rec('PLAT-9', '2026-12-15T00:00:00Z')]);
  assert.equal((await late.act.forecastAccuracy()).pending, 1);
});

test('forecasting an epic that already finished does not add it to the track record', async () => {
  const h = actionsWith({ items: history });
  const out = await h.act.forecastPlan({ ...plan, id: 'a' });
  assert.equal(out.tracked, false);
  assert.match(out.trackingNote, /already finished/);
  assert.equal(h.records.length, 0);
  assert.ok(out.curve.length > 0);
  assert.equal(out.samples, undefined);
});

test('a failing Teamwork Graph publish never breaks a forecast, and is called with the new record', async () => {
  let published = null;
  let stored = [];
  const act = createActions({
    loadHistory: async () => ({ items: history }),
    loadRecords: async () => stored,
    saveRecords: async (r) => { stored = r; },
    publish: async (recs) => { published = recs; throw new Error('graph down'); },
  });
  const out = await act.forecastPlan({ ...plan, id: 'NEW-7' });
  assert.equal(out.tracked, true);
  assert.equal(published[0].planId, 'NEW-7');
  assert.equal(stored.length, 1);
});
