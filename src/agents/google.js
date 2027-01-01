// THE GOOGLE AGENT. Once an hour it opens the hotel's public review page on Google, like a guest would,
// puts the newest reviews first and reads them. It asks Google's own rules for programs (robots.txt)
// before every visit and stops if they close this page. It never answers a human check.

export const PAGE = 'https://www.google.com/travel/hotels/entity/CgsIofOr1r6qx5TFARAB/reviews?hl=en-IN&gl=in';

/** true when Google's rules for programs leave this path open */
export function allowed(robots, path) {
  let mine = false, lastWasAgent = false, best = ['', true];
  for (const line of robots.split(/\r?\n/)) {
    const [, key, val] = line.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i) || [];
    if (!key) continue;
    const k = key.toLowerCase();
    if (k === 'user-agent') { mine = (lastWasAgent && mine) || val === '*'; lastWasAgent = true; continue; }
    lastWasAgent = false;
    if (!mine || !val || (k !== 'allow' && k !== 'disallow')) continue;
    const re = new RegExp('^' + val.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\?\$$/, '$'));
    if (re.test(path) && (val.length > best[0].length || (val.length === best[0].length && k === 'allow'))) best = [val, k === 'allow'];
  }
  return best[1];
}

// This runs inside Cloudflare's browser, so it is sent there as text. `known` is the total from last time.
export const script = (known, page = PAGE) => `async ({ page }) => {
  page.setDefaultTimeout(8000);
  await page.goto(${JSON.stringify(page)}, { waitUntil: 'domcontentloaded', timeout: 20000 });
  const total = page.locator('[aria-label*="out of 5 stars from"]').filter({ visible: true }).first();   // hidden ones belong to other hotels
  const refuse = page.getByRole('button', { name: 'Reject all' }).first();   // the cookie question in some countries
  await total.or(refuse).first().waitFor({ timeout: 12000 }).catch(() => {});
  if (/\\/sorry\\//.test(page.url())) return { stop: 'human check' };
  if (await refuse.isVisible()) { await refuse.click(); }
  await total.waitFor({ timeout: 12000 });
  const label = await total.getAttribute('aria-label');
  const stars = await page.locator('[aria-label*="-star reviews"]').evaluateAll(x => x.map(e => e.getAttribute('aria-label')));

  const guests = page.locator('a[href*="/maps/contrib/"]');
  const ids = () => guests.evaluateAll(x => [...new Set(x.map(a => a.href.match(/contrib\\/(\\d+)/)?.[1]))]);
  const recent = page.getByRole('option', { name: 'Most recent' });
  for (let i = 0; i < 8 && !await recent.isVisible(); i++) {   // the page needs a moment before its menu opens
    await page.getByRole('listbox', { name: 'Review Sort Options' }).click();
    await recent.waitFor({ timeout: 1000 }).catch(() => {});
  }
  await page.waitForTimeout(300);
  const before = (await ids()).join();
  await recent.click();
  const sorted = await page.getByRole('option', { name: 'Most recent', selected: true }).waitFor({ timeout: 4000 }).then(() => true, () => false);
  if (!sorted) return { stop: 'not sorted' };
  for (let i = 0; i < 20 && ['', before].includes((await ids()).join()); i++) await page.waitForTimeout(250);

  const count = Number((label.match(/from ([\\d,]+)/)?.[1] || '0').replace(/,/g, ''));
  const need = Math.min(60, Math.max(1, count - ${Number(known) || 0} + 3));
  for (let i = 0; i < 6; i++) {
    const had = (await ids()).length;
    if (!had || had >= need) break;
    await guests.last().scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 4000);
    for (let j = 0; j < 8 && (await ids()).length === had; j++) await page.waitForTimeout(250);
  }
  await page.getByRole('button', { name: 'Read more' }).evaluateAll(x => x.forEach(b => b.click()));
  await page.waitForTimeout(400);
  return { label, stars, text: await page.getByRole('main').ariaSnapshot() };
}`;

