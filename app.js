/* Site Manager app – screens. Works offline from the copy on the phone; changes queue and send when there's signal. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => L.isoDate(new Date());
  const nowHM = () => L.hhmm(new Date());
  const state = { tab: 'today', rfiSeg: 'out', ncrSeg: 'open', sheet: null, syncing: false, msg: '', online: navigator.onLine, logDay: null };

  const V = () => S.view();
  const T = (name) => (V().tables[name] || []).filter((r) => r.removed !== 'Yes');
  const jobs = () => { const j = T('Jobs'); return j.length ? j : [{ job_code: 'CH', name: 'Chase House' }, { job_code: 'OFF', name: 'Marshway office' }]; };
  const jobName = (code) => { const j = jobs().find((x) => x.job_code === code); return j ? (j.name || code) : (code || ''); };
  const listOf = (name, fallback) => { const l = L.lists(V().tables.Lists)[name]; return l && l.length ? l : fallback; };
  const opts = (arr, sel) => arr.map((v) => `<option${v === sel ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const fileLinks = (recId) => T('Files').filter((f) => String(f.record_id) === String(recId)).map((f) => `<a class="file" href="${esc(f.drive_link)}" target="_blank" rel="noopener">${esc(f.file_type)} · ${esc(f.file_name)}</a>`).join('') || '<p class="muted">No files linked yet.</p>';
  const ago = (iso) => { if (!iso) return 'never'; const m = Math.round((Date.now() - Date.parse(iso)) / 60000); if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`; const h = Math.round(m / 60); return h < 24 ? `${h} h ago` : L.uk(iso.slice(0, 10)); };
  const toast = (m) => { state.msg = m; renderBar(); clearTimeout(toast.t); toast.t = setTimeout(() => { state.msg = ''; renderBar(); }, 4000); };

  /* ---------- sync ---------- */
  async function sync(quiet) {
    if (state.syncing || !S.cfg()) return;
    if (!navigator.onLine) { if (!quiet) toast('No signal. Changes are saved on the phone and will send later.'); return; }
    state.syncing = true; renderBar();
    try {
      const r = await S.sync();
      if (r.failed.length) toast(`${r.failed.length} change(s) were refused by the Database. See Settings.`);
      else if (!quiet) toast(r.sent ? `Sent ${r.sent} change(s). Up to date.` : 'Up to date.');
    } catch (e) {
      if (!quiet) toast(e.message === 'Failed to fetch' ? 'Couldn\'t reach the Database. Will retry.' : `Sync failed: ${e.message}`);
    } finally { state.syncing = false; render(); }
  }
  const save = () => { render(); sync(true); };

  /* ---------- top bar ---------- */
  function renderBar() {
    const v = V(); const el = $('#bar'); if (!el) return;
    const dot = state.syncing ? 'sync' : (!navigator.onLine ? 'off' : (v.pending ? 'wait' : 'ok'));
    const txt = state.syncing ? 'Syncing…' : !navigator.onLine ? `Offline${v.pending ? ` · ${v.pending} to send` : ''}` : v.pending ? `${v.pending} to send` : `Updated ${ago(v.fetchedAt)}`;
    el.innerHTML = `<button class="sync ${dot}" data-act="sync"><i></i>${esc(txt)}</button><button class="icon" data-act="settings" aria-label="Settings">⚙︎</button>`;
    $('#toast').textContent = state.msg; $('#toast').className = state.msg ? 'show' : '';
  }

  /* ---------- Today ---------- */
  function statusLine(st) {
    if (!st.open) return 'Not on site';
    let how = 'clocked in';
    if (st.source === 'iPhone') how = st.edited ? `edited by you (iPhone logged ${st.original || '?'})` : 'logged by your iPhone';
    else if (st.source === 'Manual') how = 'added by you';
    else if (st.edited) how = 'edited by you';
    return `On site at ${jobName(st.job_code)} since ${st.since} · ${how}`;
  }
  function today_() {
    const tl = T('TimeLog'); const gp = T('Gaps');
    const st = L.onSite(tl); const ds = L.days(tl, gp); const td = ds.find((d) => d.date === today()); const wk = L.week(ds);
    const rfis = T('RFIs'); const out = rfis.filter(L.rfiIsOut); const od = rfis.filter((r) => L.rfiOverdue(r)); const drafts = rfis.filter(L.rfiIsDraft);
    const ncrs = T('NCRs'); const open = ncrs.filter((n) => n.status !== 'Closed'); const nod = ncrs.filter((n) => L.ncrOverdue(n));
    const auto = st.open && st.source === 'iPhone' && !st.edited;
    const warn = st.open ? (auto ? 'Already on site: your iPhone logged you in.' : st.edited ? 'Already on site: you edited this entry.' : 'Already clocked in.') : '';
    const due = ncrs.filter((n) => n.status !== 'Closed' && L.isIso(String(n.target_date))).sort((a, b) => (a.target_date < b.target_date ? -1 : 1))[0];
    return `
    <section class="card clock">
      <div class="status ${st.open ? 'on' : ''}">${esc(statusLine(st))}</div>
      <label class="row">Job <select id="clockJob">${jobs().map((j) => `<option value="${esc(j.job_code)}"${(st.open ? st.job_code : 'CH') === j.job_code ? ' selected' : ''}>${esc(j.name || j.job_code)}</option>`).join('')}</select></label>
      <div class="btns">
        <button class="big in" data-act="clockin" ${st.open ? 'disabled' : ''}>Clock in</button>
        <button class="big out" data-act="clockout" ${st.open ? '' : 'disabled'}>Clock out</button>
      </div>
      ${warn ? `<p class="warn">${esc(warn)}</p>` : ''}
      <button class="link" data-act="tab" data-tab="log">Open the log to check or change times ›</button>
    </section>
    <section class="kpis">
      <div class="kpi"><b>${td && td.hours !== null ? td.hours.toFixed(1) : '0.0'}</b><span>hours today</span></div>
      <div class="kpi"><b>${wk.hours.toFixed(1)}</b><span>hours this week</span></div>
      <div class="kpi${od.length ? ' bad' : ''}" data-act="tab" data-tab="rfis"><b>${out.length}</b><span>RFIs out${od.length ? ` · ${od.length} overdue` : ''}</span></div>
      <div class="kpi${nod.length ? ' bad' : ''}" data-act="tab" data-tab="ncrs"><b>${open.length}</b><span>NCRs open${nod.length ? ` · ${nod.length} overdue` : ''}</span></div>
    </section>
    ${drafts.length ? `<section class="card note" data-act="tab" data-tab="rfis" data-seg="draft">${drafts.length} RFI draft${drafts.length > 1 ? 's' : ''} waiting for review ›</section>` : ''}
    ${due ? `<section class="card note${L.ncrOverdue(due) ? ' bad' : ''}" data-act="ncr" data-id="${esc(due.ncr_id)}">${esc(due.ncr_id)} to be put right by ${esc(L.uk(L.d10(due.target_date)))} ›</section>` : ''}
    <button class="fab" data-act="newrfi">🎙 New RFI</button>`;
  }
  async function where() {
    if (!navigator.geolocation) return {};
    return new Promise((res) => navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }), () => res({}), { timeout: 6000, maximumAge: 60000 }));
  }
  async function clock(ev) {
    const st = L.onSite(T('TimeLog'));
    const job = ev === 'Left site' ? st.job_code : $('#clockJob').value;
    const pos = await where();
    S.append('TimeLog', { job_code: job, date: today(), time: nowHM(), event: ev, source: 'Clock button', edited: 'No', lat: pos.lat || '', lng: pos.lng || '' }, ev === 'Arrived site' ? 'Clock in button' : 'Clock out button');
    toast(ev === 'Arrived site' ? `Clocked in at ${jobName(job)} ${nowHM()}` : `Clocked out ${nowHM()}`);
    save();
  }

  /* ---------- Log ---------- */
  function log_() {
    const tl = T('TimeLog'); const gp = T('Gaps');
    const ds = L.days(tl, gp); const wk = L.week(ds);
    const sel = state.logDay || today();
    const ev = L.events(tl).filter((e) => e.date === sel);
    const gaps = L.gaps(tl, gp).filter((g) => g.date === sel);
    const day = ds.find((d) => d.date === sel);
    return `
    <section class="card">
      <h2>Week from ${esc(L.uk(wk.week))}: ${wk.hours.toFixed(1)} h paid</h2>
      <table class="tbl"><thead><tr><th>Day</th><th>In</th><th>Out</th><th>Unpaid</th><th>Paid</th></tr></thead><tbody>
      ${ds.slice(0, 14).map((d) => `<tr class="${d.date === sel ? 'sel' : ''}${d.missing ? ' miss' : ''}" data-act="logday" data-date="${d.date}"><td>${esc(new Date(`${d.date}T12:00`).toLocaleDateString('en-GB', { weekday: 'short' }))} ${esc(L.ukShort(d.date))}</td><td>${esc(d.first_in)}</td><td>${esc(d.last_out)}</td><td>${d.unpaid_mins === null ? '–' : `${d.unpaid_mins}m`}</td><td>${d.hours === null ? '–' : d.hours.toFixed(1)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nothing logged yet.</td></tr>'}
      </tbody></table>
      <p class="muted small">Paid time runs from first in to last out. 30 minutes comes off days over 6 hours. Time away of 15 minutes or more counts as work unless you mark it personal.</p>
    </section>
    <section class="card">
      <div class="head"><h2>${esc(L.uk(sel))}</h2><input type="date" id="logPick" value="${esc(sel)}"></div>
      ${ev.map((e) => `<div class="ev"><span class="t">${esc(e.time)}</span><span>${esc(e.event === 'Arrived site' ? 'In' : 'Out')} · ${esc(jobName(e.job_code))}<small>${esc(e.source || '')}${e.edited === 'Yes' ? ` · edited${e.original_time ? ` (was ${L.t5(e.original_time)})` : ''}` : ''}${e._pending ? ' · not sent yet' : ''}</small></span><button class="sm" data-act="editev" data-id="${esc(e.event_id)}">Edit</button></div>`).join('') || '<p class="muted">No entries this day.</p>'}
      <button class="sm wide" data-act="addev">+ Add a missing in or out</button>
      ${day ? `<p class="small">Paid ${day.hours === null ? '–' : day.hours.toFixed(1)} h · unpaid ${day.unpaid_mins === null ? '–' : `${day.unpaid_mins} min`}</p>` : ''}
      ${gaps.length ? `<h3>Time away</h3>${gaps.map((g) => `<div class="ev"><span class="t">${esc(g.from)}–${esc(g.to)}</span><span>${g.mins} min</span><div class="seg mini"><button class="${g.personal ? '' : 'on'}" data-act="gap" data-type="Work" data-g='${esc(JSON.stringify(g))}'>Work</button><button class="${g.personal ? 'on' : ''}" data-act="gap" data-type="Personal" data-g='${esc(JSON.stringify(g))}'>Personal</button></div></div>`).join('')}` : ''}
    </section>`;
  }
  function evSheet(id) {
    const e = id ? T('TimeLog').find((x) => String(x.event_id) === String(id)) : null;
    const d = e ? L.d10(e.date) : (state.logDay || today());
    return `<h2>${e ? 'Change entry' : 'Add an entry'}</h2>
      <label>Job <select name="job_code">${jobs().map((j) => `<option value="${esc(j.job_code)}"${e && e.job_code === j.job_code ? ' selected' : ''}>${esc(j.name || j.job_code)}</option>`).join('')}</select></label>
      <label>In or out <select name="event">${opts(['Arrived site', 'Left site'], e ? e.event : 'Arrived site')}</select></label>
      <label>Date <input type="date" name="date" value="${esc(d)}" required></label>
      <label>Time <input type="time" name="time" value="${esc(e ? L.t5(e.time) : nowHM())}" required></label>
      <label>Note <input name="notes" value="${esc(e ? e.notes : '')}" placeholder="Why it changed (optional)"></label>
      <div class="btns"><button class="big in" data-act="saveev" data-id="${esc(id || '')}">Save</button>${e ? `<button class="big ghost" data-act="delev" data-id="${esc(id)}">Remove</button>` : ''}</div>`;
  }

  /* ---------- RFIs ---------- */
  const rfiSegs = { draft: ['Drafts', L.rfiIsDraft], out: ['Out', L.rfiIsOut], recd: ['Received', (r) => !L.rfiIsDraft(r) && !L.rfiIsOut(r)] };
  function rfis_() {
    const all = T('RFIs').sort((a, b) => (a.rfi_id < b.rfi_id ? 1 : -1));
    const f = rfiSegs[state.rfiSeg][1];
    const rows = all.filter(f);
    return `<div class="seg">${Object.entries(rfiSegs).map(([k, [n, fn]]) => `<button class="${state.rfiSeg === k ? 'on' : ''}" data-act="rfiseg" data-seg="${k}">${n} ${all.filter(fn).length}</button>`).join('')}</div>
      ${rows.map((r) => `<div class="item${L.rfiOverdue(r) ? ' bad' : ''}" data-act="rfi" data-id="${esc(r.rfi_id)}"><div><b>${esc(r.rfi_id)}</b> ${esc(r.subject || (r.question || '').slice(0, 60))}</div><small>${esc(r.status)}${r.priority === 'Urgent' ? ' · Urgent' : ''}${L.rfiIsOut(r) && r.due_date ? ` · due ${esc(L.uk(L.d10(r.due_date)))}` : ''}${r.responded_date ? ` · answered ${esc(L.uk(L.d10(r.responded_date)))}` : ''}${r._pending ? ' · not sent yet' : ''}</small></div>`).join('') || '<p class="muted center">Nothing here.</p>'}
      <button class="fab" data-act="newrfi">🎙 New RFI</button>`;
  }
  function rfiSheet(id) {
    const r = T('RFIs').find((x) => x.rfi_id === id); if (!r) return '<p>Not found.</p>';
    const f = (k, n) => (r[k] ? `<dt>${n}</dt><dd>${esc(L.isIso(String(r[k])) ? L.uk(L.d10(r[k])) : r[k])}</dd>` : '');
    return `<h2>${esc(r.rfi_id)}</h2><p class="lead">${esc(r.subject)}</p>
      <dl>${f('question', 'Question')}${f('reason_and_effect', 'Reason and effect')}${f('proposed_solution', 'Proposed solution')}${f('reference', 'Reference')}${f('category', 'Category')}${f('raised_date', 'Raised')}${f('due_date', 'Due')}${f('raised_by', 'Raised by')}${f('sent_to', 'Sent to')}${f('cost_effect', 'Cost effect')}${f('programme_effect', 'Programme effect')}</dl>
      <h3>Files</h3>${fileLinks(r.rfi_id)}
      <h3>Update</h3>
      ${r.status === 'Draft' ? '<p class="small muted">Drafts are written up in the Chase House RFI template before they go. Edit the wording here, then mark it Open once it has been sent.</p>' : ''}
      ${r.status === 'Draft' ? `<label>Subject <input name="subject" value="${esc(r.subject)}"></label><label>Question <textarea name="question" rows="5">${esc(r.question)}</textarea></label>` : ''}
      <label>Status <select name="status">${opts(listOf('RFI status', ['Draft', 'Open', 'With Architect', 'With Employer', 'Further info to follow', 'Responded', 'Closed', 'Withdrawn']), r.status)}</select></label>
      <label>Answered on <input type="date" name="responded_date" value="${esc(L.d10(r.responded_date))}"></label>
      <label>Notes <textarea name="notes" rows="3">${esc(r.notes)}</textarea></label>
      <div class="btns"><button class="big in" data-act="saverfi" data-id="${esc(r.rfi_id)}">Save</button></div>`;
  }
  function newRfiSheet() {
    const id = S.nextNumber('RFIs', 'CH');
    const canListen = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    return `<h2>New RFI · ${esc(id)}</h2>
      <p class="small muted">Say what you need answering. Works with no signal: it saves on the phone as a draft and sends when you're back online. Claude then writes it up in the template for you to check before it goes.</p>
      <label>Job <select name="job_code">${jobs().filter((j) => j.job_code !== 'OFF').map((j) => `<option value="${esc(j.job_code)}">${esc(j.name || j.job_code)}</option>`).join('')}</select></label>
      <label>What's the question? <textarea name="question" id="voiceText" rows="7" placeholder="${canListen ? 'Tap Speak, or type' : 'Tap the microphone on your keyboard and speak'}"></textarea></label>
      ${canListen ? '<button class="sm wide" data-act="listen" id="listenBtn">🎙 Speak</button>' : ''}
      <label>Short title (optional) <input name="subject" placeholder="e.g. Kitchen steel bearing detail"></label>
      <label>Where / drawing ref (optional) <input name="reference"></label>
      <label>Priority <select name="priority">${opts(listOf('Priority', ['Standard', 'Urgent']), 'Standard')}</select></label>
      <div class="btns"><button class="big in" data-act="saverfinew">Save draft</button></div>`;
  }
  let rec = null;
  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; const box = $('#voiceText'); const btn = $('#listenBtn');
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'en-GB'; rec.continuous = true; rec.interimResults = true;
    const start = box.value ? `${box.value.trim()} ` : '';
    rec.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i += 1) t += e.results[i][0].transcript; box.value = start + t; };
    rec.onend = () => { rec = null; btn.textContent = '🎙 Speak'; btn.classList.remove('rec'); };
    rec.onerror = () => toast('Couldn\'t listen. Use the keyboard microphone instead.');
    rec.start(); btn.textContent = '■ Stop'; btn.classList.add('rec');
  }

  /* ---------- NCRs ---------- */
  function ncrs_() {
    const all = T('NCRs').sort((a, b) => (a.ncr_id < b.ncr_id ? 1 : -1));
    const isOpen = (n) => n.status !== 'Closed';
    const rows = all.filter((n) => (state.ncrSeg === 'open' ? isOpen(n) : !isOpen(n)));
    return `<div class="seg"><button class="${state.ncrSeg === 'open' ? 'on' : ''}" data-act="ncrseg" data-seg="open">Open ${all.filter(isOpen).length}</button><button class="${state.ncrSeg === 'closed' ? 'on' : ''}" data-act="ncrseg" data-seg="closed">Closed out ${all.filter((n) => !isOpen(n)).length}</button></div>
      ${rows.map((n) => `<div class="item${L.ncrOverdue(n) ? ' bad' : ''}" data-act="ncr" data-id="${esc(n.ncr_id)}"><div><b>${esc(n.ncr_id)}</b> ${esc(n.location || '')}</div><small>${esc(n.status)}${n.priority === 'Urgent' ? ' · Urgent' : ''}${n.target_date && isOpen(n) ? ` · by ${esc(L.uk(L.d10(n.target_date)))}` : ''}${n.ref_on_form ? ` · form ref ${esc(n.ref_on_form)}` : ''}${n._pending ? ' · not sent yet' : ''}</small></div>`).join('') || '<p class="muted center">Nothing here.</p>'}
      <button class="fab" data-act="newncr">+ New NCR</button>`;
  }
  function ncrSheet(id) {
    const n = id ? T('NCRs').find((x) => x.ncr_id === id) : null;
    const v = (k) => esc(n ? (L.isIso(String(n[k])) ? L.d10(n[k]) : n[k]) : '');
    return `<h2>${n ? esc(n.ncr_id) : `New NCR · ${esc(S.nextNumber('NCRs', 'CH'))}`}</h2>
      ${n ? `<p class="small muted">${n.ref_on_form ? `Form ref ${esc(n.ref_on_form)} · ` : ''}raised ${esc(L.uk(L.d10(n.raised_date)))}${n.issued_to ? ` · to ${esc(n.issued_to)}` : ''}</p>` : `<label>Job <select name="job_code">${jobs().filter((j) => j.job_code !== 'OFF').map((j) => `<option value="${esc(j.job_code)}">${esc(j.name || j.job_code)}</option>`).join('')}</select></label>
      <label>Ref on the form (if it has its own) <input name="ref_on_form"></label><label>Issued to <input name="issued_to"></label>`}
      <label>Where <input name="location" value="${v('location')}"></label>
      <label>What's wrong <textarea name="description" rows="5">${v('description')}</textarea></label>
      <label>Put right by doing <textarea name="corrective_action" rows="3">${v('corrective_action')}</textarea></label>
      <label>Priority <select name="priority">${opts(listOf('Priority', ['Standard', 'Urgent']), n ? n.priority : 'Standard')}</select></label>
      <label>Status <select name="status">${opts(listOf('NCR status', ['Open', 'Action in progress', 'Closed']), n ? n.status : 'Open')}</select></label>
      <label>Put right by <input type="date" name="target_date" value="${v('target_date')}"></label>
      <label>Closed on <input type="date" name="closed_date" value="${v('closed_date')}"></label>
      <label>Notes <textarea name="notes" rows="3">${v('notes')}</textarea></label>
      ${n ? `<h3>Files</h3>${fileLinks(n.ncr_id)}` : ''}
      <div class="btns"><button class="big in" data-act="savencr" data-id="${esc(id || '')}">Save</button></div>`;
  }

  /* ---------- Diary ---------- */
  function diary_() {
    const rows = T('Diary').sort((a, b) => (L.d10(a.date) < L.d10(b.date) ? 1 : -1));
    const has = rows.find((d) => L.d10(d.date) === today() && d.job_code === 'CH');
    return `${has ? '' : '<section class="card note" data-act="diary" data-id="">Today\'s diary isn\'t done yet. Tap to fill it in ›</section>'}
      ${rows.map((d) => `<div class="item" data-act="diary" data-id="${esc(d.diary_id)}"><div><b>${esc(L.uk(L.d10(d.date)))}</b> ${esc(jobName(d.job_code))}</div><small>${d.labour !== '' ? `${esc(d.labour)} on site` : ''}${Number(d.weather_hours_lost) ? ` · ${esc(d.weather_hours_lost)} h lost to weather` : ''}${Number(d.near_misses) ? ` · ${esc(d.near_misses)} near miss` : ''}${d._pending ? ' · not sent yet' : ''}</small>${d.notes ? `<p class="small">${esc(String(d.notes).slice(0, 140))}</p>` : ''}</div>`).join('') || '<p class="muted center">No diary entries yet.</p>'}
      <button class="fab" data-act="diary" data-id="">+ Diary entry</button>`;
  }
  function diarySheet(id) {
    const d = id ? T('Diary').find((x) => x.diary_id === id) : null;
    const v = (k) => esc(d ? d[k] : '');
    return `<h2>${d ? `Diary ${esc(L.uk(L.d10(d.date)))}` : 'Site diary'}</h2>
      ${d ? '' : `<label>Job <select name="job_code">${jobs().filter((j) => j.job_code !== 'OFF').map((j) => `<option value="${esc(j.job_code)}">${esc(j.name || j.job_code)}</option>`).join('')}</select></label><label>Date <input type="date" name="date" value="${today()}"></label>`}
      <label>People on site <input type="number" inputmode="numeric" name="labour" value="${v('labour')}"></label>
      <label>Hours lost to weather <input type="number" inputmode="decimal" step="0.5" name="weather_hours_lost" value="${v('weather_hours_lost')}"></label>
      <label>Deliveries <input type="number" inputmode="numeric" name="deliveries" value="${v('deliveries')}"></label>
      <label>Near misses <input type="number" inputmode="numeric" name="near_misses" value="${v('near_misses')}"></label>
      <label>What happened today <textarea name="notes" rows="7" placeholder="Trades on site, progress, visitors, instructions, problems">${v('notes')}</textarea></label>
      ${d ? `<h3>Files</h3>${fileLinks(d.diary_id)}` : ''}
      <div class="btns"><button class="big in" data-act="savediary" data-id="${esc(id || '')}">Save</button></div>`;
  }

  /* ---------- settings / setup ---------- */
  function settingsSheet() {
    const c = S.cfg() || {}; const v = V(); const bad = S.failedOps();
    return `<h2>Settings</h2>
      <dl><dt>Database</dt><dd>${c.url ? 'Connected' : 'Not set up'}</dd><dt>Last update</dt><dd>${esc(v.fetchedAt ? `${L.uk(v.fetchedAt.slice(0, 10))} ${v.fetchedAt.slice(11, 16)}` : 'never')}</dd><dt>Waiting to send</dt><dd>${v.pending}</dd></dl>
      ${bad.length ? `<h3>Refused by the Database</h3>${bad.map((b) => `<p class="small bad">${esc(b.op.table)} ${esc(b.op.id || b.op.row && (b.op.row.rfi_id || b.op.row.ncr_id || b.op.row.diary_id) || '')}: ${esc(b.error)}</p>`).join('')}<button class="sm" data-act="clearbad">Clear these</button>` : ''}
      <div class="btns"><button class="big in" data-act="sync">Sync now</button></div>
      <button class="link" data-act="reset">Disconnect this phone</button>
      <p class="small muted">Site Manager · Marshway · v1</p>`;
  }
  function setup_() {
    return `<section class="card setup"><h1>Site Manager</h1><p>Open the setup link Claude gave you on this phone, or paste the two details below.</p>
      <label>Database address <input id="suUrl" placeholder="https://script.google.com/macros/s/…/exec"></label>
      <label>Key <input id="suKey" autocomplete="off"></label>
      <div class="btns"><button class="big in" data-act="setup">Connect</button></div>
      <p class="small muted">Then tap Share › Add to Home Screen so it opens like an app.</p></section>`;
  }

  /* ---------- render ---------- */
  const SCREENS = { today: today_, log: log_, rfis: rfis_, ncrs: ncrs_, diary: diary_ };
  function render() {
    if (!S.cfg()) { $('#main').innerHTML = setup_(); $('#nav').hidden = true; $('#bar').innerHTML = ''; return; }
    $('#nav').hidden = false;
    renderBar();
    const first = !V().fetchedAt && !V().pending;
    $('#main').innerHTML = first ? '<p class="muted center">Loading your Database…</p>' : SCREENS[state.tab]();
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === state.tab));
    const pick = $('#logPick'); if (pick) pick.onchange = () => { state.logDay = pick.value || today(); render(); };
  }
  function openSheet(html) { $('#sheet .body').innerHTML = html; $('#sheet').classList.add('open'); $('#sheet .body').scrollTop = 0; }
  function closeSheet() { $('#sheet').classList.remove('open'); if (rec) rec.stop(); }
  const form = () => { const o = {}; document.querySelectorAll('#sheet [name]').forEach((el) => { o[el.name] = el.value.trim(); }); return o; };
  const changed = (row, f) => { const c = {}; Object.keys(f).forEach((k) => { const cur = L.isIso(String(row[k])) ? L.d10(row[k]) : String(row[k] === undefined || row[k] === null ? '' : row[k]); if (cur !== f[k]) c[k] = f[k]; }); return c; };

  /* ---------- actions ---------- */
  const A = {
    tab: (d) => { state.tab = d.tab; if (d.seg) state.rfiSeg = d.seg; closeSheet(); render(); window.scrollTo(0, 0); },
    sync: () => sync(false),
    settings: () => openSheet(settingsSheet()),
    clearbad: () => { S.clearFailed(); openSheet(settingsSheet()); },
    reset: () => { if (confirm('Disconnect this phone? Unsent changes stay on the phone.')) { S.clearCfg(); closeSheet(); render(); } },
    setup: () => { const u = $('#suUrl').value; const k = $('#suKey').value; if (!/^https:\/\//.test(u) || !k) { toast('Both details are needed.'); return; } S.setCfg(u, k); render(); sync(false); },
    clockin: () => clock('Arrived site'),
    clockout: () => clock('Left site'),
    logday: (d) => { state.logDay = d.date; render(); },
    editev: (d) => openSheet(evSheet(d.id)),
    addev: () => openSheet(evSheet(null)),
    saveev: (d) => {
      const f = form(); if (!f.date || !f.time) { toast('Date and time are needed.'); return; }
      if (d.id) {
        const e = T('TimeLog').find((x) => String(x.event_id) === String(d.id));
        const c = changed(e, f); if (c.time) { c.edited = 'Yes'; if (!e.original_time && e.source === 'iPhone') c.original_time = L.t5(e.time); }
        if (Object.keys(c).length) S.update('TimeLog', d.id, c, f.notes || 'Edited in the app');
      } else {
        S.append('TimeLog', { ...f, source: 'Manual', edited: 'No' }, f.notes || 'Added in the app');
      }
      state.logDay = f.date; closeSheet(); save();
    },
    delev: (d) => { if (!confirm('Remove this entry from your hours? It stays in the change log.')) return; S.update('TimeLog', d.id, { removed: 'Yes' }, 'Removed in the app'); closeSheet(); save(); },
    gap: (d) => {
      const g = JSON.parse(d.g); if ((d.type === 'Personal') === g.personal) return;
      if (g.gap_id) S.update('Gaps', g.gap_id, { type: d.type }, 'Marked in the app');
      else S.append('Gaps', { job_code: g.job_code, date: g.date, left_at: g.from, back_at: g.to, minutes: g.mins, type: d.type }, 'Marked in the app');
      save();
    },
    rfiseg: (d) => { state.rfiSeg = d.seg; render(); },
    rfi: (d) => openSheet(rfiSheet(d.id)),
    newrfi: () => openSheet(newRfiSheet()),
    listen,
    saverfinew: () => {
      const f = form(); if (!f.question) { toast('Say or type the question first.'); return; }
      const job = f.job_code || 'CH'; const id = S.nextNumber('RFIs', job); const t = today();
      S.append('RFIs', { rfi_id: id, job_code: job, subject: f.subject || f.question.split(/[.?!]/)[0].slice(0, 70), question: f.question, reference: f.reference, priority: f.priority, status: 'Draft', raised_date: t, due_date: L.addWorkdays(t, f.priority === 'Urgent' ? 2 : 5), raised_by: 'Jack Pinder', source: 'Voice note', notes: 'Captured in the app. To be written up in the RFI template.' }, 'New draft from the app');
      closeSheet(); state.tab = 'rfis'; state.rfiSeg = 'draft'; toast(`${id} saved as a draft`); save();
    },
    saverfi: (d) => {
      const r = T('RFIs').find((x) => x.rfi_id === d.id); const c = changed(r, form());
      if (c.status === 'Responded' && !r.responded_date && !c.responded_date) c.responded_date = today();
      if (Object.keys(c).length) S.update('RFIs', d.id, c, 'Updated in the app');
      closeSheet(); save();
    },
    ncrseg: (d) => { state.ncrSeg = d.seg; render(); },
    ncr: (d) => openSheet(ncrSheet(d.id)),
    newncr: () => openSheet(ncrSheet(null)),
    savencr: (d) => {
      const f = form();
      if (f.status === 'Closed' && !f.closed_date) f.closed_date = today();
      if (d.id) { const n = T('NCRs').find((x) => x.ncr_id === d.id); const c = changed(n, f); if (Object.keys(c).length) S.update('NCRs', d.id, c, 'Updated in the app'); }
      else {
        if (!f.description) { toast('Say what\'s wrong first.'); return; }
        const job = f.job_code || 'CH'; const t = today();
        S.append('NCRs', { ...f, ncr_id: S.nextNumber('NCRs', job), job_code: job, raised_date: t, found_date: t, raised_by: 'Jack Pinder' }, 'New NCR from the app');
      }
      closeSheet(); save();
    },
    diary: (d) => openSheet(diarySheet(d.id)),
    savediary: (d) => {
      const f = form();
      if (d.id) { const r = T('Diary').find((x) => x.diary_id === d.id); const c = changed(r, f); if (Object.keys(c).length) S.update('Diary', d.id, c, 'Updated in the app'); }
      else {
        const id = `${f.job_code || 'CH'}-${f.date || today()}`;
        if (T('Diary').some((x) => x.diary_id === id)) { delete f.job_code; delete f.date; S.update('Diary', id, f, 'Updated in the app'); }
        else S.append('Diary', { ...f, diary_id: id }, 'New diary entry from the app');
      }
      closeSheet(); save();
    },
    close: closeSheet,
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    const fn = A[el.dataset.act]; if (fn) { e.preventDefault(); fn(el.dataset); }
  });
  window.addEventListener('online', () => sync(true));
  window.addEventListener('offline', renderBar);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(true); });

  // Setup link: …/#url=…&key=… (the key never goes in the public code)
  function readHash() {
    if (location.hash.length < 2) return false;
    const p = new URLSearchParams(location.hash.slice(1));
    const got = !!(p.get('url') && p.get('key'));
    if (got) S.setCfg(p.get('url'), p.get('key'));
    history.replaceState(null, '', location.pathname);
    return got;
  }
  readHash();
  window.addEventListener('hashchange', () => { if (readHash()) { render(); sync(false); } });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
  render();
  sync(true);
  setInterval(() => sync(true), 5 * 60 * 1000);
  setInterval(() => { if (!state.syncing && state.tab === 'today' && !$('#sheet').classList.contains('open')) render(); }, 60 * 1000);
  window.__app = { A, state, render };
})();
