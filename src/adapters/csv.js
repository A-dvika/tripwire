// CSV import -> HistoryItem[]. Dependency-free, no eval/dynamic code. Mirrors the
// transparent style of jira.js: nothing is silently dropped; every skipped row gets a
// human-readable reason with its row number (row 1 = header, first data row = 2).
// Items are tagged source:'csv'.

export const LIMITS = { maxRows: 5000, maxBytes: 1_000_000 };

const DAY = 86_400_000;
const CANCEL = new Set(["cancelled", "canceled", "won't do", "wont do", "won't fix", 'declined', 'abandoned']);
const OPEN = new Set(['open', 'in progress', 'in-progress', 'todo', 'to do', 'backlog', 'ongoing']);

const ALIASES = {
  id: ['key', 'id'],
  title: ['title', 'summary', 'name'],
  components: ['components', 'component'],
  type: ['type', 'issuetype', 'issue_type'],
  plannedDays: ['planned_days', 'planned', 'original_planned_days', 'promised_days'],
  finalPlannedDays: ['final_planned_days', 'final_planned', 'replanned_days'],
  moves: ['due_moves', 'moves', 'times_moved'],
  actualDays: ['actual_days', 'actual'],
  start: ['start', 'start_date', 'startdate'],
  due: ['due', 'due_date', 'duedate'],
  resolved: ['resolved', 'resolution_date', 'resolutiondate'],
  status: ['status', 'outcome'],
  missReasons: ['miss_reasons', 'reasons', 'labels'],
};

/**
 * Parse CSV text into an array of string arrays (RFC 4180 style). Handles quoted fields,
 * "" escapes, commas/newlines inside quotes, CRLF/CR/LF, a leading BOM and trailing blank
 * lines. Wholly blank lines are dropped. Throws Error on an unterminated quote.
 */
export function parseCsv(text) {
  let s = String(text ?? '');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let quotedField = false;
  const endField = () => { row.push(field); field = ''; quotedField = false; };
  const endRow = () => {
    endField();
    if (!(row.length === 1 && row[0].trim() === '' )) rows.push(row);
    row = [];
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"' && field === '' && !quotedField) {
      inQuotes = true; quotedField = true;
    } else if (c === ',') endField();
    else if (c === '\n') endRow();
    else if (c === '\r') { if (s[i + 1] === '\n') i++; endRow(); }
    else field += c;
  }
  if (inQuotes) throw new Error('unterminated quoted field (a " was opened but never closed)');
  if (field !== '' || row.length) endRow();
  return rows;
}

const norm = (h) => String(h).trim().toLowerCase().replace(/[\s-]+/g, '_');
const splitList = (v) => [...new Set(String(v ?? '').split(/[;|]/).map((x) => x.trim()).filter(Boolean))];
const daysBetween = (from, to) => Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / DAY));
const validDate = (v) => /^\d{4}-\d{2}-\d{2}([T ].*)?$/.test(v) && !Number.isNaN(Date.parse(v));

function num(v, label) {
  if (!/^\d+(\.\d+)?$/.test(v)) return { err: `${label} "${v}" is not a positive number` };
  const n = Number(v);
  if (!(n > 0)) return { err: `${label} must be greater than 0` };
  return { n };
}

/**
 * @param {string} text CSV text
 * @param {{maxRows?:number, maxBytes?:number}} [opts]
 * @returns {{items:object[], skipped:{row:number,reason:string}[], errors:string[]}}
 */
