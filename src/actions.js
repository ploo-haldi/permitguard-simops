import { checkPermit, boardForProjectMeta } from './lib/jira.js';

// Rovo/MCP may nest action inputs under `inputs`; accept both shapes.
const input = (payload, name) => String(payload?.[name] ?? payload?.inputs?.[name] ?? '').trim();

export async function checkPermitAction(payload) {
  const issueKey = input(payload, 'issueKey');
  if (!issueKey) return { error: 'issueKey is required, for example PG-1.' };
  try { return await checkPermit(issueKey, true); }
  catch (e) { return { error: e.message }; }
}

export async function findConflictsAction(payload) {
  const projectKey = input(payload, 'projectKey');
  if (!projectKey) return { error: 'projectKey is required.' };
  try {
    const { board, truncated } = await boardForProjectMeta(projectKey, true);
    // Unique conflict pairs, hazardous first, longest overlap first: the
    // exact list an area controller (or another agent) acts on.
    const seen = new Set();
    const pairs = [];
    for (const item of board) {
      for (const d of item.conflictDetails || []) {
        const id = [item.permit.key, d.key].sort().join('|');
        if (seen.has(id)) continue;
        seen.add(id);
        pairs.push({
          permits: [item.permit.key, d.key],
          types: [item.permit.permitTypes?.length ? item.permit.permitTypes : [item.permit.permitType], d.permitTypes || [d.permitType]],
          hazardous: d.hazardous,
          overlapMinutes: d.overlapMinutes,
          shared: d.shared,
        });
      }
    }
    pairs.sort((a, b) => Number(b.hazardous) - Number(a.hazardous)
      || b.overlapMinutes - a.overlapMinutes);
    const permits = board.filter((x) => x.conflicts.length).map((x) => ({
      key: x.permit.key, verdict: x.verdict, score: x.score,
      conflicts: x.conflicts, nextAction: x.nextAction,
    }));
    return {
      projectKey,
      summary: {
        permitsChecked: board.length,
        permitsInConflict: permits.length,
        hazardousPairs: pairs.filter((p) => p.hazardous).length,
        overlappingPairs: pairs.length,
        // True when the 200-newest-issues scan cap was hit: older permits
        // may hold conflicts this list cannot see.
        scanTruncated: truncated,
      },
      pairs,
      permits,
      disclaimer: 'Decision support only. PermitGuard never authorises work; a competent human approver must decide.',
    };
  } catch (e) { return { error: e.message }; }
}

export async function explainBlockersAction(payload) {
  const result = await checkPermitAction(payload);
  if (result.error) return result;
  return {
    issueKey: result.permit.key,
    verdict: result.verdict,
    score: result.score,
    summary: result.summary,
    checks: result.checks,
    nextAction: result.nextAction,
    blockers: result.blockers,
    warnings: result.warnings,
    conflictDetails: result.conflictDetails,
    disclaimer: result.disclaimer,
  };
}
