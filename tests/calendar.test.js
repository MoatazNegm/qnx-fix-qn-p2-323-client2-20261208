// Module test of the week report (MS-07) and where the plant manager reads it (slice only).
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

test('BUG (test 323 step 4097): the plant manager screen (CockpitPage) shows the week report (CalendarReport)', () => {
  const s = src('features/cockpit/ui/CockpitPage.tsx');
  assert.match(s, /import\s*\{[^}]*\bCalendarReport\b[^}]*\}\s*from\s*'@features\/calendar\/ui\/Calendar'/);
  assert.match(s, /<CalendarReport\b/);
  assert.match(s, /data-testid="pm-calendar-report"/);
});
test('neighbour: Calendar.tsx still exports CalendarReport with data-testid calendar-report', () => {
  const s = src('features/calendar/ui/Calendar.tsx');
  assert.match(s, /export function CalendarReport\b/);
  assert.match(s, /data-testid="calendar-report"/);
});
test('neighbour: the plant manager reads the report API (200, 7 days)', async () => {
  const r = await setup().call('GET', '/api/calendar/report', { user: { username: 'pm', role: 'Plant Manager', site: 'Plant A' }, query: q });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.days.length, 7);
});
test('neighbour: the admin reads the report API (200)', async () => {
  const r = await setup().call('GET', '/api/calendar/report', { user: { username: 'admin', role: 'Admin' }, query: q });
  assert.strictEqual(r.status, 200);
});
test('refusal: a report without from is refused 400', async () => {
  const r = await setup().call('GET', '/api/calendar/report', { user: { username: 'pm', role: 'Plant Manager' }, query: { site: 'Plant A', line: 'Line 1' } });
  assert.strictEqual(r.status, 400);
});
