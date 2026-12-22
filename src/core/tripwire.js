// Tripwires: lessons from past incidents, attached to graph components.
import { blastRadiusOf, upstream } from './graph.js';

const SEVERITY_WEIGHT = { P1: 1.0, P2: 0.6, P3: 0.3 };
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'on', 'for', 'is', 'it', 'this', 'that', 'with', 'from', 'by', 'at', 'as']);

export function tokenize(text) {
  return new Set(
    String(text ?? '')
      .toLowerCase()
      .split(/[^a-z0-9._-]+/)
      .filter((t) => t.length > 2 && !STOP.has(t)),
  );
}

/**
 * @param {object} i
 * @param {string} i.id  e.g. INC-212
 * @param {string[]} i.componentIds components where the failure originated
 * @param {string} i.rootCause
 * @param {'P1'|'P2'|'P3'} [i.severity]
 * @param {string} [i.fix]
 * @param {string|null} [i.owner]
 * @param {string[]} [i.evidence] issue keys / page ids / PR ids
 */
export function createTripwire(i) {
  if (!i.id || !i.componentIds?.length || !i.rootCause) {
    throw new Error('tripwire needs id, componentIds and rootCause');
  }
  return {
    id: `tw-${i.id}`,
    incidentId: i.id,
    componentIds: [...new Set(i.componentIds)],
    rootCause: i.rootCause,
    severity: i.severity ?? 'P2',
    fix: i.fix ?? null,
    owner: i.owner ?? null,
    evidence: i.evidence ?? [],
    keywords: [...tokenize(i.rootCause)],
    recurrences: 0,
    cleared: 0, // clean ships since last incident
    status: 'armed',
  };
}

/**
 * Check a proposed change against armed tripwires.
 * @param {object[]} tripwires
 * @param {object} graph from buildGraph
 * @param {{componentIds:string[], text?:string}} change
 * @returns hits sorted by score desc: {tripwire, via, depth, textScore, score}
 *   via: 'direct' (change touches the scarred component), 'dependency' (change
 *   touches something the scarred component depends on), 'downstream' (scarred
 *   component sits inside the change's blast radius).
 */
export function checkChange(tripwires, graph, change) {
  const changed = new Set(change.componentIds ?? []);
  const radius = new Map(blastRadiusOf(graph, [...changed]).map((r) => [r.id, r.depth]));
  const changeTokens = tokenize(change.text);
  const hits = [];

  for (const tw of tripwires) {
    if (tw.status === 'retired') continue;
    let via = null;
    let depth = 0;

    if (tw.componentIds.some((c) => changed.has(c))) {
      via = 'direct';
    } else {
      // scarred component depends (transitively) on something being changed
      const dependsOnChanged = tw.componentIds
        .flatMap((c) => upstream(graph, c))
        .filter((u) => changed.has(u.id))
        .sort((a, b) => a.depth - b.depth)[0];
      if (dependsOnChanged) {
        via = 'dependency';
        depth = dependsOnChanged.depth;
      } else {
        const inRadius = tw.componentIds.filter((c) => radius.has(c)).map((c) => radius.get(c));
        if (inRadius.length) {
          via = 'downstream';
          depth = Math.min(...inRadius);
        }
      }
    }
    if (!via) continue;

    let overlap = 0;
    for (const k of tw.keywords) if (changeTokens.has(k)) overlap += 1;
    const textScore = tw.keywords.length ? overlap / tw.keywords.length : 0;

    const proximity = via === 'direct' ? 1 : 1 / (1 + depth);
    const sev = SEVERITY_WEIGHT[tw.severity] ?? 0.5;
    const recurrenceBoost = Math.min(0.2, tw.recurrences * 0.05);
    const score = round(Math.min(1, proximity * 0.55 + sev * 0.25 + textScore * 0.2 + recurrenceBoost));
    hits.push({ tripwire: tw, via, depth, textScore: round(textScore), score });
  }
  return hits.sort((a, b) => b.score - a.score);
}

/** Incident repeated on an already-armed tripwire: harden it. */
export function recordRecurrence(tw) {
  return { ...tw, recurrences: tw.recurrences + 1, cleared: 0, status: 'armed' };
}

/** Change shipped cleanly past a tripwire. Retire after `threshold` clean ships. */
export function recordCleanShip(tw, threshold = 3) {
  const cleared = tw.cleared + 1;
  return { ...tw, cleared, status: cleared >= threshold && tw.recurrences === 0 ? 'retired' : tw.status };
}

/** Find an existing tripwire this new incident repeats (same component + similar cause). */
export function findPrecedent(tripwires, { componentIds, rootCause }, minText = 0.25) {
  const tokens = tokenize(rootCause);
  let best = null;
  for (const tw of tripwires) {
    if (!tw.componentIds.some((c) => componentIds.includes(c))) continue;
    let overlap = 0;
    for (const k of tw.keywords) if (tokens.has(k)) overlap += 1;
    const s = tw.keywords.length ? overlap / tw.keywords.length : 0;
    if (s >= minText && (!best || s > best.score)) best = { tripwire: tw, score: round(s) };
  }
  return best;
}

const round = (n) => Math.round(n * 100) / 100;
