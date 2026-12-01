import StableButton from '../components/StableButton';
import GeistModal from '../components/GeistModal';
import ConfirmModal from '../components/ConfirmModal';
import { tr } from "../i18n/index.js";
import { t as translateUI } from "../i18n/index.js";
import { useState, useEffect, useMemo } from 'react';
import { Avatar, Icon, PageHead } from '../components/ui';
import { users as usersApi } from '../lib/api';
import AssignmentsPanel from './AssignmentsPanel';
import { ROLE_LABELS, ROLE_ORDER, STAFF_ROLES, byRoleOrder } from '../lib/roles';
import Select from '../components/Select';

const ROLE_PERMISSIONS = {
  admin: 'Full access',
  faculty: 'Create + Submit',
  asst_vpaa: 'Check and review',
  lic_director: 'Check and review',
  vpaa: 'Review and approve',
  student: 'View approved syllabi',
};
// What to tell the admin when an email did not go out (the server sends a short reason, never anything secret).
const MAIL_PROBLEM = {
  not_configured: "Email isn't set up on the server yet: add the SMTP settings to server/.env and restart it.",
  auth: 'The mail server rejected the username or password in server/.env.',
  unreachable: 'The mail server could not be reached. Check SMTP_HOST and SMTP_PORT in server/.env.',
  failed: 'The email could not be sent. See the server log for the reason.',
};
const mailProblem = (reason) => MAIL_PROBLEM[reason] || MAIL_PROBLEM.failed;
const EMPTY_FORM = { email: '', firstName: '', lastName: '', role: 'faculty' };

const ROLE_GROUPS = [
  { role: 'vpaa', titleKey: 'users.group.vpaa', subKey: 'users.group.vpaaSub', accent: 'vpaa' },
  { role: 'asst_vpaa', titleKey: 'users.group.asst_vpaa', subKey: 'users.group.asst_vpaaSub', accent: 'asst' },
  { role: 'lic_director', titleKey: 'users.group.lic_director', subKey: 'users.group.lic_directorSub', accent: 'lic' },
  { role: 'admin', titleKey: 'users.group.admin', subKey: 'users.group.adminSub', accent: 'dean' },
  { role: 'faculty', titleKey: 'users.group.faculty', subKey: 'users.group.facultySub', accent: 'faculty' },
  { role: 'student', titleKey: 'users.group.student', subKey: 'users.group.studentSub', accent: 'student' },
];

