import React from 'react';
import {
  AbsoluteFill, Audio, Easing, Img, Sequence, getInputProps, interpolate, random, spring, staticFile,
  useCurrentFrame, useVideoConfig,
} from 'remotion';
// @remotion/media decodes in the browser; OffthreadVideo's compositor cache kept evicting frames on this machine.
import { Video } from '@remotion/media';
import { SoundDesign } from './SoundDesign.jsx';
import { CHECKER_TIMES, CheckerFeature, GENERATOR_TIMES, GeneratorFeature, SpedUp } from './app-ui/Features.jsx';
import { AUDIENCE, TRANSITION, buildSchedule, sceneRate } from './timeline.js';

const BLUE = '#2563eb';
const SKY = '#93c5fd';
const INK = '#0b1220';
const FONT = 'Geist, system-ui, sans-serif';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };

// Window that holds the real recording: 1920x1080 footage shown at K scale under a 50px toolbar.
const WIN = { left: 180, top: 132, width: 1560, bar: 50 };
const K = WIN.width / 1920;
const WIN_H = WIN.bar + 1080 * K;

// ---------- shared pieces ----------

const Background = ({ pulse = 0 }) => {
  const frame = useCurrentFrame();
  const drift = frame * 0.25;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1200px 800px at 15% 10%, #1d4ed8 0%, transparent 60%), radial-gradient(1000px 700px at 90% 100%, #1e3a8a 0%, transparent 55%), ${INK}` }}>
      <AbsoluteFill style={{
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.09) 1.2px, transparent 1.2px)',
        backgroundSize: '36px 36px', backgroundPosition: `${drift}px ${drift * 0.6}px`,
        maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 80%)',
      }} />
      {pulse > 0 && <AbsoluteFill style={{ background: `radial-gradient(900px 600px at 50% 50%, rgba(59,130,246,${0.55 * pulse}) 0%, transparent 70%)` }} />}
    </AbsoluteFill>
  );
};

// Edge vignette over everything, so the eye stays in the middle of the frame.
const Vignette = () => (
  <AbsoluteFill style={{ pointerEvents: 'none', background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.45) 100%)' }} />
);

// White flash that decays: the hard-cut accent between sections.
const Flash = ({ at, len = 9, peak = 0.85 }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [at - 1, at, at + len], [0, peak, 0], { ...clamp, easing: Easing.out(Easing.quad) });
  return o > 0 ? <AbsoluteFill style={{ background: '#fff', opacity: o, pointerEvents: 'none' }} /> : null;
};

// Diagonal light streak that sweeps across its parent once, starting at frame `at`.
const Streak = ({ at, len = 11, opacity = 0.55 }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [at, at + len], [-0.4, 1.4], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  if (frame < at || frame > at + len) return null;
  return (
    <AbsoluteFill style={{ overflow: 'hidden', pointerEvents: 'none' }}>
      <div style={{
        position: 'absolute', top: '-50%', bottom: '-50%', width: '22%', left: `${p * 100}%`,
        transform: 'rotate(18deg)', opacity,
        background: 'linear-gradient(90deg, transparent, rgba(147,197,253,0.55), rgba(255,255,255,0.9), rgba(147,197,253,0.55), transparent)',
        filter: 'blur(8px)',
      }} />
    </AbsoluteFill>
  );
};

// Camera shake: a short, decaying jolt after every hit frame (deterministic, so renders are repeatable).
function shake(frame, hits, amp = 12, len = 9) {
  let x = 0; let y = 0; let r = 0;
  for (const h of hits) {
    const t = frame - h;
    if (t < 0 || t > len) continue;
    const d = (1 - t / len) ** 2;
    x += (random(`sx${h}-${frame}`) - 0.5) * 2 * amp * d;
    y += (random(`sy${h}-${frame}`) - 0.5) * 2 * amp * 0.7 * d;
    r += (random(`sr${h}-${frame}`) - 0.5) * 2 * 0.6 * d;
  }
  return `translate(${x}px, ${y}px) rotate(${r}deg)`;
}

