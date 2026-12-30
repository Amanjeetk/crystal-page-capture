const sleep = ms => new Promise(r => setTimeout(r, ms));
const runs = new Map();
const NATIVE_GAP = 1100;   // min ms between screenshots in native mode (Chrome rate-limits captureVisibleTab)
const SHARP_GAP = 350;     // sharp (DevTools) mode has no such limit
const dbg = (tabId, method, params) => chrome.debugger.sendCommand({ tabId }, method, params);

chrome.action.onClicked.addListener(async tab => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => window.__fpc.pick() });
    chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  } catch (e) {
    chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
    chrome.action.setTitle({ tabId: tab.id, title: "Can't capture this page (browser/system pages are blocked)" });
  }
});

chrome.runtime.onMessage.addListener((m, sender) => {
  const tabId = m.tabId ?? sender.tab?.id; if (tabId == null) return;
  const st = runs.get(tabId);
  if (m.type === 'start' && !st) capture(tabId, sender.tab.windowId, m.ids).catch(console.error);
  else if (m.type === 'stop' && st) st.stop = true;
  else if (m.type === 'cancel') {
    if (st) st.cancel = true;
    else chrome.scripting.executeScript({ target: { tabId }, func: () => window.__fpc?.restore() }).catch(() => {});
  }
});

function idbSave(rec) {
  return new Promise((res, rej) => {
    const rq = indexedDB.open('fpc', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('shots');
    rq.onsuccess = () => {
      const tx = rq.result.transaction('shots', 'readwrite');
      tx.objectStore('shots').put(rec, 'latest');
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    };
    rq.onerror = () => rej(rq.error);
  });
}
async function thumb(blob) {
  const b = await createImageBitmap(blob), w = 300, h = Math.round(b.height * w / b.width);
  const c = new OffscreenCanvas(w, h); c.getContext('2d').drawImage(b, 0, 0, w, h); b.close();
  const u8 = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.6 })).arrayBuffer());
  let s = ''; for (const x of u8) s += String.fromCharCode(x);
  return 'data:image/jpeg;base64,' + btoa(s);
}
async function openControl(tabId, windowId) {   // controls live in their own window => never in the screenshot
  try {
    const w = await chrome.windows.get(windowId);
    const cw = await chrome.windows.create({
      url: chrome.runtime.getURL('control.html?tab=' + tabId), type: 'popup', width: 340, height: 340, focused: false,
      left: Math.max(0, (w.left || 0) + (w.width || 900) - 360), top: Math.max(0, (w.top || 0) + (w.height || 700) - 390)
    });
    return cw.id;
  } catch (e) { return null; }
}

