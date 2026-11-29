import { useEffect, useMemo, useRef, useState } from 'react';
import StableButton from '../components/StableButton';
import { Field, Icon, PageHead, Toggle } from '../components/ui';
import Select from '../components/Select';
import FormPaper from './builder2/FormPaper';
import { adminSettings } from '../lib/api';
import { defaultModel } from '../lib/syllabusModel';
import { CURRENT_SCHOOL_YEAR } from '../lib/schoolYear';
import { downloadSyllabusDocx } from '../lib/syllabusDocx';
import {
  DEFAULT_SYLLABUS_TEMPLATE,
  getSyllabusTemplate,
  normalizeSyllabusTemplate,
  setSyllabusTemplate,
  templateLogoSrc,
} from '../lib/syllabusTemplate';
import { phDate } from '../lib/phTime';
import { t } from '../i18n/index.js';

const TABS = [
  { id: 'header', labelKey: 'tpl.tabHeader', icon: 'textHeading' },
  { id: 'sections', labelKey: 'tpl.tabSections', icon: 'listOrdered' },
  { id: 'signoff', labelKey: 'tpl.tabSignoff', icon: 'pen' },
  { id: 'word', labelKey: 'tpl.tabWord', icon: 'filePlus' },
  { id: 'preview', labelKey: 'tpl.tabPreview', icon: 'previewDocument' },
];

const SECTION_FIELDS = [
  ['code', 'I. Course Code'],
  ['title', 'II. Course Title'],
  ['description', 'III. Course Description'],
  ['prereq', 'IV. Pre-requisite'],
  ['credits', 'V. Credit Units'],
  ['clos', 'VI. Course Learning Outcomes'],
  ['plan', 'VII. Learning Plan'],
  ['reqs', 'VIII. Course Requirements'],
  ['refs', 'IX. Suggested References'],
  ['grading', 'X. Grading System'],
];

const OUTCOMES_FIELDS = [
  ['vision', 'Vision Column Header'],
  ['mission', 'Mission Column Header'],
  ['egas', 'Expected Graduate Attributes Header'],
  ['pos', 'Program Outcomes Header'],
  ['clos', 'Course Learning Outcomes Header'],
];

const REF_GROUP_FIELDS = [
  ['books', 'Group A — Books'],
  ['program', 'Group B — Internet Programming'],
  ['online', 'Group C — Internet References'],
  ['electronics', 'Group D — Electronics'],
];

const SIGNOFF_ROLE_OPTIONS = [
  ['faculty', 'Faculty (Author)'],
  ['dean', 'Dean (Stage 1)'],
  ['asst_vpaa', 'Asst. VPAA (Stage 2)'],
  ['lic_director', 'LIC Director (Stage 3)'],
  ['vpaa', 'VPAA (Final Approver)'],
  ['custom', 'Custom Signatory'],
];

const DATE_SEP_PRESETS = [
  [' - ', 'Dash (Title - Date)'],
  ['/Date: ', 'Slash (Title/Date:)'],
  [' / ', 'Space Slash (Title / Date)'],
];

const WORD_SCALAR_DOCS = [
  ['{institution_name}', 'Institution name'],
  ['{institution_former_name}', 'Former institution name'],
  ['{institution_address}', 'Institution address'],
  ['{college_name}', 'College / department name'],
  ['{school_year}', 'Academic / school year'],
  ['{course_code}', 'Course code (I)'],
  ['{course_title}', 'Course title (II)'],
  ['{course_description}', 'Course description (III)'],
  ['{prerequisite}', 'Pre-requisite (IV)'],
  ['{credit_units}', 'Credit units (V)'],
  ['{vision}', 'Institution vision'],
  ['{mission}', 'Institution mission'],
  ['{egas}', 'Expected graduate attributes'],
  ['{pos}', 'Program outcomes'],
  ['{clos}', 'Course learning outcomes'],
  ['{requirements}', 'Course requirements (VIII)'],
  ['{references}', 'Suggested references (IX)'],
  ['{grading_system}', 'Grading system summary (X)'],
  ['{term_grade_formula}', 'Term grade formula'],
  ['{final_rating_formula}', 'Final rating formula'],
  ['{prepared_by}', 'Faculty author name'],
  ['{prepared_date}', 'Submission date'],
  ['{sign_dean_name}', 'Dean name'],
  ['{sign_dean_date}', 'Dean sign-off date'],
  ['{sign_asst_vpaa_name}', 'Asst. VPAA name'],
  ['{sign_asst_vpaa_date}', 'Asst. VPAA sign-off date'],
  ['{sign_lic_director_name}', 'LIC Director name'],
  ['{sign_lic_director_date}', 'LIC Director sign-off date'],
  ['{sign_vpaa_name}', 'VPAA name'],
  ['{sign_vpaa_date}', 'VPAA approval date'],
  ['{modifications}', 'Modifications checklist'],
  ['{form_code}', 'ISO form control code'],
];

const SAMPLE_FACULTY = 'ALESSANDRO RAPHAEL R. SOLIS';
const SAMPLE_SIGNOFFS = {
  submitted: { at: '2026-08-10T09:00:00Z' },
  stages: {
    dean: { cleared: true, by: 'DR. EDNA F. DAYAO', at: '2026-08-12T10:00:00Z' },
    asst_vpaa: { cleared: true, by: 'DR. ROSALYN S. GALVEZ', at: '2026-08-14T11:00:00Z' },
    lic_director: { cleared: true, by: 'DR. MARIA MERCEDEZ M. HAZ', at: '2026-08-15T14:00:00Z' },
  },
  approved: { by: 'DR. JAYMARK B. SANTOS', at: '2026-08-18T16:00:00Z' },
};

