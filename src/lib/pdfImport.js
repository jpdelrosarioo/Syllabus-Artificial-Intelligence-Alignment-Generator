// Conservative PDF-to-builder mapping. No provider, scoring, or persistence here.
// Text that cannot be mapped safely remains in the review preview with a warning.
import { importIdentity, outcomeReferences, iloChunks, prerequisiteReview, titleMatches } from './pdfImportReview.js';
export const PDF_FIELDS = ['code', 'title', 'description', 'prereq', 'credits', 'clos', 'plan', 'reqs', 'refs', 'grading'];
export const PDF_OUTCOME_FIELDS = ['vision', 'mission', 'egas', 'pos'];
// Words inside a title may be separated by any run of spaces or a tab (text layers and OCR both produce these).
const headings = [
  ['I', 'COURSE CODE'], ['II', 'COURSE TITLE'], ['III', 'COURSE DESCRIPTION'],
  ['IV', 'PRE\\s*[-–—]?\\s*REQUISITES?(?:\\s*\\(\\s*S\\s*\\))?'], ['V', 'CREDIT UNITS?'], ['VI', 'COURSE LEARNING OUTCOMES'],
  ['VII', 'LEARNING PLAN'], ['VIII', 'COURSE REQUIREMENTS'], ['IX', '(?:SUGGESTED )?REFERENCES'], ['X', 'GRADING SYSTEM'],
].map(([roman, title]) => [roman, title.replaceAll(' ', '[^\\S\\n]+')]);
// The sign-off block (Prepared / Checked / Approved by ...) and the form's change checklist follow the last section; they are not syllabus content.
const SIGN_OFF = /^[^\S\n]*(?:Prepared|Checked(?:\s+and\s+Reviewed)?|Reviewed|Approved|Noted)\s+by\s*:|^[^\S\n]*(?:Revision\s+Date|Modifications)\s*:|^[^\S\n]*PRE\s*[-–—]\s*VPAA\b/im;
// A line holding only a page number ("3", "Page 3 of 12") inside a section.
const PAGE_NUMBER = /^[^\S\n]*(?:page[^\S\n]+)?\d{1,3}(?:[^\S\n]+of[^\S\n]+\d{1,3})?[^\S\n]*(?:\n|$)/gim;
const FORM_CODE_LINE = /^[^\S\n]*PRE\s*[-–—]\s*VPAA[^\n]*(?:\n|$)/gim;
const PLAN_HEADER_LINE = /^[^\S\n]*(?:SCHEDULE|WEEK)\s*(?:\||\t)[^\n]*(?:OUTCOMES?|CONTENTS?|ACTIVITIES|ASSESSMENT|VALUES?)[^\n]*$/i;
const OUTCOMES_HEADER_LINE = /^[^\S\n]*(?:Vision(?:\s+|\t)Mission|EXPECTED\s+GRADUATE\s+ATTRIBUTES|PROGRAM\s+OUTCOMES|COURSE\s+LEARNING\s+OUTCOMES)(?:\s|\t|:)*$/i;
const BULLET_GLYPHS = '[•●▪◦·➢\\u2022\\uF0B7]';
const FIX_HYPHEN_WRAP = /([A-Za-z])-\s*\n\s*([a-z])/g;
const fixPdfText = text => String(text ?? '')
  .replace(/\r\n?/g, '\n')
  .replace(/(\p{L})\uFFFD(\p{L})/gu, '$1-$2')
  .replace(FIX_HYPHEN_WRAP, '$1-$2');
export function splitPdfSections(text) {
  const fields = Object.fromEntries(PDF_FIELDS.map(k => [k, '']));
  const found = [];
  // OCR commonly reads roman I as lowercase l, 1 or | (or misreads II/III as H/M/U or drops the numeral).
  // Tolerate that only immediately before a known full section title, never in authored prose.
  const romanPattern = ([roman, title]) => `${roman.replaceAll('I', '[Il1|]')}(?:\\s*[.),]\\s*|\\s+)${title}`;
  // Fallback when OCR garbles or drops the Roman numeral, or Word restarts list numbering (e.g. "I. COURSE REQUIREMENTS:").
  // A bare title without a numeral must be ALL CAPS (never Title-Case prose like "Grading System" inside Week 1 Orientation).
  const numeralFallback = ([, title]) => `[Il1|VXHMNU2-9]{1,4}\\s*[.),]\\s+${title}(?=\\s*[:：\\t]|\\s*$|[^\\S\\n]{2,})`;
  const bareFallback = ([, title]) => `${title}(?=\\s*[:：\\t]|\\s*$)`;
  const romanAll = headings.map(romanPattern).join('|');
  const numAll = headings.map(numeralFallback).join('|');
  const bareAll = headings.map(bareFallback).join('|');
  // Match Roman-numeral headings at line start (or after a tab / 2+ spaces on a merged line), or fallback headings at line start.
  const rawMatches = [...String(text).matchAll(new RegExp(`(?:^\\s*(?:[Il1|]\\s*[.)]\\s+)?(${romanAll}|${numAll}|${bareAll})|(?<=\\t|[^\\S\\n]{2})(${romanAll}))\\s*[:：]?[^\\S\\n]*`, 'gim'))];
  const matches = [];
  for (const m of rawMatches) {
    const matchedHeading = (m[1] || m[2] || '').trim();
    const index = headings.findIndex(heading => new RegExp(`^(?:${romanPattern(heading)}|${numeralFallback(heading)}|${bareFallback(heading)})$`, 'i').test(matchedHeading));
    if (index < 0) continue;
    const hasNumeral = new RegExp(`^(?:${romanPattern(headings[index])}|${numeralFallback(headings[index])})$`, 'i').test(matchedHeading);
    // Reject mixed-case bare phrases (e.g. "Grading System" or "Course Requirements" wrapped inside Week 1 Orientation).
    if (!hasNumeral && matchedHeading !== matchedHeading.toUpperCase()) continue;
    matches.push({ match: m, key: PDF_FIELDS[index], hasNumeral });
  }
  const byKey = new Map();
  for (let i = 0; i < matches.length; i++) {
    const { match, key, hasNumeral } = matches[i];
    // Keep the first match per section, except allow a real numeral-prefixed heading to override an earlier bare fallback.
    if (byKey.has(key) && (byKey.get(key).hasNumeral || !hasNumeral)) continue;
    let body = text.slice(match.index + match[0].length, matches[i + 1]?.match.index ?? text.length);
    if (!matches[i + 1] || ['reqs', 'refs', 'grading'].includes(key)) { const end = body.search(SIGN_OFF); if (end >= 0) body = body.slice(0, end); }
    if (['reqs', 'refs', 'grading'].includes(key)) body = body.replace(FORM_CODE_LINE, '').replace(PAGE_NUMBER, '').replace(/\n{3,}/g, '\n\n');
    body = body.replace(/^[:：]+\s*/, '');
    fields[key] = body.trim();
    byKey.set(key, { hasNumeral });
    if (!found.includes(key)) found.push(key);
  }
  return { fields, found };
}
const lines = text => String(text || '').split('\n').map(s => s.trim()).filter(Boolean);
const clean = text => fixPdfText(text).replace(new RegExp(`^(?:${BULLET_GLYPHS}|[-–—*])\\s*`), '').trim();
const cleanListItem = text => fixPdfText(text)
  .replace(/[\t ]+/g, ' ')
  .replace(new RegExp(`^(?:\\d+\\s*[.):]\\s*|(?=[a-z]\\s*[.)]\\s+)[a-z]\\s*[.)]\\s+|(?:${BULLET_GLYPHS}|[-–—*])\\s+)+`, 'i'), '')
  .replace(new RegExp(`^${BULLET_GLYPHS}+\\s*`), '')
  .trim();
