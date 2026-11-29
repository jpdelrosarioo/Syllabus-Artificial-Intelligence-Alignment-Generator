// The Admin Program Outcome reference API (server/routes/programPoReference.js). Uses the same base URL,
// credentials (the session cookie: no token is kept in the browser, see api.js), timeout, and password-change handling.
import { notifyPasswordChangeRequired } from './api.js';

const BASE = (import.meta.env && import.meta.env.VITE_API_URL) || (import.meta.env && import.meta.env.PROD ? '/api' : 'http://localhost:3001/api');
const DEFAULT_TIMEOUT_MS = 30 * 1000;

async function request(path, options = {}) {
  let res;
  const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? (options.signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([options.signal, AbortSignal.timeout(DEFAULT_TIMEOUT_MS)]) : options.signal || AbortSignal.timeout(DEFAULT_TIMEOUT_MS))
    : options.signal;
  try {
    res = await fetch(`${BASE}${path}`, { credentials: 'include', ...options, signal, headers: { 'Content-Type': 'application/json', ...options.headers } });
  } catch (err) {
    if (err && err.name === 'AbortError' && options.signal?.aborted) throw err;
    throw new Error('Cannot reach the server. Check that the API is running and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 403 && data.code === 'password_change_required') notifyPasswordChangeRequired();
  if (!res.ok) throw Object.assign(new Error(data.error || data.message || `Request failed (${res.status})`), { status: res.status, data });
  return data;
}
const base = (id) => `/programs/${encodeURIComponent(String(id))}/po-reference`;
export const poReference = {
  overview: (id) => request(base(id)),
  compare: (id, from, to) => request(`${base(id)}/compare?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  candidates: (id) => request(`${base(id)}/candidates`),
  record: (id) => request(`${base(id)}/record`, { method: 'POST', body: '{}' }),
  adopt: (id, referenceId, note) => request(`${base(id)}/adopt`, { method: 'POST', body: JSON.stringify({ referenceId, note }) }),
};
