// Runnable checks behind sheets WR323-01..05 (client 2 validator, own checks; not the coder's tests).
// Run: NODE_PATH=<dir holding typescript> node --test sheets/checks/*.test.js   (render parts skip without TypeScript)
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const R = require('./tsxrender');
const { fakeApp, fakeDb, pass } = require('../../tests/harness');
const COCKPIT = path.join(R.root, 'features/cockpit/ui/CockpitPage.tsx');
const CALUI = path.join(R.root, 'features/calendar/ui/Calendar.tsx');
const CALSRV = path.join(R.root, 'features/calendar/server/msCalendar.js');
const src = f => fs.readFileSync(f, 'utf8');
const pad = n => String(n).padStart(2, '0');
const day = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const HALF = 1800000;

// Week of 2026-12-07 on Plant A Line 1: shift 06:00-14:00 local (16 half-hour windows a day), plant holiday on 2026-12-09,
// 1 zero row (MISSED-WINDOW) on 2026-12-07, 2 SOP misses on 2026-12-08.
function api(user, query) {
  delete require.cache[require.resolve(CALSRV)];
  const cal = require(CALSRV);
  const app = fakeApp();
  const db = fakeDb([
    [/FROM production_calendar/, { all: () => [{ id: 1, kind: 'holiday', site: 'Plant A', line: null, date_from: '2026-12-09', date_to: null, reason: 'Plant holiday' }] }],
    [/MISSED-WINDOW/, { get: (line, a) => ({ n: day(Date.parse(a)) === '2026-12-07' ? 1 : 0 }) }],
    [/MISSED_DEADLINE/, { get: (line, a) => ({ n: day(Date.parse(a)) === '2026-12-08' ? 2 : 0 }) }],
  ]);
  cal.register(app, { db, requireAuth: pass, forbidSystemAdmin: pass, logAudit: () => {}, cadenceRegimes: () => ({}), shiftPlans: () => [],
    planAt: () => ({}), canonLine: (s, l) => l, inScheduledShift: ms => { const h = new Date(ms).getHours(); return h >= 6 && h < 14; },
    slotAt: t => ({ slotMs: t, slotEndMs: t + HALF, endMs: t + HALF, lenMin: 30 }) });
  return app.call('GET', '/api/calendar/report', { user, query });
}
const PM = { username: 'plant.manager.1', role: 'Plant Manager' };
const ADMIN = { username: 'admin', role: 'Admin' };
const Q = { site: 'Plant A', line: 'Line 1', from: '2026-12-07' };

// the one cockpit line that mounts the week report, evaluated as real TSX with the given page state
function mountLine() {
  const l = src(COCKPIT).split('\n').filter(x => x.includes('data-testid="pm-calendar-report"'));
  return l;
}
function mount(state) {
  const l = mountLine();
  if (l.length !== 1) return { missing: true };
  const expr = l[0].trim().replace(/^\{/, '').replace(/\}$/, '');
  const CalendarReport = p => ({ type: 'CalendarReport', props: p });
  return R.evalTsxExpr(expr, { showAll: false, activeReportTab: 'waste_concerns', currentUser: null, authFetch: null, CalendarReport, ...state });
}
const shown = v => !!v && typeof v === 'object' && !v.missing;
// render the real CalendarReport (useState order: q, rep, msg)
function renderReport(preset) {
  const mod = R.loadTsx(CALUI, { react: R.fakeReact(preset), '@shared/BusyButton': { __esModule: true, default: p => ({ type: 'BusyButton', props: p }) },
    '@shared/panelKit': { API: '/api', card: {}, errText: () => '', hhmm: () => '', inp: {}, jsonInit: () => ({}), td: {}, th: {} } });
  return mod.CalendarReport({ authFetch: async () => ({ ok: false }) });
}
const tableRows = tree => R.find(tree, n => n.type === 'tbody').flatMap(b => R.find(b, n => n.type === 'tr')).map(tr => R.find(tr, n => n.type === 'td').map(R.text));
const skip = !R.ts && 'TypeScript not found (set NODE_PATH or QNX_TS): render checks need it';

test('WR323-01 normal: the plant manager opens the week report on his report screen and it equals the API', { skip }, async () => {
  assert.match(src(COCKPIT), /import \{ CalendarReport \} from '@features\/calendar\/ui\/Calendar';/);
  const af = async () => ({ ok: true });
  const v = mount({ currentUser: PM, authFetch: af });
  assert.ok(shown(v), 'mount renders for the plant manager');
  assert.strictEqual(v.type, 'div'); assert.strictEqual(v.props['data-testid'], 'pm-calendar-report');
  const inner = R.find(v, n => n.type === 'CalendarReport');
  assert.strictEqual(inner.length, 1); assert.strictEqual(inner[0].props.authFetch, af, 'CalendarReport gets the page authFetch');
  const r = await api(PM, Q);
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body.days.map(d => [d.date, d.status, d.scheduled_windows, d.planned_min]), [
    ['2026-12-07', 'Scheduled', 16, 480], ['2026-12-08', 'Scheduled', 16, 480], ['2026-12-09', 'Not scheduled', 0, 0],
    ['2026-12-10', 'Scheduled', 16, 480], ['2026-12-11', 'Scheduled', 16, 480], ['2026-12-12', 'Scheduled', 16, 480], ['2026-12-13', 'Scheduled', 16, 480]]);
  assert.deepStrictEqual(r.body.totals, { scheduled_windows: 96, planned_min: 2880, zero_rows: 1, sop_misses: 2, scheduled_days: 6 });
  assert.strictEqual(r.body.zero_row_pct, 1);
  const ui = tableRows(renderReport({ 0: Q, 1: r.body }));
  assert.deepStrictEqual(ui[0], ['2026-12-07', 'Scheduled', '16', '480', '1', '0']);
  assert.deepStrictEqual(ui[1], ['2026-12-08', 'Scheduled', '16', '480', '0', '2']);
  assert.deepStrictEqual(ui[2], ['2026-12-09', 'Not scheduled (Plant holiday)', '0', '0', '-', '-']);
  assert.deepStrictEqual(ui[7], ['Total', '6 scheduled days', '96', '2880', '1', '2']);
});

