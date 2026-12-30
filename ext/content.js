// Runs in the page (isolated world). Never modifies the app: only scroll positions (restored). UI is in a closed shadow DOM.
(() => {
  if (window.__fpc) window.__fpc.cleanup();
  const F = (window.__fpc = {});
  let hidden = new Map(), host, root, layer, pill, blk, cur, regions = [], statics = [], selected = new Set(), sel = [], origs = [];
  const send = m => { try { chrome.runtime.sendMessage(m); } catch (e) {} };
  const raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const se = () => document.scrollingElement || document.documentElement;
  const getTop = r => (r.win ? se().scrollTop : r.el.scrollTop);
  const getTotal = r => (r.win ? se().scrollHeight : r.el.scrollHeight);
  const getView = r => (r.win ? innerHeight : r.el.clientHeight);
  const setTop = (r, t) => (r.win ? window.scrollTo({ top: t, behavior: 'instant' }) : r.el.scrollTo({ top: t, behavior: 'instant' }));

  function measure(r) {
    if (r.win) return Object.assign(r, { x: 0, y: 0, w: document.documentElement.clientWidth, h: innerHeight });
    const e = r.el, b = e.getBoundingClientRect();
    const x = Math.max(0, b.left + e.clientLeft), y = Math.max(0, b.top + e.clientTop);
    return Object.assign(r, { x, y, w: Math.min(innerWidth, b.left + e.clientLeft + e.clientWidth) - x, h: Math.min(innerHeight, b.top + e.clientTop + e.clientHeight) - y });
  }

  // ---------- understanding the layout ----------
  // 1) is the scroller really visible to the user (not an invisible/overlay layer)?
  function visibleHit(r) {
    let ok = 0;
    for (const [fx, fy] of [[.5, .5], [.25, .25], [.75, .25], [.25, .75], [.75, .75]]) {
      const h = document.elementFromPoint(r.x + r.w * fx, r.y + r.h * fy);
      if (h && (h === r.el || r.el.contains(h))) ok++;
    }
    return ok >= 3;
  }
  // 2) does scrolling it really move visible content? (scroll 1 step, measure, put back - synchronous, never painted)
  function moves(r) {
    const e = r.el, max = e.scrollHeight - e.clientHeight; if (max <= 0) return false;
    const kids = [...e.querySelectorAll('*')].filter(c => {
      const b = c.getBoundingClientRect();
      return b.width > 20 && b.height > 8 && b.bottom > r.y && b.top < r.y + r.h && b.right > r.x && b.left < r.x + r.w;
    }).slice(0, 40);
    if (kids.length < 2) return false;
    const before = kids.map(c => c.getBoundingClientRect().top), orig = e.scrollTop;
    const d = orig < max - 1 ? Math.min(120, max - orig) : -Math.min(120, orig);
    e.scrollTop = orig + d;
    const actual = e.scrollTop - orig;
    let moved = 0;
    if (actual !== 0) kids.forEach((c, i) => { if (Math.abs(before[i] - c.getBoundingClientRect().top - actual) < 2) moved++; });
    e.scrollTop = orig;
    return actual !== 0 && moved >= Math.max(2, kids.length * 0.3);
  }
  function findScrollers() {
    const out = [], root_ = se();
    if (root_.scrollHeight > innerHeight + 5) out.push(measure({ win: true, el: root_ }));
    document.querySelectorAll('*').forEach(e => {
      if (e === root_ || e === document.documentElement) return;
      const s = getComputedStyle(e);
      if (!/(auto|scroll|overlay)/.test(s.overflowY) || s.visibility === 'hidden' || s.pointerEvents === 'none' || +s.opacity < 0.05) return;
      if (e.scrollHeight <= e.clientHeight + 5 || e.clientHeight < 80 || e.clientWidth < 120) return;
      const r = measure({ win: false, el: e });
      if (r.w < 120 || r.h < 80) return;
      if (!visibleHit(r) || !moves(r)) return;
      out.push(r);
    });
    if (!out.length) out.push(measure({ win: true, el: root_ }));
    out.sort((a, b) => a.x - b.x || a.y - b.y);
    out.forEach((r, i) => (r.label = r.win ? 'Whole page' : 'Area ' + (i + 1)));
    return out;
  }
  // 3) fixed / sticky parts that stay in place
  const stuckInfo = (e, W, H) => {
    const st = getComputedStyle(e);
    if ((st.position !== 'fixed' && st.position !== 'sticky') || st.visibility === 'hidden' || st.display === 'none') return null;
    const b = e.getBoundingClientRect();
    if (b.width >= W * 0.6 && b.height >= 8 && b.height <= H * 0.35) {
      if (b.top <= 2 && b.bottom > 0) return { kind: 'top', b };
      if (b.bottom >= H - 2 && b.top < H) return { kind: 'bottom', b };
    }
    if (b.height >= H * 0.6 && b.width <= W * 0.4 && b.width >= 20) {
      if (b.left <= 2 && b.right > 0) return { kind: 'left', b };
      if (b.right >= W - 2 && b.left < W) return { kind: 'right', b };
    }
    return null;
  };
  function findStatics() {
    const W = document.documentElement.clientWidth, H = innerHeight, out = [];
    document.querySelectorAll('body *').forEach(e => {
      const s = stuckInfo(e, W, H); if (!s) return;
      out.push({ x: Math.max(0, s.b.left), y: Math.max(0, s.b.top), w: Math.min(W, s.b.right) - Math.max(0, s.b.left), h: Math.min(H, s.b.bottom) - Math.max(0, s.b.top), label: { top: 'Fixed top bar', bottom: 'Fixed bottom bar', left: 'Fixed left bar', right: 'Fixed right bar' }[s.kind] });
    });
    return out;
  }
  // ---------- default selection ----------
  function overlap(a, b) {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0;
  }
  function defaultSel() {
    if (regions[0].win) return new Set([0]);
    const vArea = innerWidth * innerHeight;
    let chosen = [];
    [...regions.keys()].sort((a, b) => regions[b].w * regions[b].h - regions[a].w * regions[a].h).forEach(i => {
      const c = regions[i]; if (c.w * c.h < vArea * 0.1) return;
      let skip = false;
      for (const s of [...chosen]) {
        const o = regions[s]; if (overlap(c, o) < 0.4) continue;
        const cWins = o.el.contains(c.el) ? false : c.el.contains(o.el) ? true : c.w * c.h < o.w * o.h; // nested: outer wins; overlay-like: smaller wins
        if (cWins) chosen = chosen.filter(x => x !== s); else skip = true;
      }
      if (!skip) chosen.push(i);
    });
    return new Set(chosen);
  }

  // ---------- UI ----------
  const CSS = `*{box-sizing:border-box;font-family:system-ui,Segoe UI,sans-serif}
  #blk{position:fixed;inset:0;cursor:progress;display:none;pointer-events:auto}
  .box{position:fixed;border:2px solid #4da3ff;background:rgba(77,163,255,.10);border-radius:4px;pointer-events:auto;cursor:pointer;overflow:hidden}
  .box:hover{background:rgba(77,163,255,.22)}
  .box.on{border-color:#34d058;background:rgba(52,208,88,.16)}
  .st{position:fixed;border:2px dashed #ff9800;background:repeating-linear-gradient(45deg,rgba(255,152,0,.13),rgba(255,152,0,.13) 8px,transparent 8px,transparent 16px);pointer-events:none;overflow:hidden}
  .tag{position:absolute;left:8px;top:8px;background:#202124;color:#fff;font-size:12px;padding:3px 9px;border-radius:999px;z-index:2;white-space:nowrap}
  .st .tag{background:#e65100}
  .cap{pointer-events:none;border-color:#34d058;background:transparent;cursor:default}
  .fill{position:absolute;left:0;top:0;right:0;background:rgba(52,208,88,.14);transition:height .35s}
  .scan{position:absolute;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,#34d058,transparent);box-shadow:0 0 14px 3px #34d058aa;transition:top .35s}
  .flash{position:absolute;inset:0;background:#fff;animation:fl .5s ease-out forwards}
  @keyframes fl{from{opacity:.6}to{opacity:0}}
  #pill{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);display:flex;flex-direction:column;gap:8px;align-items:center;background:#202124;color:#fff;padding:12px 18px;border-radius:16px;font-size:13px;box-shadow:0 6px 28px #0008;pointer-events:auto;z-index:2;max-width:92vw}
  .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center}
  .sub{font-size:12px;color:#bdc1c6}.g{color:#5bd778}.o{color:#ffa94d}
  button{border:0;border-radius:999px;padding:7px 16px;font-size:13px;cursor:pointer;background:#1a73e8;color:#fff}
  button:disabled{opacity:.4;cursor:default}button.ghost{background:#3c4043}
  #cur{position:fixed;inset:0;background:#17181a;display:none;align-items:center;justify-content:center;pointer-events:auto;cursor:progress;z-index:3;animation:cin .18s ease-out}
  @keyframes cin{from{opacity:0}to{opacity:1}}
  #cur .cc{width:min(340px,80vw);text-align:center;color:#fff}
  #cur .cs{width:30px;height:30px;margin:0 auto 18px;border:3px solid #ffffff30;border-top-color:#34d058;border-radius:50%;animation:cspin .9s linear infinite}
  @keyframes cspin{to{transform:rotate(360deg)}}
  #cur #ct{font-size:15px;margin-bottom:12px}
  #cur .pb{height:6px;background:#3c4043;border-radius:3px;overflow:hidden}
  #cur #cf{display:block;height:100%;width:0;background:#34d058;transition:width .35s}
  #cur .cn{margin-top:14px;font-size:12px;color:#9aa0a6}`;

  function mount() {
    host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${CSS}</style><div id="blk"></div><div id="layer"></div><div id="pill"></div><div id="cur"><div class="cc"><div class="cs"></div><div id="ct">Preparing…</div><div class="pb"><i id="cf"></i></div><div class="cn">Keep this tab open – the page returns to normal when done.</div></div></div>`;
    layer = root.getElementById('layer'); pill = root.getElementById('pill'); blk = root.getElementById('blk'); cur = root.getElementById('cur');
    blk.addEventListener('wheel', e => e.preventDefault(), { passive: false });
    blk.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    document.documentElement.appendChild(host);
    window.addEventListener('keydown', onKey, true);
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); send({ type: sel.length ? 'stop' : 'cancel' }); }
    else if (e.key === 'Enter' && !sel.length && selected.size) { e.stopPropagation(); e.preventDefault(); start(); }
  }
  const start = () => send({ type: 'start', ids: [...selected].sort((a, b) => a - b) });
  const place = (d, r) => Object.assign(d.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  function addStatic(r, label) {
    const d = document.createElement('div'); d.className = 'st'; place(d, r);
    d.innerHTML = `<span class="tag">🔒 ${label} · kept once</span>`; layer.appendChild(d);
  }
  function renderPicker() {
    layer.innerHTML = '';
    const ids = [...selected];
    let minY = 0, maxB = innerHeight;
    if (ids.length) {
      minY = Math.min(...ids.map(i => regions[i].y)); maxB = Math.max(...ids.map(i => regions[i].y + regions[i].h));
      if (minY > 16) addStatic({ x: 0, y: 0, w: innerWidth, h: minY }, 'Header · stays put');
      if (innerHeight - maxB > 16) addStatic({ x: 0, y: maxB, w: innerWidth, h: innerHeight - maxB }, 'Footer · stays put');
    }
    statics.forEach(s => { if (s.y + s.h > minY + 2 && s.y < maxB - 2) addStatic(s, s.label); });
    [...regions.keys()].sort((a, b) => regions[b].w * regions[b].h - regions[a].w * regions[a].h).forEach(i => {
      const r = regions[i], d = document.createElement('div'), tall = getTotal(r), frames = Math.ceil(tall / r.h);
      d.className = 'box' + (selected.has(i) ? ' on' : ''); place(d, r);
      d.innerHTML = `<span class="tag">${selected.has(i) ? '✓ ' : ''}${r.label} · scrolls · ${Math.round(tall)}px${frames > 60 ? ' ⚠ very long' : ''}</span>`;
      d.onclick = () => { selected.has(i) ? selected.delete(i) : selected.add(i); renderPicker(); };
      layer.appendChild(d);
    });
    pill.innerHTML = `<div class="row"><b>Choose what to capture</b><span class="sub"><span class="g">■ green/blue = scrolls (click to toggle)</span> &nbsp; <span class="o">▨ orange = stays put</span></span></div>
      <div class="row"><button id="go" ${selected.size ? '' : 'disabled'}>Capture ${selected.size || ''}</button><button class="ghost" id="x">Cancel</button></div>`;
    pill.querySelector('#go').onclick = start;
    pill.querySelector('#x').onclick = () => send({ type: 'cancel' });
  }

  F.pick = () => { regions = findScrollers(); statics = findStatics(); selected = defaultSel(); mount(); renderPicker(); };

  F.info = () => {
    sel.forEach(measure);
    return {
      vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, bg: pageBg(),
      regions: sel.map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h, view: getView(r), total: getTotal(r) }))
    };
  };
  F.begin = ids => {
    sel = ids.map(i => measure(regions[i]));
    origs = sel.map(getTop);
    layer.innerHTML = ''; blk.style.display = 'block'; pill.style.display = 'none'; cur.style.display = 'flex'; // curtain hides all zoom/resize/scroll flicker // controls live in a separate window
    F.progress({ tops: sel.map(() => 0), totals: sel.map(getTotal), flash: false });
    return F.info();
  };
  function pageBg() {
    for (const e of [document.body, document.documentElement]) {
      const c = getComputedStyle(e).backgroundColor;
      if (c && !/rgba\(.*, 0\)|transparent/.test(c)) return c;
    }
    return '#ffffff';
  }
  F.progress = ({ tops, totals }) => {
    const p = sel.length ? sel.reduce((a, r, k) => a + Math.min(1, (tops[k] + r.h) / totals[k]), 0) / sel.length : 0, pct = Math.round(p * 100);
    root.getElementById('cf').style.width = pct + '%';
    root.getElementById('ct').textContent = `Capturing page… ${pct}%`;
  };
  F.stepAll = async targets => {
    targets.forEach(([k, t]) => setTop(sel[k], t));
    await sleep(700); await raf2();
    return targets.map(([k]) => ({ k, top: getTop(sel[k]), total: getTotal(sel[k]) }));
  };
  F.hide = async () => { host.style.visibility = 'hidden'; await raf2(); };
  F.show = p => { host.style.visibility = 'visible'; F.progress({ ...p, flash: true }); };
  // ---------- overlays ----------
  // An overlay is a positioned element that stays still while the content under it scrolls (header, query box,
  // "scroll to bottom" button, sticky heading...). Upper ones are kept only in the first frame, lower ones only in
  // the last. They are hidden with opacity (children can't override it) and restored when capture ends.
  const OFF = [['opacity', '0'], ['transition', 'none']];
  const hide = e => {
    if (!hidden.has(e)) hidden.set(e, OFF.map(([p]) => [p, e.style.getPropertyValue(p), e.style.getPropertyPriority(p)]));
    OFF.forEach(([p, v]) => e.style.setProperty(p, v, 'important'));
  };
  const restoreHidden = () => {
    const put = (e, [p, v, pr]) => (v ? e.style.setProperty(p, v, pr) : e.style.removeProperty(p));
    hidden.forEach(([opacity], e) => put(e, opacity));
    document.body.offsetHeight; // apply opacity while transitions are still off
    hidden.forEach(([, transition], e) => put(e, transition));
    hidden.clear();
  };
  // scrolls a little, sees which candidates did not move, scrolls back (synchronous, never painted)
  function pinned(r, els) {
    const top = getTop(r), max = getTotal(r) - getView(r);
    const before = els.map(e => e.getBoundingClientRect().top);
    setTop(r, top < max - 1 ? Math.min(top + 60, max) : Math.max(top - 60, 0));
    const d = getTop(r) - top;
    const out = Math.abs(d) < 1 ? [] : els.filter((e, i) => Math.abs(e.getBoundingClientRect().top - before[i]) < Math.abs(d) / 2);
    setTop(r, top);
    return out;
  }
  // screen area of an element including children that stick out of it
  const extent = e => [e, ...e.querySelectorAll('*')].map(n => n.getBoundingClientRect()).filter(b => b.width && b.height)
    .reduce((a, b) => ({ l: Math.min(a.l, b.left), t: Math.min(a.t, b.top), r: Math.max(a.r, b.right), b: Math.max(a.b, b.bottom) }), { l: 1e9, t: 1e9, r: 0, b: 0 });
  // returns, per region, the lower overlays left visible: their height (never cropped) and areas (may be wider than the region)
  F.overlays = () => {
    restoreHidden();
    const cand = [...document.body.querySelectorAll('*')].filter(e => {
      const st = getComputedStyle(e);
      if (st.position === 'static' || st.visibility === 'hidden' || +st.opacity < 0.05) return false;
      const b = e.getBoundingClientRect();
      return b.width >= 8 && b.height >= 8 && !sel.some(r => !r.win && e.contains(r.el));
    });
    return sel.map((r, k) => {
      const inside = cand.filter(e => {
        if (sel.some(o => o !== r && !o.win && o.el.contains(e))) return false; // belongs to another captured area
        const b = e.getBoundingClientRect();
        const w = Math.min(b.right, r.x + r.w) - Math.max(b.left, r.x), h = Math.min(b.bottom, r.y + r.h) - Math.max(b.top, r.y);
        return w > 4 && h > 4 && w * h < r.w * r.h * 0.7; // large layers are backgrounds, not bars
      });
      const atStart = getTop(r) <= 1, atEnd = getTop(r) + getView(r) >= getTotal(r) - 2;
      let keep = 0;
      const boxes = [];
      pinned(r, inside).forEach(e => {
        const b = e.getBoundingClientRect(), lower = b.height < r.h * 0.6 && b.top + b.height / 2 > r.y + r.h / 2;
        if (!(lower ? atEnd : atStart)) hide(e);
        else if (lower) {
          keep = Math.max(keep, Math.min(r.h, r.y + r.h - b.top));
          const a = extent(e), m = 12; // margin for borders and shadows
          const x = Math.max(0, a.l - m), y = Math.max(0, a.t - m);
          boxes.push({ x, y, w: Math.min(innerWidth, a.r + m) - x, h: Math.min(innerHeight, a.b + m) - y });
        }
      });
      return { keep, boxes };
    });
  };
  F.cleanup = () => {
    restoreHidden(); window.removeEventListener('keydown', onKey, true);
    const h = host; host = null; if (!h) return;
    if (cur && cur.style.display === 'flex') { h.style.transition = 'opacity .2s'; h.style.opacity = '0'; setTimeout(() => h.remove(), 240); }   // fade out: page is already back to normal underneath
    else h.remove();
  };
  F.restore = () => { sel.forEach((r, k) => { try { setTop(r, origs[k]); } catch (e) {} }); F.cleanup(); };
})();
