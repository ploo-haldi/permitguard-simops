import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge, Button, Heading, HorizontalBarChart, Inline, Lozenge, ProgressBar,
  SectionMessage, Spinner, Stack, Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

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
  const typeLabel = p.permitTypes?.length > 1 ? p.permitTypes.join(' + ') : p.permitType;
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
          Checks: {CHECK_LABELS.map(([key, label]) => `${label}: ${item.checks[key]}`).join(' · ')}
        </Text>
      )}
      {item.conflicts?.length > 0 && (
        <Text>SIMOPS conflict with: {item.conflicts.join(', ')}</Text>
      )}
      {item.nextAction && <Text>Next fix: {item.nextAction}</Text>}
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
      {!item.blockers.length && !item.warnings.length && (
        <SectionMessage appearance="success" title="No SIMOPS blockers found">
          <Text>Evidence checked: time window, area/asset, isolation, critical controls, SOP status and competency expiry. A competent human approver still decides.</Text>
        </SectionMessage>
      )}
    </Stack>
  );
}

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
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
    setBusy(true);
    setActionError('');
    try {
      const result = await invoke('seedDemo', { projectKey: data.projectKey });
      setData({ mode: 'board', projectKey: data.projectKey, board: result.board, truncated: result.truncated });
    } catch (e) { setActionError(e?.message || 'Demo seed failed.'); }
    setBusy(false);
  };

  if (error && !data) {
    return (
      <Stack space="space.100">
        <SectionMessage appearance="error" title="PermitGuard could not load"><Text>{error}</Text></SectionMessage>
        <Button isDisabled={busy} onClick={load}>Retry</Button>
      </Stack>
    );
  }
  if (!data) return <Inline space="space.100"><Spinner /><Text>Checking permit context…</Text></Inline>;

  const board = data.mode === 'board' ? data.board : [];
  const counts = {
    blocked: board.filter((x) => x.verdict === 'NOT READY').length,
    caution: board.filter((x) => x.verdict === 'READY WITH CAUTION').length,
    ready: board.filter((x) => x.verdict === 'READY FOR HUMAN APPROVAL').length,
  };
  const chartData = board.slice(0, 12).map((x) => ({
    permit: x.permit.key,
    score: x.score,
    verdict: x.verdict,
  }));

  return (
    <Stack space="space.200">
      <Heading as="h2">PermitGuard SIMOPS</Heading>
      <Text>Simultaneous-operations context before human approval. Decision support only — never an automatic work authorisation.</Text>
      {actionError && (
        <SectionMessage appearance="error" title="Action failed"><Text>{actionError}</Text></SectionMessage>
      )}
      {data.mode === 'board' && data.truncated && (
        <SectionMessage appearance="warning" title="Project scan capped at 200 newest issues">
          <Text>Older permits in this project may hold conflicts this board cannot see. Check them manually, or split permits into their own project.</Text>
        </SectionMessage>
      )}
      {data.mode === 'issue' && (
        <Inline space="space.100"><Button isDisabled={busy} onClick={load}>Refresh</Button></Inline>
      )}
      {data.mode === 'board' && (
        <Inline space="space.100" alignBlock="center">
          <Button appearance="primary" isDisabled={busy} onClick={seed}>
            {busy ? 'Loading demo plant…' : 'Load demo plant'}
          </Button>
          <Button isDisabled={busy} onClick={load}>Refresh</Button>
          <Badge appearance="dangerBold">{counts.blocked}</Badge>
          <Text>not ready</Text>
          <Badge appearance="warningBold">{counts.caution}</Badge>
          <Text>caution</Text>
          <Badge appearance="successBold">{counts.ready}</Badge>
          <Text>ready for human approval</Text>
        </Inline>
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
              <Text>Click Load demo plant, or add PermitType:/Area:/Asset:/Start:/End: lines to an issue description.</Text>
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
