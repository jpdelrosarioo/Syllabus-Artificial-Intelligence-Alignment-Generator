// SyllBase promo, version 2: a story cut (problem -> build -> check -> generate -> approve -> prove -> call to action) in the app's own
// design language (Geist: light #fafafa canvas, hairline borders, one blue accent), timed to the words of the voiceover (src/v2/vo.json,
// ElevenLabs Scribe word timestamps). Every product element is the app's real component markup and CSS (src/app-ui), and every fact and
// number is one the app really has: the 18-week plan (lib/syllabusModel.js), the 7 builder steps (STEPS), the review chain dean -> Asst. VPAA
// -> LIC Director -> VPAA (lib/reviewView.js), the six quality areas and the 79 % pass line, the stored IT 204 check (100 %, Excellent), the
// Repository row of IT 202, the faculty compliance card, and the English / Filipino strings of src/i18n.
// One layout serves three frames: `wide` 1920x1080, `square` 1080x1080 and `tall` 1080x1920 (the Root registers all three).
import React from 'react';
import { AbsoluteFill, Audio, Easing, Img, Sequence, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Icon, NO_MOTION, t, tr } from '../app-ui/AppChrome.jsx';
import { CHECKER_TIMES, CheckerFeature, GENERATOR_TIMES, GeminiEmblem, GeneratorFeature } from '../app-ui/Features.jsx';
import { CameraMotionBlur } from '@remotion/motion-blur';
import vo from './vo.json';
import { TAIL, cutsOf, lineOf, teaserSegments, wordOf } from './cuts.mjs';

// ---------- design tokens (app theme.css) ----------
const INK = '#171717';
const MUTED = '#666666';
const LINE = '#ebebeb';
const BG = '#fafafa';
const BLUE = '#2563eb';
const NIGHT = '#0a0a0a';
const FONT = 'Geist, system-ui, sans-serif';
const SHADOW = '0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.08)';
const SMOOTH = Easing.bezier(0.22, 1, 0.36, 1);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const prog = (time, start, dur, ease = SMOOTH) => ease(Math.min(1, Math.max(0, (time - start) / dur)));
const loop = (time, period) => (((time % period) + period) % period) / period;

// ---------- the voiceover's clock (src/v2/cuts.mjs, shared with the caption scripts) ----------
const line = (id) => lineOf(vo, id);
const word = (id, text, nth = 0) => wordOf(vo, id, text, nth);
const CUT = cutsOf(vo);
export { TAIL };

// ---------- layout ----------
function useStage() {
  const { width: w, height: h } = useVideoConfig();
  const tall = h > w * 1.5; // 9:16 only: 4:5 (1080x1350) and 1:1 use the square layout
  const square = !tall && h > w * 0.8;
  const u = tall ? w / 1150 : square ? w / 1400 : w / 1920; // one design pixel
  return { w, h, tall, square, wide: !tall && !square, u };
}

// The app's components at a readable size: a fixed-width box of app UI, zoomed as one piece (CSS zoom scales its layout box too).
const AppPiece = ({ width, scale, children, style }) => (
  <div className="mg-app" style={{ width, zoom: scale, fontFamily: FONT, ...style }}>
    {children}
  </div>
);

// Light canvas: the app's background with a hairline grid that draws on from the centre (the signature transition).
const Canvas = ({ time, from, dark = false, draw = 0.7 }) => {
  const { u, w, h } = useStage();
  if (!dark) return null; // light scenes sit on the shared Atmosphere
  const p = prog(time, from, draw);
  const cell = 64 * u;
  const lineColor = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.055)';
  return (
    <AbsoluteFill style={{ position: 'fixed', inset: 0, background: 'transparent', overflow: 'hidden' }}>{/* the dark fill itself is Picture's full-frame stage */}
      <AbsoluteFill style={{
        backgroundImage: `linear-gradient(${lineColor} 1px, transparent 1px), linear-gradient(90deg, ${lineColor} 1px, transparent 1px)`,
        backgroundSize: `${cell}px ${cell}px`, backgroundPosition: `${(w / 2) % cell}px ${(h / 2) % cell}px`,
        clipPath: `circle(${p * 75}% at 50% 50%)`,
        maskImage: 'radial-gradient(ellipse at center, black 35%, transparent 85%)',
      }} />
      <AbsoluteFill style={{ background: dark ? 'radial-gradient(900px 600px at 50% 40%, rgba(37,99,235,0.22), transparent 70%)' : 'radial-gradient(1000px 700px at 50% 30%, rgba(37,99,235,0.07), transparent 70%)' }} />
    </AbsoluteFill>
  );
};

// A short whip between beats: the outgoing scene slides and blurs out, the next slides in (used for build->check only).
const whip = (time, start, end, dir = 1) => {
  const i = prog(time, start, 0.32);
  const o = prog(time, end - 0.22, 0.22, Easing.in(Easing.cubic));
  return { opacity: Math.min(i * 2, 1 - o), transform: `translateX(${(1 - i) * 260 * dir - o * 320 * dir}px)`, filter: i < 1 || o > 0 ? `blur(${(1 - i) * 18 + o * 22}px)` : undefined };
};

// ---------- 1. hook: the size of the job (dark) ----------
const Stat = ({ time, at, value, label, children, u }) => {
  const { fps } = useVideoConfig();
  const { tall } = useStage();
  const p = spring({ frame: (time - at + 0.1) * fps, fps, config: { damping: 13, stiffness: 240, mass: 0.6 } });
  const c = Math.max(0, (1 - p) * 22);
  if (time < at - 0.12) return <div style={{ flex: 1 }} />;
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 * u, opacity: Math.min(1, p * 2) }}>
      <div style={{
        fontFamily: FONT, fontWeight: 800, fontSize: (tall ? 170 : 230) * u, lineHeight: 0.9, letterSpacing: '-0.06em', color: '#fff',
        transform: `scale(${1.35 - 0.35 * p})`, filter: `blur(${(1 - p) * 14}px)`,
        textShadow: `${-c}px 0 0 rgba(255,40,110,0.7), ${c}px 0 0 rgba(40,200,255,0.7)`,
      }}><Odometer value={value} p={p} /></div>
      <div style={{ fontFamily: FONT, fontWeight: 600, fontSize: 40 * u, color: '#a3a3a3', letterSpacing: '-0.01em' }}>{label}</div>
      <div style={{ height: 70 * u, display: 'flex', alignItems: 'center' }}>{children}</div>
    </div>
  );
};

// the 18-week ruler of a CLO card (src/views/builder2/parts.jsx), the 7 numbered steps, the 4 review stages
const WeekRuler = ({ time, at, u, light = false }) => (
  <div style={{ display: 'flex', gap: 5 * u }}>
    {Array.from({ length: 18 }, (_, k) => {
      const on = time >= at + 0.05 + k * 0.035;
      return <i key={k} style={{ width: 13 * u, height: 30 * u, borderRadius: 3 * u, background: on ? BLUE : light ? LINE : 'rgba(255,255,255,0.14)', transform: `scaleY(${on ? 1 : 0.55})` }} />;
    })}
  </div>
);
const StepDots = ({ time, at, u, light = false }) => (
  <div style={{ display: 'flex', gap: 10 * u }}>
    {Array.from({ length: 7 }, (_, k) => {
      const on = time >= at + 0.05 + k * 0.06;
      return <span key={k} style={{ width: 34 * u, height: 34 * u, borderRadius: '50%', display: 'grid', placeItems: 'center', fontFamily: FONT, fontSize: 15 * u, fontWeight: 600, background: on ? BLUE : 'transparent', color: on ? '#fff' : light ? MUTED : '#737373', border: `${1.5 * u}px solid ${on ? BLUE : light ? LINE : '#404040'}`, transform: `scale(${on ? 1 : 0.8})` }}>{k + 1}</span>;
    })}
  </div>
);
const CHAIN = ['Dean', 'Asst. VPAA', 'LIC Director', 'VPAA'];
const ChainBar = ({ time, at, u, light = false }) => (
  <div style={{ display: 'flex', gap: 8 * u }}>
    {CHAIN.map((name, k) => {
      const on = time >= at + 0.05 + k * 0.09;
      return <span key={name} style={{ width: 92 * u, paddingTop: 8 * u, borderTop: `${3 * u}px solid ${on ? BLUE : light ? LINE : '#404040'}`, fontFamily: FONT, fontSize: 14 * u, fontWeight: 600, color: on ? (light ? INK : '#e5e5e5') : '#737373', textAlign: 'left' }}>{tr(name)}</span>;
    })}
  </div>
);

