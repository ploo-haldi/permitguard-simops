# Demo video script — PermitGuard SIMOPS (under 5 minutes, core in first 3)

Record on the demo site after `forge install --demo-site`. English narration
or captions. Show the real app only; do not claim automatic authorisation.

## 0:00–0:25 — Problem
"Permit approvals fail when context is scattered: another crew in the same
area, isolation incomplete, an SOP superseded, competency expired.
PermitGuard brings that context into Jira before a human approver decides —
it never authorises work itself."

## 0:25–1:15 — One-click demo plant
Open the Jira project page → **PermitGuard SIMOPS** → **Load demo plant**.
Point at the badges and readiness chart: 3 not ready, 1 ready for human approval, worst permit first.
"Four permits, seeded relative to today so the demo never goes stale."

## 1:15–2:15 — The blockers, worst first
- Confined-space TK-102, NOT READY 25: isolation pending, SOP superseded,
  competency expired — each with evidence and a fix.
- Hot work vs fuel transfer on TK-101, both NOT READY 75: a hazardous
  SIMOPS pair overlapping in time and asset.
- Routine pump inspection, READY FOR HUMAN APPROVAL 100: "the strongest
  verdict PermitGuard ever gives — a competent human still decides."

## 2:15–3:00 — Issue panel
Open the hot-work issue. Show the PermitGuard panel with the same verdict,
evidence and fix inside the permit itself. Click **Refresh**.

## 3:00–4:00 — Rovo agent + MCP
Ask the PermitGuard Rovo agent: "Which permits in this project conflict?"
then "Explain the blockers on this permit." Note the same three actions
(`check-permit`, `find-conflicts`, `explain-blockers`) are exposed as MCP
tools for other agents, all read-only.

## 4:00–4:40 — How it works + honesty
"Forge UI Kit, Jira REST, and a deterministic rule engine — no Forge LLM
calls, so verdicts are transparent and reproducible. Critical controls are
checked per work type, closed permits are excluded, impossible dates are
rejected, and every blocker carries its evidence and next fix. Next:
Teamwork Graph approver context and Confluence SOP checks."

## Judge testing (also paste into Devpost)
Install from the installation link, open any Jira project, open
**PermitGuard SIMOPS**, click **Load demo plant**, then open a demo permit
issue panel. Ask the PermitGuard Rovo agent to check a permit or find
project conflicts. Expected board: confined-space NOT READY 25, hot-work
and fuel-transfer NOT READY 75, clean permit READY FOR HUMAN APPROVAL 100.

## Storyboard (shot list, target ±4:40)

| Time | Shot / action | On screen | Narration beat |
|---|---|---|---|
| 0:00–0:25 | Jira project, PermitGuard page closed | Project name only; no personal data | Problem + "never authorises work itself" |
| 0:25–0:45 | Open **PermitGuard SIMOPS**, click **Load demo plant** | Seeding completes | "Four permits, seeded relative to today" |
| 0:45–1:15 | Board wide shot, slow scroll | Badges, readiness chart, worst first | 3 not ready, 1 ready for human approval |
| 1:15–1:45 | Confined-space card | **NOT READY 25**, blockers + fixes | Isolation pending, SOP superseded, competency expired |
| 1:45–2:15 | Hot-work + fuel-transfer cards | Both **NOT READY 75**, TK-101 pair | Hazardous SIMOPS overlap in time and asset |
| 2:15–2:35 | Pump inspection card | **READY FOR HUMAN APPROVAL 100** | Strongest verdict; human still decides |
| 2:35–3:00 | Open hot-work issue, panel, **Refresh** | Same verdict inside the permit | Context where the approver already works |
| 3:00–3:35 | Rovo: "Which permits in this project conflict?" | Agent answer with evidence | Same actions as the board |
| 3:35–4:00 | Rovo: "Explain the blockers on this permit." | Blockers + next action | MCP tools named on caption |
| 4:00–4:40 | Board wide shot again | 25/75/75/100 readable | How it works + honesty + what's next |

## Pre-record checklist

- Demo site already seeded once and board verified **25 / 75 / 75 / 100**;
  re-seeding is idempotent, so a second click must not duplicate permits.
- Browser zoom/window sized so scores and verdicts are readable at 1080p.
- Notifications off; no token, email, or personal tabs visible.
- Rovo prompts typed in advance in a scratch note for paste, not typed live.
- If Rovo is slow: keep the question on screen, cut the wait in edit, and
  show the full answer — never fake an answer or retype one.
- Captions: burn in or upload English captions; check names/numbers
  (TK-101, TK-102, 25/75/75/100) against the board before publishing.

## YouTube metadata

**Title:** PermitGuard SIMOPS — SIMOPS permit checks inside Jira (Codegeist 2026)

**Description:** PermitGuard checks Jira permit-to-work issues for
simultaneous-operations conflicts, incomplete isolation, superseded SOPs,
expired competency and missing critical controls, then shows NOT READY /
READY WITH CAUTION / READY FOR HUMAN APPROVAL with evidence and fixes.
It never authorises work itself. Built with Atlassian Forge UI Kit, Jira
REST API, a Rovo agent and Atlassian MCP tools. Demo board: 25 / 75 / 75 / 100.
