// Author: Kishore Kumar
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, Bookmark, Bot, Building2, CheckCircle2, ExternalLink, FileText, MapPin, Plus, RefreshCw, Search, Sparkles, Trash2, Wallet, Wand2 } from 'lucide-react'
import { applicationsApi, jobsApi, preferencesApi, toolsApi, type JobFilters } from '../api'
import { useSettingsStore } from '../store/settingsStore'
import { Pill } from '../components/ui/jobsuit'
import { errorMessage } from '../api/client'
import { EmptyState, Field, FilterBar, FilterChips, FilterField, JOB_TYPE_LABEL, MatchBadge, Modal, PageLoader, PlatformLogo, salary, Spinner, TagInput, timeAgo } from '../components/ui'
import { toast } from '../store/toastStore'
import type { Job, JobSource, JobType } from '../types'
import { useDataRefresh } from '../hooks/useDataRefresh'

const PAGE = 20
const SOURCES: JobSource[] = ['linkedin', 'naukri', 'indeed', 'glassdoor', 'foundit', 'instahyre', 'manual']

export default function Jobs() {
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [more, setMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const { openSettings } = useSettingsStore()
  const [query, setQuery] = useState('')
  const [resumeName, setResumeName] = useState<string | null>(null)
  // "Recommended" = what auto-apply would pick: jobs at or above your minimum match score (default 60%).
  const [auto, setAuto] = useState<{ min: number; on: boolean }>({ min: 60, on: false })
  const [saving, setSaving] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [location, setLocation] = useState('')
  const [source, setSource] = useState('')
  const [sort, setSort] = useState<'match' | 'recent'>('match')
  const [hideApplied, setHideApplied] = useState(false)
  const [adding, setAdding] = useState(false)
  const [applying, setApplying] = useState<number | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [reload, setReload] = useState(0)
  const revision = useDataRefresh()
  useEffect(() => { preferencesApi.get().then((p) => setAuto({ min: p.min_match_score ?? 60, on: !!p.auto_apply_enabled })).catch(() => undefined) }, [])
  useEffect(() => { toolsApi.resume().then((r) => setResumeName(r.text ? r.filename ?? 'Uploaded resume' : null)).catch(() => undefined) }, [])
  const loadedPages = useRef(1)
  const generation = useRef(0)

  const filters = useCallback((skip = 0): JobFilters => ({ search: search || undefined, location: location || undefined, source: source || undefined, sort, hide_applied: hideApplied || undefined, skip, limit: PAGE }), [search, location, source, sort, hideApplied])
  const previousFilters = useRef(filters)

  useEffect(() => {
    if (previousFilters.current !== filters) {
      previousFilters.current = filters
      loadedPages.current = 1
    }
    const id = ++generation.current
    setRefreshing(true)
    let active = true
    const t = setTimeout(() => {
      Promise.all(Array.from({ length: loadedPages.current }, (_, page) => jobsApi.list(filters(page * PAGE))))
        .then((pages) => {
          if (active && generation.current === id) {
            setJobs(pages.flat())
            setMore(pages[pages.length - 1].length === PAGE)
          }
        })
        .catch((e) => { if (active) toast.error(errorMessage(e)) })
        .finally(() => { if (active && generation.current === id) setRefreshing(false) })
    }, 250)
    return () => { active = false; clearTimeout(t); generation.current++ }
  }, [filters, reload, revision])

  const refreshFeed = async () => {
    setSyncing(true)
    try {
      const { added } = await jobsApi.refresh()
      toast.success(added ? `${added} new live job${added === 1 ? '' : 's'} found.` : 'No new live jobs for your preferences right now.')
      setReload((n) => n + 1)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSyncing(false)
    }
  }

  const loadMore = async () => {
    const id = generation.current
    setLoadingMore(true)
    try {
      const r = await jobsApi.list(filters(jobs?.length ?? 0))
      if (id !== generation.current) return
      loadedPages.current++
      setJobs((l) => [...(l ?? []), ...r])
      setMore(r.length === PAGE)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setLoadingMore(false)
    }
  }

  const apply = async (j: Job) => {
    setApplying(j.id)
    try {
      await applicationsApi.create({ job_id: j.id })
      setJobs((l) => l?.map((x) => (x.id === j.id ? { ...x, applied: true } : x)) ?? l)
      toast.success(`Applied to ${j.title} at ${j.company}.`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setApplying(null)
    }
  }

  const save = async (j: Job) => {
    setSaving(j.id)
    try {
      await applicationsApi.create({ job_id: j.id, status: 'to_apply' })
      setJobs((l) => l?.map((x) => (x.id === j.id ? { ...x, applied: true } : x)) ?? l)
      toast.success('Saved to My Jobs.')
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSaving(null)
    }
  }

  const remove = async (j: Job) => {
    try {
      await jobsApi.remove(j.id)
      setJobs((l) => l?.filter((x) => x.id !== j.id) ?? l)
      toast.info('Job removed.')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const [params] = useSearchParams()
  const urlQuery = params.get('q') ?? ''
  // The top-bar search sends people here with ?q=python developer in Pune
  useEffect(() => {
    if (!urlQuery.trim()) return
    const m = urlQuery.trim().match(/^(.*?)\s+(?:in|near|around|at)\s+(.+)$/i)
    setQuery(urlQuery)
    setSearch((m ? m[1] : urlQuery).replace(/\b(jobs?|roles?|positions?|openings?)\b/gi, '').replace(/\s+/g, ' ').trim())
    setLocation(m ? m[2].trim() : '')
  }, [urlQuery])

  const runQuery = (e?: FormEvent) => {
    e?.preventDefault()
    // "python developer in Bangalore" -> search "python developer", location "Bangalore"
    const m = query.trim().match(/^(.*?)\s+(?:in|near|around|at)\s+(.+)$/i)
    setSearch((m ? m[1] : query).replace(/\b(jobs?|roles?|positions?|openings?)\b/gi, '').replace(/\s+/g, ' ').trim())
    setLocation(m ? m[2].trim() : '')
    document.getElementById('job-results')?.scrollIntoView({ behavior: 'smooth' })
  }
  const suggestions = ['product manager jobs in Bangalore', 'data analyst roles in Mumbai', 'frontend engineer contract openings', 'software developer jobs in Hyderabad', 'UX designer positions', 'project manager roles in Pune', 'marketing specialist jobs', 'customer success roles']

  return (
    <>
      <section className="mx-auto max-w-4xl pt-2 text-center" data-guide="page-header">
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-gray-400">AI Job Search <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300"><Sparkles className="h-3 w-3" />Beta</span></p>
        <h1 className="page-title mt-3 sm:!text-5xl">Describe your ideal role.<br />We will find it from:</h1>
        <ul className="mt-6 flex flex-wrap items-center justify-center gap-2.5" aria-label="Job sources">
          {SOURCES.filter((x) => x !== 'manual').map((x) => <li key={x} className="inline-flex items-center gap-2 rounded-full border border-gray-800 bg-gray-900 px-4 py-2 text-sm font-semibold capitalize text-gray-200 shadow-sm"><PlatformLogo platform={x} size="h-6 w-6 text-[10px]" />{x}</li>)}
          <li className="rounded-full bg-brand-300 px-4 py-2 text-sm font-semibold text-gray-950">+ your own jobs</li>
        </ul>
        <form onSubmit={runQuery} className="mx-auto mt-8 rounded-3xl border border-gray-800 bg-gray-900 p-3 text-left shadow-card">
          <div className="flex items-center gap-3 rounded-2xl bg-gray-950 px-4 py-3">
            <Search className="h-5 w-5 shrink-0 text-gray-500" />
            <input className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-gray-500" placeholder="e.g. Python developer in Bangalore" aria-label="Describe your ideal role" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 rounded-2xl bg-gray-950 px-4 py-3 text-sm">
            <FileText className="h-4 w-4 shrink-0 text-gray-500" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">AI resume</span>
            <span className="min-w-0 flex-1 truncate font-semibold text-gray-100">{resumeName ?? 'No resume uploaded — matches use your profile skills'}</span>
            <button type="button" className="rounded-lg border border-gray-700 bg-gray-900 px-3 py-1 text-xs font-semibold hover:bg-gray-800" onClick={() => openSettings('profile')}>{resumeName ? 'Change' : 'Upload'}</button>
          </div>
          <button className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-300 py-3.5 font-bold text-gray-950 transition hover:bg-brand-200">Search<ArrowRight className="h-4 w-4" /></button>
        </form>
        <ul className="mx-auto mt-5 flex max-w-3xl flex-wrap justify-center gap-2">
          {suggestions.map((x) => <li key={x}><button type="button" className="rounded-full border border-gray-800 bg-gray-900/70 px-4 py-2 text-sm text-gray-300 hover:border-brand-400 hover:text-brand-300" onClick={() => { setQuery(x); const m = x.match(/^(.*?)\s+(?:in|near)\s+(.+)$/i); setSearch((m ? m[1] : x).replace(/\b(jobs?|roles?|positions?|openings?)\b/gi, '').trim()); setLocation(m ? m[2] : '') }}>{x}</button></li>)}
        </ul>
      </section>

      <div id="job-results" className="mb-4 mt-10 flex flex-wrap items-center justify-between gap-3 scroll-mt-4">
        <h2 className="text-xl font-extrabold text-gray-100">{search || location ? 'Results' : sort === 'match' ? 'Recommended for you' : 'Most recent jobs'}<span className="ml-2 text-sm font-medium text-gray-400">{refreshing ? 'Updating…' : jobs ? `${jobs.length}${more ? '+' : ''} job${jobs.length === 1 ? '' : 's'}` : ''}</span></h2>
        <div className="flex flex-wrap gap-2"><button className="btn-secondary rounded-xl" onClick={refreshFeed} disabled={syncing}><RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />Fetch live jobs</button><button className="btn-primary rounded-xl" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add job</button></div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Sort results">
        <Pill active={sort === 'match'} onClick={() => setSort('match')}><Sparkles className="mr-1.5 inline h-3.5 w-3.5" />Recommended</Pill>
        <Pill active={sort === 'recent'} onClick={() => setSort('recent')}>Most recent</Pill>
        <span className="text-xs text-gray-400">{sort === 'match' ? `Ranked by your resume skills. Recommended = ${auto.min}%+ match${auto.on ? ' — the jobs auto-apply picks at each server check.' : ' (the same minimum auto-apply uses).'}` : 'Newest listings first.'}</span>
      </div>

      <FilterBar active={!!(search || location || source || sort !== 'match' || hideApplied)} onClear={() => { setSearch(''); setLocation(''); setQuery(''); setSource(''); setSort('match'); setHideApplied(false) }} summary={undefined}>
        <FilterField label="Search"><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" /><input type="search" className="input pl-9" placeholder="Title, company or skill" value={search} onChange={(e) => setSearch(e.target.value)} /></div></FilterField>
        <FilterField label="Location"><div className="relative"><MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" /><input className="input pl-9" placeholder="Location" value={location} onChange={(e) => setLocation(e.target.value)} /></div></FilterField>
        <FilterChips label="Platform" value={source} onChange={setSource} wide options={[{ value: '', label: 'All platforms' }, ...SOURCES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))]} />
        <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={hideApplied} onChange={(e) => setHideApplied(e.target.checked)} className="h-4 w-4 rounded border-gray-700 text-brand-400" />Hide jobs I've applied to</label>
      </FilterBar>

      {!jobs ? <PageLoader variant="jobs" /> : jobs.length === 0 ? (
        <div className="card"><EmptyState icon={<Search className="h-6 w-6" />} title="No jobs found" text="Try different filters, or add a job you found elsewhere." /></div>
      ) : (
        <div className="space-y-4">
          {jobs.map((j) => {
            const recommended = sort === 'match' && (j.match_score ?? 0) >= auto.min
            return (
            <article key={j.id} className={`card flex flex-col gap-4 p-5 transition hover:shadow-lift sm:flex-row sm:items-start ${recommended ? 'border-brand-300/60 ring-1 ring-brand-300/30' : ''}`}>
              <PlatformLogo platform={j.source} size="h-12 w-12" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold">{j.title}</h3>
                  {recommended && <span className="badge bg-brand-300 text-gray-950 ring-brand-300"><Sparkles className="h-3 w-3" />Recommended</span>}
                  <MatchBadge score={j.match_score} />
                  {j.is_remote && <span className="badge bg-teal-500/10 text-teal-300 ring-teal-500/30">Remote</span>}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-400">
                  <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" />{j.company}</span>
                  {j.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{j.location}</span>}
                  {salary(j) && <span className="inline-flex items-center gap-1"><Wallet className="h-3.5 w-3.5" />{salary(j)}</span>}
                  {j.job_type && <span>{JOB_TYPE_LABEL[j.job_type] ?? j.job_type}</span>}
                  <span>{timeAgo(j.posted_date)}</span>
                </div>
                {recommended && !j.applied && auto.on && <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300"><Bot className="h-3.5 w-3.5" />Auto-apply will queue this at the next server check</p>}
                {recommended && j.matched_skills.length > 0 && <p className="mt-2 text-sm text-brand-200">Why: matches your skills in {j.matched_skills.slice(0, 4).join(', ')}{j.matched_skills.length > 4 ? ` +${j.matched_skills.length - 4} more` : ''}.</p>}
                {j.skills.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {j.skills.slice(0, 8).map((s) => <span key={s} className={`badge ${j.matched_skills.includes(s) ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30' : 'bg-gray-800/50 text-gray-300 ring-gray-700'}`}>{s}</span>)}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-stretch">
                {j.applied ? (
                  <Link to="/applications" className="btn-secondary rounded-xl text-emerald-300"><CheckCircle2 className="h-4 w-4" />In My Jobs</Link>
                ) : (
                  <>
                    <button className="btn-primary rounded-xl" onClick={() => apply(j)} disabled={applying === j.id || saving === j.id}>{applying === j.id && <Spinner />}Apply</button>
                    <button className="btn-secondary rounded-xl" onClick={() => save(j)} disabled={applying === j.id || saving === j.id}>{saving === j.id ? <Spinner /> : <Bookmark className="h-4 w-4" />}Save</button>
                  </>
                )}
                <div className="flex gap-2">
                  <Link to={`/resume/tools?tab=tailor&job=${j.id}&title=${encodeURIComponent(j.title)}&company=${encodeURIComponent(j.company)}`} className="btn-secondary btn-sm flex-1" aria-label="Tailor resume for this job" title="Tailor resume"><Wand2 className="h-3.5 w-3.5" /></Link>
                  {j.external_link && <a href={j.external_link} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm flex-1" aria-label="Open original posting"><ExternalLink className="h-3.5 w-3.5" /></a>}
                  {j.is_own && <button className="btn-danger btn-sm flex-1" onClick={() => remove(j)} aria-label="Delete job"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              </div>
            </article>
            )
          })}
          {more && <div className="text-center"><button className="btn-secondary" onClick={loadMore} disabled={loadingMore || refreshing}>{loadingMore && <Spinner />}Load more</button></div>}
        </div>
      )}

      <AddJobModal open={adding} onClose={() => setAdding(false)} onAdded={(j) => { setJobs((l) => [j, ...(l ?? [])]); setAdding(false) }} />
    </>
  )
}

export function AddJobModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (j: Job) => void }) {
  const empty = { title: '', company: '', location: '', link: '', description: '', type: '' as JobType | '', remote: false }
  const [f, setF] = useState(empty)
  const [skills, setSkills] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const linkErr = f.link.trim() && !/^https?:\/\//i.test(f.link.trim()) ? 'Link must start with http:// or https://' : ''
  const valid = f.title.trim().length >= 2 && f.company.trim().length > 0 && !linkErr

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    setBusy(true)
    try {
      const j = await jobsApi.create({ title: f.title.trim(), company: f.company.trim(), location: f.location.trim() || undefined, external_link: f.link.trim() || undefined, description: f.description.trim() || undefined, job_type: f.type || undefined, is_remote: f.remote, skills, source: 'manual' })
      onAdded(j)
      setF(empty)
      setSkills([])
      toast.success('Job added.')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} title="Add a job" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Job title"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Company"><input className="input" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location"><input className="input" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></Field>
          <Field label="Type">
            <select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as JobType | '' })}>
              <option value="">Any</option>
              {Object.entries(JOB_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Posting link" error={linkErr}><input className="input" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://" /></Field>
        <Field label="Skills"><TagInput value={skills} onChange={setSkills} placeholder="Add skills" /></Field>
        <Field label="Description"><textarea className="input min-h-[80px]" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.remote} onChange={(e) => setF({ ...f, remote: e.target.checked })} className="h-4 w-4 rounded border-gray-700 text-brand-400" />Remote role</label>
        <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !valid}>{busy && <Spinner />}Add job</button></div>
      </form>
    </Modal>
  )
}