const Hook = ({ time }) => {
  const st = useStage();
  const { u } = st;
  const a = word('hook', 'Eighteen'); const b = word('hook', 'Seven'); const c = word('hook', 'Four');
  const out = prog(time, CUT.brand - 0.28, 0.28, Easing.in(Easing.cubic));
  const kick = [a, b, c].reduce((s, h) => s + (time >= h && time < h + 0.25 ? (1 - (time - h) / 0.25) : 0), 0);
  const sx = (random('hx' + Math.round(time * 30)) - 0.5) * 18 * u * kick;
  const sy = (random('hy' + Math.round(time * 30)) - 0.5) * 12 * u * kick;
  return (
    <AbsoluteFill>
      <Canvas time={time} from={0} dark />
      <AbsoluteFill style={{
        flexDirection: st.wide ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', padding: `${120 * u}px ${100 * u}px`, gap: 40 * u,
        transform: `translate(${sx}px, ${sy}px) scale(${1 - out * 0.35})`, opacity: 1 - out, filter: out > 0 ? `blur(${out * 16}px)` : undefined,
      }}>
        <Stat time={time} at={a} value="18" label={tr('weeks')} u={u}><WeekRuler time={time} at={a} u={u} /></Stat>
        <Stat time={time} at={b} value="7" label={tr('steps')} u={u}><StepDots time={time} at={b} u={u} /></Stat>
        <Stat time={time} at={c} value="4" label={tr('sign-offs')} u={u}><ChainBar time={time} at={c} u={u} /></Stat>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 2. brand: three jobs dock into one card, then the name ----------
const Brand = ({ time }) => {
  const st = useStage();
  const { u, fps } = { ...st, fps: 30 };
  const s0 = CUT.brand;
  const dock = (k) => spring({ frame: (time - s0 - 0.35 - k * 0.18) * fps, fps, config: { damping: 15, stiffness: 150, mass: 0.8 } });
  const card = spring({ frame: (time - s0 - 0.1) * fps, fps, config: { damping: 16, stiffness: 140 } });
  const name = word('brand', 'This');
  const sb = word('brand', 'SyllBase');
  const swap = prog(time, name - 0.1, 0.45, Easing.inOut(Easing.cubic));
  const logo = spring({ frame: (time - name) * fps, fps, config: { damping: 11, stiffness: 140 } });
  const ring = prog(time, sb, 0.7, Easing.out(Easing.cubic));
  const from = [[-700, -260], [700, 0], [-700, 260]];
  const rows = [
    ['Learning Plan', <WeekRuler key="r" time={time} at={s0} u={u} light />],
    ['Steps', <StepDots key="d" time={time} at={s0} u={u} light />],
    ['Review', <ChainBar key="c" time={time} at={s0} u={u} light />],
  ];
  const letters = [...'SyllBase'];
  return (
    <AbsoluteFill>
      <Canvas time={time} from={s0} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{
          width: 760 * u, padding: 34 * u, borderRadius: 16 * u, background: '#fff', border: `1px solid ${LINE}`, boxShadow: SHADOW, fontFamily: FONT,
          transform: `perspective(1600px) rotateX(${(1 - card) * 18}deg) scale(${(0.9 + card * 0.1) * (1 - swap * 0.25)})`, opacity: Math.min(1, card * 1.5) * (1 - swap),
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 22 * u }}>
            <div>
              <div style={{ fontSize: 30 * u, fontWeight: 700, color: INK, letterSpacing: '-0.02em' }}>IT 204</div>
              <div style={{ fontSize: 16 * u, color: MUTED, marginTop: 4 * u }}>COMPUTER PROGRAMMING 2 (INTERMEDIATE PROGRAMMING)</div>
            </div>
            <span style={{ fontSize: 14 * u, color: MUTED, border: `1px solid ${LINE}`, borderRadius: 999, padding: `${4 * u}px ${12 * u}px` }}>BSIT · v2</span>
          </div>
          {rows.map(([label, motif], k) => {
            const p = dock(k);
            return (
              <div key={label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 * u, padding: `${16 * u}px 0`, borderTop: `1px solid ${LINE}`, transform: `translate(${(1 - p) * from[k][0] * u}px, ${(1 - p) * from[k][1] * u}px) rotate(${(1 - p) * (k - 1) * 8}deg)`, opacity: Math.min(1, p * 1.4) }}>
                <span style={{ fontSize: 17 * u, fontWeight: 600, color: INK }}>{tr(label)}</span>
                {motif}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
      {time >= name - 0.1 && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: st.tall ? 'column' : 'row', gap: 36 * u }}>
          <div style={{ position: 'absolute', width: 620 * u, height: 620 * u, borderRadius: '50%', border: `${3 * u}px solid ${BLUE}`, transform: `scale(${0.3 + ring * 1.6})`, opacity: time >= sb ? (1 - ring) * 0.45 : 0 }} />
          <Img src={staticFile('cite-logo.png')} style={{ width: 170 * u, height: 170 * u, transform: `scale(${logo}) rotate(${(1 - logo) * -60}deg)` }} />
          <div style={{ display: 'flex', fontFamily: FONT, fontWeight: 800, fontSize: 190 * u, letterSpacing: '-0.05em', color: INK, lineHeight: 1 }}>
            {letters.map((ch, i) => {
              const p = spring({ frame: (time - name - 0.12 - i * 0.035) * fps, fps, config: { damping: 14, stiffness: 170, mass: 0.7 } });
              return <span key={i} style={{ display: 'inline-block', transform: `translateY(${(1 - p) * 90 * u}px)`, opacity: Math.min(1, p * 2), color: i >= 4 ? BLUE : INK, filter: `blur(${(1 - p) * 8}px)` }}>{ch}</span>;
            })}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// ---------- 3. build: the builder's stepper (src/views/builder2/index.jsx, nav.stepper) ----------
const STEP_TITLES = ['Course Information', 'Learning Outcomes', 'Learning Plan', 'Course Requirements', 'References', 'Grading System'];
const STEP_FORM = ['I–V', 'VI', 'VII', 'VIII', 'IX', 'X', 'Form'];
const STEP_SUB = [
  'Identify the course. School year and college are filled in for you.',
  'The institution’s vision, mission, graduate attributes and program outcomes, then your course learning outcomes tagged to them.',
  'One row per week or week range. Tag every ILO with the outcomes it builds.',
  'What students must complete. Suggestions come from your assessment tasks.',
  'Group references the way the form does. Older sources are marked.',
  'Components must total 100%. The formulas follow from them and from your exam rows.',
  'Check the finished form against the template and read it through.',
];
const Build = ({ time }) => {
  const st = useStage();
  const { u } = st;
  const s0 = CUT.build; const s1 = CUT.check;
  const first = word('build', 'step'); const last = word('build', 'grading');
  const doneAt = (i) => first + ((last + 0.35 - first) / 6) * i; // steps 1-6 complete across "step by step ... to grading"
  const done = Array.from({ length: 7 }, (_, i) => i < 6 && time >= doneAt(i) + 0.3);
  const active = Math.min(6, done.filter(Boolean).length);
  const count = done.filter(Boolean).length;
  const titles = [...STEP_TITLES.map((x) => tr(x)), t('publication.reviewSyllabus')];
  const pin = prog(time, doneAt(Math.max(0, active - 1)) + 0.3, 0.3);
  const w = whip(time, s0, s1, 1);
  const tilt = interpolate(time, [s0, s1], [-14, -4], clamp);
  return (
    <AbsoluteFill>
      <Canvas time={time} from={s0 - 1} draw={0.01} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: st.wide ? 'row' : 'column', gap: 70 * u, ...w }}>
        <div style={{ transform: `perspective(1800px) rotateY(${st.wide ? tilt : 0}deg)` }}>
          <AppPiece width={250} scale={2.45 * u * (st.tall ? 0.8 : 1)} style={{ background: '#fff', borderRadius: 12, border: `1px solid ${LINE}`, boxShadow: SHADOW, padding: 10 }}>
            <style>{NO_MOTION}</style>
            <nav className="stepper" aria-label={t('ui.steps_cdde4f')} style={{ position: 'static', boxShadow: 'none', border: 0, margin: 0 }}>
              {titles.map((title, i) => {
                const k = done[i] ? 'done' : 'todo';
                return (
                  <button key={i} type="button" className={(i === active ? 'active ' : '') + (k === 'done' ? 'done' : '')}>
                    <span>{i + 1}</span>{title}<i>{k === 'done' ? '✓' : '›'}</i>
                  </button>
                );
              })}
              <div className="prog">{count + t('ui.of_607f2d') + 7 + t('ui.complete_f37486')}</div>
            </nav>
          </AppPiece>
        </div>
        <div style={{ width: (st.wide ? 640 : 820) * u, fontFamily: FONT, opacity: pin, transform: `translateY(${(1 - pin) * 24 * u}px)` }}>
          <div style={{ fontSize: 22 * u, fontWeight: 700, letterSpacing: '0.12em', color: BLUE }}>{tr('STEP') + ' ' + (active + 1) + ' ' + tr('OF') + ' 7 · ' + tr('FORM SECTION') + ' ' + STEP_FORM[active]}</div>
          <div style={{ overflow: 'hidden', margin: `${12 * u}px 0`, paddingBottom: 6 * u }}><div style={{ fontSize: 76 * u, fontWeight: 700, letterSpacing: '-0.035em', color: INK, lineHeight: 1.05, transform: `translateY(${(1 - pin) * 105}%)` }}>{titles[active]}</div></div>
          <div style={{ fontSize: 28 * u, color: MUTED, lineHeight: 1.45 }}>{tr(STEP_SUB[active])}</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 4. check (hero): Gemini emblem -> score ring -> the six areas ----------
const AREAS = [['Format Compliance', 20], ['Content Completeness', 20], ['CO–PO Alignment', 20], ['Assessment Alignment', 15], ['Contact Hours', 10], ['Reference Currency', 15]];
const RING = 132; const RR = 55; const RC = 2 * Math.PI * RR;
const THINK = [0, 1, 2, 3, 4].map((i) => t('aiChecker.thinking.' + i));
const CheckCore = ({ time }) => {
  const st = useStage();
  const { u } = st;
  const s0 = CUT.check; const s1 = CUT.generate;
  const fillAt = word('check', 'scores'); const areasAt = word('check', 'six'); const passAt = word('check', 'seventy');
  const checking = time < fillAt;
  const fill = prog(time, fillAt, 0.9); // cmpArcPourUp 0.9s, ease-smooth
  const score = 100 * fill;
  const stage = Math.min(4, Math.floor(Math.max(0, time - s0) / 0.3));
  const shimmer = 120 - 240 * loop(time, 2.2);
  const passed = score >= 79;
  const passPulse = prog(time, passAt, 0.6);
  const tick = (79 / 100) * 360 - 90; const tr79 = (tick * Math.PI) / 180;
  const w = whip(time, s0, s1 + 0.5, 1);
  const out = prog(time, s1 - 0.25, 0.25, Easing.in(Easing.cubic)); // ring and areas leave; the emblem carries into the Generator
  return (
    <AbsoluteFill>
      <Canvas time={time} from={s0 - 1} draw={0.01} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: st.wide ? 'row' : 'column', gap: (st.wide ? 90 : 30) * u, opacity: w.opacity, transform: w.transform, filter: w.filter }}>
        <div style={{ position: 'relative', opacity: 1 - out }}>
          <AppPiece width={300} scale={2.6 * u * (st.wide ? 1 : st.tall ? 0.62 : 0.6)}>
            <style>{NO_MOTION}</style>
            <div className={'cmp' + (checking ? ' is-checking' : '')}>
              <div className="cmp-top" style={{ flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                {checking ? (
                  <div className="big-ring cmp-ring checking"><div><GeminiEmblem size={98} time={time} since={s0} id="v2-chk" /></div></div>
                ) : (
                  <div style={{ position: 'relative' }}>
                  {/* the pass line, marked where it sits on the ring (a motion-graphic callout, not app UI) */}
                  <div style={{ position: 'absolute', left: 60 + Math.cos(tr79) * 72, top: 60 + Math.sin(tr79) * 72, transform: `translate(-100%, -50%) scale(${(passed ? 1 : 0.6) * (1 + 0.15 * Math.sin(passPulse * Math.PI))})`, opacity: passed ? 1 : 0, display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', zIndex: 2 }}>
                    <span style={{ padding: '2px 7px', borderRadius: 999, background: INK, color: '#fff', fontSize: 10, fontWeight: 600 }}>{tr('Pass line') + ' 79%'}</span>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#fff', border: `2px solid ${INK}` }} />
                  </div>
                  <div className="big-ring cmp-ring has-svg good is-filling" style={{ '--p': `${score * 3.6}deg` }}>
                    <svg className="cmp-ring-svg" viewBox={`0 0 ${RING} ${RING}`}>
                      <defs><linearGradient id="v2-ring" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="var(--ring-accent-hi)" /><stop offset="100%" stopColor="var(--ring-accent)" /></linearGradient></defs>
                      <circle className="cmp-ring-track" cx={RING / 2} cy={RING / 2} r={RR} fill="none" strokeWidth="10" />
                      {score > 0 && <circle className="cmp-ring-arc" cx={RING / 2} cy={RING / 2} r={RR} fill="none" stroke="url(#v2-ring)" strokeWidth="10" strokeLinecap="round" strokeDasharray={RC.toFixed(2)} strokeDashoffset={(RC * (1 - score / 100)).toFixed(2)} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />}
                    </svg>
                    <div className="cmp-ring-core"><strong>{Math.round(score)}<span className="cmp-ring-pct">%</span></strong><small className="cmp-ring-band">{tr('Excellent')}</small></div>
                  </div>
                  </div>
                )}
                <div className="cmp-head" style={{ marginTop: 10 }}>
                  <p className="cmp-line">{checking ? t('ui.checking_your_syllabus_1278c5') : tr('Meets the standard (pass line 79%).')}</p>
                  {checking && <p className="cmp-thinking-line" style={{ backgroundPosition: `${shimmer}% 0` }}>{THINK[stage]}</p>}
                </div>
              </div>
            </div>
          </AppPiece>
        </div>
        <div style={{ width: 620 * u, opacity: (1 - out) * prog(time, areasAt - 0.15, 0.3), transform: `translateY(${(1 - prog(time, areasAt - 0.15, 0.4)) * 30 * u}px)` }}>
          <div style={{ fontFamily: FONT, fontSize: 19 * u, fontWeight: 700, letterSpacing: '0.18em', color: BLUE, marginBottom: 14 * u, display: 'flex', alignItems: 'center', gap: 12 * u }}><span style={{ width: 36 * u * prog(time, areasAt, 0.5), height: 2 * u, background: BLUE }} />{tr('SIX QUALITY AREAS · WEIGHTED')}</div>
          <AppPiece width={400} scale={1.55 * u * (st.wide ? 1 : st.tall ? 0.95 : 0.9)} style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, padding: '18px 20px', boxShadow: SHADOW, transformOrigin: 'left center' }}>
            <div className="radar-like">
              {AREAS.map(([name, weight], k) => {
                const p = prog(time, areasAt + k * 0.12, 0.5);
                const v = Math.round(100 * prog(time, areasAt + k * 0.12 + 0.15, 0.7));
                return (
                  <div key={name} className="progress-row" style={{ opacity: p, transform: `translateX(${(1 - p) * 40}px)` }}>
                    <div><span>{tr(name)} <small style={{ color: MUTED }}>· {weight}%</small></span><b>{v}%</b></div>
                    <div className="geist-progress is-default"><span className="geist-progress-fill" style={{ width: `${v}%` }} /></div>
                  </div>
                );
              })}
            </div>
          </AppPiece>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 5. generate: the emblem carries over (match cut), then the 7 server stages ----------
const GEN_STAGES = ['clos', 'outline', 'weeks1', 'weeks2', 'admin', 'references', 'check'];
const GenerateCore = ({ time }) => {
  const st = useStage();
  const { u } = st;
  const s0 = CUT.generate; const s1 = CUT.approve;
  const startAt = word('generate', 'The'); const endAt = line('generate').end - 0.15;
  const stageLen = (endAt - startAt) / GEN_STAGES.length;
  const idx = time < startAt ? -1 : Math.min(GEN_STAGES.length, Math.floor((time - startAt) / stageLen));
  const doneAll = idx >= GEN_STAGES.length;
  const percent = idx < 0 ? 3 : Math.min(97, Math.max(6, Math.round((Math.min(idx, 6) / 7) * 100) + 4));
  const carry = prog(time, s0, 0.55, Easing.inOut(Easing.cubic)); // the big emblem flies into the card
  const cardIn = prog(time, s0 + 0.35, 0.4);
  const pulse = (1 - Math.cos(loop(time, 1.8) * 2 * Math.PI)) / 2;
  const breath = (1 - Math.cos(loop(time, 3.2) * 2 * Math.PI)) / 2;
  const k = (1 - Math.cos(loop(time, 1.6) * 2 * Math.PI)) / 2;
  const out = prog(time, s1 - 0.3, 0.3, Easing.in(Easing.cubic));
  const stateOf = (n) => (doneAll ? 'done' : idx < 0 ? 'todo' : n < idx ? 'done' : n === idx ? 'now' : 'todo');
  return (
    <AbsoluteFill>
      <Canvas time={time} from={s0 - 1} draw={0.01} />
      {carry < 1 && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div className="mg-app" style={{ transform: `translate(${-carry * 380 * u}px, ${-carry * 150 * u}px) scale(${(2.6 - carry * 1.6) * u})`, opacity: 1 - carry * 0.9 }}>
            <GeminiEmblem size={98} time={time} since={s0 - 10} id="v2-carry" />
          </div>
        </AbsoluteFill>
      )}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: st.wide ? 'row' : 'column', gap: 40 * u, opacity: cardIn * (1 - out), transform: `translateY(${(1 - cardIn) * 40 * u - out * 60 * u}px) scale(${1 - out * 0.06})`, filter: out > 0 ? `blur(${out * 14}px)` : undefined }}>
        <AppPiece width={520} scale={1.75 * u * (st.square ? 0.72 : st.tall ? 0.72 : 1)}>
          <style>{NO_MOTION}</style>
          <section className={'sm-card gen-card' + (doneAll ? '' : ' is-working')} style={{ border: `1px solid ${doneAll ? LINE : 'color-mix(in srgb, var(--btn-primary) 38%, var(--line))'}`, borderRadius: 12, background: '#fff', boxShadow: doneAll ? SHADOW : `0 0 0 ${3 + 2 * breath}px color-mix(in srgb, var(--btn-primary) ${7 + 7 * breath}%, transparent)` }}>
            <div className="sm-card-b">
              {!doneAll ? (
                <div className="gen-run">
                  <div className="gen-run-top">
                    <GeminiEmblem size={52} time={time} since={s0 + 0.3} className="gen-orb" id="v2-gen" />
                    <div className="gen-run-text">
                      <strong className="geist-status-inline"><span className="geist-status-dot is-building is-live"><i className="geist-status-dot-circle" style={{ opacity: 1 - 0.55 * k, transform: `scale(${1 - 0.12 * k})` }} /></span>{t('generate.workingTitle')}</strong>
                      <span className="gen-stage-line">{idx >= 0 ? t('generate.stage.' + GEN_STAGES[Math.min(idx, 6)]) : t('generate.preparing')}</span>
                    </div>
                    <div className="gen-run-meta"><span className="gen-pct">{percent}%</span></div>
                  </div>
                  <div className="geist-progress is-default gen-bar"><span className="geist-progress-fill" style={{ width: `${percent}%` }} /></div>
                  <div className="gen-preview">
                    {[['42%', 14], ['100%', 11], ['72%', 11]].map(([wd, ht], n) => <span key={n} className="geist-skeleton is-rounded is-animated" style={{ width: wd, height: ht, backgroundPosition: `${200 - 400 * loop(time, 8)}% 0` }} />)}
                  </div>
                </div>
              ) : (
                <div className="gen-done"><div className="gen-done-text">
                  <strong className="geist-status-inline"><span className="geist-status-dot is-ready"><i className="geist-status-dot-circle" /></span>{t('generate.doneTitle')}</strong>
                  <span>{t('generate.done')}</span>
                </div></div>
              )}
            </div>
          </section>
        </AppPiece>
        <AppPiece width={300} scale={1.75 * u * (st.square ? 0.72 : st.tall ? 0.72 : 1)}>
          <aside className="card gen-rail" style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, padding: '20px 20px 18px' }}>
            <h3>{t('generate.stepsLabel')}</h3>
            <ol className="gen-steps">
              {GEN_STAGES.map((key, n) => {
                const s = stateOf(n);
                return (
                  <li key={key} className={'gen-step ' + s}>
                    <span className="gen-dot" style={s === 'now' ? { boxShadow: `0 0 0 ${3 + 3 * pulse}px color-mix(in srgb, var(--btn-primary) ${14 + 10 * pulse}%, transparent)` } : undefined}>{s === 'done' ? '✓' : ''}</span>
                    {t('generate.stage.' + key)}
                  </li>
                );
              })}
            </ol>
          </aside>
        </AppPiece>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 6. approve: the review chain (src/components/ReviewProgress.jsx, ol.rp-stages) ----------
const STAGE_KEYS = ['dean', 'asst_vpaa', 'lic_director', 'vpaa'];
const STAGE_ICON = { cleared: 'checkCircle', current: 'underReview', waiting: 'hourglassMedium' };
const Approve = ({ time }) => {
  const st = useStage();
  const { u } = st;
  const s0 = CUT.approve; const s1 = CUT.prove;
  const clears = [word('approve', 'dean'), word('approve', 'VPAA', 0), word('approve', 'Director'), word('approve', 'approves')];
  const cleared = clears.map((c) => time >= c + 0.15);
  const n = cleared.filter(Boolean).length;
  const approved = cleared[3];
  const enter = prog(time, s0 + 0.05, 0.5);
  const flip = prog(time, clears[3] + 0.15, 0.35);
  const pos = clears.reduce((sum, c) => sum + prog(time, c + 0.1, 0.5, Easing.inOut(Easing.cubic)), 0) / 4; // glides from stage to stage
  return (
    <AbsoluteFill>
      <Canvas time={time} from={s0} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 60 * u, opacity: enter, transform: `translateY(${(1 - enter) * 50 * u}px)` }}>
        {/* the syllabus, as the Repository lists it, with its status pill */}
        <div style={{ transform: `translateX(${(pos - 0.5) * (st.wide ? 700 : 300) * u}px)` }}>
          <AppPiece width={560} scale={1.6 * u}>
            <style>{NO_MOTION}</style>
            <div className="table-card" style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, boxShadow: SHADOW, padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <div style={{ display: 'grid' }}><strong style={{ color: INK }}>IT 204</strong><small style={{ color: MUTED }}>COMPUTER PROGRAMMING 2 (INTERMEDIATE PROGRAMMING)</small></div>
              <span className="syl-tags"><span className={`status ${approved ? 'approved' : 'under_review'}`} style={{ transform: `scale(${1 + 0.25 * Math.sin(flip * Math.PI)})`, display: 'inline-block' }}>{approved ? t('ui.approved_afd61f') : t('ui.under_review_18afed')}</span></span>
            </div>
          </AppPiece>
        </div>
        <AppPiece width={640} scale={2.2 * u * (st.wide ? 1 : 0.8)}>
          <ol className="rp-stages" style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, padding: '14px 16px 10px', boxShadow: SHADOW }}>
            {STAGE_KEYS.map((key, i) => {
              const state = cleared[i] ? 'cleared' : i === n ? 'current' : 'waiting';
              const pop = prog(time, clears[i] + 0.15, 0.35);
              const detail = state === 'cleared' ? (key === 'vpaa' ? t('reviewChain.approvedStep') : t('reviewChain.clearedStep')) : state === 'current' ? t('reviewChain.now') : t('reviewChain.waiting');
              return (
                <li key={key} className={state} style={{ transform: cleared[i] ? `translateY(${-6 * Math.sin(pop * Math.PI)}px)` : undefined }}>
                  <Icon name={STAGE_ICON[state]} size={18} />
                  <span><strong>{tr(CHAIN[i])}</strong><small>{detail}</small></span>
                </li>
              );
            })}
          </ol>
        </AppPiece>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 7. prove: archived, tracked for compliance, measured in analytics ----------
const Prove = ({ time }) => {
  const st = useStage();
  const { u, fps } = { ...st, fps: 30 };
  const s0 = CUT.prove; const s1 = CUT.cta;
  const at = [word('prove', 'archived'), word('prove', 'compliance'), word('prove', 'analytics')];
  const card = (k) => spring({ frame: (time - at[k] + 0.25) * fps, fps, config: { damping: 15, stiffness: 160, mass: 0.8 } });
  const out = prog(time, s1 - 0.3, 0.3, Easing.in(Easing.cubic));
  const bar = (k, to) => Math.round(to * prog(time, at[k] + 0.1, 0.8));
  const scale = (st.wide ? 1.5 : st.tall ? 0.98 : 1.25) * u;
  const box = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, boxShadow: SHADOW, padding: 18 };
  const cards = [
    <div key="repo" style={box}>
      <h3 style={{ margin: '0 0 10px', fontSize: 15, color: INK }}>{t('ui.syllabus_repository_95d8eb')}</h3>
      <div className="repo-mini" style={{ display: 'grid', gridTemplateColumns: '1.6fr 0.6fr 1fr', gap: 8, fontSize: 12, color: MUTED, borderBottom: `1px solid ${LINE}`, paddingBottom: 6 }}>
        <span>{t('ui.course_d82b56')}</span><span>{t('ui.program_9d6800')}</span><span>{t('ui.status_bae7d5')}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 0.6fr 1fr', gap: 8, alignItems: 'center', paddingTop: 10, fontSize: 13 }}>
        <span style={{ display: 'grid' }}><strong style={{ color: INK }}>IT 202</strong><small style={{ color: MUTED, fontSize: 10.5 }}>COMPUTER PROGRAMMING 1 (FUNDAMENTALS OF PROGRAMMING)</small></span>
        <span style={{ color: INK }}>BSIT</span>
        <span className="syl-tags"><span className="status approved">{t('ui.approved_afd61f')}</span></span>
      </div>
    </div>,
    <div key="comp" className="comp-card" style={box}>
      <h3 style={{ margin: '0 0 12px', fontSize: 15, color: INK }}>{t('ui.faculty_compliance_monitoring_7b4446')}</h3>
      <div className="comp-head">
        <span className="avatar comp-av">JD</span>
        <div><h4>Jp Del Rosario</h4><small>{'BSIT · 1' + t('ui.approved_4f3fcf') + '1' + t('ui.under_review_bfad2e')}</small></div>
        <span className="comp-badge warn">{t('ui.non_compliant_6d126a')}</span>
      </div>
      <div className="progress-row"><div><span>{t('facultyCompliance.submitted', { submitted: 2, total: 3 })}</span><b>{bar(1, 67)}%</b></div><div className="bar"><i style={{ width: `${bar(1, 67)}%` }} /></div></div>
      <div className="comp-warn">{t('facultyCompliance.missing') + 'IT 203'}</div>
    </div>,
    <div key="ana" className="chart-card" style={box}>
      <div className="chart-card-head"><div><h3>{t('ui.quality_dimensions_41c80b')}</h3><p>{t('ui.average_percentage_scores_by_program_3c980a')}</p></div></div>
      <div className="radar-like">
        {AREAS.map(([name], k) => (
          <div key={name} className="progress-row"><div><span>{tr(name)}</span><b>{bar(2, 100)}%</b></div><div className="geist-progress is-default"><span className="geist-progress-fill" style={{ width: `${bar(2, 100)}%`, transitionDelay: `${k * 40}ms` }} /></div></div>
        ))}
      </div>
    </div>,
  ];
  return (
    <AbsoluteFill>
      <Canvas time={time} from={s0 - 1} draw={0.01} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: st.tall ? 'column' : 'row', gap: 34 * u, opacity: 1 - out, filter: out > 0 ? `blur(${out * 12}px)` : undefined }}>
        {cards.map((c, k) => {
          const p = card(k);
          return (
            <div key={k} style={{ width: 340 * scale, display: 'flex', justifyContent: 'center', transform: `perspective(1600px) translateY(${(1 - p) * 120 * u}px) rotateX(${(1 - p) * 25}deg)`, opacity: Math.min(1, p * 1.6) }}>
              <AppPiece width={340} scale={scale}><style>{NO_MOTION}</style>{c}</AppPiece>
            </div>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 8. call to action: the app's tagline in English, then Filipino; the name; Sign In ----------
const TAGLINE = 'ui.build_validate_review_approve_archive_and_analyze_undergraduate_s_0aef77';
const CONTINUE = 'ui.use_your_institutional_account_to_continue_143ca3';
// the app's own Filipino strings (src/i18n/messages.js, the tl table)
const TL = {
  [TAGLINE]: 'Bumuo, suriin, aprubahan, i-archive, at pag-aralan ang mga silabus ng undergraduate sa iisang sistema ng institusyon.',
  [CONTINUE]: 'Gamitin ang iyong account sa institusyon upang magpatuloy.',
};
const Cta = ({ time }) => {
  const st = useStage();
  const { u, fps } = { ...st, fps: 30 };
  const s0 = CUT.cta;
  const flipAt = word('cta', 'Filipino');
  const nameAt = word('cta', 'SyllBase');
  const tagAt = word('cta', 'Syllabi');
  const flip = prog(time, flipAt, 0.5, Easing.inOut(Easing.cubic));
  const up = prog(time, nameAt - 0.15, 0.45, Easing.inOut(Easing.cubic));
  const logo = spring({ frame: (time - nameAt) * fps, fps, config: { damping: 11, stiffness: 150 } });
  const tag = spring({ frame: (time - tagAt) * fps, fps, config: { damping: 15, stiffness: 170 } });
  const btn = spring({ frame: (time - tagAt - 0.45) * fps, fps, config: { damping: 12, stiffness: 170 } });
  const enter = prog(time, s0, 0.4);
  const tagline = (lang) => (lang === 'tl' ? TL[TAGLINE] : t(TAGLINE));
  return (
    <AbsoluteFill>
      <Canvas time={time} from={s0} />
      {/* the language flip: English rolls up, Filipino rolls in */}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: enter * (1 - up), transform: `translateY(${-up * 120 * u}px)` }}>
        <div style={{ display: 'flex', gap: 14 * u, marginBottom: 34 * u, fontFamily: FONT, fontSize: 24 * u, fontWeight: 600 }}>
          {['English', 'Filipino'].map((l, i) => (
            <span key={l} style={{ padding: `${8 * u}px ${20 * u}px`, borderRadius: 999, border: `1px solid ${LINE}`, background: (i === 1 ? flip : 1 - flip) > 0.5 ? INK : '#fff', color: (i === 1 ? flip : 1 - flip) > 0.5 ? '#fff' : MUTED }}>{l}</span>
          ))}
        </div>
        <div style={{ position: 'relative', width: 1300 * u * (st.wide ? 1 : 0.75), height: 210 * u, overflow: 'hidden', fontFamily: FONT, fontSize: (st.wide ? 54 : 46) * u, fontWeight: 600, letterSpacing: '-0.02em', color: INK, textAlign: 'center', lineHeight: 1.3 }}>
          <div style={{ position: 'absolute', inset: 0, transform: `translateY(${-flip * 100}%)`, opacity: 1 - flip }}>{tagline('en')}</div>
          <div style={{ position: 'absolute', inset: 0, transform: `translateY(${(1 - flip) * 100}%)`, opacity: flip, color: BLUE }}>{tagline('tl')}</div>
        </div>
      </AbsoluteFill>
      {time >= nameAt - 0.2 && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 30 * u }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 30 * u, flexDirection: st.tall ? 'column' : 'row' }}>
            <Img src={staticFile('cite-logo.png')} style={{ width: 150 * u, height: 150 * u, transform: `scale(${logo}) rotate(${(1 - logo) * 90}deg)` }} />
            <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: 170 * u, letterSpacing: '-0.05em', color: INK, lineHeight: 1, opacity: Math.min(1, logo * 1.5), transform: `translateY(${(1 - logo) * 40 * u}px)` }}>Syll<span style={{ color: BLUE }}>Base</span></div>
          </div>
          <div style={{ fontFamily: FONT, fontSize: 56 * u, fontWeight: 600, letterSpacing: '-0.03em', color: MUTED, opacity: tag, transform: `translateY(${(1 - tag) * 24 * u}px)` }}>{tr('Syllabi, simplified.')}</div>
          <div style={{ transform: `scale(${0.85 + 0.15 * Math.max(0, btn)})`, opacity: Math.min(1, Math.max(0, btn) * 1.5), marginTop: 14 * u, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 * u }}>
            <div style={{ position: 'relative' }}>
              <AppPiece width={260} scale={2 * u}><button type="button" className="btn primary" style={{ width: '100%', justifyContent: 'center', transform: time >= tagAt + 0.95 && time < tagAt + 1.1 ? 'scale(0.96)' : undefined }}>{t('ui.sign_in_f8492c')}</button></AppPiece>
              <Tap time={time} at={tagAt + 0.95} u={u} />
            </div>
            <div style={{ fontFamily: FONT, fontSize: 24 * u, color: MUTED, marginTop: 30 * u }}>{t(CONTINUE)}</div>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// ---------- captions: the voiceover word by word (hidden over the hook and the end card, which already show the words) ----------
function chunks() {
  const out = [];
  for (const l of vo.lines) {
    if (l.id === 'hook' || l.id === 'cta') continue;
    let cur = [];
    const ws = vo.words.filter((w) => w.line === l.id);
    ws.forEach((w, i) => {
      cur.push(w);
      if (/[.,?]$/.test(w.text) || cur.length >= 6 || i === ws.length - 1) { out.push(cur); cur = []; }
    });
  }
  return out;
}
const CHUNKS = chunks();
const Captions = ({ time }) => {
  const { u, tall, h } = useStage();
  const idx = CHUNKS.findIndex((c, i) => time >= c[0].start - 0.08 && time < (CHUNKS[i + 1] ? Math.min(CHUNKS[i + 1][0].start - 0.08, c[c.length - 1].end + 0.6) : c[c.length - 1].end + 0.6));
  if (idx < 0) return null;
  const c = CHUNKS[idx];
  const p = prog(time, c[0].start - 0.08, 0.18);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: tall ? h * 0.665 : undefined, bottom: tall ? undefined : 64 * u, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `0 ${14 * u}px`, maxWidth: (tall ? 860 : 1500) * u, padding: `${12 * u}px ${26 * u}px`, borderRadius: 14 * u, background: 'rgba(255,255,255,0.92)', border: `1px solid ${LINE}`, boxShadow: SHADOW, fontFamily: FONT, fontSize: (tall ? 52 : 44) * u, fontWeight: 600, letterSpacing: '-0.015em', transform: `translateY(${(1 - p) * 14 * u}px)`, opacity: p }}>
        {c.map((w) => {
          const state = time >= w.start ? (time < w.end + 0.05 ? 'now' : 'past') : 'next';
          return <span key={w.start} style={{ color: state === 'now' ? BLUE : state === 'past' ? INK : '#a3a3a3' }}>{w.text}</span>;
        })}
      </div>
    </div>
  );
};

