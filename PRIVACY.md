# Privacy Policy — PermitGuard SIMOPS

_Last updated: 6 December 2026_

PermitGuard SIMOPS ("the app") is an Atlassian Forge app for Jira that
reviews permit-to-work issues for simultaneous-operations (SIMOPS)
conflicts and readiness blockers. This policy describes what data the app
accesses and how it is handled.

## Data the app accesses

When you open the app on a Jira issue or project page, or when its
Rovo/MCP actions are invoked, the app reads Jira issue data in the
relevant project, limited to: issue key, summary, status, assignee,
labels, description, and project. Permit details (type, area, asset,
time window, isolation, SOP status, competency expiry, critical
controls) are parsed from the issue description text you or your team
wrote.

The app uses these Forge permission scopes:

- `read:jira-work` — read the permit issues described above.
- `write:jira-work` — used only for the demo seed described below.
- `read:jira-user` — identify the current user when seeding the demo,
  so sample permits can be assigned to the person who clicked.

## Data the app stores

**The app stores no personal data.** It has no database, no Forge
storage, no external servers, and no analytics or tracking. Assessments
are computed in memory inside Atlassian's Forge runtime and returned to
the Jira page, Rovo agent, or MCP client that asked for them. Nothing is
retained by the app between invocations, and no data is sent to any
third party.

Assignee names may be shown on the project board to users who already
have access to that Jira project. The Rovo/MCP action output omits
assignee names; it reports only whether a person in charge is assigned.

## Writes

The app is read-only except for one explicit action: clicking
**Load demo plant** on the project page creates (or refreshes) four
sample permit issues in that project, labelled `permitguard-demo`,
assigned to the clicking user where possible. The app never modifies
your real permit issues, never transitions issues, and never approves
or authorises work.

## Data retention and deletion

Because the app stores nothing, there is no app-held data to retain or
delete. Demo issues created by the seed are ordinary Jira issues in your
project; delete them in Jira at any time. Uninstalling the app removes
its access to your site.

## Children

The app is a workplace tool for Jira users and is not directed at
children.

## Changes

Material changes to this policy will be published in this file in the
app repository before they take effect.

## Contact / support

Support is provided through the app repository's issue tracker:
`https://github.com/ploo-haldi/permitguard-simops/issues` (placeholder — replace with the public
repository URL before distribution). Please do not include sensitive
permit details in public issue reports.
