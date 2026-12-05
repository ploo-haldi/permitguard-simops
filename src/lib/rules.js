// Deterministic SIMOPS permit rules. Decision support only: the strongest
// verdict is READY FOR HUMAN APPROVAL, never an automatic authorisation.

const HAZARDOUS_PAIRS = [
  ['hot-work', 'fuel-transfer'],
  ['hot-work', 'chemical-transfer'],
  ['hot-work', 'confined-space'],
  ['hot-work', 'excavation'],
  ['hot-work', 'pressure-testing'],
  ['confined-space', 'chemical-transfer'],
  ['confined-space', 'fuel-transfer'],
  ['confined-space', 'pressure-testing'],
  ['confined-space', 'water-jetting'],
  ['confined-space', 'electrical'],
  ['lifting', 'working-at-height'],
  ['lifting', 'excavation'],
  ['electrical', 'water-jetting'],
  ['excavation', 'electrical'],
  ['excavation', 'fuel-transfer'],
  ['excavation', 'chemical-transfer'],
  ['electrical', 'diving'],
  ['lifting', 'diving'],
  ['pressure-testing', 'diving'],
  ['electrical', 'fuel-transfer'],
  ['electrical', 'chemical-transfer'],
  ['lifting', 'electrical'],
  ['lifting', 'hot-work'],
  ['lifting', 'confined-space'],
  ['working-at-height', 'hot-work'],
];

export const KNOWN_PERMIT_TYPES = [
  'general', 'hot-work', 'fuel-transfer', 'chemical-transfer',
  'confined-space', 'lifting', 'working-at-height', 'electrical',
  'water-jetting', 'excavation', 'pressure-testing', 'diving',
];

// Common spellings crews actually write; canonicalised before matrix checks
// so an alias can never slip past a hazardous-pair rule.
const TYPE_ALIASES = {
  hotwork: 'hot-work',
  welding: 'hot-work',
  grinding: 'hot-work',
  'confined-space-entry': 'confined-space',
  cse: 'confined-space',
  'work-at-height': 'working-at-height',
  'working-at-heights': 'working-at-height',
  'height-work': 'working-at-height',
  height: 'working-at-height',
  'lifting-operations': 'lifting',
  'crane-lift': 'lifting',
  'crane-lifting': 'lifting',
  rigging: 'lifting',
  'electrical-work': 'electrical',
  digging: 'excavation',
  trenching: 'excavation',
  'excavation-work': 'excavation',
  'pressure-test': 'pressure-testing',
  hydrotest: 'pressure-testing',
  'hydrostatic-testing': 'pressure-testing',
  'hydrostatic-test': 'pressure-testing',
  'electrical-isolation': 'electrical',
  crane: 'lifting',
  fueling: 'fuel-transfer',
  fuelling: 'fuel-transfer',
  'general-work': 'general',
  fuel: 'fuel-transfer',
  dive: 'diving',
  confined: 'confined-space',
  chemical: 'chemical-transfer',
  lift: 'lifting',
  pressure: 'pressure-testing',
  'water-jet': 'water-jetting',
  electric: 'electrical',
  dig: 'excavation',
};

const norm = (v) => (v || '').toLowerCase().trim().replace(/[\s_/]+/g, '-');
// Crew notes in parentheses ("complete (verified by Ari)") and trailing
// punctuation must not turn a known status/type into an unknown one. But a
// negative note ("complete (pending verification)") is evidence, not noise:
// keep it so the status veto below can see it.
const NEGATIVE_NOTE = /\b(pending|incomplete|failed|fail|failure|expired|superseded|obsolete|withdrawn|outdated|replaced|unverified|missing|cancelled|canceled|rejected|void|not|awaiting|unconfirmed|tbc|tbd|outstanding|overdue|progress|except|partial|partially|provisional|retest|unavailable|absent|delayed|cannot|unable|without|never|lacking|exception|exceptions|conditional|draft|tentative|ish)\b|\bno\s+(longer|one|loto|isolation|fire|rescue|bonding|gas|plan|watch|sds|shoring|exclusion)\b/i;
const stripNotes = (v) => (v || '')
  .replace(/\(([^)]*)\)/g, (m, inner) => (NEGATIVE_NOTE.test(inner) ? ` ${inner} ` : ' '))
  .trim();
// Identity fields (type/area/asset) ignore parenthetical notes entirely:
// "hot-work (pending)" is still hot-work, and "Tank Farm A (pending)" is
// still Tank Farm A. Status fields keep negative notes via stripNotes.
const stripAllNotes = (v) => (v || '').replace(/\([^)]*\)/g, ' ').trim();
const canonicalType = (v) => {
  // "fuel transfer operations" / "diving operation" name the same type as
  // the bare form; the suffix must not slip past the hazardous-pair matrix.
  const n = norm(stripAllNotes(v)).replace(/[.,;]+$/, '')
    .replace(/-permit$/, '').replace(/-operations?$/, '');
  return TYPE_ALIASES[n] || n;
};
// A combined permit ("hot-work / fuel-transfer") carries every listed type:
// matrix and critical-control checks must see all of them, not just a label.
const typeSegments = (v) => stripAllNotes(v)
  .split(/[/+,;&]|\band\b/i).map((x) => canonicalType(x)).filter(Boolean);
const normPlace = (v) => stripAllNotes(v).toLowerCase().trim()
  .replace(/[-_/]+/g, ' ').replace(/[.,;]+/g, ' ').replace(/\s+/g, ' ').trim()
  // A trailing direction qualifier ("Tank Farm A north side") is the same area.
  .replace(/\s+(north|south|east|west|upper|lower|inner|outer)(\s+(side|section|end))?$/, '');
