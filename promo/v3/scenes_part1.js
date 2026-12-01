import {
  ICO, clamp, easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo,
  geminiEmblemSVG, lerp, norm, prog, spring,
} from './motion.js';

// ---------- SCENE 0: THE HOOK (0.00 - 5.08s) ----------
export function renderHook(t) {
  const s0 = 0.0;
  const s1 = 5.08;
  // Phase A (0.0 - 1.05s): Pain hook "Still emailing syllabi?" with chaotic floating docs
  // Phase B (1.02 - 3.30s): Odometer stats 18 WEEKS · 7 STEPS · 4 SIGN-OFFS + errors flipping to verified
  // Phase C (3.30 - 5.08s): "One workspace changes everything." -> gravitational implosion into Brand Reveal

  const phaseAOut = prog(t, 0.88, 0.24, easeInCubic);
  const phaseBIn = prog(t, 0.98, 0.22, easeOutCubic);
  const phaseBOut = prog(t, 3.15, 0.26, easeInCubic);
  const phaseCIn = prog(t, 3.32, 0.28, easeOutExpo);
  const implode = prog(t, 4.62, 0.46, easeInCubic);

  // Beat impacts for RGB split
  const c1 = Math.max(0, 1 - norm(t, 0.0, 0.22)) * 18;
  const c2 = Math.max(0, 1 - norm(t, 1.02, 1.24)) * 16;
  const c3 = Math.max(0, 1 - norm(t, 1.52, 1.74)) * 16;
  const c4 = Math.max(0, 1 - norm(t, 2.03, 2.25)) * 16;
  const cC = Math.max(0, 1 - norm(t, 3.32, 3.55)) * 18 + implode * 26;

  // Chaotic cards in Phase A
  const chaosCards = [
    { x: -540, y: -230, r: -7, title: 'IT204_Syllabus_FINAL_v9_REAL.docx', tag: 'Wrong template', color: '#ef4444', d: 0.0 },
    { x: 520,  y: -210, r: 6,  title: 'Re: Fwd: Missing CLO–PO Map',     tag: '42 unread emails', color: '#f59e0b', d: 0.06 },
    { x: -490, y: 235,  r: 5,  title: 'Grading Total: 95% (Blocked)',    tag: 'Manual check', color: '#ef4444', d: 0.12 },
    { x: 510,  y: 225,  r: -5, title: 'Waiting for VPAA Signature…',     tag: 'Day 14 pending', color: '#f59e0b', d: 0.18 },
  ];

  const chaosHTML = phaseAOut < 1 ? `
    <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:${(1 - phaseAOut).toFixed(3)};transform:scale(${(1 + phaseAOut * 0.25).toFixed(3)});filter:blur(${(phaseAOut * 16).toFixed(1)}px);">
      ${chaosCards.map((card) => {
        const p = spring(t, card.d, 260, 17, 0.8);
        return `
          <div style="position:absolute;transform:translate(${(card.x * (0.65 + 0.35 * p)).toFixed(1)}px, ${(card.y * (0.65 + 0.35 * p)).toFixed(1)}px) rotate(${(card.r * p).toFixed(2)}deg) scale(${(0.7 + 0.3 * p).toFixed(3)});opacity:${clamp(p * 1.6).toFixed(3)};width:486px;padding:18px 22px;border-radius:16px;background:rgba(15,23,42,0.88);border:1px solid rgba(248,113,113,0.34);box-shadow:0 24px 60px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:space-between;gap:14px;">
            <div>
              <div style="font-family:var(--mono);font-size:15px;font-weight:600;color:#f8fafc;">${card.title}</div>
              <div style="font-size:13px;color:#94a3b8;margin-top:4px;">Scattered folders · No version control</div>
            </div>
            <span style="padding:5px 11px;border-radius:999px;background:${card.color}24;border:1px solid ${card.color}66;color:${card.color};font-size:12px;font-weight:700;white-space:nowrap;">${card.tag}</span>
          </div>`;
      }).join('')}
      <div style="text-align:center;z-index:2;transform:scale(${(0.88 + 0.12 * spring(t, 0, 280, 18, 0.7)).toFixed(3)});">
        <div class="eyebrow dark" style="margin-bottom:22px;"><span class="dot" style="background:#ef4444"></span>EVERY SEMESTER, THE SAME CHAOS</div>
        <div class="h-display" style="font-size:108px;color:#ffffff;text-shadow:${(-c1).toFixed(1)}px 0 0 rgba(255,45,105,0.75), ${c1.toFixed(1)}px 0 0 rgba(56,189,248,0.75), 0 24px 80px rgba(37,99,235,0.45);">
          Stop chasing <span style="color:#60a5fa;">syllabi.</span>
        </div>
      </div>
    </div>` : '';

  // Phase B: 18 WEEKS · 7 STEPS · 4 SIGN-OFFS
  const p18 = spring(t, 1.02, 270, 17, 0.7);
  const p7  = spring(t, 1.52, 270, 17, 0.7);
  const p4  = spring(t, 2.03, 270, 17, 0.7);
  const flipOK = prog(t, 2.54, 0.32, easeOutBack);

  const stats = [
    { val: Math.round(18 * clamp(p18)), label: 'WEEKS OF LESSONS', sub: 'ILOs + Value Webbing', p: p18, c: c2, at: 1.02 },
    { val: Math.round(7 * clamp(p7)),   label: 'GUIDED STEPS',     sub: 'Course Info to Grading', p: p7, c: c3, at: 1.52 },
    { val: Math.round(4 * clamp(p4)),   label: 'APPROVAL STAGES',  sub: 'Dean to VPAA Sign-off', p: p4, c: c4, at: 2.03 },
  ];

  const statsHTML = (t >= 0.96 && phaseBOut < 1) ? `
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:48px;opacity:${(phaseBIn * (1 - phaseBOut)).toFixed(3)};transform:scale(${(1 + phaseBOut * 0.18).toFixed(3)});filter:blur(${(phaseBOut * 14).toFixed(1)}px);">
      <div style="display:flex;gap:54px;align-items:stretch;">
        ${stats.map((st, idx) => {
          const vis = t >= st.at - 0.04;
          const sc = 1.28 - 0.28 * clamp(st.p);
          return `
            <div style="width:450px;padding:42px 36px;border-radius:26px;background:rgba(15,23,42,0.78);border:1px solid ${flipOK > 0.5 ? 'rgba(56,189,248,0.45)' : 'rgba(148,163,184,0.18)'};box-shadow:0 32px 80px rgba(0,0,0,0.5), 0 0 ${Math.round(flipOK * 45)}px rgba(37,99,235,0.28);text-align:center;opacity:${vis ? clamp(st.p * 1.8).toFixed(3) : 0};transform:translateY(${((1 - clamp(st.p)) * 70).toFixed(1)}px) scale(${sc.toFixed(3)});">
              <div class="tabular" style="font-size:158px;font-weight:800;line-height:0.9;letter-spacing:-0.06em;color:#ffffff;text-shadow:${(-st.c).toFixed(1)}px 0 0 rgba(255,40,110,0.75), ${st.c.toFixed(1)}px 0 0 rgba(56,189,248,0.75);">${st.val}</div>
              <div style="margin-top:20px;font-size:21px;font-weight:700;letter-spacing:0.14em;color:#7dd3fc;">${st.label}</div>
              <div style="margin-top:8px;font-size:19px;color:#94a3b8;font-weight:500;">${st.sub}</div>
              <div style="margin-top:22px;display:inline-flex;align-items:center;gap:8px;padding:7px 16px;border-radius:999px;background:${flipOK > 0.3 ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.16)'};border:1px solid ${flipOK > 0.3 ? 'rgba(52,211,153,0.45)' : 'rgba(248,113,113,0.4)'};color:${flipOK > 0.3 ? '#6ee7b7' : '#fca5a5'};font-size:15px;font-weight:700;transform:scale(${(0.92 + 0.08 * Math.sin(clamp(flipOK) * Math.PI)).toFixed(3)});">
                ${flipOK > 0.3 ? ICO.check('#34d399', 16) + ' Automated & Verified' : ICO.x('#f87171', 16) + ' Manual & Error-Prone'}
              </div>
            </div>`;
        }).join('')}
      </div>
      <div style="font-size:32px;font-weight:600;color:#cbd5e1;letter-spacing:-0.015em;opacity:${prog(t, 2.45, 0.35).toFixed(3)};">
        Zero formatting headaches. <span style="color:#38bdf8;font-weight:700;">Zero guesswork.</span>
      </div>
    </div>` : '';

  // Phase C: Gravitational Implosion bridge "Now imagine it all in ONE workspace."
  const phaseCHTML = t >= 3.25 ? `
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;opacity:${(phaseCIn * (1 - implode * 0.9)).toFixed(3)};transform:scale(${(0.84 + 0.16 * phaseCIn - implode * 0.58).toFixed(3)});filter:blur(${((1 - phaseCIn) * 14 + implode * 22).toFixed(1)}px);">
      <div style="font-size:24px;font-weight:700;letter-spacing:0.32em;color:#7dd3fc;">NOW IN ONE INTELLIGENT SYSTEM</div>
      <div class="h-display" style="font-size:112px;color:#fff;text-align:center;text-shadow:${(-cC).toFixed(1)}px 0 0 rgba(255,40,110,0.7), ${cC.toFixed(1)}px 0 0 rgba(56,189,248,0.7);">
        Every role. Every rule.<br/><span style="background:linear-gradient(90deg,#60a5fa,#38bdf8,#a5b4fc);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">One workspace.</span>
      </div>
    </div>` : '';

  return `<div class="scene">${chaosHTML}${statsHTML}${phaseCHTML}</div>`;
}

