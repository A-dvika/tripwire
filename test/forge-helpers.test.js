import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAllEpics, safely } from '../src/forge/helpers.js';

const ok = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => '' });

test('fetchAllEpics follows nextPageToken and stops on last page', async () => {
  const seen = [];
  const pages = [ok({ issues: [{ key: 'A-1' }], nextPageToken: 't2' }), ok({ issues: [{ key: 'A-2' }], isLast: true })];
  const out = await fetchAllEpics(async (p) => { seen.push(p.get('nextPageToken')); return pages.shift(); });
  assert.deepEqual(out.map((i) => i.key), ['A-1', 'A-2']);
  assert.deepEqual(seen, [null, 't2']);
});

test('fetchAllEpics stops on repeated token (no infinite loop)', async () => {
  let calls = 0;
  await fetchAllEpics(async () => { calls++; return ok({ issues: [{ key: 'X' }], nextPageToken: 'same' }); });
  assert.equal(calls, 2);
});

test('fetchAllEpics surfaces Jira 403 clearly; safely turns it into {error}', async () => {
  const res = { ok: false, status: 403, text: async () => 'nope' };
  await assert.rejects(fetchAllEpics(async () => res), /HTTP 403.*read:jira-work/);
  const out = await safely(() => fetchAllEpics(async () => res));
  assert.match(out.error, /HTTP 403/);
});