async function capture(tabId, windowId, ids) {
  const st = { stop: false, cancel: false, looping: true }; runs.set(tabId, st);
  const ex = (func, args = []) => chrome.scripting.executeScript({ target: { tabId }, func, args }).then(r => r[0].result);
  const status = text => chrome.runtime.sendMessage({ type: 'status', tabId, text }).catch(() => {});
  const frames = [];
  let info, totals, lastTop, ctrlId = null, attached = false, cdp = false, quality = 1;
  const stopCdp = async () => {
    if (!attached) return; attached = false;
    await dbg(tabId, 'Emulation.clearDeviceMetricsOverride').catch(() => {});
    await chrome.debugger.detach({ tabId }).catch(() => {});
  };
  const onRemoved = id => { if (id === ctrlId && st.looping) st.stop = true; };
  chrome.windows.onRemoved.addListener(onRemoved);
  try {
    info = await ex(i => window.__fpc.begin(i), [ids]);
    quality = info.dpr;
    ctrlId = await openControl(tabId, windowId);

    // ---- sharpness: have Chrome re-render the page at a higher pixel density (real vector text, not upscaled pixels) ----
    const hEst = Math.max(...info.regions.map(r => r.y + r.total)) * 1.1;
    let S = Math.min(3, Math.sqrt(120e6 / (info.vw * hEst)), 32767 / hEst);
    S = S >= 2 ? Math.floor(S) : Math.floor(S * 2) / 2;   // whole-number scale = 1:1 pixel copies when stitching (no blur / seams)
    if (S >= info.dpr + 0.5) {
      try {
        await chrome.debugger.attach({ tabId }, '1.3'); attached = true;
        await sleep(600);                                        // Chrome's "debugging" bar may resize the viewport: re-read it
        const i0 = await ex(() => window.__fpc.info());
        await dbg(tabId, 'Emulation.setDeviceMetricsOverride', { width: i0.vw, height: i0.vh, deviceScaleFactor: S, mobile: false });
        await sleep(700);
        const i2 = await ex(() => window.__fpc.info());
        if (Math.abs(i2.vw - i0.vw) > 1 || Math.abs(i2.vh - i0.vh) > 1) throw new Error('layout changed under emulation');
        info = i2; cdp = true; quality = S;
      } catch (e) {
        console.warn('Sharp mode unavailable, using native resolution:', e);
        await stopCdp(); await sleep(400);
        info = await ex(() => window.__fpc.info());
      }
    }
    status(cdp ? `Capturing at ${quality}× resolution (sharp)` : 'Capturing at native resolution');
    const shot = async () => {
      if (cdp) { const r = await dbg(tabId, 'Page.captureScreenshot', { format: 'png' }); return await (await fetch('data:image/png;base64,' + r.data)).blob(); }
      return await (await fetch(await chrome.tabs.captureVisibleTab(windowId, { format: 'png' }))).blob();
    };

    const R = info.regions, n = R.length;
    const step = R.map(r => Math.max(50, r.h));
    totals = R.map(r => r.total); lastTop = R.map(() => -1);
    const done = R.map(() => false), next = R.map(() => 0), count = R.map(() => 0);
    const limit = Math.min(300, Math.ceil(Math.max(...R.map((r, j) => r.total / step[j])) * 2) + 5);
    const gap = cdp ? SHARP_GAP : NATIVE_GAP;
    let lastShot = 0;
    while (frames.length < limit && !st.stop && !st.cancel) {
      const targets = done.map((d, j) => (d ? null : [j, next[j]])).filter(Boolean);
      if (!targets.length) break;
      const res = await ex(t => window.__fpc.stepAll(t), [targets]);
      const tops = R.map(() => null);
      for (const { k, top, total } of res) {
        totals[k] = total;
        if (lastTop[k] >= 0 && top < lastTop[k] + 1) { done[k] = true; continue; }   // didn't move => end reached
        tops[k] = top; lastTop[k] = top; next[k] = top + step[k]; count[k]++;
        if (top + R[k].view >= total - 2 || count[k] >= 150) done[k] = true;
      }
      if (tops.every(t => t === null)) break;
      const wait = gap - (Date.now() - lastShot);
      if (wait > 0) await sleep(wait);
      if (st.stop || st.cancel) break;
      const over = await ex(() => window.__fpc.overlays());
      await ex(() => window.__fpc.hide());
      const blob = await shot();
      lastShot = Date.now();
      const p = { tops: lastTop.map(t => Math.max(t, 0)), totals };
      await ex(q => window.__fpc.show(q), [p]);
      frames.push({ tops, blob, over });
      const pct = Math.round(100 * R.reduce((a, r, j) => a + Math.min(1, (p.tops[j] + r.view) / totals[j]), 0) / n);
      thumb(blob).then(t => chrome.runtime.sendMessage({ type: 'progress', tabId, pct, frame: frames.length, q: quality, thumb: t })).catch(() => {});
    }
  } catch (e) {
    console.error(e); status('Problem while capturing: ' + e.message);
  } finally {
    st.looping = false;
    chrome.windows.onRemoved.removeListener(onRemoved);
    await stopCdp();                                              // back to normal rendering
    await sleep(200);
    await ex(() => window.__fpc?.restore()).catch(() => {});      // page is back to how it was
    runs.delete(tabId);
  }
  const closeCtrl = () => { if (ctrlId != null) chrome.windows.remove(ctrlId).catch(() => {}); };
  if (st.cancel || !frames.length) { closeCtrl(); return; }
  try {
    status('Building the image…');
    await build(frames, info, totals, lastTop, true);
    closeCtrl();
  } catch (e) { console.error(e); status('Could not build image: ' + e.message); }
}

