// Maps Jira REST issues (v3 shape, ideally fetched with expand=changelog) to HistoryItem.
//
// The important part: a plan is measured against the due date that was ORIGINALLY promised,
// recovered from the changelog, not against whatever the due date says today. An epic that was
// moved three times and then "finished on time" did not keep its promise.
//
// Transparent about what it drops: callers get `skipped` with a reason per issue.

const DAY = 86_400_000;
const CANCEL_RESOLUTIONS = new Set(["won't do", "won't fix", 'cancelled', 'canceled', 'declined', 'abandoned']);
const IGNORE_RESOLUTIONS = new Set(['duplicate', 'cannot reproduce', 'invalid']);

/** Atlassian Document Format -> plain text. Also accepts plain strings. */
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  const inner = (node.content ?? []).map(adfToText).join(node.type === 'doc' ? '\n' : '');
  return inner;
}

const days = (from, to) => Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / DAY));
const dateOnly = (v) => (typeof v === 'string' ? v.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null : null);

/**
 * The first due date this issue ever had, and how many times it was changed afterwards.
 * @returns {{originalDue:string|null, moves:number}}
 */
export function promiseHistory(issue) {
  const changes = (issue.changelog?.histories ?? [])
    .flatMap((h) => (h.items ?? []).filter((i) => i.field === 'duedate' || i.fieldId === 'duedate').map((i) => ({ at: Date.parse(h.created), from: dateOnly(i.from), to: dateOnly(i.to) })))
    .sort((a, b) => a.at - b.at);
  const current = dateOnly(issue.fields?.duedate);
  if (!changes.length) return { originalDue: current, moves: 0, trail: current ? [current] : [] };
  const dates = [changes[0].from, ...changes.map((c) => c.to)].filter(Boolean);
  const originalDue = dates[0] ?? current;
  const trail = dates.filter((d, i) => i === 0 || d !== dates[i - 1]);
  if (!trail.length && current) trail.push(current);
  return { originalDue, moves: Math.max(0, trail.length - 1), trail };
}

/**
 * @param {object} issue
 * @param {{startField?:string}} [opts] custom field id holding the planned start. Falls back to `created`.
 * @returns {{item:object}|{skip:string}}
 */
export function issueToHistoryItem(issue, opts = {}) {
  const f = issue.fields ?? {};
  const start = (opts.startField && f[opts.startField]) || f.created;
  if (!start) return { skip: 'no start date' };
  const { originalDue, moves, trail } = promiseHistory(issue);
  if (!originalDue) return { skip: 'no due date (nothing to compare actual against)' };
  if (Date.parse(originalDue) <= Date.parse(start)) return { skip: 'due date is not after start' };

  const resolution = f.resolution?.name?.toLowerCase();
  if (resolution && IGNORE_RESOLUTIONS.has(resolution)) return { skip: `resolution "${f.resolution.name}"` };

  const finalDue = dateOnly(f.duedate) ?? originalDue;
  const labels = f.labels ?? [];
  const base = {
    id: issue.key,
    title: f.summary ?? issue.key,
    text: adfToText(f.description),
    componentIds: (f.components ?? []).map((c) => c.name),
    type: f.issuetype?.name?.toLowerCase(),
    plannedDays: days(start, originalDue),
    finalPlannedDays: days(start, finalDue),
    moves,
    trail,
    start,
    originalDue,
    due: finalDue,
    owner: f.assignee?.displayName ?? null,
    missReasons: labels.filter((l) => /^miss[-:]/i.test(l)).map((l) => l.replace(/^miss[-:]/i, '').replace(/[-_]/g, ' ').trim()),
  };

  if (resolution && CANCEL_RESOLUTIONS.has(resolution)) return { item: { ...base, actualDays: null, outcome: 'cancelled' } };
  if (!f.resolutiondate) return { item: { ...base, actualDays: null, outcome: 'open' } };
  return { item: { ...base, actualDays: days(start, f.resolutiondate), resolvedAt: f.resolutiondate, outcome: 'shipped' } };
}

export function issuesToHistory(issues, opts = {}) {
  const items = [];
  const skipped = [];
  for (const issue of issues) {
    const r = issueToHistoryItem(issue, opts);
    if (r.item) items.push(r.item);
    else skipped.push({ key: issue.key, reason: r.skip });
  }
  return { items, skipped };
}
