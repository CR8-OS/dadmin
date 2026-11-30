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
  // Export sits directly in the menu on some versions and under "More" on others.
  if (!(await find(() => menuItem(/^export chat$/i), 800))) await click(() => menuItem(/^more$/i), '"More" in the chat menu');
  await click(() => menuItem(/^export chat$/i), '"Export chat"');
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
function menuItem(re) {
  return [...document.querySelectorAll('[role="application"] li, [role="menu"] [role="menuitem"], [role="menuitem"], li[role="button"], div[role="button"]')]
    .find(el => visible(el) && re.test((el.textContent || el.getAttribute('aria-label') || '').trim()));
}
function button(re) {
  return [...document.querySelectorAll('[role="dialog"] button, [role="dialog"] [role="button"], [data-animate-modal-popup] button')]
    .find(el => visible(el) && re.test((el.textContent || el.getAttribute('aria-label') || '').trim()));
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
