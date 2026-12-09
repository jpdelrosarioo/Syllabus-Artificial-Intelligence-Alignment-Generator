'use strict';
// Reference suggestions for the AI Syllabus Generator. The checker's rule is that a source is looked up, never invented, and a model cannot look one up. So the AI only NAMES candidates
// (a title and the first author's surname): books, checked in the Open Library catalogue, and journal articles, checked in Crossref. A candidate is kept only when the catalogue confirms
// it exists, and the reference text is built from the CATALOGUE's record (its authors, title, edition or journal, year, publisher or DOI), never from what the AI wrote. The text must pass the
// checker's own APA check (references.js parseReference). When the newest edition Open Library knows is more than 5 years old, Crossref (which holds the publishers' newer books) is asked once for a
// newer record of the same book (same title, same first author, a later year, a publisher), and the DOI it gives is written in the reference. Titles are put in APA sentence case by the AI in one more request, but only as a change of capital letters: a title whose letters differ from
// the catalogue's in any other way keeps the catalogue's spelling. Websites are not suggested: nothing can confirm a page's title, author and date the way a catalogue confirms a book or a DOI.
// Only the candidate's title and surname are sent to a catalogue: nothing about the user, the faculty or the syllabus. Anything that cannot be confirmed (no match, the network down, a record
// missing its authors, publisher, journal or DOI) is left out; this module never throws, so a lookup problem can never stop a generation. The author still confirms each source.
const { parseReference } = require('../references');
const { titleMatch } = require('./lookup');
const { clean } = require('./extract');
const { REFERENCE_RECENCY_YEARS } = require('./rules');

// The fields asked of Crossref. It refuses the WHOLE request (HTTP 400) when a field is not one it knows (edition-number is not), so only fields that exist are listed (a test pins this).
const CROSSREF_BOOK_FIELDS = 'title,author,issued,publisher,DOI,type';
const CROSSREF_ARTICLE_FIELDS = 'title,author,issued,container-title,volume,issue,page,DOI,type';
// A publisher as APA writes it: the catalogue's "McGraw-Hill Companies, The" is "McGraw-Hill Companies"; a Crossref publisher with a place glued on ("Oxford University PressOxford") is not used.
const cleanPublisher = text => clean(text).replace(/,\s*The$/i, '').replace(/[.]+$/, '');
const gluedPlace = text => /(Press|Publishing|Publishers|Books|Inc|Ltd|LLC|Verlag)[A-Z][a-z]/.test(String(text));
const OLD_AFTER = REFERENCE_RECENCY_YEARS; // a catalogue edition older than this triggers the Crossref look for a newer one
const SCHOOL_LIMIT_YEARS = 10; // the school's compliance standard (standard-v4.json referenceMaxAgeYears)
const MAX_BOOKS = 8, MAX_ARTICLES = 5, KEEP_BOOKS = 5, KEEP_ARTICLES = 3, CONCURRENCY = 8, MAX_EDITIONS = 8;
const REQUEST_MS = 12000, BUDGET_MS = 45000; // each request may take 12 s, and no new candidate starts after 45 s
// The only addresses a lookup may call: Open Library's search, one work's editions and one edition by ISBN, and Crossref's work search.
const ALLOWED = [/^https:\/\/openlibrary\.org\/search\.json\?/, /^https:\/\/openlibrary\.org\/works\/OL\d+W\/editions\.json\?/, /^https:\/\/openlibrary\.org\/isbn\/[0-9Xx]+\.json$/, /^https:\/\/api\.crossref\.org\/works\?/];
const patient = (impl, signal = null) => (url, init = {}) => {
  const timeout = AbortSignal.timeout(REQUEST_MS);
  return impl(url, { ...init, signal: signal ? AbortSignal.any([timeout, signal]) : timeout });
};
async function getJson(url, fetchImpl) {
  if (!ALLOWED.some(re => re.test(url))) throw new Error('this lookup address is not allowed');
  const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, redirect: 'error' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('catalogue HTTP ' + response.status);
  return response.json();
}

const candidateList = { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'firstAuthorSurname', 'year'], properties: { title: { type: 'string' }, firstAuthorSurname: { type: 'string' }, year: { type: 'integer' } } } };
const SCHEMA = { type: 'object', additionalProperties: false, required: ['books', 'articles'], properties: { books: candidateList, articles: candidateList } };
const CASE_SCHEMA = { type: 'object', additionalProperties: false, required: ['titles'], properties: { titles: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['n', 'sentenceCase'], properties: { n: { type: 'integer' }, sentenceCase: { type: 'string' } } } } } };

