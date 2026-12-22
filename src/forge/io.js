// Forge-specific I/O behind the testable action layer: Jira for history, KVS for the track record.
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { issuesToHistory } from '../adapters/jira.js';
import { generateHistory } from '../adapters/synthetic.js';
import { mergeHistory } from '../adapters/csv.js';
import { fetchAllEpics } from './helpers.js';

const RECORDS_KEY = 'forecast-records';
const MIN_REAL_ITEMS = 8; // below this, real history is too thin to forecast from

// NOTE: pass the URLSearchParams object itself to route``: @forge/api's route() passes a
// URLSearchParams through verbatim but encodeURIComponent()s a string (which would mangle ?a=b&c=d).
// Read as the current user, so nobody sees epics through Tripwire that they can't see in Jira.
const fetchEpics = () =>
  fetchAllEpics((params) => api.asUser().requestJira(route`/rest/api/3/search/jql?${params}`, { headers: { Accept: 'application/json' } }));

/**
 * Finished work to learn from, plus the open epics to check. If there is too little real
 * history we switch to a seeded simulation as a whole (never mixing invented rows into
 * real ones) and flag it with simulated:true.
 */
export async function loadHistory() {
  const real = issuesToHistory(await fetchEpics());
  const open = real.items.filter((i) => i.outcome === 'open');
  const jira = real.items.filter((i) => i.outcome !== 'open');
  const [csvAll, meta] = await Promise.all([loadCsv(), csvMeta()]);
  const csv = csvAll.filter((i) => i.outcome !== 'open');
  const csvLabel = meta.sample ? `${csv.length} rows of fictional sample history (ACME)` : `${csv.length} imported CSV rows`;
  // Imported CSV rows win on an id collision; Jira + CSV are combined.
  const combined = mergeHistory(jira, csv);
  if (combined.length >= MIN_REAL_ITEMS) {
    const source = csv.length && jira.length ? `jira + ${csvLabel}` : csv.length ? csvLabel : 'jira';
    return { items: combined, open, skipped: real.skipped, source, simulated: false, sample: Boolean(meta.sample && csv.length) };
  }
  return {
    items: generateHistory({ seed: 42, count: 60 }).items,
    open,
    skipped: real.skipped,
    source: `simulated history (only ${combined.length} usable finished items here: ${jira.length} Jira epics, ${csv.length} imported; ${MIN_REAL_ITEMS} needed)`,
    simulated: true,
  };
}

// Imported CSV history lives in KVS, chunked: a single KVS value is size-limited.
const CSV_META = 'history:csv:meta';
const CSV_CHUNK = 150;

export async function loadCsv() {
  const meta = await kvs.get(CSV_META);
  if (!meta?.chunks) return [];
  const parts = await Promise.all(Array.from({ length: meta.chunks }, (_, i) => kvs.get(`history:csv:${i}`)));
  return parts.flat().filter(Boolean);
}

export async function csvMeta() {
  return (await kvs.get(CSV_META)) ?? { chunks: 0, count: 0, sample: false };
}

export async function saveCsv(items, { sample = false } = {}) {
  const prev = (await kvs.get(CSV_META))?.chunks ?? 0;
  const chunks = Math.ceil(items.length / CSV_CHUNK);
  for (let i = 0; i < chunks; i++) await kvs.set(`history:csv:${i}`, items.slice(i * CSV_CHUNK, (i + 1) * CSV_CHUNK));
  for (let i = chunks; i < prev; i++) await kvs.delete(`history:csv:${i}`);
  await kvs.set(CSV_META, { chunks, count: items.length, sample: Boolean(sample && items.length) });
}

export async function loadRecords() {
  return (await kvs.get(RECORDS_KEY)) ?? [];
}

export async function saveRecords(records) {
  await kvs.set(RECORDS_KEY, records);
}

// ---- Teamwork Graph (optional). Inert until a site admin connects the graph:connector,
// which stores a connectionId. Best effort: a graph failure never breaks a forecast.
const GRAPH_SECRET = 'teamwork-graph-connection';

export async function onGraphConnectionChange(request) {
  if (request?.action === 'DELETED') await kvs.deleteSecret(GRAPH_SECRET);
  else if (request?.connectionId) await kvs.setSecret(GRAPH_SECRET, { connectionId: request.connectionId });
  return { success: true };
}

let siteUrlCache;
async function siteUrl() {
  if (!siteUrlCache) {
    const res = await api.asApp().requestJira(route`/rest/api/3/serverInfo`, { headers: { Accept: 'application/json' } });
    siteUrlCache = res.ok ? (await res.json()).baseUrl : '';
  }
  return siteUrlCache;
}

export async function publishForecasts(records) {
  try {
    const cfg = await kvs.getSecret(GRAPH_SECRET);
    if (!cfg?.connectionId || !records.length) return { sent: 0, skipped: 'not connected' };
    const { ingestForecasts, makeForgeGraphIO } = await import('./graph.js');
    return await ingestForecasts(records, await makeForgeGraphIO({ connectionId: cfg.connectionId, siteUrl: await siteUrl() }));
  } catch (e) {
    console.warn('Teamwork Graph publish failed:', e?.message ?? e);
    return { sent: 0, error: String(e?.message ?? e) };
  }
}
