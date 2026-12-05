# Terms of Use — PermitGuard SIMOPS

_Last updated: 6 December 2026_

By installing or using PermitGuard SIMOPS ("the app"), an Atlassian
Forge app for Jira, you agree to these terms.

## What the app does

The app reviews permit-to-work issues in Jira and reports
simultaneous-operations (SIMOPS) conflicts, readiness blockers,
evidence, and suggested fixes. It provides three read-only actions
(check permit, find conflicts, explain blockers) usable from the Jira
issue panel, the project page, a Rovo agent, and MCP clients.

## Decision support only — not a safety system

The app is **decision support only**. It never authorises work, never
approves a permit, and its strongest verdict is
`READY FOR HUMAN APPROVAL`. A competent human approver must always
decide whether work may start, following your organisation's
permit-to-work procedures and applicable law.

The app can only assess what is written in Jira issue descriptions, and
its project scan is capped at the 200 newest issues (it reports when
the scan is truncated). Missing, stale, or incorrect permit data will
produce incomplete or incorrect assessments. Do not rely on the app as
your sole SIMOPS or safety control.

## Demo seed

Clicking **Load demo plant** creates or refreshes four sample permit
issues (labelled `permitguard-demo`) in the current project. Use it in
a test project. You are responsible for deleting demo issues you no
longer want.

## Acceptable use

You must have the right to access the Jira data you assess with the
app. Do not use the app to access data you are not authorised to see,
to circumvent Atlassian or your organisation's access controls, or in
violation of applicable law or the Atlassian terms governing your site.

## Availability and changes

The app is provided as-is, without warranty of any kind, express or
implied, including fitness for a particular purpose. Features may
change or be discontinued. To the maximum extent permitted by law, the
app provider is not liable for indirect, incidental, or consequential
damages, or for decisions made in reliance on the app's output.

## Privacy

See [PRIVACY.md](PRIVACY.md). In short: the app stores no personal
data, has no external servers, and writes to Jira only when a user
clicks **Load demo plant**.

## Support

Support is provided through the app repository's issue tracker:
`https://github.com/ploo-haldi/permitguard-simops/issues` (placeholder — replace with the public
repository URL before distribution).

## Termination

You may stop using the app at any time by uninstalling it from your
Atlassian site. Sections on decision-support limits, warranty, and
liability survive termination.
