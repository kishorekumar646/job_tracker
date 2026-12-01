// Author: Kishore Kumar
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle2, Copy, FileSearch, LayoutTemplate, Lightbulb, RefreshCw, Sparkles, Wand2, XCircle } from 'lucide-react'
import { toolsApi } from '../api'
import { errorMessage } from '../api/client'
import { PageHeader, ProgressRing, Spinner } from '../components/ui'
import { DownloadBar, QuotaHint, useTemplates } from '../components/tools/DocumentTools'
import { toast } from '../store/toastStore'
import type { CareerDocument, ResumeAnalysis, TailorResult, ToolsUsage } from '../types'

type Tab = 'analyze' | 'tailor' | 'templates'
const TABS: { id: Tab; label: string; icon: typeof FileSearch }[] = [
  { id: 'analyze', label: 'Analyze', icon: FileSearch },
  { id: 'tailor', label: 'Tailor to a job', icon: Wand2 },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
]

const gradeColor = (score: number) => (score >= 85 ? 'text-emerald-400' : score >= 70 ? 'text-brand-300' : score >= 50 ? 'text-amber-400' : 'text-rose-400')

function Chips({ items, tone }: { items: string[]; tone: 'good' | 'bad' }) {
  if (!items.length) return <p className="text-xs text-gray-500">None</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((k) => <span key={k} className={`rounded-full px-2 py-0.5 text-xs ${tone === 'good' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>{k}</span>)}
    </div>
  )
}

export function AnalysisReport({ a }: { a: ResumeAnalysis }) {
  const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => toast.success('Copied'), () => undefined)
  return (
    <div className="space-y-4">
      <div className="card card-pad flex flex-wrap items-center gap-5">
        <ProgressRing value={a.score} size={96} label={`${a.score}`} />
        <div className="min-w-0 flex-1">
          <p className={`text-2xl font-bold ${gradeColor(a.score)}`}>{a.grade}</p>
          <p className="text-sm text-gray-400">ATS score out of 100 · {a.word_count} words · {a.bullet_count} achievement bullets</p>
          {a.top_fixes.length > 0 && <p className="mt-2 text-sm text-gray-300"><Lightbulb className="mr-1 inline h-4 w-4 text-amber-400" />{a.top_fixes[0]}</p>}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card card-pad">
          <h3 className="mb-3 text-sm font-semibold text-gray-100">Score breakdown</h3>
          <ul className="space-y-3">
            {a.breakdown.map((b) => (
              <li key={b.key}>
                <div className="flex justify-between text-xs"><span className="text-gray-300">{b.label}</span><span className="font-medium text-gray-200">{b.score}/{b.max}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-800"><div className={`h-full rounded-full ${b.score / b.max >= 0.8 ? 'bg-emerald-500' : b.score / b.max >= 0.5 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${(100 * b.score) / b.max}%` }} /></div>
                {b.tips.map((t) => <p key={t} className="mt-1 text-xs text-gray-500">{t}</p>)}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-4">
          <div className="card card-pad">
            <h3 className="mb-3 text-sm font-semibold text-gray-100">ATS checks</h3>
            <ul className="space-y-1.5">
              {a.checks.map((c) => (
                <li key={c.label} className="flex items-center gap-2 text-sm">
                  {c.passed ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> : <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}
                  <span className={c.passed ? 'text-gray-300' : 'text-gray-400'}>{c.label}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card card-pad space-y-3">
            {a.keywords ? (
              <>
                <h3 className="text-sm font-semibold text-gray-100">Job keyword match · {a.keywords.match_percent}%</h3>
                <div><p className="mb-1 text-xs text-gray-400">In your resume</p><Chips items={a.keywords.matched} tone="good" /></div>
                <div><p className="mb-1 text-xs text-gray-400">Missing (add only if true)</p><Chips items={a.keywords.missing} tone="bad" /></div>
              </>
            ) : (
              <><h3 className="text-sm font-semibold text-gray-100">Skills detected</h3><Chips items={a.skills} tone="good" /><p className="text-xs text-gray-500">Add a job description to see which keywords that role needs.</p></>
            )}
          </div>
        </div>
      </div>

      {a.bullet_feedback.length > 0 && (
        <div className="card card-pad">
          <h3 className="mb-3 text-sm font-semibold text-gray-100">Bullet-by-bullet feedback</h3>
          <ul className="space-y-3">
            {a.bullet_feedback.map((f, i) => (
              <li key={i} className="rounded-lg border border-gray-800 p-3">
                <p className="text-sm text-gray-300">“{f.text}”</p>
                <ul className="mt-1.5 space-y-0.5">{f.issues.map((x) => <li key={x} className="text-xs text-amber-400">• {x}</li>)}</ul>
                {f.suggestion && (
                  <div className="mt-2 flex items-start gap-2 rounded-md bg-emerald-500/10 p-2 text-sm text-emerald-200">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0" /><span className="flex-1">{f.suggestion}</span>
                    <button type="button" aria-label="Copy suggestion" className="text-emerald-300 hover:text-gray-100" onClick={() => copy(f.suggestion!)}><Copy className="h-4 w-4" /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function useUsage() {
  const [usage, setUsage] = useState<ToolsUsage | null>(null)
  const reload = useCallback(() => toolsApi.usage().then(setUsage).catch(() => undefined), [])
  useEffect(() => { void reload() }, [reload])
  const of = (f: string) => usage?.usage.find((u) => u.feature === f)
  return { usage, reload, of }
}

function ResumeSource({ hasResume, mode, setMode, text, setText }: { hasResume: boolean; mode: 'uploaded' | 'paste'; setMode: (m: 'uploaded' | 'paste') => void; text: string; setText: (t: string) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 text-sm">
        <button type="button" className={`rounded-full px-3 py-1 ${mode === 'uploaded' ? 'bg-brand-400/100 text-white' : 'bg-gray-800 text-gray-300'}`} disabled={!hasResume} onClick={() => setMode('uploaded')}>Uploaded resume</button>
        <button type="button" className={`rounded-full px-3 py-1 ${mode === 'paste' ? 'bg-brand-400/100 text-white' : 'bg-gray-800 text-gray-300'}`} onClick={() => setMode('paste')}>Paste / edit text</button>
      </div>
      {!hasResume && mode === 'uploaded' && <p className="text-xs text-amber-400">No resume uploaded yet. Upload one in Settings → Profile, or paste the text.</p>}
      {mode === 'paste' && <textarea className="input min-h-[220px] font-mono text-xs" placeholder="Paste your resume text here" value={text} onChange={(e) => setText(e.target.value)} />}
    </div>
  )
}

function AnalyzeTab({ ctx }: { ctx: ReturnType<typeof useUsage> }) {
  const [params] = useSearchParams()
  const docId = params.get('doc')
  const hasResume = !!ctx.usage?.has_resume
  const [mode, setMode] = useState<'uploaded' | 'paste'>('uploaded')
  const [text, setText] = useState('')
  // "Improve Resume" from My Resumes opens that exact tailored resume as the text to analyze.
  useEffect(() => {
    if (!docId) return
    toolsApi.documents('resume').then((rows) => {
      const d = rows.find((x) => String(x.id) === docId)
      if (d) { setMode('paste'); setText(d.content) }
    }).catch(() => undefined)
  }, [docId])
  const [jd, setJd] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ResumeAnalysis | null>(null)
  useEffect(() => { if (ctx.usage && !hasResume) setMode('paste') }, [ctx.usage, hasResume])
  useEffect(() => {
    if (mode === 'paste' && !text && hasResume) toolsApi.resume().then((r) => setText((t) => t || r.text || '')).catch(() => undefined)
  }, [mode, text, hasResume])
  const run = async (rescore: boolean) => {
    setBusy(true)
    try {
      setResult(await toolsApi.analyze({ resume_text: mode === 'paste' ? text : undefined, job_description: jd.trim() || undefined, rescore }))
      void ctx.reload()
    } catch (e) { toast.error(errorMessage(e)) }
    finally { setBusy(false) }
  }
  const analysis = ctx.of('analysis')
  const rescore = ctx.of('rescore')
  return (
    <div className="space-y-4">
      <div className="card card-pad space-y-4">
        <ResumeSource hasResume={hasResume} mode={mode} setMode={setMode} text={text} setText={setText} />
        <div>
          <label className="label" htmlFor="an-jd">Job description (optional)</label>
          <textarea id="an-jd" className="input min-h-[100px] text-sm" placeholder="Paste a job description to check keyword match" value={jd} onChange={(e) => setJd(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" disabled={busy || (mode === 'paste' ? !text.trim() : !hasResume)} onClick={() => run(false)}>{busy ? <Spinner /> : <FileSearch className="h-4 w-4" />}Analyze resume</button>
          {result && mode === 'paste' && <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(true)}><RefreshCw className="h-4 w-4" />Rescore edits</button>}
          {analysis && <QuotaHint used={analysis.used} limit={analysis.limit} noun="analyses" />}
          {result && mode === 'paste' && rescore && <QuotaHint used={rescore.used} limit={rescore.limit} noun="rescores" />}
        </div>
      </div>
      {result && <AnalysisReport a={result} />}
    </div>
  )
}

function TailorTab({ ctx, onSaved }: { ctx: ReturnType<typeof useUsage>; onSaved: (d: CareerDocument) => void }) {
  const [params] = useSearchParams()
  const jobId = params.get('job') ? Number(params.get('job')) : undefined
  const hasResume = !!ctx.usage?.has_resume
  const [mode, setMode] = useState<'uploaded' | 'paste'>('uploaded')
  const [text, setText] = useState('')
  const [jd, setJd] = useState('')
  const [title, setTitle] = useState(params.get('title') ?? '')
  const [company, setCompany] = useState(params.get('company') ?? '')
  const [include, setInclude] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<TailorResult | null>(null)
  const [content, setContent] = useState('')
  const [doc, setDoc] = useState<CareerDocument | null>(null)
  const [template, setTemplate] = useState('classic')
  useEffect(() => { if (ctx.usage && !hasResume) setMode('paste') }, [ctx.usage, hasResume])
  // A starter template picked in Resume Library arrives here as the text to tailor.
  useEffect(() => {
    try {
      const seed = sessionStorage.getItem('jp_seed_resume')
      if (seed) { sessionStorage.removeItem('jp_seed_resume'); setMode('paste'); setText(seed) }
    } catch { /* storage unavailable */ }
  }, [])
  useEffect(() => {
    if (mode === 'paste' && !text && hasResume) toolsApi.resume().then((r) => setText((t) => t || r.text || '')).catch(() => undefined)
  }, [mode, text, hasResume])

  const run = async (keywords: string[]) => {
    setBusy(true)
    try {
      const r = await toolsApi.tailor({
        resume_text: mode === 'paste' ? text : undefined, job_description: jd.trim() || undefined,
        job_id: jd.trim() ? undefined : jobId, job_title: title.trim() || undefined, company: company.trim() || undefined, include_keywords: keywords,
      })
      setResult(r); setContent(r.content); setDoc(r.document); setInclude([])
      if (r.document) onSaved(r.document)
      void ctx.reload()
    } catch (e) { toast.error(errorMessage(e)) }
    finally { setBusy(false) }
  }
  const save = async () => {
    if (!doc) return
    try { const d = await toolsApi.updateDocument(doc.id, { content, template }); setDoc(d); onSaved(d); toast.success('Saved to My resumes') }
    catch (e) { toast.error(errorMessage(e)) }
  }
  const tailor = ctx.of('tailor')
  const canRun = (mode === 'paste' ? !!text.trim() : hasResume) && (jd.trim().length >= 80 || !!jobId)

  return (
    <div className="space-y-4">
      <div className="card card-pad space-y-4">
        <ResumeSource hasResume={hasResume} mode={mode} setMode={setMode} text={text} setText={setText} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="t-title">Job title</label><input id="t-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Senior Data Analyst" /></div>
          <div><label className="label" htmlFor="t-company">Company</label><input id="t-company" className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Acme" /></div>
        </div>
        <div>
          <label className="label" htmlFor="t-jd">Job description</label>
          <textarea id="t-jd" className="input min-h-[140px] text-sm" value={jd} onChange={(e) => setJd(e.target.value)}
            placeholder={jobId ? 'Using the saved job description. Paste a different one to override it.' : 'Paste the full job description (at least 80 characters)'} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" disabled={busy || !canRun} onClick={() => run([])}>{busy ? <Spinner /> : <Wand2 className="h-4 w-4" />}Tailor my resume</button>
          {tailor && <QuotaHint used={tailor.used} limit={tailor.limit} noun="tailorings" />}
        </div>
      </div>

      {result && (
        <>
          <div className="card card-pad flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-3"><ProgressRing value={result.score_before} size={64} label={`${result.score_before}`} /><ArrowRight className="h-5 w-5 text-gray-500" /><ProgressRing value={result.score_after} size={80} label={`${result.score_after}`} /></div>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold text-gray-100">ATS score {result.score_after >= result.score_before ? `+${result.score_after - result.score_before}` : result.score_after - result.score_before} for this job</p>
              <ul className="mt-1 space-y-0.5">{result.changes.map((c) => <li key={c} className="text-sm text-gray-400">✓ {c}</li>)}</ul>
            </div>
          </div>
          {result.missing_keywords.length > 0 && (
            <div className="card card-pad">
              <h3 className="text-sm font-semibold text-gray-100">Missing keywords</h3>
              <p className="mb-2 text-xs text-gray-400">Select the ones you genuinely have and we'll add them to your skills. We never add skills you don't confirm.</p>
              <div className="flex flex-wrap gap-1.5">
                {result.missing_keywords.map((k) => {
                  const on = include.includes(k)
                  return <button key={k} type="button" aria-pressed={on} onClick={() => setInclude((v) => on ? v.filter((x) => x !== k) : [...v, k])} className={`rounded-full px-2.5 py-1 text-xs ${on ? 'bg-emerald-500 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}>{on ? '✓ ' : '+ '}{k}</button>
                })}
              </div>
              {include.length > 0 && <button type="button" className="btn-secondary btn-sm mt-3" disabled={busy} onClick={() => run(include)}>Re-tailor with {include.length} keyword{include.length > 1 ? 's' : ''}</button>}
            </div>
          )}
          <div className="card card-pad space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-100">Tailored resume</h3>
              <div className="flex gap-2">
                {doc && <button type="button" className="btn-secondary btn-sm" disabled={content === doc.content && template === doc.template} onClick={save}>Save edits</button>}
                {doc && <Link className="btn-secondary btn-sm" to={`/cover-letters?doc=${doc.id}`}>Write cover letter</Link>}
              </div>
            </div>
            <textarea className="input min-h-[420px] font-mono text-xs leading-relaxed" value={content} onChange={(e) => setContent(e.target.value)} aria-label="Tailored resume" />
            <DownloadBar content={content} kind="resume" title={doc?.title ?? 'Tailored resume'} template={template} onTemplate={setTemplate} />
          </div>
        </>
      )}
    </div>
  )
}

