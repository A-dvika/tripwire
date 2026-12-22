import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  BarChart, Box, Button, DynamicTable, Heading, Inline, Label, Link, Lozenge, SectionMessage,
  Spinner, Stack, Tab, TabList, TabPanel, Tabs, Text, TextArea, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

/** invoke() that always resolves: failures come back as { error }. */
const call = (fn, payload) => invoke(fn, payload).catch((e) => ({ error: String(e?.message ?? e) }));

const Failure = ({ error, title = 'Something went wrong' }) =>
  error ? <SectionMessage appearance="error" title={title}><Text>{error}</Text></SectionMessage> : null;

const SimulatedBanner = ({ show, source, sample }) =>
  show ? (
    <SectionMessage appearance="discovery" title="You are looking at simulated history">
      <Text>{source}. Load the sample or import your own finished work under "Your data".</Text>
    </SectionMessage>
  ) : sample ? (
    <SectionMessage appearance="discovery" title="Includes fictional sample history">
      <Text>{source}. Replace it with your own history under "Your data".</Text>
    </SectionMessage>
  ) : null;

const IssueKey = ({ id, simulated }) =>
  !simulated && /^[A-Z][A-Z0-9]+-\d+$/.test(id) ? <Link href={`/browse/${id}`} openNewTab>{id}</Link> : <Text>{id}</Text>;