// ---------- signature transition: a white flash cut on the beat, used at the three big turns ----------
const Flash = ({ time, at, len = 0.25, peak = 0.7, color = '#fff' }) => {
  const o = interpolate(time, [at - 0.03, at, at + len], [0, peak, 0], { ...clamp, easing: Easing.out(Easing.quad) });
  return o > 0 ? <AbsoluteFill style={{ background: color, opacity: o, pointerEvents: 'none' }} /> : null;
};

// ---------- premium layer: atmosphere, devices, pop-outs, push-through camera ----------

// Brand atmosphere behind everything light: the app's #fafafa with slow-drifting blue light and a faint hairline grid.
const Atmosphere = ({ time }) => {
  const { w, h, u } = useStage();
  const blob = (cx, cy, r, color, sp, ph) => {
    const x = cx + Math.sin(time * sp + ph) * 0.06; const y = cy + Math.cos(time * sp * 0.8 + ph) * 0.05;
    return `radial-gradient(${r * w}px ${r * w * 0.75}px at ${x * 100}% ${y * 100}%, ${color}, transparent 70%)`;
  };
  const cell = 64 * u;
  return (
    <AbsoluteFill style={{ background: [blob(0.22, 0.25, 0.55, 'rgba(37,99,235,0.10)', 0.35, 0), blob(0.82, 0.3, 0.5, 'rgba(96,165,250,0.12)', 0.28, 2), blob(0.55, 0.9, 0.6, 'rgba(99,102,241,0.08)', 0.22, 4), BG].join(', ') }}>
      <AbsoluteFill style={{
        backgroundImage: 'linear-gradient(rgba(0,0,0,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.045) 1px, transparent 1px)',
        backgroundSize: `${cell}px ${cell}px`, backgroundPosition: `${(w / 2) % cell}px ${(h / 2 + time * 6 * u) % cell}px`,
        maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 80%)',
      }} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, transparent 60%, rgba(15,23,42,0.06) 100%)' }} />
    </AbsoluteFill>
  );
};

