const tab = Number(new URLSearchParams(location.search).get('tab'));
const $ = id => document.getElementById(id);
const stopping = txt => { $('stop').disabled = $('cancel').disabled = true; $('t').textContent = txt; };
$('stop').onclick = () => { chrome.runtime.sendMessage({ type: 'stop', tabId: tab }); stopping('Stopping… building the image'); };
$('cancel').onclick = () => { chrome.runtime.sendMessage({ type: 'cancel', tabId: tab }); stopping('Cancelling…'); setTimeout(() => window.close(), 700); };
chrome.runtime.onMessage.addListener(m => {
  if (m.tabId !== tab) return;
  if (m.type === 'progress') {
    $('fill').style.width = m.pct + '%';
    if (!$('stop').disabled) $('t').textContent = `Capturing ${m.q}× · frame ${m.frame} · ${m.pct}%`;
    if (m.thumb) $('th').src = m.thumb;
  } else if (m.type === 'status') { $('t').textContent = m.text; }
});
