import { tr } from "../i18n/index.js";
import { baseRevisionsFor, nextKnown, isRevisionProblem } from './contentRevisions.js';
import { approvedRefusalText } from './approvedRefusal.js';

const API = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:3001/api');
// The API's origin (the API URL without its /api suffix): profile photo URLs are relative to it.
export const API_ORIGIN = API.replace(/\/api\/?$/, '');
// Always URL-encode path segments to prevent client-side path traversal.
const seg = (value) => encodeURIComponent(String(value));

const DEFAULT_TIMEOUT_MS = 30 * 1000;
const AI_TIMEOUT_MS = 3 * 60 * 1000;
const UPLOAD_TIMEOUT_MS = 60 * 1000;

function withTimeoutSignal(callerSignal, timeoutMs = DEFAULT_TIMEOUT_MS) {
  if (typeof AbortSignal === 'undefined' || typeof AbortSignal.timeout !== 'function') return callerSignal;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!callerSignal) return timeoutSignal;
  return typeof AbortSignal.any === 'function' ? AbortSignal.any([callerSignal, timeoutSignal]) : callerSignal;
}

// Where an uploaded syllabus file is read: the authorized route (the server has no public /uploads folder). versionId: one of the syllabus's versions.
export const syllabusFileUrl = (syllabusId, versionId = null, download = false) => {
  const query = [versionId ? 'version=' + seg(versionId) : '', download ? 'download=1' : ''].filter(Boolean).join('&');
  return `${API}/syllabi/${seg(syllabusId)}/file${query ? '?' + query : ''}`;
};
const TOKEN_KEY = 'sms_jwt';

// The server signs the browser in with an HttpOnly session cookie, and that cookie is what authorizes every call. The sign-in answer still carries a token for older
// scripts, but the browser does not keep it: anything in localStorage can be read by a script injected into the page, and this token authorizes nothing here.
// A token an older version of the app left behind is removed.
try { localStorage.removeItem(TOKEN_KEY); } catch {}
export const tokenStore = {
  get: () => null,
  set: () => {},
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch {} },
};

// Adds Authorization: Bearer <jwt> when a token is stored.
function authHeaders(extra = {}) {
  const token = tokenStore.get();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

// The server refuses everything while a generated password is still to be replaced (403, code password_change_required). The app
// registers one handler that shows the "choose your own password" screen; any call that hits it ends up there.
let passwordChangeHandler = null;
export const onPasswordChangeRequired = (fn) => { passwordChangeHandler = fn; };
export const notifyPasswordChangeRequired = () => { if (passwordChangeHandler) passwordChangeHandler(); };

async function parseAndCheck(res, fallbackLabel = 'Request failed') {
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) tokenStore.clear(); // expired/invalid session
  if (res.status === 403 && data.code === 'password_change_required') notifyPasswordChangeRequired();
  if (!res.ok) throw Object.assign(new Error(approvedRefusalText(data) || tr(data.message || data.error) || `${fallbackLabel} (${res.status})`), { status: res.status, data });
  return data;
}

async function request(path, { timeoutMs = DEFAULT_TIMEOUT_MS, ...options } = {}) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      credentials: 'include',
      ...options,
      signal: options.keepalive && !options.signal ? undefined : withTimeoutSignal(options.signal, timeoutMs),
      headers: authHeaders({ 'Content-Type': 'application/json', ...options.headers }),
    });
  } catch (err) {
    if (err && err.name === 'AbortError' && options.signal?.aborted) throw err;
    throw new Error('Cannot reach the server. Check that the API is running and try again.');
  }
  return parseAndCheck(res, 'Request failed');
}

async function requestForm(path, { method = 'POST', body, fallbackLabel = 'Upload failed', timeoutMs = UPLOAD_TIMEOUT_MS, signal } = {}) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      credentials: 'include',
      headers: authHeaders(),
      body,
      signal: withTimeoutSignal(signal, timeoutMs),
    });
  } catch (err) {
    if (err && err.name === 'AbortError' && signal?.aborted) throw err;
    throw new Error('Cannot reach the server. Check that the API is running and try again.');
  }
  return parseAndCheck(res, fallbackLabel);
}

