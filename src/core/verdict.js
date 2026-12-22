// Turns tripwire hits + blast radius into a ship/hold verdict a human can act on.
import { blastRadiusOf } from './graph.js';
import { checkChange } from './tripwire.js';

/**
 * @returns {{verdict:'clear'|'review'|'hold', score:number, blast:object[], hits:object[], reviewers:string[], reasons:string[]}}
 */
export function assessChange(tripwires, graph, change) {
  const blast = blastRadiusOf(graph, change.componentIds ?? []);
  const hits = checkChange(tripwires, graph, change);
  const top = hits[0]?.score ?? 0;
  const blastFactor = Math.min(0.3, blast.length * 0.04);
  const score = Math.round(Math.min(1, top * 0.8 + blastFactor) * 100) / 100;

  let verdict = 'clear';
  if (hits.some((h) => h.tripwire.severity === 'P1' && h.score >= 0.6) || score >= 0.75) verdict = 'hold';
  else if (hits.length || blast.length >= 4) verdict = 'review';

  const reviewers = [
    ...new Set([
      ...hits.map((h) => h.tripwire.owner),
      ...(change.componentIds ?? []).map((id) => graph.nodes.get(id)?.owner),
    ].filter(Boolean)),
  ];

  const reasons = hits.slice(0, 3).map((h) => {
    const where =
      h.via === 'direct' ? 'this change touches the same component'
        : h.via === 'dependency' ? 'it changes something that component depends on'
        : 'that component sits inside this change\'s blast radius';
    return `${h.tripwire.incidentId} (${h.tripwire.severity}): ${h.tripwire.rootCause} — ${where}.`;
  });
  if (!hits.length && blast.length) reasons.push(`No past incidents match, but ${blast.length} downstream component(s) depend on this change.`);
  if (!hits.length && !blast.length) reasons.push('No tripwires or downstream dependents found.');

  return { verdict, score, blast, hits, reviewers, reasons };
}