export default function UsersRoles({ user, notify, onManageSubjects, onOwnershipTransferred }) { // user: the signed-in administrator, whose own row cannot be disabled or removed
  const [people, setPeople] = useState([]);
  const ordered = useMemo(() => [...people].sort(byRoleOrder), [people]); // VPAA, Asst. VPAA, LIC Director, administrator, faculty, students; then by name
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [resendingId, setResendingId] = useState(null);
  const [assigning, setAssigning] = useState(null); // the faculty member (or administrator: they write syllabi too) whose assignments are open
  const [transferTarget, setTransferTarget] = useState(null);
  const [transferEmail, setTransferEmail] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [roleFilter, setRoleFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState({});
  const [pending, setPending] = useState(null); // in-app confirmation for resend / disable / remove (replaces the browser's confirm() popup)

  const fetchUsers = async () => {
    try {
      const list = await usersApi.list();
      setPeople(list);
      return list;
    } catch {
      return null;
    }
  };

  useEffect(() => { fetchUsers(); }, []);

  const counts = useMemo(() => {
    const map = {};
    for (const p of people) map[p.role] = (map[p.role] || 0) + 1;
    return map;
  }, [people]);

  const trimmedQuery = query.trim().toLowerCase();
  const grouped = useMemo(() => {
    const known = new Set(ROLE_GROUPS.map(g => g.role));
    const matches = (p) => {
      if (!trimmedQuery) return true;
      const hay = `${p.firstName || ''} ${p.lastName || ''} ${p.email || ''}`.toLowerCase();
      return hay.includes(trimmedQuery);
    };
    const buckets = ROLE_GROUPS.map(g => ({
      ...g,
      members: ordered.filter(p => p.role === g.role && matches(p)),
    }));
    const extra = ordered.filter(p => !known.has(p.role) && matches(p));
    if (extra.length) buckets.push({ role: 'other', titleKey: 'users.group.other', subKey: null, accent: 'other', members: extra });
    return buckets.filter(g => {
      if (roleFilter !== 'all' && g.role !== roleFilter) return false;
      if (trimmedQuery && g.members.length === 0) return false;
      return true;
    });
  }, [ordered, roleFilter, trimmedQuery]);

  const toggleGroup = (role) => setCollapsed(prev => ({ ...prev, [role]: !prev[role] }));

  const ensureVisible = (created) => {
    if (!created) return;
    if (roleFilter !== 'all' && roleFilter !== created.role) setRoleFilter('all');
    setCollapsed(prev => (prev[created.role] ? { ...prev, [created.role]: false } : prev));
    if (trimmedQuery) {
      const hay = `${created.firstName || ''} ${created.lastName || ''} ${created.email || ''}`.toLowerCase();
      if (!hay.includes(trimmedQuery)) setQuery('');
    }
  };

  const addUser = async (e) => {
    e.preventDefault();
    if (saving) return;
    const submittedEmail = form.email.trim().toLowerCase();
    setSaving(true);
    try {
      const made = await usersApi.create(form);
      setPeople(prev => [
        {
          id: made.id,
          email: made.email,
          role: made.role,
          firstName: made.firstName,
          lastName: made.lastName,
          avatarUrl: made.avatarUrl ?? null,
          disabled: false,
          createdAt: made.createdAt || new Date().toISOString(),
        },
        ...prev.filter(p => p.id !== made.id),
      ]);
      ensureVisible(made);
      setForm(EMPTY_FORM);
      setShowForm(false);
      await fetchUsers();
      notify(made.emailSent
        ? translateUI("ui.user_created_their_username_and_a_temporary_password_were_sent_to_c6e730") + made.email + '.'
        : translateUI("ui.user_created_but_no_email_was_sent_161a02") + tr(mailProblem(made.emailReason)) + translateUI("ui.use_resend_credentials_once_it_works_7a3632"));
    } catch (err) {
      if (!err?.status || err.status === 409) {
        const latest = await fetchUsers();
        const created = !err?.status && Array.isArray(latest)
          ? latest.find(p => String(p.email || '').toLowerCase() === submittedEmail)
          : null;
        if (created) {
          ensureVisible(created);
          setForm(EMPTY_FORM);
          setShowForm(false);
          notify(translateUI("ui.user_created_but_no_email_was_sent_161a02") + tr(mailProblem('unreachable')) + translateUI("ui.use_resend_credentials_once_it_works_7a3632"));
          return;
        }
      }
      notify(translateUI("ui.failed_9500be") + err.message);
    }
    finally { setSaving(false); }
  };

  const resend = (p) => {
    if (resendingId === p.id) return;
    setPending({
      title: translateUI('users.resendTitle'),
      message: translateUI('users.confirmResend', { name: p.firstName + ' ' + p.lastName }),
      label: translateUI('users.resendConfirm'),
      tone: 'primary',
      onConfirm: () => doResend(p),
    });
  };
  const doResend = async (p) => {
    setResendingId(p.id);
    try {
      const r = await usersApi.resendCredentials(p.id);
      notify(r.emailSent ? translateUI("ui.new_credentials_sent_to_cca8dd") + r.email + '.' : translateUI("ui.nothing_was_changed_the_email_could_not_be_sent_3b7ba4") + tr(mailProblem(r.emailReason)));
    } catch (err) { notify(translateUI("ui.failed_9500be") + err.message); }
    finally { setResendingId(null); }
  };

  const toggleDisabled = (p) => {
    if (p.disabled) { doToggleDisabled(p); return; }
    setPending({
      title: translateUI('users.disableTitle'),
      message: translateUI('users.confirmDisable', { name: p.firstName + ' ' + p.lastName }),
      label: translateUI('users.disable'),
      onConfirm: () => doToggleDisabled(p),
    });
  };
  const doToggleDisabled = async (p) => {
    try {
      await (p.disabled ? usersApi.enable(p.id) : usersApi.disable(p.id));
      await fetchUsers();
      notify(translateUI(p.disabled ? 'users.enabledDone' : 'users.disabledDone'));
    } catch (err) { notify(translateUI("ui.failed_9500be") + err.message); }
  };
  const removeUser = (p) => {
    setPending({
      title: translateUI('users.removeTitle'),
      message: translateUI('users.confirmRemove', { name: p.firstName + ' ' + p.lastName }),
      label: translateUI("ui.remove_e96390"),
      onConfirm: () => doRemoveUser(p),
    });
  };
  const doRemoveUser = async (p) => {
    try {
      await usersApi.remove(p.id);
      await fetchUsers();
      notify(translateUI("ui.user_removed_f2fdb9"));
    } catch (err) { notify(translateUI("ui.failed_9500be") + err.message); }
  };

  const openTransfer = (p) => {
    setTransferTarget(p);
    setTransferEmail('');
  };

  const closeTransfer = () => {
    if (transferring) return;
    setTransferTarget(null);
    setTransferEmail('');
  };

  const confirmTransfer = async (e) => {
    e.preventDefault();
    if (!transferTarget || transferring) return;
    if (transferEmail.trim().toLowerCase() !== String(transferTarget.email || '').trim().toLowerCase()) return;
    setTransferring(true);
    try {
      const res = await usersApi.transferAdmin(transferTarget.id);
      const recipientName = `${transferTarget.firstName} ${transferTarget.lastName}`.trim();
      setTransferTarget(null);
      setTransferEmail('');
      notify(translateUI('users.transferAdminDone', { name: recipientName }));
      if (onOwnershipTransferred) onOwnershipTransferred(res.user);
    } catch (err) {
      notify(translateUI("ui.failed_9500be") + err.message);
    } finally {
      setTransferring(false);
    }
  };

  return (
    <>
      <PageHead title={translateUI("ui.users_roles_972dae")} subtitle={translateUI("ui.only_users_listed_here_can_sign_in_remove_a_user_to_revoke_their__f115b1")} actions={<StableButton className={showForm ? 'btn outline' : 'btn primary'} disabled={saving} onClick={() => setShowForm(!showForm)}>{showForm ? translateUI("ui.cancel_77dfd2") : translateUI("ui.pre_register_user_2fa046")}</StableButton>} />
      {showForm && (
        <form onSubmit={addUser} className="user-form-grid" aria-busy={saving}>
          <div className="user-field">
            <label htmlFor="user-first-name" className="user-label">{translateUI("ui.first_name_b6ea99")}</label>
            <input id="user-first-name" className="user-input" value={form.firstName} disabled={saving} onChange={e => setForm({ ...form, firstName: e.target.value })} placeholder={translateUI("ui.juan_c5652d")} required />
          </div>
          <div className="user-field">
            <label htmlFor="user-last-name" className="user-label">{translateUI("ui.last_name_863cb3")}</label>
            <input id="user-last-name" className="user-input" value={form.lastName} disabled={saving} onChange={e => setForm({ ...form, lastName: e.target.value })} placeholder={translateUI("ui.santos_cdb56f")} required />
          </div>
          <div className="user-field">
            <label htmlFor="user-email" className="user-label">{translateUI("ui.institutional_email_29be78")}</label>
            <input id="user-email" className="user-input" type="email" value={form.email} disabled={saving} onChange={e => setForm({ ...form, email: e.target.value })} placeholder={translateUI("ui.name_email_lcup_edu_ph_2475c2")} pattern=".+@email\.lcup\.edu\.ph" title={translateUI("ui.an_institutional_address_ending_in_email_lcup_edu_ph_6749cb")} required />
          </div>
          <div className="user-field">
            <label htmlFor="user-role" className="user-label">{translateUI("ui.role_c3f104")}</label>
            <Select id="user-role" className="user-input" value={form.role} disabled={saving} onChange={e => setForm({ ...form, role: e.target.value })}>{ROLE_ORDER.filter(r => STAFF_ROLES.includes(r) && r !== 'admin').map(r => <option key={r} value={r}>{tr(ROLE_LABELS[r])}</option>)}</Select>
          </div>
          <div className="user-form-foot">
            <p className="pw-note">{translateUI("ui.a_temporary_password_is_generated_and_emailed_to_the_user_with_th_9bb144")}</p>
            <StableButton className="btn primary user-save-btn" type="submit" disabled={saving}>{saving ? translateUI("ui.saving_56a228") : translateUI("ui.save_efc007")}</StableButton>
          </div>
        </form>
      )}
      <div className="ur-toolbar">
        <div className="ur-tabs" role="tablist" aria-label={translateUI("ui.role_c3f104")}>
          <button type="button" role="tab" aria-selected={roleFilter === 'all'} className={`ur-tab${roleFilter === 'all' ? ' active' : ''}`} onClick={() => setRoleFilter('all')}>
            <span>{translateUI('users.filter.all')}</span>
            <span className="ur-tab-count">{people.length}</span>
          </button>
          {ROLE_GROUPS.map(g => (
            <button key={g.role} type="button" role="tab" aria-selected={roleFilter === g.role} className={`ur-tab${roleFilter === g.role ? ' active' : ''}`} onClick={() => setRoleFilter(g.role)}>
              <span>{translateUI(g.titleKey)}</span>
              <span className="ur-tab-count">{counts[g.role] || 0}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          className="ur-search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={translateUI('users.filter.search')}
          aria-label={translateUI('users.filter.searchLabel')}
        />
      </div>

      {people.length === 0 ? (
        <div className="table-card"><div className="empty">{translateUI("ui.no_users_found_e611ef")}</div></div>
      ) : grouped.length === 0 ? (
        <div className="table-card"><div className="empty">{translateUI('users.filter.noMatches')}</div></div>
      ) : (
        <div className="ur-groups">
          {grouped.map(g => {
            const isCollapsed = !!collapsed[g.role];
            const permLabel = ROLE_PERMISSIONS[g.role] ? tr(ROLE_PERMISSIONS[g.role]) : translateUI("ui.unknown_bc7819");
            return (
              <section key={g.role} className={`ur-group${isCollapsed ? ' collapsed' : ''}`} aria-label={translateUI(g.titleKey)}>
                <header className="ur-group-head">
                  <div className="ur-group-title">
                    <span className={`ur-dot ur-dot-${g.accent}`} aria-hidden="true" />
                    <div className="ur-group-name">
                      <strong>{translateUI(g.titleKey)}</strong>
                      {g.subKey && <span className="ur-group-sub">{translateUI(g.subKey)}</span>}
                    </div>
                    <span className="ur-count">{g.members.length}</span>
                  </div>
                  <div className="ur-group-meta">
                    <span className="ur-perm-pill">{permLabel}</span>
                    <button
                      type="button"
                      className="ur-toggle"
                      aria-expanded={!isCollapsed}
                      aria-label={translateUI(isCollapsed ? 'users.group.expand' : 'users.group.collapse')}
                      onClick={() => toggleGroup(g.role)}
                    >
                      {isCollapsed ? '▸' : '▾'}
                    </button>
                  </div>
                </header>
                {!isCollapsed && (
                  <div className="ur-group-list">
                    {g.members.length === 0 ? (
                      <div className="ur-group-empty">{translateUI('users.group.empty')}</div>
                    ) : g.members.map(p => (
                      <div key={p.id} className={`ur-row${p.disabled ? ' is-disabled' : ''}`}>
                        <div className="ur-person">
                          <Avatar src={p.avatarUrl} name={`${p.firstName} ${p.lastName}`} />
                          <div className="ur-id">
                            <strong>
                              <span>{p.firstName} {p.lastName}</span>
                              {p.id === user?.id && <span className="ur-you">{translateUI('users.youChip')}</span>}
                              {p.disabled && <span className="badge" data-testid="account-disabled">{translateUI('users.disabledChip')}</span>}
                            </strong>
                            <small>{p.email}</small>
                          </div>
                        </div>
                        <div className="user-actions">
                          {(p.role === 'faculty' || p.role === 'admin') && <StableButton className="user-act" onClick={() => setAssigning(p)}>{translateUI("ui.assignments_057d58")}</StableButton>}
                          {STAFF_ROLES.includes(p.role) && p.role !== 'admin' && !p.disabled && p.id !== user?.id && (
                            <StableButton className="user-act" data-testid="transfer-admin" onClick={() => openTransfer(p)}>{translateUI('users.transferAdmin')}</StableButton>
                          )}
                          {ROLE_LABELS[p.role] && <StableButton className="user-act" disabled={resendingId === p.id} onClick={() => resend(p)}>{translateUI("ui.resend_credentials_1ba6fd")}</StableButton>}
                          <StableButton className="user-act" data-testid="account-toggle" disabled={p.id === user?.id} title={p.id === user?.id ? translateUI('account.cannotDisableSelf') : undefined} onClick={() => toggleDisabled(p)}>{translateUI(p.disabled ? 'users.enable' : 'users.disable')}</StableButton>
                          <StableButton className="user-act danger" disabled={p.id === user?.id} title={p.id === user?.id ? translateUI('system.you_cannot_remove_your_own_account_bd66f1') : undefined} onClick={() => removeUser(p)}>{translateUI("ui.remove_e96390")}</StableButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      {assigning && <AssignmentsPanel person={assigning} notify={notify} onManageSubjects={onManageSubjects} onClose={() => setAssigning(null)} />}
      {pending && <ConfirmModal {...pending} onClose={() => setPending(null)} />}
      {transferTarget && (
        <GeistModal
          onClose={closeTransfer}
          role="alertdialog"
          ariaLabel={translateUI('users.transferAdminTitle')}
          overlayClassName="overlay-confirm"
          className="confirm-modal"
        >
          <form onSubmit={confirmTransfer}>
            <GeistModal.Body>
              <div className="confirm-head-row">
                <span className="confirm-icon" aria-hidden="true"><Icon name="warning" size={18} /></span>
                <div className="confirm-copy">
                  <GeistModal.Title>{translateUI('users.transferAdminTitle')}</GeistModal.Title>
                  <GeistModal.Subtitle>
                    {translateUI('users.transferAdminSubtitle', {
                      name: `${transferTarget.firstName} ${transferTarget.lastName}`.trim(),
                      email: transferTarget.email,
                    })}
                  </GeistModal.Subtitle>
                </div>
              </div>
              <div className="user-field" style={{ marginTop: 14 }}>
                <label htmlFor="transfer-admin-email" className="user-label">
                  {translateUI('users.transferAdminPrompt', { email: transferTarget.email })}
                </label>
                <input
                  id="transfer-admin-email"
                  className="user-input"
                  type="email"
                  autoComplete="off"
                  value={transferEmail}
                  disabled={transferring}
                  onChange={e => setTransferEmail(e.target.value)}
                  placeholder={translateUI('users.transferAdminPlaceholder')}
                  required
                />
              </div>
            </GeistModal.Body>
            <GeistModal.Actions className="confirm-actions">
              <StableButton type="button" className="btn outline" disabled={transferring} onClick={closeTransfer}>
                {translateUI("ui.cancel_77dfd2")}
              </StableButton>
              <StableButton
                type="submit"
                className="btn danger"
                disabled={transferring || transferEmail.trim().toLowerCase() !== String(transferTarget.email || '').trim().toLowerCase()}
              >
                {transferring ? translateUI('users.transferAdminWorking') : translateUI('users.transferAdminConfirm')}
              </StableButton>
            </GeistModal.Actions>
          </form>
        </GeistModal>
      )}
    </>
  );
}
