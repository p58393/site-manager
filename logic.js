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

  // "Finished day" rows: the time you stopped work each day (the last one entered wins).
  function finishes(timelog) {
    const out = {};
    (timelog || []).forEach((r) => { if (r.removed !== 'Yes' && r.event === 'Finished day' && isIso(String(r.date)) && /^\d{2}:\d{2}/.test(String(r.time))) out[d10(r.date)] = { time: t5(r.time), event_id: r.event_id }; });
    return out;
  }

  // Arrive / leave events from the TimeLog, oldest first, removed ones left out.
  // Once you've finished for the day, anything later that day is ignored, and if you
  // were still logged in somewhere when you finished, you're taken as leaving then.
  // With all = true the ignored ones come back too, marked ignored, for showing on screen.
  function events(timelog, all) {
    const fin = finishes(timelog);
    const ev = (timelog || [])
      .filter((r) => r.removed !== 'Yes' && (r.event === 'Arrived site' || r.event === 'Left site') && isIso(String(r.date)) && /^\d{2}:\d{2}/.test(String(r.time)))
      .map((r) => ({ ...r, date: d10(r.date), time: t5(r.time), at: `${d10(r.date)}T${t5(r.time)}` }))
      .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    const kept = []; const ignored = [];
    ev.forEach((e) => { const f = fin[e.date]; if (f && e.time > f.time) ignored.push({ ...e, ignored: true }); else kept.push(e); });
    Object.keys(fin).forEach((date) => {
      const day = kept.filter((e) => e.date === date); const last = day[day.length - 1];
      if (last && last.event === 'Arrived site') kept.push({ event: 'Left site', job_code: last.job_code, date, time: fin[date].time, at: `${date}T${fin[date].time}`, source: 'Finished', finished: true });
    });
    const out = all ? kept.concat(ignored) : kept;
    return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : (a.ignored ? 1 : 0) - (b.ignored ? 1 : 0)));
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
    const fin = finishes(timelog);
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
      rows.push({ date, first_in: start.slice(11, 16), last_out: left, jobs, unpaid_mins: Math.round(unpaid * 60), hours: Math.round(Math.max(0, span - unpaid) * 10) / 10, onsite, missing: noFinalOut, finished: fin[date] ? fin[date].time : null });
    });
    return rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  // Whether you're on site right now, and on which job.
  function onSite(timelog, now) {
    const today = isoDate(now || new Date());
    const open = {};
    events(timelog).forEach((e) => {
      const job = e.job_code || '?';
      if (e.event === 'Arrived site') { if (!open[job] || open[job].date !== e.date) open[job] = e; } // a day left open doesn't carry into the next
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
  const rfiIsOut = (r) => !rfiIsDraft(r) && !r.responded_date && !['Closed', 'Withdrawn', 'Responded', 'Further info to follow'].includes(r.status);
  const rfiMoreInfo = (r) => r.status === 'Further info to follow'; // they've replied, but it isn't finished
  const parseJson = (v, d) => { try { return JSON.parse(v) || d; } catch (e) { return d; } };
  const nextRev = (rev) => (/^[A-Y]$/.test(rev || '') ? String.fromCharCode(rev.charCodeAt(0) + 1) : 'A');
  // The paper trail behind an RFI: raised, answered, Rev A sent, Rev A answered ...
  function rfiHistory(r) {
    const h = parseJson(r.history, null); if (Array.isArray(h) && h.length) return h;
    const out = [{ rev: '', date: d10(r.raised_date), action: 'RFI raised', by: `${r.raised_by ? `${r.raised_by}, ` : ''}Marshway Contracts` }];
    if (r.response_text || r.response_summary || r.responded_date) out.push({ rev: '', date: d10(r.responded_date), action: 'Contract Administrator response', by: r.responded_by || 'Ashington Hill' });
    return out;
  }
  // Whose turn it is on an RFI that's still going: 'draft' (not sent), 'reply' (our reply is written, not sent), 'us', 'them', or '' once it's finished.
  function rfiTurn(r) {
    if (rfiIsDraft(r)) return 'draft';
    const q = parseJson(r.followup, null);
    if (q && !q.sent && r.status !== 'Withdrawn') return 'reply';
    return rfiIsOut(r) ? 'them' : rfiMoreInfo(r) ? 'us' : '';
  }
  // First sentences of a long answer, for the tracker's summary column. Never cut mid-sentence unless the first one is very long.
  function summarise(text, max) {
    const lim = max || 500; const t = String(text || '').replace(/\s+/g, ' ').trim(); if (t.length <= lim) return t;
    let out = ''; t.split(/(?<=[.?!])\s+(?=[A-Z])/).every((x) => { if (out && out.length + x.length + 1 > lim) return false; out = out ? `${out} ${x}` : x; return true; });
    return out.length <= lim ? out : `${out.slice(0, lim - 3).replace(/\s+\S*$/, '')}...`;
  }
  // What one read response (or our own follow-up sheet) changes on the RFI.
  function responseChanges(r, p, status, dateIfNone) {
    const ans = (h) => /response/i.test(h.action); const said = parseJson(r.followup, null);
    const known = rfiHistory(r).map((h) => (h.text ? h : { ...h, text: ans(h) ? ((h.rev || '') === (r.rev || '') ? r.response_text || r.response_summary || '' : '') : said && said.sent && said.rev === h.rev ? said.query : '' })); // keep what was said each round
    const trail = (p.history || []).length ? p.history.map((h) => { const k = known.find((x) => (x.rev || '') === (h.rev || '') && ans(x) === ans(h)); return { ...h, text: h.text || (k && k.text) || '' }; }) : known.slice();
    const tidy = (h) => { const { text, ...o } = h; return text ? h : o; };
    const add = (rev, date, action, by) => { if (!trail.some((h) => (h.rev || '') === rev && h.action.toLowerCase().includes('response') === action.toLowerCase().includes('response'))) trail.push({ rev, date, action, by }); };
    if (p.response) {
      const date = p.date || dateIfNone || '';
      add(p.rev || '', date, p.rev ? 'Contract Administrator response to follow-up' : 'Contract Administrator response', p.responded_by || 'Ashington Hill');
      trail.filter((h) => ans(h) && (h.rev || '') === (p.rev || '')).slice(-1).forEach((h) => { h.text = p.response; });
      return { rev: p.rev || '', status, responded_date: date, response_text: p.response, response_summary: summarise(p.response), responded_by: p.responded_by || '',
        input_from: p.input_from || '', instruction: p.instruction || '', instruction_ref: p.instruction_ref || '', followup: '', history: JSON.stringify(trail.map(tidy)) };
    }
    const q = p.query; add(p.rev, q.raised, 'Contractor follow-up query', 'Jack Pinder, Marshway Contracts');
    trail.filter((h) => !ans(h) && (h.rev || '') === (p.rev || '')).slice(-1).forEach((h) => { h.text = q.query || ''; });
    const c = { rev: p.rev, status: 'Open', responded_date: '', followup: JSON.stringify({ ...q, rev: p.rev, sent: true }), history: JSON.stringify(trail.map(tidy)) };
    if (q.due) c.due_date = q.due; if (q.cost_effect) c.cost_effect = q.cost_effect; if (q.programme_effect) c.programme_effect = q.programme_effect;
    return c;
  }
  function rfiOverdue(r, now) { return rfiIsOut(r) && isIso(String(r.due_date)) && d10(r.due_date) < isoDate(now || new Date()); }
  // NCRs: ones we raised on someone else are theirs to put right, ones raised on us are ours until they're with somebody
  function ncrIsOurs(n) { return !!n.issued_to && !/marshway/i.test(n.issued_to); }
  function ncrTurn(n) { if (n.status === 'Closed') return 'done'; if (n.waiting_on) return n.waiting_on === 'Us' ? 'us' : 'them'; return ncrIsOurs(n) ? 'them' : 'us'; }
  function ncrHistory(n) {
    const h = parseJson(n.history, null); if (Array.isArray(h) && h.length) return h;
    return [{ who: ncrIsOurs(n) ? 'Us' : 'Them', what: 'NCR', date: d10(n.raised_date || n.found_date || ''), text: [n.description, n.corrective_action ? `To do: ${n.corrective_action}` : ''].filter(Boolean).join('\n\n') }];
  }
  function ncrOverdue(n, now) { return n.status !== 'Closed' && !n.repaired_date && isIso(String(n.target_date)) && d10(n.target_date) < isoDate(now || new Date()); }

  // Lists tab comes back as rows; turn it into {listName: [values]}.
  function lists(rows) {
    const out = {};
    (rows || []).forEach((r) => Object.keys(r).forEach((k) => { if (r[k] !== '' && r[k] !== null && r[k] !== undefined) (out[k] = out[k] || []).push(String(r[k])); }));
    return out;
  }

  /* ---------- One spoken RFI -> the form's sections ----------
     Splits the talk at signpost phrases ("the question is", "because", "I'd suggest",
     "drawing ..."), carries unmarked sentences on into the section before, and picks up
     priority, category, cost and programme from what was said. */
  const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, a: 1, an: 1, half: 0.5 };
  const toNum = (s) => { const t = String(s).toLowerCase().replace(/,/g, ''); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : (NUMW[t] !== undefined ? NUMW[t] : null); };
  const NUMRX = '(\\d[\\d,]*(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|a|an|half)';
  // [field, pattern, keep the words in the text?]
  const CUES = [
    ['subject', "(?:the )?(?:subject|title)(?: of (?:it|this|the rfi))?(?: is|'s)?|(?:this|it|the rfi)(?: is|'s) (?:about|regarding|for)|rfi (?:about|regarding|for)|regarding", false],
    ['question', "(?:the |my |our )?question(?: is|'s)?|information (?:requested|required|needed)(?: is)?|what (?:we|i) need (?:to know|answering|from them)(?: is)?|(?:we|i) need to know", false],
    ['question', '(?:can|could|would) (?:you|they|the (?:architect|engineer|designer|ca|client))(?: please)? (?:confirm|advise|clarify|provide|tell us|let us know)|please (?:confirm|advise|clarify|provide)', true],
    ['reason', "(?:the )?reason(?: (?:for (?:it|this|asking)|we need it|why))?(?: is|'s)?|(?:and )?(?:the )?effect on the works(?: is)?|because|the reason being|we need (?:it|this|an answer) (?:because|so|by)|this is holding|it(?:'s| is) holding", false],
    ['reason', "we need (?:it|this|an answer|them to (?:come back|answer)) (?:before|by|ahead of)", true],
    ['proposed', "(?:the |my |our )?(?:proposed|suggested) (?:solution|answer|fix)(?: is|'s| would be)?|my suggestion(?: is| would be)?|what (?:i|we)(?:'d| would) like to do(?: is)?", false],
    ['proposed', "(?:i|we)(?:'d| would)? (?:propose|suggest|recommend)|if (?:they|you) (?:agree|are happy)(?:,)? (?:we|we'll|we will)|(?:we|i) could (?:instead|just)", true],
    ['reference', "(?:the )?(?:reference|ref)(?:s| is|'s| are)?|(?:see|refer to|as per)(?= (?:drawing|dwg|detail|spec|section|clause))", false],
    ['attachments', "(?:i|we)(?:'ll| will)? (?:attach|send)(?: (?:over|through|you))?|attached (?:is|are)|attachments?(?: is| are)?|(?:i've|i have|we've) (?:got|taken) (?:some |a few )?photos?", false],
    ['skip', '(?:cost|price)(?: effect)?(?: is| would be| could be)?|(?:programme|time) (?:effect|impact)|(?:it|this) (?:could|might|will|would) (?:cost|delay|hold)|no (?:extra |additional )?(?:cost|delay|programme|time)|(?:it |this |that )?(?:could|might|will|would|may) (?:cost|delay|hold|set us back|add|lose|take)|(?:it\'s|it is|this is|make it|mark it) (?:urgent|standard)|urgent(?:ly)?|priority(?: is)?', true],
  ];
  const CUE_RX = new RegExp(`(?:^|[\\s,.;:!?])(${CUES.map((c) => `(?:${c[1]})`).join('|')})(?=$|[\\s,.;:!?])`, 'gi');
  const whichCue = (cue, rest) => CUES.find((c) => { const x = new RegExp(`^(?:${c[1]})(?=$|[\\s,.;:!?])`, 'i').exec(rest); return x && x[0].length === cue.length; });
  const tidy = (s) => {
    let t = String(s || '').replace(/\b(?:um+|erm+|er|uh+|so yeah|you know)\b[,]?\s*/gi, '').replace(/\s+([,.;:!?])/g, '$1').replace(/\s{2,}/g, ' ')
      .replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, '').replace(/[\s,]+(?:and|but|so|or|then)[.]?$/i, '').replace(/^(?:and|so|also|then|that|is|was|are)\s+/i, '').trim();
    if (!t) return '';
    t = t.charAt(0).toUpperCase() + t.slice(1);
    return /[.?!]$/.test(t) ? t : `${t}.`;
  };
  function parseRfi(raw) {
    const text = ` ${String(raw || '').replace(/\s+/g, ' ').trim()} `;
    const low = text.toLowerCase();
    // 1. cut into pieces at each signpost
    const marks = []; let m; CUE_RX.lastIndex = 0;
    while ((m = CUE_RX.exec(text))) marks.push({ at: m.index + m[0].indexOf(m[1]), cue: m[1] });
    const pieces = [];
    if (!marks.length || marks[0].at > 1) pieces.push({ f: null, s: text.slice(0, marks.length ? marks[0].at : text.length) });
    marks.forEach((mk, i) => {
      const c = whichCue(mk.cue, text.slice(mk.at)) || ['question', '', true];
      const end = i + 1 < marks.length ? marks[i + 1].at : text.length;
      pieces.push({ f: c[0], s: (c[2] ? mk.cue : '') + text.slice(mk.at + mk.cue.length, end) });
    });
    // 2. sentence breaks inside an unmarked lead piece: short first sentence is the subject
    const out = { subject: [], question: [], reason: [], proposed: [], reference: [], attachments: [] };
    let cur = null;
    pieces.forEach((p) => {
      if (p.f === 'skip') { cur = 'skip'; return; }
      if (p.f) { cur = p.f; out[cur].push(p.s); return; }
      // unmarked text: before any signpost
      const sents = p.s.split(/(?<=[.?!])\s+/).map((x) => x.trim()).filter(Boolean);
      if (!sents.length) return;
      if (cur && cur !== 'skip') { out[cur].push(sents.join(' ')); return; }
      const first = sents[0]; const words = first.split(/\s+/).length;
      if (sents.length > 1 && words <= 12 && !/\?$/.test(first)) { out.subject.push(first); out.question.push(sents.slice(1).join(' ')); cur = 'question'; }
      else if (words <= 10 && !/\?$/.test(first) && pieces.length > 1) { out.subject.push(sents.join(' ')); cur = 'subject'; }
      else { out.question.push(sents.join(' ')); cur = 'question'; }
    });
    const r = {}; Object.keys(out).forEach((k) => { r[k] = tidy(out[k].join(' ')); });
    // a subject only runs to one line: anything after its first sentence is the question
    if (r.subject) {
      const ss = r.subject.split(/(?<=[.?!])\s+/);
      if (ss.length > 1 || ss[0].split(/\s+/).length > 14) {
        const head = ss.length > 1 ? ss[0] : ss[0].split(/\s+/).slice(0, 8).join(' ');
        const rest = r.subject.slice(head.length).trim();
        r.subject = head; if (rest) r.question = tidy(`${rest} ${r.question}`);
      }
      r.subject = r.subject.replace(/[.]$/, '');
    }
    // 3. no subject said: make one from the question
    if (!r.subject && r.question) {
      r.subject = r.question.replace(/^(?:please |can|could|would)\s+(?:you|they|the \w+)?\s*(?:please )?(?:confirm|advise|clarify|provide|tell us|let us know)\s+(?:the |on |what |whether |if |how |which )?/i, '')
        .replace(/[?.]$/, '').split(/\s+/).slice(0, 8).join(' ').replace(/[,;:]$/, '');
      r.subject = r.subject.charAt(0).toUpperCase() + r.subject.slice(1);
    }
    // 4. a drawing or spec number said anywhere becomes the reference if none was given
    if (!r.reference) {
      const d = text.match(/\b((?:drawing|dwg|detail|spec(?:ification)?(?: clause| section)?|section|clause)(?: number| no\.?)? ?[a-z]{0,4}[-/]?\d[\w./-]*(?: (?:rev(?:ision)?|revision) [a-z0-9]+)?)/i);
      if (d) r.reference = tidy(d[1]).replace(/\.$/, '');
    } else r.reference = r.reference.replace(/\.$/, '');
    if (r.attachments) r.attachments = r.attachments.replace(/\.$/, '');
    // 5. priority, category, cost, programme
    r.priority = /\b(?:urgent(?:ly)?|asap|as soon as possible|straight away|top priority|priority one)\b/.test(low) && !/\bnot urgent\b/.test(low) ? 'Urgent' : 'Standard';
    const score = {
      Design: /\b(?:design|structural|engineer|steel|beam|lintel|padstone|bearing|foundation|detail|calc(?:ulation)?s?|load|connection|drawing)\b/g,
      Specification: /\b(?:spec(?:ification)?|product|finish|material|colour|color|manufacturer|brand|type of|grade|sample|ral)\b/g,
      Site: /\b(?:on site|existing|found|uncovered|discovered|ground|drain(?:age)?|services|setting out|level|dimension|clash|doesn't fit|does not fit|different from)\b/g,
      Programme: /\b(?:programme|sequence|lead time|start date|completion|handover|delay(?:ed)?)\b/g,
      Cost: /\b(?:cost|price|budget|variation|extra over|rates?|pounds|quote)\b/g,
    };
    const said = /\b(?:category|it's a|it is a|this is a)\s+(design|spec(?:ification)?|site|programme|cost)\b/i.exec(text);
    if (said) r.category = { spec: 'Specification', specification: 'Specification' }[said[1].toLowerCase()] || said[1].charAt(0).toUpperCase() + said[1].slice(1).toLowerCase();
    else {
      const body = `${r.subject} ${r.question}`.toLowerCase();
      let best = ''; let top = 0;
      Object.keys(score).forEach((k) => { const n = (body.match(score[k]) || []).length; if (n > top) { top = n; best = k; } });
      r.category = best;
    }
    // cost
    const money = new RegExp(`(?:£\\s?(\\d[\\d,]*(?:\\.\\d+)?)|${NUMRX}\\s?(k|grand|thousand|hundred)?\\s?(?:pounds|quid|grand)\\b|${NUMRX}\\s(thousand|hundred)\\b(?= (?:pounds|quid)?))`, 'i').exec(text);
    if (/\bno (?:extra )?cost\b|\bwon't cost\b|\bwill not cost\b|\bcost (?:effect )?(?:is )?none\b|\bnothing extra\b/.test(low)) { r.cost_effect = 'None'; r.cost = ''; }
    else if (money) {
      let v = money[1] ? toNum(money[1]) : toNum(money[2] || money[4]);
      const mult = (money[3] || money[5] || (/\bgrand\b/i.test(money[0]) ? 'k' : '') || '').toLowerCase();
      if (v !== null) { if (mult === 'k' || mult === 'grand' || mult === 'thousand') v *= 1000; else if (mult === 'hundred') v *= 100; }
      r.cost_effect = 'Yes'; r.cost = v !== null ? String(v) : '';
    } else if (/\b(?:cost|extra over|variation|more money|extra money|price)\b/.test(low)) { r.cost_effect = 'Possible'; r.cost = ''; }
    else { r.cost_effect = 'None'; r.cost = ''; }
    // programme
    const dm = new RegExp(`${NUMRX}\\s(?:working\\s)?(day|days|week|weeks)\\b(?=[^.]*\\b(?:delay|lost|late|behind|knock|hold|programme))|(?:delay|lose|losing|lost|knock(?:-on)?(?: of)?|set us back|hold us up(?: by)?|behind(?: by)?)\\s(?:of\\s|by\\s|us\\s|about\\s|around\\s)*${NUMRX}\\s(?:working\\s)?(day|days|week|weeks)\\b`, 'i').exec(text);
    if (/\bno (?:delay|programme effect|effect on (?:the )?programme|time lost)\b|\bwon't delay\b|\bwill not delay\b/.test(low)) { r.programme_effect = 'None'; r.days = ''; }
    else if (dm) {
      let n = toNum(dm[1] || dm[3]); const unit = (dm[2] || dm[4] || '').toLowerCase();
      if (n !== null && unit.startsWith('week')) n *= 5;
      r.programme_effect = 'Yes'; r.days = n !== null ? String(n) : '';
    } else if (/\b(?:delay|programme|hold(?:ing)? (?:us |the job |the works )?up|holding|knock-on|critical path|stand(?:ing)? (?:still|down)|waiting on)\b/.test(low)) { r.programme_effect = 'Possible'; r.days = ''; }
    else { r.programme_effect = 'None'; r.days = ''; }
    // nothing said for these = none
    ['proposed', 'reference', 'attachments'].forEach((k) => { if (!r[k]) r[k] = 'None'; });
    return r;
  }

  /* ---------- Pay: what the payslip for a month should say ----------
     2026/27 rules, checked against Jack's Aug–Nov 2026 payslips (all match to the penny):
     tax on a Month 1 basis (code 1257L w1m1), taxable pay rounded down to whole pounds;
     employee NI 8% above £1,048 a month (2% above £4,189); NEST 4% of pay between £520 and
     £4,189, taken after tax and rounded up to the penny; Plan 2 student loan 9% above £2,448.75, rounded down to pounds.
     Overtime is the weekly total over 42.5 paid hours, paid at the hourly rate a month in arrears. */
  const PAY_DEFAULTS = { salary: 40000, rate: 18.10, weekly: 42.5, daily: 8.5, taxCode: '1257L', plan: 'Plan 2', eePct: 4, erPct: 3, sspDay: 24.65 };
  const PLAN_MONTHLY = { 'Plan 1': [26900 / 12, 0.09], 'Plan 2': [29385 / 12, 0.09], 'Plan 4': [33795 / 12, 0.09], 'Plan 5': [25000 / 12, 0.09], 'Postgraduate': [21000 / 12, 0.06] };
  const BANK_HOLS = ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28',
    '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28'];
  const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const prevMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };
  const nextMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; };
  const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoDate(d); };

  function taxMonth1(gross, code) {
    const m = String(code || '1257L').toUpperCase().match(/^(\d+)L/);
    if (/^BR/.test(String(code).toUpperCase())) return Math.floor(gross) * 0.2;
    const free = m ? Number(m[1]) * 10 / 12 + 0.83 : 0;
    const taxable = Math.max(0, Math.floor(gross - free));
    const basic = Math.floor(37700 / 12); const higher = Math.floor((125140 - 50270) / 12);
    return r2(Math.min(taxable, basic) * 0.2 + Math.max(0, Math.min(taxable, basic + higher) - basic) * 0.4 + Math.max(0, taxable - basic - higher) * 0.45);
  }
  const niMonth = (g) => r2(Math.max(0, Math.min(g, 4189) - 1048) * 0.08 + Math.max(0, g - 4189) * 0.02);
  const erNiMonth = (g) => r2(Math.max(0, g - 417) * 0.15);
  function slMonth(g, plan) { const p = PLAN_MONTHLY[plan]; return p ? Math.max(0, Math.floor((g - p[0]) * p[1])) : 0; }
  const qe = (g) => Math.max(0, Math.min(g, 4189) - 520);
  const up2 = (n) => Math.ceil(Math.round(n * 1e6) / 1e4) / 100; // NEST rounds contributions up to the next penny

  // Weekly overtime for the weeks whose Friday falls in workMonth.
  // leave: { 'YYYY-MM-DD': 'Holiday' | 'Sick' } — days off count as a normal day towards the week,
  // and so do bank holidays you didn't work, so they don't eat into overtime.
  function overtimeWeeks(dayRows, workMonth, leave, set) {
    const st = { ...PAY_DEFAULTS, ...(set || {}) };
    const hrs = {}; (dayRows || []).forEach((d) => { if (d.hours !== null && d.hours !== undefined) hrs[d.date] = (hrs[d.date] || 0) + d.hours; });
    const lv = leave || {};
    const [y, m] = workMonth.split('-').map(Number);
    let mon = mondayOf(new Date(y, m - 1, 1, 12)); const weeks = [];
    for (;;) {
      const fri = addDays(mon, 4);
      if (fri.slice(0, 7) > workMonth) break;
      if (fri.slice(0, 7) === workMonth) {
        let worked = 0; let off = 0; const offDays = [];
        for (let i = 0; i < 7; i += 1) {
          const d = addDays(mon, i); worked += hrs[d] || 0;
          const isOff = i < 5 && !hrs[d] && (lv[d] || BANK_HOLS.includes(d));
          if (isOff) { off += st.daily; offDays.push({ date: d, why: lv[d] || 'Bank holiday' }); }
        }
        const total = Math.round((worked + off) * 100) / 100;
        weeks.push({ monday: mon, worked: Math.round(worked * 10) / 10, off: offDays, total, overtime: Math.round(Math.max(0, total - st.weekly) * 100) / 100 });
      }
      mon = addDays(mon, 7);
    }
    return weeks;
  }

  // The payslip for payMonth ('YYYY-MM'). month = that month's own adjustments:
  // { otHours (override), sick (days), extra (£), extraNote }.
  function payslip(payMonth, dayRows, leave, set, month) {
    const st = { ...PAY_DEFAULTS, ...(set || {}) }; const mo = month || {};
    const workMonth = prevMonth(payMonth);
    const weeks = overtimeWeeks(dayRows, workMonth, leave, st);
    const tracked = Math.round(weeks.reduce((a, w) => a + w.overtime, 0) * 100) / 100;
    const otHours = mo.otHours !== undefined && mo.otHours !== '' && mo.otHours !== null ? Number(mo.otHours) : tracked;
    const salary = r2(st.salary / 12);
    const otPay = r2(otHours * st.rate);
    const sick = Number(mo.sick) || 0;
    const sickDeduction = r2(sick * st.salary / 260);
    const ssp = r2(sick * st.sspDay);
    const extra = r2(Number(mo.extra) || 0);
    const gross = r2(salary + otPay + ssp + extra - sickDeduction);
    const tax = taxMonth1(gross, st.taxCode);
    const ni = niMonth(gross);
    const sl = slMonth(gross, st.plan);
    const pension = up2(qe(gross) * st.eePct / 100);
    const deductions = r2(tax + ni + sl + pension);
    const lastDay = (() => { const [y, m] = payMonth.split('-').map(Number); return isoDate(new Date(y, m, 0, 12)); })();
    return { payMonth, workMonth, payDate: lastDay, weeks, trackedOt: tracked, otHours, otOverridden: otHours !== tracked, salary, otPay, rate: st.rate, sick, sickDeduction, ssp, extra, extraNote: mo.extraNote || '',
      gross, tax, ni, sl, plan: st.plan, pension, deductions, net: r2(gross - deductions), erNi: erNiMonth(gross), erPension: up2(qe(gross) * st.erPct / 100) };
  }

  // Running total for the month so far: hours, overtime and money earned up to and including upTo (YYYY-MM-DD).
  // Basic pay builds up a day's pay (salary / 260) for every weekday; overtime is each week's hours over
  // the contract, counted in the month the Friday falls in, with the current week counted as it stands.
  function monthToDate(ym, upTo, dayRows, leave, set) {
    const st = { ...PAY_DEFAULTS, ...(set || {}) }; const lv = leave || {};
    const hrs = {}; (dayRows || []).forEach((d) => { if (d.hours !== null && d.hours !== undefined) hrs[d.date] = (hrs[d.date] || 0) + d.hours; });
    const first = `${ym}-01`; const dayRate = r2(st.salary / 260);
    let workdays = 0; let sick = 0; let worked = 0; let offHours = 0; const days = [];
    for (let d = first; d.slice(0, 7) === ym && d <= upTo; d = addDays(d, 1)) {
      const dow = new Date(`${d}T12:00:00`).getDay(); const wk = dow >= 1 && dow <= 5;
      const h = hrs[d] || 0; worked += h;
      if (wk) { workdays += 1; if (lv[d] === 'Sick' && !h) sick += 1; }
      const why = wk && !h ? (lv[d] || (BANK_HOLS.includes(d) ? 'Bank holiday' : '')) : '';
      if (why) offHours += st.daily;
      if (h || why) days.push({ date: d, hours: Math.round(h * 100) / 100, off: why });
    }
    // weeks with their Friday in this month, counted up to today
    const weeks = overtimeWeeks((dayRows || []).filter((r) => r.date <= upTo), ym, leave, st)
      .filter((w) => w.monday <= upTo)
      .map((w) => ({ ...w, done: addDays(w.monday, 6) <= upTo, otPay: r2(w.overtime * st.rate) }));
    const otHours = Math.round(weeks.reduce((a, w) => a + w.overtime, 0) * 100) / 100;
    const basic = r2(workdays * dayRate - sick * dayRate + sick * st.sspDay);
    const otPay = r2(otHours * st.rate);
    const gross = r2(basic + otPay);
    // take-home: deductions worked out as if these were a whole month's pay (salary + this overtime), then shared pro rata
    const full = r2(st.salary / 12 + otPay);
    const fullDed = taxMonth1(full, st.taxCode) + niMonth(full) + slMonth(full, st.plan) + up2(qe(full) * st.eePct / 100);
    const net = r2(gross - (full ? fullDed * gross / full : 0));
    const lastDay = (() => { const [y, m] = ym.split('-').map(Number); return isoDate(new Date(y, m, 0, 12)); })();
    const nm = nextMonth(ym); const nmLast = (() => { const [y, m] = nm.split('-').map(Number); return isoDate(new Date(y, m, 0, 12)); })();
    return { ym, upTo, workdays, sick, dayRate, worked: Math.round(worked * 100) / 100, offHours, totalHours: Math.round((worked + offHours) * 100) / 100,
      otHours, rate: st.rate, basic, otPay, gross, net, weeks, days, basicPaid: lastDay, otPaid: nmLast };
  }

  const api = { UNPAID_H, MIN_DAY_H, MIN_GAP, pad, isoDate, hhmm, uk, ukShort, d10, t5, mondayOf, addWorkdays, nextId, events, gaps, days, onSite, week, rfiIsDraft, rfiMoreInfo, rfiTurn, rfiHistory, nextRev, parseJson, summarise, responseChanges, rfiIsOut, rfiOverdue, ncrOverdue, ncrIsOurs, ncrTurn, ncrHistory, lists, isIso, parseRfi, finishes, PAY_DEFAULTS, BANK_HOLS, payslip, overtimeWeeks, monthToDate, taxMonth1, niMonth, slMonth, prevMonth, nextMonth };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.L = api;
})(typeof window !== 'undefined' ? window : globalThis);
