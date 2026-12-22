// Forge-free helpers (so they can be unit tested): paginated epic search and error shaping.

// No "duedate is not EMPTY" filter: an epic whose due date was later removed still made a promise.
export const EPIC_JQL = 'issuetype = Epic ORDER BY created DESC';
export const EPIC_FIELDS = 'summary,description,issuetype,components,labels,created,duedate,resolutiondate,resolution,assignee';

/**
 * Page through /rest/api/3/search/jql using nextPageToken.
 * @param {(params:URLSearchParams) => Promise<{ok:boolean,status:number,json:()=>Promise<any>,text:()=>Promise<string>}>} fetchPage
 */
export async function fetchAllEpics(fetchPage, { maxPages = 5 } = {}) {
  const issues = [];
  const seen = new Set();
  let nextPageToken;
  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({ jql: EPIC_JQL, fields: EPIC_FIELDS, expand: 'changelog', maxResults: '100' });
    if (nextPageToken) params.set('nextPageToken', nextPageToken);
    const res = await fetchPage(params);
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 300); } catch { /* ignore */ }
      const hint = res.status === 401 || res.status === 403 ? ' (the app lacks permission to read Jira issues; check read:jira-work and re-install)' : '';
      throw new Error(`Could not load Jira history: Jira search returned HTTP ${res.status}${hint}. ${detail}`.trim());
    }
    const body = await res.json();
    issues.push(...(body.issues ?? []));
    nextPageToken = body.nextPageToken;
    // isLast can be unreliable; also stop on a missing/repeated token or an empty page.
    if (body.isLast === true || !nextPageToken || seen.has(nextPageToken) || !(body.issues?.length > 0)) break;
    seen.add(nextPageToken);
  }
  return issues;
}

/** Run fn; on failure return a plain {error} object instead of throwing (clear message for UI / agent). */
export async function safely(fn) {
  try {
    return await fn();
  } catch (e) {
    return { error: String(e?.message ?? e) };
  }
}
