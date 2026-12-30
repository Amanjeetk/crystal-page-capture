const $ = id => document.getElementById(id);
const c = $('c'), ctx = c.getContext('2d'), ov = $('ov'), octx = ov.getContext('2d'), wrap = $('wrap'),
  sel = $('sel'), pkEl = $('pk'), stage = $('stage'), info = $('info'), toastEl = $('toast'), menu = $('menu'),
  colEl = $('col'), widEl = $('wid'), fsEl = $('fs'), blkEl = $('blk'), hintEl = $('hint'), bnEl = $('bn'), lvlEl = $('lvl'),
  shapeBtn = $('shapeBtn'), fillBtn = $('fillBtn');
let tool = 'crop', lastShape = 'rect', dpr = 1, zoom = 1, fitMode = true, undoStack = [], downscaled = false,
  bold = false, filled = false, txt = null, drag = null, pan = null, spaceDown = false, pk = null, pkCache = null;

// ---------- icons ----------
const ICONS = {
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  erase: '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
  box: '<rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor"/>',
  pix: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/><path d="M9 9h6v6H9z" fill="currentColor"/>',
  pick: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="m10 10 2 7 1.5-2.5L16 13z" fill="currentColor"/>',
  pen: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  hl: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  badge: '<circle cx="12" cy="12" r="9"/><path d="M10 9.5 12.2 8v8"/>',
  text: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  line: '<path d="M5 19 19 5"/>',
  arrow: '<path d="M5 19 19 5"/><path d="M9 5h10v10"/>',
  darrow: '<path d="M5 19 19 5"/><path d="M5 12v7h7"/><path d="M12 5h7v7"/>',
  rect: '<rect x="3" y="5" width="18" height="14" rx="1"/>',
  rrect: '<rect x="3" y="5" width="18" height="14" rx="6"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
  tri: '<path d="M12 4 21 20H3z"/>',
  diamond: '<path d="M12 3 21 12 12 21 3 12z"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  fit: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/>',
  zoomin: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6M8 11h6"/>',
  zoomout: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/>'
};
const svg = n => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;
const SHAPES = [['line', 'Line'], ['arrow', 'Arrow'], ['darrow', 'Double arrow'], ['rect', 'Rectangle'], ['rrect', 'Rounded rectangle'], ['ellipse', 'Ellipse'], ['tri', 'Triangle'], ['diamond', 'Diamond'], ['star', 'Star']];
const isShape = t => SHAPES.some(s => s[0] === t);
document.querySelectorAll('[data-icon]').forEach(b => { b.insertAdjacentHTML('afterbegin', svg(b.dataset.icon)); b.setAttribute('aria-label', b.dataset.tip); });
menu.innerHTML = SHAPES.map(([id, name]) => `<button data-s="${id}" data-tip="${name}">${svg(id)}</button>`).join('');

function toast(t, ms = 2200) { toastEl.textContent = t; toastEl.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('show'), ms); }
function idbGet() {
  return new Promise((res, rej) => {
    const rq = indexedDB.open('fpc', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('shots');
    rq.onerror = () => rej(rq.error);
    rq.onsuccess = () => { const g = rq.result.transaction('shots').objectStore('shots').get('latest'); g.onsuccess = () => res(g.result); g.onerror = () => rej(g.error); };
  });
}

// ---------- zoom / layout ----------
const fitZoom = () => Math.min(1, Math.max(0.02, (stage.clientWidth - 48) / c.width));
function layout() {
  if (fitMode) zoom = fitZoom();
  c.style.width = c.width * zoom + 'px';
  if (ov.width !== c.width || ov.height !== c.height) { ov.width = c.width; ov.height = c.height; }
  info.textContent = `${c.width} × ${c.height}px` + (downscaled ? ' · scaled down (page longer than browser canvas limit)' : '');
  $('zl').textContent = Math.round(zoom * 100) + '%';
  updatePk(); syncText();
}
function zoomAt(f, cx, cy) {   // keep the point under (cx,cy) fixed while zooming
  const r = c.getBoundingClientRect(), ix = (cx - r.left) / zoom, iy = (cy - r.top) / zoom;
  fitMode = false; zoom = Math.min(8, Math.max(0.02, zoom * f)); layout();
  const r2 = c.getBoundingClientRect();
  stage.scrollLeft += r2.left + ix * zoom - cx; stage.scrollTop += r2.top + iy * zoom - cy;
}
const stageCenter = () => { const r = stage.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
stage.addEventListener('wheel', e => {
  if (e.ctrlKey && e.shiftKey) { e.preventDefault(); stage.scrollLeft += e.deltaY || e.deltaX; }       // Ctrl+Shift+wheel = left / right
  else if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.002), e.clientX, e.clientY); }   // Ctrl+wheel (and trackpad pinch) = zoom
}, { passive: false });
$('zi').onclick = () => zoomAt(1.25, ...stageCenter());
$('zo').onclick = () => zoomAt(0.8, ...stageCenter());
$('zl').onclick = () => zoomAt(1 / zoom, ...stageCenter());
$('fit').onclick = () => { fitMode = true; layout(); stage.scrollTo(0, stage.scrollTop); };
addEventListener('resize', layout);

