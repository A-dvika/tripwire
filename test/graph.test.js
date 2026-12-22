import test from 'node:test';
import assert from 'node:assert/strict';
import { toGraphObject, toGraphObjects, ingestForecasts, chunk, describeRecord } from '../src/forge/graph.js';

const pending = { planId: 'ABC-1', madeAt: '2026-12-01T00:00:00.000Z', plannedDays: 10, p50Days: 14, p80Days: 20, onTimeProbability: 0.3, confidence: 'medium', scored: false };
const graded = { ...pending, scored: true, cancelled: false, actualDays: 16, withinP80: true, onTime: false };
const site = 'https://x.atlassian.net/';

test('maps a pending record to a document linked to the epic', () => {
  const o = toGraphObject(pending, { siteUrl: site, seq: 5 });
  assert.equal(o.id, 'tripwire:ABC-1:2026-12-01T00:00:00.000Z');
  assert.equal(o.updateSequenceNumber, 5);
  assert.equal(o.url, 'https://x.atlassian.net/browse/ABC-1');
  assert.deepEqual(o.associations, [{ associationType: 'issueIdOrKeys', values: ['ABC-1'] }]);
  assert.ok(o['atlassian:document'].labels.includes('pending'));
  assert.match(o['atlassian:document'].content.text, /pending/);
});

test('graded record carries the outcome', () => {
  const t = describeRecord(graded);
  assert.match(t, /actual 16d/);
  assert.match(t, /Overran plan/);
  assert.match(t, /inside the p80/);
  assert.ok(toGraphObject(graded, { siteUrl: site, seq: 1 })['atlassian:document'].labels.includes('graded'));
});

test('cancelled record is not graded', () => {
  assert.match(describeRecord({ ...pending, scored: true, cancelled: true }), /cancelled/);
});

test('sequence numbers strictly increase; junk records dropped', () => {
  const os = toGraphObjects([pending, null, { planId: 'X' }, graded], { siteUrl: site, baseSeq: 100 });
  assert.deepEqual(os.map((o) => o.updateSequenceNumber), [100, 101]);
});

test('ingest batches at 100 and reports failures', async () => {
  const recs = Array.from({ length: 250 }, (_, i) => ({ ...pending, planId: `ABC-${i}` }));
  const calls = [];
  const setObjects = async (req) => {
    calls.push(req);
    if (calls.length === 2) return { success: false, error: 'boom' };
    return { success: true };
  };
  const res = await ingestForecasts(recs, { setObjects, connectionId: 'c1', siteUrl: site, now: () => 1000 });
  assert.deepEqual(calls.map((c) => c.objects.length), [100, 100, 50]);
  assert.ok(calls.every((c) => c.connectionId === 'c1'));
  assert.equal(res.sent, 150);
  assert.deepEqual(res.failed, [{ batch: 1, error: 'boom' }]);
  const seqs = calls.flatMap((c) => c.objects.map((o) => o.updateSequenceNumber));
  assert.equal(new Set(seqs).size, 250);
});

test('ingest needs a connectionId; thrown errors are captured', async () => {
  await assert.rejects(() => ingestForecasts([pending], { setObjects: async () => {}, siteUrl: site }), /connectionId/);
  const res = await ingestForecasts([pending], { setObjects: async () => { throw new Error('net'); }, connectionId: 'c', siteUrl: site });
  assert.equal(res.failed[0].error, 'net');
});

test('chunk', () => assert.deepEqual(chunk([1, 2, 3], 2), [[1, 2], [3]]));
