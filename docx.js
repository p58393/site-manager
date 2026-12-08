/* Fills the Marshway Daily Site Diary template (a .docx) in the browser. No libraries: a small zip reader/writer
 * and a cell filler for the template's ten tables. Works offline once the template has been fetched once. */
(function (root) {
  'use strict';
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const enc = new TextEncoder(); const dec = new TextDecoder();

  /* ---------- zip ---------- */
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }

  async function unzip(bytes) {
    let e = bytes.length - 22;
    while (e >= 0 && u32(bytes, e) !== 0x06054b50) e -= 1;
    if (e < 0) throw new Error('not a zip file');
    const count = u16(bytes, e + 10); let p = u32(bytes, e + 16);
    const files = [];
    for (let i = 0; i < count; i += 1) {
      if (u32(bytes, p) !== 0x02014b50) throw new Error('bad zip directory');
      const method = u16(bytes, p + 10); const csize = u32(bytes, p + 20);
      const nlen = u16(bytes, p + 28); const xlen = u16(bytes, p + 30); const clen = u16(bytes, p + 32);
      const off = u32(bytes, p + 42); const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
      const data0 = off + 30 + u16(bytes, off + 26) + u16(bytes, off + 28);
      const raw = bytes.subarray(data0, data0 + csize);
      const data = method === 0 ? raw.slice() : await pipe(raw, new DecompressionStream('deflate-raw'));
      files.push({ name, data });
      p += 46 + nlen + xlen + clen;
    }
    return files;
  }

  let CRC;
  function crc32(b) {
    if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    let c = 0xffffffff; for (let i = 0; i < b.length; i += 1) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
  }
  async function zip(files) {
    const canDeflate = typeof CompressionStream !== 'undefined';
    const parts = []; const central = []; let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name); const crc = crc32(f.data);
      const comp = canDeflate ? await pipe(f.data, new CompressionStream('deflate-raw')) : f.data;
      const method = canDeflate ? 8 : 0;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, comp.length, true);
      h.setUint32(22, f.data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, comp);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, method, true);
      c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, comp.length, true); c.setUint32(24, f.data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + comp.length;
    }
    const csize = central.reduce((s, x) => s + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  /* ---------- template filling ---------- */
  const kids = (el, tag) => Array.from(el.childNodes).filter((n) => n.nodeType === 1 && n.namespaceURI === W && n.localName === tag);
  function setCell(doc, tc, text) {
    const ps = kids(tc, 'p'); const p = ps[0] || tc.appendChild(doc.createElementNS(W, 'w:p'));
    ps.slice(1).forEach((x) => tc.removeChild(x));
    const pPr = kids(p, 'pPr')[0];
    const firstRun = kids(p, 'r')[0];
    const rPrSrc = (firstRun && kids(firstRun, 'rPr')[0]) || (pPr && kids(pPr, 'rPr')[0]);
    Array.from(p.childNodes).forEach((n) => { if (n !== pPr) p.removeChild(n); });
    const lines = String(text === undefined || text === null ? '' : text).split(/\r?\n/);
    if (lines.length === 1 && lines[0] === '') return;
    const r = doc.createElementNS(W, 'w:r');
    const rPr = rPrSrc ? rPrSrc.cloneNode(true) : doc.createElementNS(W, 'w:rPr');
    // the blank cells are set to 8pt for handwriting; typed entries go in at 10pt so they read clearly
    ['sz', 'szCs'].forEach((k) => { kids(rPr, k).forEach((x) => rPr.removeChild(x)); const e = doc.createElementNS(W, `w:${k}`); e.setAttributeNS(W, 'w:val', '20'); rPr.appendChild(e); });
    r.appendChild(rPr);
    lines.forEach((line, i) => {
      if (i) r.appendChild(doc.createElementNS(W, 'w:br'));
      const t = doc.createElementNS(W, 'w:t'); t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); t.textContent = line; r.appendChild(t);
    });
    p.appendChild(r);
  }
  // rows of a list table: header rows first, then one row per item (extra rows cloned from the last blank row)
  function fillRows(doc, tbl, start, items, cols) {
    let rows = kids(tbl, 'tr');
    const blank = rows[rows.length - 1];
    while (rows.length - start < items.length) { const c = blank.cloneNode(true); tbl.appendChild(c); rows = kids(tbl, 'tr'); }
    items.forEach((it, i) => { const cells = kids(rows[start + i], 'tc'); cols.forEach((k, j) => { if (cells[j]) setCell(doc, cells[j], it[k] || ''); }); });
  }

  async function fillDiary(templateBytes, d) {
    const files = await unzip(templateBytes);
    const f = files.find((x) => x.name === 'word/document.xml');
    const doc = new DOMParser().parseFromString(dec.decode(f.data), 'application/xml');
    const body = doc.getElementsByTagNameNS(W, 'body')[0];
    const tables = kids(body, 'tbl');
    if (tables.length < 10) throw new Error('This is not the site diary template (expected 10 tables).');
    const second = (t, row, val) => { const r = kids(tables[t], 'tr')[row]; const cells = r ? kids(r, 'tc') : []; if (cells[1]) setCell(doc, cells[1], val); };
    const first = (t, row, val) => { const r = kids(tables[t], 'tr')[row]; const cells = r ? kids(r, 'tc') : []; if (cells[0]) setCell(doc, cells[0], val); };
    [d.project, d.manager, d.date_uk, d.open, d.close, d.time_lost].forEach((v, i) => second(0, i + 1, v));
    [d.weather_am, d.weather_pm, d.ground, d.other].forEach((v, i) => second(1, i + 1, v));
    fillRows(doc, tables[2], 2, d.labour || [], ['name', 'company', 'trade']);
    fillRows(doc, tables[3], 2, d.visitors || [], ['name', 'company', 'notes']);
    fillRows(doc, tables[4], 2, d.plant || [], ['item', 'notes']);
    first(5, 1, d.wip); first(6, 1, d.programme); first(7, 1, d.safety); first(8, 1, d.deliveries);
    const sign = kids(tables[9], 'tr')[1]; if (sign) { const c = kids(sign, 'tc'); if (c[0]) setCell(doc, c[0], d.completed_by); if (c[1]) setCell(doc, c[1], d.signed); }
    let xml = new XMLSerializer().serializeToString(doc);
    if (!/^<\?xml/.test(xml)) xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}`;
    if (d.photos && d.photos.length) xml = addPhotos(files, xml, d.photos, d.date_uk);
    f.data = enc.encode(xml);
    return zip(files);
  }

  /* ---------- site photos: a page after the diary, two pictures a row, each with its caption ---------- */
  const xesc = (v) => String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const EMU = 914400; // per inch
  function picXml(rid, n, w, h, name) {
    // fit inside 3.0in wide x 3.4in tall, keeping the shape
    const maxW = 3.0 * EMU; const maxH = 3.4 * EMU;
    let cx = maxW; let cy = Math.round(maxW * (h / w));
    if (cy > maxH) { cy = maxH; cx = Math.round(maxH * (w / h)); }
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${9000 + n}" name="${xesc(name)}"/>`
      + '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
      + '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
      + `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${9000 + n}" name="${xesc(name)}"/><pic:cNvPicPr/></pic:nvPicPr>`
      + `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
      + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>`
      + '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  const run = (text, sz, bold) => `<w:r><w:rPr>${bold ? '<w:b/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${xesc(text)}</w:t></w:r>`;
  function addPhotos(files, xml, photos, dateUk) {
    const rels = files.find((x) => x.name === 'word/_rels/document.xml.rels');
    const types = files.find((x) => x.name === '[Content_Types].xml');
    let relXml = dec.decode(rels.data); let typeXml = dec.decode(types.data);
    if (!/Extension="jpeg"/i.test(typeXml)) typeXml = typeXml.replace('<Default ', '<Default Extension="jpeg" ContentType="image/jpeg"/><Default ');
    const cells = photos.map((ph, i) => {
      const n = i + 1; const rid = `rIdSitePhoto${n}`; const target = `media/sitephoto${n}.jpeg`;
      files.push({ name: `word/${target}`, data: ph.bytes });
      relXml = relXml.replace('</Relationships>', `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${target}"/></Relationships>`);
      const cap = `${n}.${ph.at ? ` ${ph.at}` : ''}${ph.caption ? ` – ${ph.caption}` : ''}`;
      return '<w:tc><w:tcPr><w:tcW w:w="4513" w:type="dxa"/></w:tcPr>'
        + `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="40"/></w:pPr>${picXml(rid, n, ph.w || 4, ph.h || 3, `Site photo ${n}`)}</w:p>`
        + `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr>${run(cap, 18)}</w:p></w:tc>`;
    });
    const empty = '<w:tc><w:tcPr><w:tcW w:w="4513" w:type="dxa"/></w:tcPr><w:p/></w:tc>';
    let rows = '';
    for (let i = 0; i < cells.length; i += 2) rows += `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells[i]}${cells[i + 1] || empty}</w:tr>`;
    const none = '<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/>';
    const block = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
      + `<w:p><w:pPr><w:spacing w:after="200"/></w:pPr>${run(`Site Photos – ${dateUk || ''}`, 28, true)}</w:p>`
      + `<w:tbl><w:tblPr><w:tblW w:w="9026" w:type="dxa"/><w:tblBorders>${none}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="4513"/><w:gridCol w:w="4513"/></w:tblGrid>${rows}</w:tbl><w:p/>`;
    const at = xml.lastIndexOf('<w:sectPr');
    rels.data = enc.encode(relXml); types.data = enc.encode(typeXml);
    return xml.slice(0, at) + block + xml.slice(at);
  }

  /* ---------- RFI form (Chase House template) ---------- */
  function baseRPr(doc, tc) {
    const rs = Array.from(tc.getElementsByTagNameNS(W, 'r'));
    const plain = rs.find((r) => { const p = kids(r, 'rPr')[0]; const f = p && kids(p, 'rFonts')[0]; return !f || !/Symbol/.test(f.getAttributeNS(W, 'ascii') || ''); });
    const p = plain && kids(plain, 'rPr')[0];
    return p ? p.cloneNode(true) : doc.createElementNS(W, 'w:rPr');
  }
  // a row of tick boxes: [['Standard (5 working days)', true], ['Urgent (ASAP)', false]]
  function setOpts(doc, tc, opts) {
    const base = baseRPr(doc, tc);
    const ps = kids(tc, 'p'); const p = ps[0]; ps.slice(1).forEach((x) => tc.removeChild(x));
    const pPr = kids(p, 'pPr')[0]; Array.from(p.childNodes).forEach((n) => { if (n !== pPr) p.removeChild(n); });
    const run = (text, sym) => {
      const r = doc.createElementNS(W, 'w:r'); const rp = base.cloneNode(true);
      if (sym) { kids(rp, 'rFonts').forEach((x) => rp.removeChild(x)); const f = doc.createElementNS(W, 'w:rFonts'); ['ascii', 'hAnsi', 'eastAsia', 'cs'].forEach((a) => f.setAttributeNS(W, `w:${a}`, 'Segoe UI Symbol')); rp.insertBefore(f, rp.firstChild); }
      r.appendChild(rp); const t = doc.createElementNS(W, 'w:t'); t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); t.textContent = text; r.appendChild(t); p.appendChild(r);
    };
    opts.forEach(([label, on], i) => { run(on ? '☒' : '☐', true); run(` ${label}${i < opts.length - 1 ? '   ' : ''}`, false); });
  }
  async function fillRfi(templateBytes, d) {
    const files = await unzip(templateBytes);
    const f = files.find((x) => x.name === 'word/document.xml');
    const doc = new DOMParser().parseFromString(dec.decode(f.data), 'application/xml');
    const tables = kids(doc.getElementsByTagNameNS(W, 'body')[0], 'tbl');
    if (tables.length < 7) throw new Error('This is not the RFI template.');
    const cell = (t, r, c) => { const row = kids(tables[t], 'tr')[r]; return row ? kids(row, 'tc')[c] : null; };
    const put = (t, r, c, v) => { const x = cell(t, r, c); if (x) setCellKeep(doc, x, v); };
    put(1, 0, 1, d.rfi_id); put(1, 1, 1, d.raised_uk); put(1, 2, 1, `Marshway Contracts Ltd     Name: ${d.raised_by}`);
    put(1, 3, 1, d.sent_to); put(1, 4, 1, d.copied_to);
    setOpts(doc, cell(1, 5, 1), [['Standard (5 working days)', d.priority !== 'Urgent'], ['Urgent (ASAP)', d.priority === 'Urgent']]);
    put(1, 6, 1, d.due_uk);
    setOpts(doc, cell(1, 7, 1), ['Design', 'Specification', 'Site', 'Programme', 'Cost'].map((c) => [c, d.category === c]));
    put(1, 8, 1, d.subject); put(1, 9, 1, d.reference);
    put(2, 1, 0, d.question); put(3, 1, 0, d.reason); put(4, 1, 0, d.proposed); put(5, 1, 0, d.attachments);
    setOpts(doc, cell(6, 0, 1), [['None', d.cost_effect === 'None'], ['Possible', d.cost_effect === 'Possible'], [`Yes: £${d.cost_effect === 'Yes' && d.cost ? d.cost : ''}`, d.cost_effect === 'Yes']]);
    setOpts(doc, cell(6, 1, 1), [['None', d.programme_effect === 'None'], ['Possible', d.programme_effect === 'Possible'], [`Yes: ${d.programme_effect === 'Yes' && d.days ? d.days : '     '} working days`, d.programme_effect === 'Yes']]);
    put(6, 2, 1, d.signed); put(6, 3, 1, d.raised_uk);
    let xml = new XMLSerializer().serializeToString(doc);
    if (!/^<\?xml/.test(xml)) xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}`;
    f.data = enc.encode(xml);
    return zip(files);
  }
  // like setCell but keeps the cell's own text size (the RFI form is already sized for typing)
  function setCellKeep(doc, tc, text) {
    const ps = kids(tc, 'p'); const p = ps[0]; ps.slice(1).forEach((x) => tc.removeChild(x));
    const pPr = kids(p, 'pPr')[0]; const firstRun = kids(p, 'r')[0];
    const rPr = (firstRun && kids(firstRun, 'rPr')[0]) || (pPr && kids(pPr, 'rPr')[0]);
    Array.from(p.childNodes).forEach((n) => { if (n !== pPr) p.removeChild(n); });
    const lines = String(text === undefined || text === null ? '' : text).split(/\r?\n/);
    if (lines.length === 1 && lines[0] === '') return;
    const r = doc.createElementNS(W, 'w:r');
    if (rPr) { const c = rPr.cloneNode(true); ['b', 'bCs', 'i', 'iCs', 'color'].forEach((k) => kids(c, k).forEach((x) => c.removeChild(x))); r.appendChild(c); } // entries are plain text, not the form's placeholder styling
    lines.forEach((line, i) => { if (i) r.appendChild(doc.createElementNS(W, 'w:br')); const t = doc.createElementNS(W, 'w:t'); t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); t.textContent = line; r.appendChild(t); });
    p.appendChild(r);
  }

  const api = { unzip, zip, fillDiary, fillRfi, crc32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DOCX = api;
})(typeof window !== 'undefined' ? window : globalThis);
