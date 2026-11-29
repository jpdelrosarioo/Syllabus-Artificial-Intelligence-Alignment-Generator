// The v2 cut, worked out from the voiceover timings (src/v2/vo.json): used by the Remotion compositions and by the scripts that write the
// caption files, so the video, the teaser and the .srt files always agree.
export const TAIL = 1.4; // seconds the end card holds after the last word

export const lineOf = (vo, id) => vo.lines.find((l) => l.id === id);

// start time of a spoken word (first match, or the nth) inside one line of the script
export const wordOf = (vo, id, text, nth = 0) => {
  const key = text.toLowerCase();
  const hits = vo.words.filter((w) => w.line === id && w.text.toLowerCase().replace(/[^a-z0-9-]/g, '').startsWith(key));
  if (!hits[nth]) throw new Error(`word not found: ${id} / ${text}`);
  return hits[nth].start;
};

// where each scene starts: a beat before its line begins
export function cutsOf(vo) {
  const l = (id) => lineOf(vo, id).start;
  return {
    brand: l('brand') - 0.12, build: l('build') - 0.15, check: l('check') - 0.15, generate: l('generate') - 0.12,
    approve: l('approve') - 0.12, prove: l('prove') - 0.12, cta: l('cta') - 0.12,
  };
}

export const fullLength = (vo) => vo.duration + TAIL;

// The Reels / Stories teaser: the hook, "This is SyllBase.", the AI Checker, and the end card ([from, to] in full-cut seconds).
export function teaserSegments(vo) {
  const c = cutsOf(vo);
  return [[0, c.brand], [wordOf(vo, 'brand', 'This') - 0.3, c.build], [c.check, c.generate], [c.cta, fullLength(vo)]];
}
export const teaserLength = (vo) => teaserSegments(vo).reduce((s, [a, b]) => s + (b - a), 0);
