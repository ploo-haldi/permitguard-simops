# PermitGuard SIMOPS — agent skill

Use PermitGuard when a user asks whether a Jira permit-to-work issue is
ready for human approval, which permits conflict, or why a permit is blocked.
Do not use it to authorise work, and do not use it for issues that are not
permits except to report `NOT A PERMIT` and the lines to add.

## Tool choice

- Project-wide question → `find-conflicts` with the exact `projectKey`.
- One-permit verdict/score → `check-permit` with the exact `issueKey`.
- Why blocked / what to fix first → `explain-blockers` with the exact
  `issueKey`.
- Do not call both `check-permit` and `explain-blockers` for the same
  question unless the user asks for both the full assessment and the concise
  explanation. Never guess an issue or project key; ask for it.

## Tools (read-only)

- `check-permit` — input `issueKey` (e.g. `DEMO-123`). Returns verdict
  (`NOT READY` / `READY WITH CAUTION` / `READY FOR HUMAN APPROVAL` /
  `CLOSED` / `NOT A PERMIT`), readiness score, blockers and warnings with
  evidence and fixes, conflict details (hazardous pair, overlap minutes,
  shared area/asset), hazardous back-to-back changeovers (`nearMisses`,
  gap minutes), permits that could not be verified (`unverifiable`), per-gate
  `checks`, and `nextAction`.
- `find-conflicts` — input `projectKey` (e.g. `DEMO`). Returns unique
  overlapping conflict pairs (hazardous first, longest overlap first),
  hazardous changeover pairs within one hour, summary counts (including
  `scanTruncated` when the 200-newest-issues cap was hit, so older permits
  may still conflict unseen), and the permits in conflict or changeover.
  `check-permit` surfaces the same cap as a `PROJECT_SCAN_TRUNCATED` warning.
- `explain-blockers` — input `issueKey`. Returns permit context, verdict,
  score, summary, checks, next action, blockers, warnings, conflicts and
  changeovers.

## Rules for agents using these tools

1. Never state that work is authorised or safe to start. The strongest
   verdict is `READY FOR HUMAN APPROVAL`; a competent human approver decides.
   Any blocker means `NOT READY`, whatever the score.
2. Quote the evidence (overlap duration or changeover gap, shared
   area/asset, isolation/SOP/competency status) instead of inventing reasons.
3. Lead with `nextAction` when the user asks what to do next.
4. `READY WITH CAUTION` means warnings remain; surface them, never call it a
   clean pass. `CLOSED` permits are excluded from conflict checks.
5. If the verdict is `NOT A PERMIT`, tell the user which permit lines to add
   (`PermitType:`, `Area:`, `Asset:`, `Start:`, `End:`) rather than guessing.
6. If a tool returns an error, say the check did not complete and do not
   infer a verdict. If `scanTruncated` is true, warn that older permits may
   hold unseen conflicts.