const table = (headings, rows) => ({
  head: { cells: headings.map((h) => ({ key: h, content: h })) },
  rows: rows.map(({ key, cells }) => ({ key, cells: cells.map((content, i) => ({ key: `${key}-${i}`, content })) })),
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : '—';
};
const trailText = (trail) => (trail?.length ? trail.map(shortDate).join(' → ') : '—');

/** The open epic in this project whose promise has been rewritten the most. */
function SpotlightEpic({ open }) {
  const e = [...open].filter((x) => x.moves > 0).sort((a, b) => b.moves - a.moves || (a.chance ?? 101) - (b.chance ?? 101))[0];
  if (!e) return null;
  const odds = e.state === 'broken' ? 'The first date has passed, so the useful question now is which new date to share.' : e.chance === null ? 'There is not enough similar history to give odds yet.' : `Chance of landing by the first date: ${e.chance}%.`;
  return (
    <SectionMessage appearance="warning" title={`${e.id} "${e.title}" was first planned for ${shortDate(e.originalDue)}. It's now due ${shortDate(e.due)}.`}>
      <Stack space="space.100">
        <Text>{`Plan history: ${trailText(e.trail)} (changed ${e.moves}×). Plans change, and that's normal. Tripwire keeps the history so it shapes the next plan instead of being lost.`}</Text>
        <Text>{odds}</Text>
        {e.safeDue && <Text>{`A date this team can likely keep (80%): ${shortDate(e.safeDue)}. If anyone outside the team still expects ${shortDate(e.originalDue)}, now is the easy time to reset it.`}</Text>}
      </Stack>
    </SectionMessage>
  );
}

const Stat = ({ value, label }) => (
  <Box padding="space.200" backgroundColor="color.background.neutral">
    <Stack space="space.050" alignInline="center">
      <Heading size="large">{value}</Heading>
      <Text>{label}</Text>
    </Stack>
  </Box>
);

// ---------------------------------------------------------------- Check a promise

function Result({ f }) {
  if (!f) return null;
  const simulated = f.evidence.simulated || f.evidence.sample;
  return (
    <Stack space="space.300">
      <SimulatedBanner show={simulated} sample={f.evidence.sample} source={f.evidence.source} />
      {f.forecastDays ? (
        <Stack space="space.200">
          <SectionMessage
            appearance={f.onTimeProbability >= 0.7 ? 'success' : 'warning'}
            title={f.onTimeProbability >= 0.7
              ? `${f.plannedDays} days is a date your team can keep.`
              : `${f.plannedDays} days would stretch your team. ${f.forecastDays.p80} days is a date you can keep.`}
          >
            <Text>
              {`Similar work finished within ${f.plannedDays} days ${Math.round(f.onTimeProbability * 100)}% of the time. `}
              {f.onTimeProbability >= 0.7 ? 'Go ahead.' : `Share ${f.forecastDays.p80} days, or keep ${f.plannedDays} by trimming scope.`}
              {f.topMissReasons?.[0] ? ` Plan early for the usual risk: ${f.topMissReasons[0].reason}.` : ''}
            </Text>
          </SectionMessage>
          <Inline space="space.200" shouldWrap>
            <Stat value={`${f.plannedDays} days`} label="The date you were about to share" />
            <Stat value={`${Math.round(f.onTimeProbability * 100)}%`} label="Chance it lands in time" />
            <Stat value={`${f.forecastDays.p50} days`} label="Coin-flip date (50%)" />
            <Stat value={`${f.forecastDays.p80} days`} label="A date you can keep (80%)" />
          </Inline>
          {f.curve?.length > 1 && (
            <BarChart
              title="If you promise this many days, how often did similar work finish in time? (%)"
              data={f.curve.map((p) => ({ promise: `${p.days}d`, chance: p.chance }))}
              xAccessor="promise"
              yAccessor="chance"
            />
          )}
        </Stack>
      ) : (
        <SectionMessage title="Not enough comparable history to give a number" appearance="information">
          <Text>{f.note}</Text>
        </SectionMessage>
      )}
      {f.topMissReasons?.length > 0 && (
        <Stack space="space.050">
          <Heading size="small">What usually got in the way of similar work</Heading>
          {f.topMissReasons.map((r) => (
            <Text key={r.reason}>• {r.reason} ({r.count} of {r.of} similar efforts)</Text>
          ))}
        </Stack>
      )}
      {f.similar.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">The evidence: closest past work</Heading>
          <DynamicTable
            {...table(['Work', 'Title', 'How it went', 'Similarity'], f.similar.slice(0, 6).map((s) => ({
              key: s.id,
              cells: [
                <IssueKey id={s.id} simulated={simulated} />,
                s.title,
                s.outcome === 'cancelled'
                  ? <Lozenge appearance="neutral">cancelled</Lozenge>
                  : <Lozenge appearance={s.ratio <= 1.05 ? 'success' : s.ratio <= 1.5 ? 'warning' : 'danger'}>{`${s.ratio}× the promise`}</Lozenge>,
                `${Math.round(s.similarity * 100)}%`,
              ],
            })))}
          />
        </Stack>
      )}
      {f.tracked && <SectionMessage appearance="success" title="Forecast recorded"><Text>Tripwire will grade itself on this when the epic finishes. See Track record.</Text></SectionMessage>}
      {f.trackingNote && <Text>{f.trackingNote}</Text>}
      <Text>
        Based on {f.sampleSize} similar items out of {f.evidence.historyUsed}. Confidence: {f.confidence}. Source: {f.evidence.source}.
      </Text>
      {f.evidence.skipped > 0 && <Text>{f.evidence.skipped} epics could not be used: {f.evidence.skippedReasons.map((s) => `${s.count}× ${s.reason}`).join(', ')}</Text>}
    </Stack>
  );
}

function CheckTab() {
  const [form, setForm] = useState({ title: '', plannedDays: '20', components: '', id: '' });
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const run = async () => {
    setBusy(true);
    setError(null);
    const out = await call('forecast', { ...form, id: form.id.trim().toUpperCase(), plannedDays: Number(form.plannedDays) });
    if (out?.error) { setResult(null); setError(out.error); } else setResult(out);
    setBusy(false);
  };

  return (
    <Stack space="space.300">
      <Text>Before you give anyone a date, check it against what happened the last time you tried something like this. No tickets or estimates needed.</Text>
      <Stack space="space.100">
        <Label labelFor="title">What are you about to promise?</Label>
        <Textfield id="title" value={form.title} onChange={set('title')} placeholder="Migrate payments gateway to provider v2" />
        <Label labelFor="days">In how many days?</Label>
        <Textfield id="days" value={form.plannedDays} onChange={set('plannedDays')} />
        <Label labelFor="comp">Components (optional, comma separated)</Label>
        <Textfield id="comp" value={form.components} onChange={set('components')} placeholder="payments" />
        <Label labelFor="pid">Epic key, if it exists (optional: lets Tripwire grade itself later)</Label>
        <Textfield id="pid" value={form.id} onChange={set('id')} placeholder="PLAT-12" />
        <Inline>
          <Button appearance="primary" isDisabled={busy || !form.title || !(Number(form.plannedDays) > 0)} onClick={run}>
            {busy ? 'Checking…' : 'Check this promise'}
          </Button>
        </Inline>
      </Stack>
      <Failure error={error} />
      <Result f={result} />
    </Stack>
  );
}

