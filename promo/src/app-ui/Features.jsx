// The faculty AI Checker and the Syllabus Generator, rebuilt from the app's code for the promo (the owner asked for these two features to be
// shown from their code rather than recorded). Markup, class names and text come from:
//   src/views/AIChecker.jsx (FacultyAIChecker: PageHead, the pick bar, ComplianceCard in .chk-report)
//   src/views/ComplianceCard.jsx (the checking ring with GeminiEmblem, ScoreRing, the headline line, GeminiThinkingLine)
//   src/components/GeminiLoader.jsx (GeminiEmblem paths and gradient, the five thinking stages)
//   src/views/SyllabusGenerator.jsx + src/views/builder2/GeneratePanel.jsx (the generator card, the 7 server stages, percent rule, rail)
//   src/components/GeistProgress.jsx, GeistStatusDot.jsx, GeistSkeleton.jsx
// and the app's CSS. Every CSS animation those components run (theme.css keyframes cmpGeminiEnter, cmpGeminiScallopSpin, cmpGeminiStarPulse,
// cmpThinkShimmer, ringTurn, cmpArcPourUp, genCardBreath, genStageIn, genStepPulse, geist-dot-pulse, geist-skeleton-shimmer) is redone here
// from the frame number with the same values and curves. Timings that take seconds or minutes in the app (the thinking line changes every
// 2.6 s; a generation takes a few minutes) are sped up to fit the scene, which is marked as sped up on screen.
// The check result is the real stored check of IT 204 v2 (100 %, Excellent, pass line 79 %, 0 findings, 0 recommendations).
import React from 'react';
import { Easing, interpolate } from 'remotion';
import { AppShell, PageHead, SelectBox, YearBox, t, tr } from './AppChrome.jsx';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const SMOOTH = Easing.bezier(0.22, 1, 0.36, 1); // --ease-smooth
const STANDARD = Easing.bezier(0.4, 0, 0.2, 1);
const loop = (time, period) => ((time % period) + period) % period / period;

// ---------- GeminiEmblem (GeminiLoader.jsx) with its three animations ----------
const SCALLOP_PATH = 'M 96.8 50 C 96.8 55.4, 88.3 60, 86.2 65 C 84.1 70, 86.9 79.3, 83.1 83.1 C 79.3 86.9, 70 84.1, 65 86.2 C 60 88.3, 55.4 96.8, 50 96.8 C 44.6 96.8, 40 88.3, 35 86.2 C 30 84.1, 20.7 86.9, 16.9 83.1 C 13.1 79.3, 15.9 70, 13.8 65 C 11.7 60, 3.2 55.4, 3.2 50 C 3.2 44.6, 11.7 40, 13.8 35 C 15.9 30, 13.1 20.7, 16.9 16.9 C 20.7 13.1, 30 15.9, 35 13.8 C 40 11.7, 44.6 3.2, 50 3.2 C 55.4 3.2, 60 11.7, 65 13.8 C 70 15.9, 79.3 13.1, 83.1 16.9 C 86.9 20.7, 84.1 30, 86.2 35 C 88.3 40, 96.8 44.6, 96.8 50 Z';
const STAR_PATH = 'M 50 28 C 52.3 40.4, 59.6 47.7, 72 50 C 59.6 52.3, 52.3 59.6, 50 72 C 47.7 59.6, 40.4 52.3, 28 50 C 40.4 47.7, 47.7 40.4, 50 28 Z';