const numbered = text => lines(text).filter(s => !/^(?:CLO|ILO|WEEK|SCHEDULE|COMPONENT|PERCENTAGE)\s*(?:\||\t|$)/i.test(s));
const labelled = (text, label) => [...String(text || '').matchAll(new RegExp(`\\b${label}\\s*(\\d+)\\s*[.:]\\s*([\\s\\S]*?)(?=\\b${label}\\s*\\d+\\s*[.:]|$)`, 'gi'))].map(match => ({ no: Number(match[1]), text: match[2].replace(/\s+/g, ' ').trim() }));
// Supports both sequential ("PO1. ...", "PO 2: ...") and EGA-hierarchical ("PO 1: 1. ...", "PO 1.3. ...", "PO 2.2 ...") PO lists.
function parsePoEntries(text) {
  const raw = String(text || '');
  const hierarchical = [...raw.matchAll(/\bPO\s*\d+\s*[.:]\s*\d+\s*[.:]?\s*([\s\S]*?)(?=\bPO\s*\d+\s*[.:]\s*\d+|$)/gi)];
  if (hierarchical.length >= 2) {
    return hierarchical.map((match, idx) => ({ no: idx + 1, text: match[1].replace(/\s+/g, ' ').trim() }));
  }
  return labelled(raw, 'PO');
}
// A line that opens a new citation: "Proakis, J.", a surname of several words with a year later on the line
// ("Dela Cruz, J. (2021)", "Gomes de Sousa, D., ... (2025)"), a surname followed by initials without a comma
// ("Park J. et. Al., (2023)", with a year later on the line), or an organisation author ("World Health Organization. (2019)").
const SURNAME = "[A-Z][\\p{L}'’-]+";
const YEAR = '\\(\\s*(?:\\d{4}[a-z]?|n\\.\\s?d\\.)\\s*\\)';
const CITATION_START = [
  new RegExp(`^${SURNAME},\\s*[A-Z]`, 'u'),
  new RegExp(`^${SURNAME}(?:\\s+(?:[a-z]{1,3}\\s+)*${SURNAME}){1,2},\\s*[A-Z](?=.*${YEAR})`, 'u'),
  new RegExp(`^${SURNAME}\\s+[A-Z]\\.(?:\\s*[A-Z]\\.)*(?=.*${YEAR})`, 'u'),
  new RegExp(`^[A-Z][\\p{L}&'’ -]{2,80}?\\.?\\s*${YEAR}`, 'u'),
];
const REF_GROUP_HEADING = /^(?:[A-Z]\s*[.)]\s*)?(BOOKS?|TEXTBOOKS?|INTERNET\s+PROGRAMMING|INTERNET\s+REFERENCES|ONLINE\s+REFERENCES|WEB\s+REFERENCES|ONLINE|JOURNALS?|ARTICLES?|PERIODICALS?|ELECTRONICS?|ELECTRONIC\s+REFERENCES|E-RESOURCES?|SOFTWARE)\s*:?\s*$/i;
const REF_SECTION_NOISE = /^(?:[IVXIl1|]{1,4}\s*[.)]\s*)?(?:SUGGESTED\s+)?REFERENCES\s*:?\s*$/i;
const REF_GROUP_LABEL = { books: 'Books', program: 'Internet Programming', online: 'Internet References', electronics: 'Electronics' };
function refGroupKey(name) {
  const upper = String(name || '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (/^BOOKS?$|^TEXTBOOKS?$/.test(upper)) return 'books';
  if (upper === 'INTERNET PROGRAMMING') return 'program';
  if (/^ELECTRONICS?$|^ELECTRONIC\s+REFERENCES$|^E-RESOURCES?$|^SOFTWARE$/.test(upper)) return 'electronics';
  return 'online';
}
function joinCitationLine(buffer, line) {
  if (!buffer) return line;
  // Keep URLs/DOIs wrapped across lines intact without introducing a space after a hyphen or slash.
  if (/(?:https?:\/\/|doi\.org\/)\S*-$/i.test(buffer)) return buffer + line;
  if (/[A-Za-z]-$/.test(buffer) && /^[a-z]/.test(line)) return buffer + line;
  return buffer + ' ' + line;
}
function referenceGroups(text, item) {
  const groups = Object.fromEntries(['books', 'program', 'online', 'electronics'].map(key => [key, { na: false, items: [] }]));
  let group = null, buffer = '';
  const flush = () => {
    const cleaned = cleanListItem(buffer);
    if (cleaned) groups[group || (/https?:\/\//i.test(cleaned) ? 'online' : 'books')].items.push(item(cleaned));
    buffer = '';
  };
  for (const rawLine of lines(fixPdfText(text))) {
    const line = rawLine.replace(/[\t ]+/g, ' ').trim();
    if (!line || REF_SECTION_NOISE.test(line)) continue;
    const heading = line.match(REF_GROUP_HEADING);
    if (heading) { flush(); group = refGroupKey(heading[1]); continue; }
    if (/^(?:N\/?A|NOT APPLICABLE)\.?$/i.test(line) && group) { flush(); groups[group].na = true; continue; }
    const unprefixed = cleanListItem(line);
    const startsCitation = CITATION_START.some(rule => rule.test(unprefixed)) || /^\d+\s*[.)]\s/.test(line) || new RegExp(`^${BULLET_GLYPHS}\\s`).test(line) || /Accessed.*\b\d{4}\.?$/i.test(buffer);
    if (buffer && (startsCitation || group === 'electronics')) flush();
    buffer = joinCitationLine(buffer, line);
  }
  flush(); return groups;
}

const META_KEY_PATTERNS = {
  code: /^(?:[IVXIl1|]{1,4}\s*[.)]\s*)?(?:COURSE\s+CODE\s*)?[:：]+\s*|^(?:[IVXIl1|]{1,4}\s*[.)]\s+)?COURSE\s+CODE\s*[:：]?\s*/i,
  title: /^(?:[IVXIl1|]{1,4}\s*[.)]\s*)?(?:COURSE\s+TITLE\s*)?[:：]+\s*|^(?:[IVXIl1|]{1,4}\s*[.)]\s+)?COURSE\s+TITLE\s*[:：]?\s*/i,
  description: /^(?:[IVXIl1|]{1,4}\s*[.)]\s*)?(?:COURSE\s+DESCRIPTION\s*)?[:：]+\s*|^(?:[IVXIl1|]{1,4}\s*[.)]\s+)?COURSE\s+DESCRIPTION\s*[:：]?\s*/i,
  prereq: /^(?:[IVXIl1|]{1,4}\s*[.)]\s*)?(?:PRE\s*[-–—]?\s*REQUISITES?(?:\s*\(\s*S\s*\))?\s*)?[:：]+\s*|^(?:[IVXIl1|]{1,4}\s*[.)]\s+)?PRE\s*[-–—]?\s*REQUISITES?(?:\s*\(\s*S\s*\))?\s*[:：]?\s*/i,
  credits: /^(?:[IVXIl1|]{1,4}\s*[.)]\s*)?(?:CREDIT\s+UNITS?\s*)?[:：]+\s*|^(?:[IVXIl1|]{1,4}\s*[.)]\s+)?CREDIT\s+UNITS?\s*[:：]?\s*/i,
};
const stripMetaKey = (key, value) => {
  let out = fixPdfText(value).replace(/^[:：\s]+/, '');
  const re = META_KEY_PATTERNS[key];
  if (re) out = out.replace(re, '');
  return out.replace(/^[:：\s]+/, '').trim();
};

