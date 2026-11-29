const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseZip,
  buildZip,
  coalesceParagraphTags,
  inspectDocxTemplate,
  renderDocxTemplate,
  buildStarterDocx,
} = require('./docxTemplateEngine');

test('coalesceParagraphTags reassembles placeholders split across multiple Word XML runs', () => {
  const splitXml = '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>{</w:t></w:r><w:proofErr w:type="spellStart"/><w:r><w:t>course</w:t></w:r><w:r><w:t>_code}</w:t></w:r></w:p>';
  const coalesced = coalesceParagraphTags(splitXml);
  assert.ok(coalesced.includes('{course_code}'), 'rebuilt complete placeholder inside first run');
  assert.ok(coalesced.includes('<w:b/>'), 'preserved original run formatting');
});

test('buildStarterDocx -> inspectDocxTemplate -> renderDocxTemplate round-trip preserves structure and fills custom columns', () => {
  const customTemplate = {
    planLayout: [
      { key: 'schedule', label: 'WEEK', width: 10, visible: true, builtin: true },
      { key: 'ilo', label: 'OUTCOMES', width: 22, visible: true, builtin: true },
      { key: 'contents', label: 'TOPICS', width: 16, visible: true, builtin: true },
      { key: 'activities', label: 'ACTIVITIES', width: 16, visible: true, builtin: true },
      { key: 'tasks', label: 'ASSESSMENT', width: 16, visible: true, builtin: true },
      { key: 'values', label: 'VALUES', width: 10, visible: true, builtin: true },
      { key: 'custom_delivery', label: 'DELIVERY MODE', width: 10, visible: true, builtin: false },
    ],
    signoff: {
      dateSeparator: '/Date: ',
      columns: [
        { id: 'c1', heading: 'Prepared by:', slots: [{ id: 's1', role: 'faculty', title: 'Faculty', subHeading: '' }] },
        { id: 'c2', heading: 'Reviewed by:', slots: [{ id: 's2', role: 'dean', title: 'Dean', subHeading: '' }] },
        { id: 'c3', heading: 'Certified by:', slots: [{ id: 's3', role: 'lic_director', title: 'LIC Director', subHeading: '' }] },
        { id: 'c4', heading: 'Approved by:', slots: [{ id: 's4', role: 'vpaa', title: 'VPAA', subHeading: '' }] },
      ],
    },
    document: { formCode: 'LCUP-FO-2027-01', orientation: 'landscape' },
  };

  const starter = buildStarterDocx(customTemplate);
  const inspected = inspectDocxTemplate(starter);
  assert.equal(inspected.ok, true);
  assert.equal(inspected.hasPlanLoop, true);
  assert.ok(inspected.detectedTags.includes('course_code'));
  assert.ok(inspected.detectedTags.includes('custom_delivery'));
  assert.ok(inspected.detectedTags.includes('sign_vpaa_name'));

  const merged = renderDocxTemplate(
    starter,
    {
      meta: { code: 'IT 305', title: 'Web Systems & <Tech>', lecture: '2', lab: '1', prereq: 'IT 204', academicYear: '2026–2027' },
      description: [{ id: 'd1', t: 'Line 1\nLine 2' }],
      clos: [{ id: 'c1', level: 'Enabling', title: 'Web', statement: 'Build apps.', egas: [1], pos: [2] }],
      plan: [
        {
          id: 'p1', week: '1-2', kind: 'lesson',
          ilos: [{ id: 'i1', text: 'Explain HTTP.', tags: ['clo:c1'] }],
          contents: '**HTTP**\n- Requests',
          activities: '- Lab',
          tasks: '- Quiz',
          values: 'Integrity',
          custom: { custom_delivery: 'Face-to-Face Lab' },
        },
        {
          id: 'p2', week: '3', kind: 'lesson',
          ilos: [{ id: 'i2', text: 'Build REST API.', tags: ['clo:c1'] }],
          contents: 'REST',
          activities: '- Coding',
          tasks: '- Project',
          values: 'Excellence',
          custom: { custom_delivery: 'Hybrid Online' },
        },
      ],
      reqs: [{ id: 'r1', t: 'Capstone Website' }],
      grading: { rows: [{ id: 'g1', label: 'Class Standing', pct: 60 }, { id: 'g2', label: 'Exam', pct: 40 }] },
    },
    {
      faculty: 'ALESSANDRO SOLIS',
      signoffs: {
        submitted: { at: '2026-08-10T00:00:00Z' },
        stages: {
          dean: { cleared: true, by: 'DR. EDNA DAYAO', at: '2026-08-12T00:00:00Z' },
          lic_director: { cleared: true, by: 'DR. MARIA HAZ', at: '2026-08-14T00:00:00Z' },
        },
        approved: { by: 'DR. JAYMARK SANTOS', at: '2026-08-15T00:00:00Z' },
      },
    },
    customTemplate,
  );

  const entries = parseZip(merged);
  const docXml = entries.find((e) => e.name === 'word/document.xml').data.toString('utf8');
  assert.ok(docXml.includes('IT 305'));
  assert.ok(docXml.includes('Web Systems &amp; &lt;Tech&gt;'), 'XML entities escaped');
  assert.ok(docXml.includes('Line 1</w:t><w:br/><w:t xml:space="preserve">Line 2'), 'newlines become Word breaks');
  assert.ok(docXml.includes('Week 1-2') && docXml.includes('Week 3'), 'repeating plan rows cloned');
  assert.ok(docXml.includes('Face-to-Face Lab') && docXml.includes('Hybrid Online'), 'custom Learning Plan column merged');
  assert.ok(docXml.includes('DR. EDNA DAYAO') && docXml.includes('DR. JAYMARK SANTOS'), 'signatories populated');
  assert.ok(docXml.includes('LCUP-FO-2027-01'));
  assert.ok(!docXml.includes('{#plan}') && !docXml.includes('{/plan}'), 'loop markers stripped');
});

test('inspectDocxTemplate rejects non-docx files and unsafe archive paths', () => {
  assert.equal(inspectDocxTemplate(Buffer.from('not a zip')).ok, false);
  const noDocXml = buildZip([{ name: 'hello.txt', data: Buffer.from('hi') }]);
  assert.equal(inspectDocxTemplate(noDocXml).ok, false);
  const badPath = buildZip([{ name: '../evil.xml', data: Buffer.from('<a/>') }]);
  assert.equal(inspectDocxTemplate(badPath).ok, false);
});
