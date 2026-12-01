import {
  ICO, clamp, easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo,
  geminiEmblemSVG, lerp, norm, prog, spring,
} from './motion.js';

// ---------- SCENE 5: HYBRID AI & DETERMINISTIC COMPLIANCE CHECKER (25.42 - 32.54s) ----------
export function renderChecker(t) {
  const s0 = 25.42, s1 = 32.54;
  const enter = spring(t, s0 + 0.02, 200, 18, 0.85);
  const exit = prog(t, s1 - 0.34, 0.34, easeInCubic);

  // Match-cut phase: emblem checks (25.42 - 26.85s), then ring pours up (26.85 - 28.05s)
  const checkDone = t >= s0 + 1.43;
  const ringP = prog(t, s0 + 1.43, 1.15, easeOutExpo);
  const score = Math.round(100 * ringP);
  const passed = score >= 79;
  const passPop = prog(t, s0 + 2.02, 0.45, easeOutBack);

  const R = 104;
  const C = 2 * Math.PI * R;
  const dashOffset = C * (1 - (score / 100));

  const areas = [
    ['Format Compliance',     20, 100],
    ['Content Completeness',  20, 100],
    ['CO–PO & EGA Alignment', 20, 100],
    ['Assessment Alignment',  15, 100],
    ['Contact Hours (18 Wks)',10, 100],
    ['Reference Currency',    15, 100],
  ];

  // Advisory Accept/Edit/Reject highlight at s0 + 4.95s
  const accepted = t >= s0 + 4.98;
  const recP = prog(t, s0 + 3.85, 0.45, easeOutCubic);

  return `
    <div class="scene" style="flex-direction:column;gap:24px;padding-top:30px;opacity:${(clamp(enter * 1.7) * (1 - exit)).toFixed(3)};transform:translateX(${(-exit * 560).toFixed(1)}px) scale(${(0.94 + 0.06 * clamp(enter)).toFixed(3)});filter:${exit > 0.02 ? `blur(${(exit * 18).toFixed(1)}px)` : 'none'};">
      <div style="text-align:center;max-width:1560px;">
        <div class="eyebrow light" style="margin-bottom:10px;"><span class="dot"></span>04 · HYBRID RULE ENGINE &amp; AI SEMANTIC CHECKER</div>
        <div class="h-section" style="color:var(--ink);">Verified across 6 quality areas — <span style="color:var(--blue);">before it’s submitted.</span></div>
        <div class="sub-copy" style="color:var(--muted);margin-top:8px;">Deterministic rule engine + semantic AI alignment, live URL verification &amp; Value Webbing. AI advises; humans always decide.</div>
      </div>

      <div style="width:1620px;display:grid;grid-template-columns:0.86fr 1.14fr;gap:28px;align-items:stretch;">
        <!-- LEFT: Score Ring Hero Card -->
        <div class="glass-light" style="padding:32px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;position:relative;overflow:hidden;">
          <div style="width:100%;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:14px;font-weight:700;color:#475569;">IT 204 · v2 CHECK</span>
            <span class="pill ${passed ? 'approved' : 'submitted'}">${passed ? ICO.check('#047857', 14) + ' Meets Standard' : 'Analyzing…'}</span>
          </div>

          <div style="position:relative;width:270px;height:270px;display:grid;place-items:center;margin:10px 0;">
            ${!checkDone ? `
              <div style="display:flex;flex-direction:column;align-items:center;gap:14px;">
                ${geminiEmblemSVG(134, t, 'chk-emb')}
                <div style="font-size:17px;font-weight:700;color:#2563eb;">Checking CLO–PO alignment &amp; URLs…</div>
              </div>
            ` : `
              <svg width="260" height="260" viewBox="0 0 260 260">
                <defs>
                  <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#10b981"/>
                    <stop offset="55%" stop-color="#059669"/>
                    <stop offset="100%" stop-color="#2563eb"/>
                  </linearGradient>
                </defs>
                <circle cx="130" cy="130" r="${R}" fill="none" stroke="#e2e8f0" stroke-width="18"/>
                <circle cx="130" cy="130" r="${R}" fill="none" stroke="url(#ringGrad)" stroke-width="18" stroke-linecap="round"
                  stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 130 130)"/>
              </svg>
              <div style="position:absolute;display:flex;flex-direction:column;align-items:center;">
                <div class="tabular" style="font-size:74px;font-weight:800;letter-spacing:-0.05em;color:#0f172a;line-height:1;">${score}<span style="font-size:34px;color:#059669;">%</span></div>
                <div style="font-size:19px;font-weight:800;color:#059669;margin-top:4px;letter-spacing:0.04em;">${passed ? 'EXCELLENT' : 'SCORING'}</div>
              </div>
              <!-- 79% Pass Line Callout Badge -->
              <div style="position:absolute;left:-26px;top:36px;padding:6px 14px;border-radius:999px;background:#0f172a;color:#ffffff;font-size:13px;font-weight:700;box-shadow:0 12px 24px rgba(15,23,42,0.22);opacity:${passed ? clamp(passPop).toFixed(3) : 0};transform:scale(${(0.7 + 0.3 * clamp(passPop)).toFixed(3)});">
                Pass Line · 79% ✓
              </div>
            `}
          </div>

          <div style="width:100%;display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div style="padding:12px 14px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;text-align:left;">
              <div style="font-size:12px;font-weight:700;color:#2563eb;display:flex;align-items:center;gap:6px;">${ICO.link('#2563eb', 14)} LIVE URL CHECK</div>
              <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:3px;">12 / 12 Links Valid</div>
            </div>
            <div style="padding:12px 14px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;text-align:left;">
              <div style="font-size:12px;font-weight:700;color:#059669;display:flex;align-items:center;gap:6px;">${ICO.shield('#059669', 14)} VALUE WEBBING</div>
              <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:3px;">Core Values Aligned</div>
            </div>
          </div>
        </div>

        <!-- RIGHT: 6 Weighted Quality Areas + Advisory Recommendation Controls -->
        <div style="display:flex;flex-direction:column;gap:20px;">
          <div class="glass-light" style="padding:26px 30px;display:flex;flex-direction:column;gap:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:21px;color:#0f172a;letter-spacing:-0.02em;">Six Weighted Quality Areas</strong>
              <span style="font-family:var(--mono);font-size:13px;font-weight:700;color:#2563eb;">100% WEIGHTED RUBRIC</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px 26px;">
              ${areas.map(([name, w, target], i) => {
                const bp = prog(t, s0 + 2.45 + i * 0.14, 0.72, easeOutExpo);
                const val = Math.round(target * bp);
                return `
                  <div style="display:flex;flex-direction:column;gap:7px;">
                    <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:15px;">
                      <span style="font-weight:700;color:#0f172a;">${name} <span style="color:#64748b;font-weight:600;">· ${w}%</span></span>
                      <strong class="tabular" style="color:${val >= 79 ? '#059669' : '#2563eb'};">${val}%</strong>
                    </div>
                    <div class="pbar-track"><div class="pbar-fill ${val >= 95 ? 'green' : ''}" style="width:${val}%;"></div></div>
                  </div>`;
              }).join('')}
            </div>
          </div>

          <!-- Human-in-the-loop Advisory Recommendation Card -->
          <div class="glass-light" style="flex:1;padding:24px 30px;display:flex;flex-direction:column;justify-content:space-between;border-color:${accepted ? '#86efac' : '#bfdbfe'};background:${accepted ? '#f0fdf4' : '#ffffff'};opacity:${(0.2 + 0.8 * recP).toFixed(3)};transform:translateY(${((1 - recP) * 24).toFixed(1)}px);">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="width:30px;height:30px;border-radius:9px;background:#eff6ff;color:#2563eb;display:grid;place-items:center;">${ICO.sparkle('#2563eb', 16)}</span>
                <div>
                  <strong style="font-size:17px;color:#0f172a;">AI Advisory Recommendation · Evidence-Backed</strong>
                  <div style="font-size:13px;color:#64748b;">Every AI suggestion quotes verbatim text — faculty &amp; reviewers stay in full control.</div>
                </div>
              </div>
              <span class="pill ${accepted ? 'approved' : 'submitted'}">${accepted ? 'Accepted & Logged ✓' : 'Advisory Only'}</span>
            </div>

            <div style="padding:14px 16px;border-radius:12px;background:#ffffff;border:1px solid #e2e8f0;font-size:15px;color:#334155;line-height:1.45;margin:12px 0;">
              “Strengthen <strong>Week 11 ILO</strong> verb from <em>understand</em> to <em>evaluate</em> to align with <strong>CLO 4</strong> and <strong>PO-05</strong>.”
            </div>

            <div style="display:flex;gap:12px;align-items:center;">
              <span style="padding:9px 20px;border-radius:10px;background:${accepted ? '#059669' : '#2563eb'};color:#fff;font-size:14px;font-weight:700;box-shadow:0 8px 20px rgba(37,99,235,0.25);transform:scale(${accepted ? 1.05 : 1});">${accepted ? '✓ Accepted' : 'Accept Draft'}</span>
              <span style="padding:9px 18px;border-radius:10px;background:#fff;border:1px solid #cbd5e1;color:#334155;font-size:14px;font-weight:700;">Edit Manually</span>
              <span style="padding:9px 18px;border-radius:10px;background:#fff;border:1px solid #fecaca;color:#b91c1c;font-size:14px;font-weight:700;">Reject</span>
              <span style="margin-left:auto;font-size:13px;font-weight:600;color:#64748b;">Logged to Audit Trail</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ---------- SCENE 6: 4-STAGE REVIEW CHAIN, MESSAGING & SIGNATURES (32.54 - 38.64s) ----------
export function renderReview(t) {
  const s0 = 32.54, s1 = 38.64;
  const enter = spring(t, s0 + 0.02, 195, 17, 0.85);
  const exit = prog(t, s1 - 0.36, 0.36, easeInCubic);

  // 4 stages clear on exact beats: 33.30, 34.32, 35.34, 36.36
  const clearTimes = [33.30, 34.32, 35.34, 36.36];
  const cleared = clearTimes.map((ct) => t >= ct);
  const clearedCount = cleared.filter(Boolean).length;
  const approved = cleared[3];

  // Gliding syllabus card glides left-to-right across the 4 stages
  const glideProgress = clearTimes.reduce((acc, ct) => acc + prog(t, ct - 0.15, 0.55, easeInOutCubic), 0) / 4;
  const cardX = -480 + glideProgress * 960;

  const stages = [
    ['STAGE 1', 'Dean',          'Curriculum & Program Check'],
    ['STAGE 2', 'Asst. VPAA',    'Academic Standards Check'],
    ['STAGE 3', 'LIC Director',  'Library & Reference Check'],
    ['STAGE 4', 'VPAA',          'Final Institutional Approval'],
  ];

  const collabP = prog(t, s0 + 3.9, 0.5, easeOutCubic);

  return `
    <div class="scene" style="flex-direction:column;gap:24px;padding-top:28px;opacity:${(clamp(enter * 1.7) * (1 - exit)).toFixed(3)};transform:scale(${(0.94 + 0.06 * clamp(enter) - exit * 0.16).toFixed(3)});filter:${exit > 0.02 ? `blur(${(exit * 14).toFixed(1)}px)` : 'none'};">
      <div style="text-align:center;max-width:1300px;">
        <div class="eyebrow light" style="margin-bottom:10px;"><span class="dot"></span>05 · 4-STAGE REVIEW CHAIN · COLLABORATION · DIGITAL SIGNATURES</div>
        <div class="h-section" style="color:var(--ink);">Four clear stages. <span style="color:var(--blue);">One final approval.</span></div>
        <div class="sub-copy" style="color:var(--muted);margin-top:8px;">Route syllabi sequentially from Dean to VPAA with threaded comments, real-time messaging, notifications &amp; official e-signatures.</div>
      </div>

      <!-- Gliding Active Syllabus Card -->
      <div style="width:1620px;display:flex;justify-content:center;position:relative;height:96px;align-items:center;">
        <div class="glass-light" style="width:620px;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;border:2px solid ${approved ? '#10b981' : '#2563eb'};box-shadow:0 24px 60px ${approved ? 'rgba(16,185,129,0.22)' : 'rgba(37,99,235,0.20)'};transform:translateX(${cardX.toFixed(1)}px) scale(${approved ? (1 + 0.06 * Math.sin(prog(t, 36.36, 0.45) * Math.PI)).toFixed(3) : 1});">
          <div style="display:flex;align-items:center;gap:14px;">
            <span style="width:44px;height:44px;border-radius:12px;background:${approved ? '#10b981' : '#2563eb'};color:#fff;display:grid;place-items:center;">${approved ? ICO.check('#fff', 22) : ICO.doc('#fff', 22)}</span>
            <div>
              <strong style="font-size:20px;color:#0f172a;">IT 204 · Computer Programming 2</strong>
              <div style="font-size:14px;color:#64748b;">BSIT · Version 2 · AI Score 100%</div>
            </div>
          </div>
          <span class="pill ${approved ? 'approved' : 'review'}" style="font-size:14px;padding:7px 14px;">${approved ? '✓ VPAA Approved' : 'Under Review'}</span>
        </div>
      </div>

      <!-- 4-Stage Ordered Chain Track -->
      <div style="width:1620px;display:grid;grid-template-columns:repeat(4,1fr);gap:20px;position:relative;">
        ${stages.map(([tag, role, desc], i) => {
          const isCleared = cleared[i];
          const isNow = !isCleared && i === clearedCount;
          const pop = isCleared ? Math.sin(prog(t, clearTimes[i], 0.35) * Math.PI) : 0;
          const isFinal = i === 3;
          return `
            <div class="glass-light" style="padding:22px 24px;border:2px solid ${isCleared ? (isFinal ? '#10b981' : '#2563eb') : isNow ? '#93c5fd' : '#e2e8f0'};background:${isCleared && isFinal ? '#ecfdf5' : '#ffffff'};transform:translateY(${(-pop * 12).toFixed(1)}px);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <span style="font-family:var(--mono);font-size:12px;font-weight:700;color:${isCleared ? (isFinal ? '#059669' : '#2563eb') : '#64748b'};">${tag}</span>
                <span style="width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:${isCleared ? (isFinal ? '#10b981' : '#2563eb') : isNow ? '#eff6ff' : '#f1f5f9'};color:${isCleared ? '#fff' : isNow ? '#2563eb' : '#94a3b8'};">
                  ${isCleared ? ICO.check('#fff', 16) : ICO.clock(isNow ? '#2563eb' : '#94a3b8', 15)}
                </span>
              </div>
              <div style="font-size:24px;font-weight:800;color:#0f172a;letter-spacing:-0.025em;">${role}</div>
              <div style="font-size:14px;color:#64748b;margin-top:4px;">${desc}</div>
              <div style="margin-top:14px;padding-top:10px;border-top:1px solid #f1f5f9;font-size:13px;font-weight:700;color:${isCleared ? (isFinal ? '#047857' : '#1d4ed8') : isNow ? '#d97706' : '#94a3b8'};">
                ${isCleared ? (isFinal ? 'Approved & Published' : 'Cleared & Forwarded →') : isNow ? 'Reviewing Now…' : 'Waiting in Queue'}
              </div>
            </div>`;
        }).join('')}
      </div>

      <!-- Lower Collaboration Trio: Comments + Per-Syllabus Chat + Template & Digital Signature -->
      <div style="width:1620px;display:grid;grid-template-columns:repeat(3,1fr);gap:20px;opacity:${(0.35 + 0.65 * collabP).toFixed(3)};transform:translateY(${((1 - collabP) * 22).toFixed(1)}px);">
        <div class="glass-light" style="padding:20px 24px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;gap:10px;color:#1d4ed8;font-weight:800;font-size:16px;">${ICO.chat('#2563eb', 18)} Threaded Review Comments</div>
          <div style="font-size:14px;color:#475569;line-height:1.45;">Approve, Reject, or Return for Revision with timestamped feedback &amp; read tracking right inside the syllabus.</div>
        </div>
        <div class="glass-light" style="padding:20px 24px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;gap:10px;color:#059669;font-weight:800;font-size:16px;">${ICO.bell('#059669', 18)} Real-Time Chat &amp; Desktop Alerts</div>
          <div style="font-size:14px;color:#475569;line-height:1.45;">Direct faculty-to-reviewer messaging per syllabus, unread counters, chime alerts &amp; Do Not Disturb controls.</div>
        </div>
        <div class="glass-light" style="padding:20px 24px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;gap:10px;color:#6366f1;font-weight:800;font-size:16px;">${ICO.pen('#6366f1', 18)} Custom Template &amp; E-Signatures</div>
          <div style="font-size:14px;color:#475569;line-height:1.45;">Customize official headers, sections &amp; sign-off blocks — with verified digital signatures stamped on export.</div>
        </div>
      </div>
    </div>
  `;
}

// ---------- SCENE 7: REPOSITORY, COMPLIANCE, ANALYTICS & ADMIN BENTO (38.64 - 44.75s) ----------
export function renderBento(t) {
  const s0 = 38.64, s1 = 44.75;
  const enter = spring(t, s0 + 0.02, 185, 17, 0.85);
  // Diagonal optical shutter wipe exit happens cleanly via Scene 8 clip-path overlay, so Bento stays crisp underneath!

  const tiles = [
    {
      eyebrow: 'SEARCHABLE ARCHIVE', title: 'Approved Repository', color: '#2563eb', d: 0.15,
      body: `
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">
          ${[['IT 202 · Comp. Prog 1', 'BSIT', 'v3'], ['IT 204 · Comp. Prog 2', 'BSIT', 'v2'], ['CPE 301 · Embedded Sys', 'BSCPE', 'v1']].map(([c, p, v]) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:9px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13px;">
              <strong style="color:#0f172a;">${c}</strong>
              <span style="display:flex;gap:6px;align-items:center;"><span style="color:#64748b;font-weight:600;">${p} · ${v}</span><span class="pill approved" style="font-size:11px;padding:2px 8px;">Approved</span></span>
            </div>`).join('')}
        </div>`,
    },
    {
      eyebrow: 'FACULTY TRACKING', title: 'Compliance Monitoring', color: '#059669', d: 0.30,
      body: () => {
        const pct = Math.round(92 * prog(t, s0 + 0.85, 1.1, easeOutExpo));
        return `
          <div style="margin-top:12px;display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="width:36px;height:36px;border-radius:50%;background:#eff6ff;color:#1d4ed8;font-weight:800;display:grid;place-items:center;font-size:13px;">JD</span>
                <div><strong style="font-size:15px;color:#0f172a;">Faculty Roster · CITE</strong><div style="font-size:12px;color:#64748b;">BSIT · BSCPE · BSIE</div></div>
              </div>
              <span class="pill approved" style="font-size:12px;">${pct}% On-Time</span>
            </div>
            <div class="pbar-track"><div class="pbar-fill green" style="width:${pct}%;"></div></div>
            <div style="font-size:13px;color:#475569;">Instant visibility into missing subjects, late submissions &amp; one-click email reminders.</div>
          </div>`;
      },
    },
    {
      eyebrow: 'QUALITY METRICS', title: 'Program Analytics', color: '#6366f1', d: 0.45,
      body: () => {
        const vals = [98, 94, 91, 96, 89];
        const labs = ['BSIT', 'BSCPE', 'BSIE', 'CLOs', 'Refs'];
        return `
          <div style="display:flex;align-items:flex-end;gap:14px;height:120px;margin-top:14px;">
            ${vals.map((v, i) => {
              const p = prog(t, s0 + 0.9 + i * 0.1, 0.7, easeOutExpo);
              return `
                <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;height:100%;justify-content:flex-end;">
                  <span class="tabular" style="font-size:12px;font-weight:800;color:#1e293b;">${Math.round(v * p)}%</span>
                  <div style="width:100%;height:${(v * 0.78 * p).toFixed(1)}%;border-radius:7px 7px 3px 3px;background:linear-gradient(180deg,#6366f1,#2563eb);"></div>
                  <span style="font-size:11px;font-weight:700;color:#64748b;">${labs[i]}</span>
                </div>`;
            }).join('')}
          </div>`;
      },
    },
    {
      eyebrow: 'ACCREDITATION READY', title: 'Reports & Exports', color: '#d97706', d: 0.60,
      body: `
        <div style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:14px;color:#475569;line-height:1.45;">Generate compliance summaries, program scorecards &amp; accreditation packages in seconds.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            <span class="pill submitted">${ICO.download('#1d4ed8', 13)} CSV Report</span>
            <span class="pill approved">${ICO.download('#047857', 13)} PDF Summary</span>
            <span class="pill review">AY Trend Modal</span>
          </div>
        </div>`,
    },
    {
      eyebrow: 'MASTER CATALOG', title: 'Curriculum & Assignments', color: '#0ea5e9', d: 0.75,
      body: `
        <div style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:14px;color:#475569;line-height:1.45;">Manage Programs, EGAs, POs, CLOs &amp; assign subjects to faculty — past syllabi auto-archive on reassignment.</div>
          <div style="display:flex;gap:8px;">
            <span style="padding:5px 12px;border-radius:8px;background:#eff6ff;color:#1d4ed8;font-weight:800;font-size:13px;">BSIT</span>
            <span style="padding:5px 12px;border-radius:8px;background:#f5f3ff;color:#6d28d9;font-weight:800;font-size:13px;">BSCPE</span>
            <span style="padding:5px 12px;border-radius:8px;background:#ecfdf5;color:#047857;font-weight:800;font-size:13px;">BSIE</span>
            <span style="padding:5px 12px;border-radius:8px;background:#f1f5f9;color:#334155;font-weight:700;font-size:13px;">Copy AY Catalog</span>
          </div>
        </div>`,
    },
    {
      eyebrow: 'GOVERNANCE', title: 'Users, Roles & Audit Log', color: '#0f172a', d: 0.90,
      body: `
        <div style="margin-top:12px;display:flex;flex-direction:column;gap:7px;">
          ${[
            ['VPAA approved IT 204 v2', '10:14 AM'],
            ['AI Check 100% persisted', '09:58 AM'],
            ['Dean set AY 2026–2027 deadline', '09:12 AM'],
          ].map(([act, tm]) => `
            <div style="display:flex;justify-content:space-between;font-size:13px;padding:6px 10px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;">
              <span style="color:#0f172a;font-weight:600;">${act}</span>
              <span style="font-family:var(--mono);color:#64748b;font-size:12px;">${tm}</span>
            </div>`).join('')}
        </div>`,
    },
  ];

  return `
    <div class="scene" style="flex-direction:column;gap:24px;padding-top:28px;opacity:${clamp(enter * 1.6).toFixed(3)};transform:perspective(2000px) rotateX(${((1 - clamp(enter)) * 16).toFixed(2)}deg) scale(${(0.90 + 0.10 * clamp(enter)).toFixed(3)});">
      <div style="text-align:center;max-width:1300px;">
        <div class="eyebrow light" style="margin-bottom:10px;"><span class="dot"></span>06 · REPOSITORY · COMPLIANCE · ANALYTICS · CURRICULUM · AUDIT</div>
        <div class="h-section" style="color:var(--ink);">Accreditation-ready, <span style="color:var(--blue);">every single day.</span></div>
        <div class="sub-copy" style="color:var(--muted);margin-top:8px;">Every approved syllabus is archived, monitored for compliance, measured across programs, and backed by a full audit log.</div>
      </div>

      <div style="width:1640px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,272px);gap:22px;">
        ${tiles.map((tile) => {
          const tp = spring(t, s0 + tile.d, 230, 18, 0.8);
          const bodyHtml = typeof tile.body === 'function' ? tile.body() : tile.body;
          return `
            <div class="glass-light" style="padding:24px 26px;display:flex;flex-direction:column;transform:translateY(${((1 - tp) * 48).toFixed(1)}px) scale(${(0.92 + 0.08 * clamp(tp)).toFixed(3)});opacity:${clamp(tp * 1.6).toFixed(3)};">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="width:9px;height:9px;border-radius:50%;background:${tile.color};"></span>
                <span style="font-family:var(--mono);font-size:12px;font-weight:700;letter-spacing:0.1em;color:${tile.color};">${tile.eyebrow}</span>
              </div>
              <div style="font-size:23px;font-weight:800;color:#0f172a;letter-spacing:-0.025em;margin-top:4px;">${tile.title}</div>
              ${bodyHtml}
            </div>`;
        }).join('')}
      </div>
    </div>
  `;
}

