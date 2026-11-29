import marks from './demoMarks.json';

// Which part of the real recording each voiceover line shows, and where the camera looks.
// `in`/`out` are seconds in app-demo.mp4 (from demoMarks.json, written when the recording was encoded).
// Camera keys use recording time (seconds) and recording pixels (1920x1080): s = zoom, x/y = point kept centred.
export const DEMO_SCENES = {
  dashboard: [{
    label: 'Dashboard', hash: 'dashboard', in: marks.dashboard + 0.1, out: marks.builder - 0.1,
    cam: [{ t: 0, s: 1, x: 960, y: 540 }, { t: 3.2, s: 1.14, x: 900, y: 430 }, { t: 7.5, s: 1.22, x: 960, y: 560 }],
  }],
  builder: [{
    // the builder shows "Loading the syllabus builder…" for about 0.8 s after the click
    label: 'Syllabus Builder', hash: 'builder', in: marks.builder + 0.95, out: marks.checker - 0.1,
    cam: [{ t: 0, s: 1, x: 960, y: 540 }, { t: 0.7, s: 1.55, x: 700, y: 430 }, { t: 6.5, s: 1.62, x: 680, y: 440 }],
  }],
  // The faculty AI Checker and the Syllabus Generator are rebuilt from the app's code (src/app-ui/Features.jsx) instead of recorded:
  // the recording was made as the administrator, who sees the reviewer's checker and has no subject to generate for.
  // For these `kind: 'mg'` scenes camera time is scene time and pixels are those of the rebuilt 1920x1080 page.
  checker: [{
    kind: 'mg', feature: 'checker', label: 'AI Checker', hash: 'ai',
    cam: [
      { t: 0, s: 1, x: 960, y: 540 },
      { t: 0.55, s: 1.45, x: 1330, y: 330 }, // the pick bar and Run Checker
      { t: 1.25, s: 1.45, x: 1330, y: 330 },
      { t: 1.85, s: 1.7, x: 640, y: 390 }, // the Gemini emblem and the thinking line
      { t: 4.0, s: 1.7, x: 640, y: 390 },
      { t: 4.6, s: 2.0, x: 560, y: 390 }, // the score ring and the result line
      { t: 8, s: 2.1, x: 560, y: 390 },
    ],
  }],
  generator: [{
    kind: 'mg', feature: 'generator', label: 'Syllabus Generator', hash: 'generator',
    cam: [
      { t: 0, s: 1, x: 960, y: 540 },
      { t: 0.45, s: 1.35, x: 720, y: 480 }, // the notes card and Generate draft
      { t: 1.05, s: 1.15, x: 1084, y: 470 }, // the whole progress card and the step rail
      { t: 3.4, s: 1.18, x: 1084, y: 470 },
      { t: 4.0, s: 1.4, x: 900, y: 420 }, // "Your draft is ready"
      { t: 7, s: 1.45, x: 900, y: 420 },
    ],
  }],
  review: [{
    label: 'Review & Approval', hash: 'review', in: marks.review + 0.1, out: marks.curriculum - 0.1,
    cam: [{ t: 0, s: 1.3, x: 820, y: 330 }, { t: 3.8, s: 1.5, x: 780, y: 300 }],
  }],
  curriculum: [{
    // the curriculum shows its empty state until the catalog loads (~1.7 s after the click)
    label: 'Curriculum', hash: 'courses', in: marks.curriculum + 1.75, out: marks.repository - 0.1,
    cam: [{ t: 0, s: 1.1, x: 960, y: 460 }, { t: 2.2, s: 1.2, x: 960, y: 520 }, { t: 6.8, s: 1.3, x: 1000, y: 620 }],
  }],
  repository: [{
    // "IT 202" is typed into the search between about +5.8 s and +7.8 s
    label: 'Repository', hash: 'repository', in: marks.repository + 5.4, out: marks.repository + 9.9,
    cam: [{ t: 0, s: 1.6, x: 900, y: 260 }, { t: 2.5, s: 1.6, x: 900, y: 270 }, { t: 3.4, s: 1.35, x: 1000, y: 380 }, { t: 6, s: 1.4, x: 1000, y: 390 }],
  }],
  insights: [
    {
      // starts after 'Loading faculty assignments…'
      label: 'Compliance', hash: 'compliance', in: marks.compliance + 0.8, out: marks.analytics - 0.1,
      cam: [{ t: 0, s: 1.35, x: 960, y: 400 }, { t: 3.6, s: 1.45, x: 960, y: 420 }],
    },
    {
      // starts after the loading placeholders
      label: 'Analytics', hash: 'analytics', in: marks.analytics + 0.9, out: marks.reports - 0.1,
      cam: [{ t: 0, s: 1.15, x: 960, y: 480 }, { t: 6, s: 1.28, x: 960, y: 520 }],
    },
    {
      // starts after the loading placeholders
      label: 'Reports', hash: 'reports', in: marks.reports + 0.75, out: marks.end,
      cam: [{ t: 0, s: 1.35, x: 860, y: 380 }, { t: 3.5, s: 1.45, x: 860, y: 400 }],
    },
  ],
};
