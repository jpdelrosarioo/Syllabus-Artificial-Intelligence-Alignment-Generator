// SyllBase Promo V4 — 50-Second 6-Scene Strict-Reference 3D Motion Graphics Engine
// Strictly renders ONLY the authentic 1920x1080 SyllBase reference screenshots from ./refs/
// Zero invented UI, icons, layouts, or text — 100% pixel fidelity in 3D obsidian/neon space.

export const DURATION = 50.0;

const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const fxCanvas = document.getElementById('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');
const world = document.getElementById('world');

// ---------- Math, Easing & Fluid 60fps Spring Physics ----------
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const norm = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeInCubic = (x) => x * x * x;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const easeInOutQuint = (x) => (x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2);
const prog = (t, s, d, ease = easeOutCubic) => ease(norm(t, s, s + d));

function spring(t, t0, stiffness = 230, damping = 18, mass = 1) {
  const dt = t - t0;
  if (dt <= 0) return 0;
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * dt) * (Math.cos(wd * dt) + (zeta * w0 / wd) * Math.sin(wd * dt));
  }
  return 1 - Math.exp(-w0 * dt) * (1 + w0 * dt);
}

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function cameraShake(t, hits, amp = 10, decay = 0.24) {
  let x = 0, y = 0, r = 0;
  const step = Math.floor(t * 60);
  for (let i = 0; i < hits.length; i++) {
    const dt = t - hits[i];
    if (dt < 0 || dt > decay) continue;
    const k = Math.pow(1 - dt / decay, 2.2);
    x += (hash(step * 1.7 + i * 19) - 0.5) * 2 * amp * k;
    y += (hash(step * 2.3 + i * 31) - 0.5) * 1.4 * amp * k;
    r += (hash(step * 3.1 + i * 47) - 0.5) * 0.65 * k;
  }
  return { x, y, r };
}

// ---------- Deterministic Neon Particle System (Scene 1 Shatter -> Materialize) ----------
const SHATTER_PARTICLES = Array.from({ length: 280 }, (_, i) => {
  const sx = 320 + hash(i * 3.1) * 1280;
  const sy = 445 + hash(i * 5.7) * 190;
  const angle = hash(i * 7.3) * Math.PI * 2;
  const speed = 180 + hash(i * 11.9) * 680;
  // Target perimeter & interior of floating 3D device
  const tx = 410 + hash(i * 13.7) * 1100;
  const ty = 220 + hash(i * 17.1) * 640;
  const isCyan = hash(i * 23.3) > 0.45;
  return {
    sx, sy,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    tx, ty,
    r: 1.6 + hash(i * 29.9) * 4.4,
    color: isCyan ? '#00f0ff' : '#a855f7',
    glow: isCyan ? 'rgba(0,240,255,0.85)' : 'rgba(168,85,247,0.85)',
  };
});

const AMBIENT_DUST = Array.from({ length: 56 }, (_, i) => ({
  x: hash(i * 13.1) * 1920,
  y: hash(i * 19.7) * 1080,
  r: 1.2 + hash(i * 37.3) * 2.8,
  vx: (hash(i * 41.1) - 0.5) * 22,
  vy: -10 - hash(i * 53.9) * 20,
  cyan: i % 2 === 0,
  a: 0.14 + hash(i * 61.7) * 0.34,
}));

// ---------- Reference Images (100% Real SyllBase 1920x1080 Captures) ----------
const REFS = {
  dashboard:  './refs/01_dashboard.png',
  builder:    './refs/02_builder.png',
  checker:    './refs/03_checker.png',
  curriculum: './refs/05_curriculum.png',
  repository: './refs/06_repository.png',
  compliance: './refs/07_compliance.png',
  analytics:  './refs/08_analytics.png',
  reports:    './refs/09_reports.png',
  logo:       '../public/cite-logo.png',
};

// Preload all authentic reference PNGs as in-memory Blob URLs so newly mounted <img> tags paint instantaneously on frame 0
window.__READY = Promise.all(
  Object.entries(REFS).map(async ([k, src]) => {
    const resp = await fetch(src);
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    REFS[k] = url;
    await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => img.decode().then(res).catch(res);
      img.onerror = () => rej(new Error('Failed to load reference: ' + src));
      img.src = url;
    });
  })
);

// ---------- Helper: Exact Pixel Slice from a 1920x1080 Real Screenshot ----------
// Preserves 100% exact pixels, typography, icons, borders, and layout from the source PNG.
function sliceHTML(src, box, scale, zPx, extraStyle = '') {
  const x = box.x * scale;
  const y = box.y * scale;
  const w = box.w * scale;
  const h = box.h * scale;
  const fullW = 1920 * scale;
  const fullH = 1080 * scale;
  return `
    <div class="ui-slice" style="
      left:${x.toFixed(2)}px;
      top:${y.toFixed(2)}px;
      width:${w.toFixed(2)}px;
      height:${h.toFixed(2)}px;
      background-image:url('${src}');
      background-size:${fullW.toFixed(2)}px ${fullH.toFixed(2)}px;
      background-position:${(-x).toFixed(2)}px ${(-y).toFixed(2)}px;
      transform:translateZ(${zPx.toFixed(2)}px);
      ${extraStyle}
    "></div>`;
}

