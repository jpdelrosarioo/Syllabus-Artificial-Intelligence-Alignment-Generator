// Voiceover for the v2 cut. Input: one ElevenLabs take (recording/vo2/full.mp3) and its ElevenLabs Scribe word timestamps
// (recording/vo2/words.json). Each script line is cut from the take by its own words, sped up (pitch kept), and joined with a short pause;
// every word's time is moved onto the new timeline, which the captions and the scene cuts read (src/v2/vo.json).
// Output: public/voiceover-v2.mp3 and src/v2/vo.json. Usage: node scripts/build-voiceover-v2.cjs
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'recording', 'vo2');
const TEMPO = 1.1;
const PAUSE = 0.22; // between lines
const LEAD = 0.05; // silence before the first word: the hook has to land in the first second on social feeds
const PAD_IN = 0.05;
const PAD_OUT = 0.12;

// The script, one beat per line, by the first word of each line in the take (the take reads the lines in this order).
const LINES = [
  ['hook', 'Eighteen'], ['brand', 'One'], ['build', 'Faculty'], ['check', 'The'], ['generate', 'Starting'],
  ['approve', 'Then'], ['prove', 'Every'], ['cta', 'In'],
];

const raw = require(path.join(DIR, 'words.json'));
const words = (Array.isArray(raw) ? raw : raw.words).filter((w) => w.type === 'word');
const starts = [];
let from = 0;
for (const [, first] of LINES) {
  const i = words.findIndex((w, k) => k >= from && w.text.replace(/\W/g, '') === first);
  if (i < 0) throw new Error('line start not found: ' + first);
  starts.push(i); from = i + 1;
}

const probe = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());
const wav = path.join(DIR, 'full.wav');
if (!fs.existsSync(wav)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(DIR, 'full.mp3'), '-c:a', 'pcm_s16le', wav]);

const out = { tempo: TEMPO, lines: [], words: [] };
let t = LEAD;
const clips = [];
LINES.forEach(([id], n) => {
  const lw = words.slice(starts[n], n + 1 < LINES.length ? starts[n + 1] : words.length);
  const a = Math.max(0, lw[0].start - PAD_IN);
  const b = lw[lw.length - 1].end + PAD_OUT;
  const clip = path.join(DIR, `${id}.wav`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', a.toFixed(3), '-to', b.toFixed(3), '-i', wav,
    '-af', `atempo=${TEMPO},afade=t=in:d=0.02,areverse,afade=t=in:d=0.05,areverse`, '-ar', '44100', '-ac', '1', clip]);
  const d = probe(clip);
  out.lines.push({ id, start: +t.toFixed(3), end: +(t + d).toFixed(3), text: lw.map((w) => w.text).join(' ') });
  for (const w of lw) out.words.push({ line: id, text: w.text, start: +(t + (w.start - a) / TEMPO).toFixed(3), end: +(t + (w.end - a) / TEMPO).toFixed(3) });
  clips.push(clip);
  t += d + (n + 1 < LINES.length ? PAUSE : 0);
});

// join: lead silence, clip, pause, clip ... then loudness to -16 LUFS
const inputs = clips.flatMap((c) => ['-i', c]);
const parts = [`aevalsrc=0:d=${LEAD}:s=44100:c=mono[s]`];
let chain = '[s]';
clips.forEach((_, i) => {
  parts.push(`[${i}:a]aformat=channel_layouts=mono[a${i}]`); chain += `[a${i}]`;
  if (i + 1 < clips.length) { parts.push(`aevalsrc=0:d=${PAUSE}:s=44100:c=mono[p${i}]`); chain += `[p${i}]`; }
});
parts.push(`${chain}concat=n=${(chain.match(/\[/g) || []).length}:v=0:a=1,loudnorm=I=-16:TP=-1.5:LRA=11[o]`);
const mp3 = path.join(ROOT, 'public', 'voiceover-v2.mp3');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', parts.join(';'), '-map', '[o]', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', mp3]);
out.duration = probe(mp3);
fs.mkdirSync(path.join(ROOT, 'src', 'v2'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'src', 'v2', 'vo.json'), JSON.stringify(out, null, 1) + '\n');
console.log('duration', out.duration);
for (const l of out.lines) console.log(l.id.padEnd(9), l.start.toFixed(2), l.end.toFixed(2), l.text);
