// Author: Kishore Kumar
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Bot, Briefcase, CalendarCheck, CheckCircle2, Crown, FileText, Mail, MessagesSquare, Plus, Search, Target, Trophy, Wand2 } from 'lucide-react'
import { applicationsApi, toolsApi } from '../api'
import { errorMessage } from '../api/client'
import { ALL_TIME, EmptyState, PageLoader, PlatformLogo, StatusBadge, timeAgo } from '../components/ui'
import { DocThumb, formatUpdated, ScoreRing, strengthOf, UnderlineTabs } from '../components/ui/jobsuit'
import { NewResumeModal } from './MyResumes'
import { useAuthStore } from '../store/authStore'
import { useSettingsStore } from '../store/settingsStore'
import { toast } from '../store/toastStore'
import type { CareerDocument, DashboardStats, ToolsUsage } from '../types'
import { useDataRefresh } from '../hooks/useDataRefresh'

const ApplicationTrend = lazy(() => import('../components/features/ApplicationTrend'))

type StepId = 'resume' | 'tailor' | 'letter'
type ListTab = 'resumes' | 'letters' | 'tracker'

function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number; tone: string }) {
  return (
    <div className="metric-card card p-4">
      <div className={`mb-2 flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>{icon}</div>
      <p className="text-2xl font-extrabold">{value}</p>
      <p className="text-sm text-gray-400">{label}</p>
    </div>
  )
}

export default function Dashboard() {
  const nav = useNavigate()
  const user = useAuthStore((s) => s.user)
  const { openSettings } = useSettingsStore()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [resumes, setResumes] = useState<CareerDocument[] | null>(null)
  const [letters, setLetters] = useState<CareerDocument[] | null>(null)
  const [usage, setUsage] = useState<ToolsUsage | null>(null)
  const [step, setStep] = useState<StepId | null>(null)
  const [tab, setTab] = useState<ListTab>('resumes')
  const [creating, setCreating] = useState(false)
  const revision = useDataRefresh()

  useEffect(() => {
    let active = true
    const fail = (e: unknown) => { if (active) toast.error(errorMessage(e)) }
    applicationsApi.stats({}).then((s) => active && setStats(s)).catch(fail)
    toolsApi.documents('resume').then((d) => active && setResumes(d)).catch(() => active && setResumes([]))
    toolsApi.documents('cover_letter').then((d) => active && setLetters(d)).catch(() => active && setLetters([]))
    toolsApi.usage().then((u) => active && setUsage(u)).catch(() => undefined)
    return () => { active = false }
  }, [revision])

  const progress = useMemo(() => {
    if (!stats || !resumes || !letters) return null
    const best = resumes.reduce<number | null>((m, d) => (d.score == null ? m : Math.max(m ?? 0, d.score)), null)
    const tailored = resumes.filter((d) => d.job_title || d.company).length
    const tracked = stats.total_applications
    const tailorPct = tracked > 0 ? Math.min(100, Math.round((tailored / tracked) * 100)) : tailored > 0 ? 100 : 0
    return {
      best, tailored, tracked, tailorPct,
      resumePct: best ?? (usage?.has_resume ? 50 : 0),
      letterPct: letters.length > 0 ? 100 : 0,
    }
  }, [stats, resumes, letters, usage])

  if (!stats || !resumes || !letters || !progress) return <PageLoader variant="dashboard" page />

  const active: StepId = step ?? (progress.resumePct < 80 ? 'resume' : progress.tailorPct < 100 ? 'tailor' : 'letter')
  const isPro = user?.plan === 'pro' || user?.plan === 'elite'
  const steps: { id: StepId; label: string; pct: number }[] = [
    { id: 'resume', label: 'Resume Building', pct: progress.resumePct },
    { id: 'tailor', label: 'Resume Tailoring', pct: progress.tailorPct },
    { id: 'letter', label: 'Cover Letter', pct: progress.letterPct },
  ]
  const done = steps.filter((s) => s.pct >= (s.id === 'resume' ? 80 : 100)).length

  return (
    <>
      <h1 className="page-title mb-6 mt-2 text-center" data-guide="page-header">
        {done >= 3 ? 'You are ready to apply!' : 'Just two simple steps to get your job!'}
      </h1>

      <section className="card overflow-hidden" aria-label="Progress steps">
        <div role="tablist" aria-label="Steps" className="grid grid-cols-1 border-b border-gray-800 bg-gray-950/60 sm:grid-cols-3">
          {steps.map((s, i) => {
            const complete = s.pct >= (s.id === 'resume' ? 80 : 100)
            return (
              <button key={s.id} role="tab" type="button" aria-selected={active === s.id} onClick={() => setStep(s.id)}
                className={`flex items-center gap-3 px-5 py-4 text-left text-sm font-bold transition-colors ${active === s.id ? 'bg-gray-900 text-gray-100' : 'text-gray-400 hover:text-gray-200'}`}>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs text-white ${complete ? 'bg-brand-400/100' : active === s.id ? 'bg-brand-400/100' : 'bg-gray-600'}`}>{complete ? <CheckCircle2 className="h-4 w-4" /> : i + 1}</span>
                {s.label}
                {!complete && s.pct > 0 && <span className="font-mono text-xs font-medium text-gray-500">{s.pct}%</span>}
              </button>
            )
          })}
        </div>
        <div className="grid items-center gap-6 bg-gradient-to-br from-brand-400/10 to-gray-900 p-6 sm:p-8 md:grid-cols-[1.4fr_1fr]">
          <div>
            {active === 'resume' && (progress.best == null && !usage?.has_resume ? (
              <StepCopy title="Start with your resume" text="Upload your resume or begin from a role-based template. We score it for ATS and show what to fix."
                primary={{ label: 'Upload resume', icon: <FileText className="h-4 w-4" />, onClick: () => openSettings('profile') }} secondary={{ label: 'Browse templates', icon: <Search className="h-4 w-4" />, to: '/resume-library' }} />
            ) : progress.resumePct >= 80 ? (
              <StepCopy title="Great! Your resume is in great shape." text="Your resume scored 80+. Tailor it to each role to stand out from other applicants."
                primary={{ label: 'Tailor to a job', icon: <Wand2 className="h-4 w-4" />, to: '/resume/tools?tab=tailor' }} secondary={{ label: 'Improve Resume', to: '/resume/tools?tab=analyze' }} />
            ) : (
              <StepCopy title={progress.best != null ? `Your best resume scores ${progress.best}/100` : 'Check how your resume scores'} text="Run an ATS analysis, fix the flagged sections and aim for 80 or higher."
                primary={{ label: 'Improve Resume', icon: <Target className="h-4 w-4" />, to: '/resume/tools?tab=analyze' }} secondary={{ label: 'My Resumes', to: '/resume' }} />
            ))}
            {active === 'tailor' && (
              <StepCopy title={`${progress.tailored} / ${Math.max(progress.tracked, progress.tailored)} saved jobs have a tailored resume`}
                text={progress.tracked === 0 ? 'Save a few jobs in My Jobs, then tailor your resume to each one.' : `Add a tailored resume for the remaining ${Math.max(0, progress.tracked - progress.tailored)} to strengthen your match.`}
                bar={progress.tailorPct} primary={{ label: 'Continue Tailoring', icon: <Target className="h-4 w-4" />, to: '/resume/tools?tab=tailor' }} secondary={{ label: 'Browse Jobs', icon: <Search className="h-4 w-4" />, to: '/jobs' }} />
            )}
            {active === 'letter' && (
              <StepCopy title={letters.length > 0 ? `${letters.length} cover letter${letters.length === 1 ? '' : 's'} ready` : 'Write your first cover letter'}
                text="Paste a job description and generate a focused cover letter from your own resume."
                primary={{ label: 'Write cover letter', icon: <Mail className="h-4 w-4" />, to: '/cover-letters?action=create' }} secondary={{ label: 'My cover letters', to: '/cover-letters' }} />
            )}
          </div>
          <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-full bg-brand-400/10" aria-hidden="true">
            <div className="flex h-32 w-32 items-center justify-center rounded-full bg-brand-400/20 ring-8 ring-gray-900"><Target className="h-16 w-16 text-brand-300" /></div>
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        {isPro ? (
          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 p-6 text-gray-50 sm:p-8">
            <h2 className="text-2xl font-extrabold">Your {user?.plan === 'elite' ? 'Elite' : 'Pro'} plan is active</h2>
            <p className="mt-2 max-w-sm text-sm text-gray-300">Ask the AI assistant to review your resume, rewrite bullets or prepare for interviews.</p>
            <div className="mt-5 flex flex-wrap gap-3"><Link to="/assistant" className="inline-flex items-center gap-2 rounded-xl bg-brand-300 px-5 py-2.5 text-sm font-bold text-gray-950 hover:bg-brand-200"><MessagesSquare className="h-4 w-4" />Open assistant</Link><Link to="/billing" className="inline-flex items-center px-2 py-2.5 text-sm font-semibold underline underline-offset-4">Plan details</Link></div>
          </section>
        ) : (
          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 p-6 text-gray-50 sm:p-8">
            <Crown className="absolute -right-4 -top-4 h-36 w-36 text-white/5" aria-hidden="true" />
            <h2 className="text-2xl font-extrabold">Unlock extended AI tools</h2>
            <p className="mt-2 max-w-sm text-sm text-gray-300">More analyses, tailorings and cover letters every month, plus daily auto-apply, on Pro and Elite.</p>
            <div className="mt-5 flex flex-wrap gap-3"><Link to="/billing" className="inline-flex items-center rounded-xl bg-brand-300 px-6 py-2.5 text-sm font-bold text-gray-950 hover:bg-brand-200">Upgrade Now</Link><Link to="/billing" className="inline-flex items-center px-2 py-2.5 text-sm font-semibold underline underline-offset-4">Compare plans</Link></div>
          </section>
        )}
        <section className="card flex flex-col justify-center p-6 sm:p-8">
          <h2 className="text-2xl font-extrabold text-gray-100">AI Job Search</h2>
          <p className="mt-2 max-w-sm text-sm text-gray-400">Describe the role you want. We rank jobs by how well they match your resume skills and preferences, then you can save, tailor and apply in one click.</p>
          <div className="mt-5"><Link to="/jobs" className="btn-primary rounded-xl px-6 py-3">Start AI Job Search<ArrowRight className="h-4 w-4" /></Link></div>
        </section>
      </div>

      <section className="card mt-5 p-5 sm:p-6" aria-label="Your documents and jobs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <UnderlineTabs label="Workspace lists" value={tab} onChange={setTab} tabs={[{ id: 'resumes', label: 'Resumes' }, { id: 'letters', label: 'Cover Letters' }, { id: 'tracker', label: 'Job Tracker' }]} />
          <button type="button" className="btn-primary rounded-xl px-5" onClick={() => (tab === 'resumes' ? setCreating(true) : tab === 'letters' ? nav('/cover-letters?action=create') : nav('/applications?action=add'))}>
            <Plus className="h-4 w-4" />{tab === 'resumes' ? 'New Resume' : tab === 'letters' ? 'New Cover Letter' : 'Add Job'}
          </button>
        </div>

        <div className="mt-5">
          {tab === 'resumes' && (resumes.length === 0
            ? <EmptyState icon={<FileText className="h-6 w-6" />} title="No tailored resumes yet" text="Tailor your resume to a job and it appears here." action={<Link to="/resume/tools?tab=tailor" className="btn-primary">Tailor to a job</Link>} />
            : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{resumes.slice(0, 6).map((d) => <DocCard key={d.id} d={d} to="/resume" action={(d.score ?? 0) >= 80 ? 'Tailor to a job' : 'Improve Resume'} actionTo={(d.score ?? 0) >= 80 ? '/resume/tools?tab=tailor' : `/resume/tools?tab=analyze&doc=${d.id}`} showScore />)}</div>)}
          {tab === 'letters' && (letters.length === 0
            ? <EmptyState icon={<Mail className="h-6 w-6" />} title="No cover letters yet" text="Generate one from your resume and a job description." action={<Link to="/cover-letters?action=create" className="btn-primary">Write cover letter</Link>} />
            : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{letters.slice(0, 6).map((d) => <DocCard key={d.id} d={d} to="/cover-letters" action="Open" actionTo="/cover-letters" />)}</div>)}
          {tab === 'tracker' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat icon={<Briefcase className="h-4 w-4" />} tone="bg-brand-400/15 text-brand-300" label="Tracked jobs" value={stats.total_applications} />
                <Stat icon={<Bot className="h-4 w-4" />} tone="bg-violet-500/10 text-violet-300" label="Auto-applied" value={stats.auto_applied} />
                <Stat icon={<CalendarCheck className="h-4 w-4" />} tone="bg-amber-500/10 text-amber-400" label="Interviews" value={stats.interviews} />
                <Stat icon={<Trophy className="h-4 w-4" />} tone="bg-emerald-500/10 text-emerald-400" label="Offers" value={stats.offers} />
              </div>
              {stats.total_applications > 0 && (
                <Suspense fallback={<div className="h-72"><PageLoader variant="chart" /></div>}><ApplicationTrend byDay={stats.by_day} range={ALL_TIME} /></Suspense>
              )}
              {stats.recent.length === 0
                ? <EmptyState icon={<Briefcase className="h-6 w-6" />} title="No jobs tracked yet" text="Save jobs from AI Job Search or add one yourself." action={<Link to="/jobs" className="btn-primary">AI Job Search</Link>} />
                : (
                  <div>
                    <div className="mb-2 flex items-center justify-between"><h2 className="font-bold text-gray-100">Recent activity</h2><Link to="/applications" className="text-sm font-semibold text-brand-300">Open My Jobs</Link></div>
                    <ul className="divide-y divide-gray-800 rounded-xl border border-gray-800">
                      {stats.recent.map((a) => (
                        <li key={a.id} className="flex flex-wrap items-center gap-3 p-3">
                          <PlatformLogo platform={a.job.source} />
                          <div className="min-w-0 flex-1 basis-40"><p className="truncate text-sm font-semibold">{a.job.title}</p><p className="truncate text-xs text-gray-400">{a.job.company} · {timeAgo(a.applied_at)}{a.auto_applied ? ' · auto' : ''}</p></div>
                          <StatusBadge status={a.status} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>
          )}
        </div>
      </section>
      <NewResumeModal open={creating} onClose={() => setCreating(false)} />
    </>
  )
}

function StepCopy({ title, text, bar, primary, secondary }: {
  title: string; text: string; bar?: number
  primary: { label: string; icon?: React.ReactNode; to?: string; onClick?: () => void }
  secondary?: { label: string; icon?: React.ReactNode; to: string }
}) {
  return (
    <div>
      <h2 className="text-2xl font-extrabold text-gray-100 sm:text-3xl">{title}</h2>
      <p className="mt-2 max-w-md text-gray-400">{text}</p>
      {bar != null && <div className="mt-4 h-2 max-w-md overflow-hidden rounded-full bg-gray-800" role="progressbar" aria-valuenow={bar} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-brand-400/100 transition-all" style={{ width: `${bar}%` }} /></div>}
      <div className="mt-5 flex flex-wrap gap-3">
        {primary.to ? <Link to={primary.to} className="btn-primary rounded-full px-6 py-3">{primary.icon}{primary.label}</Link> : <button type="button" className="btn-primary rounded-full px-6 py-3" onClick={primary.onClick}>{primary.icon}{primary.label}</button>}
        {secondary && <Link to={secondary.to} className="btn-secondary rounded-full px-6 py-3">{secondary.icon}{secondary.label}</Link>}
      </div>
    </div>
  )
}

function DocCard({ d, to, action, actionTo, showScore = false }: { d: CareerDocument; to: string; action: string; actionTo: string; showScore?: boolean }) {
  const st = strengthOf(d.score)
  return (
    <article className="flex gap-4 rounded-xl border border-gray-800 p-4 transition hover:shadow-card">
      <Link to={to} className="w-24 shrink-0 self-start" aria-label={`Open ${d.title}`}><DocThumb text={d.content} template={d.template} /></Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="truncate font-bold text-gray-100" title={d.title}>{d.title}</h3>
        <p className="truncate text-xs text-gray-400">{[d.job_title, d.company].filter(Boolean).join(' at ') || (d.kind === 'resume' ? 'Resume' : 'Cover letter')}</p>
        <p className="mt-0.5 text-xs text-gray-500">Updated {formatUpdated(d.updated_at)}</p>
        {showScore && <div className="mt-2 flex items-center gap-2"><ScoreRing value={d.score} size={40} stroke={5} /><span className={`text-xs font-bold ${st.cls}`}>{st.label}</span></div>}
        <Link to={actionTo} className="mt-auto pt-2 text-sm font-semibold text-brand-300 hover:underline">{action}</Link>
      </div>
    </article>
  )
}
