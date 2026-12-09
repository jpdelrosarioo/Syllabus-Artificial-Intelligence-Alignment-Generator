import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Check,
  List,
  Play,
  Plus,
  SpeakerHigh,
  SpeakerSlash,
  X,
} from '@phosphor-icons/react';
import { LANDING_COPY as C } from '../data/landingContent';
import '../landing.css';

function HeroMediaSkeleton({ hidden = false }) {
  return (
    <div
      className={`lp-media-skeleton ${hidden ? 'is-hidden' : ''}`}
      aria-hidden="true"
    >
      <div className="lp-mskel-top">
        <span className="lp-skel lp-skel-pill lp-mskel-brand" />
        <span className="lp-skel lp-mskel-sound" />
      </div>
      <div className="lp-mskel-body">
        <div className="lp-mskel-gauge">
          <span className="lp-skel lp-mskel-ring" />
          <span className="lp-skel lp-mskel-caption" />
        </div>
        <div className="lp-mskel-card">
          <span className="lp-skel lp-mskel-line-sm" />
          <span className="lp-skel lp-mskel-bar" />
          <span className="lp-skel lp-mskel-bar is-mid" />
          <span className="lp-skel lp-mskel-bar is-short" />
        </div>
      </div>
      <div className="lp-mskel-foot">
        <span className="lp-skel lp-skel-pill lp-mskel-subtitle" />
      </div>
    </div>
  );
}

function WorkspacePreviewSkeleton({ hidden = false }) {
  return (
    <div
      className={`lp-stage-skeleton ${hidden ? 'is-hidden' : ''}`}
      aria-hidden="true"
    >
      <div className="lp-wskel-sidebar">
        <span className="lp-skel lp-wskel-logo" />
        <span className="lp-skel lp-wskel-nav is-active" />
        <span className="lp-skel lp-wskel-nav" />
        <span className="lp-skel lp-wskel-nav" />
        <span className="lp-skel lp-wskel-nav is-short" />
        <span className="lp-skel lp-wskel-nav" />
      </div>
      <div className="lp-wskel-main">
        <div className="lp-wskel-topbar">
          <span className="lp-skel lp-wskel-title" />
          <span className="lp-skel lp-skel-pill lp-wskel-chip" />
        </div>
        <div className="lp-wskel-metrics">
          <div className="lp-wskel-stat">
            <span className="lp-skel lp-wskel-stat-label" />
            <span className="lp-skel lp-wskel-stat-val" />
          </div>
          <div className="lp-wskel-stat">
            <span className="lp-skel lp-wskel-stat-label" />
            <span className="lp-skel lp-wskel-stat-val" />
          </div>
          <div className="lp-wskel-stat">
            <span className="lp-skel lp-wskel-stat-label" />
            <span className="lp-skel lp-wskel-stat-val" />
          </div>
        </div>
        <div className="lp-wskel-table">
          <span className="lp-skel lp-wskel-row" />
          <span className="lp-skel lp-wskel-row" />
          <span className="lp-skel lp-wskel-row is-short" />
        </div>
      </div>
    </div>
  );
}