async function snapshot() {
  undoStack.push(await createImageBitmap(c));
  const keep = Math.max(1, Math.min(8, Math.floor(400e6 / (c.width * c.height))));   // big images => fewer undo steps (memory)
  while (undoStack.length > keep) undoStack.shift().close();
}
(async () => {
  let rec; try { rec = await idbGet(); } catch (e) {}
  if (!rec) { info.textContent = 'No capture found.'; return; }
  dpr = rec.dpr; downscaled = rec.downscaled;
  const bmp = await createImageBitmap(rec.blob);
  c.width = bmp.width; c.height = bmp.height; ctx.drawImage(bmp, 0, 0); layout();
})();
function undo() {
  const b = undoStack.pop(); if (!b) return toast('Nothing to undo');
  c.width = b.width; c.height = b.height; ctx.drawImage(b, 0, 0); b.close(); pk = null; layout();
}
$('undo').onclick = undo;

// ---------- tools / options ----------
const HINTS = {
  crop: 'Drag a rectangle – the image is cut to it.',
  erase: 'Drag over text – it is painted with the surrounding background.',
  color: 'Drag to cover an area with the chosen colour.',
  pix: 'Drag to pixelate an area.',
  pick: 'Click an element to select it (or drag an area), then remove it. Raise “grouping” to select the whole card / section.',
  pen: 'Drag to draw. Hold Shift for a straight line (snaps to 45°).',
  hl: 'Drag to highlight. Hold Shift for a straight line.',
  shape: 'Drag to draw. Hold Shift for straight lines / perfect squares & circles.',
  badge: 'Click to drop numbered markers (1, 2, 3 …).',
  text: 'Click where the text goes, type (Enter = new line), then click away to place it. Esc cancels.'
};
const RECT_TOOLS = ['crop', 'erase', 'color', 'pix', 'pick'];
const curCursor = () => (spaceDown ? 'grab' : tool === 'text' ? 'text' : 'crosshair');
function setTool(t) {
  if (t !== 'pick') { pk = null; updatePk(); }
  tool = t; if (isShape(t)) { lastShape = t; shapeBtn.innerHTML = svg(t); }
  hintEl.textContent = HINTS[isShape(t) ? 'shape' : t];
  document.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x.dataset.t === t));
  shapeBtn.classList.toggle('on', isShape(t));
  const groups = [t, ...(isShape(t) ? ['shape'] : [])];
  document.querySelectorAll('.o').forEach(o => o.classList.toggle('show', o.dataset.for.split(' ').some(g => groups.includes(g))));
  wrap.style.cursor = curCursor();
}
shapeBtn.innerHTML = svg('rect');
document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => setTool(b.dataset.t));
const closeMenu = () => menu.classList.remove('show');
shapeBtn.onclick = e => {
  e.stopPropagation(); setTool(lastShape);
  const r = shapeBtn.getBoundingClientRect(); menu.style.left = r.left + 'px'; menu.style.top = r.bottom + 6 + 'px'; menu.classList.toggle('show');
};
menu.onclick = e => { const b = e.target.closest('[data-s]'); if (b) { setTool(b.dataset.s); closeMenu(); } };
addEventListener('pointerdown', e => { if (!menu.contains(e.target) && e.target !== shapeBtn && !shapeBtn.contains(e.target)) closeMenu(); });
document.querySelectorAll('.sw').forEach(b => b.onclick = () => { colEl.value = b.dataset.c; syncText(); });
document.querySelectorAll('.sw, #bold').forEach(b => b.addEventListener('mousedown', e => e.preventDefault()));   // keep the text box focused
$('bold').onclick = () => { bold = !bold; $('bold').classList.toggle('on', bold); syncText(); };
fillBtn.onclick = () => { filled = !filled; fillBtn.classList.toggle('on', filled); };
[colEl, fsEl].forEach(x => x.addEventListener('input', syncText));
setTool('crop');