// Shockwave ring that bursts out from the centre of its parent at frame `at`.
const Shockwave = ({ at, size = 900, color = SKY, len = 22 }) => {
  const frame = useCurrentFrame();
  if (frame < at || frame > at + len) return null;
  const p = interpolate(frame, [at, at + len], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{
        width: size, height: size, borderRadius: '50%', border: `${6 - p * 5}px solid ${color}`,
        transform: `scale(${0.15 + p * 1.9})`, opacity: (1 - p) * 0.75, boxShadow: `0 0 60px ${color}`,
      }} />
    </AbsoluteFill>
  );
};

// Shape wipe: two skewed brand-colour panels sweep across their parent and hide the cut at frame `at`.
const Wipe = ({ at, dir = 1, len = 13 }) => {
  const frame = useCurrentFrame();
  if (frame < at - 7 || frame > at + len) return null;
  const panel = (delay, color, width) => {
    const p = interpolate(frame, [at - 7 + delay, at + len - 7 + delay], [0, 1], { ...clamp, easing: Easing.inOut(Easing.quad) });
    const left = dir > 0 ? -width - 20 + p * (140 + width) : 120 - p * (140 + width);
    return <div key={color} style={{ position: 'absolute', top: '-10%', bottom: '-10%', left: `${left}%`, width: `${width}%`, background: color, transform: 'skewX(-18deg)' }} />;
  };
  return (
    <AbsoluteFill style={{ overflow: 'hidden', pointerEvents: 'none' }}>
      {panel(0, SKY, 40)}
      {panel(2, BLUE, 48)}
      {panel(4, INK, 26)}
    </AbsoluteFill>
  );
};

// Kinetic word: letters rise in one after another.
const KineticWord = ({ text, delay = 0, size, weight = 800, color = '#fff', stagger = 2, letterSpacing = '-0.04em', at }) => {
  const current = useCurrentFrame();
  const frame = at ?? current; // `at` lets a caller drive it from its own clock (scene labels)
  const { fps } = useVideoConfig();
  return (
    <div style={{ display: 'flex', fontFamily: FONT, fontSize: size, fontWeight: weight, color, letterSpacing, lineHeight: 1 }}>
      {[...text].map((ch, i) => {
        const p = spring({ frame: frame - delay - i * stagger, fps, config: { damping: 14, stiffness: 160, mass: 0.7 } });
        return (
          <span key={i} style={{
            display: 'inline-block', whiteSpace: 'pre',
            transform: `translateY(${(1 - p) * size * 0.55}px) rotate(${(1 - p) * 8}deg)`,
            opacity: interpolate(p, [0, 0.4], [0, 1], { extrapolateRight: 'clamp' }),
            filter: `blur(${(1 - p) * 10}px)`,
          }}>{ch}</span>
        );
      })}
    </div>
  );
};

// ---------- 1. target-user opener ----------

