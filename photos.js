/* Site Manager app – photos and large uploads, kept in the phone's IndexedDB (localStorage is too small for pictures).
 * Photos are shrunk on the phone to 1600px on the long side before they are stored, so a day's photos stay a few MB. */
(function (root) {
  'use strict';
  const DB = 'site-manager'; const VER = 1;
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = root.indexedDB.open(DB, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', { keyPath: 'id' }).createIndex('date', 'date');
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
      };
      r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(r.error); };
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode); const st = t.objectStore(store); let out;
      const req = fn(st); if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }

  const pad = (n) => String(n).padStart(2, '0');
  async function resize(file, max) {
    const lim = max || 1600;
    let img;
    try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {
      img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    }
    const w0 = img.width || img.naturalWidth; const h0 = img.height || img.naturalHeight;
    const k = Math.min(1, lim / Math.max(w0, h0));
    const w = Math.round(w0 * k); const h = Math.round(h0 * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.8));
    return { buf: await blob.arrayBuffer(), w, h };
  }

  const PH = {
    resize,
    // add a picture to a day's diary
    async add(date, file) {
      const r = await resize(file);
      const when = file.lastModified ? new Date(file.lastModified) : new Date();
      const rec = { id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, date, at: `${pad(when.getHours())}:${pad(when.getMinutes())}`,
        caption: '', w: r.w, h: r.h, buf: r.buf, added: Date.now() };
      await tx('photos', 'readwrite', (st) => st.put(rec));
      return rec;
    },
    async list(date) {
      const all = await tx('photos', 'readonly', (st) => st.index('date').getAll(date));
      return (all || []).sort((a, b) => (a.at || '').localeCompare(b.at || '') || a.added - b.added);
    },
    async count(date) { return (await tx('photos', 'readonly', (st) => st.index('date').count(date))) || 0; },
    async update(id, changes) {
      const rec = await tx('photos', 'readonly', (st) => st.get(id)); if (!rec) return;
      await tx('photos', 'readwrite', (st) => st.put({ ...rec, ...changes }));
    },
    remove(id) { return tx('photos', 'readwrite', (st) => st.delete(id)); },
    // tidy: drop photos older than keepDays once their diary has been sent
    async prune(keepDays, sentDates) {
      const cut = Date.now() - keepDays * 864e5;
      const all = await tx('photos', 'readonly', (st) => st.getAll());
      for (const p of all || []) if (p.added < cut && (sentDates || []).includes(p.date)) await PH.remove(p.id);
    },
    // big queued uploads
    putBlob(key, val) { return tx('blobs', 'readwrite', (st) => st.put(val, key)); },
    getBlob(key) { return tx('blobs', 'readonly', (st) => st.get(key)); },
    delBlob(key) { return tx('blobs', 'readwrite', (st) => st.delete(key)); },
  };
  root.PH = PH;
})(typeof window !== 'undefined' ? window : globalThis);
