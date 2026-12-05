import React, { useEffect, useState } from 'react';
import ForgeReconcilerModule, {
  Badge, Button, Heading, HorizontalBarChart, Inline, Lozenge, ProgressBar,
  SectionMessage, Spinner, Stack, Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// CJS/ESM interop guard (see src/resolvers/index.js): unwrap .default once
// if the bundler hands us the exports object instead of the reconciler.
const ForgeReconciler = ForgeReconcilerModule?.default ?? ForgeReconcilerModule;

const appearance = (verdict) =>
  verdict === 'NOT READY' || verdict === 'NOT A PERMIT' ? 'removed'
    : verdict === 'READY WITH CAUTION' ? 'moved'
    : verdict === 'READY FOR HUMAN APPROVAL' ? 'success' : 'default';

const badgeAppearance = (verdict) =>
  verdict === 'NOT READY' || verdict === 'NOT A PERMIT' ? 'dangerBold'
    : verdict === 'READY WITH CAUTION' ? 'warningBold'
    : verdict === 'READY FOR HUMAN APPROVAL' ? 'successBold' : 'neutral';

const CHECK_LABELS = [
  ['simops', 'SIMOPS'], ['isolation', 'Isolation'],
  ['criticalControls', 'Critical controls'], ['sop', 'SOP'],
  ['competency', 'Competency'], ['window', 'Window'],
  ['location', 'Location'], ['personInCharge', 'PIC'], ['status', 'Status'],
];

function Assessment({ item }) {
  const p = item.permit;
  const typeLabel = p.permitTypes?.length > 1 ? p.permitTypes.join(' + ') : p.permitType || 'Not a permit';
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Heading as="h3">{p.key} — {p.summary}</Heading>
        <Lozenge appearance={appearance(item.verdict)}>{item.verdict}</Lozenge>
        <Badge appearance={badgeAppearance(item.verdict)} max={false}>{item.score}</Badge>
        <Text>readiness /100</Text>
      </Inline>
      <ProgressBar
        ariaLabel={`Readiness ${item.score} of 100 for ${p.key}`}
        appearance={item.verdict === 'READY FOR HUMAN APPROVAL' ? 'success' : 'default'}
        value={item.score / 100}
      />
      <Text>
        {typeLabel} · {p.area || 'no area'}{p.asset ? ` · ${p.asset}` : ''}
        {p.start ? ` · ${p.start} to ${p.end}` : ''}
        {p.assignee ? ` · PIC ${p.assignee}` : p.hasAssignee ? ' · PIC assigned' : ' · unassigned'}{p.status ? ` · ${p.status}` : ''}
      </Text>
      {item.checks && (
        <Text>
          Checks: {CHECK_LABELS.map(([key, label]) => `${label} ${{ pass: '✓', warn: '!', block: '✕' }[item.checks[key]] || item.checks[key]}`).join(' · ')}
        </Text>
      )}
      {item.conflictDetails?.length > 0 && (
        <Text>
          SIMOPS conflict: {item.conflictDetails.map((d) => `${d.key} (${d.hazardous ? 'hazardous, ' : ''}${d.overlapMinutes}m overlap${d.shared ? `, ${d.shared}` : ''})`).join('; ')}
        </Text>
      )}
      {item.unverifiable?.length > 0 && (
        <Text>
          Cannot verify against: {item.unverifiable.map((d) => `${d.key} (${d.reason})`).join('; ')}
        </Text>
      )}
      {item.nearMisses?.length > 0 && (
        <Text>
          Hazardous changeover: {item.nearMisses.map((d) => `${d.key} (${d.gapMinutes}m gap${d.shared ? `, ${d.shared}` : ''})`).join('; ')}
        </Text>
      )}
      {item.nextAction && <Text>{item.verdict === 'READY FOR HUMAN APPROVAL' ? 'Next step' : 'Next fix'}: {item.nextAction}</Text>}
      {item.blockers.map((b, i) => (
        <SectionMessage key={`${b.code}-${i}`} appearance="error" title={b.title}>
          <Text>{b.evidence}</Text>
          <Text>Fix: {b.fix}</Text>
        </SectionMessage>
      ))}
      {item.warnings.map((w, i) => (
        <SectionMessage key={`${w.code}-${i}`} appearance="warning" title={w.title}>
          <Text>{w.evidence}</Text>
          <Text>Fix: {w.fix}</Text>
        </SectionMessage>
      ))}
      {item.verdict === 'READY FOR HUMAN APPROVAL' && !item.blockers.length && !item.warnings.length && (
        <SectionMessage appearance="success" title="No blockers or warnings found">
          <Text>Evidence checked: simultaneous operations and changeovers, time window, area/asset, isolation, critical controls, SOP status, competency expiry, person in charge and approval status. A competent human approver still decides.</Text>
        </SectionMessage>
      )}
    </Stack>
  );
}

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = async () => {
    setBusy(true);
    setActionError('');
    try { setData(await invoke('getAssessment')); setError(''); }
    catch (e) { const m = e?.message || 'PermitGuard could not load.'; setError(m); setActionError(m); }
    setBusy(false);
  };
  useEffect(() => { load(); }, []);

  const seed = async () => {
    setSeeding(true);
    setActionError('');
    try {
      const result = await invoke('seedDemo', { projectKey: data.projectKey });
      setData({ mode: 'board', projectKey: data.projectKey, board: result.board, truncated: result.truncated });
    } catch (e) { setActionError(e?.message || 'Demo seed failed.'); }
    setSeeding(false);
  };

  if (error && !data) {
    return (
      <Stack space="space.100">
        <SectionMessage appearance="error" title="PermitGuard could not load"><Text>{error}</Text></SectionMessage>
        <Button isDisabled={busy || seeding} onClick={load}>Retry</Button>
      </Stack>
    );
  }
  if (!data) return <Inline space="space.100"><Spinner /><Text>Checking permit context…</Text></Inline>;

  const board = data.mode === 'board'
    ? [...(data.board || [])].sort((a, b) => a.score - b.score) : [];
  const counts = {
    blocked: board.filter((x) => x.verdict === 'NOT READY').length,
    caution: board.filter((x) => x.verdict === 'READY WITH CAUTION').length,
    ready: board.filter((x) => x.verdict === 'READY FOR HUMAN APPROVAL').length,
  };
  const hazardousPairs = new Set(board.flatMap((x) => (x.conflictDetails || [])
    .filter((d) => d.hazardous)
    .map((d) => [x.permit.key, d.key].sort().join('|')))).size;
  const chartData = board.slice(0, 12).map((x) => ({
    permit: x.permit.key,
    score: x.score,
    verdict: x.verdict,
  }));

  return (
    <Stack space="space.200">
      <Heading as="h2">PermitGuard SIMOPS</Heading>
      <Text>Simultaneous-operations context before human approval. Decision support only — never an automatic work authorisation. Any blocker means NOT READY, whatever the score; the score only sets triage order.</Text>
      {actionError && (
        <SectionMessage appearance="error" title="Action failed"><Text>{actionError}</Text></SectionMessage>
      )}
      {data.mode === 'board' && data.truncated && (
        <SectionMessage appearance="warning" title="Project scan capped at 200 newest issues">
          <Text>Older permits in this project may hold conflicts this board cannot see. Check them manually, or split permits into their own project.</Text>
        </SectionMessage>
      )}
      {data.mode === 'issue' && (
        <Inline space="space.100"><Button isDisabled={busy || seeding} onClick={load}>Refresh</Button></Inline>
      )}
      {data.mode === 'board' && (
        <Inline space="space.100" alignBlock="center">
          <Button appearance={board.length ? 'default' : 'primary'} isDisabled={busy || seeding} onClick={seed}>
            {seeding ? 'Loading demo plant…' : 'Load demo plant'}
          </Button>
          <Button isDisabled={busy || seeding} onClick={load}>Refresh</Button>
          <Badge appearance="dangerBold">{counts.blocked}</Badge>
          <Text>not ready</Text>
          <Badge appearance="warningBold">{counts.caution}</Badge>
          <Text>caution</Text>
          <Badge appearance="successBold">{counts.ready}</Badge>
          <Text>ready for human approval</Text>
          <Text>· {board.length} assessed</Text>
          {hazardousPairs > 0 && <Text>· {hazardousPairs} hazardous SIMOPS pair{hazardousPairs === 1 ? '' : 's'}</Text>}
        </Inline>
      )}
      {data.mode === 'board' && (
        <Text>Load demo plant creates or reuses four sample permits in this project and refreshes a stale demo instead of duplicating it. Use a new empty project for the exact 25/75/75/100 board.</Text>
      )}
      {data.mode === 'board' && board.length > 0 && (board[0].blockers.length > 0 || board[0].warnings.length > 0) && (
        <SectionMessage appearance={board[0].blockers.length ? 'error' : 'warning'} title={`Fix first: ${board[0].permit.key} (${board[0].score}/100)`}>
          <Text>{board[0].nextAction}</Text>
        </SectionMessage>
      )}
      {data.mode === 'board' && chartData.length > 1 && (
        <HorizontalBarChart
          title="Readiness score by permit"
          subtitle="Lowest first — clear blockers before human approval"
          data={chartData}
          xAccessor="permit"
          yAccessor="score"
          colorAccessor="verdict"
          colorPalette={[
            { key: 'NOT READY', value: '#DE350B' },
            { key: 'READY WITH CAUTION', value: '#FF8B00' },
            { key: 'READY FOR HUMAN APPROVAL', value: '#00875A' },
          ]}
          height={240}
          hideMenu
        />
      )}
      {data.mode === 'board' && board.length > 12 && (
        <Text>Chart shows the 12 lowest-scoring of {board.length} permits.</Text>
      )}
      {data.mode === 'issue'
        ? <Assessment item={data.assessment} />
        : board.length
          ? (
            <Stack space="space.200">
              {board.slice(0, 50).map((item) => <Assessment key={item.permit.key} item={item} />)}
              {board.length > 50 && (
                <Text>Showing the 50 lowest-scoring permits of {board.length}; fix those first, then refresh.</Text>
              )}
            </Stack>
          )
          : (
            <SectionMessage appearance="information" title="No permits in this project yet">
              <Text>Click Load demo plant for four sample permits, or add PermitType:, Area:, Asset:, Start: and End: lines (future ISO timestamps with timezone), plus Isolation:, SOP:/SOPStatus: and CompetencyExpiry:, to an issue description and assign the person in charge.</Text>
            </SectionMessage>
          )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
