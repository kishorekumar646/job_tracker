// Author: Kishore Kumar
import { useEffect, useState } from 'react'
import { Download, FileText, Save, Trash2 } from 'lucide-react'
import { toolsApi } from '../../api'
import { errorMessage } from '../../api/client'
import { toast } from '../../store/toastStore'
import type { CareerDocument, DocumentKind, ResumeTemplate } from '../../types'
import { Modal, Spinner } from '../ui'

let templateCache: Promise<ResumeTemplate[]> | null = null
export function useTemplates() {
  const [templates, setTemplates] = useState<ResumeTemplate[]>([])
  useEffect(() => {
    templateCache ??= toolsApi.templates().catch((e) => { templateCache = null; throw e })
    templateCache.then(setTemplates).catch(() => undefined)
  }, [])
  return templates
}

export function DownloadBar({ content, kind, title, template, onTemplate }: {
  content: string; kind: DocumentKind; title: string; template: string; onTemplate?: (t: string) => void
}) {
  const templates = useTemplates()
  const [busy, setBusy] = useState<string | null>(null)
  const [selected, setSelected] = useState(template)
  useEffect(() => setSelected(template), [template])
  const download = async (format: 'pdf' | 'docx' | 'txt') => {
    setBusy(format)
    try { await toolsApi.download({ content, format, template: selected, kind, title }) }
    catch (e) { toast.error(errorMessage(e)) }
    finally { setBusy(null) }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`tpl-${title}`}>Template</label>
      <select id={`tpl-${title}`} className="input h-9 w-auto py-1 text-sm" value={selected} onChange={(e) => { setSelected(e.target.value); onTemplate?.(e.target.value) }}>
        {templates.map((t) => <option key={t.id} value={t.id}>{t.name} template</option>)}
      </select>
      {(['pdf', 'docx', 'txt'] as const).map((f) => (
        <button key={f} type="button" className="btn-secondary btn-sm" disabled={!!busy || !content.trim()} onClick={() => download(f)}>
          {busy === f ? <Spinner className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}{f.toUpperCase()}
        </button>
      ))}
    </div>
  )
}

export function DocumentEditor({ doc, onClose, onSaved, onDeleted }: {
  doc: CareerDocument; onClose: () => void; onSaved: (d: CareerDocument) => void; onDeleted: (id: number) => void
}) {
  const [title, setTitle] = useState(doc.title)
  const [content, setContent] = useState(doc.content)
  const [template, setTemplate] = useState(doc.template)
  const [busy, setBusy] = useState(false)
  const dirty = title !== doc.title || content !== doc.content || template !== doc.template
  const save = async () => {
    setBusy(true)
    try { onSaved(await toolsApi.updateDocument(doc.id, { title: title.trim() || doc.title, content, template })); toast.success('Saved') }
    catch (e) { toast.error(errorMessage(e)) }
    finally { setBusy(false) }
  }
  const remove = async () => {
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return
    try { await toolsApi.deleteDocument(doc.id); onDeleted(doc.id); onClose() }
    catch (e) { toast.error(errorMessage(e)) }
  }
  return (
    <Modal open title={doc.kind === 'resume' ? 'Edit tailored resume' : 'Edit cover letter'} onClose={onClose}>
      <div className="space-y-3">
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" maxLength={200} />
        <textarea className="input min-h-[45vh] font-mono text-xs leading-relaxed" value={content} onChange={(e) => setContent(e.target.value)} aria-label="Content" />
        <DownloadBar content={content} kind={doc.kind} title={title} template={template} onTemplate={setTemplate} />
        <div className="flex flex-wrap justify-between gap-2 border-t border-gray-800 pt-3">
          <button type="button" className="btn-danger btn-sm" onClick={remove}><Trash2 className="h-3.5 w-3.5" />Delete</button>
          <button type="button" className="btn-primary btn-sm" disabled={!dirty || busy || !content.trim()} onClick={save}>{busy ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}Save changes</button>
        </div>
      </div>
    </Modal>
  )
}

export function DocumentList({ docs, onOpen, empty }: { docs: CareerDocument[]; onOpen: (d: CareerDocument) => void; empty: string }) {
  if (!docs.length) return <p className="py-8 text-center text-sm text-gray-500">{empty}</p>
  return (
    <ul className="divide-y divide-gray-800">
      {docs.map((d) => (
        <li key={d.id}>
          <button type="button" onClick={() => onOpen(d)} className="flex w-full items-center gap-3 px-1 py-3 text-left hover:bg-gray-800/40">
            <FileText className="h-5 w-5 shrink-0 text-brand-400" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-100">{d.title}</p>
              <p className="text-xs text-gray-500">Updated {new Date(d.updated_at).toLocaleDateString()}</p>
            </div>
            {d.score != null && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-400">ATS {d.score}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function QuotaHint({ used, limit, noun }: { used: number; limit: number | null; noun: string }) {
  if (limit == null) return <span className="text-xs text-emerald-400">Unlimited {noun}</span>
  const left = Math.max(0, limit - used)
  return <span className={`text-xs ${left === 0 ? 'text-rose-400' : 'text-gray-400'}`}>{left} of {limit} {noun} left this month</span>
}
