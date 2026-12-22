// Reference-class forecasting over an org's own history. Deterministic: the numbers
// never come from an LLM, so they are reproducible and testable. An LLM (Rovo) only
// narrates the result.
import { tokenize } from './tripwire.js';

/**
 * @typedef {object} HistoryItem
 * @property {string} id
 * @property {string} title
 * @property {string} [text]
 * @property {string[]} [componentIds]
 * @property {string} [type]            e.g. 'epic'
 * @property {number} plannedDays
 * @property {number|null} [actualDays] null/undefined while unresolved
 * @property {'shipped'|'cancelled'|'open'} [outcome]  default: shipped if actualDays set
 * @property {string[]} [missReasons]   why it slipped / failed (labels, root causes)
 * @property {string|null} [owner]
 */

const jaccard = (a, b) => {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
};

export function similarity(plan, item) {
  const t = jaccard(tokenize(`${plan.title} ${plan.text ?? ''}`), tokenize(`${item.title} ${item.text ?? ''}`));
  const c = jaccard(new Set(plan.componentIds ?? []), new Set(item.componentIds ?? []));
  const ty = plan.type && item.type && plan.type === item.type ? 1 : 0;
  return round(t * 0.6 + c * 0.3 + ty * 0.1);
}

/** Weighted quantile (q in 0..1) of [{value, weight}]. */
export function weightedQuantile(pairs, q) {
  const s = [...pairs].sort((a, b) => a.value - b.value);
  const total = s.reduce((n, p) => n + p.weight, 0);
  if (!s.length || total <= 0) return null;
  let cum = 0;
  for (const p of s) {
    cum += p.weight;
    if (cum / total >= q - 1e-9) return p.value;
  }
  return s[s.length - 1].value;
}

const resolved = (h) => h.outcome === 'cancelled' || (h.actualDays != null && h.actualDays > 0 && h.plannedDays > 0);

/**
 * @param {HistoryItem[]} history
 * @param {{id?:string,title:string,text?:string,componentIds?:string[],type?:string,plannedDays:number}} plan
 * @param {{k?:number, minSimilarity?:number, correction?:number}} [opts]
 *   correction: multiplier learned from calibration (see calibration.biasFactor).
 */
export function forecast(history, plan, opts = {}) {
  const { k = 8, minSimilarity = 0.12, correction = 1 } = opts;
  if (!(plan.plannedDays > 0)) throw new Error('plan.plannedDays must be > 0');

  const similar = history
    .filter((h) => h.id !== plan.id && resolved(h))
    .map((h) => ({ item: h, sim: similarity(plan, h) }))
    .filter((s) => s.sim >= minSimilarity)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, k);

  const cancelled = similar.filter((s) => s.item.outcome === 'cancelled');
  const shipped = similar.filter((s) => s.item.outcome !== 'cancelled');
  const n = similar.length;
  const base = {
    plannedDays: plan.plannedDays,
    sampleSize: n,
    similar: similar.map((s) => ({
      id: s.item.id,
      title: s.item.title,
      similarity: s.sim,
      outcome: s.item.outcome === 'cancelled' ? 'cancelled' : 'shipped',
      ratio: s.item.outcome === 'cancelled' ? null : round(s.item.actualDays / s.item.plannedDays),
      missReasons: s.item.missReasons ?? [],
    })),
  };

  if (shipped.length < 3) {
    return {
      ...base,
      confidence: 'insufficient',
      ratio: null,
      forecastDays: null,
      onTimeProbability: null,
      cancelRate: n ? round(cancelled.length / n) : null,
      topMissReasons: topReasons(similar),
      note: `Only ${shipped.length} comparable finished item(s); need at least 3 before giving a number. Showing precedents only.`,
    };
  }

  const pairs = shipped.map((s) => ({ value: s.item.actualDays / s.item.plannedDays, weight: s.sim }));
  const q = (p) => weightedQuantile(pairs, p) * correction;
  const ratio = { p25: round(q(0.25)), p50: round(q(0.5)), p80: round(q(0.8)) };
  const wTotal = pairs.reduce((a, p) => a + p.weight, 0);
  const onTime = pairs.filter((p) => p.value <= 1.05).reduce((a, p) => a + p.weight, 0) / wTotal;
  const cancelRate = cancelled.length / n;
  const spread = ratio.p80 / Math.max(ratio.p25, 0.01);

  return {
    ...base,
    confidence: n >= 7 && spread < 2.5 ? 'high' : n >= 4 ? 'medium' : 'low',
    ratio,
    forecastDays: {
      p50: Math.ceil(plan.plannedDays * ratio.p50),
      p80: Math.ceil(plan.plannedDays * ratio.p80),
    },
    onTimeProbability: round(onTime * (1 - cancelRate)),
    cancelRate: round(cancelRate),
    topMissReasons: topReasons(similar),
    correctionApplied: correction !== 1 ? round(correction) : null,
    samples: pairs.map((p) => ({ ratio: p.value * correction, weight: p.weight })),
  };
}

function topReasons(similar) {
  const counts = new Map();
  for (const s of similar) for (const r of new Set(s.item.missReasons ?? [])) counts.set(r, (counts.get(r) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([reason, count]) => ({ reason, count, of: similar.length }));
}

const round = (n) => Math.round(n * 100) / 100;
