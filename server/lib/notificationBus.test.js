'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const notificationBus = require('./notificationBus');
const { createNotification } = require('./notify');

function fakeStream() {
  const req = new EventEmitter();
  const res = new EventEmitter();
  res.headers = {};
  res.chunks = [];
  res.statusCode = null;
  res.writableEnded = false;
  res.destroyed = false;
  res.status = (code) => { res.statusCode = code; return res; };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.flushHeaders = () => { res.flushed = true; };
  res.write = (chunk) => { res.chunks.push(String(chunk)); return true; };
  res.end = () => { res.writableEnded = true; res.emit('close'); };
  return { req, res };
}

test('subscribe sets SSE headers, sends ready event, and cleans up on close', () => {
  const bus = notificationBus.createNotificationBus({ heartbeatMs: 0 });
  const { req, res } = fakeStream();
  bus.subscribe(7, res, req);

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['content-type'], 'text/event-stream; charset=utf-8');
  assert.equal(res.headers['cache-control'], 'no-cache, no-transform');
  assert.equal(res.headers['x-accel-buffering'], 'no');
  assert.equal(res.flushed, true);
  assert.match(res.chunks.join(''), /event: ready/);
  assert.equal(bus.connectionCount(7), 1);

  req.emit('close');
  assert.equal(bus.connectionCount(7), 0);
  assert.equal(bus.connectionCount(), 0);
});

test('publishUser delivers only to target user tabs and publishAll broadcasts to everyone', () => {
  const bus = notificationBus.createNotificationBus({ heartbeatMs: 0 });
  const a1 = fakeStream();
  const a2 = fakeStream();
  const b1 = fakeStream();
  bus.subscribe(1, a1.res, a1.req);
  bus.subscribe(1, a2.res, a2.req);
  bus.subscribe(2, b1.res, b1.req);

  const n = bus.publishUser(1, { kind: 'notification', type: 'comment', syllabusId: 42 });
  assert.equal(n, 2);
  assert.match(a1.res.chunks.at(-1), /event: update\ndata: \{"kind":"notification","type":"comment","syllabusId":42\}/);
  assert.match(a2.res.chunks.at(-1), /event: update\ndata: \{"kind":"notification","type":"comment","syllabusId":42\}/);
  assert.equal(b1.res.chunks.length, 1); // only ready

  const all = bus.publishAll({ kind: 'year', activeAcademicYear: '2027-2028' });
  assert.equal(all, 3);
  assert.match(b1.res.chunks.at(-1), /"activeAcademicYear":"2027-2028"/);

  bus.closeAll();
  assert.equal(bus.connectionCount(), 0);
  assert.equal(a1.res.writableEnded, true);
  assert.equal(b1.res.writableEnded, true);
});

test('maxPerUser cap closes the oldest tab when exceeded', () => {
  const bus = notificationBus.createNotificationBus({ heartbeatMs: 0, maxPerUser: 2 });
  const s1 = fakeStream();
  const s2 = fakeStream();
  const s3 = fakeStream();
  bus.subscribe(9, s1.res, s1.req);
  bus.subscribe(9, s2.res, s2.req);
  bus.subscribe(9, s3.res, s3.req);

  assert.equal(s1.res.writableEnded, true);
  assert.equal(s2.res.writableEnded, false);
  assert.equal(s3.res.writableEnded, false);
  assert.equal(bus.connectionCount(9), 2);
  bus.closeAll();
});

test('createNotification publishes an immediate SSE update for the recipient', async () => {
  const s = fakeStream();
  notificationBus.subscribe(55, s.res, s.req);
  try {
    const fakeDb = { query: async () => [{}] };
    await createNotification(fakeDb, { userId: 55, type: 'status', syllabusId: 12, title: 'Approved', body: 'Done' });
    assert.match(s.res.chunks.at(-1), /"kind":"notification","type":"status","syllabusId":12/);
  } finally {
    s.req.emit('close');
  }
});
