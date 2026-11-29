'use strict';

// Single source of truth for the editable LCUP syllabus template schema, defaults,
// normalization, and validation. Shared by server routes/storage and client views/DOCX export.
const BUILTIN_PLAN_KEYS = Object.freeze(['schedule', 'ilo', 'contents', 'activities', 'tasks', 'values']);
const REQUIRED_PLAN_KEYS = new Set(['schedule', 'ilo']);
const VALID_SIGNOFF_ROLES = new Set(['faculty', 'dean', 'asst_vpaa', 'lic_director', 'vpaa', 'custom']);
const VALID_BORDER_STYLES = new Set(['single', 'double', 'dashed', 'none']);
const VALID_BODY_FONTS = new Set(['Arial', 'Calibri', 'Times New Roman', 'Georgia']);
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

const DEFAULT_PLAN_LAYOUT = Object.freeze([
  Object.freeze({ key: 'schedule', label: 'SCHEDULE', width: 12, visible: true, builtin: true, placeholder: 'Week' }),
  Object.freeze({ key: 'ilo', label: 'INTENDED LEARNING OUTCOMES', width: 22, visible: true, builtin: true, placeholder: 'Start with a verb' }),
  Object.freeze({ key: 'contents', label: 'COURSE CONTENTS', width: 15, visible: true, builtin: true, placeholder: 'Topics covered' }),
  Object.freeze({ key: 'activities', label: 'SUGGESTED LEARNING ACTIVITIES', width: 18, visible: true, builtin: true, placeholder: '- One per line' }),
  Object.freeze({ key: 'tasks', label: 'SUGGESTED ASSESSMENT TASKS', width: 17, visible: true, builtin: true, placeholder: '- One per line' }),
  Object.freeze({ key: 'values', label: 'EXPECTED VALUE/S TO BE INTEGRATED', width: 16, visible: true, builtin: true, placeholder: '**Core value**' }),
]);

const DEFAULT_SIGNOFF_COLUMNS = Object.freeze([
  Object.freeze({
    id: 'col_prepared',
    heading: 'Prepared by:',
    slots: Object.freeze([
      Object.freeze({ id: 'slot_faculty', role: 'faculty', title: 'Faculty', subHeading: '', defaultName: '' }),
    ]),
  }),
  Object.freeze({
    id: 'col_reviewed',
    heading: 'Checked and Reviewed by:',
    slots: Object.freeze([
      Object.freeze({ id: 'slot_dean', role: 'dean', title: 'Dean', subHeading: '', defaultName: '' }),
      Object.freeze({ id: 'slot_asst_vpaa', role: 'asst_vpaa', title: 'Asst. Vice President for Academic Affairs', subHeading: '', defaultName: '' }),
      Object.freeze({ id: 'slot_lic_director', role: 'lic_director', title: 'LIC Director', subHeading: 'References Certified by:', defaultName: '' }),
    ]),
  }),
  Object.freeze({
    id: 'col_approved',
    heading: 'Approved by:',
    slots: Object.freeze([
      Object.freeze({ id: 'slot_vpaa', role: 'vpaa', title: 'Vice President for Academic Affairs', subHeading: '', defaultName: '' }),
    ]),
  }),
]);

