// The owner's password and login. The password itself is never saved, only a slow fingerprint of it.
// Saved entries: password = { is: fingerprint, salt, n: rounds }, setup = { is: SHA-256 of the one-time code, until }.
const DAYS = 90, COOKIE = '__Host-pumerai';
const ROUNDS = 20000;   // shortcut: as slow as the 10 ms of work on Cloudflare's free plan allows, raise it on a paid plan
const bytes = s => new TextEncoder().encode(s);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = s => new Uint8Array((s.match(/../g) || []).map(x => parseInt(x, 16)));
const sign = own => crypto.subtle.importKey('raw', bytes('login:' + own.is), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const slow = async (given, salt, n) => hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: n },
  await crypto.subtle.importKey('raw', bytes(given), 'PBKDF2', false, ['deriveBits']), 256));

export const long = given => typeof given === 'string' && given.trim().length >= 12 && given.length <= 200;

/** Who may sign in: OWNER_PASSWORD from Cloudflare when it is set, or else the password chosen on the page. Null when there is none. */
export const owner = async env => long(env.OWNER_PASSWORD) ? { is: env.OWNER_PASSWORD.trim() } : env.STORE.get('password', { type: 'json', cacheTtl: 30 });

export async function same(given, own) {
  if (typeof given !== 'string' || given.length > 200) return false;
  const k = await sign(own), now = own.salt ? await slow(given.trim(), own.salt, own.n) : given.trim();
  return crypto.subtle.verify('HMAC', k, await crypto.subtle.sign('HMAC', k, bytes(now)), bytes(own.is));   // takes the same time for every guess
}

/** Saves a new password. Everybody who was signed in with the old one is signed out. */
export async function choose(given, env) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16))), own = { is: await slow(given.trim(), salt, ROUNDS), salt, n: ROUNDS };
  await env.STORE.put('password', JSON.stringify(own));
  await env.STORE.delete('setup');
  return own;
}

/** Does this code come from the one-time setup link, and is that link still good? */
export async function invited(code, env) {
  const setup = await env.STORE.get('setup', 'json');
  return !!setup && typeof code === 'string' && setup.until > Date.now() && hex(await crypto.subtle.digest('SHA-256', bytes(code))) === setup.is;
}

const cookie = (value, age) => ({ 'set-cookie': `${COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax` });
export const leave = () => cookie('', 0);
export async function enter(own) {
  const until = String(Date.now() + DAYS * 864e5);
  return cookie(`${until}.${hex(await crypto.subtle.sign('HMAC', await sign(own), bytes(until)))}`, DAYS * 86400);
}
export async function signedIn(req, own) {
  const [, until, sig] = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|; )${COOKIE}=(\\d+)\\.([0-9a-f]{64})(?:;|$)`)) || [];
  return !!until && Number(until) > Date.now() && crypto.subtle.verify('HMAC', await sign(own), unhex(sig), bytes(until));
}
