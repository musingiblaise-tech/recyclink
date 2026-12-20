import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, all, nowIso } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outbox = path.join(__dirname, '..', 'data', 'outbox.log');

// console = write the message to server/data/outbox.log and the terminal.
// resend  = HTTPS API, needs RESEND_API_KEY and MAIL_FROM.
// smtp    = any mailbox, needs SMTP_URL (smtp://user:pass@host:587) and MAIL_FROM.
const transportName = () => (process.env.MAIL_TRANSPORT || 'console').toLowerCase();
const timeoutMs = () => Number(process.env.MAIL_TIMEOUT_MS || 10_000);

export const mailTransport = () => transportName();
export const mailConfigured = () => ['resend', 'smtp'].includes(transportName());

// The endpoint is configurable so a self-hosted gateway, or a test double, can
// stand in for the provider. It defaults to the real service.
const resendEndpoint = () => process.env.RESEND_ENDPOINT || 'https://api.resend.com/emails';

export const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function logToOutbox(message) {
  fs.mkdirSync(path.dirname(outbox), { recursive: true });
  fs.appendFileSync(outbox, `${JSON.stringify({ at: new Date().toISOString(), ...message })}\n`);
  console.log(`[mail:console] to=${message.to} subject="${message.subject}"\n${message.text}\n`);
}

function record({ to, subject, transport, status, error }) {
  try {
    run('INSERT INTO mail_deliveries (to_email, subject, transport, status, error, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      to, subject, transport, status, error ? String(error).slice(0, 500) : null, nowIso());
  } catch (err) {
    // The delivery log must never be the reason a message fails.
    console.error('[mail] could not record delivery:', err.message);
  }
}

export function recentDeliveries(limit = 50) {
  return all('SELECT id, to_email, subject, transport, status, error, created_at FROM mail_deliveries ORDER BY id DESC LIMIT ?', limit);
}

async function postResend({ from, to, subject, text, html }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: 'RESEND_API_KEY is not set.', retryable: false };
  let res;
  try {
    res = await fetch(resendEndpoint(), {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
      signal: AbortSignal.timeout(timeoutMs()),
    });
  } catch (err) {
    // A timeout or refused connection is worth one more attempt.
    return {
      ok: false,
      error: err.name === 'TimeoutError' ? `Resend did not answer within ${timeoutMs()} ms.` : err.message,
      retryable: true,
    };
  }
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    return {
      ok: false,
      error: `Resend responded ${res.status}: ${body}`,
      retryable: res.status >= 500 || res.status === 429,
    };
  }
  const data = await res.json().catch(() => ({}));
  return { ok: true, id: data.id || null };
}

async function postSmtp({ from, to, subject, text, html }) {
  const url = process.env.SMTP_URL;
  if (!url) return { ok: false, error: 'SMTP_URL is not set.', retryable: false };
  try {
    const { default: nodemailer } = await import('nodemailer');
    const transport = nodemailer.createTransport(url, {
      connectionTimeout: timeoutMs(),
      greetingTimeout: timeoutMs(),
      socketTimeout: timeoutMs(),
    });
    const info = await transport.sendMail({ from, to, subject, text, html });
    transport.close?.();
    return { ok: true, id: info.messageId || null };
  } catch (err) {
    // A 4xx reply means the server rejected this message (bad recipient, auth);
    // 5xx and network errors are worth retrying.
    const code = Number(err.responseCode || 0);
    return { ok: false, error: err.message, retryable: !code || code >= 500 };
  }
}

/**
 * Sends one message. Never throws: the caller decides what to do with a failure,
 * and every attempt is written to mail_deliveries so an operator can see it.
 *
 * @returns {Promise<{ok: boolean, transport: string, id?: string|null, error?: string, attempts: number}>}
 */
export async function sendMail({ to, subject, text, html }) {
  const transport = transportName();

  if (!mailConfigured()) {
    logToOutbox({ to, subject, text, html });
    record({ to, subject, transport: 'console', status: 'console' });
    return { ok: true, transport: 'console', attempts: 1 };
  }

  const from = process.env.MAIL_FROM;
  if (!from) {
    record({ to, subject, transport, status: 'failed', error: 'MAIL_FROM is not set.' });
    return { ok: false, transport, error: 'MAIL_FROM is not set.', attempts: 0 };
  }

  const send = transport === 'resend' ? postResend : postSmtp;
  let result = await send({ from, to, subject, text, html });
  let attempts = 1;

  if (!result.ok && result.retryable) {
    await new Promise((resolve) => setTimeout(resolve, 750));
    result = await send({ from, to, subject, text, html });
    attempts = 2;
  }

  if (!result.ok) {
    record({ to, subject, transport, status: 'failed', error: result.error });
    return { ok: false, transport, error: result.error, attempts };
  }

  record({ to, subject, transport, status: 'sent' });
  return { ok: true, transport, id: result.id || null, attempts };
}
