// Teamwork Graph ingestion: publish each Tripwire forecast (and, once graded, its outcome)
// as an `atlassian:document` object associated to the Jira epic it is about.
// Pure mapping + batching with injected I/O so it is testable without Forge. The thin Forge
// wiring is `makeForgeGraphIO` (dynamic import of @forge/teamwork-graph, only runs on Forge).

export const MAX_BATCH = 100; // setObjects hard limit per request
export const SCHEMA_VERSION = '2.0';

const f1 = (n) => (n == null ? 'n/a' : Math.round(n * 10) / 10);
const pct = (p) => (p == null ? 'n/a' : `${Math.round(p * 100)}%`);

/** Human/agent-readable summary of one record. Plain text; this is what other experiences index. */
export function describeRecord(r) {
  const lines = [
    `Tripwire forecast for ${r.planId}, made ${r.madeAt}.`,
    `Planned ${f1(r.plannedDays)}d. Forecast p50 ${f1(r.p50Days)}d, p80 ${f1(r.p80Days)}d. ` +
      `Chance of finishing on plan: ${pct(r.onTimeProbability)}. Confidence: ${r.confidence ?? 'n/a'}.`,
  ];
  if (!r.scored) lines.push('Outcome: pending (not yet graded).');
  else if (r.cancelled) lines.push('Outcome: cancelled, not graded.');
  else {
    const bias = r.actualDays / r.p50Days - 1;
    lines.push(
      `Outcome: actual ${f1(r.actualDays)}d. ` +
        `${r.onTime ? 'Finished on plan' : 'Overran plan'}; ` +
        `${r.withinP80 ? 'inside' : 'outside'} the p80; ` +
        `${bias >= 0 ? 'ran' : 'came in'} ${Math.abs(Math.round(bias * 100))}% ${bias >= 0 ? 'over' : 'under'} the p50.`,
    );
  }
  return lines.join('\n');
}

/**
 * Map one stored forecast record to a Teamwork Graph `atlassian:document` object.
 * @param {object} r      record from core/calibration.js (planId = Jira epic key)
 * @param {{siteUrl:string, seq:number}} o  siteUrl like https://x.atlassian.net, seq = updateSequenceNumber
 */
export function toGraphObject(r, { siteUrl, seq }) {
  const base = String(siteUrl ?? '').replace(/\/+$/, '');
  const text = describeRecord(r);
  const labels = ['tripwire', 'forecast', r.scored ? (r.cancelled ? 'cancelled' : 'graded') : 'pending'];
  if (r.scored && !r.cancelled) labels.push(r.withinP80 ? 'within-p80' : 'outside-p80');
  return {
    schemaVersion: SCHEMA_VERSION,
    id: `tripwire:${r.planId}:${r.madeAt}`,
    updateSequenceNumber: seq,
    displayName: `Tripwire forecast: ${r.planId}${r.scored && !r.cancelled ? ` (actual ${f1(r.actualDays)}d vs p50 ${f1(r.p50Days)}d)` : ''}`,
    description: text.split('\n')[1],
    url: `${base}/browse/${encodeURIComponent(r.planId)}`,
    createdAt: r.madeAt,
    lastUpdatedAt: new Date().toISOString(),
    permissions: [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }],
    associations: [{ associationType: 'issueIdOrKeys', values: [r.planId] }],
    'atlassian:document': {
      type: { category: 'document', mimeType: 'text/plain' },
      content: { mimeType: 'text/plain', text },
      labels,
    },
  };
}

/** Map many records; every object gets a distinct, increasing updateSequenceNumber from `baseSeq`. */
export function toGraphObjects(records, { siteUrl, baseSeq }) {
  return records
    .filter((r) => r?.planId && r.madeAt)
    .map((r, i) => toGraphObject(r, { siteUrl, seq: baseSeq + i }));
}

export function chunk(xs, n = MAX_BATCH) {
  const out = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

/**
 * Push records into the graph in <=100-object batches.
 * @param {object[]} records
 * @param {object} io
 * @param {(req:{objects:object[], connectionId:string}) => Promise<{success?:boolean, error?:string, results?:object}>} io.setObjects
 * @param {string} io.connectionId
 * @param {string} io.siteUrl
 * @param {() => number} [io.now]  seq source; defaults to Date.now (monotonic across runs)
 * @returns {{sent:number, batches:number, failed:{batch:number, error:string}[]}}
 */
export async function ingestForecasts(records, io) {
  const { setObjects, connectionId, siteUrl, now = Date.now } = io;
  if (!connectionId) throw new Error('No Teamwork Graph connectionId (connect the app in Admin > Connected apps first).');
  const objects = toGraphObjects(records, { siteUrl, baseSeq: now() });
  const result = { sent: 0, batches: 0, failed: [] };
  for (const [i, batch] of chunk(objects).entries()) {
    result.batches++;
    try {
      const res = await setObjects({ objects: batch, connectionId });
      if (res && res.success === false) result.failed.push({ batch: i, error: String(res.error ?? 'rejected') });
      else result.sent += batch.length;
    } catch (e) {
      result.failed.push({ batch: i, error: String(e?.message ?? e) });
    }
  }
  return result;
}

/**
 * Forge wiring. `graph.setObjects` is a method on the `graph` export (do not destructure it).
 * Only call this inside Forge; tests inject their own setObjects.
 */
export async function makeForgeGraphIO({ connectionId, siteUrl }) {
  const { graph } = await import('@forge/teamwork-graph');
  return { setObjects: (req) => graph.setObjects(req), connectionId, siteUrl };
}
