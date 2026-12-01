// Sends the emails that carry a generated password. One function, never throws: the caller learns from the result whether it went out,
// and a mail problem never undoes the thing it was about (a user that was just registered stays registered).
// SMTP settings come from server/.env (see .env.example). With none set, nothing is sent and the result says so.
const nodemailer = require('nodemailer');

let transport = null; // built on first use; tests put a fake one here with setTransport
let sendTimeoutMs = null; // tests may override with setSendTimeoutMs

// Bound SMTP waits so a slow or firewall-blocked mail server (e.g., hosts blocking outbound SMTP ports) never hangs an API request past the client's timeout.
const DEFAULT_CONNECTION_TIMEOUT_MS = 5000;
const DEFAULT_GREETING_TIMEOUT_MS = 5000;
const DEFAULT_SOCKET_TIMEOUT_MS = 8000;
const DEFAULT_SEND_TIMEOUT_MS = 10000;

function resolveSendTimeoutMs() {
  if (typeof sendTimeoutMs === 'number' && sendTimeoutMs > 0) return sendTimeoutMs;
  const raw = Number(process.env.SMTP_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_SEND_TIMEOUT_MS;
}

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const configured = () => !!(process.env.MAIL_FROM && (process.env.BREVO_API_KEY || process.env.SMTP_HOST));

// Parse `Display Name <addr@example.com>` or plain `addr@example.com` for Brevo's sender object.
function parseSender(raw) {
  const s = String(raw || '').trim();
  const match = /^(?:"?([^"<]+?)"?\s*)?<([^>\s]+)>$/.exec(s);
  if (match) {
    const name = match[1] ? match[1].trim() : '';
    return name ? { name, email: match[2].trim() } : { email: match[2].trim() };
  }
  return { email: s };
}

function createBrevoTransport() {
  return {
    async sendMail(message) {
      const apiKey = String(process.env.BREVO_API_KEY || '').trim();
      const timeoutMs = resolveSendTimeoutMs();
      const payload = {
        sender: parseSender(message.from || process.env.MAIL_FROM),
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      };
      let res;
      try {
        res = await fetch(BREVO_ENDPOINT, {
          method: 'POST',
          headers: {
            'accept': 'application/json',
            'content-type': 'application/json',
            'api-key': apiKey,
          },
          body: JSON.stringify(payload),
          signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined,
        });
      } catch (err) {
        const isTimeout = err && (err.name === 'TimeoutError' || err.name === 'AbortError' || err.code === 'ETIMEDOUT');
        throw Object.assign(new Error(err && err.message ? err.message : 'Brevo request failed'), { code: isTimeout ? 'ETIMEDOUT' : 'ECONNECTION' });
      }
      if (!res.ok) {
        let detail = '';
        try {
          const data = await res.json();
          detail = (data && (data.message || data.code)) ? String(data.message || data.code) : '';
        } catch { /* ignore non-JSON error body */ }
        const code = (res.status === 401 || res.status === 403) ? 'EAUTH' : 'EBREVO';
        throw Object.assign(new Error(`Brevo API ${res.status}${detail ? ': ' + detail : ''}`), { code });
      }
      return { accepted: [message.to] };
    },
  };
}

function getTransport() {
  if (transport) return transport;
  if (!configured()) return null;
  if (process.env.BREVO_API_KEY) {
    transport = createBrevoTransport();
    return transport;
  }
  const port = Number(process.env.SMTP_PORT) || 587;
  const maxTimeout = resolveSendTimeoutMs();
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined,
    connectionTimeout: Math.min(DEFAULT_CONNECTION_TIMEOUT_MS, maxTimeout),
    greetingTimeout: Math.min(DEFAULT_GREETING_TIMEOUT_MS, maxTimeout),
    socketTimeout: Math.min(DEFAULT_SOCKET_TIMEOUT_MS, maxTimeout),
    dnsTimeout: Math.min(DEFAULT_CONNECTION_TIMEOUT_MS, maxTimeout),
  });
  return transport;
}
const setTransport = (t) => { transport = t; };
const setSendTimeoutMs = (ms) => { sendTimeoutMs = ms; };