// Student registration: scan the COR (multipart), then register with only a password; the server keeps the scan.
export const students = {
  // termsVersion: the version of the Terms and Conditions the student agreed to (src/lib/corTerms.js); the server records it with the account
  scan: async (file, consent = false, termsVersion = '') => {
    const fd = new FormData();
    fd.append('consent', consent ? 'yes' : 'no'); // text fields go before the file so the server sees them first
    fd.append('terms', consent ? String(termsVersion || '') : '');
    fd.append('cor', file);
    return requestForm('/students/scan', { method: 'POST', body: fd, fallbackLabel: 'Scan failed', timeoutMs: 70 * 1000 });
  },
  sendCode: (email) => request('/students/send-code', { method: 'POST', body: JSON.stringify({ email }) }),
  register: (password, email, code) => request('/students/register', { method: 'POST', body: JSON.stringify({ password, email, code }) }),
  me: () => request('/students/me'),
  // Read-only: the approved syllabi of the student's enrolled subjects, and one of them with its content.
  syllabi: () => request('/students/syllabi'),
  syllabus: (id) => request(`/students/syllabi/${seg(id)}`),
  // the uploaded PDF of an approved syllabus, on the API's origin (the page may be served from another one, as Vite is in development)
  fileUrl: (id) => `${API}/students/syllabi/${seg(id)}/file`,
};

export const auth = {
  login: async (email, password, remember = false) => {
    const data = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password, remember }) });
    if (data.token) tokenStore.set(data.token);
    return data;
  },
  verify2fa: async (code) => {
    const data = await request('/auth/login/2fa', { method: 'POST', body: JSON.stringify({ code }) });
    if (data.token) tokenStore.set(data.token);
    return data;
  },
  twoFactorStatus: () => request('/auth/2fa/status'),
  twoFactorSetup: () => request('/auth/2fa/setup', { method: 'POST' }),
  twoFactorEnable: (code) => request('/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) }),
  twoFactorDisable: ({ password, code }) => request('/auth/2fa/disable', { method: 'POST', body: JSON.stringify({ password, code }) }),
  google: async (idToken) => {
    const data = await request('/auth/google', { method: 'POST', body: JSON.stringify({ token: idToken }) });
    tokenStore.set(data.token);
    return data;
  },
  logout: async () => { tokenStore.clear(); return request('/auth/logout', { method: 'POST' }); },
  me: () => request('/auth/me'),
  // A temporary password is emailed; the answer is the same whether or not the email is registered.
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  // { newPassword } right after a generated password; { currentPassword, newPassword } otherwise.
  changePassword: (body) => request('/auth/change-password', { method: 'POST', body: JSON.stringify(body) }),
};

// Mandatory revision contract for builder content (see lib/contentRevisions.js and server/lib/contentRevision.js). Revisions live only in this tab's memory, so a tab
// that is still showing older text always carries older revisions and its save is refused instead of overwriting newer content.
const contentRevisions = new Map();
export const isRevisionConflict = isRevisionProblem; // a 409 (outdated copy) or a 428 (no base revision): in both nothing was written

// "?year=..." for a list request, or "" when no year is asked for (the server then uses the current academic year). `joiner` is '?' for the first parameter, '&' after one.
const yearQuery = (year, joiner = '?') => (year ? `${joiner}year=${seg(year)}` : '');

