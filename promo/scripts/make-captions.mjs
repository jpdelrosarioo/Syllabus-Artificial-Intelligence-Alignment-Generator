// Writes .srt caption files for upload (Facebook, X and YouTube accept them; Instagram generates its own) from the v2 voiceover's word
// timestamps (src/v2/vo.json): one for the full cut and one for the Reels teaser, whose times are remapped through the same segments the
// teaser composition plays (src/v2/cuts.mjs). Every spoken word is included, also over the hook and the end card.
// Usage: node scripts/make-captions.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { teaserSegments } from '../src/v2/cuts.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const vo = JSON.parse(fs.readFileSync(path.join(root, 'src', 'v2', 'vo.json'), 'utf8'));

// the same chunking as the on-screen captions: break at punctuation or after six words, never across script lines
function chunks(words) {
  const out = []; let cur = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    if (/[.,?]$/.test(w.text) || cur.length >= 6 || !next || next.line !== w.line) { out.push(cur); cur = []; }
  });
  return out;
}
const stamp = (s) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3600000); const m = Math.floor(ms / 60000) % 60; const sec = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};
function srt(words) {
  const cs = chunks(words);
  return cs.map((c, i) => {
    const start = c[0].start;
    const end = Math.min(c[c.length - 1].end + 0.4, cs[i + 1] ? cs[i + 1][0].start - 0.02 : Infinity);
    return `${i + 1}\n${stamp(start)} --> ${stamp(end)}\n${c.map((w) => w.text).join(' ')}\n`;
  }).join('\n');
}

const outDir = path.join(root, 'out', 'social');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'syllbase-full.en.srt'), srt(vo.words));

// teaser: keep the words inside each segment and move them to the segment's place in the teaser
const segs = teaserSegments(vo);
let offset = 0;
const teaserWords = [];
for (const [a, b] of segs) {
  for (const w of vo.words) if (w.start >= a && w.end <= b + 0.05) teaserWords.push({ ...w, start: w.start - a + offset, end: Math.min(w.end, b) - a + offset });
  offset += b - a;
}
fs.writeFileSync(path.join(outDir, 'syllbase-teaser.en.srt'), srt(teaserWords));
console.log('full:', chunks(vo.words).length, 'cues; teaser:', chunks(teaserWords).length, 'cues, words', teaserWords.map((w) => w.text).join(' '));