const BASE_SAMPLE_SYLLABUS = {
  meta: {
    code: 'IT 305',
    title: 'WEB SYSTEMS AND TECHNOLOGIES',
    program: 'BSIT',
    courseId: 1,
    prereq: 'IT 204',
    lecture: '2',
    lab: '1',
    academicYear: CURRENT_SCHOOL_YEAR.label,
  },
  description: [
    {
      id: 'd1',
      t: 'This course covers modern web architecture, semantic HTML5, responsive CSS, client-side JavaScript, server-side scripting, and secure deployment practices for enterprise web applications.',
    },
  ],
  outcomes: {
    vision: 'La Consolacion University Philippines is a Christ-centered, Augustinian Marian educational community forming competent and compassionate leaders.',
    mission: {
      lead: 'To achieve its vision, the university commits to:',
      items: [
        'Deliver holistic, outcomes-based instruction grounded in Catholic Augustinian values.',
        'Advance research, innovation, and community extension for sustainable development.',
      ],
    },
    egas: [
      { no: 1, name: 'Christ-Centered and Value-Driven Leader', short: 'Values' },
      { no: 2, name: 'Lifelong Learner and Critical Thinker', short: 'Critical Thinking' },
      { no: 3, name: 'Innovative and Globally Competitive Professional', short: 'Innovation' },
    ],
    pos: [
      { no: 1, text: 'Apply knowledge of computing, science, and mathematics appropriate to the discipline.', egas: [2, 3] },
      { no: 2, text: 'Design, implement, and evaluate web-based computing solutions to meet user needs.', egas: [1, 3] },
    ],
  },
  clos: [
    {
      id: 'c1',
      level: 'Cognitive',
      title: 'Web Architecture',
      statement: 'Analyze client-server protocols, web standards, and accessibility guidelines in web systems.',
      egas: [2],
      pos: [1],
    },
    {
      id: 'c2',
      level: 'Psychomotor',
      title: 'Full-Stack Implementation',
      statement: 'Build and deploy a responsive, database-backed web application with proper security controls.',
      egas: [1, 3],
      pos: [2],
    },
  ],
  plan: [
    {
      id: 'p1',
      kind: 'lesson',
      week: '1-2',
      ilos: [{ id: 'i1', text: 'Explain HTTP request/response lifecycles and semantic document structure.', tags: ['clo:c1'] }],
      contents: '**Web Foundations**\n- HTTP/HTTPS lifecycle\n- Semantic HTML5 & ARIA',
      activities: '- Interactive lecture\n- Live DOM inspection lab',
      tasks: '- Diagnostic quiz\n- Semantic page laboratory exercise',
      values: 'Integrity and diligence in craftsmanship',
    },
    {
      id: 'p2',
      kind: 'exam',
      week: '6',
      ilos: [{ id: 'i2', text: 'Demonstrate mastery of foundational web architecture and styling concepts.', tags: [] }],
      contents: 'PRELIM EXAMINATION',
      activities: '- Written & practical exam',
      tasks: '- Prelim Examination',
      values: 'Honesty and accountability',
    },
    {
      id: 'p3',
      kind: 'lesson',
      week: '7-11',
      ilos: [{ id: 'i3', text: 'Implement secure REST APIs and server-side state management.', tags: ['clo:c2'] }],
      contents: '**Server-Side Engineering**\n- REST endpoints and validation\n- Session & role-based access control',
      activities: '- Guided coding workshop\n- Code review session',
      tasks: '- API laboratory rubric\n- Mid-project milestone demo',
      values: 'Stewardship and collaborative responsibility',
    },
    {
      id: 'p4',
      kind: 'exam',
      week: '12',
      ilos: [{ id: 'i4', text: 'Apply server-side concepts to solve realistic integration tasks.', tags: [] }],
      contents: 'MIDTERM EXAMINATION',
      activities: '- Practical examination',
      tasks: '- Midterm Examination',
      values: 'Honesty and perseverance',
    },
    {
      id: 'p5',
      kind: 'exam',
      week: '18',
      ilos: [{ id: 'i5', text: 'Present and defend the deployed capstone web system.', tags: [] }],
      contents: 'FINAL EXAMINATION',
      activities: '- Final project defense',
      tasks: '- Final Examination & Defense',
      values: 'Excellence and service',
    },
  ],
  reqs: [
    { id: 'r1', t: 'Regular attendance and active participation in laboratory sessions.' },
    { id: 'r2', t: 'Completion of all laboratory exercises, quizzes, and term examinations.' },
    { id: 'r3', t: 'Deployed full-stack web application project with technical documentation.' },
  ],
  refs: {
    books: {
      na: false,
      items: [
        { id: 'b1', t: 'Duckett, J. (2022). HTML and CSS: Design and build websites. John Wiley & Sons.' },
      ],
    },
    program: { na: true, items: [] },
    online: {
      na: false,
      items: [
        { id: 'e1', t: 'MDN Web Docs. (2026). Web technology for developers. https://developer.mozilla.org/' },
      ],
    },
    electronics: { na: true, items: [] },
  },
  grading: {
    rows: [
      { id: 'g1', label: 'Class Standing', pct: 60, items: 'Quizzes & Recitation\nLaboratory Exercises\nProject Milestones' },
      { id: 'g2', label: 'Major Examination', pct: 40, items: '' },
    ],
    override: { on: false, term: '', final: '' },
  },
};

