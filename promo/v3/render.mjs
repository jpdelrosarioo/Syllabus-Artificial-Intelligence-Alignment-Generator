import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROMO_ROOT = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(__dirname, 'build');
const PREVIEW_DIR = path.join(BUILD_DIR, 'preview');
const FRAMES_DIR = path.join(BUILD_DIR, 'frames');
const OUT_DIR = path.join(PROMO_ROOT, 'out');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const abs = path.resolve(PROMO_ROOT, '.' + urlPath);
      if (!abs.startsWith(PROMO_ROOT) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(abs).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(abs).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d.toString(); });
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}:\n${err}`))));
  });
}

async function openStagePage(browser, baseUrl) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${baseUrl}/v3/stage.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  if (errors.length) throw new Error('Stage page errors:\n' + errors.join('\n'));
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp };
}

async function renderPreview(browser, baseUrl) {
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });
  const { ctx, page, cdp } = await openStagePage(browser, baseUrl);
  const shots = [
    ['00a-hook-chaos', 0.45],
    ['00b-hook-stats', 2.75],
    ['01-brand-roles', 7.35],
    ['02-dashboard', 12.60],
    ['03-builder-pdf', 18.25],
    ['04-ai-generator', 23.80],
    ['05-ai-checker', 30.80],
    ['06-review-chain', 37.20],
    ['07-bento-admin', 42.60],
    ['08a-shutter-wipe', 45.05],
    ['08b-student-themes', 49.40],
    ['09-finale-cta', 54.15],
  ];
  for (const [name, t] of shots) {
    await page.evaluate((sec) => window.renderAt(sec), t);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(PREVIEW_DIR, `${name}.png`), Buffer.from(data, 'base64'));
    console.log(`Captured ${name}.png @ ${t.toFixed(2)}s`);
  }
  await ctx.close();
}

async function renderFull(browser, baseUrl, fps, workerCount) {
  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  fs.mkdirSync(FRAMES_DIR, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Read exact duration from stage
  const probe = await openStagePage(browser, baseUrl);
  const duration = await probe.page.evaluate(() => window.PROMO_META.duration);
  await probe.ctx.close();

  const totalFrames = Math.round(duration * fps);
  console.log(`Rendering ${totalFrames} frames (${duration}s @ ${fps} fps, 1920x1080) across ${workerCount} Chrome workers...`);
  const t0 = Date.now();
  let done = 0;

  const workers = Array.from({ length: workerCount }, (_, wIdx) => (async () => {
    const { ctx, page, cdp } = await openStagePage(browser, baseUrl);
    for (let f = wIdx; f < totalFrames; f += workerCount) {
      const sec = f / fps;
      await page.evaluate((s) => window.renderAt(s), sec);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
      const fname = path.join(FRAMES_DIR, `f_${String(f).padStart(6, '0')}.jpg`);
      fs.writeFileSync(fname, Buffer.from(data, 'base64'));
      done++;
      if (done % 180 === 0 || done === totalFrames) {
        const el = (Date.now() - t0) / 1000;
        const pct = ((done / totalFrames) * 100).toFixed(1);
        const eta = ((el / done) * (totalFrames - done)).toFixed(0);
        console.log(`  [${pct}%] ${done}/${totalFrames} frames (${(done / el).toFixed(1)} fps, ETA ${eta}s)`);
      }
    }
    await ctx.close();
  })());

  await Promise.all(workers);
  console.log(`All frames rendered in ${((Date.now() - t0) / 1000).toFixed(1)}s. Encoding color-graded 1080p MP4...`);

  const audioPath = path.join(BUILD_DIR, 'master_audio.m4a');
  const outMp4 = path.join(OUT_DIR, 'SyllBase-Promo-1080p.mp4');

  // Cinema Rec.709 color-grade + subtle micro-contrast sharpening + faststart for web/social
  await runFfmpeg([
    '-y', '-loglevel', 'error',
    '-framerate', String(fps),
    '-i', path.join(FRAMES_DIR, 'f_%06d.jpg'),
    '-i', audioPath,
    '-vf', 'eq=contrast=1.035:saturation=1.07:gamma=1.005,unsharp=3:3:0.30:3:3:0.0,format=yuv420p',
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level:v', '4.2',
    '-crf', '16',
    '-preset', 'medium',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-c:a', 'copy',
    '-movflags', '+faststart',
    '-shortest',
    outMp4,
  ]);

  const sizeMb = (fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2);
  console.log(`DONE! Saved ${outMp4} (${sizeMb} MB)`);
}

const args = process.argv.slice(2);
const isPreview = args.includes('--preview');
const fpsArg = args.includes('--fps') ? Number(args[args.indexOf('--fps') + 1]) : 60;
const workersArg = args.includes('--workers') ? Number(args[args.indexOf('--workers') + 1]) : 4;

const { server, baseUrl } = await startServer();
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
});

try {
  if (isPreview) {
    await renderPreview(browser, baseUrl);
  } else {
    await renderFull(browser, baseUrl, fpsArg, workersArg);
  }
} finally {
  await browser.close();
  server.close();
}
