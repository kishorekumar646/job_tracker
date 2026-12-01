// Author: Kishore Kumar
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Briefcase, Save, Calculator, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Cog, GraduationCap, HardHat, Headset, HeartPulse, Home, Hammer, Landmark, Laptop, Megaphone, Scale, ShoppingBag, TrendingUp, Users, Utensils, Wand2, type LucideIcon } from 'lucide-react'
import { toolsApi } from '../api'
import { errorMessage } from '../api/client'
import { Modal, PageLoader, Spinner } from '../components/ui'
import { DocThumb, SearchBox } from '../components/ui/jobsuit'
import { DownloadBar } from '../components/tools/DocumentTools'
import { toast } from '../store/toastStore'
import type { LibraryCatalog, LibraryItem, LibraryResume } from '../types'

export const SEED_KEY = 'jp_seed_resume'

const ICONS: Record<string, LucideIcon> = {
  education: GraduationCap, engineering: Cog, government: Landmark, 'human-resource': Users, 'information-technology': Laptop, retail: ShoppingBag,
  legal: Scale, 'maintenance-repair': Hammer, 'real-estate': Home, healthcare: HeartPulse, 'finance-accounting': Calculator, sales: TrendingUp,
  marketing: Megaphone, hospitality: Utensils, construction: HardHat, 'customer-service': Headset,
}

