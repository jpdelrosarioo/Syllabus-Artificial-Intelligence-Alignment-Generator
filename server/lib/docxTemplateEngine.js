'use strict';

const zlib = require('node:zlib');
const { normalizeSyllabusTemplate } = require('../../shared/syllabusTemplate.cjs');

const MAX_DOCX_BYTES = 10 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 250;
const MAX_UNCOMPRESSED_BYTES = 35 * 1024 * 1024;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const xmlEsc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

const xmlUnesc = (s) => String(s ?? '')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'")
  .replace(/&amp;/g, '&');

// Convert plain multiline text into safe OOXML inner text for a <w:t> node.
// Preserves XML escaping and converts newlines into </w:t><w:br/><w:t xml:space="preserve">.
function textToWordXml(value) {
  const lines = String(value ?? '').replace(/\r\n?/g, '\n').split('\n');
  return lines.map((line, i) => (i > 0 ? '</w:t><w:br/><w:t xml:space="preserve">' : '') + xmlEsc(line)).join('');
}

function parseZip(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) {
    throw new Error('File is not a valid ZIP/.docx archive.');
  }
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new Error('File does not start with a valid ZIP header.');
  }
  // Locate End of Central Directory (EOCD) scanning backward up to 65KB comment window.
  const minPos = Math.max(0, buffer.length - 65557);
  let eocdPos = -1;
  for (let i = buffer.length - 22; i >= minPos; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) throw new Error('Could not locate ZIP directory in .docx file.');

  const entryCount = buffer.readUInt16LE(eocdPos + 10);
  const cdOffset = buffer.readUInt32LE(eocdPos + 16);
  if (entryCount > MAX_ZIP_ENTRIES) throw new Error('DOCX archive contains too many entries.');

  const entries = [];
  let pos = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < entryCount; idx++) {
    if (pos + 46 > buffer.length || buffer.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('Corrupt ZIP central directory in .docx file.');
    }
    const method = buffer.readUInt16LE(pos + 10);
    const compSize = buffer.readUInt32LE(pos + 20);
    const uncompSize = buffer.readUInt32LE(pos + 24);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localOffset = buffer.readUInt32LE(pos + 42);
    const name = buffer.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    pos += 46 + nameLen + extraLen + commentLen;

    if (name.includes('..') || pathIsAbsolute(name)) {
      throw new Error('Unsafe file path detected inside .docx archive.');
    }
    totalUncompressed += uncompSize;
    if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('DOCX archive expands beyond safe size limit.');
    }
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error('Corrupt ZIP local file header in .docx file.');
    }
    const lNameLen = buffer.readUInt16LE(localOffset + 26);
    const lExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const rawSlice = buffer.subarray(dataStart, dataStart + compSize);

    let data;
    if (method === 0) {
      data = Buffer.from(rawSlice);
    } else if (method === 8) {
      data = zlib.inflateRawSync(rawSlice, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) in .docx.`);
    }
    entries.push({ name, data });
  }
  return entries;
}

function pathIsAbsolute(p) {
  return p.startsWith('/') || p.startsWith('\\') || /^[A-Za-z]:/.test(p);
}

function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data ?? ''), 'utf8');
    const isXml = /\.(xml|rels)$/i.test(entry.name);
    const comp = isXml ? zlib.deflateRawSync(raw) : raw;
    const method = isXml ? 8 : 0;
    const crc = crc32(raw);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(comp.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(localHeader, 30);

    locals.push(localHeader, comp);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(comp.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centrals.push(centralHeader);
    offset += localHeader.length + comp.length;
  }

  const centralSize = centrals.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, ...centrals, eocd]);
}

// Re-assemble placeholder tokens like `{course_code}` that Microsoft Word splits across adjacent <w:t> runs.
function coalesceParagraphTags(xml) {
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paraXml) => {
    if (!paraXml.includes('{') || !paraXml.includes('}')) return paraXml;
    const tNodes = [];
    const re = /(<w:t(?:\s[^>]*)?>)([\s\S]*?)(<\/w:t>)/g;
    let m;
    while ((m = re.exec(paraXml)) !== null) {
      tNodes.push({
        start: m.index,
        end: m.index + m[0].length,
        open: m[1],
        close: m[3],
        text: xmlUnesc(m[2]),
      });
    }
    if (tNodes.length < 2) return paraXml;

    // Build full paragraph text with character -> node index map
    const texts = tNodes.map((n) => n.text);
    const combined = texts.join('');
    if (!/\{[#/]?[A-Za-z0-9_]+\}/.test(combined)) return paraXml;

    const charOwner = [];
    const charOffset = [];
    for (let i = 0; i < texts.length; i++) {
      for (let j = 0; j < texts[i].length; j++) {
        charOwner.push(i);
        charOffset.push(j);
      }
    }

    // For every placeholder spanning >1 <w:t> node, pull its entire token into the starting <w:t> node.
    const chars = texts.map((t) => [...t]);
    const tagRe = /\{[#/]?[A-Za-z0-9_]+\}/g;
    let changed = false;
    let tm;
    while ((tm = tagRe.exec(combined)) !== null) {
      const s = tm.index;
      const e = s + tm[0].length - 1;
      const firstNode = charOwner[s];
      const lastNode = charOwner[e];
      if (firstNode === lastNode) continue;
      changed = true;
      const firstPos = charOffset[s];
      // Clear characters from subsequent nodes and replace starting char with the full token
      chars[firstNode][firstPos] = tm[0];
      for (let k = s + 1; k <= e; k++) {
        chars[charOwner[k]][charOffset[k]] = '';
      }
    }
    if (!changed) return paraXml;

    let out = '';
    let cursor = 0;
    for (let i = 0; i < tNodes.length; i++) {
      const node = tNodes[i];
      out += paraXml.slice(cursor, node.start);
      const nextText = chars[i].join('');
      const openTag = node.open.includes('xml:space') ? node.open : '<w:t xml:space="preserve">';
      out += openTag + xmlEsc(nextText) + node.close;
      cursor = node.end;
    }
    out += paraXml.slice(cursor);
    return out;
  });
}

const KNOWN_SCALAR_TAGS = Object.freeze([
  'institution_name', 'institution_former_name', 'institution_address', 'college_name', 'school_year',
  'course_code', 'course_title', 'course_description', 'prerequisite', 'credit_units',
  'vision', 'mission', 'egas', 'pos', 'clos',
  'requirements', 'references', 'grading_system', 'term_grade_formula', 'final_rating_formula',
  'prepared_by', 'prepared_date',
  'sign_dean_name', 'sign_dean_date',
  'sign_asst_vpaa_name', 'sign_asst_vpaa_date',
  'sign_lic_director_name', 'sign_lic_director_date',
  'sign_vpaa_name', 'sign_vpaa_date',
  'revision_date', 'modifications', 'form_code',
]);

const KNOWN_LOOP_TAGS = Object.freeze({
  plan: ['week', 'ilos', 'contents', 'activities', 'tasks', 'values'],
  clos: ['clo_no', 'clo_level', 'clo_title', 'clo_statement', 'clo_tags'],
  reqs: ['req_no', 'req_text'],
  grading: ['grade_no', 'grade_label', 'grade_items', 'grade_pct'],
});

function formatPhDate(iso) {
  if (!iso) return 'Date';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Date';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });
}

function stripInlineMarkup(text) {
  return String(text ?? '')
    .replace(/\*\*\*([\s\S]+?)\*\*\*/g, '$1')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    .replace(/__([\s\S]+?)__/g, '$1')
    .replace(/\*([^*\n]+?)\*/g, '$1')
    .replace(/^-\s+/gm, '• ');
}

function buildMergeContext(content = {}, fallback = {}, template = null) {
  const tpl = normalizeSyllabusTemplate(template);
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
  const signoffs = fallback.signoffs || {};

  const cloTagsText = (c) => {
    const e = (c.egas || []).join('&');
    const po = (c.pos || []).join(', ');
    return `${e ? `[EGA ${e}] ` : ''}${po ? `[PO ${po}]` : ''}`.trim();
  };
  const iloTagsText = (il) => (il.tags || []).map((tag) => {
    if (String(tag).startsWith('clo:')) {
      const idx = clos.findIndex((c) => c.id === tag.slice(4));
      return idx >= 0 ? `[CLO${idx + 1}]` : '';
    }
    return '';
  }).filter(Boolean).join(' ');

  const descText = (d.description || [])
    .map((x) => (typeof x === 'string' ? x : x?.t || '').trim())
    .filter(Boolean)
    .join('\n\n');

  const missionLines = [
    outcomes.mission?.lead || '',
    ...(outcomes.mission?.items || []).filter((x) => String(x || '').trim()).map((item) => `• ${item}`),
  ].filter(Boolean).join('\n');

  const egasText = egas.map((e) => `EGA ${e.no}: ${e.name || e.short || ''}`).join('\n');
  const posText = pos.map((o) => `PO ${o.no}. ${o.text || o.short || ''}${(o.egas || []).length ? ' ' + o.egas.map((g) => `[EGA ${g}]`).join(' ') : ''}`).join('\n');
  const closText = clos.map((c, i) => `CLO ${i + 1} – ${c.level || ''}${c.title ? ` (${c.title})` : ''}\n${c.statement || ''} ${cloTagsText(c)}`.trim()).join('\n\n');

  const refGroupsOrder = [
    ['books', tpl.refGroups.books || 'Books'],
    ['program', tpl.refGroups.program || 'Internet Programming'],
    ['online', tpl.refGroups.online || 'Internet References'],
    ['electronics', tpl.refGroups.electronics || 'Electronics'],
  ];
  const usedRefBlocks = [];
  let letterIdx = 0;
  for (const [key, label] of refGroupsOrder) {
    const grp = refs[key];
    if (!grp || grp.na) continue;
    const items = (Array.isArray(grp) ? grp : grp.items || [])
      .map((x) => (typeof x === 'string' ? x : x?.t || '').trim())
      .filter(Boolean);
    if (!items.length) continue;
    const letter = String.fromCharCode(65 + letterIdx++);
    usedRefBlocks.push(`${letter}. ${label.toUpperCase()}\n${items.join('\n')}`);
  }

  const termFormula = d.grading?.override?.on
    ? (d.grading.override.term || '')
    : gradingRows.map((r) => {
        const abbr = r.abbr || String(r.label || '').trim().split(/\s+/).map((w) => w[0] || '').join('').toUpperCase();
        return `${abbr} (${Number(r.pct) || 0}%)`;
      }).join(' + ');

  const examNames = plan.filter((r) => r.kind === 'exam').map((r) => {
    const t = String(r.contents || '');
    if (/prelim/i.test(t)) return 'Prelim Grade';
    if (/midterm/i.test(t)) return 'Midterm Grade';
    if (/final/i.test(t)) return 'Final Grade';
    return 'Exam';
  });
  const finalFormula = d.grading?.override?.on
    ? (d.grading.override.final || '')
    : (examNames.length > 1 ? `(${examNames.join(' + ')}) / ${examNames.length}` : 'Average of Major Exams');

  const gradingSummary = [
    ...gradingRows.map((r, i) => {
      const subs = String(r.items || '').split('\n').map((s) => s.trim()).filter(Boolean);
      return `${i + 1}. ${r.label || ''} — ${Number(r.pct) || 0}%${subs.length ? '\n   ' + subs.join('\n   ') : ''}`;
    }),
    `${gradingRows.length + 1}. ${tpl.grading.termGradeLabel}: ${termFormula}`,
    `${gradingRows.length + 2}. ${tpl.grading.finalRatingLabel}: ${finalFormula}`,
  ].join('\n');

  const stageVal = (stage) => {
    const st = signoffs?.stages?.[stage];
    return st?.cleared ? { name: st.by || '', date: formatPhDate(st.at) } : { name: '', date: 'Date' };
  };
  const dean = stageVal('dean');
  const asstVpaa = stageVal('asst_vpaa');
  const lic = stageVal('lic_director');
  const vpaa = signoffs?.approved ? { name: signoffs.approved.by || '', date: formatPhDate(signoffs.approved.at) } : { name: '', date: 'Date' };

  const scalars = {
    institution_name: tpl.header.institutionName,
    institution_former_name: tpl.header.institutionFormerName,
    institution_address: tpl.header.institutionAddress,
    college_name: tpl.header.collegeName,
    school_year: meta.academicYear || fallback.academicYear || '',
    course_code: meta.code || fallback.courseCode || '',
    course_title: meta.title || fallback.title || '',
    course_description: descText,
    prerequisite: meta.prereq || '',
    credit_units: `${meta.lecture ?? 0} units lecture / ${meta.lab ?? 0} unit laboratory`,
    vision: outcomes.vision || '',
    mission: missionLines,
    egas: egasText,
    pos: posText,
    clos: closText,
    requirements: reqs.map((r, i) => `${i + 1}. ${r}`).join('\n'),
    references: usedRefBlocks.join('\n\n'),
    grading_system: gradingSummary,
    term_grade_formula: termFormula,
    final_rating_formula: finalFormula,
    prepared_by: fallback.faculty || d.signoff?.faculty || '',
    prepared_date: formatPhDate(signoffs?.submitted?.at),
    sign_dean_name: dean.name,
    sign_dean_date: dean.date,
    sign_asst_vpaa_name: asstVpaa.name,
    sign_asst_vpaa_date: asstVpaa.date,
    sign_lic_director_name: lic.name,
    sign_lic_director_date: lic.date,
    sign_vpaa_name: vpaa.name,
    sign_vpaa_date: vpaa.date,
    revision_date: '',
    modifications: (tpl.revision.modifications || []).map((m) => `__${m}`).join('\n'),
    form_code: tpl.document.formCode || '',
  };

  const loops = {
    plan: plan.map((r) => {
      const iloText = r.kind === 'exam'
        ? (r.ilos?.[0]?.text || '')
        : (r.ilos || []).map((il, j) => {
            const tags = iloTagsText(il);
            return `ILO${j + 1}: ${il.text || ''}${tags ? ' ' + tags : ''}`;
          }).join('\n');
      const rowData = {
        week: `Week ${r.week || ''}`.trim(),
        ilos: iloText,
        contents: stripInlineMarkup(r.contents || ''),
        activities: stripInlineMarkup(r.activities || ''),
        tasks: stripInlineMarkup(r.tasks || ''),
        values: stripInlineMarkup(r.values || ''),
      };
      // Include all custom column values (accessible via {custom_<id>} or {col_<id>})
      const customObj = r.custom && typeof r.custom === 'object' ? r.custom : {};
      for (const col of tpl.planLayout || []) {
        if (!col.builtin) {
          const val = stripInlineMarkup(customObj[col.key] || '');
          rowData[col.key] = val;
          rowData['col_' + col.key] = val;
        }
      }
      for (const [k, v] of Object.entries(customObj)) {
        if (!Object.hasOwn(rowData, k)) rowData[k] = stripInlineMarkup(v || '');
      }
      return rowData;
    }),
    clos: clos.map((c, i) => ({
      clo_no: `CLO ${i + 1}`,
      clo_level: c.level || '',
      clo_title: c.title || '',
      clo_statement: c.statement || '',
      clo_tags: cloTagsText(c),
    })),
    reqs: reqs.map((r, i) => ({
      req_no: `${i + 1}.`,
      req_text: r,
    })),
    grading: gradingRows.map((r, i) => ({
      grade_no: `${i + 1}.`,
      grade_label: r.label || '',
      grade_items: String(r.items || '').trim(),
      grade_pct: `${Number(r.pct) || 0}%`,
    })),
  };

  return { scalars, loops };
}

function replacePlaceholdersInXml(xml, values) {
  return xml.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key) => {
    if (!Object.hasOwn(values, key)) return match;
    return textToWordXml(values[key]);
  });
}

function applyLoopsToXml(xml, loops) {
  let out = xml;
  for (const [loopName, items] of Object.entries(loops)) {
    const openMarker = `{#${loopName}}`;
    const closeMarker = `{/${loopName}}`;
    if (!out.includes(openMarker) || !out.includes(closeMarker)) continue;

    // 1) Table-row loop: a <w:tr> containing both {#name} and {/name}
    out = out.replace(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g, (rowXml) => {
      if (!rowXml.includes(openMarker) || !rowXml.includes(closeMarker)) return rowXml;
      const cleanRow = rowXml.split(openMarker).join('').split(closeMarker).join('');
      if (!items.length) {
        return cleanRow.replace(/\{[A-Za-z0-9_]+\}/g, '');
      }
      return items.map((item) => replacePlaceholdersInXml(cleanRow, item)).join('');
    });

    // 2) Inline / paragraph loop fallback: {#name}...{/name}
    const inlineRe = new RegExp(`\\{#${loopName}\\}([\\s\\S]*?)\\{\\/${loopName}\\}`, 'g');
    out = out.replace(inlineRe, (_, inner) => {
      if (!items.length) return '';
      return items.map((item) => replacePlaceholdersInXml(inner, item)).join('');
    });
  }
  return out;
}

