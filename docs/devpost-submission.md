# Devpost submission: Tripwire

Paste each section into the matching Devpost field. Replace every `TODO` before submitting.

---

## Project name
Tripwire

## Elevator pitch (tagline, 200 chars max)
Plans change. Jira forgets why. Tripwire is your team's memory for plans: it keeps every date an epic was planned for and suggests dates your team can keep.

## Category
Apps for Software Teams

## Bonus prizes
- **Best Rovo Agent / Agents:** the `rovo:agent` "Tripwire", backed by 4 reusable `action` modules.
- **Best app using MCP:** the `rovo:mcp` module exposes the same 4 actions as MCP tools.

*(Don't select Teamwork Graph or Marketplace: neither is live.)*

## Links
- Install link: TODO (developer console → your app → Distribution, after `forge deploy -e production`)
- Demo video (YouTube, public): TODO
- Code: https://github.com/A-dvika/tripwire

## Built with
forge, jira-cloud, rovo, mcp, ui-kit, react, node.js, javascript, forge-kvs, jira-rest-api

---

## Inspiration

Every team has had this meeting. Someone asks, "Can we ship it in 20 days?" Everyone is hopeful, so the answer is "Sure, we'll make it work." Nobody is lying.

Then real work happens. Another team becomes a dependency, the scope grows and the vendor sandbox breaks. The due date moves, then moves again, and that's normal. But Jira overwrites the due date each time. When the epic closes, it looks on time, and the first date and the reasons it changed are gone.

So the next plan starts from the same hopeful guess, and the team pays for it with weekend crunches and dates nobody trusts. Teams aren't slow; their plans are flying blind. We wanted to give every team a memory for its plans.

## What it does

Tripwire is a Jira app that remembers every plan your team made and turns that history into dates you can keep. It is supportive, not a scorecard: it never blames a person, and every insight comes with a next step.

**Plan health.** Tripwire rebuilds each epic's plan history from Jira's changelog.
- An example callout: *"PAY-1 'Migrate payments gateway' was first planned for Dec 30. It's now due Feb 10. Plan history: Dec 30 → Jan 15 → Feb 10 (changed 2×)."*
- For every open epic it gives the chance of hitting the first date and a **date the team can likely keep (80%)**, so you can reset expectations early, while it's easy.
- On finished work it shows how well first plans hold. On the sample history, 88% look on time on paper, against 28% against the first plan, and the extra time the first plans didn't allow for adds up to 189 days.

**Check a date.** Before you share "20 days", Tripwire compares it with your team's most similar past work.
- You get the chance of landing in time, a coin-flip (50%) date, a date you can keep (80%), and a chart of the odds for every possible date.
- It lists what usually got in the way of similar work (for example an auth-team dependency), so you can plan for it on day one.
- It shows the past epics behind every number.

**Track record.** Tripwire grades itself.
- Forecasts tied to an epic are scored when the epic finishes.
- A leave-one-out back-test checks the method on past work.
- Calibration reports p80 coverage, bias and Brier score, including when Tripwire is wrong.

**Rovo agent and MCP.** You can ask the Tripwire agent "Which open epics in PAY need a new date?" or "Is 20 days realistic for the payments gateway migration?" It answers with the same numbers as the page, shows each plan's history, and always suggests a constructive next step. Any MCP client can call the same 4 tools.

**Your data.** Tripwire reads Jira as the signed-in user, so nobody sees an epic through Tripwire that they can't see in Jira. You can also import history from other tools as CSV, or load a clearly labelled fictional sample to try it out.

## How we built it

- **Forge**, on the Node.js 22 runtime.
  - Modules: `jira:projectPage` (UI Kit, `@forge/react`), `rovo:agent`, 4 `action` modules (`forecast-plan`, `find-similar-work`, `forecast-accuracy`, `promises-at-risk`) and `rovo:mcp`.
  - Storage is Forge KVS. Scopes are only `read:jira-work` and `storage:app`.
- **One action layer, three surfaces.** The project page, the Rovo agent and MCP all call the same `src/actions.js`, so a number can't differ between them.
- **The Jira REST API** (`/rest/api/3/search/jql` with `expand=changelog`), called as the user. Plan history is rebuilt from the `duedate` changes in the changelog. The first date set counts as the original plan, and clearing a date later doesn't erase it.
- **Deterministic forecasting.** The numbers never come from an LLM.
  - We use reference-class forecasting: the team's past epics are weighted by similarity (title tokens, components, type), and weighted quantiles of actual vs. planned duration give the 50% and 80% dates.
  - The odds for open epics are conditional: similar work that would already have finished by now is ruled out.
  - When there are fewer than 3 similar items, Tripwire falls back to all past work and says so on screen.
- **Self-correction.** After 8 graded forecasts, a bounded bias correction (0.7× to 1.6×) is applied and flagged.
- **Honest by design.**
  - It reports skipped epics with reasons.
  - Simulated and sample data are labelled on every screen and in every agent answer.
  - It never grades a forecast against work that had already finished when the forecast was made.
- **Supportive agent prompt.** The Rovo agent is told plans change and that is normal, never to blame, to quote only action output, and always to suggest a next step.
- **51 unit tests** (Node test runner) cover changelog parsing, the forecaster, calibration, the back-test, CSV import, insights and the action layer.

## Challenges we ran into

- **Recovering the first plan.** Due dates get set, moved, cleared and set again. We dedupe the trail, treat the first date set as the plan, and keep the plan history even when the date is cleared.
- **Making the tone helpful, not punishing.** Our first version said "broken promises", which felt like blame. We rewrote every screen and the agent prompt around one idea: plans change, so keep the lesson. Each insight now ends in a constructive suggestion, such as a date the team can keep.
- **Useful from day one.** Live forecasts take weeks to resolve, so we added a leave-one-out back-test and a fallback to all past work, both clearly labelled.
- **Project scoping.** The page reads the project key from the Forge context, so each project sees only its own plans, while the track record stays site-wide.
- **Forge details.** For example, `route` URL-encodes a plain query string, so we pass a `URLSearchParams` object instead.

## Accomplishments that we're proud of

- A single view that changes how a team sees itself: plans that changed along the way, without blame.
- Every number on screen can be traced back to specific past epics.
- A forecaster that grades itself in public.
- The page, the Rovo agent and MCP give the same answers, because they share one action layer.

## What we learned

The most valuable context in Jira is often the history its data model throws away. A team's own track record, kept honestly, estimates better than any generic rule of thumb, and people accept it more readily when it's framed as memory rather than judgement.

## What's next for Tripwire

- Write the first planned date and the suggested date back to the epic as fields, so other Jira reports and dashboards can use them.
- Gentle Rovo nudges when a due date moves: "This is the 2nd change. Similar epics finished about 3 weeks after their first date. Want to reset expectations now?"
- Publish graded forecasts to the Teamwork Graph, so other agents can plan with a team's real delivery history. The code is written but not active yet.
- Marketplace listing.

---

## App ID
ari:cloud:ecosystem::app/7f828f54-cc0b-40a9-a413-3976f692cb7a

## Explanation of the tech requirement

Tripwire is built entirely on **Atlassian Forge** and runs on Atlassian infrastructure, with no external servers or egress. It uses these Atlassian products and capabilities:

- **Forge (platform).** Hosts the whole app on the Node.js 22 runtime.
  - Modules: `jira:projectPage`, `rovo:agent`, 4 `action` modules, `rovo:mcp` and Forge functions/resolvers.
  - **Forge KVS** stores forecast records and imported history.
  - Scopes are only `read:jira-work` and `storage:app`.
- **Jira (product).** Tripwire adds a **Tripwire** page to every Jira project, built with UI Kit (`@forge/react`). It has 4 tabs: Plan health, Check a date, Track record and Your data.
  - It reads epics through the Jira REST API (`/rest/api/3/search/jql` with `expand=changelog`), called **as the signed-in user** with `@forge/api` `requestJira`, so users see only the epics they're allowed to see.
  - From the changelog it rebuilds each epic's plan history (every due date it ever had). It forecasts dates the team can keep from the team's own finished epics, and grades its forecasts when the epics finish.
  - The page is scoped to the current project through the Forge extension context.
- **Rovo (platform capability).** A `rovo:agent` named **Tripwire** is backed by 4 Forge `action` modules:
  - `forecast-plan`
  - `find-similar-work`
  - `forecast-accuracy`
  - `promises-at-risk`

  In Rovo chat, users ask things like "Which open epics in PAY need a new date?" The agent answers only with numbers returned by the actions, never invented ones, shows each plan's history, and suggests a constructive next step.
- **Rovo MCP (platform capability).** The `rovo:mcp` module exposes the same 4 actions as MCP tools, so any MCP-compatible agent can use Tripwire's forecasts. The page, the Rovo agent and MCP all call one shared action layer, so they always give the same answer.

## Notes for judges / testing instructions

1. Install from the link above on a Jira Cloud site where you are an admin.
2. Open any Jira project, then **Tripwire** (in the project sidebar or under **More**).
3. If your site has little finished history, go to **Your data → Load fictional sample history (28 past epics)**. It is labelled fictional everywhere it appears.
4. **See plan history on your own data.** Create an epic with a due date, change the due date twice, then open **Plan health**. The epic shows its full plan history, the chance of the first date, and a suggested date (80%).
5. **Check a date.** Enter title `Migrate payments gateway`, `20` days, and optionally an epic key to track the forecast.
6. **Rovo.** Open Rovo chat, pick the **Tripwire** agent, and ask "Which open epics in <PROJECT> need a new date?"

Story note: the opening animation in the video is an illustrative story with illustrative numbers. Everything in the product demo is the real app, running on the fictional sample history plus a seeded demo project.
