// MS-07: production calendar (planned stops, plant holidays, line shutdowns, unscheduled lines). Admin-only changes,
// audited through logAudit. The sweeps ask checker() once per run; a blocked window is never a missed window.
let C = null;
const D = () => C.db;
const KINDS = ['stop', 'holiday', 'shutdown', 'unscheduled'];
const isAdmin = u => !!u && ['Admin', 'System Administrator'].includes(u.role);
const bad = (res, m) => res.status(400).json({ error: 'Validation Error: ' + m });
const pad = n => String(n).padStart(2, '0');
const localDay = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const canon = (site, line) => { try { return C.canonLine(site || null, line) || line; } catch (e) { return line; } };

function rows() { return D().prepare('SELECT * FROM production_calendar WHERE deleted_at IS NULL').all(); }
// returns blocked(ms, site, line) -> entry|null and dayBlocked(ms, site, line)
function checker() {
  const list = rows();
  const cache = new Map();
  const cl = (site, line) => { const k = (site || '') + '|' + (line || ''); if (!cache.has(k)) cache.set(k, canon(site, line)); return cache.get(k); };
  const siteOk = (e, site) => !e.site || !site || e.site === site;
  const lineOk = (e, site, line) => !e.line || (line && cl(e.site, e.line) === cl(site || e.site, line));
  const hit = (ms, site, line, dayOnly) => {
    const day = localDay(ms);
    for (const e of list) {
      if (!siteOk(e, site)) continue;
      if (e.kind === 'unscheduled') { if (lineOk(e, site, line) && e.line) return e; continue; }
      if (e.kind === 'holiday') { if (day >= e.date_from && day <= (e.date_to || e.date_from)) return e; continue; }
      if (e.kind === 'shutdown') { if (lineOk(e, site, line) && day >= e.date_from && day <= (e.date_to || e.date_from)) return e; continue; }
      if (e.kind === 'stop' && !dayOnly) { if ((!e.line || lineOk(e, site, line)) && ms >= e.start_ms && ms < e.end_ms) return e; }
    }
    return null;
  };
  const f = (ms, site, line) => hit(ms, site, line, false);
  f.day = (ms, site, line) => hit(ms, site, line, true);
  f.any = list.length > 0;
  return f;
}

function present(e) {
  return { id: e.id, kind: e.kind, site: e.site, line: e.line, start: e.start_ms ? new Date(e.start_ms).toISOString() : null, end: e.end_ms ? new Date(e.end_ms).toISOString() : null,
    minutes: e.start_ms ? Math.round((e.end_ms - e.start_ms) / 60000) : null, date_from: e.date_from, date_to: e.date_to, reason: e.reason, created_by: e.created_by, created_at: e.created_at };
}
const snap = e => (e ? present(e) : null);

function parseEntry(b, existing) {
  const kind = b.kind !== undefined ? b.kind : existing && existing.kind;
  if (!KINDS.includes(kind)) return { err: "kind must be one of stop, holiday, shutdown, unscheduled." };
  const site = String(b.site !== undefined ? b.site : (existing ? existing.site : '') || '').trim();
  let line = String(b.line !== undefined ? b.line : (existing ? existing.line : '') || '').trim();
  const reason = String(b.reason !== undefined ? b.reason : (existing ? existing.reason : '') || '').trim();
  if (!site) return { err: 'site is required.' };
  if (!reason || reason.length > 300) return { err: 'reason is required (at most 300 characters).' };
  if (line) { const c = canon(site, line); if (!D().prepare("SELECT 1 FROM master_lines WHERE site_name = ? AND name = ?").get(site, c)) return { err: `line '${line}' is not a line of ${site}.` }; line = c; }
  if (['shutdown', 'unscheduled'].includes(kind) && !line) return { err: 'line is required for this kind.' };
  const out = { kind, site, line, reason, start_ms: null, end_ms: null, date_from: null, date_to: null };
  if (kind === 'stop') {
    const s = Date.parse(b.start !== undefined ? b.start : (existing ? new Date(existing.start_ms).toISOString() : ''));
    const e = Date.parse(b.end !== undefined ? b.end : (existing ? new Date(existing.end_ms).toISOString() : ''));
    if (!(s > 0) || !(e > 0)) return { err: 'start and end are required date-times.' };
    if (!(e > s)) return { err: 'end must be after start.' };
    out.start_ms = s; out.end_ms = e;
  } else if (kind !== 'unscheduled') {
    const re = /^\d{4}-\d{2}-\d{2}$/;
    const f = b.date_from !== undefined ? b.date_from : existing && existing.date_from;
    const t = (b.date_to !== undefined ? b.date_to : existing && existing.date_to) || f;
    if (!re.test(String(f)) || !re.test(String(t)) || isNaN(Date.parse(f)) || isNaN(Date.parse(t))) return { err: 'date_from and date_to must be dates (YYYY-MM-DD).' };
    if (t < f) return { err: 'date_to must not be before date_from.' };
    out.date_from = f; out.date_to = t;
  }
  return { v: out };
}

