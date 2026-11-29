import { DEMO_SCENES } from './scenes.js';
import timings from './voTimings.json';

// One schedule for picture and sound, driven by the voiceover timings so every cut lands on its line.
export const DEMO_IDS = ['dashboard', 'builder', 'checker', 'generator', 'review', 'repository', 'insights'];
export const TRANSITION = 10; // frames a scene's push-in overlaps the scene before it
export const BEAT = 0.508; // seconds per beat of public/music.mp3 (~118 BPM, measured from its kick onsets)

// Target-user opener: one slam per beat, then "One workspace." (all real SyllBase roles, src/lib/roles.js).
export const AUDIENCE = [
  { role: 'Faculty', line: 'write it' },
  { role: 'Administrators', line: 'set the curriculum' },
  { role: 'Reviewers', line: 'Asst. VPAA · LIC Director' },
  { role: 'VPAA', line: 'approves it' },
  { role: 'Students', line: 'read it' },
];

const at = (id) => timings.lines.find((l) => l.id === id);

export function buildSchedule(fps, totalFrames) {
  const f = (s) => Math.round(s * fps);
  const slams = AUDIENCE.map((_, i) => f(i * BEAT));
  const oneWorkspace = f(AUDIENCE.length * BEAT);
  const hookEnd = f(at('intro').start - 0.05);
  const introEnd = f(at('dashboard').start - 0.2);
  const outroStart = f(at('outro').start - 0.35);
  const scenes = [];
  DEMO_IDS.forEach((id, i) => {
    const start = i === 0 ? introEnd : f(at(id).start - 0.15);
    const end = i + 1 < DEMO_IDS.length ? f(at(DEMO_IDS[i + 1]).start - 0.15) : outroStart;
    const parts = DEMO_SCENES[id];
    const each = (end - start) / parts.length;
    parts.forEach((p, j) => scenes.push({ ...p, id: `${id}-${j}`, from: Math.round(start + j * each), to: Math.round(start + (j + 1) * each) }));
  });
  return { slams, oneWorkspace, hookEnd, introEnd, outroStart, scenes, totalFrames, voStart: f(at('intro').start) };
}

// How fast a scene plays its footage: slowed down only when the voice line is longer than the footage window.
export const sceneRate = (s, fps, first) => (s.kind === 'mg' ? 1 : Math.min(1, (s.out - s.in) / ((s.to - s.from + (first ? 1 : TRANSITION)) / fps)));
