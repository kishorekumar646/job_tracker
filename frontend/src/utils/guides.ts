// Author: Kishore Kumar
import type { SettingsTab } from '../store/settingsStore'

interface GuideStep { target: string; title: string; text: string }
interface PageGuide {
  title: string
  summary: string
  href: string
  settings?: SettingsTab
  admin?: boolean
  steps: GuideStep[]
}

export const PAGE_GUIDES: Record<string, PageGuide> = {
  '/dashboard': {
    title: 'Dashboard', summary: 'Follow the three steps to a stronger application: resume, tailoring, cover letter.', href: '/dashboard',
    steps: [
      { target: 'page-header', title: 'Three steps to your next job', text: 'Resume Building shows your best ATS score, Resume Tailoring tracks how many saved jobs have a tailored resume, and Cover Letter shows your drafts. Click a step to see what to do next.' },
      { target: 'workspace', title: 'Everything in one place', text: 'Use the tabs at the bottom for your tailored resumes, cover letters and Job Tracker totals. Open My Jobs to move applications between stages.' },
    ],
  },
  '/jobs': {
    title: 'AI Job Search', summary: 'Describe a role, then save, tailor and apply.', href: '/jobs',
    steps: [
      { target: 'page-header', title: 'Describe the role you want', text: 'Type something like "python developer in Bangalore". The role and location are used to search listings. Recommended jobs (at or above your auto-apply minimum match, 60% by default) are highlighted with the skills that matched. With automatic runs on, those are the jobs auto-apply queues at the next server check.' },
      { target: 'workspace', title: 'Save, tailor, apply', text: 'Save adds a job to My Jobs, Tailor resume opens the resume editor for that job, and Apply records an application. Fetch live jobs imports new external listings.' },
    ],
  },
  '/applications': {
    title: 'My Jobs', summary: 'A board of your applications by stage.', href: '/applications',
    steps: [
      { target: 'page-header', title: 'Track every stage', text: 'Saved, Applied, Interviewing, Offered and Rejected. Drag a card to another column or use its menu to move it. Add Job lets you track a role you found elsewhere.' },
      { target: 'workspace', title: 'Keep the record accurate', text: 'Use Edit details for notes, interview dates and offer amounts. Removing a job only removes it from this tracker; it does not withdraw an external application.' },
    ],
  },
  '/auto-apply': {
    title: 'Auto-apply', summary: 'Understand eligibility, usage limits and run history.', href: '/auto-apply',
    steps: [
      { target: 'page-header', title: 'Review your readiness', text: 'Verify your email, add resume skills, set preferences and connect a platform profile before running. Your plan determines the available usage limit.' },
      { target: 'workspace', title: 'Know what a run does', text: 'A run finds matching jobs and creates entries in your tracker. It does not submit external application forms. Review the run history, then visit the original postings to complete real applications. Schedules require an available server.' },
    ],
  },
  '/connections': {
    title: 'Connections', summary: 'Manage your job-platform profile links.', href: '/connections',
    steps: [
      { target: 'page-header', title: 'Connect your profiles', text: 'After verifying your email, save the handle or profile URL for the platforms you use. JobPilot does not request or store their passwords.' },
      { target: 'workspace', title: 'Stay in control', text: 'Edit a profile link when it changes or disconnect a platform you no longer use. These links support your tracker setup; they are not permission to submit forms on other websites.' },
    ],
  },
  '/resume': {
    title: 'My Resumes', summary: 'Your base resume and every tailored copy, with ATS strength.', href: '/resume',
    steps: [
      { target: 'page-header', title: 'All your resumes', text: 'Your uploaded base resume and each tailored resume live here with their ATS strength. Use New Resume to tailor, analyze, upload or start from the library.' },
      { target: 'workspace', title: 'Improve or tailor', text: 'Improve Resume opens the analyzer on that resume. Once a resume scores 80+, tailor it to a job. The menu lets you edit, download a PDF or delete.' },
    ],
  },
  '/resume/tools': {
    title: 'Resume editor', summary: 'Analyze for ATS, tailor to a job and download templates.', href: '/resume/tools',
    steps: [
      { target: 'page-header', title: 'Know where you stand', text: 'Analyze gives an ATS score out of 100 with a breakdown, keyword match against an optional job description and bullet-by-bullet suggestions.' },
      { target: 'workspace', title: 'Tailor for every application', text: 'Paste a job description to get a tailored copy: targeted summary, relevant skills and bullets first, and stronger verbs. Missing keywords are only added when you confirm you have them. Download PDF, DOCX or TXT in an ATS-friendly template.' },
    ],
  },
  '/resume/editor': {
    title: 'Resume editor', summary: 'Score your resume, apply fixes and edit it side by side.', href: '/resume',
    steps: [
      { target: 'page-header', title: 'Score it, then improve it', text: 'Run an analysis to get your ATS score out of 100 and a ranked list of suggestions, each worth some points. The score is saved and shown in My Resumes.' },
      { target: 'workspace', title: 'Fix, edit, re-analyze', text: 'Apply fix rewrites a weak bullet for you. Use the Edit tab for anything else, then save and re-analyze. Undo and redo cover every change; saving or editing never uses plan credits, only analysing does.' },
    ],
  },
  '/resume-library': {
    title: 'Resume Library', summary: 'Role-based starter resumes you can download.', href: '/resume-library',
    steps: [
      { target: 'page-header', title: 'Start from a role', text: 'Search by job title or pick an industry. Every sample is written for its own role, with its own content and ATS-friendly layout.' },
      { target: 'workspace', title: 'Make it yours', text: 'Open a sample to read it, download it as PDF, DOCX or TXT, or send it to the tailor tool. The people in samples are fictional, so replace everything with your own true details.' },
    ],
  },
  '/cover-letters': {
    title: 'Cover Letters', summary: 'Generate, edit and download role-specific cover letters.', href: '/cover-letters',
    steps: [
      { target: 'workspace', title: 'Write from your real experience', text: 'Pick your uploaded resume or a tailored one, add the role and job description and choose a tone. The letter uses only facts from your resume; edit it before sending.' },
    ],
  },
  '/assistant': {
    title: 'AI assistant', summary: 'Chat about your resume, keywords, cover letters and interviews.', href: '/assistant',
    steps: [
      { target: 'workspace', title: 'A career counsellor on call', text: 'Ask for a resume review, a new summary or a bullet rewrite. The assistant asks short questions first so suggestions fit you. Each message uses one credit from your plan.' },
    ],
  },
  '/billing': {
    title: 'Plans & UPI payments', summary: 'Check limits, pay from your phone and follow verification.', href: '/billing',
    steps: [
      { target: 'page-header', title: 'Choose the access you need', text: "Compare Free, Pro and Elite, switch between monthly, 6-month and yearly billing and track this month's AI usage. Choosing a plan opens an order with an exact payment amount and an expiry timer." },
      { target: 'workspace', title: 'Pay, return and wait for confirmation', text: 'On a phone, choose an installed UPI app. On desktop, scan the QR using your phone. Keep the exact amount, return to JobPilot and wait for server verification. Opening a payment app is not payment confirmation. Paid orders provide invoices.' },
    ],
  },
  'settings:profile': {
    title: 'Profile', summary: 'Manage your photo, resume, skills and personal details.', href: '/dashboard', settings: 'profile',
    steps: [
      { target: 'settings-content', title: 'Make your profile useful', text: 'Upload a photo and resume, then review your extracted skills, location and experience. Save profile edits here. Open Security for email verification, session details and device sign-in.' },
    ],
  },
  'settings:security': {
    title: 'Security', summary: 'Verify your email and manage sessions and device passkeys.', href: '/dashboard', settings: 'security',
    steps: [
      { target: 'settings-content', title: 'Review your account protection', text: 'Verify your email to unlock connected-account features. Review the live access-token countdown and refresh-session expiry, and refresh your session when needed. TOTP remains available for sign-in and account recovery is handled by an administrator.' },
      { target: 'passkeys', title: 'Protect access to your account', text: 'Session details show your expiry. Enroll a passkey with a current authenticator code to make device sign-in the default in this browser. Your device may use Face ID, fingerprint or PIN. Keep TOTP as your fallback; removing a passkey also requires a current code.' },
    ],
  },
  'settings:preferences': {
    title: 'Preferences', summary: 'Set target roles, locations and matching preferences.', href: '/dashboard', settings: 'preferences',
    steps: [
      { target: 'settings-content', title: 'Tell JobPilot what fits', text: 'Choose preferred titles, locations, job types, salary and remote-work preferences. Save your changes so matching and future imports use the updated criteria.' },
      { target: 'settings-content', title: 'Control matching and updates', text: 'Set the minimum match score and auto-apply preferences, subject to your plan. Announcement preferences control broadcast messages; account and payment updates still matter.' },
    ],
  },
  'settings:shortcuts': {
    title: 'Keyboard shortcuts', summary: 'Learn navigation and settings shortcuts for your device.', href: '/dashboard', settings: 'shortcuts',
    steps: [{ target: 'settings-content', title: 'Move around with your keyboard', text: 'The keys shown here match your operating system. Navigation shortcuts use Command on Apple devices and Ctrl elsewhere. Letter shortcuts are ignored while you type in a field. Escape closes settings; when a guide is open, it closes the guide first.' }],
  },
  'admin:users': {
    title: 'Admin: users', summary: 'Manage roles, Pro access and account recovery.', href: '/admin?tab=users', admin: true,
    steps: [
      { target: 'admin-tabs', title: 'Account administration', text: 'Use Users to inspect accounts and manage roles, activation status and Pro access. Announcements, Orders and Feedback each have a separate tab and guide.' },
      { target: 'admin-content', title: 'Handle sensitive changes carefully', text: 'Granting Pro does not require a payment. Resetting an authenticator revokes device passkeys and pending enrollment; share the replacement QR securely. Deleting an account removes its saved data, including feedback.' },
    ],
  },
  'admin:announce': {
    title: 'Admin: announcements', summary: 'Compose broadcasts and inspect recipient read status.', href: '/admin?tab=announce', admin: true,
    steps: [
      { target: 'admin-content', title: 'Send a useful broadcast', text: 'Write a concise title and message, review the inbox preview and send to eligible active users. Users can opt out of broadcasts in Preferences.' },
      { target: 'admin-content', title: 'Understand delivery and reads', text: 'Open sent history to inspect recipients, read counts and opt-outs. A delivered message is not necessarily read. Deleting a broadcast also removes it from recipient inboxes.' },
    ],
  },
  'admin:payments': {
    title: 'Admin: orders', summary: 'Review orders and reconcile verified bank credits.', href: '/admin?tab=payments', admin: true,
    steps: [
      { target: 'admin-content', title: 'Investigate payment status', text: 'Filter orders and inspect their amount, expiry and status. Bank alert logs help explain why a payment was matched or left unmatched.' },
      { target: 'admin-content', title: 'Reconcile with evidence', text: 'Use statement upload or manual approval only after checking a genuine bank credit. A screenshot, opened UPI app or user claim alone is not proof of payment.' },
    ],
  },
  'admin:feedback': {
    title: 'Admin: feedback', summary: 'Read ratings and comments and mark items reviewed.', href: '/admin?tab=feedback', admin: true,
    steps: [
      { target: 'admin-content', title: 'Listen to your users', text: 'Feedback includes the signed-in user, star rating, optional comment and page path. Filter New or Reviewed to focus on what needs attention.' },
      { target: 'admin-content', title: 'Keep the review queue current', text: 'Mark an item reviewed after reading it, or mark it new to revisit it. Pagination and automatic refresh keep the list manageable without hiding older submissions.' },
    ],
  },
  '/onboarding': {
    title: 'Account setup', summary: 'Add a resume, preferences and platform profiles.', href: '/onboarding',
    steps: [{ target: 'onboarding-content', title: 'Set up at your own pace', text: 'Upload a resume, review preferences and add platform profile links. You may skip setup and return through Settings. Verify your email before connecting accounts. Connections and auto-apply do not submit applications externally.' }],
  },
  '/guide': {
    title: 'Guide library', summary: 'Find help for a specific page, without repeated walkthroughs.', href: '/guide',
    steps: [{ target: 'workspace', title: 'The right help for the current page', text: 'Each card opens a different page or settings tab. Use its Guide button for focused instructions. The automatic guide appears on the first two workspace visits per account; manual guides remain available afterward. Share feedback from the navigation menu whenever you need to.' }],
  },
}
