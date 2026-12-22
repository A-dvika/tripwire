# Demo video script (target 4:30, hard limit 4:45; Devpost limit is under 5:00)

Sample inputs below were checked by running `generateHistory({seed:42,count:60})` through `forecast()`.

| Name | Title | Planned days | Components | Result |
|---|---|---|---|---|
| A (main) | Migrate payments gateway to provider v2 | 20 | payments | p50 27d, p80 40d, on-time 0%, confidence high, 8 similar. Reasons: auth-team dependency 4/8, scope creep 4/8, vendor sandbox delays 2/8. Top precedents SYN-103 (1.29x), SYN-126 (2.83x), SYN-112 (1.34x). |
| B (second) | Redesign mobile onboarding flow | 15 | mobile | p50 23d, p80 28d. Reasons: app store review 5/8, design churn 4/8. Three exact-title precedents at 1.48x, 1.11x, 1.6x. |
| C (refusal) | Quantum teleporter | 10 | (empty) | No number: "Only 0 comparable finished item(s); need at least 3". |

Use A for the main demo, C for the "it refuses" beat, B only if you need a second example. A is chosen because the slip is large (about 35% at p50, 100% at p80) and the "why" list has three entries with real counts.

## Pre-recording checklist
- [ ] Production deploy done and installed on a clean demo site: `forge deploy -e production`, `forge install -e production`. Note the site name.
- [ ] Site state: fewer than 8 usable epics, so the seeded synthetic history (seed 42, 60 items) loads and the data-source line reads "synthetic demo data". Do not add real epics, or the numbers above change.
- [ ] Run A in the UI before recording to confirm 27 / 40 / 0% and the three reasons match. If they do not, the site has extra epics or the code changed; re-verify.
- [ ] Track record state decided. The reveal needs at least 5 scored forecasts to show p80 coverage and bias (fewer shows "too-few"). [TODO: the UI currently has no button to score a forecast, so the demo track record needs a path to be populated (a resolve control, or seeded records). Decide and say plainly in the video whether it is seeded. If nothing is available, record the "too-few" state and say so.]
- [ ] Rovo agent "Tripwire" visible in Rovo chat; test both questions once beforehand.
- [ ] Browser: 1920x1080, zoom 110-125%, notifications off, one clean window, dark-mode off.
- [ ] Prepare the bonus-prize checklist slide (see segment 7), with only the prizes that are true at recording time.
- [ ] Do a full dry run with a timer. Cut anything that pushes past 4:45.

## Script

### 1. Hook (0:00 to 0:30) - screen: title card, then a Jira epic list
Say: "Every team has the same story. We plan twenty days, it takes thirty-five. The reason is rarely a surprise: it's the same dependency, the same scope creep, the same vendor delay as last time. Your Jira history already knows how long this will really take. Nobody asks it. Tripwire does, and then it checks its own answer."

### 2. Forecast on the Jira project page (0:30 to 1:45) - screen: Jira project, Tripwire page
Steps:
1. Open the project, click **Tripwire** in the sidebar.
2. Type title `Migrate payments gateway to provider v2`, planned days `20`, components `payments`. Click **Forecast**.
3. Point at the headline: "Realistic: ~27 days (80% sure within 40)".
4. Point at the subtext: planned 20 days, on-time probability 0%, confidence high.
5. Scroll to "Why similar work slipped": auth-team dependency 4 of 8, scope creep 4 of 8, vendor sandbox delays 2 of 8.
6. Scroll to "Closest precedents": point at SYN-126 at 2.83x plan.
7. Point at the bottom line: "Based on 8 similar items out of 60, source: synthetic demo data".

Say: "I plan twenty days. Tripwire looks at the eight most similar finished epics and says: realistically twenty-seven, and eighty percent sure within forty. Zero percent on time, because none of those eight finished within five percent of plan. It tells me why: an auth-team dependency and scope creep, each in four of eight. And these are the actual precedents, by key. No language model produced these numbers; it's weighted quantiles over past ratios, so the same input gives the same answer. This demo site has almost no real history, so Tripwire padded it with seeded synthetic data and says so right here in the data-source line. On a real site, this line says Jira."

### 3. It refuses to guess (1:45 to 2:10) - screen: same page
Steps: replace title with `Quantum teleporter`, planned days `10`, clear components. Click **Forecast**.
Say: "Ask it something it has no history for, and it won't make up a number. Fewer than three comparable finished items: it says so and shows precedents only."

### 4. Rovo agent (2:10 to 3:10) - screen: Rovo chat, agent Tripwire
Steps:
1. Open Rovo chat, select the Tripwire agent.
2. Click the starter or type: "How long will migrating our payments gateway really take if we plan 20 days?"
3. Wait for the answer. Point at p50 and p80, reasons with counts, precedent keys, and the data source it mentions.
4. Type: "Find past work similar to a mobile onboarding redesign" (shows the similar-work action).

Say: "The same engine is a Rovo agent. I ask in plain English; the agent calls the Forecast plan action and reports only what comes back: p50, p80, why it slipped, precedents, and where the data came from. The prompt forbids it from inventing numbers. The language model narrates; the arithmetic is deterministic."

### 5. Track record: it grades itself (3:10 to 3:55) - screen: Tripwire page track record, then Rovo "How accurate have your forecasts been?"
Steps:
1. On the Tripwire page, show the track-record line: status lozenge, N scored forecasts, "x% landed inside p80 (target 80%)", "actuals ran y% vs our p50".
2. In Rovo chat ask: "How accurate have your forecasts been?"
3. Optionally show the status and explain what it means.
Say: "This is the part I care about. Every forecast for a tracked epic is stored. When the epic finishes, Tripwire scores it: did it land inside p80, how far off was p50. If the forecasts are calibrated, about eighty percent land inside p80. If it's optimistic, it says optimistic. After eight scored forecasts, a consistent bias feeds back as a correction on future forecasts. And with fewer than five, it just says it's too early to judge."
[TODO: adjust to the actual track-record state. If the numbers are seeded, say "These scored forecasts are seeded for the demo." If it shows "too-few", say: "Here it's still too early, and it says so."]

### 6. MCP (3:55 to 4:10) - screen: manifest.yml `rovo:mcp` block, or an MCP client calling a tool
Say: "The same three tools are exposed through a rovo:mcp module, so any agent that speaks MCP can ask Tripwire for a forecast, precedents or its accuracy. One logic layer behind the page, the Rovo agent and MCP."
[TODO: if an MCP client call can be shown working, show it; otherwise show only the manifest block. Do not imply a live external client if none is shown.]

### 7. Bonus prizes and close (4:10 to 4:30) - screen: checklist slide
Slide lines, include only what is true at recording time:
- Apps for Software Teams (category)
- Best Agents: Rovo agent + 3 actions
- Best MCP: rovo:mcp module
- Best Teamwork Graph: [PENDING]
- Best Marketplace: [PENDING]
Say: "Tripwire is built on Forge with a Jira project page, a Rovo agent, and an MCP server. It targets Best Agents and Best MCP [and ...]. Plans slip. Your own history already knows by how much, and now it keeps score. Install link is in the submission."

## Notes
- Total spoken words should be about 600 to 650 for 4:30 at a relaxed pace.
- Keep the data-source line on screen long enough to read in segment 2. Honesty about synthetic data is part of the pitch.
- Upload to YouTube as public or unlisted (check Devpost requirements) with the title "Tripwire: Jira forecasts that grade themselves (Codegeist 2026)".
