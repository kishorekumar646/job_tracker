// Author: Kishore Kumar
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { Bookmark, Bot, Briefcase, CalendarDays, CheckCircle2, ExternalLink, FileText, MapPin, Pencil, Plus, Send, Trash2, UserCheck, XCircle, Zap } from 'lucide-react'
import { applicationsApi } from '../api'
import { errorMessage } from '../api/client'
import { Field, Modal, PageHeader, PageLoader, Spinner, STATUS_META } from '../components/ui'
import { RowMenu, SearchBox } from '../components/ui/jobsuit'
import { AddJobModal } from './Jobs'
import { toast } from '../store/toastStore'
import type { Application, ApplicationStatus } from '../types'
import { useDataRefresh } from '../hooks/useDataRefresh'

const toLocalInput = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16) : '')

// Five stages like the Jobsuit board, mapped onto the app's existing application statuses.
const COLUMNS: { id: string; label: string; to: ApplicationStatus; statuses: ApplicationStatus[]; icon: typeof Bookmark; bar: string; empty: string }[] = [
  { id: 'saved', label: 'Saved', to: 'to_apply', statuses: ['to_apply'], icon: Bookmark, bar: 'bg-gray-600', empty: 'Jobs you save from AI Job Search land here.' },
  { id: 'applied', label: 'Applied', to: 'applied', statuses: ['applied', 'shortlisted'], icon: Send, bar: 'bg-teal-500', empty: 'Move jobs here once your application is sent.' },
  { id: 'interviewing', label: 'Interviewing', to: 'interview_scheduled', statuses: ['interview_scheduled', 'interview_completed'], icon: UserCheck, bar: 'bg-amber-500', empty: 'Keep active interview processes organized here.' },
  { id: 'offered', label: 'Offered', to: 'offer', statuses: ['offer'], icon: CheckCircle2, bar: 'bg-emerald-500', empty: 'Offers you receive will be collected here.' },
  { id: 'rejected', label: 'Rejected', to: 'rejected', statuses: ['rejected', 'withdrawn'], icon: XCircle, bar: 'bg-rose-500', empty: 'Archive applications that did not move forward.' },
]

const dateOf = (a: Application) => new Date(a.applied_at).getTime()

