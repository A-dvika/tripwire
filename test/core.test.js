import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph, blastRadius, upstream } from '../src/core/graph.js';
import { createTripwire, checkChange, findPrecedent, recordCleanShip, recordRecurrence } from '../src/core/tripwire.js';
import { assessChange } from '../src/core/verdict.js';

// settlement-job -> pricing-service -> pricing-lib ; reporting -> pricing-service ; cycle a<->b
const graph = buildGraph([
  { id: 'pricing-lib', owner: 'dana' },
  { id: 'pricing-service', owner: 'sam', dependsOn: ['pricing-lib'] },
  { id: 'settlement-job', owner: 'lee', dependsOn: ['pricing-service'] },
  { id: 'reporting', dependsOn: ['pricing-service', 'ghost'] },
  { id: 'a', dependsOn: ['b'] },
  { id: 'b', dependsOn: ['a'] },
  { id: 'unrelated' },
]);

const tw = createTripwire({
  id: 'INC-212',
  componentIds: ['pricing-lib'],
  rootCause: 'pricing-lib 2.3.1 latency regression under load caused retry exhaustion',
  severity: 'P1',
  owner: 'dana',
});

test('blast radius is transitive, ordered, cycle-safe, ignores dangling edges', () => {
  assert.deepEqual(blastRadius(graph, 'pricing-lib').map((r) => r.id).sort(), ['pricing-service', 'reporting', 'settlement-job']);
  assert.equal(blastRadius(graph, 'pricing-lib')[0].depth, 1);
  assert.deepEqual(blastRadius(graph, 'a').map((r) => r.id), ['b']);
  assert.deepEqual(blastRadius(graph, 'nope'), []);
  assert.deepEqual(upstream(graph, 'settlement-job').map((r) => r.id), ['pricing-service', 'pricing-lib']);
});

test('tripwire fires on direct change and cites precedent', () => {
  const hits = checkChange([tw], graph, { componentIds: ['pricing-lib'], text: 'Bump pricing-lib to 2.4.0 latency tweaks' });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].via, 'direct');
  assert.ok(hits[0].score > 0.8);
});

test('tripwire fires via dependency and downstream, not for unrelated changes', () => {
  const down = checkChange([tw], graph, { componentIds: ['settlement-job'] });
  assert.equal(down.length, 0); // settlement-job is downstream of the scar, changing it does not touch it
  const dep = checkChange([createTripwire({ id: 'INC-9', componentIds: ['settlement-job'], rootCause: 'batch timeout' })], graph, { componentIds: ['pricing-lib'] });
  assert.equal(dep[0].via, 'dependency');
  assert.equal(checkChange([tw], graph, { componentIds: ['unrelated'] }).length, 0);
});

test('verdict: P1 direct hit holds, owner is a reviewer; clean change clears', () => {
  const v = assessChange([tw], graph, { componentIds: ['pricing-lib'], text: 'latency regression pricing-lib' });
  assert.equal(v.verdict, 'hold');
  assert.ok(v.reviewers.includes('dana'));
  assert.ok(v.blast.length === 3);
  const ok = assessChange([tw], graph, { componentIds: ['unrelated'] });
  assert.equal(ok.verdict, 'clear');
});

test('precedent recall, recurrence hardens, clean ships retire', () => {
  const p = findPrecedent([tw], { componentIds: ['pricing-lib'], rootCause: 'latency regression in pricing-lib under load' });
  assert.equal(p.tripwire.id, 'tw-INC-212');
  assert.equal(findPrecedent([tw], { componentIds: ['reporting'], rootCause: 'latency regression' }), null);
  let t = createTripwire({ id: 'INC-1', componentIds: ['x'], rootCause: 'disk full' });
  for (let i = 0; i < 3; i++) t = recordCleanShip(t);
  assert.equal(t.status, 'retired');
  t = recordRecurrence(createTripwire({ id: 'INC-2', componentIds: ['x'], rootCause: 'disk full' }));
  assert.equal(t.recurrences, 1);
  assert.equal(recordCleanShip(t, 1).status, 'armed'); // recurred, so never auto-retires
});
