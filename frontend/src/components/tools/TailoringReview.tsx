// Author: Kishore Kumar
import { useMemo, useState } from 'react'
import { Check, Target, X } from 'lucide-react'
import { toolsApi } from '../../api'
import { errorMessage } from '../../api/client'
import { toast } from '../../store/toastStore'
import type { CareerDocument, TailorResult, ToolsUsage } from '../../types'
import { Spinner } from '../ui'
import { QuotaHint } from './DocumentTools'

const BULLET = /^\s*[-•*▪]\s*/
const HEADING = /^[A-Z][A-Z &/]+$/

interface Change { id: string; kind: 'summary' | 'bullet' | 'skills'; placement: string; original: string; modified: string; reason: string }
type Verdict = 'active' | 'accepted' | 'rejected'

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9+#.]+/g) ?? [])
const overlap = (a: string, b: string) => { const A = words(a), B = words(b); let n = 0; A.forEach((w) => B.has(w) && n++); return n / Math.max(1, new Set([...A, ...B]).size) }
const bulletText = (l: string) => l.replace(BULLET, '').trim()

/** Section name -> its lines, keyed by the uppercase headings the resume text uses. */
function sections(text: string) {
  const out: { name: string; lines: string[] }[] = [{ name: '', lines: [] }]
  for (const raw of text.split('\n')) {
    const t = raw.trim()
    if (HEADING.test(t) && t.length < 40) out.push({ name: t, lines: [] })
    else out[out.length - 1].lines.push(raw)
  }
  return out
}

/** What tailoring actually changed: a new summary, re-ordered skills, and bullets it reworded (matched to their originals). */
export function diffTailoring(original: string, tailored: string): Change[] {
  const changes: Change[] = []
  const a = sections(original), b = sections(tailored)
  const find = (list: typeof a, re: RegExp) => list.find((s) => re.test(s.name))
  const block = (s?: { lines: string[] }) => (s ? s.lines.join('\n').trim() : '')

  const sa = find(a, /SUMMARY|PROFILE|OBJECTIVE/), sb = find(b, /SUMMARY|PROFILE|OBJECTIVE/)
  if (block(sb) && block(sa) !== block(sb)) {
    changes.push({ id: 'summary', kind: 'summary', placement: 'Professional summary', original: block(sa), modified: block(sb), reason: 'A summary written from your own skills and strongest result, aimed at this role.' })
  }
  const ka = find(a, /SKILLS|COMPETENC|TECHNOLOG/), kb = find(b, /SKILLS|COMPETENC|TECHNOLOG/)
  if (ka && kb && block(ka) !== block(kb)) {
    changes.push({ id: 'skills', kind: 'skills', placement: 'Skills', original: block(ka), modified: block(kb), reason: 'The skills this job asks for were moved to the front of each line (and any keywords you confirmed were added).' })
  }

  const oBullets = a.flatMap((s) => s.lines.filter((l) => BULLET.test(l)).map((l) => ({ text: bulletText(l), role: s.lines.slice(0, s.lines.indexOf(l)).reverse().find((x) => x.trim() && !BULLET.test(x))?.trim() ?? s.name })))
  const known = new Set(oBullets.map((x) => x.text))
  const used = new Set<string>()
  b.flatMap((s) => s.lines.filter((l) => BULLET.test(l))).map(bulletText).filter((t) => !known.has(t)).forEach((mod, i) => {
    const best = oBullets.filter((o) => !used.has(o.text)).map((o) => ({ o, s: overlap(o.text, mod) })).sort((x, y) => y.s - x.s)[0]
    if (!best || best.s < 0.4) return
    used.add(best.o.text)
    const fo = best.o.text.split(/\s+/)[0]?.toLowerCase(), fm = mod.split(/\s+/)[0]?.toLowerCase()
    changes.push({ id: `bullet-${i}`, kind: 'bullet', placement: best.o.role || 'Experience', original: best.o.text, modified: mod, reason: fo !== fm ? 'Opened with a stronger action verb; the facts and numbers are unchanged.' : 'Reworded to use the job description\'s language without changing what you did.' })
  })
  return changes
}

/** Replace the first exact occurrence of `from` in `text` (line-by-line for bullets so the marker survives). */
export function replaceOnce(text: string, c: Change): string | null {
  if (c.kind === 'bullet') {
    let hit = false
    const lines = text.split('\n').map((l) => {
      if (!hit && BULLET.test(l) && bulletText(l) === c.original) { hit = true; return (l.match(BULLET)?.[0] ?? '- ') + c.modified }
      return l
    })
    return hit ? lines.join('\n') : null
  }
  const i = text.indexOf(c.original)
  return i < 0 ? null : text.slice(0, i) + c.modified + text.slice(i + c.original.length)
}

