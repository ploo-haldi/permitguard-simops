import test from 'node:test';
import assert from 'node:assert/strict';
import { assessBoard, assessPermit, parsePermit } from '../src/lib/rules.js';

const issue = (key, lines, assignee = { displayName: 'Ari' }) => ({
  key,
  fields: {
    summary: key,
    status: { name: 'To Do' },
    assignee,
    labels: ['permitguard-demo'],
    description: lines.join('\n'),
  },
});
const base = [
  'PermitType: hot-work', 'Area: Tank Farm A', 'Asset: TK-101',
  'Start: 2026-12-10T08:00:00Z', 'End: 2026-12-10T12:00:00Z',
  'Isolation: complete', 'SOP: SOP-HW-04', 'SOPStatus: current',
  'CompetencyExpiry: 2027-06-01', 'FireWatch: assigned',
];

test('hazardous SIMOPS pair blocks approval', () => {
  const a = parsePermit(issue('PG-1', base));
  const b = parsePermit(issue('PG-2', base.map((l) => l.replace('hot-work', 'fuel-transfer'))));
  const r = assessPermit(a, [b], new Date('2026-12-04T00:00:00Z'));
  assert.equal(r.verdict, 'NOT READY');
  assert.ok(r.blockers.some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
});

test('clean permit is ready for human approval, never auto-authorised', () => {
  const a = parsePermit(issue('PG-1', base));
  const r = assessPermit(a, [], new Date('2026-12-04T00:00:00Z'));
  assert.equal(r.verdict, 'READY FOR HUMAN APPROVAL');
  assert.match(r.disclaimer, /never authorises/);
});

test('incomplete isolation, superseded SOP and expired competency block', () => {
  const lines = base.map((l) => l
    .replace('Isolation: complete', 'Isolation: pending')
    .replace('SOPStatus: current', 'SOPStatus: superseded')
    .replace('2027-06-01', '2025-01-01'));
  const r = assessPermit(parsePermit(issue('PG-3', lines)), [], new Date('2026-12-04T00:00:00Z'));
  assert.deepEqual(r.blockers.map((b) => b.code).sort(),
    ['COMPETENCY_EXPIRED', 'ISOLATION_INCOMPLETE', 'SOP_SUPERSEDED']);
});

const NOW = new Date('2026-12-04T00:00:00Z');
const swap = (lines, from, to) => lines.map((l) => l.replace(from, to));

test('missing isolation blocks instead of passing silently', () => {
  const lines = base.filter((l) => !l.startsWith('Isolation:'));
  const r = assessPermit(parsePermit(issue('PG-4', lines)), [], NOW);
  assert.equal(r.verdict, 'NOT READY');
  assert.ok(r.blockers.some((x) => x.code === 'ISOLATION_UNSPECIFIED'));
});

test('isolation not-required is accepted, warned on hot work', () => {
  const r = assessPermit(parsePermit(issue('PG-5', swap(base, 'Isolation: complete', 'Isolation: not required'))), [], NOW);
  assert.equal(r.verdict, 'READY WITH CAUTION');
  assert.ok(!r.blockers.some((x) => x.code.startsWith('ISOLATION')));
});

test('permit type with spaces normalises into the SIMOPS matrix', () => {
  const a = parsePermit(issue('PG-6', swap(base, 'hot-work', 'Hot Work')));
  const b = parsePermit(issue('PG-7', swap(base, 'hot-work', 'Fuel Transfer')));
  const r = assessPermit(a, [b], NOW);
  assert.ok(r.blockers.some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
});

test('invalid and past windows are flagged', () => {
  const bad = assessPermit(parsePermit(issue('PG-8', swap(base, 'End: 2026-12-10T12:00:00Z', 'End: 2026-12-10T07:00:00Z'))), [], NOW);
  assert.ok(bad.blockers.some((x) => x.code === 'INVALID_WINDOW'));
  const past = assessPermit(parsePermit(issue('PG-9', swap(swap(base, '2026-12-10T08', '2026-11-10T08'), '2026-12-10T12', '2026-11-10T12'))), [], NOW);
  assert.ok(past.warnings.some((x) => x.code === 'WINDOW_IN_PAST'));
});

test('competency expiring inside the window blocks', () => {
  const r = assessPermit(parsePermit(issue('PG-10', swap(base, '2027-06-01', '2026-12-10T10:00:00Z'))), [], NOW);
  assert.ok(r.blockers.some((x) => x.code === 'COMPETENCY_EXPIRES_IN_WINDOW'));
});

test('unknown type, missing SOP and missing competency warn', () => {
  const lines = base.filter((l) => !l.startsWith('SOP') && !l.startsWith('CompetencyExpiry'));
  const r = assessPermit(parsePermit(issue('PG-11', swap(lines, 'hot-work', 'underwater basket weaving'))), [], NOW);
  assert.deepEqual(r.warnings.map((w) => w.code).sort(),
    ['COMPETENCY_UNSPECIFIED', 'SOP_UNSPECIFIED', 'UNKNOWN_PERMIT_TYPE']);
});

test('non-overlapping or different-area permits do not conflict', () => {
  const a = parsePermit(issue('PG-12', base));
  const later = parsePermit(issue('PG-13', swap(swap(swap(base, 'hot-work', 'fuel-transfer'), 'T08:00', 'T14:00'), 'T12:00', 'T18:00')));
  const elsewhere = parsePermit(issue('PG-14', swap(swap(swap(base, 'hot-work', 'fuel-transfer'), 'Tank Farm A', 'Tank Farm Z'), 'TK-101', 'TK-999')));
  const r = assessPermit(a, [later, elsewhere], NOW);
  assert.equal(r.conflicts.length, 0);
  assert.equal(r.verdict, 'READY FOR HUMAN APPROVAL');
});

test('ADF description with split text nodes still parses', () => {
  const adf = {
    type: 'doc', version: 1,
    content: base.map((line) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line.slice(0, 5) }, { type: 'text', text: line.slice(5) }],
    })),
  };
  const p = parsePermit({ key: 'PG-15', fields: { summary: 'x', assignee: { displayName: 'Ari' }, labels: [], description: adf } });
  assert.equal(p.permitType, 'hot-work');
  assert.equal(p.asset, 'TK-101');
  assert.equal(p.isPermit, true);
});

test('board ignores non-permit issues and sorts worst first', () => {
  const permit = parsePermit(issue('PG-16', swap(base, 'Isolation: complete', 'Isolation: pending')));
  const clean = parsePermit(issue('PG-17', base));
  const ordinary = parsePermit({ key: 'PG-18', fields: { summary: 'Fix login bug', labels: [], description: 'Just a bug.' } });
  const board = assessBoard([clean, ordinary, permit], NOW);
  assert.deepEqual(board.map((x) => x.permit.key), ['PG-16', 'PG-17']);
});

