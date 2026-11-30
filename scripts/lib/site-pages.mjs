// The archive and Ahead pages. Pure: data in, HTML string out.
// Design follows reference/week-ahead-artifact.md: one typeface, six sizes with an 11px floor, colour for today
// and deadlines only, category as a dot plus a word, both themes, tabular numerals, prints cleanly.
import { LANES, esc, longDate, addDays, daysBetween, packSpans, weekBuckets, navHtml, NAV_CSS } from './site.mjs';

const FONT = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@300..800&display=swap">';

// Tokens copied from the page spec so all three views match. Light first, dark by preference or data-theme.
const LIGHT = '--paper:#E7E5DD;--card:#FFFFFF;--card-2:#EFECE2;--sunk:#D8D5CB;--tint:#FAEBE6;--ink:#121415;--ink-2:#3F4547;--ink-3:#5C6366;--rule:#C9C6BC;--rule-2:#A29E94;--mark:#97281D;--mark-bg:#F2DBD5;--school:#35578A;--medical:#8A3B49;--activity:#7A5622;--social:#2B6344;--travel:#275E69;--closure:#97281D;';
const DARK = '--paper:#0C0E0F;--card:#1E2325;--card-2:#171B1C;--sunk:#060809;--tint:#37211D;--ink:#F1F3F3;--ink-2:#BAC1C4;--ink-3:#949B9F;--rule:#343A3C;--rule-2:#4C5356;--mark:#FF9585;--mark-bg:#452A26;--school:#A6C1EE;--medical:#EDA4B0;--activity:#E8C184;--social:#8DD2AB;--travel:#87CCD7;--closure:#FF9585;';
const BASE_CSS = `:root{${LIGHT}--s1:11px;--s2:13px;--s3:15px;--s4:17px;--s5:22px;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${DARK}}}
:root[data-theme="dark"]{${DARK}}
*,*::before,*::after{box-sizing:border-box}
button,input,select{font:inherit;color:inherit}
body{background:var(--paper);color:var(--ink);font-family:"Atkinson Hyperlegible Next","Atkinson Hyperlegible",-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;font-size:var(--s3);line-height:1.5;margin:0;padding:0 16px;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
.wrap{max-width:1120px;margin:0 auto;padding-block:28px 72px}
.masthead{margin-bottom:28px}
.masthead h1{font-size:clamp(30px,6vw,42px);font-weight:800;letter-spacing:-.022em;line-height:1.05;margin:0}
.masthead .meta{font-size:var(--s2);color:var(--ink-2);margin-top:10px;max-width:72ch}
h2{font-size:var(--s1);font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:var(--ink-2);margin:0 0 12px}
a{color:inherit}
.dot{display:inline-block;width:5px;height:5px;border-radius:50%;background:currentColor;vertical-align:middle;margin-right:6px}
${NAV_CSS}
@media print{body{background:#fff;padding:0}.noprint{display:none!important}}`;

