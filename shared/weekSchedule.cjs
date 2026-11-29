'use strict';
// Shared week-schedule model for the AI Syllabus Generator (used by both the React UI and the server pipeline).
// Handles multi-week blocks (e.g. "3-4"), per-week topic notes, merging/splitting within terms,
// deterministic overlap/gap validation (so WEEK-DUP and WEEK-GAP never fire), and parsing explicit
// week lines from the author's notes (e.g. "Week 3-4: Installation, First Steps, PHP Operators").

const TOTAL_WEEKS = 18;
const ORIENTATION_WEEK = 1;
const EXAM_WEEKS = Object.freeze([6, 12, 18]);
const EXAM_NAMES = Object.freeze({ 6: 'PRELIM EXAMINATION', 12: 'MIDTERM EXAMINATION', 18: 'FINAL EXAMINATION' });
const LESSON_WEEKS = Object.freeze(Array.from({ length: TOTAL_WEEKS }, (_, i) => i + 1).filter(w => w !== ORIENTATION_WEEK && !EXAM_WEEKS.includes(w)));
const TERMS = Object.freeze([
  Object.freeze({ key: 'prelim', label: 'Prelim', weeks: Object.freeze([2, 3, 4, 5]), examWeek: 6, examName: 'PRELIM EXAMINATION' }),
  Object.freeze({ key: 'midterm', label: 'Midterm', weeks: Object.freeze([7, 8, 9, 10, 11]), examWeek: 12, examName: 'MIDTERM EXAMINATION' }),
  Object.freeze({ key: 'final', label: 'Final', weeks: Object.freeze([13, 14, 15, 16, 17]), examWeek: 18, examName: 'FINAL EXAMINATION' }),
]);
const MAX_SLOT_SPAN = 4;
const MAX_TOPIC_NOTE_CHARS = 300;
const MAX_SLOTS = LESSON_WEEKS.length;

const clean = text => String(text ?? '').replace(/\s+/g, ' ').trim();

function formatWeekLabel(weeks) {
  if (!Array.isArray(weeks) || !weeks.length) return '';
  return weeks.length === 1 ? String(weeks[0]) : `${weeks[0]}-${weeks[weeks.length - 1]}`;
}

function defaultSlots() {
  return LESSON_WEEKS.map(w => ({ week: String(w), weeks: [w], span: 1, topicNote: '' }));
}

function termOfWeek(w) {
  return TERMS.find(t => t.weeks.includes(w)) || null;
}

// Parse a single week or contiguous range ("3", "3-4", "3–4", "Week 3-4", "Weeks 3 to 4", or integer 3).
function parseWeekRange(raw) {
  if (typeof raw === 'number' && Number.isInteger(raw)) return { start: raw, end: raw };
  const s = clean(raw).replace(/^(?:weeks?|wks?|w)\s+/i, '');
  const m = /^(\d{1,2})(?:\s*(?:[-–—]|to)\s*(\d{1,2}))?$/i.exec(s);
  if (!m) return null;
  const start = Number(m[1]);
  const end = m[2] !== undefined ? Number(m[2]) : start;
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
  return { start, end };
}

function canMergeNext(slots, index) {
  if (!Array.isArray(slots) || index < 0 || index >= slots.length - 1) return false;
  const cur = slots[index], next = slots[index + 1];
  if (!cur || !next || !Array.isArray(cur.weeks) || !Array.isArray(next.weeks) || !cur.weeks.length || !next.weeks.length) return false;
  const curEnd = cur.weeks[cur.weeks.length - 1];
  const nextStart = next.weeks[0];
  if (nextStart !== curEnd + 1) return false; // cannot merge across exam weeks or non-adjacent blocks
  const t1 = termOfWeek(cur.weeks[0]), t2 = termOfWeek(nextStart);
  if (!t1 || !t2 || t1.key !== t2.key) return false;
  return cur.weeks.length + next.weeks.length <= MAX_SLOT_SPAN;
}

