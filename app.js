/* Site Manager app – screens. Works offline from the copy on the phone; changes queue and send when there's signal. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => L.isoDate(new Date());
  const nowHM = () => L.hhmm(new Date());
  const state = { tab: 'today', rfiSeg: 'out', ncrSeg: 'us', syncing: false, msg: '', logDay: null, pickJob: 'CH', clk: null };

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
    tick: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.3l1.4-2h5.6l1.4 2h2.3A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.8" r="3.3"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
    bin: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v5.5M13.5 10.5v5.5"/>',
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
      const r = await S.sync(); state.syncBad = r.failed.length > 0;
      if (r.failed.length) toast(`${r.failed.length} change(s) were refused by the Database. See Settings.`);
      else if (!quiet) toast(r.sent ? `Sent ${r.sent} change(s). Up to date.` : 'Up to date.');
    } catch (e) {
      state.syncBad = true;
      if (!quiet) toast(e.message === 'Failed to fetch' ? 'Couldn\'t reach the Database. Will retry.' : `Sync failed: ${e.message}`);
    } finally { state.syncing = false; render(); }
    if (navigator.onLine && !catchUpDocs.running) { catchUpDocs.running = true; try { await catchUpDocs(); await loadUpdates(); } finally { catchUpDocs.running = false; } }
  }
  const save = () => { render(); sync(true); };
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));

  // The dot in the sync button. Green: everything is saved and fresh. Red: more than 5 minutes old, something still to send, or the last try failed.
  // It holds still while a sync is running, so a quick save doesn't flash red.
  const STALE = 5 * 60 * 1000;
  function syncDot() {
    const b = $('#bar .sync'); if (!b) return; const v = V(); const old = !v.fetchedAt || Date.now() - Date.parse(v.fetchedAt) > STALE;
    if (old || !state.syncing) state.fresh = !old && !v.pending && !state.syncBad;
    b.classList.toggle('fresh', !!state.fresh);
  }
  const HOME = matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
  document.documentElement.classList.toggle('home', HOME);
  // The keyboard can nudge the page behind. Put it back when it goes.
  document.addEventListener('focusout', () => setTimeout(() => { if (window.scrollY && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) window.scrollTo(0, 0); }, 60));
  let saving = null; // the save button that's working, if there is one
  function renderBar() {
    const v = V(); const el = $('#bar'); if (!el) return;
    const kind = state.syncing ? 'busy' : (!navigator.onLine ? 'off' : (v.pending ? 'wait' : 'ok'));
    const news = !navigator.onLine ? `Offline${v.pending ? ` · ${v.pending} to send` : ''}` : v.pending && !state.syncing ? `${v.pending} to send` : '';
    if (!$('.sync', el)) {
      el.innerHTML = `<button class="iconbtn sync" data-act="sync">${ic('sync')}<i></i></button><button class="iconbtn" data-act="tab" data-tab="log" aria-label="Hours and pay">${ic('hours')}</button><button class="iconbtn" data-act="settings" aria-label="Settings">${ic('settings')}</button>`;
      $('.sync', el).addEventListener('animationiteration', (e) => { if (!state.syncing) e.currentTarget.classList.remove('turn'); }); // finish the turn, don't snap back
    }
    const b = $('.sync', el); ['busy', 'off', 'wait', 'ok'].forEach((k) => b.classList.toggle(k, k === kind));
    if (state.syncing) b.classList.add('turn'); else if (calm() || document.hidden) b.classList.remove('turn');
    b.setAttribute('aria-label', `Sync now. ${state.syncing ? 'Syncing' : news || ago(v.fetchedAt)}`);
    setTimeout(syncDot, 0); // after a save has had the chance to start its sync
    $('[data-tab=log]', el).classList.toggle('on', state.tab === 'log');
    // The line under the title only speaks up when something hasn't gone yet
    const st = L.onSite(T('TimeLog'));
    $('#sub').textContent = news || (state.tab === 'today' ? `${dayName(today())} ${L.uk(today())}` : jobName('CH')); $('#sub').className = news ? 'wait' : '';
    $('#title').textContent = state.tab === 'today' ? jobName(st.open ? st.job_code : state.pickJob) : TITLES[state.tab];
    $('#toast').textContent = state.msg; $('#toast').className = state.msg ? 'show' : '';
  }

  /* ---------- shared: one day's movements ---------- */
  function timeline(date, editable) {
    const tl = T('TimeLog'); const gp = T('Gaps');
    const ev = L.events(tl, true).filter((e) => e.date === date && !(e.finished));
    const fin = L.finishes(tl)[date];
    const gaps = L.gaps(tl, gp).filter((g) => g.date === date);
    if (!ev.length && !fin) return '<p class="muted small pad">Nothing logged for this day.</p>';
    const rows = []; let finShown = false;
    const finRow = () => `<div class="tl out fin${editable ? ' tap' : ''}"${editable ? ` data-act="setfinish" data-date="${esc(date)}"` : ''}><span class="t">${esc(fin.time)}</span><span class="dot"></span>
        <span class="what"><b>Finished work for the day</b><small>Hours stop here</small></span>${editable ? ic('chev', 'dim') : ''}</div>`;
    ev.forEach((e, i) => {
      if (fin && !finShown && e.time > fin.time) { rows.push(finRow()); finShown = true; }
      if (e.ignored) {
        rows.push(`<div class="tl out ignored${editable ? ' tap' : ''}"${editable ? ` data-act="editev" data-id="${esc(e.event_id)}"` : ''}><span class="t">${esc(e.time)}</span><span class="dot"></span>
        <span class="what"><b>${e.event === 'Arrived site' ? 'Arrived' : 'Left'} ${esc(jobName(e.job_code))}</b><small>After you finished, not counted</small></span>${editable ? ic('chev', 'dim') : ''}</div>`);
        return;
      }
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
    if (fin && !finShown) rows.push(finRow());
    return `<div class="timeline">${rows.join('')}</div>`;
  }

  /* ---------- Today ---------- */
  function sourceLine(st) {
    if (st.source === 'iPhone') return st.edited ? `Logged by your iPhone at ${st.original || '?'}, edited by you` : 'Logged by your iPhone';
    if (st.source === 'Manual') return 'Added by you';
    return st.edited ? 'Edited by you' : 'Clocked in on the app';
  }
  // Chase House only: once you've left and it looks like the end of the day, ask about the diary. Not every day needs one, so it can be waved away.
  const DIARY_JOB = 'CH'; const DAY_END = '15:00'; const skipKey = 'sm.diary.skip';
  function diaryPrompt() {
    const t = today(); const tl = T('TimeLog');
    const ev = L.events(tl).filter((e) => e.date === t && e.job_code === DIARY_JOB); const last = ev[ev.length - 1];
    if (!last || last.event !== 'Left site' || !(L.finishes(tl)[t] || nowHM() >= DAY_END)) return '';
    if (T('Diary').some((d) => L.d10(d.date) === t && d.job_code === DIARY_JOB)) return '';
    let draft = null; try { if (localStorage.getItem(skipKey) === t) return ''; draft = localStorage.getItem(dkey(t)); } catch (e) { draft = null; }
    return `<section class="card" id="diaryAsk"><div class="head"><h2>${draft ? 'Finish today\'s diary?' : 'Site diary for today?'}</h2></div><p class="small muted">You left ${esc(jobName(DIARY_JOB))} at ${esc(last.time)}.</p>
      <div class="wiznav"><button class="ghost" data-act="dskip">Not today</button><button class="big" data-act="dstart" data-date="${t}">${ic('mic')}${draft ? 'Carry on' : 'Do the diary'}</button></div></section>`;
  }
  function today_() {
    const tl = T('TimeLog'); const gp = T('Gaps'); const t = today();
    const st = L.onSite(tl); const ds = L.days(tl, gp); const td = ds.find((d) => d.date === t); const wk = L.week(ds); const fin = L.finishes(tl)[t];
    const rfis = T('RFIs'); const od = rfis.filter((r) => L.rfiOverdue(r)); const drafts = rfis.filter(L.rfiIsDraft);
    const due = (n) => (n.next_date ? L.d10(n.next_date) : !n.repaired_date && L.isIso(String(n.target_date)) ? L.d10(n.target_date) : '');
    const ncrs = T('NCRs').filter((n) => n.status !== 'Closed' && due(n)).sort((a, b) => (due(a) < due(b) ? -1 : 1));
    const attn = [];
    if (drafts.length) attn.push(`<button class="row" data-act="tab" data-tab="rfis" data-seg="draft"><span class="ico amber">${ic('rfi')}</span><span>${drafts.length} RFI draft${drafts.length > 1 ? 's' : ''} to review</span>${ic('chev', 'dim')}</button>`);
    if (od.length) attn.push(`<button class="row" data-act="tab" data-tab="rfis" data-seg="out"><span class="ico red">${ic('rfi')}</span><span>${od.length} RFI${od.length > 1 ? 's' : ''} past due, no answer</span>${ic('chev', 'dim')}</button>`);
    const more = rfis.filter(L.rfiMoreInfo);
    if (more.length) attn.push(`<button class="row" data-act="tab" data-tab="rfis" data-seg="more"><span class="ico amber">${ic('rfi')}</span><span>${more.length} RFI${more.length > 1 ? 's' : ''} waiting on our reply</span>${ic('chev', 'dim')}</button>`);
    ncrs.slice(0, 2).forEach((n) => attn.push(`<button class="row" data-act="ncr" data-id="${esc(n.ncr_id)}"><span class="ico ${due(n) < t ? 'red' : 'amber'}">${ic('ncr')}</span><span>${n.next_date ? `${esc(n.ncr_id)} next step due ${esc(dmy(n.next_date))}` : `${esc(n.ncr_id)} to be put right by ${esc(dmy(n.target_date))}`}</span>${ic('chev', 'dim')}</button>`));
    const jobChips = jobs().map((j) => `<button class="${state.pickJob === j.job_code ? 'on' : ''}" data-act="pickjob" data-job="${esc(j.job_code)}">${esc(j.name || j.job_code)}</button>`).join('');
    const paid = td && td.hours !== null ? td.hours : 0;
    return `
    <section class="hero ${st.open ? 'on' : ''}">
      ${dial(st, fin, paid)}
      ${fin ? `<p class="sub">Anything your iPhone logs after that doesn't count.</p><button class="ghost" data-act="unfinish" data-id="${esc(fin.event_id || '')}">I'm back at work, undo</button>`
    : `${st.open ? `<p class="sub">On site · ${esc(sourceLine(st))}</p>` : `<div class="seg jobs">${jobChips}</div><p class="sub">Your iPhone logs you in when you arrive. Tap the clock if it doesn't.</p>`}
      ${st.open || (td && td.hours) ? `<button class="ghost" data-act="finish">${ic('stop')}Finish work for today</button>` : ''}`}
    </section>
    ${diaryPrompt()}
    ${attn.length ? `<section class="card"><div class="head"><h2>Needs you</h2></div><div class="rows">${attn.join('')}</div></section>` : ''}
    <section class="card">
      <div class="head"><h2>Today</h2></div>
      <div class="stats">
        <div><b>${paid.toFixed(1)}</b><span>hours today</span></div>
        <div><b>${wk.hours.toFixed(1)}</b><span>this week</span></div>
        <div><b>${td && td.unpaid_mins ? td.unpaid_mins : 0}</b><span>min unpaid</span></div>
      </div>
      ${timeline(t, false)}
      <div class="rows"><button class="row" data-act="tab" data-tab="log"><span class="ico">${ic('hours')}</span><span>Hours and pay</span>${ic('chev', 'dim')}</button></div>
    </section>`;
  }
  // The clock: a ring that fills through a normal 8.5 hour day, and the whole dial is the button
  const RING = 2 * Math.PI * 130;
  function dial(st, fin, paid) {
    const full = Math.min(1, paid / 8.5);
    const ring = `<svg class="dl" viewBox="0 0 280 280" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="16" transform="rotate(-90 140 140)"><circle cx="140" cy="140" r="130" stroke-opacity=".16"/>
      ${full > 0.005 ? `<circle class="fill" cx="140" cy="140" r="130" stroke-linecap="round" stroke-opacity="${st.open ? 1 : 0.5}" stroke-dasharray="${full * RING} ${RING}"/>` : ''}
      <circle class="sweep" cx="140" cy="140" r="130" stroke-linecap="round" stroke-dasharray="${RING * 0.22} ${RING}"/></g></svg>`;
    if (fin) return `<div class="clk">${ring}<span class="face"><span class="state">Finished for today</span><b>${esc(fin.time)}</b><span class="do">${paid.toFixed(1)} h paid</span></span></div>`;
    const top = `<span class="state"><i></i>${st.open ? `Since ${esc(st.since)}` : 'Off site'}</span>`;
    if (state.clk === 'done') return `<div class="clk">${ring}<span class="face">${top}${ic('tick')}<span class="do">${st.open ? 'Clocked in' : 'Clocked out'}</span></span></div>`;
    return `<button class="clk${state.clk === 'busy' ? ' busy' : ''}" data-act="${st.open ? 'clockout' : 'clockin'}">${ring}<span class="face">${top}<b data-now>${nowHM()}</b><span class="do">${st.open ? 'Clock out' : 'Clock in'}</span></span></button>`;
  }
  async function where() {
    if (!navigator.geolocation) return {};
    return new Promise((res) => navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }), () => res({}), { timeout: 6000, maximumAge: 60000 }));
  }
  async function clock(ev) {
    if (state.clk) return;
    const st = L.onSite(T('TimeLog'));
    const job = ev === 'Left site' ? st.job_code : state.pickJob;
    state.clk = 'busy'; const t0 = Date.now(); const face = $('.clk'); if (face) face.classList.add('busy');
    try {
      const pos = await where();
      S.append('TimeLog', { job_code: job, date: today(), time: nowHM(), event: ev, source: 'Clock button', edited: 'No', lat: pos.lat || '', lng: pos.lng || '' }, ev === 'Arrived site' ? 'Clock in button' : 'Clock out button');
      sync(true);
      if (!calm()) await wait(900 - ((Date.now() - t0) % 900)); // let the ring finish its lap
      state.clk = 'done'; render(true);
      if (state.tab !== 'today') toast(ev === 'Arrived site' ? `Clocked in at ${jobName(job)}` : 'Clocked out');
      await wait(900);
    } finally { state.clk = null; render(); }
  }

  function finish(date, time) {
    const t = time || nowHM(); const d = date || today();
    const st = L.onSite(T('TimeLog'));
    const prev = L.finishes(T('TimeLog'))[d];
    if (prev && prev.event_id) S.update('TimeLog', prev.event_id, { time: t, edited: 'Yes' }, 'Finish time changed');
    else S.append('TimeLog', { job_code: st.open ? st.job_code : '', date: d, time: t, event: 'Finished day', source: date ? 'Manual' : 'Finish button', edited: 'No' }, 'Finished for the day');
    toast(`Finished for ${d === today() ? 'today' : L.uk(d)} at ${t}. Nothing after that counts.`);
    save();
  }

  /* ---------- Hours ---------- */
  const shift = (d, n) => { const x = new Date(`${d}T12:00`); x.setDate(x.getDate() + n); return L.isoDate(x); };
  function pickDay(d) { state.dayDir = d > (state.logDay || today()) ? 'fwd' : 'back'; state.logDay = d; render(); state.dayDir = ''; }
  // Everything else that happened on a day: the diary, RFIs and NCRs
  function dayExtras(date) {
    const on = (v) => !!v && L.d10(v) === date;
    const row = (act, attrs, icon, b, small) => `<button class="row" data-act="${act}" ${attrs}><span class="ico">${ic(icon)}</span><span><b>${esc(b)}</b><small class="clip">${esc(small)}</small></span>${ic('chev', 'dim')}</button>`;
    const out = [];
    const di = T('Diary').find((d) => on(d.date) && d.job_code === 'CH');
    if (di) out.push(row('diary', `data-id="${esc(di.diary_id)}"`, 'diary', 'Site diary', di.wip || di.notes || 'Saved'));
    else if (date <= today() && L.events(T('TimeLog')).some((e) => e.date === date && e.job_code === 'CH')) out.push(row('dstart', `data-date="${esc(date)}"`, 'diary', 'No diary entry', 'Tap if you want to write one'));
    const seen = (list, id, name, icon, act, dates) => list.forEach((x) => { const what = dates.filter(([k]) => on(x[k])).map(([, n]) => n); if (what.length) out.push(row(act, `data-id="${esc(x[id])}"`, icon, `${x[id].replace(/^CH-/, '')} ${[...new Set(what)].join(' and ')}`, name(x))); });
    seen(T('RFIs').filter((x) => !L.rfiIsDraft(x)), 'rfi_id', (x) => x.subject || '', 'rfi', 'rfi', [['raised_date', 'raised'], ['responded_date', 'answered']]);
    seen(T('NCRs'), 'ncr_id', (x) => x.location || x.description || '', 'ncr', 'ncr', [['raised_date', 'raised'], ['closed_date', 'closed out']]);
    return out;
  }
  function log_() {
    const tl = T('TimeLog'); const gp = T('Gaps'); const t = today();
    const ds = L.days(tl, gp); const sel = state.logDay || t; const leaves = payStore().leave;
    const day = ds.find((d) => d.date === sel); const leave = leaves[sel] || '';
    const mon = shift(sel, -((new Date(`${sel}T12:00`).getDay() + 6) % 7)); const week = [0, 1, 2, 3, 4, 5, 6].map((n) => shift(mon, n));
    const total = ds.filter((d) => week.includes(d.date) && d.hours !== null).reduce((n, d) => n + d.hours, 0);
    const extras = dayExtras(sel); const diaries = new Set(T('Diary').map((d) => L.d10(d.date)));
    return `
    <section class="card cal">
      <div class="head"><button class="iconbtn" data-act="logday" data-date="${shift(sel, -7)}" aria-label="Week before">${ic('chev', 'flip')}</button>
        <div class="center"><h2>${esc(L.ukShort(mon))} to ${esc(L.uk(week[6]))}</h2><span class="small muted">${total.toFixed(1)} hours</span></div>
        <button class="iconbtn" data-act="logday" data-date="${shift(sel, 7)}" aria-label="Week after">${ic('chev')}</button></div>
      <div class="week">${week.map((d) => { const x = ds.find((y) => y.date === d); const di = diaries.has(d); return `<button class="wd${d === sel ? ' sel' : ''}${d === t ? ' now' : ''}${x && x.missing ? ' miss' : ''}" data-act="logday" data-date="${d}" aria-label="${esc(dayName(d))} ${esc(L.uk(d))}${di ? ', diary done' : ''}"${d === sel ? ' aria-current="date"' : ''}>
        <small>${esc(dayName(d).slice(0, 3))}</small><b>${Number(d.slice(8))}</b><span class="hrs">${x ? (x.hours === null ? '?' : x.hours.toFixed(1)) : leaves[d] ? esc(leaves[d].slice(0, 4)) : '–'}</span><i>${di ? ic('diary') : ''}</i></button>`; }).join('')}</div>
    </section>
    <section class="card dayview ${state.dayDir || ''}">
      <div class="head"><h2>${esc(dayName(sel))} ${esc(L.uk(sel))}</h2>${sel === t ? '' : `<button class="link" data-act="logday" data-date="${t}">Today</button>`}<label class="iconbtn jump" aria-label="Pick any date">${ic('hours')}<input type="date" id="logPick" value="${esc(sel)}"></label></div>
      ${day ? `<p class="small muted">Paid ${day.hours === null ? '–' : `${day.hours.toFixed(1)} h`} · unpaid ${day.unpaid_mins === null ? '–' : `${day.unpaid_mins} min`}</p>` : ''}
      ${timeline(sel, true)}
      ${extras.length ? `<h3>Also that day</h3><div class="rows">${extras.join('')}</div>` : ''}
      <div class="leave"><span class="small muted">Day off?</span><div class="seg mini">${[['', 'Working'], ['Holiday', 'Holiday'], ['Sick', 'Sick']].map(([v, n]) => `<button class="${leave === v ? 'on' : ''}" data-act="leave" data-date="${esc(sel)}" data-v="${v}">${n}</button>`).join('')}</div></div>
      <button class="ghost wide" data-act="addev">${ic('plus')}Add a missing in or out</button>
      <button class="ghost wide" data-act="setfinish" data-date="${esc(sel)}">${ic('stop')}${L.finishes(tl)[sel] ? 'Change the time you finished' : 'Set the time you finished work'}</button>
    </section>
    <button class="card cta" data-act="pay">${ic('lock')}<span><b>Pay and payslips</b><small>Your overtime and take-home, worked out from these hours</small></span>${ic('chev', 'dim')}</button>
    <p class="note">Paid time runs from your first arrival to your last departure, or to when you tapped Finish work, whichever is first. 30 minutes comes off days over 6 hours. Time away of 15 minutes or more counts as work unless you mark it personal.</p>`;
  }
  function finSheet(date) {
    const f = L.finishes(T('TimeLog'))[date];
    return `<h2>When did you finish work?</h2><p class="small muted">${esc(dayName(date))} ${esc(L.uk(date))}. Anything logged after this time won't count towards your hours.</p>
      <label>Finished at <input type="time" name="fintime" value="${esc(f ? f.time : nowHM())}" required></label>
      <button class="big in" data-act="savefinish" data-date="${esc(date)}">Save</button>
      ${f ? `<button class="ghost wide danger" data-act="unfinish" data-id="${esc(f.event_id || '')}">Remove the finish time</button>` : ''}`;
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
      ${e ? `<button class="ghost wide danger" data-hold data-act="delev" data-id="${esc(id)}">Hold to remove this entry</button><p class="small muted center">It stays in the change log.</p>` : ''}`;
  }

  /* ---------- RFIs ---------- */
  const rfiSegs = { draft: ['Drafts', L.rfiIsDraft], out: ['With them', L.rfiIsOut], more: ['Our turn', L.rfiMoreInfo], recd: ['Finished', (r) => !L.rfiIsDraft(r) && !L.rfiIsOut(r) && !L.rfiMoreInfo(r)] };
  const TURN_REV = (r) => { const q = L.parseJson(r.followup, null); return q ? q.rev : ''; };
  function rfis_() {
    const all = T('RFIs').sort((a, b) => (a.rfi_id < b.rfi_id ? 1 : -1));
    const rows = all.filter(rfiSegs[state.rfiSeg][1]);
    return `<div class="seg">${Object.entries(rfiSegs).map(([k, [n, fn]]) => `<button class="${state.rfiSeg === k ? 'on' : ''}" data-act="rfiseg" data-seg="${k}">${n}<em>${all.filter(fn).length}</em></button>`).join('')}</div>
      <button class="big add" data-act="newrfi">${ic('mic')}New RFI</button>
      <section class="card list">${rows.map((r) => `<button class="item" data-act="rfi" data-id="${esc(r.rfi_id)}">
        <span class="main"><span class="id">${esc(r.rfi_id.replace(/^CH-/, ''))}</span><b>${esc(r.subject || (r.question || '').slice(0, 60))}</b>
        <small>${r.rev || TURN_REV(r) ? `Rev ${esc(TURN_REV(r) || r.rev)} · ` : ''}${L.rfiTurn(r) === 'reply' ? '<span class="ambert">reply written, not sent</span>' : L.rfiIsOut(r) && r.due_date ? `${L.rfiOverdue(r) ? '<span class="red">Overdue</span> · ' : ''}due ${esc(dmy(r.due_date))}` : r.responded_date ? `answered ${esc(dmy(r.responded_date))}` : `raised ${esc(dmy(r.raised_date))}`}${r._pending ? ' · not sent yet' : ''}</small></span>
        ${chip(r.status, statusKind(r.status))}</button>`).join('') || '<p class="muted small pad">Nothing here.</p>'}</section>
      <label class="drop" id="respDrop">${ic('file')}<span><b>Add RFI responses</b><small>Pick the Word files Ashington Hill sent back. You can add them all at once.</small></span><input type="file" accept="${ACCEPT}" multiple data-respfile="1"></label>
      <button class="ghost wide" data-act="tracker">${ic('file')}Email me the RFI tracker</button>
`;
  }
  const FACTS = [['reason_and_effect', 'Reason and effect'], ['proposed_solution', 'Proposed solution'], ['reference', 'Reference'], ['attachments', 'Attachments'], ['category', 'Category'], ['priority', 'Priority'], ['raised_date', 'Raised'], ['due_date', 'Answer needed by'], ['needed_date', 'Needed on site'], ['raised_by', 'Raised by'], ['sent_to', 'Sent to'], ['copied_to', 'Copied to'], ['cost_effect', 'Cost effect'], ['est_cost_gbp', 'Estimated cost (£)'], ['programme_effect', 'Programme effect'], ['est_delay_days', 'Delay (working days)'], ['responded_by', 'Responded by'], ['input_from', 'Input from'], ['instruction', 'Instruction to follow'], ['instruction_ref', 'Instruction ref'], ['notes', 'Notes']];
  const fold = (id, title, body) => `<details class="fold" id="${id}"><summary>${title}${ic('chev', 'dim')}</summary><div>${body}</div></details>`;
  const tabs = (files) => `<div class="seg tabs" role="tablist">${[['replies', 'Replies', 0], ['details', 'Details', 0], ['files', 'Files', files]].map(([k, n, c], i) => `<button role="tab" class="${i ? '' : 'on'}" aria-selected="${!i}" data-act="rtab" data-k="${k}">${n}${c ? `<em>${c}</em>` : ''}</button>`).join('')}</div>`;
  const facts = (r, list) => `<dl class="facts">${list.filter(([k]) => has(r[k])).map(([k, n]) => `<div${String(r[k]).length > 20 ? ' class="wide"' : ''}><dt>${n}</dt><dd>${esc(L.isIso(String(r[k])) ? dmy(r[k]) : r[k])}</dd></div>`).join('')}</dl>`;
  function rfiSheet(id) {
    const r = T('RFIs').find((x) => x.rfi_id === id); if (!r) return '<p>Not found.</p>';
    const draft = r.status === 'Draft'; const them = L.rfiTurn(r) === 'them'; const rid = esc(r.rfi_id); const nf = T('Files').filter((f) => String(f.record_id) === r.rfi_id).length;
    const addResp = draft ? '' : `<label class="drop" id="respDrop">${ic('file')}<span><b>Add their response</b><small>Word file fills everything in. A PDF or photo is just filed.</small></span><input type="file" accept="${ACCEPT}" multiple data-respfile="1" data-id="${rid}"></label>`;
    return `<p class="eyebrow">${rid}${r.rev ? ` Rev ${esc(r.rev)}` : ''} ${chip(r.status, statusKind(r.status))}</p><h2>${esc(r.subject)}</h2>
      ${followUpPart(r)}${them ? addResp : ''}
      ${draft ? `<button class="big in" data-act="rshare" data-id="${rid}">Share the Word copy</button><button class="ghost wide" data-act="rsent" data-id="${rid}">Mark as sent</button><button class="ghost wide" data-act="rstartid" data-id="${rid}">${ic('hand')}Go through the form again</button>` : ''}
      ${tabs(nf)}
      <div data-pane="replies">${rounds(r)}</div>
      <div data-pane="details" hidden>${facts(r, FACTS)}
        <div class="folds">${fold('foldLine', draft ? 'Change the wording' : 'Change the tracker line', trackLine(r))}
        ${fold('foldDel', 'Delete this RFI', `<p class="small muted">${draft ? `Deleting frees ${rid} for your next RFI. Drafts never reach the tracker.` : `For one made by mistake. It comes off the tracker (a fresh copy is emailed to you) and, if it's your latest, ${rid} is used again for your next RFI. If Ashington Hill already has it, tell them it's withdrawn so the number isn't confused later.`}</p><button class="ghost wide danger" data-hold data-act="delrfi" data-id="${rid}">Hold to delete this RFI</button>`)}</div></div>
      <div data-pane="files" hidden>${fileLinks(r.rfi_id)}${them ? '' : addResp}${draft ? '' : `<button class="ghost wide" data-act="rshare" data-id="${rid}">${ic('file')}Share the first RFI</button>`}</div>`;
  }
  function trackLine(r) {
    return `<p class="small muted">${r.status === 'Draft' ? 'Change the wording here, or set it to Open once it\'s sent.' : 'Change anything here and the tracker is made again and emailed to you.'}</p>
      ${r.status === 'Draft' ? `<label>Subject <input name="subject" value="${esc(r.subject)}"></label><label>Question <textarea name="question" rows="5">${esc(r.question)}</textarea></label>` : ''}
      <label>Status <select name="status">${opts(listOf('RFI status', ['Draft', 'Open', 'With Architect', 'With Employer', 'Further info to follow', 'Responded', 'Closed', 'Withdrawn']), r.status)}</select></label>
      <div class="two"><label>Answer needed by <input type="date" name="due_date" value="${esc(L.d10(r.due_date))}"></label><label>Answered on <input type="date" name="responded_date" value="${esc(L.d10(r.responded_date))}"></label></div>
      <label>Response summary <textarea name="response_summary" rows="3">${esc(r.response_summary)}</textarea></label>
      <div class="two"><label>Input from <select name="input_from">${opts(['', 'Architect', 'Employer', 'Not needed'], r.input_from || '')}</select></label><label>Responded by <input name="responded_by" value="${esc(r.responded_by)}"></label></div>
      <div class="two"><label>Instruction to follow <select name="instruction">${opts(['', 'No', 'Yes'], r.instruction || '')}</select></label><label>Instruction ref <input name="instruction_ref" value="${esc(r.instruction_ref)}"></label></div>
      <div class="two"><label>Priority <select name="priority">${opts(['', 'Standard', 'Urgent'], r.priority || '')}</select></label><label>Category <select name="category">${opts([''].concat(CATS), r.category || '')}</select></label></div>
      <div class="two"><label>Reference <input name="reference" value="${esc(r.reference)}"></label><label>Needed on site <input type="date" name="needed_date" value="${esc(L.d10(r.needed_date))}"></label></div>
      <div class="two"><label>Cost effect <select name="cost_effect">${opts([''].concat(EFFECT), r.cost_effect || '')}</select></label><label>Estimated cost (£) <input type="number" name="est_cost_gbp" value="${esc(r.est_cost_gbp)}"></label></div>
      <div class="two"><label>Programme effect <select name="programme_effect">${opts([''].concat(EFFECT), r.programme_effect || '')}</select></label><label>Delay (working days) <input type="number" name="est_delay_days" value="${esc(r.est_delay_days)}"></label></div>
      <label>Notes (these show on the tracker) <textarea name="notes" rows="3">${esc(r.notes)}</textarea></label>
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

  let drec = null;
  function listenInto(f) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; const box = $(`#dv_${f}`); const btn = document.querySelector(`[data-act=dlisten][data-f="${f}"]`);
    if (drec) { drec.stop(); return; }
    drec = new SR(); drec.lang = 'en-GB'; drec.continuous = true; drec.interimResults = true;
    const start = box.value ? `${box.value.trim()} ` : '';
    drec.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i += 1) t += e.results[i][0].transcript; box.value = start + t; D[f] = box.value; saveDraft(); };
    drec.onend = () => { drec = null; if (btn) { btn.innerHTML = ic('mic'); btn.classList.remove('rec'); } };
    drec.onerror = () => toast('Couldn\'t listen. Use the keyboard microphone instead.');
    drec.start(); if (btn) { btn.innerHTML = ic('stop'); btn.classList.add('rec'); }
  }

  /* ---------- RFI: guided through the Chase House RFI form, then filled into it ---------- */
  const RFI_TPL_ID = '18lljYTUucXCJ4PULgGgn5UQgyQx5OBPW';
  const RFI_FOLDER_ID = '1bjg97EMxrc8yFoXdpaZRCpwgnmrUwuP9';
  const CATS = ['Design', 'Specification', 'Site', 'Programme', 'Cost'];
  const EFFECT = ['None', 'Possible', 'Yes'];
  const RSTEPS = [
    { k: 'subject', t: 'Subject and category', q: 'What is the RFI about?', hint: ['A short title, e.g. Kitchen steel bearing detail', 'Then pick the category'] },
    { k: 'question', t: 'Information requested', q: 'What do you need answering?', hint: ['One question per RFI', 'Say exactly where: room, wall, gridline', 'Say what you need: a size, a detail, a product, a decision'] },
    { k: 'reason', t: 'Reason and effect on the works', q: 'Why do you need it, and what happens if you don\'t get it?', hint: ['Which trade is waiting on it', 'What can\'t go ahead', 'When it starts holding the job up'] },
    { k: 'proposed', t: 'Proposed solution', q: 'Have you got a suggested answer?', hint: ['What you would do if they agree', 'Gives them something to just say yes to'] },
    { k: 'refs', t: 'References and attachments', q: 'Which drawings, specs or photos go with it?', hint: ['Drawing number and revision', 'Spec clause or product', 'Photos you will send with it'] },
    { k: 'priority', t: 'Priority and who it goes to', q: 'How urgent is it?' },
    { k: 'effects', t: 'Cost and programme effect', q: 'Could it cost money or time?' },
    { k: 'review', t: 'Check and save' },
  ];
  const rkey = 'sm.rfi.draft';
  let R = null; let rstep = 0;
  const saveR = () => { try { localStorage.setItem(rkey, JSON.stringify(R)); } catch (e) { /* full */ } };
  const ruk = (iso) => (iso ? L.uk(iso) : '');

  function newR() {
    const t = today();
    return { rfi_id: S.nextNumber('RFIs', 'CH'), raised: t, subject: '', category: '', question: '', reason: '', proposed: '', reference: '', attachments: '',
      priority: 'Standard', due: L.addWorkdays(t, 5), dueTouched: false, sent_to: 'Ashington Hill, Contract Administrator', copied_to: 'CA, Client, MW',
      cost_effect: '', cost: '', programme_effect: '', days: '', existing: false };
  }
  function rowToR(r) {
    return { rfi_id: r.rfi_id, raised: L.d10(r.raised_date) || today(), subject: r.subject || '', category: r.category || '', question: r.question || '', reason: r.reason_and_effect || '',
      proposed: r.proposed_solution || '', reference: r.reference || '', attachments: r.attachments || '', priority: r.priority || 'Standard', due: L.d10(r.due_date), dueTouched: true,
      sent_to: r.sent_to || 'Ashington Hill, Contract Administrator', copied_to: r.copied_to || 'CA, Client, MW', cost_effect: r.cost_effect || '', cost: r.est_cost_gbp || '',
      programme_effect: r.programme_effect || '', days: r.est_delay_days || '', existing: true };
  }
  function rDone(k) {
    switch (k) {
      case 'subject': return has(R.subject) && has(R.category);
      case 'question': return has(R.question);
      case 'reason': return has(R.reason);
      case 'proposed': return has(R.proposed);
      case 'refs': return has(R.reference) && has(R.attachments);
      case 'priority': return has(R.priority) && has(R.due) && has(R.sent_to);
      case 'effects': return has(R.cost_effect) && has(R.programme_effect);
      default: return true;
    }
  }
  const rfield = (f, label, type, ph) => `<label>${label}<input ${type ? `type="${type}"` : ''} data-rf="${f}" value="${esc(R[f])}" placeholder="${esc(ph || '')}"></label>`;
  const rtalk = (f, ph, rows) => `<div class="voice"><textarea data-rf="${f}" id="rv_${f}" rows="${rows || 6}" placeholder="${esc(ph || 'Tap the microphone and talk')}">${esc(R[f])}</textarea>
    ${(window.SpeechRecognition || window.webkitSpeechRecognition) ? `<button class="micbtn" data-act="rlisten" data-f="${f}" aria-label="Talk">${ic('mic')}</button>` : ''}</div>`;
  const rchips = (f, list) => `<div class="chips">${list.map((v) => `<button class="chipbtn${R[f] === v ? ' on' : ''}" data-act="rset" data-f="${f}" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>`;
  const rnone = (f, txt) => `<button class="ghost wide" data-act="rnone" data-f="${f}" data-v="None">${esc(txt)}</button>`;
  function rBody(k) {
    switch (k) {
      case 'subject': return `${rtalk('subject', 'e.g. Kitchen steel bearing detail', 2)}<label>Category</label>${rchips('category', CATS)}`;
      case 'question': return rtalk('question', 'Say the question as you would ask it', 7);
      case 'reason': return rtalk('reason', 'e.g. Bricklayers reach the bearing on Wednesday; the steel can\'t go in without the detail', 5);
      case 'proposed': return `${rtalk('proposed', 'e.g. 440 x 215 x 102 concrete padstone, 150 mm bearing each end', 4)}${rnone('proposed', 'No proposed solution')}`;
      case 'refs': return `<label>Drawing or spec reference</label>${rtalk('reference', 'e.g. Drawing 2341-SE-03 Rev B', 2)}${rnone('reference', 'No reference')}
        <label>Attachments</label>${rtalk('attachments', 'e.g. 2 photos of the bearing position', 2)}${rnone('attachments', 'No attachments')}`;
      case 'priority': return `${rchips('priority', ['Standard', 'Urgent'])}
        <p class="small muted">Standard gives them 5 working days, urgent 2. The date moves with it unless you change it.</p>
        ${rfield('due', 'Response required by', 'date')}${rfield('sent_to', 'Addressed to')}${rfield('copied_to', 'Copied to')}`;
      case 'effects': return `<label>Possible cost effect</label>${rchips('cost_effect', EFFECT)}${R.cost_effect === 'Yes' ? rfield('cost', 'Roughly how much (£)', 'number', 'e.g. 450') : ''}
        <label>Possible programme effect</label>${rchips('programme_effect', EFFECT)}${R.programme_effect === 'Yes' ? rfield('days', 'How many working days', 'number', 'e.g. 2') : ''}`;
      default: return rReview();
    }
  }
  function rSum(k) {
    switch (k) {
      case 'subject': return [R.subject, R.category].filter(has).join(' · ');
      case 'refs': return [R.reference && `Ref: ${R.reference}`, R.attachments && `Attachments: ${R.attachments}`].filter(Boolean).join(' · ');
      case 'priority': return `${R.priority}, answer by ${ruk(R.due)} · to ${R.sent_to}`;
      case 'effects': return `Cost: ${R.cost_effect || '?'}${R.cost_effect === 'Yes' && R.cost ? ` (£${R.cost})` : ''} · Programme: ${R.programme_effect || '?'}${R.programme_effect === 'Yes' && R.days ? ` (${R.days} days)` : ''}`;
      default: return R[k] || '';
    }
  }
  function rReview() {
    const missing = RSTEPS.slice(0, -1).filter((s) => !rDone(s.k));
    return `${missing.length ? `<p class="warnline">${missing.length} section${missing.length > 1 ? 's' : ''} not filled in yet. Tap to finish ${missing.length > 1 ? 'them' : 'it'}.</p>` : '<p class="okline">Every part of the form is filled in.</p>'}
      <div class="rows">${RSTEPS.slice(0, -1).map((s, i) => `<button class="row" data-act="rgo" data-i="${i}"><span class="ico ${rDone(s.k) ? 'green' : 'red'}">${ic(rDone(s.k) ? 'tick' : 'ncr')}</span>
        <span><b>${esc(s.t)}</b><small class="clip">${esc(rSum(s.k) || 'Not filled in')}</small></span>${ic('chev', 'dim')}</button>`).join('')}</div>
      <button class="big in" data-act="rsave">Save RFI and create the Word copy</button>
      <p class="small muted center">It saves as a draft. Mark it sent once it's gone to Ashington Hill.</p>`;
  }
  function rWizard() {
    const s = RSTEPS[rstep]; const last = rstep === RSTEPS.length - 1;
    return `<div class="wiz"><div class="dots">${RSTEPS.map((x, i) => `<button class="d${i === rstep ? ' on' : ''}${i !== rstep && rDone(x.k) && x.k !== 'review' ? ' done' : ''}" data-act="rgo" data-i="${i}" aria-label="${esc(x.t)}"></button>`).join('')}</div>
      <p class="eyebrow">${esc(R.rfi_id)} · ${rstep + 1} of ${RSTEPS.length}</p>
      <h2>${esc(s.t)}</h2>${s.q ? `<p class="ask">${esc(s.q)}</p>` : ''}
      ${s.hint ? `<ul class="hints">${s.hint.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      ${rBody(s.k)}
      ${(rstep === 0 || last) && !R.existing ? `<button class="ghost wide" data-act="rtalkall">${has(R.dump) ? 'Change what you said and fill it again' : 'Say it all in one go instead'}</button>` : ''}
      ${last ? '' : `<div class="wiznav"><button class="ghost" data-act="rprev"${rstep ? '' : ' disabled'}>Back</button><button class="big in" data-act="rnext">Next</button></div>`}</div>`;
  }
  // One go: say the whole RFI, it fills every section, then straight to the check screen.
  function rTalkAll() {
    return `<div class="wiz"><p class="eyebrow">${esc(R.rfi_id)} · say it all in one go</p>
      <h2>Tell me about the RFI</h2><p class="ask">Talk it through as you would on the phone. I'll split it into the form.</p>
      <ul class="hints"><li>What it's about, then <b>"the question is…"</b></li><li><b>"because…"</b> what it's holding up</li><li><b>"I'd suggest…"</b> if you've got an answer</li>
        <li>Any drawing number, and <b>"I'll send…"</b> photos</li><li>Say <b>"urgent"</b>, and roughly what it could cost or how many days it could lose</li></ul>
      ${rtalk('dump', 'e.g. Kitchen steel bearing. The question is can the engineer confirm the padstone size on the party wall, because the brickies reach that level Wednesday. I\'d suggest a 440 by 215 concrete padstone. See drawing 2341-SE-03 rev B. It\'s urgent and could lose us two days.', 9)}
      <button class="big in" data-act="rparse">Fill in the form</button>
      <button class="ghost wide" data-act="rbystep">Type it in section by section instead</button></div>`;
  }
  function rParse() {
    if (rrec) { try { rrec.stop(); } catch (e) { /* already stopped */ } }
    const box = $('#rv_dump'); if (box) R.dump = box.value;
    if (!has(R.dump)) { toast('Say or type the RFI first.'); return; }
    const p = L.parseRfi(R.dump);
    ['subject', 'question', 'reason', 'proposed', 'reference', 'attachments', 'category', 'priority', 'cost_effect', 'cost', 'programme_effect', 'days'].forEach((k) => { if (has(p[k])) R[k] = p[k]; });
    if (!R.dueTouched) R.due = L.addWorkdays(R.raised, R.priority === 'Urgent' ? 2 : 5);
    rGo(RSTEPS.length - 1);
  }
  function startRfi(id) {
    if (id) { const row = T('RFIs').find((x) => x.rfi_id === id); R = rowToR(row); rstep = 0; }
    else {
      let saved = null; try { saved = JSON.parse(localStorage.getItem(rkey) || 'null'); } catch (e) { saved = null; }
      if (saved && !saved.existing && confirm(`Carry on with ${saved.rfi_id}${saved.subject ? ` (${saved.subject})` : ''}?`)) { R = saved; rstep = saved._step || 0; }
      else { R = newR(); rstep = 0; saveR(); openSheet(rTalkAll()); return; }
    }
    saveR(); openSheet(rWizard());
  }
  const rGo = (i) => { rstep = Math.max(0, Math.min(RSTEPS.length - 1, i)); R._step = rstep; saveR(); openSheet(rWizard()); };
  function rDocData(r) {
    return { rfi_id: r.rfi_id, raised_uk: ruk(r.raised), raised_by: 'Jack Pinder', sent_to: r.sent_to, copied_to: r.copied_to, priority: r.priority, due_uk: ruk(r.due), category: r.category,
      subject: r.subject, reference: r.reference === 'None' ? '' : r.reference, question: r.question, reason: r.reason, proposed: r.proposed === 'None' ? '' : r.proposed,
      attachments: r.attachments === 'None' ? '' : r.attachments, cost_effect: r.cost_effect, cost: r.cost, programme_effect: r.programme_effect, days: r.days, signed: 'J.Pinder' };
  }
  const rTplCached = () => { try { return localStorage.getItem('sm.tpl.rfi'); } catch (e) { return null; } };
  async function ensureRfiTemplate() {
    if (rTplCached() || !navigator.onLine || !S.cfg()) return !!rTplCached();
    try { const f = await S.call({ action: 'getFile', id: RFI_TPL_ID }); localStorage.setItem('sm.tpl.rfi', f.base64); return true; } catch (e) { return false; }
  }
  const rDocName = (r) => `${r.rfi_id} ${String(r.subject || '').replace(/[^A-Za-z0-9 .\-_]/g, '').trim().slice(0, 60)}.docx`.replace(/ \.docx$/, '.docx');
  async function rMakeDoc(r) { const t = rTplCached(); if (!t) return null; return DOCX.fillRfi(b64ToBytes(t), rDocData(r)); }
  async function rQueueDoc(r) {
    const blob = await rMakeDoc(r); if (!blob) return false;
    await S.queueCall({ action: 'saveFile', folderId: RFI_FOLDER_ID, name: rDocName(r), mime: blob.type, base64: await blobToB64(blob), record_id: r.rfi_id, file_type: 'RFI sent', job_code: 'CH',
      email: true, subject: `${r.rfi_id} ${r.subject || ''}`.trim(), note: `${r.rfi_id}, ${r.priority === 'Urgent' ? 'urgent, ' : ''}answer needed by ${ruk(r.due)}. Addressed to ${r.sent_to}.` }, `Word copy of ${r.rfi_id}`);
    return true;
  }
  /* ---------- RFI tracker: Ashington Hill's .xlsx, filled from the RFIs and emailed after every change ---------- */
  const TRACKER_TPL_ID = '1PWw0zpNEO3e8ie6cwJlhy4SvC3yF0fka';
  const TRACKER_NAME = 'CH RFI tracker (Ashington Hill).xlsx';
  const tTplCached = () => { try { return localStorage.getItem('sm.tpl.tracker'); } catch (e) { return null; } };
  async function ensureTrackerTemplate() {
    if (tTplCached() || !navigator.onLine || !S.cfg()) return !!tTplCached();
    try { const f = await S.call({ action: 'getFile', id: TRACKER_TPL_ID }); localStorage.setItem('sm.tpl.tracker', f.base64); return true; } catch (e) { return false; }
  }
  let trackerTimer = null;
  function trackerSoon(why) { clearTimeout(trackerTimer); trackerTimer = setTimeout(() => sendTracker(false, why), 1500); }
  async function sendTracker(manual, why) {
    if (!(await ensureTrackerTemplate())) { if (manual) toast('Need signal once to fetch the tracker.'); else localStorage.setItem('sm.tracker.owed', why || 'RFIs changed'); return; }
    const rfis = T('RFIs'); let made;
    try { made = await XLSXT.fillTracker(b64ToBytes(tTplCached()), rfis, today()); } catch (e) {
      localStorage.removeItem('sm.tpl.tracker'); localStorage.setItem('sm.tracker.owed', why || 'RFIs changed');
      if (manual) toast('Couldn\'t make the tracker this time. It will try again next time you have signal.'); return;
    }
    const { blob, count } = made;
    const open = rfis.filter((r) => r.rfi_id && L.rfiIsOut(r)).length; const more = rfis.filter((r) => r.rfi_id && L.rfiMoreInfo(r)).length;
    await S.queueCall({ action: 'saveFile', folderId: RFI_FOLDER_ID, name: TRACKER_NAME, mime: blob.type, base64: await blobToB64(blob), record_id: 'CH-RFI-TRACKER', file_type: 'Tracker', job_code: 'CH',
      email: true, subject: `Chase House RFI tracker ${dmy(today())}`, note: `${why ? `${why}. ` : ''}${count} RFIs on the tracker, ${open} still waiting for an answer, ${more} answered but not finished.` }, 'RFI tracker');
    localStorage.removeItem('sm.tracker.owed');
    if (manual) toast('Tracker made. It goes to Drive and your email when you have signal.');
    save(); return true;
  }

  async function saveRfi() {
    const missing = RSTEPS.slice(0, -1).filter((s) => !rDone(s.k));
    if (missing.length && !confirm(`${missing.map((s) => s.t).join(', ')} not filled in. Save anyway?`)) return;
    const r = R;
    const row = { job_code: 'CH', subject: r.subject, question: r.question, reason_and_effect: r.reason, proposed_solution: r.proposed === 'None' ? '' : r.proposed,
      reference: r.reference === 'None' ? '' : r.reference, attachments: r.attachments === 'None' ? '' : r.attachments, category: r.category, priority: r.priority,
      raised_date: r.raised, due_date: r.due, raised_by: 'Jack Pinder', sent_to: r.sent_to, copied_to: r.copied_to, cost_effect: r.cost_effect, est_cost_gbp: r.cost_effect === 'Yes' ? r.cost : '',
      programme_effect: r.programme_effect, est_delay_days: r.programme_effect === 'Yes' ? r.days : '', source: 'App, guided' };
    S.queueCall({ action: 'addColumns', table: 'RFIs', columns: ['attachments', 'copied_to'] }, 'RFI form fields');
    if (r.existing) { S.update('RFIs', r.rfi_id, row, 'RFI changed in the app'); if (!/draft/i.test(String((T('RFIs').find((x) => x.rfi_id === r.rfi_id) || {}).status || ''))) trackerSoon(`${r.rfi_id} changed`); }
    else S.append('RFIs', { ...row, rfi_id: r.rfi_id, status: 'Draft', notes: '' }, 'RFI written in the app');
    await ensureRfiTemplate();
    const ok = await rQueueDoc(r);
    localStorage.removeItem(rkey); R = null; closeSheet();
    state.tab = 'rfis'; state.rfiSeg = 'draft';
    toast(ok ? `${r.rfi_id} saved. The Word copy goes to Drive and your email when you have signal.` : `${r.rfi_id} saved. The Word copy will be made next time you have signal.`);
    save();
  }
  async function rShareDoc(id) {
    const row = T('RFIs').find((x) => x.rfi_id === id); if (!row) return;
    if (!(await ensureRfiTemplate())) { toast('Need signal once to fetch the RFI form.'); return; }
    const r = rowToR(row); const blob = await rMakeDoc(r); const file = new File([blob], rDocName(r), { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: file.name }); } catch (e) { /* cancelled */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  let rrec = null;
  function rListen(f) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; const box = $(`#rv_${f}`); const btn = document.querySelector(`[data-act=rlisten][data-f="${f}"]`);
    if (rrec) { rrec.stop(); return; }
    rrec = new SR(); rrec.lang = 'en-GB'; rrec.continuous = true; rrec.interimResults = true;
    const start = box.value ? `${box.value.trim()} ` : '';
    rrec.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i += 1) t += e.results[i][0].transcript; box.value = start + t; R[f] = box.value; saveR(); };
    rrec.onend = () => { rrec = null; if (btn) { btn.innerHTML = ic('mic'); btn.classList.remove('rec'); } };
    rrec.onerror = () => toast('Couldn\'t listen. Use the keyboard microphone instead.');
    rrec.start(); if (btn) { btn.innerHTML = ic('stop'); btn.classList.add('rec'); }
  }

  /* ---------- RFI responses: read off Ashington Hill's Word files, checked by Jack, then onto the tracker ---------- */
  const RFI_COLS = ['attachments', 'copied_to', 'rev', 'response_text', 'response_summary', 'responded_by', 'input_from', 'instruction', 'instruction_ref', 'needed_date', 'followup', 'history'];
  function addCols(table, cols, why) { // the Database gets the extra columns once, before anything is written to them
    const row = (S.raw().tables[table] || [])[0] || {}; const missing = cols.filter((c) => !(c in row));
    if (missing.length && !S.outbox().some((o) => o.body && o.body.action === 'addColumns' && o.body.table === table && missing.every((c) => o.body.columns.includes(c)))) S.queueCall({ action: 'addColumns', table, columns: missing }, why);
  }
  const rfiCols = () => addCols('RFIs', RFI_COLS, 'RFI response fields');
  let resp = [];
  async function readResponses(files, onlyId) {
    if (!files.length) return;
    const rows = T('RFIs'); resp = [];
    for (const f of files) {
      const o = { file: f, use: true, status: '', note: '', id: onlyId || ((f.name.match(/RFI[-_ ]?(\d{3})/i) || [])[1] ? `CH-RFI-${f.name.match(/RFI[-_ ]?(\d{3})/i)[1]}` : '') };
      if (/\.docx$/i.test(f.name)) { try { o.p = await DOCX.readResponse(new Uint8Array(await f.arrayBuffer())); } catch (e) { o.p = null; } }
      const p = o.p;
      if (p && p.rfi_id) {
        if (onlyId && p.rfi_id !== onlyId) { o.use = false; o.note = `This file is for ${p.rfi_id}, not ${onlyId}.`; o.kind = 'bad'; } else o.id = p.rfi_id;
      }
      const row = rows.find((r) => r.rfi_id === o.id);
      if (o.kind === 'bad') { /* wrong RFI */ }
      else if (!row) { o.kind = 'bad'; o.use = false; o.note = 'Can\'t tell which RFI this is for. Open that RFI and add it there.'; }
      else if (p && p.response) { o.kind = 'answer'; o.status = p.status || 'Further info to follow'; if (!p.status) o.note = 'They didn\'t tick a status, so check it.'; }
      else if (p && p.rev && p.query && p.query.query) { o.kind = 'query'; o.note = `This is our Rev ${p.rev} query, no answer in it yet. Saving marks it as sent.`; }
      else { o.kind = 'file'; o.note = `Filed with ${o.id}. Type the answer in on that RFI.`; }
      if (row && p && o.kind !== 'file' && o.kind !== 'bad' && ((row.rev || '') > (p.rev || '') || ((row.rev || '') === (p.rev || '') && o.kind === 'query' && row.response_text && !L.rfiIsOut(row)))) { o.kind = 'file'; o.note = `Older than what the app has for ${o.id}, so it's only filed.`; }
      resp.push(o);
    }
    // two files for one RFI: the later one counts, the other is only filed
    const rank = (o) => `${o.p.rev || ''}|${o.p.date || ''}`;
    resp.filter((o) => o.kind === 'answer' || o.kind === 'query').forEach((o, i, all) => { if (all.some((x, j) => x !== o && x.id === o.id && (rank(x) > rank(o) || (rank(x) === rank(o) && j < i)))) { o.kind = 'file'; o.note = `There's a later file for ${o.id} here, so this one is only filed.`; } });
    resp.sort((a, b) => (`${a.id}` < `${b.id}` ? -1 : 1));
    openSheet(respSheet());
  }
  const keepResp = () => { resp.forEach((o, i) => { const s = $(`#sheet [data-rstatus="${i}"]`); if (s) o.status = s.value; }); const d = $('#sheet [name=resp_date]'); if (d) resp.date = d.value; };
  function respSheet() {
    const n = resp.filter((o) => o.use).length; const undated = resp.filter((o) => o.use && o.kind === 'answer' && !o.p.date);
    return `<p class="eyebrow">RFI responses</p><h2>Check and save</h2>
      ${undated.length ? `<p class="warnline">${undated.length} ${undated.length > 1 ? 'aren\'t' : 'isn\'t'} dated. Put in the date you got ${undated.length > 1 ? 'them' : 'it'}, or leave it blank.</p><label>Date received, for the undated ones <input type="date" name="resp_date" value="${esc(resp.date || '')}" max="${esc(today())}"></label>` : ''}
      <div class="picks">${resp.map((o, i) => `<div class="pick${o.use ? '' : ' off'}"><button class="tick${o.use ? ' on' : ''}" data-act="respuse" data-i="${i}" aria-label="Include"${o.kind === 'bad' ? ' disabled' : ''}></button>
        <span>${esc(o.id || o.file.name)}${o.p && o.p.rev ? ` Rev ${esc(o.p.rev)}` : ''}<small>${o.kind === 'answer' ? `${o.p.date ? `${esc(dmy(o.p.date))} · ` : 'no date · '}${esc(L.summarise(o.p.response, 130))}` : ''}${o.note ? `${o.kind === 'answer' ? '<br>' : ''}${esc(o.note)}` : ''}</small>
        ${o.kind === 'answer' ? `<select data-rstatus="${i}" aria-label="Status">${opts(['Further info to follow', 'Closed'], o.status)}</select>` : ''}</span></div>`).join('')}</div>
      <button class="big in" data-act="respsave"${n ? '' : ' disabled'}>Save ${n} and update the tracker</button>`;
  }
  async function saveResponses() {
    keepResp(); const list = resp.filter((o) => o.use); const date = resp.date || ''; if (!list.length) return;
    resp = []; closeSheet(); toast('Saving. Keep the app open until it says synced.');
    if (list.some((o) => o.kind !== 'file')) rfiCols();
    let k = 0; const used = {};
    for (const o of list) {
      const row = T('RFIs').find((r) => r.rfi_id === o.id); if (!row) continue;
      if (o.kind !== 'file') { S.update('RFIs', o.id, L.responseChanges(row, o.p, o.status, date), o.kind === 'answer' ? 'Response added in the app' : 'Follow-up sent'); k += 1; }
      const label = o.kind === 'query' ? `RFI Rev ${o.p.rev} sent` : `RFI response${o.p && o.p.rev ? ` Rev ${o.p.rev}` : ''}`;
      let type = label; const taken = T('Files').filter((f) => String(f.record_id) === o.id).map((f) => f.file_type); let m = 1;
      while (used[`${o.id}|${type}`] || (o.kind === 'file' && taken.includes(type))) { m += 1; type = `${label} ${m}`; }
      used[`${o.id}|${type}`] = 1;
      await S.queueCall({ action: 'saveFile', folderId: RFI_FOLDER_ID, name: `${o.id} - ${type.replace(/^RFI /, '').replace(/^r/, 'R')}.${extOf(o.file)}`, mime: o.file.type || 'application/octet-stream', base64: await blobToB64(o.file), record_id: o.id, file_type: type, job_code: 'CH' }, `${o.id} response file`);
    }
    state.tab = 'rfis'; if (k) { state.rfiSeg = 'more'; await sendTracker(false, k === 1 ? `${list.find((o) => o.kind !== 'file').id} updated` : `${k} RFIs updated`); }
    save();
  }

  /* ---------- Prepared updates: RFI information got ready outside the app ----------
     updates.json only lists Drive file ids. The information itself stays in Jack's Drive and is read through the Database API.
     Each update goes in once, and never over anything that has changed since it was prepared. */
  async function loadUpdates() {
    // updates2.json is for updates that need this version (NCRs). A phone still running older code never looks there, so it can't half load one and mark it done.
    const read = async (f) => { try { const x = await (await fetch(f, { cache: 'no-store' })).json(); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
    for (const id of [...await read('updates.json'), ...await read('updates2.json')]) {
      const mark = `UPD-${String(id).slice(0, 12)}`; if ((V().tables.Files || []).some((f) => f.file_id === mark)) continue;
      let u; try { u = JSON.parse(new TextDecoder().decode(b64ToBytes((await S.call({ action: 'getFile', id })).base64))); } catch (e) { continue; } // tries again next sync
      const rows = T('RFIs'); const same = (a, b) => (L.isIso(String(a)) ? L.d10(a) : String(a ?? '')) === String(b ?? '');
      const go = (u.rfis || []).filter((x) => { const r = rows.find((y) => y.rfi_id === x.id); return r && Object.entries(x.was || {}).every(([k, v]) => same(r[k], v)); });
      const ncrRows = V().tables.NCRs || []; const ncrGo = (u.ncrs || []).filter((x) => { const n = ncrRows.find((y) => y.ncr_id === x.id); return x.add ? !n : n && n.removed !== 'Yes' && Object.entries(x.was || {}).every(([k, v]) => same(n[k], v)); });
      const have = T('Files'); const files = (u.files || []).filter((f) => /^https:\/\/drive\.google\.com\//.test(f.drive_link) && !have.some((h) => h.file_id === f.file_id || (h.record_id === f.record_id && h.file_name === f.file_name)));
      S.append('Files', { file_id: mark, job_code: 'CH', record_id: 'APP-UPDATE', file_type: 'App update', file_name: u.what || 'Update', drive_link: `https://drive.google.com/file/d/${id}/view`, added_date: today() }, 'Update loaded');
      if (go.length) rfiCols();
      go.forEach((x) => S.update('RFIs', x.id, x.changes, u.what || 'Update loaded'));
      if (ncrGo.length) addCols('NCRs', NCR_COLS, 'NCR next step fields');
      ncrGo.forEach((x) => (x.add ? S.append('NCRs', { ...x.add, ncr_id: x.id }, u.what || 'Update loaded') : S.update('NCRs', x.id, x.changes, u.what || 'Update loaded')));
      files.forEach((f) => S.append('Files', f, u.what || 'Update loaded'));
      if (go.length) { await sendTracker(false, u.what || 'RFIs updated'); toast('RFIs brought up to date. Keep the app open until it says synced.'); }
      else if (ncrGo.length) toast('NCRs brought up to date.');
      save();
    }
  }

  /* ---------- RFI follow-up: Ashington Hill's continuation sheet, Rev A, B, C ... ---------- */
  const FU_TPL_ID = '1GfDuDFbJ6rYh1ebLaCE64yEYsxHI0qc9';
  let U = null; let brec = null;
  function listenBox(boxSel, btnSel, put) {
    if (brec) { brec.stop(); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; const box = $(boxSel); const btn = document.querySelector(btnSel);
    brec = new SR(); brec.lang = 'en-GB'; brec.continuous = true; brec.interimResults = true; const start = box.value ? `${box.value.trim()} ` : '';
    brec.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i += 1) t += e.results[i][0].transcript; box.value = start + t; put(box.value); };
    brec.onend = () => { brec = null; if (btn) { btn.innerHTML = ic('mic'); btn.classList.remove('rec'); } };
    brec.onerror = () => toast('Couldn\'t listen. Use the keyboard microphone instead.');
    brec.start(); btn.innerHTML = ic('stop'); btn.classList.add('rec');
  }
  function followUpPart(r) { // whose turn it is, and the one thing to do next
    const turn = L.rfiTurn(r); if (turn === 'draft') return '';
    const q = L.parseJson(r.followup, null); const id = esc(r.rfi_id); const line = (t, s2) => `<div class="turn ${turn}"><b>${t}</b><small>${s2}</small></div>`;
    if (turn === 'reply') return `${line(`Your Rev ${esc(q.rev)} reply isn't sent yet`, 'It stays our turn until you mark it as sent.')}
      <button class="big in" data-act="fshare" data-id="${id}">${ic('file')}Share the whole RFI, Rev ${esc(q.rev)}</button><button class="ghost wide" data-act="fsent" data-id="${id}">${ic('tick')}Mark Rev ${esc(q.rev)} as sent</button><button class="ghost wide" data-act="fstart" data-id="${id}">${ic('hand')}Change the reply</button>
      `;
    const reply = (cls) => `<button class="${cls}" data-act="fstart" data-id="${id}">${ic('mic')}Reply as Rev ${esc(L.nextRev(r.rev))}</button>`;
    if (turn === 'them') return `${line('With Ashington Hill', `${r.rev ? `Rev ${esc(r.rev)}, ` : ''}${r.due_date ? `answer ${L.rfiOverdue(r) ? 'was due' : 'due'} ${esc(dmy(r.due_date))}` : 'no date set'}`)}`;
    if (turn === 'us') return `${line('Our turn', 'They\'ve answered, but it isn\'t finished.')}${reply('big in')}`;
    return `${line(r.status === 'Withdrawn' ? 'Withdrawn' : 'Finished', 'A reply opens it again under the same number.')}${reply('ghost wide')}`;
  }
  function rounds(r) { // every round of the RFI as a conversation, oldest first
    const h = L.rfiHistory(r); const turn = L.rfiTurn(r); const q = L.parseJson(r.followup, null); const isAns = (x) => /response/i.test(x.action);
    const lastAns = h.filter(isAns).pop(); const lastAsk = h.filter((x) => !isAns(x)).pop();
    const rows = h.map((x) => ({ them: isAns(x), who: isAns(x) ? 'Ashington Hill' : 'Us', rev: x.rev, d: x.date ? dmy(x.date) : 'no date',
      text: x.text || (x === lastAns && (x.rev || '') === (r.rev || '') ? (r.response_text || r.response_summary) : !isAns(x) && !x.rev ? r.question : x === lastAsk && q && q.sent && q.rev === x.rev ? q.query : '') }));
    if (r.status === 'Draft') rows[0].d = 'draft';
    if (turn === 'reply') rows.push({ who: 'Us', rev: q.rev, d: 'not sent yet', text: q.query, wait: true });
    return bubbles(rows);
  }
  function bubbles(rows) { // long ones open with a tap
    return `<div class="talk">${rows.map((x) => { const t = String(x.text || ''); const long = t.length > 150 || t.split('\n').length > 3;
      const top = `<span class="by"><b>${x.who}</b>${x.rev ? ` Rev ${esc(x.rev)}` : ''}${x.what ? ` · ${esc(x.what)}` : ''} · ${esc(x.d)}</span>`; const cls = `msg ${x.them ? 'them' : 'us'}${x.wait ? ' wait' : ''}`;
      return long ? `<button class="${cls}" data-act="msg" aria-expanded="false">${top}<span class="tx">${esc(t)}</span><span class="more">Read it all</span></button>` : `<div class="${cls}">${top}<span class="tx">${t ? esc(t) : x.none || 'The wording is in the Word copy.'}</span></div>`; }).join('')}</div>`;
  }
  function startFollowUp(id) {
    const r = T('RFIs').find((x) => x.rfi_id === id); const q = L.parseJson(r.followup, null);
    U = q && !q.sent ? { ...q, rfi_id: id } : { rfi_id: id, rev: L.nextRev(r.rev), raised: today(), due: L.addWorkdays(today(), r.priority === 'Urgent' ? 2 : 5), query: '', reason: '', attachments: '', cost_effect: '', cost: '', programme_effect: '', days: '', last: r.response_text || r.response_summary || '' };
    openSheet(followUpSheet());
  }
  function followUpSheet() {
    const mic = (f) => ((window.SpeechRecognition || window.webkitSpeechRecognition) ? `<button class="micbtn" data-act="flisten" data-f="${f}" aria-label="Talk">${ic('mic')}</button>` : '');
    const talk = (f, ph, rows) => `<div class="voice"><textarea data-uf="${f}" id="fv_${f}" rows="${rows}" placeholder="${esc(ph)}">${esc(U[f])}</textarea>${mic(f)}</div>`;
    const chips = (f) => `<div class="chips">${EFFECT.map((v) => `<button class="chipbtn${U[f] === v ? ' on' : ''}" data-act="fset" data-f="${f}" data-v="${v}">${v}</button>`).join('')}</div>`;
    const inp = (f, label, type) => `<label>${label}<input ${type ? `type="${type}"` : ''} data-uf="${f}" value="${esc(U[f])}"></label>`;
    return `<p class="eyebrow">${esc(U.rfi_id)} · reply on the continuation sheet</p><h2>Your Rev ${esc(U.rev)} reply</h2>
      <label>Their last response <textarea data-uf="last" rows="4" placeholder="Type or paste what they said">${esc(U.last)}</textarea></label>
      <label>Your reply or question</label>${talk('query', 'Answer what they asked, then say what you need', 7)}
      <label>Reason and effect on the works</label>${talk('reason', 'What it holds up and when', 4)}
      <div class="two">${inp('rev', 'Revision')}${inp('due', 'Answer needed by', 'date')}</div>
      ${inp('attachments', 'Attachments')}
      <label>Possible cost effect</label>${chips('cost_effect')}${U.cost_effect === 'Yes' ? inp('cost', 'Roughly how much (£)', 'number') : ''}
      <label>Possible programme effect</label>${chips('programme_effect')}${U.programme_effect === 'Yes' ? inp('days', 'How many working days', 'number') : ''}
      <button class="big in" data-act="fsave">Save and create the Word copy</button><p class="small muted center">It goes on the back of the RFI, same number, and is emailed to you, not to Ashington Hill. It isn't marked as sent until you say so.</p>`;
  }
  const fuTplCached = () => { try { return localStorage.getItem('sm.tpl.followup2'); } catch (e) { return null; } };
  async function ensureFuTemplate() {
    if (fuTplCached() || !navigator.onLine || !S.cfg()) return !!fuTplCached();
    try { const f = await S.call({ action: 'getFile', id: FU_TPL_ID }); localStorage.setItem('sm.tpl.followup2', f.base64); return true; } catch (e) { return false; }
  }
  // The Word file the sheet goes on the end of. Best is a copy that already holds their last answer; next best is the RFI, or our last
  // revision, as we sent it (the sheet quotes the answer in full). Never one with a round missing: then it's the sheet on its own.
  async function rfiBase(r, q) {
    const revOf = (t) => (t.match(/Rev ([A-Z])/) || [])[1] || ''; const list = T('Files').filter((f) => String(f.record_id) === r.rfi_id && /^RFI (sent|response|full copy|Rev [A-Z] (sheet|sent))/.test(f.file_type) && /\.docx$/i.test(f.file_name) && !(revOf(f.file_type) >= q.rev));
    const rank = (t) => `${revOf(t) || ' '}${/ \d+$/.test(t) ? 0 : 1}${/full copy/.test(t) ? 3 : /response/.test(t) ? 2 : /reissued|sheet|Rev . sent/.test(t) ? 1 : 0}`;
    list.sort((a, b) => (rank(a.file_type) < rank(b.file_type) ? 1 : -1));
    const full = []; const asSent = [];
    for (const f of list.slice(0, 5)) {
      const id = (String(f.drive_link).match(/\/d\/([\w-]+)/) || [])[1]; if (!id) continue;
      const b = b64ToBytes((await S.call({ action: 'getFile', id })).base64); let p = null; try { p = await DOCX.readResponse(b); } catch (e) { continue; }
      const rev = revOf(f.file_type); const next = L.nextRev(rev) === q.rev;
      if ((p.response && L.nextRev(p.rev) === q.rev) || (/full copy/.test(f.file_type) && next)) full.push(b);
      else if (next && !/response/.test(f.file_type)) asSent.push(b);
    }
    return full.map((bytes) => ({ bytes, answered: true })).concat(asSent.map((bytes) => ({ bytes, answered: false })));
  }
  async function makeFollowUp(r, q) {
    const past = L.rfiHistory(r); const ans = past.filter((h) => /response/i.test(h.action)).pop();
    const history = past.concat([{ rev: q.rev, date: q.raised, action: 'Contractor follow-up query', by: 'Jack Pinder, Marshway Contracts' }]).map((h) => ({ ...h, date_uk: h.date ? dmy(h.date) : 'Undated' }));
    history.push({ rev: q.rev, date_uk: '', action: 'Contract Administrator response to follow-up', by: '' });
    const data = { ...q, rfi_id: r.rfi_id, subject: r.subject || '', raised_by: 'Jack Pinder', raised_uk: dmy(q.raised), due_uk: dmy(q.due), last_uk: ans && ans.date ? dmy(ans.date) : '', last_response: q.last, history };
    let made = null;
    for (const base of await rfiBase(r, q)) { try { made = await DOCX.fillFollowUp(b64ToBytes(fuTplCached()), data, base.bytes); if (made && made.joined) made.answered = base.answered; } catch (e) { made = null; } if (made && made.joined) break; }
    if (!made || !made.joined) made = await DOCX.fillFollowUp(b64ToBytes(fuTplCached()), data);
    return { ...made, name: made.joined ? `${r.rfi_id} Rev ${q.rev} - full RFI to send.docx` : `${r.rfi_id} Rev ${q.rev} continuation sheet.docx` };
  }
  async function saveFollowUp() {
    U.rev = String(U.rev || '').trim().toUpperCase();
    if (!has(U.query)) { toast('Say or type your reply first.'); return; }
    if (!/^[A-Z]$/.test(U.rev)) { toast('The revision is one letter, e.g. A.'); return; }
    if (!has(U.due)) { toast('Put in the date you need an answer.'); return; }
    const missing = [!has(U.last) && 'their last response', !has(U.reason) && 'reason and effect', !U.cost_effect && 'cost effect', !U.programme_effect && 'programme effect'].filter(Boolean);
    if (missing.length && !confirm(`Not filled in: ${missing.join(', ')}. Save anyway?`)) return;
    const { rfi_id: id, ...q } = U; q.sent = false; const r = T('RFIs').find((x) => x.rfi_id === id);
    rfiCols(); S.update('RFIs', id, { followup: JSON.stringify(q) }, `Rev ${q.rev} follow-up written in the app`);
    let d = null; toast('Making the Word copy.');
    try { if (await ensureFuTemplate()) d = await makeFollowUp(r, q); } catch (e) { d = null; }
    if (!d) { U = null; openSheet(rfiSheet(id)); toast('Your words are saved, but the Word copy needs signal. Tap Change it, then save again.'); save(); return; }
    await S.queueCall({ action: 'saveFile', folderId: RFI_FOLDER_ID, name: d.name, mime: d.blob.type, base64: await blobToB64(d.blob), record_id: id, file_type: `RFI Rev ${q.rev} sheet`, job_code: 'CH',
      email: true, subject: `${id} Rev ${q.rev} ${r.subject || ''}`.trim(), note: `${id} Rev ${q.rev}, answer needed by ${dmy(q.due)}. ${d.joined ? `This is the whole RFI with the new sheet at the back.${d.answered ? '' : ' Their last answer came as a separate file. The sheet quotes it in full.'}` : 'This is the new sheet only, so send it with the original RFI.'} Not marked as sent until you tap Mark as sent in the app.` }, `Rev ${q.rev} sheet for ${id}`);
    U = null; openSheet(rfiSheet(id)); toast(d.joined ? `${id} Rev ${q.rev} saved. The full RFI goes to Drive and your email.` : `${id} Rev ${q.rev} saved. It's the new sheet only: there's no Word copy with their last answer to join it to.`); save();
  }
  async function shareFollowUp(id) {
    const r = T('RFIs').find((x) => x.rfi_id === id); if (!(await ensureFuTemplate())) { toast('Need signal once to fetch the continuation sheet.'); return; }
    const q = L.parseJson(r.followup, {}); let d = null;
    const filed = T('Files').find((f) => f.record_id === id && new RegExp(`^RFI Rev ${q.rev} (sheet|sent)$`).test(f.file_type)); const fid = filed && (String(filed.drive_link).match(/\/d\/([\w-]+)/) || [])[1];
    try { // the copy in Drive, with anything added to it in Word, unless a newer one is still waiting to upload
      if (fid && !S.outbox().some((o) => String(o.reason || '') === `Rev ${q.rev} sheet for ${id}`)) d = { blob: new Blob([b64ToBytes((await S.call({ action: 'getFile', id: fid })).base64)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), name: filed.file_name };
      else d = await makeFollowUp(r, q);
    } catch (e) { toast('Need signal to get the RFI.'); return; }
    const file = new File([d.blob], d.name, { type: d.blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: file.name }); } catch (e) { /* cancelled */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(d.blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function followUpSent(id) {
    const r = T('RFIs').find((x) => x.rfi_id === id); const q = L.parseJson(r.followup, null); if (!q) return;
    const c = L.responseChanges(r, { rev: q.rev, query: { ...q, raised: today() } }, '', ''); c.followup = JSON.stringify({ ...q, sent: true });
    if (q.cost_effect === 'Yes' && q.cost) c.est_cost_gbp = q.cost; if (q.programme_effect === 'Yes' && q.days) c.est_delay_days = q.days;
    rfiCols(); S.update('RFIs', id, c, `Rev ${q.rev} sent to Ashington Hill`); closeSheet(); state.rfiSeg = 'out';
    T('Files').filter((f) => f.record_id === id && f.file_type === `RFI Rev ${q.rev} sheet` && !f._pending).forEach((f) => S.update('Files', f.file_id, { file_type: `RFI Rev ${q.rev} sent` }, `Rev ${q.rev} sent`)); toast(`${id} Rev ${q.rev} marked as sent`); save(); trackerSoon(`${id} Rev ${q.rev} sent`);
  }

  /* ---------- NCRs ---------- */
  const ncrSegs = { us: ['Our turn', (n) => L.ncrTurn(n) === 'us'], them: ['With them', (n) => L.ncrTurn(n) === 'them'], closed: ['Closed', (n) => L.ncrTurn(n) === 'done'] };
  function ncrLine(n) { // the small print in the list
    if (n.status === 'Closed') return n.closed_date ? `closed ${esc(dmy(n.closed_date))}` : 'closed';
    if (L.ncrOverdue(n)) return `<span class="red">Overdue</span> · put right by ${esc(dmy(n.target_date))}`;
    if (n.repaired_date) return `repairs done ${esc(dmy(n.repaired_date))}, not signed off`;
    if (n.target_date) return `put right by ${esc(dmy(n.target_date))}`;
    return n.raised_date ? `raised ${esc(dmy(n.raised_date))}` : n.found_date ? `found ${esc(dmy(n.found_date))}` : 'no date';
  }
  function ncrs_() {
    const all = T('NCRs').sort((a, b) => (a.ncr_id < b.ncr_id ? 1 : -1)); const rows = all.filter(ncrSegs[state.ncrSeg][1]);
    return `<div class="seg">${Object.entries(ncrSegs).map(([k, [n, fn]]) => `<button class="${state.ncrSeg === k ? 'on' : ''}" data-act="ncrseg" data-seg="${k}">${n}<em>${all.filter(fn).length}</em></button>`).join('')}</div>
      <button class="big add" data-act="newncr">${ic('plus')}New NCR</button>
      <section class="card list">${rows.map((n) => { const urgent = n.priority === 'Urgent' && n.status !== 'Closed'; return `<button class="item" data-act="ncr" data-id="${esc(n.ncr_id)}">
        <span class="main"><span class="id">${esc(n.ncr_id.replace(/^CH-/, ''))}</span><b>${esc(n.location || n.description || '')}</b>
        <small>${ncrLine(n)}${n._pending ? ' · not sent yet' : ''}</small></span>
        ${chip(urgent ? 'Urgent' : n.status, urgent ? 'red' : statusKind(n.status))}</button>`; }).join('') || '<p class="muted small pad">Nothing here.</p>'}</section>
`;
  }
  const NCR_FOLDER_ID = '1IAn1PRkA2786XMRTmaMfxyHf1sZQRxMC';
  const NCR_FROM = 'Ashington Hill (Chris Lyford MRICS)';
  let ncrFiles = []; let ncrMode = 'received';
  const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,image/*';
  function ncrFileList() {
    return ncrFiles.length ? ncrFiles.map((f, i) => `<div class="file">${ic('file')}<span><b>${esc(f.name)}</b><small>${Math.max(1, Math.round(f.size / 1024))} KB · goes to Drive when you save</small></span><button class="iconbtn" data-act="ncrfilerem" data-i="${i}" aria-label="Remove">${ic('close')}</button></div>`).join('') : '';
  }
  function ncrDrop(label) {
    return `<label class="drop" id="ncrDrop">${ic('file')}<span><b>${esc(label)}</b><small>PDF, Word or photo. On a computer you can drag it here.</small></span><input type="file" accept="${ACCEPT}" multiple data-ncrfile="1"></label>
      <div id="ncrFileList">${ncrFileList()}</div>`;
  }
  const NCR_COLS = ['waiting_on', 'next_step', 'next_date', 'hold_point', 'repaired_date', 'instruction_ref', 'history'];
  const NCR_FACTS = [['ref_on_form', 'Their ref'], ['raised_date', 'Raised'], ['found_date', 'Found'], ['target_date', 'Put right by'], ['repaired_date', 'Repairs reported done'], ['closed_date', 'Closed'], ['priority', 'Priority'], ['raised_by', 'Raised by'], ['issued_to', 'Issued to'], ['instruction_ref', 'Instructions'], ['corrective_action', 'What they want done'], ['notes', 'Notes']];
  function saveNcr(id, c, why) { if (NCR_COLS.some((k) => k in c)) addCols('NCRs', NCR_COLS, 'NCR next step fields'); S.update('NCRs', id, c, why); }
  function ncrTalk(n) { // the whole story, oldest first
    const them = L.ncrIsOurs(n) ? (n.issued_to || 'Them') : 'Ashington Hill';
    return bubbles(L.ncrHistory(n).map((x) => ({ them: x.who !== 'Us', who: x.who === 'Them' ? them : x.who, what: x.what, d: x.date ? dmy(x.date) : 'no date', text: x.text, none: 'See the Files tab.' })));
  }
  function ncrPart(n) { // whose turn it is, and the one thing to do next
    const turn = L.ncrTurn(n); const id = esc(n.ncr_id); const ours = L.ncrIsOurs(n); const who = n.waiting_on && n.waiting_on !== 'Us' ? n.waiting_on : (n.issued_to || 'them');
    const box = (t, s2) => `<div class="turn ${turn}"><b>${esc(t)}</b><small>${s2}</small>${n.hold_point && turn !== 'done' ? `<small class="holdpt">${ic('lock')}<span>${esc(n.hold_point)}</span></small>` : ''}</div>`;
    const drop = (kind, t, s2) => `<label class="drop">${ic('file')}<span><b>${t}</b><small>${s2}</small></span><input type="file" accept="${ACCEPT}" multiple data-ncrgot="${kind}" data-id="${id}"></label>`;
    const by = n.next_date ? ` By ${esc(dmy(n.next_date))}.` : '';
    if (turn === 'done') return box('Closed', n.closed_date ? `Closed ${esc(dmy(n.closed_date))}.` : 'Closed.');
    if (turn === 'us') return `${box('Our turn', `${esc(n.next_step || (n.repaired_date ? 'Tell them it\'s ready to inspect.' : 'Put it right.'))}${by || (!n.repaired_date && n.target_date && !n.next_step ? ` By ${esc(dmy(n.target_date))}.` : '')}`)}
      ${n.repaired_date ? `<button class="big in" data-act="ncrtold" data-id="${id}">${ic('tick')}I've told them it's ready to inspect</button>` : `<button class="big in" data-act="ncrdone" data-id="${id}">${ic('tick')}The work is done</button>${n.next_step ? `<button class="ghost wide" data-act="ncrstep" data-id="${id}">That step's done, the work isn't</button>` : ''}`}`;
    const eng = /engineer|partnership/i.test(who);
    return `${box(`With ${who}`, `${esc(n.next_step || (ours ? 'Waiting for them to put it right.' : 'Waiting for them to inspect it and accept it in writing.'))}${by}`)}
      ${eng ? drop('engineer', 'Add the engineer\'s reply', 'It\'s filed here and becomes our turn') : drop('close', ours ? 'Add the proof it\'s put right' : 'Add their written sign-off', 'It\'s filed here and the NCR closes')}
      ${eng ? '' : `<button class="ghost wide" data-act="ncrback" data-id="${id}">${ours ? 'Take it back to our turn' : 'They want more doing'}</button>`}`;
  }
  function ncrEdit(n) {
    const v = (k) => esc(L.isIso(String(n[k])) ? L.d10(n[k]) : n[k]); const waits = ['', 'Us', 'Ashington Hill', 'AW Partnership (engineer)'];
    return `<label>Where <input name="location" value="${v('location')}"></label>
      <label>What's wrong <textarea name="description" rows="5">${v('description')}</textarea></label>
      <label>What they want done <textarea name="corrective_action" rows="3">${v('corrective_action')}</textarea></label>
      <label>Whose turn <select name="waiting_on">${opts(waits.includes(n.waiting_on || '') ? waits : waits.concat(n.waiting_on), n.waiting_on || '')}</select></label>
      <label>Next step <textarea name="next_step" rows="2">${v('next_step')}</textarea></label>
      <label>Not allowed until it's signed off <input name="hold_point" value="${v('hold_point')}" placeholder="e.g. No plastering under this roof"></label>
      <div class="two"><label>Next step by <input type="date" name="next_date" value="${v('next_date')}"></label><label>Put right by <input type="date" name="target_date" value="${v('target_date')}"></label></div>
      <div class="two"><label>Repairs done on <input type="date" name="repaired_date" value="${v('repaired_date')}"></label><label>Closed on <input type="date" name="closed_date" value="${v('closed_date')}"></label></div>
      <div class="two"><label>Priority <select name="priority">${opts([''].concat(listOf('Priority', ['Standard', 'Urgent'])), n.priority || '')}</select></label>
      <label>Status <select name="status">${opts(listOf('NCR status', ['Open', 'Action in progress', 'Closed']), n.status)}</select></label></div>
      <label>Instructions <input name="instruction_ref" value="${v('instruction_ref')}"></label>
      <label>Notes <textarea name="notes" rows="3">${v('notes')}</textarea></label>
      <button class="big in" data-act="savencr" data-id="${esc(n.ncr_id)}">Save</button>`;
  }
  function ncrView(n) {
    const id = esc(n.ncr_id); const nf = T('Files').filter((f) => String(f.record_id) === n.ncr_id).length;
    return `<p class="eyebrow">${id} ${chip(n.status, statusKind(n.status))}${n.priority === 'Urgent' && n.status !== 'Closed' ? chip('Urgent', 'red') : ''}</p><h2>${esc(n.location || 'NCR')}</h2>
      ${ncrPart(n)}${tabs(nf)}
      <div data-pane="replies">${ncrTalk(n)}<div class="folds">${fold('foldSaid', 'Add something said or sent', `<div class="two"><label>Who <select id="nsWho">${opts(['Us', L.ncrIsOurs(n) ? (n.issued_to || 'Them') : 'Ashington Hill', 'AW Partnership (engineer)'], 'Us')}</select></label><label>Date <input type="date" id="nsDate" value="${esc(today())}"></label></div>
        <label>What they or we said <textarea id="nsText" rows="4"></textarea></label><button class="big in" data-act="ncrsaid" data-id="${id}">Add it</button>`)}</div></div>
      <div data-pane="details" hidden>${facts(n, NCR_FACTS)}<div class="folds">${fold('foldNcr', 'Change this NCR', ncrEdit(n))}</div></div>
      <div data-pane="files" hidden>${fileLinks(n.ncr_id)}${ncrDrop('Add a file')}<button class="ghost wide" data-act="savencr" data-id="${id}">Save the files</button></div>`;
  }
  function ncrSheet(id, keepFiles) {
    if (!keepFiles) ncrFiles = [];
    const old = id ? T('NCRs').find((x) => x.ncr_id === id) : null; if (old) return ncrView(old);
    const rec = ncrMode === 'received';
    return `<p class="eyebrow">New NCR · ${esc(S.nextNumber('NCRs', 'CH'))}</p>
      <div class="seg"><button class="${rec ? 'on' : ''}" data-act="ncrmode" data-m="received">I've received one</button><button class="${rec ? '' : 'on'}" data-act="ncrmode" data-m="raising">I'm raising one</button></div>
      <input type="hidden" name="job_code" value="CH">
      ${rec ? `${ncrDrop('Attach the NCR you were sent')}
      <div class="two"><label>Raised by <input name="raised_by" value="${esc(NCR_FROM)}"></label><label>Their ref <input name="ref_on_form" placeholder="e.g. CH-NCR-RF-003"></label></div>
      <div class="two"><label>Date on the NCR <input type="date" name="raised_date" value="${esc(today())}"></label><label>Issued to <input name="issued_to" value="Marshway Contracts Ltd"></label></div>`
    : `<div class="two"><label>Issued to <input name="issued_to"></label><label>Ref on form <input name="ref_on_form" placeholder="If it has one"></label></div>`}
      <label>Where <input name="location"></label>
      <label>What's wrong <textarea name="description" rows="5"></textarea></label>
      <label>${rec ? 'What they want done' : 'Put right by doing'} <textarea name="corrective_action" rows="3"></textarea></label>
      <div class="two"><label>Priority <select name="priority">${opts(listOf('Priority', ['Standard', 'Urgent']), 'Standard')}</select></label>
      <label>Put right by <input type="date" name="target_date"></label></div>
      <label>Notes <textarea name="notes" rows="3"></textarea></label>
      ${rec ? '' : ncrDrop('Attach photos or a file (optional)')}
      <button class="big in" data-act="savencr" data-id="">Save</button>`;
  }
  function ncrSaid(id, who, date, text, more) { // one more line in the story, plus anything that changes with it
    const n = T('NCRs').find((x) => x.ncr_id === id);
    saveNcr(id, { history: JSON.stringify(L.ncrHistory(n).concat({ who, date, text })), ...more }, 'Added in the app');
  }
  async function ncrGot(input) { // their sign-off closes it, the engineer's reply hands it back to us
    const id = input.dataset.id; const kind = input.dataset.ncrgot; const files = Array.from(input.files || []); input.value = ''; if (!files.length) return;
    if (kind === 'close') saveNcr(id, { status: 'Closed', closed_date: today(), waiting_on: '', next_step: '', next_date: '' }, 'Closed with their sign-off');
    else ncrSaid(id, 'AW Partnership (engineer)', today(), 'Replied. See the Files tab.', { waiting_on: 'Us', next_step: 'Read the engineer\'s reply and do what it says.', next_date: '' });
    await queueNcrFiles(id, kind === 'close' ? 'NCR close-out' : 'Engineer\'s reply', files);
    openSheet(ncrSheet(id)); toast(kind === 'close' ? 'Closed today. If their sign-off has another date, change it in Details.' : 'Filed. It\'s our turn now.'); save();
  }
  function addNcrFiles(list) {
    Array.from(list || []).forEach((f) => { if (f && f.size) ncrFiles.push(f); });
    const box = $('#ncrFileList'); if (box) box.innerHTML = ncrFileList();
  }
  const extOf = (f) => { const m = String(f.name || '').match(/\.([A-Za-z0-9]{2,5})$/); return m ? m[1].toLowerCase() : (/png/.test(f.type) ? 'png' : /jpe?g|heic/.test(f.type) ? 'jpg' : /pdf/.test(f.type) ? 'pdf' : 'bin'); };
  async function queueNcrFiles(ncrId, label, files) {
    const existing = T('Files').filter((f) => String(f.record_id) === ncrId).length;
    let k = existing;
    for (const f of files) {
      k += 1;
      let blob = f; let ext = extOf(f);
      if (/^image\//.test(f.type) && window.PH) { try { const r = await PH.resize(f, 2000); blob = new Blob([r.buf], { type: 'image/jpeg' }); ext = 'jpg'; } catch (e) { /* keep the original */ } }
      const base = String(f.name || '').replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9 .\-_]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50);
      const name = `${ncrId} ${String(k).padStart(2, '0')}${base ? ` ${base}` : ''}.${ext}`;
      await S.queueCall({ action: 'saveFile', folderId: NCR_FOLDER_ID, name, mime: blob.type || 'application/octet-stream', base64: await blobToB64(blob),
        record_id: ncrId, file_type: k === 1 || label !== 'NCR' ? label : `${label} ${k}`, job_code: 'CH' }, `${ncrId} file ${k}`);
    }
  }

  /* ---------- Diary: guided, section by section, then filled into the Marshway template ---------- */
  const DIARY_TPL_ID = '1DAcn4EKS-wO67ShCVR0wX6F7Yg2FsjU_';
  const SITE_LATLNG = [50.95, -2.30]; // Chase House, Moorside, Sturminster Newton
  const GROUND = ['Dry', 'Firm', 'Damp', 'Wet', 'Muddy', 'Frozen', 'Waterlogged'];
  const PROG = ['On programme', 'Ahead', 'Behind'];
  const DSTEPS = [
    { k: 'hours', t: 'Site hours', q: 'When did site open and close? Did you lose any time today?', hint: ['Weather stoppages', 'Waiting on materials or other trades', 'Access or services problems'] },
    { k: 'conditions', t: 'Weather and ground', q: 'What was the weather and the ground like?' },
    { k: 'labour', t: 'Labour on site', q: 'Who was on site today?' },
    { k: 'visitors', t: 'Visitors', q: 'Did anyone visit site?', hint: ['Client, architect, QS', 'Building Control, warranty inspector', 'Utility companies, surveyors'] },
    { k: 'plant', t: 'Plant on site', q: 'What plant and machinery was on site?' },
    { k: 'wip', t: 'Work in progress', q: 'What work went on today?', hint: ['Which trades worked where', 'What got finished', 'What starts tomorrow', 'Problems or instructions given'] },
    { k: 'programme', t: 'Programme', q: 'Are you on programme?', hint: ['Ahead or behind, and by how much', 'Why', 'What you are doing about it'] },
    { k: 'safety', t: 'Accidents, incidents and safety', q: 'Any accidents, near misses or safety issues?', hint: ['Injuries, near misses, damage', 'Unsafe acts or conditions found', 'Toolbox talks, inspections, permits'] },
    { k: 'deliveries', t: 'Deliveries', q: 'What was delivered today?', hint: ['Supplier and what came', 'Roughly what time', 'Anything short, damaged or rejected'] },
    { k: 'other', t: 'Anything else', q: 'Anything else worth recording?', hint: ['Scaffold inspections, skip swaps', 'Instructions from the client or architect', 'Neighbours, complaints, services found'] },
    { k: 'photos', t: 'Photos', q: 'Any photos from today?', hint: ['Progress in each area', 'Anything wrong or not to drawing', 'Deliveries, damage, weather'] },
    { k: 'review', t: 'Check and save' },
  ];
  const WMO = { 0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail' };
  const parseList = (v) => { try { const x = JSON.parse(v || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
  const dkey = (date) => `sm.dd.${date}`;
  let D = null; let dstep = 0;
  const saveDraft = () => { try { localStorage.setItem(dkey(D.date), JSON.stringify(D)); } catch (e) { /* full */ } };

  function rosters() {
    const prev = T('Diary').filter((r) => r.labour_list || r.plant_list).sort((a, b) => (L.d10(a.date) < L.d10(b.date) ? 1 : -1));
    const lab = []; const pl = []; const seenL = {}; const seenP = {};
    prev.forEach((r, i) => {
      parseList(r.labour_list).forEach((p) => { const k = (p.name || '').toLowerCase(); if (k && !seenL[k]) { seenL[k] = 1; lab.push({ name: p.name, company: p.company || '', trade: p.trade || '', on: i === 0 }); } });
      parseList(r.plant_list).forEach((p) => { const k = (p.item || '').toLowerCase(); if (k && !seenP[k]) { seenP[k] = 1; pl.push({ item: p.item, notes: p.notes || '', on: i === 0 }); } });
    });
    return { lab, pl };
  }
  function rowToDraft(r) {
    const lab = parseList(r.labour_list).map((p) => ({ ...p, on: true })); const pl = parseList(r.plant_list).map((p) => ({ ...p, on: true }));
    const ro = rosters();
    ro.lab.forEach((p) => { if (!lab.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) lab.push({ ...p, on: false }); });
    ro.pl.forEach((p) => { if (!pl.some((x) => x.item.toLowerCase() === p.item.toLowerCase())) pl.push({ ...p, on: false }); });
    return { date: L.d10(r.date), id: r.diary_id, open: L.t5(r.site_open), close: L.t5(r.site_close), time_lost: r.time_lost || '', weather_am: r.weather_am || '', weather_pm: r.weather_pm || '',
      ground: r.ground || '', other: r.other_details || '', labour: lab, visitors: parseList(r.visitors_list), plant: pl, wip: r.work_in_progress || '', programme_status: '', programme: r.programme || '',
      safety_ok: false, near_misses: r.near_misses || '', safety: r.safety || '', deliveries: r.deliveries_text || '', done: { labour: 1, visitors: 1, plant: 1 } };
  }
  function newDraft(date) {
    const ev = L.events(T('TimeLog')).filter((e) => e.date === date && e.job_code === 'CH');
    const ins = ev.filter((e) => e.event === 'Arrived site'); const outs = ev.filter((e) => e.event === 'Left site');
    const ro = rosters();
    return { date, id: `CH-${date}`, open: ins[0] ? ins[0].time : '', close: outs.length ? outs[outs.length - 1].time : '', time_lost: '', weather_am: '', weather_pm: '', ground: '', other: '',
      labour: ro.lab, visitors: [], plant: ro.pl, wip: '', programme_status: '', programme: '', safety_ok: false, near_misses: '', safety: '', deliveries: '', done: {} };
  }
  async function fillWeather() {
    if (!navigator.onLine || (D.weather_am && D.weather_pm)) return;
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${SITE_LATLNG[0]}&longitude=${SITE_LATLNG[1]}&hourly=temperature_2m,weather_code&timezone=Europe%2FLondon&start_date=${D.date}&end_date=${D.date}`;
      const draftDate = D.date;
      const j = await (await fetch(u)).json();
      const at = (h) => { const i = j.hourly.time.findIndex((t) => t.endsWith(`T${h}:00`)); return i < 0 ? '' : `${WMO[j.hourly.weather_code[i]] || 'Mixed'}, ${Math.round(j.hourly.temperature_2m[i])}°C`; };
      if (!D || D.date !== draftDate) return;
      if (!D.weather_am) D.weather_am = at('09'); if (!D.weather_pm) D.weather_pm = at('15');
      saveDraft(); if (DSTEPS[dstep].k === 'conditions') openSheet(wizard());
    } catch (e) { /* no weather, he can type it */ }
  }
  const has = (v) => String(v || '').trim() !== '';
  function stepDone(k) {
    switch (k) {
      case 'hours': return has(D.open) && has(D.close) && has(D.time_lost);
      case 'conditions': return has(D.weather_am) && has(D.weather_pm) && has(D.ground);
      case 'labour': return D.labour.some((p) => p.on) || !!D.done.labour;
      case 'visitors': return !!D.done.visitors || D.visitors.length > 0;
      case 'plant': return !!D.done.plant || D.plant.some((p) => p.on);
      case 'wip': return has(D.wip);
      case 'programme': return has(D.programme_status) || has(D.programme);
      case 'safety': return D.safety_ok || has(D.safety);
      case 'deliveries': return has(D.deliveries);
      case 'other': return has(D.other);
      case 'photos': return !!D.done.photos || (D._pc || 0) > 0;
      default: return true;
    }
  }
  const field = (f, label, type, ph) => `<label>${label}<input ${type ? `type="${type}"` : ''} data-f="${f}" value="${esc(D[f])}" placeholder="${esc(ph || '')}"></label>`;
  const talk = (f, ph, rows) => `<div class="voice"><textarea data-f="${f}" id="dv_${f}" rows="${rows || 6}" placeholder="${esc(ph || 'Tap the microphone and talk')}">${esc(D[f])}</textarea>
    ${(window.SpeechRecognition || window.webkitSpeechRecognition) ? `<button class="micbtn" data-act="dlisten" data-f="${f}" aria-label="Talk">${ic('mic')}</button>` : ''}</div>`;
  const chips = (f, list, extra) => `<div class="chips">${list.map((v) => `<button class="chipbtn${D[f] === v ? ' on' : ''}" data-act="dset" data-f="${f}" data-v="${esc(v)}"${extra || ''}>${esc(v)}</button>`).join('')}</div>`;
  const none = (f, txt) => `<button class="ghost wide" data-act="dnone" data-f="${f}" data-v="${esc(txt)}">${esc(txt)}</button>`;
  function listStep(list, cols, labels, emptyTxt, tick) {
    const rows = D[list].map((p, i) => `<div class="pick${tick && !p.on ? ' off' : ''}">
      ${tick ? `<button class="tick${p.on ? ' on' : ''}" data-act="dtoggle" data-list="${list}" data-i="${i}" aria-label="On site"></button>` : ''}
      <span>${esc(p[cols[0]])}<small>${esc(cols.slice(1).map((c) => p[c]).filter(Boolean).join(' · '))}</small></span>
      <button class="iconbtn sm" data-hold data-act="drem" data-list="${list}" data-i="${i}" aria-label="Remove">${ic('close')}</button></div>`).join('');
    return `${rows ? `<div class="picks">${rows}</div>` : ''}
      <div class="addrow">${cols.map((c, j) => `<input id="na_${c}" placeholder="${labels[j]}">`).join('')}
      <button class="ghost" data-act="dadd" data-list="${list}" data-cols="${cols.join(',')}">${ic('plus')}Add</button></div>
      ${emptyTxt ? `<button class="ghost wide" data-act="dmark" data-k="${list}">${emptyTxt}</button>` : ''}`;
  }
  function stepBody(k) {
    switch (k) {
      case 'hours': return `<div class="two">${field('open', 'Site open', 'time')}${field('close', 'Site closed', 'time')}</div>
        <p class="small muted">Filled in from your arrivals and departures. Change them if they're wrong.</p>
        <label>Time lost</label>${talk('time_lost', 'e.g. 2 hours lost to rain in the morning, no work outside', 3)}${none('time_lost', 'No time lost')}`;
      case 'conditions': return `${field('weather_am', 'Weather and temp, morning', '', 'e.g. Overcast, 6°C')}${field('weather_pm', 'Weather and temp, afternoon', '', 'e.g. Light rain, 8°C')}
        ${navigator.onLine ? '<p class="small muted">Filled in from the forecast for Chase House. Change it if it was different on site.</p>' : ''}
        <label>Ground</label>${chips('ground', GROUND)}`;
      case 'labour': return `<p class="small muted">Tick who was on site. Yesterday's list is here to save you saying it again.</p>${listStep('labour', ['name', 'company', 'trade'], ['Name', 'Company', 'Trade'], '', true)}`;
      case 'visitors': return listStep('visitors', ['name', 'company', 'notes'], ['Name', 'Company', 'Why'], 'No visitors today', false);
      case 'plant': return `<p class="small muted">Tick what was on site.</p>${listStep('plant', ['item', 'notes'], ['Plant or machine', 'Notes (on hire, off hire)'], 'No plant on site', true)}`;
      case 'wip': return talk('wip', 'Talk through the day: who worked where, what finished, what starts tomorrow', 8);
      case 'programme': return `${chips('programme_status', PROG)}<label>Detail</label>${talk('programme', 'e.g. Two days behind on roofing because the felt was short; extra roofer in Thursday', 4)}`;
      case 'safety': return `<button class="chipbtn wide${D.safety_ok ? ' on' : ''}" data-act="dsafe">No accidents or incidents today</button>
        <label>Near misses<input type="number" inputmode="numeric" data-f="near_misses" value="${esc(D.near_misses)}" placeholder="0"></label>
        <label>Detail</label>${talk('safety', 'Anything that happened, inspections done, toolbox talks', 4)}`;
      case 'deliveries': return `${talk('deliveries', 'e.g. Travis Perkins, 10am, blocks and sand, all correct', 4)}${none('deliveries', 'No deliveries')}`;
      case 'other': return `${talk('other', 'Anything else for the record', 4)}${none('other', 'Nothing else')}`;
      case 'photos': return `${photoPicker(D.date, 'Take or add photos')}
        <p class="small muted">They go on a Site Photos page at the end of the Word copy, and into Drive as separate pictures. Add a few words under each so you know what it shows.</p>
        <div id="photoGrid" data-date="${esc(D.date)}"></div>
        <button class="ghost wide" data-act="dmark" data-k="photos">No photos today</button>`;
      default: return review();
    }
  }
  function sumOf(k) {
    switch (k) {
      case 'hours': return `${D.open || '?'} to ${D.close || '?'} · time lost: ${D.time_lost || '?'}`;
      case 'conditions': return `AM ${D.weather_am || '?'} · PM ${D.weather_pm || '?'} · ground ${D.ground || '?'}`;
      case 'labour': { const on = D.labour.filter((p) => p.on); return on.length ? `${on.length} on site: ${on.map((p) => p.name).join(', ')}` : 'Nobody listed'; }
      case 'visitors': return D.visitors.length ? D.visitors.map((v) => v.name).join(', ') : 'None';
      case 'plant': { const on = D.plant.filter((p) => p.on); return on.length ? on.map((p) => p.item).join(', ') : 'None'; }
      case 'programme': return [D.programme_status, D.programme].filter(has).join('. ');
      case 'safety': return [D.safety_ok ? 'No accidents or incidents' : '', Number(D.near_misses) ? `${D.near_misses} near miss` : '', D.safety].filter(has).join('. ');
      case 'photos': return D._pc ? `${D._pc} photo${D._pc > 1 ? 's' : ''}` : 'No photos';
      default: return D[k] || '';
    }
  }
  function review() {
    const missing = DSTEPS.slice(0, -1).filter((s) => !stepDone(s.k));
    return `${missing.length ? `<p class="warnline">${missing.length} section${missing.length > 1 ? 's' : ''} not covered yet. Tap to fill ${missing.length > 1 ? 'them' : 'it'} in.</p>` : '<p class="okline">Every section covered.</p>'}
      <div class="rows">${DSTEPS.slice(0, -1).map((s, i) => `<button class="row" data-act="dgo" data-i="${i}"><span class="ico ${stepDone(s.k) ? 'green' : 'red'}">${ic(stepDone(s.k) ? 'tick' : 'ncr')}</span>
        <span><b>${esc(s.t)}</b><small class="clip">${esc(sumOf(s.k) || 'Not covered')}</small></span>${ic('chev', 'dim')}</button>`).join('')}</div>
      <button class="big in" data-act="dsave">Save diary and create the Word copy</button>`;
  }
  function wizard() {
    const s = DSTEPS[dstep]; const last = dstep === DSTEPS.length - 1;
    return `<div class="wiz"><div class="dots">${DSTEPS.map((x, i) => `<button class="d${i === dstep ? ' on' : ''}${i !== dstep && stepDone(x.k) && x.k !== 'review' ? ' done' : ''}" data-act="dgo" data-i="${i}" aria-label="${esc(x.t)}"></button>`).join('')}</div>
      <p class="eyebrow">Site diary · ${esc(dayName(D.date))} ${esc(L.uk(D.date))} · ${dstep + 1} of ${DSTEPS.length}</p>
      <h2>${esc(s.t)}</h2>${s.q ? `<p class="ask">${esc(s.q)}</p>` : ''}
      ${s.hint ? `<ul class="hints">${s.hint.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      ${stepBody(s.k)}
      ${last ? '' : `<div class="wiznav"><button class="ghost" data-act="dprev"${dstep ? '' : ' disabled'}>Back</button><button class="big in" data-act="dnext">${stepDone(s.k) ? 'Next' : 'Next'}</button></div>`}</div>`;
  }
  function startDiary(date) {
    const t = date || today();
    let saved = null; try { saved = JSON.parse(localStorage.getItem(dkey(t)) || 'null'); } catch (e) { saved = null; }
    const row = T('Diary').find((r) => L.d10(r.date) === t && r.job_code === 'CH');
    D = saved || (row ? rowToDraft(row) : newDraft(t));
    dstep = saved ? (saved._step || 0) : 0;
    openSheet(wizard()); fillWeather();
  }
  const goStep = (i) => { dstep = Math.max(0, Math.min(DSTEPS.length - 1, i)); D._step = dstep; saveDraft(); openSheet(wizard()); };

  /* ---------- photos for a day's diary (kept on the phone in IndexedDB until the diary goes) ---------- */
  const photoPicker = (date, label) => `<label class="big in photopick">${ic('camera')}${esc(label)}<input type="file" accept="image/*" multiple data-photo-date="${esc(date)}" hidden></label>`;
  let photoUrls = [];
  async function fillPhotoGrid() {
    const g = $('#photoGrid'); if (!g || !window.PH) return;
    const date = g.dataset.date; let list = [];
    try { list = await PH.list(date); } catch (e) { g.innerHTML = '<p class="warnline">This phone won\'t store photos for the app. Check it isn\'t in private browsing.</p>'; return; }
    photoUrls.forEach((u) => URL.revokeObjectURL(u)); photoUrls = [];
    if (D && D.date === date) { D._pc = list.length; saveDraft(); }
    g.innerHTML = list.length ? `<div class="photos">${list.map((p, i) => { const u = URL.createObjectURL(new Blob([p.buf], { type: 'image/jpeg' })); photoUrls.push(u);
      return `<div class="photo"><button data-act="phview" data-date="${esc(date)}" data-id="${esc(p.id)}" aria-label="See photo ${i + 1} full size"><img src="${u}" alt=""></button><div class="pmeta"><span>${i + 1}${p.at ? ` · ${esc(p.at)}` : ''}</span>
        <button class="iconbtn sm" data-hold data-act="phrem" data-id="${esc(p.id)}" aria-label="Remove photo">${ic('close')}</button></div>
        <input data-pc="${esc(p.id)}" value="${esc(p.caption)}" placeholder="What it shows, e.g. Kitchen steel in"></div>`; }).join('')}</div>` : '';
  }
  async function addPhotos(input) {
    const date = input.dataset.photoDate; const files = Array.from(input.files || []); input.value = '';
    if (!files.length) return;
    let n = 0; let last = null;
    for (const f of files) { try { last = await PH.add(date, f); n += 1; } catch (e) { /* not a picture the phone can read */ } }
    if (n) peek(last, n); else toast('Couldn\'t read that picture.');
    if ($('#photoGrid')) fillPhotoGrid(); else render();
  }
  // A small look at the photo you've just taken. It goes by itself, or tap it to see it properly.
  function peek(p, n) {
    const old = $('#peek'); if (old) old.remove(); const u = photoUrl(p); const b = document.createElement('button');
    b.id = 'peek'; b.dataset.act = 'phview'; b.dataset.date = p.date; b.dataset.id = p.id; b.setAttribute('aria-label', 'See the photo full size');
    b.innerHTML = `<img src="${u}" alt="">${n > 1 ? `<em>${n}</em>` : ''}`; document.body.append(b);
    setTimeout(() => { b.classList.add('gone'); setTimeout(() => { b.remove(); URL.revokeObjectURL(u); }, 300); }, 4000);
  }
  const photoUrl = (p) => URL.createObjectURL(new Blob([p.buf], { type: 'image/jpeg' }));
  // The viewer: swipe between a day's photos, tap to zoom, write a caption, hold to delete
  let vw = null;
  async function openView(date, id) {
    let list = []; try { list = await PH.list(date); } catch (e) { list = []; }
    if (!list.length) { closeView(); return; }
    if (vw) vw.urls.forEach((u) => URL.revokeObjectURL(u));
    vw = { date, list, urls: list.map(photoUrl), i: Math.max(0, list.findIndex((p) => p.id === id)) };
    const el = $('#view'); el.innerHTML = `<div class="vtop"><span id="vn"></span><button class="iconbtn" data-act="phclose" aria-label="Close">${ic('close')}</button></div>
      <div class="vtrack">${vw.urls.map((u, i) => `<div class="vs" data-i="${i}"><img src="${u}" alt="Photo ${i + 1}"></div>`).join('')}</div>
      <div class="vfoot"><input id="vcap" placeholder="What it shows" aria-label="Caption" autocomplete="off"><button class="iconbtn" data-hold data-act="phdel" aria-label="Hold to delete this photo">${ic('bin')}</button></div>`;
    el.hidden = false; const tr = $('.vtrack', el); tr.scrollLeft = vw.i * tr.clientWidth; viewAt(vw.i);
    tr.onscroll = () => { const i = Math.round(tr.scrollLeft / tr.clientWidth); if (vw && i !== vw.i && vw.list[i]) viewAt(i); };
    tr.onclick = (e) => { const sl = e.target.closest('.vs'); if (!sl) return; const r = sl.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height; const z = sl.classList.toggle('zoom'); tr.classList.toggle('still', z); if (z) { sl.scrollLeft = sl.scrollWidth * x - r.width / 2; sl.scrollTop = sl.scrollHeight * y - r.height / 2; } };
    $('#vcap').oninput = (e) => { const p = vw.list[vw.i]; p.caption = e.target.value; PH.update(p.id, { caption: p.caption.trim() }); };
  }
  function viewAt(i) { vw.i = i; $('#vn').textContent = `${i + 1} of ${vw.list.length}${vw.list[i].at ? ` · ${vw.list[i].at}` : ''}`; const c = $('#vcap'); if (document.activeElement === c) c.blur(); c.value = vw.list[i].caption || ''; }
  function closeView() {
    if (vw) vw.urls.forEach((u) => URL.revokeObjectURL(u)); vw = null; $('#view').hidden = true; $('#view').innerHTML = '';
    if ($('#photoGrid')) fillPhotoGrid(); updatePhotoCount();
  }
  async function photosFor(date) {
    if (!window.PH) return [];
    try { return (await PH.list(date)).map((p) => ({ bytes: new Uint8Array(p.buf), w: p.w, h: p.h, caption: p.caption, at: p.at })); } catch (e) { return []; }
  }

  function docData(d) {
    const prog = [d.programme_status, d.programme].filter(has).join('. ');
    const safety = [d.safety_ok ? 'No accidents or incidents' : '', Number(d.near_misses) ? `${d.near_misses} near miss${Number(d.near_misses) > 1 ? 'es' : ''}` : '', d.safety].filter(has).join('. ');
    return { project: jobName('CH'), manager: 'Jack Pinder', date_uk: L.uk(d.date), open: d.open, close: d.close, time_lost: d.time_lost, weather_am: d.weather_am, weather_pm: d.weather_pm,
      ground: d.ground, other: d.other, labour: d.labour.filter((p) => p.on), visitors: d.visitors, plant: d.plant.filter((p) => p.on), wip: d.wip, programme: prog, safety, deliveries: d.deliveries,
      completed_by: 'Jack Pinder', signed: 'J.Pinder' };
  }
  const tplCached = () => { try { return localStorage.getItem('sm.tpl.diary'); } catch (e) { return null; } };
  async function ensureTemplate() {
    if (tplCached() || !navigator.onLine || !S.cfg()) return !!tplCached();
    try { const f = await S.call({ action: 'getFile', id: DIARY_TPL_ID }); localStorage.setItem('sm.tpl.diary', f.base64); return true; } catch (e) { return false; }
  }
  const b64ToBytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
  const blobToB64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  const docName = (date) => `CH Site Diary ${date.slice(8, 10)}-${date.slice(5, 7)}-${date.slice(0, 4)}.docx`;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthFolder = (date) => `${date.slice(0, 7)} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
  async function makeDoc(d) { const t = tplCached(); if (!t) return null; return DOCX.fillDiary(b64ToBytes(t), { ...docData(d), photos: await photosFor(d.date) }); }
  const bytesToB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  async function queueDoc(d) {
    const blob = await makeDoc(d); if (!blob) return false;
    const pics = await photosFor(d.date); const dmy0 = `${d.date.slice(8, 10)}-${d.date.slice(5, 7)}-${d.date.slice(0, 4)}`;
    for (let i = 0; i < pics.length; i += 1) {
      const p = pics[i];
      await S.queueCall({ action: 'saveFile', name: `CH ${dmy0} photo ${String(i + 1).padStart(2, '0')}${p.caption ? ` ${p.caption.replace(/[^A-Za-z0-9 .\-_]/g, '').trim().slice(0, 40)}` : ''}.jpg`,
        subfolder: `${monthFolder(d.date)}/Photos ${dmy0}`, mime: 'image/jpeg', base64: bytesToB64(p.bytes) }, `Photo ${i + 1} for ${L.uk(d.date)}`);
    }
    await S.queueCall({ action: 'saveFile', name: docName(d.date), subfolder: monthFolder(d.date), mime: blob.type, base64: await blobToB64(blob), record_id: d.id, file_type: 'Diary sheet', job_code: 'CH',
      email: true, subject: `Site diary ${L.uk(d.date)}, Chase House`, note: `Daily site diary for ${dayName(d.date)} ${L.uk(d.date)}.` }, `Diary document for ${L.uk(d.date)}`);
    return true;
  }
  async function saveDiary() {
    const missing = DSTEPS.slice(0, -1).filter((s) => !stepDone(s.k));
    if (missing.length && !confirm(`${missing.map((s) => s.t).join(', ')} not covered. Save anyway?`)) return;
    const d = D; const dd = docData(d);
    const row = { job_code: 'CH', date: d.date, labour: dd.labour.length, near_misses: d.near_misses || '', notes: d.wip, site_open: d.open, site_close: d.close, time_lost: d.time_lost,
      weather_am: d.weather_am, weather_pm: d.weather_pm, ground: d.ground, other_details: d.other, labour_list: JSON.stringify(dd.labour.map(({ name, company, trade }) => ({ name, company, trade }))),
      visitors_list: JSON.stringify(d.visitors), plant_list: JSON.stringify(dd.plant.map(({ item, notes }) => ({ item, notes }))), work_in_progress: d.wip, programme: dd.programme, safety: dd.safety,
      deliveries_text: d.deliveries, status: 'Saved', source: 'App, guided' };
    if (T('Diary').some((x) => x.diary_id === d.id)) S.update('Diary', d.id, row, 'Diary updated in the app'); else S.append('Diary', { ...row, diary_id: d.id }, 'Diary written in the app');
    await ensureTemplate();
    const ok = await queueDoc(d);
    if (!ok) S.update('Diary', d.id, { status: 'Needs Word copy' }, 'Template not on this phone yet');
    localStorage.removeItem(dkey(d.date)); D = null; closeSheet();
    toast(ok ? 'Diary saved. The Word copy goes to Drive and your email when you have signal.' : 'Diary saved. The Word copy will be made next time you have signal.');
    save();
  }
  async function catchUpDocs() { // diaries saved before the template reached this phone
    const need = T('Diary').filter((r) => r.status === 'Needs Word copy' && !r._pending);
    ensureRfiTemplate(); ensureFuTemplate();
    if (localStorage.getItem('sm.tracker.owed')) sendTracker(false, localStorage.getItem('sm.tracker.owed'));
    else ensureTrackerTemplate();
    if (window.PH) PH.prune(30, T('Diary').filter((r) => !r._pending).map((r) => L.d10(r.date))).catch(() => {});
    const haveTpl = await ensureTemplate(); // fetched once while there's signal, so diaries can be made offline later
    if (!need.length || !haveTpl) return;
    for (const r of need) { const d = rowToDraft(r); d.labour = d.labour.filter((p) => p.on); d.plant = d.plant.filter((p) => p.on); if (await queueDoc(d)) S.update('Diary', r.diary_id, { status: 'Saved' }, 'Word copy made'); }
    sync(true);
  }
  async function shareDoc(id) {
    const r = T('Diary').find((x) => x.diary_id === id); if (!r) return;
    if (!(await ensureTemplate())) { toast('Need signal once to fetch the diary template.'); return; }
    const blob = await makeDoc(rowToDraft(r)); const file = new File([blob], docName(L.d10(r.date)), { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: file.name }); } catch (e) { /* cancelled */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  function diary_() {
    const rows = T('Diary').sort((a, b) => (L.d10(a.date) < L.d10(b.date) ? 1 : -1));
    const t = today(); const has0 = rows.find((d) => L.d10(d.date) === t && d.job_code === 'CH');
    let draft = null; try { draft = localStorage.getItem(dkey(t)); } catch (e) { draft = null; }
    return `<section class="card photoadd">${photoPicker(t, 'Add photos to today\'s diary')}<div class="small muted center" id="photoCount" data-date="${t}"></div></section>
      ${has0 ? '' : `<button class="card cta" data-act="dstart" data-date="${t}">${ic('mic')}<span><b>${draft ? 'Carry on with today\'s diary' : 'Start today\'s diary'}</b><small>It asks you each section in turn. Just talk.</small></span>${ic('chev', 'dim')}</button>`}
      <section class="card list">${rows.map((d) => `<button class="item" data-act="diary" data-id="${esc(d.diary_id)}">
        <span class="main"><b>${esc(dayName(L.d10(d.date)))} ${esc(dmy(d.date))}</b>
        <small>${[d.labour !== '' && d.labour !== undefined ? `${esc(d.labour)} on site` : '', d.weather_am ? esc(d.weather_am) : '', d._pending ? 'not sent yet' : ''].filter(Boolean).join(' · ')}</small>
        ${d.notes ? `<span class="snip">${esc(String(d.notes).slice(0, 120))}</span>` : ''}</span>
        ${chip(T('Files').some((f) => f.record_id === d.diary_id) ? 'In Drive' : (d.status || 'Saved'), T('Files').some((f) => f.record_id === d.diary_id) ? 'green' : 'amber')}</button>`).join('') || '<p class="muted small pad">No diary entries yet.</p>'}</section>
      <button class="ghost wide" data-act="dstart" data-date="">${ic('plus')}Diary for another day</button>`;
  }
  function diarySheet(id) {
    const r = T('Diary').find((x) => x.diary_id === id); if (!r) return '<p>Not found.</p>';
    const d = rowToDraft(r);
    const f = (n, v) => (has(v) ? `<dt>${n}</dt><dd>${esc(v)}</dd>` : '');
    return `<p class="eyebrow">Site diary</p><h2>${esc(dayName(d.date))} ${esc(L.uk(d.date))}</h2>
      <dl>${f('Site hours', d.open || d.close ? `${d.open} to ${d.close}` : '')}${f('Time lost', d.time_lost)}${f('Weather', [d.weather_am && `AM ${d.weather_am}`, d.weather_pm && `PM ${d.weather_pm}`].filter(Boolean).join(' · '))}${f('Ground', d.ground)}
      ${f('Labour', d.labour.filter((p) => p.on).map((p) => `${p.name}${p.trade ? ` (${p.trade})` : ''}`).join(', '))}${f('Visitors', d.visitors.map((v) => `${v.name}${v.company ? `, ${v.company}` : ''}`).join('; '))}
      ${f('Plant', d.plant.filter((p) => p.on).map((p) => p.item).join(', '))}${f('Work in progress', d.wip || r.notes)}${f('Programme', d.programme)}${f('Safety', d.safety)}${f('Deliveries', d.deliveries)}${f('Other', d.other)}</dl>
      <h3>Files</h3>${fileLinks(r.diary_id)}
      <p class="small muted">Photos for this day are on the Site Photos page of the Word copy, and in the Photos folder for the day in Drive.</p>
      <button class="big in" data-act="dshare" data-id="${esc(r.diary_id)}">Share the Word copy</button>
      <button class="ghost wide" data-act="dstart" data-date="${esc(d.date)}">${ic('hand')}Change this diary</button>`;
  }


  /* ---------- Pay: locked behind Face ID, worked out on the phone, never sent anywhere ---------- */
  const PKEY = 'sm.pay';
  const payStore = () => { try { return { set: {}, months: {}, leave: {}, ...JSON.parse(localStorage.getItem(PKEY) || '{}') }; } catch (e) { return { set: {}, months: {}, leave: {} }; } };
  const paySave = (p) => { try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch (e) { /* full */ } };
  const gbp = (n) => (Number(n) || 0).toLocaleString('en-GB', { style: 'currency', currency: 'GBP' });
  const monthName = (ym) => new Date(`${ym}-15T12:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const monthShort = (ym) => new Date(`${ym}-15T12:00`).toLocaleDateString('en-GB', { month: 'short' });
  let payOpenUntil = 0; let payMonthSel = null;
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
  const hasFaceId = () => !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  async function sha(t) { return b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`site-manager:${t}`))); }

  let payReq = null; // the Face ID request in progress, so a stuck one can be cancelled
  function faceIdGet(anyKey) {
    if (payReq) { try { payReq.abort(); } catch (e) {} }
    payReq = new AbortController();
    const p = payStore();
    const pk = { challenge: rnd(32), userVerification: 'required', timeout: 60000 };
    if (!anyKey) pk.allowCredentials = [{ type: 'public-key', id: unb64u(p.cred) }];
    return navigator.credentials.get({ publicKey: pk, signal: payReq.signal }).finally(() => { payReq = null; });
  }
  function payUnlocked() { payOpenUntil = Date.now() + 5 * 60 * 1000; openSheet(paySheet()); }
  function openPay(d) {
    const p = payStore();
    if (Date.now() < payOpenUntil) { openSheet(paySheet()); return; }
    if (p.cred && hasFaceId()) {
      // the phone has lost its key before: go straight to Face ID and make a fresh one
      if (p.needNew || (d && d.fresh)) { payFaceIdSetup(); return; }
      // straight from the tap, so iPhone shows Face ID without asking twice
      faceIdGet(false).then(payUnlocked).catch((err) => {
        const q = payStore(); q.needNew = true; paySave(q);
        openSheet(payLocked(err && err.name === 'AbortError' ? 'Face ID was interrupted.' : 'This phone has lost its Face ID key for Pay. Tap below and it makes a new one.', true));
      });
      return;
    }
    openSheet(p.pinHash ? payLocked('') : paySetup());
  }
  function paySetup() {
    return `<p class="eyebrow">${ic('lock')} Pay</p><h2>Lock your pay with Face ID</h2>
      <p class="small muted">Your pay figures are worked out on this phone from your hours. They're never sent to the Database or Drive. Face ID keeps them private if someone else picks up your phone.</p>
      ${hasFaceId() ? '<button class="big in" data-act="payfaceid">Turn on Face ID</button>' : ''}
      <label>${hasFaceId() ? 'Or use a passcode instead' : 'Choose a passcode'} <input type="password" inputmode="numeric" name="paypin" placeholder="At least 4 digits" autocomplete="off"></label>
      <button class="ghost wide" data-act="paypinset">Use this passcode</button>`;
  }
  function payLocked(msg, failed) {
    const p = payStore();
    return `<p class="eyebrow">${ic('lock')} Pay</p><h2>Pay is locked</h2>${msg ? `<p class="warnline">${esc(msg)}</p>` : ''}
      ${p.cred && hasFaceId() ? `<button class="big in" data-act="pay"${failed ? ' data-fresh="1"' : ''}>Unlock with Face ID</button>` : ''}
      ${failed && hasFaceId() ? '<p class="small muted">If your iPhone asks where to save the passkey, pick Passwords (iCloud) so it stays on this phone.</p>' : ''}
      ${p.pinHash ? `<label>Passcode <input type="password" inputmode="numeric" name="paypin" autocomplete="off"></label><button class="${p.cred ? 'ghost wide' : 'big in'}" data-act="paypin">Unlock</button>` : ''}`;
  }
  function payFaceIdSetup() {
    const p = payStore();
    if (!p.uid) { p.uid = b64u(rnd(16)); paySave(p); } // same user id every time, so the iPhone replaces the old key, no pile-up
    navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Site Manager' }, user: { id: unb64u(p.uid), name: 'Pay', displayName: 'Site Manager Pay' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' } } })
      .then((c) => { const q = payStore(); q.cred = b64u(c.rawId); q.needNew = false; q.fails = 0; paySave(q); payUnlocked(); })
      .catch((err) => openSheet(payLocked(err && err.name === 'NotAllowedError' ? 'Face ID was cancelled. Tap to try again.' : `Face ID didn't go through${err && err.name ? ` (${err.name})` : ''}. Tap to try again.`, true)));
  }

  function paySheet() {
    const p = payStore(); const set = { ...L.PAY_DEFAULTS, ...p.set };
    const cur = today().slice(0, 7);
    const sel = payMonthSel || cur;
    const ds = L.days(T('TimeLog'), T('Gaps'));
    const sickIn = (ym) => Object.entries(p.leave).filter(([d, w]) => w === 'Sick' && d.slice(0, 7) === ym).length;
    const mo = { sick: sickIn(sel), ...(p.months[sel] || {}) };
    const ps = L.payslip(sel, ds, p.leave, set, mo);
    const nextPs = L.payslip(L.nextMonth(cur), ds, p.leave, set, {});
    const months = []; for (let m = '2026-08'; m <= L.nextMonth(cur); m = L.nextMonth(m)) months.push(m);
    const line = (label, v, cls) => `<div class="pl${cls ? ` ${cls}` : ''}"><span>${label}</span><b>${v}</b></div>`;
    const actual = Number((p.months[sel] || {}).actualNet);
    const diff = actual ? Math.round((actual - ps.net) * 100) / 100 : null;
    const whyDiff = diff === null ? '' : Math.abs(diff) < 0.02 ? '<p class="okline">Matches your payslip.</p>'
      : `<p class="warnline">Your payslip is ${gbp(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than this.${ps.sl && Math.abs(diff - ps.sl) < 1 ? ' That\'s the student loan: your payslip isn\'t taking it.' : ' Check the overtime hours and any extra pay above.'}</p>`;
    const inp = (scope, k, label, v, ph, type) => `<label>${label}<input data-pay="${scope}" data-k="${k}" ${type ? `type="${type}"` : 'inputmode="decimal"'} value="${esc(v === undefined || v === null ? '' : v)}" placeholder="${esc(ph || '')}"></label>`;
    const mtd = L.monthToDate(cur, today(), ds, p.leave, set);
    const weekLine = (w) => {
      const left = Math.round((set.weekly - w.total) * 10) / 10;
      const right = w.overtime ? `${w.overtime} h over · ${gbp(w.otPay)}` : (w.done ? 'no overtime' : `${left} h to go`);
      return `<div class="pl"><span>Week from ${esc(L.ukShort(w.monday))}${w.done ? '' : ' <em>so far</em>'}<small>${w.total} h of ${set.weekly}${w.off.length ? ` (incl. ${w.off.map((o) => `${esc(o.why.toLowerCase())} ${esc(L.ukShort(o.date))}`).join(', ')})` : ''}</small></span><b>${right}</b></div>`;
    };
    return `<p class="eyebrow">${ic('lock')} Pay · worked out on this phone only</p>
      <h2>Earned in ${esc(monthName(cur))} so far</h2>
      <div class="paybig"><span>Before tax</span><b>${gbp(mtd.gross)}</b><small>About ${gbp(mtd.net)} take-home · up to ${esc(L.uk(mtd.upTo))}</small></div>
      <div class="mtd">
        <div><b>${mtd.totalHours} h</b><span>Hours</span></div>
        <div><b>${mtd.otHours} h</b><span>Overtime</span></div>
        <div><b>${gbp(mtd.otPay)}</b><span>Overtime pay</span></div>
      </div>
      <div class="payslip">
        ${line(`Basic pay<small>${mtd.workdays} working day${mtd.workdays === 1 ? '' : 's'} × ${gbp(mtd.dayRate)}${mtd.sick ? `, ${mtd.sick} sick on SSP` : ''} · paid ${esc(L.uk(mtd.basicPaid))}</small>`, gbp(mtd.basic))}
        ${line(`Overtime<small>${mtd.otHours} h × ${gbp(mtd.rate)} · paid ${esc(L.uk(mtd.otPaid))}</small>`, gbp(mtd.otPay))}
        ${line('Earned so far', gbp(mtd.gross), 'tot')}
      </div>
      <div class="weeks">${mtd.weeks.map(weekLine).join('')}</div>
      <p class="small muted">Hours: ${mtd.worked} h worked${mtd.offHours ? ` + ${mtd.offHours} h holiday, sick or bank holiday` : ''}. Overtime is each week's hours over ${set.weekly}, counted in the month that week's Friday falls in. Take-home is an estimate until the month ends.</p>
      <h2 class="mt">Payslips</h2>
      <div class="seg mini months">${months.map((m) => `<button class="${m === sel ? 'on' : ''}" data-act="paymonth" data-m="${m}">${esc(monthShort(m))}</button>`).join('')}</div>
      <h3>Payslip for ${esc(monthName(sel))}</h3>
      <div class="paybig"><span>Take-home</span><b>${gbp(ps.net)}</b><small>Paid ${esc(L.uk(ps.payDate))}${sel > cur ? ' · so far, from the hours logged' : ''}</small></div>
      <div class="payslip">
        <h3>Additions</h3>
        ${line('Monthly pay', gbp(ps.salary))}
        ${line(`${ps.otHours} hours @ ${gbp(ps.rate)}<small>overtime worked in ${esc(monthName(ps.workMonth))}${ps.otOverridden ? ', your figure' : ''}</small>`, gbp(ps.otPay))}
        ${ps.sick ? line(`Statutory Sick Pay<small>${ps.sick} day${ps.sick > 1 ? 's' : ''}</small>`, gbp(ps.ssp)) : ''}
        ${ps.extra ? line(`Additional pay${ps.extraNote ? `<small>${esc(ps.extraNote)}</small>` : ''}`, gbp(ps.extra)) : ''}
        ${ps.sick ? line('Unpaid sick', `−${gbp(ps.sickDeduction)}`) : ''}
        ${line('Total', gbp(ps.gross), 'tot')}
        <h3>Deductions</h3>
        ${line('Tax', gbp(ps.tax))}
        ${line('National Insurance', gbp(ps.ni))}
        ${set.plan !== 'None' ? line(`Student loan<small>${esc(set.plan)}</small>`, gbp(ps.sl)) : ''}
        ${line('NEST pension', gbp(ps.pension))}
        ${line('Total', gbp(ps.deductions), 'tot')}
        <p class="small muted">Marshway also pays ${gbp(ps.erPension)} into your NEST pension and ${gbp(ps.erNi)} employer NI on top.</p>
      </div>
      <h3>Overtime worked in ${esc(monthName(ps.workMonth))}</h3>
      <p class="small muted">Each week over ${set.weekly} hours, counted in the month the Friday falls in. Holidays, sick days and bank holidays count as ${set.daily} hours so they don't cut your overtime.</p>
      <div class="weeks">${ps.weeks.map((w) => `<div class="pl"><span>Week from ${esc(L.ukShort(w.monday))}<small>${w.worked} h worked${w.off.length ? ` + ${w.off.map((o) => `${esc(o.why.toLowerCase())} ${esc(L.ukShort(o.date))}`).join(', ')}` : ''}</small></span><b>${w.overtime ? `${w.overtime} h over` : '–'}</b></div>`).join('')}</div>
      ${ps.trackedOt === 0 && !ps.weeks.some((w) => w.worked) ? `<p class="warnline">The tracker has no hours for ${esc(monthName(ps.workMonth))}. Put in the overtime hours from your timesheet below.</p>` : ''}
      ${sel <= cur ? `<p class="small muted">Building up for ${esc(monthName(L.nextMonth(cur)))}'s pay: ${nextPs.trackedOt} h overtime so far this month (${gbp(nextPs.otPay)} before tax).</p>` : ''}
      <h3>Change this month</h3>
      <div class="two">${inp('m', 'otHours', 'Overtime hours', p.months[sel] && p.months[sel].otHours, `${ps.trackedOt} from tracker`)}${inp('m', 'extra', 'Extra pay £', p.months[sel] && p.months[sel].extra, 'e.g. travel time')}</div>
      ${inp('m', 'extraNote', 'What the extra pay is for', p.months[sel] && p.months[sel].extraNote, 'Optional', 'text')}
      <h3>Check against your payslip</h3>
      ${inp('m', 'actualNet', 'Take-home on your payslip £', p.months[sel] && p.months[sel].actualNet, 'e.g. 2765.68')}
      ${whyDiff}
      <details class="paysets"><summary>Pay details</summary>
        <div class="two">${inp('s', 'salary', 'Salary £ a year', set.salary)}${inp('s', 'rate', 'Hourly rate £', set.rate)}</div>
        <div class="two">${inp('s', 'weekly', 'Contract hours a week', set.weekly)}${inp('s', 'taxCode', 'Tax code', set.taxCode, '', 'text')}</div>
        <label>Student loan <select data-pay="s" data-k="plan">${opts(['Plan 2', 'Plan 1', 'Plan 4', 'Plan 5', 'Postgraduate', 'None'], set.plan)}</select></label>
        <div class="two">${inp('s', 'eePct', 'Your pension %', set.eePct)}${inp('s', 'erPct', 'Marshway pension %', set.erPct)}</div>
        <p class="small muted">Tax is worked out month by month (your code is 1257L w1m1). Rates are for April 2026 to April 2027.</p>
        <button class="ghost wide" data-act="paylock">${ic('lock')}Lock now</button>
      </details>`;
  }
  function payInput(el) {
    const p = payStore(); const sel = payMonthSel || today().slice(0, 7);
    const k = el.dataset.k; const raw = el.value.trim();
    const num = ['otHours', 'extra', 'actualNet', 'salary', 'rate', 'weekly', 'eePct', 'erPct'].includes(k);
    const v = num ? (raw === '' ? undefined : Number(raw.replace(/[£,]/g, ''))) : raw;
    if (num && v !== undefined && Number.isNaN(v)) return;
    if (el.dataset.pay === 's') { if (v === undefined || v === '') delete p.set[k]; else p.set[k] = v; }
    else { p.months[sel] = p.months[sel] || {}; if (v === undefined || v === '') delete p.months[sel][k]; else p.months[sel][k] = v; }
    paySave(p);
    const y = $('#sheet .body').scrollTop; openSheet(paySheet()); $('#sheet .body').scrollTop = y;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { payOpenUntil = 0; if (payReq) { try { payReq.abort(); } catch (e) {} } if ($('#sheet .body') && $('#sheet .body').innerHTML.includes('worked out on this phone only')) closeSheet(); } });

  /* ---------- settings / setup ---------- */
  const VERSION = 22; // the same number as CACHE in sw.js
  function screenLine() { // what the phone says about its screen, for when something sits in the wrong place
    const css = getComputedStyle(document.documentElement); const px = (k) => { const d = document.createElement('i'); d.style.cssText = `position:fixed;height:${k}`; document.body.append(d); const h = Math.round(d.offsetHeight); d.remove(); return h; };
    return `screen ${window.innerHeight}/${screen.height}, edges ${px(css.getPropertyValue('--safe-t'))}/${px(css.getPropertyValue('--safe-b'))}, bar ${Math.round($('#nav').getBoundingClientRect().bottom)}`;
  }
  function settingsSheet() {
    const c = S.cfg() || {}; const v = V(); const bad = S.failedOps();
    return `<p class="eyebrow">Settings</p><h2>Site Manager</h2>
      <dl><dt>Database</dt><dd>${c.url ? 'Connected' : 'Not set up'}</dd><dt>Last sync</dt><dd>${esc(v.fetchedAt ? `${L.uk(v.fetchedAt.slice(0, 10))} ${v.fetchedAt.slice(11, 16)}` : 'Never')}</dd><dt>Waiting to send</dt><dd>${v.pending}</dd></dl>
      ${bad.length ? `<h3>Refused by the Database</h3>${bad.map((b) => `<p class="small red">${esc(b.op.table)} ${esc(b.op.id || (b.op.row && (b.op.row.rfi_id || b.op.row.ncr_id || b.op.row.diary_id)) || '')}: ${esc(b.error)}</p>`).join('')}<button class="ghost wide" data-act="clearbad">Clear these</button>` : ''}
      <button class="big in" data-act="sync">Sync now</button>
      <button class="ghost wide" data-act="movecopy">Copy my setup for a new icon</button>
      <p class="small muted">To get a new Home Screen icon, keep this app until the new one works. Copy here, open the new one, then tap Paste my setup. Photos waiting for a diary don't move, so save that diary first.</p>
      <button class="ghost wide danger" data-act="reset">Disconnect this phone</button>
      <p class="small muted center">Marshway · version ${VERSION}<br>${screenLine()}</p>`;
  }
  // Moving to a new Home Screen icon: iPhone gives every icon its own storage, so the things kept only on this phone
  // (the connection, pay settings, drafts) go across on the clipboard. The Database copy is fetched again.
  const MOVE = 'SITE-MANAGER-MOVE:'; const STAYS = /^sm\.(data|outbox|seq|failed|tpl\.)/;
  async function moveCopy() {
    if (V().pending || S.failedOps().length) { toast('Some changes haven\'t gone yet. Sync first, then try again.'); return; }
    const p = payStore();
    if ((p.cred || p.pinHash) && Date.now() >= payOpenUntil) { toast('Open Pay and unlock it first, then come straight back here.'); return; }
    const all = {}; Object.keys(localStorage).filter((k) => k.startsWith('sm.') && !STAYS.test(k)).forEach((k) => { all[k] = localStorage.getItem(k); });
    try { await navigator.clipboard.writeText(MOVE + JSON.stringify(all)); toast('Copied. Open the new icon and paste it there. It holds your key, so don\'t send it to anyone.'); } catch (e) { toast('Your phone didn\'t allow the copy. Try again.'); }
  }
  function moveIn(text) {
    let all = null; try { all = JSON.parse(String(text).trim().slice(MOVE.length)); } catch (e) { all = null; }
    if (!String(text).trim().startsWith(MOVE) || !all || typeof all['sm.cfg'] !== 'string') { toast('That isn\'t your setup. Copy it from Settings in the old app first.'); return; }
    Object.keys(all).filter((k) => k.startsWith('sm.') && !STAYS.test(k)).forEach((k) => localStorage.setItem(k, String(all[k])));
    try { navigator.clipboard.writeText('').catch(() => {}); } catch (e) { /* not allowed */ }
    render(); sync(false);
  }
  async function movePaste() {
    let text; try { text = await navigator.clipboard.readText(); } catch (e) { toast('Tap Paste when your iPhone asks, or paste it into the first box and tap Connect.'); return; }
    moveIn(text);
  }
  function setup_() {
    return `<section class="card setup"><p class="eyebrow">Marshway</p><h1>Site Manager</h1><p class="sub">Open the setup link Claude gave you on this phone, or paste the two details below.</p>
      <label>Database address <input id="suUrl" placeholder="https://script.google.com/macros/s/…/exec"></label>
      <label>Key <input id="suKey" autocomplete="off"></label>
      <button class="big in" data-act="setup">Connect</button>
      <button class="ghost wide" data-act="movepaste">Paste my setup from the old icon</button></section>`;
  }

  /* ---------- render ---------- */
  const SCREENS = { today: today_, log: log_, rfis: rfis_, ncrs: ncrs_, diary: diary_ };
  const TITLES = { today: 'Site Manager', log: 'Hours', rfis: 'RFIs', ncrs: 'NCRs', diary: 'Site diary' };
  const ORDER = ['today', 'rfis', 'ncrs', 'diary', 'log'];
  let late = false; // a redraw waiting for a button on the page to finish what it's doing
  function render(now) {
    if (now !== true && ((state.clk && state.tab === 'today') || (saving && $('#main').contains(saving.el)))) { late = true; return; }
    late = false;
    if (!S.cfg()) { $('#main').innerHTML = `<div class="band"></div>${setup_()}`; $('#nav').hidden = true; $('#bar').innerHTML = ''; $('#title').textContent = 'Site Manager'; $('#sub').textContent = ''; return; }
    $('#nav').hidden = false;
    renderBar();
    const first = !V().fetchedAt && !V().pending;
    $('#main').innerHTML = `${state.tab === 'today' && !first ? '' : '<div class="band"></div>'}${first ? '<p class="card muted center">Loading your Database</p>' : SCREENS[state.tab]()}`;
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === state.tab)); placeInd();
    const pick = $('#logPick'); if (pick) pick.onchange = () => pickDay(pick.value || today());
    updatePhotoCount();
  }
  function placeInd() {
    const i = $('#nav .ind'); const on = $('#nav button.on'); i.style.opacity = on ? 1 : 0;
    if (on) { i.style.width = `${on.offsetWidth}px`; i.style.left = `${on.offsetLeft}px`; }
  }
  // Moving between screens. The page is where your finger is, the next one sits right beside it, and letting go finishes the move with a spring.
  // You can catch it part way: `x` is always how far the current screen is from home.
  const pager = { x: 0, v: 0, raf: 0, side: null, peel: null, tail: null }; // side: the neighbour on show; peel: which way it lies (-1 left, 1 right); tail: the one before that, on two quick swipes
  const wide = () => document.documentElement.clientWidth;
  function paint() {
    const main = $('#main'); const { x, side, peel } = pager; main.style.transform = x ? `translate3d(${x}px,0,0)` : '';
    if (side) side.style.transform = `translate3d(${x + peel * wide()}px,0,0)`;
    if (pager.tail) pager.tail.style.transform = `translate3d(${x + 2 * peel * wide()}px,0,0)`;
  }
  function dropSide(keep) { if (pager.tail) pager.tail.remove(); pager.tail = keep ? pager.side : null; if (!keep && pager.side) pager.side.remove(); pager.side = null; pager.peel = null; }
  function setSide(nodes, at, peel) { // at: how far down that screen was scrolled
    dropSide(pager.x * peel < 0 && pager.peel === peel); const d = document.createElement('div'); d.className = 'scr old'; d.inert = true; d.style.top = `${$('header').offsetHeight}px`; d.append(...nodes);
    d.querySelectorAll('[data-act],[id]').forEach((x) => { x.removeAttribute('data-act'); x.removeAttribute('id'); }); pager.side = d; pager.peel = peel; $('#main').after(d); d.scrollTop = at;
  }
  function pageNodes(tab) { const d = document.createElement('div'); d.innerHTML = `${tab === 'today' ? '' : '<div class="band"></div>'}${SCREENS[tab]()}`; return [...d.childNodes]; }
  function settle() { // spring home from wherever it is, keeping the speed of the flick
    cancelAnimationFrame(pager.raf); if (calm() || !pager.x) { pager.x = 0; paint(); dropSide(); return; }
    const w = 0.021; const x0 = pager.x; const b = pager.v + w * x0; let t0 = 0;
    const step = (t) => {
      if (!t0) t0 = t - 8; const dt = t - t0; const k = Math.exp(-w * dt); const x = (x0 + b * dt) * k;
      if (Math.abs(x) < 0.6 || x * x0 < 0) { pager.x = 0; pager.v = 0; paint(); dropSide(); return; }
      pager.v = (b - w * (x0 + b * dt)) * k; pager.x = x; paint(); pager.raf = requestAnimationFrame(step);
    };
    pager.raf = requestAnimationFrame(step);
  }
  const seen = {}; // where you were on each screen
  function go(tab, v) { // also what the bottom bar uses
    const from = ORDER.indexOf(state.tab); const to = ORDER.indexOf(tab); const main = $('#main'); cancelAnimationFrame(pager.raf);
    if (from === to || calm() || !S.cfg()) { state.tab = tab; render(true); main.scrollTop = from === to ? 0 : seen[tab] || 0; pager.x = 0; paint(); dropSide(); return; }
    const dir = to > from ? 1 : -1; const x = pager.x; const top = main.scrollTop; const was = [...main.childNodes];
    setSide(was, top, -dir); seen[state.tab] = top; state.tab = tab; render(true); main.scrollTop = seen[tab] || 0;
    pager.x = x + dir * wide(); pager.v = v || 0; paint(); settle();
  }
  function openSheet(html) {
    if (saving) saving.shut = false;
    document.body.classList.remove('adding');  $('#sheet .body').innerHTML = html; $('#sheet').classList.add('open'); $('#sheet .body').scrollTop = 0; if ($('#photoGrid')) fillPhotoGrid(); }
  let thumbs = { sig: '', urls: [] };
  async function updatePhotoCount() {
    const el = $('#photoCount'); if (!el || !window.PH) return;
    let list; try { list = await PH.list(el.dataset.date); } catch (e) { return; }
    if (!list.length) { el.textContent = 'Snap them as you go. They go in when you do the diary.'; return; }
    const sig = list.map((p) => p.id).join(); if (thumbs.sig !== sig) { thumbs.urls.forEach((u) => URL.revokeObjectURL(u)); thumbs = { sig, urls: list.slice(-4).map(photoUrl) }; }
    el.innerHTML = `<button class="phline" data-act="phview" data-date="${esc(el.dataset.date)}"><span class="ths">${thumbs.urls.map((u) => `<img src="${u}" alt="">`).join('')}</span>${list.length} photo${list.length > 1 ? 's' : ''} waiting. Tap to check</button>`;
  }
  function addSheet() {
    let draft = null; try { draft = localStorage.getItem(dkey(today())); } catch (e) { draft = null; }
    const has0 = T('Diary').some((d) => L.d10(d.date) === today() && d.job_code === 'CH');
    const row = (act, icon, b, small, extra) => `<button class="item" data-act="${act}"${extra || ''}><span class="ico">${ic(icon)}</span><span class="main"><b>${b}</b><small>${small}</small></span>${ic('chev', 'dim')}</button>`;
    return `<h2>Add something</h2><div class="addlist">${row('newrfi', 'rfi', 'New RFI', 'Say it and the form fills itself in')}${row('newncr', 'ncr', 'New NCR', 'One you\'ve been sent, or one you\'re raising')}${row('dstart', 'diary', draft ? 'Carry on with today\'s diary' : has0 ? 'Change today\'s diary' : 'Today\'s diary', 'It asks you each section in turn', ` data-date="${today()}"`)}</div>`;
  }
  function closeSheet(now) {
    if (saving && now !== true) saving.shut = true; // the button says Saved first, then the sheet goes
    else {
      $('#sheet').classList.remove('open', 'spot'); document.body.classList.remove('adding');
      document.querySelectorAll('.dim,.me').forEach((x) => x.classList.remove('dim', 'me'));
    }
    if (brec) brec.stop(); if (rec) rec.stop(); if (drec) drec.stop(); if (rrec) rrec.stop(); }
  const form = () => { const o = {}; document.querySelectorAll('#sheet [name]').forEach((el) => { o[el.name] = el.value.trim(); }); return o; };
  const changed = (row, f) => { const c = {}; Object.keys(f).forEach((k) => { const cur = L.isIso(String(row[k])) ? L.d10(row[k]) : String(row[k] === undefined || row[k] === null ? '' : row[k]); if (cur !== f[k]) c[k] = f[k]; }); return c; };

  /* ---------- actions ---------- */
  const A = {
    tab: (d) => { if (d.tab === 'log' && state.tab !== 'log') state.logDay = null; if (d.seg) { state.rfiSeg = d.seg; seen.rfis = 0; } closeSheet(true); go(d.tab); },
    add: () => { openSheet(addSheet()); document.body.classList.add('adding'); },
    sync: () => sync(false),
    settings: () => openSheet(settingsSheet()),
    clearbad: () => { S.clearFailed(); openSheet(settingsSheet()); },
    reset: () => { if (confirm('Disconnect this phone? Unsent changes stay on the phone.')) { S.clearCfg(); closeSheet(); render(); } },
    movecopy: () => moveCopy(),
    movepaste: () => movePaste(),
    setup: () => { const u = $('#suUrl').value; if (u.trim().startsWith(MOVE)) { moveIn(u); return; } const k = $('#suKey').value; if (!/^https:\/\//.test(u) || !k) { toast('Both details are needed.'); return; } S.setCfg(u, k); render(); sync(false); },
    pickjob: (d) => { state.pickJob = d.job; render(); },
    clockin: () => clock('Arrived site'),
    clockout: () => clock('Left site'),
    finish: () => { if (confirm(`Finish work for today at ${nowHM()}? Anything logged after now won't count.`)) finish(); },
    setfinish: (d) => openSheet(finSheet(d.date)),
    savefinish: (d) => { const v = $('#sheet [name=fintime]').value; if (!v) return; closeSheet(); finish(d.date, v); },
    unfinish: (d) => { if (!d.id) { toast('Still sending the finish time. Try again in a moment.'); return; } S.update('TimeLog', d.id, { removed: 'Yes' }, 'Finish undone'); closeSheet(); toast('Finish time removed. Your hours carry on.'); save(); },
    logday: (d) => pickDay(d.date),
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
    delev: (d) => { S.update('TimeLog', d.id, { removed: 'Yes' }, 'Removed in the app'); closeSheet(); save(); },
    gap: (d) => {
      const g = JSON.parse(d.g); if ((d.type === 'Personal') === g.personal) return;
      if (g.gap_id) S.update('Gaps', g.gap_id, { type: d.type }, 'Marked in the app');
      else S.append('Gaps', { job_code: g.job_code, date: g.date, left_at: g.from, back_at: g.to, minutes: g.mins, type: d.type }, 'Marked in the app');
      save();
    },
    rfiseg: (d) => { state.rfiSeg = d.seg; render(); },
    rfi: (d) => openSheet(rfiSheet(d.id)),
    newrfi: () => startRfi(),
    rstartid: (d) => startRfi(d.id),
    rnext: () => rGo(rstep + 1),
    rprev: () => rGo(rstep - 1),
    rgo: (d) => rGo(Number(d.i)),
    rset: (d) => {
      R[d.f] = R[d.f] === d.v && d.f !== 'priority' ? '' : d.v;
      if (d.f === 'priority' && !R.dueTouched) R.due = L.addWorkdays(R.raised, d.v === 'Urgent' ? 2 : 5);
      saveR(); openSheet(rWizard());
    },
    rnone: (d) => { R[d.f] = d.v; saveR(); if (rDone(RSTEPS[rstep].k)) rGo(rstep + 1); else openSheet(rWizard()); },
    rlisten: (d) => rListen(d.f),
    rtalkall: () => { saveR(); openSheet(rTalkAll()); },
    rparse: () => rParse(),
    rbystep: () => { const b = $('#rv_dump'); if (b) R.dump = b.value; rGo(0); },
    rsave: () => saveRfi(),
    rshare: (d) => rShareDoc(d.id),
    delrfi: (d) => {
      const r = T('RFIs').find((x) => x.rfi_id === d.id); if (!r) return;
      const draft = r.status === 'Draft';
      const gone = `${d.id}-DELETED-${Date.now().toString(36)}`;
      const unsent = S.dropCalls(d.id); // Word copy not uploaded yet? Then it never goes
      T('Files').filter((f) => String(f.record_id) === d.id).forEach((f) => S.update('Files', f.file_id, { record_id: gone, removed: 'Yes' }, `${d.id} draft deleted`));
      S.update('RFIs', d.id, { rfi_id: gone, removed: 'Yes', status: 'Deleted' }, 'Draft deleted in the app');
      closeSheet(); toast(`${d.id} deleted.${draft ? '' : ' Updated tracker on its way.'}${unsent ? '' : ' Its Word copy is still in your Drive RFI folder and email if you want to bin it.'}`); save();
      if (!draft) trackerSoon(`${d.id} deleted (made by mistake)`);
    },
    rsent: (d) => { S.update('RFIs', d.id, { status: 'Open' }, 'Sent to Ashington Hill'); closeSheet(); toast(`${d.id} marked as sent`); save(); trackerSoon(`${d.id} sent`); },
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
      if (r.status === 'Draft' && (!c.status || c.status === 'Draft')) { if (Object.keys(c).length) { rfiCols(); S.update('RFIs', d.id, c, 'Draft changed in the app'); } closeSheet(); save(); return; } // drafts aren't on the tracker
      if (Object.keys(c).length) { rfiCols(); S.update('RFIs', d.id, c, 'Updated in the app'); trackerSoon(`${d.id} updated`); }
      closeSheet(); save();
    },
    ncrseg: (d) => { state.ncrSeg = d.seg; render(); },
    ncr: (d) => openSheet(ncrSheet(d.id)),
    newncr: () => { ncrMode = 'received'; openSheet(ncrSheet(null)); },
    savencr: async (d) => {
      const f = form(); const files = ncrFiles.slice();
      if (f.status === 'Closed' && !f.closed_date) f.closed_date = today();
      let id = d.id;
      if (id) { const n = T('NCRs').find((x) => x.ncr_id === id); const c = changed(n, f); if (Object.keys(c).length) saveNcr(id, c, 'Updated in the app'); }
      else {
        if (!f.description && !f.location && !files.length) { toast('Attach the NCR or say what\'s wrong first.'); return; }
        const job = f.job_code || 'CH'; const t = today(); id = S.nextNumber('NCRs', job);
        const rec = ncrMode === 'received';
        S.append('NCRs', { status: 'Open', ...f, ncr_id: id, job_code: job, raised_date: f.raised_date || t, found_date: f.raised_date || t, raised_by: f.raised_by || 'Jack Pinder',
          location: f.location || (files[0] ? files[0].name.replace(/\.[^.]*$/, '') : '') }, rec ? 'NCR received, added in the app' : 'New NCR from the app');
      }
      ncrFiles = []; closeSheet();
      if (files.length) { await queueNcrFiles(id, d.id ? 'NCR file' : 'NCR', files); toast(`${id} saved. ${files.length} file${files.length > 1 ? 's go' : ' goes'} to Drive when you have signal.`); }
      save();
    },
    ncrmode: (d) => { const keep = form(); ncrMode = d.m; openSheet(ncrSheet(null, true)); Object.entries(keep).forEach(([k, v]) => { const el = $(`#sheet [name="${k}"]`); if (el && v && !['raised_by', 'issued_to', 'raised_date'].includes(k)) el.value = v; }); },
    ncrdone: (d) => { saveNcr(d.id, { repaired_date: today(), waiting_on: 'Us', next_step: '', next_date: '' }, 'Work marked as done'); openSheet(ncrSheet(d.id)); save(); },
    ncrstep: (d) => { const n = T('NCRs').find((x) => x.ncr_id === d.id); ncrSaid(d.id, 'Us', today(), `Done: ${n.next_step}`, { next_step: '', next_date: '' }); openSheet(ncrSheet(d.id)); save(); },
    ncrtold: (d) => { ncrSaid(d.id, 'Us', today(), 'Told them it\'s ready to inspect.', { waiting_on: L.ncrIsOurs(T('NCRs').find((x) => x.ncr_id === d.id)) ? 'Us' : 'Ashington Hill', next_step: '', next_date: '' }); openSheet(ncrSheet(d.id)); save(); },
    ncrback: (d) => { saveNcr(d.id, { waiting_on: 'Us', repaired_date: '', next_step: '', next_date: '' }, 'Back to our turn'); openSheet(ncrSheet(d.id)); save(); },
    ncrsaid: (d) => { const t = $('#nsText').value.trim(); if (!t) { toast('Write what was said first.'); return; } ncrSaid(d.id, $('#nsWho').value, $('#nsDate').value, t); openSheet(ncrSheet(d.id)); save(); },
    ncrfilerem: (d) => { ncrFiles.splice(Number(d.i), 1); addNcrFiles([]); },
    tracker: () => sendTracker(true),
    rtab: (d) => { document.querySelectorAll('#sheet .tabs button').forEach((b) => { const on = b.dataset.k === d.k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); document.querySelectorAll('#sheet [data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== d.k; }); },
    msg: (d, el) => { const o = el.classList.toggle('open'); el.setAttribute('aria-expanded', o); el.querySelector('.more').textContent = o ? 'Show less' : 'Read it all'; },
    respuse: (d) => { keepResp(); resp[Number(d.i)].use = !resp[Number(d.i)].use; openSheet(respSheet()); },
    respsave: () => saveResponses(),
    fstart: (d) => startFollowUp(d.id),
    fset: (d) => { U[d.f] = d.v; openSheet(followUpSheet()); },
    flisten: (d) => listenBox(`#fv_${d.f}`, `[data-act=flisten][data-f="${d.f}"]`, (v) => { U[d.f] = v; }),
    fsave: () => saveFollowUp(),
    fshare: (d) => shareFollowUp(d.id),
    fsent: (d) => followUpSent(d.id),
    diary: (d) => openSheet(diarySheet(d.id)),
    dstart: (d) => {
      let date = d.date;
      if (!date) { const v = prompt('Which day? (dd/mm/yyyy)', L.uk(today())); const m = v && v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (!m) return; date = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
      startDiary(date);
    },
    dskip: () => { try { localStorage.setItem(skipKey, today()); } catch (e) { /* full */ } render(); toast('No diary today. You can still add one from the plus.'); },
    dnext: () => goStep(dstep + 1),
    dprev: () => goStep(dstep - 1),
    dgo: (d) => goStep(Number(d.i)),
    dset: (d) => { D[d.f] = D[d.f] === d.v ? '' : d.v; saveDraft(); openSheet(wizard()); },
    dnone: (d) => { D[d.f] = d.v; goStep(dstep + 1); },
    phview: (d) => { const p = $('#peek'); if (p) p.remove(); return openView(d.date, d.id); },
    phclose: () => closeView(),
    phdel: async () => { const { date, list, i } = vw; await PH.remove(list[i].id); await openView(date, (list[i + 1] || list[i - 1] || {}).id); },
    phrem: async (d) => { await PH.remove(d.id); fillPhotoGrid(); },
    dmark: (d) => { D.done[d.k] = 1; if (d.k === 'visitors') D.visitors = D.visitors.filter(Boolean); goStep(dstep + 1); },
    dsafe: () => { D.safety_ok = !D.safety_ok; saveDraft(); openSheet(wizard()); },
    dtoggle: (d) => { const p = D[d.list][Number(d.i)]; p.on = !p.on; saveDraft(); openSheet(wizard()); },
    drem: (d) => { D[d.list].splice(Number(d.i), 1); saveDraft(); openSheet(wizard()); },
    dadd: (d) => {
      const cols = d.cols.split(','); const item = {}; cols.forEach((c) => { const el = $(`#na_${c}`); item[c] = el ? el.value.trim() : ''; });
      if (!item[cols[0]]) { toast('Give it a name first.'); return; }
      if (d.list !== 'visitors') item.on = true;
      D[d.list].push(item); D.done[d.list] = 1; saveDraft(); openSheet(wizard()); const first = $(`#na_${cols[0]}`); if (first) first.focus();
    },
    dlisten: (d) => listenInto(d.f),
    dsave: () => saveDiary(),
    dshare: (d) => shareDoc(d.id),
    close: () => closeSheet(true),
    pay: (d) => openPay(d),
    payfaceid: () => payFaceIdSetup(),
    paypinset: async () => { const v = ($('#sheet [name=paypin]') || {}).value || ''; if (!/^\d{4,}$/.test(v)) { toast('Use at least 4 digits.'); return; } const p = payStore(); p.pinHash = await sha(v); paySave(p); payOpenUntil = Date.now() + 5 * 60 * 1000; openSheet(paySheet()); },
    paypin: async () => { const v = ($('#sheet [name=paypin]') || {}).value || ''; const p = payStore(); if (p.pinHash && p.pinHash === await sha(v)) { payOpenUntil = Date.now() + 5 * 60 * 1000; openSheet(paySheet()); } else openSheet(payLocked('Wrong passcode.')); },
    paymonth: (d) => { payMonthSel = d.m; openSheet(paySheet()); },
    paylock: () => { payOpenUntil = 0; closeSheet(); },
    leave: (d) => { const p = payStore(); if (d.v) p.leave[d.date] = d.v; else delete p.leave[d.date]; paySave(p); render(); },
  };

  /* ---------- how the buttons feel ---------- */
  // Saving and sending: the button spins for as long as the job takes, and only says it's done once it is.
  const DONE = { rsave: 'Saved', dsave: 'Saved', fsave: 'Saved', respsave: 'Saved', savencr: 'Saved', saveev: 'Saved', savefinish: 'Saved', saverfi: 'Saved', saverfinew: 'Saved', rsent: 'Marked as sent', fsent: 'Marked as sent', tracker: 'Tracker made', rshare: '', dshare: '', fshare: '' };
  async function work(el, fn) {
    const label = el.innerHTML; const t0 = Date.now(); const word = DONE[el.dataset.act]; const me = { el, shut: false }; saving = me;
    $('#sheet').classList.add('saving'); el.classList.add('busy'); el.setAttribute('aria-busy', 'true');
    const text = el.textContent.trim(); el.innerHTML = `${ic('sync', 'spin')}${esc(text)}`;
    let ok = false;
    try {
      const job = fn(el.dataset); const res = job && job.then ? await job : job;
      ok = !!word && (me.shut || res === true);
      if (ok) {
        await wait(Math.max(0, 420 - (Date.now() - t0)));
        el.classList.remove('busy'); el.innerHTML = `${ic('tick', 'pop')}${word}`;
        await wait(550);
      }
    } finally {
      saving = null; $('#sheet').classList.remove('saving'); el.classList.remove('busy'); el.removeAttribute('aria-busy');
      if (me.shut) closeSheet(true); else el.innerHTML = label;
      if (late) render();
    }
  }
  function press(el) {
    const fn = A[el.dataset.act]; if (!fn || saving) return;
    if (el.dataset.act in DONE && el.matches('.big,.ghost')) { work(el, fn); return; }
    const row = el.matches('.item,.row,.tl.tap') && !el.closest('#sheet') && el.dataset.act !== 'tab';
    if (row) { $('#sheet').classList.add('spot'); el.classList.add('me'); el.parentElement.classList.add('dim'); }
    else if (el.matches('.big,.ghost,.chipbtn,.cta,.micbtn,.iconbtn')) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
    fn(el.dataset, el);
  }
  // Deleting: keep your thumb down until the button fills
  let hold = null; let held = false; let downOn = null;
  const holdOff = () => { if (hold) { clearTimeout(hold.t); hold.fill.remove(); hold = null; } };
  document.addEventListener('pointerdown', (e) => {
    held = false; downOn = e.target;
    const b = e.target.closest('[data-hold]'); if (!b || e.button || saving) return;
    holdOff(); const fill = document.createElement('span'); fill.className = 'hold'; b.append(fill);
    hold = { fill, t: setTimeout(() => { holdOff(); held = true; press(b); }, 820) };
  });
  ['pointerup', 'pointercancel', 'scroll'].forEach((x) => document.addEventListener(x, holdOff, true));
  document.addEventListener('pointermove', (e) => { if (hold && !(document.elementFromPoint(e.clientX, e.clientY) || document.body).closest('[data-hold]')) holdOff(); });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hold],.clk')) e.preventDefault(); });
  document.addEventListener('touchstart', () => {}, { passive: true }); // without this the iPhone doesn't show buttons being pressed

  // Swipe sideways between the screens on the bottom bar, or between days on Hours
  let sw = null; let swiped = false; 
  $('#main').addEventListener('touchstart', (e) => {
    const t = e.touches[0]; const edge = HOME ? 0 : 28; if (sw) { sw.end(); return; } // a second finger ends it
    if (e.touches.length > 1 || saving || t.clientX < edge || t.clientX > innerWidth - edge || e.target.closest('input,select,textarea,[data-hold]')) return; // in the browser the edges belong to the iPhone
    const caught = pager.x !== 0; cancelAnimationFrame(pager.raf);
    const el = e.target; const g = { x: t.clientX, y: t.clientY, from: pager.x, on: caught, pts: [[e.timeStamp, t.clientX]], dx: 0 }; sw = g;
    if (caught) swiped = true;
    const days = state.tab === 'log' && !caught; const lim = (to) => to >= 0 && to <= 3;
    const move = (ev) => {
      const p = ev.touches[0]; const x = p.clientX - g.x; const y = p.clientY - g.y;
      if (!g.on) { if (Math.abs(x) < 6 && Math.abs(y) < 6) return; if (Math.abs(x) < Math.abs(y) * 1.1) { g.end(); return; } g.on = true; swiped = true; g.x += Math.sign(x) * 5; holdOff(); }
      if (ev.cancelable) ev.preventDefault();
      g.pts.push([ev.timeStamp, p.clientX]); if (g.pts.length > 6) g.pts.shift(); g.dx = p.clientX - g.x;
      if (days) { const c = $('.dayview'); if (c) { c.style.transition = 'none'; c.style.transform = `translate3d(${g.dx * 0.6}px,0,0)`; } return; }
      let to = g.from + g.dx; const peel = to < 0 ? 1 : -1; const i = ORDER.indexOf(state.tab) + peel;
      if (!lim(i) || state.tab === 'log') to *= 0.22; // nothing that way: it gives a little, then comes back
      else if (to && pager.peel !== peel) setSide(pageNodes(ORDER[i]), seen[ORDER[i]] || 0, peel);
      pager.x = Math.max(-wide(), Math.min(wide(), to)); paint();
    };
    const up = (ev) => {
      const last = g.pts[g.pts.length - 1]; const first = g.pts.find((q) => last[0] - q[0] < 90) || g.pts[0];
      const v = ev && ev.type === 'touchend' && last[0] > first[0] && ev.timeStamp - last[0] < 80 ? (last[1] - first[1]) / (last[0] - first[0]) : 0; const ok = ev && ev.type === 'touchend';
      g.end(true); if (!g.on) return;
      // a second quick swipe carries on to the next screen, whatever the first one had left to do
      const x = days ? g.dx : pager.x; const far = Math.abs(x) > wide() * (days ? 0.25 : 0.38) && v * x > -0.15 * Math.abs(x); const flick = Math.abs(v) > 0.28 && Math.abs(g.dx) > 10 && (caught || v * x > 0); const by = (caught && flick ? v : x) < 0 ? 1 : -1; const i = ORDER.indexOf(state.tab) + by;
      if (days) { const c = $('.dayview'); if (ok && (far || flick)) pickDay(shift(state.logDay || today(), by)); else if (c) { c.style.transition = 'transform .22s var(--ease)'; c.style.transform = ''; } return; }
      pager.v = Math.max(-4, Math.min(4, v)); if (ok && lim(i) && state.tab !== 'log' && (far || flick)) go(ORDER[i], pager.v); else settle();
    };
    g.end = (quiet) => { el.removeEventListener('touchmove', move); el.removeEventListener('touchend', up); el.removeEventListener('touchcancel', up); if (sw === g) sw = null; setTimeout(() => { if (!sw) swiped = false; }, 60); if (!quiet && (g.on || pager.x)) settle(); };
    // on the thing you touched, not the page: it may be redrawn under your finger and would go quiet
    el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
  }, { passive: true });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    if (swiped || held) { held = false; e.preventDefault(); return; } // the end of a swipe or a hold isn't a tap
    if (!A[el.dataset.act]) return;
    e.preventDefault();
    if ('hold' in el.dataset && e.detail) { toast('Keep your thumb down to delete'); return; } // the keyboard and VoiceOver go straight through
    press(el);
  });
  window.addEventListener('resize', () => { if (!$('#nav').hidden) placeInd(); });
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet' && downOn === e.target && !saving) closeSheet(true); });
  document.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('input[type=file][data-photo-date]')) addPhotos(e.target); });
  $('#sheet').addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.ncrfile) { addNcrFiles(e.target.files); e.target.value = ''; } });
  document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.ncrgot) ncrGot(e.target); });
  document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.respfile) { const files = Array.from(e.target.files); const id = e.target.dataset.id; e.target.value = ''; readResponses(files, id); } });
  // drag an NCR from your email or desktop onto the NCR screen, or onto an open NCR
  const dropOk = () => state.tab === 'ncrs' || !!$('#respDrop') || !!$('#sheet.open #ncrDrop');
  document.addEventListener('dragover', (e) => { if (dropOk() && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) { e.preventDefault(); document.body.classList.add('dragging'); } });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
  document.addEventListener('drop', (e) => {
    document.body.classList.remove('dragging');
    if (!dropOk() || !e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault(); const files = Array.from(e.dataTransfer.files);
    if (!$('#sheet.open #ncrDrop') && $('#respDrop')) { const one = $('#sheet.open #respDrop [data-id]'); readResponses(files, one ? one.dataset.id : ''); return; }
    if (!$('#sheet.open #ncrDrop')) { ncrMode = 'received'; openSheet(ncrSheet(null)); }
    addNcrFiles(files); toast(`${files.length} file${files.length > 1 ? 's' : ''} attached. Fill in what you can and save.`);
  });
  $('#sheet').addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.pc) PH.update(e.target.dataset.pc, { caption: e.target.value.trim() }); });
  $('#sheet').addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.pay) payInput(e.target); });
  $('#sheet').addEventListener('input', (e) => {
    const ds = e.target.dataset || {};
    if (ds.f && D) { D[ds.f] = e.target.value; saveDraft(); }
    if (ds.uf && U) U[ds.uf] = e.target.value;
    if (ds.rf && R) { R[ds.rf] = e.target.value; if (ds.rf === 'due') R.dueTouched = true; saveR(); }
  });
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
  setInterval(() => sync(true), 4 * 60 * 1000); // inside the 5 minutes, so the dot stays green while the app is open and has signal
  setInterval(syncDot, 5000);
  setInterval(() => { if (!state.syncing && state.tab === 'today' && !$('#sheet').classList.contains('open')) render(); }, 60 * 1000);
  setInterval(() => { const n = $('#main [data-now]'); if (n && n.textContent !== nowHM()) n.textContent = nowHM(); }, 2000);
  window.__app = { A, state, render };
})();
