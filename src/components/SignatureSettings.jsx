import { useEffect, useRef, useState } from 'react';
import StableButton from './StableButton';
import { Icon } from './ui';
import { API_ORIGIN, users as usersApi } from '../lib/api';
import { ROLE_LABELS } from '../lib/roles';
import { t } from '../i18n/index.js';

const INK_COLORS = [
  ['#111827', 'sig.inkBlack'],
  ['#0B2D8F', 'sig.inkNavy'],
];

const resolveUrl = (url) => (url && url.startsWith('/') ? `${API_ORIGIN}${url}` : url);

// Personal E-Signature card for every staff account (Faculty, Dean/Admin, Asst. VPAA, LIC Director, VPAA).
// Supports drawing directly with mouse/touch/stylus or uploading a transparent PNG/JPEG signature image.
// Saved signature is automatically placed above the user's name whenever they submit, review, or approve a syllabus.
export default function SignatureSettings({ user, notify }) {
  const [signatureUrl, setSignatureUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('view'); // 'view' | 'draw'
  const [ink, setInk] = useState('#111827');
  const [hasStroke, setHasStroke] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    usersApi.mySignature()
      .then((res) => { if (live) setSignatureUrl(res?.signatureUrl || null); })
      .catch(() => { if (live) setSignatureUrl(null); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user?.id]);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const onPointerDown = (e) => {
    if (busy) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    lastPtRef.current = pt;
    const ctx = canvasRef.current.getContext('2d');
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.5, 0, Math.PI * 2);
    ctx.fill();
    setHasStroke(true);
  };

  const onPointerMove = (e) => {
    if (!drawingRef.current || !lastPtRef.current) return;
    const pt = getPoint(e);
    const ctx = canvasRef.current.getContext('2d');
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const onPointerUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const saveDrawn = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke || busy) return;
    setBusy(true);
    setError('');
    try {
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read drawn signature.'))), 'image/png');
      });
      const file = new File([blob], 'signature.png', { type: 'image/png' });
      const res = await usersApi.uploadSignature(file);
      setSignatureUrl(res?.signatureUrl || null);
      setMode('view');
      setHasStroke(false);
      notify?.('E-signature saved. It will now appear automatically when you submit, review, or approve syllabi.');
    } catch (err) {
      setError(err.message || 'Could not save your signature.');
    } finally {
      setBusy(false);
    }
  };

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Signature image must be 2 MB or smaller.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await usersApi.uploadSignature(file);
      setSignatureUrl(res?.signatureUrl || null);
      setMode('view');
      notify?.('E-signature uploaded. It will now appear automatically when you submit, review, or approve syllabi.');
    } catch (err) {
      setError(err.message || 'Could not upload your signature.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy || !signatureUrl) return;
    setBusy(true);
    setError('');
    try {
      await usersApi.removeSignature();
      setSignatureUrl(null);
      notify?.('E-signature removed.');
    } catch (err) {
      setError(err.message || 'Could not remove your signature.');
    } finally {
      setBusy(false);
    }
  };

  const displayName = (user?.name || `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'YOUR NAME').toUpperCase();
  const roleTitle = ROLE_LABELS[user?.role] || 'Faculty';

  return (
    <section className="settings-card sig-settings" aria-busy={busy || loading}>
      <div className="sig-head">
        <div>
          <h3>{t('sig.title')}</h3>
          <p className="muted">
            {t('sig.desc')}
          </p>
        </div>
      </div>

      <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={pickFile} />

      {mode === 'draw' ? (
        <div className="sig-pad-wrap">
          <div className="sig-pad-bar">
            <span className="muted">{t('sig.padPrompt')}</span>
            <div className="sig-ink-row" role="radiogroup" aria-label={t('sig.inkColor')}>
              {INK_COLORS.map(([hex, labelKey]) => (
                <button
                  key={hex}
                  type="button"
                  role="radio"
                  aria-checked={ink === hex}
                  className={`sig-ink-btn${ink === hex ? ' on' : ''}`}
                  onClick={() => setInk(hex)}
                >
                  <i style={{ background: hex }} aria-hidden="true" />
                  <span>{t(labelKey)}</span>
                </button>
              ))}
            </div>
          </div>
          <canvas
            ref={canvasRef}
            width={600}
            height={180}
            className="sig-canvas"
            aria-label={t('sig.padLabel')}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
          <div className="sig-actions">
            <StableButton type="button" className="btn outline" disabled={busy || !hasStroke} onClick={clearCanvas}>{t('sig.clearPad')}</StableButton>
            <StableButton type="button" className="btn outline" disabled={busy} onClick={() => { setMode('view'); setHasStroke(false); setError(''); }}>{t('sig.cancel')}</StableButton>
            <StableButton type="button" className="btn primary" disabled={busy || !hasStroke} onClick={saveDrawn}>
              <Icon name="floppyDisk" size={15} />
              <span>{busy ? t('sig.saving') : t('sig.save')}</span>
            </StableButton>
          </div>
        </div>
      ) : (
        <div className="sig-preview-row">
          <div className="sig-preview-box">
            {loading ? (
              <span className="muted">{t('sig.loading')}</span>
            ) : signatureUrl ? (
              <img className="sig-preview-img" src={resolveUrl(signatureUrl)} alt={t('sig.savedAlt')} />
            ) : (
              <span className="sig-preview-empty">{t('sig.empty')}</span>
            )}
            <div className="sig-preview-line">
              <b>{displayName}</b>
              <span>{t('sig.roleDate', { role: roleTitle })}</span>
            </div>
          </div>
          <div className="sig-actions">
            <StableButton type="button" className="btn primary" disabled={busy || loading} onClick={() => { setError(''); setHasStroke(false); setMode('draw'); }}>
              <Icon name="pencilRuler" size={15} />
              <span>{signatureUrl ? t('sig.redraw') : t('sig.draw')}</span>
            </StableButton>
            <StableButton type="button" className="btn outline" disabled={busy || loading} onClick={() => fileRef.current?.click()}>
              <Icon name="uploadSimple" size={15} />
              <span>{t('sig.upload')}</span>
            </StableButton>
            {signatureUrl && (
              <StableButton type="button" className="btn outline" disabled={busy} onClick={remove}>
                <Icon name="trash" size={15} />
                <span>{t('sig.remove')}</span>
              </StableButton>
            )}
          </div>
        </div>
      )}

      {error && <div className="form-error" role="alert">{error}</div>}
    </section>
  );
}
