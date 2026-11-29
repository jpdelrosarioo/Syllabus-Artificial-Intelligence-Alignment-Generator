import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DEFAULT_SYLLABUS_TEMPLATE, normalizeSyllabusTemplate } from './syllabusTemplateCore.js';

const shared = createRequire(import.meta.url)('../../shared/syllabusTemplate.cjs');

test('client syllabusTemplateCore and server shared/syllabusTemplate.cjs have identical defaults', () => {
  assert.deepStrictEqual(DEFAULT_SYLLABUS_TEMPLATE, shared.DEFAULT_SYLLABUS_TEMPLATE);
});

test('normalizeSyllabusTemplate returns defaults on null/invalid input and preserves valid overrides', () => {
  assert.deepStrictEqual(normalizeSyllabusTemplate(null), DEFAULT_SYLLABUS_TEMPLATE);
  const custom = normalizeSyllabusTemplate({
    header: {
      institutionName: '  LCUP  Main  Campus ',
      institutionFormerName: '',
      institutionAddress: '',
      collegeName: 'College of Computing',
      schoolYearPrefix: 'ACADEMIC YEAR',
      showLeftLogo: false,
      showRightLogo: true,
    },
    sections: { code: 'SUBJECT CODE', refs: 'REFERENCES' },
    planColumns: { schedule: 'WEEK', values: 'VALUES' },
    refGroups: { books: 'Textbooks', online: 'Web Resources' },
    grading: { termGradeLabel: 'Period Grade', finalRatingLabel: 'Course Rating' },
    signoff: { showHeaderStrip: false, certifiedByLabel: '', vpaaTitle: 'VP for Academic Affairs' },
    revision: { showBox: false, commentsLabel: 'Remarks:', modifications: ['Outcomes', 'References'] },
    document: { formCode: 'LCUP-NEW-01', showFormCodeInPreview: true, orientation: 'portrait' },
  });
  assert.equal(custom.header.institutionName, 'LCUP Main Campus');
  assert.equal(custom.header.institutionFormerName, '');
  assert.equal(custom.header.institutionAddress, '');
  assert.equal(custom.header.collegeName, 'College of Computing');
  assert.equal(custom.header.showLeftLogo, false);
  assert.equal(custom.sections.code, 'SUBJECT CODE');
  assert.equal(custom.sections.title, DEFAULT_SYLLABUS_TEMPLATE.sections.title);
  assert.equal(custom.planColumns.schedule, 'WEEK');
  assert.equal(custom.refGroups.books, 'Textbooks');
  assert.equal(custom.grading.termGradeLabel, 'Period Grade');
  assert.equal(custom.signoff.showHeaderStrip, false);
  assert.equal(custom.signoff.certifiedByLabel, '');
  assert.equal(custom.revision.showBox, false);
  assert.equal(custom.revision.commentsLabel, 'Remarks:');
  assert.deepStrictEqual(custom.revision.modifications, ['Outcomes', 'References']);
  assert.equal(custom.document.formCode, 'LCUP-NEW-01');
  assert.equal(custom.document.showFormCodeInPreview, true);
  assert.equal(custom.document.orientation, 'portrait');
});

test('validateSyllabusTemplate accepts valid payloads and rejects invalid fields', () => {
  const existing = shared.normalizeSyllabusTemplate({
    header: { leftLogoVersion: 'v123', rightLogoVersion: 'v456' },
  });

  const valid = shared.validateSyllabusTemplate({
    header: {
      ...DEFAULT_SYLLABUS_TEMPLATE.header,
      collegeName: 'College of Engineering and IT',
      leftLogoVersion: 'spoofed-by-client',
      rightLogoVersion: 'spoofed-by-client',
    },
    document: { ...DEFAULT_SYLLABUS_TEMPLATE.document, orientation: 'portrait' },
  }, existing);
  assert.equal(valid.ok, true);
  assert.equal(valid.value.header.collegeName, 'College of Engineering and IT');
  // Logo versions are server-owned and must not be overwritten by PUT payloads.
  assert.equal(valid.value.header.leftLogoVersion, 'v123');
  assert.equal(valid.value.header.rightLogoVersion, 'v456');
  assert.equal(valid.value.document.orientation, 'portrait');

  const emptyReq = shared.validateSyllabusTemplate({
    header: { ...DEFAULT_SYLLABUS_TEMPLATE.header, institutionName: '   ' },
  });
  assert.equal(emptyReq.ok, false);
  assert.match(emptyReq.error, /institutionName/i);

  const badOrientation = shared.validateSyllabusTemplate({
    document: { ...DEFAULT_SYLLABUS_TEMPLATE.document, orientation: 'diagonal' },
  });
  assert.equal(badOrientation.ok, false);
  assert.match(badOrientation.error, /orientation/i);

  const emptyMods = shared.validateSyllabusTemplate({
    revision: { ...DEFAULT_SYLLABUS_TEMPLATE.revision, modifications: [] },
  });
  assert.equal(emptyMods.ok, false);
  assert.match(emptyMods.error, /modification/i);

  const tooLong = shared.validateSyllabusTemplate({
    sections: { ...DEFAULT_SYLLABUS_TEMPLATE.sections, code: 'X'.repeat(120) },
  });
  assert.equal(tooLong.ok, false);
});

