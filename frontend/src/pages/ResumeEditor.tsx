// Author: Kishore Kumar
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Bot, CheckCircle2, Info, MessagesSquare, PenLine, Redo2, Save, Send, Sparkles, Target, Undo2, Wand2, XCircle, ZoomIn, ZoomOut } from 'lucide-react'
import { toolsApi } from '../api'
import { errorMessage } from '../api/client'
import { PageLoader, Spinner } from '../components/ui'
import { DownloadBar, QuotaHint } from '../components/tools/DocumentTools'
import { TailoringReview } from '../components/tools/TailoringReview'
import { ScoreRing, strengthOf, TEMPLATE_LOOK } from '../components/ui/jobsuit'
import { toast } from '../store/toastStore'
import type { AIEditResult, CareerDocument, ResumeAnalysis, Suggestion, ToolsUsage } from '../types'

type Tab = 'analysis' | 'tailoring' | 'edit' | 'chat'
const TABS: { id: Tab; label: string }[] = [
  { id: 'analysis', label: 'Analysis' }, { id: 'tailoring', label: 'Tailoring' }, { id: 'edit', label: 'Edit' }, { id: 'chat', label: 'Chat' },
]
const BULLET = /^\s*[-•*▪]\s*/

/** What "Fix with AI" does for suggestions that are not a single bullet: an edit instruction, or the tab that can fix it. */
const AREA_FIX: Record<string, { instruction?: string; tab?: Tab; label?: string }> = {
  sections: { instruction: 'Rewrite my summary and keep the standard resume sections' },
  action_verbs: { instruction: 'Improve my bullets with strong action verbs' },
  writing: { instruction: 'Improve my bullets and remove first-person wording' },
  length: { instruction: 'Shorten my resume' },
  keywords: { tab: 'tailoring', label: 'Tailor to a job' },
  impact: { tab: 'chat', label: 'Add numbers in Chat' },
  contact: { tab: 'edit', label: 'Edit resume' },
}
const CHAT_PROMPTS = ['Rewrite my summary', 'Improve my bullets', 'Shorten my resume', 'Add Docker to skills', 'Remove Java from skills']
interface ChatMsg { role: 'user' | 'assistant'; text: string; changed?: boolean; engine?: AIEditResult['engine'] }

/** The resume text drawn as a page, in the look of the chosen template. */
function Paper({ text, template, zoom }: { text: string; template: string; zoom: number }) {
  const look = TEMPLATE_LOOK[template] ?? TEMPLATE_LOOK.classic
  const lines = text.split('\n')
  let first = true
  return (
    <div className="mx-auto w-full max-w-[820px] origin-top rounded-md bg-white p-8 text-slate-800 shadow-xl" style={{ fontSize: `${12 * zoom}px`, lineHeight: 1.5, minHeight: `${1000 * zoom}px` }}>
      {lines.map((raw, i) => {
        const t = raw.trim()
        if (!t) return <div key={i} style={{ height: `${0.5 * zoom}em` }} />
        const heading = /^[A-Z][A-Z &/]+$/.test(t) && t.length < 40
        if (first) { first = false; return <h2 key={i} className={`font-bold ${look.centered ? 'text-center' : ''}`} style={{ fontSize: '1.7em', color: look.accent }}>{t}</h2> }
        if (heading) return <h3 key={i} className="mt-3 border-b font-bold tracking-wide" style={{ color: look.accent, borderColor: look.accent, fontSize: '0.95em' }}>{t}</h3>
        if (BULLET.test(raw)) return <p key={i} className="relative pl-4 text-slate-700"><span className="absolute left-1">•</span>{raw.replace(BULLET, '')}</p>
        return <p key={i} className={i <= 2 && look.centered ? 'text-center text-slate-600' : 'text-slate-700'}>{t}</p>
      })}
    </div>
  )
}