// ---------- SCENE 1: BRAND REVEAL & 6-ROLE ECOSYSTEM (5.08 - 9.15s) ----------
export function renderBrand(t) {
  const s0 = 5.08, s1 = 9.15;
  const logoP = spring(t, s0 + 0.04, 210, 14, 0.85);
  const subP  = prog(t, s0 + 0.65, 0.45, easeOutCubic);
  const barP  = prog(t, s0 + 0.45, 0.55, easeOutExpo);
  // Z-axis dolly push-through exit (8.65 - 9.15s)
  const exit  = prog(t, s1 - 0.45, 0.45, easeInCubic);

  const roles = [
    { name: 'Faculty',      desc: 'Author & AI Check',    color: '#3b82f6' },
    { name: 'Dean / Admin', desc: 'Stage 1 & Curriculum', color: '#6366f1' },
    { name: 'Asst. VPAA',   desc: 'Stage 2 Review',       color: '#0ea5e9' },
    { name: 'LIC Director', desc: 'Stage 3 Resources',    color: '#14b8a6' },
    { name: 'VPAA',         desc: 'Final Approval',       color: '#10b981' },
    { name: 'Students',     desc: 'COR-Verified Access',  color: '#f59e0b' },
  ];

  const letters = [...'SyllBase'].map((ch, i) => {
    const lp = spring(t, s0 + 0.08 + i * 0.032, 240, 15, 0.7);
    const blue = i >= 4;
    return `<span style="display:inline-block;color:${blue ? '#60a5fa' : '#ffffff'};transform:translateY(${((1 - lp) * 84).toFixed(1)}px) rotate(${((1 - lp) * 6).toFixed(2)}deg);opacity:${clamp(lp * 1.8).toFixed(3)};filter:blur(${((1 - clamp(lp)) * 10).toFixed(1)}px);">${ch}</span>`;
  }).join('');

  const secP = prog(t, s0 + 2.05, 0.42, easeOutCubic);

  return `
    <div class="scene" style="flex-direction:column;gap:34px;transform:scale(${(1 + exit * 1.35).toFixed(3)});opacity:${(1 - exit).toFixed(3)};filter:blur(${(exit * 18).toFixed(1)}px);">
      <div style="display:flex;align-items:center;gap:34px;">
        <div style="position:relative;width:162px;height:162px;display:grid;place-items:center;">
          <div style="position:absolute;inset:-24px;border-radius:50%;background:radial-gradient(circle, rgba(59,130,246,0.45), transparent 70%);opacity:${clamp(logoP).toFixed(3)};"></div>
          <img src="../public/cite-logo.png" style="width:154px;height:154px;transform:scale(${clamp(logoP, 0, 1.15).toFixed(3)}) rotate(${((1 - logoP) * -75).toFixed(1)}deg);filter:drop-shadow(0 18px 40px rgba(37,99,235,0.45));" />
        </div>
        <div style="font-size:172px;font-weight:800;letter-spacing:-0.055em;line-height:0.95;display:flex;">${letters}</div>
      </div>

      <div style="width:${(820 * barP).toFixed(1)}px;height:3px;border-radius:4px;background:linear-gradient(90deg, transparent, #2563eb, #38bdf8, transparent);"></div>

      <div style="font-size:34px;font-weight:500;color:#cbd5e1;letter-spacing:-0.015em;opacity:${subP.toFixed(3)};transform:translateY(${((1 - subP) * 24).toFixed(1)}px);">
        The AI-powered syllabus management &amp; compliance platform.
      </div>

      <!-- 6-Role Ecosystem Row -->
      <div style="display:flex;gap:16px;margin-top:10px;">
        ${roles.map((r, i) => {
          const rp = spring(t, s0 + 0.98 + i * 0.09, 250, 18, 0.75);
          return `
            <div style="width:248px;padding:18px 20px;border-radius:16px;background:rgba(15,23,42,0.82);border:1px solid rgba(148,163,184,0.2);box-shadow:0 16px 40px rgba(0,0,0,0.4);opacity:${clamp(rp * 1.5).toFixed(3)};transform:translateY(${((1 - rp) * 44).toFixed(1)}px);">
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="width:10px;height:10px;border-radius:50%;background:${r.color};box-shadow:0 0 12px ${r.color};"></span>
                <strong style="color:#f8fafc;font-size:19px;font-weight:700;">${r.name}</strong>
              </div>
              <div style="color:#94a3b8;font-size:15px;margin-top:6px;">${r.desc}</div>
            </div>`;
        }).join('')}
      </div>

      <!-- Security & Auth Pills -->
      <div style="display:flex;gap:14px;margin-top:6px;opacity:${secP.toFixed(3)};transform:translateY(${((1 - secP) * 18).toFixed(1)}px);">
        <span class="pill dark-blue">${ICO.shield('#93c5fd', 16)} Google Sign-In (Domain Allowlist)</span>
        <span class="pill dark-green">${ICO.lock('#6ee7b7', 15)} Role-Based Access &amp; Session Security</span>
        <span class="pill dark-gold">${ICO.check('#fcd34d', 15)} Remember Me &amp; Instant Onboarding</span>
      </div>
    </div>
  `;
}