function mergeSlots(slots, index) {
  if (!canMergeNext(slots, index)) return slots;
  const cur = slots[index], next = slots[index + 1];
  const weeks = [...cur.weeks, ...next.weeks];
  const mergedNote = [clean(cur.topicNote), clean(next.topicNote)].filter(Boolean).join('; ').slice(0, MAX_TOPIC_NOTE_CHARS);
  const combined = { week: formatWeekLabel(weeks), weeks, span: weeks.length, topicNote: mergedNote };
  return [...slots.slice(0, index), combined, ...slots.slice(index + 2)];
}

function splitSlot(slots, index) {
  if (!Array.isArray(slots) || index < 0 || index >= slots.length) return slots;
  const cur = slots[index];
  if (!cur || !Array.isArray(cur.weeks) || cur.weeks.length <= 1) return slots;
  const expanded = cur.weeks.map((w, i) => ({ week: String(w), weeks: [w], span: 1, topicNote: i === 0 ? clean(cur.topicNote) : '' }));
  return [...slots.slice(0, index), ...expanded, ...slots.slice(index + 1)];
}

// Validate and normalize a user-supplied weekSchedule (may be partial or full list of lesson slots).
// Returns { ok: true, slots, customized, hasMerged, hasPinnedTopics } or { ok: false, errors }.
function normalizeWeekSchedule(input) {
  if (input === undefined || input === null || (Array.isArray(input) && input.length === 0)) {
    return { ok: true, slots: defaultSlots(), customized: false, hasMerged: false, hasPinnedTopics: false };
  }
  if (!Array.isArray(input)) {
    return { ok: false, errors: ['Week schedule must be a list of week entries.'] };
  }
  if (input.length > MAX_SLOTS) {
    return { ok: false, errors: [`Week schedule can have at most ${MAX_SLOTS} lesson entries.`] };
  }
  const errors = [];
  const seen = new Map(); // week -> label that claimed it
  const claimed = [];

  for (let i = 0; i < input.length; i++) {
    const item = input[i];
    if (!item || typeof item !== 'object') {
      errors.push(`Week entry #${i + 1} is invalid.`);
      continue;
    }
    const range = parseWeekRange(item.week);
    if (!range) {
      errors.push(`"${String(item.week ?? '')}" is not a valid week or range (use e.g. "3" or "3-4").`);
      continue;
    }
    const { start, end } = range;
    if (start < 1 || end > TOTAL_WEEKS || end < start) {
      errors.push(`Week range "${start}-${end}" must be within Weeks 1 to ${TOTAL_WEEKS} in ascending order.`);
      continue;
    }
    const span = end - start + 1;
    const label = start === end ? String(start) : `${start}-${end}`;
    if (span > MAX_SLOT_SPAN) {
      errors.push(`Week ${label} spans ${span} weeks; a single block can span at most ${MAX_SLOT_SPAN} weeks.`);
      continue;
    }
    const weeks = [];
    let fixedConflict = false;
    for (let w = start; w <= end; w++) {
      if (w === ORIENTATION_WEEK) {
        errors.push(`Week ${label} includes Week 1, which is fixed as Course Orientation.`);
        fixedConflict = true;
        break;
      }
      if (EXAM_WEEKS.includes(w)) {
        errors.push(`Week ${label} includes Week ${w} (${EXAM_NAMES[w]}), which is a fixed examination week and cannot be merged.`);
        fixedConflict = true;
        break;
      }
      weeks.push(w);
    }
    if (fixedConflict) continue;

    const dupWeeks = weeks.filter(w => seen.has(w));
    if (dupWeeks.length) {
      const prior = [...new Set(dupWeeks.map(w => `Week ${seen.get(w)}`))].join(', ');
      errors.push(`Week ${dupWeeks.join(', ')} is assigned more than once (overlaps ${prior} and Week ${label}). Each week can belong to only one block.`);
      continue;
    }
    if (item.topicNote !== undefined && item.topicNote !== null && typeof item.topicNote !== 'string') {
      errors.push(`Week ${label} topic note must be text.`);
      continue;
    }
    const topicNote = clean(item.topicNote || '');
    if (topicNote.length > MAX_TOPIC_NOTE_CHARS) {
      errors.push(`Week ${label} topic note is too long (at most ${MAX_TOPIC_NOTE_CHARS} characters).`);
      continue;
    }
    for (const w of weeks) seen.set(w, label);
    claimed.push({ week: label, weeks, span, topicNote });
  }

  if (errors.length) return { ok: false, errors };

  // Fill any uncovered lesson weeks as default single-week slots
  const full = [...claimed];
  for (const w of LESSON_WEEKS) {
    if (!seen.has(w)) full.push({ week: String(w), weeks: [w], span: 1, topicNote: '' });
  }
  full.sort((a, b) => a.weeks[0] - b.weeks[0]);

  const hasMerged = full.some(s => s.span > 1);
  const hasPinnedTopics = full.some(s => s.topicNote.length > 0);
  return { ok: true, slots: full, customized: hasMerged || hasPinnedTopics, hasMerged, hasPinnedTopics };
}

