#!/usr/bin/env node
/**
 * Prove the guards can actually fire.
 *
 * "Never write an assertion that cannot fail." A week-mismatch guard once
 * compared day numbers with a +/-6 day tolerance, and a week is seven days -
 * so every stale page passed while the check read as coverage. These tests
 * feed each guard something bad and require it to complain.
 *
 * No test framework: this must run anywhere Node runs, with no install step.
 *
 * Usage: node scripts/selftest.mjs
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { spawnSync } from 'child_process';
import { parseExportName, matchGroupFolder, readZip, chatTextOf } from './lib/whatsapp-files.mjs';
import { mondayOf, weekTag, fitnessFailures, resolveArchiveWeek, contentStamp } from './lib/page.mjs';
import { countMojibake, fileUrl, parseArgs } from './lib/paths.mjs';
import { parseArchive, injectNav, validateHorizon, packRows, packSpans, weekBuckets } from './lib/site.mjs';
import { renderAhead, renderArchive } from './lib/site-pages.mjs';

let passed = 0;
let failed = 0;

function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { passed++; console.log(`  ok    ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}\n          expected ${JSON.stringify(expected)}\n          got      ${JSON.stringify(actual)}`); }
}

function truthy(name, value) {
  if (value) { passed++; console.log(`  ok    ${name}`); }
  else { failed++; console.log(`  FAIL  ${name} (expected truthy, got ${JSON.stringify(value)})`); }
}

console.log('\nweek maths (ISO week membership)');
// mondayOf() answers "which Monday-to-Sunday week does this date sit in", so a
// Sunday belongs to the week that started six days earlier. That is correct
// here and is NOT the archive key - see resolveArchiveWeek below. These tests
// used to be the only week tests, and they asserted this rollback as the right
// way to file a Sunday brief. It was not.
check('Monday of a Monday',    weekTag(new Date('2026-09-14T12:00:00')), '2026-09-14');
check('Monday of a Tuesday',   weekTag(new Date('2026-09-15T12:00:00')), '2026-09-14');
check('Monday of a Saturday',  weekTag(new Date('2026-09-19T12:00:00')), '2026-09-14');
check('Monday of a SUNDAY',    weekTag(new Date('2026-09-20T12:00:00')), '2026-09-14');
check('next Monday is its own week', weekTag(new Date('2026-09-21T12:00:00')), '2026-09-21');
truthy('mondayOf returns a Monday', mondayOf(new Date('2026-09-20T12:00:00')).getDay() === 1);

console.log('\nfitness guards must FIRE on bad input');
const good = '<!DOCTYPE html>\n<meta charset="utf-8">\n<h1>Week of September 14</h1>';
check('a good page has no failures', fitnessFailures(good), []);
truthy('missing doctype is caught',  fitnessFailures('<meta charset="utf-8">').some((f) => /DOCTYPE/.test(f)));
truthy('missing charset is caught',  fitnessFailures('<!DOCTYPE html><h1>x</h1>').some((f) => /charset/.test(f)));
truthy('mojibake is caught',         fitnessFailures(good + 'Ã©lodie').some((f) => /mojibake/.test(f)));

console.log('\narchive week comes from the page, and stale pages are refused');
const h1 = (s) => `<h1>Week of ${s}</h1>`;
const at = (s) => new Date(s);

// THE REGRESSION. 2026-10-18 is a Sunday. The brief built that morning covers
// the week starting Monday the 19th and must file there. The old code keyed it
// to the 12th and then refused it, on every Sunday, forever.
check('Sunday build for the coming week files under the coming week',
  resolveArchiveWeek(h1('October 19'), at('2026-10-18T08:00:00')).tag, '2026-10-19');

check('Sunday may still file the week that is ending',
  resolveArchiveWeek(h1('October 12'), at('2026-10-18T08:00:00')).tag, '2026-10-12');

// The real Oct 9 build: a Friday, building next week's page ahead.
check('Friday build-ahead files under next week',
  resolveArchiveWeek(h1('October 12'), at('2026-10-09T12:00:00')).tag, '2026-10-12');

truthy('a page from weeks ago is refused as stale',
  /already passed/.test(resolveArchiveWeek(h1('September 14'), at('2026-10-22T12:00:00')).error || ''));
truthy("last week's page is refused on a Thursday",
  /already passed/.test(resolveArchiveWeek(h1('October 12'), at('2026-10-22T12:00:00')).error || ''));
truthy('a page more than a week ahead is refused',
  /more than a week ahead/.test(resolveArchiveWeek(h1('November 16'), at('2026-10-22T12:00:00')).error || ''));

// The heading has no year. Building "Week of January 4" on New Year's Eve must
// land in the new year, not eleven months in the past.
check('year rolls over across New Year',
  resolveArchiveWeek(h1('January 4'), at('2026-12-31T12:00:00')).tag, '2027-01-04');

check('--week-of that agrees with the page is accepted',
  resolveArchiveWeek(h1('October 19'), at('2026-10-18T08:00:00'), '2026-10-19').tag, '2026-10-19');
truthy('--week-of that disagrees with the page is refused',
  /disagrees with the page/.test(resolveArchiveWeek(h1('October 19'), at('2026-10-18T08:00:00'), '2026-10-12').error || ''));

const noHeading = resolveArchiveWeek('<p>no heading</p>', at('2026-10-22T12:00:00'));
check('a page with no heading falls back to the run week', noHeading.tag, '2026-10-19');
truthy('...and says so rather than filing silently', /no "Week of/.test(noHeading.warning || ''));

console.log('\nencoding');
check('clean text has no mojibake', countMojibake('Elodie - Apero'), 0);
truthy('double-encoded text is detected', countMojibake('Ã©lodie') > 0);
truthy('replacement char is detected', countMojibake('caf�') > 0);

console.log('\nstamp + args');
check('reads the content stamp', contentStamp('<span>Updated Tue Sep 15, 2:30 PM</span>'), 'Updated Tue Sep 15, 2:30 PM');
check('missing stamp says so', contentStamp('<span>nope</span>'), '(no stamp found)');
check('parses flags', parseArgs(['--stamp-now', '--week-of', '2026-09-14']), { _: [], 'stamp-now': true, 'week-of': '2026-09-14' });

console.log('\nfile urls are platform-correct');
truthy('file url has a scheme', fileUrl('.').startsWith('file:///'));

console.log('\nthe docs Claude copies from are clean');
// 2.1.0's encoding repair turned the spec's em dashes into a lone box character (U+2550), and the composed page
// inherited hundreds of them. Runs of box characters are deliberate rules in CSS comments; a single one sitting
// between ordinary characters is a damaged dash.
const loneBox = (s) => (s.match(/[^═─]═[^═─]/g) || []).length;
check('a damaged dash is detected', loneBox('urgent ═ the urgency'), 1);
check('a deliberate rule is not', loneBox('/* ══════ */'), 0);
{
  const docs = fs.readdirSync(new URL('../reference/', import.meta.url)).filter(f => f.endsWith('.md'))
    .map(f => [f, fs.readFileSync(new URL('../reference/' + f, import.meta.url), 'utf8')]);
  truthy('found the reference docs', docs.length > 3);
  for (const [f, s] of docs) check(`reference/${f} has no damaged dashes`, loneBox(s), 0);
}