addEventListener('keydown', e => {
  const tag = e.target.tagName;
  if (tag === 'TEXTAREA') {
    if (e.key === 'Escape') { e.preventDefault(); cancelText(); }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitText(); }
    return;
  }
  const typing = tag === 'INPUT' && e.target.type !== 'range', mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (typing) return;
  if (mod && k === 'z') { e.preventDefault(); undo(); }
  else if (mod && (k === '=' || k === '+')) { e.preventDefault(); zoomAt(1.25, ...stageCenter()); }
  else if (mod && k === '-') { e.preventDefault(); zoomAt(0.8, ...stageCenter()); }
  else if (mod && k === '0') { e.preventDefault(); fitMode = true; layout(); }
  else if (mod && k === '1') { e.preventDefault(); zoomAt(1 / zoom, ...stageCenter()); }
  else if (!mod) {
    const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (arrows && e.target.type !== 'range') { e.preventDefault(); const d = e.shiftKey ? 400 : 100; stage.scrollBy(arrows[0] * d, arrows[1] * d); return; }
    if (k === ' ') { e.preventDefault(); if (!spaceDown) { spaceDown = true; wrap.style.cursor = 'grab'; } return; }
    if (k === '+' || k === '=') return zoomAt(1.25, ...stageCenter());
    if (k === '-') return zoomAt(0.8, ...stageCenter());
    if (k === '0') { fitMode = true; return layout(); }
    if (pk && tool === 'pick') {
      if (k === 'enter' || k === 'delete' || k === 'backspace') { e.preventDefault(); return removePk(); }
      if (k === 'escape') { pk = null; return updatePk(); }
    }
    const t = { c: 'crop', e: 'erase', b: 'color', x: 'pix', r: 'pick', p: 'pen', h: 'hl', s: lastShape, n: 'badge', t: 'text' }[k];
    if (t) { e.preventDefault(); setTool(t); }
  }
});
addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; wrap.style.cursor = curCursor(); } });
wrap.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });

// ---------- erase (match surrounding background) ----------
const median = a => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
function lineColors(data, count, depth, rowsAlong) {
  const out = new Float32Array(count * 3), v = [[], [], []];
  for (let n = 0; n < count; n++) {
    v[0].length = v[1].length = v[2].length = 0;
    for (let d = 0; d < depth; d++) { const i = (rowsAlong ? n * depth + d : d * count + n) * 4; v[0].push(data[i]); v[1].push(data[i + 1]); v[2].push(data[i + 2]); }
    for (let ch = 0; ch < 3; ch++) out[n * 3 + ch] = median(v[ch]);
  }
  return out;
}
function smartErase(b) {
  const pad = 2, x = Math.max(0, b.x - pad), y = Math.max(0, b.y - pad);
  const w = Math.min(c.width, b.x + b.w + pad) - x, h = Math.min(c.height, b.y + b.h + pad) - y;
  const tL = Math.min(3, x), tR = Math.min(3, c.width - x - w), tT = Math.min(3, y), tB = Math.min(3, c.height - y - h);
  const cL = tL ? lineColors(ctx.getImageData(x - tL, y, tL, h).data, h, tL, true) : null;
  const cR = tR ? lineColors(ctx.getImageData(x + w, y, tR, h).data, h, tR, true) : null;
  const cT = tT ? lineColors(ctx.getImageData(x, y - tT, w, tT).data, w, tT, false) : null;
  const cB = tB ? lineColors(ctx.getImageData(x, y + h, w, tB).data, w, tB, false) : null;
  const img = ctx.createImageData(w, h), o = img.data;
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    let r = 0, g = 0, bl = 0, sw = 0;
    const add = (cs, i, d) => { const k = 1 / ((d + 1) * (d + 1)); r += cs[i * 3] * k; g += cs[i * 3 + 1] * k; bl += cs[i * 3 + 2] * k; sw += k; };
    if (cL) add(cL, yy, xx); if (cR) add(cR, yy, w - 1 - xx); if (cT) add(cT, xx, yy); if (cB) add(cB, xx, h - 1 - yy);
    const i = (yy * w + xx) * 4;
    if (sw) { o[i] = r / sw; o[i + 1] = g / sw; o[i + 2] = bl / sw; } else { o[i] = o[i + 1] = o[i + 2] = 255; }
    o[i + 3] = 255;
  }
  ctx.putImageData(img, x, y);
}

