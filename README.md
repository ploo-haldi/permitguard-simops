# PermitGuard SIMOPS

Codegeist 2026 entry concept: **Apps for Specialized Industries**, bonus targets **Best Agents (Rovo)** and **Best app with Atlassian MCP**. Teamwork Graph enrichment is a phase-2 addition after demo-site access, because its Preview API/scopes must be tested on a real site rather than guessed.

PermitGuard checks Jira permit-to-work issues for simultaneous operations (SIMOPS) context before human approval:

- hazardous permit pairs overlapping in time and area/asset;
- incomplete or unspecified isolation / LOTO;
- type-specific critical controls (confined-space gas test + rescue plan,
  hot-work fire watch, lift plan, dive plan, excavation shoring,
  fuel-transfer bonding/earthing, chemical SDS, pressure-test exclusion zone);
- superseded SOP references;
- expired competency;
- missing location, work window, or person in charge;
- impossible calendar dates and timezone-less windows are flagged, never silently shifted;
- closed (Done/Cancelled/Rejected) permits are excluded from conflict checks and the board, and on-hold permits warn instead of looking ready;
- combined types on one permit ("hot-work / fuel-transfer") are checked as every listed type, and pending-suffixed statuses never pass as confirmed;
- the project scan is capped at the 200 newest issues, and hitting that cap is surfaced as a warning/banner/`scanTruncated` flag instead of silently missing older permits.

It returns **NOT READY**, **READY WITH CAUTION**, or **READY FOR HUMAN APPROVAL**
with a readiness score, per-gate checks, evidence, fixes and one next action.
The project board adds a readiness chart (worst first). It never authorises work.

## Permit data format

Add these lines to a Jira issue description:

```text
PermitType: hot-work
Area: Tank Farm A
Asset: TK-101
Start: 2026-12-10T08:00:00Z
End: 2026-12-10T12:00:00Z
Isolation: complete
SOP: SOP-HW-04
SOPStatus: current
CompetencyExpiry: 2027-06-01
FireWatch: assigned
```

Critical-control lines by type: `GasTest:` + `RescuePlan:` (confined-space),
`FireWatch:` (hot-work), `LiftPlan:` (lifting), `RescuePlan:`
(working-at-height), `DivePlan:` (diving), `ShoringPlan:` (excavation),
`Bonding:` (fuel-transfer), `SDS:` (chemical-transfer),
`ExclusionZone:` (pressure-testing).

Spaced/hyphenated spellings (`Permit Type:`, `Permit-Type:`), compound slash labels (`Isolation/LOTO:`, `Area/Location:`), `=` separators, one-line `;`-separated permits, bullets/bold/numbered lines, two-column ADF tables, crew notes in parentheses, and common type aliases (`CSE`, `fueling`, `electrical work`, `fuel transfer operations`) are also understood. Awaiting/unconfirmed/partial statuses never pass as confirmed, and a superseded marker in the SOP reference itself blocks even without an `SOPStatus:` line.

The project page includes **Load demo plant**, which creates four demo permits (idempotent, dates relative to seed time): a hot-work vs fuel-transfer SIMOPS conflict, a confined-space permit with isolation/SOP/competency blockers, and one clean permit that reaches READY FOR HUMAN APPROVAL. Expected board: confined-space NOT READY 25, hot-work and fuel-transfer NOT READY 75, clean permit READY FOR HUMAN APPROVAL 100.

## Local verification

```bash
npm test
npm run lint
# or both: npm run check
```

## Forge deployment (requires the owner's Atlassian account)

1. Install Node 22.23.4+ or 24.22.1+ and `@forge/cli`.
2. Create a scoped Forge API token in the Atlassian account, then `forge login`.
3. Run `forge create` once to allocate the real app ID, then replace `REPLACE_WITH_FORGE_APP_ID` in `manifest.yml` with that ID (keep this code).
4. `forge site provision` for a free demo site with Rovo, or use a developer site.
5. `forge deploy`, then `forge install --demo-site`.
6. Test issue panel, project page, Rovo agent and MCP tools on the demo site.
7. `forge deploy -e production`, enable **Sharing** in Developer Console distribution controls, copy the installation link for judges.
8. Record a public YouTube demo under 5 minutes; show the core workflow in the first 3 minutes.

No Forge LLM API is called, so there is no Forge LLM usage charge.
