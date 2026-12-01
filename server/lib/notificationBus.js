'use strict';
// In-process Server-Sent Events (SSE) hub for instant notification, message, and academic-year updates.
// Clients keep a single lightweight EventSource open to GET /api/notifications/stream; when a notification
// is created, a message is sent, or the active academic year changes, connected tabs are woken up immediately
// instead of waiting for the next polling interval. All writes are best-effort and never throw.

const HEARTBEAT_MS = 25 * 1000;
const MAX_PER_USER = 10;

function createNotificationBus({ heartbeatMs = HEARTBEAT_MS, maxPerUser = MAX_PER_USER } = {}) {
  const clients = new Map(); // userId (number) -> Set<res>
  let heartbeat = null;

  function totalCount() {
    let n = 0;
    for (const set of clients.values()) n += set.size;
    return n;
  }

  function stopHeartbeatIfIdle() {
    if (totalCount() === 0 && heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
  }

  function remove(userId, res) {
    const set = clients.get(userId);
    if (!set) return;
    set.delete(res);
    if (set.size === 0) clients.delete(userId);
    stopHeartbeatIfIdle();
  }

  function safeWrite(userId, res, chunk) {
    if (res.writableEnded || res.destroyed) {
      remove(userId, res);
      return false;
    }
    try {
      res.write(chunk);
      return true;
    } catch {
      remove(userId, res);
      return false;
    }
  }

  function ensureHeartbeat() {
    if (heartbeat || heartbeatMs <= 0) return;
    heartbeat = setInterval(() => {
      for (const [uid, set] of clients.entries()) {
        for (const res of [...set]) safeWrite(uid, res, ': ping\n\n');
      }
    }, heartbeatMs);
    if (typeof heartbeat.unref === 'function') heartbeat.unref();
  }

  function subscribe(userId, res, req = null) {
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) return () => {};

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    let set = clients.get(uid);
    if (!set) {
      set = new Set();
      clients.set(uid, set);
    }
    // Cap concurrent tabs per user: close the oldest stream if exceeded.
    while (set.size >= maxPerUser) {
      const oldest = set.values().next().value;
      set.delete(oldest);
      try { oldest.end(); } catch {}
    }

    set.add(res);
    ensureHeartbeat();
    safeWrite(uid, res, 'retry: 5000\nevent: ready\ndata: {}\n\n');

    const cleanup = () => remove(uid, res);
    if (req && typeof req.on === 'function') req.on('close', cleanup);
    if (typeof res.on === 'function') {
      res.on('close', cleanup);
      res.on('error', cleanup);
    }
    return cleanup;
  }

  function publishUser(userId, payload = { kind: 'notification' }) {
    const uid = Number(userId);
    const set = clients.get(uid);
    if (!set || set.size === 0) return 0;
    const frame = `event: update\ndata: ${JSON.stringify(payload)}\n\n`;
    let delivered = 0;
    for (const res of [...set]) {
      if (safeWrite(uid, res, frame)) delivered += 1;
    }
    return delivered;
  }

  function publishAll(payload = { kind: 'year' }) {
    const frame = `event: update\ndata: ${JSON.stringify(payload)}\n\n`;
    let delivered = 0;
    for (const [uid, set] of [...clients.entries()]) {
      for (const res of [...set]) {
        if (safeWrite(uid, res, frame)) delivered += 1;
      }
    }
    return delivered;
  }

  function closeAll() {
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
    for (const set of clients.values()) {
      for (const res of set) {
        try { res.end(); } catch {}
      }
    }
    clients.clear();
  }

  function connectionCount(userId = null) {
    if (userId == null) return totalCount();
    const set = clients.get(Number(userId));
    return set ? set.size : 0;
  }

  return { subscribe, publishUser, publishAll, closeAll, connectionCount };
}

const defaultBus = createNotificationBus();

module.exports = {
  createNotificationBus,
  ...defaultBus,
};
