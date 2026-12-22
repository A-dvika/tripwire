// What the numbers mean for a human: the odds of a promise, the audit of past promises,
// and which open promises are in danger. Pure and deterministic.
import { forecast } from './forecast.js';

const DAY = 86_400_000;
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : null);

/** Weighted share of samples with ratio <= limit. */
function shareWithin(samples, limit) {
  const total = samples.reduce((n, s) => n + s.weight, 0);
  if (!total) return null;
  return samples.filter((s) => s.ratio <= limit + 1e-9).reduce((n, s) => n + s.weight, 0) / total;
}

/**
 * "If I promise N days, what are the odds?" Returns points for a chart.
 * @param {object} f result of forecast()
 */
export function promiseCurve(f) {
  if (!f.samples?.length || !f.forecastDays) return [];
  const p = f.plannedDays;
  const top = Math.max(f.forecastDays.p80 * 1.25, p * 1.5);
  const marks = new Set([p, f.forecastDays.p50, f.forecastDays.p80]);
  for (let i = 1; i <= 7; i++) marks.add(Math.round(p * 0.5 + ((top - p * 0.5) * i) / 7));
  return [...marks]
    .filter((d) => d > 0)
    .sort((a, b) => a - b)
    .map((d) => ({ days: d, chance: Math.round(shareWithin(f.samples, d / p) * 100) }));
}

/**
 * Audit of finished promises: kept according to today's due date vs kept according to the
 * date originally promised.
 */
export function auditPromises(items) {
  const done = items.filter((i) => i.outcome === 'shipped' && i.actualDays > 0 && i.plannedDays > 0);
  const onPaper = done.filter((i) => i.actualDays <= (i.finalPlannedDays ?? i.plannedDays)).length;
  const inFact = done.filter((i) => i.actualDays <= i.plannedDays).length;
  const moved = done.filter((i) => i.moves > 0);
  const hidden = done.filter((i) => i.actualDays <= (i.finalPlannedDays ?? i.plannedDays) && i.actualDays > i.plannedDays);
  return {
    finished: done.length,
    keptOnPaperPct: pct(onPaper, done.length),
    keptInFactPct: pct(inFact, done.length),
    moved: moved.length,
    // Lateness that Jira reports as "on time" because the due date was moved to meet it.
    hiddenLateDays: hidden.reduce((n, i) => n + (i.actualDays - i.plannedDays), 0),
    hiddenCount: hidden.length,
    rewritten: done
      .filter((i) => i.actualDays <= (i.finalPlannedDays ?? i.plannedDays) && i.actualDays > i.plannedDays)
      .sort((a, b) => b.actualDays - b.plannedDays - (a.actualDays - a.plannedDays))
      .slice(0, 5)
      .map((i) => ({ id: i.id, title: i.title, moves: i.moves ?? 0, promisedDays: i.plannedDays, actualDays: i.actualDays })),
  };
}

/**
 * Odds that each open promise still lands by its ORIGINAL date, given how long it has
 * already been running (similar work that would already have finished is ruled out).
 */
export function openPromises(history, open, now = Date.now(), limit = 25) {
  return open
    .map((e) => {
      let f = forecast(history, e);
      let basis = 'similar work';
      if (!f.forecastDays) {
        // Too little similar work: fall back to the team's whole record for this kind of work, and say so.
        f = forecast(history, e, { minSimilarity: 0.1, k: 50 });
        basis = 'all past work';
      }
      const elapsed = Math.max(0, Math.round((now - Date.parse(e.start)) / DAY));
      // A date this work is 80% likely to make, based on the same evidence: something useful to tell people now.
      const safeMs = f.forecastDays ? Date.parse(e.start) + f.forecastDays.p80 * DAY : NaN;
      const safeDue = Number.isFinite(safeMs) && safeMs > now ? new Date(safeMs).toISOString().slice(0, 10) : null;
      const base = { id: e.id, title: e.title, moves: e.moves ?? 0, trail: e.trail ?? [], originalDue: e.originalDue, due: e.due, sampleSize: f.sampleSize, basis, safeDue };
      if (elapsed > e.plannedDays) return { ...base, state: 'broken', chance: 0, daysLate: elapsed - e.plannedDays };
      if (!f.forecastDays) return { ...base, state: 'unknown', chance: null };
      const alive = f.samples.filter((s) => s.ratio > elapsed / e.plannedDays);
      // Running longer than every comparable item that finished: no evidence left to condition on.
      if (!alive.length) return { ...base, state: 'unknown', chance: null };
      const chance = Math.round(shareWithin(alive, 1) * 100);
      return { ...base, state: chance < 40 ? 'at risk' : chance < 70 ? 'watch' : 'on track', chance };
    })
    .sort((a, b) => (a.chance ?? 101) - (b.chance ?? 101))
    .slice(0, limit);
}