// One role per beat: whips in with zoom blur, holds, whips out the other way as the next one lands.
const RoleSlam = ({ index, from, to, role, line, total }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lf = frame - from;
  if (frame < from - 1 || frame > to + 4) return null;
  const dir = index % 2 === 0 ? 1 : -1;
  const p = spring({ frame: lf, fps, config: { damping: 13, stiffness: 320, mass: 0.55 } });
  const sub = spring({ frame: lf - 3, fps, config: { damping: 15, stiffness: 260, mass: 0.6 } });
  const out = interpolate(frame, [to - 1, to + 4], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  const x = (1 - p) * dir * 260 - out * dir * 700;
  const blur = (1 - p) * 22 + out * 26;
  // RGB split that snaps shut as the word lands and tears open again as it leaves
  const c = Math.max(0, (1 - p) * 26 + out * 30 + interpolate(lf, [0, 6], [10, 0], clamp));
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 22, opacity: Math.min(1, p * 2) * (1 - out) }}>
      <div style={{
        fontFamily: FONT, fontSize: 210, fontWeight: 800, letterSpacing: '-0.05em', color: '#fff', lineHeight: 1,
        transform: `translateX(${x}px) scale(${1.55 - p * 0.55}) skewX(${(1 - p) * dir * -12 + out * dir * 14}deg)`,
        filter: `blur(${blur}px)`,
        textShadow: `${-c}px 0 0 rgba(255,40,110,0.75), ${c}px 0 0 rgba(40,200,255,0.75), 0 20px 80px rgba(37,99,235,0.6)`,
      }}>{role}</div>
      <div style={{
        fontFamily: FONT, fontSize: 46, fontWeight: 600, letterSpacing: '-0.01em', color: SKY,
        transform: `translateY(${(1 - sub) * 40}px) translateX(${-out * dir * 400}px)`, opacity: sub * (1 - out),
      }}>{line}</div>
      <div style={{ position: 'absolute', bottom: 120, fontFamily: FONT, fontSize: 22, fontWeight: 600, letterSpacing: '0.3em', color: 'rgba(255,255,255,0.45)', opacity: p * (1 - out) }}>
        {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
      </div>
    </AbsoluteFill>
  );
};