const DEFAULT_SYLLABUS_TEMPLATE = Object.freeze({
  header: Object.freeze({
    institutionName: 'La Consolacion University Philippines',
    institutionFormerName: '(formerly University of Regina Carmeli)',
    institutionAddress: 'Catmon, City of Malolos',
    collegeName: 'College of Information Technology and Engineering',
    schoolYearPrefix: 'SCHOOL YEAR',
    showLeftLogo: true,
    showRightLogo: true,
    leftLogoVersion: '',
    rightLogoVersion: '',
  }),
  sections: Object.freeze({
    code: 'COURSE CODE',
    title: 'COURSE TITLE',
    description: 'COURSE DESCRIPTION',
    prereq: 'PRE-REQUISITE',
    credits: 'CREDIT UNITS',
    clos: 'COURSE LEARNING OUTCOMES',
    plan: 'LEARNING PLAN',
    reqs: 'COURSE REQUIREMENTS',
    refs: 'SUGGESTED REFERENCES',
    grading: 'GRADING SYSTEM',
  }),
  outcomesTable: Object.freeze({
    vision: 'Vision',
    mission: 'Mission',
    egas: 'EXPECTED GRADUATE ATTRIBUTES',
    pos: 'PROGRAM OUTCOMES',
    clos: 'COURSE LEARNING OUTCOMES',
  }),
  planColumns: Object.freeze({
    schedule: 'SCHEDULE',
    ilo: 'INTENDED LEARNING OUTCOMES',
    contents: 'COURSE CONTENTS',
    activities: 'SUGGESTED LEARNING ACTIVITIES',
    tasks: 'SUGGESTED ASSESSMENT TASKS',
    values: 'EXPECTED VALUE/S TO BE INTEGRATED',
  }),
  planLayout: DEFAULT_PLAN_LAYOUT,
  refGroups: Object.freeze({
    books: 'Books',
    program: 'Internet Programming',
    online: 'Internet References',
    electronics: 'Electronics',
  }),
  grading: Object.freeze({
    termGradeLabel: 'Term Grade',
    finalRatingLabel: 'Final Rating',
  }),
  signoff: Object.freeze({
    showHeaderStrip: true,
    dateSeparator: ' - ',
    preparedByLabel: 'Prepared by:',
    reviewedByLabel: 'Checked and Reviewed by:',
    certifiedByLabel: 'References Certified by:',
    approvedByLabel: 'Approved by:',
    facultyTitle: 'Faculty',
    deanTitle: 'Dean',
    asstVpaaTitle: 'Asst. Vice President for Academic Affairs',
    licDirectorTitle: 'LIC Director',
    vpaaTitle: 'Vice President for Academic Affairs',
    columns: DEFAULT_SIGNOFF_COLUMNS,
  }),
  revision: Object.freeze({
    showBox: true,
    revisionDateLabel: 'Revision Date:',
    modificationsLabel: 'Modifications:',
    commentsLabel: '',
    modifications: Object.freeze([
      'Learning Outcomes',
      'Course Contents',
      'Suggested Learning Activities',
      'Suggested Assessment',
      'Expected Values to be Integrated',
      'Course Requirements',
      'References',
      'Grading System',
    ]),
  }),
  style: Object.freeze({
    borderColor: '#222222',
    borderWidth: 1,
    borderStyle: 'single',
    headerFill: '',
    stripColor: '#DBE5F1',
    bodyFont: 'Arial',
  }),
  document: Object.freeze({
    formCode: 'PRE-VPAA-FO-001(011)',
    showFormCodeInPreview: false,
    orientation: 'landscape',
    useCustomDocx: false,
    customDocxVersion: '',
    customDocxName: '',
  }),
});

const cloneDefaults = () => JSON.parse(JSON.stringify(DEFAULT_SYLLABUS_TEMPLATE));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const cleanStr = (v, fallback, max = 160, { allowEmpty = false } = {}) => {
  if (typeof v !== 'string') return fallback;
  const trimmed = v.replace(/\s+/g, ' ').trim();
  if (!trimmed && !allowEmpty) return fallback;
  return trimmed.slice(0, max);
};
const cleanHex = (v, fallback, { allowEmpty = false } = {}) => {
  if (typeof v !== 'string') return fallback;
  const s = v.trim();
  if (!s) return allowEmpty ? '' : fallback;
  const normalized = s.startsWith('#') ? s : '#' + s;
  return HEX_COLOR_RE.test(normalized) ? normalized.toUpperCase() : fallback;
};

