# Submission checklist

Deadline: Dec 23, 2026 1:30am IST. Treat Dec 22 evening IST as the real deadline and submit with buffer. Owner: User = needs your accounts or hands (Forge CLI login, Atlassian console, YouTube, Devpost). Claude = can be done by an agent in the repo.

## Wed Dec 16 (today)
- [ ] Claude: merge in-progress work (Teamwork Graph `src/forge/graph.js`, CSV `src/adapters/csv.js`), run `npm test` on Node 24.
- [ ] Claude: update README, devpost-submission and judge docs to describe only what is merged and working; resolve every TODO/PENDING marker or keep it labelled.
- [ ] Claude: decide and build the track-record path (a UI control to resolve/score forecasts, or seeded records) so the demo can show calibration; add tests.
- [ ] User: confirm you are logged in to Forge CLI (`forge whoami`) and have a clean Jira Cloud demo site where you are admin.
- [ ] User: Devpost: confirm you are registered and a team/project draft exists.

## Thu Dec 17
- [ ] User: `forge deploy -e development`, `forge install -e development` on the demo site (use `--upgrade` if scopes/modules changed). Smoke test page, agent, and actions.
- [ ] Claude: fix bugs found; verify the demo inputs (A/B/C in demo-video-script.md) produce the stated numbers on the actual site.
- [ ] User: if applying for Marketplace, start the partner account and identity/business verification now (lead time unknown) [UNVERIFIED].

## Fri Dec 18
- [ ] User: `forge deploy -e production`; `forge install -e production` on the demo site.
- [ ] User: developer console > app > Distribution > Edit > choose **Sharing** > fill app details > Save > select Jira as the product > copy the installation link. (Install requires site admin. "Generate new link" disables the old one.) Docs: https://developer.atlassian.com/platform/forge/distribute-your-apps/
- [ ] User: test the install link from a different Atlassian account/site that is not a contributor, following docs/judge-instructions.md.
- [ ] Claude: fill [INSTALL_LINK] in docs.
- [ ] Decision (User + Claude): if targeting Best Marketplace, note the docs say a listed/submitted app cannot be shared by link, so a separate unlisted copy may be needed for judging [UNVERIFIED]. Choose now.

## Sat Dec 19
- [ ] Marketplace (only if going for Best Marketplace): User creates the listing in the Partner portal using docs/marketplace-listing.md; Claude supplies final copy, screenshots list, privacy text. Submit for review early; review time is unknown [UNVERIFIED].
- [ ] User: take screenshots (forecast result, refusal state, Rovo chat, track record).
- [ ] Claude: finalise docs/demo-video-script.md against the real UI.

## Sun Dec 20
- [ ] User: record the demo video following the script (dry run first). Keep under 4:45.
- [ ] User: edit, then upload to YouTube (public or unlisted; confirm Devpost's requirement) and copy the URL.

## Mon Dec 21
- [ ] Claude: fill [YOUTUBE_URL], [REPO_URL], and link placeholders in docs/devpost-submission.md; final read for any claim not true of the shipped code.
- [ ] User: if the repo is public, make sure no secrets are committed; confirm the license choice.
- [ ] User: fill the Devpost form as a draft: category (Apps for Software Teams), bonus prizes (only those with real evidence), install link, instructions for judges, video URL, technology requirement explanation (copy from devpost-submission.md).

## Tue Dec 22
- [ ] User: fresh-eyes test of the install link and judge instructions one more time; check the production deployment still works and the site is in the expected state (synthetic data labelled, track record as described).
- [ ] User: submit on Devpost by the evening (IST). Do not wait for the last hour.
- [ ] Both: screenshot the confirmation; confirm the submission shows as submitted, not draft.

## Wed Dec 23 (until 1:30am IST)
- [ ] Buffer only. Do not redeploy unless something is broken; any deploy changes what judges see.
