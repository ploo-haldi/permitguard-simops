# Devpost submission draft — PermitGuard SIMOPS

**Tagline:** The permit looked fine. The tank farm didn't. PermitGuard checks
the simultaneous-operations context around a Jira permit before a human
approver decides — and never authorises work itself.

**Category:** Apps for Specialized Industries
**Bonus prizes:** Best Agents – Rovo; Best app with Atlassian MCP

## Inspiration
Permit-to-work approvals fail when context is scattered: another crew is
already working in the same area, isolation is incomplete, the SOP revision
changed, competency expired, or the one critical control for that work type
(gas test, rescue plan, fire watch) was never confirmed. Each permit looks
fine alone. The combination is what hurts people. PermitGuard brings that
context into Jira before a human approver decides. PermitGuard is for area
authorities, permit approvers, HSE staff and maintenance planners in process
industries who already plan work in Jira. It catches cross-permit context at
approval time, when rescheduling one job is still cheaper and safer than
discovering the conflict at the workface.

## What it does
PermitGuard reads permit issues in Jira and checks simultaneous operations
(SIMOPS): hazardous permit pairs overlapping in time and area/asset (with
overlap duration and shared place as evidence), hazardous back-to-back
changeovers within one hour, open permits too incomplete to rule a
conflict out, incomplete or unspecified isolation/LOTO,
type-specific critical controls (confined-space gas test + rescue plan,
hot-work fire watch, lift plan, working-at-height rescue plan, dive plan,
excavation shoring, fuel-transfer bonding, chemical SDS, pressure-test
exclusion zone, electrical earthing), superseded SOPs, expired or soon-expiring competency,
isolation marked not-required on high-energy work, permits already Approved
or In Progress despite blockers, and missing location/window/person-in-charge.
The issue panel and project board show NOT READY, READY WITH CAUTION, or READY
FOR HUMAN APPROVAL with a readiness score, per-gate checks, evidence, fixes
and one clear next action. Any blocker means NOT READY, whatever the score;
the score only sets triage order, and the board is worst-first with a
readiness chart and a "Fix first" callout. Verdicts use text as well as
colour, and every blocker pairs evidence with a fix. A Rovo agent explains
blockers in plain language, and the same three read-only actions are exposed
as MCP tools for other agents. PermitGuard never authorises work.

The innovation is cross-permit context, not another single-ticket checklist:
one deterministic engine compares permits against each other and against
type-specific critical controls, then presents the same verdict, evidence and
next fix in the issue panel, project board, Rovo agent and MCP tools.

## How we built it
Atlassian Forge with UI Kit (Jira issue panel + project page, readiness
chart/progress/badges). The panel and board call Forge resolvers; Rovo and MCP
call three read-only actions. Both paths use the same deterministic rule
engine over Jira REST data (cursor pagination, 25-pair SIMOPS matrix,
alias-tolerant ADF parsing including task lists, tables, code blocks and
status/date nodes, impossible and
ambiguous-date rejection), so the board, agent and external tools cannot give
different verdicts for the same permit data. A `rovo:agent` and a `rovo:mcp`
module expose `check-permit`, `find-conflicts` and `explain-blockers` with
structured output (summary, per-gate checks, conflict and changeover pairs,
next action) plus a `skill.md` for third-party agents. The app's Jira write
scope is used only by Load demo plant. No Forge LLM API is called, so
verdicts are transparent, reproducible and free to run.

## Challenges
Safety claims must stay honest: the app is decision support with transparent
rules and evidence, not an automatic permit issuer — the strongest verdict
is READY FOR HUMAN APPROVAL. Real permit text is messy, so parsing tolerates
spaced field names, compound slash labels (Isolation/LOTO, Area/Location),
bullets/bold, crew notes, aliases (CSE, fueling, electrical work, fuel
transfer operations) and placeholder locations, while closed/held permits,
impossible dates, combined hazardous types on one permit, a superseded
marker inside the SOP reference itself, and pending/partial statuses
("complete-pending", "complete (partial)") are handled explicitly instead
of silently passing. The 200-newest-issues scan cap is surfaced as a
warning rather than silently missing older permits.

## Accomplishments
A four-permit demo plant seeds in one click (idempotent; a stale labelled
demo refreshes to fresh relative dates instead of duplicating): a hot-work vs fuel-transfer conflict that blocks approval, a
confined-space permit with isolation/SOP/competency blockers, and one clean
permit reaching READY FOR HUMAN APPROVAL — board locked at 25/75/75/100.
56 unit tests cover the rule engine, critical controls, conflict and
changeover evidence, structured checks and the seeded demo narrative itself.

## What we learned
Context is only useful when it changes a decision. The strongest demo is not
a chatbot answer; it is a visible blocker, its evidence, and the fix.

## What's next
Teamwork Graph enrichment for teams/approvers after demo-site validation,
Confluence SOP revision checks, and Marketplace listing.

## Bonus write-ups
- **Best Agents (Rovo):** the PermitGuard Rovo agent runs the same rule
  engine as the board through three read-only actions, routes project
  questions to find-conflicts and single-permit questions to check-permit or
  explain-blockers, quotes evidence and the next action, asks instead of
  guessing keys, surfaces truncated scans, and is prompt-constrained to never
  authorise work.
- **Best app with Atlassian MCP:** `rovo:mcp` exposes the three read-only
  tools with structured, agent-ready output (unique conflict pairs sorted
  hazardous-first, per-gate checks, next action) and a `skill.md` describing
  safe usage for third-party agents.

## Built with
Atlassian Forge, Forge UI Kit, Jira REST API, Rovo agent, Atlassian MCP
(`rovo:mcp`), Node.js.

## Try it out
- Installation link: [PASTE INSTALLATION LINK AFTER PRODUCTION SHARING]
- Demo video (public, under 5 minutes): [PASTE YOUTUBE URL AFTER UPLOAD]

## Judge testing (2 minutes)
1. Install from the installation link and open a **new, empty Jira project
   where you can create issues**.
2. Open **PermitGuard SIMOPS** and click **Load demo plant**.
3. Expected board: confined-space NOT READY 25, hot-work and fuel-transfer
   NOT READY 75 (hazardous SIMOPS pair on TK-101), routine pump inspection
   READY FOR HUMAN APPROVAL 100.
4. Open the hot-work demo issue shown on the board to see the same verdict in
   the issue panel.
5. Ask the PermitGuard Rovo agent: "Which permits in project `<PROJECT-KEY>`
   conflict?" and "Explain the blockers on `<HOT-WORK-ISSUE-KEY>`." Use the
   exact keys shown in your project.
