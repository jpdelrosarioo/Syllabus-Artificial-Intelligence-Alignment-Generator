import shared from '../../shared/weekSchedule.cjs';

export const {
  TOTAL_WEEKS,
  ORIENTATION_WEEK,
  EXAM_WEEKS,
  EXAM_NAMES,
  LESSON_WEEKS,
  TERMS,
  MAX_SLOT_SPAN,
  MAX_TOPIC_NOTE_CHARS,
  MAX_SLOTS,
  formatWeekLabel,
  defaultSlots,
  termOfWeek,
  parseWeekRange,
  canMergeNext,
  mergeSlots,
  splitSlot,
  normalizeWeekSchedule,
  parseWeekNotes,
  serializeSchedulePayload,
  chunkSlots,
} = shared;