export function TailoringReview({ content, doc, usage, onApply, onUsage }: { content: string; doc: CareerDocument | null; usage: ToolsUsage | null; onApply: (next: string) => void; onUsage: () => void }) {
  const [title, setTitle] = useState(doc?.job_title ?? '')
  const [company, setCompany] = useState(doc?.company ?? '')
  const [jd, setJd] = useState(doc?.job_description ?? '')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<TailorResult | null>(null)
  const [source, setSource] = useState('')
  const [verdict, setVerdict] = useState<Record<string, Verdict>>({})
  const [include, setInclude] = useState<string[]>([])

  const changes = useMemo(() => (result ? diffTailoring(source, result.content) : []), [result, source])
  const count = (v: Verdict) => changes.filter((c) => (verdict[c.id] ?? 'active') === v).length
  const quota = usage?.usage.find((u) => u.feature === 'tailor')

  const run = async (keywords: string[]) => {
    setBusy(true)
    try {
      const r = await toolsApi.tailor({ resume_text: content, job_description: jd, job_title: title.trim() || undefined, company: company.trim() || undefined, include_keywords: keywords, save: false })
      setSource(content); setResult(r); setVerdict({}); setInclude([])
      onUsage()
    } catch (e) { toast.error(errorMessage(e)) }
    finally { setBusy(false) }
  }

  const accept = (c: Change) => {
    const next = replaceOnce(content, c)
    if (!next) { toast.error('That line has changed since the review. Run the review again.'); return }
    onApply(next); setVerdict((v) => ({ ...v, [c.id]: 'accepted' }))
  }
  const acceptAll = () => {
    let next = content
    const done: Record<string, Verdict> = {}
    for (const c of changes) if ((verdict[c.id] ?? 'active') === 'active') { const r = replaceOnce(next, c); if (r) { next = r; done[c.id] = 'accepted' } }
    if (next !== content) onApply(next)
    setVerdict((v) => ({ ...v, ...done }))
  }

  const kw = result?.analysis.keywords
  const score = result ? `${result.score_before} → ${result.score_after}` : ''

  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-gray-100"><Target className="h-5 w-5 text-brand-300" />Tailor to a job</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="tr-title">Job title</label><input id="tr-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Senior Data Analyst" /></div>
          <div><label className="label" htmlFor="tr-company">Company</label><input id="tr-company" className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Acme" /></div>
        </div>
        <div><label className="label" htmlFor="tr-jd">Job description</label><textarea id="tr-jd" className="input min-h-[120px] text-sm" value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Paste the full job description (at least 80 characters)" /></div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary rounded-xl" disabled={busy || jd.trim().length < 80} onClick={() => void run([])}>{busy ? <Spinner /> : <Target className="h-4 w-4" />}{result ? 'Review again' : 'Review tailoring'}</button>
          {quota && <QuotaHint used={quota.used} limit={quota.limit} noun="tailorings" />}
        </div>
        <p className="text-xs text-gray-500">Nothing changes until you accept it. Your resume is only edited with facts it already contains.</p>
      </section>

      {result && (
        <>
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-gray-100">Keyword match{kw ? ` · ${kw.match_percent}%` : ''}</h3>
              <span className="text-sm text-gray-400">ATS score {score}</span>
            </div>
            {kw && <p className="mt-1 text-sm text-gray-400">{kw.matched.length} of {kw.matched.length + kw.missing.length} job keywords are in your resume now.</p>}
            <div className="mt-3 flex flex-wrap gap-4 text-sm"><span>Active <b className="text-gray-100">{count('active')}</b></span><span>Accepted <b className="text-emerald-300">{count('accepted')}</b></span><span>Rejected <b className="text-rose-300">{count('rejected')}</b></span></div>
            {count('active') > 1 && <button type="button" className="btn-secondary btn-sm mt-3 rounded-lg" onClick={acceptAll}><Check className="h-3.5 w-3.5" />Accept all {count('active')}</button>}
          </section>

          {changes.length === 0 && <p className="card p-4 text-sm text-gray-300">Tailoring found nothing it could improve without inventing facts. Add the keywords you genuinely have below.</p>}
          {changes.map((c) => {
            const v = verdict[c.id] ?? 'active'
            return (
              <article key={c.id} className={`card p-4 ${v === 'accepted' ? 'border-emerald-500/30' : v === 'rejected' ? 'opacity-60' : ''}`}>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Placement: <span className="text-gray-300">{c.placement}</span></p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-gray-500">{c.kind === 'bullet' ? 'Original bullet' : 'Original'}</p>
                <p className="whitespace-pre-wrap text-sm text-gray-400">{c.original || '—'}</p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-gray-500">{c.kind === 'bullet' ? 'Modified bullet' : 'Modified'}</p>
                <p className="whitespace-pre-wrap text-sm text-emerald-200">{c.modified}</p>
                <p className="mt-2 text-xs text-gray-400"><b className="text-gray-300">Reasoning:</b> {c.reason}</p>
                <div className="mt-3 flex items-center gap-2">
                  {v === 'active' ? (<>
                    <button type="button" className="btn-secondary btn-sm rounded-lg" onClick={() => setVerdict((x) => ({ ...x, [c.id]: 'rejected' }))}><X className="h-3.5 w-3.5" />Reject</button>
                    <button type="button" className="btn-primary btn-sm rounded-lg" onClick={() => accept(c)}><Check className="h-3.5 w-3.5" />Accept revision</button>
                  </>) : <span className={`text-xs font-bold ${v === 'accepted' ? 'text-emerald-300' : 'text-rose-300'}`}>{v === 'accepted' ? 'Accepted — applied to your resume' : 'Rejected'}</span>}
                </div>
              </article>
            )
          })}

          {result.missing_keywords.length > 0 && (
            <section className="card p-4">
              <h3 className="font-bold text-gray-100">Keywords pending confirmation</h3>
              <p className="mb-2 mt-1 text-xs text-gray-400">Select only the ones you genuinely have and they are added to your skills. We never add skills you don't confirm.</p>
              <div className="flex flex-wrap gap-1.5">
                {result.missing_keywords.map((k) => { const on = include.includes(k); return <button key={k} type="button" aria-pressed={on} onClick={() => setInclude((l) => (on ? l.filter((x) => x !== k) : [...l, k]))} className={`rounded-full px-2.5 py-1 text-xs ${on ? 'bg-emerald-500 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}>{on ? '✓ ' : '+ '}{k}</button> })}
              </div>
              {include.length > 0 && <button type="button" className="btn-secondary btn-sm mt-3 rounded-lg" disabled={busy} onClick={() => void run(include)}>Review again with {include.length} keyword{include.length > 1 ? 's' : ''}</button>}
            </section>
          )}
        </>
      )}
    </div>
  )
}