async function postPdf(path, file) {
  const body = new FormData(); body.append('file', file);
  const controller = new AbortController();
  // A scanned syllabus is OCR'd page by page on the server (up to 9 minutes, server/lib/pdfImport.js MAX_MS); wait a little longer than that.
  const timeout = setTimeout(() => controller.abort(), 10 * 60 * 1000);
  try {
    const res = await fetch(`${API}${path}`, { method: 'POST', credentials: 'include', headers: authHeaders(), body, signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) tokenStore.clear();
    if (res.status === 403 && data.code === 'password_change_required') notifyPasswordChangeRequired();
    if (!res.ok) throw Object.assign(new Error(data.error || 'pdfImport.failed'), { status: res.status, data });
    if (!data.fields || !Array.isArray(data.pages)) throw new Error('pdfImport.failed');
    return data;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('pdfImport.timeout');
    throw error;
  } finally { clearTimeout(timeout); }
}
export const syllabi = {
  pdfImportConfig: ({ signal } = {}) => request('/syllabi/pdf-import/config', { signal }),
  // `job` names the scan so the server keeps it (server/lib/pdfImportJobs.js) and a refresh can pick it up with pdfImportJob(job).
  importPdf: (id, file, { job } = {}) => postPdf(`/syllabi/${seg(id)}/import-pdf` + (job ? `?job=${seg(job)}` : ''), file),
  // No subject chosen yet: the server scans the PDF and returns the assigned subject its course code names (preview.subject).
  extractPdf: (file, { job } = {}) => postPdf('/syllabi/pdf-import/extract' + (job ? `?job=${seg(job)}` : ''), file),
  // { state: 'running' | 'done' | 'failed', kind, file: { name, size }, result? , status?, error? } for a scan started with { job }.
  pdfImportJob: (job, { signal } = {}) => request(`/syllabi/pdf-import/job/${seg(job)}`, { signal }),
  // The PDF of that scan, as a File (the preview pane and "read again" after a refresh).
  pdfImportJobFile: async (job, { name = 'syllabus.pdf', signal } = {}) => {
    const res = await fetch(`${API}/syllabi/pdf-import/job/${seg(job)}/file`, { credentials: 'include', headers: authHeaders(), signal: withTimeoutSignal(signal, UPLOAD_TIMEOUT_MS) });
    if (res.status === 401) tokenStore.clear();
    if (res.status === 403) {
      const data = await res.json().catch(() => ({}));
      if (data.code === 'password_change_required') notifyPasswordChangeRequired();
      throw Object.assign(new Error('pdfImport.interrupted'), { status: res.status, data });
    }
    if (!res.ok) throw Object.assign(new Error('pdfImport.interrupted'), { status: res.status });
    const blob = await res.blob();
    return new File([blob], name, { type: 'application/pdf' });
  },
  // `year` is the academic year (a label, or 'all'); without it the server answers for the current academic year (lib/academicYear.js)
  list: (year) => request('/syllabi' + yearQuery(year)),
  repository: (year) => request('/syllabi?scope=repository' + yearQuery(year, '&')),
  // Syllabi archived when their subject went to another faculty member: read-only records, left out of every other list.
  archived: (scope, year) => request('/syllabi?archived=1' + (scope === 'repository' ? '&scope=repository' : '') + yearQuery(year, '&')),
  create: (formData) => requestForm('/syllabi', { method: 'POST', body: formData, fallbackLabel: 'Upload failed' }),
  update: (id, data) => request(`/syllabi/${seg(id)}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id) => request(`/syllabi/${seg(id)}`, { method: 'DELETE' }),
  // The review chain: a reviewer (dean, Asst. VPAA, LIC Director) clears their own stage on the newest version; `stages` says who cleared which.
  clearStage: (id, note) => request(`/syllabi/${seg(id)}/stage-clear`, { method: 'POST', body: JSON.stringify(note ? { note } : {}) }),
  // A reviewer chooses to review the newest version without an AI check (server/lib/reviewAiChoice.js).
  reviewWithoutAi: (id, note) => request(`/syllabi/${seg(id)}/review-without-ai`, { method: 'POST', body: JSON.stringify(note ? { note } : {}) }),
  stages: (id) => request(`/syllabi/${seg(id)}/stages`),
  // Owner edit: multipart (optional file + note).
  edit: (id, formData) => requestForm(`/syllabi/${seg(id)}`, { method: 'PUT', body: formData, fallbackLabel: 'Save failed' }),
  versions: (id) => request(`/syllabi/${seg(id)}/versions`),
  // A syllabus as a reviewer reads it: the submitted version (the latest, or `versionId`) with its content, who wrote it and for which program and subject.
  review: (id, versionId) => request(`/syllabi/${seg(id)}/review${versionId ? '?version=' + seg(versionId) : ''}`),
  // The reviewer's comment thread of a syllabus; only an administrator can add to it.
  comments: (id) => request(`/syllabi/${seg(id)}/comments`),
  // A faculty member's syllabi with comments: { installed, counts: { [syllabusId]: { total, unread } } }; unread is null until the migration is run.
  commentSummary: () => request('/syllabi/comment-summary'),
  markCommentsRead: (id) => request(`/syllabi/${seg(id)}/comments/read`, { method: 'POST' }),
  addComment: (id, text) => request(`/syllabi/${seg(id)}/comments`, { method: 'POST', body: JSON.stringify({ text }) }),
  // The author's review of changed Program Outcomes: what changed, and the explicit adoption of exactly what was reviewed.
  poReview: (id) => request(`/syllabi/${seg(id)}/po-review`),
  adoptPoReview: (id, reviewedSha256) => request(`/syllabi/${seg(id)}/po-review/adopt`, { method: 'POST', body: JSON.stringify({ reviewedSha256, confirm: true }) }),
  // Structured builder content: a draft is created lazily, then saved section by section.
  formatReference: (url) => request('/syllabi/format-reference', { method: 'POST', body: JSON.stringify({ url }) }),
  searchReferences: (query, { kind = 'all', year } = {}) => request('/syllabi/search-references', { method: 'POST', body: JSON.stringify({ query, kind, ...(year ? { year } : {}) }) }),
  createDraft: () => request('/syllabi/drafts', { method: 'POST' }),
  getContent: async (id) => {
    const res = await request(`/syllabi/${seg(id)}/content`);
    if (res && res.revisions) contentRevisions.set(String(id), { ...res.revisions });
    return res;
  },
  // Submits a draft, or saves a new version of an existing syllabus (the current content is stored with it).
  prepareCheck: id => request(`/syllabi/${seg(id)}/prepare-check`, { method: 'POST' }),
  resumeDraft: id => request(`/syllabi/${seg(id)}/resume-draft`, { method: 'POST' }),
  publishContent: (id, note, reviewedRunId) => request(`/syllabi/${seg(id)}/publish`, { method: 'POST', body: JSON.stringify({ note, reviewedRunId }) }),
  submitContent: (id, note) => request(`/syllabi/${seg(id)}/submit`, { method: 'POST', body: JSON.stringify({ note }) }),
  saveContent: async (id, sections, schemaVersion) => {
    const known = contentRevisions.get(String(id));
    const body = { sections, schemaVersion };
    const baseRevisions = baseRevisionsFor(known, sections);
    if (baseRevisions) body.baseRevisions = baseRevisions;
    const res = await request(`/syllabi/${seg(id)}/content`, { method: 'PUT', body: JSON.stringify(body) });
    const next = nextKnown(known, sections, res);
    if (next) contentRevisions.set(String(id), next);
    return res;
  },
};

// Institution and program outcomes (read-only for faculty).
// Compliance checks (rules, plus AI recommendations when a model runs) stored by the server. `get` and `list` read stored runs;
// `recheck` runs the rules: the owner on the saved draft, an administrator on the latest submitted version. The same content returns the stored run, `force` makes a new one.
export const compliance = {
  get: (id) => request(`/syllabi/${seg(id)}/compliance`),
  recheck: (id, force = false) => request(`/syllabi/${seg(id)}/compliance/recheck`, { method: 'POST', timeoutMs: AI_TIMEOUT_MS, body: JSON.stringify(force ? { force: true } : {}) }),
  list: (syllabus = 'all', year, { report = false } = {}) => request(`/compliance?syllabus=${seg(syllabus)}${yearQuery(year, '&')}${report ? '&report=1' : ''}`),
  // reviewers: when each subject's syllabus was approved, for Program Compliance over time (the dashboard's View analytics)
  programApprovals: (year) => request(`/compliance/program-approvals${yearQuery(year)}`),
  // admin: the latest check of each submitted syllabus, newest first. { limit, from, to }: from/to are ISO instants (from inclusive, to exclusive).
  history: ({ limit, from, to, year } = {}) => {
    const q = new URLSearchParams();
    if (year) q.set('year', year);
    if (limit) q.set('limit', limit);
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    return request(`/compliance/history${q.toString() ? `?${q}` : ''}`);
  },
  run: (runId) => request(`/compliance/runs/${seg(runId)}`), // admin: one stored run in full, an earlier one too
};

export const outcomes = {
  institution: () => request('/institution/outcomes'),
  // `year`: the academic year of the catalog (the catalog is per year); without it the server answers for the current one.
  // `{ assigned: true }` filters to the signed-in author's assigned programs (used by the builder for both faculty and admins).
  programs: (year, { assigned = false } = {}) => {
    const q = [year ? `year=${seg(year)}` : '', assigned ? 'assigned=1' : ''].filter(Boolean).join('&');
    return request('/programs' + (q ? '?' + q : ''));
  },
  createProgram: (body) => request('/programs', { method: 'POST', body: JSON.stringify(body) }),
  renameProgram: (id, name, expectedName, code, expectedCode) => request(`/programs/${seg(id)}`, { method: 'PATCH', body: JSON.stringify({ name, expectedName, code, expectedCode }) }),
  previewProgramDeletion: (id) => request(`/programs/${seg(id)}/deletion-preview`),
  deleteProgram: (id, confirmation) => request(`/programs/${seg(id)}`, { method: 'DELETE', body: JSON.stringify(confirmation) }),
  program: (code) => request(`/programs/${seg(code)}/outcomes`),
  // Admin only. The server refuses to remove an EGA or PO that a CLO tag still points at (409, naming what uses it).
  saveInstitution: (body) => request('/institution/outcomes', { method: 'PUT', body: JSON.stringify(body) }),
  // `version` is what the screen loaded: a save from an out-of-date screen is refused (409) instead of overwriting.
  saveProgram: (code, pos, version) => request(`/programs/${seg(code)}/outcomes`, { method: 'PUT', body: JSON.stringify({ pos, version }) }),
  syncSubjects: (id) => request(`/programs/${seg(id)}/sync-subjects`, { method: 'POST' }),
  saveProgramEgas: (code, egas, version) => request(`/programs/${seg(code)}/egas`, { method: 'PUT', body: JSON.stringify({ egas, version }) }),
  // EGAs and POs together, in one transaction (the outcomes dialog's one Save). `versions` is { egas, pos } as the screen loaded them.
  saveProgramSetup: (code, egas, pos, versions) => request(`/programs/${seg(code)}/setup`, { method: 'PUT', body: JSON.stringify({ egas, pos, versions }) }),
};

// Course catalog: course code, title, program and the course learning outcomes (CLOs). Only admins write.
export const courses = {
  saveStandards: (id, section, value, version) => request(`/courses/${seg(id)}/standards`, { method: 'PUT', body: JSON.stringify({ section, value, version }) }),
  // forSyllabus: { except, assigned } asks the server to mark the subjects that already have a syllabus (`taken`) and/or filter to the caller's own assigned subjects (`assigned=1`).
  list: (program, forSyllabus, year) => request(`/courses?${[program ? `program=${seg(program)}` : '', forSyllabus ? `taken=1&except=${Number(forSyllabus.except) || 0}` : '', forSyllabus && forSyllabus.assigned ? 'assigned=1' : '', year ? `year=${seg(year)}` : ''].filter(Boolean).join('&')}`),
  get: (id) => request(`/courses/${seg(id)}`),
  create: (data) => request('/courses', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) => request(`/courses/${seg(id)}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id) => request(`/courses/${seg(id)}`, { method: 'DELETE' }),
  saveClos: (id, clos, version) => request(`/courses/${seg(id)}/clos`, { method: 'PUT', body: JSON.stringify({ clos, version }) }),
};

// The academic years an administrator offers when adding a subject. Everyone reads; only admins add.
export const academicYears = {
  list: () => request('/academic-years'),
  create: (startYear) => request('/academic-years', { method: 'POST', body: JSON.stringify({ startYear }) }),
  // Admin only: make an existing year the current one (new syllabi are stamped with it and every list starts on it). Answers with the list.
  // Admin only: fill the current (empty) year's catalog from an earlier year's. Answers { from, to, programs, subjects, years }.
  copyCatalog: (from) => request('/academic-years/copy-catalog', { method: 'POST', body: JSON.stringify(from ? { from } : {}) }),
  setCurrent: (label) => request('/academic-years/current', { method: 'PUT', body: JSON.stringify({ label }) }),
  // Admin only: delete a year nothing belongs to (refused for the current year and for one that syllabi, programs or subjects use). Answers with the list.
  remove: (label) => request('/academic-years/' + seg(label), { method: 'DELETE' }),
};

export const curriculum = {
  list: () => request('/curriculum'),
};

export const syllabusCheck = {
  status: () => request('/syllabus-check/status'),
  decisions: (runId) => request(`/syllabus-check/runs/${seg(runId)}/decisions`),
  // Check one AI recommendation against every relationship its text touches, and get the text to use (nothing is saved or applied).
  refine: (runId, suggestionId, editedText) => request(`/syllabus-check/runs/${seg(runId)}/suggestions/${seg(suggestionId)}/refine`, {
    method: 'POST',
    timeoutMs: AI_TIMEOUT_MS,
    ...(typeof editedText === 'string' && editedText.trim() ? { body: JSON.stringify({ editedText }) } : {}),
  }),
  decide: (runId, body) => request(`/syllabus-check/runs/${seg(runId)}/decisions`, { method: 'POST', body: JSON.stringify(body) }),
  // AI Syllabus Generator: the sections of a first draft for the saved syllabus (the request saves nothing; the page saves the sections into the syllabus).
  generate: (syllabusId, guidance, weekSchedule) => {
    const payload = {};
    if (guidance && guidance.trim()) payload.guidance = guidance.trim();
    if (Array.isArray(weekSchedule) && weekSchedule.length) payload.weekSchedule = weekSchedule;
    return request(`/syllabus-check/syllabi/${seg(syllabusId)}/generate`, { method: 'POST', body: JSON.stringify(payload) });
  },
  generateStatus: (syllabusId) => request(`/syllabus-check/syllabi/${seg(syllabusId)}/generate`),
  generateClear: (syllabusId) => request(`/syllabus-check/syllabi/${seg(syllabusId)}/generate`, { method: 'DELETE' }),
};

export const logs = {
  // no options: the signed-in account's own activity for the active (or requested) academic year. The administrator may pass { scope: 'all' } for everyone's, with { userId } for one person's.
  list: ({ scope, userId, year } = {}) => { const q = new URLSearchParams(); if (scope) q.set('scope', scope); if (userId) q.set('userId', String(userId)); if (year) q.set('year', year); const text = q.toString(); return request('/logs' + (text ? '?' + text : '')); },
};

export const messages = {
  listMine: () => request('/messages'), // every message I sent or received, in one request
  partners: () => request('/messages/partners'), // who each conversation is with: name, picture, role, program and subject
  list: (syllabusId) => request(`/messages/${seg(syllabusId)}`),
  // The server decides the receiver. Old callers may still pass (syllabusId, receiverId, text); it is ignored.
  send: (syllabusId, ...rest) => request(`/messages/${seg(syllabusId)}`, { method: 'POST', body: JSON.stringify({ text: rest[rest.length - 1] }) }),
  markRead: (syllabusId) => request(`/messages/read/${seg(syllabusId)}`, { method: 'PUT' }),
};

export const notifications = {
  list: () => request('/notifications'),
  summary: () => request('/notifications/summary'),
  streamUrl: () => `${API}/notifications/stream`,
  markRead: (id) => request(`/notifications/${seg(id)}/read`, { method: 'PUT' }),
  readAll: () => request('/notifications/read-all', { method: 'PUT' }),
};

export const adminSettings = {
  get: () => request('/settings'),
  // the switches that change the app for everyone (strict step order, AI checking, email), readable by any signed-in person
  policy: () => request('/settings/policy'),
  save: (settings) => request('/settings', { method: 'PUT', body: JSON.stringify(settings) }),
  // Editable institutional LCUP syllabus template (readable by all signed-in users; editable by VPAA & admin).
  template: () => request('/settings/template'),
  saveTemplate: (template) => request('/settings/template', { method: 'PUT', body: JSON.stringify(template) }),
  resetTemplate: () => request('/settings/template/reset', { method: 'POST' }),
  uploadTemplateLogo: (side, file) => {
    const body = new FormData();
    body.append('file', file);
    return requestForm(`/settings/template/logo/${seg(side)}`, { method: 'POST', body });
  },
  removeTemplateLogo: (side) => request(`/settings/template/logo/${seg(side)}`, { method: 'DELETE' }),
  uploadTemplateDocx: (file) => {
    const body = new FormData();
    body.append('file', file);
    return requestForm('/settings/template/docx', { method: 'POST', body });
  },
  removeTemplateDocx: () => request('/settings/template/docx', { method: 'DELETE' }),
  downloadTemplateStarterDocx: async () => {
    const res = await fetch(`${API}/settings/template/docx/starter`, { credentials: 'include', headers: authHeaders() });
    if (!res.ok) throw new Error('Could not generate starter Word template.');
    return res.blob();
  },
  downloadCustomTemplateDocx: async () => {
    const res = await fetch(`${API}/settings/template/docx`, { credentials: 'include', headers: authHeaders() });
    if (!res.ok) throw new Error('Could not download custom Word template.');
    return res.blob();
  },
  renderCustomTemplateDocx: async (content, fallback) => {
    const res = await fetch(`${API}/settings/template/docx/render`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ content, fallback }),
    });
    if (!res.ok) return null;
    return res.blob();
  },
};

