/* Site Manager app – data store: cached copy of the Database, an outbox of changes made offline, and sync with the Database API. */
(function (root) {
  'use strict';
  const L = root.L || (typeof require !== 'undefined' ? require('./logic.js') : null);
  const K = { cfg: 'sm.cfg', data: 'sm.data', outbox: 'sm.outbox', seq: 'sm.seq' };
  const ls = () => root.localStorage;
  const get = (k, d) => { try { const v = ls().getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const put = (k, v) => ls().setItem(k, JSON.stringify(v));
  const ID_KEY = { RFIs: 'rfi_id', NCRs: 'ncr_id', Diary: 'diary_id', TimeLog: 'event_id', Gaps: 'gap_id', Files: 'file_id', Jobs: 'job_code', People: 'party_id' };
  // Tables where the app picks the number itself (CH-RFI-###, CH-NCR-###). TimeLog and Gaps are numbered by the API.
  const NUMBERED = { RFIs: { prefix: (job) => `${job}-RFI-`, width: 3 }, NCRs: { prefix: (job) => `${job}-NCR-`, width: 3 } };

  const S = {
    by: 'Jack',
    cfg() { return get(K.cfg, null); },
    setCfg(url, key) { put(K.cfg, { url: String(url).trim(), key: String(key).trim() }); },
    clearCfg() { ls().removeItem(K.cfg); },
    raw() { return get(K.data, { tables: {}, fetchedAt: null }); },
    outbox() { return get(K.outbox, []); },
    idKey(t, rows) { return ID_KEY[t] || (rows && rows[0] ? Object.keys(rows[0])[0] : 'id'); },
    tempId() { const n = (get(K.seq, 0) || 0) + 1; put(K.seq, n); return `tmp-${Date.now().toString(36)}-${n}`; },

    // The Database as it stands on this phone: the last copy from Drive with any unsent changes laid over it.
    view() {
      const raw = this.raw();
      const t = {};
      Object.keys(raw.tables || {}).forEach((k) => { t[k] = (raw.tables[k] || []).map((r) => ({ ...r })); });
      this.outbox().forEach((o) => {
        const rows = (t[o.table] = t[o.table] || []);
        const key = this.idKey(o.table, rows);
        if (o.action === 'append') rows.push({ ...o.row, [key]: o.row[key] || o.tempId, _pending: true });
        if (o.action === 'update') {
          const r = rows.find((x) => String(x[key]) === String(o.id));
          if (r) { Object.assign(r, o.changes); r._pending = true; }
        }
      });
      return { tables: t, fetchedAt: raw.fetchedAt, pending: this.outbox().length };
    },

    nextNumber(table, job) {
      const spec = NUMBERED[table]; const v = this.view().tables[table] || [];
      return L.nextId(v.map((r) => r[ID_KEY[table]]), spec.prefix(job || 'CH'), spec.width);
    },

    append(table, row, reason) {
      const o = { qid: this.tempId(), action: 'append', table, row: { ...row }, reason: reason || '' };
      const key = ID_KEY[table];
      if (!o.row[key]) o.tempId = this.tempId();
      const box = this.outbox(); box.push(o); put(K.outbox, box);
      return o.row[key] || o.tempId;
    },
    // any other Database call (e.g. saving a file to Drive), sent in order with everything else
    // Big bodies (Word copies with photos, photo files) wait in IndexedDB, not localStorage, which only holds about 5 MB.
    async queueCall(body, reason) {
      const qid = this.tempId(); const big = JSON.stringify(body).length > 200000 && root.PH;
      if (big) await root.PH.putBlob(qid, body);
      const box = this.outbox(); box.push(big ? { qid, action: 'call', table: body.action, bodyRef: qid, reason: reason || '' } : { qid, action: 'call', table: body.action, body, reason: reason || '' }); put(K.outbox, box);
    },
    // drop queued uploads that belong to a record (e.g. a deleted practice RFI's Word copy)
    dropCalls(recordId) {
      const keep = []; const gone = [];
      this.outbox().forEach((o) => { const hit = o.action === 'call' && ((o.body && o.body.record_id === recordId) || String(o.reason || '').includes(recordId)); (hit ? gone : keep).push(o); });
      put(K.outbox, keep);
      gone.forEach((o) => { if (o.bodyRef && root.PH) root.PH.delBlob(o.bodyRef).catch(() => {}); });
      return gone.length;
    },
    update(table, id, changes, reason) {
      const box = this.outbox();
      // Still waiting to go? Fold the change into the queued append rather than sending two writes.
      const queued = box.find((o) => o.action === 'append' && o.table === table && (o.tempId === id || o.row[ID_KEY[table]] === id));
      if (queued) Object.assign(queued.row, changes);
      else box.push({ qid: this.tempId(), action: 'update', table, id, changes: { ...changes }, reason: reason || '' });
      put(K.outbox, box);
    },

    async call(body) {
      const c = this.cfg(); if (!c) throw new Error('not set up');
      const res = await root.fetch(c.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, token: c.key, by: this.by }) });
      if (!res.ok) throw new Error(`server said ${res.status}`);
      const j = await res.json();
      if (!j.ok) { const e = new Error(j.error || 'failed'); e.server = true; throw e; }
      return j.result;
    },

    async pull() {
      const tables = await this.call({ action: 'readAll' });
      put(K.data, { tables, fetchedAt: new Date().toISOString() });
      return tables;
    },

    // Send queued changes one at a time, oldest first. Anything that fails stays queued (unless the Database rejects it outright).
    async flush() {
      let box = this.outbox();
      if (!box.length) return { sent: 0, failed: [] };
      const fresh = (await this.pull()) || {};
      const idMap = {}; const failed = []; let sent = 0;
      while (box.length) {
        const o = box[0];
        try {
          if (o.action === 'append') {
            const spec = NUMBERED[o.table]; const key = ID_KEY[o.table];
            if (spec && o.row[key]) {
              const ids = (fresh[o.table] || []).map((r) => r[key]);
              if (ids.includes(o.row[key])) { // someone else took this number while you were offline
                const old = o.row[key];
                o.row[key] = L.nextId(ids, spec.prefix(o.row.job_code || 'CH'), spec.width);
                o.row.notes = `${o.row.notes ? `${o.row.notes} ` : ''}(Renumbered from ${old} when synced.)`.trim();
                idMap[old] = o.row[key];
              }
            }
            const r = await this.call({ action: 'append', table: o.table, row: o.row, reason: o.reason });
            if (o.tempId) idMap[o.tempId] = r.id;
            (fresh[o.table] = fresh[o.table] || []).push({ ...o.row, [key || 'id']: r.id });
          } else if (o.action === 'call') {
            const body = o.bodyRef ? await root.PH.getBlob(o.bodyRef) : o.body;
            if (!body) { const e = new Error('the file waiting to send was lost from this phone'); e.server = true; throw e; }
            await this.call(body);
            if (o.bodyRef) await root.PH.delBlob(o.bodyRef);
          } else {
            const id = idMap[o.id] || o.id;
            await this.call({ action: 'update', table: o.table, id, changes: o.changes, reason: o.reason });
          }
          sent += 1;
        } catch (e) {
          if (!e.server) throw Object.assign(e, { sent });
          failed.push({ op: o, error: e.message });
          const bad = get('sm.failed', []); bad.push({ op: o, error: e.message, at: new Date().toISOString() }); put('sm.failed', bad);
        }
        box = this.outbox().slice(1);
        // later queued changes pointing at a temporary id now point at the real one
        box.forEach((q) => { if (q.action === 'update' && idMap[q.id]) q.id = idMap[q.id]; });
        put(K.outbox, box);
      }
      await this.pull();
      return { sent, failed };
    },

    async sync() {
      if (this.outbox().length) return this.flush();
      await this.pull();
      return { sent: 0, failed: [] };
    },
    failedOps() { return get('sm.failed', []); },
    clearFailed() { put('sm.failed', []); },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = S; else root.S = S;
})(typeof window !== 'undefined' ? window : globalThis);