const Hook = ({ schedule }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { slams, oneWorkspace, hookEnd } = schedule;
  const marks = [...slams, oneWorkspace];
  const last = [...marks].reverse().find((m) => frame >= m) ?? 0;
  const pulse = interpolate(frame - last, [0, 10], [1, 0], clamp);
  const label = interpolate(frame, [0, 6, oneWorkspace - 2, oneWorkspace + 3], [0, 1, 1, 0], clamp);
  const ow = spring({ frame: frame - oneWorkspace, fps, config: { damping: 14, stiffness: 220, mass: 0.6 } });
  const zoom = interpolate(frame, [hookEnd - 7, hookEnd], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  // the zoom-through pulls the whole frame forward, so the cut into the title feels like a camera move
  const owc = interpolate(frame - oneWorkspace, [0, 6], [22, 0], clamp) + zoom * 30;
  return (
    <AbsoluteFill style={{ transform: `${shake(frame, marks, 14, 8)} scale(${1 + pulse * 0.025})` }}>
      <Background pulse={pulse} />
      {marks.map((m) => <Streak key={m} at={m} len={9} opacity={0.45} />)}
      {marks.map((m) => <Shockwave key={`w${m}`} at={m} size={1100} len={16} />)}
      <div style={{
        position: 'absolute', top: 150, width: '100%', textAlign: 'center', fontFamily: FONT, fontSize: 30, fontWeight: 700,
        letterSpacing: '0.42em', color: SKY, opacity: label, transform: `translateY(${(1 - label) * -20}px)`,
      }}>BUILT FOR</div>
      {AUDIENCE.map((a, i) => (
        <RoleSlam key={a.role} index={i} total={AUDIENCE.length} role={a.role} line={a.line} from={slams[i]} to={i + 1 < slams.length ? slams[i + 1] : oneWorkspace} />
      ))}
      {frame >= oneWorkspace - 1 && (
        <AbsoluteFill style={{
          alignItems: 'center', justifyContent: 'center',
          transform: `scale(${(0.7 + ow * 0.3) * (1 + zoom * 2.4)})`, filter: `blur(${(1 - ow) * 14 + zoom * 20}px)`, opacity: ow * (1 - zoom * 0.8),
        }}>
          <div style={{
            fontFamily: FONT, fontSize: 150, fontWeight: 800, letterSpacing: `${-0.06 + ow * 0.02}em`, color: '#fff',
            textShadow: `${-owc}px 0 0 rgba(255,40,110,0.7), ${owc}px 0 0 rgba(40,200,255,0.7)`,
          }}>
            One <span style={{ color: SKY }}>workspace.</span>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// ---------- 2. title ----------

const Title = ({ duration }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logo = spring({ frame: frame - 2, fps, config: { damping: 12, stiffness: 120 } });
  const ring = interpolate(frame, [4, 26], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const words = ['Build.', 'Check.', 'Review.', 'Approve.'];
  const exit = interpolate(frame, [duration - 12, duration], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  const bar = interpolate(frame, [14, 40], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{
      alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 34,
      opacity: 1 - exit, transform: `scale(${1 + exit * 0.35})`, filter: `blur(${exit * 14}px)`,
    }}>
      <div style={{
        position: 'absolute', width: 520, height: 520, borderRadius: '50%', border: `3px solid ${SKY}`,
        transform: `translate(-430px, -70px) scale(${0.2 + ring * 2.2})`, opacity: (1 - ring) * 0.8,
      }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 38 }}>
        <Img src={staticFile('cite-logo.png')} style={{ width: 170, height: 170, transform: `scale(${logo}) rotate(${(1 - logo) * -90}deg)` }} />
        <KineticWord text="SyllBase" delay={6} size={200} />
      </div>
      <div style={{ width: 760 * bar, height: 4, borderRadius: 4, background: `linear-gradient(90deg, transparent, ${BLUE}, ${SKY}, transparent)` }} />
      <div style={{ display: 'flex', gap: 30 }}>
        {words.map((w, i) => {
          const d = Math.round(fps * 0.9) + i * Math.round(fps * 0.254); // on the music's half-beats
          const p = spring({ frame: frame - d, fps, config: { damping: 13, stiffness: 200 } });
          return (
            <span key={w} style={{
              fontFamily: FONT, fontSize: 54, fontWeight: 600, letterSpacing: '-0.02em',
              color: i === words.length - 1 ? SKY : 'rgba(255,255,255,0.88)',
              transform: `translateY(${(1 - p) * 40}px) scale(${0.8 + p * 0.2})`, opacity: p, display: 'inline-block', filter: `blur(${(1 - p) * 6}px)`,
            }}>{w}</span>
          );
        })}
      </div>
      <Streak at={8} len={14} opacity={0.35} />
    </AbsoluteFill>
  );
};

// ---------- 3. the real app in a browser window ----------

// Camera over the real recording: zoom s around point (x, y), eased between keys, never past the footage edge.
function camera(keys, t) {
  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) if (t >= keys[i].t && t <= keys[i + 1].t) { a = keys[i]; b = keys[i + 1]; break; }
  if (t <= keys[0].t) { a = b = keys[0]; }
  if (t >= keys[keys.length - 1].t) { a = b = keys[keys.length - 1]; }
  const p = a === b ? 0 : Easing.inOut(Easing.cubic)((t - a.t) / (b.t - a.t));
  const s = a.s + (b.s - a.s) * p;
  const hw = 960 / s;
  const hh = 540 / s;
  const x = Math.min(1920 - hw, Math.max(hw, a.x + (b.x - a.x) * p));
  const y = Math.min(1080 - hh, Math.max(hh, a.y + (b.y - a.y) * p));
  return { s, x, y };
}

// One scene of the recording. It whips in from the side with overshoot, a 3D swing and zoom blur, and on its way
// out punches forward and tears away the other way, under the shape wipe that hides the cut.
const DemoClip = ({ scene, first, dir }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rate = sceneRate(scene, fps, first);
  const t = (frame / fps) * rate;
  const { s, x, y } = camera(scene.cam, t);
  const dur = scene.to - scene.from;
  const pin = first ? 1 : spring({ frame, fps, config: { damping: 12, stiffness: 150, mass: 0.75 } });
  const q = first ? 1 : interpolate(frame, [0, TRANSITION], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const out = interpolate(frame, [dur, dur + TRANSITION], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  const blur = Math.max(0, (1 - q) * 22 + out * 24);
  return (
    <AbsoluteFill style={{
      opacity: first ? 1 : interpolate(frame, [0, 3], [0, 1], clamp),
      transform: `perspective(1600px) translateX(${(1 - pin) * dir * 620 + out * dir * 700}px) rotateY(${(1 - pin) * dir * -16 + out * dir * 12}deg) scale(${1 + (1 - q) * 0.28 + out * 0.35})`,
      filter: blur > 0.2 ? `blur(${blur}px)` : undefined,
    }}>
      <div style={{
        position: 'absolute', width: 1920, height: 1080, transformOrigin: '0 0',
        transform: `translate(${(960 - x * s) * K}px, ${(540 - y * s) * K}px) scale(${s * K})`,
      }}>
        {scene.kind === 'mg'
          ? (scene.feature === 'checker' ? <CheckerFeature time={t} /> : <GeneratorFeature time={t} />)
          : <Video src={staticFile('app-demo.mp4')} trimBefore={Math.round(scene.in * fps)} playbackRate={rate} muted style={{ width: 1920, height: 1080 }} />}
      </div>
    </AbsoluteFill>
  );
};

// Scene title: the old title flies up and out, the new one rises letter by letter inside a mask, the accent bar
// snaps; on the right a progress track of all scenes.
const SceneLabel = ({ scene, prev, index, count, sceneFrame }) => {
  const { fps } = useVideoConfig();
  const bar = spring({ frame: sceneFrame - 2, fps, config: { damping: 9, stiffness: 180, mass: 0.6 } });
  const out = prev ? interpolate(sceneFrame, [0, 7], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) }) : 1;
  return (
    <div style={{ position: 'absolute', left: WIN.left, top: 30, width: WIN.width, height: 80, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <div style={{ width: 6, height: 52, borderRadius: 3, background: `linear-gradient(${SKY}, ${BLUE})`, transform: `scaleY(${Math.max(0, bar)})`, boxShadow: `0 0 ${12 + (1 - Math.min(1, bar)) * 40}px ${SKY}` }} />
        <div style={{ position: 'relative', overflow: 'hidden', height: 70, width: 900 }}>
          {out < 1 && (
            <div style={{
              position: 'absolute', top: 9, fontFamily: FONT, fontSize: 52, fontWeight: 700, letterSpacing: '-0.03em', color: '#fff', lineHeight: 1,
              transform: `translateY(${-out * 75}px) skewX(${-out * 14}deg)`, filter: `blur(${out * 8}px)`, opacity: 1 - out,
            }}>{prev.label}</div>
          )}
          <div style={{ position: 'absolute', top: 9 }}>
            <KineticWord text={scene.label} at={sceneFrame} delay={prev ? 3 : 1} size={52} weight={700} stagger={1} letterSpacing="-0.03em" />
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {Array.from({ length: count }, (_, i) => {
          const fill = i < index ? 1 : i === index ? bar : 0;
          return (
            <div key={i} style={{ width: i === index ? 54 : 26, height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.16)', overflow: 'hidden' }}>
              <div style={{ width: `${fill * 100}%`, height: '100%', background: i === index ? SKY : 'rgba(147,197,253,0.6)' }} />
            </div>
          );
        })}
      </div>
    </div>
  );
};

const Toolbar = ({ hash }) => (
  <div style={{ height: WIN.bar, display: 'flex', alignItems: 'center', padding: '0 20px', gap: 9, background: '#f4f4f5', borderBottom: '1px solid #e4e4e7' }}>
    {['#ff5f57', '#febc2e', '#28c840'].map((c) => <div key={c} style={{ width: 13, height: 13, borderRadius: 13, background: c }} />)}
    <div style={{
      margin: '0 auto', transform: 'translateX(-30px)', width: 560, height: 30, borderRadius: 8, background: '#fff', border: '1px solid #e4e4e7',
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: FONT, fontSize: 15, color: '#52525b',
    }}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#71717a" strokeWidth="2.4"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
      <span>localhost:5173/<span style={{ color: '#18181b', fontWeight: 600 }}>#{hash}</span></span>
    </div>
  </div>
);

const DemoWindow = ({ schedule }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { introEnd, outroStart, scenes } = schedule;
  const abs = frame + introEnd;
  const dirOf = (i) => (i % 2 === 0 ? -1 : 1);
  // lands with a hard overshoot instead of easing in
  const enter = spring({ frame, fps, config: { damping: 11, stiffness: 120, mass: 0.9 } });
  const exit = interpolate(frame, [outroStart - introEnd - 2, outroStart - introEnd + 10], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  // after the last scene ends (the outro exit) the last scene stays the active one
  const found = scenes.findIndex((s) => abs >= s.from && abs < s.to);
  const idx = found === -1 ? (abs < scenes[0].from ? 0 : scenes.length - 1) : found;
  const active = scenes[idx];
  const cuts = scenes.slice(1).map((s) => s.from - introEnd);
  // every cut swings the window in 3D and bumps its scale, then it springs back
  const sw = idx === 0 ? 1 : spring({ frame: abs - active.from, fps, config: { damping: 9, stiffness: 200, mass: 0.6 } });
  const swing = (1 - sw) * dirOf(idx) * -8;
  const bump = 0.94 + sw * 0.06;
  return (
    <AbsoluteFill style={{ transform: shake(frame, [4, ...cuts], 11, 8) }}>
      <Shockwave at={2} size={1300} len={22} />
      {cuts.map((c) => <Shockwave key={`w${c}`} at={c} size={1200} len={18} color={SKY} />)}
      <AbsoluteFill style={{ opacity: 1 - exit }}>
        <SceneLabel scene={active} prev={idx > 0 ? scenes[idx - 1] : null} index={idx} count={scenes.length} sceneFrame={abs - active.from} />
      </AbsoluteFill>
      <div style={{
        position: 'absolute', left: WIN.left, top: WIN.top, width: WIN.width, height: WIN_H,
        borderRadius: 18, overflow: 'hidden', background: '#fff',
        boxShadow: `0 60px 140px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.14), 0 0 ${80 + (1 - sw) * 120}px rgba(59,130,246,${0.25 + (1 - sw) * 0.5})`,
        transform: `perspective(2200px) translateY(${(1 - enter) * 340 + exit * -40}px) rotateX(${(1 - enter) * 30}deg) rotateY(${swing}deg) scale(${(0.78 + enter * 0.22) * bump * (1 + exit * 0.6)})`,
        opacity: Math.min(1, Math.max(0, enter) * 1.6) * (1 - exit),
        filter: exit > 0 ? `blur(${exit * 18}px)` : undefined,
      }}>
        <Toolbar hash={active.hash} />
        <div style={{ position: 'relative', width: WIN.width, height: 1080 * K, overflow: 'hidden', background: '#fafafa' }}>
          {scenes.map((s, i) => (
            <Sequence key={s.id} from={s.from - introEnd} durationInFrames={s.to - s.from + TRANSITION} layout="none">
              <DemoClip scene={s} first={i === 0} dir={dirOf(i)} />
            </Sequence>
          ))}
          {/* the wipe travels the way the new scene moves (it enters from its dir side) */}
          {scenes.slice(1).map((s, i) => <Wipe key={`p${s.id}`} at={s.from - introEnd} dir={-dirOf(i + 1)} />)}
          {scenes.slice(1).map((s) => <Streak key={s.id} at={s.from - introEnd + 3} len={10} opacity={0.6} />)}
          {/* the rebuilt Checker / Generator compress seconds or minutes of waiting: say so while it runs */}
          {active.kind === 'mg' && (() => {
            const lt = (abs - active.from) / fps;
            const [a, b] = active.feature === 'checker' ? [CHECKER_TIMES.click, CHECKER_TIMES.result] : [GENERATOR_TIMES.click, GENERATOR_TIMES.click + GENERATOR_TIMES.queued + 7 * GENERATOR_TIMES.stageLen];
            return lt >= a && lt < b ? <SpedUp /> : null;
          })()}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- 4. outro ----------

const Outro = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const bg = interpolate(frame, [0, 6], [0, 1], clamp);
  const logo = spring({ frame: frame - 4, fps, config: { damping: 11, stiffness: 150 } });
  const ring = interpolate(frame, [4, 28], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const tag = spring({ frame: frame - 20, fps, config: { damping: 15, stiffness: 170 } });
  const cta = spring({ frame: frame - 32, fps, config: { damping: 12, stiffness: 170 } });
  const shine = interpolate(frame, [40, 72], [-30, 130], clamp);
  return (
    <AbsoluteFill style={{ opacity: bg, transform: shake(frame, [2], 18, 10) }}>
      <Background pulse={interpolate(frame, [0, 20], [1, 0.25], clamp)} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        {[0, 6].map((d) => {
          const r = interpolate(frame, [4 + d, 30 + d], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
          return <div key={d} style={{ position: 'absolute', width: 600, height: 600, borderRadius: '50%', border: `2px solid ${SKY}`, transform: `scale(${0.2 + r * 2.4})`, opacity: (1 - r) * 0.6 }} />;
        })}
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 30 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 32, transform: `scale(${0.92 + ring * 0.08})` }}>
          <Img src={staticFile('cite-logo.png')} style={{ width: 140, height: 140, transform: `scale(${logo}) rotate(${(1 - logo) * 120}deg)` }} />
          <KineticWord text="SyllBase" delay={6} size={170} stagger={1} />
        </div>
        <div style={{ fontFamily: FONT, fontSize: 60, fontWeight: 600, letterSpacing: '-0.03em', color: SKY, opacity: tag, transform: `translateY(${(1 - tag) * 30}px)`, filter: `blur(${(1 - tag) * 6}px)` }}>
          Syllabi, simplified.
        </div>
        <div style={{
          marginTop: 16, position: 'relative', overflow: 'hidden', padding: '22px 44px', borderRadius: 999, background: BLUE,
          fontFamily: FONT, fontSize: 32, fontWeight: 600, color: '#fff', letterSpacing: '-0.01em',
          boxShadow: `0 20px 60px rgba(37,99,235,${0.35 + cta * 0.3})`, opacity: cta, transform: `scale(${0.8 + cta * 0.2})`,
        }}>
          Sign in with your institutional account →
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${shine}%`, width: '25%', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent)', transform: 'skewX(-20deg)' }} />
        </div>
        <div style={{ fontFamily: FONT, fontSize: 24, color: 'rgba(255,255,255,0.55)', marginTop: 8, opacity: cta }}>
          Build · Validate · Review · Approve · Archive · Analyze
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- the whole promo ----------

export const Promo = () => {
  const { fps, durationInFrames } = useVideoConfig();
  const schedule = buildSchedule(fps, durationInFrames);
  const { hookEnd, introEnd, outroStart } = schedule;
  return (
    <AbsoluteFill style={{ backgroundColor: INK }}>
      <Background />
      <Sequence durationInFrames={hookEnd + 2}>
        <Hook schedule={schedule} />
      </Sequence>
      <Sequence from={hookEnd} durationInFrames={introEnd - hookEnd + 6}>
        <Title duration={introEnd - hookEnd + 6} />
      </Sequence>
      <Sequence from={introEnd} durationInFrames={outroStart + 12 - introEnd}>
        <DemoWindow schedule={schedule} />
      </Sequence>
      <Sequence from={outroStart}>
        <Outro />
      </Sequence>
      <Flash at={hookEnd} len={8} peak={0.8} />
      <Flash at={introEnd + 5} len={7} peak={0.3} />
      <Flash at={outroStart + 2} len={10} peak={0.7} />
      <Vignette />
      {getInputProps().stem !== 'sfx' && <Audio src={staticFile('voiceover.mp3')} />}
      <SoundDesign schedule={schedule} />
    </AbsoluteFill>
  );
};