const TASK_LABEL = /^(Foundational|Application|Diverse|Visual|Logical|Applied|Reflective)\s*:\s*(.+)$/i;
const VALUE_LABEL = /^(Interiority|Community[- ]orientedness|Courage|Humility|Compassion|Missionary\s+Spirit|Honesty|Integrity|Respect|Obedience|Patience|Open[- ]mindedness|Work\s+Ethics|Teamwork(?:\s+Skills)?|Critical\s+Thinking|Self[- ]Awareness|Understanding|Accuracy|Appreciation|Cooperation|Leadership(?:\s+Skills)?|Resourcefulness|Problem[- ]Solving)\s*:\s*(.+)$/i;
const INLINE_BULLET_SPLIT = new RegExp(`\\s+(?=${BULLET_GLYPHS}\\s+)`, 'g');
const LEADING_BULLET = new RegExp(`^(?:${BULLET_GLYPHS}+|[*])\\s*`);
const EMPTY_BULLET_LINE = new RegExp(`^(?:${BULLET_GLYPHS}|[-–—*])+$`);

export function formatPlanCell(source, column = '', { exam = false } = {}) {
  const raw = fixPdfText(source);
  if (!raw.trim()) return '';
  if (exam && column === 'contents') {
    return raw.replace(/\s+/g, ' ').trim();
  }
  const expanded = raw
    .split('\n')
    .flatMap(line => line.trim().split(INLINE_BULLET_SPLIT));
  const out = [];
  for (const rawLine of expanded) {
    let line = rawLine.replace(/[\t ]+/g, ' ').trim();
    if (!line || EMPTY_BULLET_LINE.test(line)) continue;
    let bulleted = false;
    if (/^-\s+/.test(line)) {
      bulleted = true;
      line = line.replace(/^-\s+/, '').trim();
    } else if (LEADING_BULLET.test(line)) {
      bulleted = true;
      line = line.replace(LEADING_BULLET, '').trim();
    }
    if (!line || EMPTY_BULLET_LINE.test(line)) continue;
    if (column === 'tasks' && !line.startsWith('**')) {
      const m = line.match(TASK_LABEL);
      if (m) line = `**${m[1]}:** ${m[2].trim()}`;
    } else if (column === 'values' && !line.startsWith('**')) {
      const m = line.match(VALUE_LABEL);
      if (m) line = `**${m[1]}:** ${m[2].trim()}`;
    }
    out.push(bulleted ? `- ${line}` : line);
  }
  return out.join('\n');
}

const cleanIloStatement = text => fixPdfText(text)
  .replace(/^\s*(?:I\s*LO|LO)\s*\d+(?:\s*[:.)]\s*|\s+(?=\S))/i, '')
  .replace(/^\s*CLO\s*\d+\s*[:.]\s*/i, '')
  .replace(/[[(]\s*CLO\s*\d[^\])]*[)\]]/gi, '')
  .replace(/\bCLO\s*\d+(?:\s*[-–—,;.]\s*\d+)*/gi, '')
  .replace(/\s*\n\s*/g, ' ')
  .replace(/[ \t]{2,}/g, ' ')
  .replace(/\s+([.,;:])/g, '$1')
  .replace(/[[(]\s*[\])]/g, '')
  .trim();