function stripServerMeta(tpl) {
  const clean = normalizeSyllabusTemplate(tpl);
  delete clean.updatedAt;
  delete clean.updatedBy;
  return clean;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const slugifyKey = (label, existingKeys) => {
  const base = 'custom_' + (String(label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 26) || 'col');
  if (!existingKeys.has(base)) return base;
  let i = 2;
  while (existingKeys.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
};

export default function SyllabusTemplateEditor({ notify }) {
  const initial = useMemo(() => getSyllabusTemplate(), []);
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [tab, setTab] = useState('header');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState({ left: false, right: false });
  const [docxBusy, setDocxBusy] = useState(false);
  const [wordUploadBusy, setWordUploadBusy] = useState(false);
  const [detectedTags, setDetectedTags] = useState(null);
  const [hasPlanLoop, setHasPlanLoop] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState('');
  const [newMod, setNewMod] = useState('');
  const [newColLabel, setNewColLabel] = useState('');
  const [newColPlaceholder, setNewColPlaceholder] = useState('');
  const leftFileRef = useRef(null);
  const rightFileRef = useRef(null);
  const wordFileRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    adminSettings.template()
      .then((res) => {
        if (cancelled) return;
        const tpl = setSyllabusTemplate(res?.template || res);
        setSaved(tpl);
        setDraft(tpl);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load the syllabus template.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const dirty = useMemo(
    () => JSON.stringify(stripServerMeta(draft)) !== JSON.stringify(stripServerMeta(saved)),
    [draft, saved],
  );

  // Build sample syllabus with placeholder text for any custom Learning Plan columns added by VPAA
  const sampleSyllabus = useMemo(() => {
    const customCols = (draft.planLayout || []).filter((c) => !c.builtin);
    if (!customCols.length) return BASE_SAMPLE_SYLLABUS;
    return {
      ...BASE_SAMPLE_SYLLABUS,
      plan: BASE_SAMPLE_SYLLABUS.plan.map((row) => ({
        ...row,
        custom: Object.fromEntries(customCols.map((c) => [c.key, c.placeholder || `Sample ${c.label.toLowerCase()}`])),
      })),
    };
  }, [draft.planLayout]);

  const patchSection = (group, key, value) => {
    setError('');
    setDraft((prev) => ({
      ...prev,
      [group]: { ...prev[group], [key]: value },
    }));
  };

  // ---- Learning Plan Dynamic Column Designer ----
  const updatePlanCol = (idx, patch) => {
    setError('');
    setDraft((prev) => {
      const next = prev.planLayout.map((col, i) => (i === idx ? { ...col, ...patch } : col));
      const nextPlanCols = { ...prev.planColumns };
      next.forEach((c) => { if (c.builtin && Object.hasOwn(nextPlanCols, c.key)) nextPlanCols[c.key] = c.label; });
      return { ...prev, planLayout: next, planColumns: nextPlanCols };
    });
  };

  const movePlanCol = (idx, delta) => {
    setDraft((prev) => {
      const list = [...prev.planLayout];
      const target = idx + delta;
      if (target < 0 || target >= list.length) return prev;
      [list[idx], list[target]] = [list[target], list[idx]];
      return { ...prev, planLayout: list };
    });
  };

  const removePlanCol = (idx) => {
    setDraft((prev) => {
      const col = prev.planLayout[idx];
      if (!col || col.builtin) return prev;
      return { ...prev, planLayout: prev.planLayout.filter((_, i) => i !== idx) };
    });
  };

  const addPlanCol = () => {
    const label = newColLabel.replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!label) return;
    if (draft.planLayout.length >= 12) {
      setError('Up to 12 Learning Plan columns are supported.');
      return;
    }
    const existing = new Set(draft.planLayout.map((c) => c.key));
    const key = slugifyKey(label, existing);
    setError('');
    setDraft((prev) => ({
      ...prev,
      planLayout: [
        ...prev.planLayout,
        {
          key,
          label: label.toUpperCase(),
          width: 12,
          visible: true,
          builtin: false,
          placeholder: newColPlaceholder.trim().slice(0, 100) || `Enter ${label.toLowerCase()}`,
        },
      ],
    }));
    setNewColLabel('');
    setNewColPlaceholder('');
  };

  // ---- Sign-off Block Visual Designer ----
  const updateSignoffCols = (updater) => {
    setError('');
    setDraft((prev) => {
      const nextCols = updater(prev.signoff.columns || []);
      return { ...prev, signoff: { ...prev.signoff, columns: nextCols } };
    });
  };

  const addSignoffColumn = () => {
    if ((draft.signoff.columns || []).length >= 4) return;
    updateSignoffCols((cols) => [
      ...cols,
      {
        id: `col_${Date.now().toString(36)}`,
        heading: 'Noted by:',
        slots: [{ id: `slot_${Date.now().toString(36)}`, role: 'custom', title: 'Program Chair', subHeading: '', defaultName: '' }],
      },
    ]);
  };

  const removeSignoffColumn = (cIdx) => {
    updateSignoffCols((cols) => (cols.length <= 1 ? cols : cols.filter((_, i) => i !== cIdx)));
  };

  const moveSignoffColumn = (cIdx, delta) => {
    updateSignoffCols((cols) => {
      const next = [...cols];
      const target = cIdx + delta;
      if (target < 0 || target >= next.length) return cols;
      [next[cIdx], next[target]] = [next[target], next[cIdx]];
      return next;
    });
  };

  const patchSignoffColumn = (cIdx, patch) => {
    updateSignoffCols((cols) => cols.map((c, i) => (i === cIdx ? { ...c, ...patch } : c)));
  };

  const addSignoffSlot = (cIdx) => {
    updateSignoffCols((cols) => cols.map((c, i) => {
      if (i !== cIdx || (c.slots || []).length >= 6) return c;
      return {
        ...c,
        slots: [
          ...(c.slots || []),
          { id: `slot_${Date.now().toString(36)}_${c.slots.length}`, role: 'custom', title: 'Program Chair', subHeading: '', defaultName: '' },
        ],
      };
    }));
  };

  const patchSignoffSlot = (cIdx, sIdx, patch) => {
    updateSignoffCols((cols) => cols.map((c, i) => (i === cIdx ? {
      ...c,
      slots: c.slots.map((s, j) => (j === sIdx ? { ...s, ...patch } : s)),
    } : c)));
  };

  const moveSignoffSlot = (cIdx, sIdx, delta) => {
    updateSignoffCols((cols) => cols.map((c, i) => {
      if (i !== cIdx) return c;
      const list = [...c.slots];
      const target = sIdx + delta;
      if (target < 0 || target >= list.length) return c;
      [list[sIdx], list[target]] = [list[target], list[sIdx]];
      return { ...c, slots: list };
    }));
  };

  const transferSignoffSlot = (fromColIdx, sIdx, toColIdx) => {
    if (fromColIdx === toColIdx) return;
    updateSignoffCols((cols) => {
      if (!cols[toColIdx] || cols[toColIdx].slots.length >= 6) return cols;
      const moved = cols[fromColIdx]?.slots?.[sIdx];
      if (!moved) return cols;
      return cols.map((c, i) => {
        if (i === fromColIdx) return { ...c, slots: c.slots.filter((_, j) => j !== sIdx) };
        if (i === toColIdx) return { ...c, slots: [...c.slots, moved] };
        return c;
      });
    });
  };

  const removeSignoffSlot = (cIdx, sIdx) => {
    updateSignoffCols((cols) => cols.map((c, i) => (i === cIdx ? {
      ...c,
      slots: c.slots.filter((_, j) => j !== sIdx),
    } : c)));
  };

  // ---- Modifications Checklist ----
  const updateModification = (index, value) => {
    setError('');
    setDraft((prev) => {
      const next = [...prev.revision.modifications];
      next[index] = value;
      return { ...prev, revision: { ...prev.revision, modifications: next } };
    });
  };

  const moveModification = (index, delta) => {
    setDraft((prev) => {
      const list = [...prev.revision.modifications];
      const target = index + delta;
      if (target < 0 || target >= list.length) return prev;
      [list[index], list[target]] = [list[target], list[index]];
      return { ...prev, revision: { ...prev.revision, modifications: list } };
    });
  };

  const removeModification = (index) => {
    setDraft((prev) => {
      if (prev.revision.modifications.length <= 1) return prev;
      return { ...prev, revision: { ...prev.revision, modifications: prev.revision.modifications.filter((_, i) => i !== index) } };
    });
  };

  const addModification = () => {
    const text = newMod.replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!text) return;
    if (draft.revision.modifications.length >= 20) {
      setError('Up to 20 modification checklist items are allowed.');
      return;
    }
    setError('');
    setDraft((prev) => ({
      ...prev,
      revision: { ...prev.revision, modifications: [...prev.revision.modifications, text] },
    }));
    setNewMod('');
  };

  // ---- Save / Discard / Reset ----
  const handleSave = async () => {
    if (busy || !dirty) return;
    setBusy(true);
    setError('');
    try {
      const payload = stripServerMeta(draft);
      payload.revision.modifications = draft.revision.modifications
        .map((m) => String(m || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean);
      const res = await adminSettings.saveTemplate(payload);
      const next = setSyllabusTemplate(res?.template || res);
      setSaved(next);
      setDraft(next);
      setConfirmReset(false);
      notify?.('Syllabus template saved. Builder columns, previews, and Word exports now use the updated template.');
    } catch (err) {
      setError(err.message || 'Could not save the syllabus template.');
    } finally {
      setBusy(false);
    }
  };

  const handleDiscard = () => {
    setDraft(saved);
    setError('');
    setConfirmReset(false);
  };

  const handleReset = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await adminSettings.resetTemplate();
      const next = setSyllabusTemplate(res?.template || res);
      setSaved(next);
      setDraft(next);
      setDetectedTags(null);
      setHasPlanLoop(null);
      setConfirmReset(false);
      notify?.('Syllabus template restored to the official LCUP defaults.');
    } catch (err) {
      setError(err.message || 'Could not reset the syllabus template.');
    } finally {
      setBusy(false);
    }
  };

  // ---- Logo Upload / Remove ----
  const handleLogoUpload = async (side, event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Logo image must be 2 MB or smaller.');
      return;
    }
    setLogoBusy((s) => ({ ...s, [side]: true }));
    setError('');
    try {
      const res = await adminSettings.uploadTemplateLogo(side, file);
      const serverTpl = setSyllabusTemplate(res?.template || res);
      const versionKey = side === 'left' ? 'leftLogoVersion' : 'rightLogoVersion';
      setSaved((prev) => ({
        ...prev,
        header: { ...prev.header, [versionKey]: serverTpl.header[versionKey] },
        updatedAt: serverTpl.updatedAt,
        updatedBy: serverTpl.updatedBy,
      }));
      setDraft((prev) => ({
        ...prev,
        header: { ...prev.header, [versionKey]: serverTpl.header[versionKey] },
        updatedAt: serverTpl.updatedAt,
        updatedBy: serverTpl.updatedBy,
      }));
      notify?.(`${side === 'left' ? 'Left' : 'Right'} header logo updated.`);
    } catch (err) {
      setError(err.message || 'Could not upload the logo image.');
    } finally {
      setLogoBusy((s) => ({ ...s, [side]: false }));
    }
  };

  const handleLogoRemove = async (side) => {
    setLogoBusy((s) => ({ ...s, [side]: true }));
    setError('');
    try {
      const res = await adminSettings.removeTemplateLogo(side);
      const serverTpl = setSyllabusTemplate(res?.template || res);
      const versionKey = side === 'left' ? 'leftLogoVersion' : 'rightLogoVersion';
      setSaved((prev) => ({
        ...prev,
        header: { ...prev.header, [versionKey]: '' },
        updatedAt: serverTpl.updatedAt,
        updatedBy: serverTpl.updatedBy,
      }));
      setDraft((prev) => ({
        ...prev,
        header: { ...prev.header, [versionKey]: '' },
        updatedAt: serverTpl.updatedAt,
        updatedBy: serverTpl.updatedBy,
      }));
      notify?.(`${side === 'left' ? 'Left' : 'Right'} header logo reverted to default.`);
    } catch (err) {
      setError(err.message || 'Could not revert the logo.');
    } finally {
      setLogoBusy((s) => ({ ...s, [side]: false }));
    }
  };

  // ---- MS Word (.docx) Template Handlers ----
  const handleDownloadStarterWord = async () => {
    setWordUploadBusy(true);
    setError('');
    try {
      const blob = await adminSettings.downloadTemplateStarterDocx();
      triggerBlobDownload(blob, 'LCUP-Syllabus-Starter-Template.docx');
    } catch (err) {
      setError(err.message || 'Could not download starter Word template.');
    } finally {
      setWordUploadBusy(false);
    }
  };

  const handleDownloadCurrentWord = async () => {
    setWordUploadBusy(true);
    setError('');
    try {
      const blob = await adminSettings.downloadCustomTemplateDocx();
      triggerBlobDownload(blob, draft.document.customDocxName || 'custom-syllabus-template.docx');
    } catch (err) {
      setError(err.message || 'Could not download custom Word template.');
    } finally {
      setWordUploadBusy(false);
    }
  };

  const handleUploadWordTemplate = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Word template (.docx) must be 10 MB or smaller.');
      return;
    }
    setWordUploadBusy(true);
    setError('');
    try {
      const res = await adminSettings.uploadTemplateDocx(file);
      const serverTpl = setSyllabusTemplate(res?.template || res);
      setDetectedTags(res?.detectedTags || []);
      setHasPlanLoop(Boolean(res?.hasPlanLoop));
      const syncDoc = (prev) => ({
        ...prev,
        document: {
          ...prev.document,
          useCustomDocx: serverTpl.document.useCustomDocx,
          customDocxVersion: serverTpl.document.customDocxVersion,
          customDocxName: serverTpl.document.customDocxName,
        },
        updatedAt: serverTpl.updatedAt,
        updatedBy: serverTpl.updatedBy,
      });
      setSaved(syncDoc);
      setDraft(syncDoc);
      notify?.(`Microsoft Word template "${serverTpl.document.customDocxName}" uploaded and enabled for Word exports.`);
    } catch (err) {
      setError(err.message || 'Could not upload the Word template.');
    } finally {
      setWordUploadBusy(false);
    }
  };

  const handleRemoveWordTemplate = async () => {
    setWordUploadBusy(true);
    setError('');
    try {
      const res = await adminSettings.removeTemplateDocx();
      const serverTpl = setSyllabusTemplate(res?.template || res);
      setDetectedTags(null);
      setHasPlanLoop(null);
      const syncDoc = (prev) => ({
        ...prev,
        document: { ...prev.document, useCustomDocx: false, customDocxVersion: '', customDocxName: '' },
        updatedAt: serverTpl.updatedAt,
        updatedBy: serverTpl.updatedBy,
      });
      setSaved(syncDoc);
      setDraft(syncDoc);
      notify?.('Custom Word template removed. Exports now use the built-in template designer.');
    } catch (err) {
      setError(err.message || 'Could not remove the Word template.');
    } finally {
      setWordUploadBusy(false);
    }
  };

  const handleDownloadSample = async ({ forceBuiltIn = false } = {}) => {
    if (docxBusy) return;
    setDocxBusy(true);
    setError('');
    try {
      await downloadSyllabusDocx(sampleSyllabus, {
        courseCode: 'LCUP-Template-Sample',
        faculty: SAMPLE_FACULTY,
        signoffs: SAMPLE_SIGNOFFS,
        template: draft,
        forceBuiltIn,
      });
    } catch (err) {
      setError(err.message || 'Could not generate sample Word document.');
    } finally {
      setDocxBusy(false);
    }
  };

  const copyTag = (tag) => {
    navigator.clipboard?.writeText(tag).then(() => notify?.(`Copied ${tag}`)).catch(() => {});
  };

  const isDefaultTemplate = useMemo(
    () => JSON.stringify(stripServerMeta(saved)) === JSON.stringify(stripServerMeta(DEFAULT_SYLLABUS_TEMPLATE)),
    [saved],
  );

  const customColumns = useMemo(() => (draft.planLayout || []).filter((c) => !c.builtin), [draft.planLayout]);
  const hasCustomDocx = Boolean(draft.document.customDocxVersion);

  return (
    <div className="tpl-editor" aria-busy={loading || busy}>
      <PageHead
        title={t('tpl.title')}
        subtitle={t('tpl.subtitle')}
        actions={(
          <>
            <StableButton type="button" className="btn outline" disabled={docxBusy || loading} onClick={() => handleDownloadSample()}>
              <Icon name="downloadSimple" size={16} />
              <span>{docxBusy ? t('tpl.generating') : t('tpl.sampleDocx')}</span>
            </StableButton>
            {dirty && (
              <StableButton type="button" className="btn outline" disabled={busy} onClick={handleDiscard}>
                {t('tpl.discard')}
              </StableButton>
            )}
            <StableButton
              type="button"
              className="btn outline"
              disabled={busy || loading || (isDefaultTemplate && !dirty)}
              onClick={() => setConfirmReset((v) => !v)}
            >
              <Icon name="revise" size={16} />
              <span>{t('tpl.resetDefaults')}</span>
            </StableButton>
            <StableButton type="button" className="btn primary" disabled={busy || loading || !dirty} onClick={handleSave}>
              <Icon name="floppyDisk" size={16} />
              <span>{busy ? t('tpl.saving') : t('tpl.saveTemplate')}</span>
            </StableButton>
          </>
        )}
      />

      <div className="tpl-status-bar">
        <div className="tpl-status-meta">
          {saved.updatedAt ? (
            <span className="muted">
              {saved.updatedBy
                ? t('tpl.lastSavedBy', { date: phDate(saved.updatedAt), by: saved.updatedBy })
                : t('tpl.lastSaved', { date: phDate(saved.updatedAt) })}
            </span>
          ) : (
            <span className="muted">{t('tpl.usingDefault')}</span>
          )}
          {hasCustomDocx && draft.document.useCustomDocx && (
            <span className="tpl-word-badge">{t('tpl.wordActiveBadge', { name: draft.document.customDocxName })}</span>
          )}
        </div>
        {dirty && <span className="tpl-dirty-pill">{t('tpl.unsavedChanges')}</span>}
      </div>

      {confirmReset && (
        <div className="tpl-confirm-bar" role="alert">
          <div>
            <strong>{t('tpl.resetConfirmTitle')}</strong>
            <p className="muted">{t('tpl.resetConfirmDesc')}</p>
          </div>
          <div className="tpl-confirm-actions">
            <StableButton type="button" className="btn outline" disabled={busy} onClick={() => setConfirmReset(false)}>{t('tpl.cancel')}</StableButton>
            <StableButton type="button" className="btn primary" disabled={busy} onClick={handleReset}>
              {busy ? t('tpl.resetting') : t('tpl.confirmReset')}
            </StableButton>
          </div>
        </div>
      )}

      {error && <div className="form-error" role="alert">{error}</div>}

      <div className="tpl-tabs" role="tablist" aria-label={t('tpl.tabsLabel')}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tpl-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`tpl-panel-${item.id}`}
            className={`tpl-tab${tab === item.id ? ' on' : ''}`}
            onClick={() => setTab(item.id)}
          >
            <Icon name={item.icon} size={16} />
            <span>{t(item.labelKey)}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="settings-card"><p className="muted" role="status">{t('tpl.loading')}</p></div>
      ) : (
        <>
          {tab === 'header' && (
            <div id="tpl-panel-header" role="tabpanel" aria-labelledby="tpl-tab-header" className="tpl-panel">
              <section className="settings-card">
                <h3>{t('tpl.letterheadTitle')}</h3>
                <p className="muted">{t('tpl.letterheadDesc')}</p>
                <div className="tpl-grid">
                  <Field label={t('tpl.institutionName')} full>
                    <input value={draft.header.institutionName} maxLength={180} required disabled={busy} onChange={(e) => patchSection('header', 'institutionName', e.target.value)} />
                  </Field>
                  <Field label={t('tpl.formerName')}>
                    <input value={draft.header.institutionFormerName} maxLength={180} placeholder={t('tpl.leaveBlankOmit')} disabled={busy} onChange={(e) => patchSection('header', 'institutionFormerName', e.target.value)} />
                  </Field>
                  <Field label={t('tpl.institutionAddress')}>
                    <input value={draft.header.institutionAddress} maxLength={240} placeholder={t('tpl.leaveBlankOmit')} disabled={busy} onChange={(e) => patchSection('header', 'institutionAddress', e.target.value)} />
                  </Field>
                  <Field label={t('tpl.collegeName')}>
                    <input value={draft.header.collegeName} maxLength={200} required disabled={busy} onChange={(e) => patchSection('header', 'collegeName', e.target.value)} />
                  </Field>
                  <Field label={t('tpl.schoolYearPrefix')}>
                    <input value={draft.header.schoolYearPrefix} maxLength={60} required disabled={busy} onChange={(e) => patchSection('header', 'schoolYearPrefix', e.target.value)} />
                  </Field>
                </div>
              </section>

              <section className="settings-card">
                <h3>{t('tpl.logosTitle')}</h3>
                <p className="muted">{t('tpl.logosDesc')}</p>
                <div className="tpl-logo-grid">
                  {[
                    { side: 'left', titleKey: 'tpl.leftLogoTitle', showTitleKey: 'tpl.showLeftLogo', showKey: 'showLeftLogo', versionKey: 'leftLogoVersion', ref: leftFileRef },
                    { side: 'right', titleKey: 'tpl.rightLogoTitle', showTitleKey: 'tpl.showRightLogo', showKey: 'showRightLogo', versionKey: 'rightLogoVersion', ref: rightFileRef },
                  ].map((item) => {
                    const isCustom = Boolean(draft.header[item.versionKey]);
                    const isBusySide = logoBusy[item.side] || busy;
                    const logoTitle = t(item.titleKey);
                    return (
                      <div key={item.side} className="tpl-logo-card">
                        <div className="tpl-logo-head">
                          <strong>{logoTitle}</strong>
                          <span className="muted">{isCustom ? t('tpl.customLogo') : t('tpl.defaultLogo')}</span>
                        </div>
                        <div className={`tpl-logo-box${draft.header[item.showKey] ? '' : ' is-hidden'}`}>
                          {draft.header[item.showKey] ? (
                            <img src={templateLogoSrc(draft, item.side)} alt={logoTitle} />
                          ) : (
                            <span className="muted">{t('tpl.hiddenInHeader')}</span>
                          )}
                        </div>
                        <Toggle
                          disabled={isBusySide}
                          on={draft.header[item.showKey]}
                          set={(val) => patchSection('header', item.showKey, val)}
                          title={t(item.showTitleKey)}
                          text={t('tpl.includeLogoText')}
                        />
                        <input ref={item.ref} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => handleLogoUpload(item.side, e)} />
                        <div className="tpl-logo-actions">
                          <StableButton type="button" className="btn outline" disabled={isBusySide} onClick={() => item.ref.current?.click()}>
                            <Icon name="uploadSimple" size={15} />
                            <span>{logoBusy[item.side] ? t('tpl.uploading') : t('tpl.uploadLogo')}</span>
                          </StableButton>
                          {isCustom && (
                            <StableButton type="button" className="btn outline" disabled={isBusySide} onClick={() => handleLogoRemove(item.side)}>
                              {t('tpl.revertDefault')}
                            </StableButton>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="settings-card">
                <h3>{t('tpl.styleTitle')}</h3>
                <p className="muted">{t('tpl.styleDesc')}</p>
                <div className="tpl-grid">
                  <Field label={t('tpl.borderStyle')}>
                    <Select value={draft.style.borderStyle} disabled={busy} onChange={(e) => patchSection('style', 'borderStyle', e.target.value)}>
                      <option value="single">{t('tpl.borderSingle')}</option>
                      <option value="double">{t('tpl.borderDouble')}</option>
                      <option value="dashed">{t('tpl.borderDashed')}</option>
                      <option value="none">{t('tpl.borderNone')}</option>
                    </Select>
                  </Field>
                  <Field label={t('tpl.borderWidth')}>
                    <Select value={String(draft.style.borderWidth)} disabled={busy || draft.style.borderStyle === 'none'} onChange={(e) => patchSection('style', 'borderWidth', Number(e.target.value))}>
                      <option value="0">{t('tpl.width0')}</option>
                      <option value="1">{t('tpl.width1')}</option>
                      <option value="2">{t('tpl.width2')}</option>
                      <option value="3">{t('tpl.width3')}</option>
                    </Select>
                  </Field>
                  <Field label={t('tpl.borderColor')}>
                    <div className="tpl-color-input">
                      <input type="color" value={draft.style.borderColor} disabled={busy} onChange={(e) => patchSection('style', 'borderColor', e.target.value.toUpperCase())} />
                      <input value={draft.style.borderColor} maxLength={7} disabled={busy} onChange={(e) => patchSection('style', 'borderColor', e.target.value)} />
                    </div>
                  </Field>
                  <Field label={t('tpl.stripColor')}>
                    <div className="tpl-color-input">
                      <input type="color" value={draft.style.stripColor} disabled={busy} onChange={(e) => patchSection('style', 'stripColor', e.target.value.toUpperCase())} />
                      <input value={draft.style.stripColor} maxLength={7} disabled={busy} onChange={(e) => patchSection('style', 'stripColor', e.target.value)} />
                    </div>
                  </Field>
                  <Field label={t('tpl.headerFill')}>
                    <div className="tpl-color-input">
                      <input
                        type="color"
                        value={draft.style.headerFill || '#FFFFFF'}
                        disabled={busy}
                        onChange={(e) => patchSection('style', 'headerFill', e.target.value.toUpperCase())}
                      />
                      <input
                        value={draft.style.headerFill}
                        maxLength={7}
                        placeholder={t('tpl.whiteTransparent')}
                        disabled={busy}
                        onChange={(e) => patchSection('style', 'headerFill', e.target.value)}
                      />
                      {draft.style.headerFill && (
                        <button type="button" className="btn outline tpl-clear-btn" disabled={busy} onClick={() => patchSection('style', 'headerFill', '')}>{t('tpl.white')}</button>
                      )}
                    </div>
                  </Field>
                  <Field label={t('tpl.bodyFont')}>
                    <Select value={draft.style.bodyFont} disabled={busy} onChange={(e) => patchSection('style', 'bodyFont', e.target.value)}>
                      <option value="Arial">{t('tpl.fontArial')}</option>
                      <option value="Calibri">{t('tpl.fontCalibri')}</option>
                      <option value="Times New Roman">{t('tpl.fontTimes')}</option>
                      <option value="Georgia">{t('tpl.fontGeorgia')}</option>
                    </Select>
                  </Field>
                </div>
              </section>

              <section className="settings-card">
                <h3>{t('tpl.docControlTitle')}</h3>
                <p className="muted">{t('tpl.docControlDesc')}</p>
                <div className="tpl-grid">
                  <Field label={t('tpl.formCodeLabel')}>
                    <input value={draft.document.formCode} maxLength={80} placeholder={t('tpl.formCodePlaceholder')} disabled={busy} onChange={(e) => patchSection('document', 'formCode', e.target.value)} />
                  </Field>
                  <Field label={t('tpl.orientationLabel')}>
                    <Select value={draft.document.orientation} disabled={busy} onChange={(e) => patchSection('document', 'orientation', e.target.value)}>
                      <option value="landscape">{t('tpl.landscape')}</option>
                      <option value="portrait">{t('tpl.portrait')}</option>
                    </Select>
                  </Field>
                </div>
                <Toggle
                  disabled={busy}
                  on={draft.document.showFormCodeInPreview}
                  set={(val) => patchSection('document', 'showFormCodeInPreview', val)}
                  title={t('tpl.showFormCodeTitle')}
                  text={t('tpl.showFormCodeText')}
                />
              </section>
            </div>
          )}

          {tab === 'sections' && (
            <div id="tpl-panel-sections" role="tabpanel" aria-labelledby="tpl-tab-sections" className="tpl-panel">
              <section className="settings-card">
                <h3>{t('tpl.planColsTitle', { count: draft.planLayout.length })}</h3>
                <p className="muted">
                  {t('tpl.planColsDesc')}
                </p>

                <div className="tpl-col-list">
                  <div className="tpl-col-head">
                    <span>{t('tpl.colOrder')}</span>
                    <span>{t('tpl.colHeading')}</span>
                    <span>{t('tpl.colWidth')}</span>
                    <span>{t('tpl.colPlaceholder')}</span>
                    <span>{t('tpl.colStatusActions')}</span>
                  </div>
                  {draft.planLayout.map((col, idx) => {
                    const isRequired = col.key === 'schedule' || col.key === 'ilo';
                    const tagName = `{${col.key === 'schedule' ? 'week' : col.key === 'ilo' ? 'ilos' : col.key}}`;
                    return (
                      <div key={col.key} className={`tpl-col-row${col.visible ? '' : ' is-hidden'}`}>
                        <div className="tpl-mod-btns">
                          <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.moveEarlierTitle')} aria-label={t('tpl.moveEarlierAria', { label: col.label })} disabled={busy || idx === 0} onClick={() => movePlanCol(idx, -1)}>↑</button>
                          <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.moveLaterTitle')} aria-label={t('tpl.moveLaterAria', { label: col.label })} disabled={busy || idx === draft.planLayout.length - 1} onClick={() => movePlanCol(idx, 1)}>↓</button>
                        </div>
                        <div className="tpl-col-label-wrap">
                          <input
                            aria-label={t('tpl.colHeadingAria', { index: idx + 1 })}
                            value={col.label}
                            maxLength={100}
                            disabled={busy}
                            onChange={(e) => updatePlanCol(idx, { label: e.target.value })}
                          />
                          <small className="muted mono">{t('tpl.wordTag', { tag: tagName })}</small>
                        </div>
                        <input
                          type="number"
                          aria-label={t('tpl.colWidthAria', { index: idx + 1 })}
                          min={5}
                          max={60}
                          value={col.width}
                          disabled={busy}
                          onChange={(e) => updatePlanCol(idx, { width: Math.max(5, Math.min(60, Number(e.target.value) || 12)) })}
                        />
                        <input
                          aria-label={t('tpl.colPlaceholderAria', { index: idx + 1 })}
                          value={col.placeholder || ''}
                          maxLength={100}
                          placeholder={t('tpl.builderHintPlaceholder')}
                          disabled={busy || isRequired}
                          onChange={(e) => updatePlanCol(idx, { placeholder: e.target.value })}
                        />
                        <div className="tpl-col-actions">
                          {isRequired ? (
                            <span className="tpl-pill-core">{t('tpl.core')}</span>
                          ) : (
                            <label className="tpl-check-inline">
                              <input
                                type="checkbox"
                                checked={col.visible}
                                disabled={busy}
                                onChange={(e) => updatePlanCol(idx, { visible: e.target.checked })}
                              />
                              <span>{t('tpl.visible')}</span>
                            </label>
                          )}
                          {!col.builtin && (
                            <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.deleteCustomColTitle')} aria-label={t('tpl.deleteCustomColAria', { label: col.label })} disabled={busy} onClick={() => removePlanCol(idx)}>
                              <Icon name="trash" size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="tpl-col-add">
                  <input
                    value={newColLabel}
                    maxLength={100}
                    placeholder={t('tpl.newColTitlePlaceholder')}
                    disabled={busy || draft.planLayout.length >= 12}
                    onChange={(e) => setNewColLabel(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPlanCol(); } }}
                  />
                  <input
                    value={newColPlaceholder}
                    maxLength={100}
                    placeholder={t('tpl.newColHintPlaceholder')}
                    disabled={busy || draft.planLayout.length >= 12}
                    onChange={(e) => setNewColPlaceholder(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPlanCol(); } }}
                  />
                  <StableButton type="button" className="btn outline" disabled={busy || !newColLabel.trim() || draft.planLayout.length >= 12} onClick={addPlanCol}>
                    {t('tpl.addColumn')}
                  </StableButton>
                </div>
              </section>

              <section className="settings-card">
                <h3>{t('tpl.romanHeadingsTitle')}</h3>
                <p className="muted">{t('tpl.romanHeadingsDesc')}</p>
                <div className="tpl-grid">
                  {SECTION_FIELDS.map(([key, label]) => (
                    <Field key={key} label={label}>
                      <input value={draft.sections[key]} maxLength={100} required disabled={busy} onChange={(e) => patchSection('sections', key, e.target.value)} />
                    </Field>
                  ))}
                </div>
              </section>

              <section className="settings-card">
                <h3>{t('tpl.outcomesTitle')}</h3>
                <p className="muted">{t('tpl.outcomesDesc')}</p>
                <div className="tpl-grid">
                  {OUTCOMES_FIELDS.map(([key, label]) => (
                    <Field key={key} label={label}>
                      <input value={draft.outcomesTable[key]} maxLength={100} required disabled={busy} onChange={(e) => patchSection('outcomesTable', key, e.target.value)} />
                    </Field>
                  ))}
                </div>
              </section>

              <section className="settings-card">
                <h3>{t('tpl.refsGradingTitle')}</h3>
                <p className="muted">{t('tpl.refsGradingDesc')}</p>
                <div className="tpl-grid">
                  {REF_GROUP_FIELDS.map(([key, label]) => (
                    <Field key={key} label={t('tpl.refGroupLabel', { label })}>
                      <input value={draft.refGroups[key]} maxLength={80} required disabled={busy} onChange={(e) => patchSection('refGroups', key, e.target.value)} />
                    </Field>
                  ))}
                  <Field label={t('tpl.termGradeLabel')}>
                    <input value={draft.grading.termGradeLabel} maxLength={80} required disabled={busy} onChange={(e) => patchSection('grading', 'termGradeLabel', e.target.value)} />
                  </Field>
                  <Field label={t('tpl.finalRatingLabel')}>
                    <input value={draft.grading.finalRatingLabel} maxLength={80} required disabled={busy} onChange={(e) => patchSection('grading', 'finalRatingLabel', e.target.value)} />
                  </Field>
                </div>
              </section>
            </div>
          )}

          {tab === 'signoff' && (
            <div id="tpl-panel-signoff" role="tabpanel" aria-labelledby="tpl-tab-signoff" className="tpl-panel">
              <section className="settings-card">
                <div className="tpl-section-head-row">
                  <div>
                    <h3>{t('tpl.signoffTitle', { count: (draft.signoff.columns || []).length })}</h3>
                    <p className="muted">{t('tpl.signoffDesc')}</p>
                  </div>
                  <StableButton
                    type="button"
                    className="btn outline"
                    disabled={busy || (draft.signoff.columns || []).length >= 4}
                    onClick={addSignoffColumn}
                  >
                    {t('tpl.addColumn')}
                  </StableButton>
                </div>

                <div className="tpl-grid" style={{ marginBottom: 14 }}>
                  <div style={{ alignSelf: 'end' }}>
                    <Toggle
                      disabled={busy}
                      on={draft.signoff.showHeaderStrip}
                      set={(val) => patchSection('signoff', 'showHeaderStrip', val)}
                      title={t('tpl.showHeaderStripTitle')}
                      text={t('tpl.showHeaderStripText')}
                    />
                  </div>
                  <Field label={t('tpl.dateSeparatorLabel')}>
                    <input
                      value={draft.signoff.dateSeparator}
                      maxLength={20}
                      disabled={busy}
                      placeholder=" - "
                      onChange={(e) => patchSection('signoff', 'dateSeparator', e.target.value)}
                    />
                    <div className="tpl-chip-row">
                      {DATE_SEP_PRESETS.map(([sep, desc]) => (
                        <button
                          key={sep}
                          type="button"
                          className={`tpl-chip${draft.signoff.dateSeparator === sep ? ' on' : ''}`}
                          disabled={busy}
                          onClick={() => patchSection('signoff', 'dateSeparator', sep)}
                        >
                          {desc}
                        </button>
                      ))}
                    </div>
                  </Field>
                </div>

                <div className="tpl-sign-cols">
                  {(draft.signoff.columns || []).map((col, cIdx) => (
                    <div key={col.id} className="tpl-sign-col-card">
                      <div className="tpl-sign-col-bar">
                        <strong>{t('tpl.columnNumber', { index: cIdx + 1 })}</strong>
                        <div className="tpl-mod-btns">
                          <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.moveColLeftTitle')} aria-label={t('tpl.moveColLeftAria', { index: cIdx + 1 })} disabled={busy || cIdx === 0} onClick={() => moveSignoffColumn(cIdx, -1)}>←</button>
                          <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.moveColRightTitle')} aria-label={t('tpl.moveColRightAria', { index: cIdx + 1 })} disabled={busy || cIdx === draft.signoff.columns.length - 1} onClick={() => moveSignoffColumn(cIdx, 1)}>→</button>
                          <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.removeColTitle')} aria-label={t('tpl.removeColAria', { index: cIdx + 1 })} disabled={busy || draft.signoff.columns.length <= 1} onClick={() => removeSignoffColumn(cIdx)}>
                            <Icon name="trash" size={14} />
                          </button>
                        </div>
                      </div>

                      <Field label={t('tpl.colHeadingOptional')}>
                        <input
                          value={col.heading}
                          maxLength={100}
                          placeholder={t('tpl.colHeadingExample')}
                          disabled={busy}
                          onChange={(e) => patchSignoffColumn(cIdx, { heading: e.target.value })}
                        />
                      </Field>

                      <div className="tpl-slot-list">
                        {(col.slots || []).map((slot, sIdx) => (
                          <div key={slot.id} className="tpl-slot-card">
                            <div className="tpl-slot-top">
                              <span className="muted">{t('tpl.signatoryNumber', { index: sIdx + 1 })}</span>
                              <div className="tpl-mod-btns">
                                <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.moveUp')} disabled={busy || sIdx === 0} onClick={() => moveSignoffSlot(cIdx, sIdx, -1)}>↑</button>
                                <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.moveDown')} disabled={busy || sIdx === col.slots.length - 1} onClick={() => moveSignoffSlot(cIdx, sIdx, 1)}>↓</button>
                                <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.removeSignatory')} disabled={busy} onClick={() => removeSignoffSlot(cIdx, sIdx)}>
                                  <Icon name="trash" size={13} />
                                </button>
                              </div>
                            </div>

                            <Field label={t('tpl.linkedRole')}>
                              <Select
                                value={slot.role}
                                disabled={busy}
                                onChange={(e) => patchSignoffSlot(cIdx, sIdx, { role: e.target.value })}
                              >
                                {SIGNOFF_ROLE_OPTIONS.map(([val, text]) => (
                                  <option key={val} value={val}>{text}</option>
                                ))}
                              </Select>
                            </Field>

                            <Field label={t('tpl.printedTitle')}>
                              <input
                                value={slot.title}
                                maxLength={120}
                                required
                                disabled={busy}
                                onChange={(e) => patchSignoffSlot(cIdx, sIdx, { title: e.target.value })}
                              />
                            </Field>

                            <Field label={t('tpl.subHeadingOptional')}>
                              <input
                                value={slot.subHeading || ''}
                                maxLength={100}
                                placeholder={t('tpl.subHeadingExample')}
                                disabled={busy}
                                onChange={(e) => patchSignoffSlot(cIdx, sIdx, { subHeading: e.target.value })}
                              />
                            </Field>

                            {slot.role === 'custom' && (
                              <Field label={t('tpl.defaultNameOptional')}>
                                <input
                                  value={slot.defaultName || ''}
                                  maxLength={120}
                                  placeholder={t('tpl.defaultNamePlaceholder')}
                                  disabled={busy}
                                  onChange={(e) => patchSignoffSlot(cIdx, sIdx, { defaultName: e.target.value })}
                                />
                              </Field>
                            )}

                            {draft.signoff.columns.length > 1 && (
                              <Field label={t('tpl.moveToColumn')}>
                                <Select
                                  value={String(cIdx)}
                                  disabled={busy}
                                  onChange={(e) => transferSignoffSlot(cIdx, sIdx, Number(e.target.value))}
                                >
                                  {draft.signoff.columns.map((targetCol, tIdx) => (
                                    <option key={targetCol.id} value={String(tIdx)}>
                                      {targetCol.heading
                                        ? t('tpl.columnOptionHeading', { index: tIdx + 1, heading: targetCol.heading })
                                        : t('tpl.columnOption', { index: tIdx + 1 })}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                            )}
                          </div>
                        ))}
                      </div>

                      <StableButton
                        type="button"
                        className="btn outline"
                        disabled={busy || (col.slots || []).length >= 6}
                        onClick={() => addSignoffSlot(cIdx)}
                      >
                        {t('tpl.addSignatory')}
                      </StableButton>
                    </div>
                  ))}
                </div>
              </section>

              <section className="settings-card">
                <h3>{t('tpl.revisionTitle')}</h3>
                <p className="muted">{t('tpl.revisionDesc')}</p>
                <Toggle
                  disabled={busy}
                  on={draft.revision.showBox}
                  set={(val) => patchSection('revision', 'showBox', val)}
                  title={t('tpl.showRevisionTitle')}
                  text={t('tpl.showRevisionText')}
                />
                {draft.revision.showBox && (
                  <>
                    <div className="tpl-grid" style={{ marginTop: 14 }}>
                      <Field label={t('tpl.revisionDateLabel')}>
                        <input value={draft.revision.revisionDateLabel} maxLength={80} required disabled={busy} onChange={(e) => patchSection('revision', 'revisionDateLabel', e.target.value)} />
                      </Field>
                      <Field label={t('tpl.modificationsLabel')}>
                        <input value={draft.revision.modificationsLabel} maxLength={80} required disabled={busy} onChange={(e) => patchSection('revision', 'modificationsLabel', e.target.value)} />
                      </Field>
                      <Field label={t('tpl.commentsLabel')} full>
                        <input value={draft.revision.commentsLabel} maxLength={80} placeholder={t('tpl.commentsPlaceholder')} disabled={busy} onChange={(e) => patchSection('revision', 'commentsLabel', e.target.value)} />
                      </Field>
                    </div>

                    <h4 className="tpl-subhead">{t('tpl.modChecklistTitle', { count: draft.revision.modifications.length })}</h4>
                    <div className="tpl-mod-list">
                      {draft.revision.modifications.map((item, idx) => (
                        <div key={idx} className="tpl-mod-row">
                          <span className="tpl-mod-idx">{idx + 1}.</span>
                          <input aria-label={t('tpl.modItemAria', { index: idx + 1 })} value={item} maxLength={100} disabled={busy} onChange={(e) => updateModification(idx, e.target.value)} />
                          <div className="tpl-mod-btns">
                            <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.moveUp')} aria-label={t('tpl.moveItemUpAria', { index: idx + 1 })} disabled={busy || idx === 0} onClick={() => moveModification(idx, -1)}>↑</button>
                            <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.moveDown')} aria-label={t('tpl.moveItemDownAria', { index: idx + 1 })} disabled={busy || idx === draft.revision.modifications.length - 1} onClick={() => moveModification(idx, 1)}>↓</button>
                            <button type="button" className="btn outline tpl-icon-btn" title={t('tpl.removeItemTitle')} aria-label={t('tpl.removeItemAria', { index: idx + 1 })} disabled={busy || draft.revision.modifications.length <= 1} onClick={() => removeModification(idx)}>
                              <Icon name="trash" size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="tpl-mod-add">
                      <input
                        value={newMod}
                        maxLength={100}
                        placeholder={t('tpl.newModPlaceholder')}
                        disabled={busy || draft.revision.modifications.length >= 20}
                        onChange={(e) => setNewMod(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addModification(); } }}
                      />
                      <StableButton type="button" className="btn outline" disabled={busy || !newMod.trim() || draft.revision.modifications.length >= 20} onClick={addModification}>
                        {t('tpl.addOption')}
                      </StableButton>
                    </div>
                  </>
                )}
              </section>
            </div>
          )}

          {tab === 'word' && (
            <div id="tpl-panel-word" role="tabpanel" aria-labelledby="tpl-tab-word" className="tpl-panel">
              <section className="settings-card">
                <h3>{t('tpl.wordTitle')}</h3>
                <p className="muted">
                  {t('tpl.wordDesc')}
                </p>

                <div className="tpl-word-steps">
                  <div className="tpl-word-step">
                    <strong>{t('tpl.wordStep1Title')}</strong>
                    <p className="muted">{t('tpl.wordStep1Desc')}</p>
                    <StableButton type="button" className="btn outline" disabled={wordUploadBusy} onClick={handleDownloadStarterWord}>
                      <Icon name="downloadSimple" size={16} />
                      <span>{t('tpl.downloadStarter')}</span>
                    </StableButton>
                  </div>

                  <div className="tpl-word-step">
                    <strong>{t('tpl.wordStep2Title')}</strong>
                    <p className="muted">{t('tpl.wordStep2Desc')}</p>
                    <input ref={wordFileRef} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={handleUploadWordTemplate} />
                    <StableButton type="button" className="btn primary" disabled={wordUploadBusy} onClick={() => wordFileRef.current?.click()}>
                      <Icon name="uploadSimple" size={16} />
                      <span>{wordUploadBusy ? t('tpl.processing') : (hasCustomDocx ? t('tpl.replaceDocx') : t('tpl.uploadDocx'))}</span>
                    </StableButton>
                  </div>
                </div>

                <div className={`tpl-word-active-box${hasCustomDocx ? '' : ' is-empty'}`}>
                  <div className="tpl-word-active-head">
                    <div>
                      <strong>
                        {hasCustomDocx
                          ? t('tpl.uploadedWordTemplate', { name: draft.document.customDocxName })
                          : t('tpl.noCustomWordYet')}
                      </strong>
                      <p className="muted">
                        {hasCustomDocx
                          ? (draft.document.useCustomDocx
                            ? t('tpl.wordActiveDesc')
                            : t('tpl.wordPausedDesc'))
                          : t('tpl.wordBuiltInDesc')}
                      </p>
                    </div>
                    {hasCustomDocx && (
                      <div className="tpl-logo-actions">
                        <StableButton type="button" className="btn outline" disabled={docxBusy} onClick={() => handleDownloadSample({ forceBuiltIn: false })}>
                          <Icon name="downloadSimple" size={15} />
                          <span>{t('tpl.testMergedExport')}</span>
                        </StableButton>
                        <StableButton type="button" className="btn outline" disabled={wordUploadBusy} onClick={handleDownloadCurrentWord}>
                          {t('tpl.downloadUploaded')}
                        </StableButton>
                        <StableButton type="button" className="btn outline" disabled={wordUploadBusy} onClick={handleRemoveWordTemplate}>
                          <Icon name="trash" size={15} />
                          <span>{t('tpl.remove')}</span>
                        </StableButton>
                      </div>
                    )}
                  </div>

                  <Toggle
                    disabled={busy || !hasCustomDocx}
                    on={hasCustomDocx && draft.document.useCustomDocx}
                    set={(val) => patchSection('document', 'useCustomDocx', val)}
                    title={t('tpl.useCustomWordTitle')}
                    text={hasCustomDocx
                      ? t('tpl.useCustomWordTextOn')
                      : t('tpl.useCustomWordTextOff')}
                  />

                  {hasCustomDocx && detectedTags && (
                    <div className="tpl-detected-tags">
                      <strong>{t('tpl.detectedLabels', { count: detectedTags.length })}</strong>
                      {hasPlanLoop === false && (
                        <p className="muted">{t('tpl.noPlanLoopTip')}</p>
                      )}
                      <div className="tpl-tag-chips">
                        {detectedTags.map((tag) => <code key={tag}>{`{${tag}}`}</code>)}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section className="settings-card">
                <details className="tpl-word-details">
                  <summary>
                    <strong>{t('tpl.advancedLabelsTitle')}</strong>
                    <span className="muted">{t('tpl.advancedLabelsSubtitle')}</span>
                  </summary>
                  <p className="muted" style={{ marginTop: 12 }}>
                    {t('tpl.advancedLabelsDesc')}
                  </p>

                  <h4 className="tpl-subhead">{t('tpl.repeatingRowHeading')}</h4>
                  <div className="tpl-tag-grid">
                    {[
                      ['{#plan}{week}', 'Start of repeating row + week label'],
                      ['{ilos}', 'Intended Learning Outcomes with CLO tags'],
                      ['{contents}', 'Course contents'],
                      ['{activities}', 'Suggested learning activities'],
                      ['{tasks}', 'Suggested assessment tasks'],
                      ['{values}{/plan}', 'Core values + end of repeating row'],
                      ...customColumns.map((c) => [`{${c.key}}`, t('tpl.customColTagDesc', { label: c.label })]),
                    ].map(([tag, desc]) => (
                      <button key={tag} type="button" className="tpl-tag-ref" onClick={() => copyTag(tag)}>
                        <code>{tag}</code>
                        <span>{desc}</span>
                      </button>
                    ))}
                  </div>

                  <h4 className="tpl-subhead">{t('tpl.docSignatoryHeading')}</h4>
                  <div className="tpl-tag-grid">
                    {WORD_SCALAR_DOCS.map(([tag, desc]) => (
                      <button key={tag} type="button" className="tpl-tag-ref" onClick={() => copyTag(tag)}>
                        <code>{tag}</code>
                        <span>{desc}</span>
                      </button>
                    ))}
                  </div>
                </details>
              </section>
            </div>
          )}

          {tab === 'preview' && (
            <div id="tpl-panel-preview" role="tabpanel" aria-labelledby="tpl-tab-preview" className="tpl-panel">
              <section className="settings-card tpl-preview-card">
                <div className="tpl-preview-bar">
                  <div>
                    <h3>{t('tpl.previewTitle')}</h3>
                    <p className="muted">
                      {dirty
                        ? t('tpl.previewDirtyDesc')
                        : t('tpl.previewCleanDesc')}
                    </p>
                  </div>
                  <StableButton type="button" className="btn outline" disabled={docxBusy} onClick={() => handleDownloadSample()}>
                    <Icon name="downloadSimple" size={16} />
                    <span>{docxBusy ? t('tpl.generating') : t('tpl.downloadSampleDocx')}</span>
                  </StableButton>
                </div>
                <div className="tpl-preview-frame svm-paper">
                  <FormPaper
                    d={sampleSyllabus}
                    model={defaultModel}
                    preparedBy={SAMPLE_FACULTY}
                    signoffs={SAMPLE_SIGNOFFS}
                    template={draft}
                  />
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