test('closed permits neither block others nor appear on the board', () => {
  const a = parsePermit(issue('PG-20', base));
  const done = parsePermit({
    ...issue('PG-21', swap(base, 'hot-work', 'fuel-transfer')),
    fields: { ...issue('PG-21', base).fields, status: { name: 'Done', statusCategory: { key: 'done' } } },
  });
  const r = assessPermit(a, [done], NOW);
  assert.equal(r.conflicts.length, 0);
  assert.equal(r.verdict, 'READY FOR HUMAN APPROVAL');
  assert.equal(assessPermit(done, [a], NOW).verdict, 'CLOSED');
  assert.deepEqual(assessBoard([a, done], NOW).map((x) => x.permit.key), ['PG-20']);
});

test('non-permit issue is reported as not a permit, not scored as one', () => {
  const bug = parsePermit({ key: 'PG-22', fields: { summary: 'Fix login', labels: [], description: 'Just a bug.' } });
  const r = assessPermit(bug, [], NOW);
  assert.equal(r.verdict, 'NOT A PERMIT');
  assert.equal(r.blockers[0].code, 'NOT_A_PERMIT');
});

test('type aliases and isolation/SOP synonyms are understood', () => {
  const a = parsePermit(issue('PG-23', swap(swap(base, 'hot-work', 'CSE'), 'Isolation: complete', 'Isolation: verified')));
  const b = parsePermit(issue('PG-24', swap(base, 'hot-work', 'fueling')));
  assert.equal(a.permitType, 'confined-space');
  const r = assessPermit(a, [b], NOW);
  assert.ok(r.blockers.some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
  assert.ok(!r.blockers.some((x) => x.code.startsWith('ISOLATION')));
  const na = assessPermit(parsePermit(issue('PG-25', swap(base, 'Isolation: complete', 'Isolation: N/A'))), [], NOW);
  assert.equal(na.verdict, 'READY WITH CAUTION');
});

test('dead SOP synonyms block and unverified SOP status warns', () => {
  const obsolete = assessPermit(parsePermit(issue('PG-26', swap(base, 'SOPStatus: current', 'SOPStatus: obsolete'))), [], NOW);
  assert.ok(obsolete.blockers.some((x) => x.code === 'SOP_SUPERSEDED'));
  const noStatus = assessPermit(parsePermit(issue('PG-27', base.filter((l) => !l.startsWith('SOPStatus')))), [], NOW);
  assert.ok(noStatus.warnings.some((x) => x.code === 'SOP_STATUS_UNVERIFIED'));
});

test('date-only competency expiry is valid through that day', () => {
  const r = assessPermit(parsePermit(issue('PG-28', swap(base, '2027-06-01', '2026-12-10'))), [], NOW);
  assert.ok(!r.blockers.some((x) => x.code.startsWith('COMPETENCY')));
  const before = assessPermit(parsePermit(issue('PG-29', swap(base, '2027-06-01', '2026-12-09'))), [], NOW);
  assert.ok(before.blockers.some((x) => x.code === 'COMPETENCY_EXPIRES_BEFORE_WINDOW'));
});

test('markdown bullets/bold and loose area spacing still parse and match', () => {
  const fancy = base.map((l) => `- **${l.split(':')[0]}:** ${l.split(':').slice(1).join(':').trim()}`);
  const a = parsePermit(issue('PG-30', fancy));
  assert.equal(a.permitType, 'hot-work');
  assert.equal(a.isPermit, true);
  const b = parsePermit(issue('PG-31', swap(swap(base, 'hot-work', 'fuel-transfer'), 'Tank Farm A', 'tank  farm a')));
  assert.ok(assessPermit(a, [b], NOW).blockers.some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
});

test('excavation vs electrical is hazardous; started and long windows warn', () => {
  const dig = parsePermit(issue('PG-32', swap(base, 'hot-work', 'excavation')));
  const elec = parsePermit(issue('PG-33', swap(base, 'hot-work', 'electrical work')));
  assert.ok(assessPermit(dig, [elec], NOW).blockers.some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
  const started = assessPermit(parsePermit(issue('PG-34', base)), [], new Date('2026-12-10T09:00:00Z'));
  assert.ok(started.warnings.some((x) => x.code === 'WINDOW_ALREADY_STARTED'));
  const long = assessPermit(parsePermit(issue('PG-35', swap(base, 'End: 2026-12-10T12:00:00Z', 'End: 2027-01-10T12:00:00Z'))), [], NOW);
  assert.ok(long.warnings.some((x) => x.code === 'WINDOW_UNUSUALLY_LONG'));
});

test('spaced field names, notes and trailing punctuation still parse', () => {
  const lines = [
    'Permit Type: Hot Work (welding).', 'Location: Tank Farm A', 'Equipment: TK101',
    'Start Time: 2026-12-10T08:00:00Z', 'End Time: 2026-12-10T12:00:00Z',
    'LOTO: complete (verified by Ari)', 'SOP: SOP-HW-04', 'SOP Status: current.',
    'Competency Expiry: 2027-06-01', 'Fire Watch: assigned',
  ];
  const a = parsePermit(issue('PG-36', lines));
  assert.equal(a.isPermit, true);
  assert.equal(a.permitType, 'hot-work');
  const b = parsePermit(issue('PG-37', swap(base, 'hot-work', 'fuel-transfer')));
  const r = assessPermit(a, [b], NOW);
  assert.ok(r.blockers.some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
  assert.ok(!r.blockers.some((x) => x.code.startsWith('ISOLATION')));
  assert.ok(!r.warnings.some((x) => x.code.startsWith('SOP')));
});

test('ADF two-column table parses as permit data', () => {
  const adf = {
    type: 'doc', version: 1,
    content: [{
      type: 'table',
      content: base.map((line) => {
        const [k, ...rest] = line.split(':');
        const cell = (text) => ({
          type: 'tableCell',
          content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
        });
        return { type: 'tableRow', content: [cell(k), cell(rest.join(':').trim())] };
      }),
    }],
  };
  const p = parsePermit({ key: 'PG-38', fields: { summary: 'x', assignee: { displayName: 'Ari' }, labels: [], description: adf } });
  assert.equal(p.isPermit, true);
  assert.equal(p.permitType, 'hot-work');
  assert.equal(assessPermit(p, [], NOW).verdict, 'READY FOR HUMAN APPROVAL');
});

test('impossible calendar dates are rejected, not rolled over', () => {
  const badWindow = assessPermit(parsePermit(issue('PG-39',
    swap(base, 'Start: 2026-12-10T08:00:00Z', 'Start: 2026-02-31T08:00:00Z'))), [], NOW);
  assert.ok(badWindow.blockers.some((x) => x.code === 'MISSING_WINDOW'));
  const badExpiry = assessPermit(parsePermit(issue('PG-40', swap(base, '2027-06-01', '2027-02-31'))), [], NOW);
  assert.ok(badExpiry.warnings.some((x) => x.code === 'COMPETENCY_UNSPECIFIED'));
});

test('timezone-less window warns; placeholder location does not match', () => {
  const naive = swap(swap(base, 'T08:00:00Z', 'T08:00:00'), 'T12:00:00Z', 'T12:00:00');
  const r = assessPermit(parsePermit(issue('PG-41', naive)), [], NOW);
  assert.ok(r.warnings.some((x) => x.code === 'WINDOW_TIMEZONE_UNSPECIFIED'));
  const tbd = (key, type) => parsePermit(issue(key,
    swap(swap(swap(base, 'hot-work', type), 'Tank Farm A', 'TBD'), 'TK-101', 'TBD')));
  const r2 = assessPermit(tbd('PG-42', 'hot-work'), [tbd('PG-43', 'fuel-transfer')], NOW);
  assert.equal(r2.conflicts.length, 0);
  assert.ok(r2.blockers.some((x) => x.code === 'MISSING_LOCATION'));
});

test('held permit warns and rejected permit is closed', () => {
  const held = parsePermit({
    ...issue('PG-44', base),
    fields: { ...issue('PG-44', base).fields, status: { name: 'On Hold' } },
  });
  const r = assessPermit(held, [], NOW);
  assert.equal(r.verdict, 'READY WITH CAUTION');
  assert.ok(r.warnings.some((x) => x.code === 'PERMIT_ON_HOLD'));
  const rejected = parsePermit({
    ...issue('PG-45', swap(base, 'hot-work', 'fuel-transfer')),
    fields: { ...issue('PG-45', base).fields, status: { name: 'Rejected' } },
  });
  assert.equal(assessPermit(rejected, [], NOW).verdict, 'CLOSED');
  assert.equal(assessPermit(parsePermit(issue('PG-46', base)), [rejected], NOW).conflicts.length, 0);
});

test('diving vs electrical blocks; duplicate others counted once', () => {
  const dive = parsePermit(issue('PG-47', swap(base, 'hot-work', 'diving')));
  const elec = parsePermit(issue('PG-48', swap(base, 'hot-work', 'electrical')));
  const r = assessPermit(dive, [elec, elec], NOW);
  assert.equal(r.blockers.filter((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR').length, 1);
  assert.deepEqual(r.conflicts, ['PG-48']);
});

test('demo plant narrative stays locked: 25 / 75 / 75 / 100', () => {
  const demo = (key, type, area, asset, isolation, sopStatus, expiry, controls = []) => parsePermit(issue(key, [
    `PermitType: ${type}`, `Area: ${area}`, `Asset: ${asset}`,
    'Start: 2026-12-10T08:00:00Z', 'End: 2026-12-10T12:00:00Z',
    `Isolation: ${isolation}`, 'SOP: SOP-DEMO-01', `SOPStatus: ${sopStatus}`,
    `CompetencyExpiry: ${expiry}`, ...controls,
  ]));
  const board = assessBoard([
    demo('PG-1', 'hot-work', 'Tank Farm A', 'TK-101', 'complete', 'current', '2027-06-01', ['FireWatch: assigned']),
    demo('PG-2', 'fuel-transfer', 'Tank Farm A', 'TK-101', 'complete', 'current', '2027-06-01', ['Bonding: verified']),
    demo('PG-3', 'confined-space', 'Tank Farm B', 'TK-102', 'pending', 'superseded', '2025-01-01', ['GasTest: passed', 'RescuePlan: in-place']),
    demo('PG-4', 'general', 'Pump House', 'P-201', 'not-required', 'current', '2027-06-01'),
  ], NOW);
  assert.deepEqual(board.map((x) => [x.permit.key, x.verdict, x.score]), [
    ['PG-3', 'NOT READY', 25],
    ['PG-1', 'NOT READY', 75],
    ['PG-2', 'NOT READY', 75],
    ['PG-4', 'READY FOR HUMAN APPROVAL', 100],
  ]);
});

test('critical controls block: confined-space gas test + rescue, hot-work fire watch', () => {
  const cse = assessPermit(parsePermit(issue('PG-50', swap(base, 'hot-work', 'confined-space'))), [], NOW);
  assert.ok(cse.blockers.some((x) => x.code === 'CRITICAL_CONTROL_GAS_TEST'));
  assert.ok(cse.blockers.some((x) => x.code === 'CRITICAL_CONTROL_RESCUE_PLAN'));
  assert.equal(cse.checks.criticalControls, 'block');
  const noWatch = assessPermit(parsePermit(issue('PG-51',
    base.filter((l) => !l.startsWith('FireWatch')))), [], NOW);
  assert.equal(noWatch.verdict, 'NOT READY');
  assert.ok(noWatch.blockers.some((x) => x.code === 'CRITICAL_CONTROL_FIRE_WATCH'));
  const lift = assessPermit(parsePermit(issue('PG-52', swap(base, 'hot-work', 'lifting'))), [], NOW);
  assert.ok(lift.blockers.some((x) => x.code === 'CRITICAL_CONTROL_LIFT_PLAN'));
});

test('conflict details carry overlap, shared place, checks and next action', () => {
  const a = parsePermit(issue('PG-53', base));
  const b = parsePermit(issue('PG-54', swap(swap(base, 'hot-work', 'fuel-transfer'), 'T08:00', 'T10:00')));
  const r = assessPermit(a, [b], NOW);
  assert.equal(r.conflictDetails[0].hazardous, true);
  assert.equal(r.conflictDetails[0].overlapMinutes, 120);
  assert.match(r.conflictDetails[0].shared, /Tank Farm A/);
  assert.match(r.conflictDetails[0].shared, /TK-101/);
  assert.equal(r.checks.simops, 'block');
  assert.equal(r.checks.isolation, 'pass');
  assert.match(r.nextAction, /Reschedule|SIMOPS review/);
  assert.match(r.summary, /NOT READY \(75\/100\)/);
  const clean = assessPermit(a, [], NOW);
  assert.deepEqual(Object.values(clean.checks), Array(9).fill('pass'));
  assert.match(clean.nextAction, /human approver/);
});

test('pending-suffixed statuses never pass as confirmed', () => {
  const iso = assessPermit(parsePermit(issue('PG-60',
    swap(base, 'Isolation: complete', 'Isolation: complete-pending-verification'))), [], NOW);
  assert.ok(iso.blockers.some((x) => x.code === 'ISOLATION_INCOMPLETE'));
  const watch = assessPermit(parsePermit(issue('PG-61',
    swap(base, 'FireWatch: assigned', 'FireWatch: assigned-pending'))), [], NOW);
  assert.ok(watch.blockers.some((x) => x.code === 'CRITICAL_CONTROL_FIRE_WATCH'));
  const sop = assessPermit(parsePermit(issue('PG-62',
    swap(base, 'SOPStatus: current', 'SOPStatus: current-rev-superseded'))), [], NOW);
  assert.ok(sop.blockers.some((x) => x.code === 'SOP_SUPERSEDED'));
  const sopTbd = assessPermit(parsePermit(issue('PG-63',
    swap(base, 'SOP: SOP-HW-04', 'SOP: TBD'))), [], NOW);
  assert.ok(sopTbd.warnings.some((x) => x.code === 'SOP_UNSPECIFIED'));
});

test('combined hazardous types on one permit block; all controls apply', () => {
  const combo = parsePermit(issue('PG-64',
    swap(base, 'PermitType: hot-work', 'PermitType: hot-work / fuel-transfer')));
  assert.deepEqual(combo.permitTypes, ['hot-work', 'fuel-transfer']);
  const r = assessPermit(combo, [], NOW);
  assert.equal(r.verdict, 'NOT READY');
  assert.ok(r.blockers.some((x) => x.code === 'SIMOPS_HAZARDOUS_COMBINATION'));
  const cseHot = assessPermit(parsePermit(issue('PG-65',
    swap(base, 'PermitType: hot-work', 'PermitType: confined-space + hot-work'))), [], NOW);
  assert.ok(cseHot.blockers.some((x) => x.code === 'CRITICAL_CONTROL_GAS_TEST'));
  assert.ok(!cseHot.blockers.some((x) => x.code === 'CRITICAL_CONTROL_FIRE_WATCH'));
});

test('status whitespace, quoted values, area qualifier and invalid other window', () => {
  const done = parsePermit({
    ...issue('PG-66', base),
    fields: { ...issue('PG-66', base).fields, status: { name: ' Done ' } },
  });
  assert.equal(assessPermit(done, [], NOW).verdict, 'CLOSED');
  const quoted = parsePermit(issue('PG-67', swap(base, 'hot-work', '"hot-work"')));
  assert.equal(quoted.permitType, 'hot-work');
  const north = parsePermit(issue('PG-68', swap(base, 'Tank Farm A', 'Tank Farm A (north)')));
  const fuel = parsePermit(issue('PG-69',
    swap(swap(base, 'hot-work', 'fuel-transfer'), 'TK-101', 'TK-999')));
  assert.ok(assessPermit(north, [fuel], NOW).blockers
    .some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
  const inverted = parsePermit(issue('PG-70',
    swap(swap(swap(base, 'hot-work', 'fuel-transfer'), 'T08:00', 'T12:00'),
      'End: 2026-12-10T12', 'End: 2026-12-10T08')));
  const wide = parsePermit(issue('PG-71', swap(swap(base, 'T08:00', 'T07:00'), 'T12:00', 'T13:00')));
  assert.equal(assessPermit(wide, [inverted], NOW).conflicts.length, 0);
});

test('label-only permit without a type warns instead of defaulting clean', () => {
  const labelOnly = parsePermit(issue('PG-72', base.slice(1)));
  const r = assessPermit(labelOnly, [], NOW);
  assert.equal(r.verdict, 'READY WITH CAUTION');
  assert.ok(r.warnings.some((x) => x.code === 'UNKNOWN_PERMIT_TYPE'));
  assert.equal(r.checks.status, 'pass');
  const held = assessPermit(parsePermit({
    ...issue('PG-73', base),
    fields: { ...issue('PG-73', base).fields, status: { name: 'On  Hold' } },
  }), [], NOW);
  assert.equal(held.checks.status, 'warn');
});

test('negative parenthetical notes veto a confirmed-looking status', () => {
  const iso = assessPermit(parsePermit(issue('PG-80',
    swap(base, 'Isolation: complete', 'Isolation: complete (pending verification)'))), [], NOW);
  assert.ok(iso.blockers.some((x) => x.code === 'ISOLATION_INCOMPLETE'));
  const watch = assessPermit(parsePermit(issue('PG-81',
    swap(base, 'FireWatch: assigned', 'FireWatch: assigned (pending)'))), [], NOW);
  assert.ok(watch.blockers.some((x) => x.code === 'CRITICAL_CONTROL_FIRE_WATCH'));
  const sop = assessPermit(parsePermit(issue('PG-82',
    swap(base, 'SOPStatus: current', 'SOPStatus: current (superseded)'))), [], NOW);
  assert.ok(sop.blockers.some((x) => x.code === 'SOP_SUPERSEDED'));
  const na = assessPermit(parsePermit(issue('PG-83',
    swap(base, 'Isolation: complete', 'Isolation: not-required-pending'))), [], NOW);
  assert.ok(na.blockers.some((x) => x.code === 'ISOLATION_INCOMPLETE'));
  // Benign notes still parse clean.
  const benign = assessPermit(parsePermit(issue('PG-84',
    swap(base, 'Isolation: complete', 'Isolation: complete (verified by Ari)'))), [], NOW);
  assert.equal(benign.verdict, 'READY FOR HUMAN APPROVAL');
});

test('appended correction line wins over the stale original', () => {
  const corrected = assessPermit(parsePermit(issue('PG-85',
    [...swap(base, 'Isolation: complete', 'Isolation: pending'), 'Isolation: complete'])), [], NOW);
  assert.equal(corrected.verdict, 'READY FOR HUMAN APPROVAL');
  const regressed = assessPermit(parsePermit(issue('PG-86',
    [...base, 'Isolation: pending'])), [], NOW);
  assert.ok(regressed.blockers.some((x) => x.code === 'ISOLATION_INCOMPLETE'));
});

test('awaiting/unconfirmed statuses never pass; confirmed synonyms do', () => {
  const note = assessPermit(parsePermit(issue('PG-90',
    swap(base, 'Isolation: complete', 'Isolation: complete (awaiting verification)'))), [], NOW);
  assert.ok(note.blockers.some((x) => x.code === 'ISOLATION_INCOMPLETE'));
  const suffix = assessPermit(parsePermit(issue('PG-91',
    swap(base, 'FireWatch: assigned', 'FireWatch: assigned-awaiting-confirmation'))), [], NOW);
  assert.ok(suffix.blockers.some((x) => x.code === 'CRITICAL_CONTROL_FIRE_WATCH'));
  const unconf = assessPermit(parsePermit(issue('PG-92',
    swap(base, 'Isolation: complete', 'Isolation: verified-unconfirmed'))), [], NOW);
  assert.ok(unconf.blockers.some((x) => x.code === 'ISOLATION_INCOMPLETE'));
  const synonyms = assessPermit(parsePermit(issue('PG-93',
    swap(swap(swap(base, 'FireWatch: assigned', 'FireWatch: confirmed'),
      'Isolation: complete', 'Isolation: applied'),
      'SOPStatus: current', 'SOPStatus: latest'))), [], NOW);
  assert.equal(synonyms.verdict, 'READY FOR HUMAN APPROVAL');
});

test('hyphen keys, equals signs, one-liner and work-type spellings parse', () => {
  const hyphen = assessPermit(parsePermit(issue('PG-94', base.map((l) => l
    .replace('PermitType', 'Permit-Type').replace('SOPStatus', 'SOP-Status')
    .replace('FireWatch', 'Fire-Watch').replace('CompetencyExpiry', 'Competency-Expiry')))), [], NOW);
  assert.equal(hyphen.verdict, 'READY FOR HUMAN APPROVAL');
  const equals = assessPermit(parsePermit(issue('PG-95',
    base.map((l) => l.replace(': ', ' = ')))), [], NOW);
  assert.equal(equals.verdict, 'READY FOR HUMAN APPROVAL');
  const oneLine = assessPermit(parsePermit(issue('PG-96', [base.join('; ')])), [], NOW);
  assert.equal(oneLine.verdict, 'READY FOR HUMAN APPROVAL');
  const workType = parsePermit(issue('PG-97', swap(base, 'PermitType: hot-work', 'Work Type: hot-work')));
  assert.equal(workType.permitType, 'hot-work');
  assert.equal(assessPermit(workType, [], NOW).verdict, 'READY FOR HUMAN APPROVAL');
});

test('impossible slash/month-name dates rejected; electrical-fuel hazardous; area direction matches', () => {
  const slash = assessPermit(parsePermit(issue('PG-98',
    swap(base, 'Start: 2026-12-10T08:00:00Z', 'Start: 2026/02/31 08:00'))), [], NOW);
  assert.ok(slash.blockers.some((x) => x.code === 'MISSING_WINDOW'));
  const dmon = assessPermit(parsePermit(issue('PG-99',
    swap(base, 'Start: 2026-12-10T08:00:00Z', 'Start: 31 Feb 2026 08:00 UTC'))), [], NOW);
  assert.ok(dmon.blockers.some((x) => x.code === 'MISSING_WINDOW'));
  const fuel = parsePermit(issue('PG-100',
    [...swap(base, 'hot-work', 'fuel-transfer'), 'Bonding: verified']));
  const elec = parsePermit(issue('PG-101', swap(base, 'hot-work', 'electrical')));
  const r = assessPermit(fuel, [elec], NOW);
  assert.ok(r.blockers.some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
  assert.deepEqual(r.conflictDetails[0].permitTypes, ['electrical']);
  const north = parsePermit(issue('PG-102',
    swap(swap(base, 'Tank Farm A', 'Tank Farm A north'), 'TK-101', 'TK-999')));
  assert.ok(assessPermit(fuel, [north], NOW).blockers
    .some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
  const noName = parsePermit({ key: 'PG-103', fields: {
    summary: 'x', status: { name: 'To Do' }, assignee: { accountId: 'abc' },
    labels: [], description: base.join('\n') } });
  assert.equal(assessPermit(noName, [], NOW).verdict, 'READY FOR HUMAN APPROVAL');
  const dig = assessPermit(parsePermit(issue('PG-104', swap(base, 'hot-work', 'excavation'))), [], NOW);
  assert.ok(dig.blockers.some((x) => x.code === 'CRITICAL_CONTROL_SHORING_PLAN'));
});

test('slash compound labels and numbered lines parse; area label hides no pair', () => {
  const a = parsePermit(issue('PG-110',
    swap(swap(base, 'Area: Tank Farm A', 'Area/Location: Tank Farm A'), 'TK-101', 'TK-999')));
  const fuel = parsePermit(issue('PG-111', swap(base, 'hot-work', 'fuel-transfer')));
  assert.equal(a.area, 'Tank Farm A');
  assert.ok(assessPermit(a, [fuel], NOW).blockers
    .some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
  const slash = assessPermit(parsePermit(issue('PG-112',
    swap(base, 'Isolation: complete', 'Isolation/LOTO: complete'))), [], NOW);
  assert.equal(slash.verdict, 'READY FOR HUMAN APPROVAL');
  const oneLine = assessPermit(parsePermit(issue('PG-113',
    [swap(base, 'Isolation: complete', 'Isolation/LOTO: complete').join('; ')])), [], NOW);
  assert.equal(oneLine.verdict, 'READY FOR HUMAN APPROVAL');
  const numbered = assessPermit(parsePermit(issue('PG-114',
    base.map((l, i) => `${i + 1}. ${l}`))), [], NOW);
  assert.equal(numbered.verdict, 'READY FOR HUMAN APPROVAL');
  const bonding = assessPermit(parsePermit(issue('PG-115',
    [...swap(base, 'hot-work', 'fuel-transfer'), 'Bonding/Earthing: verified'])), [], NOW);
  assert.equal(bonding.verdict, 'READY FOR HUMAN APPROVAL');
});

test('partial/except/provisional/retest never pass as confirmed', () => {
  const partial = assessPermit(parsePermit(issue('PG-120',
    swap(base, 'Isolation: complete', 'Isolation: complete (partial)'))), [], NOW);
  assert.ok(partial.blockers.some((x) => x.code === 'ISOLATION_INCOMPLETE'));
  const except = assessPermit(parsePermit(issue('PG-121',
    swap(base, 'Isolation: complete', 'Isolation: complete except bonding'))), [], NOW);
  assert.ok(except.blockers.some((x) => x.code === 'ISOLATION_INCOMPLETE'));
  const provisional = assessPermit(parsePermit(issue('PG-122',
    swap(base, 'SOPStatus: current', 'SOPStatus: current (provisional)'))), [], NOW);
  assert.ok(provisional.warnings.some((x) => x.code === 'SOP_STATUS_UNVERIFIED'));
  const retest = assessPermit(parsePermit(issue('PG-123',
    [...swap(base, 'hot-work', 'confined-space'),
      'GasTest: passed - retest required', 'RescuePlan: in-place'])), [], NOW);
  assert.ok(retest.blockers.some((x) => x.code === 'CRITICAL_CONTROL_GAS_TEST'));
});

test('dead SOP token in the SOP reference itself blocks', () => {
  const noStatus = base.filter((l) => !l.startsWith('SOPStatus'));
  const noted = assessPermit(parsePermit(issue('PG-130',
    swap(noStatus, 'SOP: SOP-HW-04', 'SOP: SOP-HW-04 (superseded)'))), [], NOW);
  assert.ok(noted.blockers.some((x) => x.code === 'SOP_SUPERSEDED'));
  const bare = assessPermit(parsePermit(issue('PG-131',
    swap(noStatus, 'SOP: SOP-HW-04', 'SOP: superseded'))), [], NOW);
  assert.ok(bare.blockers.some((x) => x.code === 'SOP_SUPERSEDED'));
});

test('operations suffix and type aliases reach the SIMOPS matrix', () => {
  const fuelOps = parsePermit(issue('PG-140',
    [...swap(base, 'hot-work', 'fuel transfer operations'), 'Bonding: verified']));
  assert.equal(fuelOps.permitType, 'fuel-transfer');
  assert.ok(assessPermit(parsePermit(issue('PG-141', base)), [fuelOps], NOW).blockers
    .some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
  const elec = parsePermit(issue('PG-142', swap(base, 'hot-work', 'electrical isolation')));
  assert.equal(elec.permitType, 'electrical');
  const hydro = parsePermit(issue('PG-143', swap(base, 'hot-work', 'hydrostatic test')));
  assert.equal(hydro.permitType, 'pressure-testing');
  const crane = parsePermit(issue('PG-144', swap(base, 'hot-work', 'crane operation')));
  assert.equal(crane.permitType, 'lifting');
});

test('status separator suffixes close/hold; pending suffix stays open', () => {
  const withStatus = (key, lines, name) => parsePermit({
    ...issue(key, lines),
    fields: { ...issue(key, lines).fields, status: { name } },
  });
  assert.equal(assessPermit(withStatus('PG-150', base, 'Closed - Duplicate'), [], NOW).verdict, 'CLOSED');
  assert.equal(assessPermit(withStatus('PG-151', base, 'Done (verified)'), [], NOW).verdict, 'CLOSED');
  const held = assessPermit(withStatus('PG-152', base, 'On Hold - parts'), [], NOW);
  assert.ok(held.warnings.some((x) => x.code === 'PERMIT_ON_HOLD'));
  const pendingQa = withStatus('PG-153', swap(base, 'hot-work', 'fuel-transfer'), 'Completed - pending QA');
  assert.equal(pendingQa.isClosed, false);
  assert.ok(assessPermit(parsePermit(issue('PG-154', base)), [pendingQa], NOW).blockers
    .some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
});

test('crew synonyms confirm isolation, SOP and scoped critical controls', () => {
  for (const iso of ['lockout/tagout applied', 'LOTO in place']) {
    const r = assessPermit(parsePermit(issue('PG-160',
      swap(base, 'Isolation: complete', `Isolation: ${iso}`))), [], NOW);
    assert.equal(r.verdict, 'READY FOR HUMAN APPROVAL', iso);
  }
  // Not-required on hot work is accepted as a status but warned, not clean.
  for (const iso of ['none required', 'not needed']) {
    const r = assessPermit(parsePermit(issue('PG-160',
      swap(base, 'Isolation: complete', `Isolation: ${iso}`))), [], NOW);
    assert.equal(r.verdict, 'READY WITH CAUTION', iso);
    assert.ok(r.warnings.some((x) => x.code === 'ISOLATION_NOT_REQUIRED_HIGH_RISK'), iso);
  }
  for (const sop of ['in effect', 'up to date']) {
    const r = assessPermit(parsePermit(issue('PG-161',
      swap(base, 'SOPStatus: current', `SOPStatus: ${sop}`))), [], NOW);
    assert.equal(r.verdict, 'READY FOR HUMAN APPROVAL', sop);
  }
  const cse = assessPermit(parsePermit(issue('PG-162',
    [...swap(base, 'hot-work', 'confined-space'), 'GasTest: clear', 'RescuePlan: documented'])), [], NOW);
  assert.equal(cse.verdict, 'READY FOR HUMAN APPROVAL');
  // "clear" is scoped to the gas test; it never confirms a fire watch.
  const watch = assessPermit(parsePermit(issue('PG-163',
    swap(base, 'FireWatch: assigned', 'FireWatch: clear'))), [], NOW);
  assert.ok(watch.blockers.some((x) => x.code === 'CRITICAL_CONTROL_FIRE_WATCH'));
  const sds = assessPermit(parsePermit(issue('PG-164',
    [...swap(base, 'hot-work', 'chemical-transfer'), 'SDS: attached'])), [], NOW);
  assert.equal(sds.verdict, 'READY FOR HUMAN APPROVAL');
  const zone = assessPermit(parsePermit(issue('PG-165',
    [...swap(base, 'hot-work', 'pressure-testing'), 'ExclusionZone: established'])), [], NOW);
  assert.equal(zone.verdict, 'READY FOR HUMAN APPROVAL');
});

test('date notes and month-name expiry parse through the whole day', () => {
  const noted = assessPermit(parsePermit(issue('PG-170',
    swap(swap(base, '2027-06-01', '2027-06-01 (renewed)'),
      'Start: 2026-12-10T08:00:00Z', 'Start: 2026-12-10T08:00:00Z (local)'))), [], NOW);
  assert.equal(noted.verdict, 'READY FOR HUMAN APPROVAL');
  const monthName = assessPermit(parsePermit(issue('PG-171',
    swap(base, '2027-06-01', '10 Dec 2026'))), [], NOW);
  assert.ok(!monthName.blockers.some((x) => x.code.startsWith('COMPETENCY')));
  const impossible = assessPermit(parsePermit(issue('PG-172',
    swap(base, '2027-06-01', '31 Feb 2027'))), [], NOW);
  assert.ok(impossible.warnings.some((x) => x.code === 'COMPETENCY_UNSPECIFIED'));
});

test('malformed ADF and labels degrade to not-a-permit, never throw', () => {
  const bad = parsePermit({ key: 'PG-180', fields: {
    summary: 'x', labels: 'permit', description: { type: 'doc', content: 'nope' } } });
  assert.equal(assessPermit(bad, [], NOW).verdict, 'NOT A PERMIT');
  const northSide = parsePermit(issue('PG-181',
    swap(swap(base, 'Tank Farm A', 'Tank Farm A north side'), 'TK-101', 'TK-999')));
  const fuel = parsePermit(issue('PG-182', swap(base, 'hot-work', 'fuel-transfer')));
  assert.ok(assessPermit(northSide, [fuel], NOW).blockers
    .some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
});

test('scan truncation warns; short overlap and board ties stay truthful', () => {
  const truncated = assessPermit(parsePermit(issue('PG-190', base)), [], NOW,
    { scanTruncated: true });
  assert.equal(truncated.verdict, 'READY WITH CAUTION');
  assert.ok(truncated.warnings.some((x) => x.code === 'PROJECT_SCAN_TRUNCATED'));
  assert.equal(truncated.checks.simops, 'warn');
  const short = assessPermit(parsePermit(issue('PG-191', base)),
    [parsePermit(issue('PG-192',
      swap(swap(base, 'hot-work', 'fuel-transfer'),
        'Start: 2026-12-10T08:00:00Z', 'Start: 2026-12-10T11:59:40Z')))], NOW);
  assert.equal(short.conflictDetails[0].overlapMinutes, 1);
  const board = assessBoard(
    [parsePermit(issue('PG-10', base)), parsePermit(issue('PG-2', base))], NOW);
  assert.deepEqual(board.map((x) => x.permit.key), ['PG-2', 'PG-10']);
});

test('ambiguous numeric dates are rejected; empty-normalised places never match', () => {
  const ambiguous = assessPermit(parsePermit(issue('PG-200',
    swap(base, 'Start: 2026-12-10T08:00:00Z', 'Start: 10/12/2026 08:00'))), [], NOW);
  assert.ok(ambiguous.blockers.some((x) => x.code === 'MISSING_WINDOW'));
  const rolled = assessPermit(parsePermit(issue('PG-201',
    swap(base, 'Start: 2026-12-10T08:00:00Z', 'Start: 02/31/2026 08:00'))), [], NOW);
  assert.ok(rolled.blockers.some((x) => x.code === 'MISSING_WINDOW'));
  const north = parsePermit(issue('PG-202',
    swap(swap(base, 'Tank Farm A', 'North'), 'TK-101', '---')));
  const south = parsePermit(issue('PG-203',
    swap(swap(swap(base, 'hot-work', 'fuel-transfer'), 'Tank Farm A', 'South'), 'TK-101', '***')));
  assert.equal(assessPermit(north, [south], NOW).conflicts.length, 0);
});

test('hazardous back-to-back changeover warns as a near miss', () => {
  const a = parsePermit(issue('PG-210', base));
  const next = parsePermit(issue('PG-211',
    [...swap(swap(swap(base, 'hot-work', 'fuel-transfer'),
      'Start: 2026-12-10T08:00:00Z', 'Start: 2026-12-10T12:30:00Z'),
      'End: 2026-12-10T12:00:00Z', 'End: 2026-12-10T16:00:00Z'), 'Bonding: verified']));
  const r = assessPermit(a, [next], NOW);
  assert.equal(r.conflicts.length, 0);
  assert.equal(r.nearMisses[0].gapMinutes, 30);
  assert.ok(r.warnings.some((x) => x.code === 'SIMOPS_NEAR_MISS'));
  assert.equal(r.checks.simops, 'warn');
  assert.equal(r.verdict, 'READY WITH CAUTION');
  const far = parsePermit(issue('PG-212',
    [...swap(swap(swap(base, 'hot-work', 'fuel-transfer'),
      'Start: 2026-12-10T08:00:00Z', 'Start: 2026-12-10T14:00:00Z'),
      'End: 2026-12-10T12:00:00Z', 'End: 2026-12-10T16:00:00Z'), 'Bonding: verified']));
  assert.equal(assessPermit(a, [far], NOW).nearMisses.length, 0);
});

test('approval integrity, high-risk isolation NA and expiring competency warn', () => {
  const withStatus = (key, lines, name) => parsePermit({
    ...issue(key, lines),
    fields: { ...issue(key, lines).fields, status: { name } },
  });
  const blocked = swap(base, 'Isolation: complete', 'Isolation: pending');
  const approved = assessPermit(withStatus('PG-220', blocked, 'Approved'), [], NOW);
  assert.ok(approved.warnings.some((x) => x.code === 'APPROVED_WITH_BLOCKERS'));
  assert.equal(approved.checks.status, 'warn');
  const started = assessPermit(withStatus('PG-221', blocked, 'In Progress'), [], NOW);
  assert.ok(started.warnings.some((x) => x.code === 'WORK_STARTED_WITH_BLOCKERS'));
  const cleanApproved = assessPermit(withStatus('PG-222', base, 'Approved'), [], NOW);
  assert.equal(cleanApproved.verdict, 'READY FOR HUMAN APPROVAL');
  const na = assessPermit(parsePermit(issue('PG-223',
    [...swap(swap(base, 'hot-work', 'fuel-transfer'),
      'Isolation: complete', 'Isolation: not-required'), 'Bonding: verified'])), [], NOW);
  assert.ok(na.warnings.some((x) => x.code === 'ISOLATION_NOT_REQUIRED_HIGH_RISK'));
  assert.equal(na.checks.isolation, 'warn');
  const soon = assessPermit(parsePermit(issue('PG-224',
    swap(base, '2027-06-01', '2026-12-20'))), [], NOW);
  assert.ok(soon.warnings.some((x) => x.code === 'COMPETENCY_EXPIRING_SOON'));
});

test('truncated board scan warns on every board permit, demo board unaffected', () => {
  const board = assessBoard([parsePermit(issue('PG-230', base))], NOW,
    { scanTruncated: true });
  assert.ok(board[0].warnings.some((x) => x.code === 'PROJECT_SCAN_TRUNCATED'));
  assert.equal(board[0].score, 92);
});

test('seeded demo plant data itself locks the 25 / 75 / 75 / 100 board', async () => {
  const { demoPermits } = await import('../src/lib/jira.js');
  const demos = demoPermits(new Date('2026-12-06T03:00:00Z'));
  const permits = demos.map((d, i) => parsePermit({
    key: `PG-${i + 1}`,
    fields: {
      summary: d.summary, status: { name: 'To Do' },
      assignee: { displayName: 'Judge' }, labels: ['permitguard-demo'],
      description: d.description,
    },
  }));
  const board = assessBoard(permits, new Date('2026-12-06T03:00:00Z'));
  assert.deepEqual(board.map((x) => [x.permit.key, x.score]),
    [['PG-3', 25], ['PG-1', 75], ['PG-2', 75], ['PG-4', 100]]);
});

test('unverifiable open permits never leave a clean READY 100', () => {
  const hot = parsePermit(issue('PG-300', base));
  const fuelNoWindow = parsePermit(issue('PG-301',
    [...swap(base, 'hot-work', 'fuel-transfer'), 'Bonding: verified']
      .filter((l) => !l.startsWith('Start:') && !l.startsWith('End:'))));
  const r1 = assessPermit(hot, [fuelNoWindow], NOW);
  assert.equal(r1.verdict, 'NOT READY');
  assert.ok(r1.blockers.some((x) => x.code === 'SIMOPS_UNVERIFIABLE_HAZARDOUS'));
  const fuelNoPlace = parsePermit(issue('PG-302',
    [...swap(swap(swap(base, 'hot-work', 'fuel-transfer'),
      'Tank Farm A', 'TBD (north)'), 'TK-101', 'TBD'), 'Bonding: verified']));
  const r2 = assessPermit(hot, [fuelNoPlace], NOW);
  assert.ok(r2.blockers.some((x) => x.code === 'SIMOPS_UNVERIFIABLE_HAZARDOUS'));
  const blasting = parsePermit(issue('PG-303', swap(base, 'hot-work', 'blasting')));
  const r3 = assessPermit(hot, [blasting], NOW);
  assert.equal(r3.verdict, 'NOT READY');
  assert.ok(r3.blockers.some((x) => x.code === 'SIMOPS_UNKNOWN_TYPE_OVERLAP'));
  const unknownAlone = assessPermit(blasting, [], NOW);
  assert.equal(unknownAlone.checks.simops, 'warn');
});

test('negative status phrases veto; benign no-issues note still passes', () => {
  for (const iso of ['complete (no LOTO)', 'complete-no-loto', 'complete-ish',
    'complete (cannot verify)']) {
    const r = assessPermit(parsePermit(issue('PG-310',
      swap(base, 'Isolation: complete', `Isolation: ${iso}`))), [], NOW);
    assert.ok(r.blockers.some((x) => x.code === 'ISOLATION_INCOMPLETE'), iso);
  }
  for (const watch of ['assigned-unavailable', 'assigned (no one available)']) {
    const r = assessPermit(parsePermit(issue('PG-311',
      swap(base, 'FireWatch: assigned', `FireWatch: ${watch}`))), [], NOW);
    assert.ok(r.blockers.some((x) => x.code === 'CRITICAL_CONTROL_FIRE_WATCH'), watch);
  }
  const sop = assessPermit(parsePermit(issue('PG-312',
    swap(base, 'SOPStatus: current', 'SOPStatus: current (no longer valid)'))), [], NOW);
  assert.ok(sop.warnings.some((x) => x.code === 'SOP_STATUS_UNVERIFIED'));
  const benign = assessPermit(parsePermit(issue('PG-313',
    swap(base, 'Isolation: complete', 'Isolation: complete (no issues)'))), [], NOW);
  assert.equal(benign.verdict, 'READY FOR HUMAN APPROVAL');
});

test('identity notes and shorthand types reach the matrix; placeholders do not match', () => {
  const hot = parsePermit(issue('PG-320',
    swap(swap(base, 'PermitType: hot-work', 'PermitType: hot-work (pending)'),
      'Tank Farm A', 'Tank Farm A (pending)')));
  const fuel = parsePermit(issue('PG-321',
    [...swap(swap(base, 'hot-work', 'fuel'), 'TK-101', 'TK-999'), 'Bonding: verified']));
  assert.equal(hot.permitType, 'hot-work');
  assert.equal(fuel.permitType, 'fuel-transfer');
  assert.ok(assessPermit(hot, [fuel], NOW).blockers
    .some((x) => x.code === 'SIMOPS_HAZARDOUS_PAIR'));
  const tbdA = parsePermit(issue('PG-322',
    swap(swap(base, 'Tank Farm A', 'TBD (north)'), 'TK-101', 'TK-201')));
  const tbdB = parsePermit(issue('PG-323',
    [...swap(swap(swap(base, 'hot-work', 'fuel-transfer'),
      'Tank Farm A', 'Pending'), 'TK-101', 'TK-202'), 'Bonding: verified']));
  const r = assessPermit(tbdA, [tbdB], NOW);
  assert.equal(r.conflicts.length, 0);
  assert.equal(tbdA.area, '');
  assert.equal(tbdB.area, '');
  for (const [shorthand, canonical] of [['dive', 'diving'], ['confined', 'confined-space'],
    ['chemical', 'chemical-transfer'], ['lift', 'lifting'], ['pressure', 'pressure-testing'],
    ['water-jet', 'water-jetting']]) {
    assert.equal(parsePermit(issue('PG-324',
      swap(base, 'hot-work', shorthand))).permitType, canonical, shorthand);
  }
});

test('real Jira ADF shapes parse: task list, status/date nodes, wide table, code block', () => {
  const para = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const taskAdf = { type: 'doc', version: 1, content: [{
    type: 'taskList',
    content: base.map((line) => ({ type: 'taskItem', content: [para(line)] })),
  }] };
  const p1 = parsePermit({ key: 'PG-330', fields: {
    summary: 'x', assignee: { displayName: 'Ari' }, labels: [], description: taskAdf } });
  assert.equal(assessPermit(p1, [], NOW).verdict, 'READY FOR HUMAN APPROVAL');
  const nodeAdf = { type: 'doc', version: 1, content: base.map((line) => {
    if (line.startsWith('Isolation:')) {
      return { type: 'paragraph', content: [
        { type: 'text', text: 'Isolation: ' },
        { type: 'status', attrs: { text: 'complete' } }] };
    }
    if (line.startsWith('CompetencyExpiry:')) {
      return { type: 'paragraph', content: [
        { type: 'text', text: 'CompetencyExpiry: ' },
        { type: 'date', attrs: { timestamp: Date.UTC(2027, 5, 1) } }] };
    }
    return para(line);
  }) };
  const p2 = parsePermit({ key: 'PG-331', fields: {
    summary: 'x', assignee: { displayName: 'Ari' }, labels: [], description: nodeAdf } });
  assert.equal(assessPermit(p2, [], NOW).verdict, 'READY FOR HUMAN APPROVAL');
  const cell = (text) => ({ type: 'tableCell', content: [para(text)] });
  const tableAdf = { type: 'doc', version: 1, content: [{
    type: 'table',
    content: base.map((line) => {
      const [k, ...rest] = line.split(':');
      return { type: 'tableRow', content: [cell(k), cell(rest.join(':').trim()), cell('notes')] };
    }),
  }] };
  const p3 = parsePermit({ key: 'PG-332', fields: {
    summary: 'x', assignee: { displayName: 'Ari' }, labels: [], description: tableAdf } });
  assert.equal(assessPermit(p3, [], NOW).verdict, 'READY FOR HUMAN APPROVAL');
  const codeAdf = { type: 'doc', version: 1, content: [
    { type: 'codeBlock', content: [{ type: 'text', text: base.join('\n') }] },
    para('notes follow'),
  ] };
  const p4 = parsePermit({ key: 'PG-333', fields: {
    summary: 'x', assignee: { displayName: 'Ari' }, labels: [], description: codeAdf } });
  assert.equal(p4.permitType, 'hot-work');
  assert.equal(p4.area, 'Tank Farm A');
});

test('label variants, month-year expiry, empty correction and seed plan', async () => {
  const variant = assessPermit(parsePermit(issue('PG-340', [
    'Job Type: hot-work', 'Work Area: Tank Farm A', 'Asset: TK-101',
    'Valid From: 2026-12-10T08:00:00Z', 'Valid Until: 2026-12-10T12:00:00Z',
    'Isolation Status: complete', 'SOP: SOP-HW-04', 'SOPStatus: current',
    'CompetencyExpiry: Dec 2027', 'FireWatch: assigned',
  ])), [], NOW);
  assert.equal(variant.verdict, 'READY FOR HUMAN APPROVAL');
  const cleared = assessPermit(parsePermit(issue('PG-341', [...base, 'Isolation:'])), [], NOW);
  assert.ok(cleared.blockers.some((x) => x.code === 'ISOLATION_UNSPECIFIED'));
  const { demoPermits, planDemoSeed } = await import('../src/lib/jira.js');
  const demos = demoPermits(new Date('2026-12-06T03:00:00Z'));
  const staleDemo = {
    key: 'PG-1', summary: demos[0].summary, labels: ['permitguard-demo'],
    start: '2026-12-01T08:00:00Z', end: '2026-12-01T12:00:00Z', hasAssignee: true,
  };
  const unassigned = {
    key: 'PG-2', summary: demos[1].summary, labels: ['permitguard-demo'],
    start: '2027-01-01T08:00:00Z', end: '2027-01-01T12:00:00Z', hasAssignee: false,
  };
  const plan = planDemoSeed([staleDemo, unassigned], demos, Date.UTC(2026, 11, 6, 3));
  assert.deepEqual(plan.stale.map((x) => x.key), ['PG-1', 'PG-2']);
  assert.equal(plan.missing.length, 2);
  const notPermit = assessPermit(parsePermit({ key: 'PG-342', fields: {
    summary: 'bug', labels: [], description: 'nope' } }), [], NOW);
  assert.ok(Object.values(notPermit.checks).every((v) => v === 'block'));
});