async function sendWithTimeout(t, message) {
  const timeoutMs = resolveSendTimeoutMs();
  let timer = null;
  const sending = Promise.resolve().then(() => t.sendMail(message));
  const timedOut = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(Object.assign(new Error(`SMTP send timed out after ${timeoutMs}ms`), { code: 'ETIMEDOUT' }));
    }, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
  });
  try {
    return await Promise.race([sending, timedOut]);
  } catch (err) {
    sending.catch(() => {}); // prevent unhandled rejection if the underlying socket errors after the timeout
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const loginUrl = () => (process.env.APP_URL || '').replace(/\/+$/, '');

// The subject, plain text and HTML of a credentials email. reason: 'welcome' (an administrator registered the account) or 'forgot'.
function compose({ to, name, password, reason }) {
  const url = loginUrl();
  const first = String(name || '').trim() || 'there';
  const forgot = reason === 'forgot';
  const subject = forgot ? 'Your temporary password for the Syllabus Management System' : 'Your Syllabus Management System account';
  const lines = forgot
    ? ['Someone asked for a new password for this account. Your temporary password is below. It works for 30 minutes.',
       'If you did not ask for it, ignore this email: your current password still works and nothing was changed.']
    : ['An administrator registered an account for you in the Syllabus Management System.'];
  const text = [
    'Hello ' + first + ',', '',
    ...lines, '',
    'Username: ' + to,
    'Temporary password: ' + password, '',
    ...(url ? ['Sign in at ' + url] : []),
    'You will be asked to choose your own password the first time you sign in.', '',
    'Syllabus Management System',
  ].join('\n');
  const html = '<p>Hello ' + esc(first) + ',</p>' + lines.map((l) => '<p>' + esc(l) + '</p>').join('')
    + '<p>Username: <strong>' + esc(to) + '</strong><br>Temporary password: <strong style="font-family:monospace;font-size:16px">' + esc(password) + '</strong></p>'
    + (url ? '<p><a href="' + esc(url) + '">Sign in to the Syllabus Management System</a></p>' : '')
    + '<p>You will be asked to choose your own password the first time you sign in.</p>';
  return { subject, text, html };
}

// Why a send failed, in words the admin can act on: the mail server refused the login ('auth'), could not be reached ('unreachable'),
// or something else ('failed'). Only the error's code is looked at; its text could repeat what was sent, so it is not passed on.
const UNREACHABLE = ['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'ECONNREFUSED', 'ENOTFOUND', 'EDNS', 'EAI_AGAIN'];
const reasonOf = (err) => (err && err.code === 'EAUTH' ? 'auth' : err && UNREACHABLE.includes(err.code) ? 'unreachable' : 'failed');

// -> { sent: true } or { sent: false, reason: 'not_configured' | 'auth' | 'unreachable' | 'failed' }. The password is only ever in the message itself.
async function sendCredentials({ to, name, password, reason = 'welcome' }) {
  try {
    const t = getTransport();
    if (!t) {
      console.warn('MAIL: SMTP is not configured (SMTP_HOST, MAIL_FROM), so no email was sent to ' + to);
      return { sent: false, reason: 'not_configured' };
    }
    await sendWithTimeout(t, { from: process.env.MAIL_FROM || 'no-reply@localhost', to, ...compose({ to, name, password, reason }) });
    return { sent: true };
  } catch (err) {
    console.error('MAIL ERROR: could not send to ' + to + ' (' + ((err && err.code) || 'no code') + '): ' + (err && err.message)); // the message has no password: it is never put in an error
    return { sent: false, reason: reasonOf(err) };
  }
}

// A notice email: a subject, a few lines of text and a link back to the app. Used for deadlines and reminders.
function composeNotice({ name, subject, lines, linkText }) {
  const url = loginUrl();
  const first = String(name || '').trim() || 'there';
  const label = linkText || 'Open the Syllabus Management System';
  const text = ['Hello ' + first + ',', '', ...lines, '', ...(url ? [label + ': ' + url, ''] : []), 'Syllabus Management System'].join('\n');
  const html = '<p>Hello ' + esc(first) + ',</p>' + lines.map((l) => '<p>' + esc(l) + '</p>').join('')
    + (url ? '<p><a href="' + esc(url) + '">' + esc(label) + '</a></p>' : '');
  return { subject, text, html };
}

// -> { sent: true } or { sent: false, reason }, like sendCredentials: it never throws, and a mail problem never undoes what it was about.
async function sendNotice({ to, name, subject, lines, linkText }) {
  try {
    const t = getTransport();
    if (!t) {
      console.warn('MAIL: SMTP is not configured (SMTP_HOST, MAIL_FROM), so no email was sent to ' + to);
      return { sent: false, reason: 'not_configured' };
    }
    await sendWithTimeout(t, { from: process.env.MAIL_FROM || 'no-reply@localhost', to, ...composeNotice({ name, subject, lines, linkText }) });
    return { sent: true };
  } catch (err) {
    console.error('MAIL ERROR: could not send to ' + to + ' (' + ((err && err.code) || 'no code') + '): ' + (err && err.message));
    return { sent: false, reason: reasonOf(err) };
  }
}

module.exports = { sendCredentials, sendNotice, setTransport, setSendTimeoutMs, compose, composeNotice, configured };
