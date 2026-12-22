// Dependency graph + blast radius. Pure functions, no Forge imports, so they are
// unit-testable and reusable from resolvers, MCP actions and the UI.

/**
 * @typedef {{id:string,name?:string,owner?:string|null,dependsOn?:string[]}} Component
 */

/** Build a graph from components. `dependsOn` = components this one calls/uses. */
export function buildGraph(components) {
  const nodes = new Map();
  for (const c of components) {
    nodes.set(c.id, { id: c.id, name: c.name ?? c.id, owner: c.owner ?? null });
  }
  const dependsOn = new Map(); // id -> Set(ids it depends on)
  const dependents = new Map(); // id -> Set(ids that depend on it)
  for (const id of nodes.keys()) {
    dependsOn.set(id, new Set());
    dependents.set(id, new Set());
  }
  for (const c of components) {
    for (const dep of c.dependsOn ?? []) {
      if (!nodes.has(dep) || dep === c.id) continue; // ignore dangling / self edges
      dependsOn.get(c.id).add(dep);
      dependents.get(dep).add(c.id);
    }
  }
  return { nodes, dependsOn, dependents };
}

/**
 * Everything that breaks if `id` changes: transitive dependents, with BFS depth.
 * Cycle-safe. Returns [{id, depth}] ordered nearest-first, excluding `id` itself.
 */
export function blastRadius(graph, id) {
  if (!graph.nodes.has(id)) return [];
  const seen = new Set([id]);
  const out = [];
  let frontier = [id];
  let depth = 0;
  while (frontier.length) {
    depth += 1;
    const next = [];
    for (const cur of frontier) {
      for (const d of graph.dependents.get(cur) ?? []) {
        if (seen.has(d)) continue;
        seen.add(d);
        out.push({ id: d, depth });
        next.push(d);
      }
    }
    frontier = next;
  }
  return out;
}

/** Union blast radius for several changed components. Keeps the shortest depth. */
export function blastRadiusOf(graph, ids) {
  const best = new Map();
  for (const id of ids) {
    for (const { id: d, depth } of blastRadius(graph, id)) {
      if (ids.includes(d)) continue;
      if (!best.has(d) || best.get(d) > depth) best.set(d, depth);
    }
  }
  return [...best].map(([id, depth]) => ({ id, depth })).sort((a, b) => a.depth - b.depth);
}

/** Components `id` transitively depends on (upstream), nearest-first. */
export function upstream(graph, id) {
  if (!graph.nodes.has(id)) return [];
  const seen = new Set([id]);
  const out = [];
  let frontier = [id];
  let depth = 0;
  while (frontier.length) {
    depth += 1;
    const next = [];
    for (const cur of frontier) {
      for (const d of graph.dependsOn.get(cur) ?? []) {
        if (seen.has(d)) continue;
        seen.add(d);
        out.push({ id: d, depth });
        next.push(d);
      }
    }
    frontier = next;
  }
  return out;
}