// ---------- select & remove ----------
function updatePk() {
  if (!pk) { pkEl.style.display = 'none'; return; }
  const k = c.clientWidth / c.width;
  Object.assign(pkEl.style, { display: 'block', left: pk.x * k + 'px', top: pk.y * k + 'px', width: pk.w * k + 'px', height: pk.h * k + 'px' });
}
// Finds the "island" of content around a point: grows a rectangle until a band of `gap` pixels around it is smooth (blank / gradient).
// Small gap => a word or button; bigger gap => the card / section that contains it.
function loadCache(a) {
  const R = 1500, x0 = Math.max(0, Math.floor(a.x - R)), y0 = Math.max(0, Math.floor(a.y - R));
  const x1 = Math.min(c.width, Math.ceil(a.x + R)), y1 = Math.min(c.height, Math.ceil(a.y + R));
  return { a, x0, y0, ww: x1 - x0, hh: y1 - y0, data: ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data };
}
function detect(cache, lvl) {
  const { a, x0, y0, ww, hh, data } = cache, T = 10;
  const g = Math.max(2, Math.round([2, 5, 10, 20, 40, 80][lvl - 1] * dpr)), step = Math.max(2, g >> 2);
  const flat = (xa, xb, ya, yb) => {
    xa = Math.max(0, xa); ya = Math.max(0, ya); xb = Math.min(ww, xb); yb = Math.min(hh, yb);
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      const i = (y * ww + x) * 4;
      if (x > xa) { const j = i - 4; if (Math.abs(data[i] - data[j]) > T || Math.abs(data[i + 1] - data[j + 1]) > T || Math.abs(data[i + 2] - data[j + 2]) > T) return false; }
      if (y > ya) { const j = i - ww * 4; if (Math.abs(data[i] - data[j]) > T || Math.abs(data[i + 1] - data[j + 1]) > T || Math.abs(data[i + 2] - data[j + 2]) > T) return false; }
    }
    return true;
  };
  const ax = Math.min(ww - 1, Math.max(0, Math.round(a.x - x0))), ay = Math.min(hh - 1, Math.max(0, Math.round(a.y - y0)));
  let l = ax, t = ay, r = ax + 1, b = ay + 1;
  for (let it = 0; it < 4000; it++) {
    let ch = false;
    if (l > 0 && !flat(l - g, l, t, b)) { l = Math.max(0, l - step); ch = true; }
    if (r < ww && !flat(r, r + g, t, b)) { r = Math.min(ww, r + step); ch = true; }
    if (t > 0 && !flat(l, r, t - g, t)) { t = Math.max(0, t - step); ch = true; }
    if (b < hh && !flat(l, r, b, b + g)) { b = Math.min(hh, b + step); ch = true; }
    if (!ch) break;
  }
  if (r - l < 4 && b - t < 4) return null;
  const x = Math.max(0, x0 + l - 1), y = Math.max(0, y0 + t - 1);
  return { x, y, w: Math.min(c.width, x0 + r + 1) - x, h: Math.min(c.height, y0 + b + 1) - y };
}
function runDetect() {
  const r = detect(pkCache, +lvlEl.value);
  if (!r) { pk = null; updatePk(); return toast('Nothing to select there – click on text, a button or an image'); }
  pk = r; updatePk();
}
lvlEl.addEventListener('input', () => { if (pkCache && pk && pkCache.a) runDetect(); });
function handlePick(d, p) {
  const moved = Math.hypot(p.x - d.p0.x, p.y - d.p0.y) * zoom;
  if (moved < 6) { pkCache = loadCache(p); runDetect(); }
  else { pkCache = null; const b = box(d.p0, p); pk = b.w > 2 && b.h > 2 ? b : null; updatePk(); }
}
async function removePk() {   // delete the region and pull everything below it up (inside its own column)
  if (!pk) return; const b = { ...pk }; pk = null; updatePk();
  await snapshot();
  const src = undoStack[undoStack.length - 1], W = c.width, H = c.height, below = H - (b.y + b.h);
  if (b.x <= 3 && b.x + b.w >= W - 3) {          // spans the full width => the whole image gets shorter
    if (b.h >= H) { undo(); return toast('That is the whole image'); }
    c.width = W; c.height = H - b.h;
    ctx.drawImage(src, 0, 0, W, b.y, 0, 0, W, b.y);
    if (below > 0) ctx.drawImage(src, 0, b.y + b.h, W, below, 0, b.y, W, below);
  } else if (below > 2) {                        // one column / container => only that column moves up
    const row = ctx.getImageData(b.x, H - 1, b.w, 1).data, px = [[], [], []];
    for (let i = 0; i < row.length; i += 4) { px[0].push(row[i]); px[1].push(row[i + 1]); px[2].push(row[i + 2]); }
    ctx.drawImage(src, b.x, b.y + b.h, b.w, below, b.x, b.y, b.w, below);
    ctx.fillStyle = `rgb(${median(px[0])},${median(px[1])},${median(px[2])})`; ctx.fillRect(b.x, H - b.h, b.w, b.h);
  } else smartErase(b);
  layout(); toast('Removed – Ctrl+Z to undo');
}
$('cut').onclick = removePk;
$('blank').onclick = async () => { if (!pk) return toast('Select something first'); const b = { ...pk }; pk = null; updatePk(); await snapshot(); smartErase(b); };
$('pkx').onclick = () => { pk = null; updatePk(); };