function Row({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLUListElement>(null)
  const go = (dir: number) => ref.current?.scrollBy({ left: dir * 420, behavior: 'smooth' })
  return (
    <div className="relative mt-4">
      <button type="button" aria-label={`Scroll ${label} left`} onClick={() => go(-1)} className="absolute -left-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-gray-700 bg-gray-900 text-gray-100 shadow-lg hover:bg-gray-800 md:flex"><ChevronLeft className="h-5 w-5" /></button>
      <ul ref={ref} className="flex snap-x gap-4 overflow-x-auto pb-2">{children}</ul>
      <button type="button" aria-label={`Scroll ${label} right`} onClick={() => go(1)} className="absolute -right-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-gray-700 bg-gray-900 text-gray-100 shadow-lg hover:bg-gray-800 md:flex"><ChevronRight className="h-5 w-5" /></button>
    </div>
  )
}

export default function ResumeLibrary() {
  const nav = useNavigate()
  const [catalog, setCatalog] = useState<LibraryCatalog | null>(null)
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [picked, setPicked] = useState<LibraryItem | null>(null)
  const [full, setFull] = useState<LibraryResume | null>(null)
  const [template, setTemplate] = useState('classic')

  useEffect(() => { toolsApi.library().then(setCatalog).catch((e) => { toast.error(errorMessage(e)); setCatalog({ total: 0, categories: [] }) }) }, [])
  useEffect(() => {
    setFull(null)
    if (!picked) return
    setTemplate(picked.template)
    let live = true
    toolsApi.libraryItem(picked.id).then((r) => { if (live) setFull(r) }).catch((e) => { if (live) { toast.error(errorMessage(e)); setPicked(null) } })
    return () => { live = false }
  }, [picked])

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (catalog?.categories ?? [])
      .filter((c) => !only || c.id === only)
      .map((c) => ({ c, items: q ? c.items.filter((i) => `${i.role} ${c.name}`.toLowerCase().includes(q)) : c.items }))
      .filter((g) => g.items.length > 0)
  }, [catalog, query, only])

  const [saving, setSaving] = useState(false)
  const saveCopy = async () => {
    if (!full) return
    setSaving(true)
    try {
      const d = await toolsApi.createDocument({ title: `${full.role} (sample copy)`, content: full.content, template })
      toast.success('Saved to My Resumes. Replace the sample details with yours.')
      nav(`/resume/editor/${d.id}?tab=edit`)
    } catch (e) { toast.error(errorMessage(e)) }
    finally { setSaving(false) }
  }
  const useTemplate = () => {
    if (!full) return
    try { sessionStorage.setItem(SEED_KEY, full.content) } catch { /* private mode: the user can paste it */ }
    nav(`/resume/tools?tab=tailor&title=${encodeURIComponent(full.role)}`)
  }

  const total = catalog?.total ?? 0

  return (
    <>
      <div className="mx-auto mb-6 mt-2 max-w-3xl text-center">
        <span className="inline-block rounded-full border border-brand-300/40 bg-brand-300/15 px-4 py-1.5 text-sm font-bold text-brand-200">{total}+ Free templates</span>
        <h1 className="page-title mt-3" data-guide="page-header">Library of Successful Resume</h1>
        <p className="mt-3 text-gray-400">Sample resumes written for real roles, each with its own content and layout. Pick one that matches the job you want, then make it yours.</p>
      </div>

      <div className="mx-auto mb-5 max-w-3xl space-y-4">
        <SearchBox value={query} onChange={setQuery} placeholder="Search resumes by job title or industry…" className="[&_input]:py-3.5" />
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Industries">
          {[{ id: '', name: 'All', n: total }, ...(catalog?.categories ?? []).map((c) => ({ id: c.id, name: c.name, n: c.count }))].map((c) => {
            const on = (only ?? '') === c.id
            return (
              <button key={c.id || 'all'} type="button" aria-pressed={on} onClick={() => setOnly(c.id && only !== c.id ? c.id : null)} className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${on ? 'border-brand-300 bg-brand-300 text-gray-950' : 'border-gray-700 bg-gray-900 text-gray-200 hover:border-brand-300'}`}>
                {c.name}<span className={`rounded-full px-2 py-0.5 text-xs font-bold ${on ? 'bg-gray-950/15 text-gray-950' : 'bg-gray-800 text-gray-100'}`}>{c.n}</span>
              </button>
            )
          })}
        </div>
      </div>

      {!catalog ? <PageLoader variant="cards" /> : (
        <div className="space-y-5" data-guide="workspace">
          {groups.length === 0 && <div className="card p-10 text-center text-gray-400">No templates match “{query}”.</div>}
          {groups.map(({ c, items }) => {
            const shut = collapsed[c.id]
            const Icon = ICONS[c.id] ?? Briefcase
            return (
              <section key={c.id} className="card p-5" aria-label={c.name}>
                <button type="button" className="flex w-full items-center gap-3 text-left" aria-expanded={!shut} onClick={() => setCollapsed((m) => ({ ...m, [c.id]: !m[c.id] }))}>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-300/15 text-brand-200"><Icon className="h-5 w-5" /></span>
                  <h2 className="text-2xl font-extrabold text-gray-100">{c.name}</h2>
                  <span className="rounded-full bg-brand-300 px-3 py-0.5 text-sm font-extrabold text-gray-950" aria-label={`${items.length} templates`}>{items.length}</span>
                  <span className="ml-auto text-gray-500">{shut ? <ChevronDown className="h-5 w-5" /> : <ChevronUp className="h-5 w-5" />}</span>
                </button>
                {!shut && (
                  <Row label={c.name}>
                    {items.map((it) => (
                      <li key={it.id} className="w-48 shrink-0 snap-start">
                        <button type="button" onClick={() => setPicked(it)} className="group flex h-full w-full flex-col rounded-xl border border-gray-800 bg-gray-950 p-3 text-left transition hover:border-brand-300/60 hover:shadow-lift focus-visible:ring-2">
                          <span className="mb-2 line-clamp-2 min-h-[2.5rem] text-base font-bold text-gray-100">{it.role}</span>
                          <DocThumb text={it.preview} template={it.template} className="transition group-hover:-translate-y-0.5" />
                          <span className="mt-2 truncate text-xs font-semibold text-brand-200">Sample · {it.name}</span>
                        </button>
                      </li>
                    ))}
                  </Row>
                )}
              </section>
            )
          })}
        </div>
      )}

      <Modal open={!!picked} title={picked ? `${picked.role} — sample resume` : ''} onClose={() => setPicked(null)}>
        {!full ? <div className="flex justify-center py-10"><Spinner className="h-6 w-6" /></div> : (
          <div className="space-y-3">
            <p className="text-sm text-gray-400">Fictional sample written for this role ({full.name}). Use it as a model for structure, wording and numbers, then replace everything with your own true details.</p>
            <pre className="max-h-[40vh] overflow-auto whitespace-pre-wrap rounded-lg border border-gray-800 bg-gray-950 p-3 font-mono text-xs leading-relaxed text-gray-200">{full.content}</pre>
            <DownloadBar content={full.content} kind="resume" title={`${full.role} resume`} template={template} onTemplate={setTemplate} />
            <button type="button" className="btn-primary w-full rounded-xl" disabled={saving} onClick={() => void saveCopy()}>{saving ? <Spinner /> : <Save className="h-4 w-4" />}Save to My Resumes and edit</button>
            <button type="button" className="btn-secondary w-full rounded-xl" onClick={useTemplate}><Wand2 className="h-4 w-4" />Use this to tailor to a job</button>
          </div>
        )}
      </Modal>
    </>
  )
}
