// Author: Kishore Kumar
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, Briefcase, Bot, FileText, Github, MessagesSquare, Globe, Library, Linkedin, LayoutDashboard, Link2, LogOut, Crown, Mail, Menu, MessageSquareHeart, PanelLeftClose, PanelLeftOpen, Rocket, Settings, ShieldCheck, Search, ChevronDown, CircleHelp, ArrowUpRight, X } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import Admin from '../../pages/Admin'
import { PageLoader, type PageLoaderVariant } from '../ui'
import { useSettingsStore } from '../../store/settingsStore'
import { SettingsModal } from './SettingsModal'
import { NotificationBell } from './NotificationBell'
import { AppInstall } from '../ui/AppInstall'
import { SessionWarning } from '../ui/SessionDetails'
import { UserAvatar } from '../ui/UserAvatar'
import { AppGuide } from '../ui/AppGuide'
import { FeedbackModal } from '../ui/FeedbackModal'
import { ProWelcome } from '../ui/ProWelcome'

export function Logo(_props: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className="h-9 w-9" />
      <span className={`text-xl font-extrabold tracking-tight text-gray-100`}>JobPilot</span>
    </div>
  )
}

export function AccountNavigation() {
  return (
    <header className="account-header">
      <nav className="account-nav" aria-label="Account navigation">
        <Link to="/" aria-label="JobPilot home"><Logo light /></Link>
        <div className="account-nav-links">
          <Link to="/">Home</Link>
          <NavLink to="/login">Log in</NavLink>
          <NavLink to="/signup">Sign up</NavLink>
        </div>
      </nav>
    </header>
  )
}

export const DEVELOPER_LINKS = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/kishore-kumar131646', icon: Linkedin },
  { label: 'GitHub', href: 'https://github.com/KishoreKumar646', icon: Github },
  { label: 'Medium', href: 'https://medium.com/@kishorekumar131646', icon: BookOpen },
  { label: 'Profile', href: 'https://kishore-kumar-e41xadp.gamma.site/', icon: Globe },
]

// Same six workspace tabs as the Jobsuit builder: Dashboard, My Resumes, Resume Library, AI Job Search, Cover Letters, My Jobs.
const NAV = [
  { to: '/dashboard', label: 'Dashboard', sub: 'Overview', mobileLabel: 'Dashboard', icon: LayoutDashboard },
  { to: '/resume', label: 'My Resumes', sub: 'Documents', mobileLabel: 'Resumes', icon: FileText },
  { to: '/resume-library', label: 'Resume Library', sub: 'Samples', mobileLabel: 'Library', icon: Library },
  { to: '/jobs', label: 'AI Job Search', sub: 'Discovery', mobileLabel: 'Search', icon: Search },
  { to: '/cover-letters', label: 'Cover Letters', sub: 'Writing', mobileLabel: 'Letters', icon: Mail },
  { to: '/applications', label: 'My Jobs', sub: 'Tracker', mobileLabel: 'My Jobs', icon: Briefcase },
]

// Everything the app had beyond the six tabs lives in the account menu.
const MENU_LINKS = [
  { to: '/auto-apply', label: 'Auto-apply', icon: Bot },
  { to: '/assistant', label: 'AI assistant', icon: MessagesSquare },
  { to: '/connections', label: 'Connections', icon: Link2 },
  { to: '/billing', label: 'Plans & billing', icon: Crown },
]

const itemClass = (isActive: boolean, compact: boolean) =>
  `flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${compact ? 'justify-center px-0' : ''} ${isActive ? 'border-brand-400/30 bg-brand-400/10 text-brand-300' : 'border-transparent text-gray-300 hover:bg-gray-800 hover:text-gray-100'}`

const MOBILE_NAV = [NAV[0], NAV[1], NAV[3], NAV[5]]

const navClass = (isActive: boolean) =>
  `flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${isActive ? 'bg-brand-400/10 text-brand-300' : 'text-gray-300 hover:bg-gray-800 hover:text-gray-100'}`

const PAGE_LOADERS: Record<string, PageLoaderVariant> = {
  '/dashboard': 'dashboard', '/jobs': 'jobs', '/applications': 'applications',
  '/auto-apply': 'auto-apply', '/billing': 'billing', '/connections': 'cards',
  '/admin': 'table', '/guide': 'cards', '/resume': 'cards', '/resume-library': 'cards', '/cover-letters': 'cards', '/assistant': 'form',
}

