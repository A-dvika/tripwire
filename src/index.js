import ResolverModule from '@forge/resolver';
import { createActions } from './actions.js';
import { safely } from './forge/helpers.js';
import { loadHistory, loadRecords, saveRecords, loadCsv, saveCsv, csvMeta, publishForecasts, onGraphConnectionChange } from './forge/io.js';
import { SAMPLE_CSV } from './adapters/sample-data.js';
import { csvToHistory, mergeHistory, summarizeHistory } from './adapters/csv.js';

// @forge/resolver is transpiled CJS: bundlers unwrap the default export, native Node ESM does not.
const Resolver = ResolverModule.default ?? ResolverModule;

const actions = createActions({ loadHistory, loadRecords, saveRecords, publish: publishForecasts });

// Teamwork Graph connector callback (only used once the graph:connector module is in the manifest).
export { onGraphConnectionChange };
const split = (s) => (s ? String(s).split(',').map((x) => x.trim()).filter(Boolean) : []);

// Rovo actions / MCP tools: handler receives (payload, context); payload carries the declared inputs.
// Failures are returned as {error} text so the agent can tell the user instead of crashing.
export const forecastPlanFn = (payload) =>
  safely(() => actions.forecastPlan({ title: payload.title, text: payload.text, plannedDays: Number(payload.plannedDays), componentIds: split(payload.components), type: 'epic' }));

export const findSimilarWorkFn = (payload) =>
  safely(() => actions.findSimilarWork({ title: payload.title, componentIds: split(payload.components), type: 'epic' }));

export const forecastAccuracyFn = () => safely(() => actions.forecastAccuracy());

export const promisesAtRiskFn = (payload) => {
  const key = String(payload?.projectKey ?? '').trim().toUpperCase();
  return safely(() => actions.promises(Date.now(), { projectKey: /^[A-Z][A-Z0-9]+$/.test(key) ? key : undefined }));
};

// Jira project page (UI Kit) -> same actions. Errors come back as {error} so the UI can show them.
const r = new Resolver();
r.define('forecast', ({ payload }) =>
  safely(() => actions.forecastPlan({ ...payload, componentIds: split(payload.components), type: 'epic', id: payload.id || undefined })));
r.define('similar', ({ payload }) => safely(() => actions.findSimilarWork({ ...payload, componentIds: split(payload.components), type: 'epic' })));
r.define('accuracy', () => safely(() => actions.forecastAccuracy()));
r.define('promises', (req) => safely(() => actions.promises(Date.now(), { projectKey: req?.context?.extension?.project?.key })));
r.define('importCsv', ({ payload }) =>
  safely(async () => {
    const { items, skipped, errors } = csvToHistory(String(payload?.text ?? ''));
    if (errors.length) return { ok: false, errors };
    // Real imports replace the fictional sample rather than mixing with it.
    const meta = await csvMeta();
    const merged = mergeHistory(meta.sample ? [] : await loadCsv(), items);
    await saveCsv(merged);
    return { ok: true, added: items.length, skipped, summary: summarizeHistory(merged) };
  }));
r.define('clearCsv', () => safely(async () => { await saveCsv([]); return { ok: true }; }));
r.define('historyInfo', () => safely(async () => ({ ...summarizeHistory(await loadCsv()), sample: (await csvMeta()).sample })));
r.define('loadSample', () =>
  safely(async () => {
    const meta = await csvMeta();
    if (meta.count && !meta.sample) return { ok: false, errors: ['You already imported your own history. Clear it first if you want the sample instead.'] };
    const { items } = csvToHistory(SAMPLE_CSV);
    await saveCsv(items, { sample: true });
    return { ok: true, added: items.length, skipped: [], sample: true, summary: summarizeHistory(items) };
  }));
r.define('resolve', ({ payload }) => safely(() => {
    const days = payload.actualDays === null ? null : Number(payload.actualDays);
    if (days !== null && !(days > 0)) throw new Error('Enter the number of days it actually took (more than 0).');
    return actions.resolveForecast(payload.planId, days);
  }));
export const resolver = r.getDefinitions();