function shell({ title, active, depth, body, css = '', script = '' }) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title>${FONT}
<style>${BASE_CSS}${css}</style></head>
<body>${navHtml(active, depth)}<div class="wrap">${body}</div>${script ? `<script>${script}</script>` : ''}</body></html>
`;
}

// ---- archive --------------------------------------------------------------------------------------------------
// weeks: [{tag, html, pdf, stamp}] newest first; currentTag marks this week.
export function renderArchive(weeks, { currentTag, household = '' } = {}) {
  const byMonth = new Map();
  for (const w of weeks) { const k = w.tag.slice(0, 7); if (!byMonth.has(k)) byMonth.set(k, []); byMonth.get(k).push(w); }
  const monthName = (k) => new Date(k + '-15T12:00:00Z').toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const card = (w) => {
    const cur = w.tag === currentTag;
    const links = [w.html ? `<a href="${w.tag}/">Page</a>` : '', w.pdf ? `<a href="${encodeURIComponent(w.pdf)}">PDF</a>` : ''].filter(Boolean).join('');
    return `<li class="wk${cur ? ' cur' : ''}"><div class="wk-h"><span class="wk-t">Week of ${esc(longDate(w.tag))}</span>${cur ? '<span class="tag">This week</span>' : ''}</div>`
      + `<div class="wk-m">${w.stamp ? esc(w.stamp) : (w.html ? '' : 'PDF only')}</div><div class="wk-l">${links}</div></li>`;
  };
  const body = `<header class="masthead"><h1>Archive</h1><div class="meta">${household ? esc(household) + ' · ' : ''}${weeks.length} week${weeks.length === 1 ? '' : 's'}, newest first. Each page is frozen as it was published that week.</div></header>`
    + (weeks.length ? [...byMonth].map(([k, ws]) => `<section class="mo"><h2>${esc(monthName(k))}</h2><ul class="wks">${ws.map(card).join('')}</ul></section>`).join('')
      : '<p>No weeks archived yet.</p>');
  const css = `.mo{margin-bottom:28px}.wks{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
.wk{background:var(--card);border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:6px}
.wk.cur{background:var(--tint)}.wk-h{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.wk-t{font-size:var(--s4);font-weight:700}.tag{font-size:var(--s1);font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--mark)}
.wk-m{font-size:var(--s2);color:var(--ink-2);min-height:1.5em}.wk-l{display:flex;gap:8px;margin-top:2px}
.wk-l a{font-size:var(--s2);font-weight:600;text-decoration:none;border:1px solid var(--rule-2);border-radius:999px;padding:6px 12px;min-height:32px;display:inline-flex;align-items:center}
.wk-l a:hover{background:var(--card-2)}`;
  return shell({ title: 'Archive', active: 'archive', depth: 1, body, css });
}

// ---- ahead ------------------------------------------------------------------------------------------------------
// h: validateHorizon() output. today: YYYY-MM-DD. The months view is drawn server-side as positioned bars;
// the weeks view is a list. A toggle switches between them; narrow screens start on weeks.
export function renderAhead(h, { today, generated = '', problems = 0 } = {}) {
  const span = daysBetween(h.from, h.to) + 1;
  const pct = (d) => (Math.min(Math.max(daysBetween(h.from, d), 0), span) / span * 100).toFixed(3);
  const laneOf = Object.fromEntries(LANES.map(l => [l.id, l]));
  const range = (it) => it.start === it.end ? shortDate(it.start) : `${shortDate(it.start)} – ${shortDate(it.end)}`;
  const data = (it) => `data-t="${esc(it.title)}" data-l="${esc(laneOf[it.lane].label)}" data-r="${esc(range(it))}" data-d="${esc(it.detail)}" data-s="${esc(it.source)}"`
    + (it.link ? ` data-u="${esc(it.link.url)}" data-ul="${esc(it.link.label)}"` : '');

  // month ticks
  const ticks = []; const lines = [];
  for (let d = h.from.slice(0, 8) + '01'; d <= h.to; d = addMonths(d, 1)) {
    // The range rarely starts on the 1st. Its partial first month is labelled only if there is room before the
    // next month's label (about two weeks), otherwise "Nov" and "Dec" print on top of each other.
    if (d < h.from && daysBetween(h.from, addMonths(d, 1)) < 14) continue;
    const left = d >= h.from ? pct(d) : '0';
    ticks.push(`<div class="tick" style="left:${left}%"><span>${esc(monthShort(d < h.from ? h.from : d))}</span></div>`);
    if (d > h.from) lines.push(`<div class="ml" style="left:${left}%"></div>`);
  }
  const todayLine = today >= h.from && today <= h.to ? `<div class="now" style="left:${pct(today)}%" title="Today"></div>` : '';

  // Layout is estimated for the track's typical desktop width (it never gets narrower than 720px; wider screens
  // only add room). A bar too short for its name draws the name beside it, and packing reserves that space.
  const PX_PER_DAY = 900 / span, labelPx = (it) => it.title.length * 7.2 + 28;
  const days = (it) => daysBetween(it.start, it.end) + 1;
  const fits = (it) => it.start !== it.end && days(it) * PX_PER_DAY >= labelPx(it);
  // On-screen span of an item in days from the range start, label included. A label that would run off the
  // right edge is drawn on the left of its marker instead, and its span reaches left to match.
  const labelDays = (it) => Math.ceil(labelPx(it) / PX_PER_DAY) + 1;
  const flips = (it) => !fits(it) && daysBetween(h.from, it.end) + 1 + labelDays(it) > span;
  const spanOf = (it) => {
    const s = daysBetween(h.from, it.start), e = daysBetween(h.from, it.end) + 1;
    return fits(it) ? [s, e] : flips(it) ? [s - labelDays(it), e] : [s, e + labelDays(it)];
  };

  const lanesHtml = LANES.map(l => {
    const its = h.items.filter(it => it.lane === l.id);
    const { rows, items } = packSpans(its, spanOf);
    const bars = items.map(it => {
      const left = pct(it.start); const width = Math.max(Number(pct(addDays(it.end, 1))) - Number(left), 0.6).toFixed(3);
      const shape = it.start === it.end ? ' one' : fits(it) ? '' : ' short';
      const flip = shape && flips(it) ? ' flip' : '';
      return `<button class="bar k-${it.kind}${shape}${flip}" style="left:${left}%;${shape === ' one' ? '' : `width:${width}%;`}top:${it.row * 30 + 6}px" ${data(it)}><span>${esc(it.title)}</span></button>`;
    }).join('');
    return `<div class="lane" style="--c:var(${l.token})"><div class="lab"><span class="dot"></span>${esc(l.label)}<em>${its.length}</em></div>`
      + `<div class="track" style="height:${Math.max(rows, 1) * 30 + 12}px">${bars || '<span class="none">Nothing yet</span>'}</div></div>`;
  }).join('');

  const weeks = weekBuckets(h.from, h.to, h.items).map(w => {
    const cur = today >= w.monday && today <= addDays(w.monday, 6);
    const list = w.items.length ? `<ul>${w.items.map(it => `<li style="--c:var(${laneOf[it.lane].token})"><button class="li k-${it.kind}" ${data(it)}><span class="dot"></span><span class="ll">${esc(laneOf[it.lane].label)}</span><span class="lt">${esc(it.title)}</span><span class="lr">${esc(range(it))}</span></button></li>`).join('')}</ul>` : '<p class="quiet">Nothing on the horizon yet.</p>';
    return `<section class="wkrow${cur ? ' cur' : ''}"><h3>Week of ${esc(longDate(w.monday))}${cur ? ' <span class="tag">This week</span>' : ''}</h3>${list}</section>`;
  }).join('');

  const meta = `Next ${Math.round(span / 30.4)} months, ${esc(shortDate(h.from))} to ${esc(shortDate(h.to))}. ${h.items.length} item${h.items.length === 1 ? '' : 's'}.`
    + (generated ? ` Updated ${esc(generated)}.` : '') + (problems ? ` <strong>${problems} item${problems === 1 ? ' was' : 's were'} left off because they could not be read.</strong>` : '');
  const body = `<header class="masthead"><h1>Ahead</h1><div class="meta">${meta}</div></header>
<div class="views noprint" role="tablist" aria-label="Ahead views"><button role="tab" id="t-m" aria-selected="true" aria-controls="v-m">Months</button><button role="tab" id="t-w" aria-selected="false" aria-controls="v-w">Weeks</button></div>
<section id="v-m" role="tabpanel" aria-labelledby="t-m"><div class="gantt"><div class="axis"><div class="lab"></div><div class="ticks">${ticks.join('')}</div></div>
<div class="body">${lanesHtml}<div class="overlay"><div class="lab"></div><div class="ol">${lines.join('')}${todayLine}</div></div></div></div></section>
<section id="v-w" role="tabpanel" aria-labelledby="t-w" hidden>${weeks}</section>
<aside id="detail" class="detail" hidden aria-live="polite"></aside>`;

  const css = `.views{display:inline-flex;gap:4px;background:var(--card-2);border-radius:999px;padding:4px;margin-bottom:16px}
.views button{border:0;background:none;padding:8px 16px;border-radius:999px;font-weight:600;font-size:var(--s2);cursor:pointer;min-height:36px}
.views button[aria-selected="true"]{background:var(--ink);color:var(--paper)}
.gantt{background:var(--card);border-radius:12px;padding:8px 12px 12px;overflow-x:auto}
.axis,.lane,.overlay{display:grid;grid-template-columns:150px minmax(720px,1fr)}
.axis{position:sticky;top:0;background:var(--card);z-index:2}
.ticks{position:relative;height:28px}.tick{position:absolute;top:0;bottom:0;border-left:1px solid var(--rule)}
.tick span{position:absolute;left:6px;top:6px;font-size:var(--s1);font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-2);white-space:nowrap}
.body{position:relative}.lane{border-top:1px solid var(--rule)}
.lab{font-size:var(--s2);font-weight:700;padding:10px 8px 10px 0;color:var(--c,var(--ink));position:sticky;left:0;background:var(--card);z-index:1}
.lab em{font-style:normal;font-weight:400;color:var(--ink-3);margin-left:6px}
.track{position:relative}.ml{position:absolute;top:0;bottom:0;border-left:1px solid var(--rule);opacity:.6}
.none{position:absolute;left:8px;top:8px;font-size:var(--s2);color:var(--ink-3)}
.bar{position:absolute;height:24px;border:0;border-radius:6px;padding:0 8px;text-align:left;cursor:pointer;background:color-mix(in srgb,var(--c) 18%,var(--card));color:var(--ink);font-size:var(--s2);line-height:24px;overflow:visible;white-space:nowrap;box-shadow:inset 3px 0 0 var(--c)}
.bar span{display:block;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.bar.one{width:auto;max-width:220px;background:none;box-shadow:none;padding-left:14px}
.bar.one::before{content:"";position:absolute;left:2px;top:8px;width:8px;height:8px;border-radius:50%;background:var(--c)}
.bar.one span{max-width:200px}
.bar.short span{position:absolute;left:calc(100% + 6px);top:0;max-width:none;overflow:visible;color:var(--ink)}
.bar.short.flip span{left:auto;right:calc(100% + 6px)}
.bar.one.flip{transform:translateX(-100%);padding-left:0;padding-right:14px;text-align:right}
.bar.one.flip::before{left:auto;right:2px}
.bar.k-deadline::before{border-radius:1px;transform:rotate(45deg);background:var(--mark)}
.bar.k-closure{box-shadow:inset 3px 0 0 var(--closure);background:var(--mark-bg)}
.bar.k-window{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--c) 22%,var(--card)) 0 6px,color-mix(in srgb,var(--c) 10%,var(--card)) 6px 12px)}
.bar:focus-visible,.li:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.overlay{position:absolute;inset:0;pointer-events:none}.overlay .lab{background:none}.ol{position:relative}
.now{position:absolute;top:-28px;bottom:0;border-left:2px solid var(--mark)}
.now::before{content:"Today";position:absolute;top:2px;left:4px;font-size:var(--s1);font-weight:700;color:var(--mark);text-transform:uppercase;letter-spacing:.08em}
.wkrow{background:var(--card);border-radius:12px;padding:12px 16px;margin-bottom:8px}.wkrow.cur{background:var(--tint)}
.wkrow h3{font-size:var(--s3);margin:0 0 6px}.tag{font-size:var(--s1);font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--mark)}
.wkrow ul{list-style:none;margin:0;padding:0}
.li{display:grid;grid-template-columns:auto 9.5em 1fr auto;gap:8px;align-items:baseline;width:100%;text-align:left;border:0;background:none;padding:6px 0;cursor:pointer;border-top:1px solid var(--rule)}
.wkrow li:first-child .li{border-top:0}.li .dot{color:var(--c)}.ll{font-size:var(--s1);font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-2)}
.lr{font-size:var(--s2);color:var(--ink-2);white-space:nowrap}.li.k-deadline .lt{font-weight:700}.li.k-closure .lt{color:var(--closure);font-weight:700}
.quiet{color:var(--ink-3);font-size:var(--s2);margin:0}
.detail{position:sticky;bottom:12px;margin-top:16px;background:var(--card);border:1px solid var(--rule-2);border-radius:12px;padding:14px 16px;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:72ch}
.detail .x{float:right;border:0;background:none;font-size:var(--s4);cursor:pointer;min-width:36px;min-height:36px}
.detail .dl{font-size:var(--s1);font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-2)}
.detail h3{font-size:var(--s4);margin:2px 0 4px}.detail p{margin:6px 0 0}.detail .src{font-size:var(--s2);color:var(--ink-3)}
.detail .go{display:inline-flex;align-items:center;min-height:36px;padding:6px 14px;border-radius:999px;background:var(--ink);color:var(--paper);font-weight:700;font-size:var(--s2);text-decoration:none}
.bar[data-u] span::after,.li[data-u] .lt::after{content:" \\2197";color:var(--ink-3);font-weight:400}
@media (max-width:700px){.li{grid-template-columns:auto 1fr;}.ll{display:none}.lr{grid-column:2}}
@media print{#v-w[hidden]{display:block!important}#v-m{display:none}.detail{display:none}}`;

  const script = `(function(){
var tm=document.getElementById('t-m'),tw=document.getElementById('t-w'),vm=document.getElementById('v-m'),vw=document.getElementById('v-w'),det=document.getElementById('detail');
function show(w){var weeks=w==='w';tm.setAttribute('aria-selected',!weeks);tw.setAttribute('aria-selected',weeks);vm.hidden=weeks;vw.hidden=!weeks;try{localStorage.setItem('dadmin-ahead',w)}catch(e){}}
tm.onclick=function(){show('m')};tw.onclick=function(){show('w')};
var saved=null;try{saved=localStorage.getItem('dadmin-ahead')}catch(e){}
show(saved||(window.matchMedia('(max-width:700px)').matches?'w':'m'));
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
document.addEventListener('click',function(e){var b=e.target.closest('[data-t]');if(!b)return;var d=b.dataset;
det.innerHTML='<button class="x" aria-label="Close">×</button><div class="dl">'+esc(d.l)+' · '+esc(d.r)+'</div><h3>'+esc(d.t)+'</h3>'+(d.d?'<p>'+esc(d.d)+'</p>':'')+(d.u&&/^https:\\/\\//i.test(d.u)?'<p><a class="go" href="'+esc(d.u)+'" target="_blank" rel="noopener noreferrer">'+esc(d.ul||'Open')+' &rarr;</a></p>':'')+(d.s?'<p class="src">Source: '+esc(d.s)+'</p>':'');
det.hidden=false;det.querySelector('.x').onclick=function(){det.hidden=true;b.focus()};});
document.addEventListener('keydown',function(e){if(e.key==='Escape')det.hidden=true});
})();`;
  return shell({ title: 'Ahead', active: 'ahead', depth: 1, body, css, script });
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function shortDate(s) { const [y, m, d] = s.split('-').map(Number); return `${MON[m - 1]} ${d}`; }
function monthShort(s) { const [y, m] = s.split('-').map(Number); return m === 1 ? `${MON[0]} ${y}` : MON[m - 1]; }
function addMonths(s, n) { const [y, m] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1, 12)); return t.toISOString().slice(0, 10); }