const formatIloPreview = text => {
  const fixed = fixPdfText(text);
  if (!fixed.trim()) return '';
  const chunks = iloChunks(fixed);
  if (chunks.length > 1 || /^\s*(?:I\s*LO|LO|CLO)\s*\d+/i.test(fixed.trim())) {
    return chunks.map(c => c.text.replace(/\s*\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim()).filter(Boolean).join('\n');
  }
  return fixed.replace(/\s*\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
};

const REQ_HEADER_NOISE = /^(?:[IVXIl1|]{1,4}\s*[.)]\s*)?COURSE\s+REQUIREMENTS\s*:?\s*$/i;
function parseRequirements(text) {
  const cleanedLines = lines(fixPdfText(text)).filter(l => !REQ_HEADER_NOISE.test(l));
  const requirements = [];
  const numberedRequirements = cleanedLines.some(l => new RegExp(`^(?:\\d+\\s*[.)]|${BULLET_GLYPHS}|[-–—*])\\s`).test(l));
  for (const line of cleanedLines) {
    const startsItem = new RegExp(`^(?:\\d+\\s*[.)]|${BULLET_GLYPHS}|[-–—*])\\s`).test(line);
    if (numberedRequirements && requirements.length && !startsItem) requirements[requirements.length - 1] += ' ' + line;
    else requirements.push(line);
  }
  return requirements.map(cleanListItem).filter(Boolean);
}

const GRADING_HEADER_LINE = /^\s*(?:[IVXIl1|]{1,4}\s*[.)]\s*)?(?:GRADING\s+SYSTEM|COMPONENT\s*(?:\||\t)\s*PERCENTAGE)\s*:?\s*$/i;
const GRADING_SKIP_LINE = /^\s*(?:\d+\s*[.)]\s*)?(?:TOTAL|PASSING\s+(?:GRADE|RATE|SCORE|MARK|PERCENTAGE)|GRADE\s+EQUIVALENT)\b/i;
const TERM_GRADE_LINE = /^\s*(?:\d+\s*[.)]\s*)?TERM\s+GRADE\b(.*)$/i;
const FINAL_RATING_LINE = /^\s*(?:\d+\s*[.)]\s*)?(?:FINAL\s+RATING|FINAL\s+GRADE\s*[=:])\b(.*)$/i;
const INLINE_ABBR = /^(.+?)\s*\(([A-Za-z][A-Za-z0-9/]{0,7})\)\s*$/;
const PCT_END = /^(.+?)\s*(?:\||\t|:|[-–—])?\s*(\d+(?:\.\d+)?)\s*%\s*$/;
const PAREN_PCT_END = /^(.+?)\s*\(\s*(\d+(?:\.\d+)?)\s*%\s*\)\s*$/;

function cleanGradeLabel(raw) {
  return String(raw || '')
    .replace(/^\d+\s*[.)]\s*/, '')
    .replace(new RegExp(`^(?:${BULLET_GLYPHS}|[-–—*])\\s*`), '')
    .replace(/[|:\t\s–—-]+$/, '')
    .replace(/[\t ]+/g, ' ')
    .trim();
}

export function parseGradingSection(text) {
  const rawLines = fixPdfText(text).split('\n');
  const termAbbrs = [];
  const candidates = [];
  let inFormulas = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (SIGN_OFF.test(trimmed) || FORM_CODE_LINE.test(trimmed)) break;
    if (GRADING_HEADER_LINE.test(trimmed)) continue;
    if (GRADING_SKIP_LINE.test(trimmed)) continue;
    if (/^\d+\s*[.)]?\s*$/.test(trimmed)) continue; // bare denominator ("3") or blank numbered line ("4.")

    const termMatch = trimmed.match(TERM_GRADE_LINE);
    if (termMatch) {
      inFormulas = true;
      for (const m of termMatch[1].matchAll(/(?:^|[=+:\s])([A-Z][A-Z0-9/]{0,6})\s*[[(]?\s*(\d+(?:\.\d+)?)\s*%\s*[\])]?/g)) {
        termAbbrs.push({ abbr: m[1].toUpperCase(), pct: Number(m[2]) });
      }
      continue;
    }
    if (FINAL_RATING_LINE.test(trimmed)) { inFormulas = true; continue; }
    if (inFormulas) continue;
    candidates.push(rawLine);
  }

  const hasNumberedTop = candidates.some(line => /^\s*\d+\s*[.)]\s+/.test(line) && (PCT_END.test(line.trim()) || PAREN_PCT_END.test(line.trim())));
  const rows = [];
  const pushSub = (rawSub) => {
    if (!rows.length) return;
    const trimmed = rawSub.trim();
    const pm = trimmed.match(PAREN_PCT_END) || trimmed.match(PCT_END);
    const formatted = pm ? `${cleanGradeLabel(pm[1])} (${pm[2]}%)` : cleanGradeLabel(trimmed);
    if (formatted) rows.at(-1).items.push(formatted);
  };
  const pushTop = (rawLabel, pct) => {
    let label = cleanGradeLabel(rawLabel);
    let abbr = '';
    const am = label.match(INLINE_ABBR);
    if (am) { label = am[1].trim(); abbr = am[2].toUpperCase(); }
    if (label) rows.push({ label, abbr, pct, items: [] });
  };

  for (const rawLine of candidates) {
    const trimmed = rawLine.trim();
    const isNumbered = /^\s*\d+\s*[.)]\s+/.test(rawLine);
    const isBulleted = new RegExp(`^\\s*(?:${BULLET_GLYPHS}|[-*])\\s+`).test(rawLine);
    const isIndented = /^(?: {2,}|\t)/.test(rawLine);
    const pctMatch = trimmed.match(PCT_END) || (!isBulleted ? trimmed.match(PAREN_PCT_END) : null);

    if (isNumbered && pctMatch) {
      pushTop(pctMatch[1], pctMatch[2]);
    } else if ((isBulleted || (isIndented && rows.length > 0)) && rows.length > 0) {
      pushSub(trimmed);
    } else if (hasNumberedTop && rows.length > 0) {
      pushSub(trimmed);
    } else if (pctMatch) {
      pushTop(pctMatch[1], pctMatch[2]);
    } else if (rows.length > 0) {
      pushSub(trimmed);
    }
  }

  // Fallback when OCR drops both numbering ("1.", "2.") and indentation:
  // fold a contiguous inner block summing to 100% into its preceding parent when the outer rows also sum to 100%.
  const sumOf = list => list.reduce((s, r) => s + Number(r.pct), 0);
  if (!hasNumberedTop && rows.length >= 4 && sumOf(rows) > 100 && rows.every(r => !r.items.length)) {
    const folds = [];
    for (let i = 0; i < rows.length - 2; i++) {
      let inner = 0;
      for (let j = i + 1; j < rows.length; j++) {
        inner += Number(rows[j].pct);
        if (j - i >= 2 && Math.abs(inner - 100) < 1e-9) {
          const outer = sumOf(rows) - inner;
          if (Math.abs(outer - 100) < 1e-9) folds.push([i, j]);
        }
        if (inner > 100) break;
      }
    }
    let chosen = folds.length === 1 ? folds[0] : null;
    if (!chosen && folds.length > 1) {
      const parentLike = label => /\b(?:class\s+standing|lecture|laboratory|coursework|performance|major\s+outputs?)\b/i.test(label);
      const topExam = label => /^(?:term\s+|major\s+|periodical\s+|periodic\s+)?exam(?:ination)?s?$/i.test(label);
      const ranked = folds.filter(([p, e]) => parentLike(rows[p].label) && !rows.slice(p + 1, e + 1).some(r => topExam(r.label)));
      if (ranked.length === 1) chosen = ranked[0];
    }
    if (chosen) {
      const [parentIdx, endIdx] = chosen;
      const children = rows.splice(parentIdx + 1, endIdx - parentIdx);
      rows[parentIdx].items.push(...children.map(c => `${c.label} (${c.pct}%)`));
    }
  }

  // Fill abbreviations from the Term Grade formula (e.g. "CS (60%) + TE (40%)") when they match the parsed rows.
  if (termAbbrs.length === rows.length && termAbbrs.every((t, i) => Math.abs(t.pct - Number(rows[i].pct)) < 1e-9)) {
    rows.forEach((row, i) => { if (!row.abbr) row.abbr = termAbbrs[i].abbr; });
  } else if (termAbbrs.length) {
    for (const entry of termAbbrs) {
      const matches = rows.filter(r => !r.abbr && Math.abs(Number(r.pct) - entry.pct) < 1e-9);
      if (matches.length === 1) matches[0].abbr = entry.abbr;
    }
  }

  return {
    rows: rows.map(r => ({ label: r.label, abbr: r.abbr, pct: r.pct, items: r.items.join('\n') })),
    termAbbrs,
  };
}

