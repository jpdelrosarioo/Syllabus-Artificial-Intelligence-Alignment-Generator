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
const configured = () => !!(process.env.MAIL_WEBHOOK_URL || (process.env.MAIL_FROM && (process.env.BREVO_API_KEY || process.env.SMTP_HOST)));

// Parse `Display Name <addr@example.com>` or plain `addr@example.com` for HTTP API sender objects.
function parseSender(raw) {
  const s = String(raw || '').trim();
  const match = /^(?:"?([^"<]+?)"?\s*)?<([^>\s]+)>$/.exec(s);
  if (match) {
    const name = match[1] ? match[1].trim() : '';
    return name ? { name, email: match[2].trim() } : { email: match[2].trim() };
  }
  return { email: s };
}

// HTTPS relay for Google Apps Script Web App (sends from a Gmail account over port 443 with no domain required).
function createWebhookTransport() {
  return {
    async sendMail(message) {
      const url = String(process.env.MAIL_WEBHOOK_URL || '').trim();
      const secret = String(process.env.MAIL_WEBHOOK_SECRET || '').trim();
      const sender = parseSender(message.from || process.env.MAIL_FROM);
      const timeoutMs = resolveSendTimeoutMs();
      const payload = {
        secret,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(sender.name ? { fromName: sender.name } : {}),
      };
      let res;
      try {
        res = await fetch(url, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
          signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined,
        });
      } catch (err) {
        const isTimeout = err && (err.name === 'TimeoutError' || err.name === 'AbortError' || err.code === 'ETIMEDOUT');
        throw Object.assign(new Error(err && err.message ? err.message : 'Mail webhook request failed'), { code: isTimeout ? 'ETIMEDOUT' : 'ECONNECTION' });
      }
      let data = null;
      try { data = await res.json(); } catch { /* non-JSON (e.g. Google login page when Web App access is not set to Anyone) */ }
      if (!res.ok || !data || data.ok !== true) {
        const detail = data && data.error ? String(data.error) : '';
        const isAuth = res.status === 401 || res.status === 403 || !data || /unauth|forbidden|secret/i.test(detail);
        throw Object.assign(new Error(`Mail webhook ${res.status}${detail ? ': ' + detail : !data ? ': non-JSON response (check Web App access = Anyone)' : ''}`), { code: isAuth ? 'EAUTH' : 'EWEBHOOK' });
      }
      return { accepted: [message.to] };
    },
  };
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
  if (process.env.MAIL_WEBHOOK_URL) {
    transport = createWebhookTransport();
    return transport;
  }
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