// One continuous camera: each beat emerges from depth and the last one rushes past the lens (push-through), on the music's beat.
const PUSH = Easing.bezier(0.65, 0, 0.35, 1);
const OVER = 0.3;
const Shot = ({ time, a, b, first, last, children }) => {
  const i = first ? 1 : prog(time, a - OVER, OVER * 2, PUSH);
  const o = last ? 0 : prog(time, b - OVER, OVER * 2, PUSH);
  if (i <= 0 || o >= 1) return null;
  const scale = (0.82 + 0.18 * i) * (1 + 0.32 * o);
  const blur = (1 - i) * 10 + o * 14;
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})`, opacity: Math.min(1, i * 1.4) * (1 - o), filter: blur > 0.3 ? `blur(${blur}px)` : undefined }}>
      {children}
    </AbsoluteFill>
  );
};

// A laptop for the app's real pages (a device frame, not app UI): bezel, screen, hinge and base.
const Laptop = ({ screen, children, u }) => {
  const sh = screen * 0.625;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ width: screen + 34 * u, height: sh + 34 * u, padding: 17 * u, borderRadius: 26 * u, background: 'linear-gradient(160deg, #1f1f23, #0b0b0d)', boxShadow: `0 ${50 * u}px ${140 * u}px rgba(15,23,42,0.35), inset 0 0 0 ${2 * u}px #2e2e33` }}>
        <div style={{ position: 'relative', width: screen, height: sh, borderRadius: 8 * u, overflow: 'hidden', background: BG }}>
          <div style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1200, transformOrigin: '0 0', transform: `scale(${screen / 1920})` }}>{children}</div>
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(115deg, rgba(255,255,255,0.10) 0%, transparent 35%)', pointerEvents: 'none' }} />
        </div>
      </div>
      <div style={{ width: (screen + 34 * u) * 1.16, height: 20 * u, marginTop: -2 * u, borderRadius: `0 0 ${22 * u}px ${22 * u}px`, background: 'linear-gradient(#e4e4e7, #a1a1aa)', boxShadow: `0 ${18 * u}px ${40 * u}px rgba(15,23,42,0.25)` }} />
    </div>
  );
};

