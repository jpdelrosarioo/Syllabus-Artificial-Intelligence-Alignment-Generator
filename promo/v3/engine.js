import {
  DURATION, SCENES, cameraShake, clamp, easeInOutCubic, easeOutCubic,
  hash, lerp, norm, prog,
} from './motion.js';
import { renderBrand, renderBuilder, renderDashboard, renderGenerator, renderHook } from './scenes_part1.js';
import { renderBento, renderChecker, renderFinale, renderReview, renderStudentAndThemes } from './scenes_part2.js';

const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const fxCanvas = document.getElementById('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');
const scenesRoot = document.getElementById('scenes-root');
const hudRoot = document.getElementById('hud-root');
const vignetteEl = document.getElementById('vignette');

// Deterministic ambient floating particles
const PARTICLES = Array.from({ length: 48 }, (_, i) => ({
  x: hash(i * 11.3) * 1920,
  y: hash(i * 23.7) * 1080,
  r: 1.5 + hash(i * 31.1) * 3.8,
  vx: (hash(i * 41.9) - 0.5) * 18,
  vy: -8 - hash(i * 53.3) * 24,
  a: 0.14 + hash(i * 67.7) * 0.36,
}));

// Impact timestamps for camera micro-shake & shockwaves
const IMPACT_HITS = [0.00, 1.02, 1.52, 2.03, 5.08, 20.34, 36.36, 44.75, 50.85];
const FLASH_CUES = [
  { at: 5.08,  dur: 0.42, peak: 0.85, color: '#ffffff' },
  { at: 9.15,  dur: 0.30, peak: 0.55, color: '#e0f2fe' },
  { at: 20.34, dur: 0.34, peak: 0.60, color: '#38bdf8' },
  { at: 25.42, dur: 0.32, peak: 0.65, color: '#ffffff' },
  { at: 32.54, dur: 0.25, peak: 0.35, color: '#eff6ff' },
  { at: 50.85, dur: 0.48, peak: 0.88, color: '#ffffff' },
];
const SHOCKWAVES = [
  { at: 5.08,  dur: 0.85, maxR: 1050, color: 'rgba(96,165,250,' },
  { at: 5.22,  dur: 0.85, maxR: 880,  color: 'rgba(56,189,248,' },
  { at: 20.34, dur: 0.72, maxR: 920,  color: 'rgba(56,189,248,' },
  { at: 36.36, dur: 0.75, maxR: 780,  color: 'rgba(16,185,129,' },
  { at: 50.85, dur: 0.95, maxR: 1120, color: 'rgba(96,165,250,' },
  { at: 51.02, dur: 0.95, maxR: 920,  color: 'rgba(56,189,248,' },
];
const STREAKS = [0.02, 5.10, 14.24, 20.36, 25.44, 32.56, 44.76, 50.88];

// Compute darkness factor (0 = Editorial Light, 1 = Obsidian Dark) with smooth cross-grades
function darknessAt(t) {
  if (t < 8.85) return 1;
  if (t < 9.30) return 1 - easeInOutCubic(norm(t, 8.85, 9.30));
  if (t < 20.05) return 0;
  if (t < 20.48) return easeInOutCubic(norm(t, 20.05, 20.48));
  if (t < 25.18) return 1;
  if (t < 25.60) return 1 - easeInOutCubic(norm(t, 25.18, 25.60));
  // Keep Bento canvas crisp Light during the diagonal shutter wipe (44.75 - 45.35s)
  if (t < 45.36) return 0;
  return 1;
}