function sanitizeColumnKey(rawKey, fallbackIdx) {
  const s = String(rawKey || '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (BUILTIN_PLAN_KEYS.includes(s)) return s;
  const body = s.startsWith('custom_') ? s.slice(7) : s;
  return ('custom_' + (body || String(fallbackIdx))).slice(0, 40);
}

function normalizePlanLayout(rawLayout, planColumns) {
  const defaultMap = Object.fromEntries(DEFAULT_PLAN_LAYOUT.map((c) => [c.key, c]));
  if (!Array.isArray(rawLayout) || !rawLayout.length) {
    return DEFAULT_PLAN_LAYOUT.map((c) => ({
      ...c,
      label: planColumns[c.key] || c.label,
    }));
  }
  const seen = new Set();
  const out = [];
  rawLayout.slice(0, 12).forEach((item, idx) => {
    if (!isObj(item)) return;
    const key = sanitizeColumnKey(item.key, idx + 1);
    if (seen.has(key)) return;
    seen.add(key);
    const builtin = BUILTIN_PLAN_KEYS.includes(key);
    const def = defaultMap[key] || { label: 'CUSTOM COLUMN', width: 14, visible: true, placeholder: 'Enter details' };
    const widthNum = Number(item.width);
    const width = Number.isFinite(widthNum) ? Math.max(5, Math.min(60, Math.round(widthNum))) : def.width;
    out.push({
      key,
      label: cleanStr(item.label, def.label, 100),
      width,
      visible: REQUIRED_PLAN_KEYS.has(key) ? true : (typeof item.visible === 'boolean' ? item.visible : true),
      builtin,
      placeholder: cleanStr(item.placeholder, def.placeholder || '', 100, { allowEmpty: true }),
    });
  });
  // Ensure every built-in key is present (hidden if omitted from a custom order, except required schedule/ilo).
  for (const def of DEFAULT_PLAN_LAYOUT) {
    if (!seen.has(def.key)) {
      out.push({
        ...def,
        label: planColumns[def.key] || def.label,
        visible: REQUIRED_PLAN_KEYS.has(def.key),
      });
    }
  }
  return out;
}

function normalizeSignoffColumns(rawCols, flatSignoff) {
  if (!Array.isArray(rawCols) || !rawCols.length) {
    return [
      {
        id: 'col_prepared',
        heading: flatSignoff.preparedByLabel,
        slots: [
          { id: 'slot_faculty', role: 'faculty', title: flatSignoff.facultyTitle, subHeading: '', defaultName: '' },
        ],
      },
      {
        id: 'col_reviewed',
        heading: flatSignoff.reviewedByLabel,
        slots: [
          { id: 'slot_dean', role: 'dean', title: flatSignoff.deanTitle, subHeading: '', defaultName: '' },
          { id: 'slot_asst_vpaa', role: 'asst_vpaa', title: flatSignoff.asstVpaaTitle, subHeading: '', defaultName: '' },
          { id: 'slot_lic_director', role: 'lic_director', title: flatSignoff.licDirectorTitle, subHeading: flatSignoff.certifiedByLabel, defaultName: '' },
        ],
      },
      {
        id: 'col_approved',
        heading: flatSignoff.approvedByLabel,
        slots: [
          { id: 'slot_vpaa', role: 'vpaa', title: flatSignoff.vpaaTitle, subHeading: '', defaultName: '' },
        ],
      },
    ];
  }
  const cols = [];
  rawCols.slice(0, 4).forEach((col, cIdx) => {
    if (!isObj(col)) return;
    const colId = typeof col.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(col.id) ? col.id : `col_${cIdx + 1}`;
    const heading = cleanStr(col.heading, '', 100, { allowEmpty: true });
    const rawSlots = Array.isArray(col.slots) ? col.slots : [];
    const slots = [];
    rawSlots.slice(0, 6).forEach((slot, sIdx) => {
      if (!isObj(slot)) return;
      const role = VALID_SIGNOFF_ROLES.has(slot.role) ? slot.role : 'custom';
      const slotId = typeof slot.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(slot.id) ? slot.id : `slot_${cIdx + 1}_${sIdx + 1}`;
      const defaultTitle = {
        faculty: flatSignoff.facultyTitle,
        dean: flatSignoff.deanTitle,
        asst_vpaa: flatSignoff.asstVpaaTitle,
        lic_director: flatSignoff.licDirectorTitle,
        vpaa: flatSignoff.vpaaTitle,
        custom: 'Signatory',
      }[role];
      slots.push({
        id: slotId,
        role,
        title: cleanStr(slot.title, defaultTitle, 120),
        subHeading: cleanStr(slot.subHeading, '', 100, { allowEmpty: true }),
        defaultName: cleanStr(slot.defaultName, '', 120, { allowEmpty: true }),
      });
    });
    cols.push({ id: colId, heading, slots });
  });
  return cols.length ? cols : normalizeSignoffColumns(null, flatSignoff);
}

function normalizeSyllabusTemplate(raw) {
  const base = cloneDefaults();
  if (!isObj(raw)) return base;

  const h = isObj(raw.header) ? raw.header : {};
  base.header = {
    institutionName: cleanStr(h.institutionName, base.header.institutionName, 180),
    institutionFormerName: cleanStr(h.institutionFormerName, base.header.institutionFormerName, 180, { allowEmpty: true }),
    institutionAddress: cleanStr(h.institutionAddress, base.header.institutionAddress, 240, { allowEmpty: true }),
    collegeName: cleanStr(h.collegeName, base.header.collegeName, 200),
    schoolYearPrefix: cleanStr(h.schoolYearPrefix, base.header.schoolYearPrefix, 60),
    showLeftLogo: typeof h.showLeftLogo === 'boolean' ? h.showLeftLogo : base.header.showLeftLogo,
    showRightLogo: typeof h.showRightLogo === 'boolean' ? h.showRightLogo : base.header.showRightLogo,
    leftLogoVersion: typeof h.leftLogoVersion === 'string' && /^[A-Za-z0-9_-]{0,40}$/.test(h.leftLogoVersion) ? h.leftLogoVersion : '',
    rightLogoVersion: typeof h.rightLogoVersion === 'string' && /^[A-Za-z0-9_-]{0,40}$/.test(h.rightLogoVersion) ? h.rightLogoVersion : '',
  };

  const sec = isObj(raw.sections) ? raw.sections : {};
  for (const key of Object.keys(base.sections)) {
    base.sections[key] = cleanStr(sec[key], base.sections[key], 100);
  }

  const ot = isObj(raw.outcomesTable) ? raw.outcomesTable : {};
  for (const key of Object.keys(base.outcomesTable)) {
    base.outcomesTable[key] = cleanStr(ot[key], base.outcomesTable[key], 100);
  }

  const pc = isObj(raw.planColumns) ? raw.planColumns : {};
  for (const key of Object.keys(base.planColumns)) {
    base.planColumns[key] = cleanStr(pc[key], base.planColumns[key], 100);
  }
  base.planLayout = normalizePlanLayout(raw.planLayout, base.planColumns);
  // Keep legacy planColumns synced with builtin labels in planLayout.
  for (const col of base.planLayout) {
    if (col.builtin && Object.hasOwn(base.planColumns, col.key)) {
      base.planColumns[col.key] = col.label;
    }
  }

  const rg = isObj(raw.refGroups) ? raw.refGroups : {};
  for (const key of Object.keys(base.refGroups)) {
    base.refGroups[key] = cleanStr(rg[key], base.refGroups[key], 80);
  }

  const gr = isObj(raw.grading) ? raw.grading : {};
  base.grading = {
    termGradeLabel: cleanStr(gr.termGradeLabel, base.grading.termGradeLabel, 80),
    finalRatingLabel: cleanStr(gr.finalRatingLabel, base.grading.finalRatingLabel, 80),
  };

  const sg = isObj(raw.signoff) ? raw.signoff : {};
  const flatSignoff = {
    showHeaderStrip: typeof sg.showHeaderStrip === 'boolean' ? sg.showHeaderStrip : base.signoff.showHeaderStrip,
    dateSeparator: typeof sg.dateSeparator === 'string' && sg.dateSeparator.length <= 20 ? sg.dateSeparator : base.signoff.dateSeparator,
    preparedByLabel: cleanStr(sg.preparedByLabel, base.signoff.preparedByLabel, 100),
    reviewedByLabel: cleanStr(sg.reviewedByLabel, base.signoff.reviewedByLabel, 100),
    certifiedByLabel: cleanStr(sg.certifiedByLabel, base.signoff.certifiedByLabel, 100, { allowEmpty: true }),
    approvedByLabel: cleanStr(sg.approvedByLabel, base.signoff.approvedByLabel, 100),
    facultyTitle: cleanStr(sg.facultyTitle, base.signoff.facultyTitle, 120),
    deanTitle: cleanStr(sg.deanTitle, base.signoff.deanTitle, 120),
    asstVpaaTitle: cleanStr(sg.asstVpaaTitle, base.signoff.asstVpaaTitle, 120),
    licDirectorTitle: cleanStr(sg.licDirectorTitle, base.signoff.licDirectorTitle, 120),
    vpaaTitle: cleanStr(sg.vpaaTitle, base.signoff.vpaaTitle, 120),
  };
  const columns = normalizeSignoffColumns(sg.columns, flatSignoff);
  // Sync flat titles from columns when columns was explicitly supplied.
  if (Array.isArray(sg.columns) && sg.columns.length) {
    for (const col of columns) {
      for (const slot of col.slots) {
        if (slot.role === 'faculty') flatSignoff.facultyTitle = slot.title;
        if (slot.role === 'dean') flatSignoff.deanTitle = slot.title;
        if (slot.role === 'asst_vpaa') flatSignoff.asstVpaaTitle = slot.title;
        if (slot.role === 'lic_director') {
          flatSignoff.licDirectorTitle = slot.title;
          flatSignoff.certifiedByLabel = slot.subHeading;
        }
        if (slot.role === 'vpaa') flatSignoff.vpaaTitle = slot.title;
      }
    }
    if (columns[0] && columns[0].heading) flatSignoff.preparedByLabel = columns[0].heading;
    if (columns[1] && columns[1].heading) flatSignoff.reviewedByLabel = columns[1].heading;
    if (columns[2] && columns[2].heading) flatSignoff.approvedByLabel = columns[2].heading;
  }
  base.signoff = { ...flatSignoff, columns };

  const rv = isObj(raw.revision) ? raw.revision : {};
  const rawMods = Array.isArray(rv.modifications)
    ? rv.modifications
        .filter((x) => typeof x === 'string')
        .map((x) => x.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .slice(0, 20)
        .map((x) => x.slice(0, 100))
    : null;
  base.revision = {
    showBox: typeof rv.showBox === 'boolean' ? rv.showBox : base.revision.showBox,
    revisionDateLabel: cleanStr(rv.revisionDateLabel, base.revision.revisionDateLabel, 80),
    modificationsLabel: cleanStr(rv.modificationsLabel, base.revision.modificationsLabel, 80),
    commentsLabel: cleanStr(rv.commentsLabel, base.revision.commentsLabel, 80, { allowEmpty: true }),
    modifications: rawMods && rawMods.length ? rawMods : base.revision.modifications,
  };

  const st = isObj(raw.style) ? raw.style : {};
  const bw = Number(st.borderWidth);
  base.style = {
    borderColor: cleanHex(st.borderColor, base.style.borderColor),
    borderWidth: Number.isInteger(bw) && bw >= 0 && bw <= 3 ? bw : base.style.borderWidth,
    borderStyle: VALID_BORDER_STYLES.has(st.borderStyle) ? st.borderStyle : base.style.borderStyle,
    headerFill: cleanHex(st.headerFill, base.style.headerFill, { allowEmpty: true }),
    stripColor: cleanHex(st.stripColor, base.style.stripColor),
    bodyFont: VALID_BODY_FONTS.has(st.bodyFont) ? st.bodyFont : base.style.bodyFont,
  };

  const doc = isObj(raw.document) ? raw.document : {};
  base.document = {
    formCode: cleanStr(doc.formCode, base.document.formCode, 80, { allowEmpty: true }),
    showFormCodeInPreview: typeof doc.showFormCodeInPreview === 'boolean' ? doc.showFormCodeInPreview : base.document.showFormCodeInPreview,
    orientation: doc.orientation === 'portrait' ? 'portrait' : 'landscape',
    useCustomDocx: typeof doc.useCustomDocx === 'boolean' ? doc.useCustomDocx : base.document.useCustomDocx,
    customDocxVersion: typeof doc.customDocxVersion === 'string' && /^[A-Za-z0-9_-]{0,40}$/.test(doc.customDocxVersion) ? doc.customDocxVersion : '',
    customDocxName: cleanStr(doc.customDocxName, '', 140, { allowEmpty: true }),
  };

  if (typeof raw.updatedAt === 'string' && raw.updatedAt) base.updatedAt = raw.updatedAt;
  if (typeof raw.updatedBy === 'string' && raw.updatedBy) base.updatedBy = raw.updatedBy.slice(0, 160);
  return base;
}

// Strict validator for PUT /api/settings/template.
// Logo versions and customDocx metadata are server-owned and preserved from `existing`.
function validateSyllabusTemplate(body, existing = DEFAULT_SYLLABUS_TEMPLATE) {
  if (!isObj(body)) return { ok: false, error: 'Template payload must be a JSON object.' };
  const allowedTop = new Set([
    'header', 'sections', 'outcomesTable', 'planColumns', 'planLayout',
    'refGroups', 'grading', 'signoff', 'revision', 'style', 'document',
    'updatedAt', 'updatedBy',
  ]);
  for (const key of Object.keys(body)) {
    if (!allowedTop.has(key)) return { ok: false, error: `Unknown template section: ${key}` };
  }

  const checkStr = (obj, key, max, { allowEmpty = false } = {}) => {
    if (!Object.hasOwn(obj, key)) return null;
    if (typeof obj[key] !== 'string') return `${key} must be text.`;
    const trimmed = obj[key].replace(/\s+/g, ' ').trim();
    if (!allowEmpty && !trimmed) return `${key} cannot be empty.`;
    if (trimmed.length > max) return `${key} must be at most ${max} characters.`;
    return null;
  };

  if (body.header !== undefined) {
    if (!isObj(body.header)) return { ok: false, error: 'header must be an object.' };
    for (const [k, max, allowEmpty] of [
      ['institutionName', 180, false],
      ['institutionFormerName', 180, true],
      ['institutionAddress', 240, true],
      ['collegeName', 200, false],
      ['schoolYearPrefix', 60, false],
    ]) {
      const err = checkStr(body.header, k, max, { allowEmpty });
      if (err) return { ok: false, error: err };
    }
    for (const b of ['showLeftLogo', 'showRightLogo']) {
      if (Object.hasOwn(body.header, b) && typeof body.header[b] !== 'boolean') {
        return { ok: false, error: `${b} must be true or false.` };
      }
    }
  }

  for (const [groupName, max] of [['sections', 100], ['outcomesTable', 100], ['planColumns', 100], ['refGroups', 80]]) {
    if (body[groupName] !== undefined) {
      if (!isObj(body[groupName])) return { ok: false, error: `${groupName} must be an object.` };
      const allowedKeys = Object.keys(DEFAULT_SYLLABUS_TEMPLATE[groupName]);
      for (const k of Object.keys(body[groupName])) {
        if (!allowedKeys.includes(k)) return { ok: false, error: `Unknown ${groupName} field: ${k}` };
        const err = checkStr(body[groupName], k, max);
        if (err) return { ok: false, error: err };
      }
    }
  }

  if (body.planLayout !== undefined) {
    if (!Array.isArray(body.planLayout) || body.planLayout.length < 2 || body.planLayout.length > 12) {
      return { ok: false, error: 'planLayout must contain between 2 and 12 columns.' };
    }
    const keys = new Set();
    for (const col of body.planLayout) {
      if (!isObj(col)) return { ok: false, error: 'Each learning plan column must be an object.' };
      if (typeof col.key !== 'string' || !/^[a-z0-9_]{2,40}$/i.test(col.key)) {
        return { ok: false, error: 'Invalid learning plan column key.' };
      }
      const k = col.key.toLowerCase();
      if (keys.has(k)) return { ok: false, error: `Duplicate learning plan column key: ${k}` };
      keys.add(k);
      const err = checkStr(col, 'label', 100);
      if (err) return { ok: false, error: err };
      if (Object.hasOwn(col, 'width')) {
        const w = Number(col.width);
        if (!Number.isFinite(w) || w < 5 || w > 60) return { ok: false, error: 'Column width must be between 5% and 60%.' };
      }
      if (Object.hasOwn(col, 'visible') && typeof col.visible !== 'boolean') {
        return { ok: false, error: 'Column visible flag must be true or false.' };
      }
    }
  }

  if (body.grading !== undefined) {
    if (!isObj(body.grading)) return { ok: false, error: 'grading must be an object.' };
    for (const k of ['termGradeLabel', 'finalRatingLabel']) {
      const err = checkStr(body.grading, k, 80);
      if (err) return { ok: false, error: err };
    }
  }

  if (body.signoff !== undefined) {
    if (!isObj(body.signoff)) return { ok: false, error: 'signoff must be an object.' };
    if (Object.hasOwn(body.signoff, 'showHeaderStrip') && typeof body.signoff.showHeaderStrip !== 'boolean') {
      return { ok: false, error: 'showHeaderStrip must be true or false.' };
    }
    if (Object.hasOwn(body.signoff, 'dateSeparator') && (typeof body.signoff.dateSeparator !== 'string' || body.signoff.dateSeparator.length > 20)) {
      return { ok: false, error: 'dateSeparator must be text (up to 20 characters).' };
    }
    for (const [k, max, allowEmpty] of [
      ['preparedByLabel', 100, false],
      ['reviewedByLabel', 100, false],
      ['certifiedByLabel', 100, true],
      ['approvedByLabel', 100, false],
      ['facultyTitle', 120, false],
      ['deanTitle', 120, false],
      ['asstVpaaTitle', 120, false],
      ['licDirectorTitle', 120, false],
      ['vpaaTitle', 120, false],
    ]) {
      const err = checkStr(body.signoff, k, max, { allowEmpty });
      if (err) return { ok: false, error: err };
    }
    if (Object.hasOwn(body.signoff, 'columns')) {
      if (!Array.isArray(body.signoff.columns) || body.signoff.columns.length < 1 || body.signoff.columns.length > 4) {
        return { ok: false, error: 'Sign-off block must have between 1 and 4 columns.' };
      }
      for (const col of body.signoff.columns) {
        if (!isObj(col)) return { ok: false, error: 'Each sign-off column must be an object.' };
        const hErr = checkStr(col, 'heading', 100, { allowEmpty: true });
        if (hErr) return { ok: false, error: hErr };
        if (!Array.isArray(col.slots) || col.slots.length > 6) {
          return { ok: false, error: 'Each sign-off column can hold up to 6 signatories.' };
        }
        for (const slot of col.slots) {
          if (!isObj(slot) || !VALID_SIGNOFF_ROLES.has(slot.role)) {
            return { ok: false, error: 'Invalid sign-off signatory role.' };
          }
          const tErr = checkStr(slot, 'title', 120);
          if (tErr) return { ok: false, error: tErr };
          const shErr = checkStr(slot, 'subHeading', 100, { allowEmpty: true });
          if (shErr) return { ok: false, error: shErr };
          const dnErr = checkStr(slot, 'defaultName', 120, { allowEmpty: true });
          if (dnErr) return { ok: false, error: dnErr };
        }
      }
    }
  }

  if (body.revision !== undefined) {
    if (!isObj(body.revision)) return { ok: false, error: 'revision must be an object.' };
    if (Object.hasOwn(body.revision, 'showBox') && typeof body.revision.showBox !== 'boolean') {
      return { ok: false, error: 'showBox must be true or false.' };
    }
    for (const [k, max, allowEmpty] of [
      ['revisionDateLabel', 80, false],
      ['modificationsLabel', 80, false],
      ['commentsLabel', 80, true],
    ]) {
      const err = checkStr(body.revision, k, max, { allowEmpty });
      if (err) return { ok: false, error: err };
    }
    if (Object.hasOwn(body.revision, 'modifications')) {
      if (!Array.isArray(body.revision.modifications) || !body.revision.modifications.length || body.revision.modifications.length > 20) {
        return { ok: false, error: 'Modifications list must contain 1 to 20 items.' };
      }
      for (const item of body.revision.modifications) {
        if (typeof item !== 'string' || !item.trim() || item.trim().length > 100) {
          return { ok: false, error: 'Each modification item must be 1 to 100 characters.' };
        }
      }
    }
  }

  if (body.style !== undefined) {
    if (!isObj(body.style)) return { ok: false, error: 'style must be an object.' };
    if (Object.hasOwn(body.style, 'borderColor') && !HEX_COLOR_RE.test(String(body.style.borderColor || '').trim())) {
      return { ok: false, error: 'borderColor must be a 6-digit hex color (e.g. #222222).' };
    }
    if (Object.hasOwn(body.style, 'stripColor') && !HEX_COLOR_RE.test(String(body.style.stripColor || '').trim())) {
      return { ok: false, error: 'stripColor must be a 6-digit hex color (e.g. #DBE5F1).' };
    }
    if (Object.hasOwn(body.style, 'headerFill') && String(body.style.headerFill || '').trim() !== '' && !HEX_COLOR_RE.test(String(body.style.headerFill).trim())) {
      return { ok: false, error: 'headerFill must be blank or a 6-digit hex color.' };
    }
    if (Object.hasOwn(body.style, 'borderWidth')) {
      const bw = Number(body.style.borderWidth);
      if (!Number.isInteger(bw) || bw < 0 || bw > 3) return { ok: false, error: 'borderWidth must be 0, 1, 2, or 3.' };
    }
    if (Object.hasOwn(body.style, 'borderStyle') && !VALID_BORDER_STYLES.has(body.style.borderStyle)) {
      return { ok: false, error: 'borderStyle must be single, double, dashed, or none.' };
    }
    if (Object.hasOwn(body.style, 'bodyFont') && !VALID_BODY_FONTS.has(body.style.bodyFont)) {
      return { ok: false, error: 'bodyFont must be Arial, Calibri, Times New Roman, or Georgia.' };
    }
  }

  if (body.document !== undefined) {
    if (!isObj(body.document)) return { ok: false, error: 'document must be an object.' };
    const err = checkStr(body.document, 'formCode', 80, { allowEmpty: true });
    if (err) return { ok: false, error: err };
    if (Object.hasOwn(body.document, 'showFormCodeInPreview') && typeof body.document.showFormCodeInPreview !== 'boolean') {
      return { ok: false, error: 'showFormCodeInPreview must be true or false.' };
    }
    if (Object.hasOwn(body.document, 'useCustomDocx') && typeof body.document.useCustomDocx !== 'boolean') {
      return { ok: false, error: 'useCustomDocx must be true or false.' };
    }
    if (Object.hasOwn(body.document, 'orientation') && !['landscape', 'portrait'].includes(body.document.orientation)) {
      return { ok: false, error: 'orientation must be landscape or portrait.' };
    }
  }

  const prev = normalizeSyllabusTemplate(existing);
  const merged = normalizeSyllabusTemplate({
    header: { ...prev.header, ...(body.header || {}), leftLogoVersion: prev.header.leftLogoVersion, rightLogoVersion: prev.header.rightLogoVersion },
    sections: { ...prev.sections, ...(body.sections || {}) },
    outcomesTable: { ...prev.outcomesTable, ...(body.outcomesTable || {}) },
    planColumns: { ...prev.planColumns, ...(body.planColumns || {}) },
    planLayout: body.planLayout !== undefined ? body.planLayout : (body.planColumns !== undefined ? undefined : prev.planLayout),
    refGroups: { ...prev.refGroups, ...(body.refGroups || {}) },
    grading: { ...prev.grading, ...(body.grading || {}) },
    signoff: {
      ...prev.signoff,
      ...(body.signoff || {}),
      columns: body.signoff && Object.hasOwn(body.signoff, 'columns')
        ? body.signoff.columns
        : (body.signoff ? undefined : prev.signoff.columns),
    },
    revision: { ...prev.revision, ...(body.revision || {}) },
    style: { ...prev.style, ...(body.style || {}) },
    document: {
      ...prev.document,
      ...(body.document || {}),
      customDocxVersion: prev.document.customDocxVersion,
      customDocxName: prev.document.customDocxName,
    },
  });
  return { ok: true, value: merged };
}

module.exports = {
  BUILTIN_PLAN_KEYS,
  DEFAULT_PLAN_LAYOUT,
  DEFAULT_SIGNOFF_COLUMNS,
  DEFAULT_SYLLABUS_TEMPLATE,
  normalizeSyllabusTemplate,
  validateSyllabusTemplate,
};