export const users = {
  updatePreferences: (preferredLanguage) => request('/users/me/preferences', { method: 'PATCH', body: JSON.stringify({ preferredLanguage }) }),
  updateProfile: (data) => request('/users/me/profile', { method: 'PATCH', body: JSON.stringify(data) }),
  syncGoogleAvatar: (token) => request('/users/me/avatar/google', { method: 'POST', body: JSON.stringify({ token }) }),
  syncGoogleAvatarWithAccessToken: (accessToken) => request('/users/me/avatar/google', { method: 'POST', body: JSON.stringify({ accessToken }) }),
  list: () => request('/users'),
  create: (data) => request('/users', { method: 'POST', body: JSON.stringify(data) }),
  remove: (id) => request(`/users/${seg(id)}`, { method: 'DELETE' }),
  disable: (id) => request(`/users/${seg(id)}/disable`, { method: 'POST' }),
  enable: (id) => request(`/users/${seg(id)}/enable`, { method: 'POST' }),
  transferAdmin: (id) => request(`/users/${seg(id)}/transfer-admin`, { method: 'POST' }),
  // Email a user a new generated password (replaces the current one; they must choose their own at the next sign-in).
  resendCredentials: (id) => request(`/users/${seg(id)}/resend-credentials`, { method: 'POST' }),
  // Programs and courses an admin assigned to a faculty member. Faculty can create syllabi only for these.
  myAssignments: () => request('/users/me/assignments'),
  assignments: (id) => request(`/users/${seg(id)}/assignments`),
  subjectHolders: () => request('/users/subject-holders'),
  saveAssignments: (id, body) => request(`/users/${seg(id)}/assignments`, { method: 'PUT', body: JSON.stringify(body) }),
  // Multipart upload: requestForm lets the browser set the multipart boundary while keeping consistent error/403 handling.
  uploadAvatar: (file) => {
    const body = new FormData();
    body.append('avatar', file);
    return requestForm('/users/me/avatar', { method: 'POST', body, fallbackLabel: 'Upload failed' });
  },
  removeAvatar: () => request('/users/me/avatar', { method: 'DELETE' }),
  mySignature: () => request('/users/me/signature'),
  uploadSignature: (file) => {
    const body = new FormData();
    body.append('file', file);
    return requestForm('/users/me/signature', { method: 'POST', body, fallbackLabel: 'Signature upload failed' });
  },
  removeSignature: () => request('/users/me/signature', { method: 'DELETE' }),
};