export function csvToHistory(text, opts = {}) {
  const maxRows = opts.maxRows ?? LIMITS.maxRows;
  const maxBytes = opts.maxBytes ?? LIMITS.maxBytes;
  const fail = (...errors) => ({ items: [], skipped: [], errors });
  if (typeof text !== 'string' || !text.trim()) return fail('CSV is empty');
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > maxBytes) return fail(`CSV is too large (${bytes} bytes; limit ${maxBytes}). Split it into smaller files.`);

  let rows;
  try { rows = parseCsv(text); } catch (e) { return fail(`Could not parse CSV: ${e.message}`); }
  if (rows.length < 2) return fail('CSV needs a header row and at least one data row');
  if (rows.length - 1 > maxRows) return fail(`CSV has ${rows.length - 1} data rows; limit is ${maxRows}.`);

  // header -> column index by canonical field
  const header = rows[0].map(norm);
  const col = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    const idx = header.findIndex((h) => names.includes(h));
    if (idx >= 0) col[field] = idx;
  }
  const errors = [];
  if (col.title == null) errors.push('Missing required column: title (aliases: summary, name)');
  const hasDays = col.plannedDays != null;
  const hasDates = col.start != null && col.due != null;
  if (!hasDays && !hasDates) errors.push('Need either planned_days (+ actual_days) columns or start + due (+ resolved) date columns');
  if (errors.length) return fail(...errors);

  const items = [];
  const skipped = [];
  const seen = new Set();
  for (let r = 1; r < rows.length; r++) {
    const rowNo = r + 1;
    const cells = rows[r];
    const get = (f) => (col[f] == null ? '' : String(cells[col[f]] ?? '').trim());
    const skip = (reason) => skipped.push({ row: rowNo, reason });

    if (cells.every((c) => String(c).trim() === '')) { skip('empty row'); continue; }
    const title = get('title');
    if (!title) { skip('missing title'); continue; }
    const id = get('id') || `CSV-${rowNo}`;
    if (seen.has(id)) { skip(`duplicate id "${id}" (an earlier row already used it)`); continue; }

    const status = get('status').toLowerCase();
    const cancelled = CANCEL.has(status);

    // planned days: explicit number wins, else start -> due
    let plannedDays;
    const plannedRaw = get('plannedDays');
    const start = get('start');
    const due = get('due');
    if (plannedRaw) {
      const p = num(plannedRaw, 'planned_days');
      if (p.err) { skip(p.err); continue; }
      plannedDays = p.n;
    } else if (start || due) {
      if (!start) { skip('no start date'); continue; }
      if (!due) { skip('no due date (nothing to compare actual against)'); continue; }
      if (!validDate(start)) { skip(`start "${start}" is not a valid date (use YYYY-MM-DD)`); continue; }
      if (!validDate(due)) { skip(`due "${due}" is not a valid date (use YYYY-MM-DD)`); continue; }
      if (Date.parse(due) <= Date.parse(start)) { skip('due date is not after start'); continue; }
      plannedDays = daysBetween(start, due);
    } else { skip('no planned_days and no start/due dates'); continue; }

    // Optional: the plan after the due date was moved, and how many times it moved.
    // planned_days is always the ORIGINAL promise.
    let finalPlannedDays = plannedDays;
    const finalRaw = get('finalPlannedDays');
    if (finalRaw) {
      const fp = num(finalRaw, 'final_planned_days');
      if (fp.err) { skip(fp.err); continue; }
      finalPlannedDays = fp.n;
    }
    const movesRaw = get('moves');
    if (movesRaw && !/^\d+$/.test(movesRaw)) { skip(`due_moves "${movesRaw}" is not a whole number`); continue; }
    const moves = movesRaw ? Number(movesRaw) : finalPlannedDays !== plannedDays ? 1 : 0;

    const base = {
      id, title, text: '', finalPlannedDays, moves,
      componentIds: splitList(get('components')),
      type: get('type').toLowerCase() || undefined,
      plannedDays, owner: null,
      missReasons: splitList(get('missReasons')),
      source: 'csv',
    };

    if (cancelled) { items.push({ ...base, actualDays: null, outcome: 'cancelled' }); seen.add(id); continue; }

    let actualDays = null;
    const actualRaw = get('actualDays');
    const resolved = get('resolved');
    if (actualRaw) {
      const a = num(actualRaw, 'actual_days');
      if (a.err) { skip(a.err); continue; }
      actualDays = a.n;
    } else if (resolved) {
      if (!start) { skip('resolved date given but no start date to measure from (or give actual_days)'); continue; }
      if (!validDate(start)) { skip(`start "${start}" is not a valid date (use YYYY-MM-DD)`); continue; }
      if (!validDate(resolved)) { skip(`resolved "${resolved}" is not a valid date (use YYYY-MM-DD)`); continue; }
      if (Date.parse(resolved) < Date.parse(start)) { skip('resolved date is before start'); continue; }
      actualDays = daysBetween(start, resolved);
    }
    const open = actualDays == null || OPEN.has(status);
    items.push({ ...base, actualDays: open ? null : actualDays, outcome: open ? 'open' : 'shipped' });
    seen.add(id);
  }
  if (!items.length) errors.push(`No usable rows: all ${skipped.length} row(s) were skipped (see reasons)`);
  return { items, skipped, errors };
}

/**
 * Merge previously imported items with new ones, deduped by id; newer wins. Existing order
 * is kept (replaced in place), genuinely new ids are appended.
 */
export function mergeHistory(existingImported = [], newItems = []) {
  const map = new Map();
  for (const it of existingImported ?? []) map.set(it.id, it);
  for (const it of newItems ?? []) map.set(it.id, it);
  return [...map.values()];
}

export function summarizeHistory(items = []) {
  const s = { count: items.length, shipped: 0, cancelled: 0, open: 0, withReasons: 0 };
  for (const h of items) {
    const o = h.outcome ?? (h.actualDays != null ? 'shipped' : 'open');
    if (o === 'cancelled') s.cancelled++; else if (o === 'open') s.open++; else s.shipped++;
    if (h.missReasons?.length) s.withReasons++;
  }
  return s;
}
