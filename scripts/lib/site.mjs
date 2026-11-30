// Pure helpers for the household site: this week, the archive, and the Ahead view.
// No I/O here, so every rule is testable in scripts/selftest.mjs.

export const LANES = [
  { id: 'school', label: 'School', token: '--school' },
  { id: 'family', label: 'Family & social', token: '--social' },
  { id: 'appointments', label: 'Appointments', token: '--medical' },
  { id: 'travel', label: 'Travel', token: '--travel' },
  { id: 'deadlines', label: 'Deadlines & booking windows', token: '--mark' },
];
export const KINDS = ['event', 'deadline', 'window', 'closure'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Calendar dates as UTC noon, so date arithmetic never crosses a DST edge.
export const day = (s) => new Date(s + 'T12:00:00Z');
export const iso = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = day(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 86400000);
export const mondayOfDate = (s) => { const d = day(s); const wd = (d.getUTCDay() + 6) % 7; return addDays(s, -wd); };
export const longDate = (s) => { const d = day(s); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };

// ---- archive ------------------------------------------------------------------------------------------------
// Files are named "Week Ahead YYYY-MM-DD.pdf|html" (the publish step's convention). Anything else is ignored,
// including "Week Ahead (current).pdf", which is a convenience copy, not a week.
export function parseArchive(names) {
  const weeks = new Map();
  for (const n of names) {
    const m = n.match(/^Week Ahead (\d{4}-\d{2}-\d{2})\.(pdf|html)$/i);
    if (!m || isNaN(day(m[1]))) continue;
    const w = weeks.get(m[1]) || { tag: m[1], pdf: null, html: null };
    w[m[2].toLowerCase()] = n;
    weeks.set(m[1], w);
  }
  return [...weeks.values()].sort((a, b) => b.tag.localeCompare(a.tag));
}

// ---- nav ----------------------------------------------------------------------------------------------------
// One small bar, injected right after <body>, styled with the page's own tokens (with fallbacks, because an old
// archived page may predate a token). Hidden in print: the PDF stays exactly what the page spec says.
export const NAV_CSS = `.dn{font:600 13px/1.2 "Atkinson Hyperlegible Next","Atkinson Hyperlegible",-apple-system,"Segoe UI",system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:4px;align-items:center;max-width:1120px;margin:0 auto;padding:12px 0 0}
.dn a{color:var(--ink-2,#3F4547);text-decoration:none;padding:8px 12px;border-radius:999px;min-height:36px;display:inline-flex;align-items:center}
.dn a:hover{background:var(--card-2,#EFECE2);color:var(--ink,#121415)}
.dn a[aria-current]{background:var(--ink,#121415);color:var(--paper,#E7E5DD)}
.dn .note{margin-left:auto;color:var(--ink-3,#5C6366);font-weight:400;padding:8px 4px}
@media print{.dn{display:none}}`;
export function navHtml(active, depth, note = '') {
  const up = depth ? '../'.repeat(depth) : './';
  const link = (id, href, label) => `<a href="${href}"${id === active ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<nav class="dn" aria-label="Views">${link('week', up, 'This week')}${link('ahead', up + 'ahead/', 'Ahead')}${link('archive', up + 'weeks/', 'Archive')}${note ? `<span class="note">${esc(note)}</span>` : ''}</nav>`;
}
// Real pages mention "<body>" inside comments (the spec's quirks-mode note does), so tags are only looked for
// outside comments, styles and scripts. Same-length masking keeps positions valid in the original.
function mask(html) {
  return html.replace(/<!--[\s\S]*?-->|<style\b[\s\S]*?<\/style>|<script\b[\s\S]*?<\/script>/gi, m => {
    const open = m.match(/^<(style|script)\b[^>]*>/i);
    if (!open) return ' '.repeat(m.length);
    const close = m.length - m.match(/<\/(style|script)>$/i)[0].length;
    return open[0] + ' '.repeat(close - open[0].length) + m.slice(close);
  });
}
export function injectNav(html, active, depth, note) {
  const style = `<style id="dadmin-nav">${NAV_CSS}</style>`;
  const nav = navHtml(active, depth, note);
  const at = (re) => { const m = re.exec(mask(html)); return m ? { i: m.index, len: m[0].length } : null; };
  const splice = (s, i, add) => s.slice(0, i) + add + s.slice(i);
  const body = at(/<body\b[^>]*>/i);
  if (body) {
    const head = at(/<\/head>/i);
    let out = splice(html, body.i + body.len, nav);
    return head && head.i < body.i ? splice(out, head.i, style) : splice(out, body.i, style);
  }
  // The page spec's template has no <body> tag (an artifact-style document): the bar goes after the last
  // stylesheet, which is where the visible content starts.
  const m = mask(html); const last = m.toLowerCase().lastIndexOf('</style>');
  return last >= 0 ? splice(html, last + 8, style + nav) : style + nav + html;
}

// ---- horizon ------------------------------------------------------------------------------------------------
// Claude writes horizon.json; this decides what is drawable. Bad items are dropped with a reason (never fixed
// up silently), and the counts are reported by the build so a degraded Ahead view is visible, not quiet.
export function validateHorizon(h, { today }) {
  const errors = [];
  if (!h || typeof h !== 'object' || !Array.isArray(h.items)) return { from: today, to: addDays(today, 182), items: [], errors: ['horizon.json has no items array'] };
  const from = DATE.test(h.from || '') ? h.from : today;
  const to = DATE.test(h.to || '') && h.to > from ? h.to : addDays(from, 182);
  const lanes = new Set(LANES.map(l => l.id));
  const items = [];
  h.items.forEach((it, i) => {
    const where = `item ${i + 1}`;
    if (!it || typeof it !== 'object') return errors.push(`${where}: not an object`);
    if (!lanes.has(it.lane)) return errors.push(`${where}: unknown lane "${it.lane}"`);
    if (!KINDS.includes(it.kind || 'event')) return errors.push(`${where}: unknown kind "${it.kind}"`);
    if (typeof it.title !== 'string' || !it.title.trim()) return errors.push(`${where}: no title`);
    if (!DATE.test(it.start || '') || isNaN(day(it.start))) return errors.push(`${where}: bad start date`);
    const end = it.end == null ? it.start : it.end;
    if (!DATE.test(end) || isNaN(day(end)) || end < it.start) return errors.push(`${where}: bad end date`);
    if (end < from || it.start > to) return errors.push(`${where}: outside ${from}..${to}`);
    // link: {url, label} or a bare url string. https only; anything else is dropped with a reason, the item kept.
    let link = null;
    if (it.link != null) {
      const url = typeof it.link === 'string' ? it.link : it.link?.url;
      if (typeof url === 'string' && /^https:\/\/[^\s<>"']+$/i.test(url)) {
        const label = typeof it.link === 'object' && typeof it.link.label === 'string' && it.link.label.trim() ? it.link.label.trim().slice(0, 40) : 'Open';
        link = { url, label };
      } else errors.push(`${where}: link dropped (not an https address)`);
    }
    items.push({
      lane: it.lane, kind: it.kind || 'event', title: it.title.trim().slice(0, 90),
      start: it.start, end, detail: typeof it.detail === 'string' ? it.detail.trim().slice(0, 400) : '',
      source: typeof it.source === 'string' ? it.source.trim().slice(0, 80) : '', link,
    });
  });
  items.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  return { from, to, items, errors };
}

// Greedy interval packing per lane: each item takes the first row whose last item ended before it starts.
// `extent` is how many days an item occupies on screen, label included: a number for every item, or a function
// of the item, so a short bar with a long name outside it reserves room for the name.
export function packRows(items, extent = 10) {
  const ext = typeof extent === 'function' ? extent : () => extent;
  return packSpans(items, it => [day(it.start).getTime() / 864e5, day(it.start).getTime() / 864e5 + Math.max(daysBetween(it.start, it.end) + 1, ext(it))]);
}

// The general form: span(it) gives the [from, to) an item occupies on screen in any unit, label included,
// which can reach left of the item's date (a label flipped to the left near the right edge). Each item takes
// the first row where it overlaps nothing already placed.
export function packSpans(items, span) {
  const rows = []; const placed = [];
  for (const it of items) {
    const [a, b] = span(it);
    let r = rows.findIndex(row => row.every(([x, y]) => b <= x || a >= y));
    if (r < 0) { r = rows.length; rows.push([]); }
    rows[r].push([a, b]);
    placed.push({ ...it, row: r });
  }
  return { rows: rows.length, items: placed };
}

// Week buckets for the list view: every Monday from the week containing `from` through `to`.
export function weekBuckets(from, to, items) {
  const out = [];
  for (let m = mondayOfDate(from); m <= to; m = addDays(m, 7)) {
    const sun = addDays(m, 6);
    out.push({ monday: m, items: items.filter(it => it.start <= sun && it.end >= m) });
  }
  return out;
}
