# PermitGuard SIMOPS — agent skill

Use PermitGuard when a user asks whether a Jira permit-to-work issue is
ready for human approval, which permits conflict, or why a permit is blocked.

## Tools (read-only)

- `check-permit` — input `issueKey` (e.g. `PG-1`). Returns verdict
  (`NOT READY` / `READY WITH CAUTION` / `READY FOR HUMAN APPROVAL` /
  `CLOSED` / `NOT A PERMIT`), readiness score, blockers and warnings with
  evidence and fixes, conflict details (hazardous pair, overlap minutes,
  shared area/asset), per-gate `checks`, and `nextAction`.
- `find-conflicts` — input `projectKey`. Returns unique conflict pairs
  (hazardous first, longest overlap first), summary counts (including
  `scanTruncated` when the 200-newest-issues cap was hit, so older permits
  may still conflict unseen), and the permits in conflict. `check-permit`
  surfaces the same cap as a `PROJECT_SCAN_TRUNCATED` warning.
- `explain-blockers` — input `issueKey`. Returns the concise blocker
  explanation: summary, checks, next action, blockers, warnings.

## Rules for agents using these tools

1. Never state that work is authorised or safe to start. The strongest
   verdict is `READY FOR HUMAN APPROVAL`; a competent human approver decides.
2. Quote the evidence (overlap duration, shared area/asset, isolation/SOP/
   competency status) instead of inventing reasons.
3. Lead with `nextAction` when the user asks what to do next.
4. If the verdict is `NOT A PERMIT`, tell the user which permit lines to add
   (`PermitType:`, `Area:`, `Asset:`, `Start:`, `End:`) rather than guessing.
