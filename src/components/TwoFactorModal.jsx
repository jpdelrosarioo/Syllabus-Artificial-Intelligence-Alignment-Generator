import { useEffect, useRef, useState } from 'react';
import GeistModal from './GeistModal';
import StableButton from './StableButton';
import { Icon } from './ui';
import { tr } from '../i18n/index.js';
import './TwoFactorModal.css';

const EMPTY_DIGITS = ['', '', '', '', '', ''];

export default function TwoFactorModal({ email, busy, error, onClearError, onVerify, onClose }) {
  const [useBackup, setUseBackup] = useState(false);
  const [digits, setDigits] = useState(EMPTY_DIGITS);
  const [backupCode, setBackupCode] = useState('');
  const boxRefs = useRef([]);
  const backupRef = useRef(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (useBackup) backupRef.current?.focus();
      else boxRefs.current[0]?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [useBackup]);

  const submitCode = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean || busy) return;
    onVerify(clean);
  };

  const handleDigitChange = (index, rawVal) => {
    const onlyDigits = String(rawVal || '').replace(/\D/g, '');
    if (onClearError) onClearError();
    if (!onlyDigits) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }
    const next = [...digits];
    let cursor = index;
    for (const ch of onlyDigits) {
      if (cursor > 5) break;
      next[cursor] = ch;
      cursor += 1;
    }
    setDigits(next);
    if (cursor <= 5) {
      boxRefs.current[cursor]?.focus();
    } else {
      boxRefs.current[5]?.focus();
      const joined = next.join('');
      if (joined.length === 6) submitCode(joined);
    }
  };

  const handleDigitKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        e.preventDefault();
        if (onClearError) onClearError();
        setDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        e.preventDefault();
        if (onClearError) onClearError();
        setDigits((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
        boxRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      boxRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      boxRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    if (onClearError) onClearError();
    const next = [...EMPTY_DIGITS];
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setDigits(next);
    boxRefs.current[Math.min(pasted.length, 5)]?.focus();
    if (pasted.length === 6) submitCode(pasted);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (useBackup) submitCode(backupCode);
    else submitCode(digits.join(''));
  };

  const toggleMode = () => {
    if (onClearError) onClearError();
    setDigits(EMPTY_DIGITS);
    setBackupCode('');
    setUseBackup((v) => !v);
  };

  const ready = useBackup ? backupCode.trim().length >= 8 : digits.every((d) => d.length === 1);

  return (
    <GeistModal
      onClose={() => { if (!busy) onClose(); }}
      ariaLabel="Enter confirmation code"
      className="tfa-modal"
    >
      <form onSubmit={handleFormSubmit} noValidate>
        <GeistModal.Body className="tfa-modal-body">
          <div className="tfa-top-bar">
            <button
              type="button"
              className="tfa-circle-btn"
              aria-label="Back to sign in"
              disabled={busy}
              onClick={useBackup ? toggleMode : onClose}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              className="tfa-circle-btn"
              aria-label="Close"
              disabled={busy}
              onClick={onClose}
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          <div className="tfa-hero-icon" aria-hidden="true">
            <Icon name="shieldCheck" size={28} />
          </div>

          <h2 className="tfa-modal-title">
            {useBackup ? 'Enter backup code' : 'Enter confirmation code'}
          </h2>
          <p className="tfa-modal-sub">
            {useBackup ? (
              <>Enter one of your 8-character backup codes for <strong>{email}</strong>.</>
            ) : (
              <>Open your authenticator app for <strong>{email}</strong> and enter your 6-digit code below.</>
            )}
          </p>

          {!useBackup ? (
            <div className="otp-boxes" role="group" aria-label="6-digit authenticator code" onPaste={handlePaste}>
              {digits.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => { boxRefs.current[i] = el; }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  className={`otp-box${digit ? ' is-filled' : ''}${error ? ' is-error' : ''}`}
                  value={digit}
                  disabled={busy}
                  aria-label={`Digit ${i + 1}`}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => handleDigitChange(i, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(i, e)}
                />
              ))}
            </div>
          ) : (
            <div className="tfa-backup-wrap">
              <input
                ref={backupRef}
                type="text"
                className={`tfa-backup-input${error ? ' is-error' : ''}`}
                value={backupCode}
                disabled={busy}
                onChange={(e) => { setBackupCode(e.target.value.toUpperCase()); if (onClearError) onClearError(); }}
                placeholder="XXXX-XXXX"
                autoComplete="off"
                aria-label="Backup code"
              />
            </div>
          )}

          {busy && <div className="tfa-status" role="status">Verifying code…</div>}
          {error && <div className="form-error tfa-modal-error" role="alert">{tr(error)}</div>}

          {useBackup && (
            <div className="tfa-modal-cta">
              <StableButton type="submit" className="btn primary wide" disabled={busy || !ready}>
                {busy ? 'Verifying…' : 'Verify backup code'}
              </StableButton>
            </div>
          )}

          <div className="tfa-modal-foot">
            <span>{useBackup ? 'Have your authenticator app?' : "Can't access your app?"}</span>
            <button type="button" className="link-btn" disabled={busy} onClick={toggleMode}>
              {useBackup ? 'Use 6-digit code' : 'Use a backup code'}
            </button>
          </div>

          <div className="tfa-protected" aria-hidden="true">
            <span>Protected by</span>
            <strong>SyllBase</strong>
          </div>
        </GeistModal.Body>
      </form>
    </GeistModal>
  );
}
