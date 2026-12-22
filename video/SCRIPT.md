# Tripwire: voiceover script v2 (Codegeist 2026)

**The story in one line:** *Plans change, and that's normal. But Jira forgets what each change taught you, so teams get squeezed into the same over-commitment again. Tripwire is your team's memory for plans: it turns history into dates people can keep.*

**Tone:** warm and on the team's side. Nobody is the villain. Plans are the problem, and history is the fix. Speak calmly, at about 150 words a minute.

| Part | Time | Clip |
|---|---|---|
| 1. The story (animated) | 0:00 to 1:27 | `intro.mp4` (87 s) |
| 2. The product (live in Jira) | 1:27 to 4:16 | your screen recording |
| 3. The close (animated) | 4:16 to 4:30 | `outro.mp4` (14 s) |

---

## Part 1: The story (`intro.mp4`)

**0:00, the planning meeting.** Smiles, two speech bubbles, the ticket due Dec 30.
> Monday morning, planning meeting. Dana from sales has a client waiting. "Can we do the payments migration in twenty days?" Sam, the engineering lead, wants to help. "Sure. We'll make it work." Nobody is lying. Everyone is hopeful.

**0:09, real work happens.** The due date moves twice, and three amber notes pop up.
> Then real work happens. The migration needs the auth team. A vendor's sandbox goes down. Refunds get added to scope, which was the right call. So the date moves. Twice. Plans change, and that's normal.

**0:20, the cost lands on the team.** Sam and Lee look tired.
> But the first date had already left the room. So the team pays for it: late-night deploys, a third weekend in a row, and a client asking whether December 30th was ever real. Everyone worked hard. The plan was the problem.

**0:29, the lesson is erased.** The "ON TIME" stamp appears.
> When the epic closes, Jira marks it on time, against the new date. And the lesson is erased. Jira kept February 10th. It forgot December 30th, and why the date moved. So next quarter, the same team hears "Let's say twenty days" again.

**0:38, the two bars.** Leave the "Illustrative numbers" label on screen.
> That's the blind spot. On paper, most work looks on time. Against the first plan, far less of it held. Teams aren't slow. Their plans are flying blind.

**0:47, Tripwire.** Logo and three pillars.
> Meet Tripwire, your team's memory for plans. It remembers every plan, recovering each epic's first date and every change from Jira's own history. Learning, not blame. It suggests a date you can keep, with odds and evidence from your own past work. And it earns your trust by grading its own forecasts. Built on Forge, with a Rovo agent and MCP tools.

**0:59, the replay: same meeting, with Tripwire.** This is the heart of the story, so slow down here.
> Now replay that meeting, with Tripwire. Dana asks, "Can we do twenty days?" This time Priya checks first. Twenty days: fourteen percent likely. Thirty-four days: eighty percent. And the usual risk on work like this is the auth team. So Priya books the auth team on day one, and Dana tells the client January 13th, with confidence. Same team, same work. Just a plan built on its own history.

**1:13, the impact.** Four green ticks.
> A month later, it ships three days early. No weekend crunch. The client renews a two-hundred-and-forty-thousand-dollar account. And sales trusts the roadmap again. Fewer surprises. Calmer teams. Dates people believe.

**1:23, "Let's see it in Jira."**
> Let's see it in Jira.

---

## Part 2: The product (your recording, 1:27 to 4:16)

**Before you record:**
- Deploy the latest code, so the tabs read **Plan health / Check a date / Track record / Your data**.
- Make sure the fictional sample is loaded and PAY-1 to PAY-5 exist.
- Set browser zoom to 110–125% and turn on Do Not Disturb.
- Record each scene as its own short clip, and pause about 2 seconds on every number.
- Wherever the script shows **[brackets]**, read the real number off your screen.

### 1:27, Payments → More → Tripwire (Plan health tab)
> This is a real Jira project called Payments, with five open epics. Tripwire lives right inside it, as a project page. There's no setup. It reads the epics the team already has.

