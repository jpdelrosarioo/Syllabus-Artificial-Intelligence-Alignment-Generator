// Joins the ElevenLabs voiceover clips (one per line of src/script.js, saved as recording/vo/<id>.mp3) into
// public/voiceover.mp3 with a short pause between lines, measures every clip with ffprobe, and writes the exact
// start/end of each line to src/voTimings.json so the Remotion cuts land on the words.
// Usage: node scripts/assemble-voiceover.cjs [pauseSeconds=0.2] [leadSeconds=0.25]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const VO = path.join(ROOT, 'recording', 'vo');
const PAUSE = Number(process.argv[2] ?? 0.2);
const LEAD = Number(process.argv[3] ?? 0.25);

const src = fs.readFileSync(path.join(ROOT, 'src', 'script.js'), 'utf8');
const ids = [...src.matchAll(/id: '([^']+)'/g)].map((m) => m[1]);
const probe = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());

const lines = [];
const inputs = [];
const parts = [];
let t = LEAD;
parts.push(`aevalsrc=0:d=${LEAD}:s=44100:c=mono[s0]`);
let chain = '[s0]';
ids.forEach((id, i) => {
  const file = path.join(VO, `${id}.mp3`);
  if (!fs.existsSync(file)) throw new Error(`missing ${file}`);
  const d = probe(file);
  lines.push({ id, start: Number(t.toFixed(3)), end: Number((t + d).toFixed(3)) });
  t += d;
  inputs.push('-i', file);
  parts.push(`[${i}:a]aresample=44100,aformat=channel_layouts=mono[a${i}]`);
  chain += `[a${i}]`;
  if (i < ids.length - 1) { parts.push(`aevalsrc=0:d=${PAUSE}:s=44100:c=mono[p${i}]`); chain += `[p${i}]`; t += PAUSE; }
});
const n = (chain.match(/\[/g) || []).length;
parts.push(`${chain}concat=n=${n}:v=0:a=1,loudnorm=I=-16:TP=-1.5:LRA=11[out]`);

const out = path.join(ROOT, 'public', 'voiceover.mp3');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', parts.join(';'), '-map', '[out]', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', out], { stdio: 'inherit' });
const duration = probe(out);
fs.writeFileSync(path.join(ROOT, 'src', 'voTimings.json'), JSON.stringify({ provisional: false, duration, lines }, null, 2) + '\n');
console.log({ duration, lines });