function SessionRestore() {
  const { init, initBusy, initError } = useAuthStore()
  const { pathname, search } = useLocation()
  const variant = pathname === '/admin' && new URLSearchParams(search).get('tab') === 'announce' ? 'form' : PAGE_LOADERS[pathname] ?? 'form'
  if (!initError) return (
    <div className={pathname === '/login' || pathname === '/signup' ? 'mx-auto w-full max-w-lg px-4 py-10' : 'workspace-page'}>
      <PageLoader variant={variant} page />
    </div>
  )
  return (
    <div className="flex min-h-[70dvh] items-center justify-center px-4 py-10">
      <section role="status" className="card w-full max-w-md space-y-4 p-5 sm:p-7">
        <h1 className="font-serif text-2xl text-gray-100">Reconnecting to your session</h1>
        <p className="text-sm text-gray-300">{initError}</p>
        <p className="text-xs leading-relaxed text-gray-400">Keep this page open. Your sign-in cookies have not been cleared; we will retry automatically when the server is available.</p>
        <button type="button" className="btn-primary w-full" disabled={initBusy} onClick={() => void init()}>{initBusy ? 'Reconnecting...' : 'Retry connection'}</button>
      </section>
    </div>
  )
}

export function ProtectedRoute() {
  const { user, initialized } = useAuthStore()
  const loc = useLocation()
  if (!initialized) return <SessionRestore />
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  return <Outlet />
}

export function AdminRoute() {
  const { user } = useAuthStore()
  if (user?.role !== 'admin') return <Navigate to="/dashboard" replace />
  return <Admin />
}

export function PublicOnlyRoute() {
  const { user, initialized } = useAuthStore()
  if (!initialized) return <SessionRestore />
  if (user) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

const SHORTCUT_ROUTES: Record<string, string> = { KeyD: '/dashboard', KeyJ: '/jobs', KeyB: '/applications', KeyR: '/resume', KeyL: '/resume-library', KeyU: '/auto-apply', KeyK: '/connections' }

function useShortcuts() {
  const nav = useNavigate()
  const { openSettings } = useSettingsStore()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const mod = IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
      if (mod && !e.altKey && !e.shiftKey && SHORTCUT_ROUTES[e.code]) { e.preventDefault(); nav(SHORTCUT_ROUTES[e.code]); return }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 's' || e.key === 'S') openSettings('profile')
      else if (e.key === 'p' || e.key === 'P') openSettings('preferences')
      else if (e.key === '?') openSettings('shortcuts')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nav, openSettings])
}

