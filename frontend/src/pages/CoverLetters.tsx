// Author: Kishore Kumar
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Building2, Briefcase, Download, FilePlus2, Pencil, PenLine, Plus, Trash2 } from 'lucide-react'
import { toolsApi } from '../api'
import { errorMessage } from '../api/client'
import { Modal, PageHeader, PageLoader, Spinner } from '../components/ui'
import { DocThumb, formatUpdated, RowMenu, SearchBox } from '../components/ui/jobsuit'
import { DocumentEditor, QuotaHint } from '../components/tools/DocumentTools'
import { toast } from '../store/toastStore'
import type { CareerDocument, ToolsUsage } from '../types'

const TONES = [
  { id: 'professional', label: 'Professional' },
  { id: 'enthusiastic', label: 'Enthusiastic' },
  { id: 'concise', label: 'Concise' },
]

export default function CoverLetters() {
  const [params, setParams] = useSearchParams()
  const [letters, setLetters] = useState<CareerDocument[] | null>(null)
  const [resumes, setResumes] = useState<CareerDocument[]>([])
  const [usage, setUsage] = useState<ToolsUsage | null>(null)
  const [query, setQuery] = useState('')
  const [source, setSource] = useState<string>(params.get('doc') ?? '')
  const [jobTitle, setJobTitle] = useState('')
  const [company, setCompany] = useState('')
  const [manager, setManager] = useState('')
  const [jd, setJd] = useState('')
  const [tone, setTone] = useState('professional')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<CareerDocument | null>(null)
  const creating = params.get('action') === 'create' || !!params.get('doc')
  const setCreating = (v: boolean) => {
    const next = new URLSearchParams(params)
    if (v) next.set('action', 'create'); else { next.delete('action'); next.delete('doc') }
    setParams(next, { replace: true })
  }

  const reloadUsage = useCallback(() => toolsApi.usage().then(setUsage).catch(() => undefined), [])
  useEffect(() => {
    void reloadUsage()
    toolsApi.documents('cover_letter').then(setLetters).catch((e) => { toast.error(errorMessage(e)); setLetters([]) })
    toolsApi.documents('resume').then((r) => {
      setResumes(r)
      const picked = r.find((d) => String(d.id) === params.get('doc'))
      if (picked) { setJobTitle((v) => v || picked.job_title || ''); setCompany((v) => v || picked.company || '') }
    }).catch(() => undefined)
  }, [params, reloadUsage])

  const generate = async () => {
    setBusy(true)
    try {
      const doc = await toolsApi.coverLetter({
        job_description: jd.trim() || undefined, job_title: jobTitle.trim(), company: company.trim(), tone,
        hiring_manager: manager.trim() || undefined, resume_document_id: source ? Number(source) : undefined,
      })
      setLetters((l) => [doc, ...(l ?? [])])
      setCreating(false)
      setOpen(doc)
      setJd('')
      void reloadUsage()
    } catch (e) { toast.error(errorMessage(e)) }
    finally { setBusy(false) }
  }

  const remove = (d: CareerDocument) => {
    if (!window.confirm(`Delete "${d.title}"? This cannot be undone.`)) return
    toolsApi.deleteDocument(d.id).then(() => setLetters((l) => l?.filter((x) => x.id !== d.id) ?? l)).catch((e) => toast.error(errorMessage(e)))
  }

  const quota = usage?.usage.find((u) => u.feature === 'cover_letter')
  const sourceDoc = resumes.find((d) => String(d.id) === source)
  const needsResume = !source && usage && !usage.has_resume
  const jdNeeded = !(source && sourceDoc) || jd.trim().length > 0
  const shown = (letters ?? []).filter((d) => `${d.title} ${d.job_title ?? ''} ${d.company ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <>
      <PageHeader title="Cover Letters" subtitle="Create personalized cover letters for your job applications. Each cover letter can be tailored to specific job descriptions and companies."
        action={<button type="button" className="btn-primary rounded-xl px-5 py-3" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />Cover Letter</button>} />

      {!letters ? <PageLoader variant="cards" /> : (
        <section className="card p-5 sm:p-6" data-guide="workspace">
          {letters.length > 0 && <SearchBox className="mb-5 max-w-xl" value={query} onChange={setQuery} placeholder="Search cover letters by title, role, or company…" />}
          <div className="grid gap-5 lg:grid-cols-2">
            {shown.map((d) => (
              <article key={d.id} className="flex gap-5 rounded-xl p-1">
                <button type="button" className="w-36 shrink-0 self-start sm:w-44" onClick={() => setOpen(d)} aria-label={`Open ${d.title}`}><DocThumb text={d.content} template={d.template} /></button>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex items-start gap-2">
                    <h2 className="min-w-0 flex-1 truncate text-xl font-extrabold text-gray-100" title={d.title}>{d.title}</h2>
                    <button type="button" aria-label="Edit cover letter" className="rounded-md p-1 text-gray-500 hover:bg-gray-800" onClick={() => setOpen(d)}><Pencil className="h-4 w-4" /></button>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl bg-brand-400/10 px-3 py-2"><Briefcase className="h-5 w-5 shrink-0 text-brand-300" /><div className="min-w-0"><p className="text-xs font-bold text-gray-100">Role</p><p className="truncate text-sm text-gray-300">{d.job_title || '—'}</p></div></div>
                  <div className="flex items-center gap-3 rounded-xl bg-gray-950 px-3 py-2"><Building2 className="h-5 w-5 shrink-0 text-gray-500" /><div className="min-w-0"><p className="text-xs font-bold text-gray-100">Company</p><p className="truncate text-sm text-gray-300">{d.company || '—'}</p></div></div>
                  <div className="mt-auto flex items-end justify-between gap-2">
                    <div><p className="text-xs text-gray-400">Last updated</p><p className="text-sm text-gray-300">{formatUpdated(d.updated_at)}</p></div>
                    <RowMenu items={[
                      { label: 'Edit', icon: <Pencil className="h-4 w-4" />, onClick: () => setOpen(d) },
                      { label: 'Download PDF', icon: <Download className="h-4 w-4" />, onClick: () => void toolsApi.download({ content: d.content, format: 'pdf', template: d.template, kind: 'cover_letter', title: d.title }).catch((e) => toast.error(errorMessage(e))) },
                      { label: 'Delete', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => remove(d) },
                    ]} />
                  </div>
                </div>
              </article>
            ))}
            <button type="button" onClick={() => setCreating(true)} className="flex min-h-[16rem] gap-5 rounded-xl p-1 text-left">
              <span className="flex w-36 shrink-0 items-center justify-center self-stretch rounded-lg border-2 border-dashed border-gray-700 bg-gray-950/50 sm:w-44"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-800 text-gray-400"><FilePlus2 className="h-6 w-6" /></span></span>
              <span><span className="block text-xl font-extrabold text-gray-100">New Cover Letter</span><span className="mt-2 block text-gray-400">Paste the job description and let AI create a personalized cover letter in minutes.</span></span>
            </button>
          </div>
          {letters.length > 0 && shown.length === 0 && <p className="mt-4 text-center text-sm text-gray-400">No cover letters match “{query}”.</p>}
        </section>
      )}

      <Modal open={creating} title="New cover letter" onClose={() => setCreating(false)}>
        <div className="space-y-3">
          <div>
            <label className="label" htmlFor="cl-src">Write from</label>
            <select id="cl-src" className="input" value={source} onChange={(e) => {
              setSource(e.target.value)
              const d = resumes.find((x) => String(x.id) === e.target.value)
              if (d) { setJobTitle(d.job_title ?? ''); setCompany(d.company ?? '') }
            }}>
              <option value="">My uploaded resume</option>
              {resumes.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
            </select>
            {needsResume && <p className="mt-1 text-xs text-amber-400">Upload a resume in Settings → Profile, or tailor one in My Resumes first.</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="cl-title">Job title</label><input id="cl-title" className="input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} /></div>
            <div><label className="label" htmlFor="cl-company">Company</label><input id="cl-company" className="input" value={company} onChange={(e) => setCompany(e.target.value)} /></div>
          </div>
          <div><label className="label" htmlFor="cl-mgr">Hiring manager (optional)</label><input id="cl-mgr" className="input" value={manager} onChange={(e) => setManager(e.target.value)} placeholder="e.g. Ms. Priya Rao" /></div>
          <div>
            <label className="label" htmlFor="cl-jd">Job description</label>
            <textarea id="cl-jd" className="input min-h-[140px] text-sm" value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Paste the job description (at least 80 characters)" />
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tone">
            {TONES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={tone === t.id} onClick={() => setTone(t.id)} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${tone === t.id ? 'border-brand-300 bg-brand-300 text-gray-950' : 'border-gray-700 bg-gray-900 text-gray-300'}`}>{t.label}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary rounded-xl" disabled={busy || !jobTitle.trim() || !company.trim() || (jdNeeded && jd.trim().length < 80) || !!needsResume} onClick={generate}>
              {busy ? <Spinner /> : <PenLine className="h-4 w-4" />}Generate cover letter
            </button>
            {quota && <QuotaHint used={quota.used} limit={quota.limit} noun="cover letters" />}
          </div>
        </div>
      </Modal>

      {open && <DocumentEditor doc={open} onClose={() => setOpen(null)}
        onSaved={(d) => { setLetters((l) => l?.map((x) => (x.id === d.id ? d : x)) ?? l); setOpen(d) }}
        onDeleted={(id) => setLetters((l) => l?.filter((x) => x.id !== id) ?? l)} />}
    </>
  )
}
