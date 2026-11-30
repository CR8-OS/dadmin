// Pure helpers for filing WhatsApp exports into the data folder. No I/O beyond what callers pass in.
import zlib from 'zlib';

// "<chat>__<YYYY-MM-DD_HHmm>.zip" (written by tools/whatsapp-export), or WhatsApp's own
// "WhatsApp Chat - <chat>.zip" / "WhatsApp Chat with <chat>.zip" when exported by hand.
export function parseExportName(name, fallbackTime = null) {
  let m = name.match(/^(.+?)__(\d{4}-\d{2}-\d{2})_(\d{2})(\d{2})(?: \(\d+\))?\.(zip|txt)$/i);
  if (m) return { chat: m[1].trim(), stamp: `${m[2]}_${m[3]}${m[4]}`, ext: m[5].toLowerCase() };
  m = name.match(/^WhatsApp Chat (?:-|with) (.+?)(?: \(\d+\))?\.(zip|txt)$/i);
  if (m && fallbackTime) return { chat: m[1].trim(), stamp: stampOf(fallbackTime), ext: m[2].toLowerCase() };
  return null;
}
export function stampOf(d) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}`;
}

// Group folders were first made by hand ("whatsapp- first grade 2026-27"); a chat's header name may differ in
// case, spacing, punctuation or emoji. Match on letters and digits only, ignoring a leading "whatsapp".
export const groupKey = (s) => String(s).toLowerCase().replace(/^\s*whatsapp\s*[-_ ]*\s*/, '').normalize('NFKD').replace(/[^a-z0-9]+/g, '');
// Exact key first. Otherwise a folder whose key is contained in the chat's key, or the reverse ("whatsapp-family"
// for the chat "Jammet Family"), but only when exactly one folder fits: two candidates means no guess.
export function matchGroupFolder(chat, folders) {
  const k = groupKey(chat);
  const exact = folders.find(f => groupKey(f) === k);
  if (exact) return exact;
  const near = folders.filter(f => { const fk = groupKey(f); return fk.length >= 4 && k.length >= 4 && (k.includes(fk) || fk.includes(k)); });
  return near.length === 1 ? near[0] : null;
}
export const safeFolder = (s) => String(s).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim().slice(0, 80) || 'chat';

// Minimal zip reader (stored and deflate entries) so filing needs no install. Reads the central directory, so
// sizes are right even when the local headers use data descriptors.
export function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.slice(start, start + csize);
    const data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null;
    if (data) out.push({ name, data });
  }
  return out;
}
// The chat text inside an export: the .txt (the format the reference prefers), else the only .md.
export function chatTextOf(entries) {
  return entries.find(e => /(^|\/)(_?chat|WhatsApp Chat[^/]*)\.txt$/i.test(e.name)) || entries.find(e => /\.txt$/i.test(e.name)) || null;
}
