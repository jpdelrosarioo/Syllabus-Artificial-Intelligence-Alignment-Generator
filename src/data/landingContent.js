// Structured copy and UI-artifact data for the SyllBase public landing page.
// Kept in a dedicated data module so JSX remains clean and passes scripts/audit-i18n.mjs.

export const LANDING_COPY = {
  brand: 'SYLLBASE',
  brandTitle: 'SyllBase',
  institution: 'LCUP · CITE',
  nav: {
    links: [
      { id: 'overview', label: 'Intro' },
      { id: 'preview', label: 'Workspace' },
      { id: 'workflow', label: 'How it works' },
      { id: 'faq', label: 'FAQ' },
    ],
    logIn: 'Log in',
    menuLabel: 'Toggle navigation menu',
  },
  hero: {
    headlineLine1: 'Align every syllabus',
    headlineLine2: 'before review.',
    subPrefix: 'One structured academic workspace where',
    subSuffix: 'unifies OBTL authoring, hybrid AI validation, four-stage sign-offs, and read-only accreditation archives.',
    primaryCta: 'Sign in to SyllBase',
    secondaryCta: 'Register as student',
    video: {
      src: '/landing/syllbase-promo.mp4',
      poster: '/landing/syllbase-promo-poster.jpg',
      ariaLabel: 'SyllBase platform walkthrough video. Click to pause or resume.',
      muteLabel: 'Mute walkthrough audio',
      unmuteLabel: 'Unmute walkthrough audio',
      loadingLabel: 'Loading platform walkthrough video',
    },
  },
  capabilities: {
    headingLead: 'Preview the live',
    headingAccent: 'SyllBase workspace',
    sub: 'Five focused views keep faculty, reviewers, and administrators aligned in one place:',
    loadingLabel: 'Loading workspace preview',
    screens: [
      { id: 'dashboard', label: 'Dashboard', src: '/landing/dashboard.png', alt: 'SyllBase Dashboard showing program compliance, deadlines, quality snapshot, and activity feed' },
      { id: 'builder', label: '7-Step Builder', src: '/landing/builder.png', alt: 'SyllBase 7-Step Syllabus Builder with structured form sections and draft autosave' },
      { id: 'checker', label: 'AI Checker', src: '/landing/checker.png', alt: 'SyllBase AI Compliance Checker with 100% score across 6 conformance areas' },
      { id: 'repository', label: 'Repository', src: '/landing/repository.png', alt: 'SyllBase Approved Syllabus Repository with program filter and search' },
      { id: 'analytics', label: 'Analytics', src: '/landing/analytics.png', alt: 'SyllBase Analytics & Quality Dashboard showing 6 quality dimensions and insights' },
    ],
    pills: [
      { screenId: 'dashboard', title: 'Role-Based Dashboard', detail: 'Deadlines, review queues, quality rings, and live activity.' },
      { screenId: 'builder', title: '7-Step Guided Builder', detail: 'Step-gated authoring, 18-week plans, APA 7th citations, and AI assist.' },
      { screenId: 'checker', title: 'Hybrid AI Compliance Checker', detail: 'Deterministic VPAA rules paired with Claude scoring across 6 areas.' },
      { screenId: 'repository', title: 'Versioned Repository', detail: 'Locked v1/v2 archives per academic year with official DOCX & PDF export.' },
      { screenId: 'analytics', title: 'Analytics & Reports', detail: 'Program compliance trends, quality scores, and CSV exports.' },
    ],
  },
  steps: {
    headingLine1: 'How SyllBase works',
    headingLine2: 'in 3 steps:',
    items: [
      {
        num: '1',
        title: 'Create or import',
        desc: 'Author in the 7-step builder, generate an AI first draft, or scan an existing PDF syllabus.',
      },
      {
        num: '2',
        title: 'Verify conformance',
        desc: 'Run VPAA rules and optional Claude checks to fix outcome, hour, and APA 7th citation gaps.',
      },
      {
        num: '3',
        title: 'Approve and lock',
        desc: 'Clear sequential Dean, Asst. VPAA, LIC Director, and VPAA sign-offs until locked for the year.',
      },
    ],
    endBadge: 'Locked',
    rolesHeading: 'Built for every role in the college',
    roles: [
      {
        title: 'Faculty Authors',
        desc: 'Draft, import, validate, and revise assigned course syllabi with full version history.',
        focus: 'Builder · Checker',
        sub: 'PDF import · e-signature',
      },
      {
        title: 'Dean & Admin',
        desc: 'Configure academic years, curricula, templates, faculty assignments, deadlines, and Stage 1 review.',
        focus: 'Curriculum · Stage 1',
        sub: 'Deadlines · audit log',
      },
      {
        title: 'Asst. VPAA & LIC',
        desc: 'Audit curriculum alignment (Stage 2) and library reference currency (Stage 3) with inline notes.',
        focus: 'Stage 2 · Stage 3',
        sub: 'Inline notes · reviewer chat',
      },
      {
        title: 'VPAA & Students',
        desc: 'VPAA grants final locked approval; COR-verified students browse approved copies for their program.',
        focus: 'Final Lock · Archive',
        sub: 'COR verified · read-only',
      },
    ],
  },
  faq: {
    heading: 'FAQ',
    items: [
      {
        q: 'How does Authenticator App (2FA) and Google Sign-In security work?',
        a: 'Staff accounts can sign in with institutional credentials or an allowlisted Google account, and can enable TOTP two-factor authentication (Google Authenticator, Microsoft Authenticator, or Authy) with 8 one-time backup codes. Once enabled, 2FA is enforced on both password and Google sign-in.',
      },
      {
        q: 'Can official DOCX/PDF templates and e-signatures be customized?',
        a: 'Yes. Authorized roles can edit the institutional Syllabus Template structure, and faculty or reviewers can upload their digital signature in Settings so exported DOCX and PDF copies include verified sign-offs.',
      },
      {
        q: 'What happens if a PDF syllabus scan is interrupted?',
        a: 'PDF template scans run as tracked background jobs. If you refresh or close the tab mid-scan, SyllBase preserves the job state and lets you resume reviewing extracted sections without re-uploading.',
      },
      {
        q: 'How do students verify their enrollment during registration?',
        a: 'BSIT, BSCPE, and BSIE students verify their institutional email with a 6-digit code, upload their current Certificate of Registration (COR) for automated program and term scanning, and accept the Terms and Conditions for read-only syllabus access.',
      },
      {
        q: 'What happens to syllabi when a new Academic Year begins?',
        a: 'All syllabi, assignments, and reports are scoped by Academic Year with automatic version numbering (v1, v2, v3). Previous academic years automatically switch to read-only archival mode so accreditation records cannot be altered.',
      },
    ],
  },
  footer: {
    tagline: 'Syllabus authoring, AI conformance, and institutional archival for LCUP CITE.',
    col1Title: 'Navigation',
    col1Links: [
      { label: 'Intro', target: '#overview' },
      { label: 'Workspace', target: '#preview' },
      { label: 'How it works', target: '#workflow' },
      { label: 'FAQ', target: '#faq' },
    ],
    col2Title: 'Contact',
    contactEmail: 'cite@email.lcup.edu.ph',
    contactNote: 'For account access, allowlist, and support',
    privacyLabel: 'Privacy Policy',
    termsLabel: 'Terms of Use',
    copyright: '© 2026 SyllBase · LCUP CITE',
  },
  legal: {
    closeLabel: 'Close dialog',
    doneLabel: 'Close',
    privacy: {
      title: 'Privacy Policy',
      meta: 'LCUP CITE · Data Privacy Act of 2012 (RA 10173)',
      intro: 'SyllBase collects and processes only the information necessary to operate undergraduate syllabus authoring, institutional review, and verified student syllabus access for La Consolacion University Philippines – College of Information Technology and Engineering (LCUP CITE).',
      sections: [
        {
          heading: '1. Information Collected',
          body: 'For faculty, reviewers, and administrators: institutional name, email address, assigned role, course assignments, syllabus revisions, digital signatures uploaded in Settings, and security audit logs. For students: institutional email verification, student ID number, full name, program, year level, section, enrolled subjects read from your Certificate of Registration (COR), and account sign-in activity.',
        },
        {
          heading: '2. Purpose & Lawful Basis',
          body: 'Personal data is processed solely to authenticate institutional accounts, route syllabi through the four-stage approval workflow, preserve locked accreditation archives per academic year, verify current student enrollment, and protect system security. Personal data is never sold or used for advertising.',
        },
        {
          heading: '3. AI Processing & Retention',
          body: 'Optional AI compliance checks and student COR scans are transmitted over encrypted connections to Claude (Anthropic) strictly to perform the requested check or scan and are not used to train third-party AI models. Uploaded student COR images are stored privately only during registration and are deleted once the account is created or automatically within one hour if registration is not completed.',
        },
        {
          heading: '4. Security Controls',
          body: 'Passwords are stored as one-way cryptographic hashes. Accounts are protected by institutional email domain restrictions, Google Sign-In allowlisting, optional TOTP two-factor authentication (2FA), role-based access controls, and immutable activity logs.',
        },
        {
          heading: '5. Your Rights & Contact',
          body: 'Under RA 10173, you have the right to be informed, access, correct, object to, or request erasure of your personal data subject to university archival rules. For privacy inquiries or account requests, email cite@email.lcup.edu.ph.',
        },
      ],
    },
    terms: {
      title: 'Terms of Use',
      meta: 'LCUP CITE · SyllBase Portal',
      intro: 'Access to SyllBase is restricted to authorized faculty, academic reviewers, administrators, and currently enrolled students of La Consolacion University Philippines – College of Information Technology and Engineering.',
      sections: [
        {
          heading: '1. Authorized Accounts',
          body: 'Users must sign in using their assigned institutional credentials or allowlisted Google account, keep passwords and authenticator codes confidential, and never share account access with another person.',
        },
        {
          heading: '2. Student COR Verification',
          body: 'Students registering for read-only syllabus access must submit their own genuine, current Certificate of Registration (COR). Submitting falsified or third-party documents may result in account removal and disciplinary action under College policy and Philippine law.',
        },
        {
          heading: '3. Institutional Records & Read-Only Archives',
          body: 'Approved syllabi locked by the VPAA become official academic-year records. Student accounts have read-only access for personal coursework reference only and may not alter, redistribute, or publish official College syllabi without authorization.',
        },
        {
          heading: '4. Support & Governance',
          body: 'The College reserves the right to audit activity logs, update syllabus templates and conformance rules, and suspend accounts that violate institutional security policies. Contact cite@email.lcup.edu.ph for assistance.',
        },
      ],
    },
  },
};
