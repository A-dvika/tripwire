# Marketplace listing draft

Status: draft. The listing is not submitted. Items marked [UNVERIFIED] were not confirmed against current docs.

## Name
Tripwire

## Tagline
Forecast how long planned work will really take from your own Jira history, and see how accurate the forecasts have been.

## Description
Plans slip, and your closed epics already show by how much. Tripwire compares a planned piece of work with similar finished epics in your Jira site and returns a realistic p50 and p80 duration, the reasons similar work slipped, and the closest precedents by issue key.

It does not guess. If it finds fewer than three comparable finished epics, it shows the precedents and no number. It tells you how many items each forecast rests on, how many epics it skipped and why.

Tripwire also keeps score. Forecasts for tracked epics are graded when the epic resolves, and the app reports its own p80 coverage and bias. After eight scored forecasts, a persistent bias is corrected automatically.

Use it from a Jira project page, in chat with the Tripwire Rovo agent, or from other agents through MCP.

## Key features
- p50 and p80 forecast in days against your plan, with on-time probability
- "Why similar work slipped" with counts (uses `miss-*` labels on epics)
- Closest precedents with actual-to-planned ratio
- Refuses to forecast on fewer than 3 comparable finished epics
- Self-grading track record: p80 coverage, median bias, status; auto-correction after 8 scored forecasts
- Rovo agent with three actions, plus a `rovo:mcp` module
- Transparent data-source line, including labelled synthetic demo data on near-empty sites
- Teamwork Graph integration: [PENDING / TODO]
- CSV import: [PENDING / TODO]

## Privacy and data handling
Describe only what is true at submission time and re-check against the code.
- Tripwire reads epic fields (summary, description, issue type, components, labels, created, due date, resolution, resolution date, assignee) from the Jira site where it is installed, using the Forge Jira API as the app.
- Forecast records (plan id, planned days, p50/p80, on-time probability, confidence, and the outcome once scored) are stored in Forge key-value storage (`storage:app`), which is hosted by Atlassian.
- No data is sent to any external service. The app declares no external fetch permissions. The numbers are computed inside Forge functions without an external LLM. [Verify before submitting: Rovo agent conversation handling is by Atlassian, not by this app.]
- Data is not shared across customers; each installation has its own storage.
- Data deletion: [TODO: state what happens on uninstall. Forge app storage deletion on uninstall is [UNVERIFIED]; confirm in the Forge data residency/retention docs and describe the real behaviour.]
- Privacy policy URL: [TODO]. Terms/EULA URL: [TODO]. Support contact: [TODO]. Documentation URL: [TODO].

## Scopes and why
- `read:jira-work`: read epics and their dates, components, labels and resolutions to build the history that forecasts are based on. Tripwire does not write to Jira.
- `storage:app`: store forecast records so they can be scored later and the track record computed.

## Assets needed
Logo, screenshots (forecast result, refusal state, Rovo chat, track record), optional demo video link [YOUTUBE_URL].

## Steps to submit a Forge app for Marketplace listing

Sources checked: Forge "distribute your apps" page and the Marketplace onboarding hub page "create your marketplace listing and link your forge app" (fetched Dec 16, 2026). The review submission steps were not on those pages; see [UNVERIFIED] notes.

1. Make sure you have a Marketplace partner account and have completed Atlassian's identity and business verification (required of every partner who lists apps). Details of this flow: [UNVERIFIED, not read].
2. Deploy to production: `forge deploy -e production`, then `forge install -e production` on a clean test site.
3. In the developer console open the app, go to **Distribution**, choose **Edit**, set the status to **Sharing** (not "Sharing within organization", which cannot be listed), fill in app details and save.
4. Create the listing in the Marketplace Partner portal: choose Cloud hosting, then add name, tagline, category, supported products, languages, long description, categorization, logo and screenshots, optional video.
5. Add compliance info: privacy policy, EULA/terms, documentation and support links; complete the **Security & Privacy** tab, listing minimal scopes and why each is needed. The docs warn incomplete compliance information blocks review.
6. Link the Forge app: confirm distribution is on and that the app key maps to the correct Forge app. A wrong key or disabled distribution blocks installs even after approval. Configure editions only if you use them.
7. Add licensing and pricing information (a free app is fine) [exact form fields UNVERIFIED].
8. Test installation on a fresh site (reviewers use clean sites), then submit for review. Review timeline and exact submit button location: [UNVERIFIED].
9. Meet the Marketplace cloud security requirements (mandatory for all cloud apps, including free apps; apps are scanned continuously rather than tested before listing).

Caveats from the docs: an app submitted for Marketplace listing, or with a licence in its manifest, cannot be shared by link; the docs advise copying code into a new unlicensed app to share it. So the judging install link and the Marketplace listing may need to be separate Forge apps. [Verify this against the live page before acting.]

Sources:
- https://developer.atlassian.com/platform/forge/distribute-your-apps/
- https://developer.atlassian.com/platform/marketplace/onboarding-hub/launch/create-your-marketplace-listing-and-link-your-forge-app/
- https://developer.atlassian.com/platform/marketplace/security-requirements
