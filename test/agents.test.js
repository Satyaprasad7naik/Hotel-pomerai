// npm test. Checks the agents on an invented page, with no internet and no real guest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allowed, read } from '../src/agents/google.js';
import { sort } from '../src/agents/sorter.js';
import { update, when } from '../src/agents/updater.js';
import message from '../src/agents/messenger.js';

const sample = JSON.parse(readFileSync(new URL('./sample.json', import.meta.url)));
const now = Date.parse('2027-02-01T10:00:00+05:30');
const empty = { reviews: [], history: [], missed: 0, readByHandUntil: '2026-12-28', google: { rating: 4.6, count: 1229, pct: [] } };

test('the Google agent reads reviews, without guests’ names', () => {
  const got = read(sample);
  assert.deepEqual([got.rating, got.count, got.pct], [4.6, 1234, [84, 10, 2, 0, 4]]);
  assert.deepEqual(got.reviews.map(r => r.s), [1, 5, 4, 4, 3]);          // the one from another site is left out
  assert.equal(got.reviews[0].t, 'Food was cold and we waited 50 minutes. Nobody said sorry: "5/5" is not for them.');
  assert.deepEqual(got.reviews[0].marks, { rooms: 2, staff: 1, location: 5 });
  assert.equal(got.reviews[3].t, 'Family rooms are clean and the pool is great');
  assert.deepEqual(got.reviews.map(r => r.r), [false, false, false, true, true]);
  assert(!JSON.stringify(got).includes('A Guest'));
  assert.throws(() => read({ ...sample, label: '' }), /no rating/);
});

test('it obeys the rules for programs', () => {
  const p = '/travel/hotels/entity/X/reviews?hl=en-IN';
  assert(allowed('User-agent: *\nDisallow: /travel/entity\nDisallow: /travel/hotels/*/stories', p));
  assert(!allowed('User-agent: A\nUser-agent: *\nDisallow: /travel/', p));
  assert(!allowed('User-agent: *\nDisallow: /*/reviews', p));
  assert(allowed('User-agent: *\nDisallow: /travel/\nAllow: /travel/hotels/', p));
  assert(allowed('User-agent: Other\nDisallow: /', p));
});

test('the updating agent adds each review once', async () => {
  const one = await update(empty, read(sample), now), two = await update(one.saved, read(sample), now + 36e5);
  assert.equal(one.fresh.length, 5);
  assert.equal(two.fresh.length, 0);
  assert.deepEqual(two.saved.reviews, one.saved.reviews);
  assert.equal(one.saved.reviews.find(r => r.s === 4 && r.t.startsWith('Stars only')).t, 'Stars only. Rooms 4, service 2, location 5 out of 5.');
  assert.deepEqual(when('18 hours ago', now), { d: '2027-01-31' });
  assert.deepEqual(when('a week ago', now), { a: '2027-01-22' });
});

test('the sorting agent', () => {
  const is = (s, t, g, b) => { const x = sort({ s, t }); assert.deepEqual([x.g.sort(), x.b.sort()], [g, b], t); };
  is(1, 'Food was cold and we waited 50 minutes', [], ['food', 'wait']);
  is(4, 'Nice rooms and good staff. The concern is Wi-Fi', ['rooms', 'staff'], ['wifi']);
  is(2, 'Washrooms smell. Staff are not trained', [], ['clean', 'staff']);
  is(5, 'The hotel is right on NH 66, easy to reach', ['location'], []);
  is(1, 'No driver’s room', [], ['drivers']);
  is(5, 'ಊಟ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ', ['food'], []);
  assert.equal(sort({ s: 1, t: 'Super good' }).slip, true);
});

test('the message agent sends only what is switched on, and one failure does not stop the other', async t => {
  const sent = [], fresh = [{ s: 5, t: 'Good pool' }, { s: 1, t: 'Cold food' }], real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url, o) => { sent.push([url, JSON.parse(o.body)]); return new Response('', { status: url.includes('resend') ? 403 : 200 }); };
  await message({}, fresh);
  assert.equal(sent.length, 0);
  const env = { EMAIL_KEY: 'k', EMAIL_TO: 'owner@example.com ', WHATSAPP_TOKEN: 't', WHATSAPP_FROM: '1', WHATSAPP_TO: '+91 00000 00000' };
  await message(env, []);
  assert.equal(sent.length, 0);
  await assert.rejects(message(env, fresh, 'https://example.com'), /^Error: email 403$/);
  assert.equal(sent[0][1].to, 'owner@example.com');
  assert.equal(sent[0][1].subject, 'Hotel Pumerai: 2 new reviews, 1 good and 1 bad');
  assert(sent[0][1].text.startsWith('BAD\n\n1 star: Cold food') && sent[0][1].text.endsWith('https://example.com'));
  assert.equal(sent[1][1].to, '910000000000');
});
