import { useState } from 'react';
import { isCloTag, renderMarkup, gradeSubItems, finalRatingFraction, formulaBody, printedRefGroups } from '../../lib/syllabusModel';
import { splitApa7Segments } from '../../lib/apaFormat';
import { CURRENT_SCHOOL_YEAR } from '../../lib/schoolYear';
import { phDate } from '../../lib/phTime';
import { API_ORIGIN } from '../../lib/api';
import {
  normalizeSyllabusTemplate,
  proportionalWidths,
  templateLogoSrc,
  useSyllabusTemplate,
  visiblePlanColumns,
} from '../../lib/syllabusTemplate';

const html = (t) => ({ __html: renderMarkup(t) });

const cssBorderStyle = (style) => (style === 'single' ? 'solid' : style);

// The finished form, read-only, laid out like the institutional form. All free text is escaped before the
// light markup (bullets, bold) is applied. Reads its letterhead, section headings, dynamic Learning Plan columns,
// sign-off column layout, border styling, revision box, and form code from the active VPAA syllabus template,
// or an explicit `template` prop when previewing unsaved edits in the template editor.
export default function FormPaper({ d, model, preparedBy, signoffs = null, template = null }) {
  const liveTemplate = useSyllabusTemplate();
  const tpl = template ? normalizeSyllabusTemplate(template) : liveTemplate;
  const H = tpl.header;
  const S = tpl.sections;
  const OT = tpl.outcomesTable;
  const RG = tpl.refGroups;
  const GR = tpl.grading;
  const SG = tpl.signoff;
  const RV = tpl.revision;
  const ST = tpl.style;
  const DOC = tpl.document;

  const selected = model.outcomesReady(d);
  const I = selected ? model.institutionFor(d) : { vision: '', mission: { lead: '', items: [] } };
  const egas = selected ? model.egaList(d) : []; // this program's own EGAs
  const pos = selected ? model.poList(d) : [];
  const f = model.formulas(d);
  const frac = finalRatingFraction(d);

  const planCols = visiblePlanColumns(tpl);
  const planPcts = proportionalWidths(planCols, 100);
  const signCols = SG.columns && SG.columns.length ? SG.columns : [];

  const resolveSlot = (slot) => {
    if (slot.role === 'faculty') {
      return {
        name: preparedBy || '',
        title: slot.title,
        at: signoffs && signoffs.submitted ? signoffs.submitted.at : null,
        signatureUrl: signoffs && signoffs.submitted ? (signoffs.submitted.signatureUrl || null) : null,
      };
    }
    if (slot.role === 'vpaa') {
      return {
        name: signoffs && signoffs.approved ? signoffs.approved.by : '',
        title: slot.title,
        at: signoffs && signoffs.approved ? signoffs.approved.at : null,
        signatureUrl: signoffs && signoffs.approved ? (signoffs.approved.signatureUrl || null) : null,
      };
    }
    if (slot.role === 'dean' || slot.role === 'asst_vpaa' || slot.role === 'lic_director') {
      const st = signoffs && signoffs.stages && signoffs.stages[slot.role];
      return st && st.cleared
        ? { name: st.by, title: slot.title, at: st.at, signatureUrl: st.signatureUrl || null }
        : { name: '', title: slot.title, at: null, signatureUrl: null };
    }
    return { name: slot.defaultName || '', title: slot.title, at: null, signatureUrl: null };
  };

  const cloTags = (c) => { const e = c.egas.join('&'); const po = c.pos.join(', '); return (e ? '[EGA ' + e + '] ' : '') + (po ? '[PO ' + po + ']' : ''); };
  const iloTags = (il) => il.tags.filter(isCloTag).map((t) => '[CLO' + model.tagInfo(d, t).no + ']').join(' '); // an ILO prints its CLO only
  const schoolYear = (d.meta && d.meta.academicYear) || CURRENT_SCHOOL_YEAR.label;

  const borderDecl = ST.borderStyle === 'none' || ST.borderWidth === 0
    ? '0 none transparent'
    : `${ST.borderStyle === 'double' ? Math.max(3, ST.borderWidth + 2) : ST.borderWidth}px ${cssBorderStyle(ST.borderStyle)} ${ST.borderColor}`;
  const paperVars = {
    '--paper-border': borderDecl,
    '--paper-th-bg': ST.headerFill || 'transparent',
    '--paper-strip-bg': ST.stripColor || '#DBE5F1',
    '--paper-font': `${ST.bodyFont}, Helvetica, "Liberation Sans", sans-serif`,
  };

  const leftLogoSrc = H.showLeftLogo ? templateLogoSrc(tpl, 'left') : null;
  const rightLogoSrc = H.showRightLogo ? templateLogoSrc(tpl, 'right') : null;
  const isApiOriginUrl = (u) => Boolean(API_ORIGIN && typeof u === 'string' && u.startsWith(API_ORIGIN));

  return (
    <div className="paper" style={paperVars}>
      <div className="paper-head">
        {H.showLeftLogo
          ? <img className="paper-logo" src={leftLogoSrc} crossOrigin={isApiOriginUrl(leftLogoSrc) ? 'use-credentials' : undefined} alt="Institution logo" />
          : <span className="paper-logo" aria-hidden="true" />}
        <div className="c paper-letterhead">
          <span className="name">{H.institutionName}</span>
          {H.institutionFormerName && <><br />{H.institutionFormerName}</>}
          {H.institutionAddress && <><br />{H.institutionAddress}</>}
        </div>
        {H.showRightLogo
          ? <img className="paper-logo paper-logo-wide" src={rightLogoSrc} crossOrigin={isApiOriginUrl(rightLogoSrc) ? 'use-credentials' : undefined} alt="Certification logo" />
          : <span className="paper-logo paper-logo-wide" aria-hidden="true" />}
      </div>
      <div className="c" style={{ marginTop: 6 }}><b>{H.schoolYearPrefix + ' ' + schoolYear}</b></div>
      <div className="c" style={{ margin: '10px 0 14px' }}><b>{H.collegeName.toUpperCase()}</b></div>
      <div className="kv2"><b>I.</b><b>{S.code}</b><span>:</span><b>{d.meta.code}</b></div>
      <div className="kv2"><b>II.</b><b>{S.title}</b><span>:</span><b>{d.meta.title}</b></div>
      <div className="kv2"><b>III.</b><b>{S.description}</b><span>:</span><span /></div>
      {d.description.filter((x) => x.t.trim()).map((x) => <p key={x.id} className="typed-text" style={{ margin: '4px 0 4px 34px', textAlign: 'justify' }}>{x.t}</p>)}
      <div className="kv2"><b>IV.</b><b>{S.prereq}</b><span>:</span><span>{d.meta.prereq}</span></div>
      <div className="kv2"><b>V.</b><b>{S.credits}</b><span>:</span><span>{d.meta.lecture + ' units lecture / ' + d.meta.lab + ' unit laboratory'}</span></div>
      <div className="kv2"><b>VI.</b><b>{S.clos + ':'}</b><span /><span /></div>
      <table><tbody>
        <tr><th style={{ width: '40%' }}>{OT.vision}</th><th>{OT.mission}</th></tr>
        <tr><td>{I.vision}</td><td>{I.mission.lead}<ul>{I.mission.items.map((t, k) => <li key={k}><i>{t}</i></li>)}</ul></td></tr>
      </tbody></table>
      <table><tbody>
        <tr><th style={{ width: '22%' }}>{OT.egas}</th><th style={{ width: '36%' }}>{OT.pos}</th><th>{OT.clos}</th></tr>
        <tr>
          <td>{egas.map((e) => <p key={e.no} style={{ margin: '0 0 6px' }}><b>{'EGA ' + e.no}</b>{': ' + e.name}</p>)}</td>
          <td>{pos.length ? pos.map((o) => <p key={o.no} style={{ margin: '0 0 4px' }}><b>{'PO ' + o.no + '.'}</b>{' ' + o.text + ' '}<b>{o.egas.map((g) => '[EGA ' + g + ']').join(' ')}</b></p>) : <span className="m">No program outcomes loaded.</span>}</td>
          <td>{d.clos.map((c, i) => <p key={c.id} style={{ margin: '0 0 8px' }}><b>{'CLO ' + (i + 1) + ' – ' + c.level + (c.title ? ' (' + c.title + ')' : '')}</b><br />{c.statement + ' '}<b>{cloTags(c)}</b></p>)}</td>
        </tr>
      </tbody></table>
      <div className="kv2"><b>VII.</b><b>{S.plan + ':'}</b><span /><span /></div>
      <table>
        <colgroup>
          {planCols.map((col, idx) => <col key={col.key} style={{ width: planPcts[idx] + '%' }} />)}
        </colgroup>
        <tbody>
          <tr>{planCols.map((col) => <th key={col.key}>{col.label}</th>)}</tr>
          {d.plan.map((r) => (
            <tr key={r.id}>
              {planCols.map((col) => {
                if (col.key === 'schedule') return <td key={col.key}>{'Week ' + r.week}</td>;
                if (col.key === 'ilo') {
                  return (
                    <td key={col.key}>
                      {r.kind === 'exam'
                        ? <div className="typed-text">{r.ilos[0] ? r.ilos[0].text : ''}</div>
                        : r.ilos.map((il, j) => <div key={il.id} className="typed-text" style={{ marginBottom: 4 }}><b>{'ILO' + (j + 1) + ': '}</b>{il.text + ' '}<b>{iloTags(il)}</b></div>)}
                    </td>
                  );
                }
                const cellVal = col.builtin ? r[col.key] : (r.custom && r.custom[col.key]);
                return <td key={col.key} dangerouslySetInnerHTML={html(cellVal)} />;
              })}
            </tr>
          ))}
          {/* VIII to X sit in bordered full-width rows joined to the bottom of the Learning Plan, as on the institutional form. */}
          <tr className="paper-sec"><td colSpan={planCols.length}>
            <div className="kv2"><b>VIII.</b><b>{S.reqs}</b><span>:</span><span /></div>
            <ol style={{ margin: '2px 0 6px 34px', paddingLeft: 18 }}>{d.reqs.filter((r) => r.t.trim()).map((r) => <li key={r.id}>{r.t}</li>)}</ol>
          </td></tr>
          <tr className="paper-sec"><td colSpan={planCols.length}>
            <div className="kv2"><b>IX.</b><b style={{ gridColumn: '2 / -1' }}>{S.refs}</b></div>
            {printedRefGroups(d.refs).map((g) => (
              <div key={g.key} style={{ margin: '0 0 6px 34px' }}>
                <b>{g.letter + '. ' + (RG[g.key] || g.title).toUpperCase()}</b>
                {g.items.map((t, k) => (
                  <div key={k} className="paper-ref">
                    {splitApa7Segments(t).map((seg, si) => (seg.italic ? <i key={si}>{seg.text}</i> : <span key={si}>{seg.text}</span>))}
                  </div>
                ))}
              </div>
            ))}
          </td></tr>
          <tr className="paper-sec"><td colSpan={planCols.length}>
            <div className="kv2"><b>X.</b><b>{S.grading}</b><span>:</span><span /></div>
            <table className="paper-grade"><tbody>
              {d.grading.rows.map((r, i) => (
                <tr key={r.id}>
                  <td>{(i + 1) + '.'}</td>
                  <td>{r.label}{gradeSubItems(r).map((s, k) => <div key={k}>{s}</div>)}</td>
                  <td>{(Number(r.pct) || 0) + '%'}</td>
                </tr>
              ))}
              <tr><td>{(d.grading.rows.length + 1) + '.'}</td><td>{GR.termGradeLabel}</td><td>{formulaBody(f.term, 'Term Grade')}</td></tr>
              <tr><td>{(d.grading.rows.length + 2) + '.'}</td><td>{GR.finalRatingLabel}</td><td>{frac
                ? <span className="paper-frac"><span>{frac.num}</span><span>{frac.den}</span></span>
                : formulaBody(f.final, 'Final Rating')}</td></tr>
            </tbody></table>
          </td></tr>
        </tbody>
      </table>
      {signCols.length > 0 && (
        <table className="paper-sign"><tbody>
          {SG.showHeaderStrip && <tr className="strip"><td colSpan={signCols.length} /></tr>}
          <tr>
            {signCols.map((col) => (
              <td key={col.id} style={{ width: `${(100 / signCols.length).toFixed(2)}%` }}>
                {col.heading && <div>{col.heading}</div>}
                {(col.slots || []).map((slot) => (
                  <div key={slot.id}>
                    {slot.subHeading && <div className="sub-label">{slot.subHeading}</div>}
                    <SignLine {...resolveSlot(slot)} separator={SG.dateSeparator} />
                  </div>
                ))}
              </td>
            ))}
          </tr>
        </tbody></table>
      )}
      {RV.showBox && (
        <table className="paper-rev"><tbody>
          <tr><td>{RV.revisionDateLabel + ' '}{signoffs && signoffs.approved && signoffs.approved.at ? phDate(signoffs.approved.at) : ''}</td><td /></tr>
          <tr>
            <td>
              <div>{RV.modificationsLabel}</div>
              <div className="list">{RV.modifications.map((m, idx) => <div key={idx}>{'__' + m}</div>)}</div>
            </td>
            <td>{RV.commentsLabel ? <div>{RV.commentsLabel}</div> : null}</td>
          </tr>
        </tbody></table>
      )}
      {DOC.showFormCodeInPreview && DOC.formCode && (
        <div className="paper-form-code" style={{ marginTop: 10, fontWeight: 700, fontSize: 11 }}>{DOC.formCode}</div>
      )}
    </div>
  );
}

// One signature line: optional e-signature image above the bold underlined name, and the title and date under it. With no name yet, a blank line to sign on.
function SignLine({ name, title, at = null, separator = ' - ', signatureUrl = null }) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = signatureUrl && signatureUrl.startsWith('/') ? `${API_ORIGIN}${signatureUrl}` : signatureUrl;
  const showSig = !!(name && src && !imgFailed);
  return (
    <div className={`sign${showSig ? ' has-sig' : ''}`}>
      {showSig && <img className="sign-img" src={src} crossOrigin="use-credentials" alt={name + ' signature'} onError={() => setImgFailed(true)} />}
      {name ? <b className="name">{name}</b> : <span className="name blank" aria-label={title + ' signature'} />}
      <div>{title + separator + (at ? phDate(at) : 'Date')}</div>
    </div>
  );
}