export function AppLayout() {
  const { user, logout } = useAuthStore()
  const displayName = user?.name || user?.email.split('@')[0] || 'User'
  const isPro = user?.plan === 'pro' || user?.plan === 'elite'
  const planLabel = user?.plan === 'elite' ? 'Elite plan' : isPro ? 'Pro plan' : 'Free plan'
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('jp_sidebar_collapsed') === '1' } catch { return false } })
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const drawer = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const mainContent = useRef<HTMLElement>(null)
  const { openSettings } = useSettingsStore()
  useShortcuts()
  const loc = useLocation()
  const nav = useNavigate()
  const [searchText, setSearchText] = useState('')
  const pageTitle = loc.pathname.startsWith('/admin') ? 'Admin' : loc.pathname === '/guide' ? 'Help & Support'
    : loc.pathname.startsWith('/resume/editor') ? 'Resume editor' : loc.pathname.startsWith('/resume/tools') ? 'Resume tools'
    : NAV.find((n) => loc.pathname.startsWith(n.to))?.label ?? MENU_LINKS.find((m) => loc.pathname.startsWith(m.to))?.label ?? 'JobPilot'
  const doLogout = async () => { await logout(); nav('/login') }
  const toggleCollapsed = () => setCollapsed((c) => { try { localStorage.setItem('jp_sidebar_collapsed', c ? '0' : '1') } catch { /* private mode */ } return !c })

  useEffect(() => { setMenu(false) }, [loc.pathname])
  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [menu])

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement
    const wide = window.matchMedia('(min-width: 1024px)')
    const onResize = () => { if (wide.matches) setOpen(false) }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
      if (event.key !== 'Tab') return
      const controls = Array.from(drawer.current?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled)') ?? [])
        .filter((element) => element.getClientRects().length > 0)
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    drawer.current?.querySelector<HTMLButtonElement>('button')?.focus()
    document.addEventListener('keydown', onKey)
    wide.addEventListener('change', onResize)
    return () => {
      document.removeEventListener('keydown', onKey)
      wide.removeEventListener('change', onResize)
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [open])

  const renderSidebar = (compact: boolean) => (
    <aside className="workspace-sidebar flex h-full flex-col border-r border-gray-800 bg-gray-900">
      <div className={`flex items-center gap-2 border-b border-gray-800 px-4 py-4 ${compact ? 'flex-col' : ''}`}>
        <Link to="/dashboard" aria-label="JobPilot home" className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-300 text-gray-950"><Rocket className="h-5 w-5" /></span>
          {!compact && <span className="min-w-0 leading-tight"><span className="block text-sm font-bold text-gray-100">JobPilot</span><span className="block text-xs font-medium text-brand-300">Career workspace</span></span>}
        </Link>
        <button type="button" className="hidden rounded-lg border border-gray-800 p-1.5 text-gray-400 hover:bg-gray-800 hover:text-gray-100 lg:block" aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleCollapsed}>
          {compact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button type="button" className="rounded-lg p-2 text-gray-400 hover:bg-gray-800 lg:hidden" aria-label="Close navigation" onClick={() => setOpen(false)}><X className="h-4 w-4" /></button>
      </div>
      <nav aria-label="Workspace navigation" data-guide="navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {!compact && <p className="workspace-nav-label">WORKSPACE</p>}
        {NAV.map(({ to, label, sub, icon: Icon }) => (
          <NavLink key={to} to={to} title={compact ? label : undefined} aria-label={label} onClick={() => setOpen(false)} className={({ isActive }) => itemClass(isActive, compact)}>
            <Icon className="h-[18px] w-[18px] flex-shrink-0" />
            {!compact && <span className="min-w-0 leading-tight"><span className="block text-sm font-semibold">{label}</span><span className="block text-[11px] font-normal text-gray-500">{sub}</span></span>}
          </NavLink>
        ))}
        {user?.role === 'admin' && (
          <>
            <div className="!my-3 border-t border-gray-800" />
            {!compact && <p className="workspace-nav-label">ADMINISTRATION</p>}
            <NavLink to="/admin" title={compact ? 'Admin' : undefined} aria-label="Admin" onClick={() => setOpen(false)} className={({ isActive }) => itemClass(isActive, compact)}>
              <Crown className="h-[18px] w-[18px] flex-shrink-0" />
              {!compact && <span className="min-w-0 leading-tight"><span className="block text-sm font-semibold">Admin</span><span className="block text-[11px] font-normal text-gray-500">Administration</span></span>}
            </NavLink>
          </>
        )}
      </nav>
      {!isPro && !compact && (
        <Link to="/billing" onClick={() => setOpen(false)} className="mx-3 mb-3 flex items-center gap-3 rounded-xl border border-brand-400/30 bg-brand-400/10 p-3 transition hover:shadow-card">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-300 text-gray-950"><Crown className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-gray-100">Upgrade Plan</span><span className="block truncate text-[11px] text-gray-400">Unlock extended AI tools</span></span>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-800 text-gray-200"><ArrowUpRight className="h-4 w-4" /></span>
        </Link>
      )}
      <footer className="space-y-0.5 border-t border-gray-800 p-3">
        <NavLink to="/guide" title={compact ? 'Help & Support' : undefined} aria-label="Help & Support" onClick={() => setOpen(false)} className={({ isActive }) => `${navClass(isActive)} ${compact ? 'justify-center px-0' : ''}`}>
          <CircleHelp className="h-[18px] w-[18px] flex-shrink-0" />
          {!compact && 'Help & Support'}
        </NavLink>
        <button type="button" title={compact ? 'Give Feedback' : undefined} onClick={() => { setOpen(false); setFeedbackOpen(true) }} className={`${navClass(false)} w-full ${compact ? 'justify-center px-0' : ''}`}>
          <MessageSquareHeart className="h-[18px] w-[18px] flex-shrink-0" />
          {!compact && 'Give Feedback'}
        </button>
        {!compact && (
          <div className="px-3 pb-1 pt-2 text-[11px] leading-relaxed text-gray-500">
            <p className="font-semibold text-gray-400">JobPilot Career Platform</p>
            <a href="mailto:kishorekumar131646@gmail.com?subject=JobPilot%20enquiry" className="mt-1 flex items-center gap-1.5 hover:text-brand-300"><Mail aria-hidden="true" className="h-3 w-3 shrink-0" />Contact Developer</a>
            <p className="mt-1">v0.1.0</p>
          </div>
        )}
        <button type="button" aria-label="Log out" title={compact ? 'Log out' : undefined} onClick={doLogout} className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/10 ${compact ? 'justify-center px-0' : ''}`}>
          <LogOut className="h-[18px] w-[18px] flex-shrink-0" />
          {!compact && 'Log out'}
        </button>
      </footer>
    </aside>
  )

  return (
    <>
      <div className="app-shell relative flex overflow-hidden">
        <div className={`hidden flex-shrink-0 transition-[width] duration-200 lg:block ${collapsed ? 'w-[76px]' : 'w-64'}`}>{renderSidebar(collapsed)}</div>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
            <div ref={drawer} id="workspace-mobile-nav" role="dialog" aria-modal="true" aria-label="Workspace navigation" className="absolute inset-y-0 left-0 w-72 max-w-[85vw] animate-slide-in">{renderSidebar(false)}</div>
          </div>
        )}
        <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="workspace-topbar relative z-20 flex min-h-16 shrink-0 items-center gap-2 border-b border-gray-800 bg-gray-900/80 px-3 py-2 sm:gap-3 sm:px-6">
            <button data-guide="navigation" aria-expanded={open} aria-controls="workspace-mobile-nav" onClick={() => setOpen((o) => !o)} className="rounded-lg p-2 text-gray-300 hover:bg-gray-800 lg:hidden" aria-label="Menu">
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to="/dashboard" className="lg:hidden" aria-label="JobPilot home"><Logo light /></Link>
            <p className="hidden shrink-0 text-xl font-bold text-gray-100 lg:block">{pageTitle}</p>
            <div className="flex-1" />
            <form role="search" className="relative hidden w-full max-w-md xl:block" onSubmit={(e) => { e.preventDefault(); const q = searchText.trim(); if (q) { nav(`/jobs?q=${encodeURIComponent(q)}`); setSearchText('') } }}>
              <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <input type="search" className="input rounded-xl py-2 pl-10 text-sm" placeholder="Search jobs by title, company or skill…" aria-label="Search jobs" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
            </form>
            <AppGuide />
            <AppInstall />
            <div data-guide="notifications"><NotificationBell /></div>
            <div ref={menuRef} className="relative">
              <button data-guide="profile" type="button" aria-haspopup="menu" aria-expanded={menu} aria-label="Open profile menu" onClick={() => setMenu((m) => !m)} className="group flex min-h-11 items-center gap-2.5 rounded-xl border border-gray-800 bg-gray-800/50 px-2 py-1.5 transition-colors hover:border-gray-700 hover:bg-gray-800 sm:px-3">
                <UserAvatar user={user} className="h-7 w-7 text-xs" />
                <div className="hidden text-left sm:block">
                  <p className="max-w-[9rem] truncate text-xs font-semibold leading-tight text-gray-100">{displayName}</p>
                  <p className={`text-[10px] font-medium leading-tight ${user?.role === 'admin' || isPro ? 'text-amber-400' : 'text-gray-500'}`}>{user?.role === 'admin' ? 'Admin' : planLabel}</p>
                </div>
                <ChevronDown className={`hidden h-3.5 w-3.5 shrink-0 text-gray-500 transition-transform sm:block ${menu ? 'rotate-180' : ''}`} />
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-xl border border-gray-700 bg-gray-900 shadow-2xl">
                  <div className="flex items-center gap-3 border-b border-gray-800 px-4 py-3">
                    <UserAvatar user={user} className="h-9 w-9 text-sm" />
                    <div className="min-w-0"><p className="truncate text-xs font-semibold text-gray-100">{displayName}</p><p className="truncate text-[10px] text-gray-500">{user?.email}</p></div>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2"><span className="text-[10px] text-gray-500">Plan</span><span className={`text-[10px] font-semibold ${isPro ? 'text-amber-400' : 'text-gray-300'}`}>{planLabel}</span></div>
                  <div className="border-t border-gray-800 py-1">
                    <button role="menuitem" className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-gray-200 hover:bg-gray-800" onClick={() => { setMenu(false); openSettings('profile') }}><Settings className="h-4 w-4 text-gray-500" />Profile & settings</button>
                    {MENU_LINKS.map(({ to, label, icon: Icon }) => (
                      <Link key={to} role="menuitem" to={to} onClick={() => setMenu(false)} className="flex items-center gap-2.5 px-4 py-2 text-sm text-gray-200 hover:bg-gray-800"><Icon className="h-4 w-4 text-gray-500" />{label}</Link>
                    ))}
                    <button role="menuitem" className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-gray-200 hover:bg-gray-800" onClick={() => { setMenu(false); setFeedbackOpen(true) }}><MessageSquareHeart className="h-4 w-4 text-gray-500" />Share feedback</button>
                  </div>
                  <div className="border-t border-gray-800 py-1"><button role="menuitem" className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10" onClick={doLogout}><LogOut className="h-4 w-4" />Log out</button></div>
                </div>
              )}
            </div>
            <button aria-label="Profile settings" title="Profile settings" onClick={() => openSettings('profile')} className="hidden h-11 w-9 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-200 sm:flex"><Settings className="h-4 w-4" /></button>
            <button aria-label="Log out" onClick={doLogout} className="hidden min-h-11 items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-gray-300 transition-colors hover:bg-red-500/10 hover:text-red-400 sm:flex"><LogOut className="h-4 w-4" /><span className="hidden lg:inline">Logout</span></button>
          </header>
          <SessionWarning />
          {user && !user.email_verified && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300 sm:px-6 sm:text-sm">
              <span>Verify your email to connect job accounts and enable auto-apply.</span>
              <button onClick={() => openSettings('security')} className="shrink-0 rounded-md bg-amber-500/20 px-3 py-1 text-xs font-semibold hover:bg-amber-500/30">Verify now</button>
            </div>
          )}
          <main ref={mainContent} data-guide="workspace" className="workspace-main min-h-0 flex-1 overflow-y-auto">
            <div className="workspace-page mx-auto min-w-0 max-w-[1400px]"><div key={loc.pathname} className="workspace-content"><Outlet /></div></div>
          </main>
          <nav className="workspace-mobile-tabs" aria-label="Mobile workspace navigation">
            {MOBILE_NAV.map(({ to, label, mobileLabel, icon: Icon }) => (
              <NavLink key={to} to={to} aria-label={label} onClick={() => { setOpen(false); mainContent.current?.scrollTo({ top: 0, behavior: 'instant' }) }} className="workspace-mobile-tab">
                <span className="workspace-mobile-tab-icon"><Icon size={20} aria-hidden="true" /></span>
                <span>{mobileLabel}</span>
              </NavLink>
            ))}
            <button type="button" className="workspace-mobile-tab" aria-label="More navigation" aria-expanded={open} aria-controls="workspace-mobile-nav" data-active={open || !MOBILE_NAV.some(({ to }) => loc.pathname.startsWith(to))} onClick={() => setOpen((value) => !value)}>
              <span className="workspace-mobile-tab-icon"><Menu size={20} aria-hidden="true" /></span>
              <span>More</span>
            </button>
          </nav>
        </div>
      </div>
      <SettingsModal />
      {user && <ProWelcome key={user.id} />}
      {feedbackOpen && <FeedbackModal onClose={() => setFeedbackOpen(false)} />}
    </>
  )
}

export function BrandPanel() {
  const points = [
    { icon: Rocket, t: 'A clearer application pipeline', d: 'Create tracker entries for matching roles, then apply on the original websites.' },
    { icon: Link2, t: 'Keep your platform links together', d: 'Save your job-platform profiles without sharing their passwords.' },
    { icon: Bot, t: 'Smart resume matching', d: 'Skills are read from your resume to score every job.' },
    { icon: ShieldCheck, t: 'TOTP security', d: 'Passwordless sign-in with your authenticator app.' },
  ]
  return (
    <div className="auth-brand-panel relative z-10 flex h-full flex-col justify-between text-gray-100">
      <div />
      <div className="w-full">
        <h2 className="auth-text-shadow leading-snug tracking-tight">Your next<br /><span>Career Move</span><br />Made Clearer</h2>
        <p className="auth-text-shadow mt-4 max-w-xl text-sm leading-relaxed text-gray-300">Find relevant roles, organize your applications and keep every interview and offer in view.</p>
        <ul className="mt-10 space-y-4">
          {points.map(({ icon: Icon, t, d }) => (
            <li key={t} className="flex items-start gap-3">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
              <div><p className="auth-text-shadow text-sm font-semibold text-gray-100">{t}</p><p className="auth-text-shadow text-xs text-gray-400">{d}</p></div>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <div className="flex gap-10">
          {[{ v: 'Find', l: 'Relevant roles' }, { v: 'Track', l: 'Your progress' }, { v: 'Plan', l: 'Next steps' }].map(({ v, l }) => (
            <div key={l}>
              <p className="auth-text-shadow text-2xl font-bold text-brand-400">{v}</p>
              <p className="auth-text-shadow text-xs text-gray-400">{l}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