// ---------- Obsidian (#050505) Atmospheric Background & Volumetric Neon Rim Lighting ----------
function drawObsidianBg(t) {
  const ctx = bgCtx;
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, 1920, 1080);

  // Volumetric Cyan (top-left) & Violet (bottom-right) atmospheric neon clouds
  const cx1 = 0.22 + Math.sin(t * 0.45) * 0.07;
  const cy1 = 0.24 + Math.cos(t * 0.35) * 0.06;
  const g1 = ctx.createRadialGradient(cx1 * 1920, cy1 * 1080, 0, cx1 * 1920, cy1 * 1080, 920);
  g1.addColorStop(0, 'rgba(0, 240, 255, 0.17)');
  g1.addColorStop(0.45, 'rgba(0, 140, 255, 0.07)');
  g1.addColorStop(1, 'rgba(5, 5, 5, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, 1920, 1080);

  const cx2 = 0.80 + Math.cos(t * 0.38) * 0.07;
  const cy2 = 0.78 + Math.sin(t * 0.32) * 0.06;
  const g2 = ctx.createRadialGradient(cx2 * 1920, cy2 * 1080, 0, cx2 * 1920, cy2 * 1080, 960);
  g2.addColorStop(0, 'rgba(139, 92, 246, 0.20)');
  g2.addColorStop(0.48, 'rgba(124, 58, 237, 0.08)');
  g2.addColorStop(1, 'rgba(5, 5, 5, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, 1920, 1080);

  // Dark Architectural Grid (crisp hairline perspective grid on obsidian)
  const cell = 64;
  const ox = (t * 18) % cell;
  const oy = (t * 12) % cell;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = -cell + ox; x < 1920; x += cell) { ctx.moveTo(x, 0); ctx.lineTo(x, 1080); }
  for (let y = -cell + oy; y < 1080; y += cell) { ctx.moveTo(0, y); ctx.lineTo(1920, y); }
  ctx.stroke();

  // Radial vignette mask fade on grid edges
  const gridFade = ctx.createRadialGradient(960, 540, 260, 960, 540, 1080);
  gridFade.addColorStop(0, 'rgba(5,5,5,0)');
  gridFade.addColorStop(1, 'rgba(5,5,5,0.78)');
  ctx.fillStyle = gridFade;
  ctx.fillRect(0, 0, 1920, 1080);
  ctx.restore();

  // Scene 6 Volumetric Rotating Neon Light Rays (soft feathered cinema shafts) behind exact SyllBase Logo
  if (t >= 42.95) {
    const rayIn = prog(t, 43.25, 0.9, easeOutCubic);
    ctx.save();
    ctx.translate(960, 445);
    ctx.filter = 'blur(26px)';
    const rot = (t - 43.0) * 0.14;
    for (let i = 0; i < 12; i++) {
      const a = rot + (i / 12) * Math.PI * 2;
      const isCyan = i % 2 === 0;
      const len = 840 + Math.sin(t * 2.1 + i) * 90;
      const spread = 0.085;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, len, a - spread, a + spread);
      ctx.closePath();
      const rg = ctx.createRadialGradient(0, 0, 20, 0, 0, len);
      rg.addColorStop(0, isCyan ? `rgba(0,240,255,${(0.28 * rayIn).toFixed(3)})` : `rgba(168,85,247,${(0.28 * rayIn).toFixed(3)})`);
      rg.addColorStop(0.55, isCyan ? `rgba(0,240,255,${(0.07 * rayIn).toFixed(3)})` : `rgba(139,92,246,${(0.07 * rayIn).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(5,5,5,0)');
      ctx.fillStyle = rg;
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle floating neon micro-dust
  for (const d of AMBIENT_DUST) {
    const px = ((d.x + d.vx * t) % 1920 + 1920) % 1920;
    const py = ((d.y + d.vy * t) % 1080 + 1080) % 1080;
    ctx.beginPath();
    ctx.arc(px, py, d.r, 0, Math.PI * 2);
    ctx.fillStyle = d.cyan ? `rgba(0,240,255,${d.a.toFixed(3)})` : `rgba(168,85,247,${d.a.toFixed(3)})`;
    ctx.fill();
  }
}

// ---------- SCENE 1: THE HOOK & APP REVEAL (0:00 - 0:08) ----------
function renderScene1(t) {
  // 0.00 - 2.15s: "BUILT FOR SPEED" slams onto obsidian grid
  // 2.15 - 3.60s: Shatters into glowing cyan/violet particles (drawn on fxCanvas)
  // 3.05 - 7.55s: Floating 3D bezel-less device materializes from particles in smooth isometric tilt -> exact SyllBase home screen
  // 7.55 - 8.00s: Fast snap-zoom into the interface

  const slam = spring(t, 0.04, 280, 16, 0.65);
  const shatterAt = 2.15;
  const textGone = t >= shatterAt + 0.08;
  const rgbSplit = Math.max(0, (1 - norm(t, 0.04, 0.28)) * 22) + (t >= shatterAt - 0.06 && t < shatterAt + 0.08 ? 28 : 0);

  const devIn = prog(t, 3.05, 1.05, easeOutExpo);
  const snapZoom = prog(t, 7.52, 0.48, easeInCubic);

  // Smooth 3D isometric rotation revealing the exact SyllBase home screen
  const orbitP = norm(t, 3.05, 7.55);
  const rotY = lerp(-28, -9, easeOutCubic(orbitP)) + snapZoom * 9;
  const rotX = lerp(22, 7, easeOutCubic(orbitP)) - snapZoom * 7;
  const rotZ = lerp(-4, 0, easeOutCubic(orbitP));
  const sc = lerp(0.56, 1.0, devIn) * (1 + snapZoom * 1.45);
  const glareX = lerp(-40, 130, orbitP);

  const textHTML = !textGone ? `
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;opacity:${clamp(slam * 1.8).toFixed(3)};transform:scale(${(1.42 - 0.42 * clamp(slam)).toFixed(3)});filter:blur(${((1 - clamp(slam)) * 18).toFixed(1)}px);">
      <div class="k-tag" style="opacity:${prog(t, 0.25, 0.35).toFixed(3)};"><i></i>SYLLBASE · NEXT-GEN ACADEMIC ENGINE<i></i></div>
      <div style="font-size:158px;font-weight:900;letter-spacing:-0.055em;line-height:0.92;color:#ffffff;text-transform:uppercase;text-shadow:${(-rgbSplit).toFixed(1)}px 0 0 rgba(0,240,255,0.85), ${rgbSplit.toFixed(1)}px 0 0 rgba(168,85,247,0.85), 0 0 80px rgba(0,240,255,0.28);">
        BUILT FOR <span style="background:linear-gradient(90deg,#00f0ff,#60a5fa,#a855f7);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">SPEED</span>
      </div>
    </div>` : '';

  const devW = 1320;
  const devH = Math.round(devW * 1080 / 1920); // 743px exact 16:9

  const deviceHTML = devIn > 0.005 ? `
    <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;perspective:2200px;opacity:${(clamp(devIn * 1.6) * (1 - snapZoom * 0.88)).toFixed(3)};filter:${snapZoom > 0.02 ? `blur(${(snapZoom * 16).toFixed(1)}px)` : 'none'};">
      <div class="device-3d" style="width:${devW}px;height:${devH}px;transform:rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale(${sc.toFixed(3)});">
        <div class="device-screen">
          <img class="ref-img" src="${REFS.dashboard}" />
          <div class="glass-glare" style="background:linear-gradient(112deg, transparent ${glareX - 24}%, rgba(255,255,255,0.16) ${glareX}%, transparent ${glareX + 24}%);"></div>
        </div>
      </div>
    </div>` : '';

  return textHTML + deviceHTML;
}

// ---------- SCENE 2: CORE DASHBOARD / MAIN VIEW (0:08 - 0:17) ----------
function renderScene2(t) {
  // Rapid whip-pan IN (8.00 - 8.45s) -> Z-space real card elevation -> Glowing neon pulse taps real "+ New Syllabus" button -> Match-cut slide OUT (16.62 - 17.00s)
  const s0 = 8.0, s1 = 17.0;
  const enter = spring(t, s0, 220, 19, 0.8);
  const exit = prog(t, s1 - 0.36, 0.36, easeInCubic);

  const devW = 1230;
  const scale = devW / 1920;
  const devH = Math.round(1080 * scale);

  // Camera glides smoothly right -> subtle focus tilt toward top-right button when tapped (never crowding left text)
  const tapFocus = prog(t, 12.6, 0.65, easeInOutCubic) * (1 - prog(t, 15.2, 0.85, easeInOutCubic));
  const whipX = (1 - clamp(enter)) * 820 - exit * 960;
  const rotY = lerp(-15, -8, norm(t, s0, s1)) + tapFocus * 4;
  const rotX = lerp(9, 4, norm(t, s0, s1)) - tapFocus * 2;
  const zoom = 1 + tapFocus * 0.05;
  const blur = (1 - clamp(enter)) * 18 + exit * 20;

  // Exact real pixel boxes on 01_dashboard.png that elevate smoothly in Z-space (ZERO layout alteration!)
  const cards = [
    { x: 274, y: 145, w: 1620, h: 103, start: 9.20,  zMax: 44, col: 'rgba(0,240,255,0.42)' }, // 6 KPI cards row
    { x: 274, y: 258, w: 686,  h: 442, start: 9.75,  zMax: 58, col: 'rgba(0,240,255,0.45)' }, // Upcoming Deadlines
    { x: 974, y: 258, w: 506,  h: 442, start: 10.10, zMax: 70, col: 'rgba(168,85,247,0.48)' }, // Time Management 1h 55m
    { x: 1494,y: 258, w: 400,  h: 442, start: 10.45, zMax: 54, col: 'rgba(0,240,255,0.45)' }, // Quick Actions
    { x: 830, y: 712, w: 520,  h: 354, start: 10.85, zMax: 64, col: 'rgba(168,85,247,0.48)' }, // Quality Snapshot 100s
    { x: 1364,y: 712, w: 530,  h: 354, start: 11.15, zMax: 50, col: 'rgba(0,240,255,0.42)' }, // Recent Activity
  ];

  // Smooth settle down slightly before button tap so tap is hero focus
  const settleDown = 1 - prog(t, 12.6, 0.6, easeInOutCubic) * 0.55;

  const elevatedSlices = cards.map((c) => {
    const p = spring(t, c.start, 210, 17, 0.85);
    const z = clamp(p, 0, 1.15) * c.zMax * settleDown;
    if (z < 0.8) return '';
    return sliceHTML(
      REFS.dashboard, c, scale, z,
      `box-shadow: 0 ${(z * 0.45).toFixed(1)}px ${(z * 1.15).toFixed(1)}px rgba(0,0,0,0.42), 0 0 0 1.5px ${c.col}, 0 0 ${(z * 0.65).toFixed(1)}px ${c.col};`
    );
  }).join('');

  // Glowing light pulse gliding onto and tapping the EXACT real "+ New Syllabus" primary button (1764, 79, 131x38)
  const pulseMove = prog(t, 12.45, 0.72, easeInOutCubic);
  const tapAt = 13.20;
  const tapRing = prog(t, tapAt, 0.75, easeOutCubic);
  const tapGlow = prog(t, tapAt, 0.25, easeOutCubic) * (1 - prog(t, tapAt + 0.9, 0.7, easeInCubic));
  const btnX = 1764 * scale, btnY = 79 * scale, btnW = 131 * scale, btnH = 38 * scale;
  const px = lerp(btnX - 180, btnX + btnW * 0.5, pulseMove);
  const py = lerp(btnY + 140, btnY + btnH * 0.5, pulseMove);
  const pulseVis = prog(t, 12.4, 0.2) * (1 - prog(t, 14.7, 0.4));

  const tapOverlay = pulseVis > 0.01 ? `
    <div style="position:absolute;inset:0;transform:translateZ(5px);pointer-events:none;">
      <!-- Clean Neon Highlight on exact real "+ New Syllabus" button -->
      <div style="position:absolute;left:${(btnX - 3).toFixed(1)}px;top:${(btnY - 3).toFixed(1)}px;width:${(btnW + 6).toFixed(1)}px;height:${(btnH + 6).toFixed(1)}px;border-radius:10px;border:3px solid #00f0ff;box-shadow:0 0 28px rgba(0,240,255,0.95), inset 0 0 18px rgba(168,85,247,0.55);opacity:${tapGlow.toFixed(3)};"></div>
      <!-- Expanding Double Neon Tap Rings -->
      ${t >= tapAt && tapRing < 1 ? `
        <div style="position:absolute;left:${(btnX + btnW * 0.5).toFixed(1)}px;top:${(btnY + btnH * 0.5).toFixed(1)}px;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;border:3px solid #00f0ff;box-shadow:0 0 24px #00f0ff;transform:scale(${(0.25 + tapRing * 1.9).toFixed(3)});opacity:${(1 - tapRing).toFixed(3)};"></div>
        <div style="position:absolute;left:${(btnX + btnW * 0.5).toFixed(1)}px;top:${(btnY + btnH * 0.5).toFixed(1)}px;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;border:2px solid #a855f7;transform:scale(${(0.15 + tapRing * 1.35).toFixed(3)});opacity:${((1 - tapRing) * 0.85).toFixed(3)};"></div>` : ''}
      <!-- Glowing Light Pulse Orb -->
      <div style="position:absolute;left:${px.toFixed(1)}px;top:${py.toFixed(1)}px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:radial-gradient(circle,#ffffff 0%,#00f0ff 52%,rgba(168,85,247,0) 100%);box-shadow:0 0 32px 10px rgba(0,240,255,0.85);opacity:${pulseVis.toFixed(3)};transform:scale(${t >= tapAt && t < tapAt + 0.14 ? 1.55 : 1});"></div>
    </div>` : '';

  const textIn = spring(t, s0 + 0.35, 220, 18, 0.75);

  return `
    <!-- Bold Kinetic Side-Text: SEAMLESS CONTROL -->
    <div class="k-side" style="left:58px;top:390px;width:430px;opacity:${(clamp(textIn * 1.6) * (1 - exit)).toFixed(3)};transform:translateX(${((1 - clamp(textIn)) * -90 - exit * 240).toFixed(1)}px);">
      <div class="k-tag"><i></i>CORE WORKSPACE</div>
      <div class="k-title">SEAMLESS<br/><span class="neon">CONTROL</span></div>
    </div>

    <!-- Floating 3D Real SyllBase Dashboard with Z-Space Elevated Real Cards -->
    <div style="position:absolute;left:565px;top:194px;perspective:2200px;opacity:${(clamp(enter * 1.8) * (1 - exit)).toFixed(3)};filter:${blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : 'none'};">
      <div class="device-3d" style="width:${devW}px;height:${devH}px;transform:translateX(${whipX.toFixed(1)}px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(${zoom.toFixed(3)});">
        <div class="device-screen" style="overflow:visible;">
          <img class="ref-img" src="${REFS.dashboard}" style="border-radius:19px;" />
          ${elevatedSlices}
          ${tapOverlay}
          <div class="glass-glare" style="background:linear-gradient(115deg, rgba(255,255,255,0.12) 0%, transparent 40%);"></div>
        </div>
      </div>
    </div>
  `;
}

// ---------- SCENE 3: SECONDARY FEATURE & NAVIGATION (0:17 - 0:26) ----------
function renderScene3(t) {
  // Match-cut smooth slide IN (17.00 - 17.50s) -> Dynamic low-angle glide & smooth scroll through exact Curriculum screen -> Neon light trails tracing active cards -> Snap-zoom OUT (25.60 - 26.00s)
  const s0 = 17.0, s1 = 26.0;
  const enter = spring(t, s0, 210, 19, 0.82);
  const exit = prog(t, s1 - 0.38, 0.38, easeInCubic);

  const devW = 1260;
  const devH = Math.round(devW * 1080 / 1920);
  // Smooth authentic viewport glide across the real Curriculum screenshot (keeps full cards crisp & readable)
  const scrollP = prog(t, 18.0, 6.8, easeInOutCubic);
  const imgScale = 1.09;
  const imgPanY = lerp(0, -64, scrollP);
  const imgPanX = lerp(0, -52, scrollP);

  // Dynamic low-angle 3D camera glide
  const glideP = norm(t, s0, s1);
  const rotX = lerp(20, 10, glideP) - exit * 12;
  const rotY = lerp(16, 6, glideP) + exit * 18;
  const rotZ = lerp(-2.2, 0.4, glideP);
  const slideX = (1 - clamp(enter)) * 780;
  const sc = 1 - exit * 0.32;
  const blur = (1 - clamp(enter)) * 16 + exit * 18;

  // Continuous luminous neon light trails tracing the exact real Programs & Subjects cards
  const trail1 = norm(t, 17.5, 25.6);
  const trail2 = norm(t, 18.4, 25.8);
  const perim1 = 2 * (1620 + 302);
  const perim2 = 2 * (1620 + 384);

  const textIn = spring(t, s0 + 0.42, 220, 18, 0.75);

  return `
    <!-- Floating Low-Angle 3D Real SyllBase Curriculum Screen + Neon Edge Light Trails -->
    <div style="position:absolute;left:90px;top:178px;perspective:2100px;opacity:${(clamp(enter * 1.8) * (1 - exit)).toFixed(3)};filter:${blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : 'none'};">
      <div class="device-3d" style="width:${devW}px;height:${devH}px;transform:translateX(${slideX.toFixed(1)}px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale(${sc.toFixed(3)});">
        <div class="device-screen">
          <div style="position:relative;width:100%;height:100%;transform-origin:0 0;transform:translate(${imgPanX.toFixed(1)}px, ${imgPanY.toFixed(1)}px) scale(${imgScale});">
            <img class="ref-img" src="${REFS.curriculum}" />
            <!-- Subtle Neon Light Trails Tracing Exact Active Card Edges -->
            <svg viewBox="0 0 1920 1080" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;">
              <defs>
                <linearGradient id="neonTrail1" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="#00f0ff"/>
                  <stop offset="100%" stop-color="#a855f7"/>
                </linearGradient>
                <filter id="neonGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="5" result="b"/>
                  <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
                </filter>
              </defs>
              ${trail1 > 0.01 ? `
                <rect x="274" y="318" width="1620" height="302" rx="14" fill="none" stroke="url(#neonTrail1)" stroke-width="8"
                  stroke-dasharray="920 ${perim1 - 920}" stroke-dashoffset="${(-trail1 * perim1 * 1.45).toFixed(1)}"
                  filter="url(#neonGlow)" opacity="${(Math.sin(Math.min(1, trail1) * Math.PI) * 0.95).toFixed(3)}"/>` : ''}
              ${trail2 > 0.01 ? `
                <rect x="274" y="656" width="1620" height="384" rx="14" fill="none" stroke="url(#neonTrail1)" stroke-width="8"
                  stroke-dasharray="980 ${perim2 - 980}" stroke-dashoffset="${(trail2 * perim2 * 1.45).toFixed(1)}"
                  filter="url(#neonGlow)" opacity="${(Math.sin(Math.min(1, trail2) * Math.PI) * 0.95).toFixed(3)}"/>` : ''}
            </svg>
          </div>
          <div class="glass-glare" style="background:linear-gradient(125deg, rgba(0,240,255,0.08) 0%, transparent 38%, rgba(139,92,246,0.08) 100%);"></div>
        </div>
      </div>
    </div>

    <!-- Minimal Kinetic Typography beside device: INSTANT WORKFLOW -->
    <div class="k-side" style="right:62px;top:375px;width:460px;align-items:flex-end;text-align:right;opacity:${(clamp(textIn * 1.6) * (1 - exit)).toFixed(3)};transform:translateX(${((1 - clamp(textIn)) * 90 + exit * 240).toFixed(1)}px);">
      <div class="k-tag">CURRICULUM &amp; NAV<i></i></div>
      <div class="k-title">INSTANT<br/><span class="neon">WORKFLOW</span></div>
    </div>
  `;
}

// ---------- SCENE 4: DEEP UI LAYERS & PRECISION (0:26 - 0:35) ----------
function renderScene4(t) {
  // Aggressive snap-zoom out & 3D rotation (26.00 - 26.55s) revealing exact 08_analytics.png
  // 5 real UI components separate cleanly into floating glass planes in 3D space (27.25 - 32.15s)
  // Snap cleanly back together into crisp flat 100% view (32.15 - 33.05s) -> Fast zoom-out to Bento (34.60 - 35.00s)
  const s0 = 26.0, s1 = 35.0;
  const enter = spring(t, s0, 240, 18, 0.78);
  const exit = prog(t, s1 - 0.40, 0.40, easeInCubic);

  // Explosion envelope: 0 -> 1 (27.25..28.55s), holds in 3D depth, snaps back 1 -> 0 (32.15..32.85s)
  const sepIn = prog(t, 27.25, 1.15, easeOutExpo);
  const sepBack = prog(t, 32.15, 0.68, easeInOutQuint);
  const explode = clamp(sepIn * (1 - sepBack));

  const devW = 1280;
  const scale = devW / 1920;
  const devH = Math.round(1080 * scale);

  // Dramatic 3D isometric angle while planes are separated -> snaps cleanly flat (0deg) when reunited!
  const rotY = lerp(26, -24, clamp(enter)) * (1 - sepBack) + explode * -8;
  const rotX = lerp(-14, 15, clamp(enter)) * (1 - sepBack) + explode * 5;
  const snapScale = lerp(1.38, 1.0, clamp(enter)) * (1 - exit * 0.45);
  const blur = (1 - clamp(enter)) * 16 + exit * 16;

  // 5 Exact Pixel-Faithful Glass Planes sliced directly from 08_analytics.png
  const planes = [
    { x: 0,    y: 0,   w: 248,  h: 1080, z: 48,  d: 0.00, rim: 'rgba(0,240,255,0.55)' }, // Left Navigation Sidebar
    { x: 274,  y: 166, w: 802,  h: 303,  z: 105, d: 0.14, rim: 'rgba(0,240,255,0.68)' }, // How syllabi scored (100%)
    { x: 1092, y: 166, w: 802,  h: 303,  z: 145, d: 0.28, rim: 'rgba(168,85,247,0.68)' }, // Average AI score by program
    { x: 274,  y: 484, w: 802,  h: 390,  z: 185, d: 0.42, rim: 'rgba(0,240,255,0.72)' }, // Quality Dimensions (6 areas)
    { x: 1092, y: 484, w: 802,  h: 390,  z: 122, d: 0.56, rim: 'rgba(168,85,247,0.65)' }, // Actionable Insights
  ];

  const planeLayers = planes.map((pl) => {
    const pIn = prog(t, 27.25 + pl.d, 0.85, easeOutExpo);
    const k = clamp(pIn * (1 - sepBack));
    const z = k * pl.z;
    if (k < 0.005) return '';
    return sliceHTML(
      REFS.analytics, pl, scale, z,
      `box-shadow: ${(-z * 0.22).toFixed(1)}px ${(z * 0.26).toFixed(1)}px ${(z * 0.65).toFixed(1)}px rgba(0,0,0,0.52), 0 0 0 1.8px ${pl.rim}, 0 0 ${(z * 0.38).toFixed(1)}px ${pl.rim};`
    );
  }).join('');

  const textIn = spring(t, s0 + 0.40, 220, 18, 0.75);
  const baseDim = explode * 0.45;

  return `
    <!-- Bold Kinetic Side-Text: ZERO FRICTION -->
    <div class="k-side" style="left:66px;top:375px;width:420px;opacity:${(clamp(textIn * 1.6) * (1 - exit)).toFixed(3)};transform:translateX(${((1 - clamp(textIn)) * -90 - exit * 200).toFixed(1)}px);">
      <div class="k-tag"><i></i>DEEP PRECISION</div>
      <div class="k-title">ZERO<br/><span class="neon">FRICTION</span></div>
    </div>

    <!-- 3D Layered Glass Planes of Real SyllBase Analytics Dashboard -->
    <div style="position:absolute;left:515px;top:178px;perspective:2100px;opacity:${(clamp(enter * 1.8) * (1 - exit)).toFixed(3)};filter:${blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : 'none'};">
      <div class="device-3d" style="width:${devW}px;height:${devH}px;transform:rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(${snapScale.toFixed(3)});">
        <div class="device-screen" style="overflow:visible;">
          <img class="ref-img" src="${REFS.analytics}" style="border-radius:19px;filter:brightness(${(1 - baseDim).toFixed(3)});" />
          ${planeLayers}
          <div class="glass-glare" style="background:linear-gradient(110deg, rgba(255,255,255,0.14) 0%, transparent 36%);transform:translateZ(${(explode * 195).toFixed(1)}px);"></div>
        </div>
      </div>
    </div>
  `;
}

// ---------- SCENE 5: ALL-IN-ONE BENTO GRID SHOWCASE (0:35 - 0:43) ----------
function renderScene5(t) {
  // Fast zoom-out into floating 3D Bento-grid formation of ALL real SyllBase reference screens
  // Smooth orbital 3D sweep with shallow depth of field + vibrant cyan/violet neon rim lighting
  // Kinetic overlay: "EVERYTHING IN ONE"
  // At 42.6 - 43.0s: high-speed convergence into center for Scene 6 Logo Lockup!
  const s0 = 35.0, s1 = 43.0;
  const orbitP = norm(t, s0, s1);
  const converge = prog(t, s1 - 0.55, 0.55, easeInCubic);

  // Camera orbits smoothly around the floating 3D Bento ecosystem
  const camRotY = lerp(-16, 15, easeInOutCubic(orbitP)) + converge * 28;
  const camRotX = lerp(11, 5, easeInOutCubic(orbitP));
  const camScale = lerp(1.16, 0.96, easeOutCubic(orbitP)) * (1 - converge * 0.72);

  // Asymmetric floating 3D Bento constellation of ALL 6+ real reference screenshots
  const screens = [
    // Center hero row (in sharp focus: z = 20..65)
    { src: REFS.dashboard,  x: 130,  y: 230, w: 540, h: 304, z: 30,  d: 0.05, dof: 0.0, rim: 'cyan' },
    { src: REFS.checker,    x: 695,  y: 210, w: 560, h: 315, z: 75,  d: 0.16, dof: 0.0, rim: 'violet' },
    { src: REFS.analytics,  x: 1280, y: 235, w: 520, h: 293, z: 22,  d: 0.27, dof: 0.4, rim: 'cyan' },
    // Lower row (varied Z depth + subtle shallow DOF on outer screens)
    { src: REFS.curriculum, x: 165,  y: 560, w: 515, h: 290, z: -25, d: 0.38, dof: 1.4, rim: 'violet' },
    { src: REFS.repository, x: 705,  y: 550, w: 535, h: 301, z: 45,  d: 0.49, dof: 0.0, rim: 'cyan' },
    { src: REFS.compliance, x: 1265, y: 555, w: 515, h: 290, z: -30, d: 0.60, dof: 1.6, rim: 'violet' },
    // Peripheral atmospheric screens (soft shallow depth of field)
    { src: REFS.builder,    x: -160, y: 390, w: 360, h: 203, z: -135,d: 0.72, dof: 3.2, rim: 'cyan' },
    { src: REFS.reports,    x: 1730, y: 390, w: 360, h: 203, z: -145,d: 0.82, dof: 3.4, rim: 'violet' },
  ];

  const tilesHTML = screens.map((sc, i) => {
    const p = spring(t, s0 + sc.d, 210, 17, 0.85);
    // Gravitationally converge every screen toward center (960, 540) at Scene 5 -> 6 whip-pan!
    const cx = sc.x + sc.w / 2;
    const cy = sc.y + sc.h / 2;
    const pullX = (960 - cx) * converge;
    const pullY = (540 - cy) * converge;
    const tx = sc.x + pullX;
    const ty = sc.y + (1 - clamp(p)) * 160 + pullY;
    const tz = sc.z - (1 - clamp(p)) * 220 + converge * 180;
    const isCyan = sc.rim === 'cyan';
    const rimGrad = isCyan
      ? 'linear-gradient(135deg, rgba(0,240,255,0.92), rgba(255,255,255,0.22) 45%, rgba(139,92,246,0.75))'
      : 'linear-gradient(135deg, rgba(168,85,247,0.92), rgba(255,255,255,0.22) 45%, rgba(0,240,255,0.75))';
    const glow = isCyan ? 'rgba(0,240,255,0.26)' : 'rgba(168,85,247,0.28)';
    return `
      <div style="position:absolute;left:${tx.toFixed(1)}px;top:${ty.toFixed(1)}px;width:${sc.w}px;height:${sc.h}px;border-radius:16px;padding:2.5px;background:${rimGrad};box-shadow:0 28px 75px rgba(0,0,0,0.78), 0 0 42px ${glow};transform:translateZ(${tz.toFixed(1)}px) scale(${(0.84 + 0.16 * clamp(p)).toFixed(3)});opacity:${(clamp(p * 1.6) * (1 - converge * 0.85)).toFixed(3)};filter:${sc.dof > 0.1 ? `blur(${sc.dof.toFixed(1)}px)` : 'none'};">
        <div style="width:100%;height:100%;border-radius:13.5px;overflow:hidden;background:#fff;">
          <img src="${sc.src}" style="width:100%;height:100%;object-fit:cover;display:block;" />
        </div>
      </div>`;
  }).join('');

  const headIn = spring(t, s0 + 0.85, 220, 18, 0.78);

  return `
    <!-- Kinetic Top Overlay: EVERYTHING IN ONE -->
    <div style="position:absolute;left:0;right:0;top:52px;text-align:center;z-index:26;opacity:${(clamp(headIn * 1.6) * (1 - converge)).toFixed(3)};transform:translateY(${((1 - clamp(headIn)) * -42).toFixed(1)}px);">
      <div class="k-tag" style="justify-content:center;margin-bottom:8px;"><i></i>ALL-IN-ONE SYLLBASE ECOSYSTEM<i></i></div>
      <div class="k-title" style="font-size:74px;">EVERYTHING <span class="neon">IN ONE</span></div>
    </div>

    <!-- Floating 3D Bento Grid Formation -->
    <div style="position:absolute;inset:0;perspective:2200px;transform-style:preserve-3d;">
      <div style="position:absolute;inset:0;transform-style:preserve-3d;transform:rotateX(${camRotX.toFixed(2)}deg) rotateY(${camRotY.toFixed(2)}deg) scale(${camScale.toFixed(3)});">
        ${tilesHTML}
      </div>
    </div>
  `;
}

// ---------- SCENE 6: LOGO LOCKUP & CALL-TO-ACTION (0:43 - 0:50) ----------
function renderScene6(t) {
  // Exact SyllBase logo (CITE seal + SyllBase Geist wordmark) centered on #050505 obsidian with volumetric neon rays
  // Clean bold typography underneath: "THE NEXT STANDARD" -> "TRY SYLLBASE TODAY" -> Crisp hold on final frame
  const s0 = 43.0;
  const logoP = spring(t, s0 + 0.25, 195, 15, 0.85);
  const sub1P = spring(t, s0 + 2.05, 210, 17, 0.80);
  const sub2P = spring(t, s0 + 3.05, 210, 16, 0.80);
  const sweep = lerp(-35, 135, prog(t, 46.8, 1.5, easeInOutCubic));
  // Very crisp hold on final frame (subtle gentle fade only in last 0.35s)
  const tailFade = prog(t, 49.65, 0.35, easeInCubic);

  const letters = [...'SyllBase'].map((ch, i) => {
    const lp = spring(t, s0 + 0.32 + i * 0.032, 235, 15, 0.7);
    return `<span style="display:inline-block;color:#ffffff;transform:translateY(${((1 - lp) * 70).toFixed(1)}px);opacity:${clamp(lp * 1.8).toFixed(3)};">${ch}</span>`;
  }).join('');

  const barW = 540 * prog(t, s0 + 1.15, 0.65, easeOutExpo);

  return `
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;opacity:${(1 - tailFade).toFixed(3)};">
      <!-- Exact SyllBase Logo Lockup (matching app header: CITE Seal + SyllBase wordmark) -->
      <div style="display:flex;align-items:center;gap:34px;transform:scale(${(0.84 + 0.16 * clamp(logoP)).toFixed(3)});">
        <div style="position:relative;width:168px;height:168px;display:grid;place-items:center;">
          <div style="position:absolute;inset:-28px;border-radius:50%;background:radial-gradient(circle, rgba(0,240,255,0.42), rgba(139,92,246,0.22) 55%, transparent 74%);"></div>
          <img src="${REFS.logo}" style="width:158px;height:158px;transform:scale(${clamp(logoP, 0, 1.15).toFixed(3)}) rotate(${((1 - logoP) * -65).toFixed(1)}deg);filter:drop-shadow(0 0 34px rgba(0,240,255,0.42));" />
        </div>
        <div style="font-size:172px;font-weight:800;letter-spacing:-0.048em;line-height:0.96;display:flex;text-shadow:0 0 60px rgba(0,240,255,0.24), 0 0 90px rgba(139,92,246,0.24);">${letters}</div>
      </div>

      <!-- Luminous Cyan-Violet Horizon Divider -->
      <div style="width:${barW.toFixed(1)}px;height:3px;border-radius:999px;background:linear-gradient(90deg, transparent, #00f0ff, #a855f7, transparent);box-shadow:0 0 24px rgba(0,240,255,0.65);"></div>

      <!-- "THE NEXT STANDARD" -->
      <div style="font-size:44px;font-weight:800;letter-spacing:0.28em;color:#e2e8f0;text-transform:uppercase;opacity:${clamp(sub1P * 1.6).toFixed(3)};transform:translateY(${((1 - clamp(sub1P)) * 28).toFixed(1)}px);margin-top:8px;">
        THE NEXT STANDARD
      </div>

      <!-- "TRY SYLLBASE TODAY" Glowing Neon CTA Lockup -->
      <div style="position:relative;overflow:hidden;margin-top:10px;padding:22px 54px;border-radius:999px;background:linear-gradient(95deg, rgba(0,240,255,0.16), rgba(139,92,246,0.24));border:2px solid rgba(0,240,255,0.8);box-shadow:0 0 55px rgba(0,240,255,0.32), 0 0 90px rgba(139,92,246,0.28);opacity:${clamp(sub2P * 1.6).toFixed(3)};transform:scale(${(0.86 + 0.14 * clamp(sub2P)).toFixed(3)});">
        <span style="font-size:32px;font-weight:800;letter-spacing:0.14em;color:#ffffff;text-transform:uppercase;">TRY SYLLBASE TODAY</span>
        <div style="position:absolute;top:-20%;bottom:-20%;left:${sweep.toFixed(1)}%;width:24%;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.48),transparent);transform:skewX(-22deg);"></div>
      </div>
    </div>
  `;
}

// ---------- Foreground Optical FX: Neon Particle Shatter, Shockwaves & Transition Flashes ----------
const IMPACT_HITS = [0.05, 2.15, 8.00, 13.20, 26.00, 35.00, 43.25];
const FLASHES = [
  { at: 2.15,  dur: 0.28, peak: 0.50, col: '#00f0ff' },
  { at: 8.00,  dur: 0.28, peak: 0.55, col: '#ffffff' },
  { at: 17.00, dur: 0.24, peak: 0.35, col: '#00f0ff' },
  { at: 26.00, dur: 0.30, peak: 0.55, col: '#a855f7' },
  { at: 35.00, dur: 0.28, peak: 0.48, col: '#ffffff' },
  { at: 43.22, dur: 0.45, peak: 0.85, col: '#ffffff' },
];
const SHOCKWAVES = [
  { at: 2.15,  dur: 0.72, maxR: 880,  col: 'rgba(0,240,255,' },
  { at: 43.22, dur: 0.95, maxR: 1100, col: 'rgba(0,240,255,' },
  { at: 43.36, dur: 0.95, maxR: 920,  col: 'rgba(168,85,247,' },
];

function drawFX(t) {
  const ctx = fxCtx;
  ctx.clearRect(0, 0, 1920, 1080);

  // Scene 1: Neon Particle Shatter (2.15 -> 3.95s)
  if (t >= 2.15 && t <= 4.15) {
    const dt = t - 2.15;
    // 0.0 -> 0.95s: explosive outward shatter; 0.90 -> 1.85s: swirl & coalesce into 3D device
    const gather = prog(t, 3.00, 0.95, easeInOutCubic);
    const fade = 1 - prog(t, 3.65, 0.45, easeOutCubic);
    ctx.save();
    for (const p of SHATTER_PARTICLES) {
      const drag = 1 - Math.exp(-dt * 2.4);
      const bx = p.sx + p.vx * drag * 0.58;
      const by = p.sy + p.vy * drag * 0.58;
      const x = lerp(bx, p.tx, gather);
      const y = lerp(by, p.ty, gather);
      ctx.beginPath();
      ctx.arc(x, y, p.r * (1 - gather * 0.4), 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.glow;
      ctx.shadowBlur = 16;
      ctx.globalAlpha = clamp(fade * (0.65 + 0.35 * (1 - gather)));
      ctx.fill();
    }
    ctx.restore();
  }

  // Radial Shockwaves
  for (const sw of SHOCKWAVES) {
    const u = norm(t, sw.at, sw.at + sw.dur);
    if (u <= 0 || u >= 1) continue;
    const e = easeOutCubic(u);
    ctx.save();
    ctx.beginPath();
    ctx.arc(960, 540, 60 + e * sw.maxR, 0, Math.PI * 2);
    ctx.strokeStyle = `${sw.col}${((1 - e) * 0.72).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.2, 8 * (1 - e));
    ctx.stroke();
    ctx.restore();
  }

  // Optical Flashes on Major Transitions
  for (const fl of FLASHES) {
    const dt = t - fl.at;
    if (dt < -0.04 || dt > fl.dur) continue;
    const o = dt < 0 ? lerp(0, fl.peak, (dt + 0.04) / 0.04) : fl.peak * Math.pow(1 - dt / fl.dur, 2.2);
    if (o > 0.005) {
      ctx.save();
      ctx.globalAlpha = clamp(o);
      ctx.fillStyle = fl.col;
      ctx.fillRect(0, 0, 1920, 1080);
      ctx.restore();
    }
  }
}

window.PROMO_META = { duration: DURATION };

window.renderAt = async function renderAt(t) {
  drawObsidianBg(t);

  const sh = cameraShake(t, IMPACT_HITS, 9.5, 0.24);
  world.style.transform = `translate(${sh.x.toFixed(2)}px, ${sh.y.toFixed(2)}px) rotate(${sh.r.toFixed(3)}deg)`;

  let html = '';
  if (t < 8.0) html = renderScene1(t);
  else if (t < 17.0) html = renderScene2(t);
  else if (t < 26.0) html = renderScene3(t);
  else if (t < 35.0) html = renderScene4(t);
  else if (t < 43.0) html = renderScene5(t);
  else html = renderScene6(t);

  world.innerHTML = html;
  drawFX(t);
  // Guarantee every <img> texture is decoded & composited before screenshot (zero blank frames!)
  const imgs = [...world.querySelectorAll('img')];
  if (imgs.length) await Promise.all(imgs.map((im) => im.decode().catch(() => {})));
};

window.__READY.then(() => window.renderAt(0));
