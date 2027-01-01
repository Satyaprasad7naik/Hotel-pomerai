// THE MESSAGE AGENT. When an hour brought new reviews, it sends one email and one WhatsApp message.
// Each stays off until its private settings are filled in, on the page or at Cloudflare (see README). Never write them in a file here.
const email = env => !!(env.EMAIL_KEY && env.EMAIL_TO);
const whatsapp = env => !!(env.WHATSAPP_TOKEN && env.WHATSAPP_FROM && env.WHATSAPP_TO);
export const ready = env => email(env) || whatsapp(env);

/** Sends one test email with these settings. Gives back what is wrong in plain words, or nothing when it went out. */
export async function tryEmail({ EMAIL_TO, EMAIL_KEY }, newest, link) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(EMAIL_TO)) return 'That does not look like an email address.';
  if (!/^re_\w{10,}$/.test(EMAIL_KEY)) return 'That does not look like a Resend key. It starts with re_ and has no spaces.';
  try { await message({ EMAIL_TO, EMAIL_KEY }, [newest], link); } catch (e) {
    return { 'email 400': 'Resend does not know this key. Please copy it again.', 'email 401': 'Resend does not know this key. Please copy it again.', 'email 403': 'Resend sends only to the address of your own Resend account. Please type that address.' }[e.message] || `Resend did not take the email (${e.message}). Please try again later.`;
  }
}

const line = r => `${r.s} star${r.s === 1 ? '' : 's'}: ${r.t}`;

async function post(name, url, key, body) {
  const res = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key.trim()}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw Error(`${name} ${res.status}`);
}

export default async function message(env, fresh, link) {
  if (!fresh.length) return;
  const bad = fresh.filter(r => r.s < 4), good = fresh.filter(r => r.s >= 4), jobs = [];
  if (email(env)) jobs.push(post('email', 'https://api.resend.com/emails', env.EMAIL_KEY, {
    from: 'Hotel Pumerai reviews <onboarding@resend.dev>', to: env.EMAIL_TO.trim(),
    subject: `Hotel Pumerai: ${fresh.length} new review${fresh.length === 1 ? '' : 's'}, ${good.length} good and ${bad.length} bad`,
    text: [bad.length && 'BAD\n\n' + bad.map(line).join('\n\n'), good.length && 'GOOD\n\n' + good.map(line).join('\n\n'), link && 'Open the dashboard: ' + link].filter(Boolean).join('\n\n\n'),
  }));
  if (whatsapp(env)) jobs.push(post('whatsapp', `https://graph.facebook.com/v26.0/${env.WHATSAPP_FROM.trim()}/messages`, env.WHATSAPP_TOKEN, {
    messaging_product: 'whatsapp', to: env.WHATSAPP_TO.replace(/\D/g, ''), type: 'template',
    template: {
      name: 'new_reviews', language: { code: 'en' },
      components: [{ type: 'body', parameters: [good.length, bad.length, line(bad[0] || good[0]).replace(/\s+/g, ' ').slice(0, 300)].map(x => ({ type: 'text', text: String(x) })) }],
    },
  }));
  const failed = (await Promise.allSettled(jobs)).filter(x => x.status === 'rejected').map(x => x.reason.message);
  if (failed.length) throw Error(failed.join(', '));
}
