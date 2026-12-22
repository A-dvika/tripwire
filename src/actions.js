// The app's capabilities as plain functions with injected I/O. The Forge layer (rovo:action
// resolvers, rovo:mcp tools, the Jira panel) is a thin wrapper over these, so everything
// below is testable without Forge.
import { forecast, similarity } from './core/forecast.js';
import { recordForecast, scoreForecast, calibrationReport, biasFactor } from './core/calibration.js';
import { backtest } from './core/backtest.js';
import { promiseCurve, auditPromises, openPromises } from './core/insights.js';

/**
 * @param {object} io
 * @param {() => Promise<{items:object[], skipped?:object[], source?:string}>} io.loadHistory
 * @param {() => Promise<object[]>} io.loadRecords            stored forecast records
 * @param {(records:object[]) => Promise<void>} io.saveRecords
 */
export function createActions(io) {
  const needPlan = (p) => {
    if (!p?.title || !(Number(p.plannedDays) > 0)) throw new Error('Need a title and plannedDays > 0.');
    return { ...p, plannedDays: Number(p.plannedDays) };
  };

  // Optional sink (Teamwork Graph). Never allowed to fail an action.
  const publish = async (recs) => { try { await io.publish?.(recs); } catch { /* best effort */ } };

  return {
    /** Forecast a plan from the org's own history; remember it so it can be graded later. */
    async forecastPlan(plan) {
      const p = needPlan(plan);
      const [hist, records] = await Promise.all([io.loadHistory(), io.loadRecords()]);
      const correction = biasFactor(records);
      const f = forecast(hist.items, p, { correction });
      // Grading a forecast for work that has already finished would be cheating.
      const finished = p.id && !hist.simulated && hist.items.some((h) => h.id === p.id);
      const rec = p.id && !finished ? recordForecast(p.id, f) : null;
      if (rec) {
        // one live record per plan: re-forecasting replaces the unscored one
        await io.saveRecords([...records.filter((r) => !(r.planId === p.id && !r.scored)), rec]);
        await publish([rec]);
      }
      const { samples, ...pub } = f;
      return {
        ...pub,
        curve: promiseCurve(f),
        tracked: Boolean(rec),
        trackingNote: finished ? `${p.id} has already finished, so this forecast is not added to the track record.` : null,
        evidence: {
          simulated: Boolean(hist.simulated),
          sample: Boolean(hist.sample),
          source: hist.source ?? 'jira',
          historyUsed: hist.items.length,
          skipped: hist.skipped?.length ?? 0,
          skippedReasons: summarizeSkips(hist.skipped),
        },
        track: calibrationReport(records),
      };
    },

    /** Closest past work, no statistics. */
    async findSimilarWork({ title, text, componentIds, type, limit = 5 }) {
      if (!title) throw new Error('Need a title.');
      const hist = await io.loadHistory();
      const plan = { title, text, componentIds, type };
      return hist.items
        .map((h) => ({ id: h.id, title: h.title, outcome: h.outcome, plannedDays: h.plannedDays, actualDays: h.actualDays, missReasons: h.missReasons, similarity: similarity(plan, h) }))
        .filter((h) => h.similarity > 0)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit);
    },

    /** Grade a stored forecast against what happened. actualDays null = cancelled. */
    async resolveForecast(planId, actualDays) {
      const records = await io.loadRecords();
      const idx = records.findIndex((r) => r.planId === planId && !r.scored);
      if (idx < 0) return { found: false, track: calibrationReport(records) };
      const next = [...records];
      next[idx] = scoreForecast(records[idx], actualDays);
      await io.saveRecords(next);
      await publish([next[idx]]);
      return { found: true, scored: next[idx], track: calibrationReport(next) };
    },

    /** Past promises audited against their original dates, and open promises ranked by risk. */
    async promises(now = Date.now(), { projectKey } = {}) {
      const hist = await io.loadHistory();
      const allOpen = hist.open ?? [];
      // On a project page, only that project's open epics; the past track record stays site-wide.
      const open = projectKey ? allOpen.filter((e) => String(e.id).startsWith(`${projectKey}-`)) : allOpen;
      return {
        source: hist.source ?? 'jira',
        simulated: Boolean(hist.simulated),
        sample: Boolean(hist.sample),
        audit: auditPromises(hist.items),
        open: openPromises(hist.items, open, now),
        projectKey: projectKey ?? null,
        otherOpen: allOpen.length - open.length,
      };
    },

    /** The forecaster's own track record. Grades any tracked epic that Jira says has since finished. */
    async forecastAccuracy() {
      const [stored, hist] = await Promise.all([io.loadRecords(), io.loadHistory()]);
      let records = stored;
      if (!hist.simulated) {
        const byId = new Map(hist.items.map((h) => [h.id, h]));
        records = stored.map((r) => {
          const h = byId.get(r.planId);
          if (r.scored || !h) return r;
          if (h.outcome === 'cancelled') return scoreForecast(r, null);
          if (h.resolvedAt && Date.parse(h.resolvedAt) > Date.parse(r.madeAt)) return scoreForecast(r, h.actualDays);
          return r;
        });
        const changed = records.filter((r, i) => r !== stored[i]);
        if (changed.length) { await io.saveRecords(records); await publish(changed); }
      }
      return {
        pendingList: records.filter((r) => !r.scored).map((r) => ({ planId: r.planId, plannedDays: r.plannedDays, p50Days: r.p50Days, p80Days: r.p80Days, madeAt: r.madeAt })),
        gradedList: records.filter((r) => r.scored).slice(-15).map((r) => ({ planId: r.planId, plannedDays: r.plannedDays, p80Days: r.p80Days, actualDays: r.actualDays ?? null, cancelled: Boolean(r.cancelled), withinP80: Boolean(r.withinP80) })),
        ...calibrationReport(records),
        pending: records.filter((r) => !r.scored).length,
        correction: biasFactor(records),
        // Live forecasts need time to resolve; the backtest scores the method on past work right now.
        backtest: { ...backtest(hist.items), source: hist.source ?? 'jira' },
      };
    },
  };
}

function summarizeSkips(skipped = []) {
  const counts = new Map();
  for (const s of skipped) counts.set(s.reason, (counts.get(s.reason) ?? 0) + 1);
  return [...counts].map(([reason, count]) => ({ reason, count }));
}