function inspectDocxTemplate(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    return { ok: false, status: 400, error: 'Choose a Microsoft Word (.docx) template file.' };
  }
  if (buffer.length > MAX_DOCX_BYTES) {
    return { ok: false, status: 413, error: 'Word template file must be 10 MB or smaller.' };
  }
  let entries;
  try {
    entries = parseZip(buffer);
  } catch (err) {
    return { ok: false, status: 400, error: err.message || 'Upload a valid Microsoft Word (.docx) file.' };
  }
  const hasDocXml = entries.some((e) => e.name === 'word/document.xml');
  if (!hasDocXml) {
    return { ok: false, status: 400, error: 'Invalid .docx file: missing word/document.xml.' };
  }

  const detectedSet = new Set();
  for (const entry of entries) {
    if (!/^word\/(document|header\d*|footer\d*)\.xml$/i.test(entry.name)) continue;
    const coalesced = coalesceParagraphTags(entry.data.toString('utf8'));
    const re = /\{([#/]?[A-Za-z0-9_]+)\}/g;
    let m;
    while ((m = re.exec(coalesced)) !== null) {
      detectedSet.add(m[1]);
    }
  }
  const detectedTags = [...detectedSet];
  const hasPlanLoop = detectedSet.has('#plan') && detectedSet.has('/plan');
  return { ok: true, detectedTags, hasPlanLoop };
}

function renderDocxTemplate(templateBuffer, content = {}, fallback = {}, activeTemplate = null) {
  const entries = parseZip(templateBuffer);
  const { scalars, loops } = buildMergeContext(content, fallback, activeTemplate);

  const mergedEntries = entries.map((entry) => {
    if (!/^word\/(document|header\d*|footer\d*)\.xml$/i.test(entry.name)) return entry;
    let xml = coalesceParagraphTags(entry.data.toString('utf8'));
    xml = applyLoopsToXml(xml, loops);
    xml = replacePlaceholdersInXml(xml, scalars);
    return { name: entry.name, data: Buffer.from(xml, 'utf8') };
  });

  return buildZip(mergedEntries);
}

// Build a clean starter Microsoft Word (.docx) template pre-populated with placeholder tags matching
// the active institutional template (including any custom Learning Plan columns and sign-off columns).
function buildStarterDocx(activeTemplate = null) {
  const tpl = normalizeSyllabusTemplate(activeTemplate);
  const H = tpl.header;
  const S = tpl.sections;
  const OT = tpl.outcomesTable;
  const SG = tpl.signoff;
  const RV = tpl.revision;
  const ST = tpl.style;
  const DOC = tpl.document;

  const isPortrait = DOC.orientation === 'portrait';
  const pgW = isPortrait ? 12240 : 15840;
  const pgH = isPortrait ? 15840 : 12240;
  const pageW = pgW - 1440;
  const font = ST.bodyFont || 'Arial';
  const borderColor = (ST.borderColor || '#222222').replace('#', '');
  const borderVal = ST.borderStyle === 'none' || ST.borderWidth === 0 ? 'none' : ST.borderStyle;
  const borderSz = Math.max(4, (ST.borderWidth || 1) * 4);
  const headerFill = (ST.headerFill || '').replace('#', '');
  const stripFill = (ST.stripColor || '#DBE5F1').replace('#', '');

  const run = (text, { bold = false, italic = false, size = 20, f = font } = {}) =>
    `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>${bold ? '<w:b/>' : ''}${italic ? '<w:i/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r>`;
  const para = (runs, { align = '', spaceBefore = 0, spaceAfter = 60 } = {}) =>
    `<w:p><w:pPr>${align ? `<w:jc w:val="${align}"/>` : ''}<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}"/></w:pPr>${Array.isArray(runs) ? runs.join('') : runs}</w:p>`;
  const cell = (xml, width, { fill = '' } = {}) =>
    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}<w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>${xml}</w:tc>`;
  const table = (rows, widths) => {
    const bTag = borderVal === 'none'
      ? '<w:top w:val="none"/><w:bottom w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
      : `<w:top w:val="${borderVal}" w:sz="${borderSz}" w:space="0" w:color="${borderColor}"/><w:bottom w:val="${borderVal}" w:sz="${borderSz}" w:space="0" w:color="${borderColor}"/><w:left w:val="${borderVal}" w:sz="${borderSz}" w:space="0" w:color="${borderColor}"/><w:right w:val="${borderVal}" w:sz="${borderSz}" w:space="0" w:color="${borderColor}"/><w:insideH w:val="${borderVal}" w:sz="${borderSz}" w:space="0" w:color="${borderColor}"/><w:insideV w:val="${borderVal}" w:sz="${borderSz}" w:space="0" w:color="${borderColor}"/>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${pageW}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${bTag}</w:tblBorders></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`;
  };

  const visibleCols = (tpl.planLayout || []).filter((c) => c.visible !== false);
  const weightSum = visibleCols.reduce((s, c) => s + (Number(c.width) || 14), 0) || 100;
  const planWidths = visibleCols.map((c) => Math.round(((Number(c.width) || 14) / weightSum) * pageW));
  if (planWidths.length) planWidths[planWidths.length - 1] += pageW - planWidths.reduce((a, b) => a + b, 0);

  const planPlaceholder = (col, idx, total) => {
    const tagMap = { schedule: '{week}', ilo: '{ilos}', contents: '{contents}', activities: '{activities}', tasks: '{tasks}', values: '{values}' };
    const core = tagMap[col.key] || `{${col.key}}`;
    return `${idx === 0 ? '{#plan}' : ''}${core}${idx === total - 1 ? '{/plan}' : ''}`;
  };

  const signCols = SG.columns && SG.columns.length ? SG.columns : [];
  const sigW = Math.round(pageW / Math.max(1, signCols.length));
  const sigWidths = signCols.map((_, i) => (i === signCols.length - 1 ? pageW - sigW * (signCols.length - 1) : sigW));
  const slotTagPair = (slot) => {
    switch (slot.role) {
      case 'faculty': return ['{prepared_by}', '{prepared_date}'];
      case 'dean': return ['{sign_dean_name}', '{sign_dean_date}'];
      case 'asst_vpaa': return ['{sign_asst_vpaa_name}', '{sign_asst_vpaa_date}'];
      case 'lic_director': return ['{sign_lic_director_name}', '{sign_lic_director_date}'];
      case 'vpaa': return ['{sign_vpaa_name}', '{sign_vpaa_date}'];
      default: return [slot.defaultName || '__________________________', 'Date'];
    }
  };

  const vmW = [Math.round(pageW * 0.4), pageW - Math.round(pageW * 0.4)];
  const outW = [Math.round(pageW * 0.22), Math.round(pageW * 0.36), pageW - Math.round(pageW * 0.22) - Math.round(pageW * 0.36)];
  const revW = [Math.round(pageW / 2), pageW - Math.round(pageW / 2)];

  const body = [
    para(run('{institution_name}', { italic: true, size: 32, f: 'Monotype Corsiva' }), { align: 'center', spaceAfter: 20 }),
    ...(H.institutionFormerName ? [para(run('{institution_former_name}', { italic: true, size: 22, f: 'Monotype Corsiva' }), { align: 'center', spaceAfter: 20 })] : []),
    ...(H.institutionAddress ? [para(run('{institution_address}', { italic: true, size: 22, f: 'Monotype Corsiva' }), { align: 'center', spaceAfter: 60 })] : []),
    para(run(`${H.schoolYearPrefix} {school_year}`, { bold: true, size: 20 }), { align: 'center', spaceAfter: 60 }),
    para(run('{college_name}', { bold: true, size: 20 }), { align: 'center', spaceAfter: 160 }),
    para([run(`I. ${S.code}: `, { bold: true }), run('{course_code}', { bold: true })]),
    para([run(`II. ${S.title}: `, { bold: true }), run('{course_title}', { bold: true })]),
    para(run(`III. ${S.description}:`, { bold: true })),
    para(run('{course_description}')),
    para([run(`IV. ${S.prereq}: `, { bold: true }), run('{prerequisite}')]),
    para([run(`V. ${S.credits}: `, { bold: true }), run('{credit_units}')]),
    para(run(`VI. ${S.clos}:`, { bold: true }), { spaceBefore: 100 }),
    table([
      `<w:tr>${cell(para(run(OT.vision, { bold: true }), { align: 'center', spaceAfter: 0 }), vmW[0], { fill: headerFill })}${cell(para(run(OT.mission, { bold: true }), { align: 'center', spaceAfter: 0 }), vmW[1], { fill: headerFill })}</w:tr>`,
      `<w:tr>${cell(para(run('{vision}'), { spaceAfter: 0 }), vmW[0])}${cell(para(run('{mission}'), { spaceAfter: 0 }), vmW[1])}</w:tr>`,
    ], vmW),
    para(run(''), { spaceAfter: 40 }),
    table([
      `<w:tr>${cell(para(run(OT.egas, { bold: true, size: 18 }), { align: 'center', spaceAfter: 0 }), outW[0], { fill: headerFill })}${cell(para(run(OT.pos, { bold: true, size: 18 }), { align: 'center', spaceAfter: 0 }), outW[1], { fill: headerFill })}${cell(para(run(OT.clos, { bold: true, size: 18 }), { align: 'center', spaceAfter: 0 }), outW[2], { fill: headerFill })}</w:tr>`,
      `<w:tr>${cell(para(run('{egas}', { size: 18 }), { spaceAfter: 0 }), outW[0])}${cell(para(run('{pos}', { size: 18 }), { spaceAfter: 0 }), outW[1])}${cell(para(run('{clos}', { size: 18 }), { spaceAfter: 0 }), outW[2])}</w:tr>`,
    ], outW),
    para(run(`VII. ${S.plan}:`, { bold: true }), { spaceBefore: 120 }),
    table([
      `<w:tr>${visibleCols.map((col, idx) => cell(para(run(col.label, { bold: true, size: 17 }), { align: 'center', spaceAfter: 0 }), planWidths[idx], { fill: headerFill })).join('')}</w:tr>`,
      `<w:tr>${visibleCols.map((col, idx) => cell(para(run(planPlaceholder(col, idx, visibleCols.length), { size: 18 }), { spaceAfter: 0 }), planWidths[idx])).join('')}</w:tr>`,
    ], planWidths),
    para(run(`VIII. ${S.reqs}:`, { bold: true }), { spaceBefore: 120 }),
    para(run('{requirements}')),
    para(run(`IX. ${S.refs}`, { bold: true }), { spaceBefore: 100 }),
    para(run('{references}')),
    para(run(`X. ${S.grading}:`, { bold: true }), { spaceBefore: 100 }),
    para(run('{grading_system}')),
    para(run(''), { spaceAfter: 60 }),
    table([
      ...(SG.showHeaderStrip
        ? [`<w:tr><w:tc><w:tcPr><w:tcW w:w="${pageW}" w:type="dxa"/><w:gridSpan w:val="${signCols.length}"/><w:shd w:val="clear" w:color="auto" w:fill="${stripFill}"/></w:tcPr>${para(run('', { size: 4 }), { spaceAfter: 0 })}</w:tc></w:tr>`]
        : []),
      `<w:tr>${signCols.map((col, idx) => {
        const parts = [];
        if (col.heading) parts.push(para(run(col.heading, { size: 19 }), { spaceAfter: 40 }));
        for (const slot of col.slots || []) {
          if (slot.subHeading) parts.push(para(run(slot.subHeading, { size: 19 }), { spaceBefore: 100, spaceAfter: 20 }));
          const [nameTag, dateTag] = slotTagPair(slot);
          parts.push(para(run(nameTag, { bold: true, size: 19 }), { align: 'center', spaceBefore: 240, spaceAfter: 0 }));
          parts.push(para(run(`${slot.title}${SG.dateSeparator}${dateTag}`, { size: 18 }), { align: 'center', spaceAfter: 60 }));
        }
        return cell(parts.join('') || para(run(''), { spaceAfter: 0 }), sigWidths[idx]);
      }).join('')}</w:tr>`,
    ], sigWidths),
    ...(RV.showBox ? [
      para(run(''), { spaceAfter: 20 }),
      table([
        `<w:tr>${cell(para(run(`${RV.revisionDateLabel} {revision_date}`, { size: 19 }), { spaceAfter: 40 }), revW[0])}${cell(para(run(RV.commentsLabel || '', { size: 19 }), { spaceAfter: 40 }), revW[1])}</w:tr>`,
        `<w:tr>${cell(para(run(`${RV.modificationsLabel}\n{modifications}`, { size: 17 }), { spaceAfter: 40 }), revW[0])}${cell(para(run(''), { spaceAfter: 0 }), revW[1])}</w:tr>`,
      ], revW),
    ] : []),
    para(run('{form_code}', { bold: true, size: 18, f: 'Calibri' }), { spaceBefore: 200, spaceAfter: 0 }),
  ];

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body.join('\n    ')}
    <w:sectPr><w:pgSz w:w="${pgW}" w:h="${pgH}" w:orient="${DOC.orientation}"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr>
  </w:body>
</w:document>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>`;

  return buildZip([
    { name: '[Content_Types].xml', data: Buffer.from(contentTypes, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(rootRels, 'utf8') },
    { name: 'word/_rels/document.xml.rels', data: Buffer.from(docRels, 'utf8') },
    { name: 'word/document.xml', data: Buffer.from(documentXml, 'utf8') },
  ]);
}

module.exports = {
  MAX_DOCX_BYTES,
  KNOWN_SCALAR_TAGS,
  KNOWN_LOOP_TAGS,
  parseZip,
  buildZip,
  coalesceParagraphTags,
  inspectDocxTemplate,
  renderDocxTemplate,
  buildStarterDocx,
};
