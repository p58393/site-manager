/* Fills the Chase House RFI tracker (the Ashington Hill .xlsx) from the RFIs in the Database, in the browser.
 * Uses the zip reader/writer in docx.js. Rows 12 to 516 of the RFI Log are rebuilt every time; the rest of the
 * workbook (headings, styles, drop-downs, colours, the How to use sheet) is left exactly as it is. */
(function (root) {
  'use strict';
  const D = root.DOCX || (typeof require !== 'undefined' ? require('./docx.js') : null);
  const enc = new TextEncoder(); const dec = new TextDecoder();
  const FIRST = 12; const LAST = 516;
  // column: style index in the template
  const STYLE = { A: 9, B: 10, C: 11, D: 12, E: 13, F: 12, G: 11, H: 11, I: 11, J: 10, K: 12, L: 11, M: 14, N: 11, O: 15, P: 11, Q: 12, R: 10, S: 11, T: 11, U: 11, V: 10 };
  const COLS = Object.keys(STYLE);
  const STATUSES = ['Open', 'With Architect', 'With Employer', 'Further info to follow', 'Closed', 'Withdrawn'];

  const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const iso = (v) => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : ''; };
  const serial = (d) => { const [y, m, dd] = d.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, dd) - Date.UTC(1899, 11, 30)) / 86400000); };
  const num = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? '' : Number(v));

  // the app's status words -> the tracker's drop-down
  function trackerStatus(s) {
    const t = String(s || '').trim();
    if (STATUSES.includes(t)) return t;
    if (/^respon/i.test(t) || /^answer/i.test(t)) return 'Closed';
    if (/partial|further/i.test(t)) return 'Further info to follow';
    if (/architect/i.test(t)) return 'With Architect';
    if (/employer|client/i.test(t)) return 'With Employer';
    if (/withdraw|cancel/i.test(t)) return 'Withdrawn';
    if (/closed/i.test(t)) return 'Closed';
    return 'Open';
  }
  // follow-ups, worked out from the RFI's history, so the notes column shows where each one has got to
  const uk = (d) => (iso(d) ? iso(d).split('-').reverse().join('/') : 'undated');
  function trail(r) {
    let h; try { h = JSON.parse(r.history || '[]'); } catch (e) { h = []; }
    if (!Array.isArray(h) || !h.some((e) => e.rev)) return '';
    return h.slice(1).map((e) => `${e.rev ? `Rev ${e.rev} ` : ''}${/response/i.test(e.action) ? 'response' : 'query'} ${uk(e.date)}`).join('; ');
  }
  const isDraft = (r) => /draft/i.test(String(r.status || '')) || r.removed === 'Yes';

  function rowValues(r) {
    const st = trackerStatus(r.status);
    const ref = String(r.reference || '').trim();
    return {
      A: r.rfi_id, B: r.subject || '', C: st,
      D: iso(r.due_date) ? { date: iso(r.due_date) } : null, // null = keep the template's formula
      F: iso(r.raised_date) ? { date: iso(r.raised_date) } : '',
      G: r.raised_by || '', H: r.category || '', I: r.priority || '',
      J: /^RFI \d+$/i.test(ref) ? '' : ref,
      K: iso(r.needed_date || r.needed_on_site) ? { date: iso(r.needed_date || r.needed_on_site) } : '',
      L: r.cost_effect || '', M: num(r.est_cost_gbp), N: r.programme_effect || '', O: num(r.est_delay_days),
      P: r.input_from ? r.input_from : st === 'With Architect' ? 'Architect' : st === 'With Employer' ? 'Employer' : '',
      Q: iso(r.responded_date) ? { date: iso(r.responded_date) } : '',
      R: r.response_summary || '', S: /^(yes|no)$/i.test(r.instruction || '') ? r.instruction : '', T: r.instruction_ref || '', U: r.responded_by || '',
      V: [r.notes, trail(r)].filter(Boolean).join(' | '),
    };
  }

  // the same sums as the sheet's formulas, so phones that only show saved values (Mail, Files) see the right numbers
  const wd = (d) => { const k = new Date(`${d}T12:00:00Z`).getUTCDay(); return k !== 0 && k !== 6; };
  const add1 = (d) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
  function workday(d, n) { let c = d; let k = 0; while (k < n) { c = add1(c); if (wd(c)) k += 1; } return c; }
  function networkdays(a, b) { if (b < a) return -networkdays(b, a); let k = 0; for (let c = a; c <= b; c = add1(c)) if (wd(c)) k += 1; return k; }
  function calc(vals, today) {
    const due = vals.D ? vals.D.date : (vals.F && vals.F.date ? workday(vals.F.date, vals.I === 'Urgent' ? 2 : 5) : '');
    const over = !due || (vals.Q && vals.Q.date) || vals.C === 'Closed' || vals.C === 'Withdrawn' ? '' : Math.max(0, networkdays(due, today) - 1);
    return { due, over };
  }

  function cell(col, n, v, c) {
    const ref = `${col}${n}`; const s = STYLE[col];
    if (col === 'E') return `<c r="${ref}" s="${s}"${c && c.over !== '' ? '' : ' t="str"'}><f ca="1">IF(OR(D${n}="",Q${n}&lt;&gt;"",C${n}="Closed",C${n}="Withdrawn"),"",MAX(0,NETWORKDAYS(D${n},TODAY())-1))</f><v>${c && c.over !== '' ? c.over : ''}</v></c>`;
    if (col === 'D' && v === null) return `<c r="${ref}" s="${s}"${c && c.due ? '' : ' t="str"'}><f>IF(F${n}="","",WORKDAY(F${n},IF(I${n}="Urgent",2,5)))</f><v>${c && c.due ? serial(c.due) : ''}</v></c>`;
    if (v === '' || v === undefined || v === null) return `<c r="${ref}" s="${s}"/>`;
    if (typeof v === 'object' && v.date) return `<c r="${ref}" s="${s}"><v>${serial(v.date)}</v></c>`;
    if (typeof v === 'number') return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  }
  function rowXml(n, vals, today) {
    const c = vals ? calc(vals, today) : null;
    return `<row r="${n}" spans="1:22">${COLS.map((k) => cell(k, n, vals ? vals[k] : (k === 'D' ? null : ''), c)).join('')}</row>`;
  }

  // rfis: rows from the Database. Returns { blob, count }.
  async function fillTracker(templateBytes, rfis, todayIso) {
    const today = todayIso || new Date().toISOString().slice(0, 10);
    const files = await D.unzip(templateBytes);
    const list = (rfis || []).filter((r) => r && r.rfi_id && !isDraft(r)).sort((a, b) => (String(a.rfi_id) < String(b.rfi_id) ? -1 : 1));
    if (list.length > LAST - FIRST + 1) throw new Error('more RFIs than the tracker has rows');
    const find = (name) => files.find((f) => f.name === name);
    const sheet = find('xl/worksheets/sheet1.xml');
    let s = dec.decode(sheet.data);
    const a = s.indexOf(`<row r="${FIRST}"`); const b = s.indexOf('</sheetData>');
    if (a < 0 || b < 0) throw new Error('tracker template not as expected');
    let rows = ''; const all = [];
    for (let n = FIRST; n <= LAST; n += 1) { const v = list[n - FIRST] ? rowValues(list[n - FIRST]) : null; if (v) all.push({ v, c: calc(v, today) }); rows += rowXml(n, v, today); }
    s = s.slice(0, a) + rows + s.slice(b);
    // the totals at the top
    const cnt = (f) => all.filter(f).length;
    const tot = { A8: all.length, B8: all.length - cnt((r) => r.v.C === 'Closed' || r.v.C === 'Withdrawn'), C8: cnt((r) => r.c.over > 0),
      D8: cnt((r) => r.v.C === 'With Architect' || r.v.C === 'With Employer'), E8: cnt((r) => r.v.C === 'Closed') };
    Object.entries(tot).forEach(([ref, val]) => { s = s.replace(new RegExp(`(<c r="${ref}"[^>]*>(?:<f[^>]*>[^<]*</f>|<f[^>]*/>))<v>[^<]*</v>`), `$1<v>${val}</v>`); });
    sheet.data = enc.encode(s);
    // let Excel work the formulas out again when it opens
    const wb = find('xl/workbook.xml');
    wb.data = enc.encode(dec.decode(wb.data).replace(/<calcPr([^>]*?)\/>/, (m, at) => `<calcPr${at.replace(/\s*fullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"/>`));
    const out = files.filter((f) => f.name !== 'xl/calcChain.xml');
    const rels = out.find((f) => f.name === 'xl/_rels/workbook.xml.rels');
    rels.data = enc.encode(dec.decode(rels.data).replace(/<Relationship [^>]*calcChain[^>]*\/>/, ''));
    const ct = out.find((f) => f.name === '[Content_Types].xml');
    ct.data = enc.encode(dec.decode(ct.data).replace(/<Override [^>]*calcChain[^>]*\/>/, ''));
    const blob = await D.zip(out);
    return { blob: new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), count: list.length };
  }

  const api = { fillTracker, trackerStatus };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.XLSXT = api;
})(typeof window !== 'undefined' ? window : globalThis);