// ---------------------------------------------------------------- Promises

const stateLook = { broken: 'danger', 'at risk': 'danger', watch: 'warning', 'on track': 'success', unknown: 'neutral' };

function PromisesTab() {
  const [data, setData] = useState(null);
  const load = useCallback(() => { setData(null); call('promises').then(setData); }, []);
  useEffect(() => { load(); }, [load]);
  if (!data) return <Inline space="space.100" alignBlock="center"><Spinner /><Text>Reading your epics and their due date history…</Text></Inline>;
  if (data.error) return <Failure error={data.error} />;
  const a = data.audit;
  return (
    <Stack space="space.400">
      <SimulatedBanner show={data.simulated} sample={data.sample} source={data.source} />
      <Inline><Button appearance="subtle" onClick={load}>Refresh</Button></Inline>
      <SpotlightEpic open={data.open} />
      <Stack space="space.200">
        <Heading size="medium">How well do our first plans hold?</Heading>
        {a.finished > 0 ? (
          <>
            {a.keptOnPaperPct - a.keptInFactPct >= 10 && (
              <SectionMessage appearance="warning" title={`Jira says ${a.keptOnPaperPct}% of work finished on time. Against the dates first promised, it was ${a.keptInFactPct}%.`}>
                <Text>{`${a.moved} of ${a.finished} finished epics changed date along the way. That is normal, but it hides the team's real pace, which is exactly what the next plan needs.`}</Text>
              </SectionMessage>
            )}
            <BarChart
              title="Finished on time (%)"
              data={[{ record: "On paper (today's due date)", pct: a.keptOnPaperPct }, { record: 'In fact (date first promised)', pct: a.keptInFactPct }]}
              xAccessor="record"
              yAccessor="pct"
            />
            <Inline space="space.200" shouldWrap>
              <Stat value={`${a.keptOnPaperPct}%`} label="On time on paper (today's due date)" />
              <Stat value={`${a.keptInFactPct}%`} label="On time in fact (the date first promised)" />
              <Stat value={`${a.moved} of ${a.finished}`} label="Finished work whose date was moved" />
              {a.hiddenLateDays > 0 && <Stat value={`${a.hiddenLateDays} days`} label={`Extra time the first plans didn't allow for (${a.hiddenCount} epics)`} />}
            </Inline>
            {a.rewritten.length > 0 && (
              <Stack space="space.100">
                <Heading size="small">Plans that changed along the way</Heading>
                <DynamicTable
                  {...table(['Work', 'Title', 'First plan', 'Actually took', 'Date changed'], a.rewritten.map((r) => ({
                    key: r.id,
                    cells: [<IssueKey id={r.id} simulated={data.simulated || data.sample} />, r.title, `${r.promisedDays} days`, `${r.actualDays} days`, `${r.moves}×`],
                  })))}
                />
              </Stack>
            )}
          </>
        ) : <Text>No finished epics with a due date yet. Load the sample history under "Your data" to see how this works.</Text>}
      </Stack>
      <Stack space="space.200">
        <Heading size="medium">Which open plans could use help now?</Heading>
        {data.open.length > 0 ? (
          <DynamicTable
            {...table(['Epic', 'Title', 'Plan history', 'Changed', 'Chance of the first date', 'Suggested date (80%)', 'Status'], data.open.map((e) => ({
              key: e.id,
              cells: [
                <IssueKey id={e.id} simulated={false} />, e.title, trailText(e.trail?.length ? e.trail : [e.originalDue]), `${e.moves}×`,
                e.chance === null ? 'not enough evidence' : `${e.chance}% (vs ${e.sampleSize} epics, ${e.basis === 'all past work' ? 'all past work' : 'similar work'})`,
                e.safeDue ? shortDate(e.safeDue) : '—',
                <Lozenge appearance={stateLook[e.state]}>{e.state === 'broken' ? `first date passed ${e.daysLate}d ago` : e.state === 'at risk' ? 'needs a new date' : e.state}</Lozenge>,
              ],
            })))}
          />
        ) : <Text>{data.projectKey ? `No open epics with a due date in ${data.projectKey} yet.` : 'No open epics with a due date that you can see.'}</Text>}
        {data.otherOpen > 0 && <Text>{`Showing ${data.projectKey} only. ${data.otherOpen} open epics in other projects are hidden here; ask the Rovo agent for the whole site.`}</Text>}
      </Stack>
    </Stack>
  );
}

