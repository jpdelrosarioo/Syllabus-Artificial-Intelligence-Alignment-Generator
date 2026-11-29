// Turns the screencast frames of the real app (promo/recording/frames, written by frame-receiver.cjs) into
// public/app-demo.mp4 at a constant 30 fps: output frame k shows the last frame Chrome had painted by k/30 s.
// Writes the segment markers (seconds into app-demo.mp4) to src/demoMarks.json for the Remotion timeline.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const FPS = 30;
const ROOT = path.join(__dirname, '..');
const REC = path.join(ROOT, 'recording');
const frames = JSON.parse(fs.readFileSync(path.join(REC, 'frames.json'), 'utf8'))
  .map((f) => ({ ...f })).sort((a, b) => a.n - b.n);
const { firstTs, marks } = JSON.parse(fs.readFileSync(path.join(REC, 'marks.json'), 'utf8'));
for (let i = 1; i < frames.length; i++) if (frames[i].t < frames[i - 1].t) frames[i].t = frames[i - 1].t;
const total = marks.find((m) => m.id === 'end').wall + 0.3 - firstTs;
const count = Math.round(total * FPS);

const ff = spawn('ffmpeg', [
  '-y', '-loglevel', 'error', '-framerate', String(FPS), '-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-',
  '-vf', 'scale=1920:1080:flags=lanczos,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-r', String(FPS), '-g', String(FPS), '-bf', '0', // keyframe every second, no B-frames: Remotion seeks it frame-accurately
  '-movflags', '+faststart',
  path.join(ROOT, 'public', 'app-demo.mp4'),
], { stdio: ['pipe', 'inherit', 'inherit'] });

(async () => {
  let j = 0;
  const cache = new Map();
  for (let k = 0; k < count; k++) {
    const t = firstTs + k / FPS;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    const name = frames[j].name;
    if (!cache.has(name)) { cache.clear(); cache.set(name, fs.readFileSync(path.join(REC, 'frames', name))); }
    if (!ff.stdin.write(cache.get(name))) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
})();

ff.on('close', (code) => {
  if (code) process.exit(code);
  const out = {};
  for (const m of marks) out[m.id] = Number((m.wall - firstTs).toFixed(3));
  fs.writeFileSync(path.join(ROOT, 'src', 'demoMarks.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(count, 'frames', out);
});