// Parse explicit week lines or inline clauses from free-text author notes.
// Matches both multi-line and single-line forms such as:
//   "Week 3-4: Installation, First Steps, PHP Operators"
//   "3-4 weeks Installation, First Steps, PHP Operators"
//   "week 4-5 topic is java and week 7-8 is about database"
//   "Wk 5: Data Types; Week 7-8: Control Structures"
//   "Weeks 13-14" or "13-14 weeks" (range-only merge with no topic)
const WEEK_RANGE_ONLY = /^\s*(?:[-*•]\s*|\d+[.)]\s*)?(?:(?:weeks?|wks?)\s*(\d{1,2})\s*(?:[-–—]|to)\s*(\d{1,2})|(\d{1,2})\s*(?:[-–—]|to)\s*(\d{1,2})\s*(?:weeks?|wks?))\s*$/i;
const RANGE_FIRST_WITH_NOTE = /^\s*(?:[-*•]\s*|\d+[.)]\s*)?(\d{1,2})\s*(?:[-–—]|to)\s*(\d{1,2})\s*(?:weeks?|wks?)\b\s*(?:[:\-–—]\s*|\s+)(.+?)\s*$/i;
const WEEK_RANGE_SPACE_NOTE = /^\s*(?:[-*•]\s*|\d+[.)]\s*)?(?:weeks?|wks?|w)\s*(\d{1,2})\s*(?:[-–—]|to)\s*(\d{1,2})\s*(?:[:\-–—]\s*|\s+)(.+?)\s*$/i;
const WEEK_LINE_WITH_NOTE = /^\s*(?:[-*•]\s*|\d+[.)]\s*)?(?:weeks?|wks?|w)\s*(\d{1,2})(?:\s*(?:[-–—]|to)\s*(\d{1,2}))?\s*(?:[:\-–—]\s*|(?:(?:the\s+)?topics?\s+(?:is|are)|is\s+about|is\s+on|is|covers|focuses\s+on)\s+)(.+?)\s*$/i;
// Split a single line into multiple clauses when another week directive follows ";", ",", ".", "and", or "then".
const INLINE_CLAUSE_SPLIT = /(?:\s*;\s*|\s*,\s*|\.\s+|\s+(?:and|then)\s+)(?=(?:weeks?|wks?|w)\s*\d{1,2}(?:\s*(?:[-–—]|to)\s*\d{1,2})?(?:\s*[:\-–—]|\s+(?:(?:the\s+)?topics?\b|is\b|are\b|about\b|covers\b|focuses\b|\S))|\d{1,2}\s*(?:[-–—]|to)\s*\d{1,2}\s*(?:weeks?|wks?)\b)/i;
const LEAD_FILLER = /^(?:(?:the\s+)?topics?\s+(?:is|are)\s*[:\-–—]?\s*|this\s+is\s+(?:the\s+)?topics?\s*[:\-–—]?\s*|(?:is|are)\s+about\s+|(?:is|are)\s+on\s+|(?:is|are)\s+for\s+|is\s+|about\s+|covers\s+|focuses\s+on\s+)/i;

