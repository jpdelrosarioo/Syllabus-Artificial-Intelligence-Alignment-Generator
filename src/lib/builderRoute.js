// Where the app is, kept in the URL path so a browser refresh lands back there cleanly (no "#").
//  - every screen is "/<page>" (/dashboard, /reports, /my-syllabi);
//  - the Syllabus Builder adds what it needs to come back to the same work: "/builder?id=12&mode=upload&job=abc",
//    id = the saved draft, mode = 'upload' while a PDF import is open, job = the PDF scan the server keeps for that import
//    (server/lib/pdfImportJobs.js). A new builder with nothing saved yet is just "/builder".
// Legacy hash URLs ("#reports", "#builder?id=7") are still accepted when reading so old bookmarks keep working.
// On a page load, "/builder" alone opens My Syllabi (a blank builder would only lose the person's place); with a draft id or an
// open PDF import the builder is opened again on that work.

const JOB_ID = /^[A-Za-z0-9_-]{8,64}$/;

// Extract a raw route string from either a string ("/builder?id=3", "#reports") or a Location-like object ({ pathname, search, hash }).
function rawRouteOf(input) {
  if (input && typeof input === 'object') {
    const pathname = String(input.pathname || '');
    const search = String(input.search || '');
    const hash = String(input.hash || '');
    const cleanPath = pathname.replace(/^\/+|\/+$/g, '');
    if (cleanPath && cleanPath !== 'index.html') return cleanPath + search;
    if (hash) return hash;
    return '';
  }
  return String(input || '');
}

// { page, params } from a path ("/builder?id=3", "/reports") or legacy hash ("#builder?id=3", "#/reports"). Malformed input gives page ''.
export function readRoute(input) {
  let raw = rawRouteOf(input).trim();
  const q = raw.indexOf('?');
  const query = q >= 0 ? raw.slice(q + 1) : '';
  if (q >= 0) raw = raw.slice(0, q);
  raw = raw.replace(/^#?\/+/, '').replace(/^#/, '').replace(/\/+$/, '');
  let page = '';
  try { page = decodeURIComponent(raw); } catch { /* malformed route */ }
  let params;
  try { params = new URLSearchParams(query); } catch { params = new URLSearchParams(); }
  return { page, params };
}

export const readHash = readRoute;
export const pageOfRoute = (input) => readRoute(input).page;
export const pageOfHash = pageOfRoute;

export const pagePath = (page) => (page ? '/' + encodeURIComponent(String(page)) : '/');

// True for the app root ("/", "/index.html") and any known single-segment screen path ("/dashboard", "/my-syllabi/", "/builder").
// Unknown paths like "/adadasd" or "/dashboard/extra" return false so main.jsx shows NotFound.
export function isKnownAppPath(pathname, knownPages) {
  const raw = String(pathname || '').trim();
  if (!raw || raw === '/' || raw === '/index.html') return true;
  const trimmed = raw.replace(/^\/+|\/+$/g, '');
  if (!trimmed || trimmed.includes('/')) return false;
  let page = '';
  try { page = decodeURIComponent(trimmed); } catch { return false; }
  if (page === 'login' || page === 'register') return true;
  return knownPages instanceof Set ? knownPages.has(page) : Array.isArray(knownPages) && knownPages.includes(page);
}

// The builder's own part of the URL; anything unusable is dropped (null).
export function builderState(input) {
  const { page, params } = readRoute(input);
  if (page !== 'builder') return null;
  const n = Number(params.get('id'));
  const id = Number.isSafeInteger(n) && n > 0 ? n : null;
  const mode = params.get('mode') === 'upload' ? 'upload' : null;
  const rawJob = params.get('job');
  const job = mode && rawJob && JOB_ID.test(rawJob) ? rawJob : null;
  return { id, mode, job };
}

// Clean path for the builder's current work (e.g. "/builder?id=12&mode=upload&job=...").
export function builderPath({ id = null, mode = null, job = null } = {}) {
  const params = new URLSearchParams();
  if (Number.isSafeInteger(id) && id > 0) params.set('id', String(id));
  if (mode === 'upload') {
    params.set('mode', 'upload');
    if (job && JOB_ID.test(job)) params.set('job', job);
  }
  const query = params.toString();
  return '/builder' + (query ? '?' + query : '');
}

// Legacy hash helper retained for callers/tests expecting "#builder...".
export function builderHash(opts = {}) {
  return '#' + builderPath(opts).replace(/^\//, '');
}

// What a page load opens: { page, editing, restore }. `editing` is the draft to open in the builder ({ syllabusId }) and
// `restore` the builder's mode and PDF scan to pick up again; both are null for every other screen.
export function routeOnLoad(input) {
  const page = pageOfRoute(input);
  if (page !== 'builder') return { page, editing: null, restore: null };
  const state = builderState(input);
  if (!state.id && !state.mode) return { page: 'my-syllabi', editing: null, restore: null };
  return { page: 'builder', editing: state.id ? { syllabusId: state.id } : null, restore: { mode: state.mode || 'form', job: state.job } };
}

// A fresh id for one PDF scan (sent as ?job=..., kept in the builder's URL).
export function newImportJobId(random = () => Math.random()) {
  try {
    if (globalThis.crypto?.randomUUID) return 'j' + globalThis.crypto.randomUUID().replace(/-/g, '');
  } catch { /* not available (an insecure origin): fall back */ }
  let s = 'j' + Date.now().toString(36);
  while (s.length < 28) s += Math.floor(random() * 36).toString(36);
  return s;
}
