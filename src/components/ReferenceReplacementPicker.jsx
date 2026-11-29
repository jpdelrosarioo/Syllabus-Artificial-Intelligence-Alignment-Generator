import { useEffect, useState } from 'react';
import { syllabi as syllabiApi } from '../lib/api';
import { t } from '../i18n';

const REF_PATH = /^refs\.(books|program|online|electronics)\.items\[\d+\]\.t$/;

export function isReferencePath(path) {
  return REF_PATH.test(String(path || ''));
}

// Inline Open Library / Crossref replacement picker for flagged references in "Needs your decision".
// Never invents a source: only real catalogue records from POST /api/syllabi/search-references are offered.
export default function ReferenceReplacementPicker({ path, originalValue, courseTitle, onApplyDraft, usedCitations }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(() => String(courseTitle || '').trim());
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    setQuery(String(courseTitle || '').trim());
    setResults(null);
    setApplied(false);
    setOpen(false);
  }, [courseTitle, path]);

  if (!onApplyDraft || !isReferencePath(path) || typeof originalValue !== 'string') return null;
  const kind = path.startsWith('refs.books.') ? 'books' : path.startsWith('refs.online.') ? 'articles' : 'all';

  const search = async (qOverride) => {
    const q = String(qOverride ?? query).trim();
    if (q.length < 2 || loading) return;
    setLoading(true); setError('');
    try {
      const res = await syllabiApi.searchReferences(q, { kind });
      setResults([...(res?.books || []), ...(res?.articles || [])]);
    } catch (e) {
      setError(e?.message || t('refs.finder.failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleOpen = () => {
    setOpen(true);
    if (!results && query.trim().length >= 2) search(query);
  };

  const applyCitation = async (citation) => {
    setError('');
    try {
      await onApplyDraft({ path, replacement: citation, originalValue });
      if (usedCitations && citation) usedCitations.add(citation.trim().toLowerCase());
      setApplied(true);
      setOpen(false);
    } catch (e) {
      const msg = e?.message?.startsWith('hybrid.') ? t(e.message) : e?.message;
      setError(msg || t('hybrid.applyFailed'));
    }
  };

  if (applied) {
    return <p className="hy-verify verified" role="status">{t('refs.replace.applied')}</p>;
  }

  return (
    <div className="ref-replace">
      {!open ? (
        <div className="ref-replace-actions">
          <button type="button" className="btn outline ref-finder-add" onClick={handleOpen}>
            {t('refs.replace.find')}
          </button>
          <button type="button" className="btn outline ref-finder-add" onClick={() => applyCitation('')}>
            {t('refs.replace.remove')}
          </button>
        </div>
      ) : (
        <div className="ref-finder ref-finder-inline">
          <div className="ref-finder-bar">
            <input
              type="text"
              className="ref-finder-in"
              value={query}
              maxLength={200}
              placeholder={t('refs.finder.placeholder')}
              aria-label={t('refs.replace.find')}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } }}
            />
            <button type="button" className="btn outline" disabled={loading || query.trim().length < 2} onClick={() => search()}>
              {loading ? t('refs.finder.searching') : t('refs.finder.search')}
            </button>
          </div>
          {error && <p className="hy-err" role="alert">{error}</p>}
          {results && results.length === 0 && <p className="hint">{t('refs.finder.empty')}</p>}
          {results && results.length > 0 && (
            <div className="ref-finder-res">
              {results.map((item, idx) => {
                const alreadyUsed = !!(usedCitations && usedCitations.has(item.citation.trim().toLowerCase()));
                return (
                  <div className="ref-finder-row" key={idx}>
                    <span>{item.citation}</span>
                    <button type="button" className="btn primary ref-finder-add" disabled={alreadyUsed} onClick={() => applyCitation(item.citation)}>
                      {alreadyUsed ? t('refs.finder.added') : t('refs.replace.use')}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