// ---------- SCENE 2: COMMAND DASHBOARD (9.15 - 14.24s) ----------
export function renderDashboard(t) {
  const s0 = 9.15, s1 = 14.24;
  // Z-axis dolly arrival -> smooth 3D settle -> whip-pan exit to left
  const enter = spring(t, s0 + 0.02, 165, 16, 0.9);
  const exit = prog(t, s1 - 0.34, 0.34, easeInCubic);

  // KPI count-ups
  const k1 = Math.round(48 * prog(t, s0 + 0.55, 0.8, easeOutExpo));
  const k2 = Math.round(94 * prog(t, s0 + 0.80, 0.85, easeOutExpo));
  const k3 = Math.round(6  * prog(t, s0 + 1.05, 0.6, easeOutCubic));
  const k4 = Math.round(12 * prog(t, s0 + 1.25, 0.65, easeOutCubic));

  // Global search typing animation
  const query = 'IT 204 · Computer Programming 2';
  const typedLen = Math.floor(query.length * prog(t, s0 + 2.15, 1.35, (x) => x));
  const searchVal = query.slice(0, typedLen);

  // Usage bar heights
  const usageBars = [42, 68, 54, 88, 76, 35, 96];
  const usageDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'];

  const rx = (1 - clamp(enter)) * 18;
  const ry = (1 - clamp(enter)) * -10 - exit * 12;
  const tx = -exit * 760;
  const sc = 0.82 + 0.18 * clamp(enter);
  const blur = (1 - clamp(enter)) * 10 + exit * 20;

  return `
    <div class="scene" style="flex-direction:column;gap:22px;padding-top:34px;opacity:${(clamp(enter * 1.8) * (1 - exit)).toFixed(3)};transform:translateX(${tx.toFixed(1)}px) perspective(2000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${sc.toFixed(3)});filter:${blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : 'none'};">
      <!-- Editorial Header -->
      <div style="text-align:center;max-width:1540px;">
        <div class="eyebrow light" style="margin-bottom:10px;"><span class="dot"></span>01 · COMMAND DASHBOARD &amp; ACADEMIC YEAR SCOPE</div>
        <div class="h-section" style="color:var(--ink);">Every program, deadline &amp; review — <span style="color:var(--blue);">at a glance.</span></div>
        <div class="sub-copy" style="color:var(--muted);margin-top:8px;">Track live KPIs, Philippine Time deadlines, active usage &amp; switch Academic Years with past years safely locked read-only.</div>
      </div>

      <!-- Real SyllBase App Window -->
      <div class="win-frame" style="width:1540px;height:668px;display:flex;flex-direction:column;">
        <div class="win-bar">
          <div class="win-dots"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>
          <div class="win-url">${ICO.lock('#64748b', 13)} syllbase.edu/<strong style="color:#0f172a;">dashboard</strong></div>
          <div style="display:flex;align-items:center;gap:8px;padding:4px 12px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;font-size:13px;font-weight:700;">AY 2026–2027 · Active</div>
        </div>

        <div style="flex:1;display:flex;background:#fafafa;overflow:hidden;">
          <!-- Sidebar -->
          <div style="width:248px;background:#ffffff;border-right:1px solid #e2e8f0;padding:18px 14px;display:flex;flex-direction:column;gap:4px;">
            <div style="display:flex;align-items:center;gap:10px;padding:4px 8px 16px;">
              <img src="../public/cite-logo.png" style="width:30px;height:30px;" />
              <strong style="font-size:18px;letter-spacing:-0.03em;color:#0f172a;">Syll<span style="color:#2563eb;">Base</span></strong>
            </div>
            ${['Dashboard', 'Syllabus Builder', 'AI Checker', 'Syllabus Generator', 'Review & Approval', 'Curriculum', 'Repository', 'Compliance', 'Analytics & Reports', 'Audit Log'].map((item, idx) => `
              <div style="padding:9px 12px;border-radius:8px;font-size:14px;font-weight:${idx === 0 ? 700 : 500};color:${idx === 0 ? '#1d4ed8' : '#475569'};background:${idx === 0 ? 'rgba(37,99,235,0.10)' : 'transparent'};display:flex;align-items:center;justify-content:space-between;">
                <span>${item}</span>
                ${idx === 4 ? '<span style="background:#2563eb;color:#fff;font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;">6</span>' : ''}
              </div>`).join('')}
          </div>

          <!-- Workspace -->
          <div style="flex:1;padding:22px 26px;display:flex;flex-direction:column;gap:18px;">
            <!-- Topbar -->
            <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;">
              <div style="flex:1;max-width:540px;height:42px;border-radius:10px;background:#fff;border:1.5px solid ${typedLen > 0 ? '#2563eb' : '#cbd5e1'};box-shadow:${typedLen > 0 ? '0 0 0 4px rgba(37,99,235,0.12)' : 'none'};padding:0 14px;display:flex;align-items:center;gap:10px;">
                ${ICO.search('#64748b', 17)}
                <span style="font-size:15px;color:${typedLen > 0 ? '#0f172a' : '#94a3b8'};font-weight:500;">${typedLen > 0 ? searchVal + '<span style="color:#2563eb;">|</span>' : 'Search syllabus, course code, faculty…'}</span>
              </div>
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="padding:7px 14px;border-radius:8px;background:#f1f5f9;color:#475569;font-size:13px;font-weight:600;">Past AY 2025–2026: View-Only</span>
                <span style="width:38px;height:38px;border-radius:10px;background:#fff;border:1px solid #e2e8f0;display:grid;place-items:center;position:relative;">${ICO.bell('#334155', 17)}<i style="position:absolute;top:7px;right:8px;width:8px;height:8px;border-radius:50%;background:#ef4444;"></i></span>
                <div style="display:flex;align-items:center;gap:9px;padding:5px 12px 5px 6px;border-radius:999px;background:#fff;border:1px solid #e2e8f0;">
                  <span style="width:28px;height:28px;border-radius:50%;background:#2563eb;color:#fff;font-size:12px;font-weight:700;display:grid;place-items:center;">JD</span>
                  <span style="font-size:13px;font-weight:600;color:#0f172a;">Dean · CITE</span>
                </div>
              </div>
            </div>

            <!-- 4 KPI Cards -->
            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;">
              ${[
                ['Approved Syllabi', `${k1}`, 'BSIT · BSCPE · BSIE', '#2563eb'],
                ['Compliance Rate', `${k2}%`, 'Pass threshold ≥ 79%', '#059669'],
                ['Pending Reviews', `${k3}`, '4-stage active queue', '#d97706'],
                ['Due This Week', `${k4}`, 'Philippine Time (PHT)', '#6366f1'],
              ].map(([title, val, note, col], idx) => {
                const cp = spring(t, s0 + 0.35 + idx * 0.08, 220, 17, 0.8);
                return `
                  <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px 18px;box-shadow:0 2px 6px rgba(15,23,42,0.04);transform:translateY(${((1 - cp) * 24).toFixed(1)}px);opacity:${clamp(cp * 1.5).toFixed(3)};">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <span style="font-size:13px;font-weight:600;color:#475569;">${title}</span>
                      <span style="width:10px;height:10px;border-radius:50%;background:${col};"></span>
                    </div>
                    <div class="tabular" style="font-size:34px;font-weight:800;letter-spacing:-0.04em;color:#0f172a;margin:8px 0 4px;">${val}</div>
                    <div style="font-size:12px;color:#64748b;font-weight:500;">${note}</div>
                  </div>`;
              }).join('')}
            </div>

            <!-- Lower Row: Deadlines + Usage + Quick Actions -->
            <div style="flex:1;display:grid;grid-template-columns:1.15fr 1fr 0.95fr;gap:14px;">
              <!-- Deadlines -->
              <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;gap:10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #f1f5f9;padding-bottom:8px;">
                  <strong style="font-size:15px;color:#0f172a;">Upcoming Deadlines</strong>
                  <span style="font-size:12px;color:#2563eb;font-weight:600;">PHT · Auto-reminders</span>
                </div>
                ${[
                  ['IT 204 · Comp. Programming 2', 'Submitted', 'approved'],
                  ['IT 203 · Data Structures', 'Due in 2 days', 'review'],
                  ['CPE 301 · Embedded Systems', 'Under Review', 'submitted'],
                  ['IE 210 · Operations Research', 'Due Dec 04', 'review'],
                ].map(([c, st, cls]) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:6px 0;border-bottom:1px solid #f8fafc;">
                    <span style="font-weight:600;color:#1e293b;">${c}</span>
                    <span class="pill ${cls}" style="font-size:11px;padding:3px 10px;">${st}</span>
                  </div>`).join('')}
              </div>

              <!-- Active Time Usage -->
              <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;justify-content:space-between;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <div>
                    <strong style="font-size:15px;color:#0f172a;">Time in App</strong>
                    <div style="font-size:26px;font-weight:800;color:#0f172a;letter-spacing:-0.03em;margin-top:4px;" class="tabular">3h 42m <span style="font-size:13px;font-weight:600;color:#d97706;">today</span></div>
                  </div>
                  <span style="padding:4px 10px;border-radius:8px;background:#2563eb;color:#fff;font-size:12px;font-weight:700;">7 Days</span>
                </div>
                <div style="display:flex;align-items:flex-end;gap:12px;height:130px;padding-top:16px;">
                  ${usageBars.map((h, i) => {
                    const bp = prog(t, s0 + 0.8 + i * 0.08, 0.55, easeOutExpo);
                    const isToday = i === 6;
                    return `
                      <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end;">
                        <div style="width:100%;height:${(h * bp).toFixed(1)}%;border-radius:6px 6px 3px 3px;background:${isToday ? 'linear-gradient(180deg,#f59e0b,#d97706)' : 'linear-gradient(180deg,#3b82f6,#2563eb)'};"></div>
                        <span style="font-size:11px;font-weight:600;color:${isToday ? '#b45309' : '#64748b'};">${usageDays[i]}</span>
                      </div>`;
                  }).join('')}
                </div>
              </div>

              <!-- Quick Actions -->
              <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;gap:10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #f1f5f9;padding-bottom:8px;">
                  <strong style="font-size:15px;color:#0f172a;">Quick Actions</strong>
                  <span style="font-size:12px;color:#64748b;">Customizable</span>
                </div>
                ${[
                  ['New Syllabus', 'Launch 7-step builder', true],
                  ['Import PDF', 'Auto-scan & prefill', false],
                  ['Run AI Checker', '6 quality areas · 79%', false],
                  ['Open AI Generator', 'Draft in 7 stages', false],
                ].map(([a, b, hi]) => {
                  const pulse = hi && t > s0 + 3.4 ? 1 + 0.04 * Math.sin((t - s0 - 3.4) * 14) : 1;
                  return `
                    <div style="padding:10px 12px;border-radius:10px;border:1.5px solid ${hi && t > s0 + 3.4 ? '#2563eb' : '#e2e8f0'};background:${hi && t > s0 + 3.4 ? '#eff6ff' : '#fafafa'};display:flex;justify-content:space-between;align-items:center;transform:scale(${pulse.toFixed(3)});">
                      <div>
                        <div style="font-size:13px;font-weight:700;color:${hi ? '#1d4ed8' : '#0f172a'};">${a}</div>
                        <div style="font-size:11px;color:#64748b;">${b}</div>
                      </div>
                      <span style="color:#2563eb;font-weight:800;">→</span>
                    </div>`;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ---------- SCENE 3: 7-STEP SYLLABUS BUILDER & PDF IMPORT (14.24 - 20.34s) ----------
export function renderBuilder(t) {
  const s0 = 14.24, s1 = 20.34;
  // Directional whip-pan enter from right -> vertical beam exit
  const enter = spring(t, s0, 200, 18, 0.85);
  const exit = prog(t, s1 - 0.34, 0.34, easeInCubic);

  const steps = [
    ['1', 'Course Information', 'Official code, units & prereqs locked from curriculum'],
    ['2', 'Learning Outcomes',  'Vision, Mission, EGAs, POs mapped to CLOs'],
    ['3', '18-Week Learning Plan', 'Weekly ILOs, activities, assessments & Value Webbing'],
    ['4', 'Course Requirements', 'Suggested directly from assessment tasks'],
    ['5', 'APA 7 References',   'Categorized sources + currency & live URL check'],
    ['6', 'Grading System',     'Real-time 100% component validation'],
    ['7', 'Review & Submit',    'Full official form preview + compliance check'],
  ];

  // Steps light up 1 through 7 from s0+0.55 to s0+3.05
  const doneCount = Math.min(7, Math.floor(norm(t, s0 + 0.55, s0 + 3.15) * 7.6));
  const activeIdx = Math.min(6, doneCount);

  // PDF scan laser sweeps between s0+3.15 and s0+4.85
  const scanP = prog(t, s0 + 3.15, 1.45, easeInOutCubic);
  const scanDone = t >= s0 + 4.60;
  const verP = prog(t, s0 + 4.65, 0.45, easeOutCubic);

  const tx = (1 - clamp(enter)) * 520;
  const blur = (1 - clamp(enter)) * 14 + exit * 16;

  return `
    <div class="scene" style="flex-direction:column;gap:24px;padding-top:30px;opacity:${(clamp(enter * 1.6) * (1 - exit)).toFixed(3)};transform:translateX(${tx.toFixed(1)}px) translateY(${(-exit * 140).toFixed(1)}px) scale(${(1 - exit * 0.08).toFixed(3)});filter:${blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : 'none'};">
      <div style="text-align:center;max-width:1280px;">
        <div class="eyebrow light" style="margin-bottom:10px;"><span class="dot"></span>02 · STRUCTURED BUILDER · PDF SMART IMPORT · VERSIONING</div>
        <div class="h-section" style="color:var(--ink);">Build in 7 guided steps — <span style="color:var(--blue);">or import a PDF.</span></div>
        <div class="sub-copy" style="color:var(--muted);margin-top:8px;">Autosaved drafts, curriculum-locked course metadata, refresh-safe PDF prefill, numbered versions (v1–v3) &amp; one-click DOCX/PDF export.</div>
      </div>

      <div style="width:1620px;display:grid;grid-template-columns:1.08fr 0.92fr;gap:28px;align-items:stretch;">
        <!-- LEFT: 7-Step Builder Stepper + 18-Week Alignment Ruler -->
        <div class="glass-light" style="padding:26px 28px;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <div>
              <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;color:var(--blue);">SYLLABUS BUILDER · IT 204</div>
              <div style="font-size:24px;font-weight:800;color:var(--ink);letter-spacing:-0.03em;">7-Step Institutional Form</div>
            </div>
            <span class="pill submitted">${doneCount} of 7 Complete</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:9px;">
            ${steps.map(([num, title, desc], i) => {
              const isDone = i < doneCount;
              const isNow = i === activeIdx && doneCount < 7;
              return `
                <div style="padding:11px 16px;border-radius:12px;border:1.5px solid ${isNow ? '#2563eb' : isDone ? '#bbf7d0' : '#e2e8f0'};background:${isNow ? '#eff6ff' : isDone ? '#f0fdf4' : '#ffffff'};display:flex;align-items:center;gap:14px;">
                  <span style="width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:14px;font-weight:800;flex:none;background:${isDone ? '#10b981' : isNow ? '#2563eb' : '#f1f5f9'};color:${isDone || isNow ? '#fff' : '#64748b'};">${isDone ? ICO.check('#fff', 15) : num}</span>
                  <div style="flex:1;min-width:0;">
                    <div style="font-size:16px;font-weight:700;color:#0f172a;">${title}</div>
                    <div style="font-size:13px;color:#64748b;">${desc}</div>
                  </div>
                  ${isDone ? '<span style="font-size:12px;font-weight:700;color:#059669;">Autosaved</span>' : isNow ? '<span style="font-size:12px;font-weight:700;color:#2563eb;">Active</span>' : ''}
                </div>`;
            }).join('')}
          </div>

          <!-- 18-Week Progress Ruler -->
          <div style="margin-top:16px;padding-top:14px;border-top:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;gap:14px;">
            <span style="font-size:13px;font-weight:700;color:#334155;">18-WEEK PLANNER</span>
            <div style="display:flex;gap:5px;flex:1;justify-content:flex-end;">
              ${Array.from({ length: 18 }, (_, k) => {
                const on = norm(t, s0 + 1.15, s0 + 2.8) * 18 > k;
                return `<span style="width:24px;height:18px;border-radius:4px;background:${on ? (k === 8 || k === 17 ? '#f59e0b' : '#2563eb') : '#e2e8f0'};"></span>`;
              }).join('')}
            </div>
          </div>
        </div>

        <!-- RIGHT: PDF Smart Import Scanner + Version History & Export -->
        <div style="display:flex;flex-direction:column;gap:20px;">
          <div class="glass-light" style="flex:1;padding:26px 28px;position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;color:var(--blue);">ALTERNATIVE WORKFLOW</div>
                <div style="font-size:24px;font-weight:800;color:var(--ink);letter-spacing:-0.03em;">PDF Upload &amp; Smart Scan</div>
              </div>
              <span class="pill ${scanDone ? 'approved' : 'submitted'}">${scanDone ? ICO.check('#047857', 14) + ' Prefilled &amp; Verified' : 'Scanning layout…'}</span>
            </div>

            <!-- Simulated Document Sheet with Laser Scan Beam -->
            <div style="position:relative;margin:16px 0;padding:22px;border-radius:16px;background:#f8fafc;border:1.5px dashed ${scanDone ? '#10b981' : '#93c5fd'};overflow:hidden;">
              <div style="display:flex;justify-content:space-between;margin-bottom:14px;">
                <strong style="font-family:var(--mono);font-size:15px;color:#0f172a;">IT204_Official_Syllabus.pdf</strong>
                <span style="font-size:13px;font-weight:600;color:#2563eb;">Refresh-safe job · Private</span>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                ${[
                  ['Sections I–V', 'Course Metadata Matched'],
                  ['Section VI', '5 CLOs → POs / EGAs Tagged'],
                  ['Section VII', '18 Weekly ILOs Extracted'],
                  ['Sections VIII–X', 'APA 7 Refs & 100% Grading'],
                ].map(([k, v], i) => {
                  const lit = scanP > i * 0.22 + 0.1;
                  return `
                    <div style="padding:12px 14px;border-radius:10px;background:${lit ? '#ffffff' : '#f1f5f9'};border:1px solid ${lit ? '#bfdbfe' : '#e2e8f0'};">
                      <div style="font-size:12px;font-weight:700;color:${lit ? '#2563eb' : '#94a3b8'};">${k}</div>
                      <div style="font-size:14px;font-weight:600;color:${lit ? '#0f172a' : '#94a3b8'};margin-top:3px;">${v}</div>
                    </div>`;
                }).join('')}
              </div>

              <!-- Animated Blue Optical Laser Beam -->
              ${!scanDone && scanP > 0 ? `
                <div style="position:absolute;left:0;right:0;top:${(scanP * 100).toFixed(1)}%;height:4px;background:linear-gradient(90deg,transparent,#2563eb,#38bdf8,#2563eb,transparent);box-shadow:0 0 28px 8px rgba(56,189,248,0.55);"></div>` : ''}
            </div>

            <div style="font-size:15px;color:#475569;font-weight:500;">
              Extracts structured sections directly into the form — even if you refresh mid-scan, your progress stays intact.
            </div>
          </div>

          <!-- Version History & Export Strip -->
          <div class="glass-light" style="padding:20px 24px;display:flex;align-items:center;justify-content:space-between;gap:18px;opacity:${(0.35 + 0.65 * verP).toFixed(3)};transform:translateY(${((1 - verP) * 18).toFixed(1)}px);">
            <div style="display:flex;align-items:center;gap:12px;">
              <span style="font-size:13px;font-weight:700;letter-spacing:0.08em;color:#64748b;">VERSION HISTORY</span>
              <span class="pill" style="background:#f1f5f9;color:#475569;">v1 Draft</span>
              <span style="color:#94a3b8;">→</span>
              <span class="pill review">v2 Revised</span>
              <span style="color:#94a3b8;">→</span>
              <span class="pill approved">v3 Approved</span>
            </div>
            <div style="display:flex;gap:10px;">
              <span style="padding:8px 14px;border-radius:10px;background:#0f172a;color:#fff;font-size:14px;font-weight:700;display:inline-flex;align-items:center;gap:7px;">${ICO.download('#38bdf8', 15)} .DOCX</span>
              <span style="padding:8px 14px;border-radius:10px;background:#2563eb;color:#fff;font-size:14px;font-weight:700;display:inline-flex;align-items:center;gap:7px;">${ICO.download('#fff', 15)} .PDF</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ---------- SCENE 4: AI SYLLABUS GENERATOR (20.34 - 25.42s) ----------
export function renderGenerator(t) {
  const s0 = 20.34, s1 = 25.42;
  const enter = spring(t, s0 + 0.04, 190, 17, 0.85);
  // Hero match-cut exit: cards fade out while the Gemini Emblem glides toward center-left for Scene 5!
  const exit = prog(t, s1 - 0.42, 0.42, easeInOutCubic);

  const stages = [
    ['1', 'Course Learning Outcomes', 'Aligning CLOs to Program Outcomes & EGAs'],
    ['2', 'Course Outline & Topics',  'Structuring 18 weeks of progressive mastery'],
    ['3', 'Learning Plan · Weeks 1–9','Writing Midterm ILOs, tasks & Value Webbing'],
    ['4', 'Learning Plan · Weeks 10–18','Writing Final ILOs, labs & capstone projects'],
    ['5', 'Requirements & Grading',   'Balancing components to exact 100%'],
    ['6', 'APA 7 References',         'Curating recent books & valid online sources'],
    ['7', 'Automated Self-Check',     'Pre-validating against institutional standards'],
  ];

  // 7 stages progress from s0+0.95 to s0+4.05
  const rawStage = norm(t, s0 + 0.95, s0 + 4.05) * 7;
  const stageIdx = Math.min(7, Math.floor(rawStage));
  const doneAll = stageIdx >= 7;
  const pct = doneAll ? 100 : Math.min(98, Math.round(norm(t, s0 + 0.85, s0 + 4.05) * 100));
  const shimmerPos = ((t * 140) % 240) - 40;

  return `
    <div class="scene" style="flex-direction:column;gap:26px;padding-top:26px;opacity:${(clamp(enter * 1.8) * (1 - exit)).toFixed(3)};transform:scale(${(0.92 + 0.08 * clamp(enter)).toFixed(3)});">
      <div style="text-align:center;max-width:1540px;">
        <div class="eyebrow dark" style="margin-bottom:10px;"><span class="dot"></span>03 · AI SYLLABUS GENERATOR</div>
        <div class="h-section" style="color:#ffffff;">Starting from scratch? <span style="background:linear-gradient(90deg,#60a5fa,#38bdf8,#a5b4fc);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">Drafted in 7 AI stages.</span></div>
        <div class="sub-copy" style="color:#94a3b8;margin-top:8px;">Generate a standards-compliant first draft tailored to official curriculum outcomes — ready to refine in the Builder.</div>
      </div>

      <div style="width:1540px;display:grid;grid-template-columns:1.15fr 0.85fr;gap:28px;align-items:stretch;">
        <!-- Live AI Generator Progress Card -->
        <div class="glass-dark" style="padding:32px 34px;display:flex;flex-direction:column;justify-content:space-between;border-color:${doneAll ? 'rgba(52,211,153,0.5)' : 'rgba(56,189,248,0.4)'};box-shadow:0 36px 100px rgba(0,0,0,0.65), 0 0 80px ${doneAll ? 'rgba(16,185,129,0.22)' : 'rgba(37,99,235,0.28)'};">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:20px;">
            <div style="display:flex;align-items:center;gap:20px;">
              ${geminiEmblemSVG(84, t, 'gen-emblem')}
              <div>
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="width:10px;height:10px;border-radius:50%;background:${doneAll ? '#34d399' : '#38bdf8'};box-shadow:0 0 14px ${doneAll ? '#34d399' : '#38bdf8'};"></span>
                  <span style="font-size:15px;font-weight:700;letter-spacing:0.08em;color:${doneAll ? '#6ee7b7' : '#7dd3fc'};text-transform:uppercase;">${doneAll ? 'FIRST DRAFT READY' : 'GENERATING SYLLABUS…'}</span>
                </div>
                <div style="font-size:30px;font-weight:800;color:#ffffff;letter-spacing:-0.03em;margin-top:4px;">IT 203 · Data Structures &amp; Algorithms</div>
                <div style="font-size:17px;color:#94a3b8;margin-top:4px;">${doneAll ? 'All 10 sections generated &amp; pre-aligned to BSIT outcomes' : stages[Math.min(6, stageIdx)][2]}</div>
              </div>
            </div>
            <div class="tabular" style="font-size:56px;font-weight:800;letter-spacing:-0.05em;color:${doneAll ? '#34d399' : '#ffffff'};">${pct}<span style="font-size:28px;color:#60a5fa;">%</span></div>
          </div>

          <!-- Luminous Progress Track -->
          <div style="margin:26px 0 22px;">
            <div style="width:100%;height:12px;border-radius:999px;background:rgba(148,163,184,0.16);overflow:hidden;">
              <div style="width:${pct}%;height:100%;border-radius:999px;background:${doneAll ? 'linear-gradient(90deg,#10b981,#34d399)' : 'linear-gradient(90deg,#2563eb,#38bdf8,#818cf8)'};box-shadow:0 0 24px rgba(56,189,248,0.65);"></div>
            </div>
          </div>

          <!-- Live Draft Content Preview -->
          <div style="padding:20px 22px;border-radius:16px;background:rgba(15,23,42,0.72);border:1px solid rgba(148,163,184,0.14);display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-family:var(--mono);font-size:13px;color:#7dd3fc;">GENERATED OUTPUT PREVIEW</span>
              <span class="pill ${doneAll ? 'dark-green' : 'dark-blue'}" style="font-size:12px;padding:4px 12px;">${doneAll ? 'Ready to Open in Builder' : 'Streaming structured JSON…'}</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div style="padding:12px 14px;border-radius:10px;background:rgba(30,41,59,0.75);border:1px solid rgba(148,163,184,0.12);">
                <div style="font-size:12px;color:#60a5fa;font-weight:700;">CLO 1 → PO-02 · EGA-03</div>
                <div style="font-size:14px;color:#e2e8f0;margin-top:4px;">Analyze algorithmic time &amp; space complexity for linear &amp; tree structures.</div>
              </div>
              <div style="padding:12px 14px;border-radius:10px;background:rgba(30,41,59,0.75);border:1px solid rgba(148,163,184,0.12);">
                <div style="font-size:12px;color:#34d399;font-weight:700;">WEEK 5 · VALUE WEBBING</div>
                <div style="font-size:14px;color:#e2e8f0;margin-top:4px;">Linked Lists Lab · Core Value: Interiority &amp; Precision</div>
              </div>
            </div>
            <!-- Animated shimmer skeleton strip while working -->
            <div style="height:10px;border-radius:999px;background:linear-gradient(90deg, rgba(148,163,184,0.10) ${shimmerPos - 30}%, rgba(56,189,248,0.35) ${shimmerPos}%, rgba(148,163,184,0.10) ${shimmerPos + 30}%);"></div>
          </div>
        </div>

        <!-- Right: 7-Stage Pipeline Rail -->
        <div class="glass-dark" style="padding:26px 28px;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:14px;font-weight:700;letter-spacing:0.14em;color:#7dd3fc;margin-bottom:10px;">7-STAGE PIPELINE</div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${stages.map(([num, title], i) => {
              const isDone = i < stageIdx;
              const isNow = i === stageIdx && !doneAll;
              return `
                <div style="padding:12px 16px;border-radius:12px;background:${isNow ? 'rgba(37,99,235,0.22)' : isDone ? 'rgba(16,185,129,0.12)' : 'rgba(15,23,42,0.55)'};border:1px solid ${isNow ? '#38bdf8' : isDone ? 'rgba(52,211,153,0.4)' : 'rgba(148,163,184,0.14)'};display:flex;align-items:center;gap:14px;">
                  <span style="width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:800;background:${isDone ? '#10b981' : isNow ? '#2563eb' : 'rgba(148,163,184,0.16)'};color:#fff;box-shadow:${isNow ? '0 0 18px #38bdf8' : 'none'};">${isDone ? ICO.check('#fff', 14) : num}</span>
                  <span style="font-size:16px;font-weight:700;color:${isDone || isNow ? '#f8fafc' : '#64748b'};flex:1;">${title}</span>
                  ${isNow ? '<span style="font-family:var(--mono);font-size:12px;color:#7dd3fc;">RUNNING</span>' : isDone ? '<span style="font-family:var(--mono);font-size:12px;color:#34d399;">DONE</span>' : ''}
                </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}