test('supports custom Learning Plan columns, restructured sign-off columns, border styles, and server-owned DOCX metadata', () => {
  const existing = shared.normalizeSyllabusTemplate({
    document: { customDocxVersion: 'doc99', customDocxName: 'LCUP-2027.docx', useCustomDocx: true },
  });

  const res = shared.validateSyllabusTemplate({
    planLayout: [
      { key: 'schedule', label: 'WEEK', width: 10, visible: true },
      { key: 'ilo', label: 'OUTCOMES', width: 20, visible: true },
      { key: 'contents', label: 'TOPICS', width: 16, visible: true },
      { key: 'activities', label: 'ACTIVITIES', width: 16, visible: true },
      { key: 'tasks', label: 'TASKS', width: 16, visible: true },
      { key: 'values', label: 'VALUES', width: 10, visible: false },
      { key: 'custom_delivery', label: 'DELIVERY MODE', width: 12, visible: true, placeholder: 'F2F / Online' },
    ],
    signoff: {
      showHeaderStrip: true,
      dateSeparator: '/Date: ',
      columns: [
        { id: 'c1', heading: 'Prepared by:', slots: [{ id: 's1', role: 'faculty', title: 'Faculty', subHeading: '' }] },
        { id: 'c2', heading: 'Endorsed by:', slots: [{ id: 's2', role: 'custom', title: 'Program Chair', subHeading: '', defaultName: 'Engr. Chair' }] },
        { id: 'c3', heading: 'Reviewed by:', slots: [{ id: 's3', role: 'dean', title: 'Dean', subHeading: '' }, { id: 's4', role: 'lic_director', title: 'LIC Director', subHeading: 'References:' }] },
        { id: 'c4', heading: 'Approved by:', slots: [{ id: 's5', role: 'vpaa', title: 'VPAA', subHeading: '' }] },
      ],
    },
    style: { borderColor: '#0B2D8F', borderWidth: 2, borderStyle: 'double', headerFill: '#EEF3FA', stripColor: '#CFE2F3', bodyFont: 'Calibri' },
    document: { formCode: 'LCUP-2027', orientation: 'landscape', useCustomDocx: false, customDocxVersion: 'spoofed', customDocxName: 'evil.docx' },
  }, existing);

  assert.equal(res.ok, true);
  assert.equal(res.value.planLayout.length, 7);
  assert.equal(res.value.planLayout[6].key, 'custom_delivery');
  assert.equal(res.value.planLayout[5].visible, false);
  assert.equal(res.value.signoff.columns.length, 4);
  assert.equal(res.value.signoff.dateSeparator, '/Date: ');
  assert.equal(res.value.style.borderStyle, 'double');
  assert.equal(res.value.style.bodyFont, 'Calibri');
  assert.equal(res.value.document.useCustomDocx, false);
  assert.equal(res.value.document.customDocxVersion, 'doc99', 'server-owned docx version preserved');
  assert.equal(res.value.document.customDocxName, 'LCUP-2027.docx', 'server-owned docx name preserved');

  // Validation rejects invalid style or >4 sign-off columns
  assert.equal(shared.validateSyllabusTemplate({ style: { borderColor: 'not-hex' } }).ok, false);
  assert.equal(shared.validateSyllabusTemplate({ style: { borderWidth: 9 } }).ok, false);
  assert.equal(shared.validateSyllabusTemplate({ signoff: { columns: [1, 2, 3, 4, 5].map((n) => ({ id: `c${n}`, heading: '', slots: [] })) } }).ok, false);
});