function drawBackground(t, dark) {
  const ctx = bgCtx;
  // Smooth color grade blend between Obsidian (#050914) and Editorial Geist Light (#f8fafc)
  const r = Math.round(lerp(248, 5, dark));
  const g = Math.round(lerp(250, 9, dark));
  const b = Math.round(lerp(252, 20, dark));
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 1920, 1080);

  // Volumetric Color-Graded Ambient Light Orbs (wide, velvety, zero banding)
  const blobs = [
    { x: 0.18 + Math.sin(t * 0.42) * 0.06, y: 0.16 + Math.cos(t * 0.35) * 0.05, rad: 1120, cDark: 'rgba(37,99,235,0.28)', cLight: 'rgba(37,99,235,0.09)' },
    { x: 0.84 + Math.cos(t * 0.36) * 0.05, y: 0.86 + Math.sin(t * 0.30) * 0.05, rad: 1080, cDark: 'rgba(29,78,216,0.24)', cLight: 'rgba(56,189,248,0.11)' },
    { x: 0.52 + Math.sin(t * 0.25 + 2) * 0.08, y: 0.46 + Math.cos(t * 0.28 + 1) * 0.06, rad: 960, cDark: 'rgba(56,189,248,0.12)', cLight: 'rgba(99,102,241,0.06)' },
  ];
  for (const bl of blobs) {
    const grd = ctx.createRadialGradient(bl.x * 1920, bl.y * 1080, 0, bl.x * 1920, bl.y * 1080, bl.rad);
    grd.addColorStop(0, dark > 0.5 ? bl.cDark : bl.cLight);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 1920, 1080);
  }

  // Subtle architectural grid with slow parallax drift
  const cell = 64;
  const ox = (t * 14) % cell;
  const oy = (t * 10) % cell;
  ctx.strokeStyle = dark > 0.5 ? `rgba(148,163,184,${(0.055 * dark).toFixed(3)})` : `rgba(15,23,42,${(0.042 * (1 - dark)).toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = -cell + ox; x < 1920; x += cell) {
    ctx.moveTo(x, 0); ctx.lineTo(x, 1080);
  }
  for (let y = -cell + oy; y < 1080; y += cell) {
    ctx.moveTo(0, y); ctx.lineTo(1920, y);
  }
  ctx.stroke();

  // Floating micro-bokeh dust particles (adds premium depth on dark acts)
  if (dark > 0.05) {
    for (const p of PARTICLES) {
      const px = ((p.x + p.vx * t) % 1920 + 1920) % 1920;
      const py = ((p.y + p.vy * t) % 1080 + 1080) % 1080;
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(125,211,252,${(p.a * dark).toFixed(3)})`;
      ctx.fill();
    }
  }
}