const FONT_SANS = "'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function renderEmailShell({ badge, heading, bodyHtml, ctaUrl, ctaLabel }) {
  const baseUrl = loginUrl();
  const logoImg = baseUrl
    ? `<td width="44" valign="middle" style="padding-right:12px"><img src="${esc(baseUrl + '/cite-logo.png')}" width="36" height="36" alt="SyllBase" style="display:block;width:36px;height:36px;border-radius:50%;border:0" /></td>`
    : '';
  const cta = ctaUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px 0"><tr><td style="background:#1d4ed8;border-radius:8px"><a href="${esc(ctaUrl)}" style="display:inline-block;padding:11px 20px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;font-family:${FONT_SANS}">${esc(ctaLabel)}</a></td></tr></table>`
    : '';
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@500;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#fafafa;font-family:${FONT_SANS};color:#171717">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fafafa;padding:32px 16px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #ebebeb;border-radius:10px;overflow:hidden">
        <tr>
          <td style="height:4px;background:#1d4ed8;font-size:0;line-height:0">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:20px 28px;background:#ffffff;border-bottom:1px solid #ebebeb">
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                ${logoImg}
                <td valign="middle">
                  <div style="font-size:18px;font-weight:700;color:#171717;letter-spacing:-0.02em;line-height:1.2">SyllBase</div>
                  <div style="font-size:12px;color:#666666;margin-top:2px;line-height:1.2">Syllabus Management System</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:28px">
            ${badge ? `<div style="display:inline-block;padding:4px 10px;border-radius:999px;background:#eff6ff;color:#1d4ed8;border:1px solid #cce6ff;font-size:12px;font-weight:600;margin-bottom:12px">${esc(badge)}</div>` : ''}
            <h1 style="margin:0 0 16px 0;font-size:20px;line-height:1.3;font-weight:700;color:#171717;letter-spacing:-0.01em">${esc(heading)}</h1>
            <div style="font-size:14px;line-height:1.65;color:#262626">${bodyHtml}</div>
            ${cta}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;background:#fafafa;border-top:1px solid #ebebeb;font-size:12px;line-height:1.5;color:#666666">
            This is an automated message from SyllBase. Please do not reply to this email.
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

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
  const bodyHtml = `<p style="margin:0 0 12px 0">Hello <strong>${esc(first)}</strong>,</p>`
    + lines.map((l) => `<p style="margin:0 0 12px 0">${esc(l)}</p>`).join('')
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;background:#fafafa;border:1px solid #ebebeb;border-radius:8px">`
    + `<tr><td style="padding:14px 16px">`
    + `<div style="font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#666666;font-weight:600">Username</div>`
    + `<div style="font-size:14px;font-weight:600;color:#171717;margin:2px 0 12px 0">${esc(to)}</div>`
    + `<div style="font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:#666666;font-weight:600">Temporary password</div>`
    + `<div style="font-family:${FONT_MONO};font-size:16px;font-weight:700;color:#1d4ed8;letter-spacing:0.04em;margin-top:2px">${esc(password)}</div>`
    + `</td></tr></table>`
    + `<p style="margin:0;font-size:13px;color:#666666">You will be asked to choose your own password the first time you sign in.</p>`;
  const html = renderEmailShell({
    badge: forgot ? 'Password Reset' : 'Account Credentials',
    heading: forgot ? 'Your temporary password' : 'Welcome to SyllBase',
    bodyHtml,
    ctaUrl: url,
    ctaLabel: 'Sign in to SyllBase',
  });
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
  const bodyHtml = `<p style="margin:0 0 12px 0">Hello <strong>${esc(first)}</strong>,</p>`
    + lines.map((l) => `<p style="margin:0 0 12px 0">${esc(l)}</p>`).join('');
  const html = renderEmailShell({
    badge: 'Notification',
    heading: subject,
    bodyHtml,
    ctaUrl: url,
    ctaLabel: label,
  });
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

// A 6-digit verification code for student registration: proves ownership of the @email.lcup.edu.ph inbox.
function composeVerificationCode({ name, code }) {
  const first = String(name || '').trim() || 'Student';
  const subject = 'Your SyllBase verification code';
  const text = [
    'Hello ' + first + ',', '',
    'Use this 6-digit verification code to complete your student registration in SyllBase:', '',
    'Verification code: ' + code, '',
    'This code expires in 10 minutes. If you did not request this, you can safely ignore this email.', '',
    'Syllabus Management System',
  ].join('\n');
  const bodyHtml = `<p style="margin:0 0 12px 0">Hello <strong>${esc(first)}</strong>,</p>`
    + `<p style="margin:0 0 12px 0">Use this 6-digit verification code to verify your institutional email and complete your student registration in SyllBase:</p>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;background:#fafafa;border:1px solid #ebebeb;border-radius:8px">`
    + `<tr><td style="padding:16px;text-align:center">`
    + `<div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#666666;font-weight:600">Verification code</div>`
    + `<div style="font-family:${FONT_MONO};font-size:28px;font-weight:700;color:#1d4ed8;letter-spacing:0.22em;margin-top:6px">${esc(code)}</div>`
    + `</td></tr></table>`
    + `<p style="margin:0;font-size:13px;color:#666666">This code expires in 10 minutes. If you did not request this, you can safely ignore this email.</p>`;
  const html = renderEmailShell({
    badge: 'Email Verification',
    heading: 'Verify your email address',
    bodyHtml,
  });
  return { subject, text, html };
}

async function sendVerificationCode({ to, name, code }) {
  try {
    const t = getTransport();
    if (!t) {
      console.warn('MAIL: SMTP is not configured (SMTP_HOST, MAIL_FROM), so no verification code was sent to ' + to);
      return { sent: false, reason: 'not_configured' };
    }
    await sendWithTimeout(t, { from: process.env.MAIL_FROM || 'no-reply@localhost', to, ...composeVerificationCode({ name, code }) });
    return { sent: true };
  } catch (err) {
    console.error('MAIL ERROR: could not send verification code to ' + to + ' (' + ((err && err.code) || 'no code') + '): ' + (err && err.message));
    return { sent: false, reason: reasonOf(err) };
  }
}

module.exports = { sendCredentials, sendNotice, sendVerificationCode, setTransport, setSendTimeoutMs, compose, composeNotice, composeVerificationCode, configured };
