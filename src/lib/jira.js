import api, { route } from '@forge/api';
import { parsePermit, assessPermit, assessBoard } from './rules.js';

const FIELDS = 'summary,status,assignee,labels,description,project';

// Keys come from agent/user input; validate before interpolating into JQL/URLs.
const cleanKey = (k) => String(k ?? '').trim();
export const validIssueKey = (k) => /^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(cleanKey(k));
export const validProjectKey = (k) => /^[A-Za-z][A-Za-z0-9_]*$/.test(cleanKey(k));

export async function fetchIssue(issueKey, asApp = false) {
  if (!validIssueKey(issueKey)) throw new Error(`Invalid issue key "${issueKey}".`);
  const client = asApp ? api.asApp() : api.asUser();
  const res = await client.requestJira(route`/rest/api/3/issue/${cleanKey(issueKey).toUpperCase()}?fields=${FIELDS}`);
  if (!res.ok) throw new Error(`Jira issue lookup failed (${res.status})`);
  return res.json();
}

// Follow the enhanced-search cursor so permits beyond the first page are
// not silently missed; cap the scan at 200 newest issues to keep the
// function bounded, and report truncation instead of hiding it.
async function fetchIssues(jql, asApp = false) {
  const client = asApp ? api.asApp() : api.asUser();
  const issues = [];
  let nextPageToken = '';
  while (issues.length < 200) {
    // Branch instead of interpolating "&nextPageToken=..." so Forge's route
    // encoding cannot mangle the parameter separators.
    const res = nextPageToken
      ? await client.requestJira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=${FIELDS}&nextPageToken=${nextPageToken}`)
      : await client.requestJira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=${FIELDS}`);
    if (!res.ok) throw new Error(`Jira search failed (${res.status})`);
    const data = await res.json();
    issues.push(...(data.issues || []));
    nextPageToken = data.nextPageToken || '';
    if (!nextPageToken || data.isLast) break;
  }
  return { issues, truncated: Boolean(nextPageToken) || issues.length > 200 };
}

const toPermits = (issues) => {
  const seen = new Set();
  return issues
    .filter((i) => i.key && !seen.has(i.key) && seen.add(i.key))
    .slice(0, 200)
    .map(parsePermit)
    .filter((p) => p.isPermit);
};

export async function fetchProjectPermitsMeta(projectKey, asApp = false) {
  if (!validProjectKey(projectKey)) throw new Error(`Invalid project key "${projectKey}".`);
  const jql = `project = "${cleanKey(projectKey).toUpperCase()}" ORDER BY created DESC`;
  const { issues, truncated } = await fetchIssues(jql, asApp);
  return { permits: toPermits(issues), truncated };
}

export async function fetchProjectPermits(projectKey, asApp = false) {
  return (await fetchProjectPermitsMeta(projectKey, asApp)).permits;
}

export async function checkPermit(issueKey, asApp = false) {
  const issue = await fetchIssue(issueKey, asApp);
  const permit = parsePermit(issue);
  const projectKey = issue.fields?.project?.key || cleanKey(issueKey).split('-')[0];
  const { permits: others, truncated } = await fetchProjectPermitsMeta(projectKey, asApp);
  return assessPermit(permit, others, new Date(), { scanTruncated: truncated });
}

export async function boardForProjectMeta(projectKey, asApp = false) {
  const { permits, truncated } = await fetchProjectPermitsMeta(projectKey, asApp);
  return { board: assessBoard(permits), truncated };
}

export async function boardForProject(projectKey, asApp = false) {
  return (await boardForProjectMeta(projectKey, asApp)).board;
}

// Demo plant: one hazardous SIMOPS pair, one permit with isolation/SOP/
// competency blockers, one clean permit. Dates are relative to seed time so
// the demo never goes stale before judging.
function demoPermits(now = new Date()) {
  const day = 24 * 60 * 60 * 1000;
  const start = new Date(now.getTime() + day);
  start.setUTCHours(8, 0, 0, 0);
  const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
  const iso = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const expiry = iso(new Date(now.getTime() + 180 * day)).slice(0, 10);
  const expired = iso(new Date(now.getTime() - 30 * day)).slice(0, 10);
  return [
    { summary: 'Hot work on TK-101 shell repair', type: 'hot-work', area: 'Tank Farm A', asset: 'TK-101', isolation: 'complete', sopStatus: 'current', expiry, start, end, controls: ['FireWatch: assigned'] },
    { summary: 'Fuel transfer into TK-101', type: 'fuel-transfer', area: 'Tank Farm A', asset: 'TK-101', isolation: 'complete', sopStatus: 'current', expiry, start, end, controls: ['Bonding: verified'] },
    { summary: 'Confined-space inspection TK-102', type: 'confined-space', area: 'Tank Farm B', asset: 'TK-102', isolation: 'pending', sopStatus: 'superseded', expiry: expired, start, end, controls: ['GasTest: passed', 'RescuePlan: in-place'] },
    { summary: 'Routine pump inspection', type: 'general', area: 'Pump House', asset: 'P-201', isolation: 'not-required', sopStatus: 'current', expiry, start, end, controls: [] },
  ].map((d) => ({
    ...d,
    description: [
      `PermitType: ${d.type}`, `Area: ${d.area}`, `Asset: ${d.asset}`,
      `Start: ${iso(d.start)}`, `End: ${iso(d.end)}`,
      `Isolation: ${d.isolation}`, 'SOP: SOP-DEMO-01', `SOPStatus: ${d.sopStatus}`,
      `CompetencyExpiry: ${d.expiry}`, ...d.controls,
    ].join('\n'),
  }));
}