console.log('\nsite: archive, view bar, horizon');
check('archive keeps dated weeks, pairs pdf+html, newest first, skips (current)',
  parseArchive(['Week Ahead 2026-09-14.pdf', 'Week Ahead (current).pdf', 'Week Ahead 2026-11-30.html', 'Week Ahead 2026-11-30.pdf', 'notes.txt', 'Week Ahead 2026-13-45.pdf']),
  [{ tag: '2026-11-30', pdf: 'Week Ahead 2026-11-30.pdf', html: 'Week Ahead 2026-11-30.html' }, { tag: '2026-09-14', pdf: 'Week Ahead 2026-09-14.pdf', html: null }]);
{
  // The real page has no <body> tag but mentions one in a comment; the bar must not land inside the comment.
  const art = '<!DOCTYPE html>\n<!-- quirks mode, where <table> does not inherit from <body>. -->\n<html lang="en">\n<style>a{}</style>\n<div class="wrap">X</div>';
  const out = injectNav(art, 'week', 0);
  truthy('view bar is not hidden inside a comment', out.indexOf('<nav class="dn"') > out.indexOf('-->'));
  truthy('view bar comes right after the styles, before content', out.indexOf('<nav class="dn"') < out.indexOf('<div class="wrap">') && out.indexOf('<nav class="dn"') > out.indexOf('a{}'));
  const doc = '<html><head><title>t</title></head><body class="x"><p>hi</p></body></html>';
  const o2 = injectNav(doc, 'archive', 2, 'Archived week');
  truthy('with a real body, the bar opens the body', o2.includes('<body class="x"><nav class="dn"'));
  truthy('with a head, its style goes in the head', o2.indexOf('dadmin-nav') < o2.indexOf('</head>'));
  truthy('archived pages link two levels up', o2.includes('href="../../ahead/"'));
  truthy('the current view is marked', /href="\.\.\/\.\.\/weeks\/" aria-current="page"/.test(o2));
}
{
  const today = '2026-11-30';
  const v = validateHorizon({ from: '2026-11-30', to: '2027-05-31', items: [
    { lane: 'school', title: 'Winter break', start: '2026-12-21', end: '2027-01-01', kind: 'closure' },
    { lane: 'pets', title: 'x', start: '2026-12-01' },
    { lane: 'travel', title: 'Backwards', start: '2027-01-05', end: '2027-01-02' },
    { lane: 'family', title: 'Too far', start: '2027-09-01' },
    { lane: 'deadlines', title: '', start: '2026-12-02' },
    { lane: 'appointments', title: 'Dentist', start: '2026-12-03' },
  ] }, { today });
  check('horizon keeps only drawable items', v.items.map(i => i.title), ['Dentist', 'Winter break']);
  check('horizon reports each dropped item', v.errors.length, 4);
  truthy('an unknown lane is named in the error', v.errors.some(e => e.includes('"pets"')));
  check('no items array is an error, not a crash', validateHorizon({}, { today }).errors, ['horizon.json has no items array']);
  const p = packRows([{ start: '2026-12-01', end: '2026-12-10' }, { start: '2026-12-05', end: '2026-12-06' }, { start: '2027-02-01', end: '2027-02-01' }]);
  check('overlapping items stack, distant ones reuse a row', [p.rows, p.items.map(i => i.row)], [2, [0, 1, 0]]);
  check('single-day items close together do not collide', packRows([{ start: '2026-12-01', end: '2026-12-01' }, { start: '2026-12-04', end: '2026-12-04' }]).rows, 2);
  // A label flipped to the left near the right edge occupies space before its date; packing must see that.
  check('a span reaching left is not stacked onto what it would cover', packSpans([{ n: 'a' }, { n: 'b' }], it => it.n === 'a' ? [10, 40] : [35, 60]).rows, 2);
  check('spans that only touch share a row', packSpans([{ n: 'a' }, { n: 'b' }], it => it.n === 'a' ? [10, 40] : [40, 60]).rows, 1);
  const wb = weekBuckets('2026-12-02', '2026-12-20', [{ start: '2026-12-06', end: '2026-12-08', title: 'span' }]);
  check('weeks start on the Monday before the range', wb.map(w => w.monday), ['2026-11-30', '2026-12-07', '2026-12-14']);
  check('an item crossing a week boundary shows in both weeks', wb.map(w => w.items.length), [1, 1, 0]);
  const html = renderAhead(validateHorizon({ items: [{ lane: 'family', title: '<img src=x onerror=alert(1)>', start: '2026-12-05' }] }, { today }), { today });
  truthy('titles are escaped on the Ahead page', !html.includes('<img src=x') && html.includes('&lt;img src=x'));
  const lk = validateHorizon({ items: [
    { lane: 'school', title: 'Form', start: '2026-12-02', link: { url: 'https://forms.example.org/a?x=1&y=2', label: 'Sign the form' } },
    { lane: 'school', title: 'Bad link', start: '2026-12-03', link: { url: 'javascript:alert(1)' } },
    { lane: 'school', title: 'Bare', start: '2026-12-04', link: 'https://example.org/b' },
    { lane: 'school', title: 'Quote in address', start: '2026-12-05', link: 'https://example.org/"onmouseover="x' },
  ] }, { today });
  check('an https link is kept with its label; a bare url gets "Open"', lk.items.map(i => i.link && i.link.label), ['Sign the form', null, 'Open', null]);
  check('non-https and quote-bearing addresses are dropped with a reason, items kept', [lk.items.length, lk.errors.filter(e => e.includes('link dropped')).length], [4, 2]);
  const lh = renderAhead(lk, { today });
  truthy('link addresses are escaped into the page', lh.includes('data-u="https://forms.example.org/a?x=1&amp;y=2"') && !lh.includes('javascript:alert') && !lh.includes('onmouseover'));
  truthy('the archive marks this week', renderArchive([{ tag: '2026-11-30', html: 'Week Ahead 2026-11-30.html', pdf: null, stamp: 'Updated Mon Nov 30' }], { currentTag: '2026-11-30' }).includes('This week'));
}