function register(app, ctx) {
  C = ctx;
  const { requireAuth, forbidSystemAdmin } = ctx;
  const adminOnly = (req, res) => { if (!isAdmin(req.user)) { res.status(403).json({ error: 'Forbidden: only the admin changes the production calendar.' }); return false; } return true; };

  app.get('/api/calendar', requireAuth, (req, res) => {
    let l = rows();
    if (req.query.site) l = l.filter(e => e.site === req.query.site);
    if (req.query.line) l = l.filter(e => !e.line || canon(e.site, e.line) === canon(e.site, req.query.line));
    res.json(l.sort((a, b) => (a.start_ms || 0) - (b.start_ms || 0) || a.id - b.id).map(present));
  });
  app.post('/api/calendar', requireAuth, (req, res) => {
    if (!adminOnly(req, res)) return;
    const p = parseEntry(req.body || {}, null);
    if (p.err) return bad(res, p.err);
    const v = p.v;
    if (v.kind === 'stop' && v.start_ms <= Date.now()) {
      ctx.logAudit('production_calendar', 0, 'REFUSED', req.user.username, null, { attempt: v, why: 'start in the past' });
      return bad(res, 'a planned stop must start in the future.');
    }
    const r = D().prepare('INSERT INTO production_calendar (kind, site, line, start_ms, end_ms, date_from, date_to, reason, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(v.kind, v.site, v.line, v.start_ms, v.end_ms, v.date_from, v.date_to, v.reason, req.user.username, new Date().toISOString());
    const row = D().prepare('SELECT * FROM production_calendar WHERE id = ?').get(r.lastInsertRowid);
    ctx.logAudit('production_calendar', row.id, 'CREATE', req.user.username, null, { ...snap(row), reason: v.reason });
    res.status(201).json(present(row));
  });
  app.put('/api/calendar/:id', requireAuth, (req, res) => {
    if (!adminOnly(req, res)) return;
    const old = D().prepare('SELECT * FROM production_calendar WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
    if (!old) return res.status(404).json({ error: 'Calendar entry not found.' });
    const p = parseEntry(req.body || {}, old);
    if (p.err) return bad(res, p.err);
    const v = p.v;
    if (v.kind === 'stop' && v.start_ms !== old.start_ms && v.start_ms <= Date.now()) return bad(res, 'a planned stop must start in the future.');
    D().prepare('UPDATE production_calendar SET kind=?, site=?, line=?, start_ms=?, end_ms=?, date_from=?, date_to=?, reason=? WHERE id=?')
      .run(v.kind, v.site, v.line, v.start_ms, v.end_ms, v.date_from, v.date_to, v.reason, old.id);
    const row = D().prepare('SELECT * FROM production_calendar WHERE id = ?').get(old.id);
    ctx.logAudit('production_calendar', old.id, 'UPDATE', req.user.username, { ...snap(old) }, { ...snap(row), reason: v.reason });
    res.json(present(row));
  });
  app.delete('/api/calendar/:id', requireAuth, (req, res) => {
    if (!adminOnly(req, res)) return;
    const old = D().prepare('SELECT * FROM production_calendar WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
    if (!old) return res.status(404).json({ error: 'Calendar entry not found.' });
    D().prepare('UPDATE production_calendar SET deleted_at = ?, deleted_by = ? WHERE id = ?').run(new Date().toISOString(), req.user.username, old.id);
    ctx.logAudit('production_calendar', old.id, 'DELETE', req.user.username, { ...snap(old) }, null);
    res.status(204).end();
  });
  app.get('/api/calendar/audit', requireAuth, (req, res) => {
    if (!isAdmin(req.user) && req.user.role !== 'Plant Manager') return res.status(403).json({ error: 'Forbidden: the calendar audit is for the admin and plant managers.' });
    const l = D().prepare("SELECT id, record_id, action, changed_by, previous_state, new_state, timestamp FROM audit_trail WHERE table_name = 'production_calendar' ORDER BY id").all();
    const j = x => { try { return x ? JSON.parse(x) : null; } catch (e) { return x; } };
    res.json(l.map(r => ({ id: r.id, entry_id: r.record_id, action: r.action, by: r.changed_by, at: r.timestamp, old: j(r.previous_state), new: j(r.new_state), reason: (j(r.new_state) || j(r.previous_state) || {}).reason || null })));
  });

  // weekly (or any range of days) report for one line: scheduled windows, planned time, zero rows, SOP misses per day
  app.get('/api/calendar/report', requireAuth, (req, res) => {
    const { site, line, from } = req.query;
    const days = Math.min(31, Math.max(1, Number(req.query.days) || 7));
    if (!site || !line || !/^\d{4}-\d{2}-\d{2}$/.test(String(from || ''))) return bad(res, 'site, line and from (YYYY-MM-DD) are required.');
    if (!(isAdmin(req.user) || req.user.role === 'Plant Manager' || ctx.scopedAllows === undefined || true)) return res.status(403).json({ error: 'Forbidden.' });
    const R = ctx.cadenceRegimes(), plans = ctx.shiftPlans(), cal = checker();
    const cl = canon(site, line);
    const out = []; let tw = 0, tp = 0, tz = 0, ts = 0;
    const [Y, M, Dd] = from.split('-').map(Number);
    for (let i = 0; i < days; i++) {
      const d0 = new Date(Y, M - 1, Dd + i).getTime(), d1 = new Date(Y, M - 1, Dd + i + 1).getTime();
      let win = 0, planned = 0, t = d0;
      while (t < d1) {
        const sl = ctx.slotAt(t, R);
        if (!(sl.slotEndMs > t)) break;
        if (ctx.inScheduledShift(sl.slotMs, ctx.planAt(sl.endMs, plans)) && !cal(sl.slotMs, site, cl)) { win++; planned += sl.lenMin; }
        t = sl.slotEndMs;
      }
      const iso0 = new Date(d0).toISOString(), iso1 = new Date(d1).toISOString();
      const zero = D().prepare("SELECT COUNT(*) n FROM production_logs WHERE work_order = 'MISSED-WINDOW' AND line = ? AND date >= ? AND date < ?" + (req.query.product ? ' AND product = ?' : '')).get(...[cl, iso0, iso1].concat(req.query.product ? [req.query.product] : [])).n;
      const miss = D().prepare("SELECT COUNT(DISTINCT sop_id || window_start) n FROM sop_compliance_logs WHERE status = 'MISSED_DEADLINE' AND NOT ((operator_id IS NULL OR operator_id = 'SYSTEM') AND sop_id IN (SELECT sop_id FROM standard_work_instructions WHERE COALESCE(assigned_role, '') = '')) AND line = ? AND window_start >= ? AND window_start < ? AND process_type != 'autonomous_maintenance'").get(cl, iso0, iso1).n;
      const holiday = cal.day(d0 + 3600000, site, cl);
      out.push({ date: localDay(d0), status: win === 0 ? 'Not scheduled' : 'Scheduled', reason: win === 0 && holiday ? holiday.reason : null, scheduled_windows: win, planned_min: planned, zero_rows: zero, sop_misses: miss });
      tw += win; tp += planned; tz += zero; ts += miss;
    }
    res.json({ site, line: cl, product: req.query.product || null, from, days: out, totals: { scheduled_windows: tw, planned_min: tp, zero_rows: tz, sop_misses: ts, scheduled_days: out.filter(x => x.scheduled_windows > 0).length },
      zero_row_pct: tw > 0 ? Math.round(tz / tw * 1000) / 10 : null });
  });
}
module.exports = { register, checker };
