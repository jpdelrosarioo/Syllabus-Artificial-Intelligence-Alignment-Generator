import React from 'react';
import { Audio, Sequence, getInputProps, interpolate, staticFile, useVideoConfig } from 'remotion';
import marks from './demoMarks.json';
import { sceneRate } from './timeline.js';
import { CHECKER_TIMES, GENERATOR_TIMES } from './app-ui/Features.jsx';

// Music bed and sound effects (all generated with ElevenLabs, in public/music.mp3 and public/sfx/).
// Times of things that happen in the real recording are given in recording seconds (demoMarks.json) and mapped
// onto the composition through the scene that shows them, so a click sound lands on the frame the UI reacts.

// Composition frame at which recording time `ft` is on screen, or null when no scene shows it.
function footageFrame(scenes, ft, fps) {
  for (const [i, s] of scenes.entries()) {
    if (s.kind === 'mg' || ft < s.in || ft > s.out) continue;
    const f = Math.round(s.from + ((ft - s.in) / sceneRate(s, fps, i === 0)) * fps);
    if (f >= s.from && f < s.to) return f;
  }
  return null;
}

const Cue = ({ at, src, volume }) => (at == null || at < 0 ? null : (
  <Sequence from={at} layout="none">
    <Audio src={staticFile(src)} volume={volume} />
  </Sequence>
));

export const SoundDesign = ({ schedule }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const { slams, oneWorkspace, hookEnd, introEnd, outroStart, scenes, voStart } = schedule;
  const f = (s) => Math.round(s * fps);

  // Music: full energy under the opener, ducks as the voice starts, lifts a little for the outro, fades out.
  const music = (frame) => interpolate(
    frame,
    [0, 3, voStart - f(0.25), voStart + f(0.2), outroStart, outroStart + f(0.4), durationInFrames - f(0.8), durationInFrames],
    [0, 0.34, 0.34, 0.11, 0.11, 0.16, 0.16, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  // Real UI clicks in the recording (seconds): the builder step buttons.
  const clicks = [10.93, 11.9, 12.8, 13.7].map((t) => footageFrame(scenes, t, fps));
  // The rebuilt AI Checker and Syllabus Generator: the button presses, then a chime as the result lands.
  const mg = (feature) => scenes.find((s) => s.feature === feature);
  const checker = mg('checker');
  const generator = mg('generator');
  const genDone = GENERATOR_TIMES.click + GENERATOR_TIMES.queued + 7 * GENERATOR_TIMES.stageLen;
  if (checker) clicks.push(checker.from + f(CHECKER_TIMES.click));
  if (generator) clicks.push(generator.from + f(GENERATOR_TIMES.click));
  const resultChimes = [checker && checker.from + f(CHECKER_TIMES.result + 0.15), generator && generator.from + f(genDone)].filter((x) => x != null);
  // "IT 202" is typed from 40.5 s; the typing effect's first keystroke is 0.23 s into the file.
  const typing = footageFrame(scenes, marks.repository + 5.8, fps);
  // --props='{"stem":"sfx"}' renders the effects alone, for checking where each cue lands.
  const sfxOnly = getInputProps().stem === 'sfx';

  return (
    <>
      {!sfxOnly && <Audio src={staticFile('music.mp3')} volume={music} />}
      {/* opener: a swoosh (peak ~0.2 s in) on every role slam, a click as "One workspace." lands */}
      {slams.map((s, i) => <Cue key={`s${i}`} at={Math.max(0, s - f(0.15))} src="sfx/swoosh.mp3" volume={1.8} />)}
      <Cue at={oneWorkspace} src="sfx/click.mp3" volume={1.6} />
      {/* title: the hit's impact (0.7 s into the file) lands as the zoom-through flashes into "SyllBase" */}
      <Cue at={hookEnd - f(0.6)} src="sfx/logo-hit.mp3" volume={0.6} />
      {/* window fly-in, then one swoosh per scene cut */}
      <Cue at={introEnd - f(0.1)} src="sfx/swoosh.mp3" volume={2} />
      {scenes.slice(1).map((s) => <Cue key={s.id} at={s.from - f(0.15)} src="sfx/swoosh.mp3" volume={1.4} />)}
      {clicks.map((at, i) => <Cue key={`c${i}`} at={at} src="sfx/click.mp3" volume={1.4} />)}
      {resultChimes.map((at, i) => <Cue key={`r${i}`} at={at} src="sfx/chime.mp3" volume={0.45} />)}
      <Cue at={typing == null ? null : typing - f(0.23)} src="sfx/typing.mp3" volume={2.2} />
      {/* outro: logo hit with the flash, chime as the call-to-action button pops */}
      <Cue at={outroStart + 2 - f(0.6)} src="sfx/logo-hit.mp3" volume={0.45} />
      <Cue at={outroStart + 32} src="sfx/chime.mp3" volume={0.6} />
    </>
  );
};