### 1:35, the yellow callout at the top (hover over it)
> Here's our migration, PAY-1. It was first planned for December 30th, and it's now due February 10th. Tripwire rebuilt that history from Jira's own changelog: December 30th, then January 15th, then February 10th. It doesn't judge it. It learns from it. The chance of landing by the first date is **[14]** percent, and it suggests a date this team can likely keep: **[safe date]**. So if anyone outside the team still expects December 30th, now is the easy time to reset it, not the week before.

### 2:00, the "How well do our first plans hold?" section (verdict, bar chart, tiles)
> And here's the team's real pace, across this fictional sample history of twenty-eight past epics. Jira says eighty-eight percent of the work finished on time. Against the first plan, it was twenty-eight percent. That's one hundred and eighty-nine days the first plans didn't allow for. It's not a scorecard. It's exactly the information the next plan was missing.

### 2:20, scroll to the open plans table
> Every open plan in the project gets the same treatment: its history, its chance of hitting the first date, and a suggested date the team can keep. A project lead can spot which plans need help this week, while there's still time to act.

### 2:35, the Check a date tab: type "Migrate payments gateway", 20 days, epic PAY-1, then click Check
> Now the moment that really matters: before a date leaves the room. Priya is about to say twenty days. She checks first.

### 2:45, the verdict, stat tiles and odds chart
> Tripwire says twenty days would stretch the team. **[p80]** days is a date they can keep. Here's the coin-flip date, here's the safe date, and this chart shows the odds for every date she could pick. Now the trade-off is out in the open: share the safer date, or keep twenty days and trim scope.

### 3:05, "What usually got in the way" and the evidence table
> It even says what usually got in the way of similar work, so the team can plan for it on day one. And every number traces back to real past work. The numbers are computed, not generated. No language model invents them.

### 3:18, the "Forecast recorded" message, then the Track record tab
> Because she attached it to PAY-1, the forecast is recorded. And Tripwire holds itself to account, not the team. Every forecast is graded when its epic finishes, and it back-tests itself on past work it hasn't seen. Did eighty percent really land inside the safe date? You can check.

### 3:40, Rovo with the default agent (a short clip you already captured)
> Jira's built-in AI is great at a lot of things. But ask it which plans need a new date, and it can't tell, because the history it would need has already been overwritten.

### 3:50, Rovo with the Tripwire agent (click the starter "Which open epics in PAY need a new date?")
> Ask the Tripwire agent instead. It answers with each epic's plan history, the odds, and a date the team can keep, all from the same engine. It quotes the numbers. It never makes them up.

### 4:05, the manifest's `rovo:mcp` section, or the Your data tab
> The same tools are open to any agent through Rovo's MCP server. It all runs on Forge, inside Atlassian, with your own Jira permissions. And when there isn't enough history, Tripwire says so instead of guessing.

---

## Part 3: The close (`outro.mp4`, 4:16 to 4:30)
> Imagine every team in your company planning like this. Fewer surprises, calmer teams, and dates that sales, leaders and clients can believe. Tripwire. Plan with your history, not your hopes.

---

## Rules (judges check these)
- The animated story is fiction, and is labelled "Illustrative story" and "Illustrative numbers" on screen. Leave those labels in.
- In the live demo, say **"fictional sample history"** once (the 2:00 block does). The PAY epics and their date changes are real Jira data.
- **Don't mention Teamwork Graph or Marketplace.**
- If a number on screen differs from the script, say the screen's number.

## Recording and editing
1. **Screen:** press **Win + Alt + R** to start and stop. Clips go to `C:\Users\HP\Videos\Captures`.
2. **Voice:** use Clipchamp → **Record & create → Audio**, one block at a time, ideally with a headset mic.
3. **Assemble in Clipchamp (1920×1080):** `intro.mp4`, then your clips in order, then `outro.mp4`. Trim slow loads.
4. **Polish:** a gentle zoom on the PAY-1 callout, the "189 days" tile and the Check a date verdict. Keep any music very quiet.
5. **Export at 1080p**, under 5:00.
6. **Upload to YouTube as Public.** Title: *Tripwire – Plan with your history, not your hopes | Codegeist 2026*
