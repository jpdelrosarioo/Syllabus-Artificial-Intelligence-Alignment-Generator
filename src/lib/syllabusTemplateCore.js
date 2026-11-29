// Pure, framework-free LCUP syllabus template defaults & normalizer.
// Safe to import in Node tests, DOCX export, and React components.
import { COLLEGE_NAME, FORM_CODE, INSTITUTION_ADDRESS, INSTITUTION_FORMER_NAME, INSTITUTION_NAME } from './schoolYear.js';
import { GROUPS, MODIFICATIONS, PLAN_HEADINGS, REFS_TITLE } from './syllabusModel.js';

export const BUILTIN_PLAN_KEYS = Object.freeze(['schedule', 'ilo', 'contents', 'activities', 'tasks', 'values']);
const REQUIRED_PLAN_KEYS = new Set(['schedule', 'ilo']);
const VALID_SIGNOFF_ROLES = new Set(['faculty', 'dean', 'asst_vpaa', 'lic_director', 'vpaa', 'custom']);
const VALID_BORDER_STYLES = new Set(['single', 'double', 'dashed', 'none']);
const VALID_BODY_FONTS = new Set(['Arial', 'Calibri', 'Times New Roman', 'Georgia']);
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export const DEFAULT_PLAN_LAYOUT = Object.freeze([
  Object.freeze({ key: 'schedule', label: 'SCHEDULE', width: 12, visible: true, builtin: true, placeholder: 'Week' }),
  Object.freeze({ key: 'ilo', label: PLAN_HEADINGS.ilo.toUpperCase(), width: 22, visible: true, builtin: true, placeholder: 'Start with a verb' }),
  Object.freeze({ key: 'contents', label: PLAN_HEADINGS.contents.toUpperCase(), width: 15, visible: true, builtin: true, placeholder: 'Topics covered' }),
  Object.freeze({ key: 'activities', label: PLAN_HEADINGS.activities.toUpperCase(), width: 18, visible: true, builtin: true, placeholder: '- One per line' }),
  Object.freeze({ key: 'tasks', label: PLAN_HEADINGS.tasks.toUpperCase(), width: 17, visible: true, builtin: true, placeholder: '- One per line' }),
  Object.freeze({ key: 'values', label: PLAN_HEADINGS.values.toUpperCase(), width: 16, visible: true, builtin: true, placeholder: '**Core value**' }),
]);

export const DEFAULT_SIGNOFF_COLUMNS = Object.freeze([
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

export const DEFAULT_SYLLABUS_TEMPLATE = Object.freeze({
  header: Object.freeze({
    institutionName: INSTITUTION_NAME,
    institutionFormerName: INSTITUTION_FORMER_NAME,
    institutionAddress: INSTITUTION_ADDRESS,
    collegeName: COLLEGE_NAME,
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
    refs: REFS_TITLE,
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
    ilo: PLAN_HEADINGS.ilo.toUpperCase(),
    contents: PLAN_HEADINGS.contents.toUpperCase(),
    activities: PLAN_HEADINGS.activities.toUpperCase(),
    tasks: PLAN_HEADINGS.tasks.toUpperCase(),
    values: PLAN_HEADINGS.values.toUpperCase(),
  }),
  planLayout: DEFAULT_PLAN_LAYOUT,
  refGroups: Object.freeze(Object.fromEntries(GROUPS)),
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
    modifications: Object.freeze([...MODIFICATIONS]),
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
    formCode: FORM_CODE,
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

export function visiblePlanColumns(tpl) {
  const layout = (tpl && Array.isArray(tpl.planLayout) && tpl.planLayout.length)
    ? tpl.planLayout
    : DEFAULT_PLAN_LAYOUT;
  const visible = layout.filter((c) => c.visible !== false);
  return visible.length ? visible : DEFAULT_PLAN_LAYOUT;
}

export function proportionalWidths(columns, total) {
  const weights = columns.map((c) => Math.max(5, Number(c.width) || 14));
  const sum = weights.reduce((a, b) => a + b, 0) || 100;
  const out = weights.map((w) => Math.round((w / sum) * total));
  const diff = total - out.reduce((a, b) => a + b, 0);
  if (out.length) out[out.length - 1] += diff;
  return out;
}

export function normalizeSyllabusTemplate(raw) {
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
  for (const key of Object.keys(base.sections)) base.sections[key] = cleanStr(sec[key], base.sections[key], 100);

  const ot = isObj(raw.outcomesTable) ? raw.outcomesTable : {};
  for (const key of Object.keys(base.outcomesTable)) base.outcomesTable[key] = cleanStr(ot[key], base.outcomesTable[key], 100);

  const pc = isObj(raw.planColumns) ? raw.planColumns : {};
  for (const key of Object.keys(base.planColumns)) base.planColumns[key] = cleanStr(pc[key], base.planColumns[key], 100);
  base.planLayout = normalizePlanLayout(raw.planLayout, base.planColumns);
  for (const col of base.planLayout) {
    if (col.builtin && Object.hasOwn(base.planColumns, col.key)) base.planColumns[col.key] = col.label;
  }

  const rg = isObj(raw.refGroups) ? raw.refGroups : {};
  for (const key of Object.keys(base.refGroups)) base.refGroups[key] = cleanStr(rg[key], base.refGroups[key], 80);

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
    ? rv.modifications.filter((x) => typeof x === 'string').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 20).map((x) => x.slice(0, 100))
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