const SAMPLE = `ALEX MORGAN
alex.morgan@email.com | +91 90000 00000 | linkedin.com/in/alexmorgan

PROFESSIONAL SUMMARY
Data analyst with 4+ years of experience in SQL, Python and Power BI.

EXPERIENCE
Data Analyst, Example Corp (2021 - Present)
- Built 12 Power BI dashboards used by 300+ stakeholders
- Automated weekly reporting with Python, saving 6 hours per week

EDUCATION
B.Sc Statistics, Sample University, 2020

SKILLS
SQL, Python, Power BI, Excel, Tableau
`

function TemplatesTab() {
  const templates = useTemplates()
  const [base, setBase] = useState<string | null>(null)
  useEffect(() => { toolsApi.resume().then((r) => setBase(r.text)).catch(() => setBase(null)) }, [])
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-400">Every template is single-column with standard fonts and headings, so applicant tracking systems read it correctly. {base ? 'Download your uploaded resume in any template.' : 'Upload a resume to download it in these templates; for now you can preview with sample text.'}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {templates.map((t) => (
          <div key={t.id} className="card card-pad flex flex-col">
            <div className="mb-3 aspect-[3/4] rounded-md bg-white p-3 text-[6px] leading-tight text-gray-700 shadow-inner" aria-hidden="true">
              <div className={`mb-1 h-2 w-1/2 rounded-sm ${['classic', 'executive'].includes(t.id) ? 'mx-auto' : ''}`} style={{ background: t.accent }} />
              <div className={`mb-2 h-1 w-2/3 rounded-sm bg-gray-300 ${['classic', 'executive'].includes(t.id) ? 'mx-auto' : ''}`} />
              {[0, 1, 2].map((s) => (
                <div key={s} className="mb-2">
                  <div className="mb-0.5 h-1 w-1/3 rounded-sm" style={{ background: t.accent }} />
                  <div className="mb-1 h-px w-full" style={{ background: t.accent }} />
                  {[0, 1, 2].map((l) => <div key={l} className={`mb-0.5 h-0.5 rounded-sm bg-gray-300 ${t.id === 'compact' ? 'w-11/12' : l === 2 ? 'w-3/4' : 'w-full'}`} />)}
                </div>
              ))}
            </div>
            <h3 className="font-semibold text-gray-100">{t.name}</h3>
            <p className="mb-3 mt-1 flex-1 text-xs text-gray-400">{t.description}</p>
            <DownloadBar content={base || SAMPLE} kind="resume" title={`${base ? 'My resume' : 'Sample resume'} - ${t.name}`} template={t.id} />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function ResumeStudio() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : params.get('job') ? 'tailor' : 'analyze') as Tab
  const setTab = (t: Tab) => { const next = new URLSearchParams(params); next.set('tab', t); setParams(next, { replace: true }) }
  const ctx = useUsage()
  const [saved, setSaved] = useState(0)
  const subtitle = useMemo(() => 'Analyze your resume for ATS, tailor it to any job description and download it in an ATS-friendly template.', [])

  return (
    <>
      <Link to="/resume" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-300 hover:underline"><ArrowLeft className="h-4 w-4" />My Resumes{saved > 0 ? ` (${saved} saved)` : ''}</Link>
      <PageHeader title="Resume editor" subtitle={subtitle} />
      <div role="tablist" aria-label="Resume editor" className="mb-5 flex gap-6 overflow-x-auto border-b border-gray-800">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold ${tab === id ? 'border-brand-500 text-gray-100' : 'border-transparent text-gray-400 hover:text-gray-200'}`}>
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </div>
      <div data-guide="workspace">
        {tab === 'analyze' && <AnalyzeTab ctx={ctx} />}
        {tab === 'tailor' && <TailorTab ctx={ctx} onSaved={() => setSaved((n) => n + 1)} />}
        {tab === 'templates' && <TemplatesTab />}
      </div>
    </>
  )
}
