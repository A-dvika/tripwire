// Seeded synthetic history for demos and tests. Deterministic (same seed -> same data)
// and ALWAYS tagged source:'synthetic' so it can never be passed off as real data.

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Each theme has a typical slip multiplier and the reasons that cause it.
const THEMES = [
  { component: 'payments', verbs: ['Migrate', 'Upgrade', 'Rework'], nouns: ['payments gateway', 'settlement pipeline', 'billing provider'], slip: 1.9, reasons: ['auth-team dependency', 'scope creep', 'vendor sandbox delays'] },
  { component: 'mobile', verbs: ['Redesign', 'Ship', 'Rebuild'], nouns: ['mobile onboarding flow', 'push notification service', 'offline sync'], slip: 1.35, reasons: ['app store review', 'design churn'] },
  { component: 'platform', verbs: ['Consolidate', 'Migrate', 'Harden'], nouns: ['kubernetes clusters', 'CI pipeline', 'observability stack'], slip: 1.6, reasons: ['underestimated migration', 'on-call interruptions'] },
  { component: 'web', verbs: ['Launch', 'Refresh', 'Localize'], nouns: ['marketing site', 'checkout page', 'help center'], slip: 1.05, reasons: ['content delays'] },
  { component: 'data', verbs: ['Build', 'Backfill', 'Migrate'], nouns: ['analytics warehouse', 'event pipeline', 'reporting dashboards'], slip: 1.7, reasons: ['data quality surprises', 'schema ownership unclear'] },
];

/**
 * @param {{seed?:number, count?:number, now?:string}} [o]
 * @returns {{source:'synthetic', items:object[]}}
 */
export function generateHistory({ seed = 42, count = 40 } = {}) {
  const r = rng(seed);
  const items = [];
  for (let i = 0; i < count; i++) {
    const th = THEMES[Math.floor(r() * THEMES.length)];
    const title = `${th.verbs[Math.floor(r() * th.verbs.length)]} ${th.nouns[Math.floor(r() * th.nouns.length)]}`;
    const plannedDays = 8 + Math.floor(r() * 35);
    const roll = r();
    const base = { id: `SYN-${100 + i}`, title, text: '', componentIds: [th.component], type: 'epic', plannedDays, owner: null, source: 'synthetic' };
    if (roll < 0.12) {
      items.push({ ...base, actualDays: null, outcome: 'cancelled', missReasons: [th.reasons[Math.floor(r() * th.reasons.length)]] });
      continue;
    }
    // lognormal-ish noise around the theme's typical slip
    const noise = Math.exp((r() + r() + r() - 1.5) * 0.5);
    const ratio = Math.max(0.7, th.slip * noise);
    const actualDays = Math.max(1, Math.round(plannedDays * ratio));
    const slipped = ratio > 1.15;
    const missReasons = slipped ? [th.reasons[Math.floor(r() * th.reasons.length)]] : [];
    if (slipped && ratio > 1.8 && th.reasons.length > 1) missReasons.push(th.reasons[Math.floor(r() * th.reasons.length)]);
    // Teams tend to move the date as work slips; about two thirds of slipped items get re-dated.
    const moved = slipped && i % 3 !== 0;
    const finalPlannedDays = moved ? actualDays + (i % 4) : plannedDays;
    items.push({ ...base, actualDays, finalPlannedDays, moves: moved ? 1 + (i % 3) : 0, outcome: 'shipped', missReasons: [...new Set(missReasons)] });
  }
  return { source: 'synthetic', items };
}
