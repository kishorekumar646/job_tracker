// Author: Kishore Kumar
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BookOpen, Download, FileSearch, Pencil, Plus, Trash2, Upload, Wand2, FileText } from 'lucide-react'
import { toolsApi } from '../api'
import { errorMessage } from '../api/client'
import { EmptyState, Modal, PageHeader, PageLoader } from '../components/ui'
import { DocThumb, formatUpdated, Pill, RowMenu, ScoreRing, SearchBox, strengthOf } from '../components/ui/jobsuit'
import { DocumentEditor } from '../components/tools/DocumentTools'
import { useSettingsStore } from '../store/settingsStore'
import { toast } from '../store/toastStore'
import type { CareerDocument, ToolsUsage } from '../types'

type Filter = 'all' | 'base' | 'tailored'

interface ResumeItem { key: string; doc: CareerDocument | null; title: string; subtitle: string; text: string; updated: string | null; score: number | null; base: boolean }

export function NewResumeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { openSettings } = useSettingsStore()
  const nav = useNavigate()
  const options = [
    { icon: Wand2, title: 'Tailor to a job', text: 'Paste a job description and get a resume matched to it.', go: () => nav('/resume/tools?tab=tailor') },
    { icon: FileSearch, title: 'Analyze my resume', text: 'Get an ATS score, keyword gaps and bullet-by-bullet fixes.', go: () => nav('/resume/tools?tab=analyze') },
    { icon: Upload, title: 'Upload a resume', text: 'Add your base resume (PDF or DOCX) to your profile.', go: () => openSettings('profile') },
    { icon: BookOpen, title: 'Start from the library', text: 'Browse role-based starter templates and download them.', go: () => nav('/resume-library') },
  ]
  return (
    <Modal open={open} title="Create a resume" onClose={onClose}>
      <ul className="space-y-2.5">
        {options.map(({ icon: Icon, title, text, go }) => (
          <li key={title}>
            <button type="button" onClick={() => { onClose(); go() }} className="flex w-full items-center gap-4 rounded-xl border border-gray-800 p-4 text-left transition hover:border-brand-400 hover:bg-brand-400/5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-400/15 text-brand-300"><Icon className="h-5 w-5" /></span>
              <span><span className="block font-bold text-gray-100">{title}</span><span className="block text-sm text-gray-400">{text}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}

export default function MyResumes() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [docs, setDocs] = useState<CareerDocument[] | null>(null)
  const [base, setBase] = useState<{ text: string | null; filename: string | null } | null>(null)
  const [usage, setUsage] = useState<ToolsUsage | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<CareerDocument | null>(null)
  const creating = params.get('action') === 'create'

  useEffect(() => {
    toolsApi.documents('resume').then(setDocs).catch((e) => { toast.error(errorMessage(e)); setDocs([]) })
    toolsApi.resume().then(setBase).catch(() => setBase({ text: null, filename: null }))
    toolsApi.usage().then(setUsage).catch(() => undefined)
  }, [])

  const items = useMemo<ResumeItem[]>(() => {
    const out: ResumeItem[] = []
    if (base?.text) out.push({ key: 'base', doc: null, title: base.filename ?? 'My resume', subtitle: 'Base resume · uploaded to your profile', text: base.text, updated: null, score: null, base: true })
    for (const d of docs ?? []) {
      out.push({ key: String(d.id), doc: d, title: d.title, subtitle: `Tailored : ${[d.job_title, d.company].filter(Boolean).join(' at ') || 'custom resume'}`, text: d.content, updated: d.updated_at, score: d.score, base: false })
    }
    return out
  }, [base, docs])

  const counts = { all: items.length, base: items.filter((i) => i.base).length, tailored: items.filter((i) => !i.base).length }
  const shown = items.filter((i) => (filter === 'all' || (filter === 'base') === i.base) && `${i.title} ${i.subtitle}`.toLowerCase().includes(query.trim().toLowerCase()))
  const setCreating = (v: boolean) => { const next = new URLSearchParams(params); if (v) next.set('action', 'create'); else next.delete('action'); setParams(next, { replace: true }) }
  const download = (it: ResumeItem) => toolsApi.download({ content: it.text, format: 'pdf', template: it.doc?.template ?? 'classic', kind: 'resume', title: it.title }).catch((e) => toast.error(errorMessage(e)))

  if (!docs || !base) return <><PageHeader title="My Resume" subtitle="Create or import a resume, then analyze it or tailor it to any job — both tools live inside the resume editor." /><PageLoader variant="cards" /></>

  return (
    <>
      <PageHeader title="My Resume" subtitle="Create or import a resume, then analyze it or tailor it to any job — both tools live inside the resume editor."
        action={<button type="button" className="btn-primary rounded-xl px-5 py-3" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />New Resume</button>} />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Resume type">
          <Pill active={filter === 'all'} onClick={() => setFilter('all')}>All Resume · {counts.all}</Pill>
          <Pill active={filter === 'base'} onClick={() => setFilter('base')}>Base Resume · {counts.base}</Pill>
          <Pill active={filter === 'tailored'} onClick={() => setFilter('tailored')}>Tailored Resume · {counts.tailored}</Pill>
        </div>
        <SearchBox className="min-w-[16rem] flex-1 sm:max-w-md sm:flex-none" value={query} onChange={setQuery} placeholder="Search resumes by title, role, or company…" />
      </div>

      {items.length === 0 ? (
        <div className="card"><EmptyState icon={<FileText className="h-6 w-6" />} title="No resumes yet" text={usage && !usage.has_resume ? 'Upload your resume or tailor one to a job description to get started.' : 'Tailor your resume to a job to see it here.'}
          action={<button type="button" className="btn-primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />New Resume</button>} /></div>
      ) : shown.length === 0 ? (
        <div className="card"><EmptyState icon={<FileText className="h-6 w-6" />} title="No matching resumes" text="Try a different search or filter." /></div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2" data-guide="workspace">
          {shown.map((it) => {
            const st = strengthOf(it.score)
            const good = (it.score ?? 0) >= 80
            return (
              <article key={it.key} className="card flex gap-5 p-5 transition hover:shadow-lift">
                <button type="button" className="w-32 shrink-0 self-start sm:w-40" onClick={() => (it.doc ? setOpen(it.doc) : nav('/resume/tools?tab=analyze'))} aria-label={`Open ${it.title}`}><DocThumb text={it.text} template={it.doc?.template} /></button>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="min-w-0 truncate text-lg font-extrabold text-gray-100" title={it.title}>{it.title}</h2>
                    {it.doc && <button type="button" aria-label="Edit resume" className="shrink-0 rounded-md p-1 text-gray-500 hover:bg-gray-800 hover:text-gray-200" onClick={() => setOpen(it.doc)}><Pencil className="h-4 w-4" /></button>}
                  </div>
                  <p className="mt-1 truncate text-sm text-gray-400">{it.subtitle}</p>
                  {it.updated && <p className="mt-0.5 text-sm text-gray-400">Last updated {formatUpdated(it.updated)}</p>}
                  <div className="mt-3 flex items-center gap-3 rounded-xl border border-gray-800 p-3">
                    <ScoreRing value={it.score} size={56} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-100">Resume Strength: <span className={st.cls}>{st.label}</span></p>
                      <p className="text-xs text-gray-400">{it.score == null ? 'Run an analysis to see your ATS score.' : good ? 'Looks great — tailor it to a specific role.' : 'Complete the missing sections to strengthen your profile.'}</p>
                    </div>
                  </div>
                  <div className="mt-auto flex items-center gap-2 pt-3">
                    {good
                      ? <Link to="/resume/tools?tab=tailor" className="btn-primary flex-1 rounded-xl"><Wand2 className="h-4 w-4" />Tailor to a job</Link>
                      : <Link to={it.doc ? `/resume/tools?tab=analyze&doc=${it.doc.id}` : '/resume/tools?tab=analyze'} className="btn-secondary flex-1 rounded-xl border-brand-400 text-brand-300"><FileSearch className="h-4 w-4" />Improve Resume</Link>}
                    <RowMenu items={[
                      ...(it.doc ? [{ label: 'Edit', icon: <Pencil className="h-4 w-4" />, onClick: () => setOpen(it.doc) }] : []),
                      { label: 'Download PDF', icon: <Download className="h-4 w-4" />, onClick: () => void download(it) },
                      { label: 'Tailor to a job', icon: <Wand2 className="h-4 w-4" />, onClick: () => nav('/resume/tools?tab=tailor') },
                      ...(it.doc ? [{ label: 'Delete', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => { const d = it.doc!; if (window.confirm(`Delete "${d.title}"? This cannot be undone.`)) toolsApi.deleteDocument(d.id).then(() => setDocs((l) => l?.filter((x) => x.id !== d.id) ?? l)).catch((e) => toast.error(errorMessage(e))) } }] : []),
                    ]} />
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <NewResumeModal open={creating} onClose={() => setCreating(false)} />
      {open && <DocumentEditor doc={open} onClose={() => setOpen(null)} onSaved={(d) => { setDocs((l) => l?.map((x) => (x.id === d.id ? d : x)) ?? l); setOpen(d) }} onDeleted={(id) => setDocs((l) => l?.filter((x) => x.id !== id) ?? l)} />}
    </>
  )
}

