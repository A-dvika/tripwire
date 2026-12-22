import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv, csvToHistory, mergeHistory, summarizeHistory } from '../src/adapters/csv.js';
import { forecast } from '../src/core/forecast.js';

test('parseCsv: quotes, escapes, embedded commas/newlines, CRLF, BOM, trailing blanks', () => {
  const t = '﻿a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n1,,3\r\n\r\n\n';
  assert.deepEqual(parseCsv(t), [['a', 'b', 'c'], ['x, y', 'say "hi"', 'line1\nline2'], ['1', '', '3']]);
  assert.deepEqual(parseCsv('a,b\rc,d'), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(parseCsv('a,b\nc,"d"'), [['a', 'b'], ['c', 'd']]);
  assert.throws(() => parseCsv('a\n"open'), /unterminated/);
});

test('aliases, case-insensitivity, list splitting, source tag', () => {
  const r = csvToHistory('ID,Summary,Component,IssueType,Planned,Actual,Outcome,Reasons\nX-1,Do thing,a;b|c,Epic,10,15,Done,r1; r2 |r1\n');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.items[0], {
    id: 'X-1', title: 'Do thing', text: '', componentIds: ['a', 'b', 'c'], type: 'epic', plannedDays: 10,
    finalPlannedDays: 10, moves: 0,
    owner: null, missReasons: ['r1', 'r2'], source: 'csv', actualDays: 15, outcome: 'shipped',
  });
});

test('moved due dates: planned_days is the original promise, final plan and move count are kept', () => {
  const r = csvToHistory('key,title,planned_days,final_planned_days,actual_days,due_moves\nA,a,10,25,24,2\nB,b,10,18,17,\nC,c,10,,9,\nD,d,10,12,11,x\n');
  assert.deepEqual(r.items.map((i) => [i.id, i.plannedDays, i.finalPlannedDays, i.moves]), [['A', 10, 25, 2], ['B', 10, 18, 1], ['C', 10, 10, 0]]);
  assert.match(r.skipped[0].reason, /due_moves/);
});

test('sample history shows the paper-vs-fact gap the demo relies on', async () => {
  const { auditPromises } = await import('../src/core/insights.js');
  const { SAMPLE_CSV } = await import('../src/adapters/sample-data.js');
  const fs = await import('node:fs');
  assert.equal(SAMPLE_CSV, fs.readFileSync(new URL('../docs/sample-history.csv', import.meta.url), 'utf8'), 'sample-data.js is out of sync with docs/sample-history.csv');
  const a = auditPromises(csvToHistory(SAMPLE_CSV).items);
  assert.ok(a.keptOnPaperPct - a.keptInFactPct >= 40, `gap ${a.keptOnPaperPct} vs ${a.keptInFactPct}`);
});

test('days derived from dates like the jira adapter', () => {
  const r = csvToHistory('key,title,start,due,resolved\nA,t,2026-01-01,2026-01-21,2026-02-10\nB,t2,2026-01-01,2026-01-21,\n');
  assert.equal(r.items[0].plannedDays, 20);
  assert.equal(r.items[0].actualDays, 40);
  assert.equal(r.items[0].outcome, 'shipped');
  assert.equal(r.items[1].outcome, 'open');
  assert.equal(r.items[1].actualDays, null);
});

test('cancelled and open outcomes', () => {
  const r = csvToHistory("key,title,planned_days,actual_days,status\nA,a,5,,Won't Do\nB,b,5,,\nC,c,5,3,Declined\nD,d,5,4,In Progress\nE,e,5,6,\n");
  assert.deepEqual(r.items.map((i) => i.outcome), ['cancelled', 'open', 'cancelled', 'open', 'shipped']);
  assert.equal(r.items[2].actualDays, null);
});

test('skips carry row numbers and reasons; nothing silently dropped', () => {
  const r = csvToHistory([
    'key,title,planned_days,actual_days,start,due,resolved',
    'A,ok,5,6,,,',
    'B,,5,6,,,',
    'C,no plan,,,,,',
    'D,bad num,abc,6,,,',
    'E,zero,0,6,,,',
    'F,no due,,,2026-01-01,,',
    'G,bad due,,,2026-01-01,nope,',
    'H,due<=start,,,2026-01-10,2026-01-05,',
    'A,dup,5,6,,,',
    ',,,,,,',
    'I,resolved before start,,,2026-01-10,2026-01-20,2026-01-01',
  ].join('\n'));
  assert.equal(r.items.length, 1);
  assert.equal(r.items.length + r.skipped.length, 11);
  const byRow = Object.fromEntries(r.skipped.map((s) => [s.row, s.reason]));
  assert.match(byRow[3], /missing title/);
  assert.match(byRow[4], /no planned_days/);
  assert.match(byRow[5], /not a positive number/);
  assert.match(byRow[6], /greater than 0/);
  assert.match(byRow[7], /no due date/);
  assert.match(byRow[8], /not a valid date/);
  assert.match(byRow[9], /not after start/);
  assert.match(byRow[10], /duplicate id/);
  assert.match(byRow[11], /empty row/);
  assert.match(byRow[12], /before start/);
});

test('fatal errors and limits', () => {
  assert.match(csvToHistory('').errors[0], /empty/);
  assert.match(csvToHistory('key,planned_days\nA,5\n').errors[0], /title/);
  assert.match(csvToHistory('title,foo\nA,5\n').errors.join(), /planned_days/);
  assert.match(csvToHistory('title,planned_days\n"A,5\n').errors[0], /unterminated/);
  assert.match(csvToHistory('title,planned_days\nA,5\nB,6\nC,7\n', { maxRows: 2 }).errors[0], /limit is 2/);
  assert.match(csvToHistory('title,planned_days\nA,5\n', { maxBytes: 10 }).errors[0], /too large/);
  assert.match(csvToHistory('title,planned_days\n,5\n').errors.join(), /No usable rows/);
  const big = 'title,planned_days\n' + 'a,1\n'.repeat(5001);
  assert.match(csvToHistory(big).errors[0], /limit is 5000/);
});

test('mergeHistory: dedupe by id, newer wins; summarizeHistory', () => {
  const old = [{ id: 'A', title: 'old', outcome: 'open' }, { id: 'B', title: 'b', outcome: 'shipped', actualDays: 3 }];
  const next = [{ id: 'A', title: 'new', outcome: 'shipped', actualDays: 4, missReasons: ['x'] }, { id: 'C', title: 'c', outcome: 'cancelled' }];
  const m = mergeHistory(old, next);
  assert.deepEqual(m.map((i) => i.id), ['A', 'B', 'C']);
  assert.equal(m[0].title, 'new');
  assert.deepEqual(summarizeHistory(m), { count: 3, shipped: 2, cancelled: 1, open: 0, withReasons: 1 });
  assert.deepEqual(mergeHistory(undefined, next).length, 2);
});

test('docs/sample-history.csv parses cleanly and drives a forecast', () => {
  const text = readFileSync(new URL('../docs/sample-history.csv', import.meta.url), 'utf8');
  const r = csvToHistory(text);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.skipped, []);
  assert.equal(r.items.length, 30);
  const s = summarizeHistory(r.items);
  assert.ok(s.cancelled >= 3 && s.open >= 2 && s.shipped >= 20);
  const f = forecast(r.items, { title: 'Migrate payments gateway provider', componentIds: ['payments'], type: 'epic', plannedDays: 20 });
  assert.ok(f.sampleSize >= 3);
  assert.ok(f.forecastDays, f.note);
  assert.ok(f.ratio.p50 > 1.2, 'payments work historically slips');
  assert.ok(f.topMissReasons.length > 0);
});
