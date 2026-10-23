/**
 * Checks on the week-ahead page itself.
 *
 * Every one of these exists because the corresponding failure shipped. They
 * are cheap, they run before publishing, and each names what breaks so the
 * message is useful at 6am rather than a bare assertion number.
 *
 * A guard that cannot fail is worse than no guard, because it reads as
 * coverage. Each of these has been shown to fire on a real bad input.
 */

import { countMojibake } from './paths.mjs';

/** Monday of the week containing `d`. Sunday rolls BACK six days, not forward. */
export function mondayOf(d) {
  const date = new Date(d);
  date.setHours(12, 0, 0, 0); // avoid DST edges shifting the date
  const dow = date.getDay(); // 0 = Sunday
  date.setDate(date.getDate() + (dow === 0 ? -6 : 1 - dow));
  return date;
}

export function weekTag(d) {
  const m = mondayOf(d);
  const pad = (n) => String(n).padStart(2, '0');
  return `${m.getFullYear()}-${pad(m.getMonth() + 1)}-${pad(m.getDate())}`;
}

/** What the masthead claims about its own freshness. */
export function contentStamp(html) {
  const m = html.match(/<span>(Updated[^<]*)<\/span>/);
  return m ? m[1] : '(no stamp found)';
}

/**
 * Fitness checks that must pass before the page is printed or deployed.
 * Returns an array of human-readable failures; empty means fit to publish.
 */
export function fitnessFailures(html) {
  const fail = [];

  // Without a doctype the browser uses quirks mode, where <table> does NOT
  // inherit font-family from <body> - the horizon table silently falls back
  // to Times New Roman while the rest of the page stays sans.
  if (!/^\s*<!doctype html>/i.test(html)) {
    fail.push('no <!DOCTYPE html> - quirks mode renders tables in serif');
  }

  // The file being valid UTF-8 is not enough; with nothing declaring it, a
  // browser opening it from disk falls back to the system codepage and every
  // accented name renders as two garbage characters.
  if (!/<meta[^>]+charset/i.test(html)) {
    fail.push('no charset declared - accented names render as garbage');
  }

  const mojibake = countMojibake(html);
  if (mojibake > 0) {
    fail.push(`${mojibake} mojibake characters - the page is already corrupted`);
  }

  return fail;
}

/**
 * Which week does this page belong to, and is it safe to file it there?
 *
 * THE PAGE DECLARES ITS OWN WEEK. The <h1> ("Week of October 19") is the
 * archive key - not the run date.
 *
 * An earlier version took the key from the run date via mondayOf(), which rolls
 * a Sunday BACK to the previous Monday. That is correct ISO-week membership and
 * wrong for a brief: the brief is built on Sunday for the week that starts
 * tomorrow, so every legitimate Sunday publish was keyed to the week that was
 * ending, and the mismatch guard then refused it. The self-test asserted the
 * broken behavior as correct. The 2026-10-18 scheduled run found it by reading
 * the code, which is a fair summary of how much the test was worth.
 *
 * What the run date IS good for is catching a stale page. A page may be filed
 * when its week is the current week or the next one. That allows building ahead
 * on a Friday or a Sunday, and refuses a page left over from weeks ago - the
 * false-record failure this guard exists for. A record filed under the wrong
 * week is worse than a missing one, because it reads as true.
 *
 * Returns { tag, warning? } on success, { error } on refusal.
 */
export function resolveArchiveWeek(html, now, explicitTag = null) {
  const thisWeek = weekTag(now);
  const nextMonday = mondayOf(now);
  nextMonday.setDate(nextMonday.getDate() + 7);
  const nextWeek = weekTag(nextMonday);

  const m = html.match(/<h1>\s*Week of\s+([A-Za-z]+)\s+(\d{1,2})\s*<\/h1>/);
  if (!m) {
    return {
      tag: explicitTag || thisWeek,
      warning:
        `Page has no "Week of ..." heading, so it cannot say which week it is. ` +
        `Filing by ${explicitTag ? '--week-of' : 'run date'} as ${explicitTag || thisWeek}.`,
    };
  }

  // The heading carries no year. Choose the year that puts the date nearest to
  // now, so "Week of January 4" built on December 31 lands in the new year
  // rather than eleven months in the past.
  let best = null;
  for (const y of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
    const d = new Date(`${m[1]} ${m[2]}, ${y} 12:00:00`);
    if (Number.isNaN(d.getTime())) continue;
    if (!best || Math.abs(d - now) < Math.abs(best - now)) best = d;
  }
  if (!best) return { error: `Could not read a date from the page heading "Week of ${m[1]} ${m[2]}".` };

  const pageTag = weekTag(best);
  const title = `"Week of ${m[1]} ${m[2]}"`;

  if (explicitTag && explicitTag !== pageTag) {
    return {
      error:
        `--week-of ${explicitTag} disagrees with the page, which is titled ${title} (${pageTag}). ` +
        `Fix whichever is wrong; do not file a page under a week it does not describe.`,
    };
  }

  if (pageTag !== thisWeek && pageTag !== nextWeek) {
    const stale = pageTag < thisWeek;
    return {
      error: stale
        ? `Page is titled ${title} (${pageTag}), which has already passed - this week is ` +
          `${thisWeek}. Refusing to file stale content as current. Rebuild the page from sources.`
        : `Page is titled ${title} (${pageTag}), more than a week ahead of ${thisWeek}. ` +
          `Check the heading before filing.`,
    };
  }

  return { tag: pageTag };
}
