import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outbox = path.join(__dirname, '..', 'data', 'outbox.log');

// console = write the message to server/data/outbox.log and the terminal.
// resend  = HTTPS API, needs RESEND_API_KEY and MAIL_FROM.
// smtp    = any mailbox, needs SMTP_URL (smtp://user:pass@host:587) and MAIL_FROM.
const transportName = () => (process.env.MAIL_TRANSPORT || 'console').toLowerCase();

export const mailTransport = () => transportName();
export const mailConfigured = () => ['resend', 'smtp'].includes(transportName());

function logToOutbox(message) {
  fs.mkdirSync(path.dirname(outbox), { recursive: true });
  fs.appendFileSync(outbox, `${JSON.stringify({ at: new Date().toISOString(), ...message })}\n`);
  console.log(`[mail:console] to=${message.to} subject="${message.subject}"\n${message.text}\n`);
}

export async function sendMail({ to, subject, text, html }) {
  const TRANSPORT = transportName();
  const message = { to, subject, text, html };
  if (!mailConfigured()) {
    logToOutbox(message);
    return { ok: true, transport: 'console' };
  }
  const from = process.env.MAIL_FROM;
  if (!from) return { ok: false, transport: TRANSPORT, error: 'MAIL_FROM is not set.' };

  try {
    if (TRANSPORT === 'resend') {
      const key = process.env.RESEND_API_KEY;
      if (!key) return { ok: false, transport: 'resend', error: 'RESEND_API_KEY is not set.' };
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject, text, html }),
      });
      if (!res.ok) {
        return { ok: false, transport: 'resend', error: `Resend responded ${res.status}: ${(await res.text()).slice(0, 200)}` };
      }
      return { ok: true, transport: 'resend' };
    }

    const { default: nodemailer } = await import('nodemailer');
    const url = process.env.SMTP_URL;
    if (!url) return { ok: false, transport: 'smtp', error: 'SMTP_URL is not set.' };
    const transport = nodemailer.createTransport(url);
    await transport.sendMail({ from, to, subject, text, html });
    return { ok: true, transport: 'smtp' };
  } catch (err) {
    return { ok: false, transport: TRANSPORT, error: err.message };
  }
}
