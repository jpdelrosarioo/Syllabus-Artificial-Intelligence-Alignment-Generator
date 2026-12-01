// Run: npm test (from the project root). A fake transport stands in for SMTP: nothing leaves the machine.
const test = require('node:test');
const assert = require('node:assert');
const mailer = require('./mailer');

const fake = (fail) => { const sent = []; return { sent, sendMail: async (m) => { if (fail) throw new Error('smtp down'); sent.push(m); } }; };
const env = (vars, fn) => async () => {
  const old = { ...process.env };
  Object.assign(process.env, vars);
  try { await fn(); } finally { mailer.setTransport(null); for (const k of Object.keys(vars)) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } }
};

test('a welcome email names the username and the temporary password, the login link, and the change at first sign-in', env({ APP_URL: 'http://app.test/' }, async () => {
  const t = fake(); mailer.setTransport(t);
  const r = await mailer.sendCredentials({ to: 'ann@x.ph', name: 'Ann', password: 'Pw-Abc234xyz', reason: 'welcome' });
  assert.deepStrictEqual(r, { sent: true });
  const m = t.sent[0];
  assert.strictEqual(m.to, 'ann@x.ph');
  assert.match(m.text, /Username: ann@x\.ph/); assert.match(m.text, /Temporary password: Pw-Abc234xyz/);
  assert.match(m.text, /Sign in at http:\/\/app\.test$/m); assert.match(m.text, /choose your own password/);
  assert.match(m.html, /Pw-Abc234xyz/);
}));

test('the forgot email says it expires and that ignoring it changes nothing', env({}, async () => {
  const t = fake(); mailer.setTransport(t);
  await mailer.sendCredentials({ to: 'ann@x.ph', name: 'Ann', password: 'Pw-Abc234xyz', reason: 'forgot' });
  assert.match(t.sent[0].subject, /temporary password/i);
  assert.match(t.sent[0].text, /30 minutes/); assert.match(t.sent[0].text, /current password still works/);
}));

test('a name or address with markup cannot inject into the HTML body', env({}, async () => {
  const t = fake(); mailer.setTransport(t);
  await mailer.sendCredentials({ to: 'a@x.ph', name: '<img src=x onerror=alert(1)>', password: 'P<w>1', reason: 'welcome' });
  assert.doesNotMatch(t.sent[0].html, /<img/); assert.match(t.sent[0].html, /&lt;img/); assert.match(t.sent[0].html, /P&lt;w&gt;1/);
}));

test('with no SMTP settings nothing is sent and the result says why; a failing transport reports failed and never throws or leaks the password', env({ SMTP_HOST: '', MAIL_FROM: '' }, async () => {
  mailer.setTransport(null);
  delete process.env.SMTP_HOST; delete process.env.MAIL_FROM;
  assert.deepStrictEqual(await mailer.sendCredentials({ to: 'a@x.ph', name: 'A', password: 'Secret-9xyz' }), { sent: false, reason: 'not_configured' });
  const logged = []; const origErr = console.error; console.error = (...a) => logged.push(a.join(' '));
  try {
    mailer.setTransport(fake(true));
    assert.deepStrictEqual(await mailer.sendCredentials({ to: 'a@x.ph', name: 'A', password: 'Secret-9xyz' }), { sent: false, reason: 'failed' });
  } finally { console.error = origErr; }
  assert.ok(logged.length === 1 && !logged.join('').includes('Secret-9xyz'));
}));

test('a failure is named for what to fix: login refused, server unreachable, or something else', env({ SMTP_HOST: 'h', MAIL_FROM: 'f@x.ph' }, async () => {
  const origErr = console.error; console.error = () => {};
  try {
    for (const [code, reason] of [['EAUTH', 'auth'], ['ECONNECTION', 'unreachable'], ['ETIMEDOUT', 'unreachable'], ['ENOTFOUND', 'unreachable'], ['EENVELOPE', 'failed'], [undefined, 'failed']]) {
      mailer.setTransport({ sendMail: async () => { throw Object.assign(new Error('x'), { code }); } });
      assert.deepStrictEqual(await mailer.sendCredentials({ to: 'a@x.ph', name: 'A', password: 'Secret-9xyz' }), { sent: false, reason }, String(code));
    }
  } finally { console.error = origErr; }
}));

test('a notice email greets by name, lists its lines, links back to the app, and cannot be injected through them', env({ APP_URL: 'http://app.test/' }, async () => {
  const t = fake(); mailer.setTransport(t);
  const r = await mailer.sendNotice({ to: 'fay@x.ph', name: 'Fay', subject: 'New deadline: IT 204', lines: ['Submit by Oct 30.', 'Use <b>v4</b>.'] });
  assert.deepStrictEqual(r, { sent: true });
  const m = t.sent[0];
  assert.strictEqual(m.to, 'fay@x.ph'); assert.strictEqual(m.subject, 'New deadline: IT 204');
  assert.match(m.text, /^Hello Fay,/); assert.match(m.text, /Submit by Oct 30\./); assert.match(m.text, /Open the Syllabus Management System: http:\/\/app\.test$/m);
  assert.doesNotMatch(m.html, /<b>v4/); assert.match(m.html, /&lt;b&gt;v4&lt;\/b&gt;/); assert.match(m.html, /href="http:\/\/app\.test"/);
  assert.doesNotMatch(m.text + m.html, /password/i, 'a notice never carries a password');
}));

