// Keypress -> ask the WhatsApp tab to export the open chat -> rename the download it produces.
//
// Chrome lets an extension rename a download only inside the Downloads folder, so exports land in
// Downloads/Dadmin WhatsApp/<chat>__<YYYY-MM-DD_HHmm>.zip, and scripts/file-whatsapp-exports.mjs moves them
// into the Dadmin data folder from there.
let pending = null; // { chat, stamp, until }

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'export-chat') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https:\/\/web\.whatsapp\.com\//.test(tab.url || '')) return;
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'dadmin-export' });
    if (res && res.ok) pending = { chat: res.chat, stamp: stamp(new Date()), until: Date.now() + 90000 };
  } catch (e) { /* content script not ready (page still loading): the page shows nothing, press again */ }
});

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const p = pending;
  const fromWhatsApp = /web\.whatsapp\.com/.test(item.referrer || '') || /^blob:https:\/\/web\.whatsapp\.com/.test(item.url || '');
  if (!p || Date.now() > p.until || !fromWhatsApp) return suggest();
  pending = null;
  const ext = (item.filename.match(/\.(zip|txt)$/i) || ['', 'zip'])[1].toLowerCase();
  suggest({ filename: `Dadmin WhatsApp/${safe(p.chat)}__${p.stamp}.${ext}`, conflictAction: 'uniquify' });
});

function stamp(d) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}`;
}
// Windows-safe and no "__", which separates the chat name from the time.
function safe(s) { return String(s).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/_{2,}/g, '_').replace(/[. ]+$/, '').trim().slice(0, 80) || 'chat'; }