function drawOpticalFX(t) {
  const ctx = fxCtx;
  ctx.clearRect(0, 0, 1920, 1080);

  // Radial Shockwaves
  for (const sw of SHOCKWAVES) {
    const u = norm(t, sw.at, sw.at + sw.dur);
    if (u <= 0 || u >= 1) continue;
    const e = easeOutCubic(u);
    ctx.save();
    ctx.beginPath();
    ctx.arc(960, 540, 80 + e * sw.maxR, 0, Math.PI * 2);
    ctx.strokeStyle = `${sw.color}${((1 - e) * 0.65).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, 8 * (1 - e));
    ctx.stroke();
    ctx.restore();
  }

  // Diagonal Anamorphic Light Streaks
  for (const st of STREAKS) {
    const u = norm(t, st, st + 0.42);
    if (u <= 0 || u >= 1) continue;
    const e = easeInOutCubic(u);
    const cx = lerp(-360, 2280, e);
    ctx.save();
    ctx.translate(cx, 540);
    ctx.rotate(0.30);
    const grd = ctx.createLinearGradient(-220, 0, 220, 0);
    grd.addColorStop(0, 'rgba(56,189,248,0)');
    grd.addColorStop(0.5, `rgba(224,242,254,${(Math.sin(u * Math.PI) * 0.45).toFixed(3)})`);
    grd.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(-220, -900, 440, 1800);
    ctx.restore();
  }

  // Skewed Cobalt Ribbon Wipe on Scene 2 -> 3 whip-pan (14.08 - 14.48s)
  const wipeU = norm(t, 14.02, 14.48);
  if (wipeU > 0 && wipeU < 1) {
    const e = easeInOutCubic(wipeU);
    const panels = [
      { delay: 0.0, w: 340, color: '#38bdf8' },
      { delay: 0.06, w: 460, color: '#2563eb' },
      { delay: 0.12, w: 220, color: '#0f172a' },
    ];
    for (const pan of panels) {
      const pu = clamp((e - pan.delay) / (1 - pan.delay));
      const x = lerp(2150, -600, pu);
      ctx.save();
      ctx.transform(1, 0, -0.28, 1, x, 0);
      ctx.fillStyle = pan.color;
      ctx.fillRect(0, -100, pan.w, 1280);
      ctx.restore();
    }
  }

  // Luminous Cyan-Cobalt Prism Edge along Diagonal Optical Shutter Wipe (44.75 - 45.33s)
  const shU = norm(t, 44.75, 45.33);
  if (shU > 0 && shU < 1) {
    const e = easeInOutCubic(shU);
    const xTop = lerp(-0.25, 1.30, e) * 1920;
    const xBot = lerp(-0.60, 1.00, e) * 1920;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xTop, 0);
    ctx.lineTo(xBot, 1080);
    ctx.strokeStyle = 'rgba(56,189,248,0.85)';
    ctx.lineWidth = 6;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 32;
    ctx.stroke();
    ctx.restore();
  }

  // White / Cobalt Optical Flashes on Major Act Turns
  for (const fl of FLASH_CUES) {
    const dt = t - fl.at;
    if (dt < -0.04 || dt > fl.dur) continue;
    const o = dt < 0 ? lerp(0, fl.peak, (dt + 0.04) / 0.04) : fl.peak * Math.pow(1 - dt / fl.dur, 2.2);
    if (o > 0.005) {
      ctx.save();
      ctx.globalAlpha = clamp(o);
      ctx.fillStyle = fl.color;
      ctx.fillRect(0, 0, 1920, 1080);
      ctx.restore();
    }
  }
}

function renderHUD(t, dark) {
  // Show subtle corner brand & segmented progress bar during feature acts (9.15 - 50.85s)
  const show = prog(t, 9.25, 0.35) * (1 - prog(t, 50.45, 0.35));
  if (show <= 0.005) {
    hudRoot.innerHTML = '';
    return;
  }
  const active = SCENES.find((s) => t >= s.start && t < s.end) || SCENES[SCENES.length - 1];
  const featureScenes = SCENES.slice(2, 9); // 7 feature chapters
  const hudDark = dark > 0.5 || t >= 44.86;
  const inkCol = hudDark ? '#f8fafc' : '#0f172a';
  const accentCol = hudDark ? '#60a5fa' : '#2563eb';
  const mutCol = dark > 0.5 ? '#94a3b8' : '#64748b';

  hudRoot.innerHTML = `
    <div class="hud-brand" style="opacity:${(show * 0.94).toFixed(3)};">
      <img src="../public/cite-logo.png" />
      <span style="color:${inkCol};">Syll<span style="color:${accentCol};">Base</span></span>
    </div>
    <div class="hud-chapter" style="opacity:${(show * 0.9).toFixed(3)};color:${mutCol};">
      <span>${active.label}</span>
    </div>
    <div class="hud-progress-track" style="opacity:${(show * 0.9).toFixed(3)};">
      ${featureScenes.map((sc) => {
        const fill = clamp((t - sc.start) / (sc.end - sc.start));
        return `<div class="hud-seg"><i style="width:${(fill * 100).toFixed(2)}%;"></i></div>`;
      }).join('')}
    </div>
  `;
}

const RENDERERS = {
  hook: renderHook,
  brand: renderBrand,
  dashboard: renderDashboard,
  builder: renderBuilder,
  generator: renderGenerator,
  checker: renderChecker,
  review: renderReview,
  bento: renderBento,
  student: renderStudentAndThemes,
  finale: renderFinale,
};

window.PROMO_META = { duration: DURATION, scenes: SCENES };

window.renderAt = function renderAt(t) {
  const dark = darknessAt(t);
  drawBackground(t, dark);

  // Determine visible scene(s): include Bento underneath Student during its diagonal shutter wipe!
  const activeList = [];
  for (const sc of SCENES) {
    if (t >= sc.start && t < sc.end) {
      if (sc.id === 'student' && t < sc.start + 0.62) {
        activeList.push(SCENES.find((s) => s.id === 'bento'));
      }
      activeList.push(sc);
      break;
    }
  }
  if (!activeList.length) activeList.push(SCENES[SCENES.length - 1]);

  // Subtle camera micro-shake on major beat drops
  const sh = cameraShake(t, IMPACT_HITS, 10, 0.24);
  scenesRoot.style.transform = `translate(${sh.x.toFixed(2)}px, ${sh.y.toFixed(2)}px) rotate(${sh.r.toFixed(3)}deg)`;

  scenesRoot.innerHTML = activeList.map((sc) => RENDERERS[sc.id](t)).join('');
  renderHUD(t, dark);
  drawOpticalFX(t);

  // Subtle editorial vignette adapted to dark vs light acts
  vignetteEl.style.background = dark > 0.5
    ? 'radial-gradient(ellipse at center, transparent 52%, rgba(2,6,23,0.58) 100%)'
    : 'radial-gradient(ellipse at center, transparent 62%, rgba(15,23,42,0.09) 100%)';
};

// Render frame 0 on load for immediate preview
window.renderAt(0);
