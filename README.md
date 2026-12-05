# PermitGuard SIMOPS

Codegeist 2026 entry: **Apps for Specialized Industries**, bonus targets **Best Agents (Rovo)** and **Best app with Atlassian MCP**.

PermitGuard SIMOPS checks the simultaneous-operations context around Jira permit-to-work issues before a human approver decides. It surfaces hazardous overlaps and back-to-back changeovers, incomplete isolation, missing critical controls, superseded SOPs, expired competency, and missing PIC/window/location as blockers or warnings with evidence and fixes. Its strongest verdict is **READY FOR HUMAN APPROVAL**; it never authorises work.

## Try it in 2 minutes

1. Install from the installation link and open a **new, empty Jira project where you can create issues**.
2. Open **PermitGuard SIMOPS** and click **Load demo plant**.
3. Expected board, worst first: confined-space **NOT READY 25**, hot-work and fuel-transfer **NOT READY 75** (hazardous SIMOPS pair on TK-101), routine pump inspection **READY FOR HUMAN APPROVAL 100**.
4. Open the hot-work demo issue shown on the board to see the same verdict in the issue panel.
5. Ask the PermitGuard Rovo agent: "Which permits in project `<PROJECT-KEY>` conflict?" and "Explain the blockers on `<HOT-WORK-ISSUE-KEY>`." Use the exact keys shown in your project.

Any blocker means **NOT READY**, whatever the score; the readiness score (100 − 25 per blocker − 8 per warning, floor 0) only sets triage order. **READY WITH CAUTION** means warnings remain but no blocker was found; it is not a clean approval recommendation. Closed permits are excluded from the board and conflict checks; checking one directly returns **CLOSED**.

PermitGuard checks:

- hazardous permit pairs overlapping in time and area/asset, hazardous back-to-back changeovers within one hour, and open permits whose window/location/type data is too incomplete to rule a conflict out;
- incomplete or unspecified isolation / LOTO;
- type-specific critical controls (confined-space gas test + rescue plan,
  hot-work fire watch, lift plan, dive plan, excavation shoring,
  fuel-transfer bonding/earthing, chemical SDS, pressure-test and water-jetting exclusion zone, working-at-height rescue plan, electrical earthing);
- superseded SOP references;
- expired or soon-expiring competency, isolation marked not-required on high-energy work, and permits already Approved/In Progress despite blockers;
- missing location, work window, or person in charge;
- impossible calendar dates and timezone-less windows are flagged, never silently shifted;
- closed (Done/Cancelled/Rejected) permits are excluded from conflict checks and the board, and on-hold permits warn instead of looking ready;
- combined types on one permit ("hot-work / fuel-transfer") are checked as every listed type, and pending-suffixed statuses never pass as confirmed;
- the project scan is capped at the 200 newest issues, and hitting that cap is surfaced as a warning/banner/`scanTruncated` flag instead of silently missing older permits.

It returns **NOT READY**, **READY WITH CAUTION**, or **READY FOR HUMAN APPROVAL**
with a readiness score, evidence, fixes and one next action. Gate checks:
SIMOPS, Isolation, Critical controls, SOP, Competency, Window, Location, PIC
and Status. The project board is worst-first for triage, with a readiness
chart, verdict counts, hazardous-pair count and a "Fix first" callout. The
issue panel, project board, Rovo agent and MCP tools all run the same
deterministic rule engine over Jira REST data, so they cannot disagree on the
same permit data. The three Rovo/MCP actions are read-only GET actions; the
app's Jira write scope is used only by **Load demo plant** to create, reuse or
refresh the four demo permits. No Forge LLM API is called.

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

Assign the Jira issue to the person in charge, and use a future work window
with a timezone offset; ambiguous numeric dates such as `10/12/2026` are
rejected rather than guessed. Critical-control lines by type: `GasTest:` + `RescuePlan:` (confined-space),
`FireWatch:` (hot-work), `LiftPlan:` (lifting), `RescuePlan:`
(working-at-height), `DivePlan:` (diving), `ShoringPlan:` (excavation),
`Bonding:` (fuel-transfer), `SDS:` (chemical-transfer),
`ExclusionZone:` (pressure-testing).

Spaced/hyphenated spellings (`Permit Type:`, `Permit-Type:`), compound slash labels (`Isolation/LOTO:`, `Area/Location:`), `=` separators, one-line `;`-separated permits, bullets/bold/numbered lines, ADF paragraphs, task lists, tables, code blocks and status/date nodes, crew notes in parentheses, and common type aliases (`CSE`, `fueling`, `electrical work`, `fuel transfer operations`) are also understood. Awaiting/unconfirmed/partial statuses never pass as confirmed, and a superseded marker in the SOP reference itself blocks even without an `SOPStatus:` line.

The project page includes **Load demo plant**, which creates or reuses four demo permits in the current project (idempotent; a stale labelled demo is refreshed to fresh relative dates instead of duplicated): a hot-work vs fuel-transfer SIMOPS conflict, a confined-space permit with isolation/SOP/competency blockers, and one clean permit that reaches READY FOR HUMAN APPROVAL. Expected board: confined-space NOT READY 25, hot-work and fuel-transfer NOT READY 75, clean permit READY FOR HUMAN APPROVAL 100.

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