const unquote = s => /^".*"$/.test(s) ? JSON.parse(s) : s.replace(/^'(.*)'$/, (_, x) => x.replace(/''/g, "'"));

/** Turns what the browser saw into reviews. Guests' names are never read out of it. */
export function read({ label, stars, text }) {
  const [, rating, count] = label.match(/([\d.]+) out of 5 stars from ([\d,]+)/) || [];
  if (!rating) throw Error('no rating');
  const pct = [5, 4, 3, 2, 1].map(n => Number(stars.find(x => x.startsWith(n + '-star'))?.match(/(\d+) percent/)?.[1]));
  const found = []; let now;
  for (const line of text.split('\n')) {
    const id = line.match(/\/maps\/contrib\/(\d+)/)?.[1];
    if (id) { if (now?.who !== id) found.push(now = { who: id, words: '' }); continue; }
    const [, kind, words] = line.match(/^\s*- (text|paragraph|generic)(?: \[[^\]]*\])*: (.*)$/) || [];
    if (now && kind) now.words += ' ' + unquote(words);
  }
  const reviews = [];
  for (const { who, words } of found) {
    const [, age, s, rest] = words.trim().match(/^((?:Edited )?(?:.{1,20} ago|yesterday|just now)) on Google ([1-5])\/5\b\s*(.*)$/i) || [];
    if (!s) continue;                                          // a review from another site, or not a review
    const [mine, reply] = rest.split(/\s*Response from the owner\b/);
    const marks = {};
    let t = mine.replace(/\s*Hotel highlights\b.*$/, '')
      .replace(/(\s*(Rooms|Service|Location) ?[1-5]\.0)+\s*$/, all => {
        for (const [, k, v] of all.matchAll(/(Rooms|Service|Location) ?([1-5])/g)) marks[{ Rooms: 'rooms', Service: 'staff', Location: 'location' }[k]] = Number(v);
        return '';
      })
      .replace(/^(Holiday|Vacation|Business|Family|Friends|Couple|Solo|Other)( ❘ (Family|Friends|Couple|Solo|Other))?(?=$|\s+[^a-z])/, '').trim();
    reviews.push({ who, age, s: Number(s), t, marks, r: reply !== undefined });
  }
  if (!reviews.length && Number(count)) throw Error('no reviews');
  return { rating: Number(rating), count: Number(count.replace(/,/g, '')), pct: pct.every(Number.isFinite) ? pct : null, reviews };
}

export default async function google(env, known) {
  const url = new URL(PAGE);
  const rules = await fetch(url.origin + '/robots.txt');
  if (!rules.ok || !allowed(await rules.text(), url.pathname + url.search)) throw Error('rules');
  // The free plan gives 600 browser seconds a day. A good visit needs about 6; stopping a bad one at 20 keeps even 24 bad hours inside it.
  const res = await env.BROWSER.script(script(known), { library: 'playwright', timeout: 20000, keepAlive: 10000 });
  const session = res.headers.get('cf-browser-session-id');
  const out = await res.json().catch(() => ({}));
  if (session) await env.BROWSER.closeSession(session).catch(() => {});   // after every visit, good or bad, or it stays open 10 seconds more
  if (!res.ok || !out.success) throw Error(res.status === 429 ? 'limit' : 'browser: ' + JSON.stringify(out.errors || res.status).slice(0, 200));
  if (out.result.stop) throw Error(out.result.stop);
  return read(out.result);
}

/** the reason in plain words, for the dashboard */
export const why = e => e.message === 'limit' ? 'The free browser time for today is used up. It starts again at 5:30 AM.' : (({
  'rules': 'Google’s rules for programs could not be read, or they no longer allow this page.',
  'human check': 'Google asked for a human check, and the system does not answer those.',
  'not sorted': 'Google’s page would not show the newest reviews first.',
  'no rating': 'Google’s page looked different from usual.',
  'no reviews': 'Google’s page looked different from usual.',
})[e.message] || 'Google’s page did not open.') + ' The next try is within the hour.';
