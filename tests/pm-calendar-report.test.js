// QN-P2-323 fix tests (client 2): the plant manager reads the week report (CalendarReport) on his report screen.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { fakeApp, fakeDb, pass } = require('./harness');
const cal = require('../features/calendar/server/msCalendar');
const root = path.join(__dirname, '..');
const src = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const HALF_HOUR = 1800000;
function setup() {
  const app = fakeApp();
  const ctx = { db: fakeDb([[/COUNT/, { get: () => ({ n: 0 }) }]]), requireAuth: pass, forbidSystemAdmin: pass, logAudit: () => {},
    cadenceRegimes: () => ({}), shiftPlans: () => [], planAt: () => ({}), inScheduledShift: () => true, canonLine: (s, l) => l,
    slotAt: t => ({ slotMs: t, slotEndMs: t + HALF_HOUR, endMs: t + HALF_HOUR, lenMin: 30 }) };
  cal.register(app, ctx);
  return app;
}
const q = { site: 'Plant A', line: 'Line 1', from: '2026-12-07' };
const PM = { username: 'pm', role: 'Plant Manager', site: 'Plant A' };
const ADMIN = { username: 'admin', role: 'Admin' };

// the one JSX line that mounts the week report on the cockpit
function mountLine() {
  const lines = src('features/cockpit/ui/CockpitPage.tsx').split('\n').filter(l => /data-testid="pm-calendar-report"/.test(l));
  assert.strictEqual(lines.length, 1, 'exactly one pm-calendar-report mount');
  return lines[0];
}
// the role guard of that line, evaluated for a given user and tab (no build needed)
function visible(user, tab) {
  const l = mountLine();
  const m = l.match(/\{(\(showAll \|\| activeReportTab === '(\w+)'\) && currentUser && (\[[^\]]*\])\.includes\(currentUser\.role\))/);
  assert.ok(m, 'guard has the tab condition and a role list');
  const f = new Function('showAll', 'activeReportTab', 'currentUser', 'return !!(' + m[1] + ');');
  return f(tab === 'all', tab, user);
}

test('normal: the cockpit report area mounts CalendarReport with authFetch, wrapped in pm-calendar-report', () => {
  const l = mountLine();
  assert.match(l, /<div data-testid="pm-calendar-report"><CalendarReport authFetch=\{authFetch\} \/><\/div>/);
  assert.strictEqual(visible(PM, 'waste_concerns'), true);
  assert.strictEqual(visible(PM, 'all'), true, 'also in All Reports, like the period report');
});

test('role variant: plant manager and admin see it; CI Lead, supervisor, operator and no user do not', () => {
  assert.strictEqual(visible(ADMIN, 'waste_concerns'), true);
  for (const role of ['Continuous Improvement Lead', 'Supervisor', 'Operator', 'Quality', 'System Administrator'])
    assert.strictEqual(visible({ username: 'x', role }, 'waste_concerns'), false, role + ' sees no new view');
  assert.strictEqual(visible(null, 'all'), false);
});

test('edge: other report tabs do not show it; the mount sits next to the period report, once', () => {
  for (const tab of ['planned_vs_actual', 'target_achievement', 'oee_decomposition', 'shift_trends'])
    assert.strictEqual(visible(PM, tab), false, tab);
  const s = src('features/cockpit/ui/CockpitPage.tsx');
  const i = s.indexOf('data-testid="pm-period-report"'), j = s.indexOf('data-testid="pm-calendar-report"');
  assert.ok(i > 0 && j > i && j - i < 600, 'right after the period report');
  assert.strictEqual((s.match(/import \{ CalendarReport \} from '@features\/calendar\/ui\/Calendar';/g) || []).length, 1);
});

test('UI equals API: the plant manager gets the same week report as the admin (7 days, same numbers)', async () => {
  const a = await setup().call('GET', '/api/calendar/report', { user: PM, query: q });
  const b = await setup().call('GET', '/api/calendar/report', { user: ADMIN, query: q });
  assert.strictEqual(a.status, 200); assert.strictEqual(b.status, 200);
  assert.deepStrictEqual(a.body, b.body);
  assert.strictEqual(a.body.days.length, 7);
  assert.strictEqual(a.body.totals.scheduled_windows, 7 * 48);
  assert.strictEqual(a.body.totals.planned_min, 7 * 48 * 30);
  // the component reads exactly these fields
  for (const k of ['date', 'status', 'scheduled_windows', 'planned_min', 'zero_rows', 'sop_misses']) assert.ok(k in a.body.days[0], k);
});

test('refusal: the plant manager is refused 400 without a line, with a bad date, and without a plant', async () => {
  const app = setup();
  for (const query of [{ site: 'Plant A', from: '2026-12-07' }, { ...q, from: '07-12-2026' }, { line: 'Line 1', from: '2026-12-07' }]) {
    const r = await app.call('GET', '/api/calendar/report', { user: PM, query });
    assert.strictEqual(r.status, 400, JSON.stringify(query));
  }
});

test('neighbour regression: period report, losses panel gate and the admin Settings report are unchanged', () => {
  const s = src('features/cockpit/ui/CockpitPage.tsx');
  assert.match(s, /\{\(showAll \|\| activeReportTab === 'waste_concerns'\) && <div data-testid="pm-period-report"><PeriodReport authFetch=\{authFetch\} \/><\/div>\}/);
  assert.match(s, /\['Plant Manager', 'Continuous Improvement Lead', 'Admin'\]\.includes\(currentUser\.role\) && <LossesUsdPanel authFetch=\{authFetch\} \/>/);
  const c = src('features/calendar/ui/Calendar.tsx');
  assert.match(c, /export function CalendarReport\(\{ authFetch \}: \{ authFetch: AF \}\)/);
  assert.match(c, /export function CalendarAdmin\b/);
});

test('edge: the days parameter is clamped to 1..31 for the plant manager', async () => {
  const app = setup();
  const big = await app.call('GET', '/api/calendar/report', { user: PM, query: { ...q, days: '99' } });
  const one = await app.call('GET', '/api/calendar/report', { user: PM, query: { ...q, days: '1' } });
  assert.strictEqual(big.body.days.length, 31);
  assert.strictEqual(one.body.days.length, 1);
});