function candidateMessage({ system, subject, topics }) {
  return { system, schema: SCHEMA, maxTokens: 4096, user: JSON.stringify({
    task: 'Name candidate reference books and journal articles for the references of this course. A library catalogue will confirm each one, so you only name them.',
    subject, weeklyTopics: topics,
    format: {
      books: `Up to ${MAX_BOOKS} real textbooks or reference books that fit the subject and its topics: "title" (the exact title as published), "firstAuthorSurname", "year" (of the edition you have in mind, preferring the last ${REFERENCE_RECENCY_YEARS} years). Widely used college books only.`,
      articles: `Up to ${MAX_ARTICLES} real peer-reviewed journal articles about teaching or applying the subject, preferring the last ${REFERENCE_RECENCY_YEARS} years: "title" (exact), "firstAuthorSurname", "year". Name an article only if you are sure it exists; otherwise leave it out.`,
    },
    rules: ['Never invent a title or an author. If you are not sure a source exists, leave it out; fewer candidates is fine, and an empty list is fine.', 'No websites, standards or news.',
      ...(subject && subject.writeIn === 'Filipino' ? [FILIPINO_RULE] : [])],
  }) };
}
// A Filipino-language subject only: books in Filipino first (sent in the request's rules, so every other subject's request is unchanged).
const FILIPINO_RULE = 'This is a Filipino-language subject: name books written in Filipino first (by Filipino scholars, from Philippine publishers such as university presses), with the title exactly as published in Filipino; English books on the same subject may follow. Journal articles may be from Philippine journals in Filipino or English.';