// Device shot -> pop-out: the page runs in the laptop, then the key component lifts out of the screen toward the camera while the
// laptop falls back into soft focus (depth of field).
const DeviceThenPop = ({ time, s0, popAt, page, children }) => {
  const st = useStage();
  const { u } = st;
  const pop = prog(time, popAt - 0.15, 0.7, Easing.bezier(0.16, 1, 0.3, 1));
  const push = prog(time, s0, Math.max(0.6, popAt - s0), Easing.inOut(Easing.cubic));
  const screen = (st.wide ? 1180 : st.tall ? 980 : 1000) * u;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', perspective: 2400 }}>
        <div style={{
          transform: `rotateX(${(1 - push) * 12 + pop * 6}deg) rotateY(${(1 - push) * -14}deg) translateY(${pop * 60 * u}px) scale(${(0.86 + push * 0.12) * (1 - pop * 0.28)})`,
          filter: pop > 0.02 ? `blur(${pop * 7}px)` : undefined, opacity: 1 - pop * 0.55,
        }}>
          <Laptop screen={screen} u={u}>{page}</Laptop>
        </div>
      </AbsoluteFill>
      {pop > 0 && (
        <AbsoluteFill style={{ transform: `perspective(1600px) translateZ(${(1 - pop) * -500}px) translateY(${(1 - pop) * 80 * u}px) scale(${0.55 + 0.45 * pop})`, opacity: Math.min(1, pop * 1.8) }}>
          {children}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// the faculty AI Checker page in the laptop, its clock remapped so the result lands on "scores"
const Check = ({ time }) => {
  const s0 = CUT.check; const fillAt = word('check', 'scores');
  const ft = time < fillAt ? interpolate(time, [s0, s0 + 0.45, fillAt - 0.05], [0, CHECKER_TIMES.click, CHECKER_TIMES.result], clamp) : CHECKER_TIMES.result + (time - fillAt);
  return (
    <DeviceThenPop time={time} s0={s0} popAt={fillAt + 0.05} page={<CheckerFeature time={ft} />}>
      <CheckCore time={time} />
    </DeviceThenPop>
  );
};
// the Syllabus Generator page in the laptop until the stages start, then the progress card and rail pop out
const Generate = ({ time }) => {
  const s0 = CUT.generate; const startAt = word('generate', 'The');
  const ft = interpolate(time, [s0, s0 + 0.4, startAt + 0.25], [0, GENERATOR_TIMES.click, GENERATOR_TIMES.click + GENERATOR_TIMES.queued + 0.2], clamp);
  return (
    <DeviceThenPop time={time} s0={s0} popAt={startAt + 0.1} page={<GeneratorFeature time={ft} />}>
      <GenerateCore time={time} />
    </DeviceThenPop>
  );
};

// Odometer digits: each digit rolls up to its value (the hook's 18 / 7 / 4).
const Odometer = ({ value, p }) => (
  <span style={{ display: 'inline-flex' }}>
    {String(value).split('').map((d, i) => {
      const target = Number(d); const k = Math.max(0, Math.min(1, p * 1.15 - i * 0.12));
      const roll = target + 10 * (1 - k) * (i + 1);
      return (
        <span key={i} style={{ display: 'inline-block', height: '0.9em', overflow: 'hidden', lineHeight: 0.9, margin: '0 -0.035em', fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ display: 'block', transform: `translateY(${-(roll % 10) * 0.9}em)` }}>
            {Array.from({ length: 11 }, (_, n) => <span key={n} style={{ display: 'block', height: '0.9em' }}>{n % 10}</span>)}
          </span>
        </span>
      );
    })}
  </span>
);

// Tap with a ripple (the end card's Sign In button)
const Tap = ({ time, at, u }) => {
  if (time < at - 0.5) return null;
  const move = prog(time, at - 0.5, 0.45);
  const ring = prog(time, at, 0.5, Easing.out(Easing.cubic));
  const gone = 1 - prog(time, at + 0.6, 0.3);
  return (
    <div style={{ position: 'absolute', left: '50%', top: '50%', transform: `translate(${(1 - move) * 160 * u}px, ${(1 - move) * 140 * u}px)`, opacity: gone, pointerEvents: 'none' }}>
      {time >= at && <div style={{ position: 'absolute', left: -40 * u, top: -40 * u, width: 80 * u, height: 80 * u, borderRadius: '50%', background: 'rgba(37,99,235,0.25)', transform: `scale(${0.3 + ring * 1.6})`, opacity: 1 - ring }} />}
      <div style={{ width: 34 * u, height: 34 * u, borderRadius: '50%', background: 'rgba(255,255,255,0.85)', border: `${2 * u}px solid rgba(15,23,42,0.5)`, transform: `translate(-50%, -50%) scale(${time >= at && time < at + 0.15 ? 0.8 : 1})`, boxShadow: '0 6px 18px rgba(15,23,42,0.25)' }} />
    </div>
  );
};

// ---------- sound ----------
// `win` places only the cues inside [from, to) of the full cut, shifted to start at `offset` (the teaser is cut from the full timeline).
const Cue = ({ at, src, volume, fps, win }) => {
  if (at < 0) return null;
  if (win && (at < win.from || at >= win.to)) return null;
  const t0 = win ? at - win.from + win.offset : at;
  return <Sequence from={Math.round(t0 * fps)} layout="none"><Audio src={staticFile(src)} volume={volume} /></Sequence>;
};
const Effects = ({ win }) => {
  const { fps } = useVideoConfig();
  const first = word('build', 'step'); const last = word('build', 'grading');
  const stepTicks = Array.from({ length: 6 }, (_, i) => first + ((last + 0.35 - first) / 6) * i + 0.3);
  const gStart = word('generate', 'The'); const gEnd = line('generate').end - 0.15; const gLen = (gEnd - gStart) / 7;
  const clears = [word('approve', 'dean'), word('approve', 'VPAA', 0), word('approve', 'Director'), word('approve', 'approves')];
  const c = (at, src, volume, key) => <Cue key={key || src + at} at={at} src={src} volume={volume} fps={fps} win={win} />;
  return (
    <>
      {['Eighteen', 'Seven', 'Four'].map((w) => c(Math.max(0, word('hook', w) - 0.15), 'sfx/swoosh.mp3', 1.8))}
      {c(CUT.brand - 0.15, 'sfx/swoosh.mp3', 2)}
      {[0, 1, 2].map((k) => c(CUT.brand + 0.5 + k * 0.18, 'sfx/click.mp3', 1.2))}
      {c(word('brand', 'SyllBase') - 0.7, 'sfx/logo-hit.mp3', 0.55)}
      {c(CUT.build - 0.12, 'sfx/swoosh.mp3', 1.4)}
      {stepTicks.map((s) => c(s, 'sfx/click.mp3', 0.9))}
      {c(CUT.check - 0.12, 'sfx/swoosh.mp3', 1.4)}
      {c(word('check', 'scores') + 0.85, 'sfx/chime.mp3', 0.5)}
      {c(CUT.generate - 0.1, 'sfx/swoosh.mp3', 1.2)}
      {Array.from({ length: 7 }, (_, i) => c(gStart + i * gLen, 'sfx/click.mp3', 0.6))}
      {c(gEnd, 'sfx/chime.mp3', 0.4)}
      {c(CUT.approve - 0.15, 'sfx/swoosh.mp3', 1.8)}
      {clears.map((x) => c(x + 0.15, 'sfx/click.mp3', 1.3))}
      {c(clears[3] + 0.2, 'sfx/chime.mp3', 0.55, 'approved')}
      {['archived', 'compliance', 'analytics'].map((w) => c(word('prove', w) - 0.35, 'sfx/swoosh.mp3', 1.2))}
      {c(CUT.cta - 0.15, 'sfx/swoosh.mp3', 1.8)}
      {c(word('cta', 'Filipino') - 0.1, 'sfx/swoosh.mp3', 1.0)}
      {c(word('cta', 'SyllBase') - 0.7, 'sfx/logo-hit.mp3', 0.5)}
      {c(word('cta', 'Syllabi') + 0.45, 'sfx/chime.mp3', 0.55)}
    </>
  );
};
// music bed: up front for the hook, under the voice, lifted for the end card
const musicVolume = (fps, end, voEnd) => (f) => interpolate(f / fps, [0, 0.15, voEnd, voEnd + 0.3, end - 0.8, end], [0, 0.16, 0.13, 0.24, 0.24, 0], clamp);

// ---------- brand recall: a small mark in the corner between the name reveal and the end card ----------
const Corner = ({ time }) => {
  const { u, tall, h } = useStage();
  const o = Math.min(prog(time, word('brand', 'SyllBase') + 0.9, 0.4), 1 - prog(time, CUT.cta - 0.3, 0.3));
  if (o <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: (tall ? 56 : 44) * u, top: tall ? h * 0.115 : 36 * u, display: 'flex', alignItems: 'center', gap: 12 * u, opacity: o * 0.92, fontFamily: FONT, pointerEvents: 'none' }}>
      <Img src={staticFile('cite-logo.png')} style={{ width: 44 * u, height: 44 * u }} />
      <span style={{ fontSize: 30 * u, fontWeight: 800, letterSpacing: '-0.04em', color: INK }}>Syll<span style={{ color: BLUE }}>Base</span></span>
    </div>
  );
};

// ---------- the cut ----------
const SCENES = [
  [0, CUT.brand, Hook], [CUT.brand, CUT.build, Brand], [CUT.build, CUT.check, Build], [CUT.check, CUT.generate, Check],
  [CUT.generate, CUT.approve, Generate], [CUT.approve, CUT.prove, Approve], [CUT.prove, CUT.cta, Prove], [CUT.cta, 999, Cta],
];
// Everything you see at one moment of the full cut.
const SafeBand = ({ children }) => {
  const { tall, h } = useStage();
  return tall ? <div style={{ position: 'absolute', left: 0, right: 0, top: h * 0.12, height: h * 0.54 }}>{children}</div> : children;
};
const Picture = ({ time }) => (
  <>
    {/* the hook's dark stage covers the whole frame, also outside the 9:16 safe band */}
    <AbsoluteFill style={{ background: NIGHT, opacity: 1 - prog(time, CUT.brand - OVER, OVER * 2, PUSH) }} />
    <SafeBand>{SCENES.filter(([a, b]) => time >= a - OVER && time < b + OVER).map(([a, b, S], i) => <Shot key={a} time={time} a={a} b={b} first={i === 0} last={i === SCENES.length - 1}><S time={time} /></Shot>)}</SafeBand>
    <Corner time={time} />
    <Captions time={time} />
    <Flash time={time} at={CUT.brand} peak={0.45} len={0.4} />
  </>
);
// The last frames fade to the hook's black, so a looping Reel runs straight back into "18 weeks".
const LoopOut = ({ time, end }) => {
  const o = prog(time, end - 0.35, 0.35, Easing.in(Easing.quad));
  return o > 0 ? <AbsoluteFill style={{ background: NIGHT, opacity: o }} /> : null;
};

const PictureNow = () => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return <Picture time={f / fps} />; };
export const PromoV2 = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const time = frame / fps;
  const end = durationInFrames / fps;
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: FONT }}>
      <Atmosphere time={time} />
      <CameraMotionBlur shutterAngle={180} samples={5}><PictureNow /></CameraMotionBlur>
      <LoopOut time={time} end={end} />
      <Audio src={staticFile('voiceover-v2.mp3')} />
      <Audio src={staticFile('music.mp3')} volume={musicVolume(fps, end, line('cta').end)} />
      <Effects />
    </AbsoluteFill>
  );
};