export function LandingSkeleton({ ariaLabel }) {
  return (
    <div
      className="lp-root lp-skeleton-page"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={ariaLabel}
    >
      <header className="lp-nav-wrap" aria-hidden="true">
        <div className="lp-nav-island lp-skel-nav-left">
          <span className="lp-skel lp-skel-avatar" />
          <span className="lp-skel lp-skel-wordmark" />
          <div className="lp-nav-links lp-skel-nav-links">
            <span className="lp-skel lp-skel-link" />
            <span className="lp-skel lp-skel-link is-wide" />
            <span className="lp-skel lp-skel-link is-wide" />
            <span className="lp-skel lp-skel-link is-narrow" />
          </div>
        </div>
        <div className="lp-nav-island lp-nav-island-tools">
          <span className="lp-skel lp-skel-login-btn" />
        </div>
      </header>

      <main className="lp-main" aria-hidden="true">
        <section className="lp-hero-wrap">
          <div className="lp-container">
            <div className="lp-hero">
              <div className="lp-hero-copy">
                <div className="lp-skel-headline">
                  <span className="lp-skel lp-skel-h1 is-l1" />
                  <span className="lp-skel lp-skel-h1 is-l2" />
                  <span className="lp-skel lp-skel-h1 is-l3" />
                </div>
                <div className="lp-skel-subcopy">
                  <span className="lp-skel lp-skel-p is-p1" />
                  <span className="lp-skel lp-skel-p is-p2" />
                  <span className="lp-skel lp-skel-p is-p3" />
                </div>
                <div className="lp-hero-actions">
                  <span className="lp-skel lp-skel-cta is-primary" />
                  <span className="lp-skel lp-skel-cta is-secondary" />
                </div>
              </div>

              <div className="lp-collage">
                <div className="lp-collage-photo lp-collage-photo-skel">
                  <HeroMediaSkeleton />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-sheet lp-cap-card">
              <div className="lp-showcase-window">
                <div className="lp-showcase-stage">
                  <WorkspacePreviewSkeleton />
                </div>
              </div>

              <div className="lp-cap-right">
                <span className="lp-skel lp-skel-h2 is-first" />
                <span className="lp-skel lp-skel-h2 is-second" />
                <span className="lp-skel lp-skel-p lp-skel-cap-sub" />
                <div className="lp-cap-list">
                  <span className="lp-skel lp-skel-cap-row" />
                  <span className="lp-skel lp-skel-cap-row" />
                  <span className="lp-skel lp-skel-cap-row" />
                  <span className="lp-skel lp-skel-cap-row" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function LandingPage({ onSignIn, onStudentRegister }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [screenState, setScreenState] = useState({
    active: 'dashboard',
    prev: null,
    dir: 1,
  });
  const activeScreen = screenState.active;
  const prevScreen = screenState.prev;
  const slideDir = screenState.dir;
  const [indicator, setIndicator] = useState({ y: 0, h: 0, ready: false });
  const [legalDoc, setLegalDoc] = useState(null);
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoReady, setVideoReady] = useState(false);
  const [loadedScreens, setLoadedScreens] = useState({});
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeNav, setActiveNav] = useState('overview');
  const [motionEnabled, setMotionEnabled] = useState(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return false;
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  });

  const rootRef = useRef(null);
  const navWrapRef = useRef(null);
  const videoRef = useRef(null);
  const screenImgRefs = useRef({});
  const capListRef = useRef(null);
  const tabRefs = useRef({});

  const selectScreen = useCallback((nextId) => {
    if (capListRef.current) {
      capListRef.current
        .querySelectorAll('[data-lp-reveal]')
        .forEach((el) => el.setAttribute('data-lp-visible', 'true'));
    }
    setScreenState((curr) => {
      if (curr.active === nextId) return curr;
      const screens = C.capabilities.screens;
      const prevIdx = screens.findIndex((s) => s.id === curr.active);
      const nextIdx = screens.findIndex((s) => s.id === nextId);
      return {
        active: nextId,
        prev: curr.active,
        dir: nextIdx >= prevIdx ? 1 : -1,
      };
    });
  }, []);

  const syncIndicator = useCallback(() => {
    const btn = tabRefs.current[activeScreen];
    if (!btn || btn.offsetHeight <= 0) return;
    const y = btn.offsetTop;
    const h = btn.offsetHeight;
    setIndicator((prev) => (
      prev.ready && prev.y === y && prev.h === h ? prev : { y, h, ready: true }
    ));
  }, [activeScreen]);

  useLayoutEffect(() => {
    syncIndicator();
  }, [syncIndicator]);

  useEffect(() => {
    const listEl = capListRef.current;
    if (!listEl) return undefined;
    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => syncIndicator());
      ro.observe(listEl);
    }
    document.fonts?.ready?.then(syncIndicator).catch(() => {});
    window.addEventListener('resize', syncIndicator, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncIndicator);
    };
  }, [syncIndicator]);

  const markScreenLoaded = useCallback((id) => {
    setLoadedScreens((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  // Detect already-cached video or preview images on mount so skeletons clear immediately.
  useEffect(() => {
    const vid = videoRef.current;
    if (vid && vid.readyState >= 2) {
      setVideoReady(true);
    }
    const readyIds = {};
    for (const scr of C.capabilities.screens) {
      const img = screenImgRefs.current[scr.id];
      if (img && img.complete && img.naturalWidth > 0) {
        readyIds[scr.id] = true;
      }
    }
    if (Object.keys(readyIds).length > 0) {
      setLoadedScreens((prev) => ({ ...prev, ...readyIds }));
    }
  }, []);

  // Scroll-triggered reveal animations via IntersectionObserver (respects prefers-reduced-motion).
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const revealNow = (el) => {
      el.setAttribute('data-lp-visible', 'true');
    };

    const nodes = Array.from(root.querySelectorAll('[data-lp-reveal]'));
    if (!motionEnabled) {
      nodes.forEach(revealNow);
      return undefined;
    }

    const viewportH = window.innerHeight || document.documentElement.clientHeight || 900;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            revealNow(entry.target);
            observer.unobserve(entry.target);
          }
        }
      },
      {
        threshold: 0.1,
        rootMargin: '0px 0px -6% 0px',
      },
    );

    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (rect.top < viewportH * 0.94) {
        revealNow(el);
      } else {
        observer.observe(el);
      }
    }

    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onReduceChange = (e) => {
      if (e.matches) {
        setMotionEnabled(false);
        nodes.forEach(revealNow);
        observer.disconnect();
      }
    };
    media?.addEventListener?.('change', onReduceChange);

    return () => {
      observer.disconnect();
      media?.removeEventListener?.('change', onReduceChange);
    };
  }, [motionEnabled]);

  // Subtle floating navbar elevation & active section indicator while scrolling.
  useEffect(() => {
    let rafId = 0;
    const sectionIds = C.nav.links.map((item) => item.id);

    const updateScrollState = () => {
      rafId = 0;
      const y = window.scrollY || window.pageYOffset || 0;
      setIsScrolled(y > 24);

      const probe = y + 180;
      let current = sectionIds[0];
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= probe) {
          current = id;
        }
      }
      setActiveNav(current);
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScrollState);
    };

    updateScrollState();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen && !legalDoc) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setLegalDoc(null);
      }
    };
    const onPointerDown = (e) => {
      if (mobileMenuOpen && navWrapRef.current && !navWrapRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [mobileMenuOpen, legalDoc]);

  const toggleVideoPlay = () => {
    const el = videoRef.current;
    if (!el || !videoReady) return;
    if (el.paused) {
      el.play().catch(() => {});
      setVideoPlaying(true);
    } else {
      el.pause();
      setVideoPlaying(false);
    }
  };

  const toggleVideoMute = (e) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    const nextMuted = !el.muted;
    el.muted = nextMuted;
    setVideoMuted(nextMuted);
    if (!nextMuted && el.paused) {
      el.play().catch(() => {});
      setVideoPlaying(true);
    }
  };

  const activeScreenReady = Boolean(loadedScreens[activeScreen]);

  return (
    <div ref={rootRef} className={`lp-root ${motionEnabled ? 'lp-motion-ready' : ''}`}>
      {/* 1. Larpr-Style Floating Split Translucent Navbar (slightly-rounded square) */}
      <header ref={navWrapRef} className={`lp-nav-wrap ${isScrolled ? 'is-scrolled' : ''}`}>
        <div className="lp-nav-island">
          <a href="#overview" className="lp-brand" onClick={() => setMobileMenuOpen(false)}>
            <img src="/cite-logo.png" alt={C.institution} />
            <span>{C.brand}</span>
          </a>
          <nav className="lp-nav-links" aria-label={C.brandTitle}>
            {C.nav.links.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={activeNav === item.id ? 'is-active' : undefined}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="lp-nav-island lp-nav-island-tools">
          <button type="button" className="lp-nav-login" onClick={onSignIn}>
            {C.nav.logIn}
          </button>
          <button
            type="button"
            className="lp-icon-btn lp-nav-menu-btn"
            aria-label={C.nav.menuLabel}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? <X size={18} weight="bold" aria-hidden="true" /> : <List size={18} weight="bold" aria-hidden="true" />}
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
          </div>
        )}
      </header>

      <main className="lp-main">
        {/* 2. Hero Section */}
        <section id="overview" className="lp-hero-wrap">
          <div className="lp-container">
            <div className="lp-hero">
              <div className="lp-hero-copy">
                <h1 className="lp-h1 lp-enter" style={{ '--lp-delay': '0ms' }}>
                  {C.hero.headlineLine1}
                  <br />
                  {C.hero.headlineLine2}
                </h1>

                <p className="lp-hero-sub lp-enter" style={{ '--lp-delay': '80ms' }}>
                  {C.hero.subPrefix}
                  {' '}
                  <span className="lp-inline-mark">
                    <img src="/cite-logo.png" alt="" aria-hidden="true" />
                    {C.brand}
                  </span>
                  {' '}
                  {C.hero.subSuffix}
                </p>

                <div className="lp-hero-actions lp-enter" style={{ '--lp-delay': '155ms' }}>
                  <button type="button" className="lp-btn lp-btn-primary" onClick={onSignIn}>
                    <span>{C.hero.primaryCta}</span>
                    <ArrowRight size={15} weight="bold" aria-hidden="true" />
                  </button>
                  <button type="button" className="lp-btn lp-btn-secondary" onClick={onStudentRegister}>
                    {C.hero.secondaryCta}
                  </button>
                </div>
              </div>

              {/* Clean Larger 16:9 MP4 Video Frame (with loading skeleton container) */}
              <div className="lp-collage lp-enter lp-enter-media" style={{ '--lp-delay': '120ms' }}>
                <div
                  className={`lp-collage-photo ${videoReady ? 'is-ready' : 'is-loading'}`}
                  aria-busy={!videoReady}
                  aria-label={!videoReady ? C.hero.video.loadingLabel : undefined}
                >
                  <HeroMediaSkeleton hidden={videoReady} />
                  <video
                    ref={videoRef}
                    className={`lp-hero-video ${videoReady ? 'is-ready' : ''}`}
                    src={C.hero.video.src}
                    poster={C.hero.video.poster}
                    aria-label={C.hero.video.ariaLabel}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="metadata"
                    onLoadedData={() => setVideoReady(true)}
                    onCanPlay={() => setVideoReady(true)}
                    onError={() => setVideoReady(true)}
                    onClick={toggleVideoPlay}
                    onPlay={() => setVideoPlaying(true)}
                    onPause={() => setVideoPlaying(false)}
                  />
                  {videoReady && !videoPlaying && (
                    <span className="lp-video-paused-badge" aria-hidden="true">
                      <Play size={26} weight="fill" />
                    </span>
                  )}
                  {videoReady && (
                    <button
                      type="button"
                      className={`lp-video-sound-btn ${!videoMuted ? 'is-unmuted' : ''}`}
                      aria-label={videoMuted ? C.hero.video.unmuteLabel : C.hero.video.muteLabel}
                      onClick={toggleVideoMute}
                    >
                      {videoMuted ? <SpeakerSlash size={18} weight="bold" aria-hidden="true" /> : <SpeakerHigh size={18} weight="bold" aria-hidden="true" />}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Live Workspace Preview (White Borderless Card + Warm Cream Rows) */}
        <section id="preview" className="lp-section">
          <div className="lp-container">
            <div className="lp-sheet lp-cap-card" data-lp-reveal="sheet">
              <div className="lp-showcase-window" data-lp-reveal="media" style={{ '--lp-delay': '90ms' }}>
                <div
                  className="lp-showcase-stage"
                  aria-busy={!activeScreenReady}
                  aria-label={!activeScreenReady ? C.capabilities.loadingLabel : undefined}
                >
                  <WorkspacePreviewSkeleton hidden={activeScreenReady} />
                  {C.capabilities.screens.map((scr) => {
                    const isActive = scr.id === activeScreen;
                    const isLeaving = prevScreen !== null && scr.id === prevScreen && !isActive;
                    const isLoaded = Boolean(loadedScreens[scr.id]);
                    const dirClass = prevScreen !== null ? (slideDir > 0 ? 'is-dir-down' : 'is-dir-up') : '';
                    const stateClass = isActive && isLoaded
                      ? `is-active ${dirClass}`
                      : isLeaving && isLoaded
                        ? `is-leaving ${dirClass}`
                        : '';
                    return (
                      <img
                        key={scr.id}
                        ref={(el) => { screenImgRefs.current[scr.id] = el; }}
                        src={scr.src}
                        alt={scr.alt}
                        aria-hidden={!isActive}
                        decoding="async"
                        onLoad={() => markScreenLoaded(scr.id)}
                        onError={() => markScreenLoaded(scr.id)}
                        className={`lp-showcase-img ${stateClass}`.trim()}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="lp-cap-right">
                <h2 className="lp-h2" data-lp-reveal="up" style={{ '--lp-delay': '60ms' }}>
                  {C.capabilities.headingLead}
                  <br />
                  <span className="lp-h2-accent">{C.capabilities.headingAccent}</span>
                </h2>
                <p className="lp-cap-sub" data-lp-reveal="up" style={{ '--lp-delay': '120ms' }}>
                  {C.capabilities.sub}
                </p>

                <div
                  ref={capListRef}
                  className={`lp-cap-list ${indicator.ready ? 'has-indicator' : ''} ${prevScreen !== null ? 'has-switched' : ''}`.trim()}
                  role="tablist"
                  aria-label={C.capabilities.headingAccent}
                >
                  <span
                    className="lp-cap-indicator"
                    aria-hidden="true"
                    data-lp-reveal="indicator"
                    style={{
                      '--lp-delay': '150ms',
                      '--ind-y': `${indicator.y}px`,
                      '--ind-h': `${indicator.h}px`,
                    }}
                  />
                  {C.capabilities.pills.map((pill, idx) => {
                    const isActive = activeScreen === pill.screenId;
                    return (
                      <button
                        key={pill.title}
                        ref={(el) => { tabRefs.current[pill.screenId] = el; }}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        data-lp-reveal="up"
                        style={{ '--lp-delay': `${150 + idx * 55}ms` }}
                        className={`lp-cap-row ${isActive ? 'is-active' : ''}`}
                        onClick={() => selectScreen(pill.screenId)}
                      >
                        <span className="lp-cap-dot" aria-hidden="true">
                          <Check size={12} weight="bold" />
                        </span>
                        <span className="lp-cap-text">
                          <strong>{pill.title}</strong>
                          <small>{pill.detail}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. How It Works (3-Step Timeline + 4-Column Roles on White Borderless Sheet) */}
        <section id="workflow" className="lp-section">
          <div className="lp-container">
            <div className="lp-sheet lp-steps-card" data-lp-reveal="sheet">
              <h2 className="lp-h2 lp-steps-heading" data-lp-reveal="up">
                {C.steps.headingLine1}
                <br />
                {C.steps.headingLine2}
              </h2>

              <div className="lp-stepper" data-lp-reveal="stepper">
                {C.steps.items.map((step, idx) => (
                  <div
                    key={step.num}
                    className="lp-step-node"
                    data-lp-reveal="up"
                    style={{ '--lp-delay': `${90 + idx * 95}ms` }}
                  >
                    <div className="lp-step-num">{step.num}</div>
                    <h3>{step.title}</h3>
                    <p>{step.desc}</p>
                  </div>
                ))}
                <div
                  className="lp-step-end"
                  data-lp-reveal="pop"
                  style={{ '--lp-delay': '380ms' }}
                >
                  {C.steps.endBadge}
                </div>
              </div>

              <hr className="lp-divider" data-lp-reveal="fade" />

              <h3 className="lp-roles-head" data-lp-reveal="up">
                {C.steps.rolesHeading}
              </h3>
              <div className="lp-roles-grid">
                {C.steps.roles.map((role, idx) => (
                  <div
                    key={role.title}
                    className="lp-role-col"
                    data-lp-reveal="up"
                    style={{ '--lp-delay': `${70 + idx * 75}ms` }}
                  >
                    <h4>{role.title}</h4>
                    <p>{role.desc}</p>
                    <div className="lp-role-meta">
                      <strong>{role.focus}</strong>
                      <span>{role.sub}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 5. Open Cream-Canvas FAQ */}
        <section id="faq" className="lp-section lp-faq-section">
          <div className="lp-container-narrow">
            <h2 className="lp-h2 lp-faq-heading" data-lp-reveal="up">
              {C.faq.heading}
            </h2>

            <div className="lp-faq-list">
              {C.faq.items.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    data-lp-reveal="up"
                    style={{ '--lp-delay': `${50 + idx * 55}ms` }}
                    className={`lp-faq-item ${isOpen ? 'is-open' : ''}`}
                  >
                    <button
                      type="button"
                      className="lp-faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    >
                      <span>{item.q}</span>
                      <Plus size={20} weight="regular" className="lp-faq-icon" aria-hidden="true" />
                    </button>
                    <div className="lp-faq-panel" aria-hidden={!isOpen}>
                      <div className="lp-faq-panel-inner">
                        <p className="lp-faq-answer">{item.a}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* 6. Clean Near-Black Larpr-Style Footer */}
      <footer className="lp-footer">
        <div className="lp-container" data-lp-reveal="up">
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
                <li>
                  <a href={`mailto:${C.footer.contactEmail}`}>{C.footer.contactEmail}</a>
                </li>
                <li>{C.footer.contactNote}</li>
              </ul>
            </div>
          </div>

          <div className="lp-footer-bottom">
            <div className="lp-footer-legal">
              <button type="button" onClick={() => setLegalDoc('privacy')}>{C.footer.privacyLabel}</button>
              <button type="button" onClick={() => setLegalDoc('terms')}>{C.footer.termsLabel}</button>
            </div>
            <span>{C.footer.copyright}</span>
          </div>
        </div>
      </footer>

      {legalDoc && createPortal(
        <div
          className="lp-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLegalDoc(null);
          }}
        >
          <div className="lp-modal" role="dialog" aria-modal="true" aria-labelledby="lp-legal-title">
            <div className="lp-modal-head">
              <div>
                <h3 id="lp-legal-title">{C.legal[legalDoc].title}</h3>
                <p>{C.legal[legalDoc].meta}</p>
              </div>
              <button
                type="button"
                className="lp-icon-btn"
                aria-label={C.legal.closeLabel}
                onClick={() => setLegalDoc(null)}
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
            </div>
            <div className="lp-modal-body">
              <p className="lp-modal-intro">{C.legal[legalDoc].intro}</p>
              {C.legal[legalDoc].sections.map((sec) => (
                <section key={sec.heading} className="lp-modal-sec">
                  <h4>{sec.heading}</h4>
                  <p>{sec.body}</p>
                </section>
              ))}
            </div>
            <div className="lp-modal-foot">
              <button type="button" className="lp-btn lp-btn-primary lp-modal-close" onClick={() => setLegalDoc(null)}>
                {C.legal.doneLabel}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
