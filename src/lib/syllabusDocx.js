// Zero-dependency OpenXML (.docx) generator matching the official LCUP Undergraduate Syllabus
// template in Step 7 (src/views/builder2/FormPaper.jsx): landscape Letter, LCUP & Testmark logos,
// Roman-numeral sections I–X, Vision/Mission & EGA/PO/CLO tables, 6-column Learning Plan,
// Term/Final grading formulas, and 3-column Prepared/Reviewed/Approved sign-off block.
import { defaultModel, gradeSubItems, finalRatingFraction, formulaBody, printedRefGroups, tokenizeInlineMarkup } from './syllabusModel.js';
import { splitApa7Segments } from './apaFormat.js';
import { CURRENT_SCHOOL_YEAR } from './schoolYear.js';
import { phDate } from './phTime.js';
import { normalizeSyllabusTemplate, proportionalWidths, visiblePlanColumns } from './syllabusTemplateCore.js';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const encodeUtf8 = (str) => new TextEncoder().encode(String(str ?? ''));
const u16 = (v) => [v & 0xff, (v >>> 8) & 0xff];
const u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];

function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = encodeUtf8(entry.name);
    const data = entry.content instanceof Uint8Array ? entry.content : encodeUtf8(entry.content);
    const crc = crc32(data);
    const localHeader = new Uint8Array([
      0x50, 0x4b, 0x03, 0x04,
      ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(data.length), ...u32(data.length),
      ...u16(nameBytes.length), ...u16(0), ...nameBytes,
    ]);
    locals.push(localHeader, data);

    const centralHeader = new Uint8Array([
      0x50, 0x4b, 0x01, 0x02,
      ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0),
      ...u32(crc), ...u32(data.length), ...u32(data.length),
      ...u16(nameBytes.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(0), ...u32(offset), ...nameBytes,
    ]);
    centrals.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centrals.reduce((sum, b) => sum + b.length, 0);
  const eocd = new Uint8Array([
    0x50, 0x4b, 0x05, 0x06, ...u16(0), ...u16(0),
    ...u16(entries.length), ...u16(entries.length),
    ...u32(centralSize), ...u32(offset), ...u16(0),
  ]);

  const out = new Uint8Array(offset + centralSize + eocd.length);
  let pos = 0;
  for (const part of [...locals, ...centrals, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

const xmlEsc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

// Landscape Letter usable width: 15840 dxa - 2*720 dxa margins = 14400 dxa (10 inches)
const PAGE_W = 14400;

const run = (text, { bold = false, italic = false, underline = false, caps = false, size = 20, color = '000000', font = 'Arial' } = {}) => {
  const lines = String(text ?? '').split('\n');
  const inner = lines.map((line, i) => (i > 0 ? '<w:br/>' : '') + `<w:t xml:space="preserve">${xmlEsc(line)}</w:t>`).join('');
  return `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${bold ? '<w:b/>' : ''}${italic ? '<w:i/>' : ''}${caps ? '<w:caps/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${underline ? '<w:u w:val="single"/>' : ''}</w:rPr>${inner}</w:r>`;
};

const para = (runs, { spaceBefore = 0, spaceAfter = 60, align = '', indentLeft = 0, hanging = 0 } = {}) =>
  `<w:p><w:pPr>${align ? `<w:jc w:val="${align}"/>` : ''}${indentLeft || hanging ? `<w:ind${indentLeft ? ` w:left="${indentLeft}"` : ''}${hanging ? ` w:hanging="${hanging}"` : ''}/>` : ''}<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}"/></w:pPr>${Array.isArray(runs) ? runs.join('') : runs}</w:p>`;

// Header cells are white like the institutional form (no shading); `header` only marks them for the reader of this code.
// eslint-disable-next-line no-unused-vars
const cell = (contentXml, { header = false, width = 0, vAlign = 'top', fill = '' } = {}) =>
  `<w:tc><w:tcPr>${width ? `<w:tcW w:w="${width}" w:type="dxa"/>` : ''}${header && fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}<w:vAlign w:val="${vAlign}"/><w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>${contentXml}</w:tc>`;

const borderedTable = (rowsXml, widths = [], pageW = PAGE_W, border = null) => {
  const grid = widths.length ? `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>` : '';
  const bStyle = border && border.style ? border.style : 'single';
  const bSize = border && Number.isInteger(border.width) ? border.width * 4 : 4;
  const bColor = border && border.color ? border.color.replace('#', '') : '222222';
  const borderXml = (bStyle === 'none' || bSize === 0)
    ? '<w:top w:val="none"/><w:bottom w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
    : `<w:top w:val="${bStyle}" w:sz="${bSize}" w:space="0" w:color="${bColor}"/><w:bottom w:val="${bStyle}" w:sz="${bSize}" w:space="0" w:color="${bColor}"/><w:left w:val="${bStyle}" w:sz="${bSize}" w:space="0" w:color="${bColor}"/><w:right w:val="${bStyle}" w:sz="${bSize}" w:space="0" w:color="${bColor}"/><w:insideH w:val="${bStyle}" w:sz="${bSize}" w:space="0" w:color="${bColor}"/><w:insideV w:val="${bStyle}" w:sz="${bSize}" w:space="0" w:color="${bColor}"/>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${pageW}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${borderXml}</w:tblBorders></w:tblPr>${grid}${rowsXml.join('')}</w:tbl>`;
};

const borderlessTable = (rowsXml, widths = [], pageW = PAGE_W) => {
  const grid = widths.length ? `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>` : '';
  const total = widths.length ? widths.reduce((s, w) => s + w, 0) : pageW;
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="none"/><w:bottom w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr>${grid}${rowsXml.join('')}</w:tbl>`;
};

// Matches FormPaper.jsx's .kv2 row: Roman numeral | LABEL | : | Value
// `width` is the room it has: the page, or (for VIII to X) the inside of a bordered full-width row.
const kvRow = (roman, label, value = '', { boldValue = false, spaceBefore = 80, width = PAGE_W } = {}) => {
  const widths = [640, 2780, 260, width - 3680]; // wide enough for "VIII." on one line; the value column still starts at 3680
  return borderlessTable([
    `<w:tr>${cell(para(run(roman, { bold: true, size: 20 }), { spaceBefore, spaceAfter: 20 }), { width: widths[0] })}${cell(para(run(label, { bold: true, size: 20 }), { spaceBefore, spaceAfter: 20 }), { width: widths[1] })}${cell(para(run(label.endsWith(':') ? '' : ':', { size: 20 }), { spaceBefore, spaceAfter: 20 }), { width: widths[2] })}${cell(para(run(value, { bold: boldValue, size: 20 }), { spaceBefore, spaceAfter: 20 }), { width: widths[3] })}</w:tr>`,
  ], widths);
};

// Inline image drawing XML for embedded PNG logos (cx/cy in EMUs: 1px ≈ 9525 EMU)
function imageRun(rId, id, name, widthPx, heightPx) {
  const cx = Math.round(widthPx * 9525);
  const cy = Math.round(heightPx * 9525);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${xmlEsc(name)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${xmlEsc(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

// Convert light markdown-like text (lines with leading "- " or "• ", **bold**, *italic*, __underline__) into Word paragraphs.
function richCellParagraphs(rawText, size = 18) {
  const lines = String(rawText ?? '').split('\n');
  if (!lines.some((l) => l.trim())) return para(run('', { size }), { spaceAfter: 0 });
  return lines.map((line) => {
    const trimmed = line.trim();
    const isBullet = /^[-•*]\s+/.test(trimmed);
    const body = isBullet ? '• ' + trimmed.replace(/^[-•*]\s+/, '') : line;
    const runs = tokenizeInlineMarkup(body).map((tok) => run(tok.text, { bold: tok.bold, italic: tok.italic, underline: tok.underline, size }));
    return para(runs.length ? runs : run('', { size }), { spaceAfter: 30, indentLeft: isBullet ? 180 : 0 });
  }).join('');
}

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

export function buildSyllabusDocx(content = {}, fallback = {}) {
  const d = content || {};
  const meta = d.meta || {};
  const outcomes = d.outcomes || { vision: '', mission: { lead: '', items: [] }, egas: [], pos: [] };
  const egas = outcomes.egas || [];
  const pos = outcomes.pos || [];
  const clos = d.clos || [];
  const plan = d.plan || [];
  const reqs = (d.reqs || []).map((r) => (typeof r === 'string' ? r : r?.t || '').trim()).filter(Boolean);
  const refs = d.refs || {};
  const gradingRows = d.grading?.rows || [];
  const formulas = defaultModel.formulas({
    plan,
    grading: d.grading || { rows: gradingRows, override: { on: false, term: '', final: '' } },
  });

  const tpl = normalizeSyllabusTemplate(fallback.template);
  const H = tpl.header;
  const S = tpl.sections;
  const OT = tpl.outcomesTable;
  const RG = tpl.refGroups;
  const GR = tpl.grading;
  const SG = tpl.signoff;
  const RV = tpl.revision;
  const ST = tpl.style;
  const DOC = tpl.document;

  const bodyFont = ST.bodyFont || 'Arial';
  const borderCfg = { style: ST.borderStyle, width: ST.borderWidth, color: ST.borderColor };
  const headerFill = (ST.headerFill || '').replace('#', '');
  const stripFill = (ST.stripColor || '#DBE5F1').replace('#', '');
  const tRun = (text, opts = {}) => run(text, { font: bodyFont, ...opts });
  const tKvRow = (roman, labelText, value = '', { boldValue = false, spaceBefore = 80, width = PAGE_W } = {}) => {
    const widths = [640, 2780, 260, width - 3680];
    return borderlessTable([
      `<w:tr>${cell(para(tRun(roman, { bold: true, size: 20 }), { spaceBefore, spaceAfter: 20 }), { width: widths[0] })}${cell(para(tRun(labelText, { bold: true, size: 20 }), { spaceBefore, spaceAfter: 20 }), { width: widths[1] })}${cell(para(tRun(labelText.endsWith(':') ? '' : ':', { size: 20 }), { spaceBefore, spaceAfter: 20 }), { width: widths[2] })}${cell(para(tRun(value, { bold: boldValue, size: 20 }), { spaceBefore, spaceAfter: 20 }), { width: widths[3] })}</w:tr>`,
    ], widths, width);
  };
  const tRichCell = (rawText, size = 18) => {
    const lines = String(rawText ?? '').split('\n');
    if (!lines.some((l) => l.trim())) return para(tRun('', { size }), { spaceAfter: 0 });
    return lines.map((line) => {
      const trimmed = line.trim();
      const isBullet = /^[-•*]\s+/.test(trimmed);
      const bodyLine = isBullet ? '• ' + trimmed.replace(/^[-•*]\s+/, '') : line;
      const runs = tokenizeInlineMarkup(bodyLine).map((tok) => tRun(tok.text, { bold: tok.bold, italic: tok.italic, underline: tok.underline, size }));
      return para(runs.length ? runs : tRun('', { size }), { spaceAfter: 30, indentLeft: isBullet ? 180 : 0 });
    }).join('');
  };

  const isPortrait = DOC.orientation === 'portrait';
  const pgW = isPortrait ? 12240 : 15840;
  const pgH = isPortrait ? 15840 : 12240;
  const pageW = pgW - 1440; // 720 dxa left + 720 dxa right margin

  const code = meta.code || fallback.courseCode || '';
  const title = meta.title || fallback.title || '';
  const schoolYear = meta.academicYear || fallback.academicYear || CURRENT_SCHOOL_YEAR.label;
  const preparedBy = fallback.faculty || d.signoff?.faculty || '';
  const signoffs = fallback.signoffs || null;
  const logos = fallback.logos || {}; // optional { lcup: Uint8Array, testmark: Uint8Array }
  const signatures = fallback.signatures || {}; // optional { faculty, dean, asst_vpaa, lic_director, vpaa: Uint8Array }
  const leftLogoBytes = H.showLeftLogo ? logos.lcup : null;
  const rightLogoBytes = H.showRightLogo ? logos.testmark : null;

  const cloTags = (c) => {
    const e = (c.egas || []).join('&');
    const po = (c.pos || []).join(', ');
    return (e ? `[EGA ${e}] ` : '') + (po ? `[PO ${po}]` : '');
  };
  const iloTags = (il) => (il.tags || []).map((tag) => {
    if (String(tag).startsWith('clo:')) {
      const idx = clos.findIndex((c) => c.id === tag.slice(4));
      return idx >= 0 ? `[CLO${idx + 1}]` : '';
    }
    return ''; // an ILO prints its CLO only; the CLO carries the PO and EGA
  }).filter(Boolean).join(' ');

  const extraEntries = [];
  const docRelRows = [];
  const sigRels = {};
  let nextImageId = 10;
  for (const roleKey of ['faculty', 'dean', 'asst_vpaa', 'lic_director', 'vpaa']) {
    const sigBytes = signatures[roleKey];
    if (sigBytes instanceof Uint8Array && sigBytes.length > 0) {
      const rId = `rIdSig_${roleKey}`;
      const mediaName = `sig-${roleKey}.png`;
      extraEntries.push({ name: `word/media/${mediaName}`, content: sigBytes });
      docRelRows.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>`);
      sigRels[roleKey] = rId;
    }
  }
  const hasPng = !!(leftLogoBytes || rightLogoBytes || Object.keys(sigRels).length > 0);
  if (leftLogoBytes) {
    extraEntries.push({ name: 'word/media/lcup-logo.png', content: leftLogoBytes });
    docRelRows.push('<Relationship Id="rIdLogo1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/lcup-logo.png"/>');
  }
  if (rightLogoBytes) {
    extraEntries.push({ name: 'word/media/testmark-logo.png', content: rightLogoBytes });
    docRelRows.push('<Relationship Id="rIdLogo2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/testmark-logo.png"/>');
  }

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasPng ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${docRelRows.join('\n  ')}
</Relationships>`;

  const body = [];

  // 1. Official LCUP Header (mirrors FormPaper.jsx .paper-head + School Year / College): the logos close beside a letterhead in
  // Monotype Corsiva (name, former name, address), as on the approved syllabi.
  const headSide = Math.round(pageW * (3500 / 14400));
  const headWidths = [headSide, pageW - headSide * 2, headSide];
  const script = { font: 'Monotype Corsiva', italic: true };
  const headRuns = [
    run(H.institutionName, { ...script, size: 32 }),
    ...(H.institutionFormerName ? [run('\n' + H.institutionFormerName, { ...script, size: 24 })] : []),
    ...(H.institutionAddress ? [run('\n' + H.institutionAddress, { ...script, size: 24 })] : []),
  ];
  body.push(borderlessTable([
    `<w:tr>${cell(leftLogoBytes ? para(imageRun('rIdLogo1', 1, 'LCUP logo', 62, 62), { align: 'right', spaceAfter: 0 }) : para(run(''), { spaceAfter: 0 }), { width: headWidths[0], vAlign: 'center' })}${cell(para(headRuns, { align: 'center', spaceAfter: 0 }), { width: headWidths[1], vAlign: 'center' })}${cell(rightLogoBytes ? para(imageRun('rIdLogo2', 2, 'Testmark logo', 70, 45), { align: 'left', spaceAfter: 0 }) : para(run(''), { spaceAfter: 0 }), { width: headWidths[2], vAlign: 'center' })}</w:tr>`,
  ], headWidths, pageW));

  body.push(para(tRun(`${H.schoolYearPrefix} ${schoolYear}`, { bold: true, size: 20 }), { align: 'center', spaceBefore: 60, spaceAfter: 200 }));
  body.push(para(tRun(H.collegeName.toUpperCase(), { bold: true, size: 20 }), { align: 'center', spaceAfter: 240 }));

  // 2. Sections I – V (exact .kv2 format from FormPaper.jsx)
  body.push(tKvRow('I.', S.code, code, { boldValue: true, spaceBefore: 40, width: pageW }));
  body.push(tKvRow('II.', S.title, title, { boldValue: true, spaceBefore: 40, width: pageW }));
  body.push(tKvRow('III.', S.description, '', { spaceBefore: 60, width: pageW }));
  const desc = (d.description || []).map((x) => (typeof x === 'string' ? x : x?.t || '').trim()).filter(Boolean);
  desc.forEach((pText) => body.push(para(tRun(pText, { size: 20 }), { align: 'both', indentLeft: 520, spaceBefore: 40, spaceAfter: 60 })));
  body.push(tKvRow('IV.', S.prereq, meta.prereq || '', { spaceBefore: 40, width: pageW }));
  body.push(tKvRow('V.', S.credits, `${meta.lecture ?? 0} units lecture / ${meta.lab ?? 0} unit laboratory`, { spaceBefore: 40, width: pageW }));

  // 3. Section VI: Course Learning Outcomes (Vision/Mission table + 3-column EGA/PO/CLO table)
  body.push(tKvRow('VI.', S.clos.endsWith(':') ? S.clos : `${S.clos}:`, '', { spaceBefore: 100, width: pageW }));
  const vmWidths = [Math.round(pageW * 0.4), pageW - Math.round(pageW * 0.4)];
  const missionBody = [
    para(tRun(outcomes.mission?.lead || '', { size: 19 }), { spaceAfter: 50 }),
    ...(outcomes.mission?.items || []).filter((x) => String(x || '').trim()).map((item) =>
      para(tRun('• ' + item, { italic: true, size: 19 }), { indentLeft: 220, spaceAfter: 40 }),
    ),
  ].join('');
  body.push(borderedTable([
    `<w:tr>${cell(para(tRun(OT.vision, { bold: true, size: 19 }), { align: 'center', spaceAfter: 0 }), { header: true, width: vmWidths[0], fill: headerFill })}${cell(para(tRun(OT.mission, { bold: true, size: 19 }), { align: 'center', spaceAfter: 0 }), { header: true, width: vmWidths[1], fill: headerFill })}</w:tr>`,
    `<w:tr>${cell(para(tRun(outcomes.vision || '', { size: 19 }), { spaceAfter: 0 }), { width: vmWidths[0] })}${cell(missionBody, { width: vmWidths[1] })}</w:tr>`,
  ], vmWidths, pageW, borderCfg));

  body.push(para(tRun('', { size: 8 }), { spaceAfter: 60 }));

  const outWidths = [Math.round(pageW * 0.22), Math.round(pageW * 0.36), pageW - Math.round(pageW * 0.22) - Math.round(pageW * 0.36)];
  const egaCellXml = egas.length
    ? egas.map((e) => para([tRun(`EGA ${e.no}`, { bold: true, size: 18 }), tRun(`: ${e.name || e.short || ''}`, { size: 18 })], { spaceAfter: 70 })).join('')
    : para(tRun('', { size: 18 }), { spaceAfter: 0 });
  const poCellXml = pos.length
    ? pos.map((o) => para([
      tRun(`PO ${o.no}.`, { bold: true, size: 18 }),
      tRun(` ${o.text || o.short || ''} `, { size: 18 }),
      ...((o.egas || []).length ? [tRun(o.egas.map((g) => `[EGA ${g}]`).join(' '), { bold: true, size: 18 })] : []),
    ], { spaceAfter: 50 })).join('')
    : para(tRun('No program outcomes loaded.', { italic: true, size: 18, color: '555555' }), { spaceAfter: 0 });
  const cloCellXml = clos.length
    ? clos.map((c, i) => para([
      tRun(`CLO ${i + 1} – ${c.level || ''}${c.title ? ` (${c.title})` : ''}`, { bold: true, size: 18 }),
      tRun('\n' + (c.statement || '') + ' ', { size: 18 }),
      tRun(cloTags(c), { bold: true, size: 18 }),
    ], { spaceAfter: 90 })).join('')
    : para(tRun('', { size: 18 }), { spaceAfter: 0 });

  body.push(borderedTable([
    `<w:tr>${cell(para(tRun(OT.egas, { bold: true, size: 18 }), { align: 'center', spaceAfter: 0 }), { header: true, width: outWidths[0], fill: headerFill })}${cell(para(tRun(OT.pos, { bold: true, size: 18 }), { align: 'center', spaceAfter: 0 }), { header: true, width: outWidths[1], fill: headerFill })}${cell(para(tRun(OT.clos, { bold: true, size: 18 }), { align: 'center', spaceAfter: 0 }), { header: true, width: outWidths[2], fill: headerFill })}</w:tr>`,
    `<w:tr>${cell(egaCellXml, { width: outWidths[0] })}${cell(poCellXml, { width: outWidths[1] })}${cell(cloCellXml, { width: outWidths[2] })}</w:tr>`,
  ], outWidths, pageW, borderCfg));

  // 4. Section VII: Learning Plan (dynamic columns from tpl.planLayout)
  body.push(tKvRow('VII.', S.plan.endsWith(':') ? S.plan : `${S.plan}:`, '', { spaceBefore: 120, width: pageW }));
  const planCols = visiblePlanColumns(tpl);
  const planWidths = proportionalWidths(planCols, pageW);
  const planRowsXml = [
    `<w:tr>${planCols.map((col, idx) => cell(para(tRun(col.label, { bold: true, size: 17 }), { align: 'center', spaceAfter: 0 }), { header: true, width: planWidths[idx], fill: headerFill })).join('')}</w:tr>`,
    ...plan.map((r) => {
      const cellsXml = planCols.map((col, idx) => {
        if (col.key === 'schedule') {
          return cell(para(tRun('Week ' + (r.week || ''), { size: 18 }), { spaceAfter: 0 }), { width: planWidths[idx] });
        }
        if (col.key === 'ilo') {
          const iloXml = r.kind === 'exam'
            ? para(tRun(r.ilos?.[0]?.text || '', { size: 18 }), { spaceAfter: 0 })
            : (r.ilos || []).map((il, j) => {
              const tags = iloTags(il);
              return para([
                tRun(`ILO${j + 1}: `, { bold: true, size: 18 }),
                tRun((il.text || '') + (tags ? ' ' : ''), { size: 18 }),
                ...(tags ? [tRun(tags, { bold: true, size: 18 })] : []),
              ], { spaceAfter: 50 });
            }).join('') || para(tRun('', { size: 18 }), { spaceAfter: 0 });
          return cell(iloXml, { width: planWidths[idx] });
        }
        const rawVal = col.builtin ? r[col.key] : (r.custom && r.custom[col.key]);
        return cell(tRichCell(rawVal, 18), { width: planWidths[idx] });
      }).join('');
      return `<w:tr>${cellsXml}</w:tr>`;
    }),
  ];
  // VIII to X go in bordered full-width rows joined to the bottom of the Learning Plan table, as on the institutional form
  // (FormPaper.jsx tr.paper-sec). Inside such a row there is the page width less the cell's side margins.
  const SEC_W = pageW - 200;
  const secRow = (xml) => `<w:tr><w:tc><w:tcPr><w:tcW w:w="${pageW}" w:type="dxa"/><w:gridSpan w:val="${planCols.length}"/><w:tcMar><w:top w:w="40" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>${xml}${para(tRun('', { size: 8 }), { spaceAfter: 0 })}</w:tc></w:tr>`;

  // 5. Section VIII: Course Requirements
  const reqXml = [tKvRow('VIII.', S.reqs, '', { spaceBefore: 40, width: SEC_W }),
    ...reqs.map((reqText, i) => para(tRun(`${i + 1}. ${reqText}`, { size: 20 }), { indentLeft: 520, spaceAfter: 40 }))];

  // 6. Section IX: References (exact A–D groups from FormPaper.jsx)
  // "IX. SUGGESTED REFERENCES" (no colon, as printed), then only the groups in use, lettered in order (printedRefGroups).
  const refXml = [para([tRun('IX.', { bold: true, size: 20 }), tRun('\t' + S.refs, { bold: true, size: 20 })], { spaceBefore: 40, spaceAfter: 20, indentLeft: 100 }).replace('<w:pPr>', '<w:pPr><w:tabs><w:tab w:val="left" w:pos="740"/></w:tabs>')];
  // (indented by the 100 dxa cell margin of the kvRow headings above and below, so "IX." lines up with "VIII." and "X.")
  printedRefGroups(refs).forEach((g) => {
    const groupTitle = (RG[g.key] || g.title).toUpperCase();
    refXml.push(para(tRun(`${g.letter}. ${groupTitle}`, { bold: true, size: 19 }), { indentLeft: 520, spaceBefore: 60, spaceAfter: 30 }));
    // APA 7th edition hanging indent (0.5 in = 720 dxa) + APA 7 italics (and bare-URL conversion for legacy entries).
    g.items.forEach((item) => {
      const segs = splitApa7Segments(item);
      const runs = segs.length ? segs.map((s) => tRun(s.text, { size: 19, italic: s.italic })) : tRun(item, { size: 19 });
      refXml.push(para(runs, { indentLeft: 1440, hanging: 720, spaceAfter: 30 }));
    });
  });

  // 7. Section X: Grading System, laid out like the printed form (FormPaper.jsx .paper-grade): a number, the component and
  // what it includes, and on the right (under the heading's colon) its weight; then Term Grade and Final Rating as rows 3 and 4,
  // the Final Rating as a fraction (the exam terms over their number).
  const gradeHead = tKvRow('X.', S.grading, '', { spaceBefore: 40, width: SEC_W });
  const gradeWidths = [520, 400, 2760, SEC_W - 3680];
  const gradeCell = (xml, w) => cell(xml, { width: w }).replace(/<w:tcMar>.*?<\/w:tcMar>/, '<w:tcMar><w:top w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar>');
  const gradeRow = (no, labelXml, valueXml) => `<w:tr>${gradeCell(para(tRun(''), { spaceAfter: 0 }), gradeWidths[0])}${gradeCell(para(tRun(no, { size: 20 }), { spaceAfter: 160 }), gradeWidths[1])}${gradeCell(labelXml, gradeWidths[2])}${gradeCell(valueXml, gradeWidths[3])}</w:tr>`;
  const valuePara = (text) => para(tRun(text, { size: 20 }), { spaceAfter: 160 });
  const gradeRowsXml = gradingRows.map((r, i) => {
    const subs = gradeSubItems(r);
    const labelXml = [para(tRun(r.label || '', { size: 20 }), { spaceAfter: subs.length ? 0 : 160 }), ...subs.map((s, k) => para(tRun(s, { size: 20 }), { spaceAfter: k === subs.length - 1 ? 160 : 0 }))].join('');
    return gradeRow(`${i + 1}.`, labelXml, valuePara(`${Number(r.pct) || 0}%`));
  });
  const n = gradingRows.length;
  const frac = finalRatingFraction({ plan, grading: { rows: gradingRows, override: d.grading?.override || { on: false } } });
  // The fraction: a small borderless table about as wide as its text (10 pt Arial is about 105 dxa a character), the exam terms
  // underlined over their number, both centered.
  const fracW = frac ? Math.min(gradeWidths[3] - 100, frac.num.length * 105 + 120) : 0;
  const fracXml = frac
    ? `<w:tbl><w:tblPr><w:tblW w:w="${fracW}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="none"/><w:bottom w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${fracW}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${fracW}" w:type="dxa"/></w:tcPr>${para(tRun(frac.num, { underline: true, size: 20 }), { align: 'center', spaceAfter: 0 })}${para(tRun(String(frac.den), { size: 20 }), { align: 'center', spaceAfter: 0 })}</w:tc></w:tr></w:tbl>${para(tRun(''), { spaceAfter: 120 })}`
    : valuePara(formulaBody(formulas.final, 'Final Rating'));
  const gradeXml = gradeHead + borderlessTable([
    ...gradeRowsXml,
    gradeRow(`${n + 1}.`, valuePara(GR.termGradeLabel), valuePara(formulaBody(formulas.term, 'Term Grade'))),
    gradeRow(`${n + 2}.`, valuePara(GR.finalRatingLabel), fracXml),
  ], gradeWidths, SEC_W);

  body.push(borderedTable([...planRowsXml, secRow(reqXml.join('')), secRow(refXml.join('')), secRow(gradeXml)], planWidths, pageW, borderCfg));
  body.push(para(tRun(''), { spaceAfter: 120 }));

  // 8. Sign-off block: dynamically laid out from SG.columns (1–4 columns, any order of signatories, custom sub-headings).
  const signCols = SG.columns && SG.columns.length ? SG.columns : [];
  if (signCols.length > 0) {
    const baseSigW = Math.round(pageW / signCols.length);
    const sigWidths = signCols.map((_, idx) => (idx === signCols.length - 1 ? pageW - baseSigW * (signCols.length - 1) : baseSigW));
    const sep = SG.dateSeparator ?? ' - ';
    const signLine = (name, roleTitle, at, roleKey = '') => {
      const sigRId = name && roleKey ? sigRels[roleKey] : null;
      const sigImgXml = sigRId
        ? [para(imageRun(sigRId, nextImageId++, `${roleTitle} signature`, 112, 38), { align: 'center', spaceBefore: 140, spaceAfter: 0 })]
        : [];
      return [
        ...sigImgXml,
        name
          ? para(tRun(name, { bold: true, underline: true, caps: true, size: 19 }), { align: 'center', spaceBefore: sigRId ? 20 : 420, spaceAfter: 0 })
          : para(tRun('________________________________', { size: 19 }), { align: 'center', spaceBefore: 420, spaceAfter: 0 }),
        para(tRun(`${roleTitle}${sep}${at ? phDate(at) : 'Date'}`, { size: 18 }), { align: 'center', spaceAfter: 80 }),
      ].join('');
    };
    const resolveSlotXml = (slot) => {
      if (slot.role === 'faculty') {
        const hasSubmitted = !!(signoffs?.submitted?.at);
        return signLine(preparedBy || '', slot.title, signoffs?.submitted?.at || null, hasSubmitted ? 'faculty' : '');
      }
      if (slot.role === 'vpaa') {
        return signoffs?.approved
          ? signLine(signoffs.approved.by || '', slot.title, signoffs.approved.at, 'vpaa')
          : signLine('', slot.title, null);
      }
      if (slot.role === 'dean' || slot.role === 'asst_vpaa' || slot.role === 'lic_director') {
        const st = signoffs?.stages?.[slot.role];
        return st?.cleared ? signLine(st.by || '', slot.title, st.at, slot.role) : signLine('', slot.title, null);
      }
      return signLine(slot.defaultName || '', slot.title, null);
    };
    const label = (text, spaceBefore = 0) => para(tRun(text, { size: 19 }), { spaceBefore, spaceAfter: 0 });
    const colCellsXml = signCols.map((col, idx) => {
      const parts = [];
      if (col.heading) parts.push(label(col.heading));
      for (const slot of col.slots || []) {
        if (slot.subHeading) parts.push(label(slot.subHeading, 120));
        parts.push(resolveSlotXml(slot));
      }
      return cell(parts.join('') || para(tRun(''), { spaceAfter: 0 }), { width: sigWidths[idx] });
    }).join('');
    const stripRow = `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="140" w:hRule="exact"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="${pageW}" w:type="dxa"/><w:gridSpan w:val="${signCols.length}"/><w:shd w:val="clear" w:color="auto" w:fill="${stripFill}"/></w:tcPr><w:p><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="0"/></w:pPr>${tRun('', { size: 2 })}</w:p></w:tc></w:tr>`;

    body.push(borderedTable([
      ...(SG.showHeaderStrip ? [stripRow] : []),
      `<w:tr><w:trPr><w:cantSplit/></w:trPr>${colCellsXml}</w:tr>`,
    ], sigWidths, pageW, borderCfg));
  }

  // 9. The template's Revision Date / Modifications box right under the sign-off block: two equal columns, as wide as every other
  // table. Word joins two tables with nothing between them, so a hairline paragraph keeps them apart.
  if (RV.showBox) {
    body.push('<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>');
    const revWidths = [Math.round(pageW / 2), pageW - Math.round(pageW / 2)];
    const revTable = borderedTable([
      `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(para(tRun(RV.revisionDateLabel, { size: 19 }), { spaceAfter: 60 }), { width: revWidths[0] })}${cell(para(tRun(RV.commentsLabel || '', { size: 19 }), { spaceAfter: RV.commentsLabel ? 60 : 0 }), { width: revWidths[1] })}</w:tr>`,
      `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell([para(tRun(RV.modificationsLabel, { size: 19 }), { spaceAfter: 100 }), ...RV.modifications.map((m) => para(tRun('__' + m, { size: 16 }), { spaceAfter: 0 })), para(tRun(''), { spaceAfter: 300 })].join(''), { width: revWidths[0] })}${cell(para(tRun(''), { spaceAfter: 0 }), { width: revWidths[1] })}</w:tr>`,
    ], revWidths, pageW, borderCfg);
    body.push(revTable);
  }
  // 10. The form control code, bottom-left under the box, as on the approved syllabi.
  if (DOC.formCode) {
    body.push(para(run(DOC.formCode, { bold: true, size: 18, font: 'Calibri' }), { spaceBefore: 360, spaceAfter: 0 }));
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body.join('\n    ')}
    <w:sectPr><w:pgSz w:w="${pgW}" w:h="${pgH}" w:orient="${DOC.orientation}"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr>
  </w:body>
</w:document>`;

  return buildZip([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: ROOT_RELS },
    { name: 'word/_rels/document.xml.rels', content: docRels },
    { name: 'word/document.xml', content: documentXml },
    ...extraEntries,
  ]);
}