const normAsset = (v) => stripAllNotes(v).toLowerCase().replace(/[^a-z0-9]/g, '');
// Placeholder text is not a location: two "TBD" areas must not "match".
const PLACEHOLDERS = ['tbd', 'tbc', 'tba', 'unknown', 'n/a', 'na', 'none', '-', '—', '?',
  'pending', 'awaiting', 'xxx', 'to-be-confirmed', 'to be confirmed'];
const cleanPlace = (v) => {
  const candidate = stripAllNotes(v).trim().toLowerCase().replace(/[.,;]+$/, '').trim();
  return PLACEHOLDERS.includes(candidate) ? '' : v;
};

const CLOSED_STATUSES = [
  'done', 'closed', 'cancelled', 'canceled', 'resolved', 'completed',
  'rejected', 'void', 'voided', 'abandoned', 'expired', 'superseded', 'withdrawn',
];
const HELD_STATUSES = ['on hold', 'on-hold', 'suspended', 'blocked', 'paused'];
// Workflow names often carry a separator suffix ("Closed - Duplicate",
// "On Hold - parts", "Done (verified)"); the head word still decides. A
// closed head with a pending-style suffix ("Completed - pending QA") is
// not closed yet, so it stays in conflict checks.
const statusIs = (name, list, guardPending = false) => list.some((s) => {
  if (name === s) return true;
  const m = name.match(new RegExp(`^${s.replace(/[- ]/g, '[- ]')}\\s*[-\\u2013\\u2014:(](.*)$`));
  if (!m) return false;
  return !(guardPending && /\b(pending|incomplete|awaiting|unconfirmed|progress|reopened|retest|reinstated)\b/.test(m[1]));
});

