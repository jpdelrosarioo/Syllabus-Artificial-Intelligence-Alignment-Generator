// The SyllBase app shell, copied from the app's own code so the AI Checker and Syllabus Generator scenes look exactly like the app:
// the same markup and class names as src/components/Sidebar.jsx, Topbar.jsx, GlobalSearch.jsx, Select.jsx and ui.jsx (PageHead, Icon),
// styled by the app's real compiled stylesheet (app.css, see scripts/fetch-app-css.cjs), with every string taken from the
// app's i18n table. Only what needs a live server (avatars, search results, menus) is left out.
// CSS animations are switched off inside .mg-app: Remotion renders frame by frame, so each animation the app runs is redone from the
// frame number by the scene components, with the app's own keyframes and timings.
import React from 'react';
import { staticFile } from 'remotion';
import {
  Archive, BarChart, Bell, BookOpen, CheckCircle, Clock, ClockDashed, ClockRewind, Download, Envelope, FileText, GridSquare, Logout, MagnifyingGlass,
  Notebook, PencilEdit, SettingsGear, Sparkles,
} from 'geist-icons';
// the app's compiled stylesheet (scripts/fetch-app-css.cjs): Tailwind + styles.css + theme.css + responsive.css + appearance.css
import './app.css';
import { t, tr } from '../../../src/i18n/index.js';

export { t, tr };

// the app runs in its light appearance by default (src/lib/appearance.js sets data-theme on <html>)
if (typeof document !== 'undefined') document.documentElement.setAttribute('data-theme', 'light');

// src/components/ui.jsx ICONS (the entries the faculty shell uses) and Icon
const ICONS = { squaresFour: GridSquare, pencilRuler: PencilEdit, sparkle: Sparkles, filePlus: FileText, notebook: Notebook, archive: Archive, chartBar: BarChart, downloadSimple: Download, gearSix: SettingsGear, envelope: Envelope, bell: Bell, magnifyingGlass: MagnifyingGlass, signOut: Logout, graduationCap: BookOpen, checkCircle: CheckCircle, underReview: Clock, hourglassMedium: ClockDashed, clockBack: ClockRewind };
export function Icon({ name, size = 18, className }) {
  const Glyph = ICONS[name];
  return Glyph ? <Glyph size={size} className={className} aria-hidden="true" /> : null;
}

// src/data/initialData.js navItems, filtered the way App.jsx does for role 'faculty' (roleAllows in src/lib/roles.js)
export const FACULTY_NAV = [
  ['dashboard', 'squaresFour', 'Dashboard'],
  ['builder', 'pencilRuler', 'Syllabus Builder'],
  ['ai', 'sparkle', 'Checker'],
  ['generator', 'filePlus', 'Syllabus Generator'],
  ['my-syllabi', 'notebook', 'Syllabi'],
  ['repository', 'archive', 'Repository'],
  ['analytics', 'chartBar', 'Analytics'],
  ['reports', 'downloadSimple', 'Reports'],
  ['settings', 'gearSix', 'Settings'],
];

// The faculty member whose syllabi these are (owner of IT 202 / IT 204 in the app's data); ROLE_LABELS.faculty = 'Faculty'.
export const FACULTY_USER = { name: 'Jp Del Rosario', initials: 'JD', roleLabel: 'Faculty' };

export const NO_MOTION = '.mg-app *, .mg-app *::before, .mg-app *::after { animation: none !important; transition: none !important; }';

// src/components/Sidebar.jsx
function Sidebar({ page }) {
  return (
    <aside className="sidebar" data-collapsed="false" aria-label={t('ui.main_navigation_efd197')}>
      <div className="side-brand">
        <button type="button" className="side-toggle" aria-expanded>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" />
          </svg>
        </button>
        <img className="side-logo" src={staticFile('cite-logo.png')} alt="" />
        <strong className="side-title">{t('ui.cite_brand_5b2e91')}</strong>
      </div>
      <div className="sidebar-nav-scroll scrollbar-hidden">
        <nav>
          {FACULTY_NAV.map(([key, icon, label]) => (
            <button key={key} className={page === key ? 'active' : ''} aria-current={page === key ? 'page' : undefined}>
              <span className="nav-icon" aria-hidden="true"><Icon name={icon} size={18} /></span>
              <span className="nav-label">{tr(label)}</span>
            </button>
          ))}
        </nav>
      </div>
    </aside>
  );
}

// src/components/Topbar.jsx (desktop, staff): search, messages, notifications, profile, log out
function Topbar({ user }) {
  return (
    <header className="topbar">
      <div className="topbar-brand"><img src={staticFile('cite-logo.png')} alt="" /><strong>{t('ui.cite_brand_5b2e91')}</strong></div>
      <div className="top-actions">
        <div className="search global-search" role="search">
          <Icon name="magnifyingGlass" size={18} />
          <input type="text" readOnly value="" placeholder={t('ui.search_syllabus_course_faculty_67a24a')} />
        </div>
        <div className="msg-wrap"><button className="icon-btn"><Icon name="envelope" size={20} /></button></div>
        <div className="msg-wrap"><button className="icon-btn"><Icon name="bell" size={20} /></button></div>
        <div className="profile-wrap">
          <button className="profile-btn" title={user.name}><span className="avatar">{user.initials}</span><span><strong>{user.name}</strong><small>{tr(user.roleLabel)}</small></span></button>
        </div>
        <button className="logout"><Icon name="signOut" size={18} />{t('ui.log_out_6e78c9')}</button>
      </div>
    </header>
  );
}

// src/components/ui.jsx PageHead
export function PageHead({ title, subtitle, actions }) {
  return <div className="page-head"><div><h1>{title}</h1><p>{subtitle}</p></div><div className="page-actions">{actions}</div></div>;
}

// src/components/Select.jsx (closed state)
export function SelectBox({ label, disabled, className = '' }) {
  return (
    <div className="select">
      <button type="button" role="combobox" disabled={disabled} className={'select-trigger ' + className}>
        <span className="select-value"><span className="select-current">{label}</span></span>
        <svg className="select-chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </div>
  );
}

// The year filter in the Checker's page head (src/components/AcademicYearScope.jsx YearFilter): the active year.
export const YearBox = () => <SelectBox label="2026–2027" />;

// src/App.jsx layout: .app-shell > Sidebar + main.workspace > Topbar + .page-wrap > .page-stage
export function AppShell({ page, children, user = FACULTY_USER }) {
  return (
    <div className="mg-app" style={{ position: 'absolute', inset: 0, width: 1920, height: 1080, overflow: 'hidden', background: 'var(--bg)' }}>
      <style>{NO_MOTION}</style>
      <div className="app-shell" data-sidebar-collapsed="false" data-page={page} style={{ height: 1080, minHeight: 0 }}>
        <Sidebar page={page} />
        <main className="workspace" data-page={page}>
          <Topbar user={user} />
          <div className="page-wrap">
            <div className="page-stage">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
