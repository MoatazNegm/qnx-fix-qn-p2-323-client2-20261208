# Fix task QN-P2-323: the plant manager has no week report view

## Bug
QN Lean MS-07 (production calendar): the weekly report of a line (scheduled windows, planned minutes, zero rows, SOP misses per
day) exists in the API (`GET /api/calendar/report`) and in the UI component `CalendarReport` (`features/calendar/ui/Calendar.tsx`,
data-testid `calendar-report`), but the component is mounted only in the admin Settings page (tab "Shifts, calendar & quality",
`admin-tab-ms`). The plant manager has no admin tab, so he cannot read the week report in the UI. The platform text (test 323,
step 4097, sub-step 7) says "the plant manager reads the weekly report ... UI equals the API".

## Evidence
Judge, two independent runs (op2901, op2908): all calendar numbers are right; the only defect is that the plant manager has no
week-report view (no `admin-tab-ms`, no `calendar-report` on his screens). The admin's week-report table equals the API.

## Expected behaviour
The plant manager (and the admin) can open the week report from the plant manager's report screen
(`features/cockpit/ui/CockpitPage.tsx`, the report area where `pm-period-report` / `PeriodReport` is shown, about line 1017),
wrapped in `<div data-testid="pm-calendar-report">`, using the existing `CalendarReport` (pass it `authFetch`). It shows the same
numbers as the API. Nothing else on the page changes. Other roles see no new view.

## Boundary (change ONLY these files)
- `features/cockpit/ui/CockpitPage.tsx` (mount the report for the plant manager)
- `features/calendar/ui/Calendar.tsx` (only if `CalendarReport` needs a small prop change, e.g. a plant/line chooser)
- `features/calendar/server/msCalendar.js` (read-only for this task; the report route, lines ~127-154, must keep answering
  the plant manager 200)

Everything else is a STUB (same export names, no behaviour) or a test: `client/src/shared/*`, other `features/*/ui/*` imports of
CockpitPage, `tests/harness.js`. Do not change the stubs; the master drops them when merging.

## Module test
`node --test tests/*.test.js` (Node 20+, no install). TSX is checked statically (no build). Before the fix the BUG test fails;
after it all pass. Add at least 5 test cases of your own in `tests/` (normal, edge, refusal, neighbour regression, role variant).

## Return
Publish your fixed slice as a NEW public repo and send its name back as the result of this task.
