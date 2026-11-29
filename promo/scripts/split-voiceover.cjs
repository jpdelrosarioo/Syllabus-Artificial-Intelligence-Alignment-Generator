// Cuts the single ElevenLabs take (recording/vo/full.mp3) into one clip per script line, at the sentence pauses
// that ffmpeg silencedetect found in this take, and speeds each clip up (pitch kept) so the promo stays under 45 s.
// Then run assemble-voiceover.cjs to build public/voiceover.mp3 and src/voTimings.json.
const path = require('path');
const { execFileSync } = require('child_process');

const VO = path.join(__dirname, '..', 'recording', 'vo');
const TEMPO = 1.15;
// Cut on the input side, from a WAV decode: output-side -ss/-to would count the sped-up timeline.
if (!require('fs').existsSync(path.join(VO, 'full.wav'))) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(VO, 'full.mp3'), '-c:a', 'pcm_s16le', path.join(VO, 'full.wav')]);
// [start, end] of each spoken line in full.mp3 (silence_end before it, silence_start after it).
const CUTS = {
  intro: [0, 4.766], dashboard: [5.350, 10.222], builder: [10.637, 16.430], checker: [16.865, 24.299],
  review: [24.709, 30.095], curriculum: [30.570, 35.654], repository: [36.021, 39.210],
  insights: [39.585, 44.957], outro: [45.397, 48.293],
};
for (const [id, [a, b]] of Object.entries(CUTS)) {
  const from = Math.max(0, a - 0.04);
  const to = b + 0.08;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', from.toFixed(3), '-to', to.toFixed(3), '-i', path.join(VO, 'full.wav'),
    '-af', `atempo=${TEMPO},afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse`, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', path.join(VO, `${id}.mp3`)]);
}
// Lines recorded later as separate ElevenLabs takes (same voice and model): leading and trailing silence trimmed, same tempo.
const SEPARATE = { generator: 'generator-raw.mp3' };
for (const [id, file] of Object.entries(SEPARATE)) {
  const trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(VO, file),
    '-af', trim + ',areverse,' + trim + ',areverse,atempo=' + TEMPO + ',afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse', '-ar', '44100', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '192k', path.join(VO, id + '.mp3')]);
}
console.log('split', Object.keys(CUTS).length, 'clips +', Object.keys(SEPARATE).length, 'separate at tempo', TEMPO);
