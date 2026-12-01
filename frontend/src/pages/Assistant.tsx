// Author: Kishore Kumar
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Bot, Eraser, Send, Sparkles, User as UserIcon } from 'lucide-react'
import { toolsApi } from '../api'
import { errorMessage } from '../api/client'
import { PageHeader, PageLoader, Spinner } from '../components/ui'
import { toast } from '../store/toastStore'
import type { ChatState } from '../types'

/** Minimal formatting for assistant replies: **bold** and line breaks only (no HTML injection). */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {line.split(/(\*\*[^*]+\*\*)/g).map((part, j): ReactNode =>
            part.startsWith('**') && part.endsWith('**') ? <strong key={j} className="text-white">{part.slice(2, -2)}</strong> : part)}
        </Fragment>
      ))}
    </>
  )
}

export default function Assistant() {
  const [state, setState] = useState<ChatState | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => { toolsApi.chat().then(setState).catch((e) => toast.error(errorMessage(e))) }, [])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [state?.messages.length, pending])

  const send = async (text: string) => {
    const message = text.trim()
    if (!message || busy) return
    setBusy(true)
    setPending(message)
    setDraft('')
    try { setState(await toolsApi.send(message)) }
    catch (e) { toast.error(errorMessage(e)); setDraft(message) }
    finally { setBusy(false); setPending(null) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void send(draft) }
  const clear = async () => {
    if (!window.confirm('Clear this conversation?')) return
    try { await toolsApi.clearChat(); setState((s) => (s ? { ...s, messages: [] } : s)) }
    catch (e) { toast.error(errorMessage(e)) }
  }

  if (!state) return <PageLoader variant="form" page />
  const left = state.limit == null ? null : Math.max(0, state.limit - state.used)

  return (
    <>
      <PageHeader
        title="AI resume assistant"
        subtitle="Chat like you would with a career counsellor. It asks a few questions first, then gives specific suggestions based on your resume."
        action={state.messages.length > 0 ? <button type="button" className="btn-secondary btn-sm" onClick={clear}><Eraser className="h-3.5 w-3.5" />Clear</button> : undefined}
      />
      <div className="card flex h-[calc(100dvh-15rem)] min-h-[420px] flex-col overflow-hidden" data-guide="workspace">
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5" aria-live="polite">
          {state.messages.length === 0 && !pending && (
            <div className="mx-auto max-w-lg py-6 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-brand-400" />
              <p className="mt-3 text-sm text-gray-300">Ask about your resume, a job description, cover letters or interviews.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {state.suggestions.map((s) => <button key={s} type="button" className="rounded-full border border-gray-700 px-3 py-1.5 text-xs text-gray-300 hover:border-brand-500 hover:text-white" onClick={() => void send(s)}>{s}</button>)}
              </div>
            </div>
          )}
          {state.messages.map((m) => (
            <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${m.role === 'user' ? 'bg-gray-700' : 'bg-brand-500/20 text-brand-300'}`}>{m.role === 'user' ? <UserIcon className="h-4 w-4" /> : <Bot className="h-4 w-4" />}</span>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'bg-brand-500 text-white' : 'bg-gray-800/70 text-gray-200'}`}>
                {m.role === 'assistant' ? <Rich text={m.content} /> : <span className="whitespace-pre-wrap">{m.content}</span>}
              </div>
            </div>
          ))}
          {pending && (
            <>
              <div className="flex flex-row-reverse gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-700"><UserIcon className="h-4 w-4" /></span><div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-brand-500 px-4 py-2.5 text-sm text-white">{pending}</div></div>
              <div className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-brand-300"><Bot className="h-4 w-4" /></span><div className="rounded-2xl bg-gray-800/70 px-4 py-3"><Spinner /></div></div>
            </>
          )}
          <div ref={end} />
        </div>
        <form onSubmit={submit} className="border-t border-gray-800 p-3">
          <div className="flex items-end gap-2">
            <textarea className="input max-h-40 min-h-[44px] flex-1 resize-y text-sm" rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask anything, or paste a bullet or job description…" aria-label="Message"
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(draft) } }} disabled={left === 0} />
            <button type="submit" className="btn-primary h-11" disabled={busy || !draft.trim() || left === 0} aria-label="Send"><Send className="h-4 w-4" /></button>
          </div>
          <p className="mt-2 text-xs text-gray-500">
            {left == null ? 'Unlimited messages on your plan.' : left === 0 ? <>No messages left this month. <Link to="/billing" className="text-brand-400 hover:underline">Upgrade for more</Link>.</> : `${left} of ${state.limit} messages left this month.`}
            {state.ai_model ? ' Powered by the configured AI model.' : ' Powered by JobPilot\'s built-in resume engine.'}
          </p>
        </form>
      </div>
    </>
  )
}