console.log('\nwhatsapp exports: naming, matching, unzipping, filing');
{
  check('the extension\'s name is parsed', parseExportName('First Grade 2026-27 🍎__2026-11-30_1446.zip'), { chat: 'First Grade 2026-27 🍎', stamp: '2026-11-30_1446', ext: 'zip' });
  check('a uniquified duplicate still parses', parseExportName('family__2026-11-30_1449 (1).zip')?.stamp, '2026-11-30_1449');
  check('WhatsApp\'s own name uses the file time', parseExportName('WhatsApp Chat - Family.zip', new Date(2026, 10, 30, 9, 5)), { chat: 'Family', stamp: '2026-11-30_0905', ext: 'zip' });
  check('anything else is left alone', parseExportName('holiday photos.zip', new Date()), null);
  const folders = ['whatsapp- first grade 2026-27', 'whatsapp-family', 'archive-2025'];
  check('a chat finds its hand-made folder despite case, emoji and prefix', [matchGroupFolder('First Grade 2026-27 🍎', folders), matchGroupFolder('Family', folders)], ['whatsapp- first grade 2026-27', 'whatsapp-family']);
  check('a new chat matches nothing', matchGroupFolder('Soccer parents', folders), null);
  check('a fuller chat name finds the one folder it contains', matchGroupFolder('Jammet Family', folders), 'whatsapp-family');
  check('two folders that could fit means no guess', matchGroupFolder('Jammet Family', [...folders, 'jammet']), null);

  // Build a real zip in memory: one deflated .txt, one stored .md, with a data-descriptor-style local header.
  const zipOf = (files) => {
    const locals = [], central = []; let off = 0;
    for (const [name, text, deflate] of files) {
      const raw = Buffer.from(text), body = deflate ? zlib.deflateRawSync(raw) : raw, nb = Buffer.from(name);
      const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(deflate ? 8 : 0, 8); lh.writeUInt16LE(nb.length, 26);
      const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(deflate ? 8 : 0, 10); ch.writeUInt32LE(body.length, 20);
      ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
      locals.push(lh, nb, body); central.push(ch, nb); off += 30 + nb.length + body.length;
    }
    const cd = Buffer.concat(central), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
    return Buffer.concat([...locals, cd, end]);
  };
  const z = zipOf([['chat.txt', '11/30/26, 2:46 PM - Priya: Picnic moved to Saturday!\nBring a coat', true], ['chat.md', '# md', false]]);
  const entries = readZip(z);
  check('the zip reader inflates and keeps stored entries', entries.map(e => [e.name, e.data.toString()]), [['chat.txt', '11/30/26, 2:46 PM - Priya: Picnic moved to Saturday!\nBring a coat'], ['chat.md', '# md']]);
  check('the chat text is the .txt', chatTextOf(entries).name, 'chat.txt');

  // End to end on temp folders: a newer export lands, an older one only archives, the hand-made folder is reused.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dadmin-wa-'));
  const dl = path.join(tmp, 'dl'), dataDir = path.join(tmp, 'data');
  fs.mkdirSync(dl); fs.mkdirSync(path.join(dataDir, 'whatsapp', 'whatsapp- first grade 2026-27'), { recursive: true });
  const filer = () => spawnSync(process.execPath, [new URL('./file-whatsapp-exports.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), '--from', dl],
    { encoding: 'utf8', env: { ...process.env, DADMIN_DATA: dataDir, DADMIN_ARCHIVE: tmp, DADMIN_PAGE: path.join(tmp, 'p.html') } });
  // Two separate runs, newest first: an older export found later must not overwrite what is filed.
  fs.writeFileSync(path.join(dl, 'First Grade 2026-27 🍎__2026-11-30_1446.zip'), z);
  const r = filer();
  fs.writeFileSync(path.join(dl, 'First Grade 2026-27 🍎__2026-11-01_0900.zip'), zipOf([['chat.txt', 'OLD', true]]));
  const r2 = filer();
  const g = path.join(dataDir, 'whatsapp', 'whatsapp- first grade 2026-27');
  check('the filer exits cleanly', [r.status, r2.status], [0, 0]);
  check('an older export found later does not replace the newer one', fs.existsSync(path.join(g, 'chat.txt')) && fs.readFileSync(path.join(g, 'chat.txt'), 'utf8').startsWith('11/30/26'), true);
  check('both zips are archived and Downloads is cleared', [fs.readdirSync(path.join(g, 'archive')).length, fs.readdirSync(dl).length], [2, 0]);
  truthy('the filer prints the group and time, not chat content', !/Priya|Picnic/.test(r.stdout));
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
