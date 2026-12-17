// The Gaffer — player portraits from the players themselves.
// Every portrait in the game (squad cards, lists, the Lineup, the market, profiles) is first drawn
// as a small picture from the player's look (portraitSVG in index.html), then replaced by a render of
// his own 3D athlete: the same face, skin, eyes, hair and beard as on the pitch and in the Player
// Studio, in his club's shirt, head and shoulders from a three-quarter angle in soft light
// (renderPortrait in match3d.js). No photographs of anyone are used.
// Renders are made one at a time when the browser is idle, kept in memory and in IndexedDB (keyed by
// everything that changes how he looks, so a new look from the Studio makes a new portrait), and
// shared by every element showing the same player. Off when the close-up bodies are switched off
// (Settings), without WebGL, or with the classic figures; the drawn portrait then stays.
(function () {
  const VERSION = 'p6';                    // bump when the portrait's framing or lighting changes (p2: 2026-12-02 studio headshot; p3: 2026-12-17 baked skin depth; p4: 2026-12-17 photo finish, clean neck, clear lips; p5: 2026-12-17 hair strands, full dreadlocks, closed collar; p6: 2026-12-17 photographic identities)
  const DB = 'gaffer-portraits', STORE = 'img', KEEP = 800;
  const want = new Map();                  // key → { look, kit, gk } for the portraits on screen
  const urls = new Map();                  // key → object URL, made this session
  const queue = [], queued = new Set();
  const background = [], inBackground = new Set();   // made when nothing on screen is waiting (prewarm)
  let busy = false, mod = null, failed = 0, observer = null, dbp = null;
  let enabledFn = () => (typeof window.portraits3d === 'function' ? window.portraits3d() : true);   // the game's setting (index.html)

  // FNV-1a over a string: a short, stable key.
  function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }
  // Portrait style (Settings): the dark studio or the light headshot backdrop; part of the key.
  const styleOf = () => (typeof window.portraitStyle === 'function' ? window.portraitStyle() : 'studio');
  function keyFor(look, kit, gk) { const st = styleOf(); return VERSION + '-' + (st === 'studio' ? '' : st + '-') + hash(JSON.stringify([look, kit, !!gk])); }
  function register(look, kit, gk) { const k = keyFor(look, kit, gk); if (!want.has(k)) want.set(k, { look, kit, gk: !!gk, style: styleOf() }); return k; }

  function db() {
    if (dbp) return dbp;
    dbp = new Promise(res => {
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
        r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
    return dbp;
  }
  async function idbGet(k) { const d = await db(); if (!d) return null; return new Promise(res => { try { const q = d.transaction(STORE).objectStore(STORE).get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }); }
  async function idbPut(k, blob) {
    const d = await db(); if (!d) return;
    try {
      const tx = d.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
      st.put({ blob, t: Date.now() }, k);
      // Keep the store small: the oldest go when there are too many.
      const c = st.count(); c.onsuccess = () => { if (c.result <= KEEP) return; const all = st.openCursor(); const rows = []; all.onsuccess = () => { const cur = all.result; if (cur) { rows.push([cur.key, cur.value.t || 0]); cur.continue(); } else rows.sort((a, b) => a[1] - b[1]).slice(0, rows.length - KEEP).forEach(([key]) => st.delete(key)); }; };
    } catch (e) { /* not kept: made again next time */ }
  }

  function show(k) {
    const url = urls.get(k); if (!url) return;
    document.querySelectorAll(`.pt[data-pk="${k}"]`).forEach(el => {
      if (el.dataset.done === '1') return;
      const img = new Image(); img.alt = ''; img.decoding = 'async'; img.src = url; img.className = 'pt3';
      img.onload = () => { el.textContent = ''; el.appendChild(img); el.dataset.done = '1'; el.classList.add('pt-3d'); };
    });
  }
  async function pump() {
    if (busy) return;
    busy = true;
    try {
      while (queue.length || background.length) {
        if (!enabledFn() || failed > 3) { queue.length = 0; queued.clear(); background.length = 0; inBackground.clear(); break; }
        const bg = !queue.length;
        const k = bg ? background.shift() : queue.shift(); (bg ? inBackground : queued).delete(k);
        if (urls.has(k)) { show(k); continue; }
        if (!bg && !document.querySelector(`.pt[data-pk="${k}"]`)) continue;   // no longer on screen
        const saved = await idbGet(k);
        if (saved && saved.blob) { urls.set(k, URL.createObjectURL(saved.blob)); show(k); continue; }
        const w = want.get(k); if (!w) continue;
        await idle();
        // A photographic identity (src/identity): his own photo, in his club's shirt. If it cannot be
        // loaded he gets the 3D render below, as every other player does.
        if (w.look && w.look.identity && w.look.identity.portrait) {
          const blob = await photoPortrait(w.look.identity, w.kit, w.gk).catch(e => { console.warn('identity portrait unavailable', e && e.message); return null; });
          if (blob) { urls.set(k, URL.createObjectURL(blob)); show(k); idbPut(k, blob); continue; }
        }
        try {
          mod = mod || await import('./match3d.js');
          const blob = await mod.renderPortrait(w.look, { kit: w.kit, gk: w.gk, style: w.style });
          if (!blob) { failed++; continue; }
          urls.set(k, URL.createObjectURL(blob)); show(k); idbPut(k, blob);
        } catch (e) { failed++; console.warn('portrait unavailable', e && e.message); }
      }
    } finally { busy = false; }
  }
  // The identity's portrait photo with the shirt recoloured to his club's (the shading of the cloth
  // kept): the photo's shirt is masked by a grey map made with it (shirtMask).
  const pageBase = () => new URL('.', (typeof document !== 'undefined' && document && document.baseURI) || location.href);
  async function loadBitmap(path) {
    const r = await fetch(new URL(path, pageBase())); if (!r.ok) throw new Error('missing ' + path);
    return createImageBitmap(await r.blob());
  }
  async function photoPortrait(id, kit, gk, size = 256) {
    const img = await loadBitmap(id.portrait);
    const mask = id.shirtMask ? await loadBitmap(id.shirtMask).catch(() => null) : null;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, size, size);
    const col = (gk ? (kit && kit.gk) || '#f2d21f' : (kit && kit.shirt)) || null;
    if (mask && col && /^#[0-9a-f]{6}$/i.test(col)) {
      const mc = document.createElement('canvas'); mc.width = mc.height = size;
      const mg = mc.getContext('2d', { willReadFrequently: true }); mg.drawImage(mask, 0, 0, size, size);
      const P = g.getImageData(0, 0, size, size), M = mg.getImageData(0, 0, size, size).data, d = P.data;
      const tr = parseInt(col.slice(1, 3), 16) / 255, tg = parseInt(col.slice(3, 5), 16) / 255, tb = parseInt(col.slice(5, 7), 16) / 255;
      let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) if (M[i] > 200) { sum += (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255; n++; }
      const mean = n ? sum / n : 0.5;
      for (let i = 0; i < d.length; i += 4) {
        const a = M[i] / 255; if (a <= 0) continue;
        const l = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255 / mean * 0.92;
        d[i] = d[i] * (1 - a) + Math.min(255, tr * l * 255) * a; d[i + 1] = d[i + 1] * (1 - a) + Math.min(255, tg * l * 255) * a; d[i + 2] = d[i + 2] * (1 - a) + Math.min(255, tb * l * 255) * a;
      }
      g.putImageData(P, 0, 0);
    }
    return new Promise(res => c.toBlob(b => res(b), 'image/webp', 0.9));
  }
  const idle = () => new Promise(r => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => r(), { timeout: 600 }) : setTimeout(r, 30)));

  // Finds portraits that can be upgraded, the ones already made first. Only portraits in view (or
  // just below it) are queued, so a long list renders as it is scrolled, not all at once.
  function visible(el) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;                                   // hidden (closed window, other tab)
    const H = (window.innerHeight || 800) * 1.6, W = window.innerWidth || 1200;
    return r.bottom > -200 && r.top < H && r.right > -50 && r.left < W + 50;
  }
  function scan(root) {
    if (!enabledFn()) return;
    const els = (root || document).querySelectorAll ? (root || document).querySelectorAll('.pt[data-pk]:not([data-done="1"])') : [];
    for (const el of els) {
      const k = el.dataset.pk;
      if (urls.has(k)) { show(k); continue; }
      if (!queued.has(k) && want.has(k) && visible(el)) { queued.add(k); queue.push(k); }
    }
    if (queue.length) pump();
  }
  // Portraits worth having before they are needed (the manager's own squad): made, one at a time,
  // only when nothing on screen is waiting, and kept in the cache.
  function prewarm(items) {
    if (!enabledFn() || !Array.isArray(items)) return 0;
    let n = 0;
    for (const it of items.slice(0, 40)) {
      if (!it || !it.look) continue;
      const k = register(it.look, it.kit || {}, it.gk);
      if (urls.has(k) || queued.has(k) || inBackground.has(k)) continue;
      inBackground.add(k); background.push(k); n++;
    }
    if (n) setTimeout(pump, 1500);
    return n;
  }
  let pending = 0;
  function watch() {
    if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
    const later = () => { if (pending) return; pending = requestAnimationFrame(() => { pending = 0; scan(document); }); };
    observer = new MutationObserver(later);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('scroll', later, { capture: true, passive: true });   // lists and windows that scroll
    window.addEventListener('resize', later, { passive: true });
    scan(document);
  }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch(); }

  function state() { return { made: urls.size, queued: queue.length, background: background.length, busy, failed, wanted: want.size, enabled: enabledFn() }; }
  // forget(): a setting changed (portraits back to drawn ones) — the made ones stay cached for later.
  function setEnabled(fn) { enabledFn = typeof fn === 'function' ? fn : () => !!fn; if (enabledFn()) scan(document); }
  window.GafferPortraits = { register, keyFor, scan, prewarm, state, setEnabled, version: VERSION };
})();