export function GeminiEmblem({ size, time, since, className = '', id }) {
  const enter = SMOOTH(Math.min(1, Math.max(0, (time - since) / 0.38))); // cmpGeminiEnter 380ms
  const sp = loop(time, 7); // cmpGeminiScallopSpin 7s linear
  const scallop = `rotate(${sp * 360}deg) scale(${1 + 0.045 * Math.sin(sp * Math.PI)})`;
  const st = loop(time, 2.8); // cmpGeminiStarPulse 2.8s, keyframes 0 / 45 / 65 / 100 %
  const seg = (a, b, va, vb) => va + (vb - va) * STANDARD((st - a) / (b - a));
  const [rot, sc] = st < 0.45 ? [seg(0, 0.45, 0, 90), seg(0, 0.45, 0.92, 1.08)] : st < 0.65 ? [90, seg(0.45, 0.65, 1.08, 0.96)] : [seg(0.65, 1, 90, 180), seg(0.65, 1, 0.96, 0.92)];
  return (
    <span className={'cmp-gemini-icon' + (className ? ' ' + className : '')} style={{ width: size, height: size, opacity: enter, transform: `scale(${0.6 + 0.4 * enter}) rotate(${-45 * (1 - enter)}deg)` }} aria-hidden="true">
      <svg className="cmp-gemini-scallop" viewBox="0 0 100 100" width={size} height={size} fill="none" style={{ transform: scallop }}>
        <defs>
          <linearGradient id={id} x1="18" y1="10" x2="82" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60b2ff" /><stop offset="52%" stopColor="#2f80ff" /><stop offset="100%" stopColor="#1668f3" />
          </linearGradient>
        </defs>
        <path d={SCALLOP_PATH} fill={`url(#${id})`} />
      </svg>
      <svg className="cmp-gemini-star" viewBox="0 0 100 100" width={size} height={size} fill="none" style={{ transform: `rotate(${rot}deg) scale(${sc})` }}>
        <path d={STAR_PATH} fill="#ffffff" />
      </svg>
    </span>
  );
}

// A pointer that travels to a control and clicks it (motion-graphic cursor, not part of the app).
function Cursor({ time, from, to, at, leave }) {
  const p = SMOOTH(Math.min(1, Math.max(0, (time - (at - 0.55)) / 0.5)));
  const press = time >= at && time < at + 0.14 ? 0.86 : 1;
  const gone = leave !== undefined ? interpolate(time, [leave, leave + 0.25], [1, 0], clamp) : 1;
  const ring = interpolate(time, [at, at + 0.45], [0, 1], clamp);
  const x = from[0] + (to[0] - from[0]) * p;
  const y = from[1] + (to[1] - from[1]) * p;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, transform: `translate(${x}px, ${y}px)`, opacity: gone, zIndex: 50, pointerEvents: 'none' }}>
      {time >= at && ring < 1 && <div style={{ position: 'absolute', left: -26, top: -26, width: 52, height: 52, borderRadius: '50%', border: '3px solid rgba(37,99,235,0.7)', transform: `scale(${0.4 + ring * 1.2})`, opacity: 1 - ring }} />}
      <svg width="30" height="30" viewBox="0 0 24 24" style={{ transform: `scale(${press})`, transformOrigin: '4px 3px', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.35))' }}>
        <path d="M4 3l14 7.5-6.2 1.7L9.2 18.6z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export const SpedUp = () => (
  <div style={{ position: 'absolute', right: 26, bottom: 22, zIndex: 60, padding: '6px 12px', borderRadius: 999, background: 'rgba(15,23,42,0.78)', color: '#fff', fontFamily: 'Geist, sans-serif', fontSize: 15, fontWeight: 600, letterSpacing: '0.02em' }}>
    ⏩ sped up
  </div>
);

// ---------- Faculty AI Checker ----------
export const CHECKER_TIMES = { click: 0.85, result: 4.15 }; // seconds into the scene
const SUBJECT_204 = 'IT 204 — COMPUTER PROGRAMMING 2 (INTERMEDIATE PROGRAMMING)';
const THINKING = [0, 1, 2, 3, 4].map((i) => t('aiChecker.thinking.' + i));
const RING_SIZE = 132; const RING_R = 55; const RING_C = 2 * Math.PI * RING_R;
const RUN = { overall: 100, band: 'Excellent', passThreshold: 79 };

