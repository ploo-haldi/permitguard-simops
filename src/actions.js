import { checkPermit, boardForProjectMeta } from './lib/jira.js';

// Rovo/MCP may nest action inputs under `inputs`; accept both shapes.
const input = (payload, name) => {
  const value = payload?.[name] ?? payload?.inputs?.[name] ?? '';
  return typeof value === 'string' ? value.trim() : null;
};
const errorText = (e) => String(e?.message || e || 'PermitGuard check failed.');

// Agent-facing output keeps the evidence, not the person's name: PIC
// presence matters to the verdict, identity does not.
const publicPermit = (permit) => {
  const { assignee, ...rest } = permit || {};
  return rest;
};

export async function checkPermitAction(payload) {
  const issueKey = input(payload, 'issueKey');
  if (issueKey === null) return { error: 'issueKey must be a string, for example DEMO-123.' };
  if (!issueKey) return { error: 'issueKey is required, for example DEMO-123.' };
  try {
    const result = await checkPermit(issueKey, true);
    return {
      schemaVersion: 1, assessedAt: new Date().toISOString(),
      ...result, permit: publicPermit(result.permit),
    };
  } catch (e) { return { error: errorText(e) }; }
}

export async function findConflictsAction(payload) {
  const projectKey = input(payload, 'projectKey');
  if (projectKey === null) return { error: 'projectKey must be a string, for example DEMO.' };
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
    const seenNear = new Set();
    const nearMisses = [];
    for (const item of board) {
      for (const d of item.nearMisses || []) {
        const id = [item.permit.key, d.key].sort().join('|');
        if (seenNear.has(id)) continue;
        seenNear.add(id);
        nearMisses.push({
          permits: [item.permit.key, d.key],
          types: [item.permit.permitTypes?.length ? item.permit.permitTypes : [item.permit.permitType], d.permitTypes || [d.permitType]],
          hazardous: true, gapMinutes: d.gapMinutes, shared: d.shared,
        });
      }
    }
    nearMisses.sort((a, b) => a.gapMinutes - b.gapMinutes);
    const permits = board
      .filter((x) => x.conflicts.length || x.nearMisses?.length)
      .map((x) => ({
        key: x.permit.key, verdict: x.verdict, score: x.score,
        conflicts: x.conflicts,
        nearMisses: (x.nearMisses || []).map((d) => d.key),
        unverifiable: (x.unverifiable || []).map((d) => d.key),
        blockerCodes: x.blockers.map((b) => b.code),
        warningCodes: x.warnings.map((w) => w.code),
        nextAction: x.nextAction,
      }));
    return {
      schemaVersion: 1, assessedAt: new Date().toISOString(),
      projectKey: projectKey.toUpperCase(),
      summary: {
        permitsChecked: board.length,
        permitsInConflict: board.filter((x) => x.conflicts.length).length,
        hazardousPairs: pairs.filter((p) => p.hazardous).length,
        overlappingPairs: pairs.length,
        nearMissPairs: nearMisses.length,
        // True when the 200-newest-issues scan cap was hit: older permits
        // may hold conflicts this list cannot see.
        scanTruncated: truncated,
      },
      pairs,
      nearMisses,
      permits,
      disclaimer: 'Decision support only. PermitGuard never authorises work; a competent human approver must decide.',
    };
  } catch (e) { return { error: errorText(e) }; }
}

export async function explainBlockersAction(payload) {
  const result = await checkPermitAction(payload);
  if (result.error) return result;
  return {
    schemaVersion: result.schemaVersion, assessedAt: result.assessedAt,
    issueKey: result.permit.key,
    permit: {
      summary: result.permit.summary,
      permitTypes: result.permit.permitTypes?.length
        ? result.permit.permitTypes : [result.permit.permitType],
      area: result.permit.area, asset: result.permit.asset,
      start: result.permit.start, end: result.permit.end,
      status: result.permit.status, hasAssignee: result.permit.hasAssignee,
    },
    verdict: result.verdict,
    score: result.score,
    summary: result.summary,
    checks: result.checks,
    nextAction: result.nextAction,
    blockers: result.blockers,
    warnings: result.warnings,
    conflicts: result.conflicts,
    conflictDetails: result.conflictDetails,
    nearMisses: result.nearMisses,
    unverifiable: result.unverifiable,
    disclaimer: result.disclaimer,
  };
}
