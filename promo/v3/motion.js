// Motion physics, easing, deterministic PRNG, and reusable SyllBase brand SVGs

export const DURATION = 57.0;
export const BEAT = 60 / 118; // ~0.50847s
export const BAR = BEAT * 4;  // ~2.0339s

export const SCENES = [
  { id: 'hook',      label: 'THE CHALLENGE',        start: 0.00,  end: 5.08,  dark: true,  hud: false },
  { id: 'brand',     label: 'MEET SYLLBASE',        start: 5.08,  end: 9.15,  dark: true,  hud: false },
  { id: 'dashboard', label: '01 · DASHBOARD',       start: 9.15,  end: 14.24, dark: false, hud: true  },
  { id: 'builder',   label: '02 · BUILDER & PDF',   start: 14.24, end: 20.34, dark: false, hud: true  },
  { id: 'generator', label: '03 · AI GENERATOR',    start: 20.34, end: 25.42, dark: true,  hud: true  },
  { id: 'checker',   label: '04 · AI CHECKER',      start: 25.42, end: 32.54, dark: false, hud: true  },
  { id: 'review',    label: '05 · REVIEW CHAIN',    start: 32.54, end: 38.64, dark: false, hud: true  },
  { id: 'bento',     label: '06 · INSIGHTS & ADMIN',start: 38.64, end: 44.75, dark: false, hud: true  },
  { id: 'student',   label: '07 · STUDENT & THEMES',start: 44.75, end: 50.85, dark: true,  hud: true  },
  { id: 'finale',    label: 'SYLLBASE',             start: 50.85, end: 57.00, dark: true,  hud: false },
];

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const norm = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

export const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
export const easeInCubic = (x) => x * x * x;
export const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
export const easeInOutQuint = (x) => (x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2);
export const easeOutBack = (x) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

export const prog = (t, start, dur, ease = easeOutCubic) => ease(norm(t, start, start + dur));

// Analytical underdamped harmonic spring solver (snappy Apple/Linear feel)
export function spring(t, t0, stiffness = 240, damping = 18, mass = 1) {
  const dt = t - t0;
  if (dt <= 0) return 0;
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const val = 1 - Math.exp(-zeta * w0 * dt) * (Math.cos(wd * dt) + (zeta * w0 / wd) * Math.sin(wd * dt));
    return val;
  }
  return 1 - Math.exp(-w0 * dt) * (1 + w0 * dt);
}

// Deterministic hash for repeatable camera shake & particles
export function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function cameraShake(t, hits, amp = 11, decay = 0.24) {
  let x = 0, y = 0, r = 0;
  for (let i = 0; i < hits.length; i++) {
    const dt = t - hits[i];
    if (dt < 0 || dt > decay) continue;
    const k = Math.pow(1 - dt / decay, 2.2);
    const step = Math.floor(t * 60);
    x += (hash(step * 1.3 + i * 17) - 0.5) * 2 * amp * k;
    y += (hash(step * 2.1 + i * 29) - 0.5) * 1.4 * amp * k;
    r += (hash(step * 3.7 + i * 43) - 0.5) * 0.7 * k;
  }
  return { x, y, r };
}

// Authentic SyllBase Gemini-style AI Sparkle Emblem SVG (matches src/components/GeminiLoader.jsx)
const SCALLOP = 'M 96.8 50 C 96.8 55.4, 88.3 60, 86.2 65 C 84.1 70, 86.9 79.3, 83.1 83.1 C 79.3 86.9, 70 84.1, 65 86.2 C 60 88.3, 55.4 96.8, 50 96.8 C 44.6 96.8, 40 88.3, 35 86.2 C 30 84.1, 20.7 86.9, 16.9 83.1 C 13.1 79.3, 15.9 70, 13.8 65 C 11.7 60, 3.2 55.4, 3.2 50 C 3.2 44.6, 11.7 40, 13.8 35 C 15.9 30, 13.1 20.7, 16.9 16.9 C 20.7 13.1, 30 15.9, 35 13.8 C 40 11.7, 44.6 3.2, 50 3.2 C 55.4 3.2, 60 11.7, 65 13.8 C 70 15.9, 79.3 13.1, 83.1 16.9 C 86.9 20.7, 84.1 30, 86.2 35 C 88.3 40, 96.8 44.6, 96.8 50 Z';
const STAR = 'M 50 26 C 52.6 40, 60 47.4, 74 50 C 60 52.6, 52.6 60, 50 74 C 47.4 60, 40 52.6, 26 50 C 40 47.4, 47.4 40, 50 26 Z';

export function geminiEmblemSVG(size, t, id = 'gem') {
  const spin = (t / 6.5) * 360;
  const starRot = (t / 3.2) * 180;
  const pulse = 1 + 0.06 * Math.sin(t * 3.4);
  return `
    <div style="position:relative;width:${size}px;height:${size}px;display:grid;place-items:center;flex:none;">
      <svg viewBox="0 0 100 100" width="${size}" height="${size}" style="position:absolute;transform:rotate(${spin.toFixed(2)}deg) scale(${(1 + 0.04 * Math.sin(t * 2.4)).toFixed(3)});filter:drop-shadow(0 0 28px rgba(56,189,248,0.55));">
        <defs>
          <linearGradient id="${id}" x1="12%" y1="8%" x2="88%" y2="92%">
            <stop offset="0%" stop-color="#7dd3fc"/>
            <stop offset="48%" stop-color="#3b82f6"/>
            <stop offset="100%" stop-color="#1d4ed8"/>
          </linearGradient>
        </defs>
        <path d="${SCALLOP}" fill="url(#${id})"/>
      </svg>
      <svg viewBox="0 0 100 100" width="${size}" height="${size}" style="position:absolute;transform:rotate(${starRot.toFixed(2)}deg) scale(${pulse.toFixed(3)});">
        <path d="${STAR}" fill="#ffffff"/>
      </svg>
    </div>
  `;
}

// Crisp inline SVG icons (zero external icon font delay)
export const ICO = {
  check: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>`,
  x: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6l-12 12"/></svg>`,
  shield: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4v5c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V7l8-4z"/><path d="M9 12l2 2 4-4"/></svg>`,
  doc: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>`,
  sparkle: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="${c}"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>`,
  clock: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>`,
  search: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>`,
  chat: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8.5 8.5 0 0 1-12.7 7.4L3 21l1.6-5.3A8.5 8.5 0 1 1 21 12z"/></svg>`,
  bell: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  globe: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.1"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`,
  lock: (c = 'currentColor', s = 15) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
  download: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><path d="M12 3v12M7 10l5 5 5-5M5 20h14"/></svg>`,
  users: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M18 14.8c2.4.5 4 2 4 4.2"/></svg>`,
  moon: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`,
  sun: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  pen: (c = 'currentColor', s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  link: (c = 'currentColor', s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>`,
};
