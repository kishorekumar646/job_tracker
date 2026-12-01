// Author: Kishore Kumar
// Small building blocks shared by the six workspace pages (cards, tabs, score ring, row menu).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'

export const strengthOf = (score: number | null) =>
  score == null ? { label: 'Not scored yet', cls: 'text-gray-400', stroke: '#94a3b8' }
  : score >= 80 ? { label: 'Excellent!', cls: 'text-emerald-400', stroke: '#34d399' }
  : score >= 60 ? { label: 'Need Improvement', cls: 'text-amber-400', stroke: '#fbbf24' }
  : { label: 'Needs work', cls: 'text-rose-600', stroke: '#fb7185' }

export function ScoreRing({ value, size = 64, stroke: sw = 6 }: { value: number | null; size?: number; stroke?: number }) {
  const r = (size - sw) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(100, value ?? 0))
  const color = strengthOf(value).stroke
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#27322e" strokeWidth={sw} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} className="transition-all duration-700" />
      </svg>
      <span className="absolute text-sm font-extrabold text-gray-100">{value == null ? '—' : `${pct}%`}</span>
    </div>
  )
}

/** Accent + alignment of each backend resume template, so previews look like the file you download. */
export const TEMPLATE_LOOK: Record<string, { accent: string; centered: boolean }> = {
  classic: { accent: '#111827', centered: true }, modern: { accent: '#1f4e79', centered: false },
  compact: { accent: '#4b5563', centered: false }, executive: { accent: '#14532d', centered: true },
}

/** A tiny white "page" showing the first lines of a document, like the Jobsuit thumbnails. */
export function DocThumb({ text, template, className = '' }: { text: string; template?: string; className?: string }) {
  const look = TEMPLATE_LOOK[template ?? ''] ?? { accent: '#0f172a', centered: true }
  const lines = text.split('\n').filter((l) => l.trim()).slice(0, 22)
  return (
    <div className={`relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-gray-800 bg-white p-3 shadow-sm ${className}`} aria-hidden="true">
      {lines.map((l, i) => {
        const t = l.trim()
        const heading = /^[A-Z][A-Z &/]+$/.test(t)
        return (
          <p key={i} className={`truncate leading-[1.55] ${i === 0 ? `text-[9px] font-bold ${look.centered ? 'text-center' : ''}` : heading ? 'mt-1 border-b text-[6px] font-bold' : t.startsWith('- ') ? 'pl-1.5 text-[5.5px] text-slate-500' : 'text-[5.5px] text-slate-600'} ${i === 1 && look.centered ? 'text-center' : ''}`}
            style={i === 0 ? { color: look.accent } : heading ? { color: look.accent, borderColor: look.accent } : undefined}>{t}</p>
        )
      })}
    </div>
  )
}

export interface MenuItem { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean }

export function RowMenu({ items, label = 'More actions' }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }} className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-800 bg-gray-900 text-gray-300 shadow-sm transition hover:bg-gray-800">
        <MoreHorizontal className="h-5 w-5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 min-w-[12rem] whitespace-nowrap overflow-hidden rounded-xl border border-gray-800 bg-gray-900 py-1 shadow-xl">
          {items.map((it) => (
            <button key={it.label} role="menuitem" type="button" onClick={(e) => { e.stopPropagation(); setOpen(false); it.onClick() }} className={`flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm hover:bg-gray-800 ${it.danger ? 'text-red-600' : 'text-gray-200'}`}>{it.icon}{it.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}

export function UnderlineTabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-6 overflow-x-auto overflow-y-hidden border-b border-gray-800">
      {tabs.map((t) => (
        <button key={t.id} role="tab" type="button" aria-selected={value === t.id} onClick={() => onChange(t.id)} className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold transition-colors ${value === t.id ? 'border-brand-500 text-gray-100' : 'border-transparent text-gray-400 hover:text-gray-200'}`}>
          {t.label}{t.count != null && <span className={`rounded-md px-1.5 py-0.5 text-xs ${value === t.id ? 'bg-brand-300 text-gray-950 font-bold' : 'bg-gray-800 text-gray-200'}`}>{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={active} onClick={onClick} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${active ? 'border-brand-300 bg-brand-300 text-gray-950' : 'border-gray-700 bg-gray-900 text-gray-300 hover:border-brand-400'}`}>{children}</button>
}

export function SearchBox({ value, onChange, placeholder, className = '' }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <svg className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input type="search" className="input rounded-xl pl-10" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} aria-label={placeholder} />
    </div>
  )
}

export const formatUpdated = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