// The ~18 s Reels / Stories teaser: four pieces of the full cut back to back (the hook, "This is SyllBase.", the AI Checker, the end card),
// each piece's voice and effects with it, one continuous music bed under all of it, and a white flash on every join.
const SEGMENTS = teaserSegments(vo);
const OFFSETS = SEGMENTS.reduce((acc, seg, i) => [...acc, i ? acc[i - 1] + (SEGMENTS[i - 1][1] - SEGMENTS[i - 1][0]) : 0], []);
const teaserTime = (tt) => { let i = 0; for (let k = 0; k < OFFSETS.length; k++) if (tt >= OFFSETS[k]) i = k; return SEGMENTS[i][0] + (tt - OFFSETS[i]); };
const TeaserPictureNow = () => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return <Picture time={teaserTime(f / fps)} />; };
export const PromoTeaser = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const tt = frame / fps;
  const end = durationInFrames / fps;
  let i = 0;
  for (let k = 0; k < OFFSETS.length; k++) if (tt >= OFFSETS[k]) i = k;
  const time = SEGMENTS[i][0] + (tt - OFFSETS[i]);
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: FONT }}>
      <Atmosphere time={time} />
      <CameraMotionBlur shutterAngle={180} samples={5}><TeaserPictureNow /></CameraMotionBlur>
      {OFFSETS.slice(1).map((o) => <Flash key={o} time={tt} at={o} peak={0.5} len={0.3} />)}
      <LoopOut time={tt} end={end} />
      {SEGMENTS.map(([a, b], k) => (
        <Sequence key={k} from={Math.round(OFFSETS[k] * fps)} durationInFrames={Math.round((b - a) * fps)} layout="none">
          <Audio src={staticFile('voiceover-v2.mp3')} trimBefore={Math.round(a * fps)} />
        </Sequence>
      ))}
      <Audio src={staticFile('music.mp3')} volume={musicVolume(fps, end, end - 1.6)} />
      {SEGMENTS.map(([a, b], k) => <Effects key={k} win={{ from: a, to: b, offset: OFFSETS[k] }} />)}
    </AbsoluteFill>
  );
};
