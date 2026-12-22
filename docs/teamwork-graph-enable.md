# Turning on Teamwork Graph (optional, risky)

**Do this only after the demo video is recorded and the app works.** It adds new scopes, which means a re-install with consent, and it needs a site admin to connect the app. If the deploy fails, remove the block again and redeploy.

## What it does

Each forecast tied to an epic becomes a Teamwork Graph `atlassian:document`, linked to that epic's key. When the epic finishes, the same document is updated with the grade (held or missed). Other Atlassian experiences and agents can then see the forecast vs. actual. The code is in `src/forge/graph.js` and `publishForecasts` in `src/forge/io.js`. It does nothing until a connection exists, and a failure there never breaks a forecast (there's a test for this).

## Steps

1. **Host an icon at a public https URL.** The connector requires one. For example, upload `docs/icon.svg` to a public GitHub repo and use its raw URL.
2. Add these lines to `manifest.yml`:

   Under `modules:`
   ```yaml
     graph:connector:
       - key: tripwire-connector
         name: Tripwire forecasts
         icons:
           light: TODO-https-icon-url
           dark: TODO-https-icon-url
         objectTypes:
           - atlassian:document
         datasource:
           onConnectionChange:
             function: graph-conn-fn
   ```
   Under `function:`
   ```yaml
       - key: graph-conn-fn
         handler: index.onGraphConnectionChange
   ```
   Under `permissions: scopes:`
   ```yaml
       - write:object:jira
       - read:object:jira
       - delete:object:jira
   ```
3. Run `forge lint`, then `forge deploy -e development`, then `forge install --upgrade`.
4. As a site admin, go to **Administration → Connected apps → Tripwire → Connections** and create a connection.
5. In Tripwire, check a promise **with an epic key**. Search for that epic in Atlassian search or in Rovo to confirm the forecast document appears.

Only claim the Teamwork Graph bonus prize if you saw step 5 work. The field names come from the Atlassian docs, but nobody has run them on a real site yet.