async function build(frames, info, totals, lastTop, fr) {
  const R = info.regions;
  const first = await createImageBitmap(frames[0].blob);
  const k = first.width / info.vw, vhCss = first.height / k;
  const covered = R.map(() => 0);   // content rows already drawn, per region
  const capH = R.map((r, j) => Math.min(totals[j], Math.max(lastTop[j], 0) + r.view));
  const minX = fr ? 0 : Math.min(...R.map(r => r.x)), maxX = fr ? info.vw : Math.max(...R.map(r => r.x + r.w));
  const oy = r => (fr ? r.y : 0);
  let hCss = Math.max(...R.map((r, j) => oy(r) + capH[j]));
  const maxBottom = Math.max(...R.map(r => r.y + r.h)), footerH = fr ? vhCss - maxBottom : 0;
  const addFooter = fr && footerH > 2 && hCss > maxBottom + 1;
  if (fr && !addFooter) hCss = Math.max(hCss, vhCss);
  if (addFooter) hCss += footerH;
  const outW = Math.round((maxX - minX) * k), outH = Math.round(hCss * k);
  const s = Math.min(1, 32767 / outH, Math.sqrt(268e6 / (outW * outH)));
  const cv = new OffscreenCanvas(Math.max(1, Math.round(outW * s)), Math.max(1, Math.round(outH * s)));
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = info.bg; ctx.fillRect(0, 0, cv.width, cv.height);
  if (fr) ctx.drawImage(first, 0, 0, first.width, first.height, 0, 0, Math.round(first.width * s), Math.round(first.height * s));
  for (let i = 0; i < frames.length; i++) {
    const bmp = await createImageBitmap(frames[i].blob);
    R.forEach((r, j) => {
      const top = frames[i].tops[j]; if (top == null) return;
      // draw only new rows, but never cut through a lower overlay (query box etc.)
      const r0 = Math.max(0, Math.min(covered[j] - top, r.h - frames[i].over[j].keep)), r1 = r.h;
      covered[j] = top + r.h;
      const dy0 = Math.round((oy(r) + top + r0) * k * s), dy1 = Math.round((oy(r) + top + r1) * k * s);
      const dx0 = Math.round((r.x - minX) * k * s), dx1 = Math.round((r.x + r.w - minX) * k * s);
      const dw = dx1 - dx0, dh = dy1 - dy0;
      if (s === 1) ctx.drawImage(bmp, Math.round(r.x * k), Math.round((r.y + r0) * k), dw, dh, dx0, dy0, dw, dh);   // exact 1:1 copy
      else ctx.drawImage(bmp, r.x * k, (r.y + r0) * k, r.w * k, (r1 - r0) * k, dx0, dy0, dw, dh);
      // lower overlays in full, including the parts outside this region
      for (const o of frames[i].over[j].boxes)
        ctx.drawImage(bmp, o.x * k, o.y * k, o.w * k, o.h * k, Math.round((o.x - minX) * k * s), Math.round((oy(r) + top + o.y - r.y) * k * s), Math.round(o.w * k * s), Math.round(o.h * k * s));
    });
    if (addFooter && i === frames.length - 1)
      ctx.drawImage(bmp, 0, maxBottom * k, bmp.width, footerH * k, 0, Math.round((hCss - footerH) * k * s), Math.round(bmp.width * s), Math.round(footerH * k * s));
    bmp.close();
  }
  if (fr) { // the header band (everything above the scrolling areas) = original untouched pixels
    const band = Math.min(...R.map(r => r.y)) * k;
    if (band > 1) ctx.drawImage(first, 0, 0, first.width, band, 0, 0, Math.round(first.width * s), Math.round(band * s));
  }
  const blob = await cv.convertToBlob({ type: 'image/png' });
  await idbSave({ blob, dpr: k * s, downscaled: s < 1, time: Date.now() });
  chrome.tabs.create({ url: chrome.runtime.getURL('editor.html') });
}