// ---------- drawing helpers (same code draws the live preview on #ov and the final result on the image) ----------
const lineW = () => Math.max(1, +widEl.value * dpr);
function setStroke(g, t) { g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = colEl.value; g.lineWidth = lineW() * (t === 'hl' ? 4 : 1); }
function strokePts(g, pts) {
  g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) g.lineTo(pts[0].x + 0.01, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.stroke();
}
function head(g, tip, ang, hl) {
  const sp = 0.45;
  g.beginPath(); g.moveTo(tip.x, tip.y);
  g.lineTo(tip.x - hl * Math.cos(ang - sp), tip.y - hl * Math.sin(ang - sp));
  g.lineTo(tip.x - hl * Math.cos(ang + sp), tip.y - hl * Math.sin(ang + sp));
  g.closePath(); g.fill();
}
function drawArrow(g, a, b, both) {
  const w = lineW(), ang = Math.atan2(b.y - a.y, b.x - a.x), len = Math.hypot(b.x - a.x, b.y - a.y), hl = Math.min(len / (both ? 2 : 1), Math.max(w * 4, 14 * dpr)), cs = Math.cos(ang), sn = Math.sin(ang);
  const s = both ? { x: a.x + cs * hl * 0.7, y: a.y + sn * hl * 0.7 } : a;
  g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(b.x - cs * hl * 0.7, b.y - sn * hl * 0.7); g.stroke();
  head(g, b, ang, hl); if (both) head(g, a, ang + Math.PI, hl);
}
function drawShape(g, t, a, b) {
  setStroke(g, t);
  if (t === 'line') { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); return; }
  if (t === 'arrow' || t === 'darrow') return drawArrow(g, a, b, t === 'darrow');
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), W = Math.abs(a.x - b.x), H = Math.abs(a.y - b.y);
  g.beginPath();
  if (t === 'rect') g.rect(x, y, W, H);
  else if (t === 'rrect') g.roundRect(x, y, W, H, Math.min(W, H) * 0.25);
  else if (t === 'ellipse') g.ellipse(x + W / 2, y + H / 2, W / 2, H / 2, 0, 0, Math.PI * 2);
  else if (t === 'tri') { g.moveTo(x + W / 2, y); g.lineTo(x + W, y + H); g.lineTo(x, y + H); g.closePath(); }
  else if (t === 'diamond') { g.moveTo(x + W / 2, y); g.lineTo(x + W, y + H / 2); g.lineTo(x + W / 2, y + H); g.lineTo(x, y + H / 2); g.closePath(); }
  else if (t === 'star') {
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, an = -Math.PI / 2 + i * Math.PI / 5, px = x + W / 2 + Math.cos(an) * r * W / 2, py = y + H / 2 + Math.sin(an) * r * H / 2; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath();
  }
  if (filled) g.fill();
  g.stroke();
}
function constrain(t, a, b) {   // Shift: lines snap to 45° steps, closed shapes become square / circle
  const dx = b.x - a.x, dy = b.y - a.y;
  if (['line', 'arrow', 'darrow', 'pen', 'hl'].includes(t)) {
    const an = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, len = Math.hypot(dx, dy);
    return { x: a.x + Math.cos(an) * len, y: a.y + Math.sin(an) * len };
  }
  const m = Math.max(Math.abs(dx), Math.abs(dy));
  return { x: a.x + (dx < 0 ? -m : m), y: a.y + (dy < 0 ? -m : m) };
}
function clearBox(a, b) {
  const m = lineW() * 6 + 30, x = Math.min(a.x, b.x) - m, y = Math.min(a.y, b.y) - m;
  octx.clearRect(x, y, Math.abs(a.x - b.x) + 2 * m, Math.abs(a.y - b.y) + 2 * m);
}
const clearOv = () => octx.clearRect(0, 0, ov.width, ov.height);