// ---------------------------------------------------------------- Track record

function PendingRow({ row, onDone }) {
  const [days, setDays] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const grade = async (actualDays) => {
    setBusy(true);
    setError(null);
    const out = await call('resolve', { planId: row.planId, actualDays });
    setBusy(false);
    if (out?.error) setError(out.error); else onDone();
  };
  return (
    <Box padding="space.150" backgroundColor="color.background.neutral">
      <Stack space="space.100">
        <Text>{row.planId}: promised {row.plannedDays} days. Tripwire said {row.p50Days} (50%) or {row.p80Days} (80%).</Text>
        <Inline space="space.100" alignBlock="center">
          <Textfield value={days} onChange={(e) => setDays(e.target.value)} placeholder="Days it actually took" />
          <Button isDisabled={busy || !(Number(days) > 0)} onClick={() => grade(Number(days))}>Mark finished</Button>
          <Button isDisabled={busy} appearance="subtle" onClick={() => grade(null)}>It was cancelled</Button>
        </Inline>
        <Failure error={error} />
      </Stack>
    </Box>
  );
}

function TrackTab() {
  const [data, setData] = useState(null);
  const load = useCallback(() => call('accuracy').then(setData), []);
  useEffect(() => { load(); }, [load]);
  if (!data) return <Inline space="space.100" alignBlock="center"><Spinner /><Text>Grading…</Text></Inline>;
  if (data.error) return <Failure error={data.error} />;
  const b = data.backtest;
  const simulated = b.source.startsWith('simulated');
  return (
    <Stack space="space.400">
      <Stack space="space.200">
        <Heading size="medium">Live forecasts</Heading>
        <Text>Every forecast tied to an epic is kept, and graded when Jira shows that epic as finished. You can also grade one by hand.</Text>
        {data.status === 'too-few'
          ? <Text>{data.note}</Text>
          : <Text>{data.n} graded. {Math.round(data.p80Coverage * 100)}% finished within the safe promise (target 80%). Verdict: {data.status}.</Text>}
        {data.pendingList.map((row) => <PendingRow key={row.planId} row={row} onDone={load} />)}
        {data.gradedList.length > 0 && (
          <DynamicTable
            {...table(['Epic', 'Promised', 'Safe promise', 'Actually took', 'Result'], data.gradedList.map((r, i) => ({
              key: `${r.planId}-${i}`,
              cells: [
                r.planId, `${r.plannedDays} days`, `${r.p80Days} days`, r.cancelled ? '—' : `${r.actualDays} days`,
                <Lozenge appearance={r.cancelled ? 'neutral' : r.withinP80 ? 'success' : 'danger'}>{r.cancelled ? 'cancelled' : r.withinP80 ? 'held' : 'missed'}</Lozenge>,
              ],
            })))}
          />
        )}
      </Stack>
      <Stack space="space.200">
        <Heading size="medium">Would it have been right in the past?</Heading>
        <SimulatedBanner show={simulated} sample={b.source.includes('fictional sample')} source={b.source} />
        {b.status === 'too-few' ? <Text>{b.note}</Text> : (
          <>
            <Inline space="space.200" shouldWrap>
              <Stat value={`${b.tested}`} label="Finished items re-forecast, each without seeing itself" />
              <Stat value={`${Math.round(b.p80Coverage * 100)}%`} label="Finished within the safe promise (target 80%)" />
              <Stat value={`${Math.round(b.meanAbsErrorPct)}%`} label="Typical miss of the 50% forecast" />
            </Inline>
            <Text>This is a leave-one-out check of the method, and can use work that finished later. It is not a promise about future accuracy.</Text>
          </>
        )}
      </Stack>
    </Stack>
  );
}

