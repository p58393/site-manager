/* Site Manager app – screens. Works offline from the copy on the phone; changes queue and send when there's signal. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => L.isoDate(new Date());
  const nowHM = () => L.hhmm(new Date());
  const state = { tab: 'today', rfiSeg: 'out', ncrSeg: 'open', syncing: false, msg: '', logDay: null, pickJob: 'CH' };

  /* ---------- icons: drawn here, 24px grid, stroke follows text colour ---------- */
  const P = {
    today: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    hours: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8.5 3v4M15.5 3v4"/>',
    rfi: '<path d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v9A1.5 1.5 0 0 1 19 16.5h-6.5L8 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5z"/><path d="M10 9a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2v.3"/><circle cx="12" cy="14.4" r=".4" fill="currentColor"/>',
    ncr: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.2"/><circle cx="12" cy="16.8" r=".4" fill="currentColor"/>',
    diary: '<path d="M6 3.5h11.5v17H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z"/><path d="M8.5 8h6M8.5 11.5h6M8.5 15h4"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5V21"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    chev: '<path d="M9.5 6l6 6-6 6"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
    hand: '<path d="M4.5 19.5h4l10-10-4-4-10 10z"/><path d="M13 7l4 4"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
    file: '<path d="M7 3.5h6.5L18 8v12.5H7z"/><path d="M13.5 3.5V8H18"/>',
    sync: '<path d="M19 12a7 7 0 0 1-12.2 4.7M5 12a7 7 0 0 1 12.2-4.7"/><path d="M17.5 3.5v4h-4M6.5 20.5v-4h4"/>',
  };
  const ic = (n, cls) => `<svg class="ic${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

  const V = () => S.view();
  const T = (name) => (V().tables[name] || []).filter((r) => r.removed !== 'Yes');
  const jobs = () => { const j = T('Jobs'); return j.length ? j : [{ job_code: 'CH', name: 'Chase House' }, { job_code: 'OFF', name: 'Marshway office' }]; };
  const jobName = (code) => { const j = jobs().find((x) => x.job_code === code); return j ? (j.name || code) : (code || ''); };
  const listOf = (name, fallback) => { const l = L.lists(V().tables.Lists)[name]; return l && l.length ? l : fallback; };
  const opts = (arr, sel) => arr.map((v) => `<option${v === sel ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const dmy = (v) => (v ? L.uk(L.d10(v)) : '');
  const mins = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`);
  const dayName = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'long' });
  const fileLinks = (recId) => T('Files').filter((f) => String(f.record_id) === String(recId)).map((f) => `<a class="file" href="${esc(f.drive_link)}" target="_blank" rel="noopener">${ic('file')}<span><b>${esc(f.file_type)}</b>${esc(f.file_name)}</span></a>`).join('') || '<p class="muted small">No files linked yet.</p>';
  const ago = (iso) => { if (!iso) return 'Not synced'; const m = Math.round((Date.now() - Date.parse(iso)) / 60000); if (m < 1) return 'Synced just now'; if (m < 60) return `Synced ${m} min ago`; const h = Math.round(m / 60); return h < 24 ? `Synced ${h} h ago` : `Synced ${L.uk(iso.slice(0, 10))}`; };
  const toast = (m) => { state.msg = m; renderBar(); clearTimeout(toast.t); toast.t = setTimeout(() => { state.msg = ''; renderBar(); }, 4000); };
  const chip = (txt, kind) => `<span class="chip ${kind || ''}">${esc(txt)}</span>`;
  const statusKind = (s) => ({ Draft: 'grey', Open: 'amber', 'With Architect': 'amber', 'With Employer': 'amber', 'Further info to follow': 'amber', Responded: 'green', Closed: 'green', Withdrawn: 'grey', 'Action in progress': 'amber' }[s] || '');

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

  function renderBar() {
    const v = V(); const el = $('#bar'); if (!el) return;
    const kind = state.syncing ? 'busy' : (!navigator.onLine ? 'off' : (v.pending ? 'wait' : 'ok'));
    const txt = state.syncing ? 'Syncing' : !navigator.onLine ? `Offline${v.pending ? ` · ${v.pending} to send` : ''}` : v.pending ? `${v.pending} to send` : ago(v.fetchedAt);
    el.innerHTML = `<button class="sync ${kind}" data-act="sync"><i></i>${esc(txt)}</button><button class="iconbtn" data-act="settings" aria-label="Settings">${ic('settings')}</button>`;
    $('#toast').textContent = state.msg; $('#toast').className = state.msg ? 'show' : '';
  }

  /* ---------- shared: one day's movements ---------- */
  function timeline(date, editable) {
    const tl = T('TimeLog'); const gp = T('Gaps');
    const ev = L.events(tl).filter((e) => e.date === date);
    const gaps = L.gaps(tl, gp).filter((g) => g.date === date);
    if (!ev.length) return '<p class="muted small pad">Nothing logged for this day.</p>';
    const rows = [];
    ev.forEach((e, i) => {
      const src = e.source === 'iPhone' ? (e.edited === 'Yes' ? `iPhone · edited${e.original_time ? `, was ${L.t5(e.original_time)}` : ''}` : 'iPhone') : e.source === 'Manual' ? 'Added by you' : e.source === 'Clock button' ? 'Clock button' : (e.source || '');
      const inn = e.event === 'Arrived site';
      rows.push(`<div class="tl ${inn ? 'in' : 'out'}${editable ? ' tap' : ''}"${editable ? ` data-act="editev" data-id="${esc(e.event_id)}"` : ''}>
        <span class="t">${esc(e.time)}</span><span class="dot"></span>
        <span class="what"><b>${inn ? 'Arrived' : 'Left'} ${esc(jobName(e.job_code))}</b><small>${e.source === 'iPhone' ? ic('pin') : e.source === 'Manual' ? ic('hand') : ''}${esc(src)}${e._pending ? ' · not sent yet' : ''}</small></span>
        ${editable ? ic('chev', 'dim') : ''}</div>`);
      const g = gaps.find((x) => x.from === e.time && e.event === 'Left site');
      if (g && ev[i + 1]) {
        rows.push(`<div class="gap"><span class="t"></span><span class="line"></span><span class="what">${mins(g.mins)} away<small>${g.personal ? 'Unpaid' : 'Counts as work'}</small></span>
          <div class="seg mini"><button class="${g.personal ? '' : 'on'}" data-act="gap" data-type="Work" data-g='${esc(JSON.stringify(g))}'>Work</button><button class="${g.personal ? 'on' : ''}" data-act="gap" data-type="Personal" data-g='${esc(JSON.stringify(g))}'>Personal</button></div></div>`);
      }
    });
    return `<div class="timeline">${rows.join('')}</div>`;
  }

  /* ---------- Today ---------- */
  function sourceLine(st) {
    if (st.source === 'iPhone') return st.edited ? `Logged by your iPhone at ${st.original || '?'}, edited by you` : 'Logged by your iPhone';
    if (st.source === 'Manual') return 'Added by you';
    return st.edited ? 'Edited by you' : 'Clocked in on the app';
  }
  function today_() {
    const tl = T('TimeLog'); const gp = T('Gaps'); const t = today();
    const st = L.onSite(tl); const ds = L.days(tl, gp); const td = ds.find((d) => d.date === t); const wk = L.week(ds);
    const rfis = T('RFIs'); const od = rfis.filter((r) => L.rfiOverdue(r)); const drafts = rfis.filter(L.rfiIsDraft);
    const ncrs = T('NCRs').filter((n) => n.status !== 'Closed' && L.isIso(String(n.target_date))).sort((a, b) => (a.target_date < b.target_date ? -1 : 1));
    const attn = [];
    if (drafts.length) attn.push(`<button class="row" data-act="tab" data-tab="rfis" data-seg="draft"><span class="ico amber">${ic('rfi')}</span><span>${drafts.length} RFI draft${drafts.length > 1 ? 's' : ''} to review</span>${ic('chev', 'dim')}</button>`);
    if (od.length) attn.push(`<button class="row" data-act="tab" data-tab="rfis" data-seg="out"><span class="ico red">${ic('rfi')}</span><span>${od.length} RFI${od.length > 1 ? 's' : ''} past due, no answer</span>${ic('chev', 'dim')}</button>`);
    ncrs.slice(0, 2).forEach((n) => attn.push(`<button class="row" data-act="ncr" data-id="${esc(n.ncr_id)}"><span class="ico ${L.ncrOverdue(n) ? 'red' : 'amber'}">${ic('ncr')}</span><span>${esc(n.ncr_id)} to be put right by ${esc(dmy(n.target_date))}</span>${ic('chev', 'dim')}</button>`));
    const jobChips = jobs().map((j) => `<button class="${state.pickJob === j.job_code ? 'on' : ''}" data-act="pickjob" data-job="${esc(j.job_code)}">${esc(j.name || j.job_code)}</button>`).join('');
    return `
    <p class="date">${esc(dayName(t))} ${esc(L.uk(t))}</p>
    <section class="card hero ${st.open ? 'on' : ''}">
      <div class="state"><span class="pulse"></span>${st.open ? 'On site' : 'Off site'}</div>
      ${st.open ? `<h1>${esc(jobName(st.job_code))}</h1><p class="sub">Since ${esc(st.since)} · ${esc(sourceLine(st))}</p>` : `<h1>Not clocked in</h1><p class="sub">Your iPhone logs you in when you arrive. Use the button if it doesn't.</p><div class="seg jobs">${jobChips}</div>`}
      <button class="big ${st.open ? 'out' : 'in'}" data-act="${st.open ? 'clockout' : 'clockin'}">${st.open ? 'Clock out' : 'Clock in'}</button>
    </section>
    <section class="card stats">
      <div><b>${td && td.hours !== null ? td.hours.toFixed(1) : '0.0'}</b><span>hours today</span></div>
      <div><b>${wk.hours.toFixed(1)}</b><span>this week</span></div>
      <div><b>${td && td.unpaid_mins ? td.unpaid_mins : 0}</b><span>min unpaid</span></div>
    </section>
    <section class="card">
      <div class="head"><h2>Today</h2><button class="link" data-act="tab" data-tab="log">Edit times</button></div>
      ${timeline(t, false)}
    </section>
    ${attn.length ? `<section class="card"><div class="head"><h2>Needs you</h2></div><div class="rows">${attn.join('')}</div></section>` : ''}
    <button class="fab" data-act="newrfi" aria-label="New RFI">${ic('mic')}<span>New RFI</span></button>`;
  }
  async function where() {
    if (!navigator.geolocation) return {};
    return new Promise((res) => navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }), () => res({}), { timeout: 6000, maximumAge: 60000 }));
  }
  async function clock(ev) {
    const st = L.onSite(T('TimeLog'));
    const job = ev === 'Left site' ? st.job_code : state.pickJob;
    const pos = await where();
    S.append('TimeLog', { job_code: job, date: today(), time: nowHM(), event: ev, source: 'Clock button', edited: 'No', lat: pos.lat || '', lng: pos.lng || '' }, ev === 'Arrived site' ? 'Clock in button' : 'Clock out button');
    toast(ev === 'Arrived site' ? `Clocked in at ${jobName(job)}, ${nowHM()}` : `Clocked out, ${nowHM()}`);
    save();
  }

  /* ---------- Hours ---------- */
  function log_() {
    const tl = T('TimeLog'); const gp = T('Gaps');
    const ds = L.days(tl, gp); const wk = L.week(ds);
    const sel = state.logDay || today();
    const day = ds.find((d) => d.date === sel);
    return `
    <section class="card">
      <div class="head"><h2>Week from ${esc(L.uk(wk.week))}</h2><span class="big-num">${wk.hours.toFixed(1)} h</span></div>
      <div class="days">
      ${ds.slice(0, 14).map((d) => `<button class="day${d.date === sel ? ' sel' : ''}${d.missing ? ' miss' : ''}" data-act="logday" data-date="${d.date}">
        <span class="dn">${esc(new Date(`${d.date}T12:00`).toLocaleDateString('en-GB', { weekday: 'short' }))}<small>${esc(L.ukShort(d.date))}</small></span>
        <span class="span">${esc(d.first_in)} – ${esc(d.last_out)}</span>
        <span class="hrs">${d.hours === null ? '–' : d.hours.toFixed(1)}</span></button>`).join('') || '<p class="muted small pad">Nothing logged yet.</p>'}
      </div>
    </section>
    <section class="card">
      <div class="head"><h2>${esc(dayName(sel))} ${esc(L.uk(sel))}</h2><input type="date" id="logPick" value="${esc(sel)}" aria-label="Pick a day"></div>
      ${day ? `<p class="small muted">Paid ${day.hours === null ? '–' : `${day.hours.toFixed(1)} h`} · unpaid ${day.unpaid_mins === null ? '–' : `${day.unpaid_mins} min`}</p>` : ''}
      ${timeline(sel, true)}
      <button class="ghost wide" data-act="addev">${ic('plus')}Add a missing in or out</button>
    </section>
    <p class="note">Paid time runs from your first arrival to your last departure. 30 minutes comes off days over 6 hours. Time away of 15 minutes or more counts as work unless you mark it personal.</p>`;
  }
  function evSheet(id) {
    const e = id ? T('TimeLog').find((x) => String(x.event_id) === String(id)) : null;
    const d = e ? L.d10(e.date) : (state.logDay || today());
    return `<h2>${e ? 'Change entry' : 'Add an entry'}</h2>
      <label>Job <select name="job_code">${jobs().map((j) => `<option value="${esc(j.job_code)}"${e && e.job_code === j.job_code ? ' selected' : ''}>${esc(j.name || j.job_code)}</option>`).join('')}</select></label>
      <label>Arrived or left <select name="event">${opts(['Arrived site', 'Left site'], e ? e.event : 'Arrived site')}</select></label>
      <div class="two"><label>Date <input type="date" name="date" value="${esc(d)}" required></label>
      <label>Time <input type="time" name="time" value="${esc(e ? L.t5(e.time) : nowHM())}" required></label></div>
      <label>Note <input name="notes" value="${esc(e ? String(e.notes || '').replace(/\[form [^\]]+\]/, '').trim() : '')}" placeholder="Optional"></label>
      <button class="big in" data-act="saveev" data-id="${esc(id || '')}">Save</button>
      ${e ? `<button class="ghost wide danger" data-act="delev" data-id="${esc(id)}">Remove this entry</button>` : ''}`;
  }

  /* ---------- RFIs ---------- */
  const rfiSegs = { draft: ['Drafts', L.rfiIsDraft], out: ['Out', L.rfiIsOut], recd: ['Answered', (r) => !L.rfiIsDraft(r) && !L.rfiIsOut(r)] };
  function rfis_() {
    const all = T('RFIs').sort((a, b) => (a.rfi_id < b.rfi_id ? 1 : -1));
    const rows = all.filter(rfiSegs[state.rfiSeg][1]);
    return `<div class="seg">${Object.entries(rfiSegs).map(([k, [n, fn]]) => `<button class="${state.rfiSeg === k ? 'on' : ''}" data-act="rfiseg" data-seg="${k}">${n}<em>${all.filter(fn).length}</em></button>`).join('')}</div>
      <section class="card list">${rows.map((r) => `<button class="item" data-act="rfi" data-id="${esc(r.rfi_id)}">
        <span class="main"><span class="id">${esc(r.rfi_id.replace(/^CH-/, ''))}</span><b>${esc(r.subject || (r.question || '').slice(0, 60))}</b>
        <small>${L.rfiIsOut(r) && r.due_date ? `${L.rfiOverdue(r) ? '<span class="red">Overdue</span> · ' : ''}due ${esc(dmy(r.due_date))}` : r.responded_date ? `answered ${esc(dmy(r.responded_date))}` : `raised ${esc(dmy(r.raised_date))}`}${r._pending ? ' · not sent yet' : ''}</small></span>
        ${chip(r.status, statusKind(r.status))}</button>`).join('') || '<p class="muted small pad">Nothing here.</p>'}</section>
      <button class="fab" data-act="newrfi" aria-label="New RFI">${ic('mic')}<span>New RFI</span></button>`;
  }
  function rfiSheet(id) {
    const r = T('RFIs').find((x) => x.rfi_id === id); if (!r) return '<p>Not found.</p>';
    const f = (k, n) => (r[k] ? `<dt>${n}</dt><dd>${esc(L.isIso(String(r[k])) ? dmy(r[k]) : r[k])}</dd>` : '');
    return `<p class="eyebrow">${esc(r.rfi_id)} ${chip(r.status, statusKind(r.status))}</p><h2>${esc(r.subject)}</h2>
      <dl>${f('question', 'Question')}${f('reason_and_effect', 'Reason and effect')}${f('proposed_solution', 'Proposed solution')}${f('reference', 'Reference')}${f('raised_date', 'Raised')}${f('due_date', 'Due')}${f('raised_by', 'Raised by')}${f('sent_to', 'Sent to')}${f('cost_effect', 'Cost effect')}${f('programme_effect', 'Programme effect')}</dl>
      <h3>Files</h3>${fileLinks(r.rfi_id)}
      <h3>Update</h3>
      ${r.status === 'Draft' ? `<p class="small muted">Drafts get written up in the Chase House RFI template before they go. Change the wording here, then set it to Open once it's sent.</p><label>Subject <input name="subject" value="${esc(r.subject)}"></label><label>Question <textarea name="question" rows="5">${esc(r.question)}</textarea></label>` : ''}
      <label>Status <select name="status">${opts(listOf('RFI status', ['Draft', 'Open', 'With Architect', 'With Employer', 'Further info to follow', 'Responded', 'Closed', 'Withdrawn']), r.status)}</select></label>
      <label>Answered on <input type="date" name="responded_date" value="${esc(L.d10(r.responded_date))}"></label>
      <label>Notes <textarea name="notes" rows="3">${esc(r.notes)}</textarea></label>
      <button class="big in" data-act="saverfi" data-id="${esc(r.rfi_id)}">Save</button>`;
  }
  function newRfiSheet() {
    const id = S.nextNumber('RFIs', 'CH');
    const canListen = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    return `<p class="eyebrow">New RFI · ${esc(id)}</p><h2>What do you need answering?</h2>
      <p class="small muted">Works with no signal. It saves as a draft and sends when you're back online, then Claude writes it up in the template for you to check.</p>
      <div class="voice"><textarea name="question" id="voiceText" rows="6" placeholder="${canListen ? 'Tap the microphone and talk, or type' : 'Tap the microphone on your keyboard and talk'}"></textarea>
      ${canListen ? `<button class="micbtn" data-act="listen" id="listenBtn" aria-label="Start talking">${ic('mic')}</button>` : ''}</div>
      <label>Short title <input name="subject" placeholder="Optional, e.g. Kitchen steel bearing"></label>
      <div class="two"><label>Where / drawing <input name="reference" placeholder="Optional"></label>
      <label>Priority <select name="priority">${opts(listOf('Priority', ['Standard', 'Urgent']), 'Standard')}</select></label></div>
      <input type="hidden" name="job_code" value="CH">
      <button class="big in" data-act="saverfinew">Save draft</button>`;
  }
  let rec = null;
  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; const box = $('#voiceText'); const btn = $('#listenBtn');
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'en-GB'; rec.continuous = true; rec.interimResults = true;
    const start = box.value ? `${box.value.trim()} ` : '';
    rec.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i += 1) t += e.results[i][0].transcript; box.value = start + t; };
    rec.onend = () => { rec = null; btn.innerHTML = ic('mic'); btn.classList.remove('rec'); };
    rec.onerror = () => toast('Couldn\'t listen. Use the keyboard microphone instead.');
    rec.start(); btn.innerHTML = ic('stop'); btn.classList.add('rec');
  }

  /* ---------- NCRs ---------- */
  function ncrs_() {
    const all = T('NCRs').sort((a, b) => (a.ncr_id < b.ncr_id ? 1 : -1));
    const isOpen = (n) => n.status !== 'Closed';
    const rows = all.filter((n) => (state.ncrSeg === 'open' ? isOpen(n) : !isOpen(n)));
    return `<div class="seg"><button class="${state.ncrSeg === 'open' ? 'on' : ''}" data-act="ncrseg" data-seg="open">Open<em>${all.filter(isOpen).length}</em></button><button class="${state.ncrSeg === 'closed' ? 'on' : ''}" data-act="ncrseg" data-seg="closed">Closed out<em>${all.filter((n) => !isOpen(n)).length}</em></button></div>
      <section class="card list">${rows.map((n) => `<button class="item" data-act="ncr" data-id="${esc(n.ncr_id)}">
        <span class="main"><span class="id">${esc(n.ncr_id.replace(/^CH-/, ''))}</span><b>${esc(n.location || n.description || '')}</b>
        <small>${isOpen(n) && n.target_date ? `${L.ncrOverdue(n) ? '<span class="red">Overdue</span> · ' : ''}put right by ${esc(dmy(n.target_date))}` : n.closed_date ? `closed ${esc(dmy(n.closed_date))}` : `raised ${esc(dmy(n.raised_date || n.found_date))}`}${n._pending ? ' · not sent yet' : ''}</small></span>
        ${chip(n.priority === 'Urgent' && isOpen(n) ? 'Urgent' : n.status, n.priority === 'Urgent' && isOpen(n) ? 'red' : statusKind(n.status))}</button>`).join('') || '<p class="muted small pad">Nothing here.</p>'}</section>
      <button class="fab" data-act="newncr" aria-label="New NCR">${ic('plus')}<span>New NCR</span></button>`;
  }
  function ncrSheet(id) {
    const n = id ? T('NCRs').find((x) => x.ncr_id === id) : null;
    const v = (k) => esc(n ? (L.isIso(String(n[k])) ? L.d10(n[k]) : n[k]) : '');
    return `<p class="eyebrow">${n ? `${esc(n.ncr_id)}${n.ref_on_form ? ` · form ref ${esc(n.ref_on_form)}` : ''}` : `New NCR · ${esc(S.nextNumber('NCRs', 'CH'))}`}</p>
      <h2>${n ? esc(n.location || 'NCR') : 'Something not right'}</h2>
      ${n ? `<p class="small muted">Raised ${esc(dmy(n.raised_date))}${n.issued_to ? ` · issued to ${esc(n.issued_to)}` : ''}</p>` : `<input type="hidden" name="job_code" value="CH">
      <div class="two"><label>Issued to <input name="issued_to"></label><label>Ref on form <input name="ref_on_form" placeholder="If it has one"></label></div>`}
      <label>Where <input name="location" value="${v('location')}"></label>
      <label>What's wrong <textarea name="description" rows="5">${v('description')}</textarea></label>
      <label>Put right by doing <textarea name="corrective_action" rows="3">${v('corrective_action')}</textarea></label>
      <div class="two"><label>Priority <select name="priority">${opts(listOf('Priority', ['Standard', 'Urgent']), n ? n.priority : 'Standard')}</select></label>
      <label>Status <select name="status">${opts(listOf('NCR status', ['Open', 'Action in progress', 'Closed']), n ? n.status : 'Open')}</select></label></div>
      <div class="two"><label>Put right by <input type="date" name="target_date" value="${v('target_date')}"></label>
      <label>Closed on <input type="date" name="closed_date" value="${v('closed_date')}"></label></div>
      <label>Notes <textarea name="notes" rows="3">${v('notes')}</textarea></label>
      ${n ? `<h3>Files</h3>${fileLinks(n.ncr_id)}` : ''}
      <button class="big in" data-act="savencr" data-id="${esc(id || '')}">Save</button>`;
  }

  /* ---------- Diary ---------- */
  function diary_() {
    const rows = T('Diary').sort((a, b) => (L.d10(a.date) < L.d10(b.date) ? 1 : -1));
    const has = rows.find((d) => L.d10(d.date) === today() && d.job_code === 'CH');
    return `${has ? '' : `<button class="card cta" data-act="diary" data-id="">${ic('diary')}<span><b>Today's diary isn't done</b><small>Takes a minute</small></span>${ic('chev', 'dim')}</button>`}
      <section class="card list">${rows.map((d) => `<button class="item" data-act="diary" data-id="${esc(d.diary_id)}">
        <span class="main"><b>${esc(dayName(L.d10(d.date)))} ${esc(dmy(d.date))}</b>
        <small>${[d.labour !== '' ? `${esc(d.labour)} on site` : '', Number(d.weather_hours_lost) ? `${esc(d.weather_hours_lost)} h lost to weather` : '', Number(d.near_misses) ? `${esc(d.near_misses)} near miss` : '', d._pending ? 'not sent yet' : ''].filter(Boolean).join(' · ')}</small>
        ${d.notes ? `<span class="snip">${esc(String(d.notes).slice(0, 120))}</span>` : ''}</span>${ic('chev', 'dim')}</button>`).join('') || '<p class="muted small pad">No diary entries yet.</p>'}</section>
      <button class="fab" data-act="diary" data-id="" aria-label="New diary entry">${ic('plus')}<span>Diary</span></button>`;
  }
  function diarySheet(id) {
    const d = id ? T('Diary').find((x) => x.diary_id === id) : null;
    const v = (k) => esc(d ? d[k] : '');
    return `<p class="eyebrow">Site diary</p><h2>${d ? `${esc(dayName(L.d10(d.date)))} ${esc(dmy(d.date))}` : 'Today on site'}</h2>
      ${d ? '' : `<input type="hidden" name="job_code" value="CH"><label>Date <input type="date" name="date" value="${today()}"></label>`}
      <div class="two"><label>People on site <input type="number" inputmode="numeric" name="labour" value="${v('labour')}"></label>
      <label>Hours lost to weather <input type="number" inputmode="decimal" step="0.5" name="weather_hours_lost" value="${v('weather_hours_lost')}"></label></div>
      <div class="two"><label>Deliveries <input type="number" inputmode="numeric" name="deliveries" value="${v('deliveries')}"></label>
      <label>Near misses <input type="number" inputmode="numeric" name="near_misses" value="${v('near_misses')}"></label></div>
      <label>What happened <textarea name="notes" rows="7" placeholder="Trades on site, progress, visitors, instructions, problems">${v('notes')}</textarea></label>
      ${d ? `<h3>Files</h3>${fileLinks(d.diary_id)}` : ''}
      <button class="big in" data-act="savediary" data-id="${esc(id || '')}">Save</button>`;
  }

  /* ---------- settings / setup ---------- */
  function settingsSheet() {
    const c = S.cfg() || {}; const v = V(); const bad = S.failedOps();
    return `<p class="eyebrow">Settings</p><h2>Site Manager</h2>
      <dl><dt>Database</dt><dd>${c.url ? 'Connected' : 'Not set up'}</dd><dt>Last sync</dt><dd>${esc(v.fetchedAt ? `${L.uk(v.fetchedAt.slice(0, 10))} ${v.fetchedAt.slice(11, 16)}` : 'Never')}</dd><dt>Waiting to send</dt><dd>${v.pending}</dd></dl>
      ${bad.length ? `<h3>Refused by the Database</h3>${bad.map((b) => `<p class="small red">${esc(b.op.table)} ${esc(b.op.id || (b.op.row && (b.op.row.rfi_id || b.op.row.ncr_id || b.op.row.diary_id)) || '')}: ${esc(b.error)}</p>`).join('')}<button class="ghost wide" data-act="clearbad">Clear these</button>` : ''}
      <button class="big in" data-act="sync">Sync now</button>
      <button class="ghost wide danger" data-act="reset">Disconnect this phone</button>
      <p class="small muted center">Marshway · v2</p>`;
  }
  function setup_() {
    return `<section class="card setup"><p class="eyebrow">Marshway</p><h1>Site Manager</h1><p class="sub">Open the setup link Claude gave you on this phone, or paste the two details below.</p>
      <label>Database address <input id="suUrl" placeholder="https://script.google.com/macros/s/…/exec"></label>
      <label>Key <input id="suKey" autocomplete="off"></label>
      <button class="big in" data-act="setup">Connect</button></section>`;
  }

  /* ---------- render ---------- */
  const SCREENS = { today: today_, log: log_, rfis: rfis_, ncrs: ncrs_, diary: diary_ };
  const TITLES = { today: 'Site Manager', log: 'Hours', rfis: 'RFIs', ncrs: 'NCRs', diary: 'Site diary' };
  function render() {
    if (!S.cfg()) { $('#main').innerHTML = setup_(); $('#nav').hidden = true; $('#bar').innerHTML = ''; $('#title').textContent = 'Site Manager'; return; }
    $('#nav').hidden = false;
    $('#title').textContent = TITLES[state.tab];
    renderBar();
    const first = !V().fetchedAt && !V().pending;
    $('#main').innerHTML = first ? '<p class="muted center pad">Loading your Database</p>' : SCREENS[state.tab]();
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
    pickjob: (d) => { state.pickJob = d.job; render(); },
    clockin: () => clock('Arrived site'),
    clockout: () => clock('Left site'),
    logday: (d) => { state.logDay = d.date; render(); },
    editev: (d) => openSheet(evSheet(d.id)),
    addev: () => openSheet(evSheet(null)),
    saveev: (d) => {
      const f = form(); if (!f.date || !f.time) { toast('Date and time are needed.'); return; }
      if (d.id) {
        const e = T('TimeLog').find((x) => String(x.event_id) === String(d.id));
        const tag = (String(e.notes || '').match(/\[form [^\]]+\]/) || [''])[0];
        if (tag) f.notes = `${f.notes} ${tag}`.trim();
        const c = changed(e, f); if (c.time) { c.edited = 'Yes'; if (!e.original_time && e.source === 'iPhone') c.original_time = L.t5(e.time); }
        if (Object.keys(c).length) S.update('TimeLog', d.id, c, f.notes.replace(tag, '').trim() || 'Edited in the app');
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
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
  window.addEventListener('online', () => sync(true));
  window.addEventListener('offline', renderBar);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(true); });

  // nav icons and close button, drawn from the same set
  document.querySelectorAll('#nav button').forEach((b) => { b.insertAdjacentHTML('afterbegin', ic(b.dataset.icon)); });
  $('#sheet .grab button').innerHTML = ic('close');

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
