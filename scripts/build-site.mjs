#!/usr/bin/env node
/**
 * Build the household site: this week, the archive, and the Ahead view.
 *
 *   node scripts/build-site.mjs --page <week-ahead.html> --archive <dir> --out <site dir>
 *                               [--horizon <horizon.json>] [--today YYYY-MM-DD] [--household "Name"]
 *
 *   /                  this week's page, with a small view bar
 *   /weeks/            one card per archived week, newest first
 *   /weeks/<monday>/   that week's page, frozen as published
 *   /weeks/<file>.pdf  that week's PDF
 *   /ahead/            the next months, drawn from horizon.json (see reference/horizon.md)
 *
 * The archive folder holds "Week Ahead YYYY-MM-DD.pdf" and "Week Ahead YYYY-MM-DD.html" files. Keep it in a
 * synced or fetched location, not on one machine: the whole site is rebuilt from it on every deploy.
 *
 * Prints one summary line of counts. It never prints page content.
 */
import fs from 'fs';
import path from 'path';
import { parseArgs, readText } from './lib/paths.mjs';
import { contentStamp, fitnessFailures, resolveArchiveWeek } from './lib/page.mjs';
import { parseArchive, injectNav, validateHorizon } from './lib/site.mjs';
import { renderArchive, renderAhead } from './lib/site-pages.mjs';

const a = parseArgs();
for (const k of ['page', 'archive', 'out']) if (!a[k]) { console.error(`build-site: --${k} is required`); process.exit(2); }
const today = a.today || new Intl.DateTimeFormat('en-CA', { timeZone: a.tz || 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const out = path.resolve(a.out);
const fail = (m) => { console.error(`build-site: ${m}`); process.exit(1); };

const page = readText(a.page);
const problems = fitnessFailures(page);
if (problems.length) fail(`this week's page is not fit to publish (${problems.join('; ')})`);

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'weeks'), { recursive: true });
fs.mkdirSync(path.join(out, 'ahead'), { recursive: true });

// Archive. Every file is copied as-is; pages get the view bar and a note saying which week they are.
const weeks = fs.existsSync(a.archive) ? parseArchive(fs.readdirSync(a.archive)) : [];
// This week is the week the page itself declares in its <h1>, the same rule the publish step files it by.
const declared = resolveArchiveWeek(page, new Date(today + 'T12:00:00'));
const current = declared.tag ? weeks.find(w => w.tag === declared.tag) || null : null;
for (const w of weeks) {
  if (w.pdf) fs.copyFileSync(path.join(a.archive, w.pdf), path.join(out, 'weeks', w.pdf));
  if (w.html) {
    const html = readText(path.join(a.archive, w.html));
    w.stamp = contentStamp(html).replace('(no stamp found)', '');
    fs.mkdirSync(path.join(out, 'weeks', w.tag), { recursive: true });
    fs.writeFileSync(path.join(out, 'weeks', w.tag, 'index.html'), injectNav(html, 'archive', 2, w === current ? 'This week, archived' : 'Archived week'));
  }
}
fs.writeFileSync(path.join(out, 'weeks', 'index.html'), renderArchive(weeks, { currentTag: current?.tag, household: a.household }));

// This week.
fs.writeFileSync(path.join(out, 'index.html'), injectNav(page, 'week', 0));

// Ahead.
let raw = null, readErr = null;
if (a.horizon) { try { raw = JSON.parse(readText(a.horizon)); } catch (e) { readErr = 'horizon.json is missing or not valid JSON'; } }
else readErr = 'no horizon.json this run';
const h = validateHorizon(raw, { today });
if (readErr) h.errors.unshift(readErr);
const generated = raw && typeof raw.generated === 'string' ? raw.generated.slice(0, 40) : '';
fs.writeFileSync(path.join(out, 'ahead', 'index.html'), renderAhead(h, { today, generated, problems: h.errors.length - (readErr ? 1 : 0) }));
if (a['horizon-report']) fs.writeFileSync(a['horizon-report'], h.errors.join('\n') + (h.errors.length ? '\n' : ''));

// Private by default: no indexing, no sniffing, no stale HTML after a weekly update.
fs.writeFileSync(path.join(out, '_headers'), `/*
  X-Robots-Tag: noindex, nofollow, noarchive
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Cache-Control: no-cache
`);
fs.writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');

console.log(`site: ${weeks.length} archived weeks (${weeks.filter(w => w.html).length} pages, ${weeks.filter(w => w.pdf).length} PDFs), current ${current ? current.tag : 'not in archive'}, ahead ${h.items.length} items, ${h.errors.length} horizon problems`);