// ---------- SCENE 8: STUDENT COR OCR, BILINGUAL & DARK/AMOLED MODE (44.75 - 50.85s) ----------
export function renderStudentAndThemes(t) {
  const s0 = 44.75, s1 = 50.85;
  // Diagonal Optical Glass Shutter Wipe IN (44.75 - 45.35s)!
  const wipe = prog(t, s0, 0.58, easeInOutCubic);
  const exit = prog(t, s1 - 0.36, 0.36, easeInCubic);

  // Clip-path polygon sweeps diagonally from top-left to bottom-right
  const pA = lerp(-25, 130, wipe);
  const pB = lerp(-60, 100, wipe);
  const clip = wipe < 0.999
    ? `clip-path:polygon(0 0, ${pA.toFixed(1)}% 0, ${pB.toFixed(1)}% 100%, 0 100%);`
    : '';

  // COR OCR laser scan (45.25 - 46.85s)
  const ocrP = prog(t, s0 + 0.50, 1.55, easeInOutCubic);
  const ocrDone = t >= s0 + 2.08;

  // Bilingual switch English -> Filipino at 47.90s
  const langP = prog(t, 47.90, 0.48, easeInOutCubic);
  const isFil = langP > 0.5;

  // Appearance mode selector cycle (Light -> Dark -> AMOLED at 49.05s)
  const themeStep = t < 48.2 ? 0 : t < 49.05 ? 1 : 2;

  return `
    <div class="scene" style="${clip}background:radial-gradient(1200px 800px at 18% 12%, rgba(37,99,235,0.22), transparent 60%), radial-gradient(900px 650px at 85% 92%, rgba(56,189,248,0.16), transparent 55%), ${themeStep === 2 ? '#000000' : '#050914'};flex-direction:column;gap:24px;padding-top:28px;opacity:${(1 - exit).toFixed(3)};transform:scale(${(1 + exit * 0.14).toFixed(3)});filter:${exit > 0.02 ? `blur(${(exit * 14).toFixed(1)}px)` : 'none'};">
      <div style="text-align:center;max-width:1560px;">
        <div class="eyebrow dark" style="margin-bottom:10px;"><span class="dot"></span>07 · STUDENT COR OCR · BILINGUAL UI · ADAPTIVE THEMES</div>
        <div class="h-section" style="color:#ffffff;">Built for students too — <span style="color:#38bdf8;">in your language &amp; theme.</span></div>
        <div class="sub-copy" style="color:#94a3b8;margin-top:8px;">OCR-verified student registration, instant English / Filipino switching &amp; Light, Dark, and pure AMOLED modes on any screen.</div>
      </div>

      <div style="width:1620px;display:grid;grid-template-columns:1.04fr 0.96fr;gap:28px;align-items:stretch;">
        <!-- LEFT: Student Portal + Live COR OCR Laser Scan -->
        <div class="glass-dark" style="padding:28px 30px;display:flex;flex-direction:column;justify-content:space-between;border-color:${ocrDone ? 'rgba(52,211,153,0.48)' : 'rgba(56,189,248,0.35)'};">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:13px;font-weight:700;letter-spacing:0.14em;color:#7dd3fc;">STUDENT PORTAL · COR VERIFICATION</div>
              <div style="font-size:26px;font-weight:800;color:#ffffff;letter-spacing:-0.025em;margin-top:3px;">Upload COR → Verified by OCR</div>
            </div>
            <span class="pill ${ocrDone ? 'dark-green' : 'dark-blue'}">${ocrDone ? ICO.check('#6ee7b7', 14) + ' Enrollment Verified' : 'OCR Scanning…'}</span>
          </div>

          <!-- COR Card with Cyan Laser Scan Beam -->
          <div style="position:relative;margin:16px 0;padding:22px 24px;border-radius:16px;background:rgba(15,23,42,0.85);border:1.5px solid ${ocrDone ? 'rgba(52,211,153,0.45)' : 'rgba(56,189,248,0.38)'};overflow:hidden;">
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(148,163,184,0.16);padding-bottom:12px;margin-bottom:14px;">
              <div>
                <div style="font-family:var(--mono);font-size:14px;font-weight:700;color:#f8fafc;">CERTIFICATE OF REGISTRATION (COR)</div>
                <div style="font-size:13px;color:#94a3b8;margin-top:2px;">AY 2026–2027 · First Semester · Official Enrollment</div>
              </div>
              <span style="padding:5px 12px;border-radius:8px;background:rgba(37,99,235,0.28);color:#93c5fd;font-weight:800;font-size:13px;">BSIT · 2nd Year</span>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              ${[
                ['Program Matched', 'BSIT / BSCPE / BSIE'],
                ['Academic Year', '2026–2027 Active'],
                ['Subjects Unlocked', 'IT 202 · IT 203 · IT 204'],
                ['Student Access', 'Read-Only + Landscape PDF'],
              ].map(([k, v], i) => {
                const ok = ocrP > i * 0.22 + 0.1;
                return `
                  <div style="padding:11px 14px;border-radius:10px;background:${ok ? 'rgba(16,185,129,0.12)' : 'rgba(30,41,59,0.55)'};border:1px solid ${ok ? 'rgba(52,211,153,0.35)' : 'rgba(148,163,184,0.12)'};">
                    <div style="font-size:12px;color:${ok ? '#6ee7b7' : '#64748b'};font-weight:700;">${k}</div>
                    <div style="font-size:15px;color:${ok ? '#ffffff' : '#94a3b8'};font-weight:700;margin-top:2px;">${v}</div>
                  </div>`;
              }).join('')}
            </div>

            ${!ocrDone && ocrP > 0 ? `
              <div style="position:absolute;left:0;right:0;top:${(ocrP * 100).toFixed(1)}%;height:4px;background:linear-gradient(90deg,transparent,#38bdf8,#ffffff,#38bdf8,transparent);box-shadow:0 0 32px 10px rgba(56,189,248,0.65);"></div>` : ''}
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;font-size:15px;color:#cbd5e1;">
            <span>Students view &amp; download approved syllabi for their enrolled subjects only.</span>
            <span style="padding:8px 14px;border-radius:10px;background:#2563eb;color:#fff;font-size:13px;font-weight:700;white-space:nowrap;">${ICO.download('#fff', 14)} Download PDF</span>
          </div>
        </div>

        <!-- RIGHT: Instant English / Filipino Switch + Light / Dark / AMOLED Themes -->
        <div style="display:flex;flex-direction:column;gap:22px;">
          <!-- Bilingual Card -->
          <div class="glass-dark" style="flex:1;padding:26px 28px;display:flex;flex-direction:column;justify-content:space-between;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div style="display:flex;align-items:center;gap:10px;color:#7dd3fc;font-size:14px;font-weight:700;letter-spacing:0.12em;">${ICO.globe('#38bdf8', 18)} INSTANT BILINGUAL UI</div>
              <div style="display:flex;padding:4px;border-radius:999px;background:rgba(15,23,42,0.9);border:1px solid rgba(148,163,184,0.22);gap:4px;">
                <span style="padding:6px 16px;border-radius:999px;font-size:14px;font-weight:700;background:${!isFil ? '#2563eb' : 'transparent'};color:${!isFil ? '#fff' : '#94a3b8'};">English</span>
                <span style="padding:6px 16px;border-radius:999px;font-size:14px;font-weight:700;background:${isFil ? '#2563eb' : 'transparent'};color:${isFil ? '#fff' : '#94a3b8'};">Filipino</span>
              </div>
            </div>

            <div style="position:relative;height:132px;overflow:hidden;margin-top:12px;">
              <div style="position:absolute;inset:0;display:flex;align-items:center;font-size:28px;font-weight:700;line-height:1.32;color:#f8fafc;letter-spacing:-0.02em;transform:translateY(${(-langP * 110).toFixed(1)}%);opacity:${(1 - langP).toFixed(3)};">
                “Build, validate, review, approve, archive, and analyze undergraduate syllabi in one institutional system.”
              </div>
              <div style="position:absolute;inset:0;display:flex;align-items:center;font-size:27px;font-weight:700;line-height:1.32;color:#38bdf8;letter-spacing:-0.02em;transform:translateY(${((1 - langP) * 110).toFixed(1)}%);opacity:${langP.toFixed(3)};">
                “Bumuo, suriin, aprubahan, i-archive, at pag-aralan ang mga silabus ng undergraduate sa iisang sistema.”
              </div>
            </div>

            <div style="font-size:14px;color:#94a3b8;">Saved per account — switches every screen, label &amp; validation message instantaneously.</div>
          </div>

          <!-- Adaptive Appearance + Responsive Mobile Card -->
          <div class="glass-dark" style="padding:24px 28px;display:flex;flex-direction:column;gap:16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div style="font-size:14px;font-weight:700;letter-spacing:0.12em;color:#7dd3fc;">ADAPTIVE APPEARANCE &amp; MOBILE READY</div>
              <span class="pill dark-blue" style="font-size:12px;">Desktop · Tablet · Mobile</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;">
              ${[
                ['Light Mode', 'Crisp Geist white', '#f8fafc', '#0f172a', 0],
                ['Dark Mode',  'Low-glare slate',   '#0f172a', '#f8fafc', 1],
                ['AMOLED',     'Pure #000 contrast','#000000', '#38bdf8', 2],
              ].map(([name, sub, bg, fg, idx]) => {
                const active = themeStep === idx;
                return `
                  <div style="padding:14px 16px;border-radius:14px;background:${bg};border:2px solid ${active ? '#38bdf8' : 'rgba(148,163,184,0.22)'};box-shadow:${active ? '0 0 28px rgba(56,189,248,0.35)' : 'none'};transform:scale(${active ? 1.04 : 1});">
                    <div style="font-size:16px;font-weight:800;color:${fg};">${name}</div>
                    <div style="font-size:12px;color:${idx === 0 ? '#64748b' : '#94a3b8'};margin-top:3px;">${sub}</div>
                  </div>`;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ---------- SCENE 9: GRAND FINALE & CALL TO ACTION (50.85 - 57.00s) ----------
export function renderFinale(t) {
  const s0 = 50.85;
  const logoP = spring(t, s0 + 0.06, 190, 14, 0.85);
  const tagP  = spring(t, s0 + 1.30, 210, 16, 0.8);
  const ctaP  = spring(t, s0 + 2.15, 220, 15, 0.8);
  const pilP  = prog(t, s0 + 2.55, 0.55, easeOutCubic);

  // CTA Specular Sweep + Tap Ripple at 53.90s
  const sweep = lerp(-35, 135, prog(t, 53.20, 1.35, easeInOutCubic));
  const tapPressed = t >= 53.90 && t < 54.08;
  const rippleP = prog(t, 53.90, 0.65, easeOutCubic);

  // Smooth fade to obsidian in final 0.55s so social loop runs seamlessly back into Frame 0
  const fadeOut = prog(t, 56.45, 0.55, easeInCubic);

  const pillars = ['Build', 'Generate', 'Verify', 'Approve', 'Archive', 'Analyze'];

  const letters = [...'SyllBase'].map((ch, i) => {
    const lp = spring(t, s0 + 0.10 + i * 0.032, 230, 15, 0.7);
    return `<span style="display:inline-block;color:${i >= 4 ? '#60a5fa' : '#ffffff'};transform:translateY(${((1 - lp) * 76).toFixed(1)}px);opacity:${clamp(lp * 1.8).toFixed(3)};">${ch}</span>`;
  }).join('');

  return `
    <div class="scene" style="flex-direction:column;gap:30px;opacity:${(1 - fadeOut).toFixed(3)};">
      <!-- Radial Glow & Rings -->
      <div style="position:relative;display:flex;align-items:center;gap:34px;">
        <div style="position:relative;width:162px;height:162px;display:grid;place-items:center;">
          <div style="position:absolute;inset:-34px;border-radius:50%;background:radial-gradient(circle, rgba(37,99,235,0.55), transparent 72%);"></div>
          <img src="../public/cite-logo.png" style="width:154px;height:154px;transform:scale(${clamp(logoP, 0, 1.15).toFixed(3)}) rotate(${((1 - logoP) * 90).toFixed(1)}deg);filter:drop-shadow(0 20px 50px rgba(37,99,235,0.55));" />
        </div>
        <div style="font-size:176px;font-weight:800;letter-spacing:-0.055em;line-height:0.95;display:flex;">${letters}</div>
      </div>

      <div style="font-size:58px;font-weight:700;letter-spacing:-0.035em;background:linear-gradient(90deg,#e2e8f0,#7dd3fc,#60a5fa);-webkit-background-clip:text;-webkit-text-fill-color:transparent;opacity:${clamp(tagP * 1.6).toFixed(3)};transform:translateY(${((1 - tagP) * 32).toFixed(1)}px);">
        Syllabi, simplified.
      </div>

      <!-- 6-Pillar Feature Ribbon -->
      <div style="display:flex;gap:14px;align-items:center;opacity:${pilP.toFixed(3)};transform:translateY(${((1 - pilP) * 18).toFixed(1)}px);">
        ${pillars.map((p, i) => `
          <span style="padding:8px 20px;border-radius:999px;background:rgba(15,23,42,0.8);border:1px solid rgba(96,165,250,0.32);color:#e2e8f0;font-size:18px;font-weight:600;">${p}</span>
          ${i < pillars.length - 1 ? '<span style="color:#38bdf8;font-weight:800;">·</span>' : ''}
        `).join('')}
      </div>

      <!-- Shimmering CTA Pill + Tap Ripple -->
      <div style="position:relative;margin-top:16px;opacity:${clamp(ctaP * 1.6).toFixed(3)};transform:scale(${(0.84 + 0.16 * clamp(ctaP) * (tapPressed ? 0.96 : 1)).toFixed(3)});">
        <div style="position:relative;overflow:hidden;padding:22px 48px;border-radius:999px;background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#ffffff;font-size:30px;font-weight:700;letter-spacing:-0.015em;box-shadow:0 24px 70px rgba(37,99,235,0.55), inset 0 1px 0 rgba(255,255,255,0.32);display:flex;align-items:center;gap:14px;">
          <span>Sign in with your institutional account</span>
          <span style="font-size:32px;">→</span>
          <div style="position:absolute;top:-20%;bottom:-20%;left:${sweep.toFixed(1)}%;width:22%;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.45),transparent);transform:skewX(-22deg);"></div>
        </div>
        ${t >= 53.90 && rippleP < 1 ? `
          <div style="position:absolute;left:50%;top:50%;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:3px solid rgba(125,211,252,0.85);transform:scale(${(0.4 + rippleP * 2.2).toFixed(3)});opacity:${(1 - rippleP).toFixed(3)};pointer-events:none;"></div>` : ''}
      </div>

      <div style="font-size:20px;color:#64748b;font-weight:600;letter-spacing:0.06em;margin-top:6px;opacity:${pilP.toFixed(3)};">
        ENGLISH &amp; FILIPINO · LIGHT, DARK &amp; AMOLED · BUILT FOR UNDERGRADUATE PROGRAMS
      </div>
    </div>
  `;
}
