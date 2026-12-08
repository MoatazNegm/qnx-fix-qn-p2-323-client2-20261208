// Moved from client/src/MsPanels.tsx (QLean v2.6.72) when the client was split into feature modules.
import { useCallback, useEffect, useState } from 'react';
import BusyButton from '@shared/BusyButton';
import { type AF, API, card, errText, hhmm, inp, jsonInit, td, th } from '@shared/panelKit';

// ---------------------------------------------------------------- admin tab: shifts, calendar, time zones, quality thresholds

// ---------------------------------------------------------------- MS-07 production calendar
export function CalendarAdmin({ authFetch }: { authFetch: AF }) {
  const blank = { kind: 'stop', site: '', line: '', start: '', end: '', date_from: '', date_to: '', reason: '' };
  const [rows, setRows] = useState<any[] | null>(null);
  const [audit, setAudit] = useState<any[]>([]);
  const [f, setF] = useState<any>(blank);
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const r = await authFetch(`${API}/calendar`); setRows(r.ok ? await r.json() : []);
    const a = await authFetch(`${API}/calendar/audit`); setAudit(a.ok ? await a.json() : []);
  }, [authFetch]);
  useEffect(() => { load(); }, [load]);
  const add = async () => {
    setMsg('');
    const body: any = { kind: f.kind, site: f.site, line: f.line, reason: f.reason };
    if (f.kind === 'stop') { body.start = f.start ? new Date(f.start).toISOString() : ''; body.end = f.end ? new Date(f.end).toISOString() : ''; }
    if (f.kind === 'holiday' || f.kind === 'shutdown') { body.date_from = f.date_from; body.date_to = f.date_to || f.date_from; }
    const r = await authFetch(`${API}/calendar`, jsonInit('POST', body));
    if (!r.ok) setMsg(await errText(r)); else { setMsg('Calendar entry saved.'); setF(blank); await load(); }
  };
  const del = async (id: number) => { const r = await authFetch(`${API}/calendar/${id}`, { method: 'DELETE' }); if (!r.ok) setMsg(await errText(r)); else { setMsg('Entry removed (kept in the audit trail).'); await load(); } };
  const when = (e: any) => e.kind === 'stop' ? `${hhmm(e.start)} - ${hhmm(e.end)} (${e.minutes} min) ${String(e.start).slice(0, 10)}` : e.kind === 'unscheduled' ? 'always' : `${e.date_from}${e.date_to && e.date_to !== e.date_from ? ' to ' + e.date_to : ''}`;
  return (
    <div className="card" style={card} data-testid="calendar-admin">
      <h3 style={{ marginTop: 0 }}>Production calendar</h3>
      <p style={{ fontSize: 12, color: '#94a3b8' }}>Planned stops, plant holidays, line shutdowns and lines that are not scheduled. Windows in them give no zero row and no missed SOP, and count no planned time. A planned stop must start in the future. Only the admin changes the calendar.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <select aria-label="Kind" style={inp} value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>
          <option value="stop">Planned stop</option><option value="holiday">Plant holiday</option><option value="shutdown">Line shutdown</option><option value="unscheduled">Line not scheduled</option>
        </select>
        <input aria-label="Plant" style={inp} placeholder="Plant" value={f.site} onChange={e => setF({ ...f, site: e.target.value })} />
        <input aria-label="Line" style={inp} placeholder={f.kind === 'holiday' ? 'Line (blank = whole plant)' : f.kind === 'stop' ? 'Line (blank = whole plant)' : 'Line'} value={f.line} onChange={e => setF({ ...f, line: e.target.value })} />
        {f.kind === 'stop' && (<><input aria-label="Start" type="datetime-local" style={inp} value={f.start} onChange={e => setF({ ...f, start: e.target.value })} /><input aria-label="End" type="datetime-local" style={inp} value={f.end} onChange={e => setF({ ...f, end: e.target.value })} /></>)}
        {(f.kind === 'holiday' || f.kind === 'shutdown') && (<><input aria-label="From date" type="date" style={inp} value={f.date_from} onChange={e => setF({ ...f, date_from: e.target.value })} /><input aria-label="To date" type="date" style={inp} value={f.date_to} onChange={e => setF({ ...f, date_to: e.target.value })} /></>)}
        <input aria-label="Reason" style={{ ...inp, minWidth: 220 }} placeholder="Reason" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} />
        <BusyButton type="button" className="btn btn-outline qlean-ms-btn" onClick={add} disabled={!f.site || !f.reason}>Add</BusyButton>
      </div>
      {msg && <div data-testid="calendar-msg" style={{ marginTop: 8, fontSize: 13 }}>{msg}</div>}
      {rows === null ? <div>Loading...</div> : rows.length === 0 ? <div style={{ marginTop: 8, color: '#94a3b8' }}>No calendar entries.</div> : (
        <table style={{ width: '100%', marginTop: 8 }}><thead><tr><th style={th}>Kind</th><th style={th}>Plant / line</th><th style={th}>When</th><th style={th}>Reason</th><th style={th}>By</th><th style={th}></th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.id}><td style={td}>{r.kind}</td><td style={td}>{r.site}{r.line ? ' / ' + r.line : ''}</td><td style={td}>{when(r)}</td><td style={td}>{r.reason}</td><td style={td}>{r.created_by} {String(r.created_at).slice(0, 16).replace('T', ' ')}</td>
            <td style={td}><BusyButton type="button" onClick={() => del(r.id)}>Remove</BusyButton></td></tr>)}</tbody></table>
      )}
      {audit.length > 0 && (<details style={{ marginTop: 8 }}><summary>Audit trail ({audit.length})</summary>
        <table style={{ width: '100%' }}><thead><tr><th style={th}>Time</th><th style={th}>User</th><th style={th}>Action</th><th style={th}>Entry</th><th style={th}>Old</th><th style={th}>New</th></tr></thead>
          <tbody>{audit.map(a => <tr key={a.id}><td style={td}>{String(a.at).slice(0, 16)}</td><td style={td}>{a.by}</td><td style={td}>{a.action}</td><td style={td}>{a.entry_id}</td><td style={td}>{a.old ? `${a.old.kind} ${a.old.reason}` : ''}</td><td style={td}>{a.new ? `${a.new.kind || ''} ${a.new.reason || ''}` : ''}</td></tr>)}</tbody></table></details>)}
    </div>
  );
}
export function CalendarReport({ authFetch }: { authFetch: AF }) {
  const [q, setQ] = useState({ site: '', line: '', from: '' });
  const [rep, setRep] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const run = async () => {
    setMsg(''); setRep(null);
    const r = await authFetch(`${API}/calendar/report?site=${encodeURIComponent(q.site)}&line=${encodeURIComponent(q.line)}&from=${q.from}`);
    if (!r.ok) setMsg(await errText(r)); else setRep(await r.json());
  };
  return (
    <div className="card" style={card} data-testid="calendar-report">
      <h3 style={{ marginTop: 0 }}>Week report (scheduled time only)</h3>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input aria-label="Report plant" style={inp} placeholder="Plant" value={q.site} onChange={e => setQ({ ...q, site: e.target.value })} />
        <input aria-label="Report line" style={inp} placeholder="Line" value={q.line} onChange={e => setQ({ ...q, line: e.target.value })} />
        <input aria-label="Week start" type="date" style={inp} value={q.from} onChange={e => setQ({ ...q, from: e.target.value })} />
        <BusyButton type="button" className="btn btn-outline qlean-ms-btn" onClick={run} disabled={!q.site || !q.line || !q.from}>Show</BusyButton>
      </div>
      {msg && <div style={{ marginTop: 8 }}>{msg}</div>}
      {rep && (<table style={{ width: '100%', marginTop: 8 }}><thead><tr><th style={th}>Day</th><th style={th}>Status</th><th style={th}>Windows</th><th style={th}>Planned min</th><th style={th}>Zero rows</th><th style={th}>SOP misses</th></tr></thead>
        <tbody>{rep.days.map((d: any) => <tr key={d.date}><td style={td}>{d.date}</td><td style={td}>{d.status}{d.reason ? ` (${d.reason})` : ''}</td><td style={td}>{d.scheduled_windows}</td><td style={td}>{d.planned_min}</td><td style={td}>{d.status === 'Not scheduled' ? '-' : d.zero_rows}</td><td style={td}>{d.status === 'Not scheduled' ? '-' : d.sop_misses}</td></tr>)}
          <tr><td style={td}><b>Total</b></td><td style={td}>{rep.totals.scheduled_days} scheduled days</td><td style={td}>{rep.totals.scheduled_windows}</td><td style={td}>{rep.totals.planned_min}</td><td style={td}>{rep.totals.zero_rows}</td><td style={td}>{rep.totals.sop_misses}</td></tr></tbody></table>)}
      {rep && <div style={{ fontSize: 12, marginTop: 4 }}>Zero-row share of scheduled windows: {rep.zero_row_pct === null ? 'not available (no scheduled window)' : rep.zero_row_pct + ' %'}</div>}
    </div>
  );
}