function cleanTopicNote(raw) {
  const s = clean(raw).replace(LEAD_FILLER, '').replace(/^[.:\-–—\s]+/, '').trim();
  return (s || clean(raw)).slice(0, MAX_TOPIC_NOTE_CHARS);
}

function parseWeekClause(clause) {
  const trimmed = clause.trim();
  if (!trimmed) return null;
  let m = WEEK_RANGE_ONLY.exec(trimmed);
  if (m) {
    const start = Number(m[1] ?? m[3]), end = Number(m[2] ?? m[4]);
    return { raw: trimmed, week: start === end ? String(start) : `${start}-${end}`, topicNote: '' };
  }
  m = RANGE_FIRST_WITH_NOTE.exec(trimmed) || WEEK_RANGE_SPACE_NOTE.exec(trimmed);
  if (m) {
    const start = Number(m[1]), end = Number(m[2]);
    return { raw: trimmed, week: start === end ? String(start) : `${start}-${end}`, topicNote: cleanTopicNote(m[3]) };
  }
  m = WEEK_LINE_WITH_NOTE.exec(trimmed);
  if (m) {
    const start = Number(m[1]);
    const end = m[2] !== undefined ? Number(m[2]) : start;
    return { raw: trimmed, week: start === end ? String(start) : `${start}-${end}`, topicNote: cleanTopicNote(m[3]) };
  }
  return null;
}

function parseWeekNotes(text) {
  const rawLines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const entries = [];
  const remaining = [];
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) { remaining.push(line); continue; }
    const clauses = trimmed.split(INLINE_CLAUSE_SPLIT);
    const unmatched = [];
    for (const clause of clauses) {
      const parsed = parseWeekClause(clause);
      if (parsed) entries.push(parsed);
      else if (clause.trim()) unmatched.push(clause.trim());
    }
    if (unmatched.length) remaining.push(clauses.length === 1 ? line : unmatched.join('. '));
  }
  const generalNotes = remaining.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const normalized = entries.length ? normalizeWeekSchedule(entries) : { ok: true, slots: defaultSlots(), customized: false, hasMerged: false, hasPinnedTopics: false };
  return { entries, generalNotes, normalized };
}

// Compact payload for sending from client to server (only non-default entries or all slots when customized).
function serializeSchedulePayload(slots) {
  if (!Array.isArray(slots)) return [];
  const hasMerged = slots.some(s => (s.weeks ? s.weeks.length > 1 : String(s.week || '').includes('-')));
  const hasNotes = slots.some(s => clean(s.topicNote).length > 0);
  if (!hasMerged && !hasNotes) return [];
  return slots.map(s => ({
    week: s.week || formatWeekLabel(s.weeks),
    ...(clean(s.topicNote) ? { topicNote: clean(s.topicNote) } : {}),
  }));
}

// Split slots into 2 balanced chunks by covered week count for the generator's weeks1 / weeks2 stages.
function chunkSlots(slots) {
  if (!Array.isArray(slots) || slots.length <= 1) return [slots || []];
  const totalWeeks = slots.reduce((sum, s) => sum + (s.span || 1), 0);
  const half = totalWeeks / 2;
  let acc = 0, splitIdx = 1, bestDiff = Infinity;
  for (let i = 0; i < slots.length - 1; i++) {
    acc += slots[i].span || 1;
    const diff = Math.abs(acc - half);
    if (diff < bestDiff) { bestDiff = diff; splitIdx = i + 1; }
  }
  return [slots.slice(0, splitIdx), slots.slice(splitIdx)];
}

module.exports = {
  TOTAL_WEEKS, ORIENTATION_WEEK, EXAM_WEEKS, EXAM_NAMES, LESSON_WEEKS, TERMS,
  MAX_SLOT_SPAN, MAX_TOPIC_NOTE_CHARS, MAX_SLOTS,
  formatWeekLabel, defaultSlots, termOfWeek, parseWeekRange,
  canMergeNext, mergeSlots, splitSlot, normalizeWeekSchedule, parseWeekNotes,
  serializeSchedulePayload, chunkSlots,
};