async function fetchLogoBytes(path, { credentials } = {}) {
  try {
    const res = await fetch(path, credentials ? { credentials } : undefined);
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export async function downloadSyllabusDocx(content, fallback = {}) {
  let tpl = fallback.template ? normalizeSyllabusTemplate(fallback.template) : null;
  let logoSrcFn = null;
  try {
    const mod = await import('./syllabusTemplate.js');
    logoSrcFn = mod.templateLogoSrc;
    if (!tpl) tpl = await mod.fetchSyllabusTemplate();
  } catch {
    if (!tpl) tpl = normalizeSyllabusTemplate(null);
  }

  const rawName = String(content?.meta?.code || fallback.courseCode || 'syllabus').replace(/[^A-Za-z0-9._-]+/g, '_');

  // If the VPAA uploaded a custom Microsoft Word (.docx) template and enabled it, merge on the server
  // so every Word border, merged cell, font, and signature position is preserved verbatim.
  if (tpl.document.useCustomDocx && tpl.document.customDocxVersion && !fallback.forceBuiltIn) {
    try {
      const { adminSettings } = await import('./api.js');
      const mergedBlob = await adminSettings.renderCustomTemplateDocx(content, {
        courseCode: fallback.courseCode,
        title: fallback.title,
        academicYear: fallback.academicYear,
        faculty: fallback.faculty,
        signoffs: fallback.signoffs,
      });
      if (mergedBlob) {
        const url = URL.createObjectURL(mergedBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${rawName}.docx`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
    } catch {
      // Fall back gracefully to the built-in dynamic generator below.
    }
  }

  const loadSide = async (side, defaultPath, enabled) => {
    if (!enabled) return null;
    const url = logoSrcFn ? logoSrcFn(tpl, side) : defaultPath;
    const isCustom = url !== defaultPath;
    const bytes = await fetchLogoBytes(url, isCustom ? { credentials: 'include' } : {});
    if (bytes) return bytes;
    return isCustom ? fetchLogoBytes(defaultPath) : null;
  };

  let apiOrigin = '';
  try {
    const apiMod = await import('./api.js');
    apiOrigin = apiMod.API_ORIGIN || '';
  } catch { /* ignore */ }
  const loadSig = async (sigUrl) => {
    if (!sigUrl) return null;
    const full = sigUrl.startsWith('/') ? `${apiOrigin}${sigUrl}` : sigUrl;
    return fetchLogoBytes(full, { credentials: 'include' });
  };

  const so = fallback.signoffs || {};
  const [lcup, testmark, sigFaculty, sigDean, sigAsst, sigLic, sigVpaa] = await Promise.all([
    loadSide('left', '/lcup-logo.png', tpl.header.showLeftLogo),
    loadSide('right', '/testmark-logo.png', tpl.header.showRightLogo),
    loadSig(so.submitted?.signatureUrl),
    loadSig(so.stages?.dean?.signatureUrl),
    loadSig(so.stages?.asst_vpaa?.signatureUrl),
    loadSig(so.stages?.lic_director?.signatureUrl),
    loadSig(so.approved?.signatureUrl),
  ]);
  const bytes = buildSyllabusDocx(content, {
    ...fallback,
    template: tpl,
    logos: { lcup, testmark },
    signatures: {
      ...(fallback.signatures || {}),
      ...(sigFaculty ? { faculty: sigFaculty } : {}),
      ...(sigDean ? { dean: sigDean } : {}),
      ...(sigAsst ? { asst_vpaa: sigAsst } : {}),
      ...(sigLic ? { lic_director: sigLic } : {}),
      ...(sigVpaa ? { vpaa: sigVpaa } : {}),
    },
  });
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${rawName}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}
