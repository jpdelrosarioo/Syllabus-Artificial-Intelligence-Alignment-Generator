import { useEffect, useState } from 'react';
import StableButton from './StableButton';
import { Icon } from './ui';
import { auth } from '../lib/api';
import { tr } from '../i18n/index.js';

export default function TwoFactorSettings({ user, notify }) {
  const [status, setStatus] = useState(null);
  const [setup, setSetup] = useState(null); // { secret, qrDataUrl }
  const [code, setCode] = useState('');
  const [backupCodes, setBackupCodes] = useState(null);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disableSecret, setDisableSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadStatus = async () => {
    try {
      const s = await auth.twoFactorStatus();
      setStatus(s);
    } catch {
      setStatus({ supported: false, enabled: false, backupCodesRemaining: 0 });
    }
  };

  useEffect(() => { loadStatus(); }, [user?.id]);

  if (!status || !status.supported) return null;

  const isHighPriv = user?.role === 'admin' || user?.role === 'vpaa';

  const startSetup = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await auth.twoFactorSetup();
      setSetup(res);
      setCode('');
      setBackupCodes(null);
    } catch (err) {
      setError(err.message || 'Could not start two-factor setup.');
    } finally {
      setBusy(false);
    }
  };

  const confirmEnable = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await auth.twoFactorEnable(code.trim());
      setSetup(null);
      setCode('');
      setBackupCodes(res.backupCodes || []);
      await loadStatus();
      if (notify) notify('Two-factor authentication is now enabled.');
    } catch (err) {
      setError(err.message || 'Could not enable two-factor authentication.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDisable = async (e) => {
    e.preventDefault();
    const val = disableSecret.trim();
    if (!val) {
      setError('Enter your current password or a 6-digit authenticator code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = /^\d{6}$/.test(val) || /^[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(val)
        ? { code: val }
        : { password: val };
      await auth.twoFactorDisable(payload);
      setDisableOpen(false);
      setDisableSecret('');
      setBackupCodes(null);
      await loadStatus();
      if (notify) notify('Two-factor authentication was disabled.');
    } catch (err) {
      setError(err.message || 'Could not disable two-factor authentication.');
    } finally {
      setBusy(false);
    }
  };

  const copyBackupCodes = async () => {
    if (!backupCodes || !backupCodes.length) return;
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'));
      if (notify) notify('Backup codes copied to clipboard.');
    } catch {
      if (notify) notify('Select and copy the backup codes above.');
    }
  };

  return (
    <section className="settings-card tfa-card">
      <div className="tfa-head">
        <div>
          <h3>{tr('Two-Factor Authentication (Authenticator App)')}</h3>
          <p className="muted">
            {status.enabled
              ? `Active — a 6-digit authenticator code is required whenever you sign in with a password. (${status.backupCodesRemaining} backup code${status.backupCodesRemaining === 1 ? '' : 's'} remaining)`
              : isHighPriv
                ? 'Recommended for Admin & VPAA accounts. Protect your account with Google Authenticator, Microsoft Authenticator, or Authy.'
                : 'Add an extra layer of security using Google Authenticator, Microsoft Authenticator, or Authy.'}
          </p>
        </div>
        <span className={`badge ${status.enabled ? 'green' : 'gold'}`}>
          {status.enabled ? 'Enabled' : isHighPriv ? 'Recommended' : 'Off'}
        </span>
      </div>

      {backupCodes && backupCodes.length > 0 && (
        <div className="tfa-backups">
          <div className="tfa-backups-head">
            <strong>Save your one-time backup codes</strong>
            <StableButton type="button" className="btn outline" onClick={copyBackupCodes}>Copy codes</StableButton>
          </div>
          <p className="muted">Each code can be used once if you lose access to your authenticator app. They will not be shown again.</p>
          <div className="tfa-code-grid">
            {backupCodes.map((c) => <code key={c}>{c}</code>)}
          </div>
        </div>
      )}

      {!status.enabled && !setup && (
        <div className="tfa-actions">
          <StableButton type="button" className="btn primary" disabled={busy} onClick={startSetup}>
            <Icon name="shieldCheck" size={16} />
            <span>{busy ? 'Preparing…' : 'Set up Authenticator App'}</span>
          </StableButton>
        </div>
      )}

      {!status.enabled && setup && (
        <form className="tfa-setup" onSubmit={confirmEnable}>
          <div className="tfa-setup-grid">
            <img className="tfa-qr" src={setup.qrDataUrl} alt="Authenticator QR code" width="180" height="180" />
            <div className="tfa-setup-steps">
              <p><strong>1. Scan this QR code</strong> with Google Authenticator, Microsoft Authenticator, or Authy.</p>
              <p className="muted">Or enter this setup key manually:</p>
              <code className="tfa-secret">{setup.secret}</code>
              <p style={{ marginTop: 10 }}><strong>2. Enter the 6-digit code</strong> shown in your app:</p>
              <div className="tfa-verify-row">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="user-input student-code-input"
                  value={code}
                  disabled={busy}
                  onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                  placeholder="000000"
                  autoComplete="one-time-code"
                  aria-label="6-digit authenticator code"
                />
                <StableButton type="submit" className="btn primary" disabled={busy || code.length !== 6}>
                  {busy ? 'Verifying…' : 'Enable 2FA'}
                </StableButton>
                <StableButton type="button" className="btn outline" disabled={busy} onClick={() => { setSetup(null); setError(''); }}>
                  Cancel
                </StableButton>
              </div>
            </div>
          </div>
        </form>
      )}

      {status.enabled && !disableOpen && (
        <div className="tfa-actions">
          <StableButton type="button" className="btn outline" disabled={busy} onClick={() => { setDisableOpen(true); setError(''); }}>
            Disable 2FA
          </StableButton>
        </div>
      )}

      {status.enabled && disableOpen && (
        <form className="tfa-disable" onSubmit={confirmDisable}>
          <p className="muted">Enter your current password or a 6-digit authenticator code to turn off two-factor authentication:</p>
          <div className="tfa-verify-row">
            <input
              type="password"
              className="user-input"
              value={disableSecret}
              disabled={busy}
              onChange={(e) => { setDisableSecret(e.target.value); setError(''); }}
              placeholder="Current password or 6-digit code"
              autoComplete="current-password"
            />
            <StableButton type="submit" className="btn danger" disabled={busy || !disableSecret.trim()}>
              {busy ? 'Disabling…' : 'Confirm disable'}
            </StableButton>
            <StableButton type="button" className="btn outline" disabled={busy} onClick={() => { setDisableOpen(false); setDisableSecret(''); setError(''); }}>
              Cancel
            </StableButton>
          </div>
        </form>
      )}

      {error && <div className="form-error" role="alert">{tr(error)}</div>}
    </section>
  );
}