export function formatGradingPreview(source) {
  const parsed = typeof source === 'string' ? parseGradingSection(source) : source;
  if (!parsed?.rows?.length) {
    return typeof source === 'string'
      ? fixPdfText(source).replace(SIGN_OFF, '').replace(FORM_CODE_LINE, '').replace(PAGE_NUMBER, '').trim()
      : '';
  }
  return parsed.rows.map(row => {
    const head = `${row.label}${row.abbr ? ` (${row.abbr})` : ''}: ${row.pct}%`;
    const subs = String(row.items || '').split('\n').map(s => s.trim()).filter(Boolean).map(s => `  - ${s}`);
    return [head, ...subs].join('\n');
  }).join('\n');
}

function cleanClosPreview(text) {
  const fixed = fixPdfText(text);
  if (!fixed.trim()) return '';
  if (/\bCLO\s*\d+\s*[.:–—-]/i.test(fixed)) {
    const filtered = fixed.split('\n').filter(l => !OUTCOMES_HEADER_LINE.test(l.trim())).join('\n');
    const firstClo = filtered.search(/\bCLO\s*\d+\s*[.:–—-]/i);
    const body = firstClo >= 0 ? filtered.slice(firstClo) : filtered;
    const entries = [...body.matchAll(/\bCLO\s*\d+\s*[.:–—-]\s*[\s\S]*?(?=\bCLO\s*\d+\s*[.:–—-]|$)/gi)]
      .map(m => m[0].replace(/\s*\n\s*/g, ' ').replace(new RegExp(BULLET_GLYPHS, 'g'), '').replace(/[ \t]{2,}/g, ' ').trim())
      .filter(Boolean);
    if (entries.length) return entries.join('\n');
  }
  return fixed.split('\n').filter(l => !OUTCOMES_HEADER_LINE.test(l.trim())).join('\n').trim();
}

function cleanRefsPreview(text) {
  const fixed = fixPdfText(text);
  if (!fixed.trim()) return '';
  const groups = referenceGroups(fixed, t => ({ t }));
  const sections = [];
  for (const [key, label] of Object.entries(REF_GROUP_LABEL)) {
    const grp = groups[key];
    if (grp.na) sections.push(`${label}\nN/A`);
    else if (grp.items.length) sections.push([label, ...grp.items.map(i => i.t)].join('\n'));
  }
  return sections.length ? sections.join('\n\n') : fixed.trim();
}