export default function Applications() {
  const [items, setItems] = useState<Application[] | null>(null)
  const [search, setSearch] = useState('')
  const [company, setCompany] = useState('')
  const [since, setSince] = useState<'any' | '7' | '30'>('any')
  const [newest, setNewest] = useState(true)
  const [editing, setEditing] = useState<Application | null>(null)
  const [params, setParams] = useSearchParams()
  const [addTo, setAddTo] = useState<ApplicationStatus | null>(params.get('action') === 'add' ? 'to_apply' : null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [overCol, setOverCol] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const revision = useDataRefresh()

  useEffect(() => {
    let active = true
    applicationsApi.list({})
      .then((rows) => { if (active) setItems(rows) })
      .catch((e) => { if (active) { toast.error(errorMessage(e)); setItems([]) } })
    return () => { active = false }
  }, [revision, reload])

  const companies = useMemo(() => [...new Set((items ?? []).map((a) => a.job.company))].sort((a, b) => a.localeCompare(b)), [items])
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const cutoff = since === 'any' ? 0 : Date.now() - Number(since) * 86_400_000
    return (items ?? [])
      .filter((a) => (!q || `${a.job.title} ${a.job.company}`.toLowerCase().includes(q)) && (!company || a.job.company === company) && dateOf(a) >= cutoff)
      .sort((a, b) => (newest ? dateOf(b) - dateOf(a) : dateOf(a) - dateOf(b)))
  }, [items, search, company, since, newest])

  const move = async (a: Application, to: ApplicationStatus) => {
    if (a.status === to) return
    const before = items
    setItems((l) => l?.map((x) => (x.id === a.id ? { ...x, status: to } : x)) ?? l)
    try {
      const u = await applicationsApi.update(a.id, { status: to })
      setItems((l) => l?.map((x) => (x.id === u.id ? u : x)) ?? l)
    } catch (e) {
      setItems(before)
      toast.error(errorMessage(e))
    }
  }

  const remove = async (a: Application) => {
    if (!window.confirm(`Remove ${a.job.title} at ${a.job.company} from My Jobs?`)) return
    try {
      await applicationsApi.remove(a.id)
      setItems((l) => l?.filter((x) => x.id !== a.id) ?? l)
      toast.info('Job removed.')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const closeAdd = () => { setAddTo(null); if (params.get('action')) { const n = new URLSearchParams(params); n.delete('action'); setParams(n, { replace: true }) } }
  const onAdded = async (jobId: number) => {
    const status = addTo ?? 'to_apply'
    closeAdd()
    try { await applicationsApi.create({ job_id: jobId, status }); setReload((n) => n + 1) }
    catch (e) { toast.error(errorMessage(e)) }
  }

  if (!items) return <><PageHeader title="My Jobs" subtitle="Track your applications across each stage" /><PageLoader variant="applications" /></>

  return (
    <>
      <PageHeader title="My Jobs" subtitle={`Track your applications across each stage · ${items.length} job${items.length === 1 ? '' : 's'}`}
        action={<div className="flex flex-wrap gap-2"><Link to="/auto-apply" className="btn-secondary rounded-xl px-4 py-3"><Bot className="h-4 w-4" />Auto-apply</Link><button type="button" className="btn-primary rounded-xl px-5 py-3" onClick={() => setAddTo('to_apply')}><Plus className="h-4 w-4" />Add Job</button></div>} />

      <div className="card mb-5 flex flex-wrap items-center gap-3 p-3" role="search" data-guide="workspace">
        <SearchBox className="min-w-[14rem] flex-1" value={search} onChange={setSearch} placeholder="Search jobs or companies" />
        <select className="input w-auto rounded-xl" aria-label="Filter by company" value={company} onChange={(e) => setCompany(e.target.value)}><option value="">All companies</option>{companies.map((c) => <option key={c}>{c}</option>)}</select>
        <select className="input w-auto rounded-xl" aria-label="Filter by date added" value={since} onChange={(e) => setSince(e.target.value as typeof since)}><option value="any">Any date</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select>
        <select className="input w-auto rounded-xl" aria-label="Sort jobs" value={newest ? 'new' : 'old'} onChange={(e) => setNewest(e.target.value === 'new')}><option value="new">Newest first</option><option value="old">Oldest first</option></select>
        <span className="ml-auto text-xs text-gray-400">{visible.length} of {items.length}</span>
      </div>

      <div className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-4">
        {COLUMNS.map((col) => {
          const rows = visible.filter((a) => col.statuses.includes(a.status))
          const Icon = col.icon
          return (
            <section key={col.id} aria-label={col.label}
              onDragOver={(e) => { if (dragId != null) { e.preventDefault(); setOverCol(col.id) } }}
              onDragLeave={() => setOverCol((c) => (c === col.id ? null : c))}
              onDrop={(e) => { e.preventDefault(); setOverCol(null); const a = items.find((x) => x.id === dragId); setDragId(null); if (a) void move(a, col.to) }}
              className={`w-[19rem] shrink-0 snap-start overflow-hidden rounded-2xl border bg-gray-900/70 transition ${overCol === col.id ? 'border-brand-400 ring-2 ring-brand-400/30' : 'border-gray-800'}`}>
              <div className={`h-1 ${col.bar}`} />
              <header className="flex items-center gap-2 px-4 py-3">
                <Icon className="h-4 w-4 text-gray-400" /><h2 className="font-bold text-gray-100">{col.label}</h2>
                <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-bold text-gray-300">{rows.length}</span>
                <button type="button" aria-label={`Add job to ${col.label}`} className="ml-auto rounded-md p-1 text-gray-400 hover:bg-gray-800" onClick={() => setAddTo(col.to)}><Plus className="h-4 w-4" /></button>
              </header>
              <div className="space-y-3 px-3 pb-3">
                {rows.length === 0 && (
                  <div className="flex flex-col items-center px-4 py-8 text-center">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-800 text-gray-400"><FileText className="h-5 w-5" /></span>
                    <p className="mt-3 text-sm font-bold text-gray-200">No jobs in {col.label}</p>
                    <p className="mt-1 text-xs text-gray-400">{col.empty}</p>
                    <button type="button" className="mt-3 inline-flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-gray-800" onClick={() => setAddTo(col.to)}><Plus className="h-3 w-3" />Add job</button>
                  </div>
                )}
                {rows.map((a) => (
                  <article key={a.id} draggable onDragStart={(e) => { setDragId(a.id); e.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => { setDragId(null); setOverCol(null) }}
                    className={`cursor-grab rounded-xl border border-gray-800 bg-gray-900 p-3 shadow-sm transition hover:shadow-card active:cursor-grabbing ${dragId === a.id ? 'opacity-50' : ''}`}>
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-800 text-sm font-bold text-gray-300" aria-hidden="true">{(a.job.company[0] ?? '?').toUpperCase()}</span>
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-2 text-sm font-bold leading-snug text-gray-100">{a.job.title}</h3>
                        <p className="truncate text-sm text-gray-400">{a.job.company}</p>
                      </div>
                      <RowMenu label={`Actions for ${a.job.title}`} items={[
                        { label: 'Edit details', icon: <Pencil className="h-4 w-4" />, onClick: () => setEditing(a) },
                        ...COLUMNS.filter((c) => !c.statuses.includes(a.status)).map((c) => ({ label: `Move to ${c.label}`, icon: <c.icon className="h-4 w-4" />, onClick: () => void move(a, c.to) })),
                        { label: 'Remove', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => void remove(a) },
                      ]} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-gray-400">
                      {a.job.location ? <span className="inline-flex min-w-0 items-center gap-1"><MapPin className="h-3 w-3 shrink-0" /><span className="truncate">{a.job.location}</span></span> : <span />}
                      <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" />{new Date(a.applied_at).toLocaleDateString('en-GB')}</span>
                    </div>
                    {col.statuses.length > 1 && <p className="mt-1.5 text-[11px] font-semibold text-gray-500">{STATUS_META[a.status]?.label}</p>}
                    {a.auto_applied && <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-violet-300"><Zap className="h-3 w-3" />{a.status === 'to_apply' ? 'Queued by auto-apply — open the posting to submit' : 'Auto-applied'}</p>}
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-800 pt-2.5">
                      <Link to={`/resume/tools?tab=tailor&job=${a.job.id}&title=${encodeURIComponent(a.job.title)}&company=${encodeURIComponent(a.job.company)}`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-400/10 px-2.5 py-1.5 text-xs font-bold text-brand-300 hover:bg-brand-400/20"><Zap className="h-3.5 w-3.5" />Tailor resume</Link>
                      {a.job.external_link && <a href={a.job.external_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-gray-400 hover:text-gray-200">View posting<ExternalLink className="h-3 w-3" /></a>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )
        })}
      </div>

      {items.length === 0 && <p className="mt-2 flex items-center justify-center gap-2 text-sm text-gray-400"><Briefcase className="h-4 w-4" />Nothing tracked yet — <Link to="/jobs" className="font-semibold text-brand-300">find jobs with AI Job Search</Link> or add one yourself.</p>}

      <AddJobModal open={addTo != null} onClose={closeAdd} onAdded={(j) => void onAdded(j.id)} />
      {editing && <EditModal app={editing} onClose={() => setEditing(null)} onSaved={(u) => { setItems((l) => l?.map((x) => (x.id === u.id ? u : x)) ?? l); setEditing(null) }} />}
    </>
  )
}

function EditModal({ app, onClose, onSaved }: { app: Application; onClose: () => void; onSaved: (a: Application) => void }) {
  const [status, setStatus] = useState<ApplicationStatus>(app.status)
  const [notes, setNotes] = useState(app.notes ?? '')
  const [interview, setInterview] = useState(toLocalInput(app.interview_date))
  const [offer, setOffer] = useState(app.offer_salary_lpa?.toString() ?? '')
  const [busy, setBusy] = useState(false)
  const offerErr = offer.trim() !== '' && (Number.isNaN(Number(offer)) || Number(offer) < 0) ? 'Enter a valid amount' : ''

  const save = async () => {
    if (offerErr) return
    const o = offer.trim() === '' ? null : Number(offer)
    setBusy(true)
    try {
      onSaved(await applicationsApi.update(app.id, { status, notes: notes.trim() || null, interview_date: interview ? new Date(interview).toISOString() : null, offer_salary_lpa: o }))
      toast.success('Application updated.')
    } catch (e) {
      toast.error(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Modal open title={`${app.job.title} · ${app.job.company}`} onClose={onClose}>
      <div className="space-y-4">
        <Field label="Status">
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus)}>
            {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Interview date"><input type="datetime-local" className="input" value={interview} onChange={(e) => setInterview(e.target.value)} /></Field>
          <Field label="Offer (LPA)" error={offerErr}><input className="input" inputMode="decimal" value={offer} onChange={(e) => setOffer(e.target.value)} /></Field>
        </div>
        <Field label="Notes"><textarea className="input min-h-[90px]" maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy || !!offerErr}>{busy && <Spinner />}Save</button></div>
      </div>
    </Modal>
  )
}
