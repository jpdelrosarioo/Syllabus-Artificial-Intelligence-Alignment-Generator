import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle,
  List,
  Moon,
  Plus,
  SealCheck,
  Sun,
  X,
} from '@phosphor-icons/react';
import { LANDING_COPY as C } from '../data/landingContent';
import { getAppearance, resolveAppearance, setAppearance } from '../lib/appearance';
import '../landing.css';

function currentResolvedTheme() {
  const pref = getAppearance();
  const sysDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  return resolveAppearance(pref, sysDark);
}

export default function LandingPage({ onSignIn, onStudentRegister }) {
  const [ribbonOpen, setRibbonOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [defOpen, setDefOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [activeScreen, setActiveScreen] = useState('dashboard');
  const [theme, setTheme] = useState(currentResolvedTheme);
  const rootRef = useRef(null);
  const navWrapRef = useRef(null);
  const defWrapRef = useRef(null);

  useEffect(() => {
    if (!mobileMenuOpen && !defOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setDefOpen(false);
      }
    };
    const onPointerDown = (e) => {
      if (mobileMenuOpen && navWrapRef.current && !navWrapRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
      if (defOpen && defWrapRef.current && !defWrapRef.current.contains(e.target)) {
        setDefOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [mobileMenuOpen, defOpen]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const nodes = root.querySelectorAll('.lp-reveal-item');
    if (typeof IntersectionObserver === 'undefined') {
      nodes.forEach((n) => n.classList.add('is-in'));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -48px 0px', threshold: 0.05 },
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setAppearance(next);
    setTheme(next);
  };

  const marqueeLoop = [...C.hero.collage.marqueeItems, ...C.hero.collage.marqueeItems];

  return (
    <div ref={rootRef} className="lp-root">
      {/* 1. Top Announcement Ribbon */}
      {ribbonOpen && (
        <div className="lp-ribbon" role="region">
          <span>{C.ribbon.text}</span>
          <button
            type="button"
            className="lp-ribbon-close"
            aria-label={C.ribbon.dismissLabel}
            onClick={() => setRibbonOpen(false)}
          >
            <X size={15} weight="bold" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 2. Dual-Pill Floating Frosted Sticky Navbar */}
      <header ref={navWrapRef} className="lp-nav-wrap">
        <div className="lp-nav-pill">
          <a href="#overview" className="lp-brand" onClick={() => setMobileMenuOpen(false)}>
            <img src="/cite-logo.png" alt={C.institution} />
            <span>{C.brand}</span>
          </a>
          <nav className="lp-nav-links" aria-label={C.brandTitle}>
            {C.nav.links.map((item) => (
              <a key={item.id} href={`#${item.id}`}>{item.label}</a>
            ))}
          </nav>
        </div>

        <div className="lp-nav-pill">
          <button
            type="button"
            className="lp-icon-pill"
            aria-label={C.nav.themeLabel}
            onClick={toggleTheme}
          >
            {theme === 'light' ? <Moon size={16} weight="bold" aria-hidden="true" /> : <Sun size={16} weight="bold" aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="lp-icon-pill lp-nav-menu-btn"
            aria-label={C.nav.menuLabel}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? <X size={16} weight="bold" aria-hidden="true" /> : <List size={16} weight="bold" aria-hidden="true" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="lp-mobile-menu" role="dialog" aria-label={C.brandTitle}>
            <nav className="lp-mobile-links" aria-label={C.brandTitle}>
              {C.nav.links.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="lp-mobile-actions">
              <button
                type="button"
                className="lp-btn lp-btn-primary lp-btn-sm lp-btn-wide"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignIn();
                }}
              >
                <span>{C.nav.signIn}</span>
                <ArrowRight size={14} weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="lp-btn lp-btn-outline lp-btn-sm lp-btn-wide"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onStudentRegister();
                }}
              >
                {C.nav.studentRegister}
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="lp-main">
        {/* 3. Hero Section */}
        <section id="overview" className="lp-hero-wrap">
          <div className="lp-hero-wash" aria-hidden="true" />
          <div className="lp-container">
            <div className="lp-hero">
              <div>
                <div className="lp-proof-row">
                  <span className="lp-seal-stack" aria-hidden="true">
                    {C.hero.avatars.map((av) => (
                      <img key={av.src} src={av.src} alt="" />
                    ))}
                  </span>
                  <span className="lp-count-pill">{C.hero.badgeCount}</span>
                  <span className="lp-proof-text">{C.hero.badgeLabel}</span>
                </div>

                <h1 className="lp-h1">
                  {C.hero.headlineLine1}
                  <br />
                  {C.hero.headlineLine2}
                </h1>

                <p className="lp-hero-sub">
                  {C.hero.subPrefix}
                  <span className="lp-inline-mark">{C.brand}</span>
                  {C.hero.subSuffix}
                </p>

                <div className="lp-hero-actions">
                  <button type="button" className="lp-btn lp-btn-primary" onClick={onSignIn}>
                    <span>{C.hero.primaryCta}</span>
                    <ArrowRight size={16} weight="bold" aria-hidden="true" />
                  </button>
                  <button type="button" className="lp-btn lp-btn-outline" onClick={onStudentRegister}>
                    {C.hero.secondaryCta}
                  </button>
                </div>

                <p className="lp-hero-caption">{C.hero.caption}</p>
              </div>

              {/* Right Layered Collage */}
              <div className="lp-collage">
                <div className="lp-collage-photo">
                  <img src="/landing/hero-faculty.jpg" alt={C.hero.collage.photoAlt} />
                </div>

                <div className="lp-float-stat">
                  <div className="lp-float-head">{C.hero.collage.statTitle}</div>
                  <svg className="lp-sparkline" viewBox="0 0 200 44" fill="none" aria-hidden="true">
                    <path d="M4 38 L44 31 L84 26 L124 17 L162 12 L196 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--btn-primary)' }} />
                    <circle cx="196" cy="5" r="4" style={{ fill: 'var(--btn-primary)' }} />
                  </svg>
                  <div className="lp-float-metric">{C.hero.collage.statValue}</div>
                  <p className="lp-float-sub">{C.hero.collage.statCaption}</p>
                  <a href="#preview" className="lp-float-link" onClick={() => setActiveScreen('checker')}>
                    <span>{C.hero.collage.statCta}</span>
                    <ArrowRight size={13} weight="bold" aria-hidden="true" />
                  </a>
                </div>

                <div className="lp-float-marquee">
                  <div className="lp-float-head">{C.hero.collage.marqueeTitle}</div>
                  <div className="lp-marquee-viewport">
                    <div className="lp-marquee-track">
                      {marqueeLoop.map((item, idx) => (
                        <span key={`${item}-${idx}`} className="lp-marquee-chip">{item}</span>
                      ))}
                    </div>
                  </div>
                  <a href="#features" className="lp-float-link">
                    <span>{C.hero.collage.marqueeCta}</span>
                    <ArrowRight size={13} weight="bold" aria-hidden="true" />
                  </a>
                </div>

                <div className="lp-float-telemetry">
                  <div className="lp-telemetry-top lp-mono">
                    <span className="lp-telemetry-id">{C.hero.collage.telemetryId}</span>
                    <span className="lp-telemetry-badge">{C.hero.collage.telemetryStatus}</span>
                  </div>
                  <div className="lp-telemetry-lines lp-mono">
                    {C.hero.collage.telemetryLines.map((line) => (
                      <div key={line.left} className="lp-telemetry-line">
                        <span>{line.left}</span>
                        <span>{line.right}</span>
                      </div>
                    ))}
                  </div>
                  <a href="#approval-record" className="lp-telemetry-link">
                    <span>{C.hero.collage.telemetryCta}</span>
                    <ArrowRight size={13} weight="bold" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Interactive Definition & Standards Strip */}
        <section className="lp-section lp-reveal-item">
          <div className="lp-container">
            <div className="lp-def-card">
              <h2 className="lp-h2">
                {C.definition.headingPrefix}
                <span
                  ref={defWrapRef}
                  className="lp-highlight-wrap"
                  onMouseEnter={() => setDefOpen(true)}
                  onMouseLeave={() => setDefOpen(false)}
                >
                  <button
                    type="button"
                    className="lp-highlight-pill"
                    aria-expanded={defOpen}
                    onClick={() => setDefOpen((v) => !v)}
                  >
                    {C.definition.highlightTerm}
                  </button>
                  {defOpen && (
                    <div className="lp-popover" role="tooltip">
                      <div className="lp-popover-word">{C.definition.popover.word}</div>
                      <div className="lp-popover-phonetic lp-mono">{C.definition.popover.phonetic}</div>
                      <p>{C.definition.popover.def1}</p>
                      <p>{C.definition.popover.def2}</p>
                      <blockquote>{C.definition.popover.example}</blockquote>
                    </div>
                  )}
                </span>
                {C.definition.headingSuffix}
              </h2>

              <p className="lp-strip-caption">{C.definition.stripCaption}</p>
              <div className="lp-strip-grid">
                {C.definition.stripItems.map((item) => (
                  <span key={item} className="lp-strip-item lp-mono">{item}</span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 5. Complete System Features (6 Non-Redundant Pillars) */}
        <section id="features" className="lp-section-lg lp-reveal-item">
          <div className="lp-container">
            <div className="lp-center-head">
              <h2 className="lp-h2">
                {C.features.headingLead}{' '}
                <span className="lp-h2-accent">{C.features.headingHighlight}</span>
              </h2>
              <p className="lp-center-sub">{C.features.sub}</p>
            </div>

            <div className="lp-bento-grid lp-features-grid">
              {C.features.cards.map((card) => (
                <article key={card.title} className="lp-bento-card">
                  <div>
                    <span className="lp-feature-tag lp-mono">{card.tag}</span>
                    <h3>{card.title}</h3>
                    <p>{card.desc}</p>
                  </div>

                  <ul className="lp-feature-list">
                    {card.highlights.map((item) => (
                      <li key={item}>
                        <Check size={14} weight="bold" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Interactive Live System Preview */}
        <section id="preview" className="lp-section-lg lp-reveal-item">
          <div className="lp-container">
            <div className="lp-card-alt lp-cap-card">
              <div className="lp-showcase">
                <div className="lp-showcase-tabs" role="tablist">
                  {C.capabilities.screens.map((scr) => (
                    <button
                      key={scr.id}
                      type="button"
                      role="tab"
                      aria-selected={activeScreen === scr.id}
                      className={`lp-showcase-tab ${activeScreen === scr.id ? 'is-active' : ''}`}
                      onClick={() => setActiveScreen(scr.id)}
                    >
                      {scr.label}
                    </button>
                  ))}
                </div>
                <div className="lp-showcase-window">
                  <div className="lp-showcase-chrome" aria-hidden="true">
                    <span className="lp-chrome-dot" />
                    <span className="lp-chrome-dot" />
                    <span className="lp-chrome-dot" />
                  </div>
                  <div className="lp-showcase-stage">
                    {C.capabilities.screens.map((scr) => {
                      const isActive = scr.id === activeScreen;
                      return (
                        <img
                          key={scr.id}
                          src={scr.src}
                          alt={scr.alt}
                          aria-hidden={!isActive}
                          decoding="async"
                          className={`lp-showcase-img ${isActive ? 'is-active' : ''}`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <h2 className="lp-h2">
                  {C.capabilities.headingLead}{' '}
                  <span className="lp-h2-accent">{C.capabilities.headingAccent}</span>
                </h2>
                <p className="lp-cap-sub">{C.capabilities.sub}</p>
                <div className="lp-cap-pills">
                  {C.capabilities.pills.map((pill) => (
                    <button
                      key={pill.title}
                      type="button"
                      className={`lp-cap-pill ${activeScreen === pill.screenId ? 'is-active' : ''}`}
                      onClick={() => setActiveScreen(pill.screenId)}
                    >
                      <span className="lp-cap-check" aria-hidden="true">
                        <Check size={14} weight="bold" />
                      </span>
                      <div>
                        <strong>{pill.title}</strong>
                        <small>{pill.detail}</small>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. End-to-End Workflow & Academic Roles */}
        <section id="workflow" className="lp-section-lg lp-reveal-item">
          <div className="lp-container">
            <div className="lp-card lp-steps-card">
              <div className="lp-steps-photo">
                <img src="/landing/workflow-banner.jpg" alt={C.steps.bannerAlt} loading="lazy" />
                <div className="lp-steps-photo-overlay">
                  <strong>{C.steps.bannerTag}</strong>
                  <span className="lp-mono">{C.steps.bannerMeta}</span>
                </div>
              </div>
              <div className="lp-steps-body">
                <h2 className="lp-h2">{C.steps.heading}</h2>
                <div className="lp-stepper">
                  {C.steps.items.map((step) => (
                    <div key={step.num} className="lp-step-node">
                      <div className="lp-step-num lp-mono">{step.num}</div>
                      <h3>{step.title}</h3>
                      <p>{step.desc}</p>
                    </div>
                  ))}
                  <div className="lp-step-end">{C.steps.endBadge}</div>
                </div>

                <hr className="lp-divider" />

                <h3 className="lp-roles-head">{C.steps.rolesHeading}</h3>
                <div className="lp-roles-grid">
                  {C.steps.roles.map((role) => (
                    <div key={role.title} className="lp-role-col">
                      <h3>{role.title}</h3>
                      <p>{role.desc}</p>
                      <div className="lp-role-meta">
                        <div className="lp-role-primary">{role.primaryTags}</div>
                        <div className="lp-role-secondary">{role.secondaryTags}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 8. Verified Approval Record Showcase */}
        <section id="approval-record" className="lp-section-lg lp-reveal-item">
          <div className="lp-container-narrow">
            <div className="lp-center-head">
              <h2 className="lp-h2">{C.certificate.heading}</h2>
            </div>

            <div className="lp-cert-wrap">
              <div className="lp-cert-paper">
                <div className="lp-cert-top">
                  <span className="lp-cert-eyebrow">{C.certificate.eyebrow}</span>
                  <span className="lp-cert-seal">
                    <SealCheck size={15} weight="fill" aria-hidden="true" />
                    {C.certificate.sealText}
                  </span>
                </div>
                <p className="lp-cert-title">{C.certificate.title}</p>
                <h3 className="lp-cert-subject">{C.certificate.subject}</h3>
                <p className="lp-cert-body">{C.certificate.body}</p>
                <div className="lp-cert-signoffs">
                  {C.certificate.signoffs.map((s) => (
                    <span key={s} className="lp-chip-blue">{s}</span>
                  ))}
                </div>
                <div className="lp-cert-meta lp-mono">
                  <div>
                    <small>{C.certificate.idLabel}</small>
                    <strong>{C.certificate.idValue}</strong>
                  </div>
                  <div>
                    <small>{C.certificate.metaLabel}</small>
                    <strong>{C.certificate.metaValue}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 9. FAQ Accordion */}
        <section id="faq" className="lp-section-lg lp-reveal-item">
          <div className="lp-container-narrow">
            <div className="lp-faq-head">
              <h2 className="lp-h2">{C.faq.heading}</h2>
            </div>

            <div className="lp-faq-list">
              {C.faq.items.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className={`lp-faq-item ${isOpen ? 'is-open' : ''}`}>
                    <button
                      type="button"
                      className="lp-faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    >
                      <span>{item.q}</span>
                      <Plus size={18} weight="bold" className="lp-faq-icon" aria-hidden="true" />
                    </button>
                    {isOpen && <p className="lp-faq-answer">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 10. Pre-Footer Portal Summary */}
        <section className="lp-section-lg lp-reveal-item">
          <div className="lp-container">
            <div className="lp-final-cta">
              <div className="lp-final-inner">
                <span className="lp-final-pill">{C.finalCta.pill}</span>
                <h2 className="lp-h2">{C.finalCta.heading}</h2>

                <div className="lp-stat-tiles">
                  {C.finalCta.stats.map((st) => (
                    <div key={st.label} className="lp-stat-tile">
                      <strong className="lp-mono">{st.value}</strong>
                      <span>{st.label}</span>
                    </div>
                  ))}
                </div>

                <ul className="lp-trust-list">
                  {C.finalCta.trust.map((line) => (
                    <li key={line}>
                      <CheckCircle size={18} weight="fill" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 11. Dark Footer */}
      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="lp-footer-grid">
            <div>
              <div className="lp-footer-brand">
                <img src="/cite-logo.png" alt={C.institution} />
                <span>{C.brand}</span>
              </div>
              <p className="lp-footer-tagline">{C.footer.tagline}</p>
            </div>

            <div className="lp-footer-col">
              <h4>{C.footer.col1Title}</h4>
              <ul>
                {C.footer.col1Links.map((lnk) => (
                  <li key={lnk.label}>
                    <a href={lnk.target}>{lnk.label}</a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lp-footer-col">
              <h4>{C.footer.col2Title}</h4>
              <ul>
                {C.footer.col2Items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="lp-footer-col">
              <h4>{C.footer.col3Title}</h4>
              <ul>
                <li>
                  <button type="button" onClick={onSignIn}>{C.footer.signInLink}</button>
                </li>
                <li>
                  <button type="button" onClick={onStudentRegister}>{C.footer.registerLink}</button>
                </li>
              </ul>
            </div>
          </div>

          <div className="lp-footer-bottom">
            <span>{C.footer.legalNote}</span>
            <span>{C.footer.copyright}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
