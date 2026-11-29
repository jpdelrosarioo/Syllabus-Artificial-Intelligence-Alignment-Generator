// Lightweight Word-style text-formatting helpers for plain-text markup fields
// (`**bold**`, `*italic*`, `__underline__`, and `- ` bullets).

const isExactOuter = (value, s, e, marker) => {
  const len = marker.length;
  if (s < len || e + len > value.length) return false;
  if (value.slice(s - len, s) !== marker || value.slice(e, e + len) !== marker) return false;
  if (marker === '*') {
    // Do not mistake **bold** for single-* italic unless it's ***both*** (3+ asterisks).
    const before2 = s >= 2 && value.slice(s - 2, s) === '**';
    const after2 = e + 2 <= value.length && value.slice(e, e + 2) === '**';
    const before3 = s >= 3 && value.slice(s - 3, s) === '***';
    const after3 = e + 3 <= value.length && value.slice(e, e + 3) === '***';
    if ((before2 && !before3) || (after2 && !after3)) return false;
  }
  return true;
};

const isExactInner = (sel, marker) => {
  const len = marker.length;
  if (sel.length < len * 2 + 1) return false;
  if (!sel.startsWith(marker) || !sel.endsWith(marker)) return false;
  if (marker === '*') {
    if ((sel.startsWith('**') && !sel.startsWith('***')) || (sel.endsWith('**') && !sel.endsWith('***'))) return false;
  }
  return true;
};

export function toggleWrap(value, start = 0, end = 0, marker = '**') {
  const text = String(value ?? '');
  let s = Math.max(0, Math.min(Number(start) || 0, text.length));
  let e = Math.max(s, Math.min(Number(end) || 0, text.length));
  const len = marker.length;

  // Empty caret directly inside empty markers: `**|**` -> remove markers.
  if (s === e && isExactOuter(text, s, e, marker)) {
    return {
      value: text.slice(0, s - len) + text.slice(e + len),
      selectionStart: s - len,
      selectionEnd: s - len,
    };
  }

  // Collapsed caret: expand to surrounding word if inside one; else insert empty marker pair.
  if (s === e) {
    const isWordChar = (ch) => /[A-Za-z0-9\u00C0-\u024F:-]/.test(ch || '');
    if (isWordChar(text[s - 1]) || isWordChar(text[s])) {
      while (s > 0 && isWordChar(text[s - 1])) s--;
      while (e < text.length && isWordChar(text[e])) e++;
    } else {
      return {
        value: text.slice(0, s) + marker + marker + text.slice(s),
        selectionStart: s + len,
        selectionEnd: s + len,
      };
    }
  }

  // Trim boundary whitespace from the selection so markers sit tightly on text.
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  if (s === e) {
    return {
      value: text.slice(0, s) + marker + marker + text.slice(s),
      selectionStart: s + len,
      selectionEnd: s + len,
    };
  }

  // Unwrap if already wrapped right outside or inside the selection.
  if (isExactOuter(text, s, e, marker)) {
    return {
      value: text.slice(0, s - len) + text.slice(s, e) + text.slice(e + len),
      selectionStart: s - len,
      selectionEnd: e - len,
    };
  }
  const sel = text.slice(s, e);
  if (isExactInner(sel, marker)) {
    const inner = sel.slice(len, sel.length - len);
    return {
      value: text.slice(0, s) + inner + text.slice(e),
      selectionStart: s,
      selectionEnd: s + inner.length,
    };
  }

  return {
    value: text.slice(0, s) + marker + sel + marker + text.slice(e),
    selectionStart: s + len,
    selectionEnd: e + len,
  };
}

export function toggleBullet(value, start = 0, end = 0) {
  const text = String(value ?? '');
  const s = Math.max(0, Math.min(Number(start) || 0, text.length));
  const e = Math.max(s, Math.min(Number(end) || 0, text.length));
  const blockStart = text.lastIndexOf('\n', Math.max(0, s - 1)) + 1;
  const lineEndIdx = text.indexOf('\n', e);
  const blockEnd = lineEndIdx === -1 ? text.length : lineEndIdx;
  const block = text.slice(blockStart, blockEnd);
  const rows = block.split('\n');
  const BULLET_PREFIX = /^(\s*)(?:[-•*]\s+)/;
  const targetRows = rows.filter((r) => r.trim().length > 0);
  const allBulleted = targetRows.length > 0 && targetRows.every((r) => BULLET_PREFIX.test(r));

  let firstDelta = 0;
  let totalDelta = 0;
  const nextRows = rows.map((line, i) => {
    if (allBulleted) {
      const m = BULLET_PREFIX.exec(line);
      if (!m) return line;
      const removed = m[0].length - m[1].length;
      if (i === 0) firstDelta = -removed;
      totalDelta -= removed;
      return m[1] + line.slice(m[0].length);
    }
    if (!line.trim() && rows.length > 1) return line;
    if (BULLET_PREFIX.test(line)) return line;
    if (i === 0) firstDelta = 2;
    totalDelta += 2;
    return '- ' + line;
  });

  const nextBlock = nextRows.join('\n');
  return {
    value: text.slice(0, blockStart) + nextBlock + text.slice(blockEnd),
    selectionStart: s === e ? Math.max(blockStart, s + totalDelta) : Math.max(blockStart, s + firstDelta),
    selectionEnd: Math.max(blockStart, e + totalDelta),
  };
}