// ---------- pointer handling ----------
const pos = e => { const r = c.getBoundingClientRect(); return { x: Math.min(Math.max((e.clientX - r.left) * c.width / r.width, 0), c.width), y: Math.min(Math.max((e.clientY - r.top) * c.height / r.height, 0), c.height) }; };
const box = (a, b) => ({ x: Math.round(Math.min(a.x, b.x)), y: Math.round(Math.min(a.y, b.y)), w: Math.round(Math.abs(a.x - b.x)), h: Math.round(Math.abs(a.y - b.y)) });
wrap.addEventListener('pointerdown', e => {
  if (e.button === 1 || (e.button === 0 && spaceDown)) {   // middle button or Space+drag = grab and move the view
    e.preventDefault(); pan = { x: e.clientX, y: e.clientY, l: stage.scrollLeft, t: stage.scrollTop }; wrap.setPointerCapture(e.pointerId); wrap.style.cursor = 'grabbing'; return;
  }
  if (e.button !== 0 || tool === 'text' || tool === 'badge' || e.target.tagName === 'TEXTAREA') return;
  const p = pos(e); drag = { p0: p, pts: [p], last: p, straight: null };
  wrap.setPointerCapture(e.pointerId);
  if (RECT_TOOLS.includes(tool)) {
    sel.style.display = 'block';
    const st = { crop: ['#4da3ff', '#4da3ff33'], erase: ['#fff', '#ffffff40'], color: ['#fff', colEl.value + 'cc'], pix: ['#ffc107', '#ffc10740'], pick: ['#34d058', '#34d05833'] }[tool];
    sel.style.borderColor = st[0]; sel.style.background = st[1];
    if (tool === 'pick') { pk = null; updatePk(); }
  } else {
    ov.className = tool === 'hl' ? 'hl' : '';
    if (tool === 'pen' || tool === 'hl') { setStroke(octx, tool); strokePts(octx, [p]); }
  }
});
wrap.addEventListener('pointermove', e => {
  if (pan) { stage.scrollLeft = pan.l - (e.clientX - pan.x); stage.scrollTop = pan.t - (e.clientY - pan.y); return; }
  if (!drag) return; const p = pos(e);
  if (RECT_TOOLS.includes(tool)) {
    const b = box(drag.p0, p), k = c.clientWidth / c.width;
    Object.assign(sel.style, { left: b.x * k + 'px', top: b.y * k + 'px', width: b.w * k + 'px', height: b.h * k + 'px' });
  } else if (tool === 'pen' || tool === 'hl') {
    drag.pts.push(p);
    if (e.shiftKey) {   // straight line from the start point
      const q = constrain(tool, drag.p0, p); drag.straight = q; clearOv(); setStroke(octx, tool); strokePts(octx, [drag.p0, q]);
    } else if (drag.straight) {   // shift released: back to freehand
      drag.straight = null; clearOv(); setStroke(octx, tool); strokePts(octx, drag.pts);
    } else { setStroke(octx, tool); strokePts(octx, [drag.last, p]); }
    drag.last = p;
  } else {
    const q = e.shiftKey ? constrain(tool, drag.p0, p) : p;
    clearBox(drag.p0, drag.last); drawShape(octx, tool, drag.p0, q); drag.last = q;
  }
});
const curTool = () => { wrap.style.cursor = curCursor(); };
wrap.addEventListener('pointercancel', () => { drag = null; pan = null; sel.style.display = 'none'; clearOv(); curTool(); });
wrap.addEventListener('pointerup', async e => {
  if (pan) { pan = null; curTool(); return; }
  if (!drag) return; const d = drag, p = pos(e); drag = null; sel.style.display = 'none';
  if (tool === 'pick') return handlePick(d, p);
  if (!RECT_TOOLS.includes(tool)) {
    const stroke = tool === 'pen' || tool === 'hl', q = d.last;
    if (!stroke && Math.hypot(q.x - d.p0.x, q.y - d.p0.y) < 4) { clearOv(); return; }
    await snapshot();
    ctx.save();
    if (tool === 'hl') ctx.globalAlpha = 0.4;
    if (stroke) { setStroke(ctx, tool); strokePts(ctx, d.straight ? [d.p0, d.straight] : d.pts); } else drawShape(ctx, tool, d.p0, q);
    ctx.restore(); clearOv();
    return;
  }
  const b = box(d.p0, p);
  if (b.w < 3 || b.h < 3) return;
  await snapshot();
  if (tool === 'crop') {
    const img = ctx.getImageData(b.x, b.y, b.w, b.h); c.width = b.w; c.height = b.h; ctx.putImageData(img, 0, 0); layout(); toast('Cropped');
  } else if (tool === 'erase') {
    smartErase(b);
  } else if (tool === 'color') {
    ctx.fillStyle = colEl.value; ctx.fillRect(b.x, b.y, b.w, b.h);
  } else {
    const t = document.createElement('canvas'), f = Math.max(4, Math.round(+blkEl.value * dpr));
    t.width = Math.max(1, Math.round(b.w / f)); t.height = Math.max(1, Math.round(b.h / f));
    t.getContext('2d').drawImage(c, b.x, b.y, b.w, b.h, 0, 0, t.width, t.height);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(t, 0, 0, t.width, t.height, b.x, b.y, b.w, b.h); ctx.imageSmoothingEnabled = true;
  }
});