// Time in the system, for the signed-in user only. `heartbeat` says "active now" (the server counts the time between beats);
// `summary` is the last 7 or 30 days. `enabled: false` means tracking is off or not set up yet.
export const usage = {
  heartbeat: (options = {}) => request('/usage/heartbeat', { method: 'POST', ...options }),
  summary: (days = 7) => request(`/usage/summary?days=${days === 30 ? 30 : 7}`),
};

// Subject submission deadlines. The administrator sets, changes and cancels them and reads each one's progress; a faculty member reads
// only their own (`mine`). `enabled: false` in an answer means the tables are not set up yet (see docs/deadlines.md).
export const deadlines = {
  list: () => request('/deadlines'),
  mine: () => request('/deadlines/mine'),
  create: (courseId, body) => request(`/deadlines/course/${seg(courseId)}`, { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => request(`/deadlines/${seg(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
  cancel: (id) => request(`/deadlines/${seg(id)}`, { method: 'DELETE' }),
  progress: (id) => request(`/deadlines/${seg(id)}/progress`),
  // Remind the faculty who have not submitted (or only `userIds`). -> { sent, emailed, skipped: [{ userId, reason }] }
  remind: (id, userIds = []) => request(`/deadlines/${seg(id)}/remind`, { method: 'POST', body: JSON.stringify({ userIds }) }),
};