export function cleanExtractedPreview(rawFields = {}, rawPlanRows = []) {
  const fields = { ...rawFields };
  for (const key of ['code', 'title', 'prereq', 'credits']) {
    if (fields[key] != null) fields[key] = stripMetaKey(key, fields[key]).replace(/\s+/g, ' ').trim();
  }
  if (fields.description != null) {
    fields.description = stripMetaKey('description', fields.description)
      .split(/\n[ \t]*\n+/)
      .map(p => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n\n');
  }
  if (fields.clos != null) fields.clos = cleanClosPreview(fields.clos);
  if (fields.plan != null) {
    fields.plan = fixPdfText(fields.plan).split('\n').filter(l => !PLAN_HEADER_LINE.test(l.trim())).join('\n').trim();
  }
  if (fields.reqs != null) {
    const reqs = parseRequirements(fields.reqs);
    if (reqs.length) fields.reqs = reqs.join('\n');
  }
  if (fields.refs != null) {
    const cleanedRefs = cleanRefsPreview(fields.refs);
    if (cleanedRefs) fields.refs = cleanedRefs;
  }
  if (fields.grading != null && String(fields.grading).trim()) {
    fields.grading = formatGradingPreview(fields.grading);
  }
  for (const key of PDF_OUTCOME_FIELDS) {
    if (fields[key] != null) fields[key] = fixPdfText(fields[key]).trim();
  }
  const planRows = Array.isArray(rawPlanRows)
    ? rawPlanRows.map(row => {
      const contentsRaw = String(row.contents || '');
      const exam = row.kind === 'exam' || /^(?:PRELIM(?:INARY)?|MIDTERM|FINALS?)\s+EXAM(?:INATION)?S?$/i.test(contentsRaw.replace(/\s+/g, ' ').trim());
      return {
        ...row,
        kind: exam ? 'exam' : (row.kind || 'lesson'),
        week: String(row.week || '').replace(/^weeks?\s*/i, '').replace(/[–—]/g, '-').replace(/\s+/g, '').trim(),
        ilo: formatIloPreview(row.ilo || ''),
        contents: formatPlanCell(contentsRaw, 'contents', { exam }),
        activities: formatPlanCell(row.activities || '', 'activities', { exam }),
        tasks: formatPlanCell(row.tasks || '', 'tasks', { exam }),
        values: formatPlanCell(row.values || '', 'values', { exam }),
      };
    })
    : [];
  return { fields, planRows };
}
// V. Credit Units -> { lecture, lab, explicit }. Reads "3", "3 units", "2 Lec 1 Lab", "1 Unit Laboratory 3 Units Lecture",
// "Lecture: 2, Laboratory: 1", "3 (2 lec / 1 lab)". explicit: both parts were stated, so no review warning is needed.
// A bare total is lecture units with 0 laboratory units (rule T-06 needs both numbers), flagged for review.
export function parseCreditUnits(source) {
  const text = String(source ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const num = '(\\d+(?:\\.\\d+)?)';
  const pick = (word) => {
    const after = text.match(new RegExp(`${num}\\s*(?:units?\\s*(?:of\\s*)?)?(?:${word})`, 'i'));
    if (after) return after[1];
    const before = text.match(new RegExp(`(?:${word})\\.?\\s*(?:units?)?\\s*[:=-]?\\s*${num}`, 'i'));
    return before ? before[1] : null;
  };
  const lecture = pick('lec(?:ture)?s?\\b'), lab = pick('lab(?:oratory)?s?\\b');
  if (lecture !== null || lab !== null) return { lecture: lecture ?? '0', lab: lab ?? '0', explicit: lecture !== null && lab !== null };
  const total = text.match(new RegExp(`^${num}\\s*(?:units?)?\\.?$`, 'i'));
  return total ? { lecture: total[1], lab: '0', explicit: false } : null;
}
// Pairs the PDF's PO (or EGA) list with the program's by wording, one to one. -> Map(pdfNo -> programNo).
// Without a PDF list the PDF is taken to use the program's own numbering (the template prints the program's list).
const OUTCOME_STOP = new Set(['the', 'and', 'for', 'with', 'using', 'that', 'into', 'from', 'both', 'other', 'their', 'need', 'needed', 'appropriate', 'ega']);
const outcomeWords = s => new Set(String(s || '').toLowerCase().replace(/\(\s*ega[^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ')
  .filter(w => w.length > 2 && !OUTCOME_STOP.has(w)).map(w => w.replace(/(?:ing|ed|es|s)$/, '')));
// Share of meaningful words two outcome statements have in common (0 to 1).
function sameWording(a, b) {
  const A = outcomeWords(a), B = outcomeWords(b);
  let shared = 0; for (const w of A) if (B.has(w)) shared++;
  return A.size && B.size ? (2 * shared) / (A.size + B.size) : 0;
}
export function matchOutcomes(pdfList, programList, textOf) {
  const map = new Map();
  if (!pdfList.length) { for (const p of programList) map.set(p.no, p.no); return map; }
  const pairs = [];
  for (const a of pdfList) {
    for (const b of programList) {
      const score = sameWording(textOf(a), textOf(b));
      if (score >= 0.5) pairs.push({ a: a.no, b: b.no, score });
    }
  }
  const usedB = new Set();
  for (const p of pairs.sort((x, y) => y.score - x.score)) if (!map.has(p.a) && !usedB.has(p.b)) { map.set(p.a, p.b); usedB.add(p.b); }
  return map;
}
export function mapPdfFields(fields, draft, makeId, { planRows = null, identityContext = null, requireIdentity = false, prerequisiteChoice = null, lockUnits = false } = {}) {
  const warnings = [];
  const unresolvedMappings = [];
  const missing = PDF_FIELDS.filter(key => !String(fields[key] || '').trim());
  if (missing.length) warnings.push({ key: 'pdfImport.missing', values: { fields: missing.map(key => PDF_FIELDS.indexOf(key) + 1).join(', ') } });
  const id = () => makeId();
  const item = t => ({ id: id(), t: clean(t) });
  const next = structuredClone(draft);
  const outcomes = next.outcomes || { vision: '', mission: { lead: '', items: [] }, egas: [], pos: [] };
  const pdfEgas = fields.egas?.trim() ? labelled(fields.egas, 'EGA').map(entry => ({ no: entry.no, name: entry.text, short: entry.text.slice(0, 120) })) : [];
  const pdfPos = fields.pos?.trim() ? parsePoEntries(fields.pos).map(entry => ({ no: entry.no, text: entry.text, short: `PO ${entry.no}`, egas: [] })) : [];
  // Vision, Mission, EGA and PO are the program's administrator references (they are locked in the builder and the submit
  // rules T-09..T-12 compare them with the catalog). When the subject has them, the PDF never replaces them: the PDF's own
  // PO/EGA numbers are translated to the program's numbers by matching their text, so a CLO keeps its meaning.
  const masters = !!draft.meta?.courseId && (outcomes.pos || []).length > 0 && (outcomes.egas || []).length > 0;
  const translate = { PO: null, EGA: null };
  if (masters) {
    translate.PO = { map: matchOutcomes(pdfPos, outcomes.pos, p => p.text), known: new Set((pdfPos.length ? pdfPos : outcomes.pos).map(p => p.no)) };
    translate.EGA = { map: matchOutcomes(pdfEgas, outcomes.egas, e => e.name), known: new Set((pdfEgas.length ? pdfEgas : outcomes.egas).map(e => e.no)) };
    if ([fields.vision, fields.mission, fields.egas, fields.pos].some(v => String(v || '').trim())) warnings.push({ key: 'pdfImport.mastersKept', values: {} });
  } else {
    if (fields.vision?.trim()) outcomes.vision = fields.vision.trim();
    if (fields.mission?.trim()) {
      const parts = fields.mission.split(/\n\s*[•●▪-]\s*/).map(s => s.trim()).filter(Boolean);
      outcomes.mission = { lead: parts[0] || '', items: parts.slice(1) };
    }
    if (pdfEgas.length) outcomes.egas = pdfEgas;
    if (pdfPos.length) outcomes.pos = pdfPos;
  }
  next.outcomes = outcomes;
  // Course identity remains controlled by the selected subject and its normal save API.
  const identity = importIdentity(fields, draft.meta, identityContext, requireIdentity);
  if (!fields.program && identityContext) warnings.push({ key: 'pdfImport.programReview', values: { program: draft.meta.program } });
  const mismatch = !identity.ok;
  if (mismatch) warnings.push({ key: 'pdfImport.identityMismatch', values: { code: fields.code?.trim() || '', selected: draft.meta.code } });
  if (fields.title?.trim() && !titleMatches(fields.title, draft.meta.title)) warnings.push({ key: 'pdfImport.titleMismatch', values: {} });
  const prerequisite = prerequisiteReview(fields, draft.meta, prerequisiteChoice);
  // IV. Pre-requisite is the one section an upload may leave empty. An empty one is imported as "None" (the checker no longer requires a value).
  next.meta.prereq = String(prerequisite.value ?? '').trim() ? prerequisite.value : 'None';
  if (next.meta.prereq === 'None' && !String(prerequisite.value ?? '').trim()) warnings.push({ key: 'pdfImport.prereqNone', values: {} });
  if (prerequisite.conflict) warnings.push({ key: 'pdfImport.prereqConflict', values: {} });
  const units = parseCreditUnits(fields.credits);
  // Faculty never set the units (lockUnits): the subject's stay, whatever the PDF prints.
  if (lockUnits) { if (units && (Number(units.lecture) !== Number(draft.meta?.lecture || NaN) || Number(units.lab) !== Number(draft.meta?.lab || NaN))) warnings.push({ key: 'pdfImport.unitsKept', values: {} }); }
  else if (units) { next.meta.lecture = units.lecture; next.meta.lab = units.lab; }
  if (!lockUnits && fields.credits?.trim() && !units?.explicit) warnings.push({ key: 'pdfImport.creditsReview', values: {} });
  // Only labelled source columns replace institutional/program text. Unrecovered
  // columns retain the current form values and are explicitly flagged for review.
  const descParagraphs = stripMetaKey('description', fields.description || '')
    .split(/\n[ \t]*\n+/)
    .map(p => p.replace(/\s*\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim())
    .filter(Boolean);
  next.description = descParagraphs.length ? descParagraphs.map(item) : [item('')];
  // Join wrapped CLO paragraphs only when explicit CLO labels delimit them.
  // Otherwise one nonempty line is one authored CLO in the preview.
  const CLO_LEVELS = ['Introductory', 'Enabling', 'Demonstrating', 'Integration of Values'];
  const closFixed = fixPdfText(fields.clos || '');
  const cloSource = /\bCLO\s*\d+\s*[.:–—-]/i.test(closFixed)
    ? [...closFixed.matchAll(/\bCLO\s*\d+\s*[.:–—-]\s*([\s\S]*?)(?=\bCLO\s*\d+\s*[.:–—-]|$)/gi)].map(m => m[0].replace(/\s*\n\s*/g, ' '))
    : numbered(closFixed).filter(l => !OUTCOMES_HEADER_LINE.test(l));
  const sourceCloNumbers = [];
  const seenExactClos = new Set();
  const clos = cloSource.map((line, i) => {
    const sourceNo = Number(line.match(/^\s*CLO\s*(\d+)/i)?.[1] || i + 1);
    const cells = line.split(/\t|\|/).map(s => s.trim()).filter(Boolean);
    const selected = (label, available) => {
      const refs = outcomeReferences(line, label);
      if (translate[label]) {
        const { map, known } = translate[label];
        // The PDF's numbers are its own; keep only those whose outcome matched one of the program's, under the program's number.
        // A number the PDF's own list (or, without one, the program's list) does not have is a source error, not a wording
        // difference: it stays unresolved so Apply waits for the person to correct it.
        const kept = [], dropped = [], unknown = [];
        for (const n of refs.values) (map.has(n) ? kept.push(map.get(n)) : known.has(n) ? dropped.push(n) : unknown.push(n));
        if (dropped.length) warnings.push({ key: 'pdfImport.outcomeNotMatched', values: { clo: sourceNo, label, numbers: dropped.join(', ') } });
        if (unknown.length || refs.invalid.length) unresolvedMappings.push({ clo: sourceNo, label, unknown, invalid: refs.invalid, source: line });
        return [...new Set(kept)].sort((a, b) => a - b);
      }
      const unknown = refs.values.filter(n => !available.some(p => p.no === n));
      if (unknown.length || refs.invalid.length) unresolvedMappings.push({ clo: sourceNo, label, unknown, invalid: refs.invalid, source: line });
      return refs.values.filter(n => available.some(p => p.no === n));
    };
    let rawStatement = (cells.length > 1 && /^(?:CLO\s*)?\d+[.)]?$/i.test(cells[0]) ? cells[1] : line)
      .replace(/^(?:CLO\s*)?\d+\s*[.):–—-]\s*/i, '');
    let level = 'Introductory';
    const levelMatch = rawStatement.match(/^(Introductory|Enabling|Demonstrating|Integration of Values)(?:\s*\([^)]*\))?\s*[:–—-]?\s*/i);
    if (levelMatch) {
      level = CLO_LEVELS.find(l => l.toLowerCase() === levelMatch[1].toLowerCase()) || 'Introductory';
      rawStatement = rawStatement.slice(levelMatch[0].length);
    }
    const statement = rawStatement
      .replace(/\s*[[(]?\s*\b(?:POs?|EGAs?)\s*[:=]?\s*\d.*$/i, '')
      .replace(new RegExp(`^(?:${BULLET_GLYPHS}|[-–—*])+\\s*`), '')
      .replace(new RegExp(`\\s*(?:${BULLET_GLYPHS})+$`), '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    // Drop exact repeated CLO copies from duplicated PDF text layers, while still flagging conflicting CLOs that share a number.
    const exactKey = statement ? `${sourceNo}|${statement.toLowerCase().replace(/\s+/g, ' ')}` : '';
    if (exactKey && seenExactClos.has(exactKey)) return null;
    if (exactKey) seenExactClos.add(exactKey);
    if (statement) sourceCloNumbers.push(sourceNo);
    return { id: id(), title: `CLO ${sourceNo}`, level, statement,
      pos: selected('PO', outcomes.pos), egas: selected('EGA', outcomes.egas) };
  }).filter(c => c && c.statement);
  if (clos.length > 20) throw new Error('pdfImport.tooManyClos');
  if (new Set(sourceCloNumbers).size !== sourceCloNumbers.length) throw new Error('pdfImport.duplicateClos');
  // Rule P-03: a CLO tagged with a PO also carries every EGA that PO serves in the program's list. With program references
  // the import applies it, so the imported CLOs follow the same rule the builder and the checker apply.
  if (masters) {
    let added = 0;
    for (const clo of clos) {
      const implied = new Set(clo.pos.flatMap(no => (outcomes.pos.find(p => p.no === no)?.egas || [])));
      for (const e of implied) if (!clo.egas.includes(e) && outcomes.egas.some(x => x.no === e)) { clo.egas.push(e); added++; }
      clo.egas.sort((a, b) => a - b);
    }
    if (added) warnings.push({ key: 'pdfImport.egasImplied', values: { count: added } });
  }
  // Replace CLOs together with the plan; never retain old mappings to replaced IDs.
  next.clos = clos;
  warnings.push({ key: 'pdfImport.outcomesReview', values: {} });
  const plan = [];
  let ambiguous = false;
  const inputs = planRows || lines(fields.plan).flatMap(line => {
    if (PLAN_HEADER_LINE.test(line)) return [];
    const cells = line.split(/\t|\|/).map(s => s.trim());
    if (!/^(?:weeks?\s*)?\d+(?:\s*[-–—,]\s*\d+)*$/i.test(cells[0]) || cells.length !== 6) { ambiguous = true; return []; }
    const [week, ilo, contents, activities, tasks, values] = cells;
    return [{ week, ilo, contents, activities, tasks, values }];
  });
  for (const row of inputs) {
    const { week, ilo, contents, activities, tasks, values } = row;
    const cleanWeek = String(week || '').replace(/^weeks?\s*/i, '').replace(/[–—]/g, '-').replace(/\s+/g, '');
    const kind = row.kind || (/EXAMINATION|\bEXAM\b/i.test(contents) ? 'exam' : 'lesson');
    let ilos;
    if (kind === 'exam') {
      const examChunks = iloChunks(ilo || '');
      const examText = examChunks.length > 1
        ? examChunks.map(c => cleanIloStatement(c.text)).filter(Boolean).join('\n')
        : cleanIloStatement(ilo || '');
      ilos = [{ id: id(), text: examText, tags: [] }];
    } else {
      const chunks = iloChunks(ilo);
      ilos = chunks.map(({ text, ambiguous, clo }, index) => {
        const refs = outcomeReferences(text, 'CLO'), targets = refs.values;
        const unknown = targets.filter(n => !sourceCloNumbers.includes(n));
        if (unknown.length || refs.invalid.length) unresolvedMappings.push({ week: cleanWeek || week, label: 'CLO', unknown, invalid: refs.invalid, source: text });
        const tags = targets.map(no => clos[sourceCloNumbers.indexOf(no)]).filter(Boolean).map(c => `clo:${c.id}`);
        // Strip leading ILO/LO/CLO labels and explicit CLO annotations so only the clean outcome statement lands in the builder.
        const statement = cleanIloStatement(text);
        // A plan line that names a CLO by number but words it differently from that CLO in section VI may point at the wrong one.
        const named = clo != null ? clos[sourceCloNumbers.indexOf(clo)] : null;
        const reworded = !!named && sameWording(statement, named.statement) < 0.5;
        if (ambiguous || !tags.length || reworded) warnings.push({ key: 'pdfImport.iloMappingReview', values: { week: cleanWeek || week, outcome: index + 1 } });
        return { id: id(), text: statement, tags: [...new Set(tags)] };
      }).filter(il => il.text || il.tags.length);
    }
    plan.push({
      id: id(),
      week: cleanWeek,
      kind,
      ilos: ilos.length ? ilos : [{ id: id(), text: '', tags: [] }],
      contents: formatPlanCell(contents, 'contents', { exam: kind === 'exam' }),
      activities: formatPlanCell(activities, 'activities', { exam: kind === 'exam' }),
      tasks: formatPlanCell(tasks, 'tasks', { exam: kind === 'exam' }),
      values: formatPlanCell(values, 'values', { exam: kind === 'exam' }),
    });
  }
  next.plan = plan.length ? plan : [{ id: id(), week: '', kind: 'lesson', ilos: [{ id: id(), text: '', tags: [] }], contents: '', activities: '', tasks: '', values: '' }];
  if (ambiguous || !plan.length) warnings.push({ key: 'pdfImport.planReview', values: {} });
  next.reqs = parseRequirements(fields.reqs).map(item);
  next.refs = referenceGroups(fields.refs, item);
  warnings.push({ key: 'pdfImport.referencesReview', values: {} });
  const parsedGrading = parseGradingSection(fields.grading);
  const grading = parsedGrading.rows.map(row => ({
    id: id(),
    label: row.label,
    abbr: row.abbr,
    pct: row.pct,
    ...(row.items ? { items: row.items } : {}),
  }));
  next.grading = { rows: grading, override: { on: false, term: '', final: '' } };
  if (!grading.length || Math.abs(grading.reduce((sum, row) => sum + Number(row.pct), 0) - 100) > 1e-9) warnings.push({ key: 'pdfImport.gradingReview', values: {} });
  if (unresolvedMappings.length) warnings.push({ key: 'pdfImport.unresolvedMappings', values: {} });
  return { content: next, warnings, mismatch, identity, prerequisiteConflict: prerequisite.conflict, unresolvedMappings, counts: { clos: clos.length, plan: plan.length, references: Object.values(next.refs).reduce((sum, group) => sum + group.items.length, 0), grading: grading.length } };
}

// Preview and application share parsing; Apply additionally enforces decisions.
export function preparePdfImport(fields, draft, makeId, options = {}) {
  const mapped = mapPdfFields(fields, draft, makeId, { ...options, requireIdentity: true });
  if (mapped.mismatch) throw new Error('pdfImport.selectMatchingSubject');
  if (mapped.prerequisiteConflict && !mapped.prerequisiteConflict.decision) throw new Error('pdfImport.prereqReviewRequired');
  if (mapped.unresolvedMappings.length) throw new Error('pdfImport.unresolvedMappings');
  return mapped;
}
