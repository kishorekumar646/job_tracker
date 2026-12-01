// Author: Kishore Kumar
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PenLine } from 'lucide-react'
import { toolsApi } from '../api'
import { errorMessage } from '../api/client'
import { PageHeader, Spinner } from '../components/ui'
import { DocumentEditor, DocumentList, DownloadBar, QuotaHint } from '../components/tools/DocumentTools'
import { toast } from '../store/toastStore'
import type { CareerDocument, ToolsUsage } from '../types'

const TONES = [
  { id: 'professional', label: 'Professional' },
  { id: 'enthusiastic', label: 'Enthusiastic' },
  { id: 'concise', label: 'Concise' },
]

export default function CoverLetters() {
  const [params] = useSearchParams()
  const [letters, setLetters] = useState<CareerDocument[]>([])
  const [resumes, setResumes] = useState<CareerDocument[]>([])
  const [usage, setUsage] = useState<ToolsUsage | null>(null)
  const [source, setSource] = useState<string>(params.get('doc') ?? '')
  const [jobTitle, setJobTitle] = useState('')
  const [company, setCompany] = useState('')
  const [manager, setManager] = useState('')
  const [jd, setJd] = useState('')
  const [tone, setTone] = useState('professional')
  const [busy, setBusy] = useState(false)
  const [latest, setLatest] = useState<CareerDocument | null>(null)
  const [open, setOpen] = useState<CareerDocument | null>(null)

  const reloadUsage = useCallback(() => toolsApi.usage().then(setUsage).catch(() => undefined), [])
  useEffect(() => {
    void reloadUsage()
    toolsApi.documents('cover_letter').then(setLetters).catch((e) => toast.error(errorMessage(e)))
    toolsApi.documents('resume').then((r) => {
      setResumes(r)
      const picked = r.find((d) => String(d.id) === params.get('doc'))
      if (picked) {
        setJobTitle((v) => v || picked.job_title || '')
        setCompany((v) => v || picked.company || '')
      }
    }).catch(() => undefined)
  }, [params, reloadUsage])

  const generate = async () => {
    setBusy(true)
    try {
      const doc = await toolsApi.coverLetter({
        job_description: jd.trim() || undefined, job_title: jobTitle.trim(), company: company.trim(), tone,
        hiring_manager: manager.trim() || undefined, resume_document_id: source ? Number(source) : undefined,
      })
      setLatest(doc)
      setLetters((l) => [doc, ...l])
      void reloadUsage()
    } catch (e) { toast.error(errorMessage(e)) }
    finally { setBusy(false) }
  }

  const quota = usage?.usage.find((u) => u.feature === 'cover_letter')
  const sourceDoc = resumes.find((d) => String(d.id) === source)
  const needsResume = !source && usage && !usage.has_resume
  const jdNeeded = !(source && sourceDoc) || jd.trim().length > 0

  return (
    <>
      <PageHeader title="Cover letters" subtitle="Generate a focused cover letter from your resume for any role, then edit and download it." />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          <div className="card card-pad space-y-3" data-guide="workspace">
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
              {needsResume && <p className="mt-1 text-xs text-amber-400">Upload a resume in Settings → Profile, or tailor one in Resume studio first.</p>}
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
              {TONES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={tone === t.id} onClick={() => setTone(t.id)} className={`rounded-full px-3 py-1 text-sm ${tone === t.id ? 'bg-brand-500 text-white' : 'bg-gray-800 text-gray-300'}`}>{t.label}</button>)}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-primary" disabled={busy || !jobTitle.trim() || !company.trim() || (jdNeeded && jd.trim().length < 80) || !!needsResume} onClick={generate}>
                {busy ? <Spinner /> : <PenLine className="h-4 w-4" />}Generate cover letter
              </button>
              {quota && <QuotaHint used={quota.used} limit={quota.limit} noun="cover letters" />}
            </div>
          </div>
          {latest && (
            <div className="card card-pad space-y-3">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-white">{latest.title}</h3><button type="button" className="btn-secondary btn-sm" onClick={() => setOpen(latest)}>Edit</button></div>
              <pre className="whitespace-pre-wrap rounded-lg bg-gray-900/60 p-4 font-sans text-sm leading-relaxed text-gray-200">{latest.content}</pre>
              <DownloadBar content={latest.content} kind="cover_letter" title={latest.title} template={latest.template} />
            </div>
          )}
        </div>
        <div className="card card-pad h-fit">
          <h3 className="mb-2 text-sm font-semibold text-white">Saved cover letters</h3>
          <DocumentList docs={letters} onOpen={setOpen} empty="Your cover letters will appear here." />
        </div>
      </div>
      {open && <DocumentEditor doc={open} onClose={() => setOpen(null)}
        onSaved={(d) => { setLetters((l) => l.map((x) => (x.id === d.id ? d : x))); setOpen(d); if (latest?.id === d.id) setLatest(d) }}
        onDeleted={(id) => { setLetters((l) => l.filter((x) => x.id !== id)); if (latest?.id === id) setLatest(null) }} />}
    </>
  )
}
