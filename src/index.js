// The clock and the website. Every hour the clock wakes the agents; the website shows what they saved.
import google, { why } from './agents/google.js';
import sites from './agents/sites.js';
import { update, pageData } from './agents/updater.js';
import message, { ready } from './agents/messenger.js';
import start from './start.json';
import page from './page.html';
import login from './login.html';

const load = async env => await env.STORE.get('saved', 'json') ?? start;

/** One full round: read Google, sort, save, send a message. A failed round keeps the last good data and says so. */
export async function round(env, now = Date.now()) {
  const before = await load(env);
  let fresh = [], saved;
  try {
    ({ fresh, saved } = await update(before, await google(env, before.reviews.length ? before.google.count : 0), now));
  } catch (e) {
    console.error('google:', e.message);
    saved = { ...before, tried: now, problem: why(e) };
  }
  await env.STORE.put('saved', JSON.stringify(saved));
  // the very first visit brings up to 60 older reviews, which are no news
  if (before.reviews.length) try { await message(env, fresh, await env.STORE.get('link')); } catch (e) { console.error('message:', e.message); }
  return fresh.length;
}

// ---- the owner's login ----
const DAYS = 90, COOKIE = '__Host-pumerai', bytes = s => new TextEncoder().encode(s);
const password = env => (env.OWNER_PASSWORD || '').trim(), strong = env => password(env).length >= 12;
const key = env => crypto.subtle.importKey('raw', bytes('login:' + password(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = s => new Uint8Array((s.match(/../g) || []).map(x => parseInt(x, 16)));

async function signedIn(req, env) {
  const [, until, sig] = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|; )${COOKIE}=(\\d+)\\.([0-9a-f]{64})(?:;|$)`)) || [];
  return !!until && Number(until) > Date.now() && crypto.subtle.verify('HMAC', await key(env), unhex(sig), bytes(until));
}
async function samePassword(given, env) {
  const k = await key(env), sign = s => crypto.subtle.sign('HMAC', k, bytes(s));
  return crypto.subtle.verify('HMAC', k, await sign(given.trim()), bytes(password(env)));   // takes the same time for every guess
}

const headers = nonce => ({
  'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow',
  'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000',
  'content-security-policy': `default-src 'none'; img-src 'self'; manifest-src 'self'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
});
const ask = (text = '', status = 401) => new Response(login.replace('MESSAGE', text), { status, headers: headers('none') });
const home = (extra = {}) => new Response(null, { status: 303, headers: { location: '/', 'cache-control': 'no-store', ...extra } });
const cookie = (value, age) => ({ 'set-cookie': `${COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax` });

export default {
  scheduled: (_, env) => round(env),

  async fetch(req, env) {
    const { pathname, origin } = new URL(req.url), route = `${req.method} ${pathname}`;
    if (!strong(env)) return ask('Setup is not finished. Add OWNER_PASSWORD in Cloudflare, with 12 or more letters and numbers.', 503);

    if (route === 'POST /login') {
      if (!(await env.TRIES.limit({ key: req.headers.get('cf-connecting-ip') || 'unknown' })).success) return ask('Too many tries. Please wait one minute.', 429);
      const given = (await req.formData().catch(() => null))?.get('password');
      if (typeof given !== 'string' || !await samePassword(given, env)) return ask('That password is not right. Please try again.');
      await env.STORE.put('link', origin);   // for the messages
      const until = String(Date.now() + DAYS * 864e5);
      return home(cookie(`${until}.${hex(await crypto.subtle.sign('HMAC', await key(env), bytes(until)))}`, DAYS * 86400));
    }
    if (!await signedIn(req, env)) return route === 'GET /' ? ask() : new Response('Not found', { status: 404 });
    if (route === 'POST /logout') return home(cookie('', 0));
    if (route === 'POST /check') {   // at most once in 10 minutes, because the free browser time is limited
      if (Date.now() - (await load(env)).tried > 6e5) await round(env);
      return home();
    }
    if (route === 'POST /test') {   // sends the newest saved review once more, to see that messages arrive
      const said = await message(env, (await load(env)).reviews.slice(0, 1), origin).then(() => 'The test message was sent. Please look in your inbox, and in Spam too.', e => `The test message was not sent (${e.message}). Please check the settings in Cloudflare.`);
      return new Response(said, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (route !== 'GET /') return new Response('Not found', { status: 404 });
    const nonce = crypto.randomUUID(), data = JSON.stringify({ ...pageData(await load(env), sites), messages: ready(env) }).replace(/</g, '\\u003c');
    return new Response(page.replace('NONCE', nonce).replace('/*DATA*/', () => data), { headers: headers(nonce) });
  },
};
