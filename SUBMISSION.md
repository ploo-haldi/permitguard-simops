# Devpost submission draft — PermitGuard SIMOPS

**Tagline:** The permit looked fine. The tank farm didn't. PermitGuard checks
the simultaneous-operations context around a Jira permit before a human
approver decides — and never authorises work itself.

**Category:** Apps for Specialized Industries
**Bonus prizes:** Best Agents – Rovo/Assignable agents; Best app with Atlassian MCP

## Inspiration
Permit-to-work approvals fail when context is scattered: another crew is
already working in the same area, isolation is incomplete, the SOP revision
changed, competency expired, or the one critical control for that work type
(gas test, rescue plan, fire watch) was never confirmed. Each permit looks
fine alone. The combination is what hurts people. PermitGuard brings that
context into Jira before a human approver decides.

## What it does
PermitGuard reads permit issues in Jira and checks simultaneous operations
(SIMOPS): hazardous permit pairs overlapping in time and area/asset (with
overlap duration and shared place as evidence), incomplete or unspecified
isolation/LOTO, type-specific critical controls (confined-space gas test +
rescue plan, hot-work fire watch, lift plan, dive plan, excavation shoring,
fuel-transfer bonding, chemical SDS, pressure-test exclusion zone), superseded SOPs,
expired competency, and missing location/window/person-in-charge. The issue
panel and project board show NOT READY, READY WITH CAUTION, or READY FOR
HUMAN APPROVAL with a readiness score, per-gate checks, evidence, fixes and
one clear next action. The board adds a readiness chart, worst permit first.
A Rovo agent explains blockers in plain language, and the same three actions
are exposed as MCP tools for other agents. PermitGuard never authorises work.

## How we built it
Atlassian Forge with UI Kit (Jira issue panel + project page, readiness
chart/progress/badges), Forge functions/resolvers, Jira REST API with cursor
pagination, a deterministic rule engine (25-pair SIMOPS matrix, alias-tolerant
ADF parsing including two-column tables, impossible-date rejection), a
`rovo:agent`, and a `rovo:mcp` module exposing `check-permit`,
`find-conflicts`, and `explain-blockers` with structured output (summary,
per-gate checks, conflict pairs, next action) plus a `skill.md` for
third-party agents. No Forge LLM API is called, so verdicts are transparent,
reproducible and free to run.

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
A complete demo plant seeds in one click (idempotent, dates relative to seed
time): a hot-work vs fuel-transfer conflict that blocks approval, a
confined-space permit with isolation/SOP/competency blockers, and one clean
permit reaching READY FOR HUMAN APPROVAL — board locked at 25/75/75/100.
46 unit tests cover the rule engine, critical controls, conflict evidence,
structured checks and the demo narrative.

## What we learned
Context is only useful when it changes a decision. The strongest demo is not
a chatbot answer; it is a visible blocker, its evidence, and the fix.

## What's next
Teamwork Graph enrichment for teams/approvers after demo-site validation,
Confluence SOP revision checks, and Marketplace listing.

## Bonus write-ups
- **Best Agents (Rovo):** the PermitGuard Rovo agent uses the same three
  actions as the board, explains blockers with quoted evidence and the next
  action, and is prompt-constrained to never authorise work.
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
1. Install from the installation link and open any Jira project.
2. Open **PermitGuard SIMOPS** and click **Load demo plant**.
3. Expected board: confined-space NOT READY 25, hot-work and fuel-transfer
   NOT READY 75 (hazardous SIMOPS pair on TK-101), routine pump inspection
   READY FOR HUMAN APPROVAL 100.
4. Open a demo permit issue to see the same verdict in the issue panel.
5. Ask the PermitGuard Rovo agent: "Which permits in this project conflict?"
   and "Explain the blockers on this permit."