function SuggestionCard({ s, fixed, busy, label, icon, onRun }: { s: Suggestion; fixed: boolean; busy: boolean; label: string; icon: React.ReactNode; onRun: () => void }) {
  return (
    <article className={`rounded-xl border p-4 ${fixed ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-gray-800 bg-gray-900'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${s.priority === 'important' ? 'bg-rose-500/15 text-rose-300' : 'bg-brand-300/15 text-brand-200'}`}>{s.priority === 'important' ? 'Important' : 'Recommended'}</span>
        <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-300">+{s.points} pts</span>
        {fixed && <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" />Fixed</span>}
      </div>
      <h3 className="mt-2 font-bold text-gray-100">{s.title}</h3>
      <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-gray-500">What to improve</p>
      <p className="mt-0.5 text-sm text-gray-300">{s.what}</p>
      {s.why && <><p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-gray-500">Why and how to fix</p><p className="mt-0.5 text-sm text-gray-400">{s.why}</p></>}
      {s.fix && s.fix.type === 'bullet' && !fixed && (
        <p className="mt-2 rounded-lg bg-gray-950 p-2.5 text-sm text-emerald-300"><span className="text-gray-500">Suggested: </span>{s.fix.replacement}</p>
      )}
      {!fixed && (
        <button type="button" onClick={onRun} disabled={busy} className="btn-secondary btn-sm mt-3 rounded-lg">{busy ? <Spinner className="h-3.5 w-3.5" /> : icon}{label}</button>
      )}
    </article>
  )
}

function AiCredits({ usage }: { usage: ToolsUsage | null }) {
  const q = usage?.usage.find((u) => u.feature === 'ai_edit')
  return q ? <QuotaHint used={q.used} limit={q.limit} noun="AI edits" /> : null
}

export default function ResumeEditor() {
  const { id = 'base' } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'analysis') as Tab
  const setTab = (t: Tab) => { const n = new URLSearchParams(params); n.set('tab', t); setParams(n, { replace: true }) }
  const isBase = id === 'base'

  const [loaded, setLoaded] = useState(false)
  const [title, setTitle] = useState('Resume')
  const [doc, setDoc] = useState<CareerDocument | null>(null)
  const [saved, setSaved] = useState('')
  const [content, setContent] = useState('')
  const [score, setScore] = useState<number | null>(null)
  const [template, setTemplate] = useState('classic')
  const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(null)
  const [analysedText, setAnalysedText] = useState<string | null>(null)
  const [fixed, setFixed] = useState<Set<string>>(new Set())
  const [jd, setJd] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [usage, setUsage] = useState<ToolsUsage | null>(null)
  const [zoom, setZoom] = useState(0.8)
  const [past, setPast] = useState<string[]>([])
  const [future, setFuture] = useState<string[]>([])
  const [chat, setChat] = useState<ChatMsg[]>([])
  const [chatInput, setChatInput] = useState('')
  const [aiBusy, setAiBusy] = useState<string | null>(null)
  const idle = useRef<ReturnType<typeof setTimeout>>()
  const lastPushed = useRef('')

  useEffect(() => {
    let live = true
    setLoaded(false)
    const done = (t: string, text: string, sc: number | null, tpl = 'classic', d: CareerDocument | null = null) => {
      if (!live) return
      setTitle(t); setContent(text); setSaved(text); lastPushed.current = text; setScore(sc); setTemplate(tpl); setDoc(d)
      setPast([]); setFuture([]); setAnalysis(null); setAnalysedText(null); setFixed(new Set()); setLoaded(true)
    }
    const fail = (e: unknown) => { if (live) { toast.error(errorMessage(e)); nav('/resume', { replace: true }) } }
    if (isBase) toolsApi.resume().then((r) => (r.text ? done(r.filename ?? 'My resume', r.text, r.score) : fail(new Error('Upload a resume first.')))).catch(fail)
    else toolsApi.document(Number(id)).then((d) => (d.kind === 'resume' ? done(d.title, d.content, d.score, d.template, d) : fail(new Error('Not a resume.')))).catch(fail)
    toolsApi.usage().then((u) => live && setUsage(u)).catch(() => undefined)
    return () => { live = false }
  }, [id, isBase, nav])

  const dirty = content !== saved
  const stale = analysedText !== null && analysedText !== content

  // ----- undo / redo (typing is grouped into one step after a short pause) -----
  const flush = useCallback((next: string) => {
    clearTimeout(idle.current)
    if (next === lastPushed.current) return
    setPast((p) => [...p, lastPushed.current].slice(-100)); setFuture([]); lastPushed.current = next
  }, [])
  const change = (next: string, immediate = false) => {
    setContent(next)
    if (immediate) flush(next)
    else { clearTimeout(idle.current); idle.current = setTimeout(() => flush(next), 700) }
  }
  const undo = () => {
    flush(content)
    setPast((p) => { if (!p.length) return p; const prev = p[p.length - 1]; setFuture((f) => [content, ...f]); setContent(prev); lastPushed.current = prev; return p.slice(0, -1) })
  }
  const redo = () => setFuture((f) => { if (!f.length) return f; const [next, ...rest] = f; setPast((p) => [...p, content]); setContent(next); lastPushed.current = next; return rest })

  // ----- save -----
  const save = useCallback(async (): Promise<CareerDocument | null> => {
    setSaving(true)
    try {
      if (doc) {
        const d = await toolsApi.updateDocument(doc.id, { content, template })
        setDoc(d); setSaved(content); setScore(d.score); toast.success('Saved')
        return d
      }
      const d = await toolsApi.createDocument({ title: `${title.replace(/\.[a-z0-9]+$/i, '')} (edited)`, content, template })
      toast.success('Saved as a new resume in My Resumes')
      nav(`/resume/editor/${d.id}?tab=${tab}`, { replace: true })
      return d
    } catch (e) { toast.error(errorMessage(e)); return null }
    finally { setSaving(false) }
  }, [doc, content, template, title, tab, nav])

  // ----- analysis -----
  const run = async () => {
    setBusy(true)
    try {
      if (doc && dirty && !(await save())) return
      const rescore = score != null || analysis != null
      const body = doc ? { document_id: doc.id, job_description: jd.trim() || undefined, rescore }
        : dirty ? { resume_text: content, job_description: jd.trim() || undefined, rescore: true }
        : { job_description: jd.trim() || undefined, rescore }
      const r = await toolsApi.analyze(body)
      setAnalysis(r); setAnalysedText(content); setScore(r.score); setFixed(new Set())
      toolsApi.usage().then(setUsage).catch(() => undefined)
    } catch (e) { toast.error(errorMessage(e)) }
    finally { setBusy(false) }
  }

  const apply = (s: Suggestion) => {
    if (!s.fix) return
    let hit = false
    const next = content.split('\n').map((line) => {
      if (!hit && BULLET.test(line) && line.replace(BULLET, '').trim() === s.fix!.original.trim()) {
        hit = true
        return line.match(BULLET)![0] + s.fix!.replacement
      }
      return line
    }).join('\n')
    if (!hit) { toast.error('Could not find that bullet any more. Edit it by hand in the Edit tab.'); return }
    change(next, true)
    setFixed((f) => new Set(f).add(s.id))
    toast.success('Fix applied. Save, then re-analyze to update your score.')
  }

  const refreshUsage = () => { toolsApi.usage().then(setUsage).catch(() => undefined) }
  const runEdit = async (instruction: string): Promise<AIEditResult | null> => {
    try {
      const r = await toolsApi.aiEdit({ instruction, resume_text: content, job_description: jd.trim() || doc?.job_description || undefined })
      if (r.changed) change(r.content, true)
      refreshUsage()
      return r
    } catch (e) { toast.error(errorMessage(e)); return null }
  }
  const sendChat = async (text: string) => {
    const msg = text.trim()
    if (!msg || aiBusy) return
    setChat((c) => [...c, { role: 'user', text: msg }]); setChatInput(''); setAiBusy('chat')
    const r = await runEdit(msg)
    setChat((c) => [...c, r ? { role: 'assistant', text: r.explanation, changed: r.changed, engine: r.engine } : { role: 'assistant', text: 'That did not work. Check your AI credits on the Plans page and try again.' }])
    setAiBusy(null)
  }
  const fixWithAI = async (sg: Suggestion) => {
    if (sg.fix) { apply(sg); return }
    const plan = AREA_FIX[sg.area]
    if (!plan?.instruction) { setTab(plan?.tab ?? 'edit'); return }
    setAiBusy(sg.id)
    const r = await runEdit(usage?.ai_model ? `${plan.instruction}. Context: ${sg.what}` : plan.instruction)
    setAiBusy(null)
    if (!r) return
    if (r.changed) { setFixed((f) => new Set(f).add(sg.id)); toast.success(`${r.explanation} Save, then re-analyze to update your score.`) }
    else toast.info(r.explanation)
  }
  const seedTailor = () => {
    try { sessionStorage.setItem('jp_seed_resume', content) } catch { /* storage unavailable */ }
    nav('/resume/tools?tab=tailor')
  }

  const cardAction = (sg: Suggestion) => {
    if (sg.fix) return { label: 'Apply fix', icon: <Wand2 className="h-3.5 w-3.5" /> }
    const plan = AREA_FIX[sg.area]
    if (plan?.instruction) return { label: 'Fix with AI', icon: <Sparkles className="h-3.5 w-3.5" /> }
    return { label: plan?.label ?? 'Edit resume', icon: <PenLine className="h-3.5 w-3.5" /> }
  }
  const suggestions = analysis?.suggestions ?? []
  const active = suggestions.filter((s) => !fixed.has(s.id))
  const shownScore = analysis ? analysis.score : score
  const st = strengthOf(shownScore)
  const quota = usage?.usage.find((u) => u.feature === (score != null || analysis ? 'rescore' : 'analysis'))
  const sorted = useMemo(() => [...suggestions].sort((a, b) => Number(fixed.has(a.id)) - Number(fixed.has(b.id))), [suggestions, fixed])

  if (!loaded) return <PageLoader variant="form" page />

  return (
    <>
      <Link to="/resume" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-300 hover:underline"><ArrowLeft className="h-4 w-4" />My Resumes</Link>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3" data-guide="page-header">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold text-gray-100" title={title}>{title}</h1>
          <p className="text-sm text-gray-400">{isBase ? 'Base resume uploaded to your profile' : doc?.job_title ? `Tailored for ${[doc.job_title, doc.company].filter(Boolean).join(' at ')}` : 'Saved resume'}{dirty ? ' · unsaved changes' : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary rounded-xl" onClick={seedTailor}><Target className="h-4 w-4" />Tailor to another job</button>
          <DownloadBar content={content} kind="resume" title={title} template={template} onTemplate={setTemplate} />
        </div>
      </div>

      <div role="tablist" aria-label="Resume editor" className="mb-4 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-gray-800">
        {TABS.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`-mb-px shrink-0 border-b-2 px-1 py-3 text-sm font-semibold ${tab === t.id ? 'border-brand-300 text-gray-100' : 'border-transparent text-gray-400 hover:text-gray-200'}`}>
            {t.label}{t.id === 'analysis' && active.length > 0 && <span className="ml-2 rounded-full bg-brand-300 px-2 py-0.5 text-xs font-extrabold text-gray-950">{active.length}</span>}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_26rem]" data-guide="workspace">
        {/* resume page */}
        <div className="min-w-0 rounded-2xl border border-gray-800 bg-gray-950 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-end gap-1.5 text-gray-300">
            <button type="button" aria-label="Zoom out" className="btn-ghost btn-sm" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)))}><ZoomOut className="h-4 w-4" /></button>
            <span className="w-12 text-center text-sm font-semibold" aria-live="polite">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" className="btn-ghost btn-sm" onClick={() => setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(1)))}><ZoomIn className="h-4 w-4" /></button>
            <span className="mx-1 h-5 w-px bg-gray-700" />
            <button type="button" aria-label="Undo last change" title="Undo last change" className="btn-ghost btn-sm" disabled={!past.length && content === lastPushed.current} onClick={undo}><Undo2 className="h-4 w-4" /></button>
            <button type="button" aria-label="Redo last change" title="Redo last change" className="btn-ghost btn-sm" disabled={!future.length} onClick={redo}><Redo2 className="h-4 w-4" /></button>
            {dirty && <button type="button" className="btn-primary btn-sm ml-2 rounded-lg" disabled={saving} onClick={() => void save()}>{saving ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}{doc ? 'Save changes' : 'Save as new resume'}</button>}
          </div>
          <div className="max-h-[75vh] overflow-auto"><Paper text={content} template={template} zoom={zoom} /></div>
        </div>

        {/* side panel */}
        <aside className="min-w-0 space-y-4">
          {tab === 'analysis' && (
            <>
              <section className="card p-5">
                <div className="flex items-center gap-4">
                  <ScoreRing value={shownScore} size={88} stroke={8} />
                  <div className="min-w-0">
                    {shownScore == null ? (
                      <><p className="text-lg font-extrabold text-gray-100">Resume Strength: <span className="text-gray-400">Not scored yet</span></p><p className="text-sm text-gray-400">Run an analysis to see your ATS score.</p></>
                    ) : (
                      <>
                        <p className="text-3xl font-extrabold text-gray-100">{shownScore}<span className="text-base font-medium text-gray-400">/100</span></p>
                        <p className={`text-sm font-semibold ${st.cls}`}>{shownScore >= 80 ? 'Strong — an 80+ score. Tailor it to each role.' : `${analysis?.points_to_80 ?? 80 - shownScore} points needed to reach an 80+ score.`}</p>
                      </>
                    )}
                  </div>
                </div>
                {stale && <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-300"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />You changed the resume since this analysis. Re-analyze to update the score.</p>}
                <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold text-gray-300">Match a job description (optional)</summary>
                  <textarea className="input mt-2 min-h-[110px] text-sm" aria-label="Job description" placeholder="Paste a job description to check keyword match" value={jd} onChange={(e) => setJd(e.target.value)} />
                </details>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button type="button" className="btn-primary rounded-xl" disabled={busy || !content.trim()} onClick={() => void run()}>{busy ? <Spinner /> : <Sparkles className="h-4 w-4" />}{shownScore == null ? 'Run analysis' : 'Re-analyze'}</button>
                  {quota && <QuotaHint used={quota.used} limit={quota.limit} noun={shownScore == null ? 'analyses' : 'rescores'} />}
                </div>
              </section>

              {analysis && (
                <>
                  <section aria-label="Suggestions">
                    <div className="mb-2 flex items-center justify-between"><h2 className="font-bold text-gray-100">Suggestions</h2><p className="text-sm text-gray-400">Active <b className="text-gray-100">{active.length}</b> · Fixed <b className="text-emerald-300">{fixed.size}</b></p></div>
                    {sorted.length === 0 ? <p className="card p-4 text-sm text-gray-300">No suggestions — this resume covers every check we run. 🎉</p> : (
                      <div className="space-y-3">{sorted.map((s) => <SuggestionCard key={s.id} s={s} fixed={fixed.has(s.id)} busy={aiBusy === s.id} {...cardAction(s)} onRun={() => void fixWithAI(s)} />)}</div>
                    )}
                  </section>
                  {analysis.keywords && (
                    <section className="card space-y-2 p-4"><h2 className="font-bold text-gray-100">Job keyword match · {analysis.keywords.match_percent}%</h2>
                      <p className="text-xs text-gray-400">Missing (add only if true)</p>
                      <div className="flex flex-wrap gap-1.5">{analysis.keywords.missing.length ? analysis.keywords.missing.map((k) => <span key={k} className="rounded-full bg-rose-500/15 px-2 py-0.5 text-xs text-rose-300">{k}</span>) : <span className="text-xs text-gray-500">None</span>}</div>
                    </section>
                  )}
                  <section className="card p-4"><h2 className="mb-2 font-bold text-gray-100">Score breakdown</h2>
                    <ul className="space-y-2.5">{analysis.breakdown.map((b) => (
                      <li key={b.key}><div className="flex justify-between text-xs"><span className="text-gray-300">{b.label}</span><span className="font-medium text-gray-200">{b.score}/{b.max}</span></div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-800"><div className={`h-full rounded-full ${b.score / b.max >= 0.8 ? 'bg-emerald-500' : b.score / b.max >= 0.5 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${(100 * b.score) / b.max}%` }} /></div></li>
                    ))}</ul>
                  </section>
                  <section className="card p-4"><h2 className="mb-2 font-bold text-gray-100">ATS checks</h2>
                    <ul className="space-y-1.5">{analysis.checks.map((c) => <li key={c.label} className="flex items-center gap-2 text-sm">{c.passed ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> : <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}<span className={c.passed ? 'text-gray-300' : 'text-gray-400'}>{c.label}</span></li>)}</ul>
                  </section>
                </>
              )}
            </>
          )}

          {tab === 'tailoring' && <TailoringReview content={content} doc={doc} usage={usage} onApply={(next) => change(next, true)} onUsage={refreshUsage} />}

          {tab === 'edit' && (
            <section className="card space-y-3 p-5">
              <div className="flex items-center justify-between"><h2 className="text-lg font-extrabold text-gray-100">Edit resume text</h2>{dirty && <span className="text-xs font-semibold text-amber-300">Unsaved</span>}</div>
              <textarea className="input min-h-[55vh] font-mono text-xs leading-relaxed" aria-label="Resume text" value={content} onChange={(e) => change(e.target.value)} />
              <p className="text-xs text-gray-500">Use plain headings (EXPERIENCE, EDUCATION, SKILLS) and “- ” bullets so ATS parsers read it correctly.{isBase ? ' Saving creates a new resume; your uploaded file stays unchanged.' : ''}</p>
              <button type="button" className="btn-primary w-full rounded-xl" disabled={!dirty || saving} onClick={() => void save()}>{saving ? <Spinner /> : <Save className="h-4 w-4" />}{doc ? 'Save changes' : 'Save as new resume'}</button>
            </section>
          )}

          {tab === 'chat' && (
            <section className="card flex flex-col p-5" aria-label="AI resume chat">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-gray-100"><MessagesSquare className="h-5 w-5 text-brand-300" />Edit with AI</h2>
              <p className="mt-1 text-xs text-gray-400">Tell me what to change and I edit the resume on the left. Every edit can be undone. I never invent employers, dates or numbers — give me real figures if you want them added.</p>
              <div className="mt-3 max-h-[42vh] min-h-[10rem] space-y-3 overflow-y-auto" aria-live="polite">
                {chat.length === 0 && <div className="flex flex-wrap gap-1.5">{CHAT_PROMPTS.map((p) => <button key={p} type="button" className="rounded-full border border-gray-700 px-3 py-1.5 text-xs text-gray-300 hover:border-brand-300 hover:text-brand-200" onClick={() => void sendChat(p)}>{p}</button>)}</div>}
                {chat.map((m, i) => (
                  <div key={i} className={m.role === 'user' ? 'ml-8 rounded-xl bg-brand-300/15 p-3 text-sm text-gray-100' : 'mr-8 rounded-xl bg-gray-950 p-3 text-sm text-gray-200'}>
                    {m.role === 'assistant' && <p className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-gray-500"><Bot className="h-3 w-3" />{m.engine === 'ai' ? 'AI model' : 'Resume editor'}</p>}
                    <p className="whitespace-pre-wrap">{m.text}</p>
                    {m.changed && <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-200 hover:underline" onClick={undo}><Undo2 className="h-3 w-3" />Undo this change</button>}
                  </div>
                ))}
                {aiBusy === 'chat' && <p className="flex items-center gap-2 text-sm text-gray-400"><Spinner className="h-4 w-4" />Editing…</p>}
              </div>
              <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void sendChat(chatInput) }}>
                <input className="input" aria-label="Message" placeholder="e.g. Make my summary shorter" value={chatInput} onChange={(e) => setChatInput(e.target.value)} maxLength={800} />
                <button type="submit" className="btn-primary rounded-xl px-3" aria-label="Send" disabled={!chatInput.trim() || !!aiBusy}><Send className="h-4 w-4" /></button>
              </form>
              <p className="mt-2 text-[11px] text-gray-500">
                {usage?.ai_provider ? `Free AI model connected (${usage.ai_provider}).` : 'Built-in editor: summary, bullets, skills, shortening and sections. An admin can connect a free AI model for open-ended edits.'}
                {' '}<AiCredits usage={usage} />
              </p>
              <Link to="/assistant" className="mt-2 text-xs font-semibold text-brand-200 hover:underline">Want advice instead of edits? Open the AI assistant →</Link>
            </section>
          )}
        </aside>
      </div>
    </>
  )
}
