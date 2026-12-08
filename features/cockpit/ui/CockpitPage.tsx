// Feature cockpit: CockpitPage (moved from the former single App component, client/src/App.tsx).
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Clock, Gauge, Layers, Target, TrendingUp, Wrench } from 'lucide-react';
import { useApp } from '@app/AppContext';
import { useCommonUi } from '@app/useCommonUi';
import { AndonPrioritySplit } from '@features/andon/ui/AndonAlerts';
import { CalendarReport } from '@features/calendar/ui/Calendar';
import { HandoverSafetyCard, WasteConcernsReport } from '@features/concerns/ui/Concerns';
import { LossesUsdPanel } from '@features/losses/ui/Losses';
import { PeriodReport } from '@features/site-time/ui/SiteTime';
import { BusyButton } from '@shared/BusyButton';
import { LoadingSpinner } from '@shared/LoadingSpinner';
import { downloadText, flatten, stampName, toCsv } from '@shared/csvExport';
import { barPct, fmtNum, hrs2, HrsMin, hrsNA, isNum, lossTxt, pctIf, pctNA, pctOf, pv, pv2 } from '@shared/format';
import { TableSearchBox } from '@shared/TableSearchBox';

export function CockpitPage() {
  const {
    activeReportTab, authFetch, cockpitData, currentUser, executiveReports, scopeRef, setActiveReportTab,
    setTableSearches, shiftSchedule, tableSearches,
  } = useApp();
  const { exportScopeLabel, getProcessedTableData } = useCommonUi();
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '800', color: '#fff' }}>Executive Management Cockpit & Loss Tree</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
            Decomposing Gross Time into the Six Big Losses with financial dollar translation.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <BusyButton type="button" className="btn btn-outline no-print" data-testid="cockpit-print" onClick={() => window.print()} aria-label="Print this report">Print</BusyButton> {/* v2.6.48 (Q-457) */}
          <BusyButton type="button" className="btn btn-outline no-print" data-testid="cockpit-export" aria-label="Export the figures of this page as CSV" disabled={!cockpitData && !executiveReports}
            onClick={() => { // v2.6.63 (Q-457 export): the on-screen cockpit figures (loss tree + reports 1-7), scope and time in the file name
              const rows: unknown[][] = [];
              if (cockpitData) flatten('Loss tree & KPIs', cockpitData, '', rows);
              // v2.6.64 (validator X3 gap 5): each report once: the server sends every report under a snake_case key and a camelCase
              // alias with the same value; a camelCase key whose value was already written under its snake_case key is skipped
              // v2.6.65 (validator v2.6.64 G3-5): the alias is found by its NAME (camelCase key whose snake_case twin is in the answer with
              // the same value, null or a number included); the value-only test skipped objects only, so a null report was written twice
              if (executiveReports) { const er = executiveReports as any;
                for (const k of Object.keys(er)) { const v = er[k];
                  // (names compared without case, '_' and 'and': wasteAndYieldLoss is the alias of waste_yield_loss)
                  const nm = (x: string) => x.toLowerCase().replace(/_/g, '').replace(/and/g, '');
                  if (/[A-Z]/.test(k) && Object.keys(er).some(o2 => o2 !== k && !/[A-Z]/.test(o2) && nm(o2) === nm(k) && JSON.stringify(er[o2] ?? null) === JSON.stringify(v ?? null))) continue;
                  flatten('Report: ' + k, v, '', rows); } }
              downloadText(stampName('cockpit', exportScopeLabel(), shiftSchedule?.site_tz), toCsv(['section', 'field', 'value'], rows));
            }}>Export CSV</BusyButton>
          <span
            className="badge badge-purple"
            data-balloon-title="Plant Overall Equipment Effectiveness"
            data-balloon-category="Lean Gold Standard"
            data-balloon-formula="Availability × Performance × Quality"
            data-balloon-benchmark="World-Class: ≥ 85.0%"
            data-balloon-desc="Aggregated operational efficiency across all active lines, measuring how effectively manufacturing time, speed, and output quality are utilized against planned production time."
          >
            Plant OEE: {pctNA(cockpitData?.plant_oee?.oee)}
          </span>
          <span
            className="badge badge-success"
            data-balloon-title="Product Count"
            data-balloon-category="Computed from raw rows"
            data-balloon-desc="Distinct products with production records, against products in master data. Missed windows are recorded as zero rows and pull the averages down."
          >
            Products: {cockpitData && cockpitData.summary ? `${cockpitData.summary.products_with_production} / ${cockpitData.summary.products_in_master_data}` : '-' /* v2.7.1 (QLean v2.6.74 port, pile F4-026): never 0 before the first answer */}
          </span>
          <span
            className="badge badge-success"
            data-balloon-title="Total Recoverable Financial Loss"
            data-balloon-category="Financial ROI"
            data-balloon-formula="(Downtime Loss + Speed Loss) × Hourly Cost + Scrap Cost"
            data-balloon-desc="Annualized bottom-line financial value recoverable by eliminating equipment availability downtime, speed throttling, and scrap defects."
          >
            Recoverable Opportunity: {cockpitData ? '$' + fmtNum(cockpitData?.financial_impact?.total_recoverable_opportunity_dollars) : '-'}
          </span>
        </div>
      </div>
            {/* v2.7.1 (QLean v2.6.74 port, pile F4-026, test 467 AS-08 step 4): until the first cockpit answer a spinner, not 'Products: 0' / '$0' */}
            {!cockpitData && <LoadingSpinner label="Loading the cockpit figures..." />}
      {currentUser && ['Plant Manager', 'Continuous Improvement Lead', 'Admin'].includes(currentUser.role) && <LossesUsdPanel authFetch={authFetch} />} {/* v2.6.48 (F-008) */}

      {/* 4 Core Top Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
        <div
          className="metric-box"
          data-balloon-title="Equipment Availability Rate"
          data-balloon-category="OEE Pillar 1"
          data-balloon-formula="Run Time / Planned Production Time"
          data-balloon-benchmark="Target: ≥ 90.0%"
          data-balloon-desc="Percentage of planned production time during which equipment is actively operating with zero breakdown or changeover stops."
        >
          <span className="metric-title">Availability</span>
          <span className="metric-val" style={{ color: '#60a5fa' }}>{pctNA(cockpitData?.plant_oee?.availability)}</span>
          <span className="metric-sub" data-testid="cockpit-availability-base">{/* v2.6.71 (OW-01-N1, test 1433): the base the figure really uses (no hard-coded 420m) */}Run Time / Planned Time{Number.isFinite(Number(cockpitData?.oee_decomposition?.base_minutes)) && Number(cockpitData?.oee_decomposition?.base_minutes) > 0 ? ` (${Math.round(Number(cockpitData.oee_decomposition.base_minutes))}m base)` : ''}</span>
        </div>
        <div
          className="metric-box"
          data-balloon-title="Equipment Performance Rate"
          data-balloon-category="OEE Pillar 2"
          data-balloon-formula="(Total Output × Ideal Cycle Time) / (Run Time × 60)"
          data-balloon-benchmark="Target: ≥ 95.0%"
          data-balloon-desc="Measures operating speed efficiency and throughput loss resulting from micro-stoppages and running below rated cycle speed."
        >
          <span className="metric-title">Performance</span>
          <span className="metric-val" style={{ color: '#34d399' }}>{pctNA(cockpitData?.plant_oee?.performance)}</span>
          <span className="metric-sub">Ideal Cycle × Output / Run Time</span>
        </div>
        <div
          className="metric-box"
          data-balloon-title="Quality (First Pass Yield)"
          data-balloon-category="OEE Pillar 3"
          data-balloon-formula="Good Output / Total Output"
          data-balloon-benchmark="Target: ≥ 99.0%"
          data-balloon-desc="Ratio of conforming defect-free units to total units manufactured. Reflects capacity wasted on rejects and scrap."
        >
          <span className="metric-title">Quality Rate</span>
          <span className="metric-val" style={{ color: '#a78bfa' }}>{pctNA(cockpitData?.plant_oee?.quality)}</span>
          <span className="metric-sub">Good Output / Total Output</span>
        </div>
        <div
          className="metric-box"
          data-balloon-title="Overall Equipment Effectiveness (OEE)"
          data-balloon-category="OEE Composite"
          data-balloon-formula="Availability × Performance × Quality"
          data-balloon-benchmark="World-Class: ≥ 85.0%"
          data-balloon-desc="Comprehensive Lean manufacturing benchmark evaluating true asset utilization. Computed directly from Excel formula AST without artificial clamping."
        >
          <span className="metric-title">Overall OEE</span>
          <span className="metric-val" style={{ color: '#f59e0b' }}>{pctNA(cockpitData?.plant_oee?.oee)}</span>
          <span className="metric-sub">A × P × Q (Exact Excel Parity)</span>
        </div>
      </div>

      {/* Six Big Losses Waterfall Breakdown */}
      <div className="card" style={{ marginBottom: '24px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Layers size={18} color="#3b82f6" /> Six Big Losses Waterfall & Financial Impact <span data-testid="waterfall-hourly-value">{isNum(cockpitData?.financial_impact?.hourly_production_value) ? `(Valued at $${fmtNum(cockpitData.financial_impact.hourly_production_value)}/Hour, the hourly production value set by the admin)` : '(no hourly production value set by the admin: dollar figures not available)'}</span>
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
          <div
            style={{ padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #64748b' }}
            data-balloon-title="Gross Calendar Time"
            data-balloon-category="Time Waterfall 1"
            data-balloon-desc="Total available calendar operating hours across active production shifts (e.g. 4 shifts × 8 hours = 32.0 gross hours)."
          >
            <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: '700' }}>1. GROSS TIME</div>
            <div style={{ fontSize: '20px', fontWeight: '800', margin: '6px 0' }} className="mono">{hrs2(cockpitData?.waterfall_hours?.gross_calendar_hours)}<HrsMin v={cockpitData?.waterfall_hours?.gross_calendar_hours} /></div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{cockpitData && cockpitData.summary ? (cockpitData.summary.records_count > 0 ? `${cockpitData.summary.records_count} records × avg ${Math.round((cockpitData.summary.total_planned_min || 0) / cockpitData.summary.records_count)} min planned` : 'no records') : '-' /* v2.7.1 (pile F4-026 on QN): '-' before the first answer, never 'no records' */}</div>
          </div>
          <div
            style={{ padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #ef4444' }}
            data-balloon-title="Breakdowns & Equipment Failures"
            data-balloon-category="Six Big Losses #1"
            data-balloon-desc="Unplanned downtime hours and direct financial losses caused by mechanical, electrical, or tooling breakdowns."
          >
            <div style={{ fontSize: '11px', color: '#f87171', fontWeight: '700' }}>2. BREAKDOWNS & STOPS</div>
            <div style={{ fontSize: '20px', fontWeight: '800', margin: '6px 0', color: '#f87171' }} className="mono">
              {cockpitData ? hrsNA(cockpitData?.waterfall_hours?.downtime_losses_hours ?? 0, true) : '-'}<HrsMin v={cockpitData?.waterfall_hours?.downtime_losses_hours} />
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {lossTxt(cockpitData ? cockpitData?.financial_impact?.downtime_loss_dollars : 0)} &bull; from the downtime log
            </div>
          </div>
          <div
            data-testid="waterfall-missed-windows"
            style={{ padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #b91c1c' }}
            data-balloon-title="Missed Windows"
            data-balloon-category="Loss Waterfall (ruling 26)"
            data-balloon-desc="Planned time of the slots in which nothing was recorded for an assigned product; each missed slot counts as a zero row."
          >
            <div style={{ fontSize: '11px', color: '#fca5a5', fontWeight: '700' }}>MISSED WINDOWS</div>
            <div style={{ fontSize: '20px', fontWeight: '800', margin: '6px 0', color: '#fca5a5' }} className="mono">
              {cockpitData ? hrsNA(cockpitData?.waterfall_hours?.missed_window_hours ?? 0, true) : '-'}<HrsMin v={cockpitData?.waterfall_hours?.missed_window_hours} />
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{cockpitData ? `${cockpitData?.waterfall_hours?.missed_windows ?? 0} slot(s) with nothing recorded` : '-' /* v2.7.1 (pile F4-026 on QN): no zero before the first answer */}</div>
          </div>
          <div
            style={{ padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #f59e0b' }}
            data-balloon-title="Setup & Tooling Changeovers"
            data-balloon-category="Six Big Losses #2 (SMED)"
            data-balloon-desc="Production time lost while stopping the machine to exchange tooling, sanitize parts, or calibrate guides between product runs."
          >
            <div style={{ fontSize: '11px', color: '#fbbf24', fontWeight: '700' }}>3. CHANGEOVER (SMED)</div>
            <div style={{ fontSize: '20px', fontWeight: '800', margin: '6px 0', color: '#fbbf24' }} className="mono">{cockpitData ? hrsNA(cockpitData?.waterfall_hours?.changeover_hours ?? 0, true) : '-'}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{cockpitData ? `${Math.round((cockpitData.waterfall_hours.changeover_hours||0)*60)}m recorded in changeover studies` : ''}</div>
          </div>
          <div
            style={{ padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #eab308' }}
            data-balloon-title="Reduced Speed & Minor Stoppages"
            data-balloon-category="Six Big Losses #3 & #4"
            data-balloon-desc="Throughput loss caused by operating equipment slower than design nameplate speed and brief micro-stoppages (<5 min)."
          >
            <div style={{ fontSize: '11px', color: '#fde047', fontWeight: '700' }}>4. SPEED & IDLING</div>
            <div style={{ fontSize: '20px', fontWeight: '800', margin: '6px 0', color: '#fde047' }} className="mono">
              {hrsNA(cockpitData?.waterfall_hours?.speed_losses_hours, true)}<HrsMin v={cockpitData?.waterfall_hours?.speed_losses_hours} />
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {lossTxt(cockpitData ? cockpitData?.financial_impact?.speed_loss_dollars : 0)}
            </div>
          </div>
          <div
            style={{ padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #ec4899' }}
            data-balloon-title="Quality Defects & Startup Scrap"
            data-balloon-category="Six Big Losses #5 & #6"
            data-balloon-desc="Equivalent operating time and material costs lost manufacturing defective, reworked, or scrapped parts."
          >
            <div style={{ fontSize: '11px', color: '#f472b6', fontWeight: '700' }}>5. SCRAP & DEFECTS</div>
            <div style={{ fontSize: '20px', fontWeight: '800', margin: '6px 0', color: '#f472b6' }} className="mono">
              {hrsNA(cockpitData?.waterfall_hours?.quality_losses_hours, true)}<HrsMin v={cockpitData?.waterfall_hours?.quality_losses_hours} />
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {lossTxt(cockpitData ? cockpitData?.financial_impact?.scrap_loss_dollars : 0)}
              {/* v2.6.64 (validator X1 D-a): scrap = Scrap disposition only; rework and other defect costs are named apart */}
              {(Number(cockpitData?.financial_impact?.rework_loss_dollars) > 0 || Number(cockpitData?.financial_impact?.other_defect_loss_dollars) > 0) && (
                <span data-testid="lt-defects-apart" style={{ display: 'block', fontSize: '11px' }}>
                  scrap only; rework ${Number(cockpitData?.financial_impact?.rework_loss_dollars || 0).toLocaleString()}, other dispositions ${Number(cockpitData?.financial_impact?.other_defect_loss_dollars || 0).toLocaleString()}
                </span>)}
            </div>
          </div>
          <div
            style={{ padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #10b981' }}
            data-balloon-title="Fully Productive Net Operating Time"
            data-balloon-category="True Value-Add"
            data-balloon-desc="True net value-adding production time: producing 100% defect-free parts at 100% rated cycle speed with zero Muda."
          >
            <div style={{ fontSize: '11px', color: '#34d399', fontWeight: '700' }}>6. FULLY PRODUCTIVE</div>
            <div style={{ fontSize: '20px', fontWeight: '800', margin: '6px 0', color: '#34d399' }} className="mono">
              {hrsNA(cockpitData?.waterfall_hours?.fully_productive_hours)}<HrsMin v={cockpitData?.waterfall_hours?.fully_productive_hours} />
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Net Value Output</div>
          </div>
        </div>
        {cockpitData?.waterfall_hours && cockpitData.waterfall_hours.planned_minus_run_hours !== undefined && (
          <div data-testid="waterfall-cross-check" style={{ marginTop: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
            Cross-check: planned - run time = {hrs2(cockpitData.waterfall_hours.planned_minus_run_hours)} ({hrs2(cockpitData.waterfall_hours.missed_window_hours)} missed windows, {hrs2(cockpitData.waterfall_hours.downtime_losses_hours)} in the downtime log, {hrs2(cockpitData.waterfall_hours.not_covered_by_downtime_log_hours)} not covered by the downtime log).
          </div>
        )}
        {(cockpitData?.waterfall_hours?.speed_excluded_products || []).length > 0 && (
          <div data-testid="speed-excluded-note" style={{ marginTop: '10px', fontSize: '12px', color: '#fbbf24' }}>
            Speed, OEE, speed loss and fully productive time exclude {cockpitData.waterfall_hours.speed_excluded_records} record(s) of product(s) without an ideal cycle time: {cockpitData.waterfall_hours.speed_excluded_products.join(', ')} (not available until the admin enters it). Their run time ({hrs2(cockpitData.waterfall_hours.run_excluded_hours)}) is part of Operating Time but not of the speed figures, so Operating Time - this run time - Performance Loss = Net Operating Time.
          </div>
        )}
        {cockpitData?.reliability && (
          <div data-testid="reliability-panel" style={{ marginTop: '14px', padding: '12px 14px', background: 'var(--bg-secondary)', borderRadius: '8px', fontSize: '12px' }}>
            <div style={{ fontWeight: 700, color: '#fff', marginBottom: '6px' }}>
              Reliability (MTBF / MTTR) &bull; Scope: {[cockpitData.scope?.plants, cockpitData.scope?.lines, cockpitData.scope?.products].map((x: any) => (Array.isArray(x) ? x.join(', ') : (x || 'all'))).join(' / ')}
            </div>
            <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', color: 'var(--text-muted)' }}>
              <span>MTBF: <strong style={{ color: '#34d399' }}>{cockpitData.reliability.mtbf_hours == null ? 'not available' : `${cockpitData.reliability.mtbf_hours} h`}</strong></span>
              <span>MTTR: <strong style={{ color: '#fbbf24' }}>{cockpitData.reliability.mttr_hours == null ? 'not available' : `${cockpitData.reliability.mttr_hours} h`}</strong></span>
              <span>Unplanned failures: <strong>{cockpitData.reliability.failures}</strong></span>
              <span>Run time: <strong>{fmtNum(cockpitData.reliability.run_hours)} h</strong></span>
              <span>Andon MTTA: <strong>{cockpitData.reliability.andon_mtta_min == null ? 'not available' : `${cockpitData.reliability.andon_mtta_min} min`}</strong></span>
              {/* v2.6.47 (test 317 MS-01): SLA met / missed and MTTA per raise priority from the raw andon rows */}
              {cockpitData.reliability.sla_text && <span data-testid="cockpit-andon-sla">{cockpitData.reliability.sla_text}</span>}
              {cockpitData.reliability.mtta_by_priority && Object.keys(cockpitData.reliability.mtta_by_priority).length > 0 && (
                <span data-testid="cockpit-andon-mtta-priority">MTTA by priority: <strong>{Object.entries(cockpitData.reliability.mtta_by_priority).map(([k, v]: any) => `${k} ${Number(v).toFixed(2)}`).join(', ')} min</strong></span>
              )}
              <AndonPrioritySplit r={cockpitData.reliability} tid="cockpit-andon" />
              <span data-testid="cockpit-andon-mttr" title="Andon MTTR: the technician's accepted resolution minus the first raise (the operator's acceptance is not repair time)">Andon MTTR: <strong>{cockpitData.reliability.andon_mttr_min == null ? 'not available' : `${cockpitData.reliability.andon_mttr_min} min`}</strong></span>
              {/* fix-2460 (499/8): time to close = the operator's acceptance (closed) minus the first raise, its own figure */}
              <span data-testid="cockpit-andon-time-to-close" title="Andon time to close: the operator's acceptance (closed) minus the first raise">Andon time to close: <strong>{cockpitData.reliability.andon_time_to_close_min == null ? 'not available' : `${cockpitData.reliability.andon_time_to_close_min} min`}</strong></span>
              {/* v2.4.45 (AK ruling 4): open = not accepted (resolved included), resolved = waiting for acceptance or rejection, closed = accepted */}
              {cockpitData.summary && cockpitData.summary.open_andons !== undefined && (
                <span data-testid="cockpit-andon-counts"
                  data-balloon-title="Andon counts" data-balloon-category="Andon terms"
                  data-balloon-desc="Open: every andon whose resolution is not accepted yet (raised, escalated, acknowledged, in progress or resolved). Resolved: resolved by the technician and waiting for acceptance or rejection. Closed: the resolution was accepted.">
                  Andons: <strong>{cockpitData.summary.open_andons}</strong> open ({cockpitData.summary.resolved_andons ?? 0} resolved, waiting for acceptance or rejection) &bull; <strong>{cockpitData.summary.closed_andons ?? 0}</strong> closed (resolution accepted)
                </span>
              )}
            </div>
            {(cockpitData.reliability.by_line || []).length > 0 && (
              <table style={{ width: '100%', marginTop: '8px', fontSize: '11px' }}>
                <thead><tr><th style={{ textAlign: 'left' }}>Line</th><th>MTBF (h)</th><th>MTTR (h)</th><th>Failures</th><th>Run (h)</th><th>Andon MTTA (min)</th><th>Andon MTTR (min)</th><th>Andon time to close (min)</th></tr></thead>
                <tbody>
                  {cockpitData.reliability.by_line.map((r: any) => (
                    <tr key={r.line}>
                      <td>{r.line}</td><td className="mono">{r.mtbf_hours ?? 'not available'}</td><td className="mono">{r.mttr_hours ?? 'not available'}</td>
                      <td className="mono">{r.failures}</td><td className="mono">{fmtNum(r.run_hours)}</td>
                      <td className="mono">{r.andon_mtta_min ?? 'not available'}</td><td className="mono">{r.andon_mttr_min ?? 'not available'}</td><td className="mono">{r.andon_time_to_close_min ?? 'not available'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style={{ marginTop: '6px', fontSize: '10px', color: 'var(--text-dim)' }}>{cockpitData.reliability.basis}</div>
          </div>
        )}
      </div>

      {/* Cross-Line Comparison Table */}
      {(() => {
        const processed = getProcessedTableData(cockpitData?.line_comparison, 'cross_line');
        return (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0 }}>Cross-Line Benchmarking Matrix</h3>
              <TableSearchBox searches={tableSearches} setSearches={setTableSearches}
                tableKey="cross_line"
                placeholder="Search line, cell, station..."
                totalCount={cockpitData?.line_comparison?.length || 0}
                filteredCount={processed.length}
              />
            </div>
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Line / Manufacturing Cell</th>
                    <th>Availability</th>
                    <th>Performance</th>
                    <th>Quality</th>
                    <th>Overall OEE</th>
                    <th>Critical Bottleneck Station</th>
                    <th>Action Priority</th>
                  </tr>
                </thead>
                <tbody>
                  {processed.length > 0 ? (
                    processed.map((lc: any, idx: number) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: '700' }}>{lc.label || lc.line}</td>
                        <td className="mono">{lc.availability == null ? (lc.no_data ? 'no data' : 'not available') : `${(lc.availability * 100).toFixed(1)}%`}</td>
                        <td className="mono">{lc.performance == null ? (lc.no_data ? 'no data' : 'not available') : `${(lc.performance * 100).toFixed(1)}%`}</td>
                        <td className="mono">{lc.quality == null ? (lc.no_data ? 'no data' : 'not available') : `${(lc.quality * 100).toFixed(1)}%`}</td>
                        <td>
                          {lc.oee == null ? <span className="mono" style={{ color: 'var(--text-muted)' }}>{lc.no_data ? 'no data' : 'not available'}</span> : <span className="badge badge-purple mono">{(lc.oee * 100).toFixed(1)}%</span>}
                        </td>
                        <td style={{ color: '#fbbf24', fontWeight: '600' }}>{lc.bottleneck_station || (lc.no_data ? '' : 'none logged')}</td>
                        <td>
                          {lc.no_data ? <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>no records</span> : <span className="badge badge-warning">Kaizen Focus</span>}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        {tableSearches['cross_line'] ? `No cross-line records matching "${tableSearches['cross_line']}" found.` : 'Loading comparison matrix...'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* 7 EXECUTIVE OPERATIONAL INTELLIGENCE & DEEP-DIVE REPORTS                 */}
      {/* ========================================================================= */}
      {(() => {
        if (!executiveReports) return (<div className="card" style={{ marginBottom: '24px', color: 'var(--text-muted)' }}>Executive reports load from the recorded production rows; none yet.</div>);
        const rep = executiveReports;

        const showAll = activeReportTab === 'all';

        return (
          <div style={{ marginTop: '28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: '800', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <BarChart3 size={20} color="#3b82f6" /> Executive Operational Intelligence & Analytical Reports
                </h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '4px 0 0 0' }}>
                  Dedicated analytics for Plant Manager & CI Lead: Planned vs. Actual, Target %, OEE decomposition, Downtime, Scrap Pareto, 8 Wastes, and Shift trends.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  { id: 'all', label: 'All Reports' },
                  { id: 'planned_vs_actual', label: '1. Planned vs Actual' },
                  { id: 'target_achievement', label: '2. Target %' },
                  { id: 'oee_decomposition', label: '3. OEE Waterfall' },
                  { id: 'downtime_breakdown', label: '4. Downtime' },
                  { id: 'defect_rejection', label: '5. Defects & Scrap' },
                  { id: 'waste_yield', label: '6. Waste & Loss' },
                  { id: 'shift_trends', label: '7. Shift Trends' },
                  { id: 'waste_concerns', label: '8. Waste & Concerns' }, // v2.6.63 (F-006 T4)
                ].map(tab => (
                  <BusyButton
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveReportTab(tab.id)}
                    className={`btn ${activeReportTab === tab.id ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '5px 10px', fontSize: '11px', fontWeight: activeReportTab === tab.id ? 700 : 500 }}
                  >
                    {tab.label}
                  </BusyButton>
                ))}
              </div>
            </div>

            {/* REPORT 1: PLANNED VS. ACTUAL PRODUCTION */}
            {(showAll || activeReportTab === 'planned_vs_actual') && (
              <div className="card" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <TrendingUp size={18} color="#3b82f6" /> 1. Planned vs. Actual Production Overview
                  </h3>
                  <span className="badge badge-info mono" style={{ fontSize: '12px' }}>
                    Good Yield: {fmtNum(rep?.plannedVsActual?.total_actual_good)} / {fmtNum(rep?.plannedVsActual?.total_planned_units)} Units
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '18px' }}>
                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #64748b' }}
                    data-balloon-title="Total Planned Production"
                    data-balloon-category="Production Plan"
                    data-balloon-desc="Aggregated scheduled production units planned across all active manufacturing lines."
                  >
                    <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: '700' }}>PLANNED UNITS</div>
                    <div style={{ fontSize: '22px', fontWeight: '800', margin: '4px 0', color: '#fff' }} className="mono">
                      {fmtNum(rep?.plannedVsActual?.total_planned_units)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target Volume</div>
                  </div>

                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #10b981' }}
                    data-balloon-title="Good Defect-Free Units"
                    data-balloon-category="Yield Conformance"
                    data-balloon-desc="Net salable, conforming manufactured units meeting full engineering quality specifications."
                  >
                    <div style={{ fontSize: '11px', color: '#34d399', fontWeight: '700' }}>ACTUAL GOOD UNITS</div>
                    <div style={{ fontSize: '22px', fontWeight: '800', margin: '4px 0', color: '#34d399' }} className="mono">
                      {fmtNum(rep?.plannedVsActual?.total_actual_good)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {pctOf(rep.plannedVsActual.total_actual_good, rep.plannedVsActual.total_planned_units)} of Target
                    </div>
                  </div>

                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #ef4444' }}
                    data-balloon-title="Total Quality Rejects & Scrap"
                    data-balloon-category="Scrap Rate"
                    data-balloon-desc="Manufactured parts rejected at in-line inspection gates or end-of-line optical testing."
                  >
                    <div style={{ fontSize: '11px', color: '#f87171', fontWeight: '700' }}>REJECTS & SCRAP</div>
                    <div style={{ fontSize: '22px', fontWeight: '800', margin: '4px 0', color: '#f87171' }} className="mono">
                      {rep.plannedVsActual.total_rejects}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {pctOf(rep.plannedVsActual.total_rejects, rep.plannedVsActual.total_actual_output)} Scrap Rate
                    </div>
                  </div>

                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #8b5cf6' }}
                    data-balloon-title="Overall Plan Achievement Rate"
                    data-balloon-category="Plan Fidelity"
                    data-balloon-desc="Ratio of actual defect-free units produced relative to planned schedule."
                  >
                    <div style={{ fontSize: '11px', color: '#a78bfa', fontWeight: '700' }}>ACHIEVEMENT RATE</div>
                    <div style={{ fontSize: '22px', fontWeight: '800', margin: '4px 0', color: '#a78bfa' }} className="mono">
                      {pctIf(rep.plannedVsActual.overall_achievement_pct, rep.plannedVsActual.total_planned_units)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Plant Schedule Cadence</div>
                  </div>
                </div>

                {/* Line by Line Breakdown */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                  {rep.plannedVsActual.line_breakdown.map((l: any, idx: number) => {
                    const pct = Number(l.planned) > 0 ? Math.min(100, Math.round((Number(l.good || 0) / Number(l.planned)) * 100)) : 0;
                    return (
                      <div
                        key={idx}
                        style={{ padding: '12px', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                        data-balloon-title={`Line Fidelity: ${l.line}`}
                        data-balloon-category="Manufacturing Cell"
                        data-balloon-benchmark={`OEE: ${pv(l.oee)}`}
                        data-balloon-desc={`Planned: ${l.planned} | Good: ${l.good} | Rejects: ${l.rejects} | Cadence Achievement: ${pctIf(l.achievement, l.planned)}`}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <strong style={{ fontSize: '13px', color: '#fff' }}>{l.line}</strong>
                          <span className={`badge ${l.achievement >= 95 ? 'badge-success' : 'badge-warning'} mono`} style={{ fontSize: '11px' }}>
                            {pctIf(l.achievement, l.planned)}
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                          Good: <strong style={{ color: '#fff' }}>{fmtNum(l?.good)}</strong> / Planned: {fmtNum(l?.planned)}
                        </div>
                        <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              background: pct >= 95 ? 'linear-gradient(90deg, #10b981, #059669)' : 'linear-gradient(90deg, #f59e0b, #d97706)',
                              borderRadius: '4px',
                              transition: 'width 0.4s ease'
                            }}
                          />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-dim)', marginTop: '6px' }}>
                          <span>Rejects: {l.rejects}</span>
                          <span className="mono">OEE: {pv(l.oee)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* REPORT 2: TARGET ACHIEVEMENT (%) */}
            {(showAll || activeReportTab === 'target_achievement') && (
              <div className="card" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Target size={18} color="#10b981" /> 2. Target Achievement & Cadence Pacing (%)
                  </h3>
                  <span className={`badge ${rep.targetAchievement.status === 'Exceeding' ? 'badge-purple' : rep.targetAchievement.status === 'On Target' ? 'badge-success' : 'badge-danger'}`}>
                    Status: {rep.targetAchievement.status}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '16px', alignItems: 'center', marginBottom: '16px' }}>
                  <div
                    style={{ padding: '20px', background: 'var(--bg-secondary)', borderRadius: '12px', textAlign: 'center', border: '1px solid var(--border-color)' }}
                    data-balloon-title="Overall Target Achievement"
                    data-balloon-category="Operational Efficiency"
                    data-balloon-formula="(Actual Conforming Units / Target Units) × 100"
                    data-balloon-benchmark="Target: ≥ 98.0%"
                    data-balloon-desc="Reflects the plant's overall ability to meet production cadence goals without falling behind or overproducing."
                  >
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Overall Achievement</div>
                    <div style={{ fontSize: '44px', fontWeight: '800', margin: '8px 0', color: rep.targetAchievement.overall_achievement_pct >= 95 ? '#34d399' : '#fbbf24' }} className="mono">
                      {pctIf(rep.targetAchievement.overall_achievement_pct, rep.targetAchievement.target_units)}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                      Delta: <strong style={{ color: rep.targetAchievement.delta_units >= 0 ? '#34d399' : '#f87171' }}>{rep.targetAchievement.delta_units > 0 ? `+${rep.targetAchievement.delta_units}` : rep.targetAchievement.delta_units} Units</strong> vs Plan
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {rep.targetAchievement.line_progress.map((lp: any, idx: number) => (
                      <div
                        key={idx}
                        style={{ padding: '12px 16px', background: 'var(--bg-secondary)', borderRadius: '8px' }}
                        data-balloon-title={`Pacing: ${lp.line}`}
                        data-balloon-category="Line Pacing"
                        data-balloon-desc={`Target: ${lp.target} | Actual: ${lp.actual} | Variance: ${lp.delta} units | Cadence Status: ${lp.on_pace ? 'On Pace' : 'Behind Pace'}`}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span style={{ fontWeight: 700, fontSize: '13px', color: '#fff' }}>{lp.line}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '12px', color: lp.delta >= 0 ? '#34d399' : '#f87171' }} className="mono">
                              {lp.delta >= 0 ? `+${lp.delta}` : lp.delta} units
                            </span>
                            <span className={`badge ${lp.on_pace ? 'badge-success' : 'badge-warning'} mono`} style={{ fontSize: '11px' }}>
                              {pctIf(lp.achievement_pct, lp.target)}
                            </span>
                          </div>
                        </div>
                        <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Number(lp.target) > 0 ? barPct(lp.achievement_pct) : 0}%`,
                              height: '100%',
                              background: lp.on_pace ? 'linear-gradient(90deg, #10b981, #059669)' : 'linear-gradient(90deg, #f59e0b, #ef4444)',
                              borderRadius: '4px'
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* REPORT 3: OEE AVAILABILITY × PERFORMANCE × QUALITY */}
            {(showAll || activeReportTab === 'oee_decomposition') && (
              <div className="card" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div>
                    <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Gauge size={18} color="#f59e0b" /> 3. OEE Factor Decomposition & Six Big Losses Waterfall
                    </h3>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      OEE = Availability &times; Performance &times; Quality, all from period sums (Availability = run / planned, Performance = net / run, Quality = good / total; plant totals are sums, not averages of averages). Availability ({pv2(rep.oeeDecomposition.availability_pct)}), Performance ({pv2(rep.oeeDecomposition.performance_pct)}), Quality ({pv2(rep.oeeDecomposition.quality_pct)}); OEE = {pv2(rep.oeeDecomposition.oee_pct)}
                    </div>
                  </div>
                  <span className="badge badge-purple mono" style={{ fontSize: '13px' }}>
                    Overall OEE: {pv(rep.oeeDecomposition.oee_pct)}
                  </span>
                </div>

                {/* Three Factor Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '18px' }}>
                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #3b82f6' }}
                    data-balloon-title="Availability Rate"
                    data-balloon-category="OEE Factor 1"
                    data-balloon-formula="Operating Time / Planned Production Time"
                    data-balloon-benchmark="Target: ≥ 90.0%"
                    data-balloon-desc="Fraction of planned production time the line is running without downtime stoppages or changeover delays."
                  >
                    <div style={{ fontSize: '11px', color: '#60a5fa', fontWeight: '700' }}>1. AVAILABILITY</div>
                    <div style={{ fontSize: '24px', fontWeight: '800', margin: '4px 0', color: '#60a5fa' }} className="mono">
                      {pv(rep.oeeDecomposition.availability_pct)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Operating Time / Planned</div>
                  </div>

                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #10b981' }}
                    data-balloon-title="Performance Rate"
                    data-balloon-category="OEE Factor 2"
                    data-balloon-formula="(Ideal Cycle Time × Total Output) / Operating Time"
                    data-balloon-benchmark="Target: ≥ 95.0%"
                    data-balloon-desc="Speed efficiency: evaluates whether equipment ran at design nameplate speed or experienced minor idling."
                  >
                    <div style={{ fontSize: '11px', color: '#34d399', fontWeight: '700' }}>2. PERFORMANCE</div>
                    <div style={{ fontSize: '24px', fontWeight: '800', margin: '4px 0', color: '#34d399' }} className="mono">
                      {pv(rep.oeeDecomposition.performance_pct)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Actual Speed / Ideal Speed</div>
                  </div>

                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #8b5cf6' }}
                    data-balloon-title="Quality Rate"
                    data-balloon-category="OEE Factor 3"
                    data-balloon-formula="Good Defect-Free Output / Total Output"
                    data-balloon-benchmark="Target: ≥ 99.0%"
                    data-balloon-desc="Yield efficiency: ratio of parts passing first inspection without rework, defects, or scrap."
                  >
                    <div style={{ fontSize: '11px', color: '#a78bfa', fontWeight: '700' }}>3. QUALITY</div>
                    <div style={{ fontSize: '24px', fontWeight: '800', margin: '4px 0', color: '#a78bfa' }} className="mono">
                      {pv(rep.oeeDecomposition.quality_pct)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Good Units / Total Units</div>
                  </div>

                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #f59e0b' }}
                    data-balloon-title="World-Class Benchmark Comparison"
                    data-balloon-category="Industry Benchmark"
                    data-balloon-benchmark="World Class: 85.0%"
                    data-balloon-desc="Standard global benchmark for manufacturing excellence. Gap analysis highlights high-leverage Kaizen opportunities."
                  >
                    <div style={{ fontSize: '11px', color: '#fbbf24', fontWeight: '700' }}>COMPOSITE OEE</div>
                    <div style={{ fontSize: '24px', fontWeight: '800', margin: '4px 0', color: '#fbbf24' }} className="mono">
                      {pv(rep.oeeDecomposition.oee_pct)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                      Benchmark: 85.0% ({rep.oeeDecomposition.oee_pct == null ? 'not available' : rep.oeeDecomposition.oee_pct >= 85.0 ? '+Ahead' : `${(rep.oeeDecomposition.oee_pct - 85.0).toFixed(1)}% Gap`})
                    </div>
                  </div>
                </div>

                {/* Waterfall Losses Table */}
                <div className="table-container">
                  <table style={{ width: '100%', fontSize: '12px' }}>
                    <thead>
                      <tr>
                        <th>OEE Waterfall Category</th>
                        <th>Calendar Minutes</th>
                        <th>% of Gross Calendar</th>
                        <th>Loss Type / Stage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rep.oeeDecomposition.waterfall_losses.map((wl: any, idx: number) => (
                        <tr key={idx} style={{ background: wl.impact_type === 'final' ? 'rgba(16, 185, 129, 0.08)' : undefined, fontStyle: wl.impact_type === 'cross_check' ? 'italic' : undefined }}>
                          <td style={{ fontWeight: wl.impact_type === 'baseline' || wl.impact_type === 'final' ? 700 : 500, color: wl.impact_type === 'loss' ? '#f87171' : '#fff' }}>
                            {wl.category}
                          </td>
                          <td className="mono" style={{ fontWeight: 600 }}>{wl.minutes == null ? 'not available' : Number(wl.minutes).toFixed(1) + ' min'}</td>
                          <td className="mono">{pv(wl.pct_of_base)}</td>
                          <td>
                            <span className={`badge ${wl.impact_type === 'baseline' ? 'badge-info' : wl.impact_type === 'loss' ? 'badge-danger' : wl.impact_type === 'subtotal' ? 'badge-warning' : wl.impact_type === 'cross_check' ? 'badge-purple' : wl.impact_type === 'excluded' ? 'badge-neutral' : 'badge-success'}`}>
                              {wl.impact_type === 'cross_check' ? 'CROSS-CHECK' : wl.impact_type.toUpperCase()}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* REPORT 4: PLANNED VS UNPLANNED DOWNTIME */}
            {(showAll || activeReportTab === 'downtime_breakdown') && (
              <div className="card" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Clock size={18} color="#ef4444" /> 4. Planned vs. Unplanned Downtime Analysis
                  </h3>
                  <span className="badge badge-warning mono" style={{ fontSize: '12px' }}>
                    Total Stoppages: {rep.downtimeBreakdown.total_minutes} min ({((rep.downtimeBreakdown.total_minutes) / 60).toFixed(1)} hrs)
                  </span>
                </div>

                {/* Ratio Visual Bar */}
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
                    <span style={{ color: '#38bdf8', fontWeight: 600 }}>
                      Planned Downtime: {rep.downtimeBreakdown.planned_minutes}m ({pctIf(rep.downtimeBreakdown.planned_pct, rep.downtimeBreakdown.total_minutes)})
                    </span>
                    <span style={{ color: '#f87171', fontWeight: 600 }}>
                      Unplanned Downtime: {rep.downtimeBreakdown.unplanned_minutes}m ({pctIf(rep.downtimeBreakdown.unplanned_pct, rep.downtimeBreakdown.total_minutes)})
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '14px', background: 'rgba(255,255,255,0.08)', borderRadius: '7px', display: 'flex', overflow: 'hidden' }}>
                    <div
                      style={{ width: `${barPct(rep.downtimeBreakdown.planned_pct)}%`, height: '100%', background: 'linear-gradient(90deg, #0284c7, #38bdf8)' }}
                      data-balloon-title="Planned Maintenance & SMED"
                      data-balloon-category="Scheduled Downtime"
                      data-balloon-desc="Controlled downtime for scheduled changeovers, cleaning, and routine preventative maintenance."
                    />
                    <div
                      style={{ width: `${barPct(rep.downtimeBreakdown.unplanned_pct)}%`, height: '100%', background: 'linear-gradient(90deg, #ef4444, #dc2626)' }}
                      data-balloon-title="Unplanned Equipment Breakdowns"
                      data-balloon-category="Unplanned Stoppages"
                      data-balloon-desc="Unscheduled line stoppages caused by mechanical failure, sensor faults, jams, or safety trips."
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px' }}>
                  {/* Unplanned Table */}
                  <div style={{ background: 'var(--bg-secondary)', padding: '14px', borderRadius: '8px' }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#f87171', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <AlertTriangle size={15} /> Top Unplanned Breakdown Causes
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {rep.downtimeBreakdown.top_unplanned_causes.map((c: any, idx: number) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', background: 'rgba(239, 68, 68, 0.08)', borderRadius: '6px' }}>
                          <div>
                            <div style={{ fontSize: '12px', fontWeight: 600, color: '#fff' }}>{c.cause}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{c.category} &bull; {c.events} occurrences</div>
                          </div>
                          <span className="mono" style={{ fontSize: '13px', fontWeight: 700, color: '#fca5a5' }}>{c.duration_min}m</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Planned Table */}
                  <div style={{ background: 'var(--bg-secondary)', padding: '14px', borderRadius: '8px' }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#38bdf8', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Wrench size={15} /> Top Planned & Scheduled Stoppages
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {rep.downtimeBreakdown.top_planned_causes.map((c: any, idx: number) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', background: 'rgba(56, 189, 248, 0.08)', borderRadius: '6px' }}>
                          <div>
                            <div style={{ fontSize: '12px', fontWeight: 600, color: '#fff' }}>{c.cause}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{c.category} &bull; {c.events} occurrences</div>
                          </div>
                          <span className="mono" style={{ fontSize: '13px', fontWeight: 700, color: '#7dd3fc' }}>{c.duration_min}m</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* REPORT 5: DEFECT AND REJECTION RATES */}
            {(showAll || activeReportTab === 'defect_rejection') && (
              <div className="card" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertTriangle size={18} color="#ec4899" /> 5. Defect Pareto & Rejection Rate by Manufacturing Stage
                  </h3>
                  <span className="badge badge-success mono" style={{ fontSize: '12px' }}>
                    First Pass Yield (FPY): {pctIf(rep.defectRejectionRates.first_pass_yield_pct, rep.plannedVsActual?.total_actual_output)}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px' }}>
                  {/* Defects by Type Pareto */}
                  <div style={{ background: 'var(--bg-secondary)', padding: '14px', borderRadius: '8px' }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#fff', marginBottom: '12px' }}>
                      Defect Pareto by Root Signature
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {rep.defectRejectionRates.defects_by_type.map((d: any, idx: number) => (
                        <div
                          key={idx}
                          data-balloon-title={`Defect: ${d.defect_type}`}
                          data-balloon-category="Scrap Signature"
                          data-balloon-desc={`Defects count: ${d.total_defects} | Scrap Loss: $${d.total_cost} | Share of scrap: ${d.share_pct}%`}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                            <span style={{ color: '#fff', fontWeight: 600 }}>{d.defect_type}</span>
                            <span className="mono" style={{ color: '#f472b6' }}>{d.total_defects} units (${d.total_cost})</span>
                          </div>
                          <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ width: `${d.share_pct}%`, height: '100%', background: '#ec4899', borderRadius: '3px' }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Defects by Stage */}
                  <div style={{ background: 'var(--bg-secondary)', padding: '14px', borderRadius: '8px' }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#fff', marginBottom: '12px' }}>
                      Failure & Rejection Rate by Stage
                    </h4>
                    <div className="table-container">
                      <table style={{ width: '100%', fontSize: '12px' }}>
                        <thead>
                          <tr>
                            <th>Line</th>{/* v2.6.63 (F-006 T4, audit D-b): the rows are grouped by line, not by stage */}
                            <th>Defect Count</th>
                            <th>Rejection %</th>
                            <th>Primary Anomaly</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rep.defectRejectionRates.defects_by_stage.map((s: any, idx: number) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 600 }}>{s.stage}</td>
                              <td className="mono">{s.defect_count}</td>
                              <td>
                                <span className={`badge ${s.rejection_rate <= 1.0 ? 'badge-success' : 'badge-warning'} mono`}>
                                  {s.rejection_rate}%
                                </span>
                              </td>
                              <td style={{ color: '#fbbf24', fontSize: '11px' }}>{s.primary_defect}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* REPORT 6: WASTE AND YIELD LOSS */}
            {(showAll || activeReportTab === 'waste_yield') && (
              <div className="card" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Layers size={18} color="#8b5cf6" /> 6. Lean 8-Wastes (TIMWOODS) & Financial Yield Loss
                  </h3>
                  <span className="badge badge-danger mono" style={{ fontSize: '12px' }}>
                    Total Waste Impact: ${fmtNum(rep?.wasteAndYieldLoss?.total_waste_loss_dollars)}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '16px' }}>
                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #ef4444' }}
                    data-balloon-title="Direct Scrap Material Loss"
                    data-balloon-category="Cost of Poor Quality"
                    data-balloon-desc="Direct financial loss of raw material and wasted stamping sheets that cannot be salvaged."
                  >
                    <div style={{ fontSize: '11px', color: '#f87171', fontWeight: 700 }}>DIRECT SCRAP COST</div>
                    <div style={{ fontSize: '22px', fontWeight: '800', margin: '4px 0', color: '#f87171' }} className="mono">
                      ${fmtNum(rep?.wasteAndYieldLoss?.total_scrap_cost_dollars)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Irrecoverable scrap</div>
                  </div>

                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #f59e0b' }}
                    data-balloon-title="Secondary Rework & Retooling"
                    data-balloon-category="Rework Expense"
                    data-balloon-desc="Labor and station costs required to deburr, reweld, or touch up defective assemblies."
                  >
                    <div style={{ fontSize: '11px', color: '#fbbf24', fontWeight: 700 }}>SECONDARY REWORK</div>
                    <div style={{ fontSize: '22px', fontWeight: '800', margin: '4px 0', color: '#fbbf24' }} className="mono">
                      {rep?.wasteAndYieldLoss?.rework_cost_dollars != null ? '$' + fmtNum(rep?.wasteAndYieldLoss?.rework_cost_dollars) : 'not recorded'}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Labor & offline buffing</div>
                  </div>

                  <div
                    style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '8px', borderLeft: '4px solid #10b981' }}
                    data-balloon-title="First Pass Yield (FPY)"
                    data-balloon-category="Lean Efficiency"
                    data-balloon-desc="Percentage of products completed right first time without requiring inspection rejection or secondary rework."
                  >
                    <div style={{ fontSize: '11px', color: '#34d399', fontWeight: 700 }}>FIRST PASS YIELD (FPY)</div>
                    <div style={{ fontSize: '22px', fontWeight: '800', margin: '4px 0', color: '#34d399' }} className="mono">
                      {pctIf(rep.wasteAndYieldLoss.fpy_pct, rep.plannedVsActual?.total_actual_output)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Right First Time Metric</div>
                  </div>
                </div>

                {/* 8-Wastes Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                  {rep.wasteAndYieldLoss.eight_wastes_distribution.map((w: any, idx: number) => (
                    <div
                      key={idx}
                      style={{ padding: '12px', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                      data-balloon-title={`Lean Waste: ${w.waste}`}
                      data-balloon-category="TIMWOODS Distribution"
                      data-balloon-desc={`Financial loss: $${fmtNum(w?.cost_dollars)} | Share of total operational waste: ${w.share_pct}%`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span style={{ fontWeight: 600, fontSize: '12px', color: '#fff' }}>{w.waste}</span>
                        <span className="mono" style={{ fontSize: '12px', fontWeight: 700, color: '#fca5a5' }}>
                          ${fmtNum(w?.cost_dollars)}
                        </span>
                      </div>
                      <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ width: `${w.share_pct}%`, height: '100%', background: 'linear-gradient(90deg, #8b5cf6, #ec4899)', borderRadius: '3px' }} />
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px', textAlign: 'right' }}>
                        {w.share_pct}% of total waste
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* REPORT 7: CURRENT SHIFT STATUS & TREND VS PREVIOUS SHIFTS */}
            {(showAll || activeReportTab === 'shift_trends') && (
              <div className="card" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div>
                    <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Activity size={18} color="#10b981" /> 7. Current Shift Status & Multi-Shift Trend Progression
                    </h3>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Active: {rep.shiftTrends.active_shift} &bull; Elapsed: {rep.shiftTrends.active_shift_run_hours}h
                    </div>
                  </div>
                  <span className="badge badge-success mono" style={{ fontSize: '12px' }}>
                    {rep.shiftTrends.active_shift_pacing}
                  </span>
                </div>

                {/* Current Shift Pacing Bar */}
                <div style={{ padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px', marginBottom: '16px', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontWeight: 700, fontSize: '13px', color: '#fff' }}>
                      Active Shift Output: <span className="mono" style={{ color: '#34d399' }}>{rep.shiftTrends.active_shift_output}</span> / Target: {rep.shiftTrends.active_shift_target} Units
                    </span>
                    <span className="badge badge-info mono">
                      {(Number(rep.shiftTrends.active_shift_target) > 0 && Number.isFinite(Number(rep.shiftTrends.active_shift_output))) ? `${((Number(rep.shiftTrends.active_shift_output) / Number(rep.shiftTrends.active_shift_target)) * 100).toFixed(1)}% Paced` : 'n/a Paced'}
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '10px', background: 'rgba(255,255,255,0.08)', borderRadius: '5px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Number(rep.shiftTrends.active_shift_target) > 0 ? barPct(Math.round((Number(rep.shiftTrends.active_shift_output || 0) / Number(rep.shiftTrends.active_shift_target)) * 100)) : 0}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #10b981, #059669)',
                        borderRadius: '5px'
                      }}
                    />
                  </div>
                </div>

                {/* Historical Trend Table */}
                <div className="table-container">
                  <table style={{ width: '100%', fontSize: '12px' }}>
                    <thead>
                      <tr>
                        <th>Shift Cycle</th>
                        <th>Timestamp / Shift Identifier</th>
                        <th>Total Output (Units)</th>
                        <th>OEE %</th>
                        <th>Downtime (min)</th>
                        <th>First Pass Yield (FPY)</th>
                        <th>Trend Direction</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rep.shiftTrends.trend_history.map((th: any, idx: number) => {
                        const isCurrent = th.shift_code === 'Current';
                        return (
                          <tr key={idx} style={{ background: isCurrent ? 'rgba(59, 130, 246, 0.12)' : undefined, fontWeight: isCurrent ? 700 : 500 }}>
                            <td>
                              <span className={`badge ${isCurrent ? 'badge-primary' : 'badge-info'}`}>
                                {th.shift_code}
                              </span>
                            </td>
                            <td>{th.date}</td>
                            <td className="mono">{fmtNum(th?.output)}</td>
                            <td>
                              <span className="badge badge-purple mono">{pv(th.oee_pct)}</span>
                            </td>
                            <td className="mono" style={{ color: th.dt_min <= 45 ? '#34d399' : '#f87171' }}>
                              {th.dt_min}m
                            </td>
                            <td className="mono">{th.fpy_pct}%</td>
                            <td>
                              {idx > 0 && th.oee_pct >= rep.shiftTrends.trend_history[idx - 1].oee_pct ? (
                                <span style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <ArrowUpRight size={14} /> Improving
                                </span>
                              ) : idx > 0 ? (
                                <span style={{ color: '#f87171', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <ArrowDownRight size={14} /> Declining
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-dim)' }}>Baseline</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {/* v2.6.63 (F-006 T4): REPORT 8: WASTE & CONCERNS (date range, grouping, drill-down, CSV) */}
            {(showAll || activeReportTab === 'waste_concerns') && <WasteConcernsReport authFetch={authFetch} scopeQs={scopeRef.current.qs} />}
            {/* v2.6.64 (F-006 T4 'Also'): the handover safety items (read only) and the period report for the PM / CI Lead */}
            {(showAll || activeReportTab === 'waste_concerns') && <HandoverSafetyCard authFetch={authFetch} scopeQs={scopeRef.current.qs} />}
            {(showAll || activeReportTab === 'waste_concerns') && <div data-testid="pm-period-report"><PeriodReport authFetch={authFetch} /></div>}
            {/* QN-P2-323 (MS-07, test 323): the week report of a line for the plant manager (and the admin); other roles see no new view */}
            {(showAll || activeReportTab === 'waste_concerns') && currentUser && ['Plant Manager', 'Admin'].includes(currentUser.role) && <div data-testid="pm-calendar-report"><CalendarReport authFetch={authFetch} /></div>}
          </div>
        );
      })()}
    </div>
  );
}
