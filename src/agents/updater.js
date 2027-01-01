// THE UPDATING AGENT. Puts new reviews into the saved file once, keeps the history, and prepares the page's data.
import { sort } from './sorter.js';

const DAY = 864e5;
/** the date in India, as 2027-01-01 */
export const india = ms => new Date(ms + 5.5 * 36e5).toISOString().slice(0, 10);

/** A short code instead of the guest's number, only used to recognise the same review again. */
export async function code(who) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('google|' + who));
  return [...new Uint8Array(h).slice(0, 5)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** "3 hours ago" as a date. From a week on Google rounds, so then it is only about right (a, not d). */
export function when(age, now) {
  const a = age.toLowerCase().replace(/^edited /, '').replace(/ ago$/, '');
  if (a === 'just now') return { d: india(now) };
  if (a === 'yesterday') return { d: india(now - DAY) };
  const [, n, unit] = a.match(/^(a|an|\d+) (second|minute|hour|day|week|month|year)s?$/) || [];
  if (!unit) throw Error('age');
  const num = Number(n) || 1, back = { second: 1e3, minute: 6e4, hour: 36e5, day: DAY }[unit];
  return back ? { d: india(now - num * back) } : { a: india(now - DAY * ({ week: 7, month: 30, year: 365 }[unit] * num + { week: 3, month: 15, year: 180 }[unit])) };
}

/** Adds what the Google agent found. Returns the new saved file and only the reviews that are really new. */
export async function update(saved, got, now) {
  const reviews = saved.reviews.map(r => ({ ...r })), byCode = new Map(reviews.filter(r => r.k).map(r => [r.k, r])), fresh = [];
  for (const x of [...got.reviews].reverse()) {
    const k = await code(x.who), old = byCode.get(k), date = when(x.age, now);
    if (old && old.s === x.s) { old.r = x.r; continue; }                       // known: only the hotel's reply can be new
    if (!old && (date.d || date.a) <= saved.readByHandUntil) continue;         // older ones were read by hand before the start
    const e = { site: 'Google', ...(old && { d: old.d, a: old.a }), ...(old ? {} : date), s: x.s, t: x.t || onlyStars(x.marks), ...sort(x), r: x.r, k };
    if (old) Object.assign(old, { slip: undefined }, e); else { reviews.unshift(e); byCode.set(k, e); fresh.push(e); }
  }
  const day = india(now), of = r => r.d || r.a;
  reviews.sort((p, q) => (of(q) > of(p)) - (of(q) < of(p)));
  const missed = got.count - saved.google.count - fresh.length;
  const history = [...saved.history.filter(h => h.day !== day), { day, rating: got.rating, count: got.count }];
  return {
    fresh,
    saved: {
      // shortcut: keeps the newest 1500 reviews so the free plan stays enough; raise it on a paid plan
      ...saved, reviews: reviews.slice(0, 1500), history, checked: now, tried: now, problem: null,
      // Google may take old reviews away while new ones come, so a gap is only ever reported, never filled in
      missed: saved.missed + Math.max(0, missed),
      google: { rating: got.rating, count: got.count, pct: got.pct || saved.google.pct },
    },
  };
}

const onlyStars = m => {
  const p = [['Rooms', m.rooms], ['service', m.staff], ['location', m.location]].filter(x => x[1]).map(([k, v]) => `${k} ${v}`).join(', ');
  return 'Stars only.' + (p ? ` ${p[0].toUpperCase()}${p.slice(1)} out of 5.` : '');
};

/** Everything a dashboard design needs. A new look only has to read this. The short codes stay out of it. */
export const pageData = (saved, sites) => ({
  day: india(saved.checked), checked: saved.checked, tried: saved.tried, problem: saved.problem, missed: saved.missed,
  google: saved.google, history: saved.history, byHand: saved.byHand, sites,
  reviews: saved.reviews.map(({ k, ...r }) => r),
});
