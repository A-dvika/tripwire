// The forecaster grades itself. Every forecast is stored; when the work resolves we
// score it and publish the app's own track record. Honest about being wrong.

/** Snapshot a forecast so it can be scored later. Returns null if there was no numeric forecast. */
export function recordForecast(planId, f, madeAt = new Date().toISOString()) {
  if (!f.forecastDays) return null;
  return {
    planId,
    madeAt,
    plannedDays: f.plannedDays,
    p50Days: f.forecastDays.p50,
    p80Days: f.forecastDays.p80,
    onTimeProbability: f.onTimeProbability,
    confidence: f.confidence,
    scored: false,
  };
}

/** Score one record against the real outcome. actualDays = null means it was cancelled. */
export function scoreForecast(rec, actualDays) {
  if (actualDays == null) return { ...rec, scored: true, cancelled: true };
  const onTime = actualDays <= rec.plannedDays * 1.05;
  return {
    ...rec,
    scored: true,
    cancelled: false,
    actualDays,
    withinP80: actualDays <= rec.p80Days,
    beatP50: actualDays <= rec.p50Days,
    logError: Math.log(actualDays / rec.p50Days), // >0 = we were too optimistic
    onTime,
    brier: rec.onTimeProbability == null ? null : (rec.onTimeProbability - (onTime ? 1 : 0)) ** 2,
  };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Track record over scored (non-cancelled) records.
 * p80Coverage should be ~0.80 if the forecaster is calibrated.
 */
export function calibrationReport(records) {
  const s = records.filter((r) => r.scored && !r.cancelled);
  const n = s.length;
  if (n < 5) {
    return { n, status: 'too-few', note: `Need 5 scored forecasts to judge calibration (have ${n}).` };
  }
  const coverage = s.filter((r) => r.withinP80).length / n;
  const bias = median(s.map((r) => r.logError));
  const briers = s.map((r) => r.brier).filter((b) => b != null);
  let status = 'well-calibrated';
  if (coverage < 0.65 || bias > 0.15) status = 'optimistic'; // actuals exceed forecasts
  else if (coverage > 0.95 && bias < -0.15) status = 'pessimistic';
  return {
    n,
    status,
    p80Coverage: round(coverage),
    medianBiasPct: round((Math.exp(bias) - 1) * 100), // +20 = actuals ran 20% over our p50
    meanAbsErrorPct: round((Math.exp(s.reduce((a, r) => a + Math.abs(r.logError), 0) / n) - 1) * 100),
    brier: briers.length ? round(briers.reduce((a, b) => a + b, 0) / briers.length) : null,
  };
}

/**
 * Multiplier to feed back into forecast({correction}). Only kicks in with >=8 scored
 * forecasts and a clear bias; clamped so one bad stretch can't wreck the model.
 */
export function biasFactor(records) {
  const s = records.filter((r) => r.scored && !r.cancelled);
  if (s.length < 8) return 1;
  const bias = median(s.map((r) => r.logError));
  if (Math.abs(bias) < 0.1) return 1;
  return Math.min(1.6, Math.max(0.7, Math.exp(bias)));
}

const round = (n) => Math.round(n * 100) / 100;