test('WR323-02 edge: only on the Waste & Concerns and All tabs, once, after the period report; no user -> nothing; days clamped', { skip }, async () => {
  const af = async () => ({});
  assert.ok(shown(mount({ currentUser: PM, authFetch: af, showAll: true, activeReportTab: 'all' })), 'All tab');
  for (const tab of ['planned_vs_actual', 'target_achievement', 'oee_decomposition', 'downtime_breakdown', 'defect_rejection', 'waste_yield', 'shift_trends'])
    assert.ok(!shown(mount({ currentUser: PM, authFetch: af, activeReportTab: tab })), 'hidden on tab ' + tab);
  assert.ok(!shown(mount({ currentUser: null, authFetch: af })), 'no user, no view, no crash');
  const lines = src(COCKPIT).split('\n');
  const i = lines.findIndex(x => x.includes('data-testid="pm-calendar-report"'));
  const p = lines.findIndex(x => x.includes('data-testid="pm-period-report"'));
  assert.strictEqual(mountLine().length, 1, 'mounted once'); assert.ok(i > p && i - p <= 2, 'right after the period report');
  for (const [d, n] of [['1', 1], ['0', 7], ['31', 31], ['99', 31], ['x', 7]]) {
    const r = await api(PM, { ...Q, days: d });
    assert.strictEqual(r.body.days.length, n, 'days=' + d);
  }
  const m = await api(PM, { ...Q, from: '2026-12-29' });
  assert.deepStrictEqual(m.body.days.map(x => x.date).slice(2, 4), ['2026-12-31', '2027-01-01'], 'the week crosses the year end');
});

test('WR323-03 refusal: other roles get no view; bad requests are refused 400; Show is disabled until plant, line and week are given', { skip }, async () => {
  for (const role of ['Supervisor', 'Machine Operator'])
    assert.ok(!shown(mount({ currentUser: { username: 'x', role }, authFetch: () => {} })), role + ' gets no week report view');
  for (const [k, v] of [['line', ''], ['site', ''], ['from', '07/12/2026'], ['from', '']]) {
    const r = await api(PM, { ...Q, [k]: v });
    assert.strictEqual(r.status, 400, k + '=' + JSON.stringify(v)); assert.match(r.body.error, /site, line and from/);
  }
  const btn = t => R.find(t, n => n.type === 'BusyButton')[0];
  assert.strictEqual(btn(renderReport({})).props.disabled, true, 'empty form: Show disabled');
  assert.strictEqual(btn(renderReport({ 0: { site: 'Plant A', line: 'Line 1', from: '' } })).props.disabled, true, 'no week: disabled');
  assert.strictEqual(btn(renderReport({ 0: Q })).props.disabled, false, 'all given: enabled');
  assert.strictEqual(R.find(renderReport({}), n => n.type === 'table').length, 0, 'no table before a report');
});

test('WR323-04 neighbour regression: period report, safety card, losses gate, report component and the route are unchanged', { skip }, async () => {
  const s = src(COCKPIT);
  assert.ok(s.includes(`{(showAll || activeReportTab === 'waste_concerns') && <div data-testid="pm-period-report"><PeriodReport authFetch={authFetch} /></div>}`));
  assert.ok(s.includes(`{(showAll || activeReportTab === 'waste_concerns') && <HandoverSafetyCard authFetch={authFetch} scopeQs={scopeRef.current.qs} />}`));
  assert.ok(s.includes(`{currentUser && ['Plant Manager', 'Continuous Improvement Lead', 'Admin'].includes(currentUser.role) && <LossesUsdPanel authFetch={authFetch} />}`));
  const c = src(CALUI);
  assert.ok(c.includes('export function CalendarReport({ authFetch }: { authFetch: AF })'), 'CalendarReport props unchanged');
  assert.strictEqual(R.byTestId(renderReport({}), 'calendar-report').length, 1);
  const a = await api(ADMIN, Q), p = await api(PM, Q);
  assert.strictEqual(a.status, 200); assert.strictEqual(p.status, 200);
  assert.deepStrictEqual(p.body, a.body, 'plant manager and admin get the same week report');
});

test('WR323-05 role variant: plant manager and admin see the view; CI lead, supervisor, technician, operator and system administrator do not', { skip }, async () => {
  const af = () => {};
  for (const role of ['Plant Manager', 'Admin'])
    assert.ok(shown(mount({ currentUser: { username: 'u', role }, authFetch: af })), role + ' sees it');
  for (const role of ['Continuous Improvement Lead', 'Supervisor', 'Maintenance Technician', 'Machine Operator', 'System Administrator', '', 'plant manager'])
    assert.ok(!shown(mount({ currentUser: { username: 'u', role }, authFetch: af })), JSON.stringify(role) + ' does not');
  const tabs = mount({ currentUser: PM, authFetch: af, showAll: true, activeReportTab: 'all' });
  assert.strictEqual(R.find(tabs, n => n.type === 'CalendarReport').length, 1);
});
