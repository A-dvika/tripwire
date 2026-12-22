# Tripwire

**Your team's memory for plans.** Tripwire is an Atlassian Forge app for Jira. It remembers every date an epic was planned for and turns that history into dates your team can keep.

Built for Codegeist 2026 (Apps for Software Teams).

## Why

Plans change, and that is normal. But when a date moves, Jira overwrites the due date, so the epic closes "on time" and the lesson is lost. The next plan starts from the same hopeful guess. Tripwire keeps that history and uses it to plan the next piece of work.

## What it does

- **Plan health.** Rebuilds every epic's plan history from Jira's changelog (for example Dec 30 → Jan 15 → Feb 10). It shows on time on paper next to on time against the first plan, and the extra time the first plans didn't allow for. For each open epic in the project it gives the chance of hitting its first date and a suggested date the team can likely keep (80%).
- **Check a date.** Before you share "20 days", Tripwire compares it with the team's most similar past work. It gives the chance of landing in time, a coin-flip (50%) date, a date you can keep (80%), and the odds for every possible date. It also lists what usually got in the way, and the past epics behind every number.
- **Track record.** Forecasts tied to an epic are graded when the epic finishes. A leave-one-out back-test checks the method on past work. Tripwire shows its own accuracy, including when it's wrong.
- **Rovo agent and MCP.** The "Tripwire" Rovo agent and a `rovo:mcp` server expose the same 4 actions, so any agent gets the same numbers.
- **Your data.** It reads Jira automatically (as the user). You can also import history as CSV, or load a fictional sample (clearly labelled) to try it out.

## How it works

- **The numbers are deterministic.** They are reference-class forecasts computed in `src/core/forecast.js`; no LLM produces a number.
  - Past epics are weighted by similarity (title tokens, components, type).
  - Weighted quantiles of actual vs. planned duration give the 50% and 80% dates.
  - Open-epic odds are conditional on the time already elapsed.
- **Calibration.** `src/core/calibration.js` reports p80 coverage, median bias and Brier score. After 8 graded forecasts it applies a bounded self-correction.
- **Plan history.** `src/adapters/jira.js` rebuilds due-date trails from `/rest/api/3/search/jql?expand=changelog`.
- **Honesty rules.**
  - No number is given with fewer than 3 comparable items. Open epics fall back to all past work, and the screen says so.
  - Skipped epics are counted with reasons.
  - Simulated or sample data is labelled on every screen and in every agent answer.

| Forge module | Purpose |
|---|---|
| `jira:projectPage` (UI Kit) | Tabs: Plan health, Check a date, Track record, Your data (`src/frontend/index.jsx`) |
| `rovo:agent` | Tripwire agent: supportive, never blaming, quotes only action output |
| `action` x4 | `forecast-plan`, `find-similar-work`, `forecast-accuracy`, `promises-at-risk` |
| `rovo:mcp` | The same 4 tools over MCP |
| Forge KVS | Forecast records, imported history |

Scopes: `read:jira-work`, `storage:app`. Runtime: Node.js 22.

## Develop

```bash
npm install
npm test                       # 51 unit tests
forge deploy -e development
forge install                  # pick your Jira site
```

`scripts/seed-demo.ps1` creates a demo project (PAY) with 5 epics whose due dates move. It asks for an Atlassian API token at run time and never stores it.

## Layout

- `src/core/`: pure logic (forecast, calibration, insights, back-test)
- `src/adapters/`: Jira, CSV, sample and synthetic data
- `src/forge/`: Jira and KVS I/O
- `src/actions.js`: the action layer shared by the UI, Rovo and MCP
- `test/`: Node test runner suites
- `video/`: demo video assets