async function preferredIssueType(projectKey) {
  const key = cleanKey(projectKey).toUpperCase();
  const pick = (types) => {
    const usable = (types || []).filter((t) => !t.subtask);
    const plain = usable.filter((t) => t.name !== 'Epic');
    return (plain.find((t) => t.name === 'Task') || plain[0] || usable[0])?.name || null;
  };
  try {
    const res = await api.asUser().requestJira(
      route`/rest/api/3/issue/createmeta?projectKeys=${key}&expand=projects.issuetypes`,
    );
    if (res.ok) {
      const name = pick((await res.json()).projects?.[0]?.issuetypes);
      if (name) return name;
    }
  } catch { /* fall through to the newer endpoint */ }
  try {
    const res = await api.asUser().requestJira(
      route`/rest/api/3/issue/createmeta/${key}/issuetypes`,
    );
    if (res.ok) {
      const data = await res.json();
      const name = pick(data.issueTypes || data.values || data);
      if (name) return name;
    }
  } catch { /* Task is the last resort */ }
  return 'Task';
}

export async function seedDemo(projectKey) {
  if (!validProjectKey(projectKey)) throw new Error(`Invalid project key "${projectKey}".`);
  const demos = demoPermits();
  const demoSummaries = new Set(demos.map((d) => d.summary));
  // Union the capped project scan with a label-targeted search, so demo
  // permits older than the 200 newest issues are still recognised as
  // present instead of being seeded again as duplicates.
  const demoJql = `project = "${cleanKey(projectKey).toUpperCase()}" AND labels = "permitguard-demo" ORDER BY created DESC`;
  const [scanned, labelled] = await Promise.all([
    fetchProjectPermits(projectKey),
    fetchIssues(demoJql).then(({ issues }) => toPermits(issues)),
  ]);
  const existingByKey = new Map([...scanned, ...labelled].map((p) => [p.key, p]));
  const existing = [...existingByKey.values()];
  // A closed demo permit is not "present": the board excludes it, so the
  // demo must be re-seeded. Summary match also covers projects whose create
  // screen rejected the labels field on a previous seed.
  const already = existing.filter((p) => !p.isClosed
    && (p.labels.includes('permitguard-demo') || demoSummaries.has(p.summary)));
  const present = new Set(already.map((p) => p.summary));
  const missing = demos.filter((d) => !present.has(d.summary));
  if (!missing.length) return already.map((p) => p.key);

  // Assign demo permits to the clicking user so the clean permit can reach
  // READY FOR HUMAN APPROVAL; best-effort only.
  let accountId = null;
  try {
    const me = await api.asUser().requestJira(route`/rest/api/3/myself`);
    if (me.ok) accountId = (await me.json()).accountId;
  } catch { /* unassigned demo still works, with a warning */ }
  const issueType = await preferredIssueType(projectKey);

  const created = [];
  for (const demo of missing) {
    const fields = {
      project: { key: cleanKey(projectKey).toUpperCase() },
      summary: demo.summary,
      issuetype: { name: issueType },
      labels: ['permitguard-demo'],
      description: {
        type: 'doc', version: 1,
        content: demo.description.split('\n').map((line) => ({
          type: 'paragraph',
          content: [{ type: 'text', text: line }],
        })),
      },
    };
    const create = (f) => api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: f }),
    });
    // The clicking user may not be assignable in this project, and labels
    // may not be on the create screen; degrade stepwise (keeping the
    // assignee whenever possible) rather than failing the whole seed.
    const { labels, ...withoutLabels } = fields;
    const attempts = accountId
      ? [{ ...fields, assignee: { accountId } }, fields,
         { ...withoutLabels, assignee: { accountId } }, withoutLabels]
      : [fields, withoutLabels];
    let res;
    for (const attempt of attempts) {
      res = await create(attempt);
      if (res.ok) break;
    }
    if (!res.ok) throw new Error(`Demo seed failed (${res.status}): ${await res.text()}`);
    created.push((await res.json()).key);
  }
  return [...already.map((p) => p.key), ...created];
}
