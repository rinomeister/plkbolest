/**
 * PLK Bolest: obrada prijave za učlanjenje (Cloudflare Worker).
 * Isto ponašanje kao public/prijava.php: JSON za fetch, 303 redirect bez JS-a,
 * honeypot, minimalno vrijeme ispunjavanja i ograničenje po IP-u.
 */
import { EmailMessage } from 'cloudflare:email';

const TO_EMAIL = 'bolestklub@gmail.com';
const MIN_FILL_MS = 2500;
const EXPERIENCE = [
  'Treniram, ali se još nisam natjecao',
  'Već se natječem',
  'Tek počinjem s powerliftingom',
];

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cleanLine = (v, max) => String(v ?? '').replace(/[\r\n\t\x00-\x1F\x7F]+/g, ' ').trim().slice(0, max);
const b64 = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const encWord = (s) => `=?UTF-8?B?${b64(s)}?=`;

function respond(wantsJson, ok, error = '', status = 200) {
  const base = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
  if (wantsJson) {
    return new Response(JSON.stringify(ok ? { ok: true } : { ok: false, error }), {
      status,
      headers: { ...base, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
  if (ok) return new Response(null, { status: 303, headers: { ...base, Location: '/?prijava=ok#uclani-se' } });
  const html = `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<title>Prijava nije poslana — PLK Bolest</title>`
    + `<body style="font-family:system-ui,sans-serif;background:#0A0A0B;color:#F4F1EC;padding:40px 20px;line-height:1.6">`
    + `<h1>Prijava nije poslana</h1><p>${esc(error)}</p>`
    + `<p>Možeš nam se javiti izravno na <a style="color:#fff" href="mailto:${TO_EMAIL}">${TO_EMAIL}</a>.</p>`
    + `<p><a style="color:#fff" href="/#uclani-se">← Natrag na stranicu</a></p></body></html>`;
  return new Response(html, { status, headers: { ...base, 'Content-Type': 'text/html; charset=utf-8' } });
}

export default {
  async fetch(request, env) {
    const wantsJson = (request.headers.get('Accept') || '').toLowerCase().includes('application/json');

    if (request.method !== 'POST') {
      const r = respond(wantsJson, false, 'Neispravan zahtjev.', 405);
      r.headers.set('Allow', 'POST');
      return r;
    }

    let form;
    try {
      form = await request.formData();
    } catch {
      return respond(wantsJson, false, 'Neispravan zahtjev.', 400);
    }

    // Honeypot i vrijeme ispunjavanja: botu glumimo uspjeh, ništa ne šaljemo.
    if (String(form.get('web') ?? '').trim() !== '') return respond(wantsJson, true);
    const t = String(form.get('t') ?? '');
    if (/^\d+$/.test(t) && Date.now() - Number(t) < MIN_FILL_MS) return respond(wantsJson, true);

    const ime = cleanLine(form.get('ime'), 120);
    const kontakt = cleanLine(form.get('kontakt'), 160);
    let iskustvo = cleanLine(form.get('iskustvo'), 80);
    const poruka = String(form.get('poruka') ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 4000);

    const isEmail = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/i.test(kontakt);
    const isPhone = /^\+?[\d\s/().-]{6,20}$/.test(kontakt);

    const errors = [];
    if (ime.length < 2) errors.push('upiši ime i prezime');
    if (!isEmail && !isPhone) errors.push('upiši ispravan e-mail ili broj mobitela');
    if (errors.length) return respond(wantsJson, false, `Molimo ${errors.join(' i ')}.`, 422);
    if (!EXPERIENCE.includes(iskustvo)) iskustvo = EXPERIENCE[0];

    if (env.LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return respond(wantsJson, false, 'Previše prijava u kratkom vremenu. Pokušaj ponovno kasnije.', 429);
    }

    const from = env.FROM_EMAIL || 'prijava@plkbolest.hr';
    const domain = from.split('@')[1];
    const sent = new Date().toLocaleString('hr-HR', { timeZone: 'Europe/Zagreb', dateStyle: 'short', timeStyle: 'short' });
    const body = 'Nova prijava s web stranice PLK Bolest\n'
      + '======================================\n\n'
      + `Ime i prezime:           ${ime}\n`
      + `E-mail ili mobitel:      ${kontakt}\n`
      + `Natjecateljsko iskustvo: ${iskustvo}\n\n`
      + `Poruka:\n${poruka || '(bez poruke)'}\n\n`
      + `--\nPoslano: ${sent}\n`;

    const headers = [
      `From: ${encWord('PLK Bolest web')} <${from}>`,
      `To: <${TO_EMAIL}>`,
      ...(isEmail ? [`Reply-To: <${kontakt}>`] : []),
      `Subject: ${encWord('Nova prijava za učlanjenje: ' + ime)}`,
      `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
      `Message-ID: <${crypto.randomUUID()}@${domain}>`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      'X-Mailer: PLK Bolest',
    ];
    const raw = headers.join('\r\n') + '\r\n\r\n' + b64(body).replace(/.{76}/g, '$&\r\n') + '\r\n';

    try {
      await env.MAIL.send(new EmailMessage(from, TO_EMAIL, raw));
    } catch (err) {
      console.error('send_email failed', err);
      return respond(wantsJson, false, 'Slanje trenutno nije uspjelo.', 500);
    }
    return respond(wantsJson, true);
  },
};