// ---------- text + numbered markers ----------
const FONT = 'system-ui, "Segoe UI", sans-serif';
function syncText() {
  if (!txt) return;
  const k = c.clientWidth / c.width; txt.px = +fsEl.value * dpr; txt.color = colEl.value; txt.bold = bold;
  Object.assign(txt.el.style, { left: txt.x * k + 'px', top: txt.y * k + 'px', fontSize: txt.px * k + 'px', color: txt.color, fontWeight: bold ? 700 : 400 });
}
wrap.addEventListener('click', async e => {
  if (e.target.tagName === 'TEXTAREA') return;
  if (tool === 'badge') {
    const p = pos(e), n = Math.max(1, Math.round(+bnEl.value) || 1), s = +fsEl.value * dpr, r = s * 0.8;
    await snapshot();
    const h = colEl.value, lum = 0.299 * parseInt(h.slice(1, 3), 16) + 0.587 * parseInt(h.slice(3, 5), 16) + 0.114 * parseInt(h.slice(5, 7), 16);
    ctx.save(); ctx.fillStyle = h; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = lum > 150 ? '#000' : '#fff'; ctx.font = `700 ${n > 99 ? s * 0.7 : s}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), p.x, p.y + s * 0.04);
    ctx.restore(); bnEl.value = n + 1;
    return;
  }
  if (tool !== 'text') return;
  const p = pos(e), el = document.createElement('textarea');
  el.className = 'tx'; el.rows = 1; el.spellcheck = false; wrap.appendChild(el);
  txt = { el, x: p.x, y: p.y }; syncText();
  el.addEventListener('blur', commitText);
  el.focus();
});
function cancelText() { if (!txt) return; const { el } = txt; txt = null; el.remove(); }
async function commitText() {
  if (!txt) return;
  const { el, x, y, px, color, bold: b } = txt, value = el.value; txt = null; el.remove();
  if (!value.trim()) return;
  await snapshot();
  ctx.save();
  ctx.font = `${b ? 700 : 400} ${px}px ${FONT}`; ctx.fillStyle = color; ctx.textBaseline = 'middle';
  value.split('\n').forEach((line, i) => ctx.fillText(line, x, y + (i + 0.5) * px * 1.25));
  ctx.restore();
}

// ---------- export ----------
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const stamp = () => 'capture-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
$('png').onclick = () => c.toBlob(b => { download(b, stamp() + '.png'); toast('PNG saved'); }, 'image/png');
$('copy').onclick = () => c.toBlob(async b => {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); toast('Copied to clipboard ✓'); }
  catch (err) { toast('Copy failed (image too large for clipboard?) – use Download', 4000); }
}, 'image/png');

async function deflate(u8) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); }
$('pdf').onclick = async () => {
  toast('Building PDF…', 120000);
  const pt = 0.75 / dpr, pageMax = Math.floor(14000 / pt), STRIP = 1500;   // PDF page limit ~14400pt
  const pages = [];
  for (let y = 0; y < c.height; y += pageMax) {
    const ph = Math.min(pageMax, c.height - y), strips = [];
    for (let sy = 0; sy < ph; sy += STRIP) strips.push([y + sy, Math.min(STRIP, ph - sy)]);
    pages.push({ y, ph, strips });
  }
  let nid = 3; pages.forEach(p => { p.pid = nid++; p.cid = nid++; p.iids = p.strips.map(() => nid++); });
  const total = nid, enc = new TextEncoder(), chunks = [], offs = []; let off = 0;
  const push = b => { const u = typeof b === 'string' ? enc.encode(b) : b; chunks.push(u); off += u.length; };
  const begin = id => { offs[id] = off; push(`${id} 0 obj\n`); };
  push('%PDF-1.5\n');
  begin(1); push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  begin(2); push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map(p => `${p.pid} 0 R`).join(' ')}] >>\nendobj\n`);
  for (const p of pages) {
    const W = c.width * pt, H = p.ph * pt;
    let content = '';
    p.strips.forEach(([sy, sh], i) => { content += `q ${W} 0 0 ${sh * pt} 0 ${(p.ph - (sy - p.y) - sh) * pt} cm /Im${i} Do Q\n`; });
    begin(p.pid); push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << ${p.iids.map((id, i) => `/Im${i} ${id} 0 R`).join(' ')} >> >> /Contents ${p.cid} 0 R >>\nendobj\n`);
    begin(p.cid); push(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);
    for (let i = 0; i < p.strips.length; i++) {
      const [sy, sh] = p.strips[i], w = c.width;
      const px = ctx.getImageData(0, sy, w, sh).data, rgb = new Uint8Array(w * sh * 3);
      for (let a = 0, d = 0; a < px.length; a += 4) { rgb[d++] = px[a]; rgb[d++] = px[a + 1]; rgb[d++] = px[a + 2]; }
      const z = await deflate(rgb);
      begin(p.iids[i]); push(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${sh} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${z.length} >>\nstream\n`); push(z); push('\nendstream\nendobj\n');
    }
  }
  const xref = off;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  download(new Blob(chunks, { type: 'application/pdf' }), stamp() + '.pdf'); toast('PDF saved');
};
