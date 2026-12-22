// Leave-one-out backtest: forecast every finished item using ONLY the other items, then score
// it against what really happened. Gives an honest track record immediately, from real history.
// Caveat (stated in the UI): "other items" may include work that finished after the one being
// tested, so this is a check of the method, not a promise about future accuracy.
import { forecast } from './forecast.js';
import { recordForecast, scoreForecast, calibrationReport } from './calibration.js';

/**
 * @param {object[]} history HistoryItem[]
 * @param {{maxItems?:number}} [opts] cap on items tested (newest in array order), keeps it fast
 */
export function backtest(history, { maxItems = 150 } = {}) {
  const finished = history.filter((h) => h.outcome !== 'cancelled' && h.actualDays > 0 && h.plannedDays > 0).slice(-maxItems);
  const records = [];
  let noForecast = 0;
  for (const item of finished) {
    const others = history.filter((h) => h.id !== item.id);
    const f = forecast(others, item);
    const rec = recordForecast(item.id, f, 'backtest');
    if (!rec) { noForecast += 1; continue; }
    records.push(scoreForecast(rec, item.actualDays));
  }
  return {
    tested: records.length,
    noForecast, // finished items with too little comparable history to forecast
    ...calibrationReport(records),
  };
}
