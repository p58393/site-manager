/* Site Manager app – pure logic (no DOM). Shared by the app and the tests. */
(function (root) {
  'use strict';
  const UNPAID_H = 0.5;   // one unpaid 30-minute break
  const MIN_DAY_H = 6;    // unpaid break only comes off days over 6 hours
  const MIN_GAP = 15;     // time away under 15 minutes is ignored

  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const isIso = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s);
  const uk = (s) => (isIso(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : (s || ''));
  const ukShort = (s) => (isIso(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : (s || ''));
  const d10 = (s) => String(s || '').slice(0, 10);
  const t5 = (s) => String(s || '').slice(0, 5);
  const mondayOf = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return isoDate(x); };

  function addWorkdays(dateStr, n) {
    if (!isIso(dateStr)) return '';
    const d = new Date(`${d10(dateStr)}T12:00:00`);
    let left = n;
    while (left > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) left -= 1; }
    return isoDate(d);
  }

  function nextId(ids, prefix, width) {
    let max = 0;
    (ids || []).forEach((id) => {
      const m = String(id || '').match(new RegExp(`^${prefix.replace(/[-]/g, '\\-')}(\\d+)$`));
      if (m) max = Math.max(max, Number(m[1]));
    });
    return prefix + String(max + 1).padStart(width, '0');
  }

  // Arrive / leave events from the TimeLog, oldest first, removed ones left out.
  function events(timelog) {
    return (timelog || [])
      .filter((r) => r.removed !== 'Yes' && (r.event === 'Arrived site' || r.event === 'Left site') && isIso(String(r.date)) && /^\d{2}:\d{2}/.test(String(r.time)))
      .map((r) => ({ ...r, date: d10(r.date), time: t5(r.time), at: `${d10(r.date)}T${t5(r.time)}` }))
      .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  }

  // Time away from site: a Left followed by an Arrived on the same day, 15 minutes or more.
  function gaps(timelog, gapRows) {
    const ev = events(timelog);
    const out = [];
    for (let i = 0; i < ev.length - 1; i += 1) {
      const a = ev[i]; const b = ev[i + 1];
      if (a.event === 'Left site' && b.event === 'Arrived site' && a.date === b.date) {
        const mins = Math.round((Date.parse(b.at) - Date.parse(a.at)) / 60000);
        if (mins >= MIN_GAP) {
          const marks = (gapRows || []).filter((g) => d10(g.date) === a.date && t5(g.left_at) === a.time);
          const mark = marks[marks.length - 1];
          out.push({ date: a.date, from: a.time, to: b.time, mins, job_code: a.job_code || '', personal: !!(mark && mark.type === 'Personal'), gap_id: mark ? mark.gap_id : null });
        }
      }
    }
    return out;
  }

  // One row per day: first in, last out, sites, unpaid minutes, paid hours.
  function days(timelog, gapRows, now) {
    const nowD = now || new Date();
    const today = isoDate(nowD);
    const nowAt = `${today}T${hhmm(nowD)}`;
    const ev = events(timelog);
    const gp = gaps(timelog, gapRows);
    const byDate = new Map();
    ev.forEach((e) => { if (!byDate.has(e.date)) byDate.set(e.date, []); byDate.get(e.date).push(e); });
    const rows = [];
    byDate.forEach((list, date) => {
      const ins = list.filter((e) => e.event === 'Arrived site');
      if (!ins.length) return;
      const start = ins[0].at;
      const last = list[list.length - 1];
      const jobs = [...new Set(list.map((e) => e.job_code).filter(Boolean))];
      let end = null; let left = ''; let onsite = false; let noFinalOut = false;
      if (last.event === 'Left site') { end = last.at; left = last.time; }
      else if (date === today) { end = nowAt; left = 'on site now'; onsite = true; }
      else {
        const outs = list.filter((e) => e.event === 'Left site' && e.at > start);
        if (outs.length) { end = outs[outs.length - 1].at; left = `${outs[outs.length - 1].time} (no final out)`; noFinalOut = true; }
      }
      if (!end) { rows.push({ date, first_in: start.slice(11, 16), last_out: 'no clock out', jobs, unpaid_mins: null, hours: null, onsite: false, missing: true }); return; }
      const span = Math.max(0, (Date.parse(end) - Date.parse(start)) / 3600000);
      const personal = gp.filter((g) => g.date === date && g.personal).reduce((s, g) => s + g.mins, 0) / 60;
      const unpaid = span >= MIN_DAY_H ? Math.max(UNPAID_H, personal) : personal;
      rows.push({ date, first_in: start.slice(11, 16), last_out: left, jobs, unpaid_mins: Math.round(unpaid * 60), hours: Math.round(Math.max(0, span - unpaid) * 10) / 10, onsite, missing: noFinalOut });
    });
    return rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  // Whether you're on site right now, and on which job.
  function onSite(timelog, now) {
    const today = isoDate(now || new Date());
    const open = {};
    events(timelog).forEach((e) => {
      const job = e.job_code || '?';
      if (e.event === 'Arrived site') { if (!open[job]) open[job] = e; }
      else if (open[job]) delete open[job];
    });
    const cur = Object.values(open).filter((e) => e.date === today).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
    if (!cur) return { open: false };
    return { open: true, job_code: cur.job_code, since: cur.time, source: cur.source, edited: cur.edited === 'Yes', original: t5(cur.original_time) || null, event_id: cur.event_id };
  }

  function week(dayRows, now) {
    const mon = mondayOf(now || new Date());
    const rows = dayRows.filter((d) => d.date >= mon && d.hours !== null);
    return { week: mon, days: rows.length, hours: Math.round(rows.reduce((s, d) => s + d.hours, 0) * 10) / 10 };
  }

  // RFIs: out = no responded date and not Closed/Withdrawn/Draft.
  const rfiIsDraft = (r) => r.status === 'Draft';
  const rfiIsOut = (r) => !rfiIsDraft(r) && !r.responded_date && !['Closed', 'Withdrawn', 'Responded'].includes(r.status);
  function rfiOverdue(r, now) { return rfiIsOut(r) && isIso(String(r.due_date)) && d10(r.due_date) < isoDate(now || new Date()); }
  function ncrOverdue(n, now) { return n.status !== 'Closed' && isIso(String(n.target_date)) && d10(n.target_date) < isoDate(now || new Date()); }

  // Lists tab comes back as rows; turn it into {listName: [values]}.
  function lists(rows) {
    const out = {};
    (rows || []).forEach((r) => Object.keys(r).forEach((k) => { if (r[k] !== '' && r[k] !== null && r[k] !== undefined) (out[k] = out[k] || []).push(String(r[k])); }));
    return out;
  }

  const api = { UNPAID_H, MIN_DAY_H, MIN_GAP, pad, isoDate, hhmm, uk, ukShort, d10, t5, mondayOf, addWorkdays, nextId, events, gaps, days, onSite, week, rfiIsDraft, rfiIsOut, rfiOverdue, ncrOverdue, lists, isIso };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.L = api;
})(typeof window !== 'undefined' ? window : globalThis);
