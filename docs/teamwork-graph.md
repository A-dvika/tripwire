# Teamwork Graph integration

## What Tripwire puts into the graph

Each stored forecast (`planId` = Jira epic key) becomes one `atlassian:document` object:

- id `hindsight:<epicKey>:<madeAt>`, so one object per forecast, updated in place.
- Text: planned days, p50/p80, chance of finishing on plan, confidence.
- Once the epic is graded, the same object is re-sent with the outcome: actual days, on plan or overran, inside or outside the p80, and percent over or under the p50.
- `associations: [{ associationType: "issueIdOrKeys", values: [epicKey] }]` links it to the Jira epic.
- Labels: `hindsight`, `forecast`, `pending` / `graded` / `cancelled`, `within-p80` / `outside-p80`.
- Permissions: `ATLASSIAN_WORKSPACE` (anyone on the site, matching Jira's own visibility of the epic).

Why: other Atlassian experiences (search, Rovo agents) can then answer "how did the forecast for ABC-1 compare to what happened?" from the graph, not only from our app.

`updateSequenceNumber` is `Date.now()` at ingest plus an index, so it grows across runs and a graded version supersedes the pending one.

## What we do not do

We do not read from the Teamwork Graph. The Teamwork Graph API is in Forge Preview. Calling it needs `api.asUser().requestTeamworkGraph(...)` plus saved/curated query keys (raw Cypher is closed to new apps) and per-object `read:graph:*` scopes. We could not verify or test that without a site, so we did not ship it. A possible later use is "who worked on similar epics".

## Verified against the docs (Dec 2026)

- Module `graph:connector`: https://developer.atlassian.com/platform/forge/manifest-reference/modules/teamwork-graph-connector/
- `graph.setObjects`, max 100 objects per call: https://developer.atlassian.com/platform/teamwork-graph/connector-reference/object-operations/set-objects/
- Document schema: https://developer.atlassian.com/platform/teamwork-graph/connector-reference/object-types-connectors/document/
- Jira link via `issueIdOrKeys`: https://developer.atlassian.com/platform/teamwork-graph/create-relationships/
- Tutorial (connectionId comes from `onConnectionChange`): https://developer.atlassian.com/platform/forge/build-a-teamwork-graph-connector/

## Unverified, be honest about it

- Connector docs state no release phase. The manifest page and one search snippet disagreed (EAP vs GA); a blog says GA. Not confirmed.
- It has never been run against a real site. Object shape follows the docs; Atlassian may reject fields at runtime (the `results.rejected` array in the response would say so).
- The connector must be connected by a site admin (Admin > Connected apps > Connections) to produce a `connectionId`.
- Per Atlassian, apps with graph modules install on Jira.