// ---------------------------------------------------------------- Your data

function DataTab() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null);
  const [info, setInfo] = useState(null);
  const refresh = useCallback(() => call('historyInfo').then((i) => { if (i && !i.error) setInfo(i); }), []);
  useEffect(() => { refresh(); }, [refresh]);

  const run = async (fn) => {
    setBusy(true);
    const res = await call(fn, { text });
    setOut(res);
    if (fn === 'importCsv' && res?.ok) setText('');
    await refresh();
    setBusy(false);
  };

  return (
    <Stack space="space.200">
      <Heading size="medium">Bring your own history</Heading>
      <Text>Tripwire reads finished epics from Jira automatically. You can add past work from anywhere else by pasting a CSV. Required: title, and either planned_days + actual_days or start + due + resolved dates.</Text>
      {info?.count > 0 && <Text>{info.sample ? 'Loaded: fictional sample history' : 'Currently imported'}: {info.count} rows ({info.shipped} shipped, {info.cancelled} cancelled).</Text>}
      <Text>Optional columns final_planned_days and due_moves record how far each due date was moved, so imported work shows up in the plan history too.</Text>
      <TextArea value={text} onChange={(e) => setText(e.target.value)} placeholder="key,title,components,planned_days,actual_days,status,miss_reasons" />
      <Inline space="space.100">
        <Button appearance="primary" isDisabled={busy || !text.trim()} onClick={() => run('importCsv')}>{busy ? 'Working…' : 'Import CSV'}</Button>
        {!(info?.count > 0) && <Button isDisabled={busy} onClick={() => run('loadSample')}>Load fictional sample history (28 past epics)</Button>}
        {info?.count > 0 && <Button isDisabled={busy} onClick={() => run('clearCsv')}>{info.sample ? 'Remove sample history' : 'Clear imported history'}</Button>}
      </Inline>
      <Failure error={out?.error} title="Import failed" />
      {out?.ok === false && out.errors && <Failure error={out.errors.join(' ')} title="Could not import" />}
      {out?.ok === true && out.added !== undefined && (
        <SectionMessage appearance="success" title={out.sample ? `Loaded ${out.added} rows of fictional sample history` : `Imported ${out.added} rows${out.skipped?.length ? `, skipped ${out.skipped.length}` : ''}`}>
          {(out.skipped ?? []).slice(0, 5).map((s) => <Text key={s.row}>Row {s.row}: {s.reason}</Text>)}
        </SectionMessage>
      )}
    </Stack>
  );
}

// ----------------------------------------------------------------

const App = () => (
  <Stack space="space.300">
    <Stack space="space.050">
      <Heading size="large">Tripwire</Heading>
      <Text>Tripwire remembers every plan your team made, and turns that history into dates you can keep.</Text>
    </Stack>
    <Tabs id="hindsight-tabs">
      <TabList>
        <Tab>Plan health</Tab>
        <Tab>Check a date</Tab>
        <Tab>Track record</Tab>
        <Tab>Your data</Tab>
      </TabList>
      <TabPanel><Box paddingBlock="space.300"><PromisesTab /></Box></TabPanel>
      <TabPanel><Box paddingBlock="space.300"><CheckTab /></Box></TabPanel>
      <TabPanel><Box paddingBlock="space.300"><TrackTab /></Box></TabPanel>
      <TabPanel><Box paddingBlock="space.300"><DataTab /></Box></TabPanel>
    </Tabs>
  </Stack>
);

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
