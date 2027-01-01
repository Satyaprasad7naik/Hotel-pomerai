// The clock and the website. Every hour the clock wakes the agents; the website shows what they saved.
import google, { why } from './agents/google.js';
import sites from './agents/sites.js';
import { update, pageData } from './agents/updater.js';
import message, { ready, tryEmail } from './agents/messenger.js';
import { owner, same, choose, invited, enter, leave, signedIn, long } from './owner.js';
import start from './start.json';
import page from './page.html';
import login from './login.html';

const settings = async env => ({ ...await env.STORE.get('email', 'json'), ...env });   // typed on the page, or set at Cloudflare, which wins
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
  if (before.reviews.length) try { await message(await settings(env), fresh, await env.STORE.get('link')); } catch (e) { console.error('message:', e.message); }
  return fresh.length;
}

// ---- the website ----
const headers = nonce => ({
  'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow',
  'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000',
  'content-security-policy': `default-src 'none'; img-src 'self'; manifest-src 'self'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
});
const field = (label, name, fresh) => `<label>${label}<input type="password" name="${name}" autocomplete="${fresh ? 'new' : 'current'}-password" ${fresh ? 'minlength="12" ' : ''}maxlength="200" required></label>`;
const show = '<label class="show" hidden><input type="checkbox" id="show">Show what I type</label>';
const LOGIN = `<form method="post" action="/login">${field('Password', 'password')}${show}<button>Open the dashboard</button></form><p>This phone stays signed in for 90 days.</p>`;
const SETUP = `<form method="post" action="/setup" id="setup" hidden><input type="hidden" name="code">${field('Choose a password', 'password', true)}${show}<button>Save the password</button><p>Use 12 or more letters and numbers.</p></form>`;
const CHANGE = `<form method="post" action="/password">${field('Password now', 'now')}${field('New password', 'password', true)}${show}<button>Save the new password</button><p>Use 12 or more letters and numbers. Every other phone is signed out.</p></form><a href="/">Back to the dashboard</a>`;
const EMAILS = `<form method="post" action="/emails"><p>1. Make a free account at <a class="in" href="https://resend.com" target="_blank" rel="noopener">resend.com</a> with the Gmail address that should get the emails.</p><p>2. There, open API Keys, create a key with Sending access, and copy it.</p><p>3. Fill in both here.</p>
<label>Gmail address of that account<input type="email" name="to" autocomplete="email" maxlength="200" required></label><label>Key from Resend<input type="password" name="key" autocomplete="off" maxlength="200" required></label>${show}<button>Save and send a test email</button></form><a href="/#more">Back to the dashboard</a>`;
const OPEN = '<a class="go" href="/">Open the dashboard</a>';
const TOO_SHORT = 'Please go back and type 12 or more letters and numbers.', TOO_MANY = 'Too many tries. Please wait one minute.';

function ask(text = '', status = 401, form = LOGIN, extra = {}) {
  const nonce = crypto.randomUUID();
  return new Response(login.replace('MESSAGE', text).replace('FORM', form).replace('NONCE', nonce), { status, headers: { ...headers(nonce), ...extra } });
}
const home = (extra = {}) => new Response(null, { status: 303, headers: { location: '/', 'cache-control': 'no-store', ...extra } });

export default {
  scheduled: (_, env) => round(env),

  async fetch(req, env) {
    const { pathname, origin } = new URL(req.url), route = `${req.method} ${pathname}`, own = await owner(env);
    const tooMany = async () => !(await env.TRIES.limit({ key: req.headers.get('cf-connecting-ip') || 'unknown' })).success;
    const form = async () => Object.fromEntries(await req.formData().catch(() => []));

    if (!own) {   // the code of the setup link stands after a #, so it never reaches a log; only the page itself sends it
      if (route !== 'POST /setup') return ask('The owner’s password is not set yet. If you have just set it, please wait one minute and open this page again.', 503, SETUP);
      if (await tooMany()) return ask(TOO_MANY, 429, '');
      const { code, password } = await form();
      if (!await invited(code, env)) return ask('This link was already used or is too old. Please ask for a new one.', 403, '');
      if (!long(password)) return ask(TOO_SHORT, 400, '');
      const chosen = await choose(password, env);
      await env.STORE.put('link', origin);   // for the messages
      return ask('Your password is saved.', 200, OPEN, await enter(chosen));
    }

    if (route === 'POST /login') {
      if (await tooMany()) return ask(TOO_MANY, 429);
      if (!await same((await form()).password, own)) return ask('That password is not right. Please try again.');
      await env.STORE.put('link', origin);
      return home(await enter(own));
    }
    if (!await signedIn(req, own)) return route === 'GET /' ? ask() : new Response('Not found', { status: 404 });
    if (route === 'POST /logout') return home(leave());
    if (route === 'GET /password') return own.salt ? ask('', 200, CHANGE) : ask('This password is kept in Cloudflare, as OWNER_PASSWORD. Please change it there.', 200, OPEN);
    if (route === 'POST /password' && own.salt) {
      if (await tooMany()) return ask(TOO_MANY, 429, CHANGE);
      const { now, password } = await form();
      if (!long(password)) return ask(TOO_SHORT, 400, CHANGE);
      if (!await same(now, own)) return ask('The password you use now is not right. Please try again.', 401, CHANGE);
      return ask('Your new password is saved.', 200, OPEN, await enter(await choose(password, env)));
    }
    if (route === 'GET /emails') return ask('', 200, EMAILS);
    if (route === 'POST /emails') {
      if (await tooMany()) return ask(TOO_MANY, 429, EMAILS);
      const { to = '', key = '' } = await form(), mail = { EMAIL_TO: String(to).trim(), EMAIL_KEY: String(key).trim() };
      const wrong = await tryEmail(mail, { s: 5, t: 'This is a test. The emails about new reviews will look like this.' }, origin);
      if (wrong) return ask(wrong, 400, EMAILS);
      await env.STORE.put('email', JSON.stringify(mail));
      return ask('Emails are on. A test email is on its way, so please look in your inbox, and in Spam too.', 200, OPEN);
    }
    if (route === 'POST /check') {   // at most once in 10 minutes, because the free browser time is limited
      if (Date.now() - (await load(env)).tried > 6e5) await round(env);
      return home();
    }
    if (route === 'POST /test') {   // sends the newest saved review once more, to see that messages arrive
      const said = await message(await settings(env), (await load(env)).reviews.slice(0, 1), origin).then(() => 'The test message was sent. Please look in your inbox, and in Spam too.', e => `The test message was not sent (${e.message}). Please check the settings.`);
      return new Response(said, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (route !== 'GET /') return new Response('Not found', { status: 404 });
    const nonce = crypto.randomUUID(), data = JSON.stringify({ ...pageData(await load(env), sites), messages: ready(await settings(env)) }).replace(/</g, '\\u003c');
    return new Response(page.replace('NONCE', nonce).replace('/*DATA*/', () => data), { headers: headers(nonce) });
  },
};