export function parsePermit(issue) {
  const f = issue?.fields || {};
  // One-line permits ("PermitType: hot-work; Area: ...") split back into
  // lines at each known key, so every field is still found.
  const text = extractText(f.description).replace(
    /;\s*(?=(?:Permit|Work|Job|Type|Area|Location|Asset|Equipment|Start|End|Finish|Valid|Isolation|LOTO|SOP|Competency|Gas|Atmospheric|Rescue|Fire|Lift|Lifting|Dive|Shoring|Bonding|Earthing|SDS|Exclusion)[\w /-]*[:=])/gi, '\n');
  // Tolerate bullets, bold/code markers and indentation around "Key: value"
  // lines, plus the spaced spellings crews actually write ("Permit Type:").
  const get = (names) => {
    // Last occurrence wins: crews append a corrected line instead of
    // editing the original, and the correction is the current truth.
    // Compound slash labels crews write ("Isolation/LOTO:", "Area/Location:",
    // "Bonding/Earthing:") and numbered plain-text lines ("1. PermitType:")
    // name the same field; missing the area label once hid a hazardous pair.
    const matches = [...text.matchAll(new RegExp(
      '^\\s*(?:\\d{1,3}[.)]\\s*)?(?:[-*\u2022]\\s*)?[*\x60]{0,2}(?:' + names + ')(?:\\s*/\\s*[\\w][\\w -]*?)?[*\x60]{0,2}\\s*[:=][*\x60]{0,2}\\s*(.*)$', 'gim'))];
    const m = matches[matches.length - 1];
    if (!m) return '';
    const value = m[1].trim().replace(/[\*`]+$/, '').replace(/[.,;]+$/, '').trim();
    const quoted = value.match(/^(["'])(.*)\1$/);
    return quoted ? quoted[2].trim() : value;
  };
  const labels = (Array.isArray(f.labels) ? f.labels : []).map((l) => String(l).toLowerCase());
  const statusName = String(f.status?.name || 'Unknown').trim().replace(/\s+/g, ' ');
  let permitTypeRaw = get('Permit[\\s_-]?Type|Work[\\s_-]?Type|Job[\\s_-]?Type|Type of work');
  if (!permitTypeRaw) {
    // Bare "Type:" / "Permit:" counts only when the value is a known type,
    // so ordinary issues mentioning a type do not become permits.
    const bare = get('Type|Permit');
    if (typeSegments(bare).some((t) => KNOWN_PERMIT_TYPES.includes(t))) permitTypeRaw = bare;
  }
  const segments = typeSegments(permitTypeRaw);
  const permitTypes = [...new Set(segments.filter((t) => KNOWN_PERMIT_TYPES.includes(t)))];
  const unknownTypes = [...new Set(segments.filter((t) => !KNOWN_PERMIT_TYPES.includes(t)))];
  return {
    key: issue?.key,
    summary: f.summary || issue?.key,
    status: statusName,
    isClosed: !/\b(reopened|reinstated)\b/i.test(statusName)
      && (f.status?.statusCategory?.key === 'done'
        || statusIs(statusName.toLowerCase(), CLOSED_STATUSES, true)),
    isHeld: statusIs(statusName.toLowerCase(), HELD_STATUSES),
    assignee: f.assignee?.displayName || '',
    hasAssignee: Boolean(f.assignee?.accountId || f.assignee?.displayName || f.assignee?.emailAddress),
    labels,
    isPermit: Boolean(permitTypeRaw) || labels.some((l) => ['permitguard-demo', 'permit', 'permit-to-work', 'ptw'].includes(l)),
    permitType: permitTypes[0] || canonicalType(permitTypeRaw) || 'general',
    permitTypes,
    unknownTypes,
    permitTypeSpecified: Boolean(permitTypeRaw),
    area: cleanPlace(get('Area|Location|Work[\\s_-]?Area')),
    asset: cleanPlace(get('Asset|Equipment')),
    start: get('Start(?:[\\s_-]?(?:Time|Date))?|Valid[\\s_-]?From'),
    end: get('End(?:[\\s_-]?(?:Time|Date))?|Finish|Valid[\\s_-]?Until'),
    isolation: norm(stripNotes(get('Isolation(?:[\\s_-]?Status)?|LOTO'))),
    sop: cleanPlace(get('SOP')),
    sopStatus: norm(stripNotes(get('SOP[\\s_-]?Status'))),
    competencyExpiry: get('Competency[\\s_-]?Expiry'),
    controls: {
      gasTest: norm(stripNotes(get('Gas[\\s_-]?Test|Atmospheric[\\s_-]?Test'))),
      rescuePlan: norm(stripNotes(get('Rescue[\\s_-]?Plan'))),
      fireWatch: norm(stripNotes(get('Fire[\\s_-]?Watch'))),
      liftPlan: norm(stripNotes(get('Lift[\\s_-]?Plan|Lifting[\\s_-]?Plan'))),
      divePlan: norm(stripNotes(get('Dive[\\s_-]?Plan'))),
      shoringPlan: norm(stripNotes(get('Shoring[\\s_-]?Plan|Shoring|Trench[\\s_-]?Support'))),
      bonding: norm(stripNotes(get('Bonding|Earthing|Bonding[\\s_-]?Earthing'))),
      sds: norm(stripNotes(get('SDS|Safety[\\s_-]?Data[\\s_-]?Sheet'))),
      exclusionZone: norm(stripNotes(get('Exclusion[\\s_-]?Zone'))),
    },
  };
}

function extractText(node, depth = 0) {
  if (!node || depth > 50) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'mention' || node.type === 'emoji' || node.type === 'status') {
    return node.attrs?.text || '';
  }
  if (node.type === 'date') {
    const ts = Number(node.attrs?.timestamp);
    return Number.isFinite(ts) ? new Date(ts).toISOString().slice(0, 10) : '';
  }
  if (node.type === 'tableRow') {
    // A permit table ("PermitType | hot-work | notes") becomes a normal
    // "Key: value" line when the first cell is a known field label; wider
    // unknown rows stay inert text.
    const cells = (Array.isArray(node.content) ? node.content : [])
      .map((cell) => extractText(cell, depth + 1).replace(/\s+/g, ' ').trim());
    const label = (cells[0] || '').toLowerCase().replace(/[\s_-]/g, '');
    const known = ['permittype', 'worktype', 'jobtype', 'type', 'area', 'location',
      'workarea', 'asset', 'equipment', 'start', 'starttime', 'startdate', 'end',
      'endtime', 'enddate', 'finish', 'validfrom', 'validuntil', 'isolation',
      'isolationstatus', 'loto', 'sop', 'sopstatus', 'competencyexpiry', 'gastest',
      'atmospherictest', 'rescueplan', 'firewatch', 'liftplan', 'liftingplan',
      'diveplan', 'shoringplan', 'shoring', 'bonding', 'earthing', 'sds',
      'exclusionzone'];
    if (cells.length >= 2 && (cells.length === 2 || known.includes(label))) {
      return `${cells[0]}: ${cells[1]}\n`;
    }
    return `${cells.join(' | ')}\n`;
  }
  // Malformed ADF (non-array content) yields no text, never a crash: the
  // issue then reports NOT A PERMIT instead of breaking the panel/action.
  const inner = (Array.isArray(node.content) ? node.content : [])
    .map((child) => extractText(child, depth + 1)).join('');
  const block = ['paragraph', 'heading', 'listItem', 'taskItem', 'decisionItem',
    'codeBlock', 'blockquote', 'panel', 'expand', 'table', 'taskList',
    'decisionList', 'bulletList', 'orderedList'];
  return block.includes(node.type) ? `${inner}\n` : inner;
}

// Date.parse silently rolls impossible dates over (2026-02-31 becomes
// 2026-03-03); a safety check must reject them instead of shifting a window.
const validCalendarDate = (y, m, d) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
const timeCache = new Map();
const time = (v) => {
  const key = String(v || '');
  if (timeCache.has(key)) return timeCache.get(key);
  const parsed = parseTime(key);
  if (timeCache.size > 1000) timeCache.clear();
  timeCache.set(key, parsed);
  return parsed;
};
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const parseTime = (v) => {
  // Benign crew notes ("2026-12-10T08:00:00Z (local)") are not part of the
  // timestamp; negative notes stay and keep the value unparseable.
  const s = stripNotes(String(v || ''));
  // Numeric day/month/year is locale-ambiguous (10/12 = 10 Dec or Oct 12)
  // and Date.parse rolls impossible US dates over; reject it outright
  // rather than silently shifting a safety window. Bare years likewise.
  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\b/.test(s) || /^\d{4}$/.test(s.trim())) return null;
  const iso = s.match(
    /(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?\s*(Z|[+-]\d{2}:?\d{2})?)?/);
  if (iso) {
    const [, y, mo, d, hh, mm, ss] = iso;
    if (!validCalendarDate(+y, +mo, +d)) return null;
    if (hh !== undefined && (+hh > 23 || +mm > 59 || +(ss || 0) > 59)) return null;
  }
  const slash = s.match(/(\d{4})[/.](\d{1,2})[/.](\d{1,2})/);
  if (slash && !validCalendarDate(+slash[1], +slash[2], +slash[3])) return null;
  const dmon = s.match(/(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})/i);
  if (dmon && !validCalendarDate(+dmon[3], MONTHS[dmon[2].toLowerCase()], +dmon[1])) return null;
  const mond = s.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})/i);
  if (mond && !validCalendarDate(+mond[3], MONTHS[mond[1].toLowerCase()], +mond[2])) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
};
const hasTimezone = (v) => /(?:Z|[+-]\d{2}:?\d{2})\s*$/i.test(stripNotes(String(v || '')).trim());
// A date-only expiry ("2027-06-01", "1 Jun 2027") is valid through that
// whole day, not until midnight at its start.
const expiryTime = (v) => {
  const raw = stripNotes(v || '').trim();
  const endOfDay = (y, mo, d) => (validCalendarDate(y, mo, d)
    ? Date.UTC(y, mo - 1, d, 23, 59, 59) : null);
  const m = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return endOfDay(+m[1], +m[2], +m[3]);
  const dmon = raw.match(/^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})$/i);
  if (dmon) return endOfDay(+dmon[3], MONTHS[dmon[2].toLowerCase()], +dmon[1]);
  const mond = raw.match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})$/i);
  if (mond) return endOfDay(+mond[3], MONTHS[mond[1].toLowerCase()], +mond[2]);
  const monYear = raw.match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})$/i);
  if (monYear) {
    const y = +monYear[2]; const mo = MONTHS[monYear[1].toLowerCase()];
    return endOfDay(y, mo, new Date(Date.UTC(y, mo, 0)).getUTCDate());
  }
  return time(v);
};
const overlaps = (a, b) => {
  const as = time(a.start), ae = time(a.end), bs = time(b.start), be = time(b.end);
  return [as, ae, bs, be].every((x) => x !== null)
    && as < ae && bs < be && as < be && bs < ae;
};
const samePlace = (a, b) => {
  // Normalised-empty values ("North" vs "South", "---" vs "***") are not a
  // shared place; both sides must survive normalisation to match.
  const area = normPlace(a.area || '');
  const asset = normAsset(a.asset || '');
  const otherArea = normPlace(b.area || '');
  return Boolean((area && (area === otherArea
      || area.replace(/ /g, '') === otherArea.replace(/ /g, '')))
    || (asset && asset === normAsset(b.asset || '')));
};
const typesOf = (p) => (p.permitTypes?.length ? p.permitTypes : [p.permitType]);
const hazardous = (a, b) =>
  HAZARDOUS_PAIRS.some(([x, y]) =>
    (typesOf(a).includes(x) && typesOf(b).includes(y)) ||
    (typesOf(a).includes(y) && typesOf(b).includes(x)));

const ISOLATION_OK = [
  'complete', 'completed', 'done', 'verified', 'isolated', 'yes', 'applied',
  'secured', 'locked', 'in-place', 'confirmed', 'loto-applied', 'loto-done',
  'loto-complete', 'loto-verified', 'loto-in-place', 'isolation-complete',
  'locked-out', 'lockout-complete', 'lockout-applied', 'lockout-tagout-applied',
];
const ISOLATION_NA = [
  'not-required', 'n-a', 'na', 'not-applicable', 'no-isolation-required',
  'none-required', 'not-needed', 'no-isolation-needed',
];
const SOP_DEAD = ['superseded', 'obsolete', 'withdrawn', 'expired', 'outdated', 'replaced'];
const SOP_OK = [
  'current', 'active', 'approved', 'valid', 'latest', 'effective', 'issued',
  'controlled', 'in-effect', 'up-to-date',
];
// "complete-and-verified" / "superseded-by-rev-5" classify by their head
// word; "not-complete" never matches "complete" this way.
const statusIn = (value, list) =>
  list.some((s) => value === s || value.startsWith(`${s}-`));
// "complete-pending" / "assigned-pending" / "current-rev-superseded" start
// with a good word but are not confirmed; a negative token anywhere vetoes OK.
const NEGATIVE_TOKENS = [
  'pending', 'incomplete', 'failed', 'fail', 'failure', 'expired', 'superseded',
  'obsolete', 'withdrawn', 'outdated', 'replaced', 'unverified', 'missing',
  'cancelled', 'canceled', 'rejected', 'void', 'not', 'awaiting',
  'unconfirmed', 'tbc', 'tbd', 'outstanding', 'overdue', 'progress',
  'except', 'partial', 'partially', 'provisional', 'retest', 'unavailable',
  'absent', 'delayed', 'cannot', 'unable', 'without', 'never', 'lacking',
  'exception', 'exceptions', 'conditional', 'draft', 'tentative', 'ish',
];
const statusOk = (value, list) => statusIn(value, list)
  && !String(value || '').split('-').some((t) => NEGATIVE_TOKENS.includes(t))
  && !/(^|-)no-(longer|one|loto|isolation|fire|rescue|bonding|gas|plan|watch|sds|shoring|exclusion)(-|$)/
    .test(String(value || ''));
// "not-required" legitimately contains "not"; any other negative token
// ("not-required-pending") vetoes the not-applicable claim.
const isolationNa = (value) => statusIn(value, ISOLATION_NA)
  && !String(value || '').split('-')
    .some((t) => t !== 'not' && NEGATIVE_TOKENS.includes(t));
// A dead-SOP token anywhere ("current-rev-superseded") means the referenced
// revision is dead, not merely unverified.
const sopDead = (value) => String(value || '').split('-')
  .some((t) => SOP_DEAD.includes(t));
const DAY = 24 * 60 * 60 * 1000;

// Type-specific critical controls: the control whose absence has killed
// people in that work type. Missing/unconfirmed is a blocker, never a pass.
const CONTROL_OK = [
  'complete', 'completed', 'done', 'verified', 'passed', 'pass', 'assigned',
  'posted', 'in-place', 'ready', 'approved', 'present', 'briefed', 'yes',
  'confirmed', 'checked', 'reviewed', 'tested', 'available', 'stationed',
  'on-standby', 'on-site',
];
// `ok` synonyms are scoped to their own control: "clear" confirms a gas
// test, never a fire watch.
export const CRITICAL_CONTROLS = {
  'confined-space': [
    { field: 'gasTest', label: 'Gas test', line: 'GasTest: passed', ok: ['clear', 'safe', 'within-limits'] },
    { field: 'rescuePlan', label: 'Rescue plan', line: 'RescuePlan: in-place', ok: ['documented'] },
  ],
  'hot-work': [{ field: 'fireWatch', label: 'Fire watch', line: 'FireWatch: assigned' }],
  lifting: [{ field: 'liftPlan', label: 'Lift plan', line: 'LiftPlan: approved', ok: ['documented'] }],
  'working-at-height': [{ field: 'rescuePlan', label: 'Rescue plan', line: 'RescuePlan: in-place', ok: ['documented'] }],
  diving: [{ field: 'divePlan', label: 'Dive plan', line: 'DivePlan: approved', ok: ['documented'] }],
  excavation: [{ field: 'shoringPlan', label: 'Shoring / trench support', line: 'ShoringPlan: in-place', ok: ['installed'] }],
  'fuel-transfer': [{ field: 'bonding', label: 'Bonding / earthing', line: 'Bonding: verified', ok: ['connected'] }],
  'chemical-transfer': [{ field: 'sds', label: 'Safety data sheet', line: 'SDS: reviewed', ok: ['attached'] }],
  'pressure-testing': [{ field: 'exclusionZone', label: 'Exclusion zone', line: 'ExclusionZone: in-place', ok: ['established', 'barricaded'] }],
  electrical: [{ field: 'bonding', label: 'Earthing', line: 'Earthing: verified', ok: ['connected'] }],
  'water-jetting': [{ field: 'exclusionZone', label: 'Exclusion zone', line: 'ExclusionZone: in-place', ok: ['established', 'barricaded'] }],
};

const overlapMinutes = (a, b) => {
  const s = Math.max(time(a.start), time(b.start));
  const e = Math.min(time(a.end), time(b.end));
  // Ceil, never round down: a 20-second overlap is evidence, not "0m".
  return Math.max(0, Math.ceil((e - s) / 60000));
};
const fmtDuration = (mins) => (mins >= 60
  ? `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}m overlap`
  : `${mins}m overlap`);
const sharedPlace = (a, b) => [
  normPlace(a.area || '') && (normPlace(a.area) === normPlace(b.area || '')
    || normPlace(a.area).replace(/ /g, '') === normPlace(b.area || '').replace(/ /g, ''))
    ? `area ${a.area}` : null,
  normAsset(a.asset || '') && normAsset(a.asset) === normAsset(b.asset || '') ? `asset ${a.asset}` : null,
].filter(Boolean).join(' + ');

// Structured check summary so Rovo/MCP consumers (and the board) can show
// exactly which gate failed without parsing prose.
function summarise(verdict, score, blockers, warnings) {
  const codes = [...blockers, ...warnings].map((x) => x.code);
  const gate = (prefixes) => {
    if (blockers.some((x) => prefixes.some((p) => x.code.startsWith(p)))) return 'block';
    if (warnings.some((x) => prefixes.some((p) => x.code.startsWith(p)))) return 'warn';
    return 'pass';
  };
  const checks = {
    simops: gate(['SIMOPS', 'PROJECT_SCAN', 'UNKNOWN_PERMIT_TYPE']),
    isolation: gate(['ISOLATION']),
    criticalControls: gate(['CRITICAL_CONTROL']),
    sop: gate(['SOP']),
    competency: gate(['COMPETENCY']),
    window: gate(['MISSING_WINDOW', 'INVALID_WINDOW', 'WINDOW']),
    location: gate(['MISSING_LOCATION']),
    personInCharge: codes.includes('UNASSIGNED') ? 'warn' : 'pass',
    status: gate(['PERMIT_ON_HOLD', 'PERMIT_CLOSED', 'NOT_A_PERMIT', 'APPROVED_WITH_BLOCKERS', 'WORK_STARTED_WITH_BLOCKERS']),
  };
  const nextAction = blockers[0]?.fix || warnings[0]?.fix
    || 'No blockers found. Route to a competent human approver; PermitGuard never authorises work.';
  return {
    checks,
    nextAction,
    summary: `${verdict} (${score}/100): ${blockers.length} blocker(s), ${warnings.length} warning(s). Next: ${nextAction}`,
  };
}

export function assessPermit(permit, others = [], now = new Date(), options = {}) {
  const disclaimer = 'Decision support only. PermitGuard never authorises work; a competent human approver must decide.';
  if (permit.isPermit === false) {
    const blockers = [{
      code: 'NOT_A_PERMIT', title: 'No permit data on this issue',
      evidence: 'No PermitType: line (or permitguard-demo label) was found, so there is nothing to assess.',
      fix: 'Add PermitType:/Area:/Asset:/Start:/End: lines to the issue description.',
    }];
    const summary = summarise('NOT A PERMIT', 0, blockers, []);
    return {
      permit, verdict: 'NOT A PERMIT', score: 0, conflicts: [], conflictDetails: [], nearMisses: [],
      unverifiable: [], warnings: [], blockers, disclaimer, ...summary,
      checks: Object.fromEntries(Object.keys(summary.checks).map((k) => [k, 'block'])),
    };
  }
  if (permit.isClosed) {
    const warnings = [{
      code: 'PERMIT_CLOSED', title: 'Permit is closed',
      evidence: `Jira status is "${permit.status}"; closed permits are excluded from SIMOPS conflict checks.`,
      fix: 'No action. Reopen the issue if this work is still planned.',
    }];
    const summary = summarise('CLOSED', 100, [], warnings);
    return {
      permit, verdict: 'CLOSED', score: 100, conflicts: [], conflictDetails: [], nearMisses: [],
      unverifiable: [], blockers: [], warnings, disclaimer, ...summary,
      checks: Object.fromEntries(Object.keys(summary.checks).map((k) => [k, 'pass'])),
    };
  }

  const blockers = [];
  const warnings = [];
  const seenOthers = new Set();
  const conflicts = others.filter((o) => o.key !== permit.key && o.isPermit !== false
    && !o.isClosed && !seenOthers.has(o.key) && seenOthers.add(o.key)
    && overlaps(permit, o) && samePlace(permit, o));
  if (permit.isHeld) {
    warnings.push({
      code: 'PERMIT_ON_HOLD', title: 'Permit is on hold in Jira',
      evidence: `Jira status is "${permit.status}", so this permit is not progressing to approval.`,
      fix: 'Resolve the hold with the area controller before seeking approval.',
    });
  }

  const conflictDetails = conflicts.map((c) => ({
    key: c.key,
    permitType: c.permitType,
    permitTypes: typesOf(c),
    hazardous: hazardous(permit, c),
    overlapMinutes: overlapMinutes(permit, c),
    shared: sharedPlace(permit, c),
  }));
  for (const c of conflicts) {
    const detail = conflictDetails.find((d) => d.key === c.key);
    const where = `${detail.shared || permit.area || permit.asset}, ${fmtDuration(detail.overlapMinutes)}`;
    if (detail.hazardous) {
      blockers.push({
        code: 'SIMOPS_HAZARDOUS_PAIR',
        title: `Hazardous simultaneous operation with ${c.key}`,
        evidence: `${typesOf(permit).join(' + ')} overlaps ${typesOf(c).join(' + ')} (${where}; ${c.key} runs ${c.start} to ${c.end}).`,
        fix: 'Reschedule one permit or obtain a documented SIMOPS review before approval.',
      });
    } else if (c.unknownTypes?.length || !KNOWN_PERMIT_TYPES.includes(c.permitType)) {
      blockers.push({
        code: 'SIMOPS_UNKNOWN_TYPE_OVERLAP',
        title: `Overlapping work of unknown type with ${c.key}`,
        evidence: `${c.key} overlaps in ${where} but its type "${c.unknownTypes?.join(', ') || c.permitType}" is not in the SIMOPS matrix, so a hazardous pair cannot be ruled out.`,
        fix: 'Classify the other permit with a known PermitType, or reschedule one permit.',
      });
    } else {
      warnings.push({
        code: 'SIMOPS_OVERLAP',
        title: `Overlapping work with ${c.key}`,
        evidence: `Both permits occupy the same place at the same time (${where}).`,
        fix: 'Confirm the area controller has coordinated both work parties.',
      });
    }
  }
  // Changeover risk: a hazardous pair in the same place separated by an
  // hour or less is not simultaneous, but crews, isolations and residual
  // energy hand over in that gap. Warn, never silently pass it.
  const nearMisses = [];
  {
    const ps = time(permit.start); const pe = time(permit.end);
    if (ps !== null && pe !== null && ps < pe) {
      const seenNear = new Set(conflicts.map((c) => c.key));
      for (const o of others) {
        if (o.key === permit.key || o.isPermit === false || o.isClosed
          || seenNear.has(o.key) || !samePlace(permit, o) || !hazardous(permit, o)) continue;
        const os = time(o.start); const oe = time(o.end);
        if (os === null || oe === null || os >= oe) continue;
        const gapMs = os >= pe ? os - pe : ps >= oe ? ps - oe : null;
        if (gapMs === null || gapMs > 60 * 60000) continue;
        seenNear.add(o.key);
        const gapMinutes = Math.ceil(gapMs / 60000);
        nearMisses.push({
          key: o.key, permitType: o.permitType, permitTypes: typesOf(o),
          hazardous: true, gapMinutes, shared: sharedPlace(permit, o),
        });
        warnings.push({
          code: 'SIMOPS_NEAR_MISS',
          title: `Hazardous changeover with ${o.key} within ${gapMinutes}m`,
          evidence: `${permit.permitType} and ${o.permitType} use ${sharedPlace(permit, o) || permit.area || permit.asset} back-to-back (${gapMinutes}m gap), so isolation and residual-energy handover overlap in practice.`,
          fix: 'Confirm the changeover sequence with the area controller, or widen the gap between permits.',
        });
      }
    }
  }
  // An open permit that cannot be placed in time or space must not vanish:
  // if it might overlap this permit, say so instead of reporting clean.
  const unverifiable = [];
  {
    const seen = new Set(conflicts.map((c) => c.key));
    for (const o of others) {
      if (o.key === permit.key || o.isPermit === false || o.isClosed || seen.has(o.key)) continue;
      seen.add(o.key);
      const otherWindowValid = time(o.start) !== null && time(o.end) !== null
        && time(o.start) < time(o.end);
      const otherLocated = Boolean(normPlace(o.area || '') || normAsset(o.asset || ''));
      let reason = null;
      if (samePlace(permit, o) && !otherWindowValid) reason = 'same area/asset, work window missing or invalid';
      else if (overlaps(permit, o) && !otherLocated) reason = 'overlapping window, area/asset missing';
      else if (!otherWindowValid && !otherLocated) reason = 'work window and area/asset both missing';
      if (reason) {
        unverifiable.push({
          key: o.key, permitType: o.permitType, permitTypes: typesOf(o),
          hazardous: hazardous(permit, o)
            || Boolean(o.unknownTypes?.length)
            || !KNOWN_PERMIT_TYPES.includes(o.permitType),
          reason,
        });
      }
    }
    if (unverifiable.length) {
      const keys = unverifiable.slice(0, 5).map((x) => x.key).join(', ')
        + (unverifiable.length > 5 ? ` and ${unverifiable.length - 5} more` : '');
      const detail = unverifiable.slice(0, 5)
        .map((x) => `${x.key} (${x.reason})`).join('; ');
      if (unverifiable.some((x) => x.hazardous)) {
        blockers.push({
          code: 'SIMOPS_UNVERIFIABLE_HAZARDOUS',
          title: `Cannot rule out a hazardous conflict with ${keys}`,
          evidence: `Open permit(s) cannot be verified against this one: ${detail}.`,
          fix: 'Complete the other permit window/area/type data, or obtain a documented SIMOPS review before approval.',
        });
      } else {
        warnings.push({
          code: 'SIMOPS_UNVERIFIABLE',
          title: `Cannot fully verify SIMOPS context against ${keys}`,
          evidence: `Open permit(s) cannot be verified against this one: ${detail}.`,
          fix: 'Complete the other permit window/area data so the conflict check is conclusive.',
        });
      }
    }
  }
  const ownTypes = typesOf(permit);
  for (const [x, y] of HAZARDOUS_PAIRS) {
    if (ownTypes.includes(x) && ownTypes.includes(y)) {
      blockers.push({
        code: 'SIMOPS_HAZARDOUS_COMBINATION',
        title: 'Hazardous work types combined on one permit',
        evidence: `This permit combines ${x} with ${y}, a hazardous simultaneous-operation pair.`,
        fix: 'Split into separate permits and obtain a documented SIMOPS review before approval.',
      });
    }
  }
  const seenControls = new Set();
  for (const type of ownTypes) {
   for (const control of CRITICAL_CONTROLS[type] || []) {
    if (seenControls.has(control.field)) continue;
    seenControls.add(control.field);
    const value = permit.controls?.[control.field] || '';
    if (!statusOk(value, [...CONTROL_OK, ...(control.ok || [])])) {
      blockers.push({
        code: `CRITICAL_CONTROL_${control.field.replace(/[A-Z]/g, (ch) => `_${ch}`).toUpperCase()}`,
        title: `Critical control not confirmed: ${control.label}`,
        evidence: value
          ? `${type} requires a confirmed ${control.label.toLowerCase()}; status is "${value}".`
          : `${type} requires a confirmed ${control.label.toLowerCase()}; none is stated on the permit.`,
        fix: `Confirm the ${control.label.toLowerCase()} in the field, then add ${control.line} to the issue description.`,
      });
    }
   }
  }
  if (!permit.area && !permit.asset) blockers.push({ code: 'MISSING_LOCATION', title: 'Area/asset not specified', evidence: 'PermitGuard cannot check SIMOPS conflicts without Area or Asset.', fix: 'Add Area: and Asset: lines to the issue description.' });
  const start = time(permit.start);
  const end = time(permit.end);
  if (start === null || end === null) {
    blockers.push({ code: 'MISSING_WINDOW', title: 'Work window not specified', evidence: 'Start/End must be ISO timestamps.', fix: 'Add Start: and End: lines with ISO timestamps.' });
  } else if (end <= start) {
    blockers.push({ code: 'INVALID_WINDOW', title: 'Work window ends before it starts', evidence: `Start ${permit.start} is not before End ${permit.end}.`, fix: 'Correct the Start:/End: timestamps.' });
  } else {
    if (end < now.getTime()) {
      warnings.push({ code: 'WINDOW_IN_PAST', title: 'Work window is in the past', evidence: `The window ended ${permit.end}.`, fix: 'Confirm this permit is historical, or update the window.' });
    } else if (start < now.getTime()) {
      warnings.push({ code: 'WINDOW_ALREADY_STARTED', title: 'Work window has already started', evidence: `The window started ${permit.start}, before this approval check.`, fix: 'Confirm work has not begun without approval, or move the window.' });
    }
    if (end - start > 14 * DAY) {
      warnings.push({ code: 'WINDOW_UNUSUALLY_LONG', title: 'Work window is longer than 14 days', evidence: `The window runs ${permit.start} to ${permit.end}; permits are normally shift- or week-scoped.`, fix: 'Split the permit or confirm the long validity with the area controller.' });
    }
    if (!hasTimezone(permit.start) || !hasTimezone(permit.end)) {
      warnings.push({ code: 'WINDOW_TIMEZONE_UNSPECIFIED', title: 'Work window has no timezone', evidence: `Start/End (${permit.start} to ${permit.end}) carry no UTC offset, so overlap checks assume UTC.`, fix: 'Add a timezone offset, for example 2026-12-10T08:00:00+07:00.' });
    }
  }
  if (!KNOWN_PERMIT_TYPES.includes(permit.permitType)
    || permit.unknownTypes?.length || permit.permitTypeSpecified === false) {
    const named = permit.unknownTypes?.length
      ? permit.unknownTypes.join(', ')
      : permit.permitTypeSpecified === false ? '(none stated)' : permit.permitType;
    warnings.push({ code: 'UNKNOWN_PERMIT_TYPE', title: 'Unrecognised permit type', evidence: `PermitType "${named}" is not in the SIMOPS matrix, so hazardous-pair checks may miss conflicts.`, fix: `Use a known type: ${KNOWN_PERMIT_TYPES.join(', ')}.` });
  }
  if (!permit.isolation) {
    blockers.push({ code: 'ISOLATION_UNSPECIFIED', title: 'Isolation / LOTO status not specified', evidence: 'No Isolation: line on the permit, so isolation cannot be verified.', fix: 'Add Isolation: complete only after isolation is done and verified.' });
  } else if (!statusOk(permit.isolation, ISOLATION_OK) && !isolationNa(permit.isolation)) {
    blockers.push({ code: 'ISOLATION_INCOMPLETE', title: 'Isolation / LOTO is not complete', evidence: `Isolation status is "${permit.isolation}".`, fix: 'Complete and verify isolation before human approval.' });
  }
  if (isolationNa(permit.isolation)
    && ownTypes.some((t) => t !== 'general')) {
    warnings.push({ code: 'ISOLATION_NOT_REQUIRED_HIGH_RISK', title: 'Isolation marked not required for high-energy work', evidence: `Isolation is "${permit.isolation}" on a ${ownTypes.join(' + ')} permit, where stored energy is normally isolated.`, fix: 'Record why no isolation is required, or complete and verify isolation.' });
  }
  // A dead token in the SOP reference itself ("SOP: SOP-HW-04 (superseded)")
  // blocks too, even when no SOPStatus line was written.
  if (sopDead(permit.sopStatus) || sopDead(norm(stripNotes(permit.sop || '')))) {
    blockers.push({ code: 'SOP_SUPERSEDED', title: 'Referenced SOP is not current', evidence: permit.sopStatus
      ? `SOP ${permit.sop || '(unspecified)'} is marked ${permit.sopStatus}.`
      : `SOP reference "${permit.sop}" itself is marked not current.`, fix: 'Attach the current SOP revision and re-brief the work party.' });
  } else if (!permit.sop) {
    warnings.push({ code: 'SOP_UNSPECIFIED', title: 'No SOP referenced', evidence: 'No SOP: line on the permit (a status alone does not identify the procedure).', fix: 'Reference the current SOP and its status.' });
  } else if (!statusOk(permit.sopStatus, SOP_OK)) {
    warnings.push({ code: 'SOP_STATUS_UNVERIFIED', title: 'SOP currency not verified', evidence: permit.sopStatus
      ? `SOPStatus is "${permit.sopStatus}", not a recognised current status.`
      : 'An SOP is referenced but its status is not stated.', fix: 'Confirm the SOP revision is current and set SOPStatus: current.' });
  }
  const expiry = expiryTime(permit.competencyExpiry);
  if (expiry === null) {
    warnings.push({ code: 'COMPETENCY_UNSPECIFIED', title: 'Competency expiry not specified', evidence: 'No parseable CompetencyExpiry: date on the permit.', fix: 'Add CompetencyExpiry: with the person-in-charge certification expiry date.' });
  } else if (expiry < now.getTime()) {
    blockers.push({ code: 'COMPETENCY_EXPIRED', title: 'Competency has expired', evidence: `Competency expiry ${permit.competencyExpiry} is in the past.`, fix: 'Assign a currently competent person or renew certification.' });
  } else if (start !== null && expiry < start) {
    blockers.push({ code: 'COMPETENCY_EXPIRES_BEFORE_WINDOW', title: 'Competency expires before the work window', evidence: `Competency expiry ${permit.competencyExpiry} falls before the window starts ${permit.start}.`, fix: 'Renew certification or bring the window forward.' });
  } else if (end !== null && expiry < end) {
    blockers.push({ code: 'COMPETENCY_EXPIRES_IN_WINDOW', title: 'Competency expires during the work window', evidence: `Competency expiry ${permit.competencyExpiry} falls before the window ends ${permit.end}.`, fix: 'Renew certification or bring the window forward.' });
  }
  if (expiry !== null && end !== null && expiry > now.getTime() && expiry >= end && expiry - end <= 30 * DAY) {
    warnings.push({ code: 'COMPETENCY_EXPIRING_SOON', title: 'Competency expires within 30 days after the window', evidence: `Competency expiry ${permit.competencyExpiry} closely follows the window end ${permit.end}; any slip puts the work past expiry.`, fix: 'Renew certification before approval, or confirm the window cannot slip.' });
  }
  if (!(permit.hasAssignee ?? permit.assignee)) warnings.push({ code: 'UNASSIGNED', title: 'No assignee / person in charge', evidence: 'The Jira issue is unassigned.', fix: 'Assign the person in charge before approval.' });
  if (blockers.length) {
    const statusLower = String(permit.status || '').toLowerCase();
    if (statusIs(statusLower, ['approved', 'authorised', 'authorized'])) {
      warnings.push({ code: 'APPROVED_WITH_BLOCKERS', title: 'Jira status is approved despite blockers', evidence: `Status is "${permit.status}" while ${blockers.length} blocker(s) remain, so the approval predates or ignores this evidence.`, fix: 'Send the permit back for re-approval after the blockers are cleared.' });
    } else if (statusIs(statusLower, ['in progress', 'in-progress', 'started', 'executing', 'underway'])) {
      warnings.push({ code: 'WORK_STARTED_WITH_BLOCKERS', title: 'Work appears started despite blockers', evidence: `Status is "${permit.status}" while ${blockers.length} blocker(s) remain.`, fix: 'Stop and escalate to the area controller until the blockers are cleared.' });
    }
  }
  if (options.scanTruncated) {
    warnings.push({ code: 'PROJECT_SCAN_TRUNCATED', title: 'Project scan was capped', evidence: 'Only the 200 newest project issues were scanned, so an older permit could still conflict with this one.', fix: 'Check older permits in the project manually, or split permits into their own project.' });
  }

  const score = Math.max(0, 100 - blockers.length * 25 - warnings.length * 8);
  const verdict = blockers.length ? 'NOT READY' : warnings.length ? 'READY WITH CAUTION' : 'READY FOR HUMAN APPROVAL';
  return {
    permit,
    verdict,
    score,
    blockers,
    warnings,
    conflicts: conflicts.map((c) => c.key),
    conflictDetails,
    nearMisses,
    unverifiable,
    disclaimer,
    ...summarise(verdict, score, blockers, warnings),
  };
}

export function assessBoard(permits, now = new Date(), options = {}) {
  return permits
    .filter((p) => p.isPermit !== false && !p.isClosed)
    .map((p) => assessPermit(p, permits, now, options))
    .sort((a, b) => a.score - b.score
      || String(a.permit.key || '').localeCompare(String(b.permit.key || ''), undefined, { numeric: true }));
}
