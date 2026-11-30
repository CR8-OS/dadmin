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
import { mondayOf, weekTag, fitnessFailures, resolveArchiveWeek, contentStamp } from './lib/page.mjs';
import { countMojibake, fileUrl, parseArgs } from './lib/paths.mjs';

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

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