test('a notice email with no SMTP settings is not sent and says why, and a failing transport never throws', env({ SMTP_HOST: '', MAIL_FROM: '' }, async () => {
  mailer.setTransport(null);
  delete process.env.SMTP_HOST; delete process.env.MAIL_FROM;
  assert.deepStrictEqual(await mailer.sendNotice({ to: 'a@x.ph', name: 'A', subject: 'S', lines: ['x'] }), { sent: false, reason: 'not_configured' });
  mailer.setTransport(fake(true));
  assert.deepStrictEqual(await mailer.sendNotice({ to: 'a@x.ph', name: 'A', subject: 'S', lines: ['x'] }), { sent: false, reason: 'failed' });
}));

test('a hung SMTP server times out cleanly and reports unreachable instead of stalling requests', env({ SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'f@x.ph' }, async () => {
  const origErr = console.error; console.error = () => {};
  mailer.setSendTimeoutMs(40);
  mailer.setTransport({ sendMail: () => new Promise(() => {}) });
  try {
    const started = Date.now();
    const r = await mailer.sendCredentials({ to: 'a@x.ph', name: 'A', password: 'Secret-9xyz' });
    assert.deepStrictEqual(r, { sent: false, reason: 'unreachable' });
    assert.ok(Date.now() - started < 1000, 'timed out promptly');
    const n = await mailer.sendNotice({ to: 'a@x.ph', name: 'A', subject: 'S', lines: ['x'] });
    assert.deepStrictEqual(n, { sent: false, reason: 'unreachable' });
  } finally {
    mailer.setSendTimeoutMs(null);
    console.error = origErr;
  }
}));

test('Brevo HTTPS API sends credentials when BREVO_API_KEY and MAIL_FROM are set, and maps auth/network errors cleanly', env({
  BREVO_API_KEY: 'xkeysib-test-key',
  MAIL_FROM: 'Syllabus Management System <sender@example.edu.ph>',
  SMTP_HOST: '',
}, async () => {
  const calls = [];
  const origFetch = global.fetch;
  const origErr = console.error;
  console.error = () => {};
  try {
    global.fetch = async (url, opts) => {
      calls.push({ url, headers: opts.headers, body: JSON.parse(opts.body) });
      return { ok: true, status: 201, json: async () => ({ messageId: '<1>' }) };
    };
    const ok = await mailer.sendCredentials({ to: 'fay@email.lcup.edu.ph', name: 'Fay', password: 'Pw-Abc234xyz' });
    assert.deepStrictEqual(ok, { sent: true });
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].url, 'https://api.brevo.com/v3/smtp/email');
    assert.strictEqual(calls[0].headers['api-key'], 'xkeysib-test-key');
    assert.deepStrictEqual(calls[0].body.sender, { name: 'Syllabus Management System', email: 'sender@example.edu.ph' });
    assert.deepStrictEqual(calls[0].body.to, [{ email: 'fay@email.lcup.edu.ph' }]);
    assert.match(calls[0].body.textContent, /Pw-Abc234xyz/);

    global.fetch = async () => ({ ok: false, status: 401, json: async () => ({ message: 'Key not found' }) });
    const badKey = await mailer.sendCredentials({ to: 'fay@email.lcup.edu.ph', name: 'Fay', password: 'Pw-Abc234xyz' });
    assert.deepStrictEqual(badKey, { sent: false, reason: 'auth' });

    global.fetch = async () => { throw new TypeError('fetch failed'); };
    const offline = await mailer.sendNotice({ to: 'fay@email.lcup.edu.ph', name: 'Fay', subject: 'Notice', lines: ['Hello'] });
    assert.deepStrictEqual(offline, { sent: false, reason: 'unreachable' });
  } finally {
    global.fetch = origFetch;
    console.error = origErr;
  }
}));

test('Google Apps Script webhook sends Gmail over HTTPS when MAIL_WEBHOOK_URL is set, and maps auth/network errors cleanly', env({
  MAIL_WEBHOOK_URL: 'https://script.google.com/macros/s/test-deploy/exec',
  MAIL_WEBHOOK_SECRET: 'shared-secret-123',
  MAIL_FROM: 'SyllBase <syllbase@gmail.com>',
  BREVO_API_KEY: '',
  SMTP_HOST: '',
}, async () => {
  const calls = [];
  const origFetch = global.fetch;
  const origErr = console.error;
  console.error = () => {};
  try {
    global.fetch = async (url, opts) => {
      calls.push({ url, body: JSON.parse(opts.body) });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    };
    const ok = await mailer.sendCredentials({ to: 'fay@email.lcup.edu.ph', name: 'Fay', password: 'Pw-Abc234xyz' });
    assert.deepStrictEqual(ok, { sent: true });
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].url, 'https://script.google.com/macros/s/test-deploy/exec');
    assert.strictEqual(calls[0].body.secret, 'shared-secret-123');
    assert.strictEqual(calls[0].body.to, 'fay@email.lcup.edu.ph');
    assert.strictEqual(calls[0].body.fromName, 'SyllBase');
    assert.match(calls[0].body.text, /Pw-Abc234xyz/);

    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: false, error: 'Unauthorized' }) });
    const badSecret = await mailer.sendCredentials({ to: 'fay@email.lcup.edu.ph', name: 'Fay', password: 'Pw-Abc234xyz' });
    assert.deepStrictEqual(badSecret, { sent: false, reason: 'auth' });

    global.fetch = async () => { throw new TypeError('fetch failed'); };
    const offline = await mailer.sendNotice({ to: 'fay@email.lcup.edu.ph', name: 'Fay', subject: 'Notice', lines: ['Hello'] });
    assert.deepStrictEqual(offline, { sent: false, reason: 'unreachable' });
  } finally {
    global.fetch = origFetch;
    console.error = origErr;
  }
}));