// "Thomas H. Cormen" -> "Cormen, T. H."; null when it does not look like one person's name (the catalogue sometimes holds citations or organisations in the author field).
function apaName(full) {
  const text = clean(full).replace(/,$/, '');
  if (!text || text.length > 40 || /[0-9;:()]/.test(text) || /\b(and|et al|press|inc|ltd|university|editors?)\b/i.test(text)) return null;
  const parts = text.split(' ');
  if (parts.length < 2 || parts.length > 4 || parts.some(p => !/^[\p{L}.'’-]+$/u.test(p))) return null;
  const surname = parts[parts.length - 1];
  if (/^[\p{Lu}]\.?$/u.test(surname) || /^(jr|sr|ii|iii)\.?$/i.test(surname)) return null; // a name ending in an initial or a suffix: not worth guessing
  const initials = parts.slice(0, -1).map(p => p.replace(/[^\p{L}]/gu, '')[0]).filter(Boolean).map(c => c.toUpperCase() + '.').join(' ');
  return initials ? `${surname}, ${initials}` : null;
}
const authorBlock = names => (names.length === 1 ? names[0] : names.length === 2 ? `${names[0]}, & ${names[1]}` : `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}`);
const yearOf = text => { const m = /\b(1[5-9]\d\d|20\d\d)\b/.exec(String(text ?? '')); return m ? Number(m[1]) : null; };
const WORD_NUMBER = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
const EDITION_AT_END = /[,:]?\s*\(?\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th))\s+edition\)?\.?$/i;
// The edition number the catalogue states (its edition name, else "Fourth Edition" at the end of the title), and the title without that phrase: APA 7 writes it as (4th ed.).
function editionOf(title, editionName) {
  const read = text => { const m = /(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+)(?:st|nd|rd|th)?\s*(?:ed\b|edition)/i.exec(String(text ?? '')); if (!m) return 0; const w = m[1].toLowerCase(); return WORD_NUMBER[w] || Number(w) || 0; };
  const cut = EDITION_AT_END.exec(title);
  const n = read(editionName) || (cut ? read(cut[0]) : 0);
  return { title: cut ? title.slice(0, cut.index).trim() : title, n };
}
const ordinal = n => { if (!(n > 1)) return ''; const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); return ` (${n}${s} ed.)`; };
const letters = text => clean(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

// ---- books (Open Library) ----
// The languages an edition may be in. English for every subject (a translation is not the book the author means). A Filipino-language subject (Dalumat sa
// Filipino, Panitikan ...: subject.writeIn "Filipino", 2026-11-21) also takes Filipino and Tagalog editions, and an edition the catalogue gives no language
// for (Open Library often leaves it out for Philippine publishers); the title and the author must still match the catalogue's.
const LANGUAGES = Object.freeze({ english: Object.freeze({ codes: ['eng'], unlisted: false }), filipino: Object.freeze({ codes: ['eng', 'fil', 'tgl'], unlisted: true }) });
const languagesFor = subject => (subject && subject.writeIn === 'Filipino' ? LANGUAGES.filipino : LANGUAGES.english);
const inLanguage = (edition, languages) => {
  const keys = (edition.languages || []).map(l => String(l && l.key));
  if (!keys.length) return languages.unlisted;
  return keys.some(k => languages.codes.some(code => k.endsWith('/' + code)));
};
// The editions of the work: the newest one in an accepted language with a year and a publisher. The work's own list of editions first (one request); the ISBNs the search returned, one by one, if that fails.
async function editionsOf(doc, title, { fetchImpl, year, languages = LANGUAGES.english }) {
  const usable = (edition, published, publisher) => edition && inLanguage(edition, languages) && published && published <= year && publisher && titleMatch(title, edition.title);
  const found = [];
  try {
    const list = await getJson(`https://openlibrary.org${doc.key}/editions.json?limit=50`, fetchImpl);
    for (const edition of (list && list.entries) || []) { const published = yearOf(edition.publish_date), publisher = clean((edition.publishers || [])[0]); if (usable(edition, published, publisher)) found.push({ edition, published, publisher }); }
  } catch { /* fall back to the ISBNs below */ }
  if (found.length) return found;
  const isbns = [...new Set((doc.isbn || []).filter(i => /^97[89]\d{10}$/.test(i)))].slice(0, MAX_EDITIONS);
  const records = await Promise.all(isbns.map(async isbn => { try { return await getJson(`https://openlibrary.org/isbn/${isbn}.json`, fetchImpl); } catch { return null; } }));
  for (const edition of records) { const published = edition && yearOf(edition.publish_date), publisher = edition && clean((edition.publishers || [])[0]); if (usable(edition, published, publisher)) found.push({ edition, published, publisher }); }
  return found;
}

// One book candidate -> { kind: 'book', parts, year, source, url } or { rejected: reason }. `parts` are the pieces the text is built from (so a corrected title can be put back in).
async function verifyBook(candidate, { fetchImpl, year, languages = LANGUAGES.english }) {
  const title = clean(candidate && candidate.title), surname = clean(candidate && candidate.firstAuthorSurname);
  if (!title || !surname) return { rejected: 'no title or author' };
  const q = new URLSearchParams({ title: title.slice(0, 200), author: surname.slice(0, 60), limit: '5', fields: 'key,title,author_name,first_publish_year,isbn' });
  const found = await getJson('https://openlibrary.org/search.json?' + q.toString(), fetchImpl);
  const doc = ((found && found.docs) || []).find(d => titleMatch(title, d.title) && (d.author_name || []).some(a => clean(a).toLowerCase().includes(surname.toLowerCase())));
  if (!doc) return { rejected: 'not in the Open Library catalogue' };
  const names = (doc.author_name || []).map(apaName).filter(Boolean).slice(0, 6);
  if (!names.length || !(doc.author_name || []).some(a => clean(a).toLowerCase().includes(surname.toLowerCase()) && apaName(a))) return { rejected: 'the catalogue gives no clear author names' };
  const editions = await editionsOf(doc, title, { fetchImpl, year, languages });
  if (!editions.length) return { rejected: 'no edition with a year and a publisher' };
  const best = editions.sort((a, b) => b.published - a.published)[0]; // the newest edition
  const { title: bare, n } = editionOf(clean(best.edition.title).replace(/[.]+$/, '') + (best.edition.subtitle ? ': ' + clean(best.edition.subtitle).replace(/[.]+$/, '') : ''), best.edition.edition_name);
  const base = { kind: 'book', parts: { names, year: best.published, title: bare, edition: n, publisher: cleanPublisher(best.publisher) }, year: best.published, source: 'openlibrary', url: 'https://openlibrary.org' + doc.key };
  if (best.published >= year - OLD_AFTER) return base;
  try { return (await newerBook(base, { title, surname, fetchImpl, year })) || base; } catch { return base; } // a failed look never loses the book that was found
}

// Crossref's records of the same book, for one that is newer than the catalogue's newest edition: same title, same first author (surname), a later year that is not in the future, a publisher and
// authors with given names. Crossref gives no edition number, so none is written for a book taken from it (unless its title says "Fourth Edition"); its DOI link is.
async function newerBook(current, { title, surname, fetchImpl, year }) {
  const q = new URLSearchParams({ 'query.bibliographic': (title + ' ' + surname).slice(0, 300), filter: 'type:book', rows: '10', select: CROSSREF_BOOK_FIELDS });
  const result = await getJson('https://api.crossref.org/works?' + q.toString(), fetchImpl);
  const items = (((result && result.message) || {}).items || []).map(item => {
    const published = Number(((item.issued || {})['date-parts'] || [[]])[0][0]), people = item.author || [];
    const names = people.length && people.length <= 6 && people.every(a => clean(a.family) && clean(a.given)) ? people.map(a => apaName(clean(a.given) + ' ' + clean(a.family))) : null;
    return { item, published, names };
  }).filter(({ item, published, names }) => published > current.year && published <= year && clean(item.publisher) && !gluedPlace(item.publisher) && clean(item.DOI) && names && names.every(Boolean)
    && titleMatch(title, (item.title || [])[0]) && clean(item.author[0].family).toLowerCase() === surname.toLowerCase());
  if (!items.length) return null;
  const best = items.sort((a, b) => b.published - a.published)[0];
  const { title: bare, n } = editionOf(clean((best.item.title || [])[0]).replace(/[.]+$/, ''), '');
  return { kind: 'book', parts: { names: best.names, year: best.published, title: bare, edition: n, publisher: cleanPublisher(best.item.publisher), doi: clean(best.item.DOI) }, year: best.published, source: 'crossref', url: 'https://doi.org/' + clean(best.item.DOI) };
}

// ---- journal articles (Crossref) ----
async function verifyArticle(candidate, { fetchImpl, year }) {
  const title = clean(candidate && candidate.title), surname = clean(candidate && candidate.firstAuthorSurname);
  if (!title || !surname) return { rejected: 'no title or author' };
  const q = new URLSearchParams({ 'query.bibliographic': (title + ' ' + surname).slice(0, 300), filter: 'type:journal-article', rows: '5', select: CROSSREF_ARTICLE_FIELDS });
  const result = await getJson('https://api.crossref.org/works?' + q.toString(), fetchImpl);
  const item = (((result && result.message) || {}).items || []).find(i => titleMatch(title, (i.title || [])[0]) && (i.author || []).some(a => clean(a.family).toLowerCase() === surname.toLowerCase()));
  if (!item) return { rejected: 'not in Crossref' };
  const published = Number(((item.issued || {})['date-parts'] || [[]])[0][0]);
  const journal = clean((item['container-title'] || [])[0]), doi = clean(item.DOI), name = clean((item.title || [])[0]);
  if (!(published && published <= year) || !journal || !doi || !name) return { rejected: 'the record has no year, journal or DOI' };
  const people = item.author || [];
  if (!people.length || people.length > 20 || people.some(a => !clean(a.family) || !clean(a.given))) return { rejected: 'the record has no clear author names' };
  const names = people.map(a => apaName(clean(a.given) + ' ' + clean(a.family)));
  if (names.some(n => !n)) return { rejected: 'the record has no clear author names' };
  const pages = clean(item.page).replace(/-/g, '–');
  return { kind: 'article', parts: { names, year: published, title: name.replace(/[.]+$/, ''), journal, volume: clean(item.volume), issue: clean(item.issue), pages, doi }, year: published, source: 'crossref', url: 'https://doi.org/' + doi };
}

// The reference text from its parts (APA 7).
function textOf({ kind, parts }) {
  const authors = authorBlock(parts.names);
  if (kind === 'book') return `${authors} (${parts.year}). ${parts.title}${ordinal(parts.edition)}. ${parts.publisher}.` + (parts.doi ? ` https://doi.org/${parts.doi}` : '');
  const tail = (parts.volume ? `, ${parts.volume}` : '') + (parts.issue ? `(${parts.issue})` : '') + (parts.pages ? `, ${parts.pages}` : '');
  return `${authors} (${parts.year}). ${parts.title}. ${parts.journal}${tail}. https://doi.org/${parts.doi}`;
}

// APA sentence case, by the AI, as a change of capital letters ONLY: a title that differs in any letter from the catalogue's keeps the catalogue's spelling. One request for all titles; never throws.
async function sentenceCase(entries, { ask, system, signal } = {}) {
  if (!entries.length || typeof ask !== 'function' || signal?.aborted) return;
  try {
    const message = { system, schema: CASE_SCHEMA, maxTokens: 2048, effort: 'low', user: JSON.stringify({
      task: 'Rewrite each title in APA 7 sentence case.',
      titles: entries.map((e, i) => ({ n: i, title: e.parts.title })),
      rules: ['Capitalize only the first word, the first word after a colon, and proper nouns, names of languages and tools, and acronyms (Java, Python, SQL, Fourier, Philippine).', 'Change only capitalization: every letter, word and punctuation mark stays exactly as given. Do not add, remove, translate or correct anything.'],
    }) };
    const body = JSON.parse(await ask(message));
    for (const row of (Array.isArray(body.titles) ? body.titles : [])) {
      const entry = entries[row && row.n];
      const text = clean(row && row.sentenceCase);
      if (entry && text && letters(text) === letters(entry.parts.title)) entry.parts.title = text; // only a change of capitals is accepted
    }
  } catch { /* the catalogue's own capitals stay */ }
}

// opts: ask (the generator's provider call), system, subject, topics (the weekly topics), fetchImpl, year, newId.
// -> { items: [{ id, t }] (books), articles: [{ id, t }], checked, kept, rejected: [{ title, reason }] }. Never throws.
async function suggestReferences({ ask, system, subject, topics = [], fetchImpl, year = new Date().getFullYear(), newId = (p) => p + Math.random().toString(36).slice(2, 10), signal = null } = {}) {
  const none = (note) => ({ items: [], articles: [], tooOld: 0, checked: 0, kept: 0, rejected: [], note });
  if (signal?.aborted) return none('cancelled');
  const httpFetch = fetchImpl || patient(fetch, signal);
  let books = [], articles = [];
  try {
    const body = JSON.parse(await ask(candidateMessage({ system, subject, topics })));
    const ok = b => b && clean(b.title) && clean(b.firstAuthorSurname);
    books = (Array.isArray(body.books) ? body.books : []).filter(ok).map(c => ({ ...c, kind: 'book' }));
    articles = (Array.isArray(body.articles) ? body.articles : []).filter(ok).map(c => ({ ...c, kind: 'article' }));
  } catch (error) { return none('the AI could not name candidates: ' + clean(error && error.message).slice(0, 120)); }
  if (signal?.aborted) return none('cancelled');
  const seen = new Set(), unique = [];
  for (const c of [...books, ...articles]) { const key = c.kind + ':' + clean(c.title).toLowerCase(); if (!seen.has(key)) { seen.add(key); unique.push(c); } }
  const list = [...unique.filter(c => c.kind === 'book').slice(0, MAX_BOOKS), ...unique.filter(c => c.kind === 'article').slice(0, MAX_ARTICLES)];
  const results = [], started = Date.now(), languages = languagesFor(subject);
  for (let i = 0; i < list.length; i += CONCURRENCY) {
    if (signal?.aborted) return none('cancelled');
    if (i > 0 && Date.now() - started > BUDGET_MS) { results.push(...list.slice(i).map(c => ({ c, rejected: 'not looked up: the time for this step ran out' }))); break; }
    results.push(...await Promise.all(list.slice(i, i + CONCURRENCY).map(async c => {
      try { return { c, ...(await (c.kind === 'article' ? verifyArticle : verifyBook)(c, { fetchImpl: httpFetch, year, languages })) }; } catch (error) { return { c, rejected: 'lookup failed: ' + clean(error && error.message).slice(0, 100) }; }
    })));
  }
  if (signal?.aborted) return none('cancelled');
  const confirmed = results.filter(r => r.parts);
  const pick = (kind, limit) => confirmed.filter(r => r.kind === kind).sort((a, b) => b.year - a.year).slice(0, limit);
  const chosen = [...pick('book', KEEP_BOOKS), ...pick('article', KEEP_ARTICLES)];
  await sentenceCase(chosen, { ask, system, signal });
  // the checker's own APA rule has the last word on every text
  const build = (kind) => { const seenText = new Set(); return chosen.filter(r => r.kind === kind).map(r => textOf(r)).filter(t => !seenText.has(t) && seenText.add(t)).filter(t => parseReference(t, { year }).format.status !== 'FAIL').map(t => ({ id: newId(kind === 'book' ? 'b' : 'o'), t })); };
  const items = build('book'), articlesOut = build('article');
  const textYear = t => { const m = /\((\d{4})\)/.exec(t); return m ? Number(m[1]) : null; };
  const tooOld = [...items, ...articlesOut].filter(r => { const y = textYear(r.t); return y !== null && y < year - SCHOOL_LIMIT_YEARS; }).length;
  return { items, articles: articlesOut, tooOld, checked: list.length, kept: items.length + articlesOut.length, rejected: results.filter(r => !r.parts).map(r => ({ title: clean(r.c.title).slice(0, 120), reason: r.rejected })) };
}

// Direct catalogue search for faculty/AI Checker replacement picker: queries Open Library (books) and Crossref (journal articles)
// by course title or topic. Every returned citation is built strictly from real catalogue records, filtered for title/subject
// relevance (so loose single-word matches like "Development" -> Civil Engineering are excluded), and checked against APA 7 rules.
// Never throws and never invents a source.
const SEARCH_STOP = new Set(['and', 'the', 'for', 'with', 'into', 'from', 'that', 'this', 'using', 'based', 'introduction', 'fundamentals', 'principles', 'concepts', 'basic', 'advanced', 'modern', 'applied', 'general', 'special', 'topics', 'course', 'study', 'systems', 'system', 'technology', 'technologies', 'application', 'applications', 'development', 'management', 'engineering', 'science', 'analysis', 'design', 'theory', 'practice', 'methods']);
const RAW_STOP = new Set(['and', 'the', 'for', 'with', 'into', 'from', 'that', 'this', 'of', 'in', 'to', 'on', 'a', 'an']);
function queryTokens(text) {
  return [...new Set(clean(text).toLowerCase().replace(/[^a-z0-9\s]+/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !RAW_STOP.has(w)))];
}
function relevanceScore(titleText, subjects, tokens) {
  if (!tokens.length) return 0;
  const hayTitle = clean(titleText).toLowerCase();
  const haySubj = Array.isArray(subjects) ? subjects.join(' ').toLowerCase() : '';
  let titleHits = 0, specificHits = 0, subjHits = 0;
  for (const tok of tokens) {
    const re = new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
    const inTitle = re.test(hayTitle);
    const inSubj = !inTitle && haySubj && re.test(haySubj);
    if (inTitle) { titleHits++; if (!SEARCH_STOP.has(tok)) specificHits++; }
    else if (inSubj) subjHits++;
  }
  const minTitle = tokens.length >= 2 ? 2 : 1;
  if (titleHits < minTitle && !(titleHits >= 1 && specificHits >= 1)) return 0;
  if (/^\s*(proceedings of|international conference on)\b/i.test(hayTitle)) return 0;
  return titleHits * 3 + specificHits * 2 + subjHits;
}

async function searchCatalogReferences({ query, kind = 'all', year = new Date().getFullYear(), maxAgeYears = SCHOOL_LIMIT_YEARS, limit = 5, fetchImpl = patient(fetch) } = {}) {
  const qText = clean(String(query || '')).slice(0, 200);
  if (!qText || qText.length < 2) return { books: [], articles: [] };
  const tokens = queryTokens(qText);
  const minYear = Math.max(1990, Number(year) - Number(maxAgeYears || SCHOOL_LIMIT_YEARS));
  const cap = Math.max(1, Math.min(8, Number(limit) || 5));
  const wantBooks = kind === 'all' || kind === 'books';
  const wantArticles = kind === 'all' || kind === 'articles';

  const findBooks = async () => {
    if (!wantBooks) return [];
    const scored = [], seen = new Set();
    try {
      const q = new URLSearchParams({ title: qText, limit: '25', fields: 'key,title,author_name,first_publish_year,publish_year,publisher,language,subject' });
      const data = await getJson('https://openlibrary.org/search.json?' + q.toString(), fetchImpl);
      let docs = (data && data.docs) || [];
      if (docs.length < 5) {
        const q2 = new URLSearchParams({ q: qText, limit: '25', fields: 'key,title,author_name,first_publish_year,publish_year,publisher,language,subject' });
        const data2 = await getJson('https://openlibrary.org/search.json?' + q2.toString(), fetchImpl);
        const seenKeys = new Set(docs.map(d => d.key));
        for (const d of (data2 && data2.docs) || []) if (!seenKeys.has(d.key)) docs.push(d);
      }
      for (const doc of docs) {
        const langs = Array.isArray(doc.language) ? doc.language : [];
        if (langs.length && !langs.includes('eng') && !langs.includes('fil') && !langs.includes('tgl')) continue;
        const years = (Array.isArray(doc.publish_year) ? doc.publish_year : [doc.first_publish_year]).map(Number).filter(y => y >= minYear && y <= year);
        if (!years.length) continue;
        const pubYear = Math.max(...years);
        const names = (doc.author_name || []).map(apaName).filter(Boolean).slice(0, 6);
        if (!names.length) continue;
        const publisher = cleanPublisher((doc.publisher || []).find(p => clean(p) && !gluedPlace(p)) || '');
        if (!publisher) continue;
        const { title: bare, n } = editionOf(clean(doc.title || '').replace(/[.]+$/, ''), '');
        if (!bare) continue;
        const rel = relevanceScore(bare, doc.subject, tokens);
        if (rel <= 0) continue;
        const citation = textOf({ kind: 'book', parts: { names, year: pubYear, title: bare, edition: n, publisher } });
        if (seen.has(citation.toLowerCase()) || parseReference(citation, { year }).format.status === 'FAIL') continue;
        seen.add(citation.toLowerCase());
        scored.push({ citation, year: pubYear, rel, source: 'openlibrary', url: doc.key ? 'https://openlibrary.org' + doc.key : '' });
      }
    } catch { /* best effort */ }
    return scored.sort((a, b) => b.rel - a.rel || b.year - a.year).slice(0, cap).map(({ rel, ...rest }) => rest);
  };

  const findArticles = async () => {
    if (!wantArticles) return [];
    const scored = [], seen = new Set();
    try {
      const q = new URLSearchParams({
        'query.title': qText,
        filter: `type:journal-article,from-pub-date:${minYear}-01-01`,
        rows: '20',
        select: CROSSREF_ARTICLE_FIELDS,
      });
      const data = await getJson('https://api.crossref.org/works?' + q.toString(), fetchImpl);
      for (const item of ((data && data.message) || {}).items || []) {
        const published = Number(((item.issued || {})['date-parts'] || [[]])[0][0]);
        const journal = clean((item['container-title'] || [])[0]), doi = clean(item.DOI), name = clean((item.title || [])[0]);
        if (!(published >= minYear && published <= year) || !journal || !doi || !name) continue;
        const rel = relevanceScore(name, [journal], tokens);
        if (rel <= 0) continue;
        const people = item.author || [];
        if (!people.length || people.length > 20 || people.some(a => !clean(a.family) || !clean(a.given))) continue;
        const names = people.map(a => apaName(clean(a.given) + ' ' + clean(a.family)));
        if (names.some(n => !n)) continue;
        const pages = clean(item.page).replace(/-/g, '–');
        const citation = textOf({ kind: 'article', parts: { names, year: published, title: name.replace(/[.]+$/, ''), journal, volume: clean(item.volume), issue: clean(item.issue), pages, doi } });
        if (seen.has(citation.toLowerCase()) || parseReference(citation, { year }).format.status === 'FAIL') continue;
        seen.add(citation.toLowerCase());
        scored.push({ citation, year: published, rel, source: 'crossref', url: 'https://doi.org/' + doi });
      }
    } catch { /* best effort */ }
    return scored.sort((a, b) => b.rel - a.rel || b.year - a.year).slice(0, cap).map(({ rel, ...rest }) => rest);
  };

  const [books, articles] = await Promise.all([findBooks(), findArticles()]);
  return { books, articles };
}

module.exports = { CROSSREF_BOOK_FIELDS, CROSSREF_ARTICLE_FIELDS, cleanPublisher, suggestReferences, searchCatalogReferences, newerBook, verifyBook, SCHOOL_LIMIT_YEARS, verifyArticle, textOf, sentenceCase, editionOf, ordinal, apaName, authorBlock, candidateMessage, SCHEMA, CASE_SCHEMA, LANGUAGES, languagesFor, FILIPINO_RULE, MAX_BOOKS, MAX_ARTICLES, KEEP_BOOKS, KEEP_ARTICLES };