export function CheckerFeature({ time }) {
  const { click, result } = CHECKER_TIMES;
  const busy = time >= click && time < result;
  const done = time >= result;
  const pressed = time >= click && time < click + 0.12;
  // GeminiThinkingLine: the five stages in turn (2.6 s each in the app, sped up here), each fading in (genStageIn 300ms)
  const stageLen = (result - click) / THINKING.length;
  const stage = Math.min(THINKING.length - 1, Math.floor(Math.max(0, time - click) / stageLen));
  const stageT = time - click - stage * stageLen;
  const stageIn = SMOOTH(Math.min(1, stageT / 0.3));
  const shimmer = 120 - 240 * loop(time, 2.2); // cmpThinkShimmer 2.2s linear, 120% -> -120%
  // ScoreRing pours up from 0 to the score (cmpArcPourUp 0.9s, ease-smooth)
  const fill = SMOOTH(Math.min(1, Math.max(0, (time - result) / 0.9)));
  const score = RUN.overall * fill;
  const resultIn = SMOOTH(Math.min(1, Math.max(0, (time - result) / 0.3)));
  return (
    <AppShell page="ai">
      <div className="chk-page">
        <PageHead title={t('ui.ai_syllabus_checker_0c99c9')} subtitle={t('ui.checked_against_the_undergraduate_syllabus_form_only_a_form_that__68429a')} actions={<YearBox />} />
        <section className="card pick-card pick-compact" aria-label={t('ui.choose_a_syllabus_to_check_b6f6d2')}>
          <div className="pick-field">
            <label>{t('ui.subject_8d183d')}</label>
            <SelectBox label={SUBJECT_204} />
          </div>
          <button type="button" className="btn outline">{t('publication.editDraft')}</button>
          <button type="button" className="btn primary" disabled={busy} style={{ transform: pressed ? 'scale(0.96)' : undefined }}>
            {busy && <span className="chk-btn-spin" aria-hidden="true" style={{ transform: `rotate(${loop(time, 0.8) * 360}deg)` }} />}
            {busy ? t('ui.checking_820d60') : t(done ? 'hybrid.recheckButton' : 'aiChecker.run')}
          </button>
        </section>
        {(busy || done) && (
          <div className="chk-layout solo">
            <div className="chk-main">
              <section className="card chk-report">
                <div className={'cmp' + (busy ? ' is-checking' : '')}>
                  <div className="cmp-top">
                    {busy ? (
                      <div className="big-ring cmp-ring checking" role="img"><div><GeminiEmblem size={98} time={time} since={click} id="chk-gem" /></div></div>
                    ) : (
                      <div className="big-ring cmp-ring has-svg good is-filling" style={{ '--p': `${score * 3.6}deg`, opacity: resultIn }} role="img">
                        <svg className="cmp-ring-svg" viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} aria-hidden="true">
                          <defs><linearGradient id="chk-ring" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="var(--ring-accent-hi)" /><stop offset="100%" stopColor="var(--ring-accent)" /></linearGradient></defs>
                          <circle className="cmp-ring-track" cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_R} fill="none" strokeWidth="10" />
                          {score > 0 && <circle className="cmp-ring-arc" cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_R} fill="none" stroke="url(#chk-ring)" strokeWidth="10" strokeLinecap="round" strokeDasharray={RING_C.toFixed(2)} strokeDashoffset={(RING_C * (1 - score / 100)).toFixed(2)} transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`} />}
                        </svg>
                        <div className="cmp-ring-core">
                          <strong>{Math.round(score)}<span className="cmp-ring-pct">%</span></strong>
                          <small className="cmp-ring-band">{tr(RUN.band)}</small>
                        </div>
                      </div>
                    )}
                    <div className="cmp-head">
                      <p className="cmp-line" style={done ? { opacity: resultIn } : undefined}>{busy ? t('ui.checking_your_syllabus_1278c5') : tr('Meets the standard (pass line ' + RUN.passThreshold + '%).')}</p>
                      {busy && (
                        <p className="cmp-thinking-line" role="status" style={{ backgroundPosition: `${shimmer}% 0`, opacity: stageIn, transform: `translateY(${(1 - stageIn) * 4}px)` }}>{THINKING[stage]}</p>
                      )}
                    </div>
                  </div>
                  {done && <p className="cmp-small" style={{ opacity: SMOOTH(Math.min(1, Math.max(0, (time - result - 0.5) / 0.3))) }}>{t('ui.nothing_to_improve_every_check_passed_60de97')}</p>}
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
      <Cursor time={time} from={[1300, 620]} to={[1812, 228]} at={click} leave={click + 1.2} />
    </AppShell>
  );
}

// ---------- Syllabus Generator ----------
export const GENERATOR_TIMES = { click: 0.7, queued: 0.25, stageLen: 0.36 }; // seconds; the 7 stages are sped up
const STAGES = ['clos', 'outline', 'weeks1', 'weeks2', 'admin', 'references', 'check'];
const SUBJECT_203 = 'IT 203 — DATA STRUCTURES AND ALGORITHM';
const mmss = (s) => { const v = Math.max(0, Math.floor(s)); return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); };

function Skeleton({ width, height, time }) {
  // GeistSkeleton is-rounded is-animated: geist-skeleton-shimmer 8s ease-in-out, 200% -> -200%
  const pos = 200 - 400 * Easing.inOut(Easing.ease)(loop(time, 8));
  return <span className="geist-skeleton is-rounded is-animated" style={{ width, height, backgroundPosition: `${pos}% 0` }} aria-hidden="true" />;
}

function StatusDot({ state, time }) {
  const live = state === 'QUEUED' || state === 'BUILDING';
  const k = live ? (1 - Math.cos(loop(time, 1.6) * 2 * Math.PI)) / 2 : 0; // geist-dot-pulse 1.6s
  return (
    <span className={`geist-status-dot is-${state.toLowerCase()}${live ? ' is-live' : ''}`}>
      <i className="geist-status-dot-circle" aria-hidden="true" style={live ? { opacity: 1 - 0.55 * k, transform: `scale(${1 - 0.12 * k})` } : undefined} />
    </span>
  );
}

export function GeneratorFeature({ time }) {
  const { click, queued, stageLen } = GENERATOR_TIMES;
  const startAt = click + queued;
  const doneAt = startAt + STAGES.length * stageLen;
  const phase = time < click ? 'idle' : time < startAt ? 'starting' : time < doneAt ? 'working' : 'done';
  const busy = phase === 'starting' || phase === 'working';
  const stageIndex = phase === 'working' ? Math.min(STAGES.length - 1, Math.floor((time - startAt) / stageLen)) : -1;
  const percent = phase === 'starting' ? 3 : Math.min(97, Math.max(6, Math.round((stageIndex / STAGES.length) * 100) + 4)); // GeneratePanel percent rule
  const stepState = (n) => (phase === 'done' ? 'done' : !busy ? 'idle' : stageIndex < 0 ? 'todo' : n < stageIndex ? 'done' : n === stageIndex ? 'now' : 'todo');
  const stageStart = phase === 'working' ? startAt + stageIndex * stageLen : click;
  const stageIn = SMOOTH(Math.min(1, (time - stageStart) / 0.28)); // genStageIn 280ms
  const breath = (1 - Math.cos(loop(time, 3.2) * 2 * Math.PI)) / 2; // genCardBreath 3.2s
  const pulse = (1 - Math.cos(loop(time, 1.8) * 2 * Math.PI)) / 2; // genStepPulse 1.8s
  const pressed = time >= click && time < click + 0.12;
  const doneIn = SMOOTH(Math.min(1, Math.max(0, (time - doneAt) / 0.3)));
  return (
    <AppShell page="generator">
      <PageHead title={t('generate.title')} subtitle={t('generate.pageSubtitle')} />
      <section className="card pick-card pick-compact" aria-label={t('ui.choose_a_syllabus_to_check_b6f6d2')}>
        <div className="pick-field">
          <label>{t('ui.subject_8d183d')}</label>
          <SelectBox label={phase === 'done' ? SUBJECT_203 : SUBJECT_203 + ' · ' + t('generate.noDraftYet')} />
        </div>
        <button type="button" className="btn outline" disabled={phase !== 'done'}>{t('generate.openBuilder')}</button>
      </section>
      <div className="gen-layout">
        <section className={'sm-card gen-card' + (busy ? ' is-working' : '')} style={busy ? { boxShadow: `0 0 0 ${3 + 2 * breath}px color-mix(in srgb, var(--btn-primary) ${7 + 7 * breath}%, transparent)` } : undefined}>
          <div className="sm-card-b">
            {phase === 'idle' && (
              <label className="field gen-notes">
                <span>{t('generate.notesLabel')}</span>
                <textarea className="in" rows={7} readOnly value="" />
                <span className="hint gen-notes-hint"><span>{t('generate.notesHint')}</span><span className="gen-count" aria-hidden="true">0 / 1500</span></span>
              </label>
            )}
            {busy && (
              <div className="gen-run" role="status">
                <div className="gen-run-top">
                  <GeminiEmblem size={52} time={time} since={click} className="gen-orb" id="gen-gem" />
                  <div className="gen-run-text">
                    <strong className="geist-status-inline"><StatusDot state={phase === 'starting' ? 'QUEUED' : 'BUILDING'} time={time} />{t('generate.workingTitle')}</strong>
                    <span className="gen-stage-line" style={{ opacity: stageIn, transform: `translateY(${(1 - stageIn) * 4}px)` }}>
                      {stageIndex >= 0 ? t('generate.stage.' + STAGES[stageIndex]) : t('generate.preparing')}
                    </span>
                  </div>
                  <div className="gen-run-meta">
                    <span className="gen-pct" aria-hidden="true">{percent}%</span>
                    <span className="gen-time">{t('generate.elapsed', { time: mmss(time - click) })}</span>
                  </div>
                </div>
                <div className="geist-progress is-default gen-bar" role="progressbar">
                  <span className="geist-progress-fill" style={{ width: `${percent}%` }} />
                </div>
                <div className="gen-preview" aria-hidden="true">
                  <Skeleton width="42%" height={14} time={time} />
                  <Skeleton width="100%" height={11} time={time} />
                  <Skeleton width="72%" height={11} time={time} />
                </div>
                <p className="hint gen-leave">{t('generate.leaveNote')}</p>
              </div>
            )}
            {phase === 'done' && (
              <div className="gen-done" role="status" style={{ opacity: doneIn, transform: `translateY(${(1 - doneIn) * 6}px)` }}>
                <div className="gen-done-text">
                  <strong className="geist-status-inline"><StatusDot state="READY" time={time} />{t('generate.doneTitle')}</strong>
                  <span>{t('generate.done')}</span>
                </div>
              </div>
            )}
            <div className="confirm-actions gen-actions">
              {phase === 'idle' && <button type="button" className="btn primary" style={{ transform: pressed ? 'scale(0.96)' : undefined }}>{t('generate.button')}</button>}
              {phase === 'idle' && <span className="hint gen-takes">{t('generate.takes')}</span>}
              {phase === 'done' && <button type="button" className="btn primary">{t('generate.openBuilder')}</button>}
              {phase === 'done' && <button type="button" className="btn outline">{t('generate.undo')}</button>}
              {phase === 'done' && <button type="button" className="btn ghost">{t('generate.again')}</button>}
            </div>
          </div>
        </section>
        <aside className="card gen-rail">
          <h3>{t(busy || phase === 'done' ? 'generate.stepsLabel' : 'generate.writesLabel')}</h3>
          <ol className="gen-steps">
            {STAGES.map((k, n) => {
              const state = stepState(n);
              return (
                <li key={k} className={'gen-step ' + state}>
                  <span className="gen-dot" aria-hidden="true" style={state === 'now' ? { boxShadow: `0 0 0 ${3 + 3 * pulse}px color-mix(in srgb, var(--btn-primary) ${14 + 10 * pulse}%, transparent)` } : undefined}>
                    {state === 'done' ? '✓' : state === 'idle' ? n + 1 : ''}
                  </span>
                  {t('generate.stage.' + k)}
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
      <Cursor time={time} from={[900, 820]} to={[362, 584]} at={click} leave={click + 0.9} />
    </AppShell>
  );
}
