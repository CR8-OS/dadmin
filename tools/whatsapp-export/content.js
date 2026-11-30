// Runs only when the keypress arrives. Clicks WhatsApp Web's own menu: chat menu -> (More) -> Export chat ->
// Without media. It reads nothing from the conversation except the chat's name, and does one chat per press.
//
// WhatsApp changes its markup often, so every step finds elements by what they say (labels and visible text),
// waits for them briefly, and if one is missing it stops and says which step to do by hand. It never guesses.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== 'dadmin-export') return;
  run().then(reply, (e) => { toast(`Dadmin export stopped: ${e.message}. Finish this one by hand.`, true); reply({ ok: false }); });
  return true; // async reply
});

async function run() {
  const header = document.querySelector('#main header');
  if (!header) throw new Error('no chat is open');
  const chat = chatName(header);
  toast(`Exporting "${chat}"...`);

  await click(() => header.querySelector('[aria-label="Menu"], [title="Menu"], [data-icon="menu"]')?.closest('button,[role="button"]') || header.querySelector('[data-icon="menu"]'), 'the chat menu (⋮)');
  // Export sits directly in the chat menu on current WhatsApp Web (CJ, Nov 2026) and under "More" on older
  // versions. Wait for the menu to finish opening before deciding it is not there.
  let exp = await find(() => menuItem(/^export chat$/i), 2500);
  if (!exp) { await click(() => menuItem(/^more$/i), '"Export chat" or "More" in the chat menu'); exp = await find(() => menuItem(/^export chat$/i), 2500); }
  if (!exp) throw new Error('could not find "Export chat"');
  exp.click(); await new Promise(r => setTimeout(r, 250));
  // The dialog asks about media: pick "Without media", or untick "Include media" and press Export.
  const without = await find(() => button(/without media/i), 4000);
  if (without) without.click();
  else {
    const media = await find(() => [...document.querySelectorAll('[role="dialog"] input[type="checkbox"], [role="dialog"] [role="checkbox"]')]
      .find(c => /media/i.test(c.closest('label,div')?.textContent || '')), 1500);
    if (media && (media.checked || media.getAttribute('aria-checked') === 'true')) media.click();
    await click(() => button(/^export$/i), 'the Export button');
  }
  toast(`Exported "${chat}". It will appear in Downloads/Dadmin WhatsApp.`);
  return { ok: true, chat };
}

function chatName(header) {
  const t = header.querySelector('span[dir="auto"][title]')?.getAttribute('title')
    || header.querySelector('span[dir="auto"]')?.textContent || 'chat';
  return t.trim();
}
function visible(el) { return el && el.offsetParent !== null; }
// What a person sees: innerText skips the hidden <title> inside each icon, which textContent would include
// ("Export chat" next to an icon titled "download" reads as "downloadExport chat" and never matches).
function seen(el) { return (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(); }
// The innermost clickable element whose visible text is exactly the label, so "Export chat" never matches
// "Close chat" or "Clear chat", and a whole menu container is never clicked by accident.
function menuItem(re) {
  const hits = [...document.querySelectorAll('li, [role="menuitem"], [role="button"], button, div[tabindex]')]
    .filter(el => visible(el) && re.test(seen(el)));
  return hits.find(el => !hits.some(o => o !== el && el.contains(o))) || null;
}
function button(re) {
  const hits = [...document.querySelectorAll('[role="dialog"] button, [role="dialog"] [role="button"], [data-animate-modal-popup] button, [data-animate-modal-popup] [role="button"]')]
    .filter(el => visible(el) && re.test(seen(el)));
  return hits.find(el => !hits.some(o => o !== el && el.contains(o))) || null;
}
async function find(get, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const el = get(); if (el) return el; await new Promise(r => setTimeout(r, 120)); }
  return null;
}
async function click(get, what) {
  const el = await find(get, 4000);
  if (!el) throw new Error(`could not find ${what}`);
  el.click();
  await new Promise(r => setTimeout(r, 250));
}
function toast(text, bad = false) {
  let t = document.getElementById('dadmin-toast');
  if (!t) {
    t = document.createElement('div'); t.id = 'dadmin-toast';
    t.style.cssText = 'position:fixed;z-index:99999;left:50%;bottom:24px;transform:translateX(-50%);padding:10px 16px;border-radius:10px;font:600 14px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:80vw';
    document.body.appendChild(t);
  }
  t.style.background = bad ? '#97281D' : '#121415'; t.style.color = '#fff'; t.textContent = text;
  clearTimeout(t._h); t._h = setTimeout(() => t.remove(), bad ? 9000 : 5000);
}
