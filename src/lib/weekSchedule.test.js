import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LESSON_WEEKS,
  MAX_TOPIC_NOTE_CHARS,
  defaultSlots,
  canMergeNext,
  mergeSlots,
  splitSlot,
  normalizeWeekSchedule,
  parseWeekNotes,
  serializeSchedulePayload,
  chunkSlots,
} from './weekSchedule.js';

test('defaultSlots produces the 14 single lesson weeks and merges/splits only within terms', () => {
  const slots = defaultSlots();
  assert.equal(slots.length, LESSON_WEEKS.length);
  assert.equal(slots[0].week, '2');
  // Weeks 3 (idx 1) and 4 (idx 2) can merge -> "3-4"
  assert.equal(canMergeNext(slots, 1), true);
  // Week 5 (idx 3) cannot merge with Week 7 (idx 4) across Prelim Exam (Week 6)
  assert.equal(canMergeNext(slots, 3), false);
  // Week 11 (idx 8) cannot merge with Week 13 (idx 9) across Midterm Exam (Week 12)
  assert.equal(canMergeNext(slots, 8), false);

  const merged = mergeSlots(slots.map((s, i) => (i === 1 ? { ...s, topicNote: 'Installation' } : i === 2 ? { ...s, topicNote: 'PHP Operators' } : s)), 1);
  assert.equal(merged.length, 13);
  assert.deepEqual(merged[1], { week: '3-4', weeks: [3, 4], span: 2, topicNote: 'Installation; PHP Operators' });

  const back = splitSlot(merged, 1);
  assert.equal(back.length, 14);
  assert.equal(back[1].week, '3');
  assert.equal(back[1].topicNote, 'Installation; PHP Operators');
  assert.equal(back[2].week, '4');
  assert.equal(back[2].topicNote, '');
});

test('normalizeWeekSchedule fills uncovered lesson weeks and rejects overlaps, orientation, and exam conflicts', () => {
  const ok = normalizeWeekSchedule([
    { week: '3–4', topicNote: 'Installation, First Steps, PHP Operators' },
    { week: '5', topicNote: 'Data Types' },
  ]);
  assert.equal(ok.ok, true);
  assert.equal(ok.customized, true);
  assert.equal(ok.hasMerged, true);
  assert.equal(ok.hasPinnedTopics, true);
  assert.equal(ok.slots.length, 13);
  assert.deepEqual(ok.slots.slice(0, 3).map(s => s.week), ['2', '3-4', '5']);
  assert.deepEqual(ok.slots.flatMap(s => s.weeks), [...LESSON_WEEKS]);

  // Overlapping ranges (like Week 3-4 and Week 4-5) are rejected
  const overlap = normalizeWeekSchedule([{ week: '3-4', topicNote: 'A' }, { week: '4-5', topicNote: 'B' }]);
  assert.equal(overlap.ok, false);
  assert.match(overlap.errors[0], /Week 4 is assigned more than once/);

  // Fixed Week 1 and Exam Week 6 conflicts are rejected
  assert.match(normalizeWeekSchedule([{ week: '1-2', topicNote: 'Intro' }]).errors[0], /Week 1.*Orientation/);
  assert.match(normalizeWeekSchedule([{ week: '5-7', topicNote: 'Cross term' }]).errors[0], /Week 6.*PRELIM EXAMINATION/);
  assert.match(normalizeWeekSchedule([{ week: '12', topicNote: 'Midterm' }]).errors[0], /Week 12.*MIDTERM EXAMINATION/);
  assert.match(normalizeWeekSchedule([{ week: '7-11', topicNote: 'Too long' }]).errors[0], /at most 4 weeks/);
  assert.match(normalizeWeekSchedule([{ week: '3', topicNote: 'x'.repeat(MAX_TOPIC_NOTE_CHARS + 1) }]).errors[0], /too long/);
});

test('parseWeekNotes extracts week lines while keeping general guidance intact and flags overlaps', () => {
  const parsed = parseWeekNotes([
    'Use PHP 8 and emphasize debugging.',
    'Week 3-4: Installation, First Steps, PHP Operators',
    '- Wk 5: Data Types',
    'Weeks 13-14',
  ].join('\n'));
  assert.equal(parsed.entries.length, 3);
  assert.equal(parsed.generalNotes, 'Use PHP 8 and emphasize debugging.');
  assert.equal(parsed.normalized.ok, true);
  assert.equal(parsed.normalized.slots.find(s => s.week === '3-4').topicNote, 'Installation, First Steps, PHP Operators');
  assert.equal(parsed.normalized.slots.find(s => s.week === '5').topicNote, 'Data Types');
  assert.equal(parsed.normalized.slots.find(s => s.week === '13-14').span, 2);

  // Prose mentioning "in week 2" or a duration like "3 weeks of project work" should NOT be treated as a schedule line
  const prose = parseWeekNotes('In week 2 we should briefly review prerequisites.\n3 weeks of project work at the end. Use Java.');
  assert.equal(prose.entries.length, 0);
  assert.equal(prose.normalized.customized, false);

  // Natural range-first phrasing like "3-4 weeks this is the topic", "Week 7-8 Loops", and multi-clause sentences
  const natural = parseWeekNotes([
    '3-4 weeks Installation, First Steps, PHP Operators',
    'Week 7-8 Control Structures and Loops',
    '13-14 weeks',
  ].join('\n'));
  assert.equal(natural.entries.length, 3);
  assert.equal(natural.normalized.ok, true);
  assert.equal(natural.normalized.slots.find(s => s.week === '3-4').topicNote, 'Installation, First Steps, PHP Operators');
  assert.equal(natural.normalized.slots.find(s => s.week === '7-8').topicNote, 'Control Structures and Loops');
  assert.equal(natural.normalized.slots.find(s => s.week === '13-14').span, 2);

  // Single-line conversational multi-week sentence
  const inline = parseWeekNotes('Use hands-on labs. week 4-5 topic is java and week 7-8 is about database');
  assert.equal(inline.entries.length, 2);
  assert.equal(inline.generalNotes, 'Use hands-on labs');
  assert.equal(inline.normalized.ok, true);
  assert.equal(inline.normalized.slots.find(s => s.week === '4-5').topicNote, 'java');
  assert.equal(inline.normalized.slots.find(s => s.week === '4-5').span, 2);
  assert.equal(inline.normalized.slots.find(s => s.week === '7-8').topicNote, 'database');
  assert.equal(inline.normalized.slots.find(s => s.week === '7-8').span, 2);

  // Overlapping notes are caught
  const bad = parseWeekNotes('Week 3-4: PHP Operators\nWeek 4-5: Data Types');
  assert.equal(bad.entries.length, 2);
  assert.equal(bad.normalized.ok, false);
  assert.match(bad.normalized.errors[0], /Week 4 is assigned more than once/);
});

test('serializeSchedulePayload omits default schedules and chunkSlots balances covered weeks', () => {
  assert.deepEqual(serializeSchedulePayload(defaultSlots()), []);
  const norm = normalizeWeekSchedule([{ week: '3-4', topicNote: 'Operators' }, { week: '7-8', topicNote: 'Loops' }]);
  const payload = serializeSchedulePayload(norm.slots);
  assert.equal(payload.length, 12);
  const [c1, c2] = chunkSlots(norm.slots);
  assert.equal(c1.length + c2.length, norm.slots.length);
  const w1 = c1.reduce((s, x) => s + x.span, 0);
  const w2 = c2.reduce((s, x) => s + x.span, 0);
  assert.equal(w1 + w2, 14);
  assert.ok(Math.abs(w1 - w2) <= 2);
});
